package com.qiban.companion;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Frozen five-variant lightweight bridge events for {@code qiban-stream-tts/1}.
 * All variants serialize with {@code type: "streamingTts"} for {@code window.QibanNative.receive(event)}.
 * Strictly pure JVM (zero {@code android.*} imports).
 */
final class StreamingTtsEvent {
    enum Kind {
        CHUNK_READY("chunkReady"),
        PLAYBACK_STARTED("playbackStarted"),
        TURN_FINISHED("turnFinished"),
        INTERRUPTED("interrupted"),
        ERROR("error");

        final String wireName;

        Kind(String wireName) {
            this.wireName = wireName;
        }
    }

    final Kind kind;
    final String turnId;
    final String speakerId;
    final int chunkIndex;
    final String text;
    final int sampleRate;
    final int frameCount;
    final double synthMs;
    final double ttfaMs;
    final int firstChunkChars;
    final int chunkCount;
    final StreamingTtsContract.InterruptReason reason;
    final double cancelMs;
    final String message;
    final long generationEpoch;

    private StreamingTtsEvent(
            Kind kind,
            String turnId,
            String speakerId,
            int chunkIndex,
            String text,
            int sampleRate,
            int frameCount,
            double synthMs,
            double ttfaMs,
            int firstChunkChars,
            int chunkCount,
            StreamingTtsContract.InterruptReason reason,
            double cancelMs,
            String message,
            long generationEpoch
    ) {
        this.kind = kind;
        this.turnId = turnId;
        this.speakerId = speakerId;
        this.chunkIndex = chunkIndex;
        this.text = text;
        this.sampleRate = sampleRate;
        this.frameCount = frameCount;
        this.synthMs = synthMs;
        this.ttfaMs = ttfaMs;
        this.firstChunkChars = firstChunkChars;
        this.chunkCount = chunkCount;
        this.reason = reason;
        this.cancelMs = cancelMs;
        this.message = message;
        this.generationEpoch = generationEpoch;
    }

    static StreamingTtsEvent chunkReady(
            String turnId,
            String speakerId,
            int chunkIndex,
            String text,
            int sampleRate,
            int frameCount,
            double synthMs,
            long generationEpoch
    ) {
        return new StreamingTtsEvent(
                Kind.CHUNK_READY,
                turnId,
                speakerId,
                chunkIndex,
                text == null ? "" : text,
                sampleRate,
                frameCount,
                synthMs,
                0.0,
                0,
                0,
                null,
                0.0,
                null,
                generationEpoch
        );
    }

    static StreamingTtsEvent playbackStarted(
            String turnId,
            String speakerId,
            double ttfaMs,
            int firstChunkChars,
            long generationEpoch
    ) {
        return new StreamingTtsEvent(
                Kind.PLAYBACK_STARTED,
                turnId,
                speakerId,
                0,
                "",
                0,
                0,
                0.0,
                ttfaMs,
                firstChunkChars,
                0,
                null,
                0.0,
                null,
                generationEpoch
        );
    }

    static StreamingTtsEvent turnFinished(
            String turnId,
            String speakerId,
            int chunkCount,
            long generationEpoch
    ) {
        return new StreamingTtsEvent(
                Kind.TURN_FINISHED,
                turnId,
                speakerId,
                0,
                "",
                0,
                0,
                0.0,
                0.0,
                0,
                chunkCount,
                null,
                0.0,
                null,
                generationEpoch
        );
    }

    static StreamingTtsEvent interrupted(
            String turnId,
            StreamingTtsContract.InterruptReason reason,
            double cancelMs,
            long generationEpoch
    ) {
        return new StreamingTtsEvent(
                Kind.INTERRUPTED,
                turnId,
                null,
                0,
                "",
                0,
                0,
                0.0,
                0.0,
                0,
                0,
                reason == null ? StreamingTtsContract.InterruptReason.EXPLICIT_STOP : reason,
                cancelMs,
                null,
                generationEpoch
        );
    }

    static StreamingTtsEvent error(String turnId, String message, long generationEpoch) {
        return new StreamingTtsEvent(
                Kind.ERROR,
                turnId,
                null,
                0,
                "",
                0,
                0,
                0.0,
                0.0,
                0,
                0,
                null,
                0.0,
                message == null ? "" : message,
                generationEpoch
        );
    }

    JSONObject toBridgeJson() {
        JSONObject out = new JSONObject();
        try {
            out.put("type", "streamingTts");
            out.put("event", kind.wireName);
            out.put("turnId", turnId == null ? JSONObject.NULL : turnId);
            out.put("generationEpoch", generationEpoch);
            switch (kind) {
                case CHUNK_READY -> {
                    out.put("speakerId", speakerId == null ? "" : speakerId);
                    out.put("chunkIndex", chunkIndex);
                    out.put("charCount", text.codePointCount(0, text.length()));
                    out.put("sampleRate", sampleRate);
                    out.put("frameCount", frameCount);
                    out.put("synthMs", StreamingTtsContract.round1(synthMs));
                }
                case PLAYBACK_STARTED -> {
                    out.put("speakerId", speakerId == null ? "" : speakerId);
                    out.put("ttfaMs", StreamingTtsContract.round1(ttfaMs));
                    out.put("firstChunkChars", firstChunkChars);
                }
                case TURN_FINISHED -> {
                    out.put("speakerId", speakerId == null ? "" : speakerId);
                    out.put("chunkCount", chunkCount);
                }
                case INTERRUPTED -> {
                    out.put("reason", reason.wireName);
                    out.put("cancelMs", StreamingTtsContract.round1(cancelMs));
                }
                case ERROR -> out.put("message", message == null ? "" : message);
            }
        } catch (JSONException ignored) {
        }
        return out;
    }
}
