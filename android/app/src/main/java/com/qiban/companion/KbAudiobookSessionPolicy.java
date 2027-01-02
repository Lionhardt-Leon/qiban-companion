package com.qiban.companion;

import java.util.Locale;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) state machine and command policy for Wave 5D-2
 * portable KB audiobook lock-screen metadata & headphone remote controls.
 */
final class KbAudiobookSessionPolicy {
    static final String CMD_UPDATE = "kbAudiobookUpdateNowPlaying";
    static final String CMD_CLEAR = "kbAudiobookClearNowPlaying";
    static final long DEFAULT_PAUSE_TIMEOUT_MS = 60_000L;

    static final Set<String> COMMANDS = Set.of(CMD_UPDATE, CMD_CLEAR);
    static final Set<String> ALLOWED_ACTIONS = Set.of(
            "play", "pause", "togglePlayPause", "next", "previous", "stop"
    );

    record Snapshot(
            boolean active,
            boolean playing,
            String bookTitle,
            String chapterTitle,
            int chapterIndex,
            int chapterCount,
            float playbackRate,
            long pausedAtMs
    ) {
        JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("ok", true);
                obj.put("active", active);
                obj.put("isPlaying", playing);
                obj.put("bookTitle", bookTitle);
                obj.put("chapterTitle", chapterTitle);
                obj.put("chapterIndex", chapterIndex);
                obj.put("chapterCount", chapterCount);
            } catch (JSONException ignored) {
            }
            return obj;
        }
    }

    private boolean active = false;
    private boolean playing = false;
    private String bookTitle = "";
    private String chapterTitle = "";
    private int chapterIndex = 0;
    private int chapterCount = 0;
    private long pausedAtMs = 0L;

    static boolean handlesCommand(String command) {
        return command != null && COMMANDS.contains(command);
    }

    static boolean shouldInterruptOnCommand(String command, JSONObject body) {
        if ("speak".equals(command) || "stopSpeech".equals(command)) {
            return body == null || !body.optBoolean("keepAudiobookSession", false);
        }
        return "voiceCall".equals(command) && body != null && body.optBoolean("enabled");
    }

    static boolean isPassiveBackgroundStopSpeech(String command, JSONObject body) {
        return "stopSpeech".equals(command) && body != null && body.optBoolean("passiveBackground", false);
    }

    static boolean shouldInterruptOnCommand(String command, JSONObject body, boolean keepSessionInBackground) {
        return shouldInterruptOnCommand(command, body)
                && !(isPassiveBackgroundStopSpeech(command, body) && keepSessionInBackground);
    }

    static String normalizeAction(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        if (ALLOWED_ACTIONS.contains(trimmed)) {
            return trimmed;
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        return switch (lower) {
            case "play" -> "play";
            case "pause" -> "pause";
            case "toggle", "toggleplaypause", "play_pause" -> "togglePlayPause";
            case "next", "skip_to_next" -> "next";
            case "prev", "previous", "skip_to_previous" -> "previous";
            case "stop" -> "stop";
            default -> "";
        };
    }

    static String buildRemoteCommandScript(String rawAction) {
        String action = normalizeAction(rawAction);
        if (action.isEmpty()) {
            return "";
        }
        return "window.QibanNative?.onAudiobookRemoteCommand?.(" + JSONObject.quote(action) + ");";
    }

    synchronized Snapshot updateNowPlaying(JSONObject body, long nowMs) {
        String rawBook = body != null ? body.optString("bookTitle", "") : "";
        String rawChapter = body != null ? body.optString("chapterTitle", "") : "";
        int idx = body != null ? Math.max(0, body.optInt("chapterIndex", 0)) : 0;
        int count = body != null ? Math.max(0, body.optInt("chapterCount", 0)) : 0;
        boolean nextPlaying = body != null && body.optBoolean("isPlaying", false);

        String cleanBook = trim(rawBook, 120);
        String cleanChapter = trim(rawChapter, 160);
        this.bookTitle = cleanBook.isEmpty() ? "知识库听书" : cleanBook;
        this.chapterTitle = cleanChapter.isEmpty() ? ("第 " + Math.max(1, idx) + " 章") : cleanChapter;
        this.chapterIndex = idx;
        this.chapterCount = count;
        this.active = true;
        this.playing = nextPlaying;
        this.pausedAtMs = nextPlaying ? 0L : Math.max(1L, nowMs);
        return snapshotLocked();
    }

    synchronized void markPaused(long nowMs) {
        if (!active) {
            return;
        }
        this.playing = false;
        this.pausedAtMs = Math.max(1L, nowMs);
    }

    synchronized Snapshot clear(String reason) {
        this.active = false;
        this.playing = false;
        this.bookTitle = "";
        this.chapterTitle = "";
        this.chapterIndex = 0;
        this.chapterCount = 0;
        this.pausedAtMs = 0L;
        return snapshotLocked();
    }

    synchronized boolean isAudiobookPlaying() {
        return active && playing;
    }

    synchronized boolean isSessionActive() {
        return active;
    }

    synchronized boolean isPauseTimeoutElapsed(long nowMs, long timeoutMs) {
        if (!active || playing || pausedAtMs <= 0L) {
            return false;
        }
        return nowMs - pausedAtMs >= Math.max(100L, timeoutMs);
    }

    synchronized Snapshot snapshot() {
        return snapshotLocked();
    }

    private Snapshot snapshotLocked() {
        return new Snapshot(
                active,
                playing,
                bookTitle,
                chapterTitle,
                chapterIndex,
                chapterCount,
                playing ? 1.0f : 0.0f,
                pausedAtMs
        );
    }

    private static String trim(String raw, int maxLen) {
        if (raw == null) {
            return "";
        }
        String clean = raw.trim();
        return clean.length() <= maxLen ? clean : clean.substring(0, maxLen);
    }
}
