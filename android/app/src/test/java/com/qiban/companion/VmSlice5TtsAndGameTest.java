package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Regression tests for VM Slice 5 Android native fixes:
 * - #9: StreamingTtsArbiter.failSynthesis ignores stale generationEpoch
 * - A#1: StreamingTtsPipeline.streamCancel(queuedTurnB) never fades out playing turnA
 * - #10: StreamingPcmAudioRoute.runFadeOutWithEpoch aborts immediately on fadeEpoch change
 * - A#11: PackLibrary.writeGame requires preferences to be a JSON object
 */
public class VmSlice5TtsAndGameTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void failSynthesisFromStaleEpochDoesNotDoubleDecrementOrPruneReboundTurnB() {
        StreamingTtsArbiter arbiter = new StreamingTtsArbiter();
        StreamingTtsContract.SynthOutput out = new StreamingTtsContract.SynthOutput(
                new float[]{0.1f, 0.2f}, StreamingTtsContract.CANONICAL_SAMPLE_RATE, "ok", 5.0
        );

        arbiter.startTurn(
                "turnA", "hq:enya_zh", StreamingTtsContract.Priority.GROUP_TURN,
                "zh", 1.0f, "neutral", "delicate", false
        );
        arbiter.appendDelta("turnA", "第一句马上播完。");
        arbiter.finishInput("turnA");

        StreamingTtsArbiterModels.SynthWork workA0 = arbiter.takeNextSynthWork();
        assertNotNull(workA0);
        assertNotNull(arbiter.completeSynthesis(workA0.request(), out));
        StreamingTtsContract.PcmChunk playA0 = arbiter.takeNextPlaybackChunk();
        assertNotNull(playA0);
        assertEquals("turnA", playA0.turnId());

        arbiter.startTurn(
                "turnB", "hq:fenny_zh", StreamingTtsContract.Priority.GROUP_TURN,
                "zh", 1.0f, "neutral", "delicate", false
        );
        arbiter.appendDelta("turnB", "我也跟着说一句。");
        arbiter.finishInput("turnB");

        StreamingTtsArbiterModels.SynthWork staleWorkB0 = arbiter.takeNextSynthWork();
        assertNotNull(staleWorkB0);
        assertEquals("turnB", staleWorkB0.request().turnId());
        assertEquals(1L, staleWorkB0.request().generationEpoch());

        StreamingTtsArbiterModels.CancelTurnEffect cancelA = arbiter.cancelTurn("turnA");
        assertTrue(cancelA.matched());
        assertTrue(cancelA.wasPlayingTurn());
        assertEquals(2L, cancelA.newEpoch());
        assertTrue(staleWorkB0.flag().isCancelled());

        StreamingTtsArbiterModels.SynthWork reboundB0 = arbiter.takeNextSynthWork();
        assertNotNull(reboundB0);
        assertEquals("turnB", reboundB0.request().turnId());
        assertEquals(2L, reboundB0.request().generationEpoch());

        // Queue turnC to verify stale failSynthesis does not clear reboundB0 activeSynthItem either.
        arbiter.startTurn(
                "turnC", "hq:katya_zh", StreamingTtsContract.Priority.GROUP_TURN,
                "zh", 1.0f, "neutral", "delicate", false
        );
        arbiter.appendDelta("turnC", "第三位排队等待。");
        arbiter.finishInput("turnC");

        // Delayed failure callback from stale epoch-1 worker must be a no-op for turnB & activeSynthItem.
        arbiter.failSynthesis(staleWorkB0.request());
        assertNull("Stale failSynthesis must not clear active epoch-2 synth slot", arbiter.takeNextSynthWork());

        StreamingTtsContract.PcmChunk readyB0 = arbiter.completeSynthesis(reboundB0.request(), out);
        assertNotNull("Stale failSynthesis must not prune rebound turnB", readyB0);
        assertEquals("turnB", readyB0.turnId());
        assertEquals(2L, readyB0.generationEpoch());

        StreamingTtsContract.PcmChunk playB0 = arbiter.takeNextPlaybackChunk();
        assertNotNull(playB0);
        assertEquals("turnB", playB0.turnId());
        assertEquals(0, playB0.chunkIndex());

        // Matching-epoch failure still cleans up and prunes a drained turn normally.
        StreamingTtsArbiterModels.SynthWork workC0 = arbiter.takeNextSynthWork();
        assertNotNull(workC0);
        assertEquals("turnC", workC0.request().turnId());
        arbiter.failSynthesis(workC0.request());
        assertNull(arbiter.takeNextSynthWork());
        arbiter.finishPlaybackChunk(playB0);
        assertFalse(arbiter.hasActiveWork());
    }

    @Test
    public void streamCancelQueuedTurnDoesNotFadeOrInterruptPlayingTurnA() throws Exception {
        StreamingTtsTestMocks.MockSynthesizer synth = new StreamingTtsTestMocks.MockSynthesizer(20L, 2);
        StreamingTtsTestMocks.MockPcmPlayer sink = new StreamingTtsTestMocks.MockPcmPlayer(220L);
        List<StreamingTtsEvent> events = new CopyOnWriteArrayList<>();

        try (StreamingTtsPipeline pipe = new StreamingTtsPipeline(synth, sink, null, events::add, null)) {
            pipe.enqueueSpeakerTurn(
                    "turnA", "hq:enya_zh", "今天天气真舒服，我们去散步吧。",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );
            pipe.enqueueSpeakerTurn(
                    "turnB", "hq:fenny_zh", "好的我马上过来！",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );
            assertTrue(StreamingTtsTestMocks.waitUntil(2000L, sink::isPlaying));

            double cancelQueuedMs = pipe.streamCancel("turnB", StreamingTtsContract.InterruptReason.CANCEL_TURN);
            assertEquals(0.0, cancelQueuedMs, 0.001);
            assertEquals("Cancelling queued turnB must not call fadeOutAndStop", 0, sink.fadeStopCount());
            assertTrue("Playing turnA must keep playing", sink.isPlaying());

            assertTrue(StreamingTtsTestMocks.waitUntil(3000L, () ->
                    events.stream().anyMatch(e -> e.kind == StreamingTtsEvent.Kind.TURN_FINISHED && "turnA".equals(e.turnId))
            ));
            assertTrue(events.stream().anyMatch(
                    e -> e.kind == StreamingTtsEvent.Kind.INTERRUPTED && "turnB".equals(e.turnId)
            ));
            assertTrue(sink.recordsSnapshot().stream().anyMatch(
                    p -> "turnA".equals(p.turnId()) && p.completedNormally()
            ));
            assertTrue(sink.recordsSnapshot().stream().noneMatch(p -> "turnB".equals(p.turnId())));

            // Cancelling the actively playing turn MUST still invoke fadeOutAndStop.
            pipe.enqueueSpeakerTurn(
                    "turnC", "hq:enya_zh", "这是第三轮测试语音。",
                    StreamingTtsContract.Priority.GROUP_TURN, "zh", 1.0f, "neutral", "delicate"
            );
            assertTrue(StreamingTtsTestMocks.waitUntil(2000L, () ->
                    sink.isPlaying() && events.stream().anyMatch(
                            e -> e.kind == StreamingTtsEvent.Kind.PLAYBACK_STARTED && "turnC".equals(e.turnId)
                    )
            ));
            pipe.streamCancel("turnC", StreamingTtsContract.InterruptReason.CANCEL_TURN);
            assertEquals(1, sink.fadeStopCount());
            assertTrue(StreamingTtsTestMocks.waitUntil(2000L, () ->
                    sink.recordsSnapshot().stream().anyMatch(
                            p -> "turnC".equals(p.turnId()) && !p.completedNormally()
                    )
            ));
        }
    }

    @Test
    public void fadeOutWithEpochAbortsImmediatelyWhenNewTurnBumpsFadeEpoch() {
        Object lock = new Object();
        AtomicLong fadeEpoch = new AtomicLong(1L);
        List<Float> appliedVols = new ArrayList<>();
        AtomicInteger flushCount = new AtomicInteger(0);
        AtomicInteger sleepCalls = new AtomicInteger(0);

        long myEpoch = fadeEpoch.get();
        boolean completed = StreamingPcmAudioRoute.runFadeOutWithEpoch(
                lock,
                20,
                true,
                0.8f,
                () -> fadeEpoch.get() == myEpoch,
                appliedVols::add,
                ms -> {
                    if (sleepCalls.incrementAndGet() == 1) {
                        synchronized (lock) {
                            fadeEpoch.incrementAndGet();
                        }
                    }
                },
                flushCount::incrementAndGet
        );
        assertFalse("Fade must abort when fadeEpoch changed", completed);
        assertEquals(List.of(0.6f), appliedVols);
        assertEquals("Aborted fade must never pause/flush new turn", 0, flushCount.get());

        // Normal uninterrupted fade applies all 4 linear steps and flushes exactly once.
        appliedVols.clear();
        long fullEpoch = fadeEpoch.get();
        boolean normalDone = StreamingPcmAudioRoute.runFadeOutWithEpoch(
                lock,
                20,
                true,
                0.8f,
                () -> fadeEpoch.get() == fullEpoch,
                appliedVols::add,
                ms -> {},
                flushCount::incrementAndGet
        );
        assertTrue(normalDone);
        assertEquals(4, appliedVols.size());
        assertEquals(0.6f, appliedVols.get(0), 0.001f);
        assertEquals(0.4f, appliedVols.get(1), 0.001f);
        assertEquals(0.2f, appliedVols.get(2), 0.001f);
        assertEquals(0.0f, appliedVols.get(3), 0.001f);
        assertEquals(1, flushCount.get());
    }

    @Test
    public void packLibraryWriteGameRejectsNonObjectPreferencesAndAcceptsValidObject() throws Exception {
        File gameFile = folder.newFile("game-state.json");
        String validSeed = "{\"preferences\":{\"sound\":false}}";
        PackLibrary.writeGame(gameFile, validSeed);
        assertEquals(validSeed, new String(Files.readAllBytes(gameFile.toPath()), StandardCharsets.UTF_8));

        List<String> invalidPayloads = List.of(
                "{\"preferences\":\"bad\"}",
                "{\"preferences\":null}",
                "{\"preferences\":[1,2]}",
                "{\"preferences\":123}",
                "{}"
        );
        for (String payload : invalidPayloads) {
            assertThrows("Expected IOException for " + payload, IOException.class,
                    () -> PackLibrary.writeGame(gameFile, payload));
            assertEquals("Failed write must preserve existing save",
                    validSeed, new String(Files.readAllBytes(gameFile.toPath()), StandardCharsets.UTF_8));
        }

        String updated = "{\"preferences\":{\"sound\":true,\"theme\":\"p5\"}}";
        PackLibrary.writeGame(gameFile, updated);
        assertEquals(updated, new String(Files.readAllBytes(gameFile.toPath()), StandardCharsets.UTF_8));
    }
}
