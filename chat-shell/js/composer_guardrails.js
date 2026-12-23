/* Pure zero-DOM long-window guardrails: reply-length max_tokens presets & Flash->Pro cold-switch guard. */

import { getDefaultChatProvider, getProOverrideConfig, getSettings, resolveEffectiveChatSettings } from './settings.js';
import { getValidHistoryMessages } from './context_summary.js';
import { estimateMessageTokens, estimateTextTokens } from './auto_summary.js';

export const REPLY_LENGTH_KEY = 'fritia_qiban_reply_length_v1';
export const REPLY_LENGTH_IDS = Object.freeze(['default', 'concise', 'standard', 'detailed']);
export const PRO_COLD_SWITCH_TOKEN_THRESHOLD = 15_000;
const MAX_STORED_CONVS = 120;

export const REPLY_LENGTH_PRESETS = Object.freeze({
  default: Object.freeze({
    id: 'default',
    label: '默认',
    shortLabel: '默认',
    hintLabel: '默认不限',
    approxChars: 0,
    maxTokens: 0,
    tailInstruction: ''
  }),
  concise: Object.freeze({
    id: 'concise',
    label: '简洁 (~350字)',
    shortLabel: '简洁',
    hintLabel: '~350字 · max 900',
    approxChars: 350,
    maxTokens: 900,
    tailInstruction: '【篇幅】本轮正文控制在约 350 字，精炼推进、不复述上文。'
  }),
  standard: Object.freeze({
    id: 'standard',
    label: '标准 (~600字)',
    shortLabel: '标准',
    hintLabel: '~600字 · max 1500',
    approxChars: 600,
    maxTokens: 1500,
    tailInstruction: '【篇幅】本轮正文控制在约 600 字，节奏张弛有度、不复述上文。'
  }),
  detailed: Object.freeze({
    id: 'detailed',
    label: '细写 (~1000字)',
    shortLabel: '细写',
    hintLabel: '~1000字 · max 2400',
    approxChars: 1000,
    maxTokens: 2400,
    tailInstruction: '【篇幅】本轮正文控制在约 1000 字，细腻铺陈细节与动作、不注水复述。'
  })
});

export function normalizeReplyLengthId(raw = '') {
  const s = String(raw || '').trim().toLowerCase();
  return REPLY_LENGTH_IDS.includes(s) ? s : 'default';
}

export function loadReplyLengthStore(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage?.getItem?.(REPLY_LENGTH_KEY) || '{}');
    if (!raw || typeof raw !== 'object') return { globalDefault: 'default', byConv: {} };
    const byConv = {};
    if (raw.byConv && typeof raw.byConv === 'object') {
      for (const [cid, val] of Object.entries(raw.byConv).slice(-MAX_STORED_CONVS)) {
        const key = String(cid || '').trim().slice(0, 100);
        if (key) byConv[key] = normalizeReplyLengthId(val);
      }
    }
    return { globalDefault: normalizeReplyLengthId(raw.globalDefault), byConv };
  } catch {
    return { globalDefault: 'default', byConv: {} };
  }
}

function convIdOf(conversationOrId = null) {
  if (!conversationOrId) return '';
  return String(typeof conversationOrId === 'string' ? conversationOrId : conversationOrId.id || '').trim().slice(0, 100);
}

export function getReplyLengthPresetId(conversationOrId = null, storage = globalThis.localStorage) {
  const data = loadReplyLengthStore(storage);
  const cid = convIdOf(conversationOrId);
  if (cid && Object.prototype.hasOwnProperty.call(data.byConv, cid)) return data.byConv[cid];
  return data.globalDefault;
}

export function setReplyLengthPresetId(presetId = 'default', {
  conversationId = '',
  asGlobal = false,
  storage = globalThis.localStorage
} = {}) {
  const clean = normalizeReplyLengthId(presetId);
  const data = loadReplyLengthStore(storage);
  const cid = convIdOf(conversationId);
  const nextByConv = { ...data.byConv };
  let nextGlobal = data.globalDefault;
  if (asGlobal || !cid) {
    nextGlobal = clean;
  } else {
    delete nextByConv[cid];
    if (clean !== 'default' || nextGlobal !== 'default') nextByConv[cid] = clean;
    const keys = Object.keys(nextByConv);
    while (keys.length > MAX_STORED_CONVS) delete nextByConv[keys.shift()];
  }
  const saved = { globalDefault: nextGlobal, byConv: nextByConv };
  try { storage?.setItem?.(REPLY_LENGTH_KEY, JSON.stringify(saved)); } catch {}
  return { presetId: clean, preset: REPLY_LENGTH_PRESETS[clean], store: saved };
}

const THINKING_OFF_VALUES = new Set(['', 'disabled', 'none', 'off', 'false', '0']);

export function isThinkingEffortEnabled(reasoningEffort = '') {
  return !THINKING_OFF_VALUES.has(String(reasoningEffort ?? '').trim().toLowerCase());
}

export function resolveEffectiveReplyMaxTokens(lengthConfigOrId = null, { reasoningEffort = '' } = {}) {
  if (isThinkingEffortEnabled(reasoningEffort)) return 0;
  const cfg = typeof lengthConfigOrId === 'string'
    ? (REPLY_LENGTH_PRESETS[normalizeReplyLengthId(lengthConfigOrId)] || REPLY_LENGTH_PRESETS.default)
    : (lengthConfigOrId || REPLY_LENGTH_PRESETS.default);
  return Number(cfg?.maxTokens) > 0 ? Math.round(Number(cfg.maxTokens)) : 0;
}

export function resolveReplyLengthConfig(conversationOrId = null, {
  presetId = '',
  reasoningEffort = '',
  storage = globalThis.localStorage
} = {}) {
  const id = presetId ? normalizeReplyLengthId(presetId) : getReplyLengthPresetId(conversationOrId, storage);
  const preset = REPLY_LENGTH_PRESETS[id] || REPLY_LENGTH_PRESETS.default;
  if (!isThinkingEffortEnabled(reasoningEffort)) return preset;
  return {
    ...preset,
    maxTokens: 0,
    baseMaxTokens: preset.maxTokens,
    maxTokensSkippedForThinking: preset.maxTokens > 0
  };
}

export function isFlashModelName(model = '') {
  const s = String(model || '').trim().toLowerCase();
  if (!s) return false;
  return /(?:^|[-_/:.])flash(?:$|[-_/:.\d])/i.test(s) || s === 'deepseek-chat';
}

export function isProModelName(model = '') {
  const s = String(model || '').trim().toLowerCase();
  if (!s) return false;
  return /(?:^|[-_/:.])pro(?:$|[-_/:.\d])/i.test(s);
}

export function estimateUncompressedContextTokens(conversation = null, messages = []) {
  const valid = getValidHistoryMessages(messages);
  const summary = typeof conversation?.qibanContextSummary === 'string' ? conversation.qibanContextSummary.trim() : '';
  const upToId = typeof conversation?.qibanSummaryUpToId === 'string' ? conversation.qibanSummaryUpToId.trim() : '';
  const anchorIdx = summary && upToId ? valid.findIndex(m => m.id === upToId) : -1;
  const uncompressed = anchorIdx >= 0 ? valid.slice(anchorIdx + 1) : valid;
  let estimatedTokens = uncompressed.reduce((sum, m) => sum + estimateMessageTokens(m), 0);
  if (summary) estimatedTokens += estimateTextTokens(summary);
  return { estimatedTokens, uncompressedCount: uncompressed.length, hasSummary: Boolean(summary) };
}

const proColdSwitchMutedConvs = new Set();
export const isProColdSwitchMuted = (convId = '') => Boolean(convId && proColdSwitchMutedConvs.has(String(convId)));
export function muteProColdSwitchForConversation(convId = '') {
  const id = convIdOf(convId);
  if (id) proColdSwitchMutedConvs.add(id);
}
export function clearProColdSwitchMute(convId = '') {
  const id = convIdOf(convId);
  if (id) proColdSwitchMutedConvs.delete(id);
}
export const resetProColdSwitchMutes = () => { proColdSwitchMutedConvs.clear(); };

function resolveLastAssistantTurn(messages = [], activeModel = '') {
  const valid = getValidHistoryMessages(messages);
  for (let i = valid.length - 1; i >= 0; i--) {
    const m = valid[i];
    if (m.role !== 'assistant') continue;
    const swipe = Array.isArray(m.meta?.swipes) ? m.meta.swipes[m.meta.swipeIndex || 0] : null;
    const recModel = String(swipe?.model || m.meta?.model || '').trim();
    const wasProOverride = swipe?.proOverride === true || m.meta?.proOverride === true;
    if (wasProOverride) return { hasTurn: true, model: recModel || 'pro', usedPro: true, usedFlash: false };
    if (recModel) return { hasTurn: true, model: recModel, usedPro: isProModelName(recModel), usedFlash: isFlashModelName(recModel) };
    const fb = String(activeModel || '').trim();
    return { hasTurn: true, model: fb, usedPro: isProModelName(fb), usedFlash: isFlashModelName(fb) };
  }
  return { hasTurn: false, model: '', usedPro: false, usedFlash: false };
}

export function evaluateProColdSwitchGuard({
  conversation = null,
  messages = [],
  settings = null,
  proConfig = null,
  thresholdTokens = PRO_COLD_SWITCH_TOKEN_THRESHOLD,
  storage = globalThis.localStorage
} = {}) {
  const cid = convIdOf(conversation);
  const threshold = Math.max(1000, Math.round(Number(thresholdTokens) || PRO_COLD_SWITCH_TOKEN_THRESHOLD));
  const base = { shouldWarn: false, reason: 'silent', convId: cid, estimatedTokens: 0, tokenK: '0K', thresholdTokens: threshold, lastModel: '', targetModel: '', message: '' };
  if (!cid) return { ...base, reason: 'no-conversation' };
  if (isProColdSwitchMuted(cid)) return { ...base, reason: 'muted' };

  const effSettings = settings || getSettings(storage);
  const activeProvider = getDefaultChatProvider(effSettings);
  const activeModel = String(activeProvider?.model || effSettings?.model || '').trim();
  const proRes = resolveEffectiveChatSettings(effSettings, { proOnce: true, proConfig: proConfig || getProOverrideConfig(storage), storage });
  const targetModel = proRes.proApplied ? String(proRes.proLabel || proRes.provider?.model || '').trim() : '';
  if (!proRes.proApplied) return { ...base, reason: 'pro-not-configured' };

  const lastTurn = resolveLastAssistantTurn(messages, activeModel);
  if (!lastTurn.hasTurn) return { ...base, targetModel, reason: 'no-prior-turn' };
  if (lastTurn.usedPro || !lastTurn.usedFlash) {
    return { ...base, lastModel: lastTurn.model, targetModel, reason: lastTurn.usedPro ? 'already-pro' : 'last-turn-not-flash' };
  }
  if (targetModel && isFlashModelName(targetModel)) {
    return { ...base, lastModel: lastTurn.model, targetModel, reason: 'target-is-flash' };
  }

  const { estimatedTokens } = estimateUncompressedContextTokens(conversation, messages);
  const tokenK = `${Math.max(1, Math.round(estimatedTokens / 1000))}K`;
  if (estimatedTokens < threshold) {
    return { ...base, estimatedTokens, tokenK, lastModel: lastTurn.model, targetModel, reason: 'below-threshold' };
  }
  return {
    ...base,
    shouldWarn: true,
    reason: 'cold-switch-flash-to-pro',
    estimatedTokens,
    tokenK,
    lastModel: lastTurn.model,
    targetModel,
    message: `当前约 ${tokenK} Flash 上下文，切 Pro 需冷启动重算，确定本轮切 Pro？`
  };
}
