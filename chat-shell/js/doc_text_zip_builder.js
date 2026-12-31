/* Pure ESM TXT / Markdown & multi-file ZIP bundle builder + lightweight in-app preview renderer (zero global doc/innerHTML). */

import { createDomNode } from './chart_block_controls.js';
import {
  buildZipStore,
  formatByteSize,
  sanitizeDocumentFilename,
  uint8ToBase64,
  utf8Bytes
} from './doc_zip_builder.js';

const MAX_ZIP_FILES = 64;
const MAX_TEXT_CHARS = 2_000_000;
const BASE64_DECODER_RE = /^[A-Za-z0-9+/=\r\n]+$/;

function sanitizeZipEntryPath(rawName, idx, usedLower) {
  const cleaned = String(rawName ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const parts = cleaned
    .split('/')
    .map(p => p.trim())
    .filter(p => p && p !== '.' && p !== '..')
    .map(p => p.replace(/[<>:"|?*]/g, '_').slice(0, 80))
    .filter(Boolean);
  let base = parts.length ? parts.join('/') : `file_${idx + 1}.txt`;
  let candidate = base;
  let seq = 2;
  while (usedLower.has(candidate.toLowerCase())) {
    const slash = base.lastIndexOf('/');
    const dir = slash >= 0 ? base.slice(0, slash + 1) : '';
    const leaf = slash >= 0 ? base.slice(slash + 1) : base;
    const dot = leaf.lastIndexOf('.');
    candidate = dot > 0
      ? `${dir}${leaf.slice(0, dot)}_${seq++}${leaf.slice(dot)}`
      : `${dir}${leaf}_${seq++}`;
  }
  usedLower.add(candidate.toLowerCase());
  return candidate;
}

function decodeBase64ToBytes(rawB64) {
  const clean = String(rawB64 || '').replace(/^data:[^,]+,/, '').replace(/\s+/g, '');
  if (!clean || !BASE64_DECODER_RE.test(clean)) return null;
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  if (typeof Buffer === 'function') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  return null;
}

function extractTextContent(obj) {
  if (typeof obj?.content === 'string') return obj.content;
  if (typeof obj?.text === 'string') return obj.text;
  if (typeof obj?.body === 'string') return obj.body;
  if (Array.isArray(obj?.lines)) return obj.lines.map(x => String(x ?? '')).join('\n');
  const blocks = Array.isArray(obj?.doc?.blocks) ? obj.doc.blocks : (Array.isArray(obj?.blocks) ? obj.blocks : null);
  if (blocks) {
    return blocks.map(b => {
      if (typeof b === 'string') return b;
      if (b?.type === 'heading') return `${'#'.repeat(Math.max(1, Math.min(3, Number(b.level) || 1)))} ${b.text || ''}`;
      if (b?.type === 'list' && Array.isArray(b.items)) return b.items.map((it, i) => (b.ordered ? `${i + 1}. ${it}` : `- ${it}`)).join('\n');
      return String(b?.text || b?.content || '');
    }).filter(Boolean).join('\n\n');
  }
  if (Array.isArray(obj?.sections)) {
    return obj.sections.map(sec => {
      const h = sec?.heading || sec?.title ? `## ${sec.heading || sec.title}\n` : '';
      const body = Array.isArray(sec?.bullets)
        ? sec.bullets.map(it => `- ${it}`).join('\n')
        : String(sec?.body || sec?.text || '');
      return `${h}${body}`.trim();
    }).filter(Boolean).join('\n\n');
  }
  return '';
}

export function normalizeTextDocSpec(obj = {}, format = 'txt') {
  const fmt = format === 'md' ? 'md' : 'txt';
  const content = String(extractTextContent(obj) || '').replace(/\r\n?/g, '\n').slice(0, MAX_TEXT_CHARS);
  const title = String(obj?.title || '').trim() || (fmt === 'md' ? 'Markdown 文档' : '纯文本文件');
  const filename = sanitizeDocumentFilename(obj?.filename || obj?.title, fmt, fmt === 'md' ? 'qiban-note' : 'qiban-text');
  const lineCount = content ? content.split('\n').length : 0;
  const charCount = content.length;
  const summary = String(obj?.summary || '').trim() || `${lineCount} 行 · ${charCount} 字`;
  return {
    schema: 'qiban-file/1',
    format: fmt,
    filename,
    title,
    summary,
    content,
    stats: { lineCount, charCount }
  };
}

export function buildTextDocBytes(spec) {
  const text = String(spec?.content ?? '');
  const bytes = utf8Bytes(text);
  const mimeType = spec?.format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
  return {
    filename: spec.filename,
    mimeType,
    bytes,
    base64: uint8ToBase64(bytes),
    summary: spec.summary,
    text
  };
}

export function normalizeZipBundleSpec(obj = {}) {
  const rawList = Array.isArray(obj?.files) ? obj.files : (Array.isArray(obj?.entries) ? obj.entries : []);
  const used = new Set();
  const files = [];
  for (let i = 0; i < Math.min(rawList.length, MAX_ZIP_FILES); i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const name = sanitizeZipEntryPath(item.name || item.path || item.filename, i, used);
    const base64 = typeof item.base64 === 'string' && item.base64.trim() ? item.base64.trim() : '';
    const content = typeof item.content === 'string'
      ? item.content
      : (typeof item.text === 'string' ? item.text : (typeof item.data === 'string' ? item.data : ''));
    files.push({ name, content: content.slice(0, MAX_TEXT_CHARS), ...(base64 ? { base64 } : {}) });
  }
  const title = String(obj?.title || '').trim() || '文件压缩包';
  const filename = sanitizeDocumentFilename(obj?.filename || obj?.title, 'zip', 'qiban-bundle');
  const summary = String(obj?.summary || '').trim() || `共 ${files.length} 个文件`;
  return {
    schema: 'qiban-file/1',
    format: 'zip',
    filename,
    title,
    summary,
    files,
    stats: { fileCount: files.length }
  };
}

export function buildZipBundleBytes(spec) {
  const entries = [];
  const manifest = [];
  for (const f of spec?.files || []) {
    const rawBytes = f.base64 ? (decodeBase64ToBytes(f.base64) || utf8Bytes(f.content || '')) : utf8Bytes(f.content || '');
    entries.push({ name: f.name, data: rawBytes });
    manifest.push({ name: f.name, sizeBytes: rawBytes.length, isText: !f.base64, preview: f.base64 ? '' : String(f.content || '').slice(0, 600) });
  }
  const bytes = buildZipStore(entries);
  return {
    filename: spec.filename,
    mimeType: 'application/zip',
    bytes,
    base64: uint8ToBase64(bytes),
    summary: spec.summary,
    entries: manifest
  };
}

export function buildTextZipPreviewBody(doc, spec, artifact) {
  if (spec.format === 'zip') {
    const wrap = createDomNode(doc, 'div', 'qiban-doc-page');
    wrap.appendChild(createDomNode(doc, 'h3', 'qiban-doc-h1', `压缩包清单（共 ${(spec.files || []).length} 个文件）`));
    const tableWrap = createDomNode(doc, 'div', 'qiban-doc-table-wrap');
    const table = createDomNode(doc, 'table', 'qiban-doc-table');
    const thead = createDomNode(doc, 'thead');
    const htr = createDomNode(doc, 'tr');
    htr.append(createDomNode(doc, 'th', '', '包内文件路径'), createDomNode(doc, 'th', '', '体积'));
    thead.appendChild(htr);
    const tbody = createDomNode(doc, 'tbody');
    const list = artifact?.entries || (spec.files || []).map(f => ({ name: f.name, sizeBytes: utf8Bytes(f.content || '').length, preview: String(f.content || '').slice(0, 400) }));
    for (const item of list) {
      const tr = createDomNode(doc, 'tr');
      tr.append(createDomNode(doc, 'td', '', item.name), createDomNode(doc, 'td', 'qiban-doc-cell is-num', formatByteSize(item.sizeBytes)));
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    tableWrap.appendChild(table);
    wrap.appendChild(tableWrap);
    for (const item of list.filter(x => x.preview).slice(0, 6)) {
      const det = createDomNode(doc, 'details', 'qiban-doc-callout');
      det.append(
        createDomNode(doc, 'summary', 'qiban-doc-callout-title', item.name),
        createDomNode(doc, 'pre', 'qiban-doc-p', item.preview)
      );
      wrap.appendChild(det);
    }
    return wrap;
  }
  const page = createDomNode(doc, 'article', 'qiban-doc-page');
  if (spec.title) page.appendChild(createDomNode(doc, 'h2', 'qiban-doc-page-title', spec.title));
  page.appendChild(createDomNode(doc, 'pre', 'qiban-doc-p', String(spec.content || '')));
  return page;
}
