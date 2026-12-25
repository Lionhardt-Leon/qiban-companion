package com.qiban.companion;

import android.widget.TextView;
import java.io.File;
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
                    app.store = loaded;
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
        app.offerArchiveRecovery(failure);
    }

    private static void onArchiveReady(MainActivity app, ArchiveUiSnapshot snap) {
        cacheTtsEnabled(app, snap.ttsEnabled);
        refreshTtsButton(app);
        if ("chat".equals(app.activeSurface()) && app.isSurfaceMounted("chat")) {
            app.script("chat", "window.QibanNative?.receive(" + snap.globalPromptSyncJson() + ")");
        }
    }

    private static void cacheTtsEnabled(MainActivity app, boolean enabled) {
        app.getPreferences(0).edit().putBoolean(PREF_TTS_ENABLED_CACHE, enabled).apply();
    }
}
