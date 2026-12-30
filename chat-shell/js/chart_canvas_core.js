/* High-DPI Canvas 2D chart core: dual-theme palettes, radar/pie renderers & export facade (zero global document). */

import { buildChartCsv, exportChartCsv, exportChartPng } from './chart_block_controls.js';

export { buildChartCsv, exportChartCsv, exportChartPng };

export const CHART_PALETTES = Object.freeze({
  obsidian: Object.freeze({
    mode: 'obsidian',
    bg: '#151722',
    surface: '#1C1F2E',
    grid: 'rgba(255, 255, 255, 0.10)',
    axis: 'rgba(255, 255, 255, 0.22)',
    text: '#F3F1EC',
    muted: '#9CA3B5',
    tooltipBg: '#1F2335',
    tooltipBorder: 'rgba(223, 193, 145, 0.45)',
    tooltipText: '#F3F1EC',
    slots: Object.freeze({
      accent1: '#DFC191', accent2: '#9B87F5', accent3: '#5CC8A4',
      accent4: '#F08A7A', accent5: '#66B3F2', accent6: '#E5A4CB'
    })
  }),
  paper: Object.freeze({
    mode: 'paper',
    bg: '#FFFDF9',
    surface: '#EFEAE0',
    grid: 'rgba(38, 32, 24, 0.10)',
    axis: 'rgba(38, 32, 24, 0.24)',
    text: '#221D17',
    muted: '#6F6558',
    tooltipBg: '#221D17',
    tooltipBorder: 'rgba(59, 91, 140, 0.35)',
    tooltipText: '#FFFDF9',
    slots: Object.freeze({
      accent1: '#3B5B8C', accent2: '#9D4F6E', accent3: '#2E7D63',
      accent4: '#C66A36', accent5: '#6B5B95', accent6: '#A87C38'
    })
  })
});

const SLOT_ORDER = Object.freeze(['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6']);

export function detectThemeMode(modeOrHost) {
  if (typeof modeOrHost === 'string') {
    const m = modeOrHost.trim().toLowerCase();
    return m === 'paper' || m === 'light' ? 'paper' : 'obsidian';
  }
  const attr = modeOrHost?.ownerDocument?.documentElement?.dataset?.theme || 'obsidian';
  return attr === 'paper' || attr === 'light' ? 'paper' : 'obsidian';
}

export function resolveChartPalette(modeOrHost = 'obsidian') {
  return CHART_PALETTES[detectThemeMode(modeOrHost)];
}

export function resolveEntityColor(colorToken, idx, palette) {
  if (colorToken && palette?.slots?.[colorToken]) return palette.slots[colorToken];
  if (typeof colorToken === 'string' && /^#[0-9a-f]{6}$/i.test(colorToken)) return colorToken;
  return palette?.slots?.[SLOT_ORDER[idx % SLOT_ORDER.length]] || '#DFC191';
}

export function hexToRgba(hex, alpha = 1) {
  const m = String(hex || '').match(/^#([0-9a-f]{6})$/i);
  if (!m) return `rgba(223, 193, 145, ${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function setupHiDpiCanvas(canvas, width, height, dpr) {
  const w = Math.max(200, Math.round(Number(width) || 340));
  const h = Math.max(160, Math.round(Number(height) || 240));
  // Clamp mobile DPR to 2x to cut backing-store GPU VRAM by ~56% on 3x screens.
  const ratio = Math.min(2, Math.max(1, Number(dpr || globalThis.devicePixelRatio || 1)));
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  if (canvas.style) {
    canvas.style.width = '100%';
    canvas.style.maxWidth = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if (ctx) ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width: w, height: h, dpr: ratio };
}

function clipText(text, maxChars = 10) {
  const s = String(text || '');
  return s.length > maxChars ? `${s.slice(0, maxChars - 1)}…` : s;
}

export function renderRadarChart(ctx, layout, data, palette, state = {}) {
  const { width, height } = layout;
  const labels = data.labels || [];
  const rows = data.rows || [];
  const n = labels.length;
  const hits = [];
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);
  if (!n || !rows.length) return hits;

  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = Math.max(46, Math.min(width * 0.34, height * 0.36));
  const allVals = rows.flatMap(r => r.values).filter(Number.isFinite);
  const rawMax = Math.max(10, ...allVals.map(v => Math.max(0, v)));
  const mag = 10 ** Math.floor(Math.log10(rawMax));
  const maxVal = Math.ceil(rawMax / (mag / 2)) * (mag / 2);
  const rings = 4;
  const angleOf = i => -Math.PI / 2 + (Math.PI * 2 * i) / n;

  ctx.lineWidth = 1;
  for (let r = 1; r <= rings; r++) {
    const rr = (radius * r) / rings;
    ctx.save();
    ctx.strokeStyle = r === rings ? palette.axis : palette.grid;
    if (r < rings && ctx.setLineDash) ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = angleOf(i);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  for (let i = 0; i < n; i++) {
    const a = angleOf(i);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    ctx.strokeStyle = palette.grid;
    ctx.stroke();

    const lx = cx + Math.cos(a) * (radius + 14);
    const ly = cy + Math.sin(a) * (radius + 14);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.textAlign = cos > 0.25 ? 'left' : (cos < -0.25 ? 'right' : 'center');
    ctx.textBaseline = sin > 0.35 ? 'top' : (sin < -0.35 ? 'bottom' : 'middle');
    ctx.fillStyle = palette.muted;
    ctx.fillText(clipText(labels[i], width < 320 ? 6 : 9), Math.max(8, Math.min(width - 8, lx)), Math.max(12, Math.min(height - 10, ly)));
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, sans-serif';
  ctx.fillStyle = palette.muted;
  for (let r = 2; r <= rings; r += 2) {
    ctx.fillText(String(Math.round((maxVal * r) / rings)), cx + 4, cy - (radius * r) / rings + 2);
  }

  rows.forEach((row, eIdx) => {
    const color = resolveEntityColor(row.entity.color, eIdx, palette);
    const pts = row.values.map((v, i) => {
      const ratio = Math.max(0, Math.min(1, v / maxVal));
      const a = angleOf(i);
      return { x: cx + Math.cos(a) * radius * ratio, y: cy + Math.sin(a) * radius * ratio, v };
    });
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    const isFocused = state.activeHit?.entityIndex === eIdx;
    if (typeof ctx.createRadialGradient === 'function') {
      const rg = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
      rg.addColorStop(0, hexToRgba(color, isFocused ? 0.36 : 0.24));
      rg.addColorStop(1, hexToRgba(color, isFocused ? 0.14 : 0.07));
      ctx.fillStyle = rg;
    } else {
      ctx.fillStyle = hexToRgba(color, isFocused ? 0.28 : 0.18);
    }
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = isFocused ? 2.4 : 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    pts.forEach((p, lIdx) => {
      const active = state.activeHit?.entityIndex === eIdx && state.activeHit?.labelIndex === lIdx;
      ctx.beginPath();
      ctx.arc(p.x, p.y, active ? 5.2 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = active ? color : palette.bg;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = active ? 2 : 1.8;
      ctx.stroke();
      hits.push({
        kind: 'point', x: p.x, y: p.y, entityIndex: eIdx, labelIndex: lIdx,
        label: labels[lIdx], entityName: row.entity.name, value: p.v, color
      });
    });
  });
  return hits;
}

export function renderPieChart(ctx, layout, data, palette, state = {}) {
  const { width, height } = layout;
  const labels = data.labels || [];
  const rows = data.rows || [];
  const hits = [];
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);
  if (!rows.length) return hits;

  const multiEntitySingleDim = rows.length > 1 && labels.length === 1;
  const slices = multiEntitySingleDim
    ? rows.map((r, i) => ({
        label: r.entity.name, entityName: labels[0] || '总览',
        value: Math.max(0, r.values[0] || 0), color: resolveEntityColor(r.entity.color, i, palette)
      }))
    : labels.map((lb, i) => ({
        label: lb, entityName: rows[0].entity.name,
        value: Math.max(0, rows[0].values[i] || 0), color: resolveEntityColor('', i, palette)
      }));

  const total = slices.reduce((s, item) => s + item.value, 0);
  const cx = width * 0.38;
  const cy = height / 2;
  const outerR = Math.max(44, Math.min(width * 0.28, height * 0.38));
  const innerR = outerR * 0.56;
  let angle = -Math.PI / 2;

  slices.forEach((sl, idx) => {
    const frac = total > 0 ? sl.value / total : 1 / Math.max(1, slices.length);
    const sweep = frac * Math.PI * 2;
    const mid = angle + sweep / 2;
    const active = state.activeHit?.labelIndex === idx;
    const ox = active ? Math.cos(mid) * 6 : 0;
    const oy = active ? Math.sin(mid) * 6 : 0;

    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, outerR, angle, angle + sweep);
    ctx.arc(cx + ox, cy + oy, innerR, angle + sweep, angle, true);
    ctx.closePath();
    ctx.fillStyle = sl.color;
    ctx.fill();
    ctx.strokeStyle = palette.bg;
    ctx.lineWidth = 2;
    ctx.stroke();

    const pct = Math.round(frac * 1000) / 10;
    hits.push({
      kind: 'pie', cx, cy, innerR, outerR: outerR + 8, startAngle: angle, endAngle: angle + sweep,
      x: cx + Math.cos(mid) * ((innerR + outerR) / 2), y: cy + Math.sin(mid) * ((innerR + outerR) / 2),
      entityIndex: 0, labelIndex: idx, label: sl.label, entityName: sl.entityName,
      value: sl.value, pct, color: sl.color
    });
    angle += sweep;
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const focus = state.activeHit?.kind === 'pie' ? state.activeHit : null;
  ctx.fillStyle = palette.text;
  ctx.font = '700 15px -apple-system, sans-serif';
  ctx.fillText(focus ? `${focus.pct}%` : String(Math.round(total * 10) / 10), cx, cy - 6);
  ctx.fillStyle = palette.muted;
  ctx.font = '500 10.5px -apple-system, sans-serif';
  ctx.fillText(focus ? clipText(focus.label, 8) : '合计', cx, cy + 12);

  const listX = cx + outerR + 18;
  const startY = Math.max(22, cy - (slices.length * 20) / 2);
  ctx.textAlign = 'left';
  slices.slice(0, 7).forEach((sl, idx) => {
    const y = startY + idx * 20;
    const pct = total > 0 ? Math.round((sl.value / total) * 100) : 0;
    ctx.fillStyle = sl.color;
    ctx.beginPath();
    ctx.arc(listX + 4, y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.text;
    ctx.font = '500 11px -apple-system, sans-serif';
    ctx.fillText(`${clipText(sl.label, 7)} ${pct}%`, listX + 13, y);
  });
  return hits;
}
