package com.qiban.companion;

import ai.onnxruntime.OnnxJavaType;
import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import ai.onnxruntime.TensorInfo;
import java.io.File;
import java.io.IOException;
import java.nio.FloatBuffer;
import java.nio.LongBuffer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.function.BooleanSupplier;
import org.json.JSONObject;

/**
 * ONNX tensor execution, autoregressive T2S KV-cache decoding, and shared BERT session cache
 * extracted from {@link NeuralVoice} to keep {@code NeuralVoice.java <= 350} lines.
 */
final class NeuralVoiceOrtRunner {
    record Tensor(float[] floats, long[] longs, long[] shape) {}

    interface SessionAction<T> {
        T run(OrtSession session) throws Exception;
    }

    interface BertBackendSink {
        void onBackend(String backend, boolean fallback);
    }

    private static final Object SHARED_BERT_LOCK = new Object();
    private static String sharedBertKey = "";
    private static OrtSession sharedBertSession = null;

    private NeuralVoiceOrtRunner() {}

    static Tensor f(float[] values, long... shape) {
        return new Tensor(values, null, shape);
    }

    static Tensor l(long[] values, long... shape) {
        return new Tensor(null, values, shape);
    }

    static void checkCancelled(BooleanSupplier cancelled) throws InterruptedException {
        if ((cancelled != null && cancelled.getAsBoolean()) || Thread.currentThread().isInterrupted()) {
            throw new InterruptedException("朗读已停止。");
        }
    }

    static boolean isSharedBertResident() {
        synchronized (SHARED_BERT_LOCK) {
            return sharedBertSession != null;
        }
    }

    static void releaseSharedBert() {
        synchronized (SHARED_BERT_LOCK) {
            if (sharedBertSession != null) {
                try {
                    sharedBertSession.close();
                } catch (Exception ignored) {
                }
                sharedBertSession = null;
            }
            sharedBertKey = "";
        }
    }

    static <T> T runSharedBert(
            OrtEnvironment env,
            File bertFile,
            boolean accelerated,
            int threads,
            BooleanSupplier cancelled,
            BertBackendSink backendSink,
            SessionAction<T> action
    ) throws Exception {
        String key = NeuralVoice.sharedBertCacheKey(bertFile, accelerated, threads);
        synchronized (SHARED_BERT_LOCK) {
            if (sharedBertSession == null || !key.equals(sharedBertKey)) {
                releaseSharedBert();
                try (OrtSession.SessionOptions opts =
                             NeuralVoiceSessionHolder.createOptions("bert", accelerated, threads)) {
                    sharedBertSession = env.createSession(bertFile.getPath(), opts);
                    sharedBertKey = key;
                    if (accelerated && backendSink != null) {
                        backendSink.onBackend("NNAPI+CPU(" + threads + "T)", false);
                    }
                } catch (OrtException e) {
                    if (!accelerated) {
                        throw e;
                    }
                    checkCancelled(cancelled);
                    if (backendSink != null) {
                        backendSink.onBackend("CPU(" + threads + "T)", true);
                    }
                    try (OrtSession.SessionOptions opts =
                                 NeuralVoiceSessionHolder.createOptions("bert", false, threads)) {
                        sharedBertSession = env.createSession(bertFile.getPath(), opts);
                        sharedBertKey = key;
                    }
                }
            }
            return action.run(sharedBertSession);
        }
    }

    static OnnxTensor createTensor(OrtEnvironment env, Tensor value) throws OrtException {
        return value.floats() != null
                ? OnnxTensor.createTensor(env, FloatBuffer.wrap(value.floats()), value.shape())
                : OnnxTensor.createTensor(env, LongBuffer.wrap(value.longs()), value.shape());
    }

    static Map<String, Tensor> run(
            OrtEnvironment env,
            OrtSession session,
            Map<String, Tensor> in,
            Set<String> output
    ) throws Exception {
        Map<String, OnnxTensor> values = new LinkedHashMap<>();
        try {
            for (var e : in.entrySet()) {
                values.put(e.getKey(), createTensor(env, e.getValue()));
            }
            try (OrtSession.Result result = session.run(values, output)) {
                Map<String, Tensor> out = new HashMap<>();
                for (String key : output) {
                    out.put(key, copiedOutput(result, key));
                }
                return out;
            }
        } finally {
            for (OnnxTensor v : values.values()) {
                v.close();
            }
        }
    }

    static Tensor copiedOutput(OrtSession.Result result, String name) throws Exception {
        OnnxTensor t = (OnnxTensor) result.get(name)
                .orElseThrow(() -> new IOException("模型输出缺失：" + name));
        TensorInfo info = t.getInfo();
        if (info.type == OnnxJavaType.FLOAT) {
            FloatBuffer buf = t.getFloatBuffer();
            float[] vals = new float[buf.remaining()];
            buf.get(vals);
            return f(vals, info.getShape());
        }
        if (info.type == OnnxJavaType.INT64) {
            LongBuffer buf = t.getLongBuffer();
            long[] vals = new long[buf.remaining()];
            buf.get(vals);
            return l(vals, info.getShape());
        }
        throw new IOException("模型输出类型不兼容。");
    }

    static float[] expandChineseBertFeatures(
            OrtEnvironment env,
            File root,
            boolean accelerated,
            int threads,
            String normalizedText,
            JSONObject vocabulary,
            long[] repeats,
            int phoneCount,
            BooleanSupplier cancelled,
            BertBackendSink backendSink
    ) throws Exception {
        NeuralVoiceFrontend.WordPieceEncoding enc =
                NeuralVoiceFrontend.encodeWordPiece(normalizedText, vocabulary);
        if (enc.ids().length > 512 || repeats.length != enc.mapping().length
                || java.util.Arrays.stream(repeats).sum() != phoneCount
                || java.util.Arrays.stream(repeats).anyMatch(v -> v < 0 || v > 12)) {
            throw new IOException("文字与音素无法对齐。");
        }
        long[] ones = new long[enc.ids().length];
        java.util.Arrays.fill(ones, 1);
        Tensor hidden = runSharedBert(
                env,
                new File(root, "shared/bert.onnx"),
                accelerated,
                threads,
                cancelled,
                backendSink,
                s -> run(
                        env,
                        s,
                        Map.of(
                                "input_ids", l(enc.ids(), 1, enc.ids().length),
                                "attention_mask", l(ones, 1, ones.length),
                                "token_type_ids", l(new long[ones.length], 1, ones.length)
                        ),
                        Set.of("hidden_states")
                ).get("hidden_states")
        );
        // Cooperative cancellation checkpoint immediately after BERT inference, before 1024-channel expansion.
        checkCancelled(cancelled);
        if (hidden.floats().length != ones.length * 1024) {
            throw new IOException("文字语义维度不兼容。");
        }
        float[] targetFeatures = new float[1024 * phoneCount];
        int pos = 0;
        for (int c = 0; c < repeats.length; c++) {
            for (int ch = 0; ch < 1024; ch++) {
                for (int off = 0; off < repeats[c]; off++) {
                    targetFeatures[ch * phoneCount + pos + off] = hidden.floats()[enc.mapping()[c] * 1024 + ch];
                }
            }
            pos += repeats[c];
        }
        return targetFeatures;
    }

    static long[] decode(
            OrtEnvironment env,
            OrtSession session,
            Map<String, Tensor> seed,
            Tensor x,
            Tensor y,
            long first,
            int max,
            SpokenDialogue.Prosody prosody,
            Random random,
            BooleanSupplier cancelled
    ) throws Exception {
        try (OnnxTensor xVal = createTensor(env, x);
             OnnxTensor yVal = createTensor(env, y);
             OnnxTensor initK = createTensor(env, seed.remove("k_cache"));
             OnnxTensor initV = createTensor(env, seed.remove("v_cache"))) {
            seed.clear();
            OnnxTensor k = initK;
            OnnxTensor v = initV;
            OrtSession.Result previous = null;
            List<Long> tokens = new ArrayList<>();
            long current = first;
            try {
                for (int idx = 0; idx < max; idx++) {
                    checkCancelled(cancelled);
                    if (current == 1024) {
                        break;
                    }
                    tokens.add(current);
                    try (OnnxTensor sampleIn = createTensor(env, l(new long[]{current}, 1, 1));
                         OnnxTensor idxIn = createTensor(env, l(new long[]{idx}, 1))) {
                        OrtSession.Result next = session.run(
                                Map.of(
                                        "samples", sampleIn,
                                        "k_cache", k,
                                        "v_cache", v,
                                        "idx", idxIn,
                                        "x_len", xVal,
                                        "y_len", yVal
                                ),
                                Set.of("topk_values", "topk_indices", "k_cache_new", "v_cache_new")
                        );
                        try {
                            long chosen = NeuralVoice.sampleSemanticToken(
                                    copiedOutput(next, "topk_values").floats(),
                                    copiedOutput(next, "topk_indices").longs(),
                                    tokens,
                                    tokens.size() >= 5,
                                    prosody,
                                    random
                            );
                            OnnxTensor nextK = (OnnxTensor) next.get("k_cache_new")
                                    .orElseThrow(() -> new IOException("语义缓存输出缺失"));
                            OnnxTensor nextV = (OnnxTensor) next.get("v_cache_new")
                                    .orElseThrow(() -> new IOException("语义缓存输出缺失"));
                            if (previous != null) {
                                previous.close();
                            }
                            previous = next;
                            next = null;
                            k = nextK;
                            v = nextV;
                            current = chosen;
                        } finally {
                            if (next != null) {
                                next.close();
                            }
                        }
                    }
                }
                if (current != 1024 || tokens.size() < 5) {
                    throw new IOException("本句语音未正常结束，请缩短后重试。");
                }
                return tokens.stream().mapToLong(z -> z).toArray();
            } finally {
                if (previous != null) {
                    previous.close();
                }
            }
        }
    }
}
