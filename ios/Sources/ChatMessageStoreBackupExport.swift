import Foundation
import SQLite3

struct ChatStoreBackupMeta: Equatable, Sendable {
    let hasExistingStore: Bool
    let sqliteAuthoritative: Bool
    let migrated: Bool
    let schemaVersion: Int
    let storeVersion: Int
    let activeConversationId: String
    let storeUpdatedAt: Int64
    let extraRootJSON: String
    let characterOrder: [String]
    let conversationCount: Int
    let messageCount: Int
    let characterCount: Int

    var hasAuthoritativeOrPopulatedData: Bool {
        hasExistingStore
            && (sqliteAuthoritative || migrated || conversationCount > 0 || messageCount > 0 || characterCount > 0)
    }

    func toMetaJSONData() throws -> Data {
        let obj: [String: Any] = [
            "schema_version": schemaVersion,
            "store_version": storeVersion,
            "active_conversation_id": activeConversationId,
            "store_updated_at": storeUpdatedAt,
            "extra_root_json": extraRootJSON,
            "character_order": characterOrder
        ]
        return try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }
}

struct ChatStoreBackupConversationRow: Equatable, Sendable {
    let convId: String
    let inList: Bool
    let hasMessagesBucket: Bool
    let sortOrder: Int
    let metaJSON: String

    func toJSONLineData() throws -> Data {
        let obj: [String: Any] = [
            "conv_id": convId,
            "in_list": inList,
            "has_messages_bucket": hasMessagesBucket,
            "sort_order": sortOrder,
            "meta_json": metaJSON
        ]
        var data = try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
        data.append(0x0A)
        return data
    }
}

struct ChatStoreBackupMessageRow: Equatable, Sendable {
    let convId: String
    let msgId: String
    let seq: Int64
    let role: String
    let createdAt: Int64
    let payloadJSON: String

    func toJSONLineData() throws -> Data {
        let obj: [String: Any] = [
            "conv_id": convId,
            "msg_id": msgId,
            "seq": seq,
            "role": role,
            "created_at": createdAt,
            "payload_json": payloadJSON
        ]
        var data = try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
        data.append(0x0A)
        return data
    }
}

struct ChatStoreBackupImportCounts: Equatable, Sendable {
    let characters: Int
    let conversations: Int
    let conversationBuckets: Int
    let messages: Int
}

/// Chunked cursor export and safe atomic file swap/reset operations for `ChatMessageStore`.
extension ChatMessageStore {
    func readBackupMetaAndCharactersAsync() async throws -> (meta: ChatStoreBackupMeta, characterLines: [Data]) {
        try await performOffMainThrowing(operation: "backup.readMeta") { store in
            try store.readBackupMetaAndCharacters()
        }
    }

    func readBackupConversationsAsync() async throws -> [ChatStoreBackupConversationRow] {
        try await performOffMainThrowing(operation: "backup.readConversations") { store in
            try store.readBackupConversations()
        }
    }

    func readBackupMessageBatchAsync(
        afterConvId: String?,
        afterSeq: Int64,
        limit: Int = QibanBackupPolicy.exportMessageBatchSize
    ) async throws -> [ChatStoreBackupMessageRow] {
        try await performOffMainThrowing(operation: "backup.readMessageBatch") { store in
            try store.readBackupMessageBatch(afterConvId: afterConvId, afterSeq: afterSeq, limit: limit)
        }
    }

    @discardableResult
    func swapDatabaseFileForRestoreAsync(from stagedDatabaseURL: URL) async throws -> URL? {
        try await performOffMainThrowing(operation: "backup.swapDB") { store in
            try store.withClosedHandleForRestoreLocked { liveURL in
                let fm = FileManager.default
                try fm.createDirectory(at: liveURL.deletingLastPathComponent(), withIntermediateDirectories: true)
                let priorURL = liveURL.deletingLastPathComponent()
                    .appendingPathComponent(".chat-store-prior-\(UUID().uuidString).sqlite3")
                let hadLive = fm.fileExists(atPath: liveURL.path)
                if hadLive {
                    for suffix in ["", "-wal", "-shm"] {
                        let src = URL(fileURLWithPath: liveURL.path + suffix)
                        let dst = URL(fileURLWithPath: priorURL.path + suffix)
                        if fm.fileExists(atPath: src.path) {
                            try fm.moveItem(at: src, to: dst)
                        }
                    }
                } else {
                    QibanBackupSafetyHelpers.removeDatabaseBundle(baseURL: liveURL)
                }
                do {
                    try fm.moveItem(at: stagedDatabaseURL, to: liveURL)
                } catch {
                    if hadLive {
                        QibanBackupSafetyHelpers.restoreDatabaseBundle(priorURL: priorURL, liveURL: liveURL)
                    }
                    throw error
                }
                return hadLive ? priorURL : nil
            }
        }
    }

    @discardableResult
    func resetDatabaseForRestoreAsync() async throws -> URL? {
        try await performOffMainThrowing(operation: "backup.resetDB") { store in
            try store.withClosedHandleForRestoreLocked { liveURL in
                let fm = FileManager.default
                guard fm.fileExists(atPath: liveURL.path) else {
                    QibanBackupSafetyHelpers.removeDatabaseBundle(baseURL: liveURL)
                    return nil
                }
                let priorURL = liveURL.deletingLastPathComponent()
                    .appendingPathComponent(".chat-store-prior-\(UUID().uuidString).sqlite3")
                for suffix in ["", "-wal", "-shm"] {
                    let src = URL(fileURLWithPath: liveURL.path + suffix)
                    let dst = URL(fileURLWithPath: priorURL.path + suffix)
                    if fm.fileExists(atPath: src.path) {
                        try fm.moveItem(at: src, to: dst)
                    }
                }
                return priorURL
            }
        }
    }

    func readBackupMetaAndCharacters() throws -> (meta: ChatStoreBackupMeta, characterLines: [Data]) {
        lock.lock()
        defer { lock.unlock() }
        if !hasExistingDatabaseLocked() {
            let emptyMeta = ChatStoreBackupMeta(
                hasExistingStore: false,
                sqliteAuthoritative: false,
                migrated: false,
                schemaVersion: Self.schemaVersion,
                storeVersion: 1,
                activeConversationId: "",
                storeUpdatedAt: 0,
                extraRootJSON: "{}",
                characterOrder: [],
                conversationCount: 0,
                messageCount: 0,
                characterCount: 0
            )
            return (emptyMeta, [])
        }
        let db = try openIfNeededLocked()
        let schemaVer = metaGetLocked(db, key: "schema_version").flatMap { Int($0) } ?? Self.schemaVersion
        let storeVer = metaGetLocked(db, key: "store_version").flatMap { Int($0) } ?? 1
        let activeId = metaGetLocked(db, key: "active_conversation_id")
            .flatMap(ChatMessageStoreCodec.decodeJSONScalarString) ?? ""
        let updatedAt = metaGetLocked(db, key: "store_updated_at").flatMap { Int64($0) } ?? 0
        let extraRoot = metaGetLocked(db, key: "extra_root_json") ?? "{}"
        let migratedSha = metaGetLocked(db, key: "migrated_from_json_sha256")
            .flatMap(ChatMessageStoreCodec.decodeJSONScalarString)
        let authoritative = Self.isAuthoritativeFlag(metaGetLocked(db, key: Self.metaKeySqliteAuthoritative))
        let convCount = queryIntLocked(db, "SELECT COUNT(*) FROM chat_conversations WHERE in_list = 1;")
        let msgCount = queryIntLocked(db, "SELECT COUNT(*) FROM chat_messages;")

        var byKey: [String: String] = [:]
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(db, "SELECT meta_key, value_json FROM chat_meta WHERE meta_key LIKE 'char:%';", -1, &stmt, nil) == SQLITE_OK {
            defer { sqlite3_finalize(stmt) }
            while sqlite3_step(stmt) == SQLITE_ROW {
                let key = Self.colText(stmt, 0)
                let raw = Self.colText(stmt, 1)
                byKey[String(key.dropFirst(5))] = raw
            }
        }
        var orderedKeys: [String] = []
        var lines: [Data] = []
        var seen = Set<String>()
        func appendCharacter(key: String, raw: String) throws {
            let singleLine: Data
            if raw.contains("\n") || raw.contains("\r"),
               let obj = ChatMessageStoreCodec.decodeJSONObject(raw) {
                singleLine = try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
            } else {
                singleLine = Data(raw.utf8)
            }
            var row = singleLine
            row.append(0x0A)
            orderedKeys.append(key)
            lines.append(row)
        }
        if let rawOrder = metaGetLocked(db, key: "character_order_json"),
           let order = ChatMessageStoreCodec.decodeJSONArray(rawOrder) as? [String] {
            for cid in order {
                if let raw = byKey[cid], seen.insert(cid).inserted {
                    try appendCharacter(key: cid, raw: raw)
                }
            }
        }
        for key in byKey.keys.sorted() where !seen.contains(key) {
            if let raw = byKey[key] {
                try appendCharacter(key: key, raw: raw)
            }
        }

        let meta = ChatStoreBackupMeta(
            hasExistingStore: true,
            sqliteAuthoritative: authoritative,
            migrated: migratedSha != nil && !(migratedSha?.isEmpty ?? true),
            schemaVersion: schemaVer,
            storeVersion: storeVer,
            activeConversationId: activeId,
            storeUpdatedAt: updatedAt,
            extraRootJSON: extraRoot,
            characterOrder: orderedKeys,
            conversationCount: convCount,
            messageCount: msgCount,
            characterCount: orderedKeys.count
        )
        return (meta, lines)
    }

    func readBackupConversations() throws -> [ChatStoreBackupConversationRow] {
        lock.lock()
        defer { lock.unlock() }
        guard hasExistingDatabaseLocked() else { return [] }
        let db = try openIfNeededLocked()
        var stmt: OpaquePointer?
        let sql = "SELECT conv_id, in_list, has_messages_bucket, sort_order, meta_json FROM chat_conversations ORDER BY sort_order ASC, rowid ASC;"
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(stmt) }
        var rows: [ChatStoreBackupConversationRow] = []
        while sqlite3_step(stmt) == SQLITE_ROW {
            rows.append(ChatStoreBackupConversationRow(
                convId: Self.colText(stmt, 0),
                inList: sqlite3_column_int64(stmt, 1) != 0,
                hasMessagesBucket: sqlite3_column_int64(stmt, 2) != 0,
                sortOrder: Int(sqlite3_column_int64(stmt, 3)),
                metaJSON: Self.colText(stmt, 4)
            ))
        }
        return rows
    }

    func readBackupMessageBatch(
        afterConvId: String?,
        afterSeq: Int64,
        limit: Int = QibanBackupPolicy.exportMessageBatchSize
    ) throws -> [ChatStoreBackupMessageRow] {
        let clampedLimit = max(1, min(1_000, limit))
        lock.lock()
        defer { lock.unlock() }
        guard hasExistingDatabaseLocked() else { return [] }
        let db = try openIfNeededLocked()
        var stmt: OpaquePointer?
        let sql: String
        if afterConvId != nil {
            sql = """
                SELECT conv_id, msg_id, seq, role, created_at, payload_json
                FROM chat_messages
                WHERE (conv_id > ?1) OR (conv_id = ?1 AND seq > ?2)
                ORDER BY conv_id ASC, seq ASC
                LIMIT ?3;
                """
        } else {
            sql = """
                SELECT conv_id, msg_id, seq, role, created_at, payload_json
                FROM chat_messages
                ORDER BY conv_id ASC, seq ASC
                LIMIT ?1;
                """
        }
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(stmt) }
        if let afterConvId {
            Self.bindText(stmt, 1, afterConvId)
            sqlite3_bind_int64(stmt, 2, afterSeq)
            sqlite3_bind_int(stmt, 3, Int32(clampedLimit))
        } else {
            sqlite3_bind_int(stmt, 1, Int32(clampedLimit))
        }

        var rows: [ChatStoreBackupMessageRow] = []
        rows.reserveCapacity(clampedLimit)
        while sqlite3_step(stmt) == SQLITE_ROW {
            rows.append(ChatStoreBackupMessageRow(
                convId: Self.colText(stmt, 0),
                msgId: Self.colText(stmt, 1),
                seq: sqlite3_column_int64(stmt, 2),
                role: Self.colText(stmt, 3),
                createdAt: sqlite3_column_int64(stmt, 4),
                payloadJSON: Self.colText(stmt, 5)
            ))
        }
        return rows
    }
}
