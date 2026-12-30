package com.qiban.companion;

import java.net.URI;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.LongSupplier;
import java.util.regex.Pattern;

/**
 * Pure-JVM (zero android.*) thread-safe Dual-Lane API key pool for DeepSeek tool endpoints.
 * - Lane A ({@code lane_a}): Sticky session affinity (90%-98% KV-Cache) with circuit breaking
 *   on HTTP 402/429 or 2 consecutive 5xx (60s cooldown recovery).
 * - Lane B ({@code lane_b}): Stateless concurrent fan-out with per-slot 25 QPS sliding-window
 *   soft ceiling for {@code /v1/tools/fetch} and automatic spillover to backup keys.
 */
final class ToolKeyPool {
    static final String DEEPSEEK_DEFAULT_BASE = "https://api.deepseek.com/v1";
    static final String DEEPSEEK_SEARCH_URL = "https://api.deepseek.com/v1/tools/search";
    static final String DEEPSEEK_FETCH_URL = "https://api.deepseek.com/v1/tools/fetch";
    static final String MANAGED_POOL_URL = "https://qiban.app/v1/tools/search";
    private static final Pattern SECRET_PATTERN =
            Pattern.compile("(?i)(Bearer\\s+|sk-|rk-|qiban-vault:)[A-Za-z0-9._-]+");

    private static final class SlotHealth {
        int consecutive5xx = 0;
        long cooldownUntilMs = 0L;
        final Deque<Long> fetchWindowMs = new ArrayDeque<>();
    }

    private final int fetchSoftQpsLimit;
    private final long cooldownMs;
    private final LongSupplier clockMs;
    private List<ToolKeyPoolModels.KeySlot> slots;
    private final Map<String, SlotHealth> healthBySlot = new HashMap<>();
    private final Map<String, String> stickyBySession = new LinkedHashMap<>();
    private int rrCursor = 0;

    ToolKeyPool() {
        this(List.of(), 25, 60_000L, System::currentTimeMillis);
    }

    ToolKeyPool(
            List<ToolKeyPoolModels.KeySlot> initialSlots,
            int fetchSoftQpsLimit,
            long cooldownMs,
            LongSupplier clockMs
    ) {
        this.slots = deduplicate(initialSlots);
        this.fetchSoftQpsLimit = Math.max(1, fetchSoftQpsLimit);
        this.cooldownMs = Math.max(1_000L, cooldownMs);
        this.clockMs = clockMs != null ? clockMs : System::currentTimeMillis;
    }

    synchronized int slotCount() {
        return slots.size();
    }

    synchronized void reload(List<ToolKeyPoolModels.KeySlot> incoming) {
        List<ToolKeyPoolModels.KeySlot> deduped = deduplicate(incoming);
        Map<String, SlotHealth> healthByFp = new HashMap<>();
        for (ToolKeyPoolModels.KeySlot old : slots) {
            SlotHealth h = healthBySlot.get(old.slotId);
            if (h != null) {
                healthByFp.put(old.keyFingerprint, h);
            }
        }
        healthBySlot.clear();
        Set<String> validIds = new HashSet<>();
        for (ToolKeyPoolModels.KeySlot slot : deduped) {
            validIds.add(slot.slotId);
            SlotHealth preserved = healthByFp.get(slot.keyFingerprint);
            if (preserved != null) {
                healthBySlot.put(slot.slotId, preserved);
            }
        }
        slots = deduped;
        stickyBySession.entrySet().removeIf(e -> !validIds.contains(e.getValue()));
    }

    ToolKeyPoolModels.KeyLease acquire(
            ToolKeyPoolModels.Lane lane,
            ToolKeyPoolModels.EndpointKind endpoint,
            String sessionId,
            Set<String> excludingSlotIds
    ) {
        if (lane == ToolKeyPoolModels.Lane.LANE_A) {
            return acquireSticky(sessionId, endpoint, excludingSlotIds);
        }
        return acquireFanOut(endpoint, excludingSlotIds);
    }

    synchronized ToolKeyPoolModels.KeyLease acquireSticky(
            String sessionId,
            ToolKeyPoolModels.EndpointKind endpoint,
            Set<String> excludingSlotIds
    ) {
        if (slots.isEmpty()) {
            return null;
        }
        long now = clockMs.getAsLong();
        String key = (sessionId == null || sessionId.trim().isEmpty()) ? "default" : sessionId.trim();
        Set<String> excluded = excludingSlotIds == null ? Set.of() : excludingSlotIds;
        String pinnedId = stickyBySession.get(key);
        if (pinnedId != null && !excluded.contains(pinnedId)) {
            ToolKeyPoolModels.KeySlot pinned = findSlot(pinnedId);
            if (pinned != null && isHealthy(pinned.slotId, now)) {
                if (endpoint == ToolKeyPoolModels.EndpointKind.FETCH) {
                    recordFetchHit(pinned.slotId, now);
                }
                return makeLease(pinned, ToolKeyPoolModels.Lane.LANE_A, false);
            }
        }
        List<ToolKeyPoolModels.KeySlot> pool = filterExcluding(excluded);
        ToolKeyPoolModels.KeySlot chosen = null;
        for (ToolKeyPoolModels.KeySlot slot : pool) {
            if (isHealthy(slot.slotId, now)) {
                chosen = slot;
                break;
            }
        }
        if (chosen == null) {
            chosen = earliestRecoverySlot(pool);
        }
        if (chosen == null) {
            return null;
        }
        stickyBySession.put(key, chosen.slotId);
        if (stickyBySession.size() > 256) {
            String firstKey = stickyBySession.keySet().iterator().next();
            stickyBySession.remove(firstKey);
        }
        if (endpoint == ToolKeyPoolModels.EndpointKind.FETCH) {
            recordFetchHit(chosen.slotId, now);
        }
        return makeLease(chosen, ToolKeyPoolModels.Lane.LANE_A, false);
    }

    synchronized ToolKeyPoolModels.KeyLease acquireFanOut(
            ToolKeyPoolModels.EndpointKind endpoint,
            Set<String> excludingSlotIds
    ) {
        if (slots.isEmpty()) {
            return null;
        }
        long now = clockMs.getAsLong();
        Set<String> excluded = excludingSlotIds == null ? Set.of() : excludingSlotIds;
        List<ToolKeyPoolModels.KeySlot> pool = filterExcluding(excluded);
        List<ToolKeyPoolModels.KeySlot> healthy = new ArrayList<>();
        for (ToolKeyPoolModels.KeySlot slot : pool) {
            if (isHealthy(slot.slotId, now)) {
                healthy.add(slot);
            }
        }
        List<ToolKeyPoolModels.KeySlot> activePool = healthy;
        if (activePool.isEmpty()) {
            ToolKeyPoolModels.KeySlot earliest = earliestRecoverySlot(pool);
            if (earliest == null) {
                return null;
            }
            activePool = List.of(earliest);
        }

        if (endpoint == ToolKeyPoolModels.EndpointKind.FETCH) {
            int start = rrCursor % activePool.size();
            rrCursor = (rrCursor + 1) & 0x3fffffff;
            ToolKeyPoolModels.KeySlot bestUnder = null;
            int bestUnderLoad = Integer.MAX_VALUE;
            ToolKeyPoolModels.KeySlot bestAny = null;
            int bestAnyLoad = Integer.MAX_VALUE;
            for (int offset = 0; offset < activePool.size(); offset++) {
                ToolKeyPoolModels.KeySlot slot = activePool.get((start + offset) % activePool.size());
                int load = fetchWindowCount(slot.slotId, now);
                if (load < bestAnyLoad) {
                    bestAnyLoad = load;
                    bestAny = slot;
                }
                if (load < fetchSoftQpsLimit && load < bestUnderLoad) {
                    bestUnderLoad = load;
                    bestUnder = slot;
                }
            }
            boolean softThrottled = bestUnder == null;
            ToolKeyPoolModels.KeySlot picked = softThrottled ? bestAny : bestUnder;
            if (picked == null) {
                return null;
            }
            recordFetchHit(picked.slotId, now);
            return makeLease(picked, ToolKeyPoolModels.Lane.LANE_B, softThrottled);
        }

        ToolKeyPoolModels.KeySlot chosen = activePool.get(rrCursor % activePool.size());
        rrCursor = (rrCursor + 1) & 0x3fffffff;
        return makeLease(chosen, ToolKeyPoolModels.Lane.LANE_B, false);
    }

    synchronized void recordOutcome(String slotId, int httpStatus) {
        recordOutcome(slotId, httpStatus, null);
    }

    synchronized void recordOutcome(String slotId, int httpStatus, String retryAfterHeader) {
        long now = clockMs.getAsLong();
        Long parsedRetryMs = httpStatus == 429
                ? ToolKeyPoolModels.parseRetryAfterMs(retryAfterHeader, now)
                : null;
        SlotHealth h = healthBySlot.computeIfAbsent(slotId, k -> new SlotHealth());
        if (httpStatus >= 200 && httpStatus < 300) {
            h.consecutive5xx = 0;
            if (h.cooldownUntilMs <= now) {
                h.cooldownUntilMs = 0L;
            }
        } else if (httpStatus == 402 || httpStatus == 429) {
            long waitMs = parsedRetryMs != null ? parsedRetryMs : cooldownMs;
            h.cooldownUntilMs = now + waitMs;
            h.consecutive5xx = 0;
        } else if (httpStatus >= 500 && httpStatus < 600) {
            h.consecutive5xx++;
            if (h.consecutive5xx >= 2) {
                h.cooldownUntilMs = now + cooldownMs;
                h.consecutive5xx = 0;
            }
        }
    }

    synchronized String redactSecrets(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        String text = raw;
        for (ToolKeyPoolModels.KeySlot slot : slots) {
            if (slot.apiKey.length() >= 6) {
                text = text.replace(slot.apiKey, "***");
            }
        }
        return SECRET_PATTERN.matcher(text).replaceAll("$1***");
    }

    static boolean isDeepSeekHost(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            return false;
        }
        try {
            URI uri = URI.create(rawUrl.trim());
            String host = uri.getHost();
            if (host == null) {
                return false;
            }
            String lower = host.toLowerCase(Locale.ROOT);
            return "api.deepseek.com".equals(lower) || lower.endsWith(".deepseek.com");
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static List<ToolKeyPoolModels.KeySlot> deduplicate(List<ToolKeyPoolModels.KeySlot> list) {
        List<ToolKeyPoolModels.KeySlot> out = new ArrayList<>();
        if (list == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (ToolKeyPoolModels.KeySlot slot : list) {
            if (slot != null && !slot.apiKey.isEmpty() && seen.add(slot.keyFingerprint)) {
                out.add(slot);
            }
        }
        return out;
    }

    private ToolKeyPoolModels.KeySlot findSlot(String slotId) {
        for (ToolKeyPoolModels.KeySlot slot : slots) {
            if (slot.slotId.equals(slotId)) {
                return slot;
            }
        }
        return null;
    }

    private List<ToolKeyPoolModels.KeySlot> filterExcluding(Set<String> excluded) {
        List<ToolKeyPoolModels.KeySlot> out = new ArrayList<>();
        for (ToolKeyPoolModels.KeySlot slot : slots) {
            if (!excluded.contains(slot.slotId)) {
                out.add(slot);
            }
        }
        return out.isEmpty() ? slots : out;
    }

    private boolean isHealthy(String slotId, long nowMs) {
        SlotHealth h = healthBySlot.get(slotId);
        return h == null || h.cooldownUntilMs <= nowMs;
    }

    private ToolKeyPoolModels.KeySlot earliestRecoverySlot(List<ToolKeyPoolModels.KeySlot> pool) {
        return pool.stream().min(Comparator.comparingLong(s -> {
            SlotHealth h = healthBySlot.get(s.slotId);
            return h == null ? 0L : h.cooldownUntilMs;
        })).orElse(null);
    }

    private int fetchWindowCount(String slotId, long nowMs) {
        SlotHealth h = healthBySlot.get(slotId);
        if (h == null) {
            return 0;
        }
        long cutoff = nowMs - 1_000L;
        while (!h.fetchWindowMs.isEmpty() && h.fetchWindowMs.peekFirst() <= cutoff) {
            h.fetchWindowMs.pollFirst();
        }
        return h.fetchWindowMs.size();
    }

    private void recordFetchHit(String slotId, long nowMs) {
        SlotHealth h = healthBySlot.computeIfAbsent(slotId, k -> new SlotHealth());
        long cutoff = nowMs - 1_000L;
        while (!h.fetchWindowMs.isEmpty() && h.fetchWindowMs.peekFirst() <= cutoff) {
            h.fetchWindowMs.pollFirst();
        }
        h.fetchWindowMs.addLast(nowMs);
    }

    private ToolKeyPoolModels.KeyLease makeLease(
            ToolKeyPoolModels.KeySlot slot,
            ToolKeyPoolModels.Lane lane,
            boolean softThrottled
    ) {
        return new ToolKeyPoolModels.KeyLease(
                slot.slotId, lane, slot.keyFingerprint, slot.apiKey, softThrottled
        );
    }
}
