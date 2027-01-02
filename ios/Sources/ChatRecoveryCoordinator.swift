import Foundation
import WebKit

enum ChatRecoveryPhase: Equatable, Sendable {
    case idle
    case recovering(round: Int, reason: String)
    case stalled(reason: String)
}

enum ChatRecoveryDirective: Equatable, Sendable {
    case none
    case forceRebuildAndReload(round: Int, reason: String)
    case showManualReconnect(reason: String)
}

struct ChatRecoveryWatchdogConfig: Equatable, Sendable {
    let firstRetryDelaySeconds: TimeInterval
    let manualFallbackDelaySeconds: TimeInterval
    let maxAutoRetryRounds: Int

    static let `default` = ChatRecoveryWatchdogConfig(
        firstRetryDelaySeconds: 4.5,
        manualFallbackDelaySeconds: 8.0,
        maxAutoRetryRounds: 2
    )
}

/// Pure, deterministic recovery state machine governing local chat loopback watchdog & retries.
struct ChatRecoveryState: Equatable, Sendable {
    let config: ChatRecoveryWatchdogConfig
    private(set) var phase: ChatRecoveryPhase = .idle
    private(set) var autoRetriesUsed = 0
    private(set) var startedAt: TimeInterval?
    private(set) var lastRetryAt: TimeInterval?

    init(config: ChatRecoveryWatchdogConfig = .default) {
        self.config = config
    }

    var isRecovering: Bool {
        if case .recovering = phase { return true }
        return false
    }
    var isStalled: Bool {
        if case .stalled = phase { return true }
        return false
    }
    mutating func beginRecovery(reason: String, now: TimeInterval) -> ChatRecoveryDirective {
        if case .recovering = phase { return .none }
        autoRetriesUsed = 0
        startedAt = now
        lastRetryAt = now
        phase = .recovering(round: 0, reason: reason)
        return .none
    }
    mutating func handleWatchdogTick(now: TimeInterval) -> ChatRecoveryDirective {
        guard case .recovering(_, let origReason) = phase, let started = startedAt else { return .none }
        let elapsed = max(0, now - started)
        if elapsed >= config.manualFallbackDelaySeconds {
            phase = .stalled(reason: origReason)
            return .showManualReconnect(reason: origReason)
        }
        let sinceLast = max(0, now - (lastRetryAt ?? started))
        if sinceLast >= config.firstRetryDelaySeconds && autoRetriesUsed < config.maxAutoRetryRounds {
            autoRetriesUsed += 1
            lastRetryAt = now
            let retryReason = "watchdog_retry_\(autoRetriesUsed)"
            phase = .recovering(round: autoRetriesUsed, reason: retryReason)
            return .forceRebuildAndReload(round: autoRetriesUsed, reason: retryReason)
        }
        return .none
    }
    mutating func handleNavigationFailed(reason: String, now: TimeInterval) -> ChatRecoveryDirective {
        if startedAt == nil { startedAt = now }
        let elapsed = max(0, now - (startedAt ?? now))
        if elapsed >= config.manualFallbackDelaySeconds || autoRetriesUsed >= config.maxAutoRetryRounds {
            phase = .stalled(reason: reason)
            return .showManualReconnect(reason: reason)
        }
        autoRetriesUsed += 1
        lastRetryAt = now
        phase = .recovering(round: autoRetriesUsed, reason: reason)
        return .forceRebuildAndReload(round: autoRetriesUsed, reason: reason)
    }
    mutating func beginManualReconnect(now: TimeInterval) -> ChatRecoveryDirective {
        autoRetriesUsed = 0
        startedAt = now
        lastRetryAt = now
        phase = .recovering(round: 0, reason: "manual_reconnect")
        return .forceRebuildAndReload(round: 0, reason: "manual_reconnect")
    }
    mutating func markReady() {
        phase = .idle
        autoRetriesUsed = 0
        startedAt = nil
        lastRetryAt = nil
    }
    mutating func reset() { markReady() }
}

/// Thread-safe diagnostic counter bag surfaced in `/core` diagnostics (`webviews.chatRecovery`).
final class ChatRecoveryDiagnostics: @unchecked Sendable {
    private let lock = NSLock()
    private var totalRecoveries = 0
    private var watchdogRetries = 0
    private var stalledCount = 0
    private var manualReconnects = 0
    private var foregroundProbeRestarts = 0
    private var lastReason = ""
    private var lastRecoveredAt: String?

    func recordEvent(_ kind: String, reason: String? = nil) {
        lock.lock()
        switch kind {
        case "start":
            totalRecoveries += 1
        case "probe":
            foregroundProbeRestarts += 1
        case "retry":
            watchdogRetries += 1
        case "stalled":
            stalledCount += 1
        case "manual":
            manualReconnects += 1
        default:
            break
        }
        if let reason {
            lastReason = reason
        }
        lock.unlock()
    }

    func recordForegroundProbeRestart() {
        recordEvent("probe", reason: "foreground_probe_failed")
    }

    func recordRecovered(timestamp: String) {
        lock.lock()
        lastRecoveredAt = timestamp
        lock.unlock()
    }

    func snapshot() -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        return [
            "totalRecoveries": totalRecoveries,
            "watchdogRetries": watchdogRetries,
            "stalledCount": stalledCount,
            "manualReconnects": manualReconnects,
            "foregroundProbeRestarts": foregroundProbeRestarts,
            "lastReason": lastReason,
            "lastRecoveredAt": lastRecoveredAt as Any? ?? NSNull()
        ]
    }
}

private final class WatchdogTaskHolder: @unchecked Sendable {
    private let lock = NSLock()
    private var task: Task<Void, Never>?

    func replace(_ next: Task<Void, Never>?) {
        lock.lock()
        let old = task
        task = next
        lock.unlock()
        old?.cancel()
    }

    deinit {
        replace(nil)
    }
}

/// MainActor recovery watchdog coordinating loopback health, bounded retries (4.5s x 2),
/// and 8s manual reconnect fallback so the chat overlay never spins forever.
@MainActor
final class ChatRecoveryCoordinator {
    private(set) var state: ChatRecoveryState
    let diagnostics = ChatRecoveryDiagnostics()
    private let taskHolder = WatchdogTaskHolder()
    private let nowProvider: @Sendable () -> TimeInterval
    private var rebuildTicket: UInt64 = 0
    private var rebuildInFlight = false

    var onForceRebuildAndReload: (@MainActor (_ reason: String) async -> Void)?
    var onOverlayUpdate: (@MainActor (_ status: String, _ stalled: Bool, _ error: String?) -> Void)?

    init(
        config: ChatRecoveryWatchdogConfig = .default,
        nowProvider: @escaping @Sendable () -> TimeInterval = { ProcessInfo.processInfo.systemUptime }
    ) {
        self.state = ChatRecoveryState(config: config)
        self.nowProvider = nowProvider
    }

    var isRecovering: Bool { state.isRecovering }
    var isStalled: Bool { state.isStalled }

    func diagnosticsSnapshot() -> [String: Any] {
        var snap = diagnostics.snapshot()
        snap["isRecovering"] = state.isRecovering
        snap["isStalled"] = state.isStalled
        snap["autoRetriesUsed"] = state.autoRetriesUsed
        return snap
    }

    func beginRecovery(reason: String) {
        let now = nowProvider()
        let wasRecovering = state.isRecovering
        _ = state.beginRecovery(reason: reason, now: now)
        if !wasRecovering {
            diagnostics.recordEvent("start", reason: reason)
        }
        onOverlayUpdate?("正在恢复本地通讯…", false, nil)
        scheduleWatchdog()
    }

    func handleNavigationFailed(reason: String) {
        if !state.isRecovering && !state.isStalled {
            guard reason == "provisional_nav_failed" else { return }
            beginRecovery(reason: reason)
        }
        let directive = state.handleNavigationFailed(reason: reason, now: nowProvider())
        applyDirective(directive)
    }

    func triggerManualReconnect() {
        taskHolder.replace(nil)
        rebuildTicket &+= 1
        rebuildInFlight = false
        diagnostics.recordEvent("manual", reason: "manual_reconnect")
        let directive = state.beginManualReconnect(now: nowProvider())
        onOverlayUpdate?("正在重新建立本地通讯…", false, nil)
        scheduleWatchdog()
        if case .forceRebuildAndReload(_, let reason) = directive {
            Task { @MainActor [weak self] in
                await self?.onForceRebuildAndReload?(reason)
            }
        }
    }

    func markReady() {
        let hadRecovery = state.isRecovering || state.isStalled
        taskHolder.replace(nil)
        rebuildTicket &+= 1
        rebuildInFlight = false
        state.markReady()
        if hadRecovery {
            diagnostics.recordRecovered(timestamp: CoreDiagnostics.isoTimestamp())
        }
        onOverlayUpdate?("", false, nil)
    }

    func reset() {
        taskHolder.replace(nil)
        rebuildTicket &+= 1
        rebuildInFlight = false
        state.reset()
        onOverlayUpdate?("", false, nil)
    }

    nonisolated static func ensureLoopbackAlive(server: ChatModuleServer?) async -> Bool {
        guard let server else { return false }
        if await probeLoopbackHealth(port: server.activePort, token: server.token) { return true }
        return await server.forceRestart()
    }

    func verifyLoopbackOnForeground(
        server: ChatModuleServer?, webView: WKWebView?, isForegroundVisible: Bool, onDispatched: @MainActor () -> Void
    ) async {
        guard let server, let view = webView, isForegroundVisible else { return }
        if await Self.probeLoopbackHealth(port: server.activePort, token: server.token) { return }
        diagnostics.recordForegroundProbeRestart()
        await forceRebuildAndReload(server: server, webView: view, reason: "foreground_probe_failed", onDispatched: onDispatched)
    }

    func forceRebuildAndReload(
        server: ChatModuleServer?, webView: WKWebView?, reason: String, onDispatched: @MainActor () -> Void
    ) async {
        guard let server, webView != nil, !rebuildInFlight else { return }
        weak var targetView = webView
        rebuildInFlight = true
        rebuildTicket &+= 1
        let ticket = rebuildTicket
        defer { if rebuildTicket == ticket { rebuildInFlight = false } }
        beginRecovery(reason: reason)
        if !(await Self.probeLoopbackHealth(port: server.activePort, token: server.token)) {
            guard rebuildTicket == ticket, targetView != nil else { return }
            _ = await server.forceRestart()
        }
        guard rebuildTicket == ticket, let view = targetView else { return }
        onDispatched()
        view.load(URLRequest(url: server.pageURL, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    nonisolated static func probeLoopbackHealth(port: UInt16, token: String, timeout: TimeInterval = 0.6) async -> Bool {
        guard port > 0, !token.isEmpty, let url = URL(string: "http://127.0.0.1:\(port)/\(token)/api/health") else { return false }
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = max(0.2, timeout)
        config.timeoutIntervalForResource = max(0.3, timeout + 0.2)
        let session = URLSession(configuration: config)
        defer { session.finishTasksAndInvalidate() }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: max(0.2, timeout))
        req.httpMethod = "HEAD"
        guard let (_, resp) = try? await session.data(for: req), let http = resp as? HTTPURLResponse else { return false }
        return http.statusCode == 200
    }

    private func scheduleWatchdog() {
        let config = state.config
        let tickNs = UInt64(max(0.05, min(0.5, config.firstRetryDelaySeconds / 4.0)) * 1_000_000_000)
        let task = Task { @MainActor [weak self] in
            while let self, !Task.isCancelled, self.state.isRecovering {
                try? await Task.sleep(nanoseconds: tickNs)
                guard !Task.isCancelled, self.state.isRecovering else { break }
                let directive = self.state.handleWatchdogTick(now: self.nowProvider())
                if directive != .none {
                    self.applyDirective(directive)
                }
            }
        }
        taskHolder.replace(task)
    }

    private func applyDirective(_ directive: ChatRecoveryDirective) {
        switch directive {
        case .none:
            return
        case .forceRebuildAndReload(_, let reason):
            diagnostics.recordEvent("retry", reason: reason)
            onOverlayUpdate?("正在重建本地连接…", false, nil)
            Task { @MainActor [weak self] in
                await self?.onForceRebuildAndReload?(reason)
            }
        case .showManualReconnect(let reason):
            taskHolder.replace(nil)
            diagnostics.recordEvent("stalled", reason: reason)
            onOverlayUpdate?("本地通讯恢复超时，请点击立即重连。", true, nil)
        }
    }
}
