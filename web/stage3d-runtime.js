/* Shared 3D render-loop single-truth controller, visibility binding, and strict-typed diagnostic probe helpers. */

export function finiteNumber(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function nonNegativeInt(value, fallback = 0) {
  return Math.max(0, Math.round(finiteNumber(value, fallback)));
}

export function createLoopController({
  initialPaused = false,
  isDisposed = () => false,
  isDocumentHidden = () => Boolean(typeof document !== 'undefined' && document.hidden),
  onStart = () => {},
  onStop = () => {},
  onPauseTransition = () => {}
} = {}) {
  let hostPaused = Boolean(initialPaused);
  let pageHidden = false;
  let running = false;

  const isEffectivePaused = () => Boolean(isDisposed() || hostPaused || pageHidden || isDocumentHidden());

  function sync() {
    const shouldRun = !isEffectivePaused();
    if (!shouldRun) {
      const wasRunning = running;
      running = false;
      onStop();
      if (wasRunning) onPauseTransition();
      return false;
    }
    if (!running) {
      running = true;
      onStart();
    }
    return true;
  }

  function setPaused(flag) {
    const next = Boolean(flag);
    const wasEffective = isEffectivePaused();
    hostPaused = next;
    const nowEffective = isEffectivePaused();
    if (!wasEffective && nowEffective) onPauseTransition();
    return sync();
  }

  function setPageHidden(flag) {
    const next = Boolean(flag);
    const wasEffective = isEffectivePaused();
    pageHidden = next;
    const nowEffective = isEffectivePaused();
    if (!wasEffective && nowEffective) onPauseTransition();
    return sync();
  }

  function forceRestart() {
    if (isEffectivePaused()) {
      running = false;
      onStop();
      return false;
    }
    running = false;
    onStop();
    running = true;
    onStart();
    return true;
  }

  return {
    sync,
    setPaused,
    setPageHidden,
    forceRestart,
    isHostPaused: () => hostPaused,
    isEffectivePaused,
    isRunning: () => running
  };
}

export function createStageProbeTracker() {
  let lastReportedFrames = 0;

  return {
    rebase(currentFrames) {
      lastReportedFrames = nonNegativeInt(currentFrames, 0);
    },
    consumeDelta(currentFrames) {
      const safeFrames = nonNegativeInt(currentFrames, 0);
      const delta = Math.max(0, safeFrames - lastReportedFrames);
      lastReportedFrames = safeFrames;
      return delta;
    }
  };
}

export function buildStage3DPerformance({
  renderer,
  canvas,
  budgetSnap = {},
  postFxSnap = null,
  frames: rawFrames = undefined,
  totalFrames = 0,
  probe = null,
  isPaused = false,
  fallbackPixelRatio = 1,
  backend = null,
  gpuTimingAvailable = null
} = {}) {
  const paused = Boolean(isPaused);
  const gl = renderer?.getContext?.();
  const bufW = nonNegativeInt(gl?.drawingBufferWidth ?? canvas?.width, 0);
  const bufH = nonNegativeInt(gl?.drawingBufferHeight ?? canvas?.height, 0);
  const textures = nonNegativeInt(renderer?.info?.memory?.textures, 0);
  const geometries = nonNegativeInt(renderer?.info?.memory?.geometries, 0);
  const drawCalls = nonNegativeInt(renderer?.info?.render?.calls, 0);
  const triangles = nonNegativeInt(renderer?.info?.render?.triangles, 0);
  const rawRatio = typeof renderer?.getPixelRatio === 'function' ? renderer.getPixelRatio() : fallbackPixelRatio;
  const pixelRatio = Math.round(finiteNumber(rawRatio, fallbackPixelRatio) * 1000) / 1000;
  const frames = nonNegativeInt(rawFrames !== undefined ? rawFrames : totalFrames, 0);
  const frameDelta = probe ? probe.consumeDelta(frames) : 0;
  const out = {
    ...budgetSnap,
    fps: paused ? 0 : finiteNumber(budgetSnap.fps, 0),
    frames,
    frameDelta,
    paused,
    drawingBuffer: [bufW, bufH],
    drawingBufferWidth: bufW,
    drawingBufferHeight: bufH,
    pixelRatio,
    drawCalls,
    triangles,
    textures,
    geometries,
    gpuResources: { textures, geometries }
  };
  if (postFxSnap !== null) out.postFx = postFxSnap;
  if (backend !== null) out.backend = backend;
  if (gpuTimingAvailable !== null) out.gpuTimingAvailable = Boolean(gpuTimingAvailable);
  return out;
}

export function bindStageVisibility(loop, {
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
  includeFocus = true
} = {}) {
  const onVis = () => {
    loop.sync();
  };
  const onPageHide = () => {
    loop.setPageHidden(true);
  };
  const onPageShow = () => {
    loop.setPageHidden(false);
  };
  doc?.addEventListener?.('visibilitychange', onVis);
  if (includeFocus) win?.addEventListener?.('focus', onVis);
  win?.addEventListener?.('pagehide', onPageHide);
  win?.addEventListener?.('pageshow', onPageShow);
  return () => {
    doc?.removeEventListener?.('visibilitychange', onVis);
    if (includeFocus) win?.removeEventListener?.('focus', onVis);
    win?.removeEventListener?.('pagehide', onPageHide);
    win?.removeEventListener?.('pageshow', onPageShow);
  };
}

export function applyBudgetToStagePipeline(budget, value, { lighting, postFx, disablePostFx = false } = {}) {
  const snap = value ? budget.configure(value) : budget.snapshot();
  lighting?.setBudget?.(snap);
  postFx?.setBudget?.(snap);
  postFx?.setEnabled?.(!disablePostFx && snap.mode !== 'battery');
  return snap;
}

export function shouldDeferStageResize({
  width,
  height,
  paused = false,
  hasViewport = false,
  minSize = 32
} = {}) {
  const safeW = finiteNumber(width, 0);
  const safeH = finiteNumber(height, 0);
  if (safeW < minSize || safeH < minSize) return true;
  if (paused && hasViewport) return true;
  return false;
}

export function syncStageResumeFrame({
  wasPaused = false,
  isEffectivePaused = false,
  viewportDirty = false,
  viewport = null,
  width = 0,
  height = 0,
  onFit = () => {},
  onRender = () => {}
} = {}) {
  if (!wasPaused || isEffectivePaused) return false;
  const safeW = finiteNumber(width, 0);
  const safeH = finiteNumber(height, 0);
  if (viewportDirty || !viewport || viewport.w !== safeW || viewport.h !== safeH) {
    onFit();
  }
  onRender();
  return true;
}
