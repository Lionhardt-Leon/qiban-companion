/* Zero-DOM Group Chat & Group Voice Call streaming TTS arbiter coordinator (qiban-stream-tts/1). */

import { cleanSpokenCallLine, loadGroupTtsConfig } from '../adapter/group-tts.js';
import { directSpeech } from '../adapter/tts-director.js';
import { filterTextForStreamingTts } from './tts_stream_filter.js';
import {
  attachStreamingTtsHooks, ensureStreamingNativeVoices, isOfflineNativeVoiceDescriptor,
  onInternalStreamingTtsEvent, resolveOfflineStreamingVoice, supportsStreamingTts
} from './tts_stream_voice.js';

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
      if (tid && activeTurns.has(tid)) finishTurn(tid, false);
      else failAllTurns();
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

  function canHandle({ voice, nativeVoices, config } = {}) {
    const api = apiProvider();
    if (!supportsStreamingTts(api)) return false;
    if (config?.playbackMode === 'simultaneous') return false;
    return isOfflineNativeVoiceDescriptor(voice, nativeVoices);
  }

  function enqueueTurn({
    id, text = '', rawText = '', voice, config = loadGroupTtsConfig(), nativeVoices = null,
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

    const dispatchTask = enqueueTail.then(async () => {
      await barrier;
      if (entry.done || !isCurrent()) {
        finishTurn(turnId, false);
        return { skipped: true };
      }
      entry.timer = setTimeout(() => finishTurn(turnId, false), Math.max(1000, safetyTimeoutMs));
      const res = await api.enqueueSpeakerTurn({
        turnId,
        speakerId: voice?.voiceId || '',
        text: filtered,
        priority: 'groupTurn',
        language: nativeVoices?.language || 'zh',
        speed: config?.speed ?? 1.0,
        emotion,
        actingIntensity: 'delicate',
        bluetoothOnly
      });
      if (!res?.ok) {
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
    failAllTurns();
    webBarrier = Promise.resolve();
    enqueueTail = Promise.resolve();
    if (!supportsStreamingTts(api)) return Promise.resolve({ ok: false, unsupported: true });
    return api.bargeIn({ reason });
  }

  function stopAll() {
    const hadTurns = activeTurns.size > 0;
    failAllTurns();
    webBarrier = Promise.resolve();
    enqueueTail = Promise.resolve();
    const api = apiProvider();
    if (hadTurns && supportsStreamingTts(api)) {
      void api.bargeIn({ reason: 'explicit_stop' });
    }
  }

  function onOutputBlocked() {
    failAllTurns();
    const api = apiProvider();
    if (supportsStreamingTts(api)) {
      void api.bargeIn({ reason: 'audio_route_blocked' });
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
  const res = await api.enqueueSpeakerTurn({
    turnId: `gmsg_${msg?.id || Date.now()}`,
    speakerId: gate.speakerId,
    text: clean,
    priority: 'groupTurn',
    language: gate.language,
    speed: loadGroupTtsConfig(storage).speed ?? 1.0,
    emotion: directed?.emotion || 'neutral',
    actingIntensity: 'delicate',
    bluetoothOnly: gate.bluetoothOnly
  });
  if (!res?.ok) return fallbackSpeak?.();
  return res;
}
