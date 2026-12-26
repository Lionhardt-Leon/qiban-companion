package com.qiban.companion;

import java.util.List;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) storage SPI for ChatMessageStore.
 * Implemented in production by ChatMessageSqliteStore (Android SQLite WAL) and in pure-JVM
 * unit tests by FakeChatMessageStoreOps.
 */
interface ChatMessageStoreOps {
    @FunctionalInterface
    interface OffMainObserver {
        void onOperation(String op, boolean onMainThread, String threadName);
    }

    boolean databaseExists();

    ChatMessageStoreModels.StoreMetrics metrics();

    long walBytes();

    JSONObject bootstrap(int recentLimit, boolean activeOnly, List<String> convIds)
            throws ChatMessageStoreException;

    JSONObject fetchMessagesPage(String convId, Long beforeSeq, int limit)
            throws ChatMessageStoreException;

    ChatMessageStoreModels.UpsertResult upsertMessages(
            String convId,
            List<ChatMessageStoreModels.PreparedMessage> messages,
            boolean updateConversationTimestamp,
            long nowMs
    ) throws ChatMessageStoreException;

    ChatMessageStoreModels.DeleteResult deleteMessages(
            String convId,
            List<String> msgIds,
            boolean clearConversation,
            boolean deleteConversation,
            long nowMs
    ) throws ChatMessageStoreException;

    ChatMessageStoreModels.MetaPatchResult patchMeta(JSONObject patch, long nowMs)
            throws ChatMessageStoreException;

    ChatMessageStoreModels.MigrationResult importLegacyStoreAtomically(
            JSONObject root,
            String sourceSha256,
            int sourceBytes,
            boolean force,
            long nowMs
    ) throws ChatMessageStoreException;

    JSONObject exportLegacyStoreObject()
            throws ChatMessageStoreException;

    ChatMessageStoreBackupModels.BackupMetaAndCharacters readBackupMetaAndCharacters()
            throws ChatMessageStoreException;

    List<ChatMessageStoreBackupModels.BackupConversationRow> readBackupConversations()
            throws ChatMessageStoreException;

    List<ChatMessageStoreBackupModels.BackupMessageRow> readBackupMessageBatch(
            String afterConvId,
            long afterSeq,
            int limit
    ) throws ChatMessageStoreException;

    UnifiedMemoryWalPolicy.CheckpointResult runCheckpoint(
            UnifiedMemoryWalPolicy.Mode mode,
            boolean onMainThread
    );

    void closeDatabase();
}
