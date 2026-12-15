/* Protocol helpers for OpenAI Chat & Responses tool_calls parsing and message mapping. */

export function normalizeToolCalls(list = []) {
  if (!Array.isArray(list) || !list.length) return [];
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const tc = list[i];
    if (!tc || typeof tc !== 'object') continue;
    const name = String(tc.function?.name || tc.name || '').trim();
    if (!name) continue;
    const rawArgs = tc.function?.arguments ?? tc.arguments ?? '{}';
    const argsStr = typeof rawArgs === 'string' ? rawArgs : JSON.stringify(rawArgs || {});
    out.push({
      id: String(tc.id || tc.call_id || `call_${i + 1}`),
      type: 'function',
      function: { name, arguments: argsStr }
    });
  }
  return out;
}

export function mergeChatToolCallDeltas(acc, deltas = []) {
  if (!Array.isArray(deltas) || !deltas.length) return false;
  if (!Array.isArray(acc._tcMap)) acc._tcMap = [];
  let changed = false;
  for (const d of deltas) {
    if (!d || typeof d !== 'object') continue;
    const idx = Number.isInteger(d.index) && d.index >= 0 ? d.index : acc._tcMap.length;
    const cur = acc._tcMap[idx] || (acc._tcMap[idx] = { id: '', type: 'function', function: { name: '', arguments: '' } });
    if (typeof d.id === 'string' && d.id) { cur.id = d.id; changed = true; }
    if (typeof d.function?.name === 'string' && d.function.name) { cur.function.name += d.function.name; changed = true; }
    if (typeof d.function?.arguments === 'string' && d.function.arguments) { cur.function.arguments += d.function.arguments; changed = true; }
  }
  acc.toolCalls = normalizeToolCalls(acc._tcMap);
  return changed;
}

export function mapResponsesTools(tools = []) {
  if (!Array.isArray(tools) || !tools.length) return undefined;
  return tools.map(t => {
    const fn = t?.function || t || {};
    return {
      type: 'function',
      name: String(fn.name || ''),
      description: String(fn.description || ''),
      parameters: fn.parameters && typeof fn.parameters === 'object' ? fn.parameters : { type: 'object', properties: {} }
    };
  }).filter(t => t.name);
}

export function mapResponsesToolMessage(msg) {
  if (!msg || typeof msg !== 'object') return null;
  if (msg.role === 'tool') {
    return [{
      type: 'function_call_output',
      call_id: String(msg.tool_call_id || ''),
      output: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content || '')
    }];
  }
  if (msg.role === 'assistant' && Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
    const items = [];
    if (typeof msg.content === 'string' && msg.content.trim()) {
      items.push({ role: 'assistant', content: msg.content });
    }
    for (const tc of normalizeToolCalls(msg.tool_calls)) {
      items.push({ type: 'function_call', call_id: tc.id, name: tc.function.name, arguments: tc.function.arguments });
    }
    return items;
  }
  return null;
}

export function extractResponsesToolCalls(output = []) {
  if (!Array.isArray(output)) return [];
  return normalizeToolCalls(output.filter(it => it && it.type === 'function_call'));
}

export function mergeResponsesToolSse(json, acc) {
  const t = String(json?.type || '');
  if (!Array.isArray(acc._respTc)) acc._respTc = [];
  if (t === 'response.output_item.added' && json.item?.type === 'function_call') {
    const item = json.item;
    acc._respTc.push({
      id: String(item.call_id || item.id || `call_${acc._respTc.length + 1}`),
      _itemId: String(item.id || ''),
      type: 'function',
      function: { name: String(item.name || ''), arguments: String(item.arguments || '') }
    });
    acc.toolCalls = normalizeToolCalls(acc._respTc);
    return true;
  }
  if (t === 'response.function_call_arguments.delta' && typeof json.delta === 'string') {
    const target = acc._respTc.find(x => (json.item_id && x._itemId === json.item_id) || (json.call_id && x.id === json.call_id)) || acc._respTc.at(-1);
    if (target) {
      target.function.arguments += json.delta;
      acc.toolCalls = normalizeToolCalls(acc._respTc);
      return true;
    }
  }
  return false;
}

const SECRET_QUERY_RE = /(?:key|token|secret|auth|password|sig)/i;

export function sanitizeSnapshotUrl(rawUrl = '') {
  try {
    const u = new URL(String(rawUrl || ''));
    u.username = ''; u.password = '';
    for (const k of [...u.searchParams.keys()]) if (SECRET_QUERY_RE.test(k)) u.searchParams.set(k, '[REDACTED]');
    return u.toString();
  } catch { return String(rawUrl || '').replace(/([?&](?:api_?key|key|token|secret|auth)=)[^&]*/gi, '$1[REDACTED]'); }
}

export function cloneSnapshotMessages(messages = []) {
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

export function extractResponseModel(json = null) {
  const raw = json?.model ?? json?.response?.model ?? '';
  return typeof raw === 'string' ? raw.trim().slice(0, 120) : '';
}

export function formatModelTelemetry(reqModel = '', actualModel = '') {
  const req = String(reqModel || '').trim();
  const act = String(actualModel || '').trim();
  if (!act || !req || act === req) return act || req;
  return `${req}->${act}`;
}
