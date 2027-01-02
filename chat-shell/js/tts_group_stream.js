/* Zero-DOM Group Chat & Group Voice Call streaming TTS arbiter coordinator (qiban-stream-tts/1). */

import { cleanSpokenCallLine, loadGroupTtsConfig, resolveChatVoiceForCharacter } from '../adapter/group-tts.js';
import { directSpeech } from '../adapter/tts-director.js';
import { filterTextForStreamingTts } from './tts_stream_filter.js';
import {
  attachStreamingTtsHooks, clearNativeTurns, ensureStreamingNativeVoices, getCachedStreamingVoices,
  hasActiveNativeTurns, isOfflineNativeVoiceDescriptor, markNativeTurnActive, normalizeOfflineVoiceId,
  onInternalStreamingTtsEvent, resolveOfflineStreamingVoice, supportsStreamingTts
} from './tts_stream_voice.js';

const OFFLINE_ID_RE = /^(?:hq|fast|qwen3):/i;

const TURN_SAFETY_TIMEOUT_MS = 90_000;

export function createGroupStreamCoordinator({
  onRouteBlocked = null,
  safetyTimeoutMs = TURN_SAFETY_TIMEOUT_MS,
  apiProvider = () => globalThis.window?.QibanNative
} = {}) {
  const activeTurns = new Map();
  let webBarrier = Promise.resolve();
  let enqueueTail = Promise.resolve();
  let currentPlayingTurnId = '';

  const finishTurn = (turnId, ok) => {
    const entry = activeTurns.get(turnId);
    if (!entry || entry.done) return;
    entry.done = true;
    clearTimeout(entry.timer);
    activeTurns.delete(turnId);
    if (currentPlayingTurnId === turnId) currentPlayingTurnId = '';
    entry.onLevel?.(0);
    entry.onPlayEnd?.(ok);
    entry.releaseNext?.();
    entry.resolvePlay?.();
  };

  const failAllTurns = () => {
    for (const tid of [...activeTurns.keys()]) {
      finishTurn(tid, false);
    }
  };

  onInternalStreamingTtsEvent(ev => {
    if (!ev || ev.type !== 'streamingTts') return;
    const tid = String(ev.turnId || '');
    const kind = String(ev.event || '');
    if (kind === 'interrupted') {
      const reason = String(ev.reason || '').toLowerCase();
      if (tid) {
        if (!activeTurns.has(tid)) return;
        finishTurn(tid, false);
      }
      if (reason === 'audio_route_blocked') onRouteBlocked?.(ev);
      return;
    }
    const entry = tid ? activeTurns.get(tid) : null;
    if (!entry || entry.done) return;
    if (kind === 'playbackStarted') {
      currentPlayingTurnId = tid;
      entry.started = true;
      entry.onPlayStart?.(entry.estSec);
    } else if (kind === 'turnFinished') {
      finishTurn(tid, true);
    } else if (kind === 'error') {
      finishTurn(tid, false);
    }
  });

  function canHandle({ voice, nativeVoices } = {}) {
    const api = apiProvider();
    if (!supportsStreamingTts(api)) return false;
    return isOfflineNativeVoiceDescriptor(voice, nativeVoices || getCachedStreamingVoices());
  }

  function enqueueTurn({
    id, character = null, speakerIndex = 0, text = '', rawText = '', voice, config = loadGroupTtsConfig(), nativeVoices = null,
    prevChain = Promise.resolve(), prevKind = 'none', isCurrent = () => true,
    releaseNext = null, fallback = null, onSynthStart = null, onPlayStart = null, onLevel = null, onPlayEnd = null
  }) {
    const api = apiProvider();
    attachStreamingTtsHooks(api);
    const turnId = `grp_${id || Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const filtered = cleanSpokenCallLine(filterTextForStreamingTts(rawText || text, { stripStageDirections: true })) || text;
    if (!filtered) {
      releaseNext?.();
      onPlayEnd?.(false);
      return { synthPromise: Promise.resolve({ skipped: true }), playPromise: Promise.resolve(), cancel: () => {} };
    }

    const directed = directSpeech(rawText || filtered, { language: nativeVoices?.language || 'zh' });
    const emotion = directed?.emotion || 'neutral';
    const estSec = Math.max(0.8, [...filtered].length / 4.8);
    const bluetoothOnly = config?.audioOutputMode !== 'speaker';

    // Wait ONLY for preceding Web/Cloud tracks so consecutive offline turns enqueue immediately for Lookahead=1!
    if (prevKind === 'web') {
      webBarrier = prevChain.catch(() => {});
    }
    const barrier = webBarrier;

    const safeReleaseNext = prevKind === 'native'
      ? () => { void Promise.resolve(prevChain).catch(() => {}).then(() => releaseNext?.()); }
      : releaseNext;
    let resolvePlay = null;
    const playPromise = new Promise(resolve => { resolvePlay = resolve; });
    const entry = {
      turnId,
      done: false,
      started: false,
      estSec,
      timer: 0,
      onPlayStart,
      onLevel,
      onPlayEnd,
      releaseNext: safeReleaseNext,
      resolvePlay
    };
    activeTurns.set(turnId, entry);
    onSynthStart?.();

    const runFallback = async res => {
      if (entry.done) return res;
      clearTimeout(entry.timer);
      activeTurns.delete(turnId);
      entry.done = true;
      if (typeof fallback === 'function' && isCurrent()) {
        try {
          const fbJob = fallback();
          await fbJob?.playPromise;
        } finally {
          entry.releaseNext?.();
          entry.resolvePlay?.();
        }
        return res;
      }
      entry.onPlayEnd?.(false);
      entry.releaseNext?.();
      entry.resolvePlay?.();
      return res;
    };

    const dispatchTask = enqueueTail.then(async () => {
      await barrier;
      if (entry.done || !isCurrent()) {
        finishTurn(turnId, false);
        return { skipped: true };
      }
      const voices = nativeVoices || getCachedStreamingVoices() || await ensureStreamingNativeVoices(api);
      if (entry.done || !isCurrent()) {
        finishTurn(turnId, false);
        return { skipped: true };
      }
      let speakerId = normalizeOfflineVoiceId(voice?.voiceId || '', voices);
      if (!OFFLINE_ID_RE.test(speakerId)) {
        const localCount = (voices?.voices?.length || 0) + (voices?.fastVoices?.length || 0);
        if (voices && (voices.remoteEnabled === true || localCount === 0)) {
          return runFallback({ ok: false, remoteFallback: true });
        }
        speakerId = resolveChatVoiceForCharacter(character, voices, { speakerIndex, isGroup: true, config })
          || voices?.voices?.[0]?.id || voices?.fastVoices?.[0]?.id || speakerId;
      }
      entry.timer = setTimeout(() => finishTurn(turnId, false), Math.max(1000, safetyTimeoutMs));
      markNativeTurnActive(turnId);
      const res = await api.enqueueSpeakerTurn({
        turnId,
        speakerId,
        text: filtered,
        priority: 'groupTurn',
        language: voices?.language || 'zh',
        speed: config?.speed ?? 1.0,
        emotion,
        actingIntensity: 'delicate',
        bluetoothOnly
      });
      if (!res?.ok) {
        clearNativeTurns(turnId);
        return runFallback(res);
      }
      return res;
    });
    enqueueTail = dispatchTask.catch(() => {});

    return {
      synthPromise: dispatchTask,
      playPromise,
      cancel: () => {
        if (!entry.done) {
          finishTurn(turnId, false);
          if (supportsStreamingTts(api)) void api.streamCancel(turnId, 'cancel_turn');
        }
      }
    };
  }

  function bargeIn(reason = 'user_barge_in') {
    const api = apiProvider();
    const hadWork = activeTurns.size > 0 || hasActiveNativeTurns();
    failAllTurns();
    clearNativeTurns();
    webBarrier = Promise.resolve();
    if (!supportsStreamingTts(api)) {
      enqueueTail = Promise.resolve();
      return Promise.resolve({ ok: false, unsupported: true });
    }
    if (!hadWork && reason !== 'user_barge_in') {
      enqueueTail = Promise.resolve();
      return Promise.resolve({ ok: true, idle: true, cancelMs: 0 });
    }
    const p = api.bargeIn({ reason });
    enqueueTail = p.catch(() => {});
    return p;
  }

  function stopAll() {
    const hadTurns = activeTurns.size > 0;
    failAllTurns();
    webBarrier = Promise.resolve();
    const api = apiProvider();
    if (hadTurns && supportsStreamingTts(api)) {
      clearNativeTurns();
      enqueueTail = api.bargeIn({ reason: 'explicit_stop' }).catch(() => {});
    } else {
      enqueueTail = Promise.resolve();
    }
  }

  function onOutputBlocked() {
    const hadTurns = activeTurns.size > 0;
    failAllTurns();
    const api = apiProvider();
    if (hadTurns && supportsStreamingTts(api)) {
      clearNativeTurns();
      enqueueTail = api.bargeIn({ reason: 'audio_route_blocked' }).catch(() => {});
    }
  }

  function handleSpeechLevel(value) {
    const entry = currentPlayingTurnId ? activeTurns.get(currentPlayingTurnId) : null;
    if (entry && !entry.done) entry.onLevel?.(Number(value) || 0);
  }

  return {
    canHandle,
    enqueueTurn,
    bargeIn,
    stopAll,
    onOutputBlocked,
    handleSpeechLevel,
    getActiveCount: () => activeTurns.size
  };
}

export async function speakGroupAutoMessageOrFallback({
  msg, conv, store, spokenText, fallbackSpeak, storage = globalThis.localStorage,
  api = globalThis.window?.QibanNative
} = {}) {
  if (!supportsStreamingTts(api) || conv?.type !== 'group') {
    return fallbackSpeak?.();
  }
  const character = (store?.characters || []).find(c => c.id === msg?.speakerId)
    || { id: msg?.speakerId || '', name: msg?.speakerName || '' };
  const voices = await ensureStreamingNativeVoices(api);
  const gate = resolveOfflineStreamingVoice({
    character, conversation: conv, automatic: true, nativeVoices: voices, storage, api
  });
  const clean = cleanSpokenCallLine(filterTextForStreamingTts(spokenText || msg?.text || '', { stripStageDirections: true }));
  if (!gate.eligible || !clean) {
    return fallbackSpeak?.();
  }
  const directed = directSpeech(spokenText || clean, { language: gate.language });
  const turnId = `gmsg_${msg?.id || Date.now()}`;
  markNativeTurnActive(turnId);
  const res = await api.enqueueSpeakerTurn({
    turnId,
    speakerId: gate.speakerId,
    text: clean,
    priority: 'groupTurn',
    language: gate.language,
    speed: loadGroupTtsConfig(storage).speed ?? 1.0,
    emotion: directed?.emotion || 'neutral',
    actingIntensity: 'delicate',
    bluetoothOnly: gate.bluetoothOnly
  });
  if (!res?.ok) {
    clearNativeTurns(turnId);
    return fallbackSpeak?.();
  }
  return res;
}
