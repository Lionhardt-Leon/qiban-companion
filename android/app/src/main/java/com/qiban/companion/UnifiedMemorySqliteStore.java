package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteException;
import android.database.sqlite.SQLiteStatement;
import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * Android SQLite CRUD and FTS5/FTS4/LIKE query execution adapter backed by
 * {@link UnifiedMemorySqliteSchema}. Called exclusively on "qiban-memory-sqlite".
 */
final class UnifiedMemorySqliteStore implements UnifiedMemoryStoreOps {
    private final UnifiedMemorySqliteSchema schema;

    UnifiedMemorySqliteStore(File dbFile) {
        this.schema = new UnifiedMemorySqliteSchema(dbFile);
    }

    static UnifiedMemoryIndex createIndex(File dbFile) {
        return new UnifiedMemoryIndex(
                new UnifiedMemorySqliteStore(dbFile),
                new UnifiedMemoryWalPolicy(),
                UnifiedMemorySqliteSchema::isAndroidMainThread,
                System::currentTimeMillis
        );
    }

    @Override
    public int upsertBatch(List<UnifiedMemoryCore.PreparedItem> items) {
        if (items == null || items.isEmpty()) {
            return 0;
        }
        return writeItemsInTransaction(items, false);
    }

    @Override
    public void backfillInitialAndMarkDone(List<UnifiedMemoryCore.PreparedItem> items) {
        writeItemsInTransaction(items, true);
    }

    private int writeItemsInTransaction(List<UnifiedMemoryCore.PreparedItem> items, boolean markInitialDone) {
        SQLiteDatabase db = schema.ensureOpen();
        if (db == null) {
            return -1;
        }
        db.beginTransactionNonExclusive();
        try {
            int written = (items != null && !items.isEmpty()) ? writePreparedItemsInTx(db, items) : 0;
            if (markInitialDone) {
                UnifiedMemorySqliteSchema.writeMeta(
                        db, UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE, "1");
            }
            db.setTransactionSuccessful();
            return written;
        } catch (Throwable ignored) {
            return -1;
        } finally {
            db.endTransaction();
        }
    }

    @Override
    public void replaceLines(
            String personaID,
            String scope,
            String source,
            List<UnifiedMemoryCore.PreparedItem> items
    ) {
        SQLiteDatabase db = schema.ensureOpen();
        if (db == null) {
            return;
        }
        String delIdxSql = UnifiedMemorySqlBuilder.deleteIndexByPersonaScopeSourceSql(schema.activeEngine());
        db.beginTransactionNonExclusive();
        try {
            if (!delIdxSql.isEmpty()) {
                db.execSQL(delIdxSql, new Object[] {personaID, scope, source});
            }
            db.execSQL(
                    "DELETE FROM memory_items WHERE persona_id=? AND scope=? AND source=?;",
                    new Object[] {personaID, scope, source}
            );
            if (items != null && !items.isEmpty()) {
                writePreparedItemsInTx(db, items);
            }
            db.setTransactionSuccessful();
        } catch (Throwable ignored) {
        } finally {
            db.endTransaction();
        }
    }

    @Override
    public boolean replaceChatStructured(List<UnifiedMemoryCore.PreparedItem> items) {
        SQLiteDatabase db = schema.ensureOpen();
        if (db == null) {
            return false;
        }
        String delIdxSql = UnifiedMemorySqlBuilder.deleteChatStructuredIndexSql(schema.activeEngine());
        db.beginTransactionNonExclusive();
        try {
            if (!delIdxSql.isEmpty()) {
                db.execSQL(delIdxSql);
            }
            db.execSQL(UnifiedMemorySqlBuilder.SQL_DELETE_CHAT_STRUCTURED_ITEMS);
            if (items != null && !items.isEmpty()) {
                writePreparedItemsInTx(db, items);
            }
            db.setTransactionSuccessful();
            return true;
        } catch (Throwable ignored) {
            return false;
        } finally {
            db.endTransaction();
        }
    }

    @Override
    public int deleteBatch(List<String> ids) {
        SQLiteDatabase db = schema.ensureOpen();
        if (ids == null || ids.isEmpty()) return 0;
        if (db == null) return -1;
        String delIdxSql = UnifiedMemorySqlBuilder.deleteIndexByIdSql(schema.activeEngine());
        int processed = 0;
        db.beginTransactionNonExclusive();
        try (SQLiteStatement delIdx = delIdxSql.isEmpty() ? null : db.compileStatement(delIdxSql);
             SQLiteStatement delItem = db.compileStatement(UnifiedMemorySqlBuilder.SQL_DELETE_ITEM)) {
            for (String raw : ids) {
                String clean = UnifiedMemoryCore.truncate(raw == null ? "" : raw.trim(), UnifiedMemoryCore.MAX_ID_CHARS);
                if (clean.isEmpty()) {
                    continue;
                }
                if (delIdx != null) {
                    delIdx.clearBindings();
                    delIdx.bindString(1, clean);
                    delIdx.executeUpdateDelete();
                }
                delItem.clearBindings();
                delItem.bindString(1, clean);
                delItem.executeUpdateDelete();
                processed++;
            }
            db.setTransactionSuccessful();
            return processed;
        } catch (Throwable ignored) {
            return -1;
        } finally {
            db.endTransaction();
        }
    }

    @Override
    public int deleteScope(String rpgScope) {
        SQLiteDatabase db = schema.ensureOpen();
        if (!UnifiedMemoryCore.isValidDeletableRpgScope(rpgScope)) return 0;
        if (db == null) return -1;
        String clean = rpgScope.trim();
        String delIdxSql = UnifiedMemorySqlBuilder.deleteIndexByScopeSql(schema.activeEngine());
        db.beginTransactionNonExclusive();
        try (SQLiteStatement delItem = db.compileStatement("DELETE FROM memory_items WHERE scope = ?;")) {
            if (!delIdxSql.isEmpty()) {
                db.execSQL(delIdxSql, new Object[] {clean});
            }
            delItem.bindString(1, clean);
            int deleted = delItem.executeUpdateDelete();
            db.setTransactionSuccessful();
            return deleted;
        } catch (Throwable ignored) {
            return -1;
        } finally {
            db.endTransaction();
        }
    }

    @Override
    public void rebuildAll(List<UnifiedMemoryCore.PreparedItem> items) {
        SQLiteDatabase db = schema.ensureOpen();
        if (db == null) {
            return;
        }
        String indexTable = UnifiedMemorySqlBuilder.indexTableName(schema.activeEngine());
        db.beginTransactionNonExclusive();
        try {
            db.execSQL("DELETE FROM memory_items;");
            if (!indexTable.isEmpty()) {
                db.execSQL("DELETE FROM " + indexTable + ";");
            }
            if (items != null && !items.isEmpty()) {
                writePreparedItemsInTx(db, items);
            }
            UnifiedMemorySqliteSchema.writeMeta(
                    db, UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE, "1");
            db.setTransactionSuccessful();
        } catch (Throwable ignored) {
        } finally {
            db.endTransaction();
        }
    }

    @Override
    public List<UnifiedMemoryCore.MemoryRecord> search(
            String query,
            String personaID,
            String scope,
            int limit,
            long nowSec
    ) {
        List<String> qTokens = UnifiedMemoryTextRanker.queryTokens(query);
        if (qTokens.isEmpty()) {
            return List.of();
        }
        SQLiteDatabase db = schema.ensureOpen();
        UnifiedMemoryCore.SearchEngine engine = schema.activeEngine();
        if (db == null || engine == UnifiedMemoryCore.SearchEngine.NONE) {
            return List.of();
        }
        UnifiedMemorySqlBuilder.SqlQuery built =
                UnifiedMemorySqlBuilder.buildSearchQuery(engine, qTokens, scope, personaID);
        if (built == null) {
            return List.of();
        }
        int totalDocs = schema.countOpen(db);
        boolean hasNativeBm25 = engine == UnifiedMemoryCore.SearchEngine.FTS5;
        List<UnifiedMemoryCore.CandidateDoc> candidates = new ArrayList<>();
        try (Cursor c = db.rawQuery(built.sql(), built.args())) {
            while (c != null && c.moveToNext()) {
                UnifiedMemoryCore.MemoryRecord rec = new UnifiedMemoryCore.MemoryRecord(
                        UnifiedMemorySqliteSchema.safeText(c, 0),
                        UnifiedMemorySqliteSchema.safeText(c, 1),
                        UnifiedMemorySqliteSchema.safeText(c, 2),
                        UnifiedMemorySqliteSchema.safeText(c, 3),
                        UnifiedMemorySqliteSchema.safeText(c, 4),
                        c.getDouble(5),
                        c.getLong(6)
                );
                double rawBm25 = hasNativeBm25 ? Math.max(0.0, -c.getDouble(7)) : 0.0;
                candidates.add(new UnifiedMemoryCore.CandidateDoc(rec, rawBm25, UnifiedMemorySqliteSchema.safeText(c, 8)));
            }
        } catch (SQLiteException ignored) {
            return List.of();
        }
        return UnifiedMemoryTextRanker.rankCandidates(qTokens, candidates, totalDocs, limit, nowSec, hasNativeBm25);
    }

    @Override
    public void logLife(String id, String personaID, String category, String detail, long createdAt) {
        UnifiedMemorySqliteAuxiliary.logLife(schema, id, personaID, category, detail, createdAt);
    }

    @Override
    public List<UnifiedMemoryCore.LifeLogRecord> recentLifeLogs(String personaID, int days, int limit, long nowSec) {
        return UnifiedMemorySqliteAuxiliary.recentLifeLogs(schema, personaID, days, limit, nowSec);
    }

    @Override
    public void saveProactive(
            String id,
            String personaID,
            String characterName,
            String content,
            long fireAt,
            long createdAt
    ) {
        UnifiedMemorySqliteAuxiliary.saveProactive(schema, id, personaID, characterName, content, fireAt, createdAt);
    }

    @Override
    public List<UnifiedMemoryCore.ProactiveRecord> popDueProactive(String personaID, long nowSec) {
        return UnifiedMemorySqliteAuxiliary.popDueProactive(schema, personaID, nowSec);
    }

    @Override
    public int count() {
        return schema.count();
    }

    @Override
    public boolean isInitialRebuildDone() {
        return schema.isInitialRebuildDone();
    }

    @Override
    public int countNonChat() {
        return schema.countNonChat();
    }

    @Override
    public long walBytes() {
        return schema.walBytes();
    }

    @Override
    public UnifiedMemoryCore.StorageMetrics storageMetrics() {
        return schema.storageMetrics();
    }

    @Override
    public UnifiedMemoryWalPolicy.CheckpointResult runCheckpoint(
            UnifiedMemoryWalPolicy.Mode mode,
            boolean onMainThread
    ) {
        return schema.runCheckpoint(mode, onMainThread);
    }

    @Override
    public void closeDatabase() {
        schema.closeDatabase();
    }

    private int writePreparedItemsInTx(SQLiteDatabase db, List<UnifiedMemoryCore.PreparedItem> items) {
        String delIdxSql = UnifiedMemorySqlBuilder.deleteIndexByIdSql(schema.activeEngine());
        String insIdxSql = UnifiedMemorySqlBuilder.insertIndexSql(schema.activeEngine());
        int written = 0;
        try (SQLiteStatement s1 = db.compileStatement(UnifiedMemorySqlBuilder.SQL_UPSERT_ITEM);
             SQLiteStatement s2 = delIdxSql.isEmpty() ? null : db.compileStatement(delIdxSql);
             SQLiteStatement s3 = insIdxSql.isEmpty() ? null : db.compileStatement(insIdxSql)) {
            for (UnifiedMemoryCore.PreparedItem p : items) {
                if (p == null) {
                    continue;
                }
                s1.clearBindings();
                s1.bindString(1, p.id());
                s1.bindString(2, p.personaID());
                s1.bindString(3, p.scope());
                s1.bindString(4, p.source());
                s1.bindString(5, p.content());
                s1.bindDouble(6, p.importance());
                s1.bindLong(7, p.createdAt());
                s1.executeInsert();
                if (s2 != null) {
                    s2.clearBindings();
                    s2.bindString(1, p.id());
                    s2.executeUpdateDelete();
                }
                if (s3 != null) {
                    s3.clearBindings();
                    s3.bindString(1, p.id());
                    s3.bindString(2, p.tokensJoined());
                    s3.executeInsert();
                }
                written++;
            }
        }
        return written;
    }
}
