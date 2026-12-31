/* Minimal isomorphic store for fritia_next_chat_store (lossless schema compatibility). */

import { normalizeConversationSoulFields } from './soul_store.js';

export const STORAGE_KEY = 'fritia_next_chat_store';
export const STORE_UPDATED_EVENT = 'fritia-next-chat-store-updated';

const storeListeners = new Set();
let chatStoreBackend = null;

export function setChatStoreBackend(backend) {
  chatStoreBackend = backend && typeof backend === 'object' ? backend : null;
}

export function isChatStoreBackendActive(storage = globalThis.localStorage) {
  return Boolean(chatStoreBackend?.isActiveFor?.(storage));
}

export function notifyStoreListeners(normalized) {
  for (const fn of storeListeners) {
    try {
      fn(normalized);
    } catch {}
  }
}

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
const clampInt = (v, min, max, fb) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : fb);

export const DEFAULT_GROUP_SETTINGS = Object.freeze({
  autoBotChat: true,
  idleTalk: false,
  botAtMentionTriggersReply: false,
  maxParticipants: 6,
  botChainLimit: 3
});

export function normalizeGroupSettings(raw = {}) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    autoBotChat: s.autoBotChat !== false,
    idleTalk: s.idleTalk === true,
    botAtMentionTriggersReply: s.botAtMentionTriggersReply === true,
    maxParticipants: clampInt(s.maxParticipants, 2, 20, DEFAULT_GROUP_SETTINGS.maxParticipants),
    botChainLimit: clampInt(s.botChainLimit, 1, 6, DEFAULT_GROUP_SETTINGS.botChainLimit)
  };
}

export function normalizeCharacterRecord(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const ts = now();
  const { mode: rawMode, isBuiltinAssistant: rawBuiltin, ...rest } = raw;
  const id = clamp(String(raw.id || createId('char')), 80);
  const isBuiltin = rawBuiltin === true || id === 'qiban_builtin_office_assistant';
  const isAssistant = isBuiltin || rawMode === 'assistant';
  return {
    ...rest,
    ...(isAssistant ? { mode: 'assistant' } : {}),
    ...(isBuiltin ? { isBuiltinAssistant: true } : {}),
    id,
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
  const textContent = typeof raw.textContent === 'string' ? clamp(raw.textContent, 125_000) : undefined;
  return {
    ...raw,
    id: clamp(String(raw.id || createId('att')), 100),
    type: ['image', 'audio', 'video', 'file'].includes(raw.type) ? raw.type : 'file',
    name: clamp(raw.name || '', 200),
    dataRef,
    dataUrl: dataRef ? '' : clamp(raw.dataUrl || '', 16_000_000),
    mime: clamp(raw.mime || '', 120),
    size: Math.max(0, Number(raw.size) || 0),
    ...(textContent !== undefined ? { textContent } : {})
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
  const id = clamp(String(raw.id || createId(type)), 100);
  const memberIds = Array.isArray(raw.memberIds) ? [...new Set(raw.memberIds.map(x => clamp(String(x || ''), 80)).filter(Boolean))] : [];
  const summary = typeof raw.qibanContextSummary === 'string' ? clamp(raw.qibanContextSummary.trim(), 24_000) : '';
  const next = {
    ...raw,
    id,
    type,
    title: clamp(raw.title || (type === 'group' ? '圆桌群聊' : '新对话'), 100),
    avatar: clamp(raw.avatar || '', 3_000_000),
    memberIds,
    mode: ['assistant', 'rpg'].includes(raw.mode) ? raw.mode : 'companion',
    createdAt: Number(raw.createdAt) || ts,
    updatedAt: Number(raw.updatedAt) || ts,
    unread: Math.max(0, Math.floor(Number(raw.unread) || 0)),
    qibanSessionId: clamp(raw.qibanSessionId || '', 80),
    qibanThreadTitle: clamp(raw.qibanThreadTitle || '', 120),
    qibanThreadRoot: clamp(raw.qibanThreadRoot || '', 100),
    ...(type === 'group'
      ? { unique_id: clamp(String(raw.unique_id || raw.uniqueId || id), 120), groupSettings: normalizeGroupSettings(raw.groupSettings) }
      : {})
  };
  if (summary) {
    next.qibanContextSummary = summary;
    next.qibanSummaryUpToId = clamp(raw.qibanSummaryUpToId || '', 100);
    next.qibanSummaryUpdatedAt = Math.max(0, Number(raw.qibanSummaryUpdatedAt) || 0);
  } else {
    delete next.qibanContextSummary;
    delete next.qibanSummaryUpToId;
    delete next.qibanSummaryUpdatedAt;
  }
  if (typeof raw.mcpEnabled === 'boolean') next.mcpEnabled = raw.mcpEnabled;
  else delete next.mcpEnabled;
  const rpgCamp = clamp(raw.qibanRpgCampaignId || '', 100);
  if (rpgCamp) next.qibanRpgCampaignId = rpgCamp; else delete next.qibanRpgCampaignId;
  const rpgSrc = clamp(raw.qibanRpgSourceCharId || '', 100);
  if (rpgSrc) next.qibanRpgSourceCharId = rpgSrc; else delete next.qibanRpgSourceCharId;
  if (typeof raw.qibanRpgMuteTts === 'boolean') next.qibanRpgMuteTts = raw.qibanRpgMuteTts; else delete next.qibanRpgMuteTts;
  return normalizeConversationSoulFields(next);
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
  if (chatStoreBackend?.isActiveFor?.(storage)) {
    try {
      return normalizeAppStore(chatStoreBackend.load(storage));
    } catch {
      return normalizeAppStore({});
    }
  }
  try { return normalizeAppStore(JSON.parse(storage?.getItem?.(STORAGE_KEY) || '{}')); } catch { return normalizeAppStore({}); }
}

export function saveAppStore(store, storage = globalThis.localStorage, opts = null) {
  const native = globalThis.window?.QibanNative;
  const normalized = normalizeAppStore({ ...(native?.reconcileStore ? native.reconcileStore(store) : store), updatedAt: now() });
  if (native?.saveDraftStore?.(store, normalized)) return normalized;
  if (chatStoreBackend?.isActiveFor?.(storage)) {
    chatStoreBackend.save(normalized, opts || {});
  } else {
    storage?.setItem?.(STORAGE_KEY, JSON.stringify(normalized));
  }
  notifyStoreListeners(normalized);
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

export function ensurePrivateConversation(store, character, opts = {}) {
  if (!character?.id) return null;
  const targetMode = character.mode === 'assistant' ? 'assistant' : 'companion';
  const found = globalThis.window?.QibanNative?.preferredConversation?.(store, character.id) || (store.conversations || []).find(c => c.type === 'private' && c.mode !== 'rpg' && c.memberIds?.[0] === character.id);
  if (found) {
    if (opts?.syncMode === true && found.mode !== 'rpg') found.mode = targetMode;
    return found;
  }
  const ts = now(), conv = normalizeConversationRecord({ id: `private:${character.id}`, type: 'private', title: character.name, avatar: character.avatar || '', memberIds: [character.id], mode: targetMode, createdAt: ts, updatedAt: ts });
  store.conversations = [conv, ...(store.conversations || [])];
  store.messages = { ...(store.messages || {}), [conv.id]: store.messages?.[conv.id] || [] };
  return conv;
}

export function createGroupConversation(store, { title = '', memberIds = [], groupSettings = {}, avatar = '' } = {}) {
  const existing = new Set((store?.conversations || []).map(c => c.id));
  let id = createId('group');
  while (existing.has(id)) id = createId('group');
  const uniqueIds = [...new Set((memberIds || []).map(x => clamp(String(x || ''), 80)).filter(Boolean))];
  if (!uniqueIds.length) throw new Error('请至少选择 1 位群成员。');
  const names = uniqueIds.map(mid => (store?.characters || []).find(c => c.id === mid)?.name).filter(Boolean);
  const ts = now();
  const conv = normalizeConversationRecord({
    id, type: 'group', unique_id: createId('grp_u'),
    title: clamp(String(title || '').trim() || (names.slice(0, 3).join('、') + (names.length > 3 ? '等' : '')) || '圆桌群聊', 100),
    avatar, memberIds: uniqueIds, mode: 'companion',
    groupSettings: normalizeGroupSettings(groupSettings),
    createdAt: ts, updatedAt: ts, unread: 0
  });
  return {
    ...store,
    conversations: [conv, ...(store?.conversations || [])],
    messages: { ...(store?.messages || {}), [conv.id]: [] },
    activeConversationId: conv.id,
    updatedAt: ts
  };
}

export function updateGroupConversation(store, conversationId, patch = {}) {
  const cur = (store?.conversations || []).find(c => c.id === conversationId && c.type === 'group');
  if (!cur) throw new Error('未找到目标群聊。');
  const memberIds = Array.isArray(patch.memberIds)
    ? [...new Set(patch.memberIds.map(x => clamp(String(x || ''), 80)).filter(Boolean))]
    : cur.memberIds;
  if (!memberIds.length) throw new Error('群聊至少需要保留 1 位成员。');
  const ts = now();
  const updated = normalizeConversationRecord({
    ...cur, ...patch, id: cur.id, type: 'group', unique_id: cur.unique_id || cur.id,
    title: patch.title === undefined ? cur.title : (clamp(String(patch.title || '').trim(), 100) || cur.title),
    memberIds,
    groupSettings: patch.groupSettings ? normalizeGroupSettings({ ...cur.groupSettings, ...patch.groupSettings }) : normalizeGroupSettings(cur.groupSettings),
    updatedAt: ts
  });
  return {
    ...store,
    conversations: (store.conversations || []).map(c => (c.id === cur.id ? updated : c)),
    messages: { ...(store.messages || {}), [cur.id]: store.messages?.[cur.id] || [] },
    updatedAt: ts
  };
}

export function deleteGroupConversation(store, conversationId) {
  const conversations = (store?.conversations || []).filter(c => c.id !== conversationId);
  const messages = { ...(store?.messages || {}) };
  delete messages[conversationId];
  const activeConversationId = store?.activeConversationId === conversationId ? (conversations[0]?.id || '') : (store?.activeConversationId || '');
  return { ...store, conversations, messages, activeConversationId, updatedAt: now() };
}
