package com.qiban.companion;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

/**
 * Thread-safe LRU pool for offline voice engines keyed strictly by canonical voice ID.
 * Replaces old instances in place when runtime config changes, explicitly calls {@link AutoCloseable#close()}
 * on eviction/replacement/release, and schedules idle auto-unload after inactivity.
 */
final class VoiceEnginePool<V extends AutoCloseable> {
    static final long DEFAULT_IDLE_TIMEOUT_MS = 180_000L;

    private static final class Entry<V> {
        final String configKey;
        final V engine;

        Entry(String configKey, V engine) {
            this.configKey = configKey;
            this.engine = engine;
        }
    }

    private final Object lock = new Object();
    private final int maxResident;
    private final long idleTimeoutMs;
    private final BooleanSupplier busyCheck;
    private final Runnable onIdleRelease;
    private final LinkedHashMap<String, Entry<V>> entries;
    private final ScheduledExecutorService scheduler;

    private ScheduledFuture<?> idleFuture;
    private int activeCount = 0;
    private long activityEpoch = 0L;
    private boolean shutdown = false;

    VoiceEnginePool(int maxResident, long idleTimeoutMs, BooleanSupplier busyCheck, Runnable onIdleRelease) {
        this.maxResident = Math.max(1, maxResident);
        this.idleTimeoutMs = idleTimeoutMs;
        this.busyCheck = busyCheck != null ? busyCheck : () -> false;
        this.onIdleRelease = onIdleRelease != null ? onIdleRelease : () -> {};
        this.entries = new LinkedHashMap<>(Math.max(4, this.maxResident + 1), 0.75f, true);
        this.scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "qiban-voice-pool-idle");
            t.setDaemon(true);
            return t;
        });
    }

    int limit() {
        return maxResident;
    }

    int size() {
        synchronized (lock) {
            return entries.size();
        }
    }

    List<String> keysSnapshot() {
        synchronized (lock) {
            return new ArrayList<>(entries.keySet());
        }
    }

    List<V> valuesSnapshot() {
        synchronized (lock) {
            ArrayList<V> out = new ArrayList<>(entries.size());
            for (Entry<V> e : entries.values()) {
                out.add(e.engine);
            }
            return out;
        }
    }

    /**
     * Returns the cached engine if both canonical voice key and config fingerprint match.
     * If the same voice exists with a different config, removes and closes the old engine first.
     */
    V getIfMatching(String voiceKey, String configKey) {
        V stale = null;
        synchronized (lock) {
            Entry<V> existing = entries.get(voiceKey);
            if (existing == null) {
                return null;
            }
            if (Objects.equals(existing.configKey, configKey)) {
                return existing.engine;
            }
            entries.remove(voiceKey);
            stale = existing.engine;
        }
        closeQuietly(stale);
        return null;
    }

    /**
     * Stores an engine under the canonical voice key, closing any replaced instance or LRU-evicted entries.
     */
    void put(String voiceKey, String configKey, V engine) {
        List<V> toClose = new ArrayList<>();
        synchronized (lock) {
            if (shutdown) {
                toClose.add(engine);
            } else {
                Entry<V> previous = entries.put(voiceKey, new Entry<>(configKey, engine));
                if (previous != null && previous.engine != engine) {
                    toClose.add(previous.engine);
                }
                while (entries.size() > maxResident) {
                    Iterator<Map.Entry<String, Entry<V>>> it = entries.entrySet().iterator();
                    Map.Entry<String, Entry<V>> victim = null;
                    while (it.hasNext()) {
                        Map.Entry<String, Entry<V>> candidate = it.next();
                        if (!Objects.equals(candidate.getKey(), voiceKey) || maxResident <= 0) {
                            victim = candidate;
                            it.remove();
                            break;
                        }
                    }
                    if (victim == null) {
                        break;
                    }
                    toClose.add(victim.getValue().engine);
                }
            }
        }
        for (V old : toClose) {
            closeQuietly(old);
        }
    }

    void onActivityStarted() {
        synchronized (lock) {
            activeCount++;
            activityEpoch++;
            cancelIdleLocked();
        }
    }

    void onActivityFinished() {
        synchronized (lock) {
            activeCount = Math.max(0, activeCount - 1);
            if (activeCount == 0) {
                scheduleIdleLocked();
            }
        }
    }

    void scheduleIdleCheckIfNeeded() {
        synchronized (lock) {
            if (activeCount == 0) {
                scheduleIdleLocked();
            }
        }
    }

    void releaseAll(Runnable onAfterClear) {
        List<V> removed;
        synchronized (lock) {
            cancelIdleLocked();
            removed = drainEntriesLocked();
        }
        for (V engine : removed) {
            closeQuietly(engine);
        }
        if (onAfterClear != null) {
            onAfterClear.run();
        }
    }

    void shutdown(Runnable onAfterClear) {
        List<V> removed;
        synchronized (lock) {
            shutdown = true;
            cancelIdleLocked();
            removed = drainEntriesLocked();
        }
        for (V engine : removed) {
            closeQuietly(engine);
        }
        if (onAfterClear != null) {
            onAfterClear.run();
        }
        scheduler.shutdownNow();
    }

    private void scheduleIdleLocked() {
        cancelIdleLocked();
        if (shutdown || idleTimeoutMs <= 0L || activeCount > 0) {
            return;
        }
        final long expectedEpoch = activityEpoch;
        try {
            idleFuture = scheduler.schedule(() -> runIdleCleanup(expectedEpoch), idleTimeoutMs, TimeUnit.MILLISECONDS);
        } catch (RuntimeException ignored) {
            idleFuture = null;
        }
    }

    private void runIdleCleanup(long expectedEpoch) {
        List<V> removed;
        synchronized (lock) {
            if (shutdown || activeCount > 0 || activityEpoch != expectedEpoch || busyCheck.getAsBoolean()) {
                return;
            }
            idleFuture = null;
            removed = drainEntriesLocked();
        }
        for (V engine : removed) {
            closeQuietly(engine);
        }
        onIdleRelease.run();
    }

    private List<V> drainEntriesLocked() {
        if (entries.isEmpty()) {
            return List.of();
        }
        List<V> out = new ArrayList<>(entries.size());
        for (Entry<V> e : entries.values()) {
            out.add(e.engine);
        }
        entries.clear();
        return out;
    }

    private void cancelIdleLocked() {
        if (idleFuture != null) {
            idleFuture.cancel(false);
            idleFuture = null;
        }
    }

    private static void closeQuietly(AutoCloseable resource) {
        if (resource == null) {
            return;
        }
        try {
            resource.close();
        } catch (Exception ignored) {
        }
    }
}
