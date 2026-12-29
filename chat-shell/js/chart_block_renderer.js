/* Interactive qiban-chart/1 block renderer: views, legend, Canvas/table stage & live controls (zero global document). */

import { evaluateChartData, getInitialControlValues, validateChartSpec } from './chart_spec_validator.js';
import { extractChartMediaId } from './chart_json_repair.js';
import {
  buildChartCsv, buildControlsPanel, createDomNode, exportChartCsv, exportChartPng,
  renderRichFallback, renderSortableTable
} from './chart_block_controls.js';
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

  const exportWrap = createDomNode(doc, 'div', 'qiban-chart-exports');
  const btnPng = createDomNode(doc, 'button', 'qiban-chart-export-btn', 'PNG');
  btnPng.type = 'button';
  const btnCsv = createDomNode(doc, 'button', 'qiban-chart-export-btn', 'CSV');
  btnCsv.type = 'button';
  exportWrap.append(btnPng, btnCsv);
  tools.appendChild(exportWrap);
  head.append(titleWrap, tools);

  const legend = createDomNode(doc, 'div', 'qiban-chart-legend');
  const legendBtns = new Map();
  for (const ent of spec.entities) {
    const item = createDomNode(doc, 'button', 'qiban-entity-chip');
    item.type = 'button';
    item.dataset.entityId = ent.id;
    const avatarSlot = createDomNode(doc, 'span', 'qiban-entity-avatar');
    avatarSlot.dataset.entityId = ent.id;
    const mediaId = extractChartMediaId(ent.img);
    if (mediaId) {
      avatarSlot.dataset.mediaId = mediaId;
      avatarSlot.appendChild(createDomNode(doc, 'span', 'qiban-entity-dot'));
    } else if (ent.img) {
      const img = createDomNode(doc, 'img', 'qiban-entity-avatar-img');
      img.src = ent.img;
      img.alt = ent.name;
      img.loading = 'lazy';
      img.decoding = 'async';
      avatarSlot.appendChild(img);
    } else {
      avatarSlot.appendChild(createDomNode(doc, 'span', 'qiban-entity-dot'));
    }
    item.append(avatarSlot, createDomNode(doc, 'span', 'qiban-entity-name', ent.name));
    item.addEventListener('click', () => {
      if (state.hiddenIds.has(ent.id)) state.hiddenIds.delete(ent.id);
      else if (spec.entities.length - state.hiddenIds.size > 1) state.hiddenIds.add(ent.id);
      state.activeHit = null;
      redraw();
    });
    legendBtns.set(ent.id, item);
    legend.appendChild(item);
  }

  const stage = createDomNode(doc, 'div', 'qiban-chart-stage');
  const canvas = createDomNode(doc, 'canvas', 'qiban-chart-canvas');
  const summaryBar = createDomNode(doc, 'div', 'qiban-chart-summary');
  summaryBar.hidden = true;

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

  btnPng.addEventListener('click', () => {
    if (state.view === 'table' || state.offscreen) {
      state.offscreen = false;
      if (state.view === 'table') state.view = spec.views.find(v => v !== 'table') || 'bar';
      redraw();
    }
    const res = exportChartPng(canvas, spec.title, doc);
    const finish = ok => {
      btnPng.textContent = ok ? '已存 PNG' : '导出失败';
      options.onNotice?.(ok ? `已导出 ${res.filename}` : '当前环境不支持 PNG 导出');
      setTimeout(() => { btnPng.textContent = 'PNG'; }, 1500);
    };
    if (res.promise) res.promise.then(() => finish(true), () => finish(Boolean(res.fallback?.())));
    else finish(res.ok);
  });

  btnCsv.addEventListener('click', () => {
    const csv = buildChartCsv(spec, state.evaluated, state.controls);
    const res = exportChartCsv(csv, spec.title, doc);
    const finish = ok => {
      btnCsv.textContent = ok ? '已存 CSV' : '导出失败';
      options.onNotice?.(ok ? `已导出 ${res.filename}` : 'CSV 导出失败');
      setTimeout(() => { btnCsv.textContent = 'CSV'; }, 1500);
    };
    if (res.promise) res.promise.then(() => finish(true), () => finish(Boolean(res.fallback?.())));
    else finish(res.ok);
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

    if (state.view === 'table') {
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
    const height = state.view === 'radar' || state.view === 'pie' ? 248 : 232;
    const layout = setupHiDpiCanvas(canvas, width, height, options.dpr);
    if (!layout.ctx) return;
    const payload = { labels: spec.labels, rows: visibleRows };
    const renderer = state.view === 'radar' ? renderRadarChart
      : (state.view === 'pie' ? renderPieChart
        : (state.view === 'line' ? renderLineChart : renderBarChart));
    state.lastHits = renderer(layout.ctx, layout, payload, palette, { activeHit: state.activeHit });
    if (state.activeHit) {
      drawChartTooltip(layout.ctx, layout, state.activeHit, palette, { rows: visibleRows, unit: spec.unit || '' });
    }
  }

  card.append(head, legend, stage, summaryBar, controlsWrap);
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
