package com.qiban.companion;

import android.content.Context;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Android WebView render-process self-healing coordinator wrapping {@link WebViewRecoveryPolicy}.
 * Handles both renderer crashes and LMK (didCrash == false) kills per surface, defers hidden-surface
 * reloads until foreground return, and provides an explicit Safe Mode fallback when retry budget is exhausted.
 */
final class WebViewRecoveryHost {
    interface Callbacks {
        Context context();
        FrameLayout contentContainer();
        Map<String, WebView> views();
        String activeSurface();
        boolean isDestroyed();
        boolean isSuspended();
        int dp(int value);
        String diagSurfaceFor(String surface);
        void onSurfaceDetached(String surface, boolean didCrash);
        void onActiveRecoveryTriggered(String surface);
        void rebuildSurface(String surface);
        void enterSafeModelChoice();
        void notifyUser(String message);
    }

    private static final String TAG = "QibanRenderer";
    private final Callbacks callbacks;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, WebViewRecoveryPolicy> policies = new LinkedHashMap<>();
    private final Map<String, Runnable> scheduledReloads = new LinkedHashMap<>();
    private View safeModeOverlay;
    private String safeModeSurface;

    WebViewRecoveryHost(Callbacks callbacks) {
        this.callbacks = callbacks;
        for (String name : new String[]{"home", "chat", "game"}) {
            policies.put(name, new WebViewRecoveryPolicy());
        }
    }

    static WebViewRecoveryHost attach(MainActivity app) {
        return new WebViewRecoveryHost(new Callbacks() {
            @Override public Context context() { return app; }
            @Override public FrameLayout contentContainer() { return app.contentContainer(); }
            @Override public Map<String, WebView> views() { return app.surfaceViews(); }
            @Override public String activeSurface() { return app.activeSurface(); }
            @Override public boolean isDestroyed() { return app.isDestroyedState(); }
            @Override public boolean isSuspended() { return app.isSuspendedState(); }
            @Override public int dp(int value) { return app.dp(value); }
            @Override public String diagSurfaceFor(String surface) {
                return "home".equals(surface)
                        ? (app.selectedModelPref().startsWith("portrait:") ? "portrait" : "snowbreak")
                        : surface;
            }
            @Override public void onSurfaceDetached(String surface, boolean didCrash) {
                app.onWebViewDetached(surface, didCrash);
            }
            @Override public void onActiveRecoveryTriggered(String surface) {
                if (app.network != null) app.network.cancelAll();
                if (app.conversation != null) app.conversation.cancel();
                if (app.speech != null) app.speech.stop();
                if (app.sensors != null) app.sensors.pause();
            }
            @Override public void rebuildSurface(String surface) { app.show(surface); }
            @Override public void enterSafeModelChoice() { app.enterSafeModelChoice(); }
            @Override public void notifyUser(String message) { app.notice(message); }
        });
    }

    WebViewRecoveryPolicy policyFor(String surface) {
        synchronized (policies) {
            return policies.computeIfAbsent(surface, k -> new WebViewRecoveryPolicy());
        }
    }

    Map<String, WebViewRecoveryPolicy> policiesSnapshot() {
        synchronized (policies) {
            return Collections.unmodifiableMap(new LinkedHashMap<>(policies));
        }
    }

    boolean handleRenderProcessGone(String name, WebView failed, RenderProcessGoneDetail detail) {
        boolean didCrash = detail != null && detail.didCrash();
        Log.w(TAG, name + " renderer gone; didCrash=" + didCrash);
        CoreDiagnostics.recordWebViewTerminated(callbacks.diagSurfaceFor(name));

        if (!callbacks.views().remove(name, failed)) {
            return true;
        }
        detachAndDestroy(failed);
        callbacks.onSurfaceDetached(name, didCrash);

        if (callbacks.isDestroyed()) {
            return true;
        }

        cancelScheduled(name);
        boolean isForegroundVisible = !callbacks.isSuspended() && name.equals(callbacks.activeSurface());
        WebViewRecoveryPolicy policy = policyFor(name);
        WebViewRecoveryPolicy.Action action = policy.handleRenderProcessGone(
                isForegroundVisible,
                didCrash,
                SystemClock.elapsedRealtime()
        );
        dispatch(name, action);
        return true;
    }

    boolean handleForegroundResume(String name) {
        if (callbacks.isDestroyed() || callbacks.isSuspended()) {
            return false;
        }
        if (scheduledReloads.containsKey(name)) {
            return true;
        }
        WebViewRecoveryPolicy policy = policyFor(name);
        if (policy.isExhausted() && callbacks.views().get(name) == null) {
            showSafeModeOverlay(name, policy.lastDidCrash());
            return true;
        }
        WebViewRecoveryPolicy.Action action = policy.handleBecameForeground(SystemClock.elapsedRealtime());
        if (action.kind == WebViewRecoveryPolicy.ActionKind.NONE) {
            return false;
        }
        dispatch(name, action);
        return true;
    }

    /**
     * Called when an explicit navigation attempts to open a surface whose WebView is currently unmounted.
     * Consumes any deferred background-LMK flag and returns true if Safe Mode blocks automatic recreation.
     */
    boolean blockIfExhaustedForShow(String name) {
        WebViewRecoveryPolicy policy = policyFor(name);
        if (policy.isExhausted()) {
            showSafeModeOverlay(name, policy.lastDidCrash());
            return true;
        }
        if (policy.needsReloadOnForeground()) {
            WebViewRecoveryPolicy.Action action = policy.handleBecameForeground(SystemClock.elapsedRealtime());
            if (action.kind == WebViewRecoveryPolicy.ActionKind.EXHAUSTED) {
                showSafeModeOverlay(name, action.didCrash);
                return true;
            }
        }
        return false;
    }

    void markHidden(String name) {
        boolean hadPending = cancelScheduled(name);
        policyFor(name).markHidden(hadPending);
    }

    void markReady(String name) {
        policyFor(name).markReady(SystemClock.elapsedRealtime());
        if (name.equals(safeModeSurface)) {
            clearSafeModeOverlay();
        }
    }

    void clearSafeModeOverlay() {
        View overlay = safeModeOverlay;
        safeModeOverlay = null;
        safeModeSurface = null;
        FrameLayout container = callbacks.contentContainer();
        if (overlay != null && container != null) {
            container.removeView(overlay);
        }
    }

    void close() {
        for (Runnable task : scheduledReloads.values()) {
            main.removeCallbacks(task);
        }
        scheduledReloads.clear();
        clearSafeModeOverlay();
    }

    private void dispatch(String name, WebViewRecoveryPolicy.Action action) {
        switch (action.kind) {
            case NONE, DEFER_UNTIL_FOREGROUND -> {
            }
            case EXHAUSTED -> {
                callbacks.onActiveRecoveryTriggered(name);
                showSafeModeOverlay(name, action.didCrash);
            }
            case RELOAD_AFTER -> {
                callbacks.onActiveRecoveryTriggered(name);
                scheduleRebuild(name, action.delayMs, action.didCrash);
            }
        }
    }

    private void scheduleRebuild(String name, long delayMs, boolean didCrash) {
        cancelScheduled(name);
        Runnable task = () -> {
            scheduledReloads.remove(name);
            if (callbacks.isDestroyed()) {
                return;
            }
            if (callbacks.isSuspended() || !name.equals(callbacks.activeSurface())) {
                policyFor(name).markHidden(true);
                return;
            }
            clearSafeModeOverlay();
            callbacks.rebuildSurface(name);
            String msg = didCrash
                    ? "页面渲染异常，已自动重新加载，已保存的记录仍保留。"
                    : "系统回收了页面进程，已自动恢复，已保存的记录仍保留。";
            callbacks.notifyUser(msg);
        };
        scheduledReloads.put(name, task);
        if (delayMs <= 0L) {
            main.post(task);
        } else {
            main.postDelayed(task, delayMs);
        }
    }

    private boolean cancelScheduled(String name) {
        Runnable existing = scheduledReloads.remove(name);
        if (existing != null) {
            main.removeCallbacks(existing);
            return true;
        }
        return false;
    }

    private void showSafeModeOverlay(String name, boolean didCrash) {
        FrameLayout container = callbacks.contentContainer();
        if (container == null || callbacks.isDestroyed()) {
            return;
        }
        if (safeModeOverlay != null && name.equals(safeModeSurface) && safeModeOverlay.getParent() == container) {
            return;
        }
        clearSafeModeOverlay();
        Context ctx = callbacks.context();
        LinearLayout box = new LinearLayout(ctx);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        int pad = callbacks.dp(24);
        box.setPadding(pad, pad, pad, pad);
        box.setBackgroundColor(Color.rgb(21, 23, 34));

        TextView text = new TextView(ctx);
        text.setTextColor(Color.WHITE);
        text.setTextSize(16);
        text.setGravity(Gravity.CENTER);
        text.setText(didCrash
                ? "页面渲染连续中断，已切换至安全恢复模式。已保存的对话、素材和牌局均完整保留。"
                : "系统内存紧张导致页面连续被回收，已暂停自动重载。可关闭其他应用后手动恢复，已保存的资料均完整保留。");
        box.addView(text);

        LinearLayout.LayoutParams btnParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        btnParams.topMargin = callbacks.dp(16);

        Button retry = new Button(ctx);
        retry.setText("重新打开当前页面");
        retry.setOnClickListener(v -> {
            policyFor(name).reset();
            clearSafeModeOverlay();
            callbacks.rebuildSurface(name);
        });
        box.addView(retry, btnParams);

        if ("home".equals(name)) {
            Button safeChoice = new Button(ctx);
            safeChoice.setText("安全模式 · 重新选择伙伴");
            safeChoice.setOnClickListener(v -> {
                policyFor(name).reset();
                clearSafeModeOverlay();
                callbacks.enterSafeModelChoice();
            });
            box.addView(safeChoice, btnParams);
        } else if ("game".equals(name) || "chat".equals(name)) {
            Button backHome = new Button(ctx);
            backHome.setText("返回陪伴");
            backHome.setOnClickListener(v -> {
                clearSafeModeOverlay();
                callbacks.rebuildSurface("home");
            });
            box.addView(backHome, btnParams);
        }

        safeModeOverlay = box;
        safeModeSurface = name;
        container.addView(box, new FrameLayout.LayoutParams(-1, -1));
    }

    static void detachAndDestroy(WebView view) {
        if (view == null) {
            return;
        }
        try {
            view.stopLoading();
        } catch (Exception ignored) {
        }
        ViewParent parent = view.getParent();
        if (parent instanceof ViewGroup vg) {
            vg.removeView(view);
        }
        try {
            view.destroy();
        } catch (Exception ignored) {
        }
    }
}
