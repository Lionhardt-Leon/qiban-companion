/* Authoritative SQLite WAL dirty-diff sync queue, backend adapter & lifecycle flush (zero DOM). */

import { STORAGE_KEY, normalizeAppStore, normalizeMessageRecord, notifyStoreListeners, setChatStoreBackend } from './storage.js';
import { formatChatStoreErrorNotice, resetChatStoreClientState } from './chat_store_client.js';
import { absorbBaselineMessages, captureStoreBaseline, computeStoreDiff } from './chat_store_diff.js';
import { applyOpToBaseline, buildSyncOperations, dispatchChatStoreOp } from './chat_store_ops.js';
import {
  getConversationPagingState,
  mergePrependedMessages,
  noteDeletePagingResult,
  noteUpsertPagingResult,
  resetPagingState
} from './chat_store_paging.js';
import {
  clearExplicitDeletedForConv,
  recordExplicitDeletedIds,
  resetExplicitDeletedMirrorIds
} from './chat_store_mirror.js';

let active = false;
let degradedGuard = false;
let boundStorage = null;
let desiredStore = null;
let syncedBaseline = null;
let dirty = false;
let drainPromise = null;
let scheduleTimer = 0;
let lastTypingFlushAt = 0;
let lastError = null;
let lastNoticeAt = 0;
const pendingClearConvs = new Set();

let runtimeOpts = {
  fetchImpl: null,
  win: null,
  locationObj: null,
  coalesceMs: 16,
  typingThrottleMs: 1_000,
  onNotice: null
};

export function cloneStoreSnapshot(store) {
  if (!store) return normalizeAppStore({});
  try {
    return structuredClone(store);
  } catch {
    return normalizeAppStore(JSON.parse(JSON.stringify(store)));
  }
}

export function configureChatStoreRuntime(opts = {}) {
  runtimeOpts = {
    fetchImpl: opts.fetchImpl ?? runtimeOpts.fetchImpl,
    win: opts.win ?? runtimeOpts.win,
    locationObj: opts.locationObj !== undefined ? opts.locationObj : runtimeOpts.locationObj,
    coalesceMs: opts.coalesceMs !== undefined ? Math.max(0, Number(opts.coalesceMs) || 0) : runtimeOpts.coalesceMs,
    typingThrottleMs: opts.typingThrottleMs !== undefined ? Math.max(0, Number(opts.typingThrottleMs) || 0) : runtimeOpts.typingThrottleMs,
    onNotice: typeof opts.onNotice === 'function' ? opts.onNotice : runtimeOpts.onNotice
  };
}

export function getChatStoreRuntimeContext() {
  return {
    storage: boundStorage || globalThis.localStorage,
    fetchImpl: runtimeOpts.fetchImpl || globalThis.fetch,
    win: runtimeOpts.win || globalThis.window,
    locationObj: runtimeOpts.locationObj !== undefined ? runtimeOpts.locationObj : globalThis.location
  };
}

export function emitChatStoreNotice(msg) {
  const nowMs = Date.now();
  if (nowMs - lastNoticeAt < 4_000) return;
  lastNoticeAt = nowMs;
  const text = String(msg || '').trim();
  if (!text) return;
  try {
    if (typeof runtimeOpts.onNotice === 'function') {
      runtimeOpts.onNotice(text);
      return;
    }
    getChatStoreRuntimeContext().win?.QibanNative?.notice?.(text);
  } catch {}
}

export { formatChatStoreErrorNotice };

export function applyPrependedPageToStore(convId, rawMessages) {
  if (!desiredStore || !syncedBaseline) return { addedCount: 0 };
  const exists = (desiredStore.conversations || []).some(c => c.id === convId)
    || Object.prototype.hasOwnProperty.call(desiredStore.messages || {}, convId);
  if (!exists) return { addedCount: 0 };
  const normalized = (Array.isArray(rawMessages) ? rawMessages : []).map(normalizeMessageRecord).filter(Boolean);
  const existing = Array.isArray(desiredStore.messages?.[convId]) ? desiredStore.messages[convId] : [];
  const { merged, addedMessages, addedCount } = mergePrependedMessages(existing, normalized);
  if (addedCount > 0) {
    desiredStore = {
      ...desiredStore,
      messages: { ...(desiredStore.messages || {}), [convId]: merged }
    };
    absorbBaselineMessages(syncedBaseline, convId, addedMessages);
    notifyStoreListeners(cloneStoreSnapshot(desiredStore));
  }
  return { addedCount };
}

async function executeSyncOp(op) {
  const ctx = getChatStoreRuntimeContext();
  const res = await dispatchChatStoreOp(op, {
    fetchImpl: ctx.fetchImpl,
    win: ctx.win,
    locationObj: ctx.locationObj
  });
  if (!res.ok) return res;
  if (op.type === 'delete_conv') {
    noteDeletePagingResult(op.convId, res.data, { deleteConversation: true });
    clearExplicitDeletedForConv(op.convId);
  } else if (op.type === 'clear_conv') {
    noteDeletePagingResult(op.convId, res.data, { clearConversation: true });
  } else if (op.type === 'delete_msgs') {
    noteDeletePagingResult(op.convId, res.data, {});
    recordExplicitDeletedIds(op.convId, op.msgIds);
  } else if (op.type === 'upsert_msgs') {
    noteUpsertPagingResult(op.convId, res.data);
  }
  return res;
}

function scheduleDrain(delayMs) {
  if (scheduleTimer) clearTimeout(scheduleTimer);
  scheduleTimer = setTimeout(() => {
    scheduleTimer = 0;
    void drainQueue({ force: false });
  }, Math.max(0, Number(delayMs) || 0));
}

async function drainQueue({ force = false } = {}) {
  if (!active || !desiredStore || !syncedBaseline) return { ok: !lastError, dirty, lastError };
  if (drainPromise) {
    await drainPromise;
    if (!dirty) return { ok: !lastError, dirty, lastError };
  }
  const runner = (async () => {
    let failed = false;
    while (active && dirty) {
      const diff = computeStoreDiff(syncedBaseline, desiredStore, { pendingClearConvs });
      if (!diff.hasAnyChange) {
        dirty = false;
        lastError = null;
        break;
      }
      if (diff.typingOnly && !force) {
        const elapsed = Date.now() - lastTypingFlushAt;
        if (elapsed < runtimeOpts.typingThrottleMs) {
          scheduleDrain(runtimeOpts.typingThrottleMs - elapsed);
          break;
        }
      }
      const ops = buildSyncOperations(diff);
      dirty = false;
      for (const op of ops) {
        const res = await executeSyncOp(op);
        if (!res.ok) {
          lastError = { status: res.status, kind: res.kind, error: res.error };
          dirty = true;
          failed = true;
          emitChatStoreNotice(formatChatStoreErrorNotice(res));
          break;
        }
        applyOpToBaseline(syncedBaseline, op, pendingClearConvs);
      }
      const hasTypingUpsert = ops.some(
        op => op.type === 'upsert_msgs' && (op.messages || []).some(m => m?.status === 'typing')
      );
      if (failed) break;
      lastError = null;
      if (diff.typingOnly || hasTypingUpsert) lastTypingFlushAt = Date.now();
    }
    return { ok: !failed && !lastError, dirty, lastError };
  })();

  drainPromise = runner;
  try {
    return await runner;
  } finally {
    if (drainPromise === runner) drainPromise = null;
  }
}

export function activateSqliteChatStore(store, storage) {
  boundStorage = storage;
  desiredStore = cloneStoreSnapshot(store);
  syncedBaseline = captureStoreBaseline(desiredStore);
  pendingClearConvs.clear();
  dirty = false;
  lastError = null;
  degradedGuard = false;
  active = true;
  setChatStoreBackend({
    isActiveFor: st => Boolean((active || degradedGuard) && st === boundStorage),
    hasStore: st => Boolean((active || degradedGuard) && st === boundStorage && desiredStore),
    load: () => cloneStoreSnapshot(desiredStore),
    save: (normalized, opts = {}) => {
      const next = cloneStoreSnapshot(normalized);
      if (opts?.fullReplace && syncedBaseline) {
        for (const conv of next.conversations || []) {
          const cid = conv?.id;
          if (!cid) continue;
          const hasPrev = (syncedBaseline.msgJsonByConv.get(cid)?.size || 0) > 0
            || (getConversationPagingState(cid)?.totalCount || 0) > 0;
          if (hasPrev) pendingClearConvs.add(cid);
        }
      }
      desiredStore = next;
      dirty = true;
      const diff = computeStoreDiff(syncedBaseline, desiredStore, { pendingClearConvs });
      if (!diff.hasAnyChange) {
        dirty = false;
        return;
      }
      if (diff.typingOnly) {
        const elapsed = Date.now() - lastTypingFlushAt;
        scheduleDrain(Math.max(runtimeOpts.coalesceMs, runtimeOpts.typingThrottleMs - elapsed));
      } else {
        scheduleDrain(runtimeOpts.coalesceMs);
      }
    }
  });
}

export function activateDegradedNoWriteGuard(storage, errorInfo = null) {
  boundStorage = storage;
  active = false;
  degradedGuard = true;
  lastError = errorInfo;
  if (!desiredStore) {
    try {
      desiredStore = normalizeAppStore(JSON.parse(storage?.getItem?.(STORAGE_KEY) || '{}'));
    } catch {
      desiredStore = normalizeAppStore({});
    }
  }
  setChatStoreBackend({
    isActiveFor: st => Boolean(degradedGuard && st === boundStorage),
    hasStore: st => Boolean(degradedGuard && st === boundStorage && desiredStore),
    load: () => cloneStoreSnapshot(desiredStore),
    save: normalized => {
      desiredStore = cloneStoreSnapshot(normalized);
      dirty = true;
      emitChatStoreNotice('消息存储服务暂未恢复，当前变更已暂存内存（未覆盖旧存档）');
    }
  });
}

export function deactivateChatStoreToLegacy() {
  if (scheduleTimer) {
    clearTimeout(scheduleTimer);
    scheduleTimer = 0;
  }
  active = false;
  degradedGuard = false;
  boundStorage = null;
  desiredStore = null;
  syncedBaseline = null;
  dirty = false;
  lastError = null;
  pendingClearConvs.clear();
  setChatStoreBackend(null);
}

export function setChatStoreNoticeHandler(fn) {
  runtimeOpts.onNotice = typeof fn === 'function' ? fn : null;
}
export const isChatStoreActive = () => active;
export const getDesiredChatStoreSnapshot = () => (desiredStore ? cloneStoreSnapshot(desiredStore) : null);
export const getChatStoreSyncState = () => ({ active, degradedGuard, dirty, lastError: lastError ? { ...lastError } : null, pendingClearCount: pendingClearConvs.size });

export async function flushChatStoreSync() {
  if (scheduleTimer) {
    clearTimeout(scheduleTimer);
    scheduleTimer = 0;
  }
  if (!active) return { ok: !degradedGuard, dirty, lastError };
  return drainQueue({ force: true });
}

export function resetChatStoreSyncForTests() {
  deactivateChatStoreToLegacy();
  drainPromise = null;
  lastTypingFlushAt = 0;
  lastNoticeAt = 0;
  runtimeOpts = { fetchImpl: null, win: null, locationObj: null, coalesceMs: 16, typingThrottleMs: 1_000, onNotice: null };
  resetPagingState();
  resetExplicitDeletedMirrorIds();
  resetChatStoreClientState();
}
