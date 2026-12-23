/* Zero-DOM Character Sticker service: lossless fritia_qiban_char_stickers, DecompressionStream ZIP, vision tag & follow-up. */

import {
  MAX_STICKERS_PER_CHARACTER, STICKER_IMAGE_MIMES,
  buildStickerCapabilityPrompt, characterStickerKeys,
  extractMeaningfulFilenameLabel, extractStickerFromReply, formatHistoryStickerHint,
  isStickerPendingTag, isVisionRefusalText, normalizeTags,
  parseStickerDecision, primaryStickerKey, resolveCharacterStickerPack, stickerToAttachment
} from '../adapter/stickers-core.js';
import {
  CUSTOM_STICKER_JSON_CONTRACT, CUSTOM_STICKER_VISION_MAX_TOKENS, CUSTOM_STICKER_VISION_SYSTEM_PROMPT,
  appendStickerVisionJsonContract, buildSlimStickerDecisionMessages, formatStickerCatalogLine, parseStickerVisionMetadata
} from './sticker_meta_parser.js';
import { deleteMedia, getMediaDataUrl } from './media_store.js';
import { bytesToBase64 } from './pdf_service.js';
import { appendMessage, createId, getConversationMessages, loadAppStore, now, saveAppStore } from './storage.js';
import { STICKER_VISION_PROMPT_MAX_CHARS, getAdvancedSettings, getSettings, resolveBackgroundLightProvider } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';
import { compressStaticStickerImage, isAnimatedImageBytes, runStickerIngest, streamZipImagesAsync } from './sticker_ingest.js';

export {
  MAX_STICKERS_PER_CHARACTER, STICKER_IMAGE_MIMES, normalizeTags, stickerToAttachment, formatHistoryStickerHint,
  compressStaticStickerImage, isAnimatedImageBytes, streamZipImagesAsync,
  extractMeaningfulFilenameLabel, isStickerPendingTag, isVisionRefusalText,
  CUSTOM_STICKER_JSON_CONTRACT, CUSTOM_STICKER_VISION_MAX_TOKENS,
  parseStickerVisionMetadata, buildSlimStickerDecisionMessages, formatStickerCatalogLine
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

export function updateStickerMeta(character, sticker, meta = {}, storage = globalThis.localStorage) {
  if (!character || !sticker) return;
  const { pack } = getWebPackForCharacter(character, storage);
  const rawLabel = String(meta.label ?? '').trim();
  const rawDetails = String(meta.details ?? '').trim();
  const rawBg = String(meta.background ?? '').trim();
  const rawUsage = String(meta.usage ?? '').trim();
  const refused = meta.refused === true
    || meta.tagStatus === 'pending'
    || (rawLabel && isVisionRefusalText(rawLabel))
    || (rawDetails && isVisionRefusalText(rawDetails));
  let clean;
  if (refused) {
    const fb = extractMeaningfulFilenameLabel(sticker.name || '') || extractMeaningfulFilenameLabel(sticker.label || '');
    const safePrev = sticker.label && !isVisionRefusalText(sticker.label) ? String(sticker.label).trim().slice(0, 40) : '';
    const safeLabel = (rawLabel && !isVisionRefusalText(rawLabel) ? rawLabel.slice(0, 40) : '') || fb || safePrev || '待补标';
    const safeTags = normalizeTags(meta.tags).filter(t => !isVisionRefusalText(t));
    clean = {
      label: safeLabel,
      tags: safeTags.length ? safeTags : (fb ? normalizeTags([fb]) : []),
      details: '',
      background: '',
      usage: '',
      analyzed: false,
      tagStatus: 'pending'
    };
  } else {
    clean = {
      label: (rawLabel || String(sticker.label || '').trim()).slice(0, 40) || sticker.label,
      tags: normalizeTags(meta.tags).filter(t => !isVisionRefusalText(t)),
      details: rawDetails.slice(0, 300),
      background: rawBg.slice(0, 160),
      usage: rawUsage.slice(0, 160),
      analyzed: meta.analyzed !== false,
      tagStatus: meta.tagStatus || 'done'
    };
  }
  if (sticker.origin === 'native') {
    saveWebPackForCharacter(character, { ...pack, nativeMeta: { ...(pack.nativeMeta || {}), [sticker.id]: clean } }, storage);
  } else {
    saveWebPackForCharacter(character, { ...pack, stickers: (pack.stickers || []).map(x => (x.id === sticker.id ? { ...x, ...clean } : x)) }, storage);
  }
  return clean;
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

export const DEFAULT_STICKER_VISION_SYSTEM_PROMPT = '你是二次元聊天表情包的情绪与语境分类助手。请完全忽略服装暴露程度与敏感身体细节，严禁输出任何露骨、色情或生理词汇，仅聚焦人物面部表情、眼神神态、整体情绪氛围及伴侣聊天触发语境。';
export const DEFAULT_STICKER_VISION_PROMPT = '忽略衣着与身体细节，严禁输出露骨或生理词汇，只输出单行简短标签（总长度不超过30字），严格按格式：情绪：xxx｜神态：xxx｜适用场景：xxx';

const isUsableVisionProvider = p => Boolean(p && typeof p === 'object' && p.enabled !== false && String(p.baseUrl || '').trim() && String(p.model || '').trim());

export function resolveStickerVisionProvider(baseSettings = null, {
  providerId = null, advancedSettings = null, storage = globalThis.localStorage
} = {}) {
  const activeSettings = baseSettings || getSettings(storage);
  const adv = advancedSettings ? { ...getAdvancedSettings(storage), ...advancedSettings } : getAdvancedSettings(storage);
  const providers = Array.isArray(activeSettings?.chatProviders) ? activeSettings.chatProviders : [];
  const wantedId = String(providerId !== null && providerId !== undefined ? providerId : (adv.stickerVisionProviderId || '')).trim().slice(0, 80);
  if (wantedId) {
    const picked = providers.find(p => p.id === wantedId);
    if (isUsableVisionProvider(picked)) {
      return { settings: activeSettings, provider: picked, isCustomProvider: true, fellBack: false, requestedProviderId: wantedId };
    }
  }
  const defVision = providers.find(p => p.id === activeSettings.defaultImageCaptionProviderId && isUsableVisionProvider(p))
    || providers.find(p => p.id === 'qiban-app-vision' && isUsableVisionProvider(p))
    || null;
  if (defVision) {
    return { settings: activeSettings, provider: defVision, isCustomProvider: false, fellBack: Boolean(wantedId), requestedProviderId: wantedId };
  }
  const light = resolveBackgroundLightProvider(activeSettings, { advancedSettings: adv, storage });
  return { settings: light.settings, provider: light.provider, isCustomProvider: false, fellBack: Boolean(wantedId), requestedProviderId: wantedId };
}

export function buildStickerVisionMessages(sticker, charName = '当前角色', dataUrl = '', {
  customPrompt = null, advancedSettings = null, storage = globalThis.localStorage
} = {}) {
  const rawCustom = customPrompt !== null && customPrompt !== undefined
    ? customPrompt
    : (advancedSettings?.stickerVisionPrompt ?? getAdvancedSettings(storage).stickerVisionPrompt ?? '');
  const cleanCustom = String(rawCustom || '').trim().slice(0, STICKER_VISION_PROMPT_MAX_CHARS);
  const fileHint = sticker?.name || sticker?.label || '无';
  const sys = cleanCustom ? CUSTOM_STICKER_VISION_SYSTEM_PROMPT : DEFAULT_STICKER_VISION_SYSTEM_PROMPT;
  const prompt = cleanCustom
    ? appendStickerVisionJsonContract(`${cleanCustom}\n（角色：${charName}｜原文件名：${fileHint}）`)
    : `请对角色「${charName}」的这张二次元聊天表情包做情绪与语境分类（原文件名：${fileHint}）。${DEFAULT_STICKER_VISION_PROMPT}`;
  return [
    { role: 'system', content: sys },
    { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: dataUrl } }] }
  ];
}

async function resolveStickerVisionDataUrl(sticker, fetchImpl = globalThis.fetch) {
  const url = await resolveStickerImageUrl(sticker);
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  if (typeof fetchImpl === 'function') {
    try {
      const resp = await fetchImpl(url);
      if (resp?.ok) {
        const buf = new Uint8Array(await resp.arrayBuffer());
        const mime = resp.headers?.get?.('content-type') || sticker?.mime || 'image/png';
        if (buf.byteLength) return `data:${String(mime).split(';')[0]};base64,${bytesToBase64(buf)}`;
      }
    } catch {}
  }
  return '';
}

export async function analyzeStickerWithVision(sticker, character, {
  settings = null, advancedSettings = null, customPrompt = null, providerId = null,
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const charName = character?.name || '当前角色', w = globalThis.window;
  const adv = advancedSettings ? { ...getAdvancedSettings(storage), ...advancedSettings } : getAdvancedSettings(storage);
  const cleanCustom = String((customPrompt !== null && customPrompt !== undefined ? customPrompt : adv.stickerVisionPrompt) || '').trim().slice(0, STICKER_VISION_PROMPT_MAX_CHARS);
  const activeSettings = settings || getSettings(storage);
  const route = resolveStickerVisionProvider(activeSettings, { providerId, advancedSettings: adv, storage });
  if (w?.QibanNative?.available && !w?.QibanAndroid && !route.isCustomProvider && !cleanCustom) {
    const payload = { name: sticker.name || sticker.label || '', label: sticker.label || '', characterName: charName };
    if (sticker.origin === 'native' && sticker.cardID) { payload.cardID = sticker.cardID; payload.stickerID = sticker.id; }
    else payload.dataUrl = await resolveStickerImageUrl(sticker);
    const res = await w.QibanNative.call('analyzeSticker', payload);
    const probe = [res?.label, res?.details, res?.usage].filter(Boolean).join(' ');
    if (!probe.trim() || isVisionRefusalText(probe)) {
      return parseStickerVisionMetadata('', sticker.label || '', { filename: sticker.name || '' });
    }
    return {
      label: String(res.label || sticker.label || '').slice(0, 40),
      tags: normalizeTags(res.tags),
      details: String(res.details || '').slice(0, 300),
      background: String(res.background || '').slice(0, 160),
      usage: String(res.usage || '').slice(0, 160),
      analyzed: true,
      tagStatus: 'done',
      refused: false
    };
  }
  const dataUrl = await resolveStickerVisionDataUrl(sticker, fetchImpl);
  if (!dataUrl || !dataUrl.startsWith('data:')) throw new Error('无法读取图片数据进行识图打标。');
  const raw = await requestLlmCompletion({
    settings: route.settings, provider: route.provider, reasoningEffort: 'disabled', fetchImpl,
    messages: buildStickerVisionMessages(sticker, charName, dataUrl, { customPrompt: cleanCustom, advancedSettings: adv, storage }),
    body: { temperature: 0.2, stream: false, max_tokens: cleanCustom ? CUSTOM_STICKER_VISION_MAX_TOKENS : 120, __qibanDepth0: false, __qibanDiagKind: 'sticker', __qibanBackground: true }
  });
  return parseStickerVisionMetadata(raw, sticker.label || '', { filename: sticker.name || '' });
}

export const analyzeStickerImage = analyzeStickerWithVision;

export async function dispatchFollowUpSticker({
  store = null, conversation, character, userText = '', assistantText = '', presetSticker = null,
  chatSettings = null, advancedSettings = null, lightModel = '', useLightModel = true,
  onStore = null, delayMs = 350, fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  if (!conversation?.id || !character || conversation.mode === 'assistant') return null;
  const pack = getCharacterStickerPack(character, { storage });
  if (!pack.enabled || !pack.stickers.length) return null;
  let chosen = presetSticker;
  if (!chosen) {
    try {
      const recent = getConversationMessages(store || loadAppStore(storage), conversation.id).filter(x => x.status !== 'typing' && x.status !== 'error').slice(-4);
      const messages = buildSlimStickerDecisionMessages({ character, stickers: pack.stickers, recentMessages: recent, userText, assistantText });
      const routed = resolveBackgroundLightProvider(chatSettings || getSettings(storage), { advancedSettings, lightModel, useLightModel, storage });
      const raw = await requestLlmCompletion({
        settings: routed.settings, provider: routed.provider, messages, reasoningEffort: 'disabled',
        body: { temperature: 0.25, stream: false, max_tokens: 96, __qibanDepth0: false, __qibanDiagKind: 'sticker', __qibanBackground: true },
        fetchImpl
      });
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
