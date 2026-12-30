/* Interactive qiban-widget/1 checklist renderer with localStorage LRU persistence & Wave 4B task conversion (zero global document). */

import { parseRelaxedJson, sanitizeStr } from './chart_json_repair.js';
import { createDomNode, renderRichFallback } from './chart_block_controls.js';
import { createAssistantTask, isNativeAssistantTasksAvailable } from './assistant_task_client.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
export const CHECKLIST_STORAGE_PREFIX = 'qiban_chk_v1_';
const CHECKLIST_LRU_KEY = 'qiban_chk_v1__lru';
const MAX_STORED_CARDS = 100;
const CHECKLIST_KINDS = new Set(['checklist', 'todo', 'tasks', 'task-list']);

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function makeCheckSvg(doc) {
  const svg = doc.createElementNS ? doc.createElementNS(SVG_NS, 'svg') : doc.createElement('svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'qw-chk-tick');
  const path = doc.createElementNS ? doc.createElementNS(SVG_NS, 'path') : doc.createElement('path');
  path.setAttribute('d', 'M3.2 8.4l3.1 3.1 6.5-6.6');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.1');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}

export function validateChecklistSpec(rawOrObj) {
  const parsed = parseRelaxedJson(rawOrObj);
  if (!parsed.ok) return { ok: false, spec: null, warnings: parsed.warnings, error: parsed.error };
  const obj = parsed.value;
  const warnings = [...parsed.warnings];
  const schema = sanitizeStr(obj.schema, 40, 'qiban-widget/1');
  if (!schema.startsWith('qiban-widget/')) {
    return { ok: false, spec: null, warnings, error: `协议不匹配：期望 qiban-widget/1，实际 ${schema}` };
  }
  const kind = sanitizeStr(obj.kind, 32).toLowerCase();
  if (kind && !CHECKLIST_KINDS.has(kind)) {
    return { ok: false, spec: null, warnings, error: `组件类型不匹配：期望 checklist，实际 ${kind}` };
  }
  const rawItems = Array.isArray(obj.items) ? obj.items : (Array.isArray(obj.tasks) ? obj.tasks : []);
  const items = rawItems.slice(0, 40).map((it, idx) => {
    if (typeof it === 'string') {
      const text = sanitizeStr(it, 160);
      return text ? { id: `i${idx + 1}`, text, desc: '', tag: '', checked: false } : null;
    }
    if (!it || typeof it !== 'object') return null;
    const text = sanitizeStr(it.text ?? it.label ?? it.title ?? it.name, 160);
    if (!text) return null;
    const id = sanitizeStr(it.id, 40) || `i${idx + 1}`;
    return {
      id,
      text,
      desc: sanitizeStr(it.desc ?? it.detail ?? it.note, 220),
      tag: sanitizeStr(it.tag ?? it.priority, 24),
      checked: Boolean(it.checked ?? it.done ?? it.completed)
    };
  }).filter(Boolean);
  if (!items.length) {
    return { ok: false, spec: null, warnings, error: '清单卡片缺少有效的 items 条目' };
  }
  const title = sanitizeStr(obj.title, 72, '实施清单');
  const sigSeed = `${title}|${items.map(x => x.text).join('|')}`;
  const cardId = sanitizeStr(obj.cardId || obj.id, 48).replace(/[^A-Za-z0-9_-]/g, '') || fnv1a32(sigSeed);
  return {
    ok: true,
    error: '',
    warnings,
    spec: {
      schema: 'qiban-widget/1',
      kind: 'checklist',
      cardId,
      storageKey: `${CHECKLIST_STORAGE_PREFIX}${cardId}`,
      title,
      badge: sanitizeStr(obj.badge, 24, '核心清单'),
      subtitle: sanitizeStr(obj.subtitle, 140),
      items
    }
  };
}

function readPersistedChecks(storage, key) {
  try {
    const raw = storage?.getItem?.(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.checked === 'object' ? parsed.checked : null;
  } catch {
    return null;
  }
}

function writePersistedChecks(storage, key, checkedMap) {
  if (!storage?.setItem) return;
  try {
    storage.setItem(key, JSON.stringify({ checked: checkedMap, updatedAt: Date.now() }));
    let lru = [];
    try {
      const parsed = JSON.parse(storage.getItem?.(CHECKLIST_LRU_KEY) || '[]');
      if (Array.isArray(parsed)) lru = parsed.filter(k => typeof k === 'string' && k.startsWith(CHECKLIST_STORAGE_PREFIX));
    } catch {}
    lru = lru.filter(k => k !== key);
    lru.push(key);
    while (lru.length > MAX_STORED_CARDS) {
      const oldest = lru.shift();
      try { storage.removeItem?.(oldest); } catch {}
    }
    storage.setItem(CHECKLIST_LRU_KEY, JSON.stringify(lru));
  } catch {}
}

export function mountChecklistWidget(hostEl, rawOrSpec, options = {}) {
  const doc = options.doc || hostEl?.ownerDocument;
  if (!hostEl || !doc) return { ok: false, error: '缺少挂载容器' };
  const validated = validateChecklistSpec(rawOrSpec);
  if (!validated.ok) {
    renderRichFallback(hostEl, doc, '清单卡片', validated.error, typeof rawOrSpec === 'string' ? rawOrSpec : JSON.stringify(rawOrSpec, null, 2));
    return { ok: false, error: validated.error };
  }

  const spec = validated.spec;
  const storage = options.storage !== undefined ? options.storage : globalThis.localStorage;
  const saved = readPersistedChecks(storage, spec.storageKey);
  const checkedMap = {};
  for (const item of spec.items) {
    checkedMap[item.id] = saved && typeof saved[item.id] === 'boolean' ? saved[item.id] : item.checked;
  }

  const card = createDomNode(doc, 'section', 'qw-office-card qw-chk-card');
  card.setAttribute('aria-label', spec.title);
  card.dataset.checklistKey = spec.storageKey;

  const head = createDomNode(doc, 'div', 'qw-office-head');
  const titleCol = createDomNode(doc, 'div', 'qw-office-title-col');
  const titleRow = createDomNode(doc, 'div', 'qw-office-title-row');
  titleRow.appendChild(createDomNode(doc, 'h4', 'qw-office-title', spec.title));
  if (spec.badge) titleRow.appendChild(createDomNode(doc, 'span', 'qw-office-badge', spec.badge));
  titleCol.appendChild(titleRow);
  if (spec.subtitle) titleCol.appendChild(createDomNode(doc, 'p', 'qw-office-sub', spec.subtitle));

  const countBadge = createDomNode(doc, 'span', 'qw-chk-count');
  head.append(titleCol, countBadge);

  const track = createDomNode(doc, 'div', 'qw-chk-track');
  const fill = createDomNode(doc, 'div', 'qw-chk-fill');
  track.appendChild(fill);

  const listEl = createDomNode(doc, 'div', 'qw-chk-list');
  const rowRefs = new Map();
  let todoBtn = null;

  const syncProgress = () => {
    const total = spec.items.length;
    let done = 0;
    for (const item of spec.items) {
      const on = Boolean(checkedMap[item.id]);
      if (on) done++;
      const ref = rowRefs.get(item.id);
      if (ref) {
        ref.btn.classList.toggle('is-checked', on);
        ref.btn.setAttribute('aria-checked', String(on));
      }
    }
    const ratio = total > 0 ? done / total : 0;
    countBadge.textContent = `${done}/${total}`;
    if (fill.style) fill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    fill.classList.toggle('is-done', done === total && total > 0);
    if (todoBtn && !todoBtn.dataset.busy) {
      const remain = total - done;
      todoBtn.disabled = remain === 0;
      todoBtn.textContent = remain > 0 ? `未完成项转待办 (${remain})` : '已全部完成';
    }
    return { done, total, remaining: total - done };
  };

  for (const item of spec.items) {
    const btn = createDomNode(doc, 'button', 'qw-chk-item');
    btn.type = 'button';
    btn.setAttribute('role', 'checkbox');
    btn.dataset.checkId = item.id;
    const box = createDomNode(doc, 'span', 'qw-chk-box');
    box.appendChild(makeCheckSvg(doc));
    const body = createDomNode(doc, 'span', 'qw-chk-body');
    const textRow = createDomNode(doc, 'span', 'qw-chk-text-row');
    textRow.appendChild(createDomNode(doc, 'span', 'qw-chk-label', item.text));
    if (item.tag) textRow.appendChild(createDomNode(doc, 'span', 'qw-chk-tag', item.tag));
    body.appendChild(textRow);
    if (item.desc) body.appendChild(createDomNode(doc, 'span', 'qw-chk-desc', item.desc));
    btn.append(box, body);
    btn.addEventListener('click', e => {
      e?.stopPropagation?.();
      checkedMap[item.id] = !checkedMap[item.id];
      writePersistedChecks(storage, spec.storageKey, checkedMap);
      syncProgress();
    });
    rowRefs.set(item.id, { btn, item });
    listEl.appendChild(btn);
  }

  const canCreateTasks = options.canCreateTasks !== undefined
    ? Boolean(options.canCreateTasks)
    : isNativeAssistantTasksAvailable();
  let foot = null;
  if (canCreateTasks) {
    foot = createDomNode(doc, 'div', 'qw-chk-foot');
    todoBtn = createDomNode(doc, 'button', 'qw-chk-todo-btn', '未完成项转待办');
    todoBtn.type = 'button';
    const creator = options.createTask || createAssistantTask;
    todoBtn.addEventListener('click', async e => {
      e?.stopPropagation?.();
      const unchecked = spec.items.filter(it => !checkedMap[it.id]);
      if (!unchecked.length || todoBtn.dataset.busy === '1') return;
      todoBtn.dataset.busy = '1';
      todoBtn.disabled = true;
      todoBtn.textContent = '正在写入待办…';
      let created = 0;
      for (const it of unchecked) {
        try {
          const r = await creator({
            title: it.text,
            notes: it.desc ? `${spec.title} · ${it.desc}` : `来自清单：${spec.title}`,
            kind: 'plan'
          });
          if (r?.ok !== false) created++;
        } catch {}
      }
      delete todoBtn.dataset.busy;
      todoBtn.textContent = created > 0 ? `已转入 ${created} 项待办` : '写入待办失败';
      options.onNotice?.(created > 0 ? `已将 ${created} 条未完成项写入计划与提醒` : '写入待办失败');
      setTimeout(() => { syncProgress(); }, 1800);
    });
    foot.appendChild(todoBtn);
  }

  card.append(head, track, listEl);
  if (foot) card.appendChild(foot);
  syncProgress();
  hostEl.replaceChildren(card);

  return {
    ok: true,
    spec,
    getState: () => ({ checked: { ...checkedMap }, ...syncProgress() }),
    redraw() {},
    destroy() {}
  };
}
