/* Zero-DOM Group Voice/Video Call service: drives adapter/group-tts.js (no MiMO), barge-in truncation & suspend cleanup. */

import {
  GroupTtsEngine, cleanSpokenCallLine, loadGroupTtsConfig, matchLocalVoiceForCharacter, saveGroupTtsConfig
} from '../adapter/group-tts.js';
import { getConversationMessages, loadAppStore, saveAppStore } from './storage.js';
import { getSettings } from './settings.js';
import { preemptRoundtable, runRoundtableTurn, sendGroupPlayerMessage } from './roundtable_engine.js';
import { acquireMobileCameraStream, buildCameraConstraints, buildEphemeralVideoAttachment, captureVideoFrame, registerMediaStream, stopRegisteredStreams } from './call_camera.js';
import { recordDiagEvent } from './diag_logger.js';
import { createGroupStreamCoordinator } from './tts_group_stream.js';

export { buildCameraConstraints, captureVideoFrame, cleanSpokenCallLine, loadGroupTtsConfig, matchLocalVoiceForCharacter, registerMediaStream, saveGroupTtsConfig };

export function truncateBargeInText(text, elapsedSec, totalSec) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const total = Number(totalSec) || 0, elapsed = Math.max(0, Number(elapsedSec) || 0);
  if (total > 0.05 && elapsed / total >= 0.98) return null;
  const chars = [...raw], ratio = total > 0.05 ? Math.min(1, elapsed / total) : 0;
  const keep = elapsed <= 0.02 ? 0 : Math.max(1, Math.min(chars.length - 1, Math.round(chars.length * ratio)));
  return `${chars.slice(0, keep).join('')}[被打断]`;
}

// Direct adapter/group-tts.js driver without legacy MiMO clone dependency.
const ttsEngine = new GroupTtsEngine({ synthesizeMimo: null, getTtsProvider: () => null });
const groupStream = createGroupStreamCoordinator({
  onRouteBlocked: () => handleAudioRouteEvent({ connected: false, routeName: '', fromStreamEvent: true })
});
ttsEngine.setStreamDelegate(groupStream);
const listeners = new Set(), activePlayback = new Map();
let seenCallMsgIds = new Set(), callTicket = 0, cameraTicket = 0, activeAbortCtrl = null, recStopper = null, noticeHook = null, videoFrameProvider = null;

const callState = {
  active: false, mode: 'voice', conversationId: '', title: '', startedAt: 0,
  aiListenEachOther: true, aiBanterMaxRounds: 3, cameraOn: false, cameraLoading: false, cameraFacing: 'user', visionEnabled: false,
  listening: false, audioRoute: { connected: true, routeName: '', blocked: false },
  ttsStats: { synthesizing: 0, playing: 0, totalSynthesized: 0, maxConcurrentObserved: 0 },
  members: [], tiles: {}, captions: []
};

const emit = () => { const snap = getGroupCallState(); for (const fn of listeners) { try { fn(snap); } catch {} } };
export const onGroupCallState = fn => { if (typeof fn === 'function') listeners.add(fn); return () => listeners.delete(fn); };
export const setGroupCallNoticeHook = fn => { noticeHook = typeof fn === 'function' ? fn : null; };
export const setActiveRecStopper = fn => { recStopper = typeof fn === 'function' ? fn : null; };
export const setVideoFrameProvider = fn => { videoFrameProvider = typeof fn === 'function' ? fn : null; };
export const getGroupTtsEngine = () => ttsEngine;
export const handleGroupCallSpeechLevel = value => groupStream.handleSpeechLevel(value);
export const isGroupCallActiveFor = convId => Boolean(callState.active && callState.conversationId === convId);
export const resumeAudioGesture = () => ttsEngine.ensureAudioContext();
export const trackActivePlayback = entry => { if (entry?.msgId) activePlayback.set(entry.msgId, entry); };

export function getGroupCallState() {
  return {
    ...callState, audioRoute: { ...callState.audioRoute }, ttsStats: { ...callState.ttsStats },
    members: [...callState.members], captions: [...callState.captions],
    tiles: Object.fromEntries(Object.entries(callState.tiles).map(([k, v]) => [k, { ...v }]))
  };
}

export function stopAllMediaTracks() {
  cameraTicket++;
  callState.cameraLoading = false;
  return stopRegisteredStreams();
}

export async function startCameraStream({ facing = callState.cameraFacing, mediaDevices = globalThis.navigator?.mediaDevices } = {}) {
  stopAllMediaTracks();
  if (!callState.active || callState.mode !== 'video' || !callState.cameraOn || !mediaDevices?.getUserMedia) {
    emit();
    return null;
  }
  const ticket = ++cameraTicket;
  callState.cameraFacing = facing === 'environment' ? 'environment' : 'user';
  callState.cameraLoading = true;
  emit();
  let stream = null;
  const camStart = Date.now();
  try {
    stream = await acquireMobileCameraStream({ facing: callState.cameraFacing, mediaDevices });
    recordDiagEvent({ kind: 'camera', ok: Boolean(stream), totalMs: Date.now() - camStart, detail: `group-call ${callState.cameraFacing}` });
  } catch (err) {
    recordDiagEvent({ kind: 'camera', ok: false, totalMs: Date.now() - camStart, error: String(err?.message || err) });
    throw err;
  } finally {
    if (ticket === cameraTicket) callState.cameraLoading = false;
  }
  if (!stream || ticket !== cameraTicket || !callState.active || !callState.cameraOn) {
    for (const t of stream?.getTracks?.() || []) { try { t.stop(); } catch {} }
    emit();
    return null;
  }
  registerMediaStream(stream); emit();
  return stream;
}

export function toggleGroupCallOption(key, value) {
  if (key === 'aiListenEachOther') callState.aiListenEachOther = value ?? !callState.aiListenEachOther;
  if (key === 'cameraOn') { callState.cameraOn = value ?? !callState.cameraOn; if (!callState.cameraOn) stopAllMediaTracks(); }
  if (key === 'cameraFacing') callState.cameraFacing = value || (callState.cameraFacing === 'user' ? 'environment' : 'user');
  if (key === 'visionEnabled') callState.visionEnabled = value ?? !callState.visionEnabled;
  if (key === 'listening') callState.listening = Boolean(value);
  emit();
  return getGroupCallState();
}

export async function syncAudioRoute(active = true, storage = globalThis.localStorage) {
  const cfg = loadGroupTtsConfig(storage), btOnly = cfg.audioOutputMode !== 'speaker';
  const native = globalThis.window?.QibanNative;
  if (!native?.available) {
    callState.audioRoute = { connected: true, routeName: '', blocked: false };
    ttsEngine.setOutputBlocked(false); emit();
    return callState.audioRoute;
  }
  try {
    const res = await native.call('audioRoute', { active: Boolean(active), bluetoothOnly: btOnly, speakerphone: !btOnly });
    callState.audioRoute = { connected: Boolean(res?.connected), routeName: res?.routeName || '', blocked: Boolean(active && btOnly && !res?.connected) };
  } catch { callState.audioRoute = { connected: false, routeName: '', blocked: false }; }
  ttsEngine.setOutputBlocked(callState.audioRoute.blocked); emit();
  return callState.audioRoute;
}

export function handleAudioRouteEvent(detail = {}, storage = globalThis.localStorage) {
  if (!callState.active) return;
  const btOnly = loadGroupTtsConfig(storage).audioOutputMode !== 'speaker', wasBlocked = callState.audioRoute.blocked;
  const connected = Boolean(detail?.connected);
  callState.audioRoute = { connected, routeName: String(detail?.routeName || ''), blocked: Boolean(globalThis.window?.QibanNative?.available && btOnly && !connected) };
  ttsEngine.setOutputBlocked(callState.audioRoute.blocked, { fromStreamEvent: Boolean(detail?.fromStreamEvent) }); emit();
  if (callState.audioRoute.blocked && !wasBlocked) noticeHook?.('🎧 耳机/蓝牙已断开，已立即静音防外放（点顶部按钮可手动切外放）。');
}

export function bargeIn({ store = null, onStore = null, nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()), storage = globalThis.localStorage } = {}) {
  const updates = new Map();
  for (const [msgId, pb] of activePlayback.entries()) {
    const truncated = truncateBargeInText(pb.originalText, (nowMs - pb.startedAt) / 1000, pb.totalSec);
    if (truncated) updates.set(msgId, { convId: pb.convId || callState.conversationId, text: truncated });
  }
  activePlayback.clear();
  if (updates.size) {
    const cur = store || loadAppStore(storage), byConv = new Map();
    for (const [mid, u] of updates) { if (!byConv.has(u.convId)) byConv.set(u.convId, new Map()); byConv.get(u.convId).set(mid, u.text); }
    const next = { ...cur, messages: { ...(cur.messages || {}) } };
    for (const [cid, map] of byConv) next.messages[cid] = (next.messages[cid] || []).map(m => (map.has(m.id) ? { ...m, text: map.get(m.id) } : m));
    const saved = saveAppStore(next, storage);
    onStore?.(saved);
  }
  callTicket++;
  try { activeAbortCtrl?.abort(); } catch {}
  activeAbortCtrl = null;
  if (callState.conversationId) preemptRoundtable(callState.conversationId);
  void groupStream.bargeIn('user_barge_in');
  ttsEngine.stopAll();
  for (const m of callState.members) callState.tiles[m.id] = { ...(callState.tiles[m.id] || {}), status: '在线', level: 0 };
  emit();
  return { truncatedCount: updates.size, updates };
}

export async function startGroupCall({ store = loadAppStore(), conversation, mode = 'voice', storage = globalThis.localStorage } = {}) {
  if (!conversation || conversation.type !== 'group') throw new Error('请先进入一个群聊，再开启群组语音/视频通话。');
  const limit = Math.max(2, Math.min(conversation.groupSettings?.maxParticipants || 6, 8));
  const members = (conversation.memberIds || []).map(id => (store.characters || []).find(c => c.id === id)).filter(Boolean).slice(0, limit);
  if (!members.length) throw new Error('当前群聊还没有成员。');

  resumeAudioGesture();
  const ticket = ++callTicket;
  Object.assign(callState, {
    active: true, mode: mode === 'video' ? 'video' : 'voice', conversationId: conversation.id,
    title: conversation.title || '群聊通话', startedAt: Date.now(), cameraOn: mode === 'video', cameraLoading: mode === 'video', visionEnabled: mode === 'video',
    listening: false, members, captions: [],
    tiles: Object.fromEntries(members.map(m => [m.id, { status: '在线', subtitle: '', level: 0 }]))
  });
  seenCallMsgIds = new Set(getConversationMessages(store, conversation.id).map(m => m.id));
  ttsEngine.onStats = stats => { callState.ttsStats = { ...stats }; emit(); };
  emit();

  if (typeof globalThis.window !== 'undefined') await ttsEngine.refreshNativeVoices();
  await globalThis.window?.QibanNative?.stopAllSpeech?.().catch?.(() => {});
  if (ticket !== callTicket) return getGroupCallState();
  if (globalThis.window?.QibanNative?.available) {
    const cfg = loadGroupTtsConfig(storage);
    const voiceIDs = [...new Set(members.map((m, i) => ttsEngine.resolveSpeakerVoice(m, i, cfg)?.voiceId).filter(Boolean))];
    if (voiceIDs.length) globalThis.window.QibanNative.call('prewarmVoices', { voiceIDs }).catch(() => {});
  }
  await syncAudioRoute(true, storage);
  return getGroupCallState();
}

export async function sendGroupCallTurn({
  text = '', isAiContinue = false, store = loadAppStore(), onStore = null,
  chatSettings = null, reasoningEffort = '', depth0Config = null, captureFrame = null,
  fetchImpl = globalThis.fetch, searchMemory = undefined, storage = globalThis.localStorage
} = {}) {
  if (!callState.active) return store;
  const conv = (store.conversations || []).find(c => c.id === callState.conversationId && c.type === 'group');
  if (!conv) return store;
  const clean = String(text || '').trim();
  if (!clean && !isAiContinue) return store;

  resumeAudioGesture();
  let curStore = store, triggerText = clean, triggerMessageId = '', triggerAttachments = [];
  if (!isAiContinue) {
    bargeIn({ store: curStore, onStore: s => { curStore = s; onStore?.(s); }, storage });
    if (callState.mode === 'video' && callState.cameraOn && callState.visionEnabled) {
      let rawFrame = null;
      try { const fn = typeof captureFrame === 'function' ? captureFrame : videoFrameProvider; rawFrame = fn ? await fn() : null; } catch {}
      const ephemeralFrame = buildEphemeralVideoAttachment(rawFrame);
      if (ephemeralFrame) triggerAttachments = [ephemeralFrame];
    }
    const persistedText = triggerAttachments.length ? `${clean} [视频画面帧]` : clean;
    callState.captions = [...callState.captions, { speakerName: globalThis.window?.QibanProfile?.userName || '分析员', text: triggerAttachments.length ? `${clean} 📷` : clean, isSelf: true, ts: Date.now() }].slice(-24);
    // Ephemeral video frame NEVER persists into fritia_next_chat_store or localStorage!
    const sent = await sendGroupPlayerMessage({ store: curStore, conversation: conv, text: persistedText, attachments: [], onStore: s => { curStore = s; onStore?.(s); }, storage });
    curStore = sent.store; triggerMessageId = sent.message.id; seenCallMsgIds.add(sent.message.id);
  } else {
    const lastBot = [...getConversationMessages(curStore, conv.id)].reverse().find(m => m.role === 'assistant' && m.status === 'sent' && m.text);
    const prevLine = cleanSpokenCallLine(lastBot?.text || '').slice(0, 100);
    triggerText = prevLine ? `（通话实时场景：刚听到 ${lastBot?.speakerName || '大家'} 说「${prevLine}」，请自然接话互动！）` : '（通话实时场景：大家正在群语音通话，请自然聊聊轻松话题。）';
  }
  if (typeof globalThis.window !== 'undefined' && !ttsEngine.nativeVoices) await ttsEngine.refreshNativeVoices();
  const ticket = callTicket, ctrl = new AbortController();
  activeAbortCtrl = ctrl;
  for (const m of callState.members) callState.tiles[m.id] = { ...(callState.tiles[m.id] || {}), status: '思考中…' };
  emit();

  const audioJobs = [];
  const onProgress = next => {
    curStore = next; onStore?.(next);
    if (ticket !== callTicket || !callState.active) return;
    for (const msg of getConversationMessages(next, conv.id)) {
      if (msg.role !== 'assistant' || msg.status !== 'sent' || !msg.text || seenCallMsgIds.has(msg.id)) continue;
      seenCallMsgIds.add(msg.id);
      const sp = callState.members.find(m => m.id === msg.speakerId) || { id: msg.speakerId, name: msg.speakerName };
      const idx = Math.max(0, callState.members.findIndex(m => m.id === sp.id));
      callState.captions = [...callState.captions, { speakerName: sp.name || msg.speakerName, text: msg.text, isSelf: false, ts: Date.now() }].slice(-24);
      callState.tiles[sp.id] = { ...(callState.tiles[sp.id] || {}), status: '合成语音…', subtitle: cleanSpokenCallLine(msg.text) || msg.text };
      if (callState.aiListenEachOther) {
        for (const o of callState.members) {
          if (o.id !== sp.id && ['在线', '思考中…'].includes(callState.tiles[o.id]?.status)) callState.tiles[o.id] = { ...callState.tiles[o.id], status: `正在听 ${sp.name} 说话…` };
        }
      }
      emit();
      if (typeof globalThis.window === 'undefined') continue;
      const ttsStart = Date.now();
      const job = ttsEngine.enqueueSpeech({
        id: msg.id, character: sp, speakerIndex: idx, totalSpeakers: callState.members.length, text: msg.text,
        onSynthStart: () => { if (ticket === callTicket) { callState.tiles[sp.id] = { ...(callState.tiles[sp.id] || {}), status: '合成语音…' }; emit(); } },
        onPlayStart: dur => {
          recordDiagEvent({ kind: 'tts', ok: true, totalMs: Date.now() - ttsStart, detail: `群通话 ${sp.name || msg.speakerName} · ${Number(dur || 0).toFixed(1)}s` });
          trackActivePlayback({ convId: conv.id, msgId: msg.id, originalText: msg.text, totalSec: Number(dur) || Math.max(0.8, [...msg.text].length / 4.8), startedAt: typeof performance !== 'undefined' ? performance.now() : Date.now() });
          if (ticket === callTicket) { callState.tiles[sp.id] = { ...(callState.tiles[sp.id] || {}), status: '正在说话' }; emit(); }
        },
        onLevel: level => { if (ticket === callTicket) { callState.tiles[sp.id] = { ...(callState.tiles[sp.id] || {}), level }; emit(); } },
        onPlayEnd: ok => { if (!ok) recordDiagEvent({ kind: 'tts', ok: false, totalMs: Date.now() - ttsStart, detail: `群通话 ${sp.name || msg.speakerName}`, error: '播放中断或跳过' }); if (ok) activePlayback.delete(msg.id); if (ticket === callTicket) { callState.tiles[sp.id] = { ...(callState.tiles[sp.id] || {}), status: '在线', level: 0 }; emit(); } }
      });
      audioJobs.push(job.playPromise);
    }
  };

  const convForCall = { ...conv, groupSettings: { ...(conv.groupSettings || {}), autoBotChat: true, botAtMentionTriggersReply: callState.aiListenEachOther, botChainLimit: callState.aiListenEachOther ? Math.max(2, callState.aiBanterMaxRounds) : 1 } };
  await runRoundtableTurn({
    store: curStore, conversation: convForCall, characters: curStore.characters, triggerText, triggerAttachments, triggerMessageId,
    chatSettings: chatSettings || getSettings(storage), reasoningEffort, depth0Config, signal: ctrl.signal,
    callContext: { inCall: true, mode: callState.mode, aiListenEachOther: callState.aiListenEachOther, hasVideoFrame: triggerAttachments.length > 0 },
    onStore: onProgress, fetchImpl, ...(searchMemory ? { searchMemory } : {}), storage
  });
  if (ticket === callTicket) {
    for (const m of callState.members) {
      if (callState.tiles[m.id]?.status === '思考中…' || callState.tiles[m.id]?.status?.startsWith('正在听')) callState.tiles[m.id] = { ...callState.tiles[m.id], status: '在线' };
    }
    emit();
  }
  await Promise.allSettled(audioJobs);
  return curStore;
}

export function endGroupCall() {
  callTicket++;
  try { activeAbortCtrl?.abort(); } catch {}
  activeAbortCtrl = null;
  try { recStopper?.(); } catch {}
  recStopper = null;
  videoFrameProvider = null;
  const stoppedTracks = stopAllMediaTracks();
  if (callState.conversationId) preemptRoundtable(callState.conversationId);
  activePlayback.clear();
  ttsEngine.setOutputBlocked(false); ttsEngine.stopAll(); ttsEngine.suspendAudio(); ttsEngine.onStats = null;
  void syncAudioRoute(false);
  Object.assign(callState, {
    active: false, conversationId: '', title: '', startedAt: 0, cameraOn: false, cameraLoading: false, visionEnabled: false, listening: false,
    members: [], tiles: {}, captions: [], ttsStats: { synthesizing: 0, playing: 0, totalSynthesized: 0, maxConcurrentObserved: 0 }
  });
  emit();
  return { active: false, stoppedTracks };
}

export const suspendGroupCall = () => endGroupCall();
