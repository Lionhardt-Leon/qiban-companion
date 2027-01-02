package com.qiban.companion;

import android.content.Context;
import android.media.AudioManager;
import android.media.AudioTrack;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.LongConsumer;

/**
 * Low-latency Android {@link AudioTrack#MODE_STREAM} gapless Float32 PCM player.
 * Applies 5ms edge smoothing + 20ms cold-start lead silence via {@link StreamingPcmDsp},
 * executes {@code <= 20ms} linear fade-out before {@code pause() + flush()} on barge-in,
 * respects active call audio attributes, and enforces real-time Bluetooth/headphone privacy protection.
 */
final class StreamingPcmPlayer implements StreamingTtsContract.PcmPlayer, AutoCloseable {
    private static final int WRITE_SLICE_SAMPLES = 640; // 20ms at 32kHz
    private static final long STALL_TIMEOUT_NS = 2_000_000_000L;

    private final AudioManager audioManager;
    private final int canonicalRate;
    private final BooleanSupplier headsetChecker;
    private final BooleanSupplier inCallChecker;
    private final Consumer<Float> onMouthLevel;
    private final Runnable onRouteBlocked;

    private final Object trackOpLock = new Object();
    private final AtomicBoolean playing = new AtomicBoolean(false);
    private final AtomicBoolean bluetoothOnly = new AtomicBoolean(false);
    private final AtomicBoolean closed = new AtomicBoolean(false);
    private final AtomicLong playbackEpoch = new AtomicLong(0L);

    private long fadeEpoch = 0L;
    private volatile float targetVolume = 1.0f;
    private AudioTrack track = null;
    private int trackUsage = -1;
    private long cumulativeWrittenFrames = 0L;
    private boolean coldStart = true;
    private StreamingPcmAudioRoute.RemovalGuard removalGuard = null;

    StreamingPcmPlayer(
            Context context,
            BooleanSupplier inCallChecker,
            Consumer<Float> onMouthLevel,
            Runnable onRouteBlocked
    ) {
        this(
                context != null ? (AudioManager) context.getSystemService(Context.AUDIO_SERVICE) : null,
                null,
                inCallChecker,
                onMouthLevel,
                onRouteBlocked
        );
    }

    StreamingPcmPlayer(
            AudioManager audioManager,
            BooleanSupplier customHeadsetChecker,
            BooleanSupplier inCallChecker,
            Consumer<Float> onMouthLevel,
            Runnable onRouteBlocked
    ) {
        this.audioManager = audioManager;
        this.canonicalRate = StreamingTtsContract.CANONICAL_SAMPLE_RATE;
        this.headsetChecker = customHeadsetChecker != null
                ? customHeadsetChecker
                : () -> StreamingPcmAudioRoute.isBluetoothOrHeadphonesConnected(audioManager);
        this.inCallChecker = inCallChecker != null ? inCallChecker : () -> false;
        this.onMouthLevel = onMouthLevel;
        this.onRouteBlocked = onRouteBlocked;
        this.removalGuard = StreamingPcmAudioRoute.registerRemovalGuard(
                audioManager,
                () -> !closed.get() && playing.get() && isPrivacyBlocked(),
                () -> enforceRouteBlockImmediate(false)
        );
    }

    @Override
    public boolean isPlaying() {
        return playing.get();
    }

    @Override
    public void updateBluetoothOnly(boolean enabled) {
        bluetoothOnly.set(enabled);
        if (enabled && playing.get() && !headsetChecker.getAsBoolean()) {
            enforceRouteBlockImmediate(true);
        }
    }

    @Override
    public void updateVolume(float volume) {
        float clamped = Float.isFinite(volume) ? Math.max(0.0f, Math.min(1.0f, volume)) : 1.0f;
        targetVolume = clamped;
        synchronized (trackOpLock) {
            if (!closed.get()) {
                StreamingPcmAudioRoute.setVolumeQuietly(track, clamped);
            }
        }
    }

    @Override
    public boolean playChunk(StreamingTtsContract.PcmChunk chunk, LongConsumer onStartedNanos) {
        if (closed.get() || chunk == null || chunk.samples() == null || chunk.samples().length == 0) {
            return !closed.get();
        }
        if (isPrivacyBlocked()) {
            enforceRouteBlockImmediate(true);
            return false;
        }
        int leadMs;
        synchronized (trackOpLock) {
            leadMs = coldStart ? StreamingTtsContract.COLD_START_LEAD_SILENCE_MS : 0;
        }
        StreamingPcmDsp.PreparedPcm prepared = StreamingPcmDsp.prepareChunk(
                chunk.samples(),
                chunk.sampleRate(),
                canonicalRate,
                StreamingTtsContract.DEFAULT_EDGE_SMOOTH_MS,
                leadMs
        );
        float[] pcm = prepared.samples();
        if (pcm.length == 0) {
            return true;
        }

        long localEpoch = playbackEpoch.get();
        long chunkStartFrame;
        int offset;
        long startedAtNs;
        synchronized (trackOpLock) {
            if (closed.get() || localEpoch != playbackEpoch.get()) {
                return false;
            }
            fadeEpoch++;
            AudioTrack active = ensureTrackLocked();
            if (active == null) {
                return false;
            }
            chunkStartFrame = cumulativeWrittenFrames;
            int firstAccepted = StreamingPcmAudioRoute.writeNonBlocking(
                    active, pcm, 0, Math.min(WRITE_SLICE_SAMPLES, pcm.length)
            );
            if (firstAccepted < 0) {
                return false;
            }
            offset = firstAccepted;
            cumulativeWrittenFrames += firstAccepted;
            try {
                active.setVolume(targetVolume);
                if (active.getPlayState() != AudioTrack.PLAYSTATE_PLAYING) {
                    active.play();
                }
            } catch (IllegalStateException ignored) {
                return false;
            }
            playing.set(true);
            coldStart = false;
            startedAtNs = System.nanoTime();
        }

        notifyMouthLevel(prepared.rmsLevel());
        if (onStartedNanos != null) {
            onStartedNanos.accept(startedAtNs);
        }

        if (!writeRemainingSlices(pcm, offset, localEpoch)) {
            return false;
        }

        long targetEndFrame = chunkStartFrame + pcm.length;
        long overlapMargin = chunk.lastChunkOfTurn() ? 0L : (canonicalRate * 20L / 1000L);
        boolean drained = awaitPlaybackHead(Math.max(chunkStartFrame, targetEndFrame - overlapMargin), localEpoch);
        if (chunk.lastChunkOfTurn()) {
            synchronized (trackOpLock) {
                if (localEpoch == playbackEpoch.get()) {
                    playing.set(false);
                }
            }
            notifyMouthLevel(0.0f);
        }
        return drained && localEpoch == playbackEpoch.get() && !closed.get();
    }

    @Override
    public double fadeOutAndStop(int fadeMs, StreamingTtsContract.InterruptReason reason) {
        long startNs = System.nanoTime();
        int clampedFade = Math.max(4, Math.min(StreamingTtsContract.DEFAULT_FADE_OUT_MS, fadeMs));
        long myFadeEpoch;
        boolean wasPlaying;
        float baseVol;
        synchronized (trackOpLock) {
            myFadeEpoch = ++fadeEpoch;
            playbackEpoch.incrementAndGet();
            wasPlaying = playing.getAndSet(false);
            baseVol = targetVolume;
        }
        if (wasPlaying) {
            notifyMouthLevel(0.0f);
        }
        StreamingPcmAudioRoute.runFadeOutWithEpoch(
                trackOpLock, clampedFade, wasPlaying, baseVol,
                () -> !closed.get() && fadeEpoch == myFadeEpoch,
                vol -> StreamingPcmAudioRoute.setVolumeQuietly(track, vol),
                StreamingPcmAudioRoute::sleepQuietly,
                () -> {
                    StreamingPcmAudioRoute.pauseFlushRestore(track, false, targetVolume);
                    cumulativeWrittenFrames = 0L;
                    coldStart = true;
                }
        );
        return Math.max(0.0, (System.nanoTime() - startNs) / 1_000_000.0);
    }

    @Override
    public void close() {
        if (!closed.compareAndSet(false, true)) {
            return;
        }
        playing.set(false);
        StreamingPcmAudioRoute.RemovalGuard guard;
        synchronized (trackOpLock) {
            fadeEpoch++;
            playbackEpoch.incrementAndGet();
            guard = removalGuard;
            removalGuard = null;
            StreamingPcmAudioRoute.releaseQuietly(track);
            track = null;
            trackUsage = -1;
            cumulativeWrittenFrames = 0L;
            coldStart = true;
        }
        StreamingPcmAudioRoute.unregisterRemovalGuard(audioManager, guard);
        notifyMouthLevel(0.0f);
    }

    private boolean writeRemainingSlices(float[] pcm, int startOffset, long localEpoch) {
        int offset = startOffset;
        long lastProgressNs = System.nanoTime();
        while (offset < pcm.length) {
            if (closed.get() || localEpoch != playbackEpoch.get()) {
                return false;
            }
            if (isPrivacyBlocked()) {
                enforceRouteBlockImmediate(true);
                return false;
            }
            int count = Math.min(WRITE_SLICE_SAMPLES, pcm.length - offset);
            int accepted;
            synchronized (trackOpLock) {
                if (track == null || closed.get() || localEpoch != playbackEpoch.get()) {
                    return false;
                }
                accepted = StreamingPcmAudioRoute.writeNonBlocking(track, pcm, offset, count);
                if (accepted > 0) {
                    cumulativeWrittenFrames += accepted;
                }
            }
            if (accepted < 0) {
                return false;
            }
            if (accepted > 0) {
                notifyMouthLevel(StreamingPcmDsp.rmsLevel(pcm, offset, accepted));
                offset += accepted;
                lastProgressNs = System.nanoTime();
            } else {
                if (System.nanoTime() - lastProgressNs >= STALL_TIMEOUT_NS) {
                    return false;
                }
                StreamingPcmAudioRoute.sleepQuietly(4L);
            }
        }
        return true;
    }

    private boolean awaitPlaybackHead(long waitFrame, long localEpoch) {
        long lastHead = 0L;
        long lastProgressNs = System.nanoTime();
        while (!closed.get() && localEpoch == playbackEpoch.get()) {
            if (isPrivacyBlocked()) {
                enforceRouteBlockImmediate(true);
                return false;
            }
            long head;
            synchronized (trackOpLock) {
                head = StreamingPcmAudioRoute.playbackHeadQuietly(track);
            }
            if (head < 0L) {
                return false;
            }
            if (head >= waitFrame) {
                return true;
            }
            if (head > lastHead) {
                lastHead = head;
                lastProgressNs = System.nanoTime();
            } else if (System.nanoTime() - lastProgressNs >= STALL_TIMEOUT_NS) {
                return true;
            }
            StreamingPcmAudioRoute.sleepQuietly(6L);
        }
        return false;
    }

    private AudioTrack ensureTrackLocked() {
        int desiredUsage = StreamingPcmAudioRoute.resolveAudioUsage(audioManager, inCallChecker);
        if (track != null && trackUsage != desiredUsage) {
            StreamingPcmAudioRoute.releaseQuietly(track);
            track = null;
        }
        if (track == null) {
            track = StreamingPcmAudioRoute.buildStreamTrack(canonicalRate, desiredUsage);
            trackUsage = desiredUsage;
            cumulativeWrittenFrames = 0L;
            coldStart = true;
        }
        return track;
    }

    private void enforceRouteBlockImmediate(boolean fromPlayAttempt) {
        boolean wasPlaying = playing.getAndSet(false);
        if (!wasPlaying && !fromPlayAttempt) {
            return;
        }
        synchronized (trackOpLock) {
            fadeEpoch++;
            playbackEpoch.incrementAndGet();
            StreamingPcmAudioRoute.pauseFlushRestore(track, true, targetVolume);
            cumulativeWrittenFrames = 0L;
            coldStart = true;
        }
        notifyMouthLevel(0.0f);
        if (onRouteBlocked != null) {
            try {
                onRouteBlocked.run();
            } catch (RuntimeException ignored) {
            }
        }
    }

    private boolean isPrivacyBlocked() {
        return bluetoothOnly.get() && !headsetChecker.getAsBoolean();
    }

    private void notifyMouthLevel(float level) {
        StreamingPcmAudioRoute.notifyLevelQuietly(onMouthLevel, level);
    }
}
