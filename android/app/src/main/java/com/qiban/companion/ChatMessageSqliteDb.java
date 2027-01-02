package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.io.File;

/**
 * Android SQLite lifecycle, WAL configuration, foreign-key enforcement, checkpoint execution,
 * and low-level query primitives for chat-store.sqlite3.
 * Runs exclusively on the "qiban-chat-store-sqlite" background thread.
 */
final class ChatMessageSqliteDb {
    private final File dbFile;
    private SQLiteDatabase db;

    ChatMessageSqliteDb(File dbFile) {
        this.dbFile = dbFile;
    }

    File databaseFile() {
        return dbFile;
    }

    boolean hasExistingDatabase() {
        return (db != null && db.isOpen()) || (dbFile != null && dbFile.isFile());
    }

    SQLiteDatabase ensureOpen() throws ChatMessageStoreException {
        if (db != null && db.isOpen()) {
            return db;
        }
        if (dbFile == null) {
            throw ChatMessageStoreException.databaseUnavailable();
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
                execPragmaQuery(opened, ChatMessageSqlSchema.PRAGMA_JOURNAL_WAL);
            }
            try {
                opened.setForeignKeyConstraintsEnabled(true);
            } catch (Throwable ignored) {
            }
            execPragmaQuery(opened, ChatMessageSqlSchema.PRAGMA_FOREIGN_KEYS_ON);
            execPragmaQuery(opened, ChatMessageSqlSchema.PRAGMA_SYNCHRONOUS_NORMAL);
            execPragmaQuery(
                    opened,
                    ChatMessageSqlSchema.pragmaBusyTimeout(UnifiedMemoryWalPolicy.DEFAULT_BUSY_TIMEOUT_MS)
            );
            for (String ddl : ChatMessageSqlSchema.ALL_DDL_STATEMENTS) {
                opened.execSQL(ddl);
            }
            if (metaGet(opened, ChatMessageSqlSchema.META_SCHEMA_VERSION) == null) {
                metaSet(
                        opened,
                        ChatMessageSqlSchema.META_SCHEMA_VERSION,
                        String.valueOf(ChatMessageStoreCodec.SCHEMA_VERSION),
                        System.currentTimeMillis()
                );
            }
            db = opened;
            return db;
        } catch (ChatMessageStoreException cse) {
            throw cse;
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(
                    err.getMessage() == null ? err.getClass().getSimpleName() : err.getMessage()
            );
        }
    }

    long dbBytes() {
        return fileLength(dbFile);
    }

    long walBytes() {
        return dbFile == null ? 0L : fileLength(new File(dbFile.getPath() + "-wal"));
    }

    long shmBytes() {
        return dbFile == null ? 0L : fileLength(new File(dbFile.getPath() + "-shm"));
    }

    UnifiedMemoryWalPolicy.CheckpointResult runCheckpoint(
            UnifiedMemoryWalPolicy.Mode mode,
            boolean onMainThread
    ) {
        if (db == null || !db.isOpen()) {
            return null;
        }
        execPragmaQuery(db, ChatMessageSqlSchema.pragmaBusyTimeout(0));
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
            execPragmaQuery(
                    db,
                    ChatMessageSqlSchema.pragmaBusyTimeout(UnifiedMemoryWalPolicy.DEFAULT_BUSY_TIMEOUT_MS)
            );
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

    String metaGet(SQLiteDatabase database, String key) {
        try (Cursor c = database.rawQuery(ChatMessageSqlSchema.SQL_META_GET, new String[] {key})) {
            if (c != null && c.moveToFirst()) {
                return safeText(c, 0);
            }
        } catch (Throwable ignored) {
        }
        return null;
    }

    void metaSet(SQLiteDatabase database, String key, String valueJson, long updatedAt)
            throws ChatMessageStoreException {
        try (SQLiteStatement stmt = database.compileStatement(ChatMessageSqlSchema.SQL_META_UPSERT)) {
            stmt.bindString(1, key);
            stmt.bindString(2, valueJson == null ? "" : valueJson);
            stmt.bindLong(3, updatedAt);
            stmt.execute();
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        }
    }

    int queryInt(SQLiteDatabase database, String sql, String... args) {
        try (Cursor c = database.rawQuery(sql, args.length == 0 ? null : args)) {
            if (c != null && c.moveToFirst()) {
                return c.getInt(0);
            }
        } catch (Throwable ignored) {
        }
        return 0;
    }

    long queryLong(SQLiteDatabase database, String sql, String... args) {
        try (Cursor c = database.rawQuery(sql, args.length == 0 ? null : args)) {
            if (c != null && c.moveToFirst()) {
                return c.getLong(0);
            }
        } catch (Throwable ignored) {
        }
        return 0L;
    }

    String queryFirstString(SQLiteDatabase database, String sql, String... args) {
        try (Cursor c = database.rawQuery(sql, args.length == 0 ? null : args)) {
            if (c != null && c.moveToFirst()) {
                return safeText(c, 0);
            }
        } catch (Throwable ignored) {
        }
        return "";
    }

    static String safeText(Cursor c, int idx) {
        String s = c.getString(idx);
        return s == null ? "" : s;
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
