import Foundation
import Network
import UIKit

/// Independent temporary LAN HTTP file-transfer server built on `Network.NWListener`.
/// Never touches `ChatModuleServer` or any Vault/chat-store endpoints; streams upload bodies
/// in 64 KiB O(1) memory chunks directly to disk with PIN auth, lockout, and 15-minute idle auto-stop.
final class LanTransferServer: @unchecked Sendable {
    typealias KbImportHandler = @Sendable (_ fileURL: URL, _ filename: String, _ folderName: String?) throws -> [String: Any]

    let queue = DispatchQueue(label: "qiban.lan.transfer.server")
    let workQueue = DispatchQueue(label: "qiban.lan.transfer.work", qos: .userInitiated)
    let inboxStore: LanTransferInboxStore
    let kbStagingRoot: URL
    let clock: @Sendable () -> TimeInterval
    let kbImporter: KbImportHandler

    private let ipProvider: @Sendable () -> [String]
    private let allowLoopbackFallback: Bool
    private var listener: NWListener?
    private var idleTimer: DispatchSourceTimer?
    var gate: LanTransferPinGate?
    private var activePort: UInt16 = 0
    private var activeIPs: [String] = []
    private var isStarting = false
    private var generation: UInt64 = 0
    private var clients: [UUID: LanTransferHttpSession] = [:]
    private var backgroundObserver: NSObjectProtocol?

    init(
        inboxStore: LanTransferInboxStore = LanTransferInboxStore(),
        kbStagingRoot: URL = AssistantKbImportGuard.defaultStagingRoot,
        ipProvider: @escaping @Sendable () -> [String] = { LanTransferNetworkGuard.detectLanIPv4Addresses() },
        clock: @escaping @Sendable () -> TimeInterval = { Date().timeIntervalSince1970 },
        allowLoopbackFallback: Bool = false,
        kbImporter: @escaping KbImportHandler
    ) {
        self.inboxStore = inboxStore
        self.kbStagingRoot = kbStagingRoot
        self.ipProvider = ipProvider
        self.clock = clock
        self.allowLoopbackFallback = allowLoopbackFallback
        self.kbImporter = kbImporter
        self.backgroundObserver = NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification,
            object: nil,
            queue: nil
        ) { [weak self] _ in
            self?.stopSync()
        }
    }

    deinit {
        if let obs = backgroundObserver {
            NotificationCenter.default.removeObserver(obs)
            backgroundObserver = nil
        }
        idleTimer?.cancel()
        idleTimer = nil
        listener?.stateUpdateHandler = nil
        listener?.newConnectionHandler = nil
        listener?.cancel()
        listener = nil
        for session in clients.values {
            session.cancelAndCleanup()
        }
        clients.removeAll()
    }

    func start(preferredPorts: [UInt16] = LanTransferPolicy.preferredPorts) async throws -> LanTransferStatusSnapshot {
        let detectedIPs = ipProvider()
        if detectedIPs.isEmpty && !allowLoopbackFallback {
            return LanTransferStatusSnapshot(
                running: false, port: 0, urls: [], pin: "", expiresAtMs: 0,
                remainingSeconds: 0, lockedRemainingSeconds: 0,
                lanUnavailable: true,
                lanWarning: "未检测到局域网 Wi-Fi 地址，请连接与电脑相同的 Wi-Fi 后重试。"
            )
        }
        let targetIPs = detectedIPs.isEmpty ? ["127.0.0.1"] : detectedIPs
        let candidates: [NWEndpoint.Port] = preferredPorts.compactMap(NWEndpoint.Port.init(rawValue:)) + [.any]
        return try await withCheckedThrowingContinuation { cont in
            queue.async {
                if self.listener != nil {
                    self.activeIPs = targetIPs
                    self.gate?.touch(now: self.clock())
                    cont.resume(returning: self.statusLocked())
                    return
                }
                if self.isStarting {
                    cont.resume(throwing: LanTransferError(
                        httpStatus: "409 Conflict",
                        code: .importFailed,
                        message: "局域网快传服务正在启动中，请稍候重试。"
                    ))
                    return
                }
                self.isStarting = true
                self.tryBindLocked(candidates: candidates, index: 0, targetIPs: targetIPs, continuation: cont)
            }
        }
    }

    func stop() async -> LanTransferStatusSnapshot {
        await onQueue {
            self.stopLocked()
            return self.statusLocked()
        }
    }

    func stopSync() {
        queue.async { [weak self] in
            self?.stopLocked()
        }
    }

    func status() async -> LanTransferStatusSnapshot {
        await onQueue {
            if let gate = self.gate, gate.isExpired(now: self.clock()) {
                self.stopLocked()
            }
            return self.statusLocked()
        }
    }

    func rotatePin() async -> LanTransferStatusSnapshot {
        await onQueue {
            if self.listener != nil {
                self.gate?.rotatePin(newPin: LanTransferPolicy.generatePin(), now: self.clock())
            }
            return self.statusLocked()
        }
    }

    private func onQueue<T: Sendable>(_ body: @escaping @Sendable () -> T) async -> T {
        await withCheckedContinuation { cont in
            queue.async {
                cont.resume(returning: body())
            }
        }
    }

    private func tryBindLocked(
        candidates: [NWEndpoint.Port],
        index: Int,
        targetIPs: [String],
        continuation: CheckedContinuation<LanTransferStatusSnapshot, Error>
    ) {
        guard index < candidates.count else {
            isStarting = false
            continuation.resume(throwing: LanTransferError(
                httpStatus: "500 Internal Server Error",
                code: .importFailed,
                message: "无法启动局域网临时端口监听。"
            ))
            return
        }
        let port = candidates[index]
        let params = NWParameters(tls: nil, tcp: NWProtocolTCP.Options())
        params.allowLocalEndpointReuse = true
        let candidate: NWListener
        do {
            candidate = try NWListener(using: params, on: port)
        } catch {
            tryBindLocked(candidates: candidates, index: index + 1, targetIPs: targetIPs, continuation: continuation)
            return
        }
        var settled = false
        let timeout = DispatchWorkItem { [weak self] in
            guard !settled else { return }
            settled = true
            candidate.stateUpdateHandler = nil
            candidate.cancel()
            self?.tryBindLocked(candidates: candidates, index: index + 1, targetIPs: targetIPs, continuation: continuation)
        }
        candidate.newConnectionHandler = { [weak self, weak candidate] conn in
            guard let self, let candidate, self.listener === candidate else {
                conn.cancel()
                return
            }
            self.acceptLocked(conn)
        }
        candidate.stateUpdateHandler = { [weak self] state in
            guard let self, !settled else { return }
            switch state {
            case .ready:
                settled = true
                timeout.cancel()
                self.activateListenerLocked(candidate, fallbackPort: port.rawValue, targetIPs: targetIPs)
                continuation.resume(returning: self.statusLocked())
            case .failed:
                settled = true
                timeout.cancel()
                candidate.stateUpdateHandler = nil
                candidate.cancel()
                self.tryBindLocked(candidates: candidates, index: index + 1, targetIPs: targetIPs, continuation: continuation)
            case .cancelled:
                settled = true
                timeout.cancel()
                self.isStarting = false
                continuation.resume(throwing: CancellationError())
            default:
                break
            }
        }
        candidate.start(queue: queue)
        queue.asyncAfter(deadline: .now() + 3.0, execute: timeout)
    }

    private func activateListenerLocked(_ candidate: NWListener, fallbackPort: UInt16, targetIPs: [String]) {
        stopLocked()
        isStarting = false
        generation &+= 1
        listener = candidate
        activePort = candidate.port?.rawValue ?? fallbackPort
        activeIPs = targetIPs
        gate = LanTransferPinGate(pin: LanTransferPolicy.generatePin(), now: clock())
        candidate.stateUpdateHandler = { [weak self] nextState in
            if case .failed = nextState {
                self?.stopLocked()
            }
        }
        startIdleTimerLocked()
    }

    private func startIdleTimerLocked() {
        idleTimer?.cancel()
        let timer = DispatchSource.makeTimerSource(queue: queue)
        timer.schedule(deadline: .now() + 5.0, repeating: 5.0)
        timer.setEventHandler { [weak self] in
            guard let self, let gate = self.gate, gate.isExpired(now: self.clock()) else { return }
            self.stopLocked()
        }
        idleTimer = timer
        timer.resume()
    }

    func stopLocked() {
        isStarting = false
        generation &+= 1
        idleTimer?.cancel()
        idleTimer = nil
        listener?.stateUpdateHandler = nil
        listener?.newConnectionHandler = nil
        listener?.cancel()
        listener = nil
        activePort = 0
        activeIPs = []
        gate = nil
        for session in clients.values {
            session.cancelAndCleanup()
        }
        clients.removeAll()
    }

    private func statusLocked() -> LanTransferStatusSnapshot {
        let now = clock()
        let isRunning = listener != nil && gate != nil
        let urls = isRunning ? activeIPs.map { "http://\($0):\(activePort)" } : []
        return LanTransferStatusSnapshot(
            running: isRunning,
            port: isRunning ? activePort : 0,
            urls: urls,
            pin: isRunning ? (gate?.pin ?? "") : "",
            expiresAtMs: isRunning ? Int64((gate?.expiresAt ?? now) * 1000.0) : 0,
            remainingSeconds: isRunning ? (gate?.remainingIdleSeconds(now: now) ?? 0) : 0,
            lockedRemainingSeconds: isRunning ? (gate?.lockedRemainingSeconds(now: now) ?? 0) : 0,
            lanUnavailable: false,
            lanWarning: ""
        )
    }

    private func acceptLocked(_ connection: NWConnection) {
        guard clients.count < 8 else {
            connection.cancel()
            return
        }
        let session = LanTransferHttpSession(connection: connection)
        clients[session.id] = session
        connection.start(queue: queue)
        resetTimeoutLocked(session, seconds: 30.0)
        receiveHeadersLocked(session)
    }

    func resetTimeoutLocked(_ session: LanTransferHttpSession, seconds: TimeInterval) {
        session.timeoutItem?.cancel()
        let item = DispatchWorkItem { [weak self, weak session] in
            guard let self, let session else { return }
            self.closeSessionLocked(session)
        }
        session.timeoutItem = item
        queue.asyncAfter(deadline: .now() + seconds, execute: item)
    }

    func isAllowedRequest(origin: String?, host: String?) -> Bool {
        Self.isAllowedRequest(origin: origin, host: host, activePort: activePort, activeIPs: activeIPs)
    }

    static func isAllowedRequest(
        origin: String?,
        host: String?,
        activePort: UInt16,
        activeIPs: [String]
    ) -> Bool {
        guard let hostClean = host?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
              !hostClean.isEmpty else {
            return origin == nil
        }
        let allowedHosts = Set((activeIPs + ["127.0.0.1", "localhost"]).map { "\($0):\(activePort)".lowercased() })
        guard allowedHosts.contains(hostClean) else {
            return false
        }
        if let origin {
            return LanTransferHttpSession.isSameOrigin(origin: origin, host: hostClean)
        }
        return true
    }

    var currentGeneration: UInt64 { generation }

    func closeSessionLocked(_ session: LanTransferHttpSession) {
        session.cancelAndCleanup()
        clients.removeValue(forKey: session.id)
    }
}
