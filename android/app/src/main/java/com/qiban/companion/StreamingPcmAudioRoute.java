package com.qiban.companion;

import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import java.util.function.BooleanSupplier;

/**
 * Android {@link AudioManager} headset/Bluetooth privacy detector and {@link AudioTrack} factory
 * extracted from {@link StreamingPcmPlayer} to keep each module cleanly under 350 lines.
 */
final class StreamingPcmAudioRoute {
    private StreamingPcmAudioRoute() {}

    static boolean isBluetoothOrHeadphonesConnected(AudioManager am) {
        if (am == null) {
            return false;
        }
        try {
            for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                int type = d.getType();
                if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                        || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                        || type == AudioDeviceInfo.TYPE_BLE_HEADSET
                        || type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                        || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                        || type == AudioDeviceInfo.TYPE_USB_HEADSET
                        || type == AudioDeviceInfo.TYPE_HEARING_AID) {
                    return true;
                }
            }
        } catch (Throwable ignored) {
        }
        return false;
    }

    static int resolveAudioUsage(AudioManager audioManager, BooleanSupplier inCallChecker) {
        boolean inCall = inCallChecker != null && inCallChecker.getAsBoolean();
        if (!inCall && audioManager != null) {
            try {
                inCall = audioManager.getMode() == AudioManager.MODE_IN_COMMUNICATION;
            } catch (Throwable ignored) {
            }
        }
        return inCall ? AudioAttributes.USAGE_VOICE_COMMUNICATION : AudioAttributes.USAGE_MEDIA;
    }

    static AudioTrack buildStreamTrack(int sampleRate, int usage) {
        int minBuf = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_FLOAT
        );
        int bufBytes = Math.max(16384, Math.max(minBuf, 4096) * 2);
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(usage)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
        AudioFormat fmt = new AudioFormat.Builder()
                .setSampleRate(sampleRate)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                .build();
        return new AudioTrack.Builder()
                .setAudioAttributes(attrs)
                .setAudioFormat(fmt)
                .setBufferSizeInBytes(bufBytes)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build();
    }

    static AudioDeviceCallback registerRemovalGuard(
            AudioManager audioManager,
            BooleanSupplier shouldBlockNow,
            Runnable onBlocked
    ) {
        if (audioManager == null) {
            return null;
        }
        AudioDeviceCallback cb = new AudioDeviceCallback() {
            @Override
            public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
                if (shouldBlockNow.getAsBoolean()) {
                    onBlocked.run();
                }
            }
        };
        try {
            audioManager.registerAudioDeviceCallback(cb, null);
            return cb;
        } catch (Throwable ignored) {
            return null;
        }
    }

    static void unregisterRemovalGuard(AudioManager audioManager, AudioDeviceCallback callback) {
        if (audioManager == null || callback == null) {
            return;
        }
        try {
            audioManager.unregisterAudioDeviceCallback(callback);
        } catch (Throwable ignored) {
        }
    }

    static void pauseFlushRestore(AudioTrack track, boolean zeroVolume, float restoreVolume) {
        if (track == null) {
            return;
        }
        try {
            if (zeroVolume) {
                track.setVolume(0.0f);
            }
            track.pause();
            track.flush();
            track.setVolume(restoreVolume);
        } catch (IllegalStateException ignored) {
        }
    }

    static void releaseQuietly(AudioTrack track) {
        if (track == null) {
            return;
        }
        try {
            track.pause();
            track.flush();
        } catch (IllegalStateException ignored) {
        }
        try {
            track.release();
        } catch (Throwable ignored) {
        }
    }

    static int writeNonBlocking(AudioTrack track, float[] pcm, int offset, int count) {
        if (track == null) {
            return -1;
        }
        try {
            return track.write(pcm, offset, count, AudioTrack.WRITE_NON_BLOCKING);
        } catch (IllegalStateException ignored) {
            return -1;
        }
    }

    static void setVolumeQuietly(AudioTrack track, float volume) {
        if (track == null) {
            return;
        }
        try {
            track.setVolume(volume);
        } catch (IllegalStateException ignored) {
        }
    }

    static long playbackHeadQuietly(AudioTrack track) {
        if (track == null) {
            return -1L;
        }
        try {
            return Integer.toUnsignedLong(track.getPlaybackHeadPosition());
        } catch (IllegalStateException ignored) {
            return -1L;
        }
    }

    static void sleepQuietly(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }
}
