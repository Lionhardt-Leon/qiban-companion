package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.WeakHashMap;
import org.json.JSONObject;

/**
 * Android host bridge for Wave 4C local folder knowledge base:
 * stores raw folders in {@code <privateRoot>/AssistantCore/KnowledgeFolders/} and
 * derived sidecar SQLite WAL index in {@code <cacheRoot>/QibanKbIndex/kb-index.sqlite3}
 * with automatic FTS5 -> FTS4 -> LIKE downgrade and corruption self-healing.
 */
final class AndroidAssistantKbBridge implements AssistantKbQuerySupport.SortableKbSearchIndex {
    private static final Map<MainActivity, AndroidAssistantKbBridge> ATTACHED =
            Collections.synchronizedMap(new WeakHashMap<>());
    private static final List<String> DDL = List.of(
            "CREATE TABLE IF NOT EXISTS kb_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);",
            "CREATE TABLE IF NOT EXISTS kb_chapters("
                    + "doc_id INTEGER PRIMARY KEY AUTOINCREMENT, "
                    + "folder_id TEXT NOT NULL, "
                    + "chapter_index INTEGER NOT NULL, "
                    + "path TEXT NOT NULL, "
                    + "title TEXT NOT NULL, "
                    + "char_count INTEGER NOT NULL, "
                    + "content TEXT NOT NULL, "
                    + "UNIQUE(folder_id, chapter_index));",
            "CREATE INDEX IF NOT EXISTS idx_kb_chapters_folder ON kb_chapters(folder_id, chapter_index);"
    );
    private static final String COLS = "d.chapter_index, d.path, d.title, d.char_count, d.content";

    private final File dbFile;
    final AssistantKbStore store;
    private SQLiteDatabase db;
    private String engine = "like";
    private boolean closed;

    AndroidAssistantKbBridge(File foldersRoot, File dbFile) {
        this(foldersRoot, dbFile, List.of(AssistantKbImportGuard.defaultStagingRoot()));
    }

    AndroidAssistantKbBridge(File foldersRoot, File dbFile, List<File> allowedImportRoots) {
        this.dbFile = dbFile;
        this.store = new AssistantKbStore(foldersRoot, this, System::currentTimeMillis, allowedImportRoots);
    }

    static AndroidAssistantKbBridge attach(MainActivity app, File privateRoot, File cacheRoot) {
        if (app == null || privateRoot == null || cacheRoot == null) {
            return null;
        }
        File foldersRoot = new File(new File(privateRoot, "AssistantCore"), "KnowledgeFolders");
        File indexDb = new File(new File(cacheRoot, "QibanKbIndex"), "kb-index.sqlite3");
        File stagingRoot = new File(cacheRoot, AssistantKbImportGuard.STAGING_DIR_NAME);
        AndroidAssistantKbBridge bridge = new AndroidAssistantKbBridge(foldersRoot, indexDb, List.of(stagingRoot));
        AndroidAssistantKbBridge prev = ATTACHED.put(app, bridge);
        if (prev != null) {
            prev.close();
        }
        return bridge;
    }

    static AssistantKbStore attachedStore(MainActivity app) {
        AndroidAssistantKbBridge bridge = (app == null || app.isDestroyedState()) ? null : ATTACHED.get(app);
        return bridge == null ? null : bridge.store;
    }

    static JSONObject handleCommand(MainActivity app, JSONObject body) throws Exception {
        AndroidAssistantKbBridge bridge = (app == null || app.isDestroyedState()) ? null : ATTACHED.get(app);
        if (bridge == null) {
            return AssistantKbModels.reply(503, AssistantKbModels.json("ok", false, "error", "assistant kb unavailable"));
        }
        String path = body != null ? body.optString("path", "") : "";
        String rawBody = body != null ? body.optString("body", "") : "";
        return bridge.store.handleApi(path, rawBody);
    }

    static void closeAsync(MainActivity app) {
        AndroidAssistantKbBridge bridge = app == null ? null : ATTACHED.remove(app);
        if (bridge == null) {
            return;
        }
        Thread t = new Thread(bridge::close, "qiban-assistant-kb-close");
        t.setDaemon(true);
        t.start();
    }

    synchronized void close() {
        closed = true;
        if (db != null) {
            try {
                db.close();
            } catch (Throwable ignored) {
            }
            db = null;
        }
    }

    @Override
    public synchronized String engineName() {
        try {
            requireOpen();
        } catch (Throwable ignored) {
        }
        return engine;
    }

    @Override
    public synchronized void replaceFolder(String folderId, List<AssistantKbModels.IndexedChapter> chapters) {
        SQLiteDatabase d = requireOpen();
        String fts = ftsTable();
        d.beginTransactionNonExclusive();
        try (SQLiteStatement ins = d.compileStatement(
                "INSERT INTO kb_chapters(folder_id, chapter_index, path, title, char_count, content) VALUES(?, ?, ?, ?, ?, ?);"
        )) {
            deleteFolderLocked(d, folderId);
            for (AssistantKbModels.IndexedChapter ch : chapters) {
                ins.clearBindings();
                ins.bindString(1, folderId);
                ins.bindLong(2, ch.chapterIndex());
                ins.bindString(3, ch.path());
                ins.bindString(4, ch.title());
                ins.bindLong(5, ch.charCount());
                ins.bindString(6, ch.content());
                long docId = ins.executeInsert();
                if (!fts.isEmpty() && docId > 0) {
                    List<String> tokens = UnifiedMemoryTextRanker.tokenize(ch.title() + " " + ch.content());
                    if (!tokens.isEmpty()) {
                        d.execSQL(
                                "INSERT INTO " + fts + "(rowid, tokens) VALUES(?, ?);",
                                new Object[] {docId, String.join(" ", tokens)}
                        );
                    }
                }
            }
            d.setTransactionSuccessful();
        } finally {
            d.endTransaction();
        }
    }

    @Override
    public synchronized void deleteFolder(String folderId) {
        SQLiteDatabase d = requireOpen();
        d.beginTransactionNonExclusive();
        try {
            deleteFolderLocked(d, folderId);
            d.setTransactionSuccessful();
        } finally {
            d.endTransaction();
        }
    }

    @Override
    public synchronized int countFolder(String folderId) {
        SQLiteDatabase d = requireOpen();
        try (Cursor c = d.rawQuery("SELECT COUNT(*) FROM kb_chapters WHERE folder_id = ?;", new String[] {folderId})) {
            return c.moveToFirst() ? (int) c.getLong(0) : 0;
        } catch (Throwable ignored) {
            return 0;
        }
    }

    @Override
    public synchronized List<AssistantKbModels.SearchHit> search(
            String folderId, String query, List<String> tokens,
            Integer chapterFrom, Integer chapterTo, int limit
    ) {
        return searchSorted(folderId, query, tokens, chapterFrom, chapterTo, limit,
                AssistantKbQuerySupport.SearchSort.RELEVANCE);
    }

    @Override
    public synchronized List<AssistantKbModels.SearchHit> searchSorted(
            String folderId, String query, List<String> tokens,
            Integer chapterFrom, Integer chapterTo, int limit,
            AssistantKbQuerySupport.SearchSort sort
    ) {
        SQLiteDatabase d = requireOpen();
        List<AssistantKbModels.IndexedChapter> candidates = new ArrayList<>();
        List<String> args = new ArrayList<>();
        StringBuilder where = new StringBuilder();
        String order = AssistantKbQuerySupport.sqlOrderClause(engine, sort);
        String sql;
        if ("fts5".equals(engine)) {
            args.add(UnifiedMemoryTextRanker.buildFts5MatchExpr(tokens));
            where.append(" WHERE kb_chapters_fts MATCH ? AND d.folder_id = ?");
            args.add(folderId);
            appendRangeFilter(where, args, chapterFrom, chapterTo);
            sql = "SELECT " + COLS + " FROM kb_chapters_fts JOIN kb_chapters d ON d.doc_id = kb_chapters_fts.rowid"
                    + where + order;
        } else if ("fts4".equals(engine)) {
            args.add(UnifiedMemoryTextRanker.buildFts4MatchExpr(tokens));
            where.append(" WHERE kb_chapters_fts4 MATCH ? AND d.folder_id = ?");
            args.add(folderId);
            appendRangeFilter(where, args, chapterFrom, chapterTo);
            sql = "SELECT " + COLS + " FROM kb_chapters_fts4 JOIN kb_chapters d ON d.doc_id = kb_chapters_fts4.docid"
                    + where + order;
        } else {
            if (tokens == null || tokens.isEmpty()) {
                return List.of();
            }
            StringBuilder like = new StringBuilder();
            int cap = Math.min(8, tokens.size());
            for (int i = 0; i < cap; i++) {
                if (i > 0) {
                    like.append(" OR ");
                }
                like.append("LOWER(d.content) LIKE ? ESCAPE '\\'");
                args.add("%" + UnifiedMemoryTextRanker.escapeLikePattern(tokens.get(i)) + "%");
            }
            where.append(" WHERE (").append(like).append(") AND d.folder_id = ?");
            args.add(folderId);
            appendRangeFilter(where, args, chapterFrom, chapterTo);
            sql = "SELECT " + COLS + " FROM kb_chapters d" + where + order;
        }
        try (Cursor c = d.rawQuery(sql, args.toArray(new String[0]))) {
            while (c.moveToNext()) {
                candidates.add(new AssistantKbModels.IndexedChapter(
                        c.getInt(0), c.getString(1), c.getString(2), c.getInt(3), c.getString(4)
                ));
            }
        } catch (Throwable err) {
            String msg = err.getMessage() == null ? "" : err.getMessage().toLowerCase(Locale.ROOT);
            if (err instanceof android.database.sqlite.SQLiteDatabaseCorruptException
                    || msg.contains("malformed") || msg.contains("corrupt")) {
                resetCorruptDatabase();
            }
            return List.of();
        }
        return AssistantKbQuerySupport.rankChapterCandidates(candidates, tokens, chapterFrom, chapterTo, limit, sort);
    }

    private void appendRangeFilter(
            StringBuilder where, List<String> args, Integer chapterFrom, Integer chapterTo
    ) {
        if (chapterFrom != null) {
            where.append(" AND d.chapter_index >= ?");
            args.add(String.valueOf(chapterFrom));
        }
        if (chapterTo != null) {
            where.append(" AND d.chapter_index <= ?");
            args.add(String.valueOf(chapterTo));
        }
    }

    private void deleteFolderLocked(SQLiteDatabase d, String folderId) {
        String fts = ftsTable();
        String[] arg = new String[] {folderId};
        if (!fts.isEmpty()) {
            d.execSQL("DELETE FROM " + fts + " WHERE rowid IN (SELECT doc_id FROM kb_chapters WHERE folder_id = ?);", arg);
        }
        d.execSQL("DELETE FROM kb_chapters WHERE folder_id = ?;", arg);
    }

    private String ftsTable() {
        if ("fts5".equals(engine)) {
            return "kb_chapters_fts";
        }
        if ("fts4".equals(engine)) {
            return "kb_chapters_fts4";
        }
        return "";
    }

    private SQLiteDatabase requireOpen() {
        if (closed) {
            throw new IllegalStateException("assistant kb closed");
        }
        if (db != null && db.isOpen()) {
            return db;
        }
        try {
            db = openAndInitDatabase();
            return db;
        } catch (Throwable err) {
            resetCorruptDatabase();
            db = openAndInitDatabase();
            return db;
        }
    }

    private SQLiteDatabase openAndInitDatabase() {
        File parent = dbFile.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new IllegalStateException("cannot create QibanKbIndex directory");
        }
        SQLiteDatabase opened = SQLiteDatabase.openDatabase(
                dbFile.getPath(), null, SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.CREATE_IF_NECESSARY
        );
        opened.enableWriteAheadLogging();
        for (String sql : DDL) {
            opened.execSQL(sql);
        }
        if (tryEngine(opened, "CREATE VIRTUAL TABLE IF NOT EXISTS kb_chapters_fts USING fts5(tokens);",
                "SELECT rowid FROM kb_chapters_fts WHERE kb_chapters_fts MATCH '\"qibanprobe\"' LIMIT 0;")) {
            engine = "fts5";
        } else if (tryEngine(opened, "CREATE VIRTUAL TABLE IF NOT EXISTS kb_chapters_fts4 USING fts4(tokens);",
                "SELECT docid FROM kb_chapters_fts4 WHERE kb_chapters_fts4 MATCH 'qibanprobe*' LIMIT 0;")) {
            engine = "fts4";
        } else {
            engine = "like";
        }
        String prev = "";
        try (Cursor c = opened.rawQuery("SELECT value FROM kb_meta WHERE key = 'engine';", null)) {
            if (c.moveToFirst()) {
                prev = c.getString(0);
            }
        }
        if (!engine.equals(prev)) {
            opened.execSQL("DELETE FROM kb_chapters;");
            opened.execSQL("INSERT OR REPLACE INTO kb_meta(key, value) VALUES('engine', ?);", new Object[] {engine});
        }
        return opened;
    }

    private void resetCorruptDatabase() {
        if (db != null) {
            try {
                db.close();
            } catch (Throwable ignored) {
            }
            db = null;
        }
        deleteQuietly(dbFile);
        deleteQuietly(new File(dbFile.getPath() + "-wal"));
        deleteQuietly(new File(dbFile.getPath() + "-shm"));
    }

    private static void deleteQuietly(File f) {
        if (f != null && f.exists()) {
            f.delete();
        }
    }

    private static boolean tryEngine(SQLiteDatabase d, String createSql, String probeSql) {
        try {
            d.execSQL(createSql);
            try (Cursor c = d.rawQuery(probeSql, null)) {
                c.moveToFirst();
            }
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }
}
