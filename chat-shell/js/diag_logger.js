/* Zero-DOM, zero-I/O in-memory diagnostics ring buffer, strict secret redactor & MD/JSON report builder. */

export const MAX_DIAG_LOGS = 100;
export const DIAG_SCHEMA = 'qiban-diag/1';
export const DIAG_KINDS = Object.freeze([
  'chat', 'roundtable', 'tts', 'camera', 'storage', 'bridge', 'core', 'mcp', 'summary', 'rollout', 'fusion', 'diary', 'sticker', 'probe', 'command', 'error'
]);

const KIND_SET = new Set(DIAG_KINDS);
const SECRET_KEY_RE = /^(?:authorization|x-qiban-api-key|x-api-key|x-qw-api-key|api[-_]?key|serper[-_]?api[-_]?key|qweather[-_]?api[-_]?key|tavily[-_]?api[-_]?key|brave[-_]?api[-_]?key|password|webdavpassword|passphrase|secret|client[-_]?secret|auth|token|access[-_]?token|refresh[-_]?token|api[-_]?token|auth[-_]?token|session[-_]?token|cookie|set-cookie|proxy-authorization|extrakeystext|extrattsendpointstext)$/i;
const BASE64_KEY_RE = /(?:base64|dataurl)$/i;
const DATA_B64_RE = /data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[^;,\s"']+)*;base64,([A-Za-z0-9+/=_-]{48,})/gi;
const LONG_B64_RE = /\b[A-Za-z0-9+/]{512,}={0,2}\b/g;
const VAULT_RE = /qiban-vault:[A-Za-z0-9._-]+/gi;
const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi;
const SK_KEY_RE = /\b(?:sk-[A-Za-z0-9._-]{4,}|rk-[A-Za-z0-9._-]{8,}|gh[pou]_[A-Za-z0-9]{12,}|AIza[0-9A-Za-z_-]{20,})\b/g;
const URL_CRED_RE = /((?:https?|wss?|ftp):\/\/)([^/\s:@"'`<>]+):([^/\s@"'`<>]+)@/gi;
const QUERY_SECRET_RE = /([?&][^=&\s"'`<>#]*(?:key|token|secret|auth|password|sig)[^=&\s"'`<>#]*=)([^&#\s"'`<>]+)/gi;
const JSON_SECRET_RE = /("(?:authorization|x-qiban-api-key|x-api-key|x-qw-api-key|api[-_]?key|serper[-_]?api[-_]?key|qweather[-_]?api[-_]?key|tavily[-_]?api[-_]?key|brave[-_]?api[-_]?key|password|webdavpassword|token|access[-_]?token|refresh[-_]?token|secret|auth|extrakeystext|extrattsendpointstext)"\s*:\s*")([^"]*)(")/gi;
const KV_SECRET_RE = /((?:^|[\s,;{([|]))(authorization|x-qiban-api-key|x-api-key|x-qw-api-key|api[-_]?key|serper[-_]?api[-_]?key|qweather[-_]?api[-_]?key|tavily[-_]?api[-_]?key|brave[-_]?api[-_]?key|password|webdavpassword|access[-_]?token|refresh[-_]?token|auth[-_]?token|token|secret)(\s*[:=]\s*)((?:(?:Bearer|Basic)\s+)?(?:"[^"]*"|'[^']*'|[^\s,;}\])"']+))/gi;

const logs = [];
const listeners = new Set();
let seq = 0;

const approxB64Bytes = b64 => Math.max(0, Math.floor(String(b64 || '').replace(/=+$/, '').length * 3 / 4));
const toNum = v => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null);
const mdCell = v => redactDiagText(String(v ?? '—')).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim() || '—';

export function onDiagLogsUpdated(fn) {
  if (typeof fn === 'function') listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  const snap = [...logs];
  for (const fn of listeners) { try { fn(snap); } catch {} }
}

export function redactDiagText(input = '') {
  if (input === null || input === undefined) return '';
  let s = String(input);
  if (!s) return '';
  s = s.replace(DATA_B64_RE, (_, b64) => `[base64:${approxB64Bytes(b64)}B]`);
  s = s.replace(LONG_B64_RE, m => `[base64:${approxB64Bytes(m)}B]`);
  s = s.replace(URL_CRED_RE, '$1***:***@');
  s = s.replace(QUERY_SECRET_RE, '$1***');
  s = s.replace(JSON_SECRET_RE, (_, pre, val, post) => `${pre}${val ? '***' : ''}${post}`);
  s = s.replace(VAULT_RE, '***');
  s = s.replace(BEARER_RE, '$1 ***');
  s = s.replace(SK_KEY_RE, '***');
  s = s.replace(KV_SECRET_RE, (_, lead, key, sep, val) => `${lead}${key}${sep}${val && val !== '""' && val !== "''" ? '***' : val}`);
  return s;
}

export function redactDiagValue(input, depth = 0, seen = new WeakSet()) {
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') return redactDiagText(input);
  if (typeof input === 'number' || typeof input === 'boolean') return input;
  if (typeof input === 'bigint') return Number(input);
  if (input instanceof Date) return input.toISOString();
  if (input instanceof Error) return { name: input.name || 'Error', message: redactDiagText(input.message || String(input)) };
  if (typeof input !== 'object') return redactDiagText(String(input));
  if (seen.has(input) || depth > 8) return '[truncated]';
  seen.add(input);
  if (Array.isArray(input)) return input.slice(0, 120).map(item => redactDiagValue(item, depth + 1, seen));
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (SECRET_KEY_RE.test(k)) {
      out[k] = typeof v === 'string' ? (v ? '***' : '') : (v ? '***' : v);
    } else if (BASE64_KEY_RE.test(k) && typeof v === 'string' && v.length > 48) {
      const b64 = v.includes('base64,') ? v.slice(v.indexOf('base64,') + 7) : v;
      out[k] = `[base64:${approxB64Bytes(b64)}B]`;
    } else {
      out[k] = redactDiagValue(v, depth + 1, seen);
    }
  }
  return out;
}

export function recordDiagEvent(raw = {}) {
  const reqModel = redactDiagText(String(raw.model || '')).slice(0, 120);
  const actualModel = redactDiagText(String(raw.actualModel || '')).slice(0, 120);
  const modelDisplay = actualModel && reqModel && actualModel !== reqModel ? `${reqModel}->${actualModel}` : (reqModel || actualModel);
  const entry = {
    id: `diag_${++seq}_${Date.now().toString(36)}`,
    ts: Number.isFinite(Number(raw.ts)) && Number(raw.ts) > 0 ? Math.floor(Number(raw.ts)) : Date.now(),
    kind: KIND_SET.has(raw.kind) ? raw.kind : 'error',
    ok: raw.ok !== false,
    status: raw.status !== undefined && raw.status !== null && raw.status !== '' ? Number(raw.status) || String(raw.status) : null,
    protocol: redactDiagText(String(raw.protocol || '')).slice(0, 48),
    model: modelDisplay,
    ...(actualModel ? { actualModel } : {}),
    ...(reqModel && actualModel && actualModel !== reqModel ? { requestedModel: reqModel } : {}),
    ttftMs: toNum(raw.ttftMs),
    totalMs: toNum(raw.totalMs),
    tokPerSec: toNum(raw.tokPerSec),
    promptTokens: toNum(raw.promptTokens),
    cacheHitTokens: toNum(raw.cacheHitTokens),
    cacheRate: toNum(raw.cacheRate),
    completionTokens: toNum(raw.completionTokens),
    reqBytes: toNum(raw.reqBytes),
    detail: redactDiagText(String(raw.detail || '')).slice(0, 600),
    error: redactDiagText(String(raw.error || '')).slice(0, 400)
  };
  if (logs.length >= MAX_DIAG_LOGS) logs.splice(0, logs.length - MAX_DIAG_LOGS + 1);
  logs.push(entry);
  notify();
  return entry;
}

export function getDiagLogs({ kind = 'all', limit = MAX_DIAG_LOGS } = {}) {
  const max = Math.max(1, Math.min(MAX_DIAG_LOGS, Math.floor(Number(limit) || MAX_DIAG_LOGS)));
  const filtered = kind === 'all'
    ? logs
    : (kind === 'error'
      ? logs.filter(e => !e.ok || e.kind === 'error')
      : (kind === 'media'
        ? logs.filter(e => e.kind === 'tts' || e.kind === 'camera')
        : (kind === 'tools'
          ? logs.filter(e => ['mcp', 'summary', 'rollout', 'fusion', 'diary', 'sticker', 'storage', 'bridge', 'core', 'command'].includes(e.kind))
          : (kind === 'chat'
            ? logs.filter(e => e.kind === 'chat' || e.kind === 'probe')
            : logs.filter(e => e.kind === kind)))));
  return filtered.slice(-max).map(e => ({ ...e }));
}

export function clearDiagLogs() {
  logs.length = 0;
  notify();
}

function formatTimeShort(ts) {
  try {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch { return '—'; }
}

export function buildDiagnosticsJson({
  env = {}, settingsSummary = {}, suiteResults = [], commandHistory = [], logs: inputLogs = null, generatedAt = new Date()
} = {}) {
  const iso = generatedAt instanceof Date ? generatedAt.toISOString() : new Date(generatedAt).toISOString();
  const payload = redactDiagValue({
    schema: DIAG_SCHEMA,
    generatedAt: iso,
    env,
    settingsSummary,
    suiteResults: Array.isArray(suiteResults) ? suiteResults : [],
    logs: Array.isArray(inputLogs) ? inputLogs : getDiagLogs(),
    commandHistory: Array.isArray(commandHistory) ? commandHistory : []
  });
  return redactDiagText(JSON.stringify(payload, null, 2));
}

export function buildDiagnosticsMarkdown({
  env = {}, settingsSummary = {}, suiteResults = [], commandHistory = [], logs: inputLogs = null, generatedAt = new Date()
} = {}) {
  const iso = generatedAt instanceof Date ? generatedAt.toISOString() : new Date(generatedAt).toISOString();
  const safeEnv = redactDiagValue(env || {});
  const safeSet = redactDiagValue(settingsSummary || {});
  const safeSuites = redactDiagValue(Array.isArray(suiteResults) ? suiteResults : []);
  const safeLogs = redactDiagValue(Array.isArray(inputLogs) ? inputLogs : getDiagLogs());
  const safeCmds = redactDiagValue(Array.isArray(commandHistory) ? commandHistory : []);

  const lines = [
    '# 栖伴通讯（Qiban Chat-Shell）真机诊断与性能报告',
    '',
    `- **Schema**: \`${DIAG_SCHEMA}\``,
    `- **生成时间**: \`${iso}\``,
    `- **隐私声明**: 已强制执行全量密钥、Vault 哨兵、鉴权头、URL 凭据与 Base64 脱敏。`,
    '',
    '## 1. 运行环境与设备视口',
    `- 平台: ${mdCell(safeEnv.platform || 'unknown')} · 原生容器: ${safeEnv.nativeAvailable ? '已连接' : 'Web/未连接'}`,
    `- 视口: ${mdCell(safeEnv.viewport || 'unknown')} · DPR: ${mdCell(safeEnv.dpr ?? '—')} · Origin: ${mdCell(safeEnv.origin || '—')}`,
    `- User-Agent: \`${mdCell(safeEnv.userAgent || '—')}\``,
    '',
    '## 2. 当前脱敏配置摘要',
    `- 主力通道: ${mdCell(safeSet.providerName || safeSet.providerId || '未配置')} (${mdCell(safeSet.providerType || '—')} / ${mdCell(safeSet.protocol || '—')})`,
    `- 模型 ID: \`${mdCell(safeSet.model || '未填')}\` · 思考档位: \`${mdCell(safeSet.reasoningEffort || 'disabled')}\` · 温度: \`${mdCell(safeSet.temperature ?? '—')}\` · SSE流式: \`${safeSet.stream !== false ? '开' : '关'}\``,
    `- 历史上限: \`${mdCell(safeSet.historyLimit ?? '—')}\` · 自动压缩: ${safeSet.autoSummaryEnabled ? `开 (≥${safeSet.autoSummaryMsgThreshold ?? '—'}条 / ≥${safeSet.autoSummaryTokenThreshold ?? '—'}tok, 保留${safeSet.autoSummaryKeepRecent ?? '—'}条)` : '关'} · 尾槽省流: ${safeSet.tailSaverEnabled ? '开(1200字)' : '关(3000字)'}`,
    `- Depth 0 激活槽: \`${mdCell(safeSet.depth0Slot ?? 0)}\` · 远程 MCP: ${safeSet.mcpEnabled ? `开 (${safeSet.mcpServers || 0} 服务)` : '关'}`,
    '',
    '## 3. 最新专项自检结果'
  ];

  if (safeSuites.length) {
    lines.push('| 自检项 | 状态 | 耗时 | 核心指标与结论 |', '| --- | --- | --- | --- |');
    for (const s of safeSuites) {
      const icon = s.status === 'pass' ? 'PASS' : (s.status === 'warn' ? 'WARN' : 'FAIL');
      const ms = s.totalMs != null ? `${s.totalMs}ms` : '—';
      lines.push(`| ${mdCell(s.title || s.id)} | ${icon} | ${ms} | ${mdCell(s.summary || s.reason || s.error || '—')} |`);
    }
  } else {
    lines.push('_尚未运行专项自检套件。_');
  }

  lines.push('', `## 4. 最近运行遥测明细（共 ${safeLogs.length} 条）`);
  if (safeLogs.length) {
    lines.push('| 时间 | 类型 | 结果 | 状态/协议 | 模型 | TTFT | 总耗时 | tok/s | 缓存命中 | 摘要/错误 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const e of safeLogs) {
      const cache = e.cacheRate != null ? `${e.cacheRate}% (${e.cacheHitTokens ?? 0}/${e.promptTokens ?? 0})` : (e.promptTokens != null ? `— (${e.promptTokens}p)` : '—');
      const stProto = [e.status != null ? String(e.status) : '', e.protocol || ''].filter(Boolean).join('/') || '—';
      lines.push(`| ${formatTimeShort(e.ts)} | ${mdCell(e.kind)} | ${e.ok ? 'OK' : 'ERR'} | ${mdCell(stProto)} | ${mdCell(e.model || '—')} | ${e.ttftMs != null ? `${e.ttftMs}ms` : '—'} | ${e.totalMs != null ? `${e.totalMs}ms` : '—'} | ${e.tokPerSec != null ? e.tokPerSec : '—'} | ${mdCell(cache)} | ${mdCell(e.error || e.detail || '—')} |`);
    }
  } else {
    lines.push('_当前内存日志为空。_');
  }

  lines.push('', `## 5. 最近自定义命令记录（共 ${safeCmds.length} 条）`);
  if (safeCmds.length) {
    for (const c of safeCmds.slice(-15)) {
      lines.push(`### \`${mdCell(c.input || c.command)}\` (${c.ok ? 'OK' : 'ERR'} · ${c.totalMs ?? 0}ms)`, '```text', redactDiagText(String(c.output || '')).slice(0, 1600), '```', '');
    }
  } else {
    lines.push('_尚未执行自定义命令。_');
  }

  return redactDiagText(lines.join('\n'));
}
