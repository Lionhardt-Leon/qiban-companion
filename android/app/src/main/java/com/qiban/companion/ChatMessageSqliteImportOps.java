package com.qiban.companion;

import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Atomic single-transaction legacy JSON import for {@link ChatMessageSqliteStore}.
 * Enforces sqlite_authoritative="1" anti-overwrite sentinel, count verification before
 * writing migration sentinels, and automatic rollback on any failure.
 */
final class ChatMessageSqliteImportOps {
    private ChatMessageSqliteImportOps() {}

    static ChatMessageStoreModels.MigrationResult importLegacyStoreAtomically(
            ChatMessageSqliteDb dbHelper,
            JSONObject root,
            String sourceSha256,
            int sourceBytes,
            boolean force,
            long nowMs
    ) throws ChatMessageStoreException {
        if (root == null) {
            throw ChatMessageStoreException.invalidPayload("root must be an object");
        }
        List<JSONObject> characters = ChatMessageJsonCanonical.parseObjectArray(root, "characters");
        List<JSONObject> conversations = ChatMessageJsonCanonical.parseObjectArray(root, "conversations");
        Set<String> listedConvIds = new HashSet<>();
        for (JSONObject conv : conversations) {
            String cid = ChatMessageStoreCodec.requireValidId(
                    ChatMessageStoreCodec.optStrictString(conv, "id"), "conversations element id");
            listedConvIds.add(cid);
        }
        Map<String, List<JSONObject>> messagesMap = ChatMessageJsonCanonical.parseMessagesMap(root);
        int expectedMessages = 0;
        for (List<JSONObject> bucket : messagesMap.values()) {
            expectedMessages += bucket.size();
        }
        List<String> orphanConvIds = new ArrayList<>();
        for (String cid : messagesMap.keySet()) {
            if (!listedConvIds.contains(cid)) {
                orphanConvIds.add(cid);
            }
        }
        Collections.sort(orphanConvIds);
        int expectedTotalBuckets = listedConvIds.size() + orphanConvIds.size();

        SQLiteDatabase db = dbHelper.ensureOpen();
        if (!force) {
            ChatMessageStoreModels.MigrationResult skipped = checkIdempotentSkip(
                    dbHelper, db, sourceSha256, sourceBytes, conversations.size(), expectedMessages
            );
            if (skipped != null) {
                return skipped;
            }
        }

        db.beginTransactionNonExclusive();
        try {
            db.execSQL("DELETE FROM chat_messages;");
            db.execSQL("DELETE FROM chat_conversations;");
            db.execSQL("DELETE FROM chat_meta;");

            writeRootAndCharacters(dbHelper, db, root, characters, nowMs);
            for (int i = 0; i < conversations.size(); i++) {
                JSONObject conv = conversations.get(i);
                String cid = ChatMessageStoreCodec.optStrictString(conv, "id").trim();
                ChatMessageSqliteRowHelper.upsertConversationMeta(
                        dbHelper, db, conv, i, true, messagesMap.containsKey(cid), nowMs
                );
            }
            for (int offset = 0; offset < orphanConvIds.size(); offset++) {
                String orphanId = orphanConvIds.get(offset);
                JSONObject stub = new JSONObject()
                        .put("id", orphanId)
                        .put("type", "private")
                        .put("mode", "companion")
                        .put("title", "")
                        .put("createdAt", nowMs)
                        .put("updatedAt", nowMs);
                ChatMessageSqliteRowHelper.upsertConversationMeta(
                        dbHelper, db, stub, conversations.size() + offset, false, true, nowMs
                );
            }

            writeMessagesBuckets(db, messagesMap);

            int actualListedConvs = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CONVS_IN_LIST);
            int actualTotalBuckets = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CONVS_ALL);
            int actualMsgs = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_MESSAGES_ALL);
            if (actualListedConvs != conversations.size()
                    || actualTotalBuckets != expectedTotalBuckets
                    || actualMsgs != expectedMessages) {
                throw ChatMessageStoreException.migrationVerificationFailed(
                        "counts mismatch conv=" + actualListedConvs + "/" + conversations.size()
                                + " buckets=" + actualTotalBuckets + "/" + expectedTotalBuckets
                                + " msg=" + actualMsgs + "/" + expectedMessages
                );
            }

            dbHelper.metaSet(
                    db,
                    ChatMessageSqlSchema.META_MIGRATED_SHA256,
                    ChatMessageStoreCodec.encodeJsonString(sourceSha256),
                    nowMs
            );
            dbHelper.metaSet(
                    db,
                    ChatMessageSqlSchema.META_MIGRATED_AT,
                    ChatMessageStoreCodec.encodeJsonString(UnifiedMemoryWalPolicy.isoNow()),
                    nowMs
            );
            dbHelper.metaSet(db, ChatMessageSqlSchema.META_MIGRATED_SOURCE_BYTES, String.valueOf(sourceBytes), nowMs);
            dbHelper.metaSet(
                    db, ChatMessageSqlSchema.META_MIGRATED_CONV_COUNT, String.valueOf(actualListedConvs), nowMs);
            dbHelper.metaSet(db, ChatMessageSqlSchema.META_MIGRATED_MSG_COUNT, String.valueOf(actualMsgs), nowMs);

            db.setTransactionSuccessful();
            return new ChatMessageStoreModels.MigrationResult(
                    ChatMessageStoreModels.MigrationStatus.MIGRATED,
                    true,
                    sourceBytes,
                    sourceSha256,
                    actualListedConvs,
                    actualMsgs,
                    characters.size(),
                    false
            );
        } catch (ChatMessageStoreException cse) {
            throw cse;
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        } finally {
            db.endTransaction();
        }
    }

    private static ChatMessageStoreModels.MigrationResult checkIdempotentSkip(
            ChatMessageSqliteDb dbHelper,
            SQLiteDatabase db,
            String sourceSha256,
            int sourceBytes,
            int expectedConvs,
            int expectedMessages
    ) {
        boolean authoritative = ChatMessageStoreCodec.isAuthoritativeFlag(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE)
        );
        int curConvs = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CONVS_IN_LIST);
        int curMsgs = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_MESSAGES_ALL);
        int curChars = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CHARS);
        if (authoritative) {
            return new ChatMessageStoreModels.MigrationResult(
                    ChatMessageStoreModels.MigrationStatus.ALREADY_MIGRATED,
                    true,
                    sourceBytes,
                    sourceSha256,
                    curConvs,
                    curMsgs,
                    curChars,
                    false
            );
        }
        String existingSha = ChatMessageStoreCodec.decodeJsonString(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_MIGRATED_SHA256)
        );
        if (sourceSha256 != null
                && sourceSha256.equals(existingSha)
                && curConvs == expectedConvs
                && curMsgs == expectedMessages) {
            return new ChatMessageStoreModels.MigrationResult(
                    ChatMessageStoreModels.MigrationStatus.ALREADY_MIGRATED,
                    true,
                    sourceBytes,
                    sourceSha256,
                    curConvs,
                    curMsgs,
                    curChars,
                    false
            );
        }
        return null;
    }

    private static void writeRootAndCharacters(
            ChatMessageSqliteDb dbHelper,
            SQLiteDatabase db,
            JSONObject root,
            List<JSONObject> characters,
            long nowMs
    ) throws Exception {
        dbHelper.metaSet(
                db,
                ChatMessageSqlSchema.META_SCHEMA_VERSION,
                String.valueOf(ChatMessageStoreCodec.SCHEMA_VERSION),
                nowMs
        );
        Integer storeVerObj = ChatMessageStoreCodec.extractInt(root.opt("version"));
        int storeVer = storeVerObj == null ? 1 : storeVerObj;
        String activeRaw = ChatMessageStoreCodec.optStrictString(root, "activeConversationId");
        String activeId = activeRaw == null ? "" : activeRaw;
        Long storeUpdObj = ChatMessageStoreCodec.extractLong(root.opt("updatedAt"));
        long storeUpdatedAt = storeUpdObj == null ? 0L : storeUpdObj;
        dbHelper.metaSet(db, ChatMessageSqlSchema.META_STORE_VERSION, String.valueOf(storeVer), nowMs);
        dbHelper.metaSet(
                db,
                ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                ChatMessageStoreCodec.encodeJsonString(activeId),
                nowMs
        );
        dbHelper.metaSet(db, ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(storeUpdatedAt), nowMs);

        JSONObject extraRoot = new JSONObject();
        for (String k : ChatMessageJsonCanonical.objectKeys(root)) {
            if (!ChatMessageStoreCodec.ROOT_KNOWN_KEYS.contains(k)) {
                extraRoot.put(k, root.opt(k));
            }
        }
        dbHelper.metaSet(
                db,
                ChatMessageSqlSchema.META_EXTRA_ROOT_JSON,
                ChatMessageStoreCodec.encodeCanonicalJson(extraRoot),
                nowMs
        );

        JSONArray charOrder = new JSONArray();
        Set<String> seenCharKeys = new HashSet<>();
        for (int i = 0; i < characters.size(); i++) {
            JSONObject ch = characters.get(i);
            String rawId = ChatMessageStoreCodec.optStrictString(ch, "id");
            String keyId = (rawId == null || rawId.trim().isEmpty()) ? ("__idx_" + i) : rawId.trim();
            if (!seenCharKeys.add(keyId)) {
                keyId = keyId + "#dup" + i;
                seenCharKeys.add(keyId);
            }
            dbHelper.metaSet(
                    db,
                    ChatMessageSqlSchema.META_CHAR_PREFIX + keyId,
                    ChatMessageStoreCodec.encodeCanonicalJson(ch),
                    nowMs
            );
            charOrder.put(keyId);
        }
        dbHelper.metaSet(
                db,
                ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON,
                ChatMessageStoreCodec.encodeCanonicalJson(charOrder),
                nowMs
        );
    }

    private static void writeMessagesBuckets(SQLiteDatabase db, Map<String, List<JSONObject>> messagesMap)
            throws ChatMessageStoreException {
        List<String> sortedCids = new ArrayList<>(messagesMap.keySet());
        Collections.sort(sortedCids);
        try (SQLiteStatement insMsg = db.compileStatement(ChatMessageSqlSchema.SQL_INSERT_MSG)) {
            for (String cid : sortedCids) {
                List<JSONObject> list = messagesMap.get(cid);
                Set<String> seenMsgIds = new HashSet<>();
                long lastSeq = 0L;
                for (int i = 0; i < list.size(); i++) {
                    JSONObject msg = list.get(i);
                    long seq = i + 1L;
                    lastSeq = seq;
                    String rawId = ChatMessageStoreCodec.optStrictString(msg, "id");
                    String dbMsgId = (rawId == null || rawId.trim().isEmpty())
                            ? ("legacy_seq_" + seq)
                            : rawId.trim();
                    if (!seenMsgIds.add(dbMsgId)) {
                        dbMsgId = dbMsgId + "#dup" + seq;
                        seenMsgIds.add(dbMsgId);
                    }
                    String rawRole = ChatMessageStoreCodec.optStrictString(msg, "role");
                    String role = (rawRole != null && !rawRole.isEmpty())
                            ? ChatMessageStoreCodec.truncate(rawRole, 32)
                            : "user";
                    Long createdObj = ChatMessageStoreCodec.extractLong(msg.opt("createdAt"));
                    long createdAt = createdObj == null ? 0L : createdObj;
                    String payloadJson = ChatMessageStoreCodec.encodeCanonicalJson(msg);

                    insMsg.clearBindings();
                    insMsg.bindString(1, cid);
                    insMsg.bindString(2, dbMsgId);
                    insMsg.bindLong(3, seq);
                    insMsg.bindString(4, role);
                    insMsg.bindLong(5, createdAt);
                    insMsg.bindString(6, payloadJson);
                    insMsg.executeInsert();
                }
                ChatMessageSqliteRowHelper.recalcConversationStats(db, cid, lastSeq, false);
            }
        }
    }
}
