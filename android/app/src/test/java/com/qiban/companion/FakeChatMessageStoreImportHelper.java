package com.qiban.companion;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM atomic import (with snapshot rollback & sqlite_authoritative guard) and
 * lossless export helper for {@link FakeChatMessageStoreOps}.
 */
final class FakeChatMessageStoreImportHelper {
    private FakeChatMessageStoreImportHelper() {}

    static ChatMessageStoreModels.MigrationResult importAtomically(
            FakeChatMessageStoreOps ops,
            JSONObject root,
            String sourceSha256,
            int sourceBytes,
            boolean force,
            long nowMs
    ) throws ChatMessageStoreException {
        List<JSONObject> characters = ChatMessageJsonCanonical.parseObjectArray(root, "characters");
        List<JSONObject> conversations = ChatMessageJsonCanonical.parseObjectArray(root, "conversations");
        Set<String> listedIds = new HashSet<>();
        for (JSONObject conv : conversations) {
            listedIds.add(ChatMessageStoreCodec.requireValidId(
                    ChatMessageStoreCodec.optStrictString(conv, "id"), "conversations element id"));
        }
        Map<String, List<JSONObject>> messagesMap = ChatMessageJsonCanonical.parseMessagesMap(root);
        int expectedMsgs = 0;
        for (List<JSONObject> bucket : messagesMap.values()) {
            expectedMsgs += bucket.size();
        }
        List<String> orphans = new ArrayList<>();
        for (String cid : messagesMap.keySet()) {
            if (!listedIds.contains(cid)) {
                orphans.add(cid);
            }
        }
        Collections.sort(orphans);
        ops.ensureOpen();

        if (!force) {
            boolean auth = ChatMessageStoreCodec.isAuthoritativeFlag(
                    ops.meta.get(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE));
            int curConvs = ops.countListedConvs();
            int curMsgs = ops.countAllMessages();
            int curChars = ops.countCharacters();
            String existingSha = ChatMessageStoreCodec.decodeJsonString(
                    ops.meta.get(ChatMessageSqlSchema.META_MIGRATED_SHA256));
            if (auth || (sourceSha256 != null && sourceSha256.equals(existingSha)
                    && curConvs == conversations.size() && curMsgs == expectedMsgs)) {
                return new ChatMessageStoreModels.MigrationResult(
                        ChatMessageStoreModels.MigrationStatus.ALREADY_MIGRATED,
                        true, sourceBytes, sourceSha256, curConvs, curMsgs, curChars, false
                );
            }
        }

        Map<String, String> snapMeta = new LinkedHashMap<>(ops.meta);
        Map<String, FakeChatMessageStoreOps.ConvRow> snapConvs = new LinkedHashMap<>();
        for (Map.Entry<String, FakeChatMessageStoreOps.ConvRow> e : ops.convs.entrySet()) {
            snapConvs.put(e.getKey(), e.getValue().copy());
        }
        Map<String, Map<String, FakeChatMessageStoreOps.MsgRow>> snapMsgs = new LinkedHashMap<>();
        for (Map.Entry<String, Map<String, FakeChatMessageStoreOps.MsgRow>> e : ops.msgsByConv.entrySet()) {
            Map<String, FakeChatMessageStoreOps.MsgRow> copyBucket = new LinkedHashMap<>();
            for (Map.Entry<String, FakeChatMessageStoreOps.MsgRow> me : e.getValue().entrySet()) {
                copyBucket.put(me.getKey(), me.getValue().copy());
            }
            snapMsgs.put(e.getKey(), copyBucket);
        }
        try {
            ops.meta.clear();
            ops.convs.clear();
            ops.msgsByConv.clear();
            writeRootAndChars(ops, root, characters);
            for (int i = 0; i < conversations.size(); i++) {
                JSONObject c = conversations.get(i);
                String cid = ChatMessageStoreCodec.optStrictString(c, "id").trim();
                FakeChatMessageStoreMetaHelper.upsertConv(ops, c, i, true, messagesMap.containsKey(cid), nowMs);
            }
            for (int i = 0; i < orphans.size(); i++) {
                JSONObject stub = new JSONObject().put("id", orphans.get(i)).put("type", "private")
                        .put("mode", "companion").put("title", "").put("createdAt", nowMs).put("updatedAt", nowMs);
                FakeChatMessageStoreMetaHelper.upsertConv(ops, stub, conversations.size() + i, false, true, nowMs);
            }
            if (ops.failNextImport.compareAndSet(true, false)) {
                throw ChatMessageStoreException.sqliteFailure("simulated mid-transaction failure");
            }
            for (Map.Entry<String, List<JSONObject>> e : messagesMap.entrySet()) {
                Map<String, FakeChatMessageStoreOps.MsgRow> bucket =
                        ops.msgsByConv.computeIfAbsent(e.getKey(), k -> new LinkedHashMap<>());
                Set<String> seenMsgIds = new HashSet<>();
                long seq = 0L;
                for (JSONObject msg : e.getValue()) {
                    seq++;
                    String rawId = ChatMessageStoreCodec.optStrictString(msg, "id");
                    String mid = (rawId == null || rawId.trim().isEmpty()) ? ("legacy_seq_" + seq) : rawId.trim();
                    if (!seenMsgIds.add(mid)) {
                        mid = mid + "#dup" + seq;
                        seenMsgIds.add(mid);
                    }
                    String role = ChatMessageStoreCodec.optStrictString(msg, "role");
                    long createdAt = FakeChatMessageStoreMetaHelper.orLong(
                            ChatMessageStoreCodec.extractLong(msg.opt("createdAt")), 0L);
                    bucket.put(mid, new FakeChatMessageStoreOps.MsgRow(
                            mid, seq, role == null || role.isEmpty() ? "user" : role,
                            createdAt, ChatMessageStoreCodec.encodeCanonicalJson(msg)));
                }
                FakeChatMessageStoreMessageHelper.recalcStats(ops, e.getKey(), seq, false);
            }
            ops.meta.put(ChatMessageSqlSchema.META_MIGRATED_SHA256, ChatMessageStoreCodec.encodeJsonString(sourceSha256));
            ops.meta.put(ChatMessageSqlSchema.META_MIGRATED_AT,
                    ChatMessageStoreCodec.encodeJsonString(UnifiedMemoryWalPolicy.isoNow()));
            ops.meta.put(ChatMessageSqlSchema.META_MIGRATED_SOURCE_BYTES, String.valueOf(sourceBytes));
            ops.meta.put(ChatMessageSqlSchema.META_MIGRATED_CONV_COUNT, String.valueOf(ops.countListedConvs()));
            ops.meta.put(ChatMessageSqlSchema.META_MIGRATED_MSG_COUNT, String.valueOf(ops.countAllMessages()));
            return new ChatMessageStoreModels.MigrationResult(
                    ChatMessageStoreModels.MigrationStatus.MIGRATED, true, sourceBytes, sourceSha256,
                    ops.countListedConvs(), ops.countAllMessages(), characters.size(), false
            );
        } catch (Throwable err) {
            ops.meta.clear();
            ops.meta.putAll(snapMeta);
            ops.convs.clear();
            ops.convs.putAll(snapConvs);
            ops.msgsByConv.clear();
            ops.msgsByConv.putAll(snapMsgs);
            if (err instanceof ChatMessageStoreException cse) {
                throw cse;
            }
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        }
    }

    static JSONObject exportLegacy(FakeChatMessageStoreOps ops) throws ChatMessageStoreException {
        try {
            JSONObject root = ChatMessageStoreCodec.decodeJsonObject(
                    ops.meta.get(ChatMessageSqlSchema.META_EXTRA_ROOT_JSON));
            if (root == null) {
                root = new JSONObject();
            }
            root.put("version", FakeChatMessageStoreMetaHelper.orInt(
                    ChatMessageStoreCodec.extractInt(ops.meta.get(ChatMessageSqlSchema.META_STORE_VERSION)), 1));
            String act = ChatMessageStoreCodec.decodeJsonString(ops.meta.get(ChatMessageSqlSchema.META_ACTIVE_CONV_ID));
            root.put("activeConversationId", act == null ? "" : act);
            root.put("updatedAt", FakeChatMessageStoreMetaHelper.orLong(
                    ChatMessageStoreCodec.extractLong(ops.meta.get(ChatMessageSqlSchema.META_STORE_UPDATED_AT)), 0L));
            root.put("characters", FakeChatMessageStoreMetaHelper.loadCharacters(ops));
            List<FakeChatMessageStoreOps.ConvRow> all = new ArrayList<>(ops.convs.values());
            all.sort(Comparator.comparingInt(r -> r.sortOrder));
            JSONArray convArr = new JSONArray();
            JSONObject msgsObj = new JSONObject();
            for (FakeChatMessageStoreOps.ConvRow r : all) {
                if (r.inList) {
                    JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(r.metaJson);
                    if (obj != null) {
                        convArr.put(obj);
                    }
                }
                if (r.hasMessagesBucket) {
                    List<FakeChatMessageStoreOps.MsgRow> list =
                            new ArrayList<>(ops.msgsByConv.getOrDefault(r.convId, Collections.emptyMap()).values());
                    list.sort(Comparator.comparingLong(m -> m.seq));
                    JSONArray arr = new JSONArray();
                    for (FakeChatMessageStoreOps.MsgRow m : list) {
                        arr.put(ChatMessageStoreCodec.decodeJsonObject(m.payloadJson));
                    }
                    msgsObj.put(r.convId, arr);
                }
            }
            root.put("conversations", convArr);
            root.put("messages", msgsObj);
            return root;
        } catch (JSONException e) {
            throw ChatMessageStoreException.sqliteFailure(e.getMessage());
        }
    }

    static JSONObject buildBootstrap(
            FakeChatMessageStoreOps ops,
            int clampedLimit,
            boolean activeOnly,
            List<String> convIds
    ) throws ChatMessageStoreException {
        try {
            int ver = FakeChatMessageStoreMetaHelper.orInt(
                    ChatMessageStoreCodec.extractInt(ops.meta.get(ChatMessageSqlSchema.META_STORE_VERSION)), 1);
            String activeRaw = ChatMessageStoreCodec.decodeJsonString(ops.meta.get(ChatMessageSqlSchema.META_ACTIVE_CONV_ID));
            String activeId = activeRaw == null ? "" : activeRaw;
            long updatedAt = FakeChatMessageStoreMetaHelper.orLong(
                    ChatMessageStoreCodec.extractLong(ops.meta.get(ChatMessageSqlSchema.META_STORE_UPDATED_AT)), 0L);
            String sha = ChatMessageStoreCodec.decodeJsonString(ops.meta.get(ChatMessageSqlSchema.META_MIGRATED_SHA256));
            JSONObject extra = ChatMessageStoreCodec.decodeJsonObject(ops.meta.get(ChatMessageSqlSchema.META_EXTRA_ROOT_JSON));

            List<FakeChatMessageStoreOps.ConvRow> listed = new ArrayList<>();
            for (FakeChatMessageStoreOps.ConvRow r : ops.convs.values()) {
                if (r.inList) {
                    listed.add(r);
                }
            }
            listed.sort(Comparator.comparingInt(r -> r.sortOrder));
            JSONArray conversations = new JSONArray();
            JSONArray convIndex = new JSONArray();
            List<String> listedIds = new ArrayList<>();
            for (FakeChatMessageStoreOps.ConvRow r : listed) {
                listedIds.add(r.convId);
                convIndex.put(new ChatMessageStoreModels.ConversationIndexRow(
                        r.convId, r.convType, r.mode, r.title, r.unreadCount, r.pinned != 0,
                        r.messageCount, r.lastMessageAt, r.lastSeq, r.summaryUpToId,
                        r.summaryUpdatedAt, r.updatedAt
                ).toJson());
                JSONObject metaObj = ChatMessageStoreCodec.decodeJsonObject(r.metaJson);
                if (metaObj != null) {
                    conversations.put(metaObj);
                }
            }
            List<String> targets = (convIds != null && !convIds.isEmpty())
                    ? convIds
                    : (activeOnly
                            ? (activeId.isEmpty()
                                    ? (listedIds.isEmpty() ? List.of() : List.of(listedIds.get(0)))
                                    : List.of(activeId))
                            : listedIds);
            JSONObject messagesMap = new JSONObject();
            JSONObject windowsMap = new JSONObject();
            if (clampedLimit > 0) {
                for (String cid : targets) {
                    JSONObject page = FakeChatMessageStoreMessageHelper.buildPage(ops, cid, null, clampedLimit);
                    messagesMap.put(cid, page.optJSONArray("messages"));
                    windowsMap.put(cid, new JSONObject()
                            .put("oldestSeq", page.opt("oldestSeq"))
                            .put("newestSeq", page.opt("newestSeq"))
                            .put("nextBeforeSeq", page.opt("nextBeforeSeq"))
                            .put("hasMore", page.optBoolean("hasMore", false))
                            .put("totalCount", page.optInt("totalCount", 0)));
                }
            }
            return new JSONObject()
                    .put("ok", true)
                    .put("schemaVersion", ChatMessageStoreCodec.SCHEMA_VERSION)
                    .put("migrated", sha != null && !sha.isEmpty())
                    .put("version", ver)
                    .put("activeConversationId", activeId)
                    .put("updatedAt", updatedAt)
                    .put("characters", FakeChatMessageStoreMetaHelper.loadCharacters(ops))
                    .put("conversations", conversations)
                    .put("conversationIndex", convIndex)
                    .put("messages", messagesMap)
                    .put("messageWindows", windowsMap)
                    .put("extra", extra != null ? extra : new JSONObject());
        } catch (JSONException e) {
            throw ChatMessageStoreException.sqliteFailure(e.getMessage());
        }
    }

    private static void writeRootAndChars(
            FakeChatMessageStoreOps ops,
            JSONObject root,
            List<JSONObject> characters
    ) throws Exception {
        ops.meta.put(ChatMessageSqlSchema.META_SCHEMA_VERSION, String.valueOf(ChatMessageStoreCodec.SCHEMA_VERSION));
        ops.meta.put(ChatMessageSqlSchema.META_STORE_VERSION, String.valueOf(
                FakeChatMessageStoreMetaHelper.orInt(ChatMessageStoreCodec.extractInt(root.opt("version")), 1)));
        String act = ChatMessageStoreCodec.optStrictString(root, "activeConversationId");
        ops.meta.put(ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                ChatMessageStoreCodec.encodeJsonString(act == null ? "" : act));
        ops.meta.put(ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(
                FakeChatMessageStoreMetaHelper.orLong(ChatMessageStoreCodec.extractLong(root.opt("updatedAt")), 0L)));
        JSONObject extra = new JSONObject();
        for (String k : ChatMessageJsonCanonical.objectKeys(root)) {
            if (!ChatMessageStoreCodec.ROOT_KNOWN_KEYS.contains(k)) {
                extra.put(k, root.opt(k));
            }
        }
        ops.meta.put(ChatMessageSqlSchema.META_EXTRA_ROOT_JSON, ChatMessageStoreCodec.encodeCanonicalJson(extra));
        JSONArray charOrder = new JSONArray();
        Set<String> seenChars = new HashSet<>();
        for (int i = 0; i < characters.size(); i++) {
            JSONObject ch = characters.get(i);
            String rawId = ChatMessageStoreCodec.optStrictString(ch, "id");
            String keyId = (rawId == null || rawId.trim().isEmpty()) ? ("__idx_" + i) : rawId.trim();
            if (!seenChars.add(keyId)) {
                keyId = keyId + "#dup" + i;
                seenChars.add(keyId);
            }
            ops.meta.put(ChatMessageSqlSchema.META_CHAR_PREFIX + keyId,
                    ChatMessageStoreCodec.encodeCanonicalJson(ch));
            charOrder.put(keyId);
        }
        ops.meta.put(ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON,
                ChatMessageStoreCodec.encodeCanonicalJson(charOrder));
    }
}
