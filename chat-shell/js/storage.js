/* Minimal isomorphic store for fritia_next_chat_store (lossless schema compatibility). */

export const STORAGE_KEY = 'fritia_next_chat_store';
export const STORE_UPDATED_EVENT = 'fritia-next-chat-store-updated';

const storeListeners = new Set();
export function onStoreUpdated(fn) {
  if (typeof fn === 'function') storeListeners.add(fn);
  return () => storeListeners.delete(fn);
}

export const now = () => Date.now();
export function createId(prefix = 'id') {
  const r = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 12) : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${now().toString(36)}_${r}`;
}
const clamp = (v, lim) => (typeof v === 'string' ? (v.length > lim ? v.slice(0, lim) : v) : '');

export function normalizeCharacterRecord(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const ts = now();
  return {
    ...raw,
    id: clamp(String(raw.id || createId('char')), 80),
    name: clamp(String(raw.name || '未命名角色').trim() || '未命名角色', 120),
    description: clamp(raw.description || '', 260),
    prompt: clamp(raw.prompt || '', 4_000_000),
    examples: clamp(raw.examples || '', 2_000_000),
    scenario: clamp(raw.scenario || raw.background || '', 1_000_000),
    avatar: clamp(raw.avatar || '', 3_000_000),
    voiceSample: clamp(raw.voiceSample || '', 8_000_000),
    source: clamp(raw.source || 'custom', 40),
    qibanId: clamp(raw.qibanId || '', 80),
    tags: Array.isArray(raw.tags) ? raw.tags.map(t => clamp(String(t || '').trim(), 40)).filter(Boolean).slice(0, 8) : [],
    createdAt: Number(raw.createdAt) || ts,
    updatedAt: Number(raw.updatedAt) || ts
  };
}

export function normalizeAttachmentRecord(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const dataRef = clamp(raw.dataRef || '', 200);
  return {
    ...raw,
    id: clamp(String(raw.id || createId('att')), 100),
    type: ['image', 'audio', 'video', 'file'].includes(raw.type) ? raw.type : 'file',
    name: clamp(raw.name || '', 200),
    dataRef,
    dataUrl: dataRef ? '' : clamp(raw.dataUrl || '', 16_000_000),
    mime: clamp(raw.mime || '', 120),
    size: Math.max(0, Number(raw.size) || 0)
  };
}

export function normalizeMessageRecord(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const role = ['user', 'assistant', 'system'].includes(raw.role) ? raw.role : 'user';
  return {
    ...raw,
    id: clamp(String(raw.id || createId('msg')), 100),
    role,
    speakerId: clamp(raw.speakerId || (role === 'user' ? 'player' : ''), 80),
    speakerName: clamp(raw.speakerName || '', 80),
    text: clamp(raw.text || '', 100_000),
    attachments: Array.isArray(raw.attachments) ? raw.attachments.map(normalizeAttachmentRecord).filter(Boolean).slice(0, 8) : [],
    createdAt: Number(raw.createdAt) || now(),
    status: ['sent', 'typing', 'error'].includes(raw.status) ? raw.status : 'sent',
    meta: raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta) ? { ...raw.meta } : {}
  };
}

export function normalizeConversationRecord(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const type = raw.type === 'group' ? 'group' : 'private', ts = now();
  return {
    ...raw,
    id: clamp(String(raw.id || createId(type)), 100),
    type,
    title: clamp(raw.title || '新对话', 100),
    avatar: clamp(raw.avatar || '', 3_000_000),
    memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.map(id => clamp(String(id || ''), 80)).filter(Boolean) : [],
    mode: raw.mode === 'assistant' ? 'assistant' : 'companion',
    createdAt: Number(raw.createdAt) || ts,
    updatedAt: Number(raw.updatedAt) || ts,
    unread: Math.max(0, Math.floor(Number(raw.unread) || 0)),
    qibanSessionId: clamp(raw.qibanSessionId || '', 80),
    qibanThreadTitle: clamp(raw.qibanThreadTitle || '', 120),
    qibanThreadRoot: clamp(raw.qibanThreadRoot || '', 100)
  };
}

export function normalizeAppStore(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const characters = Array.isArray(src.characters) ? src.characters.map(normalizeCharacterRecord).filter(Boolean) : [];
  const conversations = Array.isArray(src.conversations) ? src.conversations.map(normalizeConversationRecord).filter(Boolean) : [];
  const messages = {};
  for (const [cid, list] of Object.entries(src.messages || {})) {
    if (Array.isArray(list)) messages[clamp(cid, 100)] = list.map(normalizeMessageRecord).filter(Boolean);
  }
  const active = clamp(src.activeConversationId || '', 100);
  return { ...src, version: Number(src.version) || 1, characters, conversations, messages, activeConversationId: conversations.some(c => c.id === active) ? active : (conversations[0]?.id || ''), updatedAt: Number(src.updatedAt) || now() };
}

export function loadAppStore(storage = globalThis.localStorage) {
  try { return normalizeAppStore(JSON.parse(storage?.getItem?.(STORAGE_KEY) || '{}')); } catch { return normalizeAppStore({}); }
}

export function saveAppStore(store, storage = globalThis.localStorage) {
  const native = globalThis.window?.QibanNative;
  const normalized = normalizeAppStore({ ...(native?.reconcileStore ? native.reconcileStore(store) : store), updatedAt: now() });
  if (native?.saveDraftStore?.(store, normalized)) return normalized;
  storage?.setItem?.(STORAGE_KEY, JSON.stringify(normalized));
  for (const fn of storeListeners) { try { fn(normalized); } catch {} }
  return normalized;
}

export const getConversationMessages = (store, cid) => (Array.isArray(store?.messages?.[cid]) ? store.messages[cid] : []);

export function appendMessage(store, cid, message) {
  const m = normalizeMessageRecord(message); if (!m) return store;
  const ts = m.createdAt || now();
  return { ...store, conversations: (store.conversations || []).map(c => (c.id === cid ? { ...c, updatedAt: Math.max(c.updatedAt || 0, ts) } : c)), messages: { ...(store.messages || {}), [cid]: [...getConversationMessages(store, cid), m] }, updatedAt: ts };
}

export function updateMessage(store, cid, mid, patch) {
  const list = getConversationMessages(store, cid).map(m => (m.id !== mid ? m : (normalizeMessageRecord(typeof patch === 'function' ? patch(m) : { ...m, ...patch, meta: patch?.meta ? { ...m.meta, ...patch.meta } : m.meta }) || m)));
  return { ...store, messages: { ...(store.messages || {}), [cid]: list }, updatedAt: now() };
}

export function ensurePrivateConversation(store, character) {
  if (!character?.id) return null;
  const found = globalThis.window?.QibanNative?.preferredConversation?.(store, character.id) || (store.conversations || []).find(c => c.type === 'private' && c.memberIds?.[0] === character.id);
  if (found) return found;
  const ts = now(), conv = normalizeConversationRecord({ id: `private:${character.id}`, type: 'private', title: character.name, avatar: character.avatar || '', memberIds: [character.id], mode: 'companion', createdAt: ts, updatedAt: ts });
  store.conversations = [conv, ...(store.conversations || [])];
  store.messages = { ...(store.messages || {}), [conv.id]: store.messages?.[conv.id] || [] };
  return conv;
}
