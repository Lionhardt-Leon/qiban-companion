/* CSP-safe UI host bootstrap: wire document event bridge & lifecycle hooks, then mount UI. */

import { onStoreUpdated, STORE_UPDATED_EVENT } from './storage.js';
import { hydrateChatStore } from './chat_store_hydrate.js';
import { flushChatStoreSync } from './chat_store_sync.js';
import { getThemeSettings, onSettingsUpdated, saveCompanionGlobalPrompt, saveThemeSettings, SETTINGS_UPDATED_EVENT } from './settings.js';
import { pairedAccentForMode } from './theme_tokens.js';
import { handleBecameVisible, handleCallTurnDetail, handleSuspend } from './native_sync.js';
import { reconcileUnifiedChatMemory } from './kb_memory_service.js';
import { handleAudioRouteEvent, handleGroupCallSpeechLevel } from './group_call_service.js';
import { handleGalSpeechLevel, handleGalSpeechState, handleGalTtsState } from './ui_gal.js';
import {
  getGalLifecycleSnapshot,
  getGalStagePerformance,
  setChatHostVisible,
  setGalDocumentHidden,
  setGalExplicitPaused,
  setGalPageHidden
} from './gal_lifecycle.js';
import { syncHeaderTtsMute } from './ui_header.js';
import { applyTheme } from './ui_settings.js';
import { mountStateCard } from './ui_state_card.js';
import { interruptStreamingTts, refreshStreamingNativeVoices } from './tts_stream_service.js';
import { hydrateAssistantCoreMemory } from './assistant_memory_client.js';
import { refreshStateAfterBackupRestore } from './backup_restore_refresh.js';

// 1. Forward pure-JS store/settings subscriptions to legacy document CustomEvents for Phase 2/3 chat-adapter compatibility.
onStoreUpdated(detail => {
  if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent(STORE_UPDATED_EVENT, { detail }));
});
onSettingsUpdated(detail => {
  if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent(SETTINGS_UPDATED_EVENT, { detail }));
});

// 2. Bind browser/native lifecycle events centrally in UI host layer and delegate to pure handlers & Gal stage.
function applyChatVisible(visible) {
  const next = Boolean(visible);
  setChatHostVisible(next);
  if (!next) {
    void interruptStreamingTts('backgrounded');
    void window.QibanNative?.stopAllSpeech?.().catch?.(() => {});
  }
  return getGalLifecycleSnapshot();
}

function onHostSuspend() {
  setChatHostVisible(false);
  void interruptStreamingTts('backgrounded');
  void flushChatStoreSync().catch(() => {});
  handleSuspend();
}

function onHostResume() {
  setChatHostVisible(!document.hidden);
}

setGalDocumentHidden(Boolean(document.hidden));
window.QibanGalStage = {
  setChatVisible: visible => applyChatVisible(visible),
  suspend: () => applyChatVisible(false),
  resume: () => applyChatVisible(true),
  setPaused: paused => {
    setGalExplicitPaused(Boolean(paused));
    return getGalLifecycleSnapshot();
  },
  state: () => getGalLifecycleSnapshot(),
  performance: () => getGalStagePerformance()
};

function attachGalBridgeEntries() {
  const api = window.QibanNative;
  if (!api) return;
  api.galPerformance = () => getGalStagePerformance();
  if (typeof api.setChatVisible !== 'function') {
    api.setChatVisible = visible => applyChatVisible(visible);
  }
  if (typeof api.suspendSurface !== 'function') {
    api.suspendSurface = () => {
      onHostSuspend();
      return getGalLifecycleSnapshot();
    };
  }
  if (typeof api.resumeSurface !== 'function') {
    api.resumeSurface = () => applyChatVisible(true);
  }
  if (typeof api.openAssistantSession !== 'function') {
    api.openAssistantSession = sessionId => {
      document.dispatchEvent(new CustomEvent('qiban-open-assistant-session', { detail: { sessionId: String(sessionId || '') } }));
    };
  }
  if (typeof api.onBackupRestored !== 'function') {
    api.onBackupRestored = detail => {
      document.dispatchEvent(new CustomEvent('qiban-backup-restored', { detail: detail || {} }));
      return refreshStateAfterBackupRestore({
        restoredStoragePatch: detail?.storage || null,
        onThemeRefresh: () => applyTheme(getThemeSettings(), { syncNative: false })
      });
    };
  }
}
attachGalBridgeEntries();

document.addEventListener('qiban-suspend', onHostSuspend);
window.addEventListener('qiban-suspend', onHostSuspend);
document.addEventListener('qiban-resume', onHostResume);
window.addEventListener('qiban-resume', onHostResume);
document.addEventListener('qiban-chat-visibility', ev => {
  applyChatVisible(Boolean(ev.detail?.visible));
});
document.addEventListener('qiban-call-turn', ev => handleCallTurnDetail(ev.detail || {}));
document.addEventListener('qiban-speech-level', ev => {
  handleGalSpeechLevel(ev.detail?.value);
  handleGroupCallSpeechLevel(ev.detail?.value);
});
document.addEventListener('qiban-speech-state', ev => handleGalSpeechState(ev.detail || {}));
document.addEventListener('qiban-tts-state', ev => {
  const on = Boolean(ev.detail?.enabled);
  if (!on) void interruptStreamingTts('explicit_stop');
  void refreshStreamingNativeVoices();
  handleGalTtsState(on);
  syncHeaderTtsMute(on);
});
document.addEventListener('qiban-audio-route', ev => handleAudioRouteEvent(ev.detail || {}));
document.addEventListener('qiban-theme-sync', ev => {
  const detail = ev.detail || {};
  const cur = getThemeSettings();
  const nextMode = detail.mode || cur.mode;
  const nextAccent = detail.accentId || pairedAccentForMode(cur.accentId, nextMode);
  const patch = { mode: nextMode, accentId: nextAccent };
  if (detail.customAccent) patch.customAccent = detail.customAccent;
  const saved = saveThemeSettings(patch);
  void applyTheme(saved, { syncNative: false });
});
document.addEventListener('qiban-global-prompt-sync', ev => {
  const detail = ev.detail || {};
  if (typeof detail.systemPrompt === 'string') saveCompanionGlobalPrompt(detail.systemPrompt);
});
document.addEventListener('qiban-reconcile-layout', () => {
  setChatHostVisible(!document.hidden);
  const vvh = Math.round(window.visualViewport?.height || window.innerHeight);
  if (vvh > 0) document.documentElement.style.setProperty('--vvh', `${vvh}px`);
  const list = document.getElementById('message-list');
  if (list && list.scrollHeight - list.scrollTop - list.clientHeight < 120) list.scrollTop = list.scrollHeight;
});
document.addEventListener('visibilitychange', () => {
  const hidden = Boolean(document.hidden);
  setGalDocumentHidden(hidden);
  if (hidden) {
    void window.QibanNative?.stopAllSpeech?.().catch?.(() => {});
    void flushChatStoreSync().catch(() => {});
    void window.QibanNative?.flushStorage?.()?.catch?.(() => {});
  }
  if (document.visibilityState === 'visible') handleBecameVisible();
});
window.addEventListener('pagehide', () => {
  setGalPageHidden(true);
  void flushChatStoreSync().catch(() => {});
  void window.QibanNative?.stopAllSpeech?.().catch?.(() => {});
});
window.addEventListener('pageshow', () => {
  setGalPageHidden(false);
  setGalDocumentHidden(Boolean(document.hidden));
});

try {
  if (window.QibanNative?.initialize) await window.QibanNative.initialize();
  attachGalBridgeEntries();
  if (!window.QibanNative?.available) {
    window.QibanProfile = window.QibanProfile || {};
    window.QibanProfile.capabilities = {
      assistantDocGen: true, assistantTasks: true, assistantLongTermMemory: true, assistantFolderKb: true,
      ...(window.QibanProfile.capabilities || {})
    };
  }
  await hydrateChatStore();
  await hydrateAssistantCoreMemory().catch(() => {});
  const { initApp, openAssistantSessionById } = await import('./ui.js');
  await initApp();
  document.addEventListener('qiban-open-assistant-session', ev => {
    const sid = String(ev.detail?.sessionId || '').trim();
    if (sid) openAssistantSessionById(sid);
  });
  void reconcileUnifiedChatMemory();
  mountStateCard();
  if (window.QibanNative?.available) await window.QibanNative.call('ready');
} catch (error) {
  const message = error?.message || String(error);
  const el = document.createElement('div');
  el.style.cssText = 'padding:24px;font-family:-apple-system,sans-serif;color:#dc2626;line-height:1.6';
  el.textContent = '通讯启动失败：' + message;
  document.body.replaceChildren(el);
  if (window.QibanNative?.available) window.QibanNative.call('pageError', { message }).catch(() => {});
}
