/* Optional local active memory recall tool (zero DOM, frozen schema, FTS5 + CJK bigram, strict scope isolation). */

import { searchUnifiedMemory } from '../adapter/kv-cache.js';
import { loadStructuredItems, tokenizeCjk } from '../adapter/kb-memory-core.js';
import { isParallelThread, isSoulConversation, loadSoulPrefs, loadSoulVault, personaIdOf } from './soul_store.js';

export const RECALL_TOOL_NAME = 'qiban_recall_memory', MAX_RECALL_RESULTS = 4, MAX_RECALL_CHARS = 1200;

export const RECALL_TOOL_DEF = Object.freeze({
  type: 'function',
  function: Object.freeze({
    name: RECALL_TOOL_NAME,
    description: '查阅当前伴侣的过往会话卷宗、长期记忆与本机生活记录。仅在用户提及过去具体事件、日期、约定且细节拿不准时调用。',
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze({
        query: Object.freeze({ type: 'string', description: '简洁精准的检索关键词（事件名、日期、地点、称呼或物件，2~40字）' })
      }),
      required: Object.freeze(['query']),
      additionalProperties: false
    })
  })
});

export const RECALL_RULE = '【主动查档规则】仅当用户明确提及过去某次具体事件、日期、约定或历史细节，且当前记忆总目录中细节不够确定时，才调用 qiban_recall_memory 查阅卷宗；日常闲聊、当下互动或目录已有信息严禁调用。每轮最多调用 1 次；查无记录时必须如实说明记不太清了，绝不编造。';

const fmtDate = ts => {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = new Date(n < 1e11 ? n * 1000 : n);
  if (Number.isNaN(d.getTime())) return '';
  const p = v => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const normForDedup = s => String(s || '').replace(/^\[[^\]]{2,30}\]\s*/, '').toLowerCase()
  .replace(/[\s，。！？、；：“”‘’（）【】《》.,!?;:'"()\[\]{}\-_\/\\]+/g, '');

function scoreCandidate(qLower, qClauses, qTokens, hay, title = '') {
  const h = String(hay || '').toLowerCase();
  if (!h) return 0;
  let score = qLower.length >= 2 && h.includes(qLower) ? 65 : 0;
  const t = String(title || '').toLowerCase();
  if (t.length >= 2 && (qLower.includes(t) || t.includes(qLower))) score += 35;
  for (const c of qClauses) if (h.includes(c)) score += 26;
  if (qTokens.size) {
    const hTokens = tokenizeCjk(h);
    let overlap = 0;
    for (const tok of qTokens) if (hTokens.has(tok)) overlap++;
    if (overlap > 0) score += Math.min(60, overlap * 14);
  }
  return score;
}

function parseUnifiedHits(res, qLower, qClauses, qTokens) {
  const out = [];
  const push = (rawText, dateHint, ts = 0, base = 78) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    const m = clean.match(/^\[([0-9]{4}-[0-9]{2}-[0-9]{2}(?:[~～][0-9]{4}-[0-9]{2}-[0-9]{2})?)\]\s*(.*)$/);
    const body = (m ? m[2] : clean).trim();
    if (!body) return;
    const boost = Math.min(40, Math.round(scoreCandidate(qLower, qClauses, qTokens, body) * 0.4));
    out.push({ date: m ? m[1] : (dateHint || '本机档案'), text: body, score: base + boost, ts, source: 'fts5' });
  };
  if (!res) return out;
  if (typeof res === 'string') {
    let inLogs = false, idx = 0;
    for (const line of res.split(/\r?\n/)) {
      const t = line.trim();
      if (!t) continue;
      if (t.startsWith('【')) { inLogs = t.includes('生活打卡'); continue; }
      if (t.startsWith('-')) push(t.replace(/^-\s*/, ''), inLogs ? '近期打卡' : '本机档案', 0, Math.max(55, 82 - idx++ * 4));
    }
    return out;
  }
  const items = Array.isArray(res) ? res : [...(Array.isArray(res.items) ? res.items : []), ...(Array.isArray(res.life_logs) ? res.life_logs : [])];
  items.forEach((it, idx) => {
    if (!it) return;
    const body = it.detail ? `[${it.category || '打卡'}] ${it.detail}` : String(it.content || it.summary || '').trim();
    push(body, it.date || fmtDate(it.created_at || it.createdAt) || '本机档案', Number(it.created_at || it.createdAt) || 0, Math.max(55, 82 - idx * 4));
  });
  return out;
}

export async function recallMemory({
  query = '', conversation = null, character = null, storage = globalThis.localStorage,
  searchUnified = searchUnifiedMemory, now = Date.now()
} = {}) {
  if (conversation?.mode === 'assistant') return '办公模式已禁用伴侣历史档案查阅。';
  if (conversation?.type === 'group') return '群聊模式不开放私聊伴侣档案查阅。';
  const q = String(query || '').trim().slice(0, 120);
  if (!q) return '检索关键词为空，未查到相关记录。请如实告知用户，绝不要编造细节。';

  const pid = personaIdOf(character) || String(conversation?.memberIds?.[0] || '');
  const charId = String(character?.id || conversation?.memberIds?.[0] || '');
  const convId = String(conversation?.id || ''), parallel = isParallelThread(conversation);
  const qLower = q.toLowerCase(), qTokens = tokenizeCjk(qLower);
  const qClauses = qLower.split(/[\s,，、。？！?!;；:：]+/).filter(w => w.length >= 2).slice(0, 8);
  const candidates = [];

  if (typeof searchUnified === 'function' && pid) {
    try { candidates.push(...parseUnifiedHits(await searchUnified({ query: q, personaId: pid, scope: 'private', limit: 5 }), qLower, qClauses, qTokens)); }
    catch {}
  }

  const vaultBucket = pid ? loadSoulVault(storage).personas?.[pid] : null;
  for (const r of (Array.isArray(vaultBucket?.rollouts) ? vaultBucket.rollouts : [])) {
    if (!r || (!parallel && r.isolated === true) || (parallel && r.isolated === true && (!convId || r.convId !== convId))) continue;
    const moments = Array.isArray(r.moments) && r.moments.length ? `；瞬间：${r.moments.join(' / ')}` : '';
    const hay = `${r.date || ''} ${r.title || ''} ${(r.tags || []).join(' ')} ${r.mood || ''} ${r.summary || ''} ${moments}`;
    const score = scoreCandidate(qLower, qClauses, qTokens, hay, r.title || '');
    if (score > 0) {
      const text = `${r.isolated === true ? '（番外）' : ''}${r.title ? `${r.title}：` : ''}${r.summary || ''}${moments}`.trim();
      candidates.push({ date: r.date || fmtDate(r.createdAt) || '过往卷宗', text, score: score + 10, ts: Number(r.createdAt) || 0, source: 'rollout' });
    }
  }

  const allowed = new Set(['global', 'all', '']);
  if (pid) allowed.add(pid);
  if (charId) allowed.add(charId);
  for (const it of loadStructuredItems('memory', storage)) {
    if (!it || it.enabled === false || !allowed.has(String(it.scope || 'global')) || (it.expiresAt > 0 && it.expiresAt < now)) continue;
    const hay = `${it.title || ''} ${it.content || ''} ${it.why || ''} ${(it.keywords || []).join(' ')}`;
    let score = scoreCandidate(qLower, qClauses, qTokens, hay, it.title || '');
    for (const k of (it.keywords || [])) if (k && qLower.includes(k.toLowerCase())) score += 30;
    if (score > 0) {
      const why = it.why ? `（${it.why.startsWith('因为') ? it.why : `因为${it.why}`}）` : '';
      const text = `${it.title && !it.content.startsWith(it.title) ? `${it.title}：` : ''}${it.content}${why}`;
      candidates.push({ date: fmtDate(it.updatedAt || it.createdAt) || '长期记忆', text, score: score + Math.round((it.weight || 60) / 10), ts: Number(it.updatedAt || it.createdAt) || 0, source: 'memory' });
    }
  }

  if (parallel && Array.isArray(conversation?.qibanThreadNotes)) {
    for (const note of conversation.qibanThreadNotes) {
      const score = scoreCandidate(qLower, qClauses, qTokens, note);
      if (score > 0) candidates.push({ date: '本线程番外', text: String(note), score, ts: now, source: 'thread-note' });
    }
  }

  candidates.sort((a, b) => b.score - a.score || b.ts - a.ts);
  const picked = [], seenNorms = [];
  for (const cand of candidates) {
    const key = normForDedup(cand.text).slice(0, 36);
    if (!key || seenNorms.some(prev => prev === key || prev.includes(key) || key.includes(prev))) continue;
    seenNorms.push(key); picked.push(cand);
    if (picked.length >= MAX_RECALL_RESULTS) break;
  }
  if (!picked.length) return `未在历史档案中查到与「${q}」相关的记录。请如实告知用户你记不太清或没有相关记载，绝不要编造不存在的事件、日期或细节。`;
  let out = `【历史档案检索结果（关键词：${q}）】\n${picked.map((it, i) => `${i + 1}. [${it.date}] ${it.text}`).join('\n')}`;
  return out.length > MAX_RECALL_CHARS ? `${out.slice(0, MAX_RECALL_CHARS - 1).trimEnd()}…` : out;
}

export function buildRecallLocalTools({ conversation = null, character = null, storage = globalThis.localStorage, searchUnified = searchUnifiedMemory } = {}) {
  if (!isSoulConversation(conversation) || loadSoulPrefs(storage).recallTool !== true) return [];
  return [Object.freeze({
    name: RECALL_TOOL_NAME, serverName: '本地档案', toolName: RECALL_TOOL_NAME, definition: RECALL_TOOL_DEF,
    handler: async args => recallMemory({ query: args?.query || '', conversation, character, storage, searchUnified })
  })];
}
