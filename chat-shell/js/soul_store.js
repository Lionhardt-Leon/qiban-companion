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

export const MAX_TOMBSTONES_PER_PERSONA = 120, MAX_ROLLOUTS_PER_PERSONA = 150, MAX_ROLLOUTS_GLOBAL = 600, MAX_VAULT_BYTES = 512 * 1024;

const MAX_STATE_KEYS = 16, MAX_STATE_KEY_LEN = 12, MAX_STATE_VAL_LEN = 160, MAX_CUSTOM_FIELDS = 8, MAX_THREAD_NOTES = 12, MAX_THREAD_NOTE_LEN = 160;
const VALID_FACETS = new Set(['taboo', 'habit', 'bond', 'concern']);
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
export const isSoulConversation = conv => Boolean(conv && conv.type === 'private' && conv.mode === 'companion');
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
    if (Object.keys(base).length || baseMsgId || updatedAt) next.qibanStateCard = { base, baseMsgId, updatedAt, ...(conv.qibanStateCard.manualEdit === true ? { manualEdit: true } : (conv.qibanStateCard.autoRebased === true ? { autoRebased: true } : {})) };
    else delete next.qibanStateCard;
  } else delete next.qibanStateCard;

  if (typeof conv.qibanStateCardEnabled === 'boolean') next.qibanStateCardEnabled = conv.qibanStateCardEnabled;
  else delete next.qibanStateCardEnabled;

  if (conv.qibanMemEpoch && typeof conv.qibanMemEpoch === 'object' && !Array.isArray(conv.qibanMemEpoch)) {
    const rev = clampStr(conv.qibanMemEpoch.rev || '', 64);
    const builtAt = Math.max(0, Math.floor(Number(conv.qibanMemEpoch.builtAt) || 0));
    const text = clampStr(conv.qibanMemEpoch.text || '', 2600);
    const stale = conv.qibanMemEpoch.stale === true;
    if (rev || builtAt || text || stale) next.qibanMemEpoch = { rev, builtAt, text, ...(stale ? { stale: true } : {}) };
    else delete next.qibanMemEpoch;
  } else {
    const epoch = Number(conv.qibanMemEpoch);
    if (Number.isFinite(epoch) && epoch > 0) next.qibanMemEpoch = Math.min(1_000_000, Math.floor(epoch));
    else delete next.qibanMemEpoch;
  }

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

export function shortHash(str = '') {
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36).padStart(7, '0')}${(h2 >>> 0).toString(36).padStart(7, '0')}`.slice(0, 12);
}

const inferFacet = (item = {}) => {
  const f = typeof item?.facet === 'string' ? item.facet.trim().toLowerCase() : '';
  if (VALID_FACETS.has(f)) return f;
  const c = String(item?.category || '').trim().toLowerCase();
  return c === 'experience' || c === 'promise' || c === 'emotion' ? 'bond' : (c === 'daily' ? 'concern' : 'habit');
};

export function memoryFingerprint(item = {}) {
  const norm = `${item?.title || ''} ${item?.content || ''}`.toLowerCase()
    .replace(/[\s，。！？、；：“”‘’（）【】《》.,!?;:'"()\[\]{}\-_\/\\]+/g, '').slice(0, 120);
  return norm ? `${inferFacet(item)}:${shortHash(norm)}` : '';
}

const evictTier = r => (r?.fused === true ? (r?.isolated === true ? 0 : 1) : (r?.isolated === true ? 2 : 3));

function dropFromList(list, dropCount) {
  const dropSet = new Set(
    list.map((r, idx) => ({ idx, tier: evictTier(r), ts: Number(r?.createdAt) || 0 }))
      .sort((a, b) => a.tier - b.tier || a.ts - b.ts || a.idx - b.idx)
      .slice(0, dropCount).map(x => x.idx)
  );
  return list.filter((_, i) => !dropSet.has(i));
}

function enforceVaultLimits(vault) {
  const personas = vault.personas || {};
  for (const [pid, b] of Object.entries(personas)) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) { delete personas[pid]; continue; }
    if (Array.isArray(b.tombstones)) {
      b.tombstones = [...new Set(b.tombstones.map(x => clampStr(x, 64)).filter(Boolean))].slice(-MAX_TOMBSTONES_PER_PERSONA);
    }
    if (Array.isArray(b.rollouts) && b.rollouts.length > MAX_ROLLOUTS_PER_PERSONA) {
      b.rollouts = dropFromList(b.rollouts, b.rollouts.length - MAX_ROLLOUTS_PER_PERSONA);
    }
  }
  const collect = () => {
    const all = [];
    for (const [pid, b] of Object.entries(personas)) {
      if (Array.isArray(b?.rollouts)) b.rollouts.forEach((r, idx) => all.push({ pid, idx, tier: evictTier(r), ts: Number(r?.createdAt) || 0 }));
    }
    return all.sort((a, b) => a.tier - b.tier || a.ts - b.ts || a.idx - b.idx);
  };
  const dropGlobal = count => {
    const byPid = new Map();
    for (const v of collect().slice(0, count)) {
      if (!byPid.has(v.pid)) byPid.set(v.pid, new Set());
      byPid.get(v.pid).add(v.idx);
    }
    for (const [pid, set] of byPid.entries()) personas[pid].rollouts = personas[pid].rollouts.filter((_, i) => !set.has(i));
  };
  const initAll = collect();
  if (initAll.length > MAX_ROLLOUTS_GLOBAL) dropGlobal(initAll.length - MAX_ROLLOUTS_GLOBAL);

  let bytes = utf8Bytes(JSON.stringify(vault));
  while (bytes > MAX_VAULT_BYTES) {
    const rem = collect();
    if (rem.length) {
      const step = bytes - MAX_VAULT_BYTES > 4096 ? Math.min(rem.length, Math.max(1, Math.ceil((bytes - MAX_VAULT_BYTES) / 1024))) : 1;
      dropGlobal(step);
    } else {
      let trimmed = false;
      for (const b of Object.values(personas)) if (Array.isArray(b?.tombstones) && b.tombstones.length) { b.tombstones.shift(); trimmed = true; break; }
      if (!trimmed) for (const [k, v] of Object.entries(vault.diaries || {})) {
        if (Array.isArray(v) && v.length) { v.shift(); trimmed = true; break; }
        if (v) { delete vault.diaries[k]; trimmed = true; break; }
      }
      if (!trimmed) break;
    }
    bytes = utf8Bytes(JSON.stringify(vault));
  }
  return vault;
}

export function normalizeSoulVault(raw = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  return { v: 1, updatedAt: Math.max(0, Number(src.updatedAt) || 0), personas: isObj(src.personas) ? stripSecrets(src.personas) : {}, diaries: isObj(src.diaries) ? stripSecrets(src.diaries) : {} };
}

export const loadSoulVault = (storage = globalThis.localStorage) => normalizeSoulVault(safeParse(storage, SOUL_VAULT_KEY) || {});

export function saveSoulVault(vault = {}, storage = globalThis.localStorage) {
  const next = enforceVaultLimits(normalizeSoulVault({ ...(vault && typeof vault === 'object' ? vault : {}), updatedAt: Number(vault?.updatedAt) || Date.now() }));
  try { storage?.setItem?.(SOUL_VAULT_KEY, JSON.stringify(next)); } catch {}
  return next;
}

export function recordMemoryTombstone(pid, item, storage = globalThis.localStorage) {
  const key = clampStr(pid || '', 100), fp = typeof item === 'string' ? clampStr(item, 64) : memoryFingerprint(item);
  if (!key || !fp) return '';
  const vault = loadSoulVault(storage);
  const bucket = vault.personas[key] && typeof vault.personas[key] === 'object' ? { ...vault.personas[key] } : {};
  bucket.tombstones = [...(Array.isArray(bucket.tombstones) ? bucket.tombstones.filter(x => x !== fp) : []), fp].slice(-MAX_TOMBSTONES_PER_PERSONA);
  vault.personas[key] = bucket;
  saveSoulVault(vault, storage);
  return fp;
}

export function hasMemoryTombstone(pid, item, storage = globalThis.localStorage) {
  const key = clampStr(pid || '', 100), fp = typeof item === 'string' ? clampStr(item, 64) : memoryFingerprint(item);
  if (!key || !fp) return false;
  const list = loadSoulVault(storage).personas?.[key]?.tombstones;
  return Array.isArray(list) && list.includes(fp);
}

export function estimateSoulFootprint(storage = globalThis.localStorage) {
  const prefsBytes = utf8Bytes(String(storage?.getItem?.(SOUL_PREFS_KEY) || ''));
  const vaultBytes = utf8Bytes(String(storage?.getItem?.(SOUL_VAULT_KEY) || ''));
  return { prefsBytes, vaultBytes, totalBytes: prefsBytes + vaultBytes, keys: SOUL_SYNC_KEYS };
}
