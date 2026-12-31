/* Assistant Folder Knowledge Base client, KV-Cache mount prompt & Node/Web in-memory fallback (zero DOM). */

export const ASSISTANT_KB_MOUNTS_KEY = 'fritia_qiban_assistant_kb_mounts_v1';
const HEAD_RE = /^(?:第[零一二三四五六七八九十百千万〇两0-9]+[卷部回章节篇幕集]|[卷部篇][零一二三四五六七八九十百千万0-9]+|楔子|序章|序幕|序言|引言|前言|尾声|番外|后记|终章)(?:[\s：:·\-—._、].{0,60})?$|^(?:Chapter|Part|Book|Volume|Act|Prologue|Epilogue)\s+[0-9IVXivx]+(?:[\s:.\-—].{0,60})?$|^#{1,2}\s+\S.{0,76}$/i;
const STOP_WORDS = new Set(['什么', '怎么', '这个', '那个', '我们', '他们', '已经', '可以', '没有', '不是', '就是', 'the', 'and', 'for', 'that', 'this', 'with']);
const localFolders = new Map();
const frozenPromptByConv = new Map();
let localSeq = 0;

export const isNativeAssistantKbAvailable = () => Boolean(
  globalThis.window?.QibanNative?.available && globalThis.window?.QibanProfile?.capabilities?.assistantFolderKb === true
);
const useNative = opts => (opts?.nativeAvailable == null ? isNativeAssistantKbAvailable() : Boolean(opts.nativeAvailable));
const clampInt = (v, min, max, fb) => Math.max(min, Math.min(max, Math.round(Number(v) || fb)));
const normMount = raw => (String(raw?.folderId || '').trim() ? {
  folderId: String(raw.folderId).trim(), name: String(raw?.name || raw.folderId).trim(),
  chapterCount: Math.max(0, Math.round(Number(raw?.chapterCount) || 0)),
  totalChars: Math.max(0, Math.round(Number(raw?.totalChars) || 0)), mountedAtMs: Number(raw?.mountedAtMs) || 0
} : null);
const readMounts = (s = globalThis.localStorage) => {
  try {
    const raw = JSON.parse(s?.getItem?.(ASSISTANT_KB_MOUNTS_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch { return {}; }
};

export function resetLocalKbFallbackStore() {
  localFolders.clear();
  localSeq = 0;
}
async function postKbApi(endpoint, payload, { fetchImpl = globalThis.fetch, signal = null } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch 不可用');
  const resp = await fetchImpl(`api/assistant-kb/${endpoint}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}), signal
  });
  const parsed = await resp.json().catch(() => ({}));
  const obj = parsed && typeof parsed === 'object' ? parsed : {};
  return !resp.ok && obj.ok !== false ? { ok: false, status: resp.status, error: obj.error || `HTTP ${resp.status}`, ...obj } : obj;
}
export const getMountedKbFolder = (convId, storage = globalThis.localStorage) => {
  const key = String(convId || '').trim();
  return key ? normMount(readMounts(storage)[key]) : null;
};
export function setMountedKbFolder(convId, folderMetaOrNull, storage = globalThis.localStorage) {
  const key = String(convId || '').trim();
  if (!key) return null;
  const map = readMounts(storage);
  const clean = normMount(folderMetaOrNull);
  if (!clean) delete map[key];
  else map[key] = { ...clean, mountedAtMs: clean.mountedAtMs || Date.now() };
  try { storage?.setItem?.(ASSISTANT_KB_MOUNTS_KEY, JSON.stringify(map)); } catch {}
  return clean ? map[key] : null;
}
export function getFrozenAssistantKbPrompt(conversationId, storage = globalThis.localStorage) {
  const key = String(conversationId || '__default__').trim() || '__default__';
  if (frozenPromptByConv.has(key)) return frozenPromptByConv.get(key);
  const m = getMountedKbFolder(key, storage);
  const block = m
    ? `【已挂载本地文件夹知识库】文件夹：《${m.name}》（ID: ${m.folderId}，共 ${m.chapterCount} 章 / ${m.totalChars} 字）。\n`
      + '请先通过 qiban_kb_read_range 读取「索引/分卷与分章梗概.md」或「档案/人物图谱与伏笔时间线.md」把握全貌，再按需用 qiban_kb_search 与 qiban_kb_read_range 精准调阅原文分章，严禁凭空编造未读情节。'
    : '';
  frozenPromptByConv.set(key, block);
  return block;
}
export function resetFrozenAssistantKbCache(conversationId = null) {
  if (!conversationId) frozenPromptByConv.clear();
  else frozenPromptByConv.delete(String(conversationId).trim());
}

function validateRelPath(rawPath, writable = false) {
  const fail = (code, error) => ({ ok: false, blocked: true, code, error });
  const rel = String(rawPath || '').trim();
  if (!rel || /[\0\\:]/.test(rel) || rel.startsWith('/') || rel.split('/').some(s => !s || s === '.' || s === '..')) {
    return fail('PATH_TRAVERSAL', '非法路径：禁止路径穿越或非法字符。');
  }
  const inCh = rel.startsWith('原著分章/');
  const inW = rel.startsWith('索引/') || rel.startsWith('档案/');
  if (writable && (inCh || rel === 'meta.json')) return fail('READ_ONLY_PATH', '原著分章与元数据为只读目录，禁止修改。');
  return (writable ? inW : (inCh || inW || rel === 'meta.json'))
    ? { ok: true, path: rel }
    : fail('PATH_TRAVERSAL', writable ? '仅允许写入「索引/」或「档案/」目录。' : '路径不在允许读取的知识库子目录内。');
}
const decodeInputText = ({ text, contentBase64 } = {}) => {
  if (typeof text === 'string') return text;
  const b64 = String(contentBase64 || '').trim();
  if (!b64) return '';
  return typeof Buffer !== 'undefined' ? Buffer.from(b64, 'base64').toString('utf8') : new TextDecoder('utf-8').decode(Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
};
const sanitizeTitle = (raw, idx) => (String(raw || '').replace(/[/\\:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim() || `第${idx}章`).slice(0, 32);
function splitChunkText(body, baseTitle, target = 4000, maxChars = 4800) {
  const out = [];
  let pos = 0;
  while (pos < body.length) {
    let cut = body.length;
    if (body.length - pos > maxChars) {
      const minCut = Math.min(body.length, pos + 3200);
      const maxCut = Math.min(body.length, pos + maxChars);
      cut = body.lastIndexOf('\n\n', maxCut) >= minCut ? body.lastIndexOf('\n\n', maxCut) : body.lastIndexOf('\n', maxCut);
      if (cut < minCut) {
        const sl = body.slice(minCut, maxCut);
        const m = Math.max(sl.lastIndexOf('。'), sl.lastIndexOf('！'), sl.lastIndexOf('？'), sl.lastIndexOf('. '));
        cut = m >= 0 ? minCut + m + 1 : Math.min(body.length, pos + target);
      }
    }
    const seg = body.slice(pos, cut).trim();
    if (seg) out.push({ title: baseTitle ? (cut === body.length && !out.length ? baseTitle : `${baseTitle}（${out.length + 1}）`) : `第${out.length + 1}章`, content: seg });
    pos = cut;
    while (pos < body.length && (body[pos] === '\n' || body[pos] === ' ')) pos++;
  }
  return out;
}
function splitTextToChapters(rawText) {
  const norm = String(rawText || '').replace(/\r\n?/g, '\n');
  const heads = [];
  let off = 0;
  for (const line of norm.split('\n')) {
    const t = line.trim();
    if (t.length >= 1 && t.length <= 80 && HEAD_RE.test(t)) heads.push({ title: t.replace(/^#{1,2}\s+/, '').trim(), offset: off });
    off += line.length + 1;
  }
  const sections = heads.length >= 2
    ? [
      ...(heads[0].offset > 40 && norm.slice(0, heads[0].offset).trim() ? [{ title: '卷首引子', content: norm.slice(0, heads[0].offset).trim() }] : []),
      ...heads.map((h, i) => ({ title: h.title, content: norm.slice(h.offset, i + 1 < heads.length ? heads[i + 1].offset : norm.length).trim() })).filter(s => s.content)
    ]
    : (norm.length > 4500 ? splitChunkText(norm, '') : (norm.trim() ? [{ title: heads[0]?.title || '第1章', content: norm.trim() }] : []));
  return sections.flatMap(sec => (sec.content.length > 12000 ? splitChunkText(sec.content, sec.title) : [sec]));
}

function tokenizeQuery(query) {
  const lower = String(query || '').trim().toLowerCase();
  if (!lower) return [];
  const seen = new Set();
  const add = t => { if (t && !STOP_WORDS.has(t)) seen.add(t); };
  for (const [seg] of lower.matchAll(/[a-z0-9]{2,}|[\u4e00-\u9fff\u3400-\u4dbf]+/g)) {
    add(seg);
    if (!/^[a-z0-9]+$/.test(seg) && seg.length > 2) for (let i = 0; i < seg.length - 1; i++) add(seg.slice(i, i + 2));
  }
  if (!seen.size && lower.replace(/\s+/g, '')) seen.add(lower.replace(/\s+/g, '').slice(0, 32));
  return [...seen].slice(0, 14);
}
function buildSnippet(content, tokens, lowerQ) {
  const lower = content.toLowerCase();
  const f = str => str.replace(/\s+/g, ' ');
  const hit = lowerQ && lower.indexOf(lowerQ) >= 0
    ? { pos: lower.indexOf(lowerQ), len: lowerQ.length }
    : tokens.reduce((best, tok) => {
      const idx = lower.indexOf(tok);
      return idx >= 0 && (best.pos < 0 || idx < best.pos) ? { pos: idx, len: tok.length } : best;
    }, { pos: -1, len: 0 });
  if (hit.pos < 0) return { matchOffset: 0, snippet: f(content.slice(0, 96)) };
  const s = Math.max(0, hit.pos - 32);
  const e = Math.min(content.length, hit.pos + hit.len + 48);
  return { matchOffset: hit.pos, snippet: `${s > 0 ? '…' : ''}${f(content.slice(s, hit.pos))}**${f(content.slice(hit.pos, hit.pos + hit.len))}**${f(content.slice(hit.pos + hit.len, e))}${e < content.length ? '…' : ''}` };
}
const resolveFolderIdArg = p => String(typeof p === 'string' ? p : (p?.folderId || '')).trim();
const getRec = params => {
  const folderId = resolveFolderIdArg(params);
  const rec = localFolders.get(folderId);
  return rec ? { folderId, rec } : { folderId, error: { ok: false, error: `未找到知识库文件夹：${folderId}` } };
};

export async function importKbFolder(params = {}, opts = {}) {
  if (useNative(opts)) return postKbApi('import', params, opts);
  const t0 = Date.now();
  const filename = String(params.filename || 'untitled.txt').trim() || 'untitled.txt';
  const text = decodeInputText(params);
  if (!text.trim()) return { ok: false, blocked: true, code: 'UNSUPPORTED_FORMAT', error: '导入文本为空或格式不受支持。' };
  const now = Number(opts.nowMs) || Date.now();
  const folderId = `kb_${now.toString(36)}_${++localSeq}`;
  const name = String(params.name || filename.replace(/\.[^.]+$/, '')).trim() || folderId;
  const files = new Map();
  let offset = 0;
  const chapters = splitTextToChapters(text).map((raw, i) => {
    const idx = i + 1;
    const title = raw.title || `第${idx}章`;
    const path = `原著分章/${String(idx).padStart(4, '0')}_${sanitizeTitle(title, idx)}.txt`;
    files.set(path, { content: raw.content, updatedAtMs: now });
    const start = offset;
    offset += raw.content.length;
    return { index: idx, title, path, charCount: raw.content.length, offsetStart: start, offsetEnd: offset };
  });
  const meta = {
    folderId, name, sourceFilename: filename, format: (filename.split('.').pop() || 'txt').toLowerCase(),
    totalChars: offset, chapterCount: chapters.length, createdAtMs: now, updatedAtMs: now, indexedChapters: chapters.length,
    summaryDone: 0, summaryTotal: chapters.length, summaryStatus: 'idle', hasOverview: false, hasCharacters: false
  };
  files.set('索引/目录清单.json', { content: JSON.stringify({ folderId, name, totalChars: offset, chapterCount: chapters.length, chapters }, null, 2), updatedAtMs: now });
  files.set('meta.json', { content: JSON.stringify(meta, null, 2), updatedAtMs: now });
  localFolders.set(folderId, { meta, chapters, files });
  return { ok: true, folder: { ...meta }, chapters: chapters.map(c => ({ ...c })), elapsedMs: Date.now() - t0 };
}
export async function listKbFolders(opts = {}) {
  if (useNative(opts)) return postKbApi('list', {}, opts);
  return { ok: true, folders: [...localFolders.values()].map(r => ({ ...r.meta })).sort((a, b) => b.updatedAtMs - a.updatedAtMs) };
}
export async function getKbFolderTree(params = {}, opts = {}) {
  if (useNative(opts)) return postKbApi('tree', { folderId: resolveFolderIdArg(params) }, opts);
  const { rec, error } = getRec(params);
  if (error) return error;
  const byPath = new Map(rec.chapters.map(c => [c.path, c]));
  const groups = { chapters: [], index: [], archive: [] };
  const enc = new TextEncoder();
  for (const [path, file] of rec.files.entries()) {
    if (path === 'meta.json') continue;
    const group = path.startsWith('原著分章/') ? 'chapters' : (path.startsWith('索引/') ? 'index' : 'archive');
    const ch = byPath.get(path);
    groups[group].push({
      name: path.split('/').pop(), path, group, sizeBytes: enc.encode(file.content).length,
      charCount: file.content.length, updatedAtMs: file.updatedAtMs, ...(ch ? { chapterIndex: ch.index, title: ch.title } : {})
    });
  }
  groups.chapters.sort((a, b) => (a.chapterIndex || 0) - (b.chapterIndex || 0));
  for (const list of [groups.index, groups.archive]) list.sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, folder: { ...rec.meta }, groups };
}
const SORT_CMPS = Object.freeze({
  chapter_asc: (a, b) => (a.chapterIndex - b.chapterIndex) || a.path.localeCompare(b.path) || (a.matchOffset - b.matchOffset),
  chapter_desc: (a, b) => (b.chapterIndex - a.chapterIndex) || b.path.localeCompare(a.path) || (a.matchOffset - b.matchOffset),
  relevance: (a, b) => (b.score - a.score) || (a.chapterIndex - b.chapterIndex)
});
export const isKbSummaryMarkdownPath = p => /^(?:索引|档案)\/.+\.md$/i.test(String(p || '').trim());
export const resolveKbReadDefaultLimit = p => (isKbSummaryMarkdownPath(p) ? 12000 : 8000);
export const normalizeKbSearchSort = raw => (Object.hasOwn(SORT_CMPS, String(raw || '').trim().toLowerCase()) ? String(raw).trim().toLowerCase() : 'relevance');
export async function readKbFileRange(params = {}, opts = {}) {
  if (useNative(opts)) return postKbApi('read-range', params, opts);
  const { folderId, rec, error } = getRec(params);
  if (error) return error;
  const relPath = String(params?.path || '').trim();
  const chMeta = !relPath && Number(params?.chapterIndex) >= 1
    ? rec.chapters.find(c => c.index === Math.round(Number(params.chapterIndex))) || null
    : (relPath ? rec.chapters.find(c => c.path === relPath) || null : null);
  const check = validateRelPath(relPath || chMeta?.path || '', false);
  if (!check.ok) return check;
  const file = rec.files.get(check.path);
  if (!file) return { ok: false, error: `文件不存在：${check.path}` };
  const chars = Array.from(file.content);
  const offset = Math.max(0, Math.round(Number(params?.offset) || 0));
  const limit = clampInt(params?.limit, 1, 32000, resolveKbReadDefaultLimit(check.path));
  const nextOffset = Math.min(chars.length, offset + limit);
  return {
    ok: true, folderId, path: check.path, title: chMeta?.title || check.path.split('/').pop(),
    ...(chMeta ? { chapterIndex: chMeta.index } : {}),
    content: chars.slice(offset, nextOffset).join(''), offset, limit, totalChars: chars.length, hasMore: nextOffset < chars.length, nextOffset
  };
}
export async function writeKbFile(params = {}, opts = {}) {
  if (useNative(opts)) return postKbApi('write-file', params, opts);
  const { folderId, rec, error } = getRec(params);
  if (error) return error;
  const check = validateRelPath(params?.path, true);
  if (!check.ok) return check;
  const content = String(params?.content ?? '');
  const now = Number(opts.nowMs) || Date.now();
  rec.files.set(check.path, { content, updatedAtMs: now });
  if (check.path === '索引/.progress.json') {
    try {
      const p = JSON.parse(content);
      rec.meta.summaryDone = Math.max(0, Math.round(Number(p.done) || 0));
      rec.meta.summaryTotal = Math.max(rec.meta.chapterCount, Math.round(Number(p.total) || rec.meta.chapterCount));
      if (['idle', 'running', 'paused', 'completed', 'partial'].includes(p.status)) rec.meta.summaryStatus = p.status;
    } catch {}
  } else if (check.path === '索引/分卷与分章梗概.md') rec.meta.hasOverview = Boolean(content.trim());
  else if (check.path === '档案/人物图谱与伏笔时间线.md') rec.meta.hasCharacters = Boolean(content.trim());
  rec.meta.updatedAtMs = now;
  rec.files.set('meta.json', { content: JSON.stringify(rec.meta, null, 2), updatedAtMs: now });
  return { ok: true, folderId, path: check.path, charCount: content.length, updatedAtMs: now };
}
export async function searchKbFolder(params = {}, opts = {}) {
  const sort = normalizeKbSearchSort(params?.sort);
  if (useNative(opts)) return postKbApi('search', { ...params, ...(params?.sort != null ? { sort } : {}) }, opts);
  const t0 = Date.now();
  const { folderId, rec, error } = getRec(params);
  if (error) return error;
  const query = String(params?.query || '').trim();
  const tokens = tokenizeQuery(query);
  if (!tokens.length) return { ok: true, folderId, engine: 'local-fallback', sort, elapsedMs: 0, totalChapters: rec.chapters.length, hits: [] };
  const fromIdx = Number(params?.chapterFrom) > 0 ? Math.round(Number(params.chapterFrom)) : 1;
  const toIdx = Number(params?.chapterTo) > 0 ? Math.round(Number(params.chapterTo)) : Number.MAX_SAFE_INTEGER;
  const lowerQ = query.toLowerCase();
  const hits = rec.chapters
    .filter(ch => ch.index >= fromIdx && ch.index <= toIdx)
    .flatMap(ch => {
      const text = rec.files.get(ch.path)?.content || '';
      const lower = text.toLowerCase();
      const matched = tokens.filter(tok => lower.includes(tok)).length;
      if (!matched) return [];
      const score = Math.round(((matched / tokens.length) * 10 + (lower.includes(lowerQ) ? 1.5 : 0)) * 1000) / 1000;
      return [{ chapterIndex: ch.index, path: ch.path, title: ch.title, score, ...buildSnippet(text, tokens, lowerQ) }];
    })
    .sort(SORT_CMPS[sort])
    .slice(0, clampInt(params?.limit, 1, 20, 8));
  return { ok: true, folderId, engine: 'local-fallback', sort, elapsedMs: Date.now() - t0, totalChapters: rec.chapters.length, hits };
}
export async function deleteKbFolder(params = {}, opts = {}) {
  const folderId = resolveFolderIdArg(params);
  if (useNative(opts)) return postKbApi('delete', { folderId }, opts);
  return { ok: true, deleted: localFolders.delete(folderId), folderId };
}
