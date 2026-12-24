// Frame pacing and framebuffer budget; source textures are never resampled here.
export const MAX_STAGE3D_DPR = 2.0;
const MODE_ALIAS = { performance: 'quality', balanced: 'adaptive', powersave: 'battery' };

export function normalizeRenderMode(mode) {
  return MODE_ALIAS[mode] || (['adaptive', 'quality', 'battery'].includes(mode) ? mode : 'adaptive');
}

export function clampStagePixelRatio(dpr, maxDpr = MAX_STAGE3D_DPR) {
  const raw = Number(dpr);
  const safeDpr = Number.isFinite(raw) && raw > 0 ? raw : 1;
  const rawCap = Number(maxDpr);
  const safeCap = Number.isFinite(rawCap) && rawCap > 0 ? Math.min(rawCap, MAX_STAGE3D_DPR) : MAX_STAGE3D_DPR;
  return Math.min(safeDpr, safeCap);
}

export function createRenderBudget({ now = () => performance.now() } = {}) {
  let mode = 'adaptive';
  let thermal = 'nominal';
  let lowPower = false;
  let scale = 1;
  let last = 0;
  let start = 0;
  let frames = 0;
  let total = 0;
  let samples = 0;
  let fps = 0;
  let slow = 0;
  let fast = 0;
  let changes = 0;

  const target = () => {
    if (mode === 'quality') return thermal === 'critical' ? 30 : 60;
    if (mode === 'battery') return thermal === 'critical' ? 20 : 30;
    return thermal === 'critical' ? 20 : lowPower || thermal === 'serious' ? 30 : 60;
  };

  function ratio(w, h, dpr) {
    const cappedDpr = clampStagePixelRatio(dpr, MAX_STAGE3D_DPR);
    const cap = mode === 'quality' ? 4000000 : mode === 'battery' ? 1400000 : 3000000;
    const budget = mode === 'quality'
      ? (thermal === 'critical' ? 2000000 : cap)
      : (thermal === 'critical' ? 1000000 : thermal === 'serious' ? 1600000 : cap);
    const s = mode === 'quality' ? 1 : scale;
    const pixelBound = Math.sqrt(budget / Math.max(1, w * h));
    return Math.min(MAX_STAGE3D_DPR, Math.max(0.5, Math.min(cappedDpr, pixelBound) * s));
  }

  function configure(value = {}) {
    if (value.mode) {
      mode = normalizeRenderMode(value.mode);
      if (mode === 'quality') scale = 1;
    }
    if (value.thermal && ['nominal', 'fair', 'serious', 'critical'].includes(value.thermal)) {
      thermal = value.thermal;
    }
    if (typeof value.lowPower === 'boolean') lowPower = value.lowPower;
    last = 0;
    start = 0;
    frames = 0;
    slow = 0;
    fast = 0;
    return snapshot();
  }

  function begin(t = now()) {
    const interval = 1000 / target();
    if (last && t - last < interval - 0.75) return false;
    if (last && t - last < 1000) {
      total += t - last;
      samples++;
    }
    last = t;
    frames++;
    if (!start) start = t;
    if (t - start >= 2000) {
      fps = frames * 1000 / (t - start);
      if (mode === 'adaptive') {
        slow = fps < target() * 0.78 ? slow + 1 : 0;
        fast = fps > target() * 0.94 ? fast + 1 : 0;
        if (slow >= 2 && scale > 0.65) {
          scale = Math.max(0.65, scale - 0.1);
          slow = 0;
          changes++;
        } else if (fast >= 4 && scale < 1) {
          scale = Math.min(1, scale + 0.05);
          fast = 0;
          changes++;
        }
      }
      start = t;
      frames = 0;
    }
    return true;
  }

  function snapshot() {
    return {
      mode,
      thermal,
      lowPower,
      targetFPS: target(),
      fps: Math.round(fps * 10) / 10,
      meanFrameMs: samples ? Math.round(total / samples * 10) / 10 : 0,
      scale,
      changes
    };
  }

  return {
    begin,
    configure,
    ratio,
    snapshot,
    resetClock() {
      last = 0;
      start = 0;
      frames = 0;
    }
  };
}
