package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONObject;

/**
 * Android SQLite backup cursor exporter for {@link ChatMessageSqliteStore}.
 * Uses {@code idx_chat_messages_conv_seq} keyset pagination ({@code ORDER BY conv_id ASC, seq ASC LIMIT ?})
 * so message export runs in O(batch) memory (200 rows per call) without holding locks across compression.
 */
final class ChatMessageSqliteBackupExportOps {
    private static final String SQL_EXPORT_CONVS_WITH_ORDER =
            "SELECT conv_id, in_list, has_messages_bucket, sort_order, meta_json "
                    + "FROM chat_conversations ORDER BY sort_order ASC, rowid ASC;";

    private static final String SQL_EXPORT_MSGS_FIRST_BATCH =
            "SELECT conv_id, msg_id, seq, role, created_at, payload_json "
                    + "FROM chat_messages ORDER BY conv_id ASC, seq ASC LIMIT ?;";

    private static final String SQL_EXPORT_MSGS_AFTER_CURSOR =
            "SELECT conv_id, msg_id, seq, role, created_at, payload_json "
                    + "FROM chat_messages "
                    + "WHERE (conv_id > ?) OR (conv_id = ? AND seq > ?) "
                    + "ORDER BY conv_id ASC, seq ASC LIMIT ?;";

    private ChatMessageSqliteBackupExportOps() {}

    static ChatMessageStoreBackupModels.BackupMetaAndCharacters readBackupMetaAndCharacters(
            ChatMessageSqliteDb dbHelper
    ) throws ChatMessageStoreException {
        if (!dbHelper.hasExistingDatabase()) {
            return new ChatMessageStoreBackupModels.BackupMetaAndCharacters(
                    ChatMessageStoreBackupModels.BackupMeta.empty(),
                    Collections.emptyList()
            );
        }
        SQLiteDatabase db = dbHelper.ensureOpen();
        Integer schemaVerObj = ChatMessageStoreCodec.extractInt(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_SCHEMA_VERSION)
        );
        int schemaVer = schemaVerObj == null ? ChatMessageStoreCodec.SCHEMA_VERSION : schemaVerObj;
        Integer storeVerObj = ChatMessageStoreCodec.extractInt(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_STORE_VERSION)
        );
        int storeVer = storeVerObj == null ? 1 : storeVerObj;
        String activeId = ChatMessageStoreCodec.decodeJsonString(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_ACTIVE_CONV_ID)
        );
        Long updatedObj = ChatMessageStoreCodec.extractLong(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_STORE_UPDATED_AT)
        );
        long storeUpdatedAt = updatedObj == null ? 0L : updatedObj;
        String extraRoot = dbHelper.metaGet(db, ChatMessageSqlSchema.META_EXTRA_ROOT_JSON);
        if (extraRoot == null || extraRoot.isEmpty()) {
            extraRoot = "{}";
        }
        String migratedSha = ChatMessageStoreCodec.decodeJsonString(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_MIGRATED_SHA256)
        );
        boolean authoritative = ChatMessageStoreCodec.isAuthoritativeFlag(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE)
        );
        int convCount = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CONVS_IN_LIST);
        int msgCount = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_MESSAGES_ALL);

        Map<String, String> byKey = new LinkedHashMap<>();
        try (Cursor c = db.rawQuery(ChatMessageSqlSchema.SQL_META_SELECT_CHARS, null)) {
            while (c != null && c.moveToNext()) {
                String key = ChatMessageSqliteDb.safeText(c, 0);
                if (key.startsWith(ChatMessageSqlSchema.META_CHAR_PREFIX)) {
                    byKey.put(
                            key.substring(ChatMessageSqlSchema.META_CHAR_PREFIX.length()),
                            ChatMessageSqliteDb.safeText(c, 1)
                    );
                }
            }
        }
        List<String> orderedKeys = new ArrayList<>(byKey.size());
        List<byte[]> charLines = new ArrayList<>(byKey.size());
        Set<String> seen = new LinkedHashSet<>();
        List<String> declaredOrder = ChatMessageStoreCodec.decodeStringList(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON)
        );
        for (String cid : declaredOrder) {
            String raw = byKey.get(cid);
            if (raw != null && seen.add(cid)) {
                orderedKeys.add(cid);
                charLines.add(toSingleLineUtf8(raw));
            }
        }
        List<String> remaining = new ArrayList<>(byKey.keySet());
        Collections.sort(remaining);
        for (String key : remaining) {
            if (!seen.contains(key)) {
                orderedKeys.add(key);
                charLines.add(toSingleLineUtf8(byKey.get(key)));
            }
        }

        ChatMessageStoreBackupModels.BackupMeta meta = new ChatMessageStoreBackupModels.BackupMeta(
                true,
                authoritative,
                migratedSha != null && !migratedSha.isEmpty(),
                schemaVer,
                storeVer,
                activeId == null ? "" : activeId,
                storeUpdatedAt,
                extraRoot,
                orderedKeys,
                convCount,
                msgCount,
                orderedKeys.size()
        );
        return new ChatMessageStoreBackupModels.BackupMetaAndCharacters(meta, charLines);
    }

    static List<ChatMessageStoreBackupModels.BackupConversationRow> readBackupConversations(
            ChatMessageSqliteDb dbHelper
    ) throws ChatMessageStoreException {
        if (!dbHelper.hasExistingDatabase()) {
            return Collections.emptyList();
        }
        SQLiteDatabase db = dbHelper.ensureOpen();
        List<ChatMessageStoreBackupModels.BackupConversationRow> rows = new ArrayList<>();
        try (Cursor c = db.rawQuery(SQL_EXPORT_CONVS_WITH_ORDER, null)) {
            while (c != null && c.moveToNext()) {
                rows.add(new ChatMessageStoreBackupModels.BackupConversationRow(
                        ChatMessageSqliteDb.safeText(c, 0),
                        c.getInt(1) != 0,
                        c.getInt(2) != 0,
                        c.getInt(3),
                        ChatMessageSqliteDb.safeText(c, 4)
                ));
            }
        }
        return rows;
    }

    static List<ChatMessageStoreBackupModels.BackupMessageRow> readBackupMessageBatch(
            ChatMessageSqliteDb dbHelper,
            String afterConvId,
            long afterSeq,
            int limit
    ) throws ChatMessageStoreException {
        if (!dbHelper.hasExistingDatabase()) {
            return Collections.emptyList();
        }
        int clamped = Math.max(1, Math.min(1_000, limit));
        SQLiteDatabase db = dbHelper.ensureOpen();
        String sql = afterConvId == null ? SQL_EXPORT_MSGS_FIRST_BATCH : SQL_EXPORT_MSGS_AFTER_CURSOR;
        String[] args = afterConvId == null
                ? new String[] {String.valueOf(clamped)}
                : new String[] {afterConvId, afterConvId, String.valueOf(afterSeq), String.valueOf(clamped)};

        List<ChatMessageStoreBackupModels.BackupMessageRow> rows = new ArrayList<>(clamped);
        try (Cursor c = db.rawQuery(sql, args)) {
            while (c != null && c.moveToNext()) {
                rows.add(new ChatMessageStoreBackupModels.BackupMessageRow(
                        ChatMessageSqliteDb.safeText(c, 0),
                        ChatMessageSqliteDb.safeText(c, 1),
                        c.getLong(2),
                        ChatMessageSqliteDb.safeText(c, 3),
                        c.getLong(4),
                        ChatMessageSqliteDb.safeText(c, 5)
                ));
            }
        }
        return rows;
    }

    private static byte[] toSingleLineUtf8(String raw) throws ChatMessageStoreException {
        String single = raw == null ? "{}" : raw;
        if (single.indexOf('\n') >= 0 || single.indexOf('\r') >= 0) {
            JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(single);
            if (obj != null) {
                single = ChatMessageStoreCodec.encodeCanonicalJson(obj);
            }
        }
        return (single + "\n").getBytes(StandardCharsets.UTF_8);
    }
}
