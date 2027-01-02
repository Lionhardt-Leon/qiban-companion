/* Zero-DOM capability check, offline voice eligibility, bluetoothOnly & telemetry wiring for qiban-stream-tts/1. */

import {
  findCharacterVoiceBinding, loadGroupTtsConfig, resolveChatVoiceForCharacter
} from '../adapter/group-tts.js';
import { recordDiagEvent } from './diag_logger.js';

const OFFLINE_PREFIX_RE = /^(?:hq|fast|qwen3):/i;
const NON_OFFLINE_PREFIX_RE = /^(?:system\.|cloud:|remote:)/i;

let nativeVoicesCache = null;
let voicesInFlight = null;
let voicesEpoch = 0;
let boundApi = null;
let unbindEvents = null;
const eventHooks = new Set();
const activeNativeTurns = new Set();

export function markNativeTurnActive(turnId) {
  const id = String(turnId || '').trim();
  if (id) activeNativeTurns.add(id);
}

export function clearNativeTurns(turnId = '') {
  const id = String(turnId || '').trim();
  if (id) activeNativeTurns.delete(id);
  else activeNativeTurns.clear();
}

export function hasActiveNativeTurns() {
  return activeNativeTurns.size > 0;
}

export function supportsStreamingTts(api = globalThis.window?.QibanNative) {
  return Boolean(api?.available && api?.supportsStreamingTts?.() === true);
}

export function getCachedStreamingVoices() {
  return nativeVoicesCache;
}

export async function refreshStreamingNativeVoices(api = globalThis.window?.QibanNative) {
  const epoch = ++voicesEpoch;
  if (!api?.available || typeof api.call !== 'function') {
    nativeVoicesCache = null;
    return null;
  }
  try {
    const result = await api.call('listVoices');
    if (epoch !== voicesEpoch) return nativeVoicesCache;
    nativeVoicesCache = result;
    if (result) api.cachedVoices = result;
  } catch {
    if (epoch === voicesEpoch) nativeVoicesCache = null;
  }
  return nativeVoicesCache;
}

export function ensureStreamingNativeVoices(api = globalThis.window?.QibanNative) {
  if (nativeVoicesCache) return Promise.resolve(nativeVoicesCache);
  if (!api?.available || typeof api.call !== 'function') return Promise.resolve(null);
  if (!voicesInFlight) {
    const promise = refreshStreamingNativeVoices(api).finally(() => {
      if (voicesInFlight === promise) voicesInFlight = null;
    });
    voicesInFlight = promise;
  }
  return voicesInFlight;
}

export function normalizeOfflineVoiceId(rawId, nativeVoices = null) {
  const id = String(rawId || '').trim();
  if (!id || NON_OFFLINE_PREFIX_RE.test(id) || OFFLINE_PREFIX_RE.test(id)) return id;
  const info = nativeVoices || nativeVoicesCache;
  if (!info) return id;
  const strip = v => String(v?.id || '').trim().replace(OFFLINE_PREFIX_RE, '');
  if ((info.voices || []).some(v => strip(v) === id)) return `hq:${id}`;
  if ((info.fastVoices || []).some(v => strip(v) === id)) return `fast:${id}`;
  return id;
}

export function isOfflineNativeVoiceDescriptor(voice, nativeVoices = null) {
  if (!voice || voice.kind !== 'native') return false;
  const info = nativeVoices || nativeVoicesCache;
  const id = normalizeOfflineVoiceId(voice.voiceId, info);
  if (NON_OFFLINE_PREFIX_RE.test(id)) return false;
  if (OFFLINE_PREFIX_RE.test(id)) return true;
  if (!info) return Boolean(supportsStreamingTts());
  const localCount = (info.voices?.length || 0) + (info.fastVoices?.length || 0);
  return localCount > 0 && info.remoteEnabled !== true;
}

export function resolveOfflineStreamingVoice({
  character = null, conversation = null, voiceID = '', automatic = true,
  nativeVoices = nativeVoicesCache, storage = globalThis.localStorage,
  api = globalThis.window?.QibanNative
} = {}) {
  if (!supportsStreamingTts(api)) return { eligible: false, reason: 'unsupported' };
  const profile = globalThis.window?.QibanProfile;
  if (automatic) {
    if (!api.appSpeechEnabled?.()) return { eligible: false, reason: 'tts_disabled' };
    if (profile?.autoPlay === false) return { eligible: false, reason: 'auto_play_off' };
    if (conversation?.mode === 'assistant' || conversation?.qibanRpgMuteTts === true) {
      return { eligible: false, reason: 'conv_muted' };
    }
    if (conversation?.id && (api.galOwnsSpeech?.(conversation.id) || api.groupCallOwnsSpeech?.(conversation.id))) {
      return { eligible: false, reason: 'owned_by_stage_or_call' };
    }
  } else if (api.ttsEnabled?.() === false) {
    return { eligible: false, reason: 'tts_disabled' };
  }

  const cfg = loadGroupTtsConfig(storage);
  const bluetoothOnly = cfg.audioOutputMode !== 'speaker';
  const bound = findCharacterVoiceBinding(character, cfg);
  if (bound && ['cloud', 'webspeech', 'mimo'].includes(bound.source)) {
    return { eligible: false, reason: 'non_native_binding' };
  }

  const info = nativeVoices || nativeVoicesCache;
  const explicit = normalizeOfflineVoiceId(voiceID || bound?.voiceId || '', info);
  const language = String(info?.language || profile?.language || 'zh');
  if (explicit) {
    if (NON_OFFLINE_PREFIX_RE.test(explicit)) return { eligible: false, reason: 'non_offline_voice' };
    if (OFFLINE_PREFIX_RE.test(explicit)) {
      return { eligible: true, speakerId: explicit, language, bluetoothOnly };
    }
  }

  if (info) {
    const localCount = (info.voices?.length || 0) + (info.fastVoices?.length || 0);
    if (info.remoteEnabled === true) return { eligible: false, reason: 'remote_tts_enabled' };
    if (localCount === 0) return { eligible: false, reason: 'no_offline_voices' };
    const matched = resolveChatVoiceForCharacter(character, info, {
      isGroup: conversation?.type === 'group',
      config: cfg
    });
    if (matched && NON_OFFLINE_PREFIX_RE.test(matched)) return { eligible: false, reason: 'non_offline_voice' };
    const defaultVoice = matched || info.voices?.[0]?.id || info.fastVoices?.[0]?.id || '';
    return { eligible: true, speakerId: defaultVoice, language, bluetoothOnly };
  }

  const profVoice = String(profile?.voiceID || '').trim();
  if (profVoice && NON_OFFLINE_PREFIX_RE.test(profVoice)) return { eligible: false, reason: 'non_offline_voice' };
  return { eligible: true, speakerId: explicit || profVoice, language, bluetoothOnly };
}

export function onInternalStreamingTtsEvent(fn) {
  if (typeof fn !== 'function') return () => {};
  eventHooks.add(fn);
  return () => eventHooks.delete(fn);
}

function dispatchNativeStreamingEvent(ev) {
  if (!ev || ev.type !== 'streamingTts') return;
  const kind = String(ev.event || '');
  if (kind === 'playbackStarted') {
    if (ev.turnId) markNativeTurnActive(ev.turnId);
    recordDiagEvent({
      kind: 'tts', ok: true, ttftMs: ev.ttfaMs, totalMs: ev.ttfaMs,
      detail: `streaming ${ev.speakerId || 'offline'} · 首块${ev.firstChunkChars ?? 0}字 · TTFA ${ev.ttfaMs ?? 0}ms`
    });
  } else if (kind === 'turnFinished') {
    if (ev.turnId) clearNativeTurns(ev.turnId);
  } else if (kind === 'interrupted') {
    if (ev.turnId) clearNativeTurns(ev.turnId);
    const reason = String(ev.reason || 'interrupted');
    recordDiagEvent({
      kind: 'tts', ok: true, totalMs: ev.cancelMs,
      detail: `streaming interrupted(${reason}) · cancel ${ev.cancelMs ?? 0}ms`
    });
    if (reason.toLowerCase() === 'audio_route_blocked') {
      boundApi?.notice?.('🎧 耳机/蓝牙已断开，已静音防外放。');
    }
  } else if (kind === 'error') {
    if (ev.turnId) clearNativeTurns(ev.turnId);
    recordDiagEvent({
      kind: 'tts', ok: false,
      detail: `streaming ${ev.turnId || ''}`,
      error: String(ev.message || 'streaming tts error')
    });
  }
  for (const fn of [...eventHooks]) {
    try {
      fn(ev);
    } catch {}
  }
}

export function attachStreamingTtsHooks(api = globalThis.window?.QibanNative, storage = globalThis.localStorage) {
  if (!api?.available) return;
  if (boundApi !== api) {
    unbindEvents?.();
    boundApi = api;
    unbindEvents = typeof api.onStreamingTtsEvent === 'function'
      ? api.onStreamingTtsEvent(dispatchNativeStreamingEvent)
      : null;
  }
  if (typeof api.resolveVoiceForMessage !== 'function') {
    api.resolveVoiceForMessage = (msg, conv = null) => {
      const charObj = msg ? { id: msg.speakerId || '', name: msg.speakerName || '' } : null;
      return resolveChatVoiceForCharacter(charObj, nativeVoicesCache, {
        isGroup: conv?.type === 'group',
        config: loadGroupTtsConfig(storage)
      }) || '';
    };
  }
  void ensureStreamingNativeVoices(api);
}

export function resetStreamingVoiceState() {
  voicesEpoch++;
  nativeVoicesCache = null;
  voicesInFlight = null;
  activeNativeTurns.clear();
  unbindEvents?.();
  unbindEvents = null;
  boundApi = null;
}
