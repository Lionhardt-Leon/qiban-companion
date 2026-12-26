package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) strict JSON field extractors, SHA-256 hashing,
 * payload validators, and default empty response builders for ChatMessageStore.
 */
final class ChatMessageStoreCodec {
    static final int SCHEMA_VERSION = 1;
    static final int MAX_REQUEST_BODY_BYTES = 16 * 1024 * 1024;
    static final int MAX_SOURCE_BYTES = 128 * 1024 * 1024;
    static final int MAX_ID_CHARS = 120;
    static final int MAX_UPSERT_BATCH = 64;
    static final int MAX_DELETE_BATCH = 200;

    static final Set<String> ROOT_KNOWN_KEYS = Set.of(
            "version",
            "characters",
            "conversations",
            "messages",
            "activeConversationId",
            "updatedAt"
    );

    private ChatMessageStoreCodec() {}

    static String sha256Hex(byte[] data) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(data == null ? new byte[0] : data);
            StringBuilder sb = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                int v = b & 0xff;
                if (v < 16) {
                    sb.append('0');
                }
                sb.append(Integer.toHexString(v));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    static String sha256HexUtf8(String text) {
        return sha256Hex((text == null ? "" : text).getBytes(StandardCharsets.UTF_8));
    }

    static Boolean extractBool(Object raw) {
        if (raw == null || raw == JSONObject.NULL) {
            return null;
        }
        return raw instanceof Boolean b ? b : null;
    }

    static Long extractLong(Object raw) {
        if (raw == null || raw == JSONObject.NULL || raw instanceof Boolean) {
            return null;
        }
        if (raw instanceof Long l) {
            return l;
        }
        if (raw instanceof Integer i) {
            return i.longValue();
        }
        if (raw instanceof Number n) {
            double d = n.doubleValue();
            return Double.isFinite(d) ? Math.round(d) : null;
        }
        if (raw instanceof String s) {
            String trimmed = s.trim();
            if (trimmed.isEmpty()) {
                return null;
            }
            try {
                double d = Double.parseDouble(trimmed);
                return Double.isFinite(d) ? Math.round(d) : null;
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    static Integer extractInt(Object raw) {
        Long val = extractLong(raw);
        if (val == null) {
            return null;
        }
        if (val > Integer.MAX_VALUE) {
            return Integer.MAX_VALUE;
        }
        if (val < Integer.MIN_VALUE) {
            return Integer.MIN_VALUE;
        }
        return val.intValue();
    }

    static String optStrictString(JSONObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.isNull(key)) {
            return null;
        }
        Object raw = obj.opt(key);
        return raw instanceof String s ? s : null;
    }

    static String encodeJsonString(String value) {
        return JSONObject.quote(value == null ? "" : value);
    }

    static String decodeJsonString(String raw) {
        if (raw == null || raw.isEmpty()) {
            return null;
        }
        try {
            JSONArray arr = new JSONArray("[" + raw + "]");
            if (arr.length() != 1 || arr.isNull(0)) {
                return null;
            }
            Object first = arr.opt(0);
            return first instanceof String s ? s : null;
        } catch (Exception ignored) {
            return null;
        }
    }

    static boolean isAuthoritativeFlag(String raw) {
        if (raw == null) {
            return false;
        }
        String trimmed = raw.trim();
        if ("1".equals(trimmed) || "true".equalsIgnoreCase(trimmed)) {
            return true;
        }
        String decoded = decodeJsonString(trimmed);
        return "1".equals(decoded) || "true".equalsIgnoreCase(decoded);
    }

    static JSONObject decodeJsonObject(String text) {
        if (text == null || text.trim().isEmpty()) {
            return null;
        }
        try {
            return new JSONObject(text);
        } catch (Exception ignored) {
            return null;
        }
    }

    static JSONArray decodeJsonArray(String text) {
        if (text == null || text.trim().isEmpty()) {
            return null;
        }
        try {
            return new JSONArray(text);
        } catch (Exception ignored) {
            return null;
        }
    }

    static List<String> decodeStringList(String rawJson) {
        JSONArray arr = decodeJsonArray(rawJson);
        if (arr == null) {
            return new ArrayList<>();
        }
        List<String> out = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            Object elem = arr.opt(i);
            if (elem instanceof String s) {
                out.add(s);
            }
        }
        return out;
    }

    static String encodeCanonicalJson(Object value) throws ChatMessageStoreException {
        return ChatMessageJsonCanonical.encodeCanonicalJson(value);
    }

    static boolean jsonValuesEqual(Object lhs, Object rhs) {
        return ChatMessageJsonCanonical.jsonValuesEqual(lhs, rhs);
    }

    static String requireValidId(String raw, String fieldName) throws ChatMessageStoreException {
        String clean = raw == null ? "" : raw.trim();
        if (clean.isEmpty() || clean.length() > MAX_ID_CHARS) {
            throw ChatMessageStoreException.invalidPayload(
                    fieldName + " is empty or exceeds " + MAX_ID_CHARS + " chars"
            );
        }
        return clean;
    }

    static ChatMessageStoreModels.PreparedConversation prepareConversation(JSONObject conv, long nowMs)
            throws ChatMessageStoreException {
        if (conv == null) {
            throw ChatMessageStoreException.invalidPayload("conversation must be an object");
        }
        String convId = requireValidId(optStrictString(conv, "id"), "conversation id");
        String convType = "group".equals(optStrictString(conv, "type")) ? "group" : "private";
        String rawMode = optStrictString(conv, "mode");
        String mode = (rawMode != null && !rawMode.isEmpty()) ? truncate(rawMode, 32) : "companion";
        String rawTitle = optStrictString(conv, "title");
        String title = rawTitle == null ? "" : truncate(rawTitle, 200);
        Integer unreadObj = extractInt(conv.opt("unread"));
        int unread = unreadObj == null ? 0 : Math.max(0, unreadObj);
        int pinned = Boolean.TRUE.equals(extractBool(conv.opt("pinned"))) ? 1 : 0;
        String rawSummaryUpTo = optStrictString(conv, "qibanSummaryUpToId");
        String summaryUpTo = rawSummaryUpTo == null ? "" : truncate(rawSummaryUpTo, MAX_ID_CHARS);
        Long summaryUpdObj = extractLong(conv.opt("qibanSummaryUpdatedAt"));
        long summaryUpdated = summaryUpdObj == null ? 0L : summaryUpdObj;
        Long createdObj = extractLong(conv.opt("createdAt"));
        long createdAt = createdObj == null ? nowMs : createdObj;
        Long updatedObj = extractLong(conv.opt("updatedAt"));
        long updatedAt = updatedObj == null ? createdAt : updatedObj;
        String metaJson = encodeCanonicalJson(conv);
        return new ChatMessageStoreModels.PreparedConversation(
                convId, convType, mode, title, unread, pinned,
                summaryUpTo, summaryUpdated, createdAt, updatedAt, metaJson
        );
    }

    static List<ChatMessageStoreModels.PreparedMessage> prepareMessages(JSONArray rawList, long nowMs)
            throws ChatMessageStoreException {
        if (rawList == null || rawList.length() == 0 || rawList.length() > MAX_UPSERT_BATCH) {
            throw ChatMessageStoreException.invalidPayload(
                    "messages count must be between 1 and " + MAX_UPSERT_BATCH
            );
        }
        List<ChatMessageStoreModels.PreparedMessage> prepared = new ArrayList<>(rawList.length());
        for (int i = 0; i < rawList.length(); i++) {
            JSONObject item = rawList.optJSONObject(i);
            if (item == null) {
                throw ChatMessageStoreException.invalidPayload("messages element must be an object");
            }
            String msgId = requireValidId(optStrictString(item, "id"), "message id");
            String rawRole = optStrictString(item, "role");
            String role = (rawRole != null && !rawRole.isEmpty()) ? truncate(rawRole, 32) : "user";
            Long createdObj = extractLong(item.opt("createdAt"));
            long createdAt = createdObj == null ? nowMs : createdObj;
            String payloadJson = encodeCanonicalJson(item);
            prepared.add(new ChatMessageStoreModels.PreparedMessage(msgId, role, createdAt, payloadJson));
        }
        return prepared;
    }

    static String normalizeAuditText(String text) {
        if (text == null) {
            return "";
        }
        String trimmed = text.trim().toLowerCase(Locale.ROOT);
        return trimmed.isEmpty() ? "" : trimmed.replaceAll("\\s+", " ");
    }

    static String truncate(String s, int maxChars) {
        if (s == null || s.length() <= maxChars) {
            return s == null ? "" : s;
        }
        return s.substring(0, maxChars);
    }

    static JSONObject emptyBootstrapResponse() {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", true);
            out.put("schemaVersion", SCHEMA_VERSION);
            out.put("migrated", false);
            out.put("version", 1);
            out.put("activeConversationId", "");
            out.put("updatedAt", 0L);
            out.put("characters", new JSONArray());
            out.put("conversations", new JSONArray());
            out.put("conversationIndex", new JSONArray());
            out.put("messages", new JSONObject());
            out.put("messageWindows", new JSONObject());
            out.put("extra", new JSONObject());
        } catch (JSONException ignored) {
        }
        return out;
    }

    static JSONObject emptyPageResponse(String convId) {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", true);
            out.put("convId", convId);
            out.put("messages", new JSONArray());
            out.put("oldestSeq", JSONObject.NULL);
            out.put("newestSeq", JSONObject.NULL);
            out.put("nextBeforeSeq", JSONObject.NULL);
            out.put("hasMore", false);
            out.put("totalCount", 0);
        } catch (JSONException ignored) {
        }
        return out;
    }
}
