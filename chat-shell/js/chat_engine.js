/* Clean private chat engine: KV-Cache static prefix + unified/structured memory + assistant mode isolation. */

import { attachDynamicTail, searchUnifiedMemory, stripAssistantTags, dispatchAssistantActions } from '../adapter/kv-cache.js';
import { buildStructuredPromptBlock } from '../adapter/kb-memory-core.js';
import { appendMessage, createId, getConversationMessages, loadAppStore, now, saveAppStore, updateMessage } from './storage.js';
import { consumeProOnce, getAdvancedSettings, getSettings } from './settings.js';
import { getMediaDataUrl, isMediaRef } from './media_store.js';
import { requestLlmCompletion } from './llm_request.js';
import { CONTINUE_INSTRUCTION, buildContinueMessages, mergeContinuedReply } from './message_actions.js';
import { applyCharacterStickerReply, buildCharacterStickerPrompt, dispatchFollowUpSticker, formatHistoryStickerHint } from './sticker_service.js';
import { extractActiveGalExpression, getGalDynamicContext, getGalSystemContext } from './gal_service.js';
import { buildSummaryAnchorMessages, sliceHistoryWithSummary } from './context_summary.js';
import { runLlmWithMcpTools } from './mcp_loop.js';
import { recordDiagEvent } from './diag_logger.js';

const ASSISTANT_MODE_SYSTEM = '你是简洁、专业、严谨的办公与编程助手。直接聚焦用户需求，条理清晰地回答，合理使用 Markdown、表格与代码块。';
const ASSISTANT_TAG_RULE = '【轻量现实助手能力】仅当用户明确要求设提醒、记日程或记录作息/饮水/运动/情绪打卡时，在回复末尾附简洁隐藏标签：[act:remind|事项|YYYY-MM-DD HH:mm]、[act:event|事项|YYYY-MM-DD HH:mm|分钟] 或 [act:log|分类|简短记录]；否则不要输出任何 [act:...] 标签。';

const replaceMacros = (text, charName, userName) =>
  String(text || '').replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, k) => (k.toLowerCase() === 'char' ? charName : userName));

async function resolveAttUrl(att) {
  if (!att) return '';
  return isMediaRef(att.dataRef) ? await getMediaDataUrl(att.dataRef) : (att.dataUrl || att.url || '');
}

export async function formatUserContentForModel(text = '', attachments = [], { includeImages = true } = {}) {
  const parts = [], textBlocks = [];
  if (String(text || '').trim()) textBlocks.push(String(text));
  for (const att of attachments || []) {
    if (!att || att.source === 'tts-reply') continue;
    if (att.type === 'image') {
      if (includeImages) { const url = await resolveAttUrl(att); if (url) parts.push({ type: 'image_url', image_url: { url } }); }
      else textBlocks.push(`[历史图片：${att.name || '图片'}]`);
    } else if (typeof att.textContent === 'string' && att.textContent.trim()) {
      textBlocks.push(`[附件：${att.name || '文档'}]\n\`\`\`\n${att.textContent.slice(0, 120_000)}\n\`\`\``);
    } else if (att.name) textBlocks.push(`[附件：${att.name}]`);
  }
  const combined = textBlocks.join('\n\n').trim() || (parts.length ? '请查看这张图片。' : '');
  return parts.length ? [{ type: 'text', text: combined }, ...parts] : combined;
}

export function buildSystemPrompt({ character, conversation, kbBuilder = buildStructuredPromptBlock, stickerPromptBuilder = buildCharacterStickerPrompt, galContextBuilder = getGalSystemContext }) {
  if (conversation?.mode === 'assistant') return String(character?.officePrompt || '').trim() || ASSISTANT_MODE_SYSTEM;
  const userName = globalThis.window?.QibanProfile?.userName || '你';
  const charName = character?.name || conversation?.title || '伙伴';
  const native = globalThis.window?.QibanNative;
  const usesNativePrompt = Boolean(native?.available && native?.characterPrompt);
  const base = usesNativePrompt
    ? native.characterPrompt(character)
    : (character?.prompt || `你是${charName}，请用自然细腻的口吻与用户交流。`);
  const scenario = character?.scenario?.trim()
    ? `【对话背景与开场引子】\n${replaceMacros(character.scenario.trim(), charName, userName)}\n（请沿着上述情景自然展开对话，不要机械复述设定。）`
    : '';
  const examples = character?.examples?.trim() ? `【示例对话】\n${replaceMacros(character.examples.trim(), charName, userName)}` : '';
  const galCtx = usesNativePrompt ? '' : (galContextBuilder ? galContextBuilder(character, { isAssistant: false, conversationId: conversation?.id || '' }) : '');
  const stickerCtx = stickerPromptBuilder ? stickerPromptBuilder(character, { isAssistant: false }) : '';
  return [native?.nativeMemory?.(character, 'private') || '', base, galCtx, scenario, examples, kbBuilder ? kbBuilder({ character, mode: 'static' }) : '', stickerCtx, ASSISTANT_TAG_RULE]
    .map(s => String(s || '').trim()).filter(Boolean).join('\n\n');
}

export async function buildPrivateMessages({
  conversation, character, history = [], userText = '', userMessage = null, historyLimit = 80,
  searchMemory = searchUnifiedMemory, kbBuilder = buildStructuredPromptBlock,
  stickerPromptBuilder = buildCharacterStickerPrompt, galContextBuilder = getGalSystemContext,
  galDynamicBuilder = getGalDynamicContext, storage = globalThis.localStorage, date = new Date()
} = {}) {
  const isAssistant = conversation?.mode === 'assistant';
  const system = buildSystemPrompt({ character, conversation, kbBuilder, stickerPromptBuilder, galContextBuilder });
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
      searchMemory ? searchMemory({ query: q, personaId: character?.qibanId || character?.id || '', scope: 'private' }) : '',
      kbBuilder ? kbBuilder({ character, query: q, history: prior, mode: 'dynamic' }) : ''
    ]);
    const galDynamic = galDynamicBuilder
      ? galDynamicBuilder(character, { isAssistant: false, conversationId: conversation?.id || '', storage, date })
      : '';
    currentContent = attachDynamicTail(currentContent, [galDynamic, unifiedBlock, dynamicKb]);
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
    const galRes = extractActiveGalExpression(afterAct, character, { isAssistant });
    const stickerRes = applyCharacterStickerReply(galRes.text, character, { isAssistant, storage });
    const finalText = stickerRes.text;
    if (!isAssistant) {
      void dispatchAssistantActions({ text: rawReply, personaId: character?.qibanId || character?.id || '', characterName: character?.name || '' });
    }
    const savedTs = now();
    const replyText = finalText || '（空回复）';
    const loaded = loadAppStore(storage);
    const baseStore = loaded.conversations.some(c => c.id === conversation.id) ? loaded : store;
    nextStore = saveAppStore(upsertMessage(baseStore, conversation.id, {
      ...typingMsg, text: replyText, status: 'sent', createdAt: savedTs,
      meta: {
        modelReplySucceeded: true,
        swipes: [{ text: replyText, reasoning: result.reasoning || '', model: result.model || '', createdAt: savedTs }],
        swipeIndex: 0,
        ...(galRes.expressionId ? { qibanGalExpression: galRes.expressionId } : {}),
        ...(result.model ? { model: result.model } : {}),
        ...(result.proApplied ? { proOverride: true } : {}),
        ...(result.toolCalls?.length ? { toolCalls: result.toolCalls } : {}),
        ...(result.reasoning ? { reasoning: result.reasoning, reasoningProvider: result.reasoningProvider } : {})
      }
    }), storage);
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

export async function buildContinueContext({
  conversation, character, history = [], historyLimit = 80, kbBuilder = buildStructuredPromptBlock,
  instruction = CONTINUE_INSTRUCTION
} = {}) {
  const system = buildSystemPrompt({ character, conversation, kbBuilder });
  const valid = (history || []).filter(m => m && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error');
  const sliced = sliceHistoryWithSummary(valid, conversation, historyLimit);
  const recent = [];
  for (const item of sliced.messages) {
    const content = item.role === 'user'
      ? await formatUserContentForModel(item.text || '', item.attachments || [], { includeImages: false })
      : String(item.text || '');
    if (typeof content === 'string' ? content.trim() : content.length) recent.push({ role: item.role, content });
  }
  const summaryAnchor = buildSummaryAnchorMessages(sliced.summaryBlock, recent[0]?.role || 'user');
  return buildContinueMessages([{ role: 'system', content: system }, ...summaryAnchor, ...recent], instruction);
}

export async function continuePrivateMessageReply({
  store = loadAppStore(), conversation, character, messageId = '', chatSettings = null,
  reasoningEffort = '', depth0Config = null, signal = null, onStore = null, onDelta = null,
  kbBuilder = buildStructuredPromptBlock, fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const list = getConversationMessages(store, conversation.id);
  const target = messageId ? list.find(m => m.id === messageId) : list.at(-1);
  if (!target || target.role !== 'assistant' || target.status === 'typing') throw new Error('仅支持续写最后一条 AI 回复。');
  const isAssistant = conversation?.mode === 'assistant';
  const baseSettings = chatSettings || getSettings(storage);
  const { settings, provider, proApplied } = consumeProOnce(baseSettings, { storage });
  const baseText = String(target.text || '');
  const baseReasoning = String(target.meta?.reasoning || '');
  const messages = await buildContinueContext({
    conversation, character, history: list, historyLimit: getAdvancedSettings(storage).historyLimit, kbBuilder
  });
  let lastTick = 0, sawText = false, extraReasoning = '';
  try {
    const rawExtra = await requestLlmCompletion({
      settings, provider, messages, reasoningEffort: reasoningEffort || settings.reasoningEffort || 'disabled',
      depth0Config, signal, fetchImpl,
      body: {
        temperature: settings.temperature, frequency_penalty: settings.frequencyPenalty, presence_penalty: settings.presencePenalty,
        stream: settings.stream !== false, __qibanDepth0: !isAssistant, __qibanProOverride: proApplied
      },
      onDelta: delta => {
        const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const firstText = Boolean(delta.text) && !sawText;
        if (!firstText && t - lastTick < 40) return;
        if (delta.text) sawText = true;
        lastTick = t;
        const combined = {
          text: baseText + (delta.text || ''),
          reasoning: baseReasoning ? (delta.reasoning ? `${baseReasoning}\n\n${delta.reasoning}` : baseReasoning) : (delta.reasoning || ''),
          reasoningLen: baseReasoning.length + (delta.reasoningLen || 0)
        };
        onDelta?.(target.id, combined);
      },
      onCompletion: msg => { extraReasoning = String(msg?.reasoning_content || ''); }
    });
    const cleanExtra = isAssistant ? String(rawExtra || '') : stripAssistantTags(String(rawExtra || ''));
    if (!isAssistant && rawExtra) {
      void dispatchAssistantActions({ text: rawExtra, personaId: character?.qibanId || character?.id || '', characterName: character?.name || '' });
    }
    const loaded = loadAppStore(storage);
    const baseStore = getConversationMessages(loaded, conversation.id).some(m => m.id === target.id) ? loaded : store;
    const updated = saveAppStore(updateMessage(baseStore, conversation.id, target.id, m => mergeContinuedReply(m, cleanExtra, extraReasoning)), storage);
    onStore?.(updated, { phase: 'final' });
    return getConversationMessages(updated, conversation.id).find(m => m.id === target.id)?.text || baseText;
  } catch (error) {
    if (error?.name !== 'AbortError') throw error;
    return baseText;
  }
}
