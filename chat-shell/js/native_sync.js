/* Lightweight native container sync, bulk-TTS guard (>6), suspend hook & safe menu stubs. */

import { reconcileMessages, decorateIdentities } from '../adapter/identity.js';
import { repairContactBindings, recoveredContactID } from '../adapter/contact-repair.js';
import { pullProactiveMessages } from '../adapter/kv-cache.js';
import { createThread } from '../adapter/session-ops.js';
import { buildSpeakPayload } from '../adapter/tts-director.js';
import { loadAppStore, saveAppStore, normalizeCharacterRecord, onStoreUpdated } from './storage.js';
import { flushChatStoreSync } from './chat_store_sync.js';
import { BUILTIN_ASSISTANT_ID, filterMirrorRemovedIds, isAssistantContact, mergeMirrorIds, pullNativeSessionMessages, shouldAllowMirrorSlimming, shouldSkipUnloadedNativeSync, slimLoadedMirrorsMap, writeMirrorEntry } from './chat_store_mirror.js';
import { getSettings, readRawSettings, saveSettings } from './settings.js';
import { applySpeechRegex } from './regex_engine.js';
import { canStartNativeCall, getGalSystemContext, isGalActiveFor } from './gal_service.js';
import { isGroupCallActiveFor, suspendGroupCall } from './group_call_service.js';
import { attachStreamingTtsHooks, isHandledByStreamingTts } from './tts_stream_service.js';
import { speakGroupAutoMessageOrFallback } from './tts_group_stream.js';
import { buildSlimMirrorEntry, computeMirrorFieldEdits, hashMessageSignature, hashMirrorText, isMessageMirrorChanged, migrateSigHashes, needsMirrorSlimming, pruneMapByIds, slimMirrorsMap } from './mirror_hash.js';

const MIRROR_KEY = 'fritia_qiban_mirrors';
const HIDDEN_KEY = 'fritia_qiban_hidden_contacts';
const NATIVE_KEY = 'fritia_qiban_native_archive';
const CONFIGURED_KEY = 'fritia_qiban_configured';

const seen = new Set();
const suspendListeners = new Set();
let syncTimer = 0, syncing = null, dirty = false, speechQueue = Promise.resolve();
let hooks = {
  onStoreChanged: null, onOpenThreads: null, onOpenGal: null,
  onOpenSmartKB: null, onOpenSmartMemory: null, onPresentationChanged: null,
  onPlayGalExpression: null, onSuspend: null,
  onOpenGroupPool: null, onOpenGroupCall: null, onOpenGroupTts: null
};

export function onAppSuspend(fn) {
  if (typeof fn === 'function') suspendListeners.add(fn);
  return () => suspendListeners.delete(fn);
}

const playKey = m => `${m.id}:${m.meta?.qibanRevision || 0}`;
const readJson = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
export const shouldSuppressBulkAutoTts = count => Number(count) > 6;
export function cleanupLegacyNativeArchive(storage = globalThis.localStorage) {
  try { if (storage?.getItem?.(NATIVE_KEY) != null) { storage.removeItem?.(NATIVE_KEY); return true; } } catch {}
  return false;
}

export function installSafeNativeHooks(callbacks = {}) {
  hooks = { ...hooks, ...callbacks };
  const w = globalThis.window;
  if (!w) return;
  if (!w.QibanNative) w.QibanNative = { available: false };
  const api = w.QibanNative;
  if (api.supportsUnifiedMemory === undefined && w.QibanAndroid && w.QibanProfile?.capabilities?.unifiedMemory !== true) {
    api.supportsUnifiedMemory = false;
  }
  const toast = msg => (api.notice ? api.notice(msg) : console.info('[Qiban]', msg));

  api.currentConversation = () => { const s = loadAppStore(); return (s.conversations || []).find(c => c.id === s.activeConversationId) || null; };
  api.galContext = ch => {
    const conv = api.currentConversation?.();
    return getGalSystemContext(ch, { isAssistant: conv?.mode === 'assistant', conversationId: conv?.id || '' });
  };
  api.galOwnsSpeech = id => isGalActiveFor(id);
  api.playGalExpression = exprId => hooks.onPlayGalExpression?.(exprId);
  api.presentationChanged = async () => hooks.onPresentationChanged?.();
  api.openGal = async () => (hooks.onOpenGal ? hooks.onOpenGal() : toast('面对面 2D 舞台未就绪。'));
  api.openSmartKB = () => (hooks.onOpenSmartKB ? hooks.onOpenSmartKB() : toast('智能知识库面板未就绪。'));
  api.openSmartMemory = () => (hooks.onOpenSmartMemory ? hooks.onOpenSmartMemory() : toast('智能长期记忆面板未就绪。'));
  api.openGroupPoolSettings = () => (hooks.onOpenGroupPool ? hooks.onOpenGroupPool() : toast('群聊多通道并发池未就绪。'));
  api.openGroupCall = mode => (hooks.onOpenGroupCall ? hooks.onOpenGroupCall(mode) : toast('群组通话未就绪。'));
  api.openGroupTtsSettings = () => (hooks.onOpenGroupTts ? hooks.onOpenGroupTts() : toast('群聊多音色设置未就绪。'));
  api.groupCallOwnsSpeech = id => isGroupCallActiveFor(id);
  if (typeof api.returnToHome !== 'function') api.returnToHome = async () => (api.available ? api.call('returnToHome') : (toast('仅移动端本地容器支持返回主页。'), { ok: false }));
  if (typeof api.toggleGlobalTtsMute !== 'function') {
    let webTtsEnabled = true;
    api.toggleGlobalTtsMute = async muted => {
      if (api.available) return api.call('toggleGlobalTtsMute', typeof muted === 'boolean' ? { muted } : {});
      webTtsEnabled = typeof muted === 'boolean' ? !muted : !webTtsEnabled;
      return { enabled: webTtsEnabled, muted: !webTtsEnabled };
    };
  }
  if (typeof api.openCallTheme !== 'function') api.openCallTheme = async () => (api.available ? api.call('openCallTheme') : { opened: false, supported: false });
  api.startCall = async (opts = {}) => {
    if (!canStartNativeCall()) throw new Error('当前平台暂不支持单人语音通话。');
    const store = loadAppStore(), conv = opts.conversation || store.conversations.find(c => c.id === store.activeConversationId), ch = opts.character || store.characters.find(c => c.id === conv?.memberIds?.[0]);
    if (!conv || conv.type !== 'private' || !ch) throw new Error('请先打开一个角色的私聊，再发起通话。');
    await api.stopAllSpeech?.().catch?.(() => {}); await api.flush?.().catch?.(() => {});
    return api.call('startCall', { mode: opts.mode || 'full', cardID: ch.qibanId || '', characterName: ch.name || '', conversationID: conv.id, inGal: Boolean(opts.inGal), animations: Array.isArray(opts.animations) ? opts.animations : [] });
  };
  api.conversationSessions = async action => {
    const store = loadAppStore(), active = store.conversations.find(c => c.id === store.activeConversationId);
    if (action === 'new') {
      if (!active) return toast('请先选择一个联系人。');
      const saved = saveAppStore(createThread(store, active)); hooks.onStoreChanged?.(saved); return saved;
    }
    if (hooks.onOpenThreads) { hooks.onOpenThreads(); return store; }
    toast('请在左上角抽屉切换历史对话。'); return store;
  };
  api.flush = async () => { clearTimeout(syncTimer); await flushChatStoreSync().catch(() => {}); if (api.available) { await synchronize(); if (dirty) await synchronize(); } await api.flushStorage?.(); };
}

export function configureManagedProviders(profile = {}, storage = globalThis.localStorage) {
  const rawSaved = readRawSettings(storage);
  const old = getSettings(storage);
  const prevManaged = (old.chatProviders || []).find(p => p.id === 'qiban-app');
  const savedManagedModel = String(prevManaged?.model || '').trim();
  const managedModel = savedManagedModel && savedManagedModel !== 'qiban-chat' ? savedManagedModel : (profile?.model || 'qiban-chat');
  const managed = { id: 'qiban-app', name: '栖伴 App 托管接口', protocol: 'qiban-app', apiKey: prevManaged?.apiKey || 'qiban-app-managed', baseUrl: 'https://qiban.app/v1', model: managedModel };
  const vision = { id: 'qiban-app-vision', name: '栖伴识图托管', protocol: 'qiban-app', apiKey: 'qiban-app-managed', baseUrl: 'https://qiban.app/vision/v1', model: 'qiban-vision' };
  let configured = false;
  try { configured = Boolean(JSON.parse(storage?.getItem?.(CONFIGURED_KEY) || 'false')); } catch { configured = false; }
  const others = (old.chatProviders || []).filter(p => p.id !== 'qiban-app' && p.id !== 'qiban-app-vision');
  const hasSavedTemp = rawSaved.temperature !== undefined && rawSaved.temperature !== null && rawSaved.temperature !== '' && Number.isFinite(Number(rawSaved.temperature));
  const profileTempValid = profile?.temperature !== undefined && profile?.temperature !== null && profile?.temperature !== '' && Number.isFinite(Number(profile.temperature));
  const nextTemp = hasSavedTemp ? old.temperature : (profileTempValid ? Number(profile.temperature) : old.temperature);
  const keepDefaultChat = (configured || Boolean(rawSaved.defaultChatProviderId)) && old.defaultChatProviderId;
  const keepDefaultVision = (configured || Boolean(rawSaved.defaultImageCaptionProviderId)) && old.defaultImageCaptionProviderId;
  const saved = saveSettings({
    ...old, chatProviders: [managed, vision, ...others],
    defaultChatProviderId: keepDefaultChat ? old.defaultChatProviderId : 'qiban-app',
    defaultImageCaptionProviderId: keepDefaultVision ? old.defaultImageCaptionProviderId : 'qiban-app-vision',
    temperature: nextTemp
  }, storage);
  storage?.setItem?.(CONFIGURED_KEY, 'true');
  return saved;
}

async function deliverProactive() {
  const items = await pullProactiveMessages();
  if (!items.length) return;
  const store = loadAppStore();
  let changed = false;
  for (const item of items) {
    const ch = (store.characters || []).find(c => c.qibanId === item.persona_id || c.id === `qiban_${item.persona_id}` || c.id === item.persona_id || c.name === item.character_name);
    const conv = ch ? (store.conversations || []).find(cv => cv.type === 'private' && cv.mode !== 'rpg' && cv.memberIds?.includes(ch.id)) : null;
    if (!conv) continue;
    const list = store.messages[conv.id] || (store.messages[conv.id] = []);
    const mid = `proactive_${item.id}`;
    if (list.some(m => m.id === mid)) continue;
    const msg = { id: mid, role: 'assistant', speakerId: ch.id, speakerName: ch.name, text: String(item.content || ''), createdAt: Date.now(), status: 'sent', meta: { qibanProactive: true } };
    list.push(msg); seen.add(playKey(msg)); changed = true;
  }
  if (changed) hooks.onStoreChanged?.(saveAppStore(store));
}

function handleStoreUpdated(storeOrEvent) {
  const api = globalThis.window?.QibanNative;
  if (!api?.available) return;
  const store = storeOrEvent?.detail || storeOrEvent || loadAppStore(), nowMs = Date.now(), toSpeak = [];
  let unseen = 0;
  for (const list of Object.values(store.messages || {})) for (const m of list || []) if (!seen.has(playKey(m))) unseen++;
  const suppress = shouldSuppressBulkAutoTts(unseen);
  for (const [cid, list] of Object.entries(store.messages || {})) {
    const conv = (store.conversations || []).find(c => c.id === cid);
    const activeMatch = !store.activeConversationId || cid === store.activeConversationId;
    for (const m of list || []) {
      const fresh = !m.createdAt || (nowMs - Number(m.createdAt)) < 30_000;
      if (!suppress && activeMatch && fresh && conv?.mode !== 'assistant' && conv?.qibanRpgMuteTts !== true && !isGalActiveFor(cid) && !isGroupCallActiveFor(cid) && !isHandledByStreamingTts(m.id) && api.appSpeechEnabled?.() && !seen.has(playKey(m)) && m.role === 'assistant' && m.status === 'sent' && !m.meta?.qibanRegenerating && m.text) toSpeak.push(m);
      if (m.status !== 'typing') seen.add(playKey(m));
    }
  }
  for (const m of toSpeak) {
    const conv = (store.conversations || []).find(c => (store.messages?.[c.id] || []).some(item => item.id === m.id));
    const spoken = applySpeechRegex(m.text, { isAssistant: conv?.mode === 'assistant' });
    if (!spoken) continue;
    const payload = buildSpeakPayload(m, { cleanedText: spoken, automatic: true, voiceID: api.resolveVoiceForMessage?.(m, conv) || '' });
    if (payload) speechQueue = speechQueue.then(() => speakGroupAutoMessageOrFallback({ msg: m, conv, store, spokenText: spoken, fallbackSpeak: () => api.speak(payload), api })).catch(() => {});
  }
  dirty = true;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { void synchronize().catch(() => {}); }, 1200);
}

async function synchronize() {
  if (!window.QibanNative?.available) return;
  dirty = true;
  if (syncing) return syncing;
  syncing = (async () => { try { do { dirty = false; await syncPass(); } while (dirty); } finally { syncing = null; } })();
  await syncing;
}

async function syncPass() {
  const store = loadAppStore(), mirrors = readJson(MIRROR_KEY, {}), profile = window.QibanProfile;
  for (const conv of (store.conversations || []).filter(c => c.type === 'private' && c.mode !== 'rpg' && c.mode !== 'assistant')) {
    const card = (store.characters || []).find(c => c.id === conv.memberIds?.[0]);
    if (isAssistantContact(card)) continue;
    if (!conv.qibanSessionId) conv.qibanSessionId = crypto.randomUUID();
    const list = store.messages[conv.id] || [], valid = list.filter(m => ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error');
    if (shouldSkipUnloadedNativeSync(conv.id, list)) continue;
    const allIds = new Set(list.map(m => m.id)), validIdSet = new Set(valid.map(m => m.id)), old = mirrors[conv.id] || {};
    const removed = filterMirrorRemovedIds(conv.id, old, allIds);
    const changed = valid.filter(m => isMessageMirrorChanged(m, old));
    const edits = computeMirrorFieldEdits(old, card, profile);
    const { prompt, examples, scenario, promptHash, examplesHash, scenarioHash, promptEdited, examplesEdited, scenarioEdited } = edits;
    if (!changed.length && !removed.length && card.name === old.name && old.active === (store.activeConversationId === conv.id) && old.sessionTitle === conv.qibanThreadTitle && !promptEdited && !examplesEdited && !scenarioEdited && old.qibanId) {
      if (shouldAllowMirrorSlimming(conv.id) && needsMirrorSlimming(old, validIdSet)) {
        writeMirrorEntry(MIRROR_KEY, conv.id, prev => buildSlimMirrorEntry(prev || old, { promptHash, examplesHash, scenarioHash, ids: valid.map(m => m.id), sigHashes: migrateSigHashes(old, validIdSet) }, validIdSet));
      }
      continue;
    }
    const batch = changed.slice(0, 200), removedBatch = removed.slice(0, 200), removedTail = removed.slice(200);
    const msgs = batch.map(m => ({ id: m.id, role: m.role, text: m.text, createdAt: m.createdAt, spokenJapanese: m.meta?.qibanSpokenJapanese || null, spokenChinese: m.meta?.qibanSpokenChinese ?? null }));
    const linked = await window.QibanNative.call('syncContact', {
      active: store.activeConversationId === conv.id,
      contact: { id: card.id, mode: conv.mode || 'companion', sessionID: conv.qibanSessionId, conversationID: conv.id, sessionTitle: conv.qibanThreadTitle && conv.qibanThreadTitle !== '新对话' ? conv.qibanThreadTitle : (list.find(m => m.role === 'user' && m.text)?.text?.slice(0, 36) || '新对话'), qibanId: card.qibanId || old.qibanId || null, name: card.name, prompt, examples, examplesEdited, scenario, scenarioEdited, promptEdited, messages: msgs, removedIds: removedBatch }
    });
    if (linked?.linked) {
      const sigHashes = migrateSigHashes(old, validIdSet), nativeIDs = pruneMapByIds(old.nativeIDs, validIdSet);
      for (const m of batch) { sigHashes[m.id] = hashMessageSignature(m); if (linked.messageIDs?.[m.id]) nativeIDs[m.id] = linked.messageIDs[m.id]; }
      const newest = readJson(MIRROR_KEY, {});
      newest[conv.id] = buildSlimMirrorEntry(newest[conv.id], { qibanId: linked.qibanId, cardID: card.id, sessionID: linked.sessionID || conv.qibanSessionId, active: store.activeConversationId === conv.id, sessionTitle: conv.qibanThreadTitle, resetToken: old.resetToken || '0', promptHash, examplesHash, scenarioHash, name: card.name, ids: mergeMirrorIds(conv.id, old.ids, valid, removedBatch), sigHashes, nativeIDs, pendingRemovedIDs: [...new Set([...(newest[conv.id]?.pendingRemovedIDs || []).filter(id => !removedBatch.includes(id)), ...removedTail])] }, validIdSet);
      localStorage.setItem(MIRROR_KEY, JSON.stringify(newest));
      if (changed.length > 200 || removed.length > 200) dirty = true;
    }
  }
}

export function handleCallTurnDetail(detail = {}, userName = globalThis.window?.QibanProfile?.userName || '你', storage = globalThis.localStorage) {
  const d = detail || {}; if (!d.conversationID) return null;
  const s = loadAppStore(storage), list = s.messages[d.conversationID]; if (!Array.isArray(list)) return null;
  const ch = s.characters.find(c => c.id === s.conversations.find(cv => cv.id === d.conversationID)?.memberIds?.[0]), ts = Date.now();
  const push = (id, role, speakerId, speakerName, text, offset, extra) => {
    if (!text || list.some(m => m.id === id)) return;
    const m = { id: id || crypto.randomUUID(), role, speakerId, speakerName, text, attachments: [], createdAt: ts + offset, status: 'sent', meta: { qibanNativeId: id || '', qibanVoiceCall: true, ...extra } };
    list.push(m); seen.add(playKey(m));
  };
  push(d.userID, 'user', 'player', userName || '你', d.userText, -50, {});
  push(d.assistantID, 'assistant', ch?.id || 'assistant', ch?.name || '伙伴', d.assistantText, 0, { qibanSpokenChinese: d.spokenChinese || undefined, qibanSpokenJapanese: d.spokenJapanese || undefined });
  const saved = saveAppStore(s, storage);
  hooks.onStoreChanged?.(saved);
  return saved;
}

export function handleSuspend() {
  suspendGroupCall();
  hooks.onSuspend?.();
  for (const fn of suspendListeners) { try { fn(); } catch {} }
  if (!globalThis.window?.QibanAudiobookActive) void globalThis.window?.QibanNative?.stopAllSpeech?.({ passiveBackground: true }).catch?.(() => {});
}

export function handleBecameVisible() {
  void deliverProactive();
}

export async function initNativeSync(callbacks = {}) {
  installSafeNativeHooks(callbacks);
  cleanupLegacyNativeArchive();
  const api = globalThis.window?.QibanNative, profile = globalThis.window?.QibanProfile;
  if (!api?.available || !profile) return;
  attachStreamingTtsHooks(api);
  const hidden = new Set(readJson(HIDDEN_KEY, []));
  api.reconcileStore = s => decorateIdentities(s, readJson(MIRROR_KEY, {}), profile.userName);
  api.markDeletedContact = id => {
    if (String(id || '').trim() === BUILTIN_ASSISTANT_ID) return;
    const s = new Set(readJson(HIDDEN_KEY, [])); s.add(id); localStorage.setItem(HIDDEN_KEY, JSON.stringify([...s]));
  };
  let store = loadAppStore(), mirrors = readJson(MIRROR_KEY, {});
  const repair = repairContactBindings(store, mirrors);
  if (repair.changed) { store = repair.store; mirrors = repair.mirrors; }
  const prevActive = store.activeConversationId;
  for (const contact of profile.contacts || []) {
    if (hidden.has(contact.id) || isAssistantContact(contact)) continue;
    const prev = store.characters.find(c => c.id === contact.id);
    const card = normalizeCharacterRecord({ ...prev, ...contact, avatar: prev?.avatar || '', createdAt: prev?.createdAt || Date.now(), updatedAt: Date.now() });
    const idx = store.characters.findIndex(c => c.id === card.id);
    if (idx < 0) store.characters.unshift(card); else store.characters[idx] = card;
    const sessions = contact.sessions?.length ? contact.sessions : [{ id: crypto.randomUUID(), title: '原有对话', active: true }];
    for (let si = 0; si < sessions.length; si++) {
      const ses = sessions[si];
      let conv = store.conversations.find(c => c.type === 'private' && c.mode !== 'rpg' && c.mode !== 'assistant' && c.memberIds[0] === card.id && c.qibanSessionId === ses.id) || (si === 0 ? store.conversations.find(c => c.type === 'private' && c.mode !== 'rpg' && c.mode !== 'assistant' && c.memberIds[0] === card.id && !c.qibanSessionId) : null);
      if (!conv) {
        let cid = card.id === recoveredContactID ? `recovered:${ses.id}` : (ses.externalID || (si === 0 ? `private:${card.id}` : `private:${ses.id}`));
        if (store.conversations.some(c => c.id === cid)) cid = `private:${crypto.randomUUID()}`;
        conv = { id: cid, type: 'private', title: card.name, avatar: card.avatar, memberIds: [card.id], mode: contact.mode === 'assistant' ? 'assistant' : 'companion', createdAt: ses.createdAt || Date.now(), updatedAt: ses.updatedAt || Date.now(), unread: 0, qibanSessionId: ses.id, qibanThreadTitle: ses.title || '原有对话', qibanThreadRoot: '' };
        store.conversations.unshift(conv); store.messages[cid] = [];
      }
      conv.qibanSessionId = ses.id;
      if (shouldSkipUnloadedNativeSync(conv.id, store.messages[conv.id])) continue;
      const rec = await reconcileMessages(store.messages[conv.id] || [], card.id, mirrors[conv.id]);
      const list = await pullNativeSessionMessages(api, contact, ses, conv.id, rec.messages, mirrors[conv.id]);
      list.sort((a, b) => a.createdAt - b.createdAt); store.messages[conv.id] = list;
      const validIds = new Set(list.map(m => m.id));
      mirrors[conv.id] = buildSlimMirrorEntry(mirrors[conv.id], { qibanId: contact.qibanId, cardID: card.id, sessionID: ses.id, sessionTitle: conv.qibanThreadTitle, resetToken: ses.resetToken || contact.resetToken || '0', promptHash: hashMirrorText(contact.prompt || ''), examplesHash: hashMirrorText(card.examples || ''), scenarioHash: hashMirrorText(card.scenario || ''), name: contact.name, ids: mergeMirrorIds(conv.id, mirrors[conv.id]?.ids, list, []), sigHashes: migrateSigHashes(mirrors[conv.id], validIds), nativeIDs: rec.nativeIDs }, validIds);
    }
  }
  mirrors = slimLoadedMirrorsMap(mirrors, store.messages, slimMirrorsMap);
  store.activeConversationId = store.conversations.some(c => c.id === prevActive) ? prevActive : (store.conversations.find(c => c.mode !== 'rpg' && c.memberIds?.[0] === profile.activeId)?.id || store.conversations[0]?.id || '');
  localStorage.setItem(MIRROR_KEY, JSON.stringify(mirrors));
  configureManagedProviders(profile);
  const saved = saveAppStore(store);
  for (const list of Object.values(saved.messages || {})) for (const m of list || []) seen.add(playKey(m));
  onStoreUpdated(handleStoreUpdated);
  void deliverProactive();
}
