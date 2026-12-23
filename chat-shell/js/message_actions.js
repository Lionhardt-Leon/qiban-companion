/* Pure message & thread actions: Swipe multi-version, Fork branch, Delete thread, Continue helpers. */

import { clearRecallCooldown, rollbackRecallCooldown } from '../adapter/kv-cache.js';
import { applyRegenerated, clearSpeech, deleteMessage as deleteMessageOp, editMessage, regenerationPlan } from '../adapter/message-ops.js';
import { createThread as createThreadOp, listThreads, renameThread, threadTitle } from '../adapter/session-ops.js';
import { createId, getConversationMessages, now, updateMessage } from './storage.js';

export { listThreads, renameThread, threadTitle };

export function deleteMessage(store, conversationID, messageID) {
  const next = deleteMessageOp(store, conversationID, messageID);
  rollbackRecallCooldown(conversationID, getConversationMessages(next, conversationID));
  return next;
}

export function createThread(store, conversation, opts) {
  const next = createThreadOp(store, conversation, opts);
  clearRecallCooldown(next.activeConversationId);
  return next;
}

export const CONTINUE_INSTRUCTION = '请紧接你上一条回复的末尾自然续写，不要重复已经说过的内容，保持原有的语气、人称与上下文连贯。';

const stripStaleSpeech = (meta = {}) => {
  const next = { ...meta };
  for (const k of ['qibanSpokenChinese', 'qibanSpokenJapanese', 'voiceReply', 'ttsText', 'voiceReplyFailed', 'ttsError']) delete next[k];
  return next;
};

function normalizeSwipeEntry(entry = {}, fallbackTs = now()) {
  if (!entry || typeof entry !== 'object') return null;
  const out = {
    text: String(entry.text ?? ''),
    reasoning: String(entry.reasoning ?? ''),
    model: String(entry.model ?? ''),
    createdAt: Number(entry.createdAt) || fallbackTs
  };
  if (entry.proOverride === true) out.proOverride = true;
  if (Object.prototype.hasOwnProperty.call(entry, 'statePatch')) out.statePatch = entry.statePatch;
  if (Object.prototype.hasOwnProperty.call(entry, 'rpgPatch')) out.rpgPatch = entry.rpgPatch;
  if (Object.prototype.hasOwnProperty.call(entry, 'rpgChoices')) out.rpgChoices = Array.isArray(entry.rpgChoices) ? entry.rpgChoices : [];
  return out;
}

export function getMessageSwipes(message) {
  if (!message || message.role !== 'assistant') return { swipes: [], swipeIndex: 0 };
  const rawList = Array.isArray(message.meta?.swipes) ? message.meta.swipes.map(s => normalizeSwipeEntry(s, message.createdAt)).filter(Boolean) : [];
  if (rawList.length) {
    const idx = Math.max(0, Math.min(rawList.length - 1, Math.floor(Number(message.meta?.swipeIndex) || 0)));
    return { swipes: rawList, swipeIndex: idx };
  }
  if (message.status === 'typing' || message.status === 'error') return { swipes: [], swipeIndex: 0 };
  if (!String(message.text || '').trim() && !message.meta?.reasoning) return { swipes: [], swipeIndex: 0 };
  return {
    swipes: [{
      text: String(message.text || ''),
      reasoning: String(message.meta?.reasoning || ''),
      model: String(message.meta?.model || message.meta?.reasoningProvider || ''),
      createdAt: Number(message.createdAt) || now()
    }],
    swipeIndex: 0
  };
}

export function appendSwipeVersion(message, { text = '', reasoning = '', model = '', proOverride = false, createdAt = now(), statePatch, rpgPatch, rpgChoices } = {}) {
  const { swipes } = getMessageSwipes(message);
  const hasPatch = Boolean(statePatch && typeof statePatch === 'object' && Object.keys(statePatch).length);
  const hasRpgPatch = Boolean(rpgPatch && typeof rpgPatch === 'object' && Object.keys(rpgPatch).length);
  const hasRpgChoices = Array.isArray(rpgChoices) && rpgChoices.length > 0;
  const entry = {
    text: String(text || ''), reasoning: String(reasoning || ''), model: String(model || ''), createdAt: Number(createdAt) || now(),
    ...(proOverride ? { proOverride: true } : {}),
    ...(statePatch !== undefined ? { statePatch: hasPatch ? statePatch : null } : {}),
    ...(rpgPatch !== undefined ? { rpgPatch: hasRpgPatch ? rpgPatch : null } : {}),
    ...(rpgChoices !== undefined ? { rpgChoices: hasRpgChoices ? rpgChoices : [] } : {})
  };
  const nextSwipes = [...swipes, entry];
  const nextIndex = nextSwipes.length - 1;
  const meta = {
    ...stripStaleSpeech(message?.meta || {}),
    swipes: nextSwipes,
    swipeIndex: nextIndex,
    reasoning: entry.reasoning,
    ...(entry.model ? { model: entry.model } : {}),
    modelReplySucceeded: true,
    qibanRegenerating: false
  };
  if (entry.proOverride) meta.proOverride = true; else delete meta.proOverride;
  if (hasPatch) meta.qibanStatePatch = statePatch;
  else if (statePatch !== undefined) delete meta.qibanStatePatch;
  if (hasRpgPatch) meta.qibanRpgPatch = rpgPatch;
  else if (rpgPatch !== undefined) delete meta.qibanRpgPatch;
  if (hasRpgChoices) meta.qibanRpgChoices = rpgChoices;
  else if (rpgChoices !== undefined) delete meta.qibanRpgChoices;
  return { ...message, text: entry.text, status: 'sent', meta };
}

export function switchMessageSwipe(store, conversationID, messageID, indexOrDelta, { relative = false } = {}) {
  const msg = getConversationMessages(store, conversationID).find(m => m.id === messageID);
  if (!msg || msg.role !== 'assistant') return store;
  const { swipes, swipeIndex } = getMessageSwipes(msg);
  if (swipes.length <= 1) return store;
  const targetIdx = Math.max(0, Math.min(swipes.length - 1, relative ? swipeIndex + Number(indexOrDelta || 0) : Number(indexOrDelta || 0)));
  if (targetIdx === swipeIndex && msg.text === swipes[targetIdx].text) return store;
  const chosen = swipes[targetIdx];
  return updateMessage(store, conversationID, messageID, m => {
    const meta = { ...stripStaleSpeech(m.meta), swipes, swipeIndex: targetIdx, reasoning: chosen.reasoning || '' };
    if (chosen.model) meta.model = chosen.model; else delete meta.model;
    if (chosen.proOverride) meta.proOverride = true; else delete meta.proOverride;
    if (chosen.statePatch && typeof chosen.statePatch === 'object' && Object.keys(chosen.statePatch).length) meta.qibanStatePatch = chosen.statePatch;
    else if (swipes.some(s => Object.prototype.hasOwnProperty.call(s, 'statePatch'))) delete meta.qibanStatePatch;
    if (chosen.rpgPatch && typeof chosen.rpgPatch === 'object' && Object.keys(chosen.rpgPatch).length) meta.qibanRpgPatch = chosen.rpgPatch;
    else if (swipes.some(s => Object.prototype.hasOwnProperty.call(s, 'rpgPatch'))) delete meta.qibanRpgPatch;
    if (Array.isArray(chosen.rpgChoices) && chosen.rpgChoices.length) meta.qibanRpgChoices = chosen.rpgChoices;
    else if (swipes.some(s => Object.prototype.hasOwnProperty.call(s, 'rpgChoices'))) delete meta.qibanRpgChoices;
    return { ...clearSpeech(m), text: chosen.text, status: 'sent', meta };
  });
}

export function editMessageWithSwipe(store, conversationID, messageID, text) {
  const edited = editMessage(store, conversationID, messageID, text);
  const msg = getConversationMessages(edited, conversationID).find(m => m.id === messageID);
  if (!msg || msg.role !== 'assistant' || !Array.isArray(msg.meta?.swipes) || !msg.meta.swipes.length) return edited;
  const idx = Math.max(0, Math.min(msg.meta.swipes.length - 1, Math.floor(Number(msg.meta.swipeIndex) || 0)));
  const swipes = msg.meta.swipes.map((s, i) => (i === idx ? { ...s, text: msg.text } : s));
  return updateMessage(edited, conversationID, messageID, { meta: { swipes, swipeIndex: idx } });
}

export function prepareRegenerateSwipe(store, conversationID, messageID, character = null) {
  const plan = regenerationPlan(store, conversationID, messageID);
  const { swipes: backupSwipes, swipeIndex: backupIndex } = getMessageSwipes(plan.target);
  const typingId = plan.target?.id || createId('msg');
  const placeholder = {
    ...(plan.target || {}),
    id: typingId,
    role: 'assistant',
    speakerId: plan.target?.speakerId || character?.id || 'assistant',
    speakerName: plan.target?.speakerName || character?.name || '助手',
    text: '',
    attachments: plan.target?.attachments || [],
    createdAt: plan.target?.createdAt || now(),
    status: 'typing',
    meta: {
      ...(plan.target?.meta || {}),
      swipes: backupSwipes,
      swipeIndex: backupIndex,
      qibanRegenerating: true
    }
  };
  const nextStore = applyRegenerated(store, conversationID, plan, placeholder);
  return { plan, typingId, backupSwipes, backupIndex, nextStore };
}

export function commitRegenerateSwipe(store, conversationID, typingId, { text = '', reasoning = '', model = '', proOverride = false, statePatch, rpgPatch, rpgChoices, memEpoch } = {}) {
  const next = updateMessage(store, conversationID, typingId, m => appendSwipeVersion(m, { text: text || '（空回复）', reasoning, model, proOverride, createdAt: now(), statePatch, rpgPatch, rpgChoices }));
  if (!memEpoch || typeof memEpoch !== 'object') return next;
  return {
    ...next,
    conversations: (next.conversations || []).map(c => (c.id === conversationID ? { ...c, qibanMemEpoch: memEpoch } : c))
  };
}

export function rollbackRegenerateSwipe(store, conversationID, typingId, backupSwipes = [], backupIndex = 0, errorText = '') {
  if (Array.isArray(backupSwipes) && backupSwipes.length) {
    const idx = Math.max(0, Math.min(backupSwipes.length - 1, backupIndex));
    const chosen = backupSwipes[idx];
    return updateMessage(store, conversationID, typingId, m => ({
      ...m,
      text: chosen.text,
      status: 'sent',
      meta: { ...m.meta, swipes: backupSwipes, swipeIndex: idx, reasoning: chosen.reasoning || '', qibanRegenerating: false }
    }));
  }
  return updateMessage(store, conversationID, typingId, {
    text: errorText || '重生成失败',
    status: 'error',
    meta: { qibanRegenerating: false, error: errorText }
  });
}

export function forkConversationAt(store, conversationID, messageID, opts = {}) {
  const conv = (store.conversations || []).find(c => c.id === conversationID);
  const list = getConversationMessages(store, conversationID);
  const idx = list.findIndex(m => m.id === messageID);
  if (!conv || idx < 0) throw new Error('找不到要开分支的消息。');
  const ts = opts.now || now();
  const branched = createThread(store, conv, { id: opts.id, now: ts });
  const newId = branched.activeConversationId;
  const baseTitle = threadTitle(store, conv).replace(/\s*·\s*分支$/, '').slice(0, 26);
  const branchTitle = String(opts.title || `${baseTitle} · 分支`).trim().slice(0, 120);
  const sliced = list.slice(0, idx + 1).map(m => {
    const cloned = structuredClone(m);
    cloned.id = createId('msg');
    if (cloned.meta) {
      delete cloned.meta.qibanNativeId;
      delete cloned.meta.qibanRegenerating;
    }
    return cloned;
  });
  clearRecallCooldown(newId);
  return {
    ...branched,
    conversations: branched.conversations.map(c => {
      if (c.id !== newId) return c;
      const copy = { ...c, qibanThreadTitle: branchTitle, updatedAt: ts };
      delete copy.qibanMemEpoch; delete copy.qibanRolloutUpToId;
      return copy;
    }),
    messages: { ...branched.messages, [newId]: sliced },
    activeConversationId: newId
  };
}

export function deleteThread(store, conversationID) {
  const conv = (store.conversations || []).find(c => c.id === conversationID);
  if (!conv) throw new Error('这段对话已不存在。');
  const siblings = listThreads(store, conv);
  if (siblings.length <= 1) throw new Error('当前角色至少需要保留 1 个对话线程。');
  const nextConvs = store.conversations.filter(c => c.id !== conversationID);
  const nextMessages = { ...(store.messages || {}) };
  delete nextMessages[conversationID];
  const fallback = siblings.find(t => t.id !== conversationID)?.id || nextConvs[0]?.id || '';
  clearRecallCooldown(conversationID);
  return {
    ...store,
    conversations: nextConvs,
    messages: nextMessages,
    activeConversationId: store.activeConversationId === conversationID ? fallback : store.activeConversationId
  };
}

export function buildContinueMessages(messages = [], instruction = CONTINUE_INSTRUCTION) {
  const copy = (Array.isArray(messages) ? messages : []).map(m => (m && typeof m === 'object' ? { ...m } : m));
  copy.push({ role: 'user', content: String(instruction || CONTINUE_INSTRUCTION) });
  return copy;
}

export function mergeContinuedReply(message, extraText = '', extraReasoning = '', extraStatePatch = null, extraRpgPatch = null, extraRpgChoices = null) {
  const baseText = String(message?.text || '');
  const added = String(extraText || '');
  const mergedText = added ? (baseText + added) : baseText;
  const baseReasoning = String(message?.meta?.reasoning || '');
  const addedReasoning = String(extraReasoning || '');
  const mergedReasoning = addedReasoning ? (baseReasoning ? `${baseReasoning}\n\n${addedReasoning}` : addedReasoning) : baseReasoning;
  const hasExtraPatch = Boolean(extraStatePatch && typeof extraStatePatch === 'object' && Object.keys(extraStatePatch).length);
  const hasExtraRpg = Boolean(extraRpgPatch && typeof extraRpgPatch === 'object' && Object.keys(extraRpgPatch).length);
  const hasExtraChoices = Array.isArray(extraRpgChoices) && extraRpgChoices.length > 0;
  const { swipes, swipeIndex } = getMessageSwipes(message);
  const prevPatch = swipes[swipeIndex]?.statePatch || message?.meta?.qibanStatePatch || null;
  const mergedPatch = hasExtraPatch ? { ...(prevPatch || {}), ...extraStatePatch } : prevPatch;
  const prevRpg = swipes[swipeIndex]?.rpgPatch || message?.meta?.qibanRpgPatch || null;
  const mergedRpg = hasExtraRpg ? { ...(prevRpg || {}), ...extraRpgPatch } : prevRpg;
  const mergedChoices = hasExtraChoices ? extraRpgChoices : (swipes[swipeIndex]?.rpgChoices || message?.meta?.qibanRpgChoices || null);
  const nextSwipes = swipes.length
    ? swipes.map((s, i) => (i === swipeIndex ? { ...s, text: mergedText, reasoning: mergedReasoning, ...(mergedPatch ? { statePatch: mergedPatch } : {}), ...(mergedRpg ? { rpgPatch: mergedRpg } : {}), ...(mergedChoices?.length ? { rpgChoices: mergedChoices } : {}) } : s))
    : [{ text: mergedText, reasoning: mergedReasoning, model: String(message?.meta?.model || ''), createdAt: Number(message?.createdAt) || now(), ...(mergedPatch ? { statePatch: mergedPatch } : {}), ...(mergedRpg ? { rpgPatch: mergedRpg } : {}), ...(mergedChoices?.length ? { rpgChoices: mergedChoices } : {}) }];
  const nextIdx = swipes.length ? swipeIndex : 0;
  return {
    ...message,
    text: mergedText,
    status: 'sent',
    meta: {
      ...stripStaleSpeech(message?.meta || {}),
      swipes: nextSwipes,
      swipeIndex: nextIdx,
      reasoning: mergedReasoning,
      ...(mergedPatch ? { qibanStatePatch: mergedPatch } : {}),
      ...(mergedRpg ? { qibanRpgPatch: mergedRpg } : {}),
      ...(mergedChoices?.length ? { qibanRpgChoices: mergedChoices } : {}),
      modelReplySucceeded: true,
      qibanRegenerating: false
    }
  };
}
