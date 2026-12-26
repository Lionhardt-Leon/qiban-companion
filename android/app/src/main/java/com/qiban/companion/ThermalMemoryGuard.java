package com.qiban.companion;

import android.app.ActivityManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.webkit.WebView;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Android thermal status (API 29+ PowerManager) & ComponentCallbacks2.onTrimMemory coordinator.
 * Delegates all decision logic to pure-JVM {@link ThermalMemoryPolicy} and exposes read-only
 * state fields for Slice 4 CoreDiagnostics integration.
 */
final class ThermalMemoryGuard implements AutoCloseable {
    interface Callbacks {
        String renderQualityPref();
        boolean isVoiceCallActive();
        boolean isSpeechBusy();
        void onBudgetChanged(ThermalMemoryPolicy.BudgetDecision decision, boolean reloadOnTierChange);
        void onClearArchiveCache();
        void onClearInactiveStageCache();
        void onReleaseSpeechMemory();
        void onTeardownInactiveStages();
        void onLightweightReleaseActiveStage();
    }

    private final Context context;
    private final Callbacks callbacks;
    private final PowerManager powerManager;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final long totalMemBytes;

    private PowerManager.OnThermalStatusChangedListener thermalListener;
    private BroadcastReceiver powerSaveReceiver;
    private boolean started = false;
    private volatile boolean closed = false;

    private volatile ThermalMemoryPolicy.BudgetDecision lastDecision;
    private volatile int lastTrimLevel = 0;
    private volatile long lastTrimAtMs = 0L;
    private final AtomicInteger trimReleaseCount = new AtomicInteger();

    ThermalMemoryGuard(Context context, Callbacks callbacks) {
        this.context = context.getApplicationContext();
        this.callbacks = callbacks;
        this.powerManager = (PowerManager) this.context.getSystemService(Context.POWER_SERVICE);
        this.totalMemBytes = readTotalMemoryBytes(this.context);
        this.lastDecision = evaluateNow();
    }

    static ThermalMemoryGuard attach(MainActivity app) {
        return new ThermalMemoryGuard(app, new Callbacks() {
            @Override public String renderQualityPref() { return app.renderQualityPref(); }
            @Override public boolean isVoiceCallActive() {
                return app.sensors != null && app.sensors.isVoiceCallActive();
            }
            @Override public boolean isSpeechBusy() {
                return app.speech != null && app.speech.isBusy();
            }
            @Override public void onBudgetChanged(ThermalMemoryPolicy.BudgetDecision d, boolean reloadOnTierChange) {
                app.homeEvent(MainActivity.json(
                        "type", "budget",
                        "mode", d.effectiveWebMode,
                        "thermal", d.effectiveThermal.wireName,
                        "rawThermal", d.rawThermal.wireName,
                        "lowPower", d.effectiveLowPower,
                        "maxTextureSize", d.maxTextureSize,
                        "stage2dMaxFps", d.stage2dMaxFps,
                        "reload", reloadOnTierChange
                ));
            }
            @Override public void onClearArchiveCache() {
                app.clearHomeArchiveCache();
                if (app.memoryIndex != null) {
                    app.memoryIndex.scheduleTruncateCheckpoint();
                }
                AndroidChatStoreHostBridge.scheduleTruncateCheckpoint(app);
            }
            @Override public void onClearInactiveStageCache() { clearInactiveWebViewCaches(app); }
            @Override public void onReleaseSpeechMemory() {
                if (app.speech != null) {
                    app.speech.releaseMemory();
                }
            }
            @Override public void onTeardownInactiveStages() { teardownInactiveStages(app); }
            @Override public void onLightweightReleaseActiveStage() { lightweightReleaseActiveStage(app); }
        });
    }

    private static void clearInactiveWebViewCaches(MainActivity app) {
        app.runOnUiThread(() -> {
            if (app.isDestroyedState()) {
                return;
            }
            String active = app.activeSurface();
            boolean suspended = app.isSuspendedState();
            for (Map.Entry<String, WebView> e : app.surfaceViews().entrySet()) {
                if (suspended || !e.getKey().equals(active)) {
                    try {
                        e.getValue().clearCache(false);
                    } catch (Exception ignored) {
                    }
                }
            }
        });
    }

    private static void teardownInactiveStages(MainActivity app) {
        app.runOnUiThread(() -> {
            if (app.isDestroyedState()) {
                return;
            }
            String active = app.activeSurface();
            boolean suspended = app.isSuspendedState();
            if (suspended || !"game".equals(active)) {
                WebView gameView = app.surfaceViews().remove("game");
                if (gameView != null) {
                    WebViewRecoveryHost.detachAndDestroy(gameView);
                }
            }
            if ((suspended || !"home".equals(active)) && app.surfaceViews().containsKey("home")) {
                app.homeEvent(MainActivity.json("type", "teardownStage"));
            }
        });
    }

    private static void lightweightReleaseActiveStage(MainActivity app) {
        app.runOnUiThread(() -> {
            if (app.isDestroyedState()) {
                return;
            }
            app.clearHomeArchiveCache();
            if (!app.isSuspendedState()
                    && "home".equals(app.activeSurface())
                    && app.surfaceViews().containsKey("home")) {
                app.homeEvent(MainActivity.json("type", "releaseMemory", "silent", true));
            }
        });
    }

    void start() {
        if (started || closed) {
            return;
        }
        started = true;
        if (powerManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            PowerManager.OnThermalStatusChangedListener listener = status ->
                    main.post(() -> {
                        if (!closed) {
                            applyCurrentBudget(false, true);
                        }
                    });
            try {
                powerManager.addThermalStatusListener(listener);
                thermalListener = listener;
            } catch (Throwable ignored) {
                thermalListener = null;
            }
        }
        BroadcastReceiver receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                if (!closed && PowerManager.ACTION_POWER_SAVE_MODE_CHANGED.equals(intent.getAction())) {
                    applyCurrentBudget(false, false);
                }
            }
        };
        try {
            IntentFilter filter = new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED);
            if (Build.VERSION.SDK_INT >= 33) {
                context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                context.registerReceiver(receiver, filter);
            }
            powerSaveReceiver = receiver;
        } catch (Throwable ignored) {
            powerSaveReceiver = null;
        }
    }

    ThermalMemoryPolicy.BudgetDecision applyCurrentBudget(boolean reloadOnTierChange, boolean allowCleanup) {
        ThermalMemoryPolicy.BudgetDecision decision = evaluateNow();
        lastDecision = decision;
        if (closed) {
            return decision;
        }
        callbacks.onBudgetChanged(decision, reloadOnTierChange);
        if (allowCleanup) {
            if (decision.shouldClearArchiveCache) {
                callbacks.onClearArchiveCache();
            }
            if (decision.shouldTeardownInactiveStage) {
                callbacks.onTeardownInactiveStages();
            }
        }
        return decision;
    }

    ThermalMemoryPolicy.TrimDecision onTrimMemory(int level) {
        ThermalMemoryPolicy.TrimDecision decision = ThermalMemoryPolicy.evaluateTrimMemory(
                level,
                callbacks.isVoiceCallActive(),
                callbacks.isSpeechBusy()
        );
        lastTrimLevel = level;
        lastTrimAtMs = SystemClock.elapsedRealtime();
        if (closed || decision.isNoOp()) {
            return decision;
        }
        trimReleaseCount.incrementAndGet();
        if (decision.clearArchiveCache) {
            callbacks.onClearArchiveCache();
        }
        if (decision.clearInactiveStageCache) {
            callbacks.onClearInactiveStageCache();
        }
        if (decision.releaseSpeechMemory) {
            callbacks.onReleaseSpeechMemory();
        }
        if (decision.teardownInactiveStages) {
            callbacks.onTeardownInactiveStages();
        }
        if (decision.lightweightReleaseActiveStage) {
            callbacks.onLightweightReleaseActiveStage();
        }
        return decision;
    }

    ThermalMemoryPolicy.BudgetDecision latestDecision() {
        return lastDecision;
    }

    String rawThermalName() {
        ThermalMemoryPolicy.BudgetDecision d = lastDecision;
        return d != null ? d.rawThermal.wireName : ThermalMemoryPolicy.ThermalLevel.NOMINAL.wireName;
    }

    String effectiveThermalName() {
        ThermalMemoryPolicy.BudgetDecision d = lastDecision;
        return d != null ? d.effectiveThermal.wireName : ThermalMemoryPolicy.ThermalLevel.NOMINAL.wireName;
    }

    boolean isLowMemoryDevice() {
        return ThermalMemoryPolicy.isLowMemoryDevice(totalMemBytes);
    }

    long totalMemBytes() {
        return totalMemBytes;
    }

    int lastTrimLevel() {
        return lastTrimLevel;
    }

    long lastTrimAtMs() {
        return lastTrimAtMs;
    }

    int trimReleaseCount() {
        return trimReleaseCount.get();
    }

    @Override
    public void close() {
        closed = true;
        main.removeCallbacksAndMessages(null);
        if (powerManager != null && thermalListener != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                powerManager.removeThermalStatusListener(thermalListener);
            } catch (Throwable ignored) {
            }
            thermalListener = null;
        }
        if (powerSaveReceiver != null) {
            try {
                context.unregisterReceiver(powerSaveReceiver);
            } catch (Throwable ignored) {
            }
            powerSaveReceiver = null;
        }
    }

    private ThermalMemoryPolicy.BudgetDecision evaluateNow() {
        int rawStatus = ThermalMemoryPolicy.THERMAL_STATUS_NONE;
        if (powerManager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                rawStatus = powerManager.getCurrentThermalStatus();
            } catch (Throwable ignored) {
                rawStatus = ThermalMemoryPolicy.THERMAL_STATUS_NONE;
            }
        }
        ThermalMemoryPolicy.ThermalLevel rawLevel =
                ThermalMemoryPolicy.ThermalLevel.fromSdkAndStatus(Build.VERSION.SDK_INT, rawStatus);
        boolean powerSave = powerManager != null && powerManager.isPowerSaveMode();
        return ThermalMemoryPolicy.evaluateBudget(
                rawLevel,
                powerSave,
                callbacks.renderQualityPref(),
                totalMemBytes
        );
    }

    private static long readTotalMemoryBytes(Context ctx) {
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) {
                return 0L;
            }
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            return Math.max(0L, mi.totalMem);
        } catch (Throwable ignored) {
            return 0L;
        }
    }
}
