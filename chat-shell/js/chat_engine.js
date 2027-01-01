/* Clean private chat engine: KV-Cache static prefix + unified/structured memory + state card + assistant isolation. */

import {
  DYNAMIC_TAIL_MAX_CHARS, DYNAMIC_TAIL_SAVER_MAX_CHARS,
  attachDynamicTail, dedupeTailBlock, getRecallCooldownSets, recallCooldownKey, recordRecallCooldown,
  searchUnifiedMemory, stripAssistantTags, dispatchAssistantActions
} from '../adapter/kv-cache.js';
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
  STATE_TAIL_MAX_CHARS, STATE_TAIL_SAVER_MAX_CHARS,
  buildStateReminderTail, buildTimeContext, deriveStateCard, formatStateTail, isStateCardEnabled,
  shouldInjectStateBaseline, splitStateBlock
} from './state_card.js';
import { buildMemDeltaBlock, buildThreadNotesBlock, ensureMemEpoch, getEpochPromptText } from './memory_epoch.js';
import { buildRecallLocalTools } from './memory_recall.js';
import { buildAssistantCoreTools, buildNativeRichTools } from './tool_fanout_orchestrator.js';
import { buildRpgDynamicTail } from './rpg_prompt.js';
import { splitRpgBlocks } from './rpg_state.js';
import { resolveRpgContext } from './rpg_store.js';
import { computeDiceFallbackPatch } from './rpg_dice.js';
import { resolveReplyLengthConfig } from './composer_guardrails.js';
import { applyEffectiveModeToSettings, resolveEffectiveMaxTokens } from './mode_params.js';
import { evaluateKbGroundingGuard } from './kb_grounding_guard.js';
import { buildCompletedAssistantMeta, evaluateTruncatedEmptyReply } from './reply_truncation_guard.js';
import { beginReplyStreamingTts, cancelStreamingTts, feedStreamingTtsAccumulated, finishStreamingTts } from './tts_stream_service.js';

export { buildSystemPrompt, formatUserContentForModel, buildContinueContext, continuePrivateMessageReply };

const GAL_TIME_HINT_RE = /(?:清晨|上午|中午|下午|傍晚|夜晚|深夜|\d{1,2}[:：]\d{2})/;
const contentTextLen = c => (typeof c === 'string' ? c.length : (Array.isArray(c) ? c.reduce((n, p) => n + (p?.type === 'text' ? String(p.text || '').length : 0), 0) : 0));

export async function buildPrivateMessages({
  conversation, character, history = [], userText = '', userMessage = null, historyLimit = 80, advancedSettings = null,
  replyLength = '', skipCompanionTuning = false, onTelemetry = null,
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
  const lengthCfg = isAssistant && skipCompanionTuning
    ? resolveReplyLengthConfig(convEff, { presetId: 'default', storage })
    : resolveReplyLengthConfig(convEff, { presetId: replyLength, storage });
  let currentContent = await formatUserContentForModel(q, userMessage?.attachments || [], { includeImages: true });
  const baseUserLen = contentTextLen(currentContent);
  let baseReason = isRpg ? 'rpg' : (isAssistant ? 'office' : 'off'), cdKb = 0, cdFts = 0;
  if (isRpg) {
    const rpgTailBlocks = await buildRpgDynamicTail({ conversation, messages: prior, query: q, userMessage, searchMemory, storage });
    if (lengthCfg.tailInstruction) rpgTailBlocks.push({ text: lengthCfg.tailInstruction, priority: 100, preserve: true });
    currentContent = attachDynamicTail(currentContent, rpgTailBlocks);
  } else if (isCompanion) {
    const adv = advancedSettings || getAdvancedSettings(storage);
    const tailSaver = adv.tailSaverEnabled === true;
    const tailMaxChars = tailSaver ? DYNAMIC_TAIL_SAVER_MAX_CHARS : DYNAMIC_TAIL_MAX_CHARS;
    const cdKey = recallCooldownKey(convEff);
    const sumAnchor = String(convEff?.qibanSummaryUpToId || '') || String(convEff?.qibanSummaryUpdatedAt || '');
    const cd = getRecallCooldownSets(cdKey, { prior, currentMsgId: currentId, summaryAnchor: sumAnchor });
    cdKb = cd.kbIds.size; cdFts = cd.ftsIds.size;
    const selectedKbIds = [], selectedFtsIds = [];
    const [unifiedBlock, dynamicKb] = await Promise.all([
      searchMemory ? searchMemory({ query: q, personaId: personaIdOf(character), scope: 'private', ...(tailSaver ? { limit: 3 } : {}), excludeIds: cd.ftsIds, onSelectedIds: ids => selectedFtsIds.push(...ids) }) : '',
      kbBuilder ? kbBuilder({ character, query: q, history: prior, mode: 'dynamic', ...(tailSaver ? { maxTotalChars: 500 } : {}), excludeIds: cd.kbIds, onSelectedIds: ids => selectedKbIds.push(...ids), storage }) : ''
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
    const cardOn = isSoul && isStateCardEnabled(convEff, prefs);
    const derivedCard = cardOn ? deriveStateCard(convEff, prior) : null;
    const baselineRes = cardOn ? shouldInjectStateBaseline(convEff, prior) : { inject: false, reason: 'off' };
    baseReason = cardOn ? (baselineRes.reason || (baselineRes.inject ? 'inject' : 'skip')) : 'off';
    const stateCardTail = cardOn && baselineRes.inject
      ? formatStateTail(derivedCard, { maxChars: tailSaver ? STATE_TAIL_SAVER_MAX_CHARS : STATE_TAIL_MAX_CHARS })
      : '';
    const stateReminderTail = cardOn ? buildStateReminderTail(derivedCard, prefs) : '';
    const epochText = isSoul ? getEpochPromptText(convEff) : '';
    const dedupedDynamicKb = dedupeTailBlock(dynamicKb, [epochText, memDelta, threadNotes, galDynamic]);
    const dedupedUnified = dedupeTailBlock(unifiedBlock, [epochText, memDelta, threadNotes, galDynamic, dedupedDynamicKb]);
    recordRecallCooldown(cdKey, {
      turn: cd.currentTurn, msgId: currentId, summaryAnchor: sumAnchor,
      kbIds: dedupedDynamicKb ? selectedKbIds : [],
      ftsIds: dedupedUnified ? selectedFtsIds : []
    });
    currentContent = attachDynamicTail(currentContent, [
      { text: galDynamic, priority: 50 },
      { text: dedupedUnified, priority: 20 },
      { text: dedupedDynamicKb, priority: 35 },
      { text: memDelta, priority: 70 },
      { text: threadNotes, priority: 65 },
      { text: stateCardTail, priority: 100, preserve: true },
      { text: timeCtx, priority: 80 },
      { text: stateReminderTail, priority: 100, preserve: true },
      { text: lengthCfg.tailInstruction, priority: 100, preserve: true }
    ], { maxChars: tailMaxChars });
  } else if (lengthCfg.tailInstruction) {
    currentContent = attachDynamicTail(currentContent, [{ text: lengthCfg.tailInstruction, priority: 100, preserve: true }]);
  }
  onTelemetry?.({ tailChars: Math.max(0, contentTextLen(currentContent) - baseUserLen), baseReason, cdKb, cdFts, lenId: lengthCfg.id || 'default' });
  return [{ role: 'system', content: system }, ...summaryAnchor, ...recent, { role: 'user', content: currentContent }];
}

export async function requestCharacterReply({
  store, conversation, character, userText = '', userMessage = null, assistantMessageId = '', chatSettings = null, reasoningEffort = '',
  depth0Config = null, proOnce = null, proConfig = null, replyLength = '', mcpConfig = null, signal = null, onDelta = null, onTelemetry = null,
  searchMemory = searchUnifiedMemory, kbBuilder = buildStructuredPromptBlock,
  stickerPromptBuilder = buildCharacterStickerPrompt, galContextBuilder = getGalSystemContext,
  galDynamicBuilder = getGalDynamicContext, date = new Date(),
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const baseSettings = chatSettings || getSettings(storage);
  const { effParams, effectiveSettings, effectiveAdvanced } = applyEffectiveModeToSettings(baseSettings, conversation, { advancedSettings: getAdvancedSettings(storage) });
  const { settings, provider, proApplied } = consumeProOnce(effectiveSettings, { proOnce, proConfig, storage });
  const isAssistant = conversation?.mode === 'assistant', isRpg = conversation?.mode === 'rpg', isCompanion = !isAssistant && !isRpg;
  const effEffort = reasoningEffort || effParams.reasoningEffort || 'disabled';
  const lengthCfg = isAssistant && effParams.skipCompanionTuning
    ? resolveReplyLengthConfig(conversation, { presetId: 'default', reasoningEffort: effEffort, storage })
    : resolveReplyLengthConfig(conversation, { presetId: replyLength, reasoningEffort: effEffort, storage });
  const messages = await buildPrivateMessages({
    conversation, character, history: getConversationMessages(store, conversation.id),
    userText, userMessage, historyLimit: effectiveAdvanced.historyLimit, advancedSettings: effectiveAdvanced,
    replyLength: lengthCfg.id, skipCompanionTuning: effParams.skipCompanionTuning, onTelemetry, searchMemory, kbBuilder,
    stickerPromptBuilder, galContextBuilder, galDynamicBuilder, storage, date
  });
  const recallTools = isCompanion && isSoulConversation(conversation)
    ? buildRecallLocalTools({ conversation, character, storage, searchUnified: searchMemory })
    : [];
  const richTools = buildNativeRichTools({ conversation, storage, fetchImpl });
  const assistTools = buildAssistantCoreTools({ conversation, store, messageId: assistantMessageId, storage, fetchImpl });
  const localTools = [...recallTools, ...richTools, ...assistTools];
  return runLlmWithMcpTools({
    settings, provider, messages, reasoningEffort: effEffort,
    depth0Config, isAssistant: !isCompanion, proApplied,
    maxTokens: resolveEffectiveMaxTokens(baseSettings, conversation, { reasoningEffort: effEffort, lengthCfg }),
    conversation, mcpConfig, localTools: localTools.length ? localTools : null,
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
  const streamTurnId = beginReplyStreamingTts({ turnId: typingId, conversation, character, storage });
  try {
    let lastTick = 0, sawText = false, turnTelem = null;
    const result = await requestCharacterReply({ store: nextStore, conversation, character, userText: text || userMessage?.text || '',
      userMessage, assistantMessageId: typingId, chatSettings, reasoningEffort, signal, fetchImpl, storage, onTelemetry: t => { turnTelem = t; },
      onDelta: delta => {
        if (streamTurnId && delta?.text) feedStreamingTtsAccumulated(streamTurnId, delta.text);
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
    const trunc = evaluateTruncatedEmptyReply({
      text: finalText, reasoning: result.reasoning, finishReason: result.finishReason,
      usage: result.usage, maxTokens: result.maxTokens, isAssistant
    });
    const savedTs = now();
    const replyText = finalText || (trunc.truncatedEmpty ? trunc.notice : '（空回复）');
    const kbGuard = isAssistant
      ? evaluateKbGroundingGuard({ conversation, toolCalls: result.toolCalls, text: replyText, storage })
      : null;
    if (streamTurnId) {
      await finishStreamingTts(streamTurnId, {
        rawReply, finalText: replyText, message: { id: typingId, text: replyText }, conversation, character, storage
      }).catch(() => {});
    }
    const loaded = loadAppStore(storage);
    if (loaded.conversations.length > 0 && !loaded.conversations.some(c => c.id === conversation.id)) return finalText;
    const baseStore = loaded.conversations.some(c => c.id === conversation.id) ? loaded : store;
    const meta = buildCompletedAssistantMeta({
      result, replyText, trunc, kbGuard, savedTs,
      statePatch: stateRes.patch, rpgPatch: rpgRes.patch, rpgChoices: rpgRes.choices, galExpressionId: galRes.expressionId
    });
    let mergedStore = upsertMessage(baseStore, conversation.id, {
      ...typingMsg, text: replyText, status: 'sent', createdAt: savedTs, meta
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
    if (isCompanion && globalThis.window?.QibanNative?.available && !globalThis.window?.QibanAndroid) {
      globalThis.window.QibanNative.call('recordInteraction', { cardID: character?.qibanId || '', characterName: character?.name || '', userText: text || userMessage?.text || '' }).catch(() => {});
    }
    const telemTag = turnTelem ? ` · tail:${turnTelem.tailChars} · base:${turnTelem.baseReason} · cd:-${turnTelem.cdKb}kb/-${turnTelem.cdFts}fts · len:${turnTelem.lenId}` : '';
    recordDiagEvent({ kind: 'chat', ok: true, model: result.model || '', totalMs: Date.now() - turnStart, detail: `${isAssistant ? 'office' : (isRpg ? 'rpg' : 'companion')} · ${replyText.length}字${telemTag}${result.toolCalls?.length ? ` · MCP×${result.toolCalls.length}` : ''}` });
    return finalText;
  } catch (error) {
    const isAbort = error?.name === 'AbortError';
    if (streamTurnId) void cancelStreamingTts(streamTurnId, isAbort ? 'stream_abort' : 'stream_error');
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
