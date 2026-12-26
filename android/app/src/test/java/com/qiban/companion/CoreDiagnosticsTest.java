package com.qiban.companion;

import static org.junit.Assert.*;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class CoreDiagnosticsTest {
    @Rule public TemporaryFolder folder = new TemporaryFolder();

    @Test public void vaultTokenizesGroupTtsAndGroupPoolZeroPlaintext() throws Exception {
        Map<String, String> vaultMem = new HashMap<>();
        String ttsSecret = "sk-android-group-tts-secret-777";
        String poolSecret1 = "sk-android-group-pool-pure-111";
        String poolSecret2 = "sk-android-group-pool-custom-222";

        String ttsRaw = new JSONObject()
                .put("enabled", true)
                .put("extraTtsEndpointsText",
                        "# comment line\nhttps://tts.example.invalid/v1/audio/speech | " + ttsSecret + " | tts-1 | alloy")
                .toString();
        String ttsSafe = SecretVault.setting("fritia_qiban_group_tts_v1", ttsRaw, vaultMem::put);
        assertFalse(ttsSafe.contains(ttsSecret));
        assertTrue(ttsSafe.contains("qiban-vault:"));
        assertTrue(SecretVault.hasPlaintextSecret("fritia_qiban_group_tts_v1", ttsRaw));
        assertFalse(SecretVault.hasPlaintextSecret("fritia_qiban_group_tts_v1", ttsSafe));
        assertEquals(ttsSafe, SecretVault.setting("fritia_qiban_group_tts_v1", ttsSafe, vaultMem::put));

        String poolRaw = new JSONObject()
                .put("coordinationMode", "parallel")
                .put("extraKeysText", poolSecret1 + "\n" + poolSecret2 + " | https://pool.example.invalid/v1 | gpt-4o")
                .toString();
        String poolSafe = SecretVault.setting("fritia_qiban_group_pool_v1", poolRaw, "https://default.example.invalid/v1", vaultMem::put);
        assertFalse(poolSafe.contains(poolSecret1));
        assertFalse(poolSafe.contains(poolSecret2));
        assertTrue(poolSafe.contains("qiban-vault:"));
        assertTrue(SecretVault.hasPlaintextSecret("fritia_qiban_group_pool_v1", poolRaw));
        assertFalse(SecretVault.hasPlaintextSecret("fritia_qiban_group_pool_v1", poolSafe));
        assertEquals(poolSafe, SecretVault.setting("fritia_qiban_group_pool_v1", poolSafe, "https://default.example.invalid/v1", vaultMem::put));
        assertEquals(3, vaultMem.size());
        assertTrue(SecretVault.isExcludedFromBackup("fritia_qiban_group_tts_v1"));
        assertTrue(SecretVault.isExcludedFromBackup("fritia_qiban_group_pool_v1"));

        // Invalid TTS line with plaintext secret and no valid URL must fail closed.
        String badTts = new JSONObject().put("extraTtsEndpointsText", "sk-orphan-secret-no-url").toString();
        assertThrows(Exception.class, () -> SecretVault.setting("fritia_qiban_group_tts_v1", badTts, vaultMem::put));
    }

    @Test public void archiveProfileExposesUserDescriptionAndOmitsNativeArchive() throws Exception {
        File root = folder.newFolder();
        ArchiveStore store = new ArchiveStore(root);
        JSONObject snap = store.snapshot();
        snap.getJSONObject("settings").getJSONObject("personas").put("userDescription", "热爱深夜敲代码的测试玩家");
        store.save(snap);

        JSONObject profile = store.profile();
        assertEquals("热爱深夜敲代码的测试玩家", profile.getString("userDescription"));
        assertFalse("bootstrap profile must not serialize 100MiB nativeArchive", profile.has("nativeArchive"));
    }

    @Test public void coreDiagnosticsStorageHygieneAndRedactedMarkdown() throws Exception {
        File root = folder.newFolder();
        ArchiveStore store = new ArchiveStore(root);
        PackLibrary packs = new PackLibrary(new File(root, "libraries"));
        Map<String, String> vaultMem = new HashMap<>();

        // Persist tokenized group_tts + legacy dead weight + regular store.
        String ttsTokenized = SecretVault.setting(
                "fritia_qiban_group_tts_v1",
                new JSONObject().put("extraTtsEndpointsText", "https://tts.example.invalid/v1/speech | sk-tok-123456 | m | v").toString(),
                vaultMem::put);
        packs.persist("fritia_qiban_group_tts_v1", ttsTokenized);
        packs.persist("fritia_next_chat_store", "{\"version\":1,\"conversations\":[]}");
        packs.persist("fritia_long_term_memory", "M".repeat(600));
        packs.persist("fritia_qiban_contact_repair_backup_v1", "R".repeat(400));

        JSONObject[] sh = CoreDiagnostics.collectStorageAndHygiene(store.activeFile(), packs.stateDir());
        JSONObject storage = sh[0];
        JSONObject hygiene = sh[1];
        assertTrue(storage.getBoolean("archiveExists"));
        assertTrue(storage.getLong("archiveBytes") > 0);
        assertTrue(storage.getLong("chatStateTotalBytes") > 0);
        assertEquals(4, storage.getInt("chatStateKeyCount"));
        assertTrue(storage.getJSONArray("topChatStateKeys").length() >= 4);
        assertEquals(1000L, storage.getJSONObject("legacyDeadWeight").getLong("totalBytes"));

        assertEquals("pass", hygiene.getString("status"));
        assertTrue(hygiene.getBoolean("groupTtsProtected"));
        assertTrue(hygiene.getBoolean("groupPoolProtected"));
        assertFalse(hygiene.getBoolean("plaintextLeakDetected"));

        // Inject a pre-migration plaintext group_pool record on disk -> hygiene must detect and fail!
        packs.persist("fritia_qiban_group_pool_v1", new JSONObject().put("extraKeysText", "sk-disk-leak-999999").toString());
        JSONObject[] leakedSh = CoreDiagnostics.collectStorageAndHygiene(store.activeFile(), packs.stateDir());
        assertEquals("fail", leakedSh[1].getString("status"));
        assertTrue(leakedSh[1].getBoolean("plaintextLeakDetected"));
        assertEquals("fritia_qiban_group_pool_v1", leakedSh[1].getJSONArray("plaintextLeakKeys").getString(0));

        // Build full snapshot with injected secrets and verify zero leakage in Markdown & JSON.
        String fakeSecret = "sk-live-secret-should-never-appear";
        String fakeVault = "qiban-vault:" + "c".repeat(64);
        JSONObject raw = new JSONObject()
                .put("schema", CoreDiagnostics.SCHEMA)
                .put("generatedAt", CoreDiagnostics.isoNow())
                .put("platform", "android")
                .put("appVersion", "1.0-test")
                .put("device", "TestPhone " + fakeSecret + " " + fakeVault)
                .put("memory", new JSONObject().put("availMemMB", 2048.0).put("totalMemMB", 8192.0).put("lowMemory", false)
                        .put("nativeHeapAllocatedMB", 96.5).put("jvmUsedMB", 42.0).put("jvmMaxMB", 512.0))
                .put("stage", new JSONObject()
                        .put("activeEngine", "snowbreak")
                        .put("snowbreak", new JSONObject()
                                .put("performance", new JSONObject().put("fps", 60).put("targetFPS", 60).put("frames", 360).put("drawCalls", 18).put("triangles", 42000))
                                .put("textureBudget", new JSONObject().put("estimatedMiB", 48.2).put("budgetMiB", 128)))
                        .put("portrait2d", new JSONObject().put("fps", 30).put("frames", 120).put("lastTriangles", 980).put("renderer", "webgl1").put("isContextLost", false))
                        .put("rafSleepCheck", new JSONObject().put("surface", "snowbreak").put("verified", true).put("paused", true).put("windowMs", 500).put("frameDelta", 0).put("asleep", true)))
                .put("mainThread", CoreDiagnostics.mainThreadProbe())
                .put("storage", storage)
                .put("ttsOnnx", new JSONObject()
                        .put("sharedBertResident", true)
                        .put("localVoicePool", new JSONObject().put("resident", 1).put("limit", 3))
                        .put("breadcrumb", new JSONObject().put("voice", "hq:enya").put("stage", "complete").put("state", "ok"))
                        .put("recentSyntheses", new JSONArray().put(new JSONObject()
                                .put("ts", "2026-12-24T00:00:00Z").put("engine", "hq").put("voiceID", "hq:enya")
                                .put("backend", "NNAPI").put("fallback", false).put("elapsedMs", 240.0).put("audioSec", 2.4).put("rtf", 0.1))))
                .put("webviews", new JSONObject()
                        .put("snowbreak", new JSONObject().put("mounted", true).put("visible", true).put("ready", true).put("paused", false).put("terminatedCount", 0))
                        .put("portrait", new JSONObject().put("mounted", false).put("visible", false).put("ready", false).put("paused", true).put("terminatedCount", 0))
                        .put("chat", new JSONObject().put("mounted", true).put("visible", false).put("ready", true).put("paused", true).put("terminatedCount", 0))
                        .put("game", new JSONObject().put("mounted", false).put("visible", false).put("ready", false).put("paused", true).put("terminatedCount", 0)))
                .put("thermalBudget", new JSONObject().put("thermalState", "nominal").put("lowPowerMode", false).put("renderMode", "balanced").put("maxTextureSize", 2048))
                .put("hygiene", hygiene)
                .put("extraKeysText", "sk-raw-field-must-scrub")
                .put("extraTtsEndpointsText", "https://tts.example.invalid | sk-raw-tts-must-scrub");

        JSONObject safe = (JSONObject) CoreDiagnostics.redactJson(raw, 0);
        String safeJson = safe.toString();
        assertFalse(safeJson.contains(fakeSecret));
        assertFalse(safeJson.contains(fakeVault));
        assertFalse(safeJson.contains("qiban-vault:"));
        assertFalse(safeJson.contains("sk-raw-field-must-scrub"));
        assertFalse(safeJson.contains("sk-raw-tts-must-scrub"));

        String md = CoreDiagnostics.renderMarkdown(raw);
        assertTrue(md.contains("qiban-core-diag/1"));
        assertTrue(md.contains("## 1. 内存占用（memory）"));
        assertTrue(md.contains("## 2. 舞台与渲染（stage）"));
        assertTrue(md.contains("## 3. 主线程与关键路径耗时（mainThread）"));
        assertTrue(md.contains("## 4. 存储体量与死重审计（storage）"));
        assertTrue(md.contains("## 5. 离线语音与 ONNX 池（ttsOnnx）"));
        assertTrue(md.contains("## 6. WebView 状态（webviews）"));
        assertTrue(md.contains("## 7. 热态与预算调度（thermalBudget）"));
        assertTrue(md.contains("## 8. 安全卫生与 Vault 校验（hygiene）"));
        assertTrue(md.contains("asleep=true"));
        assertFalse(md.contains(fakeSecret));
        assertFalse(md.contains(fakeVault));
        assertFalse(md.contains("qiban-vault:"));
    }

    @Test public void packLibraryStorageMigratesLegacyPlaintextGroupKeysOnDisk() throws Exception {
        File root = folder.newFolder();
        ArchiveStore store = new ArchiveStore(root);
        PackLibrary packs = new PackLibrary(new File(root, "libraries"));
        Map<String, String> vaultMem = new HashMap<>();

        String legacyTtsSecret = "sk-android-legacy-disk-tts-8181";
        String legacyPoolSecret = "sk-android-legacy-disk-pool-9292";
        String settingsJson = new JSONObject()
                .put("defaultChatProviderId", "custom")
                .put("chatProviders", new JSONArray().put(new JSONObject()
                        .put("id", "custom")
                        .put("baseUrl", "https://provider.example.invalid/v1")
                        .put("apiKey", "qiban-vault:" + "e".repeat(64))))
                .toString();
        packs.persist("fritia_settings", settingsJson);
        packs.persist("fritia_qiban_group_tts_v1", new JSONObject()
                .put("enabled", true)
                .put("extraTtsEndpointsText", "https://tts.example.invalid/v1/speech | " + legacyTtsSecret + " | tts-1 | alloy")
                .toString());
        packs.persist("fritia_qiban_group_pool_v1", new JSONObject()
                .put("coordinationMode", "parallel")
                .put("extraKeysText", legacyPoolSecret)
                .toString());

        // Pre-migration disk hygiene scan must detect both legacy plaintext keys.
        JSONObject[] beforeSh = CoreDiagnostics.collectStorageAndHygiene(store.activeFile(), packs.stateDir());
        assertEquals("fail", beforeSh[1].getString("status"));
        assertTrue(beforeSh[1].getBoolean("plaintextLeakDetected"));
        assertEquals(2, beforeSh[1].getJSONArray("plaintextLeakKeys").length());

        // Startup PackLibrary.storage() scans, tokenizes, and atomically rewrites both files on disk.
        JSONObject migrated = packs.storage((k, v) -> "fritia_qiban_group_pool_v1".equals(k)
                ? SecretVault.setting(k, v, packs.readDefaultBase(), vaultMem::put)
                : SecretVault.setting(k, v, vaultMem::put));
        assertEquals(2, vaultMem.size());
        assertFalse(migrated.getString("fritia_qiban_group_tts_v1").contains(legacyTtsSecret));
        assertTrue(migrated.getString("fritia_qiban_group_tts_v1").contains("qiban-vault:"));
        assertFalse(migrated.getString("fritia_qiban_group_pool_v1").contains(legacyPoolSecret));
        assertTrue(migrated.getString("fritia_qiban_group_pool_v1").contains("qiban-vault:"));

        // Verify disk files contain zero plaintext and pure pool key bound to defaultChatProviderId baseUrl.
        String ttsDisk = new String(Files.readAllBytes(PackLibrary.recordFile(packs.stateDir(), "fritia_qiban_group_tts_v1").toPath()), StandardCharsets.UTF_8);
        String poolDisk = new String(Files.readAllBytes(PackLibrary.recordFile(packs.stateDir(), "fritia_qiban_group_pool_v1").toPath()), StandardCharsets.UTF_8);
        assertFalse(ttsDisk.contains(legacyTtsSecret));
        assertTrue(ttsDisk.contains("qiban-vault:"));
        assertFalse(poolDisk.contains(legacyPoolSecret));
        assertTrue(poolDisk.contains("qiban-vault:"));
        boolean boundToCustomBase = false;
        for (String payload : vaultMem.values()) {
            JSONObject rec = new JSONObject(payload);
            if ("https://provider.example.invalid/v1".equals(rec.optString("base"))
                    && legacyPoolSecret.equals(rec.optString("value"))) {
                boundToCustomBase = true;
            }
        }
        assertTrue(boundToCustomBase);

        JSONObject[] afterSh = CoreDiagnostics.collectStorageAndHygiene(store.activeFile(), packs.stateDir());
        assertEquals("pass", afterSh[1].getString("status"));
        assertFalse(afterSh[1].getBoolean("plaintextLeakDetected"));
    }

    @Test public void frameMetricsDurationAccountingTracksHitchesAndMaxWithoutLooper() throws Exception {
        CoreDiagnostics.resetFrameStatsForTest();
        CoreDiagnostics.recordFrameDurationNs(-10L);
        CoreDiagnostics.recordFrameDurationNs(0L);
        CoreDiagnostics.recordFrameDurationNs(16_600_000L);   // 16.6ms normal frame
        CoreDiagnostics.recordFrameDurationNs(75_500_000L);   // 75.5ms >50ms hitch
        CoreDiagnostics.recordFrameDurationNs(260_400_000L);  // 260.4ms >200ms hitch

        JSONObject mt = CoreDiagnostics.mainThreadProbe();
        assertEquals("frameMetrics", mt.getString("monitorMode"));
        assertEquals(2, mt.getInt("hitchOver50Ms"));
        assertEquals(1, mt.getInt("hitchOver200Ms"));
        assertEquals(260.4, mt.getDouble("maxHitchMs"), 0.05);
    }

    @Test public void archiveStoreTimingSinkRecordsLoadAndCommitAndHandlesNullSafely() throws Exception {
        File root = folder.newFolder();
        // Touch CoreDiagnostics first to verify static fallback wiring is active.
        JSONObject baseline = CoreDiagnostics.mainThreadProbe();
        assertNotNull(ArchiveStore.timingSink);
        int commitCountBeforeNull = baseline.getInt("archiveCommitCount");

        try {
            // 1. Null sink must be a safe no-op for create, save, and reload.
            ArchiveStore.timingSink = null;
            ArchiveStore created = new ArchiveStore(root);
            created.save(created.snapshot());
            ArchiveStore reloadedWithNull = new ArchiveStore(root);
            reloadedWithNull.save(reloadedWithNull.snapshot());
            assertEquals(commitCountBeforeNull, CoreDiagnostics.mainThreadProbe().getInt("archiveCommitCount"));

            // 2. Custom TimingSink receives both archiveLoadMs and archiveCommitMs keys.
            Map<String, Double> captured = new HashMap<>();
            ArchiveStore.timingSink = captured::put;
            ArchiveStore reloadedWithSpy = new ArchiveStore(root);
            reloadedWithSpy.save(reloadedWithSpy.snapshot());
            assertTrue(captured.containsKey("archiveLoadMs"));
            assertTrue(captured.containsKey("archiveCommitMs"));
            assertTrue(captured.get("archiveLoadMs") >= 0.0);
            assertTrue(captured.get("archiveCommitMs") >= 0.0);

            // 3. CoreDiagnostics::recordTiming records archiveLoadMs and archiveCommitMs into mainThreadProbe().
            int commitCountBeforeBind = CoreDiagnostics.mainThreadProbe().getInt("archiveCommitCount");
            ArchiveStore.timingSink = CoreDiagnostics::recordTiming;
            ArchiveStore reloaded = new ArchiveStore(root);
            reloaded.save(reloaded.snapshot());

            JSONObject mt = CoreDiagnostics.mainThreadProbe();
            assertFalse(mt.isNull("archiveLoadMs"));
            assertFalse(mt.isNull("archiveCommitMs"));
            assertTrue(mt.getDouble("archiveLoadMs") >= 0.0);
            assertTrue(mt.getDouble("archiveCommitMs") >= 0.0);
            assertEquals(commitCountBeforeBind + 1, mt.getInt("archiveCommitCount"));
        } finally {
            ArchiveStore.timingSink = CoreDiagnostics::recordTiming;
        }
    }

    @Test public void chatMessageStoreDiagnosticsFieldsAndMarkdownParity() throws Exception {
        File root = folder.newFolder();
        ArchiveStore store = new ArchiveStore(root);
        PackLibrary packs = new PackLibrary(new File(root, "libraries"));

        UnifiedMemoryWalPolicy.CheckpointResult ckpt = UnifiedMemoryWalPolicy.CheckpointResult.fromPragmaRow(
                UnifiedMemoryWalPolicy.Mode.TRUNCATE, false, 0, 14, 14);
        JSONObject chatMetrics = new ChatMessageStoreModels.StoreMetrics(
                true, 1, 256 * 1024L, 16 * 1024L, 32 * 1024L,
                4, 128, 3, true, "2026-12-25T15:00:00.000Z", "a".repeat(64), true
        ).toJson(ckpt);

        JSONObject[] sh = CoreDiagnostics.collectStorageAndHygiene(store.activeFile(), packs.stateDir(), null, chatMetrics);
        JSONObject cms = sh[0].getJSONObject("chatMessageStore");
        assertTrue(cms.getBoolean("exists"));
        assertTrue(cms.getBoolean("migrated"));
        assertEquals(4, cms.getInt("conversationCount"));
        assertEquals(128, cms.getInt("messageCount"));
        assertEquals(3, cms.getInt("characterCount"));
        assertEquals(256 * 1024L, cms.getLong("dbBytes"));
        assertEquals(16 * 1024L, cms.getLong("walBytes"));
        assertEquals(32 * 1024L, cms.getLong("shmBytes"));
        assertEquals(304 * 1024L, cms.getLong("totalBytes"));
        assertEquals(0.06, cms.getDouble("walToDbRatio"), 0.001);
        assertEquals("TRUNCATE", cms.getJSONObject("lastCheckpoint").getString("mode"));

        String md = CoreDiagnostics.renderMarkdown(new JSONObject().put("storage", sh[0]));
        assertTrue(md.contains("ChatMessageStore: exists=true · migrated=true"));
        assertTrue(md.contains("会话=4 · 消息=128"));
        assertTrue(md.contains("最近Checkpoint=TRUNCATE(busy=false, log=14, moved=14)"));
    }

    @Test public void chatStoreDbPathFollowsPackLibraryActiveGenerationSiblingToChatState() throws Exception {
        File root = folder.newFolder();
        File libraries = new File(root, "libraries");
        PackLibrary packs = new PackLibrary(libraries);
        assertEquals(new File(libraries, "chat-store.sqlite3"), AndroidChatStoreHostBridge.resolveDbFile(packs));

        File gen = new File(root, "storage-11111111-1111-1111-1111-111111111111");
        new File(gen, "chat-state").mkdirs();
        packs.useState(gen);
        assertEquals(new File(gen, "chat-store.sqlite3"), AndroidChatStoreHostBridge.resolveDbFile(packs));
    }
}
