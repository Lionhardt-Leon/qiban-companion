import Foundation
import SQLite3

/// Message CRUD operations (`upsert`, `page`, `delete`) for `ChatMessageStore`.
/// Strictly isolated per `conv_id` so incremental writes never rewrite unrelated conversations.
extension ChatMessageStore {
    func upsertMessages(
        convId rawConvId: String,
        messagesJSON: Data,
        updateConversationTimestamp: Bool = true
    ) throws -> ChatMessageUpsertResult {
        let convId = rawConvId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !convId.isEmpty, convId.count <= 120 else {
            throw ChatMessageStoreError.invalidPayload("convId is empty or exceeds 120 chars")
        }
        let parsed = try JSONSerialization.jsonObject(with: messagesJSON)
        let rawList: [[String: Any]]
        if let arr = parsed as? [[String: Any]] {
            rawList = arr
        } else if let single = parsed as? [String: Any] {
            rawList = [single]
        } else {
            throw ChatMessageStoreError.invalidPayload("messages must be a JSON object or array of objects")
        }
        guard !rawList.isEmpty, rawList.count <= 64 else {
            throw ChatMessageStoreError.invalidPayload("messages count must be between 1 and 64")
        }

        let nowMs = Int64(Date().timeIntervalSince1970 * 1000.0)
        struct PreparedMessage {
            let id: String
            let role: String
            let createdAt: Int64
            let payloadJSON: String
        }
        var prepared: [PreparedMessage] = []
        prepared.reserveCapacity(rawList.count)
        for item in rawList {
            let msgId = (item["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !msgId.isEmpty, msgId.count <= 120 else {
                throw ChatMessageStoreError.invalidPayload("message id is empty or exceeds 120 chars")
            }
            let role = (item["role"] as? String).flatMap { $0.isEmpty ? nil : String($0.prefix(32)) } ?? "user"
            let createdAt = ChatMessageStoreCodec.extractInt64(item["createdAt"]) ?? nowMs
            let payloadJSON = try ChatMessageStoreCodec.encodeJSONObject(item)
            prepared.append(PreparedMessage(id: msgId, role: role, createdAt: createdAt, payloadJSON: payloadJSON))
        }

        lock.lock()
        defer { lock.unlock() }
        let db = try openIfNeededLocked()
        guard execLocked(db, "BEGIN IMMEDIATE;") else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        do {
            try ensureConversationStubLocked(db, convId: convId, nowMs: nowMs)
            var lastSeqStmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, "SELECT last_seq FROM chat_conversations WHERE conv_id = ?1;", -1, &lastSeqStmt, nil) == SQLITE_OK else {
                throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
            }
            Self.bindText(lastSeqStmt, 1, convId)
            var nextSeq: Int64 = (sqlite3_step(lastSeqStmt) == SQLITE_ROW) ? sqlite3_column_int64(lastSeqStmt, 0) : 0
            sqlite3_finalize(lastSeqStmt)

            var findStmt: OpaquePointer?
            var updStmt: OpaquePointer?
            var insStmt: OpaquePointer?
            defer {
                sqlite3_finalize(findStmt)
                sqlite3_finalize(updStmt)
                sqlite3_finalize(insStmt)
            }
            let findSQL = "SELECT seq FROM chat_messages WHERE conv_id = ?1 AND msg_id = ?2;"
            let updSQL = "UPDATE chat_messages SET role = ?1, created_at = ?2, payload_json = ?3 WHERE conv_id = ?4 AND msg_id = ?5;"
            let insSQL = "INSERT INTO chat_messages(conv_id, msg_id, seq, role, created_at, payload_json) VALUES(?1, ?2, ?3, ?4, ?5, ?6);"
            guard sqlite3_prepare_v2(db, findSQL, -1, &findStmt, nil) == SQLITE_OK,
                  sqlite3_prepare_v2(db, updSQL, -1, &updStmt, nil) == SQLITE_OK,
                  sqlite3_prepare_v2(db, insSQL, -1, &insStmt, nil) == SQLITE_OK else {
                throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
            }

            var inserted = 0
            var updated = 0
            var seqs: [String: Int64] = [:]
            for item in prepared {
                _ = sqlite3_reset(findStmt)
                _ = sqlite3_clear_bindings(findStmt)
                Self.bindText(findStmt, 1, convId)
                Self.bindText(findStmt, 2, item.id)
                if sqlite3_step(findStmt) == SQLITE_ROW {
                    let existingSeq = sqlite3_column_int64(findStmt, 0)
                    _ = sqlite3_reset(updStmt)
                    _ = sqlite3_clear_bindings(updStmt)
                    Self.bindText(updStmt, 1, item.role)
                    sqlite3_bind_int64(updStmt, 2, item.createdAt)
                    Self.bindText(updStmt, 3, item.payloadJSON)
                    Self.bindText(updStmt, 4, convId)
                    Self.bindText(updStmt, 5, item.id)
                    guard sqlite3_step(updStmt) == SQLITE_DONE else {
                        throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                    }
                    updated += 1
                    seqs[item.id] = existingSeq
                } else {
                    nextSeq += 1
                    _ = sqlite3_reset(insStmt)
                    _ = sqlite3_clear_bindings(insStmt)
                    Self.bindText(insStmt, 1, convId)
                    Self.bindText(insStmt, 2, item.id)
                    sqlite3_bind_int64(insStmt, 3, nextSeq)
                    Self.bindText(insStmt, 4, item.role)
                    sqlite3_bind_int64(insStmt, 5, item.createdAt)
                    Self.bindText(insStmt, 6, item.payloadJSON)
                    guard sqlite3_step(insStmt) == SQLITE_DONE else {
                        throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                    }
                    inserted += 1
                    seqs[item.id] = nextSeq
                }
            }

            let stats = try recalcConversationStatsLocked(
                db,
                convId: convId,
                newLastSeq: nextSeq,
                updateTimestamp: updateConversationTimestamp
            )
            try metaSetLocked(db, key: "store_updated_at", valueJSON: "\(nowMs)", updatedAt: nowMs)
            try metaSetLocked(db, key: Self.metaKeySqliteAuthoritative, valueJSON: "1", updatedAt: nowMs)
            try commitAndMaintainLocked(db)
            return ChatMessageUpsertResult(
                convId: convId,
                upserted: inserted + updated,
                inserted: inserted,
                updated: updated,
                messageCount: stats.count,
                lastSeq: stats.lastSeq,
                seqs: seqs
            )
        } catch {
            _ = execLocked(db, "ROLLBACK;")
            throw error
        }
    }

    func fetchMessagesPageDictLocked(
        _ db: OpaquePointer,
        convId: String,
        beforeSeq: Int64?,
        limit: Int
    ) throws -> [String: Any] {
        let clampedLimit = max(1, min(200, limit))
        var countStmt: OpaquePointer?
        var totalCount = 0
        if sqlite3_prepare_v2(db, "SELECT message_count FROM chat_conversations WHERE conv_id = ?1;", -1, &countStmt, nil) == SQLITE_OK {
            defer { sqlite3_finalize(countStmt) }
            Self.bindText(countStmt, 1, convId)
            if sqlite3_step(countStmt) == SQLITE_ROW {
                totalCount = Int(sqlite3_column_int64(countStmt, 0))
            }
        }

        let hasCursor = (beforeSeq ?? 0) > 0
        let sql = hasCursor
            ? "SELECT seq, payload_json FROM chat_messages WHERE conv_id = ?1 AND seq < ?2 ORDER BY seq DESC LIMIT ?3;"
            : "SELECT seq, payload_json FROM chat_messages WHERE conv_id = ?1 ORDER BY seq DESC LIMIT ?2;"
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, convId)
        if hasCursor, let cursor = beforeSeq {
            sqlite3_bind_int64(stmt, 2, cursor)
            sqlite3_bind_int(stmt, 3, Int32(clampedLimit + 1))
        } else {
            sqlite3_bind_int(stmt, 2, Int32(clampedLimit + 1))
        }

        var rows: [(seq: Int64, payload: Any)] = []
        rows.reserveCapacity(clampedLimit + 1)
        while sqlite3_step(stmt) == SQLITE_ROW {
            let seq = sqlite3_column_int64(stmt, 0)
            let rawJSON = Self.colText(stmt, 1)
            let obj = (try? JSONSerialization.jsonObject(with: Data(rawJSON.utf8))) ?? [String: Any]()
            rows.append((seq, obj))
        }
        let hasMore = rows.count > clampedLimit
        if hasMore { rows.removeLast() }
        rows.reverse()

        let oldestSeq = rows.first?.seq
        let newestSeq = rows.last?.seq
        return [
            "ok": true,
            "convId": convId,
            "messages": rows.map { $0.payload },
            "oldestSeq": oldestSeq as Any? ?? NSNull(),
            "newestSeq": newestSeq as Any? ?? NSNull(),
            "nextBeforeSeq": oldestSeq as Any? ?? NSNull(),
            "hasMore": hasMore,
            "totalCount": totalCount
        ]
    }

    func fetchMessagesPageJSONData(
        convId rawConvId: String,
        beforeSeq: Int64? = nil,
        limit: Int = 50
    ) throws -> Data {
        let convId = rawConvId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !convId.isEmpty, convId.count <= 120 else {
            throw ChatMessageStoreError.invalidPayload("convId is empty or exceeds 120 chars")
        }
        lock.lock()
        defer { lock.unlock() }
        if !hasExistingDatabaseLocked() {
            let empty: [String: Any] = [
                "ok": true, "convId": convId, "messages": [] as [Any],
                "oldestSeq": NSNull(), "newestSeq": NSNull(),
                "nextBeforeSeq": NSNull(), "hasMore": false, "totalCount": 0
            ]
            return try JSONSerialization.data(withJSONObject: empty, options: [.sortedKeys])
        }
        let db = try openIfNeededLocked()
        let dict = try fetchMessagesPageDictLocked(db, convId: convId, beforeSeq: beforeSeq, limit: limit)
        return try JSONSerialization.data(withJSONObject: dict, options: [.sortedKeys])
    }

    func deleteMessages(
        convId rawConvId: String,
        msgIds: [String] = [],
        clearConversation: Bool = false,
        deleteConversation: Bool = false
    ) throws -> ChatMessageDeleteResult {
        let convId = rawConvId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !convId.isEmpty, convId.count <= 120 else {
            throw ChatMessageStoreError.invalidPayload("convId is empty or exceeds 120 chars")
        }
        let cleanIDs = Array(msgIds.prefix(200)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty })
        guard deleteConversation || clearConversation || !cleanIDs.isEmpty else {
            throw ChatMessageStoreError.invalidPayload("msgIds, clearConversation, or deleteConversation is required")
        }

        let nowMs = Int64(Date().timeIntervalSince1970 * 1000.0)
        lock.lock()
        defer { lock.unlock() }
        let db = try openIfNeededLocked()
        guard execLocked(db, "BEGIN IMMEDIATE;") else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        do {
            var deleted = 0
            var convDeleted = false
            var remainingCount = 0
            if deleteConversation {
                var cntStmt: OpaquePointer?
                if sqlite3_prepare_v2(db, "SELECT COUNT(*) FROM chat_messages WHERE conv_id = ?1;", -1, &cntStmt, nil) == SQLITE_OK {
                    defer { sqlite3_finalize(cntStmt) }
                    Self.bindText(cntStmt, 1, convId)
                    if sqlite3_step(cntStmt) == SQLITE_ROW {
                        deleted = Int(sqlite3_column_int64(cntStmt, 0))
                    }
                }
                var delConv: OpaquePointer?
                guard sqlite3_prepare_v2(db, "DELETE FROM chat_conversations WHERE conv_id = ?1;", -1, &delConv, nil) == SQLITE_OK else {
                    throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                }
                defer { sqlite3_finalize(delConv) }
                Self.bindText(delConv, 1, convId)
                guard sqlite3_step(delConv) == SQLITE_DONE else {
                    throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                }
                convDeleted = sqlite3_changes(db) > 0
                if let activeRaw = metaGetLocked(db, key: "active_conversation_id"),
                   ChatMessageStoreCodec.decodeJSONScalarString(activeRaw) == convId {
                    var nextStmt: OpaquePointer?
                    var fallbackId = ""
                    if sqlite3_prepare_v2(db, "SELECT conv_id FROM chat_conversations WHERE in_list = 1 ORDER BY sort_order ASC LIMIT 1;", -1, &nextStmt, nil) == SQLITE_OK {
                        defer { sqlite3_finalize(nextStmt) }
                        if sqlite3_step(nextStmt) == SQLITE_ROW { fallbackId = Self.colText(nextStmt, 0) }
                    }
                    try metaSetLocked(db, key: "active_conversation_id", valueJSON: ChatMessageStoreCodec.encodeJSONScalarString(fallbackId), updatedAt: nowMs)
                }
            } else if clearConversation {
                var clrStmt: OpaquePointer?
                guard sqlite3_prepare_v2(db, "DELETE FROM chat_messages WHERE conv_id = ?1;", -1, &clrStmt, nil) == SQLITE_OK else {
                    throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                }
                defer { sqlite3_finalize(clrStmt) }
                Self.bindText(clrStmt, 1, convId)
                guard sqlite3_step(clrStmt) == SQLITE_DONE else {
                    throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                }
                deleted = Int(sqlite3_changes(db))
                let stats = try recalcConversationStatsLocked(db, convId: convId, newLastSeq: nil, updateTimestamp: false)
                remainingCount = stats.count
            } else {
                var delStmt: OpaquePointer?
                guard sqlite3_prepare_v2(db, "DELETE FROM chat_messages WHERE conv_id = ?1 AND msg_id = ?2;", -1, &delStmt, nil) == SQLITE_OK else {
                    throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                }
                defer { sqlite3_finalize(delStmt) }
                for mid in cleanIDs {
                    _ = sqlite3_reset(delStmt)
                    _ = sqlite3_clear_bindings(delStmt)
                    Self.bindText(delStmt, 1, convId)
                    Self.bindText(delStmt, 2, mid)
                    guard sqlite3_step(delStmt) == SQLITE_DONE else {
                        throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                    }
                    deleted += Int(sqlite3_changes(db))
                }
                let stats = try recalcConversationStatsLocked(db, convId: convId, newLastSeq: nil, updateTimestamp: false)
                remainingCount = stats.count
            }

            try metaSetLocked(db, key: "store_updated_at", valueJSON: "\(nowMs)", updatedAt: nowMs)
            try metaSetLocked(db, key: Self.metaKeySqliteAuthoritative, valueJSON: "1", updatedAt: nowMs)
            try commitAndMaintainLocked(db)
            return ChatMessageDeleteResult(
                convId: convId,
                deleted: deleted,
                cleared: clearConversation || deleteConversation,
                conversationDeleted: convDeleted,
                messageCount: remainingCount
            )
        } catch {
            _ = execLocked(db, "ROLLBACK;")
            throw error
        }
    }
}
