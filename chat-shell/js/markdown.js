/* Lightweight XSS-safe Markdown renderer with tables & copyable fenced code blocks. */

export const escapeHtml = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const safeHref = u => (/^(?:https?:|mailto:)/i.test(String(u).trim()) ? String(u).trim().replace(/"/g, '%22') : '');

function renderInline(raw = '') {
  const codes = [];
  let out = escapeHtml(String(raw).replace(/`([^`\n]+)`/g, (_, c) => { codes.push(`<code>${escapeHtml(c)}</code>`); return `\u0000C${codes.length - 1}\u0000`; }));
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, l, u) => { const h = safeHref(u); return h ? `<a href="${h}" target="_blank" rel="noopener noreferrer">${l}</a>` : `${l} (${u})`; });
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_\n]+)__/g, '<strong>$1</strong>').replace(/~~([^~\n]+)~~/g, '<del>$1</del>').replace(/(^|[^\w*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  return out.replace(/\u0000C(\d+)\u0000/g, (_, i) => codes[Number(i)] || '');
}

const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
const isTableSep = l => /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(l);
const fenceRe = /^```([a-zA-Z0-9_+#.-]*)\s*$/;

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
      const lang = escapeHtml(fence[1] || 'text'), code = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++) code.push(lines[i]);
      if (i < lines.length) i++;
      blocks.push(`<div class="md-code-block"><div class="md-code-head"><span class="md-code-lang">${lang}</span><button type="button" class="md-copy-btn" data-copy-code="1">复制</button></div><pre><code>${escapeHtml(code.join('\n'))}</code></pre></div>`);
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
    const para = [];
    while (i < lines.length && lines[i].trim() && !fenceRe.test(lines[i]) && !/^(#{1,6})\s+/.test(lines[i]) && !/^\s*(?:>\s?|[-*+]\s+|\d+\.\s+|(?:[-*_]\s*){3,}$)/.test(lines[i]) && !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))) para.push(lines[i++]);
    blocks.push(`<p>${para.map(renderInline).join('<br>')}</p>`);
  }
  return blocks.join('\n');
}
