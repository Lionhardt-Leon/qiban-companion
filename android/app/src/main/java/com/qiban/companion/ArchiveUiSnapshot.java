package com.qiban.companion;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Immutable pure-JVM UI snapshot extracted from {@link ArchiveStore} settings.
 * Published via volatile reference so Android UI thread reads (TTS state,
 * globalPromptSync, computeMode, endpoint availability) never acquire
 * synchronized(store) or deep-copy the full archive.
 */
final class ArchiveUiSnapshot {
    final boolean loaded;
    final boolean ttsEnabled;
    final String systemPrompt;
    final String userName;
    final String userDescription;
    final String globalPrompt;
    final String computeMode;
    final boolean hasEndpoint;

    ArchiveUiSnapshot(
            boolean loaded,
            boolean ttsEnabled,
            String systemPrompt,
            String userName,
            String userDescription,
            String computeMode,
            boolean hasEndpoint
    ) {
        this.loaded = loaded;
        this.ttsEnabled = ttsEnabled;
        this.systemPrompt = systemPrompt == null ? "" : systemPrompt;
        this.userName = userName == null ? "" : userName;
        this.userDescription = userDescription == null ? "" : userDescription;
        this.globalPrompt = this.systemPrompt
                + "\n【用户人设】\n"
                + this.userName
                + "\n"
                + this.userDescription;
        this.computeMode = (computeMode == null || computeMode.isEmpty()) ? "automatic" : computeMode;
        this.hasEndpoint = hasEndpoint;
    }

    ArchiveUiSnapshot withTtsEnabled(boolean nextEnabled) {
        return new ArchiveUiSnapshot(
                loaded,
                nextEnabled,
                systemPrompt,
                userName,
                userDescription,
                computeMode,
                hasEndpoint
        );
    }

    JSONObject globalPromptJson() {
        JSONObject out = new JSONObject();
        try {
            out.put("systemPrompt", systemPrompt);
            out.put("globalPrompt", globalPrompt);
        } catch (JSONException ignored) {
        }
        return out;
    }

    JSONObject globalPromptSyncJson() {
        JSONObject out = globalPromptJson();
        try {
            out.put("type", "globalPromptSync");
        } catch (JSONException ignored) {
        }
        return out;
    }

    static ArchiveUiSnapshot fromSettings(JSONObject settings, boolean effectiveTtsEnabled) {
        JSONObject speech = settings == null ? null : settings.optJSONObject("speech");
        JSONObject personas = settings == null ? null : settings.optJSONObject("personas");
        String systemPrompt = personas == null ? "" : personas.optString("systemPrompt", "");
        String userName = personas == null ? "" : personas.optString("userName", "");
        String userDescription = personas == null ? "" : personas.optString("userDescription", "");
        String computeMode = speech == null ? "automatic" : speech.optString("computeMode", "automatic");
        boolean hasEndpoint = settings != null && !settings.optString("endpoint", "").isEmpty();
        return new ArchiveUiSnapshot(
                true,
                effectiveTtsEnabled,
                systemPrompt,
                userName,
                userDescription,
                computeMode,
                hasEndpoint
        );
    }
}
