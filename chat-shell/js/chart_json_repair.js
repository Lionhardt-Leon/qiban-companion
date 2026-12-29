/* Relaxed LLM JSON fault-tolerant repair & weather/media helper utilities (zero DOM). */

export { evaluateChartData, extractAxisX, getInitialControlValues } from './chart_data_eval.js';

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
