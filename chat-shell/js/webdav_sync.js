/* Clean WebDAV backup & sync engine (vault key fritia_archive_sync; strictly strips API keys & fritia_settings). */

import { bytesToBase64 } from './pdf_service.js';
import { STORAGE_KEY, isChatStoreBackendActive, loadAppStore, normalizeAppStore, saveAppStore } from './storage.js';
import { ADVANCED_SETTINGS_KEY, THEME_KEY } from './settings.js';
import { KB_STORAGE_KEY, MEM_STORAGE_KEY } from './kb_memory_service.js';
import { REGEX_STORAGE_KEY } from './regex_engine.js';
import { STICKER_STORAGE_KEY } from './sticker_service.js';
import { SOUL_SYNC_KEYS } from './soul_store.js';
import { RPG_STORE_KEY, mergeRpgStoreSnapshots } from './rpg_store.js';
import { loadFullStoreForExport } from './chat_store_export.js';

export const WEBDAV_CONFIG_KEY = 'fritia_archive_sync';
export const WEBDAV_SNAPSHOT_FORMAT = 'qiban-webdav-sync';
export const WEBDAV_SNAPSHOT_VERSION = 1;
export const DEFAULT_WEBDAV_FILE = 'qiban-chat-sync.json';

export const WEBDAV_ALLOWED_KEYS = Object.freeze([
  STORAGE_KEY, KB_STORAGE_KEY, MEM_STORAGE_KEY, REGEX_STORAGE_KEY, THEME_KEY,
  'fritia_qiban_depth0_v1', STICKER_STORAGE_KEY,
  'fritia_qiban_reply_length_v1', ADVANCED_SETTINGS_KEY, ...SOUL_SYNC_KEYS, RPG_STORE_KEY
]);

export const WEBDAV_FORBIDDEN_KEYS = Object.freeze([
  'fritia_settings', 'fritia-settings', 'fritia_mcp_tool_config', 'fritia_mcp_config', 'fritia_tool_config',
  'fritia_archive_sync', 'fritia_archive_config', 'fritia_qiban_group_pool_v1', 'fritia_qiban_group_tts_v1',
  'fritia_qiban_native_archive', 'fritia_qiban_pro_override_v1'
]);

const LOOPBACK_RE = /^(?:localhost|::1|0\.0\.0\.0|::|127\..+|169\.254\..+|.+\.localhost)$/i;
const SECRET_FIELD_RE = /^(?:api[-_]?key|password|webdavpassword|authorization|secret|extrakeystext|extrattsendpointstext|fritia[-_]settings)$/i;
const VAULT_OR_KEY_RE = /(?:qiban-vault:[0-9a-f]{16,}|\bsk-(?:proj-)?[A-Za-z0-9._-]{8,}\b|\brk-[A-Za-z0-9._-]{8,}\b|\bAIza[0-9A-Za-z_-]{20,}\b)/gi;

export function validateWebDavUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: false, url: '', error: '请填写 WebDAV 目录地址。' };
  let parsed;
  try { parsed = new URL(trimmed); } catch { return { ok: false, url: '', error: 'WebDAV 地址格式无效，请以 https:// 或 http:// 开头。' }; }
  if (!['http:', 'https:'].includes(parsed.protocol)) return { ok: false, url: '', error: '仅支持 http:// 或 https:// WebDAV 地址。' };
  if (parsed.username || parsed.password || parsed.hash) return { ok: false, url: '', error: '请勿将账号密码写在 URL 中，请使用下方用户名/密码输入框。' };
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || LOOPBACK_RE.test(host)) return { ok: false, url: '', error: '不支持本机回环地址，请填写远程 WebDAV 地址。' };
  return { ok: true, url: parsed.toString().replace(/\/+$/, ''), error: '' };
}

export function sanitizeRemoteFileName(name = '') {
  const clean = String(name || '').trim().replace(/^.*[\\/]/, '').replace(/[^a-zA-Z0-9._\-\u4e00-\u9fa5]/g, '_').slice(0, 120);
  if (!clean || clean === '.' || clean === '..') return DEFAULT_WEBDAV_FILE;
  return clean.endsWith('.json') ? clean : `${clean}.json`;
}

export function normalizeWebDavConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const check = validateWebDavUrl(src.url || '');
  return {
    version: 1,
    url: check.ok ? check.url : String(src.url || '').trim().slice(0, 1024),
    remoteFile: sanitizeRemoteFileName(src.remoteFile || DEFAULT_WEBDAV_FILE),
    username: String(src.username || '').trim().slice(0, 200),
    password: check.ok ? String(src.password || '').slice(0, 4096) : '',
    lastUploadAt: Math.max(0, Number(src.lastUploadAt) || 0),
    lastDownloadAt: Math.max(0, Number(src.lastDownloadAt) || 0),
    lastStatus: String(src.lastStatus || '').slice(0, 200)
  };
}

export function loadWebDavConfig(storage = globalThis.localStorage) {
  try { return normalizeWebDavConfig(JSON.parse(storage?.getItem?.(WEBDAV_CONFIG_KEY) || '{}')); }
  catch { return normalizeWebDavConfig({}); }
}

export function saveWebDavConfig(next = {}, storage = globalThis.localStorage) {
  const merged = { ...loadWebDavConfig(storage), ...next };
  if (String(merged.url || '').trim()) {
    const check = validateWebDavUrl(merged.url);
    if (!check.ok) throw new Error(check.error);
    merged.url = check.url;
  }
  const clean = normalizeWebDavConfig(merged);
  storage?.setItem?.(WEBDAV_CONFIG_KEY, JSON.stringify(clean));
  return clean;
}

export function resolveWebDavFileUrl(cfg = {}) {
  const check = validateWebDavUrl(cfg.url || '');
  if (!check.ok) throw new Error(check.error);
  const file = sanitizeRemoteFileName(cfg.remoteFile || DEFAULT_WEBDAV_FILE);
  return `${check.url}/${encodeURIComponent(file)}`;
}

export function buildWebDavHeaders(cfg = {}, extra = {}) {
  const headers = { ...extra };
  const user = String(cfg.username || ''), pass = String(cfg.password || '');
  if (user || pass) {
    const encoded = bytesToBase64(new TextEncoder().encode(`${user}:${pass}`));
    headers.Authorization = `Basic ${encoded}`;
  }
  return headers;
}

export function sanitizeSnapshotValue(value, depth = 0) {
  if (depth > 24 || value === null || value === undefined) return value;
  if (typeof value === 'string') return value.replace(VAULT_OR_KEY_RE, '[REDACTED]');
  if (Array.isArray(value)) return value.map(item => sanitizeSnapshotValue(item, depth + 1));
  if (typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (SECRET_FIELD_RE.test(k) || WEBDAV_FORBIDDEN_KEYS.includes(k)) continue;
    out[k] = sanitizeSnapshotValue(v, depth + 1);
  }
  return out;
}

export function buildWebDavSnapshot(storage = globalThis.localStorage, { storeOverride = null } = {}) {
  const data = {};
  for (const key of WEBDAV_ALLOWED_KEYS) {
    if (WEBDAV_FORBIDDEN_KEYS.includes(key)) continue;
    if (key === STORAGE_KEY && (storeOverride || isChatStoreBackendActive(storage))) {
      data[key] = sanitizeSnapshotValue(storeOverride || loadAppStore(storage));
      continue;
    }
    const raw = storage?.getItem?.(key);
    if (raw == null || raw === '') continue;
    try { data[key] = sanitizeSnapshotValue(JSON.parse(raw)); }
    catch { continue; }
  }
  const snapshot = {
    format: WEBDAV_SNAPSHOT_FORMAT,
    schemaVersion: WEBDAV_SNAPSHOT_VERSION,
    exportedAt: Date.now(),
    app: 'qiban-chat-shell',
    data
  };
  assertSnapshotSafe(snapshot);
  return snapshot;
}

export function assertSnapshotSafe(snapshot) {
  const data = snapshot?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('WebDAV 快照格式无效。');
  for (const forbidden of WEBDAV_FORBIDDEN_KEYS) {
    if (forbidden in data) throw new Error(`安全拦截：禁止上传敏感配置键 ${forbidden}。`);
  }
  const json = JSON.stringify(snapshot);
  if (/qiban-vault:/i.test(json)) throw new Error('安全拦截：检测到设备钥匙串凭据令牌，已阻止上传。');
  if (/\\?"(?:fritia[_-]settings|extraKeysText|extraTtsEndpointsText)\\?"\s*:/i.test(json)) throw new Error('安全拦截：检测到敏感密钥配置字段，已阻止上传。');
  if (/\b(?:sk-(?:proj-)?[A-Za-z0-9._-]{8,}|rk-[A-Za-z0-9._-]{8,}|AIza[0-9A-Za-z_-]{20,})\b/.test(json)) throw new Error('安全拦截：检测到明文 API 密钥，已阻止上传。');
  return json;
}

export function summarizeWebDavSnapshot(snapshot = {}) {
  const data = snapshot?.data || {};
  const chat = data[STORAGE_KEY] || {};
  const msgCount = Object.values(chat.messages || {}).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
  return {
    exportedAt: Number(snapshot?.exportedAt) || 0,
    characters: Array.isArray(chat.characters) ? chat.characters.length : 0,
    conversations: Array.isArray(chat.conversations) ? chat.conversations.length : 0,
    messages: msgCount,
    kbCount: Array.isArray(data[KB_STORAGE_KEY]) ? data[KB_STORAGE_KEY].length : 0,
    memoryCount: Array.isArray(data[MEM_STORAGE_KEY]) ? data[MEM_STORAGE_KEY].length : 0,
    keys: Object.keys(data).filter(k => WEBDAV_ALLOWED_KEYS.includes(k))
  };
}

export async function testWebDavConnection(cfg = loadWebDavConfig(), { fetchImpl = globalThis.fetch, signal = null } = {}) {
  const check = validateWebDavUrl(cfg.url || '');
  if (!check.ok) throw new Error(check.error);
  const target = `${check.url}/`;
  let resp = await fetchImpl(target, { method: 'PROPFIND', headers: buildWebDavHeaders(cfg, { Depth: '0' }), signal: signal || undefined });
  if (resp.status === 405 || resp.status === 501) {
    resp = await fetchImpl(target, { method: 'OPTIONS', headers: buildWebDavHeaders(cfg), signal: signal || undefined });
  }
  if (resp.status === 401 || resp.status === 403) throw new Error(`认证失败（HTTP ${resp.status}），请检查用户名与应用密码。`);
  if (resp.status === 404) return { ok: true, status: 404, exists: false, message: '服务认证通过，目标目录尚不存在（上传时将自动尝试创建）。' };
  if (resp.status >= 200 && resp.status < 400) return { ok: true, status: resp.status, exists: true, message: `连接成功（HTTP ${resp.status}）。` };
  throw new Error(`WebDAV 测试失败（HTTP ${resp.status}）。`);
}

export async function uploadWebDavSnapshot(cfg = loadWebDavConfig(), { storage = globalThis.localStorage, fetchImpl = globalThis.fetch, signal = null } = {}) {
  const fileUrl = resolveWebDavFileUrl(cfg);
  const storeOverride = isChatStoreBackendActive(storage)
    ? await loadFullStoreForExport(loadAppStore(storage))
    : null;
  const snapshot = buildWebDavSnapshot(storage, { storeOverride });
  const body = assertSnapshotSafe(snapshot);
  const headers = buildWebDavHeaders(cfg, { 'Content-Type': 'application/json; charset=utf-8' });
  let resp = await fetchImpl(fileUrl, { method: 'PUT', headers, body, signal: signal || undefined });
  if (resp.status === 404 || resp.status === 409) {
    const dirUrl = `${validateWebDavUrl(cfg.url).url}/`;
    await fetchImpl(dirUrl, { method: 'MKCOL', headers: buildWebDavHeaders(cfg), signal: signal || undefined }).catch(() => {});
    resp = await fetchImpl(fileUrl, { method: 'PUT', headers, body, signal: signal || undefined });
  }
  if (!resp.ok) throw new Error(`上传快照失败（HTTP ${resp.status}）。`);
  const summary = summarizeWebDavSnapshot(snapshot);
  saveWebDavConfig({ ...cfg, lastUploadAt: Date.now(), lastStatus: `已上传 ${summary.conversations} 会话 / ${summary.messages} 消息` }, storage);
  return { ok: true, status: resp.status, bytes: body.length, summary };
}

export async function downloadWebDavSnapshot(cfg = loadWebDavConfig(), { fetchImpl = globalThis.fetch, signal = null } = {}) {
  const fileUrl = resolveWebDavFileUrl(cfg);
  const resp = await fetchImpl(fileUrl, { method: 'GET', headers: buildWebDavHeaders(cfg, { Accept: 'application/json' }), signal: signal || undefined });
  if (resp.status === 404) throw new Error('云端尚无该快照文件（HTTP 404），请先执行上传。');
  if (!resp.ok) throw new Error(`拉取快照失败（HTTP ${resp.status}）。`);
  const parsed = JSON.parse(await resp.text());
  if (!parsed || parsed.format !== WEBDAV_SNAPSHOT_FORMAT || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('云端文件不是有效的栖伴 WebDAV 快照格式。');
  }
  const cleanData = {};
  for (const key of WEBDAV_ALLOWED_KEYS) {
    if (key in parsed.data && !WEBDAV_FORBIDDEN_KEYS.includes(key)) {
      cleanData[key] = sanitizeSnapshotValue(parsed.data[key]);
    }
  }
  return { ...parsed, data: cleanData };
}

function mergeById(localArr = [], remoteArr = []) {
  const map = new Map();
  for (const item of Array.isArray(localArr) ? localArr : []) if (item?.id) map.set(item.id, item);
  for (const item of Array.isArray(remoteArr) ? remoteArr : []) {
    if (!item?.id) continue;
    const prev = map.get(item.id);
    if (!prev || (Number(item.updatedAt) || 0) >= (Number(prev.updatedAt) || 0)) map.set(item.id, item);
  }
  return [...map.values()];
}

function mergeChatStores(localStore, remoteStore) {
  const loc = normalizeAppStore(localStore), rem = normalizeAppStore(remoteStore);
  const messages = {};
  const cids = new Set([...Object.keys(loc.messages || {}), ...Object.keys(rem.messages || {})]);
  for (const cid of cids) {
    const byId = new Map();
    for (const m of loc.messages?.[cid] || []) byId.set(m.id, m);
    for (const m of rem.messages?.[cid] || []) if (!byId.has(m.id)) byId.set(m.id, m);
    messages[cid] = [...byId.values()].sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
  }
  return normalizeAppStore({
    ...loc,
    characters: mergeById(loc.characters, rem.characters),
    conversations: mergeById(loc.conversations, rem.conversations),
    messages,
    activeConversationId: loc.activeConversationId || rem.activeConversationId
  });
}

export function applyWebDavSnapshot(snapshot, { mode = 'merge', storage = globalThis.localStorage } = {}) {
  if (!snapshot?.data || typeof snapshot.data !== 'object') throw new Error('快照内容无效。');
  const safeMode = mode === 'overwrite' ? 'overwrite' : 'merge';
  const restoredKeys = [];
  for (const key of WEBDAV_ALLOWED_KEYS) {
    if (!(key in snapshot.data) || WEBDAV_FORBIDDEN_KEYS.includes(key)) continue;
    const incoming = sanitizeSnapshotValue(snapshot.data[key]);
    if (key === STORAGE_KEY) {
      const nextStore = safeMode === 'overwrite' ? normalizeAppStore(incoming) : mergeChatStores(loadAppStore(storage), incoming);
      saveAppStore(nextStore, storage, safeMode === 'overwrite' ? { fullReplace: true } : undefined);
      restoredKeys.push(key);
      continue;
    }
    if (safeMode === 'merge' && key === RPG_STORE_KEY && incoming && typeof incoming === 'object') {
      let localRpg = {}; try { localRpg = JSON.parse(storage?.getItem?.(key) || '{}'); } catch {}
      storage?.setItem?.(key, JSON.stringify(mergeRpgStoreSnapshots(localRpg, incoming))); restoredKeys.push(key); continue;
    }
    if (safeMode === 'merge' && [KB_STORAGE_KEY, MEM_STORAGE_KEY, REGEX_STORAGE_KEY].includes(key) && Array.isArray(incoming)) {
      let local = [];
      try { local = JSON.parse(storage?.getItem?.(key) || '[]'); } catch {}
      storage?.setItem?.(key, JSON.stringify(mergeById(local, incoming)));
      restoredKeys.push(key);
      continue;
    }
    storage?.setItem?.(key, JSON.stringify(incoming));
    restoredKeys.push(key);
  }
  const cfg = loadWebDavConfig(storage);
  if (cfg.url) {
    saveWebDavConfig({ ...cfg, lastDownloadAt: Date.now(), lastStatus: `已${safeMode === 'overwrite' ? '覆盖' : '合并'}恢复（${restoredKeys.length} 项）` }, storage);
  }
  return { mode: safeMode, restoredKeys, summary: summarizeWebDavSnapshot(snapshot) };
}
