package com.qiban.companion;

import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.LongSupplier;

/**
 * Pure-JVM AR sensor background thread lifecycle & single-slot frame coalescer.
 *
 * Guarantees:
 * 1. High-frequency background sensor frames overwrite one single slot and gate
 *    WebView evaluateJavascript delivery with AtomicBoolean pending, preventing
 *    UI main-thread message queue flooding.
 * 2. On pause / stop / close: sensors are ALWAYS unregistered first, pending
 *    sensor-thread callbacks are cleared, quitSafely() is invoked, and thread/handler
 *    references are nulled.
 * 3. Every start / resume creates a brand-new thread instance via ThreadFactory
 *    (never calling start() twice on a quit HandlerThread).
 */
final class ArSensorPipeline implements AutoCloseable {
    static final long DEFAULT_MIN_FRAME_INTERVAL_NS = 14_000_000L;
    static final long DEFAULT_STALE_FLIGHT_NS = 250_000_000L;

    interface SensorThreadHandle {
        void registerSensors();
        void unregisterSensors();
        void post(Runnable task);
        void postDelayed(Runnable task, long delayMs);
        void removeCallbacks(Runnable task);
        void quitSafely();
    }

    interface SensorThreadFactory {
        SensorThreadHandle createAndStart();
    }

    interface FrameSink {
        void evaluateFrame(String script, Runnable onConsumed);
    }

    private final Object lifecycleLock = new Object();
    private final SensorThreadFactory threadFactory;
    private final FrameSink frameSink;
    private final LongSupplier clockNs;
    private final long minFrameIntervalNs;
    private final long staleFlightNs;

    private final AtomicReference<String> latestFrameSlot = new AtomicReference<>(null);
    private final AtomicBoolean pending = new AtomicBoolean(false);
    private final AtomicLong generation = new AtomicLong(0L);
    private final AtomicLong flightToken = new AtomicLong(0L);

    private volatile boolean running = false;
    private volatile boolean closed = false;
    private volatile long lastBuildNs = 0L;
    private volatile long inFlightSinceNs = 0L;

    private SensorThreadHandle activeThread = null;
    private Runnable scheduledTicker = null;

    ArSensorPipeline(SensorThreadFactory threadFactory, FrameSink frameSink) {
        this(threadFactory, frameSink, System::nanoTime, DEFAULT_MIN_FRAME_INTERVAL_NS, DEFAULT_STALE_FLIGHT_NS);
    }

    ArSensorPipeline(
            SensorThreadFactory threadFactory,
            FrameSink frameSink,
            LongSupplier clockNs,
            long minFrameIntervalNs,
            long staleFlightNs
    ) {
        this.threadFactory = threadFactory;
        this.frameSink = frameSink;
        this.clockNs = clockNs;
        this.minFrameIntervalNs = Math.max(0L, minFrameIntervalNs);
        this.staleFlightNs = Math.max(1_000_000L, staleFlightNs);
    }

    /**
     * Starts (or restarts) the dedicated background sensor thread and registers listeners on it.
     * Always creates a fresh SensorThreadHandle when none is active.
     */
    boolean start(Runnable frameProducer, long fallbackTickMs) {
        synchronized (lifecycleLock) {
            if (closed) {
                return false;
            }
            stopLocked();
            SensorThreadHandle fresh = threadFactory.createAndStart();
            if (fresh == null) {
                return false;
            }
            activeThread = fresh;
            running = true;
            lastBuildNs = 0L;
            generation.incrementAndGet();
            fresh.registerSensors();
            if (frameProducer != null && fallbackTickMs > 0L) {
                final SensorThreadHandle owner = fresh;
                Runnable ticker = new Runnable() {
                    @Override
                    public void run() {
                        if (!running || closed || activeThread != owner) {
                            return;
                        }
                        frameProducer.run();
                        if (running && !closed && activeThread == owner) {
                            owner.postDelayed(this, fallbackTickMs);
                        }
                    }
                };
                scheduledTicker = ticker;
                fresh.post(ticker);
            }
            return true;
        }
    }

    /**
     * Posts a one-shot task onto the active background sensor thread (e.g., immediate pose update after AR gesture).
     */
    void postToSensorThread(Runnable task) {
        if (task == null) {
            return;
        }
        SensorThreadHandle handle;
        synchronized (lifecycleLock) {
            if (!running || closed || activeThread == null) {
                return;
            }
            handle = activeThread;
        }
        handle.post(task);
    }

    /**
     * Pauses or stops the sensor thread:
     * 1. Invalidates in-flight coalescer state,
     * 2. Unregisters sensor listeners FIRST,
     * 3. Clears pending callbacks,
     * 4. Calls quitSafely(),
     * 5. Nulls out the handle so the next start() creates a brand-new thread.
     */
    void stop() {
        synchronized (lifecycleLock) {
            stopLocked();
        }
    }

    @Override
    public void close() {
        synchronized (lifecycleLock) {
            closed = true;
            stopLocked();
        }
    }

    private void stopLocked() {
        running = false;
        generation.incrementAndGet();
        flightToken.incrementAndGet();
        latestFrameSlot.set(null);
        pending.set(false);
        SensorThreadHandle old = activeThread;
        Runnable ticker = scheduledTicker;
        activeThread = null;
        scheduledTicker = null;
        if (old != null) {
            try {
                old.unregisterSensors();
            } catch (Exception ignored) {
            }
            if (ticker != null) {
                try {
                    old.removeCallbacks(ticker);
                } catch (Exception ignored) {
                }
            }
            try {
                old.quitSafely();
            } catch (Exception ignored) {
            }
        }
    }

    boolean isRunning() {
        return running && !closed;
    }

    boolean isPending() {
        return pending.get();
    }

    /**
     * Called on the background sensor thread to throttle high-frequency 100-200Hz sensor samples
     * before doing matrix/JS formatting work.
     */
    boolean shouldBuildFrame(boolean force) {
        if (!running || closed) {
            return false;
        }
        long now = clockNs.getAsLong();
        if (!force && lastBuildNs > 0L && now - lastBuildNs < minFrameIntervalNs) {
            return false;
        }
        lastBuildNs = now;
        return true;
    }

    /**
     * Submits a formatted AR frame script into the single-slot coalescer.
     * Overwrites any unread previous frame and ensures at most one frame is in flight to WebView.
     */
    void submitFrame(String script) {
        if (!running || closed || script == null) {
            return;
        }
        long expectedGen = generation.get();
        latestFrameSlot.set(script);
        if (pending.compareAndSet(false, true)) {
            dispatchNext(expectedGen);
            return;
        }
        long now = clockNs.getAsLong();
        long startedAt = inFlightSinceNs;
        if (startedAt > 0L && now - startedAt >= staleFlightNs) {
            long currentToken = flightToken.get();
            if (flightToken.compareAndSet(currentToken, currentToken + 1L)) {
                dispatchNext(expectedGen);
            }
        }
    }

    private void dispatchNext(long expectedGen) {
        if (!running || closed || expectedGen != generation.get()) {
            latestFrameSlot.set(null);
            pending.set(false);
            return;
        }
        String next = latestFrameSlot.getAndSet(null);
        if (next == null) {
            pending.set(false);
            if (running && !closed && expectedGen == generation.get()
                    && latestFrameSlot.get() != null
                    && pending.compareAndSet(false, true)) {
                dispatchNext(expectedGen);
            }
            return;
        }
        long token = flightToken.incrementAndGet();
        inFlightSinceNs = clockNs.getAsLong();
        frameSink.evaluateFrame(next, () -> onFrameConsumed(expectedGen, token));
    }

    private void onFrameConsumed(long expectedGen, long token) {
        if (token != flightToken.get()) {
            return;
        }
        if (!running || closed || expectedGen != generation.get()) {
            latestFrameSlot.set(null);
            pending.set(false);
            return;
        }
        if (latestFrameSlot.get() != null) {
            dispatchNext(expectedGen);
            return;
        }
        pending.set(false);
        if (running && !closed && expectedGen == generation.get()
                && latestFrameSlot.get() != null
                && pending.compareAndSet(false, true)) {
            dispatchNext(expectedGen);
        }
    }

    static String formatArFrameScript(float[] projMat, float[] mvMat, float exposure, float warmth) {
        StringBuilder sb = new StringBuilder(320);
        sb.append("window.QibanHome?.arFrame([");
        for (int i = 0; i < 16; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(String.format(Locale.US, "%.5f", projMat[i]));
        }
        sb.append("],[");
        for (int i = 0; i < 16; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(String.format(Locale.US, "%.5f", mvMat[i]));
        }
        sb.append("],").append(String.format(Locale.US, "%.4f,%.4f)", exposure, warmth));
        return sb.toString();
    }
}
