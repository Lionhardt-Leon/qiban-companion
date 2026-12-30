/* Bounded LLM <-> remote MCP tool-calling loop (KV-Cache prefix safe, Depth 0 safe, abortable). */

import { requestLlmCompletion } from './llm_request.js';
import { recordDiagEvent } from './diag_logger.js';
import {
  DEFAULT_MCP_MAX_STEPS, loadMcpConfig, mcpCallTool, mcpListTools,
  saveMcpConfig, shouldEnableMcpForConversation, validateRemoteHttpUrl
} from './mcp_client.js';

const slugify = (s, fb) => (String(s || '').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 20) || fb);

const cmpAscii = (a, b) => (a < b ? -1 : (a > b ? 1 : 0));

export function buildOpenAiToolsFromServers(servers = []) {
  const tools = [];
  const toolMap = Object.create(null);
  const used = new Set();
  const orderedServers = [...(servers || [])]
    .filter(srv => srv?.enabled && validateRemoteHttpUrl(srv.url).ok)
    .sort((a, b) => cmpAscii(slugify(a.id || a.name, ''), slugify(b.id || b.name, '')) || cmpAscii(String(a.id || ''), String(b.id || '')) || cmpAscii(String(a.url || ''), String(b.url || '')));
  for (let si = 0; si < orderedServers.length; si++) {
    const srv = orderedServers[si];
    const prefix = slugify(srv.id || srv.name, `s${si + 1}`);
    const orderedTools = [...(srv.cachedTools || [])]
      .filter(t => t?.name)
      .sort((a, b) => cmpAscii(String(a.name || ''), String(b.name || '')));
    for (const t of orderedTools) {
      let fnName = `mcp__${prefix}__${slugify(t.name, 'tool')}`.slice(0, 64);
      let n = 2;
      while (used.has(fnName)) {
        const suffix = `_${n++}`;
        fnName = `${fnName.slice(0, 64 - suffix.length)}${suffix}`;
      }
      used.add(fnName);
      const desc = `[MCP:${srv.name || srv.id}] ${t.description || t.name}`.slice(0, 600);
      tools.push({
        type: 'function',
        function: {
          name: fnName,
          description: desc,
          parameters: t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : { type: 'object', properties: {} }
        }
      });
      toolMap[fnName] = { server: srv, toolName: t.name, serverName: srv.name || srv.id };
    }
  }
  tools.sort((a, b) => cmpAscii(String(a.function?.name || ''), String(b.function?.name || '')));
  return { tools, toolMap };
}

function parseToolArgs(raw = '{}') {
  if (raw && typeof raw === 'object') return raw;
  const text = String(raw || '').trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : { input: parsed };
  } catch {
    return { raw: text };
  }
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    const err = new Error('已停止生成');
    err.name = 'AbortError';
    throw err;
  }
}

export async function resolveActiveMcpToolset({ conversation, mcpConfig = null, fetchImpl = globalThis.fetch, signal = null, storage = globalThis.localStorage } = {}) {
  const cfg = mcpConfig || loadMcpConfig(storage);
  if (!shouldEnableMcpForConversation(conversation, cfg)) return { enabled: false, cfg, tools: [], toolMap: Object.create(null) };
  const servers = (cfg.servers || []).filter(s => s.enabled && validateRemoteHttpUrl(s.url).ok);
  const hydrated = [];
  let updatedAny = false;
  for (const srv of servers) {
    if (Array.isArray(srv.cachedTools) && srv.cachedTools.length) { hydrated.push(srv); continue; }
    try {
      throwIfAborted(signal);
      const res = await mcpListTools(srv, { fetchImpl, signal });
      hydrated.push({ ...srv, cachedTools: res.tools, lastError: '', lastSyncAt: Date.now() });
      updatedAny = true;
    } catch {
      hydrated.push(srv);
    }
  }
  if (updatedAny && !mcpConfig) {
    const byId = new Map(hydrated.map(s => [s.id, s]));
    saveMcpConfig({ ...cfg, servers: cfg.servers.map(s => byId.get(s.id) || s) }, storage);
  }
  const { tools, toolMap } = buildOpenAiToolsFromServers(hydrated);
  return { enabled: tools.length > 0, cfg, tools, toolMap };
}

function mergeLocalTools(remote, localTools = null, isAssistant = false) {
  if (!Array.isArray(localTools) || !localTools.length) {
    return { ...remote, hasRemote: remote.enabled, hasLocal: false, localMaxSteps: 2 };
  }
  const tools = [...(remote.tools || [])];
  const toolMap = Object.assign(Object.create(null), remote.toolMap || {});
  let addedLocal = false;
  let localMaxSteps = 2;
  for (const lt of localTools) {
    if (isAssistant && lt?.allowAssistant !== true) continue;
    const fnName = String(lt?.definition?.function?.name || lt?.name || '').trim();
    if (!fnName || !lt?.definition || typeof lt.handler !== 'function' || toolMap[fnName]) continue;
    tools.push(lt.definition);
    toolMap[fnName] = { isLocal: true, handler: lt.handler, toolName: lt.toolName || fnName, serverName: lt.serverName || '本地工具' };
    if (Number.isFinite(Number(lt.maxSteps))) localMaxSteps = Math.max(localMaxSteps, Math.min(6, Number(lt.maxSteps)));
    addedLocal = true;
  }
  tools.sort((a, b) => cmpAscii(String(a.function?.name || ''), String(b.function?.name || '')));
  return { enabled: tools.length > 0, cfg: remote.cfg, tools, toolMap, hasRemote: remote.enabled, hasLocal: addedLocal, localMaxSteps };
}

export async function runLlmWithMcpTools({
  settings, provider, messages, reasoningEffort = '', depth0Config = null, isAssistant = false, proApplied = false,
  maxTokens = 0, conversation = null, mcpConfig = null, localTools = null, signal = null, onDelta = null, fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const remoteToolset = await resolveActiveMcpToolset({ conversation, mcpConfig, fetchImpl, signal, storage });
  const toolset = mergeLocalTools(remoteToolset, localTools, isAssistant);
  const maxTok = Number.isFinite(Number(maxTokens)) && Number(maxTokens) > 0 ? Math.round(Number(maxTokens)) : 0;
  const baseBody = {
    temperature: settings.temperature,
    frequency_penalty: settings.frequencyPenalty,
    presence_penalty: settings.presencePenalty,
    stream: settings.stream !== false,
    ...(maxTok > 0 ? { max_tokens: maxTok } : {}),
    __qibanProOverride: proApplied
  };

  const meta = { reasoningProvider: '', model: '', usage: null, finishReason: '' };
  const captureMeta = (msg, usedProvider) => {
    meta.reasoningProvider = String(usedProvider?.id || '');
    meta.model = String(msg?.model || usedProvider?.model || '');
    if (msg?.usage) meta.usage = msg.usage;
    meta.finishReason = String(msg?.finish_reason || msg?.finishReason || '');
  };

  if (!toolset.enabled) {
    let reasoning = '';
    const text = await requestLlmCompletion({
      settings, provider, messages, reasoningEffort, depth0Config, signal, onDelta, fetchImpl,
      body: { ...baseBody, __qibanDepth0: !isAssistant },
      onCompletion: (msg, usedProvider) => {
        reasoning = String(msg?.reasoning_content || '');
        captureMeta(msg, usedProvider);
      }
    });
    return { text, reasoning, ...meta, proApplied, toolCalls: [], maxStepsReached: false, maxTokens: maxTok };
  }

  const maxSteps = (!toolset.hasRemote && toolset.hasLocal)
    ? Math.max(2, Math.min(6, toolset.localMaxSteps || 2))
    : Math.max(1, Math.min(10, Number(toolset.cfg?.maxSteps) || DEFAULT_MCP_MAX_STEPS));
  const loopMessages = [...messages];
  const toolTrace = [];
  let finalText = '', finalReasoning = '', maxStepsReached = false;

  for (let step = 0; step < maxSteps; step++) {
    throwIfAborted(signal);
    let stepCalls = [], stepReasoning = '';
    const stepText = await requestLlmCompletion({
      settings, provider, messages: loopMessages, reasoningEffort, depth0Config, signal, fetchImpl,
      body: { ...baseBody, tools: toolset.tools, tool_choice: 'auto', __qibanDepth0: step === 0 ? !isAssistant : false },
      onDelta: d => onDelta?.({ ...d, toolCalls: [...toolTrace] }),
      onCompletion: (msg, usedProvider) => {
        stepReasoning = String(msg?.reasoning_content || '');
        stepCalls = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];
        captureMeta(msg, usedProvider);
      }
    });
    if (stepReasoning) finalReasoning = finalReasoning ? `${finalReasoning}\n\n${stepReasoning}` : stepReasoning;
    if (!stepCalls.length) {
      finalText = stepText;
      return { text: finalText, reasoning: finalReasoning, ...meta, proApplied, toolCalls: toolTrace, maxStepsReached: false, maxTokens: maxTok };
    }

    loopMessages.push({ role: 'assistant', content: stepText || null, tool_calls: stepCalls });
    for (const tc of stepCalls) {
      throwIfAborted(signal);
      const fnName = tc.function?.name || '';
      const entry = toolset.toolMap[fnName];
      const args = parseToolArgs(tc.function?.arguments);
      const startedAt = Date.now();
      const traceItem = {
        id: tc.id,
        serverName: entry?.serverName || 'MCP',
        toolName: entry?.toolName || fnName,
        args,
        status: 'running',
        resultText: '',
        isError: false,
        durationMs: 0
      };
      toolTrace.push(traceItem);
      onDelta?.({ text: '', reasoning: finalReasoning, reasoningLen: finalReasoning.length, toolCalls: [...toolTrace] });

      let resultText = '', isError = false;
      if (!entry) {
        resultText = `未找到已注册工具：${fnName}`;
        isError = true;
      } else {
        try {
          if (entry.isLocal) {
            const out = await entry.handler(args, { signal });
            resultText = typeof out === 'string' ? out : String(out?.text ?? '');
            isError = Boolean(out && typeof out === 'object' && out.isError);
            if (Array.isArray(out?.sources) && out.sources.length) traceItem.sources = out.sources;
            if (out?.taskCard && typeof out.taskCard === 'object') traceItem.taskCard = out.taskCard;
            if (Array.isArray(out?.recallRefs) && out.recallRefs.length) traceItem.recallRefs = out.recallRefs;
          } else {
            const out = await mcpCallTool(entry.server, entry.toolName, args, { fetchImpl, signal });
            resultText = out.text;
            isError = out.isError;
          }
        } catch (err) {
          if (err?.name === 'AbortError' || signal?.aborted) throw err;
          resultText = `工具调用失败：${err?.message || err}`;
          isError = true;
        }
      }
      traceItem.status = isError ? 'error' : 'done';
      traceItem.resultText = resultText;
      traceItem.isError = isError;
      traceItem.durationMs = Date.now() - startedAt;
      recordDiagEvent({ kind: 'mcp', ok: !isError, totalMs: traceItem.durationMs, detail: `${traceItem.serverName}/${traceItem.toolName} · ${resultText.length}字`, error: isError ? resultText.slice(0, 200) : '' });
      onDelta?.({ text: '', reasoning: finalReasoning, reasoningLen: finalReasoning.length, toolCalls: [...toolTrace] });
      loopMessages.push({ role: 'tool', tool_call_id: tc.id, name: fnName, content: resultText });
    }
  }

  maxStepsReached = true;
  throwIfAborted(signal);
  let lastReasoning = '';
  finalText = await requestLlmCompletion({
    settings, provider,
    messages: [...loopMessages, { role: 'user', content: `已达到单轮最多 ${maxSteps} 步工具调用上限，请基于以上已获取的工具结果直接给出最终答复。` }],
    reasoningEffort, depth0Config, signal, fetchImpl,
    body: { ...baseBody, __qibanDepth0: false },
    onDelta: d => onDelta?.({ ...d, toolCalls: [...toolTrace] }),
    onCompletion: (msg, usedProvider) => {
      lastReasoning = String(msg?.reasoning_content || '');
      captureMeta(msg, usedProvider);
    }
  });
  if (lastReasoning) finalReasoning = finalReasoning ? `${finalReasoning}\n\n${lastReasoning}` : lastReasoning;
  return { text: finalText, reasoning: finalReasoning, ...meta, proApplied, toolCalls: toolTrace, maxStepsReached, maxTokens: maxTok };
}
