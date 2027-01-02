/* Pure chapter bin-packing, anchor parsing, ETA, progress & Lane-B multi-key helpers for KB indexing (zero DOM). */

import {
  buildGroupChannelPool,
  buildSettingsForChannel,
  loadGroupPoolConfig
} from '../adapter/roundtable-pool.js';
import { requestLlmCompletion } from './llm_request.js';

export const KB_BATCH_TARGET_CHARS = 27_000;
export const KB_BATCH_MAX_CHAPTERS = 8;
export const KB_SINGLE_CHAPTER_ISOLATE_CHARS = 24_000;
export const KB_CHAPTER_TEXT_CAP = 26_000;
export const KB_DEFAULT_CONCURRENCY = 10;
export const KB_MAX_CONCURRENCY = 12;
const MAX_RETRY_ATTEMPTS = 3;

export const KB_BATCH_SYS_PROMPT = '你是高速知识库索引路标建档员。用户将一次给出多章原文，请严格按输入章号顺序为每一章输出一条精简「索引路标」（每章限 80~120 字，绝不写剧情复述，原著已在本地随时可查）。\n'
  + '必须严格使用以下锚点格式（每章一段，不可遗漏任何章节）：\n'
  + '### [CH:0001]\n'
  + '人物：…｜事件：…｜地点：…｜伏笔：…\n'
  + '只输出锚点与索引路标，禁止寒暄、解释或编造未出现内容。';

export const KB_SINGLE_SYS_PROMPT = '你是高速知识库索引路标建档员。请为本章输出精简「索引路标」（严格限 80~120 字，仅提炼核心人物、关键事件、地点转场与伏笔关键词，不写冗余剧情复述）：\n'
  + '人物：…｜事件：…｜地点：…｜伏笔：…\n'
  + '只输出索引正文，禁止寒暄或编造。';

export const KB_VOLUME_SYS_PROMPT = '你是长篇文献分卷总编。请将多章索引路标压缩汇总为本卷核心脉络（600~900字），保留章号范围、主线推进、核心人物变化与待回收伏笔。只输出 Markdown 正文。';
export const KB_OVERVIEW_SYS_PROMPT = '你是长篇知识库总编。请基于全部章节/分卷梗概生成「分卷与分章梗概」Markdown（约 50:1 精炼压缩），包含：1) 全书主线总览；2) 分卷阶段脉络；3) 精简分章索引表（章号、标题、核心推进）。忠实原文，绝不编造。';
export const KB_CHARACTERS_SYS_PROMPT = '你是长篇知识库档案师。请基于全部章节/分卷梗概生成「人物图谱与伏笔时间线」Markdown，包含：1) 核心人物卡（身份、立场、关键转折、关键章号）；2) 人物关系脉络；3) 伏笔与悬念时间线（埋设章号、线索内容、当前状态）。忠实原文，绝不编造。';

export const clampKbConcurrency = raw => Math.max(1, Math.min(KB_MAX_CONCURRENCY, Math.round(Number(raw) || KB_DEFAULT_CONCURRENCY)));
export const formatChapterAnchor = index => String(Math.max(0, Math.round(Number(index) || 0))).padStart(4, '0');

export const emptyKbProgress = (folderId, total = 0) => ({
  version: 1, folderId, status: 'idle', total, done: 0, failed: 0,
  chapters: {}, overviewDone: false, charactersDone: false, updatedAtMs: 0
});

export function countKbProgress(progress, totalChapters) {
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

export function snapshotKbState(folderId, run) {
  const r = run || {};
  return {
    folderId: r.folderId || String(folderId || ''),
    hasRun: Boolean(run),
    status: r.status || 'idle',
    total: r.total || 0,
    done: r.done || 0,
    failed: r.failed || 0,
    paused: Boolean(r.paused),
    stage: r.stage || 'idle',
    modelUsed: r.modelUsed || '',
    lightModelSwitched: Boolean(r.lightModelSwitched),
    etaMs: r.etaMs ?? null,
    etaShort: r.etaShort || '',
    etaText: r.etaText || '',
    batchCount: r.batchCount || 0,
    completedBatches: r.completedBatches || 0,
    updatedAtMs: r.updatedAtMs || 0
  };
}

export function packChapterBatches(chapters = [], opts = {}) {
  const targetChars = Math.max(4000, Math.round(Number(opts.batchTargetChars) || KB_BATCH_TARGET_CHARS));
  const maxChapters = Math.max(1, Math.min(12, Math.round(Number(opts.maxChaptersPerBatch) || KB_BATCH_MAX_CHAPTERS)));
  const isolateChars = Math.max(4000, Math.round(Number(opts.isolateThresholdChars) || KB_SINGLE_CHAPTER_ISOLATE_CHARS));
  const batches = [];
  let current = [];
  let currentChars = 0;
  const flush = () => {
    if (!current.length) return;
    batches.push(current);
    current = [];
    currentChars = 0;
  };
  for (const ch of chapters) {
    const est = Math.max(1, Number(ch?.charCount || ch?.chars || 0) || 3500);
    if (est > isolateChars) {
      flush();
      batches.push([ch]);
      continue;
    }
    if (current.length >= maxChapters || (current.length > 0 && currentChars + est > targetChars)) flush();
    current.push(ch);
    currentChars += est;
  }
  flush();
  return batches;
}

export function formatBatchUserMessage(folderName, loadedItems = [], opts = {}) {
  const maxTotal = Math.max(8000, Math.round(Number(opts.batchTargetChars) || KB_BATCH_TARGET_CHARS) + 4000);
  const perCap = loadedItems.length > 1 ? Math.max(2400, Math.floor(maxTotal / loadedItems.length)) : KB_CHAPTER_TEXT_CAP;
  const header = `作品：《${folderName}》（本批共 ${loadedItems.length} 章，请严格输出对应 ### [CH:XXXX] 索引路标）：`;
  const sections = loadedItems.map(({ chapter, content }) => {
    const tag = formatChapterAnchor(chapter.index);
    const title = chapter.title || chapter.name || `第${chapter.index}章`;
    return `### [CH:${tag}] 第${chapter.index}章 ${title}\n${String(content || '').trim().slice(0, perCap)}`;
  });
  return `${header}\n\n${sections.join('\n\n')}`;
}

function extractAnchorSlices(text, regex, expectedSet) {
  const hits = [];
  let m;
  regex.lastIndex = 0;
  while ((m = regex.exec(text)) !== null) {
    const idx = Number(m[1]);
    if (expectedSet.has(idx)) hits.push({ idx, start: m.index, bodyStart: m.index + m[0].length });
  }
  const map = new Map();
  for (let i = 0; i < hits.length; i++) {
    const cur = hits[i];
    const end = i + 1 < hits.length ? hits[i + 1].start : text.length;
    const cleaned = text.slice(cur.bodyStart, end).replace(/^\s*[:：\-—]+\s*/, '').trim();
    if (cleaned.length >= 6 && !map.has(cur.idx)) map.set(cur.idx, cleaned.slice(0, 420));
  }
  return map;
}

export function parseBatchSummaries(rawText = '', expectedItems = []) {
  const text = String(rawText || '').replace(/\r\n?/g, '\n').trim();
  const expectedSet = new Set(expectedItems.map(it => Number(it.chapter.index)));
  let matched = new Map();
  if (text && expectedSet.size) {
    matched = extractAnchorSlices(text, /^#{0,4}\s*\[?\s*CH\s*[:：#-]?\s*0*(\d+)\s*\]?[^\n]*/gmi, expectedSet);
    if (matched.size < expectedSet.size) {
      const secondary = extractAnchorSlices(text, /^(?:#{1,4}\s*)?第\s*0*(\d+)\s*章[^\n]*/gm, expectedSet);
      for (const [k, v] of secondary.entries()) if (!matched.has(k)) matched.set(k, v);
    }
    if (matched.size === 0 && expectedItems.length === 1 && text.length >= 6) {
      matched.set(Number(expectedItems[0].chapter.index), text.slice(0, 420));
    }
  }
  return { matched, missing: expectedItems.filter(it => !matched.has(Number(it.chapter.index))) };
}

export function isRateLimitError(err) {
  if (!err) return false;
  if (Number(err.status) === 429) return true;
  return /\b429\b|rate[\s_-]*limit|too many requests/i.test(String(err.message || err));
}

function downgradeReasonerModel(model = '') {
  const m = String(model || '').trim();
  if (/deepseek[-_.]?v4[-_.]?(?:reasoner|r1)/i.test(m)) return 'deepseek-v4-flash';
  if (/deepseek[-_.]?(?:reasoner|r1)/i.test(m)) return 'deepseek-chat';
  return m;
}

export function resolveKbLaneChannels(resolved, storage = globalThis.localStorage, opts = {}) {
  const baseProvider = resolved?.provider || null;
  const origModel = String(resolved?.model || baseProvider?.model || resolved?.settings?.model || '').trim();
  const safeModel = opts.lightModel ? origModel : downgradeReasonerModel(origModel);
  const switched = Boolean(resolved?.switched || (safeModel && safeModel !== origModel));
  const primaryProvider = baseProvider && safeModel && safeModel !== baseProvider.model
    ? { ...baseProvider, model: safeModel }
    : baseProvider;
  const primarySettings = primaryProvider
    ? {
      ...(resolved?.settings || {}),
      model: safeModel || resolved?.settings?.model || '',
      chatProviders: (resolved?.settings?.chatProviders || []).map(p => (p.id === primaryProvider.id ? primaryProvider : p))
    }
    : (resolved?.settings || {});
  const fallbackEntry = { id: primaryProvider?.id || 'primary', provider: primaryProvider, settings: primarySettings };

  let pool = [];
  try {
    pool = buildGroupChannelPool(primarySettings, { ...loadGroupPoolConfig(storage), includeAllProviders: false });
  } catch {
    pool = [];
  }
  if (pool.length <= 1) return { channels: [fallbackEntry], modelUsed: safeModel, switched };

  const primaryHost = String(primaryProvider?.baseUrl || '').trim().replace(/\/+$/, '').toLowerCase();
  const channels = pool.map(ch => {
    const chModel = ch.baseUrl.toLowerCase() === primaryHost && safeModel ? safeModel : downgradeReasonerModel(ch.model || safeModel);
    const chSettings = buildSettingsForChannel(primarySettings, { ...ch, model: chModel });
    return { id: ch.id, provider: (chSettings.chatProviders || [])[0] || primaryProvider, settings: chSettings };
  });
  return { channels: channels.length ? channels : [fallbackEntry], modelUsed: safeModel, switched };
}

const waitMs = (ms, signal) => new Promise(resolve => {
  if (ms <= 0 || signal?.aborted) return resolve();
  const t = setTimeout(resolve, ms);
  signal?.addEventListener?.('abort', () => { clearTimeout(t); resolve(); }, { once: true });
});

export function createKbChannelDispatcher(channels, retryBaseMs = 450) {
  let cursor = 0;
  let throttleMs = 0;
  const cooldownUntil = new Map();
  const pickChannel = () => {
    const now = Date.now();
    for (let i = 0; i < channels.length; i++) {
      const ch = channels[(cursor + i) % channels.length];
      if ((cooldownUntil.get(ch.id) || 0) <= now) {
        cursor = (cursor + i + 1) % channels.length;
        return ch;
      }
    }
    const ch = channels[cursor % channels.length];
    cursor = (cursor + 1) % channels.length;
    return ch;
  };
  return async function callFlash(messages, { maxTokens = 700, signal = null, fetchImpl = globalThis.fetch } = {}) {
    let lastErr = null;
    for (let attempt = 0; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
      if (throttleMs > 0) await waitMs(throttleMs, signal);
      const ch = pickChannel();
      try {
        const text = await requestLlmCompletion({
          settings: ch.settings,
          provider: ch.provider,
          messages,
          body: {
            __qibanBackground: true, __qibanDiagKind: 'kb_summary',
            stream: false, temperature: 0.2, max_tokens: maxTokens
          },
          reasoningEffort: 'disabled',
          signal,
          fetchImpl
        });
        throttleMs = throttleMs > 20 ? Math.floor(throttleMs * 0.5) : 0;
        return String(text || '').trim();
      } catch (err) {
        if (signal?.aborted || err?.name === 'AbortError') throw err;
        lastErr = err;
        if (!isRateLimitError(err) || attempt >= MAX_RETRY_ATTEMPTS) throw err;
        const backoff = Math.round(retryBaseMs * (2 ** attempt) + Math.random() * Math.min(80, retryBaseMs * 0.25));
        cooldownUntil.set(ch.id, Date.now() + backoff * 2);
        throttleMs = Math.min(retryBaseMs * 4, Math.max(throttleMs * 2, Math.floor(retryBaseMs * 0.6)));
        await waitMs(backoff, signal);
      }
    }
    throw lastErr || new Error('模型请求失败');
  };
}

export function formatKbEtaText(done, total, startedAtMs, initialDone = 0, nowMs = Date.now()) {
  const safeDone = Math.max(0, Math.round(Number(done) || 0));
  const safeTotal = Math.max(safeDone, Math.round(Number(total) || 0));
  const completedDelta = Math.max(0, safeDone - Math.max(0, Math.round(Number(initialDone) || 0)));
  const remaining = Math.max(0, safeTotal - safeDone);
  const elapsedMs = Math.max(0, nowMs - (Number(startedAtMs) || nowMs));
  if (!remaining || !completedDelta || elapsedMs < 50) {
    return { etaMs: null, etaShort: '', etaText: `已建档 ${safeDone} / ${safeTotal} 章` };
  }
  const etaMs = Math.max(1000, Math.round((elapsedMs / completedDelta) * remaining));
  const totalSec = Math.ceil(etaMs / 1000);
  const etaShort = `预计剩余 ${Math.floor(totalSec / 60)} 分 ${totalSec % 60} 秒`;
  return { etaMs, etaShort, etaText: `已建档 ${safeDone} / ${safeTotal} 章（${etaShort}）` };
}
