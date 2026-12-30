/* Lightweight XSS-safe Markdown renderer with tables & copyable fenced code blocks. */

export const escapeHtml = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const safeHref = u => (/^(?:https?:|mailto:)/i.test(String(u).trim()) ? String(u).trim().replace(/"/g, '%22') : '');
export const IMG_TAG_RE = /\[\[IMG:([A-Za-z0-9_-]{1,80})(?:\|([^\]]{0,160}))?\]\]/g;
const IMG_RUN_RE = /(?:\[\[IMG:[A-Za-z0-9_-]{1,80}(?:\|[^\]]{0,160})?\]\][ \t]*)+/g;

export function extractMediaTagsFromText(raw = '') {
  const tags = [];
  const src = String(raw || '');
  IMG_TAG_RE.lastIndex = 0;
  let m;
  while ((m = IMG_TAG_RE.exec(src)) !== null) {
    tags.push({ id: m[1], caption: String(m[2] || '').trim() });
  }
  return tags;
}

export function isPureMediaLine(line = '') {
  const trimmed = String(line || '').trim();
  if (!trimmed || !trimmed.includes('[[IMG:')) return false;
  return trimmed.replace(IMG_TAG_RE, '').trim() === '';
}

export function buildMediaGalleryHtml(tags = []) {
  if (!Array.isArray(tags) || !tags.length) return '';
  const modeCls = tags.length > 1 ? 'is-multi' : 'is-single';
  const cards = tags.map(tag => {
    const id = escapeHtml(tag.id);
    const cap = String(tag.caption || '').trim();
    const capHtml = cap ? `<figcaption class="qiban-media-cap">${escapeHtml(cap)}</figcaption>` : '';
    return `<figure class="qiban-media-card" data-media-id="${id}" data-media-caption="${escapeHtml(cap)}"><div class="qiban-media-frame"><div class="qiban-media-skeleton"><span class="qiban-rich-dot"></span><span>加载图片…</span></div></div>${capHtml}</figure>`;
  }).join('');
  return `<div class="qiban-media-gallery ${modeCls}" data-media-count="${tags.length}">${cards}</div>`;
}

export function replaceInlineImgTags(raw = '', formatText = escapeHtml) {
  const src = String(raw || '');
  if (!src.includes('[[IMG:')) return formatText(src);
  let out = '';
  let last = 0;
  IMG_RUN_RE.lastIndex = 0;
  let m;
  while ((m = IMG_RUN_RE.exec(src)) !== null) {
    if (m.index > last) out += formatText(src.slice(last, m.index));
    out += buildMediaGalleryHtml(extractMediaTagsFromText(m[0]));
    last = m.index + m[0].length;
  }
  if (last < src.length) out += formatText(src.slice(last));
  return out;
}

function renderInline(raw = '') {
  const codes = [];
  const galleries = [];
  const withoutMedia = String(raw).replace(IMG_RUN_RE, run => {
    const tags = extractMediaTagsFromText(run);
    if (!tags.length) return run;
    galleries.push(buildMediaGalleryHtml(tags));
    return `\u0000M${galleries.length - 1}\u0000`;
  });
  let out = escapeHtml(withoutMedia.replace(/`([^`\n]+)`/g, (_, c) => { codes.push(`<code>${escapeHtml(c)}</code>`); return `\u0000C${codes.length - 1}\u0000`; }));
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, l, u) => { const h = safeHref(u); return h ? `<a href="${h}" target="_blank" rel="noopener noreferrer">${l}</a>` : `${l} (${u})`; });
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_\n]+)__/g, '<strong>$1</strong>').replace(/~~([^~\n]+)~~/g, '<del>$1</del>').replace(/(^|[^\w*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  out = out.replace(/\u0000C(\d+)\u0000/g, (_, i) => codes[Number(i)] || '');
  return out.replace(/\u0000M(\d+)\u0000/g, (_, i) => galleries[Number(i)] || '');
}

const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
const isTableSep = l => /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(l);
const fenceRe = /^```([a-zA-Z0-9_+#.-]*)\s*$/;
const RICH_LANG_LABELS = Object.freeze({
  'qiban-chart': '正在绘制交互图表…',
  'qiban-widget': '正在生成数据卡片…',
  'qiban-file': '正在整理文件…'
});

export function renderRichFenceHtml(rawLang = '', body = '', closed = true) {
  const lang = String(rawLang || '').trim().toLowerCase();
  const loadingText = RICH_LANG_LABELS[lang];
  if (!loadingText) return '';
  if (!closed) {
    return `<div class="qiban-rich-skeleton" data-rich-loading="${lang}"><span class="qiban-rich-dot"></span><span>${loadingText}</span></div>`;
  }
  return `<div class="qiban-rich-host" data-rich-type="${lang}"><pre class="qiban-rich-raw" hidden>${escapeHtml(body)}</pre></div>`;
}

export function renderMarkdown(markdown = '') {
  const src = String(markdown || '').replace(/\r\n?/g, '\n');
  if (!src.trim()) return '';
  const blocks = [], lines = src.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const fence = line.match(fenceRe);
    if (fence) {
      const rawLang = fence[1] || 'text';
      const code = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++) code.push(lines[i]);
      const closed = i < lines.length;
      if (closed) i++;
      const richHtml = renderRichFenceHtml(rawLang, code.join('\n'), closed);
      if (richHtml) {
        blocks.push(richHtml);
      } else {
        blocks.push(`<div class="md-code-block"><div class="md-code-head"><span class="md-code-lang">${escapeHtml(rawLang)}</span><button type="button" class="md-copy-btn" data-copy-code="1">复制</button></div><pre><code>${escapeHtml(code.join('\n'))}</code></pre></div>`);
      }
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.+)$/);
    if (h) { blocks.push(`<h${h[1].length}>${renderInline(h[2].trim())}</h${h[1].length}>`); i++; continue; }
    if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) { blocks.push('<hr>'); i++; continue; }
    if (/^\s*>\s?/.test(line)) {
      const q = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      blocks.push(`<blockquote>${q.map(renderInline).join('<br>')}</blockquote>`);
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = splitRow(line), rows = [];
      for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes('|'); i++) rows.push(splitRow(lines[i]));
      blocks.push(`<div class="md-table-wrap"><table><thead><tr>${head.map(c => `<th>${renderInline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((_, k) => `<td>${renderInline(r[k] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*+]\s+/, ''));
      blocks.push(`<ul>${items.map(x => `<li>${renderInline(x)}</li>`).join('')}</ul>`);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
      blocks.push(`<ol>${items.map(x => `<li>${renderInline(x)}</li>`).join('')}</ol>`);
      continue;
    }
    if (isPureMediaLine(line)) {
      const tags = [];
      while (i < lines.length && isPureMediaLine(lines[i])) {
        tags.push(...extractMediaTagsFromText(lines[i++]));
      }
      blocks.push(buildMediaGalleryHtml(tags));
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !isPureMediaLine(lines[i]) && !fenceRe.test(lines[i]) && !/^(#{1,6})\s+/.test(lines[i]) && !/^\s*(?:>\s?|[-*+]\s+|\d+\.\s+|(?:[-*_]\s*){3,}$)/.test(lines[i]) && !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))) para.push(lines[i++]);
    blocks.push(`<p>${para.map(renderInline).join('<br>')}</p>`);
  }
  return blocks.join('\n');
}
