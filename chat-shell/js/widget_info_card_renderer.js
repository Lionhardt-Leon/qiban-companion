/* Minimalist KPI & comparison info-card qiban-widget/1 renderer (zero global document, zero vertical table borders). */

import { isSafeChartImgRef, parseRelaxedJson, sanitizeStr } from './chart_json_repair.js';
import { createDomNode, renderRichFallback } from './chart_block_controls.js';
import { buildCardHeroBanner } from './chart_block_chrome.js';

const INFO_KINDS = new Set(['info-card', 'infocard', 'info', 'comparison', 'summary-card', 'table-card', 'kpi']);
const NUM_CELL_RE = /^[+-]?(?:¥|\$|€|£)?\d[\d,]*(?:\.\d+)?(?:%|元|万|亿|分|秒|ms|s|x|倍|层|级)?$/i;

function isNumericCell(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return true;
  return NUM_CELL_RE.test(String(val ?? '').trim());
}

export function validateInfoCardSpec(rawOrObj) {
  const parsed = parseRelaxedJson(rawOrObj);
  if (!parsed.ok) return { ok: false, spec: null, warnings: parsed.warnings, error: parsed.error };
  const obj = parsed.value;
  const warnings = [...parsed.warnings];
  const schema = sanitizeStr(obj.schema, 40, 'qiban-widget/1');
  if (!schema.startsWith('qiban-widget/')) {
    return { ok: false, spec: null, warnings, error: `协议不匹配：期望 qiban-widget/1，实际 ${schema}` };
  }
  const kind = sanitizeStr(obj.kind, 32).toLowerCase();
  if (kind && !INFO_KINDS.has(kind)) {
    return { ok: false, spec: null, warnings, error: `组件类型不匹配：期望 info-card，实际 ${kind}` };
  }

  const metrics = (Array.isArray(obj.metrics) ? obj.metrics : []).slice(0, 6).map(m => {
    if (!m || typeof m !== 'object') return null;
    const label = sanitizeStr(m.label ?? m.name, 36);
    const value = sanitizeStr(m.value, 36);
    if (!label && !value) return null;
    const toneRaw = sanitizeStr(m.tone, 16).toLowerCase();
    return {
      label: label || '指标',
      value: value || '--',
      delta: sanitizeStr(m.delta ?? m.sub, 28),
      tone: ['up', 'down', 'accent', 'neutral'].includes(toneRaw) ? toneRaw : 'neutral'
    };
  }).filter(Boolean);

  const rawCols = Array.isArray(obj.columns) ? obj.columns : (Array.isArray(obj.headers) ? obj.headers : []);
  const columns = rawCols.slice(0, 8).map((c, idx) => {
    if (c && typeof c === 'object') {
      const align = sanitizeStr(c.align, 12).toLowerCase();
      return {
        key: sanitizeStr(c.key ?? c.label ?? c.name, 40) || `c${idx}`,
        label: sanitizeStr(c.label ?? c.name ?? c.key, 36, `列 ${idx + 1}`),
        align: ['left', 'right', 'center'].includes(align) ? align : 'auto'
      };
    }
    const lbl = sanitizeStr(c, 36, `列 ${idx + 1}`);
    return { key: lbl, label: lbl, align: 'auto' };
  });

  const rawRows = Array.isArray(obj.rows) ? obj.rows : [];
  const rows = rawRows.slice(0, 30).map(r => {
    if (Array.isArray(r)) {
      const len = columns.length || r.length;
      return Array.from({ length: Math.min(8, len) }, (_, i) => sanitizeStr(r[i], 120, '—'));
    }
    if (r && typeof r === 'object' && columns.length) {
      return columns.map(col => sanitizeStr(r[col.key] ?? r[col.label], 120, '—'));
    }
    return null;
  }).filter(Boolean);

  const finalCols = columns.length
    ? columns
    : (rows.length ? rows[0].map((_, i) => ({ key: `c${i}`, label: `项 ${i + 1}`, align: 'auto' })) : []);

  const colAligns = finalCols.map((col, cIdx) => {
    if (col.align !== 'auto') return col.align;
    if (cIdx === 0 || !rows.length) return 'left';
    const numHits = rows.filter(r => isNumericCell(r[cIdx])).length;
    return numHits >= Math.ceil(rows.length * 0.6) ? 'right' : 'left';
  });

  const rawHighlights = Array.isArray(obj.highlights) ? obj.highlights : (Array.isArray(obj.bullets) ? obj.bullets : []);
  const highlights = rawHighlights.slice(0, 8).map(h => sanitizeStr(typeof h === 'string' ? h : (h?.text || h?.label), 180)).filter(Boolean);
  const footnote = sanitizeStr(obj.footnote ?? obj.note, 220);
  const rawHero = sanitizeStr(obj.heroImg ?? obj.coverImg ?? obj.img ?? obj.image, 300);
  const heroImg = isSafeChartImgRef(rawHero) ? rawHero : '';

  if (!metrics.length && !rows.length && !highlights.length) {
    return { ok: false, spec: null, warnings, error: '信息卡片缺少 metrics、rows 或 highlights 内容' };
  }
  return {
    ok: true,
    error: '',
    warnings,
    spec: {
      schema: 'qiban-widget/1',
      kind: 'info-card',
      title: sanitizeStr(obj.title, 72, '核心概览'),
      badge: sanitizeStr(obj.badge, 24),
      subtitle: sanitizeStr(obj.subtitle, 140),
      heroImg,
      metrics,
      columns: finalCols.map((c, idx) => ({ ...c, align: colAligns[idx] })),
      rows,
      highlights,
      footnote
    }
  };
}

export function mountInfoCardWidget(hostEl, rawOrSpec, options = {}) {
  const doc = options.doc || hostEl?.ownerDocument;
  if (!hostEl || !doc) return { ok: false, error: '缺少挂载容器' };
  const validated = validateInfoCardSpec(rawOrSpec);
  if (!validated.ok) {
    renderRichFallback(hostEl, doc, '信息卡片', validated.error, typeof rawOrSpec === 'string' ? rawOrSpec : JSON.stringify(rawOrSpec, null, 2));
    return { ok: false, error: validated.error };
  }

  const spec = validated.spec;
  const card = createDomNode(doc, 'section', 'qw-office-card qw-info-card');
  card.setAttribute('aria-label', spec.title);

  const head = createDomNode(doc, 'div', 'qw-office-head');
  const titleCol = createDomNode(doc, 'div', 'qw-office-title-col');
  const titleRow = createDomNode(doc, 'div', 'qw-office-title-row');
  titleRow.appendChild(createDomNode(doc, 'h4', 'qw-office-title', spec.title));
  if (spec.badge) titleRow.appendChild(createDomNode(doc, 'span', 'qw-office-badge is-subtle', spec.badge));
  titleCol.appendChild(titleRow);
  if (spec.subtitle) titleCol.appendChild(createDomNode(doc, 'p', 'qw-office-sub', spec.subtitle));
  head.appendChild(titleCol);
  card.appendChild(head);

  if (spec.heroImg) {
    const hero = buildCardHeroBanner(doc, {
      imgRef: spec.heroImg,
      title: spec.title,
      cacheMedia: options.cacheMedia,
      resolveUrl: options.resolveUrl
    });
    if (hero) card.appendChild(hero);
  }

  if (spec.metrics.length) {
    const strip = createDomNode(doc, 'div', 'qw-info-metrics');
    for (const m of spec.metrics) {
      const box = createDomNode(doc, 'div', `qw-info-metric is-${m.tone}`);
      box.appendChild(createDomNode(doc, 'span', 'qw-info-metric-lbl', m.label));
      box.appendChild(createDomNode(doc, 'strong', 'qw-info-metric-val', m.value));
      if (m.delta) box.appendChild(createDomNode(doc, 'span', 'qw-info-metric-delta', m.delta));
      strip.appendChild(box);
    }
    card.appendChild(strip);
  }

  if (spec.columns.length && spec.rows.length) {
    const wrap = createDomNode(doc, 'div', 'qw-info-table-wrap');
    const table = createDomNode(doc, 'table', 'qw-info-table');
    const thead = createDomNode(doc, 'thead');
    const htr = createDomNode(doc, 'tr');
    for (const col of spec.columns) {
      const th = createDomNode(doc, 'th', col.align === 'right' ? 'is-num' : (col.align === 'center' ? 'is-center' : ''), col.label);
      htr.appendChild(th);
    }
    thead.appendChild(htr);

    const tbody = createDomNode(doc, 'tbody');
    for (const r of spec.rows) {
      const tr = createDomNode(doc, 'tr');
      spec.columns.forEach((col, cIdx) => {
        const cls = col.align === 'right' ? 'is-num' : (col.align === 'center' ? 'is-center' : (cIdx === 0 ? 'is-key' : ''));
        tr.appendChild(createDomNode(doc, 'td', cls, r[cIdx] ?? '—'));
      });
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);
  }

  if (spec.highlights.length) {
    const ul = createDomNode(doc, 'ul', 'qw-info-bullets');
    for (const h of spec.highlights) ul.appendChild(createDomNode(doc, 'li', '', h));
    card.appendChild(ul);
  }

  if (spec.footnote) {
    card.appendChild(createDomNode(doc, 'p', 'qw-info-footnote', spec.footnote));
  }

  hostEl.replaceChildren(card);
  return { ok: true, spec, redraw() {}, destroy() {} };
}
