/* Zero-bloat native PDF text extraction (iOS PDFKit bridge) & unified attachment intake. */

import { createId } from './storage.js';
import { saveBlobAsMedia } from './media_store.js';
import { canvasHasAlpha, encodeCanvas, isAnimatedImageBytes } from './sticker_ingest.js';
import { parseOfficeDocumentFile } from './office_attachment_parser.js';

export const PDF_MAX_BYTES = 24 * 1024 * 1024;
export const PDF_MAX_PAGES = 200;
export const PDF_MAX_CHARS = 120_000;
export const TEXT_ATTACHMENT_MAX_CHARS = 120_000;
export const PDF_UNSUPPORTED_MSG = '当前平台暂不支持本地 PDF 提取';
export const CHAT_IMAGE_MAX_SIDE = 1024;
export const CHAT_IMAGE_JPEG_QUALITY = 0.72;
export const CHAT_IMAGE_COMPRESS_BYTES = 200 * 1024;

const TEXT_FILE_RE = /\.(txt|md|markdown|json|csv|log)$/i;
const OFFICE_BIN_RE = /\.(docx|xlsx)$/i;
const UNSUPPORTED_ERR_RE = /不支持|unsupported|unknown\s+command|not\s+implemented/i;

export function isPdfFile(file = null) {
  if (!file) return false;
  const mime = String(file.type || file.mime || '').toLowerCase();
  const name = String(file.name || '');
  return mime === 'application/pdf' || /\.pdf$/i.test(name);
}

export function canExtractPdfNative(nativeApi = globalThis.window?.QibanNative) {
  if (!nativeApi?.available || typeof nativeApi.call !== 'function') return false;
  const isAndroid = nativeApi.platform === 'android' || Boolean(globalThis.window?.QibanAndroid);
  const runtimeOfflinePdf = nativeApi === globalThis.window?.QibanNative
    && globalThis.window?.QibanProfile?.capabilities?.offlinePdf === true;
  if (isAndroid && nativeApi.supportsPdfExtract !== true && !runtimeOfflinePdf) return false;
  return true;
}

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (typeof Buffer !== 'undefined' && typeof btoa !== 'function') {
    return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < arr.length; i += 32768) {
    bin += String.fromCharCode(...arr.subarray(i, i + 32768));
  }
  return btoa(bin);
}

export async function extractPdfAttachment(file, {
  nativeApi = globalThis.window?.QibanNative,
  maxPages = PDF_MAX_PAGES,
  maxChars = PDF_MAX_CHARS
} = {}) {
  if (!file) throw new Error('请选择有效的 PDF 文件。');
  if (!canExtractPdfNative(nativeApi)) {
    const err = new Error(PDF_UNSUPPORTED_MSG);
    err.code = 'PDF_UNSUPPORTED';
    throw err;
  }
  const size = Number(file.size) || 0;
  if (size > PDF_MAX_BYTES) {
    throw new Error(`PDF 文件超过 ${Math.round(PDF_MAX_BYTES / (1024 * 1024))}MB 上限，请拆分后导入。`);
  }
  const buf = typeof file.arrayBuffer === 'function' ? await file.arrayBuffer() : file.buffer;
  const bytes = new Uint8Array(buf || 0);
  if (!bytes.length) throw new Error('PDF 文件内容为空。');
  if (bytes.length > PDF_MAX_BYTES) {
    throw new Error(`PDF 文件超过 ${Math.round(PDF_MAX_BYTES / (1024 * 1024))}MB 上限，请拆分后导入。`);
  }

  let res;
  try {
    res = await nativeApi.call('extractPdfText', {
      name: String(file.name || 'file.pdf').slice(0, 180),
      dataBase64: bytesToBase64(bytes),
      maxPages: Math.max(1, Math.min(PDF_MAX_PAGES, Math.round(Number(maxPages) || PDF_MAX_PAGES))),
      maxChars: Math.max(1_000, Math.min(PDF_MAX_CHARS, Math.round(Number(maxChars) || PDF_MAX_CHARS)))
    });
  } catch (error) {
    const msg = String(error?.message || error || '');
    if (UNSUPPORTED_ERR_RE.test(msg)) {
      const err = new Error(PDF_UNSUPPORTED_MSG);
      err.code = 'PDF_UNSUPPORTED';
      throw err;
    }
    throw new Error(`PDF 提取失败：${msg || '未知错误'}`);
  }

  const text = String(res?.text || '').trim().slice(0, maxChars);
  if (!text) {
    throw new Error('未在该 PDF 中检测到可提取文本（可能为纯扫描图片 PDF）。');
  }
  const pageCount = Math.max(0, Number(res?.pageCount) || 0);
  const extractedPages = Math.max(0, Number(res?.extractedPages) || pageCount);
  const truncated = Boolean(res?.truncated) || String(res?.text || '').length > maxChars;
  return {
    id: createId('att'),
    type: 'file',
    name: String(file.name || 'file.pdf').slice(0, 200),
    mime: 'application/pdf',
    size: size || bytes.length,
    textContent: text,
    pdfMeta: { pageCount, extractedPages, charCount: text.length, truncated }
  };
}

export function formatAttachmentChipLabel(att = {}) {
  const name = String(att?.name || '附件');
  const om = att?.officeMeta;
  if (om) {
    const ext = om.ext ? om.ext.toUpperCase() : '';
    const pages = om.pageCount ? `${om.extractedPages || om.pageCount}/${om.pageCount}页` : '';
    const sheets = om.sheetCount ? `${om.sheetCount}表` : '';
    const chars = om.charCount ? `${om.charCount >= 1000 ? `${(om.charCount / 1000).toFixed(1)}K` : om.charCount}字` : '';
    const tail = [ext, pages, sheets, chars, om.truncated ? '已截断' : ''].filter(Boolean).join('·');
    return tail ? `${name} (${tail})` : name;
  }
  const meta = att?.pdfMeta;
  if (!meta) return name;
  const pages = meta.pageCount ? `${meta.extractedPages || meta.pageCount}/${meta.pageCount}页` : '';
  const chars = meta.charCount ? `${meta.charCount >= 1000 ? `${(meta.charCount / 1000).toFixed(1)}K` : meta.charCount}字` : '';
  const tail = [pages, chars, meta.truncated ? '已截断' : ''].filter(Boolean).join('·');
  return tail ? `${name} (${tail})` : name;
}

export async function compressChatImageAttachment(file, {
  maxSide = CHAT_IMAGE_MAX_SIDE,
  quality = CHAT_IMAGE_JPEG_QUALITY,
  maxBytes = CHAT_IMAGE_COMPRESS_BYTES,
  canvasFactory = null,
  createBitmap = globalThis.createImageBitmap
} = {}) {
  const srcMime = String(file?.type || 'image/jpeg').toLowerCase();
  const name = String(file?.name || '');
  let head = null;
  if (file && typeof file.slice === 'function') {
    try { head = new Uint8Array(await file.slice(0, 2048).arrayBuffer()); } catch { head = null; }
  }
  const animated = isAnimatedImageBytes(head, srcMime, name);
  const isPng = srcMime === 'image/png' || /\.png$/i.test(name)
    || Boolean(head && head.byteLength >= 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47);
  const isJpeg = !isPng && (srcMime === 'image/jpeg' || srcMime === 'image/jpg' || /\.jpe?g$/i.test(name)
    || Boolean(head && head.byteLength >= 2 && head[0] === 0xff && head[1] === 0xd8));
  head = null;
  if (animated || typeof createBitmap !== 'function') {
    return { blob: file, mime: srcMime || 'image/gif', size: Number(file?.size) || 0, compressed: false, animated };
  }
  let bm = null, canvas = null;
  try {
    bm = await createBitmap(file);
    const origW = bm.width || 0, origH = bm.height || 0;
    const needsResize = Math.max(origW, origH) > maxSide;
    const shouldCompress = needsResize || (Number(file?.size) || 0) > maxBytes;
    if (!origW || !origH || !shouldCompress) {
      return { blob: file, mime: srcMime, size: Number(file?.size) || 0, width: origW, height: origH, compressed: false, animated: false };
    }
    const scale = Math.min(1, maxSide / Math.max(origW, origH));
    const tw = Math.max(1, Math.round(origW * scale)), th = Math.max(1, Math.round(origH * scale));
    canvas = canvasFactory ? canvasFactory(tw, th) : (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(tw, th) : null);
    if (!canvas) return { blob: file, mime: srcMime, size: Number(file?.size) || 0, width: origW, height: origH, compressed: false, animated: false };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: file, mime: srcMime, size: Number(file?.size) || 0, width: origW, height: origH, compressed: false, animated: false };
    ctx.drawImage(bm, 0, 0, tw, th);
    bm.close?.(); bm = null;
    const hasAlpha = isJpeg ? false : canvasHasAlpha(ctx, tw, th);
    const keepPng = isPng ? hasAlpha !== false : hasAlpha === true;
    const targetMime = keepPng ? 'image/png' : 'image/jpeg';
    const out = await encodeCanvas(canvas, targetMime, keepPng ? undefined : quality);
    if (out && out.size > 0 && (needsResize || out.size < (Number(file?.size) || Infinity))) {
      return { blob: out, mime: out.type || targetMime, size: out.size, width: tw, height: th, compressed: true, animated: false };
    }
    return { blob: file, mime: srcMime, size: Number(file?.size) || 0, width: origW, height: origH, compressed: false, animated: false };
  } catch {
    return { blob: file, mime: srcMime, size: Number(file?.size) || 0, compressed: false, animated: false };
  } finally {
    try { bm?.close?.(); } catch {}
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}

export async function processSelectedFiles(files = [], {
  currentCount = 0,
  maxAttachments = 8,
  saveImage = saveBlobAsMedia,
  compressImage = compressChatImageAttachment,
  canvasFactory = null,
  nativeApi = globalThis.window?.QibanNative,
  onNotice = null
} = {}) {
  const added = [];
  for (const f of Array.from(files || [])) {
    if (currentCount + added.length >= maxAttachments) break;
    if (String(f.type || '').startsWith('image/')) {
      const prep = await compressImage(f, { canvasFactory });
      const saved = await saveImage(prep.blob, { name: f.name, mime: prep.mime, category: 'attachment' });
      added.push({ id: saved.id, type: 'image', name: f.name, dataRef: saved.dataRef, mime: prep.mime, size: prep.size, previewUrl: saved.dataUrl });
    } else if (isPdfFile(f)) {
      try {
        const pdfAtt = await extractPdfAttachment(f, { nativeApi });
        added.push(pdfAtt);
        if (pdfAtt.pdfMeta?.truncated) {
          onNotice?.(`已提取 ${pdfAtt.name}（达到上限已自动截断至 ${pdfAtt.pdfMeta.extractedPages} 页 / ${pdfAtt.pdfMeta.charCount} 字）`);
        }
      } catch (err) {
        onNotice?.(err?.message || PDF_UNSUPPORTED_MSG);
      }
    } else if (OFFICE_BIN_RE.test(f.name || '')) {
      try {
        added.push(await parseOfficeDocumentFile(f, { nativeApi }));
      } catch (err) {
        onNotice?.(err?.message || `解析 ${f.name || '文档'} 失败`);
      }
    } else if (TEXT_FILE_RE.test(f.name || '')) {
      const text = (await f.text()).slice(0, TEXT_ATTACHMENT_MAX_CHARS);
      added.push({ id: createId('att'), type: 'file', name: f.name, mime: f.type || 'text/plain', size: f.size, textContent: text });
    } else {
      onNotice?.(`暂不支持 ${f.name || '此文件格式'}`);
    }
  }
  return added;
}
