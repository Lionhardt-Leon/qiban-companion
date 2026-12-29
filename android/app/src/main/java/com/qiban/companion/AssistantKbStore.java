package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.function.LongSupplier;
import java.util.stream.Stream;
import org.json.*;

/**
 * Pure-JVM (zero android.*) local folder knowledge base store and 7-route API router.
 * Stores immutable chapters and editable index/archive files under
 * {@code <foldersRoot>/<folderId>/} and delegates full-text search to {@link KbSearchIndex}.
 */
final class AssistantKbStore {
    interface KbSearchIndex {
        String engineName();
        void replaceFolder(String folderId, List<AssistantKbModels.IndexedChapter> chapters) throws Exception;
        void deleteFolder(String folderId) throws Exception;
        int countFolder(String folderId) throws Exception;
        List<AssistantKbModels.SearchHit> search(
                String folderId, String query, List<String> tokens,
                Integer chapterFrom, Integer chapterTo, int limit) throws Exception;
    }

    static final class InMemoryKbSearchIndex implements KbSearchIndex {
        private final Map<String, List<AssistantKbModels.IndexedChapter>> byFolder = new HashMap<>();

        @Override public String engineName() { return "memory"; }
        @Override public synchronized void replaceFolder(String id, List<AssistantKbModels.IndexedChapter> list) {
            byFolder.put(id, new ArrayList<>(list));
        }
        @Override public synchronized void deleteFolder(String id) { byFolder.remove(id); }
        @Override public synchronized int countFolder(String id) { return byFolder.getOrDefault(id, List.of()).size(); }
        @Override public synchronized List<AssistantKbModels.SearchHit> search(
                String id, String q, List<String> toks, Integer from, Integer to, int limit) {
            List<AssistantKbModels.IndexedChapter> docs = byFolder.getOrDefault(id, List.of());
            return (docs.isEmpty() || toks.isEmpty())
                    ? List.of() : AssistantKbSplitter.rankChapterCandidates(docs, toks, from, to, limit);
        }
    }

    private final File foldersRoot;
    private final KbSearchIndex searchIndex;
    private final LongSupplier clock;
    private final List<File> allowedImportRoots;

    AssistantKbStore(File foldersRoot, KbSearchIndex searchIndex, LongSupplier clock) {
        this(foldersRoot, searchIndex, clock, List.of(AssistantKbImportGuard.defaultStagingRoot()));
    }

    AssistantKbStore(File foldersRoot, KbSearchIndex searchIndex, LongSupplier clock, List<File> allowedImportRoots) {
        this.foldersRoot = foldersRoot;
        this.searchIndex = searchIndex != null ? searchIndex : new InMemoryKbSearchIndex();
        this.clock = clock != null ? clock : System::currentTimeMillis;
        this.allowedImportRoots = AssistantKbImportGuard.normalizeRoots(allowedImportRoots);
    }

    synchronized JSONObject importDocument(JSONObject req) throws Exception {
        long t0 = System.nanoTime();
        String filePath = AssistantKbModels.optText(req, "filePath");
        String b64 = AssistantKbModels.optText(req, "contentBase64");
        String text = AssistantKbModels.optText(req, "text");
        String fn = AssistantKbModels.optText(req, "filename");
        if (fn == null || fn.trim().isEmpty()) {
            fn = (filePath != null && !filePath.trim().isEmpty())
                    ? new File(filePath.trim()).getName() : (text != null ? "untitled.txt" : null);
        }
        if (fn == null || fn.trim().isEmpty()) {
            throw AssistantKbModels.KbException.badRequest("missing filename");
        }
        String ext = AssistantKbModels.fileExtension(fn);
        if (!"zip".equals(ext) && !AssistantKbModels.TEXT_EXTENSIONS.contains(ext)) {
            throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT, "不支持格式：." + ext);
        }
        File validatedFile = null;
        if (filePath != null && !filePath.trim().isEmpty()) {
            long cap = ("zip".equals(ext) || "docx".equals(ext))
                    ? AssistantKbModels.MAX_TOTAL_UNCOMPRESSED_BYTES : AssistantKbModels.MAX_SINGLE_FILE_BYTES;
            validatedFile = AssistantKbImportGuard.requireAllowedFile(filePath, allowedImportRoots, cap);
        }
        String rawName = AssistantKbModels.optText(req, "name");
        String displayName = (rawName != null && !rawName.trim().isEmpty()) ? rawName.trim() : AssistantKbModels.stripExtension(fn);
        String folderId = "kb_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        File staging = new File(foldersRoot, ".tmp_" + folderId);
        File tempWork = new File(staging, ".work");
        Files.createDirectories(tempWork.toPath());
        try {
            List<String> titles = new ArrayList<>();
            List<String> texts = new ArrayList<>();
            String safePath = validatedFile != null ? validatedFile.getAbsolutePath() : null;
            AssistantKbZipSupport.loadImportSources(ext, displayName, safePath, b64, text, tempWork, titles, texts);
            List<AssistantKbSplitter.SplitChapter> chapters = AssistantKbSplitter.splitSources(titles, texts);
            if (chapters.isEmpty()) {
                throw AssistantKbModels.KbException.blocked(AssistantKbModels.ErrorCode.UNSUPPORTED_FORMAT, "导入文本为空");
            }
            deleteRecursively(tempWork);
            File chDir = new File(staging, AssistantKbModels.DIR_CHAPTERS);
            Files.createDirectories(chDir.toPath());
            Files.createDirectories(new File(staging, AssistantKbModels.DIR_INDEX).toPath());
            Files.createDirectories(new File(staging, AssistantKbModels.DIR_ARCHIVE).toPath());
            int totalChars = 0;
            JSONArray chaptersJson = new JSONArray();
            List<AssistantKbModels.IndexedChapter> indexed = new ArrayList<>(chapters.size());
            for (AssistantKbSplitter.SplitChapter ch : chapters) {
                writeUtf8(new File(chDir, ch.filename()), ch.content());
                totalChars += ch.charCount();
                chaptersJson.put(new AssistantKbModels.ChapterMeta(
                        ch.index(), ch.title(), ch.path(), ch.charCount(), ch.offsetStart(), ch.offsetEnd()).toJson());
                indexed.add(new AssistantKbModels.IndexedChapter(ch.index(), ch.path(), ch.title(), ch.charCount(), ch.content()));
            }
            writeUtf8(new File(staging, AssistantKbModels.CATALOG_PATH), AssistantKbModels.json(
                    "folderId", folderId, "name", displayName, "totalChars", totalChars,
                    "chapterCount", chapters.size(), "chapters", chaptersJson).toString());
            long now = clock.getAsLong();
            AssistantKbModels.FolderSummary summary = new AssistantKbModels.FolderSummary(
                    folderId, displayName, fn.trim(), ext, totalChars, chapters.size(),
                    now, now, chapters.size(), 0, chapters.size(), "idle", false, false);
            writeUtf8(new File(staging, AssistantKbModels.META_FILE), summary.toJson().toString());
            Files.move(staging.toPath(), new File(foldersRoot, folderId).toPath(), StandardCopyOption.REPLACE_EXISTING);
            searchIndex.replaceFolder(folderId, indexed);
            return AssistantKbModels.json("ok", true, "folder", summary.toJson(), "chapters", chaptersJson,
                    "elapsedMs", Math.round((System.nanoTime() - t0) / 10_000.0) / 100.0);
        } catch (Exception e) {
            deleteRecursively(staging);
            throw e;
        } finally {
            AssistantKbImportGuard.cleanupIfStaged(validatedFile);
        }
    }

    synchronized JSONObject listFolders() {
        List<AssistantKbModels.FolderSummary> list = new ArrayList<>();
        File[] dirs = foldersRoot.listFiles(f -> f.isDirectory() && !f.getName().startsWith("."));
        for (int i = 0; dirs != null && i < dirs.length; i++) {
            AssistantKbModels.FolderSummary meta = readMeta(dirs[i]);
            if (meta != null) {
                list.add(meta);
            }
        }
        list.sort(Comparator.comparingLong(AssistantKbModels.FolderSummary::updatedAtMs).reversed()
                .thenComparing(AssistantKbModels.FolderSummary::folderId));
        JSONArray arr = new JSONArray();
        list.forEach(item -> arr.put(item.toJson()));
        return AssistantKbModels.json("ok", true, "folders", arr);
    }

    synchronized JSONObject getTree(String rawFolderId) throws Exception {
        File dir = requireFolderDir(AssistantKbModels.validateFolderId(rawFolderId));
        AssistantKbModels.FolderSummary meta = requireMeta(dir);
        JSONArray chArr = new JSONArray();
        for (AssistantKbModels.ChapterMeta ch : readCatalog(dir)) {
            File f = AssistantKbModels.resolveInside(dir, ch.path());
            chArr.put(new AssistantKbModels.TreeEntry(f.getName(), ch.path(), "chapters",
                    f.isFile() ? f.length() : 0L, ch.charCount(), ch.index(), ch.title(),
                    f.isFile() ? f.lastModified() : meta.updatedAtMs()).toJson());
        }
        return AssistantKbModels.json("ok", true, "folder", meta.toJson(), "groups", AssistantKbModels.json(
                "chapters", chArr,
                "index", listGroupEntries(dir, AssistantKbModels.DIR_INDEX, "index"),
                "archive", listGroupEntries(dir, AssistantKbModels.DIR_ARCHIVE, "archive")));
    }

    synchronized JSONObject readRange(JSONObject req) throws Exception {
        String folderId = AssistantKbModels.validateFolderId(AssistantKbModels.optText(req, "folderId"));
        File dir = requireFolderDir(folderId);
        List<AssistantKbModels.ChapterMeta> catalog = readCatalog(dir);
        String rawPath = AssistantKbModels.optText(req, "path");
        AssistantKbModels.ChapterMeta matched;
        String relPath;
        if (rawPath != null && !rawPath.trim().isEmpty()) {
            relPath = AssistantKbModels.validateRelativePath(rawPath.trim(), false);
            matched = catalog.stream().filter(c -> c.path().equals(relPath)).findFirst().orElse(null);
        } else if (req.has("chapterIndex") && !req.isNull("chapterIndex")) {
            int wanted = req.optInt("chapterIndex", -1);
            matched = catalog.stream().filter(c -> c.index() == wanted).findFirst().orElse(null);
            if (matched == null) {
                throw AssistantKbModels.KbException.notFound("chapter not found: " + wanted);
            }
            relPath = matched.path();
        } else {
            throw AssistantKbModels.KbException.badRequest("missing path or chapterIndex");
        }
        File file = AssistantKbModels.resolveInside(dir, relPath);
        if (!file.isFile()) {
            throw AssistantKbModels.KbException.notFound("file not found: " + relPath);
        }
        String text = readUtf8(file);
        int total = AssistantKbModels.charCount(text);
        int off = Math.min(Math.max(0, req.optInt("offset", 0)), total);
        int lim = Math.max(1, Math.min(AssistantKbModels.MAX_READ_LIMIT, req.optInt("limit", AssistantKbModels.DEFAULT_READ_LIMIT)));
        int take = Math.min(lim, total - off);
        int sIdx = text.offsetByCodePoints(0, off);
        JSONObject out = AssistantKbModels.json("ok", true, "folderId", folderId, "path", relPath,
                "title", matched != null ? matched.title() : AssistantKbModels.stripExtension(relPath),
                "content", text.substring(sIdx, text.offsetByCodePoints(sIdx, take)),
                "offset", off, "limit", lim, "totalChars", total, "hasMore", off + take < total, "nextOffset", off + take);
        if (matched != null) {
            AssistantKbModels.put(out, "chapterIndex", matched.index());
        }
        return out;
    }

    synchronized JSONObject writeFile(JSONObject req) throws Exception {
        String folderId = AssistantKbModels.validateFolderId(AssistantKbModels.optText(req, "folderId"));
        String relPath = AssistantKbModels.validateRelativePath(AssistantKbModels.optText(req, "path"), true);
        String content = AssistantKbModels.optText(req, "content");
        if (content == null) {
            throw AssistantKbModels.KbException.badRequest("missing content");
        }
        File dir = requireFolderDir(folderId);
        File target = AssistantKbModels.resolveInside(dir, relPath);
        Files.createDirectories(target.getParentFile().toPath());
        writeUtf8(target, content);
        long now = clock.getAsLong();
        writeUtf8(new File(dir, AssistantKbModels.META_FILE),
                requireMeta(dir).syncedAfterWrite(relPath, content, now).toJson().toString());
        return AssistantKbModels.json("ok", true, "folderId", folderId, "path", relPath,
                "charCount", AssistantKbModels.charCount(content), "updatedAtMs", now);
    }

    synchronized JSONObject search(JSONObject req) throws Exception {
        long t0 = System.nanoTime();
        String folderId = AssistantKbModels.validateFolderId(AssistantKbModels.optText(req, "folderId"));
        String query = Optional.ofNullable(AssistantKbModels.optText(req, "query")).orElse("").trim();
        if (query.isEmpty()) {
            throw AssistantKbModels.KbException.badRequest("missing query");
        }
        File dir = requireFolderDir(folderId);
        AssistantKbModels.FolderSummary meta = requireMeta(dir);
        if (meta.chapterCount() > 0 && searchIndex.countFolder(folderId) == 0) {
            rebuildFolderIndex(dir, folderId);
        }
        Integer from = req.has("chapterFrom") && !req.isNull("chapterFrom") ? req.optInt("chapterFrom") : null;
        Integer to = req.has("chapterTo") && !req.isNull("chapterTo") ? req.optInt("chapterTo") : null;
        int lim = Math.max(1, Math.min(AssistantKbModels.MAX_SEARCH_LIMIT, req.optInt("limit", AssistantKbModels.DEFAULT_SEARCH_LIMIT)));
        List<String> tokens = AssistantKbSplitter.extractSearchTokens(query);
        JSONArray arr = new JSONArray();
        if (!tokens.isEmpty()) {
            searchIndex.search(folderId, query, tokens, from, to, lim).forEach(h -> arr.put(h.toJson()));
        }
        return AssistantKbModels.json("ok", true, "folderId", folderId, "engine", searchIndex.engineName(),
                "elapsedMs", Math.round((System.nanoTime() - t0) / 10_000.0) / 100.0,
                "totalChapters", meta.chapterCount(), "hits", arr);
    }

    synchronized JSONObject deleteFolder(String rawFolderId) throws Exception {
        String folderId = AssistantKbModels.validateFolderId(rawFolderId);
        boolean deleted = deleteRecursively(new File(foldersRoot, folderId));
        searchIndex.deleteFolder(folderId);
        return AssistantKbModels.json("ok", true, "deleted", deleted, "folderId", folderId);
    }

    synchronized void rebuildFolderIndex(File dir, String folderId) throws Exception {
        List<AssistantKbModels.IndexedChapter> docs = new ArrayList<>();
        for (AssistantKbModels.ChapterMeta ch : readCatalog(dir)) {
            File f = AssistantKbModels.resolveInside(dir, ch.path());
            if (f.isFile()) {
                docs.add(new AssistantKbModels.IndexedChapter(ch.index(), ch.path(), ch.title(), ch.charCount(), readUtf8(f)));
            }
        }
        searchIndex.replaceFolder(folderId, docs);
    }

    JSONObject handleApi(String path, String rawBody) {
        String rel = path == null ? "" : path.trim().replaceFirst("^/+", "");
        JSONObject obj;
        try {
            obj = new JSONObject(rawBody == null || rawBody.trim().isEmpty() ? "{}" : rawBody);
        } catch (Exception e) {
            return AssistantKbModels.reply(400, AssistantKbModels.json("ok", false, "error", "invalid json"));
        }
        try {
            return switch (rel) {
                case AssistantKbModels.ROUTE_PREFIX + "import" -> AssistantKbModels.reply(200, importDocument(obj));
                case AssistantKbModels.ROUTE_PREFIX + "list" -> AssistantKbModels.reply(200, listFolders());
                case AssistantKbModels.ROUTE_PREFIX + "tree" -> AssistantKbModels.reply(200, getTree(AssistantKbModels.optText(obj, "folderId")));
                case AssistantKbModels.ROUTE_PREFIX + "read-range" -> AssistantKbModels.reply(200, readRange(obj));
                case AssistantKbModels.ROUTE_PREFIX + "write-file" -> AssistantKbModels.reply(200, writeFile(obj));
                case AssistantKbModels.ROUTE_PREFIX + "search" -> AssistantKbModels.reply(200, search(obj));
                case AssistantKbModels.ROUTE_PREFIX + "delete" -> AssistantKbModels.reply(200, deleteFolder(AssistantKbModels.optText(obj, "folderId")));
                default -> AssistantKbModels.reply(404, AssistantKbModels.json("ok", false, "error", "unknown kb route"));
            };
        } catch (AssistantKbModels.KbException e) {
            return AssistantKbModels.reply(e.httpStatus, e.toBody());
        } catch (Exception e) {
            return AssistantKbModels.reply(500, AssistantKbModels.json("ok", false, "error",
                    e.getMessage() == null ? "assistant kb error" : e.getMessage()));
        }
    }

    private JSONArray listGroupEntries(File dir, String subName, String group) throws Exception {
        File[] raw = new File(dir, subName).listFiles(File::isFile);
        List<File> files = raw == null ? List.of() : new ArrayList<>(List.of(raw));
        files.sort((a, b) -> AssistantKbZipSupport.compareNatural(a.getName(), b.getName()));
        JSONArray arr = new JSONArray();
        for (File f : files) {
            int chars = f.length() <= 4L * 1024L * 1024L ? AssistantKbModels.charCount(readUtf8(f)) : 0;
            arr.put(new AssistantKbModels.TreeEntry(f.getName(), subName + "/" + f.getName(), group,
                    f.length(), chars, null, AssistantKbModels.stripExtension(f.getName()), f.lastModified()).toJson());
        }
        return arr;
    }

    private File requireFolderDir(String folderId) throws AssistantKbModels.KbException {
        File dir = new File(foldersRoot, folderId);
        if (!dir.isDirectory()) { throw AssistantKbModels.KbException.notFound("folder not found: " + folderId); }
        return dir;
    }

    private AssistantKbModels.FolderSummary readMeta(File dir) {
        File mf = new File(dir, AssistantKbModels.META_FILE);
        try {
            return mf.isFile() ? AssistantKbModels.FolderSummary.fromJson(new JSONObject(readUtf8(mf))) : null;
        } catch (Exception e) { return null; }
    }

    private AssistantKbModels.FolderSummary requireMeta(File dir) throws AssistantKbModels.KbException {
        AssistantKbModels.FolderSummary meta = readMeta(dir);
        if (meta == null) { throw AssistantKbModels.KbException.notFound("folder meta.json missing"); }
        return meta;
    }

    private List<AssistantKbModels.ChapterMeta> readCatalog(File dir) throws Exception {
        File cf = new File(dir, AssistantKbModels.CATALOG_PATH);
        List<AssistantKbModels.ChapterMeta> out = new ArrayList<>();
        if (cf.isFile()) {
            JSONArray arr = new JSONObject(readUtf8(cf)).optJSONArray("chapters");
            for (int i = 0; arr != null && i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item != null) { out.add(AssistantKbModels.ChapterMeta.fromJson(item)); }
            }
        }
        return out;
    }

    private static String readUtf8(File f) throws IOException { return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8); }
    private static void writeUtf8(File f, String c) throws IOException { Files.write(f.toPath(), c.getBytes(StandardCharsets.UTF_8)); }

    private static boolean deleteRecursively(File target) {
        if (target == null || !target.exists()) { return false; }
        try (Stream<Path> walk = Files.walk(target.toPath())) {
            walk.sorted(Comparator.reverseOrder()).map(Path::toFile).forEach(File::delete);
            return !target.exists();
        } catch (IOException e) { return target.delete(); }
    }
}
