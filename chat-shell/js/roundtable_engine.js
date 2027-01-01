/* Clean zero-DOM Roundtable wave scheduler: concurrent waves, botChainLimit, preemption lock & Depth 0 call guard. */

import {
  buildGroupChannelPool, extractStreamingJsonText, loadGroupPoolConfig, selectParallelWaveSpeakers
} from '../adapter/roundtable-pool.js';
import { searchUnifiedMemory } from '../adapter/kv-cache.js';
import { buildStructuredPromptBlock } from '../adapter/kb-memory-core.js';
import {
  appendMessage, createId, getConversationMessages, loadAppStore, normalizeGroupSettings, now, saveAppStore, updateMessage
} from './storage.js';
import { consumeProOnce, getAdvancedSettings, getSettings, setProOnceArmed } from './settings.js';
import { resolveReplyLengthConfig } from './composer_guardrails.js';
import { applyCharacterStickerReply } from './sticker_service.js';
import {
  ALL_ID, HANDOFF_INTENT, PLAYER_ID, chooseFollowUpSpeaker, chooseSpeaker, collectBotMentionCandidates,
  collectMentionedParticipants, ensureTargetPrefix, isPassivePlayerText, normalizeBotPayload, parseRoundtableJson
} from './roundtable_parser.js';
import {
  buildGroupMessages, buildGroupSystemPrompt, formatGroupMemoryScope, getGroupPlayerName, requestPooledCompletion
} from './roundtable_context.js';
import { recordDiagEvent } from './diag_logger.js';

export { buildGroupMessages, buildGroupSystemPrompt, formatGroupMemoryScope };

const CALL_WINDOW_MS = 3 * 60 * 1000;
const MAX_QUEUE_SIZE = 24;
const MAX_EVENTS_PER_DRAIN = 12;

const rt = {
  queue: [], processing: false, activeRuns: 0, activeSpeakerId: '', lastSpeakerId: '',
  interBotDebt: 0, playerFloorLock: false, callHistory: [], preemptEpoch: 0,
  activeControllers: new Set()
};

const isInterBot = ev => ['followup', 'mentionFollowUp', 'interBotChain'].includes(ev?.eventType);

export function resetRoundtableState() {
  rt.queue = [];
  rt.processing = false;
  rt.activeRuns = 0;
  rt.activeSpeakerId = '';
  rt.lastSpeakerId = '';
  rt.interBotDebt = 0;
  rt.playerFloorLock = false;
  rt.callHistory = [];
  rt.preemptEpoch++;
  for (const ctrl of rt.activeControllers) { try { ctrl.abort(); } catch {} }
  rt.activeControllers.clear();
}

export function preemptRoundtable(conversationId = '') {
  rt.preemptEpoch++;
  rt.queue = rt.queue.filter(ev => (conversationId && ev.conversationId !== conversationId) || (!isInterBot(ev) && ev.eventType !== 'idle'));
  for (const ctrl of [...rt.activeControllers]) { try { ctrl.abort(); } catch {} }
  rt.activeControllers.clear();
  return rt.preemptEpoch;
}

function getBudgetState(storage = globalThis.localStorage) {
  const cutoff = now() - CALL_WINDOW_MS;
  rt.callHistory = rt.callHistory.filter(x => x.ts >= cutoff);
  const adv = getAdvancedSettings(storage);
  const total = rt.callHistory.length;
  const tokenTotal = rt.callHistory.reduce((sum, x) => sum + (Number(x.tokens) || 0), 0);
  return { total, tokenTotal, hardLimited: total >= adv.roundtableCallLimit || tokenTotal >= adv.roundtableTokenHardLimit };
}

function enqueueEvent(ev) {
  rt.queue.push({ id: createId('rt_ev'), createdAt: now(), priority: 0, ...ev });
  rt.queue.sort((a, b) => (b.priority || 0) - (a.priority || 0) || a.createdAt - b.createdAt);
  if (rt.queue.length > MAX_QUEUE_SIZE) rt.queue.splice(MAX_QUEUE_SIZE);
}

export async function sendGroupPlayerMessage({ store, conversation, text = '', attachments = [], onStore = null, storage = globalThis.localStorage } = {}) {
  preemptRoundtable(conversation.id);
  rt.playerFloorLock = false;
  if (!isPassivePlayerText(text)) rt.interBotDebt = 0;
  const message = {
    id: createId('msg'), role: 'user', speakerId: PLAYER_ID, speakerName: getGroupPlayerName(),
    text, attachments, createdAt: now(), status: 'sent', meta: {}
  };
  const nextStore = saveAppStore(appendMessage(store, conversation.id, message), storage);
  onStore?.(nextStore);
  return { store: nextStore, message };
}

function scheduleFollowUp({ conversation, participants, speaker, groupSettings, event, payload, text, epoch, storage }) {
  if (rt.playerFloorLock || !groupSettings.autoBotChat || participants.length < 2) return;
  if (payload.intent === HANDOFF_INTENT || rt.interBotDebt >= groupSettings.botChainLimit) {
    rt.playerFloorLock = true;
    return;
  }
  let nextSpeaker = null, reason = '';
  const botMentions = collectBotMentionCandidates(text, participants, speaker, groupSettings);
  if (botMentions.length) { nextSpeaker = botMentions[0]; reason = 'mentionFollowUp'; }
  if (!nextSpeaker && payload.suggestedFollowUpTargetId) {
    nextSpeaker = participants.find(p => p.id === payload.suggestedFollowUpTargetId && p.id !== speaker.id) || null;
    if (nextSpeaker) reason = 'followup';
  }
  const liveAiListen = Boolean(event.callContext?.inCall && event.callContext?.aiListenEachOther);
  if (!nextSpeaker && !event.suppressFollowUp && (payload.wantsFollowUp || liveAiListen)) {
    const rate = liveAiListen ? 1 : getAdvancedSettings(storage).roundtableFollowUpRate;
    if (Math.random() <= rate) { nextSpeaker = chooseFollowUpSpeaker(participants, speaker, event, rt.lastSpeakerId); reason = 'followup'; }
  }
  if (!nextSpeaker) return;
  enqueueEvent({
    conversationId: conversation.id, speakerId: nextSpeaker.id, targetId: speaker.id, targetName: speaker.name,
    triggerText: text, sourceText: text, previousSpeakerId: speaker.id, eventType: reason || 'followup',
    callContext: event.callContext || null, epoch, priority: reason === 'mentionFollowUp' ? 90 : 55
  });
}

function enqueueInitialWave({ conversation, participants, cleanText, triggerAttachments, triggerMessageId, callContext, mentioned, history, poolCfg, epoch }) {
  const waveId = createId('wave');
  const baseEv = { conversationId: conversation.id, targetId: PLAYER_ID, targetName: getGroupPlayerName(), triggerText: cleanText, triggerAttachments, triggerMessageId, callContext, epoch };
  if (mentioned.length) {
    mentioned.forEach((sp, i) => enqueueEvent({
      ...baseEv, speakerId: sp.id, eventType: 'mention', waveId: mentioned.length > 1 ? waveId : '',
      waveSpeakers: mentioned.map(s => ({ id: s.id, name: s.name })), waveIndex: i, priority: 120 - i, suppressFollowUp: i < mentioned.length - 1
    }));
    return;
  }
  const primary = chooseSpeaker(participants, cleanText, history, rt.lastSpeakerId);
  const waveCount = cleanText && poolCfg.coordinationMode !== 'serial' && participants.length > 1
    ? (poolCfg.coordinationMode === 'parallel' ? poolCfg.autoParallelCount : Math.min(2, participants.length))
    : 1;
  const wave = waveCount > 1 ? selectParallelWaveSpeakers(participants, primary, waveCount, rt.lastSpeakerId) : [primary];
  wave.forEach((sp, i) => enqueueEvent({
    ...baseEv, speakerId: sp.id, eventType: cleanText ? 'player' : 'idle', waveId: wave.length > 1 ? waveId : '',
    waveSpeakers: wave.map(s => ({ id: s.id, name: s.name })), waveIndex: i, priority: (cleanText ? 85 : 40) - i, suppressFollowUp: i < wave.length - 1
  }));
}

export async function runRoundtableTurn({
  store, conversation, characters = null, triggerText = '', triggerAttachments = [], triggerMessageId = '',
  chatSettings = null, reasoningEffort = '', depth0Config = null, callContext = null,
  proOnce = null, proConfig = null, signal = null, onStore = null, onDelta = null,
  searchMemory = searchUnifiedMemory, kbBuilder = buildStructuredPromptBlock,
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  if (!conversation || conversation.type !== 'group') return store;
  const { settings, provider, proApplied } = consumeProOnce(chatSettings || getSettings(storage), { proOnce, proConfig, storage });
  const adv = getAdvancedSettings(storage), gs = normalizeGroupSettings(conversation.groupSettings);
  const maxP = Math.max(2, Math.min(gs.maxParticipants || adv.roundtableMaxParticipants, 20));
  const charList = characters || store?.characters || [];
  const participants = (conversation.memberIds || []).map(id => charList.find(c => c.id === id)).filter(Boolean).slice(0, maxP);
  const cleanText = String(triggerText || '').trim();
  if (!participants.length || (!cleanText && !triggerAttachments.length && !gs.idleTalk)) { setProOnceArmed(false); return store; }

  const mentioned = collectMentionedParticipants(cleanText, participants, { includeNameKeywords: true });
  if (!gs.autoBotChat && !mentioned.length) { setProOnceArmed(false); return store; }

  const epoch = cleanText ? preemptRoundtable(conversation.id) : rt.preemptEpoch;
  if (cleanText) { rt.playerFloorLock = false; if (!isPassivePlayerText(cleanText)) rt.interBotDebt = 0; }
  const poolCfg = loadGroupPoolConfig(storage);
  enqueueInitialWave({ conversation, participants, cleanText, triggerAttachments, triggerMessageId, callContext, mentioned, history: getConversationMessages(store, conversation.id), poolCfg, epoch });

  const upsertMessage = (base, msg) =>
    (getConversationMessages(base, conversation.id).some(m => m.id === msg.id)
      ? updateMessage(base, conversation.id, msg.id, msg)
      : appendMessage(base, conversation.id, msg));
  let persistedStore = store, nextStore = store, processed = 0;
  const activeTyping = new Map();
  const withTyping = base => {
    let view = base;
    for (const tm of activeTyping.values()) {
      if (!getConversationMessages(view, conversation.id).some(m => m.id === tm.id)) view = appendMessage(view, conversation.id, tm);
    }
    return view;
  };
  const commitPersisted = msg => {
    activeTyping.delete(msg.id);
    const cur = loadAppStore(storage);
    if (cur.conversations.length > 0 && !cur.conversations.some(c => c.id === conversation.id)) return persistedStore;
    const base = cur.conversations.some(c => c.id === conversation.id) ? cur : persistedStore;
    persistedStore = saveAppStore(upsertMessage(base, msg), storage);
    nextStore = withTyping(persistedStore);
    onStore?.(nextStore, { phase: 'turn' });
    return persistedStore;
  };
  rt.activeRuns++;
  rt.processing = true;
  try {
    while (processed < MAX_EVENTS_PER_DRAIN && !signal?.aborted) {
      const idx = rt.queue.findIndex(e => e.conversationId === conversation.id);
      if (idx < 0) break;
      const first = rt.queue.splice(idx, 1)[0];
      if (first.epoch !== undefined && first.epoch < rt.preemptEpoch && isInterBot(first)) continue;
      const pool = proApplied ? [] : buildGroupChannelPool(settings, poolCfg);
      const maxConc = poolCfg.coordinationMode === 'serial' ? 1 : Math.max(1, Math.min(poolCfg.maxConcurrency, pool.length > 1 ? pool.length : 2));
      const batch = [first];
      while (batch.length < maxConc && first.waveId) {
        const bi = rt.queue.findIndex(e => e.conversationId === conversation.id && e.waveId === first.waveId);
        if (bi < 0) break;
        batch.push(rt.queue.splice(bi, 1)[0]);
      }
      const runnable = [];
      for (const ev of batch) {
        if (isInterBot(ev) && rt.interBotDebt >= gs.botChainLimit) { rt.playerFloorLock = true; continue; }
        if (getBudgetState(storage).hardLimited) break;
        const speaker = participants.find(p => p.id === ev.speakerId);
        if (!speaker) continue;
        const typingId = createId('msg');
        const typingMsg = { id: typingId, role: 'assistant', speakerId: speaker.id, speakerName: speaker.name, text: '', attachments: [], createdAt: now(), status: 'typing', meta: {} };
        activeTyping.set(typingId, typingMsg);
        runnable.push({ ev, speaker, speakerIndex: participants.findIndex(p => p.id === speaker.id), typingId, typingMsg });
      }
      if (!runnable.length) continue;
      nextStore = withTyping(persistedStore);
      onStore?.(nextStore, { phase: 'typing' });
      const waveCompleted = [];
      const results = await Promise.all(runnable.map(async task => {
        const ctrl = new AbortController(), turnStart = Date.now();
        rt.activeControllers.add(ctrl);
        const onOuterAbort = () => ctrl.abort();
        signal?.addEventListener?.('abort', onOuterAbort, { once: true });
        try {
          const evObj = { ...task.ev, type: isInterBot(task.ev) ? 'followup' : (task.ev.eventType === 'idle' ? 'idle' : 'player'), forceHandoff: isInterBot(task.ev) && rt.interBotDebt >= gs.botChainLimit - 1 };
          const msgs = await buildGroupMessages({ conversation, speaker: task.speaker, participants, history: getConversationMessages(persistedStore, conversation.id), event: evObj, waveCompleted, callContext: task.ev.callContext, historyLimit: adv.historyLimit, searchMemory, kbBuilder, storage });
          // Depth 0 strong isolation: strictly skipped during group voice/video calls!
          const allowDepth0 = !task.ev.callContext?.inCall && conversation.mode !== 'assistant';
          const effEffort = reasoningEffort || settings.reasoningEffort || 'disabled';
          const lengthCfg = resolveReplyLengthConfig(conversation, { reasoningEffort: effEffort, storage });
          let lastEmit = 0;
          const res = await requestPooledCompletion({
            settings, provider, proApplied, messages: msgs, reasoningEffort: effEffort,
            depth0Config, speakerId: task.speaker.id, speakerIndex: task.speakerIndex, signal: ctrl.signal, fetchImpl, storage,
            body: { temperature: settings.temperature, frequency_penalty: settings.frequencyPenalty, presence_penalty: settings.presencePenalty, stream: settings.stream !== false, ...(lengthCfg.maxTokens > 0 ? { max_tokens: lengthCfg.maxTokens } : {}), __qibanDepth0: allowDepth0, __qibanProOverride: proApplied, __qibanDiagKind: 'roundtable' },
            onDelta: delta => {
              const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
              if (t - lastEmit < 50) return;
              lastEmit = t;
              const partial = extractStreamingJsonText(delta.text || ''), raw = String(delta.text || '');
              if (partial || !raw.trimStart().startsWith('{')) {
                onDelta?.(task.typingId, { ...delta, text: partial || raw });
              }
            }
          });
          rt.callHistory.push({ ts: now(), tokens: Math.ceil((res.text || '').length * 1.5) });
          const payload = normalizeBotPayload(parseRoundtableJson(res.text), task.speaker, evObj, participants);
          const target = participants.find(p => p.id === task.ev.targetId) || { id: task.ev.targetId || ALL_ID, name: task.ev.targetName || '' };
          let finalText = ensureTargetPrefix(payload.text, target, { inCall: Boolean(task.ev.callContext?.inCall) });
          if (!task.ev.callContext?.inCall) finalText = applyCharacterStickerReply(finalText, task.speaker, { isAssistant: false, storage }).text || finalText;
          waveCompleted.push({ speakerName: task.speaker.name, text: finalText });
          commitPersisted({
            ...task.typingMsg, text: finalText, status: 'sent', createdAt: now(),
            meta: { modelReplySucceeded: true, intent: payload.intent, emotion: payload.emotion, targetId: payload.targetId, ...(res.model ? { model: res.model } : {}), ...(proApplied ? { proOverride: true } : {}), ...(res.reasoning ? { reasoning: res.reasoning } : {}) }
          });
          recordDiagEvent({ kind: 'roundtable', ok: true, model: res.model || '', totalMs: Date.now() - turnStart, detail: `${task.speaker.name} (${payload.intent}) · ${finalText.length}字` });
          return { task, ok: true, payload, text: finalText };
        } catch (err) {
          const aborted = err?.name === 'AbortError';
          recordDiagEvent({ kind: 'roundtable', ok: false, totalMs: Date.now() - turnStart, detail: task.speaker.name, error: aborted ? 'aborted' : String(err?.message || err) });
          commitPersisted({
            ...task.typingMsg, text: aborted ? '已停止生成。' : `发言失败：${err?.message || '未知错误'}`, status: 'error', meta: { error: String(err?.message || err) }
          });
          return { task, ok: false, payload: null, text: '' };
        } finally {
          rt.activeControllers.delete(ctrl);
          signal?.removeEventListener?.('abort', onOuterAbort);
        }
      }));
      for (const r of results) {
        processed++;
        if (!r.ok || signal?.aborted) continue;
        rt.lastSpeakerId = r.task.speaker.id;
        rt.interBotDebt = isInterBot(r.task.ev) ? Math.min(gs.botChainLimit, rt.interBotDebt + 1) : 0;
        scheduleFollowUp({ conversation, participants, speaker: r.task.speaker, groupSettings: gs, event: r.task.ev, payload: r.payload, text: r.text, epoch, storage });
      }
    }
    return persistedStore;
  } finally {
    rt.activeRuns = Math.max(0, rt.activeRuns - 1);
    rt.processing = rt.activeRuns > 0;
    if (!rt.processing) rt.activeSpeakerId = '';
    setProOnceArmed(false);
  }
}
