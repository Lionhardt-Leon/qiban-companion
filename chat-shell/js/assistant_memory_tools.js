/* Isolated Assistant Mode local tools: qiban_memory_save (Layer 1) & qiban_recall_history (Layer 2). Zero DOM. */

import {
  ASSISTANT_MEMORY_MAX_CHARS,
  recallAssistantHistory,
  saveAssistantCoreMemory
} from './assistant_memory_client.js';

export const ASSISTANT_MEMORY_SAVE_TOOL = 'qiban_memory_save';
export const ASSISTANT_HISTORY_RECALL_TOOL = 'qiban_recall_history';

export const ASSISTANT_MEMORY_STATIC_PROTOCOL = Object.freeze(
  '【助理长期记忆与跨会话回忆规范】\n'
  + '1. 仅当用户表达长期稳定的职业身份、工作栈、输出风格偏好或明确要求「记住」时，调用 qiban_memory_save 写入精简要点（总容量 500 字，严格与伴侣/RPG 记忆物理隔离）；临时任务或单次问题不要写入。\n'
  + '2. 当用户提及过往办公会话中讨论过的方案、数据、决定或具体时间段且当前上下文无记录时，主动调用 qiban_recall_history 检索历史办公对话；若查无记录请如实说明，绝不编造。'
);

const MEMORY_SAVE_DEF = Object.freeze({
  type: 'function',
  function: Object.freeze({
    name: ASSISTANT_MEMORY_SAVE_TOOL,
    description: '将用户的长期办公偏好、身份背景或明确要求记住的要点保存到助理白盒核心记忆（总上限 500 字，仅办公助手生效）。',
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze({
        content: Object.freeze({
          type: 'string',
          description: '简洁精炼的记忆要点（建议 10~60 字，直述事实或偏好）'
        }),
        category: Object.freeze({
          type: 'string',
          enum: Object.freeze(['profile', 'preference', 'work', 'style', 'other']),
          description: '分类：profile 身份背景 / preference 偏好习惯 / work 项目与工作 / style 输出风格 / other 其他'
        })
      }),
      required: Object.freeze(['content']),
      additionalProperties: false
    })
  })
});

const HISTORY_RECALL_DEF = Object.freeze({
  type: 'function',
  function: Object.freeze({
    name: ASSISTANT_HISTORY_RECALL_TOOL,
    description: '跨会话检索过往办公助手私聊历史（FTS5 全文检索，严格隔离伴侣/RPG/群聊）。用于查找之前讨论过的项目、结论、参数或报价。',
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze({
        query: Object.freeze({
          type: 'string',
          description: '检索关键词（项目名、专有名词、主题短语，2~40 字）'
        }),
        daysAgo: Object.freeze({
          type: 'integer',
          description: '可选：仅检索最近 N 天内的历史消息（如 7 / 30）'
        }),
        fromMs: Object.freeze({
          type: 'integer',
          description: '可选：起始时间戳（毫秒）'
        }),
        toMs: Object.freeze({
          type: 'integer',
          description: '可选：结束时间戳（毫秒）'
        }),
        limit: Object.freeze({
          type: 'integer',
          description: '返回命中条数（1~10，默认 5）'
        })
      }),
      required: Object.freeze(['query']),
      additionalProperties: false
    })
  })
});

function formatDateTag(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return '';
  const p = v => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export async function runAssistantMemorySaveTool(args = {}, opts = {}) {
  const content = String(args?.content || '').trim();
  if (!content) {
    return { text: '缺少待保存的记忆内容 content。', isError: true };
  }
  const res = await saveAssistantCoreMemory({
    content,
    category: args?.category || 'other'
  }, opts);
  if (!res?.ok) {
    if (res?.overLimit) {
      return {
        text: `保存失败：助理核心记忆已达 ${res.maxChars || ASSISTANT_MEMORY_MAX_CHARS} 字上限（当前 ${res.currentChars || 0} 字），请提示用户在「助理记忆」面板精简旧条目。`,
        isError: true
      };
    }
    return { text: `保存失败：${res?.error || '未知错误'}`, isError: true };
  }
  if (res.duplicate) {
    return {
      text: `该要点已在助理核心记忆中（当前共 ${res.totalChars}/${res.maxChars || ASSISTANT_MEMORY_MAX_CHARS} 字），无需重复保存。`,
      isError: false
    };
  }
  return {
    text: `已写入助理核心记忆：「${res.item?.content || content}」（已用 ${res.totalChars}/${res.maxChars || ASSISTANT_MEMORY_MAX_CHARS} 字；新对话起生效以保持当前会话缓存稳定）。`,
    isError: false
  };
}

export async function runAssistantHistoryRecallTool(args = {}, {
  conversation = null,
  store = null,
  storage = globalThis.localStorage,
  fetchImpl = globalThis.fetch,
  signal = null,
  nativeAvailable = null,
  nowMs = null
} = {}) {
  const query = String(args?.query || '').trim();
  if (!query) {
    return { text: '缺少检索关键词 query。', isError: true, recallRefs: [] };
  }
  const excludeSessionId = args?.excludeSessionId !== undefined
    ? String(args.excludeSessionId || '').trim()
    : String(conversation?.id || '').trim();

  const res = await recallAssistantHistory({
    query,
    daysAgo: args?.daysAgo,
    fromMs: args?.fromMs,
    toMs: args?.toMs,
    excludeSessionId,
    limit: args?.limit || 5
  }, { store, storage, fetchImpl, signal, nativeAvailable, nowMs });

  const hits = Array.isArray(res?.hits) ? res.hits : [];
  if (!hits.length) {
    return {
      text: `未在过往办公对话中找到与「${query}」相关的记录（已扫描 ${res?.indexedMessages || 0} 条助理消息）。请如实告知用户未查到，切勿编造。`,
      isError: false,
      recallRefs: []
    };
  }

  const recallRefs = [];
  const seenSession = new Set();
  const lines = [`【跨会话办公历史命中（共 ${hits.length} 条，引擎：${res.engine || 'fts5'}）】`];
  hits.forEach((h, idx) => {
    const title = String(h.sessionTitle || '办公对话').trim() || '办公对话';
    const dateTag = formatDateTag(h.createdAtMs);
    const roleLabel = h.role === 'assistant' ? '助手' : '用户';
    lines.push(`${idx + 1}. [${title}${dateTag ? ` · ${dateTag}` : ''} · ${roleLabel}] ${h.snippet}`);
    if (h.sessionId && !seenSession.has(h.sessionId) && recallRefs.length < 6) {
      seenSession.add(h.sessionId);
      recallRefs.push({
        sessionId: String(h.sessionId),
        sessionTitle: title,
        createdAtMs: Number(h.createdAtMs) || 0,
        snippet: String(h.snippet || '')
      });
    }
  });
  return { text: lines.join('\n'), isError: false, recallRefs };
}

export function buildAssistantMemoryTools({
  conversation = null,
  store = null,
  storage = globalThis.localStorage,
  fetchImpl = globalThis.fetch,
  enabled = null,
  nativeAvailable = null,
  nowMs = null
} = {}) {
  if (enabled === false) return [];
  if (!conversation || conversation.mode !== 'assistant' || conversation.type === 'group') {
    return [];
  }
  return [
    Object.freeze({
      name: ASSISTANT_MEMORY_SAVE_TOOL,
      serverName: '助理记忆',
      toolName: ASSISTANT_MEMORY_SAVE_TOOL,
      allowAssistant: true,
      maxSteps: 4,
      definition: MEMORY_SAVE_DEF,
      handler: (args, ctx) => runAssistantMemorySaveTool(args, {
        storage, fetchImpl, signal: ctx?.signal, nativeAvailable, nowMs
      })
    }),
    Object.freeze({
      name: ASSISTANT_HISTORY_RECALL_TOOL,
      serverName: '历史回忆',
      toolName: ASSISTANT_HISTORY_RECALL_TOOL,
      allowAssistant: true,
      maxSteps: 4,
      definition: HISTORY_RECALL_DEF,
      handler: (args, ctx) => runAssistantHistoryRecallTool(args, {
        conversation, store, storage, fetchImpl, signal: ctx?.signal, nativeAvailable, nowMs
      })
    })
  ];
}
