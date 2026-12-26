package com.qiban.companion;

import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;
import org.json.JSONObject;

/**
 * Staged GPT-SoVITS V2 offline voice synthesizer matching iOS {@code OfflineVoiceEngine}.
 * Lazily reuses per-voice ONNX sessions via {@link NeuralVoiceSessionHolder}, exposes direct
 * Float32 PCM streaming output, and enforces post-G2P, post-BERT, and per-step cancellation checks.
 */
final class NeuralVoice implements AutoCloseable {
    record Spectrogram(float[] data, long[] shape) {}
    record RefFeature(
            long[] phones, float[] bert, long[] prompt, long[] promptShape,
            float[] spectrogram, long[] spectrogramShape, String mode, String sourceTag
    ) {}
    private record TextPhones(long[] phones, float[] features) {}

    private static final Object G2P_LOCK = new Object();
    private static String lastG2PResources = "";
    private static String lastG2PConfig = "";

    static Spectrogram wavSpectrogram(File wavFile) throws IOException {
        return computeSpectrogram(VoiceEmotionRefStore.decodeAudioFileToMono32k(wavFile));
    }

    static Spectrogram computeSpectrogram(float[] samples) throws IOException {
        return NeuralVoiceFrontend.computeSpectrogram(samples);
    }

    static String refCacheKey(String voiceID, String emotion) {
        return VoiceEmotionRefStore.normalizeVoiceID(voiceID) + ":" + SpokenDialogue.normalizeEmotion(emotion);
    }

    static boolean isSharedBertResident() {
        return NeuralVoiceOrtRunner.isSharedBertResident();
    }

    static void releaseSharedBert() {
        NeuralVoiceOrtRunner.releaseSharedBert();
    }

    static void invalidateSharedSessions() {
        synchronized (G2P_LOCK) {
            lastG2PResources = "";
            lastG2PConfig = "";
        }
        releaseSharedBert();
    }

    static String sharedBertCacheKey(File bertFile, boolean accelerated, int threads) {
        return bertFile.getAbsolutePath() + "|" + bertFile.lastModified() + "|" + accelerated + "|" + threads;
    }

    static boolean closeResourcesOnce(AtomicBoolean closedFlag, Map<?, ?> cache, AutoCloseable... ownedHandles) {
        return NeuralVoiceSessionHolder.closeResourcesOnce(closedFlag, cache, ownedHandles);
    }

    private final OrtEnvironment env = OrtEnvironment.getEnvironment();
    private final File root;
    private final File model;
    private final String voiceID;
    private final String language;
    private final RefFeature defaultRef;
    private final VoiceEmotionRefStore emotionRefStore;
    private final Map<String, RefFeature> refFeatureCache = new ConcurrentHashMap<>();
    private final AtomicBoolean closed = new AtomicBoolean(false);
    private final NeuralVoiceSessionHolder sessionHolder;
    private final JSONObject vocabulary;
    private final boolean accelerated;
    private final int threads;
    private final Random random = new SecureRandom();
    private volatile String lastRunBackend = "CPU";
    private volatile boolean lastRunFallback = false;

    NeuralVoice(File root, String language, boolean accelerated, int threads) throws Exception {
        this(root, language, "voices/" + language, accelerated, threads);
    }

    NeuralVoice(File root, String language, String voiceDir, boolean accelerated, int threads) throws Exception {
        this(root, "voice." + language, language, voiceDir, accelerated, threads, null);
    }

    NeuralVoice(
            File root, String voiceID, String language, String voiceDir,
            boolean accelerated, int threads, VoiceEmotionRefStore emotionRefStore
    ) throws Exception {
        this.root = root;
        this.voiceID = (voiceID == null || voiceID.isEmpty())
                ? ("voice." + language)
                : VoiceEmotionRefStore.normalizeVoiceID(voiceID);
        this.language = language;
        this.accelerated = accelerated;
        this.threads = threads;
        this.emotionRefStore = emotionRefStore;
        this.model = new File(root, (voiceDir == null || voiceDir.isEmpty()) ? ("voices/" + language) : voiceDir);
        this.defaultRef = NeuralVoiceFrontend.loadDefaultReference(model);
        this.refFeatureCache.put(refCacheKey(this.voiceID, "neutral"), defaultRef);
        this.sessionHolder = new NeuralVoiceSessionHolder(env, model, accelerated, threads);
        synchronized (G2P_LOCK) {
            ensureG2PInitializedLocked();
        }
        this.vocabulary = "zh".equals(language)
                ? FilesSupport.json(new File(root, "shared/tokenizer.json"), 4 * 1024 * 1024)
                        .getJSONObject("model").getJSONObject("vocab")
                : null;
    }

    String getVoiceID() {
        return voiceID;
    }

    boolean isClosed() {
        return closed.get();
    }

    @Override
    public void close() {
        closeResourcesOnce(closed, refFeatureCache, sessionHolder);
    }

    void invalidateEmotionRefCache(String emotion) {
        if (emotion == null || emotion.isEmpty()) {
            for (String emo : VoiceEmotionRefStore.NON_NEUTRAL_EMOTIONS) {
                refFeatureCache.remove(refCacheKey(voiceID, emo));
            }
            return;
        }
        String norm = SpokenDialogue.normalizeEmotion(emotion);
        for (String emo : VoiceEmotionRefStore.NON_NEUTRAL_EMOTIONS) {
            if (emo.equals(norm) || VoiceEmotionRefStore.fallbackChain(emo).contains(norm)) {
                refFeatureCache.remove(refCacheKey(voiceID, emo));
            }
        }
    }

    float[] synthesize(String text, float speed, AtomicBoolean cancelled) throws Exception {
        return synthesize(text, speed, "neutral", "delicate", cancelled);
    }

    float[] synthesize(String text, float speed, String emotion, String actingIntensity, AtomicBoolean cancelled)
            throws Exception {
        BooleanSupplier checkFn = cancelled == null ? () -> false : cancelled::get;
        return synthesizePcm(text, speed, emotion, actingIntensity, checkFn, false);
    }

    float[] synthesizeStreamingPcm(
            String text, float speed, String emotion, String actingIntensity, BooleanSupplier cancelled
    ) throws Exception {
        return synthesizePcm(text, speed, emotion, actingIntensity, cancelled, true);
    }

    private float[] synthesizePcm(
            String text, float speed, String emotion, String actingIntensity,
            BooleanSupplier cancelled, boolean streaming
    ) throws Exception {
        if (closed.get()) {
            throw new InterruptedException("语音引擎已释放。");
        }
        long t0 = System.nanoTime();
        lastRunBackend = "CPU(" + threads + "T)";
        lastRunFallback = false;
        NeuralVoiceOrtRunner.checkCancelled(cancelled);
        SpokenDialogue.Prosody prosody = SpokenDialogue.prosodyFor(emotion, actingIntensity);
        float baseSpeed = Float.isFinite(speed) ? speed : 1.0f;
        float clampedSpeed = Math.max(0.7f, Math.min(1.3f, baseSpeed * prosody.speedMultiplier()));
        RefFeature refFeat = refFeature(emotion, cancelled);
        TextPhones target = textToPhones(text, cancelled);
        NeuralVoiceFrontend.EncoderFeatures encFeat = NeuralVoiceFrontend.combineFeatures(
                refFeat.phones, refFeat.bert, target.phones, target.features
        );
        Map<String, NeuralVoiceOrtRunner.Tensor> seed = stage("encoder", cancelled, s -> NeuralVoiceOrtRunner.run(
                env, s,
                Map.of(
                        "phoneme_ids", NeuralVoiceOrtRunner.l(encFeat.allPhones(), 1, encFeat.allPhones().length),
                        "prompts", NeuralVoiceOrtRunner.l(refFeat.prompt, refFeat.promptShape),
                        "bert_feature", NeuralVoiceOrtRunner.f(encFeat.bertFeatures(), 1, 1024, encFeat.allPhones().length)
                ),
                Set.of("topk_values", "topk_indices", "k_cache", "v_cache", "x_len", "y_len")
        ));
        NeuralVoiceOrtRunner.Tensor x = seed.get("x_len");
        NeuralVoiceOrtRunner.Tensor y = seed.get("y_len");
        int max = NeuralVoiceFrontend.computeMaxDecodeSteps(x.longs(), y.longs());
        long first = sampleSemanticToken(
                seed.get("topk_values").floats(), seed.get("topk_indices").longs(), List.of(), false, prosody, random
        );
        long[] semantic = stage("step", cancelled, s ->
                NeuralVoiceOrtRunner.decode(env, s, seed, x, y, first, max, prosody, random, cancelled));
        seed.clear();
        float[] samples = stage("sovits", cancelled, s -> NeuralVoiceOrtRunner.run(
                env, s,
                Map.of(
                        "pred_semantic", NeuralVoiceOrtRunner.l(semantic, 1, 1, semantic.length),
                        "text_seq", NeuralVoiceOrtRunner.l(target.phones, 1, target.phones.length),
                        "refer_spec", NeuralVoiceOrtRunner.f(refFeat.spectrogram, refFeat.spectrogramShape),
                        "speed", NeuralVoiceOrtRunner.f(new float[]{clampedSpeed}, 1)
                ),
                Set.of("audio")
        ).get("audio").floats());
        NeuralVoiceOrtRunner.checkCancelled(cancelled);
        NeuralVoiceFrontend.validateAndGainAudio(samples, prosody.gainDb());
        CoreDiagnostics.recordTtsSynthesis(
                "hq", voiceID, lastRunBackend, lastRunFallback,
                (System.nanoTime() - t0) / 1_000_000.0, samples.length / 32000.0, true, null, streaming
        );
        return samples;
    }

    static long sampleSemanticToken(
            float[] values, long[] ids, List<Long> history,
            boolean allowEnd, SpokenDialogue.Prosody prosody, Random random
    ) throws IOException {
        if (values.length != ids.length || ids.length < 1 || ids.length > 1025) {
            throw new IOException("语义采样维度无效。");
        }
        float rep = Math.max(1.0f, prosody.repetitionPenalty());
        double temp = Math.max(0.05, prosody.temperature());
        int topK = Math.max(1, prosody.topK());
        double topP = Math.max(0.1, Math.min(1.0, prosody.topP()));
        Set<Long> prev = new HashSet<>(history);
        ArrayList<double[]> choices = new ArrayList<>();
        for (int i = 0; i < ids.length; i++) {
            long id = ids[i];
            float value = values[i];
            if (id < 0 || id > 1024 || (id == 1024 && !allowEnd) || !Float.isFinite(value)) {
                continue;
            }
            if (prev.contains(id)) {
                value = value < 0 ? value * rep : value / rep;
            }
            choices.add(new double[]{id, value / temp});
        }
        choices.sort((a, b) -> Double.compare(b[1], a[1]));
        if (choices.isEmpty()) {
            throw new IOException("语义采样没有候选。");
        }
        if (choices.size() > topK) {
            choices.subList(topK, choices.size()).clear();
        }
        double totalRaw = 0.0;
        double max = choices.get(0)[1];
        for (double[] c : choices) {
            c[1] = Math.exp(c[1] - max);
            totalRaw += c[1];
        }
        int kept = choices.size();
        if (topP < 1.0 && totalRaw > 0.0) {
            double cum = 0.0;
            for (int i = 0; i < choices.size(); i++) {
                cum += choices.get(i)[1] / totalRaw;
                if (cum>=topP) {
                    kept = i + 1;
                    break;
                }
            }
        }
        return NeuralVoiceFrontend.pickWeightedToken(choices, kept, random);
    }

    private void ensureG2PInitializedLocked() throws IOException {
        String res = new File(root, "resources").getAbsolutePath();
        String cfg = new File(model, "config.json").getAbsolutePath();
        if (res.equals(lastG2PResources) && cfg.equals(lastG2PConfig)) {
            return;
        }
        if (!NativeG2P.initialize(res.getBytes(StandardCharsets.UTF_8), cfg.getBytes(StandardCharsets.UTF_8))) {
            throw new IOException("中日语音字典未就绪，请重新导入完整包。");
        }
        lastG2PResources = res;
        lastG2PConfig = cfg;
    }

    private <T> T stage(String name, BooleanSupplier cancelled, NeuralVoiceOrtRunner.SessionAction<T> action)
            throws Exception {
        NeuralVoiceOrtRunner.checkCancelled(cancelled);
        T result = sessionHolder.runStage(name, cancelled, action::run);
        if ("sovits".equals(name)) {
            lastRunBackend = sessionHolder.sovitsBackend();
            lastRunFallback = lastRunFallback || sessionHolder.sovitsFallback();
        }
        return result;
    }

    private TextPhones textToPhones(String text, BooleanSupplier cancelled) throws Exception {
        NeuralVoiceOrtRunner.checkCancelled(cancelled);
        byte[] rawG2P;
        synchronized (G2P_LOCK) {
            ensureG2PInitializedLocked();
            rawG2P = NativeG2P.process(text.getBytes(StandardCharsets.UTF_8), language.getBytes(StandardCharsets.UTF_8));
        }
        NeuralVoiceOrtRunner.checkCancelled(cancelled);
        NeuralVoiceFrontend.G2pParsed g2p = NeuralVoiceFrontend.parseG2pResponse(rawG2P);
        float[] targetFeatures = "zh".equals(language)
                ? NeuralVoiceOrtRunner.expandChineseBertFeatures(
                        env, root, accelerated, threads, g2p.text(), vocabulary,
                        g2p.word2ph(), g2p.phones().length, cancelled,
                        (backend, fallback) -> {
                            lastRunBackend = backend;
                            lastRunFallback = lastRunFallback || fallback;
                        }
                )
                : new float[1024 * g2p.phones().length];
        return new TextPhones(g2p.phones(), targetFeatures);
    }

    private RefFeature refFeature(String emotion, BooleanSupplier cancelled) {
        if (closed.get()) {
            return defaultRef;
        }
        String emo = SpokenDialogue.normalizeEmotion(emotion);
        String key = refCacheKey(voiceID, emo);
        RefFeature hit = refFeatureCache.get(key);
        if (hit != null) {
            return hit;
        }
        RefFeature built = NeuralVoiceFrontend.buildEmotionRefFeature(
                voiceID, model, emo, defaultRef, emotionRefStore,
                rawTxt -> {
                    TextPhones p = textToPhones(rawTxt, cancelled);
                    return new NeuralVoiceFrontend.RefTextPhones(p.phones, p.features);
                }
        );
        if (!closed.get()) {
            refFeatureCache.put(key, built);
        }
        return built;
    }
}
