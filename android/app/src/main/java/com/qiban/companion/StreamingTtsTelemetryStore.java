package com.qiban.companion;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Thread-safe pure-JVM telemetry store for {@code qiban-core-diag/1} {@code ttsOnnx} streaming fields:
 * {@code lastTtfaMs}, {@code lastFirstChunkChars}, {@code lastChunkCount},
 * {@code lastBargeInCancelMs}, and {@code lastPipelineMode}.
 */
final class StreamingTtsTelemetryStore implements StreamingTtsContract.TelemetrySink {
    private final Object lock = new Object();
    private Double lastTtfaMs = null;
    private Integer lastFirstChunkChars = null;
    private Integer lastChunkCount = null;
    private Double lastBargeInCancelMs = null;
    private StreamingTtsContract.PipelineMode lastPipelineMode = null;

    @Override
    public void recordPlaybackStarted(
            double ttfaMs,
            int firstChunkChars,
            StreamingTtsContract.PipelineMode mode
    ) {
        double safeTtfa = Double.isFinite(ttfaMs) ? Math.max(0.0, ttfaMs) : 0.0;
        int safeChars = Math.max(0, firstChunkChars);
        StreamingTtsContract.PipelineMode effectiveMode =
                mode == null ? StreamingTtsContract.PipelineMode.STREAMING : mode;
        synchronized (lock) {
            lastTtfaMs = safeTtfa;
            lastFirstChunkChars = safeChars;
            lastPipelineMode = effectiveMode;
        }
    }

    @Override
    public void recordTurnFinished(int chunkCount, StreamingTtsContract.PipelineMode mode) {
        int safeCount = Math.max(0, chunkCount);
        StreamingTtsContract.PipelineMode effectiveMode =
                mode == null ? StreamingTtsContract.PipelineMode.STREAMING : mode;
        synchronized (lock) {
            lastChunkCount = safeCount;
            lastPipelineMode = effectiveMode;
        }
    }

    @Override
    public void recordBargeIn(double cancelMs) {
        double safeCancel = Double.isFinite(cancelMs) ? Math.max(0.0, cancelMs) : 0.0;
        synchronized (lock) {
            lastBargeInCancelMs = safeCancel;
        }
    }

    @Override
    public void recordOneshotSynthesis(double elapsedMs, int chunkCount) {
        double safeElapsed = Double.isFinite(elapsedMs) ? Math.max(0.0, elapsedMs) : 0.0;
        int safeChunks = Math.max(1, chunkCount);
        synchronized (lock) {
            if (lastPipelineMode != StreamingTtsContract.PipelineMode.STREAMING) {
                lastPipelineMode = StreamingTtsContract.PipelineMode.ONESHOT;
            }
            if (lastTtfaMs == null) {
                lastTtfaMs = safeElapsed;
            }
            if (lastChunkCount == null) {
                lastChunkCount = safeChunks;
            }
        }
    }

    void reset() {
        synchronized (lock) {
            lastTtfaMs = null;
            lastFirstChunkChars = null;
            lastChunkCount = null;
            lastBargeInCancelMs = null;
            lastPipelineMode = null;
        }
    }

    void putInto(JSONObject target) {
        if (target == null) {
            return;
        }
        Double ttfa;
        Integer firstChars;
        Integer chunks;
        Double cancelMs;
        StreamingTtsContract.PipelineMode mode;
        synchronized (lock) {
            ttfa = lastTtfaMs;
            firstChars = lastFirstChunkChars;
            chunks = lastChunkCount;
            cancelMs = lastBargeInCancelMs;
            mode = lastPipelineMode;
        }
        try {
            target.put("lastTtfaMs", ttfa == null ? JSONObject.NULL : StreamingTtsContract.round1(ttfa));
            target.put("lastFirstChunkChars", firstChars == null ? JSONObject.NULL : firstChars);
            target.put("lastChunkCount", chunks == null ? JSONObject.NULL : chunks);
            target.put(
                    "lastBargeInCancelMs",
                    cancelMs == null ? JSONObject.NULL : StreamingTtsContract.round1(cancelMs)
            );
            target.put("lastPipelineMode", mode == null ? JSONObject.NULL : mode.wireName);
        } catch (JSONException ignored) {
        }
    }

    JSONObject snapshotJson() {
        JSONObject out = new JSONObject();
        putInto(out);
        return out;
    }
}
