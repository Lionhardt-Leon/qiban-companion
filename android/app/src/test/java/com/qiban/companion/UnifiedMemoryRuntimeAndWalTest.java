package com.qiban.companion;

import static org.junit.Assert.*;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/**
 * Pure-JVM (zero android.*) tests for UnifiedMemoryWalPolicy, UnifiedMemoryApiRouter (all 7 routes),
 * and UnifiedMemoryExecutor / UnifiedMemoryIndex off-main serial execution, busy degrade, and anti-resurrection.
 */
public class UnifiedMemoryRuntimeAndWalTest {
    @Test
    public void walPolicyThrottlesCoalescesDetectsBusyAndFormatsDiagnosticsJson() throws Exception {
        UnifiedMemoryWalPolicy policy = new UnifiedMemoryWalPolicy(512 * 1024L, 2_000L);
        assertFalse(policy.trySchedulePassive(256 * 1024L, 1_000L));
        assertTrue(policy.trySchedulePassive(600 * 1024L, 1_000L));
        assertFalse("Duplicate passive while pending must coalesce", policy.trySchedulePassive(700 * 1024L, 1_100L));
        assertTrue(policy.beginExecution(UnifiedMemoryWalPolicy.Mode.PASSIVE));
        policy.recordResult(UnifiedMemoryWalPolicy.CheckpointResult.fromPragmaRow(
                UnifiedMemoryWalPolicy.Mode.PASSIVE, false, 0, 18, 18), 1_500L);
        assertFalse("Cooldown suppresses immediate passive thrash", policy.trySchedulePassive(700 * 1024L, 2_000L));
        assertTrue("Passive allowed after cooldown", policy.trySchedulePassive(700 * 1024L, 3_600L));

        assertTrue(policy.tryScheduleTruncate(true));
        assertFalse("Duplicate truncate must coalesce", policy.tryScheduleTruncate(true));
        assertTrue(policy.beginExecution(UnifiedMemoryWalPolicy.Mode.TRUNCATE));
        UnifiedMemoryWalPolicy.CheckpointResult truncRes = UnifiedMemoryWalPolicy.CheckpointResult.fromPragmaRow(
                UnifiedMemoryWalPolicy.Mode.TRUNCATE, false, 0, 12, 12);
        policy.recordResult(truncRes, 4_000L);

        assertTrue(UnifiedMemoryWalPolicy.isBusyException(new RuntimeException("SQLITE_BUSY: database is locked")));
        assertFalse(UnifiedMemoryWalPolicy.isBusyException(new IllegalArgumentException("bad arg")));

        JSONObject memDiag = UnifiedMemoryWalPolicy.buildDiagnosticsJson(
                new UnifiedMemoryCore.StorageMetrics(
                        true, UnifiedMemoryCore.SearchEngine.FTS5, 320 * 1024L, 0L, 32 * 1024L, 42),
                truncRes
        );
        assertTrue(memDiag.getBoolean("supported"));
        assertEquals("fts5", memDiag.getString("engine"));
        assertEquals(42, memDiag.getInt("entryCount"));
        assertEquals(320 * 1024L, memDiag.getLong("dbBytes"));
        assertEquals(0L, memDiag.getLong("walBytes"));
        assertEquals(32 * 1024L, memDiag.getLong("shmBytes"));
        assertEquals(352 * 1024L, memDiag.getLong("totalBytes"));
        assertEquals(0.0, memDiag.getDouble("walToDbRatio"), 0.001);
        assertEquals("TRUNCATE", memDiag.getJSONObject("lastCheckpoint").getString("mode"));
        assertFalse(memDiag.getJSONObject("lastCheckpoint").getBoolean("busy"));
        assertEquals(12, memDiag.getJSONObject("lastCheckpoint").getInt("logFrames"));
        assertEquals(12, memDiag.getJSONObject("lastCheckpoint").getInt("checkpointedFrames"));

        // Unsupported fallback metrics must keep safe zero defaults.
        JSONObject unsupported = UnifiedMemoryWalPolicy.buildDiagnosticsJson(null, null);
        assertFalse(unsupported.getBoolean("supported"));
        assertEquals("none", unsupported.getString("engine"));
        assertEquals(0, unsupported.getInt("entryCount"));
        assertFalse(unsupported.has("lastCheckpoint"));
    }

    @Test
    public void apiRouterHandlesAllSevenRoutesWithStrictScopeAndRolloutPreservation() throws Exception {
        FakeUnifiedMemoryStoreOps fake = new FakeUnifiedMemoryStoreOps(UnifiedMemoryCore.SearchEngine.FTS5);
        AtomicLong clockMs = new AtomicLong(1_800_000_000_000L);
        try (UnifiedMemoryIndex index = new UnifiedMemoryIndex(
                fake, new UnifiedMemoryWalPolicy(8 * 1024 * 1024L, 0L), () -> false, clockMs::get)) {
            JSONObject upsertBody = new JSONObject().put("items", new JSONArray()
                    .put(new JSONObject().put("id", "chat:mem_old").put("persona_id", "enya").put("scope", "private").put("source", "chat").put("content", "星辰秘钥：旧结构化乌龙茶"))
                    .put(new JSONObject().put("id", "chat:rol_keep").put("persona_id", "enya").put("scope", "private").put("source", "chat").put("content", "星辰秘钥：主线卷宗烟花约定"))
                    .put(new JSONObject().put("id", "call:keep").put("persona_id", "enya").put("scope", "private").put("source", "call").put("content", "星辰秘钥：通话晚安"))
                    .put(new JSONObject().put("id", "glob1").put("persona_id", "global").put("scope", "global").put("source", "chat").put("content", "星辰秘钥：全局约定"))
                    .put(new JSONObject().put("id", "grp1").put("persona_id", "").put("scope", "group:r1").put("source", "chat").put("content", "星辰秘钥：群聊活动"))
                    .put(new JSONObject().put("id", "kb1").put("persona_id", "ignored").put("scope", "rpg:camp_a").put("source", "chat").put("content", "星辰秘钥：剧本A星塔"))
                    .put(new JSONObject().put("id", "kb2").put("persona_id", "").put("scope", "rpg:camp_b").put("source", "rpg").put("content", "星辰秘钥：剧本B密道")));
            JSONObject upResp = index.handleLocalApi("api/memory/upsert", upsertBody.toString());
            assertEquals(200, upResp.getInt("status"));
            assertEquals(7, upResp.getJSONObject("body").getInt("upserted"));

            JSONObject dispResp = index.handleLocalApi("api/assistant/dispatch", new JSONObject()
                    .put("text", "[emo:soft]记得早点休息哦[act:log|作息|十一点前睡觉]")
                    .put("persona_id", "qiban_enya")
                    .put("character_name", "恩雅")
                    .toString());
            assertEquals(200, dispResp.getInt("status"));
            assertEquals("记得早点休息哦", dispResp.getJSONObject("body").getString("clean_text"));
            assertEquals(1, dispResp.getJSONObject("body").getInt("action_count"));

            // Verify strict scope isolation BEFORE replace_chat clears structured chat rows:
            // Group search sees ONLY group:r1 + global, ZERO private rows, ZERO rpg rows, ZERO life_logs.
            JSONObject grpSearch = index.handleLocalApi("api/memory/search", new JSONObject()
                    .put("query", "星辰秘钥").put("persona_id", "enya").put("scope", "group:r1").put("limit", 5).toString());
            List<String> grpIds = extractIds(grpSearch.getJSONObject("body").getJSONArray("items"));
            assertTrue(grpIds.contains("grp1"));
            assertTrue(grpIds.contains("glob1"));
            assertFalse(grpIds.contains("chat:mem_old"));
            assertFalse(grpIds.contains("chat:rol_keep"));
            assertFalse(grpIds.contains("rpg:camp_a:kb1"));
            assertEquals(0, grpSearch.getJSONObject("body").getJSONArray("life_logs").length());

            // replace_chat([]) atomically clears structured source='chat' rows while preserving chat:rol_*, call:*, rpg:*.
            JSONObject repResp = index.handleLocalApi(
                    "api/memory/replace_chat", new JSONObject().put("items", new JSONArray()).toString());
            assertEquals(200, repResp.getInt("status"));
            assertEquals(0, repResp.getJSONObject("body").getInt("replaced"));

            JSONObject privSearch = index.handleLocalApi("api/memory/search", new JSONObject()
                    .put("query", "星辰秘钥").put("persona_id", "qiban_enya").put("scope", "private").put("limit", 5).toString());
            assertEquals(200, privSearch.getInt("status"));
            List<String> privIds = extractIds(privSearch.getJSONObject("body").getJSONArray("items"));
            assertFalse(privIds.contains("chat:mem_old"));
            assertTrue(privIds.contains("chat:rol_keep"));
            assertTrue(privIds.contains("call:keep"));
            assertFalse(privIds.contains("grp1"));
            assertFalse(privIds.contains("rpg:camp_a:kb1"));
            assertEquals(1, privSearch.getJSONObject("body").getJSONArray("life_logs").length());

            // replace_chat([newItem]) re-inserts fresh structured memory cleanly.
            JSONObject repNew = index.handleLocalApi("api/memory/replace_chat", new JSONObject().put("items",
                    new JSONArray().put(new JSONObject()
                            .put("id", "chat:mem_new").put("persona_id", "enya").put("scope", "private")
                            .put("content", "星辰秘钥：新结构化樱桃派"))).toString());
            assertEquals(200, repNew.getInt("status"));
            assertEquals(1, repNew.getJSONObject("body").getInt("replaced"));
            JSONObject afterNew = index.handleLocalApi("api/memory/search", new JSONObject()
                    .put("query", "樱桃派").put("persona_id", "enya").put("scope", "private").put("limit", 3).toString());
            assertEquals(List.of("chat:mem_new"), extractIds(afterNew.getJSONObject("body").getJSONArray("items")));

            JSONObject rpgSearch = index.handleLocalApi("api/memory/search", new JSONObject()
                    .put("query", "星辰秘钥").put("persona_id", "enya").put("scope", "rpg:camp_a").put("limit", 5).toString());
            assertEquals(List.of("rpg:camp_a:kb1"), extractIds(rpgSearch.getJSONObject("body").getJSONArray("items")));

            assertEquals(400, index.handleLocalApi("api/memory/delete_scope",
                    new JSONObject().put("scope", "private").toString()).getInt("status"));
            JSONObject okScope = index.handleLocalApi("api/memory/delete_scope",
                    new JSONObject().put("scope", "rpg:camp_a").toString());
            assertEquals(200, okScope.getInt("status"));
            assertEquals(1, okScope.getJSONObject("body").getInt("deleted"));
            JSONObject rpgBAfter = index.handleLocalApi("api/memory/search", new JSONObject()
                    .put("query", "星辰秘钥").put("persona_id", "").put("scope", "rpg:camp_b").put("limit", 5).toString());
            assertEquals(List.of("rpg:camp_b:kb2"), extractIds(rpgBAfter.getJSONObject("body").getJSONArray("items")));

            JSONObject delResp = index.handleLocalApi("api/memory/delete", new JSONObject()
                    .put("ids", new JSONArray().put("chat:rol_keep")).toString());
            assertEquals(200, delResp.getInt("status"));
            assertEquals(1, delResp.getJSONObject("body").getInt("deleted"));

            index.enqueueSaveProactive("pro1", "enya", "恩雅", "晚风很舒服，记得加件外套。", 1_799_999_000L);
            JSONObject pro1 = index.handleLocalApi("api/assistant/proactive",
                    new JSONObject().put("persona_id", "enya").toString());
            assertEquals(200, pro1.getInt("status"));
            assertEquals(1, pro1.getJSONObject("body").getJSONArray("items").length());
            JSONObject pro2 = index.handleLocalApi("api/assistant/proactive",
                    new JSONObject().put("persona_id", "enya").toString());
            assertEquals(0, pro2.getJSONObject("body").getJSONArray("items").length());

            // Truthful dispatch counts when remind/event are parsed but skipped on Android
            JSONObject mixedDisp = index.handleLocalApi("api/assistant/dispatch", new JSONObject()
                    .put("text", "晚安[act:remind|喝水|22:00][act:log|运动|慢跑三公里]")
                    .put("persona_id", "enya").toString());
            assertEquals(200, mixedDisp.getInt("status"));
            assertEquals(1, mixedDisp.getJSONObject("body").getInt("action_count"));
            assertEquals(2, mixedDisp.getJSONObject("body").getInt("parsed_action_count"));
            assertEquals(1, mixedDisp.getJSONObject("body").getInt("skipped_count"));

            // replace_chat accepts >200 items cleanly (up to 2000)
            JSONArray bulk = new JSONArray();
            for (int i = 0; i < 260; i++) {
                bulk.put(new JSONObject().put("id", "chat:bulk_" + i).put("persona_id", "enya")
                        .put("scope", "private").put("content", "大容量测试" + i));
            }
            JSONObject bulkResp = index.handleLocalApi("api/memory/replace_chat",
                    new JSONObject().put("items", bulk).toString());
            assertEquals(200, bulkResp.getInt("status"));
            assertEquals(260, bulkResp.getJSONObject("body").getInt("replaced"));

            // SQLite write failures MUST return HTTP 500 { ok: false } instead of fake 200 OK
            fake.simulateWriteFailure.set(true);
            JSONObject failUp = index.handleLocalApi("api/memory/upsert", new JSONObject().put("id", "x1").put("content", "fail").toString());
            assertEquals(500, failUp.getInt("status"));
            assertFalse(failUp.getJSONObject("body").getBoolean("ok"));
            JSONObject failRep = index.handleLocalApi("api/memory/replace_chat", new JSONObject().put("items", new JSONArray()).toString());
            assertEquals(500, failRep.getInt("status"));
            assertFalse(failRep.getJSONObject("body").getBoolean("ok"));
            JSONObject failDel = index.handleLocalApi("api/memory/delete", new JSONObject().put("ids", new JSONArray().put("x1")).toString());
            assertEquals(500, failDel.getInt("status"));
            assertFalse(failDel.getJSONObject("body").getBoolean("ok"));
            JSONObject failScope = index.handleLocalApi("api/memory/delete_scope", new JSONObject().put("scope", "rpg:camp_a").toString());
            assertEquals(500, failScope.getInt("status"));
            assertFalse(failScope.getJSONObject("body").getBoolean("ok"));
            fake.simulateWriteFailure.set(false);
        }
    }

    @Test
    public void executorRunsOffMainLazyOpensHandlesBusyAndNeverResurrectsAfterClose() throws Exception {
        FakeUnifiedMemoryStoreOps fake = new FakeUnifiedMemoryStoreOps(UnifiedMemoryCore.SearchEngine.FTS4);
        AtomicLong clockMs = new AtomicLong(1_800_000_000_000L);
        String callerThread = Thread.currentThread().getName();
        UnifiedMemoryIndex index = new UnifiedMemoryIndex(
                fake,
                new UnifiedMemoryWalPolicy(4096L, 0L),
                () -> callerThread.equals(Thread.currentThread().getName()),
                clockMs::get
        );

        assertEquals("DB must remain unopened until first worker op", 0, fake.openCount.get());

        List<String> observedThreads = new CopyOnWriteArrayList<>();
        AtomicBoolean anyOnMain = new AtomicBoolean(false);
        index.setOffMainObserverForTesting((op, isMain, threadName) -> {
            observedThreads.add(op + "@" + threadName);
            if (isMain) {
                anyOnMain.set(true);
            }
        });

        fake.simulatedWalBytes.set(8192L);
        UnifiedMemoryCore.PreparedItem item = UnifiedMemoryCore.prepareItem(
                "m1", "enya", "private", "memory", "离主线程校验：海边烟花", 1.2, 1_800_000_000L, 1_800_000_000L);
        assertEquals(1, index.upsertBatch(List.of(item)));
        assertEquals(1, index.search("海边烟花", "enya", "private", 5, 1_800_000_000L).size());
        assertEquals(1, fake.openCount.get());
        assertTrue("Passive checkpoint must have been auto-scheduled", fake.passiveCount.get() >= 1);

        fake.simulateBusy.set(true);
        UnifiedMemoryWalPolicy.CheckpointResult busy = index.checkpointAsync(true).get(5, TimeUnit.SECONDS);
        assertTrue(busy.busy());
        assertFalse(busy.succeeded());
        assertFalse(busy.executedOnMainThread());

        fake.simulateBusy.set(false);
        UnifiedMemoryWalPolicy.CheckpointResult ok = index.checkpointAsync(true).get(5, TimeUnit.SECONDS);
        assertFalse(ok.busy());
        assertTrue(ok.succeeded());
        assertEquals(0L, fake.simulatedWalBytes.get());

        index.closeAsync().get(5, TimeUnit.SECONDS);
        assertTrue(index.isClosed());
        assertEquals(1, fake.closeCount.get());
        int opsAfterClose = fake.totalStoreOps.get();

        assertEquals(0, index.upsertBatch(List.of(item)));
        assertTrue(index.search("海边烟花", "enya", "private", 5, 1_800_000_000L).isEmpty());
        assertEquals(503, index.handleLocalApi("api/memory/search", "{\"query\":\"海边\"}").getInt("status"));
        index.scheduleTruncateCheckpoint();
        assertEquals(1, fake.openCount.get());
        assertEquals("No store operation may execute after close", opsAfterClose, fake.totalStoreOps.get());
        assertFalse("Zero operations may execute on main thread", anyOnMain.get());
        assertFalse(observedThreads.isEmpty());
        for (String entry : observedThreads) {
            assertTrue("Expected qiban-memory-sqlite thread, got: " + entry, entry.endsWith("@qiban-memory-sqlite"));
        }
    }

    @Test
    public void ensureBuiltBackfillsAfterEarlyReplaceChatRaceAndSkipsOnceSentinelSet() throws Exception {
        FakeUnifiedMemoryStoreOps fake = new FakeUnifiedMemoryStoreOps(UnifiedMemoryCore.SearchEngine.FTS5);
        long nowSec = 1_800_000_000L;
        AtomicLong clockMs = new AtomicLong(nowSec * 1000L);
        try (UnifiedMemoryIndex index = new UnifiedMemoryIndex(
                fake, new UnifiedMemoryWalPolicy(8 * 1024 * 1024L, 0L), () -> false, clockMs::get)) {
            // Early replace_chat races ahead of ensureBuilt and makes count() > 0 with source='chat'.
            UnifiedMemoryCore.PreparedItem earlyChat = UnifiedMemoryCore.prepareItem(
                    "chat:live_1", "enya", "private", "chat", "竞态测试：实时聊天记忆琥珀茶", 1.2, nowSec, nowSec);
            index.replaceChatStructured(List.of(earlyChat));
            assertEquals(1, fake.count());
            assertNull(fake.metaValue(UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE));

            AtomicInteger supplierCalls = new AtomicInteger(0);
            List<UnifiedMemoryCore.PreparedItem> archiveItems = List.of(
                    UnifiedMemoryCore.prepareItem("diary:d1", "enya", "private", "diary", "竞态测试：旧日记观测站", 1.0, nowSec, nowSec),
                    UnifiedMemoryCore.prepareItem("memory:enya:0", "enya", "private", "memory", "竞态测试：本体长期记忆白玉兰", 1.2, nowSec, nowSec),
                    UnifiedMemoryCore.prepareItem("rpg:camp1:kb_1", "", "rpg:camp1", "rpg", "竞态测试：剧本设定北境星门", 1.5, nowSec, nowSec)
            );
            index.enqueueEnsureBuilt(() -> {
                supplierCalls.incrementAndGet();
                return archiveItems;
            });

            // Flush serial executor via search calls and verify all 4 sources exist + sentinel set.
            List<UnifiedMemoryCore.MemoryRecord> privHits = index.search("竞态测试", "enya", "private", 10, nowSec);
            List<String> privIds = privHits.stream().map(UnifiedMemoryCore.MemoryRecord::id).toList();
            assertEquals(1, supplierCalls.get());
            assertTrue("Pre-existing chat record must not be lost", privIds.contains("chat:live_1"));
            assertTrue("Diary must be backfilled", privIds.contains("diary:d1"));
            assertTrue("Core memory must be backfilled", privIds.contains("memory:enya:0"));
            List<UnifiedMemoryCore.MemoryRecord> rpgHits = index.search("北境星门", "enya", "rpg:camp1", 5, nowSec);
            assertEquals(List.of("rpg:camp1:kb_1"), rpgHits.stream().map(UnifiedMemoryCore.MemoryRecord::id).toList());
            assertEquals("1", fake.metaValue(UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE));

            // Second ensureBuilt must skip completely without invoking supplier.
            index.enqueueEnsureBuilt(() -> {
                supplierCalls.incrementAndGet();
                return archiveItems;
            });
            index.search("竞态测试", "enya", "private", 5, nowSec);
            assertEquals("Second ensureBuilt must be skipped once sentinel is set", 1, supplierCalls.get());
        }

        // Legacy already-built DB (non-chat rows present, sentinel absent) marks sentinel and skips rebuild.
        FakeUnifiedMemoryStoreOps legacyFake = new FakeUnifiedMemoryStoreOps(UnifiedMemoryCore.SearchEngine.FTS5);
        try (UnifiedMemoryIndex legacyIdx = new UnifiedMemoryIndex(
                legacyFake, new UnifiedMemoryWalPolicy(8 * 1024 * 1024L, 0L), () -> false, clockMs::get)) {
            UnifiedMemoryCore.PreparedItem existingDiary = UnifiedMemoryCore.prepareItem(
                    "diary:legacy", "enya", "private", "diary", "老库既有日记", 1.0, nowSec, nowSec);
            legacyIdx.upsertBatch(List.of(existingDiary));
            assertNull(legacyFake.metaValue(UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE));

            AtomicInteger legacySupplierCalls = new AtomicInteger(0);
            legacyIdx.enqueueEnsureBuilt(() -> {
                legacySupplierCalls.incrementAndGet();
                return List.of();
            });
            legacyIdx.search("老库既有日记", "enya", "private", 5, nowSec);
            assertEquals(0, legacySupplierCalls.get());
            assertEquals("1", legacyFake.metaValue(UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE));
        }
    }

    private static List<String> extractIds(JSONArray arr) throws Exception {
        List<String> out = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            out.add(arr.getJSONObject(i).getString("id"));
        }
        return out;
    }
}
