/* Clean private chat engine: KV-Cache static prefix + unified/structured memory + state card + assistant isolation. */

import { attachDynamicTail, searchUnifiedMemory, stripAssistantTags, dispatchAssistantActions } from '../adapter/kv-cache.js';
import { buildStructuredPromptBlock } from '../adapter/kb-memory-core.js';
import { appendMessage, createId, getConversationMessages, loadAppStore, now, saveAppStore, updateMessage } from './storage.js';
import { consumeProOnce, getAdvancedSettings, getSettings } from './settings.js';
import { applyCharacterStickerReply, buildCharacterStickerPrompt, dispatchFollowUpSticker, formatHistoryStickerHint } from './sticker_service.js';
import { extractActiveGalExpression, getGalDynamicContext, getGalSystemContext } from './gal_service.js';
import { buildSummaryAnchorMessages, sliceHistoryWithSummary } from './context_summary.js';
import { runLlmWithMcpTools } from './mcp_loop.js';
import { recordDiagEvent } from './diag_logger.js';
import { buildSystemPrompt, formatUserContentForModel } from './prompt_builder.js';
import { buildContinueContext, continuePrivateMessageReply } from './chat_continue.js';
import { isSoulConversation, loadSoulPrefs, personaIdOf } from './soul_store.js';
import {
  buildTimeContext, deriveStateCard, formatStateTail, isStateCardEnabled, splitStateBlock
} from './state_card.js';

export { buildSystemPrompt, formatUserContentForModel, buildContinueContext, continuePrivateMessageReply };

const GAL_TIME_HINT_RE = /(?:清晨|上午|中午|下午|傍晚|夜晚|深夜|\d{1,2}[:：]\d{2})/;

export async function buildPrivateMessages({
  conversation, character, history = [], userText = '', userMessage = null, historyLimit = 80,
  searchMemory = searchUnifiedMemory, kbBuilder = buildStructuredPromptBlock,
  stickerPromptBuilder = buildCharacterStickerPrompt, galContextBuilder = getGalSystemContext,
  galDynamicBuilder = getGalDynamicContext, storage = globalThis.localStorage, date = new Date()
} = {}) {
  const isAssistant = conversation?.mode === 'assistant';
  const isSoul = isSoulConversation(conversation);
  const prefs = isSoul ? loadSoulPrefs(storage) : null;
  const system = buildSystemPrompt({
    character, conversation, kbBuilder, stickerPromptBuilder, galContextBuilder, soulPrefs: prefs, storage
  });
  const currentId = userMessage?.id || '';
  const prior = (history || []).filter(m => m && (!currentId || m.id !== currentId) && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error');
  const sliced = sliceHistoryWithSummary(prior, conversation, historyLimit);
  const recent = [];
  for (const item of sliced.messages) {
    const hinted = !isAssistant && item.role === 'assistant' ? formatHistoryStickerHint(item) : item;
    const content = item.role === 'user'
      ? await formatUserContentForModel(item.text || '', item.attachments || [], { includeImages: false })
      : String(hinted.text || '');
    if (typeof content === 'string' ? content.trim() : content.length) recent.push({ role: item.role, content });
  }
  const summaryAnchor = buildSummaryAnchorMessages(sliced.summaryBlock, recent[0]?.role || 'user');
  const q = userText || userMessage?.text || '';
  let currentContent = await formatUserContentForModel(q, userMessage?.attachments || [], { includeImages: true });
  if (!isAssistant) {
    const [unifiedBlock, dynamicKb] = await Promise.all([
      searchMemory ? searchMemory({ query: q, personaId: personaIdOf(character), scope: 'private' }) : '',
      kbBuilder ? kbBuilder({ character, query: q, history: prior, mode: 'dynamic' }) : ''
    ]);
    const galDynamic = galDynamicBuilder
      ? galDynamicBuilder(character, { isAssistant: false, conversationId: conversation?.id || '', storage, date })
      : '';
    const timeCtx = isSoul && prefs?.timeAware !== false
      ? buildTimeContext({ conversation, messages: prior, date, galHasTimeHint: GAL_TIME_HINT_RE.test(galDynamic) })
      : '';
    const stateCardTail = isSoul && isStateCardEnabled(conversation, prefs)
      ? formatStateTail(deriveStateCard(conversation, prior))
      : '';
    currentContent = attachDynamicTail(currentContent, [galDynamic, unifiedBlock, dynamicKb, timeCtx, stateCardTail]);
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
  const isAssistant = conversation?.mode === 'assistant';
  const messages = await buildPrivateMessages({
    conversation, character, history: getConversationMessages(store, conversation.id),
    userText, userMessage, historyLimit: getAdvancedSettings(storage).historyLimit, searchMemory, kbBuilder,
    stickerPromptBuilder, galContextBuilder, galDynamicBuilder, storage, date
  });
  return runLlmWithMcpTools({
    settings, provider, messages, reasoningEffort: reasoningEffort || settings.reasoningEffort || 'disabled',
    depth0Config, isAssistant, proApplied, conversation, mcpConfig, signal, onDelta, fetchImpl, storage
  });
}

const upsertMessage = (base, cid, msg) =>
  (getConversationMessages(base, cid).some(m => m.id === msg.id) ? updateMessage(base, cid, msg.id, msg) : appendMessage(base, cid, msg));

export async function completePrivateMessageReply({
  store = loadAppStore(), conversation, character, userMessage, text = '',
  chatSettings = null, reasoningEffort = '', signal = null, onStore = null, onDelta = null,
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const isAssistant = conversation?.mode === 'assistant';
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
    const afterAct = isAssistant ? rawReply : stripAssistantTags(rawReply);
    const prefs = isSoulConversation(conversation) ? loadSoulPrefs(storage) : null;
    const cardOn = Boolean(prefs && isStateCardEnabled(conversation, prefs));
    const stateRes = cardOn ? splitStateBlock(afterAct, prefs) : { text: afterAct, patch: null };
    const galRes = extractActiveGalExpression(stateRes.text, character, { isAssistant });
    const stickerRes = applyCharacterStickerReply(galRes.text, character, { isAssistant, storage });
    const finalText = stickerRes.text;
    if (!isAssistant) {
      void dispatchAssistantActions({ text: rawReply, personaId: personaIdOf(character), characterName: character?.name || '' });
    }
    const savedTs = now(), replyText = finalText || '（空回复）';
    const loaded = loadAppStore(storage);
    const baseStore = loaded.conversations.some(c => c.id === conversation.id) ? loaded : store;
    const swipeEntry = {
      text: replyText, reasoning: result.reasoning || '', model: result.model || '', createdAt: savedTs,
      ...(stateRes.patch ? { statePatch: stateRes.patch } : {})
    };
    let mergedStore = upsertMessage(baseStore, conversation.id, {
      ...typingMsg, text: replyText, status: 'sent', createdAt: savedTs,
      meta: {
        modelReplySucceeded: true,
        swipes: [swipeEntry],
        swipeIndex: 0,
        ...(stateRes.patch ? { qibanStatePatch: stateRes.patch } : {}),
        ...(galRes.expressionId ? { qibanGalExpression: galRes.expressionId } : {}),
        ...(result.model ? { model: result.model } : {}),
        ...(result.proApplied ? { proOverride: true } : {}),
        ...(result.toolCalls?.length ? { toolCalls: result.toolCalls } : {}),
        ...(result.reasoning ? { reasoning: result.reasoning, reasoningProvider: result.reasoningProvider } : {})
      }
    });
    if (cardOn && stateRes.patch) {
      const targetConv = (mergedStore.conversations || []).find(c => c.id === conversation.id);
      if (targetConv) deriveStateCard(targetConv, getConversationMessages(mergedStore, conversation.id));
    }
    nextStore = saveAppStore(mergedStore, storage);
    onStore?.(nextStore, { phase: 'final' });
    if (!isAssistant && galRes.expressionId) globalThis.window?.QibanNative?.playGalExpression?.(galRes.expressionId);
    if (!isAssistant) {
      void dispatchFollowUpSticker({
        store: nextStore, conversation, character, userText: text || userMessage?.text || '',
        assistantText: replyText, presetSticker: stickerRes.matchedSticker, chatSettings, onStore, storage
      });
    }
    if (!isAssistant && globalThis.window?.QibanNative?.available) {
      globalThis.window.QibanNative.call('recordInteraction', { cardID: character?.qibanId || '', characterName: character?.name || '', userText: text || userMessage?.text || '' }).catch(() => {});
    }
    recordDiagEvent({ kind: 'chat', ok: true, model: result.model || '', totalMs: Date.now() - turnStart, detail: `${isAssistant ? 'office' : 'companion'} · ${replyText.length}字${result.toolCalls?.length ? ` · MCP×${result.toolCalls.length}` : ''}` });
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
