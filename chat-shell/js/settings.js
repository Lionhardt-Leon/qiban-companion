/* Settings & theme persistence (compatible with native ChatModuleVault / SecretVault). */

export const SETTINGS_KEY = 'fritia_settings';
export const ADVANCED_SETTINGS_KEY = 'fritia_advanced_settings';
export const THEME_KEY = 'fritia_qiban_theme_v1';
export const SETTINGS_UPDATED_EVENT = 'fritia-settings-updated';

const settingsListeners = new Set();
export function onSettingsUpdated(fn) {
  if (typeof fn === 'function') settingsListeners.add(fn);
  return () => settingsListeners.delete(fn);
}

export const ACCENT_PRESETS = [
  { id: 'slate', name: '雾蓝灰', color: '#5b6b8c' },
  { id: 'indigo', name: '栖夜靛', color: '#5b6cf0' },
  { id: 'sage', name: '苔雾绿', color: '#4d8b72' },
  { id: 'amber', name: '暖陶棕', color: '#b77942' },
  { id: 'rose', name: '浅绯玫瑰', color: '#b85d75' }
];

const clampNum = (v, min, max, fb) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : fb);
const readObj = (s, k) => { try { return JSON.parse(s?.getItem?.(k) || '{}') || {}; } catch { return {}; } };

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
    reasoningEffort: ['disabled', 'low', 'medium', 'high'].includes(raw.reasoningEffort) ? raw.reasoningEffort : 'disabled',
    stream: raw.stream !== false
  };
}

export const getSettings = (storage = globalThis.localStorage) => normalizeSettingsObj(readObj(storage, SETTINGS_KEY));

export function saveSettings(next = {}, storage = globalThis.localStorage) {
  const clean = normalizeSettingsObj({ ...getSettings(storage), ...next });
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
  return { ...raw, historyLimit: Math.round(clampNum(raw.historyLimit, 4, 240, 80)) };
};
export function saveAdvancedSettings(next = {}, storage = globalThis.localStorage) {
  const prev = getAdvancedSettings(storage);
  const clean = { ...prev, ...next, historyLimit: Math.round(clampNum(next.historyLimit ?? prev.historyLimit, 4, 240, 80)) };
  storage?.setItem?.(ADVANCED_SETTINGS_KEY, JSON.stringify(clean));
  return clean;
}

export function getThemeSettings(storage = globalThis.localStorage) {
  const raw = readObj(storage, THEME_KEY), valid = [...ACCENT_PRESETS.map(p => p.id), 'custom'];
  return {
    mode: raw.mode === 'dark' ? 'dark' : 'light',
    accentId: valid.includes(raw.accentId) ? raw.accentId : 'indigo',
    customAccent: /^#[0-9a-f]{6}$/i.test(raw.customAccent || '') ? raw.customAccent : '#5b6cf0',
    bgMediaRef: typeof raw.bgMediaRef === 'string' && raw.bgMediaRef.startsWith('idb-media:') ? raw.bgMediaRef : '',
    bgOpacity: clampNum(raw.bgOpacity, 0.2, 0.96, 0.78),
    bgBlur: Math.round(clampNum(raw.bgBlur, 0, 28, 12))
  };
}
export function saveThemeSettings(next = {}, storage = globalThis.localStorage) {
  const clean = getThemeSettings({ getItem: () => JSON.stringify({ ...getThemeSettings(storage), ...next }) });
  storage?.setItem?.(THEME_KEY, JSON.stringify(clean));
  return clean;
}
