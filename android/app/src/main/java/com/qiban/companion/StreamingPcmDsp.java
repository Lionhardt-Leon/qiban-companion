package com.qiban.companion;

/**
 * Pure-JVM DSP utilities for canonical 32kHz mono Float32/Int16 streaming PCM audio:
 * linear resampling, 5ms chunk edge smoothing, 20ms anti-pop linear fade-out,
 * cold-start 20ms lead-in silence, and RMS mouth-level metering.
 * Zero {@code android.*} imports.
 */
final class StreamingPcmDsp {
    record PreparedPcm(float[] samples, float rmsLevel) {}

    private StreamingPcmDsp() {}

    static float[] resample(float[] samples, int sourceRate, int targetRate) {
        if (samples == null || samples.length == 0 || sourceRate <= 0 || targetRate <= 0) {
            return new float[0];
        }
        if (sourceRate == targetRate) {
            float[] out = new float[samples.length];
            for (int i = 0; i < samples.length; i++) {
                out[i] = clampSample(samples[i]);
            }
            return out;
        }
        double ratio = (double) sourceRate / (double) targetRate;
        int outCount = Math.max(1, (int) Math.round(samples.length / ratio));
        float[] out = new float[outCount];
        int maxIdx = samples.length - 1;
        for (int i = 0; i < outCount; i++) {
            double srcPos = i * ratio;
            int idx0 = Math.min(maxIdx, (int) srcPos);
            int idx1 = Math.min(maxIdx, idx0 + 1);
            float frac = (float) (srcPos - idx0);
            float s0 = Float.isFinite(samples[idx0]) ? samples[idx0] : 0.0f;
            float s1 = Float.isFinite(samples[idx1]) ? samples[idx1] : 0.0f;
            out[i] = clampSample(s0 + (s1 - s0) * frac);
        }
        return out;
    }

    static void applyEdgeSmoothing(float[] samples, int sampleRate, int fadeMs) {
        if (samples == null || samples.length == 0 || sampleRate <= 0 || fadeMs <= 0) {
            return;
        }
        int maxFade = samples.length / 2;
        int fadeCount = Math.min(maxFade, Math.max(1, sampleRate * fadeMs / 1000));
        if (fadeCount <= 0) {
            return;
        }
        for (int i = 0; i < fadeCount; i++) {
            float gain = (float) i / (float) fadeCount;
            samples[i] *= gain;
            int tailIndex = samples.length - 1 - i;
            samples[tailIndex] *= gain;
        }
    }

    static void applyLinearFadeOut(float[] samples, int sampleRate, int fadeMs) {
        if (samples == null || samples.length == 0 || sampleRate <= 0 || fadeMs <= 0) {
            return;
        }
        int fadeCount = Math.min(samples.length, Math.max(1, sampleRate * fadeMs / 1000));
        int start = samples.length - fadeCount;
        int denom = Math.max(1, fadeCount);
        for (int i = 0; i < fadeCount; i++) {
            float gain = (float) (fadeCount - 1 - i) / (float) denom;
            samples[start + i] *= gain;
        }
    }

    static float[] prependLeadSilence(float[] samples, int sampleRate, int leadMs) {
        if (samples == null) {
            return new float[0];
        }
        if (sampleRate <= 0 || leadMs <= 0) {
            return samples;
        }
        int leadSamples = sampleRate * leadMs / 1000;
        if (leadSamples <= 0) {
            return samples;
        }
        float[] padded = new float[leadSamples + samples.length];
        System.arraycopy(samples, 0, padded, leadSamples, samples.length);
        return padded;
    }

    static short[] floatToInt16Pcm(float[] samples) {
        if (samples == null || samples.length == 0) {
            return new short[0];
        }
        short[] out = new short[samples.length];
        for (int i = 0; i < samples.length; i++) {
            float clamped = clampSample(samples[i]);
            int scaled = Math.round(clamped * 32767.0f);
            out[i] = (short) Math.max(Short.MIN_VALUE, Math.min(Short.MAX_VALUE, scaled));
        }
        return out;
    }

    static float rmsLevel(float[] samples) {
        if (samples == null || samples.length == 0) {
            return 0.0f;
        }
        return rmsLevel(samples, 0, samples.length);
    }

    static float rmsLevel(float[] samples, int offset, int length) {
        if (samples == null || length <= 0 || offset < 0 || offset >= samples.length) {
            return 0.0f;
        }
        int end = Math.min(samples.length, offset + length);
        int span = end - offset;
        int step = Math.max(1, span / 512);
        double sum = 0.0;
        int count = 0;
        for (int idx = offset; idx < end; idx += step) {
            double v = samples[idx];
            if (Double.isFinite(v)) {
                sum += v * v;
                count++;
            }
        }
        if (count == 0) {
            return 0.0f;
        }
        double rms = Math.sqrt(sum / count);
        return (float) Math.min(1.0, Math.max(0.0, rms * 4.5));
    }

    static PreparedPcm prepareChunk(
            float[] rawSamples,
            int sourceRate,
            int targetRate,
            int edgeSmoothMs,
            int leadSilenceMs
    ) {
        float[] pcm = resample(rawSamples, sourceRate, targetRate);
        if (pcm.length == 0) {
            return new PreparedPcm(pcm, 0.0f);
        }
        applyEdgeSmoothing(pcm, targetRate, edgeSmoothMs);
        if (leadSilenceMs > 0) {
            pcm = prependLeadSilence(pcm, targetRate, leadSilenceMs);
        }
        return new PreparedPcm(pcm, rmsLevel(pcm));
    }

    private static float clampSample(float v) {
        if (!Float.isFinite(v)) {
            return 0.0f;
        }
        return Math.max(-1.0f, Math.min(1.0f, v));
    }
}
