package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM unit tests for Phase 9 Wave 1B Slice 1B-3 Android off-main-thread pipelines:
 * 1. ArchiveSessionCoordinator: FIFO cold-load anti-overwrite, lock-free UiSnapshot, coalesced write & onPause/onStop flush.
 * 2. WebMessageBridgeDispatcher: off-UI parse/serialize, per-surface FIFO order, oversized guard & destroy/replace guard.
 * 3. ArSensorPipeline: single-slot coalescing + AtomicBoolean pending throttle, stale recovery & fresh-thread restart lifecycle.
 */
public class AndroidOffMainIoTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void coldStartToggleBeforeDiskLoadNeverOverwritesExistingArchive() throws Exception {
        File root = folder.newFolder("archive-cold");
        ArchiveStore seed = new ArchiveStore(root);
        JSONObject seedJson = seed.snapshot();
        seedJson.put("memories", "必须完整保留的长期记忆");
        seedJson.getJSONArray("messages").put(new JSONObject()
                .put("id", ArchiveStore.uuid())
                .put("role", "user")
                .put("content", "旧档核心对话")
                .put("createdAt", ArchiveStore.now()));
        seedJson.getJSONObject("settings").getJSONObject("personas").put("systemPrompt", "温柔克制");
        seedJson.getJSONObject("settings").getJSONObject("speech").put("enabled", true);
        seed.save(seedJson);

        CountDownLatch loadStarted = new CountDownLatch(1);
        CountDownLatch releaseLoad = new CountDownLatch(1);
        CountDownLatch readyNotified = new CountDownLatch(1);

        try (ArchiveSessionCoordinator coordinator = new ArchiveSessionCoordinator(true, 20L)) {
            coordinator.startColdLoad(
                    () -> {
                        loadStarted.countDown();
                        assertTrue(releaseLoad.await(5, TimeUnit.SECONDS));
                        return new ArchiveStore(root);
                    },
                    snap -> readyNotified.countDown(),
                    err -> fail("Unexpected cold load error: " + err)
            );

            assertTrue(loadStarted.await(5, TimeUnit.SECONDS));
            // Toggle TTS immediately on caller thread BEFORE cold load finishes -> must not block or overwrite!
            boolean next = coordinator.toggleTtsEnabled();
            assertFalse(next);
            assertFalse(coordinator.isTtsEnabled());

            releaseLoad.countDown();
            assertTrue(readyNotified.await(5, TimeUnit.SECONDS));
            coordinator.flushAsync().get(5, TimeUnit.SECONDS);

            // Reopen from disk to prove existing memories/messages survived and TTS toggle persisted cleanly.
            ArchiveStore reopened = new ArchiveStore(root);
            JSONObject disk = reopened.snapshot();
            assertEquals("必须完整保留的长期记忆", disk.getString("memories"));
            assertEquals(1, disk.getJSONArray("messages").length());
            assertEquals("旧档核心对话", disk.getJSONArray("messages").getJSONObject(0).getString("content"));
            assertFalse(disk.getJSONObject("settings").getJSONObject("speech").getBoolean("enabled"));
            assertEquals("温柔克制", coordinator.uiSnapshot().systemPrompt);
        }
    }

    @Test
    public void coalescedTtsWritesAndImmediateFlushOnPauseStopAvoidLockConvoy() throws Exception {
        File root = folder.newFolder("archive-flush");
        ArchiveStore prebuilt = new ArchiveStore(root);

        // Long 60s coalesce window proves flushAsync() (onPause/onStop) flushes immediately without waiting.
        try (ArchiveSessionCoordinator coordinator = new ArchiveSessionCoordinator(true, 60_000L)) {
            coordinator.startColdLoad(() -> prebuilt, null, err -> fail("Unexpected error: " + err));
            ArchiveStore loaded = coordinator.awaitStore();
            assertSame(prebuilt, loaded);

            // Simulate another background thread holding synchronized(store) during heavy save/fsync.
            CountDownLatch lockHeld = new CountDownLatch(1);
            CountDownLatch releaseStoreLock = new CountDownLatch(1);
            Thread holder = new Thread(() -> {
                synchronized (loaded) {
                    lockHeld.countDown();
                    try {
                        releaseStoreLock.await(5, TimeUnit.SECONDS);
                    } catch (InterruptedException ignored) {
                    }
                }
            });
            holder.start();
            assertTrue(lockHeld.await(5, TimeUnit.SECONDS));

            // UI thread reads (globalPromptSync, isTtsEnabled) and rapid toggles must NEVER block on store lock!
            long t0 = System.nanoTime();
            JSONObject promptSync = coordinator.uiSnapshot().globalPromptSyncJson();
            assertEquals("globalPromptSync", promptSync.getString("type"));
            coordinator.setTtsEnabled(false);
            coordinator.setTtsEnabled(true);
            coordinator.setTtsEnabled(false);
            long elapsedMs = (System.nanoTime() - t0) / 1_000_000L;
            assertTrue("UI snapshot read & toggle must be lock-free, took " + elapsedMs + "ms", elapsedMs < 200L);
            assertFalse(coordinator.isTtsEnabled());

            releaseStoreLock.countDown();
            holder.join(5_000L);

            // Simulate onPause()/onStop() immediate background flush well ahead of the 60s debounce window.
            coordinator.flushAsync().get(5, TimeUnit.SECONDS);
            ArchiveStore disk = new ArchiveStore(root);
            assertFalse(disk.settings().getJSONObject("speech").getBoolean("enabled"));
        }
    }

    @Test
    public void webMessageDispatcherPreservesSurfaceFifoOffloadsParsingAndGuardsDestruction() throws Exception {
        ExecutorService io = Executors.newFixedThreadPool(2);
        ExecutorService tts = Executors.newFixedThreadPool(1);
        ExecutorService ui = Executors.newSingleThreadExecutor(r -> new Thread(r, "fake-ui-thread"));
        try {
            AtomicBoolean valid = new AtomicBoolean(true);
            Object token = new Object();
            List<String> execOrder = new CopyOnWriteArrayList<>();
            List<String> execThreads = new CopyOnWriteArrayList<>();
            List<String> replyThreads = new CopyOnWriteArrayList<>();
            List<String> replies = new CopyOnWriteArrayList<>();
            CountDownLatch fifoDone = new CountDownLatch(4);
            CountDownLatch ackDone = new CountDownLatch(1);
            AtomicReference<String> ackId = new AtomicReference<>();

            WebMessageBridgeDispatcher dispatcher = new WebMessageBridgeDispatcher(
                    new WebMessageBridgeDispatcher.Host() {
                        @Override
                        public boolean isSurfaceValid(String surface, Object webToken) {
                            return valid.get() && webToken == token;
                        }

                        @Override
                        public void onAck(String id) {
                            ackId.set(id);
                            ackDone.countDown();
                        }

                        @Override
                        public JSONObject executeCommand(String surface, String channel, JSONObject body) throws Exception {
                            execThreads.add(Thread.currentThread().getName());
                            String seq = body.getString("seq");
                            if ("1".equals(seq)) {
                                Thread.sleep(30L); // Delay first write to prove #2..#4 wait in FIFO order.
                            }
                            execOrder.add(seq);
                            return new JSONObject().put("seq", seq);
                        }

                        @Override
                        public String formatError(Throwable error) {
                            return error.getMessage();
                        }
                    },
                    ui,
                    io,
                    tts,
                    1024
            );

            // Submit 4 ordered persist messages + 1 ack from fake-ui-thread.
            for (int i = 1; i <= 4; i++) {
                String msg = new JSONObject()
                        .put("id", "m-" + i)
                        .put("channel", "qibanChat")
                        .put("body", new JSONObject().put("command", "persist").put("seq", String.valueOf(i)))
                        .toString();
                dispatcher.submit("chat", token, msg, payload -> {
                    replyThreads.add(Thread.currentThread().getName());
                    replies.add(payload);
                    fifoDone.countDown();
                });
            }
            dispatcher.submit("chat", token, "{\"id\":\"ack-42\",\"channel\":\"ack\",\"body\":{}}", payload -> fail("ack has no reply"));

            assertTrue(fifoDone.await(5, TimeUnit.SECONDS));
            assertTrue(ackDone.await(5, TimeUnit.SECONDS));
            assertEquals(List.of("1", "2", "3", "4"), execOrder);
            assertEquals("ack-42", ackId.get());
            for (String t : execThreads) {
                assertFalse("Command execution must run off UI thread", "fake-ui-thread".equals(t));
            }
            for (String t : replyThreads) {
                assertEquals("Reply postMessage must be delivered on UI thread", "fake-ui-thread", t);
            }
            assertEquals(4, replies.size());

            // Oversized message rejected immediately without enqueuing.
            CountDownLatch oversizeReply = new CountDownLatch(1);
            AtomicReference<String> oversizePayload = new AtomicReference<>();
            dispatcher.submit("chat", token, "x".repeat(1025), payload -> {
                oversizePayload.set(payload);
                oversizeReply.countDown();
            });
            assertTrue(oversizeReply.await(5, TimeUnit.SECONDS));
            assertTrue(oversizePayload.get().contains("本地消息过大"));

            // Destruction / WebView replacement guard drops in-flight replies cleanly.
            CountDownLatch dropStarted = new CountDownLatch(1);
            CountDownLatch releaseDrop = new CountDownLatch(1);
            AtomicInteger droppedReplies = new AtomicInteger();
            WebMessageBridgeDispatcher guarded = new WebMessageBridgeDispatcher(
                    new WebMessageBridgeDispatcher.Host() {
                        @Override public boolean isSurfaceValid(String s, Object t) { return valid.get() && t == token; }
                        @Override public void onAck(String id) {}
                        @Override public JSONObject executeCommand(String s, String c, JSONObject b) throws Exception {
                            dropStarted.countDown();
                            releaseDrop.await(5, TimeUnit.SECONDS);
                            return new JSONObject().put("ok", true);
                        }
                        @Override public String formatError(Throwable e) { return e.getMessage(); }
                    },
                    ui, io, tts
            );
            guarded.submit("home", token, "{\"id\":\"g1\",\"channel\":\"home\",\"body\":{\"command\":\"ping\"}}", p -> droppedReplies.incrementAndGet());
            assertTrue(dropStarted.await(5, TimeUnit.SECONDS));
            valid.set(false);
            releaseDrop.countDown();
            Thread.sleep(60L);
            assertEquals("Destroyed/replaced surface must never deliver reply", 0, droppedReplies.get());

            dispatcher.shutdownNow();
            guarded.shutdownNow();
        } finally {
            io.shutdownNow();
            tts.shutdownNow();
            ui.shutdownNow();
        }
    }

    @Test
    public void arSensorPipelineCoalescesFramesAndCreatesFreshThreadOnRestart() {
        AtomicLong fakeClockNs = new AtomicLong(1_000_000_000L);
        List<String> lifecycleEvents = Collections.synchronizedList(new ArrayList<>());
        AtomicInteger threadSequence = new AtomicInteger();
        List<Integer> startedIds = new ArrayList<>();
        List<String> dispatchedFrames = new ArrayList<>();
        List<Runnable> pendingCompletions = new ArrayList<>();

        ArSensorPipeline pipeline = new ArSensorPipeline(
                () -> {
                    int id = threadSequence.incrementAndGet();
                    startedIds.add(id);
                    lifecycleEvents.add("create:" + id);
                    AtomicBoolean quit = new AtomicBoolean(false);
                    return new ArSensorPipeline.SensorThreadHandle() {
                        @Override public void registerSensors() {
                            assertFalse("Never register sensors on a quit thread", quit.get());
                            lifecycleEvents.add("register:" + id);
                        }
                        @Override public void unregisterSensors() {
                            assertFalse("Unregister must happen BEFORE quitSafely", quit.get());
                            lifecycleEvents.add("unregister:" + id);
                        }
                        @Override public void post(Runnable task) {}
                        @Override public void postDelayed(Runnable task, long delayMs) {}
                        @Override public void removeCallbacks(Runnable task) { lifecycleEvents.add("clear:" + id); }
                        @Override public void quitSafely() {
                            assertTrue("quitSafely must be called once per thread", quit.compareAndSet(false, true));
                            lifecycleEvents.add("quit:" + id);
                        }
                    };
                },
                (script, onConsumed) -> {
                    dispatchedFrames.add(script);
                    pendingCompletions.add(onConsumed);
                },
                fakeClockNs::get,
                14_000_000L,
                250_000_000L
        );

        assertTrue(pipeline.start(null, 0L));
        assertEquals(List.of(1), startedIds);

        // Blast 200 high-frequency frames while frame #1 is still in flight on WebView.
        for (int i = 1; i <= 200; i++) {
            pipeline.submitFrame("frame-" + i);
        }
        assertEquals("Only one frame may be in flight at a time", 1, dispatchedFrames.size());
        assertEquals("frame-1", dispatchedFrames.get(0));
        assertTrue(pipeline.isPending());

        // Completing frame #1 drains ONLY the latest overwritten frame (#200), dropping #2..#199.
        pendingCompletions.get(0).run();
        assertEquals(2, dispatchedFrames.size());
        assertEquals("frame-200", dispatchedFrames.get(1));

        // Stale-flight watchdog (>250ms) recovers if WebView drops a callback, and late callback is ignored.
        fakeClockNs.addAndGet(300_000_000L);
        pipeline.submitFrame("frame-201");
        assertEquals(3, dispatchedFrames.size());
        assertEquals("frame-201", dispatchedFrames.get(2));
        pendingCompletions.get(1).run(); // Late stale callback from frame-200 must be ignored.
        assertEquals(3, dispatchedFrames.size());
        pendingCompletions.get(2).run();
        assertFalse(pipeline.isPending());

        // Pause -> Resume -> Stop -> Start must always unregister BEFORE quitSafely and create brand-new threads.
        pipeline.stop();
        assertTrue(pipeline.start(null, 0L));
        pipeline.stop();
        assertTrue(pipeline.start(null, 0L));
        pipeline.close();
        assertFalse("Closed pipeline must refuse subsequent start()", pipeline.start(null, 0L));

        assertEquals(List.of(1, 2, 3), startedIds);
        assertEquals(
                List.of(
                        "create:1", "register:1", "unregister:1", "quit:1",
                        "create:2", "register:2", "unregister:2", "quit:2",
                        "create:3", "register:3", "unregister:3", "quit:3"
                ),
                lifecycleEvents
        );
    }
}
