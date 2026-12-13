/* Dual-channel (display / speech) lightweight regex engine (zero-DOM, XSS-safe, mode-isolated). */

import { escapeHtml, renderMarkdown } from './markdown.js';
import { applyRpTypography } from './rp_typography.js';

export const REGEX_STORAGE_KEY = 'fritia_qiban_regex_v1';
export const STATUS_CARD_TOKEN = '__QIBAN_STATUS_CARD__';

const ALLOWED_FLAGS = new Set(['g', 'i', 'm', 's', 'u']);
const MAX_PATTERN_LEN = 500;
const MAX_INPUT_LEN = 120_000;
const MAX_MATCHES = 200;

export const DEFAULT_REGEX_RULES = [
  {
    id: 'builtin_status_card',
    name: '状态栏折叠胶囊',
    channel: 'display',
    pattern: '\\[状态\\]([\\s\\S]{1,2000}?)\\[\\/状态\\]|\\[状态[：:\\s]([^\\]\\n]{1,600})\\]|\\[状态\\][^\\S\\n]*([^\\n]{1,600})|\\[状态\\][ \\t]*\\n([^\\n]+(?:\\n(?!\\n)[^\\n]+){0,12})(?=\\n\\n|$)',
    flags: 'g',
    replacement: STATUS_CARD_TOKEN,
    enabled: true,
    builtin: true,
    companionOnly: true
  },
  {
    id: 'builtin_speech_clean',
    name: '朗读剥离状态块与思考标签',
    channel: 'speech',
    pattern: '\\[状态\\][\\s\\S]{0,2000}?\\[\\/状态\\]|\\[状态[：:\\s][^\\]\\n]{0,600}\\]|\\[状态\\][^\\S\\n]*[^\\n]{1,600}|\\[状态\\][ \\t]*\\n[^\\n]+(?:\\n(?!\\n)[^\\n]+){0,12}(?=\\n\\n|$)|<think>[\\s\\S]*?<\\/think>|<think>[\\s\\S]*$',
    flags: 'gi',
    replacement: '',
    enabled: true,
    builtin: true,
    companionOnly: true
  }
];

const sanitizeFlags = (raw = 'g') => {
  const seen = new Set();
  for (const ch of String(raw || 'g')) if (ALLOWED_FLAGS.has(ch)) seen.add(ch);
  return [...seen].join('') || 'g';
};

export function normalizeRegexRule(raw = {}, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const pattern = String(raw.pattern || '').slice(0, MAX_PATTERN_LEN);
  if (!pattern) return null;
  return {
    id: String(raw.id || `rx_${idx + 1}`).trim().slice(0, 80) || `rx_${idx + 1}`,
    name: String(raw.name || '未命名规则').trim().slice(0, 80) || '未命名规则',
    channel: raw.channel === 'speech' ? 'speech' : 'display',
    pattern,
    flags: sanitizeFlags(raw.flags || 'g'),
    replacement: String(raw.replacement ?? '').slice(0, 2000),
    enabled: raw.enabled !== false,
    builtin: Boolean(raw.builtin),
    companionOnly: raw.companionOnly !== false
  };
}

export function safeCompileRegex(pattern, flags = 'g') {
  const src = String(pattern || '');
  if (!src || src.length > MAX_PATTERN_LEN) return null;
  try { return new RegExp(src, sanitizeFlags(flags)); } catch { return null; }
}

export function validateRegexRule(rule = {}) {
  const pattern = String(rule.pattern || '');
  if (!pattern.trim()) return { ok: false, error: '正则表达式不能为空。' };
  if (pattern.length > MAX_PATTERN_LEN) return { ok: false, error: `正则长度不能超过 ${MAX_PATTERN_LEN} 字。` };
  try {
    new RegExp(pattern, sanitizeFlags(rule.flags || 'g'));
    return { ok: true, error: '' };
  } catch (err) {
    return { ok: false, error: `正则语法无效：${err?.message || err}` };
  }
}

export function loadRegexRules(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage?.getItem?.(REGEX_STORAGE_KEY) || 'null');
    if (!Array.isArray(raw)) return DEFAULT_REGEX_RULES.map(r => ({ ...r }));
    const parsed = raw.map(normalizeRegexRule).filter(Boolean);
    const byId = new Map(parsed.map(r => [r.id, r]));
    const builtins = DEFAULT_REGEX_RULES.map(d => (byId.has(d.id) ? { ...d, ...byId.get(d.id), builtin: true } : { ...d }));
    const customs = parsed.filter(r => !DEFAULT_REGEX_RULES.some(d => d.id === r.id));
    return [...builtins, ...customs];
  } catch {
    return DEFAULT_REGEX_RULES.map(r => ({ ...r }));
  }
}

export function saveRegexRules(rules = [], storage = globalThis.localStorage) {
  const clean = (Array.isArray(rules) ? rules : []).map(normalizeRegexRule).filter(Boolean).slice(0, 60);
  try { storage?.setItem?.(REGEX_STORAGE_KEY, JSON.stringify(clean)); } catch {}
  return clean;
}

export function resetRegexRules(storage = globalThis.localStorage) {
  return saveRegexRules(DEFAULT_REGEX_RULES.map(r => ({ ...r })), storage);
}

function expandReplacement(template, match) {
  return String(template ?? '').replace(/\$([$&1-9])/g, (_, k) => {
    if (k === '$') return '$';
    if (k === '&') return match[0] || '';
    return match[Number(k)] ?? '';
  });
}

export function safeRegexReplace(text, pattern, flags = 'g', replacementOrFn = '') {
  const src = String(text ?? '');
  if (!src || src.length > MAX_INPUT_LEN) return src;
  const re = safeCompileRegex(pattern, flags);
  if (!re) return src;
  const isGlobal = re.global;
  let out = '', last = 0, count = 0;
  try {
    while (count < MAX_MATCHES) {
      const m = re.exec(src);
      if (!m) break;
      out += src.slice(last, m.index);
      out += typeof replacementOrFn === 'function' ? String(replacementOrFn(m) ?? '') : expandReplacement(replacementOrFn, m);
      last = m.index + m[0].length;
      count++;
      if (!isGlobal) break;
      if (m[0].length === 0) {
        if (re.lastIndex >= src.length) break;
        re.lastIndex++;
      }
    }
    return out + src.slice(last);
  } catch {
    return src;
  }
}

export function applyDisplayRegex(rawText = '', { isAssistant = false, rules = null, storage = globalThis.localStorage } = {}) {
  const src = String(rawText ?? '');
  if (!src) return { text: '', cards: [], nonce: '' };
  const list = Array.isArray(rules) ? rules : loadRegexRules(storage);
  const nonce = Math.random().toString(36).slice(2, 10).toUpperCase();
  const cards = [];
  let text = src;
  for (const rule of list) {
    if (!rule || !rule.enabled || rule.channel !== 'display') continue;
    if (isAssistant && rule.companionOnly !== false) continue;
    if (rule.replacement === STATUS_CARD_TOKEN) {
      text = safeRegexReplace(text, rule.pattern, rule.flags, match => {
        const body = String(match[1] || match[2] || match[3] || match[4] || match[0] || '').trim();
        if (!body) return '';
        const token = `QSTATCARD${nonce}IDX${cards.length}END`;
        cards.push({ token, title: '状态', body });
        return `\n\n${token}\n\n`;
      });
    } else {
      text = safeRegexReplace(text, rule.pattern, rule.flags, rule.replacement);
    }
  }
  return { text, cards, nonce };
}

export function applySpeechRegex(rawText = '', { isAssistant = false, rules = null, storage = globalThis.localStorage } = {}) {
  const src = String(rawText ?? '');
  if (!src) return '';
  const list = Array.isArray(rules) ? rules : loadRegexRules(storage);
  let text = src;
  for (const rule of list) {
    if (!rule || !rule.enabled || rule.channel !== 'speech') continue;
    if (isAssistant && rule.companionOnly !== false) continue;
    text = safeRegexReplace(text, rule.pattern, rule.flags, rule.replacement);
  }
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function renderSafeDisplayHtml(rawText = '', { isAssistant = false, rules = null, storage = globalThis.localStorage, renderMd = renderMarkdown } = {}) {
  const { text, cards } = applyDisplayRegex(rawText, { isAssistant, rules, storage });
  let html = applyRpTypography(renderMd(text), { isAssistant });
  for (const card of cards) {
    const preview = card.body.split('\n')[0].slice(0, 26);
    const cardHtml = `<details class="status-capsule"><summary><span class="status-capsule-dot"></span><span>${escapeHtml(card.title)}</span><span class="status-capsule-preview">${escapeHtml(preview)}</span></summary><div class="status-capsule-body">${escapeHtml(card.body).replace(/\n/g, '<br>')}</div></details>`;
    const wrapped = `<p>${card.token}</p>`;
    html = html.includes(wrapped) ? html.replace(wrapped, cardHtml) : html.replace(card.token, cardHtml);
  }
  return html;
}
