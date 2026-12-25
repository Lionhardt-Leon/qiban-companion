package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class StageLifecycleAndRecoveryTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void lmkBackgroundKillDefersReloadWithoutConsumingForegroundBudget() {
        WebViewRecoveryPolicy policy = new WebViewRecoveryPolicy();

        // Repeated background LMK kills (didCrash == false) must defer and never burn foreground attempts.
        for (int i = 0; i < 5; i++) {
            WebViewRecoveryPolicy.Action a = policy.handleRenderProcessGone(false, false, 1_000L + i * 2_000L);
            assertEquals(WebViewRecoveryPolicy.ActionKind.DEFER_UNTIL_FOREGROUND, a.kind);
            assertFalse(a.didCrash);
            assertTrue(policy.needsReloadOnForeground());
            assertEquals(0, policy.recentAttemptCount());
            assertFalse(policy.isExhausted());
        }
        assertEquals(5, policy.totalTerminations());
        assertEquals(5, policy.lmkTerminations());
        assertEquals(0, policy.crashTerminations());

        // Returning to foreground triggers an immediate reload (delayMs == 0) using attempt 1/3.
        WebViewRecoveryPolicy.Action resume = policy.handleBecameForeground(12_000L);
        assertEquals(WebViewRecoveryPolicy.ActionKind.RELOAD_AFTER, resume.kind);
        assertEquals(0L, resume.delayMs);
        assertEquals(1, resume.attempt);
        assertEquals(3, resume.maxAttempts);
        assertFalse(policy.needsReloadOnForeground());

        // Second foreground resume with no pending flag is a safe no-op.
        assertEquals(WebViewRecoveryPolicy.ActionKind.NONE, policy.handleBecameForeground(12_100L).kind);
    }

    @Test
    public void foregroundBackoffCapAndStableResetHandleBothLmkAndCrash() {
        WebViewRecoveryPolicy policy = new WebViewRecoveryPolicy();

        // 1st foreground LMK (didCrash == false): 400ms backoff
        WebViewRecoveryPolicy.Action a1 = policy.handleRenderProcessGone(true, false, 10_000L);
        assertEquals(WebViewRecoveryPolicy.ActionKind.RELOAD_AFTER, a1.kind);
        assertEquals(400L, a1.delayMs);
        assertEquals(1, a1.attempt);

        // 2nd foreground crash (didCrash == true) within 60s: 1500ms backoff
        WebViewRecoveryPolicy.Action a2 = policy.handleRenderProcessGone(true, true, 15_000L);
        assertEquals(WebViewRecoveryPolicy.ActionKind.RELOAD_AFTER, a2.kind);
        assertEquals(1_500L, a2.delayMs);
        assertEquals(2, a2.attempt);

        // 3rd foreground LMK within 60s: 4000ms backoff
        WebViewRecoveryPolicy.Action a3 = policy.handleRenderProcessGone(true, false, 20_000L);
        assertEquals(WebViewRecoveryPolicy.ActionKind.RELOAD_AFTER, a3.kind);
        assertEquals(4_000L, a3.delayMs);
        assertEquals(3, a3.attempt);
        assertFalse(policy.isExhausted());

        // 4th kill within 60s exhausts retry budget -> Safe Mode
        WebViewRecoveryPolicy.Action a4 = policy.handleRenderProcessGone(true, false, 25_000L);
        assertEquals(WebViewRecoveryPolicy.ActionKind.EXHAUSTED, a4.kind);
        assertTrue(policy.isExhausted());
        assertEquals(3, policy.lmkTerminations());
        assertEquals(1, policy.crashTerminations());

        // After manual recovery succeeds (markReady) and runs stably >= 20s, attempt counter resets to 1.
        policy.reset();
        policy.handleRenderProcessGone(true, true, 100_000L);
        policy.handleRenderProcessGone(true, false, 102_000L);
        assertEquals(2, policy.recentAttemptCount());

        policy.markReady(103_000L);
        WebViewRecoveryPolicy.Action afterStable = policy.handleRenderProcessGone(true, false, 125_000L);
        assertEquals(WebViewRecoveryPolicy.ActionKind.RELOAD_AFTER, afterStable.kind);
        assertEquals(400L, afterStable.delayMs);
        assertEquals(1, afterStable.attempt);

        // Hiding while a scheduled backoff is pending marks needsReloadOnForeground.
        policy.markHidden(true);
        assertTrue(policy.needsReloadOnForeground());
    }

    @Test
    public void trimMemoryRespectsVoiceAndSpeechBusyAndNonMonotonicLevels() {
        // RUNNING_MODERATE (5) is a no-op.
        ThermalMemoryPolicy.TrimDecision mod =
                ThermalMemoryPolicy.evaluateTrimMemory(ThermalMemoryPolicy.TRIM_MEMORY_RUNNING_MODERATE, false, false);
        assertTrue(mod.isNoOp());
        assertFalse(mod.releaseSpeechMemory);

        // UI_HIDDEN (20) must NOT be misclassified as CRITICAL despite 20 > RUNNING_CRITICAL (15).
        ThermalMemoryPolicy.TrimDecision uiHiddenIdle =
                ThermalMemoryPolicy.evaluateTrimMemory(ThermalMemoryPolicy.TRIM_MEMORY_UI_HIDDEN, false, false);
        assertEquals(ThermalMemoryPolicy.TrimTier.LOW_OR_HIDDEN, uiHiddenIdle.tier);
        assertTrue(uiHiddenIdle.releaseSpeechMemory);
        assertTrue(uiHiddenIdle.clearArchiveCache);
        assertTrue(uiHiddenIdle.clearInactiveStageCache);
        assertFalse(uiHiddenIdle.teardownInactiveStages);
        assertFalse(uiHiddenIdle.lightweightReleaseActiveStage);

        // RUNNING_LOW (10) during active voice call or speech playback/synthesis must protect speech memory.
        ThermalMemoryPolicy.TrimDecision lowDuringCall =
                ThermalMemoryPolicy.evaluateTrimMemory(ThermalMemoryPolicy.TRIM_MEMORY_RUNNING_LOW, true, false);
        assertEquals(ThermalMemoryPolicy.TrimTier.LOW_OR_HIDDEN, lowDuringCall.tier);
        assertFalse(lowDuringCall.releaseSpeechMemory);
        assertTrue(lowDuringCall.clearArchiveCache);

        ThermalMemoryPolicy.TrimDecision lowDuringSynth =
                ThermalMemoryPolicy.evaluateTrimMemory(ThermalMemoryPolicy.TRIM_MEMORY_RUNNING_LOW, false, true);
        assertFalse(lowDuringSynth.releaseSpeechMemory);

        // RUNNING_CRITICAL (15) and COMPLETE (80) trigger inactive teardown + active lightweight release.
        ThermalMemoryPolicy.TrimDecision runningCrit =
                ThermalMemoryPolicy.evaluateTrimMemory(ThermalMemoryPolicy.TRIM_MEMORY_RUNNING_CRITICAL, false, false);
        assertEquals(ThermalMemoryPolicy.TrimTier.CRITICAL, runningCrit.tier);
        assertTrue(runningCrit.releaseSpeechMemory);
        assertTrue(runningCrit.teardownInactiveStages);
        assertTrue(runningCrit.lightweightReleaseActiveStage);

        ThermalMemoryPolicy.TrimDecision completeWhileBusy =
                ThermalMemoryPolicy.evaluateTrimMemory(ThermalMemoryPolicy.TRIM_MEMORY_COMPLETE, false, true);
        assertEquals(ThermalMemoryPolicy.TrimTier.CRITICAL, completeWhileBusy.tier);
        assertFalse(completeWhileBusy.releaseSpeechMemory);
        assertTrue(completeWhileBusy.teardownInactiveStages);
        assertTrue(completeWhileBusy.lightweightReleaseActiveStage);
    }

    @Test
    public void fourLevelThermalPolicyAndLowRamEarlyDowngradeMatchIosSymmetry() {
        long ram6GiB = ThermalMemoryPolicy.SIX_GIB_BYTES;
        long ram8GiB = 8L * 1024L * 1024L * 1024L;

        // SDK < 29 safely degrades to NOMINAL.
        assertEquals(
                ThermalMemoryPolicy.ThermalLevel.NOMINAL,
                ThermalMemoryPolicy.ThermalLevel.fromSdkAndStatus(28, ThermalMemoryPolicy.THERMAL_STATUS_CRITICAL)
        );
        assertEquals(
                ThermalMemoryPolicy.ThermalLevel.FAIR,
                ThermalMemoryPolicy.ThermalLevel.fromSdkAndStatus(29, ThermalMemoryPolicy.THERMAL_STATUS_MODERATE)
        );
        assertEquals(
                ThermalMemoryPolicy.ThermalLevel.SERIOUS,
                ThermalMemoryPolicy.ThermalLevel.fromSdkAndStatus(30, ThermalMemoryPolicy.THERMAL_STATUS_SEVERE)
        );
        assertEquals(
                ThermalMemoryPolicy.ThermalLevel.CRITICAL,
                ThermalMemoryPolicy.ThermalLevel.fromSdkAndStatus(35, ThermalMemoryPolicy.THERMAL_STATUS_EMERGENCY)
        );

        // On <= 6 GiB at FAIR: rawThermal stays fair, effectiveThermal steps early to serious + 2D 20fps.
        ThermalMemoryPolicy.BudgetDecision lowRamFair =
                ThermalMemoryPolicy.evaluateBudget(ThermalMemoryPolicy.ThermalLevel.FAIR, false, "performance", ram6GiB);
        assertEquals(ThermalMemoryPolicy.ThermalLevel.FAIR, lowRamFair.rawThermal);
        assertEquals(ThermalMemoryPolicy.ThermalLevel.SERIOUS, lowRamFair.effectiveThermal);
        assertEquals("adaptive", lowRamFair.effectiveWebMode);
        assertEquals(20, lowRamFair.stage2dMaxFps);
        assertEquals(2048, lowRamFair.maxTextureSize);
        assertTrue(lowRamFair.isLowMemoryDevice);
        assertFalse(lowRamFair.shouldClearArchiveCache);

        // On > 6 GiB at FAIR: keeps user quality mode & 30fps 2D.
        ThermalMemoryPolicy.BudgetDecision highRamFair =
                ThermalMemoryPolicy.evaluateBudget(ThermalMemoryPolicy.ThermalLevel.FAIR, false, "performance", ram8GiB);
        assertEquals(ThermalMemoryPolicy.ThermalLevel.FAIR, highRamFair.rawThermal);
        assertEquals(ThermalMemoryPolicy.ThermalLevel.FAIR, highRamFair.effectiveThermal);
        assertEquals("quality", highRamFair.effectiveWebMode);
        assertEquals(30, highRamFair.stage2dMaxFps);
        assertFalse(highRamFair.isLowMemoryDevice);

        // On <= 6 GiB at SERIOUS: drops to battery (HDR PostFX off), 2D 15fps, clears 3D ZIP cache.
        ThermalMemoryPolicy.BudgetDecision lowRamSerious =
                ThermalMemoryPolicy.evaluateBudget(ThermalMemoryPolicy.ThermalLevel.SERIOUS, false, "balanced", ram6GiB);
        assertEquals("battery", lowRamSerious.effectiveWebMode);
        assertTrue(lowRamSerious.effectiveLowPower);
        assertEquals(15, lowRamSerious.stage2dMaxFps);
        assertEquals(1024, lowRamSerious.maxTextureSize);
        assertTrue(lowRamSerious.shouldClearArchiveCache);
        assertFalse(lowRamSerious.shouldTeardownInactiveStage);

        // CRITICAL on any device: battery, 2D 15fps, clears archive cache AND tears down inactive stage.
        ThermalMemoryPolicy.BudgetDecision highRamCritical =
                ThermalMemoryPolicy.evaluateBudget(ThermalMemoryPolicy.ThermalLevel.CRITICAL, false, "performance", ram8GiB);
        assertEquals(ThermalMemoryPolicy.ThermalLevel.CRITICAL, highRamCritical.rawThermal);
        assertEquals(ThermalMemoryPolicy.ThermalLevel.CRITICAL, highRamCritical.effectiveThermal);
        assertEquals("battery", highRamCritical.effectiveWebMode);
        assertTrue(highRamCritical.effectiveLowPower);
        assertEquals(15, highRamCritical.stage2dMaxFps);
        assertTrue(highRamCritical.shouldClearArchiveCache);
        assertTrue(highRamCritical.shouldTeardownInactiveStage);
    }

    @Test
    public void localOriginReleasesZipCacheAndReopensSeamlesslyFromDisk() throws Exception {
        File modelsDir = folder.newFolder("models");
        File snowbreak = new File(modelsDir, "Enya.snowbreak");
        String assetId = "a".repeat(64);
        byte[] expectedAsset = "snowbreak-binary-payload-v1".getBytes(StandardCharsets.UTF_8);
        String manifestJson = new JSONObject()
                .put("schema", "snowbreak-collection/1")
                .put("characterId", "Enya")
                .toString();

        try (ZipOutputStream zos = new ZipOutputStream(new FileOutputStream(snowbreak))) {
            zos.putNextEntry(new ZipEntry("manifest.json"));
            zos.write(manifestJson.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
            zos.putNextEntry(new ZipEntry("assets/" + assetId));
            zos.write(expectedAsset);
            zos.closeEntry();
        }

        LocalOrigin origin = new LocalOrigin(modelsDir);
        assertFalse(origin.hasCachedArchive());

        byte[] idxBytes = origin.readPackageIndexBytes("Enya.snowbreak");
        JSONObject idx = new JSONObject(new String(idxBytes, StandardCharsets.UTF_8));
        assertEquals("Enya", idx.getJSONObject("manifest").getString("characterId"));
        assertTrue(origin.hasCachedArchive());
        assertEquals("Enya.snowbreak", origin.cachedArchiveName());

        byte[] firstRead = origin.readPackageEntryBytes("Enya.snowbreak", assetId);
        assertArrayEquals(expectedAsset, firstRead);

        // Explicit cache release closes the ZipFile handle while preserving the verified file on disk.
        origin.clearCache();
        assertFalse(origin.hasCachedArchive());
        assertEquals("", origin.cachedArchiveName());
        assertTrue(snowbreak.isFile());

        // Subsequent read seamlessly reopens from disk and returns identical bytes.
        byte[] secondRead = origin.readPackageEntryBytes("Enya.snowbreak", assetId);
        assertArrayEquals(expectedAsset, secondRead);
        assertTrue(origin.hasCachedArchive());

        origin.clearCache();
        assertFalse(origin.hasCachedArchive());
    }

    @Test
    public void neuralVoiceCloseIdempotencyAndSpeechPlayerUnifiedThreadCount() throws Exception {
        // Verify SpeechPlayer thread helper produces a single deterministic count across cores.
        assertEquals(2, SpeechPlayer.localInferenceThreads(2));
        assertEquals(2, SpeechPlayer.localInferenceThreads(4));
        assertEquals(3, SpeechPlayer.localInferenceThreads(6));
        assertEquals(3, SpeechPlayer.localInferenceThreads(8));
        assertEquals(3, SpeechPlayer.localInferenceThreads(12));

        // Verify sharedBertCacheKey matches across speak() and synthesizeWav() when using unified helper.
        File fakeBert = folder.newFile("bert.onnx");
        int t = SpeechPlayer.localInferenceThreads(8);
        assertEquals(
                NeuralVoice.sharedBertCacheKey(fakeBert, true, t),
                NeuralVoice.sharedBertCacheKey(fakeBert, true, SpeechPlayer.localInferenceThreads(8))
        );

        // Verify NeuralVoice.closeResourcesOnce() clears ref cache and closes handles strictly once.
        AtomicBoolean closed = new AtomicBoolean(false);
        Map<String, String> cache = new HashMap<>();
        cache.put("voice.zh:neutral", "ref-default");
        cache.put("voice.zh:happy", "ref-happy");
        AtomicInteger closeCalls = new AtomicInteger();
        AutoCloseable fakeSession = closeCalls::incrementAndGet;

        assertTrue(NeuralVoice.closeResourcesOnce(closed, cache, fakeSession, null));
        assertTrue(closed.get());
        assertTrue(cache.isEmpty());
        assertEquals(1, closeCalls.get());

        // Second call is strictly idempotent and must not double-close.
        assertFalse(NeuralVoice.closeResourcesOnce(closed, cache, fakeSession));
        assertEquals(1, closeCalls.get());

        // Static shared BERT release is safe & idempotent even when non-resident.
        NeuralVoice.releaseSharedBert();
        NeuralVoice.releaseSharedBert();
        assertFalse(NeuralVoice.isSharedBertResident());
    }
}
