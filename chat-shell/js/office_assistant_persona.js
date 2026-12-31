/* Built-in fixed "办公助手" persona manager: idempotent ensure, anti-deletion guardrails & one-tap home routing (zero DOM). */

import { ensurePrivateConversation, normalizeCharacterRecord, normalizeConversationRecord, now, saveAppStore } from './storage.js';

export const BUILTIN_OFFICE_ASSISTANT_ID = 'qiban_builtin_office_assistant';
export const BUILTIN_OFFICE_ASSISTANT_NAME = '办公助手';
export const BUILTIN_OFFICE_ASSISTANT_DESC = '专注方案设计、深度研究、图表可视化、Word / Excel / ZIP / TXT 文件交付与百万字知识库精读';

export const BUILTIN_OFFICE_AVATAR_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
  + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
  + '<stop offset="0%" stop-color="#1E3A8A"/><stop offset="100%" stop-color="#0F766E"/></linearGradient></defs>'
  + '<rect width="64" height="64" rx="18" fill="url(#g)"/>'
  + '<path d="M23 22v-3a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v3" fill="none" stroke="#F8FAFC" stroke-width="3.2" stroke-linecap="round"/>'
  + '<rect x="14" y="22" width="36" height="25" rx="6" fill="none" stroke="#F8FAFC" stroke-width="3.2"/>'
  + '<path d="M14 33h36M28 33v4h8v-4" fill="none" stroke="#F8FAFC" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
  + '</svg>'
);

export function isBuiltinOfficeAssistant(characterOrId) {
  if (!characterOrId) return false;
  if (typeof characterOrId === 'string') {
    return characterOrId.trim() === BUILTIN_OFFICE_ASSISTANT_ID;
  }
  return Boolean(
    characterOrId.isBuiltinAssistant === true
    || String(characterOrId.id || '').trim() === BUILTIN_OFFICE_ASSISTANT_ID
  );
}

export function canDeleteCharacter(characterOrId) {
  return !isBuiltinOfficeAssistant(characterOrId);
}

export function createBuiltinOfficeAssistantRecord(ts = now()) {
  return normalizeCharacterRecord({
    id: BUILTIN_OFFICE_ASSISTANT_ID,
    name: BUILTIN_OFFICE_ASSISTANT_NAME,
    mode: 'assistant',
    isBuiltinAssistant: true,
    source: 'builtin',
    description: BUILTIN_OFFICE_ASSISTANT_DESC,
    tags: ['内置', '办公', '文档交付', '知识库'],
    avatar: BUILTIN_OFFICE_AVATAR_SVG,
    prompt: '',
    createdAt: ts,
    updatedAt: ts
  });
}

function findBuiltinConversations(store, charId) {
  return (store?.conversations || [])
    .filter(c => c && c.type === 'private' && c.mode !== 'rpg' && c.memberIds?.[0] === charId)
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
}

export function ensureBuiltinOfficeAssistant(store, { ts = now(), ensureConversation = true } = {}) {
  const src = store && typeof store === 'object' ? store : { characters: [], conversations: [], messages: {} };
  const rawChars = Array.isArray(src.characters) ? src.characters : [];
  const rawConvs = Array.isArray(src.conversations) ? src.conversations : [];

  const matches = rawChars.filter(isBuiltinOfficeAssistant);
  let canonical = matches.find(c => c.id === BUILTIN_OFFICE_ASSISTANT_ID) || matches[0] || null;
  const dupIds = new Set(matches.filter(c => canonical && c.id !== canonical.id).map(c => c.id));

  let changed = dupIds.size > 0;
  let characters = rawChars.filter(c => c && !dupIds.has(c.id));
  let conversations = rawConvs.map(c => {
    if (!c || c.type !== 'private' || !dupIds.has(c.memberIds?.[0])) return c;
    return { ...c, memberIds: [canonical.id], mode: c.mode === 'rpg' ? 'rpg' : 'assistant' };
  });

  if (!canonical) {
    canonical = createBuiltinOfficeAssistantRecord(ts);
    characters = [...characters, canonical];
    changed = true;
  } else {
    const fixed = normalizeCharacterRecord({
      ...canonical,
      name: String(canonical.name || '').trim() || BUILTIN_OFFICE_ASSISTANT_NAME,
      mode: 'assistant',
      isBuiltinAssistant: true,
      source: canonical.source || 'builtin',
      description: String(canonical.description || '').trim() || BUILTIN_OFFICE_ASSISTANT_DESC,
      avatar: String(canonical.avatar || '').trim() || BUILTIN_OFFICE_AVATAR_SVG,
      tags: Array.isArray(canonical.tags) && canonical.tags.length ? canonical.tags : ['内置', '办公', '文档交付', '知识库']
    });
    const needsPatch = canonical.mode !== 'assistant'
      || canonical.isBuiltinAssistant !== true
      || canonical.name !== fixed.name
      || canonical.description !== fixed.description
      || canonical.avatar !== fixed.avatar;
    if (needsPatch) {
      characters = characters.map(c => (c.id === canonical.id ? fixed : c));
      canonical = fixed;
      changed = true;
    }
  }

  const nextStore = {
    ...src,
    characters,
    conversations: [...conversations],
    messages: { ...(src.messages || {}) }
  };

  let existingConvs = findBuiltinConversations(nextStore, canonical.id);
  let targetConv = existingConvs[0] || null;
  if (targetConv && targetConv.mode !== 'assistant') {
    nextStore.conversations = nextStore.conversations.map(c =>
      (c.id === targetConv.id ? { ...c, mode: 'assistant', avatar: c.avatar || canonical.avatar } : c)
    );
    targetConv = nextStore.conversations.find(c => c.id === targetConv.id) || targetConv;
    changed = true;
  }
  if (!targetConv && ensureConversation) {
    const convId = nextStore.conversations.some(c => c.id === `private:${canonical.id}`)
      ? `private:${canonical.id}_${ts.toString(36)}`
      : `private:${canonical.id}`;
    targetConv = normalizeConversationRecord({
      id: convId,
      type: 'private',
      title: canonical.name,
      avatar: canonical.avatar,
      memberIds: [canonical.id],
      mode: 'assistant',
      createdAt: ts,
      updatedAt: ts
    });
    nextStore.conversations = [...nextStore.conversations, targetConv];
    nextStore.messages[targetConv.id] = nextStore.messages[targetConv.id] || [];
    changed = true;
  }

  return { store: nextStore, character: canonical, conversation: targetConv, changed };
}

export function ensureInitialStorePersonas(store, { storage = globalThis.localStorage, ts = now() } = {}) {
  let working = store && typeof store === 'object' ? { ...store, characters: [...(store.characters || [])], conversations: [...(store.conversations || [])], messages: { ...(store.messages || {}) } } : { characters: [], conversations: [], messages: {} };
  let dirty = false;
  if (!working.conversations.length) {
    const starter = normalizeCharacterRecord({
      id: 'qiban_assistant_default',
      name: '栖伴助手',
      prompt: '你是温柔细致、自然真诚的伙伴，也擅长高效解答日常与编程问题。'
    });
    working.characters.push(starter);
    const conv = ensurePrivateConversation(working, starter);
    working.activeConversationId = conv.id;
    dirty = true;
  }
  const ensured = ensureBuiltinOfficeAssistant(working, { ts, ensureConversation: true });
  working = ensured.store;
  if (ensured.changed) dirty = true;
  if (!working.activeConversationId && ensured.conversation?.id) {
    working.activeConversationId = ensured.conversation.id;
    dirty = true;
  }
  return dirty ? saveAppStore(working, storage) : working;
}

export function openOrEnsureBuiltinAssistantHome(store, { ts = now() } = {}) {
  const ensured = ensureBuiltinOfficeAssistant(store, { ts, ensureConversation: true });
  const convId = ensured.conversation?.id || '';
  const nextStore = {
    ...ensured.store,
    activeConversationId: convId || ensured.store.activeConversationId || ''
  };
  return {
    store: nextStore,
    character: ensured.character,
    conversation: ensured.conversation,
    conversationId: convId,
    changed: ensured.changed || store?.activeConversationId !== nextStore.activeConversationId
  };
}

export function removeCharacterSafe(store, characterId) {
  const target = (store?.characters || []).find(c => c.id === characterId);
  if (isBuiltinOfficeAssistant(target || characterId)) {
    throw new Error('内置「办公助手」为固定系统人设，不可删除（仅可清空聊天记录）。');
  }
  const characters = (store?.characters || []).filter(c => c.id !== characterId);
  const removedConvIds = new Set(
    (store?.conversations || [])
      .filter(c => c.type === 'private' && c.memberIds?.[0] === characterId)
      .map(c => c.id)
  );
  const conversations = (store?.conversations || []).filter(c => !removedConvIds.has(c.id));
  const messages = { ...(store?.messages || {}) };
  for (const cid of removedConvIds) delete messages[cid];
  const activeConversationId = removedConvIds.has(store?.activeConversationId)
    ? (conversations[0]?.id || '')
    : (store?.activeConversationId || '');
  return { ...store, characters, conversations, messages, activeConversationId, updatedAt: now() };
}

export function clearConversationHistorySafe(store, conversationId) {
  const conv = (store?.conversations || []).find(c => c.id === conversationId);
  if (!conv) return store;
  return {
    ...store,
    messages: { ...(store.messages || {}), [conversationId]: [] },
    updatedAt: now()
  };
}
