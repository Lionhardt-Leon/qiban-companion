/* Private reply continuation engine (extracted from chat_engine.js for hygiene). */

import { dispatchAssistantActions, stripAssistantTags } from '../adapter/kv-cache.js';
import { buildStructuredPromptBlock, loadStructuredItems } from '../adapter/kb-memory-core.js';
import { getConversationMessages, loadAppStore, saveAppStore, updateMessage } from './storage.js';
import { consumeProOnce, getAdvancedSettings, getSettings } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';
import { CONTINUE_INSTRUCTION, buildContinueMessages, mergeContinuedReply } from './message_actions.js';
import { buildSummaryAnchorMessages, sliceHistoryWithSummary } from './context_summary.js';
import { buildSystemPrompt, formatUserContentForModel } from './prompt_builder.js';
import { isSoulConversation, loadSoulPrefs, loadSoulVault, personaIdOf } from './soul_store.js';
import { isStateCardEnabled, splitStateBlock } from './state_card.js';
import { ensureMemEpoch } from './memory_epoch.js';
import { splitRpgBlocks } from './rpg_state.js';
import { resolveRpgContext } from './rpg_store.js';
import { buildRpgSettlementTail } from './rpg_prompt.js';
import { resolveReplyLengthConfig } from './composer_guardrails.js';
import { applyEffectiveModeToSettings, resolveEffectiveMaxTokens } from './mode_params.js';
import { beginReplyStreamingTts, cancelStreamingTts, feedStreamingTtsAccumulated, finishStreamingTts } from './tts_stream_service.js';

export async function buildContinueContext({
  conversation, character, history = [], historyLimit = 80, kbBuilder = buildStructuredPromptBlock,
  instruction = CONTINUE_INSTRUCTION, storage = globalThis.localStorage, date = new Date()
} = {}) {
  const isSoul = isSoulConversation(conversation);
  const prefs = isSoul ? loadSoulPrefs(storage) : null;
  const valid = (history || []).filter(m => m && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error');
  let lastMessageAt = 0;
  for (let i = valid.length - 1; i >= 0; i--) {
    const ts = Number(valid[i]?.createdAt) || 0;
    if (ts > 0) { lastMessageAt = ts; break; }
  }
  const pid = personaIdOf(character) || String(conversation?.memberIds?.[0] || '');
  const memItems = isSoul ? loadStructuredItems('memory', storage) : [];
  const dir = isSoul && pid ? loadSoulVault(storage)?.personas?.[pid]?.directory || null : null;
  const epochRes = isSoul
    ? ensureMemEpoch({ conversation, character, memItems, directory: dir, lastMessageAt, date, storage })
    : { refreshed: false, epoch: null };
  const convEff = epochRes.refreshed && Object.isFrozen(conversation) ? { ...conversation, qibanMemEpoch: epochRes.epoch } : conversation;
  const system = buildSystemPrompt({ character, conversation: convEff, kbBuilder, soulPrefs: prefs, storage });
  const sliced = sliceHistoryWithSummary(valid, convEff, historyLimit);
  const recent = [];
  for (const item of sliced.messages) {
    const content = item.role === 'user'
      ? await formatUserContentForModel(item.text || '', item.attachments || [], { includeImages: false })
      : String(item.text || '');
    if (typeof content === 'string' ? content.trim() : content.length) recent.push({ role: item.role, content });
  }
  const summaryAnchor = buildSummaryAnchorMessages(sliced.summaryBlock, recent[0]?.role || 'user');
  const rpgSettle = conversation?.mode === 'rpg' ? buildRpgSettlementTail(resolveRpgContext(conversation, storage).campaign) : '';
  const finalInstruction = rpgSettle ? `${rpgSettle}\n\n${instruction}` : instruction;
  return buildContinueMessages([{ role: 'system', content: system }, ...summaryAnchor, ...recent], finalInstruction);
}

export async function continuePrivateMessageReply({
  store = loadAppStore(), conversation, character, messageId = '', chatSettings = null,
  reasoningEffort = '', depth0Config = null, signal = null, onStore = null, onDelta = null,
  kbBuilder = buildStructuredPromptBlock, fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const list = getConversationMessages(store, conversation.id);
  const target = messageId ? list.find(m => m.id === messageId) : list.at(-1);
  if (!target || target.role !== 'assistant' || target.status === 'typing') throw new Error('仅支持续写最后一条 AI 回复。');
  const isAssistant = conversation?.mode === 'assistant', isRpg = conversation?.mode === 'rpg', isCompanion = !isAssistant && !isRpg;
  const baseSettings = chatSettings || getSettings(storage);
  const { effParams, effectiveSettings, effectiveAdvanced } = applyEffectiveModeToSettings(baseSettings, conversation, { advancedSettings: getAdvancedSettings(storage) });
  const { settings, provider, proApplied } = consumeProOnce(effectiveSettings, { storage });
  const effEffort = reasoningEffort || effParams.reasoningEffort || 'disabled';
  const lengthCfg = isAssistant && effParams.skipCompanionTuning
    ? resolveReplyLengthConfig(conversation, { presetId: 'default', reasoningEffort: effEffort, storage })
    : resolveReplyLengthConfig(conversation, { reasoningEffort: effEffort, storage });
  const effMaxTokens = resolveEffectiveMaxTokens(baseSettings, conversation, { reasoningEffort: effEffort, lengthCfg });
  const baseText = String(target.text || '');
  const baseReasoning = String(target.meta?.reasoning || '');
  const messages = await buildContinueContext({
    conversation, character, history: list, historyLimit: effectiveAdvanced.historyLimit, kbBuilder, storage
  });
  let lastTick = 0, sawText = false, extraReasoning = '';
  const streamTurnId = beginReplyStreamingTts({ turnId: `${target.id}_cont_${Date.now()}`, conversation, character, storage });
  try {
    const rawExtra = await requestLlmCompletion({
      settings, provider, messages, reasoningEffort: effEffort,
      depth0Config, signal, fetchImpl,
      body: {
        temperature: settings.temperature, frequency_penalty: settings.frequencyPenalty, presence_penalty: settings.presencePenalty,
        stream: settings.stream !== false, ...(effMaxTokens > 0 ? { max_tokens: effMaxTokens } : {}), __qibanDepth0: isCompanion, __qibanProOverride: proApplied
      },
      onDelta: delta => {
        if (streamTurnId && delta?.text) feedStreamingTtsAccumulated(streamTurnId, delta.text);
        const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const firstText = Boolean(delta.text) && !sawText;
        if (!firstText && t - lastTick < 40) return;
        if (delta.text) sawText = true;
        lastTick = t;
        onDelta?.(target.id, {
          text: baseText + (delta.text || ''),
          reasoning: baseReasoning ? (delta.reasoning ? `${baseReasoning}\n\n${delta.reasoning}` : baseReasoning) : (delta.reasoning || ''),
          reasoningLen: baseReasoning.length + (delta.reasoningLen || 0)
        });
      },
      onCompletion: msg => { extraReasoning = String(msg?.reasoning_content || ''); }
    });
    const afterAct = isCompanion ? stripAssistantTags(String(rawExtra || '')) : String(rawExtra || '');
    const prefs = isSoulConversation(conversation) ? loadSoulPrefs(storage) : null;
    const stateRes = prefs && isStateCardEnabled(conversation, prefs)
      ? splitStateBlock(afterAct, prefs)
      : { text: afterAct, patch: null };
    const rpgRes = isRpg
      ? splitRpgBlocks(stateRes.text, resolveRpgContext(conversation, storage).campaign?.fields || [])
      : { text: stateRes.text, patch: null };
    if (isCompanion && rawExtra) {
      void dispatchAssistantActions({ text: rawExtra, personaId: personaIdOf(character), characterName: character?.name || '' });
    }
    if (streamTurnId) {
      await finishStreamingTts(streamTurnId, {
        rawReply: String(rawExtra || ''), finalText: rpgRes.text, message: { id: target.id, text: rpgRes.text }, conversation, character, storage
      }).catch(() => {});
    }
    const loaded = loadAppStore(storage);
    if (loaded.conversations.length > 0 && !loaded.conversations.some(c => c.id === conversation.id)) return baseText;
    const baseStore = getConversationMessages(loaded, conversation.id).some(m => m.id === target.id) ? loaded : store;
    let merged = updateMessage(baseStore, conversation.id, target.id, m => mergeContinuedReply(m, rpgRes.text, extraReasoning, stateRes.patch, rpgRes.patch, rpgRes.choices));
    if (conversation.qibanMemEpoch) {
      merged = {
        ...merged,
        conversations: (merged.conversations || []).map(c => (c.id === conversation.id ? { ...c, qibanMemEpoch: conversation.qibanMemEpoch } : c))
      };
    }
    const updated = saveAppStore(merged, storage);
    onStore?.(updated, { phase: 'final' });
    return getConversationMessages(updated, conversation.id).find(m => m.id === target.id)?.text || baseText;
  } catch (error) {
    if (streamTurnId) void cancelStreamingTts(streamTurnId, error?.name === 'AbortError' ? 'stream_abort' : 'stream_error');
    if (error?.name !== 'AbortError') throw error;
    return baseText;
  }
}
