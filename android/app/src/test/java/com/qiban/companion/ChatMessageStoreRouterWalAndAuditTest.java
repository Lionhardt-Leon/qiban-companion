package com.qiban.companion;

import static org.junit.Assert.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/**
 * Pure-JVM (zero android.*) tests covering all 7 /api/chat-store/* routes, per-conversation
 * isolation, fritia_long_term_memory safe audit/cleanup, off-main qiban-chat-store-sqlite
 * execution, WAL PASSIVE/TRUNCATE/BUSY degradation, anti-resurrection, and CoreDiagnostics.
 */
public class ChatMessageStoreRouterWalAndAuditTest {
    @Test
    public void sevenRoutesSupportNoDiskReadIncrementalIsolationPaginationAndMetaPatch() throws Exception {
        FakeChatMessageStoreOps fake = new FakeChatMessageStoreOps();
        AtomicLong clock = new AtomicLong(1_760_000_100_000L);
        Map<String, String> stateMap = new HashMap<>();
        ChatMessageStoreModels.ChatStateSource source = mapSource(stateMap);

        try (ChatMessageStore store = new ChatMessageStore(
                null, fake, new UnifiedMemoryWalPolicy(8 * 1024 * 1024L, 0L),
                () -> false, clock::get, source, null)) {
            // 1. No-disk-on-read: status/bootstrap/page must NOT create/open DB when absent.
            JSONObject st0 = store.handleLocalApi("api/chat-store/status", "{}");
            assertEquals(200, st0.getInt("status"));
            assertTrue(st0.getJSONObject("body").getBoolean("ok"));
            assertTrue(st0.getJSONObject("body").getBoolean("ready"));
            assertFalse(st0.getJSONObject("body").getBoolean("exists"));
            assertEquals(0, fake.openCount.get());

            JSONObject bs0 = store.handleLocalApi("api/chat-store/bootstrap", "{}");
            assertEquals(200, bs0.getInt("status"));
            assertEquals(0, bs0.getJSONObject("body").getJSONArray("conversations").length());
            assertEquals(0, fake.openCount.get());

            JSONObject pg0 = store.handleLocalApi("api/chat-store/messages/page",
                    new JSONObject().put("convId", "conv_a").toString());
            assertEquals(200, pg0.getInt("status"));
            assertEquals(0, pg0.getJSONObject("body").getJSONArray("messages").length());
            assertEquals(0, fake.openCount.get());

            // 2. meta/patch seeds characters & 2 conversations.
            JSONObject mp1 = store.handleLocalApi("api/chat-store/meta/patch", new JSONObject()
                    .put("version", 1)
                    .put("activeConversationId", "conv_a")
                    .put("upsertCharacters", new JSONArray()
                            .put(new JSONObject().put("id", "c1").put("name", "恩雅"))
                            .put(new JSONObject().put("id", "c2").put("name", "芬妮")))
                    .put("upsertConversations", new JSONArray()
                            .put(new JSONObject().put("id", "conv_a").put("title", "会话A"))
                            .put(new JSONObject().put("id", "conv_b").put("title", "会话B")))
                    .put("extra", new JSONObject().put("themeFlag", "obsidian"))
                    .toString());
            assertEquals(200, mp1.getInt("status"));
            assertEquals(2, mp1.getJSONObject("body").getInt("conversationCount"));
            assertEquals(2, mp1.getJSONObject("body").getInt("characterCount"));

            // 3. messages/upsert into conv_a (5 msgs) & conv_b (1 msg) with strict isolation.
            JSONArray batchA = new JSONArray();
            for (int i = 1; i <= 5; i++) {
                batchA.put(new JSONObject()
                        .put("id", "a" + i).put("role", i % 2 == 1 ? "user" : "assistant")
                        .put("text", "A消息#" + i).put("createdAt", 1_760_000_100_000L + i * 1000L));
            }
            JSONObject upA = store.handleLocalApi("api/chat-store/messages/upsert",
                    new JSONObject().put("convId", "conv_a").put("messages", batchA).toString());
            assertEquals(200, upA.getInt("status"));
            assertEquals(5, upA.getJSONObject("body").getInt("inserted"));
            assertEquals(5L, upA.getJSONObject("body").getLong("lastSeq"));

            // In-place edit of a2 preserves original seq=2.
            JSONObject upEdit = store.handleLocalApi("api/chat-store/messages/upsert", new JSONObject()
                    .put("convId", "conv_a")
                    .put("message", new JSONObject().put("id", "a2").put("role", "assistant")
                            .put("text", "A消息#2-已修订").put("createdAt", 1_760_000_102_000L))
                    .toString());
            assertEquals(200, upEdit.getInt("status"));
            assertEquals(1, upEdit.getJSONObject("body").getInt("updated"));
            assertEquals(0, upEdit.getJSONObject("body").getInt("inserted"));
            assertEquals(2L, upEdit.getJSONObject("body").getJSONObject("seqs").getLong("a2"));

            store.handleLocalApi("api/chat-store/messages/upsert", new JSONObject()
                    .put("convId", "conv_b")
                    .put("message", new JSONObject().put("id", "b1").put("role", "user")
                            .put("text", "B独立消息").put("createdAt", 1_760_000_110_000L))
                    .toString());

            // 4. messages/page backward pagination on conv_a.
            JSONObject p1 = store.handleLocalApi("api/chat-store/messages/page",
                    new JSONObject().put("convId", "conv_a").put("limit", 2).toString());
            JSONObject p1b = p1.getJSONObject("body");
            assertEquals(2, p1b.getJSONArray("messages").length());
            assertEquals("a4", p1b.getJSONArray("messages").getJSONObject(0).getString("id"));
            assertEquals("a5", p1b.getJSONArray("messages").getJSONObject(1).getString("id"));
            assertEquals(4L, p1b.getLong("oldestSeq"));
            assertEquals(5L, p1b.getLong("newestSeq"));
            assertTrue(p1b.getBoolean("hasMore"));
            assertEquals(5, p1b.getInt("totalCount"));

            JSONObject p2 = store.handleLocalApi("api/chat-store/messages/page",
                    new JSONObject().put("convId", "conv_a").put("beforeSeq", 4L).put("limit", 3).toString());
            JSONObject p2b = p2.getJSONObject("body");
            assertEquals(3, p2b.getJSONArray("messages").length());
            assertEquals("a1", p2b.getJSONArray("messages").getJSONObject(0).getString("id"));
            assertEquals("A消息#2-已修订", p2b.getJSONArray("messages").getJSONObject(1).getString("text"));
            assertFalse(p2b.getBoolean("hasMore"));

            // 5. meta/patch must NOT touch chat_messages or reset message_count/last_seq!
            JSONObject mp2 = store.handleLocalApi("api/chat-store/meta/patch", new JSONObject()
                    .put("upsertConversations", new JSONArray()
                            .put(new JSONObject().put("id", "conv_a").put("title", "会话A-改名")))
                    .put("deleteCharacterIds", new JSONArray().put("c2"))
                    .put("conversationOrder", new JSONArray().put("conv_b").put("conv_a"))
                    .toString());
            assertEquals(200, mp2.getInt("status"));
            assertEquals(1, mp2.getJSONObject("body").getInt("characterCount"));
            JSONObject bsAfter = store.handleLocalApi("api/chat-store/bootstrap",
                    new JSONObject().put("recentLimit", 2).put("activeOnly", true).toString());
            JSONObject bsBody = bsAfter.getJSONObject("body");
            assertEquals(2, bsBody.getJSONObject("messages").getJSONArray("conv_a").length());
            assertEquals(5, bsBody.getJSONObject("messageWindows").getJSONObject("conv_a").getInt("totalCount"));
            assertFalse("activeOnly=true omits conv_b messages", bsBody.getJSONObject("messages").has("conv_b"));

            // 6. messages/delete single msg -> conv_b untouched, lastSeq monotonic; deleteConversation updates activeId.
            JSONObject d1 = store.handleLocalApi("api/chat-store/messages/delete",
                    new JSONObject().put("convId", "conv_a").put("msgIds", new JSONArray().put("a5")).toString());
            assertEquals(200, d1.getInt("status"));
            assertEquals(1, d1.getJSONObject("body").getInt("deleted"));
            assertEquals(4, d1.getJSONObject("body").getInt("messageCount"));
            assertEquals(1, store.fetchMessagesPage("conv_b", null, 10).getInt("totalCount"));

            JSONObject dConv = store.handleLocalApi("api/chat-store/messages/delete",
                    new JSONObject().put("convId", "conv_a").put("deleteConversation", true).toString());
            assertEquals(200, dConv.getInt("status"));
            assertTrue(dConv.getJSONObject("body").getBoolean("conversationDeleted"));
            assertEquals("conv_b", store.bootstrap(5, false, null).getString("activeConversationId"));

            // 7. migrate via router: corrupt JSON -> 422 with {ok:false,status:"failed",error:...}; 404/413 semantics.
            stateMap.put(ChatMessageStoreMigrator.CHAT_STORE_KEY, "{broken-json");
            JSONObject migBad = store.handleLocalApi("api/chat-store/migrate",
                    new JSONObject().put("force", true).toString());
            assertEquals(422, migBad.getInt("status"));
            assertFalse(migBad.getJSONObject("body").getBoolean("ok"));
            assertEquals("failed", migBad.getJSONObject("body").getString("status"));

            JSONObject unknown = store.handleLocalApi("api/chat-store/nonexistent", "{}");
            assertEquals(404, unknown.getInt("status"));
            assertFalse(unknown.getJSONObject("body").getBoolean("ok"));

            assertEquals(16 * 1024 * 1024, ChatMessageStoreCodec.MAX_REQUEST_BODY_BYTES);
            String over512KiB = new JSONObject()
                    .put("extra", new JSONObject().put("largeNote", "x".repeat(600 * 1024)))
                    .toString();
            JSONObject acceptedLarge = store.handleLocalApi("api/chat-store/meta/patch", over512KiB);
            assertEquals(200, acceptedLarge.getInt("status"));
            assertTrue(acceptedLarge.getJSONObject("body").getBoolean("ok"));

            String smallBody = new JSONObject()
                    .put("extra", new JSONObject().put("note", "a".repeat(256)))
                    .toString();
            ChatMessageApiRouter.ApiResponse underCap = ChatMessageApiRouter.route(
                    "api/chat-store/meta/patch", smallBody, store, clock.get(), 1024);
            assertEquals(200, underCap.status());
            String overCapBody = new JSONObject()
                    .put("extra", new JSONObject().put("note", "x".repeat(1200)))
                    .toString();
            ChatMessageApiRouter.ApiResponse tooLarge = ChatMessageApiRouter.route(
                    "api/chat-store/meta/patch", overCapBody, store, clock.get(), 1024);
            assertEquals(413, tooLarge.status());
            assertFalse(tooLarge.body().getBoolean("ok"));
        }
    }

    @Test
    public void legacyLongTermMemoryAuditAndCleanupHardRefusesUncoveredEntries() throws Exception {
        Map<String, String> stateMap = new HashMap<>();
        stateMap.put(ChatMessageStoreMigrator.LEGACY_LONG_TERM_MEMORY_KEY, new JSONObject()
                .put("memories", new JSONArray()
                        .put(new JSONObject().put("text", "喜欢抹茶拿铁"))
                        .put(new JSONObject().put("text", "未迁移的重要约定")))
                .toString());
        stateMap.put(ChatMessageStoreMigrator.STRUCTURED_MEMORY_KEY, new JSONArray()
                .put(new JSONObject().put("content", "  喜欢抹茶拿铁  "))
                .toString());
        ChatMessageStoreModels.ChatStateSource source = mapSource(stateMap);

        ChatMessageStoreModels.LegacyMemoryAuditResult audit1 =
                ChatMessageStoreMigrator.auditLegacyLongTermMemory(source, () -> 12);
        assertTrue(audit1.exists());
        assertEquals(2, audit1.legacyEntryCount());
        assertEquals(1, audit1.coveredInStructuredCount());
        assertEquals(1, audit1.uncoveredEntryCount());
        assertEquals(12, audit1.unifiedIndexEntryCount());
        assertFalse(audit1.safeToCleanup());

        // Hard refuse when uncovered > 0 and force = false, even if dryRun = false!
        ChatMessageStoreModels.LegacyMemoryCleanupResult refused =
                ChatMessageStoreMigrator.cleanupLegacyLongTermMemoryIfSafe(source, () -> 12, false, false);
        assertFalse(refused.deleted());
        assertTrue("Uncovered legacy key must NOT be deleted",
                stateMap.containsKey(ChatMessageStoreMigrator.LEGACY_LONG_TERM_MEMORY_KEY));

        // Cover all entries -> default dryRun=true still refuses actual deletion; dryRun=false deletes cleanly.
        stateMap.put(ChatMessageStoreMigrator.STRUCTURED_MEMORY_KEY, new JSONArray()
                .put(new JSONObject().put("content", "喜欢抹茶拿铁"))
                .put(new JSONObject().put("content", "未迁移的重要约定"))
                .toString());
        ChatMessageStoreModels.LegacyMemoryCleanupResult dry =
                ChatMessageStoreMigrator.cleanupLegacyLongTermMemoryIfSafe(source, () -> 12);
        assertTrue(dry.dryRun());
        assertFalse(dry.deleted());
        assertTrue(dry.audit().safeToCleanup());
        assertTrue(stateMap.containsKey(ChatMessageStoreMigrator.LEGACY_LONG_TERM_MEMORY_KEY));

        ChatMessageStoreModels.LegacyMemoryCleanupResult cleaned =
                ChatMessageStoreMigrator.cleanupLegacyLongTermMemoryIfSafe(source, () -> 12, false, false);
        assertTrue(cleaned.deleted());
        assertFalse(stateMap.containsKey(ChatMessageStoreMigrator.LEGACY_LONG_TERM_MEMORY_KEY));

        // Explicit force=true overrides uncovered guard only when explicitly requested.
        stateMap.put(ChatMessageStoreMigrator.LEGACY_LONG_TERM_MEMORY_KEY,
                new JSONObject().put("memories", new JSONArray()
                        .put(new JSONObject().put("text", "仅强制删除"))).toString());
        ChatMessageStoreModels.LegacyMemoryCleanupResult forced =
                ChatMessageStoreMigrator.cleanupLegacyLongTermMemoryIfSafe(source, () -> 12, false, true);
        assertTrue(forced.deleted());
        assertFalse(stateMap.containsKey(ChatMessageStoreMigrator.LEGACY_LONG_TERM_MEMORY_KEY));
    }

    @Test
    public void executorRunsOffMainManagesWalBusyDegradeAntiResurrectionAndDiagnostics() throws Exception {
        FakeChatMessageStoreOps fake = new FakeChatMessageStoreOps();
        AtomicLong clock = new AtomicLong(1_760_000_200_000L);
        String callerThread = Thread.currentThread().getName();
        ChatMessageStore store = new ChatMessageStore(
                null,
                fake,
                new UnifiedMemoryWalPolicy(4096L, 0L),
                () -> callerThread.equals(Thread.currentThread().getName()),
                clock::get,
                null,
                null
        );

        List<String> observed = new CopyOnWriteArrayList<>();
        AtomicBoolean anyMain = new AtomicBoolean(false);
        store.setOffMainObserverForTesting((op, isMain, threadName) -> {
            observed.add(op + "@" + threadName);
            if (isMain) {
                anyMain.set(true);
            }
        });

        fake.simulatedWalBytes.set(600L * 1024L);
        JSONObject upResp = store.handleLocalApi("api/chat-store/messages/upsert", new JSONObject()
                .put("convId", "conv_wal")
                .put("message", new JSONObject().put("id", "mw1").put("role", "user")
                        .put("text", "绝不泄露的正文秘密").put("createdAt", 1_760_000_200_000L))
                .toString());
        assertEquals(200, upResp.getInt("status"));

        // Verify SQLITE_BUSY graceful degradation + recovery on TRUNCATE checkpoint.
        fake.simulateBusy.set(true);
        UnifiedMemoryWalPolicy.CheckpointResult busy = store.checkpointAsync(true).get(5, TimeUnit.SECONDS);
        assertTrue(busy.busy());
        assertFalse(busy.succeeded());
        assertFalse(busy.executedOnMainThread());

        fake.simulateBusy.set(false);
        UnifiedMemoryWalPolicy.CheckpointResult ok = store.checkpointAsync(true).get(5, TimeUnit.SECONDS);
        assertFalse(ok.busy());
        assertTrue(ok.succeeded());
        assertEquals(0L, fake.simulatedWalBytes.get());
        assertTrue("Passive checkpoint must have fired on WAL >= threshold", fake.passiveCount.get() >= 1);

        // Main-thread snapshotDiagnosticsJson uses lock-free cached metrics with zero body leakage.
        JSONObject diagJson = store.snapshotDiagnosticsJson();
        assertTrue(diagJson.getBoolean("exists"));
        assertTrue(diagJson.getBoolean("sqliteAuthoritative"));
        assertEquals(1, diagJson.getInt("messageCount"));
        assertEquals(0, diagJson.getInt("conversationCount"));
        assertEquals(0L, diagJson.getLong("walBytes"));
        assertEquals("TRUNCATE", diagJson.getJSONObject("lastCheckpoint").getString("mode"));
        assertFalse(diagJson.getJSONObject("lastCheckpoint").getBoolean("busy"));
        assertFalse("Diagnostics JSON must never leak message body", diagJson.toString().contains("绝不泄露的正文秘密"));

        // closeAsync() finalizes TRUNCATE + close and blocks resurrection.
        store.closeAsync().get(5, TimeUnit.SECONDS);
        assertTrue(store.isClosed());
        assertEquals(1, fake.closeCount.get());
        int opsAfterClose = fake.totalStoreOps.get();

        JSONObject afterCloseApi = store.handleLocalApi("api/chat-store/status", "{}");
        assertEquals(503, afterCloseApi.getInt("status"));
        assertFalse(afterCloseApi.getJSONObject("body").getBoolean("ok"));
        store.scheduleTruncateCheckpoint();
        assertEquals(1, fake.openCount.get());
        assertEquals("Zero store ops may execute after close", opsAfterClose, fake.totalStoreOps.get());
        assertFalse("Zero ops may execute on main thread", anyMain.get());
        assertFalse(observed.isEmpty());
        for (String entry : observed) {
            assertTrue("Expected qiban-chat-store-sqlite thread, got: " + entry,
                    entry.endsWith("@" + ChatMessageStoreExecutor.THREAD_NAME));
        }
    }

    private static ChatMessageStoreModels.ChatStateSource mapSource(Map<String, String> map) {
        return new ChatMessageStoreModels.ChatStateSource() {
            @Override
            public String readValue(String key) {
                return map.get(key);
            }

            @Override
            public void deleteKey(String key) {
                map.remove(key);
            }
        };
    }
}
