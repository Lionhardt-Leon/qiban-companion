package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;

/**
 * Pure-JVM (zero android.*) value models for {@link ToolKeyPool}.
 * Plaintext API keys are never rendered by {@code toString()}.
 */
final class ToolKeyPoolModels {
    private ToolKeyPoolModels() {}

    enum Lane {
        LANE_A("lane_a"),
        LANE_B("lane_b");

        final String wireName;

        Lane(String wireName) {
            this.wireName = wireName;
        }

        static Lane fromWire(String raw) {
            return "lane_a".equals(raw) ? LANE_A : LANE_B;
        }
    }

    enum EndpointKind {
        SEARCH,
        FETCH
    }

    static final class KeySlot {
        final String slotId;
        final String keyFingerprint;
        final String apiKey;

        KeySlot(String slotId, String apiKey) {
            this.slotId = slotId;
            this.apiKey = apiKey == null ? "" : apiKey;
            this.keyFingerprint = fingerprint(this.apiKey);
        }

        @Override
        public String toString() {
            return "KeySlot(" + slotId + ", fp=" + keyFingerprint + ")";
        }
    }

    static final class KeyLease {
        final String slotId;
        final Lane lane;
        final String keyFingerprint;
        final String apiKey;
        final boolean softThrottled;

        KeyLease(String slotId, Lane lane, String keyFingerprint, String apiKey, boolean softThrottled) {
            this.slotId = slotId;
            this.lane = lane;
            this.keyFingerprint = keyFingerprint;
            this.apiKey = apiKey;
            this.softThrottled = softThrottled;
        }

        @Override
        public String toString() {
            return "KeyLease(" + lane.wireName + ", slot=" + slotId + ", fp=" + keyFingerprint + ")";
        }
    }

    static final long MIN_RETRY_AFTER_MS = 5_000L;
    static final long MAX_RETRY_AFTER_MS = 300_000L;
    static final long DEFAULT_KEY_REFRESH_TTL_MS = 5_000L;
    static final Set<String> KEY_CACHE_INVALIDATING_KEYS = Set.of(
            "fritia_tool_config",
            "fritia_qiban_group_pool_v1",
            "fritia_settings",
            "fritia-settings"
    );

    static Long parseRetryAfterMs(String rawHeader, long nowMs) {
        if (rawHeader == null) {
            return null;
        }
        String trimmed = rawHeader.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        try {
            double secs = Double.parseDouble(trimmed);
            if (Double.isFinite(secs)) {
                long ms = Math.round(secs * 1000.0);
                return Math.max(MIN_RETRY_AFTER_MS, Math.min(MAX_RETRY_AFTER_MS, ms));
            }
        } catch (NumberFormatException ignored) {
        }
        try {
            ZonedDateTime dt = ZonedDateTime.parse(trimmed, DateTimeFormatter.RFC_1123_DATE_TIME);
            long delta = dt.toInstant().toEpochMilli() - nowMs;
            return Math.max(MIN_RETRY_AFTER_MS, Math.min(MAX_RETRY_AFTER_MS, delta));
        } catch (Exception ignored) {
        }
        return null;
    }

    static final class KeyRefreshGate {
        private final long ttlMs;
        private final LongSupplier clockMs;
        private final AtomicLong dirtyGeneration = new AtomicLong(1L);
        private volatile long loadedGeneration = 0L;
        private volatile long lastRefreshMs = 0L;

        KeyRefreshGate() {
            this(DEFAULT_KEY_REFRESH_TTL_MS, System::currentTimeMillis);
        }

        KeyRefreshGate(long ttlMs, LongSupplier clockMs) {
            this.ttlMs = Math.max(0L, ttlMs);
            this.clockMs = clockMs != null ? clockMs : System::currentTimeMillis;
        }

        void invalidateAll() {
            dirtyGeneration.incrementAndGet();
        }

        void invalidateForPersistedKey(String key) {
            if (key != null && KEY_CACHE_INVALIDATING_KEYS.contains(key)) {
                dirtyGeneration.incrementAndGet();
            }
        }

        long beginRefreshIfNeeded() {
            long gen = dirtyGeneration.get();
            long now = clockMs.getAsLong();
            if (loadedGeneration == gen && lastRefreshMs > 0L && (now - lastRefreshMs) < ttlMs) {
                return -1L;
            }
            return gen;
        }

        void finishRefresh(long startedGen) {
            if (startedGen > 0L && dirtyGeneration.get() == startedGen) {
                loadedGeneration = startedGen;
                lastRefreshMs = clockMs.getAsLong();
            }
        }
    }

    static String fingerprint(String apiKey) {
        if (apiKey == null || apiKey.isEmpty()) {
            return "00000000";
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(apiKey.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(8);
            for (int i = 0; i < 4; i++) {
                sb.append(String.format(Locale.ROOT, "%02x", digest[i] & 0xff));
            }
            return sb.toString();
        } catch (Exception e) {
            return "00000000";
        }
    }
}
