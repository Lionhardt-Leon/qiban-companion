package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;

/**
 * Pure-JVM (zero android.*) models, security limits, typed errors, and Zip Slip path validator
 * for streaming {@code .qbackup} v2 ZIP archives.
 * Mirrors iOS 2-4A {@code StreamingZipModels.swift} limits and validation rules.
 */
final class StreamingZipModels {
    private StreamingZipModels() {}

    static final int LOCAL_FILE_HEADER_SIG = 0x04034b50;
    static final int CENTRAL_DIRECTORY_SIG = 0x02014b50;
    static final int EOCD_SIG = 0x06054b50;
    static final int ZIP64_EOCD_SIG = 0x06064b50;
    static final int ZIP64_LOCATOR_SIG = 0x07064b50;
    static final int ZIP64_EXTRA_HEADER_ID = 0x0001;
    static final int SENTINEL_U16 = 0xFFFF;
    static final long SENTINEL_U32 = 0xFFFF_FFFFL;
    static final int UNIX_MODE_MASK = 0170000;
    static final int UNIX_SYMLINK_MODE = 0120000;

    enum ErrorCode {
        INVALID_PATH,
        SYMLINK_REJECTED,
        DUPLICATE_ENTRY,
        UNSUPPORTED_FEATURE,
        CORRUPT_ARCHIVE,
        CRC_MISMATCH,
        SIZE_MISMATCH,
        ZIP_BOMB_DETECTED,
        IO_FAILURE,
        ALREADY_FINISHED
    }

    static final class StreamingZipException extends IOException {
        private final ErrorCode code;

        StreamingZipException(ErrorCode code, String message) {
            super(message);
            this.code = code;
        }

        StreamingZipException(ErrorCode code, String message, Throwable cause) {
            super(message, cause);
            this.code = code;
        }

        ErrorCode code() {
            return code;
        }
    }

    enum CompressionMethod {
        STORE(0, "store"),
        DEFLATE(8, "deflate");

        final int zipMethod;
        final String wireName;

        CompressionMethod(int zipMethod, String wireName) {
            this.zipMethod = zipMethod;
            this.wireName = wireName;
        }

        static CompressionMethod fromZipMethod(int raw) throws StreamingZipException {
            if (raw == 0) {
                return STORE;
            }
            if (raw == 8) {
                return DEFLATE;
            }
            throw new StreamingZipException(
                    ErrorCode.UNSUPPORTED_FEATURE,
                    "不支持的 ZIP 压缩方式：" + raw
            );
        }

        static CompressionMethod fromWireName(String raw) {
            if ("store".equals(raw)) {
                return STORE;
            }
            if ("deflate".equals(raw)) {
                return DEFLATE;
            }
            return null;
        }
    }

    record Limits(
            int maxEntryCount,
            long maxSingleEntryBytes,
            long maxTotalUncompressedBytes,
            int maxCentralDirectoryBytes,
            int chunkSize
    ) {
        static final int DEFAULT_CHUNK_SIZE = 65_536;
        static final Limits DEFAULT = new Limits(
                8_192,
                512L * 1024L * 1024L,
                1024L * 1024L * 1024L,
                16 * 1024 * 1024,
                DEFAULT_CHUNK_SIZE
        );

        Limits {
            if (maxEntryCount <= 0) {
                maxEntryCount = 8_192;
            }
            if (maxSingleEntryBytes < 0L) {
                maxSingleEntryBytes = 512L * 1024L * 1024L;
            }
            if (maxTotalUncompressedBytes < 0L) {
                maxTotalUncompressedBytes = 1024L * 1024L * 1024L;
            }
            if (maxCentralDirectoryBytes <= 0) {
                maxCentralDirectoryBytes = 16 * 1024 * 1024;
            }
            if (chunkSize < 4_096) {
                chunkSize = DEFAULT_CHUNK_SIZE;
            }
        }
    }

    record ScannedEntry(
            String name,
            CompressionMethod method,
            long crc32,
            long compressedSize,
            long uncompressedSize,
            long localHeaderOffset,
            long externalAttributes,
            int generalPurposeFlags
    ) {}

    record WrittenEntry(
            String name,
            CompressionMethod method,
            long crc32,
            long compressedSize,
            long uncompressedSize,
            String sha256
    ) {}

    record ReadSummary(
            long bytesRead,
            long crc32,
            String sha256
    ) {}

    static final class ZipPathValidator {
        static final int MAX_PATH_BYTE_LENGTH = 1024;

        private ZipPathValidator() {}

        static boolean isSafeEntryPath(String raw) {
            if (raw == null || raw.isEmpty()) {
                return false;
            }
            byte[] utf8 = raw.getBytes(StandardCharsets.UTF_8);
            if (utf8.length == 0 || utf8.length > MAX_PATH_BYTE_LENGTH) {
                return false;
            }
            if (raw.startsWith("/")
                    || raw.endsWith("/")
                    || raw.indexOf('\\') >= 0
                    || raw.indexOf('\0') >= 0
                    || raw.indexOf(':') >= 0) {
                return false;
            }
            String[] segments = raw.split("/", -1);
            if (segments.length == 0) {
                return false;
            }
            for (String segment : segments) {
                if (segment.isEmpty() || ".".equals(segment) || "..".equals(segment)) {
                    return false;
                }
            }
            return true;
        }

        static File safeDestination(File root, String entryPath) throws StreamingZipException {
            if (!isSafeEntryPath(entryPath)) {
                throw new StreamingZipException(
                        ErrorCode.INVALID_PATH,
                        "不安全的 ZIP 条目路径：" + entryPath
                );
            }
            try {
                Path canonicalRoot = root.getCanonicalFile().toPath().normalize();
                Path candidate = canonicalRoot;
                for (String segment : entryPath.split("/")) {
                    candidate = candidate.resolve(segment);
                }
                Path normalized = candidate.normalize();
                if (!normalized.startsWith(canonicalRoot) || normalized.equals(canonicalRoot)) {
                    throw new StreamingZipException(
                            ErrorCode.INVALID_PATH,
                            "ZIP 条目路径标准化后越界：" + entryPath
                    );
                }
                return normalized.toFile();
            } catch (StreamingZipException e) {
                throw e;
            } catch (IOException e) {
                throw new StreamingZipException(
                        ErrorCode.IO_FAILURE,
                        "解析目标路径失败：" + e.getMessage(),
                        e
                );
            }
        }
    }
}
