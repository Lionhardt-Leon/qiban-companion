/* Zero-DOM Wave 5D-1 chat document/spreadsheet attachment parser & native PDF/OCR client. */

import { createId } from './storage.js';
import { bytesToBase64 } from './diag_export.js';
import { base64ToBytes, extractDocxParagraphsAsync, extractXlsxSheetsAsync } from './office_file_decoder.js';
import { readOfficeFile } from './office_files_client.js';

export const OFFICE_ATTACHMENT_MAX_CHARS = 24_000;
export const OFFICE_ATTACHMENT_MAX_BYTES = 32 * 1024 * 1024;
export const OCR_IMAGE_MAX_BYTES = 16 * 1024 * 1024;
export const OFFICE_ATTACHMENT_ACCEPT = '.txt,.md,.markdown,.csv,.docx,.xlsx,.pdf';
export const LONG_DOC_KB_SUGGESTION = '长篇书籍请使用文件夹知识库';

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });
const SUPPORTED_DOC_EXTS = new Set(['txt', 'md', 'markdown', 'csv', 'docx', 'xlsx', 'pdf']);

export function getFileExt(name = '') {
  const m = /\.([a-z0-9]+)$/i.exec(String(name || '').trim());
  return m ? m[1].toLowerCase() : '';
}

export function isSupportedOfficeDocument(file = null) {
  return Boolean(file && SUPPORTED_DOC_EXTS.has(getFileExt(file.name || file.fileName || '')));
}

export function hasLocalOcrSupport(win = globalThis.window) {
  return Boolean(win?.QibanNative?.available && win?.QibanProfile?.capabilities?.localOcr === true);
}

export function truncateOfficeText(rawText = '', { maxChars = OFFICE_ATTACHMENT_MAX_CHARS } = {}) {
  const clean = String(rawText || '').replace(/\r\n?/g, '\n').trim();
  const limit = Math.max(500, Math.round(Number(maxChars) || OFFICE_ATTACHMENT_MAX_CHARS));
  const originalChars = clean.length;
  if (originalChars <= limit) {
    return { text: clean, originalChars, truncated: false };
  }
  const head = clean.slice(0, limit).trimEnd();
  const notice = `\n\n[已自动截断：原文共 ${originalChars} 字，当前保留前 ${limit} 字；${LONG_DOC_KB_SUGGESTION}]`;
  return { text: head + notice, originalChars, truncated: true };
}

async function readBinaryBytes(file) {
  if (file instanceof Uint8Array) return file;
  if (file?.bytes instanceof Uint8Array) return file.bytes;
  if (typeof file?.arrayBuffer === 'function') return new Uint8Array(await file.arrayBuffer());
  if (file?.buffer instanceof ArrayBuffer) return new Uint8Array(file.buffer);
  return new Uint8Array(0);
}

export async function extractOfficePdfViaNative(bytes, fileName = 'file.pdf', {
  nativeApi = globalThis.window?.QibanNative,
  maxPages = 1_500,
  maxChars = OFFICE_ATTACHMENT_MAX_CHARS + 512
} = {}) {
  if (!nativeApi?.available || typeof nativeApi.call !== 'function') {
    throw new Error('当前网页环境暂不支持原生离线 PDF 提取，请在 iOS / Android 客户端内使用。');
  }
  const payload = {
    name: String(fileName || 'file.pdf').slice(0, 180),
    dataBase64: bytesToBase64(bytes),
    maxPages: Math.max(1, Math.min(1_500, Math.round(Number(maxPages) || 1_500))),
    maxChars: Math.max(500, Math.min(120_000, Math.round(Number(maxChars) || OFFICE_ATTACHMENT_MAX_CHARS)))
  };
  let res;
  try {
    res = await nativeApi.call('officeExtractPdf', payload);
  } catch (err) {
    const msg = String(err?.message || err || '');
    if (/不支持|unknown|not\s+implemented/i.test(msg)) {
      res = await nativeApi.call('extractPdfText', payload);
    } else {
      throw err;
    }
  }
  if (res?.ok === false) throw new Error(res.error || '离线 PDF 文本提取失败。');
  const text = String(res?.text || '').trim();
  if (!text) throw new Error(res?.warning || '未在该 PDF 中检测到可提取文本（可能为纯扫描图片 PDF）。');
  return {
    text,
    pageCount: Math.max(0, Number(res?.pageCount) || 0),
    extractedPages: Math.max(0, Number(res?.extractedPages) || Number(res?.pageCount) || 0),
    isScannedLikely: Boolean(res?.isScannedLikely),
    truncated: Boolean(res?.truncated),
    warning: String(res?.warning || '')
  };
}

export async function runLocalOcrImage(fileOrInput, { nativeApi = globalThis.window?.QibanNative } = {}) {
  if (!nativeApi?.available || typeof nativeApi.call !== 'function') {
    return { ok: false, unsupported: true, reason: '当前环境不支持本机离线 OCR，请直接发送图片识图或粘贴文本。' };
  }
  let base64 = '';
  let name = 'ocr-image.png';
  if (typeof fileOrInput === 'string') {
    base64 = fileOrInput;
  } else {
    name = String(fileOrInput?.name || 'ocr-image.png').slice(0, 180);
    const bytes = await readBinaryBytes(fileOrInput);
    if (!bytes.length) throw new Error('图片内容为空。');
    if (bytes.length > OCR_IMAGE_MAX_BYTES) throw new Error('图片超过 16 MiB 上限，请压缩后再进行本地 OCR。');
    base64 = bytesToBase64(bytes);
  }
  const res = await nativeApi.call('officeOcrImage', { name, dataBase64: base64 });
  if (res?.unsupported) {
    return {
      ok: false,
      unsupported: true,
      reason: String(res.reason || '当前设备未内置离线 OCR 权重，请直接发送图片识图或粘贴文本。')
    };
  }
  if (res?.ok === false) throw new Error(String(res.error || '本地 OCR 识别失败。'));
  return {
    ok: true,
    text: String(res?.text || '').trim(),
    lines: Array.isArray(res?.lines) ? res.lines : [],
    lineCount: Math.max(0, Number(res?.lineCount) || 0),
    blockCount: Math.max(0, Number(res?.blockCount) || 0),
    tableLike: Boolean(res?.tableLike),
    elapsedMs: Number(res?.elapsedMs) || 0
  };
}

function formatXlsxSheetsToText(sheets = []) {
  return sheets.map(sh => {
    const body = (sh.rows || []).map(row => row.map(cell => String(cell ?? '')).join('\t')).join('\n');
    return `## 工作表：${sh.name || 'Sheet'}\n${body}`;
  }).join('\n\n').trim();
}

export async function parseOfficeDocumentBytes({ name, bytes, mime = '' }, {
  nativeApi = globalThis.window?.QibanNative,
  maxChars = OFFICE_ATTACHMENT_MAX_CHARS
} = {}) {
  const safeName = String(name || 'file.txt').trim().slice(0, 200) || 'file.txt';
  const ext = getFileExt(safeName);
  if (!SUPPORTED_DOC_EXTS.has(ext)) {
    throw new Error(`暂不支持挂载 .${ext || '未知'} 格式文档（支持 txt/md/csv/docx/xlsx/pdf）。`);
  }
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (!arr.length) throw new Error(`文件「${safeName}」内容为空。`);
  if (arr.length > OFFICE_ATTACHMENT_MAX_BYTES) {
    throw new Error(`文件「${safeName}」超过 32 MiB 上限，${LONG_DOC_KB_SUGGESTION}。`);
  }

  let rawText = '';
  let extraMeta = {};
  if (ext === 'txt' || ext === 'md' || ext === 'markdown' || ext === 'csv') {
    rawText = UTF8_DECODER.decode(arr).replace(/^\uFEFF/, '');
  } else if (ext === 'docx') {
    const paragraphs = await extractDocxParagraphsAsync(arr);
    rawText = paragraphs.join('\n');
    if (!rawText.trim()) throw new Error(`未在 Word 文档「${safeName}」中提取到正文内容。`);
    extraMeta = { paragraphCount: paragraphs.length };
  } else if (ext === 'xlsx') {
    const sheets = await extractXlsxSheetsAsync(arr);
    rawText = formatXlsxSheetsToText(sheets);
    if (!rawText.trim()) throw new Error(`未在 Excel 表格「${safeName}」中提取到工作表数据。`);
    extraMeta = { sheetCount: sheets.length };
  } else if (ext === 'pdf') {
    const pdfRes = await extractOfficePdfViaNative(arr, safeName, {
      nativeApi,
      maxChars: Math.max(maxChars + 512, OFFICE_ATTACHMENT_MAX_CHARS)
    });
    rawText = pdfRes.text;
    extraMeta = { pageCount: pdfRes.pageCount, extractedPages: pdfRes.extractedPages, nativeTruncated: pdfRes.truncated };
  }

  const capped = truncateOfficeText(rawText, { maxChars });
  return {
    id: createId('att'),
    type: 'file',
    name: safeName,
    mime: mime || (ext === 'pdf' ? 'application/pdf' : 'text/plain'),
    size: arr.length,
    textContent: capped.text,
    officeMeta: {
      ext,
      charCount: capped.text.length,
      originalChars: capped.originalChars,
      truncated: capped.truncated || Boolean(extraMeta.nativeTruncated),
      ...extraMeta
    }
  };
}

export async function parseOfficeDocumentFile(file, opts = {}) {
  if (!file) throw new Error('请选择有效文件。');
  if (Number(file.size) > OFFICE_ATTACHMENT_MAX_BYTES) {
    throw new Error(`文件「${file.name || ''}」超过 32 MiB 上限，${LONG_DOC_KB_SUGGESTION}。`);
  }
  const bytes = await readBinaryBytes(file);
  return parseOfficeDocumentBytes({ name: file.name || 'file.txt', bytes, mime: file.type || '' }, opts);
}

export async function parseArchivedOfficeFile(catalogId, {
  readFile = readOfficeFile,
  nativeApi = globalThis.window?.QibanNative,
  maxChars = OFFICE_ATTACHMENT_MAX_CHARS
} = {}) {
  const res = await readFile(catalogId, nativeApi !== undefined ? { native: nativeApi } : {});
  const item = res?.item || {};
  const bytes = res?.base64 ? base64ToBytes(res.base64) : new TextEncoder().encode(String(res?.text || ''));
  return parseOfficeDocumentBytes({ name: item.fileName || 'archived.txt', bytes, mime: item.mimeType || '' }, { nativeApi, maxChars });
}

export function buildOcrToExcelPrompt(ocrText = '') {
  const clean = String(ocrText || '').trim();
  return [
    '请把下面这段本机离线 OCR 识别出的内容清洗并整理为规范的结构化表格：',
    '1. 先校对明显的识别错字与列对齐，补齐清晰的中文表头与数值格式；',
    '2. 在需要汇总/合计/占比的位置使用真实 Excel 公式（如 SUM / AVERAGE）；',
    '3. 务必调用 `qiban_generate_document` 工具（`format: "xlsx"`）直接生成可下载的 `.xlsx` 文件，便于自动归档至「办公文件目录」。',
    '',
    '【OCR 原始识别文本】',
    '```',
    clean.slice(0, OFFICE_ATTACHMENT_MAX_CHARS),
    '```'
  ].join('\n');
}
