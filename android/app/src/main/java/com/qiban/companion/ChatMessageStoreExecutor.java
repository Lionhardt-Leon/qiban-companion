package com.qiban.companion;

import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import java.util.function.LongSupplier;

/**
 * Pure-JVM (zero android.*) single-threaded serial background executor
 * ("qiban-chat-store-sqlite") isolated from UnifiedMemoryIndex ("qiban-memory-sqlite").
 * Enforces strict closed-state anti-resurrection and final TRUNCATE + close sequencing.
 */
final class ChatMessageStoreExecutor {
    static final String THREAD_NAME = "qiban-chat-store-sqlite";

    @FunctionalInterface
    interface ThrowingRunnable {
        void run() throws Exception;
    }

    private final ChatMessageStoreOps store;
    private final UnifiedMemoryWalPolicy walPolicy;
    private final BooleanSupplier mainThreadChecker;
    private final LongSupplier wallClockMs;
    private final ExecutorService worker;
    private final AtomicBoolean closed = new AtomicBoolean(false);
    private final CompletableFuture<Void> closeFuture = new CompletableFuture<>();
    private final AtomicReference<ChatMessageStoreOps.OffMainObserver> observerRef = new AtomicReference<>();

    ChatMessageStoreExecutor(
            ChatMessageStoreOps store,
            UnifiedMemoryWalPolicy walPolicy,
            BooleanSupplier mainThreadChecker,
            LongSupplier wallClockMs
    ) {
        this.store = store;
        this.walPolicy = walPolicy;
        this.mainThreadChecker = mainThreadChecker != null ? mainThreadChecker : () -> false;
        this.wallClockMs = wallClockMs != null ? wallClockMs : System::currentTimeMillis;
        this.worker = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, THREAD_NAME);
            t.setDaemon(true);
            return t;
        });
    }

    void setObserver(ChatMessageStoreOps.OffMainObserver observer) {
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

    <T> T awaitOrFallback(String op, Callable<T> task, T fallback, long timeoutMs) {
        if (closed.get()) {
            return fallback;
        }
        try {
            return submit(op, task, fallback).get(Math.max(50L, timeoutMs), TimeUnit.MILLISECONDS);
        } catch (Exception ignored) {
            return fallback;
        }
    }

    <T> T awaitThrowing(String op, Callable<T> task, long timeoutMs)
            throws ChatMessageStoreException {
        if (closed.get()) {
            throw ChatMessageStoreException.storeClosed();
        }
        CompletableFuture<T> future = new CompletableFuture<>();
        try {
            worker.execute(() -> {
                if (closed.get()) {
                    future.completeExceptionally(ChatMessageStoreException.storeClosed());
                    return;
                }
                recordObserver(op);
                try {
                    future.complete(task.call());
                } catch (Throwable err) {
                    future.completeExceptionally(err);
                }
            });
        } catch (RuntimeException rejected) {
            throw ChatMessageStoreException.storeClosed();
        }
        try {
            return future.get(Math.max(100L, timeoutMs), TimeUnit.MILLISECONDS);
        } catch (ExecutionException ee) {
            Throwable cause = ee.getCause();
            if (cause instanceof ChatMessageStoreException cse) {
                throw cse;
            }
            String msg = cause != null && cause.getMessage() != null
                    ? cause.getMessage()
                    : (cause != null ? cause.getClass().getSimpleName() : "execution failed");
            throw new ChatMessageStoreException(
                    ChatMessageStoreException.Kind.SQLITE_FAILURE,
                    msg,
                    cause
            );
        } catch (TimeoutException te) {
            throw ChatMessageStoreException.sqliteFailure("operation timed out: " + op);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw ChatMessageStoreException.sqliteFailure("operation interrupted: " + op);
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
        ChatMessageStoreOps.OffMainObserver obs = observerRef.get();
        if (obs != null) {
            obs.onOperation(op, mainThreadChecker.getAsBoolean(), Thread.currentThread().getName());
        }
    }
}
