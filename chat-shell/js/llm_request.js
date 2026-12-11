/* Table-driven multi-protocol LLM request engine (qiban-app, OpenAI Chat, OpenAI Responses). */

import { applyDepth0Tail, loadDepth0Config } from '../adapter/kv-cache.js';
import { getDefaultChatProvider, getSettings, inferProtocol } from './settings.js';

export const THINKING_LEVELS = ['disabled', 'low', 'medium', 'high'];
export const THINKING_LABELS = { disabled: '关闭', low: '低', medium: '中', high: '高' };

const clamp = (n, min, max, fb) => (Number.isFinite(Number(n)) ? Math.max(min, Math.min(max, Number(n))) : fb);
const parseHost = (u = '') => { try { return new URL(String(u).trim()).hostname.toLowerCase(); } catch { return ''; } };
const extractText = c => (typeof c === 'string' ? c : Array.isArray(c) ? c.map(p => (typeof p === 'string' ? p : p?.text || '')).join('') : '');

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
  const effort = THINKING_LEVELS.includes(reasoningEffort) ? reasoningEffort : (settings.reasoningEffort || 'disabled');
  const skipPen = String(provider.model || '').toLowerCase().includes('grok-4');
  payload.temperature = Math.round(clamp(rawBody.temperature ?? settings.temperature, 0, 2, 0.8) * 100) / 100;

  const d0Fp = depth0Config ? depth0Config.frequencyPenalty : loadDepth0Config().frequencyPenalty;
  const fp = clamp(rawBody.frequency_penalty ?? (settings.frequencyPenalty || d0Fp), 0, 1, 0);
  if (!skipPen && fp > 0.0001) payload.frequency_penalty = Math.round(fp * 100) / 100;
  else delete payload.frequency_penalty;

  const pp = clamp(rawBody.presence_penalty ?? settings.presencePenalty, 0, 1, 0);
  if (!skipPen && pp > 0.0001) payload.presence_penalty = Math.round(pp * 100) / 100;
  else delete payload.presence_penalty;

  delete payload.thinking;
  delete payload.reasoning_effort;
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
  return { text: extractText(m.content), reasoning: String(m.reasoning_content || m.reasoning || '') };
};
const parseChatSse = (json, acc) => {
  const d = json?.choices?.[0]?.delta || {}, dt = extractText(d.content), dr = String(d.reasoning_content || d.reasoning || '');
  if (dt) acc.text += dt;
  if (dr) acc.reasoning += dr;
  return Boolean(dt || dr);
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
      const effort = THINKING_LEVELS.includes(reasoningEffort) ? reasoningEffort : (settings.reasoningEffort || 'disabled');
      const { instructions, input } = toResponsesInput(messages);
      const body = { model: provider.model, input, temperature: Math.round(clamp(cleanBody.temperature ?? settings.temperature, 0, 2, 0.8) * 100) / 100, stream: cleanBody.stream ?? settings.stream ?? true };
      if (instructions) body.instructions = instructions;
      if (effort !== 'disabled') body.reasoning = { effort };
      return body;
    },
    parseJson: json => {
      if (typeof json?.output_text === 'string' && json.output_text) return { text: json.output_text, reasoning: '' };
      let text = '', reasoning = '';
      for (const item of json?.output || []) {
        if (item?.type === 'reasoning') for (const s of item.summary || []) if (s?.text) reasoning += s.text;
        for (const c of item?.content || []) if (c?.type === 'output_text' && typeof c.text === 'string') text += c.text;
      }
      return { text, reasoning };
    },
    parseSseEvent: (json, acc) => {
      const t = String(json?.type || '');
      if (t === 'response.output_text.delta' && typeof json.delta === 'string') { acc.text += json.delta; return true; }
      if ((t === 'response.reasoning_summary_text.delta' || t === 'response.reasoning_text.delta') && typeof json.delta === 'string') { acc.reasoning += json.delta; return true; }
      if (t === 'response.completed' && !acc.text && json.response) {
        const parsed = PROTOCOL_TABLE['openai-responses'].parseJson(json.response);
        acc.text = parsed.text;
        if (!acc.reasoning) acc.reasoning = parsed.reasoning;
        return Boolean(acc.text || acc.reasoning);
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
  const { __qibanDepth0, ...cleanBody } = body || {};
  const finalMessages = applyDepth0Tail(messages, { enabled: __qibanDepth0 === true, config: depth0Config || undefined });
  const payload = handler.buildBody({ provider: active, settings, messages: finalMessages, cleanBody, reasoningEffort, depth0Config });
  if (!payload.model) throw new Error('请先在设置中填写模型名称。');
  return { protocol, provider: active, url: handler.endpoint(active), headers: handler.headers(active), body: payload };
}

export async function parseSseStream(response, protocol = 'openai-chat', { onDelta = null } = {}) {
  const handler = PROTOCOL_TABLE[protocol] || PROTOCOL_TABLE['openai-chat'];
  const ct = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (!ct.includes('text/event-stream')) {
    if (!response.body) return handler.parseJson(await response.json());
    const raw = await response.text();
    try { return handler.parseJson(JSON.parse(raw)); } catch { return { text: raw, reasoning: '' }; }
  }
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8'), acc = { text: '', reasoning: '' };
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
  const response = await fetchImpl(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body), signal: signal || undefined });
  if (!response.ok) {
    let detail = '';
    try { detail = (await response.text()).slice(0, 220); } catch {}
    throw new Error(`模型请求失败（HTTP ${response.status}）${detail ? '：' + detail : ''}`);
  }
  const result = req.body.stream
    ? await parseSseStream(response, req.protocol, { onDelta })
    : (PROTOCOL_TABLE[req.protocol] || PROTOCOL_TABLE['openai-chat']).parseJson(await response.json());
  onCompletion?.({ role: 'assistant', content: result.text, reasoning_content: result.reasoning }, req.provider);
  return result.text;
}
