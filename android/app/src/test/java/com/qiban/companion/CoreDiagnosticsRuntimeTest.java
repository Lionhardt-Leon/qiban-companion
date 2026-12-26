package com.qiban.companion;

import static org.junit.Assert.*;

import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONObject;
import org.junit.Test;

public class CoreDiagnosticsRuntimeTest {
    @Test
    public void thermalBudgetSnapshotCoversGuardDecisionTrimAndLocalInferenceThreads() throws Exception {
        long sixGiB = ThermalMemoryPolicy.SIX_GIB_BYTES;
        ThermalMemoryPolicy.BudgetDecision fairLowRam = ThermalMemoryPolicy.evaluateBudget(
                ThermalMemoryPolicy.ThermalLevel.FAIR,
                false,
                "performance",
                sixGiB
        );
        int expectedThreads = SpeechPlayer.localInferenceThreads();
        JSONObject snap = CoreDiagnosticsRuntimeSnapshot.buildThermalBudgetSnapshot(
                fairLowRam,
                false,
                "performance",
                ThermalMemoryPolicy.TRIM_MEMORY_RUNNING_CRITICAL,
                3,
                SpeechPlayer.LOCAL_POOL_LIMIT,
                expectedThreads
        );

        assertEquals("fair", snap.getString("thermalState"));
        assertEquals("fair", snap.getString("rawThermal"));
        assertEquals("serious", snap.getString("effectiveThermal"));
        assertEquals("adaptive", snap.getString("effectiveWebMode"));
        assertTrue(snap.getBoolean("isLowMemoryDevice"));
        assertEquals(20, snap.getInt("stage2dMaxFps"));
        assertEquals(2048, snap.getInt("maxTextureSize"));
        assertEquals(ThermalMemoryPolicy.TRIM_MEMORY_RUNNING_CRITICAL, snap.getInt("lastTrimLevel"));
        assertEquals(3, snap.getInt("trimReleaseCount"));
        assertEquals(expectedThreads, snap.getJSONObject("onnxBudget").getInt("threads"));
        assertEquals(SpeechPlayer.LOCAL_POOL_LIMIT, snap.getJSONObject("onnxBudget").getInt("poolLimit"));
        assertTrue(expectedThreads >= 2 && expectedThreads <= 3);

        long eightGiB = 8L * 1024L * 1024L * 1024L;
        ThermalMemoryPolicy.BudgetDecision critical8 = ThermalMemoryPolicy.evaluateBudget(
                ThermalMemoryPolicy.ThermalLevel.CRITICAL,
                true,
                "balanced",
                eightGiB
        );
        JSONObject critSnap = CoreDiagnosticsRuntimeSnapshot.buildThermalBudgetSnapshot(
                critical8,
                true,
                "balanced",
                ThermalMemoryPolicy.TRIM_MEMORY_COMPLETE,
                1,
                SpeechPlayer.LOCAL_POOL_LIMIT,
                SpeechPlayer.localInferenceThreads(8)
        );
        assertEquals("critical", critSnap.getString("rawThermal"));
        assertEquals("critical", critSnap.getString("effectiveThermal"));
        assertEquals("battery", critSnap.getString("effectiveWebMode"));
        assertFalse(critSnap.getBoolean("isLowMemoryDevice"));
        assertEquals(15, critSnap.getInt("stage2dMaxFps"));
        assertEquals(1024, critSnap.getInt("maxTextureSize"));
        assertEquals(3, critSnap.getJSONObject("onnxBudget").getInt("threads"));
    }

    @Test
    public void recoverySnapshotCoversLmkCrashDeferredAndExhausted() throws Exception {
        WebViewRecoveryPolicy home = new WebViewRecoveryPolicy();
        home.handleRenderProcessGone(false, false, 1_000L);
        home.handleRenderProcessGone(false, false, 2_000L);

        WebViewRecoveryPolicy chat = new WebViewRecoveryPolicy();
        chat.handleRenderProcessGone(true, true, 10_000L);
        chat.handleRenderProcessGone(true, true, 12_000L);
        chat.handleRenderProcessGone(true, false, 14_000L);
        chat.handleRenderProcessGone(true, true, 16_000L);

        WebViewRecoveryPolicy game = new WebViewRecoveryPolicy();

        Map<String, WebViewRecoveryPolicy> policies = new LinkedHashMap<>();
        policies.put("home", home);
        policies.put("chat", chat);
        policies.put("game", game);

        JSONObject summary = CoreDiagnosticsRuntimeSnapshot.buildRecoverySummary(policies);
        JSONObject homeJson = summary.getJSONObject("home");
        assertEquals(2, homeJson.getInt("totalTerminations"));
        assertEquals(2, homeJson.getInt("lmkTerminations"));
        assertEquals(0, homeJson.getInt("crashTerminations"));
        assertTrue(homeJson.getBoolean("needsReloadOnForeground"));
        assertFalse(homeJson.getBoolean("isExhausted"));

        JSONObject chatJson = summary.getJSONObject("chat");
        assertEquals(4, chatJson.getInt("totalTerminations"));
        assertEquals(1, chatJson.getInt("lmkTerminations"));
        assertEquals(3, chatJson.getInt("crashTerminations"));
        assertFalse(chatJson.getBoolean("needsReloadOnForeground"));
        assertTrue(chatJson.getBoolean("isExhausted"));

        JSONObject chatRow = new JSONObject().put("terminatedCount", 1);
        CoreDiagnosticsRuntimeSnapshot.applyRecoveryToSurfaceRow(chatRow, chat, true);
        assertEquals(4, chatRow.getInt("terminatedCount"));
        assertEquals(4, chatRow.getInt("totalTerminations"));
        assertEquals(1, chatRow.getInt("lmkTerminations"));
        assertEquals(3, chatRow.getInt("crashTerminations"));
        assertTrue(chatRow.getBoolean("isExhausted"));
    }

    @Test
    public void portraitMountFlagUsesStageLifecycleInsteadOfSelectedModelGuess() throws Exception {
        JSONObject unloadedLifecycle = CoreDiagnosticsRuntimeSnapshot.parseEvaluatedJsonObject(
                "{\"kind\":\"none\",\"mounted\":false,\"portraitMounted\":false,\"stage3dMounted\":false,\"unloadedForMemory\":true}"
        );
        assertNotNull(unloadedLifecycle);
        // Even when selectedModel starts with portrait:, torn-down iframe must report portrait.mounted == false.
        CoreDiagnosticsRuntimeSnapshot.MountFlags tornDown =
                CoreDiagnosticsRuntimeSnapshot.resolveMountFlags(true, true, unloadedLifecycle);
        assertFalse(tornDown.portraitMounted);
        assertFalse(tornDown.snowbreakMounted);
        assertTrue(tornDown.unloadedForMemory);
        assertTrue(tornDown.fromLifecycle);

        // Double-encoded stringified JSON returned by evaluateJavascript must also parse cleanly.
        JSONObject active3d = CoreDiagnosticsRuntimeSnapshot.parseEvaluatedJsonObject(
                "\"{\\\"kind\\\":\\\"3d\\\",\\\"mounted\\\":true,\\\"portraitMounted\\\":false,\\\"stage3dMounted\\\":true}\""
        );
        assertNotNull(active3d);
        CoreDiagnosticsRuntimeSnapshot.MountFlags flags3d =
                CoreDiagnosticsRuntimeSnapshot.resolveMountFlags(true, true, active3d);
        assertTrue(flags3d.snowbreakMounted);
        assertFalse(flags3d.portraitMounted);

        JSONObject active2d = CoreDiagnosticsRuntimeSnapshot.parseEvaluatedJsonObject(
                "{\"kind\":\"portrait\",\"mounted\":true,\"portraitMounted\":true,\"stage3dMounted\":false}"
        );
        CoreDiagnosticsRuntimeSnapshot.MountFlags flags2d =
                CoreDiagnosticsRuntimeSnapshot.resolveMountFlags(true, false, active2d);
        assertFalse(flags2d.snowbreakMounted);
        assertTrue(flags2d.portraitMounted);

        assertNull(CoreDiagnosticsRuntimeSnapshot.parseEvaluatedJsonObject("null"));
        assertNull(CoreDiagnosticsRuntimeSnapshot.parseEvaluatedJsonObject("undefined"));
        assertNull(CoreDiagnosticsRuntimeSnapshot.parseEvaluatedJsonObject(""));
    }

    @Test
    public void markdownPreservesZeroOneNumbersAndRendersSlice2And3BFields() throws Exception {
        assertEquals("0", CoreDiagnosticsMarkdown.formatScalar(0));
        assertEquals("1", CoreDiagnosticsMarkdown.formatScalar(1));
        assertEquals("false", CoreDiagnosticsMarkdown.formatScalar(false));
        assertEquals("true", CoreDiagnosticsMarkdown.formatScalar(true));
        assertEquals("—", CoreDiagnosticsMarkdown.formatScalar(Double.NaN));

        JSONObject snapshot = new JSONObject()
                .put("schema", CoreDiagnostics.SCHEMA)
                .put("generatedAt", "2026-12-24T14:00:00.000Z")
                .put("platform", "android")
                .put("appVersion", "0.49.0 (83)")
                .put("device", "TestDevice · Android 15")
                .put("memory", new JSONObject()
                        .put("availMemMB", 2048.0)
                        .put("totalMemMB", 6144.0)
                        .put("lowMemory", false)
                        .put("nativeHeapAllocatedMB", 84.5)
                        .put("jvmUsedMB", 36.2)
                        .put("jvmMaxMB", 512.0))
                .put("stage", new JSONObject()
                        .put("activeEngine", "snowbreak")
                        .put("snowbreak", new JSONObject()
                                .put("performance", new JSONObject()
                                        .put("fps", 0)
                                        .put("targetFPS", 30)
                                        .put("paused", true)
                                        .put("frames", 1)
                                        .put("frameDelta", 0)
                                        .put("drawCalls", 1)
                                        .put("triangles", 1200)
                                        .put("textures", 1)
                                        .put("pixelRatio", 1.5)
                                        .put("drawingBufferWidth", 1080)
                                        .put("drawingBufferHeight", 1920))
                                .put("textureBudget", new JSONObject().put("estimatedMiB", 1).put("budgetMiB", 256)))
                        .put("portrait2d", new JSONObject()
                                .put("fps", 0)
                                .put("paused", true)
                                .put("frames", 0)
                                .put("frameDelta", 0)
                                .put("drawCalls", 0)
                                .put("textures", 1)
                                .put("lastTriangles", 0)
                                .put("pixelRatio", 1)
                                .put("drawingBufferWidth", 400)
                                .put("drawingBufferHeight", 600)
                                .put("renderer", "webgl1")
                                .put("isContextLost", false))
                        .put("galStage", new JSONObject()
                                .put("active", false)
                                .put("chatVisible", true)
                                .put("fps", 0)
                                .put("paused", true)
                                .put("frames", 1)
                                .put("frameDelta", 0)
                                .put("drawCalls", 1)
                                .put("textures", 0)
                                .put("pixelRatio", 1.5)
                                .put("drawingBufferWidth", 420)
                                .put("drawingBufferHeight", 640)
                                .put("renderer", "webgl2")
                                .put("isContextLost", false)))
                .put("mainThread", CoreDiagnostics.mainThreadProbe())
                .put("storage", new JSONObject().put("archiveFile", "archive.json").put("archiveBytes", 102400))
                .put("ttsOnnx", new JSONObject().put("sharedBertResident", false))
                .put("webviews", new JSONObject()
                        .put("snowbreak", new JSONObject()
                                .put("mounted", true).put("visible", true).put("ready", true).put("paused", false)
                                .put("totalTerminations", 1).put("lmkTerminations", 1).put("crashTerminations", 0)
                                .put("needsReloadOnForeground", true).put("isExhausted", false)
                                .put("hasCachedArchive", true))
                        .put("portrait", new JSONObject()
                                .put("mounted", false).put("visible", false).put("ready", false).put("paused", true)
                                .put("totalTerminations", 0).put("lmkTerminations", 0).put("crashTerminations", 0)
                                .put("needsReloadOnForeground", false).put("isExhausted", false))
                        .put("homeArchiveCached", true)
                        .put("stageLifecycleSource", "QibanStageLifecycle"))
                .put("thermalBudget", CoreDiagnosticsRuntimeSnapshot.buildThermalBudgetSnapshot(
                        ThermalMemoryPolicy.evaluateBudget(
                                ThermalMemoryPolicy.ThermalLevel.FAIR,
                                false,
                                "performance",
                                ThermalMemoryPolicy.SIX_GIB_BYTES
                        ),
                        false,
                        "performance",
                        ThermalMemoryPolicy.TRIM_MEMORY_UI_HIDDEN,
                        2,
                        SpeechPlayer.LOCAL_POOL_LIMIT,
                        SpeechPlayer.localInferenceThreads()
                ))
                .put("hygiene", new JSONObject()
                        .put("status", "pass")
                        .put("groupTtsProtected", true)
                        .put("groupPoolProtected", true)
                        .put("plaintextLeakDetected", false));

        String md = CoreDiagnostics.renderMarkdown(snapshot);
        assertTrue(md.contains("drawCalls=1"));
        assertTrue(md.contains("fps=0"));
        assertTrue(md.contains("textures=1"));
        assertTrue(md.contains("pixelRatio=1.5"));
        assertTrue(md.contains("buffer=1080x1920"));
        assertTrue(md.contains("通讯 GAL 2D"));
        assertTrue(md.contains("`homeArchiveCached`=true"));
        assertTrue(md.contains("`portrait.mounted`=false"));
        assertTrue(md.contains("raw=`fair`"));
        assertTrue(md.contains("effective=`serious`"));
        assertTrue(md.contains("低内存设备(<=6GiB)=`true`"));
        assertTrue(md.contains("lastTrimLevel=`20`"));
        assertTrue(md.contains("trimReleaseCount=`2`"));
        assertTrue(md.contains("ONNX线程=`" + SpeechPlayer.localInferenceThreads() + "`"));
        assertFalse(md.contains("drawCalls=true"));
        assertFalse(md.contains("fps=false"));
    }

    @Test
    public void coreDiagnosticsRendersUnifiedMemoryIndexEngineSizesAndLastCheckpoint() throws Exception {
        UnifiedMemoryWalPolicy.CheckpointResult ckpt = UnifiedMemoryWalPolicy.CheckpointResult.fromPragmaRow(
                UnifiedMemoryWalPolicy.Mode.TRUNCATE, false, 0, 12, 12);
        JSONObject memDiag = UnifiedMemoryWalPolicy.buildDiagnosticsJson(
                new UnifiedMemoryCore.StorageMetrics(
                        true, UnifiedMemoryCore.SearchEngine.FTS5, 320 * 1024L, 0L, 32 * 1024L, 42),
                ckpt
        );
        JSONObject[] sh = CoreDiagnostics.collectStorageAndHygiene(null, null, memDiag);
        JSONObject idx = sh[0].getJSONObject("unifiedMemoryIndex");
        assertTrue(idx.getBoolean("supported"));
        assertEquals("fts5", idx.getString("engine"));
        assertEquals(42, idx.getInt("entryCount"));
        assertEquals(32 * 1024L, idx.getLong("shmBytes"));

        String md = CoreDiagnostics.renderMarkdown(new JSONObject()
                .put("schema", CoreDiagnostics.SCHEMA)
                .put("platform", "android")
                .put("storage", sh[0])
                .put("hygiene", sh[1]));
        assertTrue(md.contains("UnifiedMemoryIndex: engine=`fts5`"));
        assertTrue(md.contains("主库 DB=320.0 KB"));
        assertTrue(md.contains("WAL=0.0 KB"));
        assertTrue(md.contains("SHM=32.0 KB"));
        assertTrue(md.contains("条目数=42"));
        assertTrue(md.contains("最近Checkpoint=TRUNCATE(busy=false, log=12, moved=12)"));
    }

    @Test
    public void coreDiagnosticsTtsOnnxExposesAllFiveStreamingMetricsAndRendersMarkdown() throws Exception {
        CoreDiagnostics.STREAMING_TTS_TELEMETRY.reset();
        try {
            CoreDiagnostics.STREAMING_TTS_TELEMETRY.recordPlaybackStarted(
                    412.6, 11, StreamingTtsContract.PipelineMode.STREAMING
            );
            CoreDiagnostics.STREAMING_TTS_TELEMETRY.recordTurnFinished(
                    3, StreamingTtsContract.PipelineMode.STREAMING
            );
            CoreDiagnostics.STREAMING_TTS_TELEMETRY.recordBargeIn(14.3);

            JSONObject ttsOnnx = new JSONObject()
                    .put("sharedBertResident", true)
                    .put("localVoicePool", new JSONObject().put("resident", 1).put("limit", 3))
                    .put("breadcrumb", new JSONObject().put("voice", "hq:enya").put("stage", "finished").put("state", "complete"));
            CoreDiagnostics.STREAMING_TTS_TELEMETRY.putInto(ttsOnnx);

            assertEquals(412.6, ttsOnnx.getDouble("lastTtfaMs"), 0.01);
            assertEquals(11, ttsOnnx.getInt("lastFirstChunkChars"));
            assertEquals(3, ttsOnnx.getInt("lastChunkCount"));
            assertEquals(14.3, ttsOnnx.getDouble("lastBargeInCancelMs"), 0.01);
            assertEquals("streaming", ttsOnnx.getString("lastPipelineMode"));

            String md = CoreDiagnostics.renderMarkdown(new JSONObject()
                    .put("schema", CoreDiagnostics.SCHEMA)
                    .put("platform", "android")
                    .put("ttsOnnx", ttsOnnx));
            assertTrue(md.contains("mode=`streaming`"));
            assertTrue(md.contains("lastTtfaMs=412.6"));
            assertTrue(md.contains("firstChunkChars=11"));
            assertTrue(md.contains("chunks=3"));
            assertTrue(md.contains("bargeInCancelMs=14.3"));
        } finally {
            CoreDiagnostics.STREAMING_TTS_TELEMETRY.reset();
        }
    }
}
