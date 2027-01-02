/* Wave 5D-2 Portable KB Audiobook Control Bar & Lock-Screen Remote Binder (zero fetch/storage). */

import { escapeHtml } from './markdown.js';
import {
  MAX_CONSECUTIVE_RAPID_ENDS, RAPID_AUTO_CONTINUE_MS, SLEEP_TIMER_MODES,
  awaitChapterAudioOutcome, createKbAudiobookController,
  createSpeechOutcomeWaiter, createTurnOutcomeWaiter,
  deleteBookAudiobookProgress, getBookAudiobookProgress,
  readFullAudiobookChapter, saveBookAudiobookProgress, setAudiobookPlaybackActive
} from './kb_audiobook_state.js';
import { startKbChapterAudio, stopKbChapterAudio } from './ui_kb_preview.js';
import { onInternalStreamingTtsEvent } from './tts_stream_voice.js';

const SLEEP_LABELS = Object.freeze({ off: '关', 15: '15m', 30: '30m', 60: '60m', end_of_chapter: '播完本章' });

let sharedSession = null;

export function resetKbAudiobookUiSession() {
  sharedSession?.dispose?.();
  sharedSession = null;
}

export function createKbAudiobookUi({
  modal, getActiveConv, getCharacter, readKbFileRange, getKbFolderTree,
  showToast, onOpenChapter, onRender, deps = {}
} = {}) {
  const api = deps.api !== undefined ? deps.api : globalThis.window?.QibanNative;
  const startAudio = deps.startKbChapterAudio || startKbChapterAudio;
  const stopAudio = deps.stopKbChapterAudio || stopKbChapterAudio;
  const eventHook = deps.onInternalStreamingTtsEvent || onInternalStreamingTtsEvent;
  const refs = {
    modal, getActiveConv, getCharacter, readKbFileRange, getKbFolderTree,
    showToast, onOpenChapter, onRender, api, storage: deps.storage
  };
  let activeWaiter = null, activeSpeechWaiter = null;
  const speechHook = deps.onSpeechStateEvent || (typeof globalThis.document?.addEventListener === 'function'
    ? fn => {
      const onEv = ev => fn(ev?.detail || null);
      globalThis.document.addEventListener('qiban-speech-state', onEv);
      return () => globalThis.document.removeEventListener('qiban-speech-state', onEv);
    }
    : null);
  const clearWaiter = (which = 'both', expected = null) => {
    if ((which === 'both' || which === 'stream') && (!expected || activeWaiter === expected)) {
      if (!expected) activeWaiter?.abort();
      activeWaiter = null;
    }
    if ((which === 'both' || which === 'speech') && (!expected || activeSpeechWaiter === expected)) {
      if (!expected) activeSpeechWaiter?.abort();
      activeSpeechWaiter = null;
    }
  };

  const callNative = (cmd, payload) => {
    const a = refs.api;
    if (!a?.available || typeof a.call !== 'function') return;
    void Promise.resolve(a.call(cmd, payload)).catch(() => {});
  };

  const buildSession = () => {
    const ctrl = createKbAudiobookController({
      storage: refs.storage,
      nowMs: deps.nowMs,
      rapidEndThresholdMs: RAPID_AUTO_CONTINUE_MS,
      maxConsecutiveRapidEnds: MAX_CONSECUTIVE_RAPID_ENDS,
      setTimer: deps.setTimer,
      clearTimer: deps.clearTimer,
      setIntervalFn: deps.setIntervalFn,
      clearIntervalFn: deps.clearIntervalFn,
      onStateChange: () => refs.onRender?.(),
      onCountdownTick: snap => {
        const el = refs.modal?.querySelector?.('[data-kb-ab-countdown]');
        if (el) el.textContent = snap.countdownText || '';
      },
      onUpdateNowPlaying: info => {
        setAudiobookPlaybackActive(Boolean(info?.isPlaying));
        callNative('kbAudiobookUpdateNowPlaying', info);
      },
      onClearNowPlaying: reason => {
        setAudiobookPlaybackActive(false);
        callNative('kbAudiobookClearNowPlaying', { reason });
      },
      onRequestStopTts: async reason => {
        clearWaiter('both');
        const keepAudiobookSession = reason === 'audiobook_pause';
        return stopAudio(refs.api, { ...deps, reason, keepAudiobookSession });
      },
      onRequestPlayChapter: async ({ folderId, chapter, playEpoch }) => {
        clearWaiter('both');
        const loaded = await readFullAudiobookChapter(
          refs.readKbFileRange, folderId, chapter.path, chapter.chapterIndex
        );
        if (!loaded.ok) {
          refs.showToast?.(loaded.error);
          await ctrl.handleChapterOutcome({ status: 'error', naturalEnd: false, hint: loaded.error }, playEpoch);
          return;
        }
        const waitNative = typeof refs.api?.onStreamingTtsEvent === 'function'
          && deps.awaitNativeTurnEnd !== false;
        const waiter = waitNative ? createTurnOutcomeWaiter(eventHook) : null;
        activeWaiter = waiter;
        const canWaitSpeech = typeof speechHook === 'function' && deps.awaitFallbackSpeechEnd !== false;
        const speechWaiter = canWaitSpeech ? createSpeechOutcomeWaiter(speechHook) : null;
        activeSpeechWaiter = speechWaiter;
        const res = await startAudio({
          text: loaded.content, title: chapter.title,
          conversation: refs.getActiveConv?.() || null,
          character: refs.getCharacter?.() || null,
          api: refs.api, deps: { ...deps, keepAudiobookSession: true }
        });
        const settled = await awaitChapterAudioOutcome({ res, waiter, speechWaiter, clearWaiter });
        if (!settled) return;
        if (settled.toast) refs.showToast?.(settled.toast);
        await ctrl.handleChapterOutcome(settled.outcome, playEpoch);
      }
    });
    return {
      ctrl,
      refs,
      dispose: () => {
        setAudiobookPlaybackActive(false);
        clearWaiter('both');
        ctrl.dispose();
      }
    };
  };

  const session = deps.isolated ? buildSession() : (sharedSession || (sharedSession = buildSession()));
  Object.assign(session.refs, refs);
  if (api && typeof api === 'object') {
    api.onAudiobookRemoteCommand = action => session.ctrl.handleRemoteCommand(action);
  }

  const ensureBookLoaded = async (folder, treeCache) => {
    let tree = treeCache?.get?.(folder.folderId);
    if (!tree?.ok) {
      tree = await refs.getKbFolderTree(folder.folderId);
      if (tree?.ok) treeCache?.set?.(folder.folderId, tree);
    }
    const chapters = tree?.groups?.chapters || [];
    if (!chapters.length) {
      refs.showToast?.('该知识库暂无可朗读的原著分章');
      return null;
    }
    session.ctrl.openBook({ folderId: folder.folderId, bookTitle: folder.name || folder.folderId, chapters });
    return chapters;
  };

  const renderBookResumeHtml = folder => {
    if (!folder || !(Number(folder.chapterCount) > 0)) return '';
    const id = escapeHtml(folder.folderId);
    const saved = getBookAudiobookProgress(folder.folderId, refs.storage);
    if (!saved) {
      return `<div class="kb-ab-resume"><span class="kb-ab-resume-text">离线随身听书 · 共 ${Number(folder.chapterCount) || 0} 章</span><div class="kb-ab-resume-btns"><button type="button" class="btn kb-mini-btn" data-kb-ab-resume-listen="${id}">🎧 开始听书</button></div></div>`;
    }
    return `<div class="kb-ab-resume is-saved"><span class="kb-ab-resume-text">上次读到：第 ${saved.lastChapterIndex} 章《${escapeHtml(saved.lastChapterTitle)}》</span><div class="kb-ab-resume-btns"><button type="button" class="btn btn-primary kb-mini-btn" data-kb-ab-resume-listen="${id}">▶ 续听</button><button type="button" class="btn kb-mini-btn" data-kb-ab-resume-read="${id}">📖 续读</button></div></div>`;
  };

  const renderBarHtml = () => {
    const s = session.ctrl.getState();
    if (!s.isActive) return '';
    const pills = SLEEP_TIMER_MODES.map(m => (
      `<button type="button" class="kb-ab-pill ${s.sleepMode === m ? 'is-active' : ''}" data-kb-ab-sleep="${m}">${SLEEP_LABELS[m]}</button>`
    )).join('');
    return `<section class="kb-ab-bar ${s.isPlaying ? 'is-playing' : ''}" aria-label="随身听书控制条">
      <div class="kb-ab-head"><div class="kb-ab-titles"><strong>🎧 ${escapeHtml(s.bookTitle)}</strong><span class="kb-ab-ch">第 ${s.currentChapterIndex}/${s.chapterCount} 章 · ${escapeHtml(s.currentChapterTitle)}</span></div><span class="kb-ab-countdown" data-kb-ab-countdown>${escapeHtml(s.countdownText || s.hint)}</span></div>
      <div class="kb-ab-controls">
        <button type="button" class="btn kb-mini-btn" data-kb-ab-prev ${s.canPrev ? '' : 'disabled'}>⏮ 上一章</button>
        <button type="button" class="btn btn-primary kb-mini-btn" data-kb-ab-toggle>${s.isPlaying ? '⏸ 暂停' : '▶ 续听'}</button>
        <button type="button" class="btn kb-mini-btn" data-kb-ab-next ${s.canNext ? '' : 'disabled'}>⏭ 下一章</button>
        <button type="button" class="btn kb-mini-btn" data-kb-ab-stop>⏹ 停止</button>
        <button type="button" class="kb-ab-pill ${s.autoContinue ? 'is-active' : ''}" data-kb-ab-autocont>自动连播：${s.autoContinue ? '开' : '关'}</button>
      </div>
      <div class="kb-ab-sleep-row"><span class="kb-meta-text">睡前定时</span><div class="kb-ab-pills">${pills}</div></div>
    </section>`;
  };

  const handleClick = async (e, drawerSt) => {
    const t = e?.target;
    if (!t?.closest) return false;
    const listenBtn = t.closest('[data-kb-ab-resume-listen]');
    if (listenBtn) {
      const folder = drawerSt?.folders?.find?.(f => f.folderId === listenBtn.dataset.kbAbResumeListen);
      if (folder && await ensureBookLoaded(folder, drawerSt.treeCache)) await session.ctrl.playChapter();
      return true;
    }
    const readBtn = t.closest('[data-kb-ab-resume-read]');
    if (readBtn) {
      const folder = drawerSt?.folders?.find?.(f => f.folderId === readBtn.dataset.kbAbResumeRead);
      const chapters = folder ? await ensureBookLoaded(folder, drawerSt.treeCache) : null;
      if (chapters) {
        const saved = getBookAudiobookProgress(folder.folderId, refs.storage);
        const entry = (saved && chapters.find(
          c => c.path === saved.lastChapterPath || c.chapterIndex === saved.lastChapterIndex
        )) || chapters[0];
        if (entry) refs.onOpenChapter?.(folder, entry);
      }
      return true;
    }
    if (t.closest('[data-kb-ab-prev]')) {
      await session.ctrl.prevChapter();
      return true;
    }
    if (t.closest('[data-kb-ab-next]')) {
      await session.ctrl.nextChapter();
      return true;
    }
    if (t.closest('[data-kb-ab-toggle]')) {
      await session.ctrl.handleRemoteCommand('togglePlayPause');
      return true;
    }
    if (t.closest('[data-kb-ab-stop]')) {
      await session.ctrl.stop('user_stop');
      return true;
    }
    if (t.closest('[data-kb-ab-autocont]')) {
      session.ctrl.setAutoContinue(!session.ctrl.getState().autoContinue);
      return true;
    }
    const sleepBtn = t.closest('[data-kb-ab-sleep]');
    if (sleepBtn) {
      session.ctrl.setSleepTimer(sleepBtn.dataset.kbAbSleep || 'off');
      return true;
    }
    return false;
  };

  return {
    controller: session.ctrl,
    isPlaying: () => session.ctrl.getState().isPlaying,
    renderBarHtml,
    renderBookResumeHtml,
    handleClick,
    recordChapterOpened(folder, entry) {
      if (!folder || !entry || !String(entry.path || '').startsWith('原著分章/')) return;
      saveBookAudiobookProgress(folder.folderId, {
        bookTitle: folder.name || folder.folderId,
        lastChapterPath: entry.path,
        lastChapterIndex: entry.chapterIndex || 1,
        lastChapterTitle: entry.title || entry.name || entry.path
      }, refs.storage);
    },
    onFolderDeleted(folderId) {
      deleteBookAudiobookProgress(folderId, refs.storage);
      if (session.ctrl.getState().folderId === folderId) void session.ctrl.stop('folder_deleted');
    }
  };
}
