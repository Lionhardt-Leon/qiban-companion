/* Phase 2 background memory fusion & high-density directory engine (zero DOM, atomic rollback, tombstone/lock safe). */

import { loadStructuredItems, normalizeItem } from '../adapter/kb-memory-core.js';
import { deleteUnifiedMemoryItems } from '../adapter/kv-cache.js';
import { isLockedMemory, persistStructuredItems } from './kb_memory_service.js';
import { requestLlmCompletion } from './llm_request.js';
import { flushNativeSettings, getSettings, resolveBackgroundLightProvider } from './settings.js';
import { recordDiagEvent } from './diag_logger.js';
import { hasMemoryTombstone, loadSoulPrefs, loadSoulVault, memoryFingerprint, personaIdOf, saveSoulVault } from './soul_store.js';
import { FUSION_FACET_FROM_CAT, parseFusionJsonPayload } from './companion_memory_hygiene.js';

export const FUSION_MIN_ROLLOUTS = 4, FUSION_INTERVAL_MS = 7 * 24 * 3600 * 1000, MAX_FUSION_ROLLOUTS = 8;
export const MAX_FUSION_MEMORIES = 60, MAX_FUSION_OPS = 12, MAX_DIR_CHARS = 900, CONCERN_TTL_MS = 21 * 24 * 3600 * 1000;
export const DIRECTORY_SECTIONS = Object.freeze(['【关系基线】', '【称呼与雷区】', '【偏好习惯】', '【共同回忆索引】', '【近期心事】', '【可查档主题】']);

export const FUSION_SYSTEM_PROMPT = `你是伴侣长期记忆档案整理器。将当前总目录、现有记忆条目与新增主线卷宗融合，更新结构化记忆并重写一份高密度总目录。
严格规则：
1. 严禁输出 JSON、代码围栏、寒暄或解释。严禁编造输入中不存在的事实、日期或约定。
2. 第一部分输出最多 12 行记忆操作（若无需增删改，只写一行：无）：
   + 分类 | 标题 | 内容 | 来由
   ~ m编号 | 新内容 | 来由
   - m编号 | 原因
   分类仅限：雷区、偏好、回忆、心事。严禁修改或删除标注 [锁] 的用户锁定条目。
3. 随后单独一行输出：===目录===
4. 在 ===目录=== 之后输出 500~800 字高密度总目录，严格包含以下 6 个固定小标题：
   【关系基线】【称呼与雷区】【偏好习惯】【共同回忆索引】【近期心事】【可查档主题】
   其中【共同回忆索引】每条使用“YYYY-MM-DD 事件名”格式，便于后续按日期查档。
5. 若当前总目录注明为用户手工修订版，尽量保留用户原话与语气，仅在必要处做增补与微调。`;

const FACET_LABELS = Object.freeze({ taboo: '雷区', habit: '偏好', bond: '回忆', concern: '心事' });
const FACET_DEFAULTS = Object.freeze({
  taboo: { category: 'preference', weight: 90, activation: 'always' },
  habit: { category: 'preference', weight: 75, activation: 'keyword' },
  bond: { category: 'experience', weight: 78, activation: 'keyword' },
  concern: { category: 'daily', weight: 72, activation: 'keyword' }
});

const inFlightFusion = new Set();
const toMs = d => (d instanceof Date && !Number.isNaN(d.getTime()) ? d.getTime() : (Number(d) || Date.now()));
const clamp = (s, lim) => String(s || '').trim().slice(0, lim);
const revOf = dir => (Number.isFinite(Number(dir?.rev)) ? Math.floor(Number(dir.rev)) : 0);

export const isFusionInFlight = pid => Boolean(pid && inFlightFusion.has(String(pid)));

export function truncateAtSentence(text = '', maxChars = MAX_DIR_CHARS) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  const sub = s.slice(0, maxChars);
  let cut = -1;
  for (const mark of ['。', '！', '？', '\n', '；', '!', '?']) {
    const idx = sub.lastIndexOf(mark);
    if (idx > cut) cut = idx;
  }
  return cut >= Math.floor(maxChars * 0.45) ? sub.slice(0, sub[cut] === '\n' ? cut : cut + 1).trim() : sub.trim();
}

export function evaluateFusionTrigger({ pid = '', storage = globalThis.localStorage, date = new Date(), inCall = false, force = false } = {}) {
  const key = clamp(pid, 100);
  const empty = (reason, extra = {}) => ({ shouldRun: false, reason, pid: key, pendingCount: 0, pendingRollouts: [], lastFusedAt: 0, ...extra });
  if (!key) return empty('missing-pid');
  if (inCall) return empty('in-call');
  if (inFlightFusion.has(key)) return empty('in-flight');
  if (!force && loadSoulPrefs(storage).autoFusion === false) return empty('disabled');

  const bucket = loadSoulVault(storage).personas?.[key] || {};
  const pending = (Array.isArray(bucket.rollouts) ? bucket.rollouts : []).filter(r => r && r.isolated !== true && r.fused !== true);
  const lastFusedAt = Math.max(0, Number(bucket.lastFusedAt || bucket.directory?.updatedAt) || 0);
  const batch = pending.slice(0, MAX_FUSION_ROLLOUTS);
  if (!pending.length) return empty('no-pending', { lastFusedAt });
  if (force) return { shouldRun: true, reason: 'manual', pid: key, pendingCount: pending.length, pendingRollouts: batch, lastFusedAt };

  const nowMs = toMs(date);
  if (pending.length >= FUSION_MIN_ROLLOUTS) return { shouldRun: true, reason: 'count-threshold', pid: key, pendingCount: pending.length, pendingRollouts: batch, lastFusedAt };
  const oldestTs = pending.reduce((m, r) => (Number(r.createdAt) > 0 && Number(r.createdAt) < m ? Number(r.createdAt) : m), nowMs);
  const refTs = lastFusedAt > 0 ? lastFusedAt : oldestTs;
  if (refTs > 0 && nowMs - refTs >= FUSION_INTERVAL_MS) return { shouldRun: true, reason: 'interval-threshold', pid: key, pendingCount: pending.length, pendingRollouts: batch, lastFusedAt };
  return empty('below-threshold', { pendingCount: pending.length, pendingRollouts: batch, lastFusedAt });
}

function selectFusionMemories(allItems = [], pid = '', charId = '', nowMs = Date.now()) {
  const allowed = new Set(['global', 'all', '']);
  if (pid) allowed.add(pid);
  if (charId) allowed.add(charId);
  return (Array.isArray(allItems) ? allItems : [])
    .filter(it => it && it.enabled !== false && allowed.has(String(it.scope || 'global')) && !(it.expiresAt > 0 && it.expiresAt < nowMs))
    .sort((a, b) => ((b.scope === pid ? 1 : 0) - (a.scope === pid ? 1 : 0)) || (b.weight || 0) - (a.weight || 0) || (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, MAX_FUSION_MEMORIES);
}

export function buildFusionPrompt({ characterName = '伙伴', directory = null, memories = [], rollouts = [] } = {}) {
  const dirNote = directory?.editedByUser ? '（用户手工修订版：请尽量保留用户原话，仅在必要处做增补）\n' : '';
  const secA = `A. 当前总目录（角色：${characterName || '伙伴'}）\n${dirNote}${clamp(directory?.text || '', 2400) || '（暂无总目录，请根据现有记忆与新增卷宗新建）'}`;
  const memLines = memories.slice(0, MAX_FUSION_MEMORIES).map((it, idx) => {
    const fLbl = FACET_LABELS[it.facet] || (it.category === 'daily' ? '心事' : (['experience', 'promise', 'emotion'].includes(it.category) ? '回忆' : '偏好'));
    return `m${idx + 1}${isLockedMemory(it) ? ' [锁]' : ''} [${fLbl}] ${clamp(it.title, 40)}｜${clamp(it.content, 180)}${it.why ? `（来由：${clamp(it.why, 80)}）` : ''}`;
  });
  const rollLines = rollouts.slice(0, MAX_FUSION_ROLLOUTS).map((r, idx) => {
    const tags = Array.isArray(r.tags) && r.tags.length ? ` 标签:${r.tags.join('、')}` : '';
    const moments = Array.isArray(r.moments) && r.moments.length ? `\n   瞬间：${r.moments.join('；')}` : '';
    return `r${idx + 1} [${r.date || '未知日期'}] ${clamp(r.title, 40)}${tags}${r.mood ? ` 心情:${r.mood}` : ''}\n   摘要：${clamp(r.summary, 360)}${moments}`;
  });
  return [
    { role: 'system', content: FUSION_SYSTEM_PROMPT },
    { role: 'user', content: `${secA}\n\nB. 现有记忆条目（最多 60 条，标注 [锁] 禁止改删）\n${memLines.join('\n') || '（无）'}\n\nC. 新增主线卷宗（最多 8 份）\n${rollLines.join('\n') || '（无）'}` }
  ];
}

export function parseFusionOutput(rawText = '') {
  const cleaned = String(rawText || '').replace(/<(?:think|reasoning)>[\s\S]*?<\/(?:think|reasoning)>/gi, '')
    .trim().replace(/^```[a-zA-Z0-9_-]*\s*/i, '').replace(/\s*```$/, '').trim();
  const sep = cleaned.match(/^\s*===目录===\s*$/m);
  if (!sep || sep.index == null) {
    return parseFusionJsonPayload(cleaned, { directorySections: DIRECTORY_SECTIONS, maxOps: MAX_FUSION_OPS, maxDirChars: MAX_DIR_CHARS, truncateFn: truncateAtSentence });
  }

  const opsPart = cleaned.slice(0, sep.index).trim();
  const dirRaw = cleaned.slice(sep.index + sep[0].length).trim();
  const matchedSections = DIRECTORY_SECTIONS.filter(h => dirRaw.includes(h)).length;
  if (matchedSections < 4) return null;
  const directoryText = truncateAtSentence(dirRaw, MAX_DIR_CHARS);
  if (directoryText.length < 20) return null;

  const ops = [];
  for (const rawLine of opsPart.split(/\r?\n/)) {
    if (ops.length >= MAX_FUSION_OPS) break;
    const line = rawLine.trim();
    if (!line || /^(?:无|无变更|（无）|\(无\)|none)$/i.test(line)) continue;
    if (line.startsWith('+')) {
      const p = line.slice(1).split(/[|｜]/).map(s => s.trim());
      const facet = FUSION_FACET_FROM_CAT[p[0]?.toLowerCase?.()] || FUSION_FACET_FROM_CAT[p[0]] || '';
      const title = clamp(p[1], 80), content = clamp(p[2], 600), why = clamp(p[3], 160);
      if (facet && title && content) ops.push({ op: 'add', facet, title, content, why });
    } else if (line.startsWith('~')) {
      const m = line.match(/^~\s*(m\d+)\s*[|｜]\s*(.+)$/i);
      if (!m) continue;
      const p = m[2].split(/[|｜]/).map(s => s.trim()), content = clamp(p[0], 600), why = clamp(p[1], 160);
      if (content) ops.push({ op: 'update', ref: m[1].toLowerCase(), content, why });
    } else if (line.startsWith('-')) {
      const m = line.match(/^-\s*(m\d+)(?:\s*[|｜]\s*(.*))?$/i);
      if (m) ops.push({ op: 'delete', ref: m[1].toLowerCase(), reason: clamp(m[2], 160) });
    }
  }
  return { ops, directoryText, matchedSections };
}

export function applyFusionOps({ ops = [], existingItems = [], indexedMemories = null, pid = '', storage = globalThis.localStorage, now = Date.now() } = {}) {
  const refToId = new Map();
  (Array.isArray(indexedMemories) ? indexedMemories : existingItems).forEach((it, idx) => { if (it?.id) refToId.set(`m${idx + 1}`, it.id); });
  const items = (Array.isArray(existingItems) ? existingItems : []).map(it => ({ ...it }));
  const existingFps = new Set(items.map(it => `${it.scope || 'global'}::${memoryFingerprint(it)}`));
  let added = 0, updated = 0, deleted = 0, skippedLocked = 0, skippedTombstone = 0, skippedInvalid = 0;

  for (const op of (Array.isArray(ops) ? ops : []).slice(0, MAX_FUSION_OPS)) {
    if (!op || typeof op !== 'object') continue;
    if (op.op === 'add') {
      const meta = FACET_DEFAULTS[op.facet];
      if (!meta || !op.title || !op.content) { skippedInvalid++; continue; }
      const cand = {
        title: op.title, content: op.content, why: op.why || '', facet: op.facet, category: meta.category,
        weight: meta.weight, activation: meta.activation, scope: pid || 'global', source: 'ai-fusion',
        createdAt: now, updatedAt: now, ...(op.facet === 'concern' ? { expiresAt: now + CONCERN_TTL_MS } : {})
      };
      if (pid && hasMemoryTombstone(pid, cand, storage)) { skippedTombstone++; continue; }
      const fpKey = `${cand.scope}::${memoryFingerprint(cand)}`;
      if (existingFps.has(fpKey)) { skippedInvalid++; continue; }
      const norm = normalizeItem(cand, 'memory');
      if (!norm) { skippedInvalid++; continue; }
      existingFps.add(fpKey); items.push(norm); added++;
    } else if (op.op === 'update' || op.op === 'delete') {
      const targetId = refToId.get(String(op.ref || '').toLowerCase());
      const idx = targetId ? items.findIndex(x => x.id === targetId) : -1;
      if (idx < 0) { skippedInvalid++; continue; }
      if (isLockedMemory(items[idx])) { skippedLocked++; continue; }
      if (op.op === 'delete') { items.splice(idx, 1); deleted++; continue; }
      const merged = normalizeItem({ ...items[idx], content: op.content, ...(op.why ? { why: op.why } : {}), source: 'ai-fusion', updatedAt: now }, 'memory');
      if (!merged) { skippedInvalid++; continue; }
      items[idx] = { ...merged, createdAt: items[idx].createdAt || now, updatedAt: now }; updated++;
    }
  }
  return { items, added, updated, deleted, skippedLocked, skippedTombstone, skippedInvalid };
}

export async function maybeRunMemoryFusion({
  pid = '', character = null, inCall = false, force = false, date = new Date(),
  chatSettings = null, advancedSettings = null, lightModel = '', useLightModel = true,
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage, flush = flushNativeSettings
} = {}) {
  const key = clamp(pid || personaIdOf(character), 100);
  const plan = evaluateFusionTrigger({ pid: key, storage, date, inCall, force });
  if (!plan.shouldRun) return { ran: false, reason: plan.reason, pid: key, pendingCount: plan.pendingCount };

  inFlightFusion.add(key);
  const startedAt = Date.now(), nowMs = toMs(date), charId = String(character?.id || '');
  try {
    const bucketSnap = loadSoulVault(storage).personas?.[key] || {};
    const promptMems = selectFusionMemories(loadStructuredItems('memory', storage), key, charId, nowMs);
    const prompt = buildFusionPrompt({ characterName: character?.name || '伙伴', directory: bucketSnap.directory || null, memories: promptMems, rollouts: plan.pendingRollouts });
    const resolved = resolveBackgroundLightProvider(chatSettings || getSettings(storage), { lightModel, useLightModel, advancedSettings, storage });
    const raw = await requestLlmCompletion({
      settings: resolved.settings, provider: resolved.provider, messages: prompt, reasoningEffort: 'disabled', fetchImpl,
      body: { stream: false, temperature: 0.25, max_tokens: 1800, __qibanDepth0: false, __qibanDiagKind: 'fusion', __qibanBackground: true }
    });
    const parsed = parseFusionOutput(raw);
    if (!parsed) {
      recordDiagEvent({ kind: 'summary', ok: false, totalMs: Date.now() - startedAt, error: 'fusion parse-failed (atomic rollback)' });
      return { ran: false, failed: true, reason: 'parse-failed', pid: key };
    }
    const applied = applyFusionOps({ ops: parsed.ops, existingItems: loadStructuredItems('memory', storage), indexedMemories: promptMems, pid: key, storage, now: nowMs });
    const latestVault = loadSoulVault(storage);
    const bucket = latestVault.personas[key] && typeof latestVault.personas[key] === 'object' ? { ...latestVault.personas[key] } : {};
    const prevDir = bucket.directory && typeof bucket.directory === 'object' ? bucket.directory : null;
    const prevText = clamp(prevDir?.text || '', MAX_DIR_CHARS + 100);
    const nextDir = { text: parsed.directoryText, rev: revOf(prevDir) + 1, updatedAt: nowMs, editedByUser: false, ...(prevText ? { prevText, prevUpdatedAt: Number(prevDir?.updatedAt) || 0 } : {}) };
    const usedIds = new Set(plan.pendingRollouts.map(r => r.id));
    latestVault.personas[key] = { ...bucket, directory: nextDir, rollouts: (Array.isArray(bucket.rollouts) ? bucket.rollouts : []).map(r => (r && usedIds.has(r.id) ? { ...r, fused: true } : r)), lastFusedAt: nowMs };
    if (applied.added || applied.updated || applied.deleted) persistStructuredItems(applied.items, 'memory', storage);
    saveSoulVault(latestVault, storage); flush?.();
    recordDiagEvent({ kind: 'summary', ok: true, model: resolved.model || '', totalMs: Date.now() - startedAt, detail: `Phase2 融合 ${usedIds.size} 卷宗 → dir v${nextDir.rev} (+${applied.added}/~${applied.updated}/-${applied.deleted}${resolved.switched ? ' · 轻量模型' : ''})` });
    return { ran: true, pid: key, directory: nextDir, fusedRolloutIds: [...usedIds], ops: applied, matchedSections: parsed.matchedSections, modelUsed: resolved.model, lightModelSwitched: resolved.switched };
  } catch (err) {
    recordDiagEvent({ kind: 'summary', ok: false, totalMs: Date.now() - startedAt, error: String(err?.message || err) });
    return { ran: false, failed: true, reason: 'error', pid: key, error: String(err?.message || err) };
  } finally { inFlightFusion.delete(key); }
}

export const runManualFusion = (opts = {}) => maybeRunMemoryFusion({ ...opts, force: true, inCall: false });

export function saveUserDirectoryEdit(pid, text, storage = globalThis.localStorage, flush = flushNativeSettings) {
  const key = clamp(pid, 100), nextText = clamp(text, MAX_DIR_CHARS + 300);
  if (!key) return null;
  const vault = loadSoulVault(storage), bucket = vault.personas[key] && typeof vault.personas[key] === 'object' ? { ...vault.personas[key] } : {};
  const prev = bucket.directory && typeof bucket.directory === 'object' ? bucket.directory : null;
  const prevText = clamp(prev?.text || '', MAX_DIR_CHARS + 300);
  const directory = { text: nextText, rev: revOf(prev) + 1, updatedAt: Date.now(), editedByUser: true, ...(prevText && prevText !== nextText ? { prevText } : (prev?.prevText ? { prevText: prev.prevText } : {})) };
  vault.personas[key] = { ...bucket, directory }; saveSoulVault(vault, storage); flush?.();
  return directory;
}

export function undoLastDirectoryFusion(pid, storage = globalThis.localStorage, flush = flushNativeSettings) {
  const key = clamp(pid, 100), vault = loadSoulVault(storage), bucket = vault.personas[key];
  const prevText = clamp(bucket?.directory?.prevText || '', MAX_DIR_CHARS + 300);
  if (!key || !prevText) return null;
  const directory = { text: prevText, rev: revOf(bucket.directory) + 1, updatedAt: Date.now(), editedByUser: false };
  vault.personas[key] = { ...bucket, directory }; saveSoulVault(vault, storage); flush?.();
  return directory;
}

export function deletePersonaRollout(pid, rolloutId, storage = globalThis.localStorage, flush = flushNativeSettings, deleteUnified = deleteUnifiedMemoryItems) {
  const key = clamp(pid, 100), vault = loadSoulVault(storage), bucket = vault.personas[key];
  if (!key || !rolloutId || !Array.isArray(bucket?.rollouts)) return false;
  const next = bucket.rollouts.filter(r => r?.id !== rolloutId);
  if (next.length === bucket.rollouts.length) return false;
  vault.personas[key] = { ...bucket, rollouts: next }; saveSoulVault(vault, storage); flush?.();
  if (typeof deleteUnified === 'function' && (deleteUnified !== deleteUnifiedMemoryItems || storage === globalThis.localStorage)) {
    const rid = String(rolloutId).trim();
    void deleteUnified([rid.startsWith('chat:') ? rid : `chat:${rid}`]);
  }
  return true;
}
