/* Zero-DOM serial sticker ZIP/image ingestion: frame-yielding, static WebP/JPEG compression, abort & batch flush. */

import {
  MAX_STICKERS_PER_CHARACTER, MAX_STICKER_IMAGE_BYTES, MAX_STICKER_ZIP_BYTES, STICKER_IMAGE_MIMES,
  decodeZipFilename, deriveStickerLabel, extensionOf
} from '../adapter/stickers-core.js';
import { saveBlobAsMedia } from './media_store.js';
import { flushNativeSettings } from './settings.js';

export const STICKER_MAX_SIDE = 512;
export const STICKER_COMPRESS_BYTES = 150 * 1024;
export const STICKER_WEBP_QUALITY = 0.82;
export const STICKER_BATCH_FLUSH_SIZE = 10;

const MAX_ZIP_ENTRIES = 10000;
const MAX_CENTRAL_DIR_BYTES = 16 * 1024 * 1024;

function hasAscii(bytes, token, maxScan = 512) {
  const len = Math.min(bytes.byteLength, maxScan), tLen = token.length;
  for (let i = 0; i <= len - tLen; i++) {
    let ok = true;
    for (let j = 0; j < tLen; j++) if (bytes[i + j] !== token.charCodeAt(j)) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}

export function isAnimatedImageBytes(bytes, mime = '', name = '') {
  const m = String(mime || '').toLowerCase(), ext = extensionOf(name);
  if (m === 'image/gif' || ext === 'gif') return true;
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) return false;
  // GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return true;
  // Animated WebP (VP8X animation flag 0x02 or ANIM chunk)
  if (hasAscii(bytes, 'RIFF', 4) && hasAscii(bytes.subarray(8, 12), 'WEBP', 4)) {
    if (hasAscii(bytes, 'ANIM', 256)) return true;
    if (bytes.byteLength >= 21 && hasAscii(bytes.subarray(12, 16), 'VP8X', 4) && (bytes[20] & 0x02) !== 0) return true;
  }
  // APNG: acTL chunk before IDAT
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const scanLen = Math.min(bytes.byteLength, 2048);
    let pos = 8;
    while (pos + 8 <= scanLen) {
      const view = new DataView(bytes.buffer, bytes.byteOffset + pos, 8);
      const cLen = view.getUint32(0, false);
      const tag = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
      if (tag === 'acTL') return true;
      if (tag === 'IDAT') break;
      pos += 12 + cLen;
    }
  }
  return false;
}

export async function encodeCanvas(canvas, mime, quality) {
  if (typeof canvas.convertToBlob === 'function') {
    try { return await canvas.convertToBlob({ type: mime, quality }); } catch { return null; }
  }
  if (typeof canvas.toBlob === 'function') {
    return new Promise(res => { try { canvas.toBlob(b => res(b || null), mime, quality); } catch { res(null); } });
  }
  return null;
}

export function canvasHasAlpha(ctx, width, height) {
  if (typeof ctx?.getImageData !== 'function') return null;
  try {
    const data = ctx.getImageData(0, 0, width, height)?.data;
    if (!data?.length) return null;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
    return false;
  } catch { return null; }
}

const isPngSource = (head, mime, name) =>
  String(mime || '').toLowerCase() === 'image/png' || extensionOf(name) === 'png'
  || Boolean(head && head.byteLength >= 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47);
const isJpegSource = (head, mime, name) =>
  ['image/jpeg', 'image/jpg'].includes(String(mime || '').toLowerCase()) || ['jpg', 'jpeg'].includes(extensionOf(name))
  || Boolean(head && head.byteLength >= 2 && head[0] === 0xff && head[1] === 0xd8);

export async function compressStaticStickerImage(blob, {
  mime = '', name = '', rawBytes = null, maxSide = STICKER_MAX_SIDE,
  maxBytes = STICKER_COMPRESS_BYTES, quality = STICKER_WEBP_QUALITY, canvasFactory = null
} = {}) {
  const srcMime = blob?.type || mime || 'image/png';
  let head = rawBytes instanceof Uint8Array ? rawBytes : null;
  if (!head && blob && typeof blob.slice === 'function') {
    try { head = new Uint8Array(await blob.slice(0, 2048).arrayBuffer()); } catch { head = null; }
  }
  const animated = isAnimatedImageBytes(head, srcMime, name);
  const srcIsPng = isPngSource(head, srcMime, name);
  const srcIsJpeg = !srcIsPng && isJpegSource(head, srcMime, name);
  head = null;
  if (typeof createImageBitmap !== 'function') {
    return { blob, mime: srcMime, width: 256, height: 256, compressed: false };
  }
  let bm = null, canvas = null;
  try {
    bm = await createImageBitmap(blob);
    const origW = bm.width || 256, origH = bm.height || 256;
    const needsResize = Math.max(origW, origH) > maxSide;
    const isStaticLossless = srcIsPng || srcIsJpeg;
    const shouldCompress = !animated && (isStaticLossless || blob.size > maxBytes || needsResize);
    if (!shouldCompress) return { blob, mime: srcMime, width: origW, height: origH, compressed: false };

    const scale = Math.min(1, maxSide / Math.max(origW, origH));
    const tw = Math.max(1, Math.round(origW * scale)), th = Math.max(1, Math.round(origH * scale));
    canvas = canvasFactory ? canvasFactory(tw, th) : (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(tw, th) : null);
    if (!canvas) return { blob, mime: srcMime, width: origW, height: origH, compressed: false };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob, mime: srcMime, width: origW, height: origH, compressed: false };
    ctx.drawImage(bm, 0, 0, tw, th);
    bm.close?.(); bm = null;

    // Never downgrade transparent or PNG stickers to JPEG (black cutout background on iOS WebKit).
    const preserveAlpha = srcIsPng || (!srcIsJpeg && canvasHasAlpha(ctx, tw, th) !== false);
    let out = await encodeCanvas(canvas, 'image/webp', quality);
    if (!out || out.type !== 'image/webp' || !out.size) {
      if (preserveAlpha) out = (out && out.type === 'image/png' && out.size) ? out : await encodeCanvas(canvas, 'image/png');
      else out = await encodeCanvas(canvas, 'image/jpeg', quality);
    }
    if (out && out.size > 0 && (needsResize || out.size < blob.size || (blob.size > maxBytes && out.type !== srcMime))) {
      return { blob: out, mime: out.type || (preserveAlpha ? 'image/png' : 'image/jpeg'), width: tw, height: th, compressed: true };
    }
    return { blob, mime: srcMime, width: origW, height: origH, compressed: false };
  } catch {
    return { blob, mime: srcMime, width: 256, height: 256, compressed: false };
  } finally {
    try { bm?.close?.(); } catch {}
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}

async function boundedInflateRaw(rawBytes, maxBytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('当前运行环境不支持 DecompressionStream 解压。');
  const reader = new Blob([rawBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel().catch(() => {}); throw new Error('表情图片解压超出 20MB 限制'); }
      chunks.push(value);
    }
  } finally { try { reader.releaseLock(); } catch {} }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.byteLength; }
  return out;
}

function isSafeImagePath(rawName) {
  const norm = String(rawName || '').replace(/\\/g, '/');
  if (!norm || norm.endsWith('/')) return false;
  const parts = norm.split('/').filter(Boolean);
  if (!parts.length || parts.some(p => p === '__MACOSX' || p === '..' || p.startsWith('.'))) return false;
  const base = parts.at(-1);
  return Boolean(base && !base.startsWith('._') && base !== '.DS_Store' && STICKER_IMAGE_MIMES[extensionOf(base)]);
}

/* Native DecompressionStream('deflate-raw') streaming ZIP extractor with AbortSignal cancellation. */
export async function streamZipImagesAsync(size, readRange, onEntry, { signal = null } = {}) {
  if (!Number.isFinite(size) || size < 22 || size > MAX_STICKER_ZIP_BYTES) throw new Error('表情包压缩文件大小无效或超过 1GB 上限。');
  const tailSize = Math.min(size, 65557);
  const tail = await readRange(size - tailSize, size);
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = -1;
  for (let o = tail.byteLength - 22; o >= 0; o--) {
    if (tv.getUint32(o, true) === 0x06054b50 && o + 22 + tv.getUint16(o + 20, true) === tail.byteLength) { eocd = o; break; }
  }
  if (eocd < 0) throw new Error('不是有效的 ZIP 表情包文件。');
  const count = tv.getUint16(eocd + 10, true), cdSize = tv.getUint32(eocd + 12, true), cdOff = tv.getUint32(eocd + 16, true);
  if (!count || count > MAX_ZIP_ENTRIES || cdSize > MAX_CENTRAL_DIR_BYTES || cdOff + cdSize > size) throw new Error('ZIP 目录无效或条目过多。');
  const cd = await readRange(cdOff, cdOff + cdSize);
  const cv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const items = [];
  let cur = 0, skipped = 0;
  for (let i = 0; i < count; i++) {
    if (cur + 46 > cd.byteLength || cv.getUint32(cur, true) !== 0x02014b50) throw new Error('ZIP 目录已损坏。');
    const flags = cv.getUint16(cur + 8, true), method = cv.getUint16(cur + 10, true);
    const comp = cv.getUint32(cur + 20, true), uncomp = cv.getUint32(cur + 24, true);
    const nLen = cv.getUint16(cur + 28, true), eLen = cv.getUint16(cur + 30, true), cLen = cv.getUint16(cur + 32, true);
    const lOff = cv.getUint32(cur + 42, true), next = cur + 46 + nLen + eLen + cLen;
    if (next > cd.byteLength) throw new Error('ZIP 条目长度无效。');
    const rawName = decodeZipFilename(cd.subarray(cur + 46, cur + 46 + nLen), Boolean(flags & 0x0800));
    cur = next;
    if (!isSafeImagePath(rawName)) continue;
    if ((flags & 1) !== 0 || (method !== 0 && method !== 8) || uncomp <= 0 || uncomp > MAX_STICKER_IMAGE_BYTES || comp > MAX_STICKER_IMAGE_BYTES + 4096) { skipped++; continue; }
    items.push({ rawName, method, comp, lOff });
  }
  let processed = 0, cancelled = false;
  for (const it of items) {
    if (signal?.aborted) { cancelled = true; break; }
    if (it.lOff + 30 > size) { skipped++; continue; }
    const lh = await readRange(it.lOff, it.lOff + 30), lv = new DataView(lh.buffer, lh.byteOffset, lh.byteLength);
    if (lv.getUint32(0, true) !== 0x04034b50) { skipped++; continue; }
    const start = it.lOff + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
    if (start + it.comp > size) { skipped++; continue; }
    const payload = await readRange(start, start + it.comp);
    if (signal?.aborted) { cancelled = true; break; }
    let data = null;
    try { data = it.method === 0 ? payload : await boundedInflateRaw(payload, MAX_STICKER_IMAGE_BYTES); } catch { skipped++; continue; }
    if (!data?.byteLength || data.byteLength > MAX_STICKER_IMAGE_BYTES) { skipped++; continue; }
    const name = it.rawName.replace(/\\/g, '/').split('/').pop() || 'sticker.png', ext = extensionOf(name);
    processed++;
    const cont = await onEntry({ name, ext, mime: STICKER_IMAGE_MIMES[ext] || 'image/png', data }, processed, items.length);
    data = null;
    if (signal?.aborted) { cancelled = true; break; }
    if (cont === false) { skipped += Math.max(0, items.length - processed); break; }
  }
  return { total: items.length, processed, skipped, cancelled };
}

function nextStickerId(list = []) {
  let max = 0;
  for (const x of list) { const m = /^w(\d+)$/.exec(String(x?.id || '')); if (m) max = Math.max(max, Number(m[1]) || 0); }
  return `w${max + 1}`;
}

export async function runStickerIngest(files, character, {
  getPack, savePack, onProgress = null, signal = null, storage = globalThis.localStorage,
  saveMedia = saveBlobAsMedia, flushStorage = flushNativeSettings,
  yieldFrame = () => new Promise(r => setTimeout(r, 16)),
  batchSize = STICKER_BATCH_FLUSH_SIZE, canvasFactory = null, compressImage = compressStaticStickerImage
} = {}) {
  if (!character) throw new Error('请先选择角色。');
  const { pack } = getPack(character, storage);
  const list = [...(pack.stickers || [])];
  const every = Math.max(1, Math.floor(Number(batchSize) || STICKER_BATCH_FLUSH_SIZE));
  let added = 0, skipped = 0, dirty = 0, cancelled = false, flushCount = 0;

  const commitBatch = async () => {
    if (!dirty) return;
    savePack(character, { ...pack, enabled: pack.enabled !== false, stickers: list }, storage);
    dirty = 0;
    flushCount++;
    await flushStorage?.();
  };

  const appendImg = async (name, mime, bytesOrBlob) => {
    if (signal?.aborted) { cancelled = true; return false; }
    if (list.length >= MAX_STICKERS_PER_CHARACTER) { skipped++; return false; }
    const rawBytes = bytesOrBlob instanceof Uint8Array ? bytesOrBlob : null;
    let blob = bytesOrBlob instanceof Blob ? bytesOrBlob : new Blob([bytesOrBlob], { type: mime });
    if (!blob.size || blob.size > MAX_STICKER_IMAGE_BYTES) { blob = null; skipped++; return true; }
    const prep = await compressImage(blob, { mime, name, rawBytes, canvasFactory });
    blob = null;
    let outBlob = prep.blob;
    const saved = await saveMedia(outBlob, { category: 'char-sticker', name, mime: prep.mime });
    const outSize = outBlob?.size || saved?.size || 0;
    outBlob = null;
    const id = nextStickerId(list);
    list.push({
      id, label: deriveStickerLabel(name, list.length + 1), name: String(name || `${id}.png`).slice(0, 120),
      mime: prep.mime || mime || 'image/png', size: outSize, dataRef: saved.dataRef,
      tags: [], details: '', background: '', usage: '', analyzed: false, width: prep.width, height: prep.height
    });
    added++; dirty++;
    if (dirty >= every) await commitBatch();
    await yieldFrame?.();
    if (signal?.aborted) { cancelled = true; return false; }
    return list.length < MAX_STICKERS_PER_CHARACTER;
  };

  try {
    const fileArr = Array.from(files || []);
    for (let fi = 0; fi < fileArr.length; fi++) {
      if (signal?.aborted) { cancelled = true; break; }
      const file = fileArr[fi], ext = extensionOf(file.name);
      if (ext === 'zip' || /zip/i.test(file.type || '')) {
        const sum = await streamZipImagesAsync(file.size, async (s, e) => new Uint8Array(await file.slice(s, e).arrayBuffer()), async (entry, idx, total) => {
          onProgress?.(`正在流式导入 ${idx}/${total}（已入库 ${added} 张）…`);
          return appendImg(entry.name, entry.mime, entry.data);
        }, { signal });
        skipped += sum.skipped;
        if (sum.cancelled) { cancelled = true; break; }
        if (!sum.total) throw new Error(`压缩包「${file.name}」中没有 PNG/JPG/WEBP/GIF 图片。`);
      } else if (STICKER_IMAGE_MIMES[ext] || String(file.type || '').startsWith('image/')) {
        onProgress?.(`正在导入图片 ${fi + 1}/${fileArr.length}…`);
        await appendImg(file.name, STICKER_IMAGE_MIMES[ext] || file.type || 'image/png', file);
      } else skipped++;
    }
  } finally {
    await commitBatch();
  }
  if (cancelled) return { added, skipped, total: list.length, cancelled: true, flushCount };
  if (!added) throw new Error(list.length >= MAX_STICKERS_PER_CHARACTER ? `表情包已达上限（${MAX_STICKERS_PER_CHARACTER} 张）。` : '未导入有效表情图片。');
  return { added, skipped, total: list.length, cancelled: false, flushCount };
}
