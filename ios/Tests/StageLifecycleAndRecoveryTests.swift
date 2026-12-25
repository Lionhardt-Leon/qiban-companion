import UIKit
import WebKit
import XCTest
@testable import QibanCompanion

final class StageLifecycleAndRecoveryTests: XCTestCase {
    @MainActor
    private final class DummyReplyHandler: NSObject, WKScriptMessageHandlerWithReply {
        func userContentController(
            _ userContentController: WKUserContentController,
            didReceive message: WKScriptMessage,
            replyHandler: @escaping (Any?, String?) -> Void
        ) {
            replyHandler(["ok": true], nil)
        }
    }

    func testRecoveryDefersWhileHiddenAndReloadsImmediatelyOnForeground() {
        var state = WebContentRecoveryState()

        let hiddenAction = state.handleProcessTerminated(isForegroundVisible: false, now: 100)
        XCTAssertEqual(hiddenAction, .deferUntilForeground)
        XCTAssertTrue(state.needsReloadOnForeground)
        XCTAssertTrue(state.recentCrashTimestamps.isEmpty)

        // Repeated background reclamations must not consume foreground retry budget.
        let hiddenAgain = state.handleProcessTerminated(isForegroundVisible: false, now: 105)
        XCTAssertEqual(hiddenAgain, .deferUntilForeground)
        XCTAssertTrue(state.recentCrashTimestamps.isEmpty)

        let resumeAction = state.handleBecameForeground(now: 120)
        XCTAssertEqual(resumeAction, .reloadAfter(delay: 0, attempt: 1, maxAttempts: 3))
        XCTAssertFalse(state.needsReloadOnForeground)
        XCTAssertEqual(state.handleBecameForeground(now: 121), .none)
    }

    func testRecoveryBackoffAndCrashCapStopInfiniteReloadLoops() {
        let policy = WebContentRecoveryPolicy(
            maxForegroundReloads: 3,
            windowSeconds: 60,
            backoffDelays: [0.4, 1.5, 4.0],
            stableResetSeconds: 20
        )
        var state = WebContentRecoveryState(policy: policy)

        XCTAssertEqual(
            state.handleProcessTerminated(isForegroundVisible: true, now: 10),
            .reloadAfter(delay: 0.4, attempt: 1, maxAttempts: 3)
        )
        XCTAssertEqual(
            state.handleProcessTerminated(isForegroundVisible: true, now: 12),
            .reloadAfter(delay: 1.5, attempt: 2, maxAttempts: 3)
        )
        XCTAssertEqual(
            state.handleProcessTerminated(isForegroundVisible: true, now: 16),
            .reloadAfter(delay: 4.0, attempt: 3, maxAttempts: 3)
        )
        XCTAssertEqual(
            state.handleProcessTerminated(isForegroundVisible: true, now: 22),
            .exhausted(attempts: 3)
        )
        XCTAssertTrue(state.exhausted)

        // After the 60s rolling window expires, recovery resumes cleanly.
        XCTAssertEqual(
            state.handleProcessTerminated(isForegroundVisible: true, now: 90),
            .reloadAfter(delay: 0.4, attempt: 1, maxAttempts: 3)
        )
        XCTAssertFalse(state.exhausted)
    }

    func testRecoveryStableReadyWindowResetsCrashBudget() {
        let policy = WebContentRecoveryPolicy(
            maxForegroundReloads: 2,
            windowSeconds: 60,
            backoffDelays: [0.4, 1.5],
            stableResetSeconds: 20
        )
        var state = WebContentRecoveryState(policy: policy)

        _ = state.handleProcessTerminated(isForegroundVisible: true, now: 10)
        state.markReady(now: 11)
        // Crash after running stably for 25s (>= 20s) resets crash counter to attempt 1.
        XCTAssertEqual(
            state.handleProcessTerminated(isForegroundVisible: true, now: 36),
            .reloadAfter(delay: 0.4, attempt: 1, maxAttempts: 2)
        )
        // Quick follow-up crash without becoming ready again must NOT inherit old lastReadyAt.
        XCTAssertEqual(
            state.handleProcessTerminated(isForegroundVisible: true, now: 58),
            .reloadAfter(delay: 1.5, attempt: 2, maxAttempts: 2)
        )
        XCTAssertEqual(
            state.handleProcessTerminated(isForegroundVisible: true, now: 60),
            .exhausted(attempts: 2)
        )
    }

    @MainActor
    func testRecoveryControllerCancelsBackoffWhenHiddenAndRearmsForegroundReload() async {
        let policy = WebContentRecoveryPolicy(
            maxForegroundReloads: 3,
            windowSeconds: 60,
            backoffDelays: [0.35],
            stableResetSeconds: 20
        )
        let controller = WebContentRecoveryController(policy: policy)
        var reloadCount = 0

        _ = controller.handleTerminated(
            isForegroundVisible: true,
            now: 10,
            onReload: { _, _ in reloadCount += 1 },
            onExhausted: { _ in XCTFail("Should not exhaust on first crash") }
        )
        controller.markHidden()
        XCTAssertTrue(controller.needsReloadOnForeground)

        try? await Task.sleep(nanoseconds: 450_000_000)
        XCTAssertEqual(reloadCount, 0)

        _ = controller.handleForegroundResume(
            now: 12,
            onReload: { _, _ in reloadCount += 1 },
            onExhausted: { _ in XCTFail("Should not exhaust on foreground resume") }
        )
        try? await Task.sleep(nanoseconds: 80_000_000)
        XCTAssertEqual(reloadCount, 1)
    }

    func testFourLevelThermalPolicyDowngradesSixGiBDevicesEarlier() {
        let ram8GiB: UInt64 = 8 * 1024 * 1024 * 1024
        let ram6GiB: UInt64 = 6 * 1024 * 1024 * 1024
        let ram4GiB: UInt64 = 4 * 1024 * 1024 * 1024

        let nominal8 = StageThermalPolicy.evaluate(
            thermal: .nominal,
            lowPowerMode: false,
            preferredMode: .performance,
            physicalMemory: ram8GiB
        )
        XCTAssertEqual(nominal8.effectiveThermal, .nominal)
        XCTAssertEqual(nominal8.effectiveWebMode, "quality")
        XCTAssertEqual(nominal8.stage2dMaxFPS, 30)
        XCTAssertEqual(nominal8.sceneKitFPS, 60)
        XCTAssertFalse(nominal8.shouldClearArchiveCache)
        XCTAssertFalse(nominal8.shouldTeardownInactiveStage)

        // > 6 GiB stays at quality in .fair; <= 6 GiB steps down earlier to adaptive + serious (30fps / MSAA=0).
        let fair8 = StageThermalPolicy.evaluate(
            thermal: .fair,
            lowPowerMode: false,
            preferredMode: .performance,
            physicalMemory: ram8GiB
        )
        let fair6 = StageThermalPolicy.evaluate(
            thermal: .fair,
            lowPowerMode: false,
            preferredMode: .performance,
            physicalMemory: ram6GiB
        )
        XCTAssertEqual(fair8.effectiveThermal, .fair)
        XCTAssertEqual(fair8.effectiveWebMode, "quality")
        XCTAssertEqual(fair8.stage2dMaxFPS, 30)

        XCTAssertEqual(fair6.effectiveThermal, .serious)
        XCTAssertEqual(fair6.effectiveWebMode, "adaptive")
        XCTAssertEqual(fair6.stage2dMaxFPS, 20)
        XCTAssertEqual(fair6.sceneKitFPS, 30)

        // At .serious, <= 6 GiB drops all the way to battery (PostFX off) and clears 3D archive cache.
        let serious8 = StageThermalPolicy.evaluate(
            thermal: .serious,
            lowPowerMode: false,
            preferredMode: .balanced,
            physicalMemory: ram8GiB
        )
        let serious4 = StageThermalPolicy.evaluate(
            thermal: .serious,
            lowPowerMode: false,
            preferredMode: .balanced,
            physicalMemory: ram4GiB
        )
        XCTAssertEqual(serious8.effectiveWebMode, "adaptive")
        XCTAssertFalse(serious8.shouldClearArchiveCache)

        XCTAssertEqual(serious4.effectiveWebMode, "battery")
        XCTAssertEqual(serious4.stage2dMaxFPS, 15)
        XCTAssertEqual(serious4.sceneKitFPS, 20)
        XCTAssertTrue(serious4.shouldClearArchiveCache)
        XCTAssertFalse(serious4.shouldTeardownInactiveStage)

        // .critical forces battery mode, archive cleanup, and inactive stage teardown on all devices.
        let critical8 = StageThermalPolicy.evaluate(
            thermal: .critical,
            lowPowerMode: false,
            preferredMode: .performance,
            physicalMemory: ram8GiB
        )
        XCTAssertEqual(critical8.effectiveThermal, .critical)
        XCTAssertEqual(critical8.effectiveWebMode, "battery")
        XCTAssertEqual(critical8.stage2dMaxFPS, 15)
        XCTAssertEqual(critical8.sceneKitFPS, 20)
        XCTAssertTrue(critical8.shouldClearArchiveCache)
        XCTAssertTrue(critical8.shouldTeardownInactiveStage)
    }

    @MainActor
    func testThermalMemoryGuardTearsDownInactivePortraitOnCriticalAndMemoryWarning() async {
        let center = NotificationCenter()
        var currentThermal: StageThermalLevel = .nominal
        var reasons: [StageMemoryCleanupReason] = []

        let portrait = PortraitStage(deferInitialLoad: true)
        let snowbreak = SnowbreakStage()
        let nativeStage = CompanionStage()
        XCTAssertFalse(portrait.isMounted)

        let guardObj = StageThermalMemoryGuard(
            notificationCenter: center,
            physicalMemory: 6 * 1024 * 1024 * 1024,
            thermalProvider: { currentThermal },
            lowPowerProvider: { false },
            modeProvider: { .balanced }
        )
        guardObj.onCleanupTriggered = { reason, _ in
            reasons.append(reason)
        }
        guardObj.attach(
            snowbreak: snowbreak,
            portrait: portrait,
            nativeStage: nativeStage,
            activeEngine: "snowbreak"
        )

        // Mount portrait lazily, then trigger critical thermal -> inactive portrait must tear down.
        _ = portrait.makeView()
        XCTAssertTrue(portrait.isMounted)
        currentThermal = .critical
        center.post(name: ProcessInfo.thermalStateDidChangeNotification, object: nil)
        try? await Task.sleep(nanoseconds: 80_000_000)
        XCTAssertFalse(portrait.isMounted)
        XCTAssertEqual(reasons.last, .criticalThermal)

        // Remount portrait, then post UIApplication memory warning -> must tear down again.
        _ = portrait.makeView()
        XCTAssertTrue(portrait.isMounted)
        currentThermal = .nominal
        center.post(name: UIApplication.didReceiveMemoryWarningNotification, object: nil)
        try? await Task.sleep(nanoseconds: 80_000_000)
        XCTAssertFalse(portrait.isMounted)
        XCTAssertEqual(reasons.last, .memoryWarning)
        withExtendedLifetime(guardObj) {}
    }

    func testSnowbreakSchemeClearsMappedZipCacheAndReloadsFromDisk() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("snow-cache-" + UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }

        let library = SnowbreakLibrary(directory: dir)
        try SnowbreakFixture.data.write(to: library.current)
        let scheme = SnowbreakScheme(library: library)
        XCTAssertFalse(scheme.hasCachedArchive)

        let indexURL = try XCTUnwrap(URL(string: "companion-snowbreak://local/pkg-index/current.snowbreak"))
        let (firstData, firstMime) = try scheme.resource(indexURL)
        XCTAssertEqual(firstMime, "application/json")
        XCTAssertFalse(firstData.isEmpty)
        XCTAssertTrue(scheme.hasCachedArchive)

        scheme.clearCache()
        XCTAssertFalse(scheme.hasCachedArchive)

        // Disk asset stays intact and re-opens cleanly on demand.
        let (secondData, _) = try scheme.resource(indexURL)
        XCTAssertEqual(secondData.count, firstData.count)
        XCTAssertTrue(scheme.hasCachedArchive)
        scheme.clearCache()
        XCTAssertFalse(scheme.hasCachedArchive)
    }

    @MainActor
    func testPortraitLazyMountTeardownAndRebuild() {
        let stage = PortraitStage(deferInitialLoad: true)
        XCTAssertFalse(stage.isMounted)

        let first = stage.makeView()
        XCTAssertTrue(stage.isMounted)
        XCTAssertTrue(first.navigationDelegate === stage)

        stage.teardown()
        XCTAssertFalse(stage.isMounted)
        XCTAssertFalse(stage.ready)
        XCTAssertTrue(stage.isPaused)
        XCTAssertNil(first.navigationDelegate)

        let second = stage.makeView()
        XCTAssertTrue(stage.isMounted)
        XCTAssertTrue(first !== second)
        stage.teardown()
    }

    @MainActor
    func testAsyncTimeoutPreventsCardGameExitHangAndWeakReplyProxyDoesNotRetain() async {
        let started = ProcessInfo.processInfo.systemUptime
        await WebViewAsyncTimeout.run(seconds: 0.12) {
            try? await Task.sleep(nanoseconds: 5_000_000_000)
        }
        let elapsed = ProcessInfo.processInfo.systemUptime - started
        XCTAssertLessThan(elapsed, 1.0)

        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("card-exit-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: tmp) }
        let store = LocalStore(directory: tmp, readKey: { "" })
        let controller = CardGameController(store: store)
        var closeCount = 0
        controller.close { closeCount += 1 }
        controller.close { closeCount += 1 }
        try? await Task.sleep(nanoseconds: 120_000_000)
        XCTAssertEqual(closeCount, 1)

        weak var weakHandler: DummyReplyHandler?
        var proxy: WeakScriptMessageReplyProxy?
        autoreleasepool {
            let handler = DummyReplyHandler()
            weakHandler = handler
            proxy = WeakScriptMessageReplyProxy(handler)
        }
        XCTAssertNil(weakHandler)
        XCTAssertNil(proxy?.target)
    }
}
