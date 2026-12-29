/* Apple-Weather-inspired dual-theme interactive qiban-widget/1 weather renderer (zero global document, zero innerHTML). */

import { validateWidgetSpec } from './chart_spec_validator.js';
import { renderRichFallback } from './chart_block_controls.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(doc, tag, className = '', text = '') {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

function svgEl(doc, tag, attrs = {}, text = '') {
  const node = doc.createElementNS ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (text !== '') node.textContent = text;
  return node;
}

const ICON_PATHS = Object.freeze({
  sun: [['circle', { cx: 12, cy: 12, r: 4.5, fill: 'currentColor' }], ['path', { d: 'M12 2.5v2.2M12 19.3v2.2M4.8 4.8l1.6 1.6M17.6 17.6l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.8 19.2l1.6-1.6M17.6 6.4l1.6-1.6', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round' }]],
  'partly-cloudy': [['circle', { cx: 9, cy: 8.5, r: 3.3, fill: '#FBBF24' }], ['path', { d: 'M7.5 18.5h9.2a3.3 3.3 0 0 0 .4-6.5A4.6 4.6 0 0 0 8.3 10.6a3.4 3.4 0 0 0-.8 7.9Z', fill: 'currentColor' }]],
  cloudy: [['path', { d: 'M6.8 18h10.4a3.5 3.5 0 0 0 .4-6.9A5 5 0 0 0 8 9.7a3.8 3.8 0 0 0-1.2 8.3Z', fill: 'currentColor' }]],
  rain: [['path', { d: 'M6.5 14.5h10.8a3.2 3.2 0 0 0 .3-6.4A4.6 4.6 0 0 0 8.6 7a3.5 3.5 0 0 0-2.1 7.5Z', fill: 'currentColor' }], ['path', { d: 'M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3', stroke: '#60A5FA', 'stroke-width': 1.8, 'stroke-linecap': 'round' }]],
  storm: [['path', { d: 'M6.5 14h10.8a3.2 3.2 0 0 0 .3-6.3A4.5 4.5 0 0 0 8.6 6.6a3.5 3.5 0 0 0-2.1 7.4Z', fill: 'currentColor' }], ['path', { d: 'M12.6 14.5l-2 4h2.2l-1.2 3.2 3.8-4.8h-2.2l1.2-2.4Z', fill: '#FBBF24' }]],
  snow: [['path', { d: 'M6.5 14.5h10.8a3.2 3.2 0 0 0 .3-6.4A4.6 4.6 0 0 0 8.6 7a3.5 3.5 0 0 0-2.1 7.5Z', fill: 'currentColor' }], ['circle', { cx: 8.5, cy: 18.5, r: 1.2, fill: '#93C5FD' }], ['circle', { cx: 12.2, cy: 19.6, r: 1.2, fill: '#93C5FD' }], ['circle', { cx: 15.8, cy: 18.4, r: 1.2, fill: '#93C5FD' }]],
  fog: [['path', { d: 'M4 9.5h16M3 13.5h18M5.5 17.5h13', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.85 }]],
  wind: [['path', { d: 'M3 9.5h11a2.2 2.2 0 1 0-2.2-2.2M3 13.5h15a2.4 2.4 0 1 1-2.4 2.4M5 17.5h7', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round' }]],
  night: [['path', { d: 'M15.8 15.6A6.4 6.4 0 0 1 8.4 8.2a6.5 6.5 0 1 0 7.4 7.4Z', fill: 'currentColor' }]]
});

function createWeatherIcon(doc, kind = 'sun', size = 24) {
  const svg = svgEl(doc, 'svg', {
    class: `qw-icon is-${kind}`,
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    'aria-hidden': 'true'
  });
  for (const [tag, attrs] of ICON_PATHS[kind] || ICON_PATHS.sun) {
    svg.appendChild(svgEl(doc, tag, attrs));
  }
  return svg;
}

function aqiDescriptor(aqi) {
  if (aqi <= 50) return { label: '优', cls: 'is-good' };
  if (aqi <= 100) return { label: '良', cls: 'is-fair' };
  if (aqi <= 150) return { label: '轻度', cls: 'is-warn' };
  return { label: '污染', cls: 'is-bad' };
}

function formatTemp(t) {
  return t === null || t === undefined ? '--' : `${Math.round(t)}°`;
}

let wxGradSeq = 1;

function buildSmoothSvgPath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)} L${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
  }
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = ((pts[i].x + pts[i + 1].x) / 2).toFixed(1);
    const my = ((pts[i].y + pts[i + 1].y) / 2).toFixed(1);
    d += ` Q${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)} ${mx},${my}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L${last.x.toFixed(1)},${last.y.toFixed(1)}`;
}

function buildHourlyStrip(doc, hourly) {
  const sec = el(doc, 'div', 'qw-section qw-hourly-sec');
  const head = el(doc, 'div', 'qw-sec-head');
  head.append(
    el(doc, 'span', 'qw-sec-title', `${hourly.length} 小时趋势`),
    el(doc, 'span', 'qw-sec-hint', '左右滑动查看逐时趋势')
  );
  const wrap = el(doc, 'div', 'qw-hourly-wrap');
  const scroller = el(doc, 'div', 'qw-hourly-scroll qiban-wx-hourly');
  const colW = 54;
  const padX = 24;
  const svgW = Math.max(280, padX * 2 + Math.max(0, hourly.length - 1) * colW);
  const svgH = 126;
  const temps = hourly.map(h => h.tempC);
  const lo = Math.min(...temps);
  const hi = Math.max(...temps);
  const span = Math.max(2, hi - lo);
  const topY = 28;
  const botY = 66;
  const yOf = t => botY - ((t - lo) / span) * (botY - topY);

  const svg = svgEl(doc, 'svg', { class: 'qw-hourly-svg', width: svgW, height: svgH, viewBox: `0 0 ${svgW} ${svgH}` });
  const gradId = `qwAreaGrad_${wxGradSeq++}`;
  const defs = svgEl(doc, 'defs');
  const lg = svgEl(doc, 'linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' });
  lg.append(
    svgEl(doc, 'stop', { offset: '0%', 'stop-color': 'var(--accent)', 'stop-opacity': '0.32' }),
    svgEl(doc, 'stop', { offset: '100%', 'stop-color': 'var(--accent)', 'stop-opacity': '0.0' })
  );
  defs.appendChild(lg);
  svg.appendChild(defs);

  const pts = hourly.map((h, i) => ({ x: padX + i * colW, y: yOf(h.tempC), h }));
  if (pts.length > 1) {
    const lineD = buildSmoothSvgPath(pts);
    const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${botY + 14} L${pts[0].x.toFixed(1)},${botY + 14} Z`;
    svg.appendChild(svgEl(doc, 'path', { d: areaD, class: 'qw-curve-area', fill: `url(#${gradId})` }));
    svg.appendChild(svgEl(doc, 'path', { d: lineD, class: 'qw-curve-line' }));
  }

  for (const p of pts) {
    svg.appendChild(svgEl(doc, 'circle', { cx: p.x, cy: p.y, r: 3.6, class: 'qw-curve-dot' }));
    svg.appendChild(svgEl(doc, 'text', { x: p.x, y: p.y - 9, 'text-anchor': 'middle', class: 'qw-svg-temp' }, formatTemp(p.h.tempC)));
    if (p.h.pop > 0) {
      const barH = Math.max(3, Math.round((p.h.pop / 100) * 18));
      svg.appendChild(svgEl(doc, 'rect', { x: p.x - 6, y: 99 - barH, width: 12, height: barH, rx: 3, class: 'qw-pop-bar' }));
      svg.appendChild(svgEl(doc, 'text', { x: p.x, y: 110, 'text-anchor': 'middle', class: 'qw-svg-pop' }, `${p.h.pop}%`));
    }
    svg.appendChild(svgEl(doc, 'text', { x: p.x, y: 123, 'text-anchor': 'middle', class: 'qw-svg-time' }, p.h.time));
  }
  scroller.appendChild(svg);
  wrap.appendChild(scroller);
  sec.append(head, wrap);
  return sec;
}

function buildDailyList(doc, daily) {
  const sec = el(doc, 'div', 'qw-section qw-daily-sec');
  const head = el(doc, 'div', 'qw-sec-head');
  head.append(
    el(doc, 'span', 'qw-sec-title', `未来 ${daily.length} 天预报`),
    el(doc, 'span', 'qw-sec-hint', '点击每日条目展开详情')
  );
  const list = el(doc, 'div', 'qw-daily-list');
  const weekMin = Math.min(...daily.map(d => d.minC));
  const weekMax = Math.max(...daily.map(d => d.maxC));
  const span = Math.max(1, weekMax - weekMin);

  for (const day of daily) {
    const item = el(doc, 'div', 'qw-day-item');
    const rowBtn = el(doc, 'button', 'qw-day-btn qiban-wx-day-row');
    rowBtn.type = 'button';
    rowBtn.setAttribute('aria-expanded', 'false');

    const dayLabel = el(doc, 'span', 'qw-day-name', day.weekday);
    const iconBox = el(doc, 'span', 'qw-day-icon-wrap');
    iconBox.appendChild(createWeatherIcon(doc, day.icon, 18));
    if (day.pop >= 10) iconBox.appendChild(el(doc, 'span', 'qw-day-pop', `${day.pop}%`));

    const minTxt = el(doc, 'span', 'qw-day-min', formatTemp(day.minC));
    const track = el(doc, 'span', 'qw-range-track');
    const fill = el(doc, 'span', 'qw-range-fill');
    const leftPct = Math.max(0, Math.min(92, ((day.minC - weekMin) / span) * 100));
    const widthPct = Math.max(8, Math.min(100 - leftPct, ((day.maxC - day.minC) / span) * 100));
    fill.style.left = `${leftPct.toFixed(1)}%`;
    fill.style.width = `${widthPct.toFixed(1)}%`;
    track.appendChild(fill);
    const maxTxt = el(doc, 'span', 'qw-day-max', formatTemp(day.maxC));
    rowBtn.append(dayLabel, iconBox, minTxt, track, maxTxt);

    const detail = el(doc, 'div', 'qw-day-detail');
    detail.hidden = true;
    const spread = Math.round((day.maxC - day.minC) * 10) / 10;
    const parts = [
      day.date ? `日期 ${day.date}` : '',
      `天气 ${day.condition}`,
      `昼夜温差 ${spread}°C`,
      `降水概率 ${day.pop}%`
    ].filter(Boolean);
    detail.textContent = parts.join(' · ');

    rowBtn.addEventListener('click', () => {
      const open = detail.hidden;
      detail.hidden = !open;
      item.classList.toggle('is-open', open);
      rowBtn.setAttribute('aria-expanded', String(open));
    });
    item.append(rowBtn, detail);
    list.appendChild(item);
  }
  sec.append(head, list);
  return sec;
}

export function mountWeatherWidget(hostEl, rawOrSpec, options = {}) {
  const doc = options.doc || hostEl?.ownerDocument;
  if (!hostEl || !doc) return { ok: false, error: '缺少挂载容器' };
  const validated = validateWidgetSpec(rawOrSpec);
  if (!validated.ok) {
    renderRichFallback(hostEl, doc, '数据卡片', validated.error, typeof rawOrSpec === 'string' ? rawOrSpec : JSON.stringify(rawOrSpec, null, 2));
    return { ok: false, error: validated.error };
  }

  const spec = validated.spec;
  const cur = spec.current;
  const card = el(doc, 'section', `qiban-weather-card qiban-wx-card is-${cur.icon}`);
  card.setAttribute('aria-label', `${spec.location} 天气卡片`);

  const top = el(doc, 'div', 'qw-top');
  const locWrap = el(doc, 'div', 'qw-loc-wrap');
  locWrap.appendChild(el(doc, 'h4', 'qw-location', spec.location));
  if (spec.updatedAt) locWrap.appendChild(el(doc, 'span', 'qw-updated', spec.updatedAt));
  const sourceBadge = el(doc, 'span', 'qw-source-badge', spec.source);
  top.append(locWrap, sourceBadge);

  const hero = el(doc, 'div', 'qw-hero');
  const tempMain = el(doc, 'div', 'qw-temp-main', formatTemp(cur.tempC));
  const condWrap = el(doc, 'div', 'qw-cond-wrap');
  const condRow = el(doc, 'div', 'qw-cond-row');
  condRow.append(createWeatherIcon(doc, cur.icon, 26), el(doc, 'span', 'qw-cond-text', cur.condition));
  condWrap.appendChild(condRow);
  if (spec.daily.length) {
    condWrap.appendChild(el(doc, 'div', 'qw-hilo', `最高 ${formatTemp(spec.daily[0].maxC)} · 最低 ${formatTemp(spec.daily[0].minC)}`));
  }
  hero.append(tempMain, condWrap);

  const metrics = el(doc, 'div', 'qw-metrics');
  if (cur.feelsLikeC !== null) metrics.appendChild(el(doc, 'span', 'qw-metric-pill', `体感 ${formatTemp(cur.feelsLikeC)}`));
  if (cur.humidity !== null) metrics.appendChild(el(doc, 'span', 'qw-metric-pill', `湿度 ${cur.humidity}%`));
  if (cur.windKmh !== null) metrics.appendChild(el(doc, 'span', 'qw-metric-pill', `风速 ${cur.windKmh} km/h`));
  if (cur.aqi !== null) {
    const q = aqiDescriptor(cur.aqi);
    metrics.appendChild(el(doc, 'span', `qw-metric-pill qw-aqi ${q.cls}`, `AQI ${cur.aqi} · ${q.label}`));
  }

  card.append(top, hero);
  if (metrics.childNodes.length) card.appendChild(metrics);
  if (spec.advice) card.appendChild(el(doc, 'p', 'qw-advice', spec.advice));
  if (spec.hourly.length) card.appendChild(buildHourlyStrip(doc, spec.hourly));
  if (spec.daily.length) card.appendChild(buildDailyList(doc, spec.daily));

  hostEl.replaceChildren(card);
  return { ok: true, spec, redraw() {}, destroy() {} };
}
