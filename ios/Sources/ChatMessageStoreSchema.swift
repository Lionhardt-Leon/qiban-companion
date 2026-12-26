import Foundation
import SQLite3

/// SQLite DDL schema and conversation-row helpers for `ChatMessageStore`.
extension ChatMessageStore {
    static let schemaDDL = """
        PRAGMA journal_mode=WAL;
        PRAGMA synchronous=NORMAL;
        PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS chat_meta (
            meta_key TEXT PRIMARY KEY,
            value_json TEXT NOT NULL,
            updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS chat_conversations (
            conv_id TEXT PRIMARY KEY,
            conv_type TEXT NOT NULL DEFAULT 'private',
            mode TEXT NOT NULL DEFAULT 'companion',
            title TEXT NOT NULL DEFAULT '',
            unread_count INTEGER NOT NULL DEFAULT 0,
            pinned INTEGER NOT NULL DEFAULT 0,
            message_count INTEGER NOT NULL DEFAULT 0,
            last_message_at INTEGER NOT NULL DEFAULT 0,
            last_seq INTEGER NOT NULL DEFAULT 0,
            summary_up_to_id TEXT NOT NULL DEFAULT '',
            summary_updated_at INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL DEFAULT 0,
            in_list INTEGER NOT NULL DEFAULT 1,
            has_messages_bucket INTEGER NOT NULL DEFAULT 1,
            meta_json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_chat_conv_order
            ON chat_conversations(pinned DESC, updated_at DESC, sort_order ASC);
        CREATE TABLE IF NOT EXISTS chat_messages (
            conv_id TEXT NOT NULL,
            msg_id TEXT NOT NULL,
            seq INTEGER NOT NULL,
            role TEXT NOT NULL DEFAULT 'user',
            created_at INTEGER NOT NULL DEFAULT 0,
            payload_json TEXT NOT NULL,
            PRIMARY KEY (conv_id, msg_id),
            FOREIGN KEY (conv_id) REFERENCES chat_conversations(conv_id) ON DELETE CASCADE
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_messages_conv_seq
            ON chat_messages(conv_id, seq);
        CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_created
            ON chat_messages(conv_id, created_at, seq);
        """

    func ensureConversationStubLocked(_ db: OpaquePointer, convId: String, nowMs: Int64) throws {
        var checkStmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, "SELECT 1 FROM chat_conversations WHERE conv_id = ?1;", -1, &checkStmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(checkStmt) }
        Self.bindText(checkStmt, 1, convId)
        if sqlite3_step(checkStmt) == SQLITE_ROW { return }

        let stubObj: [String: Any] = [
            "id": convId, "type": "private", "mode": "companion",
            "title": "", "createdAt": nowMs, "updatedAt": nowMs
        ]
        let stubJSON = try ChatMessageStoreCodec.encodeJSONObject(stubObj)
        let nextOrder = queryIntLocked(db, "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM chat_conversations;")
        var ins: OpaquePointer?
        let sql = """
            INSERT INTO chat_conversations(
                conv_id, conv_type, mode, title, unread_count, pinned,
                message_count, last_message_at, last_seq, summary_up_to_id,
                summary_updated_at, sort_order, created_at, updated_at,
                in_list, has_messages_bucket, meta_json
            ) VALUES(?1, 'private', 'companion', '', 0, 0, 0, 0, 0, '', 0, ?2, ?3, ?3, 0, 1, ?4);
            """
        guard sqlite3_prepare_v2(db, sql, -1, &ins, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(ins) }
        Self.bindText(ins, 1, convId)
        sqlite3_bind_int64(ins, 2, Int64(nextOrder))
        sqlite3_bind_int64(ins, 3, nowMs)
        Self.bindText(ins, 4, stubJSON)
        guard sqlite3_step(ins) == SQLITE_DONE else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
    }

    func recalcConversationStatsLocked(
        _ db: OpaquePointer,
        convId: String,
        newLastSeq: Int64?,
        updateTimestamp: Bool
    ) throws -> (count: Int, lastMessageAt: Int64, lastSeq: Int64) {
        var aggStmt: OpaquePointer?
        let aggSQL = "SELECT COUNT(*), COALESCE(MAX(created_at), 0), COALESCE(MAX(seq), 0) FROM chat_messages WHERE conv_id = ?1;"
        guard sqlite3_prepare_v2(db, aggSQL, -1, &aggStmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(aggStmt) }
        Self.bindText(aggStmt, 1, convId)
        var msgCount = 0
        var maxCreated: Int64 = 0
        var maxSeq: Int64 = 0
        if sqlite3_step(aggStmt) == SQLITE_ROW {
            msgCount = Int(sqlite3_column_int64(aggStmt, 0))
            maxCreated = sqlite3_column_int64(aggStmt, 1)
            maxSeq = sqlite3_column_int64(aggStmt, 2)
        }

        var prevStmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, "SELECT last_seq, updated_at, meta_json FROM chat_conversations WHERE conv_id = ?1;", -1, &prevStmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(prevStmt) }
        Self.bindText(prevStmt, 1, convId)
        var oldLastSeq: Int64 = 0
        var oldUpdatedAt: Int64 = 0
        var oldMetaJSON = "{}"
        if sqlite3_step(prevStmt) == SQLITE_ROW {
            oldLastSeq = sqlite3_column_int64(prevStmt, 0)
            oldUpdatedAt = sqlite3_column_int64(prevStmt, 1)
            oldMetaJSON = Self.colText(prevStmt, 2)
        }
        let resolvedSeq = max(oldLastSeq, max(maxSeq, newLastSeq ?? 0))
        let resolvedUpdated = (updateTimestamp && maxCreated > oldUpdatedAt) ? maxCreated : oldUpdatedAt
        var nextMetaJSON = oldMetaJSON
        if resolvedUpdated != oldUpdatedAt, var metaDict = ChatMessageStoreCodec.decodeJSONObject(oldMetaJSON) {
            metaDict["updatedAt"] = resolvedUpdated
            if let encoded = try? ChatMessageStoreCodec.encodeJSONObject(metaDict) {
                nextMetaJSON = encoded
            }
        }

        var upd: OpaquePointer?
        let updSQL = """
            UPDATE chat_conversations
            SET message_count = ?1, last_message_at = ?2, last_seq = ?3,
                updated_at = ?4, has_messages_bucket = 1, meta_json = ?5
            WHERE conv_id = ?6;
            """
        guard sqlite3_prepare_v2(db, updSQL, -1, &upd, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(upd) }
        sqlite3_bind_int64(upd, 1, Int64(msgCount))
        sqlite3_bind_int64(upd, 2, maxCreated)
        sqlite3_bind_int64(upd, 3, resolvedSeq)
        sqlite3_bind_int64(upd, 4, resolvedUpdated)
        Self.bindText(upd, 5, nextMetaJSON)
        Self.bindText(upd, 6, convId)
        guard sqlite3_step(upd) == SQLITE_DONE else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        return (msgCount, maxCreated, resolvedSeq)
    }

    func upsertConversationMetaLocked(
        _ db: OpaquePointer,
        conv: [String: Any],
        sortOrder: Int?,
        inList: Bool,
        hasMessagesBucket: Bool?,
        nowMs: Int64
    ) throws {
        let convId = (conv["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !convId.isEmpty, convId.count <= 120 else {
            throw ChatMessageStoreError.invalidPayload("conversation id is empty or exceeds 120 chars")
        }
        let convType = (conv["type"] as? String == "group") ? "group" : "private"
        let mode = (conv["mode"] as? String).flatMap { $0.isEmpty ? nil : String($0.prefix(32)) } ?? "companion"
        let title = String((conv["title"] as? String ?? "").prefix(200))
        let unread = max(0, ChatMessageStoreCodec.extractInt(conv["unread"]) ?? 0)
        let pinned = ChatMessageStoreCodec.extractBool(conv["pinned"]) == true ? 1 : 0
        let summaryUpTo = String((conv["qibanSummaryUpToId"] as? String ?? "").prefix(120))
        let summaryUpdated = ChatMessageStoreCodec.extractInt64(conv["qibanSummaryUpdatedAt"]) ?? 0
        let createdAt = ChatMessageStoreCodec.extractInt64(conv["createdAt"]) ?? nowMs
        let updatedAt = ChatMessageStoreCodec.extractInt64(conv["updatedAt"]) ?? createdAt
        let metaJSON = try ChatMessageStoreCodec.encodeJSONObject(conv)

        var existingStmt: OpaquePointer?
        var exists = false
        var prevOrder = 0
        var prevBucket = 1
        if sqlite3_prepare_v2(db, "SELECT sort_order, has_messages_bucket FROM chat_conversations WHERE conv_id = ?1;", -1, &existingStmt, nil) == SQLITE_OK {
            defer { sqlite3_finalize(existingStmt) }
            Self.bindText(existingStmt, 1, convId)
            if sqlite3_step(existingStmt) == SQLITE_ROW {
                exists = true
                prevOrder = Int(sqlite3_column_int64(existingStmt, 0))
                prevBucket = Int(sqlite3_column_int64(existingStmt, 1))
            }
        }

        let resolvedOrder: Int
        if let sortOrder {
            resolvedOrder = sortOrder
        } else if exists {
            resolvedOrder = prevOrder
        } else {
            resolvedOrder = queryIntLocked(db, "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM chat_conversations;")
        }
        let resolvedBucket = hasMessagesBucket.map { $0 ? 1 : 0 } ?? prevBucket

        var stmt: OpaquePointer?
        let sql: String
        if exists {
            sql = """
                UPDATE chat_conversations
                SET conv_type = ?1, mode = ?2, title = ?3, unread_count = ?4, pinned = ?5,
                    summary_up_to_id = ?6, summary_updated_at = ?7, sort_order = ?8,
                    created_at = ?9, updated_at = ?10, in_list = ?11, has_messages_bucket = ?12,
                    meta_json = ?13
                WHERE conv_id = ?14;
                """
        } else {
            sql = """
                INSERT INTO chat_conversations(
                    conv_type, mode, title, unread_count, pinned,
                    summary_up_to_id, summary_updated_at, sort_order,
                    created_at, updated_at, in_list, has_messages_bucket,
                    meta_json, conv_id, message_count, last_message_at, last_seq
                ) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 0, 0, 0);
                """
        }
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, convType)
        Self.bindText(stmt, 2, mode)
        Self.bindText(stmt, 3, title)
        sqlite3_bind_int64(stmt, 4, Int64(unread))
        sqlite3_bind_int64(stmt, 5, Int64(pinned))
        Self.bindText(stmt, 6, summaryUpTo)
        sqlite3_bind_int64(stmt, 7, summaryUpdated)
        sqlite3_bind_int64(stmt, 8, Int64(resolvedOrder))
        sqlite3_bind_int64(stmt, 9, createdAt)
        sqlite3_bind_int64(stmt, 10, updatedAt)
        sqlite3_bind_int64(stmt, 11, inList ? 1 : 0)
        sqlite3_bind_int64(stmt, 12, Int64(resolvedBucket))
        Self.bindText(stmt, 13, metaJSON)
        Self.bindText(stmt, 14, convId)
        guard sqlite3_step(stmt) == SQLITE_DONE else {
            throw ChatMessageStoreError.sqliteFailure(lastErrorLocked(db))
        }
    }
}
