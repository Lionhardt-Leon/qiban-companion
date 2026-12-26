package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) 7-route /api/chat-store/* protocol router 100% aligned with
 * frozen iOS 2-3A §2.3 contract (ChatMessageLoopback.swift).
 */
final class ChatMessageApiRouter {
    interface Backend {
        boolean isClosed();

        ChatMessageStoreModels.StoreMetrics statusMetrics();

        UnifiedMemoryWalPolicy.CheckpointResult lastCheckpoint();

        JSONObject bootstrap(int recentLimit, boolean activeOnly, List<String> convIds)
                throws ChatMessageStoreException;

        JSONObject fetchMessagesPage(String convId, Long beforeSeq, int limit)
                throws ChatMessageStoreException;

        ChatMessageStoreModels.UpsertResult upsertMessages(
                String convId,
                List<ChatMessageStoreModels.PreparedMessage> messages,
                boolean updateConversationTimestamp
        ) throws ChatMessageStoreException;

        ChatMessageStoreModels.DeleteResult deleteMessages(
                String convId,
                List<String> msgIds,
                boolean clearConversation,
                boolean deleteConversation
        ) throws ChatMessageStoreException;

        ChatMessageStoreModels.MetaPatchResult patchMeta(JSONObject patch)
                throws ChatMessageStoreException;

        ChatMessageStoreModels.MigrationResult migrate(boolean force, boolean verifyRoundTrip)
                throws ChatMessageStoreException;
    }

    record ApiResponse(int status, JSONObject body) {
        JSONObject toBridgeJson() throws JSONException {
            return new JSONObject()
                    .put("status", status)
                    .put("body", body == null ? new JSONObject() : body);
        }
    }

    private ChatMessageApiRouter() {}

    static ApiResponse route(String rawPath, String rawBody, Backend backend, long nowMs) {
        return route(rawPath, rawBody, backend, nowMs, ChatMessageStoreCodec.MAX_REQUEST_BODY_BYTES);
    }

    static ApiResponse route(
            String rawPath,
            String rawBody,
            Backend backend,
            long nowMs,
            int maxBodyBytes
    ) {
        if (backend == null || backend.isClosed()) {
            return errorResponse(503, "chat message store closed");
        }
        String safeBody = rawBody == null ? "" : rawBody;
        int effectiveMaxBytes = maxBodyBytes > 0 ? maxBodyBytes : ChatMessageStoreCodec.MAX_REQUEST_BODY_BYTES;
        if (safeBody.getBytes(StandardCharsets.UTF_8).length > effectiveMaxBytes) {
            return errorResponse(413, "request body exceeds 16 MiB limit");
        }
        String rel = normalizeRoutePath(rawPath);
        return switch (rel) {
            case "api/chat-store/status" -> handleStatus(backend);
            case "api/chat-store/bootstrap" -> handleBootstrap(safeBody, backend);
            case "api/chat-store/messages/page" -> handlePage(safeBody, backend);
            case "api/chat-store/messages/upsert" -> handleUpsert(safeBody, backend, nowMs);
            case "api/chat-store/messages/delete" -> handleDelete(safeBody, backend);
            case "api/chat-store/meta/patch" -> handleMetaPatch(safeBody, backend);
            case "api/chat-store/migrate" -> handleMigrate(safeBody, backend);
            default -> errorResponse(404, "unknown chat store route");
        };
    }

    private static ApiResponse handleStatus(Backend backend) {
        ChatMessageStoreModels.StoreMetrics metrics = backend.statusMetrics();
        JSONObject body = metrics.toJson(backend.lastCheckpoint());
        try {
            body.put("ok", true);
            body.put("ready", !backend.isClosed());
        } catch (JSONException ignored) {
        }
        return new ApiResponse(200, body);
    }

    private static ApiResponse handleBootstrap(String rawBody, Backend backend) {
        JSONObject obj = parseOptionalObject(rawBody);
        if (obj == null) {
            return errorResponse(400, "invalid json");
        }
        Integer limitObj = ChatMessageStoreCodec.extractInt(obj.opt("recentLimit"));
        int recentLimit = limitObj == null ? 60 : limitObj;
        boolean activeOnly = Boolean.TRUE.equals(ChatMessageStoreCodec.extractBool(obj.opt("activeOnly")));
        List<String> convIds = extractStringList(obj.optJSONArray("convIds"));
        try {
            return new ApiResponse(200, backend.bootstrap(recentLimit, activeOnly, convIds));
        } catch (ChatMessageStoreException e) {
            return fromStoreException(e, false);
        } catch (Exception e) {
            return errorResponse(500, safeMessage(e));
        }
    }

    private static ApiResponse handlePage(String rawBody, Backend backend) {
        JSONObject obj = parseOptionalObject(rawBody);
        String convId = obj != null ? ChatMessageStoreCodec.optStrictString(obj, "convId") : null;
        if (convId == null || convId.trim().isEmpty()) {
            return errorResponse(400, "missing convId");
        }
        Long beforeSeq = ChatMessageStoreCodec.extractLong(obj.opt("beforeSeq"));
        Integer limitObj = ChatMessageStoreCodec.extractInt(obj.opt("limit"));
        int limit = limitObj == null ? 50 : limitObj;
        try {
            return new ApiResponse(200, backend.fetchMessagesPage(convId, beforeSeq, limit));
        } catch (ChatMessageStoreException e) {
            return fromStoreException(e, false);
        } catch (Exception e) {
            return errorResponse(500, safeMessage(e));
        }
    }

    private static ApiResponse handleUpsert(String rawBody, Backend backend, long nowMs) {
        JSONObject obj = parseOptionalObject(rawBody);
        String convId = obj != null ? ChatMessageStoreCodec.optStrictString(obj, "convId") : null;
        if (convId == null || convId.trim().isEmpty()) {
            return errorResponse(400, "missing convId");
        }
        JSONArray rawList;
        if (obj.has("messages") && !obj.isNull("messages")) {
            Object rawMsgs = obj.opt("messages");
            if (rawMsgs instanceof JSONArray arr) {
                rawList = arr;
            } else if (rawMsgs instanceof JSONObject single) {
                rawList = new JSONArray().put(single);
            } else {
                return errorResponse(400, "invalid messages payload");
            }
        } else if (obj.has("message") && !obj.isNull("message")) {
            JSONObject single = obj.optJSONObject("message");
            if (single == null) {
                return errorResponse(400, "invalid messages payload");
            }
            rawList = new JSONArray().put(single);
        } else {
            return errorResponse(400, "missing messages");
        }
        Boolean updateTsObj = ChatMessageStoreCodec.extractBool(obj.opt("updateConversationTimestamp"));
        boolean updateTs = updateTsObj == null || updateTsObj;
        try {
            List<ChatMessageStoreModels.PreparedMessage> prepared =
                    ChatMessageStoreCodec.prepareMessages(rawList, nowMs);
            ChatMessageStoreModels.UpsertResult res = backend.upsertMessages(convId, prepared, updateTs);
            return new ApiResponse(200, res.toJson());
        } catch (ChatMessageStoreException e) {
            return fromStoreException(e, false);
        } catch (Exception e) {
            return errorResponse(500, safeMessage(e));
        }
    }

    private static ApiResponse handleDelete(String rawBody, Backend backend) {
        JSONObject obj = parseOptionalObject(rawBody);
        String convId = obj != null ? ChatMessageStoreCodec.optStrictString(obj, "convId") : null;
        if (convId == null || convId.trim().isEmpty()) {
            return errorResponse(400, "missing convId");
        }
        List<String> msgIds = new ArrayList<>();
        JSONArray arr = obj.optJSONArray("msgIds");
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                Object elem = arr.opt(i);
                if (elem instanceof String s && !s.trim().isEmpty()) {
                    msgIds.add(s.trim());
                }
            }
        } else {
            String single = ChatMessageStoreCodec.optStrictString(obj, "msgId");
            if (single != null && !single.trim().isEmpty()) {
                msgIds.add(single.trim());
            }
        }
        boolean clearConv = Boolean.TRUE.equals(ChatMessageStoreCodec.extractBool(obj.opt("clearConversation")));
        boolean deleteConv = Boolean.TRUE.equals(ChatMessageStoreCodec.extractBool(obj.opt("deleteConversation")));
        if (!clearConv && !deleteConv && msgIds.isEmpty()) {
            return errorResponse(400, "missing msgIds or clearConversation");
        }
        try {
            ChatMessageStoreModels.DeleteResult res =
                    backend.deleteMessages(convId, msgIds, clearConv, deleteConv);
            return new ApiResponse(200, res.toJson());
        } catch (ChatMessageStoreException e) {
            return fromStoreException(e, false);
        } catch (Exception e) {
            return errorResponse(500, safeMessage(e));
        }
    }

    private static ApiResponse handleMetaPatch(String rawBody, Backend backend) {
        if (rawBody.trim().isEmpty()) {
            return errorResponse(400, "invalid json");
        }
        JSONObject obj = parseOptionalObject(rawBody);
        if (obj == null) {
            return errorResponse(400, "invalid json");
        }
        try {
            ChatMessageStoreModels.MetaPatchResult res = backend.patchMeta(obj);
            return new ApiResponse(200, res.toJson());
        } catch (ChatMessageStoreException e) {
            return fromStoreException(e, false);
        } catch (Exception e) {
            return errorResponse(500, safeMessage(e));
        }
    }

    private static ApiResponse handleMigrate(String rawBody, Backend backend) {
        JSONObject obj = parseOptionalObject(rawBody);
        if (obj == null) {
            return errorResponse(400, "invalid json");
        }
        boolean force = Boolean.TRUE.equals(ChatMessageStoreCodec.extractBool(obj.opt("force")));
        boolean verify = Boolean.TRUE.equals(ChatMessageStoreCodec.extractBool(obj.opt("verifyRoundTrip")));
        try {
            ChatMessageStoreModels.MigrationResult res = backend.migrate(force, verify);
            return new ApiResponse(200, res.toJson());
        } catch (ChatMessageStoreException e) {
            return fromStoreException(e, true);
        } catch (Exception e) {
            return migrateErrorResponse(500, safeMessage(e));
        }
    }

    private static ApiResponse fromStoreException(
            ChatMessageStoreException err,
            boolean isMigrate
    ) {
        ChatMessageStoreException.Kind kind = err.kind();
        if (kind == ChatMessageStoreException.Kind.STORE_CLOSED) {
            return isMigrate ? migrateErrorResponse(503, safeMessage(err)) : errorResponse(503, safeMessage(err));
        }
        if (isMigrate) {
            return migrateErrorResponse(422, safeMessage(err));
        }
        int status = switch (kind) {
            case INVALID_JSON, INVALID_PAYLOAD -> 400;
            case DATABASE_UNAVAILABLE -> 503;
            case SQLITE_FAILURE, MIGRATION_VERIFICATION_FAILED -> 500;
            default -> 500;
        };
        return errorResponse(status, safeMessage(err));
    }

    private static String normalizeRoutePath(String rawPath) {
        if (rawPath == null) {
            return "";
        }
        String s = rawPath.trim();
        while (s.startsWith("/")) {
            s = s.substring(1);
        }
        return s;
    }

    private static JSONObject parseOptionalObject(String rawBody) {
        if (rawBody == null || rawBody.trim().isEmpty()) {
            return new JSONObject();
        }
        String trimmed = rawBody.trim();
        if (!trimmed.startsWith("{")) {
            return null;
        }
        try {
            return new JSONObject(trimmed);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static List<String> extractStringList(JSONArray arr) {
        if (arr == null) {
            return null;
        }
        List<String> out = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            Object elem = arr.opt(i);
            if (elem instanceof String s && !s.trim().isEmpty()) {
                out.add(s.trim());
            }
        }
        return out;
    }

    private static String safeMessage(Throwable err) {
        if (err == null || err.getMessage() == null || err.getMessage().isEmpty()) {
            return "internal error";
        }
        return err.getMessage();
    }

    static ApiResponse errorResponse(int status, String message) {
        JSONObject body = new JSONObject();
        try {
            body.put("ok", false);
            body.put("error", message == null ? "internal error" : message);
        } catch (JSONException ignored) {
        }
        return new ApiResponse(status, body);
    }

    private static ApiResponse migrateErrorResponse(int status, String message) {
        JSONObject body = new JSONObject();
        try {
            body.put("ok", false);
            body.put("status", "failed");
            body.put("error", message == null ? "migration failed" : message);
        } catch (JSONException ignored) {
        }
        return new ApiResponse(status, body);
    }
}
