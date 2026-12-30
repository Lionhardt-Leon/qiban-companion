package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Base64;
import java.util.Comparator;

/**
 * Pure-JVM (zero android.*) filename validation, payload decoding, and atomic file writer
 * under {@code <cacheDir>/QibanExports/} for the cross-platform {@code exportFile} bridge
 * (Wave 4A chart PNG/CSV export and Wave 4B .docx/.xlsx sharing).
 */
final class ToolExportFileCodec {
    static final String EXPORT_DIR_NAME = "QibanExports";
    static final int MAX_EXPORT_BYTES = 32 * 1024 * 1024;
    static final int MAX_RETAINED_FILES = 20;

    static final class PreparedExport {
        final String filename;
        final String mimeType;
        final File file;
        final int bytes;

        PreparedExport(String filename, String mimeType, File file, int bytes) {
            this.filename = filename;
            this.mimeType = mimeType;
            this.file = file;
            this.bytes = bytes;
        }
    }

    private ToolExportFileCodec() {}

    static String sanitizeFilename(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || trimmed.length() > 140) {
            return null;
        }
        if (".".equals(trimmed) || "..".equals(trimmed)
                || trimmed.indexOf('/') >= 0 || trimmed.indexOf('\\') >= 0
                || trimmed.contains("..")) {
            return null;
        }
        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            if (c < 0x20 || c == 0x7F) {
                return null;
            }
        }
        return trimmed;
    }

    static byte[] decodePayload(String base64, String text) throws IOException {
        if (base64 != null && !base64.isEmpty()) {
            String clean = base64;
            if (clean.startsWith("data:")) {
                int comma = clean.indexOf(',');
                if (comma >= 0) {
                    clean = clean.substring(comma + 1);
                }
            }
            if (clean.length() > (MAX_EXPORT_BYTES * 4 / 3 + 16)) {
                throw new IOException("导出文件超过 32MB 限制。");
            }
            byte[] decoded;
            try {
                decoded = Base64.getMimeDecoder().decode(clean);
            } catch (IllegalArgumentException e) {
                throw new IOException("导出文件 Base64 内容无效。");
            }
            if (decoded.length > MAX_EXPORT_BYTES) {
                throw new IOException("导出文件超过 32MB 限制。");
            }
            return decoded;
        }
        if (text != null) {
            byte[] data = text.getBytes(StandardCharsets.UTF_8);
            if (data.length > MAX_EXPORT_BYTES) {
                throw new IOException("导出文本超过 32MB 限制。");
            }
            return data;
        }
        throw new IOException("导出内容为空。");
    }

    static PreparedExport writeExportFile(
            File cacheRoot,
            String rawFilename,
            String rawMimeType,
            String base64,
            String text
    ) throws IOException {
        String safeName = sanitizeFilename(rawFilename);
        if (safeName == null) {
            throw new IOException("导出文件名无效或包含非法路径字符。");
        }
        byte[] data = decodePayload(base64, text);
        File exportDir = new File(cacheRoot, EXPORT_DIR_NAME);
        if (!exportDir.exists() && !exportDir.mkdirs() && !exportDir.isDirectory()) {
            throw new IOException("无法创建导出缓存目录。");
        }
        pruneStaleExports(exportDir);
        File target = new File(exportDir, safeName);
        String canonicalDir = exportDir.getCanonicalPath();
        String canonicalTarget = target.getCanonicalPath();
        if (!canonicalTarget.startsWith(canonicalDir + File.separator)) {
            throw new IOException("导出文件路径越界。");
        }
        ToolMediaCacheCodec.atomicWrite(target, data);
        String cleanMime = rawMimeType == null ? "" : rawMimeType.trim();
        if (cleanMime.isEmpty()) {
            cleanMime = "application/octet-stream";
        }
        return new PreparedExport(safeName, cleanMime, target, data.length);
    }

    private static void pruneStaleExports(File dir) {
        File[] files = dir.listFiles(File::isFile);
        if (files == null || files.length < MAX_RETAINED_FILES) {
            return;
        }
        Arrays.sort(files, Comparator.comparingLong(File::lastModified));
        int toDelete = files.length - MAX_RETAINED_FILES + 1;
        for (int i = 0; i < toDelete; i++) {
            files[i].delete();
        }
    }
}
