/* Zero-DOM Character Sticker service: lossless fritia_qiban_char_stickers, DecompressionStream ZIP, vision tag & follow-up. */

import {
  MAX_STICKERS_PER_CHARACTER, STICKER_IMAGE_MIMES,
  buildStickerCapabilityPrompt, buildStickerDecisionMessages, characterStickerKeys,
  extractStickerFromReply, formatHistoryStickerHint, normalizeTags,
  parseStickerDecision, parseVisionMetadata, primaryStickerKey, resolveCharacterStickerPack, stickerToAttachment
} from '../adapter/stickers-core.js';
import { deleteMedia, getMediaDataUrl } from './media_store.js';
import { appendMessage, createId, getConversationMessages, loadAppStore, now, saveAppStore } from './storage.js';
import { getSettings } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';
import { compressStaticStickerImage, isAnimatedImageBytes, runStickerIngest, streamZipImagesAsync } from './sticker_ingest.js';

export {
  MAX_STICKERS_PER_CHARACTER, STICKER_IMAGE_MIMES, normalizeTags, stickerToAttachment, formatHistoryStickerHint,
  compressStaticStickerImage, isAnimatedImageBytes, streamZipImagesAsync
};
export const STICKER_STORAGE_KEY = 'fritia_qiban_char_stickers';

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

export function ingestStickerFiles(files, character, opts = {}) {
  return runStickerIngest(files, character, {
    ...opts,
    getPack: getWebPackForCharacter,
    savePack: saveWebPackForCharacter
  });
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
    body: { temperature: 0.2, stream: false, max_tokens: 500, __qibanDiagKind: 'sticker', __qibanBackground: true }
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
      const raw = await requestLlmCompletion({ settings: chatSettings || getSettings(storage), messages, reasoningEffort: 'disabled', body: { temperature: 0.25, stream: false, max_tokens: 96, __qibanDiagKind: 'sticker', __qibanBackground: true }, fetchImpl });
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
