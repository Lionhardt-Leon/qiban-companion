package com.qiban.companion;

/**
 * Pure-JVM (zero {@code android.*}) audio-focus and headphone-disconnect policy
 * for KB audiobook playback. Thread-safe across WebMessage and main threads.
 */
final class AudiobookAudioFocusPolicy {
    enum FocusEvent {
        GAIN,
        LOSS,
        LOSS_TRANSIENT,
        LOSS_TRANSIENT_CAN_DUCK
    }

    enum Action {
        NONE,
        PAUSE,
        RESUME
    }

    private boolean pausedByTransientFocusLoss = false;
    private boolean awaitingTransientPauseAck = false;

    synchronized Action onFocusChange(FocusEvent event, boolean isCurrentlyPlaying) {
        if (event == null) {
            return Action.NONE;
        }
        switch (event) {
            case LOSS_TRANSIENT:
                if (isCurrentlyPlaying) {
                    pausedByTransientFocusLoss = true;
                    awaitingTransientPauseAck = true;
                    return Action.PAUSE;
                }
                return Action.NONE;
            case LOSS:
                pausedByTransientFocusLoss = false;
                awaitingTransientPauseAck = false;
                return isCurrentlyPlaying ? Action.PAUSE : Action.NONE;
            case LOSS_TRANSIENT_CAN_DUCK:
                return Action.NONE;
            case GAIN:
                if (pausedByTransientFocusLoss) {
                    pausedByTransientFocusLoss = false;
                    awaitingTransientPauseAck = false;
                    return Action.RESUME;
                }
                return Action.NONE;
            default:
                return Action.NONE;
        }
    }

    synchronized Action onBecomingNoisy(boolean isCurrentlyPlaying) {
        pausedByTransientFocusLoss = false;
        awaitingTransientPauseAck = false;
        return isCurrentlyPlaying ? Action.PAUSE : Action.NONE;
    }

    synchronized void onExternalPlaybackUpdate(boolean playing) {
        if (playing) {
            pausedByTransientFocusLoss = false;
            awaitingTransientPauseAck = false;
            return;
        }
        if (awaitingTransientPauseAck) {
            awaitingTransientPauseAck = false;
        } else {
            pausedByTransientFocusLoss = false;
        }
    }

    static boolean isResumableLoss(FocusEvent event) {
        return event == FocusEvent.LOSS_TRANSIENT;
    }

    synchronized boolean shouldSchedulePauseTimeout(boolean playing) {
        return !playing && !pausedByTransientFocusLoss;
    }

    synchronized boolean isPausedByTransientFocusLoss() {
        return pausedByTransientFocusLoss;
    }

    synchronized void reset() {
        pausedByTransientFocusLoss = false;
        awaitingTransientPauseAck = false;
    }
}
