/* Fault-tolerant protocol validator for qiban-chart/1 and qiban-widget/1 (zero DOM). */

import { compileChartExpr } from './chart_expr_eval.js';
import {
  evaluateChartData,
  getInitialControlValues,
  isSafeChartImgRef,
  parseRelaxedJson,
  sanitizeStr,
  toFinite,
  validateWidgetSpec
} from './chart_json_repair.js';

export { evaluateChartData, getInitialControlValues, parseRelaxedJson, validateWidgetSpec };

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

function normalizeIdentAlias(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return [];
  const out = [];
  const exact = s.replace(/[^\p{L}\p{N}_]/gu, '');
  if (exact && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(exact)) out.push(exact);
  const under = s.replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '');
  if (under && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(under) && !out.includes(under)) out.push(under);
  return out;
}

function collectControlAliases(raw, primaryId) {
  const seen = new Set([primaryId]);
  const out = [];
  for (const field of [raw.id, raw.key, raw.name, raw.label]) {
    for (const cand of normalizeIdentAlias(field)) {
      if (!seen.has(cand)) {
        seen.add(cand);
        out.push(cand);
      }
    }
  }
  return out;
}

function normalizeOptionValue(rawVal, fallbackIdx) {
  if (typeof rawVal === 'boolean') return rawVal ? 1 : 0;
  const num = toFinite(rawVal, null);
  if (num !== null) return num;
  const s = sanitizeStr(rawVal, 40);
  return s || fallbackIdx;
}

function normalizeControl(raw, idx) {
  if (!raw || typeof raw !== 'object') return null;
  const rawKey = sanitizeStr(raw.id || raw.key || raw.name || `ctrl_${idx + 1}`, 40);
  const id = rawKey.replace(/[^\p{L}\p{N}_]/gu, '_') || `ctrl_${idx + 1}`;
  const label = sanitizeStr(raw.label || raw.name || id, 40);
  const aliases = collectControlAliases(raw, id);
  const kind = String(raw.type || 'slider').toLowerCase();
  if (kind === 'toggle' || kind === 'switch') {
    return { id, aliases, type: 'toggle', label, default: Boolean(raw.default) };
  }
  if (kind === 'segmented' || kind === 'select') {
    const rawOpts = Array.isArray(raw.options) ? raw.options : [];
    const rawVals = Array.isArray(raw.values) ? raw.values : null;
    const options = rawOpts.slice(0, 8).map((opt, oi) => {
      if (opt && typeof opt === 'object') {
        const val = opt.value !== undefined ? normalizeOptionValue(opt.value, oi) : oi;
        return { label: sanitizeStr(opt.label ?? opt.value, 24, `项${oi + 1}`), value: val, index: oi };
      }
      const mapped = rawVals && oi < rawVals.length ? rawVals[oi] : opt;
      const value = normalizeOptionValue(mapped, oi);
      return { label: sanitizeStr(opt, 24, `项${oi + 1}`), value, index: oi };
    });
    if (!options.length) return null;
    const rawDef = raw.default;
    const matched = options.find(
      o => o.value === rawDef || String(o.value) === String(rawDef ?? '') || o.label === String(rawDef ?? '') || o.index === rawDef
    );
    const defVal = matched ? matched.value : options[0].value;
    return { id, aliases, type: 'segmented', label, options, default: defVal };
  }
  const min = toFinite(raw.min, 0);
  const rawMax = toFinite(raw.max, 100);
  const max = rawMax > min ? rawMax : min + 10;
  const step = Math.max(0.0001, toFinite(raw.step, (max - min) >= 20 ? 1 : 0.1));
  const def = Math.min(max, Math.max(min, toFinite(raw.default, min)));
  return { id, aliases, type: 'slider', label, min, max, step, default: def, unit: sanitizeStr(raw.unit, 16) };
}

function measureValueMapLen(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 0;
  return Math.max(0, ...Object.values(raw).map(v => (Array.isArray(v) ? v.length : 0)));
}

function measurePresetLen(obj) {
  if (!obj || typeof obj !== 'object') return 0;
  let max = 0;
  const scan = node => {
    if (Array.isArray(node)) {
      if (node.length && typeof node[0] !== 'object') max = Math.max(max, node.length);
      else for (const it of node) scan(it);
    } else if (node && typeof node === 'object') {
      for (const v of Object.values(node)) scan(v);
    }
  };
  scan(obj);
  return max;
}

function normalizeValueMap(raw, dimCount) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  let count = 0;
  for (const [k, arr] of Object.entries(raw)) {
    if (!Array.isArray(arr)) continue;
    const key = sanitizeStr(k, 40);
    if (!key) continue;
    out[key] = Array.from({ length: dimCount }, (_, i) => toFinite(arr[i], 0));
    count++;
  }
  return count > 0 ? out : null;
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
  const rawType = String(obj.type || obj.defaultView || obj.chartType || 'bar').toLowerCase();
  const type = TYPE_ALIASES[rawType] || 'bar';
  if (!TYPE_ALIASES[rawType]) warnings.push(`未知图表类型 "${obj.type || obj.defaultView || obj.chartType}"，已回退为 bar`);

  const rawSeries = Array.isArray(obj.series) ? obj.series.filter(s => s && typeof s === 'object') : [];
  if (!rawSeries.length) return { ok: false, spec: null, warnings, error: '图表缺少有效的 series 数据' };
  const rawLabels = Array.isArray(obj.labels) ? obj.labels : (Array.isArray(obj.xAxis) ? obj.xAxis : []);
  const maxLen = Math.max(
    rawLabels.length,
    measurePresetLen(obj.datasetsByControl),
    measurePresetLen(obj.presets),
    ...rawSeries.map(s => Math.max(
      Array.isArray(s.values) ? s.values.length : measureValueMapLen(s.values),
      Array.isArray(s.data) ? s.data.length : measureValueMapLen(s.data),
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
    const seriesImgRaw = sanitizeStr(s.img ?? s.avatar, 300);
    const safeSeriesImg = isSafeChartImgRef(seriesImgRaw) ? seriesImgRaw : '';
    if (!entityMap.has(entityId)) {
      const auto = { id: entityId, name: sanitizeStr(s.name || entityId, 36), img: safeSeriesImg, color: ACCENT_SLOTS[entities.length % ACCENT_SLOTS.length] };
      entityMap.set(entityId, auto);
      entities.push(auto);
    } else if (safeSeriesImg && !entityMap.get(entityId).img) {
      entityMap.get(entityId).img = safeSeriesImg;
    }
    const rawVals = Array.isArray(s.values) ? s.values : (Array.isArray(s.data) ? s.data : null);
    const hasStaticValues = Boolean(rawVals && rawVals.length > 0);
    const values = Array.from({ length: dimCount }, (_, i) => toFinite(rawVals?.[i], 0));
    const valueMap = normalizeValueMap(s.values, dimCount) || normalizeValueMap(s.data, dimCount);
    const exprs = Array.isArray(s.exprs)
      ? Array.from({ length: dimCount }, (_, i) => (s.exprs[i] != null && String(s.exprs[i]).trim() !== '' ? String(s.exprs[i]).trim() : ''))
      : null;
    const singleExprRaw = s.expr ?? s.formula ?? '';
    const expr = typeof singleExprRaw === 'string' && singleExprRaw.trim() ? singleExprRaw.trim() : '';
    if (exprs) {
      for (const ex of exprs) {
        if (ex) compileChartExpr(ex);
      }
    }
    if (expr) compileChartExpr(expr);
    return { entity: entityId, values, hasStaticValues, valueMap, exprs, expr };
  });

  const rawViews = Array.isArray(obj.views) && obj.views.length ? obj.views : DEFAULT_VIEWS_MAP[type];
  const views = [...new Set([type, ...rawViews.map(v => TYPE_ALIASES[String(v || '').toLowerCase()]).filter(Boolean)])];
  const controls = (Array.isArray(obj.controls) ? obj.controls : []).slice(0, 8).map(normalizeControl).filter(Boolean);
  const summary = obj.summary && typeof obj.summary === 'object'
    ? { mode: obj.summary.mode === 'total' ? 'total' : 'delta', unit: sanitizeStr(obj.summary.unit, 16), label: sanitizeStr(obj.summary.label, 32) }
    : null;
  const datasetsByControl = obj.datasetsByControl && typeof obj.datasetsByControl === 'object' && !Array.isArray(obj.datasetsByControl)
    ? obj.datasetsByControl : null;
  const presets = obj.presets && typeof obj.presets === 'object' && !Array.isArray(obj.presets)
    ? obj.presets : null;
  const rawHero = sanitizeStr(obj.heroImg ?? obj.coverImg ?? obj.image, 300);
  const heroImg = isSafeChartImgRef(rawHero) ? rawHero : '';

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
      heroImg,
      labels,
      entities,
      controls,
      series,
      datasetsByControl,
      presets,
      summary
    }
  };
}
