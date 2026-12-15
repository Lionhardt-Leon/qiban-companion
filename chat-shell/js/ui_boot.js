/* CSP-safe UI host bootstrap: wire document event bridge & lifecycle hooks, then mount UI. */

import { onStoreUpdated, STORE_UPDATED_EVENT } from './storage.js';
import { getThemeSettings, onSettingsUpdated, saveCompanionGlobalPrompt, saveThemeSettings, SETTINGS_UPDATED_EVENT } from './settings.js';
import { pairedAccentForMode } from './theme_tokens.js';
import { handleBecameVisible, handleCallTurnDetail, handleSuspend } from './native_sync.js';
import { reconcileUnifiedChatMemory } from './kb_memory_service.js';
import { handleAudioRouteEvent } from './group_call_service.js';
import { handleGalSpeechLevel, handleGalSpeechState, handleGalTtsState, pauseGalPlayer } from './ui_gal.js';
import { syncHeaderTtsMute } from './ui_header.js';
import { applyTheme } from './ui_settings.js';
import { mountStateCard } from './ui_state_card.js';

// 1. Forward pure-JS store/settings subscriptions to legacy document CustomEvents for Phase 2/3 chat-adapter compatibility.
onStoreUpdated(detail => {
  if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent(STORE_UPDATED_EVENT, { detail }));
});
onSettingsUpdated(detail => {
  if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent(SETTINGS_UPDATED_EVENT, { detail }));
});

// 2. Bind browser/native lifecycle events centrally in UI host layer and delegate to pure handlers & Gal stage.
document.addEventListener('qiban-suspend', handleSuspend);
window.addEventListener('qiban-suspend', handleSuspend);
document.addEventListener('qiban-call-turn', ev => handleCallTurnDetail(ev.detail || {}));
document.addEventListener('qiban-speech-level', ev => handleGalSpeechLevel(ev.detail?.value));
document.addEventListener('qiban-speech-state', ev => handleGalSpeechState(ev.detail || {}));
document.addEventListener('qiban-tts-state', ev => {
  const on = Boolean(ev.detail?.enabled);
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
  const vvh = Math.round(window.visualViewport?.height || window.innerHeight);
  if (vvh > 0) document.documentElement.style.setProperty('--vvh', `${vvh}px`);
  const list = document.getElementById('message-list');
  if (list && list.scrollHeight - list.scrollTop - list.clientHeight < 120) list.scrollTop = list.scrollHeight;
});
document.addEventListener('visibilitychange', () => {
  pauseGalPlayer(document.hidden);
  if (document.hidden) void window.QibanNative?.flushStorage?.()?.catch?.(() => {});
  if (document.visibilityState === 'visible') handleBecameVisible();
});

try {
  if (window.QibanNative?.initialize) await window.QibanNative.initialize();
  const { initApp } = await import('./ui.js');
  await initApp();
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
