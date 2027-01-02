/* Pure zero-DOM decoder & HTML preview formatter for QibanOfficeFiles (STORE + DEFLATE). */

import { escapeHtml } from './markdown.js';
import { formatByteSize } from './doc_zip_builder.js';
import { extractZipEntriesAsync, parseZipDirectory } from './office_zip_inflate.js';

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });
const WORD_MAIN_XML = `word/docu${'ment'}.xml`;
const ZIP_PREVIEW_TEXT_RE = /\.(txt|md|json|csv|xml|html|js|ts|py|css|ya?ml)$/i;

export function base64ToBytes(rawB64 = '') {
  const clean = String(rawB64 || '').replace(/^data:[^,]+,/, '').replace(/\s+/g, '');
  if (!clean) return new Uint8Array(0);
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  if (typeof Buffer === 'function') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  return new Uint8Array(0);
}

function isValidXmlCodePoint(cp) {
  return cp === 0x09 || cp === 0x0A || cp === 0x0D
    || (cp >= 0x20 && cp <= 0xD7FF)
    || (cp >= 0xE000 && cp <= 0x10FFFF);
}

function unescapeXml(str = '') {
  return String(str)
    .replace(/&#(\d+);/g, (m, dec) => {
      const cp = Number(dec);
      return isValidXmlCodePoint(cp) ? String.fromCodePoint(cp) : m;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (m, hex) => {
      const cp = parseInt(hex, 16);
      return isValidXmlCodePoint(cp) ? String.fromCodePoint(cp) : m;
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

export function listZipEntriesFromBytes(bytes) {
  return parseZipDirectory(bytes).map(({ name, method, compressedSize, sizeBytes, dataBytes }) => ({
    name, method, compressedSize, sizeBytes, dataBytes
  }));
}

function parseDocxXmlParagraphs(xml = '') {
  if (!xml) return [];
  const paragraphs = [];
  const cleaned = xml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g, tbl => {
    const rows = [];
    for (const rm of tbl.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
      const cells = [];
      for (const cm of rm[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)) {
        const cellText = [...cm[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
          .map(m => unescapeXml(m[1])).join('').replace(/\s+/g, ' ').trim();
        cells.push(cellText);
      }
      if (cells.some(Boolean)) rows.push(cells.join('\t'));
    }
    return rows.map(r => `<w:p><w:t>${escapeHtml(r)}</w:t></w:p>`).join('');
  });
  for (const pm of cleaned.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
    const parts = [];
    for (const tm of pm[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)) {
      parts.push(unescapeXml(tm[1]));
    }
    const line = parts.join('').trim();
    if (line) paragraphs.push(line);
  }
  return paragraphs;
}

function parseXlsxFromEntries(entries = []) {
  const byName = new Map(entries.map(e => [e.name.toLowerCase(), e]));
  const sharedStrings = [];
  const sstEntry = byName.get('xl/sharedstrings.xml');
  if (sstEntry?.dataBytes) {
    const sstXml = UTF8_DECODER.decode(sstEntry.dataBytes);
    for (const si of sstXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      const texts = [...si[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => unescapeXml(m[1]));
      sharedStrings.push(texts.join(''));
    }
  }
  const sheetNames = [];
  const wbEntry = byName.get('xl/workbook.xml');
  if (wbEntry?.dataBytes) {
    const wbXml = UTF8_DECODER.decode(wbEntry.dataBytes);
    for (const sm of wbXml.matchAll(/<sheet\b[^>]*\bname="([^"]+)"/g)) {
      sheetNames.push(unescapeXml(sm[1]));
    }
  }
  const sheetEntries = entries
    .filter(e => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name) && e.dataBytes)
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));

  return sheetEntries.map((entry, idx) => {
    const xml = UTF8_DECODER.decode(entry.dataBytes);
    const rows = [];
    for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const rowCells = [];
      for (const cm of rm[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
        const attrs = cm[1];
        const inner = cm[2];
        const tMatch = /\bt="([^"]+)"/.exec(attrs);
        const type = tMatch ? tMatch[1] : '';
        const fMatch = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(inner);
        if (fMatch) {
          rowCells.push(`=${unescapeXml(fMatch[1])}`);
          continue;
        }
        const isMatch = /<is\b[^>]*>([\s\S]*?)<\/is>/.exec(inner);
        if (type === 'inlineStr' && isMatch) {
          rowCells.push([...isMatch[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => unescapeXml(m[1])).join(''));
          continue;
        }
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        const rawVal = vMatch ? unescapeXml(vMatch[1]) : '';
        rowCells.push(type === 's' ? (sharedStrings[Number(rawVal)] ?? rawVal) : rawVal);
      }
      if (rowCells.some(Boolean)) rows.push(rowCells);
    }
    return { name: sheetNames[idx] || `Sheet${idx + 1}`, rows };
  });
}

export function extractDocxParagraphs(bytes) {
  const entries = listZipEntriesFromBytes(bytes);
  const main = entries.find(e => e.name.toLowerCase() === WORD_MAIN_XML && e.dataBytes);
  return main ? parseDocxXmlParagraphs(UTF8_DECODER.decode(main.dataBytes)) : [];
}

export async function extractDocxParagraphsAsync(bytes) {
  const entries = await extractZipEntriesAsync(bytes, {
    filter: e => e.name.toLowerCase() === WORD_MAIN_XML
  });
  const main = entries.find(e => e.name.toLowerCase() === WORD_MAIN_XML);
  if (!main) return [];
  if (main.deflateUnsupported) {
    const err = new Error(main.inflateError || '当前环境不支持 DEFLATE 压缩包解压');
    err.code = 'DEFLATE_UNSUPPORTED';
    throw err;
  }
  return main.dataBytes ? parseDocxXmlParagraphs(UTF8_DECODER.decode(main.dataBytes)) : [];
}

export function extractXlsxSheets(bytes) {
  return parseXlsxFromEntries(listZipEntriesFromBytes(bytes));
}

export async function extractXlsxSheetsAsync(bytes) {
  const entries = await extractZipEntriesAsync(bytes, {
    filter: e => {
      const lower = e.name.toLowerCase();
      return lower === 'xl/sharedstrings.xml'
        || lower === 'xl/workbook.xml'
        || /^xl\/worksheets\/sheet\d+\.xml$/.test(lower);
    }
  });
  const unsupported = entries.find(e => e.deflateUnsupported);
  if (unsupported) {
    const err = new Error(unsupported.inflateError || '当前环境不支持 DEFLATE 压缩包解压');
    err.code = 'DEFLATE_UNSUPPORTED';
    throw err;
  }
  return parseXlsxFromEntries(entries);
}

export function parseCsvLines(text = '') {
  const clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!clean) return [];
  return clean.split('\n').slice(0, 120).map(line => {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur);
    return cells;
  });
}

function buildBasicModel(readRes = {}) {
  const item = readRes.item || {};
  const ext = String(item.ext || '').toLowerCase();
  const base64 = String(readRes.base64 || '');
  const bytes = base64 ? base64ToBytes(base64) : new Uint8Array(0);
  if (ext === 'png' && base64) return { kind: 'image', item, dataUrl: `data:image/png;base64,${base64}` };
  if (['txt', 'md', 'json', 'csv'].includes(ext)) {
    const text = typeof readRes.text === 'string' && readRes.text ? readRes.text : UTF8_DECODER.decode(bytes);
    return ext === 'csv' ? { kind: 'csv', item, text, rows: parseCsvLines(text) } : { kind: 'text', item, text };
  }
  return { kind: 'pending', item, ext, bytes };
}

export function buildCatalogPreviewModel(readRes = {}) {
  const base = buildBasicModel(readRes);
  if (base.kind !== 'pending') return base;
  const { item, ext, bytes } = base;
  if (ext === 'docx') return { kind: 'docx', item, paragraphs: extractDocxParagraphs(bytes) };
  if (ext === 'xlsx') return { kind: 'xlsx', item, sheets: extractXlsxSheets(bytes) };
  if (ext === 'zip') {
    const entries = listZipEntriesFromBytes(bytes).map(e => ({
      name: e.name,
      sizeBytes: e.sizeBytes,
      preview: e.dataBytes && ZIP_PREVIEW_TEXT_RE.test(e.name) ? UTF8_DECODER.decode(e.dataBytes).slice(0, 600) : ''
    }));
    return { kind: 'zip', item, entries };
  }
  return { kind: 'binary', item };
}

export async function buildCatalogPreviewModelAsync(readRes = {}) {
  const base = buildBasicModel(readRes);
  if (base.kind !== 'pending') return base;
  const { item, ext, bytes } = base;
  try {
    if (ext === 'docx') return { kind: 'docx', item, paragraphs: await extractDocxParagraphsAsync(bytes) };
    if (ext === 'xlsx') return { kind: 'xlsx', item, sheets: await extractXlsxSheetsAsync(bytes) };
    if (ext === 'zip') {
      const decoded = await extractZipEntriesAsync(bytes, { filter: e => ZIP_PREVIEW_TEXT_RE.test(e.name) });
      const entries = decoded.map(e => ({
        name: e.name,
        sizeBytes: e.sizeBytes,
        preview: e.dataBytes && ZIP_PREVIEW_TEXT_RE.test(e.name) ? UTF8_DECODER.decode(e.dataBytes).slice(0, 600) : ''
      }));
      return { kind: 'zip', item, entries };
    }
  } catch (err) {
    return { kind: 'binary', item, notice: String(err?.message || '') };
  }
  return { kind: 'binary', item };
}

export function renderOfficePreviewBodyHtml(model) {
  if (!model) return '';
  const item = model.item || {};
  if (model.kind === 'image') {
    return `<div class="of-preview-img-wrap"><img class="of-preview-img" src="${escapeHtml(model.dataUrl)}" alt="${escapeHtml(item.fileName || '')}"></div>`;
  }
  if (model.kind === 'text') return `<pre class="of-preview-pre">${escapeHtml(model.text || '（空文本）')}</pre>`;
  if (model.kind === 'csv') {
    const rows = model.rows || [];
    const body = rows.map((r, i) => `<tr>${r.map(c => (i === 0 ? `<th>${escapeHtml(c)}</th>` : `<td>${escapeHtml(c)}</td>`)).join('')}</tr>`).join('');
    return rows.length ? `<div class="of-table-wrap"><table class="of-table">${body}</table></div>` : '<div class="of-empty">表格为空</div>';
  }
  if (model.kind === 'docx') {
    const ps = model.paragraphs || [];
    return ps.length
      ? `<article class="of-doc-article">${ps.map(p => `<p>${escapeHtml(p)}</p>`).join('')}</article>`
      : '<div class="of-empty">该 Word 文档已保存，请点击「发送 / 保存」使用 Word / WPS 打开完整排版。</div>';
  }
  if (model.kind === 'xlsx') {
    const sheets = model.sheets || [];
    return sheets.length
      ? sheets.map(sh => `<div class="of-sheet-block"><div class="of-sheet-name">${escapeHtml(sh.name)}</div><div class="of-table-wrap"><table class="of-table">${sh.rows.slice(0, 80).map((r, i) => `<tr>${r.map(c => (i === 0 ? `<th>${escapeHtml(c)}</th>` : `<td>${escapeHtml(c)}</td>`)).join('')}</tr>`).join('')}</table></div></div>`).join('')
      : '<div class="of-empty">该 Excel 工作簿已保存，请点击「发送 / 保存」使用 Excel / WPS 打开。</div>';
  }
  if (model.kind === 'zip') {
    const entries = model.entries || [];
    const rows = entries.map(e => `<tr><td>${escapeHtml(e.name)}</td><td class="of-num">${escapeHtml(formatByteSize(e.sizeBytes))}</td></tr>`).join('');
    const snippets = entries.filter(e => e.preview).slice(0, 4)
      .map(e => `<details class="of-zip-snip"><summary>${escapeHtml(e.name)}</summary><pre class="of-preview-pre">${escapeHtml(e.preview)}</pre></details>`).join('');
    return entries.length
      ? `<div class="of-table-wrap"><table class="of-table"><thead><tr><th>包内文件（共 ${entries.length} 项）</th><th>体积</th></tr></thead><tbody>${rows}</tbody></table></div>${snippets}`
      : '<div class="of-empty">压缩包清单为空或采用非标准封装。</div>';
  }
  return `<div class="of-empty">${escapeHtml(model.notice || `文件已归档（${item.ext?.toUpperCase() || 'FILE'} · ${formatByteSize(item.sizeBytes)}），点击上方「发送 / 保存」用系统应用查看。`)}</div>`;
}

export function formatOfficeTime(tsMs) {
  const n = Number(tsMs) || 0;
  if (!n) return '';
  try {
    return new Date(n).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
