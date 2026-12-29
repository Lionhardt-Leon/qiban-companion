package com.qiban.companion;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public final class Wave4BMemoryTest {
    private static final long NOW = 1_767_000_000_000L;
    private static final long DAY = AssistantMemoryStore.DAY_MS;

    private static AssistantMemoryStore.HistoryDoc doc(String conv, String type, String mode, String msg, long ageDays, String text) {
        return new AssistantMemoryStore.HistoryDoc(conv, type, mode, msg, "user", "会话-" + conv, NOW - ageDays * DAY, text);
    }

    private static List<AssistantMemoryStore.HistoryDoc> mixedDocs() {
        List<AssistantMemoryStore.HistoryDoc> docs = new ArrayList<>();
        docs.add(doc("private:assist_1", "private", "assistant", "m1", 1, "Q3 预算表里抹茶千层的采购成本需要复核"));
        docs.add(doc("private:assist_2", "private", "assistant", "m2", 10, "上次讨论的抹茶千层供应商合同已经签了"));
        docs.add(doc("private:assist_3", "private", "assistant", "m3", 40, "很久以前提过抹茶千层的定价策略"));
        docs.add(doc("private:fenny", "private", "companion", "c1", 1, "伴侣私聊：我最喜欢抹茶千层了"));
        docs.add(doc("private:rpg_camp", "private", "rpg", "r1", 1, "RPG 剧情：酒馆里的抹茶千层"));
        docs.add(doc("group_abc", "group", "assistant", "g1", 1, "群聊里的抹茶千层讨论"));
        docs.add(doc("group_xyz", "group", "companion", "g2", 1, "圆桌抹茶千层聚会"));
        return docs;
    }

    private static AssistantMemoryStore newStore(List<AssistantMemoryStore.HistoryDoc> docs, AtomicLong clock) {
        return new AssistantMemoryStore(new AssistantMemoryStore.MemoryCoreBackend(),
                AssistantMemoryStore.inMemoryHistory(() -> docs), clock::get);
    }

    private static JSONObject api(AssistantMemoryStore store, String route, String body) {
        return store.handleApi(AssistantMemoryStore.ROUTE_PREFIX + route, body);
    }

    @Test
    public void layer1CrudDedupAndScopeAssistant() throws Exception {
        AtomicLong clock = new AtomicLong(NOW);
        AssistantMemoryStore store = newStore(List.of(), clock);
        JSONObject a = store.saveProfile(null, "preference", "  回答尽量简洁，先给结论  ");
        assertTrue(a.getBoolean("ok"));
        assertFalse(a.getBoolean("duplicate"));
        JSONObject item = a.getJSONObject("item");
        assertEquals("assistant", item.getString("scope"));
        assertEquals("回答尽量简洁，先给结论", item.getString("content"));
        assertEquals(11, a.getInt("totalChars"));

        JSONObject dup = store.saveProfile(null, "work", "回答尽量简洁， 先给结论");
        assertTrue(dup.getBoolean("duplicate"));
        assertEquals(item.getString("id"), dup.getJSONObject("item").getString("id"));
        assertEquals(1, store.listProfile().size());

        clock.addAndGet(1000);
        JSONObject upd = store.saveProfile(item.getString("id"), "bogus-cat", "回答简洁");
        assertTrue(upd.getBoolean("ok"));
        assertEquals("other", upd.getJSONObject("item").getString("category"));
        assertEquals(4, upd.getInt("totalChars"));
        assertEquals(NOW, upd.getJSONObject("item").getLong("createdAtMs"));
        assertEquals(NOW + 1000, upd.getJSONObject("item").getLong("updatedAtMs"));

        store.saveProfile(null, "work", "主要使用 Swift 与 Java");
        assertEquals(2, store.listProfile().size());
        JSONObject del = store.deleteProfile(item.getString("id"));
        assertTrue(del.getBoolean("deleted"));
        assertFalse(store.deleteProfile("missing").getBoolean("deleted"));
        JSONObject cleared = store.clearProfile();
        assertEquals(1, cleared.getInt("cleared"));
        assertEquals(0, cleared.getInt("totalChars"));
        assertTrue(store.listProfile().isEmpty());
    }

    @Test
    public void layer1Rejects500CharOverflowWithStructuredError() throws Exception {
        AssistantMemoryStore store = newStore(List.of(), new AtomicLong(NOW));
        String big = "记".repeat(490);
        assertTrue(store.saveProfile(null, "profile", big).getBoolean("ok"));
        JSONObject over = store.saveProfile(null, "profile", "这一条会超过上限的内容");
        assertFalse(over.getBoolean("ok"));
        assertTrue(over.getBoolean("overLimit"));
        assertEquals(490, over.getInt("currentChars"));
        assertEquals(500, over.getInt("maxChars"));
        assertTrue(over.getString("error").contains("500"));
        assertTrue(store.saveProfile(null, "profile", "刚好十个字的记忆内容").getBoolean("ok"));
        assertEquals(500, AssistantMemoryStore.totalChars(store.listProfile()));
        assertEquals(2, AssistantMemoryStore.charCount("😀a"));
    }

    @Test
    public void layer2RecallIsStrictlyIsolatedToAssistantPrivate() throws Exception {
        AssistantMemoryStore store = newStore(mixedDocs(), new AtomicLong(NOW));
        JSONObject res = store.recall(store.buildQuery("抹茶千层", 0, 0, 0, "", 10));
        assertTrue(res.getBoolean("ok"));
        assertEquals("memory", res.getString("engine"));
        assertEquals(3, res.getInt("indexedMessages"));
        JSONArray hits = res.getJSONArray("hits");
        assertEquals(3, hits.length());
        for (int i = 0; i < hits.length(); i++) {
            JSONObject h = hits.getJSONObject(i);
            assertTrue(h.getString("sessionId").startsWith("private:assist_"));
            assertTrue(h.getString("snippet").contains("**"));
            String s = h.toString();
            assertFalse(s.contains("伴侣") || s.contains("RPG") || s.contains("群聊") || s.contains("圆桌"));
        }
        assertEquals("private:assist_1", hits.getJSONObject(0).getString("sessionId"));
        assertEquals("会话-private:assist_1", hits.getJSONObject(0).getString("sessionTitle"));
    }

    @Test
    public void layer2TimeRangeExcludeSessionAndLimitFilters() throws Exception {
        AssistantMemoryStore store = newStore(mixedDocs(), new AtomicLong(NOW));
        JSONArray recent = store.recall(store.buildQuery("抹茶千层", 7, 0, 0, "", 10)).getJSONArray("hits");
        assertEquals(1, recent.length());
        assertEquals("private:assist_1", recent.getJSONObject(0).getString("sessionId"));

        JSONArray excluded = store.recall(store.buildQuery("抹茶千层", 30, 0, 0, "private:assist_1", 10)).getJSONArray("hits");
        assertEquals(1, excluded.length());
        assertEquals("private:assist_2", excluded.getJSONObject(0).getString("sessionId"));

        JSONArray window = store.recall(store.buildQuery("抹茶千层", 0, NOW - 45 * DAY, NOW - 20 * DAY, "", 10)).getJSONArray("hits");
        assertEquals(1, window.length());
        assertEquals("private:assist_3", window.getJSONObject(0).getString("sessionId"));

        assertEquals(2, store.recall(store.buildQuery("抹茶千层", 0, 0, 0, "", 2)).getJSONArray("hits").length());
        assertEquals(0, store.recall(store.buildQuery("完全不相关的火星殖民", 0, 0, 0, "", 5)).getJSONArray("hits").length());
    }

    @Test
    public void layer2CjkBigramRecallMatchesPartialPhrases() throws Exception {
        AssistantMemoryStore store = newStore(mixedDocs(), new AtomicLong(NOW));
        AssistantMemoryStore.RecallQuery q = store.buildQuery("供应商合同", 0, 0, 0, "", 5);
        assertFalse(q.tokens().isEmpty());
        JSONArray hits = store.recall(q).getJSONArray("hits");
        assertEquals("private:assist_2", hits.getJSONObject(0).getString("sessionId"));
        assertTrue(hits.getJSONObject(0).getString("snippet").contains("**"));
        assertEquals("**Q3** 预算", AssistantMemoryStore.buildSnippet("Q3 预算", List.of("q3")));
    }

    @Test
    public void payloadParserSkipsTypingErrorAndEmptyMessages() {
        assertNull(AssistantMemoryStore.docFromPayload("c", "t", "m", "assistant", 1, "{\"role\":\"assistant\",\"text\":\"x\",\"status\":\"typing\"}"));
        assertNull(AssistantMemoryStore.docFromPayload("c", "t", "m", "assistant", 1, "{\"role\":\"assistant\",\"text\":\"x\",\"status\":\"error\"}"));
        assertNull(AssistantMemoryStore.docFromPayload("c", "t", "m", "user", 1, "{\"role\":\"user\",\"text\":\"   \"}"));
        assertNull(AssistantMemoryStore.docFromPayload("c", "t", "m", "system", 1, "{\"role\":\"system\",\"text\":\"sys\"}"));
        assertNull(AssistantMemoryStore.docFromPayload("c", "t", "m", "user", 1, "not-json"));
        AssistantMemoryStore.HistoryDoc ok = AssistantMemoryStore.docFromPayload("c", "标题", "m", "user", 0,
                "{\"role\":\"user\",\"text\":\" 你好世界 \",\"createdAt\":42}");
        assertNotNull(ok);
        assertEquals("你好世界", ok.text());
        assertEquals(42L, ok.createdAtMs());
        assertEquals("assistant", ok.mode());
    }

    @Test
    public void allFiveApiRoutesAndScopeGuard() throws Exception {
        AssistantMemoryStore store = newStore(mixedDocs(), new AtomicLong(NOW));
        JSONObject save = api(store, "profile/save", "{\"category\":\"work\",\"content\":\"负责 iOS 发布\"}");
        assertEquals(200, save.getInt("status"));
        String id = save.getJSONObject("body").getJSONObject("item").getString("id");

        JSONObject list = api(store, "profile/list", "{}").getJSONObject("body");
        assertEquals("assistant", list.getString("scope"));
        assertEquals(1, list.getJSONArray("items").length());
        assertEquals(500, list.getInt("maxChars"));

        JSONObject over = api(store, "profile/save", new JSONObject().put("content", "长".repeat(600)).toString());
        assertEquals(422, over.getInt("status"));
        assertTrue(over.getJSONObject("body").getBoolean("overLimit"));
        assertEquals(400, api(store, "profile/save", "{\"content\":\"\"}").getInt("status"));
        assertEquals(400, api(store, "profile/save", "{\"scope\":\"companion\",\"content\":\"越权\"}").getInt("status"));
        assertEquals(400, api(store, "profile/list", "{not json").getInt("status"));

        JSONObject del = api(store, "profile/delete", new JSONObject().put("id", id).toString()).getJSONObject("body");
        assertTrue(del.getBoolean("deleted"));
        api(store, "profile/save", "{\"content\":\"喜欢表格输出\"}");
        JSONObject clear = api(store, "profile/clear", "{}").getJSONObject("body");
        assertEquals(1, clear.getInt("cleared"));

        JSONObject recall = api(store, "recall", "{\"query\":\"抹茶千层\",\"daysAgo\":30,\"excludeSessionId\":\"private:assist_2\",\"limit\":5}");
        assertEquals(200, recall.getInt("status"));
        JSONObject rb = recall.getJSONObject("body");
        assertTrue(rb.has("elapsedMs"));
        assertEquals(1, rb.getJSONArray("hits").length());
        assertEquals("private:assist_1", rb.getJSONArray("hits").getJSONObject(0).getString("sessionId"));
        assertEquals(400, api(store, "recall", "{\"query\":\"  \"}").getInt("status"));
        assertEquals(404, store.handleApi("api/assistant-memory/unknown", "{}").getInt("status"));
        assertEquals(200, store.handleApi("/api/assistant-memory/profile/list", "").getInt("status"));
    }
}
