/* One-click conversation context summary compression & KV-Cache-friendly anchor slicing (non-destructive). */

import { clearRecallCooldown, sliceCacheFriendlyHistory } from '../adapter/kv-cache.js';
import { getConversationMessages, loadAppStore, now, saveAppStore } from './storage.js';
import { getAdvancedSettings, getSettings, resolveBackgroundLightProvider } from './settings.js';
import { resolveEffectiveParams } from './mode_params.js';
import { requestLlmCompletion } from './llm_request.js';
import { DEFAULT_RPG_SUMMARY_TEMPLATE } from './rpg_schema.js';
import { resolveRpgContext } from './rpg_store.js';

export const DEFAULT_SUMMARY_KEEP_RECENT = 8;
export const SUMMARY_MAX_CHARS = 24_000;
const PER_MSG_EXCERPT_LIMIT = 4_000;
const TRANSCRIPT_CHAR_LIMIT = 72_000;

export function getValidHistoryMessages(messages = []) {
  return (Array.isArray(messages) ? messages : []).filter(
    m => m && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error'
  );
}

export function getConversationSummaryInfo(conversation = null, messages = []) {
  const valid = getValidHistoryMessages(messages);
  const summary = typeof conversation?.qibanContextSummary === 'string' ? conversation.qibanContextSummary.trim() : '';
  const upToId = typeof conversation?.qibanSummaryUpToId === 'string' ? conversation.qibanSummaryUpToId.trim() : '';
  const updatedAt = Math.max(0, Number(conversation?.qibanSummaryUpdatedAt) || 0);
  const anchorIdx = summary && upToId ? valid.findIndex(m => m.id === upToId) : -1;
  const compressedCount = anchorIdx >= 0 ? anchorIdx + 1 : 0;
  return {
    hasSummary: Boolean(summary),
    summary,
    upToId,
    updatedAt,
    validCount: valid.length,
    compressedCount,
    activeRecentCount: Math.max(0, valid.length - compressedCount),
    anchorFound: anchorIdx >= 0
  };
}

export function formatContextSummaryBlock(summary = '') {
  const clean = String(summary || '').trim().slice(0, SUMMARY_MAX_CHARS);
  if (!clean) return '';
  return `【前情压缩摘要锚点（以下替代锚点之前的历史记录，请直接承接后续对话，不要机械复述）】\n${clean}`;
}

export function sliceHistoryWithSummary(prior = [], conversation = null, historyLimit = 80) {
  const list = Array.isArray(prior) ? prior : [];
  const summary = typeof conversation?.qibanContextSummary === 'string' ? conversation.qibanContextSummary.trim() : '';
  if (!summary) {
    return { active: false, summaryBlock: '', compressedCount: 0, messages: sliceCacheFriendlyHistory(list, historyLimit) };
  }
  const summaryBlock = formatContextSummaryBlock(summary);
  const upToId = typeof conversation?.qibanSummaryUpToId === 'string' ? conversation.qibanSummaryUpToId.trim() : '';
  const anchorIdx = upToId ? list.findIndex(m => m.id === upToId) : -1;
  if (anchorIdx >= 0) {
    const tail = list.slice(anchorIdx + 1);
    return {
      active: true,
      summaryBlock,
      compressedCount: anchorIdx + 1,
      messages: sliceCacheFriendlyHistory(tail, historyLimit)
    };
  }
  return {
    active: true,
    summaryBlock,
    compressedCount: 0,
    messages: sliceCacheFriendlyHistory(list, historyLimit)
  };
}

export function buildSummaryAnchorMessages(summaryBlock = '', firstRemainingRole = 'user') {
  if (!summaryBlock) return [];
  if (firstRemainingRole === 'assistant') {
    return [{ role: 'user', content: summaryBlock }];
  }
  return [
    { role: 'user', content: summaryBlock },
    { role: 'assistant', content: '收到，我已记住以上前情摘要与文档要点，接下来直接承接后续对话。' }
  ];
}

function formatMessageForSummary(msg, charName = '助手') {
  const who = msg.role === 'user' ? '用户' : (msg.speakerName || charName || '助手');
  const parts = [];
  if (String(msg.text || '').trim()) parts.push(String(msg.text).trim().slice(0, PER_MSG_EXCERPT_LIMIT));
  for (const att of msg.attachments || []) {
    if (!att || att.source === 'tts-reply') continue;
    if (typeof att.textContent === 'string' && att.textContent.trim()) {
      parts.push(`[文档附件：${att.name || '文件'}]\n${att.textContent.trim().slice(0, PER_MSG_EXCERPT_LIMIT)}`);
    } else if (att.name) {
      parts.push(`[附件：${att.name}]`);
    }
  }
  const body = parts.join('\n').trim();
  return body ? `${who}：${body}` : '';
}

export function buildSummaryCompressionMessages({ conversation = null, character = null, messages = [], previousSummary = '', storage = globalThis.localStorage } = {}) {
  const isAssistant = conversation?.mode === 'assistant', isRpg = conversation?.mode === 'rpg';
  const charName = character?.name || conversation?.title || '助手';
  const lines = [];
  let totalChars = 0;
  for (const m of messages || []) {
    const line = formatMessageForSummary(m, charName);
    if (!line) continue;
    if (totalChars + line.length > TRANSCRIPT_CHAR_LIMIT) {
      const remain = Math.max(0, TRANSCRIPT_CHAR_LIMIT - totalChars);
      if (remain > 80) lines.push(`${line.slice(0, remain)}…（已截断）`);
      break;
    }
    lines.push(line);
    totalChars += line.length + 2;
  }
  const rpgTpl = isRpg ? String(resolveRpgContext(conversation, storage).campaign?.summaryConfig?.template || '').trim() : '';
  const sys = isAssistant
    ? '你是严谨的办公上下文压缩助手。请将较早的办公对话与文档/PDF 附件提炼为结构化中文摘要锚点（800 字以内），重点保留：1) 文档要点与关键数据事实；2) 技术结论、架构方案与代码约束；3) 明确决策与未完成待办事项。只输出摘要正文，不要寒暄或解释。'
    : (isRpg
      ? (rpgTpl || DEFAULT_RPG_SUMMARY_TEMPLATE)
      : '你是细腻的伴侣剧情上下文压缩助手。请将较早对话与附件内容提炼为结构化中文摘要锚点（800 字以内），重点保留：1) 关键关系进展与情绪变化；2) 双方称呼习惯与相处细节；3) 当前物理场景与时间线；4) 重要约定、偏好与未完事项。忠实原文、禁止编造，只输出摘要正文。');
  const prevBlock = previousSummary?.trim() ? `【已有更早摘要（请融合更新，勿丢失关键信息）】\n${previousSummary.trim()}\n\n` : '';
  return [
    { role: 'system', content: sys },
    { role: 'user', content: `${prevBlock}【待压缩的较早对话记录（共 ${messages.length} 条）】\n${lines.join('\n\n')}` }
  ];
}

export function saveConversationSummary(store, conversationId, { summary = '', upToId = '', updatedAt = now() } = {}, storage = globalThis.localStorage) {
  const src = store || loadAppStore(storage);
  const clean = String(summary || '').trim().slice(0, SUMMARY_MAX_CHARS);
  const next = {
    ...src,
    conversations: (src.conversations || []).map(c => {
      if (c.id !== conversationId) return c;
      if (!clean) {
        const copy = { ...c };
        delete copy.qibanContextSummary;
        delete copy.qibanSummaryUpToId;
        delete copy.qibanSummaryUpdatedAt;
        return copy;
      }
      return {
        ...c,
        qibanContextSummary: clean,
        qibanSummaryUpToId: String(upToId ?? c.qibanSummaryUpToId ?? '').trim().slice(0, 100),
        qibanSummaryUpdatedAt: Math.max(0, Number(updatedAt) || now())
      };
    }),
    updatedAt: now()
  };
  clearRecallCooldown(conversationId);
  return saveAppStore(next, storage);
}

export function clearConversationSummary(store, conversationId, storage = globalThis.localStorage) {
  return saveConversationSummary(store, conversationId, { summary: '', upToId: '', updatedAt: 0 }, storage);
}

export async function compressConversationHistory({
  store = null,
  conversationId = '',
  keepRecent = DEFAULT_SUMMARY_KEEP_RECENT,
  character = null,
  chatSettings = null,
  advancedSettings = null,
  lightModel = '',
  useLightModel = true,
  signal = null,
  fetchImpl = globalThis.fetch,
  storage = globalThis.localStorage
} = {}) {
  const curStore = store || loadAppStore(storage);
  const conv = (curStore.conversations || []).find(c => c.id === conversationId);
  if (!conv) throw new Error('未找到目标会话。');
  const valid = getValidHistoryMessages(getConversationMessages(curStore, conv.id));
  const keepCount = Math.max(2, Math.min(60, Math.round(Number(keepRecent) || DEFAULT_SUMMARY_KEEP_RECENT)));
  const splitIdx = valid.length - keepCount;
  if (splitIdx <= 0) {
    throw new Error(`当前有效消息共 ${valid.length} 条，不超过保留窗口（${keepCount} 条），无需压缩。`);
  }
  const toCompressAll = valid.slice(0, splitIdx);
  const newAnchor = toCompressAll.at(-1);
  const prevSummary = typeof conv.qibanContextSummary === 'string' ? conv.qibanContextSummary.trim() : '';
  const prevIdx = prevSummary && conv.qibanSummaryUpToId ? toCompressAll.findIndex(m => m.id === conv.qibanSummaryUpToId) : -1;
  const incrementalSlice = prevIdx >= 0 ? toCompressAll.slice(prevIdx + 1) : toCompressAll;
  if (!incrementalSlice.length && prevSummary) {
    throw new Error('锚点之前已是最新摘要，暂无需重复压缩。');
  }
  const promptMessages = buildSummaryCompressionMessages({
    conversation: conv,
    character,
    messages: incrementalSlice,
    previousSummary: prevIdx >= 0 ? prevSummary : '',
    storage
  });
  const baseSettings = chatSettings || getSettings(storage);
  const effAdv = advancedSettings || (conv.mode === 'assistant' ? resolveEffectiveParams(baseSettings, conv) : getAdvancedSettings(storage));
  const resolved = resolveBackgroundLightProvider(baseSettings, { lightModel, useLightModel, advancedSettings: effAdv, storage });
  const rawSummary = await requestLlmCompletion({
    settings: resolved.settings,
    provider: resolved.provider,
    messages: promptMessages,
    reasoningEffort: 'disabled',
    signal,
    fetchImpl,
    body: { temperature: 0.25, max_tokens: 2000, stream: false, __qibanDepth0: false, __qibanDiagKind: 'summary', __qibanBackground: true }
  });
  const summary = String(rawSummary || '').trim().slice(0, SUMMARY_MAX_CHARS);
  if (!summary) throw new Error('模型未返回有效摘要内容，请重试。');
  const latest = loadAppStore(storage);
  const baseStore = (latest.conversations || []).some(c => c.id === conv.id) ? latest : curStore;
  const updatedStore = saveConversationSummary(baseStore, conv.id, { summary, upToId: newAnchor.id, updatedAt: now() }, storage);
  return {
    store: updatedStore,
    summary,
    upToId: newAnchor.id,
    compressedCount: toCompressAll.length,
    keptCount: valid.length - toCompressAll.length,
    modelUsed: resolved.model,
    lightModelSwitched: resolved.switched
  };
}
