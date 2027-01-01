/* Zero-DOM single-chat streaming TTS & synchronous barge-in coordinator (qiban-stream-tts/1). */

import { buildSpeakPayload } from '../adapter/tts-director.js';
import { createTtsStreamFilter, filterTextForStreamingTts } from './tts_stream_filter.js';
import {
  attachStreamingTtsHooks, clearNativeTurns, ensureStreamingNativeVoices, getCachedStreamingVoices,
  hasActiveNativeTurns, markNativeTurnActive, onInternalStreamingTtsEvent, refreshStreamingNativeVoices,
  resetStreamingVoiceState, resolveOfflineStreamingVoice, supportsStreamingTts
} from './tts_stream_voice.js';

export { attachStreamingTtsHooks, refreshStreamingNativeVoices, resolveOfflineStreamingVoice, supportsStreamingTts };

const HANDLED_TTL_MS = 60_000;
let activeTurn = null;
const handledMsgIds = new Map();

onInternalStreamingTtsEvent(ev => {
  const kind = String(ev?.event || '');
  if (kind === 'interrupted' && activeTurn && (!ev.turnId || activeTurn.turnId === ev.turnId)) {
    activeTurn.cancelled = true;
    activeTurn = null;
  } else if (kind === 'error' && activeTurn && activeTurn.turnId === ev.turnId) {
    activeTurn.failed = true;
    activeTurn = null;
  }
});

function markHandledMessage(msgId) {
  if (!msgId) return;
  const nowMs = Date.now();
  handledMsgIds.set(String(msgId), nowMs);
  if (handledMsgIds.size > 80) {
    for (const [k, ts] of handledMsgIds) {
      if (nowMs - ts > HANDLED_TTL_MS) handledMsgIds.delete(k);
    }
  }
}

export function isHandledByStreamingTts(msgId) {
  if (!msgId) return false;
  const ts = handledMsgIds.get(String(msgId));
  if (!ts) return false;
  if (Date.now() - ts > HANDLED_TTL_MS) {
    handledMsgIds.delete(String(msgId));
    return false;
  }
  return true;
}

function enqueueSessionOp(session, fn) {
  session.chain = session.chain.then(fn).catch(() => {});
  return session.chain;
}

function dispatchFilteredChunk(session, chunk) {
  if (!chunk || session.cancelled || session.failed || activeTurn !== session) return;
  if (!session.hasSpokenText && !chunk.trim()) return;
  session.hasSpokenText = true;
  if (!session.started) {
    session.started = true;
    enqueueSessionOp(session, async () => {
      if (session.cancelled || activeTurn !== session) return;
      const voices = await ensureStreamingNativeVoices(session.api);
      if (session.cancelled || activeTurn !== session) return;
      const gate = resolveOfflineStreamingVoice({
        character: session.character,
        conversation: session.conversation,
        automatic: true,
        nativeVoices: voices,
        storage: session.storage,
        api: session.api
      });
      if (!gate.eligible) {
        session.eligible = false;
        return;
      }
      session.eligible = true;
      session.speakerId = gate.speakerId;
      const res = await session.api.streamStart({
        turnId: session.turnId,
        speakerId: gate.speakerId,
        priority: 'userReply',
        language: gate.language,
        bluetoothOnly: gate.bluetoothOnly,
        interruptExisting: true
      });
      if (!res?.ok) {
        session.failed = true;
        return;
      }
      session.streamStartedOk = true;
      markNativeTurnActive(session.turnId);
      if (session.cancelled || activeTurn !== session) {
        void session.api.streamCancel(session.turnId, 'cancelled_after_start').catch?.(() => {});
        clearNativeTurns(session.turnId);
        return;
      }
      await session.api.streamAppend(session.turnId, chunk);
      session.appendedCount++;
    });
    return;
  }
  enqueueSessionOp(session, async () => {
    if (session.cancelled || session.failed || !session.streamStartedOk || activeTurn !== session) return;
    await session.api.streamAppend(session.turnId, chunk);
    session.appendedCount++;
  });
}

export function beginReplyStreamingTts({
  turnId, conversation = null, character = null, storage = globalThis.localStorage,
  api = globalThis.window?.QibanNative
} = {}) {
  if (!turnId || !supportsStreamingTts(api) || conversation?.type === 'group') return '';
  const quick = resolveOfflineStreamingVoice({
    character, conversation, automatic: true, nativeVoices: getCachedStreamingVoices(), storage, api
  });
  if (!quick.eligible) return '';
  attachStreamingTtsHooks(api, storage);
  if (activeTurn) {
    const prev = activeTurn;
    prev.cancelled = true;
    activeTurn = null;
    if (prev.started && supportsStreamingTts(prev.api)) void prev.api.streamCancel(prev.turnId, 'replaced').catch?.(() => {});
    clearNativeTurns(prev.turnId);
  }
  const session = {
    turnId: String(turnId),
    conversation,
    character,
    storage,
    api,
    filter: createTtsStreamFilter({
      stripStageDirections: conversation?.mode !== 'assistant',
      isAssistant: conversation?.mode === 'assistant',
      storage
    }),
    prevRaw: '',
    started: false,
    eligible: true,
    streamStartedOk: false,
    failed: false,
    cancelled: false,
    hasSpokenText: false,
    appendedCount: 0,
    speakerId: quick.speakerId || '',
    chain: Promise.resolve()
  };
  activeTurn = session;
  void ensureStreamingNativeVoices(api);
  return session.turnId;
}

export function feedStreamingTtsDelta(turnId, rawDelta = '') {
  if (!turnId || !rawDelta || !activeTurn || activeTurn.turnId !== turnId || activeTurn.cancelled || activeTurn.failed) {
    return;
  }
  const clean = activeTurn.filter.push(String(rawDelta));
  if (clean) dispatchFilteredChunk(activeTurn, clean);
}

export function feedStreamingTtsAccumulated(turnId, accumulatedText = '') {
  if (!turnId || !activeTurn || activeTurn.turnId !== turnId || activeTurn.cancelled || activeTurn.failed) return;
  const full = String(accumulatedText || '');
  if (!full) return;
  let delta = '';
  if (full.startsWith(activeTurn.prevRaw)) {
    delta = full.slice(activeTurn.prevRaw.length);
  } else {
    activeTurn.filter.reset();
    delta = `\n${full}`;
  }
  activeTurn.prevRaw = full;
  if (delta) feedStreamingTtsDelta(turnId, delta);
}

export async function finishStreamingTts(turnId, {
  rawReply = '', finalText = '', message = null, conversation = null, character = null,
  storage = globalThis.localStorage
} = {}) {
  const session = activeTurn && activeTurn.turnId === turnId ? activeTurn : null;
  if (!session || session.cancelled) return { ok: false, skipped: true };
  if (rawReply && String(rawReply).length > session.prevRaw.length) {
    feedStreamingTtsAccumulated(turnId, rawReply);
  }
  const tail = session.filter.flush();
  if (tail) dispatchFilteredChunk(session, tail);

  await session.chain;
  if (activeTurn === session) activeTurn = null;
  if (session.cancelled) return { ok: false, cancelled: true };

  const msgId = message?.id || turnId;
  if (session.streamStartedOk && session.appendedCount > 0) {
    markHandledMessage(msgId);
    await session.api.streamFinish(session.turnId);
    return { ok: true, streaming: true, turnId: session.turnId };
  }
  if (session.failed) {
    const fallbackSrc = finalText || filterTextForStreamingTts(rawReply, { isAssistant: conversation?.mode === 'assistant', storage });
    const payload = buildSpeakPayload(message || { id: msgId, text: fallbackSrc }, {
      cleanedText: fallbackSrc, automatic: true, voiceID: session.speakerId,
      speakerId: character?.id || '', speakerName: character?.name || ''
    });
    if (payload && typeof session.api?.speak === 'function') {
      markHandledMessage(msgId);
      await session.api.speak(payload);
      return { ok: true, fallback: true };
    }
  }
  return { ok: false, skipped: true };
}

export function cancelStreamingTts(turnId, reason = 'cancel_turn', api = globalThis.window?.QibanNative) {
  const session = activeTurn && (!turnId || activeTurn.turnId === turnId) ? activeTurn : null;
  if (session) {
    session.cancelled = true;
    markHandledMessage(session.turnId);
    clearNativeTurns(session.turnId);
    activeTurn = null;
    if (session.started && supportsStreamingTts(session.api)) {
      return session.api.streamCancel(session.turnId, reason);
    }
  } else if (turnId && supportsStreamingTts(api)) {
    clearNativeTurns(turnId);
    return api.streamCancel(turnId, reason);
  }
  return Promise.resolve({ ok: true, skipped: true });
}

export function interruptStreamingTts(reason = 'user_barge_in', api = globalThis.window?.QibanNative) {
  const targetApi = activeTurn?.api || api;
  const hadActive = Boolean(activeTurn) || hasActiveNativeTurns();
  if (activeTurn) {
    activeTurn.cancelled = true;
    markHandledMessage(activeTurn.turnId);
    activeTurn = null;
  }
  clearNativeTurns();
  if (!supportsStreamingTts(targetApi)) return Promise.resolve({ ok: false, unsupported: true });
  if (!hadActive) return Promise.resolve({ ok: true, idle: true, cancelMs: 0 });
  return targetApi.bargeIn({ reason });
}

export async function speakMessageStreamingOrFallback({
  msg, conv = null, character = null, cleanedText = '', emotionOverride = '', voiceID = '',
  storage = globalThis.localStorage, api = globalThis.window?.QibanNative
} = {}) {
  const speakerId = msg?.speakerId || character?.id || '';
  const speakerName = msg?.speakerName || character?.name || '';
  const resolvedVoice = voiceID || api?.resolveVoiceForMessage?.({ id: msg?.id, speakerId, speakerName }, conv) || '';
  const payload = buildSpeakPayload(msg, {
    cleanedText, emotionOverride, voiceID: resolvedVoice, speakerId, speakerName, automatic: false
  });
  if (!payload) return { empty: true };
  if (!api || typeof api.speak !== 'function') return { unavailable: true };
  if (api.ttsEnabled?.() === false) return { skipped: true };

  attachStreamingTtsHooks(api, storage);
  const voices = await ensureStreamingNativeVoices(api);
  const gate = resolveOfflineStreamingVoice({
    character: character || { id: speakerId, name: speakerName },
    conversation: conv,
    voiceID: resolvedVoice,
    automatic: false,
    nativeVoices: voices,
    storage,
    api
  });
  const spokenText = (payload.segments || []).map(s => s.text).join(' ').trim();
  if (gate.eligible && spokenText) {
    if (activeTurn) {
      activeTurn.cancelled = true;
      activeTurn = null;
    }
    const turnId = `manual_${msg?.id || Date.now()}`;
    const startRes = await api.streamStart({
      turnId,
      speakerId: gate.speakerId,
      priority: 'userReply',
      language: gate.language,
      emotion: payload.emotion || 'neutral',
      bluetoothOnly: gate.bluetoothOnly,
      interruptExisting: true
    });
    if (startRes?.ok) {
      markNativeTurnActive(turnId);
      await api.streamAppend(turnId, spokenText);
      await api.streamFinish(turnId);
      return { ok: true, streaming: true, turnId };
    }
  }
  return api.speak(payload);
}

export function clearStreamingTtsState() {
  activeTurn = null;
  handledMsgIds.clear();
  resetStreamingVoiceState();
}
