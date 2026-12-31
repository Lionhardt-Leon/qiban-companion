package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) models, security limits, typed errors, path guards,
 * and metadata sync helpers for the Wave 4C local folder knowledge base.
 */
final class AssistantKbModels {
    private AssistantKbModels() {}

    static final String ROUTE_PREFIX = "api/assistant-kb/";
    static final String DIR_CHAPTERS = "原著分章";
    static final String DIR_INDEX = "索引";
    static final String DIR_ARCHIVE = "档案";
    static final String META_FILE = "meta.json";
    static final String CATALOG_PATH = DIR_INDEX + "/目录清单.json";
    static final String PROGRESS_PATH = DIR_INDEX + "/.progress.json";
    static final String OVERVIEW_PATH = DIR_INDEX + "/分卷与分章梗概.md";
    static final String CHARACTERS_PATH = DIR_ARCHIVE + "/人物图谱与伏笔时间线.md";

    static final long MAX_SINGLE_FILE_BYTES = 33_554_432L;
    static final long MAX_TOTAL_UNCOMPRESSED_BYTES = 134_217_728L;
    static final int MAX_FILE_COUNT = 1_000;
    static final long RATIO_MIN_UNCOMPRESSED_BYTES = 1_048_576L;
    static final long MAX_COMPRESSION_RATIO = 100L;
    static final int STREAM_CHUNK_SIZE = 65_536;
    static final int DEFAULT_READ_LIMIT = 8_000;
    static final int MAX_READ_LIMIT = 32_000;
    static final int DEFAULT_SEARCH_LIMIT = 8;
    static final int MAX_SEARCH_LIMIT = 20;

    static final Set<String> TEXT_EXTENSIONS = Set.of("txt", "md", "csv", "json", "docx", "pdf");
    static final Set<String> SUMMARY_STATUSES = Set.of("idle", "running", "paused", "completed", "partial");

    enum ErrorCode {
        ZIP_SLIP, ZIP_BOMB, SYMLINK_REJECTED, TOO_MANY_FILES, UNSUPPORTED_FORMAT,
        PATH_TRAVERSAL, READ_ONLY_PATH, NOT_FOUND, BAD_REQUEST, IO_ERROR
    }

    static final class KbException extends IOException {
        private static final long serialVersionUID = 1L;
        final int httpStatus;
        final boolean blocked;
        final ErrorCode code;

        KbException(int httpStatus, boolean blocked, ErrorCode code, String message) {
            super(message);
            this.httpStatus = httpStatus;
            this.blocked = blocked;
            this.code = code;
        }

        static KbException blocked(ErrorCode code, String message) {
            return new KbException(400, true, code, message);
        }

        static KbException badRequest(String message) {
            return new KbException(400, false, ErrorCode.BAD_REQUEST, message);
        }

        static KbException notFound(String message) {
            return new KbException(404, false, ErrorCode.NOT_FOUND, message);
        }

        JSONObject toBody() {
            JSONObject obj = json("ok", false, "error", getMessage() == null ? "kb error" : getMessage());
            if (blocked) {
                put(obj, "blocked", true);
                put(obj, "code", code.name());
            }
            return obj;
        }
    }

    record ChapterMeta(int index, String title, String path, int charCount, int offsetStart, int offsetEnd) {
        JSONObject toJson() {
            return json("index", index, "title", title, "path", path,
                    "charCount", charCount, "offsetStart", offsetStart, "offsetEnd", offsetEnd);
        }

        static ChapterMeta fromJson(JSONObject o) {
            return new ChapterMeta(o.optInt("index", 0), o.optString("title", ""), o.optString("path", ""),
                    o.optInt("charCount", 0), o.optInt("offsetStart", 0), o.optInt("offsetEnd", 0));
        }
    }

    record IndexedChapter(int chapterIndex, String path, String title, int charCount, String content) {}

    record FolderSummary(
            String folderId, String name, String sourceFilename, String format,
            int totalChars, int chapterCount, long createdAtMs, long updatedAtMs,
            int indexedChapters, int summaryDone, int summaryTotal, String summaryStatus,
            boolean hasOverview, boolean hasCharacters
    ) {
        JSONObject toJson() {
            return json("folderId", folderId, "name", name, "sourceFilename", sourceFilename, "format", format,
                    "totalChars", totalChars, "chapterCount", chapterCount, "createdAtMs", createdAtMs,
                    "updatedAtMs", updatedAtMs, "indexedChapters", indexedChapters, "summaryDone", summaryDone,
                    "summaryTotal", summaryTotal, "summaryStatus", summaryStatus,
                    "hasOverview", hasOverview, "hasCharacters", hasCharacters);
        }

        static FolderSummary fromJson(JSONObject o) {
            String st = o.optString("summaryStatus", "idle");
            return new FolderSummary(
                    o.optString("folderId", ""), o.optString("name", ""), o.optString("sourceFilename", ""),
                    o.optString("format", "txt"), o.optInt("totalChars", 0), o.optInt("chapterCount", 0),
                    o.optLong("createdAtMs", 0L), o.optLong("updatedAtMs", 0L), o.optInt("indexedChapters", 0),
                    o.optInt("summaryDone", 0), o.optInt("summaryTotal", 0),
                    SUMMARY_STATUSES.contains(st) ? st : "idle",
                    o.optBoolean("hasOverview", false), o.optBoolean("hasCharacters", false));
        }

        FolderSummary syncedAfterWrite(String relPath, String content, long now) {
            int done = summaryDone;
            int total = summaryTotal;
            String status = summaryStatus;
            boolean overview = hasOverview;
            boolean chars = hasCharacters;
            if (PROGRESS_PATH.equals(relPath)) {
                try {
                    JSONObject p = new JSONObject(content);
                    done = extractProgressCount(p, done);
                    total = p.has("total") ? p.optInt("total", total) : p.optInt("summaryTotal", total);
                    String rawStatus = optText(p, "status") != null ? optText(p, "status") : optText(p, "summaryStatus");
                    if (rawStatus != null && SUMMARY_STATUSES.contains(rawStatus)) {
                        status = rawStatus;
                    } else if (total > 0 && done >= total) {
                        status = "completed";
                    } else if (done > 0) {
                        status = "partial";
                    }
                } catch (Exception ignored) {
                }
            } else if (OVERVIEW_PATH.equals(relPath)) {
                overview = !content.trim().isEmpty();
            } else if (CHARACTERS_PATH.equals(relPath)) {
                chars = !content.trim().isEmpty();
            }
            return new FolderSummary(folderId, name, sourceFilename, format, totalChars, chapterCount,
                    createdAtMs, now, indexedChapters, done, total, status, overview, chars);
        }

        private static int extractProgressCount(JSONObject p, int fallback) {
            if (p.has("done")) {
                return p.optInt("done", fallback);
            }
            if (p.has("summaryDone")) {
                return p.optInt("summaryDone", fallback);
            }
            if (p.has("completedCount")) {
                return p.optInt("completedCount", fallback);
            }
            if (p.optJSONArray("completed") != null) {
                return p.optJSONArray("completed").length();
            }
            if (p.optJSONObject("chapters") != null) {
                return p.optJSONObject("chapters").length();
            }
            return fallback;
        }
    }

    record TreeEntry(
            String name, String path, String group, long sizeBytes,
            int charCount, Integer chapterIndex, String title, long updatedAtMs
    ) {
        JSONObject toJson() {
            JSONObject obj = json("name", name, "path", path, "group", group,
                    "sizeBytes", sizeBytes, "charCount", charCount, "updatedAtMs", updatedAtMs);
            if (chapterIndex != null) {
                put(obj, "chapterIndex", chapterIndex);
            }
            if (title != null && !title.isEmpty()) {
                put(obj, "title", title);
            }
            return obj;
        }
    }

    record SearchHit(int chapterIndex, String path, String title, String snippet, double score, int matchOffset) {
        JSONObject toJson() {
            return json("chapterIndex", chapterIndex, "path", path, "title", title,
                    "snippet", snippet, "score", score, "matchOffset", matchOffset);
        }
    }

    static String validateFolderId(String raw) throws KbException {
        if (raw == null || raw.trim().isEmpty()) {
            throw KbException.badRequest("missing folderId");
        }
        String id = raw.trim();
        if (id.length() > 80) {
            throw KbException.blocked(ErrorCode.PATH_TRAVERSAL, "invalid folderId");
        }
        for (int i = 0; i < id.length(); i++) {
            char c = id.charAt(i);
            boolean ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
                    || (c >= '0' && c <= '9') || c == '_' || c == '-';
            if (!ok) {
                throw KbException.blocked(ErrorCode.PATH_TRAVERSAL, "unsafe folderId: " + id);
            }
        }
        return id;
    }

    static String validateRelativePath(String raw, boolean forWrite) throws KbException {
        if (raw == null || raw.isEmpty()) {
            throw KbException.badRequest("missing path");
        }
        if (raw.length() > 512 || raw.startsWith("/") || raw.endsWith("/")
                || raw.indexOf('\\') >= 0 || raw.indexOf('\0') >= 0 || raw.indexOf(':') >= 0) {
            throw KbException.blocked(ErrorCode.PATH_TRAVERSAL, "unsafe path: " + raw);
        }
        for (String seg : raw.split("/", -1)) {
            if (seg.isEmpty() || ".".equals(seg) || "..".equals(seg)) {
                throw KbException.blocked(ErrorCode.PATH_TRAVERSAL, "path traversal blocked: " + raw);
            }
        }
        if (forWrite) {
            if (!raw.startsWith(DIR_INDEX + "/") && !raw.startsWith(DIR_ARCHIVE + "/")) {
                throw KbException.blocked(ErrorCode.READ_ONLY_PATH, "read-only or restricted path: " + raw);
            }
            return raw;
        }
        boolean ok = raw.equals(META_FILE) || raw.startsWith(DIR_CHAPTERS + "/")
                || raw.startsWith(DIR_INDEX + "/") || raw.startsWith(DIR_ARCHIVE + "/");
        if (!ok) {
            throw KbException.blocked(ErrorCode.PATH_TRAVERSAL, "disallowed read path: " + raw);
        }
        return raw;
    }

    static File resolveInside(File folderRoot, String relativePath) throws KbException {
        try {
            Path root = folderRoot.getCanonicalFile().toPath().normalize();
            Path target = root;
            for (String seg : relativePath.split("/")) {
                target = target.resolve(seg);
            }
            Path norm = target.normalize();
            if (!norm.startsWith(root) || norm.equals(root)) {
                throw KbException.blocked(ErrorCode.PATH_TRAVERSAL, "escaped folder root: " + relativePath);
            }
            return norm.toFile();
        } catch (KbException e) {
            throw e;
        } catch (IOException e) {
            throw new KbException(500, false, ErrorCode.IO_ERROR, "resolve path failed: " + e.getMessage());
        }
    }

    static String fileExtension(String filename) {
        if (filename == null) {
            return "";
        }
        int slash = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
        String base = slash >= 0 ? filename.substring(slash + 1) : filename;
        int dot = base.lastIndexOf('.');
        return (dot <= 0 || dot == base.length() - 1) ? "" : base.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    static String stripExtension(String filename) {
        if (filename == null || filename.trim().isEmpty()) {
            return "未命名资料";
        }
        int slash = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
        String base = (slash >= 0 ? filename.substring(slash + 1) : filename).trim();
        int dot = base.lastIndexOf('.');
        String stem = dot > 0 ? base.substring(0, dot).trim() : base;
        return stem.isEmpty() ? "未命名资料" : stem;
    }

    static String safeChapterFilename(int index, String title) {
        StringBuilder sb = new StringBuilder();
        int count = 0;
        if (title != null) {
            String trimmed = title.trim();
            for (int i = 0; i < trimmed.length() && count < 32; ) {
                int cp = trimmed.codePointAt(i);
                i += Character.charCount(cp);
                if (cp < 0x20 || "/\\:*?\"<>|".indexOf(cp) >= 0) {
                    continue;
                }
                if (Character.isWhitespace(cp)) {
                    if (sb.length() > 0 && sb.charAt(sb.length() - 1) != '_') {
                        sb.append('_');
                        count++;
                    }
                    continue;
                }
                sb.appendCodePoint(cp);
                count++;
            }
        }
        String safe = sb.toString().replaceAll("^_+|_+$", "");
        return String.format(Locale.ROOT, "%04d_%s.txt", index, safe.isEmpty() ? ("第" + index + "章") : safe);
    }

    static int charCount(String s) {
        return s == null ? 0 : s.codePointCount(0, s.length());
    }

    static String optText(JSONObject obj, String key) {
        if (obj == null || obj.isNull(key)) {
            return null;
        }
        Object v = obj.opt(key);
        return v instanceof String s ? s : null;
    }

    static void put(JSONObject obj, String key, Object val) {
        try {
            obj.put(key, val);
        } catch (JSONException ignored) {
        }
    }

    static JSONObject json(Object... pairs) {
        JSONObject out = new JSONObject();
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            put(out, (String) pairs[i], pairs[i + 1]);
        }
        return out;
    }

    static JSONObject reply(int status, JSONObject body) {
        return json("status", status, "body", body);
    }
}
