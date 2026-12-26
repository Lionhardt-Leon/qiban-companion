package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Per-conversation isolated incremental message upsert & delete operations for
 * {@link ChatMessageSqliteStore}. Uses beginTransactionNonExclusive() and marks
 * chat_meta['sqlite_authoritative'] = "1" on every committed write.
 */
final class ChatMessageSqliteMessageOps {
    private ChatMessageSqliteMessageOps() {}

    static ChatMessageStoreModels.UpsertResult upsertMessages(
            ChatMessageSqliteDb dbHelper,
            String rawConvId,
            List<ChatMessageStoreModels.PreparedMessage> messages,
            boolean updateConversationTimestamp,
            long nowMs
    ) throws ChatMessageStoreException {
        String convId = ChatMessageStoreCodec.requireValidId(rawConvId, "convId");
        if (messages == null || messages.isEmpty() || messages.size() > ChatMessageStoreCodec.MAX_UPSERT_BATCH) {
            throw ChatMessageStoreException.invalidPayload(
                    "messages count must be between 1 and " + ChatMessageStoreCodec.MAX_UPSERT_BATCH
            );
        }
        SQLiteDatabase db = dbHelper.ensureOpen();
        db.beginTransactionNonExclusive();
        try {
            ChatMessageSqliteRowHelper.ensureConversationStub(dbHelper, db, convId, nowMs);
            long nextSeq = dbHelper.queryLong(db, ChatMessageSqlSchema.SQL_SELECT_CONV_LAST_SEQ, convId);
            int inserted = 0;
            int updated = 0;
            Map<String, Long> seqs = new LinkedHashMap<>();
            try (SQLiteStatement updStmt = db.compileStatement(ChatMessageSqlSchema.SQL_UPDATE_MSG);
                 SQLiteStatement insStmt = db.compileStatement(ChatMessageSqlSchema.SQL_INSERT_MSG)) {
                for (ChatMessageStoreModels.PreparedMessage item : messages) {
                    Long existingSeq = findMessageSeq(db, convId, item.id());
                    if (existingSeq != null) {
                        updStmt.clearBindings();
                        updStmt.bindString(1, item.role());
                        updStmt.bindLong(2, item.createdAt());
                        updStmt.bindString(3, item.payloadJson());
                        updStmt.bindString(4, convId);
                        updStmt.bindString(5, item.id());
                        updStmt.executeUpdateDelete();
                        updated++;
                        seqs.put(item.id(), existingSeq);
                    } else {
                        nextSeq++;
                        insStmt.clearBindings();
                        insStmt.bindString(1, convId);
                        insStmt.bindString(2, item.id());
                        insStmt.bindLong(3, nextSeq);
                        insStmt.bindString(4, item.role());
                        insStmt.bindLong(5, item.createdAt());
                        insStmt.bindString(6, item.payloadJson());
                        insStmt.executeInsert();
                        inserted++;
                        seqs.put(item.id(), nextSeq);
                    }
                }
            }
            ChatMessageSqliteRowHelper.ConversationStats stats =
                    ChatMessageSqliteRowHelper.recalcConversationStats(
                            db, convId, nextSeq, updateConversationTimestamp
                    );
            dbHelper.metaSet(db, ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(nowMs), nowMs);
            dbHelper.metaSet(db, ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1", nowMs);
            db.setTransactionSuccessful();
            return new ChatMessageStoreModels.UpsertResult(
                    convId, inserted + updated, inserted, updated, stats.count(), stats.lastSeq(), seqs
            );
        } catch (ChatMessageStoreException cse) {
            throw cse;
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        } finally {
            db.endTransaction();
        }
    }

    static ChatMessageStoreModels.DeleteResult deleteMessages(
            ChatMessageSqliteDb dbHelper,
            String rawConvId,
            List<String> msgIds,
            boolean clearConversation,
            boolean deleteConversation,
            long nowMs
    ) throws ChatMessageStoreException {
        String convId = ChatMessageStoreCodec.requireValidId(rawConvId, "convId");
        List<String> cleanIds = new ArrayList<>();
        if (msgIds != null) {
            for (String raw : msgIds) {
                if (cleanIds.size() >= ChatMessageStoreCodec.MAX_DELETE_BATCH) {
                    break;
                }
                String t = raw == null ? "" : raw.trim();
                if (!t.isEmpty()) {
                    cleanIds.add(t);
                }
            }
        }
        if (!deleteConversation && !clearConversation && cleanIds.isEmpty()) {
            throw ChatMessageStoreException.invalidPayload(
                    "msgIds, clearConversation, or deleteConversation is required"
            );
        }
        SQLiteDatabase db = dbHelper.ensureOpen();
        db.beginTransactionNonExclusive();
        try {
            int deleted = 0;
            boolean convDeleted = false;
            int remainingCount = 0;
            if (deleteConversation) {
                deleted = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_MESSAGES_FOR_CONV, convId);
                try (SQLiteStatement delConv = db.compileStatement(ChatMessageSqlSchema.SQL_DELETE_CONV)) {
                    delConv.bindString(1, convId);
                    convDeleted = delConv.executeUpdateDelete() > 0;
                }
                String activeId = ChatMessageStoreCodec.decodeJsonString(
                        dbHelper.metaGet(db, ChatMessageSqlSchema.META_ACTIVE_CONV_ID)
                );
                if (convId.equals(activeId)) {
                    String fallbackId = dbHelper.queryFirstString(
                            db, ChatMessageSqlSchema.SQL_SELECT_FIRST_LISTED_CONV);
                    dbHelper.metaSet(
                            db,
                            ChatMessageSqlSchema.META_ACTIVE_CONV_ID,
                            ChatMessageStoreCodec.encodeJsonString(fallbackId),
                            nowMs
                    );
                }
            } else if (clearConversation) {
                try (SQLiteStatement clr = db.compileStatement(ChatMessageSqlSchema.SQL_CLEAR_CONV_MSGS)) {
                    clr.bindString(1, convId);
                    deleted = clr.executeUpdateDelete();
                }
                remainingCount = ChatMessageSqliteRowHelper.recalcConversationStats(
                        db, convId, null, false).count();
            } else {
                try (SQLiteStatement delMsg = db.compileStatement(ChatMessageSqlSchema.SQL_DELETE_MSG)) {
                    for (String mid : cleanIds) {
                        delMsg.clearBindings();
                        delMsg.bindString(1, convId);
                        delMsg.bindString(2, mid);
                        deleted += delMsg.executeUpdateDelete();
                    }
                }
                remainingCount = ChatMessageSqliteRowHelper.recalcConversationStats(
                        db, convId, null, false).count();
            }
            dbHelper.metaSet(db, ChatMessageSqlSchema.META_STORE_UPDATED_AT, String.valueOf(nowMs), nowMs);
            dbHelper.metaSet(db, ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE, "1", nowMs);
            db.setTransactionSuccessful();
            return new ChatMessageStoreModels.DeleteResult(
                    convId, deleted, clearConversation || deleteConversation, convDeleted, remainingCount
            );
        } catch (ChatMessageStoreException cse) {
            throw cse;
        } catch (Throwable err) {
            throw ChatMessageStoreException.sqliteFailure(err.getMessage());
        } finally {
            db.endTransaction();
        }
    }

    private static Long findMessageSeq(SQLiteDatabase db, String convId, String msgId) {
        try (Cursor c = db.rawQuery(ChatMessageSqlSchema.SQL_FIND_MSG_SEQ, new String[] {convId, msgId})) {
            if (c != null && c.moveToFirst()) {
                return c.getLong(0);
            }
        }
        return null;
    }
}
