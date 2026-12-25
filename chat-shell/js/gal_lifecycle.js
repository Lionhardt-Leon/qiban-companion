/* Zero-DOM single-truth visibility and pause lifecycle controller for chat-shell 2D GAL stage. */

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

export function resetGalLifecycleForTest() {
  state.chatVisible = true;
  state.documentHidden = false;
  state.pageHidden = false;
  state.galViewActive = false;
  state.explicitPaused = false;
  boundPlayer = null;
  pauseObserver = null;
}
