package com.qiban.companion;

import android.content.Intent;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import java.util.Collections;
import java.util.Map;
import java.util.WeakHashMap;
import org.json.JSONObject;

/**
 * Lightweight Android system {@link MediaSession} bridge (zero AndroidX Media3 AARs)
 * synchronizing KB audiobook lock-screen metadata, headphone remote controls, pause-idle
 * auto-release, and immediate teardown on stop / voice call / companion speech interruption.
 */
final class AndroidAudiobookSessionBridge {
    private static final Map<MainActivity, AndroidAudiobookSessionBridge> ATTACHED =
            Collections.synchronizedMap(new WeakHashMap<>());
    private static final long SUPPORTED_ACTIONS = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_STOP;

    private final MainActivity app;
    private final KbAudiobookSessionPolicy policy = new KbAudiobookSessionPolicy();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final java.util.concurrent.atomic.AtomicLong sessionEpoch = new java.util.concurrent.atomic.AtomicLong();
    private MediaSession session = null;
    private Runnable pauseTimeoutTask = null;

    private AndroidAudiobookSessionBridge(MainActivity app) {
        this.app = app;
    }

    static AndroidAudiobookSessionBridge attach(MainActivity app) {
        if (app == null) return null;
        AndroidAudiobookSessionBridge bridge = new AndroidAudiobookSessionBridge(app);
        AndroidAudiobookSessionBridge prev = ATTACHED.put(app, bridge);
        if (prev != null) prev.releaseInternal();
        return bridge;
    }

    static boolean isAudiobookPlaying(MainActivity app) {
        AndroidAudiobookSessionBridge bridge = (app == null || app.isDestroyedState()) ? null : ATTACHED.get(app);
        return bridge != null && bridge.policy.isAudiobookPlaying();
    }

    static boolean prepareBackgroundStop(MainActivity app) {
        if (isAudiobookPlaying(app)) return true;
        clearOnInterruption(app, "background_stop");
        if (app != null && app.speech != null) app.speech.stop();
        return false;
    }

    static void onCommandInterrupt(MainActivity app, String command, JSONObject body) {
        if ("speak".equals(command) || "stopSpeech".equals(command)
                || ("voiceCall".equals(command) && body != null && body.optBoolean("enabled"))) {
            clearOnInterruption(app, command);
        }
    }

    static void clearOnInterruption(MainActivity app, String reason) {
        AndroidAudiobookSessionBridge bridge = app == null ? null : ATTACHED.get(app);
        if (bridge != null && bridge.policy.isSessionActive()) bridge.clearSession(reason);
    }

    static void release(MainActivity app) {
        AndroidAudiobookSessionBridge bridge = app == null ? null : ATTACHED.remove(app);
        if (bridge != null) bridge.releaseInternal();
    }

    static JSONObject handleCommand(MainActivity app, String command, JSONObject body) {
        AndroidAudiobookSessionBridge bridge = (app == null || app.isDestroyedState()) ? null : ATTACHED.get(app);
        if (bridge == null) return MainActivity.json("ok", false, "error", "audiobook session unavailable");
        if (KbAudiobookSessionPolicy.CMD_UPDATE.equals(command)) {
            KbAudiobookSessionPolicy.Snapshot snap = bridge.policy.updateNowPlaying(body, System.currentTimeMillis());
            bridge.applySnapshotOnMain(snap);
            return snap.toJson();
        }
        if (KbAudiobookSessionPolicy.CMD_CLEAR.equals(command)) {
            String reason = body != null ? body.optString("reason", "explicit_clear") : "explicit_clear";
            return bridge.clearSession(reason).toJson();
        }
        return MainActivity.json("ok", false, "error", "unsupported audiobook command");
    }

    private KbAudiobookSessionPolicy.Snapshot clearSession(String reason) {
        sessionEpoch.incrementAndGet();
        KbAudiobookSessionPolicy.Snapshot snap = policy.clear(reason);
        mainHandler.post(this::releaseSessionOnMain);
        return snap;
    }

    private void releaseInternal() {
        sessionEpoch.incrementAndGet();
        policy.clear("release");
        mainHandler.post(this::releaseSessionOnMain);
    }

    private void applySnapshotOnMain(KbAudiobookSessionPolicy.Snapshot snap) {
        long epoch = sessionEpoch.incrementAndGet();
        mainHandler.post(() -> {
            if (app.isDestroyedState() || sessionEpoch.get() != epoch || !policy.isSessionActive()) {
                if (app.isDestroyedState() || !policy.isSessionActive()) {
                    releaseSessionOnMain();
                }
                return;
            }
            cancelPauseTimeoutOnMain();
            MediaSession active = ensureSessionOnMain();
            if (active == null) return;
            MediaMetadata.Builder meta = new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_ALBUM, snap.bookTitle())
                    .putString(MediaMetadata.METADATA_KEY_TITLE, snap.chapterTitle());
            if (snap.chapterIndex() > 0) meta.putLong(MediaMetadata.METADATA_KEY_TRACK_NUMBER, snap.chapterIndex());
            if (snap.chapterCount() > 0) meta.putLong(MediaMetadata.METADATA_KEY_NUM_TRACKS, snap.chapterCount());
            active.setMetadata(meta.build());
            int pbState = snap.playing() ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
            active.setPlaybackState(new PlaybackState.Builder()
                    .setActions(SUPPORTED_ACTIONS)
                    .setState(pbState, PlaybackState.PLAYBACK_POSITION_UNKNOWN, snap.playbackRate())
                    .build());
            active.setActive(true);
            if (!snap.playing()) {
                pauseTimeoutTask = () -> {
                    if (policy.isPauseTimeoutElapsed(System.currentTimeMillis(),
                            KbAudiobookSessionPolicy.DEFAULT_PAUSE_TIMEOUT_MS)) {
                        policy.clear("pause_timeout");
                        releaseSessionOnMain();
                    }
                };
                mainHandler.postDelayed(pauseTimeoutTask, KbAudiobookSessionPolicy.DEFAULT_PAUSE_TIMEOUT_MS);
            }
        });
    }

    private MediaSession ensureSessionOnMain() {
        if (session != null) return session;
        try {
            MediaSession created = new MediaSession(app, "QibanKbAudiobook");
            created.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { dispatchRemote("play"); }
                @Override public void onPause() { dispatchRemote("pause"); }
                @Override public void onSkipToNext() { dispatchRemote("next"); }
                @Override public void onSkipToPrevious() { dispatchRemote("previous"); }
                @Override public void onStop() { dispatchRemote("stop"); }

                @Override
                public boolean onMediaButtonEvent(Intent intent) {
                    KeyEvent ev = extractKeyEvent(intent);
                    if (ev != null && ev.getAction() == KeyEvent.ACTION_DOWN && ev.getRepeatCount() == 0) {
                        String action = mapKeyCode(ev.getKeyCode());
                        if (!action.isEmpty()) {
                            dispatchRemote(action);
                            return true;
                        }
                    }
                    return super.onMediaButtonEvent(intent);
                }
            });
            session = created;
            return created;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private void releaseSessionOnMain() {
        cancelPauseTimeoutOnMain();
        MediaSession current = session;
        session = null;
        if (current == null) return;
        try {
            current.setPlaybackState(new PlaybackState.Builder().setState(PlaybackState.STATE_STOPPED, 0L, 0.0f).build());
            current.setActive(false);
            current.release();
        } catch (Throwable ignored) {
        }
    }

    private void cancelPauseTimeoutOnMain() {
        if (pauseTimeoutTask != null) {
            mainHandler.removeCallbacks(pauseTimeoutTask);
            pauseTimeoutTask = null;
        }
    }

    private void dispatchRemote(String action) {
        if (app.isDestroyedState() || !policy.isSessionActive()) return;
        String script = KbAudiobookSessionPolicy.buildRemoteCommandScript(action);
        if (!script.isEmpty()) app.script("chat", script);
    }

    @SuppressWarnings("deprecation")
    private static KeyEvent extractKeyEvent(Intent intent) {
        if (intent == null) return null;
        return Build.VERSION.SDK_INT >= 33
                ? intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent.class)
                : intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
    }

    private static String mapKeyCode(int keyCode) {
        return switch (keyCode) {
            case KeyEvent.KEYCODE_HEADSETHOOK, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "togglePlayPause";
            case KeyEvent.KEYCODE_MEDIA_PLAY -> "play";
            case KeyEvent.KEYCODE_MEDIA_PAUSE -> "pause";
            case KeyEvent.KEYCODE_MEDIA_NEXT -> "next";
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "previous";
            case KeyEvent.KEYCODE_MEDIA_STOP -> "stop";
            default -> "";
        };
    }
}
