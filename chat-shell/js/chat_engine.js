/* Clean private chat engine: KV-Cache static prefix + unified/structured memory + assistant mode isolation. */

import { sliceCacheFriendlyHistory, attachDynamicTail, searchUnifiedMemory, stripAssistantTags, dispatchAssistantActions } from '../adapter/kv-cache.js';
import { buildStructuredPromptBlock } from '../adapter/kb-memory-core.js';
import { appendMessage, createId, getConversationMessages, loadAppStore, now, saveAppStore, updateMessage } from './storage.js';
import { getAdvancedSettings, getSettings } from './settings.js';
import { getMediaDataUrl, isMediaRef } from './media_store.js';
import { requestLlmCompletion } from './llm_request.js';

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
      textBlocks.push(`[附件：${att.name || '文档'}]\n\`\`\`\n${att.textContent.slice(0, 60_000)}\n\`\`\``);
    } else if (att.name) textBlocks.push(`[附件：${att.name}]`);
  }
  const combined = textBlocks.join('\n\n').trim() || (parts.length ? '请查看这张图片。' : '');
  return parts.length ? [{ type: 'text', text: combined }, ...parts] : combined;
}

export function buildSystemPrompt({ character, conversation, kbBuilder = buildStructuredPromptBlock }) {
  if (conversation?.mode === 'assistant') return String(character?.officePrompt || '').trim() || ASSISTANT_MODE_SYSTEM;
  const userName = globalThis.window?.QibanProfile?.userName || '你';
  const charName = character?.name || conversation?.title || '伙伴';
  const native = globalThis.window?.QibanNative;
  const base = native?.available && native?.characterPrompt
    ? native.characterPrompt(character)
    : (character?.prompt || `你是${charName}，请用自然细腻的口吻与用户交流。`);
  const scenario = character?.scenario?.trim()
    ? `【对话背景与开场引子】\n${replaceMacros(character.scenario.trim(), charName, userName)}\n（请沿着上述情景自然展开对话，不要机械复述设定。）`
    : '';
  const examples = character?.examples?.trim() ? `【示例对话】\n${replaceMacros(character.examples.trim(), charName, userName)}` : '';
  return [native?.nativeMemory?.(character, 'private') || '', base, scenario, examples, kbBuilder ? kbBuilder({ character, mode: 'static' }) : '', ASSISTANT_TAG_RULE]
    .map(s => String(s || '').trim()).filter(Boolean).join('\n\n');
}

export async function buildPrivateMessages({
  conversation, character, history = [], userText = '', userMessage = null, historyLimit = 80,
  searchMemory = searchUnifiedMemory, kbBuilder = buildStructuredPromptBlock
} = {}) {
  const isAssistant = conversation?.mode === 'assistant';
  const system = buildSystemPrompt({ character, conversation, kbBuilder });
  const currentId = userMessage?.id || '';
  const prior = (history || []).filter(m => m && (!currentId || m.id !== currentId) && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error');
  const recent = [];
  for (const item of sliceCacheFriendlyHistory(prior, historyLimit)) {
    const content = item.role === 'user'
      ? await formatUserContentForModel(item.text || '', item.attachments || [], { includeImages: false })
      : String(item.text || '');
    if (typeof content === 'string' ? content.trim() : content.length) recent.push({ role: item.role, content });
  }
  const q = userText || userMessage?.text || '';
  let currentContent = await formatUserContentForModel(q, userMessage?.attachments || [], { includeImages: true });
  if (!isAssistant) {
    const [unifiedBlock, dynamicKb] = await Promise.all([
      searchMemory ? searchMemory({ query: q, personaId: character?.qibanId || character?.id || '', scope: 'private' }) : '',
      kbBuilder ? kbBuilder({ character, query: q, history: prior, mode: 'dynamic' }) : ''
    ]);
    currentContent = attachDynamicTail(currentContent, [unifiedBlock, dynamicKb]);
  }
  return [{ role: 'system', content: system }, ...recent, { role: 'user', content: currentContent }];
}

export async function requestCharacterReply({
  store, conversation, character, userText = '', userMessage = null, chatSettings = null, reasoningEffort = '',
  depth0Config = null, signal = null, onDelta = null, searchMemory = searchUnifiedMemory,
  kbBuilder = buildStructuredPromptBlock, fetchImpl = globalThis.fetch
} = {}) {
  const settings = chatSettings || getSettings();
  const isAssistant = conversation?.mode === 'assistant';
  const messages = await buildPrivateMessages({
    conversation, character, history: getConversationMessages(store, conversation.id),
    userText, userMessage, historyLimit: getAdvancedSettings().historyLimit, searchMemory, kbBuilder
  });
  let reasoning = '', reasoningProvider = '';
  const text = await requestLlmCompletion({
    settings, messages, reasoningEffort: reasoningEffort || settings.reasoningEffort || 'disabled',
    depth0Config, signal, onDelta, fetchImpl,
    body: { temperature: settings.temperature, frequency_penalty: settings.frequencyPenalty, presence_penalty: settings.presencePenalty, stream: settings.stream !== false, __qibanDepth0: !isAssistant },
    onCompletion: (msg, provider) => { reasoning = String(msg?.reasoning_content || ''); reasoningProvider = String(provider?.id || ''); }
  });
  return { text, reasoning, reasoningProvider };
}

export async function completePrivateMessageReply({
  store = loadAppStore(), conversation, character, userMessage, text = '',
  chatSettings = null, reasoningEffort = '', signal = null, onStore = null, onDelta = null
} = {}) {
  const isAssistant = conversation?.mode === 'assistant';
  const typingId = createId('msg');
  let nextStore = saveAppStore(appendMessage(store, conversation.id, {
    id: typingId, role: 'assistant', speakerId: character?.id || 'assistant',
    speakerName: character?.name || conversation?.title || '助手', text: '', attachments: [], createdAt: now(), status: 'typing', meta: {}
  }));
  onStore?.(nextStore);
  try {
    let lastTick = 0;
    const result = await requestCharacterReply({
      store: nextStore, conversation, character, userText: text || userMessage?.text || '',
      userMessage, chatSettings, reasoningEffort, signal,
      onDelta: delta => {
        const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (t - lastTick < 40) return;
        lastTick = t;
        onDelta?.(typingId, delta);
        globalThis.window?.QibanNative?.onStreamDelta?.(conversation.id, typingId, delta.text, delta.reasoningLen);
      }
    });
    const rawReply = String(result.text || '').trim();
    const finalText = isAssistant ? rawReply : stripAssistantTags(rawReply);
    if (!isAssistant) {
      void dispatchAssistantActions({ text: rawReply, personaId: character?.qibanId || character?.id || '', characterName: character?.name || '' });
    }
    nextStore = saveAppStore(updateMessage(loadAppStore(), conversation.id, typingId, {
      text: finalText || '（空回复）', status: 'sent', createdAt: now(),
      meta: { modelReplySucceeded: true, ...(result.reasoning ? { reasoning: result.reasoning, reasoningProvider: result.reasoningProvider } : {}) }
    }));
    onStore?.(nextStore);
    if (!isAssistant && globalThis.window?.QibanNative?.available) {
      globalThis.window.QibanNative.call('recordInteraction', { cardID: character?.qibanId || '', characterName: character?.name || '', userText: text || userMessage?.text || '' }).catch(() => {});
    }
    return finalText;
  } catch (error) {
    const isAbort = error?.name === 'AbortError';
    nextStore = saveAppStore(updateMessage(loadAppStore(), conversation.id, typingId, {
      text: isAbort ? '已停止生成。' : `请求失败：${error?.message || '未知错误'}`, status: 'error', meta: { error: String(error?.message || error) }
    }));
    onStore?.(nextStore);
    if (!isAbort) throw error;
    return '';
  }
}
