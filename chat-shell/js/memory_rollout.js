/* Phase 1 append-only session rollout engine (zero DOM, plain-text 6-line protocol, single-flight safe). */

import { upsertUnifiedMemoryItems } from '../adapter/kv-cache.js';
import { loadStructuredItems } from '../adapter/kb-memory-core.js';
import { createId, getConversationMessages, loadAppStore, now, saveAppStore } from './storage.js';
import { getSettings, resolveBackgroundLightProvider } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';
import { getValidHistoryMessages } from './context_summary.js';
import { recordDiagEvent } from './diag_logger.js';
import {
  isParallelThread, isSoulConversation, loadSoulPrefs, loadSoulVault, personaIdOf, saveSoulVault
} from './soul_store.js';
import { ensureMemEpoch } from './memory_epoch.js';

export const DEFAULT_IDLE_GAP_MS = 4 * 3600 * 1000, DEFAULT_MIN_MSGS = 12;
export const ROLLOUT_SYSTEM_PROMPT = `你是伴侣对话卷宗整理器。将给定对话片段提炼为 1 份可长期归档的简洁纯文本卷宗。
要求：
1. 严禁输出 JSON、代码围栏、寒暄或“总体来说/氛围温馨/增进了感情”等空洞套话。
2. 必须保留具体名词、地点、日期、称呼、关键原话、情绪来由与具体约定；严禁编造未发生的事。
3. 严格按以下 6 项纯文本行格式输出（每项以“字段名: 内容”开头）：
标题: 6~24字，点明本段核心事件
日期: YYYY-MM-DD（跨天写 YYYY-MM-DD~YYYY-MM-DD）
标签: 2~5个短词，用顿号分隔
心情: 2~12字，概括角色情绪底色
摘要: 80~320字，忠实概括事实、情绪变化与承诺（最多360字）
瞬间: 用分号或换行列出1~4条最值得记住的原话或细节（每条≤60字）`;

const FIELD_MAP = { 标题: 'title', title: 'title', 日期: 'date', date: 'date', 标签: 'tags', tags: 'tags', 心情: 'mood', mood: 'mood', 摘要: 'summary', summary: 'summary', 瞬间: 'moments', moments: 'moments' };
const inFlightRollouts = new Set();
const clamp = (s, lim) => String(s || '').trim().slice(0, lim);

function fmtDate(ts) {
  const d = new Date(Number(ts) || Date.now());
  if (Number.isNaN(d.getTime())) return '';
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const dateRangeOf = (slice = []) => {
  const first = fmtDate(slice[0]?.createdAt), last = fmtDate(slice.at(-1)?.createdAt);
  return first && last && first !== last ? `${first}~${last}` : (last || first || fmtDate(Date.now()));
};
function isIdleBreak(prevTs, nextTs, idleGapMs) {
  const a = Number(prevTs) || 0, b = Number(nextTs) || 0;
  if (a <= 0 || b <= 0 || b < a) return false;
  if (b - a >= idleGapMs) return true;
  const d1 = new Date(a), d2 = new Date(b);
  return d1.getFullYear() !== d2.getFullYear() || d1.getMonth() !== d2.getMonth() || d1.getDate() !== d2.getDate();
}

export function selectRolloutSlice({
  conversation = null, messages = [], reason = 'idle', upToId = '',
  idleGapMs = DEFAULT_IDLE_GAP_MS, minMsgs = DEFAULT_MIN_MSGS, inCall = false, date = null
} = {}) {
  const skip = (skipReason, extra = {}) => ({ shouldRun: false, advanceCursorOnly: false, skipReason, slice: [], fromId: '', toId: '', ...extra });
  if (inCall) return skip('in-call');
  if (!conversation || conversation.type !== 'private') return skip('not-private');
  const valid = getValidHistoryMessages(messages);
  if (!valid.length) return skip('empty');

  const prevCursor = String(conversation.qibanRolloutUpToId || '').trim();
  const prevIdx = prevCursor ? valid.findIndex(m => m.id === prevCursor) : -1;
  const unrolled = prevIdx >= 0 ? valid.slice(prevIdx + 1) : valid;
  if (!unrolled.length) return skip('no-new-messages');

  if (conversation.mode === 'rpg') return skip('rpg-mode');
  const isAssistant = conversation.mode === 'assistant';
  if (reason === 'compressed') {
    const anchor = String(upToId || conversation.qibanSummaryUpToId || '').trim();
    const endIdx = anchor ? unrolled.findIndex(m => m.id === anchor) : -1;
    if (endIdx < 0) return skip('already-rolled');
    const slice = unrolled.slice(0, endIdx + 1);
    if (isAssistant) return skip('assistant-mode', { advanceCursorOnly: true, toId: slice.at(-1).id });
    if (slice.length < 2) return skip('too-short');
    return { shouldRun: true, advanceCursorOnly: false, reason: 'compressed', slice, fromId: slice[0].id, toId: slice.at(-1).id };
  }

  let cutIdx = -1;
  for (let i = unrolled.length - 1; i >= 1; i--) {
    if (isIdleBreak(unrolled[i - 1].createdAt, unrolled[i].createdAt, idleGapMs)) { cutIdx = i; break; }
  }
  if (cutIdx < 0 && date != null) {
    const refMs = date instanceof Date ? date.getTime() : Number(date);
    if (isIdleBreak(unrolled.at(-1).createdAt, refMs, idleGapMs)) cutIdx = unrolled.length;
  }
  if (cutIdx < 0) return skip('no-idle-break');
  const slice = unrolled.slice(0, cutIdx);
  if (slice.length < minMsgs) return skip('below-min-msgs');
  if (isAssistant) return skip('assistant-mode', { advanceCursorOnly: true, toId: slice.at(-1).id });
  return { shouldRun: true, advanceCursorOnly: false, reason: 'idle', slice, fromId: slice[0].id, toId: slice.at(-1).id };
}

export function buildRolloutPrompt({ characterName = '伙伴', userName = '你', messages = [], dateRange = '' } = {}) {
  const lines = [];
  let chars = 0;
  for (const m of messages || []) {
    const who = m.role === 'user' ? (userName || '你') : (m.speakerName || characterName || '伙伴');
    const body = String(m.text || '').trim().slice(0, 600);
    if (!body) continue;
    const line = `${who}：${body}`;
    if (chars + line.length > 18_000) break;
    lines.push(line);
    chars += line.length + 1;
  }
  return [
    { role: 'system', content: ROLLOUT_SYSTEM_PROMPT },
    { role: 'user', content: `角色：${characterName || '伙伴'}\n用户：${userName || '你'}\n参考日期：${dateRange || dateRangeOf(messages)}\n\n【对话片段（共 ${messages.length} 条）】\n${lines.join('\n')}` }
  ];
}

export function parseRolloutText(rawText = '', { fallbackDate = '' } = {}) {
  const cleaned = String(rawText || '').replace(/<(?:think|reasoning)>[\s\S]*?<\/(?:think|reasoning)>/gi, '')
    .trim().replace(/^```[a-zA-Z0-9_-]*\s*/i, '').replace(/\s*```$/, '').trim();
  if (!cleaned) return null;
  const fields = { title: '', date: '', tags: [], mood: '', summary: '', moments: [] };
  let active = '', seenFields = 0;
  const pushMoments = text => {
    for (const part of String(text || '').split(/[;；|｜\n]+/)) {
      const m = part.replace(/^[\s\-*•·\d.、()（）]+/, '').trim().slice(0, 60);
      if (m && fields.moments.length < 4 && !fields.moments.includes(m)) fields.moments.push(m);
    }
  };
  for (const rawLine of cleaned.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^(?:[-*•·]\s*)?(?:\*\*)?(标题|日期|标签|心情|摘要|瞬间|title|date|tags|mood|summary|moments)(?:\*\*)?\s*[:：]\s*(.*)$/i);
    if (match) {
      active = FIELD_MAP[match[1].toLowerCase()] || '';
      const val = match[2].trim();
      if (active) seenFields++;
      if (active === 'title' && val) fields.title = clamp(val, 24);
      else if (active === 'date' && val) fields.date = clamp(val, 25);
      else if (active === 'mood' && val) fields.mood = clamp(val, 12);
      else if (active === 'tags' && val) fields.tags = [...new Set(val.split(/[,，、;；/|｜\s#]+/).map(t => t.trim().slice(0, 16)).filter(Boolean))].slice(0, 5);
      else if (active === 'summary' && val) fields.summary = val;
      else if (active === 'moments' && val) pushMoments(val);
      continue;
    }
    if (active === 'summary') fields.summary = fields.summary ? `${fields.summary}\n${line}` : line;
    else if (active === 'moments') pushMoments(line);
  }
  fields.summary = clamp(fields.summary, 360);
  if (seenFields < 2 || fields.summary.length < 8) return null;
  if (!fields.title) fields.title = clamp(fields.summary.split(/[。！？!?\n]/)[0], 24);
  if (!fields.date) fields.date = clamp(fallbackDate, 25);
  return fields;
}

export function refreshConversationEpoch(store, conversationId, character = null, reason = 'compressed', storage = globalThis.localStorage) {
  const cur = store || loadAppStore(storage);
  const conv = (cur.conversations || []).find(c => c.id === conversationId);
  if (!conv || !isSoulConversation(conv)) return { store: cur, refreshed: false, epoch: null };
  const clone = { ...conv };
  const res = ensureMemEpoch({ conversation: clone, character, memItems: loadStructuredItems('memory', storage), reason, storage });
  if (!res.refreshed) return { store: cur, refreshed: false, epoch: res.epoch };
  const saved = saveAppStore({ ...cur, conversations: cur.conversations.map(c => (c.id === conversationId ? clone : c)) }, storage);
  return { store: saved, refreshed: true, epoch: res.epoch };
}

export async function maybeRunMemoryRollout({
  store = null, conversationId = '', character = null, reason = 'idle', upToId = '', inCall = false,
  idleGapMs = DEFAULT_IDLE_GAP_MS, minMsgs = DEFAULT_MIN_MSGS, date = null, force = false,
  chatSettings = null, advancedSettings = null, lightModel = '', useLightModel = true, userName = '你',
  fetchImpl = globalThis.fetch, upsertUnifiedMemory = upsertUnifiedMemoryItems, storage = globalThis.localStorage
} = {}) {
  const curStore = store || loadAppStore(storage);
  const conv = (curStore.conversations || []).find(c => c.id === conversationId);
  if (!conv) return { ran: false, reason: 'not-found', store: curStore };
  if (inFlightRollouts.has(conv.id)) return { ran: false, reason: 'in-flight', store: curStore };

  const msgs = getConversationMessages(curStore, conv.id);
  const plan = selectRolloutSlice({ conversation: conv, messages: msgs, reason, upToId, idleGapMs, minMsgs, inCall, date });
  if (plan.advanceCursorOnly && plan.toId) {
    const latest = loadAppStore(storage);
    const base = (latest.conversations || []).some(c => c.id === conv.id) ? latest : curStore;
    const saved = saveAppStore({ ...base, conversations: base.conversations.map(c => (c.id === conv.id ? { ...c, qibanRolloutUpToId: plan.toId } : c)) }, storage);
    return { ran: false, cursorAdvanced: true, reason: 'assistant-mode', store: saved };
  }
  if (!plan.shouldRun) return { ran: false, reason: plan.skipReason, store: curStore };
  if (!force && loadSoulPrefs(storage).autoRollout === false) return { ran: false, reason: 'disabled', store: curStore };

  inFlightRollouts.add(conv.id);
  const startedAt = Date.now();
  try {
    const range = dateRangeOf(plan.slice);
    const prompt = buildRolloutPrompt({ characterName: character?.name || conv.title || '伙伴', userName, messages: plan.slice, dateRange: range });
    const resolved = resolveBackgroundLightProvider(chatSettings || getSettings(storage), { lightModel, useLightModel, advancedSettings, storage });
    const raw = await requestLlmCompletion({
      settings: resolved.settings, provider: resolved.provider, messages: prompt, reasoningEffort: 'disabled', fetchImpl,
      body: { stream: false, temperature: 0.2, max_tokens: 600, __qibanDepth0: false, __qibanDiagKind: 'rollout', __qibanBackground: true }
    });
    const parsed = parseRolloutText(raw, { fallbackDate: range });
    if (!parsed) return { ran: false, failed: true, reason: 'parse-failed', store: curStore };
    const pid = personaIdOf(character) || String(conv.memberIds?.[0] || 'global'), isolated = isParallelThread(conv);
    const rollout = { id: createId('rol'), pid, convId: conv.id, isolated, date: parsed.date, fromId: plan.fromId, toId: plan.toId, title: parsed.title, tags: parsed.tags, mood: parsed.mood, summary: parsed.summary, moments: parsed.moments, fused: false, createdAt: now() };
    const vault = loadSoulVault(storage);
    const bucket = vault.personas[pid] && typeof vault.personas[pid] === 'object' ? { ...vault.personas[pid] } : {};
    vault.personas[pid] = { ...bucket, rollouts: [...(Array.isArray(bucket.rollouts) ? bucket.rollouts : []), rollout] };
    saveSoulVault(vault, storage);
    const latest = loadAppStore(storage), base = (latest.conversations || []).some(c => c.id === conv.id) ? latest : curStore;
    let nextStore = saveAppStore({ ...base, conversations: base.conversations.map(c => (c.id === conv.id ? { ...c, qibanRolloutUpToId: plan.toId } : c)) }, storage);
    if (reason === 'compressed') nextStore = refreshConversationEpoch(nextStore, conv.id, character, 'compressed', storage).store;
    if (!isolated && typeof upsertUnifiedMemory === 'function') {
      const content = `${rollout.date ? `[${rollout.date}] ` : ''}${rollout.summary}${rollout.moments.length ? `\n${rollout.moments.join('；')}` : ''}`;
      void upsertUnifiedMemory([{ id: rollout.id, title: rollout.title, content, scope: pid, weight: 70, enabled: true, createdAt: rollout.createdAt }]);
    }
    recordDiagEvent({ kind: 'rollout', ok: true, model: resolved.model || '', totalMs: Date.now() - startedAt, detail: `${isolated ? '番外' : '主线'}卷宗「${rollout.title}」(${plan.slice.length}条${resolved.switched ? ' · 轻量模型' : ''})` });
    return { ran: true, rollout, store: nextStore, reason: plan.reason, modelUsed: resolved.model, lightModelSwitched: resolved.switched };
  } catch (err) {
    recordDiagEvent({ kind: 'rollout', ok: false, totalMs: Date.now() - startedAt, error: String(err?.message || err) });
    return { ran: false, failed: true, reason: 'error', store: curStore };
  } finally { inFlightRollouts.delete(conv.id); }
}
