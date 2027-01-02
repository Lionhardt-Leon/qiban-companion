/* Zero-DOM portable offline KB audiobook playback, auto-continue & sleep timer state machine. */

import {
  DEFAULT_MAX_CONSECUTIVE_RAPID_ENDS, RAPID_AUTO_CONTINUE_MS,
  formatSleepCountdown, getAudiobookAutoContinue, getBookAudiobookProgress,
  normalizeAudiobookChapters, normalizeSleepTimerMode, resolveChapterOutcomeDecision,
  saveBookAudiobookProgress, setAudiobookAutoContinue, sleepModeDurationMs
} from './kb_audiobook_store.js';
export * from './kb_audiobook_store.js';

const REMOTE_ACTIONS = new Set(['play', 'pause', 'togglePlayPause', 'next', 'previous', 'stop']);

export function createKbAudiobookController({
  storage = globalThis.localStorage,
  nowMs = () => Date.now(),
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = id => globalThis.clearTimeout(id),
  setIntervalFn = (fn, ms) => globalThis.setInterval(fn, ms),
  clearIntervalFn = id => globalThis.clearInterval(id),
  onStateChange = null, onCountdownTick = null, onRequestPlayChapter = null,
  onRequestStopTts = null, onUpdateNowPlaying = null, onClearNowPlaying = null,
  rapidEndThresholdMs = RAPID_AUTO_CONTINUE_MS,
  maxConsecutiveRapidEnds = DEFAULT_MAX_CONSECUTIVE_RAPID_ENDS
} = {}) {
  let playEpoch = 0, sleepTimerId = null, tickIntervalId = null;
  let chapterStartedAtMs = 0, rapidAutoContinueCount = 0;
  const st = {
    status: 'idle', folderId: '', bookTitle: '', chapters: [],
    currentChapterPath: '', currentChapterIndex: 0, currentChapterTitle: '',
    autoContinue: getAudiobookAutoContinue(storage),
    sleepMode: 'off', sleepEndsAtMs: 0, hint: ''
  };

  const clearTimers = () => {
    if (sleepTimerId != null) {
      clearTimer(sleepTimerId);
      sleepTimerId = null;
    }
    if (tickIntervalId != null) {
      clearIntervalFn(tickIntervalId);
      tickIntervalId = null;
    }
  };
  const currentPos = () => st.chapters.findIndex(
    c => c.path === st.currentChapterPath || c.chapterIndex === st.currentChapterIndex
  );
  const currentChapterObj = () => st.chapters[currentPos()] || st.chapters[0] || null;
  const getState = () => {
    const pos = currentPos();
    const rem = st.sleepEndsAtMs > 0 ? Math.max(0, st.sleepEndsAtMs - nowMs()) : 0;
    return Object.freeze({
      status: st.status, isPlaying: st.status === 'playing' || st.status === 'loading',
      isActive: Boolean(st.folderId && st.chapters.length),
      folderId: st.folderId, bookTitle: st.bookTitle, chapterCount: st.chapters.length,
      currentChapterPath: st.currentChapterPath, currentChapterIndex: st.currentChapterIndex,
      currentChapterTitle: st.currentChapterTitle, autoContinue: st.autoContinue,
      sleepMode: st.sleepMode, sleepEndsAtMs: st.sleepEndsAtMs, remainingMs: rem,
      countdownText: st.sleepMode === 'end_of_chapter' ? '播完本章停' : formatSleepCountdown(rem),
      canPrev: pos > 0, canNext: pos >= 0 && pos < st.chapters.length - 1, hint: st.hint
    });
  };
  const emit = () => onStateChange?.(getState());
  const persistCurrent = () => {
    if (!st.folderId || !st.currentChapterPath) return;
    saveBookAudiobookProgress(st.folderId, {
      bookTitle: st.bookTitle, lastChapterPath: st.currentChapterPath,
      lastChapterIndex: st.currentChapterIndex, lastChapterTitle: st.currentChapterTitle,
      updatedAt: nowMs()
    }, storage);
  };
  const syncNowPlaying = isPlaying => onUpdateNowPlaying?.({
    folderId: st.folderId, bookTitle: st.bookTitle, chapterTitle: st.currentChapterTitle,
    chapterIndex: st.currentChapterIndex, chapterCount: st.chapters.length,
    isPlaying: Boolean(isPlaying)
  });
  const finishStopped = (reason, hint, status = 'stopped', clearSleep = true) => {
    if (clearSleep) {
      clearTimers();
      Object.assign(st, { sleepMode: 'off', sleepEndsAtMs: 0 });
    }
    Object.assign(st, { status, hint });
    persistCurrent();
    onClearNowPlaying?.(reason);
    emit();
  };

  const openBook = ({ folderId, bookTitle, chapters }) => {
    const id = String(folderId || '').trim();
    const norm = normalizeAudiobookChapters(chapters);
    rapidAutoContinueCount = 0;
    Object.assign(st, { folderId: id, bookTitle: String(bookTitle || id).trim(), chapters: norm });
    const saved = getBookAudiobookProgress(id, storage);
    const hit = (saved && norm.find(c => c.path === saved.lastChapterPath || c.chapterIndex === saved.lastChapterIndex)) || norm[0];
    if (hit) Object.assign(st, { currentChapterPath: hit.path, currentChapterIndex: hit.chapterIndex, currentChapterTitle: hit.title });
    emit();
    return getState();
  };

  const stop = async (reason = 'user_stop', hint = '已停止听书') => {
    const epoch = ++playEpoch;
    rapidAutoContinueCount = 0;
    await Promise.resolve(onRequestStopTts?.('audiobook_stop')).catch(() => {});
    if (epoch === playEpoch) finishStopped(reason, hint, 'stopped', true);
    return getState();
  };

  const pause = async () => {
    const epoch = ++playEpoch;
    rapidAutoContinueCount = 0;
    Object.assign(st, { status: 'paused', hint: '已暂停听书' });
    persistCurrent();
    await Promise.resolve(onRequestStopTts?.('audiobook_pause')).catch(() => {});
    if (epoch === playEpoch) {
      syncNowPlaying(false);
      emit();
    }
    return getState();
  };

  const playChapter = async (chapterOrNull = null) => {
    const target = chapterOrNull
      ? (st.chapters.find(c => c.path === chapterOrNull.path || c.chapterIndex === chapterOrNull.chapterIndex) || chapterOrNull)
      : currentChapterObj();
    if (!target || !st.folderId) return { ok: false, empty: true };
    const epoch = ++playEpoch;
    chapterStartedAtMs = nowMs();
    Object.assign(st, {
      status: 'playing', currentChapterPath: target.path,
      currentChapterIndex: target.chapterIndex, currentChapterTitle: target.title,
      hint: `正在朗读 · 第${target.chapterIndex}章`
    });
    persistCurrent();
    syncNowPlaying(true);
    emit();
    if (typeof onRequestPlayChapter === 'function') {
      void Promise.resolve(onRequestPlayChapter({
        folderId: st.folderId, bookTitle: st.bookTitle, chapter: target, playEpoch: epoch
      })).catch(() => {});
    }
    return { ok: true, playEpoch: epoch, chapter: target };
  };

  const handleChapterOutcome = async (outcome, epoch) => {
    if (epoch !== playEpoch) return { action: 'ignored_stale' };
    const dec = resolveChapterOutcomeDecision({
      outcome,
      sleepMode: st.sleepMode,
      autoContinue: st.autoContinue,
      nextChapter: st.chapters[currentPos() + 1] || null,
      chapterStartedAtMs,
      nowMs: nowMs(),
      rapidEndThresholdMs,
      maxConsecutiveRapidEnds,
      rapidAutoContinueCount
    });
    rapidAutoContinueCount = dec.nextRapidCount;
    if (dec.type === 'continue') {
      await playChapter(dec.nextChapter);
      return { action: 'continued', nextChapter: dec.nextChapter };
    }
    finishStopped(dec.reason, dec.hint, dec.status, dec.clearSleep);
    return dec.outReason ? { action: dec.action, reason: dec.outReason } : { action: dec.action };
  };

  const setAutoContinue = enabled => {
    st.autoContinue = setAudiobookAutoContinue(enabled, storage);
    emit();
    return st.autoContinue;
  };
  const setSleepTimer = rawMode => {
    const mode = normalizeSleepTimerMode(rawMode);
    clearTimers();
    st.sleepMode = mode;
    const dur = sleepModeDurationMs(mode);
    st.sleepEndsAtMs = dur > 0 ? nowMs() + dur : 0;
    if (dur > 0) {
      const expire = () => void stop('sleep_timer_expired', '睡前定时已到期，已停止并保存进度');
      sleepTimerId = setTimer(expire, dur);
      tickIntervalId = setIntervalFn(() => {
        const snap = getState();
        onCountdownTick?.(snap);
        if (snap.remainingMs <= 0) expire();
      }, 1000);
    }
    emit();
    return getState();
  };
  const stepChapter = async delta => {
    const nextIdx = currentPos() + delta;
    if (nextIdx < 0 || nextIdx >= st.chapters.length) {
      st.hint = delta > 0 ? '已是最后一章' : '已是第一章';
      emit();
      return { ok: false, boundary: true };
    }
    return playChapter(st.chapters[nextIdx]);
  };
  const remoteTable = {
    play: () => (st.status === 'playing' ? { ok: true, noop: true } : playChapter()),
    pause: () => (st.status === 'playing' ? pause() : { ok: true, noop: true }),
    togglePlayPause: () => (st.status === 'playing' ? pause() : playChapter()),
    next: () => stepChapter(1),
    previous: () => stepChapter(-1),
    stop: () => stop('remote_stop', '已通过线控停止听书')
  };
  const handleRemoteCommand = async rawAction => {
    const action = String(rawAction || '').trim();
    return REMOTE_ACTIONS.has(action) ? remoteTable[action]() : { ok: false, ignored: true };
  };

  return {
    getState, openBook, playChapter, pause, stop, handleChapterOutcome,
    setAutoContinue, setSleepTimer, nextChapter: () => stepChapter(1),
    prevChapter: () => stepChapter(-1), handleRemoteCommand,
    dispose: () => {
      playEpoch += 1;
      clearTimers();
    }
  };
}
