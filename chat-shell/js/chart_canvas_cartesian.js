/* High-DPI Canvas 2D cartesian charts (grouped bar, line/area), nice ticks, hit-test & tooltip (zero global document). */

import { hexToRgba, resolveEntityColor } from './chart_canvas_core.js';
import { buildChartTooltipModel, hitTestChartPoints } from './chart_block_controls.js';
import { drawAxisLabel, drawChartTooltip, drawRoundedTopBar } from './chart_canvas_tooltip.js';

export { buildChartTooltipModel, drawChartTooltip, hitTestChartPoints };

export function computeNiceTicks(rawMin, rawMax, targetCount = 5) {
  let lo = Number.isFinite(rawMin) ? Math.min(0, rawMin) : 0;
  let hi = Number.isFinite(rawMax) ? Math.max(0, rawMax) : 10;
  if (hi - lo < 1e-6) hi = lo + 10;
  const rough = (hi - lo) / Math.max(2, targetCount - 1);
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  const step = (norm <= 1 ? 1 : (norm <= 2 ? 2 : (norm <= 2.5 ? 2.5 : (norm <= 5 ? 5 : 10)))) * mag;
  const min = Math.floor(lo / step) * step;
  const max = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = min; v <= max + step * 0.001; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
  }
  return { min, max, step, ticks };
}

export function formatAxisNum(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${Number((n / 1_000_000).toFixed(1))}M`;
  if (abs >= 10_000) return `${Number((n / 1_000).toFixed(1))}k`;
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(1)));
}

function drawCartesianFrame(ctx, layout, labels, tickInfo, palette) {
  const { width, height } = layout;
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.font = '500 10.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const maxTickW = Math.max(24, ...tickInfo.ticks.map(t => ctx.measureText(formatAxisNum(t)).width));
  const pad = { top: 24, right: 14, bottom: 44, left: Math.min(64, Math.ceil(maxTickW + 12)) };
  const plotW = Math.max(80, width - pad.left - pad.right);
  const plotH = Math.max(80, height - pad.top - pad.bottom);
  const span = Math.max(1e-6, tickInfo.max - tickInfo.min);
  const yOf = v => pad.top + plotH - ((v - tickInfo.min) / span) * plotH;

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const tv of tickInfo.ticks) {
    const y = yOf(tv);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.strokeStyle = Math.abs(tv) < 1e-9 ? palette.axis : palette.grid;
    ctx.lineWidth = Math.abs(tv) < 1e-9 ? 1.2 : 1;
    ctx.stroke();
    ctx.fillStyle = palette.muted;
    ctx.fillText(formatAxisNum(tv), pad.left - 7, y);
  }
  const count = labels.length;
  const maxVisible = Math.max(2, Math.floor(plotW / 48));
  return {
    pad, plotW, plotH, yOf, zeroY: yOf(0),
    stride: Math.max(1, Math.ceil(count / maxVisible)),
    maxChars: Math.max(3, Math.floor((plotW / Math.min(count, maxVisible)) / 10))
  };
}

export function renderBarChart(ctx, layout, data, palette, state = {}) {
  const labels = data.labels || [];
  const rows = data.rows || [];
  const hits = [];
  const allVals = rows.flatMap(r => r.values).filter(Number.isFinite);
  const frame = drawCartesianFrame(ctx, layout, labels, computeNiceTicks(Math.min(0, ...allVals), Math.max(0, ...allVals)), palette);
  if (!labels.length || !rows.length) return hits;

  const groupW = frame.plotW / labels.length;
  const usableW = Math.min(groupW * 0.76, Math.max(18, rows.length * 32));
  const gap = rows.length > 1 ? Math.min(5, usableW * 0.08) : 0;
  const barW = Math.max(4, (usableW - gap * (rows.length - 1)) / rows.length);
  const showBarValues = labels.length * rows.length <= 12 && barW >= 14;
  const unitSuffix = state.unit && String(state.unit).length <= 3 ? String(state.unit) : '';

  labels.forEach((label, lIdx) => {
    const gx = frame.pad.left + lIdx * groupW + (groupW - usableW) / 2;
    if (state.activeHit?.labelIndex === lIdx) {
      ctx.fillStyle = hexToRgba(palette.slots?.accent1 || '#DFC191', 0.08);
      ctx.fillRect(frame.pad.left + lIdx * groupW + 2, frame.pad.top, Math.max(4, groupW - 4), frame.plotH);
    }
    rows.forEach((row, eIdx) => {
      const val = row.values[lIdx] ?? 0;
      const color = resolveEntityColor(row.entity.color, eIdx, palette);
      const bx = gx + eIdx * (barW + gap);
      const vy = frame.yOf(val);
      const topY = Math.min(vy, frame.zeroY);
      const barH = Math.max(1.5, Math.abs(frame.zeroY - vy));
      const active = state.activeHit?.entityIndex === eIdx && state.activeHit?.labelIndex === lIdx;

      drawRoundedTopBar(ctx, bx, val >= 0 ? topY : frame.zeroY, barW, val >= 0 ? barH : -barH, 5);
      const grad = ctx.createLinearGradient(0, topY, 0, topY + barH);
      grad.addColorStop(0, hexToRgba(color, active ? 1.0 : 0.94));
      grad.addColorStop(1, hexToRgba(color, active ? 0.80 : 0.64));
      ctx.fillStyle = grad;
      ctx.fill();
      if (active) {
        ctx.strokeStyle = palette.text;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      if (showBarValues) {
        ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = val >= 0 ? 'bottom' : 'top';
        ctx.fillStyle = palette.text;
        const vyText = val >= 0 ? Math.max(13, topY - 4) : Math.min(frame.pad.top + frame.plotH - 2, topY + barH + 3);
        ctx.fillText(`${formatAxisNum(val)}${unitSuffix}`, bx + barW / 2, vyText);
      }
      hits.push({
        kind: 'bar', x: bx, y: topY, w: barW, h: barH, cx: bx + barW / 2, cy: vy,
        entityIndex: eIdx, labelIndex: lIdx, label, entityName: row.entity.name, value: val, color
      });
    });
    if (lIdx % frame.stride === 0 || lIdx === labels.length - 1) {
      ctx.font = '500 10.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.muted;
      drawAxisLabel(ctx, label, frame.pad.left + lIdx * groupW + groupW / 2, frame.pad.top + frame.plotH + 8, frame.maxChars);
    }
  });
  return hits;
}

function traceSmoothCurve(ctx, pts) {
  ctx.beginPath();
  if (!pts.length) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2 || !ctx.quadraticCurveTo) {
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

export function renderLineChart(ctx, layout, data, palette, state = {}) {
  const labels = data.labels || [];
  const rows = data.rows || [];
  const hits = [];
  const allVals = rows.flatMap(r => r.values).filter(Number.isFinite);
  const frame = drawCartesianFrame(ctx, layout, labels, computeNiceTicks(Math.min(...allVals, 0), Math.max(...allVals, 10)), palette);
  if (!labels.length || !rows.length) return hits;

  const stepX = labels.length > 1 ? frame.plotW / (labels.length - 1) : 0;
  const xOf = i => (labels.length > 1 ? frame.pad.left + i * stepX : frame.pad.left + frame.plotW / 2);

  if (state.activeHit && typeof state.activeHit.labelIndex === 'number') {
    const cx = xOf(state.activeHit.labelIndex);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = palette.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, frame.pad.top);
    ctx.lineTo(cx, frame.pad.top + frame.plotH);
    ctx.stroke();
    ctx.restore();
  }

  rows.forEach((row, eIdx) => {
    const color = resolveEntityColor(row.entity.color, eIdx, palette);
    const pts = row.values.map((v, i) => ({ x: xOf(i), y: frame.yOf(v), v }));
    if (rows.length <= 3 && pts.length > 1) {
      const grad = ctx.createLinearGradient(0, frame.pad.top, 0, frame.pad.top + frame.plotH);
      grad.addColorStop(0, hexToRgba(color, 0.26));
      grad.addColorStop(1, hexToRgba(color, 0.0));
      traceSmoothCurve(ctx, pts);
      ctx.lineTo(pts[pts.length - 1].x, frame.pad.top + frame.plotH);
      ctx.lineTo(pts[0].x, frame.pad.top + frame.plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
    traceSmoothCurve(ctx, pts);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    pts.forEach((p, lIdx) => {
      const active = state.activeHit?.entityIndex === eIdx && state.activeHit?.labelIndex === lIdx;
      ctx.beginPath();
      ctx.arc(p.x, p.y, active ? 5.2 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = active ? color : palette.bg;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = active ? 2.2 : 2;
      ctx.stroke();
      hits.push({
        kind: 'point', x: p.x, y: p.y, entityIndex: eIdx, labelIndex: lIdx,
        label: labels[lIdx], entityName: row.entity.name, value: p.v, color
      });
    });
  });

  ctx.font = '500 10.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.muted;
  labels.forEach((label, i) => {
    if (i % frame.stride === 0 || i === labels.length - 1) {
      const tx = Math.max(frame.pad.left + 12, Math.min(layout.width - 14, xOf(i)));
      drawAxisLabel(ctx, label, tx, frame.pad.top + frame.plotH + 8, frame.maxChars);
    }
  });
  return hits;
}
