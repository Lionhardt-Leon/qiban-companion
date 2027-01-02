package com.qiban.companion;

import android.content.Intent;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import org.json.JSONObject;

/**
 * Thin Android host binder connecting {@link MainActivity} to pure-JVM
 * {@link ArchiveSessionCoordinator} and {@link WebMessageBridgeDispatcher}.
 */
final class AndroidMainHostBridge {
    private static final String PREF_TTS_ENABLED_CACHE = "ttsEnabledCache";

    private AndroidMainHostBridge() {}

    static ArchiveSessionCoordinator attachArchive(MainActivity app, File privateRoot) {
        boolean cachedTts = app.getPreferences(0).getBoolean(PREF_TTS_ENABLED_CACHE, true);
        ArchiveSessionCoordinator coordinator = new ArchiveSessionCoordinator(cachedTts);
        coordinator.startColdLoad(
                () -> {
                    File active = MobileBackup.active(privateRoot);
                    ArchiveStore loaded = new ArchiveStore(privateRoot, active);
                    if (!active.equals(privateRoot)) {
                        app.packs.useState(active);
                    }
                    AndroidChatStoreHostBridge.rebindIfChanged(app);
                    app.store = loaded;
                    AndroidMemoryHostBridge.enqueueEnsureBuilt(app, loaded);
                    return loaded;
                },
                snap -> onArchiveReady(app, snap),
                error -> app.runOnUiThread(() -> showArchiveLoadFailure(app, error))
        );
        return coordinator;
    }

    static WebMessageBridgeDispatcher attachWebMessages(
            MainActivity app,
            ExecutorService ioPool,
            ExecutorService ttsPool
    ) {
        return new WebMessageBridgeDispatcher(
                new WebMessageBridgeDispatcher.Host() {
                    @Override
                    public boolean isSurfaceValid(String surface, Object webToken) {
                        return !app.isDestroyedState() && app.surfaceViews().get(surface) == webToken;
                    }

                    @Override
                    public void onAck(String id) {
                        CompletableFuture<Void> ack = app.acknowledgements.remove(id);
                        if (ack != null) {
                            ack.complete(null);
                        }
                    }

                    @Override
                    public JSONObject executeCommand(String surface, String channel, JSONObject body) throws Exception {
                        return app.command(surface, channel, body);
                    }

                    @Override
                    public String formatError(Throwable error) {
                        return MainActivity.cleanError(error);
                    }
                },
                app::runOnUiThread,
                ioPool,
                ttsPool
        );
    }

    static void setTtsEnabled(MainActivity app, boolean enabled) {
        if (app.archiveCoordinator != null) {
            app.archiveCoordinator.setTtsEnabled(enabled);
        }
        cacheTtsEnabled(app, enabled);
        if (!enabled && app.speech != null) {
            app.speech.stop();
        }
        refreshTtsButton(app);
        JSONObject stateEvent = MainActivity.json("type", "ttsState", "enabled", enabled);
        app.speechEvent(stateEvent);
        app.homeEvent(stateEvent);
        app.homeEvent(MainActivity.json("type", "voice", "enabled", enabled));
    }

    static void refreshTtsButton(MainActivity app) {
        app.runOnUiThread(() -> {
            if (!app.isDestroyedState() && app.ttsButton != null && app.archiveCoordinator != null) {
                app.ttsButton.setText(app.archiveCoordinator.isTtsEnabled() ? "🔊 TTS" : "🔇 TTS");
            }
        });
    }

    static ArchiveUiSnapshot syncAfterStoreWrite(
            MainActivity app,
            ArchiveStore store,
            boolean overwritePendingTts
    ) {
        ArchiveUiSnapshot snap = app.archiveCoordinator.refreshFromStore(store, overwritePendingTts);
        if (overwritePendingTts) {
            cacheTtsEnabled(app, snap.ttsEnabled);
            refreshTtsButton(app);
        }
        return snap;
    }

    static void showArchiveLoadFailure(MainActivity app, Exception error) {
        if (app.isDestroyedState()) {
            return;
        }
        TextView failure = new TextView(app);
        failure.setPadding(app.dp(24), app.dp(48), app.dp(24), app.dp(24));
        failure.setText("本地资料未能打开，原文件已保留。\n" + MainActivity.cleanError(error));
        app.setContentView(failure);
        offerArchiveRecovery(app, failure);
    }

    static void offerArchiveRecovery(MainActivity app, TextView message) {
        try {
            File privateRoot = new File(app.getFilesDir(), "QibanCompanion");
            File archive = new File(MobileBackup.active(privateRoot), "archive.json");
            if (!archive.isFile() || archive.length() <= FilesSupport.ARCHIVE_LIMIT) {
                return;
            }
            app.fileBridge().setOversizedArchive(archive);
            LinearLayout layout = new LinearLayout(app);
            layout.setOrientation(LinearLayout.VERTICAL);
            ((ViewGroup) message.getParent()).removeView(message);
            app.setContentView(layout);
            layout.addView(message);
            message.setText("旧版资料超过当前可安全打开的容量。请先导出原件，整理至 100 MiB 内，再导入恢复副本。原件将保留。");
            Button save = new Button(app);
            save.setText("导出旧版原件");
            save.setOnClickListener(v -> app.fileBridge().launchOversizedRecovery(true));
            layout.addView(save);
            Button load = new Button(app);
            load.setText("导入整理后的副本");
            load.setOnClickListener(v -> app.fileBridge().launchOversizedRecovery(false));
            layout.addView(load);
        } catch (Exception e) {
            app.notice(MainActivity.cleanError(e));
        }
    }

    static void destroyHost(MainActivity app) {
        if (app.bridgeDispatcher != null) {
            app.bridgeDispatcher.shutdownNow();
        }
        if (app.memoryIndex != null) {
            app.memoryIndex.closeAsync();
        }
        AndroidChatStoreHostBridge.closeAsync(app);
        if (app.fileBridge != null) {
            app.fileBridge.close();
        }
        if (app.archiveCoordinator != null) {
            app.archiveCoordinator.close();
        }
        if (app.thermalGuard != null) {
            app.thermalGuard.close();
        }
        if (app.recoveryHost != null) {
            app.recoveryHost.close();
        }
        app.interactionQueue.shutdownNow();
        for (CompletableFuture<Void> f : app.acknowledgements.values()) {
            f.cancel(true);
        }
        if (app.taptic != null) {
            app.taptic.close();
        }
        if (app.conversation != null) {
            app.conversation.close();
        }
        if (app.ar != null) {
            app.ar.close();
        }
        if (app.sensors != null) {
            app.sensors.close();
        }
        if (app.homeOrigin != null) {
            app.homeOrigin.clearCache();
        }
        if (app.network != null) {
            app.network.cancelAll();
        }
        if (app.streamingTts != null) {
            app.streamingTts.close();
        }
        if (app.speech != null) {
            app.speech.close();
        }
        if (app.discovery != null) {
            app.discovery.close();
        }
        if (app.rooms != null) {
            app.rooms.close();
        }
        app.stopService(new Intent(app, RoomHostService.class));
        for (WebView w : app.surfaceViews().values()) {
            WebViewRecoveryHost.detachAndDestroy(w);
        }
        app.surfaceViews().clear();
        app.io.shutdownNow();
        app.streams.shutdownNow();
        app.ttsPool.shutdownNow();
    }

    private static void onArchiveReady(MainActivity app, ArchiveUiSnapshot snap) {
        cacheTtsEnabled(app, snap.ttsEnabled);
        refreshTtsButton(app);
        if ("chat".equals(app.activeSurface()) && app.isSurfaceMounted("chat")) {
            app.script("chat", "window.QibanNative?.receive(" + snap.globalPromptSyncJson() + ")");
        }
    }

    static JSONObject startPhoneHost(MainActivity app, JSONObject body) throws Exception {
        if (app.isSuspendedState()) {
            throw new IOException("请保持 App 前台开房。");
        }
        String source;
        try (InputStream in = app.getAssets().open("game/room-runtime.js")) {
            source = new String(FilesSupportBytes.read(in, 2 * 1024 * 1024), StandardCharsets.UTF_8);
        }
        JSONObject result = app.rooms.start(source, body.getJSONObject("input"));
        app.runOnUiThread(() -> {
            if (app.isDestroyedState() || app.isSuspendedState()) {
                return;
            }
            try {
                app.startForegroundService(new Intent(app, RoomHostService.class));
            } catch (RuntimeException ignored) {
                return;
            }
            app.discovery.advertise(result.optJSONObject("hostInfo"));
            app.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        return result;
    }

    private static void cacheTtsEnabled(MainActivity app, boolean enabled) {
        app.getPreferences(0).edit().putBoolean(PREF_TTS_ENABLED_CACHE, enabled).apply();
    }
}
