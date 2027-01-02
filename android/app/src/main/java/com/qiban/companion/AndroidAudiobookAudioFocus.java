package com.qiban.companion;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import java.util.function.BooleanSupplier;

/**
 * Android {@link AudioManager} focus-request and {@link AudioManager#ACTION_AUDIO_BECOMING_NOISY}
 * lifecycle helper for {@link AndroidAudiobookSessionBridge}.
 */
final class AndroidAudiobookAudioFocus {
    interface Listener {
        void onAudioAction(AudiobookAudioFocusPolicy.Action action, boolean resumable);
    }

    private final Context context;
    private final Handler mainHandler;
    private final BooleanSupplier isPlayingSupplier;
    private final Listener listener;
    private final AudiobookAudioFocusPolicy policy = new AudiobookAudioFocusPolicy();
    private final AudioManager audioManager;
    private final BroadcastReceiver noisyReceiver;

    private AudioFocusRequest focusRequest = null;
    private boolean focusHeld = false;
    private boolean receiverRegistered = false;

    AndroidAudiobookAudioFocus(
            Context context,
            Handler mainHandler,
            BooleanSupplier isPlayingSupplier,
            Listener listener
    ) {
        Context appCtx = (context != null && context.getApplicationContext() != null)
                ? context.getApplicationContext()
                : context;
        this.context = appCtx;
        this.mainHandler = mainHandler;
        this.isPlayingSupplier = isPlayingSupplier;
        this.listener = listener;
        this.audioManager = appCtx != null
                ? (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE)
                : null;
        this.noisyReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                if (intent == null || !AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                    return;
                }
                AudiobookAudioFocusPolicy.Action action =
                        policy.onBecomingNoisy(isPlayingSupplier.getAsBoolean());
                if (action != AudiobookAudioFocusPolicy.Action.NONE) {
                    listener.onAudioAction(action, false);
                }
            }
        };
    }

    void onExternalPlaybackUpdate(boolean playing) {
        policy.onExternalPlaybackUpdate(playing);
    }

    void requestFocusOnMain() {
        if (audioManager == null || focusHeld) {
            return;
        }
        try {
            if (focusRequest == null) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build();
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(attrs)
                        .setAcceptsDelayedFocusGain(false)
                        .setWillPauseWhenDucked(false)
                        .setOnAudioFocusChangeListener(this::handleFocusChangeOnMain, mainHandler)
                        .build();
            }
            int result = audioManager.requestAudioFocus(focusRequest);
            focusHeld = (result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
        } catch (Throwable ignored) {
            focusHeld = false;
        }
    }

    void abandonFocusOnMain() {
        policy.reset();
        AudioFocusRequest req = focusRequest;
        focusHeld = false;
        if (audioManager == null || req == null) {
            return;
        }
        try {
            audioManager.abandonAudioFocusRequest(req);
        } catch (Throwable ignored) {
        }
    }

    void registerNoisyReceiverOnMain() {
        if (receiverRegistered || context == null) {
            return;
        }
        try {
            IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
            if (Build.VERSION.SDK_INT >= 33) {
                context.registerReceiver(noisyReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                context.registerReceiver(noisyReceiver, filter);
            }
            receiverRegistered = true;
        } catch (Throwable ignored) {
            receiverRegistered = false;
        }
    }

    void unregisterNoisyReceiverOnMain() {
        if (!receiverRegistered) {
            return;
        }
        receiverRegistered = false;
        try {
            context.unregisterReceiver(noisyReceiver);
        } catch (Throwable ignored) {
        }
    }

    boolean isPausedByTransientFocusLoss() {
        return policy.isPausedByTransientFocusLoss();
    }

    boolean shouldSchedulePauseTimeout(boolean playing) {
        return policy.shouldSchedulePauseTimeout(playing);
    }

    void resetPolicy() {
        policy.reset();
    }

    void releaseOnMain() {
        policy.reset();
        unregisterNoisyReceiverOnMain();
        abandonFocusOnMain();
    }

    void handleFocusChangeOnMain(int focusChange) {
        AudiobookAudioFocusPolicy.FocusEvent event = mapFocusEvent(focusChange);
        if (event == null) {
            return;
        }
        boolean permanentLoss = (event == AudiobookAudioFocusPolicy.FocusEvent.LOSS);
        boolean resumable = AudiobookAudioFocusPolicy.isResumableLoss(event);
        AudiobookAudioFocusPolicy.Action action =
                policy.onFocusChange(event, isPlayingSupplier.getAsBoolean());
        if (permanentLoss) {
            abandonFocusOnMain();
        } else if (resumable) {
            focusHeld = false;
        } else if (event == AudiobookAudioFocusPolicy.FocusEvent.GAIN) {
            focusHeld = true;
        }
        if (action != AudiobookAudioFocusPolicy.Action.NONE) {
            listener.onAudioAction(action, resumable);
        }
    }

    private static AudiobookAudioFocusPolicy.FocusEvent mapFocusEvent(int focusChange) {
        return switch (focusChange) {
            case AudioManager.AUDIOFOCUS_GAIN -> AudiobookAudioFocusPolicy.FocusEvent.GAIN;
            case AudioManager.AUDIOFOCUS_LOSS -> AudiobookAudioFocusPolicy.FocusEvent.LOSS;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT ->
                    AudiobookAudioFocusPolicy.FocusEvent.LOSS_TRANSIENT;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK ->
                    AudiobookAudioFocusPolicy.FocusEvent.LOSS_TRANSIENT_CAN_DUCK;
            default -> null;
        };
    }
}
