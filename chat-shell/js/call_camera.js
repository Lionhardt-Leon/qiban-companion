/* Pure zero-DOM mobile camera stream manager: lightweight 480x640@15fps constraints & leak-free track cleanup. */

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
