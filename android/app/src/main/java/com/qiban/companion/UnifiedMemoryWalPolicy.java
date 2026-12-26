package com.qiban.companion;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure-JVM WAL checkpoint throttling, coalescing, busy-degradation policy, and
 * diagnostics JSON formatter aligned with iOS UnifiedMemoryWalCheckpointer.swift.
 */
final class UnifiedMemoryWalPolicy {
    static final long DEFAULT_PASSIVE_THRESHOLD_BYTES = 512L * 1024L;
    static final long DEFAULT_PASSIVE_COOLDOWN_MS = 2_000L;
    static final int DEFAULT_BUSY_TIMEOUT_MS = 250;

    enum Mode {
        PASSIVE("PASSIVE", "PRAGMA wal_checkpoint(PASSIVE);"),
        TRUNCATE("TRUNCATE", "PRAGMA wal_checkpoint(TRUNCATE);");

        final String wireName;
        final String pragmaSql;

        Mode(String wireName, String pragmaSql) {
            this.wireName = wireName;
            this.pragmaSql = pragmaSql;
        }
    }

    record CheckpointResult(
            Mode mode,
            boolean executedOnMainThread,
            boolean busy,
            int logFrames,
            int checkpointedFrames,
            boolean succeeded,
            String at
    ) {
        JSONObject toJson() {
            JSONObject out = new JSONObject();
            try {
                out.put("mode", mode.wireName);
                out.put("executedOnMainThread", executedOnMainThread);
                out.put("busy", busy);
                out.put("logFrames", logFrames);
                out.put("checkpointedFrames", checkpointedFrames);
                out.put("succeeded", succeeded);
                out.put("at", at);
            } catch (JSONException ignored) {
            }
            return out;
        }

        static CheckpointResult skipped(Mode mode) {
            return new CheckpointResult(mode, false, false, -1, -1, false, isoNow());
        }

        static CheckpointResult busyResult(Mode mode, boolean onMainThread) {
            return new CheckpointResult(mode, onMainThread, true, -1, -1, false, isoNow());
        }

        static CheckpointResult failedResult(Mode mode, boolean onMainThread) {
            return new CheckpointResult(mode, onMainThread, false, -1, -1, false, isoNow());
        }

        static CheckpointResult fromPragmaRow(
                Mode mode,
                boolean onMainThread,
                int busyFlag,
                int logFrames,
                int checkpointedFrames
        ) {
            boolean isBusy = busyFlag != 0;
            return new CheckpointResult(mode, onMainThread, isBusy, logFrames, checkpointedFrames, !isBusy, isoNow());
        }
    }

    private final Object stateLock = new Object();
    private final long passiveThresholdBytes;
    private final long minPassiveIntervalMs;

    private boolean passivePending = false;
    private boolean truncatePending = false;
    private boolean closed = false;
    private long lastPassiveCompletedAtMs = 0L;
    private CheckpointResult lastResult = null;

    UnifiedMemoryWalPolicy() {
        this(DEFAULT_PASSIVE_THRESHOLD_BYTES, DEFAULT_PASSIVE_COOLDOWN_MS);
    }

    UnifiedMemoryWalPolicy(long passiveThresholdBytes, long minPassiveIntervalMs) {
        this.passiveThresholdBytes = Math.max(4096L, passiveThresholdBytes);
        this.minPassiveIntervalMs = Math.max(0L, minPassiveIntervalMs);
    }

    long passiveThresholdBytes() {
        return passiveThresholdBytes;
    }

    boolean trySchedulePassive(long walBytes, long nowMs) {
        if (walBytes < passiveThresholdBytes) {
            return false;
        }
        synchronized (stateLock) {
            if (closed || passivePending || truncatePending) {
                return false;
            }
            if (lastPassiveCompletedAtMs > 0L
                    && minPassiveIntervalMs > 0L
                    && nowMs >= lastPassiveCompletedAtMs
                    && (nowMs - lastPassiveCompletedAtMs) < minPassiveIntervalMs) {
                return false;
            }
            passivePending = true;
            return true;
        }
    }

    boolean tryScheduleTruncate(boolean coalesceDuplicates) {
        synchronized (stateLock) {
            if (closed) {
                return false;
            }
            if (coalesceDuplicates && truncatePending) {
                return false;
            }
            truncatePending = true;
            return true;
        }
    }

    boolean beginExecution(Mode mode) {
        synchronized (stateLock) {
            if (mode == Mode.PASSIVE) {
                passivePending = false;
            } else {
                truncatePending = false;
                passivePending = false;
            }
            return !closed;
        }
    }

    void recordResult(CheckpointResult result, long nowMs) {
        if (result == null) {
            return;
        }
        synchronized (stateLock) {
            lastResult = result;
            if (result.mode() == Mode.PASSIVE) {
                lastPassiveCompletedAtMs = nowMs;
            }
        }
    }

    void markClosed() {
        synchronized (stateLock) {
            closed = true;
            passivePending = false;
            truncatePending = false;
        }
    }

    boolean isClosed() {
        synchronized (stateLock) {
            return closed;
        }
    }

    CheckpointResult lastResult() {
        synchronized (stateLock) {
            return lastResult;
        }
    }

    static boolean isBusyException(Throwable error) {
        Throwable cur = error;
        while (cur != null) {
            String cls = cur.getClass().getSimpleName().toLowerCase(Locale.ROOT);
            if (cls.contains("locked") || cls.contains("busy")) {
                return true;
            }
            String msg = cur.getMessage();
            if (msg != null) {
                String lower = msg.toLowerCase(Locale.ROOT);
                if (lower.contains("sqlite_busy")
                        || lower.contains("sqlite_locked")
                        || lower.contains("database is locked")
                        || lower.contains("database table is locked")) {
                    return true;
                }
            }
            cur = cur.getCause();
        }
        return false;
    }

    static JSONObject buildDiagnosticsJson(
            UnifiedMemoryCore.StorageMetrics metrics,
            CheckpointResult lastCheckpoint
    ) {
        UnifiedMemoryCore.StorageMetrics safe =
                metrics != null ? metrics : UnifiedMemoryCore.StorageMetrics.unsupported();
        long dbBytes = Math.max(0L, safe.dbBytes());
        long walBytes = Math.max(0L, safe.walBytes());
        long shmBytes = Math.max(0L, safe.shmBytes());
        long totalBytes = dbBytes + walBytes + shmBytes;
        double ratio = dbBytes > 0L ? Math.round(((double) walBytes / (double) dbBytes) * 100.0) / 100.0 : 0.0;

        JSONObject out = new JSONObject();
        try {
            out.put("supported", safe.supported());
            out.put("engine", safe.engine().wireName);
            out.put("dbBytes", dbBytes);
            out.put("walBytes", walBytes);
            out.put("shmBytes", shmBytes);
            out.put("totalBytes", totalBytes);
            out.put("walToDbRatio", ratio);
            out.put("entryCount", Math.max(0, safe.entryCount()));
            if (lastCheckpoint != null) {
                out.put("lastCheckpoint", lastCheckpoint.toJson());
            }
        } catch (JSONException ignored) {
        }
        return out;
    }

    static String isoNow() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }
}
