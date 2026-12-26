package com.qiban.companion;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.List;
import java.util.Map;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipException;
import java.util.zip.ZipFile;

/**
 * Pure-JVM (zero android.*) O(1) constant-memory (64 KiB buffer) streaming ZIP reader
 * backed by {@link StreamingZipDirectoryScanner} + JDK {@link ZipFile} (UTF-8).
 * Enforces real-time decompressed-byte Zip Bomb circuit-breaking, CRC-32, and SHA-256.
 */
final class StreamingZipReader implements AutoCloseable {
    @FunctionalInterface
    interface ChunkConsumer {
        void accept(byte[] buffer, int offset, int length) throws IOException;
    }

    record EntryBytesResult(byte[] bytes, String sha256) {}

    private final File archiveFile;
    private final StreamingZipModels.Limits limits;
    private final List<StreamingZipModels.ScannedEntry> entries;
    private final Map<String, StreamingZipModels.ScannedEntry> entryMap;
    private final ZipFile zipFile;
    private long cumulativeExtractedBytes = 0L;

    StreamingZipReader(File archiveFile) throws IOException {
        this(archiveFile, StreamingZipModels.Limits.DEFAULT);
    }

    StreamingZipReader(File archiveFile, StreamingZipModels.Limits limits) throws IOException {
        this.archiveFile = archiveFile;
        this.limits = limits == null ? StreamingZipModels.Limits.DEFAULT : limits;
        StreamingZipDirectoryScanner.ParsedDirectory parsed =
                StreamingZipDirectoryScanner.scan(archiveFile, this.limits);
        this.entries = parsed.entries();
        this.entryMap = parsed.entryMap();
        try {
            this.zipFile = new ZipFile(archiveFile, StandardCharsets.UTF_8);
        } catch (ZipException e) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                    "无法打开 ZIP 归档：" + e.getMessage(),
                    e
            );
        }
    }

    File archiveFile() {
        return archiveFile;
    }

    List<StreamingZipModels.ScannedEntry> entries() {
        return entries;
    }

    StreamingZipModels.ScannedEntry entry(String name) {
        return entryMap.get(name);
    }

    EntryBytesResult readEntryBytes(String name, int maxBytes) throws IOException {
        StreamingZipModels.ScannedEntry scanned = requireScannedEntry(name);
        long cap = Math.max(0L, maxBytes);
        if (scanned.uncompressedSize() > cap) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED,
                    "条目超过内存读取上限：" + name + " (" + scanned.uncompressedSize() + " > " + cap + ")"
            );
        }
        int initCap = (int) Math.min(scanned.uncompressedSize(), 65_536L);
        ByteArrayOutputStream out = new ByteArrayOutputStream(Math.max(64, initCap));
        StreamingZipModels.ReadSummary summary = streamEntry(scanned, cap, out::write);
        return new EntryBytesResult(out.toByteArray(), summary.sha256());
    }

    StreamingZipModels.ReadSummary extractEntry(String name, File destination) throws IOException {
        StreamingZipModels.ScannedEntry scanned = requireScannedEntry(name);
        File parent = destination.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.IO_FAILURE,
                    "无法创建解压目标目录：" + parent.getName()
            );
        }
        if (destination.exists() && !destination.delete()) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.IO_FAILURE,
                    "无法清理旧暂存文件：" + destination.getName()
            );
        }
        boolean completed = false;
        try (OutputStream out = new FileOutputStream(destination)) {
            StreamingZipModels.ReadSummary summary = streamEntry(scanned, null, out::write);
            out.flush();
            completed = true;
            return summary;
        } finally {
            if (!completed && destination.exists()) {
                destination.delete();
            }
        }
    }

    StreamingZipModels.ReadSummary streamEntry(
            StreamingZipModels.ScannedEntry scanned,
            Long maxBytesOverride,
            ChunkConsumer consumer
    ) throws IOException {
        long effectiveMax = maxBytesOverride == null
                ? limits.maxSingleEntryBytes()
                : Math.min(limits.maxSingleEntryBytes(), Math.max(0L, maxBytesOverride));
        if (scanned.uncompressedSize() > effectiveMax) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED,
                    "条目声明体积超限：" + scanned.name()
            );
        }
        ZipEntry jdkEntry = zipFile.getEntry(scanned.name());
        if (jdkEntry == null) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                    "无法定位 ZIP 条目：" + scanned.name()
            );
        }

        CRC32 runningCrc = new CRC32();
        MessageDigest sha = newSha256();
        byte[] buffer = new byte[limits.chunkSize()];
        long producedTotal = 0L;

        try (InputStream in = zipFile.getInputStream(jdkEntry)) {
            int n;
            while ((n = in.read(buffer)) != -1) {
                if (n <= 0) {
                    continue;
                }
                producedTotal += n;
                if (producedTotal > effectiveMax || producedTotal > scanned.uncompressedSize()) {
                    throw new StreamingZipModels.StreamingZipException(
                            StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED,
                            "ZIP 实时解压熔断：" + scanned.name()
                                    + " (" + producedTotal + " > "
                                    + Math.min(effectiveMax, scanned.uncompressedSize()) + ")"
                    );
                }
                if (n > limits.maxTotalUncompressedBytes() - cumulativeExtractedBytes) {
                    throw new StreamingZipModels.StreamingZipException(
                            StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED,
                            "ZIP 累计解压字节超过总上限：" + limits.maxTotalUncompressedBytes()
                    );
                }
                cumulativeExtractedBytes += n;
                runningCrc.update(buffer, 0, n);
                sha.update(buffer, 0, n);
                consumer.accept(buffer, 0, n);
            }
        } catch (StreamingZipModels.StreamingZipException e) {
            throw e;
        } catch (IOException e) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                    "解压 ZIP 条目失败（" + scanned.name() + "）：" + e.getMessage(),
                    e
            );
        }

        if (producedTotal != scanned.uncompressedSize()) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.SIZE_MISMATCH,
                    "ZIP 条目解压长度不一致（" + scanned.name() + "）：预期 "
                            + scanned.uncompressedSize() + "，实际 " + producedTotal
            );
        }
        if (runningCrc.getValue() != scanned.crc32()) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.CRC_MISMATCH,
                    "ZIP 条目 CRC32 校验失败：" + scanned.name()
            );
        }
        return new StreamingZipModels.ReadSummary(producedTotal, runningCrc.getValue(), toHex(sha.digest()));
    }

    @Override
    public void close() throws IOException {
        zipFile.close();
    }

    private StreamingZipModels.ScannedEntry requireScannedEntry(String name)
            throws StreamingZipModels.StreamingZipException {
        StreamingZipModels.ScannedEntry entry = entryMap.get(name);
        if (entry == null) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                    "ZIP 中缺少条目：" + name
            );
        }
        return entry;
    }

    private static MessageDigest newSha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            int v = b & 0xFF;
            if (v < 16) {
                sb.append('0');
            }
            sb.append(Integer.toHexString(v));
        }
        return sb.toString();
    }
}
