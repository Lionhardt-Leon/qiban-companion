/* Pure stateless baseline capture & incremental diff computation for SQLite sync (zero DOM/network). */

export const ROOT_KNOWN_KEYS = new Set([
  'version',
  'activeConversationId',
  'updatedAt',
  'characters',
  'conversations',
  'messages'
]);

export function extractRootExtra(store = {}) {
  const extra = {};
  if (!store || typeof store !== 'object') return extra;
  for (const key of Object.keys(store)) {
    if (!ROOT_KNOWN_KEYS.has(key) && store[key] !== undefined) {
      extra[key] = store[key];
    }
  }
  return extra;
}

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(item => (item === undefined ? 'null' : canonicalJson(item))).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  const parts = [];
  for (const key of keys) {
    if (value[key] === undefined) continue;
    parts.push(`${JSON.stringify(key)}:${canonicalJson(value[key])}`);
  }
  return `{${parts.join(',')}}`;
}

export function stripConversationUpdatedAt(conv) {
  if (!conv || typeof conv !== 'object') return {};
  const { updatedAt: _ignored, ...rest } = conv;
  return rest;
}

function sameStringArray(a = [], b = []) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function captureStoreBaseline(store = {}) {
  const charJsonById = new Map();
  const charOrder = [];
  for (const ch of Array.isArray(store.characters) ? store.characters : []) {
    if (!ch?.id) continue;
    charJsonById.set(ch.id, canonicalJson(ch));
    charOrder.push(ch.id);
  }
  const convJsonById = new Map();
  const convNoTsJsonById = new Map();
  const convUpdatedAtById = new Map();
  const convOrder = [];
  for (const conv of Array.isArray(store.conversations) ? store.conversations : []) {
    if (!conv?.id) continue;
    convJsonById.set(conv.id, canonicalJson(conv));
    convNoTsJsonById.set(conv.id, canonicalJson(stripConversationUpdatedAt(conv)));
    convUpdatedAtById.set(conv.id, Number(conv.updatedAt) || 0);
    convOrder.push(conv.id);
  }
  const msgJsonByConv = new Map();
  const msgStatusByConv = new Map();
  for (const [cid, list] of Object.entries(store.messages || {})) {
    if (!Array.isArray(list)) continue;
    const byId = new Map();
    const statusById = new Map();
    for (const msg of list) {
      if (!msg?.id) continue;
      byId.set(msg.id, canonicalJson(msg));
      statusById.set(msg.id, String(msg.status || 'sent'));
    }
    msgJsonByConv.set(cid, byId);
    msgStatusByConv.set(cid, statusById);
  }
  return {
    version: Number(store.version) || 1,
    activeConversationId: String(store.activeConversationId || ''),
    updatedAt: Number(store.updatedAt) || 0,
    extraJson: canonicalJson(extractRootExtra(store)),
    charJsonById,
    charOrder,
    convJsonById,
    convNoTsJsonById,
    convUpdatedAtById,
    convOrder,
    msgJsonByConv,
    msgStatusByConv
  };
}

export function absorbBaselineMessages(baseline, convId, messages = []) {
  if (!baseline || !convId || !Array.isArray(messages)) return;
  let byId = baseline.msgJsonByConv.get(convId);
  let statusById = baseline.msgStatusByConv.get(convId);
  if (!byId) {
    byId = new Map();
    baseline.msgJsonByConv.set(convId, byId);
  }
  if (!statusById) {
    statusById = new Map();
    baseline.msgStatusByConv.set(convId, statusById);
  }
  for (const msg of messages) {
    if (!msg?.id || byId.has(msg.id)) continue;
    byId.set(msg.id, canonicalJson(msg));
    statusById.set(msg.id, String(msg.status || 'sent'));
  }
}

function diffCharacters(baseline, nextChars) {
  const upsertCharacters = [];
  const nextCharIds = new Set();
  const nextCharOrder = [];
  for (const ch of nextChars) {
    if (!ch?.id) continue;
    nextCharIds.add(ch.id);
    nextCharOrder.push(ch.id);
    if (canonicalJson(ch) !== baseline.charJsonById.get(ch.id)) {
      upsertCharacters.push(ch);
    }
  }
  const deleteCharacterIds = [];
  for (const cid of baseline.charJsonById.keys()) {
    if (!nextCharIds.has(cid)) deleteCharacterIds.push(cid);
  }
  const charOrderChanged = !sameStringArray(baseline.charOrder, nextCharOrder);
  return { upsertCharacters, deleteCharacterIds, nextCharOrder, charOrderChanged };
}

function diffMessages(baseline, nextConvIds, nextMsgsMap, deletedConvSet, pendingClearConvs) {
  const clearedConvIds = [];
  const deletedMsgIdsByConv = new Map();
  const upsertedMsgsByConv = new Map();
  const candidateConvIds = new Set([...nextConvIds, ...Object.keys(nextMsgsMap)]);
  for (const cid of candidateConvIds) {
    if (deletedConvSet.has(cid)) continue;
    const nextList = Array.isArray(nextMsgsMap[cid]) ? nextMsgsMap[cid] : [];
    const prevMap = baseline.msgJsonByConv.get(cid) || new Map();
    const forceClear = pendingClearConvs.has(cid);
    if (forceClear || (prevMap.size > 0 && nextList.length === 0)) {
      clearedConvIds.push(cid);
      if (nextList.length > 0) {
        upsertedMsgsByConv.set(cid, nextList.filter(m => Boolean(m?.id)));
      }
      continue;
    }
    const nextIds = new Set();
    const upserts = [];
    for (const msg of nextList) {
      if (!msg?.id) continue;
      nextIds.add(msg.id);
      if (canonicalJson(msg) !== prevMap.get(msg.id)) {
        upserts.push(msg);
      }
    }
    const deletedIds = [];
    for (const mid of prevMap.keys()) {
      if (!nextIds.has(mid)) deletedIds.push(mid);
    }
    if (deletedIds.length) deletedMsgIdsByConv.set(cid, deletedIds);
    if (upserts.length) upsertedMsgsByConv.set(cid, upserts);
  }
  return { clearedConvIds, deletedMsgIdsByConv, upsertedMsgsByConv };
}

function isTimestampCoveredByUpsert(baseline, conv, upsertedMsgsByConv) {
  if (!baseline.convJsonById.has(conv.id)) return false;
  if (canonicalJson(stripConversationUpdatedAt(conv)) !== baseline.convNoTsJsonById.get(conv.id)) {
    return false;
  }
  const upserts = upsertedMsgsByConv.get(conv.id) || [];
  if (!upserts.length) return false;
  const prevTs = baseline.convUpdatedAtById.get(conv.id) || 0;
  const maxCreated = upserts.reduce((acc, m) => Math.max(acc, Number(m.createdAt) || 0), 0);
  return Math.max(prevTs, maxCreated) === (Number(conv.updatedAt) || 0);
}

export function computeStoreDiff(baseline, nextStore, { pendingClearConvs = new Set() } = {}) {
  const nextChars = Array.isArray(nextStore?.characters) ? nextStore.characters : [];
  const nextConvs = Array.isArray(nextStore?.conversations) ? nextStore.conversations : [];
  const nextMsgsMap = nextStore?.messages && typeof nextStore.messages === 'object' ? nextStore.messages : {};
  const { upsertCharacters, deleteCharacterIds, nextCharOrder, charOrderChanged } = diffCharacters(baseline, nextChars);

  const nextConvIds = new Set();
  const nextConvOrder = [];
  for (const conv of nextConvs) {
    if (!conv?.id) continue;
    nextConvIds.add(conv.id);
    nextConvOrder.push(conv.id);
  }
  const deletedConvIds = [];
  const deletedConvSet = new Set();
  for (const cid of baseline.convJsonById.keys()) {
    if (!nextConvIds.has(cid)) {
      deletedConvIds.push(cid);
      deletedConvSet.add(cid);
    }
  }
  for (const cid of baseline.msgJsonByConv.keys()) {
    if (!nextConvIds.has(cid) && !deletedConvSet.has(cid) && !Array.isArray(nextMsgsMap[cid])) {
      deletedConvIds.push(cid);
      deletedConvSet.add(cid);
    }
  }
  const convOrderChanged = !sameStringArray(baseline.convOrder, nextConvOrder);
  const { clearedConvIds, deletedMsgIdsByConv, upsertedMsgsByConv } = diffMessages(
    baseline,
    nextConvIds,
    nextMsgsMap,
    deletedConvSet,
    pendingClearConvs
  );

  const upsertConversations = [];
  for (const conv of nextConvs) {
    if (!conv?.id) continue;
    if (canonicalJson(conv) === baseline.convJsonById.get(conv.id)) continue;
    if (isTimestampCoveredByUpsert(baseline, conv, upsertedMsgsByConv)) continue;
    upsertConversations.push(conv);
  }

  const nextVer = Number(nextStore?.version) || 1;
  const nextActive = String(nextStore?.activeConversationId || '');
  const nextExtra = extractRootExtra(nextStore);
  const metaPatch = {};
  if (nextVer !== baseline.version) metaPatch.version = nextVer;
  if (nextActive !== baseline.activeConversationId) metaPatch.activeConversationId = nextActive;
  if (canonicalJson(nextExtra) !== baseline.extraJson) {
    metaPatch.extra = nextExtra;
    metaPatch.replaceExtra = true;
  }
  if (upsertCharacters.length) metaPatch.upsertCharacters = upsertCharacters;
  if (deleteCharacterIds.length) metaPatch.deleteCharacterIds = deleteCharacterIds;
  if (charOrderChanged) metaPatch.characterOrder = nextCharOrder;
  if (upsertConversations.length) metaPatch.upsertConversations = upsertConversations;
  if (convOrderChanged) metaPatch.conversationOrder = nextConvOrder;
  const hasMetaChange = Object.keys(metaPatch).length > 0;
  if (hasMetaChange) metaPatch.updatedAt = Number(nextStore?.updatedAt) || Date.now();

  let typingOnly = !hasMetaChange && !deletedConvIds.length && !clearedConvIds.length
    && !deletedMsgIdsByConv.size && upsertedMsgsByConv.size > 0;
  if (typingOnly) {
    for (const [cid, list] of upsertedMsgsByConv.entries()) {
      const prevStatuses = baseline.msgStatusByConv.get(cid);
      for (const msg of list) {
        if (msg.status !== 'typing' || prevStatuses?.get(msg.id) !== 'typing') {
          typingOnly = false;
          break;
        }
      }
      if (!typingOnly) break;
    }
  }
  const hasAnyChange = hasMetaChange || deletedConvIds.length > 0 || clearedConvIds.length > 0
    || deletedMsgIdsByConv.size > 0 || upsertedMsgsByConv.size > 0;
  return {
    metaPatch: hasMetaChange ? metaPatch : null,
    deletedConvIds,
    clearedConvIds,
    deletedMsgIdsByConv,
    upsertedMsgsByConv,
    typingOnly,
    hasAnyChange
  };
}
