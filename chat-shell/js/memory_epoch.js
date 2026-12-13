/* Pure memory epoch snapshot & mid-chat KV-Cache freeze helpers (zero DOM, imports soul_store only). */

import { isParallelThread, isSoulConversation, loadSoulVault, personaIdOf, shortHash } from './soul_store.js';

export const EPOCH_IDLE_MS = 6 * 3600 * 1000;
export const EPOCH_MAX_CHARS = 2400;
export const DELTA_MAX_CHARS = 400;
export const FACET_ORDER = Object.freeze(['taboo', 'habit', 'bond', 'concern']);

export const FACET_META = Object.freeze({
  taboo: { id: 'taboo', label: '称呼雷区', desc: '称呼禁忌、敏感边界与不可触碰规则' },
  habit: { id: 'habit', label: '偏好习惯', desc: '喜好、口癖、日常与互动习惯' },
  bond: { id: 'bond', label: '共同回忆', desc: '共同经历、约定与情感羁绊' },
  concern: { id: 'concern', label: '近期心事', desc: '近 21 天牵挂、计划与生活动态' }
});

export function facetOf(item = {}) {
  const explicit = typeof item?.facet === 'string' ? item.facet.trim().toLowerCase() : '';
  if (explicit && FACET_META[explicit]) return explicit;
  const cat = String(item?.category || '').trim().toLowerCase();
  if (cat === 'preference' || cat === 'core' || cat === 'intimate') return 'habit';
  if (cat === 'experience' || cat === 'promise' || cat === 'emotion') return 'bond';
  if (cat === 'daily') return 'concern';
  return 'habit';
}

export function hasValidMemEpoch(conv) {
  const ep = conv?.qibanMemEpoch;
  return Boolean(ep && typeof ep === 'object' && !Array.isArray(ep) && typeof ep.text === 'string' && Number(ep.builtAt) > 0);
}

export const getEpochPromptText = conv => (hasValidMemEpoch(conv) ? conv.qibanMemEpoch.text.trim() : '');

function filterPersonaMemories(memItems = [], pid = '', characterId = '', now = Date.now()) {
  const allowed = new Set(['global', 'all', '']);
  if (pid) allowed.add(String(pid));
  if (characterId) allowed.add(String(characterId));
  return (Array.isArray(memItems) ? memItems : []).filter(item =>
    item && item.enabled !== false && allowed.has(String(item.scope || 'global')) && !(item.expiresAt > 0 && item.expiresAt < now)
  );
}

function formatWhy(why) {
  const w = String(why || '').trim();
  if (!w) return '';
  return w.startsWith('因为') ? `（${w}）` : `（因为${w}）`;
}

function formatMemLine(item, includeFacet = true) {
  const title = String(item?.title || '').trim();
  const body = String(item?.content || '').trim();
  const main = title && body && !body.startsWith(title) ? `${title}：${body}` : (body || title);
  const tag = includeFacet ? `[${FACET_META[facetOf(item)].label}] ` : '';
  return `- ${tag}${main}${formatWhy(item?.why)}`;
}

export function computeMemRev({ directory = null, memItems = [], pid = '', characterId = '', now = Date.now() } = {}) {
  const dirText = String(directory?.text || '').trim();
  const dirRev = String(directory?.rev || directory?.updatedAt || '');
  const list = filterPersonaMemories(memItems, pid, characterId, now)
    .slice()
    .sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
  const parts = [`d:${dirRev}:${dirText}`];
  for (const it of list) {
    parts.push(`${it.id}|${facetOf(it)}|${it.weight}|${it.activation}|${it.updatedAt || 0}|${it.title || ''}|${it.content || ''}|${it.why || ''}`);
  }
  return `m_${shortHash(parts.join('\n'))}`;
}

export function buildEpochText({ directory = null, memItems = [], pid = '', characterId = '', now = Date.now(), maxChars = EPOCH_MAX_CHARS } = {}) {
  const eligible = filterPersonaMemories(memItems, pid, characterId, now);
  const byWeight = (a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0) || (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
  const taboos = eligible.filter(it => facetOf(it) === 'taboo').sort(byWeight).slice(0, 12);
  const coreAlways = eligible.filter(it => facetOf(it) !== 'taboo' && (it.activation === 'always' || Number(it.weight) >= 85)).sort(byWeight).slice(0, 16);

  const sections = [];
  const dirText = String(directory?.text || '').trim();
  if (dirText) sections.push(`【长期印象总目录】\n${dirText}`);
  if (taboos.length) sections.push(`【称呼与互动雷区（务必遵守）】\n${taboos.map(it => formatMemLine(it, false)).join('\n')}`);
  if (coreAlways.length) sections.push(`【核心印象与长期记忆（本纪元冻结快照）】\n${coreAlways.map(it => formatMemLine(it, true)).join('\n')}`);

  const full = sections.join('\n\n').trim();
  if (!full || full.length <= maxChars) return full;
  return `${full.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

export function shouldRefreshEpoch({ conversation, rev = '', lastMessageAt = 0, date = new Date(), reason = '', force = false } = {}) {
  if (!isSoulConversation(conversation)) return { refresh: false, reason: 'not-soul' };
  if (force || reason === 'manual') return { refresh: true, reason: 'manual' };
  if (reason === 'compressed') return { refresh: true, reason: 'compressed' };
  if (reason === 'new' || reason === 'fork') return { refresh: true, reason };
  if (!hasValidMemEpoch(conversation)) return { refresh: true, reason: 'initial' };
  if (conversation.qibanMemEpoch.stale === true) return { refresh: true, reason: 'stale' };

  const nowMs = date instanceof Date && !Number.isNaN(date.getTime()) ? date.getTime() : (Number(date) || Date.now());
  const prevTs = Math.max(0, Number(lastMessageAt) || 0);
  const idleMs = prevTs > 0 && nowMs >= prevTs ? nowMs - prevTs : 0;
  const revChanged = Boolean(rev) && rev !== String(conversation.qibanMemEpoch.rev || '');
  if (idleMs >= EPOCH_IDLE_MS && revChanged) return { refresh: true, reason: 'idle-6h' };
  return { refresh: false, reason: revChanged ? 'frozen-mid-chat' : 'unchanged' };
}

export function ensureMemEpoch({
  conversation, character = null, memItems = [], directory = null, lastMessageAt = 0,
  date = new Date(), reason = '', force = false, storage = globalThis.localStorage
} = {}) {
  if (!isSoulConversation(conversation)) return { refreshed: false, epoch: null, rev: '', reason: 'not-soul' };
  const pid = personaIdOf(character) || String(conversation.memberIds?.[0] || '');
  const characterId = String(character?.id || conversation.memberIds?.[0] || '');
  const dir = directory ?? (pid ? loadSoulVault(storage)?.personas?.[pid]?.directory || null : null);
  const nowMs = date instanceof Date && !Number.isNaN(date.getTime()) ? date.getTime() : (Number(date) || Date.now());
  const rev = computeMemRev({ directory: dir, memItems, pid, characterId, now: nowMs });
  const decision = shouldRefreshEpoch({ conversation, rev, lastMessageAt, date: nowMs, reason, force });
  if (!decision.refresh) return { refreshed: false, epoch: conversation.qibanMemEpoch, rev, reason: decision.reason };
  const text = buildEpochText({ directory: dir, memItems, pid, characterId, now: nowMs });
  const epoch = { rev, builtAt: nowMs, text };
  if (!Object.isFrozen(conversation)) conversation.qibanMemEpoch = epoch;
  return { refreshed: true, epoch, rev, reason: decision.reason };
}

export function buildMemDeltaBlock({
  epoch = null, directory = null, memItems = [], pid = '', characterId = '',
  limit = 5, maxChars = DELTA_MAX_CHARS, now = Date.now()
} = {}) {
  if (!epoch || typeof epoch !== 'object' || !(Number(epoch.builtAt) > 0)) return '';
  const builtAt = Number(epoch.builtAt);
  const curRev = epoch.rev ? computeMemRev({ directory, memItems, pid, characterId, now }) : '';
  if (epoch.rev && curRev === epoch.rev) return '';

  const eligible = filterPersonaMemories(memItems, pid, characterId, now);
  let changed = eligible.filter(it => Number(it.updatedAt || 0) > builtAt);
  if (!changed.length && epoch.rev && curRev !== epoch.rev) {
    const frozenText = String(epoch.text || '');
    changed = eligible.filter(it => Number(it.updatedAt || 0) >= builtAt && !frozenText.includes(String(it.content || '').slice(0, 24)));
  }
  if (!changed.length) return '';

  changed.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0) || (Number(b.weight) || 0) - (Number(a.weight) || 0));
  const picked = changed.slice(0, Math.max(1, Number(limit) || 5));
  const header = '【记忆增量（本轮新记/已修订，尚未并入前缀）】';
  let out = header;
  for (const item of picked) {
    const line = `\n${formatMemLine(item, true)}`;
    if (out.length + line.length <= maxChars) { out += line; continue; }
    const remain = maxChars - out.length - 1;
    if (remain >= 16) out += `${line.slice(0, remain).trimEnd()}…`;
    break;
  }
  return out === header ? '' : out;
}

export function buildThreadNotesBlock(conv) {
  if (!isParallelThread(conv) || !Array.isArray(conv?.qibanThreadNotes) || !conv.qibanThreadNotes.length) return '';
  const lines = conv.qibanThreadNotes.map(n => String(n || '').trim()).filter(Boolean).slice(0, 12).map(n => `- ${n}`);
  return lines.length ? `【本线程番外笔记（仅当前平行线程生效）】\n${lines.join('\n')}` : '';
}
