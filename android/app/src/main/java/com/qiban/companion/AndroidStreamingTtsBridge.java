package com.qiban.companion;

import java.io.IOException;
import java.util.UUID;
import org.json.JSONObject;

/**
 * Thin Android host bridge connecting {@link MainActivity} and {@link SpeechPlayer}
 * to the frozen {@code qiban-stream-tts/1} streaming TTS pipeline.
 * Holds zero strong references to {@link NeuralVoice} instances so {@link VoiceEnginePool}
 * LRU eviction (<= 3), 180s idle unload, and {@code onTrimMemory} reclaim work unchanged.
 */
final class AndroidStreamingTtsBridge implements AutoCloseable {
    private final MainActivity app;
    private final Object initLock = new Object();
    private volatile StreamingPcmPlayer player = null;
    private volatile StreamingTtsPipeline pipeline = null;
    private volatile boolean bluetoothOnly = false;
    private volatile boolean closed = false;

    private AndroidStreamingTtsBridge(MainActivity app) {
        this.app = app;
    }

    static AndroidStreamingTtsBridge attach(MainActivity app) {
        AndroidStreamingTtsBridge bridge = new AndroidStreamingTtsBridge(app);
        if (app != null && app.speech != null) {
            app.speech.streamingStopHook = bridge::stopFromSpeechPlayer;
        }
        return bridge;
    }

    static boolean handlesCommand(String command) {
        return command != null && StreamingTtsContract.COMMAND_NAMES.contains(command);
    }

    void updateBluetoothOnly(boolean enabled) {
        bluetoothOnly = enabled;
        StreamingTtsPipeline active = pipeline;
        if (active != null) {
            active.updateBluetoothOnly(enabled);
        }
    }

    void stopFromSpeechPlayer() {
        StreamingTtsPipeline active = pipeline;
        if (active != null) {
            active.bargeInNonBlocking(StreamingTtsContract.InterruptReason.EXPLICIT_STOP);
        }
    }

    JSONObject handleCommand(String command, JSONObject body) throws Exception {
        if (closed) {
            throw new IOException("流式语音模块已关闭。");
        }
        JSONObject req = body == null ? new JSONObject() : body;
        JSONObject speechPrefs = readSpeechPreferences();
        StreamingTtsPipeline pipe = ensurePipeline(speechPrefs);
        return switch (command) {
            case "streamStart" -> handleStreamStart(pipe, req, speechPrefs);
            case "streamAppend" -> handleStreamAppend(pipe, req);
            case "streamFinish" -> handleStreamFinish(pipe, req);
            case "streamCancel" -> handleStreamCancel(pipe, req);
            case "bargeIn" -> handleBargeIn(pipe, req);
            case "enqueueSpeakerTurn" -> handleEnqueueSpeakerTurn(pipe, req, speechPrefs);
            default -> throw new IOException("不支持的流式语音命令。");
        };
    }

    @Override
    public void close() {
        closed = true;
        StreamingTtsPipeline p;
        StreamingPcmPlayer pl;
        synchronized (initLock) {
            p = pipeline;
            pl = player;
            pipeline = null;
            player = null;
        }
        if (p != null) {
            p.close();
        }
        if (pl != null) {
            pl.close();
        }
    }

    private JSONObject handleStreamStart(
            StreamingTtsPipeline pipe,
            JSONObject req,
            JSONObject prefs
    ) {
        String turnId = resolveTurnId(req);
        String speakerId = resolveSpeakerId(req, prefs);
        StreamingTtsContract.Priority priority = StreamingTtsContract.Priority.parse(req.optString("priority", "userReply"));
        String lang = resolveLanguage(req, prefs);
        float speed = resolveSpeed(req, prefs);
        String emotion = SpokenDialogue.normalizeEmotion(req.optString("emotion", "neutral"));
        String intensity = resolveActingIntensity(req, prefs);
        boolean interruptExisting = req.optBoolean("interruptExisting", false);
        Boolean btOnly = req.has("bluetoothOnly") ? req.optBoolean("bluetoothOnly") : null;
        if (btOnly != null) {
            bluetoothOnly = btOnly;
        }
        pipe.updateVolume((float) prefs.optDouble("volume", 1.0));
        long epoch = pipe.streamStart(
                turnId, speakerId, priority, lang, speed, emotion, intensity, interruptExisting, btOnly
        );
        return MainActivity.json(
                "ok", true,
                "schema", StreamingTtsContract.SCHEMA,
                "turnId", turnId,
                "generationEpoch", epoch
        );
    }

    private JSONObject handleStreamAppend(StreamingTtsPipeline pipe, JSONObject req) {
        String turnId = req.optString("turnId", "");
        String delta = req.has("textDelta") ? req.optString("textDelta", "") : req.optString("text", "");
        pipe.streamAppend(turnId, delta);
        return MainActivity.json("ok", true, "turnId", turnId);
    }

    private JSONObject handleStreamFinish(StreamingTtsPipeline pipe, JSONObject req) {
        String turnId = req.optString("turnId", "");
        pipe.streamFinish(turnId);
        return MainActivity.json("ok", true, "turnId", turnId);
    }

    private JSONObject handleStreamCancel(StreamingTtsPipeline pipe, JSONObject req) {
        String turnId = req.optString("turnId", "");
        StreamingTtsContract.InterruptReason reason =
                StreamingTtsContract.InterruptReason.parse(req.optString("reason", "cancel_turn"));
        double cancelMs = pipe.streamCancel(turnId, reason);
        return MainActivity.json(
                "ok", true,
                "turnId", turnId,
                "cancelMs", StreamingTtsContract.round1(cancelMs)
        );
    }

    private JSONObject handleBargeIn(StreamingTtsPipeline pipe, JSONObject req) {
        StreamingTtsContract.InterruptReason reason =
                StreamingTtsContract.InterruptReason.parse(req.optString("reason", "user_barge_in"));
        double cancelMs = pipe.bargeIn(reason);
        return MainActivity.json(
                "ok", true,
                "cancelMs", StreamingTtsContract.round1(cancelMs),
                "generationEpoch", pipe.currentEpoch()
        );
    }

    private JSONObject handleEnqueueSpeakerTurn(
            StreamingTtsPipeline pipe,
            JSONObject req,
            JSONObject prefs
    ) {
        String turnId = resolveTurnId(req);
        String speakerId = resolveSpeakerId(req, prefs);
        String text = req.optString("text", "");
        StreamingTtsContract.Priority priority = StreamingTtsContract.Priority.parse(
                req.has("priority") ? req.optString("priority", "groupTurn") : "groupTurn"
        );
        String lang = resolveLanguage(req, prefs);
        float speed = resolveSpeed(req, prefs);
        String emotion = SpokenDialogue.normalizeEmotion(req.optString("emotion", "neutral"));
        String intensity = resolveActingIntensity(req, prefs);
        pipe.updateVolume((float) prefs.optDouble("volume", 1.0));
        long epoch = pipe.enqueueSpeakerTurn(
                turnId, speakerId, text, priority, lang, speed, emotion, intensity
        );
        return MainActivity.json("ok", true, "turnId", turnId, "generationEpoch", epoch);
    }

    private StreamingTtsPipeline ensurePipeline(JSONObject speechPrefs) {
        StreamingTtsPipeline existing = pipeline;
        if (existing != null) {
            return existing;
        }
        synchronized (initLock) {
            if (pipeline != null) {
                return pipeline;
            }
            StreamingPcmPlayer createdPlayer = new StreamingPcmPlayer(
                    app,
                    () -> app.sensors != null && app.sensors.isVoiceCallActive(),
                    level -> app.speechEvent(MainActivity.json("type", "level", "value", level)),
                    () -> {
                        StreamingTtsPipeline p = pipeline;
                        if (p != null) {
                            p.bargeInNonBlocking(StreamingTtsContract.InterruptReason.AUDIO_ROUTE_BLOCKED);
                        }
                    }
            );
            createdPlayer.updateBluetoothOnly(bluetoothOnly);
            createdPlayer.updateVolume((float) speechPrefs.optDouble("volume", 1.0));

            StreamingTtsPipeline createdPipeline = new StreamingTtsPipeline(
                    this::synthesizeChunkOnPool,
                    createdPlayer,
                    CoreDiagnostics.STREAMING_TTS_TELEMETRY,
                    event -> app.speechEvent(event.toBridgeJson()),
                    busy -> {
                        if (app.speech != null) {
                            app.speech.streamingBusy = busy;
                            if (!busy) {
                                app.speech.localVoicePool.scheduleIdleCheckIfNeeded();
                            }
                        }
                        if (app.sensors != null) {
                            app.sensors.speechChanged();
                        }
                    }
            );
            player = createdPlayer;
            pipeline = createdPipeline;
            return createdPipeline;
        }
    }

    private StreamingTtsContract.SynthOutput synthesizeChunkOnPool(
            StreamingTtsContract.SynthRequest req,
            StreamingTtsContract.CancellationFlag flag
    ) throws Exception {
        SpeechPlayer speech = app.speech;
        if (speech == null) {
            throw new IOException("离线语音引擎未就绪。");
        }
        JSONObject prefs = readSpeechPreferences();
        String computeMode = prefs.optString("computeMode", "automatic");
        String cleanId = stripVoicePrefix(req.speakerId());
        if (cleanId.isEmpty() || "auto".equals(cleanId)) {
            cleanId = stripVoicePrefix(prefs.optString("voiceID", ""));
        }
        if (cleanId.startsWith("system.")) {
            throw new IOException("流式语音仅支持已导入的离线训练音色。");
        }
        long t0 = System.nanoTime();
        speech.localSynthGate.acquire();
        speech.synthInFlight.incrementAndGet();
        speech.localVoicePool.onActivityStarted();
        String breadcrumbVoice = cleanId;
        try {
            flag.check();
            CoreDiagnostics.recordBreadcrumb(speech.context.getCacheDir(), breadcrumbVoice, "stream-synth", "running");
            NeuralVoice engine = speech.acquireVoiceForStreaming(cleanId, req.language(), computeMode);
            breadcrumbVoice = engine.getVoiceID();
            float[] pcm = engine.synthesizeStreamingPcm(
                    req.text(),
                    req.speed(),
                    req.emotion(),
                    req.actingIntensity(),
                    flag::isCancelled
            );
            CoreDiagnostics.recordBreadcrumb(speech.context.getCacheDir(), breadcrumbVoice, "finished", "complete");
            double synthMs = (System.nanoTime() - t0) / 1_000_000.0;
            return new StreamingTtsContract.SynthOutput(
                    pcm,
                    StreamingTtsContract.CANONICAL_SAMPLE_RATE,
                    "hq:" + breadcrumbVoice,
                    synthMs
            );
        } catch (Exception | LinkageError e) {
            String state = (e instanceof InterruptedException || flag.isCancelled()) ? "cancelled" : "failed";
            CoreDiagnostics.recordBreadcrumb(speech.context.getCacheDir(), breadcrumbVoice, "finished", state);
            throw e;
        } finally {
            speech.localVoicePool.onActivityFinished();
            speech.synthInFlight.decrementAndGet();
            speech.localSynthGate.release();
        }
    }

    private JSONObject readSpeechPreferences() {
        try {
            if (app != null && app.speech != null) {
                return app.speech.store().settings().getJSONObject("speech");
            }
        } catch (Exception ignored) {
        }
        return new JSONObject();
    }

    private static String resolveTurnId(JSONObject req) {
        String id = req.optString("turnId", "").trim();
        return id.isEmpty() ? UUID.randomUUID().toString() : id;
    }

    private static String resolveSpeakerId(JSONObject req, JSONObject prefs) {
        String raw = req.optString("speakerId", "").trim();
        if (raw.isEmpty()) {
            raw = req.optString("voiceID", "").trim();
        }
        return raw.isEmpty() ? prefs.optString("voiceID", "") : raw;
    }

    private static String resolveLanguage(JSONObject req, JSONObject prefs) {
        String lang = req.optString("language", "").trim();
        return lang.isEmpty() ? prefs.optString("language", "zh") : lang;
    }

    private static float resolveSpeed(JSONObject req, JSONObject prefs) {
        double raw = req.has("speed") ? req.optDouble("speed", 1.0) : prefs.optDouble("speed", 1.0);
        if (!Double.isFinite(raw)) {
            return 1.0f;
        }
        return (float) Math.max(0.7, Math.min(1.3, raw));
    }

    private static String resolveActingIntensity(JSONObject req, JSONObject prefs) {
        String raw = req.optString("actingIntensity", "").trim();
        if (raw.isEmpty()) {
            raw = prefs.optString("actingIntensity", "delicate");
        }
        return SpokenDialogue.normalizeActingIntensity(raw);
    }

    private static String stripVoicePrefix(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        if (trimmed.startsWith("qwen3:")) {
            return trimmed.substring(6);
        }
        if (trimmed.startsWith("hq:")) {
            return trimmed.substring(3);
        }
        if (trimmed.startsWith("fast:")) {
            return trimmed.substring(5);
        }
        return trimmed;
    }
}
