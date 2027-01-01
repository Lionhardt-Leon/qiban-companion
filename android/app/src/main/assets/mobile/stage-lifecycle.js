(() => {
  'use strict';

  /**
   * Lazy stage iframe lifecycle manager for Android home surface.
   * Ensures 2D portrait stage is never pre-mounted on pure 3D startup, disposes outgoing
   * 2D/3D WebGL contexts cleanly on switch or critical memory pressure, and reapplies
   * 2D thermal FPS budgets whenever a 2D stage mounts.
   */
  let activeKind = 'none';
  let activeFile = '';
  let unloadedForMemory = false;
  let lastStage2dBudget = { thermal: 'nominal', maxFPS: 30 };

  function getFrame() {
    return document.querySelector('#model');
  }

  function disposeStageWindow(win) {
    if (!win) return;
    try {
      if (win.QibanPortrait) {
        const p1 = win.QibanPortrait.receive?.({ type: 'pause', value: true });
        if (p1 && typeof p1.catch === 'function') p1.catch(() => {});
        const p2 = win.QibanPortrait.receive?.({ type: 'dispose' });
        if (p2 && typeof p2.catch === 'function') p2.catch(() => {});
        win.QibanPortrait.player?.dispose?.();
      } else if (win.SnowbreakHost) {
        win.SnowbreakHost.receive({ type: 'pause' });
        win.SnowbreakHost.receive({ type: 'dispose' });
      }
    } catch (error) {
      if (error?.name !== 'SecurityError') {
        throw error;
      }
    }
  }

  function teardown(options = {}) {
    const markUnloaded = Boolean(options.markUnloaded);
    const frame = getFrame();
    if (frame) {
      try {
        disposeStageWindow(frame.contentWindow);
      } catch {
        // Ignore teardown faults on already-navigated frames.
      }
      try {
        frame.src = 'about:blank';
      } catch {}
      if (typeof frame.remove === 'function') {
        frame.remove();
      } else if (frame.parentElement && typeof frame.parentElement.removeChild === 'function') {
        frame.parentElement.removeChild(frame);
      }
    }
    activeKind = 'none';
    if (markUnloaded) {
      unloadedForMemory = true;
    } else {
      activeFile = '';
      unloadedForMemory = false;
    }
  }

  function resolveStageUrl(file) {
    if (file.startsWith('portrait:')) {
      return '/presentation/index.html';
    }
    return '/stage/' + (file.endsWith('.json') ? 'generic.html' : 'index.html');
  }

  function mount(file) {
    if (!file) return null;
    const nextKind = file.startsWith('portrait:') ? 'portrait' : '3d';
    const nextUrl = resolveStageUrl(file);
    teardown({ markUnloaded: false });

    const frame = document.createElement('iframe');
    frame.id = 'model';
    frame.title = '本地角色';
    frame.dataset.stageKind = nextKind;
    if (document.body && typeof document.body.prepend === 'function') {
      document.body.prepend(frame);
    } else if (document.body) {
      document.body.appendChild(frame);
    }
    frame.src = nextUrl;

    activeKind = nextKind;
    activeFile = file;
    unloadedForMemory = false;
    return frame;
  }

  function applyStoredPortraitBudget() {
    if (activeKind !== 'portrait') return;
    const frame = getFrame();
    const win = frame?.contentWindow;
    if (!win) return;
    const maxFPS = Math.max(15, Math.min(30, Number(lastStage2dBudget.maxFPS) || 30));
    const thermal = String(lastStage2dBudget.thermal || 'nominal');
    try {
      if (win.QibanPortrait?.player) {
        win.QibanPortrait.player.maxFPS = maxFPS;
      }
      if (win.QibanPortrait) {
        win.QibanPortrait.thermal = thermal;
      }
    } catch {}
    try {
      win.postMessage({
        qibanStageCommand: {
          type: 'stage2dBudget',
          maxFPS,
          thermal
        }
      }, location.origin);
    } catch {}
  }

  function updateBudget(budget = {}) {
    const nextFps = Number(budget.stage2dMaxFps ?? budget.maxFPS);
    if (Number.isFinite(nextFps) && nextFps > 0) {
      lastStage2dBudget.maxFPS = Math.max(15, Math.min(30, Math.round(nextFps)));
    }
    if (typeof budget.thermal === 'string' && budget.thermal) {
      lastStage2dBudget.thermal = budget.thermal;
    }
    applyStoredPortraitBudget();
  }

  function restoreToBody() {
    const frame = getFrame();
    if (frame && document.body && frame.parentElement !== document.body) {
      if (typeof document.body.moveBefore === 'function') {
        document.body.moveBefore(frame, document.body.firstChild);
      } else if (typeof document.body.prepend === 'function') {
        document.body.prepend(frame);
      } else {
        document.body.appendChild(frame);
      }
      if (typeof frame.removeAttribute === 'function') {
        frame.removeAttribute('style');
      }
    }
  }

  const NON_BLOCKING_PANES = new Set([
    'actions', 'images', 'greetings', 'persona-transfer', 'display-menu', 'appearance'
  ]);

  function isStagePaused({ stageSuspended = false, panelOpen = false, currentPane = '' } = {}) {
    const blocking = Boolean(panelOpen && !NON_BLOCKING_PANES.has(currentPane));
    return Boolean(stageSuspended || document.hidden || blocking);
  }

  function state() {
    const frame = getFrame();
    return {
      kind: activeKind,
      file: activeFile,
      mounted: Boolean(frame),
      portraitMounted: activeKind === 'portrait' && Boolean(frame),
      stage3dMounted: activeKind === '3d' && Boolean(frame),
      unloadedForMemory
    };
  }

  window.QibanStageLifecycle = {
    getFrame,
    mount,
    teardown,
    disposeStageWindow,
    updateBudget,
    applyStoredPortraitBudget,
    restoreToBody,
    isStagePaused,
    state
  };
})();
