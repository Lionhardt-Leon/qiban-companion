/* Pure RPG <rpg_state> / <rpg_choices> streaming mask, tolerant delta parser & deterministic rollback (zero DOM). */

const NO_CHANGE_RE = /^(?:同上|无变化|不变|保持不变|暂无变化|没变化|unchanged|same|n\/a|none|null|-+|—+|无)$/i;
const cleanToken = s => String(s || '').replace(/^[\s\-*•·|｜【\[「]+|[\s】\]」:：=]+$/g, '').trim();
const rewindFenceBefore = (raw, pos) => {
  const fence = raw.slice(0, pos).match(/(?:^|\r?\n)[ \t]*```[a-zA-Z0-9_-]*[ \t]*\r?\n[ \t]*$/);
  return fence ? pos - fence[0].length : pos;
};

export function maskStreamingRpgBlocks(text) {
  const raw = String(text ?? '');
  if (!raw) return '';
  let cutPos = raw.length;
  const lower = raw.toLowerCase();
  for (const tag of ['<rpg_state', '<rpg_choices']) {
    const idx = lower.lastIndexOf(tag);
    if (idx >= 0 && idx < cutPos) {
      const closeTag = tag === '<rpg_state' ? '</rpg_state>' : '</rpg_choices>';
      const after = lower.slice(idx), closeIdx = after.indexOf(closeTag);
      if (closeIdx < 0 || /^[ \t]*(?:\r?\n[ \t]*(?:```|<rpg_(?:state|choices)[\s\S]*))?[ \t]*$/.test(after.slice(closeIdx + closeTag.length))) {
        cutPos = Math.min(cutPos, rewindFenceBefore(raw, idx));
      }
    }
  }
  const head = raw.slice(0, cutPos);
  const partial = head.match(/(?:\r?\n[ \t]*(?:```[a-zA-Z0-9_-]*[ \t]*\r?\n)?[ \t]*<(?:r(?:p(?:g(?:_(?:s(?:t(?:a(?:t(?:e)?)?)?)?|c(?:h(?:o(?:i(?:c(?:e(?:s)?)?)?)?)?)?)?)?)?)?)?|<rpg(?:_(?:s(?:t(?:a(?:t(?:e)?)?)?)?|c(?:h(?:o(?:i(?:c(?:e(?:s)?)?)?)?)?)?)?)?)[ \t]*$/i);
  return (partial ? head.slice(0, partial.index) : head).trimEnd();
}

function buildFieldIndex(fields = []) {
  const byAlias = new Map();
  for (const f of fields || []) {
    if (!f?.key) continue;
    for (const k of [f.key, f.label, ...(Array.isArray(f.aliases) ? f.aliases : [])]) {
      const norm = cleanToken(k).toLowerCase();
      if (norm && !byAlias.has(norm)) byAlias.set(norm, f);
    }
  }
  return byAlias;
}

function parseNumericExpr(rawVal) {
  const s = String(rawVal || '').trim();
  const dm = s.match(/^([+-])\s*(\d+(?:\.\d+)?)/);
  if (dm) return { op: 'add', delta: (dm[1] === '-' ? -1 : 1) * Number(dm[2]) };
  const sm = s.match(/^=?\s*(-?\d+(?:\.\d+)?)/);
  return sm ? { op: 'set', value: Number(sm[1]) } : null;
}

function parseListExpr(rawVal) {
  const s = String(rawVal || '').trim();
  if (!s || NO_CHANGE_RE.test(s)) return null;
  if (s.startsWith('=')) {
    return { op: 'set', value: [...new Set(s.slice(1).split(/[,，、;；|｜]+/).map(x => x.trim().slice(0, 48)).filter(Boolean))].slice(0, 24) };
  }
  const add = [], remove = [];
  for (const part of s.split(/[,，、;；|｜]+/)) {
    const t = part.trim(); if (!t) continue;
    if (t.startsWith('+')) { const v = t.slice(1).trim().slice(0, 48); if (v && !add.includes(v)) add.push(v); }
    else if (t.startsWith('-')) { const v = t.slice(1).trim().slice(0, 48); if (v && !remove.includes(v)) remove.push(v); }
    else { const v = t.slice(0, 48); if (v && !add.includes(v)) add.push(v); }
  }
  return add.length || remove.length ? { op: 'delta', add, remove } : null;
}

export function parseRpgStateBody(body = '', fields = []) {
  const index = buildFieldIndex(fields), patch = {};
  for (const rawLine of String(body || '').split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[-*•·|｜]+\s*/, '');
    if (!line || /^```/.test(line)) continue;
    const m = line.match(/^([^:：=]{1,24}?)\s*[:：]\s*(.+)$/);
    if (!m) continue;
    const rawKey = cleanToken(m[1]), rawVal = m[2].trim();
    if (!rawKey || !rawVal || NO_CHANGE_RE.test(rawVal)) continue;
    const field = index.get(rawKey.toLowerCase());
    if (!field) continue;
    if (field.type === 'bar' || field.type === 'counter') {
      const parsed = parseNumericExpr(rawVal); if (parsed) patch[field.key] = parsed;
    } else if (field.type === 'tags' || field.type === 'list') {
      const parsed = parseListExpr(rawVal); if (parsed) patch[field.key] = parsed;
    } else {
      const val = rawVal.replace(/^=\s*/, '').replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
      if (val && !NO_CHANGE_RE.test(val)) patch[field.key] = { op: 'set', value: val };
    }
  }
  return Object.keys(patch).length ? patch : null;
}

function parseChoicesBody(body = '') {
  const out = [];
  for (const rawLine of String(body || '').split(/\r?\n/)) {
    const item = rawLine.trim().replace(/^(?:[-*•·]|\d+[.)、])\s*/, '').trim().slice(0, 120);
    if (item && !out.includes(item) && out.length < 4) out.push(item);
  }
  return out;
}

function extractTrailingTag(raw, tagName) {
  const open = `<${tagName}>`, close = `</${tagName}>`, openIdx = raw.toLowerCase().lastIndexOf(open);
  if (openIdx < 0) return null;
  const after = raw.slice(openIdx + open.length), closeIdx = after.toLowerCase().indexOf(close);
  if (closeIdx >= 0) {
    const tail = after.slice(closeIdx + close.length);
    if (!/^[ \t]*(?:\r?\n[ \t]*```)?[ \t]*$/.test(tail)) return null;
    const cut = tail.includes('```') ? rewindFenceBefore(raw, openIdx) : openIdx;
    return { text: raw.slice(0, cut).trimEnd(), body: after.slice(0, closeIdx) };
  }
  const linePrefix = raw.slice(raw.lastIndexOf('\n', openIdx) + 1, openIdx);
  if (linePrefix.trim()) return null;
  const cut = after.includes('```') ? rewindFenceBefore(raw, openIdx) : openIdx;
  return { text: raw.slice(0, cut).trimEnd(), body: after.replace(/\r?\n[ \t]*```[ \t]*$/, '') };
}

export function splitRpgBlocks(text = '', fields = []) {
  let working = String(text ?? '');
  if (!working.trim()) return { text: working, patch: null, choices: [], matched: false };
  let patch = null, choices = [], matched = false;
  for (let pass = 0; pass < 2; pass++) {
    const ch = extractTrailingTag(working, 'rpg_choices');
    if (ch) { working = ch.text; choices = parseChoicesBody(ch.body); matched = true; continue; }
    const st = extractTrailingTag(working, 'rpg_state');
    if (st) { working = st.text; const p = parseRpgStateBody(st.body, fields); if (p) patch = patch ? { ...p, ...patch } : p; matched = true; continue; }
    break;
  }
  return { text: working.trimEnd(), patch, choices, matched };
}

export function initialStateFromFields(fields = []) {
  const out = {};
  for (const f of fields || []) if (f?.key) out[f.key] = Array.isArray(f.value) ? [...f.value] : f.value;
  return out;
}

export function applyRpgPatch(stateMap = {}, patch = null, fields = []) {
  const next = {};
  for (const [k, v] of Object.entries(stateMap || {})) next[k] = Array.isArray(v) ? [...v] : v;
  if (!patch || typeof patch !== 'object') return { nextState: next, changes: [] };
  const byKey = new Map((fields || []).map(f => [f.key, f])), changes = [];
  for (const [k, opObj] of Object.entries(patch)) {
    const f = byKey.get(k);
    if (!f || !opObj || typeof opObj !== 'object') continue;
    if (f.type === 'bar' || f.type === 'counter') {
      const prev = Number.isFinite(Number(next[k])) ? Number(next[k]) : Number(f.value) || 0;
      const rawNext = opObj.op === 'add' ? prev + (Number(opObj.delta) || 0) : Number(opObj.value);
      if (!Number.isFinite(rawNext)) continue;
      const min = Number.isFinite(Number(f.min)) ? Number(f.min) : -999999;
      const max = Number.isFinite(Number(f.max)) ? Number(f.max) : 999999;
      const clamped = Math.round(Math.max(min, Math.min(max, rawNext)) * 100) / 100;
      next[k] = clamped;
      if (clamped !== prev) changes.push({ key: k, label: f.label, prev, next: clamped, delta: clamped - prev });
    } else if (f.type === 'tags' || f.type === 'list') {
      const prev = Array.isArray(next[k]) ? [...next[k]] : (Array.isArray(f.value) ? [...f.value] : []);
      let cur;
      if (opObj.op === 'set') cur = [...new Set((opObj.value || []).map(x => String(x || '').trim().slice(0, 48)).filter(Boolean))].slice(0, 24);
      else {
        const rm = new Set((opObj.remove || []).map(x => String(x || '').trim()));
        cur = prev.filter(x => !rm.has(x));
        for (const item of opObj.add || []) { const c = String(item || '').trim().slice(0, 48); if (c && !cur.includes(c)) cur.push(c); }
        cur = cur.slice(0, 24);
      }
      next[k] = cur;
      if (JSON.stringify(prev) !== JSON.stringify(cur)) changes.push({ key: k, label: f.label, prev, next: cur });
    } else {
      const prev = String(next[k] ?? f.value ?? ''), val = String(opObj.value ?? '').trim().slice(0, 160);
      if (val) { next[k] = val; if (val !== prev) changes.push({ key: k, label: f.label, prev, next: val }); }
    }
  }
  return { nextState: next, changes };
}

export function rpgPatchOf(msg) {
  if (!msg || msg.role !== 'assistant' || msg.status === 'typing' || msg.status === 'error') return null;
  const swipes = Array.isArray(msg.meta?.swipes) ? msg.meta.swipes : null;
  let raw = msg.meta?.qibanRpgPatch;
  if (swipes && swipes.length) {
    const idx = Math.max(0, Math.min(swipes.length - 1, Math.floor(Number(msg.meta?.swipeIndex) || 0)));
    const active = swipes[idx];
    if (active && Object.prototype.hasOwnProperty.call(active, 'rpgPatch')) raw = active.rpgPatch;
    else if (swipes.some(s => s && Object.prototype.hasOwnProperty.call(s, 'rpgPatch'))) raw = null;
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) && Object.keys(raw).length ? raw : null;
}

export function deriveRpgState({ campaign, slot = null, messages = [] } = {}) {
  const fields = campaign?.fields || [];
  let state = initialStateFromFields(fields);
  if (slot?.baseState && typeof slot.baseState === 'object') {
    for (const f of fields) {
      if (Object.prototype.hasOwnProperty.call(slot.baseState, f.key)) {
        const v = slot.baseState[f.key];
        state[f.key] = Array.isArray(v) ? [...v] : v;
      }
    }
  }
  const list = Array.isArray(messages) ? messages : [], baseMsgId = String(slot?.baseMsgId || '');
  const idx = baseMsgId ? list.findIndex(m => m && m.id === baseMsgId) : -1;
  const startIdx = idx >= 0 ? idx + 1 : 0, filterByTs = baseMsgId && idx < 0 ? Math.max(0, Number(slot?.updatedAt) || 0) : 0;
  let appliedPatches = 0;
  for (let i = startIdx; i < list.length; i++) {
    const m = list[i];
    if (filterByTs && (Number(m?.createdAt) || 0) <= filterByTs) continue;
    const p = rpgPatchOf(m);
    if (!p) continue;
    appliedPatches++;
    state = applyRpgPatch(state, p, fields).nextState;
  }
  return { state, appliedPatches };
}

export function rebaseRpgState({ campaign, slot = null, messages = [], manualEdits = {} } = {}) {
  const fields = campaign?.fields || [], { state } = deriveRpgState({ campaign, slot, messages }), patch = {};
  for (const [k, v] of Object.entries(manualEdits || {})) {
    const f = fields.find(x => x.key === k); if (!f) continue;
    if (f.type === 'bar' || f.type === 'counter') patch[k] = { op: 'set', value: Number(v) };
    else if (f.type === 'tags' || f.type === 'list') patch[k] = { op: 'set', value: Array.isArray(v) ? v : String(v || '').split(/[,，、;\n]+/).map(x => x.trim()).filter(Boolean) };
    else patch[k] = { op: 'set', value: String(v ?? '') };
  }
  const { nextState } = applyRpgPatch(state, patch, fields);
  let lastId = String(slot?.baseMsgId || '');
  for (let i = (messages || []).length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && m.role === 'assistant' && m.status !== 'typing' && m.status !== 'error' && m.id) { lastId = m.id; break; }
  }
  return { baseState: nextState, baseMsgId: lastId, updatedAt: Date.now() };
}

export function evaluateRpgThreshold(condition, stateMap = {}, fields = []) {
  if (!condition || !condition.fieldKey) return false;
  const f = (fields || []).find(x => x.key === condition.fieldKey || x.label === condition.fieldKey);
  const key = f?.key || condition.fieldKey;
  if (!Object.prototype.hasOwnProperty.call(stateMap, key)) return false;
  const cur = stateMap[key], op = condition.op || '>=';
  if (op === 'has') {
    const needle = String(condition.value || '').trim();
    return Boolean(needle) && (Array.isArray(cur) ? cur.some(x => String(x).includes(needle)) : String(cur || '').includes(needle));
  }
  const nc = Number(cur), nt = Number(condition.value);
  if (!Number.isFinite(nc) || !Number.isFinite(nt)) return op === '==' ? String(cur) === String(condition.value) : false;
  return op === '>=' ? nc >= nt : op === '<=' ? nc <= nt : op === '>' ? nc > nt : op === '<' ? nc < nt : op === '==' ? nc === nt : false;
}
