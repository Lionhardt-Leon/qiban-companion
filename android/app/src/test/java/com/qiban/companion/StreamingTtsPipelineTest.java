package com.qiban.companion;

import static org.junit.Assert.*;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONObject;
import org.junit.Test;

/**
 * Pure-JVM JUnit suite testing {@link StreamingTtsPipeline} end-to-end with deterministic mocks:
 * fast TTFA &amp; Lookahead=1 overlap, barge-in 20ms fade-out + cooperative cancel + stale PCM drop,
 * group-voice FIFO floor relay + cross-speaker lookahead + cancelTurn, Bluetooth privacy guard,
 * and {@link VoiceEnginePool} idle auto-unload compatibility.
 * Zero {@code android.*} imports; compiles and runs under standalone JDK 17 without {@code android.jar}.
 */
public class StreamingTtsPipelineTest {
    private static final String THREE_CHUNK_SAMPLE =
            "今天外面的阳光特别温柔，我们待会儿一起去海边散散步顺便买两杯冰拿铁坐在长椅上吹海风吧。晚上回去再一起做一顿热乎乎的晚餐怎么样，感觉今天一切都会很顺利呢！";

    @Test
    public void pipelineFirstChunkTtfaLookaheadOverlapAndEventOrdering() throws Exception {
        StreamingTtsTestMocks.MockSynthesizer synth = new StreamingTtsTestMocks.MockSynthesizer(35L, 4);
        StreamingTtsTestMocks.MockPcmPlayer sink = new StreamingTtsTestMocks.MockPcmPlayer(110L);
        List<StreamingTtsEvent> events = new CopyOnWriteArrayList<>();
        StreamingTtsTelemetryStore telemetry = new StreamingTtsTelemetryStore();

        try (StreamingTtsPipeline pipeline = new StreamingTtsPipeline(
                synth, sink, telemetry, events::add, null
        )) {
            pipeline.speakFullText(
                    "t1", "hq:enya_zh", THREE_CHUNK_SAMPLE,
                    StreamingTtsContract.Priority.USER_REPLY, "zh", 1.0f, "neutral", "delicate", true, null
            );

            assertTrue(StreamingTtsTestMocks.waitUntil(3000L, () -> events.stream().anyMatch(
                    e -> e.kind == StreamingTtsEvent.Kind.TURN_FINISHED && "t1".equals(e.turnId)
            )));

            List<StreamingTtsTestMocks.SynthTrace> traces = synth.tracesSnapshot();
            List<StreamingTtsTestMocks.PlayRecord> plays = sink.recordsSnapshot();
            assertEquals(3, traces.size());
            assertEquals(List.of(0, 1, 2), plays.stream().map(StreamingTtsTestMocks.PlayRecord::chunkIndex).toList());
            assertEquals(1, sink.maxConcurrent());

            // Chunk 0 started playing BEFORE Chunk 1 and Chunk 2 finished synthesis (fast TTFA).
            assertTrue(plays.get(0).startedNanos() < traces.get(1).finishedNanos());
            assertTrue(plays.get(0).startedNanos() < traces.get(2).finishedNanos());

            // Lookahead=1: Chunk 1 started synthesizing BEFORE Chunk 0 finished playing.
            assertTrue(traces.get(1).startedNanos() < plays.get(0).endedNanos());

            int startIdx = indexOfEvent(events, StreamingTtsEvent.Kind.PLAYBACK_STARTED, "t1");
            int finishIdx = indexOfEvent(events, StreamingTtsEvent.Kind.TURN_FINISHED, "t1");
            assertTrue(startIdx >= 0 && finishIdx > startIdx);

            JSONObject snap = telemetry.snapshotJson();
            assertEquals("streaming", snap.optString("lastPipelineMode"));
            assertEquals(3, snap.optInt("lastChunkCount"));
            assertFalse(snap.isNull("lastTtfaMs"));
            assertTrue(snap.optInt("lastFirstChunkChars") >= 8);
        }
    }

    @Test
    public void bargeInInterruptsPlaybackCancelsInFlightSynthDropsLatePcmAndQueuedChunks() throws Exception {
        StreamingTtsTestMocks.MockSynthesizer synth = new StreamingTtsTestMocks.MockSynthesizer(220L, 11);
        StreamingTtsTestMocks.MockPcmPlayer sink = new StreamingTtsTestMocks.MockPcmPlayer(300L);
        List<StreamingTtsEvent> events = new CopyOnWriteArrayList<>();
        StreamingTtsTelemetryStore telemetry = new StreamingTtsTelemetryStore();

        try (StreamingTtsPipeline pipeline = new StreamingTtsPipeline(
                synth, sink, telemetry, events::add, null
        )) {
            long epochBefore = pipeline.speakFullText(
                    "barge1", "hq:enya_zh", THREE_CHUNK_SAMPLE,
                    StreamingTtsContract.Priority.USER_REPLY, "zh", 1.0f, "neutral", "delicate", true, null
            );

            assertTrue(StreamingTtsTestMocks.waitUntil(3000L, () ->
                    sink.isPlaying() && synth.activeChunkIndex() == 1
            ));

            double cancelMs = pipeline.bargeIn(StreamingTtsContract.InterruptReason.USER_BARGE_IN);
            long epochAfter = pipeline.currentEpoch();
            Thread.sleep(80L);

            List<StreamingTtsTestMocks.SynthTrace> traces = synth.tracesSnapshot();
            List<StreamingTtsTestMocks.PlayRecord> plays = sink.recordsSnapshot();

            assertTrue(epochAfter > epochBefore);
            assertTrue(sink.fadeStopCount() >= 1);
            assertTrue(sink.lastFadeMs() <= 20);
            assertTrue(cancelMs < 150.0);

            StreamingTtsTestMocks.SynthTrace chunk1 = traces.stream()
                    .filter(t -> t.chunkIndex() == 1).findFirst().orElse(null);
            assertNotNull(chunk1);
            assertTrue(chunk1.cancelledEarly());
            assertTrue(traces.stream().noneMatch(t -> t.chunkIndex() == 2));

            assertEquals(List.of(0), plays.stream().map(StreamingTtsTestMocks.PlayRecord::chunkIndex).toList());
            assertFalse(plays.get(0).completedNormally());
            assertFalse(pipeline.isBusy());
            assertFalse(telemetry.snapshotJson().isNull("lastBargeInCancelMs"));
        }

        // Verify stale late-arriving PCM is dropped even if synthesizer ignores cancellation!
        StreamingTtsTestMocks.MockSynthesizer stubbornSynth = new StreamingTtsTestMocks.MockSynthesizer(120L, 2, true);
        StreamingTtsTestMocks.MockPcmPlayer lateSink = new StreamingTtsTestMocks.MockPcmPlayer(80L);
        try (StreamingTtsPipeline latePipe = new StreamingTtsPipeline(stubbornSynth, lateSink, null, null, null)) {
            latePipe.speakFullText(
                    "late1", "hq:enya_zh", "今天外面的阳光特别温柔，我们去散步吧。",
                    StreamingTtsContract.Priority.USER_REPLY, "zh", 1.0f, "neutral", "delicate", true, null
            );
            assertTrue(StreamingTtsTestMocks.waitUntil(2000L, () -> stubbornSynth.activeChunkIndex() == 0));
            latePipe.bargeIn(StreamingTtsContract.InterruptReason.USER_BARGE_IN);
            Thread.sleep(180L);
            assertTrue("Stale PCM from cancelled epoch must never play", lateSink.recordsSnapshot().isEmpty());
        }
    }

    @Test
    public void groupVoiceFloorSequentialCrossSpeakerPreSynthCancelTurnAndBargeIn() throws Exception {
        StreamingTtsTestMocks.MockSynthesizer synth = new StreamingTtsTestMocks.MockSynthesizer(30L, 3);
        StreamingTtsTestMocks.MockPcmPlayer sink = new StreamingTtsTestMocks.MockPcmPlayer(110L);
        List<StreamingTtsEvent> events = new CopyOnWriteArrayList<>();

        try (StreamingTtsPipeline pipeline = new StreamingTtsPipeline(synth, sink, null, events::add, null)) {
            pipeline.enqueueSpeakerTurn(
                    "speakerA", "hq:enya_zh",
                    "今天外面的阳光特别温柔，我们待会儿一起去海边散散步看看晚霞吧。",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );
            pipeline.enqueueSpeakerTurn(
                    "speakerB", "hq:fenny_zh",
                    "太好啦，我也马上收拾东西跟着一起去！",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );

            assertTrue(StreamingTtsTestMocks.waitUntil(3000L, () -> events.stream().anyMatch(
                    e -> e.kind == StreamingTtsEvent.Kind.TURN_FINISHED && "speakerB".equals(e.turnId)
            )));

            List<StreamingTtsTestMocks.SynthTrace> traces = synth.tracesSnapshot();
            List<StreamingTtsTestMocks.PlayRecord> plays = sink.recordsSnapshot();
            assertEquals(1, sink.maxConcurrent());
            assertEquals(
                    List.of("speakerA:0", "speakerA:1", "speakerB:0"),
                    plays.stream().map(p -> p.turnId() + ":" + p.chunkIndex()).toList()
            );

            StreamingTtsTestMocks.SynthTrace traceB0 = traces.stream()
                    .filter(t -> "speakerB".equals(t.turnId()) && t.chunkIndex() == 0).findFirst().orElse(null);
            StreamingTtsTestMocks.PlayRecord playA1 = plays.stream()
                    .filter(p -> "speakerA".equals(p.turnId()) && p.chunkIndex() == 1).findFirst().orElse(null);
            assertNotNull(traceB0);
            assertNotNull(playA1);
            assertTrue(traceB0.startedNanos() < playA1.endedNanos());
        }

        // cancelTurn(cA) while cA is playing preserves queued cB so cB finishes cleanly!
        StreamingTtsTestMocks.MockSynthesizer cancelSynth = new StreamingTtsTestMocks.MockSynthesizer(25L, 2);
        StreamingTtsTestMocks.MockPcmPlayer cancelSink = new StreamingTtsTestMocks.MockPcmPlayer(220L);
        List<StreamingTtsEvent> cancelEvents = new CopyOnWriteArrayList<>();
        try (StreamingTtsPipeline cancelPipe = new StreamingTtsPipeline(cancelSynth, cancelSink, null, cancelEvents::add, null)) {
            cancelPipe.enqueueSpeakerTurn(
                    "cA", "hq:enya_zh", "今天外面的阳光特别温柔，我们去海边吧。",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );
            cancelPipe.enqueueSpeakerTurn(
                    "cB", "hq:fenny_zh", "太好啦，我也马上收拾东西跟着一起去！",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );
            assertTrue(StreamingTtsTestMocks.waitUntil(2000L, cancelSink::isPlaying));
            cancelPipe.streamCancel("cA", StreamingTtsContract.InterruptReason.CANCEL_TURN);
            assertTrue(StreamingTtsTestMocks.waitUntil(3000L, () -> cancelEvents.stream().anyMatch(
                    e -> e.kind == StreamingTtsEvent.Kind.TURN_FINISHED && "cB".equals(e.turnId)
            )));
            assertTrue(cancelSink.recordsSnapshot().stream().anyMatch(p -> "cB".equals(p.turnId()) && p.completedNormally()));
        }

        // User bargeIn mid-group clears BOTH gA and queued gB.
        StreamingTtsTestMocks.MockSynthesizer groupSynth = new StreamingTtsTestMocks.MockSynthesizer(30L, 3);
        StreamingTtsTestMocks.MockPcmPlayer groupSink = new StreamingTtsTestMocks.MockPcmPlayer(260L);
        try (StreamingTtsPipeline groupPipe = new StreamingTtsPipeline(groupSynth, groupSink, null, null, null)) {
            groupPipe.enqueueSpeakerTurn(
                    "gA", "hq:enya_zh", "今天外面的阳光特别温柔，我们去海边吧。",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );
            groupPipe.enqueueSpeakerTurn(
                    "gB", "hq:fenny_zh", "好的我马上过来！",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );
            assertTrue(StreamingTtsTestMocks.waitUntil(2000L, groupSink::isPlaying));
            groupPipe.bargeIn(StreamingTtsContract.InterruptReason.USER_BARGE_IN);
            Thread.sleep(70L);
            assertTrue(groupSink.recordsSnapshot().stream().noneMatch(p -> "gB".equals(p.turnId())));
        }
    }

    @Test
    public void bluetoothPrivacyGuardAndVoiceEnginePoolIdleUnloadCompatibility() throws Exception {
        // 1. Bluetooth-only privacy guard blocks speaker output immediately when no headset is connected.
        AtomicBoolean blockedFired = new AtomicBoolean(false);
        StreamingTtsTestMocks.MockPcmPlayer btPlayer =
                new StreamingTtsTestMocks.MockPcmPlayer(50L, () -> false, () -> blockedFired.set(true));
        btPlayer.updateBluetoothOnly(true);
        StreamingTtsContract.PcmChunk dummy = new StreamingTtsContract.PcmChunk(
                "bt1", "hq:enya_zh", 0, "隐私测试", new float[]{0.1f, 0.2f}, 32000, 1L, true, true, 5.0
        );
        assertFalse(btPlayer.playChunk(dummy, null));
        assertTrue(blockedFired.get());

        // 2. VoiceEnginePool idle reclaim fires cleanly after streaming turn completes (zero leaked strong ref).
        AtomicBoolean streamingBusy = new AtomicBoolean(false);
        CountDownLatch poolUnloaded = new CountDownLatch(1);
        AtomicInteger engineCloseCalls = new AtomicInteger(0);
        VoiceEnginePool<AutoCloseable> pool = new VoiceEnginePool<>(
                3, 60L, streamingBusy::get, poolUnloaded::countDown
        );
        AutoCloseable fakeVoice = engineCloseCalls::incrementAndGet;
        try {
            StreamingTtsContract.Synthesizer poolBackedSynth = (req, flag) -> {
                pool.onActivityStarted();
                try {
                    if (pool.getIfMatching("enya_zh", "cfg") == null) {
                        pool.put("enya_zh", "cfg", fakeVoice);
                    }
                    Thread.sleep(15L);
                    return new StreamingTtsContract.SynthOutput(new float[]{0.1f, 0.2f}, 32000, "pool", 15.0);
                } finally {
                    pool.onActivityFinished();
                }
            };
            StreamingTtsTestMocks.MockPcmPlayer sink = new StreamingTtsTestMocks.MockPcmPlayer(35L);
            try (StreamingTtsPipeline pipe = new StreamingTtsPipeline(
                    poolBackedSynth, sink, null, null,
                    busy -> {
                        streamingBusy.set(busy);
                        if (!busy) {
                            pool.scheduleIdleCheckIfNeeded();
                        }
                    }
            )) {
                pipe.speakFullText(
                        "idle1", "hq:enya_zh", "你好呀，今天过得开心吗？",
                        StreamingTtsContract.Priority.USER_REPLY, "zh", 1.0f, "neutral", "delicate", true, null
                );
                assertTrue(StreamingTtsTestMocks.waitUntil(2000L, () -> !pipe.isBusy() && !sink.recordsSnapshot().isEmpty()));
                assertFalse(streamingBusy.get());
                assertTrue("VoiceEnginePool must idle-unload after streaming completes",
                        poolUnloaded.await(1500L, TimeUnit.MILLISECONDS));
                assertEquals(0, pool.size());
                assertEquals(1, engineCloseCalls.get());
            }
        } finally {
            pool.shutdown(null);
        }
    }

    @Test
    public void idleBargeInEmitsZeroGhostEventsPreservesTelemetryAndExplicitStopSingleFires() throws Exception {
        StreamingTtsTestMocks.MockSynthesizer synth = new StreamingTtsTestMocks.MockSynthesizer(25L, 2);
        StreamingTtsTestMocks.MockPcmPlayer sink = new StreamingTtsTestMocks.MockPcmPlayer(240L);
        List<StreamingTtsEvent> events = new CopyOnWriteArrayList<>();
        StreamingTtsTelemetryStore telemetry = new StreamingTtsTelemetryStore();
        telemetry.recordBargeIn(18.4);

        try (StreamingTtsPipeline pipeline = new StreamingTtsPipeline(
                synth, sink, telemetry, events::add, null
        )) {
            // 1. Repeated idle barge-in calls must be silent no-ops and preserve lastBargeInCancelMs.
            StreamingTtsContract.InterruptReason[] reasons = new StreamingTtsContract.InterruptReason[]{
                    StreamingTtsContract.InterruptReason.BACKGROUNDED,
                    StreamingTtsContract.InterruptReason.EXPLICIT_STOP,
                    StreamingTtsContract.InterruptReason.AUDIO_ROUTE_BLOCKED,
                    StreamingTtsContract.InterruptReason.EXPLICIT_STOP
            };
            for (StreamingTtsContract.InterruptReason r : reasons) {
                StreamingTtsArbiterModels.BargeInResult res = pipeline.bargeInWithStatus(r);
                assertTrue(res.idle());
                assertEquals(0.0, res.cancelMs(), 0.01);
            }
            pipeline.bargeInNonBlocking(StreamingTtsContract.InterruptReason.EXPLICIT_STOP);
            Thread.sleep(40L);
            assertTrue("Idle bargeIn must produce 0 ghost interrupted events", events.isEmpty());
            assertEquals(18.4, telemetry.snapshotJson().optDouble("lastBargeInCancelMs"), 0.01);

            // 2. Double explicit_stop during active playback emits ONLY 1 interrupted event in < 100ms.
            pipeline.speakFullText(
                    "exp1", "hq:enya_zh", THREE_CHUNK_SAMPLE,
                    StreamingTtsContract.Priority.USER_REPLY, "zh", 1.0f, "neutral", "delicate", true, null
            );
            assertTrue(StreamingTtsTestMocks.waitUntil(2000L, sink::isPlaying));
            StreamingTtsArbiterModels.BargeInResult r1 =
                    pipeline.bargeInWithStatus(StreamingTtsContract.InterruptReason.EXPLICIT_STOP);
            StreamingTtsArbiterModels.BargeInResult r2 =
                    pipeline.bargeInWithStatus(StreamingTtsContract.InterruptReason.EXPLICIT_STOP);
            Thread.sleep(40L);
            assertFalse(r1.idle());
            assertTrue(r2.idle());
            assertTrue(r1.cancelMs() < 100.0);
            long interruptedCount = events.stream()
                    .filter(e -> e.kind == StreamingTtsEvent.Kind.INTERRUPTED)
                    .count();
            assertEquals(1L, interruptedCount);
        }
    }

    private static int indexOfEvent(List<StreamingTtsEvent> events, StreamingTtsEvent.Kind kind, String turnId) {
        List<StreamingTtsEvent> snapshot = new ArrayList<>(events);
        for (int i = 0; i < snapshot.size(); i++) {
            StreamingTtsEvent ev = snapshot.get(i);
            if (ev.kind == kind && turnId.equals(ev.turnId)) {
                return i;
            }
        }
        return -1;
    }
}
