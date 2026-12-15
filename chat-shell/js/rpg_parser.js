/* Pure RPG <rpg_state> / <rpg_choices> streaming mask, tolerant parser & dirty token sanitizer (zero DOM). */

const NO_CHANGE_RE = /^(?:同上|无变化|不变|保持不变|暂无变化|没变化|unchanged|same|n\/a|none|null|-+|—+|无)$/i;
const cleanToken = s => String(s || '').replace(/^[\s\-*•·|｜【\[「(（]+|[\s】\]」)）:：=]+$/g, '').trim();
const rewindFenceBefore = (raw, pos) => {
  const fence = raw.slice(0, pos).match(/(?:^|\r?\n)[ \t]*```[a-zA-Z0-9_-]*[ \t]*\r?\n[ \t]*$/);
  return fence ? pos - fence[0].length : pos;
};

export function splitDirtyListTokens(raw) {
  const arr = Array.isArray(raw) ? raw : [raw];
  const out = [];
  for (const entry of arr) {
    if (entry == null) continue;
    for (const part of String(entry).split(/[/／、,，;；|｜\n]+/)) {
      const t = part.trim().slice(0, 48);
      if (t && !NO_CHANGE_RE.test(t) && !out.includes(t) && out.length < 24) out.push(t);
    }
  }
  return out;
}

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
      if (!norm) continue;
      if (!byAlias.has(norm)) byAlias.set(norm, []);
      if (!byAlias.get(norm).includes(f)) byAlias.get(norm).push(f);
    }
  }
  return byAlias;
}

function resolveFieldByKey(rawKey, index) {
  const direct = cleanToken(rawKey).toLowerCase();
  if (direct && index.has(direct)) return index.get(direct)[0];
  let prefix = '', sub = '';
  const bracketed = String(rawKey || '').trim().match(/^[【\[（(]([^】\]）)]+)[】\]）)]\s*(.+)$/);
  if (bracketed) { prefix = bracketed[1]; sub = bracketed[2]; }
  else {
    const sep = String(rawKey || '').trim().match(/^([^.·/\\—\-的]+?)(?:\.|·|\/|—|-|的)\s*(.+)$/);
    if (sep) { prefix = sep[1]; sub = sep[2]; }
  }
  const subKey = cleanToken(sub).toLowerCase();
  if (!subKey || !index.has(subKey)) return null;
  const list = index.get(subKey);
  if (list.length === 1) return list[0];
  const p = prefix.trim().toLowerCase();
  const ownerHint = /^(?:主角|玩家|player|我|自己)$/i.test(p) ? 'player'
    : (/^(?:公共|场景|世界|关系|shared)$/i.test(p) ? 'shared' : 'partner');
  return list.find(f => f.owner === ownerHint) || list[0];
}

function parseNumericExpr(rawVal) {
  const s = String(rawVal || '').trim().replace(/＋/g, '+').replace(/－/g, '-');
  const arrow = s.match(/(-?\d+(?:\.\d+)?)\s*(?:\/\s*\d+(?:\.\d+)?)?\s*(?:->|→|=>|变为|变成|升至|降至|更新为)\s*(-?\d+(?:\.\d+)?)/);
  if (arrow) return { op: 'set', value: Number(arrow[2]) };
  const dm = s.match(/^([+-])\s*(\d+(?:\.\d+)?)/);
  if (dm) return { op: 'add', delta: (dm[1] === '-' ? -1 : 1) * Number(dm[2]) };
  const sm = s.match(/^=?\s*(-?\d+(?:\.\d+)?)/);
  return sm ? { op: 'set', value: Number(sm[1]) } : null;
}

function parseListExpr(rawVal) {
  const s = String(rawVal || '').trim();
  if (!s || NO_CHANGE_RE.test(s)) return null;
  if (s.startsWith('=')) {
    const value = splitDirtyListTokens(s.slice(1));
    return value.length ? { op: 'set', value } : null;
  }
  const add = [], remove = [];
  for (const chunk of s.split(/[,，、;；|｜]+/)) {
    const t = chunk.trim();
    if (!t || NO_CHANGE_RE.test(t)) continue;
    const isAdd = t.startsWith('+') || t.startsWith('＋');
    const isRm = t.startsWith('-') || t.startsWith('－');
    const tokens = splitDirtyListTokens(isAdd || isRm ? t.slice(1) : t);
    for (const tok of tokens) {
      if (isRm) { if (!remove.includes(tok)) remove.push(tok); }
      else { if (!add.includes(tok)) add.push(tok); }
    }
  }
  return add.length || remove.length ? { op: 'delta', add, remove } : null;
}

export function parseRpgStateBody(body = '', fields = []) {
  const index = buildFieldIndex(fields), patch = {};
  for (const rawLine of String(body || '').split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[-*•·|｜>\u2022\u25aa]+\s*/, '').replace(/^\d+[.)、]\s*/, '');
    if (!line || /^```/.test(line)) continue;
    const m = line.match(/^([^:：=]{1,42}?)\s*[:：=]\s*(.+)$/);
    if (!m) continue;
    const rawKey = m[1].trim(), rawVal = m[2].trim();
    if (!rawKey || !rawVal || NO_CHANGE_RE.test(rawVal)) continue;
    const field = resolveFieldByKey(rawKey, index);
    if (!field) continue;
    if (field.type === 'bar' || field.type === 'counter') {
      const parsed = parseNumericExpr(rawVal); if (parsed) patch[field.key] = parsed;
    } else if (field.type === 'tags' || field.type === 'list') {
      const parsed = parseListExpr(rawVal); if (parsed) patch[field.key] = parsed;
    } else {
      const arrowTxt = rawVal.match(/^.+?\s*(?:->|→|=>)\s*(.+)$/);
      const cleaned = (arrowTxt ? arrowTxt[1] : rawVal).replace(/^=\s*/, '').replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
      if (cleaned && !NO_CHANGE_RE.test(cleaned)) patch[field.key] = { op: 'set', value: cleaned };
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
