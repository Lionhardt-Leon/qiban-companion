/* Pure zero-DOM environment summary & full-platform redacted diagnostics export (native chunked + Web fallback). */

import { loadDepth0Config } from '../adapter/kv-cache.js';
import { getAdvancedSettings, getDefaultChatProvider, getSettings, inferProtocol } from './settings.js';
import { loadMcpConfig } from './mcp_client.js';
import { buildDiagnosticsJson, buildDiagnosticsMarkdown, redactDiagText } from './diag_logger.js';

export function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(bin);
}

export function base64ToBytes(b64 = '') {
  const clean = String(b64 || '').replace(/\s+/g, '');
  if (!clean) return new Uint8Array(0);
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(clean, 'base64'));
  const bin = atob(clean), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function collectDiagEnv({ win = globalThis.window, nav = globalThis.navigator, loc = globalThis.location } = {}) {
  const w = win?.innerWidth || 0, h = win?.innerHeight || 0;
  return {
    platform: nav?.platform || (typeof process !== 'undefined' ? `node-${process.platform}` : 'web'),
    userAgent: redactDiagText(nav?.userAgent || (typeof process !== 'undefined' ? `Node ${process.version}` : '')),
    viewport: w && h ? `${w}×${h}` : 'headless',
    dpr: win?.devicePixelRatio ?? 1,
    nativeAvailable: Boolean(win?.QibanNative?.available),
    origin: redactDiagText(loc?.origin || 'local')
  };
}

export function collectSettingsSummary({ storage = globalThis.localStorage } = {}) {
  const s = getSettings(storage), p = getDefaultChatProvider(s) || {}, adv = getAdvancedSettings(storage);
  const d0 = loadDepth0Config(), mcp = loadMcpConfig(storage);
  return {
    providerId: p.id || '', providerName: p.name || '', providerType: p.id === 'qiban-app' ? 'managed' : 'custom',
    protocol: inferProtocol(p), model: p.model || s.model || '', reasoningEffort: s.reasoningEffort || 'disabled',
    temperature: s.temperature, stream: s.stream !== false, historyLimit: adv.historyLimit,
    autoSummaryEnabled: adv.autoSummaryEnabled, autoSummaryMsgThreshold: adv.autoSummaryMsgThreshold,
    autoSummaryTokenThreshold: adv.autoSummaryTokenThreshold, autoSummaryKeepRecent: adv.autoSummaryKeepRecent,
    autoSummaryLazyEnabled: adv.autoSummaryLazyEnabled !== false, softTokenThreshold: adv.softTokenThreshold,
    hardTokenThreshold: adv.hardTokenThreshold, lazyIdleMinutes: adv.lazyIdleMinutes,
    backgroundLightModelEnabled: adv.backgroundLightModelEnabled !== false, tailSaverEnabled: adv.tailSaverEnabled === true,
    depth0Slot: d0.activeSlot || 0, mcpEnabled: Boolean(mcp.enabled), mcpServers: (mcp.servers || []).filter(x => x.enabled).length
  };
}

export function formatDiagFilename(format = 'md', date = new Date()) {
  const d = date instanceof Date ? date : new Date(date), pad = n => String(n).padStart(2, '0');
  const ext = format === 'json' ? 'json' : 'md';
  return `qiban-diag-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${ext}`;
}

export async function exportDiagnosticsFile(format = 'md', payload = {}, {
  native = globalThis.window?.QibanNative, downloadBlob = null, now = new Date()
} = {}) {
  const ext = format === 'json' ? 'json' : 'md';
  const mime = ext === 'json' ? 'application/json' : 'text/markdown';
  const name = formatDiagFilename(ext, now);
  const text = typeof payload === 'string'
    ? redactDiagText(payload)
    : (ext === 'json' ? buildDiagnosticsJson({ ...payload, generatedAt: now }) : buildDiagnosticsMarkdown({ ...payload, generatedAt: now }));
  const bytes = new TextEncoder().encode(text);

  if (native?.available && typeof native?.call === 'function') {
    const opened = await native.call('beginFile', { name, mime, size: bytes.length });
    if (!opened?.id) throw new Error('原生导出会话创建失败。');
    try {
      for (let offset = 0; offset < bytes.length; offset += 65536) {
        const chunk = bytes.subarray(offset, offset + 65536);
        const res = await native.call('fileChunk', { id: opened.id, offset, data: bytesToBase64(chunk) });
        if (res?.written !== offset + chunk.length) throw new Error('原生导出分块写入不一致。');
      }
      await native.call('finishFile', { id: opened.id, mime });
      return { ok: true, method: 'native', name, mime, bytes: bytes.length, text };
    } catch (err) {
      await native.call('cancelFile', { id: opened.id }).catch(() => {});
      throw err;
    }
  }
  if (native?.available && typeof native?.saveBlob === 'function') {
    const blob = new Blob([bytes], { type: mime });
    await native.saveBlob(name, mime, blob);
    return { ok: true, method: 'native-blob', name, mime, bytes: bytes.length, text };
  }
  if (typeof downloadBlob === 'function') {
    const blob = new Blob([bytes], { type: mime });
    await downloadBlob({ name, mime, blob, text });
    return { ok: true, method: 'web', name, mime, bytes: bytes.length, text };
  }
  throw new Error('当前环境无可用导出通道。');
}

export async function copyDiagnosticsText(text = '', { native = globalThis.window?.QibanNative, clipboard = globalThis.navigator?.clipboard } = {}) {
  const safe = redactDiagText(String(text || ''));
  if (!safe) return { ok: false, method: 'none', message: '无可复制内容' };
  if (native?.available && typeof native?.copyText === 'function') {
    try { await native.copyText(safe); return { ok: true, method: 'native', message: '已复制到系统剪贴板（原生）' }; } catch {}
  }
  if (native?.available && typeof native?.call === 'function' && safe.length <= 4096) {
    try { await native.call('copyText', { text: safe }); return { ok: true, method: 'native', message: '已复制到系统剪贴板（原生）' }; } catch {}
  }
  if (typeof clipboard?.writeText === 'function') {
    try { await clipboard.writeText(safe); return { ok: true, method: 'clipboard', message: '已复制脱敏诊断报告' }; } catch {}
  }
  return { ok: false, method: 'fallback', message: '剪贴板不可用，请点击「导出 .md」保存文件后分享。', text: safe };
}
