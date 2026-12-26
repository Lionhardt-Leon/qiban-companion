/* Pure HTTP client & capability/circuit-breaker gate for /api/chat-store/* (zero DOM). */

export const CHAT_STORE_ROUTES = Object.freeze({
  status: 'api/chat-store/status',
  migrate: 'api/chat-store/migrate',
  bootstrap: 'api/chat-store/bootstrap',
  page: 'api/chat-store/messages/page',
  upsert: 'api/chat-store/messages/upsert',
  del: 'api/chat-store/messages/delete',
  metaPatch: 'api/chat-store/meta/patch'
});

export const MAX_CHAT_STORE_UPSERT_COUNT = 64;
export const MAX_CHAT_STORE_DELETE_IDS = 200;
export const MAX_CHAT_STORE_BATCH_BYTES = 384 * 1024;

const fallback404Origins = new Set();

function originKey(locationObj = globalThis.location) {
  if (locationObj && typeof locationObj.origin === 'string' && locationObj.origin) {
    return locationObj.origin;
  }
  return 'default';
}

export function utf8ByteLength(str = '') {
  const s = String(str || '');
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(s).length;
  }
  return s.length;
}

export function isChatMessageStoreEnabled(win = globalThis.window) {
  return win?.QibanProfile?.capabilities?.chatMessageStore === true;
}

export function isChatStore404FallbackTripped(locationObj = globalThis.location) {
  return fallback404Origins.has(originKey(locationObj));
}

export function tripChatStore404Fallback(locationObj = globalThis.location) {
  fallback404Origins.add(originKey(locationObj));
}

export function resetChatStoreClientState() {
  fallback404Origins.clear();
}

function defaultTimeoutForRoute(route) {
  if (route === CHAT_STORE_ROUTES.migrate) return 30_000;
  if (route === CHAT_STORE_ROUTES.status) return 3_000;
  return 8_000;
}

async function parseErrorDetail(resp) {
  try {
    const raw = await resp.text();
    if (!raw) return `HTTP ${resp.status}`;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === 'string' && parsed.error) {
        return parsed.error;
      }
    } catch {}
    return raw.slice(0, 200);
  } catch {
    return `HTTP ${resp.status}`;
  }
}

function classifyHttpFailure(status, error, { allow404Fallback = false, locationObj = globalThis.location } = {}) {
  if (status === 404) {
    if (allow404Fallback) {
      tripChatStore404Fallback(locationObj);
    }
    return {
      ok: false,
      status: 404,
      kind: 'not_found',
      fallbackToLegacy: Boolean(allow404Fallback),
      retryable: false,
      error
    };
  }
  if (status === 503) {
    return {
      ok: false,
      status: 503,
      kind: 'unavailable',
      fallbackToLegacy: false,
      retryable: true,
      error
    };
  }
  if (status === 413) {
    return {
      ok: false,
      status: 413,
      kind: 'payload_too_large',
      fallbackToLegacy: false,
      retryable: true,
      error
    };
  }
  if (status === 422) {
    return {
      ok: false,
      status: 422,
      kind: 'unprocessable',
      fallbackToLegacy: false,
      retryable: false,
      error
    };
  }
  if (status >= 500) {
    return {
      ok: false,
      status,
      kind: 'server_error',
      fallbackToLegacy: false,
      retryable: true,
      error
    };
  }
  return {
    ok: false,
    status,
    kind: 'client_error',
    fallbackToLegacy: false,
    retryable: false,
    error
  };
}

export async function postChatStore(route, payload = {}, {
  fetchImpl = globalThis.fetch,
  win = globalThis.window,
  locationObj = globalThis.location,
  timeoutMs = defaultTimeoutForRoute(route),
  allow404Fallback = false,
  retried = false
} = {}) {
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      status: 0,
      kind: 'unavailable',
      fallbackToLegacy: false,
      retryable: false,
      error: 'fetch unavailable'
    };
  }
  if (locationObj && locationObj.protocol && !/^https?:$/.test(String(locationObj.protocol))) {
    return {
      ok: false,
      status: 0,
      kind: 'unsupported_origin',
      fallbackToLegacy: false,
      retryable: false,
      error: 'non-http origin'
    };
  }
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl && timeoutMs > 0 ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  try {
    const resp = await fetchImpl(route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? {}),
      signal: ctrl?.signal
    });
    if (!resp.ok) {
      const detail = await parseErrorDetail(resp);
      return classifyHttpFailure(resp.status, detail, { allow404Fallback, locationObj });
    }
    let data = null;
    try {
      data = await resp.json();
    } catch {
      return {
        ok: false,
        status: resp.status,
        kind: 'invalid_json',
        fallbackToLegacy: false,
        retryable: true,
        error: 'invalid JSON response'
      };
    }
    if (!data || data.ok === false) {
      return {
        ok: false,
        status: resp.status,
        kind: 'api_error',
        fallbackToLegacy: false,
        retryable: false,
        error: String(data?.error || 'chat-store API returned ok=false'),
        data
      };
    }
    return { ok: true, status: resp.status, kind: 'ok', data };
  } catch (err) {
    if (!retried && win?.QibanNative?.available && typeof win.QibanNative.call === 'function' && !win.QibanAndroid) {
      const revived = await win.QibanNative.call('ensureLoopback').catch(() => null);
      if (revived?.listening) {
        return postChatStore(route, payload, {
          fetchImpl,
          win,
          locationObj,
          timeoutMs: Math.max(timeoutMs, 3_000),
          allow404Fallback,
          retried: true
        });
      }
    }
    return {
      ok: false,
      status: 0,
      kind: 'network',
      fallbackToLegacy: false,
      retryable: true,
      error: String(err?.message || err || 'network error')
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const fetchChatStoreStatus = (opts = {}) =>
  postChatStore(CHAT_STORE_ROUTES.status, {}, { allow404Fallback: true, ...opts });

export const migrateChatStore = (payload = {}, opts = {}) =>
  postChatStore(CHAT_STORE_ROUTES.migrate, payload, { allow404Fallback: true, ...opts });

export const bootstrapChatStore = (payload = {}, opts = {}) =>
  postChatStore(CHAT_STORE_ROUTES.bootstrap, payload, { allow404Fallback: true, ...opts });

export const fetchChatStoreMessagesPage = (payload = {}, opts = {}) =>
  postChatStore(CHAT_STORE_ROUTES.page, payload, opts);

export const upsertChatStoreMessages = (payload = {}, opts = {}) =>
  postChatStore(CHAT_STORE_ROUTES.upsert, payload, opts);

export const deleteChatStoreMessages = (payload = {}, opts = {}) =>
  postChatStore(CHAT_STORE_ROUTES.del, payload, opts);

export function formatChatStoreErrorNotice(res) {
  if (res?.status === 503) return '消息存储正在切换，已保留在内存并将自动重试';
  if (res?.status === 413) return '单条数据超出同步体积上限，已保留在内存中等待重试';
  if (res?.status >= 500) return '消息库写入暂遇异常，已保留在内存并将在下次操作重试';
  return '消息库暂不可达，已保留在内存并将在下次操作重试';
}

export const patchChatStoreMeta = (payload = {}, opts = {}) =>
  postChatStore(CHAT_STORE_ROUTES.metaPatch, payload, opts);
