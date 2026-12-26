package com.qiban.companion;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.LongConsumer;

/**
 * Frozen cross-platform protocol contract for streaming TTS &amp; multi-speaker floor arbitration.
 * Schema: {@code qiban-stream-tts/1} (1:1 symmetric with iOS Slice 3-1).
 * Strictly pure JVM (zero {@code android.*} imports).
 */
final class StreamingTtsContract {
    static final String SCHEMA = "qiban-stream-tts/1";
    static final int MAX_PRE_SYNTH_BUFFER_DEPTH = 2;
    static final int LOOKAHEAD_CHUNKS = 1;
    static final int DEFAULT_FADE_OUT_MS = 20;
    static final int DEFAULT_EDGE_SMOOTH_MS = 5;
    static final int CANONICAL_SAMPLE_RATE = 32000;
    static final int COLD_START_LEAD_SILENCE_MS = 20;

    static final Set<String> COMMAND_NAMES = Set.of(
            "streamStart",
            "streamAppend",
            "streamFinish",
            "streamCancel",
            "bargeIn",
            "enqueueSpeakerTurn"
    );

    private StreamingTtsContract() {}

    static double round1(double value) {
        if (!Double.isFinite(value)) {
            return 0.0;
        }
        return Math.round(value * 10.0) / 10.0;
    }

    enum Priority {
        PREVIEW(1, "preview"),
        GROUP_TURN(2, "groupTurn"),
        USER_REPLY(3, "userReply");

        final int rank;
        final String wireName;

        Priority(int rank, String wireName) {
            this.rank = rank;
            this.wireName = wireName;
        }

        boolean isHigherThan(Priority other) {
            return other != null && this.rank > other.rank;
        }

        static Priority parse(String raw) {
            if (raw == null) {
                return USER_REPLY;
            }
            String key = raw.trim().toLowerCase(Locale.ROOT);
            return switch (key) {
                case "userreply", "user_reply", "reply" -> USER_REPLY;
                case "groupturn", "group_turn", "group" -> GROUP_TURN;
                case "preview" -> PREVIEW;
                default -> USER_REPLY;
            };
        }
    }

    enum PipelineMode {
        STREAMING("streaming"),
        ONESHOT("oneshot");

        final String wireName;

        PipelineMode(String wireName) {
            this.wireName = wireName;
        }
    }

    enum InterruptReason {
        USER_BARGE_IN("user_barge_in"),
        CANCEL_TURN("cancel_turn"),
        PREEMPTED("preempted"),
        AUDIO_ROUTE_BLOCKED("audio_route_blocked"),
        AUDIO_SESSION_INTERRUPTED("audio_session_interrupted"),
        BACKGROUNDED("backgrounded"),
        MEMORY_WARNING("memory_warning"),
        EXPLICIT_STOP("explicit_stop");

        final String wireName;

        InterruptReason(String wireName) {
            this.wireName = wireName;
        }

        static InterruptReason parse(String raw) {
            if (raw == null) {
                return EXPLICIT_STOP;
            }
            String key = raw.trim().toLowerCase(Locale.ROOT);
            for (InterruptReason reason : values()) {
                if (reason.wireName.equals(key)) {
                    return reason;
                }
            }
            return switch (key) {
                case "bargein", "barge_in", "user" -> USER_BARGE_IN;
                case "cancel" -> CANCEL_TURN;
                case "route", "bluetooth", "headphones" -> AUDIO_ROUTE_BLOCKED;
                case "background" -> BACKGROUNDED;
                case "memory" -> MEMORY_WARNING;
                default -> EXPLICIT_STOP;
            };
        }
    }

    record SynthRequest(
            String turnId,
            String speakerId,
            int chunkIndex,
            String text,
            String language,
            float speed,
            String emotion,
            String actingIntensity,
            long generationEpoch,
            boolean firstChunkOfTurn
    ) {}

    record SynthOutput(
            float[] samples,
            int sampleRate,
            String diagnostics,
            double synthMs
    ) {}

    record PcmChunk(
            String turnId,
            String speakerId,
            int chunkIndex,
            String text,
            float[] samples,
            int sampleRate,
            long generationEpoch,
            boolean firstChunkOfTurn,
            boolean lastChunkOfTurn,
            double synthMs
    ) {
        PcmChunk withEpoch(long nextEpoch) {
            return new PcmChunk(
                    turnId,
                    speakerId,
                    chunkIndex,
                    text,
                    samples,
                    sampleRate,
                    nextEpoch,
                    firstChunkOfTurn,
                    lastChunkOfTurn,
                    synthMs
            );
        }
    }

    /**
     * Thread-safe cooperative cancellation token with leaf-lock listener registration.
     * Callbacks are always executed outside the internal lock to guarantee an acyclic lock DAG.
     */
    static final class CancellationFlag {
        private final AtomicBoolean cancelled = new AtomicBoolean(false);
        private final Object listenerLock = new Object();
        private List<Runnable> listeners = null;

        boolean isCancelled() {
            return cancelled.get();
        }

        void onCancel(Runnable listener) {
            if (listener == null) {
                return;
            }
            boolean runNow = false;
            synchronized (listenerLock) {
                if (cancelled.get()) {
                    runNow = true;
                } else {
                    if (listeners == null) {
                        listeners = new ArrayList<>(2);
                    }
                    listeners.add(listener);
                }
            }
            if (runNow) {
                runQuietly(listener);
            }
        }

        void cancel() {
            if (!cancelled.compareAndSet(false, true)) {
                return;
            }
            List<Runnable> toRun;
            synchronized (listenerLock) {
                toRun = listeners;
                listeners = null;
            }
            if (toRun != null) {
                for (Runnable listener : toRun) {
                    runQuietly(listener);
                }
            }
        }

        void check() throws InterruptedException {
            if (cancelled.get() || Thread.currentThread().isInterrupted()) {
                throw new InterruptedException("朗读已停止。");
            }
        }

        private static void runQuietly(Runnable task) {
            try {
                task.run();
            } catch (RuntimeException ignored) {
            }
        }
    }

    interface Synthesizer {
        SynthOutput synthesizeChunk(SynthRequest request, CancellationFlag cancellation) throws Exception;
    }

    interface PcmPlayer {
        boolean isPlaying();
        void updateBluetoothOnly(boolean enabled);
        void updateVolume(float volume);
        boolean playChunk(PcmChunk chunk, LongConsumer onStartedNanos);
        double fadeOutAndStop(int fadeMs, InterruptReason reason);
    }

    interface TelemetrySink {
        void recordPlaybackStarted(double ttfaMs, int firstChunkChars, PipelineMode mode);
        void recordTurnFinished(int chunkCount, PipelineMode mode);
        void recordBargeIn(double cancelMs);
        void recordOneshotSynthesis(double elapsedMs, int chunkCount);
    }
}
