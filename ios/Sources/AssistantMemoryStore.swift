import Foundation
import SQLite3

struct AssistantCoreMemoryItem: Equatable, Sendable {
    let id, scope, category, content: String
    let createdAtMs, updatedAtMs: Int64

    func toDictionary() -> [String: Any] {
        [
            "id": id, "scope": scope, "category": category,
            "content": content, "createdAtMs": createdAtMs, "updatedAtMs": updatedAtMs
        ]
    }
}

struct AssistantCoreMemorySaveResult: Sendable {
    let ok, overLimit, duplicate: Bool
    let item: AssistantCoreMemoryItem?
    let currentChars, totalChars, maxChars: Int
    let error: String?

    static func failure(_ message: String, overLimit: Bool = false, currentChars: Int = 0) -> Self {
        Self(
            ok: false, overLimit: overLimit, duplicate: false, item: nil,
            currentChars: currentChars, totalChars: currentChars,
            maxChars: AssistantMemoryStore.maxCoreMemoryChars, error: message
        )
    }

    func toDictionary() -> [String: Any] {
        var dict: [String: Any] = ["ok": ok, "maxChars": maxChars]
        if ok {
            dict["duplicate"] = duplicate
            dict["totalChars"] = totalChars
            if let item {
                dict["item"] = item.toDictionary()
            }
        } else {
            if overLimit {
                dict["overLimit"] = true
                dict["currentChars"] = currentChars
            }
            dict["error"] = error ?? "save failed"
        }
        return dict
    }
}

struct AssistantRecallHit: Equatable, Sendable {
    let sessionId, sessionTitle, messageId, role, snippet: String
    let createdAtMs: Int64
    let score: Double

    func toDictionary() -> [String: Any] {
        [
            "sessionId": sessionId, "sessionTitle": sessionTitle, "messageId": messageId,
            "role": role, "createdAtMs": createdAtMs, "snippet": snippet, "score": score
        ]
    }
}

struct AssistantRecallResponse: Sendable {
    let engine: String
    let elapsedMs: Double
    let indexedMessages: Int
    let hits: [AssistantRecallHit]

    func toDictionary() -> [String: Any] {
        [
            "ok": true, "engine": engine, "elapsedMs": elapsedMs,
            "indexedMessages": indexedMessages, "hits": hits.map { $0.toDictionary() }
        ]
    }
}

/// Isolated assistant whitebox core memory (Layer 1, strictly `scope = 'assistant'`) and
/// cross-session SQLite FTS5 history recall store (Layer 2) in a dedicated WAL database.
final class AssistantMemoryStore: @unchecked Sendable {
    static let shared = AssistantMemoryStore()
    static let maxCoreMemoryChars = 500
    static let scope = "assistant"
    static let routePrefix = "api/assistant-memory/"
    static let validCategories: Set<String> = ["profile", "preference", "work", "style", "other"]
    static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    private static let schemaDDL = """
        PRAGMA journal_mode=WAL;
        PRAGMA synchronous=NORMAL;
        CREATE TABLE IF NOT EXISTS assistant_core_memory (
            id TEXT PRIMARY KEY, scope TEXT NOT NULL DEFAULT 'assistant' CHECK(scope='assistant'),
            category TEXT NOT NULL, content TEXT NOT NULL, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS assistant_history_convs (
            conv_id TEXT PRIMARY KEY, title TEXT NOT NULL, msg_count INTEGER NOT NULL,
            last_seq INTEGER NOT NULL, payload_bytes INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS assistant_history_docs (
            doc_id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id TEXT NOT NULL, msg_id TEXT NOT NULL,
            seq INTEGER NOT NULL, role TEXT NOT NULL, session_title TEXT NOT NULL,
            created_at_ms INTEGER NOT NULL, text_content TEXT NOT NULL, UNIQUE(conv_id, msg_id)
        );
        CREATE INDEX IF NOT EXISTS idx_assistant_history_time ON assistant_history_docs(created_at_ms);
        CREATE VIRTUAL TABLE IF NOT EXISTS assistant_history_fts USING fts5(tokens);
        """

    private let lock = NSLock()
    let ioQueue = DispatchQueue(label: "qiban.assistant.memory.sqlite.io", qos: .userInitiated)
    let databaseURL: URL
    let chatStoreURL: URL
    let nowMs: @Sendable () -> Int64
    private var db: OpaquePointer?
    private var closed = false

    init(
        databaseURL: URL? = nil,
        chatStoreURL: URL? = nil,
        nowMs: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000.0) }
    ) {
        self.databaseURL = databaseURL ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(AppIdentity.storageNamespace, isDirectory: true)
            .appendingPathComponent("AssistantCore", isDirectory: true)
            .appendingPathComponent("assistant-memory.sqlite3")
        self.chatStoreURL = chatStoreURL ?? ChatModuleLibrary().directory
            .appendingPathComponent("chat-store.sqlite3")
        self.nowMs = nowMs
    }

    deinit {
        close()
    }

    func close() {
        let handle: OpaquePointer? = withLock {
            closed = true
            let current = db
            db = nil
            return current
        }
        if let handle {
            sqlite3_close_v2(handle)
        }
    }

    private func withLock<T>(_ body: () -> T) -> T {
        lock.lock()
        defer { lock.unlock() }
        return body()
    }

    func withLockedDB<T>(_ body: (OpaquePointer) -> T) -> T? {
        withLock {
            guard !closed else { return nil }
            if db == nil { openIfNeededLocked() }
            guard let db else { return nil }
            return body(db)
        }
    }

    private func openIfNeededLocked() {
        guard !closed, db == nil else { return }
        try? FileManager.default.createDirectory(at: databaseURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        var handle: OpaquePointer?
        let flags = SQLITE_OPEN_CREATE | SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX
        guard sqlite3_open_v2(databaseURL.path, &handle, flags, nil) == SQLITE_OK, let handle else {
            if let handle { sqlite3_close(handle) }
            return
        }
        sqlite3_busy_timeout(handle, 3000)
        guard sqlite3_exec(handle, Self.schemaDDL, nil, nil, nil) == SQLITE_OK else {
            sqlite3_close(handle)
            return
        }
        db = handle
    }

    static func bindText(_ stmt: OpaquePointer?, _ index: Int32, _ value: String) {
        _ = value.withCString { sqlite3_bind_text(stmt, index, $0, -1, transient) }
    }

    static func colText(_ stmt: OpaquePointer?, _ index: Int32) -> String {
        sqlite3_column_text(stmt, index).map { String(cString: $0) } ?? ""
    }

    static func normalizeKey(_ raw: String) -> String {
        String(raw.lowercased().unicodeScalars.filter { !CharacterSet.whitespacesAndNewlines.contains($0) })
    }

    static func charCount(_ raw: String) -> Int {
        raw.unicodeScalars.count
    }

    static func normalizeCategory(_ raw: String?) -> String {
        let trimmed = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return validCategories.contains(trimmed) ? trimmed : "other"
    }

    // MARK: - Layer 1 Whitebox Core Memory (`scope = 'assistant'`)

    func listProfile() -> [AssistantCoreMemoryItem] {
        withLockedDB { listProfileLocked($0) } ?? []
    }

    private func listProfileLocked(_ db: OpaquePointer) -> [AssistantCoreMemoryItem] {
        let sql = "SELECT id, scope, category, content, created_at_ms, updated_at_ms FROM assistant_core_memory WHERE scope = 'assistant' ORDER BY created_at_ms ASC, id ASC;"
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return [] }
        defer { sqlite3_finalize(stmt) }
        var out: [AssistantCoreMemoryItem] = []
        while sqlite3_step(stmt) == SQLITE_ROW {
            out.append(AssistantCoreMemoryItem(
                id: Self.colText(stmt, 0), scope: Self.colText(stmt, 1), category: Self.colText(stmt, 2),
                content: Self.colText(stmt, 3), createdAtMs: sqlite3_column_int64(stmt, 4), updatedAtMs: sqlite3_column_int64(stmt, 5)
            ))
        }
        return out
    }

    private static func makeGeneratedId() -> String {
        "am_" + String(UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased().prefix(12))
    }

    func saveProfile(id rawId: String? = nil, category rawCategory: String? = nil, content rawContent: String) -> AssistantCoreMemorySaveResult {
        let content = rawContent.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !content.isEmpty else {
            return .failure("content is empty")
        }
        let targetId = (rawId ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return withLockedDB { db in
            let items = listProfileLocked(db)
            let currentChars = items.reduce(0) { $0 + Self.charCount($1.content) }
            let existingIdx = targetId.isEmpty ? nil : items.firstIndex(where: { $0.id == targetId })
            let existing = existingIdx.map { items[$0] }
            let dedupKey = Self.normalizeKey(content)
            for (idx, it) in items.enumerated() where idx != existingIdx {
                if Self.normalizeKey(it.content) == dedupKey {
                    return AssistantCoreMemorySaveResult(
                        ok: true, overLimit: false, duplicate: true, item: it,
                        currentChars: currentChars, totalChars: currentChars,
                        maxChars: Self.maxCoreMemoryChars, error: nil
                    )
                }
            }
            let prevChars = existing.map { Self.charCount($0.content) } ?? 0
            let nextChars = currentChars - prevChars + Self.charCount(content)
            if nextChars > Self.maxCoreMemoryChars {
                return .failure(
                    "助理长期记忆已达 \(Self.maxCoreMemoryChars) 字上限，请先删除或精简旧条目。",
                    overLimit: true, currentChars: currentChars
                )
            }
            let now = nowMs()
            let finalId = existing?.id ?? (targetId.isEmpty ? Self.makeGeneratedId() : String(targetId.prefix(80)))
            let category = (rawCategory == nil && existing != nil) ? existing!.category : Self.normalizeCategory(rawCategory)
            let created = existing?.createdAtMs ?? now
            let sql = "INSERT OR REPLACE INTO assistant_core_memory(id, scope, category, content, created_at_ms, updated_at_ms) VALUES(?1, 'assistant', ?2, ?3, ?4, ?5);"
            var stmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
                return .failure("sqlite prepare failed", currentChars: currentChars)
            }
            defer { sqlite3_finalize(stmt) }
            Self.bindText(stmt, 1, finalId)
            Self.bindText(stmt, 2, category)
            Self.bindText(stmt, 3, content)
            sqlite3_bind_int64(stmt, 4, created)
            sqlite3_bind_int64(stmt, 5, now)
            guard sqlite3_step(stmt) == SQLITE_DONE else {
                return .failure("sqlite write failed", currentChars: currentChars)
            }
            let saved = AssistantCoreMemoryItem(
                id: finalId, scope: Self.scope, category: category,
                content: content, createdAtMs: created, updatedAtMs: now
            )
            return AssistantCoreMemorySaveResult(
                ok: true, overLimit: false, duplicate: false, item: saved,
                currentChars: nextChars, totalChars: nextChars,
                maxChars: Self.maxCoreMemoryChars, error: nil
            )
        } ?? .failure("store closed")
    }

    func deleteProfile(id rawId: String) -> (deleted: Bool, totalChars: Int) {
        let id = rawId.trimmingCharacters(in: .whitespacesAndNewlines)
        return withLockedDB { db in
            var deleted = false
            if !id.isEmpty {
                var stmt: OpaquePointer?
                if sqlite3_prepare_v2(db, "DELETE FROM assistant_core_memory WHERE id = ?1 AND scope = 'assistant';", -1, &stmt, nil) == SQLITE_OK {
                    defer { sqlite3_finalize(stmt) }
                    Self.bindText(stmt, 1, id)
                    if sqlite3_step(stmt) == SQLITE_DONE { deleted = sqlite3_changes(db) > 0 }
                }
            }
            return (deleted, listProfileLocked(db).reduce(0) { $0 + Self.charCount($1.content) })
        } ?? (false, 0)
    }

    @discardableResult
    func clearProfile() -> Int {
        withLockedDB { db in
            _ = sqlite3_exec(db, "DELETE FROM assistant_core_memory;", nil, nil, nil)
            return Int(sqlite3_changes(db))
        } ?? 0
    }

    func performOffMain<T: Sendable>(_ work: @escaping @Sendable (AssistantMemoryStore) -> T) async -> T {
        await withCheckedContinuation { continuation in
            ioQueue.async { [self] in
                continuation.resume(returning: work(self))
            }
        }
    }

    func makeAsyncPostHandler() -> @Sendable (String, Data) async -> (String, Data)? {
        return { [self] relative, reqBody in
            await self.handleLoopbackPost(relative: relative, reqBody: reqBody)
        }
    }

    static func composePostHandlers(
        existing: @escaping @Sendable (String, Data) async -> (String, Data)?,
        memoryStore: AssistantMemoryStore = .shared
    ) -> @Sendable (String, Data) async -> (String, Data)? {
        let memoryHandler = memoryStore.makeAsyncPostHandler()
        return { relative, reqBody in
            if relative.hasPrefix(routePrefix) {
                return await memoryHandler(relative, reqBody)
            }
            return await existing(relative, reqBody)
        }
    }
}
