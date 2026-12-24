package com.qiban.companion;

import android.content.Context;
import android.os.Looper;
import android.os.PowerManager;
import android.webkit.WebView;
import java.util.Collections;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Read-only runtime snapshot helpers for Android CoreDiagnostics.
 * Connects Slice 3B ThermalMemoryGuard, WebViewRecoveryHost, LocalOrigin archive cache,
 * SpeechPlayer.localInferenceThreads(), QibanStageLifecycle.state(), and QibanGalStage.performance()
 * without modifying MainActivity.java.
 */
final class CoreDiagnosticsRuntimeSnapshot {
    private static final long JS_PROBE_TIMEOUT_MS = 600L;

    static final class MountFlags {
        final boolean snowbreakMounted;
        final boolean portraitMounted;
        final boolean unloadedForMemory;
        final String stageKind;
        final boolean fromLifecycle;

        MountFlags(
                boolean snowbreakMounted,
                boolean portraitMounted,
                boolean unloadedForMemory,
                String stageKind,
                boolean fromLifecycle
        ) {
            this.snowbreakMounted = snowbreakMounted;
            this.portraitMounted = portraitMounted;
            this.unloadedForMemory = unloadedForMemory;
            this.stageKind = stageKind;
            this.fromLifecycle = fromLifecycle;
        }
    }

    private CoreDiagnosticsRuntimeSnapshot() {
    }

    static JSONObject parseEvaluatedJsonObject(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || "null".equals(trimmed) || "undefined".equals(trimmed)) {
            return null;
        }
        try {
            if (trimmed.startsWith("{")) {
                return new JSONObject(trimmed);
            }
            if (trimmed.startsWith("\"")) {
                String unwrapped = new JSONArray("[" + trimmed + "]").optString(0, "").trim();
                if (unwrapped.startsWith("{")) {
                    return new JSONObject(unwrapped);
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    static MountFlags resolveMountFlags(
            boolean homeMounted,
            boolean isPortraitSelected,
            JSONObject stageLifecycle
    ) {
        boolean unloaded = stageLifecycle != null && stageLifecycle.optBoolean("unloadedForMemory", false);
        if (!homeMounted) {
            return new MountFlags(false, false, unloaded, "none", stageLifecycle != null);
        }
        if (stageLifecycle != null) {
            boolean portraitMounted = stageLifecycle.optBoolean("portraitMounted", false);
            boolean stage3dMounted = stageLifecycle.optBoolean("stage3dMounted", false);
            String kind = stageLifecycle.optString(
                    "kind",
                    portraitMounted ? "portrait" : (stage3dMounted ? "3d" : "none")
            );
            return new MountFlags(stage3dMounted, portraitMounted, unloaded, kind, true);
        }
        return new MountFlags(
                !isPortraitSelected,
                isPortraitSelected,
                false,
                isPortraitSelected ? "portrait" : "3d",
                false
        );
    }

    static JSONObject buildThermalBudgetSnapshot(
            ThermalMemoryPolicy.BudgetDecision decision,
            boolean systemPowerSave,
            String fallbackRenderMode,
            int lastTrimLevel,
            int trimReleaseCount,
            int poolLimit,
            int inferenceThreads
    ) {
        ThermalMemoryPolicy.BudgetDecision effective = decision != null
                ? decision
                : ThermalMemoryPolicy.evaluateBudget(
                        ThermalMemoryPolicy.ThermalLevel.NOMINAL,
                        systemPowerSave,
                        fallbackRenderMode,
                        0L
                );
        JSONObject out = new JSONObject();
        try {
            out.put("thermalState", effective.rawThermal.wireName);
            out.put("rawThermal", effective.rawThermal.wireName);
            out.put("effectiveThermal", effective.effectiveThermal.wireName);
            out.put("effectiveWebMode", effective.effectiveWebMode);
            out.put("effectiveLowPower", effective.effectiveLowPower);
            out.put("isLowMemoryDevice", effective.isLowMemoryDevice);
            out.put("stage2dMaxFps", effective.stage2dMaxFps);
            out.put("maxTextureSize", effective.maxTextureSize);
            out.put("shouldClearArchiveCache", effective.shouldClearArchiveCache);
            out.put("shouldTeardownInactiveStage", effective.shouldTeardownInactiveStage);
            out.put("lowPowerMode", systemPowerSave);
            out.put("renderMode", effective.preferredRenderMode);
            out.put("lastTrimLevel", lastTrimLevel);
            out.put("trimReleaseCount", trimReleaseCount);
            out.put("onnxBudget", new JSONObject()
                    .put("poolLimit", Math.max(1, poolLimit))
                    .put("threads", Math.max(1, inferenceThreads)));
        } catch (JSONException ignored) {
        }
        return out;
    }

    static JSONObject buildThermalBudgetFromActivity(MainActivity activity, int poolLimit) {
        PowerManager pm = activity != null
                ? (PowerManager) activity.getSystemService(Context.POWER_SERVICE)
                : null;
        boolean lowPower = pm != null && pm.isPowerSaveMode();
        String renderMode = activity != null ? activity.renderQualityPref() : "balanced";
        int threads = SpeechPlayer.localInferenceThreads();
        ThermalMemoryGuard guard = activity != null ? activity.thermalGuard : null;
        if (guard != null) {
            return buildThermalBudgetSnapshot(
                    guard.latestDecision(),
                    lowPower,
                    renderMode,
                    guard.lastTrimLevel(),
                    guard.trimReleaseCount(),
                    poolLimit,
                    threads
            );
        }
        String rawName = CoreDiagnostics.unifiedThermalState(pm);
        ThermalMemoryPolicy.ThermalLevel rawLevel = parseThermalLevel(rawName);
        ThermalMemoryPolicy.BudgetDecision fallbackDecision =
                ThermalMemoryPolicy.evaluateBudget(rawLevel, lowPower, renderMode, 0L);
        return buildThermalBudgetSnapshot(
                fallbackDecision,
                lowPower,
                renderMode,
                0,
                0,
                poolLimit,
                threads
        );
    }

    static JSONObject buildRecoverySummary(Map<String, WebViewRecoveryPolicy> policies) {
        JSONObject out = new JSONObject();
        if (policies == null || policies.isEmpty()) {
            return out;
        }
        for (Map.Entry<String, WebViewRecoveryPolicy> entry : policies.entrySet()) {
            WebViewRecoveryPolicy policy = entry.getValue();
            if (policy == null) {
                continue;
            }
            try {
                out.put(entry.getKey(), policyToJson(policy));
            } catch (JSONException ignored) {
            }
        }
        return out;
    }

    static JSONObject policyToJson(WebViewRecoveryPolicy policy) throws JSONException {
        return new JSONObject()
                .put("totalTerminations", policy.totalTerminations())
                .put("lmkTerminations", policy.lmkTerminations())
                .put("crashTerminations", policy.crashTerminations())
                .put("needsReloadOnForeground", policy.needsReloadOnForeground())
                .put("isExhausted", policy.isExhausted())
                .put("recentAttemptCount", policy.recentAttemptCount())
                .put("lastDidCrash", policy.lastDidCrash());
    }

    static void applyRecoveryToSurfaceRow(
            JSONObject row,
            WebViewRecoveryPolicy policy,
            boolean syncTerminatedCount
    ) throws JSONException {
        if (row == null) {
            return;
        }
        if (policy == null) {
            row.put("totalTerminations", row.optInt("terminatedCount", 0));
            row.put("lmkTerminations", 0);
            row.put("crashTerminations", 0);
            row.put("needsReloadOnForeground", false);
            row.put("isExhausted", false);
            return;
        }
        if (syncTerminatedCount) {
            row.put("terminatedCount", Math.max(row.optInt("terminatedCount", 0), policy.totalTerminations()));
        }
        row.put("totalTerminations", policy.totalTerminations());
        row.put("lmkTerminations", policy.lmkTerminations());
        row.put("crashTerminations", policy.crashTerminations());
        row.put("needsReloadOnForeground", policy.needsReloadOnForeground());
        row.put("isExhausted", policy.isExhausted());
    }

    static Map<String, WebViewRecoveryPolicy> recoveryPoliciesFromActivity(MainActivity activity) {
        if (activity == null || activity.recoveryHost == null) {
            return Collections.emptyMap();
        }
        return activity.recoveryHost.policiesSnapshot();
    }

    static JSONObject probeHomeStageLifecycle(MainActivity activity) {
        String js = "(function(){return window.QibanStageLifecycle"
                + "&&typeof window.QibanStageLifecycle.state==='function'"
                + "?window.QibanStageLifecycle.state():null;})()";
        return evaluateSurfaceJson(activity, "home", js);
    }

    static JSONObject probeChatGalPerformance(MainActivity activity) {
        String js = "(function(){return window.QibanGalStage"
                + "&&typeof window.QibanGalStage.performance==='function'"
                + "?window.QibanGalStage.performance():null;})()";
        return evaluateSurfaceJson(activity, "chat", js);
    }

    private static JSONObject evaluateSurfaceJson(MainActivity activity, String surface, String js) {
        if (activity == null || activity.isDestroyedState()) {
            return null;
        }
        if (Looper.myLooper() == Looper.getMainLooper()) {
            return null;
        }
        CompletableFuture<String> future = new CompletableFuture<>();
        try {
            activity.runOnUiThread(() -> {
                if (activity.isDestroyedState()) {
                    future.complete(null);
                    return;
                }
                Map<String, WebView> views = activity.surfaceViews();
                WebView webView = views != null ? views.get(surface) : null;
                if (webView == null) {
                    future.complete(null);
                    return;
                }
                try {
                    webView.evaluateJavascript(js, future::complete);
                } catch (Throwable ignored) {
                    future.complete(null);
                }
            });
            return parseEvaluatedJsonObject(future.get(JS_PROBE_TIMEOUT_MS, TimeUnit.MILLISECONDS));
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static ThermalMemoryPolicy.ThermalLevel parseThermalLevel(String wireName) {
        if ("critical".equals(wireName)) {
            return ThermalMemoryPolicy.ThermalLevel.CRITICAL;
        }
        if ("serious".equals(wireName)) {
            return ThermalMemoryPolicy.ThermalLevel.SERIOUS;
        }
        if ("fair".equals(wireName)) {
            return ThermalMemoryPolicy.ThermalLevel.FAIR;
        }
        return ThermalMemoryPolicy.ThermalLevel.NOMINAL;
    }
}
