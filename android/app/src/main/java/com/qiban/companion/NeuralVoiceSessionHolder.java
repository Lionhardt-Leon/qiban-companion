package com.qiban.companion;

import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import ai.onnxruntime.providers.NNAPIFlags;
import java.io.File;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;

/**
 * Per-voice lazy-cached {@link OrtSession} holder for {@link NeuralVoice}
 * ({@code gpt_encoder.onnx}, {@code gpt_step.onnx}, {@code sovits.onnx}).
 * Eliminates repeated ONNX graph compilation across streaming chunks while preserving
 * strict Wave 1A memory governance via {@link VoiceEnginePool} LRU eviction, 180s idle unload,
 * and race-safe deferred close when an in-flight synthesis call is still exiting.
 */
final class NeuralVoiceSessionHolder implements AutoCloseable {
    interface StageOpener<S extends AutoCloseable> {
        S open(String stageName, BooleanSupplier cancelled) throws Exception;
    }

    interface StageRunner<S extends AutoCloseable, T> {
        T run(S session) throws Exception;
    }

    /**
     * Reusable reference-counted lazy session cache with acyclic lock order ({@code createLock -> stateLock}).
     * Guarantees zero native use-after-free if {@link #close()} races with an active stage execution.
     */
    static final class StageSessionCache<S extends AutoCloseable> implements AutoCloseable {
        private final Object stateLock = new Object();
        private final Object createLock = new Object();
        private final Map<String, S> sessions = new HashMap<>(4);
        private final StageOpener<S> opener;
        private boolean closed = false;
        private int activeCalls = 0;

        StageSessionCache(StageOpener<S> opener) {
            this.opener = opener;
        }

        <T> T runStage(String stageName, BooleanSupplier cancelled, StageRunner<S, T> runner) throws Exception {
            checkCancelled(cancelled);
            synchronized (stateLock) {
                if (closed) {
                    throw new InterruptedException("语音引擎已释放。");
                }
                activeCalls++;
            }
            try {
                S session = getOrCreateSession(stageName, cancelled);
                checkCancelled(cancelled);
                return runner.run(session);
            } finally {
                List<S> toClose = null;
                synchronized (stateLock) {
                    activeCalls = Math.max(0, activeCalls - 1);
                    if (closed && activeCalls == 0 && !sessions.isEmpty()) {
                        toClose = new ArrayList<>(sessions.values());
                        sessions.clear();
                    }
                }
                closeAllQuietly(toClose);
            }
        }

        int cachedCount() {
            synchronized (stateLock) {
                return sessions.size();
            }
        }

        boolean isClosed() {
            synchronized (stateLock) {
                return closed;
            }
        }

        @Override
        public void close() {
            List<S> toClose = null;
            synchronized (stateLock) {
                if (closed) {
                    return;
                }
                closed = true;
                if (activeCalls == 0 && !sessions.isEmpty()) {
                    toClose = new ArrayList<>(sessions.values());
                    sessions.clear();
                }
            }
            closeAllQuietly(toClose);
        }

        private S getOrCreateSession(String stageName, BooleanSupplier cancelled) throws Exception {
            synchronized (stateLock) {
                if (closed) {
                    throw new InterruptedException("语音引擎已释放。");
                }
                S existing = sessions.get(stageName);
                if (existing != null) {
                    return existing;
                }
            }
            synchronized (createLock) {
                synchronized (stateLock) {
                    if (closed) {
                        throw new InterruptedException("语音引擎已释放。");
                    }
                    S existing = sessions.get(stageName);
                    if (existing != null) {
                        return existing;
                    }
                }
                checkCancelled(cancelled);
                S created = opener.open(stageName, cancelled);
                boolean shouldDiscard = false;
                synchronized (stateLock) {
                    if (closed) {
                        shouldDiscard = true;
                    } else {
                        S raceWinner = sessions.putIfAbsent(stageName, created);
                        if (raceWinner != null) {
                            shouldDiscard = true;
                            created = raceWinner;
                        }
                    }
                }
                if (shouldDiscard) {
                    closeQuietly(created);
                    if (isClosed()) {
                        throw new InterruptedException("语音引擎已释放。");
                    }
                }
                return created;
            }
        }

        private static void checkCancelled(BooleanSupplier cancelled) throws InterruptedException {
            if ((cancelled != null && cancelled.getAsBoolean()) || Thread.currentThread().isInterrupted()) {
                throw new InterruptedException("朗读已停止。");
            }
        }

        private static <S extends AutoCloseable> void closeAllQuietly(List<S> list) {
            if (list == null) {
                return;
            }
            for (S session : list) {
                closeQuietly(session);
            }
        }

        private static void closeQuietly(AutoCloseable handle) {
            if (handle == null) {
                return;
            }
            try {
                handle.close();
            } catch (Exception ignored) {
            }
        }
    }

    private final OrtEnvironment env;
    private final File modelDir;
    private final boolean accelerated;
    private final int threads;
    private final StageSessionCache<OrtSession> cache;
    private volatile String sovitsBackend;
    private volatile boolean sovitsFallback = false;

    NeuralVoiceSessionHolder(OrtEnvironment env, File modelDir, boolean accelerated, int threads) {
        this.env = env;
        this.modelDir = modelDir;
        this.accelerated = accelerated;
        this.threads = threads;
        this.sovitsBackend = "CPU(" + threads + "T)";
        this.cache = new StageSessionCache<>(this::openOrtStageSession);
    }

    <T> T runStage(String stageName, BooleanSupplier cancelled, StageRunner<OrtSession, T> runner) throws Exception {
        return cache.runStage(stageName, cancelled, runner);
    }

    String sovitsBackend() {
        return sovitsBackend;
    }

    boolean sovitsFallback() {
        return sovitsFallback;
    }

    int cachedSessionCount() {
        return cache.cachedCount();
    }

    @Override
    public void close() {
        cache.close();
    }

    static OrtSession.SessionOptions createOptions(String stage, boolean nnapi, int threads) throws OrtException {
        OrtSession.SessionOptions options = new OrtSession.SessionOptions();
        options.setIntraOpNumThreads(threads);
        options.setInterOpNumThreads(1);
        options.setMemoryPatternOptimization(false);
        options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
        if (nnapi && ("bert".equals(stage) || "sovits".equals(stage))) {
            try {
                options.addNnapi(EnumSet.of(NNAPIFlags.CPU_DISABLED));
            } catch (OrtException ignored) {
            }
        }
        return options;
    }

    static boolean closeResourcesOnce(AtomicBoolean closedFlag, Map<?, ?> cache, AutoCloseable... ownedHandles) {
        if (!closedFlag.compareAndSet(false, true)) {
            return false;
        }
        if (cache != null) {
            cache.clear();
        }
        if (ownedHandles != null) {
            for (AutoCloseable handle : ownedHandles) {
                if (handle != null) {
                    try {
                        handle.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }
        return true;
    }

    private OrtSession openOrtStageSession(String stageName, BooleanSupplier cancelled) throws Exception {
        File file = new File(
                modelDir,
                "encoder".equals(stageName)
                        ? "gpt_encoder.onnx"
                        : ("step".equals(stageName) ? "gpt_step.onnx" : "sovits.onnx")
        );
        try (OrtSession.SessionOptions options = createOptions(stageName, accelerated, threads)) {
            OrtSession session = env.createSession(file.getPath(), options);
            if (accelerated && "sovits".equals(stageName)) {
                sovitsBackend = "NNAPI+CPU(" + threads + "T)";
                sovitsFallback = false;
            }
            return session;
        } catch (OrtException error) {
            if (!accelerated || !"sovits".equals(stageName)) {
                throw error;
            }
            if ((cancelled != null && cancelled.getAsBoolean()) || Thread.currentThread().isInterrupted()) {
                throw new InterruptedException("朗读已停止。");
            }
            sovitsFallback = true;
            sovitsBackend = "CPU(" + threads + "T)";
            try (OrtSession.SessionOptions fallbackOptions = createOptions(stageName, false, threads)) {
                return env.createSession(file.getPath(), fallbackOptions);
            }
        }
    }
}
