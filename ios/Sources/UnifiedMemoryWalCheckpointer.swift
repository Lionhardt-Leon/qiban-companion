import Foundation
import SQLite3
#if canImport(UIKit)
import UIKit
#endif

enum WalCheckpointMode: String, Equatable, Sendable {
    case passive = "PASSIVE"
    case truncate = "TRUNCATE"
}

struct WalCheckpointResult: Equatable, Sendable {
    let mode: WalCheckpointMode
    let executedOnMainThread: Bool
    let busy: Bool
    let logFrames: Int
    let checkpointedFrames: Int
    let succeeded: Bool
    let at: String

    func toDictionary() -> [String: Any] {
        [
            "mode": mode.rawValue,
            "executedOnMainThread": executedOnMainThread,
            "busy": busy,
            "logFrames": logFrames,
            "checkpointedFrames": checkpointedFrames,
            "succeeded": succeeded,
            "at": at
        ]
    }

    static func skipped(mode: WalCheckpointMode) -> WalCheckpointResult {
        WalCheckpointResult(
            mode: mode,
            executedOnMainThread: false,
            busy: false,
            logFrames: -1,
            checkpointedFrames: -1,
            succeeded: false,
            at: CoreDiagnostics.isoTimestamp()
        )
    }
}

private final class SendableSqliteHandle: @unchecked Sendable {
    let pointer: OpaquePointer

    init(_ pointer: OpaquePointer) {
        self.pointer = pointer
    }
}

private final class SendableResultBox: @unchecked Sendable {
    var value: WalCheckpointResult?
}

/// Serial background-queue SQLite WAL checkpointer for UnifiedMemoryIndex.
/// Runs PASSIVE checkpoints once WAL exceeds the byte threshold after write batches, and
/// runs TRUNCATE checkpoints on backgrounding, memory release, memory warnings, and DB close.
/// Never executes SQLite checkpoints on the main thread and degrades safely on SQLITE_BUSY.
final class UnifiedMemoryWalCheckpointer: @unchecked Sendable {
    static let defaultPassiveThresholdBytes = 512 * 1024
    static let defaultBusyTimeoutMs: Int32 = 3000

    private let queue: DispatchQueue
    private let queueKey = DispatchSpecificKey<UInt8>()
    private let stateLock = NSLock()
    private let notificationCenter: NotificationCenter
    private let executeCheckpoint: @Sendable (WalCheckpointMode) -> WalCheckpointResult?
    let passiveThresholdBytes: Int

    private var passivePending = false
    private var truncatePending = false
    private var closed = false
    private var lastResult: WalCheckpointResult?
    private var observers: [NSObjectProtocol] = []

    init(
        notificationCenter: NotificationCenter = .default,
        passiveThresholdBytes: Int = UnifiedMemoryWalCheckpointer.defaultPassiveThresholdBytes,
        executeCheckpoint: @escaping @Sendable (WalCheckpointMode) -> WalCheckpointResult?
    ) {
        self.notificationCenter = notificationCenter
        self.passiveThresholdBytes = max(4096, passiveThresholdBytes)
        self.executeCheckpoint = executeCheckpoint
        let serial = DispatchQueue(label: "qiban.memory.wal.checkpoint", qos: .utility)
        serial.setSpecific(key: queueKey, value: 1)
        self.queue = serial
        registerObservers()
    }

    deinit {
        invalidateObservers()
    }

    func invalidateObservers() {
        stateLock.lock()
        let activeObservers = observers
        observers.removeAll()
        stateLock.unlock()
        for token in activeObservers {
            notificationCenter.removeObserver(token)
        }
    }

    func schedulePassiveIfNeeded(walBytes: Int) {
        guard walBytes >= passiveThresholdBytes else { return }
        stateLock.lock()
        guard !closed, !passivePending, !truncatePending else {
            stateLock.unlock()
            return
        }
        passivePending = true
        stateLock.unlock()

        queue.async { [weak self] in
            guard let self else { return }
            self.runScheduled(mode: .passive)
        }
    }

    func scheduleTruncate(completion: (@Sendable (WalCheckpointResult?) -> Void)? = nil) {
        stateLock.lock()
        if closed {
            stateLock.unlock()
            completion?(nil)
            return
        }
        if completion == nil && truncatePending {
            stateLock.unlock()
            return
        }
        truncatePending = true
        stateLock.unlock()

        queue.async { [weak self] in
            guard let self else {
                completion?(nil)
                return
            }
            let result = self.runScheduled(mode: .truncate)
            completion?(result)
        }
    }

    func runAsync(mode: WalCheckpointMode) async -> WalCheckpointResult {
        await withCheckedContinuation { continuation in
            queue.async { [weak self] in
                let result = self?.runScheduled(mode: mode) ?? WalCheckpointResult.skipped(mode: mode)
                continuation.resume(returning: result)
            }
        }
    }

    func runSync(mode: WalCheckpointMode) -> WalCheckpointResult {
        if DispatchQueue.getSpecific(key: queueKey) != nil {
            return runScheduled(mode: mode) ?? WalCheckpointResult.skipped(mode: mode)
        }
        let box = SendableResultBox()
        let semaphore = DispatchSemaphore(value: 0)
        queue.async { [weak self] in
            box.value = self?.runScheduled(mode: mode)
            semaphore.signal()
        }
        _ = semaphore.wait(timeout: .now() + 5.0)
        return box.value ?? WalCheckpointResult.skipped(mode: mode)
    }

    func closeHandleOnBackgroundQueue(_ handle: OpaquePointer) {
        stateLock.lock()
        closed = true
        let activeObservers = observers
        observers.removeAll()
        stateLock.unlock()
        for token in activeObservers {
            notificationCenter.removeObserver(token)
        }

        let box = SendableSqliteHandle(handle)
        let closeWork: @Sendable () -> Void = {
            _ = Self.runPragmaCheckpoint(db: box.pointer, mode: .truncate)
            sqlite3_close_v2(box.pointer)
        }
        if DispatchQueue.getSpecific(key: queueKey) != nil {
            closeWork()
            return
        }
        let semaphore = DispatchSemaphore(value: 0)
        queue.async {
            closeWork()
            semaphore.signal()
        }
        _ = semaphore.wait(timeout: .now() + 5.0)
    }

    func lastCheckpointResult() -> WalCheckpointResult? {
        stateLock.lock()
        let result = lastResult
        stateLock.unlock()
        return result
    }

    func lastSummary() -> [String: Any]? {
        lastCheckpointResult()?.toDictionary()
    }

    static func runPragmaCheckpoint(db: OpaquePointer, mode: WalCheckpointMode) -> WalCheckpointResult {
        let onMain = Thread.isMainThread
        // Checkpoints must fail fast on SQLITE_BUSY rather than stalling behind normal 3s busy_timeout.
        sqlite3_busy_timeout(db, 0)
        defer { sqlite3_busy_timeout(db, Self.defaultBusyTimeoutMs) }
        let sql = mode == .truncate ? "PRAGMA wal_checkpoint(TRUNCATE);" : "PRAGMA wal_checkpoint(PASSIVE);"
        var stmt: OpaquePointer?
        let prepRc = sqlite3_prepare_v2(db, sql, -1, &stmt, nil)
        if prepRc == SQLITE_BUSY || prepRc == SQLITE_LOCKED {
            return WalCheckpointResult(
                mode: mode,
                executedOnMainThread: onMain,
                busy: true,
                logFrames: -1,
                checkpointedFrames: -1,
                succeeded: false,
                at: CoreDiagnostics.isoTimestamp()
            )
        }
        guard prepRc == SQLITE_OK, let stmt else {
            return WalCheckpointResult(
                mode: mode,
                executedOnMainThread: onMain,
                busy: false,
                logFrames: -1,
                checkpointedFrames: -1,
                succeeded: false,
                at: CoreDiagnostics.isoTimestamp()
            )
        }
        defer { sqlite3_finalize(stmt) }

        let stepRc = sqlite3_step(stmt)
        if stepRc == SQLITE_ROW {
            let busyFlag = sqlite3_column_int(stmt, 0) != 0
            let logFrames = Int(sqlite3_column_int(stmt, 1))
            let checkpointed = Int(sqlite3_column_int(stmt, 2))
            return WalCheckpointResult(
                mode: mode,
                executedOnMainThread: onMain,
                busy: busyFlag,
                logFrames: logFrames,
                checkpointedFrames: checkpointed,
                succeeded: !busyFlag,
                at: CoreDiagnostics.isoTimestamp()
            )
        }
        if stepRc == SQLITE_BUSY || stepRc == SQLITE_LOCKED {
            return WalCheckpointResult(
                mode: mode,
                executedOnMainThread: onMain,
                busy: true,
                logFrames: -1,
                checkpointedFrames: -1,
                succeeded: false,
                at: CoreDiagnostics.isoTimestamp()
            )
        }
        return WalCheckpointResult(
            mode: mode,
            executedOnMainThread: onMain,
            busy: false,
            logFrames: -1,
            checkpointedFrames: -1,
            succeeded: stepRc == SQLITE_DONE,
            at: CoreDiagnostics.isoTimestamp()
        )
    }

    @discardableResult
    private func runScheduled(mode: WalCheckpointMode) -> WalCheckpointResult? {
        stateLock.lock()
        let isClosed = closed
        if mode == .passive {
            passivePending = false
        } else {
            truncatePending = false
            passivePending = false
        }
        stateLock.unlock()
        guard !isClosed else { return nil }

        let result = executeCheckpoint(mode)
        if let result {
            stateLock.lock()
            lastResult = result
            stateLock.unlock()
        }
        return result
    }

    private func registerObservers() {
        var names: [Notification.Name] = [
            AppleHardwareBudget.releaseMemoryNotification
        ]
        #if canImport(UIKit)
        names.append(UIApplication.didEnterBackgroundNotification)
        names.append(UIApplication.didReceiveMemoryWarningNotification)
        #endif

        var registered: [NSObjectProtocol] = []
        for name in names {
            let token = notificationCenter.addObserver(forName: name, object: nil, queue: nil) { [weak self] _ in
                self?.scheduleTruncate()
            }
            registered.append(token)
        }
        stateLock.lock()
        observers = registered
        stateLock.unlock()
    }
}

extension UnifiedMemoryIndex {
    func makeWalCheckpointer(
        notificationCenter: NotificationCenter,
        passiveThresholdBytes: Int
    ) -> UnifiedMemoryWalCheckpointer {
        UnifiedMemoryWalCheckpointer(
            notificationCenter: notificationCenter,
            passiveThresholdBytes: passiveThresholdBytes
        ) { [weak self] mode in
            self?.withExistingLockedDB { handle in
                UnifiedMemoryWalCheckpointer.runPragmaCheckpoint(db: handle, mode: mode)
            }
        }
    }

    func close() {
        if let closing = detachDatabaseHandle() {
            walCheckpointer?.closeHandleOnBackgroundQueue(closing)
        } else {
            walCheckpointer?.invalidateObservers()
        }
    }

    @discardableResult
    func checkpoint(truncate: Bool = false) -> WalCheckpointResult {
        let mode: WalCheckpointMode = truncate ? .truncate : .passive
        return walCheckpointer?.runSync(mode: mode) ?? WalCheckpointResult.skipped(mode: mode)
    }

    func lastCheckpointSummary() -> [String: Any]? {
        walCheckpointer?.lastSummary()
    }
}
