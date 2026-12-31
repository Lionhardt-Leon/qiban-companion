/* Pure companion whitebox memory service (zero DOM, KV-Cache prefix freeze safe). */

import { loadStructuredItems, normalizeItem, saveStructuredItems } from '../adapter/kb-memory-core.js';
import { deleteUnifiedMemoryItems, replaceChatUnifiedMemoryItems } from '../adapter/kv-cache.js';
import { isLockedMemory } from './kb_memory_service.js';
import { loadAppStore, saveAppStore } from './storage.js';
import { ensureMemEpoch, FACET_META, facetOf } from './memory_epoch.js';
import { isSoulConversation, personaIdOf, recordMemoryTombstone } from './soul_store.js';

export const isAssistantCharacter = ch => Boolean(
  ch && (ch.mode === 'assistant' || ch.isBuiltinAssistant === true || ch.id === 'qiban_builtin_office_assistant')
);

function utf8Bytes(str = '') {
  if (!str) return 0;
  try {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str).length;
  } catch {}
  return str.length * 2;
}

export function listCompanionCharacters(appStore = null, storage = globalThis.localStorage) {
  const store = appStore || loadAppStore(storage);
  const chars = Array.isArray(store?.characters) ? store.characters : [];
  const convs = Array.isArray(store?.conversations) ? store.conversations : [];
  const assistOnlyIds = new Set();
  const companionIds = new Set();
  for (const c of convs) {
    if (!c || c.type !== 'private' || !c.memberIds?.[0]) continue;
    if (c.mode === 'assistant') assistOnlyIds.add(c.memberIds[0]);
    else if (c.mode === 'companion') companionIds.add(c.memberIds[0]);
  }
  return chars.filter(ch => {
    if (!ch || !ch.id || isAssistantCharacter(ch)) return false;
    if (assistOnlyIds.has(ch.id) && !companionIds.has(ch.id)) return false;
    return true;
  });
}

function buildAssistantScopeSet(appStore) {
  const out = new Set(['qiban_builtin_office_assistant']);
  for (const ch of (Array.isArray(appStore?.characters) ? appStore.characters : [])) {
    if (!isAssistantCharacter(ch)) continue;
    if (ch.id) out.add(String(ch.id));
    if (ch.qibanId) out.add(String(ch.qibanId));
  }
  return out;
}

export function resolveMemoryOwner(item, companionChars = []) {
  const scope = String(item?.scope || 'global').trim();
  if (!scope || scope === 'global' || scope === 'all') {
    return { scope: 'global', characterId: '', characterName: '全部伴侣通用' };
  }
  const match = companionChars.find(ch => ch.id === scope || (ch.qibanId && ch.qibanId === scope));
  return {
    scope,
    characterId: match?.id || scope,
    characterName: match?.name || '已归档角色'
  };
}

export function isMemoryPinned(item) {
  return Boolean(item && (item.activation === 'always' || Number(item.weight) >= 90));
}

export function listCompanionWhiteboxMemories({
  appStore = null,
  characterFilter = 'all',
  query = '',
  storage = globalThis.localStorage
} = {}) {
  const store = appStore || loadAppStore(storage);
  const companions = listCompanionCharacters(store, storage);
  const assistScopes = buildAssistantScopeSet(store);
  const all = loadStructuredItems('memory', storage);
  const q = String(query || '').trim().toLowerCase();
  const selectedChar = characterFilter && characterFilter !== 'all'
    ? companions.find(c => c.id === characterFilter || c.qibanId === characterFilter) || null
    : null;

  const companionOnly = all.filter(item => {
    if (!item) return false;
    const sc = String(item.scope || 'global').trim();
    return !sc.startsWith('rpg:') && !assistScopes.has(sc);
  });

  const filtered = companionOnly.filter(item => {
    if (selectedChar) {
      const sc = String(item.scope || 'global').trim();
      const hit = sc === selectedChar.id
        || (selectedChar.qibanId && sc === selectedChar.qibanId)
        || sc === 'global'
        || sc === 'all';
      if (!hit) return false;
    }
    if (q) {
      const owner = resolveMemoryOwner(item, companions).characterName;
      const hay = `${item.title || ''} ${item.content || ''} ${item.why || ''} ${owner} ${(item.keywords || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => (
    (isMemoryPinned(b) ? 1 : 0) - (isMemoryPinned(a) ? 1 : 0)
    || (Number(b.weight) || 0) - (Number(a.weight) || 0)
    || (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)
  ));

  const bytes = utf8Bytes(JSON.stringify(companionOnly));
  return {
    items: filtered.map(item => ({
      ...item,
      pinned: isMemoryPinned(item),
      locked: isLockedMemory(item),
      facetId: facetOf(item),
      facetLabel: FACET_META[facetOf(item)]?.label || '偏好习惯',
      owner: resolveMemoryOwner(item, companions)
    })),
    companions,
    stats: {
      totalCount: companionOnly.length,
      visibleCount: filtered.length,
      pinnedCount: companionOnly.filter(isMemoryPinned).length,
      lockedCount: companionOnly.filter(isLockedMemory).length,
      totalBytes: bytes,
      totalKb: Number((bytes / 1024).toFixed(1))
    }
  };
}

function syncUnifiedAfterMutation(saved, deletedId, storage, opts = {}) {
  const delFn = typeof opts.deleteUnified === 'function'
    ? opts.deleteUnified
    : (storage === globalThis.localStorage ? deleteUnifiedMemoryItems : null);
  const repFn = typeof opts.replaceUnified === 'function'
    ? opts.replaceUnified
    : (storage === globalThis.localStorage ? replaceChatUnifiedMemoryItems : null);
  if (deletedId && typeof delFn === 'function') {
    const uid = String(deletedId).startsWith('chat:') ? String(deletedId) : `chat:${deletedId}`;
    void Promise.resolve(delFn([uid])).catch(() => false);
  }
  if (typeof repFn === 'function') {
    void Promise.resolve(repFn(saved)).catch(() => false);
  }
}

/* Mid-session edit/pin/delete intentionally keeps active qibanMemEpoch frozen
 * so messages[0] KV-Cache stays byte-identical until next chat or explicit epoch refresh. */
export function saveCompanionMemoryEdit(patch = {}, {
  storage = globalThis.localStorage,
  replaceUnified = null
} = {}) {
  const existing = loadStructuredItems('memory', storage);
  const prev = patch.id ? existing.find(x => x.id === patch.id) : null;
  const pinned = typeof patch.pinned === 'boolean' ? patch.pinned : isMemoryPinned(prev);
  const merged = {
    ...(prev || {}),
    ...patch,
    source: 'user-edit',
    activation: pinned ? 'always' : 'keyword',
    weight: pinned
      ? Math.max(92, Number(patch.weight ?? prev?.weight) || 92)
      : Math.min(79, Number(patch.weight ?? prev?.weight) || 70)
  };
  const norm = normalizeItem(merged, 'memory');
  if (!norm) throw new Error('记忆内容不能为空。');
  const ts = Date.now();
  const next = prev
    ? existing.map(x => (x.id === norm.id ? { ...norm, createdAt: x.createdAt || ts, updatedAt: ts } : x))
    : [{ ...norm, createdAt: ts, updatedAt: ts }, ...existing];
  const saved = saveStructuredItems(next, 'memory', storage);
  syncUnifiedAfterMutation(saved, '', storage, { replaceUnified });
  return saved.find(x => x.id === norm.id) || norm;
}

export function toggleCompanionMemoryPin(id = '', {
  storage = globalThis.localStorage,
  replaceUnified = null
} = {}) {
  const existing = loadStructuredItems('memory', storage);
  const target = existing.find(x => x.id === id);
  if (!target) throw new Error('未找到对应的记忆条目。');
  return saveCompanionMemoryEdit({ id: target.id, pinned: !isMemoryPinned(target) }, { storage, replaceUnified });
}

export function deleteCompanionMemoryItem(id = '', {
  character = null,
  storage = globalThis.localStorage,
  deleteUnified = null,
  replaceUnified = null
} = {}) {
  const existing = loadStructuredItems('memory', storage);
  const target = existing.find(x => x.id === id);
  if (!target) return { deleted: false, items: existing };
  const next = existing.filter(x => x.id !== id);
  const saved = saveStructuredItems(next, 'memory', storage);
  const pid = target.scope && target.scope !== 'global' && target.scope !== 'all'
    ? target.scope
    : (personaIdOf(character) || 'global');
  recordMemoryTombstone(pid, target, storage);
  syncUnifiedAfterMutation(saved, target.id, storage, { deleteUnified, replaceUnified });
  return { deleted: true, items: saved, removed: target };
}

export function explicitlyRefreshCompanionEpoch({
  store = null,
  conversationId = '',
  character = null,
  storage = globalThis.localStorage
} = {}) {
  const cur = store || loadAppStore(storage);
  const conv = (cur.conversations || []).find(c => c.id === conversationId);
  if (!conv || !isSoulConversation(conv)) return { refreshed: false, store: cur, epoch: null };
  const clone = { ...conv };
  const res = ensureMemEpoch({
    conversation: clone,
    character,
    memItems: loadStructuredItems('memory', storage),
    reason: 'manual',
    storage
  });
  const saved = saveAppStore({
    ...cur,
    conversations: cur.conversations.map(c => (c.id === conv.id ? clone : c))
  }, storage);
  return { refreshed: res.refreshed, store: saved, epoch: res.epoch };
}
