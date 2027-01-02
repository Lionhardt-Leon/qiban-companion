import Foundation
import XCTest
@testable import QibanCompanion

final class VmSlice5RegressionsTests: XCTestCase {
    private func waitUntil(
        timeout: TimeInterval = 3.0,
        _ predicate: @escaping @Sendable () async -> Bool
    ) async {
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            if await predicate() { return }
            try? await Task.sleep(nanoseconds: 10_000_000)
        }
    }

    func testArbiterFailSynthesisFromStaleEpochDoesNotDeleteTurnB() async {
        let arbiter = StreamingTtsArbiter()
        _ = await arbiter.startTurn(turnId: "turnA", speakerId: "s1", priority: .groupTurn)
        _ = await arbiter.appendDelta(turnId: "turnA", textDelta: "你好。")
        _ = await arbiter.finishInput(turnId: "turnA")

        _ = await arbiter.startTurn(turnId: "turnB", speakerId: "s2", priority: .groupTurn)
        _ = await arbiter.appendDelta(turnId: "turnB", textDelta: "我在。")
        _ = await arbiter.finishInput(turnId: "turnB")

        let workA0 = await arbiter.takeNextSynthWork()
        XCTAssertEqual(workA0?.request.turnId, "turnA")
        let chunkA0 = await arbiter.completeSynthesis(
            request: workA0!.request,
            output: StreamingTtsSynthOutput(samples: [0.1, 0.2], sampleRate: 32000, diagnostics: "m", synthMs: 1)
        )
        XCTAssertNotNil(chunkA0)
        let playingA0 = await arbiter.takeNextPlaybackChunk()
        XCTAssertEqual(playingA0?.turnId, "turnA")

        // Lookahead pulls turnB chunk 0 under epoch 1.
        let staleWorkB0 = await arbiter.takeNextSynthWork()
        XCTAssertEqual(staleWorkB0?.request.turnId, "turnB")
        XCTAssertEqual(staleWorkB0?.request.generationEpoch, 1)

        // Cancel playing turnA -> bumps epoch to 2 and re-queues turnB under epoch 2.
        let cancelEffect = await arbiter.cancelTurn(turnId: "turnA")
        XCTAssertTrue(cancelEffect.wasPlayingTurn)
        XCTAssertEqual(cancelEffect.newEpoch, 2)

        let freshWorkB0 = await arbiter.takeNextSynthWork()
        XCTAssertEqual(freshWorkB0?.request.turnId, "turnB")
        XCTAssertEqual(freshWorkB0?.request.generationEpoch, 2)

        // Late failure from stale epoch 1 must NOT decrement or prune turnB.
        await arbiter.failSynthesis(request: staleWorkB0!.request)

        let completedB0 = await arbiter.completeSynthesis(
            request: freshWorkB0!.request,
            output: StreamingTtsSynthOutput(samples: [0.3, 0.4], sampleRate: 32000, diagnostics: "m", synthMs: 1)
        )
        XCTAssertNotNil(completedB0)
        XCTAssertEqual(completedB0?.turnId, "turnB")
        XCTAssertEqual(completedB0?.generationEpoch, 2)

        let playbackB0 = await arbiter.takeNextPlaybackChunk()
        XCTAssertEqual(playbackB0?.turnId, "turnB")
        XCTAssertEqual(playbackB0?.generationEpoch, 2)
    }

    func testPipelineStreamCancelQueuedTurnDoesNotFadeOutActiveTurn() async {
        let synth = StreamingTtsMockSynthesizer(chunkDelayMs: 15, stageCheckpoints: 2)
        let sink = StreamingTtsMockPcmSink(chunkDurationMs: 500)
        let log = StreamingTtsMockEventLog()
        let pipeline = StreamingTtsPipeline(
            synthesizer: synth,
            player: sink,
            onEvent: { event in Task { await log.append(event) } }
        )

        _ = await pipeline.enqueueSpeakerTurn(turnId: "turnA", speakerId: "s1", text: "今天天气真好呀。")
        _ = await pipeline.enqueueSpeakerTurn(turnId: "turnB", speakerId: "s2", text: "待会儿去散步吧。")

        await waitUntil { sink.isPlaying }
        let cancelMs = await pipeline.streamCancel(turnId: "turnB", reason: .cancelTurn)
        XCTAssertEqual(cancelMs, 0)
        XCTAssertEqual(sink.snapshotStats().fadeStopCount, 0)

        await waitUntil {
            let evs = await log.events
            return evs.contains {
                if case .turnFinished(let tid, _, _, _) = $0 { return tid == "turnA" }
                return false
            }
        }
        XCTAssertEqual(sink.snapshotStats().fadeStopCount, 0)
        let plays = sink.snapshotRecords()
        XCTAssertEqual(plays.map(\.turnId), ["turnA"])
        XCTAssertEqual(plays.first?.completedNormally, true)
    }

    func testPcmSyncBoxFadeEpochInvalidatesInFlightFadeOnNewChunk() {
        let box = StreamingPcmSyncBox()
        let epoch0 = box.currentEpoch()
        let tokenA = box.registerCompletionIfEpochMatches(epoch0) { _ in }
        XCTAssertNotNil(tokenA)
        XCTAssertTrue(box.isPlaying)

        let snap1 = box.bumpEpochAndDrainSnapshot()
        XCTAssertTrue(snap1.wasPlaying)
        XCTAssertEqual(snap1.callbacks.count, 1)
        XCTAssertTrue(box.matches(epoch: snap1.epoch, fadeEpoch: snap1.fadeEpoch))

        // Incoming chunk bumps fadeEpoch before registering playback -> stale fade must abort.
        _ = box.bumpFadeEpoch()
        XCTAssertFalse(box.matches(epoch: snap1.epoch, fadeEpoch: snap1.fadeEpoch))

        let tokenB = box.registerCompletionIfEpochMatches(snap1.epoch) { _ in }
        XCTAssertNotNil(tokenB)
        XCTAssertFalse(box.matches(epoch: snap1.epoch, fadeEpoch: snap1.fadeEpoch))

        let snap2 = box.bumpEpochAndDrainSnapshot()
        XCTAssertTrue(snap2.wasPlaying)
        XCTAssertNotEqual(snap1.epoch, snap2.epoch)
        XCTAssertNotEqual(snap1.fadeEpoch, snap2.fadeEpoch)
        XCTAssertFalse(box.matches(epoch: snap1.epoch, fadeEpoch: snap1.fadeEpoch))
        XCTAssertTrue(box.matches(epoch: snap2.epoch, fadeEpoch: snap2.fadeEpoch))

        let gate = StreamingOneShotGate()
        XCTAssertTrue(gate.claim())
        XCTAssertFalse(gate.claim())
    }

    func testCardGameLibraryRejectsInvalidPreferencesAndSafelyIgnoresCorruptState() throws {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("vm5-card-\(UUID().uuidString)", isDirectory: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let lib = CardGameLibrary(baseDirectory: dir)

        let invalidPayloads = [
            #"{bad json"#,
            #"[]"#,
            #"{"preferences":"bad"}"#,
            #"{"preferences":[1,2,3]}"#,
            #"{"preferences":null}"#,
            #"{"theme":"default"}"#
        ]
        for bad in invalidPayloads {
            XCTAssertFalse(CardGameLibrary.isValidStateJSON(bad))
            XCTAssertThrowsError(try lib.persist(bad))
        }

        // Valid state round-trips verbatim.
        let good = #"{"preferences":{"sound":true,"volume":0.8}}"#
        try lib.persist(good)
        XCTAssertEqual(try lib.state(), good)

        // Corrupt state file on disk returns nil safely without crashing bootstrap.
        for bad in invalidPayloads {
            try Data(bad.utf8).write(to: lib.stateFileURL, options: .atomic)
            XCTAssertNil(try lib.state())
        }
    }

    @MainActor
    func testChatRecoveryColdStartProvisionalFailureAndLifecycleReset() async {
        let coordinator = ChatRecoveryCoordinator()
        var rebuildReasons: [String] = []
        coordinator.onForceRebuildAndReload = { reason in
            rebuildReasons.append(reason)
        }

        // Non-provisional failure while idle stays idle.
        coordinator.handleNavigationFailed(reason: "nav_failed")
        XCTAssertFalse(coordinator.isRecovering)

        // Cold-start provisional failure enters recovery and triggers rebuild.
        coordinator.handleNavigationFailed(reason: "provisional_nav_failed")
        XCTAssertTrue(coordinator.isRecovering)
        for _ in 0..<50 where rebuildReasons.isEmpty {
            try? await Task.sleep(nanoseconds: 10_000_000)
        }
        XCTAssertEqual(rebuildReasons, ["provisional_nav_failed"])

        coordinator.markReady()
        XCTAssertFalse(coordinator.isRecovering)
        XCTAssertFalse(coordinator.isStalled)

        // ChatWebLifecycleCoordinator.resetForDispose restores surfaceVisible & suspended.
        let lifecycle = ChatWebLifecycleCoordinator()
        lifecycle.prepareBackgroundHide(webView: nil)
        lifecycle.setSuspended(true, webView: nil, onSuspendWork: {})
        XCTAssertFalse(lifecycle.surfaceVisible)
        XCTAssertTrue(lifecycle.suspended)
        XCTAssertFalse(lifecycle.isForegroundVisible)

        lifecycle.resetForDispose()
        XCTAssertTrue(lifecycle.surfaceVisible)
        XCTAssertFalse(lifecycle.suspended)
        XCTAssertTrue(lifecycle.isForegroundVisible)
    }

    @MainActor
    func testLifecycleCleanupBagsCancelAndInvalidateCleanly() {
        let cancelFlag = StreamingOneShotGate()
        let taskBag = TaskCancelBag()
        taskBag.set("k") { _ = cancelFlag.claim() }
        taskBag.cancelAll()
        XCTAssertFalse(cancelFlag.claim(), "TaskCancelBag.cancelAll must run registered cancel closure")

        let center = NotificationCenter()
        let obsBag = NotificationObserverBag(notificationCenter: center)
        let hitGate = StreamingOneShotGate()
        let obs = center.addObserver(forName: Notification.Name("vm5.bag.test"), object: nil, queue: nil) { _ in
            _ = hitGate.claim()
        }
        obsBag.add(obs)
        obsBag.removeAll()
        center.post(name: Notification.Name("vm5.bag.test"), object: nil)
        XCTAssertTrue(hitGate.claim(), "NotificationObserverBag.removeAll must unregister observer")

        let timerBag = MainThreadTimerBag()
        let t = Timer.scheduledTimer(withTimeInterval: 60, repeats: false) { _ in }
        timerBag.replace(t)
        XCTAssertTrue(t.isValid)
        timerBag.invalidate()
        XCTAssertFalse(t.isValid)
    }

    func testURLSessionInvalidationBagReplacesAndInvalidatesSessions() async {
        final class InvalidationDelegate: NSObject, URLSessionDelegate, @unchecked Sendable {
            let expectation: XCTestExpectation
            init(_ expectation: XCTestExpectation) {
                self.expectation = expectation
            }
            func urlSession(_ session: URLSession, didBecomeInvalidWithError error: Error?) {
                expectation.fulfill()
            }
        }

        let exp1 = expectation(description: "first session invalidated on replace")
        let exp2 = expectation(description: "second session invalidated on invalidateAndCancel")
        let s1 = URLSession(configuration: .ephemeral, delegate: InvalidationDelegate(exp1), delegateQueue: nil)
        let s2 = URLSession(configuration: .ephemeral, delegate: InvalidationDelegate(exp2), delegateQueue: nil)
        let bag = URLSessionInvalidationBag()
        bag.replace(s1)
        XCTAssertTrue(bag.current() === s1)
        bag.replace(s1)
        XCTAssertTrue(bag.current() === s1)
        bag.replace(s2)
        XCTAssertTrue(bag.current() === s2)
        await fulfillment(of: [exp1], timeout: 2.0)
        bag.invalidateAndCancel()
        XCTAssertNil(bag.current())
        await fulfillment(of: [exp2], timeout: 2.0)
    }
}
