package com.qiban.companion;

import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Incremental metadata patching (characters, conversations, root extra keys) for
 * {@link ChatMessageSqliteStore}. Never rewrites chat_messages and marks
 * chat_meta['sqlite_authoritative'] = "1" on commit.
 */
final class ChatMessageSqliteMetaOps {
    private ChatMessageSqliteMetaOps() {}

    static ChatMessageStoreModels.MetaPatchResult patchMeta(
            ChatMessageSqliteDb dbHelper,
            JSONObject patch,
            long nowMs
    ) throws ChatMessageStoreException {
        if (patch == null) {
            throw ChatMessageStoreException.invalidJson("meta patch must be a JSON object");
        }
        SQLiteDatabase db = dbHelper.ensureOpen();
        db.beginTransactionNonExclusive();
        try {
            Integer ver = ChatMessageStoreCodec.extractInt(patch.opt("version"));
            if (ver != null) {
                dbHelper.metaSet(db, ChatMessageSqlSchema.META_STORE_VERSION, String.valueOf(ver), nowMs);
            }
            String activePatch = ChatMessageStoreCodec.optStrictString(patch, "activeConversationId");
            if (activePatch != null) {
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                        ChatMessageStoreCodec.encodeJsonString(activePatch),
                        nowMs
                );
            }
            Long updObj = ChatMessageStoreCodec.extractLong(patch.opt("updatedAt"));
            long nextUpdatedAt = updObj == null ? nowMs : updObj;
            dbHelper.metaSet(db, ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(nextUpdatedAt), nowMs);

            applyExtraPatch(dbHelper, db, patch, nowMs);
            applyCharacterPatch(dbHelper, db, patch, nowMs);
            applyConversationPatch(dbHelper, db, patch, nowMs);
            dbHelper.metaSet(db, ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1", nowMs);

            int convCount = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CONVS_IN_LIST);
            int charCount = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CHARS);
            String activeId = ChatMessageStoreCodec.decodeJsonString(
                    dbHelper.metaGet(db, ChatMessageSqlSchema.META_ACTIVE_CONV_ID)
            );
            db.setTransactionSuccessful();
            return new ChatMessageStoreModels.MetaPatchResult(
                    convCount, charCount, activeId == null ? "" : activeId, nextUpdatedAt
            );
        } catch (ChatMessageStoreException cse) {
            throw cse;
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        } finally {
            db.endTransaction();
        }
    }

    private static void applyExtraPatch(
            ChatMessageSqliteDb dbHelper,
            SQLiteDatabase db,
            JSONObject patch,
            long nowMs
    ) throws ChatMessageStoreException, JSONException {
        JSONObject extraPatch = patch.optJSONObject("extra");
        if (extraPatch == null) {
            return;
        }
        boolean replace = Boolean.TRUE.equals(ChatMessageStoreCodec.extractBool(patch.opt("replaceExtra")));
        JSONObject merged = replace
                ? new JSONObject()
                : ChatMessageStoreCodec.decodeJsonObject(dbHelper.metaGet(db, ChatMessageSqlSchema.META_EXTRA_ROOT_JSON));
        if (merged == null) {
            merged = new JSONObject();
        }
        for (String k : ChatMessageJsonCanonical.objectKeys(extraPatch)) {
            if (ChatMessageStoreCodec.ROOT_KNOWN_KEYS.contains(k)) {
                continue;
            }
            if (extraPatch.isNull(k)) {
                merged.remove(k);
            } else {
                merged.put(k, extraPatch.opt(k));
            }
        }
        dbHelper.metaSet(
                db,
                ChatMessageSqlSchema.META_EXTRA_ROOT_JSON,
                ChatMessageStoreCodec.encodeCanonicalJson(merged),
                nowMs
        );
    }

    private static void applyCharacterPatch(
            ChatMessageSqliteDb dbHelper,
            SQLiteDatabase db,
            JSONObject patch,
            long nowMs
    ) throws ChatMessageStoreException {
        List<String> order = ChatMessageStoreCodec.decodeStringList(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON)
        );
        JSONArray fullChars = patch.optJSONArray("characters");
        if (fullChars != null) {
            db.execSQL(ChatMessageSqlSchema.SQL_META_DELETE_ALL_CHARS);
            JSONArray newOrder = new JSONArray();
            for (int i = 0; i < fullChars.length(); i++) {
                JSONObject ch = fullChars.optJSONObject(i);
                if (ch == null) {
                    continue;
                }
                String rawId = ChatMessageStoreCodec.optStrictString(ch, "id");
                String keyId = (rawId == null || rawId.trim().isEmpty()) ? ("__idx_" + i) : rawId.trim();
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_CHAR_PREFIX + keyId,
                        ChatMessageStoreCodec.encodeCanonicalJson(ch),
                        nowMs
                );
                newOrder.put(keyId);
            }
            dbHelper.metaSet(
                    db,
                    ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON,
                    ChatMessageStoreCodec.encodeCanonicalJson(newOrder),
                    nowMs
            );
            return;
        }
        boolean orderDirty = false;
        JSONArray upserts = patch.optJSONArray("upsertCharacters");
        if (upserts != null) {
            for (int i = 0; i < upserts.length(); i++) {
                JSONObject ch = upserts.optJSONObject(i);
                if (ch == null) {
                    continue;
                }
                String rawId = ChatMessageStoreCodec.requireValidId(
                        ChatMessageStoreCodec.optStrictString(ch, "id"), "character id");
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_CHAR_PREFIX + rawId,
                        ChatMessageStoreCodec.encodeCanonicalJson(ch),
                        nowMs
                );
                if (!order.contains(rawId)) {
                    order.add(rawId);
                    orderDirty = true;
                }
            }
        }
        JSONArray delIds = patch.optJSONArray("deleteCharacterIds");
        if (delIds != null && delIds.length() > 0) {
            Set<String> delSet = new HashSet<>();
            try (SQLiteStatement delStmt = db.compileStatement(ChatMessageSqlSchema.SQL_META_DELETE_KEY)) {
                for (int i = 0; i < delIds.length(); i++) {
                    Object elem = delIds.opt(i);
                    if (elem instanceof String cid && !cid.isEmpty()) {
                        delSet.add(cid);
                        delStmt.clearBindings();
                        delStmt.bindString(1, ChatMessageSqlSchema.META_CHAR_PREFIX + cid);
                        delStmt.executeUpdateDelete();
                    }
                }
            }
            order.removeAll(delSet);
            orderDirty = true;
        }
        JSONArray explicitOrder = patch.optJSONArray("characterOrder");
        if (explicitOrder != null) {
            order = new ArrayList<>();
            for (int i = 0; i < explicitOrder.length(); i++) {
                Object elem = explicitOrder.opt(i);
                if (elem instanceof String cid) {
                    order.add(cid);
                }
            }
            orderDirty = true;
        }
        if (orderDirty) {
            dbHelper.metaSet(
                    db,
                    ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON,
                    ChatMessageStoreCodec.encodeCanonicalJson(new JSONArray(order)),
                    nowMs
            );
        }
    }

    private static void applyConversationPatch(
            ChatMessageSqliteDb dbHelper,
            SQLiteDatabase db,
            JSONObject patch,
            long nowMs
    ) throws ChatMessageStoreException {
        JSONArray fullConvs = patch.optJSONArray("conversations");
        if (fullConvs != null) {
            for (int i = 0; i < fullConvs.length(); i++) {
                JSONObject conv = fullConvs.optJSONObject(i);
                if (conv != null) {
                    ChatMessageSqliteRowHelper.upsertConversationMeta(dbHelper, db, conv, i, true, null, nowMs);
                }
            }
        }
        JSONArray upserts = patch.optJSONArray("upsertConversations");
        if (upserts != null) {
            for (int i = 0; i < upserts.length(); i++) {
                JSONObject conv = upserts.optJSONObject(i);
                if (conv != null) {
                    ChatMessageSqliteRowHelper.upsertConversationMeta(dbHelper, db, conv, null, true, null, nowMs);
                }
            }
        }
        JSONArray delIds = patch.optJSONArray("deleteConversationIds");
        if (delIds != null && delIds.length() > 0) {
            Set<String> delSet = new HashSet<>();
            try (SQLiteStatement delStmt = db.compileStatement(ChatMessageSqlSchema.SQL_DELETE_CONV)) {
                for (int i = 0; i < delIds.length(); i++) {
                    Object elem = delIds.opt(i);
                    if (elem instanceof String cid && !cid.isEmpty()) {
                        delSet.add(cid);
                        delStmt.clearBindings();
                        delStmt.bindString(1, cid);
                        delStmt.executeUpdateDelete();
                    }
                }
            }
            if (!patch.has("activeConversationId")) {
                String activeId = ChatMessageStoreCodec.decodeJsonString(
                        dbHelper.metaGet(db, ChatMessageSqlSchema.META_ACTIVE_CONV_ID)
                );
                if (activeId != null && delSet.contains(activeId)) {
                    String fallbackId = dbHelper.queryFirstString(
                            db, ChatMessageSqlSchema.SQL_SELECT_FIRST_LISTED_CONV);
                    dbHelper.metaSet(
                            db,
                            ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                            ChatMessageStoreCodec.encodeJsonString(fallbackId),
                            nowMs
                    );
                }
            }
        }
        JSONArray convOrder = patch.optJSONArray("conversationOrder");
        if (convOrder != null && convOrder.length() > 0) {
            try (SQLiteStatement ordStmt = db.compileStatement(ChatMessageSqlSchema.SQL_UPDATE_CONV_SORT_ORDER)) {
                for (int i = 0; i < convOrder.length(); i++) {
                    Object elem = convOrder.opt(i);
                    if (elem instanceof String cid && !cid.isEmpty()) {
                        ordStmt.clearBindings();
                        ordStmt.bindLong(1, i);
                        ordStmt.bindString(2, cid);
                        ordStmt.executeUpdateDelete();
                    }
                }
            }
        }
    }
}
