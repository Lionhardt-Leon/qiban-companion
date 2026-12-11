/* Remote MCP config store (vault key fritia_mcp_tool_config) & high-level initialize/tools/call API. */

import {
  MCP_PROTOCOL_VERSION,
  buildJsonRpcNotification,
  buildJsonRpcRequest,
  buildMcpHeaders,
  normalizeMcpHeaders,
  parseSseEvents,
  runMcpRpcSequence
} from './mcp_transport.js';

export { MCP_PROTOCOL_VERSION, buildJsonRpcNotification, buildJsonRpcRequest, buildMcpHeaders, parseSseEvents };

export const MCP_CONFIG_KEY = 'fritia_mcp_tool_config';
export const DEFAULT_MCP_MAX_STEPS = 6;
export const MCP_MAX_RESULT_CHARS = 32_000;

const LOOPBACK_RE = /^(?:localhost|::1|0\.0\.0\.0|::|127\..+|169\.254\..+|.+\.localhost)$/i;
const clampInt = (v, min, max, fb) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : fb);

export function validateRemoteHttpUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: false, url: '', error: '请填写远程 MCP 服务地址。' };
  let parsed;
  try { parsed = new URL(trimmed); } catch { return { ok: false, url: '', error: 'MCP 服务地址格式无效，请以 https:// 或 http:// 开头。' }; }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { ok: false, url: '', error: '仅支持 http:// 或 https:// 远程 MCP 地址。' };
  }
  if (parsed.username || parsed.password || parsed.hash) {
    return { ok: false, url: '', error: 'MCP 地址不可包含内嵌账号密码或锚点（请通过认证字段填写）。' };
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || LOOPBACK_RE.test(host)) {
    return { ok: false, url: '', error: '移动端不支持本机回环 / stdio，请填写局域网或远程 HTTP / SSE MCP 地址。' };
  }
  return { ok: true, url: parsed.toString(), error: '' };
}

function normalizeToolRecord(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 120);
  if (!name) return null;
  const schema = raw.inputSchema && typeof raw.inputSchema === 'object' ? raw.inputSchema : { type: 'object', properties: {} };
  return { name, description: String(raw.description || '').trim().slice(0, 600), inputSchema: schema };
}

export function normalizeMcpServer(raw = {}, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || `mcp_${Date.now().toString(36)}_${idx + 1}`).trim().slice(0, 80);
  const urlCheck = validateRemoteHttpUrl(raw.url || '');
  const cleanUrl = urlCheck.ok ? urlCheck.url : String(raw.url || '').trim().slice(0, 1024);
  const transport = ['auto', 'streamable-http', 'sse'].includes(raw.transport) ? raw.transport : 'auto';
  return {
    id,
    name: String(raw.name || `MCP 服务 ${idx + 1}`).trim().slice(0, 80) || `MCP 服务 ${idx + 1}`,
    url: cleanUrl,
    transport,
    enabled: raw.enabled !== false,
    apiKey: urlCheck.ok ? String(raw.apiKey || '').trim().slice(0, 4096) : '',
    headers: urlCheck.ok ? normalizeMcpHeaders(raw.headers) : {},
    cachedTools: Array.isArray(raw.cachedTools) ? raw.cachedTools.map(normalizeToolRecord).filter(Boolean).slice(0, 128) : [],
    lastError: String(raw.lastError || '').slice(0, 400),
    lastSyncAt: Math.max(0, Number(raw.lastSyncAt) || 0)
  };
}

export function normalizeMcpConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    version: 1,
    enabled: src.enabled === true,
    autoInOffice: src.autoInOffice !== false,
    maxSteps: clampInt(src.maxSteps, 1, 10, DEFAULT_MCP_MAX_STEPS),
    servers: Array.isArray(src.servers) ? src.servers.map(normalizeMcpServer).filter(Boolean).slice(0, 16) : []
  };
}

export function loadMcpConfig(storage = globalThis.localStorage) {
  try { return normalizeMcpConfig(JSON.parse(storage?.getItem?.(MCP_CONFIG_KEY) || '{}')); }
  catch { return normalizeMcpConfig({}); }
}

export function saveMcpConfig(next = {}, storage = globalThis.localStorage) {
  const clean = normalizeMcpConfig({ ...loadMcpConfig(storage), ...next });
  storage?.setItem?.(MCP_CONFIG_KEY, JSON.stringify(clean));
  return clean;
}

export function upsertMcpServer(server = {}, storage = globalThis.localStorage) {
  const check = validateRemoteHttpUrl(server?.url || '');
  if (!check.ok) throw new Error(check.error);
  const cfg = loadMcpConfig(storage);
  const norm = normalizeMcpServer({ ...server, url: check.url }, cfg.servers.length);
  const exists = cfg.servers.some(s => s.id === norm.id);
  const servers = exists ? cfg.servers.map(s => (s.id === norm.id ? norm : s)) : [...cfg.servers, norm];
  return saveMcpConfig({ ...cfg, servers }, storage);
}

export function deleteMcpServer(serverId = '', storage = globalThis.localStorage) {
  const cfg = loadMcpConfig(storage);
  return saveMcpConfig({ ...cfg, servers: cfg.servers.filter(s => s.id !== serverId) }, storage);
}

export function shouldEnableMcpForConversation(conversation = null, cfg = loadMcpConfig()) {
  if (!cfg?.enabled) return false;
  if (!(cfg.servers || []).some(s => s.enabled && validateRemoteHttpUrl(s.url).ok)) return false;
  if (conversation?.mcpEnabled === false) return false;
  if (conversation?.mcpEnabled === true) return true;
  return conversation?.mode === 'assistant' && cfg.autoInOffice !== false;
}

export async function mcpInitialize(server, opts = {}) {
  const { init } = await runMcpRpcSequence(server, [], { ...opts, validateUrl: validateRemoteHttpUrl });
  return init || {};
}

export async function mcpListTools(server, opts = {}) {
  const { init, results } = await runMcpRpcSequence(server, [() => buildJsonRpcRequest('tools/list', {})], { ...opts, validateUrl: validateRemoteHttpUrl });
  const list = Array.isArray(results[0]?.tools) ? results[0].tools.map(normalizeToolRecord).filter(Boolean) : [];
  return { serverInfo: init?.serverInfo || null, tools: list };
}

export function formatMcpToolResult(result = {}) {
  const blocks = Array.isArray(result?.content) ? result.content : [];
  const lines = [];
  for (const item of blocks) {
    if (!item || typeof item !== 'object') continue;
    if (item.type === 'text' && typeof item.text === 'string') lines.push(item.text);
    else if (item.type === 'resource' && typeof item.resource?.text === 'string') lines.push(item.resource.text);
    else if (item.type === 'image') lines.push(`[图片返回：${item.mimeType || 'image'}]`);
    else lines.push(JSON.stringify(item));
  }
  if (!lines.length && result?.structuredContent !== undefined) lines.push(JSON.stringify(result.structuredContent));
  const raw = lines.join('\n').trim() || JSON.stringify(result ?? {});
  return { text: raw.slice(0, MCP_MAX_RESULT_CHARS), isError: Boolean(result?.isError) };
}

export async function mcpCallTool(server, toolName, args = {}, opts = {}) {
  const { results } = await runMcpRpcSequence(
    server,
    [() => buildJsonRpcRequest('tools/call', { name: String(toolName || ''), arguments: args && typeof args === 'object' ? args : {} })],
    { ...opts, validateUrl: validateRemoteHttpUrl }
  );
  return formatMcpToolResult(results[0] || {});
}

export async function refreshMcpServerTools(serverId, { fetchImpl = globalThis.fetch, signal = null, storage = globalThis.localStorage } = {}) {
  const cfg = loadMcpConfig(storage);
  const target = cfg.servers.find(s => s.id === serverId);
  if (!target) throw new Error('未找到目标 MCP 服务。');
  try {
    const res = await mcpListTools(target, { fetchImpl, signal });
    const nextServers = cfg.servers.map(s => (s.id === serverId ? { ...s, cachedTools: res.tools, lastError: '', lastSyncAt: Date.now() } : s));
    saveMcpConfig({ ...cfg, servers: nextServers }, storage);
    return res;
  } catch (err) {
    const msg = String(err?.message || err);
    const nextServers = cfg.servers.map(s => (s.id === serverId ? { ...s, lastError: msg.slice(0, 400) } : s));
    saveMcpConfig({ ...cfg, servers: nextServers }, storage);
    throw err;
  }
}
