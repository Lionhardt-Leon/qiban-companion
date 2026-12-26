package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Lossless reconstruction of the legacy fritia_next_chat_store JSON object from SQLite
 * (preserving extra root keys, character order, in_list conversations, empty buckets,
 * orphan buckets, and exact message payload_json order).
 */
final class ChatMessageSqliteExportOps {
    private ChatMessageSqliteExportOps() {}

    static JSONObject exportLegacyStoreObject(ChatMessageSqliteDb dbHelper)
            throws ChatMessageStoreException {
        SQLiteDatabase db = dbHelper.ensureOpen();
        JSONObject root = ChatMessageStoreCodec.decodeJsonObject(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_EXTRA_ROOT_JSON)
        );
        if (root == null) {
            root = new JSONObject();
        }
        try {
            Integer verObj = ChatMessageStoreCodec.extractInt(
                    dbHelper.metaGet(db, ChatMessageSqlSchema.META_STORE_VERSION)
            );
            root.put("version", verObj == null ? 1 : verObj);
            String activeId = ChatMessageStoreCodec.decodeJsonString(
                    dbHelper.metaGet(db, ChatMessageSqlSchema.META_ACTIVE_CONV_ID)
            );
            root.put("activeConversationId", activeId == null ? "" : activeId);
            Long updObj = ChatMessageStoreCodec.extractLong(
                    dbHelper.metaGet(db, ChatMessageSqlSchema.META_STORE_UPDATED_AT)
            );
            root.put("updatedAt", updObj == null ? 0L : updObj);
            root.put("characters", ChatMessageSqliteRowHelper.loadCharacters(dbHelper, db));

            JSONArray conversations = new JSONArray();
            Map<String, JSONArray> messagesByConv = new LinkedHashMap<>();
            try (Cursor c = db.rawQuery(ChatMessageSqlSchema.SQL_EXPORT_CONVS, null)) {
                while (c != null && c.moveToNext()) {
                    String cid = ChatMessageSqliteDb.safeText(c, 0);
                    boolean inList = c.getInt(1) != 0;
                    boolean hasBucket = c.getInt(2) != 0;
                    if (inList) {
                        JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(ChatMessageSqliteDb.safeText(c, 3));
                        if (obj != null) {
                            conversations.put(obj);
                        }
                    }
                    if (hasBucket) {
                        messagesByConv.put(cid, new JSONArray());
                    }
                }
            }
            try (Cursor c = db.rawQuery(ChatMessageSqlSchema.SQL_EXPORT_MSGS, null)) {
                while (c != null && c.moveToNext()) {
                    String cid = ChatMessageSqliteDb.safeText(c, 0);
                    JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(ChatMessageSqliteDb.safeText(c, 1));
                    messagesByConv.computeIfAbsent(cid, k -> new JSONArray())
                            .put(obj != null ? obj : new JSONObject());
                }
            }
            JSONObject messagesObj = new JSONObject();
            for (Map.Entry<String, JSONArray> e : messagesByConv.entrySet()) {
                messagesObj.put(e.getKey(), e.getValue());
            }
            root.put("conversations", conversations);
            root.put("messages", messagesObj);
            return root;
        } catch (JSONException e) {
            throw ChatMessageStoreException.sqliteFailure(e.getMessage());
        }
    }
}
