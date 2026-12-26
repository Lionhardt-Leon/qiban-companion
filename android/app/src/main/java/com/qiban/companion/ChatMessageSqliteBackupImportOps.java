package com.qiban.companion;

import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.io.File;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;

/**
 * Android SQLite single-transaction streaming JSONL importer for {@code .qbackup} v2 recovery.
 * Builds a brand-new staged {@code chat-store.sqlite3} inside {@code storage-<uuid>/},
 * marks {@code sqlite_authoritative = "1"}, runs {@code TRUNCATE} checkpoint, closes the
 * handle synchronously, and deletes {@code -wal}/{@code -shm} before generation activation.
 */
final class ChatMessageSqliteBackupImportOps {
    private static final String SQL_UPDATE_CONV_AGG =
            "UPDATE chat_conversations SET message_count = ?, last_message_at = ?, last_seq = ? "
                    + "WHERE conv_id = ?;";

    private static final class ConvAgg {
        int count = 0;
        long maxCreated = 0L;
        long maxSeq = 0L;
    }

    private ChatMessageSqliteBackupImportOps() {}

    static ChatMessageStoreBackupModels.BackupImportCounts buildStagedDatabaseFromBackupJsonl(
            File stagedDbFile,
            byte[] metaBytes,
            File charactersJsonl,
            File conversationsJsonl,
            File messagesJsonl
    ) throws Exception {
        ChatMessageBackupJsonlCodec.ParsedMeta meta = ChatMessageBackupJsonlCodec.parseMeta(metaBytes);
        ChatMessageSqliteDb dbHelper = new ChatMessageSqliteDb(stagedDbFile);
        long nowMs = System.currentTimeMillis();

        try {
            SQLiteDatabase db = dbHelper.ensureOpen();
            db.beginTransactionNonExclusive();
            int charCount;
            int[] convCounts = new int[2]; // [0]=listedCount, [1]=bucketCount
            int[] msgCountBox = new int[1];
            try {
                db.execSQL("DELETE FROM chat_messages;");
                db.execSQL("DELETE FROM chat_conversations;");
                db.execSQL("DELETE FROM chat_meta;");

                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_SCHEMA_VERSION,
                        String.valueOf(ChatMessageStoreCodec.SCHEMA_VERSION),
                        nowMs
                );
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_STORE_VERSION,
                        String.valueOf(meta.storeVersion()),
                        nowMs
                );
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                        ChatMessageStoreCodec.encodeJsonString(meta.activeConversationId()),
                        nowMs
                );
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_STORE_UPDATED_AT,
                        String.valueOf(meta.storeUpdatedAt()),
                        nowMs
                );
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_EXTRA_ROOT_JSON,
                        meta.extraRootJson(),
                        nowMs
                );

                List<String> actualOrder = ChatMessageBackupJsonlCodec.streamCharacters(
                        charactersJsonl,
                        meta.declaredCharacterOrder(),
                        (keyId, canonicalJson) -> dbHelper.metaSet(
                                db, ChatMessageSqlSchema.META_CHAR_PREFIX + keyId, canonicalJson, nowMs
                        )
                );
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_CHARACTER_ORDER_JSON,
                        ChatMessageStoreCodec.encodeCanonicalJson(new JSONArray(actualOrder)),
                        nowMs
                );
                charCount = actualOrder.size();

                Set<String> knownConvIds = new HashSet<>();
                ChatMessageBackupJsonlCodec.streamConversations(
                        conversationsJsonl,
                        (convId, metaDict, sortOrder, inList, hasBucket) -> {
                            ChatMessageSqliteRowHelper.upsertConversationMeta(
                                    dbHelper, db, metaDict, sortOrder, inList, hasBucket, nowMs
                            );
                            knownConvIds.add(convId);
                            convCounts[1]++;
                            if (inList) {
                                convCounts[0]++;
                            }
                        }
                );

                Map<String, ConvAgg> aggByConv = new HashMap<>();
                try (SQLiteStatement insMsg = db.compileStatement(ChatMessageSqlSchema.SQL_INSERT_MSG)) {
                    ChatMessageBackupJsonlCodec.streamMessages(
                            messagesJsonl,
                            (convId, msgId, seq, role, createdAt, payloadJson) -> {
                                if (knownConvIds.add(convId)) {
                                    ChatMessageSqliteRowHelper.ensureConversationStub(dbHelper, db, convId, nowMs);
                                    convCounts[1]++;
                                }
                                insMsg.clearBindings();
                                insMsg.bindString(1, convId);
                                insMsg.bindString(2, msgId);
                                insMsg.bindLong(3, seq);
                                insMsg.bindString(4, role);
                                insMsg.bindLong(5, createdAt);
                                insMsg.bindString(6, payloadJson);
                                insMsg.executeInsert();

                                ConvAgg agg = aggByConv.computeIfAbsent(convId, k -> new ConvAgg());
                                agg.count++;
                                if (createdAt > agg.maxCreated) {
                                    agg.maxCreated = createdAt;
                                }
                                if (seq > agg.maxSeq) {
                                    agg.maxSeq = seq;
                                }
                                msgCountBox[0]++;
                            }
                    );
                }

                try (SQLiteStatement updAgg = db.compileStatement(SQL_UPDATE_CONV_AGG)) {
                    for (Map.Entry<String, ConvAgg> e : aggByConv.entrySet()) {
                        ConvAgg agg = e.getValue();
                        updAgg.clearBindings();
                        updAgg.bindLong(1, agg.count);
                        updAgg.bindLong(2, agg.maxCreated);
                        updAgg.bindLong(3, agg.maxSeq);
                        updAgg.bindString(4, e.getKey());
                        updAgg.executeUpdateDelete();
                    }
                }

                dbHelper.metaSet(db, ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1", nowMs);
                dbHelper.metaSet(
                        db,
                        ChatMessageSqlSchema.META_MIGRATED_AT,
                        ChatMessageStoreCodec.encodeJsonString(UnifiedMemoryWalPolicy.isoNow()),
                        nowMs
                );
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }

            // Compact WAL directly into staged chat-store.sqlite3 and close handle synchronously.
            dbHelper.runCheckpoint(UnifiedMemoryWalPolicy.Mode.TRUNCATE, false);
            dbHelper.closeDatabase();
            new File(stagedDbFile.getPath() + "-wal").delete();
            new File(stagedDbFile.getPath() + "-shm").delete();

            return new ChatMessageStoreBackupModels.BackupImportCounts(
                    charCount,
                    convCounts[0],
                    convCounts[1],
                    msgCountBox[0]
            );
        } finally {
            dbHelper.closeDatabase();
        }
    }
}
