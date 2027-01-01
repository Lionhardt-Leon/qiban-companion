import Foundation
import SQLite3

/// Independent SQLite WAL message store (`ChatModule/chat-store.sqlite3`).
/// Separate from `UnifiedMemoryIndex/memory.sqlite3` so message writes never contend with FTS5 memory locks.
/// Lazy DB creation on first access; `close()` permanently sets `closed = true` to prevent resurrection.
final class ChatMessageStore: @unchecked Sendable {
    static let schemaVersion = 1
    static let metaKeySqliteAuthoritative = "sqlite_authoritative"
    static let shared = ChatMessageStore()
    static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    static func isAuthoritativeFlag(_ raw: String?) -> Bool {
        guard let raw else { return false }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed == "1" || trimmed.lowercased() == "true" {
            return true
        }
        if let decoded = ChatMessageStoreCodec.decodeJSONScalarString(trimmed) {
            return decoded == "1" || decoded.lowercased() == "true"
        }
        return false
    }

    let lock = NSLock()
    let ioQueue = DispatchQueue(label: "qiban.chat.store.sqlite.io", qos: .userInitiated)
    private let observerLock = NSLock()
    private var offMainObserver: (@Sendable (String, Bool) -> Void)?
    private var db: OpaquePointer?
    private var closed = false
    var walCheckpointer: UnifiedMemoryWalCheckpointer?
    let databaseURL: URL

    init(
        url: URL? = nil,
        notificationCenter: NotificationCenter = .default,
        walPassiveThresholdBytes: Int = UnifiedMemoryWalCheckpointer.defaultPassiveThresholdBytes
    ) {
        let resolved = url ?? ChatModuleLibrary().directory
            .appendingPathComponent("chat-store.sqlite3")
        self.databaseURL = resolved
        self.walCheckpointer = UnifiedMemoryWalCheckpointer(
            notificationCenter: notificationCenter,
            passiveThresholdBytes: walPassiveThresholdBytes
        ) { [weak self] mode in
            self?.withExistingLockedDB { handle in
                UnifiedMemoryWalCheckpointer.runPragmaCheckpoint(db: handle, mode: mode)
            }
        }
    }

    deinit {
        if let closing = detachDatabaseHandle() {
            let cp = walCheckpointer
            DispatchQueue.global(qos: .utility).async {
                cp?.closeHandleOnBackgroundQueue(closing)
            }
        } else {
            walCheckpointer?.invalidateObservers()
        }
    }

    func setOffMainObserverForTesting(_ observer: (@Sendable (String, Bool) -> Void)?) {
        observerLock.lock()
        offMainObserver = observer
        observerLock.unlock()
    }

    func recordOffMainExecution(_ operation: String) {
        observerLock.lock()
        let observer = offMainObserver
        observerLock.unlock()
        observer?(operation, Thread.isMainThread)
    }

    var isClosed: Bool {
        lock.lock()
        defer { lock.unlock() }
        return closed
    }

    var isDatabaseOpenForTesting: Bool {
        lock.lock()
        defer { lock.unlock() }
        return db != nil
    }

    func detachDatabaseHandle() -> OpaquePointer? {
        lock.lock()
        defer { lock.unlock() }
        closed = true
        let closing = db
        db = nil
        return closing
    }

    func close() {
        if let closing = detachDatabaseHandle() {
            walCheckpointer?.closeHandleOnBackgroundQueue(closing)
        } else {
            walCheckpointer?.invalidateObservers()
        }
    }

    /// Closes the live SQLite handle under `lock` without permanently setting `closed = true`,
    /// enabling atomic database file swap or clean reset during backup restore.
    func withClosedHandleForRestoreLocked<T>(_ body: (URL) throws -> T) throws -> T {
        lock.lock()
        defer { lock.unlock() }
        guard !closed else { throw ChatMessageStoreError.storeClosed }
        if let handle = db {
            db = nil
            let rc = sqlite3_close(handle)
            if rc != SQLITE_OK {
                sqlite3_close_v2(handle)
                throw ChatMessageStoreError.sqliteFailure("sqlite3_close failed rc=\(rc)")
            }
        }
        return try body(databaseURL)
    }

    @discardableResult
    func checkpoint(truncate: Bool = false) -> WalCheckpointResult {
        let mode: WalCheckpointMode = truncate ? .truncate : .passive
        return walCheckpointer?.runSync(mode: mode) ?? WalCheckpointResult.skipped(mode: mode)
    }

    func lastCheckpointSummary() -> [String: Any]? {
        walCheckpointer?.lastSummary()
    }

    func storageBytes() -> ChatMessageStoreBytes {
        let sizeOf: (URL) -> Int = { (try? $0.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0 }
        let walURL = URL(fileURLWithPath: databaseURL.path + "-wal")
        let shmURL = URL(fileURLWithPath: databaseURL.path + "-shm")
        return ChatMessageStoreBytes(
            dbBytes: sizeOf(databaseURL),
            walBytes: sizeOf(walURL),
            shmBytes: sizeOf(shmURL)
        )
    }

    func withExistingLockedDB<T>(_ body: (OpaquePointer) -> T) -> T? {
        lock.lock()
        defer { lock.unlock() }
        guard let db else { return nil }
        return body(db)
    }

    func hasExistingDatabaseLocked() -> Bool {
        if db != nil { return true }
        guard !closed else { return false }
        return FileManager.default.fileExists(atPath: databaseURL.path)
    }

    func openIfNeededLocked() throws -> OpaquePointer {
        guard !closed else { throw ChatMessageStoreError.storeClosed }
        if let db { return db }
        try FileManager.default.createDirectory(
            at: databaseURL.deletingLastPathComponent(),
            withIntermediateDirectories: true
        )
        var handle: OpaquePointer?
        let flags = SQLITE_OPEN_CREATE | SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX
        let openRc = sqlite3_open_v2(databaseURL.path, &handle, flags, nil)
        guard openRc == SQLITE_OK, let handle else {
            let msg = handle.flatMap { sqlite3_errmsg($0) }.map { String(cString: $0) } ?? "sqlite3_open_v2 rc=\(openRc)"
            if let handle { sqlite3_close(handle) }
            throw ChatMessageStoreError.sqliteFailure(msg)
        }
        db = handle
        sqlite3_busy_timeout(handle, UnifiedMemoryWalCheckpointer.defaultBusyTimeoutMs)
        guard execLocked(handle, Self.schemaDDL) else {
            let err = lastErrorLocked(handle)
            sqlite3_close(handle)
            db = nil
            throw ChatMessageStoreError.sqliteFailure("schema init failed: \(err)")
        }
        let nowMs = Int64(Date().timeIntervalSince1970 * 1000.0)
        if metaGetLocked(handle, key: "schema_version") == nil {
            try metaSetLocked(handle, key: "schema_version", valueJSON: "\(Self.schemaVersion)", updatedAt: nowMs)
        }
        return handle
    }

    @discardableResult
    func execLocked(_ db: OpaquePointer, _ sql: String) -> Bool {
        sqlite3_exec(db, sql, nil, nil, nil) == SQLITE_OK
    }

    func lastErrorLocked(_ db: OpaquePointer) -> String {
        sqlite3_errmsg(db).map { String(cString: $0) } ?? "unknown sqlite error"
    }

    func commitAndMaintainLocked(_ db: OpaquePointer) throws {
        guard execLocked(db, "COMMIT;") else {
            let err = lastErrorLocked(db)
            _ = execLocked(db, "ROLLBACK;")
            throw ChatMessageStoreError.sqliteFailure("COMMIT failed: \(err)")
        }
        walCheckpointer?.schedulePassiveIfNeeded(walBytes: storageBytes().walBytes)
    }

    static func bindText(_ stmt: OpaquePointer?, _ index: Int32, _ value: String) {
        _ = value.withCString { sqlite3_bind_text(stmt, index, $0, -1, transient) }
    }

    static func colText(_ stmt: OpaquePointer?, _ index: Int32) -> String {
        sqlite3_column_text(stmt, index).map { String(cString: $0) } ?? ""
    }

    func metaGetLocked(_ db: OpaquePointer, key: String) -> String? {
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, "SELECT value_json FROM chat_meta WHERE meta_key = ?1;", -1, &stmt, nil) == SQLITE_OK else {
            return nil
        }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, key)
        guard sqlite3_step(stmt) == SQLITE_ROW else { return nil }
        return Self.colText(stmt, 0)
    }

    func metaSetLocked(_ db: OpaquePointer, key: String, valueJSON: String, updatedAt: Int64) throws {
        var stmt: OpaquePointer?
        let sql = "INSERT OR REPLACE INTO chat_meta(meta_key, value_json, updated_at) VALUES(?1, ?2, ?3);"
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, key)
        Self.bindText(stmt, 2, valueJSON)
        sqlite3_bind_int64(stmt, 3, updatedAt)
        guard sqlite3_step(stmt) == SQLITE_DONE else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
    }

    func queryIntLocked(_ db: OpaquePointer, _ sql: String) -> Int {
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return 0 }
        defer { sqlite3_finalize(stmt) }
        return sqlite3_step(stmt) == SQLITE_ROW ? Int(sqlite3_column_int64(stmt, 0)) : 0
    }
}
