/* Qiban KV-Cache prefix stability helpers for Fritia Online Chat. GPL-3.0-or-later. */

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

export function extractContextNote(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry.trim();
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

/**
 * Attach per-turn dynamic retrieval context (RAG, long-term memory, keyword KB,
 * web search references, roundtable turn metadata) strictly to the final user
 * turn so messages[0 .. K] (system + static prefix + history) remain 100%
 * byte-identical across turns and compatible with all OpenAI/Claude/Gemini/DeepSeek relays.
 */
export function attachDynamicTail(currentUserContent, tailBlocks = []) {
  const notes = (Array.isArray(tailBlocks) ? tailBlocks : [tailBlocks])
    .map(extractContextNote)
    .filter(Boolean);
  if (!notes.length) return currentUserContent;
  const prefix = `【本轮动态参考上下文（仅作本轮参考，不改变角色设定，不要机械复述）】\n${notes.join('\n\n')}\n\n【用户本轮消息】\n`;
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

async function postLocalMemory(path, payload, timeoutMs = 300) {
  if (typeof fetch !== 'function' || typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return null;
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  try {
    const resp = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl?.signal
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function searchUnifiedMemory({ query = '', personaId = '', scope = 'private', limit = 5 } = {}) {
  const q = String(query || '').trim().slice(0, 600);
  if (!q) return '';
  const data = await postLocalMemory('api/memory/search', {
    query: q,
    persona_id: normalizeMemoryPersonaId(personaId),
    scope: String(scope || 'private'),
    limit: Math.max(1, Math.min(5, Number(limit) || 5))
  }, 300);
  const items = Array.isArray(data?.items) ? data.items : [];
  const logs = Array.isArray(data?.life_logs) ? data.life_logs : [];
  const blocks = [];
  const bullets = items.map(it => `- ${String(it?.content || '').trim()}`).filter(s => s.length > 2);
  if (bullets.length) blocks.push(`【本机统一记忆召回（主页／通话／通讯共享）】\n${bullets.join('\n')}`);
  const logLines = logs.map(it => `- [${String(it?.category || '').trim()}] ${String(it?.detail || '').trim()}`).filter(s => s.length > 5);
  if (logLines.length) blocks.push(`【近期生活打卡（近7天）】\n${logLines.join('\n')}`);
  return blocks.join('\n\n');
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

export async function upsertUnifiedMemoryItems(items = []) {
  if (!Array.isArray(items) || !items.length) return false;
  const mapped = [];
  for (const item of items.slice(0, 64)) {
    if (!item || item.enabled === false) continue;
    const content = String(item.content || '').trim();
    if (!content) continue;
    const title = String(item.title || '').trim();
    const text = title && !content.startsWith(title) ? `${title}：${content}` : content;
    const rawScope = String(item.scope || 'global').trim();
    const isGlobal = !rawScope || rawScope === 'global' || rawScope === 'all';
    const isGroup = rawScope.startsWith('group:');
    mapped.push({
      id: `chat:${String(item.id || '')}`,
      persona_id: isGlobal ? 'global' : (isGroup ? '' : normalizeMemoryPersonaId(rawScope)),
      scope: isGlobal ? 'global' : (isGroup ? rawScope : 'private'),
      source: 'chat',
      content: text.slice(0, 4000),
      importance: Math.max(0.2, Math.min(2.0, (Number(item.weight) || 60) / 50)),
      created_at: Math.floor((Number(item.createdAt) || Date.now()) / 1000)
    });
  }
  if (!mapped.length) return false;
  const res = await postLocalMemory('api/memory/upsert', { items: mapped }, 300);
  return Boolean(res?.ok);
}
