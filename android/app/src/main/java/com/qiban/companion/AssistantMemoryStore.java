package com.qiban.companion;

import java.util.*;
import java.util.function.LongSupplier;
import java.util.function.Supplier;
import org.json.*;

/**
 * Pure-JVM (zero android.*) isolated assistant whitebox core memory (Layer 1, scope = "assistant"),
 * cross-session history recall filter/ranker/snippet engine (Layer 2), and local API router.
 */
final class AssistantMemoryStore {
    static final int MAX_CORE_MEMORY_CHARS = 500;
    static final String SCOPE = "assistant";
    static final String ROUTE_PREFIX = "api/assistant-memory/";
    static final Set<String> CATEGORIES = Set.of("profile", "preference", "work", "style", "other");
    static final long DAY_MS = 86_400_000L;

    record CoreItem(String id, String category, String content, long createdAtMs, long updatedAtMs) {
        JSONObject toJson() {
            return json("id", id, "scope", SCOPE, "category", category, "content", content,
                    "createdAtMs", createdAtMs, "updatedAtMs", updatedAtMs);
        }
    }

    interface CoreBackend {
        List<CoreItem> load() throws Exception;
        void save(List<CoreItem> items) throws Exception;
    }

    record HistoryDoc(String convId, String convType, String mode, String msgId, String role,
                      String sessionTitle, long createdAtMs, String text) {}

    record RecallQuery(String query, List<String> tokens, long fromMs, long toMs,
                       String excludeSessionId, int limit, long nowMs) {}

    record RecallHit(String sessionId, String sessionTitle, String messageId, String role,
                     long createdAtMs, String snippet, double score) {
        JSONObject toJson() {
            return json("sessionId", sessionId, "sessionTitle", sessionTitle, "messageId", messageId,
                    "role", role, "createdAtMs", createdAtMs, "snippet", snippet, "score", score);
        }
    }

    record RecallResult(String engine, int indexedMessages, List<RecallHit> hits) {}

    interface HistorySearchBackend {
        RecallResult search(RecallQuery query) throws Exception;
    }

    static final class MemoryCoreBackend implements CoreBackend {
        private List<CoreItem> items = new ArrayList<>();
        @Override public synchronized List<CoreItem> load() { return new ArrayList<>(items); }
        @Override public synchronized void save(List<CoreItem> next) { items = new ArrayList<>(next); }
    }

    private final CoreBackend core;
    private final HistorySearchBackend history;
    private final LongSupplier clock;

    AssistantMemoryStore(CoreBackend core, HistorySearchBackend history, LongSupplier clock) {
        this.core = core != null ? core : new MemoryCoreBackend();
        this.history = history;
        this.clock = clock != null ? clock : System::currentTimeMillis;
    }

    static HistorySearchBackend inMemoryHistory(Supplier<List<HistoryDoc>> source) {
        return q -> {
            List<HistoryDoc> allowed = new ArrayList<>();
            for (HistoryDoc d : source.get()) {
                if (d != null && isAssistantPrivate(d.mode(), d.convType())) {
                    allowed.add(d);
                }
            }
            return new RecallResult("memory", allowed.size(), rankDocs(allowed, q));
        };
    }

    static boolean isAssistantPrivate(String mode, String convType) {
        return SCOPE.equals(mode) && "private".equals(convType);
    }

    synchronized List<CoreItem> listProfile() throws Exception {
        List<CoreItem> out = new ArrayList<>(core.load());
        out.sort(Comparator.comparingLong(CoreItem::createdAtMs).thenComparing(CoreItem::id));
        return out;
    }

    synchronized JSONObject saveProfile(String rawId, String rawCategory, String rawContent) throws Exception {
        String content = rawContent == null ? "" : rawContent.trim();
        if (content.isEmpty()) {
            return json("ok", false, "error", "content is empty");
        }
        List<CoreItem> items = listProfile();
        String id = rawId == null ? "" : rawId.trim();
        int idx = -1;
        for (int i = 0; i < items.size() && !id.isEmpty(); i++) {
            if (items.get(i).id().equals(id)) { idx = i; }
        }
        String key = normalizeKey(content);
        int current = totalChars(items);
        for (int i = 0; i < items.size(); i++) {
            if (i != idx && normalizeKey(items.get(i).content()).equals(key)) {
                return json("ok", true, "item", items.get(i).toJson(), "duplicate", true,
                        "totalChars", current, "maxChars", MAX_CORE_MEMORY_CHARS);
            }
        }
        CoreItem prev = idx >= 0 ? items.get(idx) : null;
        int next = current - (prev != null ? charCount(prev.content()) : 0) + charCount(content);
        if (next > MAX_CORE_MEMORY_CHARS) {
            return json("ok", false, "overLimit", true, "currentChars", current, "maxChars", MAX_CORE_MEMORY_CHARS,
                    "error", "助理长期记忆已达 " + MAX_CORE_MEMORY_CHARS + " 字上限，请先删除或精简旧条目。");
        }
        long now = clock.getAsLong();
        String category = normalizeCategory(rawCategory == null && prev != null ? prev.category() : rawCategory);
        String finalId = prev != null ? prev.id()
                : (id.isEmpty() ? "am_" + UUID.randomUUID().toString().substring(0, 12) : truncate(id, 80));
        CoreItem item = new CoreItem(finalId, category, content, prev != null ? prev.createdAtMs() : now, now);
        if (prev != null) { items.set(idx, item); } else { items.add(item); }
        core.save(items);
        return json("ok", true, "item", item.toJson(), "duplicate", false,
                "totalChars", next, "maxChars", MAX_CORE_MEMORY_CHARS);
    }

    synchronized JSONObject deleteProfile(String rawId) throws Exception {
        String id = rawId == null ? "" : rawId.trim();
        List<CoreItem> items = listProfile();
        boolean deleted = !id.isEmpty() && items.removeIf(it -> it.id().equals(id));
        if (deleted) { core.save(items); }
        return json("ok", true, "deleted", deleted, "id", id,
                "totalChars", totalChars(items), "maxChars", MAX_CORE_MEMORY_CHARS);
    }

    synchronized JSONObject clearProfile() throws Exception {
        int cleared = core.load().size();
        core.save(new ArrayList<>());
        return json("ok", true, "cleared", cleared, "totalChars", 0, "maxChars", MAX_CORE_MEMORY_CHARS);
    }

    synchronized void replaceProfile(List<CoreItem> next) throws Exception {
        core.save(next == null ? new ArrayList<>() : new ArrayList<>(next));
    }

    synchronized JSONObject listBody() throws Exception {
        List<CoreItem> items = listProfile();
        JSONArray arr = new JSONArray();
        for (CoreItem it : items) { arr.put(it.toJson()); }
        return json("ok", true, "scope", SCOPE, "items", arr,
                "totalChars", totalChars(items), "maxChars", MAX_CORE_MEMORY_CHARS);
    }

    static int charCount(String s) { return s == null ? 0 : s.codePointCount(0, s.length()); }

    static int totalChars(List<CoreItem> items) {
        int sum = 0;
        for (CoreItem it : items) {
            sum += charCount(it.content());
        }
        return sum;
    }

    static String normalizeKey(String s) {
        return s == null ? "" : s.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
    }

    static String normalizeCategory(String raw) {
        String c = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        return CATEGORIES.contains(c) ? c : "other";
    }

    RecallQuery buildQuery(String query, long daysAgo, long fromMs, long toMs, String excludeSessionId, int limit) {
        long now = clock.getAsLong();
        String q = query == null ? "" : query.trim();
        List<String> tokens = new ArrayList<>(UnifiedMemoryTextRanker.queryTokens(q));
        String fallback = UnifiedMemoryTextRanker.stripToAlphaNumLower(q);
        if (tokens.isEmpty() && !fallback.isEmpty()) {
            tokens.add(truncate(fallback, 32));
        }
        long from = Math.max(Math.max(0L, fromMs), daysAgo > 0 ? now - daysAgo * DAY_MS : 0L);
        long to = toMs > 0 ? toMs : Long.MAX_VALUE;
        String exclude = excludeSessionId == null ? "" : excludeSessionId.trim();
        return new RecallQuery(q, List.copyOf(tokens), from, to, exclude, Math.max(1, Math.min(10, limit)), now);
    }

    JSONObject recall(RecallQuery q) throws Exception {
        long t0 = System.nanoTime();
        RecallResult res = (history == null || q.tokens().isEmpty())
                ? new RecallResult("none", 0, List.of()) : history.search(q);
        JSONArray hits = new JSONArray();
        for (RecallHit h : res.hits()) {
            hits.put(h.toJson());
        }
        double elapsed = Math.round((System.nanoTime() - t0) / 10_000.0) / 100.0;
        return json("ok", true, "engine", res.engine(), "elapsedMs", elapsed,
                "indexedMessages", res.indexedMessages(), "hits", hits);
    }

    static boolean accepts(HistoryDoc d, RecallQuery q) {
        return d != null && isAssistantPrivate(d.mode(), d.convType())
                && d.createdAtMs() >= q.fromMs() && d.createdAtMs() <= q.toMs()
                && (q.excludeSessionId().isEmpty() || !q.excludeSessionId().equals(d.convId()));
    }

    static List<RecallHit> rankDocs(List<HistoryDoc> docs, RecallQuery q) {
        record Scored(HistoryDoc doc, double score) {}
        List<Scored> scored = new ArrayList<>();
        for (HistoryDoc d : docs) {
            if (!accepts(d, q) || q.tokens().isEmpty()) { continue; }
            String lower = d.text().toLowerCase(Locale.ROOT);
            int matched = 0;
            for (String t : q.tokens()) {
                if (lower.contains(t)) { matched++; }
            }
            if (matched == 0) { continue; }
            double ageDays = Math.max(0.0, (q.nowMs() - d.createdAtMs()) / (double) DAY_MS);
            scored.add(new Scored(d, 0.7 * matched / q.tokens().size() + 0.3 / (1.0 + ageDays / 30.0)));
        }
        scored.sort(Comparator.comparingDouble((Scored s) -> s.score()).reversed()
                .thenComparingLong(s -> -s.doc().createdAtMs()));
        Set<String> seen = new HashSet<>();
        List<RecallHit> out = new ArrayList<>();
        for (Scored s : scored) {
            HistoryDoc d = s.doc();
            if (!seen.add(d.convId() + "\u0000" + normalizeKey(d.text()))) { continue; }
            out.add(new RecallHit(d.convId(), d.sessionTitle(), d.msgId(), d.role(), d.createdAtMs(),
                    buildSnippet(d.text(), q.tokens()), Math.round(s.score() * 10_000.0) / 10_000.0));
            if (out.size() >= q.limit()) { break; }
        }
        return out;
    }

    static String buildSnippet(String text, List<String> tokens) {
        String flat = text == null ? "" : text.replaceAll("\\s+", " ").trim();
        String lower = flat.toLowerCase(Locale.ROOT);
        if (lower.length() != flat.length()) {
            lower = flat;
        }
        int best = -1;
        String hit = "";
        for (String t : tokens) {
            int i = t.isEmpty() ? -1 : lower.indexOf(t);
            if (i >= 0 && (best < 0 || i < best)) {
                best = i;
                hit = t;
            }
        }
        if (best < 0) {
            return flat.length() > 80 ? flat.substring(0, 80) + "…" : flat;
        }
        int start = Math.max(0, best - 24);
        int end = Math.min(flat.length(), best + hit.length() + 40);
        if (start > 0 && Character.isLowSurrogate(flat.charAt(start))) { start--; }
        if (end < flat.length() && Character.isLowSurrogate(flat.charAt(end))) { end++; }
        int hitEnd = best + hit.length();
        return (start > 0 ? "…" : "") + flat.substring(start, best) + "**" + flat.substring(best, hitEnd) + "**"
                + flat.substring(hitEnd, end) + (end < flat.length() ? "…" : "");
    }

    static HistoryDoc docFromPayload(String convId, String title, String msgId, String rowRole, long rowCreatedAt, String payloadJson) {
        JSONObject p;
        try {
            p = new JSONObject(payloadJson == null ? "{}" : payloadJson);
        } catch (Exception e) {
            return null;
        }
        String status = p.optString("status", "sent");
        String role = p.optString("role", rowRole == null ? "" : rowRole);
        String text = p.optString("text", "").trim();
        if (text.isEmpty() || "typing".equals(status) || "error".equals(status)
                || !("user".equals(role) || "assistant".equals(role))) {
            return null;
        }
        long created = rowCreatedAt > 0 ? rowCreatedAt : p.optLong("createdAt", 0L);
        return new HistoryDoc(convId, "private", SCOPE, msgId, role, title == null ? "" : title, created, truncate(text, 4000));
    }

    JSONObject handleApi(String path, String rawBody) {
        String rel = path == null ? "" : path.trim().replaceFirst("^/+", "");
        JSONObject obj;
        try {
            obj = new JSONObject(rawBody == null || rawBody.trim().isEmpty() ? "{}" : rawBody);
        } catch (Exception e) {
            return reply(400, json("ok", false, "error", "invalid json"));
        }
        if (!SCOPE.equals(obj.optString("scope", SCOPE))) {
            return reply(400, json("ok", false, "error", "scope must be assistant"));
        }
        try {
            return switch (rel) {
                case ROUTE_PREFIX + "profile/list" -> reply(200, listBody());
                case ROUTE_PREFIX + "profile/save" -> {
                    JSONObject b = saveProfile(optText(obj, "id"), optText(obj, "category"), optText(obj, "content"));
                    yield reply(b.optBoolean("ok") ? 200 : (b.optBoolean("overLimit") ? 422 : 400), b);
                }
                case ROUTE_PREFIX + "profile/delete" -> reply(200, deleteProfile(optText(obj, "id")));
                case ROUTE_PREFIX + "profile/clear" -> reply(200, clearProfile());
                case ROUTE_PREFIX + "recall" -> {
                    String q = optText(obj, "query");
                    if (q == null || q.trim().isEmpty()) {
                        yield reply(400, json("ok", false, "error", "missing query"));
                    }
                    yield reply(200, recall(buildQuery(q, obj.optLong("daysAgo", 0L), obj.optLong("fromMs", 0L),
                            obj.optLong("toMs", 0L), optText(obj, "excludeSessionId"), obj.optInt("limit", 5))));
                }
                default -> reply(404, json("ok", false, "error", "unknown assistant memory route"));
            };
        } catch (Exception e) {
            return reply(500, json("ok", false, "error", e.getMessage() == null ? "assistant memory error" : e.getMessage()));
        }
    }

    private static String optText(JSONObject obj, String key) {
        Object raw = obj.isNull(key) ? null : obj.opt(key);
        return raw instanceof String s ? s : null;
    }

    private static String truncate(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }

    static JSONObject reply(int status, JSONObject body) { return json("status", status, "body", body); }

    static JSONObject json(Object... pairs) {
        JSONObject out = new JSONObject();
        try {
            for (int i = 0; i + 1 < pairs.length; i += 2) {
                out.put((String) pairs[i], pairs[i + 1]);
            }
        } catch (JSONException ignored) {}
        return out;
    }
}
