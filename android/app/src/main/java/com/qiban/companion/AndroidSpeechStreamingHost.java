package com.qiban.companion;

import java.util.List;
import java.util.UUID;
import org.json.JSONObject;

/**
 * Thin Android host routing local offline Home speech ({@link SpeechPlayer#speak})
 * onto {@link StreamingTtsPipeline} for fast two-tier TTFA, zero-WAV PCM streaming,
 * 20ms fade-out barge-in, mouth-level sync, Bluetooth privacy, and VoiceEnginePool idle reclaim.
 */
final class AndroidSpeechStreamingHost {
    private final MainActivity app;
    private final AndroidStreamingTtsBridge bridge;
    private final Object lock = new Object();

    private long sessionEpoch = 0L;
    private String activeTurnId = null;
    private String activeSpeechId = "";
    private Runnable activeActualStart = null;
    private boolean actualStartFired = false;

    AndroidSpeechStreamingHost(MainActivity app, AndroidStreamingTtsBridge bridge) {
        this.app = app;
        this.bridge = bridge;
    }

    boolean trySpeakSegments(
            String speechId,
            String selectedVoiceId,
            List<SpokenDialogue.Segment> segments,
            String language,
            JSONObject speechPrefs,
            String emotionOverride,
            String actingIntensity,
            Runnable actualStart
    ) {
        if (segments == null || segments.isEmpty()) {
            return false;
        }
        StringBuilder joined = new StringBuilder();
        String domEmo = emotionOverride == null ? "neutral" : emotionOverride;
        for (SpokenDialogue.Segment seg : segments) {
            if (joined.length() > 0) {
                joined.append(' ');
            }
            joined.append(seg.text());
            if ("neutral".equals(domEmo) && !"neutral".equals(seg.emotion())) {
                domEmo = seg.emotion();
            }
        }
        String speaker = selectedVoiceId != null
                && (selectedVoiceId.startsWith("hq:") || selectedVoiceId.startsWith("fast:"))
                ? selectedVoiceId
                : ("hq:" + (selectedVoiceId == null ? "" : selectedVoiceId));
        float speed = speechPrefs == null ? 1.0f : (float) speechPrefs.optDouble("speed", 1.0);
        float volume = speechPrefs == null ? 1.0f : (float) speechPrefs.optDouble("volume", 1.0);
        return trySpeak(speechId, speaker, joined.toString(), language, speed, domEmo, actingIntensity, volume, actualStart);
    }

    boolean trySpeak(
            String speechId,
            String speakerId,
            String text,
            String language,
            float speed,
            String emotion,
            String actingIntensity,
            float volume,
            Runnable actualStart
    ) {
        if (app == null || bridge == null || text == null || text.trim().isEmpty()) {
            return false;
        }
        String baseId = (speechId == null || speechId.isEmpty()) ? UUID.randomUUID().toString() : speechId;
        String turnId = "home_" + baseId + "_" + UUID.randomUUID().toString().substring(0, 6);
        long localEpoch;
        synchronized (lock) {
            localEpoch = ++sessionEpoch;
            activeTurnId = turnId;
            activeSpeechId = speechId == null ? "" : speechId;
            activeActualStart = actualStart;
            actualStartFired = false;
        }
        if (!isEpochCurrent(localEpoch)) {
            return false;
        }
        emitSpeech(speechId == null ? "" : speechId, true, "正在流式合成语音");
        if (!isEpochCurrent(localEpoch)) {
            return false;
        }
        boolean accepted = bridge.speakHomeTurn(
                turnId, speakerId, text, language, speed, emotion, actingIntensity, volume,
                () -> isEpochCurrent(localEpoch)
        );
        if (!isEpochCurrent(localEpoch)) {
            if (accepted) {
                bridge.cancelHomeTurn(turnId);
            }
            return false;
        }
        if (!accepted) {
            clearIfMatching(turnId, localEpoch);
            emitSpeech(speechId == null ? "" : speechId, false, "");
        }
        return accepted;
    }

    void onStop() {
        synchronized (lock) {
            sessionEpoch++;
            activeTurnId = null;
            activeSpeechId = "";
            activeActualStart = null;
            actualStartFired = false;
        }
    }

    private boolean isEpochCurrent(long epoch) {
        synchronized (lock) {
            return sessionEpoch == epoch;
        }
    }

    boolean isHomeTurn(String turnId) {
        if (turnId == null || turnId.isEmpty()) {
            return false;
        }
        if (turnId.startsWith("home_")) {
            return true;
        }
        synchronized (lock) {
            return turnId.equals(activeTurnId);
        }
    }

    void onPipelineEvent(StreamingTtsEvent event) {
        if (event == null) {
            return;
        }
        String matchedSpeechId = null;
        Runnable startToRun = null;
        boolean terminal = false;
        String errorText = null;
        synchronized (lock) {
            if (activeTurnId == null) {
                return;
            }
            boolean matches = activeTurnId.equals(event.turnId)
                    || (event.turnId == null && event.kind == StreamingTtsEvent.Kind.INTERRUPTED);
            if (!matches) {
                return;
            }
            matchedSpeechId = activeSpeechId;
            if (event.kind == StreamingTtsEvent.Kind.PLAYBACK_STARTED) {
                if (!actualStartFired) {
                    actualStartFired = true;
                    startToRun = activeActualStart;
                }
            } else if (event.kind == StreamingTtsEvent.Kind.TURN_FINISHED
                    || event.kind == StreamingTtsEvent.Kind.INTERRUPTED
                    || event.kind == StreamingTtsEvent.Kind.ERROR) {
                terminal = true;
                if (event.kind == StreamingTtsEvent.Kind.ERROR
                        && event.message != null && !event.message.isEmpty()) {
                    errorText = "语音失败：" + event.message;
                }
                activeTurnId = null;
                activeSpeechId = "";
                activeActualStart = null;
                actualStartFired = false;
            }
        }
        if (event.kind == StreamingTtsEvent.Kind.PLAYBACK_STARTED) {
            if (startToRun != null) {
                try {
                    startToRun.run();
                } catch (RuntimeException ignored) {
                }
            }
            emitSpeech(matchedSpeechId, true, "正在朗读");
        } else if (terminal) {
            if (app.speech != null) {
                app.speech.localVoicePool.scheduleIdleCheckIfNeeded();
            }
            app.speechEvent(MainActivity.json("type", "level", "value", 0.0));
            emitSpeech(matchedSpeechId, false, errorText == null ? "" : errorText);
        }
    }

    private void clearIfMatching(String turnId, long localEpoch) {
        synchronized (lock) {
            if (sessionEpoch == localEpoch && turnId.equals(activeTurnId)) {
                activeTurnId = null;
                activeSpeechId = "";
                activeActualStart = null;
                actualStartFired = false;
            }
        }
    }

    private void emitSpeech(String id, boolean busy, String status) {
        if (app != null) {
            app.speechEvent(MainActivity.json("type", "speech", "id", id, "busy", busy, "status", status));
        }
    }

    static String resolveTurnId(JSONObject req) {
        String id = req.optString("turnId", "").trim();
        return id.isEmpty() ? UUID.randomUUID().toString() : id;
    }

    static String resolveSpeakerId(JSONObject req, JSONObject prefs) {
        String raw = req.optString("speakerId", "").trim();
        if (raw.isEmpty()) {
            raw = req.optString("voiceID", "").trim();
        }
        return raw.isEmpty() ? prefs.optString("voiceID", "") : raw;
    }

    static String resolveLanguage(JSONObject req, JSONObject prefs) {
        String lang = req.optString("language", "").trim();
        return lang.isEmpty() ? prefs.optString("language", "zh") : lang;
    }

    static float resolveSpeed(JSONObject req, JSONObject prefs) {
        double raw = req.has("speed") ? req.optDouble("speed", 1.0) : prefs.optDouble("speed", 1.0);
        if (!Double.isFinite(raw)) {
            return 1.0f;
        }
        return (float) Math.max(0.7, Math.min(1.3, raw));
    }

    static String resolveActingIntensity(JSONObject req, JSONObject prefs) {
        String raw = req.optString("actingIntensity", "").trim();
        if (raw.isEmpty()) {
            raw = prefs.optString("actingIntensity", "delicate");
        }
        return SpokenDialogue.normalizeActingIntensity(raw);
    }

    static float[] padPcm(float[] src, int leadMs, int trailMs) {
        int lead = Math.max(0, leadMs * 32);
        int trail = Math.max(0, trailMs * 32);
        if (lead == 0 && trail == 0) {
            return src;
        }
        float[] out = new float[lead + src.length + trail];
        int fade = lead > 0 ? Math.min(src.length, 96) : 0;
        for (int i = 0; i < src.length; i++) {
            float g = (fade > 0 && i < fade) ? ((float) i / fade) : 1.0f;
            out[lead + i] = src[i] * g;
        }
        return out;
    }

    static byte[] encodeWav16(float[] samples, int rate) {
        int dataLen = samples.length * 2;
        byte[] out = new byte[44 + dataLen];
        out[0] = 'R';
        out[1] = 'I';
        out[2] = 'F';
        out[3] = 'F';
        putIntLE(out, 4, 36 + dataLen);
        out[8] = 'W';
        out[9] = 'A';
        out[10] = 'V';
        out[11] = 'E';
        out[12] = 'f';
        out[13] = 'm';
        out[14] = 't';
        out[15] = ' ';
        putIntLE(out, 16, 16);
        out[20] = 1;
        out[22] = 1;
        putIntLE(out, 24, rate);
        putIntLE(out, 28, rate * 2);
        out[32] = 2;
        out[34] = 16;
        out[36] = 'd';
        out[37] = 'a';
        out[38] = 't';
        out[39] = 'a';
        putIntLE(out, 40, dataLen);
        int pos = 44;
        for (float s : samples) {
            float c = Float.isFinite(s) ? Math.max(-1f, Math.min(1f, s)) : 0f;
            int v = (int) (c * 32767f);
            out[pos++] = (byte) (v & 0xff);
            out[pos++] = (byte) ((v >> 8) & 0xff);
        }
        return out;
    }

    private static void putIntLE(byte[] b, int o, int v) {
        b[o] = (byte) (v & 0xff);
        b[o + 1] = (byte) ((v >> 8) & 0xff);
        b[o + 2] = (byte) ((v >> 16) & 0xff);
        b[o + 3] = (byte) ((v >> 24) & 0xff);
    }
}
