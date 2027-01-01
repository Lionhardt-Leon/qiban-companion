package com.qiban.companion;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Locale;
import java.util.Set;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) policy, schema, validation, and payload decoding helpers
 * for {@link OfficeFileCatalogStore}.
 */
final class OfficeFileCatalogPolicy {
    static final String DIRECTORY_NAME = "QibanOfficeFiles";
    static final String MANIFEST_FILE_NAME = "manifest.json";
    static final int MAX_FILE_BYTES = 32 * 1024 * 1024;
    static final int MAX_INLINE_TEXT_BYTES = 2 * 1024 * 1024;

    static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "docx", "xlsx", "zip", "txt", "md", "csv", "json", "pdf", "png"
    );
    static final Set<String> TEXT_EXTENSIONS = Set.of("txt", "md", "csv", "json");
    private static final Set<String> ALLOWED_SOURCES = Set.of("docgen", "chart", "manual");

    record ValidatedName(String fileName, String stem, String ext) {}

    record Entry(
            String id,
            String fileName,
            String ext,
            String category,
            String mimeType,
            long sizeBytes,
            long createdAt,
            String conversationId,
            String conversationTitle,
            String messageId,
            String source,
            String summary
    ) {
        JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("id", id);
                obj.put("fileName", fileName);
                obj.put("ext", ext);
                obj.put("category", category);
                obj.put("mimeType", mimeType);
                obj.put("sizeBytes", sizeBytes);
                obj.put("createdAt", createdAt);
                obj.put("conversationId", conversationId);
                obj.put("conversationTitle", conversationTitle);
                obj.put("messageId", messageId);
                obj.put("source", source);
                obj.put("summary", summary);
            } catch (Exception ignored) {
            }
            return obj;
        }

        static Entry fromJson(JSONObject obj) {
            if (obj == null) {
                return null;
            }
            String id = obj.optString("id", "").trim();
            String fileName = obj.optString("fileName", "").trim();
            String ext = obj.optString("ext", "").trim().toLowerCase(Locale.ROOT);
            if (id.isEmpty() || fileName.isEmpty()
                    || fileName.contains("/") || fileName.contains("\\") || fileName.contains("..")
                    || !ALLOWED_EXTENSIONS.contains(ext)) {
                return null;
            }
            return new Entry(
                    id,
                    fileName,
                    ext,
                    categoryForExt(ext),
                    obj.optString("mimeType", mimeTypeForExt(ext)),
                    Math.max(0L, obj.optLong("sizeBytes", 0L)),
                    Math.max(0L, obj.optLong("createdAt", 0L)),
                    obj.optString("conversationId", ""),
                    obj.optString("conversationTitle", ""),
                    obj.optString("messageId", ""),
                    normalizeSource(obj.optString("source", "docgen")),
                    obj.optString("summary", "")
            );
        }
    }

    private OfficeFileCatalogPolicy() {}

    static String categoryForExt(String ext) {
        String lower = ext == null ? "" : ext.toLowerCase(Locale.ROOT);
        return switch (lower) {
            case "docx" -> "word";
            case "xlsx" -> "excel";
            case "zip" -> "zip";
            case "txt", "md" -> "text";
            default -> "chart";
        };
    }

    static String mimeTypeForExt(String ext) {
        String lower = ext == null ? "" : ext.toLowerCase(Locale.ROOT);
        return switch (lower) {
            case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case "zip" -> "application/zip";
            case "txt" -> "text/plain;charset=utf-8";
            case "md" -> "text/markdown;charset=utf-8";
            case "csv" -> "text/csv;charset=utf-8";
            case "json" -> "application/json;charset=utf-8";
            case "pdf" -> "application/pdf";
            case "png" -> "image/png";
            default -> "application/octet-stream";
        };
    }

    static ValidatedName validateFileName(String raw) throws IOException {
        if (raw == null) {
            throw new IOException("文件名不能为空。");
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || trimmed.length() > 140) {
            throw new IOException("文件名无效或超过长度限制。");
        }
        if (trimmed.contains("/") || trimmed.contains("\\") || trimmed.contains("..")) {
            throw new IOException("文件名包含非法路径穿越字符。");
        }
        for (int i = 0; i < trimmed.length(); i++) {
            char ch = trimmed.charAt(i);
            if (ch < 0x20 || ch == 0x7F) {
                throw new IOException("文件名包含非法控制字符。");
            }
        }
        int dot = trimmed.lastIndexOf('.');
        if (dot <= 0 || dot >= trimmed.length() - 1) {
            throw new IOException("文件缺少受支持的扩展名。");
        }
        String stem = trimmed.substring(0, dot).trim();
        String ext = trimmed.substring(dot + 1).toLowerCase(Locale.ROOT);
        if (stem.isEmpty() || !ALLOWED_EXTENSIONS.contains(ext)) {
            throw new IOException("不支持的办公文件格式：." + ext);
        }
        return new ValidatedName(stem + "." + ext, stem, ext);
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
            if (clean.length() > (MAX_FILE_BYTES / 3) * 4 + 64) {
                throw new IOException("文件内容超过 32 MiB 硬顶限制。");
            }
            byte[] decoded;
            try {
                decoded = Base64.getMimeDecoder().decode(clean);
            } catch (IllegalArgumentException e) {
                throw new IOException("文件 Base64 内容格式无效。");
            }
            if (decoded.length > MAX_FILE_BYTES) {
                throw new IOException("文件内容超过 32 MiB 硬顶限制。");
            }
            return decoded;
        }
        if (text != null) {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > MAX_FILE_BYTES) {
                throw new IOException("文本内容超过 32 MiB 硬顶限制。");
            }
            return bytes;
        }
        throw new IOException("文件内容为空。");
    }

    static String normalizeSource(String raw) {
        String clean = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        return ALLOWED_SOURCES.contains(clean) ? clean : "docgen";
    }

    static String clamp(String raw, int limit) {
        if (raw == null) {
            return "";
        }
        String t = raw.trim();
        return t.length() > limit ? t.substring(0, limit) : t;
    }
}
