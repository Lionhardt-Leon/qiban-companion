/* Clean low-level remote MCP JSON-RPC 2.0 transport (Streamable HTTP + Legacy SSE fallback). */

export const MCP_PROTOCOL_VERSION = '2025-03-26';

let rpcSeq = 1;
const nextRpcId = () => `qiban_mcp_${Date.now().toString(36)}_${rpcSeq++}`;

export const buildJsonRpcRequest = (method, params = {}, id = nextRpcId()) => ({ jsonrpc: '2.0', id, method, params });
export const buildJsonRpcNotification = (method, params) => (params === undefined ? { jsonrpc: '2.0', method } : { jsonrpc: '2.0', method, params });

export function normalizeMcpHeaders(raw = {}) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k || '').trim().slice(0, 120);
    const val = String(v ?? '').trim().slice(0, 4096);
    if (!key || !val || /[\r\n]/.test(key) || /[\r\n]/.test(val)) continue;
    if (['host', 'content-length', 'connection', 'cookie', 'origin', 'referer'].includes(key.toLowerCase())) continue;
    out[key] = val;
  }
  return out;
}

export function buildMcpHeaders(server = {}, sessionId = '', accept = 'application/json, text/event-stream') {
  const headers = { 'Content-Type': 'application/json', Accept: accept };
  for (const [k, v] of Object.entries(normalizeMcpHeaders(server.headers))) headers[k] = v;
  const hasAuth = Object.keys(headers).some(k => k.toLowerCase() === 'authorization');
  const key = String(server.apiKey || '').trim();
  if (key && !hasAuth) {
    headers.Authorization = /^Bearer\s+/i.test(key) ? key : `Bearer ${key}`;
  }
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;
  return headers;
}

export function parseSseEvents(raw = '') {
  const events = [];
  let eventName = 'message', dataLines = [];
  const flush = () => {
    if (!dataLines.length) return;
    events.push({ event: eventName || 'message', data: dataLines.join('\n') });
    eventName = 'message'; dataLines = [];
  };
  for (const line of String(raw || '').split(/\r?\n/)) {
    if (!line.trim()) { flush(); continue; }
    if (line.startsWith(':')) continue;
    const idx = line.indexOf(':');
    const field = idx < 0 ? line : line.slice(0, idx);
    const val = idx < 0 ? '' : line.slice(idx + 1).replace(/^ /, '');
    if (field === 'event') eventName = val;
    else if (field === 'data') dataLines.push(val);
  }
  flush();
  return events;
}

function unwrapRpcMessage(msg) {
  if (!msg || typeof msg !== 'object') throw new Error('MCP 服务返回了无效的 JSON-RPC 载荷。');
  if (msg.error) throw new Error(`MCP 错误（${msg.error.code ?? 'RPC'}）：${msg.error.message || '未知错误'}`);
  return msg.result;
}

export async function postStreamableRpc(url, server, rpcBody, { sessionId = '', fetchImpl = globalThis.fetch, signal = null } = {}) {
  const resp = await fetchImpl(url, {
    method: 'POST',
    headers: buildMcpHeaders(server, sessionId),
    body: JSON.stringify(rpcBody),
    signal: signal || undefined
  });
  const nextSession = resp.headers?.get?.('mcp-session-id') || sessionId;
  if (!resp.ok) {
    let detail = '';
    try { detail = (await resp.text()).slice(0, 180); } catch {}
    const err = new Error(`MCP HTTP ${resp.status}${detail ? '：' + detail : ''}`);
    err.status = resp.status;
    throw err;
  }
  if (resp.status === 202 || resp.status === 204 || rpcBody.id === undefined) return { result: null, sessionId: nextSession };
  const ct = String(resp.headers?.get?.('content-type') || '').toLowerCase();
  if (ct.includes('text/event-stream')) {
    const raw = await resp.text();
    const msgs = parseSseEvents(raw).map(ev => { try { return JSON.parse(ev.data); } catch { return null; } }).filter(Boolean);
    const hit = msgs.find(m => m.id === rpcBody.id) || msgs.find(m => 'result' in m || 'error' in m);
    return { result: unwrapRpcMessage(hit), sessionId: nextSession };
  }
  const text = await resp.text();
  if (!text.trim()) return { result: null, sessionId: nextSession };
  return { result: unwrapRpcMessage(JSON.parse(text)), sessionId: nextSession };
}

export async function runLegacySseRpc(server, rpcRequests = [], { validateUrl, fetchImpl = globalThis.fetch, signal = null } = {}) {
  const check = validateUrl(server.url);
  if (!check.ok) throw new Error(check.error);
  const baseOrigin = new URL(check.url).origin;
  const raceWithTimeout = (promise, ms, msg) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(msg)), ms);
    promise.then(
      val => { clearTimeout(timer); resolve(val); },
      err => { clearTimeout(timer); reject(err); }
    );
  });
  const sseCtrl = typeof AbortController === 'function' ? new AbortController() : null;
  const onAbort = () => sseCtrl?.abort();
  signal?.addEventListener?.('abort', onAbort, { once: true });
  const headers = buildMcpHeaders(server, '', 'text/event-stream');
  delete headers['Content-Type'];
  const sseResp = await fetchImpl(check.url, { method: 'GET', headers, signal: sseCtrl?.signal || signal || undefined });
  if (!sseResp.ok || !sseResp.body) throw new Error(`MCP SSE 连接失败（HTTP ${sseResp.status}）。`);

  const reader = sseResp.body.getReader(), decoder = new TextDecoder('utf-8');
  let buf = '';
  const pending = new Map();
  let endpointResolve = null;
  const endpointPromise = new Promise(r => { endpointResolve = r; });

  const pump = (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split(/\r?\n\r?\n/);
        buf = parts.pop() || '';
        for (const block of parts) {
          for (const ev of parseSseEvents(block + '\n\n')) {
            if (ev.event === 'endpoint' && ev.data.trim()) {
              const target = new URL(ev.data.trim(), check.url);
              if (target.origin === baseOrigin && validateUrl(target.toString()).ok) endpointResolve?.(target.toString());
            } else if (ev.data.trim().startsWith('{')) {
              try {
                const msg = JSON.parse(ev.data);
                if (msg.id !== undefined && pending.has(msg.id)) {
                  const slot = pending.get(msg.id); pending.delete(msg.id); slot.resolve(msg);
                }
              } catch {}
            }
          }
        }
      }
    } catch {}
  })();

  try {
    const resolved = await raceWithTimeout(endpointPromise, 10_000, '等待 MCP SSE endpoint 超时。');
    const results = [];
    for (const req of rpcRequests) {
      if (req.id === undefined) {
        await fetchImpl(resolved, { method: 'POST', headers: buildMcpHeaders(server), body: JSON.stringify(req), signal: signal || undefined }).catch(() => {});
        continue;
      }
      let waiter;
      const waitP = new Promise(r => { waiter = r; });
      pending.set(req.id, { resolve: waiter });
      const res = await fetchImpl(resolved, { method: 'POST', headers: buildMcpHeaders(server), body: JSON.stringify(req), signal: signal || undefined });
      if (!res.ok) { pending.delete(req.id); throw new Error(`MCP SSE 请求失败（HTTP ${res.status}）。`); }
      const ct = String(res.headers?.get?.('content-type') || '').toLowerCase();
      if (res.status === 200 && ct.includes('application/json')) {
        pending.delete(req.id);
        results.push(unwrapRpcMessage(await res.json()));
      } else {
        const msg = await raceWithTimeout(waitP, 25_000, '等待 MCP SSE 响应超时。');
        results.push(unwrapRpcMessage(msg));
      }
    }
    return results;
  } finally {
    signal?.removeEventListener?.('abort', onAbort);
    try { await reader.cancel(); } catch {}
    try { sseCtrl?.abort(); } catch {}
    await pump.catch(() => {});
  }
}

export async function runMcpRpcSequence(server, opBuilders = [], { validateUrl, fetchImpl = globalThis.fetch, signal = null } = {}) {
  const check = validateUrl(server?.url || '');
  if (!check.ok) throw new Error(check.error);
  const initReq = buildJsonRpcRequest('initialize', {
    protocolVersion: MCP_PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: 'QibanCompanion', version: '1.0.0' }
  });
  const initNotif = buildJsonRpcNotification('notifications/initialized');
  const opReqs = opBuilders.map(fn => fn());

  if (server.transport === 'sse') {
    const out = await runLegacySseRpc(server, [initReq, initNotif, ...opReqs], { validateUrl, fetchImpl, signal });
    return { init: out[0], results: out.slice(1) };
  }
  try {
    const initRes = await postStreamableRpc(check.url, server, initReq, { fetchImpl, signal });
    let sessionId = initRes.sessionId || '';
    await postStreamableRpc(check.url, server, initNotif, { sessionId, fetchImpl, signal }).catch(() => {});
    const results = [];
    for (const req of opReqs) {
      const r = await postStreamableRpc(check.url, server, req, { sessionId, fetchImpl, signal });
      sessionId = r.sessionId || sessionId;
      results.push(r.result);
    }
    return { init: initRes.result, results };
  } catch (err) {
    if (server.transport === 'auto' && [404, 405].includes(err?.status)) {
      const out = await runLegacySseRpc(server, [initReq, initNotif, ...opReqs], { validateUrl, fetchImpl, signal });
      return { init: out[0], results: out.slice(1) };
    }
    throw err;
  }
}
