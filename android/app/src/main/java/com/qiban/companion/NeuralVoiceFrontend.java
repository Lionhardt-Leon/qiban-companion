package com.qiban.companion;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.LongBuffer;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-math STFT spectrogram, WordPiece tokenizer alignment, top-k/top-p semantic sampler,
 * and binary conditioning/audio validation helpers extracted from {@link NeuralVoice}.
 */
final class NeuralVoiceFrontend {
    private static final int STFT_NFFT = 2048;
    private static final int STFT_HOP = 640;
    private static final int STFT_HALF = 1024;
    private static final int STFT_PAD = 704;
    private static final float[] HANN_2048 = new float[STFT_NFFT];
    private static final int[] BIT_REV_2048 = new int[STFT_NFFT];
    private static final double[] FFT_COS = new double[STFT_HALF];
    private static final double[] FFT_SIN = new double[STFT_HALF];

    static {
        for (int i = 0; i < STFT_NFFT; i++) {
            HANN_2048[i] = (float) (0.5 * (1.0 - Math.cos(2.0 * Math.PI * i / STFT_NFFT)));
            int rev = 0;
            int x = i;
            for (int b = 0; b < 11; b++) {
                rev = (rev << 1) | (x & 1);
                x >>>= 1;
            }
            BIT_REV_2048[i] = rev;
        }
        for (int k = 0; k < STFT_HALF; k++) {
            double angle = -2.0 * Math.PI * k / STFT_NFFT;
            FFT_COS[k] = Math.cos(angle);
            FFT_SIN[k] = Math.sin(angle);
        }
    }

    record WordPieceEncoding(long[] ids, int[] mapping) {}
    record RefTextPhones(long[] phones, float[] features) {}
    record G2pParsed(String text, long[] phones, long[] word2ph) {}
    record EncoderFeatures(long[] allPhones, float[] bertFeatures) {}

    interface TextPhoneResolver {
        RefTextPhones resolve(String text) throws Exception;
    }

    private NeuralVoiceFrontend() {}

    static NeuralVoice.Spectrogram computeSpectrogram(float[] samples) throws IOException {
        if (samples == null || samples.length < STFT_HOP) {
            throw new IOException("参考音频过短。");
        }
        int count = Math.min(samples.length, 480_000);
        float[] padded = new float[count + STFT_PAD * 2];
        System.arraycopy(samples, 0, padded, STFT_PAD, count);
        int frames = Math.min(1500, Math.max(1, (padded.length - STFT_NFFT) / STFT_HOP + 1));
        float[] spec = new float[1025 * frames];
        double[] re = new double[STFT_NFFT];
        double[] im = new double[STFT_NFFT];
        for (int f = 0; f < frames; f++) {
            int base = f * STFT_HOP;
            for (int i = 0; i < STFT_NFFT; i++) {
                int r = BIT_REV_2048[i];
                re[r] = padded[base + i] * HANN_2048[i];
                im[r] = 0.0;
            }
            for (int size = 2; size <= STFT_NFFT; size <<= 1) {
                int halfSize = size >>> 1;
                int step = STFT_NFFT / size;
                for (int start = 0; start < STFT_NFFT; start += size) {
                    for (int k = 0; k < halfSize; k++) {
                        int twIdx = k * step;
                        double wr = FFT_COS[twIdx];
                        double wi = FFT_SIN[twIdx];
                        int i1 = start + k;
                        int i2 = i1 + halfSize;
                        double tr = wr * re[i2] - wi * im[i2];
                        double ti = wr * im[i2] + wi * re[i2];
                        re[i2] = re[i1] - tr;
                        im[i2] = im[i1] - ti;
                        re[i1] += tr;
                        im[i1] += ti;
                    }
                }
            }
            for (int k = 0; k <= STFT_HALF; k++) {
                spec[k * frames + f] = (float) Math.sqrt(re[k] * re[k] + im[k] * im[k] + 1e-6);
            }
        }
        return new NeuralVoice.Spectrogram(spec, new long[]{1, 1025, frames});
    }

    static WordPieceEncoding encodeWordPiece(String text, JSONObject vocabulary) throws Exception {
        int[] chars = text.codePoints().toArray();
        int[] mapping = new int[chars.length];
        ArrayList<Long> ids = new ArrayList<>();
        ids.add(vocabulary.getLong("[CLS]"));
        int index = 0;
        while (index < chars.length) {
            if (Character.isWhitespace(chars[index])) {
                index++;
                continue;
            }
            int end = index + 1;
            if (isAsciiAlnum(chars[index])) {
                while (end < chars.length && isAsciiAlnum(chars[end])) {
                    end++;
                }
            }
            String word = new String(chars, index, end - index).toLowerCase(Locale.ROOT);
            ArrayList<long[]> parts = new ArrayList<>();
            int start = 0;
            while (start < word.length()) {
                int stop = word.length();
                long[] found = null;
                while (stop > start) {
                    String token = (start > 0 ? "##" : "") + word.substring(start, stop);
                    if (vocabulary.has(token)) {
                        found = new long[]{vocabulary.getLong(token), start, stop};
                        break;
                    }
                    stop--;
                }
                if (found == null) {
                    parts.clear();
                    parts.add(new long[]{vocabulary.getLong("[UNK]"), 0, word.length()});
                    break;
                }
                parts.add(found);
                start = (int) found[2];
            }
            for (long[] part : parts) {
                int position = ids.size();
                ids.add(part[0]);
                for (int offset = (int) part[1]; offset < part[2] && index + offset < end; offset++) {
                    mapping[index + offset] = position;
                }
            }
            index = end;
        }
        ids.add(vocabulary.getLong("[SEP]"));
        return new WordPieceEncoding(ids.stream().mapToLong(x -> x).toArray(), mapping);
    }

    static long pickWeightedToken(List<double[]> choices, int kept, Random random) {
        double keptSum = 0.0;
        for (int i = 0; i < kept; i++) {
            keptSum += choices.get(i)[1];
        }
        double draw = random.nextDouble() * Math.max(keptSum, Double.MIN_VALUE);
        for (int i = 0; i < kept; i++) {
            draw -= choices.get(i)[1];
            if (draw <= 0.0) {
                return (long) choices.get(i)[0];
            }
        }
        return (long) choices.get(kept - 1)[0];
    }

    static G2pParsed parseG2pResponse(byte[] rawG2P) throws Exception {
        if (rawG2P == null) {
            throw new IOException("文字前端内存不足或未就绪。");
        }
        JSONObject parsed = new JSONObject(new String(rawG2P, java.nio.charset.StandardCharsets.UTF_8));
        if (parsed.has("error")) {
            throw new IOException("文字转音素：" + parsed.getString("error"));
        }
        long[] phones = readJsonLongs(parsed.getJSONArray("ids"));
        if (phones.length < 1 || phones.length > 400
                || java.util.Arrays.stream(phones).anyMatch(v -> v < 0 || v >= 732)) {
            throw new IOException("音素结果无效，请缩短台词。");
        }
        long[] word2ph = parsed.has("word2ph") ? readJsonLongs(parsed.getJSONArray("word2ph")) : new long[0];
        return new G2pParsed(parsed.optString("text", ""), phones, word2ph);
    }

    static EncoderFeatures combineFeatures(long[] refPhones, float[] refBert, long[] targetPhones, float[] targetBert) {
        int n = targetPhones.length;
        long[] all = Arrays.copyOf(refPhones, refPhones.length + n);
        System.arraycopy(targetPhones, 0, all, refPhones.length, n);
        float[] features = new float[1024 * all.length];
        for (int ch = 0; ch < 1024; ch++) {
            System.arraycopy(refBert, ch * refPhones.length, features, ch * all.length, refPhones.length);
            System.arraycopy(targetBert, ch * n, features, ch * all.length + refPhones.length, n);
        }
        return new EncoderFeatures(all, features);
    }

    static int computeMaxDecodeSteps(long[] xLen, long[] yLen) throws IOException {
        if (xLen.length != 1 || yLen.length != 1 || xLen[0] < 0 || yLen[0] < 0
                || xLen[0] > 768 || yLen[0] > 768) {
            throw new IOException("语义长度输出无效。");
        }
        int max = (int) Math.min(375, 768 - xLen[0] - yLen[0] - 2);
        if (max < 25) {
            throw new IOException("台词过长，请拆成短句。");
        }
        return max;
    }

    static void validateAndGainAudio(float[] samples, float gainDb) throws IOException {
        if (samples == null || samples.length == 0 || samples.length > 32000 * 20) {
            throw new IOException("生成音频长度无效。");
        }
        boolean audible = false;
        for (float v : samples) {
            if (!Float.isFinite(v)) {
                throw new IOException("生成音频含无效数值。");
            }
            audible |= Math.abs(v) > 0.0001f;
        }
        if (!audible) {
            throw new IOException("生成音频为空。");
        }
        if (Math.abs(gainDb) > 0.01f) {
            float gain = (float) Math.pow(10.0, gainDb / 20.0);
            for (int i = 0; i < samples.length; i++) {
                samples[i] = Math.max(-1f, Math.min(1f, samples[i] * gain));
            }
        }
    }

    static long[] readJsonLongs(JSONArray values) throws Exception {
        long[] out = new long[values.length()];
        for (int i = 0; i < out.length; i++) {
            out[i] = values.getLong(i);
        }
        return out;
    }

    static float[] readFloatBin(File file, int count) throws Exception {
        if (file.length() != count * 4L || count < 1 || count > 16 * 1024 * 1024) {
            throw new IOException("语音浮点特征长度无效。");
        }
        ByteBuffer b = ByteBuffer.wrap(Files.readAllBytes(file.toPath())).order(ByteOrder.LITTLE_ENDIAN);
        float[] out = new float[count];
        b.asFloatBuffer().get(out);
        return out;
    }

    static long[] readLongBin(File file, int count) throws Exception {
        if (file.length() != count * 8L) {
            throw new IOException("语音整数特征长度无效。");
        }
        LongBuffer b = ByteBuffer.wrap(Files.readAllBytes(file.toPath())).order(ByteOrder.LITTLE_ENDIAN).asLongBuffer();
        long[] out = new long[count];
        b.get(out);
        return out;
    }

    static NeuralVoice.RefFeature loadDefaultReference(File modelDir) throws Exception {
        JSONObject condition = FilesSupport.json(new File(modelDir, "conditioning.json"), 128 * 1024);
        long[] phones = readJsonLongs(condition.getJSONArray("referencePhones"));
        long[] specShape = readJsonLongs(condition.getJSONArray("spectrogramShape"));
        long[] pShape = readJsonLongs(condition.getJSONArray("promptShape"));
        if (phones.length < 1 || phones.length > 500
                || java.util.Arrays.stream(phones).anyMatch(v -> v < 0 || v >= 732)
                || specShape.length != 3 || specShape[0] != 1 || specShape[1] != 1025
                || specShape[2] < 1 || specShape[2] > 1500
                || pShape.length != 2 || pShape[0] != 1 || pShape[1] < 1 || pShape[1] > 500
                || condition.getInt("sampleRate") != 32000 || condition.getInt("cacheLimit") != 768) {
            throw new IOException("语音参考特征不兼容。");
        }
        float[] baseRef = readFloatBin(new File(modelDir, "reference_bert.bin"), phones.length * 1024);
        long[] basePrompt = readLongBin(new File(modelDir, "prompt_semantic.bin"), (int) pShape[1]);
        float[] baseSpec = readFloatBin(new File(modelDir, "refer_spec.bin"), (int) (1025 * specShape[2]));
        return new NeuralVoice.RefFeature(phones, baseRef, basePrompt, pShape, baseSpec, specShape, "full", "default");
    }

    static NeuralVoice.RefFeature buildEmotionRefFeature(
            String voiceID,
            File modelDir,
            String emo,
            NeuralVoice.RefFeature defaultRef,
            VoiceEmotionRefStore emotionRefStore,
            TextPhoneResolver textResolver
    ) {
        if ("neutral".equals(emo) || emotionRefStore == null) {
            return defaultRef;
        }
        VoiceEmotionRefStore.ResolvedRef resolved = emotionRefStore.resolve(voiceID, modelDir, emo);
        if (resolved == null) {
            return defaultRef;
        }
        NeuralVoice.Spectrogram spec;
        try {
            spec = NeuralVoice.wavSpectrogram(resolved.wavFile());
        } catch (Exception ignored) {
            return defaultRef;
        }
        if ("full".equals(resolved.mode()) && resolved.txtFile() != null && resolved.promptFile() != null) {
            try {
                String rawTxt = VoiceEmotionRefStore.readOptionalText(resolved.txtFile());
                long pLen = resolved.promptFile().length();
                if (rawTxt != null && VoiceEmotionRefStore.isValidPromptSize(pLen)) {
                    long[] pTokens = readLongBin(resolved.promptFile(), (int) (pLen / 8));
                    RefTextPhones parsed = textResolver.resolve(rawTxt);
                    return new NeuralVoice.RefFeature(
                            parsed.phones(), parsed.features(), pTokens, new long[]{1, pTokens.length},
                            spec.data(), spec.shape(), "full",
                            "full:" + resolved.source() + "/" + resolved.resolvedEmotion()
                    );
                }
            } catch (Exception ignored) {
            }
        }
        return new NeuralVoice.RefFeature(
                defaultRef.phones(), defaultRef.bert(), defaultRef.prompt(), defaultRef.promptShape(),
                spec.data(), spec.shape(), "acoustic",
                "acoustic:" + resolved.source() + "/" + resolved.resolvedEmotion()
        );
    }

    private static boolean isAsciiAlnum(int c) {
        return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
    }
}
