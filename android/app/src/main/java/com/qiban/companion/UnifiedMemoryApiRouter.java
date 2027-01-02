package com.qiban.companion;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM router for /api/memory/* and /api/assistant/* matching iOS UnifiedMemoryLoopback.swift.
 * Used by Android WebMessage localMemoryApi bridge without modifying chat-shell/ or chat-adapter/.
 */
final class UnifiedMemoryApiRouter {
    interface Backend {
        int upsertBatch(List<UnifiedMemoryCore.PreparedItem> items);
        boolean replaceChatStructured(List<UnifiedMemoryCore.PreparedItem> items);
        int deleteBatch(List<String> ids);
        int deleteScope(String rpgScope);
        List<UnifiedMemoryCore.MemoryRecord> search(String query, String personaID, String scope, int limit, long nowSec);
        List<UnifiedMemoryCore.LifeLogRecord> recentLifeLogs(String personaID, int days, int limit, long nowSec);
        List<UnifiedMemoryCore.ProactiveRecord> popDueProactive(String personaID, long nowSec);
        void enqueueLogLife(String id, String personaID, String category, String detail, long createdAt);
    }

    record ApiResponse(int status, JSONObject body) {
        JSONObject toBridgeJson() throws JSONException {
            return new JSONObject()
                    .put("status", status)
                    .put("body", body == null ? new JSONObject() : body);
        }
    }

    private UnifiedMemoryApiRouter() {}

    static ApiResponse route(String rawPath, String rawBody, Backend backend, long nowSec) {
        String rel = normalizeRoutePath(rawPath);
        JSONObject obj = parseObjectOrNull(rawBody);
        return switch (rel) {
            case "api/memory/upsert" -> handleUpsert(obj, backend, nowSec);
            case "api/memory/replace_chat" -> handleReplaceChat(obj, backend, nowSec);
            case "api/memory/delete" -> handleDelete(obj, backend);
            case "api/memory/delete_scope" -> handleDeleteScope(obj, backend);
            case "api/memory/search" -> handleSearch(obj, backend, nowSec);
            case "api/assistant/proactive" -> handleProactive(obj, backend, nowSec);
            case "api/assistant/dispatch" -> handleDispatch(obj, backend, nowSec);
            default -> errorResponse(404, "unknown memory route");
        };
    }

    private static ApiResponse handleUpsert(JSONObject obj, Backend backend, long nowSec) {
        if (obj == null) {
            return errorResponse(400, "invalid json");
        }
        List<JSONObject> list = new ArrayList<>();
        JSONArray itemsArr = obj.optJSONArray("items");
        if (itemsArr != null) {
            int cap = Math.min(64, itemsArr.length());
            for (int i = 0; i < cap; i++) {
                JSONObject row = itemsArr.optJSONObject(i);
                if (row != null) {
                    list.add(row);
                }
            }
        } else {
            list.add(obj);
        }

        List<UnifiedMemoryCore.PreparedItem> prepared = new ArrayList<>();
        for (JSONObject item : list) {
            String rawScope = optString(item, "scope", "private");
            if (isAssistantScope(rawScope)) {
                return errorResponse(400, "assistant scope is isolated and not allowed");
            }
            String id = optNonNullString(item, "id");
            String content = optNonNullString(item, "content");
            if (id == null || content == null) {
                continue;
            }
            UnifiedMemoryCore.PreparedItem rec = UnifiedMemoryCore.prepareItem(
                    id,
                    optString(item, "persona_id", ""),
                    rawScope,
                    optString(item, "source", "chat"),
                    content,
                    item.optDouble("importance", 1.0),
                    item.optLong("created_at", nowSec),
                    nowSec
            );
            if (rec != null) {
                prepared.add(rec);
            }
        }
        int upserted = prepared.isEmpty() ? 0 : backend.upsertBatch(prepared);
        if (upserted < 0) return errorResponse(500, "sqlite write failed");
        return okResponse(json("ok", true, "upserted", upserted));
    }

    private static ApiResponse handleReplaceChat(JSONObject obj, Backend backend, long nowSec) {
        if (obj == null) {
            return errorResponse(400, "invalid json");
        }
        JSONArray itemsArr = obj.optJSONArray("items");
        if (itemsArr == null) {
            return errorResponse(400, "invalid json");
        }
        int cap = Math.min(2000, itemsArr.length());
        List<UnifiedMemoryCore.PreparedItem> prepared = new ArrayList<>();
        for (int i = 0; i < cap; i++) {
            JSONObject item = itemsArr.optJSONObject(i);
            if (item == null) {
                continue;
            }
            String id = optNonNullString(item, "id");
            String content = optNonNullString(item, "content");
            if (id == null || content == null) {
                continue;
            }
            String rawScope = optString(item, "scope", "private");
            if (isAssistantScope(rawScope)) {
                return errorResponse(400, "assistant scope is isolated and not allowed");
            }
            String normScope = UnifiedMemoryCore.normalizeScope(rawScope);
            if (UnifiedMemoryCore.isRpgScope(normScope)) {
                continue;
            }
            UnifiedMemoryCore.PreparedItem rec = UnifiedMemoryCore.prepareItem(
                    id,
                    optString(item, "persona_id", ""),
                    normScope,
                    "chat",
                    content,
                    item.optDouble("importance", 1.0),
                    item.optLong("created_at", nowSec),
                    nowSec
            );
            if (rec != null) {
                prepared.add(rec);
            }
        }
        if (!backend.replaceChatStructured(prepared)) return errorResponse(500, "sqlite write failed");
        return okResponse(json("ok", true, "replaced", prepared.size()));
    }

    private static ApiResponse handleDelete(JSONObject obj, Backend backend) {
        if (obj == null) {
            return errorResponse(400, "invalid json");
        }
        List<String> ids = new ArrayList<>();
        JSONArray arr = obj.optJSONArray("ids");
        if (arr != null) {
            int cap = Math.min(200, arr.length());
            for (int i = 0; i < cap; i++) {
                String val = arr.isNull(i) ? "" : arr.optString(i, "").trim();
                if (!val.isEmpty()) {
                    ids.add(val);
                }
            }
        } else {
            String single = optNonNullString(obj, "id");
            if (single == null) {
                return errorResponse(400, "missing ids");
            }
            String trimmed = single.trim();
            if (!trimmed.isEmpty()) {
                ids.add(trimmed);
            }
        }
        int deleted = ids.isEmpty() ? 0 : backend.deleteBatch(ids);
        if (deleted < 0) return errorResponse(500, "sqlite write failed");
        return okResponse(json("ok", true, "deleted", deleted));
    }

    private static ApiResponse handleDeleteScope(JSONObject obj, Backend backend) {
        if (obj == null) {
            return errorResponse(400, "missing scope");
        }
        String rawScope = optNonNullString(obj, "scope");
        if (rawScope == null) {
            return errorResponse(400, "missing scope");
        }
        String scope = rawScope.trim();
        if (isAssistantScope(scope)) {
            return errorResponse(400, "assistant scope is isolated and not allowed");
        }
        if (!UnifiedMemoryCore.isValidDeletableRpgScope(scope)) {
            return errorResponse(400, "only rpg:* scope may be deleted");
        }
        int deleted = backend.deleteScope(scope);
        if (deleted < 0) return errorResponse(500, "sqlite write failed");
        return okResponse(json("ok", true, "deleted", deleted));
    }

    private static ApiResponse handleSearch(JSONObject obj, Backend backend, long nowSec) {
        if (obj == null) {
            return errorResponse(400, "invalid json");
        }
        String query = optString(obj, "query", "");
        String pid = optString(obj, "persona_id", "");
        String scope = optString(obj, "scope", "private");
        if (isAssistantScope(scope)) {
            return errorResponse(400, "assistant scope is isolated and not allowed");
        }
        int limit = Math.max(1, Math.min(5, obj.optInt("limit", 5)));

        List<UnifiedMemoryCore.MemoryRecord> hits = backend.search(query, pid, scope, limit, nowSec);
        String normScope = UnifiedMemoryCore.normalizeScope(scope);
        List<UnifiedMemoryCore.LifeLogRecord> logs = "private".equals(normScope)
                ? backend.recentLifeLogs(pid, 7, 3, nowSec)
                : List.of();

        JSONArray itemsOut = new JSONArray();
        for (UnifiedMemoryCore.MemoryRecord hit : hits) {
            itemsOut.put(json(
                    "id", hit.id(),
                    "scope", hit.scope(),
                    "source", hit.source(),
                    "content", hit.content(),
                    "created_at", hit.createdAt()
            ));
        }
        JSONArray logsOut = new JSONArray();
        for (UnifiedMemoryCore.LifeLogRecord log : logs) {
            logsOut.put(json(
                    "id", log.id(),
                    "category", log.category(),
                    "detail", log.detail(),
                    "created_at", log.createdAt()
            ));
        }
        return okResponse(json("items", itemsOut, "life_logs", logsOut));
    }

    private static ApiResponse handleProactive(JSONObject obj, Backend backend, long nowSec) {
        String pid = obj != null ? optString(obj, "persona_id", "") : "";
        List<UnifiedMemoryCore.ProactiveRecord> due = backend.popDueProactive(pid.isEmpty() ? null : pid, nowSec);
        JSONArray itemsOut = new JSONArray();
        for (UnifiedMemoryCore.ProactiveRecord item : due) {
            itemsOut.put(json(
                    "id", item.id(),
                    "persona_id", item.personaID(),
                    "character_name", item.characterName(),
                    "content", item.content(),
                    "fire_at", item.fireAt()
            ));
        }
        return okResponse(json("items", itemsOut));
    }

    private static ApiResponse handleDispatch(JSONObject obj, Backend backend, long nowSec) {
        String text = obj != null ? optString(obj, "text", "") : "";
        String pid = obj != null ? optString(obj, "persona_id", "") : "";
        UnifiedMemoryCore.ParsedAssistantText parsed = UnifiedMemoryCore.extractAssistantTags(text);
        int executedCount = 0;
        for (UnifiedMemoryCore.AssistantAction act : parsed.actions()) {
            if ("log".equals(act.kind())) {
                backend.enqueueLogLife(
                        UUID.randomUUID().toString(),
                        pid.isEmpty() ? "global" : pid,
                        act.titleOrCategory(),
                        act.dateOrDetail(),
                        nowSec
                );
                executedCount++;
            }
        }
        return okResponse(json(
                "ok", true,
                "clean_text", parsed.cleanText(),
                "action_count", executedCount,
                "parsed_action_count", parsed.actions().size(),
                "skipped_count", parsed.actions().size() - executedCount
        ));
    }

    private static boolean isAssistantScope(String raw) {
        return raw != null && "assistant".equals(raw.trim().toLowerCase(Locale.ROOT));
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

    private static JSONObject parseObjectOrNull(String rawBody) {
        if (rawBody == null || rawBody.trim().isEmpty()) {
            return null;
        }
        try {
            return new JSONObject(rawBody);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static String optNonNullString(JSONObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.isNull(key)) {
            return null;
        }
        Object raw = obj.opt(key);
        return raw instanceof String s ? s : null;
    }

    private static String optString(JSONObject obj, String key, String fallback) {
        String val = optNonNullString(obj, key);
        return val != null ? val : fallback;
    }

    private static ApiResponse okResponse(JSONObject body) {
        return new ApiResponse(200, body);
    }

    private static ApiResponse errorResponse(int status, String message) {
        return new ApiResponse(status, json("ok", false, "error", message));
    }

    private static JSONObject json(Object... pairs) {
        JSONObject out = new JSONObject();
        try {
            for (int i = 0; i < pairs.length; i += 2) {
                out.put((String) pairs[i], pairs[i + 1]);
            }
        } catch (JSONException ignored) {
        }
        return out;
    }
}
