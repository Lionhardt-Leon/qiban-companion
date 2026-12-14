package com.qiban.companion;

import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import java.io.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import org.json.*;

/**
 * Independent user emotion reference storage isolated from `.qvoice` package updates.
 * Persists to `<filesDir>/QibanCompanion/libraries/voice-emotion-refs/<safeVoiceID>/<emotion>/`.
 */
final class VoiceEmotionRefStore {
    static final int TARGET_SAMPLE_RATE = 32000;
    static final double MIN_DURATION_SEC = 0.3;
    static final double MAX_DURATION_SEC = 30.0;
    static final double RECOMMENDED_MIN_SEC = 2.0;
    static final double RECOMMENDED_MAX_SEC = 10.0;
    static final int MIN_PROMPT_BYTES = 8;
    static final int MAX_PROMPT_BYTES = 4000;
    static final int MAX_TEXT_CHARS = 2000;
    static final long MAX_AUDIO_FILE_BYTES = 64L * 1024 * 1024;
    static final List<String> NON_NEUTRAL_EMOTIONS = List.of("soft", "shy", "intimate", "tease", "happy", "angry", "sad");

    record ResolvedRef(
        String requestedEmotion,
        String resolvedEmotion,
        String source,
        String mode,
        File wavFile,
        File txtFile,
        File promptFile
    ) {}

    final File root;

    VoiceEmotionRefStore(File root) {
        this.root = root;
    }

    static String normalizeVoiceID(String raw) {
        if (raw == null) return "";
        String s = raw.trim();
        while (s.startsWith("hq:") || s.startsWith("qwen3:") || s.startsWith("fast:")) {
            if (s.startsWith("hq:")) s = s.substring(3);
            else if (s.startsWith("qwen3:")) s = s.substring(6);
            else if (s.startsWith("fast:")) s = s.substring(5);
        }
        return s;
    }

    static String safeVoiceID(String raw) {
        String s = normalizeVoiceID(raw).replaceAll("[^A-Za-z0-9_-]", "_");
        if (s.length() > 80) s = s.substring(0, 80);
        return s.isEmpty() ? "default" : s;
    }

    static String requireNonNeutralEmotion(String raw) throws IOException {
        String emo = SpokenDialogue.normalizeEmotion(raw);
        if (!NON_NEUTRAL_EMOTIONS.contains(emo)) {
            throw new IOException("不支持的情绪槽位：" + raw);
        }
        return emo;
    }

    static List<String> fallbackChain(String emotion) {
        String emo = SpokenDialogue.normalizeEmotion(emotion);
        return switch (emo) {
            case "intimate" -> List.of("intimate", "shy", "soft");
            case "shy" -> List.of("shy", "soft");
            case "soft", "tease", "happy", "angry", "sad" -> List.of(emo);
            default -> List.of();
        };
    }

    static String emotionTitle(String emo) {
        return switch (SpokenDialogue.normalizeEmotion(emo)) {
            case "soft" -> "轻柔耳语";
            case "shy" -> "害羞支吾";
            case "intimate" -> "亲密轻喘";
            case "tease" -> "轻笑调侃";
            case "happy" -> "欣喜明快";
            case "angry" -> "嗔怒威严";
            case "sad" -> "委屈低落";
            default -> "自然中性";
        };
    }

    static String previewText(String emotion, String language) {
        String emo = SpokenDialogue.normalizeEmotion(emotion);
        if ("ja".equals(language)) {
            return switch (emo) {
                case "soft" -> "大丈夫、私がそばにいるから、ゆっくり休んで。";
                case "shy" -> "あっ、そんなに見つめられたら、恥ずかしいよ。";
                case "intimate" -> "んっ……もう少しだけ、近くにいて。";
                case "tease" -> "ふふ、そんなに慌てちゃって、可愛いね。";
                case "happy" -> "わあ、やっと会えた！今日もいい一日にしようね。";
                case "angry" -> "もう、勝手なことしないでって言ったでしょ。";
                case "sad" -> "なんだか少し寂しくなっちゃった……傍にいて。";
                default -> "こんにちは。今日は何を話しましょうか。";
            };
        }
        return switch (emo) {
            case "soft" -> "别担心，我就在这里轻声陪着你，慢慢放松吧。";
            case "shy" -> "唔……你别这样一直盯着我看啦，怪不好意思的。";
            case "intimate" -> "嗯……再靠近一点好不好，我想听你说话。";
            case "tease" -> "哼哼，怎么一下子脸就红了，真拿你没办法。";
            case "happy" -> "太好了，终于见到你啦！今天也一起开开心心的吧。";
            case "angry" -> "哼，不是说好不许乱来的吗，真是让人不省心。";
            case "sad" -> "总觉得心里空落落的……你能多陪我一会儿吗。";
            default -> "下午好，我在这里陪着你。";
        };
    }

    /**
     * Branch A vs Branch B anti-misalignment contract:
     * - "full": ref.wav + non-empty ref.txt + valid prompt_semantic.bin (8..4000 bytes, %8==0)
     * - "acoustic": ref.wav present, missing prompt_semantic.bin or ref.txt -> keep gpt_encoder on defaultRef
     */
    static String selectRefBranch(boolean hasWav, boolean hasNonEmptyText, long promptSemanticByteCount) {
        if (!hasWav) return null;
        if (hasNonEmptyText && isValidPromptSize(promptSemanticByteCount)) return "full";
        return "acoustic";
    }

    static boolean isValidPromptSize(long size) {
        return size >= MIN_PROMPT_BYTES && size <= MAX_PROMPT_BYTES && (size % 8L) == 0L;
    }

    static boolean isValidPromptFile(File file) {
        return file != null && file.isFile() && isValidPromptSize(file.length());
    }

    static String readOptionalText(File file) {
        if (file == null || !file.isFile() || file.length() == 0 || file.length() > 16 * 1024) return null;
        try {
            String raw = new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8).trim();
            return raw.isEmpty() ? null : raw;
        } catch (Exception ignored) {
            return null;
        }
    }

    File slotDirectory(String voiceID, String emotion) {
        return new File(new File(root, safeVoiceID(voiceID)), SpokenDialogue.normalizeEmotion(emotion));
    }

    /** 3-level fallback: user slot -> .qvoice v2 refs/<emotion>.* -> close-kin degradation -> null (defaultRef). */
    ResolvedRef resolve(String voiceID, File modelRoot, String emotion) {
        String requested = SpokenDialogue.normalizeEmotion(emotion);
        for (String candidate : fallbackChain(requested)) {
            ResolvedRef userHit = resolveUserSlot(voiceID, requested, candidate);
            if (userHit != null) return userHit;
            if (modelRoot != null) {
                ResolvedRef bundledHit = resolveBundledSlot(modelRoot, requested, candidate);
                if (bundledHit != null) return bundledHit;
            }
        }
        return null;
    }

    ResolvedRef resolveUserSlot(String voiceID, String requested, String candidate) {
        if (!NON_NEUTRAL_EMOTIONS.contains(candidate)) return null;
        File dir = slotDirectory(voiceID, candidate);
        File wav = new File(dir, "ref.wav");
        if (!wav.isFile()) return null;
        File txt = new File(dir, "ref.txt");
        File prompt = new File(dir, "prompt_semantic.bin");
        File validTxt = readOptionalText(txt) != null ? txt : null;
        File validPrompt = isValidPromptFile(prompt) ? prompt : null;
        String mode = selectRefBranch(true, validTxt != null, validPrompt != null ? validPrompt.length() : 0);
        return new ResolvedRef(requested, candidate, "user", mode, wav, validTxt, validPrompt);
    }

    ResolvedRef resolveBundledSlot(File modelRoot, String requested, String candidate) {
        if (modelRoot == null || !NON_NEUTRAL_EMOTIONS.contains(candidate)) return null;
        File refsDir = new File(modelRoot, "refs");
        File flatWav = new File(refsDir, candidate + ".wav");
        File nestedDir = new File(refsDir, candidate);
        File nestedWav = new File(nestedDir, "ref.wav");
        File wav, txt, prompt;
        if (flatWav.isFile()) {
            wav = flatWav;
            txt = new File(refsDir, candidate + ".txt");
            prompt = new File(refsDir, candidate + ".prompt_semantic.bin");
        } else if (nestedWav.isFile()) {
            wav = nestedWav;
            txt = new File(nestedDir, "ref.txt");
            prompt = new File(nestedDir, "prompt_semantic.bin");
        } else {
            return null;
        }
        File validTxt = readOptionalText(txt) != null ? txt : null;
        File validPrompt = isValidPromptFile(prompt) ? prompt : null;
        String mode = selectRefBranch(true, validTxt != null, validPrompt != null ? validPrompt.length() : 0);
        return new ResolvedRef(requested, candidate, "bundled", mode, wav, validTxt, validPrompt);
    }

    JSONObject statusJson(String voiceID, File modelRoot, String emotion) throws JSONException {
        String emo = SpokenDialogue.normalizeEmotion(emotion);
        ResolvedRef userHit = resolveUserSlot(voiceID, emo, emo);
        ResolvedRef bundledHit = resolveBundledSlot(modelRoot, emo, emo);
        File dir = slotDirectory(voiceID, emo);
        String savedText = readOptionalText(new File(dir, "ref.txt"));
        boolean hasPrompt = isValidPromptFile(new File(dir, "prompt_semantic.bin"));
        String badge;
        String badgeLabel;
        File activeWav = null;
        if (userHit != null) {
            badge = "full".equals(userHit.mode()) ? "full" : "acoustic";
            badgeLabel = "full".equals(userHit.mode()) ? "完整情绪参考" : "声学参考";
            activeWav = userHit.wavFile();
        } else if (bundledHit != null) {
            badge = "bundled";
            badgeLabel = "包内置";
            activeWav = bundledHit.wavFile();
        } else {
            badge = "unconfigured";
            badgeLabel = "未配置";
        }
        String fallbackEmotion = "";
        if (userHit == null && bundledHit == null) {
            ResolvedRef resolved = resolve(voiceID, modelRoot, emo);
            if (resolved != null && !resolved.resolvedEmotion().equals(emo)) {
                fallbackEmotion = resolved.resolvedEmotion();
            }
        }
        Double duration = activeWav != null ? wavDurationSeconds(activeWav) : null;
        JSONObject out = new JSONObject()
            .put("emotion", emo)
            .put("title", emotionTitle(emo))
            .put("badge", badge)
            .put("badgeLabel", badgeLabel)
            .put("hasUserOverride", userHit != null)
            .put("hasBundledRef", bundledHit != null)
            .put("hasPromptSemantic", hasPrompt || (bundledHit != null && bundledHit.promptFile() != null))
            .put("referenceText", savedText == null ? "" : savedText)
            .put("fallbackEmotion", fallbackEmotion)
            .put("fallbackTitle", fallbackEmotion.isEmpty() ? "" : emotionTitle(fallbackEmotion));
        if (duration != null) out.put("durationSeconds", Math.round(duration * 10.0) / 10.0);
        return out;
    }

    JSONArray allStatusesJson(String voiceID, File modelRoot) throws JSONException {
        JSONArray arr = new JSONArray();
        for (String emo : NON_NEUTRAL_EMOTIONS) arr.put(statusJson(voiceID, modelRoot, emo));
        return arr;
    }

    JSONObject importAudio(File sourceFile, String voiceID, File modelRoot, String emotion) throws Exception {
        String emo = requireNonNeutralEmotion(emotion);
        if (sourceFile == null || !sourceFile.isFile() || sourceFile.length() == 0 || sourceFile.length() > MAX_AUDIO_FILE_BYTES) {
            throw new IOException("参考音频文件为空或超过 64MB 上限。");
        }
        float[] samples = decodeAudioFileToMono32k(sourceFile);
        double duration = samples.length / (double) TARGET_SAMPLE_RATE;
        if (duration < MIN_DURATION_SEC) {
            throw new IOException("参考音频过短（不足 0.3 秒），建议使用 2–10 秒清晰人声。");
        }
        if (duration > MAX_DURATION_SEC) {
            throw new IOException("参考音频超过 30 秒上限，请裁剪至 2–10 秒后重试。");
        }
        byte[] wav = encodeMono32kWav16(samples);
        File dir = slotDirectory(voiceID, emo);
        dir.mkdirs();
        FilesSupport.atomic(new File(dir, "ref.wav"), wav);
        String warning = (duration < RECOMMENDED_MIN_SEC || duration > RECOMMENDED_MAX_SEC)
            ? String.format(Locale.ROOT, "已转为 32kHz 单声道 WAV（%.1fs），建议控制在 2–10 秒以获得最佳效果。", duration)
            : "";
        return new JSONObject()
            .put("durationSeconds", Math.round(duration * 10.0) / 10.0)
            .put("warning", warning)
            .put("slot", statusJson(voiceID, modelRoot, emo))
            .put("slots", allStatusesJson(voiceID, modelRoot));
    }

    JSONObject importPromptSemantic(byte[] data, String voiceID, File modelRoot, String emotion) throws Exception {
        String emo = requireNonNeutralEmotion(emotion);
        if (data == null || !isValidPromptSize(data.length)) {
            throw new IOException("prompt_semantic.bin 长度须为 8..4000 字节且为 8 字节整数倍。");
        }
        File dir = slotDirectory(voiceID, emo);
        dir.mkdirs();
        FilesSupport.atomic(new File(dir, "prompt_semantic.bin"), data);
        return new JSONObject()
            .put("slot", statusJson(voiceID, modelRoot, emo))
            .put("slots", allStatusesJson(voiceID, modelRoot));
    }

    JSONObject saveReferenceText(String text, String voiceID, File modelRoot, String emotion) throws Exception {
        String emo = requireNonNeutralEmotion(emotion);
        String trimmed = text == null ? "" : text.trim();
        if (trimmed.length() > MAX_TEXT_CHARS) {
            throw new IOException("参考文本超过 " + MAX_TEXT_CHARS + " 字上限。");
        }
        File dir = slotDirectory(voiceID, emo);
        File txt = new File(dir, "ref.txt");
        if (trimmed.isEmpty()) {
            if (txt.exists()) txt.delete();
        } else {
            dir.mkdirs();
            FilesSupport.atomic(txt, trimmed);
        }
        return new JSONObject()
            .put("slot", statusJson(voiceID, modelRoot, emo))
            .put("slots", allStatusesJson(voiceID, modelRoot));
    }

    JSONObject deleteSlot(String voiceID, File modelRoot, String emotion) throws Exception {
        String emo = requireNonNeutralEmotion(emotion);
        root.mkdirs();
        File dir = slotDirectory(voiceID, emo);
        if (dir.exists()) {
            FilesSupport.deleteTree(dir, root);
        }
        return new JSONObject()
            .put("deleted", true)
            .put("slot", statusJson(voiceID, modelRoot, emo))
            .put("slots", allStatusesJson(voiceID, modelRoot));
    }

    static Double wavDurationSeconds(File wavFile) {
        try {
            if (!wavFile.isFile() || wavFile.length() < 44) return null;
            byte[] raw = Files.readAllBytes(wavFile.toPath());
            WavInfo info = parseWavHeader(raw);
            if (info == null || info.sampleRate <= 0 || info.channels <= 0 || info.bitsPerSample <= 0) return null;
            int bytesPerFrame = info.channels * (info.bitsPerSample / 8);
            if (bytesPerFrame <= 0) return null;
            return (info.dataLength / (double) bytesPerFrame) / info.sampleRate;
        } catch (Exception ignored) {
            return null;
        }
    }

    private record WavInfo(int audioFormat, int channels, int sampleRate, int bitsPerSample, int dataOffset, int dataLength) {}

    private static WavInfo parseWavHeader(byte[] raw) {
        if (raw == null || raw.length < 44) return null;
        if (raw[0] != 'R' || raw[1] != 'I' || raw[2] != 'F' || raw[3] != 'F'
            || raw[8] != 'W' || raw[9] != 'A' || raw[10] != 'V' || raw[11] != 'E') return null;
        ByteBuffer buf = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN);
        int pos = 12;
        int audioFormat = -1, channels = 0, sampleRate = 0, bitsPerSample = 0;
        int dataOffset = -1, dataLength = 0;
        while (pos + 8 <= raw.length) {
            String id = new String(raw, pos, 4, StandardCharsets.US_ASCII);
            int size = buf.getInt(pos + 4);
            pos += 8;
            if (size < 0 || pos + size > raw.length) {
                if ("data".equals(id) && pos < raw.length) {
                    dataOffset = pos;
                    dataLength = raw.length - pos;
                }
                break;
            }
            if ("fmt ".equals(id) && size >= 16) {
                audioFormat = Short.toUnsignedInt(buf.getShort(pos));
                channels = Short.toUnsignedInt(buf.getShort(pos + 2));
                sampleRate = buf.getInt(pos + 4);
                bitsPerSample = Short.toUnsignedInt(buf.getShort(pos + 14));
                if (audioFormat == 0xFFFE && size >= 40) {
                    audioFormat = Short.toUnsignedInt(buf.getShort(pos + 24));
                }
            } else if ("data".equals(id)) {
                dataOffset = pos;
                dataLength = size;
            }
            pos += size + (size & 1);
        }
        if (audioFormat < 0 || dataOffset < 0) return null;
        return new WavInfo(audioFormat, channels, sampleRate, bitsPerSample, dataOffset, dataLength);
    }

    static float[] decodeWavToMono32k(byte[] raw) throws IOException {
        WavInfo info = parseWavHeader(raw);
        if (info == null) throw new IOException("不是有效的 WAV 文件。");
        if ((info.audioFormat != 1 && info.audioFormat != 3) || info.channels < 1 || info.channels > 8
            || info.sampleRate < 8000 || info.sampleRate > 192000) {
            throw new IOException("不支持的 WAV 编码格式或采样率。");
        }
        int bps = info.bitsPerSample;
        if (info.audioFormat == 1 && bps != 8 && bps != 16 && bps != 24 && bps != 32) {
            throw new IOException("不支持的 PCM 位深：" + bps);
        }
        if (info.audioFormat == 3 && bps != 32) {
            throw new IOException("仅支持 32-bit IEEE 浮点 WAV。");
        }
        int bytesPerSample = bps / 8;
        int frameStride = bytesPerSample * info.channels;
        int frames = info.dataLength / frameStride;
        if (frames <= 0) throw new IOException("WAV 音频数据为空。");
        if (frames / (double) info.sampleRate > MAX_DURATION_SEC + 1.0) {
            throw new IOException("参考音频超过 30 秒上限，请裁剪至 2–10 秒后重试。");
        }
        float[] mono = new float[frames];
        ByteBuffer buf = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN);
        for (int i = 0; i < frames; i++) {
            float sum = 0f;
            int base = info.dataOffset + i * frameStride;
            for (int c = 0; c < info.channels; c++) {
                int off = base + c * bytesPerSample;
                float sample;
                if (info.audioFormat == 3) {
                    sample = buf.getFloat(off);
                } else if (bps == 8) {
                    sample = ((raw[off] & 0xFF) - 128) / 128.0f;
                } else if (bps == 16) {
                    sample = buf.getShort(off) / 32768.0f;
                } else if (bps == 24) {
                    int b0 = raw[off] & 0xFF;
                    int b1 = raw[off + 1] & 0xFF;
                    int b2 = raw[off + 2];
                    int v = (b2 << 16) | (b1 << 8) | b0;
                    sample = v / 8388608.0f;
                } else {
                    sample = buf.getInt(off) / 2147483648.0f;
                }
                sum += Float.isFinite(sample) ? Math.max(-1f, Math.min(1f, sample)) : 0f;
            }
            mono[i] = sum / info.channels;
        }
        float[] resampled = resampleLinear(mono, info.sampleRate, TARGET_SAMPLE_RATE);
        ensureAudible(resampled);
        return resampled;
    }

    static float[] decodeAudioFileToMono32k(File file) throws IOException {
        if (file == null || !file.isFile() || file.length() == 0) throw new IOException("音频文件不存在或为空。");
        if (file.length() > MAX_AUDIO_FILE_BYTES) throw new IOException("参考音频超过 64MB 上限。");
        byte[] header = new byte[12];
        try (InputStream in = new FileInputStream(file)) {
            if (in.read(header) == 12
                && header[0] == 'R' && header[1] == 'I' && header[2] == 'F' && header[3] == 'F'
                && header[8] == 'W' && header[9] == 'A' && header[10] == 'V' && header[11] == 'E') {
                return decodeWavToMono32k(Files.readAllBytes(file.toPath()));
            }
        }
        return decodeWithMediaCodec(file);
    }

    private static float[] decodeWithMediaCodec(File file) throws IOException {
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec codec = null;
        try {
            extractor.setDataSource(file.getAbsolutePath());
            int trackIndex = -1;
            MediaFormat format = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat f = extractor.getTrackFormat(i);
                String mime = f.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    trackIndex = i;
                    format = f;
                    break;
                }
            }
            if (trackIndex < 0 || format == null) throw new IOException("文件中没有可解码的音频轨，请改用 .wav 文件。");
            extractor.selectTrack(trackIndex);
            String mime = format.getString(MediaFormat.KEY_MIME);
            int sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int channels = Math.max(1, format.getInteger(MediaFormat.KEY_CHANNEL_COUNT));
            codec = MediaCodec.createDecoderByType(mime);
            codec.configure(format, null, null, 0);
            codec.start();
            ByteArrayOutputStream pcmOut = new ByteArrayOutputStream();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean inputDone = false, outputDone = false;
            int maxPcmBytes = (int) ((MAX_DURATION_SEC + 1.0) * sampleRate * channels * 2);
            while (!outputDone) {
                if (!inputDone) {
                    int inIdx = codec.dequeueInputBuffer(10_000);
                    if (inIdx >= 0) {
                        ByteBuffer inBuf = codec.getInputBuffer(inIdx);
                        int read = inBuf == null ? -1 : extractor.readSampleData(inBuf, 0);
                        if (read < 0) {
                            codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            inputDone = true;
                        } else {
                            codec.queueInputBuffer(inIdx, 0, read, extractor.getSampleTime(), 0);
                            extractor.advance();
                        }
                    }
                }
                int outIdx = codec.dequeueOutputBuffer(info, 10_000);
                if (outIdx >= 0) {
                    ByteBuffer outBuf = codec.getOutputBuffer(outIdx);
                    if (outBuf != null && info.size > 0) {
                        byte[] chunk = new byte[info.size];
                        outBuf.position(info.offset);
                        outBuf.get(chunk);
                        pcmOut.write(chunk);
                        if (pcmOut.size() > maxPcmBytes) {
                            throw new IOException("参考音频超过 30 秒上限，请裁剪至 2–10 秒后重试。");
                        }
                    }
                    codec.releaseOutputBuffer(outIdx, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true;
                } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat outFmt = codec.getOutputFormat();
                    if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) sampleRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) channels = Math.max(1, outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT));
                }
            }
            byte[] pcmBytes = pcmOut.toByteArray();
            int frames = pcmBytes.length / (2 * channels);
            if (frames <= 0) throw new IOException("音频解码结果为空。");
            float[] mono = new float[frames];
            ByteBuffer bb = ByteBuffer.wrap(pcmBytes).order(ByteOrder.LITTLE_ENDIAN);
            for (int i = 0; i < frames; i++) {
                float sum = 0f;
                for (int c = 0; c < channels; c++) sum += bb.getShort() / 32768.0f;
                mono[i] = sum / channels;
            }
            float[] resampled = resampleLinear(mono, sampleRate, TARGET_SAMPLE_RATE);
            ensureAudible(resampled);
            return resampled;
        } catch (IOException e) {
            throw e;
        } catch (Throwable t) {
            throw new IOException("音频解码失败，请使用标准 WAV 文件：" + t.getMessage());
        } finally {
            if (codec != null) {
                try { codec.stop(); } catch (Exception ignored) {}
                try { codec.release(); } catch (Exception ignored) {}
            }
            try { extractor.release(); } catch (Exception ignored) {}
        }
    }

    static float[] resampleLinear(float[] input, int srcRate, int dstRate) {
        if (srcRate == dstRate || input.length == 0) return input;
        int outLen = Math.max(1, (int) Math.round(input.length * (double) dstRate / srcRate));
        float[] out = new float[outLen];
        double ratio = (double) srcRate / dstRate;
        for (int i = 0; i < outLen; i++) {
            double pos = i * ratio;
            int idx = (int) pos;
            double frac = pos - idx;
            float a = input[Math.min(idx, input.length - 1)];
            float b = input[Math.min(idx + 1, input.length - 1)];
            out[i] = (float) (a + (b - a) * frac);
        }
        return out;
    }

    private static void ensureAudible(float[] samples) throws IOException {
        boolean audible = false;
        for (float s : samples) {
            if (Float.isFinite(s) && Math.abs(s) > 1e-5f) { audible = true; break; }
        }
        if (!audible) throw new IOException("参考音频为静音或包含无效采样。");
    }

    static byte[] encodeMono32kWav16(float[] samples) {
        int dataLen = samples.length * 2;
        byte[] out = new byte[44 + dataLen];
        out[0] = 'R'; out[1] = 'I'; out[2] = 'F'; out[3] = 'F';
        putIntLE(out, 4, 36 + dataLen);
        out[8] = 'W'; out[9] = 'A'; out[10] = 'V'; out[11] = 'E';
        out[12] = 'f'; out[13] = 'm'; out[14] = 't'; out[15] = ' ';
        putIntLE(out, 16, 16);
        out[20] = 1; out[22] = 1;
        putIntLE(out, 24, TARGET_SAMPLE_RATE);
        putIntLE(out, 28, TARGET_SAMPLE_RATE * 2);
        out[32] = 2; out[34] = 16;
        out[36] = 'd'; out[37] = 'a'; out[38] = 't'; out[39] = 'a';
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
