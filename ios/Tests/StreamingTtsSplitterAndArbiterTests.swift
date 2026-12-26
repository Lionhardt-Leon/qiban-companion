import Foundation
import XCTest
@testable import QibanCompanion

final class StreamingTtsSplitterAndArbiterTests: XCTestCase {
    func testTwoTierFirstChunkWeakPunctAndHardCeiling() {
        // 1. First chunk cuts immediately on weak punctuation in 8..18 effective chars.
        let sample = "今天外面的阳光特别温柔，我们待会儿一起去海边散散步吧，顺便买两杯冰美式坐在长椅上慢慢聊天。晚上回去再做一顿热乎乎的晚餐。"
        let chunks = StreamingTtsClauseSplitter.splitAll(sample)
        XCTAssertGreaterThanOrEqual(chunks.count, 2)
        XCTAssertEqual(chunks[0], "今天外面的阳光特别温柔，")
        let firstEff = StreamingTtsClauseSplitter.effectiveCharCount(of: chunks[0])
        XCTAssertGreaterThanOrEqual(firstEff, 8)
        XCTAssertLessThanOrEqual(firstEff, 18)

        // 2. Unpunctuated Chinese hits exact 22-char hard ceiling for Chunk 0.
        let unpunctZh = "一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳"
        let zhChunks = StreamingTtsClauseSplitter.splitAll(unpunctZh)
        XCTAssertEqual(zhChunks.count, 2)
        XCTAssertEqual(StreamingTtsClauseSplitter.effectiveCharCount(of: zhChunks[0]), 22)
        XCTAssertEqual(zhChunks.joined(), unpunctZh)

        // 3. Unpunctuated English cuts at a safe word boundary without slicing words.
        let unpunctEn = "Welcome back Commander superlongword continues after boundary"
        let enChunks = StreamingTtsClauseSplitter.splitAll(unpunctEn)
        XCTAssertGreaterThanOrEqual(enChunks.count, 2)
        XCTAssertEqual(enChunks[0], "Welcome back Commander")
        XCTAssertTrue(enChunks[1].hasPrefix("superlongword"))
    }

    func testTwoTierSubsequentCadenceAndWeakPunctFallback() {
        // 1. Subsequent chunks stay in 24..48 cadence and prefer strong sentence-end punctuation.
        let text = "欢迎回来呀指挥官，今天下午在阳台晒太阳，看到一只橘猫趴在栏杆上睡大觉。晚风吹过来的时候空气里都是淡淡的桂花香，感觉整个人都彻底放松下来了。"
        let chunks = StreamingTtsClauseSplitter.splitAll(text)
        XCTAssertEqual(chunks.count, 3)
        XCTAssertEqual(chunks[0], "欢迎回来呀指挥官，")
        XCTAssertTrue(chunks[1].hasSuffix("。"))
        let secondEff = StreamingTtsClauseSplitter.effectiveCharCount(of: chunks[1])
        XCTAssertGreaterThanOrEqual(secondEff, 24)
        XCTAssertLessThanOrEqual(secondEff, 48)

        // 2. Subsequent chunk exceeding 56 chars without strong punct falls back to weak punctuation.
        let longClause = "第一句先快速出来，接下来这一段刻意不放任何句号和感叹号，中间只在第三十多个字附近放一个逗号，然后继续写很多很多描述直到彻底超过五十六个有效字符以上看看会不会自动回退切分。"
        let longChunks = StreamingTtsClauseSplitter.splitAll(longClause)
        XCTAssertGreaterThanOrEqual(longChunks.count, 3)
        XCTAssertEqual(longChunks[0], "第一句先快速出来，")
        XCTAssertTrue(longChunks[1].hasSuffix("，"))
        let fallbackEff = StreamingTtsClauseSplitter.effectiveCharCount(of: longChunks[1])
        XCTAssertLessThanOrEqual(fallbackEff, 56)
    }

    func testFiltersEmojiMarkdownWhitespaceAndMatchesSSEIncrementalOutput() {
        XCTAssertTrue(StreamingTtsClauseSplitter.splitAll("🎉✨🔥😊").isEmpty)
        XCTAssertTrue(StreamingTtsClauseSplitter.splitAll("   \n\t  ").isEmpty)
        XCTAssertTrue(StreamingTtsClauseSplitter.splitAll("### *** ___ ``` > ---").isEmpty)

        let richText = "**早上好呀指挥官！** 🎉 今天买了一杯 3.14 元的冰拿铁，外面的风特别舒服呢。我们待会儿去海边散散步吧，顺便聊聊昨晚的奇妙梦境，感觉今天会是非常开心的一天！"
        let oneShot = StreamingTtsClauseSplitter.splitAll(richText)
        XCTAssertGreaterThanOrEqual(oneShot.count, 2)
        XCTAssertFalse(oneShot.joined().contains("*"))
        XCTAssertFalse(oneShot.joined().contains("🎉"))
        XCTAssertTrue(oneShot.joined().contains("3.14"))

        // Char-by-char SSE streaming MUST match one-shot splitAll 100%.
        var charSplitter = StreamingTtsClauseSplitter()
        var charResult: [String] = []
        for ch in richText {
            charResult.append(contentsOf: charSplitter.appendDelta(String(ch)))
        }
        charResult.append(contentsOf: charSplitter.finish())
        XCTAssertEqual(charResult, oneShot)

        // Arbitrary 3-character SSE chunks MUST also match one-shot splitAll 100%.
        var batchSplitter = StreamingTtsClauseSplitter()
        var batchResult: [String] = []
        let chars = Array(richText)
        var idx = 0
        while idx < chars.count {
            let end = min(chars.count, idx + 3)
            batchResult.append(contentsOf: batchSplitter.appendDelta(String(chars[idx..<end])))
            idx = end
        }
        batchResult.append(contentsOf: batchSplitter.finish())
        XCTAssertEqual(batchResult, oneShot)
    }

    func testArbiterLookaheadCrossSpeakerAndPriorityPreemption() async {
        let arbiter = StreamingTtsArbiter()

        let startA = await arbiter.startTurn(
            turnId: "turnA",
            speakerId: "hq:enya_zh",
            priority: .groupTurn
        )
        XCTAssertEqual(startA.epoch, 1)
        XCTAssertNil(startA.preemption)
        _ = await arbiter.appendDelta(turnId: "turnA", textDelta: "今天外面的阳光特别温柔，我们待会儿去海边散散步顺便看看晚霞吧。")
        _ = await arbiter.finishInput(turnId: "turnA")

        let startB = await arbiter.startTurn(
            turnId: "turnB",
            speakerId: "hq:fenny_zh",
            priority: .groupTurn
        )
        XCTAssertEqual(startB.epoch, 1)
        XCTAssertNil(startB.preemption)
        _ = await arbiter.appendDelta(turnId: "turnB", textDelta: "我也想一起去海边玩呢！")
        _ = await arbiter.finishInput(turnId: "turnB")

        // Synth Chunk A-0 and start playing it.
        let workA0 = await arbiter.takeNextSynthWork()
        XCTAssertEqual(workA0?.request.turnId, "turnA")
        XCTAssertEqual(workA0?.request.chunkIndex, 0)
        let outA0 = StreamingTtsSynthOutput(samples: [0.1, 0.2], sampleRate: 32000, diagnostics: "", synthMs: 12)
        let readyA0 = await arbiter.completeSynthesis(request: workA0!.request, output: outA0)
        XCTAssertNotNil(readyA0)
        let playA0 = await arbiter.takeNextPlaybackChunk()
        XCTAssertEqual(playA0?.turnId, "turnA")
        XCTAssertEqual(playA0?.chunkIndex, 0)

        // While A-0 plays, Lookahead=1 pulls A-1.
        let workA1 = await arbiter.takeNextSynthWork()
        XCTAssertEqual(workA1?.request.turnId, "turnA")
        XCTAssertEqual(workA1?.request.chunkIndex, 1)
        let outA1 = StreamingTtsSynthOutput(samples: [0.2, 0.3], sampleRate: 32000, diagnostics: "", synthMs: 15)
        let readyA1 = await arbiter.completeSynthesis(request: workA1!.request, output: outA1)
        XCTAssertNotNil(readyA1)

        // Buffer depth is now 2 (A-0 playing + A-1 ready): must NOT dispatch B-0 yet!
        let blocked = await arbiter.takeNextSynthWork()
        XCTAssertNil(blocked)

        // Finish A-0 and start playing A-1: A now has no unsynthesized chunks -> cross-speaker lookahead pulls B-0!
        _ = await arbiter.finishPlaybackChunk(playA0!)
        let playA1 = await arbiter.takeNextPlaybackChunk()
        XCTAssertEqual(playA1?.turnId, "turnA")
        XCTAssertEqual(playA1?.chunkIndex, 1)

        let workB0 = await arbiter.takeNextSynthWork()
        XCTAssertEqual(workB0?.request.turnId, "turnB")
        XCTAssertEqual(workB0?.request.speakerId, "hq:fenny_zh")
        XCTAssertEqual(workB0?.request.chunkIndex, 0)

        // Higher-priority userReply preempts both group turns, cancels B-0 flag, and bumps epoch.
        let userStart = await arbiter.startTurn(
            turnId: "userReply1",
            speakerId: "hq:enya_zh",
            priority: .userReply
        )
        XCTAssertEqual(userStart.epoch, 2)
        XCTAssertNotNil(userStart.preemption)
        XCTAssertEqual(workB0?.flag.isCancelled, true)
    }

    func testPcmDspResamplingEdgeSmoothingFadeOutAndDiagnosticsFields() {
        // Resampling 16kHz -> 32kHz doubles sample count and clamps non-finite values.
        let src: [Float] = [0.5, Float.nan, 2.0, -2.0]
        let up = StreamingPcmDsp.resample(src, from: 16000, to: 32000)
        XCTAssertEqual(up.count, 8)
        XCTAssertTrue(up.allSatisfy { $0.isFinite && $0 >= -1.0 && $0 <= 1.0 })

        // 5ms edge smoothing tapers boundaries to zero.
        var tone = [Float](repeating: 0.8, count: 1600)
        StreamingPcmDsp.applyEdgeSmoothing(&tone, sampleRate: 32000, fadeMs: 5)
        XCTAssertEqual(tone.first ?? 1.0, 0.0, accuracy: 0.001)
        XCTAssertEqual(tone.last ?? 1.0, 0.0, accuracy: 0.001)
        XCTAssertEqual(tone[800], 0.8, accuracy: 0.001)

        // 20ms linear fade-out monotonically attenuates tail to zero.
        var tailTone = [Float](repeating: 0.5, count: 1600)
        StreamingPcmDsp.applyLinearFadeOut(&tailTone, sampleRate: 32000, fadeMs: 20)
        XCTAssertEqual(tailTone.last ?? 1.0, 0.0, accuracy: 0.002)
        XCTAssertGreaterThan(tailTone[1000], tailTone[1500])

        // Telemetry store exposes all 5 required ttsOnnx fields and renders cleanly in Markdown.
        let store = StreamingTtsTelemetryStore()
        store.recordPlaybackStarted(ttfaMs: 412.6, firstChunkChars: 11, mode: .streaming)
        store.recordTurnFinished(chunkCount: 3, mode: .streaming)
        store.recordBargeIn(cancelMs: 14.3)
        let fields = store.snapshotFields()
        XCTAssertEqual(fields["lastTtfaMs"] as? Double, 412.6)
        XCTAssertEqual(fields["lastFirstChunkChars"] as? Int, 11)
        XCTAssertEqual(fields["lastChunkCount"] as? Int, 3)
        XCTAssertEqual(fields["lastBargeInCancelMs"] as? Double, 14.3)
        XCTAssertEqual(fields["lastPipelineMode"] as? String, "streaming")

        var ttsDict: [String: Any] = [
            "sharedBertResident": true,
            "hqPool": ["resident": 1, "limit": 2],
            "fastPool": ["resident": 0, "limit": 2],
            "breadcrumb": ["state": "complete"]
        ]
        for (k, v) in fields {
            ttsDict[k] = v
        }
        let snapshot: [String: Any] = [
            "schema": CoreDiagnostics.schema,
            "platform": "ios",
            "ttsOnnx": ttsDict
        ]
        let md = CoreDiagnostics.renderMarkdown(snapshot: snapshot)
        XCTAssertTrue(md.contains("lastTtfaMs=412.6"))
        XCTAssertTrue(md.contains("firstChunkChars=11"))
        XCTAssertTrue(md.contains("chunks=3"))
        XCTAssertTrue(md.contains("bargeInCancelMs=14.3"))
        XCTAssertTrue(md.contains("mode=`streaming`"))
    }
}
