/* Per-conversation pagination cursors, deduplicated prepending & anti-cross-talk epochs (zero DOM). */

import { fetchChatStoreMessagesPage } from './chat_store_client.js';

export const DEFAULT_PAGE_SIZE = 50;
export const SUMMARY_ANCHOR_SAFETY_CAP = 400;
export const MAX_INITIAL_WINDOW = 500;
export const MAX_SERVER_PAGE_LIMIT = 200;

const windowsByConv = new Map();
const inFlightLoads = new Map();
let activeConvEpoch = 0;
let activeConvId = '';

export function computeInitialWindowTarget(historyLimit = 80) {
  const limit = Number.isFinite(Number(historyLimit)) ? Math.max(4, Math.floor(Number(historyLimit))) : 80;
  return Math.min(MAX_INITIAL_WINDOW, Math.max(limit + 20, 140));
}

export function resetPagingState() {
  windowsByConv.clear();
  inFlightLoads.clear();
  activeConvEpoch = 0;
  activeConvId = '';
}

function makeCursor(raw = {}) {
  const toSeq = v => (Number.isFinite(Number(v)) && v !== null ? Number(v) : null);
  return {
    oldestSeq: toSeq(raw.oldestSeq),
    newestSeq: toSeq(raw.newestSeq),
    nextBeforeSeq: toSeq(raw.nextBeforeSeq),
    hasMore: Boolean(raw.hasMore),
    totalCount: Math.max(0, Math.floor(Number(raw.totalCount) || 0)),
    loaded: raw.loaded !== false,
    loading: Boolean(raw.loading)
  };
}

export function initPagingFromBootstrap(bootstrapData = {}, store = {}) {
  windowsByConv.clear();
  inFlightLoads.clear();
  const winMap = bootstrapData?.messageWindows && typeof bootstrapData.messageWindows === 'object'
    ? bootstrapData.messageWindows
    : {};
  const indexRows = Array.isArray(bootstrapData?.conversationIndex) ? bootstrapData.conversationIndex : [];
  const countByConv = new Map();
  for (const row of indexRows) {
    if (row?.convId) {
      countByConv.set(row.convId, Math.max(0, Math.floor(Number(row.messageCount) || 0)));
    }
  }
  const allConvIds = new Set([
    ...(Array.isArray(store?.conversations) ? store.conversations.map(c => c.id).filter(Boolean) : []),
    ...Object.keys(winMap),
    ...countByConv.keys()
  ]);
  for (const cid of allConvIds) {
    if (Object.prototype.hasOwnProperty.call(winMap, cid) && winMap[cid]) {
      windowsByConv.set(cid, makeCursor({ ...winMap[cid], loaded: true, loading: false }));
    } else {
      const totalCount = countByConv.get(cid) ?? (Array.isArray(store?.messages?.[cid]) ? store.messages[cid].length : 0);
      windowsByConv.set(cid, makeCursor({
        oldestSeq: null,
        newestSeq: null,
        nextBeforeSeq: null,
        hasMore: totalCount > 0,
        totalCount,
        loaded: totalCount === 0,
        loading: false
      }));
    }
  }
  activeConvId = String(store?.activeConversationId || '');
  activeConvEpoch += 1;
}

export function getConversationPagingState(convId) {
  if (!convId) return null;
  const cur = windowsByConv.get(convId);
  return cur ? { ...cur } : null;
}

export function hasUnloadedHistory(convId) {
  return Boolean(convId && windowsByConv.get(convId)?.hasMore);
}

export function isConversationLoaded(convId) {
  const cur = windowsByConv.get(convId);
  return !cur || cur.loaded !== false;
}

export function needsInitialConversationLoad(convId, store = null) {
  if (!convId) return false;
  const cur = windowsByConv.get(convId);
  if (!cur || !cur.hasMore) return false;
  const localCount = Array.isArray(store?.messages?.[convId]) ? store.messages[convId].length : 0;
  return !cur.loaded || localCount === 0;
}

export function markActiveConversationSwitch(convId = '') {
  activeConvEpoch += 1;
  activeConvId = String(convId || '');
  return { epoch: activeConvEpoch, convId: activeConvId };
}

export function getActiveConversationEpoch() {
  return { epoch: activeConvEpoch, convId: activeConvId };
}

export function isConversationEpochCurrent(convId, epoch) {
  return epoch === activeConvEpoch && String(convId || '') === activeConvId;
}

export function noteUpsertPagingResult(convId, result = {}) {
  if (!convId) return;
  const prev = windowsByConv.get(convId) || makeCursor({ loaded: true });
  const seqVals = Object.values(result?.seqs || {}).map(Number).filter(n => Number.isFinite(n) && n > 0);
  const minSeq = seqVals.length ? Math.min(...seqVals) : null;
  const lastSeq = Number.isFinite(Number(result?.lastSeq)) && Number(result.lastSeq) > 0 ? Number(result.lastSeq) : null;
  const nextOldest = prev.oldestSeq != null ? prev.oldestSeq : minSeq;
  const nextNewest = lastSeq != null ? Math.max(prev.newestSeq || 0, lastSeq) : prev.newestSeq;
  const nextTotal = Number.isFinite(Number(result?.messageCount))
    ? Math.max(0, Math.floor(Number(result.messageCount)))
    : prev.totalCount;
  windowsByConv.set(convId, {
    ...prev,
    oldestSeq: nextOldest,
    newestSeq: nextNewest,
    nextBeforeSeq: prev.nextBeforeSeq != null ? prev.nextBeforeSeq : nextOldest,
    totalCount: nextTotal,
    loaded: true
  });
}

export function noteDeletePagingResult(convId, result = {}, { clearConversation = false, deleteConversation = false } = {}) {
  if (!convId) return;
  if (deleteConversation) {
    windowsByConv.delete(convId);
    return;
  }
  if (clearConversation) {
    windowsByConv.set(convId, makeCursor({ hasMore: false, totalCount: 0, loaded: true, loading: false }));
    return;
  }
  const prev = windowsByConv.get(convId);
  if (!prev) return;
  const nextTotal = Number.isFinite(Number(result?.messageCount))
    ? Math.max(0, Math.floor(Number(result.messageCount)))
    : Math.max(0, prev.totalCount - (Number(result?.deleted) || 0));
  windowsByConv.set(convId, { ...prev, totalCount: nextTotal, hasMore: nextTotal > 0 ? prev.hasMore : false });
}

export function mergePrependedMessages(existing = [], incoming = []) {
  const base = Array.isArray(existing) ? existing : [];
  const existingIds = new Set(base.map(m => m?.id).filter(Boolean));
  const seenIncoming = new Set();
  const addedMessages = [];
  for (const msg of Array.isArray(incoming) ? incoming : []) {
    if (!msg?.id || existingIds.has(msg.id) || seenIncoming.has(msg.id)) continue;
    seenIncoming.add(msg.id);
    addedMessages.push(msg);
  }
  return {
    merged: addedMessages.length ? [...addedMessages, ...base] : base,
    addedMessages,
    addedCount: addedMessages.length
  };
}

export async function loadMessagesPageForConv({
  convId,
  beforeSeq = undefined,
  limit = DEFAULT_PAGE_SIZE,
  applyPage,
  fetchImpl = globalThis.fetch,
  win = globalThis.window,
  locationObj = globalThis.location,
  onError = null
} = {}) {
  if (!convId) return { ok: false, addedCount: 0, hasMore: false, totalCount: 0 };
  if (inFlightLoads.has(convId)) return inFlightLoads.get(convId);
  const prev = windowsByConv.get(convId) || makeCursor({ hasMore: true, loaded: false });
  windowsByConv.set(convId, { ...prev, loading: true });

  const task = (async () => {
    try {
      const clampedLimit = Math.max(1, Math.min(MAX_SERVER_PAGE_LIMIT, Math.floor(Number(limit) || DEFAULT_PAGE_SIZE)));
      const payload = { convId, limit: clampedLimit };
      if (Number.isFinite(Number(beforeSeq)) && Number(beforeSeq) > 0) {
        payload.beforeSeq = Math.floor(Number(beforeSeq));
      }
      const res = await fetchChatStoreMessagesPage(payload, { fetchImpl, win, locationObj });
      if (!res.ok) {
        const cur = windowsByConv.get(convId);
        if (cur) windowsByConv.set(convId, { ...cur, loading: false });
        onError?.(res);
        return { ok: false, addedCount: 0, hasMore: Boolean(cur?.hasMore), totalCount: cur?.totalCount || 0, error: res.error, status: res.status };
      }
      const page = res.data || {};
      const cur = windowsByConv.get(convId) || makeCursor({});
      const pageOldest = Number.isFinite(Number(page.oldestSeq)) && page.oldestSeq !== null ? Number(page.oldestSeq) : null;
      const pageNewest = Number.isFinite(Number(page.newestSeq)) && page.newestSeq !== null ? Number(page.newestSeq) : null;
      const nextOldest = pageOldest != null
        ? (cur.oldestSeq != null ? Math.min(cur.oldestSeq, pageOldest) : pageOldest)
        : cur.oldestSeq;
      const nextNewest = pageNewest != null
        ? (cur.newestSeq != null ? Math.max(cur.newestSeq, pageNewest) : pageNewest)
        : cur.newestSeq;
      const nextCursor = {
        oldestSeq: nextOldest,
        newestSeq: nextNewest,
        nextBeforeSeq: page.nextBeforeSeq != null && Number.isFinite(Number(page.nextBeforeSeq)) ? Number(page.nextBeforeSeq) : nextOldest,
        hasMore: Boolean(page.hasMore),
        totalCount: Math.max(0, Math.floor(Number(page.totalCount) || cur.totalCount || 0)),
        loaded: true,
        loading: false
      };
      windowsByConv.set(convId, nextCursor);
      const applied = applyPage ? applyPage(convId, Array.isArray(page.messages) ? page.messages : [], nextCursor) : { addedCount: 0 };
      return {
        ok: true,
        addedCount: applied?.addedCount || 0,
        hasMore: nextCursor.hasMore,
        totalCount: nextCursor.totalCount,
        cursor: nextCursor
      };
    } finally {
      inFlightLoads.delete(convId);
      const cur = windowsByConv.get(convId);
      if (cur && cur.loading) windowsByConv.set(convId, { ...cur, loading: false });
    }
  })();

  inFlightLoads.set(convId, task);
  return task;
}

export async function ensureWindowCoversTargetAndSummary({
  convId,
  targetWindow = 140,
  summarySafetyCap = SUMMARY_ANCHOR_SAFETY_CAP,
  getConversation,
  getMessages,
  applyPage,
  fetchImpl = globalThis.fetch,
  win = globalThis.window,
  locationObj = globalThis.location,
  onError = null
} = {}) {
  if (!convId) return { ok: true, addedCount: 0 };
  let totalAdded = 0;
  const pullOnce = async (beforeSeq, limit) => {
    const r = await loadMessagesPageForConv({ convId, beforeSeq, limit, applyPage, fetchImpl, win, locationObj, onError });
    if (r.ok) totalAdded += r.addedCount || 0;
    return r;
  };
  let cursor = getConversationPagingState(convId);
  let msgs = getMessages ? getMessages(convId) : [];
  if (cursor && cursor.hasMore && (!cursor.loaded || msgs.length === 0)) {
    const first = await pullOnce(undefined, Math.min(MAX_SERVER_PAGE_LIMIT, targetWindow));
    if (!first.ok) return { ok: false, addedCount: totalAdded, error: first.error };
  }
  for (let step = 0; step < 3; step++) {
    cursor = getConversationPagingState(convId);
    msgs = getMessages ? getMessages(convId) : [];
    if (!cursor?.hasMore || !cursor.nextBeforeSeq || msgs.length >= targetWindow || msgs.length >= MAX_INITIAL_WINDOW) break;
    const r = await pullOnce(cursor.nextBeforeSeq, Math.min(MAX_SERVER_PAGE_LIMIT, targetWindow - msgs.length));
    if (!r.ok || r.addedCount === 0) break;
  }
  const conv = getConversation ? getConversation(convId) : null;
  const anchorId = typeof conv?.qibanSummaryUpToId === 'string' ? conv.qibanSummaryUpToId.trim() : '';
  if (anchorId) {
    for (let step = 0; step < 3; step++) {
      cursor = getConversationPagingState(convId);
      msgs = getMessages ? getMessages(convId) : [];
      if (msgs.some(m => m.id === anchorId) || !cursor?.hasMore || !cursor.nextBeforeSeq || msgs.length >= summarySafetyCap) break;
      const r = await pullOnce(cursor.nextBeforeSeq, Math.min(MAX_SERVER_PAGE_LIMIT, summarySafetyCap - msgs.length));
      if (!r.ok || r.addedCount === 0) break;
    }
  }
  return { ok: true, addedCount: totalAdded, cursor: getConversationPagingState(convId) };
}
