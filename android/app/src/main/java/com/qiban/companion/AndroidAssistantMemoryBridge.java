package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import android.util.Log;
import java.io.File;
import java.util.*;
import org.json.JSONObject;

/**
 * Android host bridge for isolated assistant memory ({@code <privateRoot>/AssistantCore/assistant-memory.sqlite3}):
 * WAL SQLite Layer 1 core memory + Layer 2 FTS5 -> FTS4 -> LIKE history recall reading active chat-store.sqlite3
 * read-only for {@code mode = 'assistant' AND conv_type = 'private'} only, pruning non-assistant/deleted chats.
 */
final class AndroidAssistantMemoryBridge implements AssistantMemoryStore.CoreBackend, AssistantMemoryStore.HistorySearchBackend {
    private static final Map<MainActivity, AndroidAssistantMemoryBridge> ATTACHED =
            Collections.synchronizedMap(new WeakHashMap<>());
    private static final List<String> DDL = List.of(
            "CREATE TABLE IF NOT EXISTS assistant_core_memory(id TEXT PRIMARY KEY, scope TEXT NOT NULL DEFAULT 'assistant' CHECK(scope='assistant'), category TEXT NOT NULL, content TEXT NOT NULL, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL);",
            "CREATE TABLE IF NOT EXISTS assistant_history_convs(conv_id TEXT PRIMARY KEY, title TEXT NOT NULL, msg_count INTEGER NOT NULL, last_seq INTEGER NOT NULL, payload_bytes INTEGER NOT NULL);",
            "CREATE TABLE IF NOT EXISTS assistant_history_docs(doc_id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id TEXT NOT NULL, msg_id TEXT NOT NULL, seq INTEGER NOT NULL, role TEXT NOT NULL, session_title TEXT NOT NULL, created_at_ms INTEGER NOT NULL, text_content TEXT NOT NULL, UNIQUE(conv_id, msg_id));",
            "CREATE INDEX IF NOT EXISTS idx_assistant_history_time ON assistant_history_docs(created_at_ms);",
            "CREATE TABLE IF NOT EXISTS assistant_history_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);"
    );
    private static final String DOC_COLS = "d.conv_id, d.msg_id, d.role, d.session_title, d.created_at_ms, d.text_content";
    private static final String TIME_FILTER = " AND d.created_at_ms >= ? AND d.created_at_ms <= ? AND d.conv_id != ?";

    private final File dbFile;
    private final PackLibrary packs;
    final AssistantMemoryStore store;
    private SQLiteDatabase db;
    private String engine = "like";
    private boolean closed;

    AndroidAssistantMemoryBridge(File dbFile, PackLibrary packs) {
        this.dbFile = dbFile;
        this.packs = packs;
        this.store = new AssistantMemoryStore(this, this, System::currentTimeMillis);
    }

    static AndroidAssistantMemoryBridge attach(MainActivity app, File privateRoot, PackLibrary packs) {
        if (app == null || privateRoot == null) {
            return null;
        }
        File file = new File(new File(privateRoot, "AssistantCore"), "assistant-memory.sqlite3");
        AndroidAssistantMemoryBridge bridge = new AndroidAssistantMemoryBridge(file, packs);
        AndroidAssistantMemoryBridge prev = ATTACHED.put(app, bridge);
        if (prev != null) {
            prev.close();
        }
        return bridge;
    }

    static JSONObject handleCommand(MainActivity app, JSONObject body) throws Exception {
        AndroidAssistantMemoryBridge bridge = (app == null || app.isDestroyedState()) ? null : ATTACHED.get(app);
        if (bridge == null) {
            return AssistantMemoryStore.reply(503, new JSONObject().put("ok", false).put("error", "assistant memory unavailable"));
        }
        return bridge.store.handleApi(body != null ? body.optString("path", "") : "", body != null ? body.optString("body", "") : "");
    }

    static AndroidAssistantMemoryBridge attachedFor(MainActivity app) {
        return (app == null || app.isDestroyedState()) ? null : ATTACHED.get(app);
    }

    static void closeAsync(MainActivity app) {
        AndroidAssistantMemoryBridge bridge = app == null ? null : ATTACHED.remove(app);
        if (bridge == null) {
            return;
        }
        Thread t = new Thread(bridge::close, "qiban-assistant-memory-close");
        t.setDaemon(true);
        t.start();
    }

    synchronized void close() {
        closed = true;
        if (db != null) {
            try { db.close(); } catch (Throwable ignored) {}
            db = null;
        }
    }

    @Override
    public synchronized List<AssistantMemoryStore.CoreItem> load() {
        SQLiteDatabase d = requireOpen();
        List<AssistantMemoryStore.CoreItem> out = new ArrayList<>();
        try (Cursor c = d.rawQuery("SELECT id, category, content, created_at_ms, updated_at_ms FROM assistant_core_memory WHERE scope = 'assistant' ORDER BY created_at_ms ASC, id ASC;", null)) {
            while (c.moveToNext()) {
                out.add(new AssistantMemoryStore.CoreItem(c.getString(0), c.getString(1), c.getString(2), c.getLong(3), c.getLong(4)));
            }
        }
        return out;
    }

    @Override
    public synchronized void save(List<AssistantMemoryStore.CoreItem> items) {
        SQLiteDatabase d = requireOpen();
        d.beginTransactionNonExclusive();
        try (SQLiteStatement ins = d.compileStatement("INSERT INTO assistant_core_memory(id, scope, category, content, created_at_ms, updated_at_ms) VALUES(?, 'assistant', ?, ?, ?, ?);")) {
            d.execSQL("DELETE FROM assistant_core_memory;");
            for (AssistantMemoryStore.CoreItem it : items) {
                ins.clearBindings();
                ins.bindString(1, it.id());
                ins.bindString(2, it.category());
                ins.bindString(3, it.content());
                ins.bindLong(4, it.createdAtMs());
                ins.bindLong(5, it.updatedAtMs());
                ins.executeInsert();
            }
            d.setTransactionSuccessful();
        } finally {
            d.endTransaction();
        }
    }

    @Override
    public synchronized AssistantMemoryStore.RecallResult search(AssistantMemoryStore.RecallQuery q) {
        SQLiteDatabase d = requireOpen();
        syncFromChatStore(d);
        List<AssistantMemoryStore.HistoryDoc> candidates = new ArrayList<>();
        List<String> args = new ArrayList<>();
        String sql;
        if ("fts5".equals(engine)) {
            sql = "SELECT " + DOC_COLS + " FROM assistant_history_fts JOIN assistant_history_docs d ON d.doc_id = assistant_history_fts.rowid WHERE assistant_history_fts MATCH ?" + TIME_FILTER + " ORDER BY bm25(assistant_history_fts) LIMIT 160;";
            args.add(UnifiedMemoryTextRanker.buildFts5MatchExpr(q.tokens()));
        } else if ("fts4".equals(engine)) {
            sql = "SELECT " + DOC_COLS + " FROM assistant_history_fts4 JOIN assistant_history_docs d ON d.doc_id = assistant_history_fts4.docid WHERE assistant_history_fts4 MATCH ?" + TIME_FILTER + " ORDER BY d.created_at_ms DESC LIMIT 240;";
            args.add(UnifiedMemoryTextRanker.buildFts4MatchExpr(q.tokens()));
        } else {
            StringBuilder like = new StringBuilder();
            for (String tok : q.tokens().subList(0, Math.min(8, q.tokens().size()))) {
                like.append(like.length() == 0 ? "" : " OR ").append("LOWER(d.text_content) LIKE ? ESCAPE '\\'");
                args.add("%" + UnifiedMemoryTextRanker.escapeLikePattern(tok) + "%");
            }
            sql = "SELECT " + DOC_COLS + " FROM assistant_history_docs d WHERE (" + like + ")" + TIME_FILTER + " ORDER BY d.created_at_ms DESC LIMIT 240;";
        }
        Collections.addAll(args, String.valueOf(q.fromMs()), String.valueOf(q.toMs()), q.excludeSessionId());
        try (Cursor c = d.rawQuery(sql, args.toArray(new String[0]))) {
            while (c.moveToNext()) {
                candidates.add(new AssistantMemoryStore.HistoryDoc(c.getString(0), "private", AssistantMemoryStore.SCOPE,
                        c.getString(1), c.getString(2), c.getString(3), c.getLong(4), c.getString(5)));
            }
        } catch (Throwable ignored) {
            candidates.clear();
        }
        return new AssistantMemoryStore.RecallResult(engine, (int) longQuery(d, "SELECT COUNT(*) FROM assistant_history_docs;"),
                AssistantMemoryStore.rankDocs(candidates, q));
    }

    synchronized void rebuildHistoryIndex() {
        if (closed) {
            return;
        }
        SQLiteDatabase d = requireOpen();
        deleteDocs(d, "1 = 1", new String[0]);
        d.execSQL("DELETE FROM assistant_history_convs;");
        syncFromChatStore(d);
    }

    private void syncFromChatStore(SQLiteDatabase d) {
        File chatFile = AndroidChatStoreHostBridge.resolveDbFile(packs);
        Map<String, String> allowed = new HashMap<>();
        SQLiteDatabase chat = null;
        try {
            if (chatFile != null && chatFile.isFile()) {
                try {
                    chat = SQLiteDatabase.openDatabase(chatFile.getPath(), null, SQLiteDatabase.OPEN_READONLY);
                } catch (Throwable roErr) {
                    Log.w("QibanAssistantMemory", "OPEN_READONLY failed, retrying query_only: " + roErr.getMessage());
                    chat = SQLiteDatabase.openDatabase(chatFile.getPath(), null, SQLiteDatabase.OPEN_READWRITE);
                    try (Cursor qo = chat.rawQuery("PRAGMA query_only = ON;", null)) {
                        qo.moveToFirst();
                    }
                }
                try (Cursor bc = chat.rawQuery("PRAGMA busy_timeout = 3000;", null)) {
                    bc.moveToFirst();
                }
                try (Cursor c = chat.rawQuery("SELECT conv_id, title FROM chat_conversations WHERE mode = 'assistant' AND conv_type = 'private';", null)) {
                    while (c.moveToNext()) {
                        allowed.put(c.getString(0), c.getString(1) == null ? "" : c.getString(1));
                    }
                }
            }
            pruneDisallowed(d, allowed.keySet());
            for (Map.Entry<String, String> e : allowed.entrySet()) {
                syncConversation(d, chat, e.getKey(), e.getValue());
            }
        } catch (Throwable err) {
            Log.w("QibanAssistantMemory", "syncFromChatStore failed: " + err.getMessage(), err);
            if (chatFile == null || !chatFile.isFile()) {
                pruneDisallowed(d, Set.of());
            }
        } finally {
            if (chat != null) {
                chat.close();
            }
        }
    }

    private void pruneDisallowed(SQLiteDatabase d, Set<String> allowed) {
        List<String> stale = new ArrayList<>();
        try (Cursor c = d.rawQuery("SELECT conv_id FROM assistant_history_convs UNION SELECT DISTINCT conv_id FROM assistant_history_docs;", null)) {
            while (c.moveToNext()) {
                if (!allowed.contains(c.getString(0))) { stale.add(c.getString(0)); }
            }
        }
        for (String convId : stale) {
            deleteDocs(d, "conv_id = ?", new String[] {convId});
            d.execSQL("DELETE FROM assistant_history_convs WHERE conv_id = ?;", new Object[] {convId});
        }
    }

    private void syncConversation(SQLiteDatabase d, SQLiteDatabase chat, String convId, String title) {
        String[] arg = {convId};
        long[] now = new long[3];
        try (Cursor c = chat.rawQuery("SELECT COUNT(*), COALESCE(MAX(seq), 0), COALESCE(SUM(LENGTH(payload_json)), 0) FROM chat_messages WHERE conv_id = ?;", arg)) {
            if (c.moveToFirst()) { now = new long[] {c.getLong(0), c.getLong(1), c.getLong(2)}; }
        }
        long[] stored = null;
        String storedTitle = "";
        try (Cursor c = d.rawQuery("SELECT msg_count, last_seq, payload_bytes, title FROM assistant_history_convs WHERE conv_id = ?;", arg)) {
            if (c.moveToFirst()) {
                stored = new long[] {c.getLong(0), c.getLong(1), c.getLong(2)};
                storedTitle = c.getString(3);
            }
        }
        boolean sameStats = stored != null && stored[0] == now[0] && stored[1] == now[1] && stored[2] == now[2];
        if (sameStats && title.equals(storedTitle)) {
            return;
        }
        d.beginTransactionNonExclusive();
        try {
            if (!sameStats) {
                boolean append = stored != null && now[1] > stored[1];
                if (!append) { deleteDocs(d, "conv_id = ?", arg); }
                long[] added = indexRows(d, chat, convId, title, append ? stored[1] : Long.MIN_VALUE);
                if (append && (stored[0] + added[0] != now[0] || stored[2] + added[1] != now[2])) {
                    deleteDocs(d, "conv_id = ?", arg);
                    indexRows(d, chat, convId, title, Long.MIN_VALUE);
                }
            }
            d.execSQL("UPDATE assistant_history_docs SET session_title = ? WHERE conv_id = ?;", new Object[] {title, convId});
            d.execSQL("INSERT OR REPLACE INTO assistant_history_convs(conv_id, title, msg_count, last_seq, payload_bytes) VALUES(?, ?, ?, ?, ?);",
                    new Object[] {convId, title, now[0], now[1], now[2]});
            d.setTransactionSuccessful();
        } finally {
            d.endTransaction();
        }
    }

    private long[] indexRows(SQLiteDatabase d, SQLiteDatabase chat, String convId, String title, long afterSeq) {
        long rows = 0;
        long bytes = 0;
        String fts = ftsTable();
        try (Cursor c = chat.rawQuery("SELECT msg_id, seq, role, created_at, payload_json, LENGTH(payload_json) FROM chat_messages WHERE conv_id = ? AND seq > ? ORDER BY seq ASC;",
                new String[] {convId, String.valueOf(afterSeq)});
             SQLiteStatement ins = d.compileStatement("INSERT INTO assistant_history_docs(conv_id, msg_id, seq, role, session_title, created_at_ms, text_content) VALUES(?, ?, ?, ?, ?, ?, ?);")) {
            while (c.moveToNext()) {
                rows++;
                bytes += c.getLong(5);
                AssistantMemoryStore.HistoryDoc doc = AssistantMemoryStore.docFromPayload(
                        convId, title, c.getString(0), c.getString(2), c.getLong(3), c.getString(4));
                List<String> tokens = doc == null ? List.of() : UnifiedMemoryTextRanker.tokenize(doc.text());
                if (doc == null || tokens.isEmpty()) {
                    continue;
                }
                deleteDocs(d, "conv_id = ? AND msg_id = ?", new String[] {convId, doc.msgId()});
                ins.clearBindings();
                ins.bindString(1, convId);
                ins.bindString(2, doc.msgId());
                ins.bindLong(3, c.getLong(1));
                ins.bindString(4, doc.role());
                ins.bindString(5, title);
                ins.bindLong(6, doc.createdAtMs());
                ins.bindString(7, doc.text());
                long docId = ins.executeInsert();
                if (!fts.isEmpty() && docId > 0) {
                    d.execSQL("INSERT INTO " + fts + "(rowid, tokens) VALUES(?, ?);", new Object[] {docId, String.join(" ", tokens)});
                }
            }
        }
        return new long[] {rows, bytes};
    }

    private void deleteDocs(SQLiteDatabase d, String where, String[] args) {
        String fts = ftsTable();
        if (!fts.isEmpty()) {
            d.execSQL("DELETE FROM " + fts + " WHERE rowid IN (SELECT doc_id FROM assistant_history_docs WHERE " + where + ");", args);
        }
        d.execSQL("DELETE FROM assistant_history_docs WHERE " + where + ";", args);
    }

    private String ftsTable() {
        return "fts5".equals(engine) ? "assistant_history_fts" : ("fts4".equals(engine) ? "assistant_history_fts4" : "");
    }

    private SQLiteDatabase requireOpen() {
        if (closed) { throw new IllegalStateException("assistant memory closed"); }
        if (db != null && db.isOpen()) { return db; }
        File parent = dbFile.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            throw new IllegalStateException("cannot create AssistantCore directory");
        }
        SQLiteDatabase opened = SQLiteDatabase.openDatabase(dbFile.getPath(), null,
                SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.CREATE_IF_NECESSARY);
        opened.enableWriteAheadLogging();
        for (String sql : DDL) { opened.execSQL(sql); }
        if (tryEngine(opened, "CREATE VIRTUAL TABLE IF NOT EXISTS assistant_history_fts USING fts5(tokens);",
                "SELECT rowid FROM assistant_history_fts WHERE assistant_history_fts MATCH '\"qibanprobe\"' LIMIT 0;")) {
            engine = "fts5";
        } else if (tryEngine(opened, "CREATE VIRTUAL TABLE IF NOT EXISTS assistant_history_fts4 USING fts4(tokens);",
                "SELECT docid FROM assistant_history_fts4 WHERE assistant_history_fts4 MATCH 'qibanprobe*' LIMIT 0;")) {
            engine = "fts4";
        } else {
            engine = "like";
        }
        String prev = "";
        try (Cursor c = opened.rawQuery("SELECT value FROM assistant_history_meta WHERE key = 'engine';", null)) {
            if (c.moveToFirst()) { prev = c.getString(0); }
        }
        if (!engine.equals(prev)) {
            opened.execSQL("DELETE FROM assistant_history_docs;");
            opened.execSQL("DELETE FROM assistant_history_convs;");
            opened.execSQL("INSERT OR REPLACE INTO assistant_history_meta(key, value) VALUES('engine', ?);", new Object[] {engine});
        }
        db = opened;
        return db;
    }

    private static boolean tryEngine(SQLiteDatabase d, String createSql, String probeSql) {
        try {
            d.execSQL(createSql);
            try (Cursor c = d.rawQuery(probeSql, null)) { c.moveToFirst(); }
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static long longQuery(SQLiteDatabase d, String sql) {
        try (Cursor c = d.rawQuery(sql, null)) { return c.moveToFirst() ? c.getLong(0) : 0L; }
        catch (Throwable ignored) { return 0L; }
    }
}
