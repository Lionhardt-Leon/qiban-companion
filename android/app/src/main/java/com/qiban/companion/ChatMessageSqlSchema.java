package com.qiban.companion;

import java.util.List;

/**
 * Pure-JVM (zero android.*) frozen dual-platform SQLite WAL DDL schema, reserved
 * chat_meta keys, and parameterized SQL statements (100% isomorphic with iOS 2-3A §2.2).
 */
final class ChatMessageSqlSchema {
    private ChatMessageSqlSchema() {}

    static final String DB_FILENAME = "chat-store.sqlite3";

    // Connection PRAGMAs
    static final String PRAGMA_JOURNAL_WAL = "PRAGMA journal_mode=WAL;";
    static final String PRAGMA_SYNCHRONOUS_NORMAL = "PRAGMA synchronous=NORMAL;";
    static final String PRAGMA_FOREIGN_KEYS_ON = "PRAGMA foreign_keys=ON;";

    static String pragmaBusyTimeout(int timeoutMs) {
        return "PRAGMA busy_timeout=" + Math.max(0, timeoutMs) + ";";
    }

    // Core 3-table DDL + 3 composite indexes (exact match with iOS 2-3A ChatMessageStoreSchema.swift)
    static final String SQL_CREATE_CHAT_META =
            "CREATE TABLE IF NOT EXISTS chat_meta ("
                    + "meta_key TEXT PRIMARY KEY, "
                    + "value_json TEXT NOT NULL, "
                    + "updated_at INTEGER NOT NULL"
                    + ");";

    static final String SQL_CREATE_CHAT_CONVERSATIONS =
            "CREATE TABLE IF NOT EXISTS chat_conversations ("
                    + "conv_id TEXT PRIMARY KEY, "
                    + "conv_type TEXT NOT NULL DEFAULT 'private', "
                    + "mode TEXT NOT NULL DEFAULT 'companion', "
                    + "title TEXT NOT NULL DEFAULT '', "
                    + "unread_count INTEGER NOT NULL DEFAULT 0, "
                    + "pinned INTEGER NOT NULL DEFAULT 0, "
                    + "message_count INTEGER NOT NULL DEFAULT 0, "
                    + "last_message_at INTEGER NOT NULL DEFAULT 0, "
                    + "last_seq INTEGER NOT NULL DEFAULT 0, "
                    + "summary_up_to_id TEXT NOT NULL DEFAULT '', "
                    + "summary_updated_at INTEGER NOT NULL DEFAULT 0, "
                    + "sort_order INTEGER NOT NULL DEFAULT 0, "
                    + "created_at INTEGER NOT NULL DEFAULT 0, "
                    + "updated_at INTEGER NOT NULL DEFAULT 0, "
                    + "in_list INTEGER NOT NULL DEFAULT 1, "
                    + "has_messages_bucket INTEGER NOT NULL DEFAULT 1, "
                    + "meta_json TEXT NOT NULL"
                    + ");";

    static final String SQL_CREATE_IDX_CONV_ORDER =
            "CREATE INDEX IF NOT EXISTS idx_chat_conv_order "
                    + "ON chat_conversations(pinned DESC, updated_at DESC, sort_order ASC);";

    static final String SQL_CREATE_CHAT_MESSAGES =
            "CREATE TABLE IF NOT EXISTS chat_messages ("
                    + "conv_id TEXT NOT NULL, "
                    + "msg_id TEXT NOT NULL, "
                    + "seq INTEGER NOT NULL, "
                    + "role TEXT NOT NULL DEFAULT 'user', "
                    + "created_at INTEGER NOT NULL DEFAULT 0, "
                    + "payload_json TEXT NOT NULL, "
                    + "PRIMARY KEY (conv_id, msg_id), "
                    + "FOREIGN KEY (conv_id) REFERENCES chat_conversations(conv_id) ON DELETE CASCADE"
                    + ");";

    static final String SQL_CREATE_IDX_MSG_CONV_SEQ =
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_messages_conv_seq "
                    + "ON chat_messages(conv_id, seq);";

    static final String SQL_CREATE_IDX_MSG_CONV_CREATED =
            "CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_created "
                    + "ON chat_messages(conv_id, created_at, seq);";

    static final List<String> ALL_DDL_STATEMENTS = List.of(
            SQL_CREATE_CHAT_META,
            SQL_CREATE_CHAT_CONVERSATIONS,
            SQL_CREATE_IDX_CONV_ORDER,
            SQL_CREATE_CHAT_MESSAGES,
            SQL_CREATE_IDX_MSG_CONV_SEQ,
            SQL_CREATE_IDX_MSG_CONV_CREATED
    );

    // Reserved chat_meta keys
    static final String META_SCHEMA_VERSION = "schema_version";
    static final String META_STORE_VERSION = "store_version";
    static final String META_ACTIVE_CONV_ID = "active_conversation_id";
    static final String META_STORE_UPDATED_AT = "store_updated_at";
    static final String META_EXTRA_ROOT_JSON = "extra_root_json";
    static final String META_CHARACTER_ORDER_JSON = "character_order_json";
    static final String META_CHAR_PREFIX = "char:";
    static final String META_MIGRATED_SHA256 = "migrated_from_json_sha256";
    static final String META_MIGRATED_AT = "migrated_at";
    static final String META_MIGRATED_SOURCE_BYTES = "migrated_source_bytes";
    static final String META_MIGRATED_CONV_COUNT = "migrated_conversation_count";
    static final String META_MIGRATED_MSG_COUNT = "migrated_message_count";
    static final String META_SQLITE_AUTHORITATIVE = "sqlite_authoritative";

    // Parameterized DML & Queries (zero unparameterized SQL interpolation)
    static final String SQL_META_GET =
            "SELECT value_json FROM chat_meta WHERE meta_key = ?;";
    static final String SQL_META_UPSERT =
            "INSERT INTO chat_meta(meta_key, value_json, updated_at) VALUES(?, ?, ?) "
                    + "ON CONFLICT(meta_key) DO UPDATE SET value_json = excluded.value_json, "
                    + "updated_at = excluded.updated_at;";
    static final String SQL_META_DELETE_KEY =
            "DELETE FROM chat_meta WHERE meta_key = ?;";
    static final String SQL_META_SELECT_CHARS =
            "SELECT meta_key, value_json FROM chat_meta WHERE meta_key LIKE 'char:%';";
    static final String SQL_META_DELETE_ALL_CHARS =
            "DELETE FROM chat_meta WHERE meta_key LIKE 'char:%';";
    static final String SQL_COUNT_CHARS =
            "SELECT COUNT(*) FROM chat_meta WHERE meta_key LIKE 'char:%';";

    static final String SQL_COUNT_CONVS_IN_LIST =
            "SELECT COUNT(*) FROM chat_conversations WHERE in_list = 1;";
    static final String SQL_COUNT_CONVS_ALL =
            "SELECT COUNT(*) FROM chat_conversations;";
    static final String SQL_COUNT_MESSAGES_ALL =
            "SELECT COUNT(*) FROM chat_messages;";
    static final String SQL_COUNT_MESSAGES_FOR_CONV =
            "SELECT COUNT(*) FROM chat_messages WHERE conv_id = ?;";
    static final String SQL_NEXT_SORT_ORDER =
            "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM chat_conversations;";

    static final String SQL_CHECK_CONV_EXISTS =
            "SELECT 1 FROM chat_conversations WHERE conv_id = ?;";
    static final String SQL_SELECT_CONV_ORDER_BUCKET =
            "SELECT sort_order, has_messages_bucket FROM chat_conversations WHERE conv_id = ?;";
    static final String SQL_SELECT_CONV_LAST_SEQ =
            "SELECT last_seq FROM chat_conversations WHERE conv_id = ?;";
    static final String SQL_SELECT_CONV_MSG_COUNT =
            "SELECT message_count FROM chat_conversations WHERE conv_id = ?;";
    static final String SQL_SELECT_CONV_STATS_PREV =
            "SELECT last_seq, updated_at, meta_json FROM chat_conversations WHERE conv_id = ?;";
    static final String SQL_SELECT_FIRST_LISTED_CONV =
            "SELECT conv_id FROM chat_conversations WHERE in_list = 1 ORDER BY sort_order ASC LIMIT 1;";

    static final String SQL_INSERT_CONV_STUB =
            "INSERT INTO chat_conversations("
                    + "conv_id, conv_type, mode, title, unread_count, pinned, "
                    + "message_count, last_message_at, last_seq, summary_up_to_id, "
                    + "summary_updated_at, sort_order, created_at, updated_at, "
                    + "in_list, has_messages_bucket, meta_json"
                    + ") VALUES(?, 'private', 'companion', '', 0, 0, 0, 0, 0, '', 0, ?, ?, ?, 0, 1, ?);";

    static final String SQL_UPDATE_CONV_META =
            "UPDATE chat_conversations SET "
                    + "conv_type = ?, mode = ?, title = ?, unread_count = ?, pinned = ?, "
                    + "summary_up_to_id = ?, summary_updated_at = ?, sort_order = ?, "
                    + "created_at = ?, updated_at = ?, in_list = ?, has_messages_bucket = ?, "
                    + "meta_json = ? WHERE conv_id = ?;";

    static final String SQL_INSERT_CONV_META =
            "INSERT INTO chat_conversations("
                    + "conv_type, mode, title, unread_count, pinned, "
                    + "summary_up_to_id, summary_updated_at, sort_order, "
                    + "created_at, updated_at, in_list, has_messages_bucket, "
                    + "meta_json, conv_id, message_count, last_message_at, last_seq"
                    + ") VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0);";

    static final String SQL_UPDATE_CONV_STATS =
            "UPDATE chat_conversations SET "
                    + "message_count = ?, last_message_at = ?, last_seq = ?, "
                    + "updated_at = ?, has_messages_bucket = 1, meta_json = ? WHERE conv_id = ?;";

    static final String SQL_UPDATE_CONV_SORT_ORDER =
            "UPDATE chat_conversations SET sort_order = ? WHERE conv_id = ?;";
    static final String SQL_DELETE_CONV =
            "DELETE FROM chat_conversations WHERE conv_id = ?;";

    static final String SQL_LIST_CONVS_IN_LIST =
            "SELECT conv_id, conv_type, mode, title, unread_count, pinned, "
                    + "message_count, last_message_at, last_seq, summary_up_to_id, "
                    + "summary_updated_at, updated_at, meta_json "
                    + "FROM chat_conversations WHERE in_list = 1 ORDER BY sort_order ASC, rowid ASC;";

    static final String SQL_EXPORT_CONVS =
            "SELECT conv_id, in_list, has_messages_bucket, meta_json "
                    + "FROM chat_conversations ORDER BY sort_order ASC, rowid ASC;";

    static final String SQL_AGG_CONV_MESSAGES =
            "SELECT COUNT(*), COALESCE(MAX(created_at), 0), COALESCE(MAX(seq), 0) "
                    + "FROM chat_messages WHERE conv_id = ?;";
    static final String SQL_FIND_MSG_SEQ =
            "SELECT seq FROM chat_messages WHERE conv_id = ? AND msg_id = ?;";
    static final String SQL_UPDATE_MSG =
            "UPDATE chat_messages SET role = ?, created_at = ?, payload_json = ? "
                    + "WHERE conv_id = ? AND msg_id = ?;";
    static final String SQL_INSERT_MSG =
            "INSERT INTO chat_messages(conv_id, msg_id, seq, role, created_at, payload_json) "
                    + "VALUES(?, ?, ?, ?, ?, ?);";
    static final String SQL_DELETE_MSG =
            "DELETE FROM chat_messages WHERE conv_id = ? AND msg_id = ?;";
    static final String SQL_CLEAR_CONV_MSGS =
            "DELETE FROM chat_messages WHERE conv_id = ?;";
    static final String SQL_PAGE_LATEST =
            "SELECT seq, payload_json FROM chat_messages "
                    + "WHERE conv_id = ? ORDER BY seq DESC LIMIT ?;";
    static final String SQL_PAGE_BEFORE_SEQ =
            "SELECT seq, payload_json FROM chat_messages "
                    + "WHERE conv_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?;";
    static final String SQL_EXPORT_MSGS =
            "SELECT conv_id, payload_json FROM chat_messages ORDER BY conv_id ASC, seq ASC;";
}
