/* Offline end-to-end test suite for Phase 9 Wave 2 Slice 2-3C (chat-shell SQLite WAL wiring). */

import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  appendMessage,
  loadAppStore,
  normalizeAppStore,
  saveAppStore
} from '../chat-shell/js/storage.js';
import { ADVANCED_SETTINGS_KEY, SETTINGS_KEY, saveAdvancedSettings, saveSettings } from '../chat-shell/js/settings.js';
import { isChatStore404FallbackTripped } from '../chat-shell/js/chat_store_client.js';
import {
  ensureConversationLoaded,
  hydrateChatStore,
  loadEarlierMessagesForConversation
} from '../chat-shell/js/chat_store_hydrate.js';
import {
  flushChatStoreSync,
  getChatStoreSyncState,
  isChatStoreActive,
  resetChatStoreSyncForTests
} from '../chat-shell/js/chat_store_sync.js';
import {
  getConversationPagingState,
  markActiveConversationSwitch
} from '../chat-shell/js/chat_store_paging.js';
import {
  filterMirrorRemovedIds,
  mergeMirrorIds,
  shouldSkipNativePullMessage,
  shouldSkipUnloadedNativeSync
} from '../chat-shell/js/chat_store_mirror.js';
import { sliceHistoryWithSummary } from '../chat-shell/js/context_summary.js';
import { deleteMessage, deleteThread } from '../chat-shell/js/message_actions.js';
import { applyWebDavSnapshot, buildWebDavSnapshot } from '../chat-shell/js/webdav_sync.js';
import { createChatStoreUiBridge } from '../chat-shell/js/ui_chat_store.js';

let passed = 0;
async function test(name, fn) {
  resetChatStoreSyncForTests();
  await fn();
  resetChatStoreSyncForTests();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

function makeTrackedStorage(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, String(v)]));
  const writes = [];
  return {
    writes,
    getItem: k => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem: (k, v) => {
      const key = String(k);
      writes.push(key);
      map.set(key, String(v));
    },
    removeItem: k => map.delete(String(k)),
    key: i => [...map.keys()][i] ?? null,
    get length() { return map.size; },
    writeCountFor: k => writes.filter(x => x === k).length
  };
}

function makeMessages(convPrefix, count, startTs = 1_000_000) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${convPrefix}_m_${idx + 1}`,
    role: idx % 2 === 0 ? 'user' : 'assistant',
    speakerId: idx % 2 === 0 ? 'player' : 'char1',
    speakerName: idx % 2 === 0 ? '你' : '恩雅',
    text: `消息 #${idx + 1}`,
    attachments: [],
    createdAt: startTs + (idx + 1) * 1_000,
    status: 'sent',
    meta: {}
  }));
}

/**
 * In-memory mock implementing the exact frozen 2-3A / 2-3B /api/chat-store/* contract.
 */
function createMockChatStoreServer({ legacyStorage = null, initialStore = null } = {}) {
  const calls = [];
  let exists = false;
  let migrated = false;
  let sqliteAuthoritative = false;
  let version = 1;
  let activeConversationId = '';
  let updatedAt = 0;
  let extra = {};
  const characters = new Map();
  let characterOrder = [];
  const conversations = new Map();
  let conversationOrder = [];
  const messagesByConv = new Map(); // convId -> Array<{ seq, msg }>
  const lastSeqByConv = new Map();
  let faultHook = null;

  const knownRoot = new Set(['version', 'activeConversationId', 'updatedAt', 'characters', 'conversations', 'messages']);

  function importRoot(root) {
    exists = true;
    migrated = true;
    version = Number(root.version) || 1;
    activeConversationId = String(root.activeConversationId || '');
    updatedAt = Number(root.updatedAt) || Date.now();
    extra = {};
    for (const [k, v] of Object.entries(root)) {
      if (!knownRoot.has(k)) extra[k] = structuredClone(v);
    }
    characters.clear();
    characterOrder = [];
    for (const ch of root.characters || []) {
      if (!ch?.id) continue;
      characters.set(ch.id, structuredClone(ch));
      characterOrder.push(ch.id);
    }
    conversations.clear();
    conversationOrder = [];
    messagesByConv.clear();
    lastSeqByConv.clear();
    for (const conv of root.conversations || []) {
      if (!conv?.id) continue;
      conversations.set(conv.id, structuredClone(conv));
      conversationOrder.push(conv.id);
      messagesByConv.set(conv.id, []);
      lastSeqByConv.set(conv.id, 0);
    }
    for (const [cid, list] of Object.entries(root.messages || {})) {
      const rows = [];
      let seq = 0;
      for (const msg of list || []) {
        seq += 1;
        rows.push({ seq, msg: structuredClone(msg) });
      }
      messagesByConv.set(cid, rows);
      lastSeqByConv.set(cid, seq);
    }
  }

  if (initialStore) importRoot(initialStore);

  function jsonResp(status, obj) {
    const text = JSON.stringify(obj);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => JSON.parse(text),
      text: async () => text
    };
  }

  function fetchPage(convId, beforeSeq, rawLimit) {
    const limit = Math.max(1, Math.min(200, Number(rawLimit) || 50));
    const all = messagesByConv.get(convId) || [];
    const filtered = beforeSeq > 0 ? all.filter(r => r.seq < beforeSeq) : all;
    const hasMore = filtered.length > limit;
    const slice = filtered.slice(-limit);
    const oldestSeq = slice.length ? slice[0].seq : null;
    const newestSeq = slice.length ? slice[slice.length - 1].seq : null;
    return {
      ok: true,
      convId,
      messages: slice.map(r => structuredClone(r.msg)),
      oldestSeq,
      newestSeq,
      nextBeforeSeq: oldestSeq,
      hasMore,
      totalCount: all.length
    };
  }

  async function fetchImpl(url, init = {}) {
    const route = String(url || '').replace(/^\/+/, '');
    const body = init.body ? JSON.parse(String(init.body)) : {};
    const entry = { route, body: structuredClone(body) };
    calls.push(entry);

    if (typeof faultHook === 'function') {
      const injected = await faultHook(route, body, entry);
      if (injected) return injected;
    }

    if (route === 'api/chat-store/status') {
      let msgCount = 0;
      for (const rows of messagesByConv.values()) msgCount += rows.length;
      return jsonResp(200, {
        ok: true,
        ready: true,
        exists,
        schemaVersion: 1,
        migrated,
        sqliteAuthoritative,
        conversationCount: conversations.size,
        messageCount: msgCount,
        characterCount: characters.size,
        dbBytes: exists ? 65536 : 0,
        walBytes: 0,
        shmBytes: 0,
        totalBytes: exists ? 65536 : 0,
        walToDbRatio: 0
      });
    }

    if (route === 'api/chat-store/migrate') {
      const raw = legacyStorage?.getItem?.(STORAGE_KEY);
      if (!raw) {
        return jsonResp(200, {
          ok: true,
          status: 'no_source',
          sourceFound: false,
          sourceBytes: 0,
          sourceSha256: '',
          conversationCount: conversations.size,
          messageCount: 0,
          characterCount: characters.size,
          roundTripVerified: false
        });
      }
      let parsed;
      try {
        parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid root');
      } catch {
        return jsonResp(422, { ok: false, status: 'failed', error: 'corrupt legacy JSON' });
      }
      if (!sqliteAuthoritative || body.force) {
        importRoot(parsed);
      }
      let msgCount = 0;
      for (const rows of messagesByConv.values()) msgCount += rows.length;
      return jsonResp(200, {
        ok: true,
        status: 'migrated',
        sourceFound: true,
        sourceBytes: raw.length,
        sourceSha256: 'a'.repeat(64),
        conversationCount: conversations.size,
        messageCount: msgCount,
        characterCount: characters.size,
        roundTripVerified: Boolean(body.verifyRoundTrip)
      });
    }

    if (route === 'api/chat-store/bootstrap') {
      const recentLimit = Math.max(0, Math.min(500, Number(body.recentLimit ?? 60)));
      const activeOnly = Boolean(body.activeOnly);
      const convList = conversationOrder.map(id => conversations.get(id)).filter(Boolean);
      const convIndex = convList.map(c => ({
        convId: c.id,
        type: c.type || 'private',
        mode: c.mode || 'companion',
        title: c.title || '',
        unread: c.unread || 0,
        pinned: Boolean(c.pinned),
        messageCount: (messagesByConv.get(c.id) || []).length,
        lastMessageAt: (messagesByConv.get(c.id) || []).at(-1)?.msg?.createdAt || 0,
        lastSeq: lastSeqByConv.get(c.id) || 0,
        summaryUpToId: c.qibanSummaryUpToId || '',
        summaryUpdatedAt: c.qibanSummaryUpdatedAt || 0,
        updatedAt: c.updatedAt || 0
      }));
      const picked = activeConversationId || convList[0]?.id || '';
      const targetIds = Array.isArray(body.convIds) && body.convIds.length
        ? body.convIds
        : (activeOnly ? (picked ? [picked] : []) : convList.map(c => c.id));
      const messages = {};
      const messageWindows = {};
      if (recentLimit > 0) {
        for (const cid of targetIds) {
          const p = fetchPage(cid, null, recentLimit);
          messages[cid] = p.messages;
          messageWindows[cid] = {
            oldestSeq: p.oldestSeq,
            newestSeq: p.newestSeq,
            nextBeforeSeq: p.nextBeforeSeq,
            hasMore: p.hasMore,
            totalCount: p.totalCount
          };
        }
      }
      return jsonResp(200, {
        ok: true,
        schemaVersion: 1,
        migrated,
        version,
        activeConversationId,
        updatedAt,
        characters: characterOrder.map(id => structuredClone(characters.get(id))).filter(Boolean),
        conversations: structuredClone(convList),
        conversationIndex: convIndex,
        messages,
        messageWindows,
        extra: structuredClone(extra)
      });
    }

    if (route === 'api/chat-store/messages/page') {
      return jsonResp(200, fetchPage(body.convId, Number(body.beforeSeq) || 0, Number(body.limit) || 50));
    }

    if (route === 'api/chat-store/messages/upsert') {
      const convId = body.convId;
      const list = Array.isArray(body.messages) ? body.messages : (body.message ? [body.message] : []);
      if (!convId || !list.length || list.length > 64) {
        return jsonResp(400, { ok: false, error: 'messages count must be 1..64' });
      }
      exists = true;
      sqliteAuthoritative = true;
      if (!messagesByConv.has(convId)) messagesByConv.set(convId, []);
      const rows = messagesByConv.get(convId);
      let nextSeq = lastSeqByConv.get(convId) || 0;
      let inserted = 0;
      let updated = 0;
      const seqs = {};
      let maxCreated = 0;
      for (const m of list) {
        const idx = rows.findIndex(r => r.msg.id === m.id);
        maxCreated = Math.max(maxCreated, Number(m.createdAt) || 0);
        if (idx >= 0) {
          rows[idx] = { seq: rows[idx].seq, msg: structuredClone(m) };
          seqs[m.id] = rows[idx].seq;
          updated += 1;
        } else {
          nextSeq += 1;
          rows.push({ seq: nextSeq, msg: structuredClone(m) });
          seqs[m.id] = nextSeq;
          inserted += 1;
        }
      }
      lastSeqByConv.set(convId, nextSeq);
      if (body.updateConversationTimestamp !== false && conversations.has(convId)) {
        const conv = conversations.get(convId);
        if (maxCreated > (conv.updatedAt || 0)) conv.updatedAt = maxCreated;
      }
      return jsonResp(200, {
        ok: true,
        convId,
        upserted: inserted + updated,
        inserted,
        updated,
        messageCount: rows.length,
        lastSeq: nextSeq,
        seqs
      });
    }

    if (route === 'api/chat-store/messages/delete') {
      const convId = body.convId;
      exists = true;
      sqliteAuthoritative = true;
      if (body.deleteConversation) {
        const deleted = (messagesByConv.get(convId) || []).length;
        messagesByConv.delete(convId);
        conversations.delete(convId);
        conversationOrder = conversationOrder.filter(id => id !== convId);
        if (activeConversationId === convId) activeConversationId = conversationOrder[0] || '';
        return jsonResp(200, { ok: true, convId, deleted, cleared: true, conversationDeleted: true, messageCount: 0 });
      }
      if (body.clearConversation) {
        const deleted = (messagesByConv.get(convId) || []).length;
        messagesByConv.set(convId, []);
        return jsonResp(200, { ok: true, convId, deleted, cleared: true, conversationDeleted: false, messageCount: 0 });
      }
      const delSet = new Set(Array.isArray(body.msgIds) ? body.msgIds : (body.msgId ? [body.msgId] : []));
      const prev = messagesByConv.get(convId) || [];
      const kept = prev.filter(r => !delSet.has(r.msg.id));
      messagesByConv.set(convId, kept);
      return jsonResp(200, {
        ok: true,
        convId,
        deleted: prev.length - kept.length,
        cleared: false,
        conversationDeleted: false,
        messageCount: kept.length
      });
    }

    if (route === 'api/chat-store/meta/patch') {
      exists = true;
      sqliteAuthoritative = true;
      if (body.version !== undefined) version = Number(body.version) || 1;
      if (body.activeConversationId !== undefined) activeConversationId = String(body.activeConversationId || '');
      if (body.updatedAt !== undefined) updatedAt = Number(body.updatedAt) || Date.now();
      if (body.extra !== undefined) {
        extra = body.replaceExtra ? structuredClone(body.extra) : { ...extra, ...structuredClone(body.extra) };
      }
      if (Array.isArray(body.upsertCharacters)) {
        for (const ch of body.upsertCharacters) {
          characters.set(ch.id, structuredClone(ch));
          if (!characterOrder.includes(ch.id)) characterOrder.push(ch.id);
        }
      }
      if (Array.isArray(body.deleteCharacterIds)) {
        const del = new Set(body.deleteCharacterIds);
        for (const id of del) characters.delete(id);
        characterOrder = characterOrder.filter(id => !del.has(id));
      }
      if (Array.isArray(body.characterOrder)) characterOrder = [...body.characterOrder];
      if (Array.isArray(body.upsertConversations)) {
        for (const conv of body.upsertConversations) {
          conversations.set(conv.id, structuredClone(conv));
          if (!conversationOrder.includes(conv.id)) conversationOrder.push(conv.id);
          if (!messagesByConv.has(conv.id)) messagesByConv.set(conv.id, []);
        }
      }
      if (Array.isArray(body.deleteConversationIds)) {
        for (const id of body.deleteConversationIds) {
          conversations.delete(id);
          messagesByConv.delete(id);
          conversationOrder = conversationOrder.filter(cid => cid !== id);
        }
      }
      if (Array.isArray(body.conversationOrder)) conversationOrder = [...body.conversationOrder];
      return jsonResp(200, {
        ok: true,
        conversationCount: conversations.size,
        characterCount: characters.size,
        activeConversationId,
        updatedAt
      });
    }

    return jsonResp(404, { ok: false, error: 'not found' });
  }

  return {
    fetchImpl,
    calls,
    jsonResp,
    setFaultHook: fn => { faultHook = fn; },
    snapshot: () => ({
      exists,
      migrated,
      sqliteAuthoritative,
      version,
      activeConversationId,
      extra: structuredClone(extra),
      characters: characterOrder.map(id => structuredClone(characters.get(id))).filter(Boolean),
      conversations: conversationOrder.map(id => structuredClone(conversations.get(id))).filter(Boolean),
      messagesByConv: Object.fromEntries([...messagesByConv.entries()].map(([cid, rows]) => [cid, rows.map(r => structuredClone(r.msg))]))
    })
  };
}

console.log('=== Phase 9 Wave 2 Slice 2-3C: Chat-Shell SQLite WAL Wiring Suite ===');

// 1. Capability disabled -> 100% legacy localStorage, 0 /api/chat-store/* calls
await test('1. Disabled capability stays 100% on legacy localStorage with zero /api/chat-store/* calls', async () => {
  const storage = makeTrackedStorage();
  const server = createMockChatStoreServer({ legacyStorage: storage });
  const win = { QibanProfile: { capabilities: { chatMessageStore: false } } };
  const res = await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: { origin: 'http://127.0.0.1:9999', protocol: 'http:' } });
  assert.equal(res.active, false);
  assert.equal(res.mode, 'legacy');
  assert.equal(server.calls.length, 0);
  const store = saveAppStore({
    version: 1,
    characters: [{ id: 'c1', name: '恩雅' }],
    conversations: [{ id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'] }],
    messages: { 'private:c1': makeMessages('leg', 2) },
    activeConversationId: 'private:c1'
  }, storage);
  assert.equal(storage.writeCountFor(STORAGE_KEY), 1);
  assert.equal(loadAppStore(storage).messages['private:c1'].length, 2);
  assert.equal(store.activeConversationId, 'private:c1');
});

// 2. Cold boot status -> migrate -> bootstrap + historyLimit+20 + qibanSummaryUpToId backfill + zero localStorage writes
await test('2. Cold boot hydrates via status->migrate->bootstrap, covers historyLimit+20 & summary anchor, zero legacy writes', async () => {
  const legacyStore = normalizeAppStore({
    version: 1,
    customRootFlag: 'preserve-me',
    activeConversationId: 'private:c1',
    characters: [
      { id: 'c1', name: '恩雅', prompt: '温柔陪伴' },
      { id: 'c2', name: '凯茜娅', prompt: '利落干练' }
    ],
    conversations: [
      {
        id: 'private:c1',
        type: 'private',
        title: '恩雅',
        memberIds: ['c1'],
        qibanContextSummary: '两人之前一起去了咖啡馆。',
        qibanSummaryUpToId: 'a_m_80',
        qibanSummaryUpdatedAt: 2_000_000
      },
      { id: 'private:c2', type: 'private', title: '凯茜娅', memberIds: ['c2'] }
    ],
    messages: {
      'private:c1': makeMessages('a', 260),
      'private:c2': makeMessages('b', 45)
    }
  });
  const legacyRaw = JSON.stringify(legacyStore);
  const storage = makeTrackedStorage({ [STORAGE_KEY]: legacyRaw });
  saveAdvancedSettings({ historyLimit: 140 }, storage);
  const server = createMockChatStoreServer({ legacyStorage: storage });
  const win = { QibanProfile: { capabilities: { chatMessageStore: true } } };

  const res = await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: { origin: 'http://127.0.0.1:9999', protocol: 'http:' }, coalesceMs: 0 });
  assert.equal(res.active, true);
  assert.equal(res.targetWindow, 160);
  assert.equal(server.calls[0].route, 'api/chat-store/status');
  assert.equal(server.calls[1].route, 'api/chat-store/migrate');
  assert.equal(server.calls[2].route, 'api/chat-store/bootstrap');
  assert.equal(server.calls[2].body.recentLimit, 160);
  assert.equal(server.calls[2].body.activeOnly, true);
  assert.equal(server.calls[3].route, 'api/chat-store/messages/page', 'backfills older page to reach qibanSummaryUpToId anchor');

  // Legacy JSON must remain 100% untouched on disk.
  assert.equal(storage.getItem(STORAGE_KEY), legacyRaw);
  assert.equal(storage.writeCountFor(STORAGE_KEY), 0);

  const hydrated = loadAppStore(storage);
  assert.equal(hydrated.customRootFlag, 'preserve-me');
  assert.ok(hydrated.messages['private:c1'].length >= 181, 'window covers both historyLimit+20 and summary anchor a_m_80');
  assert.ok(hydrated.messages['private:c1'].some(m => m.id === 'a_m_80'), 'summary anchor present for llm_request/context_summary');
  const sliced = sliceHistoryWithSummary(hydrated.messages['private:c1'], hydrated.conversations[0], 140);
  assert.equal(sliced.active, true);
  assert.ok(sliced.compressedCount > 0, 'context summary anchor slices cleanly without breaking KV-Cache');

  // Non-active convB was NOT eagerly loaded yet.
  assert.equal(hydrated.messages['private:c2'].length, 0);
  assert.equal(getConversationPagingState('private:c2')?.hasMore, true);
  assert.equal(getConversationPagingState('private:c2')?.totalCount, 45);

  // Subsequent mutations must NEVER write fritia_next_chat_store back to localStorage, while settings still write normally.
  const withNew = appendMessage(hydrated, 'private:c1', { id: 'a_m_261', role: 'user', text: '晚上好', createdAt: 9_000_000, status: 'sent', meta: {} });
  saveAppStore(withNew, storage);
  await flushChatStoreSync();
  saveSettings({ model: 'deepseek-chat' }, storage);
  assert.equal(storage.writeCountFor(STORAGE_KEY), 0, 'zero localStorage writes for fritia_next_chat_store in SQLite mode');
  assert.equal(storage.writeCountFor(SETTINGS_KEY), 1, 'independent settings key keeps using localStorage');
  assert.equal(storage.writeCountFor(ADVANCED_SETTINGS_KEY), 1);
});

// 3. Surgical incremental write-back, single-character meta/patch, delete/clear/deleteConv, streaming typing throttle & 64-msg batching
await test('3. Incremental writes isolate convId/character, throttle typing deltas & chunk >64 messages serially', async () => {
  const initialStore = normalizeAppStore({
    version: 1,
    activeConversationId: 'private:c1',
    characters: [
      { id: 'c1', name: '恩雅', prompt: '角色一设定' },
      { id: 'c2', name: '凯茜娅', prompt: '角色二超大设定'.repeat(100) }
    ],
    conversations: [
      { id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'], updatedAt: 1_002_000 },
      { id: 'private:c2', type: 'private', title: '凯茜娅', memberIds: ['c2'], updatedAt: 1_001_000 },
      { id: 'private:c3', type: 'private', title: '分支', memberIds: ['c1'], qibanThreadRoot: 'private:c1', updatedAt: 1_000_500 }
    ],
    messages: {
      'private:c1': makeMessages('a', 2),
      'private:c2': makeMessages('b', 2),
      'private:c3': makeMessages('c', 2)
    }
  });
  const storage = makeTrackedStorage();
  const server = createMockChatStoreServer({ initialStore });
  const win = { QibanProfile: { capabilities: { chatMessageStore: true } } };
  await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: { origin: 'http://127.0.0.1:9999', protocol: 'http:' }, coalesceMs: 0, typingThrottleMs: 500 });
  server.calls.length = 0;

  // 3a. Sending 1 message triggers ONLY messages/upsert for private:c1 (no meta/patch, no other convs)
  let s = loadAppStore(storage);
  s = saveAppStore(appendMessage(s, 'private:c1', { id: 'a_m_3', role: 'user', text: '单条增量', createdAt: 1_005_000, status: 'sent', meta: {} }), storage);
  await flushChatStoreSync();
  assert.equal(server.calls.length, 1);
  assert.equal(server.calls[0].route, 'api/chat-store/messages/upsert');
  assert.equal(server.calls[0].body.convId, 'private:c1');
  assert.deepEqual(server.calls[0].body.messages.map(m => m.id), ['a_m_3']);

  // 3b. Editing 1 character triggers ONLY meta/patch with upsertCharacters=[c1] (never full characters[] or messages)
  server.calls.length = 0;
  s = loadAppStore(storage);
  s.characters = s.characters.map(c => (c.id === 'c1' ? { ...c, name: '恩雅·改' } : c));
  saveAppStore(s, storage);
  await flushChatStoreSync();
  assert.equal(server.calls.length, 1);
  assert.equal(server.calls[0].route, 'api/chat-store/meta/patch');
  assert.equal(server.calls[0].body.characters, undefined, 'must NEVER resend full characters[]');
  assert.deepEqual(server.calls[0].body.upsertCharacters.map(c => c.id), ['c1']);
  assert.equal(server.calls[0].body.upsertConversations, undefined);

  // 3c. Streaming typing placeholder writes once, rapid typing token updates are throttled, final 'sent' flushes immediately
  server.calls.length = 0;
  s = loadAppStore(storage);
  s = saveAppStore(appendMessage(s, 'private:c1', { id: 'a_typing_1', role: 'assistant', text: '', createdAt: 1_006_000, status: 'typing', meta: {} }), storage);
  await new Promise(r => setTimeout(r, 25));
  assert.equal(server.calls.length, 1, 'initial typing placeholder persists once');
  server.calls.length = 0;
  for (let i = 1; i <= 5; i++) {
    s = loadAppStore(storage);
    s.messages['private:c1'] = s.messages['private:c1'].map(m => (m.id === 'a_typing_1' ? { ...m, text: `流式片段${i}` } : m));
    saveAppStore(s, storage);
  }
  await new Promise(r => setTimeout(r, 30));
  assert.equal(server.calls.length, 0, 'intermediate SSE typing updates are throttled (0 HTTP spam)');
  s = loadAppStore(storage);
  s.messages['private:c1'] = s.messages['private:c1'].map(m => (m.id === 'a_typing_1' ? { ...m, text: '完整回复内容', status: 'sent' } : m));
  saveAppStore(s, storage);
  await flushChatStoreSync();
  assert.equal(server.calls.length, 1);
  assert.equal(server.calls[0].route, 'api/chat-store/messages/upsert');
  assert.equal(server.calls[0].body.messages[0].status, 'sent');
  assert.equal(server.calls[0].body.messages[0].text, '完整回复内容');

  // 3d. Delete single message, clear conversation, delete thread
  server.calls.length = 0;
  saveAppStore(deleteMessage(loadAppStore(storage), 'private:c1', 'a_m_3'), storage);
  await flushChatStoreSync();
  assert.equal(server.calls.length, 1);
  assert.equal(server.calls[0].route, 'api/chat-store/messages/delete');
  assert.deepEqual(server.calls[0].body.msgIds, ['a_m_3']);

  server.calls.length = 0;
  s = loadAppStore(storage);
  s.messages['private:c1'] = [];
  saveAppStore(s, storage);
  await flushChatStoreSync();
  assert.equal(server.calls.length, 1);
  assert.equal(server.calls[0].route, 'api/chat-store/messages/delete');
  assert.equal(server.calls[0].body.clearConversation, true);

  server.calls.length = 0;
  saveAppStore(deleteThread(loadAppStore(storage), 'private:c3'), storage);
  await flushChatStoreSync();
  const delConvCall = server.calls.find(c => c.route === 'api/chat-store/messages/delete');
  assert.equal(delConvCall.body.convId, 'private:c3');
  assert.equal(delConvCall.body.deleteConversation, true);

  // 3e. Batch >64 messages splits into <=64 chunks automatically
  server.calls.length = 0;
  s = loadAppStore(storage);
  s.messages['private:c1'] = makeMessages('bulk', 80, 2_000_000);
  saveAppStore(s, storage);
  await flushChatStoreSync();
  const upsertCalls = server.calls.filter(c => c.route === 'api/chat-store/messages/upsert');
  assert.equal(upsertCalls.length, 2);
  assert.equal(upsertCalls[0].body.messages.length, 64);
  assert.equal(upsertCalls[1].body.messages.length, 16);
  assert.equal(server.snapshot().messagesByConv['private:c1'].length, 80);
  assert.equal(storage.writeCountFor(STORAGE_KEY), 0);
});

// 4. On-demand switch loading, upward pagination, dedupe, hasMore=false, anti-cross-talk & scroll anchoring
await test('4. Paging prepends by beforeSeq without dupes/write-back, prevents switch cross-talk & anchors scroll', async () => {
  const initialStore = normalizeAppStore({
    version: 1,
    activeConversationId: 'private:c1',
    characters: [{ id: 'c1', name: '恩雅' }, { id: 'c2', name: '凯茜娅' }],
    conversations: [
      { id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'] },
      { id: 'private:c2', type: 'private', title: '凯茜娅', memberIds: ['c2'] }
    ],
    messages: {
      'private:c1': makeMessages('p1', 210),
      'private:c2': makeMessages('p2', 60)
    }
  });
  const storage = makeTrackedStorage();
  const server = createMockChatStoreServer({ initialStore });
  const win = { QibanProfile: { capabilities: { chatMessageStore: true } } };
  await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: { origin: 'http://127.0.0.1:9999', protocol: 'http:' }, coalesceMs: 0 });
  assert.equal(loadAppStore(storage).messages['private:c1'].length, 140);
  assert.equal(getConversationPagingState('private:c1')?.hasMore, true);
  assert.equal(getConversationPagingState('private:c1')?.nextBeforeSeq, 71);

  // Page 1 upward: 50 messages (seq 21..70)
  server.calls.length = 0;
  const p1 = await loadEarlierMessagesForConversation('private:c1', { limit: 50 });
  assert.equal(p1.ok, true);
  assert.equal(p1.addedCount, 50);
  assert.equal(p1.hasMore, true);
  assert.equal(loadAppStore(storage).messages['private:c1'][0].id, 'p1_m_21');
  assert.equal(loadAppStore(storage).messages['private:c1'].length, 190);

  // Page 2 upward: remaining 20 messages (seq 1..20) -> hasMore becomes false
  const p2 = await loadEarlierMessagesForConversation('private:c1', { limit: 50 });
  assert.equal(p2.ok, true);
  assert.equal(p2.addedCount, 20);
  assert.equal(p2.hasMore, false);
  const fullList = loadAppStore(storage).messages['private:c1'];
  assert.equal(fullList.length, 210);
  assert.equal(fullList[0].id, 'p1_m_1');
  assert.equal(new Set(fullList.map(m => m.id)).size, 210, 'strictly deduplicated by id');

  // Absorbed older messages MUST NOT trigger any write-back to SQLite
  await flushChatStoreSync();
  assert.equal(server.calls.filter(c => c.route === 'api/chat-store/messages/upsert').length, 0);

  // Anti-cross-talk (防串台): delayed load for conv2 while user switches back to conv1
  let releaseConv2 = null;
  server.setFaultHook(async route => {
    if (route === 'api/chat-store/messages/page') {
      await new Promise(resolve => { releaseConv2 = resolve; });
    }
    return null;
  });
  const sw1 = markActiveConversationSwitch('private:c2');
  const pendingLoad = ensureConversationLoaded('private:c2', { expectedEpoch: sw1.epoch });
  // Wait a microtask for request to pause, then switch away to conv1
  await new Promise(r => setTimeout(r, 10));
  markActiveConversationSwitch('private:c1');
  releaseConv2();
  const staleRes = await pendingLoad;
  assert.equal(staleRes.ok, true);
  assert.equal(staleRes.staleEpoch, true, 'detects stale switch epoch to prevent cross-talk');
  assert.equal(loadAppStore(storage).messages['private:c2'].length, 60, 'still caches conv2 data safely');
  server.setFaultHook(null);

  // Verify UI bridge scroll-position anchoring compensation logic
  const initialStore2 = normalizeAppStore({
    version: 1,
    activeConversationId: 'private:c1',
    characters: [{ id: 'c1', name: '恩雅' }],
    conversations: [{ id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'] }],
    messages: { 'private:c1': makeMessages('sc', 190) }
  });
  resetChatStoreSyncForTests();
  const server2 = createMockChatStoreServer({ initialStore: initialStore2 });
  await hydrateChatStore({ storage, fetchImpl: server2.fetchImpl, win, locationObj: { origin: 'http://127.0.0.1:9999', protocol: 'http:' }, coalesceMs: 0 });
  let uiStore = loadAppStore(storage);
  const mockListEl = {
    scrollHeight: 1200,
    scrollTop: 40,
    clientHeight: 600,
    innerHTML: '',
    _renderMeta: null,
    querySelector: () => null,
    querySelectorAll: () => [],
    appendChild: () => { mockListEl.scrollHeight = 2000; }
  };
  // Note: ui_messages uses document.createElement when rendering full DOM; verify epoch/bridge gating without DOM
  let toastMsg = '';
  const bridge = createChatStoreUiBridge({
    getStore: () => uiStore,
    setStore: next => { uiStore = next; },
    getListEl: () => null,
    activeConv: () => uiStore.conversations[0],
    convChar: () => uiStore.characters[0],
    hydrateMedia: () => {},
    flushPendingDrawerSave: () => {},
    renderAll: () => {},
    showToast: m => { toastMsg = m; }
  });
  markActiveConversationSwitch('private:c1');
  const loadedMore = await bridge.onLoadEarlier('private:c1');
  assert.equal(loadedMore, true);
  assert.equal(uiStore.messages['private:c1'].length, 190);
  assert.equal(toastMsg, '');
});

// 5. 404 vs 503 / 500 / 413 / 422 fault tolerance
await test('5. 404 falls back to localStorage; 503/500/413 never trip 404 or touch localStorage and retry cleanly; 422 preserves legacy JSON', async () => {
  const win = { QibanProfile: { capabilities: { chatMessageStore: true } } };
  const loc = { origin: 'http://127.0.0.1:9999', protocol: 'http:' };

  // 5a. Cold-boot 404 trips circuit breaker and falls back to legacy localStorage
  const st404 = makeTrackedStorage();
  const srv404 = createMockChatStoreServer();
  srv404.setFaultHook(async () => srv404.jsonResp(404, { ok: false, error: 'unknown route' }));
  const r404 = await hydrateChatStore({ storage: st404, fetchImpl: srv404.fetchImpl, win, locationObj: loc });
  assert.equal(r404.active, false);
  assert.equal(r404.mode, 'legacy');
  assert.equal(r404.reason, 'http_404');
  assert.equal(isChatStore404FallbackTripped(loc), true);
  saveAppStore({ version: 1, characters: [], conversations: [], messages: {}, activeConversationId: '' }, st404);
  assert.equal(st404.writeCountFor(STORAGE_KEY), 1, '404 fallback restores legacy localStorage writes');

  // 5b. Runtime 503, 500, 413 keep memory + dirty queue, emit notice, NEVER trip 404 or write localStorage, then recover
  resetChatStoreSyncForTests();
  const stErr = makeTrackedStorage();
  const srvErr = createMockChatStoreServer({
    initialStore: normalizeAppStore({
      version: 1,
      activeConversationId: 'private:c1',
      characters: [{ id: 'c1', name: '恩雅' }],
      conversations: [{ id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'] }],
      messages: { 'private:c1': makeMessages('e', 1) }
    })
  });
  const notices = [];
  await hydrateChatStore({ storage: stErr, fetchImpl: srvErr.fetchImpl, win, locationObj: loc, coalesceMs: 0, onNotice: m => notices.push(m) });

  for (const code of [503, 500, 413]) {
    srvErr.setFaultHook(async route => (route === 'api/chat-store/messages/upsert' ? srvErr.jsonResp(code, { ok: false, error: `err ${code}` }) : null));
    const cur = loadAppStore(stErr);
    saveAppStore(appendMessage(cur, 'private:c1', { id: `e_fail_${code}`, role: 'user', text: `测试 ${code}`, createdAt: 2_000_000 + code, status: 'sent', meta: {} }), stErr);
    const fl = await flushChatStoreSync();
    assert.equal(fl.ok, false);
    assert.equal(fl.dirty, true, `HTTP ${code} retains dirty queue`);
    assert.equal(fl.lastError?.status, code);
    assert.equal(isChatStoreActive(), true, `HTTP ${code} MUST NOT disable SQLite mode`);
    assert.equal(isChatStore404FallbackTripped(loc), false, `HTTP ${code} MUST NOT trip 404 fallback`);
    assert.equal(stErr.writeCountFor(STORAGE_KEY), 0, `HTTP ${code} MUST NOT write back to localStorage`);
    assert.ok(loadAppStore(stErr).messages['private:c1'].some(m => m.id === `e_fail_${code}`), 'memory state stays intact');
  }
  assert.ok(notices.length >= 1, 'emits non-blocking lightweight notice');

  // Recover backend -> single flush commits all 3 queued messages cleanly
  srvErr.setFaultHook(null);
  const rec = await flushChatStoreSync();
  assert.equal(rec.ok, true);
  assert.equal(rec.dirty, false);
  assert.equal(rec.lastError, null);
  assert.equal(srvErr.snapshot().messagesByConv['private:c1'].length, 4);
  assert.equal(stErr.writeCountFor(STORAGE_KEY), 0);

  // 5c. Cold-boot 422 on corrupt legacy JSON must NOT delete or overwrite old JSON
  resetChatStoreSyncForTests();
  const corruptRaw = '{bad json truncated';
  const st422 = makeTrackedStorage({ [STORAGE_KEY]: corruptRaw });
  const srv422 = createMockChatStoreServer({ legacyStorage: st422 });
  const r422 = await hydrateChatStore({ storage: st422, fetchImpl: srv422.fetchImpl, win, locationObj: loc });
  assert.equal(r422.active, false);
  assert.equal(r422.mode, 'degraded');
  assert.equal(r422.status, 422);
  assert.equal(isChatStore404FallbackTripped(loc), false);
  saveAppStore({ version: 1, characters: [], conversations: [], messages: {}, activeConversationId: '' }, st422);
  assert.equal(st422.getItem(STORAGE_KEY), corruptRaw, '422 degraded mode preserves legacy JSON untouched');
  assert.equal(st422.writeCountFor(STORAGE_KEY), 0);
});

// 6. Bulk overwrite restore (WebDAV / .qchat / reset) + mirror safety for unloaded older pages
await test('6. Bulk overwrite clears old unloaded SQLite buckets, syncs replacement cleanly & guards native mirrors', async () => {
  const initialStore = normalizeAppStore({
    version: 1,
    customRootFlag: 'old-flag',
    activeConversationId: 'private:c1',
    characters: [{ id: 'c1', name: '旧一' }, { id: 'c2', name: '旧二' }],
    conversations: [
      { id: 'private:c1', type: 'private', title: '旧一', memberIds: ['c1'] },
      { id: 'private:c2', type: 'private', title: '旧二', memberIds: ['c2'] }
    ],
    messages: {
      'private:c1': makeMessages('old1', 180),
      'private:c2': makeMessages('old2', 30)
    }
  });
  const storage = makeTrackedStorage();
  const server = createMockChatStoreServer({ initialStore });
  const win = { QibanProfile: { capabilities: { chatMessageStore: true } } };
  await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: { origin: 'http://127.0.0.1:9999', protocol: 'http:' }, coalesceMs: 0 });

  // Mirror safety check while conv1 has unloaded history (140 of 180 loaded) and conv2 is unloaded (0 of 30)
  assert.equal(shouldSkipUnloadedNativeSync('private:c2', []), true);
  assert.equal(shouldSkipUnloadedNativeSync('private:c1', loadAppStore(storage).messages['private:c1']), false);
  const keptRemoved = filterMirrorRemovedIds('private:c1', { ids: ['old1_m_1', 'old1_m_2', 'old1_m_180'] }, new Set(['old1_m_180']));
  assert.deepEqual(keptRemoved, [], 'unloaded older mirror IDs are NEVER treated as deleted');
  const mergedMirror = mergeMirrorIds('private:c1', ['old1_m_1', 'old1_m_2'], [{ id: 'old1_m_180' }], []);
  assert.deepEqual(mergedMirror, ['old1_m_1', 'old1_m_2', 'old1_m_180']);
  assert.equal(shouldSkipNativePullMessage('private:c1', { id: 'old1_m_1', createdAt: 1_001_000 }, loadAppStore(storage).messages['private:c1'], { ids: ['old1_m_1'] }), true);

  // Verify buildWebDavSnapshot reads live SQLite store even with empty localStorage
  const liveSnap = buildWebDavSnapshot(storage);
  assert.equal(liveSnap.data[STORAGE_KEY].characters.length, 2);

  // Apply WebDAV overwrite snapshot replacing conv1 (70 brand-new msgs), deleting conv2, adding conv3 (5 msgs)
  server.calls.length = 0;
  const replacementSnap = {
    format: 'qiban-webdav-sync',
    schemaVersion: 1,
    exportedAt: Date.now(),
    data: {
      [STORAGE_KEY]: {
        version: 1,
        customRootFlag: 'new-flag',
        activeConversationId: 'private:c3',
        characters: [{ id: 'c3', name: '新角色' }],
        conversations: [
          { id: 'private:c1', type: 'private', title: '重建一', memberIds: ['c3'] },
          { id: 'private:c3', type: 'private', title: '新三', memberIds: ['c3'] }
        ],
        messages: {
          'private:c1': makeMessages('rep1', 70, 5_000_000),
          'private:c3': makeMessages('rep3', 5, 6_000_000)
        }
      }
    }
  };
  applyWebDavSnapshot(replacementSnap, { mode: 'overwrite', storage });
  const flushRes = await flushChatStoreSync();
  assert.equal(flushRes.ok, true);
  assert.equal(flushRes.dirty, false);
  assert.equal(getChatStoreSyncState().pendingClearCount, 0);
  assert.equal(storage.writeCountFor(STORAGE_KEY), 0, 'overwrite restore syncs to SQLite without writing legacy localStorage');

  const snap = server.snapshot();
  assert.equal(snap.activeConversationId, 'private:c3');
  assert.equal(snap.extra.customRootFlag, 'new-flag');
  assert.deepEqual(snap.characters.map(c => c.id), ['c3']);
  assert.deepEqual(snap.conversations.map(c => c.id), ['private:c1', 'private:c3']);
  assert.equal(snap.messagesByConv['private:c2'], undefined, 'old conv2 deleted from SQLite');
  assert.equal(snap.messagesByConv['private:c1'].length, 70, 'old 180 msgs cleared before upserting 70 replacement msgs');
  assert.equal(snap.messagesByConv['private:c1'][0].id, 'rep1_m_1');
  assert.equal(snap.messagesByConv['private:c3'].length, 5);
});

// 7. historyLimit=240 (>200 server page cap) auto-backfills to 260 + multi-char >384KiB meta/patch chunking
await test('7. historyLimit=240 backfills across 200-row server page cap & large multi-character meta/patch auto-chunks <=384KiB', async () => {
  const initialStore = normalizeAppStore({
    version: 1,
    activeConversationId: 'private:c1',
    characters: [{ id: 'c1', name: '恩雅' }],
    conversations: [{ id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'] }],
    messages: { 'private:c1': makeMessages('hw', 310) }
  });
  const storage = makeTrackedStorage();
  saveAdvancedSettings({ historyLimit: 240 }, storage);
  const server = createMockChatStoreServer({ initialStore });
  const win = { QibanProfile: { capabilities: { chatMessageStore: true } } };
  const loc = { origin: 'http://127.0.0.1:9999', protocol: 'http:' };

  const boot = await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: loc, coalesceMs: 0 });
  assert.equal(boot.active, true);
  assert.equal(boot.targetWindow, 260);
  assert.equal(loadAppStore(storage).messages['private:c1'].length, 260, 'automatically pages beyond 200-row server cap to cover 260');

  // Add 2 large characters (~240 KB each -> combined ~480 KB > 384 KiB safe batch budget)
  server.calls.length = 0;
  const cur = loadAppStore(storage);
  cur.characters.push(
    { id: 'big1', name: '长设定一', prompt: 'A'.repeat(240_000), updatedAt: 10 },
    { id: 'big2', name: '长设定二', prompt: 'B'.repeat(240_000), updatedAt: 20 }
  );
  saveAppStore(cur, storage);
  await flushChatStoreSync();
  const metaCalls = server.calls.filter(c => c.route === 'api/chat-store/meta/patch');
  assert.ok(metaCalls.length >= 2, 'splits >384 KiB multi-character meta/patch into safe chunks');
  for (const call of metaCalls) {
    assert.ok(Buffer.byteLength(JSON.stringify(call.body), 'utf8') < 512 * 1024, 'each chunk stays safely under 512 KiB');
  }
  assert.equal(server.snapshot().characters.length, 3);
});

// 8. Cold-boot 503 & network errors never trip 404 fallback or pollute localStorage, and recover cleanly
await test('8. Cold-boot transient 503 / network error avoids 404 fallback and recovers cleanly on retry', async () => {
  const legacyRaw = JSON.stringify(normalizeAppStore({
    version: 1,
    activeConversationId: 'private:c1',
    characters: [{ id: 'c1', name: '恩雅' }],
    conversations: [{ id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'] }],
    messages: { 'private:c1': makeMessages('t503', 3) }
  }));
  const storage = makeTrackedStorage({ [STORAGE_KEY]: legacyRaw });
  const server = createMockChatStoreServer({ legacyStorage: storage });
  const win = { QibanProfile: { capabilities: { chatMessageStore: true } } };
  const loc = { origin: 'http://127.0.0.1:9999', protocol: 'http:' };

  // Inject persistent 503 during initial cold boot
  server.setFaultHook(async () => server.jsonResp(503, { ok: false, error: 'chat message store closed' }));
  const r503 = await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: loc, retryDelayMs: 0 });
  assert.equal(r503.active, false);
  assert.equal(r503.mode, 'degraded');
  assert.equal(r503.fallbackToLegacy, false);
  assert.equal(isChatStore404FallbackTripped(loc), false, '503 MUST NOT trip 404 circuit breaker');
  saveAppStore(appendMessage(loadAppStore(storage), 'private:c1', { id: 'mem_only_1', role: 'user', text: '暂存内存', createdAt: 9_999, status: 'sent', meta: {} }), storage);
  assert.equal(storage.writeCountFor(STORAGE_KEY), 0, 'degraded guard blocks writes to legacy localStorage');
  assert.equal(storage.getItem(STORAGE_KEY), legacyRaw, 'legacy JSON untouched');

  // Backend recovers -> subsequent hydrateChatStore succeeds without hitting 404 fallback
  server.setFaultHook(null);
  const ok = await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: loc, retryDelayMs: 0, coalesceMs: 0 });
  assert.equal(ok.active, true);
  assert.equal(ok.mode, 'sqlite');
  assert.equal(loadAppStore(storage).messages['private:c1'].length, 3);
});

// 9. UI scroll anchoring compensation keeps scrollTop locked to the same bubble after prepending older page
await test('9. Scroll-up pagination preserves exact scrollTop anchor compensation via ui_chat_store + ui_messages', async () => {
  const initialStore = normalizeAppStore({
    version: 1,
    activeConversationId: 'private:c1',
    characters: [{ id: 'c1', name: '恩雅' }],
    conversations: [{ id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'] }],
    messages: { 'private:c1': makeMessages('sa', 190) }
  });
  const storage = makeTrackedStorage();
  const server = createMockChatStoreServer({ initialStore });
  const win = { QibanProfile: { capabilities: { chatMessageStore: true } } };
  const loc = { origin: 'http://127.0.0.1:9999', protocol: 'http:' };
  await hydrateChatStore({ storage, fetchImpl: server.fetchImpl, win, locationObj: loc, coalesceMs: 0 });

  // Minimal DOM mock to run real renderMessageList + renderEarlierWithScrollAnchor scroll math
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const makeNode = tag => ({
    tagName: String(tag || 'DIV').toUpperCase(),
    className: '',
    dataset: {},
    style: {},
    children: [],
    textContent: '',
    _html: '',
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = String(v || ''); this.children = []; },
    appendChild(child) {
      if (child?.tagName === '#FRAGMENT') this.children.push(...child.children);
      else this.children.push(child);
      return child;
    },
    append(...nodes) { for (const n of nodes) this.appendChild(n); },
    setAttribute() {},
    querySelector: () => null,
    querySelectorAll: () => []
  });
  globalThis.window = win;
  globalThis.document = {
    createElement: tag => makeNode(tag),
    createDocumentFragment: () => makeNode('#FRAGMENT')
  };
  try {
    let uiStore = loadAppStore(storage);
    const listEl = makeNode('DIV');
    listEl.clientHeight = 600;
    listEl.scrollTop = 55;
    Object.defineProperty(listEl, 'scrollHeight', {
      get() { return this.children.length * 40; }
    });
    // Initial render shows 50 messages -> scrollHeight = 51 * 40 = 2040 (btn + 50 rows)
    const bridge = createChatStoreUiBridge({
      getStore: () => uiStore,
      setStore: next => { uiStore = next; },
      getListEl: () => listEl,
      activeConv: () => uiStore.conversations[0],
      convChar: () => uiStore.characters[0],
      hydrateMedia: () => {},
      flushPendingDrawerSave: () => {},
      renderAll: () => {},
      showToast: () => {}
    });
    // Seed initial height before upward load
    listEl.children = new Array(51).fill(0);
    const heightBefore = listEl.scrollHeight; // 2040
    listEl.scrollTop = 55;
    markActiveConversationSwitch('private:c1');
    const didLoad = await bridge.onLoadEarlier('private:c1');
    assert.equal(didLoad, true);
    const heightAfter = listEl.scrollHeight;
    assert.ok(heightAfter > heightBefore, 'prepended messages increase scrollHeight');
    assert.equal(listEl.scrollTop, 55 + (heightAfter - heightBefore), 'scrollTop compensated by exact scrollHeight delta');
  } finally {
    globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

console.log(`\nALL ${passed}/${passed} Phase 9 Wave 2 Slice 2-3C chat-store tests passed!`);
