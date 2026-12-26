package com.qiban.companion;

import static org.junit.Assert.*;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;

public class VoiceEnginePoolTest {
    private static final class FakeVoiceEngine implements AutoCloseable {
        final String label;
        final AtomicInteger closeCalls = new AtomicInteger();

        FakeVoiceEngine(String label) {
            this.label = label;
        }

        @Override
        public void close() {
            closeCalls.incrementAndGet();
        }
    }

    @Test
    public void lruEvictionAndConfigReplacementInvokeCloseWithoutDuplicateSlots() {
        VoiceEnginePool<FakeVoiceEngine> pool = new VoiceEnginePool<>(2, 0L, () -> false, () -> {});
        try {
            FakeVoiceEngine enyaAuto = new FakeVoiceEngine("enya-auto");
            pool.put("enya_zh", "pack1|zh|100|automatic", enyaAuto);
            assertEquals(1, pool.size());

            // Exact config hit refreshes LRU and keeps engine alive.
            assertSame(enyaAuto, pool.getIfMatching("enya_zh", "pack1|zh|100|automatic"));
            assertEquals(0, enyaAuto.closeCalls.get());

            // Same voice with switched computeMode closes old instance immediately and replaces in place.
            assertNull(pool.getIfMatching("enya_zh", "pack1|zh|100|cpu"));
            assertEquals(1, enyaAuto.closeCalls.get());
            assertEquals(0, pool.size());

            FakeVoiceEngine enyaCpu = new FakeVoiceEngine("enya-cpu");
            pool.put("enya_zh", "pack1|zh|100|cpu", enyaCpu);
            FakeVoiceEngine fenny = new FakeVoiceEngine("fenny");
            pool.put("fenny_zh", "pack1|zh|100|cpu", fenny);
            assertEquals(2, pool.size());

            // Touch enya_zh so fenny_zh becomes eldest, then insert katya_zh -> fenny_zh evicted and closed.
            assertSame(enyaCpu, pool.getIfMatching("enya_zh", "pack1|zh|100|cpu"));
            FakeVoiceEngine katya = new FakeVoiceEngine("katya");
            pool.put("katya_zh", "pack1|zh|100|cpu", katya);

            assertEquals(2, pool.size());
            assertEquals(1, fenny.closeCalls.get());
            assertEquals(0, enyaCpu.closeCalls.get());
            assertEquals(0, katya.closeCalls.get());
            assertEquals(List.of("enya_zh", "katya_zh"), pool.keysSnapshot());
        } finally {
            pool.shutdown(null);
        }
    }

    @Test
    public void releaseAllAndReleaseSharedBertAreIdempotentAndCloseAllEngines() {
        AtomicInteger sharedReleaseCount = new AtomicInteger();
        VoiceEnginePool<FakeVoiceEngine> pool = new VoiceEnginePool<>(3, 0L, () -> false, () -> {});
        FakeVoiceEngine v1 = new FakeVoiceEngine("v1");
        FakeVoiceEngine v2 = new FakeVoiceEngine("v2");
        try {
            pool.put("v1", "cfg", v1);
            pool.put("v2", "cfg", v2);
            assertEquals(2, pool.size());

            pool.releaseAll(() -> {
                NeuralVoice.releaseSharedBert();
                sharedReleaseCount.incrementAndGet();
            });
            assertEquals(0, pool.size());
            assertEquals(1, v1.closeCalls.get());
            assertEquals(1, v2.closeCalls.get());
            assertEquals(1, sharedReleaseCount.get());
            assertFalse(NeuralVoice.isSharedBertResident());

            // Calling releaseAll repeatedly on an empty pool must remain safe and never double-close.
            pool.releaseAll(() -> {
                NeuralVoice.releaseSharedBert();
                sharedReleaseCount.incrementAndGet();
            });
            assertEquals(0, pool.size());
            assertEquals(1, v1.closeCalls.get());
            assertEquals(1, v2.closeCalls.get());
            assertEquals(2, sharedReleaseCount.get());
            assertFalse(NeuralVoice.isSharedBertResident());
        } finally {
            pool.shutdown(null);
        }

        // Calling releaseAll after shutdown must still be safe and idempotent.
        pool.releaseAll(NeuralVoice::releaseSharedBert);
        assertEquals(0, pool.size());
    }

    @Test
    public void idleAutoUnloadFiresWhenQuietAndSkipsWhileBusy() throws Exception {
        AtomicBoolean busy = new AtomicBoolean(true);
        CountDownLatch released = new CountDownLatch(1);
        VoiceEnginePool<FakeVoiceEngine> pool = new VoiceEnginePool<>(2, 60L, busy::get, released::countDown);
        FakeVoiceEngine eng = new FakeVoiceEngine("enya");
        try {
            pool.onActivityStarted();
            pool.put("enya_zh", "cfg", eng);
            pool.onActivityFinished();

            // Still busy playing audio -> idle timer must NOT unload.
            assertFalse(released.await(150L, TimeUnit.MILLISECONDS));
            assertEquals(1, pool.size());
            assertEquals(0, eng.closeCalls.get());

            // Playback completes -> re-armed idle timer unloads pool and invokes shared BERT release hook.
            busy.set(false);
            pool.scheduleIdleCheckIfNeeded();
            assertTrue(released.await(1_000L, TimeUnit.MILLISECONDS));
            assertEquals(0, pool.size());
            assertEquals(1, eng.closeCalls.get());
        } finally {
            pool.shutdown(null);
        }
    }

    @Test
    public void stageSessionCacheReusesPerVoiceSessionsAndDefersCloseUntilInFlightFinishes() throws Exception {
        AtomicInteger openCount = new AtomicInteger();
        AtomicInteger closeCount = new AtomicInteger();
        NeuralVoiceSessionHolder.StageSessionCache<AutoCloseable> cache =
                new NeuralVoiceSessionHolder.StageSessionCache<>((stage, cancelled) -> {
                    openCount.incrementAndGet();
                    return closeCount::incrementAndGet;
                });

        // Multiple runs on the same stage lazily open ONCE and reuse the cached session.
        assertEquals("run1", cache.runStage("sovits", () -> false, s -> "run1"));
        assertEquals("run2", cache.runStage("sovits", () -> false, s -> "run2"));
        assertEquals("enc1", cache.runStage("encoder", () -> false, s -> "enc1"));
        assertEquals(2, openCount.get());
        assertEquals(2, cache.cachedCount());
        assertEquals(0, closeCount.get());

        // Closing while a stage is in flight defers native session.close() until the stage exits!
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        Thread worker = new Thread(() -> {
            try {
                cache.runStage("step", () -> false, s -> {
                    entered.countDown();
                    release.await(5, TimeUnit.SECONDS);
                    return "done";
                });
            } catch (Exception ignored) {
            }
        });
        worker.start();
        assertTrue(entered.await(2, TimeUnit.SECONDS));
        assertEquals(3, openCount.get());

        cache.close();
        assertTrue(cache.isClosed());
        assertEquals("Must not close cached sessions while stage is still executing", 0, closeCount.get());

        release.countDown();
        worker.join(2000L);
        assertEquals("All 3 cached stage sessions must close once activeCalls reaches 0", 3, closeCount.get());
        assertEquals(0, cache.cachedCount());

        // Subsequent runs after close must immediately fail with InterruptedException.
        assertThrows(InterruptedException.class, () -> cache.runStage("encoder", () -> false, s -> "nope"));
    }
}
