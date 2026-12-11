/* Zero-DOM Character Sticker service: lossless fritia_qiban_char_stickers, DecompressionStream ZIP, vision tag & follow-up. */

import {
  MAX_STICKERS_PER_CHARACTER, MAX_STICKER_IMAGE_BYTES, MAX_STICKER_ZIP_BYTES, STICKER_IMAGE_MIMES,
  buildStickerCapabilityPrompt, buildStickerDecisionMessages, characterStickerKeys, decodeZipFilename,
  deriveStickerLabel, extensionOf, extractStickerFromReply, formatHistoryStickerHint, normalizeTags,
  parseStickerDecision, parseVisionMetadata, primaryStickerKey, resolveCharacterStickerPack, stickerToAttachment
} from '../adapter/stickers-core.js';
import { deleteMedia, getMediaDataUrl, saveBlobAsMedia } from './media_store.js';
import { appendMessage, createId, getConversationMessages, loadAppStore, now, saveAppStore } from './storage.js';
import { getSettings } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';

export { MAX_STICKERS_PER_CHARACTER, STICKER_IMAGE_MIMES, normalizeTags, stickerToAttachment, formatHistoryStickerHint };
export const STICKER_STORAGE_KEY = 'fritia_qiban_char_stickers';
const MAX_ZIP_ENTRIES = 10000;
const MAX_CENTRAL_DIR_BYTES = 16 * 1024 * 1024;

export function readStickerStore(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage?.getItem?.(STICKER_STORAGE_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch { return {}; }
}

export function writeStickerStore(next, storage = globalThis.localStorage) {
  storage?.setItem?.(STICKER_STORAGE_KEY, JSON.stringify(next || {}));
}

const getNativeContacts = () => (Array.isArray(globalThis.window?.QibanProfile?.contacts) ? globalThis.window.QibanProfile.contacts : []);

export function getCharacterStickerPack(character, { storage = globalThis.localStorage, nativeContacts = null } = {}) {
  return resolveCharacterStickerPack(character, readStickerStore(storage), nativeContacts ?? getNativeContacts());
}

export function getWebPackForCharacter(character, storage = globalThis.localStorage) {
  const store = readStickerStore(storage), key = primaryStickerKey(character);
  for (const c of characterStickerKeys(character)) if (store[c]) return { store, key: c, pack: store[c] };
  return { store, key, pack: { enabled: true, stickers: [], nativeMeta: {} } };
}

export function saveWebPackForCharacter(character, pack, storage = globalThis.localStorage) {
  const store = readStickerStore(storage), key = primaryStickerKey(character);
  if (!key) return;
  for (const c of characterStickerKeys(character)) if (c !== key) delete store[c];
  store[key] = {
    enabled: pack.enabled !== false,
    stickers: Array.isArray(pack.stickers) ? pack.stickers : [],
    ...(pack.nativeMeta && Object.keys(pack.nativeMeta).length ? { nativeMeta: pack.nativeMeta } : {})
  };
  writeStickerStore(store, storage);
}

export function updateStickerMeta(character, sticker, meta, storage = globalThis.localStorage) {
  if (!character || !sticker) return;
  const { pack } = getWebPackForCharacter(character, storage);
  const clean = {
    label: String(meta.label || sticker.label || '').trim().slice(0, 40) || sticker.label,
    tags: normalizeTags(meta.tags),
    details: String(meta.details || '').trim().slice(0, 300),
    background: String(meta.background || '').trim().slice(0, 160),
    usage: String(meta.usage || '').trim().slice(0, 160),
    analyzed: true
  };
  if (sticker.origin === 'native') {
    saveWebPackForCharacter(character, { ...pack, nativeMeta: { ...(pack.nativeMeta || {}), [sticker.id]: clean } }, storage);
  } else {
    saveWebPackForCharacter(character, { ...pack, stickers: (pack.stickers || []).map(x => (x.id === sticker.id ? { ...x, ...clean } : x)) }, storage);
  }
}

export async function removeWebSticker(character, stickerId, storage = globalThis.localStorage) {
  const { pack } = getWebPackForCharacter(character, storage);
  const target = (pack.stickers || []).find(s => s.id === stickerId);
  if (target?.dataRef) await deleteMedia(target.dataRef).catch(() => {});
  saveWebPackForCharacter(character, { ...pack, stickers: (pack.stickers || []).filter(s => s.id !== stickerId) }, storage);
}

export async function clearWebStickers(character, storage = globalThis.localStorage) {
  const { pack } = getWebPackForCharacter(character, storage);
  for (const item of pack.stickers || []) if (item?.dataRef) await deleteMedia(item.dataRef).catch(() => {});
  saveWebPackForCharacter(character, { ...pack, stickers: [] }, storage);
}

export function buildCharacterStickerPrompt(character, { isAssistant = false, storage = globalThis.localStorage, nativeContacts = null } = {}) {
  if (isAssistant || !character) return '';
  return buildStickerCapabilityPrompt(character, readStickerStore(storage), nativeContacts ?? getNativeContacts());
}

export function applyCharacterStickerReply(text, character, { isAssistant = false, storage = globalThis.localStorage, nativeContacts = null } = {}) {
  if (isAssistant || !character) return { text: String(text ?? ''), attachments: [], matchedSticker: null, strippedCount: 0 };
  return extractStickerFromReply(text, character, readStickerStore(storage), nativeContacts ?? getNativeContacts());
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

/* Native DecompressionStream('deflate-raw') streaming ZIP extractor (1GB-safe, UTF-8/GBK, zero vendor fflate). */
export async function streamZipImagesAsync(size, readRange, onEntry) {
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
  let processed = 0;
  for (const it of items) {
    if (it.lOff + 30 > size) { skipped++; continue; }
    const lh = await readRange(it.lOff, it.lOff + 30), lv = new DataView(lh.buffer, lh.byteOffset, lh.byteLength);
    if (lv.getUint32(0, true) !== 0x04034b50) { skipped++; continue; }
    const start = it.lOff + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
    if (start + it.comp > size) { skipped++; continue; }
    const payload = await readRange(start, start + it.comp);
    let data = null;
    try { data = it.method === 0 ? payload : await boundedInflateRaw(payload, MAX_STICKER_IMAGE_BYTES); } catch { skipped++; continue; }
    if (!data?.byteLength || data.byteLength > MAX_STICKER_IMAGE_BYTES) { skipped++; continue; }
    const name = it.rawName.replace(/\\/g, '/').split('/').pop() || 'sticker.png', ext = extensionOf(name);
    processed++;
    const cont = await onEntry({ name, ext, mime: STICKER_IMAGE_MIMES[ext] || 'image/png', data }, processed, items.length);
    if (cont === false) { skipped += Math.max(0, items.length - processed); break; }
  }
  return { total: items.length, processed, skipped };
}

function nextStickerId(list = []) {
  let max = 0;
  for (const x of list) { const m = /^w(\d+)$/.exec(String(x?.id || '')); if (m) max = Math.max(max, Number(m[1]) || 0); }
  return `w${max + 1}`;
}

async function probeDims(blob) {
  try {
    if (typeof createImageBitmap === 'function') {
      const bm = await createImageBitmap(blob);
      const sz = { width: bm.width || 256, height: bm.height || 256 };
      bm.close?.();
      return sz;
    }
  } catch {}
  return { width: 256, height: 256 };
}

export async function ingestStickerFiles(files, character, { onProgress = null, storage = globalThis.localStorage } = {}) {
  if (!character) throw new Error('请先选择角色。');
  const { pack } = getWebPackForCharacter(character, storage);
  const list = [...(pack.stickers || [])];
  let added = 0, skipped = 0;
  const appendImg = async (name, mime, bytesOrBlob) => {
    if (list.length >= MAX_STICKERS_PER_CHARACTER) { skipped++; return false; }
    const blob = bytesOrBlob instanceof Blob ? bytesOrBlob : new Blob([bytesOrBlob], { type: mime });
    if (!blob.size || blob.size > MAX_STICKER_IMAGE_BYTES) { skipped++; return true; }
    const saved = await saveBlobAsMedia(blob, { category: 'char-sticker', name });
    const dims = await probeDims(blob), id = nextStickerId(list);
    list.push({ id, label: deriveStickerLabel(name, list.length + 1), name: String(name || `${id}.png`).slice(0, 120), mime: blob.type || mime || 'image/png', size: blob.size, dataRef: saved.dataRef, tags: [], details: '', background: '', usage: '', analyzed: false, width: dims.width, height: dims.height });
    added++;
    return list.length < MAX_STICKERS_PER_CHARACTER;
  };
  for (const file of Array.from(files || [])) {
    const ext = extensionOf(file.name);
    if (ext === 'zip' || /zip/i.test(file.type || '')) {
      const sum = await streamZipImagesAsync(file.size, async (s, e) => new Uint8Array(await file.slice(s, e).arrayBuffer()), async (entry, idx, total) => {
        onProgress?.(`正在流式解压 ${idx}/${total}…`);
        return appendImg(entry.name, entry.mime, entry.data);
      });
      skipped += sum.skipped;
      if (!sum.total) throw new Error(`压缩包「${file.name}」中没有 PNG/JPG/WEBP/GIF 图片。`);
    } else if (STICKER_IMAGE_MIMES[ext] || String(file.type || '').startsWith('image/')) {
      await appendImg(file.name, STICKER_IMAGE_MIMES[ext] || file.type || 'image/png', file);
    } else skipped++;
  }
  if (!added) throw new Error(list.length >= MAX_STICKERS_PER_CHARACTER ? `表情包已达上限（${MAX_STICKERS_PER_CHARACTER} 张）。` : '未导入有效表情图片。');
  saveWebPackForCharacter(character, { ...pack, enabled: pack.enabled !== false, stickers: list }, storage);
  return { added, skipped, total: list.length };
}

export async function resolveStickerImageUrl(sticker) {
  if (!sticker) return '';
  if (sticker.dataRef) { const u = await getMediaDataUrl(sticker.dataRef); if (u) return u; }
  if (sticker.dataUrl) return sticker.dataUrl;
  return sticker.url || '';
}

export async function analyzeStickerWithVision(sticker, character, { settings = null, fetchImpl = globalThis.fetch, storage = globalThis.localStorage } = {}) {
  const charName = character?.name || '当前角色', w = globalThis.window;
  if (w?.QibanNative?.available && !w?.QibanAndroid) {
    const payload = { name: sticker.name || sticker.label || '', label: sticker.label || '', characterName: charName };
    if (sticker.origin === 'native' && sticker.cardID) { payload.cardID = sticker.cardID; payload.stickerID = sticker.id; }
    else payload.dataUrl = await resolveStickerImageUrl(sticker);
    const res = await w.QibanNative.call('analyzeSticker', payload);
    return { label: String(res.label || sticker.label || '').slice(0, 40), tags: normalizeTags(res.tags), details: String(res.details || '').slice(0, 300), background: String(res.background || '').slice(0, 160), usage: String(res.usage || '').slice(0, 160), analyzed: true };
  }
  const dataUrl = await resolveStickerImageUrl(sticker);
  if (!dataUrl || !dataUrl.startsWith('data:')) throw new Error('无法读取图片数据进行识图打标。');
  const activeSettings = settings || getSettings(storage);
  const visionProvider = (activeSettings.chatProviders || []).find(p => p.id === activeSettings.defaultImageCaptionProviderId)
    || (activeSettings.chatProviders || []).find(p => p.id === 'qiban-app-vision') || null;
  const prompt = `请观察角色「${charName}」的这张表情包（原标签：${sticker.label || sticker.name || '无'}），仅输出合法 JSON：{"label":"核心标题(2-10字)","tags":["关键词1","关键词2"],"details":"画面表情姿势服装细节(30-90字)","background":"背景氛围(15-40字)","usage":"适用聊天语境(15-40字)"}`;
  const raw = await requestLlmCompletion({
    settings: activeSettings, provider: visionProvider, reasoningEffort: 'disabled', fetchImpl,
    messages: [{ role: 'system', content: '你是精确的图像标注助手，只输出合法 JSON。' }, { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] }],
    body: { temperature: 0.2, stream: false, max_tokens: 500 }
  });
  return parseVisionMetadata(raw, sticker.label || sticker.name);
}

export async function dispatchFollowUpSticker({
  store = null, conversation, character, userText = '', assistantText = '', presetSticker = null,
  chatSettings = null, onStore = null, delayMs = 350, fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  if (!conversation?.id || !character || conversation.mode === 'assistant') return null;
  const pack = getCharacterStickerPack(character, { storage });
  if (!pack.enabled || !pack.stickers.length) return null;
  let chosen = presetSticker;
  if (!chosen) {
    try {
      const recent = getConversationMessages(store || loadAppStore(storage), conversation.id).filter(x => x.status !== 'typing' && x.status !== 'error').slice(-6);
      const messages = buildStickerDecisionMessages({ character, stickers: pack.stickers, recentMessages: recent, userText, assistantText });
      const raw = await requestLlmCompletion({ settings: chatSettings || getSettings(storage), messages, reasoningEffort: 'disabled', body: { temperature: 0.25, stream: false, max_tokens: 96 }, fetchImpl });
      const decision = parseStickerDecision(raw, pack.stickers);
      if (!decision.send || !decision.sticker) return null;
      chosen = decision.sticker;
    } catch { return null; }
  }
  if (delayMs > 0) await new Promise(r => setTimeout(r, delayMs));
  const loaded = loadAppStore(storage);
  const baseStore = loaded.conversations?.some(c => c.id === conversation.id) ? loaded : store;
  if (!baseStore?.conversations?.some(c => c.id === conversation.id)) return null;
  const updated = saveAppStore(appendMessage(baseStore, conversation.id, {
    id: createId('msg'), role: 'assistant', speakerId: character.id, speakerName: character.name, text: '',
    attachments: [stickerToAttachment(chosen)], createdAt: now(), status: 'sent',
    meta: { modelReplySucceeded: true, qibanStickerFollowUp: true, qibanStickerId: chosen.id }
  }), storage);
  onStore?.(updated);
  return chosen;
}
