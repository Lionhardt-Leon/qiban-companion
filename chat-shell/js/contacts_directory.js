/* Pure zero-DOM contacts directory: deduplicates characters & groups for the sidebar Contacts tab. */

import { createThread } from '../adapter/session-ops.js';
import { createId, normalizeConversationRecord, now } from './storage.js';

function compactSnippet(text = '', limit = 56) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
}

export function buildContactsDirectory(store = null, searchQuery = '') {
  const src = store && typeof store === 'object' ? store : {};
  const rawChars = Array.isArray(src.characters) ? src.characters : [];
  const rawConvs = Array.isArray(src.conversations) ? src.conversations : [];

  const privateByChar = new Map();
  for (const conv of rawConvs) {
    if (!conv || conv.type !== 'private' || conv.mode === 'rpg') continue;
    const cid = conv.memberIds?.[0];
    if (!cid) continue;
    if (!privateByChar.has(cid)) privateByChar.set(cid, []);
    privateByChar.get(cid).push(conv);
  }
  for (const list of privateByChar.values()) {
    list.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  }

  // Deduplicate characters by id and non-empty qibanId (prefer the entry with recent activity).
  const charById = new Map();
  const qibanOwner = new Map();
  const scoreChar = ch => {
    const threads = privateByChar.get(ch.id) || [];
    const latestTs = Number(threads[0]?.updatedAt) || 0;
    return [threads.length > 0 ? 1 : 0, Math.max(latestTs, Number(ch.updatedAt) || 0)];
  };

  for (const ch of rawChars) {
    if (!ch || !ch.id) continue;
    if (charById.has(ch.id)) continue;
    const qid = String(ch.qibanId || '').trim();
    if (qid && qibanOwner.has(qid)) {
      const prevId = qibanOwner.get(qid);
      const prevCh = charById.get(prevId);
      const [curHas, curTs] = scoreChar(ch);
      const [prevHas, prevTs] = scoreChar(prevCh);
      const mergedThreads = [...(privateByChar.get(prevId) || []), ...(privateByChar.get(ch.id) || [])]
        .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      if (curHas > prevHas || (curHas === prevHas && curTs > prevTs)) {
        charById.delete(prevId);
        charById.set(ch.id, ch);
        qibanOwner.set(qid, ch.id);
        privateByChar.set(ch.id, mergedThreads);
      } else {
        privateByChar.set(prevId, mergedThreads);
      }
      continue;
    }
    charById.set(ch.id, ch);
    if (qid) qibanOwner.set(qid, ch.id);
  }

  const charEntries = [];
  for (const ch of charById.values()) {
    const threads = privateByChar.get(ch.id) || [];
    const latest = threads[0] || null;
    const isBuiltin = ch.isBuiltinAssistant === true || ch.id === 'qiban_builtin_office_assistant';
    const mode = isBuiltin || latest?.mode === 'assistant' || (!latest && ch.mode === 'assistant') ? 'assistant' : 'companion';
    const badge = isBuiltin ? '内置办公' : (mode === 'assistant' ? '办公' : '伴侣');
    const desc = compactSnippet(ch.description) || compactSnippet((ch.tags || []).join(' · ')) || compactSnippet(ch.scenario) || compactSnippet(ch.prompt) || '点击开始对话';
    const updatedAt = Math.max(Number(latest?.updatedAt) || 0, Number(ch.updatedAt) || 0);
    const haystack = `${ch.name || ''} ${ch.description || ''} ${(ch.tags || []).join(' ')} ${badge} 办公助手`.toLowerCase();
    charEntries.push({
      kind: 'character',
      id: ch.id,
      character: ch,
      name: ch.name || '未命名角色',
      avatar: ch.avatar || latest?.avatar || '',
      description: desc,
      mode,
      isBuiltinAssistant: isBuiltin,
      badge,
      latestConvId: latest?.id || '',
      threadCount: threads.length,
      updatedAt,
      _haystack: haystack
    });
  }

  // Deduplicate groups by canonical thread root (matches adapter/session-ops.js threadOwner).
  const groupBuckets = new Map();
  for (const conv of rawConvs) {
    if (!conv || conv.type !== 'group') continue;
    const key = String(conv.qibanThreadRoot || conv.id);
    if (!groupBuckets.has(key)) groupBuckets.set(key, []);
    groupBuckets.get(key).push(conv);
  }

  const groupEntries = [];
  for (const [groupKey, list] of groupBuckets.entries()) {
    list.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
    const latest = list[0];
    const memberNames = (latest.memberIds || []).map(id => charById.get(id)?.name || rawChars.find(c => c.id === id)?.name).filter(Boolean);
    const desc = memberNames.length ? `${memberNames.length} 位成员 · ${compactSnippet(memberNames.join('、'), 40)}` : `${(latest.memberIds || []).length} 位成员`;
    const haystack = `${latest.title || ''} ${memberNames.join(' ')} 群聊 圆桌`.toLowerCase();
    groupEntries.push({
      kind: 'group',
      id: latest.id,
      groupKey,
      conversation: latest,
      name: latest.title || '圆桌群聊',
      avatar: latest.avatar || '',
      memberCount: (latest.memberIds || []).length,
      description: desc,
      badge: '群聊',
      latestConvId: latest.id,
      threadCount: list.length,
      updatedAt: Number(latest.updatedAt) || 0,
      _haystack: haystack
    });
  }

  const byRecent = (a, b) => (b.updatedAt - a.updatedAt) || a.name.localeCompare(b.name, 'zh-CN');
  charEntries.sort(byRecent);
  groupEntries.sort(byRecent);

  const q = String(searchQuery || '').trim().toLowerCase();
  const stripInternal = ({ _haystack, ...rest }) => rest;
  const characters = (q ? charEntries.filter(e => e._haystack.includes(q)) : charEntries).map(stripInternal);
  const groups = (q ? groupEntries.filter(e => e._haystack.includes(q)) : groupEntries).map(stripInternal);
  return { characters, groups, total: characters.length + groups.length };
}

export function openOrCreateCharacterConversation(store, characterId, { forceNew = false, id = undefined, ts = now() } = {}) {
  const src = store && typeof store === 'object' ? store : { characters: [], conversations: [], messages: {} };
  const char = (src.characters || []).find(c => c.id === characterId);
  if (!char) return { store: src, conversationId: '', created: false };
  const existing = (src.conversations || [])
    .filter(c => c.type === 'private' && c.mode !== 'rpg' && c.memberIds?.[0] === char.id)
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));

  if (!forceNew && existing.length) {
    const targetId = existing[0].id;
    return { store: { ...src, activeConversationId: targetId }, conversationId: targetId, created: false };
  }
  if (forceNew && existing.length) {
    const branched = createThread(src, existing[0], { ...(id ? { id } : {}), now: ts });
    return { store: branched, conversationId: branched.activeConversationId, created: true };
  }
  const baseId = `private:${char.id}`;
  const convId = (src.conversations || []).some(c => c.id === baseId) ? `private:${id || createId('t')}` : baseId;
  const conv = normalizeConversationRecord({
    id: convId, type: 'private', title: char.name, avatar: char.avatar || '',
    memberIds: [char.id], mode: char.mode === 'assistant' ? 'assistant' : 'companion', createdAt: ts, updatedAt: ts
  });
  const next = {
    ...src,
    conversations: [conv, ...(src.conversations || [])],
    messages: { ...(src.messages || {}), [conv.id]: src.messages?.[conv.id] || [] },
    activeConversationId: conv.id,
    updatedAt: ts
  };
  return { store: next, conversationId: conv.id, created: true };
}
