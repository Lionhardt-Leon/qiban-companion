/* Settings & theme persistence (compatible with native ChatModuleVault / SecretVault). */

import { ACCENT_PRESETS, THEME_PALETTES, normalizeThemeMode } from './theme_tokens.js';
import { getDefaultAssistantParams, normalizeAssistantParams } from './mode_params.js';

export { ACCENT_PRESETS, THEME_PALETTES, normalizeThemeMode, getDefaultAssistantParams, normalizeAssistantParams };
export const SETTINGS_KEY = 'fritia_settings';
export const ADVANCED_SETTINGS_KEY = 'fritia_advanced_settings';
export const THEME_KEY = 'fritia_qiban_theme_v1';
export const PRO_OVERRIDE_KEY = 'fritia_qiban_pro_override_v1';
export const GLOBAL_PROMPT_KEY = 'fritia_qiban_global_prompt_v1';
export const SETTINGS_UPDATED_EVENT = 'fritia-settings-updated';

let proOnceArmed = false;

const settingsListeners = new Set();
export function onSettingsUpdated(fn) {
  if (typeof fn === 'function') settingsListeners.add(fn);
  return () => settingsListeners.delete(fn);
}

export const DEFAULT_AUTO_SUMMARY_ENABLED = true;
export const DEFAULT_AUTO_SUMMARY_MSG_THRESHOLD = 60;
export const DEFAULT_AUTO_SUMMARY_TOKEN_THRESHOLD = 20_000;
export const DEFAULT_AUTO_SUMMARY_KEEP_RECENT = 20;
export const AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS = 12;
export const DEFAULT_AUTO_SUMMARY_LAZY_ENABLED = true;
export const DEFAULT_AUTO_SUMMARY_SOFT_TOKEN_THRESHOLD = 35_000;
export const DEFAULT_AUTO_SUMMARY_HARD_TOKEN_THRESHOLD = 70_000;
export const DEFAULT_AUTO_SUMMARY_LAZY_IDLE_MINUTES = 25;
export const DEFAULT_TAIL_SAVER_ENABLED = false;
export const STICKER_VISION_PROMPT_MAX_CHARS = 1000;

const clampNum = (v, min, max, fb) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : fb);
const readObj = (s, k) => { try { return JSON.parse(s?.getItem?.(k) || '{}') || {}; } catch { return {}; } };
export const readRawSettings = (storage = globalThis.localStorage) => readObj(storage, SETTINGS_KEY);

export function flushNativeSettings() {
  try {
    const p = globalThis.window?.QibanNative?.flush?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
    return p;
  } catch { return null; }
}

export function inferProtocol(provider = {}) {
  if (['qiban-app', 'openai-chat', 'openai-responses'].includes(provider.protocol)) return provider.protocol;
  const base = String(provider.baseUrl || '').trim().toLowerCase();
  if (provider.id === 'qiban-app' || base.includes('://qiban.app')) return 'qiban-app';
  return /\/responses\/?$/.test(base) ? 'openai-responses' : 'openai-chat';
}

function normProvider(raw = {}, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || `provider_${idx + 1}`).trim().slice(0, 80);
  const baseUrl = String(raw.baseUrl || '').trim();
  return { ...raw, id, name: String(raw.name || (id === 'qiban-app' ? '栖伴 App 托管接口' : id)).trim().slice(0, 80), protocol: inferProtocol(raw), baseUrl, apiKey: baseUrl ? String(raw.apiKey || '').trim() : '', model: String(raw.model || '').trim() };
}

function normalizeSettingsObj(raw = {}) {
  const chatProviders = Array.isArray(raw.chatProviders) ? raw.chatProviders.map(normProvider).filter(Boolean) : [];
  if (!chatProviders.length && (raw.baseUrl || raw.model)) chatProviders.push(normProvider({ id: 'default', name: '默认接口', baseUrl: raw.baseUrl, apiKey: raw.apiKey, model: raw.model }, 0));
  const defaultChatProviderId = chatProviders.some(p => p.id === raw.defaultChatProviderId) ? raw.defaultChatProviderId : (chatProviders[0]?.id || 'qiban-app');
  const active = chatProviders.find(p => p.id === defaultChatProviderId) || chatProviders[0] || { baseUrl: '', apiKey: '', model: '' };
  return {
    ...raw, chatProviders, defaultChatProviderId,
    baseUrl: active.baseUrl || String(raw.baseUrl || ''),
    apiKey: active.baseUrl ? (active.apiKey || '') : '',
    model: active.model || String(raw.model || ''),
    ttsProviders: Array.isArray(raw.ttsProviders) ? raw.ttsProviders : [],
    defaultTtsProviderId: String(raw.defaultTtsProviderId || ''),
    defaultImageCaptionProviderId: String(raw.defaultImageCaptionProviderId || ''),
    temperature: clampNum(raw.temperature, 0, 2, 0.8),
    frequencyPenalty: clampNum(raw.frequencyPenalty, 0, 1, 0),
    presencePenalty: clampNum(raw.presencePenalty, 0, 1, 0),
    reasoningEffort: ['disabled', 'low', 'medium', 'high', 'max'].includes(raw.reasoningEffort) ? raw.reasoningEffort : 'disabled',
    stream: raw.stream !== false,
    assistantSystemPrompt: typeof raw.assistantSystemPrompt === 'string' ? raw.assistantSystemPrompt : '',
    assistantParams: normalizeAssistantParams(raw.assistantParams)
  };
}

export const getSettings = (storage = globalThis.localStorage) => normalizeSettingsObj(readObj(storage, SETTINGS_KEY));

export function saveSettings(next = {}, storage = globalThis.localStorage) {
  const prev = getSettings(storage);
  const nextAp = next && typeof next.assistantParams === 'object' && next.assistantParams !== null
    ? { ...prev.assistantParams, ...next.assistantParams }
    : prev.assistantParams;
  const clean = normalizeSettingsObj({ ...prev, ...next, assistantParams: nextAp });
  storage?.setItem?.(SETTINGS_KEY, JSON.stringify(clean));
  for (const fn of settingsListeners) { try { fn(clean); } catch {} }
  return clean;
}

export function resetAssistantParams(storage = globalThis.localStorage) {
  const prev = getSettings(storage);
  const clean = normalizeSettingsObj({ ...prev, assistantParams: getDefaultAssistantParams() });
  storage?.setItem?.(SETTINGS_KEY, JSON.stringify(clean));
  for (const fn of settingsListeners) { try { fn(clean); } catch {} }
  return clean;
}

export const getDefaultChatProvider = (s = getSettings()) =>
  (s?.chatProviders || []).find(p => p.id === s.defaultChatProviderId) || (s?.chatProviders || []).find(p => p.id !== 'qiban-app-vision') || s?.chatProviders?.[0] || null;
export const getDefaultTtsProvider = (s = getSettings()) =>
  (s?.ttsProviders || []).find(p => p.id === s.defaultTtsProviderId) || s?.ttsProviders?.[0] || null;

export const getAdvancedSettings = (storage = globalThis.localStorage) => {
  const raw = readObj(storage, ADVANCED_SETTINGS_KEY);
  const autoSummaryMsgThreshold = Math.round(clampNum(raw.autoSummaryMsgThreshold, 24, 200, DEFAULT_AUTO_SUMMARY_MSG_THRESHOLD));
  const maxKeepRecent = Math.max(6, Math.min(60, autoSummaryMsgThreshold - AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS));
  const softTokenThreshold = Math.round(clampNum(raw.softTokenThreshold, 4_000, 110_000, DEFAULT_AUTO_SUMMARY_SOFT_TOKEN_THRESHOLD));
  const hardTokenThreshold = Math.round(clampNum(raw.hardTokenThreshold, softTokenThreshold, 120_000, Math.max(softTokenThreshold, DEFAULT_AUTO_SUMMARY_HARD_TOKEN_THRESHOLD)));
  return {
    ...raw,
    historyLimit: Math.round(clampNum(raw.historyLimit, 4, 240, 80)),
    roundtableMaxParticipants: Math.round(clampNum(raw.roundtableMaxParticipants, 2, 20, 6)),
    roundtableFollowUpRate: Math.round(clampNum(raw.roundtableFollowUpRate, 0, 1, 0.55) * 100) / 100,
    roundtableCallLimit: Math.round(clampNum(raw.roundtableCallLimit, 1, 500, 240)),
    roundtableTokenHardLimit: Math.round(clampNum(raw.roundtableTokenHardLimit, 1000, 20_000_000, 12_000_000)),
    autoSummaryEnabled: raw.autoSummaryEnabled !== false,
    autoSummaryMsgThreshold,
    autoSummaryTokenThreshold: Math.round(clampNum(raw.autoSummaryTokenThreshold, 4_000, 120_000, DEFAULT_AUTO_SUMMARY_TOKEN_THRESHOLD)),
    autoSummaryKeepRecent: Math.round(clampNum(raw.autoSummaryKeepRecent, 6, maxKeepRecent, Math.min(DEFAULT_AUTO_SUMMARY_KEEP_RECENT, maxKeepRecent))),
    autoSummaryLazyEnabled: raw.autoSummaryLazyEnabled !== false,
    softTokenThreshold,
    hardTokenThreshold,
    lazyIdleMinutes: Math.round(clampNum(raw.lazyIdleMinutes, 5, 240, DEFAULT_AUTO_SUMMARY_LAZY_IDLE_MINUTES)),
    backgroundLightModelEnabled: raw.backgroundLightModelEnabled !== false,
    backgroundLightModel: String(raw.backgroundLightModel || '').trim().slice(0, 120),
    tailSaverEnabled: raw.tailSaverEnabled === true,
    stickerVisionPrompt: String(raw.stickerVisionPrompt || '').trim().slice(0, STICKER_VISION_PROMPT_MAX_CHARS),
    stickerVisionProviderId: String(raw.stickerVisionProviderId || '').trim().slice(0, 80)
  };
};
export function saveAdvancedSettings(next = {}, storage = globalThis.localStorage) {
  const prev = getAdvancedSettings(storage);
  const autoSummaryMsgThreshold = Math.round(clampNum(next.autoSummaryMsgThreshold ?? prev.autoSummaryMsgThreshold, 24, 200, DEFAULT_AUTO_SUMMARY_MSG_THRESHOLD));
  const maxKeepRecent = Math.max(6, Math.min(60, autoSummaryMsgThreshold - AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS));
  const softTokenThreshold = Math.round(clampNum(next.softTokenThreshold ?? prev.softTokenThreshold, 4_000, 110_000, DEFAULT_AUTO_SUMMARY_SOFT_TOKEN_THRESHOLD));
  const hardTokenThreshold = Math.round(clampNum(next.hardTokenThreshold ?? prev.hardTokenThreshold, softTokenThreshold, 120_000, Math.max(softTokenThreshold, DEFAULT_AUTO_SUMMARY_HARD_TOKEN_THRESHOLD)));
  const clean = {
    ...prev,
    ...next,
    historyLimit: Math.round(clampNum(next.historyLimit ?? prev.historyLimit, 4, 240, 80)),
    roundtableMaxParticipants: Math.round(clampNum(next.roundtableMaxParticipants ?? prev.roundtableMaxParticipants, 2, 20, 6)),
    roundtableFollowUpRate: Math.round(clampNum(next.roundtableFollowUpRate ?? prev.roundtableFollowUpRate, 0, 1, 0.55) * 100) / 100,
    roundtableCallLimit: Math.round(clampNum(next.roundtableCallLimit ?? prev.roundtableCallLimit, 1, 500, 240)),
    roundtableTokenHardLimit: Math.round(clampNum(next.roundtableTokenHardLimit ?? prev.roundtableTokenHardLimit, 1000, 20_000_000, 12_000_000)),
    autoSummaryEnabled: (next.autoSummaryEnabled ?? prev.autoSummaryEnabled) !== false,
    autoSummaryMsgThreshold,
    autoSummaryTokenThreshold: Math.round(clampNum(next.autoSummaryTokenThreshold ?? prev.autoSummaryTokenThreshold, 4_000, 120_000, DEFAULT_AUTO_SUMMARY_TOKEN_THRESHOLD)),
    autoSummaryKeepRecent: Math.round(clampNum(next.autoSummaryKeepRecent ?? prev.autoSummaryKeepRecent, 6, maxKeepRecent, Math.min(DEFAULT_AUTO_SUMMARY_KEEP_RECENT, maxKeepRecent))),
    autoSummaryLazyEnabled: (next.autoSummaryLazyEnabled ?? prev.autoSummaryLazyEnabled) !== false,
    softTokenThreshold,
    hardTokenThreshold,
    lazyIdleMinutes: Math.round(clampNum(next.lazyIdleMinutes ?? prev.lazyIdleMinutes, 5, 240, DEFAULT_AUTO_SUMMARY_LAZY_IDLE_MINUTES)),
    backgroundLightModelEnabled: (next.backgroundLightModelEnabled ?? prev.backgroundLightModelEnabled) !== false,
    backgroundLightModel: String(next.backgroundLightModel ?? prev.backgroundLightModel ?? '').trim().slice(0, 120),
    tailSaverEnabled: (next.tailSaverEnabled ?? prev.tailSaverEnabled) === true,
    stickerVisionPrompt: String(next.stickerVisionPrompt ?? prev.stickerVisionPrompt ?? '').trim().slice(0, STICKER_VISION_PROMPT_MAX_CHARS),
    stickerVisionProviderId: String(next.stickerVisionProviderId ?? prev.stickerVisionProviderId ?? '').trim().slice(0, 80)
  };
  storage?.setItem?.(ADVANCED_SETTINGS_KEY, JSON.stringify(clean));
  return clean;
}

export function resolveBackgroundLightProvider(baseSettings = getSettings(), {
  provider = null, lightModel = '', useLightModel = true, advancedSettings = null, storage = globalThis.localStorage
} = {}) {
  const active = provider || getDefaultChatProvider(baseSettings);
  const origModel = String(active?.model || baseSettings?.model || '').trim();
  const adv = advancedSettings || getAdvancedSettings(storage);
  const explicit = String(lightModel || '').trim();
  let targetModel = origModel;
  if (explicit) targetModel = explicit;
  else if (useLightModel && adv.backgroundLightModelEnabled !== false) {
    if (adv.backgroundLightModel) targetModel = adv.backgroundLightModel;
    else if (/deepseek-v4-pro/i.test(origModel)) targetModel = 'deepseek-v4-flash';
    else if (/^deepseek-pro$/i.test(origModel)) targetModel = 'deepseek-flash';
  }
  if (!active || !targetModel || targetModel === origModel) {
    return { settings: baseSettings, provider: active, switched: false, model: origModel };
  }
  const nextProvider = { ...active, model: targetModel };
  const nextProviders = (baseSettings?.chatProviders || []).map(p => (p.id === nextProvider.id ? nextProvider : p));
  return {
    settings: { ...baseSettings, chatProviders: nextProviders.length ? nextProviders : [nextProvider], model: targetModel },
    provider: nextProvider,
    switched: true,
    model: targetModel
  };
}

export function getCompanionGlobalPrompt(storage = globalThis.localStorage) {
  const p = globalThis.window?.QibanProfile;
  if (typeof p?.systemPrompt === 'string') return p.systemPrompt;
  try { return String(storage?.getItem?.(GLOBAL_PROMPT_KEY) || ''); } catch { return ''; }
}

export function saveCompanionGlobalPrompt(text = '', storage = globalThis.localStorage) {
  const clean = String(text ?? '');
  if (globalThis.window?.QibanProfile) globalThis.window.QibanProfile.systemPrompt = clean;
  try { storage?.setItem?.(GLOBAL_PROMPT_KEY, clean); } catch {}
  return clean;
}

export function getProOverrideConfig(storage = globalThis.localStorage) {
  const raw = readObj(storage, PRO_OVERRIDE_KEY);
  return {
    providerId: String(raw.providerId || '').trim().slice(0, 80),
    modelId: String(raw.modelId || '').trim().slice(0, 120)
  };
}

export function saveProOverrideConfig(next = {}, storage = globalThis.localStorage) {
  const clean = {
    providerId: String(next?.providerId ?? '').trim().slice(0, 80),
    modelId: String(next?.modelId ?? '').trim().slice(0, 120)
  };
  storage?.setItem?.(PRO_OVERRIDE_KEY, JSON.stringify(clean));
  return clean;
}

export function isProOverrideConfigured(cfg = getProOverrideConfig(), settings = getSettings()) {
  if (cfg?.modelId) return true;
  if (!cfg?.providerId) return false;
  const p = (settings?.chatProviders || []).find(x => x.id === cfg.providerId);
  return Boolean(p && p.baseUrl && p.model);
}

export function resolveEffectiveChatSettings(baseSettings = getSettings(), { proOnce = false, proConfig = null, storage = globalThis.localStorage } = {}) {
  const fallbackProvider = getDefaultChatProvider(baseSettings);
  if (!proOnce) return { settings: baseSettings, provider: fallbackProvider, proApplied: false, proLabel: '' };
  const cfg = proConfig || getProOverrideConfig(storage);
  if (!cfg.providerId && !cfg.modelId) return { settings: baseSettings, provider: fallbackProvider, proApplied: false, proLabel: '' };
  const providers = Array.isArray(baseSettings?.chatProviders) ? baseSettings.chatProviders : [];
  const baseProvider = (cfg.providerId ? providers.find(p => p.id === cfg.providerId) : null) || fallbackProvider;
  if (!baseProvider) return { settings: baseSettings, provider: fallbackProvider, proApplied: false, proLabel: '' };
  const targetModel = cfg.modelId || baseProvider.model || baseSettings?.model || '';
  if (!targetModel) return { settings: baseSettings, provider: fallbackProvider, proApplied: false, proLabel: '' };
  const overrideProvider = { ...baseProvider, model: targetModel };
  const nextProviders = providers.some(p => p.id === overrideProvider.id)
    ? providers.map(p => (p.id === overrideProvider.id ? overrideProvider : p))
    : [overrideProvider, ...providers];
  const overriddenSettings = {
    ...baseSettings,
    chatProviders: nextProviders,
    defaultChatProviderId: overrideProvider.id,
    baseUrl: overrideProvider.baseUrl || baseSettings.baseUrl,
    apiKey: overrideProvider.baseUrl ? (overrideProvider.apiKey || '') : '',
    model: overrideProvider.model
  };
  return { settings: overriddenSettings, provider: overrideProvider, proApplied: true, proLabel: overrideProvider.model };
}

export const isProOnceArmed = () => proOnceArmed;
export function setProOnceArmed(armed) {
  proOnceArmed = Boolean(armed);
  return proOnceArmed;
}
export function consumeProOnce(baseSettings = getSettings(), { proOnce = null, proConfig = null, storage = globalThis.localStorage } = {}) {
  const shouldApply = proOnce === null ? proOnceArmed : Boolean(proOnce);
  proOnceArmed = false;
  return resolveEffectiveChatSettings(baseSettings, { proOnce: shouldApply, proConfig, storage });
}

export function getThemeSettings(storage = globalThis.localStorage) {
  const raw = readObj(storage, THEME_KEY);
  const mode = normalizeThemeMode(raw.mode);
  const defaultAccentId = THEME_PALETTES[mode].defaultAccentId;
  const valid = [...ACCENT_PRESETS.map(p => p.id), 'custom'];
  return {
    mode,
    accentId: valid.includes(raw.accentId) ? raw.accentId : defaultAccentId,
    customAccent: /^#[0-9a-f]{6}$/i.test(raw.customAccent || '') ? raw.customAccent : '#DFC191',
    bgMediaRef: typeof raw.bgMediaRef === 'string' && raw.bgMediaRef.startsWith('idb-media:') ? raw.bgMediaRef : '',
    bgOpacity: clampNum(raw.bgOpacity, 0.2, 0.96, 0.8),
    bgBlur: Math.round(clampNum(raw.bgBlur, 0, 28, 12))
  };
}
export function saveThemeSettings(next = {}, storage = globalThis.localStorage) {
  const prev = getThemeSettings(storage);
  const clean = getThemeSettings({ getItem: () => JSON.stringify({ ...prev, ...next }) });
  storage?.setItem?.(THEME_KEY, JSON.stringify(clean));
  return clean;
}
