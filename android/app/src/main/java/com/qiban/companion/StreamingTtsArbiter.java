package com.qiban.companion;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.function.LongSupplier;

/**
 * Pure-JVM leaf-locked state machine for streaming TTS turn queuing, multi-speaker floor arbitration,
 * Lookahead=1 bounded pre-synthesis ({@code readyChunks + playing <= 2}), cross-speaker pre-synthesis,
 * and monotonic {@code generationEpoch} barge-in cancellation.
 * 1:1 symmetric with iOS {@code StreamingTtsArbiter.swift}. Zero {@code android.*} imports.
 */
final class StreamingTtsArbiter {
    private final Object lock = new Object();
    private final StreamingTtsClauseSplitter.SplitConfig splitConfig;
    private final int maxBufferedChunks;
    private final LongSupplier nanoClock;

    private long generationEpoch = 0L;
    private final List<StreamingTtsArbiterModels.TurnState> turns = new ArrayList<>();
    private final List<StreamingTtsContract.PcmChunk> readyChunks = new ArrayList<>();
    private StreamingTtsArbiterModels.PendingChunk activeSynthItem = null;
    private StreamingTtsContract.CancellationFlag activeSynthFlag = null;
    private String playingTurnId = null;
    private Integer playingChunkIndex = null;

    StreamingTtsArbiter() {
        this(StreamingTtsClauseSplitter.SplitConfig.DEFAULT, StreamingTtsContract.MAX_PRE_SYNTH_BUFFER_DEPTH, System::nanoTime);
    }

    StreamingTtsArbiter(StreamingTtsClauseSplitter.SplitConfig splitConfig, int maxBufferedChunks, LongSupplier nanoClock) {
        this.splitConfig = splitConfig == null ? StreamingTtsClauseSplitter.SplitConfig.DEFAULT : splitConfig;
        this.maxBufferedChunks = Math.max(1, Math.min(StreamingTtsContract.MAX_PRE_SYNTH_BUFFER_DEPTH, maxBufferedChunks));
        this.nanoClock = nanoClock == null ? System::nanoTime : nanoClock;
    }

    long currentEpoch() {
        synchronized (lock) {
            return generationEpoch;
        }
    }

    boolean isEpochCurrent(long epoch) {
        synchronized (lock) {
            return epoch == generationEpoch;
        }
    }

    int readyBufferCount() {
        synchronized (lock) {
            return readyChunks.size();
        }
    }

    boolean hasActiveWork() {
        synchronized (lock) {
            return hasActiveWorkLocked();
        }
    }

    StreamingTtsArbiterModels.StartTurnResult startTurn(
            String turnId, String speakerId, StreamingTtsContract.Priority priority,
            String language, float speed, String emotion, String actingIntensity, boolean interruptExisting
    ) {
        return startTurn(
                turnId, speakerId, priority, language, speed,
                emotion, actingIntensity, interruptExisting, nanoClock.getAsLong()
        );
    }

    StreamingTtsArbiterModels.StartTurnResult startTurn(
            String turnId, String speakerId, StreamingTtsContract.Priority priority,
            String language, float speed, String emotion, String actingIntensity,
            boolean interruptExisting, long nowNanos
    ) {
        StreamingTtsContract.Priority safePriority =
                priority == null ? StreamingTtsContract.Priority.USER_REPLY : priority;
        float safeSpeed = Float.isFinite(speed) ? Math.max(0.7f, Math.min(1.3f, speed)) : 1.0f;
        StreamingTtsArbiterModels.BargeInEffect preemption = null;
        long epoch;
        synchronized (lock) {
            StreamingTtsContract.Priority headPriority = turns.isEmpty() ? null : turns.get(0).priority;
            boolean shouldPreempt = interruptExisting
                    || safePriority == StreamingTtsContract.Priority.USER_REPLY
                    || (headPriority != null && safePriority.isHigherThan(headPriority));
            if (shouldPreempt && hasActiveWorkLocked()) {
                preemption = performBargeInLocked();
            } else if (generationEpoch == 0L) {
                generationEpoch = 1L;
            }
            epoch = generationEpoch;
            turns.add(StreamingTtsArbiterModels.createTurn(
                    turnId, speakerId, safePriority, language, safeSpeed,
                    emotion, actingIntensity, epoch, nowNanos, turns.isEmpty(), splitConfig
            ));
        }
        if (preemption != null) {
            StreamingTtsArbiterModels.cancelFlagsOutsideLock(preemption.cancelledFlags());
        }
        return new StreamingTtsArbiterModels.StartTurnResult(epoch, preemption);
    }

    List<StreamingTtsArbiterModels.PendingChunk> appendDelta(String turnId, String textDelta) {
        synchronized (lock) {
            StreamingTtsArbiterModels.TurnState turn =
                    StreamingTtsArbiterModels.findActiveMutableTurn(turns, turnId);
            if (turn == null) {
                return List.of();
            }
            return turn.enqueuePieces(turn.splitter.appendDelta(textDelta));
        }
    }

    List<StreamingTtsArbiterModels.PendingChunk> finishInput(String turnId) {
        synchronized (lock) {
            StreamingTtsArbiterModels.TurnState turn =
                    StreamingTtsArbiterModels.findNonCancelledTurn(turns, turnId);
            if (turn == null || turn.inputFinished) {
                return List.of();
            }
            turn.inputFinished = true;
            List<StreamingTtsArbiterModels.PendingChunk> added = turn.enqueuePieces(turn.splitter.finish());
            StreamingTtsArbiterModels.pruneDrainedTurns(turns, playingTurnId, nanoClock.getAsLong());
            return added;
        }
    }

    StreamingTtsArbiterModels.SynthWork takeNextSynthWork() {
        synchronized (lock) {
            int inBufferCount = readyChunks.size() + (playingTurnId != null ? 1 : 0);
            if (activeSynthItem != null || inBufferCount >= maxBufferedChunks) {
                return null;
            }
            StreamingTtsArbiterModels.TurnState target = StreamingTtsArbiterModels.pickNextSynthTarget(turns);
            return target == null ? null : dequeueSynthWorkLocked(target);
        }
    }

    StreamingTtsContract.PcmChunk completeSynthesis(
            StreamingTtsContract.SynthRequest request,
            StreamingTtsContract.SynthOutput output
    ) {
        synchronized (lock) {
            clearMatchingActiveSynthLocked(request);
            if (request.generationEpoch() != generationEpoch) {
                return null;
            }
            StreamingTtsArbiterModels.TurnState turn =
                    StreamingTtsArbiterModels.findNonCancelledTurn(turns, request.turnId());
            if (turn == null) {
                return null;
            }
            turn.inFlightSynthCount = Math.max(0, turn.inFlightSynthCount - 1);
            boolean isLast = turn.inputFinished && turn.pendingChunks.isEmpty() && turn.inFlightSynthCount == 0;
            StreamingTtsContract.PcmChunk chunk = new StreamingTtsContract.PcmChunk(
                    request.turnId(), request.speakerId(), request.chunkIndex(), request.text(),
                    output.samples(), output.sampleRate(), request.generationEpoch(),
                    request.firstChunkOfTurn(), isLast, output.synthMs()
            );
            turn.readyCount++;
            readyChunks.add(chunk);
            return chunk;
        }
    }

    void failSynthesis(StreamingTtsContract.SynthRequest request) {
        synchronized (lock) {
            clearMatchingActiveSynthLocked(request);
            if (request.generationEpoch() != generationEpoch) {
                return;
            }
            StreamingTtsArbiterModels.TurnState turn =
                    StreamingTtsArbiterModels.findTurnById(turns, request.turnId());
            if (turn != null) {
                turn.inFlightSynthCount = Math.max(0, turn.inFlightSynthCount - 1);
            }
            StreamingTtsArbiterModels.pruneDrainedTurns(turns, playingTurnId, nanoClock.getAsLong());
        }
    }

    StreamingTtsContract.PcmChunk takeNextPlaybackChunk() {
        synchronized (lock) {
            if (playingTurnId != null || turns.isEmpty()) {
                return null;
            }
            StreamingTtsContract.PcmChunk next = StreamingTtsArbiterModels.pollReadyForTurn(
                    readyChunks, turns, turns.get(0).turnId, generationEpoch
            );
            if (next != null) {
                playingTurnId = next.turnId();
                playingChunkIndex = next.chunkIndex();
            }
            return next;
        }
    }

    StreamingTtsArbiterModels.PlaybackStartInfo markPlaybackStarted(String turnId, long epoch, long nowNanos) {
        synchronized (lock) {
            if (epoch != generationEpoch) {
                return null;
            }
            StreamingTtsArbiterModels.TurnState turn =
                    StreamingTtsArbiterModels.findNonCancelledTurn(turns, turnId);
            if (turn == null || turn.startedPlayback) {
                return null;
            }
            turn.startedPlayback = true;
            long origin = turn.activeSinceNanos >= 0L ? turn.activeSinceNanos : turn.createdNanos;
            double ttfaMs = Math.max(0.0, (nowNanos - origin) / 1_000_000.0);
            return new StreamingTtsArbiterModels.PlaybackStartInfo(ttfaMs, turn.firstChunkChars, turn.speakerId);
        }
    }

    StreamingTtsArbiterModels.ChunkFinishResult finishPlaybackChunk(StreamingTtsContract.PcmChunk chunk) {
        return finishPlaybackChunk(chunk, nanoClock.getAsLong());
    }

    StreamingTtsArbiterModels.ChunkFinishResult finishPlaybackChunk(StreamingTtsContract.PcmChunk chunk, long nowNanos) {
        synchronized (lock) {
            if (Objects.equals(playingTurnId, chunk.turnId())
                    && Objects.equals(playingChunkIndex, chunk.chunkIndex())) {
                playingTurnId = null;
                playingChunkIndex = null;
            }
            if (chunk.generationEpoch() != generationEpoch) {
                return null;
            }
            int idx = StreamingTtsArbiterModels.findTurnIndexById(turns, chunk.turnId());
            if (idx < 0) {
                return null;
            }
            StreamingTtsArbiterModels.TurnState turn = turns.get(idx);
            turn.playedCount++;
            boolean done = turn.isFullyDrained(playingTurnId);
            if (done) {
                turns.remove(idx);
                StreamingTtsArbiterModels.pruneDrainedTurns(turns, playingTurnId, nowNanos);
            }
            return new StreamingTtsArbiterModels.ChunkFinishResult(
                    done, chunk.turnId(), turn.speakerId, turn.playedCount, generationEpoch, hasActiveWorkLocked()
            );
        }
    }

    StreamingTtsArbiterModels.BargeInEffect bargeIn() {
        StreamingTtsArbiterModels.BargeInEffect effect;
        synchronized (lock) {
            effect = performBargeInLocked();
        }
        StreamingTtsArbiterModels.cancelFlagsOutsideLock(effect.cancelledFlags());
        return effect;
    }

    StreamingTtsArbiterModels.CancelTurnEffect cancelTurn(String turnId) {
        return cancelTurn(turnId, nanoClock.getAsLong());
    }

    StreamingTtsArbiterModels.CancelTurnEffect cancelTurn(String turnId, long nowNanos) {
        StreamingTtsArbiterModels.CancelTurnEffect effect;
        synchronized (lock) {
            int idx = StreamingTtsArbiterModels.findTurnIndexById(turns, turnId);
            if (idx < 0) {
                return new StreamingTtsArbiterModels.CancelTurnEffect(false, false, generationEpoch, List.of());
            }
            boolean wasPlaying = Objects.equals(playingTurnId, turnId);
            List<StreamingTtsContract.CancellationFlag> toCancel = new ArrayList<>(2);
            if (activeSynthItem != null && Objects.equals(activeSynthItem.turnId(), turnId)) {
                if (activeSynthFlag != null) {
                    toCancel.add(activeSynthFlag);
                }
                activeSynthItem = null;
                activeSynthFlag = null;
            }
            turns.get(idx).cancelled = true;
            turns.remove(idx);
            readyChunks.removeIf(c -> Objects.equals(c.turnId(), turnId));
            if (wasPlaying) {
                playingTurnId = null;
                playingChunkIndex = null;
                generationEpoch++;
                rebindOtherInFlightSynthLocked(toCancel);
                StreamingTtsArbiterModels.restampAll(turns, readyChunks, generationEpoch);
            }
            StreamingTtsArbiterModels.promoteHeadIfNeeded(turns, nowNanos);
            effect = new StreamingTtsArbiterModels.CancelTurnEffect(true, wasPlaying, generationEpoch, toCancel);
        }
        StreamingTtsArbiterModels.cancelFlagsOutsideLock(effect.cancelledFlags());
        return effect;
    }

    private void rebindOtherInFlightSynthLocked(List<StreamingTtsContract.CancellationFlag> toCancel) {
        if (activeSynthItem == null) {
            return;
        }
        if (activeSynthFlag != null) {
            toCancel.add(activeSynthFlag);
        }
        StreamingTtsArbiterModels.PendingChunk otherItem = activeSynthItem;
        activeSynthItem = null;
        activeSynthFlag = null;
        StreamingTtsArbiterModels.rebindInFlightToTurn(turns, otherItem, generationEpoch);
    }

    private StreamingTtsArbiterModels.BargeInEffect performBargeInLocked() {
        if (!hasActiveWorkLocked()) {
            return new StreamingTtsArbiterModels.BargeInEffect(generationEpoch, null, List.of(), false, false);
        }
        String interruptedTurn = playingTurnId != null
                ? playingTurnId
                : (turns.isEmpty() ? null : turns.get(0).turnId);
        boolean hadPlayback = playingTurnId != null;
        List<StreamingTtsContract.CancellationFlag> toCancel = new ArrayList<>(1);
        if (activeSynthFlag != null) {
            toCancel.add(activeSynthFlag);
        }
        generationEpoch++;
        activeSynthItem = null;
        activeSynthFlag = null;
        playingTurnId = null;
        playingChunkIndex = null;
        turns.clear();
        readyChunks.clear();
        return new StreamingTtsArbiterModels.BargeInEffect(generationEpoch, interruptedTurn, toCancel, hadPlayback, true);
    }

    private StreamingTtsArbiterModels.SynthWork dequeueSynthWorkLocked(StreamingTtsArbiterModels.TurnState turn) {
        StreamingTtsArbiterModels.PendingChunk item = turn.pendingChunks.removeFirst();
        turn.inFlightSynthCount++;
        StreamingTtsContract.CancellationFlag flag = new StreamingTtsContract.CancellationFlag();
        activeSynthItem = item;
        activeSynthFlag = flag;
        return new StreamingTtsArbiterModels.SynthWork(item.toSynthRequest(), flag);
    }

    private void clearMatchingActiveSynthLocked(StreamingTtsContract.SynthRequest req) {
        if (StreamingTtsArbiterModels.matchesActiveSynth(activeSynthItem, req)) {
            activeSynthItem = null;
            activeSynthFlag = null;
        }
    }

    private boolean hasActiveWorkLocked() {
        return !turns.isEmpty() || !readyChunks.isEmpty() || activeSynthItem != null || playingTurnId != null;
    }
}
