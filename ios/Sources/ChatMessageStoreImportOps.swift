import Foundation
import SQLite3

/// Atomic single-transaction legacy JSON import for `ChatMessageStore`.
extension ChatMessageStore {
    /// Single-transaction lossless import of a parsed `fritia_next_chat_store` object.
    /// Verifies exact conversation & message counts before writing the SHA-256 migration sentinel.
    /// Rolls back atomically on any failure, leaving any prior DB state intact.
    func importLegacyStoreAtomically(
        root: [String: Any],
        sourceSha256: String,
        sourceBytes: Int,
        force: Bool = false
    ) throws -> ChatMessageMigrationResult {
        let rawChars = root["characters"] as? [Any] ?? []
        let rawConvs = root["conversations"] as? [Any] ?? []
        let rawMessagesMap: [String: [Any]]
        if let rawMsgsAny = root["messages"] {
            guard let dict = rawMsgsAny as? [String: Any] else {
                throw ChatMessageStoreError.invalidPayload("messages must be an object")
            }
            var validated: [String: [Any]] = [:]
            for (cid, val) in dict {
                guard let arr = val as? [Any] else {
                    throw ChatMessageStoreError.invalidPayload("messages[\(cid)] must be an array")
                }
                validated[cid] = arr
            }
            rawMessagesMap = validated
        } else {
            rawMessagesMap = [:]
        }

        var characters: [[String: Any]] = []
        for elem in rawChars {
            guard let dict = elem as? [String: Any] else {
                throw ChatMessageStoreError.invalidPayload("characters element must be an object")
            }
            characters.append(dict)
        }
        var conversations: [[String: Any]] = []
        var listedConvIds = Set<String>()
        for elem in rawConvs {
            guard let dict = elem as? [String: Any] else {
                throw ChatMessageStoreError.invalidPayload("conversations element must be an object")
            }
            let cid = (dict["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !cid.isEmpty, cid.count <= 120 else {
                throw ChatMessageStoreError.invalidPayload("conversations element must have non-empty id <= 120 chars")
            }
            conversations.append(dict)
            listedConvIds.insert(cid)
        }

        var expectedMessages = 0
        for (_, list) in rawMessagesMap {
            for elem in list {
                guard elem is [String: Any] else {
                    throw ChatMessageStoreError.invalidPayload("message element must be an object")
                }
                expectedMessages += 1
            }
        }
        let orphanConvIds = rawMessagesMap.keys.filter { !listedConvIds.contains($0) }.sorted()
        let expectedTotalBuckets = listedConvIds.count + orphanConvIds.count

        let nowMs = Int64(Date().timeIntervalSince1970 * 1000.0)
        lock.lock()
        defer { lock.unlock() }
        let db = try openIfNeededLocked()

        if !force {
            let authoritative = Self.isAuthoritativeFlag(metaGetLocked(db, key: Self.metaKeySqliteAuthoritative))
            let curConvs = queryIntLocked(db, "SELECT COUNT(*) FROM chat_conversations WHERE in_list = 1;")
            let curMsgs = queryIntLocked(db, "SELECT COUNT(*) FROM chat_messages;")
            let curChars = queryIntLocked(db, "SELECT COUNT(*) FROM chat_meta WHERE meta_key LIKE 'char:%';")
            let shaMatched: Bool
            if authoritative {
                shaMatched = false
            } else {
                let existingSha = metaGetLocked(db, key: "migrated_from_json_sha256")
                    .flatMap(ChatMessageStoreCodec.decodeJSONScalarString)
                shaMatched = (existingSha == sourceSha256)
                    && curConvs == conversations.count
                    && curMsgs == expectedMessages
            }
            if authoritative || shaMatched {
                return ChatMessageMigrationResult(
                    status: .alreadyMigrated,
                    sourceFound: true,
                    sourceBytes: sourceBytes,
                    sourceSha256: sourceSha256,
                    conversationCount: curConvs,
                    messageCount: curMsgs,
                    characterCount: curChars,
                    roundTripVerified: false
                )
            }
        }

        guard execLocked(db, "BEGIN IMMEDIATE;") else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        do {
            guard execLocked(db, "DELETE FROM chat_messages; DELETE FROM chat_conversations; DELETE FROM chat_meta;") else {
                throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
            }
            try metaSetLocked(db, key: "schema_version", valueJSON: "\(Self.schemaVersion)", updatedAt: nowMs)
            let storeVer = ChatMessageStoreCodec.extractInt(root["version"]) ?? 1
            let activeId = root["activeConversationId"] as? String ?? ""
            let storeUpdatedAt = ChatMessageStoreCodec.extractInt64(root["updatedAt"]) ?? 0
            try metaSetLocked(db, key: "store_version", valueJSON: "\(storeVer)", updatedAt: nowMs)
            try metaSetLocked(db, key: "active_conversation_id", valueJSON: ChatMessageStoreCodec.encodeJSONScalarString(activeId), updatedAt: nowMs)
            try metaSetLocked(db, key: "store_updated_at", valueJSON: "\(storeUpdatedAt)", updatedAt: nowMs)

            var extraRoot: [String: Any] = [:]
            for (k, v) in root where !ChatMessageStoreCodec.rootKnownKeys.contains(k) {
                extraRoot[k] = v
            }
            try metaSetLocked(db, key: "extra_root_json", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(extraRoot), updatedAt: nowMs)

            var charOrder: [String] = []
            var seenCharKeys = Set<String>()
            for (idx, ch) in characters.enumerated() {
                let rawId = (ch["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                var keyId = rawId.isEmpty ? "__idx_\(idx)" : rawId
                if !seenCharKeys.insert(keyId).inserted {
                    keyId = "\(keyId)#dup\(idx)"
                    seenCharKeys.insert(keyId)
                }
                try metaSetLocked(db, key: "char:\(keyId)", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(ch), updatedAt: nowMs)
                charOrder.append(keyId)
            }
            try metaSetLocked(db, key: "character_order_json", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(charOrder), updatedAt: nowMs)

            for (idx, conv) in conversations.enumerated() {
                let cid = (conv["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                try upsertConversationMetaLocked(
                    db,
                    conv: conv,
                    sortOrder: idx,
                    inList: true,
                    hasMessagesBucket: rawMessagesMap[cid] != nil,
                    nowMs: nowMs
                )
            }
            for (offset, orphanId) in orphanConvIds.enumerated() {
                let stub: [String: Any] = [
                    "id": orphanId, "type": "private", "mode": "companion",
                    "title": "", "createdAt": nowMs, "updatedAt": nowMs
                ]
                try upsertConversationMetaLocked(
                    db,
                    conv: stub,
                    sortOrder: conversations.count + offset,
                    inList: false,
                    hasMessagesBucket: true,
                    nowMs: nowMs
                )
            }

            var insMsg: OpaquePointer?
            let insSQL = "INSERT INTO chat_messages(conv_id, msg_id, seq, role, created_at, payload_json) VALUES(?1, ?2, ?3, ?4, ?5, ?6);"
            guard sqlite3_prepare_v2(db, insSQL, -1, &insMsg, nil) == SQLITE_OK else {
                throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
            }
            defer { sqlite3_finalize(insMsg) }

            for cid in rawMessagesMap.keys.sorted() {
                let list = rawMessagesMap[cid] ?? []
                var seenMsgIds = Set<String>()
                var lastSeq: Int64 = 0
                for (idx, elem) in list.enumerated() {
                    guard let msg = elem as? [String: Any] else { continue }
                    let seq = Int64(idx + 1)
                    lastSeq = seq
                    let rawId = (msg["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    var dbMsgId = rawId.isEmpty ? "legacy_seq_\(seq)" : rawId
                    if !seenMsgIds.insert(dbMsgId).inserted {
                        dbMsgId = "\(dbMsgId)#dup\(seq)"
                        seenMsgIds.insert(dbMsgId)
                    }
                    let role = (msg["role"] as? String).flatMap { $0.isEmpty ? nil : String($0.prefix(32)) } ?? "user"
                    let createdAt = ChatMessageStoreCodec.extractInt64(msg["createdAt"]) ?? 0
                    let payloadJSON = try ChatMessageStoreCodec.encodeJSONObject(msg)

                    _ = sqlite3_reset(insMsg)
                    _ = sqlite3_clear_bindings(insMsg)
                    Self.bindText(insMsg, 1, cid)
                    Self.bindText(insMsg, 2, dbMsgId)
                    sqlite3_bind_int64(insMsg, 3, seq)
                    Self.bindText(insMsg, 4, role)
                    sqlite3_bind_int64(insMsg, 5, createdAt)
                    Self.bindText(insMsg, 6, payloadJSON)
                    guard sqlite3_step(insMsg) == SQLITE_DONE else {
                        throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                    }
                }
                _ = try recalcConversationStatsLocked(db, convId: cid, newLastSeq: lastSeq, updateTimestamp: false)
            }

            let actualListedConvs = queryIntLocked(db, "SELECT COUNT(*) FROM chat_conversations WHERE in_list = 1;")
            let actualTotalBuckets = queryIntLocked(db, "SELECT COUNT(*) FROM chat_conversations;")
            let actualMsgs = queryIntLocked(db, "SELECT COUNT(*) FROM chat_messages;")
            guard actualListedConvs == conversations.count,
                  actualTotalBuckets == expectedTotalBuckets,
                  actualMsgs == expectedMessages else {
                throw ChatMessageStoreError.migrationVerificationFailed(
                    "counts mismatch conv=\(actualListedConvs)/\(conversations.count) buckets=\(actualTotalBuckets)/\(expectedTotalBuckets) msg=\(actualMsgs)/\(expectedMessages)"
                )
            }

            let migratedAt = CoreDiagnostics.isoTimestamp()
            try metaSetLocked(db, key: "migrated_from_json_sha256", valueJSON: ChatMessageStoreCodec.encodeJSONScalarString(sourceSha256), updatedAt: nowMs)
            try metaSetLocked(db, key: "migrated_at", valueJSON: ChatMessageStoreCodec.encodeJSONScalarString(migratedAt), updatedAt: nowMs)
            try metaSetLocked(db, key: "migrated_source_bytes", valueJSON: "\(sourceBytes)", updatedAt: nowMs)
            try metaSetLocked(db, key: "migrated_conversation_count", valueJSON: "\(actualListedConvs)", updatedAt: nowMs)
            try metaSetLocked(db, key: "migrated_message_count", valueJSON: "\(actualMsgs)", updatedAt: nowMs)

            try commitAndMaintainLocked(db)
            return ChatMessageMigrationResult(
                status: .migrated,
                sourceFound: true,
                sourceBytes: sourceBytes,
                sourceSha256: sourceSha256,
                conversationCount: actualListedConvs,
                messageCount: actualMsgs,
                characterCount: characters.count,
                roundTripVerified: false
            )
        } catch {
            _ = execLocked(db, "ROLLBACK;")
            throw error
        }
    }
}
