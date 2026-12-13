/* Private reply continuation engine (extracted from chat_engine.js for hygiene). */

import { dispatchAssistantActions, stripAssistantTags } from '../adapter/kv-cache.js';
import { buildStructuredPromptBlock } from '../adapter/kb-memory-core.js';
import { getConversationMessages, loadAppStore, saveAppStore, updateMessage } from './storage.js';
import { consumeProOnce, getAdvancedSettings, getSettings } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';
import { CONTINUE_INSTRUCTION, buildContinueMessages, mergeContinuedReply } from './message_actions.js';
import { buildSummaryAnchorMessages, sliceHistoryWithSummary } from './context_summary.js';
import { buildSystemPrompt, formatUserContentForModel } from './prompt_builder.js';
import { isSoulConversation, loadSoulPrefs, personaIdOf } from './soul_store.js';
import { isStateCardEnabled, splitStateBlock } from './state_card.js';

export async function buildContinueContext({
  conversation, character, history = [], historyLimit = 80, kbBuilder = buildStructuredPromptBlock,
  instruction = CONTINUE_INSTRUCTION, storage = globalThis.localStorage
} = {}) {
  const system = buildSystemPrompt({ character, conversation, kbBuilder, storage });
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
    conversation, character, history: list, historyLimit: getAdvancedSettings(storage).historyLimit, kbBuilder, storage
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
        onDelta?.(target.id, {
          text: baseText + (delta.text || ''),
          reasoning: baseReasoning ? (delta.reasoning ? `${baseReasoning}\n\n${delta.reasoning}` : baseReasoning) : (delta.reasoning || ''),
          reasoningLen: baseReasoning.length + (delta.reasoningLen || 0)
        });
      },
      onCompletion: msg => { extraReasoning = String(msg?.reasoning_content || ''); }
    });
    const afterAct = isAssistant ? String(rawExtra || '') : stripAssistantTags(String(rawExtra || ''));
    const prefs = isSoulConversation(conversation) ? loadSoulPrefs(storage) : null;
    const stateRes = prefs && isStateCardEnabled(conversation, prefs)
      ? splitStateBlock(afterAct, prefs)
      : { text: afterAct, patch: null };
    if (!isAssistant && rawExtra) {
      void dispatchAssistantActions({ text: rawExtra, personaId: personaIdOf(character), characterName: character?.name || '' });
    }
    const loaded = loadAppStore(storage);
    const baseStore = getConversationMessages(loaded, conversation.id).some(m => m.id === target.id) ? loaded : store;
    const updated = saveAppStore(
      updateMessage(baseStore, conversation.id, target.id, m => mergeContinuedReply(m, stateRes.text, extraReasoning, stateRes.patch)),
      storage
    );
    onStore?.(updated, { phase: 'final' });
    return getConversationMessages(updated, conversation.id).find(m => m.id === target.id)?.text || baseText;
  } catch (error) {
    if (error?.name !== 'AbortError') throw error;
    return baseText;
  }
}
