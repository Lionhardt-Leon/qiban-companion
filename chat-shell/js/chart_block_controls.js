/* Shared chart DOM helpers: fallback, sortable table, interactive controls & PNG/CSV export (zero global document). */

export function createDomNode(doc, tag, className = '', text = '') {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

export function renderRichFallback(hostEl, doc, label, reason, rawText) {
  const det = createDomNode(doc, 'details', 'qiban-block-fallback');
  const sum = createDomNode(doc, 'summary', 'qiban-block-fallback-sum', `${label}解析失败：${reason}`);
  const pre = createDomNode(doc, 'pre', 'qiban-block-fallback-pre');
  pre.appendChild(createDomNode(doc, 'code', '', String(rawText ?? '')));
  det.append(sum, pre);
  hostEl.replaceChildren(det);
}

export function renderSortableTable(stage, doc, spec, visibleRows, sortState, onSort) {
  const wrap = createDomNode(doc, 'div', 'qiban-chart-table-wrap');
  const table = createDomNode(doc, 'table', 'qiban-chart-table');
  const thead = createDomNode(doc, 'thead');
  const headRow = createDomNode(doc, 'tr');

  const cols = ['维度', ...visibleRows.map(r => r.entity.name)];
  cols.forEach((colTitle, cIdx) => {
    const th = createDomNode(doc, 'th');
    const arrow = sortState.col === cIdx && sortState.dir !== 0 ? (sortState.dir > 0 ? ' ▲' : ' ▼') : '';
    const btn = createDomNode(doc, 'button', 'qiban-sort-btn', `${colTitle}${arrow}`);
    btn.type = 'button';
    btn.addEventListener('click', () => onSort(cIdx));
    th.appendChild(btn);
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);

  const rowOrder = spec.labels.map((label, idx) => ({
    label,
    vals: visibleRows.map(r => r.values[idx] ?? 0)
  }));
  if (sortState.col >= 0 && sortState.dir !== 0) {
    rowOrder.sort((a, b) => {
      if (sortState.col === 0) return a.label.localeCompare(b.label, 'zh-CN') * sortState.dir;
      return ((a.vals[sortState.col - 1] ?? 0) - (b.vals[sortState.col - 1] ?? 0)) * sortState.dir;
    });
  }
  const tbody = createDomNode(doc, 'tbody');
  for (const item of rowOrder) {
    const tr = createDomNode(doc, 'tr');
    tr.appendChild(createDomNode(doc, 'td', 'qiban-table-dim', item.label));
    for (const v of item.vals) {
      tr.appendChild(createDomNode(doc, 'td', 'qiban-table-num', String(Number(Number(v).toFixed(2)))));
    }
    tbody.appendChild(tr);
  }
  table.append(thead, tbody);
  wrap.appendChild(table);
  stage.replaceChildren(wrap);
}

export function buildControlsPanel(doc, spec, controlValues, onChange) {
  const wrap = createDomNode(doc, 'div', 'qiban-chart-controls');
  wrap.hidden = !spec.controls.length;
  for (const ctrl of spec.controls) {
    const row = createDomNode(doc, 'div', `qiban-ctrl-row is-${ctrl.type}`);
    if (ctrl.type === 'slider') {
      const top = createDomNode(doc, 'div', 'qiban-ctrl-head');
      const valReadout = createDomNode(doc, 'strong', 'qiban-ctrl-val', `${controlValues[ctrl.id]}${ctrl.unit}`);
      top.append(createDomNode(doc, 'span', 'qiban-ctrl-label', ctrl.label), valReadout);
      const slider = createDomNode(doc, 'input', 'qiban-ctrl-slider');
      slider.type = 'range';
      slider.min = String(ctrl.min);
      slider.max = String(ctrl.max);
      slider.step = String(ctrl.step);
      slider.value = String(controlValues[ctrl.id]);
      slider.setAttribute('aria-label', ctrl.label);
      slider.addEventListener('input', e => {
        const nextVal = Number(e.target.value);
        controlValues[ctrl.id] = nextVal;
        valReadout.textContent = `${nextVal}${ctrl.unit}`;
        onChange(ctrl.id, nextVal, true);
      });
      row.append(top, slider);
    } else if (ctrl.type === 'segmented') {
      const segGroup = createDomNode(doc, 'div', 'qiban-ctrl-seg');
      segGroup.setAttribute('role', 'radiogroup');
      const syncFns = [];
      for (const opt of ctrl.options) {
        const b = createDomNode(doc, 'button', 'qiban-seg-btn', opt.label);
        b.type = 'button';
        b.setAttribute('role', 'radio');
        const sync = () => {
          const cur = controlValues[ctrl.id];
          const on = cur === opt.value || String(cur) === String(opt.value);
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-checked', String(on));
        };
        sync();
        b.addEventListener('click', () => {
          controlValues[ctrl.id] = opt.value;
          syncFns.forEach(fn => fn());
          onChange(ctrl.id, opt.value, false);
        });
        syncFns.push(sync);
        segGroup.appendChild(b);
      }
      row.append(createDomNode(doc, 'span', 'qiban-ctrl-label', ctrl.label), segGroup);
    } else if (ctrl.type === 'toggle') {
      const lbl = createDomNode(doc, 'label', 'qiban-ctrl-toggle');
      const cb = createDomNode(doc, 'input', 'ui-switch');
      cb.type = 'checkbox';
      cb.checked = Boolean(controlValues[ctrl.id]);
      cb.addEventListener('change', e => {
        const nextVal = Boolean(e.target.checked);
        controlValues[ctrl.id] = nextVal;
        onChange(ctrl.id, nextVal, false);
      });
      lbl.append(createDomNode(doc, 'span', 'qiban-ctrl-label', ctrl.label), cb);
      row.appendChild(lbl);
    }
    wrap.appendChild(row);
  }
  return wrap;
}

const csvCell = v => {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function buildChartCsv(spec, evaluated, controlValues = {}) {
  const rows = evaluated?.rows || [];
  const lines = [['维度', ...rows.map(r => r.entity.name)].map(csvCell).join(',')];
  (spec?.labels || []).forEach((label, idx) => {
    lines.push([label, ...rows.map(r => r.values[idx] ?? 0)].map(csvCell).join(','));
  });
  if (spec?.controls?.length) {
    lines.push('');
    lines.push(['参数', '当前值'].map(csvCell).join(','));
    for (const c of spec.controls) {
      const val = controlValues[c.id] ?? c.default;
      lines.push([c.label, `${val}${c.unit || ''}`].map(csvCell).join(','));
    }
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

function triggerDownload(href, filename, doc) {
  if (!doc?.createElement || !doc?.body) return false;
  const link = doc.createElement('a');
  link.href = href;
  link.download = filename;
  link.style.display = 'none';
  doc.body.appendChild(link);
  link.click?.();
  link.remove?.();
  return true;
}

function hasNativeFileExport() {
  const native = globalThis.window?.QibanNative;
  const caps = globalThis.window?.QibanProfile?.capabilities;
  return Boolean(native?.available && typeof native.call === 'function' && caps?.nativeFileExport === true);
}

export function exportViaNativeFileBridge({ filename, mimeType, base64, text }) {
  if (!hasNativeFileExport()) return null;
  const payload = { filename, mimeType };
  if (typeof base64 === 'string' && base64) payload.base64 = base64;
  else if (typeof text === 'string') payload.text = text;
  return globalThis.window.QibanNative.call('exportFile', payload);
}

export function exportChartPng(canvas, title = 'qiban-chart', doc = null) {
  const safeName = `${String(title || 'qiban-chart').replace(/[^\w\u4e00-\u9fa5-]+/g, '_').slice(0, 40)}.png`;
  const dataUrl = typeof canvas?.toDataURL === 'function' ? canvas.toDataURL('image/png') : '';
  if (!dataUrl) return { ok: false, dataUrl: '', filename: safeName, downloaded: false, viaNative: false };
  const base64 = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
  const nativePromise = exportViaNativeFileBridge({ filename: safeName, mimeType: 'image/png', base64 });
  if (nativePromise) {
    const fallback = () => triggerDownload(dataUrl, safeName, doc || canvas?.ownerDocument);
    return { ok: true, dataUrl, filename: safeName, downloaded: true, viaNative: true, promise: nativePromise, fallback };
  }
  const downloaded = triggerDownload(dataUrl, safeName, doc || canvas?.ownerDocument);
  return { ok: true, dataUrl, filename: safeName, downloaded, viaNative: false };
}

export function exportChartCsv(csvText, title = 'qiban-chart', doc = null) {
  const safeName = `${String(title || 'qiban-chart').replace(/[^\w\u4e00-\u9fa5-]+/g, '_').slice(0, 40)}.csv`;
  if (!csvText) return { ok: false, csvText: '', filename: safeName, downloaded: false, viaNative: false };
  const fallback = () => {
    let ok = false;
    if (typeof Blob === 'function' && typeof URL?.createObjectURL === 'function' && doc) {
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      ok = triggerDownload(url, safeName, doc);
      setTimeout(() => URL.revokeObjectURL?.(url), 1000);
    }
    if (!ok && globalThis.navigator?.clipboard?.writeText) {
      void globalThis.navigator.clipboard.writeText(csvText).catch(() => {});
    }
    return ok;
  };
  const nativePromise = exportViaNativeFileBridge({ filename: safeName, mimeType: 'text/csv;charset=utf-8', text: csvText });
  if (nativePromise) {
    return { ok: true, csvText, filename: safeName, downloaded: true, viaNative: true, promise: nativePromise, fallback };
  }
  const downloaded = fallback();
  return { ok: true, csvText, filename: safeName, downloaded, viaNative: false };
}

export function buildChartTooltipModel(hit, rows = [], resolveColor = null, unit = '') {
  if (!hit) return null;
  const suffix = unit ? String(unit) : '';
  if (hit.kind !== 'pie' && Array.isArray(rows) && rows.length > 1 && typeof hit.labelIndex === 'number') {
    const items = rows.slice(0, 6).map((r, idx) => ({
      entityName: r.entity.name,
      value: Number(r.values[hit.labelIndex] ?? 0),
      color: typeof resolveColor === 'function' ? resolveColor(r.entity.color, idx) : (hit.color || '')
    }));
    const ranked = [...items].sort((a, b) => b.value - a.value);
    const diff = ranked[0].value - ranked[1].value;
    const leadText = Math.abs(diff) >= 0.05
      ? `领先：${ranked[0].entityName} +${Number(diff.toFixed(1))}${suffix}`
      : '该维度持平';
    return {
      title: hit.label,
      multi: true,
      items: items.map(it => ({
        color: it.color,
        text: `${it.entityName}: ${Number(it.value.toFixed(2))}${suffix}`
      })),
      leadText
    };
  }
  const valStr = typeof hit.pct === 'number'
    ? `${Number(Number(hit.value).toFixed(2))}${suffix} (${hit.pct}%)`
    : `${Number(Number(hit.value).toFixed(2))}${suffix}`;
  return {
    title: hit.label,
    multi: false,
    items: [{ color: hit.color, text: `${hit.entityName}: ${valStr}` }],
    leadText: ''
  };
}

export function hitTestChartPoints(hits, px, py, maxDist = 28) {
  if (!Array.isArray(hits) || !hits.length) return null;
  for (const h of hits) {
    if (h.kind === 'bar' && px >= h.x - 3 && px <= h.x + h.w + 3 && py >= h.y - 6 && py <= h.y + h.h + 6) return h;
    if (h.kind === 'pie') {
      const dist = Math.hypot(px - h.cx, py - h.cy);
      if (dist >= h.innerR - 4 && dist <= h.outerR) {
        let ang = Math.atan2(py - h.cy, px - h.cx);
        if (ang < -Math.PI / 2) ang += Math.PI * 2;
        if (ang >= h.startAngle && ang <= h.endAngle) return h;
      }
    }
  }
  let best = null;
  let bestDist = maxDist;
  for (const h of hits) {
    const d = Math.hypot(px - (h.kind === 'bar' ? h.cx : h.x), py - (h.kind === 'bar' ? h.cy : h.y));
    if (d < bestDist) {
      bestDist = d;
      best = h;
    }
  }
  return best;
}
