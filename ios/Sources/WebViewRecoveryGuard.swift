import Foundation

struct WebContentRecoveryPolicy: Equatable, Sendable {
    let maxForegroundReloads: Int
    let windowSeconds: TimeInterval
    let backoffDelays: [TimeInterval]
    let stableResetSeconds: TimeInterval

    static let `default` = WebContentRecoveryPolicy(
        maxForegroundReloads: 3,
        windowSeconds: 60.0,
        backoffDelays: [0.4, 1.5, 4.0],
        stableResetSeconds: 20.0
    )
}

enum WebContentRecoveryAction: Equatable, Sendable {
    case none
    case deferUntilForeground
    case reloadAfter(delay: TimeInterval, attempt: Int, maxAttempts: Int)
    case exhausted(attempts: Int)
}

/// Pure, deterministic state machine governing WKWebView WebContent termination recovery.
struct WebContentRecoveryState: Equatable, Sendable {
    let policy: WebContentRecoveryPolicy
    private(set) var needsReloadOnForeground = false
    private(set) var recentCrashTimestamps: [TimeInterval] = []
    private(set) var exhausted = false
    private(set) var lastReadyAt: TimeInterval?

    init(policy: WebContentRecoveryPolicy = .default) {
        self.policy = policy
    }

    mutating func markReady(now: TimeInterval) {
        needsReloadOnForeground = false
        exhausted = false
        lastReadyAt = now
    }

    mutating func markNeedsReloadOnForeground() {
        needsReloadOnForeground = true
    }

    mutating func reset() {
        needsReloadOnForeground = false
        recentCrashTimestamps.removeAll()
        exhausted = false
        lastReadyAt = nil
    }

    mutating func handleProcessTerminated(
        isForegroundVisible: Bool,
        now: TimeInterval
    ) -> WebContentRecoveryAction {
        pruneHistory(now: now)
        lastReadyAt = nil
        if !isForegroundVisible {
            needsReloadOnForeground = true
            return .deferUntilForeground
        }
        needsReloadOnForeground = false
        return recordReloadAttempt(now: now, useBackoff: true)
    }

    mutating func handleBecameForeground(now: TimeInterval) -> WebContentRecoveryAction {
        guard needsReloadOnForeground else {
            return .none
        }
        needsReloadOnForeground = false
        pruneHistory(now: now)
        return recordReloadAttempt(now: now, useBackoff: false)
    }

    private mutating func pruneHistory(now: TimeInterval) {
        if let readyAt = lastReadyAt, now - readyAt >= policy.stableResetSeconds {
            recentCrashTimestamps.removeAll()
            exhausted = false
            lastReadyAt = nil
            return
        }
        let cutoff = now - policy.windowSeconds
        recentCrashTimestamps.removeAll { $0 < cutoff }
        if recentCrashTimestamps.count < max(1, policy.maxForegroundReloads) {
            exhausted = false
        }
    }

    private mutating func recordReloadAttempt(
        now: TimeInterval,
        useBackoff: Bool
    ) -> WebContentRecoveryAction {
        let cap = max(1, policy.maxForegroundReloads)
        if recentCrashTimestamps.count >= cap {
            exhausted = true
            return .exhausted(attempts: recentCrashTimestamps.count)
        }
        recentCrashTimestamps.append(now)
        let attempt = recentCrashTimestamps.count
        exhausted = false
        let delay: TimeInterval
        if !useBackoff {
            delay = 0
        } else if policy.backoffDelays.isEmpty {
            delay = 0.5
        } else {
            let idx = min(max(0, attempt - 1), policy.backoffDelays.count - 1)
            delay = max(0, policy.backoffDelays[idx])
        }
        return .reloadAfter(delay: delay, attempt: attempt, maxAttempts: cap)
    }
}

private final class RecoveryTaskBag: @unchecked Sendable {
    private let lock = NSLock()
    private var entry: (id: UUID, task: Task<Void, Never>)?

    func replace(id: UUID, task: Task<Void, Never>) {
        lock.lock()
        let previous = entry?.task
        entry = (id, task)
        lock.unlock()
        previous?.cancel()
    }

    func cancelAndClear() -> Bool {
        lock.lock()
        let previous = entry?.task
        entry = nil
        lock.unlock()
        previous?.cancel()
        return previous != nil
    }

    func clearIfMatching(id: UUID) {
        lock.lock()
        if entry?.id == id {
            entry = nil
        }
        lock.unlock()
    }

    deinit {
        lock.lock()
        let previous = entry?.task
        entry = nil
        lock.unlock()
        previous?.cancel()
    }
}

/// MainActor coordinator wrapping WebContentRecoveryState with cancellable backoff scheduling.
@MainActor
final class WebContentRecoveryController {
    private(set) var state: WebContentRecoveryState
    private let taskBag = RecoveryTaskBag()

    init(policy: WebContentRecoveryPolicy = .default) {
        self.state = WebContentRecoveryState(policy: policy)
    }

    var needsReloadOnForeground: Bool {
        state.needsReloadOnForeground
    }

    var isExhausted: Bool {
        state.exhausted
    }

    func markReady(now: TimeInterval = ProcessInfo.processInfo.systemUptime) {
        _ = taskBag.cancelAndClear()
        state.markReady(now: now)
    }

    func markHidden() {
        if taskBag.cancelAndClear() {
            state.markNeedsReloadOnForeground()
        }
    }

    func reset() {
        _ = taskBag.cancelAndClear()
        state.reset()
    }

    @discardableResult
    func recover(
        terminated: Bool,
        isForegroundVisible: Bool,
        now: TimeInterval = ProcessInfo.processInfo.systemUptime,
        onReload: @escaping @MainActor (_ attempt: Int, _ maxAttempts: Int) async -> Void,
        onExhausted: @escaping @MainActor (_ attempts: Int) -> Void
    ) -> WebContentRecoveryAction {
        if terminated {
            return handleTerminated(
                isForegroundVisible: isForegroundVisible,
                now: now,
                onReload: onReload,
                onExhausted: onExhausted
            )
        }
        return handleForegroundResume(now: now, onReload: onReload, onExhausted: onExhausted)
    }

    @discardableResult
    func handleTerminated(
        isForegroundVisible: Bool,
        now: TimeInterval = ProcessInfo.processInfo.systemUptime,
        onReload: @escaping @MainActor (_ attempt: Int, _ maxAttempts: Int) async -> Void,
        onExhausted: @escaping @MainActor (_ attempts: Int) -> Void
    ) -> WebContentRecoveryAction {
        _ = taskBag.cancelAndClear()
        let action = state.handleProcessTerminated(isForegroundVisible: isForegroundVisible, now: now)
        dispatch(action, onReload: onReload, onExhausted: onExhausted)
        return action
    }

    @discardableResult
    func handleForegroundResume(
        now: TimeInterval = ProcessInfo.processInfo.systemUptime,
        onReload: @escaping @MainActor (_ attempt: Int, _ maxAttempts: Int) async -> Void,
        onExhausted: @escaping @MainActor (_ attempts: Int) -> Void
    ) -> WebContentRecoveryAction {
        let action = state.handleBecameForeground(now: now)
        dispatch(action, onReload: onReload, onExhausted: onExhausted)
        return action
    }

    private func dispatch(
        _ action: WebContentRecoveryAction,
        onReload: @escaping @MainActor (_ attempt: Int, _ maxAttempts: Int) async -> Void,
        onExhausted: @escaping @MainActor (_ attempts: Int) -> Void
    ) {
        switch action {
        case .none, .deferUntilForeground:
            return
        case .exhausted(let attempts):
            onExhausted(attempts)
        case .reloadAfter(let delay, let attempt, let maxAttempts):
            let id = UUID()
            let task = Task { @MainActor [weak self] in
                if delay > 0 {
                    let delayNs = UInt64(delay * 1_000_000_000)
                    try? await Task.sleep(nanoseconds: delayNs)
                }
                guard let self, !Task.isCancelled else { return }
                self.taskBag.clearIfMatching(id: id)
                await onReload(attempt, maxAttempts)
            }
            taskBag.replace(id: id, task: task)
        }
    }
}
