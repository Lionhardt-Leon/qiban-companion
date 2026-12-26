package com.qiban.companion;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) faithful in-memory test double for {@link ChatMessageStoreOps}.
 * Enforces no-disk-on-read, FK cascade, sqlite_authoritative="1", atomic import rollback,
 * WAL size simulation, and SQLITE_BUSY checkpoint degradation.
 */
final class FakeChatMessageStoreOps implements ChatMessageStoreOps {
    static final class ConvRow {
        String convId;
        String convType = "private";
        String mode = "companion";
        String title = "";
        int unreadCount = 0;
        int pinned = 0;
        int messageCount = 0;
        long lastMessageAt = 0L;
        long lastSeq = 0L;
        String summaryUpToId = "";
        long summaryUpdatedAt = 0L;
        int sortOrder = 0;
        long createdAt = 0L;
        long updatedAt = 0L;
        boolean inList = true;
        boolean hasMessagesBucket = true;
        String metaJson = "{}";

        ConvRow copy() {
            ConvRow c = new ConvRow();
            c.convId = convId;
            c.convType = convType;
            c.mode = mode;
            c.title = title;
            c.unreadCount = unreadCount;
            c.pinned = pinned;
            c.messageCount = messageCount;
            c.lastMessageAt = lastMessageAt;
            c.lastSeq = lastSeq;
            c.summaryUpToId = summaryUpToId;
            c.summaryUpdatedAt = summaryUpdatedAt;
            c.sortOrder = sortOrder;
            c.createdAt = createdAt;
            c.updatedAt = updatedAt;
            c.inList = inList;
            c.hasMessagesBucket = hasMessagesBucket;
            c.metaJson = metaJson;
            return c;
        }
    }

    static final class MsgRow {
        final String msgId;
        final long seq;
        String role;
        long createdAt;
        String payloadJson;

        MsgRow(String msgId, long seq, String role, long createdAt, String payloadJson) {
            this.msgId = msgId;
            this.seq = seq;
            this.role = role;
            this.createdAt = createdAt;
            this.payloadJson = payloadJson;
        }

        MsgRow copy() {
            return new MsgRow(msgId, seq, role, createdAt, payloadJson);
        }
    }

    final Map<String, String> meta = new LinkedHashMap<>();
    final Map<String, ConvRow> convs = new LinkedHashMap<>();
    final Map<String, Map<String, MsgRow>> msgsByConv = new LinkedHashMap<>();

    final AtomicBoolean databaseCreated = new AtomicBoolean(false);
    final AtomicBoolean open = new AtomicBoolean(false);
    final AtomicBoolean simulateBusy = new AtomicBoolean(false);
    final AtomicBoolean failNextImport = new AtomicBoolean(false);
    final AtomicLong simulatedDbBytes = new AtomicLong(65536L);
    final AtomicLong simulatedWalBytes = new AtomicLong(0L);
    final AtomicLong simulatedShmBytes = new AtomicLong(32768L);
    final AtomicInteger openCount = new AtomicInteger(0);
    final AtomicInteger closeCount = new AtomicInteger(0);
    final AtomicInteger passiveCount = new AtomicInteger(0);
    final AtomicInteger truncateCount = new AtomicInteger(0);
    final AtomicInteger totalStoreOps = new AtomicInteger(0);

    void ensureOpen() {
        if (!open.get()) {
            open.set(true);
            databaseCreated.set(true);
            openCount.incrementAndGet();
            meta.putIfAbsent(
                    ChatMessageSqlSchema.META_SCHEMA_VERSION,
                    String.valueOf(ChatMessageStoreCodec.SCHEMA_VERSION)
            );
        }
    }

    @Override
    public boolean databaseExists() {
        return open.get() || databaseCreated.get();
    }

    @Override
    public long walBytes() {
        return databaseExists() ? simulatedWalBytes.get() : 0L;
    }

    @Override
    public ChatMessageStoreModels.StoreMetrics metrics() {
        totalStoreOps.incrementAndGet();
        if (!databaseExists()) {
            return ChatMessageStoreModels.StoreMetrics.notExists();
        }
        ensureOpen();
        String sha = ChatMessageStoreCodec.decodeJsonString(meta.get(ChatMessageSqlSchema.META_MIGRATED_SHA256));
        String migratedAt = ChatMessageStoreCodec.decodeJsonString(meta.get(ChatMessageSqlSchema.META_MIGRATED_AT));
        boolean auth = ChatMessageStoreCodec.isAuthoritativeFlag(
                meta.get(ChatMessageSqlSchema.META_SQLITE_AUTHORITATIVE)
        );
        return new ChatMessageStoreModels.StoreMetrics(
                true,
                ChatMessageStoreCodec.SCHEMA_VERSION,
                simulatedDbBytes.get(),
                simulatedWalBytes.get(),
                simulatedShmBytes.get(),
                countListedConvs(),
                countAllMessages(),
                countCharacters(),
                sha != null && !sha.isEmpty(),
                migratedAt,
                sha,
                auth
        );
    }

    @Override
    public JSONObject bootstrap(int recentLimit, boolean activeOnly, List<String> convIds)
            throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        int clamped = Math.max(0, Math.min(500, recentLimit));
        if (!databaseExists()) {
            return ChatMessageStoreCodec.emptyBootstrapResponse();
        }
        ensureOpen();
        return FakeChatMessageStoreImportHelper.buildBootstrap(this, clamped, activeOnly, convIds);
    }

    @Override
    public JSONObject fetchMessagesPage(String rawConvId, Long beforeSeq, int limit)
            throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        String convId = ChatMessageStoreCodec.requireValidId(rawConvId, "convId");
        if (!databaseExists()) {
            return ChatMessageStoreCodec.emptyPageResponse(convId);
        }
        ensureOpen();
        return FakeChatMessageStoreMessageHelper.buildPage(this, convId, beforeSeq, limit);
    }

    @Override
    public ChatMessageStoreModels.UpsertResult upsertMessages(
            String rawConvId,
            List<ChatMessageStoreModels.PreparedMessage> messages,
            boolean updateConversationTimestamp,
            long nowMs
    ) throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        return FakeChatMessageStoreMessageHelper.upsertMessages(
                this, rawConvId, messages, updateConversationTimestamp, nowMs
        );
    }

    @Override
    public ChatMessageStoreModels.DeleteResult deleteMessages(
            String rawConvId,
            List<String> msgIds,
            boolean clearConversation,
            boolean deleteConversation,
            long nowMs
    ) throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        return FakeChatMessageStoreMessageHelper.deleteMessages(
                this, rawConvId, msgIds, clearConversation, deleteConversation, nowMs
        );
    }

    @Override
    public ChatMessageStoreModels.MetaPatchResult patchMeta(JSONObject patch, long nowMs)
            throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        ensureOpen();
        return FakeChatMessageStoreMetaHelper.applyMetaPatch(this, patch, nowMs);
    }

    @Override
    public ChatMessageStoreModels.MigrationResult importLegacyStoreAtomically(
            JSONObject root, String sourceSha256, int sourceBytes, boolean force, long nowMs
    ) throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        return FakeChatMessageStoreImportHelper.importAtomically(this, root, sourceSha256, sourceBytes, force, nowMs);
    }

    @Override
    public JSONObject exportLegacyStoreObject() throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        ensureOpen();
        return FakeChatMessageStoreImportHelper.exportLegacy(this);
    }

    @Override
    public ChatMessageStoreBackupModels.BackupMetaAndCharacters readBackupMetaAndCharacters()
            throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        return FakeChatMessageStoreBackupHelper.readBackupMetaAndCharacters(this);
    }

    @Override
    public List<ChatMessageStoreBackupModels.BackupConversationRow> readBackupConversations()
            throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        return FakeChatMessageStoreBackupHelper.readBackupConversations(this);
    }

    @Override
    public List<ChatMessageStoreBackupModels.BackupMessageRow> readBackupMessageBatch(
            String afterConvId,
            long afterSeq,
            int limit
    ) throws ChatMessageStoreException {
        totalStoreOps.incrementAndGet();
        return FakeChatMessageStoreBackupHelper.readBackupMessageBatch(this, afterConvId, afterSeq, limit);
    }

    @Override
    public UnifiedMemoryWalPolicy.CheckpointResult runCheckpoint(
            UnifiedMemoryWalPolicy.Mode mode, boolean onMainThread) {
        totalStoreOps.incrementAndGet();
        if (!open.get()) {
            return null;
        }
        if (mode == UnifiedMemoryWalPolicy.Mode.PASSIVE) {
            passiveCount.incrementAndGet();
        } else {
            truncateCount.incrementAndGet();
        }
        if (simulateBusy.get()) {
            return UnifiedMemoryWalPolicy.CheckpointResult.busyResult(mode, onMainThread);
        }
        simulatedWalBytes.set(mode == UnifiedMemoryWalPolicy.Mode.TRUNCATE
                ? 0L : Math.min(simulatedWalBytes.get(), 64L * 1024L));
        return UnifiedMemoryWalPolicy.CheckpointResult.fromPragmaRow(mode, onMainThread, 0, 10, 10);
    }

    @Override
    public void closeDatabase() {
        if (open.compareAndSet(true, false)) {
            closeCount.incrementAndGet();
        }
    }

    int countListedConvs() {
        int n = 0;
        for (ConvRow r : convs.values()) {
            if (r.inList) {
                n++;
            }
        }
        return n;
    }

    int countAllMessages() {
        int n = 0;
        for (Map<String, MsgRow> b : msgsByConv.values()) {
            n += b.size();
        }
        return n;
    }

    int countCharacters() {
        int n = 0;
        for (String k : meta.keySet()) {
            if (k.startsWith(ChatMessageSqlSchema.META_CHAR_PREFIX)) {
                n++;
            }
        }
        return n;
    }

    String firstListedConvId() {
        List<ConvRow> listed = new ArrayList<>();
        for (ConvRow r : convs.values()) {
            if (r.inList) {
                listed.add(r);
            }
        }
        listed.sort(Comparator.comparingInt(r -> r.sortOrder));
        return listed.isEmpty() ? "" : listed.get(0).convId;
    }
}
