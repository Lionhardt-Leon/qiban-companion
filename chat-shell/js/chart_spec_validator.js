/* Fault-tolerant protocol validator for qiban-chart/1 and qiban-widget/1 (zero DOM). */

import { compileChartExpr } from './chart_expr_eval.js';
import {
  evaluateChartData,
  formatWeatherHour,
  formatWeatherUpdatedAt,
  formatWeatherWeekday,
  getInitialControlValues,
  isSafeChartImgRef,
  normalizeWeatherIcon,
  normalizeWeatherLocation,
  normalizeWeatherSource,
  parseRelaxedJson,
  sanitizeStr,
  toFinite
} from './chart_json_repair.js';

export { evaluateChartData, getInitialControlValues, parseRelaxedJson };

export const CHART_TYPES = Object.freeze(['radar', 'bar', 'line', 'pie', 'table']);
export const ACCENT_SLOTS = Object.freeze(['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6']);

const TYPE_ALIASES = Object.freeze({
  radar: 'radar', bar: 'bar', column: 'bar', line: 'line', area: 'line',
  pie: 'pie', donut: 'pie', doughnut: 'pie', table: 'table'
});
const DEFAULT_VIEWS_MAP = Object.freeze({
  radar: ['radar', 'bar', 'table'],
  bar: ['bar', 'line', 'table'],
  line: ['line', 'bar', 'table'],
  pie: ['pie', 'bar', 'table'],
  table: ['table', 'bar']
});
const HEX_RE = /^#[0-9a-f]{6}$/i;

function normalizeControl(raw, idx) {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeStr(raw.id || `ctrl_${idx + 1}`, 40).replace(/[^A-Za-z0-9_]/g, '_') || `ctrl_${idx + 1}`;
  const label = sanitizeStr(raw.label || id, 40);
  const kind = String(raw.type || 'slider').toLowerCase();
  if (kind === 'toggle' || kind === 'switch') {
    return { id, type: 'toggle', label, default: Boolean(raw.default) };
  }
  if (kind === 'segmented' || kind === 'select') {
    const rawOpts = Array.isArray(raw.options) ? raw.options : [];
    const rawVals = Array.isArray(raw.values) ? raw.values : null;
    const options = rawOpts.slice(0, 8).map((opt, oi) => {
      if (opt && typeof opt === 'object') {
        return { label: sanitizeStr(opt.label ?? opt.value, 24, `项${oi + 1}`), value: toFinite(opt.value, oi) };
      }
      const mapped = rawVals && oi < rawVals.length ? rawVals[oi] : opt;
      const value = typeof mapped === 'boolean' ? (mapped ? 1 : 0) : toFinite(mapped, oi);
      return { label: sanitizeStr(opt, 24, `项${oi + 1}`), value };
    });
    if (!options.length) return null;
    const matched = options.find(o => o.value === raw.default || o.label === String(raw.default ?? ''));
    const defVal = matched ? matched.value : toFinite(raw.default, options[0].value);
    return { id, type: 'segmented', label, options, default: defVal };
  }
  const min = toFinite(raw.min, 0);
  const rawMax = toFinite(raw.max, 100);
  const max = rawMax > min ? rawMax : min + 10;
  const step = Math.max(0.0001, toFinite(raw.step, (max - min) >= 20 ? 1 : 0.1));
  const def = Math.min(max, Math.max(min, toFinite(raw.default, min)));
  return { id, type: 'slider', label, min, max, step, default: def, unit: sanitizeStr(raw.unit, 16) };
}

export function validateChartSpec(rawOrObj) {
  const parsed = parseRelaxedJson(rawOrObj);
  if (!parsed.ok) return { ok: false, spec: null, warnings: parsed.warnings, error: parsed.error };
  const obj = parsed.value;
  const warnings = [...parsed.warnings];
  const schema = sanitizeStr(obj.schema, 40, 'qiban-chart/1');
  if (!schema.startsWith('qiban-chart/')) {
    return { ok: false, spec: null, warnings, error: `协议不匹配：期望 qiban-chart/1，实际 ${schema}` };
  }
  const rawType = String(obj.type || obj.chartType || 'bar').toLowerCase();
  const type = TYPE_ALIASES[rawType] || 'bar';
  if (!TYPE_ALIASES[rawType]) warnings.push(`未知图表类型 "${obj.type || obj.chartType}"，已回退为 bar`);

  const rawSeries = Array.isArray(obj.series) ? obj.series.filter(s => s && typeof s === 'object') : [];
  if (!rawSeries.length) return { ok: false, spec: null, warnings, error: '图表缺少有效的 series 数据' };
  const rawLabels = Array.isArray(obj.labels) ? obj.labels : (Array.isArray(obj.xAxis) ? obj.xAxis : []);
  const maxLen = Math.max(
    rawLabels.length,
    ...rawSeries.map(s => Math.max(
      Array.isArray(s.values) ? s.values.length : (Array.isArray(s.data) ? s.data.length : 0),
      Array.isArray(s.exprs) ? s.exprs.length : 0
    ))
  );
  if (maxLen <= 0) return { ok: false, spec: null, warnings, error: '图表缺少维度标签与数据点' };

  const dimCount = Math.min(24, maxLen);
  const labels = Array.from({ length: dimCount }, (_, i) => sanitizeStr(rawLabels[i], 28, `维度 ${i + 1}`));
  const entityMap = new Map();
  const entities = [];
  for (const [idx, e] of (Array.isArray(obj.entities) ? obj.entities : []).filter(x => x && typeof x === 'object').slice(0, 8).entries()) {
    const id = sanitizeStr(e.id || `e${idx + 1}`, 40);
    const colRaw = sanitizeStr(e.color, 24);
    const color = ACCENT_SLOTS.includes(colRaw) || HEX_RE.test(colRaw) ? colRaw : ACCENT_SLOTS[idx % ACCENT_SLOTS.length];
    const imgRaw = sanitizeStr(e.img, 300);
    const item = { id, name: sanitizeStr(e.name || id, 36), img: isSafeChartImgRef(imgRaw) ? imgRaw : '', color };
    entityMap.set(id, item);
    entities.push(item);
  }

  const series = rawSeries.slice(0, 8).map((s, idx) => {
    const entityId = sanitizeStr(s.entity || s.id || s.name || entities[idx]?.id || `e${idx + 1}`, 40);
    if (!entityMap.has(entityId)) {
      const auto = { id: entityId, name: sanitizeStr(s.name || entityId, 36), img: '', color: ACCENT_SLOTS[entities.length % ACCENT_SLOTS.length] };
      entityMap.set(entityId, auto);
      entities.push(auto);
    }
    const rawVals = Array.isArray(s.values) ? s.values : (Array.isArray(s.data) ? s.data : []);
    const values = Array.from({ length: dimCount }, (_, i) => toFinite(rawVals[i], 0));
    const exprs = Array.isArray(s.exprs)
      ? Array.from({ length: dimCount }, (_, i) => (s.exprs[i] != null && String(s.exprs[i]).trim() !== '' ? String(s.exprs[i]).trim() : ''))
      : null;
    if (exprs) {
      for (const ex of exprs) {
        if (ex) compileChartExpr(ex);
      }
    }
    return { entity: entityId, values, exprs };
  });

  const rawViews = Array.isArray(obj.views) && obj.views.length ? obj.views : DEFAULT_VIEWS_MAP[type];
  const views = [...new Set([type, ...rawViews.map(v => TYPE_ALIASES[String(v || '').toLowerCase()]).filter(Boolean)])];
  const controls = (Array.isArray(obj.controls) ? obj.controls : []).slice(0, 8).map(normalizeControl).filter(Boolean);
  const summary = obj.summary && typeof obj.summary === 'object'
    ? { mode: obj.summary.mode === 'total' ? 'total' : 'delta', unit: sanitizeStr(obj.summary.unit, 16), label: sanitizeStr(obj.summary.label, 32) }
    : null;

  return {
    ok: true,
    error: '',
    warnings,
    spec: {
      schema: 'qiban-chart/1',
      type,
      views,
      title: sanitizeStr(obj.title, 72, '交互数据图表'),
      subtitle: sanitizeStr(obj.subtitle || obj.source?.label, 120),
      unit: sanitizeStr(obj.unit || obj.summary?.unit, 16),
      labels,
      entities,
      controls,
      series,
      summary
    }
  };
}

export function validateWidgetSpec(rawOrObj) {
  const parsed = parseRelaxedJson(rawOrObj);
  if (!parsed.ok) return { ok: false, spec: null, warnings: parsed.warnings, error: parsed.error };
  const obj = parsed.value;
  const warnings = [...parsed.warnings];
  const schema = sanitizeStr(obj.schema, 40, 'qiban-widget/1');
  if (!schema.startsWith('qiban-widget/')) {
    return { ok: false, spec: null, warnings, error: `协议不匹配：期望 qiban-widget/1，实际 ${schema}` };
  }
  const kind = sanitizeStr(obj.kind, 32).toLowerCase();
  if (kind !== 'weather') return { ok: false, spec: null, warnings, error: `暂不支持的组件类型：${kind || '未指定'}` };

  const cur = obj.current && typeof obj.current === 'object' ? obj.current : {};
  const cond = sanitizeStr(cur.condition, 32, '晴');
  const hum = toFinite(cur.humidity, null);
  const wind = toFinite(cur.windKmh ?? cur.wind, null);
  const aqi = toFinite(cur.aqi, null);
  const current = {
    tempC: toFinite(cur.tempC ?? cur.temp, null),
    feelsLikeC: toFinite(cur.feelsLikeC ?? cur.feelsLike, null),
    condition: cond,
    icon: normalizeWeatherIcon(cur.icon, cond),
    humidity: hum === null ? null : Math.max(0, Math.min(100, Math.round(hum))),
    windKmh: wind === null ? null : Math.max(0, Math.round(wind * 10) / 10),
    aqi: aqi === null ? null : Math.max(0, Math.round(aqi))
  };

  const rawHourly = Array.isArray(obj.hourly) ? obj.hourly : (Array.isArray(obj.hourly24) ? obj.hourly24 : []);
  const hourly = rawHourly.slice(0, 24).map((h, i) => {
    const tempC = h && typeof h === 'object' ? toFinite(h.tempC ?? h.temp, null) : null;
    if (tempC === null) return null;
    return {
      time: formatWeatherHour(h.time, i),
      tempC,
      pop: Math.max(0, Math.min(100, Math.round(toFinite(h.pop ?? h.precipProb, 0))))
    };
  }).filter(Boolean);

  const daily = (Array.isArray(obj.daily) ? obj.daily : []).slice(0, 10).map((d, i) => {
    if (!d || typeof d !== 'object') return null;
    const rawMin = toFinite(d.minC ?? d.tempMinC ?? d.min, null);
    const rawMax = toFinite(d.maxC ?? d.tempMaxC ?? d.max, null);
    if (rawMin === null && rawMax === null) return null;
    const lo = rawMin ?? rawMax;
    const hi = rawMax ?? rawMin;
    const dCond = sanitizeStr(d.condition, 24, '多云');
    const date = sanitizeStr(d.date, 20);
    return {
      date,
      weekday: formatWeatherWeekday(d.weekday, date, i),
      minC: Math.min(lo, hi),
      maxC: Math.max(lo, hi),
      condition: dCond,
      icon: normalizeWeatherIcon(d.icon, dCond),
      pop: Math.max(0, Math.min(100, Math.round(toFinite(d.pop ?? d.precipProb, 0))))
    };
  }).filter(Boolean);

  if (current.tempC === null && !hourly.length && !daily.length) {
    return { ok: false, spec: null, warnings, error: '天气卡片缺少 current、hourly 与 daily 有效数据' };
  }
  return {
    ok: true,
    error: '',
    warnings,
    spec: {
      schema: 'qiban-widget/1',
      kind: 'weather',
      location: normalizeWeatherLocation(obj.location),
      updatedAt: formatWeatherUpdatedAt(obj.updatedAt || cur.observedAt),
      source: normalizeWeatherSource(obj.source, obj.provider),
      current,
      hourly,
      daily,
      advice: sanitizeStr(obj.advice, 200)
    }
  };
}
