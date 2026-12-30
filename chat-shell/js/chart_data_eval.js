/* Dynamic chart data evaluator: mode-mapped objects, presets, single expr + x/i/n injection & fallback diagnostics (zero DOM). */

import { evalChartExpr } from './chart_expr_eval.js';

const toFiniteNum = (v, fb = 0) => {
  if (v === null || v === undefined || v === '') return fb;
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
};

export function extractAxisX(label, idx) {
  const s = String(label ?? '');
  const m = /-?(?:\d+(?:\.\d+)?|\.\d+)/.exec(s);
  if (m) {
    const n = Number(m[0]);
    if (Number.isFinite(n)) return n;
  }
  return idx + 1;
}

export function getInitialControlValues(spec) {
  const values = {};
  for (const ctrl of spec?.controls || []) {
    values[ctrl.id] = ctrl.default;
  }
  return values;
}

function buildControlContext(spec, controlValues = {}) {
  const baseVars = {};
  const varAliases = new Map();
  const keyGroups = [];

  for (const [k, v] of Object.entries(controlValues || {})) {
    baseVars[k] = v;
  }

  for (const ctrl of spec?.controls || []) {
    const hasVal = Object.prototype.hasOwnProperty.call(controlValues || {}, ctrl.id);
    const val = hasVal ? controlValues[ctrl.id] : ctrl.default;
    baseVars[ctrl.id] = val;

    const eqList = [val, String(val)];
    const ctrlKeys = [];
    const pushKey = k => {
      const s = String(k ?? '').trim();
      if (s && !ctrlKeys.includes(s)) ctrlKeys.push(s);
    };

    if (ctrl.type === 'segmented' && Array.isArray(ctrl.options)) {
      const matched = ctrl.options.find(
        o => o.value === val || String(o.value) === String(val) || o.label === String(val)
      ) || ctrl.options[0];
      if (matched) {
        pushKey(matched.value);
        pushKey(matched.label);
        pushKey(String(matched.index));
        eqList.push(matched.value, matched.label, matched.index);
      }
      keyGroups.push({ ctrlId: ctrl.id, keys: ctrlKeys });
    } else if (ctrl.type === 'toggle') {
      const on = Boolean(val);
      const tKeys = on ? ['true', '1', 'on', 'yes', '开', '开启'] : ['false', '0', 'off', 'no', '关', '关闭'];
      for (const tk of tKeys) {
        pushKey(tk);
        eqList.push(tk);
      }
      eqList.push(on ? 1 : 0, on);
      keyGroups.push({ ctrlId: ctrl.id, keys: ctrlKeys });
    }

    const names = [ctrl.id, ...(Array.isArray(ctrl.aliases) ? ctrl.aliases : [])];
    for (const alias of names) {
      if (!alias) continue;
      if (!Object.prototype.hasOwnProperty.call(baseVars, alias)) baseVars[alias] = val;
      varAliases.set(alias, eqList);
    }
  }

  const candidateKeys = [];
  const addCand = k => {
    const s = String(k ?? '').trim();
    if (s && !candidateKeys.includes(s)) candidateKeys.push(s);
  };
  for (const g of keyGroups) {
    for (const k of g.keys) addCand(k);
  }
  if (keyGroups.length >= 2) {
    for (const k1 of keyGroups[0].keys.slice(0, 3)) {
      for (const k2 of keyGroups[1].keys.slice(0, 3)) {
        addCand(`${k1}_${k2}`);
        addCand(`${k1}:${k2}`);
        addCand(`${k1}|${k2}`);
      }
    }
  }
  return { baseVars, varAliases, keyGroups, candidateKeys };
}

function lookupMapValue(obj, candidateKeys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  for (const key of candidateKeys) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
  }
  const lowerEntries = Object.entries(obj).map(([k, v]) => [k.trim().toLowerCase(), v]);
  for (const key of candidateKeys) {
    const lk = key.trim().toLowerCase();
    const hit = lowerEntries.find(([ek]) => ek === lk);
    if (hit) return hit[1];
  }
  return null;
}

function extractEntityArrayFromPreset(bucket, entity, seriesIdx) {
  if (!bucket) return null;
  if (Array.isArray(bucket)) {
    const matched = bucket.find(it => it && typeof it === 'object' && (it.entity === entity.id || it.id === entity.id || it.name === entity.name))
      || bucket[seriesIdx];
    if (Array.isArray(matched)) return matched;
    if (matched && typeof matched === 'object') {
      if (Array.isArray(matched.values)) return matched.values;
      if (Array.isArray(matched.data)) return matched.data;
    }
    return null;
  }
  if (typeof bucket === 'object') {
    if (Array.isArray(bucket.series)) return extractEntityArrayFromPreset(bucket.series, entity, seriesIdx);
    const direct = lookupMapValue(bucket, [entity.id, entity.name, String(seriesIdx)]);
    if (Array.isArray(direct)) return direct;
  }
  return null;
}

function resolveMappedSeriesValues(spec, series, entity, seriesIdx, ctx, warnings) {
  if (spec?.datasetsByControl && typeof spec.datasetsByControl === 'object') {
    for (const g of ctx.keyGroups) {
      const ctrlBucket = spec.datasetsByControl[g.ctrlId];
      if (ctrlBucket && typeof ctrlBucket === 'object') {
        const matched = lookupMapValue(ctrlBucket, g.keys);
        const arr = extractEntityArrayFromPreset(matched, entity, seriesIdx);
        if (arr) return arr;
      }
    }
    const flatHit = lookupMapValue(spec.datasetsByControl, ctx.candidateKeys);
    const flatArr = extractEntityArrayFromPreset(flatHit, entity, seriesIdx);
    if (flatArr) return flatArr;
  }
  if (spec?.presets && typeof spec.presets === 'object') {
    const presetHit = lookupMapValue(spec.presets, ctx.candidateKeys);
    const presetArr = extractEntityArrayFromPreset(presetHit, entity, seriesIdx);
    if (presetArr) return presetArr;
  }
  if (series.valueMap && typeof series.valueMap === 'object') {
    const mapped = lookupMapValue(series.valueMap, ctx.candidateKeys);
    if (Array.isArray(mapped)) return mapped;
    const firstKey = Object.keys(series.valueMap)[0];
    if (firstKey && Array.isArray(series.valueMap[firstKey])) {
      if (ctx.candidateKeys.length) {
        warnings.push(`未找到模式键 "${ctx.candidateKeys[0]}"，已回退默认分组 "${firstKey}"`);
      }
      return series.valueMap[firstKey];
    }
  }
  return null;
}

function buildSummaryItems(spec, rows) {
  const summaryItems = [];
  if (!spec?.summary || !rows.length) return summaryItems;
  const unit = spec.summary.unit || '';
  const fmt = n => `${n >= 0 ? '+' : ''}${Number(n.toFixed(1))}${unit}`;
  if (spec.summary.mode === 'delta' && rows.length >= 2) {
    const dimDiffs = [];
    for (let i = 0; i < spec.labels.length; i++) {
      const ranked = rows.map(r => ({ entity: r.entity, v: r.values[i] })).sort((a, b) => b.v - a.v);
      const diff = ranked[0].v - ranked[1].v;
      if (Math.abs(diff) >= 0.05) dimDiffs.push({ entity: ranked[0].entity, label: spec.labels[i], diff });
    }
    const picked = [];
    for (const r of rows) {
      const best = dimDiffs.filter(d => d.entity.id === r.entity.id).sort((a, b) => b.diff - a.diff)[0];
      if (best) {
        picked.push({
          entityId: best.entity.id,
          color: best.entity.color,
          text: `${best.entity.name} ${best.label} ${fmt(best.diff)}`
        });
      }
    }
    if (picked.length) {
      summaryItems.push(...picked.slice(0, 4));
    } else {
      const byTot = [...rows].sort((a, b) => b.total - a.total);
      const totDiff = byTot[0].total - byTot[1].total;
      summaryItems.push({
        entityId: byTot[0].entity.id,
        color: byTot[0].entity.color,
        text: Math.abs(totDiff) < 0.05 ? '各实体综合持平' : `${byTot[0].entity.name} 综合 ${fmt(totDiff)}`
      });
    }
  } else {
    for (const r of rows.slice(0, 4)) {
      summaryItems.push({
        entityId: r.entity.id,
        color: r.entity.color,
        text: `${r.entity.name} 合计 ${Number(r.total.toFixed(1))}${unit}`
      });
    }
  }
  return summaryItems;
}

export function evaluateChartData(spec, controlValues = {}) {
  const warnings = [];
  const entityById = new Map((spec?.entities || []).map(e => [e.id, e]));
  const ctx = buildControlContext(spec, controlValues);
  const labels = spec?.labels || [];
  const n = labels.length;

  const rows = (spec?.series || []).map((s, sIdx) => {
    const entity = entityById.get(s.entity) || { id: s.entity, name: s.entity, color: 'accent1', img: '' };
    const mappedArr = resolveMappedSeriesValues(spec, s, entity, sIdx, ctx, warnings);

    const values = labels.map((label, idx) => {
      if (mappedArr) return Math.round(toFiniteNum(mappedArr[idx], 0) * 1000) / 1000;
      const pointExpr = s.exprs?.[idx] || s.expr || '';
      if (pointExpr) {
        const pointVars = { x: extractAxisX(label, idx), i: idx, n, ...ctx.baseVars };
        const res = evalChartExpr(pointExpr, pointVars, { varAliases: ctx.varAliases });
        if (res.warnings.length) warnings.push(...res.warnings);
        if (!res.ok && s.hasStaticValues && Number.isFinite(s.values?.[idx])) {
          return Math.round(s.values[idx] * 1000) / 1000;
        }
        return Math.round(res.value * 1000) / 1000;
      }
      return toFiniteNum(s.values?.[idx], 0);
    });
    const total = Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
    return { entity, values, total };
  });

  const uniqueWarnings = [...new Set(warnings)];
  const allZero = rows.length > 0 && rows.every(r => r.values.length > 0 && r.values.every(v => Math.abs(v) < 1e-12));
  const diagnostic = allZero && uniqueWarnings.length > 0
    ? `图表公式求值异常已回退为 0：${uniqueWarnings[0]}`
    : '';
  return { rows, warnings: uniqueWarnings, summaryItems: buildSummaryItems(spec, rows), diagnostic };
}
