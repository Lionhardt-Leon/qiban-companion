/* Pure SQLite sync operation chunker (<=64 msgs / <=384 KiB) & baseline committer (zero DOM/network). */

import {
  MAX_CHAT_STORE_BATCH_BYTES,
  MAX_CHAT_STORE_DELETE_IDS,
  MAX_CHAT_STORE_UPSERT_COUNT,
  deleteChatStoreMessages,
  patchChatStoreMeta,
  upsertChatStoreMessages,
  utf8ByteLength
} from './chat_store_client.js';
import { canonicalJson, stripConversationUpdatedAt } from './chat_store_diff.js';

function chunkItems(items, maxCount, maxBytes, overhead = 256) {
  const chunks = [];
  let cur = [];
  let bytes = overhead;
  for (const item of items) {
    const itemBytes = utf8ByteLength(JSON.stringify(item)) + 2;
    if (cur.length > 0 && (cur.length >= maxCount || bytes + itemBytes > maxBytes)) {
      chunks.push(cur);
      cur = [];
      bytes = overhead;
    }
    cur.push(item);
    bytes += itemBytes;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

export function buildSyncOperations(diff, {
  maxBytes = MAX_CHAT_STORE_BATCH_BYTES,
  maxUpsertCount = MAX_CHAT_STORE_UPSERT_COUNT
} = {}) {
  const ops = [];
  if (diff.metaPatch) {
    const fullBytes = utf8ByteLength(JSON.stringify(diff.metaPatch));
    if (fullBytes <= maxBytes) {
      ops.push({ type: 'meta_patch', payload: diff.metaPatch });
    } else {
      const rest = { ...diff.metaPatch };
      if (Array.isArray(rest.upsertCharacters) && rest.upsertCharacters.length > 1) {
        for (const chunk of chunkItems(rest.upsertCharacters, 16, maxBytes)) {
          ops.push({ type: 'meta_patch', payload: { upsertCharacters: chunk, updatedAt: rest.updatedAt } });
        }
        delete rest.upsertCharacters;
      }
      if (Array.isArray(rest.upsertConversations) && rest.upsertConversations.length > 1) {
        for (const chunk of chunkItems(rest.upsertConversations, 32, maxBytes)) {
          ops.push({ type: 'meta_patch', payload: { upsertConversations: chunk, updatedAt: rest.updatedAt } });
        }
        delete rest.upsertConversations;
      }
      if (Object.keys(rest).some(k => k !== 'updatedAt')) {
        ops.push({ type: 'meta_patch', payload: rest });
      }
    }
  }
  for (const convId of diff.deletedConvIds) {
    ops.push({ type: 'delete_conv', convId, payload: { convId, deleteConversation: true } });
  }
  for (const convId of diff.clearedConvIds) {
    ops.push({ type: 'clear_conv', convId, payload: { convId, clearConversation: true } });
  }
  for (const [convId, ids] of diff.deletedMsgIdsByConv.entries()) {
    for (let i = 0; i < ids.length; i += MAX_CHAT_STORE_DELETE_IDS) {
      const batch = ids.slice(i, i + MAX_CHAT_STORE_DELETE_IDS);
      ops.push({ type: 'delete_msgs', convId, msgIds: batch, payload: { convId, msgIds: batch } });
    }
  }
  for (const [convId, msgs] of diff.upsertedMsgsByConv.entries()) {
    for (const batch of chunkItems(msgs, maxUpsertCount, maxBytes)) {
      ops.push({
        type: 'upsert_msgs',
        convId,
        messages: batch,
        payload: { convId, messages: batch, updateConversationTimestamp: true }
      });
    }
  }
  return ops;
}

function applyMetaPatchBaseline(baseline, p) {
  if (p.version !== undefined) baseline.version = Number(p.version) || 1;
  if (p.activeConversationId !== undefined) baseline.activeConversationId = String(p.activeConversationId || '');
  if (p.updatedAt !== undefined) baseline.updatedAt = Number(p.updatedAt) || baseline.updatedAt;
  if (p.extra !== undefined) baseline.extraJson = canonicalJson(p.extra);
  for (const ch of Array.isArray(p.upsertCharacters) ? p.upsertCharacters : []) {
    if (!ch?.id) continue;
    baseline.charJsonById.set(ch.id, canonicalJson(ch));
    if (!baseline.charOrder.includes(ch.id)) baseline.charOrder.push(ch.id);
  }
  if (Array.isArray(p.deleteCharacterIds) && p.deleteCharacterIds.length) {
    const del = new Set(p.deleteCharacterIds);
    for (const id of del) baseline.charJsonById.delete(id);
    baseline.charOrder = baseline.charOrder.filter(id => !del.has(id));
  }
  if (Array.isArray(p.characterOrder)) baseline.charOrder = [...p.characterOrder];
  for (const conv of Array.isArray(p.upsertConversations) ? p.upsertConversations : []) {
    if (!conv?.id) continue;
    baseline.convJsonById.set(conv.id, canonicalJson(conv));
    baseline.convNoTsJsonById.set(conv.id, canonicalJson(stripConversationUpdatedAt(conv)));
    baseline.convUpdatedAtById.set(conv.id, Number(conv.updatedAt) || 0);
    if (!baseline.convOrder.includes(conv.id)) baseline.convOrder.push(conv.id);
  }
  if (Array.isArray(p.conversationOrder)) baseline.convOrder = [...p.conversationOrder];
}

export function applyOpToBaseline(baseline, op, pendingClearConvs = null) {
  if (!baseline || !op) return;
  if (op.type === 'meta_patch') {
    applyMetaPatchBaseline(baseline, op.payload || {});
    return;
  }
  if (op.type === 'delete_conv') {
    baseline.convJsonById.delete(op.convId);
    baseline.convNoTsJsonById.delete(op.convId);
    baseline.convUpdatedAtById.delete(op.convId);
    baseline.convOrder = baseline.convOrder.filter(id => id !== op.convId);
    baseline.msgJsonByConv.delete(op.convId);
    baseline.msgStatusByConv.delete(op.convId);
    pendingClearConvs?.delete(op.convId);
    return;
  }
  if (op.type === 'clear_conv') {
    baseline.msgJsonByConv.set(op.convId, new Map());
    baseline.msgStatusByConv.set(op.convId, new Map());
    pendingClearConvs?.delete(op.convId);
    return;
  }
  if (op.type === 'delete_msgs') {
    const byId = baseline.msgJsonByConv.get(op.convId);
    const statusById = baseline.msgStatusByConv.get(op.convId);
    for (const mid of op.msgIds || []) {
      byId?.delete(mid);
      statusById?.delete(mid);
    }
    return;
  }
  if (op.type === 'upsert_msgs') {
    let byId = baseline.msgJsonByConv.get(op.convId);
    let statusById = baseline.msgStatusByConv.get(op.convId);
    if (!byId) {
      byId = new Map();
      baseline.msgJsonByConv.set(op.convId, byId);
    }
    if (!statusById) {
      statusById = new Map();
      baseline.msgStatusByConv.set(op.convId, statusById);
    }
    let maxCreated = 0;
    for (const msg of op.messages || []) {
      if (!msg?.id) continue;
      byId.set(msg.id, canonicalJson(msg));
      statusById.set(msg.id, String(msg.status || 'sent'));
      maxCreated = Math.max(maxCreated, Number(msg.createdAt) || 0);
    }
    const prevTs = baseline.convUpdatedAtById.get(op.convId) || 0;
    if (maxCreated > prevTs && baseline.convJsonById.has(op.convId)) {
      try {
        const parsed = JSON.parse(baseline.convJsonById.get(op.convId));
        parsed.updatedAt = maxCreated;
        baseline.convJsonById.set(op.convId, canonicalJson(parsed));
        baseline.convUpdatedAtById.set(op.convId, maxCreated);
      } catch {}
    }
  }
}

export async function dispatchChatStoreOp(op, callOpts = {}) {
  const opts = { ...callOpts, allow404Fallback: false };
  if (op.type === 'meta_patch') {
    return patchChatStoreMeta(op.payload, opts);
  }
  if (op.type === 'delete_conv' || op.type === 'clear_conv' || op.type === 'delete_msgs') {
    return deleteChatStoreMessages(op.payload, opts);
  }
  if (op.type === 'upsert_msgs') {
    return upsertChatStoreMessages(op.payload, opts);
  }
  return { ok: true, status: 200, data: {} };
}
