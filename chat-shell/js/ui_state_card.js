/* Minimalist collapsible floating State Card UI (zero innerHTML for text, zero fetch/localStorage). */

import { getConversationMessages, loadAppStore, onStoreUpdated, saveAppStore } from './storage.js';
import { flushNativeSettings } from './settings.js';
import {
  isParallelThread, isSoulConversation, loadSoulPrefs, onSoulPrefsUpdated, sanitizeFieldName, saveSoulPrefs
} from './soul_store.js';
import {
  DEFAULT_STATE_FIELDS, MAX_COMPACT_FIELDS, MAX_DETAILED_FIELDS,
  deriveStateCard, getCompactFields, isStateCardEnabled, rebaseStateCard
} from './state_card.js';

let dockEl = null, editingKey = '', mounted = false, pendingCollapsed = null, persistTimer = 0, suppressOutsideClick = false;

function guardOutsideClick() {
  suppressOutsideClick = true;
  setTimeout(() => { suppressOutsideClick = false; }, 0);
}

function scheduleCollapsedPersist(nextCollapsed) {
  pendingCollapsed = nextCollapsed;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = 0;
    const val = pendingCollapsed;
    pendingCollapsed = null;
    if (typeof val === 'boolean') {
      saveSoulPrefs({ cardCollapsed: val });
      flushNativeSettings();
    }
  }, 240);
}

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

function activeContext() {
  const store = loadAppStore();
  const conv = (store.conversations || []).find(c => c.id === store.activeConversationId) || null;
  return { store, conv, msgs: conv ? getConversationMessages(store, conv.id) : [], prefs: loadSoulPrefs() };
}

function commitFieldValue(convId, key, rawVal) {
  const store = loadAppStore();
  const conv = (store.conversations || []).find(c => c.id === convId);
  if (!conv) return;
  const nextCard = rebaseStateCard({ ...conv }, getConversationMessages(store, conv.id), { [key]: rawVal });
  saveAppStore({ ...store, conversations: store.conversations.map(c => (c.id === conv.id ? { ...c, qibanStateCard: nextCard } : c)) });
  flushNativeSettings();
}

function toggleConversationCard(convId, nextOn) {
  const store = loadAppStore();
  saveAppStore({ ...store, conversations: store.conversations.map(c => (c.id === convId ? { ...c, qibanStateCardEnabled: nextOn } : c)) });
  flushNativeSettings();
}

function listVisibleKeys(derived, prefs) {
  const detailed = prefs.stateCardMode === 'detailed';
  const base = detailed ? [...DEFAULT_STATE_FIELDS, ...(prefs.customStateFields || [])] : getCompactFields(prefs);
  const out = [], seen = new Set();
  for (const k of [...base, ...Object.keys(derived || {}), ...(editingKey ? [editingKey] : [])]) {
    if (k && !seen.has(k) && out.length < MAX_DETAILED_FIELDS) { seen.add(k); out.push(k); }
  }
  return out;
}

function buildFieldRow(conv, key, val, prefs) {
  const row = el('div', 'soul-field-row');
  row.appendChild(el('span', 'soul-field-key', key));

  if (editingKey === key) {
    const input = el('input', 'soul-field-input');
    input.type = 'text'; input.maxLength = 160; input.value = val;
    input.placeholder = `输入${key}…`; input.setAttribute('aria-label', `编辑${key}`);
    let finished = false;
    const finish = save => {
      if (finished) return;
      finished = true;
      const nextVal = input.value.trim();
      editingKey = '';
      if (save && nextVal !== val) commitFieldValue(conv.id, key, nextVal);
      else renderStateCard();
    };
    input.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    };
    input.onblur = () => finish(true);
    row.appendChild(input);
    queueMicrotask(() => { input.focus(); input.select(); });
  } else {
    const valBtn = el('button', `soul-field-val ${val ? '' : 'is-empty'}`, val || '点击填写…');
    valBtn.type = 'button'; valBtn.title = `点击编辑「${key}」`;
    valBtn.onclick = () => { editingKey = key; renderStateCard(); };
    row.appendChild(valBtn);
  }

  if (val || !DEFAULT_STATE_FIELDS.includes(key)) {
    const delBtn = el('button', 'soul-field-del', '×');
    delBtn.type = 'button'; delBtn.title = val ? `清空「${key}」` : `移除字段「${key}」`;
    delBtn.setAttribute('aria-label', val ? `清空${key}` : `移除${key}`);
    delBtn.onclick = () => {
      editingKey = '';
      if (val) commitFieldValue(conv.id, key, '');
      else { saveSoulPrefs({ customStateFields: (prefs.customStateFields || []).filter(k => k !== key) }); flushNativeSettings(); }
    };
    row.appendChild(delBtn);
  }
  return row;
}

function buildPanel(conv, derived, prefs, cardOn) {
  const panel = el('section', 'soul-card-panel');
  panel.setAttribute('aria-label', '伴侣状态卡');

  const head = el('div', 'soul-card-head');
  const titleWrap = el('div', 'soul-card-title-wrap');
  titleWrap.appendChild(el('strong', 'soul-card-title', '状态卡'));
  if (isParallelThread(conv)) titleWrap.appendChild(el('span', 'soul-mini-tag is-parallel', '番外'));

  const actions = el('div', 'soul-card-head-acts');
  const modeBtn = el('button', 'soul-chip-btn', prefs.stateCardMode === 'detailed' ? '详细承接' : '精简');
  modeBtn.type = 'button'; modeBtn.title = '切换精简或详细面板承接模式';
  modeBtn.onclick = () => { saveSoulPrefs({ stateCardMode: prefs.stateCardMode === 'detailed' ? 'compact' : 'detailed' }); flushNativeSettings(); };

  const convBtn = el('button', `soul-chip-btn ${cardOn ? 'is-on' : ''}`, cardOn ? '本会话: 开' : '本会话: 关');
  convBtn.type = 'button'; convBtn.title = '按当前会话单独开关状态卡';
  convBtn.onclick = () => { editingKey = ''; toggleConversationCard(conv.id, !cardOn); };

  const foldBtn = el('button', 'soul-chip-btn', '收起');
  foldBtn.type = 'button';
  foldBtn.onclick = () => { editingKey = ''; scheduleCollapsedPersist(true); renderStateCard(); };

  actions.append(modeBtn, convBtn, foldBtn);
  head.append(titleWrap, actions);
  panel.appendChild(head);

  if (!cardOn) {
    panel.appendChild(el('p', 'soul-card-hint', '当前会话已关闭状态卡协议与自动更新；点击上方「本会话: 关」可重新开启。'));
    return panel;
  }

  const list = el('div', 'soul-field-list');
  for (const k of listVisibleKeys(derived, prefs)) list.appendChild(buildFieldRow(conv, k, derived[k] || '', prefs));
  panel.appendChild(list);

  const form = el('form', 'soul-add-form');
  const keyInput = el('input', 'soul-add-key');
  keyInput.type = 'text'; keyInput.maxLength = 12; keyInput.placeholder = '新增自定义字段名…';
  keyInput.setAttribute('aria-label', '新增状态卡字段名');
  const addBtn = el('button', 'soul-add-btn', '＋字段');
  addBtn.type = 'submit';
  form.onsubmit = e => {
    e.preventDefault();
    const name = sanitizeFieldName(keyInput.value);
    if (!name) return;
    keyInput.value = '';
    const custom = prefs.customStateFields || [];
    const cap = prefs.stateCardMode === 'detailed' ? MAX_DETAILED_FIELDS : MAX_COMPACT_FIELDS - DEFAULT_STATE_FIELDS.length;
    if (!DEFAULT_STATE_FIELDS.includes(name) && !custom.includes(name) && custom.length < cap) {
      saveSoulPrefs({ customStateFields: [...custom, name] });
      flushNativeSettings();
    }
    editingKey = name;
    renderStateCard();
  };
  form.append(keyInput, addBtn);
  panel.appendChild(form);
  return panel;
}

export function renderStateCard() {
  if (!dockEl) return;
  const { conv, msgs, prefs } = activeContext();
  if (!conv || !isSoulConversation(conv) || (!prefs.stateCard && conv.qibanStateCardEnabled !== true)) {
    editingKey = ''; dockEl.hidden = true; dockEl.replaceChildren(); return;
  }
  dockEl.hidden = false;
  const collapsed = typeof pendingCollapsed === 'boolean' ? pendingCollapsed : Boolean(prefs.cardCollapsed);
  const cardOn = isStateCardEnabled(conv, prefs);
  const derived = cardOn ? deriveStateCard(conv, msgs) : {};
  const entries = Object.entries(derived);
  const label = !cardOn ? '状态卡 · 关' : (entries.length ? `状态卡 · ${entries.length}` : '状态卡');
  const preview = !cardOn
    ? '当前会话已暂停自动更新'
    : (entries.length ? entries.slice(0, 2).map(([k, v]) => `${k}: ${v}`).join(' · ') : '点击展开编辑场景与心境');

  const trigger = el('button', `soul-bar-trigger ${cardOn ? '' : 'is-off'} ${!collapsed ? 'is-open' : ''}`);
  trigger.type = 'button';
  trigger.setAttribute('aria-expanded', String(!collapsed));
  trigger.append(
    el('span', 'soul-bar-dot'),
    el('span', 'soul-bar-label', label),
    el('span', 'soul-bar-preview', preview),
    el('span', 'soul-bar-chev', '▾')
  );
  trigger.onclick = e => {
    e?.stopPropagation?.();
    editingKey = '';
    scheduleCollapsedPersist(!collapsed);
    renderStateCard();
  };

  if (collapsed) dockEl.replaceChildren(trigger);
  else dockEl.replaceChildren(trigger, buildPanel(conv, derived, prefs, cardOn));
}

export function mountStateCard() {
  if (mounted || typeof document === 'undefined') return;
  const host = document.querySelector('.chat-main');
  if (!host) return;
  mounted = true;
  dockEl = document.getElementById('soul-state-bar');
  if (!dockEl) {
    dockEl = el('div', 'soul-state-bar');
    dockEl.id = 'soul-state-bar';
    dockEl.hidden = true;
    const header = host.querySelector('.chat-header');
    if (header) header.after(dockEl);
    else host.prepend(dockEl);
  }
  dockEl.addEventListener('click', e => e.stopPropagation());
  document.addEventListener('click', e => {
    if (suppressOutsideClick || !dockEl || dockEl.hidden) return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    if (path.includes(dockEl) || dockEl.contains(e.target)) return;
    const collapsed = typeof pendingCollapsed === 'boolean' ? pendingCollapsed : Boolean(loadSoulPrefs().cardCollapsed);
    if (!collapsed) {
      editingKey = '';
      scheduleCollapsedPersist(true);
      renderStateCard();
    }
  });
  onStoreUpdated(() => renderStateCard());
  onSoulPrefsUpdated(() => renderStateCard());
  renderStateCard();
}

export function openStateCardPanel() {
  const { conv, prefs } = activeContext();
  if (!conv || !isSoulConversation(conv)) {
    return { ok: false, reason: '当前为办公或群聊会话，切换至伴侣私聊后即可打开状态卡' };
  }
  clearTimeout(persistTimer);
  persistTimer = 0;
  pendingCollapsed = null;
  guardOutsideClick();
  if (!mounted && typeof document !== 'undefined') mountStateCard();
  if (!prefs.stateCard) saveSoulPrefs({ stateCard: true, cardCollapsed: false });
  else if (prefs.cardCollapsed) saveSoulPrefs({ cardCollapsed: false });
  if (conv.qibanStateCardEnabled === false) toggleConversationCard(conv.id, true);
  else flushNativeSettings();
  renderStateCard();
  return { ok: true };
}
