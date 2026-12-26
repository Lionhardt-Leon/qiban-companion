package com.qiban.companion;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Pure-JVM (zero android.*) O(1) constant-memory (64 KiB buffer) streaming ZIP writer
 * backed by JDK standard {@link ZipOutputStream} (UTF-8).
 * Supports single-pass {@code DEFLATED} streaming (including chunked JSONL writes) and
 * two-pass 64 KiB {@code STORED} file streaming (zero full-file heap buffering).
 */
final class StreamingZipWriter implements AutoCloseable {
    private static final int CHUNK_SIZE = StreamingZipModels.Limits.DEFAULT_CHUNK_SIZE;

    private final FileOutputStream rawOut;
    private final ZipOutputStream zos;
    private final byte[] ioBuffer = new byte[CHUNK_SIZE];
    private final Set<String> writtenNames = new HashSet<>();

    private boolean finished = false;
    private boolean closed = false;

    private ZipEntry activeEntry = null;
    private StreamingZipModels.CompressionMethod activeMethod = null;
    private CRC32 activeCrc = null;
    private MessageDigest activeSha = null;
    private long activeUncompressedBytes = 0L;

    StreamingZipWriter(File destination) throws IOException {
        File parent = destination.getParentFile();
        if (parent != null && !parent.isDirectory()) {
            parent.mkdirs();
        }
        this.rawOut = new FileOutputStream(destination);
        this.zos = new ZipOutputStream(new BufferedOutputStream(rawOut, CHUNK_SIZE), StandardCharsets.UTF_8);
    }

    void beginEntry(String name, StreamingZipModels.CompressionMethod method) throws IOException {
        ensureReadyForNewEntry(name);
        if (method != StreamingZipModels.CompressionMethod.DEFLATE) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.UNSUPPORTED_FEATURE,
                    "分块流式写入仅支持 DEFLATE 模式：" + name
            );
        }
        ZipEntry entry = new ZipEntry(name);
        entry.setMethod(ZipEntry.DEFLATED);
        zos.putNextEntry(entry);
        this.activeEntry = entry;
        this.activeMethod = method;
        this.activeCrc = new CRC32();
        this.activeSha = newSha256();
        this.activeUncompressedBytes = 0L;
    }

    void appendChunk(byte[] bytes) throws IOException {
        if (bytes != null && bytes.length > 0) {
            appendChunk(bytes, 0, bytes.length);
        }
    }

    void appendChunk(byte[] bytes, int offset, int length) throws IOException {
        if (activeEntry == null) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.IO_FAILURE,
                    "没有处于开启状态的 ZIP 条目"
            );
        }
        if (length <= 0) {
            return;
        }
        zos.write(bytes, offset, length);
        activeCrc.update(bytes, offset, length);
        activeSha.update(bytes, offset, length);
        activeUncompressedBytes += length;
    }

    void appendUtf8(String text) throws IOException {
        if (text != null && !text.isEmpty()) {
            appendChunk(text.getBytes(StandardCharsets.UTF_8));
        }
    }

    StreamingZipModels.WrittenEntry endEntry() throws IOException {
        if (activeEntry == null) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.IO_FAILURE,
                    "没有可结束的 ZIP 条目"
            );
        }
        ZipEntry entry = activeEntry;
        StreamingZipModels.CompressionMethod method = activeMethod;
        long crcVal = activeCrc.getValue();
        long uncomp = activeUncompressedBytes;
        String shaHex = toHex(activeSha.digest());
        activeEntry = null;
        activeMethod = null;
        activeCrc = null;
        activeSha = null;
        activeUncompressedBytes = 0L;

        zos.closeEntry();
        writtenNames.add(entry.getName());
        long comp = entry.getCompressedSize();
        return new StreamingZipModels.WrittenEntry(
                entry.getName(),
                method,
                crcVal,
                comp < 0L ? 0L : comp,
                uncomp,
                shaHex
        );
    }

    StreamingZipModels.WrittenEntry writeEntry(
            String name,
            StreamingZipModels.CompressionMethod method,
            byte[] data
    ) throws IOException {
        byte[] safe = data == null ? new byte[0] : data;
        if (method == StreamingZipModels.CompressionMethod.DEFLATE) {
            beginEntry(name, method);
            appendChunk(safe, 0, safe.length);
            return endEntry();
        }
        ensureReadyForNewEntry(name);
        CRC32 crc = new CRC32();
        crc.update(safe, 0, safe.length);
        MessageDigest sha = newSha256();
        sha.update(safe, 0, safe.length);

        ZipEntry entry = new ZipEntry(name);
        entry.setMethod(ZipEntry.STORED);
        entry.setSize(safe.length);
        entry.setCompressedSize(safe.length);
        entry.setCrc(crc.getValue());
        zos.putNextEntry(entry);
        if (safe.length > 0) {
            zos.write(safe, 0, safe.length);
        }
        zos.closeEntry();
        writtenNames.add(name);
        return new StreamingZipModels.WrittenEntry(
                name, method, crc.getValue(), safe.length, safe.length, toHex(sha.digest())
        );
    }

    StreamingZipModels.WrittenEntry writeEntryFromFile(
            String name,
            StreamingZipModels.CompressionMethod method,
            File sourceFile
    ) throws IOException {
        if (sourceFile == null || !sourceFile.isFile()) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.IO_FAILURE,
                    "源文件不存在：" + name
            );
        }
        if (method == StreamingZipModels.CompressionMethod.DEFLATE) {
            beginEntry(name, method);
            try (InputStream in = new FileInputStream(sourceFile)) {
                int n;
                while ((n = in.read(ioBuffer)) != -1) {
                    if (n > 0) {
                        appendChunk(ioBuffer, 0, n);
                    }
                }
            }
            return endEntry();
        }
        return writeStoredFileTwoPass(name, sourceFile);
    }

    /**
     * Two-pass 64 KiB streaming writer for {@code STORED} entries:
     * Pass 1 computes exact byte length, CRC-32, and SHA-256 without loading the file into RAM;
     * Pass 2 streams the bytes into {@link ZipOutputStream} and confirms zero mid-write mutation.
     */
    private StreamingZipModels.WrittenEntry writeStoredFileTwoPass(String name, File sourceFile)
            throws IOException {
        ensureReadyForNewEntry(name);
        CRC32 pass1Crc = new CRC32();
        MessageDigest pass1Sha = newSha256();
        long pass1Size = 0L;
        try (InputStream in = new FileInputStream(sourceFile)) {
            int n;
            while ((n = in.read(ioBuffer)) != -1) {
                if (n > 0) {
                    pass1Crc.update(ioBuffer, 0, n);
                    pass1Sha.update(ioBuffer, 0, n);
                    pass1Size += n;
                }
            }
        }
        long expectedCrc = pass1Crc.getValue();
        String expectedSha = toHex(pass1Sha.digest());

        ZipEntry entry = new ZipEntry(name);
        entry.setMethod(ZipEntry.STORED);
        entry.setSize(pass1Size);
        entry.setCompressedSize(pass1Size);
        entry.setCrc(expectedCrc);
        zos.putNextEntry(entry);

        CRC32 pass2Crc = new CRC32();
        long pass2Size = 0L;
        try (InputStream in = new FileInputStream(sourceFile)) {
            int n;
            while ((n = in.read(ioBuffer)) != -1) {
                if (n > 0) {
                    zos.write(ioBuffer, 0, n);
                    pass2Crc.update(ioBuffer, 0, n);
                    pass2Size += n;
                }
            }
        }
        if (pass2Size != pass1Size || pass2Crc.getValue() != expectedCrc) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.IO_FAILURE,
                    "STORED 条目写入期间源文件发生变更：" + name
            );
        }
        zos.closeEntry();
        writtenNames.add(name);
        return new StreamingZipModels.WrittenEntry(
                name,
                StreamingZipModels.CompressionMethod.STORE,
                expectedCrc,
                pass1Size,
                pass1Size,
                expectedSha
        );
    }

    void finish() throws IOException {
        if (finished) {
            return;
        }
        if (activeEntry != null) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.IO_FAILURE,
                    "结束 ZIP 前存在未关闭的条目：" + activeEntry.getName()
            );
        }
        finished = true;
        zos.finish();
        zos.flush();
        try {
            rawOut.getFD().sync();
        } catch (IOException ignored) {
        }
    }

    @Override
    public void close() throws IOException {
        if (closed) {
            return;
        }
        closed = true;
        try {
            if (!finished && activeEntry == null) {
                zos.finish();
            }
        } catch (IOException ignored) {
        } finally {
            zos.close();
        }
    }

    private void ensureReadyForNewEntry(String name) throws StreamingZipModels.StreamingZipException {
        if (finished || closed) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.ALREADY_FINISHED,
                    "ZIP 写入器已结束，无法继续追加条目"
            );
        }
        if (activeEntry != null) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.IO_FAILURE,
                    "上一个 ZIP 条目尚未关闭：" + activeEntry.getName()
            );
        }
        if (!StreamingZipModels.ZipPathValidator.isSafeEntryPath(name)) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.INVALID_PATH,
                    "不安全的 ZIP 条目路径：" + name
            );
        }
        if (writtenNames.contains(name)) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.DUPLICATE_ENTRY,
                    "ZIP 包含重复条目：" + name
            );
        }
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
