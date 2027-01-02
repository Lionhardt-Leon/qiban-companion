/* Isolated Assistant Layer 1 whitebox core memory & Layer 2 cross-session history recall client (zero DOM). */

import { loadAppStore } from './storage.js';

export const ASSISTANT_MEMORY_STORAGE_KEY = 'fritia_qiban_assistant_core_memory_v1';
export const ASSISTANT_MEMORY_MAX_CHARS = 500;
export const ASSISTANT_MEMORY_SCOPE = 'assistant';

export const ASSISTANT_MEMORY_CATEGORIES = Object.freeze([
  { id: 'profile', label: '身份背景' }, { id: 'preference', label: '偏好习惯' },
  { id: 'work', label: '项目与工作' }, { id: 'style', label: '输出风格' }, { id: 'other', label: '其他要点' }
].map(Object.freeze));

const VALID_CATS = new Set(ASSISTANT_MEMORY_CATEGORIES.map(c => c.id));
const CAT_LABEL = new Map(ASSISTANT_MEMORY_CATEGORIES.map(c => [c.id, c.label]));
const DAY_MS = 86_400_000;
const STOP_WORDS = new Set([
  '什么', '怎么', '为什么', '这个', '那个', '我们', '你们', '他们', '现在', '今天',
  '刚才', '一下', '一点', '已经', '可以', '没有', '不是', '就是', '还是', '或者',
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'was', 'were', 'are'
]);
const frozenPromptByConv = new Map();

export function isNativeAssistantMemoryAvailable() {
  return Boolean(globalThis.window?.QibanNative?.available && globalThis.window?.QibanProfile?.capabilities?.assistantLongTermMemory === true);
}

const useNative = opts => (opts?.nativeAvailable == null ? isNativeAssistantMemoryAvailable() : Boolean(opts.nativeAvailable));
export const countMemoryChars = text => Array.from(String(text || '')).length;
const normalizeKey = text => String(text || '').toLowerCase().replace(/\s+/g, '');
const normalizeCat = raw => (VALID_CATS.has(String(raw || '').trim().toLowerCase()) ? String(raw).trim().toLowerCase() : 'other');
const sumChars = items => items.reduce((acc, it) => acc + countMemoryChars(it.content), 0);

function normalizeItems(rawList) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const row of rawList) {
    if (!row || typeof row !== 'object' || (row.scope && row.scope !== ASSISTANT_MEMORY_SCOPE)) continue;
    const content = String(row.content || '').trim();
    if (!content) continue;
    const ts = Date.now();
    out.push({
      id: String(row.id || `am_${ts.toString(36)}_${out.length}`).slice(0, 80),
      scope: ASSISTANT_MEMORY_SCOPE,
      category: normalizeCat(row.category),
      content,
      createdAtMs: Number(row.createdAtMs) || ts,
      updatedAtMs: Number(row.updatedAtMs) || Number(row.createdAtMs) || ts
    });
  }
  return out.sort((a, b) => (a.createdAtMs - b.createdAtMs) || (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));
}

function readLocalItems(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem?.(ASSISTANT_MEMORY_STORAGE_KEY) || '[]');
    return normalizeItems(Array.isArray(parsed) ? parsed : parsed?.items);
  } catch {
    return [];
  }
}

function writeLocalItems(items, storage = globalThis.localStorage) {
  const clean = normalizeItems(items);
  try {
    storage?.setItem?.(ASSISTANT_MEMORY_STORAGE_KEY, JSON.stringify({ scope: ASSISTANT_MEMORY_SCOPE, items: clean, updatedAtMs: Date.now() }));
  } catch {}
  return clean;
}

async function postMemoryApi(path, payload, { fetchImpl = globalThis.fetch, signal = null } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch 不可用');
  const resp = await fetchImpl(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope: ASSISTANT_MEMORY_SCOPE, ...(payload || {}) }), signal
  });
  const parsed = await resp.json().catch(() => ({}));
  return { status: resp.status, ok: resp.ok, data: parsed && typeof parsed === 'object' ? parsed : {} };
}

export function formatCoreMemoryPrompt(items = []) {
  const clean = normalizeItems(items);
  if (!clean.length) return '';
  return `【助理长期核心记忆（仅办公助手生效，独立于伴侣/RPG记忆）】\n${clean.map(it => `- [${CAT_LABEL.get(it.category) || '其他要点'}] ${it.content}`).join('\n')}`;
}

export function getFrozenAssistantMemoryPrompt(conversationId, storage = globalThis.localStorage) {
  const key = String(conversationId || '__default__').trim() || '__default__';
  if (frozenPromptByConv.has(key)) return frozenPromptByConv.get(key);
  const block = formatCoreMemoryPrompt(readLocalItems(storage));
  frozenPromptByConv.set(key, block);
  return block;
}

export function resetFrozenAssistantMemoryCache(conversationId = null) {
  if (!conversationId) frozenPromptByConv.clear();
  else frozenPromptByConv.delete(String(conversationId).trim());
}

export async function hydrateAssistantCoreMemory(opts = {}) {
  const storage = opts.storage ?? globalThis.localStorage;
  if (useNative(opts)) {
    try {
      const { ok, data } = await postMemoryApi('api/assistant-memory/profile/list', {}, opts);
      if (ok && data.ok !== false) {
        const items = writeLocalItems(data.items || [], storage);
        return { ok: true, scope: ASSISTANT_MEMORY_SCOPE, items, totalChars: sumChars(items), maxChars: ASSISTANT_MEMORY_MAX_CHARS };
      }
    } catch {}
  }
  const items = readLocalItems(storage);
  return { ok: true, scope: ASSISTANT_MEMORY_SCOPE, items, totalChars: sumChars(items), maxChars: ASSISTANT_MEMORY_MAX_CHARS };
}

export const listAssistantCoreMemory = (opts = {}) => hydrateAssistantCoreMemory(opts);

export async function saveAssistantCoreMemory(entry = {}, opts = {}) {
  const storage = opts.storage ?? globalThis.localStorage;
  const content = String(entry?.content || '').trim();
  if (!content) return { ok: false, error: '记忆内容不能为空。', maxChars: ASSISTANT_MEMORY_MAX_CHARS };
  const rawId = entry?.id ? String(entry.id).trim() : '';
  const category = entry?.category ? normalizeCat(entry.category) : (rawId ? undefined : 'other');

  if (useNative(opts)) {
    const { ok, data } = await postMemoryApi('api/assistant-memory/profile/save', {
      content, ...(rawId ? { id: rawId } : {}), ...(category ? { category } : {})
    }, opts);
    if (!ok || data.ok === false) {
      return {
        ok: false, overLimit: Boolean(data.overLimit), currentChars: Number(data.currentChars) || 0,
        maxChars: Number(data.maxChars) || ASSISTANT_MEMORY_MAX_CHARS, error: String(data.error || '保存失败')
      };
    }
    await hydrateAssistantCoreMemory(opts);
    return data;
  }

  const items = readLocalItems(storage);
  const idx = rawId ? items.findIndex(it => it.id === rawId) : -1;
  const prev = idx >= 0 ? items[idx] : null;
  const currentChars = sumChars(items);
  const dup = items.find((it, i) => i !== idx && normalizeKey(it.content) === normalizeKey(content));
  if (dup) return { ok: true, item: dup, duplicate: true, totalChars: currentChars, maxChars: ASSISTANT_MEMORY_MAX_CHARS };

  const nextChars = currentChars - (prev ? countMemoryChars(prev.content) : 0) + countMemoryChars(content);
  if (nextChars > ASSISTANT_MEMORY_MAX_CHARS) {
    return {
      ok: false, overLimit: true, currentChars, maxChars: ASSISTANT_MEMORY_MAX_CHARS,
      error: `助理长期记忆已达 ${ASSISTANT_MEMORY_MAX_CHARS} 字上限，请先删除或精简旧条目。`
    };
  }
  const now = Number(opts.nowMs) || Date.now();
  const item = {
    id: prev ? prev.id : (rawId ? rawId.slice(0, 80) : `am_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`),
    scope: ASSISTANT_MEMORY_SCOPE, category: category || prev?.category || 'other', content,
    createdAtMs: prev ? prev.createdAtMs : now, updatedAtMs: now
  };
  writeLocalItems(prev ? items.map((it, i) => (i === idx ? item : it)) : [...items, item], storage);
  return { ok: true, item, duplicate: false, totalChars: nextChars, maxChars: ASSISTANT_MEMORY_MAX_CHARS };
}

export async function deleteAssistantCoreMemory(id, opts = {}) {
  const storage = opts.storage ?? globalThis.localStorage;
  const targetId = String(id || '').trim();
  if (useNative(opts)) {
    const { ok, data } = await postMemoryApi('api/assistant-memory/profile/delete', { id: targetId }, opts);
    if (!ok || data?.ok === false) {
      return { ok: false, deleted: false, id: targetId, error: String(data?.error || '删除失败') };
    }
    await hydrateAssistantCoreMemory(opts);
    return data;
  }
  const items = readLocalItems(storage);
  const next = targetId ? items.filter(it => it.id !== targetId) : items;
  if (next.length !== items.length) writeLocalItems(next, storage);
  return { ok: true, deleted: next.length !== items.length, id: targetId, totalChars: sumChars(next), maxChars: ASSISTANT_MEMORY_MAX_CHARS };
}

export async function clearAssistantCoreMemory(opts = {}) {
  const storage = opts.storage ?? globalThis.localStorage;
  if (useNative(opts)) {
    const { ok, data } = await postMemoryApi('api/assistant-memory/profile/clear', {}, opts);
    if (!ok || data?.ok === false) {
      return { ok: false, cleared: 0, error: String(data?.error || '清空失败') };
    }
    writeLocalItems([], storage);
    return data;
  }
  const cleared = readLocalItems(storage).length;
  writeLocalItems([], storage);
  return { ok: true, cleared, totalChars: 0, maxChars: ASSISTANT_MEMORY_MAX_CHARS };
}

function tokenizeQuery(query) {
  const lower = String(query || '').trim().toLowerCase();
  if (!lower) return [];
  const out = [];
  const seen = new Set();
  const push = tok => {
    if (!tok || STOP_WORDS.has(tok) || seen.has(tok)) return;
    seen.add(tok);
    out.push(tok);
  };
  for (const m of lower.matchAll(/[a-z0-9]{2,}|[\u4e00-\u9fff\u3400-\u4dbf]+/g)) {
    const seg = m[0];
    if (/^[a-z0-9]+$/.test(seg) || seg.length === 2) push(seg);
    else if (seg.length > 2) {
      push(seg);
      for (let i = 0; i < seg.length - 1; i++) push(seg.slice(i, i + 2));
    }
  }
  if (!out.length) {
    const stripped = lower.replace(/[^a-z0-9\u4e00-\u9fff\u3400-\u4dbf]+/g, '');
    if (stripped) out.push(stripped.slice(0, 32));
  }
  return out.slice(0, 12);
}

function buildSnippet(text, tokens) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  const lower = flat.toLowerCase();
  let best = -1;
  let hit = '';
  for (const t of tokens) {
    const idx = lower.indexOf(t);
    if (idx >= 0 && (best < 0 || idx < best)) {
      best = idx;
      hit = t;
    }
  }
  if (best < 0) return flat.length > 80 ? `${flat.slice(0, 80)}…` : flat;
  const start = Math.max(0, best - 24);
  const end = Math.min(flat.length, best + hit.length + 40);
  return `${start > 0 ? '…' : ''}${flat.slice(start, best)}**${flat.slice(best, best + hit.length)}**${flat.slice(best + hit.length, end)}${end < flat.length ? '…' : ''}`;
}

export async function recallAssistantHistory(params = {}, opts = {}) {
  const query = String(params?.query || '').trim();
  const limit = Math.max(1, Math.min(10, Math.round(Number(params?.limit) || 5)));
  const daysAgo = Number(params?.daysAgo) > 0 ? Math.round(Number(params.daysAgo)) : 0;
  const fromMsParam = Number(params?.fromMs) > 0 ? Math.round(Number(params.fromMs)) : 0;
  const toMsParam = Number(params?.toMs) > 0 ? Math.round(Number(params.toMs)) : 0;
  const excludeSessionId = String(params?.excludeSessionId || '').trim();
  if (!query) return { ok: true, engine: 'none', elapsedMs: 0, indexedMessages: 0, hits: [] };

  if (useNative(opts)) {
    const { ok, data } = await postMemoryApi('api/assistant-memory/recall', {
      query, limit, ...(daysAgo ? { daysAgo } : {}), ...(fromMsParam ? { fromMs: fromMsParam } : {}),
      ...(toMsParam ? { toMs: toMsParam } : {}), ...(excludeSessionId ? { excludeSessionId } : {})
    }, opts);
    if (ok && data.ok !== false) return data;
  }

  const t0 = Date.now();
  const now = Number(opts.nowMs) || Date.now();
  const fromMs = Math.max(fromMsParam, daysAgo > 0 ? now - daysAgo * DAY_MS : 0);
  const toMs = toMsParam > 0 ? toMsParam : Number.MAX_SAFE_INTEGER;
  const tokens = tokenizeQuery(query);
  const store = opts.store || loadAppStore(opts.storage ?? globalThis.localStorage);
  let indexedMessages = 0;
  const scored = [];
  for (const conv of (store?.conversations || []).filter(c => c && c.mode === 'assistant' && c.type === 'private')) {
    for (const m of (Array.isArray(store?.messages?.[conv.id]) ? store.messages[conv.id] : [])) {
      const text = String(m?.text || '').trim();
      if (!text || m.status === 'typing' || m.status === 'error' || (m.role !== 'user' && m.role !== 'assistant')) continue;
      indexedMessages++;
      const ts = Number(m.createdAt) || 0;
      if ((excludeSessionId && conv.id === excludeSessionId) || ts < fromMs || ts > toMs) continue;
      const lower = text.toLowerCase();
      const matched = tokens.filter(tok => lower.includes(tok)).length;
      if (!matched) continue;
      scored.push({ conv, m, text, ts, score: 0.7 * (matched / Math.max(1, tokens.length)) + 0.3 / (1 + Math.max(0, (now - ts) / DAY_MS) / 30) });
    }
  }
  scored.sort((a, b) => (b.score - a.score) || (b.ts - a.ts));
  const seen = new Set();
  const hits = [];
  for (const row of scored) {
    if (seen.has(`${row.conv.id}\0${normalizeKey(row.text)}`)) continue;
    seen.add(`${row.conv.id}\0${normalizeKey(row.text)}`);
    hits.push({
      sessionId: row.conv.id, sessionTitle: String(row.conv.title || '办公对话'), messageId: String(row.m.id || ''),
      role: row.m.role, createdAtMs: row.ts, snippet: buildSnippet(row.text, tokens), score: Math.round(row.score * 10_000) / 10_000
    });
    if (hits.length >= limit) break;
  }
  return { ok: true, engine: 'local-scan', elapsedMs: Date.now() - t0, indexedMessages, hits };
}
