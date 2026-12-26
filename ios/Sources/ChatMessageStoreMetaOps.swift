import Foundation
import SQLite3

/// Diagnostics metrics, character loading, and incremental metadata patching for `ChatMessageStore`.
extension ChatMessageStore {
    func metrics() -> ChatMessageStoreMetrics {
        lock.lock()
        let existsOnDisk = FileManager.default.fileExists(atPath: databaseURL.path)
        if !hasExistingDatabaseLocked() {
            lock.unlock()
            let bytes = existsOnDisk ? storageBytes() : ChatMessageStoreBytes(dbBytes: 0, walBytes: 0, shmBytes: 0)
            return ChatMessageStoreMetrics(
                exists: existsOnDisk,
                schemaVersion: Self.schemaVersion,
                dbBytes: bytes.dbBytes,
                walBytes: bytes.walBytes,
                shmBytes: bytes.shmBytes,
                conversationCount: 0,
                messageCount: 0,
                characterCount: 0,
                migrated: false,
                sqliteAuthoritative: false,
                migratedAt: nil,
                migratedFromJsonSha256: nil,
                lastCheckpoint: walCheckpointer?.lastCheckpointResult()
            )
        }
        guard let db = try? openIfNeededLocked() else {
            lock.unlock()
            let bytes = storageBytes()
            return ChatMessageStoreMetrics(
                exists: existsOnDisk,
                schemaVersion: Self.schemaVersion,
                dbBytes: bytes.dbBytes,
                walBytes: bytes.walBytes,
                shmBytes: bytes.shmBytes,
                conversationCount: 0,
                messageCount: 0,
                characterCount: 0,
                migrated: false,
                sqliteAuthoritative: false,
                migratedAt: nil,
                migratedFromJsonSha256: nil,
                lastCheckpoint: walCheckpointer?.lastCheckpointResult()
            )
        }
        let schemaVer = metaGetLocked(db, key: "schema_version").flatMap { Int($0) } ?? Self.schemaVersion
        let convCount = queryIntLocked(db, "SELECT COUNT(*) FROM chat_conversations WHERE in_list = 1;")
        let msgCount = queryIntLocked(db, "SELECT COUNT(*) FROM chat_messages;")
        let charCount = queryIntLocked(db, "SELECT COUNT(*) FROM chat_meta WHERE meta_key LIKE 'char:%';")
        let sha = metaGetLocked(db, key: "migrated_from_json_sha256").flatMap(ChatMessageStoreCodec.decodeJSONScalarString)
        let migratedAt = metaGetLocked(db, key: "migrated_at").flatMap(ChatMessageStoreCodec.decodeJSONScalarString)
        let authoritative = Self.isAuthoritativeFlag(metaGetLocked(db, key: Self.metaKeySqliteAuthoritative))
        lock.unlock()

        let bytes = storageBytes()
        let ckpt = walCheckpointer?.lastCheckpointResult()
        return ChatMessageStoreMetrics(
            exists: true,
            schemaVersion: schemaVer,
            dbBytes: bytes.dbBytes,
            walBytes: bytes.walBytes,
            shmBytes: bytes.shmBytes,
            conversationCount: convCount,
            messageCount: msgCount,
            characterCount: charCount,
            migrated: sha != nil && !(sha?.isEmpty ?? true),
            sqliteAuthoritative: authoritative,
            migratedAt: migratedAt,
            migratedFromJsonSha256: sha,
            lastCheckpoint: ckpt
        )
    }

    func loadCharactersLocked(_ db: OpaquePointer) -> [[String: Any]] {
        var byKey: [String: [String: Any]] = [:]
        var stmt: OpaquePointer?
        if sqlite3_prepare_v2(db, "SELECT meta_key, value_json FROM chat_meta WHERE meta_key LIKE 'char:%';", -1, &stmt, nil) == SQLITE_OK {
            defer { sqlite3_finalize(stmt) }
            while sqlite3_step(stmt) == SQLITE_ROW {
                let key = Self.colText(stmt, 0)
                if let obj = ChatMessageStoreCodec.decodeJSONObject(Self.colText(stmt, 1)) {
                    byKey[String(key.dropFirst(5))] = obj
                }
            }
        }
        var ordered: [[String: Any]] = []
        var seen = Set<String>()
        if let rawOrder = metaGetLocked(db, key: "character_order_json"),
           let order = ChatMessageStoreCodec.decodeJSONArray(rawOrder) as? [String] {
            for cid in order {
                if let obj = byKey[cid], seen.insert(cid).inserted {
                    ordered.append(obj)
                }
            }
        }
        for key in byKey.keys.sorted() where !seen.contains(key) {
            if let obj = byKey[key] { ordered.append(obj) }
        }
        return ordered
    }

    func patchMeta(patchJSON: Data) throws -> ChatMessageMetaPatchResult {
        guard let patch = (try JSONSerialization.jsonObject(with: patchJSON)) as? [String: Any] else {
            throw ChatMessageStoreError.invalidJSON("meta patch must be a JSON object")
        }
        let nowMs = Int64(Date().timeIntervalSince1970 * 1000.0)
        lock.lock()
        defer { lock.unlock() }
        let db = try openIfNeededLocked()
        guard execLocked(db, "BEGIN IMMEDIATE;") else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        do {
            if let ver = ChatMessageStoreCodec.extractInt(patch["version"]) {
                try metaSetLocked(db, key: "store_version", valueJSON: "\(ver)", updatedAt: nowMs)
            }
            if let active = patch["activeConversationId"] as? String {
                try metaSetLocked(db, key: "active_conversation_id", valueJSON: ChatMessageStoreCodec.encodeJSONScalarString(active), updatedAt: nowMs)
            }
            let nextUpdatedAt = ChatMessageStoreCodec.extractInt64(patch["updatedAt"]) ?? nowMs
            try metaSetLocked(db, key: "store_updated_at", valueJSON: "\(nextUpdatedAt)", updatedAt: nowMs)

            if let extraPatch = patch["extra"] as? [String: Any] {
                let replace = ChatMessageStoreCodec.extractBool(patch["replaceExtra"]) == true
                var merged: [String: Any] = replace
                    ? [:]
                    : (metaGetLocked(db, key: "extra_root_json").flatMap(ChatMessageStoreCodec.decodeJSONObject) ?? [:])
                for (k, v) in extraPatch where !ChatMessageStoreCodec.rootKnownKeys.contains(k) {
                    if v is NSNull { merged.removeValue(forKey: k) } else { merged[k] = v }
                }
                try metaSetLocked(db, key: "extra_root_json", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(merged), updatedAt: nowMs)
            }

            try applyCharacterPatchLocked(db, patch: patch, nowMs: nowMs)
            try applyConversationPatchLocked(db, patch: patch, nowMs: nowMs)
            try metaSetLocked(db, key: Self.metaKeySqliteAuthoritative, valueJSON: "1", updatedAt: nowMs)

            let convCount = queryIntLocked(db, "SELECT COUNT(*) FROM chat_conversations WHERE in_list = 1;")
            let charCount = queryIntLocked(db, "SELECT COUNT(*) FROM chat_meta WHERE meta_key LIKE 'char:%';")
            let activeId = metaGetLocked(db, key: "active_conversation_id").flatMap(ChatMessageStoreCodec.decodeJSONScalarString) ?? ""
            try commitAndMaintainLocked(db)
            return ChatMessageMetaPatchResult(
                conversationCount: convCount,
                characterCount: charCount,
                activeConversationId: activeId,
                updatedAt: nextUpdatedAt
            )
        } catch {
            _ = execLocked(db, "ROLLBACK;")
            throw error
        }
    }

    private func applyCharacterPatchLocked(_ db: OpaquePointer, patch: [String: Any], nowMs: Int64) throws {
        var order = metaGetLocked(db, key: "character_order_json")
            .flatMap { ChatMessageStoreCodec.decodeJSONArray($0) as? [String] } ?? []

        if let fullChars = patch["characters"] as? [[String: Any]] {
            guard execLocked(db, "DELETE FROM chat_meta WHERE meta_key LIKE 'char:%';") else {
                throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
            }
            order = []
            for (idx, ch) in fullChars.enumerated() {
                let rawId = (ch["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                let keyId = rawId.isEmpty ? "__idx_\(idx)" : rawId
                try metaSetLocked(db, key: "char:\(keyId)", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(ch), updatedAt: nowMs)
                order.append(keyId)
            }
            try metaSetLocked(db, key: "character_order_json", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(order), updatedAt: nowMs)
            return
        }

        var orderDirty = false
        if let upserts = patch["upsertCharacters"] as? [[String: Any]] {
            for ch in upserts {
                let rawId = (ch["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                guard !rawId.isEmpty, rawId.count <= 120 else {
                    throw ChatMessageStoreError.invalidPayload("character id is empty or exceeds 120 chars")
                }
                try metaSetLocked(db, key: "char:\(rawId)", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(ch), updatedAt: nowMs)
                if !order.contains(rawId) {
                    order.append(rawId)
                    orderDirty = true
                }
            }
        }
        if let delIds = patch["deleteCharacterIds"] as? [String], !delIds.isEmpty {
            var delStmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, "DELETE FROM chat_meta WHERE meta_key = ?1;", -1, &delStmt, nil) == SQLITE_OK else {
                throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
            }
            defer { sqlite3_finalize(delStmt) }
            let delSet = Set(delIds)
            for cid in delSet {
                _ = sqlite3_reset(delStmt)
                _ = sqlite3_clear_bindings(delStmt)
                Self.bindText(delStmt, 1, "char:\(cid)")
                guard sqlite3_step(delStmt) == SQLITE_DONE else {
                    throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                }
            }
            order.removeAll { delSet.contains($0) }
            orderDirty = true
        }
        if let explicitOrder = patch["characterOrder"] as? [String] {
            order = explicitOrder
            orderDirty = true
        }
        if orderDirty {
            try metaSetLocked(db, key: "character_order_json", valueJSON: try ChatMessageStoreCodec.encodeJSONObject(order), updatedAt: nowMs)
        }
    }

    private func applyConversationPatchLocked(_ db: OpaquePointer, patch: [String: Any], nowMs: Int64) throws {
        if let fullConvs = patch["conversations"] as? [[String: Any]] {
            for (idx, conv) in fullConvs.enumerated() {
                try upsertConversationMetaLocked(db, conv: conv, sortOrder: idx, inList: true, hasMessagesBucket: nil, nowMs: nowMs)
            }
        }
        if let upserts = patch["upsertConversations"] as? [[String: Any]] {
            for conv in upserts {
                try upsertConversationMetaLocked(db, conv: conv, sortOrder: nil, inList: true, hasMessagesBucket: nil, nowMs: nowMs)
            }
        }
        if let delIds = patch["deleteConversationIds"] as? [String], !delIds.isEmpty {
            var delStmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, "DELETE FROM chat_conversations WHERE conv_id = ?1;", -1, &delStmt, nil) == SQLITE_OK else {
                throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
            }
            defer { sqlite3_finalize(delStmt) }
            for cid in delIds {
                _ = sqlite3_reset(delStmt)
                _ = sqlite3_clear_bindings(delStmt)
                Self.bindText(delStmt, 1, cid)
                guard sqlite3_step(delStmt) == SQLITE_DONE else {
                    throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                }
            }
            if patch["activeConversationId"] == nil,
               let activeRaw = metaGetLocked(db, key: "active_conversation_id"),
               let activeId = ChatMessageStoreCodec.decodeJSONScalarString(activeRaw),
               delIds.contains(activeId) {
                var nextStmt: OpaquePointer?
                var fallbackId = ""
                if sqlite3_prepare_v2(db, "SELECT conv_id FROM chat_conversations WHERE in_list = 1 ORDER BY sort_order ASC LIMIT 1;", -1, &nextStmt, nil) == SQLITE_OK {
                    defer { sqlite3_finalize(nextStmt) }
                    if sqlite3_step(nextStmt) == SQLITE_ROW { fallbackId = Self.colText(nextStmt, 0) }
                }
                try metaSetLocked(db, key: "active_conversation_id", valueJSON: ChatMessageStoreCodec.encodeJSONScalarString(fallbackId), updatedAt: nowMs)
            }
        }
        if let convOrder = patch["conversationOrder"] as? [String], !convOrder.isEmpty {
            var ordStmt: OpaquePointer?
            guard sqlite3_prepare_v2(db, "UPDATE chat_conversations SET sort_order = ?1 WHERE conv_id = ?2;", -1, &ordStmt, nil) == SQLITE_OK else {
                throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
            }
            defer { sqlite3_finalize(ordStmt) }
            for (idx, cid) in convOrder.enumerated() {
                _ = sqlite3_reset(ordStmt)
                _ = sqlite3_clear_bindings(ordStmt)
                sqlite3_bind_int64(ordStmt, 1, Int64(idx))
                Self.bindText(ordStmt, 2, cid)
                guard sqlite3_step(ordStmt) == SQLITE_DONE else {
                    throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
                }
            }
        }
    }
}
