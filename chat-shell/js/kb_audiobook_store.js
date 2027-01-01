/* Zero-DOM persistence store, sleep timer helpers & chapter turn waiter for KB audiobook. */

export const KB_AUDIOBOOK_PROGRESS_KEY = 'qiban_kb_audiobook_progress_v1';
export const SLEEP_TIMER_MODES = Object.freeze(['off', '15', '30', '60', 'end_of_chapter']);

const MAX_BOOKS = 50;
const MAX_CHAPTER_READ_CHARS = 64_000;
const PAGE_READ_CHARS = 8_000;
let audiobookPlaybackActive = false;

export function setAudiobookPlaybackActive(playing) {
  audiobookPlaybackActive = Boolean(playing);
  if (globalThis.window) globalThis.window.QibanAudiobookActive = audiobookPlaybackActive;
}

export function isAudiobookPlaybackActive() {
  return audiobookPlaybackActive;
}
const SLEEP_MS = Object.freeze({
  off: 0,
  15: 900_000,
  30: 1_800_000,
  60: 3_600_000,
  end_of_chapter: 0
});

export function normalizeSleepTimerMode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return SLEEP_TIMER_MODES.includes(s) ? s : 'off';
}

export function sleepModeDurationMs(mode) {
  return SLEEP_MS[normalizeSleepTimerMode(mode)] || 0;
}

export function formatSleepCountdown(remainingMs) {
  const sec = Math.max(0, Math.ceil((Number(remainingMs) || 0) / 1000));
  if (sec <= 0) return '';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function defaultStore() {
  return { version: 1, autoContinue: true, books: {} };
}

function normBookRecord(folderId, raw) {
  const id = String(folderId || raw?.folderId || '').trim();
  const path = String(raw?.lastChapterPath || raw?.path || '').trim();
  if (!id || !path) return null;
  const idx = Math.max(1, Math.round(Number(raw?.lastChapterIndex ?? raw?.chapterIndex) || 1));
  return {
    folderId: id,
    bookTitle: String(raw?.bookTitle || '').trim().slice(0, 120),
    lastChapterPath: path,
    lastChapterIndex: idx,
    lastChapterTitle: String(raw?.lastChapterTitle || raw?.title || `第${idx}章`).trim().slice(0, 160),
    updatedAt: Number(raw?.updatedAt) || Date.now()
  };
}

export function loadAudiobookProgressStore(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage?.getItem?.(KB_AUDIOBOOK_PROGRESS_KEY) || '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultStore();
    const books = {};
    const src = raw.books && typeof raw.books === 'object' ? raw.books : {};
    for (const [k, v] of Object.entries(src)) {
      const clean = normBookRecord(k, v);
      if (clean) books[clean.folderId] = clean;
    }
    return { version: 1, autoContinue: raw.autoContinue !== false, books };
  } catch {
    return defaultStore();
  }
}

export function saveAudiobookProgressStore(store, storage = globalThis.localStorage) {
  const books = {};
  const entries = Object.values(store?.books || {})
    .map(r => normBookRecord(r?.folderId, r))
    .filter(Boolean)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_BOOKS);
  for (const item of entries) books[item.folderId] = item;
  const payload = { version: 1, autoContinue: store?.autoContinue !== false, books };
  try {
    storage?.setItem?.(KB_AUDIOBOOK_PROGRESS_KEY, JSON.stringify(payload));
  } catch {}
  return payload;
}

export function getBookAudiobookProgress(folderId, storage = globalThis.localStorage) {
  const id = String(folderId || '').trim();
  if (!id) return null;
  return loadAudiobookProgressStore(storage).books[id] || null;
}

export function saveBookAudiobookProgress(folderId, entry, storage = globalThis.localStorage) {
  const id = String(folderId || '').trim();
  const clean = normBookRecord(id, entry);
  if (!clean) return null;
  const store = loadAudiobookProgressStore(storage);
  store.books[id] = { ...clean, updatedAt: Number(entry?.updatedAt) || Date.now() };
  saveAudiobookProgressStore(store, storage);
  return store.books[id];
}

export function deleteBookAudiobookProgress(folderId, storage = globalThis.localStorage) {
  const id = String(folderId || '').trim();
  if (!id) return false;
  const store = loadAudiobookProgressStore(storage);
  if (!Object.hasOwn(store.books, id)) return false;
  delete store.books[id];
  saveAudiobookProgressStore(store, storage);
  return true;
}

export function getAudiobookAutoContinue(storage = globalThis.localStorage) {
  return loadAudiobookProgressStore(storage).autoContinue !== false;
}

export function setAudiobookAutoContinue(enabled, storage = globalThis.localStorage) {
  const store = loadAudiobookProgressStore(storage);
  store.autoContinue = Boolean(enabled);
  saveAudiobookProgressStore(store, storage);
  return store.autoContinue;
}

export function normalizeAudiobookChapters(list = []) {
  return (Array.isArray(list) ? list : [])
    .filter(c => c && String(c.path || '').startsWith('原著分章/'))
    .map((c, i) => ({
      chapterIndex: Math.max(1, Math.round(Number(c.chapterIndex ?? c.index) || (i + 1))),
      path: String(c.path),
      title: String(c.title || c.name || `第${i + 1}章`).trim()
    }))
    .sort((a, b) => (a.chapterIndex - b.chapterIndex) || a.path.localeCompare(b.path));
}

export async function readFullAudiobookChapter(readKbFileRange, folderId, path, chapterIndex) {
  let offset = 0;
  let acc = '';
  while (acc.length < MAX_CHAPTER_READ_CHARS) {
    const res = await readKbFileRange({
      folderId,
      path,
      chapterIndex,
      offset,
      limit: Math.min(PAGE_READ_CHARS, MAX_CHAPTER_READ_CHARS - acc.length)
    });
    if (!res?.ok) return { ok: false, error: res?.error || '读取章节失败' };
    acc += String(res.content || '');
    if (!res.hasMore || res.nextOffset <= offset) break;
    offset = res.nextOffset;
  }
  return { ok: true, content: acc };
}

export function createTurnOutcomeWaiter(onEventHook) {
  const seen = new Map();
  let waitingTurnId = '';
  let resolver = null;
  const resolveIf = payload => {
    const fn = resolver;
    resolver = null;
    waitingTurnId = '';
    fn?.(payload);
  };
  const unsub = onEventHook(ev => {
    if (!ev || ev.type !== 'streamingTts') return;
    const kind = String(ev.event || '');
    if (!['turnFinished', 'interrupted', 'error'].includes(kind)) return;
    const tid = String(ev.turnId || '');
    const out = kind === 'turnFinished'
      ? { status: 'finished', naturalEnd: true }
      : { status: kind === 'error' ? 'error' : 'interrupted', naturalEnd: false, reason: ev.reason || ev.message || kind };
    if (waitingTurnId && (tid === waitingTurnId || (!tid && kind === 'interrupted'))) {
      resolveIf(out);
    } else if (tid) {
      if (seen.size >= 64) {
        const oldest = seen.keys().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
      seen.set(tid, out);
    }
  });
  return {
    awaitTurn(turnId) {
      if (seen.has(turnId)) {
        const hit = seen.get(turnId);
        seen.delete(turnId);
        unsub();
        return Promise.resolve(hit);
      }
      waitingTurnId = turnId;
      return new Promise(resolve => {
        resolver = resolve;
      }).finally(unsub);
    },
    abort() {
      unsub();
      resolveIf({ status: 'stopped', naturalEnd: false });
    }
  };
}
