/* Canvas 2D chart tooltip, rounded bar path & 2-line wrapped X-axis label helpers (zero global document). */

import { resolveEntityColor } from './chart_canvas_core.js';
import { buildChartTooltipModel } from './chart_block_controls.js';

export const clipAxisText = (text, maxChars) => {
  const s = String(text || '');
  return s.length > maxChars ? `${s.slice(0, Math.max(1, maxChars - 1))}…` : s;
};

export function drawAxisLabel(ctx, text, x, y, maxChars) {
  const s = String(text || '').trim();
  if (!s) return;
  if (s.length <= maxChars) {
    ctx.fillText(s, x, y);
    return;
  }
  const split = Math.max(2, Math.min(maxChars, Math.ceil(s.length / 2)));
  ctx.fillText(s.slice(0, split), x, y);
  ctx.fillText(clipAxisText(s.slice(split), maxChars), x, y + 13);
}

export function drawRoundedTopBar(ctx, x, y, w, h, r) {
  const bh = Math.abs(h);
  const rad = Math.min(r, w / 2, bh);
  ctx.beginPath();
  if (h >= 0) {
    ctx.moveTo(x, y + bh);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + bh);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + bh - rad);
    ctx.quadraticCurveTo(x, y + bh, x + rad, y + bh);
    ctx.lineTo(x + w - rad, y + bh);
    ctx.quadraticCurveTo(x + w, y + bh, x + w, y + bh - rad);
    ctx.lineTo(x + w, y);
  }
  ctx.closePath();
}

export function drawChartTooltip(ctx, layout, hit, palette, extra = {}) {
  const model = buildChartTooltipModel(hit, extra.rows, (c, i) => resolveEntityColor(c, i, palette), extra.unit || '');
  if (!model) return null;
  ctx.font = '600 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const textWidths = [
    ctx.measureText(model.title).width,
    ...model.items.map(it => ctx.measureText(it.text).width + 14),
    ...(model.leadText ? [ctx.measureText(model.leadText).width] : [])
  ];
  const boxW = Math.min(layout.width - 12, Math.ceil(Math.max(...textWidths) + 20));
  const rowH = 16;
  const boxH = 26 + model.items.length * rowH + (model.leadText ? 17 : 2);
  const ax = hit.kind === 'bar' ? hit.cx : hit.x;
  let bx = ax + 10;
  if (bx + boxW > layout.width - 6) bx = ax - boxW - 10;
  bx = Math.max(6, Math.min(layout.width - boxW - 6, bx));
  let by = hit.y - boxH - 8;
  if (by < 6) by = Math.min(layout.height - boxH - 6, hit.y + 12);
  by = Math.max(6, by);

  ctx.save();
  ctx.fillStyle = palette.tooltipBg;
  ctx.strokeStyle = palette.tooltipBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, boxW, boxH, 8);
  else ctx.rect(bx, by, boxW, boxH);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.muted;
  ctx.font = '500 10.5px -apple-system, sans-serif';
  ctx.fillText(model.title, bx + 9, by + 6);
  model.items.forEach((it, idx) => {
    const ry = by + 22 + idx * rowH;
    ctx.fillStyle = it.color || palette.tooltipText;
    ctx.beginPath();
    ctx.arc(bx + 13, ry + 6, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.tooltipText;
    ctx.font = '600 11.5px -apple-system, sans-serif';
    ctx.fillText(it.text, bx + 22, ry);
  });
  if (model.leadText) {
    const ly = by + 24 + model.items.length * rowH;
    ctx.fillStyle = palette.slots?.accent1 || palette.tooltipText;
    ctx.font = '600 10.5px -apple-system, sans-serif';
    ctx.fillText(model.leadText, bx + 9, ly);
  }
  ctx.restore();
  return model;
}
