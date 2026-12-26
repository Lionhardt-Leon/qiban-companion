package com.qiban.companion;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import java.util.function.LongConsumer;

/**
 * Deterministic pure-JVM test doubles for streaming TTS pipeline unit tests.
 * Zero {@code android.*} imports.
 */
final class StreamingTtsTestMocks {
    private StreamingTtsTestMocks() {}

    record SynthTrace(
            String turnId,
            String speakerId,
            int chunkIndex,
            long startedNanos,
            long finishedNanos,
            boolean cancelledEarly,
            long generationEpoch
    ) {}

    record PlayRecord(
            String turnId,
            String speakerId,
            int chunkIndex,
            long startedNanos,
            long endedNanos,
            boolean completedNormally
    ) {}

    static final class MockSynthesizer implements StreamingTtsContract.Synthesizer {
        private final long chunkDelayMs;
        private final int checkpoints;
        private final boolean ignoreCancellation;
        private final List<SynthTrace> traces = new CopyOnWriteArrayList<>();
        private final AtomicInteger activeChunkIndex = new AtomicInteger(-1);
        private final AtomicReference<String> activeTurnId = new AtomicReference<>(null);

        MockSynthesizer(long chunkDelayMs, int checkpoints) {
            this(chunkDelayMs, checkpoints, false);
        }

        MockSynthesizer(long chunkDelayMs, int checkpoints, boolean ignoreCancellation) {
            this.chunkDelayMs = chunkDelayMs;
            this.checkpoints = Math.max(1, checkpoints);
            this.ignoreCancellation = ignoreCancellation;
        }

        int activeChunkIndex() {
            return activeChunkIndex.get();
        }

        String activeTurnId() {
            return activeTurnId.get();
        }

        List<SynthTrace> tracesSnapshot() {
            return new ArrayList<>(traces);
        }

        @Override
        public StreamingTtsContract.SynthOutput synthesizeChunk(
                StreamingTtsContract.SynthRequest request,
                StreamingTtsContract.CancellationFlag cancellation
        ) throws Exception {
            long startNs = System.nanoTime();
            activeTurnId.set(request.turnId());
            activeChunkIndex.set(request.chunkIndex());
            boolean cancelledEarly = false;
            try {
                long stepMs = Math.max(1L, chunkDelayMs / checkpoints);
                for (int i = 0; i < checkpoints; i++) {
                    if (!ignoreCancellation && cancellation.isCancelled()) {
                        cancelledEarly = true;
                        throw new InterruptedException("cancelled");
                    }
                    Thread.sleep(stepMs);
                }
                if (!ignoreCancellation && cancellation.isCancelled()) {
                    cancelledEarly = true;
                    throw new InterruptedException("cancelled");
                }
                float[] pcm = new float[640];
                for (int i = 0; i < pcm.length; i++) {
                    pcm[i] = 0.25f;
                }
                double ms = (System.nanoTime() - startNs) / 1_000_000.0;
                return new StreamingTtsContract.SynthOutput(
                        pcm, StreamingTtsContract.CANONICAL_SAMPLE_RATE, "mock", ms
                );
            } finally {
                long finishNs = System.nanoTime();
                traces.add(new SynthTrace(
                        request.turnId(), request.speakerId(), request.chunkIndex(),
                        startNs, finishNs, cancelledEarly, request.generationEpoch()
                ));
                activeTurnId.set(null);
                activeChunkIndex.set(-1);
            }
        }
    }

    static final class MockPcmPlayer implements StreamingTtsContract.PcmPlayer {
        private final long chunkDurationMs;
        private final BooleanSupplier headsetConnected;
        private final Runnable onRouteBlocked;
        private final AtomicBoolean playing = new AtomicBoolean(false);
        private final AtomicBoolean bluetoothOnly = new AtomicBoolean(false);
        private final AtomicInteger currentConcurrent = new AtomicInteger(0);
        private final AtomicInteger maxConcurrent = new AtomicInteger(0);
        private final AtomicInteger fadeStopCount = new AtomicInteger(0);
        private final AtomicInteger lastFadeMs = new AtomicInteger(0);
        private final AtomicReference<CountDownLatch> stopLatchRef = new AtomicReference<>(null);
        private final List<PlayRecord> records = new CopyOnWriteArrayList<>();

        MockPcmPlayer(long chunkDurationMs) {
            this(chunkDurationMs, () -> true, null);
        }

        MockPcmPlayer(long chunkDurationMs, BooleanSupplier headsetConnected, Runnable onRouteBlocked) {
            this.chunkDurationMs = chunkDurationMs;
            this.headsetConnected = headsetConnected != null ? headsetConnected : () -> true;
            this.onRouteBlocked = onRouteBlocked;
        }

        List<PlayRecord> recordsSnapshot() {
            return new ArrayList<>(records);
        }

        int maxConcurrent() {
            return maxConcurrent.get();
        }

        int fadeStopCount() {
            return fadeStopCount.get();
        }

        int lastFadeMs() {
            return lastFadeMs.get();
        }

        @Override
        public boolean isPlaying() {
            return playing.get();
        }

        @Override
        public void updateBluetoothOnly(boolean enabled) {
            bluetoothOnly.set(enabled);
            if (enabled && playing.get() && !headsetConnected.getAsBoolean()) {
                triggerRouteBlocked();
            }
        }

        @Override
        public void updateVolume(float volume) {
        }

        @Override
        public boolean playChunk(StreamingTtsContract.PcmChunk chunk, LongConsumer onStartedNanos) {
            if (bluetoothOnly.get() && !headsetConnected.getAsBoolean()) {
                triggerRouteBlocked();
                return false;
            }
            CountDownLatch stopLatch = new CountDownLatch(1);
            stopLatchRef.set(stopLatch);
            int activeNow = currentConcurrent.incrementAndGet();
            maxConcurrent.accumulateAndGet(activeNow, Math::max);
            playing.set(true);
            long startNs = System.nanoTime();
            if (onStartedNanos != null) {
                onStartedNanos.accept(startNs);
            }
            boolean completedNormally = true;
            try {
                boolean interrupted = stopLatch.await(chunkDurationMs, TimeUnit.MILLISECONDS);
                completedNormally = !interrupted;
            } catch (InterruptedException ie) {
                completedNormally = false;
                Thread.currentThread().interrupt();
            } finally {
                long endNs = System.nanoTime();
                playing.set(false);
                currentConcurrent.decrementAndGet();
                stopLatchRef.compareAndSet(stopLatch, null);
                records.add(new PlayRecord(
                        chunk.turnId(), chunk.speakerId(), chunk.chunkIndex(),
                        startNs, endNs, completedNormally
                ));
            }
            return completedNormally;
        }

        @Override
        public double fadeOutAndStop(int fadeMs, StreamingTtsContract.InterruptReason reason) {
            long startNs = System.nanoTime();
            int clamped = Math.max(4, Math.min(StreamingTtsContract.DEFAULT_FADE_OUT_MS, fadeMs));
            fadeStopCount.incrementAndGet();
            lastFadeMs.set(clamped);
            playing.set(false);
            CountDownLatch latch = stopLatchRef.getAndSet(null);
            if (latch != null) {
                latch.countDown();
            }
            try {
                Thread.sleep(Math.min(12L, clamped));
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
            }
            return (System.nanoTime() - startNs) / 1_000_000.0;
        }

        private void triggerRouteBlocked() {
            playing.set(false);
            CountDownLatch latch = stopLatchRef.getAndSet(null);
            if (latch != null) {
                latch.countDown();
            }
            if (onRouteBlocked != null) {
                onRouteBlocked.run();
            }
        }
    }

    static boolean waitUntil(long timeoutMs, BooleanSupplier condition) throws InterruptedException {
        long deadline = System.nanoTime() + timeoutMs * 1_000_000L;
        while (System.nanoTime() < deadline) {
            if (condition.getAsBoolean()) {
                return true;
            }
            Thread.sleep(8L);
        }
        return condition.getAsBoolean();
    }
}
