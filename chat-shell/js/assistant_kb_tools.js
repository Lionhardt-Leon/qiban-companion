/* Precision zero-truncation Assistant Folder Knowledge Base tools (zero DOM). */

import {
  getKbFolderTree,
  getMountedKbFolder,
  listKbFolders,
  normalizeKbSearchSort,
  readKbFileRange,
  resolveKbReadDefaultLimit,
  searchKbFolder,
  writeKbFile
} from './assistant_kb_client.js';

export const ASSISTANT_KB_LIST_TOOL = 'qiban_kb_list';
export const ASSISTANT_KB_SEARCH_TOOL = 'qiban_kb_search';
export const ASSISTANT_KB_READ_TOOL = 'qiban_kb_read_range';
export const ASSISTANT_KB_WRITE_TOOL = 'qiban_kb_write_note';

export const ASSISTANT_KB_STATIC_PROTOCOL = Object.freeze(
  '【本地百万字文件夹知识库精准阅读规范】\n'
  + '1. 当会话挂载了文件夹知识库时，优先用 qiban_kb_read_range 读取「索引/分卷与分章梗概.md」或「档案/人物图谱与伏笔时间线.md」建立全局视野。\n'
  + '2. 定位具体情节、台词、数据或人物关系时，调用 qiban_kb_search 跨章检索，再用 qiban_kb_read_range 按 offset/limit 分页无截断精读原文分章；严禁凭空编造未读内容。\n'
  + '3. 用户要求沉淀专题笔记、设定整理或分析结论时，使用 qiban_kb_write_note 写入「档案/」目录；严禁尝试修改只读的「原著分章/」。'
);

const strProp = description => Object.freeze({ type: 'string', description });
const intProp = description => Object.freeze({ type: 'integer', description });
const boolProp = description => Object.freeze({ type: 'boolean', description });
const makeDef = (name, description, properties, required = null) => Object.freeze({
  type: 'function',
  function: Object.freeze({
    name,
    description,
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze(properties),
      ...(required ? { required: Object.freeze(required) } : {}),
      additionalProperties: false
    })
  })
});

const KB_LIST_DEF = makeDef(
  ASSISTANT_KB_LIST_TOOL,
  '列出知识库文件夹清单或查看指定/当前已挂载文件夹的三组目录结构（索引/、档案/、原著分章/）。',
  {
    folderId: strProp('可选：目标文件夹 ID；省略时优先查看当前会话已挂载文件夹'),
    listAll: boolProp('可选：设为 true 时返回全部已导入文件夹清单')
  }
);

const KB_SEARCH_DEF = makeDef(
  ASSISTANT_KB_SEARCH_TOOL,
  '在知识库原著分章中执行全文检索（支持章节范围与排序），返回命中章号、路径、匹配偏移与上下文摘录。遇到“第一个/最早/首次”等顺序考据问题时务必传 sort: "chapter_asc"，遇到“最后/结局”传 sort: "chapter_desc"。',
  {
    query: strProp('检索关键词或专有名词（2~50字）'),
    folderId: strProp('可选：目标文件夹 ID；省略时自动使用当前会话已挂载文件夹'),
    chapterFrom: intProp('可选：起始章号（1-indexed）'),
    chapterTo: intProp('可选：结束章号（1-indexed）'),
    limit: intProp('可选：返回命中条数（1~20，默认 8）'),
    sort: Object.freeze({
      type: 'string',
      enum: Object.freeze(['relevance', 'chapter_asc', 'chapter_desc']),
      description: '可选：排序方式（relevance 默认相关度；chapter_asc 按章号升序查首次/最早；chapter_desc 按章号倒序查最后/结局）'
    })
  },
  ['query']
);

const KB_READ_DEF = makeDef(
  ASSISTANT_KB_READ_TOOL,
  '按字符偏移零截断分页精读知识库文件（索引、档案或原著分章），返回 totalChars、hasMore 与 nextOffset 以便续读。',
  {
    folderId: strProp('可选：目标文件夹 ID；省略时自动使用当前会话已挂载文件夹'),
    path: strProp('相对路径（如「索引/分卷与分章梗概.md」「原著分章/0001_第一章.txt」），与 chapterIndex 二选一'),
    chapterIndex: intProp('可选：直接按章号（1-indexed）读取对应原著分章'),
    offset: intProp('可选：起始字符偏移（默认 0）'),
    limit: intProp('可选：单次读取字符数（索引/*.md 与档案/*.md 默认 12000 一次读全不腰斩；原著分章默认 8000；上限 32000）')
  }
);

const KB_WRITE_DEF = makeDef(
  ASSISTANT_KB_WRITE_TOOL,
  '将分析笔记、人物补充或专题整理写入当前知识库的「档案/」子目录（自动规范化路径，严禁修改原著分章）。',
  {
    folderId: strProp('可选：目标文件夹 ID；省略时自动使用当前会话已挂载文件夹'),
    path: strProp('笔记文件名或相对路径（如「伏笔复盘.md」或「档案/伏笔复盘.md」）'),
    content: strProp('Markdown 笔记正文内容')
  },
  ['path', 'content']
);

const makeClientOpts = opts => ({
  fetchImpl: opts.fetchImpl ?? globalThis.fetch,
  signal: opts.signal || null,
  nativeAvailable: opts.nativeAvailable
});

function resolveFolderId(args, { conversation = null, storage = globalThis.localStorage } = {}) {
  const explicit = String(args?.folderId || '').trim();
  return explicit || getMountedKbFolder(conversation?.id, storage)?.folderId || '';
}

function normalizeArchiveNotePath(rawPath) {
  const fail = (code, error) => ({ ok: false, blocked: true, code, error });
  const raw = String(rawPath || '').trim();
  if (!raw) return fail('INVALID_PATH', '缺少笔记路径 path。');
  if (/[\0\\:]/.test(raw) || raw.startsWith('/')) {
    return fail('PATH_TRAVERSAL', '写入被拦截：禁止路径穿越或非法路径字符。');
  }
  if (raw.split('/').some(seg => !seg || seg === '.' || seg === '..')) {
    return fail('PATH_TRAVERSAL', '写入被拦截：禁止使用 .. 或空路径段。');
  }
  if (raw.startsWith('原著分章/') || raw === '原著分章' || raw === 'meta.json') {
    return fail('READ_ONLY_PATH', '写入被拦截：「原著分章/」与元数据为只读目录，仅允许写入「档案/」。');
  }
  if (raw.startsWith('索引/') || raw === '索引') {
    return fail('READ_ONLY_PATH', '写入被拦截：笔记工具仅允许写入「档案/」目录，不能改写「索引/」。');
  }
  let inner = raw.startsWith('档案/') ? raw.slice(3) : raw;
  if (!inner || inner.endsWith('/')) return fail('INVALID_PATH', '笔记文件名不能为空。');
  if (!/\.(?:md|txt|json)$/i.test(inner)) inner = `${inner}.md`;
  return { ok: true, path: `档案/${inner}` };
}

export async function runKbListTool(args = {}, opts = {}) {
  const clientOpts = makeClientOpts(opts);
  const targetId = args?.listAll === true ? '' : resolveFolderId(args, opts);
  if (targetId) {
    const tree = await getKbFolderTree({ folderId: targetId }, clientOpts);
    if (!tree?.ok) return { text: `读取目录失败：${tree?.error || '未知错误'}`, isError: true };
    const f = tree.folder || {};
    const indexList = tree.groups?.index || [];
    const archiveList = tree.groups?.archive || [];
    const chapterList = tree.groups?.chapters || [];
    const lines = [
      `【知识库目录】《${f.name || targetId}》（ID: ${targetId}，共 ${f.chapterCount || chapterList.length} 章 / ${f.totalChars || 0} 字，建档状态：${f.summaryStatus || 'idle'}）`,
      `索引（${indexList.length}）：${indexList.map(e => e.path).join('、') || '无'}`,
      `档案（${archiveList.length}）：${archiveList.map(e => e.path).join('、') || '无'}`,
      `原著分章（共 ${chapterList.length} 章，展示前 ${Math.min(30, chapterList.length)} 章）：`
    ];
    for (const ch of chapterList.slice(0, 30)) {
      lines.push(`- 第${ch.chapterIndex}章 ${ch.title || ch.name} (${ch.charCount}字) -> ${ch.path}`);
    }
    if (chapterList.length > 30) {
      lines.push(`… 其余 ${chapterList.length - 30} 章可用 qiban_kb_search 或按 chapterIndex 直接调阅。`);
    }
    return { text: lines.join('\n'), isError: false, folderId: targetId, folder: f };
  }

  const res = await listKbFolders(clientOpts);
  if (!res?.ok) return { text: `获取知识库列表失败：${res?.error || '未知错误'}`, isError: true };
  const folders = Array.isArray(res.folders) ? res.folders : [];
  if (!folders.length) {
    return { text: '当前尚未导入任何本地文件夹知识库。请提示用户在顶部「知识库」面板导入文本或压缩包。', isError: false, folders: [] };
  }
  const lines = [`【已导入本地知识库文件夹（共 ${folders.length} 个）】`];
  for (const f of folders) {
    lines.push(`- 《${f.name}》（ID: ${f.folderId}，${f.chapterCount} 章 / ${f.totalChars} 字，摘要：${f.summaryDone}/${f.summaryTotal} · ${f.summaryStatus}）`);
  }
  return { text: lines.join('\n'), isError: false, folders };
}

export async function runKbSearchTool(args = {}, opts = {}) {
  const folderId = resolveFolderId(args, opts);
  if (!folderId) return { text: '未指定 folderId，且当前会话尚未挂载知识库文件夹。请先调用 qiban_kb_list 查看可用文件夹。', isError: true };
  const query = String(args?.query || '').trim();
  if (!query) return { text: '缺少检索关键词 query。', isError: true };
  const sort = args?.sort != null ? normalizeKbSearchSort(args.sort) : '';
  const res = await searchKbFolder({
    folderId,
    query,
    ...(args?.chapterFrom != null ? { chapterFrom: args.chapterFrom } : {}),
    ...(args?.chapterTo != null ? { chapterTo: args.chapterTo } : {}),
    ...(sort ? { sort } : {}),
    limit: args?.limit || 8
  }, makeClientOpts(opts));
  if (!res?.ok) return { text: `知识库检索失败：${res?.error || '未知错误'}`, isError: true };
  const hits = Array.isArray(res.hits) ? res.hits : [];
  if (!hits.length) {
    return { text: `在知识库（${folderId}，共 ${res.totalChapters || 0} 章）中未检索到与「${query}」匹配的片段。`, isError: false, folderId, sort: res.sort || sort || 'relevance', hits: [] };
  }
  const appliedSort = res.sort || sort || 'relevance';
  const sortLabel = appliedSort === 'chapter_asc' ? ' · 排序：按章号升序' : (appliedSort === 'chapter_desc' ? ' · 排序：按章号倒序' : '');
  const lines = [`【知识库检索命中（共 ${hits.length} 条，引擎：${res.engine || 'fts5'}${sortLabel}）】`];
  hits.forEach((h, idx) => {
    lines.push(`${idx + 1}. 第${h.chapterIndex}章《${h.title}》（path: ${h.path}，offset: ${h.matchOffset}）\n   ${h.snippet}`);
  });
  lines.push('提示：可调用 qiban_kb_read_range 传入 path/chapterIndex 与 offset 精读完整原文。');
  return { text: lines.join('\n'), isError: false, folderId, sort: appliedSort, hits };
}

export async function runKbReadRangeTool(args = {}, opts = {}) {
  const folderId = resolveFolderId(args, opts);
  if (!folderId) return { text: '未指定 folderId，且当前会话尚未挂载知识库文件夹。', isError: true };
  const hasPath = Boolean(String(args?.path || '').trim());
  const hasIdx = Number(args?.chapterIndex) >= 1;
  if (!hasPath && !hasIdx) return { text: '请提供待读取的文件 path 或章号 chapterIndex。', isError: true };
  const pathStr = hasPath ? String(args.path).trim() : '';
  const res = await readKbFileRange({
    folderId,
    ...(hasPath ? { path: pathStr } : {}),
    ...(hasIdx ? { chapterIndex: Math.round(Number(args.chapterIndex)) } : {}),
    offset: args?.offset ?? 0,
    limit: args?.limit ?? resolveKbReadDefaultLimit(pathStr)
  }, makeClientOpts(opts));
  if (!res?.ok) {
    return { text: `读取失败：${res?.error || '未知错误'}`, isError: true, blocked: Boolean(res?.blocked), code: res?.code || '' };
  }
  const endPos = Math.min(res.totalChars, res.offset + Array.from(String(res.content || '')).length);
  const tail = res.hasMore
    ? `\n\n[未完待续：已读 ${res.offset}..${endPos}/${res.totalChars} 字，继续调用 qiban_kb_read_range 并传 offset=${res.nextOffset}]`
    : `\n\n[已读完：共 ${res.totalChars} 字]`;
  return {
    text: `【精读片段】${res.path}（${res.title} · 偏移 ${res.offset}..${endPos}/${res.totalChars}）\n\n${res.content || ''}${tail}`,
    isError: false, folderId, path: res.path, offset: res.offset,
    nextOffset: res.nextOffset, hasMore: Boolean(res.hasMore), totalChars: res.totalChars
  };
}

export async function runKbWriteNoteTool(args = {}, opts = {}) {
  const folderId = resolveFolderId(args, opts);
  if (!folderId) return { text: '未指定 folderId，且当前会话尚未挂载知识库文件夹。', isError: true };
  const check = normalizeArchiveNotePath(args?.path);
  if (!check.ok) return { text: check.error, isError: true, blocked: true, code: check.code };
  const content = String(args?.content ?? '');
  if (!content.trim()) return { text: '笔记内容 content 不能为空。', isError: true };
  const res = await writeKbFile({ folderId, path: check.path, content }, makeClientOpts(opts));
  if (!res?.ok) {
    return { text: `写入笔记失败：${res?.error || '未知错误'}`, isError: true, blocked: Boolean(res?.blocked), code: res?.code || '' };
  }
  return {
    text: `已将专题笔记写入「${check.path}」（共 ${res.charCount} 字，文件夹 ID: ${folderId}）。`,
    isError: false, folderId, path: check.path, charCount: res.charCount
  };
}

export function buildAssistantKbTools({
  conversation = null,
  storage = globalThis.localStorage,
  fetchImpl = globalThis.fetch,
  enabled = null,
  nativeAvailable = null
} = {}) {
  if (enabled === false) return [];
  if (!conversation || conversation.mode !== 'assistant' || conversation.type === 'group') return [];
  const makeOpts = ctx => ({ conversation, storage, fetchImpl, signal: ctx?.signal || null, nativeAvailable });
  const wrap = (name, definition, fn) => Object.freeze({
    name, serverName: '知识库', toolName: name, allowAssistant: true, maxSteps: 6,
    definition, handler: (args, ctx) => fn(args, makeOpts(ctx))
  });
  return [
    wrap(ASSISTANT_KB_LIST_TOOL, KB_LIST_DEF, runKbListTool),
    wrap(ASSISTANT_KB_SEARCH_TOOL, KB_SEARCH_DEF, runKbSearchTool),
    wrap(ASSISTANT_KB_READ_TOOL, KB_READ_DEF, runKbReadRangeTool),
    wrap(ASSISTANT_KB_WRITE_TOOL, KB_WRITE_DEF, runKbWriteNoteTool)
  ];
}
