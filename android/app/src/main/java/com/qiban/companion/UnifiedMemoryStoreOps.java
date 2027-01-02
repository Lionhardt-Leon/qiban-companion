package com.qiban.companion;

import java.util.List;

/**
 * Pure-JVM storage contract implemented by {@link UnifiedMemorySqliteStore} (production Android)
 * and in-memory test doubles (pure OpenJDK 17 JUnit).
 */
interface UnifiedMemoryStoreOps {
    String META_INITIAL_REBUILD_DONE = "initial_rebuild_done";

    interface OffMainObserver {
        void onOperation(String operation, boolean isMainThread, String threadName);
    }

    int upsertBatch(List<UnifiedMemoryCore.PreparedItem> items);

    void replaceLines(String personaID, String scope, String source, List<UnifiedMemoryCore.PreparedItem> items);

    boolean replaceChatStructured(List<UnifiedMemoryCore.PreparedItem> items);

    int deleteBatch(List<String> ids);

    int deleteScope(String rpgScope);

    void rebuildAll(List<UnifiedMemoryCore.PreparedItem> items);

    void backfillInitialAndMarkDone(List<UnifiedMemoryCore.PreparedItem> items);

    boolean isInitialRebuildDone();

    int countNonChat();

    List<UnifiedMemoryCore.MemoryRecord> search(
            String query,
            String personaID,
            String scope,
            int limit,
            long nowSec
    );

    void logLife(String id, String personaID, String category, String detail, long createdAt);

    List<UnifiedMemoryCore.LifeLogRecord> recentLifeLogs(String personaID, int days, int limit, long nowSec);

    void saveProactive(
            String id,
            String personaID,
            String characterName,
            String content,
            long fireAt,
            long createdAt
    );

    List<UnifiedMemoryCore.ProactiveRecord> popDueProactive(String personaID, long nowSec);

    int count();

    long walBytes();

    UnifiedMemoryCore.StorageMetrics storageMetrics();

    UnifiedMemoryWalPolicy.CheckpointResult runCheckpoint(
            UnifiedMemoryWalPolicy.Mode mode,
            boolean onMainThread
    );

    void closeDatabase();
}
