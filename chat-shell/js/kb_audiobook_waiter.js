/* Zero-DOM audiobook TTS turn & fallback speech-state waiters plus natural-end guards. */

export const NO_TTS_AVAILABLE_HINT = '暂无可用语音：请先导入离线 .qvoice 语音包或配置云端 TTS';
export const RAPID_AUTO_CONTINUE_MS = 500;
export const MAX_CONSECUTIVE_RAPID_ENDS = 2;
export const DEFAULT_MAX_CONSECUTIVE_RAPID_ENDS = 5;

const MAX_SEEN_TURNS = 64;
const PLAYING_STATUS_RE = /正在朗读|正在播放/;
const INTERRUPT_STATUS_RE = /中断/;

function trimMap(map) {
  if (map.size < MAX_SEEN_TURNS) return;
  const oldest = map.keys().next().value;
  if (oldest !== undefined) map.delete(oldest);
}

function trimSet(set) {
  if (set.size < MAX_SEEN_TURNS) return;
  const oldest = set.values().next().value;
  if (oldest !== undefined) set.delete(oldest);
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
      trimMap(seen);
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

export function createSpeechOutcomeWaiter(onSpeechEventHook) {
  const seen = new Map();
  const sawBusy = new Set();
  const sawPlaying = new Set();
  let waitingTurnId = '';
  let resolver = null;
  const resolveIf = payload => {
    const fn = resolver;
    resolver = null;
    waitingTurnId = '';
    fn?.(payload);
  };
  const unsub = onSpeechEventHook(ev => {
    if (!ev || (ev.type && ev.type !== 'speech')) return;
    const tid = String(ev.id || '');
    const status = String(ev.status || '').trim();
    if (ev.busy === true) {
      if (!tid) return;
      trimSet(sawBusy);
      sawBusy.add(tid);
      if (PLAYING_STATUS_RE.test(status)) {
        trimSet(sawPlaying);
        sawPlaying.add(tid);
      }
      return;
    }
    if (!tid) {
      if (waitingTurnId && sawBusy.has(waitingTurnId)) {
        resolveIf({ status: 'interrupted', naturalEnd: false, audioPlayed: sawPlaying.has(waitingTurnId), reason: status || 'interrupted' });
      }
      return;
    }
    const played = sawPlaying.has(tid);
    const out = status.startsWith('语音失败')
      ? { status: 'error', naturalEnd: false, audioPlayed: played, reason: status }
      : (INTERRUPT_STATUS_RE.test(status)
        ? { status: 'interrupted', naturalEnd: false, audioPlayed: played, reason: status }
        : (played
          ? { status: 'finished', naturalEnd: true, audioPlayed: true }
          : { status: 'error', naturalEnd: false, audioPlayed: false, reason: NO_TTS_AVAILABLE_HINT }));
    if (waitingTurnId && tid === waitingTurnId) {
      resolveIf(out);
    } else if (!seen.has(tid)) {
      trimMap(seen);
      seen.set(tid, out);
    }
  });
  return {
    awaitTurn(turnId) {
      if (seen.has(turnId)) {
        const hit = seen.get(turnId);
        seen.delete(turnId);
        sawBusy.delete(turnId);
        sawPlaying.delete(turnId);
        unsub();
        return Promise.resolve(hit);
      }
      waitingTurnId = turnId;
      return new Promise(resolve => {
        resolver = resolve;
      }).finally(() => {
        sawBusy.delete(turnId);
        sawPlaying.delete(turnId);
        unsub();
      });
    },
    abort() {
      unsub();
      resolveIf({ status: 'stopped', naturalEnd: false });
    }
  };
}

export async function awaitChapterAudioOutcome({ res, waiter, speechWaiter, clearWaiter }) {
  if (res?.cancelled) {
    clearWaiter?.('both');
    return null;
  }
  if (!res?.ok) {
    clearWaiter?.('both');
    const hint = res?.empty ? '当前章节无可朗读文本' : (res?.error || NO_TTS_AVAILABLE_HINT);
    return { outcome: { status: res?.empty ? 'empty' : 'error', naturalEnd: false, audioPlayed: false, hint }, toast: hint };
  }
  if (res.streaming && res.turnId && waiter) {
    clearWaiter?.('speech');
    const outcome = await waiter.awaitTurn(res.turnId);
    clearWaiter?.('stream', waiter);
    return { outcome, toast: outcome?.status === 'error' ? (outcome.reason || NO_TTS_AVAILABLE_HINT) : '' };
  }
  clearWaiter?.('stream');
  if (res.fallback && res.started && res.turnId && speechWaiter) {
    const outcome = await speechWaiter.awaitTurn(res.turnId);
    clearWaiter?.('speech', speechWaiter);
    if (outcome?.status === 'error') {
      const msg = outcome.reason || NO_TTS_AVAILABLE_HINT;
      return { outcome: { ...outcome, hint: msg }, toast: msg };
    }
    return { outcome, toast: '' };
  }
  clearWaiter?.('speech');
  const msg = res?.error || NO_TTS_AVAILABLE_HINT;
  return { outcome: { status: 'error', naturalEnd: false, audioPlayed: false, hint: msg }, toast: msg };
}

export async function stopSpeechPreservingSession(targetApi, keepSession = false) {
  if (keepSession && typeof targetApi?.call === 'function') {
    globalThis.window?.speechSynthesis?.cancel?.();
    await Promise.resolve(targetApi.call('stopSpeech', { keepAudiobookSession: true })).catch(() => {});
    return;
  }
  await Promise.resolve(targetApi?.stopAllSpeech?.()).catch(() => {});
}

export function resolveChapterOutcomeDecision({
  outcome, sleepMode, autoContinue, nextChapter,
  chapterStartedAtMs, nowMs, rapidEndThresholdMs,
  maxConsecutiveRapidEnds, rapidAutoContinueCount
}) {
  if (outcome?.status === 'finished' && outcome?.naturalEnd === true && outcome?.audioPlayed !== false) {
    if (sleepMode === 'end_of_chapter') {
      return {
        type: 'stop', nextRapidCount: 0, reason: 'sleep_end_of_chapter',
        hint: '本章已播完，睡前定时已自动停止', status: 'stopped', clearSleep: true,
        action: 'stopped_end_of_chapter'
      };
    }
    if (autoContinue) {
      if (nextChapter) {
        const elapsed = chapterStartedAtMs > 0 ? Math.max(0, nowMs - chapterStartedAtMs) : 0;
        const rapid = rapidEndThresholdMs > 0 && chapterStartedAtMs > 0 && elapsed < rapidEndThresholdMs;
        if (rapid && rapidAutoContinueCount >= Math.max(1, maxConsecutiveRapidEnds) - 1) {
          return {
            type: 'stop', nextRapidCount: 0, reason: 'rapid_end_guard',
            hint: outcome?.hint || NO_TTS_AVAILABLE_HINT, status: 'error', clearSleep: false,
            action: 'halted', outReason: 'rapid_end_guard'
          };
        }
        return { type: 'continue', nextRapidCount: rapid ? rapidAutoContinueCount + 1 : 0, nextChapter };
      }
      return {
        type: 'stop', nextRapidCount: 0, reason: 'book_finished',
        hint: '已播完全书末章', status: 'stopped', clearSleep: true, action: 'book_finished'
      };
    }
    return {
      type: 'stop', nextRapidCount: 0, reason: 'chapter_finished',
      hint: '本章朗读完成', status: 'stopped', clearSleep: false, action: 'finished'
    };
  }
  const status = (outcome?.status === 'error' || outcome?.audioPlayed === false) ? 'error' : 'stopped';
  const hint = outcome?.hint || (status === 'error' ? '语音合成异常，已停止连播' : '朗读已中断，已保存当前进度');
  const reason = outcome?.status || 'interrupted';
  return {
    type: 'stop', nextRapidCount: 0, reason, hint, status, clearSleep: false,
    action: 'halted', outReason: reason
  };
}
