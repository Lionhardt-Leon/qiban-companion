package com.qiban.companion;

import android.graphics.Insets;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebView;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * Window-insets, edge-rail routing, keyboard hiding, keep-awake, homePage overlay state,
 * and onStop surface-suspension helpers extracted from {@link MainActivity}.
 */
final class AndroidMainWindowSupport {
    private AndroidMainWindowSupport() {}

    static void handleEdgeRailSlot(MainActivity app, String slot) {
        if (slot == null) {
            return;
        }
        switch (slot) {
            case "chat" -> app.show("chat");
            case "office" -> app.dispatchNotificationRoute("window.QibanNative?.openAssistantHome?.();");
            case "partner" -> app.homeEvent(MainActivity.json("type", "openPane", "pane", "appearance"));
            case "stage" -> app.homeEvent(MainActivity.json("type", "openPane", "pane", "actions"));
            case "ar" -> app.homeEvent(MainActivity.json("type", "toggleAR"));
            case "table" -> app.show("game");
            case "settings" -> app.homeEvent(MainActivity.json("type", "openPane", "pane", "settings"));
            default -> {}
        }
    }

    static void hideKeyboard(MainActivity app, View target) {
        try {
            InputMethodManager imm = (InputMethodManager) app.getSystemService(MainActivity.INPUT_METHOD_SERVICE);
            View focus = target != null ? target : app.getCurrentFocus();
            if (imm != null && focus != null && focus.getWindowToken() != null) {
                imm.hideSoftInputFromWindow(focus.getWindowToken(), 0);
            }
            if (focus != null) {
                focus.clearFocus();
            }
        } catch (Exception ignored) {
        }
    }

    static void applySystemBars(MainActivity app, String page) {
        if (app == null || app.isDestroyedState()) {
            return;
        }
        String safePage = page == null ? "home" : page;
        boolean game = "game".equals(safePage);
        boolean home = "home".equals(safePage);
        app.applyKeepAwake();
        String chatTheme = app.activeChatThemeMode();
        int barColor = (home || game) ? ThemeTokens.OBSIDIAN_CANVAS : ThemeTokens.canvasColor(chatTheme);
        boolean lightBars = !game && !home && ThemeTokens.isLight(chatTheme);
        app.getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        app.getWindow().setStatusBarColor(barColor);
        app.getWindow().setNavigationBarColor(barColor);
        WindowInsetsController controller = app.getWindow().getInsetsController();
        if (controller == null) {
            return;
        }
        int appearance = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        controller.setSystemBarsAppearance(lightBars ? appearance : 0, appearance);
        if (game) {
            controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controller.hide(WindowInsets.Type.systemBars());
        } else {
            applyDefaultSystemBarsBehavior(controller);
            controller.show(WindowInsets.Type.systemBars());
        }
    }

    // BEHAVIOR_SHOW_BARS_BY_SWIPE (value 1, API 30) was renamed to BEHAVIOR_DEFAULT (value 1, API 31);
    // API 36 @IntDef omits the API 30 alias name, so guard the runtime branch and silence WrongConstant here only.
    @android.annotation.SuppressLint("WrongConstant")
    private static void applyDefaultSystemBarsBehavior(WindowInsetsController controller) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
        } else {
            controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_BARS_BY_SWIPE);
        }
    }

    static void applySurfaceChromeAndSensors(
            MainActivity app,
            String name,
            EdgeQuickRailView edgeRail,
            View root,
            boolean resumeHome
    ) {
        applySystemBars(app, name);
        if (edgeRail != null) {
            edgeRail.setRailEnabled(resumeHome && "home".equals(name));
        }
        app.applyUserOrientation();
        if (root != null) {
            root.requestApplyInsets();
        }
        if (resumeHome && "home".equals(name)) {
            if (app.sensors != null) {
                app.sensors.resume();
            }
            if (app.ar != null) {
                app.ar.resume();
            }
        } else {
            if (app.sensors != null) {
                app.sensors.pause();
            }
            if (app.ar != null) {
                app.ar.pause();
            }
        }
    }

    static void applyKeepAwake(MainActivity app) {
        app.runOnUiThread(() -> {
            boolean keep = "game".equals(app.activeSurface())
                    || app.getPreferences(0).getBoolean("deskPetKeepAwake", false);
            if (keep) {
                app.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                app.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    static int[] resolveSafeInsets(WindowInsets insets) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars()
                            | WindowInsets.Type.displayCutout()
                            | WindowInsets.Type.ime()
            );
            return new int[] { bars.left, bars.top, bars.right, bars.bottom };
        }
        return new int[] {
                insets.getSystemWindowInsetLeft(),
                insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),
                insets.getSystemWindowInsetBottom()
        };
    }

    static void applyHomePageState(
            MainActivity app,
            boolean open,
            boolean railVisible,
            EdgeQuickRailView edgeRail
    ) {
        app.runOnUiThread(() -> {
            if (app.sensors != null) {
                if (open) {
                    app.sensors.pause();
                } else if (!app.isSuspendedState() && "home".equals(app.activeSurface())) {
                    app.sensors.resume();
                }
            }
            if (edgeRail != null) {
                boolean showRail = railVisible && !open && "home".equals(app.activeSurface());
                edgeRail.setRailEnabled(showRail);
            }
        });
    }

    static void pauseSurfacesOnStop(
            MainActivity app,
            Map<String, WebView> views,
            boolean keepAudiobook
    ) {
        for (CompletableFuture<Void> pending : app.acknowledgements.values()) {
            pending.cancel(true);
        }
        app.acknowledgements.clear();
        if (app.network != null && !keepAudiobook) {
            app.network.cancelAll();
        }
        if (app.discovery != null) {
            app.discovery.stop();
        }
        if (app.sensors != null) {
            app.sensors.pause();
        }
        if (app.ar != null) {
            app.ar.pause();
        }
        if (app.conversation != null) {
            app.conversation.cancel();
        }
        for (Map.Entry<String, WebView> entry : views.entrySet()) {
            String key = entry.getKey();
            if (keepAudiobook && "chat".equals(key)) {
                continue;
            }
            if (app.recoveryHost != null) {
                app.recoveryHost.markHidden(key);
            }
            app.script(key, "window.QibanAndroid?.suspend();");
            String suspendScript;
            if ("game".equals(key)) {
                suspendScript = "window.QibanCards?.suspend()";
            } else if ("home".equals(key)) {
                suspendScript = "window.QibanHome?.suspend()";
            } else {
                suspendScript = "window.QibanNative?.setChatVisible?.(false);"
                        + "window.QibanNative?.flush?.().catch(()=>{})";
            }
            app.script(key, suspendScript);
            entry.getValue().onPause();
        }
    }
}
