/* Lane-B concurrent Flash hierarchical KB summarizer with checkpoint resume & synthesis (zero DOM). */

import { getKbFolderTree, readKbFileRange, writeKbFile } from './assistant_kb_client.js';
import { getSettings, resolveBackgroundLightProvider } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';

export const KB_PROGRESS_PATH = '索引/.progress.json';
export const KB_OVERVIEW_PATH = '索引/分卷与分章梗概.md';
export const KB_CHARACTERS_PATH = '档案/人物图谱与伏笔时间线.md';

const CHAPTER_TEXT_CAP = 12_000;
const VOLUME_BATCH_SIZE = 40;
const VOLUME_SPLIT_THRESHOLD = 100;
const MAX_SYNTHESIS_CHARS = 42_000;
const CHAPTER_SYS_PROMPT = '你是严谨的文学与长文知识库建档助手。请忠实原文提炼结构化章节梗概（220~380字），严格包含四节：\n- 时间地点：\n- 出场人物：\n- 关键事件：\n- 伏笔线索：\n只输出精炼正文，禁止寒暄、推测或编造未出现情节。';
const VOLUME_SYS_PROMPT = '你是长篇文献分卷总编。请将多章梗概压缩汇总为本卷核心脉络（600~900字），保留章号范围、主线推进、核心人物变化与待回收伏笔。只输出 Markdown 正文。';
const OVERVIEW_SYS_PROMPT = '你是长篇知识库总编。请基于全部章节/分卷梗概生成「分卷与分章梗概」Markdown（约 50:1 精炼压缩），包含：1) 全书主线总览；2) 分卷阶段脉络；3) 精简分章索引表（章号、标题、核心推进）。忠实原文，绝不编造。';
const CHARACTERS_SYS_PROMPT = '你是长篇知识库档案师。请基于全部章节/分卷梗概生成「人物图谱与伏笔时间线」Markdown，包含：1) 核心人物卡（身份、立场、关键转折、关键章号）；2) 人物关系脉络；3) 伏笔与悬念时间线（埋设章号、线索内容、当前状态）。忠实原文，绝不编造。';

const activeRuns = new Map();
const clampConcurrency = raw => Math.max(1, Math.min(6, Math.round(Number(raw) || 5)));
const emptyProgress = (folderId, total = 0) => ({
  version: 1, folderId, status: 'idle', total, done: 0, failed: 0,
  chapters: {}, overviewDone: false, charactersDone: false, updatedAtMs: 0
});

function countProgress(progress, totalChapters) {
  let done = 0;
  let failed = 0;
  for (const rec of Object.values(progress.chapters || {})) {
    if (rec?.status === 'done') done++;
    else if (rec?.status === 'failed') failed++;
  }
  progress.total = totalChapters;
  progress.done = done;
  progress.failed = failed;
  return { done, failed };
}

function snapshotState(folderId, run) {
  const r = run || {};
  return {
    folderId: r.folderId || String(folderId || ''),
    status: r.status || 'idle',
    total: r.total || 0,
    done: r.done || 0,
    failed: r.failed || 0,
    paused: Boolean(r.paused),
    stage: r.stage || 'idle',
    modelUsed: r.modelUsed || '',
    lightModelSwitched: Boolean(r.lightModelSwitched),
    updatedAtMs: r.updatedAtMs || 0
  };
}

export function getKbSummarizeState(folderId) {
  const id = String(folderId || '').trim();
  return snapshotState(id, activeRuns.get(id));
}

export function pauseKbSummarize(folderId) {
  const run = activeRuns.get(String(folderId || '').trim());
  if (!run) return false;
  run.paused = true;
  run.status = 'paused';
  run.updatedAtMs = Date.now();
  try { run.controller?.abort(); } catch {}
  return true;
}

async function readFullKbText(folderId, path, maxChars, clientOpts) {
  let offset = 0;
  let acc = '';
  while (acc.length < maxChars) {
    const res = await readKbFileRange({ folderId, path, offset, limit: Math.min(8000, maxChars - acc.length) }, clientOpts);
    if (!res?.ok) return { ok: false, error: res?.error || `读取失败：${path}` };
    acc += String(res.content || '');
    if (!res.hasMore || res.nextOffset <= offset) break;
    offset = res.nextOffset;
  }
  return { ok: true, content: acc };
}

export async function loadKbProgress(folderId, opts = {}) {
  const id = String(folderId || '').trim();
  const base = emptyProgress(id, 0);
  if (!id) return base;
  const res = await readFullKbText(id, KB_PROGRESS_PATH, 512_000, opts);
  if (!res.ok || !res.content.trim()) return base;
  try {
    const parsed = JSON.parse(res.content);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base, ...parsed, folderId: id,
      chapters: parsed.chapters && typeof parsed.chapters === 'object' ? parsed.chapters : {}
    };
  } catch {
    return base;
  }
}

async function persistProgress(folderId, progress, clientOpts) {
  progress.updatedAtMs = Date.now();
  await writeKbFile({ folderId, path: KB_PROGRESS_PATH, content: JSON.stringify(progress, null, 2) }, clientOpts);
}

async function callFlashLlm(resolved, messages, { maxTokens = 700, signal = null, fetchImpl = globalThis.fetch } = {}) {
  const text = await requestLlmCompletion({
    settings: resolved.settings,
    provider: resolved.provider,
    messages,
    body: {
      __qibanBackground: true,
      __qibanDiagKind: 'kb_summary',
      stream: false,
      temperature: 0.25,
      max_tokens: maxTokens
    },
    reasoningEffort: 'disabled',
    signal,
    fetchImpl
  });
  return String(text || '').trim();
}

async function runPool(items, concurrency, shouldStop, worker) {
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (!shouldStop()) {
      const idx = cursor++;
      if (idx >= items.length) break;
      await worker(items[idx], idx);
    }
  }));
}

async function synthesizeArchives({ folderId, folderName, chapters, progress, resolved, concurrency, shouldStop, signal, fetchImpl, clientOpts }) {
  const sorted = chapters.map(ch => ({
    index: ch.index, title: ch.title || ch.name, summary: String(progress.chapters[String(ch.index)]?.summary || '').trim()
  }));
  const totalChars = sorted.reduce((acc, s) => acc + s.summary.length + 24, 0);
  let sourceText = '';

  if (sorted.length > VOLUME_SPLIT_THRESHOLD || totalChars > MAX_SYNTHESIS_CHARS) {
    const batches = [];
    for (let i = 0; i < sorted.length; i += VOLUME_BATCH_SIZE) batches.push(sorted.slice(i, i + VOLUME_BATCH_SIZE));
    const digests = new Array(batches.length).fill('');
    await runPool(batches, Math.min(concurrency, 4), shouldStop, async (batch, bIdx) => {
      const body = batch.map(it => `【第${it.index}章 ${it.title}】\n${it.summary}`).join('\n\n').slice(0, MAX_SYNTHESIS_CHARS);
      digests[bIdx] = await callFlashLlm(resolved, [
        { role: 'system', content: VOLUME_SYS_PROMPT },
        { role: 'user', content: `作品：《${folderName}》第 ${batch[0].index}–${batch[batch.length - 1].index} 章梗概集合：\n\n${body}` }
      ], { maxTokens: 1000, signal, fetchImpl });
    });
    if (shouldStop()) return false;
    sourceText = digests.map((d, i) => `## 第${i + 1}卷（第${batches[i][0].index}–${batches[i][batches[i].length - 1].index}章）\n${d}`).join('\n\n');
  } else {
    sourceText = sorted.map(it => `### 第${it.index}章 ${it.title}\n${it.summary}`).join('\n\n');
  }

  const bounded = sourceText.slice(0, MAX_SYNTHESIS_CHARS);
  const [overviewMd, charactersMd] = await Promise.all([
    callFlashLlm(resolved, [
      { role: 'system', content: OVERVIEW_SYS_PROMPT },
      { role: 'user', content: `作品：《${folderName}》（共 ${sorted.length} 章）\n\n${bounded}` }
    ], { maxTokens: 1800, signal, fetchImpl }),
    callFlashLlm(resolved, [
      { role: 'system', content: CHARACTERS_SYS_PROMPT },
      { role: 'user', content: `作品：《${folderName}》（共 ${sorted.length} 章）\n\n${bounded}` }
    ], { maxTokens: 1800, signal, fetchImpl })
  ]);
  if (shouldStop()) return false;

  await writeKbFile({ folderId, path: KB_OVERVIEW_PATH, content: `# 《${folderName}》分卷与分章梗概\n\n${overviewMd || '（暂无梗概内容）'}\n` }, clientOpts);
  await writeKbFile({ folderId, path: KB_CHARACTERS_PATH, content: `# 《${folderName}》人物图谱与伏笔时间线\n\n${charactersMd || '（暂无人物图谱内容）'}\n` }, clientOpts);
  progress.overviewDone = true;
  progress.charactersDone = true;
  return true;
}

export async function summarizeKbFolder(folderId, opts = {}) {
  const id = String(folderId || '').trim();
  if (!id) return { ok: false, error: '缺少 folderId。' };
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const clientOpts = { fetchImpl, nativeAvailable: opts.nativeAvailable };
  const treeRes = await getKbFolderTree({ folderId: id }, clientOpts);
  if (!treeRes?.ok) return { ok: false, error: treeRes?.error || '无法读取知识库目录树。' };
  const rawChapters = Array.isArray(treeRes.groups?.chapters) ? treeRes.groups.chapters : [];
  if (!rawChapters.length) return { ok: false, error: '该文件夹下暂无可建档的原著分章。' };
  const chapters = rawChapters.map((ch, i) => ({ ...ch, index: Number(ch.chapterIndex || ch.index) || (i + 1) }));

  const concurrency = clampConcurrency(opts.concurrency);
  const storage = opts.storage ?? globalThis.localStorage;
  const resolved = resolveBackgroundLightProvider(opts.settings || getSettings(storage), {
    provider: opts.provider || null, lightModel: opts.lightModel || '', useLightModel: opts.useLightModel !== false,
    advancedSettings: opts.advancedSettings || null, storage
  });
  const progress = await loadKbProgress(id, clientOpts);
  countProgress(progress, chapters.length);

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (opts.signal?.aborted) controller.abort();
  else opts.signal?.addEventListener?.('abort', onExternalAbort, { once: true });

  const run = {
    folderId: id, status: 'running', total: chapters.length, done: progress.done, failed: progress.failed,
    paused: false, stage: 'chapters', modelUsed: resolved.model || '', lightModelSwitched: Boolean(resolved.switched),
    controller, updatedAtMs: Date.now()
  };
  activeRuns.set(id, run);
  const shouldStop = () => run.paused || controller.signal.aborted;
  const emit = () => opts.onProgress?.(snapshotState(id, run));
  const finishPaused = async () => {
    run.status = 'paused';
    run.paused = true;
    progress.status = 'paused';
    await persistProgress(id, progress, clientOpts);
    emit();
    return { ok: true, status: 'paused', ...snapshotState(id, run) };
  };
  const pending = chapters.filter(ch => (opts.retryFailedOnly ? progress.chapters[String(ch.index)]?.status === 'failed' : progress.chapters[String(ch.index)]?.status !== 'done'));

  let batchDone = 0;
  try {
    progress.status = 'running';
    emit();
    await runPool(pending, concurrency, shouldStop, async ch => {
      if (shouldStop()) return;
      try {
        const readRes = await readFullKbText(id, ch.path, CHAPTER_TEXT_CAP, { ...clientOpts, signal: controller.signal });
        if (!readRes.ok) throw new Error(readRes.error);
        const title = ch.title || ch.name;
        const summary = await callFlashLlm(resolved, [
          { role: 'system', content: CHAPTER_SYS_PROMPT },
          { role: 'user', content: `章节：第${ch.index}章 ${title}\n\n${readRes.content}` }
        ], { maxTokens: 700, signal: controller.signal, fetchImpl });
        if (!summary) throw new Error('模型返回空梗概');
        progress.chapters[String(ch.index)] = { index: ch.index, title, path: ch.path, status: 'done', summary, updatedAtMs: Date.now() };
      } catch (err) {
        if (shouldStop() || err?.name === 'AbortError') return;
        progress.chapters[String(ch.index)] = {
          index: ch.index, title: ch.title || ch.name, path: ch.path, status: 'failed',
          error: String(err?.message || err).slice(0, 200), updatedAtMs: Date.now()
        };
      }
      const counts = countProgress(progress, chapters.length);
      run.done = counts.done;
      run.failed = counts.failed;
      run.updatedAtMs = Date.now();
      batchDone++;
      if (batchDone % concurrency === 0) await persistProgress(id, progress, clientOpts);
      emit();
    });

    const counts = countProgress(progress, chapters.length);
    run.done = counts.done;
    run.failed = counts.failed;
    if (shouldStop()) return await finishPaused();

    if (counts.done === chapters.length && counts.failed === 0 && (!progress.overviewDone || !progress.charactersDone || opts.forceSynthesis)) {
      run.stage = 'synthesis';
      emit();
      const ok = await synthesizeArchives({
        folderId: id, folderName: treeRes.folder?.name || id, chapters, progress, resolved, concurrency,
        shouldStop, signal: controller.signal, fetchImpl, clientOpts
      });
      if (!ok || shouldStop()) return await finishPaused();
    }

    const finalStatus = counts.failed > 0 || counts.done < chapters.length ? 'partial' : 'completed';
    run.status = finalStatus;
    run.stage = 'done';
    progress.status = finalStatus;
    await persistProgress(id, progress, clientOpts);
    emit();
    return { ok: true, status: finalStatus, overviewPath: KB_OVERVIEW_PATH, charactersPath: KB_CHARACTERS_PATH, ...snapshotState(id, run) };
  } finally {
    opts.signal?.removeEventListener?.('abort', onExternalAbort);
  }
}
