package com.qiban.companion;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.SoundPool;
import android.os.Build;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BooleanSupplier;

/**
 * Phase 6B six-stage haptic + zero-asset procedural PCM SoundPool micro-sound engine for Android.
 * Never requests AudioFocus (USAGE_ASSISTANCE_SONIFICATION) and auto-mutes sound during TTS/voice calls.
 */
final class TapticAudioEngine implements AutoCloseable {
    enum Cue { REVEAL, TICK, HOME_ANCHOR, CONFIRM, CANCEL, BOUNDARY }

    private static final String PREFS_NAME = "qiban_taptic_prefs";
    private static final int SAMPLE_RATE = 44100;
    private static final double[] PENTATONIC_HZ = { 587.33, 659.25, 783.99, 880.00, 1046.50 };

    private final Context context;
    private final SharedPreferences prefs;
    private final Vibrator vibrator;
    private final AudioManager audioManager;
    private final SoundPool soundPool;
    private final Map<String, Integer> soundIds = new ConcurrentHashMap<>();
    private final ExecutorService synthPool = Executors.newSingleThreadExecutor();
    private final BooleanSupplier voiceOrSpeechActive;
    private volatile boolean closed = false;
    private volatile long lastTickMs = 0L;

    TapticAudioEngine(Context context, BooleanSupplier voiceOrSpeechActive) {
        this.context = context.getApplicationContext();
        this.voiceOrSpeechActive = voiceOrSpeechActive != null ? voiceOrSpeechActive : () -> false;
        this.prefs = this.context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        this.audioManager = (AudioManager) this.context.getSystemService(Context.AUDIO_SERVICE);
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = (VibratorManager) this.context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            this.vibrator = vm != null ? vm.getDefaultVibrator() : null;
        } else {
            this.vibrator = (Vibrator) this.context.getSystemService(Context.VIBRATOR_SERVICE);
        }
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        this.soundPool = new SoundPool.Builder()
            .setMaxStreams(4)
            .setAudioAttributes(attrs)
            .build();
        synthPool.execute(this::preRenderAllSounds);
    }

    boolean isHapticEnabled() { return prefs.getBoolean("hapticEnabled", true); }
    float getHapticStrength() { return clamp01(prefs.getFloat("hapticStrength", 0.75f)); }
    boolean isSoundEnabled() { return prefs.getBoolean("soundEnabled", true); }
    float getSoundVolume() { return clamp01(prefs.getFloat("soundVolume", 0.35f)); }
    String getSoundTimbre() {
        String raw = prefs.getString("soundTimbre", "crystal");
        return "wood".equals(raw) ? "wood" : "crystal";
    }
    String getTriggerEdge() {
        String raw = prefs.getString("triggerEdge", "right");
        return ("left".equals(raw) || "both".equals(raw)) ? raw : "right";
    }

    JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("hapticEnabled", isHapticEnabled());
            o.put("hapticStrength", Math.round(getHapticStrength() * 100.0) / 100.0);
            o.put("soundEnabled", isSoundEnabled());
            o.put("soundVolume", Math.round(getSoundVolume() * 100.0) / 100.0);
            o.put("soundTimbre", getSoundTimbre());
            o.put("triggerEdge", getTriggerEdge());
        } catch (JSONException ignored) {}
        return o;
    }

    void updateFromJson(JSONObject values) {
        if (values == null) return;
        SharedPreferences.Editor ed = prefs.edit();
        if (values.has("hapticEnabled")) ed.putBoolean("hapticEnabled", values.optBoolean("hapticEnabled", true));
        if (values.has("hapticStrength")) ed.putFloat("hapticStrength", clamp01((float) values.optDouble("hapticStrength", 0.75)));
        if (values.has("soundEnabled")) ed.putBoolean("soundEnabled", values.optBoolean("soundEnabled", true));
        if (values.has("soundVolume")) ed.putFloat("soundVolume", clamp01((float) values.optDouble("soundVolume", 0.35)));
        if (values.has("soundTimbre")) {
            String t = values.optString("soundTimbre", "crystal");
            ed.putString("soundTimbre", "wood".equals(t) ? "wood" : "crystal");
        }
        if (values.has("triggerEdge")) {
            String e = values.optString("triggerEdge", "right");
            ed.putString("triggerEdge", ("left".equals(e) || "both".equals(e)) ? e : "right");
        }
        ed.apply();
    }

    void playByName(String name) {
        if (name == null) return;
        switch (name.trim().toLowerCase(Locale.ROOT)) {
            case "reveal" -> play(Cue.REVEAL, 0, 0f);
            case "tick" -> play(Cue.TICK, 2, 0f);
            case "homeanchor", "home_anchor" -> play(Cue.HOME_ANCHOR, 0, 0f);
            case "confirm" -> play(Cue.CONFIRM, 0, 0f);
            case "cancel" -> play(Cue.CANCEL, 0, 0f);
            case "boundary" -> play(Cue.BOUNDARY, 0, 0f);
            default -> {}
        }
    }

    void play(Cue cue, int slotIndex, float velocityPxPerSec) {
        if (closed) return;
        boolean speechOrCall = false;
        try { speechOrCall = voiceOrSpeechActive.getAsBoolean(); } catch (Exception ignored) {}

        if (isHapticEnabled() && vibrator != null && vibrator.hasVibrator()) {
            float k = getHapticStrength() * (speechOrCall ? 0.65f : 1.0f);
            if (k > 0.01f) triggerHaptic(cue, k, velocityPxPerSec);
        }

        if (speechOrCall || !isSoundEnabled() || cue == Cue.BOUNDARY) return;
        float vol = getSoundVolume();
        if (vol <= 0.005f) return;
        if (audioManager != null && audioManager.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) return;
        playSound(cue, slotIndex, vol);
    }

    private void triggerHaptic(Cue cue, float k, float velocity) {
        if (cue == Cue.TICK) {
            long now = SystemClock.uptimeMillis();
            if (now - lastTickMs < 45L) return;
            lastTickMs = now;
        }
        try {
            if (Build.VERSION.SDK_INT >= 30 && supportsPrimitives(cue)) {
                VibrationEffect.Composition comp = VibrationEffect.startComposition();
                switch (cue) {
                    case REVEAL -> {
                        comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, clamp01(0.45f * k), 0);
                        comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, clamp01(0.65f * k), 28);
                    }
                    case TICK -> {
                        float speed = Math.min(1.15f, Math.max(0.82f, 0.90f + Math.abs(velocity) / 2600f));
                        comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, clamp01(0.50f * k * speed), 0);
                    }
                    case HOME_ANCHOR ->
                        comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, clamp01(0.68f * k), 0);
                    case CONFIRM -> {
                        comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, clamp01(0.85f * k), 0);
                        comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, clamp01(0.35f * k), 42);
                    }
                    case CANCEL ->
                        comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, clamp01(0.40f * k), 0);
                    case BOUNDARY ->
                        comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, clamp01(0.30f * k), 0);
                }
                vibrator.vibrate(comp.compose());
                return;
            }
            // Fallback using createOneShot / createWaveform
            switch (cue) {
                case REVEAL -> vibrator.vibrate(VibrationEffect.createWaveform(
                    new long[]{ 0, 10, 18, 12 },
                    new int[]{ 0, amp(0.45f * k), 0, amp(0.65f * k) }, -1));
                case TICK -> vibrator.vibrate(VibrationEffect.createOneShot(9, amp(0.50f * k)));
                case HOME_ANCHOR -> vibrator.vibrate(VibrationEffect.createOneShot(14, amp(0.68f * k)));
                case CONFIRM -> vibrator.vibrate(VibrationEffect.createWaveform(
                    new long[]{ 0, 16, 26, 12 },
                    new int[]{ 0, amp(0.85f * k), 0, amp(0.35f * k) }, -1));
                case CANCEL -> vibrator.vibrate(VibrationEffect.createOneShot(14, amp(0.40f * k)));
                case BOUNDARY -> vibrator.vibrate(VibrationEffect.createOneShot(8, amp(0.30f * k)));
            }
        } catch (Exception ignored) {}
    }

    private boolean supportsPrimitives(Cue cue) {
        if (Build.VERSION.SDK_INT < 30 || vibrator == null) return false;
        try {
            return switch (cue) {
                case REVEAL, CONFIRM -> vibrator.areAllPrimitivesSupported(
                    VibrationEffect.Composition.PRIMITIVE_CLICK,
                    VibrationEffect.Composition.PRIMITIVE_LOW_TICK);
                case TICK -> vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK);
                case HOME_ANCHOR -> vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_CLICK);
                case CANCEL, BOUNDARY -> vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_LOW_TICK);
            };
        } catch (Exception e) {
            return false;
        }
    }

    private void playSound(Cue cue, int slotIndex, float vol) {
        String prefix = getSoundTimbre() + ":";
        String key;
        switch (cue) {
            case REVEAL -> key = prefix + "reveal";
            case TICK -> {
                int idx = Math.max(0, Math.min(PENTATONIC_HZ.length - 1, slotIndex - 1));
                key = prefix + "tick_" + idx;
            }
            case HOME_ANCHOR -> key = prefix + "homeAnchor";
            case CONFIRM -> key = prefix + "confirm";
            case CANCEL -> key = prefix + "cancel";
            default -> { return; }
        }
        Integer id = soundIds.get(key);
        if (id != null && id > 0) {
            soundPool.play(id, vol, vol, 1, 0, 1.0f);
        }
    }

    private void preRenderAllSounds() {
        File dir = new File(context.getCacheDir(), "taptic_pcm");
        if (!dir.exists()) dir.mkdirs();
        for (String timbre : new String[]{ "crystal", "wood" }) {
            boolean wood = "wood".equals(timbre);
            registerPcm(dir, timbre + ":reveal", synthReveal(wood));
            for (int i = 0; i < PENTATONIC_HZ.length; i++) {
                registerPcm(dir, timbre + ":tick_" + i, synthTick(PENTATONIC_HZ[i], wood));
            }
            registerPcm(dir, timbre + ":homeAnchor", synthChord(523.25, 783.99, 22, wood));
            registerPcm(dir, timbre + ":confirm", synthChord(659.25, 987.77, 90, wood));
            registerPcm(dir, timbre + ":cancel", synthSweep(420.0, 260.0, 25, wood));
        }
    }

    private void registerPcm(File dir, String key, short[] samples) {
        if (closed) return;
        try {
            File out = new File(dir, key.replace(':', '_') + ".wav");
            try (FileOutputStream fos = new FileOutputStream(out)) {
                fos.write(encodeWav(samples));
            }
            int sid = soundPool.load(out.getAbsolutePath(), 1);
            if (sid > 0) soundIds.put(key, sid);
        } catch (Exception ignored) {}
    }

    private static short[] synthReveal(boolean wood) {
        int count = Math.max(32, (int) (SAMPLE_RATE * 18.0 / 1000.0));
        short[] pcm = new short[count];
        double lp = 0.0, phase = 0.0;
        long seed = 0x9E3779B97F4A7C15L;
        double dur = 18.0 / 1000.0;
        for (int i = 0; i < count; i++) {
            double t = i / (double) SAMPLE_RATE;
            double p = i / (double) Math.max(1, count - 1);
            double env = Math.sin(Math.PI * Math.pow(p, 0.65)) * Math.exp(-p * 1.4);
            seed = seed * 6364136223846793005L + 1442695040888963407L;
            double white = (((seed >>> 33) & 0x7FFFFFFFL) / (double) 0x7FFFFFFFL) * 2.0 - 1.0;
            lp += (wood ? 0.14 : 0.24) * (white - lp);
            double freq = 380.0 + (520.0 - 380.0) * (t / dur);
            phase += 2.0 * Math.PI * freq / SAMPLE_RATE;
            double tone = Math.sin(phase) + (wood ? 0.08 * Math.sin(phase * 1.5) : 0.22 * Math.sin(phase * 2.0));
            pcm[i] = toSample((0.42 * lp + 0.58 * tone) * env * 0.55);
        }
        return pcm;
    }

    private static short[] synthTick(double freq, boolean wood) {
        int count = Math.max(32, (int) (SAMPLE_RATE * 14.0 / 1000.0));
        short[] pcm = new short[count];
        double base = wood ? freq * 0.72 : freq;
        for (int i = 0; i < count; i++) {
            double t = i / (double) SAMPLE_RATE;
            double p = i / (double) Math.max(1, count - 1);
            double env = Math.min(1.0, p * 12.0) * Math.exp(-p * (wood ? 6.2 : 4.6));
            double w = 2.0 * Math.PI * base * t;
            double s = wood
                ? (Math.sin(w) + 0.18 * Math.sin(w * 2.75) * Math.exp(-p * 9.0))
                : (Math.sin(w) + 0.34 * Math.sin(w * 2.0) + 0.14 * Math.sin(w * 3.0));
            pcm[i] = toSample(s * env * 0.48);
        }
        return pcm;
    }

    private static short[] synthChord(double f1, double f2, int durationMs, boolean wood) {
        int count = Math.max(32, (int) (SAMPLE_RATE * durationMs / 1000.0));
        short[] pcm = new short[count];
        double mul = wood ? 0.78 : 1.0;
        for (int i = 0; i < count; i++) {
            double t = i / (double) SAMPLE_RATE;
            double p = i / (double) Math.max(1, count - 1);
            double env = Math.min(1.0, p * (durationMs > 40 ? 18.0 : 10.0)) * Math.exp(-p * (wood ? 5.2 : 3.6));
            double w1 = 2.0 * Math.PI * f1 * mul * t;
            double w2 = 2.0 * Math.PI * f2 * mul * t;
            double body = 0.62 * Math.sin(w1) + 0.38 * Math.sin(w2);
            double shimmer = wood ? 0.08 * Math.sin(w1 * 2.0) * Math.exp(-p * 8.0) : 0.18 * Math.sin(w2 * 2.0) * Math.exp(-p * 4.5);
            pcm[i] = toSample((body + shimmer) * env * 0.52);
        }
        return pcm;
    }

    private static short[] synthSweep(double f0, double f1, int durationMs, boolean wood) {
        int count = Math.max(32, (int) (SAMPLE_RATE * durationMs / 1000.0));
        short[] pcm = new short[count];
        double dur = durationMs / 1000.0;
        double phase = 0.0;
        for (int i = 0; i < count; i++) {
            double t = i / (double) SAMPLE_RATE;
            double p = i / (double) Math.max(1, count - 1);
            double env = Math.min(1.0, p * 8.0) * Math.exp(-p * (wood ? 4.8 : 3.6));
            double freq = (f0 + (f1 - f0) * (t / dur)) * (wood ? 0.85 : 1.0);
            phase += 2.0 * Math.PI * freq / SAMPLE_RATE;
            pcm[i] = toSample(Math.sin(phase) * env * 0.46);
        }
        return pcm;
    }

    private static byte[] encodeWav(short[] pcm) {
        int dataSize = pcm.length * 2;
        ByteBuffer buf = ByteBuffer.allocate(44 + dataSize).order(ByteOrder.LITTLE_ENDIAN);
        buf.put((byte) 'R').put((byte) 'I').put((byte) 'F').put((byte) 'F');
        buf.putInt(36 + dataSize);
        buf.put((byte) 'W').put((byte) 'A').put((byte) 'V').put((byte) 'E');
        buf.put((byte) 'f').put((byte) 'm').put((byte) 't').put((byte) ' ');
        buf.putInt(16);
        buf.putShort((short) 1); // PCM
        buf.putShort((short) 1); // mono
        buf.putInt(SAMPLE_RATE);
        buf.putInt(SAMPLE_RATE * 2);
        buf.putShort((short) 2);
        buf.putShort((short) 16);
        buf.put((byte) 'd').put((byte) 'a').put((byte) 't').put((byte) 'a');
        buf.putInt(dataSize);
        for (short s : pcm) buf.putShort(s);
        return buf.array();
    }

    private static short toSample(double v) {
        double c = Math.max(-0.95, Math.min(0.95, v));
        return (short) Math.round(c * 32767.0);
    }

    private static float clamp01(float v) { return Math.max(0f, Math.min(1f, v)); }
    private static int amp(float scale) { return Math.max(1, Math.min(255, Math.round(scale * 255f))); }

    @Override public void close() {
        closed = true;
        synthPool.shutdownNow();
        try { soundPool.release(); } catch (Exception ignored) {}
    }
}
