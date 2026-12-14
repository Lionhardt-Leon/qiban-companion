package com.qiban.companion;

import static org.junit.Assert.*;
import java.io.*;
import java.nio.*;
import java.nio.file.Files;
import java.util.*;
import org.json.*;
import org.junit.Test;

public class VoiceEmotionRefTest {
    private static byte[] buildPcm16Wav(int sampleRate, int channels, double seconds, double freqHz) {
        int frames = (int) Math.round(sampleRate * seconds);
        int dataLen = frames * channels * 2;
        ByteBuffer buf = ByteBuffer.allocate(44 + dataLen).order(ByteOrder.LITTLE_ENDIAN);
        buf.put("RIFF".getBytes());
        buf.putInt(36 + dataLen);
        buf.put("WAVEfmt ".getBytes());
        buf.putInt(16);
        buf.putShort((short) 1);
        buf.putShort((short) channels);
        buf.putInt(sampleRate);
        buf.putInt(sampleRate * channels * 2);
        buf.putShort((short) (channels * 2));
        buf.putShort((short) 16);
        buf.put("data".getBytes());
        buf.putInt(dataLen);
        for (int i = 0; i < frames; i++) {
            short v = (short) (Math.sin(2.0 * Math.PI * freqHz * i / sampleRate) * 0.4 * 32767.0);
            for (int c = 0; c < channels; c++) buf.putShort(v);
        }
        return buf.array();
    }

    @Test
    public void userSlotIsolationAndResampleToMono32k() throws Exception {
        File tmp = Files.createTempDirectory("qiban-emo-test-").toFile();
        try {
            File userRoot = new File(tmp, "voice-emotion-refs");
            File modelRoot = new File(tmp, "voice-packs/enya/voices/zh");
            new File(modelRoot, "refs").mkdirs();
            VoiceEmotionRefStore store = new VoiceEmotionRefStore(userRoot);

            File src16kStereo = new File(tmp, "stereo16k.wav");
            Files.write(src16kStereo.toPath(), buildPcm16Wav(16000, 2, 2.5, 1000.0));

            JSONObject res = store.importAudio(src16kStereo, "hq:enya.zh", modelRoot, "shy");
            assertEquals(2.5, res.getDouble("durationSeconds"), 0.15);
            assertEquals("", res.getString("warning"));
            assertEquals("acoustic", res.getJSONObject("slot").getString("badge"));

            File stored = new File(store.slotDirectory("enya.zh", "shy"), "ref.wav");
            assertTrue(stored.isFile());
            assertTrue(stored.getCanonicalPath().startsWith(userRoot.getCanonicalPath()));
            byte[] storedBytes = Files.readAllBytes(stored.toPath());
            ByteBuffer hdr = ByteBuffer.wrap(storedBytes).order(ByteOrder.LITTLE_ENDIAN);
            assertEquals(1, Short.toUnsignedInt(hdr.getShort(22))); // mono
            assertEquals(32000, hdr.getInt(24)); // 32kHz
            assertEquals(16, Short.toUnsignedInt(hdr.getShort(34))); // 16-bit PCM

            // Short 1.0s gets gentle recommendation warning; 0.1s is rejected
            File warnWav = new File(tmp, "warn1s.wav");
            Files.write(warnWav.toPath(), buildPcm16Wav(32000, 1, 1.0, 440.0));
            JSONObject warnRes = store.importAudio(warnWav, "enya.zh", modelRoot, "tease");
            assertFalse(warnRes.getString("warning").isEmpty());

            File shortWav = new File(tmp, "short01s.wav");
            Files.write(shortWav.toPath(), buildPcm16Wav(32000, 1, 0.1, 440.0));
            assertThrows(IOException.class, () -> store.importAudio(shortWav, "enya.zh", modelRoot, "happy"));
        } finally {
            FilesSupport.deleteTree(tmp, tmp.getParentFile());
        }
    }

    @Test
    public void branchABAntiMisalignmentAndPromptValidation() throws Exception {
        File tmp = Files.createTempDirectory("qiban-emo-ab-").toFile();
        try {
            File userRoot = new File(tmp, "voice-emotion-refs");
            VoiceEmotionRefStore store = new VoiceEmotionRefStore(userRoot);
            File wav = new File(tmp, "ref.wav");
            Files.write(wav.toPath(), buildPcm16Wav(32000, 1, 3.0, 880.0));
            store.importAudio(wav, "enya.zh", null, "soft");

            // WAV + ref.txt WITHOUT prompt_semantic.bin MUST remain Branch B ("acoustic")!
            store.saveReferenceText("别担心，我在这里轻声陪着你。", "enya.zh", null, "soft");
            VoiceEmotionRefStore.ResolvedRef rB = store.resolve("enya.zh", null, "soft");
            assertNotNull(rB);
            assertEquals("acoustic", rB.mode());
            assertEquals("acoustic", VoiceEmotionRefStore.selectRefBranch(true, true, 0));

            // Invalid prompt_semantic.bin sizes rejected
            for (int bad : new int[]{0, 7, 10, 4008}) {
                assertThrows(IOException.class, () -> store.importPromptSemantic(new byte[bad], "enya.zh", null, "soft"));
            }

            // Adding valid 64-byte prompt_semantic.bin upgrades to Branch A ("full")
            JSONObject fullRes = store.importPromptSemantic(new byte[64], "enya.zh", null, "soft");
            assertEquals("full", fullRes.getJSONObject("slot").getString("badge"));
            VoiceEmotionRefStore.ResolvedRef rA = store.resolve("enya.zh", null, "soft");
            assertNotNull(rA);
            assertEquals("full", rA.mode());
            assertEquals("full", VoiceEmotionRefStore.selectRefBranch(true, true, 64));
        } finally {
            FilesSupport.deleteTree(tmp, tmp.getParentFile());
        }
    }

    @Test
    public void threeLevelFallbackAndCloseKinDegradation() throws Exception {
        File tmp = Files.createTempDirectory("qiban-emo-fb-").toFile();
        try {
            File userRoot = new File(tmp, "voice-emotion-refs");
            File modelRoot = new File(tmp, "pack/voices/zh");
            File refsDir = new File(modelRoot, "refs");
            refsDir.mkdirs();
            VoiceEmotionRefStore store = new VoiceEmotionRefStore(userRoot);

            // Level 2: bundled soft.wav -> intimate & shy degrade to bundled soft; happy/angry/sad/tease -> null (defaultRef)
            Files.write(new File(refsDir, "soft.wav").toPath(), buildPcm16Wav(32000, 1, 2.5, 500.0));
            VoiceEmotionRefStore.ResolvedRef fromBundled = store.resolve("enya.zh", modelRoot, "intimate");
            assertNotNull(fromBundled);
            assertEquals("bundled", fromBundled.source());
            assertEquals("soft", fromBundled.resolvedEmotion());
            assertNull(store.resolve("enya.zh", modelRoot, "happy"));
            assertNull(store.resolve("enya.zh", modelRoot, "angry"));
            assertNull(store.resolve("enya.zh", modelRoot, "sad"));
            assertNull(store.resolve("enya.zh", modelRoot, "tease"));

            // Level 1: user shy overrides bundled soft for both shy and intimate
            File shyWav = new File(tmp, "shy.wav");
            Files.write(shyWav.toPath(), buildPcm16Wav(32000, 1, 2.5, 600.0));
            store.importAudio(shyWav, "enya.zh", modelRoot, "shy");
            VoiceEmotionRefStore.ResolvedRef intFromShy = store.resolve("enya.zh", modelRoot, "intimate");
            assertNotNull(intFromShy);
            assertEquals("user", intFromShy.source());
            assertEquals("shy", intFromShy.resolvedEmotion());

            // Delete user shy -> intimate cleanly falls back to bundled soft
            store.deleteSlot("enya.zh", modelRoot, "shy");
            VoiceEmotionRefStore.ResolvedRef reverted = store.resolve("enya.zh", modelRoot, "intimate");
            assertNotNull(reverted);
            assertEquals("bundled", reverted.source());
            assertEquals("soft", reverted.resolvedEmotion());
        } finally {
            FilesSupport.deleteTree(tmp, tmp.getParentFile());
        }
    }

    @Test
    public void stftSpectrogramShapeAndPeakFrequencyBin() throws Exception {
        File tmp = Files.createTempDirectory("qiban-stft-").toFile();
        try {
            // 2.0 seconds of 1000Hz sine at 32kHz -> bin = 1000 * 2048 / 32000 = 64
            File wav = new File(tmp, "sine1k.wav");
            Files.write(wav.toPath(), buildPcm16Wav(32000, 1, 2.0, 1000.0));
            NeuralVoice.Spectrogram spec = NeuralVoice.wavSpectrogram(wav);
            assertArrayEquals(new long[]{1, 1025, 100}, spec.shape());
            int frames = (int) spec.shape()[2];
            assertEquals(1025 * frames, spec.data().length);
            int midFrame = frames / 2;
            int peakBin = 0;
            float peakVal = -1f;
            for (int k = 0; k <= 1024; k++) {
                float v = spec.data()[k * frames + midFrame];
                assertTrue("non-finite STFT value", Float.isFinite(v) && v > 0f);
                if (v > peakVal) { peakVal = v; peakBin = k; }
            }
            assertEquals("Expected 1000Hz peak at FFT bin 64", 64, peakBin);
        } finally {
            FilesSupport.deleteTree(tmp, tmp.getParentFile());
        }
    }
}
