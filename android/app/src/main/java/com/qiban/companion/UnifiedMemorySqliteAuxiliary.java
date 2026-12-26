package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.util.ArrayList;
import java.util.List;

/**
 * Android SQLite CRUD helper for auxiliary memory tables (`life_logs` and `pending_proactive`).
 * Called exclusively on "qiban-memory-sqlite" via {@link UnifiedMemorySqliteStore}.
 */
final class UnifiedMemorySqliteAuxiliary {
    private UnifiedMemorySqliteAuxiliary() {}

    static void logLife(
            UnifiedMemorySqliteSchema schema,
            String id,
            String personaID,
            String category,
            String detail,
            long createdAt
    ) {
        String cat = UnifiedMemoryCore.truncate(category == null ? "" : category.trim(), 32);
        String body = UnifiedMemoryCore.truncate(detail == null ? "" : detail.trim(), 240);
        String cleanId = UnifiedMemoryCore.truncate(id == null ? "" : id.trim(), 120);
        if (cat.isEmpty() || body.isEmpty() || cleanId.isEmpty()) {
            return;
        }
        SQLiteDatabase db = schema.ensureOpen();
        if (db == null) {
            return;
        }
        String pid = UnifiedMemoryCore.normalizePersonaID(
                personaID == null || personaID.trim().isEmpty() ? "global" : personaID);
        try (SQLiteStatement stmt = db.compileStatement(
                "INSERT OR REPLACE INTO life_logs(id,persona_id,category,detail,created_at) VALUES(?,?,?,?,?);")) {
            stmt.bindString(1, cleanId);
            stmt.bindString(2, pid);
            stmt.bindString(3, cat);
            stmt.bindString(4, body);
            stmt.bindLong(5, createdAt);
            stmt.executeInsert();
        } catch (Throwable ignored) {
        }
    }

    static List<UnifiedMemoryCore.LifeLogRecord> recentLifeLogs(
            UnifiedMemorySqliteSchema schema,
            String personaID,
            int days,
            int limit,
            long nowSec
    ) {
        SQLiteDatabase db = schema.ensureOpen();
        if (db == null) {
            return List.of();
        }
        String pid = UnifiedMemoryCore.normalizePersonaID(personaID);
        long cutoff = nowSec - Math.max(1, days) * 86_400L;
        int cap = Math.max(1, Math.min(10, limit));
        String sql = "SELECT id,persona_id,category,detail,created_at FROM life_logs "
                + "WHERE created_at >= ? AND created_at <= ? AND (persona_id = ? OR persona_id = 'global') "
                + "ORDER BY created_at DESC LIMIT ?;";
        List<UnifiedMemoryCore.LifeLogRecord> out = new ArrayList<>();
        try (Cursor c = db.rawQuery(sql, new String[] {
                String.valueOf(cutoff),
                String.valueOf(nowSec + 300L),
                pid,
                String.valueOf(cap)
        })) {
            while (c != null && c.moveToNext()) {
                out.add(new UnifiedMemoryCore.LifeLogRecord(
                        UnifiedMemorySqliteSchema.safeText(c, 0),
                        UnifiedMemorySqliteSchema.safeText(c, 1),
                        UnifiedMemorySqliteSchema.safeText(c, 2),
                        UnifiedMemorySqliteSchema.safeText(c, 3),
                        c.getLong(4)
                ));
            }
        } catch (Throwable ignored) {
        }
        return out;
    }

    static void saveProactive(
            UnifiedMemorySqliteSchema schema,
            String id,
            String personaID,
            String characterName,
            String content,
            long fireAt,
            long createdAt
    ) {
        String clean = UnifiedMemoryCore.truncate(content == null ? "" : content.trim(), 300);
        if (clean.isEmpty()) {
            return;
        }
        SQLiteDatabase db = schema.ensureOpen();
        if (db == null) {
            return;
        }
        String pid = UnifiedMemoryCore.normalizePersonaID(
                personaID == null || personaID.trim().isEmpty() ? "default" : personaID);
        try (SQLiteStatement stmt = db.compileStatement(
                "INSERT OR REPLACE INTO pending_proactive(id,persona_id,character_name,content,fire_at,consumed,created_at) "
                        + "VALUES(?,?,?,?,?,0,?);")) {
            stmt.bindString(1, UnifiedMemoryCore.truncate(id == null ? "" : id.trim(), 120));
            stmt.bindString(2, pid);
            stmt.bindString(3, UnifiedMemoryCore.truncate(characterName == null ? "" : characterName, 80));
            stmt.bindString(4, clean);
            stmt.bindLong(5, fireAt);
            stmt.bindLong(6, createdAt);
            stmt.executeInsert();
        } catch (Throwable ignored) {
        }
    }

    static List<UnifiedMemoryCore.ProactiveRecord> popDueProactive(
            UnifiedMemorySqliteSchema schema,
            String personaID,
            long nowSec
    ) {
        SQLiteDatabase db = schema.ensureOpen();
        if (db == null) {
            return List.of();
        }
        String filter = personaID != null ? UnifiedMemoryCore.normalizePersonaID(personaID) : "";
        String sql = filter.isEmpty()
                ? "SELECT id,persona_id,character_name,content,fire_at FROM pending_proactive "
                        + "WHERE consumed=0 AND fire_at<=? ORDER BY fire_at ASC LIMIT 5;"
                : "SELECT id,persona_id,character_name,content,fire_at FROM pending_proactive "
                        + "WHERE consumed=0 AND fire_at<=? AND persona_id=? ORDER BY fire_at ASC LIMIT 5;";
        String[] args = filter.isEmpty()
                ? new String[] {String.valueOf(nowSec)}
                : new String[] {String.valueOf(nowSec), filter};
        List<UnifiedMemoryCore.ProactiveRecord> out = new ArrayList<>();
        db.beginTransactionNonExclusive();
        try {
            try (Cursor c = db.rawQuery(sql, args)) {
                while (c != null && c.moveToNext()) {
                    out.add(new UnifiedMemoryCore.ProactiveRecord(
                            UnifiedMemorySqliteSchema.safeText(c, 0),
                            UnifiedMemorySqliteSchema.safeText(c, 1),
                            UnifiedMemorySqliteSchema.safeText(c, 2),
                            UnifiedMemorySqliteSchema.safeText(c, 3),
                            c.getLong(4)
                    ));
                }
            }
            if (!out.isEmpty()) {
                try (SQLiteStatement upd = db.compileStatement(
                        "UPDATE pending_proactive SET consumed=1 WHERE id=?;")) {
                    for (UnifiedMemoryCore.ProactiveRecord row : out) {
                        upd.clearBindings();
                        upd.bindString(1, row.id());
                        upd.executeUpdateDelete();
                    }
                }
            }
            db.setTransactionSuccessful();
        } catch (Throwable ignored) {
            return List.of();
        } finally {
            db.endTransaction();
        }
        return out;
    }
}
