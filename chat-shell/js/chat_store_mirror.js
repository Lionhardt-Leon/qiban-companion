/* Mirror-safety guards for native_sync.js when SQLite holds unloaded older pages (zero DOM). */

import { getConversationPagingState, hasUnloadedHistory } from './chat_store_paging.js';

const explicitDeletedByConv = new Map();

export function resetExplicitDeletedMirrorIds() {
  explicitDeletedByConv.clear();
}

export function clearExplicitDeletedForConv(convId) {
  if (convId) explicitDeletedByConv.delete(convId);
}

export function recordExplicitDeletedIds(convId, msgIds = []) {
  if (!convId || !Array.isArray(msgIds) || !msgIds.length) return;
  let set = explicitDeletedByConv.get(convId);
  if (!set) {
    set = new Set();
    explicitDeletedByConv.set(convId, set);
  }
  for (const id of msgIds) {
    if (id) set.add(String(id));
  }
}

export function shouldSkipUnloadedNativeSync(convId, list = []) {
  if (!convId) return false;
  const cur = getConversationPagingState(convId);
  if (!cur) return false;
  return Boolean(cur.hasMore && (!cur.loaded || !Array.isArray(list) || list.length === 0));
}

export function shouldSkipNativePullMessage(convId, nativeMsg, list = [], mirrorEntry = null) {
  if (!convId || !hasUnloadedHistory(convId)) return false;
  const mid = String(nativeMsg?.id || '');
  if (!mid) return true;
  if (Array.isArray(mirrorEntry?.ids) && mirrorEntry.ids.includes(mid)) return true;
  if (mirrorEntry?.nativeIDs && Object.values(mirrorEntry.nativeIDs).includes(mid)) return true;
  const floorTs = Array.isArray(list) && list.length ? (Number(list[0]?.createdAt) || 0) : 0;
  const msgTs = Number(nativeMsg?.createdAt) || 0;
  if (floorTs > 0 && msgTs > 0 && msgTs < floorTs) return true;
  return false;
}

export function filterMirrorRemovedIds(convId, oldMirror = {}, allIds = new Set()) {
  const pending = Array.isArray(oldMirror?.pendingRemovedIDs) ? oldMirror.pendingRemovedIDs : [];
  if (!hasUnloadedHistory(convId)) {
    return [...new Set([...(oldMirror?.ids || []).filter(id => !allIds.has(id)), ...pending])];
  }
  const explicit = explicitDeletedByConv.get(convId);
  const removed = [...new Set([...(explicit ? [...explicit] : []), ...pending])];
  if (explicit) explicit.clear();
  return removed;
}

export function mergeMirrorIds(convId, oldIds = [], validMsgs = [], removedIds = []) {
  const current = validMsgs.map(m => m.id);
  if (!hasUnloadedHistory(convId)) return current;
  const removedSet = new Set(removedIds || []);
  const out = [];
  const seen = new Set();
  for (const id of Array.isArray(oldIds) ? oldIds : []) {
    if (id && !removedSet.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  for (const id of current) {
    if (id && !removedSet.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export async function pullNativeSessionMessages(api, contact, ses, convId, list = [], mirrorEntry = null) {
  const byId = new Map(list.map(m => [m.id, m]));
  const byNat = new Map(list.filter(m => m.meta?.qibanNativeId).map(m => [m.meta.qibanNativeId, m]));
  const delSet = new Set(mirrorEntry?.deletedNativeIDs || []);
  for (let offset = 0; ;) {
    const res = await api.call('messages', { id: contact.qibanId, sessionID: ses.id, offset });
    for (const m of res.messages || []) {
      if (delSet.has(m.id) || byId.has(m.id) || byNat.has(m.id) || shouldSkipNativePullMessage(convId, m, list, mirrorEntry)) {
        continue;
      }
      const ins = { ...m, meta: { ...m.meta, qibanNativeId: m.id } };
      list.push(ins);
      byId.set(ins.id, ins);
      byNat.set(m.id, ins);
    }
    if (!res.more || typeof res.next !== 'number' || res.next <= offset) break;
    offset = res.next;
  }
  return list;
}

export function slimLoadedMirrorsMap(mirrors = {}, messagesByConv = {}, slimFn = null) {
  if (typeof slimFn !== 'function') return mirrors;
  const loadedOnly = {};
  const preserved = {};
  for (const [cid, entry] of Object.entries(mirrors || {})) {
    if (hasUnloadedHistory(cid)) preserved[cid] = entry;
    else loadedOnly[cid] = entry;
  }
  return { ...slimFn(loadedOnly, messagesByConv), ...preserved };
}

export const BUILTIN_ASSISTANT_ID = 'qiban_builtin_office_assistant';

export function isAssistantContact(contact) {
  if (!contact) return true;
  return contact.isBuiltinAssistant === true
    || contact.id === BUILTIN_ASSISTANT_ID
    || contact.qibanId === BUILTIN_ASSISTANT_ID
    || contact.mode === 'assistant';
}

export function writeMirrorEntry(mirrorKey, convId, buildEntry, storage = globalThis.localStorage) {
  let newest = {};
  try {
    const parsed = JSON.parse(storage?.getItem?.(mirrorKey));
    newest = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    newest = {};
  }
  newest[convId] = typeof buildEntry === 'function' ? buildEntry(newest[convId]) : buildEntry;
  storage?.setItem?.(mirrorKey, JSON.stringify(newest));
}

export const shouldAllowMirrorSlimming = convId => !hasUnloadedHistory(convId);
