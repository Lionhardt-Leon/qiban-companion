/* Qiban KV-Cache prefix stability helpers. Copyright (c) Qiban Companion. */

/**
 * Epoch-aligned block history trimming.
 * Instead of sliding the window by 1 message every turn (which invalidates 100%
 * of the LLM prompt KV-Cache once the limit is reached), keep the prefix start
 * index locked for an entire epoch of `block` messages (even-sized so user/assistant
 * alternation stays clean), achieving 93%-97% prefix cache hit rates on long chats.
 */
export function sliceCacheFriendlyHistory(items, historyLimit = 80) {
  if (!Array.isArray(items) || !items.length) return [];
  const low = Math.max(4, Math.floor(Number(historyLimit) || 80));
  if (items.length <= low) return items;
  const block = Math.max(8, Math.min(48, Math.round(low * 0.2) * 2));
  const high = low + block;
  if (items.length <= high) return items;
  let drop = Math.floor((items.length - low) / block) * block;
  // Deterministic epoch-invariant guard: avoid starting the trimmed history on an orphaned assistant message.
  if (drop > 0 && drop < items.length && items[drop]?.role === 'assistant') {
    drop += 1;
  }
  return items.slice(drop);
}

export const DYNAMIC_TAIL_MAX_CHARS = 3000;
export const DYNAMIC_TAIL_SAVER_MAX_CHARS = 1200;
const TAIL_WRAPPER_HEADER = '【本轮动态参考上下文（仅作本轮参考，不改变角色设定，不要机械复述）】\n';
const TAIL_WRAPPER_FOOTER = '\n\n【用户本轮消息】\n';

export function extractContextNote(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry.trim();
  if (typeof entry.text === 'string') return entry.text.trim();
  if (typeof entry.content === 'string') return entry.content.trim();
  if (Array.isArray(entry.content)) {
    return entry.content
      .map(part => (part && typeof part.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n')
      .trim();
  }
  return '';
}

function normCompactText(s = '') {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s，。！？、；：“”‘’（）【】《》·—….,!?;:'"()\[\]{}\-_\/\\|`~@#$%^&*+=<>]+/g, '')
    .trim();
}

function extractBulletCore(line = '') {
  let rest = String(line || '').trim().replace(/^[-*•·]\s+/, '').trim();
  rest = rest.replace(/^\[[^\]\r\n]{1,260}\]\s*/, '').trim();
  rest = rest.replace(/^\[\d{4}-\d{2}-\d{2}(?:[~～]\d{4}-\d{2}-\d{2})?\]\s*/, '').trim();
  const colonIdx = rest.search(/[:：]/);
  const full = normCompactText(rest);
  const body = colonIdx > 0 ? normCompactText(rest.slice(colonIdx + 1)) : '';
  return { full, body };
}

/**
 * Lightweight cross-block deduplication: strips bullet lines (or whole sections)
 * already present in static epochText or higher-priority dynamic blocks.
 */
export function dedupeTailBlock(blockText = '', referenceTexts = []) {
  const raw = String(blockText || '').trim();
  if (!raw) return '';
  const refNorms = (Array.isArray(referenceTexts) ? referenceTexts : [referenceTexts])
    .map(t => normCompactText(t))
    .filter(t => t.length >= 8);
  if (!refNorms.length) return raw;

  const isSeen = ({ full, body }) => {
    if (full.length >= 8 && refNorms.some(r => r.includes(full))) return true;
    if (body.length >= 12 && refNorms.some(r => r.includes(body))) return true;
    const sig = body.length >= 48 ? body.slice(0, 48) : (full.length >= 48 ? full.slice(0, 48) : '');
    if (sig && refNorms.some(r => r.includes(sig))) return true;
    return false;
  };

  const sections = raw.split(/\n{2,}/);
  const keptSections = [];
  for (const sec of sections) {
    const lines = sec.split('\n');
    const bulletIndices = [];
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*[-*•·]\s+/.test(lines[i])) bulletIndices.push(i);
    }
    if (!bulletIndices.length) {
      const cleanSec = normCompactText(sec.replace(/^【[^】]{1,40}】\s*/, ''));
      if (cleanSec.length >= 8 && refNorms.some(r => r.includes(cleanSec))) continue;
      keptSections.push(sec);
      if (cleanSec.length >= 8) refNorms.push(cleanSec);
      continue;
    }
    const headerLines = lines.slice(0, bulletIndices[0]);
    const keptBullets = [];
    for (const idx of bulletIndices) {
      const line = lines[idx];
      const core = extractBulletCore(line);
      if (isSeen(core)) continue;
      keptBullets.push(line);
      if (core.full.length >= 8) refNorms.push(core.full);
    }
    if (keptBullets.length) {
      keptSections.push([...headerLines, ...keptBullets].join('\n'));
    }
  }
  return keptSections.join('\n\n').trim();
}

function inferTailPriority(text = '') {
  const s = String(text || '').trim();
  if (s.startsWith('【当前状态卡') || s.startsWith('【状态卡】')) return { priority: 100, preserve: true };
  if (s.startsWith('【现实时间感知')) return { priority: 80, preserve: false };
  if (s.startsWith('【记忆增量')) return { priority: 70, preserve: false };
  if (s.startsWith('【本线程番外笔记')) return { priority: 65, preserve: false };
  if (s.startsWith('【面对面当前场景') || s.startsWith('【2D舞台动态')) return { priority: 50, preserve: false };
  if (s.startsWith('【智能知识库') || s.startsWith('【智能长期记忆') || s.startsWith('【动态KB')) return { priority: 35, preserve: false };
  if (s.startsWith('【本机统一记忆召回') || s.startsWith('【近期生活打卡')) return { priority: 20, preserve: false };
  return { priority: 40, preserve: false };
}

function trimTailBlockText(text = '', maxChars = 0) {
  const s = String(text || '').trim();
  if (!s || maxChars < 48) return '';
  if (s.length <= maxChars) return s;
  const lines = s.split('\n');
  if (lines.length > 1) {
    const kept = [];
    let len = 0;
    for (const line of lines) {
      const add = (kept.length ? 1 : 0) + line.length;
      if (len + add <= maxChars) {
        kept.push(line);
        len += add;
      } else {
        const remain = maxChars - len - (kept.length ? 1 : 0);
        if (remain >= 24) kept.push(`${line.slice(0, remain - 1).trimEnd()}…`);
        break;
      }
    }
    while (kept.length && (!kept[kept.length - 1].trim() || /^【[^】]+】$/.test(kept[kept.length - 1].trim()) || /^以下为/.test(kept[kept.length - 1].trim()))) {
      kept.pop();
    }
    return kept.join('\n').trim();
  }
  return `${s.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

/**
 * Attach per-turn dynamic retrieval context (RAG, long-term memory, keyword KB,
 * web search references, roundtable turn metadata) strictly to the final user
 * turn so messages[0 .. K] (system + static prefix + history) remain 100%
 * byte-identical across turns and compatible with all OpenAI/Claude/Gemini/DeepSeek relays.
 * Enforces a global dynamic tail budget (default <= 3,000 chars) while strictly preserving
 * stateCardTail (never truncated) and currentUserContent itself.
 */
export function attachDynamicTail(currentUserContent, tailBlocks = [], { maxChars = DYNAMIC_TAIL_MAX_CHARS } = {}) {
  const rawList = Array.isArray(tailBlocks) ? tailBlocks : [tailBlocks];
  const active = [];
  for (let i = 0; i < rawList.length; i++) {
    const entry = rawList[i];
    const text = extractContextNote(entry);
    if (!text) continue;
    const inferred = inferTailPriority(text);
    const hasCustomObj = entry && typeof entry === 'object' && !Array.isArray(entry);
    const priority = hasCustomObj && Number.isFinite(Number(entry.priority)) ? Number(entry.priority) : inferred.priority;
    const preserve = hasCustomObj && typeof entry.preserve === 'boolean' ? entry.preserve : inferred.preserve;
    active.push({ idx: i, text, priority, preserve });
  }
  if (!active.length) return currentUserContent;

  const cap = Number.isFinite(Number(maxChars)) && Number(maxChars) > 0 ? Math.floor(Number(maxChars)) : DYNAMIC_TAIL_MAX_CHARS;
  const bodyBudget = Math.max(0, cap - TAIL_WRAPPER_HEADER.length - TAIL_WRAPPER_FOOTER.length);
  const joinedLen = list => list.reduce((sum, item, idx) => sum + item.text.length + (idx > 0 ? 2 : 0), 0);

  while (active.length && joinedLen(active) > bodyBudget) {
    let victimPos = -1;
    for (let i = 0; i < active.length; i++) {
      if (active[i].preserve) continue;
      if (
        victimPos < 0
        || active[i].priority < active[victimPos].priority
        || (active[i].priority === active[victimPos].priority && active[i].idx > active[victimPos].idx)
      ) {
        victimPos = i;
      }
    }
    if (victimPos < 0) break;
    const excess = joinedLen(active) - bodyBudget;
    const victim = active[victimPos];
    const remain = victim.text.length - excess;
    const trimmed = remain >= 60 ? trimTailBlockText(victim.text, remain) : '';
    if (trimmed && trimmed.length < victim.text.length) {
      active[victimPos] = { ...victim, text: trimmed };
    } else {
      active.splice(victimPos, 1);
    }
  }
  if (!active.length) return currentUserContent;

  const prefix = `${TAIL_WRAPPER_HEADER}${active.map(x => x.text).join('\n\n')}${TAIL_WRAPPER_FOOTER}`;
  if (typeof currentUserContent === 'string') {
    return prefix + currentUserContent;
  }
  if (Array.isArray(currentUserContent)) {
    let attached = false;
    const parts = currentUserContent.map(part => {
      if (!attached && part && typeof part === 'object' && (part.type === 'text' || part.type === 'input_text') && typeof part.text === 'string') {
        attached = true;
        return { ...part, text: prefix + part.text };
      }
      return part;
    });
    return attached ? parts : [{ type: 'text', text: prefix.trim() }, ...parts];
  }
  return currentUserContent;
}

function normalizeMemoryPersonaId(raw) {
  const s = String(raw || '').trim();
  return (s.startsWith('qiban_') ? s.slice(6) : s).slice(0, 120);
}

const unavailableLocalRoutes = new Set();

function localRouteKey(path = '') {
  const origin = typeof location !== 'undefined' && location?.origin ? String(location.origin) : '';
  return `${origin}|${String(path || '').trim()}`;
}

export function isLocalMemoryRouteUnsupported(path = 'api/memory/search') {
  const clean = String(path || '').trim();
  if (!clean) return true;
  if (unavailableLocalRoutes.has(localRouteKey(clean))) return true;
  const win = globalThis.window;
  const cap = win?.QibanProfile?.capabilities;
  if (cap && (cap.unifiedMemory === false || cap.localMemoryApi === false)) return true;
  if (win?.QibanNative?.supportsUnifiedMemory === false) return true;
  return false;
}

export function resetLocalMemoryCircuitBreaker() {
  unavailableLocalRoutes.clear();
}

async function postLocalMemory(path, payload, timeoutMs = 300, retried = false) {
  if (typeof fetch !== 'function' || typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return null;
  if (isLocalMemoryRouteUnsupported(path)) return null;
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  try {
    const resp = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl?.signal
    });
    if (resp.status === 404 || resp.status === 405 || resp.status === 501) {
      unavailableLocalRoutes.add(localRouteKey(path));
      return null;
    }
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    if (!retried && globalThis.window?.QibanNative?.available && typeof globalThis.window?.QibanNative?.call === 'function' && !globalThis.window?.QibanAndroid) {
      const revived = await globalThis.window.QibanNative.call('ensureLoopback').catch(() => null);
      if (revived?.listening) return postLocalMemory(path, payload, Math.max(timeoutMs, 800), true);
    }
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const UNIFIED_ITEM_MAX_CHARS = 300;
export const UNIFIED_BLOCK_MAX_CHARS = 1000;
export const DEFAULT_RECALL_COOLDOWN_TURNS = 8;
const MAX_COOLDOWN_SESSIONS = 120;
const MAX_COOLDOWN_ENTRIES = 32;
const recallCooldownStore = new Map();

export function recallCooldownKey(conversation = null, scope = '') {
  const cid = typeof conversation === 'string' ? conversation.trim() : String(conversation?.id || '').trim();
  if (!cid) return '';
  if (cid.includes('::')) return cid;
  const sc = String(scope || '').trim();
  if (typeof conversation === 'object' && conversation?.mode === 'rpg') {
    const campId = String(conversation.qibanRpgCampaignId || '').trim();
    const ns = sc.startsWith('rpg:') ? sc : (campId ? `rpg:${campId}` : 'rpg:default');
    return `${ns}::${cid}`;
  }
  if (sc.startsWith('rpg:')) return `${sc}::${cid}`;
  return `companion::${cid}`;
}

export function countPriorUserTurns(prior = []) {
  let n = 0;
  for (const m of Array.isArray(prior) ? prior : []) {
    if (m && m.role === 'user' && m.status !== 'typing' && m.status !== 'error') n++;
  }
  return n;
}

export function getRecallCooldownSets(conversationOrKey, {
  prior = [], currentMsgId = '', summaryAnchor = '', windowTurns = DEFAULT_RECALL_COOLDOWN_TURNS, scope = ''
} = {}) {
  const key = recallCooldownKey(conversationOrKey, scope);
  const currentTurn = countPriorUserTurns(prior);
  const kbIds = new Set(), ftsIds = new Set();
  if (!key) return { kbIds, ftsIds, currentTurn };
  const bucket = recallCooldownStore.get(key);
  if (!bucket) return { kbIds, ftsIds, currentTurn };
  const anchor = String(summaryAnchor || '');
  if (anchor !== bucket.summaryAnchor && (anchor || bucket.summaryAnchor)) {
    recallCooldownStore.delete(key);
    return { kbIds, ftsIds, currentTurn };
  }
  const win = Math.max(0, Math.floor(Number(windowTurns) ?? DEFAULT_RECALL_COOLDOWN_TURNS));
  if (!win) return { kbIds, ftsIds, currentTurn };
  const priorUserIds = new Set();
  for (const m of Array.isArray(prior) ? prior : []) {
    if (m && m.role === 'user' && m.status !== 'typing' && m.status !== 'error' && m.id) priorUserIds.add(String(m.id));
  }
  const curId = String(currentMsgId || '');
  for (const rec of bucket.entries) {
    if (rec.turn >= currentTurn) continue;
    if (curId && rec.msgId && rec.msgId === curId) continue;
    if (currentTurn - rec.turn >= win) continue;
    if (rec.msgId && priorUserIds.size > 0 && !priorUserIds.has(rec.msgId)) continue;
    for (const id of rec.kbIds) kbIds.add(id);
    for (const id of rec.ftsIds) ftsIds.add(id);
  }
  return { kbIds, ftsIds, currentTurn };
}

export function recordRecallCooldown(conversationOrKey, {
  turn = 0, msgId = '', summaryAnchor = '', kbIds = [], ftsIds = [], scope = ''
} = {}) {
  const key = recallCooldownKey(conversationOrKey, scope);
  if (!key) return;
  const anchor = String(summaryAnchor || '');
  const curTurn = Math.max(0, Math.floor(Number(turn) || 0));
  const curMsgId = String(msgId || '');
  const kb = [...new Set((Array.isArray(kbIds) ? kbIds : []).map(x => String(x || '').trim()).filter(Boolean))];
  const fts = [...new Set((Array.isArray(ftsIds) ? ftsIds : []).map(x => String(x || '').trim()).filter(Boolean))];
  let bucket = recallCooldownStore.get(key);
  if (!bucket || bucket.summaryAnchor !== anchor) {
    bucket = { summaryAnchor: anchor, entries: [] };
  }
  const nextEntries = bucket.entries.filter(r => r.turn !== curTurn && (!curMsgId || r.msgId !== curMsgId));
  if (kb.length || fts.length) {
    nextEntries.push({ turn: curTurn, msgId: curMsgId, kbIds: kb, ftsIds: fts });
  }
  nextEntries.sort((a, b) => a.turn - b.turn);
  bucket.entries = nextEntries.slice(-MAX_COOLDOWN_ENTRIES);
  recallCooldownStore.delete(key);
  if (bucket.entries.length) {
    recallCooldownStore.set(key, bucket);
    while (recallCooldownStore.size > MAX_COOLDOWN_SESSIONS) {
      const oldest = recallCooldownStore.keys().next().value;
      if (oldest === undefined) break;
      recallCooldownStore.delete(oldest);
    }
  }
}

function matchingCooldownKeys(conversationOrId = '', scope = '') {
  const sc = String(scope || '').trim();
  if (!conversationOrId && sc) {
    const prefix = `${sc}::`;
    return [...recallCooldownStore.keys()].filter(k => k.startsWith(prefix));
  }
  if (!conversationOrId) return [...recallCooldownStore.keys()];
  if (typeof conversationOrId === 'object') {
    const exact = recallCooldownKey(conversationOrId, sc);
    return exact && recallCooldownStore.has(exact) ? [exact] : [];
  }
  const raw = String(conversationOrId).trim();
  if (!raw) return [];
  if (raw.includes('::')) return recallCooldownStore.has(raw) ? [raw] : [];
  const out = [];
  for (const k of recallCooldownStore.keys()) {
    if (k === `companion::${raw}` || k.endsWith(`::${raw}`) || (raw.startsWith('rpg:') && k.startsWith(`${raw}::`))) out.push(k);
  }
  return out;
}

export function rollbackRecallCooldown(conversationOrId, remainingMessages = [], scope = '') {
  const keys = matchingCooldownKeys(conversationOrId, scope);
  if (!keys.length) return;
  const userIdxById = new Map();
  let remUserCount = 0;
  for (const m of Array.isArray(remainingMessages) ? remainingMessages : []) {
    if (m && m.role === 'user' && m.status !== 'typing' && m.status !== 'error') {
      if (m.id) userIdxById.set(String(m.id), remUserCount);
      remUserCount++;
    }
  }
  for (const key of keys) {
    const bucket = recallCooldownStore.get(key);
    if (!bucket) continue;
    if (!remUserCount) { recallCooldownStore.delete(key); continue; }
    const kept = [];
    for (const rec of bucket.entries) {
      if (rec.msgId && userIdxById.size > 0) {
        if (!userIdxById.has(rec.msgId)) continue;
        kept.push({ ...rec, turn: userIdxById.get(rec.msgId) });
      } else if (rec.turn < remUserCount) {
        kept.push(rec);
      }
    }
    if (kept.length) bucket.entries = kept.sort((a, b) => a.turn - b.turn);
    else recallCooldownStore.delete(key);
  }
}

export function clearRecallCooldown(conversationOrId = '', scope = '') {
  for (const key of matchingCooldownKeys(conversationOrId, scope)) recallCooldownStore.delete(key);
}

export function inspectRecallCooldown(conversationOrKey, scope = '') {
  const key = recallCooldownKey(conversationOrKey, scope);
  const bucket = key ? recallCooldownStore.get(key) : null;
  if (!bucket) return null;
  return {
    key,
    summaryAnchor: bucket.summaryAnchor,
    entries: bucket.entries.map(r => ({ turn: r.turn, msgId: r.msgId, kbIds: [...r.kbIds], ftsIds: [...r.ftsIds] }))
  };
}

function clampUnifiedText(text = '', maxChars = UNIFIED_ITEM_MAX_CHARS) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s || s.length <= maxChars) return s;
  return `${s.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

export async function searchUnifiedMemory({
  query = '', personaId = '', scope = 'private', limit = 5, excludeIds = null, onSelectedIds = null
} = {}) {
  const q = String(query || '').trim().slice(0, 600);
  if (!q) return '';
  const maxItems = Math.max(1, Math.min(5, Number(limit) || 5));
  const excludeSet = excludeIds instanceof Set
    ? excludeIds
    : (Array.isArray(excludeIds) && excludeIds.length ? new Set(excludeIds.map(String)) : null);
  const fetchLimit = excludeSet && excludeSet.size ? Math.min(5, Math.max(maxItems, 5)) : maxItems;
  const data = await postLocalMemory('api/memory/search', {
    query: q,
    persona_id: normalizeMemoryPersonaId(personaId),
    scope: String(scope || 'private'),
    limit: fetchLimit
  }, 300);
  const items = Array.isArray(data?.items) ? data.items : [];
  const logs = Array.isArray(data?.life_logs) ? data.life_logs : [];
  const isRpgScope = String(scope || '').startsWith('rpg:');
  const memHeader = isRpgScope ? '【本机剧本记忆召回（独立世界索引）】' : '【本机统一记忆召回（主页／通话／通讯共享）】';
  const logHeader = '【近期生活打卡（近7天）】';
  const blocks = [];
  const selectedIds = [];
  let used = 0;

  const bullets = [];
  for (const it of items) {
    if (bullets.length >= maxItems) break;
    const body = clampUnifiedText(it?.content || '', UNIFIED_ITEM_MAX_CHARS - 2);
    if (!body) continue;
    const rawId = String(it?.id || '').trim();
    const trackId = rawId || `fts:${normCompactText(body).slice(0, 48)}`;
    if (excludeSet?.has(trackId)) continue;
    const line = `- ${body}`;
    const need = (bullets.length ? 1 : memHeader.length + 1) + line.length;
    if (used + need > UNIFIED_BLOCK_MAX_CHARS) {
      const remain = UNIFIED_BLOCK_MAX_CHARS - used - (bullets.length ? 1 : memHeader.length + 1);
      if (remain >= 24) {
        const clipped = `- ${clampUnifiedText(body, remain - 2)}`;
        bullets.push(clipped);
        selectedIds.push(trackId);
        used += (bullets.length > 1 ? 1 : memHeader.length + 1) + clipped.length;
      }
      break;
    }
    bullets.push(line);
    selectedIds.push(trackId);
    used += need;
  }
  if (bullets.length) blocks.push(`${memHeader}\n${bullets.join('\n')}`);

  const logLines = [];
  const sepLen = blocks.length ? 2 : 0;
  for (const it of logs) {
    const cat = clampUnifiedText(it?.category || '', 32);
    const detail = clampUnifiedText(it?.detail || '', Math.min(200, UNIFIED_ITEM_MAX_CHARS - 16));
    if (!cat || !detail) continue;
    const rawLogId = String(it?.id || '').trim();
    const trackId = rawLogId ? `log:${rawLogId}` : `log:${cat}:${normCompactText(detail).slice(0, 32)}`;
    if (excludeSet?.has(trackId)) continue;
    const line = `- [${cat}] ${detail}`;
    const need = (logLines.length ? 1 : sepLen + logHeader.length + 1) + line.length;
    if (used + need > UNIFIED_BLOCK_MAX_CHARS) break;
    logLines.push(line);
    selectedIds.push(trackId);
    used += need;
  }
  if (logLines.length) blocks.push(`${logHeader}\n${logLines.join('\n')}`);

  if (typeof onSelectedIds === 'function' && selectedIds.length) onSelectedIds(selectedIds);
  const out = blocks.join('\n\n');
  return out.length > UNIFIED_BLOCK_MAX_CHARS
    ? `${out.slice(0, UNIFIED_BLOCK_MAX_CHARS - 1).trimEnd()}…`
    : out;
}

const ASSISTANT_ACT_RE = /\[\s*act\s*:\s*(?:remind|event|log)\s*\|[^\[\]\r\n]*\]/gi;

export function stripAssistantTags(text = '') {
  return String(text || '').replace(ASSISTANT_ACT_RE, '').trim();
}

export async function dispatchAssistantActions({ text = '', personaId = '', characterName = '' } = {}) {
  const raw = String(text || '');
  const pid = normalizeMemoryPersonaId(personaId);
  if (!raw.trim() && !pid) return false;
  const res = await postLocalMemory('api/assistant/dispatch', {
    text: raw.slice(0, 8000),
    persona_id: pid,
    character_name: String(characterName || '').slice(0, 80)
  }, 300);
  return Boolean(res?.ok);
}

export async function pullProactiveMessages(personaId = '') {
  const res = await postLocalMemory('api/assistant/proactive', {
    persona_id: normalizeMemoryPersonaId(personaId)
  }, 300);
  return Array.isArray(res?.items) ? res.items : [];
}

const DEPTH0_KEY = 'fritia_qiban_depth0_v1';
const DEFAULT_DEPTH0 = () => ({ activeSlot: 0, frequencyPenalty: 0, slots: [{ id: 1, name: '日常去八股', content: '' }, { id: 2, name: '暧昧慢热', content: '' }, { id: 3, name: '深度特写', content: '' }] });

export function loadDepth0Config() {
  const base = DEFAULT_DEPTH0();
  try {
    if (typeof localStorage === 'undefined') return base;
    const raw = JSON.parse(localStorage.getItem(DEPTH0_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return base;
    const slots = base.slots.map((d, i) => { const s = raw.slots?.[i]; return { id: d.id, name: typeof s?.name === 'string' && s.name.trim() ? s.name : d.name, content: typeof s?.content === 'string' ? s.content : '' }; });
    const fp = Number(raw.frequencyPenalty);
    return { activeSlot: [0, 1, 2, 3].includes(Number(raw.activeSlot)) ? Number(raw.activeSlot) : 0, frequencyPenalty: Number.isFinite(fp) ? Math.max(0, Math.min(1, fp)) : 0, slots };
  } catch { return base; }
}
export function saveDepth0Config(cfg) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(DEPTH0_KEY, JSON.stringify(cfg));
    if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('qiban-depth0-updated', { detail: cfg }));
  } catch {}
}
export function wrapDepth0Brackets(text = '') {
  const s = String(text || '').trim();
  return !s ? '' : (/^(?:\([\s\S]*\)|（[\s\S]*）|\[[\s\S]*\]|【[\s\S]*】)$/.test(s) ? s : `（${s}）`);
}
export function cycleDepth0Slot(cfg = loadDepth0Config()) {
  const filled = cfg.slots.filter(s => String(s.content || '').trim()).map(s => s.id);
  if (!filled.length) { saveDepth0Config({ ...cfg, activeSlot: 0 }); return { activeSlot: 0, label: '特写: 关', notice: '请先在「设置 → 高级」填写至少一个特写预设槽位。' }; }
  const nextSlot = filled.find(id => id > cfg.activeSlot) || 0, next = { ...cfg, activeSlot: nextSlot };
  saveDepth0Config(next);
  return { activeSlot: nextSlot, label: nextSlot ? (next.slots.find(s => s.id === nextSlot)?.name || `槽${nextSlot}`) : '特写: 关', notice: '' };
}
export function applyDepth0Tail(messages, { enabled = true, config = null } = {}) {
  if (!enabled || !Array.isArray(messages) || !messages.length) return messages;
  const cfg = config || loadDepth0Config(), wrapped = cfg?.activeSlot ? wrapDepth0Brackets(cfg.slots?.find(s => s.id === cfg.activeSlot)?.content || '') : '';
  if (!wrapped) return messages;
  let lastUser = -1;
  for (let i = messages.length - 1; i >= 0; i--) { if (messages[i]?.role === 'user') { lastUser = i; break; } }
  if (lastUser < 0) return messages;
  return messages.map((m, idx) => {
    if (idx !== lastUser) return m && typeof m === 'object' ? { ...m } : m;
    if (typeof m.content === 'string') return { ...m, content: `${m.content}\n${wrapped}` };
    if (Array.isArray(m.content)) {
      const parts = m.content.map(p => (p && typeof p === 'object' ? { ...p } : p));
      let ti = -1;
      for (let j = parts.length - 1; j >= 0; j--) if (parts[j] && (parts[j].type === 'text' || parts[j].type === 'input_text') && typeof parts[j].text === 'string') { ti = j; break; }
      if (ti >= 0) parts[ti] = { ...parts[ti], text: `${parts[ti].text}\n${wrapped}` }; else parts.push({ type: 'text', text: wrapped });
      return { ...m, content: parts };
    }
    return { ...m };
  });
}
export function initDepth0UI() {
  if (typeof document === 'undefined' || document.getElementById('qiban-depth0-btn')) return;
  const st = document.createElement('style');
  st.textContent = `.qiban-d0-pill{border:1px solid rgba(99,102,241,.28);background:rgba(148,163,184,.16);color:#64748b;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:600;white-space:nowrap;cursor:pointer}.qiban-d0-pill.is-on{background:#4f46e5;color:#fff;border-color:#4f46e5}.qiban-d0-box{margin-top:14px;padding:12px;border:1px solid rgba(148,163,184,.28);border-radius:12px}.qiban-d0-slot{margin-top:8px;display:flex;flex-direction:column;gap:5px}.qiban-d0-row{display:flex;gap:6px;align-items:center}.qiban-d0-row input{flex:1;padding:5px 8px;border:1px solid rgba(148,163,184,.35);border-radius:8px;font-size:12px}.qiban-d0-slot textarea{width:100%;min-height:84px;padding:8px;border:1px solid rgba(148,163,184,.35);border-radius:8px;font-size:12px;resize:vertical;box-sizing:border-box}`;
  document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'qiban-depth0-btn'; btn.type = 'button'; btn.className = 'qiban-d0-pill';
  const syncBtn = () => { const c = loadDepth0Config(), s = c.slots.find(x => x.id === c.activeSlot && String(x.content || '').trim()); btn.classList.toggle('is-on', Boolean(s)); btn.textContent = s ? s.name : '特写: 关'; };
  btn.addEventListener('click', () => { const r = cycleDepth0Slot(); syncBtn(); if (r.notice) (window.QibanNative?.notice ? window.QibanNative.notice(r.notice) : alert(r.notice)); });
  document.querySelector('.composer-tools')?.appendChild(btn); syncBtn();
  document.addEventListener('qiban-depth0-updated', syncBtn);
  const adv = document.querySelector('.settings-view[data-settings-view="advanced"] .form-actions');
  if (!adv || document.getElementById('qiban-d0-settings')) return;
  const cfg = loadDepth0Config(), box = document.createElement('section'); box.id = 'qiban-d0-settings'; box.className = 'qiban-d0-box';
  box.innerHTML = `<strong style="font-size:13px">Depth 0 阅后即焚预设（3 槽 · 不限字数）</strong><div class="qiban-d0-row" style="margin-top:8px"><span style="font-size:12px">频率惩罚</span><input id="qiban-d0-fp" type="range" min="0" max="1" step="0.05" value="${cfg.frequencyPenalty}" style="max-width:140px"><output id="qiban-d0-fp-val" style="font-size:12px">${cfg.frequencyPenalty.toFixed(2)}</output></div>` +
    cfg.slots.map(s => `<div class="qiban-d0-slot"><div class="qiban-d0-row"><span style="font-size:12px;font-weight:600">槽${s.id}</span><input data-d0-name="${s.id}" type="text"><button type="button" class="btn" data-d0-clear="${s.id}" style="padding:3px 8px;font-size:11px">清空</button></div><textarea data-d0-content="${s.id}" rows="4" placeholder="粘贴长文本预设（不限字数，发包临时追加到末尾，不入历史）"></textarea></div>`).join('');
  adv.parentElement.insertBefore(box, adv);
  for (const s of cfg.slots) { box.querySelector(`[data-d0-name="${s.id}"]`).value = s.name; box.querySelector(`[data-d0-content="${s.id}"]`).value = s.content; }
  const persist = () => {
    const cur = loadDepth0Config(); cur.frequencyPenalty = Number(box.querySelector('#qiban-d0-fp').value) || 0;
    box.querySelector('#qiban-d0-fp-val').textContent = cur.frequencyPenalty.toFixed(2);
    cur.slots = cur.slots.map(s => ({ id: s.id, name: box.querySelector(`[data-d0-name="${s.id}"]`).value.trim() || `槽${s.id}`, content: box.querySelector(`[data-d0-content="${s.id}"]`).value }));
    saveDepth0Config(cur);
  };
  box.addEventListener('input', persist);
  box.querySelectorAll('[data-d0-clear]').forEach(b => b.addEventListener('click', () => { box.querySelector(`[data-d0-content="${b.dataset.d0Clear}"]`).value = ''; persist(); }));
}

function mapUnifiedMemoryItems(items = [], limit = 200) {
  const mapped = [];
  for (const item of (Array.isArray(items) ? items : []).slice(0, limit)) {
    if (!item || item.enabled === false) continue;
    const rawId = String(item.id || '').trim();
    const content = String(item.content || '').trim();
    if (!rawId || !content) continue;
    const title = String(item.title || '').trim();
    const text = title && !content.startsWith(title) ? `${title}：${content}` : content;
    const rawScope = String(item.scope || 'global').trim();
    const isGlobal = !rawScope || rawScope === 'global' || rawScope === 'all';
    const isGroup = rawScope.startsWith('group:');
    mapped.push({
      id: rawId.startsWith('chat:') ? rawId : `chat:${rawId}`,
      persona_id: isGlobal ? 'global' : (isGroup ? '' : normalizeMemoryPersonaId(rawScope)),
      scope: isGlobal ? 'global' : (isGroup ? rawScope : 'private'),
      source: 'chat',
      content: text.slice(0, 4000),
      importance: Math.max(0.2, Math.min(2.0, (Number(item.weight) || 60) / 50)),
      created_at: Math.floor((Number(item.createdAt) || Date.now()) / 1000)
    });
  }
  return mapped;
}

export async function upsertUnifiedMemoryItems(items = []) {
  if (!Array.isArray(items) || !items.length) return false;
  const mapped = mapUnifiedMemoryItems(items, 64);
  if (!mapped.length) return false;
  const res = await postLocalMemory('api/memory/upsert', { items: mapped }, 300);
  return Boolean(res?.ok);
}

export async function replaceChatUnifiedMemoryItems(items = []) {
  const mapped = mapUnifiedMemoryItems(Array.isArray(items) ? items : [], 2000);
  const res = await postLocalMemory('api/memory/replace_chat', { items: mapped }, 3000);
  return Boolean(res?.ok);
}

export async function deleteUnifiedMemoryItems(ids = []) {
  const clean = [...new Set((Array.isArray(ids) ? ids : [ids]).map(x => String(x || '').trim()).filter(Boolean))].slice(0, 200);
  if (!clean.length) return false;
  const res = await postLocalMemory('api/memory/delete', { ids: clean }, 300);
  return Boolean(res?.ok);
}

export async function upsertRpgUnifiedMemoryItems(campaignId = '', items = []) {
  const cid = String(campaignId || '').trim().slice(0, 80);
  if (!cid || !Array.isArray(items) || !items.length) return false;
  const scope = `rpg:${cid}`;
  const mapped = [];
  for (const item of items.slice(0, 64)) {
    if (!item || item.enabled === false) continue;
    const rawId = String(item.id || '').trim().slice(0, 64);
    const content = String(item.content || '').trim();
    if (!rawId || !content) continue;
    const title = String(item.title || '').trim();
    const text = title && !content.startsWith(title) ? `${title}：${content}` : content;
    mapped.push({
      id: `${scope}:${rawId}`,
      persona_id: '',
      scope,
      source: 'rpg',
      content: text.slice(0, 4000),
      importance: Math.max(0.2, Math.min(2.0, (Number(item.weight) || 75) / 50)),
      created_at: Math.floor((Number(item.createdAt) || Date.now()) / 1000)
    });
  }
  if (!mapped.length) return false;
  const res = await postLocalMemory('api/memory/upsert', { items: mapped }, 300);
  return Boolean(res?.ok);
}

export async function deleteUnifiedMemoryScope(scope = '') {
  const clean = String(scope || '').trim();
  if (!clean.startsWith('rpg:') || clean.length <= 4 || clean.length > 120) return false;
  const res = await postLocalMemory('api/memory/delete_scope', { scope: clean }, 300);
  return Boolean(res?.ok);
}
