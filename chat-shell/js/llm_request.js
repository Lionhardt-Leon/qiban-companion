/* Table-driven multi-protocol LLM request engine (qiban-app, OpenAI Chat, OpenAI Responses). */

import { applyDepth0Tail, loadDepth0Config } from '../adapter/kv-cache.js';
import { getDefaultChatProvider, getSettings, inferProtocol } from './settings.js';
import { extractResponsesToolCalls, mapResponsesToolMessage, mapResponsesTools, mergeChatToolCallDeltas, mergeResponsesToolSse, normalizeToolCalls } from './llm_tools.js';
import { recordDiagEvent } from './diag_logger.js';

export const THINKING_LEVELS = ['disabled', 'low', 'medium', 'high', 'max'];
export const DEEPSEEK_THINKING_LEVELS = ['disabled', 'low', 'high', 'max'];
export const THINKING_LABELS = { disabled: '关闭', low: '低', medium: '中', high: '高', max: '极高' };
export const getThinkingLevelsForProvider = (p = {}) => (isDeepSeekEndpoint(p) ? DEEPSEEK_THINKING_LEVELS : ['disabled', 'low', 'medium', 'high']);
export const normalizeEffortForProvider = (p, raw) => {
  const lv = THINKING_LEVELS.includes(raw) ? raw : 'disabled';
  return lv === 'disabled' ? 'disabled' : (isDeepSeekEndpoint(p) ? (lv === 'medium' ? 'high' : lv) : (lv === 'max' ? 'high' : lv));
};

const SECRET_QUERY_RE = /(?:key|token|secret|auth|password|sig)/i;
const SAFE_PARAM_KEYS = ['stream', 'temperature', 'frequency_penalty', 'presence_penalty', 'thinking', 'reasoning_effort', 'reasoning', 'max_tokens'];
let lastRequestSnapshot = null;

const clamp = (n, min, max, fb) => (Number.isFinite(Number(n)) ? Math.max(min, Math.min(max, Number(n))) : fb);
const parseHost = (u = '') => { try { return new URL(String(u).trim()).hostname.toLowerCase(); } catch { return ''; } };
const extractText = c => (typeof c === 'string' ? c : Array.isArray(c) ? c.map(p => (typeof p === 'string' ? p : p?.text || '')).join('') : '');

function sanitizeSnapshotUrl(rawUrl = '') {
  try {
    const u = new URL(String(rawUrl || ''));
    u.username = ''; u.password = '';
    for (const k of [...u.searchParams.keys()]) if (SECRET_QUERY_RE.test(k)) u.searchParams.set(k, '[REDACTED]');
    return u.toString();
  } catch { return String(rawUrl || '').replace(/([?&](?:api_?key|key|token|secret|auth)=)[^&]*/gi, '$1[REDACTED]'); }
}

function cloneSnapshotMessages(messages = []) {
  return (Array.isArray(messages) ? messages : []).map(m => {
    if (!m || typeof m !== 'object') return m;
    const extra = { ...(Array.isArray(m.tool_calls) && m.tool_calls.length ? { tool_calls: structuredClone(m.tool_calls) } : {}), ...(m.tool_call_id ? { tool_call_id: String(m.tool_call_id) } : {}), ...(m.name ? { name: String(m.name) } : {}) };
    if (typeof m.content === 'string') return { role: String(m.role || ''), content: m.content, ...extra };
    if (!Array.isArray(m.content)) return { role: String(m.role || ''), content: '', ...extra };
    return {
      role: String(m.role || ''), ...extra,
      content: m.content.map(p => (p?.type === 'image_url' && typeof p.image_url?.url === 'string' && p.image_url.url.startsWith('data:') && p.image_url.url.length > 256
        ? { type: 'image_url', image_url: { url: `[data-image omitted: ${p.image_url.url.length} chars]` } }
        : (p && typeof p === 'object' ? { ...p } : p)))
    };
  });
}

export function extractUsageStats(raw = null) {
  if (!raw || typeof raw !== 'object') return null;
  const num = v => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : null);
  const prompt_tokens = num(raw.prompt_tokens ?? raw.input_tokens);
  const completion_tokens = num(raw.completion_tokens ?? raw.output_tokens);
  const total_tokens = num(raw.total_tokens) ?? (prompt_tokens != null && completion_tokens != null ? prompt_tokens + completion_tokens : null);
  const cached_tokens = num(raw.prompt_cache_hit_tokens ?? raw.prompt_tokens_details?.cached_tokens ?? raw.input_tokens_details?.cached_tokens ?? raw.cache_read_input_tokens);
  const prompt_cache_miss_tokens = num(raw.prompt_cache_miss_tokens) ?? (prompt_tokens != null && cached_tokens != null ? Math.max(0, prompt_tokens - cached_tokens) : null);
  const cache_hit_rate = prompt_tokens > 0 && cached_tokens != null ? Math.round(Math.min(100, (cached_tokens / prompt_tokens) * 100) * 10) / 10 : null;
  if (prompt_tokens == null && completion_tokens == null && cached_tokens == null) return null;
  return { prompt_tokens, completion_tokens, total_tokens, prompt_cache_hit_tokens: cached_tokens, cached_tokens, prompt_cache_miss_tokens, cache_hit_rate };
}

function recordRequestSnapshot(req, finalMessages) {
  const params = {};
  for (const k of SAFE_PARAM_KEYS) if (req.body && req.body[k] !== undefined) params[k] = structuredClone(req.body[k]);
  lastRequestSnapshot = {
    timestamp: new Date().toISOString(), protocol: req.protocol, providerId: String(req.provider?.id || ''),
    url: sanitizeSnapshotUrl(req.url), model: String(req.body?.model || ''), proOverride: Boolean(req.proOverride), params,
    messages: cloneSnapshotMessages(finalMessages), usage: null, status: 'pending', httpStatus: null, durationMs: null
  };
  return lastRequestSnapshot;
}

export const getLastRequestSnapshot = () => (lastRequestSnapshot ? structuredClone(lastRequestSnapshot) : null);
export const clearLastRequestSnapshot = () => { lastRequestSnapshot = null; };

function joinEndpoint(baseUrl, suffix) {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!clean) throw new Error('请先在设置中配置接口地址（Base URL）。');
  return clean.endsWith('/' + suffix) ? clean : `${clean}/${suffix}`;
}

export function isDeepSeekEndpoint(provider = {}) {
  const host = parseHost(provider.baseUrl);
  const model = String(provider.model || '').trim().toLowerCase();
  if (host.includes('deepseek')) return true;
  if ((provider.id === 'qiban-app' || host === 'qiban.app') && model.includes('deepseek')) return true;
  return false;
}

const isStandardReasoningModel = m => /\b(?:o1|o3|o4|gpt-5|gemini-2\.5|gemini-3|claude-(?:3\.7|4))\b/i.test(String(m || ''));

function applyChatParams(provider, payload, settings, rawBody, reasoningEffort, depth0Config = null) {
  const effort = normalizeEffortForProvider(provider, THINKING_LEVELS.includes(reasoningEffort) ? reasoningEffort : (settings.reasoningEffort || 'disabled'));
  const skipPen = String(provider.model || '').toLowerCase().includes('grok-4');
  payload.temperature = Math.round(clamp(rawBody.temperature ?? settings.temperature, 0, 2, 0.8) * 100) / 100;
  const d0Fp = depth0Config ? depth0Config.frequencyPenalty : loadDepth0Config().frequencyPenalty;
  const fp = clamp(rawBody.frequency_penalty ?? (settings.frequencyPenalty || d0Fp), 0, 1, 0);
  if (!skipPen && fp > 0.0001) payload.frequency_penalty = Math.round(fp * 100) / 100; else delete payload.frequency_penalty;
  const pp = clamp(rawBody.presence_penalty ?? settings.presencePenalty, 0, 1, 0);
  if (!skipPen && pp > 0.0001) payload.presence_penalty = Math.round(pp * 100) / 100; else delete payload.presence_penalty;
  delete payload.thinking; delete payload.reasoning_effort;
  if (isDeepSeekEndpoint(provider)) {
    if (effort === 'disabled') payload.thinking = { type: 'disabled' };
    else { payload.thinking = { type: 'enabled' }; payload.reasoning_effort = effort; }
  } else if (effort !== 'disabled' && isStandardReasoningModel(provider.model)) {
    payload.reasoning_effort = effort;
  }
  return payload;
}

function toResponsesInput(messages = []) {
  const instructions = [], input = [];
  for (const msg of messages) {
    if (!msg) continue;
    if (msg.role === 'system') { const t = extractText(msg.content); if (t) instructions.push(t); continue; }
    const mappedTool = mapResponsesToolMessage(msg);
    if (mappedTool) { input.push(...mappedTool); continue; }
    const role = msg.role === 'assistant' ? 'assistant' : 'user';
    if (typeof msg.content === 'string') { input.push({ role, content: msg.content }); continue; }
    if (Array.isArray(msg.content)) {
      const parts = msg.content.map(p => {
        if (p?.type === 'image_url' && p.image_url?.url) return { type: 'input_image', image_url: p.image_url.url };
        if (typeof p?.text === 'string') return { type: role === 'assistant' ? 'output_text' : 'input_text', text: p.text };
        return null;
      }).filter(Boolean);
      input.push({ role, content: parts });
    }
  }
  return { instructions: instructions.join('\n\n'), input };
}

function buildHeaders(provider, isManaged) {
  const headers = { 'Content-Type': 'application/json' };
  const key = String(provider.apiKey || '').trim();
  if (isManaged) { if (key && key !== 'qiban-app-managed') headers['X-Qiban-Api-Key'] = key; }
  else if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}

const parseChatJson = json => {
  const m = json?.choices?.[0]?.message || {};
  return { text: extractText(m.content), reasoning: String(m.reasoning_content || m.reasoning || ''), toolCalls: normalizeToolCalls(m.tool_calls), usage: extractUsageStats(json?.usage) };
};
const parseChatSse = (json, acc) => {
  const usage = extractUsageStats(json?.usage);
  if (usage) acc.usage = usage;
  const d = json?.choices?.[0]?.delta || {}, dt = extractText(d.content), dr = String(d.reasoning_content || d.reasoning || '');
  if (dt) acc.text += dt;
  if (dr) acc.reasoning += dr;
  const tcChanged = mergeChatToolCallDeltas(acc, d.tool_calls);
  return Boolean(dt || dr || tcChanged);
};

export const PROTOCOL_TABLE = {
  'qiban-app': {
    endpoint: p => joinEndpoint(p.baseUrl || 'https://qiban.app/v1', 'chat/completions'),
    headers: p => buildHeaders(p, true),
    buildBody: ({ provider, settings, messages, cleanBody, reasoningEffort, depth0Config }) =>
      applyChatParams(provider, { ...cleanBody, model: provider.model || settings.model || 'qiban-chat', messages, stream: cleanBody.stream ?? settings.stream ?? true }, settings, cleanBody, reasoningEffort, depth0Config),
    parseJson: parseChatJson,
    parseSseEvent: parseChatSse
  },
  'openai-chat': {
    endpoint: p => joinEndpoint(p.baseUrl, 'chat/completions'),
    headers: p => buildHeaders(p, false),
    buildBody: ({ provider, settings, messages, cleanBody, reasoningEffort, depth0Config }) =>
      applyChatParams(provider, { ...cleanBody, model: provider.model, messages, stream: cleanBody.stream ?? settings.stream ?? true }, settings, cleanBody, reasoningEffort, depth0Config),
    parseJson: parseChatJson,
    parseSseEvent: parseChatSse
  },
  'openai-responses': {
    endpoint: p => joinEndpoint(p.baseUrl, 'responses'),
    headers: p => buildHeaders(p, false),
    buildBody: ({ provider, settings, messages, cleanBody, reasoningEffort }) => {
      const effort = normalizeEffortForProvider(provider, THINKING_LEVELS.includes(reasoningEffort) ? reasoningEffort : (settings.reasoningEffort || 'disabled'));
      const { instructions, input } = toResponsesInput(messages);
      const body = { model: provider.model, input, temperature: Math.round(clamp(cleanBody.temperature ?? settings.temperature, 0, 2, 0.8) * 100) / 100, stream: cleanBody.stream ?? settings.stream ?? true };
      const mappedTools = mapResponsesTools(cleanBody.tools);
      if (mappedTools?.length) body.tools = mappedTools;
      if (instructions) body.instructions = instructions;
      if (effort !== 'disabled') body.reasoning = { effort };
      return body;
    },
    parseJson: json => {
      const usage = extractUsageStats(json?.usage), toolCalls = extractResponsesToolCalls(json?.output);
      if (typeof json?.output_text === 'string' && json.output_text) return { text: json.output_text, reasoning: '', toolCalls, usage };
      let text = '', reasoning = '';
      for (const item of json?.output || []) {
        if (item?.type === 'reasoning') for (const s of item.summary || []) if (s?.text) reasoning += s.text;
        for (const c of item?.content || []) if (c?.type === 'output_text' && typeof c.text === 'string') text += c.text;
      }
      return { text, reasoning, toolCalls, usage };
    },
    parseSseEvent: (json, acc) => {
      const t = String(json?.type || ''), usage = extractUsageStats(json?.response?.usage || json?.usage);
      if (usage) acc.usage = usage;
      if (t === 'response.output_text.delta' && typeof json.delta === 'string') { acc.text += json.delta; return true; }
      if ((t === 'response.reasoning_summary_text.delta' || t === 'response.reasoning_text.delta') && typeof json.delta === 'string') { acc.reasoning += json.delta; return true; }
      if (mergeResponsesToolSse(json, acc)) return true;
      if (t === 'response.completed' && json.response) {
        const parsed = PROTOCOL_TABLE['openai-responses'].parseJson(json.response);
        if (!acc.text) acc.text = parsed.text;
        if (!acc.reasoning) acc.reasoning = parsed.reasoning;
        if (!acc.toolCalls?.length && parsed.toolCalls?.length) acc.toolCalls = parsed.toolCalls;
        if (parsed.usage) acc.usage = parsed.usage;
        return Boolean(acc.text || acc.reasoning || acc.toolCalls?.length);
      }
      return false;
    }
  }
};

export function buildProviderRequest({ provider, settings = getSettings(), messages = [], body = {}, reasoningEffort = '', depth0Config = null } = {}) {
  const active = provider || getDefaultChatProvider(settings);
  if (!active || !active.baseUrl) throw new Error('尚未配置可用对话模型，请先打开设置配置接口。');
  const protocol = inferProtocol(active);
  const handler = PROTOCOL_TABLE[protocol] || PROTOCOL_TABLE['openai-chat'];
  const { __qibanDepth0, __qibanProOverride, __qibanDiagKind, __qibanBackground, ...cleanBody } = body || {};
  const finalMessages = applyDepth0Tail(messages, { enabled: __qibanDepth0 === true, config: depth0Config || undefined });
  const payload = handler.buildBody({ provider: active, settings, messages: finalMessages, cleanBody, reasoningEffort, depth0Config });
  if (!payload.model) throw new Error('请先在设置中填写模型名称。');
  return { protocol, provider: active, url: handler.endpoint(active), headers: handler.headers(active), body: payload, proOverride: __qibanProOverride === true, diagKind: __qibanDiagKind || 'chat', isBackground: __qibanBackground === true, _messages: finalMessages };
}

export async function parseSseStream(response, protocol = 'openai-chat', { onDelta = null } = {}) {
  const handler = PROTOCOL_TABLE[protocol] || PROTOCOL_TABLE['openai-chat'];
  const ct = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (!ct.includes('text/event-stream')) {
    if (!response.body) return handler.parseJson(await response.json());
    const raw = await response.text();
    try { return handler.parseJson(JSON.parse(raw)); } catch { return { text: raw, reasoning: '', usage: null }; }
  }
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8'), acc = { text: '', reasoning: '', toolCalls: [], usage: null };
  let buf = '';
  const flush = final => {
    const lines = buf.split(/\r?\n/);
    buf = final ? '' : (lines.pop() ?? '');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        if (handler.parseSseEvent(JSON.parse(data), acc) && onDelta) {
          onDelta({ text: acc.text, reasoning: acc.reasoning, reasoningLen: acc.reasoning.length });
        }
      } catch {}
    }
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      flush(false);
    }
    buf += decoder.decode();
    flush(true);
  } finally { try { reader.releaseLock(); } catch {} }
  return acc;
}

export async function requestLlmCompletion({
  settings = getSettings(), provider = null, messages = [], body = {}, reasoningEffort = '',
  depth0Config = null, signal = null, onDelta = null, onCompletion = null, fetchImpl = globalThis.fetch
} = {}) {
  const req = buildProviderRequest({ provider, settings, messages, body, reasoningEffort, depth0Config });
  const snap = !req.isBackground && req.diagKind === 'chat' ? recordRequestSnapshot(req, req._messages || messages) : { httpStatus: null, status: 'pending', durationMs: null, usage: null };
  const bodyJson = JSON.stringify(req.body), reqBytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(bodyJson).length : bodyJson.length;
  const startedAt = Date.now();
  let firstTokenAt = 0;
  const wrappedDelta = d => { if (!firstTokenAt && (d?.text || d?.reasoning)) firstTokenAt = Date.now(); onDelta?.(d); };
  try {
    const response = await fetchImpl(req.url, { method: 'POST', headers: req.headers, body: bodyJson, signal: signal || undefined });
    snap.httpStatus = response.status;
    if (!response.ok) {
      let detail = ''; try { detail = (await response.text()).slice(0, 220); } catch {}
      snap.status = 'error'; snap.durationMs = Date.now() - startedAt;
      const httpErr = new Error(`模型请求失败（HTTP ${response.status}）${detail ? '：' + detail : ''}`);
      httpErr.status = response.status; throw httpErr;
    }
    const result = req.body.stream
      ? await parseSseStream(response, req.protocol, { onDelta: wrappedDelta })
      : (PROTOCOL_TABLE[req.protocol] || PROTOCOL_TABLE['openai-chat']).parseJson(await response.json());
    const totalMs = Date.now() - startedAt, ttftMs = firstTokenAt ? firstTokenAt - startedAt : totalMs;
    const u = result.usage || null, compTok = u?.completion_tokens ?? null;
    const decMs = firstTokenAt && totalMs > ttftMs + 15 ? totalMs - ttftMs : totalMs;
    const tokPerSec = compTok > 0 && decMs > 0 ? Math.round((compTok / (decMs / 1000)) * 10) / 10 : null;
    snap.usage = u; snap.status = 'ok'; snap.durationMs = totalMs;
    const metrics = { httpStatus: response.status, protocol: req.protocol, model: req.body.model, ttftMs, totalMs, tokPerSec, reqBytes, usage: u };
    recordDiagEvent({ kind: req.diagKind, ok: true, status: response.status, protocol: req.protocol, model: req.body.model, ttftMs, totalMs, tokPerSec, promptTokens: u?.prompt_tokens, cacheHitTokens: u?.prompt_cache_hit_tokens, cacheRate: u?.cache_hit_rate, completionTokens: compTok, reqBytes, detail: req.proOverride ? 'pro-override' : (req.body.stream ? 'sse' : 'json') });
    onCompletion?.({ role: 'assistant', content: result.text, reasoning_content: result.reasoning, tool_calls: result.toolCalls || [], usage: u, model: req.body.model }, req.provider, metrics);
    return result.text;
  } catch (err) {
    snap.status = err?.name === 'AbortError' ? 'aborted' : 'error'; snap.durationMs = Date.now() - startedAt;
    recordDiagEvent({ kind: req.diagKind, ok: false, status: err?.status ?? snap.httpStatus, protocol: req.protocol, model: req.body.model, totalMs: snap.durationMs, reqBytes, error: err?.message || String(err) });
    throw err;
  }
}
