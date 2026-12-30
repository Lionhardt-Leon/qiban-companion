/* Zero-cost chunked auto context compression scheduler (preserves KV-Cache & skips during calls). */

import { getConversationMessages, loadAppStore } from './storage.js';
import {
  AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS,
  DEFAULT_AUTO_SUMMARY_HARD_TOKEN_THRESHOLD,
  DEFAULT_AUTO_SUMMARY_KEEP_RECENT,
  DEFAULT_AUTO_SUMMARY_LAZY_IDLE_MINUTES,
  DEFAULT_AUTO_SUMMARY_MSG_THRESHOLD,
  DEFAULT_AUTO_SUMMARY_SOFT_TOKEN_THRESHOLD,
  DEFAULT_AUTO_SUMMARY_TOKEN_THRESHOLD,
  flushNativeSettings,
  getAdvancedSettings,
  getSettings
} from './settings.js';
import { resolveEffectiveParams } from './mode_params.js';
import { compressConversationHistory, getValidHistoryMessages } from './context_summary.js';
import { recordDiagEvent } from './diag_logger.js';
import { maybeRunMemoryRollout, refreshConversationEpoch } from './memory_rollout.js';
import { maybeRunMemoryFusion } from './memory_fusion.js';
import { maybeRunBondDiary } from './bond_diary.js';
import { isSoulConversation, personaIdOf } from './soul_store.js';
import { resolveRpgContext } from './rpg_store.js';
import { onRpgConversationCompressed } from './rpg_prompt.js';

export { AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS };
export const LAZY_HOT_CACHE_MINUTES = 15;

const inFlightByConv = new Set();

async function runSoulMaintenance({ conv, character, inCall, chatSettings, advancedSettings, lightModel, useLightModel, fetchImpl, storage }) {
  if (inCall || !isSoulConversation(conv)) return null;
  const pid = personaIdOf(character) || String(conv.memberIds?.[0] || '');
  if (!pid) return null;
  const fusion = await maybeRunMemoryFusion({ pid, character, inCall, chatSettings, advancedSettings, lightModel, useLightModel, fetchImpl, storage }).catch(() => null);
  const diary = await maybeRunBondDiary({ pid, character, inCall, chatSettings, advancedSettings, lightModel, useLightModel, fetchImpl, storage }).catch(() => null);
  return { fusion, diary };
}

export function estimateTextTokens(text = '') {
  const s = String(text || '');
  if (!s) return 0;
  let cjk = 0, other = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if ((code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3040 && code <= 0x30ff) || (code >= 0xac00 && code <= 0xd7af) || (code >= 0xff00 && code <= 0xffef)) {
      cjk++;
    } else {
      other++;
    }
  }
  return Math.ceil(cjk * 0.8 + other / 3.5);
}

export function estimateMessageTokens(msg = null) {
  if (!msg || typeof msg !== 'object') return 0;
  let total = 6 + estimateTextTokens(msg.text || '');
  for (const att of msg.attachments || []) {
    if (!att || att.source === 'tts-reply') continue;
    if (typeof att.textContent === 'string' && att.textContent) {
      total += estimateTextTokens(att.textContent);
    } else if (att.name) {
      total += 8;
    }
  }
  return total;
}

export function evaluateAutoSummaryTrigger({
  conversation = null,
  messages = [],
  advancedSettings = null,
  inCall = false,
  nowMs = Date.now(),
  phase = 'auto',
  storage = globalThis.localStorage
} = {}) {
  const storedAdv = conversation?.mode === 'assistant'
    ? resolveEffectiveParams(getSettings(storage), conversation)
    : getAdvancedSettings(storage);
  const adv = advancedSettings ? { ...storedAdv, ...advancedSettings } : storedAdv;
  const rpgCfg = conversation?.mode === 'rpg' ? resolveRpgContext(conversation, storage).campaign?.summaryConfig : null;
  const enabled = rpgCfg ? rpgCfg.enabled !== false : adv.autoSummaryEnabled !== false;
  const msgThreshold = Math.max(16, Math.min(200, Math.round(Number(rpgCfg?.msgThreshold ?? adv.autoSummaryMsgThreshold) || DEFAULT_AUTO_SUMMARY_MSG_THRESHOLD)));
  const tokenThreshold = Math.max(4_000, Math.min(120_000, Math.round(Number(rpgCfg?.tokenThreshold ?? adv.autoSummaryTokenThreshold) || DEFAULT_AUTO_SUMMARY_TOKEN_THRESHOLD)));
  const keepRecent = Math.max(4, Math.min(60, Math.round(Number(rpgCfg?.keepRecent ?? adv.autoSummaryKeepRecent) || DEFAULT_AUTO_SUMMARY_KEEP_RECENT)));
  const lazyEnabled = rpgCfg && typeof rpgCfg.lazyEnabled === 'boolean' ? rpgCfg.lazyEnabled : adv.autoSummaryLazyEnabled !== false;
  const softRaw = rpgCfg ? (rpgCfg.softTokenThreshold ?? rpgCfg.tokenThreshold) : adv.softTokenThreshold;
  const softTokenThreshold = Math.max(4_000, Math.min(110_000, Math.round(Number(softRaw) || DEFAULT_AUTO_SUMMARY_SOFT_TOKEN_THRESHOLD)));
  const hardRaw = rpgCfg ? (rpgCfg.hardTokenThreshold ?? adv.hardTokenThreshold) : adv.hardTokenThreshold;
  const hardTokenThreshold = Math.max(softTokenThreshold, Math.min(120_000, Math.round(Number(hardRaw) || DEFAULT_AUTO_SUMMARY_HARD_TOKEN_THRESHOLD)));
  const lazyIdleMinutes = Math.max(5, Math.min(240, Math.round(Number(rpgCfg?.lazyIdleMinutes ?? adv.lazyIdleMinutes) || DEFAULT_AUTO_SUMMARY_LAZY_IDLE_MINUTES)));
  const hotCacheMinutes = Math.min(LAZY_HOT_CACHE_MINUTES, lazyIdleMinutes);

  const minCompressible = AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS;
  const base = {
    shouldTrigger: false, reason: 'below-threshold', triggerKind: 'none', deferred: false, isColdIdleReturn: false,
    uncompressedCount: 0, compressibleCount: 0, estimatedTokens: 0, idleMinutes: 0, hotCache: false,
    keepRecent, msgThreshold, tokenThreshold, minCompressible,
    lazyEnabled, softTokenThreshold, hardTokenThreshold, lazyIdleMinutes
  };
  if (inCall) return { ...base, reason: 'in-call' };
  if (!conversation || conversation.type !== 'private') return { ...base, reason: 'not-private' };
  if (!enabled) return { ...base, reason: 'disabled' };

  const valid = getValidHistoryMessages(messages);
  const summary = typeof conversation.qibanContextSummary === 'string' ? conversation.qibanContextSummary.trim() : '';
  const upToId = typeof conversation.qibanSummaryUpToId === 'string' ? conversation.qibanSummaryUpToId.trim() : '';
  const anchorIdx = summary && upToId ? valid.findIndex(m => m.id === upToId) : -1;
  const uncompressed = anchorIdx >= 0 ? valid.slice(anchorIdx + 1) : valid;
  const uncompressedCount = uncompressed.length;
  const compressibleCount = Math.max(0, uncompressedCount - keepRecent);
  const estimatedTokens = uncompressed.reduce((sum, m) => sum + estimateMessageTokens(m), 0);

  let lastMessageAt = 0;
  for (let i = valid.length - 1; i >= 0; i--) {
    const ts = Number(valid[i]?.createdAt) || 0;
    if (ts > 0) { lastMessageAt = ts; break; }
  }
  const refNow = Number.isFinite(Number(nowMs)) && Number(nowMs) > 0 ? Number(nowMs) : Date.now();
  const idleMs = lastMessageAt > 0 ? Math.max(0, refNow - lastMessageAt) : 0;
  const idleMinutes = Math.round((idleMs / 60_000) * 10) / 10;
  const hotCache = lastMessageAt > 0 && idleMs < hotCacheMinutes * 60_000;
  const isColdIdle = lastMessageAt > 0 && idleMs >= lazyIdleMinutes * 60_000;
  const stats = { ...base, uncompressedCount, compressibleCount, estimatedTokens, idleMinutes, hotCache };

  if (uncompressedCount <= keepRecent) return { ...stats, reason: 'window-too-small' };

  if (!lazyEnabled) {
    if (phase === 'pre-send') return { ...stats, reason: 'lazy-disabled' };
    if (uncompressedCount >= msgThreshold) {
      if (compressibleCount < minCompressible) return { ...stats, reason: 'min-delta-cooldown' };
      return { ...stats, shouldTrigger: true, reason: 'message-threshold', triggerKind: 'message-threshold' };
    }
    if (estimatedTokens >= tokenThreshold) {
      if (compressibleCount < minCompressible) return { ...stats, reason: 'min-delta-cooldown' };
      return { ...stats, shouldTrigger: true, reason: 'token-threshold', triggerKind: 'token-threshold' };
    }
    return stats;
  }

  if (estimatedTokens >= hardTokenThreshold) {
    if (compressibleCount < minCompressible) return { ...stats, reason: 'min-delta-cooldown' };
    return { ...stats, shouldTrigger: true, reason: 'hard-token-threshold', triggerKind: 'hard-cap' };
  }
  if (estimatedTokens >= softTokenThreshold) {
    if (compressibleCount < minCompressible) return { ...stats, reason: 'min-delta-cooldown' };
    if (isColdIdle) {
      return { ...stats, shouldTrigger: true, reason: phase === 'pre-send' ? 'lazy-idle-return' : 'token-threshold', triggerKind: 'lazy-idle', isColdIdleReturn: true };
    }
    return { ...stats, deferred: true, reason: hotCache ? 'lazy-hot-cache-defer' : 'lazy-idle-wait', triggerKind: 'deferred' };
  }
  if (uncompressedCount >= msgThreshold) {
    if (compressibleCount < minCompressible) return { ...stats, reason: 'min-delta-cooldown' };
    if (isColdIdle) {
      return { ...stats, shouldTrigger: true, reason: 'message-threshold', triggerKind: phase === 'pre-send' ? 'lazy-idle' : 'message-threshold', isColdIdleReturn: true };
    }
    return { ...stats, deferred: true, reason: hotCache ? 'lazy-hot-cache-defer' : 'lazy-idle-wait', triggerKind: 'deferred' };
  }
  if (estimatedTokens >= tokenThreshold && compressibleCount < minCompressible) {
    return { ...stats, reason: 'min-delta-cooldown' };
  }
  return stats;
}

export async function maybeRunAutoSummary({
  store = null,
  conversationId = '',
  character = null,
  inCall = false,
  advancedSettings = null,
  chatSettings = null,
  lightModel = '',
  useLightModel = true,
  nowMs = Date.now(),
  phase = 'auto',
  signal = null,
  onBeforeCompress = null,
  onCompressed = null,
  fetchImpl = globalThis.fetch,
  storage = globalThis.localStorage
} = {}) {
  const curStore = store || loadAppStore(storage);
  const conv = (curStore.conversations || []).find(c => c.id === conversationId);
  const evalRes = evaluateAutoSummaryTrigger({
    conversation: conv,
    messages: conv ? getConversationMessages(curStore, conv.id) : [],
    advancedSettings,
    inCall,
    nowMs,
    phase,
    storage
  });
  if (!evalRes.shouldTrigger) {
    if (phase === 'pre-send') return { triggered: false, reason: evalRes.reason, evaluation: evalRes };
    let rollRes = null, maint = null;
    if (!inCall && conv?.type === 'private' && conv.mode !== 'rpg') {
      rollRes = await maybeRunMemoryRollout({
        store: curStore, conversationId: conv.id, character, reason: 'idle', inCall,
        chatSettings, advancedSettings, lightModel, useLightModel, fetchImpl, storage
      }).catch(() => null);
      if (rollRes?.ran || rollRes?.cursorAdvanced) flushNativeSettings();
      maint = await runSoulMaintenance({ conv, character, inCall, chatSettings, advancedSettings, lightModel, useLightModel, fetchImpl, storage });
    }
    return {
      triggered: false, reason: evalRes.reason, evaluation: evalRes,
      ...(rollRes?.ran ? { rollout: rollRes.rollout, store: rollRes.store } : {}),
      ...(maint?.fusion?.ran ? { fusion: maint.fusion } : {}),
      ...(maint?.diary?.ran ? { diary: maint.diary.diary } : {})
    };
  }
  if (inFlightByConv.has(conv.id)) return { triggered: false, reason: 'in-flight', evaluation: evalRes };

  inFlightByConv.add(conv.id);
  const startedAt = Date.now();
  try {
    onBeforeCompress?.(evalRes);
    const res = await compressConversationHistory({
      store: curStore,
      conversationId: conv.id,
      keepRecent: evalRes.keepRecent,
      character,
      chatSettings,
      advancedSettings,
      lightModel,
      useLightModel,
      signal,
      fetchImpl,
      storage
    });
    let finalStore = res.store;
    let rollRes = null, maint = null;
    if (conv.mode === 'rpg') {
      onRpgConversationCompressed({ conversationId: conv.id, summary: res.summary, storage });
      flushNativeSettings();
    } else if (phase === 'pre-send') {
      finalStore = refreshConversationEpoch(finalStore, conv.id, character, 'compressed', storage).store;
      flushNativeSettings();
    } else {
      rollRes = await maybeRunMemoryRollout({
        store: finalStore, conversationId: conv.id, character, reason: 'compressed', upToId: res.upToId,
        inCall, chatSettings, advancedSettings, lightModel, useLightModel, fetchImpl, storage
      }).catch(() => null);
      if (rollRes?.store && (rollRes.ran || rollRes.cursorAdvanced)) finalStore = rollRes.store;
      if (!rollRes?.ran) finalStore = refreshConversationEpoch(finalStore, conv.id, character, 'compressed', storage).store;
      flushNativeSettings();
      maint = await runSoulMaintenance({ conv, character, inCall, chatSettings, advancedSettings, lightModel, useLightModel, fetchImpl, storage });
    }
    const out = {
      ...res, store: finalStore,
      ...(rollRes?.rollout ? { rollout: rollRes.rollout } : {}),
      ...(maint?.fusion?.ran ? { fusion: maint.fusion } : {}),
      ...(maint?.diary?.ran ? { diary: maint.diary.diary } : {})
    };
    onCompressed?.(out);
    recordDiagEvent({ kind: 'summary', ok: true, model: res.modelUsed || '', totalMs: Date.now() - startedAt, detail: `自动压缩 ${res.compressedCount} 条，保留 ${res.keptCount} 条 (${evalRes.reason}${res.lightModelSwitched ? ' · 轻量模型' : ''})` });
    return { triggered: true, reason: evalRes.reason, evaluation: evalRes, ...out };
  } catch (err) {
    recordDiagEvent({ kind: 'summary', ok: false, totalMs: Date.now() - startedAt, error: String(err?.message || err) });
    if (phase === 'pre-send' && err?.name === 'AbortError') throw err;
    // Silent failure: never disturb the user or mutate any original history bubbles.
    return { triggered: false, failed: true, reason: 'error', evaluation: evalRes };
  } finally {
    inFlightByConv.delete(conv.id);
  }
}

export function maybeRunPreSendLazySummary(opts = {}) {
  return maybeRunAutoSummary({ ...opts, phase: 'pre-send', useLightModel: opts.useLightModel ?? true });
}
