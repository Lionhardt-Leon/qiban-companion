/* Fault-tolerant JSON parser for Phase 2 memory fusion & legacy memory recovery (zero DOM). */

export const FUSION_FACET_FROM_CAT = Object.freeze({
  雷区: 'taboo',
  称呼雷区: 'taboo',
  taboo: 'taboo',
  偏好: 'habit',
  偏好习惯: 'habit',
  habit: 'habit',
  回忆: 'bond',
  共同回忆: 'bond',
  bond: 'bond',
  心事: 'concern',
  近期心事: 'concern',
  concern: 'concern'
});

function stripFencesAndProse(raw = '') {
  const noThink = String(raw || '')
    .replace(/<(?:think|reasoning)>[\s\S]*?<\/(?:think|reasoning)>/gi, '')
    .trim();
  if (!noThink) return { text: '', stripped: false };
  const fenced = noThink.match(/```(?:json|jsonc)?\s*([\s\S]*?)(?:```|$)/i);
  const body = fenced ? fenced[1].trim() : noThink;
  const objIdx = body.indexOf('{');
  const arrIdx = body.indexOf('[');
  const start = objIdx >= 0 && arrIdx >= 0 ? Math.min(objIdx, arrIdx) : Math.max(objIdx, arrIdx);
  if (start < 0) return { text: '', stripped: false };
  return {
    text: body.slice(start).trim(),
    stripped: Boolean(fenced || start > 0 || noThink !== String(raw || '').trim())
  };
}

function removeTrailingCommas(src = '') {
  let out = '';
  let inStr = false;
  let escaped = false;
  let changed = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < src.length && /\s/.test(src[j])) j++;
      if (src[j] === '}' || src[j] === ']') {
        changed = true;
        continue;
      }
    }
    out += ch;
  }
  return { text: out, changed };
}

function sanitizeJsonText(src = '') {
  let out = '';
  let inStr = false;
  let escaped = false;
  let changed = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const code = ch.charCodeAt(0);
    if (inStr) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        out += ch;
        inStr = false;
      } else if (ch === '\n' || ch === '\r' || ch === '\t') {
        out += ch === '\n' ? '\\n' : (ch === '\r' ? '\\r' : '\\t');
        changed = true;
      } else if (code < 0x20) {
        changed = true;
      } else {
        out += ch;
      }
      continue;
    }
    if (ch === '"') inStr = true;
    out += ch;
  }
  const noTrailing = removeTrailingCommas(out);
  return { text: noTrailing.text, changed: changed || noTrailing.changed };
}

function extractBalancedPrefix(src = '') {
  let inStr = false;
  let escaped = false;
  let depth = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) return src.slice(0, i + 1);
    }
  }
  return '';
}

function closeTruncatedJson(src = '') {
  let text = src.trim();
  let inStr = false;
  let escaped = false;
  const stack = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{' || ch === '[') stack.push(ch);
    else if (ch === '}' && stack.at(-1) === '{') stack.pop();
    else if (ch === ']' && stack.at(-1) === '[') stack.pop();
  }
  if (inStr) {
    if (escaped) text = text.slice(0, -1);
    text += '"';
  }
  text = text
    .replace(/,\s*"(?:\\.|[^"\\])*"\s*:\s*$/s, '')
    .replace(/,\s*"(?:\\.|[^"\\])*"\s*$/s, '')
    .replace(/([{\[])\s*"(?:\\.|[^"\\])*"\s*:\s*$/s, '$1')
    .replace(/[,:\s]+$/s, '');
  text = removeTrailingCommas(text).text;
  let closing = '';
  for (let i = stack.length - 1; i >= 0; i--) {
    closing += stack[i] === '{' ? '}' : ']';
  }
  return text + closing;
}

export function parseFusionJsonSafely(rawText = '') {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, value: null, repaired: false, error: 'empty-input' };
  }
  try {
    const direct = JSON.parse(rawText);
    if (direct && typeof direct === 'object') {
      return { ok: true, value: direct, repaired: false, error: '' };
    }
  } catch {}

  const { text: sliced, stripped } = stripFencesAndProse(rawText);
  if (!sliced) return { ok: false, value: null, repaired: false, error: 'no-json-token' };

  const sanitized = sanitizeJsonText(sliced);
  const candidates = [];
  const balanced = extractBalancedPrefix(sanitized.text);
  if (balanced) candidates.push(balanced);
  candidates.push(sanitized.text);
  const closed = closeTruncatedJson(sanitized.text);
  if (closed && closed !== sanitized.text) candidates.push(closed);

  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand);
      if (parsed && typeof parsed === 'object') {
        return {
          ok: true,
          value: parsed,
          repaired: Boolean(stripped || sanitized.changed || cand !== sliced),
          error: ''
        };
      }
    } catch {}
  }

  const recovered = [];
  for (const m of sanitized.text.matchAll(/\{[^{}]*\}/g)) {
    try {
      const obj = JSON.parse(removeTrailingCommas(m[0]).text);
      if (obj && typeof obj === 'object' && Object.keys(obj).length) recovered.push(obj);
    } catch {}
  }
  if (recovered.length) return { ok: true, value: recovered, repaired: true, error: '' };
  return { ok: false, value: null, repaired: false, error: 'json-parse-failed' };
}

export function parseFusionJsonPayload(rawText = '', {
  directorySections = [],
  maxOps = 12,
  maxDirChars = 900,
  truncateFn = (t, lim) => String(t || '').trim().slice(0, lim),
  facetMap = FUSION_FACET_FROM_CAT
} = {}) {
  const res = parseFusionJsonSafely(rawText);
  if (!res.ok || !res.value || Array.isArray(res.value)) return null;
  const obj = res.value;
  const rawDir = String(obj.directoryText || obj.directory || obj.summaryDirectory || '').trim();
  const matchedSections = directorySections.filter(h => rawDir.includes(h)).length;
  if (matchedSections < 4) return null;
  const directoryText = truncateFn(rawDir, maxDirChars);
  if (directoryText.length < 20) return null;

  const rawOps = Array.isArray(obj.ops) ? obj.ops : (Array.isArray(obj.operations) ? obj.operations : []);
  const ops = [];
  for (const item of rawOps) {
    if (ops.length >= maxOps) break;
    if (!item || typeof item !== 'object') continue;
    const kind = String(item.op || item.action || '').trim().toLowerCase();
    if (kind === 'add' || kind === '+') {
      const rawFacet = String(item.facet || item.category || '').trim();
      const facet = facetMap[rawFacet.toLowerCase()] || facetMap[rawFacet] || '';
      const title = String(item.title || '').trim().slice(0, 80);
      const content = String(item.content || item.text || '').trim().slice(0, 600);
      const why = String(item.why || item.reason || '').trim().slice(0, 160);
      if (facet && title && content) ops.push({ op: 'add', facet, title, content, why });
    } else if (kind === 'update' || kind === '~') {
      const ref = String(item.ref || item.target || '').trim().toLowerCase();
      const content = String(item.content || item.text || '').trim().slice(0, 600);
      const why = String(item.why || item.reason || '').trim().slice(0, 160);
      if (/^m\d+$/.test(ref) && content) ops.push({ op: 'update', ref, content, why });
    } else if (kind === 'delete' || kind === '-') {
      const ref = String(item.ref || item.target || '').trim().toLowerCase();
      if (/^m\d+$/.test(ref)) {
        ops.push({ op: 'delete', ref, reason: String(item.reason || item.why || '').trim().slice(0, 160) });
      }
    }
  }
  return { ops, directoryText, matchedSections, fromJson: true, repaired: res.repaired };
}
