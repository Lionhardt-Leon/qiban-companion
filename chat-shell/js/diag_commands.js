/* Pure zero-DOM, zero-eval whitelist slash-command engine for the on-device diagnostics lab. */

import {
  MIN_SEMANTIC_OVERLAP, buildWeightedQueryWindow, categoryMeta, isDuplicateStructuredItem,
  loadStructuredItems, scoreItemAgainstWindow
} from '../adapter/kb-memory-core.js';
import { STATUS_CARD_TOKEN, loadRegexRules, safeRegexReplace } from './regex_engine.js';
import { getDefaultChatProvider, getSettings } from './settings.js';
import { THINKING_LEVELS, normalizeEffortForProvider, requestLlmCompletion } from './llm_request.js';
import { loadMcpConfig, mcpListTools, validateRemoteHttpUrl } from './mcp_client.js';
import { recordDiagEvent, redactDiagText, redactDiagValue } from './diag_logger.js';
import { runApiBench, runCoreDiagnosticsAudit, runStorageAudit, runTtsBench } from './diag_runner.js';

const RAW_MAX_TOKENS_CAP = 256;
const RAW_ALLOWED_KEYS = new Set(['action', 'model', 'temperature', 'thinking', 'reasoning_effort', 'max_tokens', 'messages', 'extra_body']);
const FORBIDDEN_RAW_KEYS_RE = /^(?:url|baseurl|base_url|endpoint|host|hostname|headers|apikey|api_key|api-key|authorization|x-qiban-api-key|password|token|secret|webhook|callback_url|proxy|__proto__|constructor|prototype)$/i;

export const DIAG_COMMAND_TEMPLATES = Object.freeze([
  { cmd: '/help', label: '/help', sample: '/help' },
  { cmd: '/probe', label: '/probe', sample: '/probe thinking=disabled max_tokens=48 text="只回复 OK"' },
  { cmd: '/cache', label: '/cache', sample: '/cache rounds=3 mutate_last=1' },
  { cmd: '/kb', label: '/kb', sample: '/kb 聊聊外貌和过去的约定' },
  { cmd: '/regex', label: '/regex', sample: '/regex <think>内心独白</think>[状态：开心] 你好呀！' },
  { cmd: '/tts', label: '/tts', sample: '/tts 你好呀，测试本地离线语音首句延迟。' },
  { cmd: '/storage', label: '/storage', sample: '/storage' },
  { cmd: '/core', label: '/core', sample: '/core' },
  { cmd: '/raw', label: '/raw', sample: '/raw {"action":"chat","max_tokens":48,"temperature":0.2,"messages":[{"role":"user","content":"只回复 PONG"}]}' }
]);

const HELP_TEXT = [
  '可用安全白名单命令（零 eval，严格参数校验）：',
  '  /help                                  列出全部命令与示例',
  '  /probe [model=] [temp=] [thinking=] [depth0=0|1] [max_tokens=48] [text=...]',
  '  /cache [rounds=3] [mutate_last=0|1]    连续热缓存命中率实测（mutate_last=1 末尾击穿对比）',
  '  /kb <测试台词>                          干跑智能知识库与长期记忆（命中关键词与跳过原因）',
  '  /regex <测试文本>                       干跑展示与语音双通道正则（命中规则与前后对照）',
  '  /tts [play=0|1] <测试台词>              实测本地离线语音合成耗时与音频大小',
  '  /storage                               立即审计本地存储、读写耗时与 Vault 保护状态',
  '  /core                                  拉取原生核心本体 8 项探针快照（qiban-core-diag/1）',
  '  /raw <JSON>                            安全结构化载荷测试（action: chat|mcp_list, max_tokens≤256）'
].join('\n');

const clamp = (n, min, max, fb) => (Number.isFinite(Number(n)) ? Math.max(min, Math.min(max, Number(n))) : fb);
const parseBool = v => v === '1' || v === 'true' || v === 'yes' || v === 'on';
const perfNow = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

export function parseDiagCommandLine(rawInput = '') {
  const raw = String(rawInput || '').trim();
  if (!raw) return { ok: false, command: '', args: [], kv: {}, restText: '', raw: '' };
  const firstSpace = raw.search(/\s/);
  const command = (firstSpace < 0 ? raw : raw.slice(0, firstSpace)).toLowerCase();
  const restText = firstSpace < 0 ? '' : raw.slice(firstSpace).trim();
  if (!command.startsWith('/')) return { ok: false, command, args: [], kv: {}, restText, raw };
  const tokens = [];
  let cur = '', quote = '';
  for (let i = 0; i < restText.length; i++) {
    const ch = restText[i];
    if (quote) {
      if (ch === '\\' && i + 1 < restText.length) { cur += restText[++i]; continue; }
      if (ch === quote) { quote = ''; continue; }
      cur += ch;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (/\s/.test(ch)) { if (cur) { tokens.push(cur); cur = ''; } }
    else cur += ch;
  }
  if (cur) tokens.push(cur);
  const kv = {}, args = [];
  for (const tok of tokens) {
    const m = tok.match(/^([a-zA-Z_][a-zA-Z0-9_-]*)=(.*)$/);
    if (m) kv[m[1].toLowerCase()] = m[2]; else args.push(tok);
  }
  return { ok: true, command, args, kv, restText, raw };
}

function auditSingleCollection(items, kind, { characterId = '', qibanId = '', query = '', history = [], maxAlways = 6, maxTriggered = 6, now = Date.now(), seen = null } = {}) {
  const allowedScopes = new Set(['global', 'all', '']);
  if (characterId) allowedScopes.add(characterId);
  if (qibanId) allowedScopes.add(qibanId);
  const win = buildWeightedQueryWindow(query, history);
  const matched = [], skipped = [], alwaysCands = [], trigCands = [];
  for (const item of items || []) {
    if (!item) continue;
    const base = { kind, id: item.id, title: item.title, category: categoryMeta(item.category, kind).label, scope: item.scope || 'global', activation: item.activation, weight: item.weight };
    if (item.enabled === false) { skipped.push({ ...base, reason: '未启用' }); continue; }
    if (!allowedScopes.has(item.scope || 'global')) { skipped.push({ ...base, reason: `作用域不匹配 (scope=${item.scope})` }); continue; }
    if (item.expiresAt > 0 && item.expiresAt < now) { skipped.push({ ...base, reason: '已过期' }); continue; }
    if (item.activation === 'always') { alwaysCands.push({ item, base }); continue; }
    const s = scoreItemAgainstWindow(item, win);
    if (s.score > 0) trigCands.push({ item, base, finalScore: s.finalScore, matchedKeywords: s.matchedKeywords, titleMatched: s.titleMatched, overlapCount: s.overlapCount });
    else skipped.push({ ...base, reason: `未命中关键词/标题且语义重合不足 (${s.overlapCount}/${MIN_SEMANTIC_OVERLAP})` });
  }
  const acceptOrDedupe = (cand, entry) => {
    if (seen && isDuplicateStructuredItem(cand.item, seen)) {
      skipped.push({ ...cand.base, reason: '与前序命中内容重复（跨库去重）' });
      return;
    }
    matched.push(entry);
  };
  alwaysCands.sort((a, b) => b.item.weight - a.item.weight || b.item.updatedAt - a.item.updatedAt);
  alwaysCands.forEach((c, i) => {
    if (i < maxAlways) acceptOrDedupe(c, { ...c.base, mode: 'always', score: c.item.weight, matchedKeywords: [], titleMatched: false, overlapCount: 0 });
    else skipped.push({ ...c.base, reason: `被常驻预算截断 (上限 ${maxAlways})` });
  });
  trigCands.sort((a, b) => b.finalScore - a.finalScore || b.item.weight - a.item.weight);
  trigCands.forEach((c, i) => {
    if (i < maxTriggered) acceptOrDedupe(c, { ...c.base, mode: 'keyword', score: c.finalScore, matchedKeywords: c.matchedKeywords, titleMatched: c.titleMatched, overlapCount: c.overlapCount });
    else skipped.push({ ...c.base, reason: `被触发预算截断 (上限 ${maxTriggered}，得分 ${c.finalScore})` });
  });
  return { matched, skipped };
}

export function auditKbMatching({ query = '', character = null, history = [], storage = globalThis.localStorage, now = Date.now() } = {}) {
  const kbs = loadStructuredItems('kb', storage), mems = loadStructuredItems('memory', storage);
  const seen = { keys: new Set(), bodies: [] };
  const opts = { characterId: character?.id || '', qibanId: character?.qibanId || '', query, history, now, seen };
  const kbRes = auditSingleCollection(kbs, 'kb', opts), memRes = auditSingleCollection(mems, 'memory', opts);
  return { query: String(query || ''), characterName: character?.name || '全局', matched: [...kbRes.matched, ...memRes.matched], skipped: [...kbRes.skipped, ...memRes.skipped], totalKb: kbs.length, totalMemory: mems.length };
}

export function auditRegexRules({ text = '', isAssistant = false, rules = null, storage = globalThis.localStorage } = {}) {
  const src = String(text ?? ''), list = Array.isArray(rules) ? rules : loadRegexRules(storage);
  const runChannel = channel => {
    let cur = src; const hits = [];
    for (const rule of list) {
      if (!rule || !rule.enabled || rule.channel !== channel) continue;
      if (isAssistant && rule.companionOnly !== false) continue;
      const before = cur;
      const after = rule.replacement === STATUS_CARD_TOKEN
        ? safeRegexReplace(cur, rule.pattern, rule.flags, m => `[状态胶囊:${String(m[1] || m[2] || m[3] || m[4] || m[0] || '').trim()}]`)
        : safeRegexReplace(cur, rule.pattern, rule.flags, rule.replacement);
      if (after !== before) { hits.push({ id: rule.id, name: rule.name, channel, before, after }); cur = after; }
    }
    if (channel === 'speech') cur = cur.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return { before: src, after: cur, hits };
  };
  return { display: runChannel('display'), speech: runChannel('speech') };
}

function validateRawPayload(rawJsonStr) {
  let obj;
  try { obj = JSON.parse(rawJsonStr); } catch (e) { return { ok: false, error: `JSON 语法无效：${e?.message || e}` }; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, error: '/raw 参数必须为 JSON 对象（例如 {"action":"chat","max_tokens":48}）。' };
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_RAW_KEYS_RE.test(key)) return { ok: false, error: `安全策略拒绝敏感/越权字段：${key}` };
    if (!RAW_ALLOWED_KEYS.has(key)) return { ok: false, error: `不支持的 /raw 字段：${key}（允许：${[...RAW_ALLOWED_KEYS].join(', ')}）` };
  }
  const action = obj.action ? String(obj.action) : 'chat';
  if (!['chat', 'mcp_list'].includes(action)) return { ok: false, error: `不支持的 action：${action}（仅支持 chat / mcp_list）` };
  const maxTokens = Math.max(1, Math.min(RAW_MAX_TOKENS_CAP, Math.round(Number(obj.max_tokens) || 64)));
  const thinking = obj.thinking || obj.reasoning_effort || 'disabled';
  if (!THINKING_LEVELS.includes(thinking)) return { ok: false, error: `无效 thinking 档位：${thinking}` };
  const extraBody = {};
  if (obj.extra_body !== undefined) {
    if (!obj.extra_body || typeof obj.extra_body !== 'object' || Array.isArray(obj.extra_body)) return { ok: false, error: 'extra_body 必须为普通 JSON 对象。' };
    for (const [ek, ev] of Object.entries(obj.extra_body)) {
      if (FORBIDDEN_RAW_KEYS_RE.test(ek) || ['messages', 'model', '__qibanDepth0', '__qibanProOverride'].includes(ek)) return { ok: false, error: `extra_body 包含受限字段：${ek}` };
      extraBody[ek] = ev;
    }
  }
  let messages = [{ role: 'user', content: '请回复 OK。' }];
  if (obj.messages !== undefined) {
    if (!Array.isArray(obj.messages) || !obj.messages.length || obj.messages.length > 16) return { ok: false, error: 'messages 必须为 1–16 条消息数组。' };
    messages = obj.messages.map(m => ({ role: ['system', 'user', 'assistant'].includes(m?.role) ? m.role : 'user', content: String(m?.content ?? '').slice(0, 4000) }));
  }
  return { ok: true, payload: { action, model: obj.model ? String(obj.model).trim().slice(0, 120) : '', temperature: obj.temperature !== undefined ? clamp(obj.temperature, 0, 2, 0.2) : undefined, thinking, maxTokens, requestedMaxTokens: Number(obj.max_tokens) || 64, messages, extraBody } };
}

export async function executeDiagCommand(rawInput = '', ctx = {}) {
  const storage = ctx.storage || globalThis.localStorage, fetchImpl = ctx.fetchImpl || globalThis.fetch;
  const native = ctx.native !== undefined ? ctx.native : globalThis.window?.QibanNative;
  const t0 = perfNow(), parsed = parseDiagCommandLine(rawInput);
  const done = (ok, output, data = null) => {
    const totalMs = Math.round((perfNow() - t0) * 10) / 10, safeOut = redactDiagText(output);
    recordDiagEvent({ kind: 'command', ok, totalMs, detail: `${parsed.command || 'invalid'} · ${safeOut.split('\n')[0].slice(0, 160)}`, error: ok ? '' : safeOut.slice(0, 240) });
    return { ok, command: parsed.command, input: redactDiagText(rawInput), totalMs, data: redactDiagValue(data), output: safeOut };
  };
  if (!parsed.ok) return done(false, `无效命令格式：「${rawInput}」\n请以斜杠开头，输入 /help 查看全部可用命令。`);
  try {
    if (parsed.command === '/help') return done(true, HELP_TEXT);
    if (parsed.command === '/storage') {
      const res = await runStorageAudit({ storage, countMedia: ctx.countMedia });
      const topLines = res.topKeys.map((k, i) => `  ${i + 1}. ${k.key}: ${(k.bytes / 1024).toFixed(1)} KB [${k.vaultProtected ? 'Vault保护' : (k.backupExcluded ? '导出剥离' : '普通')}]`);
      return done(true, `${res.summary}\nTop 8 存储键：\n${topLines.join('\n') || '  (空)'}`, res);
    }
    if (parsed.command === '/core') {
      const res = await runCoreDiagnosticsAudit({ native, includeMarkdown: true });
      return done(res.status !== 'fail', res.markdown || res.summary, res);
    }
    if (parsed.command === '/kb') {
      const q = parsed.restText.trim();
      if (!q) return done(false, '用法：/kb <测试台词>（例如：/kb 聊聊她的外貌和周末约定）');
      const res = auditKbMatching({ query: q, character: ctx.character || null, history: ctx.history || [], storage });
      const hitLines = res.matched.map(m => `  + [${m.kind === 'kb' ? '知识库' : '记忆'}|${m.mode === 'always' ? '常驻' : '触发'}|分${m.score}] ${m.title}${m.matchedKeywords.length ? ` (命中词: ${m.matchedKeywords.join('、')})` : ''}${m.titleMatched ? ' (命中标题)' : ''}${m.overlapCount >= MIN_SEMANTIC_OVERLAP ? ` (语义重合:${m.overlapCount})` : ''}`);
      const skipLines = res.skipped.map(s => `  - [${s.kind === 'kb' ? '知识库' : '记忆'}] ${s.title} -> 跳过：${s.reason}`);
      return done(true, `知识库/记忆干跑（角色：${res.characterName}，共 ${res.totalKb} 条KB / ${res.totalMemory} 条记忆）\n已命中 (${res.matched.length})：\n${hitLines.join('\n') || '  (无命中)'}\n未命中 (${res.skipped.length})：\n${skipLines.join('\n') || '  (无跳过)'}`, res);
    }
    if (parsed.command === '/regex') {
      if (!parsed.restText) return done(false, '用法：/regex <测试文本>（例如：/regex <think>思考</think>[状态：开心] 你好）');
      const res = auditRegexRules({ text: parsed.restText, isAssistant: Boolean(ctx.isAssistant), storage });
      const fmt = (label, r) => [`【${label}通道】命中规则 ${r.hits.length} 条：`, ...(r.hits.length ? r.hits.map(h => `  * ${h.name} (${h.id})`) : ['  (无规则变更)']), `  原文：${r.before}`, `  结果：${r.after}`].join('\n');
      return done(true, `${fmt('展示', res.display)}\n\n${fmt('语音', res.speech)}`, res);
    }
    if (parsed.command === '/tts') {
      const playAudio = parseBool(parsed.kv.play || ''), text = parsed.args.join(' ').trim() || parsed.kv.text || '测试一下本地语音合成的首句响应速度。';
      const res = await runTtsBench(text, { character: ctx.character || null, native, storage, playAudio, onPlayBuffer: ctx.onPlayBuffer });
      return done(res.status !== 'fail', res.summary, res);
    }
    if (parsed.command === '/cache') {
      const res = await runApiBench({ rounds: clamp(parsed.kv.rounds ?? 3, 1, 6, 3), mutateLast: parseBool(parsed.kv.mutate_last || ''), settings: ctx.settings || null, fetchImpl, signal: ctx.signal, storage });
      const lines = [res.summary, ...res.rounds.map(r => `  #${r.round}${r.mutated ? '[前缀变更]' : ''}: ${r.ok ? `HTTP ${r.status} | TTFT ${r.ttftMs ?? '—'}ms | 总 ${r.totalMs ?? '—'}ms | ${r.tokPerSec ?? '—'} tok/s | 缓存 ${r.cacheRate != null ? `${r.cacheRate}% (${r.cacheHitTokens}/${r.promptTokens})` : '—'}` : `FAIL ${r.error}`}`)];
      return done(res.status !== 'fail', lines.join('\n'), res);
    }
    if (parsed.command === '/probe') {
      const baseSet = ctx.settings || getSettings(storage), baseProv = getDefaultChatProvider(baseSet);
      if (!baseProv?.baseUrl) return done(false, '尚未配置可用对话接口，请先在设置中配置模型通道。');
      const prov = parsed.kv.model ? { ...baseProv, model: parsed.kv.model } : baseProv;
      const temp = parsed.kv.temp !== undefined ? clamp(parsed.kv.temp, 0, 2, baseSet.temperature) : baseSet.temperature;
      const thinking = normalizeEffortForProvider(prov, parsed.kv.thinking || 'disabled'), depth0 = parseBool(parsed.kv.depth0 || '0');
      const maxTokens = Math.round(clamp(parsed.kv.max_tokens ?? 48, 8, RAW_MAX_TOKENS_CAP, 48));
      const text = parsed.kv.text || parsed.args.join(' ').trim() || '请只回复 OK 两个字母。';
      let m = null;
      const reply = await requestLlmCompletion({
        settings: baseSet, provider: prov, reasoningEffort: thinking, fetchImpl, signal: ctx.signal,
        messages: [{ role: 'system', content: '你是诊断探针测试助手，请极简回复。' }, { role: 'user', content: text }],
        body: { temperature: temp, max_tokens: maxTokens, stream: baseSet.stream !== false, __qibanDepth0: depth0, __qibanDiagKind: 'probe' },
        onCompletion: (_msg, _p, metrics) => { m = metrics; }
      });
      const u = m?.usage || null;
      return done(true, `HTTP ${m?.httpStatus ?? 200} · ${m?.protocol} · ${prov.model} · thinking=${thinking} · depth0=${depth0 ? 1 : 0}\nTTFT ${m?.ttftMs ?? '—'}ms · 总耗时 ${m?.totalMs ?? '—'}ms · ${m?.tokPerSec ?? '—'} tok/s · 缓存 ${u?.cache_hit_rate != null ? `${u.cache_hit_rate}% (${u.prompt_cache_hit_tokens}/${u.prompt_tokens})` : '—'}\n回复预览：${String(reply || '').trim().slice(0, 180)}`, { metrics: m, params: { model: prov.model, temp, thinking, depth0, maxTokens }, reply: String(reply || '').slice(0, 240) });
    }
    if (parsed.command === '/raw') {
      if (!parsed.restText) return done(false, '用法：/raw {"action":"chat","max_tokens":48,"messages":[{"role":"user","content":"ping"}]}');
      const check = validateRawPayload(parsed.restText);
      if (!check.ok) return done(false, check.error);
      const p = check.payload;
      if (p.action === 'mcp_list') {
        const servers = (loadMcpConfig(storage).servers || []).filter(s => s.enabled && validateRemoteHttpUrl(s.url).ok);
        if (!servers.length) return done(true, '当前无已启用的合法远程 MCP 服务。', { servers: [] });
        const results = [];
        for (const srv of servers) {
          try { const r = await mcpListTools(srv, { fetchImpl, signal: ctx.signal }); results.push({ id: srv.id, name: srv.name, ok: true, tools: r.tools.map(t => t.name) }); }
          catch (e) { results.push({ id: srv.id, name: srv.name, ok: false, error: redactDiagText(e?.message || String(e)) }); }
        }
        return done(true, results.map(r => `${r.name}: ${r.ok ? `${r.tools.length} 个工具 [${r.tools.join(', ')}]` : `失败(${r.error})`}`).join('\n'), { servers: results });
      }
      const baseSet = ctx.settings || getSettings(storage), baseProv = getDefaultChatProvider(baseSet);
      if (!baseProv?.baseUrl) return done(false, '尚未配置可用对话接口。');
      const prov = p.model ? { ...baseProv, model: p.model } : baseProv, effort = normalizeEffortForProvider(prov, p.thinking);
      let m = null;
      const reply = await requestLlmCompletion({
        settings: baseSet, provider: prov, messages: p.messages, reasoningEffort: effort, fetchImpl, signal: ctx.signal,
        body: { ...p.extraBody, ...(p.temperature !== undefined ? { temperature: p.temperature } : {}), max_tokens: p.maxTokens, stream: false, __qibanDepth0: false, __qibanDiagKind: 'probe' },
        onCompletion: (_msg, _p, metrics) => { m = metrics; }
      });
      const cappedNote = p.requestedMaxTokens > RAW_MAX_TOKENS_CAP ? `（已按安全上限封顶至 ${RAW_MAX_TOKENS_CAP}）` : '';
      return done(true, `HTTP ${m?.httpStatus ?? 200} · ${prov.model} · ${m?.totalMs ?? '—'}ms · max_tokens=${p.maxTokens}${cappedNote}\nUsage: ${JSON.stringify(m?.usage || null)}\n正文：${String(reply || '').trim().slice(0, 240)}`, { metrics: m, maxTokens: p.maxTokens, reply: String(reply || '').slice(0, 240) });
    }
    return done(false, `未知命令：${parsed.command}\n输入 /help 查看全部可用安全自检命令。`);
  } catch (err) {
    return done(false, `命令执行失败：${err?.message || err}`);
  }
}
