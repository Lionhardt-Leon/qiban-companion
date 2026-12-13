/* Pure zero-DOM mobile camera stream manager: lightweight 480x640@15fps constraints, frame capture & leak-free cleanup. */

import { recordDiagEvent } from './diag_logger.js';

const activeMediaStreams = new Set();

export function buildCameraConstraints(facing = 'user') {
  const mode = facing === 'environment' ? 'environment' : 'user';
  return {
    video: {
      facingMode: { ideal: mode },
      width: { ideal: 480, max: 640 },
      height: { ideal: 640, max: 800 },
      frameRate: { ideal: 15, max: 20 }
    },
    audio: false
  };
}

export function registerMediaStream(stream) {
  if (stream && typeof stream.getTracks === 'function') activeMediaStreams.add(stream);
  return stream;
}

export function stopRegisteredStreams() {
  let stopped = 0;
  for (const stream of [...activeMediaStreams]) {
    for (const track of stream.getTracks?.() || []) { try { track.stop(); stopped++; } catch {} }
  }
  activeMediaStreams.clear();
  return stopped;
}

function hasLiveVideoTrack(stream) {
  if (!stream || stream.active === false) return false;
  const tracks = typeof stream.getVideoTracks === 'function'
    ? stream.getVideoTracks()
    : (typeof stream.getTracks === 'function' ? stream.getTracks() : null);
  if (!Array.isArray(tracks)) return true;
  return tracks.some(t => t && t.readyState !== 'ended' && t.enabled !== false);
}

export function captureVideoFrame(videoEl, { maxLongEdge = 640, quality = 0.65, canvasFactory = null } = {}) {
  if (!videoEl || Number(videoEl.readyState) < 2 || !hasLiveVideoTrack(videoEl.srcObject)) return null;
  const srcW = Number(videoEl.videoWidth) || 0, srcH = Number(videoEl.videoHeight) || 0;
  if (srcW <= 0 || srcH <= 0) return null;
  const limit = Math.max(64, Math.floor(Number(maxLongEdge) || 640));
  const scale = Math.max(srcW, srcH) > limit ? limit / Math.max(srcW, srcH) : 1;
  const width = Math.max(1, Math.round(srcW * scale)), height = Math.max(1, Math.round(srcH * scale));
  const q = Math.max(0.1, Math.min(0.95, Number(quality) || 0.65));
  const t0 = Date.now();
  let canvas = null;
  try {
    canvas = typeof canvasFactory === 'function'
      ? canvasFactory(width, height)
      : (videoEl.ownerDocument?.createElement ? videoEl.ownerDocument.createElement('canvas') : null);
    if (!canvas) return null;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, width, height);
    const dataUrl = typeof canvas.toDataURL === 'function' ? canvas.toDataURL('image/jpeg', q) : '';
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
    const comma = dataUrl.indexOf(',');
    const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
    const bytes = Math.max(0, Math.floor(b64.replace(/=+$/, '').length * 3 / 4));
    recordDiagEvent({
      kind: 'camera', ok: true, totalMs: Math.max(0, Date.now() - t0), reqBytes: bytes,
      detail: `group-call 抓帧 ${width}×${height} JPEG (${(bytes / 1024).toFixed(1)} KB)`
    });
    return dataUrl;
  } catch (err) {
    recordDiagEvent({ kind: 'camera', ok: false, totalMs: Math.max(0, Date.now() - t0), error: String(err?.message || err) });
    return null;
  } finally {
    if (canvas) { try { canvas.width = 0; canvas.height = 0; } catch {} canvas = null; }
  }
}

export function buildEphemeralVideoAttachment(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  return {
    type: 'image', name: '实时视频画面帧.jpg', mime: 'image/jpeg',
    dataUrl, ephemeral: true, source: 'group-video-frame'
  };
}

export async function acquireMobileCameraStream({ facing = 'user', mediaDevices = globalThis.navigator?.mediaDevices } = {}) {
  if (!mediaDevices?.getUserMedia) return null;
  const mode = facing === 'environment' ? 'environment' : 'user';
  try {
    return await mediaDevices.getUserMedia(buildCameraConstraints(mode));
  } catch (err) {
    if (err?.name === 'OverconstrainedError' || err?.name === 'ConstraintNotSatisfiedError') {
      return mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { ideal: 15 } },
        audio: false
      });
    }
    throw err;
  }
}
