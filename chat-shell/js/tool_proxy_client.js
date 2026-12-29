/* Pure native tool proxy client & Vault-backed fritia_tool_config store (zero DOM). */

export const TOOL_CONFIG_KEY = 'fritia_tool_config';
const MEDIA_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const MEDIA_URL_RE = /^(?:\.?\/)?api\/tools\/media-cache\?id=([A-Za-z0-9_-]{1,80})(?:&format=dataUrl)?$/i;

const inFlightMediaCache = new Map();

export function isNativeToolProxyAvailable() {
  const native = globalThis.window?.QibanNative;
  const caps = globalThis.window?.QibanProfile?.capabilities;
  return Boolean(native?.available && caps?.nativeToolProxy === true);
}

export function isValidToolMediaId(id) {
  return MEDIA_ID_RE.test(String(id || '').trim());
}

export function resolveToolMediaUrl(idOrPath) {
  const raw = String(idOrPath || '').trim();
  if (!raw || raw.includes('..') || raw.includes('\\')) return '';
  if (MEDIA_ID_RE.test(raw)) {
    return `api/tools/media-cache?id=${encodeURIComponent(raw)}`;
  }
  const m = MEDIA_URL_RE.exec(raw);
  if (m && MEDIA_ID_RE.test(m[1])) {
    return `api/tools/media-cache?id=${encodeURIComponent(m[1])}`;
  }
  return '';
}

function readRawToolConfig(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem?.(TOOL_CONFIG_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function normalizeWeatherBaseUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    if (!u.hostname || u.username || u.password) return '';
    return `${u.origin}${u.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function loadToolConfig(storage = globalThis.localStorage) {
  const raw = readRawToolConfig(storage);
  const rich = raw.richTools && typeof raw.richTools === 'object' ? raw.richTools : {};
  const weather = raw.weather && typeof raw.weather === 'object' ? raw.weather : {};
  const search = raw.search && typeof raw.search === 'object' ? raw.search : {};
  return {
    ...raw,
    overseasSearch: raw.overseasSearch === true,
    search: {
      ...search,
      serperApiKey: String(search.serperApiKey || '').trim()
    },
    richTools: {
      companionEnabled: rich.companionEnabled === true,
      assistantEnabled: rich.assistantEnabled !== false
    },
    weather: {
      baseUrl: normalizeWeatherBaseUrl(weather.baseUrl || weather.host || ''),
      apiKey: String(weather.apiKey || '').trim(),
      provider: String(weather.provider || '').trim()
    }
  };
}

export function saveToolConfig(patch = {}, storage = globalThis.localStorage) {
  const prev = loadToolConfig(storage);
  const nextRich = patch.richTools
    ? {
        companionEnabled: patch.richTools.companionEnabled !== undefined
          ? Boolean(patch.richTools.companionEnabled)
          : prev.richTools.companionEnabled,
        assistantEnabled: patch.richTools.assistantEnabled !== undefined
          ? Boolean(patch.richTools.assistantEnabled)
          : prev.richTools.assistantEnabled
      }
    : prev.richTools;

  let nextWeather = prev.weather;
  if (patch.weather) {
    const baseUrl = patch.weather.baseUrl !== undefined
      ? normalizeWeatherBaseUrl(patch.weather.baseUrl)
      : prev.weather.baseUrl;
    const rawKey = patch.weather.apiKey !== undefined
      ? String(patch.weather.apiKey || '').trim()
      : prev.weather.apiKey;
    const apiKey = baseUrl ? rawKey : '';
    const provider = baseUrl && apiKey ? 'qweather' : 'open-meteo';
    nextWeather = { baseUrl, apiKey, provider };
  }

  const nextOverseas = patch.overseasSearch !== undefined
    ? Boolean(patch.overseasSearch)
    : prev.overseasSearch === true;
  const nextSearch = patch.search && typeof patch.search === 'object'
    ? {
        ...prev.search,
        ...patch.search,
        serperApiKey: patch.search.serperApiKey !== undefined
          ? String(patch.search.serperApiKey || '').trim()
          : prev.search.serperApiKey
      }
    : prev.search;

  const clean = {
    ...prev,
    ...patch,
    overseasSearch: nextOverseas,
    search: nextSearch,
    richTools: nextRich,
    weather: nextWeather
  };
  storage?.setItem?.(TOOL_CONFIG_KEY, JSON.stringify(clean));
  return clean;
}

export function isRichToolsEnabledForMode(mode = 'companion', storage = globalThis.localStorage) {
  if (mode === 'rpg') return false;
  const cfg = loadToolConfig(storage);
  if (mode === 'assistant') return cfg.richTools.assistantEnabled !== false;
  return cfg.richTools.companionEnabled === true;
}

function sanitizeDiagSnippet(raw = '') {
  return String(raw || '')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***')
    .replace(/\bsk-[A-Za-z0-9_-]{6,}\b/g, 'sk-***')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

async function postToolJson(path, payload, { fetchImpl = globalThis.fetch, signal = null } = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch 不可用，无法调用原生工具代理');
  }
  const resp = await fetchImpl(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload || {}),
    signal
  });
  let data = null;
  let rawText = '';
  if (typeof resp.text === 'function') {
    try {
      rawText = await resp.text();
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }
  } else if (typeof resp.json === 'function') {
    try {
      data = await resp.json();
    } catch {
      data = null;
    }
  }
  if (!resp.ok || !data || data.ok === false) {
    const detailed = data?.error || data?.message || data?.meta?.lastError || '';
    if (detailed) {
      throw new Error(String(detailed));
    }
    const ct = String(resp.headers?.get?.('content-type') || 'unknown').split(';')[0].trim();
    const snippet = sanitizeDiagSnippet(rawText);
    const reason = snippet
      ? `上游返回非预期响应（HTTP ${resp.status}，${ct}）：${snippet}`
      : `工具请求失败（HTTP ${resp.status}，${ct}）`;
    throw new Error(reason);
  }
  return data;
}

export async function toolSearch(params = {}, opts = {}) {
  const mode = ['text', 'text_to_image', 'image_to_image'].includes(params.mode) ? params.mode : 'text';
  const overseas = params.overseas !== undefined
    ? Boolean(params.overseas)
    : loadToolConfig(opts.storage || globalThis.localStorage).overseasSearch === true;
  const payload = {
    mode,
    overseas,
    ...(Array.isArray(params.queries) && params.queries.length ? { queries: params.queries.slice(0, 4) } : {}),
    ...(params.query ? { query: String(params.query).slice(0, 256) } : {}),
    ...(params.imageUrl ? { imageUrl: String(params.imageUrl) } : {}),
    count: Math.max(1, Math.min(20, Number(params.count) || 8)),
    lane: params.lane === 'lane_a' ? 'lane_a' : 'lane_b',
    ...(params.sessionId ? { sessionId: String(params.sessionId) } : {}),
    minRerankScore: Number.isFinite(Number(params.minRerankScore)) ? Number(params.minRerankScore) : 1.5,
    minAuthority: Number.isFinite(Number(params.minAuthority)) ? Number(params.minAuthority) : 3,
    maxConcurrency: Math.max(1, Math.min(8, Number(params.maxConcurrency) || 4))
  };
  return postToolJson('api/tools/search', payload, opts);
}

export async function toolFetch(params = {}, opts = {}) {
  const urls = Array.isArray(params.urls)
    ? params.urls.map(u => String(u || '').trim()).filter(Boolean).slice(0, 5)
    : (params.url ? [String(params.url).trim()] : []);
  if (!urls.length) {
    return { ok: false, items: [], error: '缺少抓取链接' };
  }
  const payload = {
    urls,
    maxChars: Math.max(500, Math.min(32_000, Number(params.maxChars) || 8000)),
    lane: params.lane === 'lane_a' ? 'lane_a' : 'lane_b',
    ...(params.sessionId ? { sessionId: String(params.sessionId) } : {}),
    maxConcurrency: Math.max(1, Math.min(8, Number(params.maxConcurrency) || 5))
  };
  return postToolJson('api/tools/fetch', payload, opts);
}

export async function toolMediaCache(params = {}, opts = {}) {
  const rawId = String(params.id || '').trim();
  const rawUrl = String(params.url || '').trim();
  if (!rawId && !rawUrl) {
    throw new Error('缺少图片短 ID 或地址');
  }
  if (rawId && !isValidToolMediaId(rawId)) {
    throw new Error('图片短 ID 格式无效');
  }
  const flightKey = rawId ? `id:${rawId}` : `url:${rawUrl}`;
  if (!opts.bypassDedup && inFlightMediaCache.has(flightKey)) {
    return inFlightMediaCache.get(flightKey);
  }
  const payload = { ...(rawId ? { id: rawId } : {}), ...(rawUrl ? { url: rawUrl } : {}) };
  const task = postToolJson('api/tools/media-cache', payload, opts)
    .then(res => ({
      ...res,
      localUrl: resolveToolMediaUrl(res.localUrl || res.id || rawId) || `api/tools/media-cache?id=${encodeURIComponent(res.id || rawId)}`
    }))
    .finally(() => {
      inFlightMediaCache.delete(flightKey);
    });
  inFlightMediaCache.set(flightKey, task);
  return task;
}

export async function toolWeather(params = {}, opts = {}) {
  const payload = {
    ...(params.city ? { city: String(params.city).trim().slice(0, 80) } : {}),
    ...(Number.isFinite(Number(params.lat)) ? { lat: Number(params.lat) } : {}),
    ...(Number.isFinite(Number(params.lon)) ? { lon: Number(params.lon) } : {}),
    days: Math.max(1, Math.min(14, Number(params.days) || 7)),
    useDeviceLocation: Boolean(params.useDeviceLocation),
    lang: String(params.lang || 'zh').trim() || 'zh'
  };
  return postToolJson('api/tools/weather', payload, opts);
}
