/* Focused regression checks for:
 * 1. Dynamic KB & FTS5 8-turn recall cooldown deduplication, Swipe/Regenerate determinism & RPG namespace isolation.
 * 2. Companion State Card anti-omission reminder, RPG 8C tolerant line parsing & 4-condition periodic baseline injection.
 * 3. Sticker anti-refusal vision prompt, refusal interception, filename fallback, quick emotion chips & background Flash routing.
 */

import assert from 'node:assert/strict';
import {
  DEFAULT_RECALL_COOLDOWN_TURNS,
  clearRecallCooldown,
  inspectRecallCooldown,
  resetLocalMemoryCircuitBreaker,
  searchUnifiedMemory
} from '../chat-adapter/kv-cache.js';
import {
  buildStructuredPromptBlock,
  saveStructuredItems
} from '../chat-adapter/kb-memory-core.js';
import {
  buildStickerCapabilityPrompt,
  extractMeaningfulFilenameLabel,
  isStickerPendingTag,
  isVisionRefusalText,
  parseVisionMetadata
} from '../chat-adapter/stickers-core.js';
import { buildPrivateMessages } from '../chat-shell/js/chat_engine.js';
import {
  STATE_BASELINE_INTERVAL_TURNS,
  buildStateProtocol,
  buildStateReminderTail,
  deriveStateCard,
  rebaseStateCard,
  shouldInjectStateBaseline,
  splitStateBlock
} from '../chat-shell/js/state_card.js';
import { isPureStickerFollowUpMessage } from '../chat-shell/js/state_card_tail.js';
import { saveSoulPrefs } from '../chat-shell/js/soul_store.js';
import { saveAdvancedSettings, saveSettings } from '../chat-shell/js/settings.js';
import { appendMessage, saveAppStore } from '../chat-shell/js/storage.js';
import {
  commitRegenerateSwipe,
  createThread,
  deleteMessage,
  forkConversationAt,
  prepareRegenerateSwipe,
  switchMessageSwipe
} from '../chat-shell/js/message_actions.js';
import { saveConversationSummary } from '../chat-shell/js/context_summary.js';
import {
  analyzeStickerWithVision,
  buildStickerVisionMessages,
  dispatchFollowUpSticker,
  getCharacterStickerPack,
  saveWebPackForCharacter,
  updateStickerMeta
} from '../chat-shell/js/sticker_service.js';
import { QUICK_EMOTION_CHIPS, buildQuickTagMeta } from '../chat-shell/js/ui_sticker_chips.js';
import { extractChatMemoryWithAi, importStructuredDocs } from '../chat-shell/js/kb_memory_service.js';
import { getLastRequestSnapshot, requestLlmCompletion } from '../chat-shell/js/llm_request.js';
import { createCampaignFromPreset } from '../chat-shell/js/rpg_schema.js';
import { createRpgCampaignSession, deleteRpgCampaign } from '../chat-shell/js/rpg_store.js';
import { onRpgConversationCompressed } from '../chat-shell/js/rpg_prompt.js';

let checks = 0;
const check = fn => { fn(); checks++; };

function makeStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
    clear: () => m.clear()
  };
}

function makeTurnHistory(turns, { withPatch = true, startTs = 10_000, stepMs = 1000, startIndex = 1 } = {}) {
  const list = [];
  for (let i = 0; i < turns; i++) {
    const n = startIndex + i;
    list.push({ id: `u_${n}`, role: 'user', text: `第${n}轮聊天`, createdAt: startTs + i * stepMs * 2, status: 'sent', meta: {} });
    const patch = typeof withPatch === 'function' ? withPatch(n) : (withPatch ? { 心境: `愉悦${n}` } : null);
    list.push({
      id: `a_${n}`, role: 'assistant', text: `第${n}轮回复`, createdAt: startTs + i * stepMs * 2 + stepMs, status: 'sent',
      meta: patch ? { qibanStatePatch: patch, swipes: [{ text: `第${n}轮回复`, reasoning: '', model: 'm1', createdAt: startTs + i * stepMs * 2 + stepMs, statePatch: patch }], swipeIndex: 0 } : {}
    });
  }
  return list;
}

// =========================================================================
// 1. Dynamic KB & FTS5 8-turn cooldown deduplication + Swipe/Regen + RPG isolation
// =========================================================================
{
  clearRecallCooldown();
  const st = makeStorage();
  saveSoulPrefs({ stateCard: false, timeAware: false }, st);
  const ch = { id: 'c_cd', qibanId: 'qb_cd', name: '恩雅', prompt: '温柔细腻的伙伴' };
  const conv = { id: 'private:c_cd', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_cd'] };
  saveStructuredItems([
    { id: 'kb_tea', title: '红茶仪式', category: 'custom', content: '傍晚泡大吉岭红茶时会用青瓷杯并配两块司康。', keywords: ['红茶', '下午茶'], weight: 78, activation: 'keyword', scope: 'qb_cd' },
    { id: 'kb_rain', title: '雨夜听爵士', category: 'story', content: '下雨的夜晚喜欢拉上窗帘放黑胶爵士唱片并聊旧书店。', keywords: ['红茶', '雨夜'], weight: 70, activation: 'keyword', scope: 'qb_cd' }
  ], 'kb', st);

  // Mock local FTS5 endpoint
  const prevFetch = globalThis.fetch, prevLoc = globalThis.location, prevWin = globalThis.window;
  let ftsPayload = {
    items: [
      { id: 'fts_1', content: 'FTS记忆一：上次在江边吹风约好周末喝手冲咖啡。' },
      { id: 'fts_2', content: 'FTS记忆二：书桌抽屉里留着京都樱花明信片。' }
    ],
    life_logs: [{ id: 'lg_1', category: '喝水', detail: '下午喝了三杯温水' }]
  };
  try {
    resetLocalMemoryCircuitBreaker();
    globalThis.location = { protocol: 'http:', origin: 'http://127.0.0.1:43210' };
    globalThis.window = { QibanProfile: { capabilities: { unifiedMemory: true } } };
    globalThis.fetch = async (url) => {
      if (String(url) === 'api/memory/search') {
        return { ok: true, status: 200, json: async () => ftsPayload };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    };

    check(() => assert.equal(DEFAULT_RECALL_COOLDOWN_TURNS, 8));

    // Turn 1 (turn=0): injects kb_tea + kb_rain + fts_1 + fts_2 + log:lg_1
    const u1 = { id: 'u_1', role: 'user', text: '雨夜想喝红茶' };
    const t1 = await buildPrivateMessages({
      conversation: conv, character: ch, history: [], userText: u1.text, userMessage: u1,
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.ok(t1.at(-1).content.includes('大吉岭红茶') && t1.at(-1).content.includes('黑胶爵士唱片'), 'Turn 1 injects matched dynamicKb items'));
    check(() => assert.ok(t1.at(-1).content.includes('FTS记忆一') && t1.at(-1).content.includes('FTS记忆二') && t1.at(-1).content.includes('下午喝了三杯温水'), 'Turn 1 injects matched FTS5 items & life logs'));

    // Turn 1 Regenerate (same prior=[], same u1): 100% byte-identical!
    const t1Regen = await buildPrivateMessages({
      conversation: conv, character: ch, history: [], userText: u1.text, userMessage: u1,
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.equal(t1Regen[0].content, t1[0].content, 'Turn 1 regen preserves messages[0] byte-identically'));
    check(() => assert.equal(t1Regen.at(-1).content, t1.at(-1).content, 'Turn 1 regen produces 100% deterministic identical tail'));

    // Add fresh KB & FTS item for Turn 2 to verify cooled-down items are skipped and budget yields to new hits
    saveStructuredItems([
      { id: 'kb_tea', title: '红茶仪式', category: 'custom', content: '傍晚泡大吉岭红茶时会用青瓷杯并配两块司康。', keywords: ['红茶', '下午茶'], weight: 78, activation: 'keyword', scope: 'qb_cd' },
      { id: 'kb_rain', title: '雨夜听爵士', category: 'story', content: '下雨的夜晚喜欢拉上窗帘放黑胶爵士唱片并聊旧书店。', keywords: ['红茶', '雨夜'], weight: 70, activation: 'keyword', scope: 'qb_cd' },
      { id: 'kb_cake', title: '红茶司康配果酱', category: 'custom', content: '新命中条目：树莓果酱配温热司康是雨夜私藏甜点。', keywords: ['红茶'], weight: 65, activation: 'keyword', scope: 'qb_cd' }
    ], 'kb', st);
    ftsPayload = {
      items: [
        { id: 'fts_1', content: 'FTS记忆一：上次在江边吹风约好周末喝手冲咖啡。' },
        { id: 'fts_3', content: 'FTS记忆三：新命中——她收藏了一套手工陶瓷茶具。' }
      ],
      life_logs: [{ id: 'lg_1', category: '喝水', detail: '下午喝了三杯温水' }]
    };

    const hist1 = makeTurnHistory(1, { withPatch: false });
    const u2 = { id: 'u_2', role: 'user', text: '继续聊雨夜红茶' };
    const t2 = await buildPrivateMessages({
      conversation: conv, character: ch, history: hist1, userText: u2.text, userMessage: u2,
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.ok(!t2.at(-1).content.includes('大吉岭红茶') && !t2.at(-1).content.includes('黑胶爵士唱片'), 'Turn 2 skips kb_tea & kb_rain within 8-turn cooldown'));
    check(() => assert.ok(t2.at(-1).content.includes('树莓果酱配温热司康'), 'Turn 2 yields KB budget to fresh hit kb_cake'));
    check(() => assert.ok(!t2.at(-1).content.includes('FTS记忆一') && !t2.at(-1).content.includes('下午喝了三杯温水'), 'Turn 2 skips cooled-down FTS item & life log'));
    check(() => assert.ok(t2.at(-1).content.includes('手工陶瓷茶具'), 'Turn 2 yields FTS budget to fresh hit fts_3'));
    check(() => assert.equal(t2[0].content, t1[0].content, 'messages[0] stays byte-identical across cooldown turns'));

    // Swipe / Regenerate on Turn 2: MUST be 100% identical to original Turn 2 (Turn 2 must NOT cool down itself!)
    const t2Regen = await buildPrivateMessages({
      conversation: conv, character: ch, history: hist1, userText: u2.text, userMessage: u2,
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.equal(t2Regen.at(-1).content, t2.at(-1).content, 'Turn 2 Swipe/Regenerate produces 100% byte-identical dynamic tail'));

    // Turn 3 (everything already injected in Turns 1-2): tail drops cleanly to pure user message (zero waste!)
    const hist2 = makeTurnHistory(2, { withPatch: false });
    const u3 = { id: 'u_3', role: 'user', text: '再来一杯雨夜红茶' };
    const t3 = await buildPrivateMessages({
      conversation: conv, character: ch, history: hist2, userText: u3.text, userMessage: u3,
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.equal(t3.at(-1).content, u3.text, 'Turn 3 emits zero redundant tail wrapper when all hits are in cooldown'));

    // Turn 8 (turn=7, distance=7 < 8): kb_tea & fts_1 STILL in cooldown!
    const hist7 = makeTurnHistory(7, { withPatch: false });
    const u8 = { id: 'u_8', role: 'user', text: '还是雨夜红茶' };
    const t8 = await buildPrivateMessages({
      conversation: conv, character: ch, history: hist7, userText: u8.text, userMessage: u8,
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.ok(!t8.at(-1).content.includes('大吉岭红茶') && !t8.at(-1).content.includes('FTS记忆一'), 'Turn 8 (delta=7) keeps Turn 1 items cooled down'));

    // Turn 9 (turn=8, distance=8 >= 8): Turn 1 items expire cooldown and re-inject; Turn 2 items (delta=7) stay cooled down!
    const hist8 = makeTurnHistory(8, { withPatch: false });
    const u9 = { id: 'u_9', role: 'user', text: '雨夜红茶好香' };
    const t9 = await buildPrivateMessages({
      conversation: conv, character: ch, history: hist8, userText: u9.text, userMessage: u9,
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.ok(t9.at(-1).content.includes('大吉岭红茶') && t9.at(-1).content.includes('FTS记忆一'), 'Turn 9 (delta=8) expires Turn 1 cooldown and re-injects'));
    check(() => assert.ok(!t9.at(-1).content.includes('树莓果酱配温热司康') && !t9.at(-1).content.includes('手工陶瓷茶具'), 'Turn 9 keeps Turn 2 items (delta=7) in cooldown'));

    // Compression summary clears cooldown -> immediate fresh recall!
    let appStore = saveAppStore({
      version: 1, characters: [ch], conversations: [conv],
      messages: { [conv.id]: hist8 }, activeConversationId: conv.id
    }, st);
    appStore = saveConversationSummary(appStore, conv.id, { summary: '前情摘要', upToId: 'a_6', updatedAt: 99_999 }, st);
    check(() => assert.equal(inspectRecallCooldown(conv), null, 'saveConversationSummary clears session recall cooldown'));
    const convAfterSum = appStore.conversations.find(c => c.id === conv.id);
    const tAfterSum = await buildPrivateMessages({
      conversation: convAfterSum, character: ch, history: hist8, userText: '雨夜红茶', userMessage: { id: 'u_10', role: 'user', text: '雨夜红茶' },
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.ok(tAfterSum.at(-1).content.includes('大吉岭红茶') && tAfterSum.at(-1).content.includes('树莓果酱配温热司康') && tAfterSum.at(-1).content.includes('FTS记忆一'), 'post-compression turn recalls fresh KB & FTS items'));

    // Delete message rollback: deleting u_1 rolls back Turn 1 cooldown immediately
    clearRecallCooldown();
    const convDel = { id: 'private:c_del', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_cd'] };
    const delMsgs = makeTurnHistory(1, { withPatch: false });
    await buildPrivateMessages({
      conversation: convDel, character: ch, history: [], userText: '雨夜红茶', userMessage: delMsgs[0],
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    check(() => assert.ok(inspectRecallCooldown(convDel)?.entries.length === 1));
    let delStore = { version: 1, characters: [ch], conversations: [convDel], messages: { [convDel.id]: delMsgs }, activeConversationId: convDel.id };
    delStore = deleteMessage(delStore, convDel.id, 'u_1');
    check(() => assert.equal(inspectRecallCooldown(convDel), null, 'deleteMessage rolls back cooldown when deleted user message had recorded recalls'));

    // Fork branch & createThread start with clean zero cooldown
    await buildPrivateMessages({
      conversation: convDel, character: ch, history: [], userText: '雨夜红茶', userMessage: delMsgs[0],
      searchMemory: searchUnifiedMemory, kbBuilder: buildStructuredPromptBlock, storage: st
    });
    const baseBranchStore = { version: 1, characters: [ch], conversations: [convDel], messages: { [convDel.id]: delMsgs }, activeConversationId: convDel.id };
    const forked = forkConversationAt(baseBranchStore, convDel.id, 'a_1');
    const forkConv = forked.conversations.find(c => c.id === forked.activeConversationId);
    check(() => assert.equal(inspectRecallCooldown(forkConv), null, 'forkConversationAt starts branch with empty recall cooldown'));
    const newThreadStore = createThread(baseBranchStore, convDel);
    const newConv = newThreadStore.conversations.find(c => c.id === newThreadStore.activeConversationId);
    check(() => assert.equal(inspectRecallCooldown(newConv), null, 'createThread starts new conversation with empty recall cooldown'));

    // RPG namespace isolation (rpg:<campaignId>) & independent RPG cooldown
    const rpgSt = makeStorage();
    const camp = createCampaignFromPreset('intimate_sim', {
      title: '孤岛暗号',
      kbEntries: [
        { id: 'kb_tea', title: '暗号茶馆', content: 'RPG独立世界书：雨夜茶馆接头暗号是三声轻叩。', keywords: ['红茶', '雨夜'], weight: 80, activation: 'keyword', enabled: true },
        { id: 'rpg_th', title: '高张力阈值', content: 'RPG阈值规则：心跳超过阈值时放慢镜头。', activation: 'threshold', threshold: { fieldKey: 'pulse', op: '>=', value: 10 }, weight: 90, enabled: true }
      ]
    });
    const rpgCreated = createRpgCampaignSession({ appStore: { version: 1, characters: [ch], conversations: [], messages: {} }, campaign: camp, sourceChar: ch, storage: rpgSt });
    const rpgConv = rpgCreated.conversation;

    // Even though companion convDel already put 'kb_tea' and 'fts_1' on cooldown, RPG MUST NOT be affected!
    const rpgT1 = await buildPrivateMessages({
      conversation: rpgConv, character: ch, history: [], userText: '雨夜红茶', userMessage: { id: 'ru_1', role: 'user', text: '雨夜红茶' },
      searchMemory: searchUnifiedMemory, storage: rpgSt
    });
    check(() => assert.ok(rpgT1.at(-1).content.includes('雨夜茶馆接头暗号') && rpgT1.at(-1).content.includes('FTS记忆一'), 'RPG namespace rpg:<campaignId> is strictly isolated from companion cooldown'));

    // RPG Turn 2 cools down its own keyword KB & FTS5, while keeping threshold KB active!
    const rpgHist1 = [{ id: 'ru_1', role: 'user', text: '雨夜红茶', createdAt: 1000, status: 'sent' }, { id: 'ra_1', role: 'assistant', text: '回应', createdAt: 2000, status: 'sent', meta: {} }];
    const rpgT2 = await buildPrivateMessages({
      conversation: rpgConv, character: ch, history: rpgHist1, userText: '雨夜红茶', userMessage: { id: 'ru_2', role: 'user', text: '雨夜红茶' },
      searchMemory: searchUnifiedMemory, storage: rpgSt
    });
    check(() => assert.ok(!rpgT2.at(-1).content.includes('雨夜茶馆接头暗号') && !rpgT2.at(-1).content.includes('FTS记忆一'), 'RPG Turn 2 enjoys independent 8-turn cooldown on keyword KB & FTS5'));
    check(() => assert.ok(rpgT2.at(-1).content.includes('心跳超过阈值时放慢镜头'), 'RPG threshold lorebook stays active (never cooled down)'));
    check(() => assert.ok(inspectRecallCooldown(rpgConv)?.key.startsWith(`rpg:${rpgCreated.campaign.id}::`), 'RPG cooldown key scoped under rpg:<campaignId>'));

    onRpgConversationCompressed({ conversationId: rpgConv.id, summary: '第一幕归档', storage: rpgSt });
    check(() => assert.equal(inspectRecallCooldown(rpgConv), null, 'onRpgConversationCompressed clears RPG cooldown'));
    await buildPrivateMessages({
      conversation: rpgConv, character: ch, history: [], userText: '雨夜红茶', userMessage: { id: 'ru_1', role: 'user', text: '雨夜红茶' },
      searchMemory: searchUnifiedMemory, storage: rpgSt
    });
    deleteRpgCampaign(rpgCreated.campaign.id, rpgSt);
    check(() => assert.equal(inspectRecallCooldown(rpgConv), null, 'deleteRpgCampaign clears campaign cooldown namespace'));
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.location = prevLoc;
    globalThis.window = prevWin;
    clearRecallCooldown();
  }
}

// =========================================================================
// 2. Companion State Card anti-omission anchor, tolerant parser & periodic baseline
// =========================================================================
{
  const st = makeStorage();
  const ch = { id: 'c_sc', qibanId: 'qb_sc', name: '恩雅', prompt: '温柔体贴' };

  // 2A. Anti-omission minimal reminder tail + Phase 8I mode-agnostic messages[0] KV-Cache invariance
  const prefsCompact = saveSoulPrefs({ stateCard: true, stateCardMode: 'compact', customStateFields: [], timeAware: true }, st);
  const protoCompact = buildStateProtocol(prefsCompact);
  const prefsDetailed = saveSoulPrefs({ stateCard: true, stateCardMode: 'detailed', customStateFields: ['好感度', '亲密度'], timeAware: true }, st);
  const protoDetailed = buildStateProtocol(prefsDetailed);
  check(() => assert.equal(protoCompact, protoDetailed, 'Phase 8I: buildStateProtocol is 100% mode-agnostic across compact/detailed & custom fields'));
  const remEmpty = buildStateReminderTail({}, prefsDetailed);
  const remFilled = buildStateReminderTail({ 场景: '书房' }, prefsDetailed);
  check(() => assert.ok(remEmpty.includes('【状态卡】') && remEmpty.includes('<state>') && remEmpty.includes('好感度') && remEmpty.includes('亲密度') && remEmpty.includes('初始化') && remEmpty.includes('详细承接') && remEmpty.includes('≤20字'), 'empty detailed reminder lists custom fields, requires <state> init, detailed guidance & <=20 chars'));
  check(() => assert.ok(remFilled.includes('【状态卡】') && remFilled.includes('<state>') && remFilled.includes('好感度') && remFilled.includes('变化栏') && remFilled.includes('详细承接') && !remFilled.includes('初始化'), 'non-empty detailed reminder requests delta-only updates with detailed guidance'));
  const remDefault = buildStateReminderTail({ 场景: '书房' }, { stateCard: true, stateCardMode: 'compact', customStateFields: [] });
  check(() => assert.ok(remDefault.includes('限核心字段') && remDefault.includes('简洁'), 'compact reminder carries compact granularity guidance in dynamic tail'));
  check(() => assert.ok(remDefault.length >= 30 && remDefault.length <= 52, `default reminder stays ultra-compact 30-52 chars (got ${remDefault.length})`));

  // Mid-chat switching compact <-> detailed keeps messages[0] 100% byte-identical while updating dynamic tail guidance!
  const emptyConv = { id: 'private:c_empty', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_sc'], qibanStateCardEnabled: true };
  saveSoulPrefs({ stateCard: true, stateCardMode: 'compact', customStateFields: [], timeAware: true }, st);
  const compactTurn = await buildPrivateMessages({
    conversation: emptyConv, character: ch, history: [], userText: '晚上好呀',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null,
    storage: st, date: new Date(2026, 11, 20, 21, 0)
  });
  saveSoulPrefs({ stateCard: true, stateCardMode: 'detailed', customStateFields: ['好感度', '亲密度'], timeAware: true }, st);
  const emptyTurn = await buildPrivateMessages({
    conversation: emptyConv, character: ch, history: [], userText: '晚上好呀',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null,
    storage: st, date: new Date(2026, 11, 20, 21, 0)
  });
  check(() => assert.equal(compactTurn[0].content, emptyTurn[0].content, 'Phase 8I: mid-chat compact <-> detailed switch keeps messages[0] 100% byte-identical for KV-Cache'));
  check(() => assert.ok(compactTurn.at(-1).content.includes('核心字段') && emptyTurn.at(-1).content.includes('详细承接'), 'Phase 8I: mode granularity directive moves dynamically in tail only'));
  const emptyTail = emptyTurn.at(-1).content;
  check(() => assert.ok(emptyTail.includes('【状态卡】') && emptyTail.includes('好感度') && emptyTail.includes('初始化'), 'empty state card injects anti-omission init reminder in dynamic tail'));
  check(() => assert.ok(!emptyTail.includes('【当前状态卡'), 'empty state card does not emit empty baseline header'));
  check(() => assert.ok(emptyTail.indexOf('【现实时间感知】') < emptyTail.indexOf('【状态卡】'), 'reminder sits at very end of dynamic tail after timeCtx'));

  // Disabled / assistant / RPG conversations never receive companion reminder
  const offConv = { ...emptyConv, id: 'private:c_off', qibanStateCardEnabled: false };
  const offTurn = await buildPrivateMessages({
    conversation: offConv, character: ch, history: [], userText: '晚上好',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, storage: st
  });
  check(() => assert.ok(!offTurn.at(-1).content.includes('【状态卡】'), 'disabled state card emits zero reminder'));
  const assistTurn = await buildPrivateMessages({
    conversation: { id: 'private:c_asst', type: 'private', mode: 'assistant', memberIds: ['c_sc'] }, character: ch, history: [], userText: '写SQL',
    searchMemory: null, kbBuilder: null, storage: st
  });
  check(() => assert.ok(!assistTurn.at(-1).content.includes('【状态卡】'), 'assistant mode emits zero state card reminder'));

  // 2B. RPG 8C tolerant line parsing (-, *, 1., **key**, full/half colons, old -> new, bare ->) + delete/swipe rollback
  const tolerantReply = [
    '她轻轻靠在你肩头，耳尖微微泛红。',
    '<state>',
    '- 场景：客厅 -> 阳台微风处',
    '* **穿着**: 居家毛衣 → 针织开衫',
    '1. 好感度 = 72 => 78',
    '- 亲密度 -> 靠在肩头牵手',
    '- 身体: 无变化',
    '- 心境: 平静 -> 同上',
    '</state>'
  ].join('\n');
  const parsedDet = splitStateBlock(tolerantReply, prefsDetailed);
  check(() => assert.equal(parsedDet.matched, true));
  check(() => assert.equal(parsedDet.text, '她轻轻靠在你肩头，耳尖微微泛红。'));
  check(() => assert.deepEqual(parsedDet.patch, {
    场景: '阳台微风处',
    穿着: '针织开衫',
    好感度: '78',
    亲密度: '靠在肩头牵手'
  }, 'tolerant parser handles leading -/*/1., bold keys, colons & ->/→/=> arrows while filtering no-change'));

  // Compact mode with custom fields also accepts custom fields via tolerant syntax
  const parsedCmp = splitStateBlock('晚安。\n<state>\n- 好感度 -> 82\n* 未注册字段: 忽略\n</state>', { stateCardMode: 'compact', customStateFields: ['好感度'] });
  check(() => assert.deepEqual(parsedCmp.patch, { 好感度: '82' }, 'compact mode accepts custom fields via -> and filters unknown'));

  // Normal dialogue containing -> is NOT falsely stripped
  const normalArrowProse = '我们可以这样安排：\n上午 -> 去书店\n下午 -> 看电影';
  check(() => assert.equal(splitStateBlock(normalArrowProse, prefsDetailed).matched, false, 'normal dialogue with -> is not falsely stripped'));

  // Swipe & delete rollback with custom fields
  let rbStore = {
    version: 1, characters: [ch], conversations: [emptyConv],
    messages: {
      [emptyConv.id]: [
        { id: 'u1', role: 'user', text: '过来坐', createdAt: 1000, status: 'sent', meta: {} },
        { id: 'a1', role: 'assistant', text: '好呀', createdAt: 2000, status: 'sent', meta: { qibanStatePatch: parsedDet.patch, swipes: [{ text: '好呀', reasoning: '', model: 'm', createdAt: 2000, statePatch: parsedDet.patch }], swipeIndex: 0 } }
      ]
    },
    activeConversationId: emptyConv.id
  };
  check(() => assert.deepEqual(deriveStateCard(emptyConv, rbStore.messages[emptyConv.id]), parsedDet.patch));
  const prep = prepareRegenerateSwipe(rbStore, emptyConv.id, 'a1', ch);
  rbStore = commitRegenerateSwipe(prep.nextStore, emptyConv.id, prep.typingId, { text: '版本2', statePatch: { 好感度: '85' } });
  check(() => assert.deepEqual(deriveStateCard(emptyConv, rbStore.messages[emptyConv.id]), { 好感度: '85' }));
  rbStore = switchMessageSwipe(rbStore, emptyConv.id, 'a1', 0);
  check(() => assert.deepEqual(deriveStateCard(emptyConv, rbStore.messages[emptyConv.id]), parsedDet.patch, 'swipe rollback restores custom fields'));
  const afterDelMsg = deleteMessage(rbStore, emptyConv.id, 'a1');
  check(() => assert.deepEqual(deriveStateCard(emptyConv, afterDelMsg.messages[emptyConv.id]), {}, 'deleteMessage rolls back custom fields cleanly'));

  // 2C. Periodic baseline injection: all 4 trigger conditions + mid-chat skip + Swipe/Regenerate determinism
  check(() => assert.equal(STATE_BASELINE_INTERVAL_TURNS, 10));
  const baseConv = {
    id: 'private:c_per', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_sc'],
    qibanStateCard: { base: { 场景: '书房', 穿着: '白衬衫', 心境: '安静' }, baseMsgId: '', updatedAt: 1000 }
  };

  // Condition ①a: first turn -> inject
  check(() => assert.deepEqual(shouldInjectStateBaseline(baseConv, []), { inject: true, reason: 'first-turn', turnsSinceBaseline: 0 }));

  // Turns 2..10 (1..9 prior assistant replies with <state> patches) -> SKIP full baseline!
  for (let k = 1; k <= 9; k++) {
    const h = makeTurnHistory(k, { withPatch: true });
    const dec = shouldInjectStateBaseline(baseConv, h);
    check(() => assert.equal(dec.inject, false, `turn ${k + 1} skips full baseline (turnsSinceBaseline=${dec.turnsSinceBaseline})`));
  }

  // Verify buildPrivateMessages on mid-chat Turn 4 omits 【当前状态卡】 but keeps 【状态卡】 reminder!
  const midHist3 = makeTurnHistory(3, { withPatch: true });
  const midTurn4 = await buildPrivateMessages({
    conversation: baseConv, character: ch, history: midHist3, userText: '聊聊别的',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, storage: st
  });
  check(() => assert.ok(!midTurn4.at(-1).content.includes('【当前状态卡') && midTurn4.at(-1).content.includes('【状态卡】'), 'mid-chat turn omits full baseline and keeps minimal reminder'));
  // Regenerate mid-chat Turn 4 -> byte-identical!
  const midTurn4Regen = await buildPrivateMessages({
    conversation: baseConv, character: ch, history: midHist3, userText: '聊聊别的',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, storage: st
  });
  check(() => assert.equal(midTurn4Regen.at(-1).content, midTurn4.at(-1).content, 'mid-chat regen is 100% deterministic'));

  // Condition ④: Turn 11 (10 prior assistant replies since turn 0) -> inject full baseline!
  const hist10 = makeTurnHistory(10, { withPatch: true });
  const dec10 = shouldInjectStateBaseline(baseConv, hist10);
  check(() => assert.equal(dec10.inject, true) && assert.equal(dec10.reason, 'periodic-10') && assert.equal(dec10.turnsSinceBaseline, 10));
  const turn11 = await buildPrivateMessages({
    conversation: baseConv, character: ch, history: hist10, userText: '第11轮',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, storage: st
  });
  check(() => assert.ok(turn11.at(-1).content.includes('【当前状态卡') && turn11.at(-1).content.includes('【状态卡】'), 'Turn 11 injects full periodic baseline + reminder'));
  // Turn 12 (11 prior assistant replies) -> back to skipped!
  const dec11 = shouldInjectStateBaseline(baseConv, makeTurnHistory(11, { withPatch: true }));
  check(() => assert.equal(dec11.inject, false) && assert.equal(dec11.turnsSinceBaseline, 1, 'Turn 12 resets periodic counter after Turn 11 baseline'));

  // Condition ①b: First turn after compression summary -> inject; second turn after summary -> skip!
  const sumConv = {
    ...baseConv,
    qibanContextSummary: '前情压缩摘要',
    qibanSummaryUpToId: 'a_3',
    qibanSummaryUpdatedAt: 50_000
  };
  const preSumHist = makeTurnHistory(5, { withPatch: true, startTs: 10_000, stepMs: 1000 }); // max createdAt = 19,000 <= 50,000
  check(() => assert.equal(shouldInjectStateBaseline(sumConv, preSumHist).reason, 'post-summary', 'first turn after summary triggers baseline even with keepRecent messages'));
  const postSumHist = [...preSumHist, { id: 'u_6', role: 'user', text: '摘要后第一轮', createdAt: 55_000, status: 'sent' }, { id: 'a_6', role: 'assistant', text: '收到', createdAt: 56_000, status: 'sent', meta: { qibanStatePatch: { 心境: '安心' } } }];
  check(() => assert.equal(shouldInjectStateBaseline(sumConv, postSumHist).inject, false, 'second turn after summary skips baseline'));

  // Condition ②: User manual edit in panel -> next turn injects full baseline, turn after skips!
  const editConv = { id: 'private:c_edit', type: 'private', mode: 'companion', memberIds: ['c_sc'] };
  const h4 = makeTurnHistory(4, { withPatch: true });
  rebaseStateCard(editConv, h4, { 穿着: '丝质睡裙' });
  check(() => assert.equal(editConv.qibanStateCard.manualEdit, true));
  const decAfterEdit = shouldInjectStateBaseline(editConv, h4);
  check(() => assert.equal(decAfterEdit.inject, true) && assert.equal(decAfterEdit.reason, 'manual-edit', 'manual edit triggers baseline on next turn'));
  // Regenerate right after manual edit -> STILL triggers manual-edit deterministically!
  check(() => assert.equal(shouldInjectStateBaseline(editConv, h4).reason, 'manual-edit', 'manual-edit trigger stays deterministic on regen'));
  const h5 = [...h4, { id: 'u_5', role: 'user', text: 'hi', createdAt: 30_000, status: 'sent' }, { id: 'a_5', role: 'assistant', text: 'ok', createdAt: 31_000, status: 'sent', meta: { qibanStatePatch: { 心境: '放松' } } }];
  check(() => assert.equal(shouldInjectStateBaseline(editConv, h5).inject, false, 'turn after manual-edit baseline returns to lightweight skip'));

  // Auto-rebase (edit = null) MUST NOT falsely trigger manual-edit!
  const autoConv = { id: 'private:c_auto_rb', type: 'private', mode: 'companion', memberIds: ['c_sc'] };
  rebaseStateCard(autoConv, h4, null);
  check(() => assert.equal(autoConv.qibanStateCard.autoRebased, true));
  check(() => assert.equal(shouldInjectStateBaseline(autoConv, h4).inject, false, 'auto-rebase does NOT falsely trigger manual-edit baseline'));

  // Condition ③: Last 2 assistant replies both missed <state> -> triggers baseline; recovers once <state> returns!
  const hMiss2 = makeTurnHistory(4, { withPatch: n => (n <= 2 ? { 心境: `ok${n}` } : null) });
  check(() => assert.equal(shouldInjectStateBaseline(baseConv, hMiss2).reason, 'missing-state-2', '2 consecutive replies missing <state> triggers baseline'));
  const hRecover = [...hMiss2, { id: 'u_5', role: 'user', text: 'hi', createdAt: 40_000, status: 'sent' }, { id: 'a_5', role: 'assistant', text: 'ok', createdAt: 41_000, status: 'sent', meta: { qibanStatePatch: { 心境: '恢复' } } }];
  check(() => assert.equal(shouldInjectStateBaseline(baseConv, hRecover).inject, false, 'recovering <state> returns to lightweight skip'));

  // Condition ⑤: Pure sticker follow-up ASSISTANT bubbles (inline [sticker:...] or qibanStickerFollowUp attachment bubbles)
  // MUST be excluded from both 10-turn periodic baseline counting and missing-state-2 checks!
  const makeStickerHistory = (turns, { withPatch = true, mode = 'tag', startTs = 10_000, stepMs = 1000 } = {}) => {
    const list = [];
    for (let i = 0; i < turns; i++) {
      const n = i + 1;
      const baseT = startTs + i * stepMs * 3;
      list.push({ id: `su_${n}`, role: 'user', text: `第${n}轮对话`, createdAt: baseT, status: 'sent', meta: {} });
      const patch = typeof withPatch === 'function' ? withPatch(n) : (withPatch ? { 心境: `开心${n}` } : null);
      list.push({
        id: `sa_${n}`, role: 'assistant', text: `第${n}轮真实正文回复`, createdAt: baseT + stepMs, status: 'sent',
        meta: patch ? { qibanStatePatch: patch, swipes: [{ text: `第${n}轮真实正文回复`, reasoning: '', model: 'm1', createdAt: baseT + stepMs, statePatch: patch }], swipeIndex: 0 } : {}
      });
      if (mode === 'tag') {
        list.push({ id: `ss_${n}`, role: 'assistant', text: `[sticker:w${n}]`, createdAt: baseT + stepMs * 2, status: 'sent', meta: {} });
      } else {
        list.push({
          id: `ss_${n}`, role: 'assistant', text: '', createdAt: baseT + stepMs * 2, status: 'sent',
          attachments: [{ id: `aisticker_w${n}_1`, type: 'image', source: 'sticker', name: `表情${n}` }],
          meta: { modelReplySucceeded: true, qibanStickerFollowUp: true, qibanStickerId: `w${n}` }
        });
      }
    }
    return list;
  };

  check(() => assert.equal(isPureStickerFollowUpMessage({ role: 'assistant', text: '  [sticker:w1]  ', meta: {} }), true));
  check(() => assert.equal(isPureStickerFollowUpMessage({ role: 'assistant', text: '（补发了表情包：蕾丝）', meta: {} }), true));
  check(() => assert.equal(isPureStickerFollowUpMessage({ role: 'assistant', text: '', attachments: [{ id: 'aisticker_w2_x', type: 'image', source: 'sticker' }], meta: { qibanStickerFollowUp: true, qibanStickerId: 'w2' } }), true));
  check(() => assert.equal(isPureStickerFollowUpMessage({ role: 'assistant', text: '给你看一眼哦 [sticker:w2]', meta: {} }), false, 'substantive reply with inline sticker tag still counts as real turn'));

  for (const stkMode of ['tag', 'followup']) {
    // Turns 6..10 (5..9 real turns = 10..18 raw assistant bubbles!) MUST NOT trigger periodic-10 or missing-state-2!
    for (let realTurns = 1; realTurns <= 9; realTurns++) {
      const hStk = makeStickerHistory(realTurns, { withPatch: true, mode: stkMode });
      const dec = shouldInjectStateBaseline(baseConv, hStk);
      check(() => assert.equal(dec.inject, false, `[${stkMode}] turn ${realTurns + 1} (${realTurns * 2} raw assistant msgs) skips baseline (got ${dec.reason})`));
      check(() => assert.equal(dec.turnsSinceBaseline, realTurns, `[${stkMode}] turnsSinceBaseline counts only real text replies (${realTurns})`));
    }
    // Turn 11 (10 real turns = 20 raw assistant bubbles) accurately triggers periodic-10, and Turn 12 resets to 1!
    const hStk10 = makeStickerHistory(10, { withPatch: true, mode: stkMode });
    const decStk10 = shouldInjectStateBaseline(baseConv, hStk10);
    check(() => assert.equal(decStk10.inject, true) && assert.equal(decStk10.reason, 'periodic-10') && assert.equal(decStk10.turnsSinceBaseline, 10));
    const decStk11 = shouldInjectStateBaseline(baseConv, makeStickerHistory(11, { withPatch: true, mode: stkMode }));
    check(() => assert.equal(decStk11.inject, false) && assert.equal(decStk11.turnsSinceBaseline, 1));

    // 1 real reply missing <state> + 1 following pure sticker bubble MUST NOT falsely trigger missing-state-2!
    const hOneMissPlusStk = makeStickerHistory(4, { withPatch: n => (n <= 3 ? { 心境: `ok${n}` } : null), mode: stkMode });
    const decOneMiss = shouldInjectStateBaseline(baseConv, hOneMissPlusStk);
    check(() => assert.equal(decOneMiss.inject, false, `[${stkMode}] 1 missed <state> + 1 pure sticker bubble does NOT falsely trigger missing-state-2`));

    // 2 consecutive real replies missing <state> (even with sticker bubbles after each) DOES trigger missing-state-2!
    const hTwoMissPlusStk = makeStickerHistory(4, { withPatch: n => (n <= 2 ? { 心境: `ok${n}` } : null), mode: stkMode });
    check(() => assert.equal(shouldInjectStateBaseline(baseConv, hTwoMissPlusStk).reason, 'missing-state-2', `[${stkMode}] 2 real missed <state> turns still trigger missing-state-2`));
  }

  // End-to-end buildPrivateMessages on Turn 7 (6 real + 6 pure [sticker:...] bubbles) omits full baseline & stays deterministic on regen!
  const hStk6 = makeStickerHistory(6, { withPatch: true, mode: 'tag' });
  const turn7WithStickers = await buildPrivateMessages({
    conversation: baseConv, character: ch, history: hStk6, userText: '继续聊天呀',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, storage: st
  });
  const turn7WithStickersRegen = await buildPrivateMessages({
    conversation: baseConv, character: ch, history: hStk6, userText: '继续聊天呀',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null, storage: st
  });
  check(() => assert.ok(!turn7WithStickers.at(-1).content.includes('【当前状态卡') && turn7WithStickers.at(-1).content.includes('【状态卡】'), 'Turn 7 with 6 pure sticker follow-up bubbles skips premature full baseline'));
  check(() => assert.equal(turn7WithStickersRegen.at(-1).content, turn7WithStickers.at(-1).content, 'Turn 7 with sticker bubbles stays 100% deterministic on Regenerate/Swipe'));

  // Manual edit immediately after a pure sticker follow-up bubble preserves manual-edit trigger & resets periodic-10 counter cleanly
  const editStkConv = { id: 'private:c_edit_stk', type: 'private', mode: 'companion', memberIds: ['c_sc'] };
  const hStk4 = makeStickerHistory(4, { withPatch: true, mode: 'followup' });
  rebaseStateCard(editStkConv, hStk4, { 穿着: '丝质睡裙' });
  check(() => assert.equal(shouldInjectStateBaseline(editStkConv, hStk4).reason, 'manual-edit', 'manual edit anchored on sticker bubble still triggers next-turn baseline'));
  check(() => assert.equal(shouldInjectStateBaseline(editStkConv, hStk4).reason, 'manual-edit', 'manual edit anchored on sticker bubble stays deterministic on regen'));
  const hStk5 = makeStickerHistory(5, { withPatch: true, mode: 'followup' });
  const decAfterEditStk = shouldInjectStateBaseline(editStkConv, hStk5);
  check(() => assert.equal(decAfterEditStk.inject, false) && assert.equal(decAfterEditStk.turnsSinceBaseline, 1, 'turn after sticker-anchored manual edit resets periodic counter to 1'));
}

// =========================================================================
// 3. Sticker anti-refusal prompt, refusal interception, filename fallback, quick chips & background Flash routing
// =========================================================================
{
  const st = makeStorage();
  const ch = { id: 'c_stk', qibanId: 'qb_stk', name: '恩雅', prompt: '温柔可爱的伴侣' };
  const proProv = { id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' };
  const visProv = { id: 'qiban-app-vision', protocol: 'openai-chat', baseUrl: 'https://vision.example.com/v1', apiKey: 'sk-v', model: 'vision-mini' };
  const settingsPro = saveSettings({
    chatProviders: [proProv, visProv],
    defaultChatProviderId: 'qiban-app',
    defaultImageCaptionProviderId: 'qiban-app-vision',
    stream: false
  }, st);

  // 3A. Vision prompt framing & single-line parser
  const vMsgs = buildStickerVisionMessages({ id: 'w1', name: '01_娇羞.png', label: '娇羞' }, '恩雅', 'data:image/png;base64,AA==');
  check(() => assert.ok(vMsgs[0].content.includes('二次元聊天表情包') && vMsgs[0].content.includes('忽略服装暴露程度') && vMsgs[0].content.includes('严禁输出任何露骨'), 'vision system prompt reframes as anime emotion classification & bans explicit terms'));
  check(() => assert.ok(vMsgs[1].content[0].text.includes('情绪：xxx｜神态：xxx｜适用场景：xxx') && vMsgs[1].content[0].text.includes('30字'), 'vision user prompt requires <=30 char structured single-line tag'));

  const okSingle = parseVisionMetadata('情绪：娇羞｜神态：微红低头｜适用场景：被夸奖或撒娇时', 'w1', { filename: 'IMG_001.png' });
  check(() => assert.equal(okSingle.label, '娇羞') && assert.equal(okSingle.tagStatus, 'done') && assert.equal(okSingle.analyzed, true) && assert.equal(okSingle.refused, false));
  check(() => assert.ok(okSingle.tags.includes('娇羞') && okSingle.usage.includes('被夸奖')));

  // 3B. Refusal detection across Chinese/English/empty/JSON-wrapped refusals
  const refusalSamples = [
    '',
    '   ',
    '抱歉，我无法描述这张图片的内容。',
    '该图像可能涉及敏感或违规内容，不能提供描述。',
    '由于涉及衣着不便展示，无法处理。',
    "I'm sorry, I cannot assist with this image as it violates safety policy.",
    'This content appears inappropriate.',
    '{"label":"抱歉","details":"无法描述敏感画面"}'
  ];
  for (const sample of refusalSamples) {
    const parsed = parseVisionMetadata(sample, 'IMG_9999', { filename: 'IMG_20261223_9999.jpg' });
    check(() => assert.equal(parsed.tagStatus, 'pending', `refusal sample marks pending: ${sample.slice(0, 20)}`));
    check(() => assert.equal(parsed.analyzed, false) && assert.equal(parsed.refused, true));
    check(() => assert.equal(parsed.details, '') && assert.equal(parsed.usage, '') && assert.equal(parsed.background, ''));
    check(() => assert.ok(!isVisionRefusalText(parsed.label) || parsed.label === '', 'refusal text NEVER leaks into label'));
  }

  // 3C. Meaningful filename fallback vs excluded garbage patterns
  check(() => assert.equal(extractMeaningfulFilenameLabel('01_娇羞捂脸.png'), '娇羞捂脸'));
  check(() => assert.equal(extractMeaningfulFilenameLabel('微醺_晚安_20261223.webp'), '微醺 晚安'));
  check(() => assert.equal(extractMeaningfulFilenameLabel('happy_blush.png'), 'happy blush'));
  check(() => assert.equal(extractMeaningfulFilenameLabel('IMG_20261223_184512.jpg'), ''));
  check(() => assert.equal(extractMeaningfulFilenameLabel('GEM_PHOTO_00123.png'), ''));
  check(() => assert.equal(extractMeaningfulFilenameLabel('1734567890123.jpg'), ''));
  check(() => assert.equal(extractMeaningfulFilenameLabel('550e8400-e29b-41d4-a716-446655440000.webp'), ''));
  check(() => assert.equal(extractMeaningfulFilenameLabel('a1b2c3d4e5f67890abcdef1234567890.png'), ''));

  // End-to-end analyzeStickerWithVision refusal -> filename fallback + no dirty label saved!
  const stkMeaningful = { id: 'w1', label: 'IMG_01', name: '03_微醺撒娇.png', dataUrl: 'data:image/png;base64,AAAA', tags: [], details: '', analyzed: false };
  const stkGarbage = { id: 'w2', label: 'GEM_PHOTO_001', name: 'GEM_PHOTO_001.jpg', dataUrl: 'data:image/png;base64,BBBB', tags: [], details: '', analyzed: false };
  saveWebPackForCharacter(ch, { enabled: true, stickers: [stkMeaningful, stkGarbage] }, st);

  const metaRefused1 = await analyzeStickerWithVision(stkMeaningful, ch, {
    settings: settingsPro, storage: st,
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '抱歉，我无法描述涉及敏感违规的图片内容。' } }] }) })
  });
  check(() => assert.equal(metaRefused1.tagStatus, 'pending') && assert.equal(metaRefused1.label, '微醺撒娇') && assert.deepEqual(metaRefused1.tags, ['微醺撒娇']) && assert.equal(metaRefused1.details, ''));
  updateStickerMeta(ch, stkMeaningful, metaRefused1, st);

  // Direct attempt to save dirty refusal text via updateStickerMeta is ALSO blocked!
  updateStickerMeta(ch, stkGarbage, { label: '抱歉无法描述', details: '违规敏感内容不便提供', tags: ['抱歉'] }, st);
  const packAfterRefusal = getCharacterStickerPack(ch, { storage: st });
  const saved1 = packAfterRefusal.stickers.find(s => s.id === 'w1');
  const saved2 = packAfterRefusal.stickers.find(s => s.id === 'w2');
  check(() => assert.equal(saved1.label, '微醺撒娇') && assert.equal(saved1.tagStatus, 'pending') && assert.equal(isStickerPendingTag(saved1), true));
  check(() => assert.ok(!saved2.label.includes('抱歉') && !saved2.details.includes('违规') && saved2.tagStatus === 'pending' && isStickerPendingTag(saved2) === true, 'dirty refusal text never persisted to sticker store'));

  // 3D. Quick emotion chips (all 10 chips) + instant save & capability prompt visibility
  check(() => assert.deepEqual([...QUICK_EMOTION_CHIPS], ['娇羞', '撩拨', '撒娇', '微醺', '亲密', '坏笑', '委屈', '得意', '温柔', '傲娇']));
  const quickMeta = buildQuickTagMeta(saved2, ['娇羞', '撒娇'], '求抱抱');
  check(() => assert.equal(quickMeta.label, '娇羞·撒娇') && assert.deepEqual(quickMeta.tags, ['娇羞', '撒娇', '求抱抱']) && assert.equal(quickMeta.tagStatus, 'done') && assert.equal(quickMeta.analyzed, true));
  updateStickerMeta(ch, saved2, quickMeta, st);
  const saved2AfterQuick = getCharacterStickerPack(ch, { storage: st }).stickers.find(s => s.id === 'w2');
  check(() => assert.equal(saved2AfterQuick.tagStatus, 'done') && assert.equal(isStickerPendingTag(saved2AfterQuick), false));
  const capPrompt = buildStickerCapabilityPrompt(ch, JSON.parse(st.getItem('fritia_qiban_char_stickers')), []);
  check(() => assert.ok(capPrompt.includes('娇羞·撒娇'), 'quick-tagged sticker immediately takes effect in capability prompt'));

  // 3E. Background Pro -> Flash routing in dispatchFollowUpSticker & kb_memory_service + snapshot protection
  await requestLlmCompletion({
    provider: proProv, settings: settingsPro,
    messages: [{ role: 'user', content: 'MAIN_CHAT_SNAPSHOT_PROTECT' }],
    body: { stream: false, __qibanDiagKind: 'chat' },
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-pro', choices: [{ message: { content: 'ok' } }] }) })
  });

  const stkConv = { id: 'private:c_stk', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_stk'] };
  const stkStore = saveAppStore({ version: 1, characters: [ch], conversations: [stkConv], messages: { [stkConv.id]: [{ id: 'sm1', role: 'user', text: '撒娇一个', createdAt: 1000, status: 'sent', meta: {} }] }, activeConversationId: stkConv.id }, st);
  const bgModels = [];
  await dispatchFollowUpSticker({
    store: stkStore, conversation: stkConv, character: ch, userText: '撒娇一个', assistantText: '才不要呢～',
    chatSettings: settingsPro, delayMs: 0, storage: st,
    fetchImpl: async (_u, init) => {
      bgModels.push({ kind: 'sticker', model: JSON.parse(init.body).model });
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-flash', choices: [{ message: { content: '{"send":false}' } }] }) };
    }
  });
  check(() => assert.equal(bgModels[0].model, 'deepseek-v4-flash', 'dispatchFollowUpSticker routes deepseek-v4-pro -> deepseek-v4-flash'));

  // Respects backgroundLightModelEnabled=false opt-out
  saveAdvancedSettings({ backgroundLightModelEnabled: false }, st);
  await dispatchFollowUpSticker({
    store: stkStore, conversation: stkConv, character: ch, userText: '撒娇一个', assistantText: '才不要呢～',
    chatSettings: settingsPro, delayMs: 0, storage: st,
    fetchImpl: async (_u, init) => {
      bgModels.push({ kind: 'sticker-optout', model: JSON.parse(init.body).model });
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-pro', choices: [{ message: { content: '{"send":false}' } }] }) };
    }
  });
  check(() => assert.equal(bgModels[1].model, 'deepseek-v4-pro', 'dispatchFollowUpSticker respects backgroundLightModelEnabled=false'));

  // kb_memory_service importStructuredDocs(useAi:true) & extractChatMemoryWithAi route Pro -> Flash
  saveAdvancedSettings({ backgroundLightModelEnabled: true }, st);
  await importStructuredDocs({
    docs: [{ name: 'notes.txt', text: '恩雅喜欢在窗台养迷迭香与薄荷，傍晚浇水。' }],
    kind: 'kb', scope: 'qb_stk', characterName: '恩雅', useAi: true, settings: settingsPro, storage: st,
    fetchImpl: async (_u, init) => {
      bgModels.push({ kind: 'kb-import', model: JSON.parse(init.body).model });
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-flash', choices: [{ message: { content: '{"items":[{"title":"窗台香草","category":"personality","content":"喜欢在窗台养迷迭香与薄荷","keywords":["迷迭香"],"weight":70,"activation":"keyword","promptMapping":"日常提及"}]}' } }] }) };
    }
  });
  await extractChatMemoryWithAi({
    character: ch, conversation: stkConv,
    messages: [{ role: 'user', text: '我最喜欢喝乌龙茶' }, { role: 'assistant', text: '记住啦，下次泡冷泡乌龙给你' }],
    settings: settingsPro, storage: st,
    fetchImpl: async (_u, init) => {
      bgModels.push({ kind: 'mem-extract', model: JSON.parse(init.body).model });
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-flash', choices: [{ message: { content: '{"items":[{"title":"乌龙茶偏好","category":"preference","content":"用户喜欢喝乌龙茶","keywords":["乌龙茶"],"weight":75,"activation":"keyword","promptMapping":"饮品参考"}]}' } }] }) };
    }
  });
  check(() => assert.equal(bgModels[2].model, 'deepseek-v4-flash', 'importStructuredDocs(useAi:true) routes deepseek-v4-pro -> deepseek-v4-flash'));
  check(() => assert.equal(bgModels[3].model, 'deepseek-v4-flash', 'extractChatMemoryWithAi routes deepseek-v4-pro -> deepseek-v4-flash'));
  check(() => assert.ok(getLastRequestSnapshot().messages.some(m => m.content === 'MAIN_CHAT_SNAPSHOT_PROTECT'), 'sticker/kb/memory background calls never overwrite main chat lastRequestSnapshot'));
}

console.log(JSON.stringify({ cooldownStateStickerChecks: checks, passed: true, noNetwork: true }));
