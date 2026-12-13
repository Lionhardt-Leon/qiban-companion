/* Pure data layer for Companion Soul (Phase 5.5): prefs, vault skeleton, scope & conversation fields. */

export const SOUL_PREFS_KEY = 'fritia_qiban_soul_prefs_v1';
export const SOUL_VAULT_KEY = 'fritia_qiban_memory_vault_v1';
export const SOUL_SYNC_KEYS = Object.freeze([SOUL_PREFS_KEY, SOUL_VAULT_KEY]);

export const DEFAULT_SOUL_PREFS = Object.freeze({
  v: 1,
  stateCard: true,
  stateCardMode: 'compact',
  customStateFields: [],
  cardCollapsed: false,
  timeAware: true,
  recallTool: false,
  autoRollout: true,
  autoFusion: true,
  weeklyDiary: true
});

const MAX_STATE_KEYS = 16;
const MAX_STATE_KEY_LEN = 12;
const MAX_STATE_VAL_LEN = 160;
const MAX_CUSTOM_FIELDS = 8;
const MAX_THREAD_NOTES = 12;
const MAX_THREAD_NOTE_LEN = 160;
const SECRET_KEY_RE = /(?:api[_-]?key|token|secret|password|authorization|cookie|credential)/i;
const prefsListeners = new Set();

export function onSoulPrefsUpdated(fn) {
  if (typeof fn === 'function') prefsListeners.add(fn);
  return () => prefsListeners.delete(fn);
}

const clampStr = (v, lim) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.length > lim ? s.slice(0, lim) : s;
};

const safeParse = (storage, key) => {
  try { const raw = storage?.getItem?.(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
};

const utf8Bytes = str => {
  if (!str) return 0;
  try { if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str).length; } catch {}
  return str.length * 2;
};

export const personaIdOf = character => String(character?.qibanId || character?.id || '').trim();
export const isSoulConversation = conv => Boolean(conv && conv.type === 'private' && conv.mode !== 'assistant');
export const isParallelThread = conv => isSoulConversation(conv) && conv?.qibanMemoryMode === 'parallel';

export function sanitizeFieldName(raw) {
  const cleaned = String(raw || '')
    .replace(/^[\s\-*•·|｜【\[「]+/, '')
    .replace(/[\s】\]」:：=]+$/, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > MAX_STATE_KEY_LEN || /[<>]|:\/\/|[。？！，]/.test(cleaned)) return '';
  return cleaned;
}

export function sanitizeStateMap(raw, maxKeys = MAX_STATE_KEYS) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  const lim = Math.max(1, Math.min(MAX_STATE_KEYS, Number(maxKeys) || MAX_STATE_KEYS));
  for (const [k, v] of Object.entries(raw)) {
    if (Object.keys(out).length >= lim) break;
    const ck = sanitizeFieldName(k);
    if (!ck) continue;
    const cv = clampStr(String(v ?? '').replace(/[\r\n]+/g, ' '), MAX_STATE_VAL_LEN);
    if (cv) out[ck] = cv;
  }
  return out;
}

export function normalizeSoulPrefs(raw = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const custom = [], seen = new Set();
  for (const item of Array.isArray(src.customStateFields) ? src.customStateFields : []) {
    const name = sanitizeFieldName(item);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    custom.push(name);
    if (custom.length >= MAX_CUSTOM_FIELDS) break;
  }
  return {
    v: 1,
    stateCard: src.stateCard !== false,
    stateCardMode: src.stateCardMode === 'detailed' ? 'detailed' : 'compact',
    customStateFields: custom,
    cardCollapsed: src.cardCollapsed === true,
    timeAware: src.timeAware !== false,
    recallTool: src.recallTool === true,
    autoRollout: src.autoRollout !== false,
    autoFusion: src.autoFusion !== false,
    weeklyDiary: src.weeklyDiary !== false
  };
}

export const loadSoulPrefs = (storage = globalThis.localStorage) =>
  normalizeSoulPrefs(safeParse(storage, SOUL_PREFS_KEY) || {});

export function saveSoulPrefs(prefs = {}, storage = globalThis.localStorage) {
  const next = normalizeSoulPrefs({ ...loadSoulPrefs(storage), ...(prefs && typeof prefs === 'object' ? prefs : {}) });
  try { storage?.setItem?.(SOUL_PREFS_KEY, JSON.stringify(next)); } catch {}
  for (const fn of prefsListeners) { try { fn(next); } catch {} }
  return next;
}

export function normalizeConversationSoulFields(conv) {
  if (!conv || typeof conv !== 'object') return conv;
  const next = { ...conv };
  if (conv.qibanMemoryMode === 'parallel') next.qibanMemoryMode = 'parallel';
  else delete next.qibanMemoryMode;

  if (conv.qibanStateCard && typeof conv.qibanStateCard === 'object' && !Array.isArray(conv.qibanStateCard)) {
    const base = sanitizeStateMap(conv.qibanStateCard.base, MAX_STATE_KEYS);
    const baseMsgId = clampStr(conv.qibanStateCard.baseMsgId || '', 100);
    const updatedAt = Math.max(0, Number(conv.qibanStateCard.updatedAt) || 0);
    if (Object.keys(base).length || baseMsgId || updatedAt) next.qibanStateCard = { base, baseMsgId, updatedAt };
    else delete next.qibanStateCard;
  } else delete next.qibanStateCard;

  if (typeof conv.qibanStateCardEnabled === 'boolean') next.qibanStateCardEnabled = conv.qibanStateCardEnabled;
  else delete next.qibanStateCardEnabled;

  const epoch = Number(conv.qibanMemEpoch);
  if (Number.isFinite(epoch) && epoch > 0) next.qibanMemEpoch = Math.min(1_000_000, Math.floor(epoch));
  else delete next.qibanMemEpoch;

  const rolloutUpTo = clampStr(conv.qibanRolloutUpToId || '', 100);
  if (rolloutUpTo) next.qibanRolloutUpToId = rolloutUpTo;
  else delete next.qibanRolloutUpToId;

  if (Array.isArray(conv.qibanThreadNotes)) {
    const notes = conv.qibanThreadNotes.map(n => clampStr(typeof n === 'string' ? n : '', MAX_THREAD_NOTE_LEN)).filter(Boolean).slice(0, MAX_THREAD_NOTES);
    if (notes.length) next.qibanThreadNotes = notes;
    else delete next.qibanThreadNotes;
  } else delete next.qibanThreadNotes;

  return next;
}

function stripSecrets(obj, depth = 0) {
  if (depth > 6 || !obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(item => stripSecrets(item, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (!SECRET_KEY_RE.test(k)) out[k] = stripSecrets(v, depth + 1);
  return out;
}

export function normalizeSoulVault(raw = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  return {
    v: 1,
    updatedAt: Math.max(0, Number(src.updatedAt) || 0),
    personas: isObj(src.personas) ? stripSecrets(src.personas) : {},
    diaries: isObj(src.diaries) ? stripSecrets(src.diaries) : {}
  };
}

export const loadSoulVault = (storage = globalThis.localStorage) =>
  normalizeSoulVault(safeParse(storage, SOUL_VAULT_KEY) || {});

export function saveSoulVault(vault = {}, storage = globalThis.localStorage) {
  const next = normalizeSoulVault({ ...(vault && typeof vault === 'object' ? vault : {}), updatedAt: Number(vault?.updatedAt) || Date.now() });
  try { storage?.setItem?.(SOUL_VAULT_KEY, JSON.stringify(next)); } catch {}
  return next;
}

export function estimateSoulFootprint(storage = globalThis.localStorage) {
  const prefsBytes = utf8Bytes(String(storage?.getItem?.(SOUL_PREFS_KEY) || ''));
  const vaultBytes = utf8Bytes(String(storage?.getItem?.(SOUL_VAULT_KEY) || ''));
  return { prefsBytes, vaultBytes, totalBytes: prefsBytes + vaultBytes, keys: SOUL_SYNC_KEYS };
}
