/* Relaxed LLM JSON fault-tolerant repair & chart series evaluation helpers (zero DOM). */

import { evalChartExpr } from './chart_expr_eval.js';

export function sanitizeStr(v, maxLen = 120, fallback = '') {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, maxLen) : fallback;
}

export function toFinite(v, fallback = null) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function repairJsonSource(raw) {
  const src = String(raw ?? '').replace(/^\uFEFF/, '').trim();
  const warnings = [];
  let out = '';
  let i = 0;
  let inQuote = '';
  const stack = [];
  while (i < src.length) {
    const ch = src[i];
    if (inQuote) {
      if (ch === '\\' && i + 1 < src.length) {
        const next = src[i + 1];
        out += (inQuote === "'" && next === "'") ? "'" : ch + next;
        i += 2;
        continue;
      }
      if (ch === inQuote) {
        out += '"';
        inQuote = '';
        i++;
        continue;
      }
      if (inQuote === "'" && ch === '"') out += '\\"';
      else if (ch === '\n') out += '\\n';
      else if (ch !== '\r') out += ch;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (ch === "'") warnings.push('已自动将单引号归一化为标准双引号');
      inQuote = ch;
      out += '"';
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end >= 0 ? end + 2 : src.length;
      continue;
    }
    if (ch === '{' || ch === '[') {
      stack.push(ch === '{' ? '}' : ']');
      out += ch;
      i++;
      continue;
    }
    if (ch === '}' || ch === ']') {
      const trimmed = out.replace(/,\s*$/, '');
      if (trimmed !== out) warnings.push('已自动清除多余尾逗号');
      out = trimmed + ch;
      if (stack.length && stack[stack.length - 1] === ch) stack.pop();
      i++;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const word = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(src.slice(i))[0];
      const after = src.slice(i + word.length).trimStart();
      if (after.startsWith(':') && !['true', 'false', 'null'].includes(word)) {
        out += `"${word}"`;
      } else {
        out += word;
      }
      i += word.length;
      continue;
    }
    out += ch;
    i++;
  }
  if (inQuote) {
    out += '"';
    warnings.push('检测到未闭合字符串，已尝试尾部补全');
  }
  if (stack.length) {
    out = out.replace(/,\s*$/, '');
    while (stack.length) out += stack.pop();
    warnings.push('检测到未闭合括号，已尝试容错补全');
  }
  return { text: out, warnings };
}

export function parseRelaxedJson(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return { ok: true, value: raw, warnings: [], error: '' };
  }
  const src = String(raw ?? '').replace(/^\uFEFF/, '').trim();
  if (!src) return { ok: false, value: null, warnings: [], error: '内容为空' };
  try {
    const direct = JSON.parse(src);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return { ok: true, value: direct, warnings: [], error: '' };
    }
    return { ok: false, value: null, warnings: [], error: '根节点必须为 JSON 对象' };
  } catch {
    const { text, warnings } = repairJsonSource(src);
    try {
      const fixed = JSON.parse(text);
      if (fixed && typeof fixed === 'object' && !Array.isArray(fixed)) {
        return { ok: true, value: fixed, warnings: [...new Set(warnings)], error: '' };
      }
      return { ok: false, value: null, warnings, error: '修复后的根节点非 JSON 对象' };
    } catch (err) {
      return { ok: false, value: null, warnings, error: `JSON 解析失败：${err?.message || '语法损坏或未闭合'}` };
    }
  }
}

export function getInitialControlValues(spec) {
  const values = {};
  for (const ctrl of spec?.controls || []) {
    values[ctrl.id] = ctrl.default;
  }
  return values;
}

export function evaluateChartData(spec, controlValues = {}) {
  const warnings = [];
  const entityById = new Map((spec?.entities || []).map(e => [e.id, e]));
  const rows = (spec?.series || []).map(s => {
    const entity = entityById.get(s.entity) || { id: s.entity, name: s.entity, color: 'accent1', img: '' };
    const values = (spec.labels || []).map((_, idx) => {
      const expr = s.exprs?.[idx];
      if (expr) {
        const res = evalChartExpr(expr, controlValues);
        if (res.warnings.length) warnings.push(...res.warnings);
        return Math.round(res.value * 1000) / 1000;
      }
      return toFinite(s.values?.[idx], 0);
    });
    const total = Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
    return { entity, values, total };
  });

  const summaryItems = [];
  if (spec?.summary && rows.length) {
    const unit = spec.summary.unit || '';
    const fmt = n => `${n >= 0 ? '+' : ''}${Number(n.toFixed(1))}${unit}`;
    if (spec.summary.mode === 'delta' && rows.length >= 2) {
      const dimDiffs = [];
      for (let i = 0; i < spec.labels.length; i++) {
        const ranked = rows.map(r => ({ entity: r.entity, v: r.values[i] })).sort((a, b) => b.v - a.v);
        const diff = ranked[0].v - ranked[1].v;
        if (Math.abs(diff) >= 0.05) {
          dimDiffs.push({ entity: ranked[0].entity, label: spec.labels[i], diff });
        }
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
  }
  return { rows, warnings: [...new Set(warnings)], summaryItems };
}

const WEEKDAY_CN = Object.freeze(['周日', '周一', '周二', '周三', '周四', '周五', '周六']);

export function normalizeWeatherIcon(rawIcon, condition = '') {
  const text = `${String(rawIcon || '')} ${String(condition || '')}`.toLowerCase();
  if (/storm|thunder|雷/.test(text)) return 'storm';
  if (/snow|sleet|雪|冰雹/.test(text)) return 'snow';
  if (/rain|drizzle|shower|雨/.test(text)) return 'rain';
  if (/fog|mist|haze|雾|霾/.test(text)) return 'fog';
  if (/wind|gale|风/.test(text)) return 'wind';
  if (/partly|few|scattered|多云|晴间/.test(text)) return 'partly-cloudy';
  if (/cloud|overcast|阴/.test(text)) return 'cloudy';
  if (/night|moon|夜/.test(text)) return 'night';
  return 'sun';
}

export function formatWeatherHour(rawTime, idx) {
  const s = sanitizeStr(rawTime, 32);
  const hm = /T(\d{2}:\d{2})/.exec(s);
  return hm ? hm[1] : (s.slice(0, 16) || `${String(idx).padStart(2, '0')}:00`);
}

export function formatWeatherUpdatedAt(rawTime, nowDate = new Date()) {
  const s = sanitizeStr(rawTime, 40);
  if (!s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2})/.exec(s);
  if (!m) return s;
  const yr = Number(m[1]);
  const mo = Number(m[2]);
  const day = Number(m[3]);
  const hm = m[4];
  if (
    nowDate instanceof Date && !Number.isNaN(nowDate.getTime())
    && nowDate.getFullYear() === yr && nowDate.getMonth() + 1 === mo && nowDate.getDate() === day
  ) {
    return `今日 ${hm}`;
  }
  return `${mo}月${day}日 ${hm}`;
}

export function formatWeatherWeekday(rawWeekday, dateStr, idx) {
  if (rawWeekday) return sanitizeStr(rawWeekday, 16);
  if (idx === 0) return '今天';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || ''));
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!Number.isNaN(d.getTime())) return WEEKDAY_CN[d.getDay()];
  }
  return `第${idx + 1}天`;
}

export function normalizeWeatherLocation(loc) {
  if (loc && typeof loc === 'object') {
    const name = sanitizeStr(loc.name, 40);
    const region = sanitizeStr(loc.region, 30);
    if (name && region && region !== name && !region.startsWith(name)) return `${name} · ${region}`;
    return name || region || '当前位置';
  }
  return sanitizeStr(loc, 60, '当前位置');
}

export function normalizeWeatherSource(rawSrc, rawProvider) {
  const s = sanitizeStr(rawSrc || rawProvider, 32);
  if (!s) return '天气实况';
  if (s.toLowerCase() === 'open-meteo') return 'Open-Meteo';
  if (s.toLowerCase() === 'qweather') return 'QWeather';
  return s;
}

export const MEDIA_CACHE_URL_RE = /^(?:\.?\/)?api\/tools\/media-cache\?id=([A-Za-z0-9_-]{1,80})(?:&format=dataUrl)?$/i;
const SHORT_MEDIA_ID_RE = /^img_[A-Za-z0-9_-]{1,76}$/;
export const SAFE_IMG_RE = /^(?:https?:\/\/[^\s"'<>]+|data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+|media:[A-Za-z0-9_.:-]+|(?:\.?\/)?api\/tools\/media-cache\?id=[A-Za-z0-9_-]{1,80}(?:&format=dataUrl)?|img_[A-Za-z0-9_-]{1,76}|(?:\/|\.\/)[A-Za-z0-9_./-]+)$/i;

export function isSafeChartImgRef(raw) {
  const s = sanitizeStr(raw, 300);
  if (!s || s.includes('..') || s.includes('\\')) return false;
  if (/^(?:javascript|vbscript|file):/i.test(s)) return false;
  return SAFE_IMG_RE.test(s);
}

export function extractChartMediaId(raw) {
  const s = sanitizeStr(raw, 300);
  if (!s) return '';
  if (SHORT_MEDIA_ID_RE.test(s)) return s;
  const m = MEDIA_CACHE_URL_RE.exec(s);
  return m ? m[1] : '';
}
