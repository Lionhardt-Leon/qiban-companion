package com.qiban.companion;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Android SQLite WAL implementation of {@link ChatMessageStoreOps} backed by
 * {@link ChatMessageSqliteDb}. Strictly enforces no-disk-on-read when DB is absent.
 */
final class ChatMessageSqliteStore implements ChatMessageStoreOps {
    private final ChatMessageSqliteDb dbHelper;

    ChatMessageSqliteStore(File dbFile) {
        this.dbHelper = new ChatMessageSqliteDb(dbFile);
    }

    @Override
    public boolean databaseExists() {
        return dbHelper.hasExistingDatabase();
    }

    @Override
    public long walBytes() {
        return dbHelper.walBytes();
    }

    @Override
    public ChatMessageStoreModels.StoreMetrics metrics() {
        if (!dbHelper.hasExistingDatabase()) {
            return ChatMessageStoreModels.StoreMetrics.notExists();
        }
        try {
            SQLiteDatabase db = dbHelper.ensureOpen();
            Integer schemaVerObj = ChatMessageStoreCodec.extractInt(
                    dbHelper.metaGet(db, ChatMessageSqlSchema.META_SCHEMA_VERSION)
            );
            int schemaVer = schemaVerObj == null ? ChatMessageStoreCodec.SCHEMA_VERSION : schemaVerObj;
            int convCount = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CONVS_IN_LIST);
            int msgCount = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_MESSAGES_ALL);
            int charCount = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_COUNT_CHARS);
            String sha = ChatMessageStoreCodec.decodeJsonString(
                    dbHelper.metaGet(db, ChatMessageSqlSchema.META_MIGRATED_SHA256)
            );
            String migratedAt = ChatMessageStoreCodec.decodeJsonString(
                    dbHelper.metaGet(db, ChatMessageSqlSchema.META_MIGRATED_AT)
            );
            boolean auth = ChatMessageStoreCodec.isAuthoritativeFlag(
                    dbHelper.metaGet(db, ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE)
            );
            return new ChatMessageStoreModels.StoreMetrics(
                    true,
                    schemaVer,
                    dbHelper.dbBytes(),
                    dbHelper.walBytes(),
                    dbHelper.shmBytes(),
                    convCount,
                    msgCount,
                    charCount,
                    sha != null && !sha.isEmpty(),
                    migratedAt,
                    sha,
                    auth
            );
        } catch (Throwable ignored) {
            return new ChatMessageStoreModels.StoreMetrics(
                    dbHelper.hasExistingDatabase(),
                    ChatMessageStoreCodec.SCHEMA_VERSION,
                    dbHelper.dbBytes(),
                    dbHelper.walBytes(),
                    dbHelper.shmBytes(),
                    0,
                    0,
                    0,
                    false,
                    null,
                    null,
                    false
            );
        }
    }

    @Override
    public JSONObject bootstrap(int recentLimit, boolean activeOnly, List<String> convIds)
            throws ChatMessageStoreException {
        int clampedLimit = Math.max(0, Math.min(500, recentLimit));
        if (!dbHelper.hasExistingDatabase()) {
            return ChatMessageStoreCodec.emptyBootstrapResponse();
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
        String activeRaw = ChatMessageStoreCodec.decodeJsonString(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_ACTIVE_CONV_ID)
        );
        String activeId = activeRaw == null ? "" : activeRaw;
        Long updatedObj = ChatMessageStoreCodec.extractLong(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_STORE_UPDATED_AT)
        );
        long updatedAt = updatedObj == null ? 0L : updatedObj;
        String migratedSha = ChatMessageStoreCodec.decodeJsonString(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_MIGRATED_SHA256)
        );
        JSONObject extra = ChatMessageStoreCodec.decodeJsonObject(
                dbHelper.metaGet(db, ChatMessageSqlSchema.META_EXTRA_ROOT_JSON)
        );
        if (extra == null) {
            extra = new JSONObject();
        }
        JSONArray characters = ChatMessageSqliteRowHelper.loadCharacters(dbHelper, db);

        JSONArray conversations = new JSONArray();
        JSONArray convIndex = new JSONArray();
        List<String> listedIds = new ArrayList<>();
        try (Cursor c = db.rawQuery(ChatMessageSqlSchema.SQL_LIST_CONVS_IN_LIST, null)) {
            while (c != null && c.moveToNext()) {
                String cid = ChatMessageSqliteDb.safeText(c, 0);
                listedIds.add(cid);
                ChatMessageStoreModels.ConversationIndexRow row = new ChatMessageStoreModels.ConversationIndexRow(
                        cid,
                        ChatMessageSqliteDb.safeText(c, 1),
                        ChatMessageSqliteDb.safeText(c, 2),
                        ChatMessageSqliteDb.safeText(c, 3),
                        c.getInt(4),
                        c.getInt(5) != 0,
                        c.getInt(6),
                        c.getLong(7),
                        c.getLong(8),
                        ChatMessageSqliteDb.safeText(c, 9),
                        c.getLong(10),
                        c.getLong(11)
                );
                convIndex.put(row.toJson());
                JSONObject metaObj = ChatMessageStoreCodec.decodeJsonObject(ChatMessageSqliteDb.safeText(c, 12));
                if (metaObj != null) {
                    conversations.put(metaObj);
                }
            }
        }

        List<String> targetIds;
        if (convIds != null && !convIds.isEmpty()) {
            targetIds = convIds;
        } else if (activeOnly) {
            String picked = !activeId.isEmpty() ? activeId : (listedIds.isEmpty() ? "" : listedIds.get(0));
            targetIds = picked.isEmpty() ? List.of() : List.of(picked);
        } else {
            targetIds = listedIds;
        }

        JSONObject messagesMap = new JSONObject();
        JSONObject windowsMap = new JSONObject();
        try {
            if (clampedLimit > 0) {
                for (String cid : targetIds) {
                    JSONObject page = fetchMessagesPageOpen(db, cid, null, clampedLimit);
                    messagesMap.put(cid, page.optJSONArray("messages"));
                    windowsMap.put(cid, new JSONObject()
                            .put("oldestSeq", page.opt("oldestSeq"))
                            .put("newestSeq", page.opt("newestSeq"))
                            .put("nextBeforeSeq", page.opt("nextBeforeSeq"))
                            .put("hasMore", page.optBoolean("hasMore", false))
                            .put("totalCount", page.optInt("totalCount", 0)));
                }
            }
            return new JSONObject()
                    .put("ok", true)
                    .put("schemaVersion", schemaVer)
                    .put("migrated", migratedSha != null && !migratedSha.isEmpty())
                    .put("version", storeVer)
                    .put("activeConversationId", activeId)
                    .put("updatedAt", updatedAt)
                    .put("characters", characters)
                    .put("conversations", conversations)
                    .put("conversationIndex", convIndex)
                    .put("messages", messagesMap)
                    .put("messageWindows", windowsMap)
                    .put("extra", extra);
        } catch (JSONException e) {
            throw ChatMessageStoreException.sqliteFailure(e.getMessage());
        }
    }

    @Override
    public JSONObject fetchMessagesPage(String rawConvId, Long beforeSeq, int limit)
            throws ChatMessageStoreException {
        String convId = ChatMessageStoreCodec.requireValidId(rawConvId, "convId");
        if (!dbHelper.hasExistingDatabase()) {
            return ChatMessageStoreCodec.emptyPageResponse(convId);
        }
        return fetchMessagesPageOpen(dbHelper.ensureOpen(), convId, beforeSeq, limit);
    }

    private JSONObject fetchMessagesPageOpen(SQLiteDatabase db, String convId, Long beforeSeq, int limit)
            throws ChatMessageStoreException {
        int clampedLimit = Math.max(1, Math.min(200, limit));
        int totalCount = dbHelper.queryInt(db, ChatMessageSqlSchema.SQL_SELECT_CONV_MSG_COUNT, convId);
        boolean hasCursor = beforeSeq != null && beforeSeq > 0L;
        String sql = hasCursor ? ChatMessageSqlSchema.SQL_PAGE_BEFORE_SEQ : ChatMessageSqlSchema.SQL_PAGE_LATEST;
        String[] args = hasCursor
                ? new String[] {convId, String.valueOf(beforeSeq), String.valueOf(clampedLimit + 1)}
                : new String[] {convId, String.valueOf(clampedLimit + 1)};

        List<Long> seqs = new ArrayList<>(clampedLimit + 1);
        List<JSONObject> payloads = new ArrayList<>(clampedLimit + 1);
        try (Cursor c = db.rawQuery(sql, args)) {
            while (c != null && c.moveToNext()) {
                seqs.add(c.getLong(0));
                JSONObject obj = ChatMessageStoreCodec.decodeJsonObject(ChatMessageSqliteDb.safeText(c, 1));
                payloads.add(obj != null ? obj : new JSONObject());
            }
        }
        boolean hasMore = seqs.size() > clampedLimit;
        if (hasMore) {
            seqs.remove(seqs.size() - 1);
            payloads.remove(payloads.size() - 1);
        }
        Collections.reverse(seqs);
        Collections.reverse(payloads);

        JSONArray msgsOut = new JSONArray();
        for (JSONObject p : payloads) {
            msgsOut.put(p);
        }
        Object oldest = seqs.isEmpty() ? JSONObject.NULL : seqs.get(0);
        Object newest = seqs.isEmpty() ? JSONObject.NULL : seqs.get(seqs.size() - 1);
        try {
            return new JSONObject()
                    .put("ok", true)
                    .put("convId", convId)
                    .put("messages", msgsOut)
                    .put("oldestSeq", oldest)
                    .put("newestSeq", newest)
                    .put("nextBeforeSeq", oldest)
                    .put("hasMore", hasMore)
                    .put("totalCount", totalCount);
        } catch (JSONException e) {
            throw ChatMessageStoreException.sqliteFailure(e.getMessage());
        }
    }

    @Override
    public ChatMessageStoreModels.UpsertResult upsertMessages(
            String convId,
            List<ChatMessageStoreModels.PreparedMessage> messages,
            boolean updateConversationTimestamp,
            long nowMs
    ) throws ChatMessageStoreException {
        return ChatMessageSqliteMessageOps.upsertMessages(
                dbHelper, convId, messages, updateConversationTimestamp, nowMs
        );
    }

    @Override
    public ChatMessageStoreModels.DeleteResult deleteMessages(
            String convId,
            List<String> msgIds,
            boolean clearConversation,
            boolean deleteConversation,
            long nowMs
    ) throws ChatMessageStoreException {
        return ChatMessageSqliteMessageOps.deleteMessages(
                dbHelper, convId, msgIds, clearConversation, deleteConversation, nowMs
        );
    }

    @Override
    public ChatMessageStoreModels.MetaPatchResult patchMeta(JSONObject patch, long nowMs)
            throws ChatMessageStoreException {
        return ChatMessageSqliteMetaOps.patchMeta(dbHelper, patch, nowMs);
    }

    @Override
    public ChatMessageStoreModels.MigrationResult importLegacyStoreAtomically(
            JSONObject root,
            String sourceSha256,
            int sourceBytes,
            boolean force,
            long nowMs
    ) throws ChatMessageStoreException {
        return ChatMessageSqliteImportOps.importLegacyStoreAtomically(
                dbHelper, root, sourceSha256, sourceBytes, force, nowMs
        );
    }

    @Override
    public JSONObject exportLegacyStoreObject() throws ChatMessageStoreException {
        return ChatMessageSqliteExportOps.exportLegacyStoreObject(dbHelper);
    }

    @Override
    public ChatMessageStoreBackupModels.BackupMetaAndCharacters readBackupMetaAndCharacters()
            throws ChatMessageStoreException {
        return ChatMessageSqliteBackupExportOps.readBackupMetaAndCharacters(dbHelper);
    }

    @Override
    public List<ChatMessageStoreBackupModels.BackupConversationRow> readBackupConversations()
            throws ChatMessageStoreException {
        return ChatMessageSqliteBackupExportOps.readBackupConversations(dbHelper);
    }

    @Override
    public List<ChatMessageStoreBackupModels.BackupMessageRow> readBackupMessageBatch(
            String afterConvId,
            long afterSeq,
            int limit
    ) throws ChatMessageStoreException {
        return ChatMessageSqliteBackupExportOps.readBackupMessageBatch(dbHelper, afterConvId, afterSeq, limit);
    }

    @Override
    public UnifiedMemoryWalPolicy.CheckpointResult runCheckpoint(
            UnifiedMemoryWalPolicy.Mode mode,
            boolean onMainThread
    ) {
        return dbHelper.runCheckpoint(mode, onMainThread);
    }

    @Override
    public void closeDatabase() {
        dbHelper.closeDatabase();
    }
}
