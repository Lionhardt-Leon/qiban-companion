/* Lane-B batched sliding-pool Flash KB summarizer with 429 backoff, checkpoint resume & synthesis (zero DOM). */

import { getKbFolderTree, readKbFileRange, writeKbFile } from './assistant_kb_client.js';
import {
  KB_BATCH_SYS_PROMPT, KB_CHAPTER_TEXT_CAP, KB_CHARACTERS_SYS_PROMPT, KB_OVERVIEW_SYS_PROMPT,
  KB_SINGLE_SYS_PROMPT, KB_VOLUME_SYS_PROMPT, clampKbConcurrency, countKbProgress,
  createKbChannelDispatcher, emptyKbProgress, formatBatchUserMessage, formatKbEtaText,
  packChapterBatches, parseBatchSummaries, resolveKbLaneChannels, snapshotKbState
} from './assistant_kb_batch.js';
import { getSettings, resolveBackgroundLightProvider } from './settings.js';

export const KB_PROGRESS_PATH = '索引/.progress.json';
export const KB_OVERVIEW_PATH = '索引/分卷与分章梗概.md';
export const KB_CHARACTERS_PATH = '档案/人物图谱与伏笔时间线.md';

const VOLUME_BATCH_SIZE = 40;
const VOLUME_SPLIT_THRESHOLD = 100;
const MAX_SYNTHESIS_CHARS = 42_000;
const activeRuns = new Map();

export function getKbSummarizeState(folderId) {
  const id = String(folderId || '').trim();
  return snapshotKbState(id, activeRuns.get(id));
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
  const base = emptyKbProgress(id, 0);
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

async function runSlidingPool(items, concurrency, shouldStop, worker) {
  let cursor = 0;
  const slots = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: slots }, async () => {
    while (!shouldStop()) {
      const idx = cursor++;
      if (idx >= items.length) break;
      await worker(items[idx], idx);
    }
  }));
}

async function synthesizeArchives({ folderId, folderName, chapters, progress, callFlash, concurrency, shouldStop, signal, fetchImpl, clientOpts }) {
  const sorted = chapters.map(ch => ({
    index: ch.index, title: ch.title || ch.name, summary: String(progress.chapters[String(ch.index)]?.summary || '').trim()
  }));
  const totalChars = sorted.reduce((acc, s) => acc + s.summary.length + 24, 0);
  let sourceText = '';
  if (sorted.length > VOLUME_SPLIT_THRESHOLD || totalChars > MAX_SYNTHESIS_CHARS) {
    const batches = [];
    for (let i = 0; i < sorted.length; i += VOLUME_BATCH_SIZE) batches.push(sorted.slice(i, i + VOLUME_BATCH_SIZE));
    const digests = new Array(batches.length).fill('');
    await runSlidingPool(batches, Math.min(concurrency, 6), shouldStop, async (batch, bIdx) => {
      const body = batch.map(it => `【第${it.index}章 ${it.title}】\n${it.summary}`).join('\n\n').slice(0, MAX_SYNTHESIS_CHARS);
      digests[bIdx] = await callFlash([
        { role: 'system', content: KB_VOLUME_SYS_PROMPT },
        { role: 'user', content: `作品：《${folderName}》第 ${batch[0].index}–${batch[batch.length - 1].index} 章索引集合：\n\n${body}` }
      ], { maxTokens: 1000, signal, fetchImpl });
    });
    if (shouldStop()) return false;
    sourceText = digests.map((d, i) => `## 第${i + 1}卷（第${batches[i][0].index}–${batches[i][batches[i].length - 1].index}章）\n${d}`).join('\n\n');
  } else {
    sourceText = sorted.map(it => `### 第${it.index}章 ${it.title}\n${it.summary}`).join('\n\n');
  }
  const bounded = sourceText.slice(0, MAX_SYNTHESIS_CHARS);
  const [overviewMd, charactersMd] = await Promise.all([
    callFlash([{ role: 'system', content: KB_OVERVIEW_SYS_PROMPT }, { role: 'user', content: `作品：《${folderName}》（共 ${sorted.length} 章）\n\n${bounded}` }], { maxTokens: 1800, signal, fetchImpl }),
    callFlash([{ role: 'system', content: KB_CHARACTERS_SYS_PROMPT }, { role: 'user', content: `作品：《${folderName}》（共 ${sorted.length} 章）\n\n${bounded}` }], { maxTokens: 1800, signal, fetchImpl })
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
  const folderName = treeRes.folder?.name || id;
  const concurrency = clampKbConcurrency(opts.concurrency);
  const storage = opts.storage ?? globalThis.localStorage;
  const resolved = resolveBackgroundLightProvider(opts.settings || getSettings(storage), {
    provider: opts.provider || null, lightModel: opts.lightModel || '', useLightModel: opts.useLightModel !== false,
    advancedSettings: opts.advancedSettings || null, storage
  });
  const lane = resolveKbLaneChannels(resolved, storage, opts);
  const callFlash = createKbChannelDispatcher(lane.channels, Number.isFinite(Number(opts.retryBaseMs)) ? Number(opts.retryBaseMs) : 450);
  const progress = await loadKbProgress(id, clientOpts);
  countKbProgress(progress, chapters.length);
  const initialDone = progress.done;
  const startedAtMs = Date.now();
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (opts.signal?.aborted) controller.abort();
  else opts.signal?.addEventListener?.('abort', onExternalAbort, { once: true });

  const pending = chapters.filter(ch => (opts.retryFailedOnly ? progress.chapters[String(ch.index)]?.status === 'failed' : progress.chapters[String(ch.index)]?.status !== 'done'));
  const batches = packChapterBatches(pending, opts);
  const run = {
    folderId: id, status: 'running', total: chapters.length, done: progress.done, failed: progress.failed,
    paused: false, stage: 'chapters', modelUsed: lane.modelUsed, lightModelSwitched: lane.switched,
    etaMs: null, etaShort: '', etaText: `已建档 ${progress.done} / ${chapters.length} 章`,
    batchCount: batches.length, completedBatches: 0, controller, updatedAtMs: Date.now()
  };
  activeRuns.set(id, run);
  const shouldStop = () => run.paused || controller.signal.aborted;
  const emit = () => opts.onProgress?.(snapshotKbState(id, run));
  let persistChain = Promise.resolve();
  const enqueuePersist = () => {
    progress.updatedAtMs = Date.now();
    const payload = JSON.stringify(progress, null, 2);
    persistChain = persistChain.then(() => writeKbFile({ folderId: id, path: KB_PROGRESS_PATH, content: payload }, clientOpts)).catch(() => {});
    return persistChain;
  };
  const recordChapter = (ch, summary, err = null) => {
    progress.chapters[String(ch.index)] = err
      ? { index: ch.index, title: ch.title || ch.name, path: ch.path, status: 'failed', error: String(err?.message || err).slice(0, 200), updatedAtMs: Date.now() }
      : { index: ch.index, title: ch.title || ch.name, path: ch.path, status: 'done', summary, updatedAtMs: Date.now() };
  };
  const runSingleChapter = async ({ chapter, content }) => {
    if (shouldStop()) return;
    try {
      const sum = await callFlash([
        { role: 'system', content: KB_SINGLE_SYS_PROMPT },
        { role: 'user', content: `章节：第${chapter.index}章 ${chapter.title || chapter.name}\n\n${content}` }
      ], { maxTokens: 320, signal: controller.signal, fetchImpl });
      if (!sum) throw new Error('模型返回空索引');
      recordChapter(chapter, sum);
    } catch (err) {
      if (shouldStop() || err?.name === 'AbortError') return;
      recordChapter(chapter, '', err);
    }
  };
  const finishPaused = async () => {
    run.status = 'paused';
    run.paused = true;
    progress.status = 'paused';
    await enqueuePersist();
    emit();
    return { ok: true, status: 'paused', ...snapshotKbState(id, run) };
  };

  try {
    progress.status = 'running';
    emit();
    await runSlidingPool(batches, concurrency, shouldStop, async batch => {
      if (shouldStop()) return;
      const loaded = await Promise.all(batch.map(async ch => ({
        chapter: ch,
        res: await readFullKbText(id, ch.path, KB_CHAPTER_TEXT_CAP, { ...clientOpts, signal: controller.signal })
      })));
      if (shouldStop()) return;
      const valid = [];
      for (const item of loaded) {
        if (item.res.ok) valid.push({ chapter: item.chapter, content: item.res.content });
        else recordChapter(item.chapter, '', new Error(item.res.error));
      }
      if (valid.length === 1) {
        await runSingleChapter(valid[0]);
      } else if (valid.length > 1) {
        let missing = valid;
        try {
          const raw = await callFlash([
            { role: 'system', content: KB_BATCH_SYS_PROMPT },
            { role: 'user', content: formatBatchUserMessage(folderName, valid, opts) }
          ], { maxTokens: Math.min(2200, Math.max(480, valid.length * 220)), signal: controller.signal, fetchImpl });
          const parsed = parseBatchSummaries(raw, valid);
          for (const it of valid) {
            const sum = parsed.matched.get(Number(it.chapter.index));
            if (sum) recordChapter(it.chapter, sum);
          }
          missing = parsed.missing;
        } catch (err) {
          if (shouldStop() || err?.name === 'AbortError') return;
        }
        for (const miss of missing) {
          if (shouldStop()) break;
          await runSingleChapter(miss);
        }
      }
      const counts = countKbProgress(progress, chapters.length);
      run.done = counts.done;
      run.failed = counts.failed;
      run.completedBatches += 1;
      run.updatedAtMs = Date.now();
      Object.assign(run, formatKbEtaText(counts.done, chapters.length, startedAtMs, initialDone));
      await enqueuePersist();
      emit();
    });

    const counts = countKbProgress(progress, chapters.length);
    run.done = counts.done;
    run.failed = counts.failed;
    if (shouldStop()) return await finishPaused();
    if (counts.done === chapters.length && counts.failed === 0 && (!progress.overviewDone || !progress.charactersDone || opts.forceSynthesis)) {
      run.stage = 'synthesis';
      emit();
      const ok = await synthesizeArchives({
        folderId: id, folderName, chapters, progress, callFlash, concurrency,
        shouldStop, signal: controller.signal, fetchImpl, clientOpts
      });
      if (!ok || shouldStop()) return await finishPaused();
    }
    const finalStatus = counts.failed > 0 || counts.done < chapters.length ? 'partial' : 'completed';
    run.status = finalStatus;
    run.stage = 'done';
    progress.status = finalStatus;
    await enqueuePersist();
    emit();
    return { ok: true, status: finalStatus, overviewPath: KB_OVERVIEW_PATH, charactersPath: KB_CHARACTERS_PATH, ...snapshotKbState(id, run) };
  } finally {
    opts.signal?.removeEventListener?.('abort', onExternalAbort);
  }
}
