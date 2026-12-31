/* Interactive qiban-chart/1 block renderer: views, legend, Canvas/table stage & live controls (zero global document). */

import { evaluateChartData, getInitialControlValues, validateChartSpec } from './chart_spec_validator.js';
import {
  buildChartCsv, buildControlsPanel, createDomNode,
  renderRichFallback, renderSortableTable
} from './chart_block_controls.js';
import { buildCardHeroBanner, buildChartExportButtons, buildEntityLegend } from './chart_block_chrome.js';
import {
  renderPieChart, renderRadarChart, resolveChartPalette, resolveEntityColor, setupHiDpiCanvas
} from './chart_canvas_core.js';
import { drawChartTooltip, hitTestChartPoints, renderBarChart, renderLineChart } from './chart_canvas_cartesian.js';

export { renderRichFallback };

const VIEW_LABELS = Object.freeze({
  radar: '雷达', bar: '柱状', line: '折线', pie: '环形', table: '表格'
});

export function mountChartBlock(hostEl, rawOrSpec, options = {}) {
  const doc = options.doc || hostEl?.ownerDocument;
  if (!hostEl || !doc) return { ok: false, error: '缺少挂载容器' };
  const validated = validateChartSpec(rawOrSpec);
  if (!validated.ok) {
    const rawStr = typeof rawOrSpec === 'string' ? rawOrSpec : JSON.stringify(rawOrSpec, null, 2);
    renderRichFallback(hostEl, doc, '交互图表', validated.error, rawStr);
    return { ok: false, error: validated.error };
  }

  const spec = validated.spec;
  const state = {
    view: spec.type,
    controls: getInitialControlValues(spec),
    hiddenIds: new Set(),
    activeHit: null,
    sort: { col: -1, dir: 0 },
    lastHits: [],
    evaluated: null,
    offscreen: false,
    rafId: 0
  };

  const card = createDomNode(doc, 'section', 'qiban-chart-card');
  card.setAttribute('aria-label', spec.title);

  const head = createDomNode(doc, 'div', 'qiban-chart-head');
  const titleWrap = createDomNode(doc, 'div', 'qiban-chart-title-wrap');
  titleWrap.appendChild(createDomNode(doc, 'h4', 'qiban-chart-title', spec.title));
  if (spec.subtitle) titleWrap.appendChild(createDomNode(doc, 'p', 'qiban-chart-sub', spec.subtitle));

  const tools = createDomNode(doc, 'div', 'qiban-chart-tools');
  const viewBtns = new Map();
  let viewGroup = null;
  if (spec.views.length > 1) {
    viewGroup = createDomNode(doc, 'div', 'qiban-chart-views');
    viewGroup.setAttribute('role', 'tablist');
    for (const v of spec.views) {
      const btn = createDomNode(doc, 'button', 'qiban-chart-pill', VIEW_LABELS[v] || v);
      btn.type = 'button';
      btn.dataset.chartView = v;
      btn.hidden = false;
      btn.setAttribute('role', 'tab');
      btn.addEventListener('click', e => {
        e?.stopPropagation?.();
        state.view = v;
        state.activeHit = null;
        state.offscreen = false;
        redraw();
      });
      viewBtns.set(v, btn);
      viewGroup.appendChild(btn);
    }
    tools.appendChild(viewGroup);
  }

  const stage = createDomNode(doc, 'div', 'qiban-chart-stage');
  const canvas = createDomNode(doc, 'canvas', 'qiban-chart-canvas');
  const summaryBar = createDomNode(doc, 'div', 'qiban-chart-summary');
  summaryBar.hidden = true;
  const diagBar = createDomNode(doc, 'div', 'qiban-chart-diag');
  diagBar.hidden = true;

  const { exportWrap } = buildChartExportButtons(doc, {
    spec, state, canvas, redraw: () => redraw(), onNotice: options.onNotice,
    sourceContext: options.sourceContext, archiveFile: options.archiveFile
  });
  tools.appendChild(exportWrap);
  head.append(titleWrap, tools);

  const { legend, legendBtns } = buildEntityLegend(doc, spec, entId => {
    if (state.hiddenIds.has(entId)) state.hiddenIds.delete(entId);
    else if (spec.entities.length - state.hiddenIds.size > 1) state.hiddenIds.add(entId);
    state.activeHit = null;
    redraw();
  });

  function scheduleRedraw() {
    if (typeof requestAnimationFrame !== 'function') {
      redraw();
      return;
    }
    if (!state.rafId) {
      state.rafId = requestAnimationFrame(() => {
        state.rafId = 0;
        redraw();
      });
    }
  }

  const controlsWrap = buildControlsPanel(doc, spec, state.controls, (_id, _val, isLiveSlider) => {
    state.activeHit = null;
    if (isLiveSlider) scheduleRedraw();
    else redraw();
  });

  function handlePointer(e) {
    if (state.view === 'table' || !state.lastHits.length) return;
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    const hit = hitTestChartPoints(state.lastHits, e.clientX - rect.left, e.clientY - rect.top, 30);
    if (hit !== state.activeHit) {
      state.activeHit = hit;
      redraw();
    }
  }
  canvas.addEventListener('pointerdown', handlePointer);
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') handlePointer(e);
  });

  function redraw() {
    const palette = resolveChartPalette(options.themeMode || hostEl);
    state.evaluated = evaluateChartData(spec, state.controls);
    const visibleRows = state.evaluated.rows.filter(r => !state.hiddenIds.has(r.entity.id));

    for (const [v, btn] of viewBtns) {
      btn.hidden = false;
      if (viewGroup && btn.parentElement !== viewGroup) viewGroup.appendChild(btn);
      btn.classList.toggle('is-active', v === state.view);
      btn.setAttribute('aria-selected', String(v === state.view));
    }
    spec.entities.forEach((ent, idx) => {
      const btn = legendBtns.get(ent.id);
      if (!btn) return;
      btn.classList.toggle('is-muted', state.hiddenIds.has(ent.id));
      const dot = btn.querySelector('.qiban-entity-dot');
      if (dot) dot.style.backgroundColor = resolveEntityColor(ent.color, idx, palette);
    });

    if (state.evaluated.summaryItems.length) {
      summaryBar.hidden = false;
      summaryBar.replaceChildren(...state.evaluated.summaryItems.map((item, idx) => {
        const pill = createDomNode(doc, 'span', 'qiban-delta-pill', item.text);
        pill.style.borderColor = resolveEntityColor(item.color, idx, palette);
        return pill;
      }));
    } else {
      summaryBar.hidden = true;
    }

    if (state.evaluated.diagnostic) {
      diagBar.hidden = false;
      diagBar.textContent = state.evaluated.diagnostic;
    } else {
      diagBar.hidden = true;
    }

    if (state.view === 'table') {
      if (stage.style) stage.style.minHeight = '';
      renderSortableTable(stage, doc, spec, visibleRows, state.sort, col => {
        state.sort = state.sort.col === col
          ? { col, dir: state.sort.dir === 1 ? -1 : (state.sort.dir === -1 ? 0 : 1) }
          : { col, dir: 1 };
        redraw();
      });
      return;
    }
    if (state.offscreen) return;
    if (canvas.parentElement !== stage) stage.replaceChildren(canvas);
    const measuredW = stage.clientWidth || (card.clientWidth > 28 ? card.clientWidth - 28 : 0) || options.width || 340;
    const width = Math.max(240, Math.min(680, measuredW));
    const height = state.view === 'radar' || state.view === 'pie' ? 252 : 246;
    state.lastStageHeight = height;
    if (stage.style) stage.style.minHeight = `${height}px`;
    const layout = setupHiDpiCanvas(canvas, width, height, options.dpr);
    if (!layout.ctx) return;
    const payload = { labels: spec.labels, rows: visibleRows };
    const renderer = state.view === 'radar' ? renderRadarChart
      : (state.view === 'pie' ? renderPieChart
        : (state.view === 'line' ? renderLineChart : renderBarChart));
    state.lastHits = renderer(layout.ctx, layout, payload, palette, { activeHit: state.activeHit, unit: spec.unit || '' });
    if (state.activeHit) {
      drawChartTooltip(layout.ctx, layout, state.activeHit, palette, { rows: visibleRows, unit: spec.unit || '' });
    }
  }

  const heroBanner = spec.heroImg
    ? buildCardHeroBanner(doc, {
        imgRef: spec.heroImg,
        title: spec.title,
        cacheMedia: options.cacheMedia,
        resolveUrl: options.resolveUrl
      })
    : null;
  if (heroBanner) card.append(head, heroBanner, legend, stage, summaryBar, controlsWrap, diagBar);
  else card.append(head, legend, stage, summaryBar, controlsWrap, diagBar);
  hostEl.replaceChildren(card);
  redraw();

  let ro = null;
  if (typeof ResizeObserver === 'function') {
    let lastW = stage.clientWidth || 0;
    ro = new ResizeObserver(() => {
      if (!hostEl.isConnected) {
        ro.disconnect();
        return;
      }
      const nextW = stage.clientWidth || 0;
      if (nextW > 0 && Math.abs(nextW - lastW) > 6) {
        lastW = nextW;
        scheduleRedraw();
      }
    });
    ro.observe(stage);
  }

  return {
    ok: true,
    spec,
    redraw,
    setView(v) {
      state.view = v;
      state.activeHit = null;
      redraw();
    },
    setControlValue(id, val) {
      state.controls[id] = val;
      state.activeHit = null;
      redraw();
    },
    getState: () => ({ view: state.view, activeView: state.view, controls: { ...state.controls }, evaluated: state.evaluated }),
    exportCsv: () => buildChartCsv(spec, state.evaluated, state.controls),
    releaseCanvas() {
      if (state.offscreen) return;
      state.offscreen = true;
      const lockH = Math.max(160, Math.round(stage.clientHeight || state.lastStageHeight || 246));
      if (stage.style) stage.style.minHeight = `${lockH}px`;
      if (canvas.style) canvas.style.height = `${lockH}px`;
      canvas.width = 1;
      canvas.height = 1;
    },
    restoreCanvas() {
      if (!state.offscreen) return;
      state.offscreen = false;
      redraw();
    },
    destroy() {
      ro?.disconnect?.();
      if (state.rafId) cancelAnimationFrame?.(state.rafId);
    }
  };
}
