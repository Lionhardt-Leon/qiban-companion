package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Pure-JVM (zero android.*) EOCD / ZIP64 / Central Directory pre-scanner for
 * {@link StreamingZipReader}. Enforces Zip Slip path checks, Unix symlink blocking,
 * encryption rejection, method allowlist (STORE/DEFLATE), duplicate rejection,
 * and declared entry-count / size Zip Bomb ceilings before any entry is decompressed.
 */
final class StreamingZipDirectoryScanner {
    private StreamingZipDirectoryScanner() {}

    record ParsedDirectory(
            long centralDirectoryOffset,
            List<StreamingZipModels.ScannedEntry> entries,
            Map<String, StreamingZipModels.ScannedEntry> entryMap
    ) {}

    private record CdLocation(int entryCount, int cdSize, long cdOffset) {}

    static ParsedDirectory scan(File file, StreamingZipModels.Limits limits) throws IOException {
        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            long fileSize = raf.length();
            if (fileSize < 22L) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                        "ZIP 归档损坏：文件小于 22 字节"
                );
            }
            CdLocation loc = locateCentralDirectory(raf, fileSize, limits);
            return parseCentralDirectory(raf, loc, limits);
        }
    }

    private static CdLocation locateCentralDirectory(
            RandomAccessFile raf,
            long fileSize,
            StreamingZipModels.Limits limits
    ) throws IOException {
        int tailLen = (int) Math.min(fileSize, 65_557L);
        long tailStart = fileSize - tailLen;
        byte[] tail = new byte[tailLen];
        raf.seek(tailStart);
        raf.readFully(tail);

        int eocdPos = -1;
        for (int idx = tailLen - 22; idx >= 0; idx--) {
            if (readU32(tail, idx) == (StreamingZipModels.EOCD_SIG & 0xFFFF_FFFFL)) {
                int commentLen = readU16(tail, idx + 20);
                if (idx + 22 + commentLen == tailLen) {
                    eocdPos = idx;
                    break;
                }
            }
        }
        if (eocdPos < 0) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                    "ZIP 归档损坏：缺少 End of Central Directory 记录"
            );
        }

        int disk = readU16(tail, eocdPos + 4);
        int cdDisk = readU16(tail, eocdPos + 6);
        long diskEntries = readU16(tail, eocdPos + 8);
        long totalEntries = readU16(tail, eocdPos + 10);
        long cdSize = readU32(tail, eocdPos + 12);
        long cdOffset = readU32(tail, eocdPos + 16);
        boolean singleDiskOk = (disk == 0 && cdDisk == 0 && diskEntries == totalEntries);

        long eocdAbsOffset = tailStart + eocdPos;
        if (eocdAbsOffset >= 20L) {
            byte[] locator = new byte[20];
            raf.seek(eocdAbsOffset - 20L);
            raf.readFully(locator);
            if (readU32(locator, 0) == (StreamingZipModels.ZIP64_LOCATOR_SIG & 0xFFFF_FFFFL)) {
                long locDisk = readU32(locator, 4);
                long z64Offset = readU64(locator, 8);
                long totalDisks = readU32(locator, 16);
                if (locDisk != 0L || totalDisks != 1L || z64Offset < 0L || eocdAbsOffset < 76L || z64Offset > eocdAbsOffset - 76L) {
                    throw new StreamingZipModels.StreamingZipException(
                            StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                            "ZIP 归档损坏：ZIP64 Locator 无效"
                    );
                }
                byte[] z64 = new byte[56];
                raf.seek(z64Offset);
                raf.readFully(z64);
                long zSig = readU32(z64, 0);
                long zDisk = readU32(z64, 16);
                long zCdDisk = readU32(z64, 20);
                long zDiskCount = readU64(z64, 24);
                long zTotalCount = readU64(z64, 32);
                long zSize = readU64(z64, 40);
                long zOff = readU64(z64, 48);
                if (zSig != (StreamingZipModels.ZIP64_EOCD_SIG & 0xFFFF_FFFFL)
                        || zDisk != 0L
                        || zCdDisk != 0L
                        || zDiskCount != zTotalCount) {
                    throw new StreamingZipModels.StreamingZipException(
                            StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                            "ZIP 归档损坏：ZIP64 EOCD 无效"
                    );
                }
                singleDiskOk = true;
                totalEntries = zTotalCount;
                cdSize = zSize;
                cdOffset = zOff;
            }
        }

        if (!singleDiskOk) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.UNSUPPORTED_FEATURE,
                    "不支持分卷 ZIP 归档"
            );
        }
        if (totalEntries < 0L || totalEntries > limits.maxEntryCount()) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED,
                    "ZIP 条目总数超限：" + totalEntries + " > " + limits.maxEntryCount()
            );
        }
        if (cdSize < 0L || cdSize > limits.maxCentralDirectoryBytes()) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED,
                    "ZIP 中央目录体积超限：" + cdSize
            );
        }
        if (cdOffset < 0L || cdOffset > eocdAbsOffset || cdSize > eocdAbsOffset - cdOffset) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                    "ZIP 中央目录偏移或长度越界"
            );
        }
        return new CdLocation((int) totalEntries, (int) cdSize, cdOffset);
    }

    private static ParsedDirectory parseCentralDirectory(
            RandomAccessFile raf,
            CdLocation loc,
            StreamingZipModels.Limits limits
    ) throws IOException {
        byte[] cd = new byte[loc.cdSize()];
        raf.seek(loc.cdOffset());
        raf.readFully(cd);

        List<StreamingZipModels.ScannedEntry> list = new ArrayList<>(loc.entryCount());
        Map<String, StreamingZipModels.ScannedEntry> map = new LinkedHashMap<>(loc.entryCount());
        long totalDeclared = 0L;
        int pos = 0;

        for (int i = 0; i < loc.entryCount(); i++) {
            if (pos + 46 > cd.length || readU32(cd, pos) != (StreamingZipModels.CENTRAL_DIRECTORY_SIG & 0xFFFF_FFFFL)) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                        "ZIP 中央目录条目头截断或签名无效"
                );
            }
            int flags = readU16(cd, pos + 8);
            int methodRaw = readU16(cd, pos + 10);
            long crc = readU32(cd, pos + 16);
            long compSize = readU32(cd, pos + 20);
            long uncompSize = readU32(cd, pos + 24);
            int nameLen = readU16(cd, pos + 28);
            int extraLen = readU16(cd, pos + 30);
            int commentLen = readU16(cd, pos + 32);
            long extAttr = readU32(cd, pos + 38);
            long localOff = readU32(cd, pos + 42);

            int next = pos + 46 + nameLen + extraLen + commentLen;
            if (next > cd.length) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                        "ZIP 中央目录条目越界"
                );
            }
            int nameStart = pos + 46;
            String name;
            try {
                name = StandardCharsets.UTF_8.newDecoder()
                        .onMalformedInput(CodingErrorAction.REPORT)
                        .onUnmappableCharacter(CodingErrorAction.REPORT)
                        .decode(ByteBuffer.wrap(cd, nameStart, nameLen))
                        .toString();
            } catch (CharacterCodingException e) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.INVALID_PATH,
                        "ZIP 条目文件名不是合法 UTF-8"
                );
            }

            int unixMode = (int) ((extAttr >>> 16) & StreamingZipModels.UNIX_MODE_MASK);
            if (unixMode == StreamingZipModels.UNIX_SYMLINK_MODE) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.SYMLINK_REJECTED,
                        "拒绝包含符号链接的 ZIP 条目：" + name
                );
            }
            if (name.endsWith("/")) {
                String trimmed = name.substring(0, name.length() - 1);
                if (!trimmed.isEmpty() && !StreamingZipModels.ZipPathValidator.isSafeEntryPath(trimmed)) {
                    throw new StreamingZipModels.StreamingZipException(
                            StreamingZipModels.ErrorCode.INVALID_PATH,
                            "不安全的 ZIP 目录路径：" + name
                    );
                }
                pos = next;
                continue;
            }
            if (!StreamingZipModels.ZipPathValidator.isSafeEntryPath(name)) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.INVALID_PATH,
                        "不安全的 ZIP 条目路径：" + name
                );
            }
            if ((flags & 0x0001) != 0) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.UNSUPPORTED_FEATURE,
                        "不支持加密 ZIP 条目：" + name
                );
            }
            StreamingZipModels.CompressionMethod method =
                    StreamingZipModels.CompressionMethod.fromZipMethod(methodRaw);

            if (extraLen > 0) {
                long[] sizes = new long[] {uncompSize, compSize, localOff};
                parseZip64Extra(cd, nameStart + nameLen, extraLen, sizes);
                uncompSize = sizes[0];
                compSize = sizes[1];
                localOff = sizes[2];
            }
            if (uncompSize < 0L || compSize < 0L || localOff < 0L) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                        "ZIP 条目尺寸字段无效：" + name
                );
            }
            if (method == StreamingZipModels.CompressionMethod.STORE && compSize != uncompSize) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                        "STORE 条目压缩与未压缩长度不一致：" + name
                );
            }
            if (uncompSize > limits.maxSingleEntryBytes()) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED,
                        "ZIP 单条目声明体积超限：" + name + " (" + uncompSize + ")"
                );
            }
            if (uncompSize > limits.maxTotalUncompressedBytes() - totalDeclared) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.ZIP_BOMB_DETECTED,
                        "ZIP 总声明解压体积超过上限：" + limits.maxTotalUncompressedBytes()
                );
            }
            totalDeclared += uncompSize;

            if (map.containsKey(name)) {
                throw new StreamingZipModels.StreamingZipException(
                        StreamingZipModels.ErrorCode.DUPLICATE_ENTRY,
                        "ZIP 包含重复条目：" + name
                );
            }
            StreamingZipModels.ScannedEntry entry = new StreamingZipModels.ScannedEntry(
                    name, method, crc, compSize, uncompSize, localOff, extAttr, flags
            );
            list.add(entry);
            map.put(name, entry);
            pos = next;
        }
        if (pos != cd.length) {
            throw new StreamingZipModels.StreamingZipException(
                    StreamingZipModels.ErrorCode.CORRUPT_ARCHIVE,
                    "ZIP 中央目录末尾存在多余字节"
            );
        }
        return new ParsedDirectory(
                loc.cdOffset(),
                Collections.unmodifiableList(list),
                Collections.unmodifiableMap(map)
        );
    }

    private static void parseZip64Extra(byte[] cd, int start, int length, long[] sizes) {
        int end = start + length;
        int cursor = start;
        while (cursor + 4 <= end) {
            int headerId = readU16(cd, cursor);
            int fieldLen = readU16(cd, cursor + 2);
            cursor += 4;
            if (cursor + fieldLen > end) {
                break;
            }
            if (headerId == StreamingZipModels.ZIP64_EXTRA_HEADER_ID) {
                int fieldPos = cursor;
                int fieldEnd = cursor + fieldLen;
                if (sizes[0] == StreamingZipModels.SENTINEL_U32 && fieldPos + 8 <= fieldEnd) {
                    sizes[0] = readU64(cd, fieldPos);
                    fieldPos += 8;
                }
                if (sizes[1] == StreamingZipModels.SENTINEL_U32 && fieldPos + 8 <= fieldEnd) {
                    sizes[1] = readU64(cd, fieldPos);
                    fieldPos += 8;
                }
                if (sizes[2] == StreamingZipModels.SENTINEL_U32 && fieldPos + 8 <= fieldEnd) {
                    sizes[2] = readU64(cd, fieldPos);
                }
                return;
            }
            cursor += fieldLen;
        }
    }

    private static int readU16(byte[] buf, int off) {
        return (buf[off] & 0xFF) | ((buf[off + 1] & 0xFF) << 8);
    }

    private static long readU32(byte[] buf, int off) {
        return (buf[off] & 0xFFL)
                | ((buf[off + 1] & 0xFFL) << 8)
                | ((buf[off + 2] & 0xFFL) << 16)
                | ((buf[off + 3] & 0xFFL) << 24);
    }

    private static long readU64(byte[] buf, int off) {
        long lo = readU32(buf, off);
        long hi = readU32(buf, off + 4);
        return lo | (hi << 32);
    }
}
