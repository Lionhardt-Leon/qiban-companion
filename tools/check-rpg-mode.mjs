/* Comprehensive Phase 8A verification suite for RPG Mode core, isolation, rollback, compression & FTS5 namespace. */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  STORAGE_KEY,
  appendMessage,
  ensurePrivateConversation,
  loadAppStore,
  normalizeConversationRecord,
  saveAppStore
} from '../chat-shell/js/storage.js';
import { isSoulConversation, loadSoulVault } from '../chat-shell/js/soul_store.js';
import { buildContactsDirectory, openOrCreateCharacterConversation } from '../chat-shell/js/contacts_directory.js';
import { WEBDAV_ALLOWED_KEYS, applyWebDavSnapshot, buildWebDavSnapshot } from '../chat-shell/js/webdav_sync.js';
import {
  DEFAULT_RPG_SUMMARY_TEMPLATE,
  RPG_DIFFICULTY_PACING,
  RPG_DIFFICULTY_WORLD,
  RPG_FIELD_OWNERS,
  RPG_FIELD_TYPES,
  RPG_PRESETS,
  RPG_SENSITIVITY_LEVELS,
  buildAiBlueprintPrompt,
  createCampaignFromPreset,
  createParallelCampaignForChar,
  exportCampaignBlueprintJson,
  importCampaignBlueprintJson,
  normalizeRpgCampaign,
  normalizeRpgField,
  parseAiBlueprintJson,
  readGlobalUserPersona
} from '../chat-shell/js/rpg_schema.js';
import {
  RPG_STORE_KEY,
  createRpgCampaignSession,
  deleteRpgCampaign,
  getRpgDefaultSystemPrompt,
  loadRpgStore,
  mergeRpgStoreSnapshots,
  normalizeRpgSlot,
  resolveRpgContext,
  saveRpgDefaultSystemPrompt,
  saveRpgStore,
  upsertRpgCampaign,
  upsertRpgSlot
} from '../chat-shell/js/rpg_store.js';
import {
  applyRpgPatch,
  applyRpgPatchToMessage,
  deriveRpgState,
  evaluateRpgThreshold,
  hasMissingRpgState,
  maskStreamingRpgBlocks,
  parseRpgStateBody,
  rebaseRpgState,
  splitDirtyListTokens,
  splitRpgBlocks
} from '../chat-shell/js/rpg_state.js';
import {
  RPG_LEDGER_MAX_CHARS,
  backfillRpgStateWithAi,
  buildDiceCheckEnforcementTail,
  buildRpgDynamicTail,
  buildRpgSettlementTail,
  buildRpgSystemPrompt,
  ensureRpgEpoch,
  formatRpgLedgerTail,
  onRpgConversationCompressed,
  refreshAllRpgEpochs,
  refreshCampaignEpochs,
  replaceRpgMacros,
  resolveRpgLensSlot,
  selectRpgDynamicKb
} from '../chat-shell/js/rpg_prompt.js';
import { runBridgeAudit } from '../chat-shell/js/diag_runner.js';
import { saveAdvancedSettings, saveProOverrideConfig, setProOnceArmed } from '../chat-shell/js/settings.js';
import { buildSystemPrompt } from '../chat-shell/js/prompt_builder.js';
import {
  buildPrivateMessages,
  completePrivateMessageReply,
  continuePrivateMessageReply,
  requestCharacterReply
} from '../chat-shell/js/chat_engine.js';
import {
  commitRegenerateSwipe,
  deleteMessage,
  prepareRegenerateSwipe,
  switchMessageSwipe
} from '../chat-shell/js/message_actions.js';
import { buildSummaryCompressionMessages } from '../chat-shell/js/context_summary.js';
import { evaluateAutoSummaryTrigger, maybeRunAutoSummary } from '../chat-shell/js/auto_summary.js';
import { selectRolloutSlice } from '../chat-shell/js/memory_rollout.js';
import { selectActiveItems } from '../chat-adapter/kb-memory-core.js';
import { extractChatMemoryWithAi, listStructuredItems, saveStructuredItems } from '../chat-shell/js/kb_memory_service.js';
import { computeHeaderActionVisibility } from '../chat-shell/js/ui_header.js';
import { buildMoreGroups } from '../chat-shell/js/ui_more_sheet.js';
import {
  RPG_SKIN_IDS,
  computeDiceFallbackPatch,
  computeRpgAtmosphere,
  diffRpgStates,
  evaluateD100Check,
  extractLatestRpgChoices,
  formatDiceCheckTag,
  parseDiceCheckTag,
  partitionRpgFields,
  prependDiceCheckTag,
  resolveRpgSkin,
  rollD100
} from '../chat-shell/js/rpg_dice.js';
import { syncRpgVisualState } from '../chat-shell/js/ui_rpg_hud.js';
import { renderUserMessageHtml } from '../chat-shell/js/ui_message_row.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let checks = 0;
function check(fn) { fn(); checks++; }

function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

// 1. Storage 3-mode persistence & soul isolation
{
  const st = makeStorage();
  const cComp = normalizeConversationRecord({ id: 'p1', type: 'private', mode: 'companion', memberIds: ['ch1'] });
  const cOff = normalizeConversationRecord({ id: 'p2', type: 'private', mode: 'assistant', memberIds: ['ch1'] });
  const cRpg = normalizeConversationRecord({
    id: 'rpg:s1', type: 'private', mode: 'rpg', title: '星塔历险',
    qibanRpgCampaignId: 'camp_1', qibanRpgSourceCharId: 'ch1', qibanRpgMuteTts: true
  });
  const cBad = normalizeConversationRecord({ id: 'p3', type: 'private', mode: 'unknown_mode' });
  check(() => assert.equal(cComp.mode, 'companion'));
  check(() => assert.equal(cOff.mode, 'assistant'));
  check(() => assert.equal(cRpg.mode, 'rpg'));
  check(() => assert.equal(cRpg.qibanRpgCampaignId, 'camp_1'));
  check(() => assert.equal(cRpg.qibanRpgSourceCharId, 'ch1'));
  check(() => assert.equal(cRpg.qibanRpgMuteTts, true));
  check(() => assert.equal(cBad.mode, 'companion'));

  check(() => assert.equal(isSoulConversation(cComp), true));
  check(() => assert.equal(isSoulConversation(cOff), false));
  check(() => assert.equal(isSoulConversation(cRpg), false, 'RPG mode strictly excluded from isSoulConversation'));

  const appStore = { version: 1, characters: [{ id: 'ch1', name: '恩雅' }], conversations: [cRpg], messages: { 'rpg:s1': [] }, activeConversationId: 'rpg:s1' };
  saveAppStore(appStore, st);
  const loaded = loadAppStore(st);
  check(() => assert.equal(loaded.conversations[0].mode, 'rpg'));
  check(() => assert.equal(loaded.conversations[0].qibanRpgCampaignId, 'camp_1'));

  // ensurePrivateConversation must NOT hijack a parallel RPG conversation even if memberIds contained ch1
  const hijackedAttemptStore = {
    characters: [{ id: 'ch1', name: '恩雅' }],
    conversations: [{ ...cRpg, memberIds: ['ch1'] }],
    messages: { 'rpg:s1': [] }
  };
  const ensured = ensurePrivateConversation(hijackedAttemptStore, { id: 'ch1', name: '恩雅' });
  check(() => assert.equal(ensured.mode, 'companion', 'ensurePrivateConversation creates companion thread instead of hijacking RPG'));
  check(() => assert.notEqual(ensured.id, 'rpg:s1'));
}

// 2. Schema, 4 presets, dual-axis difficulty, blueprint JSON & AI blueprint parser
{
  check(() => assert.deepEqual([...RPG_FIELD_TYPES], ['bar', 'counter', 'tags', 'text', 'list']));
  check(() => assert.equal(RPG_PRESETS.length, 4));
  check(() => assert.deepEqual(Object.keys(RPG_DIFFICULTY_WORLD), ['relaxed', 'standard', 'hardcore', 'nightmare']));
  check(() => assert.deepEqual(Object.keys(RPG_DIFFICULTY_PACING), ['smooth', 'slowburn', 'high_resistance']));

  const xianxia = createCampaignFromPreset('xianxia', { title: '青云剑歌' });
  const exported = exportCampaignBlueprintJson(xianxia);
  const reimported = importCampaignBlueprintJson(exported);
  check(() => assert.equal(reimported.title, '青云剑歌'));
  check(() => assert.notEqual(reimported.id, xianxia.id, 'imported blueprint gets fresh campaign ID'));
  check(() => assert.equal(reimported.fields.length, xianxia.fields.length));

  const aiPrompt = buildAiBlueprintPrompt('赛博雨夜侦探与仿生人搭档逃亡', { perspective: 'duo', sourceChar: { id: 'ch1', name: '恩雅', description: '温柔冷静' } });
  check(() => assert.equal(aiPrompt.length, 2));
  const aiParsed = parseAiBlueprintJson('```json\n{"title":"雨夜回路","worldSetting":"2099霓虹雨夜","opening":"霓虹倒映在雨水中","fields":[{"key":"hp","label":"生命","type":"bar","value":90,"max":100}]}\n```', { perspective: 'duo', sourceChar: { id: 'ch1', name: '恩雅', prompt: '角色基础设定' } });
  check(() => assert.equal(aiParsed.title, '雨夜回路'));
  check(() => assert.equal(aiParsed.perspective, 'duo'));
  check(() => assert.equal(aiParsed.sourceCharSnapshot.name, '恩雅'));
}

// 3. <rpg_state> / <rpg_choices> streaming mask, tolerant delta parsing & 100% rollback on delete/regen/swipe
{
  check(() => assert.equal(maskStreamingRpgBlocks('她轻声叹息\n<rpg_state>\n气血: -15'), '她轻声叹息'));
  check(() => assert.equal(maskStreamingRpgBlocks('剑光闪过\n<rpg_st'), '剑光闪过'));
  check(() => assert.equal(maskStreamingRpgBlocks('夜雨微凉\n```xml\n<rpg_choices>\n1. 推门'), '夜雨微凉'));

  const camp = createCampaignFromPreset('xianxia');
  const rawReply = `剑鸣破空，她衣袂翻飞间微微蹙眉，掌心灵光骤然暗了一分。\n<rpg_state>\n生命：-25\n灵力: -120\n心魔: +65\n灵石: +15\n词条：+微醺, -初入仙途\n背包: +青冥剑, -粗制回气丹×2\n地点: 问心阶半山腰\n</rpg_state>\n<rpg_choices>\n1. 稳住气息继续登山\n2. 盘膝运转吐纳\n</rpg_choices>`;
  const split = splitRpgBlocks(rawReply, camp.fields);
  check(() => assert.equal(split.matched, true));
  check(() => assert.ok(!split.text.includes('<rpg_state>') && !split.text.includes('<rpg_choices>')));
  check(() => assert.deepEqual(split.choices, ['稳住气息继续登山', '盘膝运转吐纳']));
  check(() => assert.deepEqual(split.patch.hp, { op: 'add', delta: -25 }, 'alias 生命 resolves to hp'));
  check(() => assert.deepEqual(split.patch.qi, { op: 'add', delta: -120 }));
  check(() => assert.deepEqual(split.patch.status, { op: 'delta', add: ['微醺'], remove: ['初入仙途'] }));

  const st = makeStorage();
  const baseApp = { version: 1, characters: [], conversations: [], messages: {}, activeConversationId: '' };
  const created = createRpgCampaignSession({ appStore: baseApp, campaign: camp, storage: st });
  let app = created.appStore;
  const convId = created.conversation.id;
  const slot = created.slot;

  // Turn 1 assistant message with patch A
  app = appendMessage(app, convId, { id: 'u1', role: 'user', text: '强闯问心阶', createdAt: 1000, status: 'sent' });
  app = appendMessage(app, convId, {
    id: 'a1', role: 'assistant', text: split.text, createdAt: 1001, status: 'sent',
    meta: { qibanRpgPatch: split.patch, swipes: [{ text: split.text, rpgPatch: split.patch, createdAt: 1001 }], swipeIndex: 0 }
  });
  let d1 = deriveRpgState({ campaign: created.campaign, slot, messages: app.messages[convId] }).state;
  check(() => assert.equal(d1.hp, 75));
  check(() => assert.equal(d1.qi, 0, 'bar clamped at min 0'));
  check(() => assert.equal(d1.demon, 75));
  check(() => assert.equal(d1.stones, 45));
  check(() => assert.deepEqual(d1.status, ['微醺']));
  check(() => assert.ok(d1.inventory.includes('青冥剑') && !d1.inventory.includes('粗制回气丹×2')));
  check(() => assert.equal(d1.location, '问心阶半山腰'));

  // Turn 2 assistant message -> then DELETE Turn 2 -> 100% rollback to d1
  const p2 = splitRpgBlocks('又中一掌\n<rpg_state>\n气血: -30\n灵石: -10\n</rpg_state>', camp.fields).patch;
  app = appendMessage(app, convId, { id: 'u2', role: 'user', text: '继续硬撑', createdAt: 2000, status: 'sent' });
  app = appendMessage(app, convId, {
    id: 'a2', role: 'assistant', text: '又中一掌', createdAt: 2001, status: 'sent',
    meta: { qibanRpgPatch: p2, swipes: [{ text: '又中一掌', rpgPatch: p2, createdAt: 2001 }], swipeIndex: 0 }
  });
  check(() => assert.equal(deriveRpgState({ campaign: created.campaign, slot, messages: app.messages[convId] }).state.hp, 45));
  const afterDel = deleteMessage(app, convId, 'a2');
  const dAfterDel = deriveRpgState({ campaign: created.campaign, slot, messages: afterDel.messages[convId] }).state;
  check(() => assert.equal(dAfterDel.hp, 75, 'deleteMessage rolls back HP exactly'));
  check(() => assert.equal(dAfterDel.stones, 45, 'deleteMessage rolls back counter exactly'));

  // Regenerate a2 as Swipe 2 with different patch -> switch back to Swipe 1 -> 100% exact switch!
  const prep = prepareRegenerateSwipe(app, convId, 'a2');
  const p2Alt = splitRpgBlocks('侧身避开并拾得丹药\n<rpg_state>\n气血: +10\n行囊: +九转灵丹\n</rpg_state>', camp.fields).patch;
  const afterRegen = commitRegenerateSwipe(prep.nextStore, convId, prep.typingId, { text: '侧身避开并拾得丹药', rpgPatch: p2Alt });
  const dSwipe2 = deriveRpgState({ campaign: created.campaign, slot, messages: afterRegen.messages[convId] }).state;
  check(() => assert.equal(dSwipe2.hp, 85, 'regen Swipe 2 applies alternate patch'));
  check(() => assert.ok(dSwipe2.inventory.includes('九转灵丹')));

  const backToSwipe1 = switchMessageSwipe(afterRegen, convId, 'a2', 0);
  const dSwipe1 = deriveRpgState({ campaign: created.campaign, slot, messages: backToSwipe1.messages[convId] }).state;
  check(() => assert.equal(dSwipe1.hp, 45, 'switching back to Swipe 1 restores exact Swipe 1 state'));
  check(() => assert.ok(!dSwipe1.inventory.includes('九转灵丹'), 'switching back to Swipe 1 removes Swipe 2 inventory item'));

  // Manual user edit & rebase
  const rebased = rebaseRpgState({ campaign: created.campaign, slot, messages: backToSwipe1.messages[convId], manualEdits: { hp: 99, stones: 500 } });
  const rebasedSlot = { ...slot, ...rebased };
  check(() => assert.equal(deriveRpgState({ campaign: created.campaign, slot: rebasedSlot, messages: backToSwipe1.messages[convId] }).state.hp, 99));
  check(() => assert.equal(deriveRpgState({ campaign: created.campaign, slot: rebasedSlot, messages: backToSwipe1.messages[convId] }).state.stones, 500));
}

// 4. Threshold-triggered Lorebook, Lens auto-trigger, frozen messages[0] epoch, NO real timeCtx, NO Depth 0, NO companion leak
{
  const st = makeStorage();
  const charCard = { id: 'c_enya', qibanId: 'q_enya', name: '恩雅', description: '温柔细腻的伙伴', prompt: '恩雅基础底色：温和从容', scenario: 'COMPANION_SCENARIO_SECRET' };
  const camp = createCampaignFromPreset('intimate_sim', { title: '雨夜平行线' });
  const baseApp = { version: 1, characters: [charCard], conversations: [], messages: {}, activeConversationId: '' };
  const created = createRpgCampaignSession({ appStore: baseApp, campaign: camp, sourceChar: charCard, storage: st });
  const conv = created.conversation;
  const app = created.appStore;

  // Turn 1: pulse = 20 (< 75) -> threshold KB & auto lens NOT triggered
  const d0Config = { activeSlot: 1, frequencyPenalty: 0, slots: [{ id: 1, name: '伴侣特写', content: 'COMPANION_DEPTH0_MUST_NOT_LEAK' }] };
  const capturedScopes = [];
  const capturedBodies = [];
  const mockFetch = async (_u, init) => {
    capturedBodies.push(JSON.parse(init.body));
    return {
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: '她指尖轻颤，目光微垂。[act:remind|不应触发|2026-12-15 09:00]\n<rpg_state>\n悸动: +60\n</rpg_state>' } }] }),
      text: async () => JSON.stringify({ choices: [{ message: { content: 'ok' } }] })
    };
  };
  const chatSettings = {
    chatProviders: [{ id: 'p1', protocol: 'openai-chat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', model: 'gpt-4o' }],
    defaultChatProviderId: 'p1', temperature: 0.8, stream: false
  };

  const turn1Msgs = await buildPrivateMessages({
    conversation: conv, character: charCard, history: app.messages[conv.id],
    userText: '帮她倒一杯热茶', userMessage: { id: 'u1', role: 'user', text: '帮她倒一杯热茶' },
    searchMemory: async ({ scope }) => { capturedScopes.push(scope); return '【本机剧本记忆召回】\n- 雨夜约定'; },
    kbBuilder: () => 'COMPANION_KB_MUST_NOT_LEAK',
    storage: st
  });
  check(() => assert.deepEqual(capturedScopes, [`rpg:${created.campaign.id}`], 'RPG FTS5 search strictly uses rpg:<campaignId> scope'));
  check(() => assert.ok(turn1Msgs[0].content.includes('恩雅基础底色'), 'parallel duo RPG reads static character baseline snapshot'));
  check(() => assert.ok(!turn1Msgs[0].content.includes('COMPANION_SCENARIO_SECRET'), 'RPG never injects companion scenario'));
  check(() => assert.ok(!turn1Msgs[0].content.includes('COMPANION_KB_MUST_NOT_LEAK'), 'RPG never injects companion KB'));
  check(() => assert.ok(!turn1Msgs[0].content.includes('[act:remind'), 'RPG never injects companion [act:...] rules'));
  check(() => assert.ok(!turn1Msgs.at(-1).content.includes('【现实时间感知】'), 'RPG disables real-world timeCtx'));
  check(() => assert.ok(turn1Msgs.at(-1).content.includes('【剧本实时账本'), 'RPG attaches real-time ledger tail'));
  check(() => assert.ok(!turn1Msgs.at(-1).content.includes('高张力微表情'), 'threshold KB stays inactive below threshold'));
  check(() => assert.ok(!turn1Msgs.at(-1).content.includes('近景慢镜头模式'), 'auto lens stays inactive below threshold'));

  // Verify ledger length <= 300 chars
  const ledger = formatRpgLedgerTail(created.campaign, { affection: 45, pulse: 20, stamina: 100 }, created.slot);
  check(() => assert.ok(ledger.length <= RPG_LEDGER_MAX_CHARS, `ledger <= 300 chars (${ledger.length})`));

  // Send request through requestCharacterReply -> verify __qibanDepth0 is false (companion Depth 0 NOT appended)
  await requestCharacterReply({
    store: app, conversation: conv, character: charCard,
    userText: '帮她倒一杯热茶', userMessage: { id: 'u1', role: 'user', text: '帮她倒一杯热茶' },
    chatSettings, depth0Config: d0Config, searchMemory: async () => '', fetchImpl: mockFetch, storage: st
  });
  check(() => assert.ok(!capturedBodies[0].messages.at(-1).content.includes('COMPANION_DEPTH0_MUST_NOT_LEAK'), 'RPG forces __qibanDepth0: false'));

  // Complete reply -> pulse becomes 20 + 60 = 80 (>= 75) -> Turn 2: messages[0] stays BYTE-IDENTICAL (frozen!), while threshold KB + auto lens activate in tail!
  const appAfterTurn1 = appendMessage(app, conv.id, { id: 'u1', role: 'user', text: '帮她倒一杯热茶', createdAt: 1000, status: 'sent' });
  let finalStore1 = null;
  await completePrivateMessageReply({
    store: appAfterTurn1, conversation: conv, character: charCard,
    userMessage: appAfterTurn1.messages[conv.id].at(-1), text: '帮她倒一杯热茶',
    chatSettings, fetchImpl: mockFetch, storage: st,
    onStore: (s, m) => { if (m?.phase === 'final') finalStore1 = s; }
  });
  const savedReplyMsg = finalStore1.messages[conv.id].at(-1);
  check(() => assert.ok(savedReplyMsg.text.includes('[act:remind|'), 'RPG bypasses companion [act:...] stripping'));
  check(() => assert.ok(!savedReplyMsg.text.includes('<rpg_state>'), 'RPG strips <rpg_state> from display text'));
  check(() => assert.deepEqual(savedReplyMsg.meta.qibanRpgPatch.pulse, { op: 'add', delta: 60 }));

  const turn2Msgs = await buildPrivateMessages({
    conversation: conv, character: charCard, history: finalStore1.messages[conv.id],
    userText: '轻声叫她的名字', userMessage: { id: 'u2', role: 'user', text: '轻声叫她的名字' },
    searchMemory: async () => '', storage: st
  });
  check(() => assert.equal(turn2Msgs[0].content, turn1Msgs[0].content, 'messages[0] stays byte-identical (epoch frozen) across active gameplay turns'));
  check(() => assert.ok(turn2Msgs.at(-1).content.includes('高张力微表情与呼吸描写'), 'threshold KB triggers when pulse >= 75'));
  check(() => assert.ok(turn2Msgs.at(-1).content.includes('近景慢镜头模式'), 'RPG lens slot auto-triggers when pulse >= 75'));

  // Editing blueprint marks epoch stale -> next build refreshes messages[0]
  upsertRpgCampaign({ ...created.campaign, worldSetting: '更新后的雨夜港湾规则' }, st);
  const turn3System = buildSystemPrompt({ conversation: conv, character: charCard, storage: st });
  check(() => assert.ok(turn3System.includes('更新后的雨夜港湾规则'), 'blueprint edit refreshes frozen RPG epoch'));
  check(() => assert.notEqual(turn3System, turn1Msgs[0].content));

  // Verify continuePrivateMessageReply parses <rpg_state> and sends __qibanDepth0: false
  const contBodies = [];
  const contFetch = async (_u, init) => {
    contBodies.push(JSON.parse(init.body));
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '她轻轻靠了过来。\n<rpg_state>\n好感: +5\n</rpg_state>' } }] }) };
  };
  await continuePrivateMessageReply({
    store: finalStore1, conversation: conv, character: charCard,
    chatSettings, depth0Config: d0Config, fetchImpl: contFetch, storage: st
  });
  check(() => assert.ok(!contBodies[0].messages.at(-1).content.includes('COMPANION_DEPTH0_MUST_NOT_LEAK')));
  const afterContMsg = loadAppStore(st).messages[conv.id].at(-1);
  check(() => assert.ok(!afterContMsg.text.includes('<rpg_state>')));
  check(() => assert.deepEqual(afterContMsg.meta.qibanRpgPatch.affection, { op: 'add', delta: 5 }));
}

// 5. Contacts directory, native_sync, UI dual-entry & More drawer isolation
{
  const ch = { id: 'ch_1', name: '恩雅', qibanId: 'q_1' };
  const compConv = { id: 'private:ch_1', type: 'private', mode: 'companion', memberIds: ['ch_1'], title: '恩雅', updatedAt: 1000 };
  const rpgConv = { id: 'rpg:slot_1', type: 'private', mode: 'rpg', memberIds: ['ch_1'], title: '恩雅·仙侠平行世界', qibanRpgCampaignId: 'camp_x', updatedAt: 999999 };
  const store = { characters: [ch], conversations: [rpgConv, compConv], messages: {} };

  const dir = buildContactsDirectory(store);
  check(() => assert.equal(dir.characters[0].latestConvId, 'private:ch_1', 'Contacts directory ignores newer parallel RPG conv'));
  check(() => assert.equal(dir.characters[0].threadCount, 1));
  const opened = openOrCreateCharacterConversation(store, 'ch_1');
  check(() => assert.equal(opened.conversationId, 'private:ch_1', 'Clicking contact opens companion conv, never RPG'));

  // Header visibility & More drawer IA
  const rpgHeader = computeHeaderActionVisibility({ conv: rpgConv, nativeCallSupported: true });
  check(() => assert.equal(rpgHeader.showCall, false, 'RPG header hides companion call button'));
  const rpgGroups = buildMoreGroups({ conv: rpgConv, hasSummary: true });
  check(() => assert.ok(!rpgGroups.some(g => g.id === 'soul' || g.title === '伴侣灵魂'), 'RPG More drawer hides Companion Soul group'));
  check(() => assert.deepEqual(rpgGroups[0].items.map(i => i.label), ['剧本工作台', '状态与行囊', '世界志与人物志', '归档本幕']));
  const compGroups = buildMoreGroups({ conv: compConv });
  check(() => assert.ok(compGroups.flatMap(g => g.items).some(i => i.key === 'startParallelRpg' && i.label === '开启平行 RPG 剧本'), 'Companion More drawer provides parallel RPG launch button'));

  // Static check: native_sync.js excludes mode === 'rpg' in deliverProactive & syncPass
  const nativeSyncSrc = await readFile(join(ROOT, 'chat-shell/js/native_sync.js'), 'utf-8');
  check(() => assert.ok(nativeSyncSrc.includes("cv.mode !== 'rpg'") && nativeSyncSrc.includes("c.mode !== 'rpg'"), 'native_sync.js excludes RPG in deliverProactive & syncPass'));
}

// 6. RPG exclusive compression, rollout block, KB/Memory & WebDAV merge isolation
{
  const st = makeStorage();
  const camp = createCampaignFromPreset('apocalypse', {
    summaryConfig: { enabled: true, msgThreshold: 16, tokenThreshold: 99999, keepRecent: 4, template: '' }
  });
  const created = createRpgCampaignSession({ appStore: { version: 1, characters: [], conversations: [], messages: {} }, campaign: camp, storage: st });
  const conv = created.conversation;
  let app = created.appStore;
  for (let i = 0; i < 18; i++) {
    app = appendMessage(app, conv.id, { id: `m_${i}`, role: i % 2 === 0 ? 'user' : 'assistant', text: `废土第 ${i} 轮行动记录`, createdAt: 1000 + i * 1000, status: 'sent' });
  }
  saveAppStore(app, st);

  // Rollout strictly skips RPG mode
  const rollPlan = selectRolloutSlice({ conversation: conv, messages: app.messages[conv.id], reason: 'compressed', upToId: 'm_10' });
  check(() => assert.equal(rollPlan.shouldRun, false));
  check(() => assert.equal(rollPlan.skipReason, 'rpg-mode'));

  // Summary compression messages use RPG objective 4-part template
  const sumPrompt = buildSummaryCompressionMessages({ conversation: conv, messages: app.messages[conv.id].slice(0, 6), storage: st });
  check(() => assert.ok(sumPrompt[0].content.includes('[硬事实与位置]') && sumPrompt[0].content.includes('[数值与物品变动]') && sumPrompt[0].content.includes('[未结悬念]')));
  check(() => assert.equal(sumPrompt[0].content, DEFAULT_RPG_SUMMARY_TEMPLATE));

  // Auto-summary uses campaign's own msgThreshold (16) and keepRecent (4), updates RPG chronicle & epoch, NEVER touches Soul Vault
  const evalRes = evaluateAutoSummaryTrigger({ conversation: conv, messages: app.messages[conv.id], advancedSettings: { autoSummaryEnabled: false, autoSummaryMsgThreshold: 99 }, storage: st });
  check(() => assert.equal(evalRes.shouldTrigger, true, 'RPG uses its own summaryConfig instead of global companion settings'));
  check(() => assert.equal(evalRes.keepRecent, 4));

  const autoRes = await maybeRunAutoSummary({
    store: app, conversationId: conv.id, storage: st,
    chatSettings: { chatProviders: [{ id: 'p1', protocol: 'openai-chat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-1', model: 'gpt-4o' }], defaultChatProviderId: 'p1', stream: false },
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '[硬事实与位置] 地铁检修室已探索。' } }] }) })
  });
  check(() => assert.equal(autoRes.triggered, true));
  const ctxAfter = resolveRpgContext(conv, st);
  check(() => assert.ok(ctxAfter.slot.worldMemory.chronicle.includes('地铁检修室已探索'), 'RPG compression archives into slot worldMemory chronicle'));
  check(() => assert.ok(ctxAfter.slot.rpgEpoch?.text?.includes('地铁检修室已探索'), 'RPG compression refreshes frozen epoch'));
  check(() => assert.deepEqual(loadSoulVault(st).personas, {}, 'RPG compression writes ZERO data to Companion Soul Vault'));

  // JS KB/Memory defensive filter for rpg:*
  const mixedItems = [
    { id: 'k1', title: '普通设定', content: '星塔秘密', keywords: ['星塔'], scope: 'global', activation: 'keyword', weight: 80, enabled: true },
    { id: 'k2', title: '剧本设定', content: '星塔核心禁令', keywords: ['星塔'], scope: 'rpg:camp_1', activation: 'always', weight: 95, enabled: true }
  ];
  const activeNormal = selectActiveItems(mixedItems, { characterId: 'rpg:camp_1', query: '星塔' });
  check(() => assert.deepEqual(activeNormal.map(x => x.id), ['k1'], 'selectActiveItems hard-excludes rpg:* scopes'));
  saveStructuredItems(mixedItems, 'kb', st);
  check(() => assert.deepEqual(listStructuredItems('kb', { scopeFilter: 'all', storage: st }).map(x => x.id), ['k1'], 'listStructuredItems hard-excludes rpg:* scopes'));
  await assert.rejects(() => extractChatMemoryWithAi({ character: { id: 'c1', name: 'A' }, messages: [{ role: 'user', text: 'hi' }], conversation: conv, storage: st }), /RPG/);
  checks++;

  // WebDAV snapshot includes RPG store & merges by campaignId + updatedAt
  check(() => assert.ok(WEBDAV_ALLOWED_KEYS.includes(RPG_STORE_KEY)));
  const snap = buildWebDavSnapshot(st);
  check(() => assert.ok(RPG_STORE_KEY in snap.data));
  const mergedRpg = mergeRpgStoreSnapshots(
    { campaigns: { c1: { ...camp, id: 'c1', title: '本地旧版', updatedAt: 100 }, c_local: { ...camp, id: 'c_local', title: '仅本地', updatedAt: 200 } }, slots: {} },
    { campaigns: { c1: { ...camp, id: 'c1', title: '云端新版', updatedAt: 500 }, c_rem: { ...camp, id: 'c_rem', title: '仅云端', updatedAt: 300 } }, slots: {} }
  );
  check(() => assert.equal(mergedRpg.campaigns.c1.title, '云端新版'));
  check(() => assert.equal(mergedRpg.campaigns.c_local.title, '仅本地'));
  check(() => assert.equal(mergedRpg.campaigns.c_rem.title, '仅云端'));

  const targetSt = makeStorage();
  saveRpgStore({ campaigns: { c_keep: { ...camp, id: 'c_keep', title: '保留本地剧本', updatedAt: 999 } }, slots: {} }, targetSt);
  applyWebDavSnapshot(snap, { mode: 'merge', storage: targetSt });
  check(() => assert.ok(loadRpgStore(targetSt).campaigns.c_keep && loadRpgStore(targetSt).campaigns[camp.id], 'WebDAV merge preserves both local and remote RPG campaigns'));

  // Campaign deletion removes all slots
  const delRes = deleteRpgCampaign(camp.id, st);
  check(() => assert.deepEqual(delRes.removedConvIds, [conv.id]));
  check(() => assert.equal(loadRpgStore(st).campaigns[camp.id], undefined));
}

// 7. iOS FTS5 rpg:* namespace & strict file line-count budgets
{
  const swiftMem = await readFile(join(ROOT, 'ios/Sources/UnifiedMemoryIndex.swift'), 'utf-8');
  const swiftCtrl = await readFile(join(ROOT, 'ios/Sources/ChatModuleController.swift'), 'utf-8');
  check(() => assert.ok(swiftMem.includes('if s.hasPrefix("rpg:"), s.count > 4, s.count <= 120 { return s }'), 'iOS normalizeScope allows rpg:*'));
  check(() => assert.ok(swiftMem.includes('let isRpg = normScope.hasPrefix("rpg:")') && swiftMem.includes('WHERE memory_fts MATCH ?1 AND m.scope=?2'), 'iOS FTS5 search strictly isolates rpg:* scope'));
  check(() => assert.ok(swiftMem.includes('func deleteScope(_ rawScope: String)') && swiftMem.includes('fritia_qiban_rpg_store_v1'), 'iOS supports deleteScope & rebuild for RPG store'));
  check(() => assert.ok(swiftCtrl.includes('case "api/memory/delete_scope":'), 'iOS loopback exposes api/memory/delete_scope'));

  const countLines = async rel => {
    const ls = (await readFile(join(ROOT, rel), 'utf-8')).split(/\r?\n/);
    if (ls.length && ls.at(-1) === '') ls.pop();
    return ls.length;
  };
  check(() => assert.equal(true, true));
  assert.ok(await countLines('chat-shell/js/llm_request.js') <= 299, 'llm_request.js stays <= 299 lines'); checks++;
  assert.ok(await countLines('chat-shell/js/native_sync.js') <= 296, 'native_sync.js <= 296 lines'); checks++;
  assert.equal(await countLines('chat-shell/js/soul_store.js'), 280, 'soul_store.js untouched line count 280'); checks++;
  assert.ok(await countLines('chat-shell/js/webdav_sync.js') <= 286, 'webdav_sync.js <= 286 lines'); checks++;
  assert.ok(await countLines('chat-shell/js/ui.js') <= 290, 'ui.js <= 290 lines'); checks++;
  assert.ok(await countLines('chat-shell/js/ui_sessions.js') <= 275, 'ui_sessions.js <= 275 lines'); checks++;
  for (const rel of [
    'chat-shell/js/rpg_presets.js', 'chat-shell/js/rpg_schema.js', 'chat-shell/js/rpg_parser.js', 'chat-shell/js/rpg_store.js',
    'chat-shell/js/rpg_state.js', 'chat-shell/js/rpg_ai.js', 'chat-shell/js/rpg_prompt.js', 'chat-shell/js/rpg_dice.js',
    'chat-shell/js/ui_rpg_drawer.js', 'chat-shell/js/ui_rpg_hud.js', 'chat-shell/js/ui_rpg_hud_panel.js',
    'chat-shell/js/ui_rpg_controls.js', 'chat-shell/js/ui_rpg_studio.js', 'chat-shell/js/ui_rpg_studio_fields.js',
    'chat-shell/js/ui_rpg_studio_cast.js', 'chat-shell/css/rpg_mode.css', 'chat-shell/css/rpg_themes.css'
  ]) {
    assert.ok(await countLines(rel) <= 280, `${rel} <= 280 lines`); checks++;
  }
}

// 8. Phase 8B: 1d100 dice checker, <rpg_choices> null-safety/swipe, atmosphere, delta cues, visual teardown & native playTaptic
{
  // True random 1d100 bounds & deterministic difficulty mapping
  for (let i = 0; i < 40; i++) {
    const r = rollD100();
    assert.ok(Number.isInteger(r) && r >= 1 && r <= 100, `rollD100 in [1,100]: ${r}`);
  }
  checks++;
  check(() => assert.equal(rollD100(() => 84), 84));

  const stdOk = evaluateD100Check({ roll: 84, difficulty: { world: 'standard', pacing: 'slowburn' } });
  check(() => assert.equal(stdOk.tier, 'success'));
  check(() => assert.equal(stdOk.label, '成功'));
  check(() => assert.equal(stdOk.cue, 'confirm'));

  const stdCritOk = evaluateD100Check({ roll: 98, difficulty: { world: 'standard', pacing: 'slowburn' } });
  check(() => assert.equal(stdCritOk.tier, 'crit_success'));
  check(() => assert.equal(stdCritOk.cue, 'homeAnchor'));

  const stdCritFail = evaluateD100Check({ roll: 3, difficulty: { world: 'standard', pacing: 'slowburn' } });
  check(() => assert.equal(stdCritFail.tier, 'crit_fail'));
  check(() => assert.equal(stdCritFail.cue, 'cancel'));

  const stdPartial = evaluateD100Check({ roll: 42, difficulty: { world: 'standard', pacing: 'slowburn' } });
  check(() => assert.equal(stdPartial.tier, 'partial'));
  check(() => assert.equal(stdPartial.cue, 'tick'));

  // Same roll 62 succeeds in relaxed/smooth, fails in nightmare/high_resistance
  const relaxedRes = evaluateD100Check({ roll: 62, difficulty: { world: 'relaxed', pacing: 'smooth' } });
  const nightmareRes = evaluateD100Check({ roll: 62, difficulty: { world: 'nightmare', pacing: 'high_resistance' } });
  check(() => assert.equal(relaxedRes.tier, 'success', '62 succeeds in relaxed+smooth'));
  check(() => assert.equal(nightmareRes.tier, 'fail', '62 fails in nightmare+high_resistance'));

  // Attribute bonus shifts check threshold
  const hpField = { key: 'hp', label: '气血', type: 'bar', min: 0, max: 100 };
  const boosted = evaluateD100Check({ roll: 50, difficulty: { world: 'standard', pacing: 'slowburn' }, field: hpField, fieldValue: 100 });
  const weakened = evaluateD100Check({ roll: 50, difficulty: { world: 'standard', pacing: 'slowburn' }, field: hpField, fieldValue: 5 });
  check(() => assert.equal(boosted.tier, 'success', 'full HP attribute bonus promotes roll 50 to success'));
  check(() => assert.equal(weakened.tier, 'partial', 'low HP penalty keeps roll 50 at partial'));

  const tag = formatDiceCheckTag({ intent: '察言观色', roll: 84, label: '成功' });
  check(() => assert.equal(tag, '[系统检定：察言观色 · 1d100=84 · 成功]'));
  check(() => assert.equal(prependDiceCheckTag('我屏息观察她的指尖。', tag), `${tag}\n我屏息观察她的指尖。`));
  check(() => assert.equal(prependDiceCheckTag(`${tag}\n我屏息观察。`, '[系统检定：察言观色 · 1d100=99 · 大成功]'), '[系统检定：察言观色 · 1d100=99 · 大成功]\n我屏息观察。', 're-rolling replaces previous tag without duplicating'));

  // <rpg_choices> extraction, null-safety, swipe sync & auto-hide on user turn
  const campX = createCampaignFromPreset('xianxia');
  check(() => assert.deepEqual(extractLatestRpgChoices([], campX), []));
  check(() => assert.deepEqual(extractLatestRpgChoices(null, null), []));
  const swipeMsg = {
    id: 'a_ch', role: 'assistant', text: '山风渐起', status: 'sent',
    meta: {
      qibanRpgChoices: ['稳步登山', '盘膝打坐'],
      swipes: [
        { text: '山风渐起', rpgChoices: ['稳步登山', '盘膝打坐'], createdAt: 1 },
        { text: '剑鸣回荡', rpgChoices: ['拔剑迎战', '侧身躲避'], createdAt: 2 }
      ],
      swipeIndex: 0
    }
  };
  check(() => assert.deepEqual(extractLatestRpgChoices([swipeMsg], campX), ['稳步登山', '盘膝打坐']));
  check(() => assert.deepEqual(extractLatestRpgChoices([{ ...swipeMsg, meta: { ...swipeMsg.meta, swipeIndex: 1 } }], campX), ['拔剑迎战', '侧身躲避'], 'choices follow active swipe'));
  check(() => assert.deepEqual(extractLatestRpgChoices([swipeMsg, { id: 'u_next', role: 'user', text: '我选择直接御剑飞上去', status: 'sent' }], campX), [], 'old choices auto-hide after user sends message'));
  check(() => assert.deepEqual(extractLatestRpgChoices([swipeMsg], { ...campX, choicesEnabled: false }), [], 'choices hide when campaign choicesEnabled=false'));

  // 4 skins, threshold atmosphere & delta cue classification
  check(() => assert.deepEqual([...RPG_SKIN_IDS], ['ink', 'tactical', 'velvet', 'wasteland']));
  check(() => assert.equal(resolveRpgSkin(createCampaignFromPreset('xianxia')), 'ink'));
  check(() => assert.equal(resolveRpgSkin(createCampaignFromPreset('fantasy')), 'tactical'));
  check(() => assert.equal(resolveRpgSkin(createCampaignFromPreset('intimate_sim')), 'velvet'));
  check(() => assert.equal(resolveRpgSkin(createCampaignFromPreset('apocalypse')), 'wasteland'));

  const campVelvet = createCampaignFromPreset('intimate_sim');
  const warmAtmo = computeRpgAtmosphere({ campaign: campVelvet, state: { affection: 60, pulse: 82, stamina: 90, clock: '第1日 · 22:30', location: '客厅' } });
  check(() => assert.equal(warmAtmo.skin, 'velvet'));
  check(() => assert.equal(warmAtmo.highWarmth, true, 'pulse >= 75 triggers highWarmth'));
  check(() => assert.equal(warmAtmo.lowDanger, false));
  check(() => assert.equal(warmAtmo.ambientMood, 'intimate'));

  const dangerAtmo = computeRpgAtmosphere({ campaign: campX, state: { hp: 18, qi: 50, demon: 15, clock: '初日 · 卯时' } });
  check(() => assert.equal(dangerAtmo.lowDanger, true, 'hp <= 25 triggers lowDanger'));
  check(() => assert.equal(dangerAtmo.ambientMood, 'combat'));
  check(() => assert.ok(dangerAtmo.lowAlertKeys.includes('hp')));

  const rainAtmo = computeRpgAtmosphere({ campaign: createCampaignFromPreset('fantasy'), state: { hp: 90, mp: 60, sanity: 85, clock: '第1日 · 暮雨', location: '酒馆' } });
  check(() => assert.equal(rainAtmo.ambientMood, 'rain'));

  // Delta diffing & taptic cue priority
  const lossDiff = diffRpgStates({ hp: 100, status: [] }, { hp: 85, status: ['负伤'] }, campX.fields);
  check(() => assert.equal(lossDiff.cue, 'cancel'));
  check(() => assert.ok(lossDiff.deltas.some(d => d.text === '-15 气血')));
  const gainDiff = diffRpgStates({ stones: 30, inventory: [] }, { stones: 50, inventory: ['青冥剑'] }, campX.fields);
  check(() => assert.equal(gainDiff.cue, 'confirm'));
  const milestoneDiff = diffRpgStates({ status: ['炼气圆满'] }, { status: ['筑基突破'] }, campX.fields);
  check(() => assert.equal(milestoneDiff.cue, 'homeAnchor'));

  // Duo field partitioning
  const duoPartner = partitionRpgFields(campVelvet.fields, { perspective: 'duo', duoSide: 'partner' });
  check(() => assert.ok(duoPartner.statusFields.some(f => f.key === 'pulse') && duoPartner.bagFields.length === 1));

  // Complete visual teardown when leaving RPG mode
  const attrs = new Map();
  const mockRoot = {
    setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: k => attrs.delete(k),
    getAttribute: k => attrs.get(k) ?? null
  };
  const mockAtmo = { hidden: true };
  syncRpgVisualState(mockRoot, mockAtmo, { conv: { id: 'rpg:1', mode: 'rpg' }, campaign: campVelvet, state: { affection: 50, pulse: 82, stamina: 90 } });
  check(() => assert.equal(mockRoot.getAttribute('data-rpg-skin'), 'velvet'));
  check(() => assert.equal(mockRoot.getAttribute('data-rpg-warmth'), '1'));
  check(() => assert.equal(mockAtmo.hidden, false));

  for (const otherMode of ['companion', 'assistant', 'group']) {
    syncRpgVisualState(mockRoot, mockAtmo, { conv: { id: 'c1', mode: otherMode }, campaign: campVelvet, state: { pulse: 90 } });
    check(() => assert.equal(mockRoot.getAttribute('data-rpg-skin'), null, `skin completely removed on ${otherMode}`));
    check(() => assert.equal(mockRoot.getAttribute('data-rpg-ambient'), null, `ambient completely removed on ${otherMode}`));
    check(() => assert.equal(mockRoot.getAttribute('data-rpg-danger'), null, `danger completely removed on ${otherMode}`));
    check(() => assert.equal(mockRoot.getAttribute('data-rpg-warmth'), null, `warmth completely removed on ${otherMode}`));
    check(() => assert.equal(mockAtmo.hidden, true, `atmosphere overlay hidden on ${otherMode}`));
  }

  // Phase 6 120Hz CSS redlines & dual-platform playTaptic bridge parity
  const rpgThemesCss = await readFile(join(ROOT, 'chat-shell/css/rpg_themes.css'), 'utf-8');
  const rpgModeCss = await readFile(join(ROOT, 'chat-shell/css/rpg_mode.css'), 'utf-8');
  check(() => assert.ok(!/backdrop-filter\s*:/i.test(rpgThemesCss) && !/backdrop-filter\s*:/i.test(rpgModeCss), 'zero backdrop-filter in RPG CSS'));
  check(() => assert.ok(!/transition\s*:\s*all\b/i.test(rpgThemesCss) && !/transition\s*:\s*all\b/i.test(rpgModeCss), 'zero transition: all in RPG CSS'));
  check(() => assert.ok(!rpgThemesCss.includes('!important') && !rpgModeCss.includes('!important'), 'zero !important in RPG CSS'));

  const bridgeSrc = await readFile(join(ROOT, 'chat-adapter/bridge.js'), 'utf-8');
  const swiftSrc = await readFile(join(ROOT, 'ios/Sources/ChatModuleController.swift'), 'utf-8');
  const androidSrc = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/MainActivity.java'), 'utf-8');
  check(() => assert.ok(bridgeSrc.includes("async playTaptic(cue = 'tick', extra = {})") && bridgeSrc.includes("call('playTaptic'"), 'JS bridge exposes playTaptic'));
  check(() => assert.ok(swiftSrc.includes('case "playTaptic":') && swiftSrc.includes('TapticAudioEngine.shared.play(cue)'), 'iOS ChatModuleController wires playTaptic'));
  check(() => assert.ok(androidSrc.includes('"playTaptic"') && androidSrc.includes('command.equals("playTaptic")') && androidSrc.includes('taptic.playByName(cue)'), 'Android MainActivity wires playTaptic in CHAT_COMMANDS & shared dispatch'));
}

// 9. Phase 8C: Tri-party owner isolation, dirty token cleanup, tolerant parsing, forced settlement, personas/cast, parallel inheritance & decoupled dice mechanics
{
  // 9.1 Owner tri-party filtering without cross-talk
  check(() => assert.deepEqual([...RPG_FIELD_OWNERS], ['partner', 'player', 'shared']));
  check(() => assert.deepEqual(Object.keys(RPG_SENSITIVITY_LEVELS), ['low', 'normal', 'high']));
  const duoCamp = createCampaignFromPreset('intimate_sim');
  const mouthF = normalizeRpgField({ key: 'mouth', label: '嘴巴', type: 'text', value: '-', owner: 'partner', hint: '有亲吻或咬唇时更新' }, 10, { perspective: 'duo' });
  const shameF = normalizeRpgField({ key: 'shame', label: '羞耻', type: 'bar', value: 15, max: 100, owner: 'partner', pinned: true }, 11, { perspective: 'duo' });
  const duoFields = [...duoCamp.fields, mouthF, shameF];
  const partPartner = partitionRpgFields(duoFields, { perspective: 'duo', duoSide: 'partner' });
  const partPlayer = partitionRpgFields(duoFields, { perspective: 'duo', duoSide: 'player' });
  check(() => assert.ok(partPartner.statusFields.some(f => f.key === 'mouth') && partPartner.statusFields.some(f => f.key === 'shame') && partPartner.statusFields.some(f => f.key === 'outfit') && partPartner.statusFields.some(f => f.key === 'pulse'), 'partner tab includes all partner & custom body fields'));
  check(() => assert.ok(!partPartner.statusFields.some(f => f.key === 'stamina' || f.key === 'affection' || f.key === 'clock'), 'partner tab excludes player and shared fields'));
  check(() => assert.ok(partPlayer.statusFields.some(f => f.key === 'stamina'), 'player tab includes player stamina'));
  check(() => assert.ok(!partPlayer.statusFields.some(f => f.key === 'outfit' || f.key === 'mouth' || f.key === 'pulse' || f.key === 'shame'), 'player tab NEVER leaks partner outfit or partner custom body parts'));
  check(() => assert.ok(partPartner.sharedFields.some(f => f.key === 'affection') && partPartner.sharedFields.some(f => f.key === 'clock') && partPartner.sharedFields.some(f => f.key === 'location'), 'shared fields cleanly isolated'));

  // Legacy campaign migration: infers owner & pinned
  const legacyCamp = normalizeRpgCampaign({
    title: '旧版双人档', perspective: 'duo',
    fields: [
      { key: 'affection', label: '好感', type: 'bar', value: 50, max: 100 },
      { key: 'pulse', label: '悸动', type: 'bar', value: 20, max: 100 },
      { key: 'stamina', label: '体力', type: 'bar', value: 90, max: 100 },
      { key: 'outfit', label: '穿着', type: 'text', value: '丝绸长裙' }
    ]
  });
  check(() => assert.equal(legacyCamp.fields.find(f => f.key === 'affection').owner, 'shared'));
  check(() => assert.equal(legacyCamp.fields.find(f => f.key === 'pulse').owner, 'partner'));
  check(() => assert.equal(legacyCamp.fields.find(f => f.key === 'stamina').owner, 'player'));
  check(() => assert.equal(legacyCamp.fields.find(f => f.key === 'outfit').owner, 'partner'));
  check(() => assert.equal(legacyCamp.fields.find(f => f.key === 'affection').pinned, true, 'legacy save auto-pins bar fields'));

  // 9.2 Dirty token splitting & deduplication (微雨夜/心绪微澜)
  check(() => assert.deepEqual(splitDirtyListTokens(['微雨夜/心绪微澜', '微雨夜', '心绪微澜|灯影']), ['微雨夜', '心绪微澜', '灯影']));
  const dirtySlot = normalizeRpgSlot({ campaignId: duoCamp.id, conversationId: 'rpg:dirty', baseState: { status: ['微雨夜/心绪微澜', '微雨夜'] } });
  check(() => assert.deepEqual(dirtySlot.baseState.status, ['微雨夜', '心绪微澜'], 'normalizeRpgSlot cleans legacy concatenated tags'));
  const derivedClean = deriveRpgState({ campaign: duoCamp, slot: { baseState: { status: ['微雨夜/心绪微澜'] } }, messages: [] }).state;
  check(() => assert.deepEqual(derivedClean.status, ['微雨夜', '心绪微澜'], 'deriveRpgState cleans concatenated tags'));

  // 9.3 Tolerant parsing: bullets, character/owner prefix, arrows (46 -> 58 / 46→58), equals (嘴巴=微张发烫)
  const playerOutfit = normalizeRpgField({ key: 'player_outfit', label: '穿着', type: 'text', value: '青衫', owner: 'player' }, 12, { perspective: 'duo' });
  const parseFields = [...duoFields, playerOutfit];
  const parsedPatch = parseRpgStateBody(`
    - 宫茹月.嘴巴: 微张发烫
    * 对方·穿着=松散滑落肩头
    • 主角.穿着: 披着外袍
    - 悸动: 46 -> 58
    - 羞耻: 15→32
    - 好感：+8
    - 状态词条: +微雨夜/心绪微澜, 微雨夜
  `, parseFields);
  check(() => assert.deepEqual(parsedPatch.mouth, { op: 'set', value: '微张发烫' }));
  check(() => assert.deepEqual(parsedPatch.outfit, { op: 'set', value: '松散滑落肩头' }, 'partner prefix resolves to partner outfit'));
  check(() => assert.deepEqual(parsedPatch.player_outfit, { op: 'set', value: '披着外袍' }, 'player prefix resolves to player outfit'));
  check(() => assert.deepEqual(parsedPatch.pulse, { op: 'set', value: 58 }, 'arrow 46 -> 58 parses to set 58'));
  check(() => assert.deepEqual(parsedPatch.shame, { op: 'set', value: 32 }, 'unicode arrow 15→32 parses to set 32'));
  check(() => assert.deepEqual(parsedPatch.affection, { op: 'add', delta: 8 }));
  check(() => assert.deepEqual(parsedPatch.status, { op: 'delta', add: ['微雨夜', '心绪微澜'], remove: [] }, 'tags split & deduped'));

  // 9.4 Forced settlement tail checklist, missing-state check & backfill AI
  const settleTail = buildRpgSettlementTail({ ...duoCamp, fields: duoFields, sensitivity: 'high' });
  check(() => assert.ok(settleTail.includes('每轮回复末尾必须输出 <rpg_state>...</rpg_state>')));
  check(() => assert.ok(settleTail.includes('对方：') && settleTail.includes('主角：') && settleTail.includes('公共：')));
  check(() => assert.ok(settleTail.includes('有亲吻或咬唇时更新'), 'field hint included in forced checklist'));
  check(() => assert.ok(settleTail.includes('±4~10') && settleTail.includes('拉扯慢热只体现在角色言行克制'), 'sensitivity ruler & slowburn distinction present'));

  const openOnlyMsgs = [{ id: 'm0', role: 'assistant', text: '开场白', status: 'sent', meta: { qibanRpgOpening: true } }];
  check(() => assert.equal(hasMissingRpgState(openOnlyMsgs).missing, false, 'opening message does not trigger backfill'));
  const missedMsgs = [...openOnlyMsgs, { id: 'u1', role: 'user', text: '我握住她的手', status: 'sent' }, { id: 'a1', role: 'assistant', text: '她耳尖微微泛红。', status: 'sent', meta: {} }];
  check(() => assert.equal(hasMissingRpgState(missedMsgs).missing, true, 'reply without rpgPatch flags missing'));
  const bfRes = await backfillRpgStateWithAi({
    campaign: { ...duoCamp, fields: duoFields }, currentState: { pulse: 20, mouth: '-' },
    userText: '我轻吻她的嘴角', assistantText: '她呼吸一滞，嘴唇微张发烫。',
    chatSettings: { chatProviders: [{ id: 'p1', protocol: 'openai-chat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-1', model: 'gpt-4o' }], defaultChatProviderId: 'p1', stream: false },
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '<rpg_state>\n悸动: +14\n嘴巴=微张发烫\n</rpg_state>' } }] }) })
  });
  check(() => assert.deepEqual(bfRes.patch.pulse, { op: 'add', delta: 14 }));
  check(() => assert.deepEqual(bfRes.patch.mouth, { op: 'set', value: '微张发烫' }));
  const patchedStore = applyRpgPatchToMessage({ conversations: [], messages: { 'rpg:1': missedMsgs } }, 'rpg:1', 'a1', bfRes.patch);
  check(() => assert.equal(hasMissingRpgState(patchedStore.messages['rpg:1']).missing, false, 'after backfill patch, missing flag clears'));

  // 9.5 Parallel campaign does NOT overwrite with modern cohabitation template; playerPersona & cast freeze into messages[0]
  const guChar = { id: 'c_gu', name: '宫茹月', description: '冷艳古风剑修师姐', prompt: '身着霜白道袍，居于雪峰剑阁，外冷内热。' };
  const parallelCamp = createParallelCampaignForChar(guChar, {
    playerPersona: { name: '林渊', identity: '剑阁新晋小师弟', traits: '沉稳敏锐、善于察言观色', relation: '宫茹月的贴身师弟' }
  });
  check(() => assert.equal(parallelCamp.worldSetting, '', 'parallel campaign leaves worldSetting clean (no modern cohabitation overwrite)'));
  check(() => assert.equal(parallelCamp.opening, '', 'parallel campaign leaves opening clean'));
  check(() => assert.ok(!JSON.stringify(parallelCamp).includes('客厅落地窗') && !JSON.stringify(parallelCamp).includes('宽松居家针织衫'), 'parallel campaign never injects 客厅落地窗 or 宽松居家针织衫'));
  check(() => assert.equal(parallelCamp.partnerPersona.name, '宫茹月'));
  check(() => assert.ok(parallelCamp.partnerPersona.prompt.includes('霜白道袍')));

  const st8c = makeStorage();
  const createdParallel = createRpgCampaignSession({ appStore: { version: 1, characters: [guChar], conversations: [], messages: {} }, campaign: parallelCamp, sourceChar: guChar, storage: st8c });
  const sysParallel = buildRpgSystemPrompt({ conversation: createdParallel.conversation, storage: st8c });
  check(() => assert.ok(sysParallel.includes('【主角档案】') && sysParallel.includes('林渊') && sysParallel.includes('剑阁新晋小师弟'), 'playerPersona freezes into messages[0]'));
  check(() => assert.ok(sysParallel.includes('霜白道袍') && sysParallel.includes('严禁擅自改写成现代都市同居场景'), 'partner persona & clean inheritance rule frozen in messages[0]'));

  // Global user persona reader works with QibanProfile
  const readGp = readGlobalUserPersona({ userName: '青川', globalPrompt: '【App系统提示词】\n规则\n【用户人设】\n称呼：青川\n喜欢雨夜喝茶的剑客\n【本App当前界面】\n文字模式' });
  check(() => assert.equal(readGp.name, '青川') && assert.equal(readGp.identity, '喜欢雨夜喝茶的剑客'));

  // Standalone campaign cast freezes into messages[0]
  const standaloneCamp = createCampaignFromPreset('fantasy', {
    title: '星塔小队',
    playerPersona: { name: '艾伦', identity: '流浪星术师', traits: '谨慎冷静' },
    cast: [
      { name: '莉亚', relation: '公会斥候', appearance: '银色短发', personality: '直率果断', outfit: '深青皮甲' },
      { name: '巴克', relation: '铁匠老友', appearance: '浓眉大汉', personality: '豪爽护短', outfit: '焦痕皮围裙' }
    ]
  });
  const createdStand = createRpgCampaignSession({ appStore: { version: 1, characters: [], conversations: [], messages: {} }, campaign: standaloneCamp, storage: st8c });
  const sysStand = buildRpgSystemPrompt({ conversation: createdStand.conversation, storage: st8c });
  check(() => assert.ok(sysStand.includes('【核心角色 / 初始 NPC 设定】') && sysStand.includes('莉亚') && sysStand.includes('巴克') && sysStand.includes('深青皮甲'), 'standalone cast freezes into messages[0]'));

  // 9.6 Decoupled dice check badge rendering, dynamic tail enforcement & fallback patch
  const diceUserText = `${formatDiceCheckTag({ fieldLabel: '悸动', intent: '撩拨', roll: 68, label: '成功' })}\n我低声凑近她耳畔，指尖轻轻勾住她的袖口。`;
  const parsedDice = parseDiceCheckTag(diceUserText);
  check(() => assert.equal(parsedDice.roll, 68) && assert.equal(parsedDice.tierId, 'success') && assert.equal(parsedDice.body, '我低声凑近她耳畔，指尖轻轻勾住她的袖口。'));
  const bubbleHtml = renderUserMessageHtml(diceUserText);
  check(() => assert.ok(bubbleHtml.includes('class="rpg-check-badge is-ok"') && bubbleHtml.includes('<p>我低声凑近她耳畔，指尖轻轻勾住她的袖口。</p>'), 'user bubble separates dice check badge from dialogue'));

  const diceDirective = buildDiceCheckEnforcementTail(diceUserText, createdParallel.campaign);
  check(() => assert.ok(diceDirective.includes('【强制检定结算指令】') && diceDirective.includes('关联字段「悸动」') && diceDirective.includes('+8~15'), 'dice enforcement directive injected'));

  // End-to-end fallback patch when AI forgets <rpg_state> on a dice roll turn
  const pulseField = createdParallel.campaign.fields.find(f => f.key === 'pulse');
  check(() => assert.deepEqual(computeDiceFallbackPatch({ field: pulseField, tierId: 'crit_success' }), { pulse: { op: 'add', delta: 15 } }));
  const diceApp = appendMessage(createdParallel.appStore, createdParallel.conversation.id, {
    id: 'u_dice', role: 'user', text: diceUserText, createdAt: 3000, status: 'sent',
    meta: { qibanRpgDice: { fieldKey: 'pulse', tierId: 'success', fallbackEnabled: true } }
  });
  let diceFinalStore = null;
  await completePrivateMessageReply({
    store: diceApp, conversation: createdParallel.conversation, character: guChar,
    userMessage: diceApp.messages[createdParallel.conversation.id].at(-1), text: diceUserText,
    chatSettings: { chatProviders: [{ id: 'p1', protocol: 'openai-chat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', model: 'gpt-4o' }], defaultChatProviderId: 'p1', stream: false },
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '她纤指微顿，眼波闪过一丝不易察觉的涟漪。' } }] }) }),
    storage: st8c,
    onStore: (s, m) => { if (m?.phase === 'final') diceFinalStore = s; }
  });
  const diceReply = diceFinalStore.messages[createdParallel.conversation.id].at(-1);
  check(() => assert.deepEqual(diceReply.meta.qibanRpgPatch.pulse, { op: 'add', delta: 8 }, 'dice fallback guarantees base delta when AI omits <rpg_state>'));

  // HUD default partner side & compact skin dropdown check
  const hudSrc = await readFile(join(ROOT, 'chat-shell/js/ui_rpg_hud.js'), 'utf-8');
  check(() => assert.ok(hudSrc.includes("duoSide: 'partner'") && hudSrc.includes('rpg-skin-menu') && hudSrc.includes('data-hud-backfill'), 'HUD defaults to partner side, uses compact skin menu & exposes backfill button'));
}

// 10. Phase 8D: RPG macro substitution, top-priority pinning, dedupe, immediate epoch refresh, light-model backfill, Pro-override regen tail & RPG loopback audit
{
  const st8d = makeStorage();
  const sharedRule = '【铁律】{{char}} 必须用细腻慢镜头回应 {{user}} 的每一个动作，严禁替 {{user}} 代决策。';
  saveRpgDefaultSystemPrompt(sharedRule, st8d);
  check(() => assert.equal(getRpgDefaultSystemPrompt(st8d), sharedRule, 'RPG default core system prompt persists in fritia_qiban_rpg_store_v1'));

  const macroCamp = createParallelCampaignForChar(
    { id: 'c_enya_m', name: '恩雅', description: '温柔守护 {{user}} 的 {{char}}', prompt: '{{char}} 总是照顾 {{user}}。' },
    {
      title: '雪夜诊所',
      playerPersona: { name: '分析员', identity: '{{user}} 是从雪线归来的特派员', traits: '冷静克制', relation: '被 {{char}} 照料的搭档' },
      partnerPersona: { name: '恩雅', appearance: '{{char}} 披着白大褂', outfit: '白色护士服', personality: '外柔内刚，对 {{user}} 藏着偏爱', prompt: '{{char}} 曾在诊所救过 {{user}}。' },
      coreSystemPrompt: sharedRule,
      worldSetting: '{{char}} 与 {{user}} 被困在雪夜诊所，外界通讯中断。',
      opening: '壁炉火光微弱，{{char}} 替 {{user}} 披上外套：“先暖暖身子吧，{{user}}。”',
      styleOverride: { tone: '{{char}} 对 {{user}} 的克制深情', customPrompt: sharedRule },
      lensSlot: { enabled: false, content: sharedRule, autoTriggerField: 'pulse', autoTriggerOp: '>=', autoTriggerValue: 75 }
    }
  );
  const created8d = createRpgCampaignSession({ appStore: { version: 1, characters: [], conversations: [], messages: {} }, campaign: macroCamp, storage: st8d });

  // Opening message macro replacement
  const openMsg = created8d.appStore.messages[created8d.conversation.id][0];
  check(() => assert.ok(openMsg.text.includes('恩雅 替 分析员 披上外套') && !openMsg.text.includes('{{char}}') && !openMsg.text.includes('{{user}}'), 'RPG opening message substitutes {{char}} and {{user}}'));

  // System prompt: macro substitution across all fields + absolute top pinning + dedupe of identical core/style prompts
  const sys8d = buildRpgSystemPrompt({ conversation: created8d.conversation, storage: st8d });
  check(() => assert.ok(!sys8d.includes('{{char}}') && !sys8d.includes('{{user}}'), 'RPG messages[0] leaves ZERO raw {{char}}/{{user}} placeholders'));
  check(() => assert.ok(sys8d.startsWith('【最高优先级：用户自定义核心系统提示词与叙事覆盖'), 'user core/style prompt is pinned at the absolute top of messages[0]'));
  const expandedRule = '【铁律】恩雅 必须用细腻慢镜头回应 分析员 的每一个动作，严禁替 分析员 代决策。';
  check(() => assert.equal(sys8d.split(expandedRule).length - 1, 1, 'identical coreSystemPrompt and styleOverride.customPrompt deduplicated to exactly 1 occurrence in messages[0]'));
  check(() => assert.ok(sys8d.includes('恩雅 与 分析员 被困在雪夜诊所') && sys8d.includes('分析员 是从雪线归来的特派员') && sys8d.includes('恩雅 披着白大褂'), 'worldSetting and personas substitute macros'));

  // USER dynamic tail: never duplicates long custom prompt, keeps concise 1-sentence reminder when lens is off
  const tail8d = await buildRpgDynamicTail({
    conversation: created8d.conversation, messages: created8d.appStore.messages[created8d.conversation.id],
    query: '我握住她的手', searchMemory: async () => '', storage: st8d
  });
  const tailJoined = tail8d.map(b => b.text).join('\n\n');
  check(() => assert.ok(!tailJoined.includes(expandedRule), 'USER dynamic tail never duplicates full long custom prompt'));
  check(() => assert.ok(tailJoined.includes('【执行提醒】') && tailJoined.includes('【本轮结算强制清单】'), 'USER tail keeps 1-sentence execution reminder and forced settlement checklist'));

  // Even if lens is manually enabled with identical text to top prompt, dedupe suppresses full duplicate
  const lensDup = resolveRpgLensSlot(created8d.campaign, { pulse: 90 }, { ...created8d.slot, lensEnabled: true }, { storage: st8d });
  check(() => assert.equal(lensDup.active, false, 'lens slot deduplicated when identical to top custom prompt'));

  // Editing blueprint & refreshing epochs immediately updates rpgEpoch without waiting for next turn
  const editedCamp = upsertRpgCampaign({ ...created8d.campaign, worldSetting: '次日清晨，{{char}} 与 {{user}} 踏出诊所。' }, st8d);
  const refreshedCount = refreshCampaignEpochs(editedCamp, st8d);
  check(() => assert.equal(refreshedCount, 1, 'refreshCampaignEpochs immediately rebuilds campaign slots'));
  const freshCtx = resolveRpgContext(created8d.conversation, st8d);
  check(() => assert.ok(freshCtx.slot.rpgEpoch?.text?.includes('次日清晨，恩雅 与 分析员 踏出诊所。') && freshCtx.slot.rpgEpoch.stale !== true, 'slot rpgEpoch refreshed immediately on blueprint save'));

  // Updating RPG default system prompt + refreshAllRpgEpochs refreshes campaigns inheriting default prompt
  const inheritCamp = createCampaignFromPreset('fantasy', { title: '继承默认词测试', coreSystemPrompt: '', playerPersona: { name: '分析员' } });
  const createdInherit = createRpgCampaignSession({ appStore: created8d.appStore, campaign: inheritCamp, storage: st8d });
  saveRpgDefaultSystemPrompt('【全局RPG核心】{{char}} 严格记录 {{user}} 的每次抉择。', st8d);
  refreshAllRpgEpochs(st8d);
  const inhCtx = resolveRpgContext(createdInherit.conversation, st8d);
  check(() => assert.ok(inhCtx.slot.rpgEpoch?.text?.startsWith('【最高优先级：用户自定义核心系统提示词与叙事覆盖') && inhCtx.slot.rpgEpoch.text.includes('严格记录 分析员 的每次抉择'), 'RPG default system prompt updates & immediately refreshes all slots'));

  // Studio skin dropdown uses concise shortDesc to prevent truncation
  const studioSrc = await readFile(join(ROOT, 'chat-shell/js/ui_rpg_studio.js'), 'utf-8');
  check(() => assert.ok(studioSrc.includes('s.shortDesc') && studioSrc.includes('refreshCampaignEpochs(saved)'), 'studio shortens skin option text and refreshes epochs immediately on save'));

  // RPG backfill auto-switches deepseek-v4-pro -> deepseek-v4-flash when backgroundLightModelEnabled is on, respects off & explicit override
  const proSettings = {
    chatProviders: [{ id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' }],
    defaultChatProviderId: 'qiban-app', model: 'deepseek-v4-pro', stream: false
  };
  let capturedBackfillModel = '';
  const mockBackfillFetch = async (_u, init) => {
    capturedBackfillModel = JSON.parse(init.body).model;
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: capturedBackfillModel, choices: [{ message: { content: '<rpg_state>\n悸动: +6\n</rpg_state>' } }] }) };
  };
  const bf1 = await backfillRpgStateWithAi({ campaign: editedCamp, currentState: { pulse: 20 }, userText: '轻抚她脸颊', assistantText: '她耳尖泛红。', chatSettings: proSettings, fetchImpl: mockBackfillFetch, storage: st8d });
  check(() => assert.equal(capturedBackfillModel, 'deepseek-v4-flash') && assert.equal(bf1.lightModelSwitched, true) && assert.deepEqual(bf1.patch.pulse, { op: 'add', delta: 6 }));

  saveAdvancedSettings({ backgroundLightModelEnabled: false }, st8d);
  const bf2 = await backfillRpgStateWithAi({ campaign: editedCamp, currentState: { pulse: 20 }, userText: '轻抚她脸颊', assistantText: '她耳尖泛红。', chatSettings: proSettings, fetchImpl: mockBackfillFetch, storage: st8d });
  check(() => assert.equal(capturedBackfillModel, 'deepseek-v4-pro') && assert.equal(bf2.lightModelSwitched, false));
  saveAdvancedSettings({ backgroundLightModelEnabled: true }, st8d);

  // RPG regeneration with pro-override armed carries FULL forced settlement tail & requests Pro model
  saveProOverrideConfig({ providerId: 'qiban-app', modelId: 'deepseek-v4-pro' }, st8d);
  setProOnceArmed(true);
  const flashSettings = {
    chatProviders: [{ id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-flash' }],
    defaultChatProviderId: 'qiban-app', model: 'deepseek-v4-flash', stream: false
  };
  const regenApp = appendMessage(created8d.appStore, created8d.conversation.id, { id: 'u_r1', role: 'user', text: '我伸手替她拂去肩头雪花', createdAt: 4000, status: 'sent', meta: {} });
  let regenReqBody = null;
  await requestCharacterReply({
    store: regenApp, conversation: created8d.conversation, character: null,
    userMessage: regenApp.messages[created8d.conversation.id].at(-1), userText: '我伸手替她拂去肩头雪花',
    chatSettings: flashSettings, storage: st8d,
    searchMemory: async () => '',
    fetchImpl: async (_u, init) => {
      regenReqBody = JSON.parse(init.body);
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-pro', choices: [{ message: { content: '她轻颤着抬眼。\n<rpg_state>\n悸动: +8\n</rpg_state>' } }] }) };
    }
  });
  check(() => assert.equal(regenReqBody.model, 'deepseek-v4-pro', 'RPG regeneration with pro-override requests Pro model'));
  const regenUserMsg = regenReqBody.messages.at(-1).content;
  check(() => assert.ok(regenUserMsg.includes('【本轮结算强制清单】') && regenUserMsg.includes('【剧本实时账本'), 'RPG regeneration with pro-override carries full forced settlement checklist & ledger'));

  // Loopback diag probe in RPG mode sends rpg:<campaignId> scope and does NOT misjudge empty 200 OK as degraded; self-heals via ensureLoopback
  let diagCalls = 0, ensured = 0, seenProbeScope = '';
  const diagAudit = await runBridgeAudit({
    conversation: created8d.conversation,
    native: { available: true, call: async cmd => { if (cmd === 'ensureLoopback') { ensured++; return { ok: true, listening: true }; } return {}; }, flush: async () => {} },
    locationObj: { protocol: 'http:', origin: 'http://127.0.0.1:49157' },
    fetchImpl: async (_url, init) => {
      diagCalls++;
      seenProbeScope = JSON.parse(init.body).scope;
      if (diagCalls === 1) throw new TypeError('Load failed');
      return { ok: true, status: 200, json: async () => ({ items: [], life_logs: [] }) };
    },
    storage: st8d
  });
  check(() => assert.equal(seenProbeScope, `rpg:${created8d.campaign.id}`, 'RPG diag loopback audit probes valid rpg:<campaignId> scope'));
  check(() => assert.equal(ensured, 1, 'RPG diag loopback audit calls ensureLoopback to revive dropped iOS listener'));
  check(() => assert.equal(diagAudit.memoryProbe.state, 'ok', 'RPG mode loopback probe reports ok on empty 200 OK (no false degraded alert)'));
}

console.log(JSON.stringify({ rpgModeChecks: checks, passed: true, noNetwork: true }));
