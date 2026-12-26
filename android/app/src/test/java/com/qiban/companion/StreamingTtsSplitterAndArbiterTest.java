package com.qiban.companion;

import static org.junit.Assert.*;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;
import org.junit.Test;

/**
 * Pure-JVM JUnit suite verifying 100% cross-platform parity with iOS Slice 3-1:
 * two-tier clause splitting (9+ bilingual/Emoji/Markdown/decimal/ellipsis/SSE vectors),
 * arbiter Lookahead=1 + cross-speaker pre-synthesis + cancelTurn rebind + priority preemption,
 * DSP resampling/5ms edge smoothing/20ms fade-out/Int16 conversion, and frozen JSON/telemetry schemas.
 * Zero {@code android.*} imports; compiles and runs under standalone JDK 17 without {@code android.jar}.
 */
public class StreamingTtsSplitterAndArbiterTest {
    @Test
    public void twoTierFirstChunkWeakPunctAndHardCeilingMatchIosVectors() {
        // 1. First chunk cuts immediately on weak punctuation within 6..12 effective chars.
        String sample = "今天外面的阳光特别温柔，我们待会儿一起去海边散散步吧，顺便买两杯冰美式坐在长椅上慢慢聊天。晚上回去再做一顿热乎乎的晚餐。";
        List<String> chunks = StreamingTtsClauseSplitter.splitAll(sample);
        assertTrue(chunks.size() >= 2);
        assertEquals("今天外面的阳光特别温柔，", chunks.get(0));
        int firstEff = StreamingTtsClauseSplitter.effectiveCharCount(chunks.get(0));
        assertTrue(firstEff >= 6 && firstEff <= 12);

        // 2. Unpunctuated Chinese hits exact 16-char hard ceiling for Chunk 0.
        String unpunctZh = "一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳";
        List<String> zhChunks = StreamingTtsClauseSplitter.splitAll(unpunctZh);
        assertEquals(2, zhChunks.size());
        assertEquals(16, StreamingTtsClauseSplitter.effectiveCharCount(zhChunks.get(0)));
        assertEquals(unpunctZh, String.join("", zhChunks));

        // 3. Unpunctuated English cuts at safe word boundary (<= 16 effective chars) without slicing words.
        String unpunctEn = "Hello Commander superlongword continues after boundary";
        List<String> enChunks = StreamingTtsClauseSplitter.splitAll(unpunctEn);
        assertTrue(enChunks.size() >= 2);
        assertEquals("Hello Commander", enChunks.get(0));
        assertTrue(enChunks.get(1).startsWith("superlongword"));
    }

    @Test
    public void twoTierSubsequentCadenceWeakFallbackAndWallHardLimit() {
        // 1. Subsequent chunks stay in 16..28 target cadence and prefer strong sentence-end punctuation.
        String text = "欢迎回来呀指挥官，今天下午在阳台晒太阳，看到一只橘猫趴在栏杆上睡大觉。晚风吹过来的时候空气里都是淡淡的桂花香，感觉整个人都彻底放松下来了。";
        List<String> chunks = StreamingTtsClauseSplitter.splitAll(text);
        assertEquals(3, chunks.size());
        assertEquals("欢迎回来呀指挥官，", chunks.get(0));
        assertTrue(chunks.get(1).endsWith("。"));
        int secondEff = StreamingTtsClauseSplitter.effectiveCharCount(chunks.get(1));
        assertTrue(secondEff >= 16 && secondEff <= 28);

        // 2. Subsequent chunk exceeding 34 chars without strong punct falls back to weak punctuation (<= 34).
        String longClause = "第一句先快速出来，接下来这一段刻意不放句号感叹号，只在二十多个字附近放一个逗号，然后继续写很多描述直到彻底超过三十四个有效字符以上看看会不会自动回退切分。";
        List<String> longChunks = StreamingTtsClauseSplitter.splitAll(longClause);
        assertTrue(longChunks.size() >= 3);
        assertEquals("第一句先快速出来，", longChunks.get(0));
        assertTrue(longChunks.get(1).endsWith("，"));
        assertTrue(StreamingTtsClauseSplitter.effectiveCharCount(longChunks.get(1)) <= 34);

        // 3. Absolute 40-char hard limit bounds completely unpunctuated wall of text (far from 375-step T2S limit).
        String wall = "第一句先快速出来，" + "甲".repeat(55);
        List<String> wallChunks = StreamingTtsClauseSplitter.splitAll(wall);
        assertEquals(3, wallChunks.size());
        assertEquals(40, StreamingTtsClauseSplitter.effectiveCharCount(wallChunks.get(1)));
        assertEquals(15, StreamingTtsClauseSplitter.effectiveCharCount(wallChunks.get(2)));
    }

    @Test
    public void filtersEmojiMarkdownProtectsDecimalsEllipsisAndMatchesIncrementalSse() {
        assertTrue(StreamingTtsClauseSplitter.splitAll("🎉✨🔥😊").isEmpty());
        assertTrue(StreamingTtsClauseSplitter.splitAll("   \n\t  ").isEmpty());
        assertTrue(StreamingTtsClauseSplitter.splitAll("### *** ___ ``` > ---").isEmpty());

        String richText = "**早上好呀指挥官！** 🎉 今天买了一杯 3.14 元的冰拿铁...外面的风特别舒服呢。我们待会儿去海边散散步吧，顺便聊聊昨晚的奇妙梦境，感觉今天会是非常开心的一天！";
        List<String> oneShot = StreamingTtsClauseSplitter.splitAll(richText);
        assertTrue(oneShot.size() >= 2);
        String joined = String.join("", oneShot);
        assertFalse(joined.contains("*"));
        assertFalse(joined.contains("🎉"));
        assertTrue(joined.contains("3.14"));
        assertTrue(joined.contains("..."));

        // Char-by-char (including mid-surrogate UTF-16 split!) MUST match one-shot splitAll 100%.
        StreamingTtsClauseSplitter charSplitter = new StreamingTtsClauseSplitter();
        List<String> charResult = new ArrayList<>();
        for (int i = 0; i < richText.length(); i++) {
            charResult.addAll(charSplitter.appendDelta(richText.substring(i, i + 1)));
        }
        charResult.addAll(charSplitter.finish());
        assertEquals(oneShot, charResult);

        // Arbitrary 3-code-unit SSE chunks MUST also match one-shot splitAll 100%.
        StreamingTtsClauseSplitter batchSplitter = new StreamingTtsClauseSplitter();
        List<String> batchResult = new ArrayList<>();
        for (int i = 0; i < richText.length(); i += 3) {
            batchResult.addAll(batchSplitter.appendDelta(richText.substring(i, Math.min(richText.length(), i + 3))));
        }
        batchResult.addAll(batchSplitter.finish());
        assertEquals(oneShot, batchResult);
    }

    @Test
    public void arbiterLookaheadCrossSpeakerCancelRebindAndPriorityPreemption() {
        StreamingTtsArbiter arbiter = new StreamingTtsArbiter();

        StreamingTtsArbiterModels.StartTurnResult startA = arbiter.startTurn(
                "turnA", "hq:enya_zh", StreamingTtsContract.Priority.GROUP_TURN,
                "zh", 1.0f, "neutral", "delicate", false
        );
        assertEquals(1L, startA.epoch());
        assertNull(startA.preemption());
        arbiter.appendDelta("turnA", "今天外面的阳光特别温柔，我们待会儿去海边散散步顺便看看晚霞吧。");
        arbiter.finishInput("turnA");

        StreamingTtsArbiterModels.StartTurnResult startB = arbiter.startTurn(
                "turnB", "hq:fenny_zh", StreamingTtsContract.Priority.GROUP_TURN,
                "zh", 1.0f, "neutral", "delicate", false
        );
        assertEquals(1L, startB.epoch());
        assertNull(startB.preemption());
        arbiter.appendDelta("turnB", "我也想一起去海边玩呢！");
        arbiter.finishInput("turnB");

        // Synth A-0 and start playing it.
        StreamingTtsArbiterModels.SynthWork workA0 = arbiter.takeNextSynthWork();
        assertNotNull(workA0);
        assertEquals("turnA", workA0.request().turnId());
        assertEquals(0, workA0.request().chunkIndex());
        StreamingTtsContract.SynthOutput out = new StreamingTtsContract.SynthOutput(
                new float[]{0.1f, 0.2f}, 32000, "ok", 12.0
        );
        assertNotNull(arbiter.completeSynthesis(workA0.request(), out));
        StreamingTtsContract.PcmChunk playA0 = arbiter.takeNextPlaybackChunk();
        assertNotNull(playA0);
        assertEquals("turnA", playA0.turnId());

        // While A-0 plays, Lookahead=1 pulls A-1.
        StreamingTtsArbiterModels.SynthWork workA1 = arbiter.takeNextSynthWork();
        assertNotNull(workA1);
        assertEquals("turnA", workA1.request().turnId());
        assertEquals(1, workA1.request().chunkIndex());
        assertNotNull(arbiter.completeSynthesis(workA1.request(), out));

        // Buffer depth is 2 (A-0 playing + A-1 ready): MUST NOT dispatch B-0 yet!
        assertNull(arbiter.takeNextSynthWork());

        // Finish A-0 and start playing A-1 -> cross-speaker lookahead pulls B-0!
        arbiter.finishPlaybackChunk(playA0);
        StreamingTtsContract.PcmChunk playA1 = arbiter.takeNextPlaybackChunk();
        assertNotNull(playA1);
        assertEquals(1, playA1.chunkIndex());

        StreamingTtsArbiterModels.SynthWork workB0 = arbiter.takeNextSynthWork();
        assertNotNull(workB0);
        assertEquals("turnB", workB0.request().turnId());
        assertEquals("hq:fenny_zh", workB0.request().speakerId());
        assertEquals(0, workB0.request().chunkIndex());

        // Cancel playing turnA: B-0 in-flight flag is cancelled and rebound to turnB under new epoch 2!
        StreamingTtsArbiterModels.CancelTurnEffect cancelA = arbiter.cancelTurn("turnA");
        assertTrue(cancelA.matched());
        assertTrue(cancelA.wasPlayingTurn());
        assertEquals(2L, cancelA.newEpoch());
        assertTrue(workB0.flag().isCancelled());

        StreamingTtsArbiterModels.SynthWork reboundB0 = arbiter.takeNextSynthWork();
        assertNotNull(reboundB0);
        assertEquals("turnB", reboundB0.request().turnId());
        assertEquals(2L, reboundB0.request().generationEpoch());

        // Higher-priority USER_REPLY preempts turnB, cancels rebound flag, and bumps epoch to 3.
        StreamingTtsArbiterModels.StartTurnResult userStart = arbiter.startTurn(
                "userReply1", "hq:enya_zh", StreamingTtsContract.Priority.USER_REPLY,
                "zh", 1.0f, "neutral", "delicate", false
        );
        assertEquals(3L, userStart.epoch());
        assertNotNull(userStart.preemption());
        assertTrue(reboundB0.flag().isCancelled());
    }

    @Test
    public void pcmDspEdgeSmoothingFadeOutInt16AndFrozenEventTelemetrySchemas() {
        // 16kHz -> 32kHz resampling doubles sample count and clamps NaN / out-of-range values.
        float[] src = new float[]{0.5f, Float.NaN, 2.0f, -2.0f};
        float[] up = StreamingPcmDsp.resample(src, 16000, 32000);
        assertEquals(8, up.length);
        for (float v : up) {
            assertTrue(Float.isFinite(v) && v >= -1.0f && v <= 1.0f);
        }

        // 5ms edge smoothing tapers boundaries to zero while keeping middle intact.
        float[] tone = new float[1600];
        java.util.Arrays.fill(tone, 0.8f);
        StreamingPcmDsp.applyEdgeSmoothing(tone, 32000, 5);
        assertEquals(0.0f, tone[0], 0.001f);
        assertEquals(0.0f, tone[tone.length - 1], 0.001f);
        assertEquals(0.8f, tone[800], 0.001f);

        // 20ms linear fade-out monotonically attenuates tail to zero.
        float[] tailTone = new float[1600];
        java.util.Arrays.fill(tailTone, 0.5f);
        StreamingPcmDsp.applyLinearFadeOut(tailTone, 32000, 20);
        assertEquals(0.0f, tailTone[tailTone.length - 1], 0.002f);
        assertTrue(tailTone[1000] > tailTone[1500]);

        // Cold-start 20ms silence head + Int16 PCM conversion + RMS level.
        float[] padded = StreamingPcmDsp.prependLeadSilence(new float[]{0.5f, -0.5f}, 32000, 20);
        assertEquals(642, padded.length);
        assertEquals(0.0f, padded[0], 0.0f);
        short[] i16 = StreamingPcmDsp.floatToInt16Pcm(new float[]{1.0f, -1.0f, 0.0f});
        assertEquals(32767, i16[0]);
        assertEquals(-32767, i16[1]);
        assertEquals(0, i16[2]);
        assertTrue(StreamingPcmDsp.rmsLevel(tone) > 0.5f);

        // Telemetry store exposes all 5 frozen ttsOnnx fields.
        StreamingTtsTelemetryStore store = new StreamingTtsTelemetryStore();
        store.recordPlaybackStarted(412.64, 11, StreamingTtsContract.PipelineMode.STREAMING);
        store.recordTurnFinished(3, StreamingTtsContract.PipelineMode.STREAMING);
        store.recordBargeIn(14.32);
        JSONObject fields = store.snapshotJson();
        assertEquals(412.6, fields.optDouble("lastTtfaMs"), 0.01);
        assertEquals(11, fields.optInt("lastFirstChunkChars"));
        assertEquals(3, fields.optInt("lastChunkCount"));
        assertEquals(14.3, fields.optDouble("lastBargeInCancelMs"), 0.01);
        assertEquals("streaming", fields.optString("lastPipelineMode"));

        // Verify frozen 5 bridge event wire schemas.
        JSONObject readyJson = StreamingTtsEvent.chunkReady("t1", "hq:enya", 0, "你好世界", 32000, 640, 22.44, 1L).toBridgeJson();
        assertEquals("streamingTts", readyJson.optString("type"));
        assertEquals("chunkReady", readyJson.optString("event"));
        assertEquals(4, readyJson.optInt("charCount"));
        JSONObject startJson = StreamingTtsEvent.playbackStarted("t1", "hq:enya", 180.5, 10, 1L).toBridgeJson();
        assertEquals("playbackStarted", startJson.optString("event"));
        JSONObject doneJson = StreamingTtsEvent.turnFinished("t1", "hq:enya", 2, 1L).toBridgeJson();
        assertEquals("turnFinished", doneJson.optString("event"));
        JSONObject intJson = StreamingTtsEvent.interrupted("t1", StreamingTtsContract.InterruptReason.USER_BARGE_IN, 15.2, 2L).toBridgeJson();
        assertEquals("interrupted", intJson.optString("event"));
        assertEquals("user_barge_in", intJson.optString("reason"));
        JSONObject errJson = StreamingTtsEvent.error("t1", "boom", 2L).toBridgeJson();
        assertEquals("error", errJson.optString("event"));
    }

    @Test
    public void queuedGroupSpeakerTtfaExcludesPrecedingSpeakerWait() {
        StreamingTtsArbiter arbiter = new StreamingTtsArbiter();
        long t0 = 100_000_000_000L; // 100.0s
        arbiter.startTurn(
                "spA", "hq:enya_zh", StreamingTtsContract.Priority.GROUP_TURN,
                "zh", 1.0f, "neutral", "delicate", false, t0
        );
        arbiter.appendDelta("spA", "第一句先开始说话吧！");
        arbiter.finishInput("spA");

        // Speaker B enqueues 50ms later while Speaker A is still head of queue.
        arbiter.startTurn(
                "spB", "hq:katya_zh", StreamingTtsContract.Priority.GROUP_TURN,
                "zh", 1.0f, "neutral", "delicate", false, t0 + 50_000_000L
        );
        arbiter.appendDelta("spB", "第二位说话人排在后面等待接棒。");
        arbiter.finishInput("spB");

        StreamingTtsArbiterModels.SynthWork workA = arbiter.takeNextSynthWork();
        StreamingTtsContract.SynthOutput out = new StreamingTtsContract.SynthOutput(
                new float[]{0.1f, 0.2f}, 32000, "ok", 10.0
        );
        arbiter.completeSynthesis(workA.request(), out);
        StreamingTtsContract.PcmChunk playA = arbiter.takeNextPlaybackChunk();
        StreamingTtsArbiterModels.PlaybackStartInfo startA =
                arbiter.markPlaybackStarted("spA", playA.generationEpoch(), t0 + 450_000_000L);
        assertEquals(450.0, startA.ttfaMs(), 0.5);

        StreamingTtsArbiterModels.SynthWork workB = arbiter.takeNextSynthWork();
        arbiter.completeSynthesis(workB.request(), out);

        // Speaker A finishes at t0 + 7.0s -> Speaker B promoted to head at t0 + 7.0s.
        arbiter.finishPlaybackChunk(playA, t0 + 7_000_000_000L);
        StreamingTtsContract.PcmChunk playB = arbiter.takeNextPlaybackChunk();
        StreamingTtsArbiterModels.PlaybackStartInfo startB =
                arbiter.markPlaybackStarted("spB", playB.generationEpoch(), t0 + 7_250_000_000L);

        // Speaker B TTFA must reflect ONLY the 250ms handoff gap, NOT the 7.2s queue wait!
        assertEquals(250.0, startB.ttfaMs(), 0.5);
    }
}
