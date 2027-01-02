package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import android.os.Looper;
import java.io.File;
import java.util.List;

/**
 * Android SQLite lifecycle, WAL configuration, runtime FTS5 -> FTS4 -> LIKE capability probing,
 * engine-switch backfill, and WAL PRAGMA checkpoint execution owned on the dedicated SQLite thread.
 */
final class UnifiedMemorySqliteSchema {
    private static final String META_SEARCH_ENGINE = "search_engine";

    private final File dbFile;
    private SQLiteDatabase db;
    private UnifiedMemoryCore.SearchEngine activeEngine = UnifiedMemoryCore.SearchEngine.NONE;

    UnifiedMemorySqliteSchema(File dbFile) {
        this.dbFile = dbFile;
    }

    static boolean isAndroidMainThread() {
        try {
            Looper main = Looper.getMainLooper();
            return main != null && Looper.myLooper() == main;
        } catch (Throwable ignored) {
            return false;
        }
    }

    UnifiedMemoryCore.SearchEngine activeEngine() {
        return activeEngine;
    }

    SQLiteDatabase ensureOpen() {
        if (db != null && db.isOpen()) {
            return db;
        }
        try {
            File parent = dbFile.getParentFile();
            if (parent != null && !parent.isDirectory()) {
                parent.mkdirs();
            }
            SQLiteDatabase opened = SQLiteDatabase.openDatabase(
                    dbFile.getPath(),
                    null,
                    SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.CREATE_IF_NECESSARY
            );
            try {
                opened.enableWriteAheadLogging();
            } catch (Throwable ignored) {
                execPragmaQuery(opened, "PRAGMA journal_mode=WAL;");
            }
            execPragmaQuery(opened, "PRAGMA busy_timeout=" + UnifiedMemoryWalPolicy.DEFAULT_BUSY_TIMEOUT_MS + ";");
            execPragmaQuery(opened, "PRAGMA synchronous=NORMAL;");
            opened.execSQL(UnifiedMemorySqlBuilder.SQL_CREATE_MEMORY_ITEMS);
            opened.execSQL(UnifiedMemorySqlBuilder.SQL_CREATE_MEMORY_SCOPE_IDX);
            opened.execSQL(UnifiedMemorySqlBuilder.SQL_CREATE_LIFE_LOGS);
            opened.execSQL(UnifiedMemorySqlBuilder.SQL_CREATE_LIFE_LOGS_IDX);
            opened.execSQL(UnifiedMemorySqlBuilder.SQL_CREATE_PENDING_PROACTIVE);
            opened.execSQL(UnifiedMemorySqlBuilder.SQL_CREATE_MEMORY_META);
            activeEngine = probeAndInitSearchEngine(opened);
            db = opened;
            return db;
        } catch (Throwable ignored) {
            return null;
        }
    }

    int count() {
        SQLiteDatabase database = ensureOpen();
        return database == null ? 0 : countOpen(database);
    }

    boolean isInitialRebuildDone() {
        SQLiteDatabase database = ensureOpen();
        return database != null && "1".equals(readMeta(database, UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE));
    }

    int countNonChat() {
        SQLiteDatabase database = ensureOpen();
        if (database == null) {
            return 0;
        }
        try (Cursor c = database.rawQuery("SELECT COUNT(*) FROM memory_items WHERE source != 'chat';", null)) {
            if (c != null && c.moveToFirst()) {
                return c.getInt(0);
            }
        } catch (Throwable ignored) {
        }
        return 0;
    }

    int countOpen(SQLiteDatabase database) {
        try (Cursor c = database.rawQuery("SELECT COUNT(*) FROM memory_items;", null)) {
            if (c != null && c.moveToFirst()) {
                return c.getInt(0);
            }
        } catch (Throwable ignored) {
        }
        return 0;
    }

    long walBytes() {
        return fileLength(new File(dbFile.getPath() + "-wal"));
    }

    UnifiedMemoryCore.StorageMetrics storageMetrics() {
        SQLiteDatabase database = ensureOpen();
        long dbBytes = fileLength(dbFile);
        long wal = walBytes();
        long shm = fileLength(new File(dbFile.getPath() + "-shm"));
        if (database == null) {
            return new UnifiedMemoryCore.StorageMetrics(false, UnifiedMemoryCore.SearchEngine.NONE, dbBytes, wal, shm, 0);
        }
        return new UnifiedMemoryCore.StorageMetrics(true, activeEngine, dbBytes, wal, shm, countOpen(database));
    }

    UnifiedMemoryWalPolicy.CheckpointResult runCheckpoint(
            UnifiedMemoryWalPolicy.Mode mode,
            boolean onMainThread
    ) {
        if (db == null || !db.isOpen()) {
            return null;
        }
        execPragmaQuery(db, "PRAGMA busy_timeout=0;");
        try (Cursor c = db.rawQuery(mode.pragmaSql, null)) {
            if (c != null && c.moveToFirst()) {
                return UnifiedMemoryWalPolicy.CheckpointResult.fromPragmaRow(
                        mode, onMainThread, c.getInt(0), c.getInt(1), c.getInt(2));
            }
            return UnifiedMemoryWalPolicy.CheckpointResult.failedResult(mode, onMainThread);
        } catch (Throwable err) {
            return UnifiedMemoryWalPolicy.isBusyException(err)
                    ? UnifiedMemoryWalPolicy.CheckpointResult.busyResult(mode, onMainThread)
                    : UnifiedMemoryWalPolicy.CheckpointResult.failedResult(mode, onMainThread);
        } finally {
            execPragmaQuery(db, "PRAGMA busy_timeout=" + UnifiedMemoryWalPolicy.DEFAULT_BUSY_TIMEOUT_MS + ";");
        }
    }

    void closeDatabase() {
        if (db != null) {
            try {
                if (db.isOpen()) {
                    db.close();
                }
            } catch (Throwable ignored) {
            }
            db = null;
        }
    }

    static String safeText(Cursor c, int idx) {
        String s = c.getString(idx);
        return s == null ? "" : s;
    }

    private UnifiedMemoryCore.SearchEngine probeAndInitSearchEngine(SQLiteDatabase database) {
        UnifiedMemoryCore.SearchEngine detected = UnifiedMemoryCore.SearchEngine.LIKE;
        if (tryInitEngine(database, UnifiedMemorySqlBuilder.SQL_CREATE_FTS5, UnifiedMemorySqlBuilder.SQL_PROBE_FTS5)) {
            detected = UnifiedMemoryCore.SearchEngine.FTS5;
        } else if (tryInitEngine(database, UnifiedMemorySqlBuilder.SQL_CREATE_FTS4, UnifiedMemorySqlBuilder.SQL_PROBE_FTS4)) {
            detected = UnifiedMemoryCore.SearchEngine.FTS4;
        } else {
            database.execSQL(UnifiedMemorySqlBuilder.SQL_CREATE_TOKENS_TABLE);
        }
        String prevRaw = readMeta(database, META_SEARCH_ENGINE);
        UnifiedMemoryCore.SearchEngine prev = UnifiedMemoryCore.SearchEngine.fromWireName(prevRaw);
        if (prev != detected) {
            backfillIndexFromItems(database, detected);
            writeMeta(database, META_SEARCH_ENGINE, detected.wireName);
        }
        return detected;
    }

    private static boolean tryInitEngine(SQLiteDatabase database, String createSql, String probeSql) {
        try {
            database.execSQL(createSql);
            try (Cursor c = database.rawQuery(probeSql, null)) {
                if (c != null) {
                    c.moveToFirst();
                }
            }
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static void backfillIndexFromItems(SQLiteDatabase database, UnifiedMemoryCore.SearchEngine engine) {
        String table = UnifiedMemorySqlBuilder.indexTableName(engine);
        String insertSql = UnifiedMemorySqlBuilder.insertIndexSql(engine);
        if (table.isEmpty() || insertSql.isEmpty()) {
            return;
        }
        database.beginTransactionNonExclusive();
        try {
            database.execSQL("DELETE FROM " + table + ";");
            try (Cursor c = database.rawQuery("SELECT id, content FROM memory_items;", null);
                 SQLiteStatement ins = database.compileStatement(insertSql)) {
                while (c != null && c.moveToNext()) {
                    String id = safeText(c, 0);
                    List<String> tokens = UnifiedMemoryTextRanker.tokenize(safeText(c, 1));
                    if (id.isEmpty() || tokens.isEmpty()) {
                        continue;
                    }
                    ins.clearBindings();
                    ins.bindString(1, id);
                    ins.bindString(2, String.join(" ", tokens));
                    ins.executeInsert();
                }
            }
            database.setTransactionSuccessful();
        } catch (Throwable ignored) {
        } finally {
            database.endTransaction();
        }
    }

    static String readMeta(SQLiteDatabase database, String key) {
        try (Cursor c = database.rawQuery("SELECT value FROM memory_meta WHERE key = ?;", new String[] {key})) {
            if (c != null && c.moveToFirst()) {
                return safeText(c, 0);
            }
        } catch (Throwable ignored) {
        }
        return "";
    }

    static void writeMeta(SQLiteDatabase database, String key, String value) {
        try (SQLiteStatement stmt = database.compileStatement(
                "INSERT OR REPLACE INTO memory_meta(key, value) VALUES(?, ?);")) {
            stmt.bindString(1, key);
            stmt.bindString(2, value == null ? "" : value);
            stmt.executeInsert();
        } catch (Throwable ignored) {
        }
    }

    private static void execPragmaQuery(SQLiteDatabase database, String sql) {
        try (Cursor c = database.rawQuery(sql, null)) {
            if (c != null) {
                c.moveToFirst();
            }
        } catch (Throwable ignored) {
        }
    }

    private static long fileLength(File file) {
        return file != null && file.isFile() ? Math.max(0L, file.length()) : 0L;
    }
}
