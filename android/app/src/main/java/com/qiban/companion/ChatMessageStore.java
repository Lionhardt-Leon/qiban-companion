package com.qiban.companion;

import java.io.File;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import java.util.function.LongSupplier;
import java.util.function.Supplier;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) off-UI-thread facade for Android ChatMessageStore.
 * Routes all SQLite access and WAL checkpoints through {@link ChatMessageStoreExecutor}
 * ("qiban-chat-store-sqlite") and reuses an independent {@link UnifiedMemoryWalPolicy} instance.
 */
final class ChatMessageStore implements ChatMessageApiRouter.Backend, AutoCloseable {
    static final long DEFAULT_API_TIMEOUT_MS = 5_000L;
    static final long DEFAULT_MIGRATE_TIMEOUT_MS = 30_000L;
    static final long DEFAULT_DIAG_TIMEOUT_MS = 1_500L;

    private final File databaseFile;
    private final ChatMessageStoreOps store;
    private final UnifiedMemoryWalPolicy walPolicy;
    private final ChatMessageStoreExecutor executor;
    private final ChatMessageStoreModels.ChatStateSource stateSource;
    private final Supplier<File> stateDirSupplier;
    private final AtomicReference<ChatMessageStoreModels.StoreMetrics> cachedMetrics =
            new AtomicReference<>(ChatMessageStoreModels.StoreMetrics.notExists());

    ChatMessageStore(
            File databaseFile,
            ChatMessageStoreOps store,
            UnifiedMemoryWalPolicy walPolicy,
            BooleanSupplier mainThreadChecker,
            LongSupplier wallClockMs,
            ChatMessageStoreModels.ChatStateSource stateSource,
            Supplier<File> stateDirSupplier
    ) {
        this.databaseFile = databaseFile;
        this.store = store;
        this.walPolicy = walPolicy != null ? walPolicy : new UnifiedMemoryWalPolicy();
        this.executor = new ChatMessageStoreExecutor(store, this.walPolicy, mainThreadChecker, wallClockMs);
        this.stateSource = stateSource;
        this.stateDirSupplier = stateDirSupplier;
    }

    File databaseFile() {
        return databaseFile;
    }

    UnifiedMemoryWalPolicy walPolicy() {
        return walPolicy;
    }

    void setOffMainObserverForTesting(ChatMessageStoreOps.OffMainObserver observer) {
        executor.setObserver(observer);
    }

    @Override
    public boolean isClosed() {
        return executor.isClosed();
    }

    @Override
    public UnifiedMemoryWalPolicy.CheckpointResult lastCheckpoint() {
        return walPolicy.lastResult();
    }

    JSONObject handleLocalApi(String path, String rawBody) throws Exception {
        if (executor.isClosed()) {
            return ChatMessageApiRouter.errorResponse(503, "chat message store closed").toBridgeJson();
        }
        return ChatMessageApiRouter.route(path, rawBody, this, executor.nowMs()).toBridgeJson();
    }

    @Override
    public ChatMessageStoreModels.StoreMetrics statusMetrics() {
        if (executor.isClosed() || executor.isMainThread()) {
            return cachedMetrics.get();
        }
        return executor.awaitOrFallback("metrics", () -> {
            ChatMessageStoreModels.StoreMetrics m = store.metrics();
            cachedMetrics.set(m);
            return m;
        }, cachedMetrics.get(), DEFAULT_DIAG_TIMEOUT_MS);
    }

    @Override
    public JSONObject bootstrap(int recentLimit, boolean activeOnly, List<String> convIds)
            throws ChatMessageStoreException {
        return executor.awaitThrowing(
                "bootstrap",
                () -> store.bootstrap(recentLimit, activeOnly, convIds),
                DEFAULT_API_TIMEOUT_MS
        );
    }

    @Override
    public JSONObject fetchMessagesPage(String convId, Long beforeSeq, int limit)
            throws ChatMessageStoreException {
        return executor.awaitThrowing(
                "messages.page",
                () -> store.fetchMessagesPage(convId, beforeSeq, limit),
                DEFAULT_API_TIMEOUT_MS
        );
    }

    @Override
    public ChatMessageStoreModels.UpsertResult upsertMessages(
            String convId,
            List<ChatMessageStoreModels.PreparedMessage> messages,
            boolean updateConversationTimestamp
    ) throws ChatMessageStoreException {
        long nowMs = executor.nowMs();
        return executor.awaitThrowing("messages.upsert", () -> {
            ChatMessageStoreModels.UpsertResult res =
                    store.upsertMessages(convId, messages, updateConversationTimestamp, nowMs);
            afterWrite();
            return res;
        }, DEFAULT_API_TIMEOUT_MS);
    }

    @Override
    public ChatMessageStoreModels.DeleteResult deleteMessages(
            String convId,
            List<String> msgIds,
            boolean clearConversation,
            boolean deleteConversation
    ) throws ChatMessageStoreException {
        long nowMs = executor.nowMs();
        return executor.awaitThrowing("messages.delete", () -> {
            ChatMessageStoreModels.DeleteResult res =
                    store.deleteMessages(convId, msgIds, clearConversation, deleteConversation, nowMs);
            afterWrite();
            return res;
        }, DEFAULT_API_TIMEOUT_MS);
    }

    @Override
    public ChatMessageStoreModels.MetaPatchResult patchMeta(JSONObject patch)
            throws ChatMessageStoreException {
        long nowMs = executor.nowMs();
        return executor.awaitThrowing("meta.patch", () -> {
            ChatMessageStoreModels.MetaPatchResult res = store.patchMeta(patch, nowMs);
            afterWrite();
            return res;
        }, DEFAULT_API_TIMEOUT_MS);
    }

    @Override
    public ChatMessageStoreModels.MigrationResult migrate(boolean force, boolean verifyRoundTrip)
            throws ChatMessageStoreException {
        File dir = stateDirSupplier != null ? stateDirSupplier.get() : null;
        return ChatMessageStoreMigrator.migrate(this, stateSource, dir, null, force, verifyRoundTrip);
    }

    ChatMessageStoreModels.MigrationResult importLegacyStore(
            JSONObject root,
            String sourceSha256,
            int sourceBytes,
            boolean force
    ) throws ChatMessageStoreException {
        long nowMs = executor.nowMs();
        return executor.awaitThrowing("migrate.import", () -> {
            ChatMessageStoreModels.MigrationResult res =
                    store.importLegacyStoreAtomically(root, sourceSha256, sourceBytes, force, nowMs);
            if (res.status() == ChatMessageStoreModels.MigrationStatus.MIGRATED) {
                afterWrite();
            } else {
                refreshCachedMetrics();
            }
            return res;
        }, DEFAULT_MIGRATE_TIMEOUT_MS);
    }

    JSONObject exportLegacyStoreObject() throws ChatMessageStoreException {
        return executor.awaitThrowing(
                "exportLegacyStore",
                store::exportLegacyStoreObject,
                DEFAULT_MIGRATE_TIMEOUT_MS
        );
    }

    ChatMessageStoreBackupModels.BackupMetaAndCharacters readBackupMetaAndCharacters()
            throws ChatMessageStoreException {
        return executor.awaitThrowing(
                "backup.readMeta",
                store::readBackupMetaAndCharacters,
                DEFAULT_MIGRATE_TIMEOUT_MS
        );
    }

    List<ChatMessageStoreBackupModels.BackupConversationRow> readBackupConversations()
            throws ChatMessageStoreException {
        return executor.awaitThrowing(
                "backup.readConversations",
                store::readBackupConversations,
                DEFAULT_MIGRATE_TIMEOUT_MS
        );
    }

    List<ChatMessageStoreBackupModels.BackupMessageRow> readBackupMessageBatch(
            String afterConvId,
            long afterSeq,
            int limit
    ) throws ChatMessageStoreException {
        return executor.awaitThrowing(
                "backup.readMessageBatch",
                () -> store.readBackupMessageBatch(afterConvId, afterSeq, limit),
                DEFAULT_MIGRATE_TIMEOUT_MS
        );
    }

    void scheduleTruncateCheckpoint() {
        if (!executor.isClosed() && walPolicy.tryScheduleTruncate(true)) {
            executor.enqueue(
                    "checkpoint.TRUNCATE",
                    () -> runCheckpointOnWorker(UnifiedMemoryWalPolicy.Mode.TRUNCATE)
            );
        }
    }

    CompletableFuture<UnifiedMemoryWalPolicy.CheckpointResult> checkpointAsync(boolean truncate) {
        UnifiedMemoryWalPolicy.Mode mode =
                truncate ? UnifiedMemoryWalPolicy.Mode.TRUNCATE : UnifiedMemoryWalPolicy.Mode.PASSIVE;
        if (executor.isClosed()) {
            return CompletableFuture.completedFuture(UnifiedMemoryWalPolicy.CheckpointResult.skipped(mode));
        }
        if (truncate) {
            walPolicy.tryScheduleTruncate(false);
        }
        return executor.submit(
                "checkpoint." + mode.wireName,
                () -> runCheckpointOnWorker(mode),
                UnifiedMemoryWalPolicy.CheckpointResult.skipped(mode)
        );
    }

    JSONObject snapshotDiagnosticsJson() {
        if (executor.isClosed() || executor.isMainThread()) {
            return cachedMetrics.get().toJson(walPolicy.lastResult());
        }
        ChatMessageStoreModels.StoreMetrics live = executor.awaitOrFallback("storageMetrics", () -> {
            ChatMessageStoreModels.StoreMetrics m = store.metrics();
            cachedMetrics.set(m);
            return m;
        }, cachedMetrics.get(), DEFAULT_DIAG_TIMEOUT_MS);
        return live.toJson(walPolicy.lastResult());
    }

    CompletableFuture<Void> closeAsync() {
        return executor.closeAsync();
    }

    @Override
    public void close() {
        executor.closeAndWaitIfOffMain();
    }

    private void afterWrite() {
        refreshCachedMetrics();
        if (executor.isClosed()) {
            return;
        }
        if (walPolicy.trySchedulePassive(store.walBytes(), executor.nowMs())) {
            executor.enqueue(
                    "checkpoint.PASSIVE",
                    () -> runCheckpointOnWorker(UnifiedMemoryWalPolicy.Mode.PASSIVE)
            );
        }
    }

    private void refreshCachedMetrics() {
        try {
            cachedMetrics.set(store.metrics());
        } catch (Throwable ignored) {
        }
    }

    private UnifiedMemoryWalPolicy.CheckpointResult runCheckpointOnWorker(UnifiedMemoryWalPolicy.Mode mode) {
        if (!walPolicy.beginExecution(mode) || executor.isClosed()) {
            return UnifiedMemoryWalPolicy.CheckpointResult.skipped(mode);
        }
        UnifiedMemoryWalPolicy.CheckpointResult res = store.runCheckpoint(mode, executor.isMainThread());
        if (res != null) {
            walPolicy.recordResult(res, executor.nowMs());
            refreshCachedMetrics();
            return res;
        }
        return UnifiedMemoryWalPolicy.CheckpointResult.skipped(mode);
    }
}
