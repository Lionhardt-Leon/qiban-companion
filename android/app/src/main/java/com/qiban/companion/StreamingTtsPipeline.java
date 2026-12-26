package com.qiban.companion;

import java.util.List;
import java.util.function.Consumer;
import java.util.function.LongSupplier;

/**
 * Pure-JVM two-thread producer-consumer streaming TTS pipeline with Lookahead=1 pre-synthesis,
 * seamless PCM playback, strict {@code generationEpoch} stale-chunk rejection,
 * {@code playbackStarted} happens-before {@code turnFinished}, and {@code <= 20ms} barge-in cancellation.
 * Zero {@code android.*} imports.
 */
final class StreamingTtsPipeline implements AutoCloseable {
    private final StreamingTtsArbiter arbiter;
    private final StreamingTtsContract.Synthesizer synthesizer;
    private final StreamingTtsContract.PcmPlayer player;
    private final StreamingTtsContract.TelemetrySink telemetry;
    private final Consumer<StreamingTtsEvent> onEvent;
    private final Consumer<Boolean> onBusyChanged;
    private final StreamingTtsPumpExecutors pumps;

    private final Object busyLock = new Object();
    private boolean reportedBusy = false;

    StreamingTtsPipeline(
            StreamingTtsContract.Synthesizer synthesizer,
            StreamingTtsContract.PcmPlayer player,
            StreamingTtsContract.TelemetrySink telemetry,
            Consumer<StreamingTtsEvent> onEvent,
            Consumer<Boolean> onBusyChanged
    ) {
        this(
                synthesizer,
                player,
                StreamingTtsClauseSplitter.SplitConfig.DEFAULT,
                StreamingTtsContract.MAX_PRE_SYNTH_BUFFER_DEPTH,
                telemetry,
                onEvent,
                onBusyChanged,
                System::nanoTime
        );
    }

    StreamingTtsPipeline(
            StreamingTtsContract.Synthesizer synthesizer,
            StreamingTtsContract.PcmPlayer player,
            StreamingTtsClauseSplitter.SplitConfig splitConfig,
            int maxBufferedChunks,
            StreamingTtsContract.TelemetrySink telemetry,
            Consumer<StreamingTtsEvent> onEvent,
            Consumer<Boolean> onBusyChanged,
            LongSupplier nanoClock
    ) {
        this.arbiter = new StreamingTtsArbiter(splitConfig, maxBufferedChunks, nanoClock);
        this.synthesizer = synthesizer;
        this.player = player;
        this.telemetry = telemetry;
        this.onEvent = onEvent;
        this.onBusyChanged = onBusyChanged;
        this.pumps = new StreamingTtsPumpExecutors(this::drainSynthOnce, this::drainPlayOnce, this::syncBusyState);
    }

    long currentEpoch() {
        return arbiter.currentEpoch();
    }

    boolean isBusy() {
        return !pumps.isClosed() && (arbiter.hasActiveWork() || player.isPlaying());
    }

    void updateBluetoothOnly(boolean enabled) {
        player.updateBluetoothOnly(enabled);
    }

    void updateVolume(float volume) {
        player.updateVolume(volume);
    }

    long streamStart(
            String turnId, String speakerId, StreamingTtsContract.Priority priority,
            String language, float speed, String emotion, String actingIntensity,
            boolean interruptExisting, Boolean bluetoothOnly
    ) {
        if (pumps.isClosed()) {
            return arbiter.currentEpoch();
        }
        if (bluetoothOnly != null) {
            player.updateBluetoothOnly(bluetoothOnly);
        }
        StreamingTtsArbiterModels.StartTurnResult started = arbiter.startTurn(
                turnId, speakerId, priority, language, speed, emotion, actingIntensity, interruptExisting
        );
        if (started.preemption() != null) {
            double cancelMs = (started.preemption().hadActivePlayback() || player.isPlaying())
                    ? player.fadeOutAndStop(
                            StreamingTtsContract.DEFAULT_FADE_OUT_MS,
                            StreamingTtsContract.InterruptReason.PREEMPTED
                    )
                    : 0.0;
            recordBargeInTelemetry(cancelMs);
            emit(StreamingTtsEvent.interrupted(
                    started.preemption().interruptedTurnId(),
                    StreamingTtsContract.InterruptReason.PREEMPTED,
                    cancelMs,
                    started.preemption().newEpoch()
            ));
        }
        syncBusyState();
        return started.epoch();
    }

    void streamAppend(String turnId, String textDelta) {
        if (pumps.isClosed()) {
            return;
        }
        List<StreamingTtsArbiterModels.PendingChunk> added = arbiter.appendDelta(turnId, textDelta);
        if (!added.isEmpty()) {
            pumps.kickBoth();
        }
    }

    void streamFinish(String turnId) {
        if (pumps.isClosed()) {
            return;
        }
        arbiter.finishInput(turnId);
        pumps.kickBoth();
        syncBusyState();
    }

    long speakFullText(
            String turnId, String speakerId, String text, StreamingTtsContract.Priority priority,
            String language, float speed, String emotion, String actingIntensity,
            boolean interruptExisting, Boolean bluetoothOnly
    ) {
        long epoch = streamStart(
                turnId, speakerId, priority, language, speed,
                emotion, actingIntensity, interruptExisting, bluetoothOnly
        );
        streamAppend(turnId, text);
        streamFinish(turnId);
        return epoch;
    }

    long enqueueSpeakerTurn(
            String turnId, String speakerId, String text, StreamingTtsContract.Priority priority,
            String language, float speed, String emotion, String actingIntensity
    ) {
        return enqueueSpeakerTurn(
                turnId, speakerId, text, priority, language, speed, emotion, actingIntensity, null
        );
    }

    long enqueueSpeakerTurn(
            String turnId, String speakerId, String text, StreamingTtsContract.Priority priority,
            String language, float speed, String emotion, String actingIntensity, Boolean bluetoothOnly
    ) {
        StreamingTtsContract.Priority effectivePriority =
                priority == null ? StreamingTtsContract.Priority.GROUP_TURN : priority;
        return speakFullText(
                turnId, speakerId, text, effectivePriority, language, speed,
                emotion, actingIntensity, false, bluetoothOnly
        );
    }

    double streamCancel(String turnId, StreamingTtsContract.InterruptReason reason) {
        StreamingTtsContract.InterruptReason effectiveReason =
                reason == null ? StreamingTtsContract.InterruptReason.CANCEL_TURN : reason;
        StreamingTtsArbiterModels.CancelTurnEffect effect = arbiter.cancelTurn(turnId);
        if (!effect.matched()) {
            return 0.0;
        }
        double cancelMs = 0.0;
        if (effect.wasPlayingTurn() || player.isPlaying()) {
            cancelMs = player.fadeOutAndStop(StreamingTtsContract.DEFAULT_FADE_OUT_MS, effectiveReason);
            recordBargeInTelemetry(cancelMs);
        }
        emit(StreamingTtsEvent.interrupted(turnId, effectiveReason, cancelMs, effect.newEpoch()));
        pumps.kickBoth();
        syncBusyState();
        return cancelMs;
    }

    StreamingTtsArbiterModels.BargeInResult bargeInWithStatus(StreamingTtsContract.InterruptReason reason) {
        StreamingTtsContract.InterruptReason effectiveReason =
                reason == null ? StreamingTtsContract.InterruptReason.USER_BARGE_IN : reason;
        StreamingTtsArbiterModels.BargeInEffect effect = arbiter.bargeIn();
        boolean playerBusy = player.isPlaying();
        if (!effect.hadActiveWork() && !playerBusy) {
            return new StreamingTtsArbiterModels.BargeInResult(true, 0.0, effect.newEpoch());
        }
        double cancelMs = completeBargeInFadeAndEmit(effect, effectiveReason, playerBusy);
        return new StreamingTtsArbiterModels.BargeInResult(false, cancelMs, effect.newEpoch());
    }

    double bargeIn(StreamingTtsContract.InterruptReason reason) {
        return bargeInWithStatus(reason).cancelMs();
    }

    /**
     * Non-blocking barge-in safe for UI-thread hooks (e.g. {@code SpeechPlayer.stop()}):
     * silent no-op when idle; otherwise cancels in-flight synthesis immediately and fades out off-main.
     */
    void bargeInNonBlocking(StreamingTtsContract.InterruptReason reason) {
        StreamingTtsContract.InterruptReason effectiveReason =
                reason == null ? StreamingTtsContract.InterruptReason.EXPLICIT_STOP : reason;
        StreamingTtsArbiterModels.BargeInEffect effect = arbiter.bargeIn();
        boolean playerBusy = player.isPlaying();
        if (!effect.hadActiveWork() && !playerBusy) {
            return;
        }
        pumps.submitAsyncStop(() -> completeBargeInFadeAndEmit(effect, effectiveReason, playerBusy));
    }

    private double completeBargeInFadeAndEmit(
            StreamingTtsArbiterModels.BargeInEffect effect,
            StreamingTtsContract.InterruptReason reason,
            boolean playerBusy
    ) {
        double cancelMs = (effect.hadActivePlayback() || playerBusy)
                ? player.fadeOutAndStop(StreamingTtsContract.DEFAULT_FADE_OUT_MS, reason)
                : 0.0;
        recordBargeInTelemetry(cancelMs);
        emit(StreamingTtsEvent.interrupted(effect.interruptedTurnId(), reason, cancelMs, effect.newEpoch()));
        syncBusyState();
        return cancelMs;
    }

    @Override
    public void close() {
        arbiter.bargeIn();
        try {
            player.fadeOutAndStop(4, StreamingTtsContract.InterruptReason.EXPLICIT_STOP);
        } catch (RuntimeException ignored) {
        }
        pumps.close();
        syncBusyState();
    }

    private void drainSynthOnce() {
        while (!pumps.isClosed()) {
            StreamingTtsArbiterModels.SynthWork work = arbiter.takeNextSynthWork();
            if (work == null) {
                return;
            }
            StreamingTtsContract.SynthRequest req = work.request();
            StreamingTtsContract.CancellationFlag flag = work.flag();
            try {
                StreamingTtsContract.SynthOutput out = synthesizer.synthesizeChunk(req, flag);
                if (flag.isCancelled() || out == null) {
                    arbiter.failSynthesis(req);
                    continue;
                }
                StreamingTtsContract.PcmChunk ready = arbiter.completeSynthesis(req, out);
                if (ready != null) {
                    emit(StreamingTtsEvent.chunkReady(
                            ready.turnId(), ready.speakerId(), ready.chunkIndex(), ready.text(),
                            ready.sampleRate(), ready.samples().length, ready.synthMs(), ready.generationEpoch()
                    ));
                    pumps.kickPlay();
                }
            } catch (InterruptedException ie) {
                arbiter.failSynthesis(req);
                if (pumps.isClosed()) {
                    Thread.currentThread().interrupt();
                    return;
                }
            } catch (Throwable err) {
                arbiter.failSynthesis(req);
                if (arbiter.isEpochCurrent(req.generationEpoch()) && !flag.isCancelled()) {
                    String msg = err.getMessage();
                    emit(StreamingTtsEvent.error(
                            req.turnId(),
                            (msg == null || msg.isEmpty()) ? err.getClass().getSimpleName() : msg,
                            req.generationEpoch()
                    ));
                }
            }
        }
    }

    private void drainPlayOnce() {
        while (!pumps.isClosed()) {
            StreamingTtsContract.PcmChunk chunk = arbiter.takeNextPlaybackChunk();
            if (chunk == null) {
                return;
            }
            boolean played = player.playChunk(chunk, startedNanos ->
                    handlePlaybackStarted(chunk.turnId(), chunk.generationEpoch(), startedNanos)
            );
            StreamingTtsArbiterModels.ChunkFinishResult result = arbiter.finishPlaybackChunk(chunk);
            if (result != null && played && result.turnCompleted()) {
                if (telemetry != null) {
                    telemetry.recordTurnFinished(result.totalChunks(), StreamingTtsContract.PipelineMode.STREAMING);
                }
                emit(StreamingTtsEvent.turnFinished(
                        result.turnId(), result.speakerId(), result.totalChunks(), result.generationEpoch()
                ));
            }
            pumps.kickSynth();
        }
    }

    private void handlePlaybackStarted(String turnId, long epoch, long startedNanos) {
        StreamingTtsArbiterModels.PlaybackStartInfo info = arbiter.markPlaybackStarted(turnId, epoch, startedNanos);
        if (info == null) {
            return;
        }
        if (telemetry != null) {
            telemetry.recordPlaybackStarted(
                    info.ttfaMs(), info.firstChunkChars(), StreamingTtsContract.PipelineMode.STREAMING
            );
        }
        emit(StreamingTtsEvent.playbackStarted(
                turnId, info.speakerId(), info.ttfaMs(), info.firstChunkChars(), epoch
        ));
    }

    private void recordBargeInTelemetry(double cancelMs) {
        if (telemetry != null) {
            telemetry.recordBargeIn(cancelMs);
        }
    }

    private void emit(StreamingTtsEvent event) {
        if (onEvent != null && event != null) {
            try {
                onEvent.accept(event);
            } catch (RuntimeException ignored) {
            }
        }
    }

    private void syncBusyState() {
        boolean busyNow = isBusy();
        boolean changed;
        synchronized (busyLock) {
            changed = (busyNow != reportedBusy);
            if (changed) {
                reportedBusy = busyNow;
            }
        }
        if (changed && onBusyChanged != null) {
            try {
                onBusyChanged.accept(busyNow);
            } catch (RuntimeException ignored) {
            }
        }
    }
}
