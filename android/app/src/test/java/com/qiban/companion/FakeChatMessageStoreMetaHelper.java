package com.qiban.companion;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM incremental metadata patch helper for {@link FakeChatMessageStoreOps}.
 */
final class FakeChatMessageStoreMetaHelper {
    private FakeChatMessageStoreMetaHelper() {}

    static ChatMessageStoreModels.MetaPatchResult applyMetaPatch(
            FakeChatMessageStoreOps ops,
            JSONObject patch,
            long nowMs
    ) throws ChatMessageStoreException {
        try {
            Integer ver = ChatMessageStoreCodec.extractInt(patch.opt("version"));
            if (ver != null) {
                ops.meta.put(ChatMessageSqlSchema.META_STORE_VERSION, String.valueOf(ver));
            }
            String activePatch = ChatMessageStoreCodec.optStrictString(patch, "activeConversationId");
            if (activePatch != null) {
                ops.meta.put(ChatMessageSqlSchema.META_ACTIVE_CONV_ID, ChatMessageStoreCodec.encodeJsonString(activePatch));
            }
            long nextUpdated = orLong(ChatMessageStoreCodec.extractLong(patch.opt("updatedAt")), nowMs);
            ops.meta.put(ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(nextUpdated));

            JSONObject extraPatch = patch.optJSONObject("extra");
            if (extraPatch != null) {
                boolean replace = Boolean.TRUE.equals(ChatMessageStoreCodec.extractBool(patch.opt("replaceExtra")));
                JSONObject merged = replace
                        ? new JSONObject()
                        : ChatMessageStoreCodec.decodeJsonObject(ops.meta.get(ChatMessageSqlSchema.META_EXTRA_ROOT_JSON));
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
                ops.meta.put(ChatMessageSqlSchema.META_EXTRA_ROOT_JSON, ChatMessageStoreCodec.encodeCanonicalJson(merged));
            }
            patchCharacters(ops, patch);
            patchConversations(ops, patch, nowMs);
            ops.meta.put(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1");
            String activeId = ChatMessageStoreCodec.decodeJsonString(ops.meta.get(ChatMessageSqlSchema.META_ACTIVE_CONV_ID));
            return new ChatMessageStoreModels.MetaPatchResult(
                    ops.countListedConvs(), ops.countCharacters(), activeId == null ? "" : activeId, nextUpdated
            );
        } catch (JSONException e) {
            throw ChatMessageStoreException.sqliteFailure(e.getMessage());
        }
    }

    static void ensureStub(FakeChatMessageStoreOps ops, String convId, long nowMs) throws ChatMessageStoreException {
        if (ops.convs.containsKey(convId)) {
            return;
        }
        FakeChatMessageStoreOps.ConvRow row = new FakeChatMessageStoreOps.ConvRow();
        row.convId = convId;
        row.sortOrder = nextSortOrder(ops);
        row.createdAt = nowMs;
        row.updatedAt = nowMs;
        row.inList = false;
        row.hasMessagesBucket = true;
        JSONObject stub = new JSONObject();
        try {
            stub.put("id", convId).put("type", "private").put("mode", "companion")
                    .put("title", "").put("createdAt", nowMs).put("updatedAt", nowMs);
        } catch (JSONException ignored) {
        }
        row.metaJson = ChatMessageStoreCodec.encodeCanonicalJson(stub);
        ops.convs.put(convId, row);
    }

    static void upsertConv(
            FakeChatMessageStoreOps ops,
            JSONObject conv,
            Integer sortOrder,
            boolean inList,
            Boolean hasBucket,
            long nowMs
    ) throws ChatMessageStoreException {
        ChatMessageStoreModels.PreparedConversation p = ChatMessageStoreCodec.prepareConversation(conv, nowMs);
        FakeChatMessageStoreOps.ConvRow row = ops.convs.get(p.convId());
        if (row == null) {
            row = new FakeChatMessageStoreOps.ConvRow();
            row.convId = p.convId();
            row.sortOrder = sortOrder != null ? sortOrder : nextSortOrder(ops);
            row.hasMessagesBucket = hasBucket == null || hasBucket;
            ops.convs.put(p.convId(), row);
        } else {
            if (sortOrder != null) {
                row.sortOrder = sortOrder;
            }
            if (hasBucket != null) {
                row.hasMessagesBucket = hasBucket;
            }
        }
        row.convType = p.convType();
        row.mode = p.mode();
        row.title = p.title();
        row.unreadCount = p.unreadCount();
        row.pinned = p.pinned();
        row.summaryUpToId = p.summaryUpToId();
        row.summaryUpdatedAt = p.summaryUpdatedAt();
        row.createdAt = p.createdAt();
        row.updatedAt = p.updatedAt();
        row.inList = inList;
        row.metaJson = p.metaJson();
    }

    static JSONArray loadCharacters(FakeChatMessageStoreOps ops) {
        Map<String, JSONObject> byKey = new HashMap<>();
        for (Map.Entry<String, String> e : ops.meta.entrySet()) {
            if (e.getKey().startsWith(ChatMessageSqlSchema.META_CHAR_PREFIX)) {
                JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(e.getValue());
                if (obj != null) {
                    byKey.put(e.getKey().substring(ChatMessageSqlSchema.META_CHAR_PREFIX.length()), obj);
                }
            }
        }
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<>();
        for (String cid : ChatMessageStoreCodec.decodeStringList(
                ops.meta.get(ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON))) {
            JSONObject obj = byKey.get(cid);
            if (obj != null && seen.add(cid)) {
                out.put(obj);
            }
        }
        List<String> rem = new ArrayList<>(byKey.keySet());
        Collections.sort(rem);
        for (String k : rem) {
            if (!seen.contains(k)) {
                out.put(byKey.get(k));
            }
        }
        return out;
    }

    static int nextSortOrder(FakeChatMessageStoreOps ops) {
        int max = -1;
        for (FakeChatMessageStoreOps.ConvRow r : ops.convs.values()) {
            if (r.sortOrder > max) {
                max = r.sortOrder;
            }
        }
        return max + 1;
    }

    static int orInt(Integer v, int fallback) {
        return v == null ? fallback : v;
    }

    static long orLong(Long v, long fallback) {
        return v == null ? fallback : v;
    }

    private static void patchCharacters(FakeChatMessageStoreOps ops, JSONObject patch)
            throws ChatMessageStoreException {
        List<String> order = ChatMessageStoreCodec.decodeStringList(
                ops.meta.get(ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON));
        JSONArray full = patch.optJSONArray("characters");
        if (full != null) {
            ops.meta.keySet().removeIf(k -> k.startsWith(ChatMessageSqlSchema.META_CHAR_PREFIX));
            JSONArray next = new JSONArray();
            for (int i = 0; i < full.length(); i++) {
                JSONObject ch = full.optJSONObject(i);
                if (ch != null) {
                    String rawId = ChatMessageStoreCodec.optStrictString(ch, "id");
                    String keyId = (rawId == null || rawId.trim().isEmpty()) ? ("__idx_" + i) : rawId.trim();
                    ops.meta.put(ChatMessageSqlSchema.META_CHAR_PREFIX + keyId,
                            ChatMessageStoreCodec.encodeCanonicalJson(ch));
                    next.put(keyId);
                }
            }
            ops.meta.put(ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON,
                    ChatMessageStoreCodec.encodeCanonicalJson(next));
            return;
        }
        boolean dirty = false;
        JSONArray upserts = patch.optJSONArray("upsertCharacters");
        if (upserts != null) {
            for (int i = 0; i < upserts.length(); i++) {
                JSONObject ch = upserts.optJSONObject(i);
                if (ch != null) {
                    String id = ChatMessageStoreCodec.requireValidId(
                            ChatMessageStoreCodec.optStrictString(ch, "id"), "character id");
                    ops.meta.put(ChatMessageSqlSchema.META_CHAR_PREFIX + id,
                            ChatMessageStoreCodec.encodeCanonicalJson(ch));
                    if (!order.contains(id)) {
                        order.add(id);
                        dirty = true;
                    }
                }
            }
        }
        JSONArray dels = patch.optJSONArray("deleteCharacterIds");
        if (dels != null) {
            for (int i = 0; i < dels.length(); i++) {
                String cid = dels.optString(i, "");
                if (!cid.isEmpty()) {
                    ops.meta.remove(ChatMessageSqlSchema.META_CHAR_PREFIX + cid);
                    order.remove(cid);
                    dirty = true;
                }
            }
        }
        JSONArray explicit = patch.optJSONArray("characterOrder");
        if (explicit != null) {
            order = new ArrayList<>();
            for (int i = 0; i < explicit.length(); i++) {
                if (explicit.opt(i) instanceof String s) {
                    order.add(s);
                }
            }
            dirty = true;
        }
        if (dirty) {
            ops.meta.put(ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON,
                    ChatMessageStoreCodec.encodeCanonicalJson(new JSONArray(order)));
        }
    }

    private static void patchConversations(FakeChatMessageStoreOps ops, JSONObject patch, long nowMs)
            throws ChatMessageStoreException {
        JSONArray full = patch.optJSONArray("conversations");
        if (full != null) {
            for (int i = 0; i < full.length(); i++) {
                if (full.optJSONObject(i) != null) {
                    upsertConv(ops, full.optJSONObject(i), i, true, null, nowMs);
                }
            }
        }
        JSONArray upserts = patch.optJSONArray("upsertConversations");
        if (upserts != null) {
            for (int i = 0; i < upserts.length(); i++) {
                if (upserts.optJSONObject(i) != null) {
                    upsertConv(ops, upserts.optJSONObject(i), null, true, null, nowMs);
                }
            }
        }
        JSONArray dels = patch.optJSONArray("deleteConversationIds");
        if (dels != null && dels.length() > 0) {
            Set<String> delSet = new HashSet<>();
            for (int i = 0; i < dels.length(); i++) {
                String cid = dels.optString(i, "");
                if (!cid.isEmpty()) {
                    delSet.add(cid);
                    ops.convs.remove(cid);
                    ops.msgsByConv.remove(cid);
                }
            }
            if (!patch.has("activeConversationId")) {
                String act = ChatMessageStoreCodec.decodeJsonString(ops.meta.get(ChatMessageSqlSchema.META_ACTIVE_CONV_ID));
                if (act != null && delSet.contains(act)) {
                    ops.meta.put(ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                            ChatMessageStoreCodec.encodeJsonString(ops.firstListedConvId()));
                }
            }
        }
        JSONArray order = patch.optJSONArray("conversationOrder");
        if (order != null) {
            for (int i = 0; i < order.length(); i++) {
                FakeChatMessageStoreOps.ConvRow row = ops.convs.get(order.optString(i, ""));
                if (row != null) {
                    row.sortOrder = i;
                }
            }
        }
    }
}
