/* Companion memory hygiene: legacy long-term memory Dry-Run audit & atomic slimming (zero DOM). */

import { tokenizeCjk } from '../adapter/kb-memory-core.js';
import { LEGACY_GRAPH_MEM_KEY, reconcileUnifiedChatMemory } from './kb_memory_service.js';
import { loadAppStore } from './storage.js';
import { FUSION_FACET_FROM_CAT, parseFusionJsonPayload, parseFusionJsonSafely } from './fusion_json_repair.js';

export { FUSION_FACET_FROM_CAT, parseFusionJsonPayload, parseFusionJsonSafely };

const DEFAULT_MAX_LEGACY_ITEMS = 200;
const DEFAULT_STALE_DAYS = 90;
const DEFAULT_RECENT_DAYS = 14;
const DAY_MS = 86_400_000;

function utf8Bytes(str = '') {
  if (!str) return 0;
  return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(str).length : str.length * 2;
}

function resolveHygieneArgs(storeOrOpts, opts = {}) {
  const isStorageObj = x => Boolean(x && typeof x.getItem === 'function' && typeof x.setItem === 'function');
  let storage = opts.storage || null;
  let appStore = opts.appStore || null;
  if (isStorageObj(storeOrOpts)) {
    storage = storeOrOpts;
  } else if (storeOrOpts && typeof storeOrOpts === 'object') {
    if (isStorageObj(storeOrOpts.storage)) storage = storeOrOpts.storage;
    if (Array.isArray(storeOrOpts.characters) || Array.isArray(storeOrOpts.conversations)) appStore = storeOrOpts;
    else if (storeOrOpts.appStore) appStore = storeOrOpts.appStore;
  }
  const resolvedStorage = storage || globalThis.localStorage;
  return { storage: resolvedStorage, appStore: appStore || loadAppStore(resolvedStorage) };
}

function normCompact(text = '') {
  return String(text || '').toLowerCase()
    .replace(/[\s，。！？、；：“”‘’（）【】《》.,!?;:'"()\[\]{}\-_\/\\|`~@#$%^&*+=<>]+/g, '').trim();
}

function isNearDuplicate(bucket, rec) {
  return bucket.some(prev => {
    if (prev.compact === rec.compact) return true;
    if (prev.compact.length >= 16 && rec.compact.length >= 16) {
      if (prev.compact.includes(rec.compact) || rec.compact.includes(prev.compact)) return true;
    }
    if (prev.tokens.size < 3 || rec.tokens.size < 3) return false;
    let inter = 0;
    for (const t of prev.tokens) {
      if (rec.tokens.has(t)) inter++;
    }
    const union = prev.tokens.size + rec.tokens.size - inter;
    return union > 0 && (inter / union) >= 0.8;
  });
}

function entryScopeTarget(entry = {}) {
  const explicitChar = String(entry.characterId || '').trim();
  if (explicitChar) return explicitChar;
  const rawScope = String(entry.scope || '').trim();
  if (!rawScope || rawScope === 'global' || rawScope === 'public' || rawScope === 'all') return '';
  return rawScope.startsWith('private:') ? rawScope.slice('private:'.length).trim() : rawScope;
}

function entryTimestamp(entry = {}) {
  for (const v of [entry.updatedAt, entry.lastUsedAt, entry.timestamp, entry.createdAt]) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n < 1e11 ? n * 1000 : n;
  }
  return 0;
}

function isProtectedLegacyEntry(entry, nowMs, recentDays) {
  if (!entry || typeof entry !== 'object') return false;
  if (!String(entry.text || entry.content || '').trim()) return false;
  if (entry.pinned === true || entry.isPinned === true || entry.activation === 'always') return true;
  if (entry.source === 'manual' || entry.source === 'user-edit' || entry.editedByUser === true || entry.locked === true) {
    return true;
  }
  const ts = entryTimestamp(entry);
  const weight = Number(entry.weight);
  const imp = Number(entry.importance);
  const isCore = (Number.isFinite(weight) && weight >= 75) || (Number.isFinite(imp) && imp >= 1.2) || entry.core === true;
  return Boolean(ts > 0 && nowMs - ts <= recentDays * DAY_MS && isCore);
}

function makeAuditBase(overrides = {}) {
  return {
    exists: false, corrupted: false, totalCount: 0, keptCount: 0, removableCount: 0, protectedCount: 0,
    totalBytes: 0, estimatedAfterBytes: 0, estimatedFreedBytes: 0, estimatedFreedKb: 0,
    breakdown: { emptyOrShort: 0, duplicate: 0, orphan: 0, staleLowWeight: 0 },
    summaryText: '未检测到旧长期记忆数据', keptEntries: [], rootShape: 'object', parsedRoot: null,
    ...overrides
  };
}

function collectCharacterScopes(appStore) {
  const companionIds = new Set();
  const assistantIds = new Set();
  for (const ch of (Array.isArray(appStore?.characters) ? appStore.characters : [])) {
    if (!ch) continue;
    const isAssist = ch.mode === 'assistant' || ch.isBuiltinAssistant === true || ch.id === 'qiban_builtin_office_assistant';
    const target = isAssist ? assistantIds : companionIds;
    if (ch.id) target.add(String(ch.id));
    if (ch.qibanId) target.add(String(ch.qibanId));
  }
  return { companionIds, assistantIds };
}

export function auditLegacyMemory(store = null, opts = {}) {
  const { storage, appStore } = resolveHygieneArgs(store, opts);
  const nowMs = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const maxItems = Math.max(10, Number(opts.maxItems) || DEFAULT_MAX_LEGACY_ITEMS);
  const staleDays = Math.max(7, Number(opts.staleDays) || DEFAULT_STALE_DAYS);
  const recentDays = Math.max(1, Number(opts.recentDays) || DEFAULT_RECENT_DAYS);
  const rawStr = storage?.getItem?.(LEGACY_GRAPH_MEM_KEY);
  if (rawStr == null || String(rawStr).trim() === '') return makeAuditBase();

  const totalBytes = utf8Bytes(String(rawStr));
  const parsedRes = parseFusionJsonSafely(String(rawStr));
  if (!parsedRes.ok || !parsedRes.value) {
    return makeAuditBase({
      exists: true, corrupted: true, totalBytes, estimatedAfterBytes: totalBytes,
      summaryText: '旧长期记忆 JSON 损坏，已跳过自动清理以保护现场'
    });
  }
  const isArr = Array.isArray(parsedRes.value);
  const entries = isArr ? parsedRes.value : (Array.isArray(parsedRes.value.memories) ? parsedRes.value.memories : []);
  const { companionIds, assistantIds } = collectCharacterScopes(appStore);

  const ordered = entries.map((entry, idx) => {
    const rawText = String(entry?.text || entry?.content || '').trim();
    const weight = Number.isFinite(Number(entry?.weight))
      ? Number(entry.weight)
      : (Number.isFinite(Number(entry?.importance)) ? Number(entry.importance) * 50 : 60);
    return {
      entry, idx, rawText, compact: normCompact(rawText), tokens: tokenizeCjk(rawText),
      prot: isProtectedLegacyEntry(entry, nowMs, recentDays), target: entryScopeTarget(entry),
      ts: entryTimestamp(entry), weight
    };
  }).sort((a, b) => (
    (b.prot ? 1 : 0) - (a.prot ? 1 : 0)
    || b.weight - a.weight
    || b.ts - a.ts
    || b.rawText.length - a.rawText.length
    || a.idx - b.idx
  ));

  const breakdown = { emptyOrShort: 0, duplicate: 0, orphan: 0, staleLowWeight: 0 };
  const kept = [];
  const seenByScope = new Map();
  let protectedCount = 0;

  for (const rec of ordered) {
    const sk = rec.target || 'global';
    const bucket = seenByScope.get(sk) || [];
    if (rec.prot) {
      protectedCount++;
      kept.push(rec);
      seenByScope.set(sk, bucket);
      bucket.push(rec);
      continue;
    }
    if (!rec.entry || typeof rec.entry !== 'object' || rec.compact.length < 4) {
      breakdown.emptyOrShort++;
      continue;
    }
    if (rec.target && (assistantIds.has(rec.target) || (companionIds.size > 0 && !companionIds.has(rec.target)))) {
      breakdown.orphan++;
      continue;
    }
    if (isNearDuplicate(bucket, rec)) {
      breakdown.duplicate++;
      continue;
    }
    if (rec.ts > 0 && (nowMs - rec.ts) > staleDays * DAY_MS && rec.weight <= 45) {
      breakdown.staleLowWeight++;
      continue;
    }
    seenByScope.set(sk, bucket);
    bucket.push(rec);
    kept.push(rec);
  }

  const finalKept = [];
  let nonProtCount = 0;
  const maxNonProt = Math.max(0, maxItems - protectedCount);
  for (const rec of kept) {
    if (rec.prot) {
      finalKept.push(rec);
    } else if (nonProtCount < maxNonProt) {
      nonProtCount++;
      finalKept.push(rec);
    } else {
      breakdown.staleLowWeight++;
    }
  }
  finalKept.sort((a, b) => a.idx - b.idx);
  const keptEntries = finalKept.map(r => r.entry);
  const nextSnapshot = isArr ? keptEntries : { ...parsedRes.value, memories: keptEntries };
  const estimatedAfterBytes = utf8Bytes(JSON.stringify(nextSnapshot));
  const estimatedFreedBytes = Math.max(0, totalBytes - estimatedAfterBytes);
  const removableCount = Math.max(0, entries.length - keptEntries.length);
  return makeAuditBase({
    exists: true, totalCount: entries.length, keptCount: keptEntries.length, removableCount, protectedCount,
    totalBytes, estimatedAfterBytes, estimatedFreedBytes,
    estimatedFreedKb: Number((estimatedFreedBytes / 1024).toFixed(2)),
    breakdown, summaryText: `预计清理 ${removableCount} 条 / 释放 ${(estimatedFreedBytes / 1024).toFixed(1)} KB`,
    keptEntries, rootShape: isArr ? 'array' : 'object', parsedRoot: parsedRes.value
  });
}

export function slimLegacyMemory(store = null, opts = {}) {
  const { storage, appStore } = resolveHygieneArgs(store, opts);
  const audit = auditLegacyMemory({ storage, appStore }, opts);
  if (opts.dryRun === true || !audit.exists || audit.corrupted || audit.removableCount === 0) {
    return {
      ...audit, applied: false, dryRun: opts.dryRun === true, removedCount: 0,
      beforeCount: audit.totalCount, afterCount: audit.totalCount,
      beforeBytes: audit.totalBytes, afterBytes: audit.totalBytes, freedBytes: 0, freedKb: 0
    };
  }
  const nextSnapshot = audit.rootShape === 'array' ? audit.keptEntries : { ...audit.parsedRoot, memories: audit.keptEntries };
  const serialized = JSON.stringify(nextSnapshot);
  JSON.parse(serialized);
  storage?.setItem?.(LEGACY_GRAPH_MEM_KEY, serialized);
  const afterBytes = utf8Bytes(serialized);
  const freedBytes = Math.max(0, audit.totalBytes - afterBytes);
  const syncFn = typeof opts.syncUnified === 'function' ? opts.syncUnified : () => reconcileUnifiedChatMemory(storage);
  const syncPromise = Promise.resolve().then(() => syncFn()).catch(() => false);
  return {
    ...audit, applied: true, dryRun: false, beforeCount: audit.totalCount, afterCount: audit.keptCount,
    removedCount: audit.removableCount, beforeBytes: audit.totalBytes, afterBytes, freedBytes,
    freedKb: Number((freedBytes / 1024).toFixed(2)), syncPromise
  };
}
