/* Pure render-layer RP typography formatter: dialogue quotes & parenthetical actions (zero DOM, zero prompt changes). */

import {
  buildMediaGalleryHtml,
  escapeHtml,
  extractMediaTagsFromText,
  isPureMediaLine,
  renderRichFenceHtml,
  replaceInlineImgTags
} from './markdown.js';

const SKIP_TAGS = new Set(['pre', 'code', 'a', 'details', 'script', 'style', 'figure', 'figcaption']);
const URL_HEAD_RE = /^(?:https?:\/\/|mailto:)[^\s<>"'“”「」]+/i;
const OPEN_PAIRS = Object.freeze({
  '“': { close: '”', cls: 'rp-quote' },
  '「': { close: '」', cls: 'rp-quote' },
  '（': { close: '）', cls: 'rp-narration' },
  '(': { close: ')', cls: 'rp-narration' }
});

function findMatchingClose(text, startIdx, openCh, closeCh) {
  let depth = 0;
  for (let i = startIdx + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === closeCh) {
      if (depth === 0) return i;
      depth--;
    } else if (ch === openCh && openCh !== closeCh) {
      depth++;
    }
  }
  return -1;
}

export function formatRpTextSegment(escapedText = '') {
  const s = String(escapedText || '');
  if (!s) return '';
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === 'h' || s[i] === 'H' || s[i] === 'm' || s[i] === 'M') {
      const m = URL_HEAD_RE.exec(s.slice(i));
      if (m) {
        out += m[0];
        i += m[0].length;
        continue;
      }
    }
    const spec = OPEN_PAIRS[s[i]];
    if (spec) {
      const closeIdx = findMatchingClose(s, i, s[i], spec.close);
      if (closeIdx > i + 1) {
        const segment = s.slice(i, closeIdx + 1);
        if (!URL_HEAD_RE.test(segment.slice(1, -1).trim())) {
          out += `<span class="${spec.cls}">${segment}</span>`;
          i = closeIdx + 1;
          continue;
        }
      }
    }
    out += s[i++];
  }
  return out;
}

export function applyRpTypography(html = '', { isAssistant = false } = {}) {
  const src = String(html || '');
  if (!src || isAssistant) return src;
  let out = '';
  let i = 0;
  let skipDepth = 0;
  while (i < src.length) {
    const tagStart = src.indexOf('<', i);
    if (tagStart < 0) {
      const tail = src.slice(i);
      out += skipDepth > 0 ? tail : formatRpTextSegment(tail);
      break;
    }
    if (tagStart > i) {
      const chunk = src.slice(i, tagStart);
      out += skipDepth > 0 ? chunk : formatRpTextSegment(chunk);
    }
    const tagEnd = src.indexOf('>', tagStart + 1);
    if (tagEnd < 0) {
      const rest = src.slice(tagStart);
      out += skipDepth > 0 ? rest : formatRpTextSegment(rest);
      break;
    }
    const tag = src.slice(tagStart, tagEnd + 1);
    const m = /^<\s*(\/)?\s*([a-zA-Z0-9]+)/.exec(tag);
    if (m) {
      const isClose = Boolean(m[1]);
      const name = m[2].toLowerCase();
      const selfClosing = /\/\s*>$/.test(tag);
      if (SKIP_TAGS.has(name) && !selfClosing) {
        if (isClose) skipDepth = Math.max(0, skipDepth - 1);
        else skipDepth++;
      }
    }
    out += tag;
    i = tagEnd + 1;
  }
  return out;
}

export function renderStreamingRpHtml(rawText = '', { isAssistant = false } = {}) {
  const src = String(rawText || '').replace(/\r\n?/g, '\n');
  if (!src) return '';
  const parts = src.split(/(```[\s\S]*?```|```[\s\S]*$)/g);
  const blocks = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('```')) {
      const headMatch = part.match(/^```([a-zA-Z0-9_+#.-]*)/);
      const lang = (headMatch?.[1] || '').toLowerCase();
      const body = part.replace(/^```[^\n]*\n?/, '').replace(/\n?```[ \t]*$/, '');
      const closed = part.length > 6 && /(?:^|\n)```[ \t]*$/.test(part.slice(3));
      const partialRich = !part.includes('\n') && /^qiban-(?:c(?:h(?:a(?:r(?:t)?)?)?)?|w(?:i(?:d(?:g(?:e(?:t)?)?)?)?)?|f(?:i(?:l(?:e)?)?)?)?$/.test(lang);
      const richLang = partialRich ? (lang.startsWith('qiban-w') ? 'qiban-widget' : (lang.startsWith('qiban-f') ? 'qiban-file' : 'qiban-chart')) : lang;
      const richHtml = renderRichFenceHtml(richLang, body, partialRich ? false : closed);
      if (richHtml) {
        blocks.push(richHtml);
      } else {
        blocks.push(`<div class="md-code-block"><pre><code>${escapeHtml(body)}</code></pre></div>`);
      }
      continue;
    }
    const paras = part.split(/\n{2,}/);
    for (const para of paras) {
      if (!para.trim()) continue;
      const rawLines = para.split('\n');
      if (rawLines.every(l => !l.trim() || isPureMediaLine(l))) {
        const tags = rawLines.flatMap(l => extractMediaTagsFromText(l));
        if (tags.length) blocks.push(buildMediaGalleryHtml(tags));
        continue;
      }
      const lines = rawLines.map(line => replaceInlineImgTags(line, seg => {
        const esc = escapeHtml(seg);
        return isAssistant ? esc : formatRpTextSegment(esc);
      }));
      blocks.push(`<p>${lines.join('<br>')}</p>`);
    }
  }
  return blocks.join('');
}
