/* Mobile portrait architecture & flowchart qiban-widget/1 renderer with 14 inline SVG icons (zero global document). */

import { parseRelaxedJson, sanitizeStr } from './chart_json_repair.js';
import { createDomNode, renderRichFallback } from './chart_block_controls.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FLOW_KINDS = new Set(['flow', 'flowchart', 'architecture', 'process', 'diagram']);

const ICON_ALIASES = Object.freeze({
  cpu: 'brain', ai: 'brain', llm: 'brain', model: 'brain',
  dev: 'code', terminal: 'code', api: 'code',
  bar: 'chart', data: 'chart', metric: 'chart', graph: 'chart',
  db: 'layers', database: 'layers', stack: 'layers', cache: 'layers',
  lock: 'shield', security: 'shield', guard: 'shield',
  zap: 'bolt', fast: 'bolt', flash: 'bolt', power: 'bolt',
  doc: 'file', report: 'file', text: 'file', note: 'file',
  find: 'search', query: 'search', web: 'search',
  attack: 'sword', combat: 'sword', battle: 'sword', target: 'sword',
  settings: 'gear', config: 'gear', tool: 'gear', cog: 'gear',
  done: 'check', ok: 'check', verify: 'check',
  dir: 'folder', kb: 'folder', archive: 'folder',
  time: 'clock', timer: 'clock', schedule: 'clock',
  star: 'spark', magic: 'spark', idea: 'spark'
});

export const FLOW_ICON_PATHS = Object.freeze({
  brain: ['M9 4.5a3 3 0 0 0-3 3v.5a2.5 2.5 0 0 0-1 4.8A2.8 2.8 0 0 0 7.5 18H11V4.5H9Z', 'M15 4.5a3 3 0 0 1 3 3v.5a2.5 2.5 0 0 1 1 4.8A2.8 2.8 0 0 1 16.5 18H13V4.5h2Z'],
  code: ['M8 8l-4 4 4 4', 'M16 8l4 4-4 4', 'M13.5 5.5l-3 13'],
  chart: ['M4 19h16', 'M7 16v-5', 'M12 16V8', 'M17 16v-9'],
  layers: ['M12 4l8 4-8 4-8-4 8-4Z', 'M4 12l8 4 8-4', 'M4 16l8 4 8-4'],
  shield: ['M12 3l7 3v5.5c0 4.4-2.9 7.8-7 9.5-4.1-1.7-7-5.1-7-9.5V6l7-3Z'],
  bolt: ['M13 2.5L5.5 13h5.5L10 21.5 18.5 11H13l0-8.5Z'],
  file: ['M7 3.5h6.5L18 8v12.5H7V3.5Z', 'M13.5 3.5V8H18', 'M10 12.5h5', 'M10 16h5'],
  search: ['M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z', 'M20 20l-4.2-4.2'],
  sword: ['M14.5 4.5L19.5 4.5 19.5 9.5 10 19l-5-5 9.5-9.5Z', 'M6 15l3 3', 'M4.5 19.5l2.5-2.5'],
  gear: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18'],
  check: ['M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'M8.5 12.3l2.3 2.3 4.8-5'],
  folder: ['M3.5 6.5h5.5l2 2h9.5v10H3.5v-12Z'],
  clock: ['M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'M12 7.5v4.8l3.2 1.8'],
  spark: ['M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9L12 3Z']
});

function createIconSvg(doc, rawName) {
  const key0 = sanitizeStr(rawName, 24).toLowerCase();
  const key = FLOW_ICON_PATHS[key0] ? key0 : (ICON_ALIASES[key0] || 'layers');
  const svg = doc.createElementNS ? doc.createElementNS(SVG_NS, 'svg') : doc.createElement('svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'qw-flow-svg');
  for (const d of FLOW_ICON_PATHS[key]) {
    const p = doc.createElementNS ? doc.createElementNS(SVG_NS, 'path') : doc.createElement('path');
    p.setAttribute('d', d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '1.8');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(p);
  }
  return svg;
}

function createArrowConnector(doc, arrowLabel = '') {
  const wrap = createDomNode(doc, 'div', 'qw-flow-arrow');
  const svg = doc.createElementNS ? doc.createElementNS(SVG_NS, 'svg') : doc.createElement('svg');
  svg.setAttribute('viewBox', '0 0 20 22');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '20');
  svg.setAttribute('aria-hidden', 'true');
  const p = doc.createElementNS ? doc.createElementNS(SVG_NS, 'path') : doc.createElement('path');
  p.setAttribute('d', 'M10 2v16M5.5 13.5L10 18.2l4.5-4.7');
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '1.8');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  wrap.appendChild(svg);
  if (arrowLabel) wrap.appendChild(createDomNode(doc, 'span', 'qw-flow-arrow-lbl', arrowLabel));
  return wrap;
}

function normalizeNode(raw, idx) {
  if (typeof raw === 'string') {
    const label = sanitizeStr(raw, 80);
    return label ? { label, desc: '', icon: '', accent: '', tag: '' } : null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const label = sanitizeStr(raw.label ?? raw.title ?? raw.name, 80);
  if (!label) return null;
  const rawAcc = raw.accent;
  const accent = rawAcc === true ? 'accent' : sanitizeStr(rawAcc, 16).toLowerCase();
  return {
    label,
    desc: sanitizeStr(raw.desc ?? raw.subtitle ?? raw.detail, 180),
    icon: sanitizeStr(raw.icon, 24).toLowerCase(),
    accent: ['accent', 'success', 'warn', 'muted'].includes(accent) ? accent : '',
    tag: sanitizeStr(raw.tag ?? raw.badge, 24) || (idx === 0 && !raw.desc ? '' : '')
  };
}

export function validateFlowSpec(rawOrObj) {
  const parsed = parseRelaxedJson(rawOrObj);
  if (!parsed.ok) return { ok: false, spec: null, warnings: parsed.warnings, error: parsed.error };
  const obj = parsed.value;
  const warnings = [...parsed.warnings];
  const schema = sanitizeStr(obj.schema, 40, 'qiban-widget/1');
  if (!schema.startsWith('qiban-widget/')) {
    return { ok: false, spec: null, warnings, error: `协议不匹配：期望 qiban-widget/1，实际 ${schema}` };
  }
  const kind = sanitizeStr(obj.kind, 32).toLowerCase();
  if (kind && !FLOW_KINDS.has(kind)) {
    return { ok: false, spec: null, warnings, error: `组件类型不匹配：期望 flow，实际 ${kind}` };
  }
  const rawSteps = Array.isArray(obj.steps) ? obj.steps : (Array.isArray(obj.nodes) ? obj.nodes : []);
  const steps = rawSteps.slice(0, 16).map((st, idx) => {
    if (st && typeof st === 'object' && (String(st.type || '').toLowerCase() === 'grid' || Array.isArray(st.items))) {
      const items = (Array.isArray(st.items) ? st.items : []).slice(0, 8).map(normalizeNode).filter(Boolean);
      if (!items.length) return null;
      const cols = Number(st.columns) === 1 ? 1 : 2;
      return {
        type: 'grid',
        columns: cols,
        title: sanitizeStr(st.title ?? st.label, 60),
        arrowLabel: sanitizeStr(st.arrowLabel ?? st.nextLabel, 28),
        items
      };
    }
    const card = normalizeNode(st, idx);
    if (!card) return null;
    return {
      type: 'card',
      ...card,
      arrowLabel: sanitizeStr(st?.arrowLabel ?? st?.nextLabel, 28)
    };
  }).filter(Boolean);

  if (!steps.length) {
    return { ok: false, spec: null, warnings, error: '流程图卡片缺少有效的 steps 节点' };
  }
  return {
    ok: true,
    error: '',
    warnings,
    spec: {
      schema: 'qiban-widget/1',
      kind: 'flow',
      title: sanitizeStr(obj.title, 72, '架构与流程'),
      badge: sanitizeStr(obj.badge, 24, '流程视图'),
      subtitle: sanitizeStr(obj.subtitle, 140),
      steps
    }
  };
}

function buildNodeCardEl(doc, item, isGridCell = false) {
  const cls = `qw-flow-node${isGridCell ? ' is-cell' : ''}${item.accent ? ` is-${item.accent}` : ''}`;
  const box = createDomNode(doc, 'div', cls);
  const top = createDomNode(doc, 'div', 'qw-flow-node-top');
  if (item.icon) {
    const iconWrap = createDomNode(doc, 'span', 'qw-flow-icon');
    iconWrap.appendChild(createIconSvg(doc, item.icon));
    top.appendChild(iconWrap);
  }
  const titleWrap = createDomNode(doc, 'div', 'qw-flow-node-meta');
  titleWrap.appendChild(createDomNode(doc, 'div', 'qw-flow-node-label', item.label));
  if (item.desc) titleWrap.appendChild(createDomNode(doc, 'div', 'qw-flow-node-desc', item.desc));
  top.appendChild(titleWrap);
  if (item.tag) top.appendChild(createDomNode(doc, 'span', 'qw-flow-node-tag', item.tag));
  box.appendChild(top);
  return box;
}

export function mountFlowWidget(hostEl, rawOrSpec, options = {}) {
  const doc = options.doc || hostEl?.ownerDocument;
  if (!hostEl || !doc) return { ok: false, error: '缺少挂载容器' };
  const validated = validateFlowSpec(rawOrSpec);
  if (!validated.ok) {
    renderRichFallback(hostEl, doc, '流程图卡片', validated.error, typeof rawOrSpec === 'string' ? rawOrSpec : JSON.stringify(rawOrSpec, null, 2));
    return { ok: false, error: validated.error };
  }
  const spec = validated.spec;
  const card = createDomNode(doc, 'section', 'qw-office-card qw-flow-card');
  card.setAttribute('aria-label', spec.title);

  const head = createDomNode(doc, 'div', 'qw-office-head');
  const titleCol = createDomNode(doc, 'div', 'qw-office-title-col');
  const titleRow = createDomNode(doc, 'div', 'qw-office-title-row');
  titleRow.appendChild(createDomNode(doc, 'h4', 'qw-office-title', spec.title));
  if (spec.badge) titleRow.appendChild(createDomNode(doc, 'span', 'qw-office-badge', spec.badge));
  titleCol.appendChild(titleRow);
  if (spec.subtitle) titleCol.appendChild(createDomNode(doc, 'p', 'qw-office-sub', spec.subtitle));
  head.appendChild(titleCol);

  const body = createDomNode(doc, 'div', 'qw-flow-steps');
  spec.steps.forEach((step, idx) => {
    if (step.type === 'grid') {
      const group = createDomNode(doc, 'div', 'qw-flow-grid-wrap');
      if (step.title) group.appendChild(createDomNode(doc, 'div', 'qw-flow-grid-title', step.title));
      const grid = createDomNode(doc, 'div', `qw-flow-grid is-cols-${step.columns}`);
      for (const item of step.items) grid.appendChild(buildNodeCardEl(doc, item, true));
      group.appendChild(grid);
      body.appendChild(group);
    } else {
      body.appendChild(buildNodeCardEl(doc, step, false));
    }
    if (idx < spec.steps.length - 1) {
      body.appendChild(createArrowConnector(doc, step.arrowLabel));
    }
  });

  card.append(head, body);
  hostEl.replaceChildren(card);
  return { ok: true, spec, redraw() {}, destroy() {} };
}
