package com.qiban.companion;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM message pagination, upsert, delete, and stats helper for {@link FakeChatMessageStoreOps}.
 */
final class FakeChatMessageStoreMessageHelper {
    private FakeChatMessageStoreMessageHelper() {}

    static JSONObject buildPage(FakeChatMessageStoreOps ops, String convId, Long beforeSeq, int limit)
            throws ChatMessageStoreException {
        int clamped = Math.max(1, Math.min(200, limit));
        FakeChatMessageStoreOps.ConvRow conv = ops.convs.get(convId);
        int totalCount = conv != null ? conv.messageCount : 0;
        List<FakeChatMessageStoreOps.MsgRow> list =
                new ArrayList<>(ops.msgsByConv.getOrDefault(convId, Collections.emptyMap()).values());
        list.sort(Comparator.comparingLong((FakeChatMessageStoreOps.MsgRow r) -> r.seq).reversed());
        boolean hasCursor = beforeSeq != null && beforeSeq > 0L;
        List<FakeChatMessageStoreOps.MsgRow> matched = new ArrayList<>();
        for (FakeChatMessageStoreOps.MsgRow r : list) {
            if (!hasCursor || r.seq < beforeSeq) {
                matched.add(r);
                if (matched.size() > clamped) {
                    break;
                }
            }
        }
        boolean hasMore = matched.size() > clamped;
        if (hasMore) {
            matched.remove(matched.size() - 1);
        }
        Collections.reverse(matched);
        JSONArray outMsgs = new JSONArray();
        for (FakeChatMessageStoreOps.MsgRow r : matched) {
            JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(r.payloadJson);
            outMsgs.put(obj != null ? obj : new JSONObject());
        }
        Object oldest = matched.isEmpty() ? JSONObject.NULL : matched.get(0).seq;
        Object newest = matched.isEmpty() ? JSONObject.NULL : matched.get(matched.size() - 1).seq;
        try {
            return new JSONObject()
                    .put("ok", true)
                    .put("convId", convId)
                    .put("messages", outMsgs)
                    .put("oldestSeq", oldest)
                    .put("newestSeq", newest)
                    .put("nextBeforeSeq", oldest)
                    .put("hasMore", hasMore)
                    .put("totalCount", totalCount);
        } catch (JSONException e) {
            throw ChatMessageStoreException.sqliteFailure(e.getMessage());
        }
    }

    static ChatMessageStoreModels.UpsertResult upsertMessages(
            FakeChatMessageStoreOps ops,
            String rawConvId,
            List<ChatMessageStoreModels.PreparedMessage> messages,
            boolean updateConversationTimestamp,
            long nowMs
    ) throws ChatMessageStoreException {
        String convId = ChatMessageStoreCodec.requireValidId(rawConvId, "convId");
        ops.ensureOpen();
        FakeChatMessageStoreMetaHelper.ensureStub(ops, convId, nowMs);
        FakeChatMessageStoreOps.ConvRow conv = ops.convs.get(convId);
        Map<String, FakeChatMessageStoreOps.MsgRow> bucket =
                ops.msgsByConv.computeIfAbsent(convId, k -> new LinkedHashMap<>());
        long nextSeq = conv.lastSeq;
        int inserted = 0;
        int updated = 0;
        Map<String, Long> seqs = new LinkedHashMap<>();
        for (ChatMessageStoreModels.PreparedMessage item : messages) {
            FakeChatMessageStoreOps.MsgRow existing = bucket.get(item.id());
            if (existing != null) {
                existing.role = item.role();
                existing.createdAt = item.createdAt();
                existing.payloadJson = item.payloadJson();
                updated++;
                seqs.put(item.id(), existing.seq);
            } else {
                nextSeq++;
                bucket.put(item.id(), new FakeChatMessageStoreOps.MsgRow(
                        item.id(), nextSeq, item.role(), item.createdAt(), item.payloadJson()));
                inserted++;
                seqs.put(item.id(), nextSeq);
            }
        }
        recalcStats(ops, convId, nextSeq, updateConversationTimestamp);
        ops.meta.put(ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(nowMs));
        ops.meta.put(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1");
        return new ChatMessageStoreModels.UpsertResult(
                convId, inserted + updated, inserted, updated, conv.messageCount, conv.lastSeq, seqs
        );
    }

    static ChatMessageStoreModels.DeleteResult deleteMessages(
            FakeChatMessageStoreOps ops,
            String rawConvId,
            List<String> msgIds,
            boolean clearConversation,
            boolean deleteConversation,
            long nowMs
    ) throws ChatMessageStoreException {
        String convId = ChatMessageStoreCodec.requireValidId(rawConvId, "convId");
        ops.ensureOpen();
        int deleted = 0;
        boolean convDeleted = false;
        int remaining = 0;
        if (deleteConversation) {
            Map<String, FakeChatMessageStoreOps.MsgRow> bucket = ops.msgsByConv.remove(convId);
            deleted = bucket != null ? bucket.size() : 0;
            convDeleted = ops.convs.remove(convId) != null;
            String activeId = ChatMessageStoreCodec.decodeJsonString(
                    ops.meta.get(ChatMessageSqlSchema.META_ACTIVE_CONV_ID));
            if (convId.equals(activeId)) {
                ops.meta.put(ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                        ChatMessageStoreCodec.encodeJsonString(ops.firstListedConvId()));
            }
        } else if (clearConversation) {
            Map<String, FakeChatMessageStoreOps.MsgRow> bucket = ops.msgsByConv.get(convId);
            if (bucket != null) {
                deleted = bucket.size();
                bucket.clear();
            }
            if (ops.convs.containsKey(convId)) {
                recalcStats(ops, convId, null, false);
                remaining = ops.convs.get(convId).messageCount;
            }
        } else {
            Map<String, FakeChatMessageStoreOps.MsgRow> bucket = ops.msgsByConv.get(convId);
            if (bucket != null && msgIds != null) {
                for (String mid : msgIds) {
                    if (bucket.remove(mid) != null) {
                        deleted++;
                    }
                }
            }
            if (ops.convs.containsKey(convId)) {
                recalcStats(ops, convId, null, false);
                remaining = ops.convs.get(convId).messageCount;
            }
        }
        ops.meta.put(ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(nowMs));
        ops.meta.put(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1");
        return new ChatMessageStoreModels.DeleteResult(
                convId, deleted, clearConversation || deleteConversation, convDeleted, remaining
        );
    }

    static void recalcStats(FakeChatMessageStoreOps ops, String convId, Long newLastSeq, boolean updateTimestamp) {
        FakeChatMessageStoreOps.ConvRow conv = ops.convs.get(convId);
        if (conv == null) {
            return;
        }
        Map<String, FakeChatMessageStoreOps.MsgRow> bucket =
                ops.msgsByConv.getOrDefault(convId, Collections.emptyMap());
        long maxCreated = 0L;
        long maxSeq = 0L;
        for (FakeChatMessageStoreOps.MsgRow r : bucket.values()) {
            if (r.createdAt > maxCreated) {
                maxCreated = r.createdAt;
            }
            if (r.seq > maxSeq) {
                maxSeq = r.seq;
            }
        }
        conv.messageCount = bucket.size();
        conv.lastMessageAt = maxCreated;
        conv.lastSeq = Math.max(conv.lastSeq, Math.max(maxSeq, newLastSeq == null ? 0L : newLastSeq));
        conv.hasMessagesBucket = true;
        if (updateTimestamp && maxCreated > conv.updatedAt) {
            conv.updatedAt = maxCreated;
            JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(conv.metaJson);
            if (obj != null) {
                try {
                    obj.put("updatedAt", conv.updatedAt);
                    conv.metaJson = ChatMessageStoreCodec.encodeCanonicalJson(obj);
                } catch (Exception ignored) {
                }
            }
        }
    }
}
