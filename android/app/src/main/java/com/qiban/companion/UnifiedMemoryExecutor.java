package com.qiban.companion;

import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import java.util.function.LongSupplier;

/**
 * Pure-JVM single-threaded serial background executor ("qiban-memory-sqlite") with
 * strict closed-state anti-resurrection guard and final TRUNCATE + close sequencing.
 */
final class UnifiedMemoryExecutor {
    @FunctionalInterface
    interface ThrowingRunnable {
        void run() throws Exception;
    }

    private final UnifiedMemoryStoreOps store;
    private final UnifiedMemoryWalPolicy walPolicy;
    private final BooleanSupplier mainThreadChecker;
    private final LongSupplier wallClockMs;
    private final ExecutorService worker;
    private final AtomicBoolean closed = new AtomicBoolean(false);
    private final CompletableFuture<Void> closeFuture = new CompletableFuture<>();
    private final AtomicReference<UnifiedMemoryStoreOps.OffMainObserver> observerRef = new AtomicReference<>();

    UnifiedMemoryExecutor(
            UnifiedMemoryStoreOps store,
            UnifiedMemoryWalPolicy walPolicy,
            BooleanSupplier mainThreadChecker,
            LongSupplier wallClockMs
    ) {
        this.store = store;
        this.walPolicy = walPolicy;
        this.mainThreadChecker = mainThreadChecker != null ? mainThreadChecker : () -> false;
        this.wallClockMs = wallClockMs != null ? wallClockMs : System::currentTimeMillis;
        this.worker = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "qiban-memory-sqlite");
            t.setDaemon(true);
            return t;
        });
    }

    void setObserver(UnifiedMemoryStoreOps.OffMainObserver observer) {
        observerRef.set(observer);
    }

    boolean isClosed() {
        return closed.get();
    }

    boolean isMainThread() {
        return mainThreadChecker.getAsBoolean();
    }

    long nowMs() {
        return wallClockMs.getAsLong();
    }

    long nowSec() {
        return wallClockMs.getAsLong() / 1000L;
    }

    void enqueue(String op, ThrowingRunnable task) {
        if (closed.get()) {
            return;
        }
        try {
            worker.execute(() -> {
                if (closed.get()) {
                    return;
                }
                recordObserver(op);
                try {
                    task.run();
                } catch (Throwable ignored) {
                }
            });
        } catch (RuntimeException ignored) {
        }
    }

    <T> CompletableFuture<T> submit(String op, Callable<T> task, T fallback) {
        CompletableFuture<T> future = new CompletableFuture<>();
        if (closed.get()) {
            future.complete(fallback);
            return future;
        }
        try {
            worker.execute(() -> {
                if (closed.get()) {
                    future.complete(fallback);
                    return;
                }
                recordObserver(op);
                try {
                    future.complete(task.call());
                } catch (Throwable ignored) {
                    future.complete(fallback);
                }
            });
        } catch (RuntimeException rejected) {
            future.complete(fallback);
        }
        return future;
    }

    <T> T await(String op, Callable<T> task, T fallback, long timeoutMs) {
        if (closed.get()) {
            return fallback;
        }
        try {
            return submit(op, task, fallback).get(Math.max(50L, timeoutMs), TimeUnit.MILLISECONDS);
        } catch (Exception ignored) {
            return fallback;
        }
    }

    CompletableFuture<Void> closeAsync() {
        if (!closed.compareAndSet(false, true)) {
            return closeFuture;
        }
        walPolicy.markClosed();
        try {
            worker.execute(() -> {
                try {
                    recordObserver("close.truncate");
                    UnifiedMemoryWalPolicy.CheckpointResult res = store.runCheckpoint(
                            UnifiedMemoryWalPolicy.Mode.TRUNCATE,
                            mainThreadChecker.getAsBoolean()
                    );
                    if (res != null) {
                        walPolicy.recordResult(res, wallClockMs.getAsLong());
                    }
                } catch (Throwable ignored) {
                } finally {
                    try {
                        store.closeDatabase();
                    } catch (Throwable ignored) {
                    }
                    closeFuture.complete(null);
                }
            });
        } catch (RuntimeException rejected) {
            closeFuture.complete(null);
        } finally {
            worker.shutdown();
        }
        return closeFuture;
    }

    void closeAndWaitIfOffMain() {
        CompletableFuture<Void> closing = closeAsync();
        if (!mainThreadChecker.getAsBoolean()) {
            try {
                closing.get(5, TimeUnit.SECONDS);
            } catch (Exception ignored) {
            }
        }
    }

    private void recordObserver(String op) {
        UnifiedMemoryStoreOps.OffMainObserver obs = observerRef.get();
        if (obs != null) {
            obs.onOperation(op, mainThreadChecker.getAsBoolean(), Thread.currentThread().getName());
        }
    }
}
