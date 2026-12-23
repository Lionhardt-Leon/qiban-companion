/* Focused unit tests for long-window guardrails:
 * 1. Cold-cache lazy compression (hot-chat defer, idle pre-send Flash trigger, hard-cap trigger, min-delta guardrail, silent degradation, RPG overrides).
 * 2. Reply-length presets & max_tokens safety valve (persistence, tail anchor without touching messages[0], companion/RPG/office/continue passthrough).
 * 3. >15K Flash -> Pro cold-switch guardrail (threshold, Pro continuity silence, post-summary silence, per-session mute, swipe awareness & UI wiring).
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS,
  DEFAULT_AUTO_SUMMARY_HARD_TOKEN_THRESHOLD,
  DEFAULT_AUTO_SUMMARY_LAZY_ENABLED,
  DEFAULT_AUTO_SUMMARY_LAZY_IDLE_MINUTES,
  DEFAULT_AUTO_SUMMARY_SOFT_TOKEN_THRESHOLD,
  getAdvancedSettings,
  saveAdvancedSettings,
  saveProOverrideConfig,
  saveSettings
} from '../chat-shell/js/settings.js';
import {
  LAZY_HOT_CACHE_MINUTES,
  evaluateAutoSummaryTrigger,
  maybeRunAutoSummary,
  maybeRunPreSendLazySummary
} from '../chat-shell/js/auto_summary.js';
import {
  PRO_COLD_SWITCH_TOKEN_THRESHOLD,
  REPLY_LENGTH_IDS,
  REPLY_LENGTH_KEY,
  REPLY_LENGTH_PRESETS,
  clearProColdSwitchMute,
  estimateUncompressedContextTokens,
  evaluateProColdSwitchGuard,
  getReplyLengthPresetId,
  isFlashModelName,
  isProColdSwitchMuted,
  isProModelName,
  isThinkingEffortEnabled,
  muteProColdSwitchForConversation,
  resetProColdSwitchMutes,
  resolveEffectiveReplyMaxTokens,
  resolveReplyLengthConfig,
  setReplyLengthPresetId
} from '../chat-shell/js/composer_guardrails.js';
import {
  buildPrivateMessages,
  continuePrivateMessageReply,
  requestCharacterReply
} from '../chat-shell/js/chat_engine.js';
import { saveAppStore, appendMessage } from '../chat-shell/js/storage.js';
import { saveConversationSummary } from '../chat-shell/js/context_summary.js';
import { getLastRequestSnapshot, requestLlmCompletion } from '../chat-shell/js/llm_request.js';
import { createCampaignFromPreset } from '../chat-shell/js/rpg_schema.js';
import { createRpgCampaignSession, resolveRpgContext } from '../chat-shell/js/rpg_store.js';
import { loadSoulVault, saveSoulPrefs } from '../chat-shell/js/soul_store.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let checks = 0;
const check = fn => { fn(); checks++; };

function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

function makeRichMessages(count, { charsPerMsg = 1400, lastAt = 1_700_000_000_000, stepMs = 15_000, assistantModel = 'deepseek-v4-flash', assistantMeta = {} } = {}) {
  const startAt = lastAt - (count - 1) * stepMs;
  return Array.from({ length: count }, (_, i) => {
    const isUser = i % 2 === 0;
    const unit = isUser ? '继续聊聊今晚雨声与剧情细节。' : '窗外微雨轻敲檐角，温暖的灯光映在案几上，她微微侧首。';
    const text = `第${i + 1}条：` + unit.repeat(Math.ceil(charsPerMsg / unit.length));
    return {
      id: `m_${i + 1}`,
      role: isUser ? 'user' : 'assistant',
      speakerId: isUser ? 'player' : 'c_guard',
      speakerName: isUser ? '你' : '恩雅',
      text,
      attachments: [],
      createdAt: startAt + i * stepMs,
      status: 'sent',
      meta: isUser ? {} : { model: assistantModel, ...assistantMeta }
    };
  });
}

// =========================================================================
// 1. Cold-Cache Lazy Compression Strategy + RPG Independent Override
// =========================================================================
{
  const st = makeStorage();
  const adv0 = getAdvancedSettings(st);
  check(() => assert.equal(DEFAULT_AUTO_SUMMARY_LAZY_ENABLED, true));
  check(() => assert.equal(DEFAULT_AUTO_SUMMARY_SOFT_TOKEN_THRESHOLD, 35_000));
  check(() => assert.equal(DEFAULT_AUTO_SUMMARY_HARD_TOKEN_THRESHOLD, 70_000));
  check(() => assert.equal(DEFAULT_AUTO_SUMMARY_LAZY_IDLE_MINUTES, 25));
  check(() => assert.equal(LAZY_HOT_CACHE_MINUTES, 15));
  check(() => assert.equal(adv0.autoSummaryLazyEnabled, true, 'lazy cold-cache compression defaults to ON'));
  check(() => assert.equal(adv0.softTokenThreshold, 35_000));
  check(() => assert.equal(adv0.hardTokenThreshold, 70_000));
  check(() => assert.equal(adv0.lazyIdleMinutes, 25));

  // Clamping: hard >= soft & idle in [5, 240]
  const clamped = saveAdvancedSettings({ softTokenThreshold: 80_000, hardTokenThreshold: 50_000, lazyIdleMinutes: 2 }, st);
  check(() => { assert.equal(clamped.softTokenThreshold, 80_000); assert.equal(clamped.hardTokenThreshold, 80_000, 'hardTokenThreshold never drops below softTokenThreshold'); });
  check(() => assert.equal(clamped.lazyIdleMinutes, 5, 'lazyIdleMinutes clamps at minimum 5'));
  saveAdvancedSettings({ softTokenThreshold: 35_000, hardTokenThreshold: 70_000, lazyIdleMinutes: 25 }, st);

  const ch = { id: 'c_lazy', qibanId: 'qb_lazy', name: '恩雅', prompt: '温柔细腻的伙伴' };
  const conv = { id: 'private:c_lazy', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_lazy'] };
  const baseTs = 1_750_000_000_000;
  // 40 messages * ~1400 CJK chars => ~45K estimated tokens (inside [35K, 70K)), compressible = 40 - 20 = 20 >= 12
  const msgs45k = makeRichMessages(40, { charsPerMsg: 1400, lastAt: baseTs });
  const est45k = estimateUncompressedContextTokens(conv, msgs45k).estimatedTokens;
  check(() => assert.ok(est45k >= 35_000 && est45k < 70_000, `fixture sits in [35K, 70K): ${est45k}`));

  // 1A. Hot chat (< 15 min idle): MUST defer to protect 92%-96% server KV-Cache!
  const evalHot = evaluateAutoSummaryTrigger({ conversation: conv, messages: msgs45k, nowMs: baseTs + 3 * 60_000, storage: st });
  check(() => assert.equal(evalHot.shouldTrigger, false, 'hot chat in [soft, hard) defers compression'));
  check(() => assert.equal(evalHot.reason, 'lazy-hot-cache-defer'));
  check(() => { assert.equal(evalHot.deferred, true); assert.equal(evalHot.hotCache, true); });

  // 1B. Warm gap (20 min idle, between 15m and 25m): still defers until lazyIdleMinutes
  const evalWarm = evaluateAutoSummaryTrigger({ conversation: conv, messages: msgs45k, nowMs: baseTs + 20 * 60_000, storage: st });
  check(() => { assert.equal(evalWarm.shouldTrigger, false); assert.equal(evalWarm.reason, 'lazy-idle-wait'); assert.equal(evalWarm.deferred, true); });

  // 1C. Offline return (>= 25 min idle) in pre-send phase: triggers Flash compression + onBeforeCompress toast hook
  const evalIdle = evaluateAutoSummaryTrigger({ conversation: conv, messages: msgs45k, nowMs: baseTs + 26 * 60_000, phase: 'pre-send', storage: st });
  check(() => assert.equal(evalIdle.shouldTrigger, true, 'offline return >= 25m triggers lazy compression'));
  check(() => { assert.equal(evalIdle.reason, 'lazy-idle-return'); assert.equal(evalIdle.triggerKind, 'lazy-idle'); assert.equal(evalIdle.isColdIdleReturn, true); });

  // Min-delta guardrail (< 12 compressible) still blocks even when offline >= 25m!
  const msgs31HighTok = makeRichMessages(31, { charsPerMsg: 1800, lastAt: baseTs });
  const evalGuard = evaluateAutoSummaryTrigger({ conversation: conv, messages: msgs31HighTok, nowMs: baseTs + 40 * 60_000, phase: 'pre-send', storage: st });
  check(() => { assert.equal(evalGuard.compressibleCount, 11); assert.equal(evalGuard.shouldTrigger, false); assert.equal(evalGuard.reason, 'min-delta-cooldown', 'compressible=11 < 12 stays blocked even when cold'); });

  // 1D. Hard cap (>= 70K tok) triggers IMMEDIATELY even during hot chat (idle = 1 min)!
  const msgs75k = makeRichMessages(40, { charsPerMsg: 2400, lastAt: baseTs });
  const est75k = estimateUncompressedContextTokens(conv, msgs75k).estimatedTokens;
  check(() => assert.ok(est75k >= 70_000, `hard-cap fixture >= 70K: ${est75k}`));
  const evalHard = evaluateAutoSummaryTrigger({ conversation: conv, messages: msgs75k, nowMs: baseTs + 60_000, storage: st });
  check(() => assert.equal(evalHard.shouldTrigger, true, 'hitting hardTokenThreshold triggers immediately even in hot chat'));
  check(() => { assert.equal(evalHard.reason, 'hard-token-threshold'); assert.equal(evalHard.triggerKind, 'hard-cap'); assert.equal(evalHard.hotCache, true); });

  // Even at hard cap, min-delta guardrail (< 12 compressible) holds!
  const msgs30Hard = makeRichMessages(30, { charsPerMsg: 3200, lastAt: baseTs });
  const evalHardGuard = evaluateAutoSummaryTrigger({ conversation: conv, messages: msgs30Hard, nowMs: baseTs + 60_000, storage: st });
  check(() => { assert.equal(evalHardGuard.shouldTrigger, false); assert.equal(evalHardGuard.reason, 'min-delta-cooldown'); });

  // 1E. End-to-end maybeRunPreSendLazySummary: Pro main model routes to Flash, calls onBeforeCompress, preserves snapshot & degrades silently on failure
  const proProv = { id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' };
  const proSettings = saveSettings({ chatProviders: [proProv], defaultChatProviderId: 'qiban-app', stream: false }, st);
  await requestLlmCompletion({
    provider: proProv, settings: proSettings, messages: [{ role: 'user', content: 'SNAP_PROTECT_LAZY' }], body: { stream: false, __qibanDiagKind: 'chat' },
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-pro', choices: [{ message: { content: 'ok' } }] }) })
  });

  const store45k = saveAppStore({ version: 1, characters: [ch], conversations: [conv], messages: { [conv.id]: msgs45k }, activeConversationId: conv.id }, st);

  // Hot chat -> pre-send does zero fetches
  let hotCalls = 0;
  const preHot = await maybeRunPreSendLazySummary({
    store: store45k, conversationId: conv.id, character: ch, chatSettings: proSettings, nowMs: baseTs + 4 * 60_000, storage: st,
    fetchImpl: async () => { hotCalls++; throw new Error('must not fetch'); }
  });
  check(() => { assert.equal(preHot.triggered, false); assert.equal(hotCalls, 0, 'pre-send lazy summary skips hot chat with zero fetches'); });

  // Offline return failure -> silently degrades without throwing or mutating store!
  let beforeHintCount = 0;
  const preFail = await maybeRunPreSendLazySummary({
    store: store45k, conversationId: conv.id, character: ch, chatSettings: proSettings, nowMs: baseTs + 30 * 60_000, storage: st,
    onBeforeCompress: ev => { if (ev.isColdIdleReturn) beforeHintCount++; },
    fetchImpl: async () => { throw new Error('network timeout'); }
  });
  check(() => assert.equal(beforeHintCount, 1, 'onBeforeCompress fires before pre-send compression'));
  check(() => { assert.equal(preFail.triggered, false); assert.equal(preFail.failed, true, 'pre-send failure degrades silently without blocking chat'); });

  // Offline return success -> uses lightweight Flash model, compacts to keepRecent=20, preserves all 40 bubbles
  const sumModels = [];
  const preOk = await maybeRunPreSendLazySummary({
    store: store45k, conversationId: conv.id, character: ch, chatSettings: proSettings, nowMs: baseTs + 30 * 60_000, storage: st,
    onBeforeCompress: ev => { if (ev.isColdIdleReturn) beforeHintCount++; },
    fetchImpl: async (_u, init) => {
      sumModels.push(JSON.parse(init.body).model);
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-flash', choices: [{ message: { content: '【前情摘要】两人雨夜在书房聊旧书店与约定。' } }] }) };
    }
  });
  check(() => assert.equal(beforeHintCount, 2));
  check(() => { assert.equal(preOk.triggered, true); assert.equal(preOk.keptCount, 20); assert.equal(preOk.compressedCount, 20); });
  check(() => { assert.equal(sumModels[0], 'deepseek-v4-flash'); assert.equal(preOk.lightModelSwitched, true, 'lazy pre-send compression routes Pro -> Flash'); });
  check(() => assert.equal(preOk.store.messages[conv.id].length, 40, 'all 40 original bubbles stay intact'));
  check(() => assert.ok(getLastRequestSnapshot().messages.some(m => m.content === 'SNAP_PROTECT_LAZY'), 'lazy compression never overwrites main chat snapshot'));

  // 1F. Opt-out (autoSummaryLazyEnabled=false) reverts to immediate trigger even when hot
  saveAdvancedSettings({ autoSummaryLazyEnabled: false }, st);
  const evalNoLazyHot = evaluateAutoSummaryTrigger({ conversation: conv, messages: msgs45k, nowMs: baseTs + 2 * 60_000, storage: st });
  check(() => { assert.equal(evalNoLazyHot.shouldTrigger, true); assert.equal(evalNoLazyHot.reason, 'token-threshold', 'disabling lazy mode restores immediate hot-chat compression'); });
  const evalNoLazyPre = evaluateAutoSummaryTrigger({ conversation: conv, messages: msgs45k, nowMs: baseTs + 40 * 60_000, phase: 'pre-send', storage: st });
  check(() => { assert.equal(evalNoLazyPre.shouldTrigger, false); assert.equal(evalNoLazyPre.reason, 'lazy-disabled'); });

  // 1G. RPG campaign independent summaryConfig override compatibility
  const rpgSt = makeStorage();
  saveAdvancedSettings({ autoSummaryEnabled: false, autoSummaryLazyEnabled: true, softTokenThreshold: 35_000, hardTokenThreshold: 70_000, lazyIdleMinutes: 25 }, rpgSt);
  const camp = createCampaignFromPreset('xianxia', {
    summaryConfig: { enabled: true, msgThreshold: 40, tokenThreshold: 24_000, hardTokenThreshold: 50_000, lazyIdleMinutes: 15, keepRecent: 10, template: '' }
  });
  const rpgCreated = createRpgCampaignSession({ appStore: { version: 1, characters: [ch], conversations: [], messages: {} }, campaign: camp, sourceChar: ch, storage: rpgSt });
  const rpgConv = rpgCreated.conversation;
  // 26 messages * ~1300 chars => ~27K tokens (> RPG 24K soft, < global 35K soft; compressible = 26 - 10 = 16 >= 12)
  const rpgMsgs27k = makeRichMessages(26, { charsPerMsg: 1300, lastAt: baseTs });
  const rpgHot = evaluateAutoSummaryTrigger({ conversation: rpgConv, messages: rpgMsgs27k, nowMs: baseTs + 5 * 60_000, storage: rpgSt });
  check(() => { assert.equal(rpgHot.shouldTrigger, false); assert.equal(rpgHot.reason, 'lazy-hot-cache-defer', 'RPG honors its own 24K soft threshold & defers while hot'); });
  check(() => { assert.equal(rpgHot.softTokenThreshold, 24_000); assert.equal(rpgHot.hardTokenThreshold, 50_000); assert.equal(rpgHot.lazyIdleMinutes, 15); });

  // Idle 16 min (>= RPG 15m, < global 25m) -> triggers RPG pre-send lazy compression!
  const rpgCold = evaluateAutoSummaryTrigger({ conversation: rpgConv, messages: rpgMsgs27k, nowMs: baseTs + 16 * 60_000, phase: 'pre-send', storage: rpgSt });
  check(() => { assert.equal(rpgCold.shouldTrigger, true); assert.equal(rpgCold.reason, 'lazy-idle-return', 'RPG respects its own 15m lazyIdleMinutes override'); });

  const rpgApp = saveAppStore({ ...rpgCreated.appStore, messages: { [rpgConv.id]: rpgMsgs27k } }, rpgSt);
  const rpgPre = await maybeRunPreSendLazySummary({
    store: rpgApp, conversationId: rpgConv.id, character: ch, chatSettings: proSettings, nowMs: baseTs + 16 * 60_000, storage: rpgSt,
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-flash', choices: [{ message: { content: '[硬事实与位置] 问心阶试炼通过。' } }] }) })
  });
  check(() => { assert.equal(rpgPre.triggered, true); assert.equal(rpgPre.keptCount, 10); });
  check(() => assert.ok(resolveRpgContext(rpgConv, rpgSt).slot.worldMemory.chronicle.includes('问心阶试炼通过'), 'RPG pre-send lazy compression updates RPG chronicle'));
  check(() => assert.deepEqual(loadSoulVault(rpgSt).personas, {}, 'RPG pre-send lazy compression never writes Companion Soul Vault'));

  // RPG hard cap (50K < global 70K) triggers immediately even in hot chat!
  const rpgMsgs54k = makeRichMessages(36, { charsPerMsg: 1900, lastAt: baseTs });
  const rpgHard = evaluateAutoSummaryTrigger({ conversation: rpgConv, messages: rpgMsgs54k, nowMs: baseTs + 2 * 60_000, storage: rpgSt });
  check(() => { assert.equal(rpgHard.shouldTrigger, true); assert.equal(rpgHard.reason, 'hard-token-threshold', 'RPG respects its own 50K hardTokenThreshold'); });

  // RPG explicit lazyEnabled=false compresses immediately in hot chat
  const campNoLazy = createCampaignFromPreset('fantasy', {
    summaryConfig: { enabled: true, msgThreshold: 40, tokenThreshold: 24_000, lazyEnabled: false, keepRecent: 10, template: '' }
  });
  const rpgNoLazyCreated = createRpgCampaignSession({ appStore: { version: 1, characters: [ch], conversations: [], messages: {} }, campaign: campNoLazy, sourceChar: ch, storage: rpgSt });
  const rpgNoLazyEval = evaluateAutoSummaryTrigger({ conversation: rpgNoLazyCreated.conversation, messages: rpgMsgs27k, nowMs: baseTs + 2 * 60_000, storage: rpgSt });
  check(() => { assert.equal(rpgNoLazyEval.shouldTrigger, true); assert.equal(rpgNoLazyEval.reason, 'token-threshold', 'RPG summaryConfig.lazyEnabled=false overrides global lazy switch'); });

  // RPG custom msgThreshold/keepRecent STILL enforces compressibleCount >= 12 AND cold-cache lazy defer!
  const campTight = createCampaignFromPreset('fantasy', {
    summaryConfig: { enabled: true, msgThreshold: 16, tokenThreshold: 99_000, keepRecent: 10, lazyIdleMinutes: 15, template: '' }
  });
  const rpgTightCreated = createRpgCampaignSession({ appStore: { version: 1, characters: [ch], conversations: [], messages: {} }, campaign: campTight, sourceChar: ch, storage: rpgSt });
  // 18 messages - keepRecent 10 = 8 compressible (< 12) -> blocked by min-delta-cooldown even when cold!
  const rpgTight18 = makeRichMessages(18, { charsPerMsg: 40, lastAt: baseTs });
  const rpgTightBlocked = evaluateAutoSummaryTrigger({ conversation: rpgTightCreated.conversation, messages: rpgTight18, nowMs: baseTs + 30 * 60_000, storage: rpgSt });
  check(() => { assert.equal(rpgTightBlocked.compressibleCount, 8); assert.equal(rpgTightBlocked.shouldTrigger, false); assert.equal(rpgTightBlocked.reason, 'min-delta-cooldown', 'RPG custom msgThreshold enforces compressibleCount >= 12 guardrail'); });
  // 22 messages - keepRecent 10 = 12 compressible -> hot chat defers, cold return triggers!
  const rpgTight22 = makeRichMessages(22, { charsPerMsg: 40, lastAt: baseTs });
  const rpgTightHot = evaluateAutoSummaryTrigger({ conversation: rpgTightCreated.conversation, messages: rpgTight22, nowMs: baseTs + 3 * 60_000, storage: rpgSt });
  check(() => { assert.equal(rpgTightHot.compressibleCount, 12); assert.equal(rpgTightHot.shouldTrigger, false); assert.equal(rpgTightHot.reason, 'lazy-hot-cache-defer', 'RPG msgThreshold hot chat defers under cold-cache lazy guardrail'); });
  const rpgTightCold = evaluateAutoSummaryTrigger({ conversation: rpgTightCreated.conversation, messages: rpgTight22, nowMs: baseTs + 20 * 60_000, phase: 'pre-send', storage: rpgSt });
  check(() => { assert.equal(rpgTightCold.shouldTrigger, true); assert.equal(rpgTightCold.reason, 'message-threshold', 'RPG msgThreshold triggers on cold idle return once compressibleCount >= 12'); });
  // Even with lazyEnabled=false, RPG custom msgThreshold still enforces compressibleCount >= 12!
  const campTightNoLazy = createCampaignFromPreset('fantasy', {
    summaryConfig: { enabled: true, msgThreshold: 16, tokenThreshold: 99_000, keepRecent: 10, lazyEnabled: false, template: '' }
  });
  const rpgTightNoLazyCreated = createRpgCampaignSession({ appStore: { version: 1, characters: [ch], conversations: [], messages: {} }, campaign: campTightNoLazy, sourceChar: ch, storage: rpgSt });
  const rpgTightNoLazyBlocked = evaluateAutoSummaryTrigger({ conversation: rpgTightNoLazyCreated.conversation, messages: rpgTight18, nowMs: baseTs + 30 * 60_000, storage: rpgSt });
  check(() => { assert.equal(rpgTightNoLazyBlocked.shouldTrigger, false); assert.equal(rpgTightNoLazyBlocked.reason, 'min-delta-cooldown', 'RPG non-lazy msgThreshold also enforces compressibleCount >= 12'); });
  check(() => {
    const rawStored = JSON.parse(rpgSt.getItem('fritia_qiban_rpg_store_v1'));
    assert.equal(rawStored.campaigns[camp.id].summaryConfig.hardTokenThreshold, 50_000, 'rpg_store preserves summaryConfig.*TokenThreshold across persistence');
    assert.equal(rawStored.campaigns[camp.id].summaryConfig.tokenThreshold, 24_000);
  });
}

// =========================================================================
// 2. Reply-Length Presets + max_tokens Safety Valve + Dynamic Tail Anchor
// =========================================================================
{
  const st = makeStorage();
  check(() => assert.ok(REPLY_LENGTH_KEY.startsWith('fritia_')));
  check(() => assert.deepEqual([...REPLY_LENGTH_IDS], ['default', 'concise', 'standard', 'detailed']));
  check(() => { assert.equal(REPLY_LENGTH_PRESETS.default.maxTokens, 0); assert.equal(REPLY_LENGTH_PRESETS.default.tailInstruction, ''); });
  check(() => { assert.equal(REPLY_LENGTH_PRESETS.concise.maxTokens, 900); assert.ok(REPLY_LENGTH_PRESETS.concise.tailInstruction.includes('350')); });
  check(() => { assert.equal(REPLY_LENGTH_PRESETS.standard.maxTokens, 1500); assert.ok(REPLY_LENGTH_PRESETS.standard.tailInstruction.includes('600')); });
  check(() => { assert.equal(REPLY_LENGTH_PRESETS.detailed.maxTokens, 2400); assert.ok(REPLY_LENGTH_PRESETS.detailed.tailInstruction.includes('1000')); });

  // Per-conversation memory + global default persistence
  check(() => assert.equal(getReplyLengthPresetId('private:c1', st), 'default'));
  setReplyLengthPresetId('concise', { conversationId: 'private:c1', storage: st });
  setReplyLengthPresetId('detailed', { conversationId: 'private:c2', storage: st });
  check(() => assert.equal(getReplyLengthPresetId('private:c1', st), 'concise'));
  check(() => assert.equal(getReplyLengthPresetId('private:c2', st), 'detailed'));
  check(() => assert.equal(getReplyLengthPresetId('private:c3', st), 'default'));
  setReplyLengthPresetId('standard', { asGlobal: true, storage: st });
  check(() => assert.equal(getReplyLengthPresetId('private:c3', st), 'standard', 'unset conversation inherits global default'));
  check(() => assert.equal(getReplyLengthPresetId('private:c1', st), 'concise', 'per-conversation setting overrides global default'));
  check(() => assert.equal(resolveReplyLengthConfig('private:c1', { presetId: 'bogus', storage: st }).id, 'default'));

  // Reset global back to default for clean payload checks
  setReplyLengthPresetId('default', { asGlobal: true, storage: st });
  saveSoulPrefs({ stateCard: true, stateCardMode: 'compact', timeAware: false }, st);
  const ch = { id: 'c_len', qibanId: 'qb_len', name: '恩雅', prompt: '你是温柔细腻的伙伴。' };
  const conv = { id: 'private:c_len', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_len'], qibanStateCardEnabled: true };
  const userMsg = { id: 'ul_1', role: 'user', text: '今天工作有点累，陪我聊两句。', attachments: [], createdAt: 10_000, status: 'sent', meta: {} };
  const store = { version: 1, characters: [ch], conversations: [conv], messages: { [conv.id]: [userMsg] }, activeConversationId: conv.id };
  const dsProv = { id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' };
  const chatSet = { chatProviders: [dsProv], defaultChatProviderId: 'qiban-app', temperature: 0.8, stream: false };

  const payloads = [];
  const captureFetch = async (_u, init) => {
    payloads.push(JSON.parse(init.body));
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-pro', choices: [{ message: { content: '辛苦啦，过来歇一会儿吧。' } }] }) };
  };

  // Default: NO max_tokens, NO 【篇幅】
  setReplyLengthPresetId('default', { conversationId: conv.id, storage: st });
  await requestCharacterReply({ store, conversation: conv, character: ch, userText: userMsg.text, userMessage: userMsg, chatSettings: chatSet, searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, fetchImpl: captureFetch, storage: st });
  const defBody = payloads[0];
  check(() => assert.equal('max_tokens' in defBody, false, 'default preset omits max_tokens'));
  check(() => assert.ok(!defBody.messages.at(-1).content.includes('【篇幅】'), 'default preset omits length instruction'));

  // Concise / Standard / Detailed: messages[0] 100% byte-identical + exact max_tokens + tail instruction
  for (const [id, expectedTok, expectedChars] of [['concise', 900, '350 字'], ['standard', 1500, '600 字'], ['detailed', 2400, '1000 字']]) {
    setReplyLengthPresetId(id, { conversationId: conv.id, storage: st });
    await requestCharacterReply({ store, conversation: conv, character: ch, userText: userMsg.text, userMessage: userMsg, chatSettings: chatSet, searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, fetchImpl: captureFetch, storage: st });
    const b = payloads.at(-1);
    check(() => assert.equal(b.messages[0].content, defBody.messages[0].content, `${id} keeps messages[0] 100% byte-identical for KV-Cache`));
    check(() => assert.equal(b.max_tokens, expectedTok, `${id} sends max_tokens=${expectedTok}`));
    check(() => assert.ok(b.messages.at(-1).content.includes('【篇幅】') && b.messages.at(-1).content.includes(expectedChars), `${id} appends length anchor to dynamic tail`));
    check(() => assert.ok(b.messages.at(-1).content.indexOf('【状态卡】') < b.messages.at(-1).content.indexOf('【篇幅】'), `${id} places length anchor at end of dynamic tail`));
    check(() => assert.equal(getLastRequestSnapshot().params.max_tokens, expectedTok, `unmodified llm_request.js snapshot records max_tokens=${expectedTok}`));
  }

  // Tail-Saver mode STILL preserves 【篇幅】 anchor
  saveAdvancedSettings({ tailSaverEnabled: true }, st);
  setReplyLengthPresetId('concise', { conversationId: conv.id, storage: st });
  const saverMsgs = await buildPrivateMessages({
    conversation: conv, character: ch, history: [], userText: userMsg.text, userMessage: userMsg,
    searchMemory: async () => '【本机统一记忆召回】\n- ' + '长回忆片段。'.repeat(50),
    kbBuilder: () => '【智能知识库】\n- ' + '动态知识库长条目。'.repeat(80),
    stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, storage: st
  });
  check(() => assert.ok(saverMsgs.at(-1).content.includes('【篇幅】') && saverMsgs.at(-1).content.includes('350 字'), 'Tail-Saver preserves reply-length anchor'));

  // RPG mode: frozen epoch messages[0] untouched + max_tokens=900 + 【篇幅】 in RPG tail
  const rpgCamp = createCampaignFromPreset('intimate_sim');
  const rpgRes = createRpgCampaignSession({ appStore: { version: 1, characters: [ch], conversations: [], messages: {} }, campaign: rpgCamp, sourceChar: ch, storage: st });
  const rpgConv = rpgRes.conversation;
  const rpgMsgsDef = await buildPrivateMessages({ conversation: rpgConv, character: ch, history: [], userText: '轻声问她', searchMemory: null, storage: st });
  setReplyLengthPresetId('concise', { conversationId: rpgConv.id, storage: st });
  await requestCharacterReply({ store: rpgRes.appStore, conversation: rpgConv, character: ch, userText: '轻声问她', chatSettings: chatSet, searchMemory: null, fetchImpl: captureFetch, storage: st });
  const rpgBody = payloads.at(-1);
  check(() => assert.equal(rpgBody.messages[0].content, rpgMsgsDef[0].content, 'RPG messages[0] frozen epoch untouched by reply length preset'));
  check(() => assert.equal(rpgBody.max_tokens, 900));
  check(() => assert.ok(rpgBody.messages.at(-1).content.includes('<rpg_state>') && rpgBody.messages.at(-1).content.includes('【篇幅】')));

  // Assistant (office) mode: default untouched; concise attaches tail + max_tokens=900
  const offConv = { id: 'private:c_off', type: 'private', mode: 'assistant', title: '办公', memberIds: ['c_len'] };
  const offDef = await buildPrivateMessages({ conversation: offConv, character: ch, history: [], userText: '解释快排', storage: st });
  check(() => assert.equal(offDef.at(-1).content, '解释快排'));
  setReplyLengthPresetId('concise', { conversationId: offConv.id, storage: st });
  const offConcise = await buildPrivateMessages({ conversation: offConv, character: ch, history: [], userText: '解释快排', storage: st });
  check(() => { assert.equal(offConcise[0].content, offDef[0].content); assert.ok(offConcise.at(-1).content.includes('【篇幅】') && offConcise.at(-1).content.includes('350 字')); });

  // Continue reply honors max_tokens when thinking is disabled
  const contStore = saveAppStore(appendMessage(store, conv.id, { id: 'al_1', role: 'assistant', text: '前半段。', createdAt: 11_000, status: 'sent', meta: {} }), st);
  setReplyLengthPresetId('concise', { conversationId: conv.id, storage: st });
  await continuePrivateMessageReply({ store: contStore, conversation: conv, character: ch, chatSettings: chatSet, fetchImpl: captureFetch, storage: st });
  check(() => assert.equal(payloads.at(-1).max_tokens, 900, 'continuePrivateMessageReply forwards max_tokens safety valve when thinking is off'));

  // Phase 8I: Thinking mode auto-compatibility -> preserves 【篇幅】 tail anchor, skips tight max_tokens hard cap!
  for (const offVal of ['', 'disabled', 'none', 'off', 'OFF', 'Disabled']) {
    check(() => assert.equal(isThinkingEffortEnabled(offVal), false, `thinking off recognized: ${offVal}`));
    check(() => assert.equal(resolveEffectiveReplyMaxTokens('concise', { reasoningEffort: offVal }), 900));
    check(() => assert.equal(resolveEffectiveReplyMaxTokens('standard', { reasoningEffort: offVal }), 1500));
    check(() => assert.equal(resolveEffectiveReplyMaxTokens('detailed', { reasoningEffort: offVal }), 2400));
  }
  for (const onVal of ['low', 'medium', 'high', 'max']) {
    check(() => assert.equal(isThinkingEffortEnabled(onVal), true, `thinking on recognized: ${onVal}`));
    check(() => assert.equal(resolveEffectiveReplyMaxTokens('concise', { reasoningEffort: onVal }), 0));
    check(() => assert.equal(resolveEffectiveReplyMaxTokens('standard', { reasoningEffort: onVal }), 0));
    check(() => assert.equal(resolveEffectiveReplyMaxTokens('detailed', { reasoningEffort: onVal }), 0));
  }

  for (const [presetId, expectedChars, effort] of [['concise', '350 字', 'low'], ['standard', '600 字', 'high'], ['detailed', '1000 字', 'max']]) {
    setReplyLengthPresetId(presetId, { conversationId: conv.id, storage: st });
    await requestCharacterReply({
      store, conversation: conv, character: ch, userText: userMsg.text, userMessage: userMsg,
      chatSettings: { ...chatSet, reasoningEffort: effort }, searchMemory: null, kbBuilder: null,
      stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, fetchImpl: captureFetch, storage: st
    });
    const tb = payloads.at(-1);
    check(() => assert.equal('max_tokens' in tb, false, `thinking=${effort} skips tight max_tokens cap for ${presetId}`));
    check(() => assert.equal(tb.messages[0].content, defBody.messages[0].content, `thinking=${effort} preserves messages[0] byte-identically`));
    check(() => assert.ok(tb.messages.at(-1).content.includes('【篇幅】') && tb.messages.at(-1).content.includes(expectedChars), `thinking=${effort} still retains 【篇幅】 tail anchor for ${presetId}`));
  }

  // Thinking=none / off keeps exact 900/1500/2400 valve intact
  setReplyLengthPresetId('standard', { conversationId: conv.id, storage: st });
  await requestCharacterReply({
    store, conversation: conv, character: ch, userText: userMsg.text, userMessage: userMsg,
    chatSettings: { ...chatSet, reasoningEffort: 'none' }, searchMemory: null, kbBuilder: null,
    stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, fetchImpl: captureFetch, storage: st
  });
  check(() => assert.equal(payloads.at(-1).max_tokens, 1500, 'reasoningEffort=none preserves standard 1500 max_tokens valve'));

  // Continue reply with thinking enabled also skips tight max_tokens cap
  setReplyLengthPresetId('concise', { conversationId: conv.id, storage: st });
  await continuePrivateMessageReply({
    store: contStore, conversation: conv, character: ch,
    chatSettings: { ...chatSet, reasoningEffort: 'high' }, fetchImpl: captureFetch, storage: st
  });
  check(() => assert.equal('max_tokens' in payloads.at(-1), false, 'continuePrivateMessageReply skips tight max_tokens when thinking is on'));
}

// =========================================================================
// 3. >15K Flash -> Pro Cold-Switch Guardrail
// =========================================================================
{
  resetProColdSwitchMutes();
  const st = makeStorage();
  check(() => assert.equal(PRO_COLD_SWITCH_TOKEN_THRESHOLD, 15_000));
  check(() => assert.equal(isFlashModelName('deepseek-v4-flash'), true));
  check(() => assert.equal(isFlashModelName('deepseek-flash'), true));
  check(() => assert.equal(isFlashModelName('deepseek-chat'), true));
  check(() => assert.equal(isFlashModelName('gemini-2.5-flash'), true));
  check(() => assert.equal(isFlashModelName('deepseek-v4-pro'), false));
  check(() => assert.equal(isProModelName('deepseek-v4-pro'), true));
  check(() => assert.equal(isProModelName('deepseek-pro'), true));
  check(() => assert.equal(isProModelName('deepseek-v4-flash'), false));

  const flashProv = { id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-flash' };
  const proDefaultProv = { id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' };
  const flashSet = saveSettings({ chatProviders: [flashProv], defaultChatProviderId: 'qiban-app', stream: false }, st);
  const proCfg = saveProOverrideConfig({ providerId: 'qiban-app', modelId: 'deepseek-v4-pro' }, st);
  const convA = { id: 'private:flash_long', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c1'] };
  const convB = { id: 'private:flash_other', type: 'private', mode: 'companion', title: '芬妮', memberIds: ['c2'] };

  // 3A. < 15K Flash -> silent!
  const shortFlashMsgs = makeRichMessages(10, { charsPerMsg: 1200, assistantModel: 'deepseek-v4-flash' }); // ~10K
  const gShort = evaluateProColdSwitchGuard({ conversation: convA, messages: shortFlashMsgs, settings: flashSet, proConfig: proCfg, storage: st });
  check(() => { assert.ok(gShort.estimatedTokens < 15_000); assert.equal(gShort.shouldWarn, false); assert.equal(gShort.reason, 'below-threshold'); });

  // 3B. >= 15K (~28K) Flash -> warns with readable message!
  const longFlashMsgs = makeRichMessages(26, { charsPerMsg: 1300, assistantModel: 'deepseek-v4-flash' }); // ~28K
  const gLong = evaluateProColdSwitchGuard({ conversation: convA, messages: longFlashMsgs, settings: flashSet, proConfig: proCfg, storage: st });
  check(() => { assert.ok(gLong.estimatedTokens >= 15_000); assert.equal(gLong.shouldWarn, true); assert.equal(gLong.reason, 'cold-switch-flash-to-pro'); });
  check(() => assert.ok(gLong.message.includes('Flash 上下文') && gLong.message.includes('冷启动重算') && gLong.message.includes(gLong.tokenK), `readable warning: ${gLong.message}`));

  // 3C. Post-compression (uncompressed window shrunk below 15K) -> silent!
  const compStore = saveAppStore({ version: 1, characters: [], conversations: [convA], messages: { [convA.id]: longFlashMsgs }, activeConversationId: convA.id }, st);
  const afterSum = saveConversationSummary(compStore, convA.id, { summary: '前情简述。', upToId: 'm_20', updatedAt: Date.now() }, st);
  const gAfterSum = evaluateProColdSwitchGuard({ conversation: afterSum.conversations[0], messages: afterSum.messages[convA.id], settings: flashSet, proConfig: proCfg, storage: st });
  check(() => { assert.equal(gAfterSum.shouldWarn, false); assert.equal(gAfterSum.reason, 'below-threshold', 'post-compression small window stays silent'); });

  // 3D. Already chatting on Pro -> silent! (via meta.proOverride, meta.model, or default Pro provider)
  const lastProOverrideMsgs = [...longFlashMsgs.slice(0, -1), { ...longFlashMsgs.at(-1), meta: { model: 'deepseek-v4-pro', proOverride: true } }];
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: lastProOverrideMsgs, settings: flashSet, proConfig: proCfg, storage: st }).shouldWarn, false));
  const lastProModelMsgs = [...longFlashMsgs.slice(0, -1), { ...longFlashMsgs.at(-1), meta: { model: 'deepseek-v4-pro' } }];
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: lastProModelMsgs, settings: flashSet, proConfig: proCfg, storage: st }).reason, 'already-pro'));
  const noModelMetaMsgs = longFlashMsgs.map(m => ({ ...m, meta: {} }));
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: noModelMetaMsgs, settings: { ...flashSet, chatProviders: [proDefaultProv], model: 'deepseek-v4-pro' }, proConfig: proCfg, storage: st }).reason, 'already-pro'));
  // No meta.model + active default Flash -> falls back to active provider Flash -> warns!
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: noModelMetaMsgs, settings: flashSet, proConfig: proCfg, storage: st }).shouldWarn, true));

  // 3E. No prior assistant turn -> silent!
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: [{ id: 'u1', role: 'user', text: '长'.repeat(25_000), status: 'sent', meta: {} }], settings: flashSet, proConfig: proCfg, storage: st }).reason, 'no-prior-turn'));

  // 3F. Swipe awareness: active swipe is Pro -> silent; active swipe is Flash -> warns!
  const swipeLast = {
    ...longFlashMsgs.at(-1),
    meta: {
      model: 'deepseek-v4-pro', proOverride: true, swipeIndex: 1,
      swipes: [
        { text: 'flash版本', model: 'deepseek-v4-flash', createdAt: 1 },
        { text: 'pro版本', model: 'deepseek-v4-pro', proOverride: true, createdAt: 2 }
      ]
    }
  };
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: [...longFlashMsgs.slice(0, -1), swipeLast], settings: flashSet, proConfig: proCfg, storage: st }).shouldWarn, false));
  const swipeBackFlash = { ...swipeLast, meta: { ...swipeLast.meta, model: 'deepseek-v4-flash', proOverride: false, swipeIndex: 0 } };
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: [...longFlashMsgs.slice(0, -1), swipeBackFlash], settings: flashSet, proConfig: proCfg, storage: st }).shouldWarn, true));

  // 3G. Per-session mute isolates by conversation ID
  muteProColdSwitchForConversation(convA.id);
  check(() => { assert.equal(isProColdSwitchMuted(convA.id), true); assert.equal(isProColdSwitchMuted(convB.id), false); });
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: longFlashMsgs, settings: flashSet, proConfig: proCfg, storage: st }).reason, 'muted'));
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convB, messages: longFlashMsgs, settings: flashSet, proConfig: proCfg, storage: st }).shouldWarn, true, 'muting convA never silences convB'));
  clearProColdSwitchMute(convA.id);
  check(() => assert.equal(evaluateProColdSwitchGuard({ conversation: convA, messages: longFlashMsgs, settings: flashSet, proConfig: proCfg, storage: st }).shouldWarn, true));
  resetProColdSwitchMutes();
}

// =========================================================================
// 4. Static UI Wiring & Guardrail Contract Checks
// =========================================================================
{
  const html = await readFile(join(ROOT, 'chat-shell/index.html'), 'utf-8');
  const uiSet = await readFile(join(ROOT, 'chat-shell/js/ui_settings.js'), 'utf-8');
  const uiRow = await readFile(join(ROOT, 'chat-shell/js/ui_message_row.js'), 'utf-8');
  const uiAct = await readFile(join(ROOT, 'chat-shell/js/ui_message_actions.js'), 'utf-8');
  const uiMain = await readFile(join(ROOT, 'chat-shell/js/ui.js'), 'utf-8');
  const uiGuard = await readFile(join(ROOT, 'chat-shell/js/ui_pro_guard.js'), 'utf-8');
  check(() => assert.ok(html.includes('id="reply-len-seg"') && html.includes('data-reply-len="concise"') && html.includes('id="pro-guard-bar"'), 'index.html mounts reply-length segment & Pro guard bar'));
  check(() => assert.ok(uiSet.includes('id="set-autosum-lazy"') && uiSet.includes('id="set-autosum-soft"') && uiSet.includes('id="set-autosum-hard"') && uiSet.includes('id="set-autosum-idle"'), 'ui_settings.js exposes lazy cold-cache toggle & thresholds'));
  check(() => assert.ok(uiRow.includes("'pro-override'") && uiAct.includes("'pro-override'") && uiAct.includes('guardProSwitchOrRun'), 'message action bar wires pro-override with cold-switch guard'));
  check(() => assert.ok(uiMain.includes('maybeRunPreSendLazySummary') && uiMain.includes('轻量整理前情中…'), 'ui.js triggers pre-send lazy compression with light toast'));
  check(() => assert.ok(uiGuard.includes('pro-guard-mute-chk') && uiGuard.includes('muteProColdSwitchForConversation'), 'ui_pro_guard.js provides per-session mute checkbox'));
}

console.log(JSON.stringify({ longWindowGuardrailChecks: checks, passed: true, noNetwork: true }));
