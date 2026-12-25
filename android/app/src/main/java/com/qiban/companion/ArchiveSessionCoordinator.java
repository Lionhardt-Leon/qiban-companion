package com.qiban.companion;

import java.io.IOException;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import org.json.JSONObject;

/**
 * Pure-JVM archive lifecycle & lock-free UI snapshot coordinator.
 *
 * Guarantees:
 * 1. Cold disk load and subsequent coalesced writes run strictly FIFO on one single-threaded executor,
 *    so early UI toggles before cold load finishes never overwrite existing archive.json with defaults.
 * 2. UI thread reads (TTS toggle state, globalPromptSync, computeMode, endpoint presence) read an
 *    immutable volatile {@link ArchiveUiSnapshot} without ever acquiring synchronized(store) or fsync.
 * 3. Rapid TTS toggles update the snapshot immediately and coalesce disk writes; onPause/onStop call
 *    flushAsync() to cancel debounce and immediately persist on the background FIFO executor.
 */
final class ArchiveSessionCoordinator implements AutoCloseable {
    static final long DEFAULT_COALESCE_DELAY_MS = 150L;

    private final Object stateLock = new Object();
    private final ScheduledExecutorService fifo;
    private final long coalesceDelayMs;
    private final CompletableFuture<ArchiveStore> readyFuture = new CompletableFuture<>();

    private volatile ArchiveUiSnapshot uiSnapshot;
    private volatile ArchiveStore store;
    private volatile boolean loadFailed = false;
    private volatile boolean closed = false;

    private Boolean pendingTtsOverride = null;
    private long ttsMutationSeq = 0L;
    private long flushedTtsSeq = 0L;
    private ScheduledFuture<?> scheduledFlush = null;

    ArchiveSessionCoordinator(boolean initialTtsEnabled) {
        this(initialTtsEnabled, DEFAULT_COALESCE_DELAY_MS);
    }

    ArchiveSessionCoordinator(boolean initialTtsEnabled, long coalesceDelayMs) {
        this.coalesceDelayMs = Math.max(0L, coalesceDelayMs);
        this.uiSnapshot = new ArchiveUiSnapshot(false, initialTtsEnabled, "", "", "", "automatic", false);
        this.fifo = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "qiban-archive-fifo");
            t.setDaemon(true);
            return t;
        });
    }

    /**
     * Enqueues cold disk load as Task #1 on the single-threaded FIFO executor.
     */
    void startColdLoad(
            Callable<ArchiveStore> loader,
            Consumer<ArchiveUiSnapshot> onReady,
            Consumer<Exception> onError
    ) {
        fifo.execute(() -> {
            try {
                ArchiveStore loaded = loader.call();
                if (loaded == null) {
                    throw new IOException("存档未能初始化。");
                }
                this.store = loaded;
                ArchiveUiSnapshot snap = extractAndApplySnapshot(loaded, false);
                if (hasDirtyPendingTts()) {
                    flushPendingTtsOnFifo();
                    snap = uiSnapshot;
                }
                readyFuture.complete(loaded);
                if (onReady != null && !closed) {
                    onReady.accept(snap);
                }
            } catch (Exception e) {
                loadFailed = true;
                readyFuture.completeExceptionally(e);
                if (onError != null && !closed) {
                    onError.accept(e);
                }
            }
        });
    }

    ArchiveUiSnapshot uiSnapshot() {
        return uiSnapshot;
    }

    boolean isTtsEnabled() {
        return uiSnapshot.ttsEnabled;
    }

    boolean isLoadFailed() {
        return loadFailed;
    }

    ArchiveStore currentStoreOrNull() {
        return store;
    }

    /**
     * Lock-free UI-safe toggle: updates volatile UiSnapshot under leaf lock and queues
     * coalesced background persistence on the single-threaded FIFO executor.
     */
    boolean toggleTtsEnabled() {
        synchronized (stateLock) {
            boolean next = !uiSnapshot.ttsEnabled;
            applyTtsMutationLocked(next);
            return next;
        }
    }

    void setTtsEnabled(boolean enabled) {
        synchronized (stateLock) {
            applyTtsMutationLocked(enabled);
        }
    }

    private void applyTtsMutationLocked(boolean enabled) {
        uiSnapshot = uiSnapshot.withTtsEnabled(enabled);
        pendingTtsOverride = enabled;
        ttsMutationSeq++;
        if (closed) {
            return;
        }
        cancelScheduledFlushLocked();
        if (coalesceDelayMs <= 0L) {
            fifo.execute(this::flushPendingTtsOnFifo);
        } else {
            scheduledFlush = fifo.schedule(this::flushPendingTtsOnFifo, coalesceDelayMs, TimeUnit.MILLISECONDS);
        }
    }

    /**
     * Non-blocking immediate background flush trigger for onPause() / onStop().
     * Cancels any debounce delay and runs persistence immediately on the FIFO executor.
     */
    CompletableFuture<Void> flushAsync() {
        CompletableFuture<Void> done = new CompletableFuture<>();
        synchronized (stateLock) {
            cancelScheduledFlushLocked();
            if (closed) {
                done.complete(null);
                return done;
            }
            try {
                fifo.execute(() -> {
                    try {
                        flushPendingTtsOnFifo();
                        done.complete(null);
                    } catch (Throwable error) {
                        done.completeExceptionally(error);
                    }
                });
            } catch (RuntimeException rejected) {
                done.complete(null);
            }
        }
        return done;
    }

    /**
     * Background-thread helper: waits for cold load without blocking UI thread.
     */
    ArchiveStore awaitStore() throws Exception {
        try {
            return readyFuture.get();
        } catch (ExecutionException e) {
            Throwable cause = e.getCause();
            if (cause instanceof Exception ex) {
                throw ex;
            }
            throw new IOException(cause == null ? "存档加载失败。" : cause.getMessage(), cause);
        }
    }

    /**
     * Background-thread helper: waits for cold load AND flushes any pending coalesced
     * TTS write on the FIFO executor so subsequent reads/writes see consistent state.
     */
    ArchiveStore awaitFlushedStore() throws Exception {
        ArchiveStore loaded = awaitStore();
        if (hasDirtyPendingTts()) {
            try {
                flushAsync().get(10, TimeUnit.SECONDS);
            } catch (ExecutionException e) {
                Throwable cause = e.getCause();
                if (cause instanceof Exception ex) {
                    throw ex;
                }
                throw new IOException(cause == null ? "存档刷盘失败。" : cause.getMessage(), cause);
            }
        }
        return loaded;
    }

    /**
     * Syncs volatile UiSnapshot after an external background save/restore to ArchiveStore.
     */
    ArchiveUiSnapshot refreshFromStore(ArchiveStore loadedStore, boolean overwritePendingTts) {
        if (loadedStore == null) {
            return uiSnapshot;
        }
        try {
            return extractAndApplySnapshot(loadedStore, overwritePendingTts);
        } catch (Exception ignored) {
            return uiSnapshot;
        }
    }

    private boolean hasDirtyPendingTts() {
        synchronized (stateLock) {
            return pendingTtsOverride != null && ttsMutationSeq != flushedTtsSeq;
        }
    }

    private void cancelScheduledFlushLocked() {
        if (scheduledFlush != null) {
            scheduledFlush.cancel(false);
            scheduledFlush = null;
        }
    }

    private void flushPendingTtsOnFifo() {
        ArchiveStore target = this.store;
        if (target == null) {
            return;
        }
        while (true) {
            boolean desired;
            long seq;
            synchronized (stateLock) {
                scheduledFlush = null;
                if (pendingTtsOverride == null || ttsMutationSeq == flushedTtsSeq) {
                    return;
                }
                desired = pendingTtsOverride;
                seq = ttsMutationSeq;
            }
            try {
                synchronized (target) {
                    JSONObject archive = target.snapshot();
                    JSONObject speech = archive.getJSONObject("settings").getJSONObject("speech");
                    if (speech.optBoolean("enabled", true) != desired) {
                        speech.put("enabled", desired);
                        target.save(archive);
                    }
                }
            } catch (Exception ignored) {
                // Keep snapshot consistent and stop retrying failed I/O in a tight loop.
                synchronized (stateLock) {
                    if (ttsMutationSeq == seq) {
                        flushedTtsSeq = seq;
                    }
                }
                return;
            }
            synchronized (stateLock) {
                flushedTtsSeq = seq;
                if (ttsMutationSeq == seq) {
                    pendingTtsOverride = null;
                    return;
                }
                // A newer toggle arrived while save() was in flight: loop once more with latest value.
            }
        }
    }

    private ArchiveUiSnapshot extractAndApplySnapshot(ArchiveStore loadedStore, boolean overwritePendingTts) throws Exception {
        JSONObject settings = loadedStore.settings();
        JSONObject speech = settings.optJSONObject("speech");
        boolean diskTts = speech == null || speech.optBoolean("enabled", true);

        synchronized (stateLock) {
            boolean effectiveTts = diskTts;
            if (overwritePendingTts) {
                pendingTtsOverride = null;
                flushedTtsSeq = ttsMutationSeq;
                cancelScheduledFlushLocked();
            } else if (pendingTtsOverride != null && ttsMutationSeq != flushedTtsSeq) {
                effectiveTts = pendingTtsOverride;
            }
            ArchiveUiSnapshot next = ArchiveUiSnapshot.fromSettings(settings, effectiveTts);
            uiSnapshot = next;
            return next;
        }
    }

    @Override
    public void close() {
        synchronized (stateLock) {
            if (closed) {
                return;
            }
            cancelScheduledFlushLocked();
            if (pendingTtsOverride != null && ttsMutationSeq != flushedTtsSeq) {
                try {
                    fifo.execute(this::flushPendingTtsOnFifo);
                } catch (RuntimeException ignored) {
                }
            }
            closed = true;
            fifo.shutdown();
        }
    }
}
