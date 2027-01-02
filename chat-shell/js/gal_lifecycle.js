/* Single-truth visibility and pause lifecycle controller for chat-shell 2D GAL stage. */

const finiteNum = (value, fallback = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const nonNegInt = (value, fallback = 0) => Math.max(0, Math.round(finiteNum(value, fallback)));

const state = {
  chatVisible: true,
  documentHidden: false,
  pageHidden: false,
  galViewActive: false,
  explicitPaused: false
};

let boundPlayer = null;
let pauseObserver = null;

export function shouldPauseGal(snapshot = state) {
  return Boolean(
    !snapshot.galViewActive
    || !snapshot.chatVisible
    || snapshot.documentHidden
    || snapshot.pageHidden
    || snapshot.explicitPaused
  );
}

export function getGalLifecycleSnapshot() {
  return {
    chatVisible: state.chatVisible,
    documentHidden: state.documentHidden,
    pageHidden: state.pageHidden,
    galViewActive: state.galViewActive,
    explicitPaused: state.explicitPaused,
    paused: shouldPauseGal(state),
    playerAttached: Boolean(boundPlayer)
  };
}

export function syncGalPlayerState() {
  const paused = shouldPauseGal(state);
  if (boundPlayer && typeof boundPlayer.pause === 'function') {
    boundPlayer.pause(paused);
  }
  if (typeof pauseObserver === 'function') {
    try { pauseObserver(paused, getGalLifecycleSnapshot()); } catch {}
  }
  return paused;
}

export function attachGalPlayer(player, { onPause = null } = {}) {
  boundPlayer = player || null;
  pauseObserver = typeof onPause === 'function' ? onPause : null;
  return syncGalPlayerState();
}

export function detachGalPlayer(player = null) {
  if (player && boundPlayer !== player) return shouldPauseGal(state);
  boundPlayer = null;
  pauseObserver = null;
  state.galViewActive = false;
  return true;
}

export function setGalViewActive(active) {
  state.galViewActive = Boolean(active);
  return syncGalPlayerState();
}

export function setChatHostVisible(visible) {
  state.chatVisible = Boolean(visible);
  return syncGalPlayerState();
}

export function setGalDocumentHidden(hidden) {
  state.documentHidden = Boolean(hidden);
  return syncGalPlayerState();
}

export function setGalPageHidden(hidden) {
  state.pageHidden = Boolean(hidden);
  return syncGalPlayerState();
}

export function setGalExplicitPaused(paused) {
  state.explicitPaused = Boolean(paused);
  return syncGalPlayerState();
}

export function getGalStagePerformance() {
  const enforcedPause = shouldPauseGal(state);
  if (boundPlayer && typeof boundPlayer.performance === 'function') {
    const raw = boundPlayer.performance() || {};
    const paused = Boolean(enforcedPause || raw.paused);
    return {
      active: Boolean(state.galViewActive),
      chatVisible: Boolean(state.chatVisible),
      fps: paused ? 0 : finiteNum(raw.fps, 0),
      frames: nonNegInt(raw.frames, 0),
      frameDelta: nonNegInt(raw.frameDelta, 0),
      lastTriangles: nonNegInt(raw.lastTriangles, 0),
      drawCalls: nonNegInt(raw.drawCalls, 0),
      textures: nonNegInt(raw.textures, 0),
      pixelRatio: Math.round(finiteNum(raw.pixelRatio, 1) * 1000) / 1000,
      drawingBufferWidth: nonNegInt(raw.drawingBufferWidth, 0),
      drawingBufferHeight: nonNegInt(raw.drawingBufferHeight, 0),
      renderer: String(raw.renderer || 'none'),
      isContextLost: Boolean(raw.isContextLost),
      paused
    };
  }
  return {
    active: false,
    chatVisible: Boolean(state.chatVisible),
    fps: 0,
    frames: 0,
    frameDelta: 0,
    lastTriangles: 0,
    drawCalls: 0,
    textures: 0,
    pixelRatio: 1,
    drawingBufferWidth: 0,
    drawingBufferHeight: 0,
    renderer: 'none',
    isContextLost: false,
    paused: true
  };
}

let galOpening = false;
let galOpenSeq = 0;
let galOrientTimer = 0;

export function getGalPortraitFit(isLandscape = false) {
  return isLandscape ? { zoom: 0.86, y: -0.02 } : { zoom: 1.0, y: 0.07 };
}

export function isCompanionGalSession(state, expectedId = '') {
  const conv = state?.conversation;
  if (!conv || conv.type !== 'private' || conv.mode !== 'companion' || !state?.character) {
    return false;
  }
  return !expectedId || conv.id === expectedId;
}

export function tryBeginGalOpen() {
  if (galOpening) return 0;
  galOpening = true;
  galOpenSeq += 1;
  return galOpenSeq;
}

export function isGalOpenSeqCurrent(seq) {
  return seq > 0 && seq === galOpenSeq;
}

export function endGalOpen() {
  galOpening = false;
}

export function invalidateGalOpen() {
  galOpenSeq += 1;
}

export function clearGalOrientTimer() {
  if (galOrientTimer) {
    clearTimeout(galOrientTimer);
    galOrientTimer = 0;
  }
}

export function scheduleGalOrientTimer(fn, delayMs = 180) {
  clearGalOrientTimer();
  galOrientTimer = setTimeout(() => {
    galOrientTimer = 0;
    fn();
  }, delayMs);
}

export function applyGalOrientationChange(rootEl, isLandscape, getPlayer, getRoot = () => rootEl) {
  if (!rootEl) return;
  rootEl.classList.toggle('is-landscape', isLandscape);
  const btn = rootEl.querySelector?.('[data-gal-orient]');
  if (btn) btn.textContent = isLandscape ? '竖屏' : '横屏';
  void globalThis.window?.QibanNative?.call?.('setOrientation', { landscape: isLandscape })?.catch?.(() => {});
  scheduleGalOrientTimer(() => {
    const curPlayer = typeof getPlayer === 'function' ? getPlayer() : null;
    if (!getRoot() || !curPlayer?.model) return;
    curPlayer.model.fit = getGalPortraitFit(isLandscape);
    curPlayer.size();
  }, 180);
}

export function resetGalLifecycleForTest() {
  galOpening = false;
  galOpenSeq = 0;
  clearGalOrientTimer();
  state.chatVisible = true;
  state.documentHidden = false;
  state.pageHidden = false;
  state.galViewActive = false;
  state.explicitPaused = false;
  boundPlayer = null;
  pauseObserver = null;
}
