import Foundation
import SQLite3

/// Streaming single-transaction JSONL importer that builds and truncates a clean staged
/// `chat-store.sqlite3` before atomic swap into the live `ChatMessageStore`.
extension ChatMessageStore {
    static func buildStagedDatabaseFromBackupJSONL(
        stagedDatabaseURL: URL,
        metaData: Data,
        charactersFileURL: URL,
        conversationsFileURL: URL,
        messagesFileURL: URL
    ) throws -> ChatStoreBackupImportCounts {
        guard let metaObj = (try JSONSerialization.jsonObject(with: metaData)) as? [String: Any] else {
            throw ChatMessageStoreError.invalidJSON("chat-store/meta.json must be an object")
        }
        let storeVer = ChatMessageStoreCodec.extractInt(metaObj["store_version"]) ?? 1
        let activeConvId = metaObj["active_conversation_id"] as? String ?? ""
        let storeUpdatedAt = ChatMessageStoreCodec.extractInt64(metaObj["store_updated_at"]) ?? 0
        let extraRootJSON: String
        if let rawExtra = metaObj["extra_root_json"] as? String,
           ChatMessageStoreCodec.decodeJSONObject(rawExtra) != nil {
            extraRootJSON = rawExtra
        } else if let extraDict = metaObj["extra_root_json"] as? [String: Any] {
            extraRootJSON = try ChatMessageStoreCodec.encodeJSONObject(extraDict)
        } else {
            extraRootJSON = "{}"
        }
        let declaredOrder = (metaObj["character_order"] as? [Any])?.compactMap { $0 as? String } ?? []

        let stagingStore = ChatMessageStore(url: stagedDatabaseURL, notificationCenter: NotificationCenter())
        let nowMs = Int64(Date().timeIntervalSince1970 * 1000.0)
        var finalizedSynchronously = false
        defer {
            if !finalizedSynchronously {
                if let handle = stagingStore.detachDatabaseHandle() {
                    sqlite3_close_v2(handle)
                }
                stagingStore.walCheckpointer?.invalidateObservers()
            }
        }

        let counts: ChatStoreBackupImportCounts = try { () throws -> ChatStoreBackupImportCounts in
            stagingStore.lock.lock()
            defer { stagingStore.lock.unlock() }
            let db = try stagingStore.openIfNeededLocked()
            guard stagingStore.execLocked(db, "BEGIN IMMEDIATE;") else {
                throw ChatMessageStoreError.sqliteFailure(stagingStore.lastErrorLocked(db))
            }
            do {
                guard stagingStore.execLocked(db, "DELETE FROM chat_messages; DELETE FROM chat_conversations; DELETE FROM chat_meta;") else {
                    throw ChatMessageStoreError.sqliteFailure(stagingStore.lastErrorLocked(db))
                }
                try stagingStore.metaSetLocked(db, key: "schema_version", valueJSON: "\(Self.schemaVersion)", updatedAt: nowMs)
                try stagingStore.metaSetLocked(db, key: "store_version", valueJSON: "\(storeVer)", updatedAt: nowMs)
                try stagingStore.metaSetLocked(db, key: "active_conversation_id", valueJSON: ChatMessageStoreCodec.encodeJSONScalarString(activeConvId), updatedAt: nowMs)
                try stagingStore.metaSetLocked(db, key: "store_updated_at", valueJSON: "\(storeUpdatedAt)", updatedAt: nowMs)
                try stagingStore.metaSetLocked(db, key: "extra_root_json", valueJSON: extraRootJSON, updatedAt: nowMs)

                let charCount = try importCharactersJSONLLocked(
                    stagingStore,
                    db: db,
                    fileURL: charactersFileURL,
                    declaredOrder: declaredOrder,
                    nowMs: nowMs
                )
                let convStats = try importConversationsJSONLLocked(
                    stagingStore,
                    db: db,
                    fileURL: conversationsFileURL,
                    nowMs: nowMs
                )
                var knownConvIds = convStats.knownIds
                var bucketCount = convStats.bucketCount
                let msgCount = try importMessagesJSONLLocked(
                    stagingStore,
                    db: db,
                    fileURL: messagesFileURL,
                    knownConvIds: &knownConvIds,
                    bucketCount: &bucketCount,
                    nowMs: nowMs
                )

                try stagingStore.metaSetLocked(db, key: Self.metaKeySqliteAuthoritative, valueJSON: "1", updatedAt: nowMs)
                try stagingStore.metaSetLocked(db, key: "migrated_at", valueJSON: ChatMessageStoreCodec.encodeJSONScalarString(CoreDiagnostics.isoTimestamp()), updatedAt: nowMs)
                guard stagingStore.execLocked(db, "COMMIT;") else {
                    throw ChatMessageStoreError.sqliteFailure(stagingStore.lastErrorLocked(db))
                }
                return ChatStoreBackupImportCounts(
                    characters: charCount,
                    conversations: convStats.listedCount,
                    conversationBuckets: bucketCount,
                    messages: msgCount
                )
            } catch {
                _ = stagingStore.execLocked(db, "ROLLBACK;")
                throw error
            }
        }()

        // Flush WAL into the single staged .sqlite3 file and close synchronously BEFORE moving.
        let cpResult = stagingStore.checkpoint(truncate: true)
        guard cpResult.succeeded, !cpResult.busy else {
            throw ChatMessageStoreError.sqliteFailure(
                "staged checkpoint failed (succeeded=\(cpResult.succeeded), busy=\(cpResult.busy), log=\(cpResult.logFrames), checkpointed=\(cpResult.checkpointedFrames))"
            )
        }
        if let handle = stagingStore.detachDatabaseHandle() {
            let rc = sqlite3_close(handle)
            if rc != SQLITE_OK {
                sqlite3_close_v2(handle)
            }
        }
        stagingStore.walCheckpointer?.invalidateObservers()
        finalizedSynchronously = true
        try? FileManager.default.removeItem(at: URL(fileURLWithPath: stagedDatabaseURL.path + "-wal"))
        try? FileManager.default.removeItem(at: URL(fileURLWithPath: stagedDatabaseURL.path + "-shm"))
        return counts
    }

    private static func importCharactersJSONLLocked(
        _ store: ChatMessageStore,
        db: OpaquePointer,
        fileURL: URL,
        declaredOrder: [String],
        nowMs: Int64
    ) throws -> Int {
        var actualOrder: [String] = []
        var seenKeys = Set<String>()
        try QibanBackupLineReader.forEachLine(in: fileURL) { idx, lineData in
            guard let ch = (try JSONSerialization.jsonObject(with: lineData)) as? [String: Any] else {
                throw ChatMessageStoreError.invalidPayload("characters.jsonl line \(idx + 1) is not a JSON object")
            }
            let hinted = idx < declaredOrder.count ? declaredOrder[idx].trimmingCharacters(in: .whitespacesAndNewlines) : ""
            let fallback = (ch["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            var keyId = !hinted.isEmpty ? hinted : (fallback.isEmpty ? "__idx_\(idx)" : fallback)
            if !seenKeys.insert(keyId).inserted {
                keyId = "\(keyId)#dup\(idx)"
                seenKeys.insert(keyId)
            }
            try store.metaSetLocked(db, key: "char:\(keyId)", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(ch), updatedAt: nowMs)
            actualOrder.append(keyId)
        }
        try store.metaSetLocked(db, key: "character_order_json", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(actualOrder), updatedAt: nowMs)
        return actualOrder.count
    }

    private static func importConversationsJSONLLocked(
        _ store: ChatMessageStore,
        db: OpaquePointer,
        fileURL: URL,
        nowMs: Int64
    ) throws -> (knownIds: Set<String>, listedCount: Int, bucketCount: Int) {
        var knownIds = Set<String>()
        var listedCount = 0
        var bucketCount = 0
        try QibanBackupLineReader.forEachLine(in: fileURL) { idx, lineData in
            guard let row = (try JSONSerialization.jsonObject(with: lineData)) as? [String: Any] else {
                throw ChatMessageStoreError.invalidPayload("conversations.jsonl line \(idx + 1) is not a JSON object")
            }
            let convId = (row["conv_id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !convId.isEmpty, convId.count <= 120 else {
                throw ChatMessageStoreError.invalidPayload("conversations.jsonl line \(idx + 1) missing valid conv_id")
            }
            let inList = ChatMessageStoreCodec.extractBool(row["in_list"])
                ?? ((ChatMessageStoreCodec.extractInt(row["in_list"]) ?? 1) != 0)
            let hasBucket = ChatMessageStoreCodec.extractBool(row["has_messages_bucket"])
                ?? ((ChatMessageStoreCodec.extractInt(row["has_messages_bucket"]) ?? 1) != 0)
            let sortOrder = ChatMessageStoreCodec.extractInt(row["sort_order"]) ?? idx
            var metaDict: [String: Any]
            if let metaStr = row["meta_json"] as? String,
               let parsed = ChatMessageStoreCodec.decodeJSONObject(metaStr) {
                metaDict = parsed
            } else if let direct = row["meta_json"] as? [String: Any] {
                metaDict = direct
            } else {
                throw ChatMessageStoreError.invalidPayload("conversations.jsonl line \(idx + 1) has invalid meta_json")
            }
            if (metaDict["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                metaDict["id"] = convId
            }
            try store.upsertConversationMetaLocked(
                db,
                conv: metaDict,
                sortOrder: sortOrder,
                inList: inList,
                hasMessagesBucket: hasBucket,
                nowMs: nowMs
            )
            knownIds.insert(convId)
            bucketCount += 1
            if inList { listedCount += 1 }
        }
        return (knownIds, listedCount, bucketCount)
    }

    private static func importMessagesJSONLLocked(
        _ store: ChatMessageStore,
        db: OpaquePointer,
        fileURL: URL,
        knownConvIds: inout Set<String>,
        bucketCount: inout Int,
        nowMs: Int64
    ) throws -> Int {
        var insMsg: OpaquePointer?
        let insSQL = "INSERT INTO chat_messages(conv_id, msg_id, seq, role, created_at, payload_json) VALUES(?1, ?2, ?3, ?4, ?5, ?6);"
        guard sqlite3_prepare_v2(db, insSQL, -1, &insMsg, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(store.lastErrorLocked(db))
        }
        defer { sqlite3_finalize(insMsg) }

        struct ConvAgg {
            var count: Int = 0
            var maxCreated: Int64 = 0
            var maxSeq: Int64 = 0
        }
        var aggByConv: [String: ConvAgg] = [:]
        var totalMessages = 0

        try QibanBackupLineReader.forEachLine(in: fileURL) { idx, lineData in
            guard let row = (try JSONSerialization.jsonObject(with: lineData)) as? [String: Any] else {
                throw ChatMessageStoreError.invalidPayload("messages.jsonl line \(idx + 1) is not a JSON object")
            }
            let convId = (row["conv_id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let msgId = (row["msg_id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !convId.isEmpty, convId.count <= 120, !msgId.isEmpty, msgId.count <= 120 else {
                throw ChatMessageStoreError.invalidPayload("messages.jsonl line \(idx + 1) invalid conv_id or msg_id")
            }
            guard let seq = ChatMessageStoreCodec.extractInt64(row["seq"]), seq > 0 else {
                throw ChatMessageStoreError.invalidPayload("messages.jsonl line \(idx + 1) invalid seq")
            }
            let role = (row["role"] as? String).flatMap { $0.isEmpty ? nil : String($0.prefix(32)) } ?? "user"
            let createdAt = ChatMessageStoreCodec.extractInt64(row["created_at"]) ?? 0
            let payloadJSON: String
            if let raw = row["payload_json"] as? String,
               ChatMessageStoreCodec.decodeJSONObject(raw) != nil {
                payloadJSON = raw
            } else if let direct = row["payload_json"] as? [String: Any] {
                payloadJSON = try ChatMessageStoreCodec.encodeJSONObject(direct)
            } else {
                throw ChatMessageStoreError.invalidPayload("messages.jsonl line \(idx + 1) invalid payload_json")
            }
            if knownConvIds.insert(convId).inserted {
                try store.ensureConversationStubLocked(db, convId: convId, nowMs: nowMs)
                bucketCount += 1
            }

            _ = sqlite3_reset(insMsg)
            _ = sqlite3_clear_bindings(insMsg)
            Self.bindText(insMsg, 1, convId)
            Self.bindText(insMsg, 2, msgId)
            sqlite3_bind_int64(insMsg, 3, seq)
            Self.bindText(insMsg, 4, role)
            sqlite3_bind_int64(insMsg, 5, createdAt)
            Self.bindText(insMsg, 6, payloadJSON)
            guard sqlite3_step(insMsg) == SQLITE_DONE else {
                throw ChatMessageStoreError.sqliteFailure(store.lastErrorLocked(db))
            }
            var stat = aggByConv[convId] ?? ConvAgg()
            stat.count += 1
            if createdAt > stat.maxCreated { stat.maxCreated = createdAt }
            if seq > stat.maxSeq { stat.maxSeq = seq }
            aggByConv[convId] = stat
            totalMessages += 1
        }

        var updAgg: OpaquePointer?
        let updSQL = "UPDATE chat_conversations SET message_count = ?1, last_message_at = ?2, last_seq = ?3 WHERE conv_id = ?4;"
        guard sqlite3_prepare_v2(db, updSQL, -1, &updAgg, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(store.lastErrorLocked(db))
        }
        defer { sqlite3_finalize(updAgg) }
        for (cid, stat) in aggByConv {
            _ = sqlite3_reset(updAgg)
            _ = sqlite3_clear_bindings(updAgg)
            sqlite3_bind_int64(updAgg, 1, Int64(stat.count))
            sqlite3_bind_int64(updAgg, 2, stat.maxCreated)
            sqlite3_bind_int64(updAgg, 3, stat.maxSeq)
            Self.bindText(updAgg, 4, cid)
            guard sqlite3_step(updAgg) == SQLITE_DONE else {
                throw ChatMessageStoreError.sqliteFailure(store.lastErrorLocked(db))
            }
        }
        return totalMessages
    }
}
