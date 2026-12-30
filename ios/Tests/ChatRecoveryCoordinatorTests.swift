import Foundation
import XCTest
@testable import QibanCompanion

final class ChatRecoveryCoordinatorTests: XCTestCase {
    private final class MutableClock: @unchecked Sendable {
        private let lock = NSLock()
        private var current: TimeInterval

        init(_ initial: TimeInterval) {
            self.current = initial
        }

        func now() -> TimeInterval {
            lock.lock()
            defer { lock.unlock() }
            return current
        }

        func advance(_ delta: TimeInterval) {
            lock.lock()
            current += delta
            lock.unlock()
        }
    }

    func testRecoveryStateMachineWatchdogRetriesAndStallsAtEightSeconds() {
        var state = ChatRecoveryState(config: .default)
        XCTAssertEqual(state.phase, .idle)

        let startDir = state.beginRecovery(reason: "foreground_probe_failed", now: 100.0)
        XCTAssertEqual(startDir, .none)
        XCTAssertTrue(state.isRecovering)

        // Before 4.5s, watchdog does nothing.
        XCTAssertEqual(state.handleWatchdogTick(now: 104.0), .none)

        // At 4.5s, watchdog forces round 1 rebuild + reload.
        let retry1 = state.handleWatchdogTick(now: 104.6)
        XCTAssertEqual(retry1, .forceRebuildAndReload(round: 1, reason: "watchdog_retry_1"))
        XCTAssertEqual(state.autoRetriesUsed, 1)

        // At 8.0s total elapsed, watchdog stalls and surfaces manual reconnect button.
        let stalled = state.handleWatchdogTick(now: 108.1)
        XCTAssertEqual(stalled, .showManualReconnect(reason: "watchdog_retry_1"))
        XCTAssertTrue(state.isStalled)

        // Manual reconnect clears stalled state and triggers a fresh recovery round.
        let manual = state.beginManualReconnect(now: 112.0)
        XCTAssertEqual(manual, .forceRebuildAndReload(round: 0, reason: "manual_reconnect"))
        XCTAssertTrue(state.isRecovering)
        XCTAssertFalse(state.isStalled)
        XCTAssertEqual(state.autoRetriesUsed, 0)

        // Ready handshake resets everything back to idle.
        state.markReady()
        XCTAssertEqual(state.phase, .idle)
        XCTAssertFalse(state.isRecovering)
        XCTAssertFalse(state.isStalled)
    }

    func testNavigationFailuresCapAtTwoAutoRetriesThenShowManualReconnect() {
        var state = ChatRecoveryState(config: .default)
        _ = state.beginRecovery(reason: "webcontent_terminated", now: 10.0)

        let r1 = state.handleNavigationFailed(reason: "provisional_nav_failed", now: 10.5)
        XCTAssertEqual(r1, .forceRebuildAndReload(round: 1, reason: "provisional_nav_failed"))
        let r2 = state.handleNavigationFailed(reason: "provisional_nav_failed", now: 11.0)
        XCTAssertEqual(r2, .forceRebuildAndReload(round: 2, reason: "provisional_nav_failed"))
        let r3 = state.handleNavigationFailed(reason: "provisional_nav_failed", now: 11.5)
        XCTAssertEqual(r3, .showManualReconnect(reason: "provisional_nav_failed"))
        XCTAssertTrue(state.isStalled)
    }

    @MainActor
    func testAsyncWatchdogCoordinatorTriggersRetryThenStallsAndRecordsDiagnostics() async {
        let clock = MutableClock(50.0)
        let fastConfig = ChatRecoveryWatchdogConfig(
            firstRetryDelaySeconds: 0.12,
            manualFallbackDelaySeconds: 0.28,
            maxAutoRetryRounds: 2
        )
        let coordinator = ChatRecoveryCoordinator(config: fastConfig, nowProvider: { clock.now() })
        var rebuildReasons: [String] = []
        var stalledObserved = false

        coordinator.onForceRebuildAndReload = { reason in
            rebuildReasons.append(reason)
        }
        coordinator.onOverlayUpdate = { _, stalled, _ in
            if stalled { stalledObserved = true }
        }

        coordinator.beginRecovery(reason: "foreground_probe_failed")
        clock.advance(0.15)
        try? await Task.sleep(nanoseconds: 90_000_000)
        XCTAssertEqual(rebuildReasons.count, 1)
        XCTAssertEqual(rebuildReasons.first, "watchdog_retry_1")
        XCTAssertFalse(stalledObserved)

        clock.advance(0.20)
        try? await Task.sleep(nanoseconds: 90_000_000)
        XCTAssertTrue(stalledObserved)
        XCTAssertTrue(coordinator.isStalled)

        let diag = coordinator.diagnosticsSnapshot()
        XCTAssertEqual(diag["totalRecoveries"] as? Int, 1)
        XCTAssertEqual(diag["watchdogRetries"] as? Int, 1)
        XCTAssertEqual(diag["stalledCount"] as? Int, 1)
        XCTAssertEqual(diag["isStalled"] as? Bool, true)

        coordinator.markReady()
        XCTAssertFalse(coordinator.isStalled)
        XCTAssertFalse(coordinator.isRecovering)
    }

    func testLoopbackHealthProbeReturnsFalseWhenPortIsUnreachable() async {
        let alive = await ChatRecoveryCoordinator.probeLoopbackHealth(port: 1, token: "invalid", timeout: 0.25)
        XCTAssertFalse(alive)
    }
}
