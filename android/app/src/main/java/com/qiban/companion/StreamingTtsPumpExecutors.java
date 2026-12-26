package com.qiban.companion;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Pure-JVM lock-free trampoline executor wrapper for {@link StreamingTtsPipeline}.
 * Manages the dedicated synthesis, playback, and async-stop single-thread executors without missed wakeups.
 */
final class StreamingTtsPumpExecutors implements AutoCloseable {
    private final ExecutorService synthExecutor;
    private final ExecutorService playExecutor;
    private final ExecutorService asyncStopExecutor;
    private final Runnable synthDrain;
    private final Runnable playDrain;
    private final Runnable onDrainIdle;

    private final AtomicBoolean synthScheduled = new AtomicBoolean(false);
    private final AtomicBoolean synthRescan = new AtomicBoolean(false);
    private final AtomicBoolean playScheduled = new AtomicBoolean(false);
    private final AtomicBoolean playRescan = new AtomicBoolean(false);
    private final AtomicBoolean closed = new AtomicBoolean(false);

    StreamingTtsPumpExecutors(Runnable synthDrain, Runnable playDrain, Runnable onDrainIdle) {
        this.synthDrain = synthDrain;
        this.playDrain = playDrain;
        this.onDrainIdle = onDrainIdle;
        this.synthExecutor = Executors.newSingleThreadExecutor(daemonFactory("qiban-stream-tts-synth"));
        this.playExecutor = Executors.newSingleThreadExecutor(daemonFactory("qiban-stream-tts-play"));
        this.asyncStopExecutor = Executors.newSingleThreadExecutor(daemonFactory("qiban-stream-tts-stop"));
    }

    boolean isClosed() {
        return closed.get();
    }

    void kickBoth() {
        kickSynth();
        kickPlay();
    }

    void kickSynth() {
        kickLane(synthExecutor, synthScheduled, synthRescan, synthDrain);
    }

    void kickPlay() {
        kickLane(playExecutor, playScheduled, playRescan, playDrain);
    }

    void submitAsyncStop(Runnable task) {
        if (closed.get() || task == null) {
            return;
        }
        try {
            asyncStopExecutor.execute(task);
        } catch (RuntimeException ignored) {
            onDrainIdle.run();
        }
    }

    private void kickLane(
            ExecutorService executor,
            AtomicBoolean scheduled,
            AtomicBoolean rescan,
            Runnable drainAction
    ) {
        if (closed.get()) {
            return;
        }
        rescan.set(true);
        if (scheduled.compareAndSet(false, true)) {
            try {
                executor.execute(() -> runDrainLoop(executor, scheduled, rescan, drainAction));
            } catch (RuntimeException rejected) {
                scheduled.set(false);
            }
        }
    }

    private void runDrainLoop(
            ExecutorService executor,
            AtomicBoolean scheduled,
            AtomicBoolean rescan,
            Runnable drainAction
    ) {
        try {
            onDrainIdle.run();
            do {
                rescan.set(false);
                drainAction.run();
            } while (!closed.get() && rescan.get());
        } finally {
            scheduled.set(false);
            if (!closed.get() && rescan.get() && scheduled.compareAndSet(false, true)) {
                try {
                    executor.execute(() -> runDrainLoop(executor, scheduled, rescan, drainAction));
                } catch (RuntimeException rejected) {
                    scheduled.set(false);
                }
            }
            onDrainIdle.run();
        }
    }

    @Override
    public void close() {
        if (!closed.compareAndSet(false, true)) {
            return;
        }
        synthExecutor.shutdownNow();
        playExecutor.shutdownNow();
        asyncStopExecutor.shutdownNow();
    }

    private static ThreadFactory daemonFactory(String name) {
        return runnable -> {
            Thread thread = new Thread(runnable, name);
            thread.setDaemon(true);
            return thread;
        };
    }
}
