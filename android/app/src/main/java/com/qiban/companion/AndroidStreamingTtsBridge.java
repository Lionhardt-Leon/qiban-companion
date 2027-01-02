package com.qiban.companion;

import java.io.IOException;
import java.util.function.BooleanSupplier;
import org.json.JSONObject;

/**
 * Thin Android host bridge connecting {@link MainActivity} and {@link SpeechPlayer}
 * to the frozen {@code qiban-stream-tts/1} streaming TTS pipeline.
 * Holds zero strong references to {@link NeuralVoice} instances so {@link VoiceEnginePool}
 * LRU eviction (<= 3), 180s idle unload, and {@code onTrimMemory} reclaim work unchanged.
 */
final class AndroidStreamingTtsBridge implements AutoCloseable {
    private final MainActivity app;
    private final AndroidSpeechStreamingHost homeHost;
    private final Object initLock = new Object();
    private volatile StreamingPcmPlayer player = null;
    private volatile StreamingTtsPipeline pipeline = null;
    private volatile boolean bluetoothOnly = false;
    private volatile boolean closed = false;

    private AndroidStreamingTtsBridge(MainActivity app) {
        this.app = app;
        this.homeHost = new AndroidSpeechStreamingHost(app, this);
    }

    static AndroidStreamingTtsBridge attach(MainActivity app) {
        AndroidStreamingTtsBridge bridge = new AndroidStreamingTtsBridge(app);
        if (app != null && app.speech != null) {
            app.speech.streamingStopHook = bridge::stopFromSpeechPlayer;
            app.speech.homeStreamingDelegate = bridge.homeHost;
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
        homeHost.onStop();
        StreamingTtsPipeline active = pipeline;
        if (active != null) {
            active.bargeInNonBlocking(StreamingTtsContract.InterruptReason.EXPLICIT_STOP);
        }
    }

    boolean speakHomeTurn(
            String turnId, String speakerId, String text, String language,
            float speed, String emotion, String actingIntensity, float volume,
            BooleanSupplier stillCurrent
    ) {
        if (closed) {
            return false;
        }
        JSONObject prefs = readSpeechPreferences();
        StreamingTtsPipeline pipe;
        try {
            pipe = ensurePipeline(prefs);
        } catch (IOException ignored) {
            return false;
        }
        if (pipe == null || closed || (stillCurrent != null && !stillCurrent.getAsBoolean())) {
            return false;
        }
        pipe.updateVolume(volume);
        pipe.speakFullText(
                turnId, speakerId, text, StreamingTtsContract.Priority.USER_REPLY,
                language, speed, emotion, actingIntensity, true, null
        );
        return true;
    }

    void cancelHomeTurn(String turnId) {
        StreamingTtsPipeline active = pipeline;
        if (active != null && turnId != null && !turnId.isEmpty()) {
            active.streamCancel(turnId, StreamingTtsContract.InterruptReason.EXPLICIT_STOP);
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
        homeHost.onStop();
        String turnId = AndroidSpeechStreamingHost.resolveTurnId(req);
        String speakerId = AndroidSpeechStreamingHost.resolveSpeakerId(req, prefs);
        StreamingTtsContract.Priority priority = StreamingTtsContract.Priority.parse(req.optString("priority", "userReply"));
        String lang = AndroidSpeechStreamingHost.resolveLanguage(req, prefs);
        float speed = AndroidSpeechStreamingHost.resolveSpeed(req, prefs);
        String emotion = SpokenDialogue.normalizeEmotion(req.optString("emotion", "neutral"));
        String intensity = AndroidSpeechStreamingHost.resolveActingIntensity(req, prefs);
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
        homeHost.onStop();
        StreamingTtsContract.InterruptReason reason =
                StreamingTtsContract.InterruptReason.parse(req.optString("reason", "user_barge_in"));
        StreamingTtsArbiterModels.BargeInResult res = pipe.bargeInWithStatus(reason);
        boolean hadLegacy = app != null && app.speech != null && app.speech.cancelAllLegacySyntheses();
        return MainActivity.json(
                "ok", true,
                "idle", res.idle() && !hadLegacy,
                "cancelMs", StreamingTtsContract.round1(res.cancelMs()),
                "generationEpoch", res.generationEpoch()
        );
    }

    private JSONObject handleEnqueueSpeakerTurn(
            StreamingTtsPipeline pipe,
            JSONObject req,
            JSONObject prefs
    ) {
        homeHost.onStop();
        String turnId = AndroidSpeechStreamingHost.resolveTurnId(req);
        String speakerId = AndroidSpeechStreamingHost.resolveSpeakerId(req, prefs);
        String text = req.optString("text", "");
        StreamingTtsContract.Priority priority = StreamingTtsContract.Priority.parse(
                req.has("priority") ? req.optString("priority", "groupTurn") : "groupTurn"
        );
        String lang = AndroidSpeechStreamingHost.resolveLanguage(req, prefs);
        float speed = AndroidSpeechStreamingHost.resolveSpeed(req, prefs);
        String emotion = SpokenDialogue.normalizeEmotion(req.optString("emotion", "neutral"));
        String intensity = AndroidSpeechStreamingHost.resolveActingIntensity(req, prefs);
        Boolean btOnly = req.has("bluetoothOnly") ? req.optBoolean("bluetoothOnly") : null;
        if (btOnly != null) {
            bluetoothOnly = btOnly;
        }
        pipe.updateVolume((float) prefs.optDouble("volume", 1.0));
        long epoch = pipe.enqueueSpeakerTurn(
                turnId, speakerId, text, priority, lang, speed, emotion, intensity, btOnly
        );
        return MainActivity.json("ok", true, "turnId", turnId, "generationEpoch", epoch);
    }

    private StreamingTtsPipeline ensurePipeline(JSONObject speechPrefs) throws IOException {
        if (closed) {
            throw new IOException("流式语音模块已关闭。");
        }
        StreamingTtsPipeline existing = pipeline;
        if (existing != null) {
            return existing;
        }
        synchronized (initLock) {
            if (closed) {
                throw new IOException("流式语音模块已关闭。");
            }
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
                    event -> {
                        homeHost.onPipelineEvent(event);
                        if (!homeHost.isHomeTurn(event.turnId)) {
                            app.speechEvent(event.toBridgeJson());
                        }
                    },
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

    private static String stripVoicePrefix(String raw) {
        return VoiceEmotionRefStore.normalizeVoiceID(raw);
    }
}
