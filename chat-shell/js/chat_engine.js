/* Clean private chat engine: KV-Cache static prefix + unified/structured memory + state card + assistant isolation. */

import { attachDynamicTail, dedupeTailBlock, searchUnifiedMemory, stripAssistantTags, dispatchAssistantActions } from '../adapter/kv-cache.js';
import { buildStructuredPromptBlock, loadStructuredItems } from '../adapter/kb-memory-core.js';
import { appendMessage, createId, getConversationMessages, loadAppStore, now, saveAppStore, updateMessage } from './storage.js';
import { consumeProOnce, getAdvancedSettings, getSettings } from './settings.js';
import { applyCharacterStickerReply, buildCharacterStickerPrompt, dispatchFollowUpSticker, formatHistoryStickerHint } from './sticker_service.js';
import { extractActiveGalExpression, getGalDynamicContext, getGalSystemContext } from './gal_service.js';
import { buildSummaryAnchorMessages, sliceHistoryWithSummary } from './context_summary.js';
import { runLlmWithMcpTools } from './mcp_loop.js';
import { recordDiagEvent } from './diag_logger.js';
import { buildSystemPrompt, formatUserContentForModel } from './prompt_builder.js';
import { buildContinueContext, continuePrivateMessageReply } from './chat_continue.js';
import { isSoulConversation, loadSoulPrefs, loadSoulVault, personaIdOf } from './soul_store.js';
import {
  buildTimeContext, deriveStateCard, formatStateTail, isStateCardEnabled, splitStateBlock
} from './state_card.js';
import { buildMemDeltaBlock, buildThreadNotesBlock, ensureMemEpoch, getEpochPromptText } from './memory_epoch.js';
import { buildRecallLocalTools } from './memory_recall.js';
import { buildRpgDynamicTail } from './rpg_prompt.js';
import { splitRpgBlocks } from './rpg_state.js';
import { resolveRpgContext } from './rpg_store.js';
import { computeDiceFallbackPatch } from './rpg_dice.js';

export { buildSystemPrompt, formatUserContentForModel, buildContinueContext, continuePrivateMessageReply };

const GAL_TIME_HINT_RE = /(?:清晨|上午|中午|下午|傍晚|夜晚|深夜|\d{1,2}[:：]\d{2})/;

export async function buildPrivateMessages({
  conversation, character, history = [], userText = '', userMessage = null, historyLimit = 80,
  searchMemory = searchUnifiedMemory, kbBuilder = buildStructuredPromptBlock,
  stickerPromptBuilder = buildCharacterStickerPrompt, galContextBuilder = getGalSystemContext,
  galDynamicBuilder = getGalDynamicContext, storage = globalThis.localStorage, date = new Date()
} = {}) {
  const isAssistant = conversation?.mode === 'assistant', isRpg = conversation?.mode === 'rpg', isCompanion = !isAssistant && !isRpg;
  const isSoul = isSoulConversation(conversation);
  const prefs = isSoul ? loadSoulPrefs(storage) : null;
  const currentId = userMessage?.id || '';
  const prior = (history || []).filter(m => m && (!currentId || m.id !== currentId) && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error');
  let lastMessageAt = 0;
  for (let i = prior.length - 1; i >= 0; i--) {
    const ts = Number(prior[i]?.createdAt) || 0;
    if (ts > 0) { lastMessageAt = ts; break; }
  }
  const pid = personaIdOf(character) || String(conversation?.memberIds?.[0] || '');
  const memItems = isSoul ? loadStructuredItems('memory', storage) : [];
  const dir = isSoul && pid ? loadSoulVault(storage)?.personas?.[pid]?.directory || null : null;
  const epochRes = isSoul
    ? ensureMemEpoch({ conversation, character, memItems, directory: dir, lastMessageAt, date, storage })
    : { refreshed: false, epoch: null };
  const convEff = epochRes.refreshed && Object.isFrozen(conversation) ? { ...conversation, qibanMemEpoch: epochRes.epoch } : conversation;
  const system = buildSystemPrompt({
    character, conversation: convEff, kbBuilder, stickerPromptBuilder, galContextBuilder, soulPrefs: prefs, storage
  });
  const sliced = sliceHistoryWithSummary(prior, convEff, historyLimit);
  const recent = [];
  for (const item of sliced.messages) {
    const hinted = isCompanion && item.role === 'assistant' ? formatHistoryStickerHint(item) : item;
    const content = item.role === 'user'
      ? await formatUserContentForModel(item.text || '', item.attachments || [], { includeImages: false })
      : String(hinted.text || '');
    if (typeof content === 'string' ? content.trim() : content.length) recent.push({ role: item.role, content });
  }
  const summaryAnchor = buildSummaryAnchorMessages(sliced.summaryBlock, recent[0]?.role || 'user');
  const q = userText || userMessage?.text || '';
  let currentContent = await formatUserContentForModel(q, userMessage?.attachments || [], { includeImages: true });
  if (isRpg) {
    const rpgTailBlocks = await buildRpgDynamicTail({ conversation, messages: prior, query: q, searchMemory, storage });
    currentContent = attachDynamicTail(currentContent, rpgTailBlocks);
  } else if (isCompanion) {
    const [unifiedBlock, dynamicKb] = await Promise.all([
      searchMemory ? searchMemory({ query: q, personaId: personaIdOf(character), scope: 'private' }) : '',
      kbBuilder ? kbBuilder({ character, query: q, history: prior, mode: 'dynamic', storage }) : ''
    ]);
    const galDynamic = galDynamicBuilder
      ? galDynamicBuilder(character, { isAssistant: false, conversationId: conversation?.id || '', storage, date })
      : '';
    const nowMs = date instanceof Date && !Number.isNaN(date.getTime()) ? date.getTime() : Date.now();
    const memDelta = isSoul
      ? buildMemDeltaBlock({ epoch: epochRes.epoch, directory: dir, memItems, pid, characterId: character?.id || '', limit: 5, now: nowMs })
      : '';
    const threadNotes = isSoul ? buildThreadNotesBlock(convEff) : '';
    const timeCtx = isSoul && prefs?.timeAware !== false
      ? buildTimeContext({ conversation: convEff, messages: prior, date, galHasTimeHint: GAL_TIME_HINT_RE.test(galDynamic) })
      : '';
    const stateCardTail = isSoul && isStateCardEnabled(convEff, prefs)
      ? formatStateTail(deriveStateCard(convEff, prior))
      : '';
    const epochText = isSoul ? getEpochPromptText(convEff) : '';
    const dedupedDynamicKb = dedupeTailBlock(dynamicKb, [epochText, memDelta, threadNotes, galDynamic]);
    const dedupedUnified = dedupeTailBlock(unifiedBlock, [epochText, memDelta, threadNotes, galDynamic, dedupedDynamicKb]);
    currentContent = attachDynamicTail(currentContent, [
      { text: galDynamic, priority: 50 },
      { text: dedupedUnified, priority: 20 },
      { text: dedupedDynamicKb, priority: 35 },
      { text: memDelta, priority: 70 },
      { text: threadNotes, priority: 65 },
      { text: stateCardTail, priority: 100, preserve: true },
      { text: timeCtx, priority: 80 }
    ]);
  }
  return [{ role: 'system', content: system }, ...summaryAnchor, ...recent, { role: 'user', content: currentContent }];
}

export async function requestCharacterReply({
  store, conversation, character, userText = '', userMessage = null, chatSettings = null, reasoningEffort = '',
  depth0Config = null, proOnce = null, proConfig = null, mcpConfig = null, signal = null, onDelta = null,
  searchMemory = searchUnifiedMemory, kbBuilder = buildStructuredPromptBlock,
  stickerPromptBuilder = buildCharacterStickerPrompt, galContextBuilder = getGalSystemContext,
  galDynamicBuilder = getGalDynamicContext, date = new Date(),
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const baseSettings = chatSettings || getSettings(storage);
  const { settings, provider, proApplied } = consumeProOnce(baseSettings, { proOnce, proConfig, storage });
  const isAssistant = conversation?.mode === 'assistant', isRpg = conversation?.mode === 'rpg', isCompanion = !isAssistant && !isRpg;
  const messages = await buildPrivateMessages({
    conversation, character, history: getConversationMessages(store, conversation.id),
    userText, userMessage, historyLimit: getAdvancedSettings(storage).historyLimit, searchMemory, kbBuilder,
    stickerPromptBuilder, galContextBuilder, galDynamicBuilder, storage, date
  });
  const localTools = isCompanion && isSoulConversation(conversation)
    ? buildRecallLocalTools({ conversation, character, storage, searchUnified: searchMemory })
    : null;
  return runLlmWithMcpTools({
    settings, provider, messages, reasoningEffort: reasoningEffort || settings.reasoningEffort || 'disabled',
    depth0Config, isAssistant: !isCompanion, proApplied, conversation, mcpConfig, localTools: localTools?.length ? localTools : null,
    signal, onDelta, fetchImpl, storage
  });
}

const upsertMessage = (base, cid, msg) =>
  (getConversationMessages(base, cid).some(m => m.id === msg.id) ? updateMessage(base, cid, msg.id, msg) : appendMessage(base, cid, msg));

export async function completePrivateMessageReply({
  store = loadAppStore(), conversation, character, userMessage, text = '',
  chatSettings = null, reasoningEffort = '', signal = null, onStore = null, onDelta = null,
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const isAssistant = conversation?.mode === 'assistant', isRpg = conversation?.mode === 'rpg', isCompanion = !isAssistant && !isRpg;
  const typingId = createId('msg');
  const typingMsg = {
    id: typingId, role: 'assistant', speakerId: character?.id || 'assistant',
    speakerName: character?.name || conversation?.title || '助手', text: '', attachments: [], createdAt: now(), status: 'typing', meta: {}
  };
  let nextStore = appendMessage(store, conversation.id, typingMsg);
  onStore?.(nextStore, { phase: 'typing' });
  const turnStart = Date.now();
  try {
    let lastTick = 0, sawText = false;
    const result = await requestCharacterReply({
      store: nextStore, conversation, character, userText: text || userMessage?.text || '',
      userMessage, chatSettings, reasoningEffort, signal, fetchImpl, storage,
      onDelta: delta => {
        const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const firstText = Boolean(delta.text) && !sawText;
        const hasToolUpdate = Boolean(delta.toolCalls?.length);
        if (!firstText && !hasToolUpdate && t - lastTick < 40) return;
        if (delta.text) sawText = true;
        lastTick = t;
        onDelta?.(typingId, delta);
      }
    });
    const rawReply = String(result.text || '').trim();
    const afterAct = isCompanion ? stripAssistantTags(rawReply) : rawReply;
    const prefs = isSoulConversation(conversation) ? loadSoulPrefs(storage) : null;
    const cardOn = Boolean(prefs && isStateCardEnabled(conversation, prefs));
    const stateRes = cardOn ? splitStateBlock(afterAct, prefs) : { text: afterAct, patch: null };
    const rpgCtx = isRpg ? resolveRpgContext(conversation, storage) : { campaign: null, slot: null };
    const rpgRes = isRpg ? splitRpgBlocks(stateRes.text, rpgCtx.campaign?.fields || []) : { text: stateRes.text, patch: null, choices: [] };
    if (isRpg && userMessage?.meta?.qibanRpgDice?.fallbackEnabled && userMessage.meta.qibanRpgDice.fieldKey) {
      const df = (rpgCtx.campaign?.fields || []).find(f => f.key === userMessage.meta.qibanRpgDice.fieldKey);
      if (df && !rpgRes.patch?.[df.key]) {
        const fb = computeDiceFallbackPatch({ field: df, tierId: userMessage.meta.qibanRpgDice.tierId });
        if (fb) rpgRes.patch = { ...(rpgRes.patch || {}), ...fb };
      }
    }
    const galRes = extractActiveGalExpression(rpgRes.text, character, { isAssistant: !isCompanion });
    const stickerRes = applyCharacterStickerReply(galRes.text, character, { isAssistant: !isCompanion, storage });
    const finalText = stickerRes.text;
    if (isCompanion) {
      void dispatchAssistantActions({ text: rawReply, personaId: personaIdOf(character), characterName: character?.name || '' });
    }
    const savedTs = now(), replyText = finalText || '（空回复）';
    const loaded = loadAppStore(storage);
    const baseStore = loaded.conversations.some(c => c.id === conversation.id) ? loaded : store;
    const swipeEntry = {
      text: replyText, reasoning: result.reasoning || '', model: result.model || '', createdAt: savedTs,
      ...(stateRes.patch ? { statePatch: stateRes.patch } : {}),
      ...(rpgRes.patch ? { rpgPatch: rpgRes.patch } : {}),
      ...(rpgRes.choices?.length ? { rpgChoices: rpgRes.choices } : {})
    };
    let mergedStore = upsertMessage(baseStore, conversation.id, {
      ...typingMsg, text: replyText, status: 'sent', createdAt: savedTs,
      meta: {
        modelReplySucceeded: true,
        swipes: [swipeEntry],
        swipeIndex: 0,
        ...(stateRes.patch ? { qibanStatePatch: stateRes.patch } : {}),
        ...(rpgRes.patch ? { qibanRpgPatch: rpgRes.patch } : {}),
        ...(rpgRes.choices?.length ? { qibanRpgChoices: rpgRes.choices } : {}),
        ...(galRes.expressionId ? { qibanGalExpression: galRes.expressionId } : {}),
        ...(result.model ? { model: result.model } : {}),
        ...(result.proApplied ? { proOverride: true } : {}),
        ...(result.toolCalls?.length ? { toolCalls: result.toolCalls } : {}),
        ...(result.reasoning ? { reasoning: result.reasoning, reasoningProvider: result.reasoningProvider } : {})
      }
    });
    const targetConv = (mergedStore.conversations || []).find(c => c.id === conversation.id);
    if (targetConv) {
      if (cardOn && stateRes.patch) deriveStateCard(targetConv, getConversationMessages(mergedStore, conversation.id));
      if (conversation.qibanMemEpoch) targetConv.qibanMemEpoch = conversation.qibanMemEpoch;
    }
    nextStore = saveAppStore(mergedStore, storage);
    onStore?.(nextStore, { phase: 'final' });
    if (isCompanion && galRes.expressionId) globalThis.window?.QibanNative?.playGalExpression?.(galRes.expressionId);
    if (isCompanion) {
      void dispatchFollowUpSticker({
        store: nextStore, conversation, character, userText: text || userMessage?.text || '',
        assistantText: replyText, presetSticker: stickerRes.matchedSticker, chatSettings, onStore, storage
      });
    }
    if (isCompanion && globalThis.window?.QibanNative?.available) {
      globalThis.window.QibanNative.call('recordInteraction', { cardID: character?.qibanId || '', characterName: character?.name || '', userText: text || userMessage?.text || '' }).catch(() => {});
    }
    recordDiagEvent({ kind: 'chat', ok: true, model: result.model || '', totalMs: Date.now() - turnStart, detail: `${isAssistant ? 'office' : (isRpg ? 'rpg' : 'companion')} · ${replyText.length}字${result.toolCalls?.length ? ` · MCP×${result.toolCalls.length}` : ''}` });
    return finalText;
  } catch (error) {
    const isAbort = error?.name === 'AbortError';
    recordDiagEvent({ kind: 'chat', ok: false, totalMs: Date.now() - turnStart, error: isAbort ? 'aborted' : String(error?.message || error) });
    const loaded = loadAppStore(storage);
    const baseStore = loaded.conversations.some(c => c.id === conversation.id) ? loaded : store;
    nextStore = saveAppStore(upsertMessage(baseStore, conversation.id, {
      ...typingMsg, text: isAbort ? '已停止生成。' : `请求失败：${error?.message || '未知错误'}`, status: 'error', meta: { error: String(error?.message || error) }
    }), storage);
    onStore?.(nextStore, { phase: 'final' });
    if (!isAbort) throw error;
    return '';
  }
}
