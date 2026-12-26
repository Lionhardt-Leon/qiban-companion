import Foundation
import SQLite3

/// Bootstrap window assembly and lossless legacy `fritia_next_chat_store` JSON export.
extension ChatMessageStore {
    func bootstrapJSONData(
        recentLimit: Int = 60,
        activeOnly: Bool = false,
        convIds: [String]? = nil
    ) throws -> Data {
        let clampedLimit = max(0, min(500, recentLimit))
        lock.lock()
        defer { lock.unlock() }
        if !hasExistingDatabaseLocked() {
            let empty: [String: Any] = [
                "ok": true,
                "schemaVersion": Self.schemaVersion,
                "migrated": false,
                "version": 1,
                "activeConversationId": "",
                "updatedAt": 0,
                "characters": [] as [Any],
                "conversations": [] as [Any],
                "conversationIndex": [] as [Any],
                "messages": [String: Any](),
                "messageWindows": [String: Any](),
                "extra": [String: Any]()
            ]
            return try JSONSerialization.data(withJSONObject: empty)
        }

        let db = try openIfNeededLocked()
        let schemaVer = metaGetLocked(db, key: "schema_version").flatMap { Int($0) } ?? Self.schemaVersion
        let storeVer = metaGetLocked(db, key: "store_version").flatMap { Int($0) } ?? 1
        let activeId = metaGetLocked(db, key: "active_conversation_id").flatMap(ChatMessageStoreCodec.decodeJSONScalarString) ?? ""
        let updatedAt = metaGetLocked(db, key: "store_updated_at").flatMap { Int64($0) } ?? 0
        let migratedSha = metaGetLocked(db, key: "migrated_from_json_sha256").flatMap(ChatMessageStoreCodec.decodeJSONScalarString)
        let extra = metaGetLocked(db, key: "extra_root_json").flatMap(ChatMessageStoreCodec.decodeJSONObject) ?? [:]
        let characters = loadCharactersLocked(db)

        var convStmt: OpaquePointer?
        let convSQL = """
            SELECT conv_id, conv_type, mode, title, unread_count, pinned,
                   message_count, last_message_at, last_seq, summary_up_to_id,
                   summary_updated_at, updated_at, meta_json
            FROM chat_conversations
            WHERE in_list = 1
            ORDER BY sort_order ASC, rowid ASC;
            """
        guard sqlite3_prepare_v2(db, convSQL, -1, &convStmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(convStmt) }

        var conversations: [[String: Any]] = []
        var convIndex: [[String: Any]] = []
        var allListedIds: [String] = []
        while sqlite3_step(convStmt) == SQLITE_ROW {
            let cid = Self.colText(convStmt, 0)
            allListedIds.append(cid)
            let row = ChatConversationIndexRow(
                convId: cid,
                type: Self.colText(convStmt, 1),
                mode: Self.colText(convStmt, 2),
                title: Self.colText(convStmt, 3),
                unread: Int(sqlite3_column_int64(convStmt, 4)),
                pinned: sqlite3_column_int64(convStmt, 5) != 0,
                messageCount: Int(sqlite3_column_int64(convStmt, 6)),
                lastMessageAt: sqlite3_column_int64(convStmt, 7),
                lastSeq: sqlite3_column_int64(convStmt, 8),
                summaryUpToId: Self.colText(convStmt, 9),
                summaryUpdatedAt: sqlite3_column_int64(convStmt, 10),
                updatedAt: sqlite3_column_int64(convStmt, 11)
            )
            convIndex.append(row.toDictionary())
            if let metaObj = ChatMessageStoreCodec.decodeJSONObject(Self.colText(convStmt, 12)) {
                conversations.append(metaObj)
            }
        }

        let targetIds: [String]
        if let convIds, !convIds.isEmpty {
            targetIds = convIds
        } else if activeOnly {
            let picked = !activeId.isEmpty ? activeId : (allListedIds.first ?? "")
            targetIds = picked.isEmpty ? [] : [picked]
        } else {
            targetIds = allListedIds
        }

        var messagesMap: [String: Any] = [:]
        var windowsMap: [String: Any] = [:]
        if clampedLimit > 0 {
            for cid in targetIds {
                let page = try fetchMessagesPageDictLocked(db, convId: cid, beforeSeq: nil, limit: clampedLimit)
                messagesMap[cid] = page["messages"] ?? ([] as [Any])
                windowsMap[cid] = [
                    "oldestSeq": page["oldestSeq"] ?? NSNull(),
                    "newestSeq": page["newestSeq"] ?? NSNull(),
                    "nextBeforeSeq": page["nextBeforeSeq"] ?? NSNull(),
                    "hasMore": page["hasMore"] ?? false,
                    "totalCount": page["totalCount"] ?? 0
                ]
            }
        }

        let payload: [String: Any] = [
            "ok": true,
            "schemaVersion": schemaVer,
            "migrated": migratedSha != nil && !(migratedSha?.isEmpty ?? true),
            "version": storeVer,
            "activeConversationId": activeId,
            "updatedAt": updatedAt,
            "characters": characters,
            "conversations": conversations,
            "conversationIndex": convIndex,
            "messages": messagesMap,
            "messageWindows": windowsMap,
            "extra": extra
        ]
        return try JSONSerialization.data(withJSONObject: payload)
    }

    /// Reconstructs the full `fritia_next_chat_store` JSON object losslessly from SQLite.
    func exportLegacyStoreObject() throws -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        let db = try openIfNeededLocked()

        var root: [String: Any] = metaGetLocked(db, key: "extra_root_json")
            .flatMap(ChatMessageStoreCodec.decodeJSONObject) ?? [:]
        root["version"] = metaGetLocked(db, key: "store_version").flatMap { Int($0) } ?? 1
        root["activeConversationId"] = metaGetLocked(db, key: "active_conversation_id")
            .flatMap(ChatMessageStoreCodec.decodeJSONScalarString) ?? ""
        root["updatedAt"] = metaGetLocked(db, key: "store_updated_at").flatMap { Int64($0) } ?? 0
        root["characters"] = loadCharactersLocked(db)

        var convStmt: OpaquePointer?
        let convSQL = "SELECT conv_id, in_list, has_messages_bucket, meta_json FROM chat_conversations ORDER BY sort_order ASC, rowid ASC;"
        guard sqlite3_prepare_v2(db, convSQL, -1, &convStmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(convStmt) }

        var conversations: [[String: Any]] = []
        var messagesByConv: [String: [Any]] = [:]
        while sqlite3_step(convStmt) == SQLITE_ROW {
            let cid = Self.colText(convStmt, 0)
            let inList = sqlite3_column_int64(convStmt, 1) != 0
            let hasBucket = sqlite3_column_int64(convStmt, 2) != 0
            if inList, let obj = ChatMessageStoreCodec.decodeJSONObject(Self.colText(convStmt, 3)) {
                conversations.append(obj)
            }
            if hasBucket {
                messagesByConv[cid] = []
            }
        }

        var msgStmt: OpaquePointer?
        let msgSQL = "SELECT conv_id, payload_json FROM chat_messages ORDER BY conv_id ASC, seq ASC;"
        guard sqlite3_prepare_v2(db, msgSQL, -1, &msgStmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(msgStmt) }
        while sqlite3_step(msgStmt) == SQLITE_ROW {
            let cid = Self.colText(msgStmt, 0)
            let raw = Self.colText(msgStmt, 1)
            let obj = (try? JSONSerialization.jsonObject(with: Data(raw.utf8))) ?? [String: Any]()
            messagesByConv[cid, default: []].append(obj)
        }

        root["conversations"] = conversations
        root["messages"] = messagesByConv
        return root
    }

    func exportLegacyStoreJSONData() throws -> Data {
        let obj = try exportLegacyStoreObject()
        return try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }
}
