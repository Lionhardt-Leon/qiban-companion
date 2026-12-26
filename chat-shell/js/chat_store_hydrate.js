/* Cold-boot SQLite hydration, on-demand conversation loading & upward page fetching (zero DOM). */

import { normalizeAppStore } from './storage.js';
import { getAdvancedSettings } from './settings.js';
import {
  bootstrapChatStore,
  fetchChatStoreStatus,
  isChatMessageStoreEnabled,
  isChatStore404FallbackTripped,
  migrateChatStore
} from './chat_store_client.js';
import {
  DEFAULT_PAGE_SIZE,
  computeInitialWindowTarget,
  ensureWindowCoversTargetAndSummary,
  getConversationPagingState,
  initPagingFromBootstrap,
  isConversationEpochCurrent,
  loadMessagesPageForConv
} from './chat_store_paging.js';
import {
  activateDegradedNoWriteGuard,
  activateSqliteChatStore,
  applyPrependedPageToStore,
  configureChatStoreRuntime,
  deactivateChatStoreToLegacy,
  emitChatStoreNotice,
  formatChatStoreErrorNotice,
  getChatStoreRuntimeContext,
  getDesiredChatStoreSnapshot,
  isChatStoreActive
} from './chat_store_sync.js';

function buildStoreFromBootstrap(data = {}) {
  const extra = data?.extra && typeof data.extra === 'object' && !Array.isArray(data.extra) ? data.extra : {};
  const conversations = Array.isArray(data?.conversations) ? data.conversations : [];
  const rawMessages = data?.messages && typeof data.messages === 'object' ? data.messages : {};
  const messages = {};
  for (const conv of conversations) {
    if (conv?.id) messages[conv.id] = Array.isArray(rawMessages[conv.id]) ? rawMessages[conv.id] : [];
  }
  for (const [cid, list] of Object.entries(rawMessages)) {
    if (Array.isArray(list)) messages[cid] = list;
  }
  return normalizeAppStore({
    ...extra,
    version: Number(data?.version) || 1,
    activeConversationId: String(data?.activeConversationId || ''),
    updatedAt: Number(data?.updatedAt) || Date.now(),
    characters: Array.isArray(data?.characters) ? data.characters : [],
    conversations,
    messages
  });
}

export async function hydrateChatStore({
  storage = globalThis.localStorage,
  fetchImpl = globalThis.fetch,
  win = globalThis.window,
  locationObj = globalThis.location,
  coalesceMs = 16,
  typingThrottleMs = 1_000,
  retryDelayMs = 120,
  onNotice = null
} = {}) {
  configureChatStoreRuntime({ fetchImpl, win, locationObj, coalesceMs, typingThrottleMs, onNotice });

  if (!isChatMessageStoreEnabled(win) || isChatStore404FallbackTripped(locationObj)) {
    deactivateChatStoreToLegacy();
    return { active: false, mode: 'legacy', reason: 'capability_disabled' };
  }

  const callOpts = { fetchImpl, win, locationObj };
  let statusRes = await fetchChatStoreStatus(callOpts);
  if (!statusRes.ok && statusRes.retryable && retryDelayMs >= 0) {
    if (retryDelayMs > 0) await new Promise(r => setTimeout(r, retryDelayMs));
    statusRes = await fetchChatStoreStatus(callOpts);
  }
  if (!statusRes.ok) {
    if (statusRes.fallbackToLegacy) {
      deactivateChatStoreToLegacy();
      return { active: false, mode: 'legacy', reason: 'http_404', status: 404 };
    }
    activateDegradedNoWriteGuard(storage, { status: statusRes.status, kind: statusRes.kind, error: statusRes.error });
    emitChatStoreNotice('消息存储服务暂未就绪，已保护原存档');
    return { active: false, mode: 'degraded', fallbackToLegacy: false, status: statusRes.status, error: statusRes.error };
  }

  const statusData = statusRes.data || {};
  let migrateInfo = null;
  if (!statusData.exists || (!statusData.migrated && statusData.sqliteAuthoritative !== true)) {
    const migRes = await migrateChatStore({ force: false, verifyRoundTrip: false }, callOpts);
    if (!migRes.ok) {
      if (migRes.fallbackToLegacy) {
        deactivateChatStoreToLegacy();
        return { active: false, mode: 'legacy', reason: 'http_404', status: 404 };
      }
      emitChatStoreNotice('历史消息无损迁移暂未完成，已保留旧存档未做修改');
      const hasExistingSqlite = Boolean(statusData.exists && ((statusData.conversationCount || 0) > 0 || (statusData.messageCount || 0) > 0));
      if (!hasExistingSqlite) {
        activateDegradedNoWriteGuard(storage, { status: migRes.status, kind: migRes.kind, error: migRes.error });
        return { active: false, mode: 'degraded', fallbackToLegacy: false, status: migRes.status, error: migRes.error };
      }
    } else {
      migrateInfo = migRes.data;
    }
  }

  const historyLimit = getAdvancedSettings(storage).historyLimit;
  const targetWindow = computeInitialWindowTarget(historyLimit);
  const bootRes = await bootstrapChatStore({ recentLimit: targetWindow, activeOnly: true }, callOpts);
  if (!bootRes.ok) {
    if (bootRes.fallbackToLegacy) {
      deactivateChatStoreToLegacy();
      return { active: false, mode: 'legacy', reason: 'http_404', status: 404 };
    }
    activateDegradedNoWriteGuard(storage, { status: bootRes.status, kind: bootRes.kind, error: bootRes.error });
    emitChatStoreNotice('消息存储冷启读取失败，已保护原存档');
    return { active: false, mode: 'degraded', fallbackToLegacy: false, status: bootRes.status, error: bootRes.error };
  }

  const store = buildStoreFromBootstrap(bootRes.data);
  initPagingFromBootstrap(bootRes.data, store);
  activateSqliteChatStore(store, storage);

  const activeId = store.activeConversationId || store.conversations[0]?.id || '';
  if (activeId) {
    await ensureWindowCoversTargetAndSummary({
      convId: activeId,
      targetWindow,
      getConversation: cid => (getDesiredChatStoreSnapshot()?.conversations || []).find(c => c.id === cid) || null,
      getMessages: cid => {
        const snap = getDesiredChatStoreSnapshot();
        return Array.isArray(snap?.messages?.[cid]) ? snap.messages[cid] : [];
      },
      applyPage: applyPrependedPageToStore,
      fetchImpl,
      win,
      locationObj,
      onError: errRes => emitChatStoreNotice(formatChatStoreErrorNotice(errRes))
    });
  }
  return { active: true, mode: 'sqlite', store: getDesiredChatStoreSnapshot(), targetWindow, migrated: migrateInfo };
}

export async function ensureConversationLoaded(convId, { expectedEpoch = null } = {}) {
  const snap = getDesiredChatStoreSnapshot();
  if (!isChatStoreActive() || !convId || !snap) {
    return { ok: true, addedCount: 0, staleEpoch: false, store: snap };
  }
  const ctx = getChatStoreRuntimeContext();
  const targetWindow = computeInitialWindowTarget(getAdvancedSettings(ctx.storage).historyLimit);
  const res = await ensureWindowCoversTargetAndSummary({
    convId,
    targetWindow,
    getConversation: cid => (getDesiredChatStoreSnapshot()?.conversations || []).find(c => c.id === cid) || null,
    getMessages: cid => {
      const cur = getDesiredChatStoreSnapshot();
      return Array.isArray(cur?.messages?.[cid]) ? cur.messages[cid] : [];
    },
    applyPage: applyPrependedPageToStore,
    fetchImpl: ctx.fetchImpl,
    win: ctx.win,
    locationObj: ctx.locationObj,
    onError: errRes => emitChatStoreNotice(formatChatStoreErrorNotice(errRes))
  });
  return {
    ...res,
    staleEpoch: expectedEpoch != null && !isConversationEpochCurrent(convId, expectedEpoch),
    store: getDesiredChatStoreSnapshot()
  };
}

export async function loadEarlierMessagesForConversation(convId, { limit = DEFAULT_PAGE_SIZE, expectedEpoch = null } = {}) {
  const snap = getDesiredChatStoreSnapshot();
  if (!isChatStoreActive() || !convId || !snap) {
    return { ok: true, addedCount: 0, hasMore: false, staleEpoch: false, store: snap };
  }
  const cursor = getConversationPagingState(convId);
  if (!cursor?.hasMore) {
    return { ok: true, addedCount: 0, hasMore: false, totalCount: cursor?.totalCount || 0, staleEpoch: false, store: snap };
  }
  const ctx = getChatStoreRuntimeContext();
  const res = await loadMessagesPageForConv({
    convId,
    beforeSeq: cursor.nextBeforeSeq,
    limit,
    applyPage: applyPrependedPageToStore,
    fetchImpl: ctx.fetchImpl,
    win: ctx.win,
    locationObj: ctx.locationObj,
    onError: errRes => emitChatStoreNotice(formatChatStoreErrorNotice(errRes))
  });
  return {
    ...res,
    staleEpoch: expectedEpoch != null && !isConversationEpochCurrent(convId, expectedEpoch),
    store: getDesiredChatStoreSnapshot()
  };
}
