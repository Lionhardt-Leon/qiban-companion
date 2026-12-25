import { PortraitPlayer } from './player.mjs';

const send = data => (
  parent !== window
    ? parent.postMessage({ source: 'qiban-stage2d', ...data }, location.origin)
    : window.webkit?.messageHandlers?.qibanStage?.postMessage(data)
);

let loadToken;
let hostPaused = false;
let pageHidden = false;

const player = new PortraitPlayer(document.querySelector('canvas'), {
  onStatus: text => {
    document.querySelector('#status').textContent = text;
  },
  onReady: data => send({ type: 'ready', ...data, ...(loadToken ? { loadToken } : {}) })
});

const syncPause = () => {
  player.pause(hostPaused || pageHidden || Boolean(document.hidden));
};

window.QibanPortrait = {
  player,
  performance:()=>player.performance(),
  async receive(m) {
    if (m.type === 'load') {
      loadToken = m.loadToken;
      if (typeof m.paused === 'boolean') {
        hostPaused = m.paused;
        syncPause();
      }
      await player.load(m.model, m.base);
      syncPause();
    } else if (m.type === 'speechLevel') {
      player.level(m.value);
    } else if (m.type === 'expression') {
      player.expression(m.name, m.once);
    } else if (m.type === 'mood') {
      player.mood(m.value);
    } else if (m.type === 'pause') {
      hostPaused = m.value !== false;
      syncPause();
    } else if (m.type === 'dispose') {
      hostPaused = true;
      player.dispose();
    }
  }
};

addEventListener('message', e => {
  if (e.source === parent && e.origin === location.origin) {
    window.QibanPortrait.receive(e.data?.qibanStageCommand || e.data)
      .catch(err => send({ type: 'error', message: err.message }));
  }
});

document.addEventListener('visibilitychange', syncPause);
addEventListener('pagehide', () => {
  pageHidden = true;
  syncPause();
});
addEventListener('pageshow', () => {
  pageHidden = false;
  syncPause();
});
syncPause();
send({ type: 'hostReady' });

let pDown = null;
const cvs = document.querySelector('canvas');
if (cvs) {
  cvs.addEventListener('pointerdown', e => {
    pDown = { x: e.clientX, y: e.clientY, at: performance.now() };
  });
  cvs.addEventListener('pointerup', e => {
    if (!pDown) return;
    if (Math.hypot(e.clientX - pDown.x, e.clientY - pDown.y) < 12 && performance.now() - pDown.at < 350) {
      send({ type: 'blankTap' });
    }
    pDown = null;
  });
  cvs.addEventListener('pointercancel', () => {
    pDown = null;
  });
}
