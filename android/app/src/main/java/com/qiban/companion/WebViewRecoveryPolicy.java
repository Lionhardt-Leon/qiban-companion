package com.qiban.companion;

import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Deque;

/**
 * Pure-JVM deterministic state machine governing Android WebView render-process recovery.
 * Symmetrical with iOS WebContentRecoveryState: handles both renderer crashes (didCrash == true)
 * and Android LMK background/foreground kills (didCrash == false) without infinite reload loops.
 */
final class WebViewRecoveryPolicy {
    static final int DEFAULT_MAX_FOREGROUND_RELOADS = 3;
    static final long DEFAULT_WINDOW_MS = 60_000L;
    static final long DEFAULT_STABLE_RESET_MS = 20_000L;
    static final long[] DEFAULT_BACKOFF_DELAYS_MS = new long[]{400L, 1_500L, 4_000L};

    enum ActionKind {
        NONE,
        DEFER_UNTIL_FOREGROUND,
        RELOAD_AFTER,
        EXHAUSTED
    }

    static final class Action {
        final ActionKind kind;
        final long delayMs;
        final int attempt;
        final int maxAttempts;
        final boolean didCrash;

        private Action(ActionKind kind, long delayMs, int attempt, int maxAttempts, boolean didCrash) {
            this.kind = kind;
            this.delayMs = delayMs;
            this.attempt = attempt;
            this.maxAttempts = maxAttempts;
            this.didCrash = didCrash;
        }

        static Action none() {
            return new Action(ActionKind.NONE, 0L, 0, 0, false);
        }

        static Action deferUntilForeground(boolean didCrash) {
            return new Action(ActionKind.DEFER_UNTIL_FOREGROUND, 0L, 0, 0, didCrash);
        }

        static Action reloadAfter(long delayMs, int attempt, int maxAttempts, boolean didCrash) {
            return new Action(ActionKind.RELOAD_AFTER, delayMs, attempt, maxAttempts, didCrash);
        }

        static Action exhausted(int attempts, int maxAttempts, boolean didCrash) {
            return new Action(ActionKind.EXHAUSTED, 0L, attempts, maxAttempts, didCrash);
        }
    }

    private final int maxForegroundReloads;
    private final long windowMs;
    private final long[] backoffDelaysMs;
    private final long stableResetMs;

    private final Deque<Long> recentReloadTimestamps = new ArrayDeque<>();
    private boolean needsReloadOnForeground = false;
    private boolean exhausted = false;
    private long lastReadyAtMs = -1L;

    private int totalTerminations = 0;
    private int lmkTerminations = 0;
    private int crashTerminations = 0;
    private boolean lastDidCrash = false;
    private long lastTerminatedAtMs = -1L;

    WebViewRecoveryPolicy() {
        this(DEFAULT_MAX_FOREGROUND_RELOADS, DEFAULT_WINDOW_MS, DEFAULT_BACKOFF_DELAYS_MS, DEFAULT_STABLE_RESET_MS);
    }

    WebViewRecoveryPolicy(int maxForegroundReloads, long windowMs, long[] backoffDelaysMs, long stableResetMs) {
        this.maxForegroundReloads = Math.max(1, maxForegroundReloads);
        this.windowMs = Math.max(1_000L, windowMs);
        this.backoffDelaysMs = (backoffDelaysMs == null || backoffDelaysMs.length == 0)
                ? new long[]{500L}
                : Arrays.copyOf(backoffDelaysMs, backoffDelaysMs.length);
        this.stableResetMs = Math.max(0L, stableResetMs);
    }

    synchronized Action handleRenderProcessGone(boolean isForegroundVisible, boolean didCrash, long nowMs) {
        totalTerminations++;
        if (didCrash) {
            crashTerminations++;
        } else {
            lmkTerminations++;
        }
        lastDidCrash = didCrash;
        lastTerminatedAtMs = nowMs;

        pruneHistory(nowMs);
        lastReadyAtMs = -1L;
        if (!isForegroundVisible) {
            needsReloadOnForeground = true;
            return Action.deferUntilForeground(didCrash);
        }
        needsReloadOnForeground = false;
        return recordReloadAttempt(nowMs, true, didCrash);
    }

    synchronized Action handleBecameForeground(long nowMs) {
        if (!needsReloadOnForeground) {
            return Action.none();
        }
        needsReloadOnForeground = false;
        pruneHistory(nowMs);
        return recordReloadAttempt(nowMs, false, lastDidCrash);
    }

    synchronized void markReady(long nowMs) {
        needsReloadOnForeground = false;
        exhausted = false;
        lastReadyAtMs = nowMs;
    }

    synchronized void markHidden(boolean hadPendingScheduledReload) {
        if (hadPendingScheduledReload) {
            needsReloadOnForeground = true;
        }
    }

    synchronized void reset() {
        needsReloadOnForeground = false;
        recentReloadTimestamps.clear();
        exhausted = false;
        lastReadyAtMs = -1L;
    }

    synchronized boolean needsReloadOnForeground() {
        return needsReloadOnForeground;
    }

    synchronized boolean isExhausted() {
        return exhausted;
    }

    synchronized int recentAttemptCount() {
        return recentReloadTimestamps.size();
    }

    synchronized int totalTerminations() {
        return totalTerminations;
    }

    synchronized int lmkTerminations() {
        return lmkTerminations;
    }

    synchronized int crashTerminations() {
        return crashTerminations;
    }

    synchronized boolean lastDidCrash() {
        return lastDidCrash;
    }

    synchronized long lastTerminatedAtMs() {
        return lastTerminatedAtMs;
    }

    private void pruneHistory(long nowMs) {
        if (lastReadyAtMs >= 0L && nowMs - lastReadyAtMs >= stableResetMs) {
            recentReloadTimestamps.clear();
            exhausted = false;
            lastReadyAtMs = -1L;
            return;
        }
        long cutoff = nowMs - windowMs;
        while (!recentReloadTimestamps.isEmpty() && recentReloadTimestamps.peekFirst() < cutoff) {
            recentReloadTimestamps.removeFirst();
        }
        if (recentReloadTimestamps.size() < maxForegroundReloads) {
            exhausted = false;
        }
    }

    private Action recordReloadAttempt(long nowMs, boolean useBackoff, boolean didCrash) {
        if (recentReloadTimestamps.size() >= maxForegroundReloads) {
            exhausted = true;
            return Action.exhausted(recentReloadTimestamps.size(), maxForegroundReloads, didCrash);
        }
        recentReloadTimestamps.addLast(nowMs);
        int attempt = recentReloadTimestamps.size();
        exhausted = false;
        long delayMs = 0L;
        if (useBackoff) {
            int idx = Math.min(Math.max(0, attempt - 1), backoffDelaysMs.length - 1);
            delayMs = Math.max(0L, backoffDelaysMs[idx]);
        }
        return Action.reloadAfter(delayMs, attempt, maxForegroundReloads, didCrash);
    }
}
