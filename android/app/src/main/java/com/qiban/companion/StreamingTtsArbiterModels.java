package com.qiban.companion;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.Iterator;
import java.util.List;
import java.util.Objects;

/**
 * Pure-JVM value models, turn state, and collection helpers for {@link StreamingTtsArbiter}.
 * Zero I/O, zero {@code android.*} imports.
 */
final class StreamingTtsArbiterModels {
    private StreamingTtsArbiterModels() {}

    record PendingChunk(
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
    ) {
        PendingChunk withEpoch(long nextEpoch) {
            return new PendingChunk(
                    turnId, speakerId, chunkIndex, text, language,
                    speed, emotion, actingIntensity, nextEpoch, firstChunkOfTurn
            );
        }

        StreamingTtsContract.SynthRequest toSynthRequest() {
            return new StreamingTtsContract.SynthRequest(
                    turnId, speakerId, chunkIndex, text, language,
                    speed, emotion, actingIntensity, generationEpoch, firstChunkOfTurn
            );
        }
    }

    record SynthWork(
            StreamingTtsContract.SynthRequest request,
            StreamingTtsContract.CancellationFlag flag
    ) {}

    record BargeInEffect(
            long newEpoch,
            String interruptedTurnId,
            List<StreamingTtsContract.CancellationFlag> cancelledFlags,
            boolean hadActivePlayback,
            boolean hadActiveWork
    ) {}

    record BargeInResult(boolean idle, double cancelMs, long generationEpoch) {}

    record StartTurnResult(long epoch, BargeInEffect preemption) {}

    record CancelTurnEffect(
            boolean matched,
            boolean wasPlayingTurn,
            long newEpoch,
            List<StreamingTtsContract.CancellationFlag> cancelledFlags
    ) {}

    record PlaybackStartInfo(double ttfaMs, int firstChunkChars, String speakerId) {}

    record ChunkFinishResult(
            boolean turnCompleted,
            String turnId,
            String speakerId,
            int totalChunks,
            long generationEpoch,
            boolean hasMoreWork
    ) {}

    static final class TurnState {
        final String turnId;
        final String speakerId;
        final StreamingTtsContract.Priority priority;
        final String language;
        final float speed;
        final String emotion;
        final String actingIntensity;
        final long createdNanos;
        long activeSinceNanos;
        final StreamingTtsClauseSplitter splitter;
        final Deque<PendingChunk> pendingChunks = new ArrayDeque<>();

        long generationEpoch;
        boolean inputFinished = false;
        int nextChunkIndex = 0;
        int inFlightSynthCount = 0;
        int readyCount = 0;
        int playedCount = 0;
        boolean startedPlayback = false;
        int firstChunkChars = 0;
        boolean cancelled = false;

        TurnState(
                String turnId,
                String speakerId,
                StreamingTtsContract.Priority priority,
                String language,
                float speed,
                String emotion,
                String actingIntensity,
                long generationEpoch,
                long createdNanos,
                long activeSinceNanos,
                StreamingTtsClauseSplitter splitter
        ) {
            this.turnId = turnId;
            this.speakerId = speakerId;
            this.priority = priority;
            this.language = language;
            this.speed = speed;
            this.emotion = emotion;
            this.actingIntensity = actingIntensity;
            this.generationEpoch = generationEpoch;
            this.createdNanos = createdNanos;
            this.activeSinceNanos = activeSinceNanos;
            this.splitter = splitter;
        }

        boolean isFullyDrained(String playingTurnId) {
            return inputFinished
                    && pendingChunks.isEmpty()
                    && inFlightSynthCount == 0
                    && readyCount == 0
                    && !turnId.equals(playingTurnId);
        }

        List<PendingChunk> enqueuePieces(List<String> pieces) {
            if (pieces.isEmpty()) {
                return List.of();
            }
            List<PendingChunk> added = new ArrayList<>(pieces.size());
            for (String piece : pieces) {
                int chunkIndex = nextChunkIndex++;
                boolean isFirst = (chunkIndex == 0);
                if (isFirst) {
                    firstChunkChars = StreamingTtsClauseSplitter.effectiveCharCount(piece);
                }
                PendingChunk item = new PendingChunk(
                        turnId, speakerId, chunkIndex, piece, language,
                        speed, emotion, actingIntensity, generationEpoch, isFirst
                );
                pendingChunks.addLast(item);
                added.add(item);
            }
            return added;
        }

        void restampEpoch(long nextEpoch) {
            generationEpoch = nextEpoch;
            if (pendingChunks.isEmpty()) {
                return;
            }
            List<PendingChunk> updated = new ArrayList<>(pendingChunks.size());
            for (PendingChunk item : pendingChunks) {
                updated.add(item.withEpoch(nextEpoch));
            }
            pendingChunks.clear();
            pendingChunks.addAll(updated);
        }
    }

    static TurnState createTurn(
            String turnId, String speakerId, StreamingTtsContract.Priority priority,
            String language, float speed, String emotion, String actingIntensity,
            long epoch, long nowNanos, boolean isImmediateHead,
            StreamingTtsClauseSplitter.SplitConfig splitConfig
    ) {
        return new TurnState(
                turnId,
                speakerId == null ? "" : speakerId,
                priority,
                safeDefault(language, "zh"),
                speed,
                safeDefault(emotion, "neutral"),
                safeDefault(actingIntensity, "delicate"),
                epoch,
                nowNanos,
                isImmediateHead ? nowNanos : -1L,
                new StreamingTtsClauseSplitter(splitConfig)
        );
    }

    static TurnState findActiveMutableTurn(List<TurnState> turns, String turnId) {
        for (TurnState turn : turns) {
            if (Objects.equals(turn.turnId, turnId) && !turn.cancelled && !turn.inputFinished) {
                return turn;
            }
        }
        return null;
    }

    static TurnState findNonCancelledTurn(List<TurnState> turns, String turnId) {
        for (TurnState turn : turns) {
            if (Objects.equals(turn.turnId, turnId) && !turn.cancelled) {
                return turn;
            }
        }
        return null;
    }

    static TurnState findTurnById(List<TurnState> turns, String turnId) {
        for (TurnState turn : turns) {
            if (Objects.equals(turn.turnId, turnId)) {
                return turn;
            }
        }
        return null;
    }

    static int findTurnIndexById(List<TurnState> turns, String turnId) {
        for (int i = 0; i < turns.size(); i++) {
            if (Objects.equals(turns.get(i).turnId, turnId)) {
                return i;
            }
        }
        return -1;
    }

    static void promoteHeadIfNeeded(List<TurnState> turns, long nowNanos) {
        if (!turns.isEmpty() && turns.get(0).activeSinceNanos < 0L) {
            turns.get(0).activeSinceNanos = nowNanos;
        }
    }

    static void pruneDrainedTurns(List<TurnState> turns, String playingTurnId, long nowNanos) {
        Iterator<TurnState> it = turns.iterator();
        while (it.hasNext()) {
            if (it.next().isFullyDrained(playingTurnId)) {
                it.remove();
            }
        }
        promoteHeadIfNeeded(turns, nowNanos);
    }

    static void restampAll(
            List<TurnState> turns,
            List<StreamingTtsContract.PcmChunk> readyChunks,
            long nextEpoch
    ) {
        for (TurnState turn : turns) {
            turn.restampEpoch(nextEpoch);
        }
        for (int i = 0; i < readyChunks.size(); i++) {
            readyChunks.set(i, readyChunks.get(i).withEpoch(nextEpoch));
        }
    }

    static void cancelFlagsOutsideLock(List<StreamingTtsContract.CancellationFlag> flags) {
        if (flags == null || flags.isEmpty()) {
            return;
        }
        for (StreamingTtsContract.CancellationFlag flag : flags) {
            if (flag != null) {
                flag.cancel();
            }
        }
    }

    static StreamingTtsContract.PcmChunk pollReadyForTurn(
            List<StreamingTtsContract.PcmChunk> readyChunks,
            List<TurnState> turns,
            String headTurnId,
            long expectedEpoch
    ) {
        for (int i = 0; i < readyChunks.size(); i++) {
            StreamingTtsContract.PcmChunk candidate = readyChunks.get(i);
            if (headTurnId.equals(candidate.turnId()) && candidate.generationEpoch() == expectedEpoch) {
                readyChunks.remove(i);
                TurnState turn = findTurnById(turns, candidate.turnId());
                if (turn != null) {
                    turn.readyCount = Math.max(0, turn.readyCount - 1);
                }
                return candidate;
            }
        }
        return null;
    }

    static TurnState pickNextSynthTarget(List<TurnState> turns) {
        if (turns.isEmpty()) {
            return null;
        }
        TurnState head = turns.get(0);
        if (!head.pendingChunks.isEmpty()) {
            return head;
        }
        if (head.inputFinished && turns.size() >= 2 && !turns.get(1).pendingChunks.isEmpty()) {
            return turns.get(1);
        }
        return null;
    }

    static String safeDefault(String value, String fallback) {
        return (value == null || value.isEmpty()) ? fallback : value;
    }

    static void rebindInFlightToTurn(
            List<TurnState> turns,
            PendingChunk otherItem,
            long nextEpoch
    ) {
        if (otherItem == null) {
            return;
        }
        TurnState otherTurn = findTurnById(turns, otherItem.turnId());
        if (otherTurn != null) {
            otherTurn.inFlightSynthCount = Math.max(0, otherTurn.inFlightSynthCount - 1);
            otherTurn.pendingChunks.addFirst(otherItem.withEpoch(nextEpoch));
        }
    }

    static boolean matchesActiveSynth(PendingChunk active, StreamingTtsContract.SynthRequest req) {
        return active != null
                && Objects.equals(active.turnId(), req.turnId())
                && active.chunkIndex() == req.chunkIndex()
                && active.generationEpoch() == req.generationEpoch();
    }
}
