package com.qiban.companion;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Pure-JVM in-memory {@link UnifiedMemoryStoreOps} test double supporting scope isolation,
 * rollout preservation, simulated WAL growth, SQLITE_BUSY injection, and open/close tracking.
 */
final class FakeUnifiedMemoryStoreOps implements UnifiedMemoryStoreOps {
    private final UnifiedMemoryCore.SearchEngine engine;
    private final Map<String, UnifiedMemoryCore.PreparedItem> items = new LinkedHashMap<>();
    private final Map<String, String> meta = new LinkedHashMap<>();
    private final List<UnifiedMemoryCore.LifeLogRecord> logs = new ArrayList<>();
    private final List<UnifiedMemoryCore.ProactiveRecord> proactives = new ArrayList<>();
    private boolean open = false;

    final AtomicInteger openCount = new AtomicInteger();
    final AtomicInteger closeCount = new AtomicInteger();
    final AtomicInteger passiveCount = new AtomicInteger();
    final AtomicInteger totalStoreOps = new AtomicInteger();
    final AtomicLong simulatedWalBytes = new AtomicLong();
    final AtomicBoolean simulateBusy = new AtomicBoolean(false);
    final AtomicBoolean simulateWriteFailure = new AtomicBoolean(false);

    FakeUnifiedMemoryStoreOps(UnifiedMemoryCore.SearchEngine engine) {
        this.engine = engine;
    }

    private void ensureOpen() {
        totalStoreOps.incrementAndGet();
        if (!open) {
            open = true;
            openCount.incrementAndGet();
        }
    }

    @Override
    public int upsertBatch(List<UnifiedMemoryCore.PreparedItem> batch) {
        ensureOpen();
        if (simulateWriteFailure.get()) return -1;
        for (UnifiedMemoryCore.PreparedItem p : batch) {
            items.put(p.id(), p);
        }
        return batch.size();
    }

    @Override
    public void replaceLines(
            String personaID,
            String scope,
            String source,
            List<UnifiedMemoryCore.PreparedItem> batch
    ) {
        ensureOpen();
        items.values().removeIf(
                p -> p.personaID().equals(personaID) && p.scope().equals(scope) && p.source().equals(source));
        for (UnifiedMemoryCore.PreparedItem p : batch) {
            items.put(p.id(), p);
        }
    }

    @Override
    public boolean replaceChatStructured(List<UnifiedMemoryCore.PreparedItem> batch) {
        ensureOpen();
        if (simulateWriteFailure.get()) return false;
        items.values().removeIf(p -> "chat".equals(p.source()) && !p.id().startsWith("chat:rol_"));
        for (UnifiedMemoryCore.PreparedItem p : batch) {
            items.put(p.id(), p);
        }
        return true;
    }

    @Override
    public int deleteBatch(List<String> ids) {
        ensureOpen();
        if (simulateWriteFailure.get()) return -1;
        int n = 0;
        for (String id : ids) {
            items.remove(id);
            n++;
        }
        return n;
    }

    @Override
    public int deleteScope(String rpgScope) {
        ensureOpen();
        if (simulateWriteFailure.get()) return -1;
        int before = items.size();
        items.values().removeIf(p -> p.scope().equals(rpgScope));
        return before - items.size();
    }

    @Override
    public void rebuildAll(List<UnifiedMemoryCore.PreparedItem> batch) {
        ensureOpen();
        items.clear();
        for (UnifiedMemoryCore.PreparedItem p : batch) {
            items.put(p.id(), p);
        }
        meta.put(UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE, "1");
    }

    @Override
    public void backfillInitialAndMarkDone(List<UnifiedMemoryCore.PreparedItem> batch) {
        ensureOpen();
        if (batch != null) {
            for (UnifiedMemoryCore.PreparedItem p : batch) {
                items.put(p.id(), p);
            }
        }
        meta.put(UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE, "1");
    }

    @Override
    public boolean isInitialRebuildDone() {
        ensureOpen();
        return "1".equals(meta.get(UnifiedMemoryStoreOps.META_INITIAL_REBUILD_DONE));
    }

    @Override
    public int countNonChat() {
        ensureOpen();
        int nonChat = 0;
        for (UnifiedMemoryCore.PreparedItem p : items.values()) {
            if (!"chat".equals(p.source())) {
                nonChat++;
            }
        }
        return nonChat;
    }

    String metaValue(String key) {
        return meta.get(key);
    }

    @Override
    public List<UnifiedMemoryCore.MemoryRecord> search(
            String query,
            String personaID,
            String scope,
            int limit,
            long nowSec
    ) {
        ensureOpen();
        List<String> qTokens = UnifiedMemoryTextRanker.queryTokens(query);
        if (qTokens.isEmpty()) {
            return List.of();
        }
        String normScope = UnifiedMemoryCore.normalizeScope(scope);
        String normPid = UnifiedMemoryCore.normalizePersonaID(personaID);
        List<UnifiedMemoryCore.CandidateDoc> candidates = new ArrayList<>();
        for (UnifiedMemoryCore.PreparedItem p : items.values()) {
            boolean matchScope;
            if (UnifiedMemoryCore.isRpgScope(normScope)) {
                matchScope = p.scope().equals(normScope);
            } else if (normScope.startsWith("group:")) {
                matchScope = "global".equals(p.scope()) || p.scope().equals(normScope);
            } else {
                matchScope = ("global".equals(p.scope())
                        && ("global".equals(p.personaID()) || p.personaID().isEmpty() || p.personaID().equals(normPid)))
                        || ("private".equals(p.scope()) && p.personaID().equals(normPid));
            }
            if (matchScope) {
                candidates.add(new UnifiedMemoryCore.CandidateDoc(
                        new UnifiedMemoryCore.MemoryRecord(
                                p.id(), p.personaID(), p.scope(), p.source(), p.content(), p.importance(), p.createdAt()),
                        0.0,
                        p.tokensJoined()
                ));
            }
        }
        return UnifiedMemoryTextRanker.rankCandidates(qTokens, candidates, items.size(), limit, nowSec, false);
    }

    @Override
    public void logLife(String id, String personaID, String category, String detail, long createdAt) {
        ensureOpen();
        logs.add(new UnifiedMemoryCore.LifeLogRecord(
                id, UnifiedMemoryCore.normalizePersonaID(personaID), category, detail, createdAt));
    }

    @Override
    public List<UnifiedMemoryCore.LifeLogRecord> recentLifeLogs(
            String personaID,
            int days,
            int limit,
            long nowSec
    ) {
        ensureOpen();
        String pid = UnifiedMemoryCore.normalizePersonaID(personaID);
        long cutoff = nowSec - Math.max(1, days) * 86_400L;
        return logs.stream()
                .filter(l -> l.createdAt() >= cutoff && l.createdAt() <= nowSec + 300L
                        && (l.personaID().equals(pid) || "global".equals(l.personaID())))
                .sorted(Comparator.comparingLong(UnifiedMemoryCore.LifeLogRecord::createdAt).reversed())
                .limit(limit)
                .toList();
    }

    @Override
    public void saveProactive(
            String id,
            String personaID,
            String characterName,
            String content,
            long fireAt,
            long createdAt
    ) {
        ensureOpen();
        proactives.add(new UnifiedMemoryCore.ProactiveRecord(
                id, UnifiedMemoryCore.normalizePersonaID(personaID), characterName, content, fireAt));
    }

    @Override
    public List<UnifiedMemoryCore.ProactiveRecord> popDueProactive(String personaID, long nowSec) {
        ensureOpen();
        String filter = personaID != null ? UnifiedMemoryCore.normalizePersonaID(personaID) : "";
        List<UnifiedMemoryCore.ProactiveRecord> due = proactives.stream()
                .filter(p -> p.fireAt() <= nowSec && (filter.isEmpty() || p.personaID().equals(filter)))
                .limit(5)
                .toList();
        proactives.removeAll(due);
        return due;
    }

    @Override
    public int count() {
        ensureOpen();
        return items.size();
    }

    @Override
    public long walBytes() {
        return simulatedWalBytes.get();
    }

    @Override
    public UnifiedMemoryCore.StorageMetrics storageMetrics() {
        ensureOpen();
        return new UnifiedMemoryCore.StorageMetrics(
                true, engine, 64 * 1024L, simulatedWalBytes.get(), 32 * 1024L, items.size());
    }

    @Override
    public UnifiedMemoryWalPolicy.CheckpointResult runCheckpoint(
            UnifiedMemoryWalPolicy.Mode mode,
            boolean onMainThread
    ) {
        if (!open) {
            return null;
        }
        if (mode == UnifiedMemoryWalPolicy.Mode.PASSIVE) {
            passiveCount.incrementAndGet();
        }
        if (simulateBusy.get()) {
            return UnifiedMemoryWalPolicy.CheckpointResult.busyResult(mode, onMainThread);
        }
        if (mode == UnifiedMemoryWalPolicy.Mode.TRUNCATE) {
            simulatedWalBytes.set(0L);
        }
        return UnifiedMemoryWalPolicy.CheckpointResult.fromPragmaRow(mode, onMainThread, 0, 8, 8);
    }

    @Override
    public void closeDatabase() {
        if (open) {
            open = false;
            closeCount.incrementAndGet();
        }
    }
}
