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

async function postLocalMemory(path, payload, timeoutMs = 300) {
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
