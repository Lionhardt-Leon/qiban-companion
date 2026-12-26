package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Shared SQLite row helpers for character list loading, conversation stubs,
 * per-conversation statistics recalculation, and conversation metadata upsert.
 */
final class ChatMessageSqliteRowHelper {
    record ConversationStats(int count, long lastMessageAt, long lastSeq) {}

    private ChatMessageSqliteRowHelper() {}

    static JSONArray loadCharacters(ChatMessageSqliteDb dbHelper, SQLiteDatabase database) {
        Map<String, JSONObject> byKey = new LinkedHashMap<>();
        try (Cursor c = database.rawQuery(ChatMessageSqlSchema.SQL_META_SELECT_CHARS, null)) {
            while (c != null && c.moveToNext()) {
                String key = ChatMessageSqliteDb.safeText(c, 0);
                if (key.startsWith(ChatMessageSqlSchema.META_CHAR_PREFIX)) {
                    JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(ChatMessageSqliteDb.safeText(c, 1));
                    if (obj != null) {
                        byKey.put(key.substring(ChatMessageSqlSchema.META_CHAR_PREFIX.length()), obj);
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        JSONArray ordered = new JSONArray();
        Set<String> seen = new LinkedHashSet<>();
        List<String> order = ChatMessageStoreCodec.decodeStringList(
                dbHelper.metaGet(database, ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON)
        );
        for (String cid : order) {
            JSONObject obj = byKey.get(cid);
            if (obj != null && seen.add(cid)) {
                ordered.put(obj);
            }
        }
        List<String> remaining = new ArrayList<>(byKey.keySet());
        Collections.sort(remaining);
        for (String key : remaining) {
            if (!seen.contains(key)) {
                ordered.put(byKey.get(key));
            }
        }
        return ordered;
    }

    static void ensureConversationStub(ChatMessageSqliteDb dbHelper, SQLiteDatabase database, String convId, long nowMs)
            throws ChatMessageStoreException {
        try (Cursor c = database.rawQuery(ChatMessageSqlSchema.SQL_CHECK_CONV_EXISTS, new String[] {convId})) {
            if (c != null && c.moveToFirst()) {
                return;
            }
        }
        JSONObject stub = new JSONObject();
        try {
            stub.put("id", convId);
            stub.put("type", "private");
            stub.put("mode", "companion");
            stub.put("title", "");
            stub.put("createdAt", nowMs);
            stub.put("updatedAt", nowMs);
        } catch (JSONException ignored) {
        }
        String stubJson = ChatMessageStoreCodec.encodeCanonicalJson(stub);
        int nextOrder = dbHelper.queryInt(database, ChatMessageSqlSchema.SQL_NEXT_SORT_ORDER);
        try (SQLiteStatement ins = database.compileStatement(ChatMessageSqlSchema.SQL_INSERT_CONV_STUB)) {
            ins.bindString(1, convId);
            ins.bindLong(2, nextOrder);
            ins.bindLong(3, nowMs);
            ins.bindLong(4, nowMs);
            ins.bindString(5, stubJson);
            ins.executeInsert();
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        }
    }

    static ConversationStats recalcConversationStats(
            SQLiteDatabase database,
            String convId,
            Long newLastSeq,
            boolean updateTimestamp
    ) throws ChatMessageStoreException {
        int msgCount = 0;
        long maxCreated = 0L;
        long maxSeq = 0L;
        try (Cursor c = database.rawQuery(ChatMessageSqlSchema.SQL_AGG_CONV_MESSAGES, new String[] {convId})) {
            if (c != null && c.moveToFirst()) {
                msgCount = c.getInt(0);
                maxCreated = c.getLong(1);
                maxSeq = c.getLong(2);
            }
        }
        long oldLastSeq = 0L;
        long oldUpdatedAt = 0L;
        String oldMetaJson = "{}";
        try (Cursor c = database.rawQuery(ChatMessageSqlSchema.SQL_SELECT_CONV_STATS_PREV, new String[] {convId})) {
            if (c != null && c.moveToFirst()) {
                oldLastSeq = c.getLong(0);
                oldUpdatedAt = c.getLong(1);
                oldMetaJson = ChatMessageSqliteDb.safeText(c, 2);
            }
        }
        long resolvedSeq = Math.max(oldLastSeq, Math.max(maxSeq, newLastSeq == null ? 0L : newLastSeq));
        long resolvedUpdated = (updateTimestamp && maxCreated > oldUpdatedAt) ? maxCreated : oldUpdatedAt;
        String nextMetaJson = oldMetaJson;
        if (resolvedUpdated != oldUpdatedAt) {
            JSONObject metaDict = ChatMessageStoreCodec.decodeJsonObject(oldMetaJson);
            if (metaDict != null) {
                try {
                    metaDict.put("updatedAt", resolvedUpdated);
                    nextMetaJson = ChatMessageStoreCodec.encodeCanonicalJson(metaDict);
                } catch (Exception ignored) {
                }
            }
        }
        try (SQLiteStatement upd = database.compileStatement(ChatMessageSqlSchema.SQL_UPDATE_CONV_STATS)) {
            upd.bindLong(1, msgCount);
            upd.bindLong(2, maxCreated);
            upd.bindLong(3, resolvedSeq);
            upd.bindLong(4, resolvedUpdated);
            upd.bindString(5, nextMetaJson);
            upd.bindString(6, convId);
            upd.executeUpdateDelete();
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        }
        return new ConversationStats(msgCount, maxCreated, resolvedSeq);
    }

    static void upsertConversationMeta(
            ChatMessageSqliteDb dbHelper,
            SQLiteDatabase database,
            JSONObject conv,
            Integer sortOrder,
            boolean inList,
            Boolean hasMessagesBucket,
            long nowMs
    ) throws ChatMessageStoreException {
        ChatMessageStoreModels.PreparedConversation p = ChatMessageStoreCodec.prepareConversation(conv, nowMs);
        boolean exists = false;
        int prevOrder = 0;
        int prevBucket = 1;
        try (Cursor c = database.rawQuery(
                ChatMessageSqlSchema.SQL_SELECT_CONV_ORDER_BUCKET, new String[] {p.convId()})) {
            if (c != null && c.moveToFirst()) {
                exists = true;
                prevOrder = c.getInt(0);
                prevBucket = c.getInt(1);
            }
        }
        int resolvedOrder = sortOrder != null
                ? sortOrder
                : (exists ? prevOrder : dbHelper.queryInt(database, ChatMessageSqlSchema.SQL_NEXT_SORT_ORDER));
        int resolvedBucket = hasMessagesBucket != null ? (hasMessagesBucket ? 1 : 0) : prevBucket;
        String sql = exists ? ChatMessageSqlSchema.SQL_UPDATE_CONV_META : ChatMessageSqlSchema.SQL_INSERT_CONV_META;
        try (SQLiteStatement stmt = database.compileStatement(sql)) {
            stmt.bindString(1, p.convType());
            stmt.bindString(2, p.mode());
            stmt.bindString(3, p.title());
            stmt.bindLong(4, p.unreadCount());
            stmt.bindLong(5, p.pinned());
            stmt.bindString(6, p.summaryUpToId());
            stmt.bindLong(7, p.summaryUpdatedAt());
            stmt.bindLong(8, resolvedOrder);
            stmt.bindLong(9, p.createdAt());
            stmt.bindLong(10, p.updatedAt());
            stmt.bindLong(11, inList ? 1L : 0L);
            stmt.bindLong(12, resolvedBucket);
            stmt.bindString(13, p.metaJson());
            stmt.bindString(14, p.convId());
            stmt.execute();
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        }
    }
}
