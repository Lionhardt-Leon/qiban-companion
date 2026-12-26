import Foundation
import AVFoundation
import UIKit
import XCTest
@testable import QibanCompanion

final class StreamingTtsPipelineTests: XCTestCase {
    private static let threeChunkSample =
        "今天外面的阳光特别温柔，我们待会儿一起去海边散散步顺便买两杯冰拿铁坐在长椅上吹海风吧。晚上回去再一起做一顿热乎乎的晚餐怎么样，感觉今天一切都会很顺利呢！"

    private func waitUntil(
        timeout: TimeInterval = 3.0,
        _ predicate: @escaping @Sendable () async -> Bool
    ) async {
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            let met = await predicate()
            if met { return }
            try? await Task.sleep(nanoseconds: 10_000_000)
        }
    }

    func testPipelineFirstChunkTtfaAndLookaheadOverlap() async {
        let synth = StreamingTtsMockSynthesizer(chunkDelayMs: 35)
        let sink = StreamingTtsMockPcmSink(chunkDurationMs: 110)
        let log = StreamingTtsMockEventLog()
        let telemetry = StreamingTtsTelemetryStore()

        let pipeline = StreamingTtsPipeline(
            synthesizer: synth,
            player: sink,
            telemetry: telemetry,
            onEvent: { event in
                Task { await log.append(event) }
            }
        )

        _ = await pipeline.speakFullText(
            turnId: "t1",
            speakerId: "hq:enya_zh",
            text: Self.threeChunkSample
        )

        await waitUntil {
            let evs = await log.events
            return evs.contains {
                if case .turnFinished(let tid, _, _, _) = $0 { return tid == "t1" }
                return false
            }
        }

        let traces = await synth.traces
        let plays = sink.snapshotRecords()
        let stats = sink.snapshotStats()
        let events = await log.events

        XCTAssertEqual(traces.count, 3)
        XCTAssertEqual(plays.map(\.chunkIndex), [0, 1, 2])
        XCTAssertEqual(stats.maxConcurrent, 1)

        // Chunk 0 started playing BEFORE Chunk 1 and Chunk 2 finished synthesis (fast TTFA).
        XCTAssertLessThan(plays[0].startedAt, traces[1].finishedAt)
        XCTAssertLessThan(plays[0].startedAt, traces[2].finishedAt)

        // Lookahead=1: Chunk 1 started synthesizing BEFORE Chunk 0 finished playing.
        XCTAssertLessThan(traces[1].startedAt, plays[0].endedAt)

        let startIdx = events.firstIndex {
            if case .playbackStarted(let tid, _, _, _, _) = $0 { return tid == "t1" }
            return false
        }
        let finishIdx = events.firstIndex {
            if case .turnFinished(let tid, _, let count, _) = $0 { return tid == "t1" && count == 3 }
            return false
        }
        XCTAssertNotNil(startIdx)
        XCTAssertNotNil(finishIdx)
        if let s = startIdx, let f = finishIdx {
            XCTAssertLessThan(s, f)
        }

        let snap = telemetry.snapshotFields()
        XCTAssertEqual(snap["lastPipelineMode"] as? String, "streaming")
        XCTAssertEqual(snap["lastChunkCount"] as? Int, 3)
        XCTAssertNotNil(snap["lastTtfaMs"] as? Double)
    }

    func testBargeInInterruptsPlaybackCancelsInFlightSynthAndDropsQueuedChunks() async {
        let synth = StreamingTtsMockSynthesizer(chunkDelayMs: 220, stageCheckpoints: 11)
        let sink = StreamingTtsMockPcmSink(chunkDurationMs: 300)
        let log = StreamingTtsMockEventLog()
        let telemetry = StreamingTtsTelemetryStore()

        let pipeline = StreamingTtsPipeline(
            synthesizer: synth,
            player: sink,
            telemetry: telemetry,
            onEvent: { event in
                Task { await log.append(event) }
            }
        )

        let epochBefore = await pipeline.speakFullText(
            turnId: "barge1",
            speakerId: "hq:enya_zh",
            text: Self.threeChunkSample
        )

        // Wait until Chunk 0 is actively playing AND Chunk 1 has entered the synthesizer.
        await waitUntil {
            let activeIdx = await synth.activeChunkIndex
            return sink.isPlaying && activeIdx == 1
        }

        let cancelMs = await pipeline.bargeIn(reason: .userBargeIn)
        let epochAfter = await pipeline.currentEpoch()

        try? await Task.sleep(nanoseconds: 80_000_000)

        let traces = await synth.traces
        let plays = sink.snapshotRecords()
        let stats = sink.snapshotStats()

        XCTAssertGreaterThan(epochAfter, epochBefore)
        XCTAssertGreaterThanOrEqual(stats.fadeStopCount, 1)
        XCTAssertLessThanOrEqual(stats.lastFadeMs, 20)
        XCTAssertLessThan(cancelMs, 150.0)

        // Chunk 1 received cooperative cancellation and exited early; Chunk 2 never entered synth.
        let chunk1Trace = traces.first(where: { $0.chunkIndex == 1 })
        XCTAssertNotNil(chunk1Trace)
        XCTAssertEqual(chunk1Trace?.cancelledEarly, true)
        XCTAssertFalse(traces.contains(where: { $0.chunkIndex == 2 }))

        // No residual Chunk 1 or Chunk 2 audio ever played.
        XCTAssertEqual(plays.map(\.chunkIndex), [0])
        XCTAssertEqual(plays.first?.completedNormally, false)

        let busyNow = await pipeline.isBusy()
        XCTAssertFalse(busyNow)
        XCTAssertNotNil(telemetry.snapshotFields()["lastBargeInCancelMs"] as? Double)
    }

    func testGroupVoiceFloorSequentialCrossSpeakerPreSynthAndUserInterrupt() async {
        let synth = StreamingTtsMockSynthesizer(chunkDelayMs: 30)
        let sink = StreamingTtsMockPcmSink(chunkDurationMs: 110)
        let log = StreamingTtsMockEventLog()
        let pipeline = StreamingTtsPipeline(
            synthesizer: synth,
            player: sink,
            telemetry: nil,
            onEvent: { event in
                Task { await log.append(event) }
            }
        )

        _ = await pipeline.enqueueSpeakerTurn(
            turnId: "speakerA",
            speakerId: "hq:enya_zh",
            text: "今天外面的阳光特别温柔，我们待会儿一起去海边散散步看看晚霞吧。"
        )
        _ = await pipeline.enqueueSpeakerTurn(
            turnId: "speakerB",
            speakerId: "hq:fenny_zh",
            text: "太好啦，我也马上收拾东西跟着一起去！"
        )

        await waitUntil {
            let evs = await log.events
            return evs.contains {
                if case .turnFinished(let tid, _, _, _) = $0 { return tid == "speakerB" }
                return false
            }
        }

        let traces = await synth.traces
        let plays = sink.snapshotRecords()
        let stats = sink.snapshotStats()

        XCTAssertEqual(stats.maxConcurrent, 1)
        XCTAssertEqual(plays.map { "\($0.turnId):\($0.chunkIndex)" }, ["speakerA:0", "speakerA:1", "speakerB:0"])

        // Cross-speaker lookahead: Speaker B Chunk 0 started synthesizing before Speaker A Chunk 1 ended.
        let traceB0 = traces.first(where: { $0.turnId == "speakerB" && $0.chunkIndex == 0 })
        let playA1 = plays.first(where: { $0.turnId == "speakerA" && $0.chunkIndex == 1 })
        XCTAssertNotNil(traceB0)
        XCTAssertNotNil(playA1)
        if let b0 = traceB0, let a1 = playA1 {
            XCTAssertLessThan(b0.startedAt, a1.endedAt)
        }

        // User interruption mid-group clears both Speaker A2 and queued Speaker B2.
        let slowSink = StreamingTtsMockPcmSink(chunkDurationMs: 260)
        let slowSynth = StreamingTtsMockSynthesizer(chunkDelayMs: 30)
        let groupPipe = StreamingTtsPipeline(synthesizer: slowSynth, player: slowSink, telemetry: nil)
        _ = await groupPipe.enqueueSpeakerTurn(
            turnId: "gA",
            speakerId: "hq:enya_zh",
            text: "今天外面的阳光特别温柔，我们去海边吧。"
        )
        _ = await groupPipe.enqueueSpeakerTurn(
            turnId: "gB",
            speakerId: "hq:fenny_zh",
            text: "好的我马上过来！"
        )
        await waitUntil { slowSink.isPlaying }
        _ = await groupPipe.bargeIn(reason: .userBargeIn)
        try? await Task.sleep(nanoseconds: 60_000_000)

        let interruptedPlays = slowSink.snapshotRecords()
        XCTAssertFalse(interruptedPlays.contains(where: { $0.turnId == "gB" }))
    }

    @MainActor func testBackgroundReclaimCompatibilityAndBluetoothPrivacyGuard() async {
        // 1. Bluetooth-only privacy guard immediately blocks speaker output when disconnected.
        let center = NotificationCenter()
        let routeBlocked = StreamingCancellationFlag()
        let realPlayer = StreamingPcmPlayer(
            sampleRate: 32000,
            notificationCenter: center,
            routeChecker: { false }
        )
        realPlayer.onRouteBlocked = {
            routeBlocked.cancel()
        }
        realPlayer.updateBluetoothOnly(true)
        let dummyChunk = StreamingPcmChunk(
            turnId: "bt1",
            speakerId: "hq:enya_zh",
            chunkIndex: 0,
            text: "隐私测试",
            samples: [Float](repeating: 0.1, count: 640),
            sampleRate: 32000,
            generationEpoch: 1,
            isFirstChunkOfTurn: true,
            isLastChunkOfTurn: true,
            synthMs: 5
        )
        let btPlayed = await realPlayer.playChunk(dummyChunk) { _ in }
        XCTAssertFalse(btPlayed)
        XCTAssertTrue(routeBlocked.isCancelled)

        // 2. Cooperative SpeechCancellation externalCheck integrates cleanly.
        let flag = StreamingCancellationFlag()
        let token = SpeechCancellation(externalCheck: { flag.isCancelled })
        XCTAssertFalse(token.isCancelled)
        flag.cancel()
        XCTAssertTrue(token.isCancelled)

        // 3. Background 12s ONNX reclaim fires cleanly once streaming turn finishes.
        let synth = StreamingTtsMockSynthesizer(chunkDelayMs: 15)
        let sink = StreamingTtsMockPcmSink(chunkDurationMs: 30)
        let probeState = StreamingTtsLifecycleProbeState()
        let lifecycleCenter = NotificationCenter()

        let lifecycle = SpeechMemoryLifecycle(
            idleTimeout: 10.0,
            backgroundDelay: 0.1,
            notificationCenter: lifecycleCenter,
            useUIKitBackgroundTask: false,
            hasResidentResources: { probeState.resident },
            isPlaybackBusy: { probeState.playbackBusy },
            isSynthesisActive: { false },
            onStopNonCallPlayback: {},
            onAbortBackgroundSynthesis: {},
            onMemoryWarning: {},
            onUnload: { _, _, reason in
                probeState.unloadReasons.append(reason)
                probeState.resident = false
            }
        )

        let pipeline = StreamingTtsPipeline(
            synthesizer: synth,
            player: sink,
            telemetry: nil,
            onBusyChanged: { active in
                Task { @MainActor in
                    probeState.playbackBusy = active
                    lifecycle.notePlaybackState(busy: active, inCall: false)
                }
            }
        )

        _ = await pipeline.speakFullText(turnId: "bg1", speakerId: "hq:enya_zh", text: "你好呀，今天过得开心吗？")
        await waitUntil {
            let busy = await pipeline.isBusy()
            return !busy
        }
        try? await Task.sleep(nanoseconds: 30_000_000)
        XCTAssertFalse(probeState.playbackBusy)

        lifecycleCenter.post(name: UIApplication.didEnterBackgroundNotification, object: nil)
        let deadline = Date().addingTimeInterval(1.5)
        while probeState.resident && Date() < deadline {
            try? await Task.sleep(nanoseconds: 20_000_000)
        }
        XCTAssertFalse(probeState.resident)
        XCTAssertEqual(probeState.unloadReasons.last, .backgroundReclaim)
        withExtendedLifetime(lifecycle) {}
    }
}
