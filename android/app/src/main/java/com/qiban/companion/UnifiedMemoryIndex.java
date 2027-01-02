package com.qiban.companion;

import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import java.util.function.LongSupplier;
import org.json.JSONObject;

/**
 * Pure-JVM off-UI-thread facade for Android UnifiedMemoryIndex.
 * Routes all SQLite access through {@link UnifiedMemoryExecutor} ("qiban-memory-sqlite")
 * and coordinates WAL PASSIVE/TRUNCATE checkpoints via {@link UnifiedMemoryWalPolicy}.
 */
final class UnifiedMemoryIndex implements UnifiedMemoryApiRouter.Backend, AutoCloseable {
    static final long DEFAULT_API_TIMEOUT_MS = 2_500L;
    static final long DEFAULT_DIAG_TIMEOUT_MS = 1_500L;
    static final long DEFAULT_HOME_RECALL_TIMEOUT_MS = 250L;

    private final UnifiedMemoryStoreOps store;
    private final UnifiedMemoryWalPolicy walPolicy;
    private final UnifiedMemoryExecutor executor;
    private final AtomicReference<UnifiedMemoryCore.StorageMetrics> cachedMetrics =
            new AtomicReference<>(UnifiedMemoryCore.StorageMetrics.unsupported());

    UnifiedMemoryIndex(
            UnifiedMemoryStoreOps store,
            UnifiedMemoryWalPolicy walPolicy,
            BooleanSupplier mainThreadChecker,
            LongSupplier wallClockMs
    ) {
        this.store = store;
        this.walPolicy = walPolicy != null ? walPolicy : new UnifiedMemoryWalPolicy();
        this.executor = new UnifiedMemoryExecutor(store, this.walPolicy, mainThreadChecker, wallClockMs);
    }

    void setOffMainObserverForTesting(UnifiedMemoryStoreOps.OffMainObserver observer) {
        executor.setObserver(observer);
    }

    boolean isClosed() {
        return executor.isClosed();
    }

    UnifiedMemoryWalPolicy walPolicy() {
        return walPolicy;
    }

    JSONObject handleLocalApi(String path, String rawBody) throws Exception {
        if (executor.isClosed()) {
            return new UnifiedMemoryApiRouter.ApiResponse(503, new JSONObject().put("error", "memory index closed"))
                    .toBridgeJson();
        }
        return UnifiedMemoryApiRouter.route(path, rawBody, this, executor.nowSec()).toBridgeJson();
    }

    void enqueueEnsureBuilt(Callable<List<UnifiedMemoryCore.PreparedItem>> itemsSupplier) {
        if (executor.isClosed() || itemsSupplier == null) {
            return;
        }
        executor.enqueue("ensureBuilt", () -> {
            if (store.isInitialRebuildDone()) {
                refreshCachedMetrics();
                return;
            }
            if (store.countNonChat() > 0) {
                store.backfillInitialAndMarkDone(List.of());
                afterWrite();
                return;
            }
            boolean hasExistingChat = store.count() > 0;
            List<UnifiedMemoryCore.PreparedItem> items = itemsSupplier.call();
            if (executor.isClosed()) {
                return;
            }
            List<UnifiedMemoryCore.PreparedItem> safeItems = items != null ? items : List.of();
            if (hasExistingChat) {
                List<UnifiedMemoryCore.PreparedItem> backfill = safeItems.stream()
                        .filter(p -> p != null && (!"chat".equals(p.source()) || p.id().startsWith("chat:rol_")))
                        .collect(java.util.stream.Collectors.toList());
                store.backfillInitialAndMarkDone(backfill);
            } else {
                store.rebuildAll(safeItems);
            }
            afterWrite();
        });
    }

    void enqueueRebuild(Callable<List<UnifiedMemoryCore.PreparedItem>> itemsSupplier) {
        if (executor.isClosed() || itemsSupplier == null) {
            return;
        }
        executor.enqueue("rebuild", () -> {
            List<UnifiedMemoryCore.PreparedItem> items = itemsSupplier.call();
            if (!executor.isClosed()) {
                store.rebuildAll(items != null ? items : List.of());
                afterWrite();
            }
        });
    }

    void enqueueUpsert(
            String id,
            String personaID,
            String scope,
            String source,
            String content,
            double importance,
            long createdAt
    ) {
        UnifiedMemoryCore.PreparedItem item = UnifiedMemoryCore.prepareItem(
                id, personaID, scope, source, content, importance, createdAt, executor.nowSec());
        if (item == null || executor.isClosed()) {
            return;
        }
        executor.enqueue("upsert", () -> {
            store.upsertBatch(List.of(item));
            afterWrite();
        });
    }

    void enqueueUpsertLines(String text, String personaID, String scope, String source, double importance) {
        if (executor.isClosed()) {
            return;
        }
        String normPersona = UnifiedMemoryCore.normalizePersonaID(personaID);
        String normScope = UnifiedMemoryCore.normalizeScope(scope);
        String normSource = (source == null || source.trim().isEmpty())
                ? "memory"
                : UnifiedMemoryCore.truncate(source.trim(), UnifiedMemoryCore.MAX_SOURCE_CHARS);
        List<UnifiedMemoryCore.PreparedItem> items = UnifiedMemoryRebuildExtractor.extractMemoryLines(
                text, normPersona, normScope, normSource, importance, executor.nowSec());
        executor.enqueue("upsertLines", () -> {
            store.replaceLines(normPersona, normScope, normSource, items);
            afterWrite();
        });
    }

    void enqueueSaveProactive(String id, String personaID, String characterName, String content, long fireAt) {
        if (executor.isClosed()) {
            return;
        }
        long ts = executor.nowSec();
        executor.enqueue("saveProactive", () -> {
            store.saveProactive(id, personaID, characterName, content, fireAt, ts);
            afterWrite();
        });
    }

    @Override
    public int upsertBatch(List<UnifiedMemoryCore.PreparedItem> items) {
        if (executor.isClosed() || items == null || items.isEmpty()) {
            return 0;
        }
        return executor.await("upsertBatch", () -> {
            int n = store.upsertBatch(items);
            if (n >= 0) afterWrite();
            return n;
        }, -1, DEFAULT_API_TIMEOUT_MS);
    }

    @Override
    public boolean replaceChatStructured(List<UnifiedMemoryCore.PreparedItem> items) {
        if (executor.isClosed()) {
            return false;
        }
        List<UnifiedMemoryCore.PreparedItem> safe = items != null ? items : List.of();
        return executor.await("replaceChatStructured", () -> {
            boolean ok = store.replaceChatStructured(safe);
            if (ok) afterWrite();
            return ok;
        }, Boolean.FALSE, DEFAULT_API_TIMEOUT_MS);
    }

    @Override
    public int deleteBatch(List<String> ids) {
        if (executor.isClosed() || ids == null || ids.isEmpty()) {
            return 0;
        }
        return executor.await("deleteBatch", () -> {
            int n = store.deleteBatch(ids);
            if (n >= 0) afterWrite();
            return n;
        }, -1, DEFAULT_API_TIMEOUT_MS);
    }

    @Override
    public int deleteScope(String rpgScope) {
        if (executor.isClosed() || !UnifiedMemoryCore.isValidDeletableRpgScope(rpgScope)) {
            return 0;
        }
        String clean = rpgScope.trim();
        return executor.await("deleteScope", () -> {
            int n = store.deleteScope(clean);
            if (n >= 0) afterWrite();
            return n;
        }, -1, DEFAULT_API_TIMEOUT_MS);
    }

    @Override
    public List<UnifiedMemoryCore.MemoryRecord> search(
            String query,
            String personaID,
            String scope,
            int limit,
            long nowSec
    ) {
        return searchWithTimeout(query, personaID, scope, limit, nowSec, DEFAULT_API_TIMEOUT_MS);
    }

    List<UnifiedMemoryCore.MemoryRecord> searchWithTimeout(
            String query,
            String personaID,
            String scope,
            int limit,
            long nowSec,
            long timeoutMs
    ) {
        return executor.await("search", () -> store.search(query, personaID, scope, limit, nowSec), List.of(), timeoutMs);
    }

    @Override
    public List<UnifiedMemoryCore.LifeLogRecord> recentLifeLogs(String personaID, int days, int limit, long nowSec) {
        return recentLifeLogsWithTimeout(personaID, days, limit, nowSec, DEFAULT_API_TIMEOUT_MS);
    }

    List<UnifiedMemoryCore.LifeLogRecord> recentLifeLogsWithTimeout(
            String personaID,
            int days,
            int limit,
            long nowSec,
            long timeoutMs
    ) {
        return executor.await(
                "recentLifeLogs",
                () -> store.recentLifeLogs(personaID, days, limit, nowSec),
                List.of(),
                timeoutMs
        );
    }

    @Override
    public List<UnifiedMemoryCore.ProactiveRecord> popDueProactive(String personaID, long nowSec) {
        return executor.await("popDueProactive", () -> {
            List<UnifiedMemoryCore.ProactiveRecord> due = store.popDueProactive(personaID, nowSec);
            if (!due.isEmpty()) {
                afterWrite();
            }
            return due;
        }, List.of(), DEFAULT_API_TIMEOUT_MS);
    }

    @Override
    public void enqueueLogLife(String id, String personaID, String category, String detail, long createdAt) {
        executor.enqueue("logLife", () -> {
            store.logLife(id, personaID, category, detail, createdAt);
            afterWrite();
        });
    }

    void scheduleTruncateCheckpoint() {
        if (!executor.isClosed() && walPolicy.tryScheduleTruncate(true)) {
            executor.enqueue("checkpoint.TRUNCATE", () -> runCheckpointOnWorker(UnifiedMemoryWalPolicy.Mode.TRUNCATE));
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
            return UnifiedMemoryWalPolicy.buildDiagnosticsJson(cachedMetrics.get(), walPolicy.lastResult());
        }
        UnifiedMemoryCore.StorageMetrics live = executor.await("storageMetrics", () -> {
            UnifiedMemoryCore.StorageMetrics m = store.storageMetrics();
            cachedMetrics.set(m);
            return m;
        }, cachedMetrics.get(), DEFAULT_DIAG_TIMEOUT_MS);
        return UnifiedMemoryWalPolicy.buildDiagnosticsJson(live, walPolicy.lastResult());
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
            executor.enqueue("checkpoint.PASSIVE", () -> runCheckpointOnWorker(UnifiedMemoryWalPolicy.Mode.PASSIVE));
        }
    }

    private void refreshCachedMetrics() {
        try {
            cachedMetrics.set(store.storageMetrics());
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
