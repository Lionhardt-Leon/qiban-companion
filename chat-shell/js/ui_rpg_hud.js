/* RPG mini HUD bar, 3-tab dropdown panel, 4-skin atmosphere sync & floating deltas (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { getConversationMessages } from './storage.js';
import { flushNativeSettings } from './settings.js';
import { RPG_SKINS, exportCampaignBlueprintJson } from './rpg_schema.js';
import { deriveRpgState, rebaseRpgState } from './rpg_state.js';
import { ensureRpgEpoch } from './rpg_prompt.js';
import { resolveRpgContext, upsertRpgCampaign, upsertRpgSlot } from './rpg_store.js';
import { computeRpgAtmosphere, diffRpgStates, partitionRpgFields } from './rpg_dice.js';

const QUEST_RE = /(?:quest|task|mission|promise|目标|任务|委托|约定|记事)/i;
const uiState = { open: false, tab: 'status', duoSide: 'protagonist', editKey: '', convId: '' };
const lastSnapByConv = new Map();
let lastRenderCtx = null;

const playTaptic = (cue = 'tick', extra = {}) => { void globalThis.window?.QibanNative?.playTaptic?.(cue, extra); };
const barRatio = (f, val) => Math.max(0, Math.min(1, (Number(val) - (f.min ?? 0)) / Math.max(1, (f.max ?? 100) - (f.min ?? 0))));

export function syncRpgVisualState(rootEl, atmoEl, { conv = null, campaign = null, state = null } = {}) {
  if (!rootEl) return { active: false };
  if (!conv || conv.mode !== 'rpg' || !campaign) {
    for (const a of ['data-rpg-skin', 'data-rpg-ambient', 'data-rpg-danger', 'data-rpg-warmth']) rootEl.removeAttribute(a);
    if (atmoEl) atmoEl.hidden = true;
    return { active: false };
  }
  const atmo = computeRpgAtmosphere({ campaign, state: state || {} });
  rootEl.setAttribute('data-rpg-skin', atmo.skin);
  rootEl.setAttribute('data-rpg-ambient', atmo.ambientMood);
  if (atmo.lowDanger) rootEl.setAttribute('data-rpg-danger', '1'); else rootEl.removeAttribute('data-rpg-danger');
  if (atmo.highWarmth) rootEl.setAttribute('data-rpg-warmth', '1'); else rootEl.removeAttribute('data-rpg-warmth');
  if (atmoEl) atmoEl.hidden = !atmo.lowDanger && !atmo.highWarmth;
  return { active: true, ...atmo };
}

function spawnFloatingDeltas(barEl, deltas = []) {
  if (!barEl || !deltas.length || typeof document === 'undefined') return;
  let stage = barEl.querySelector('.rpg-delta-stage');
  if (!stage) { stage = document.createElement('div'); stage.className = 'rpg-delta-stage'; barEl.appendChild(stage); }
  deltas.forEach((d, idx) => {
    const el = document.createElement('span');
    el.className = `rpg-float-delta is-${d.kind || 'neutral'}`;
    el.style.animationDelay = `${idx * 90}ms`;
    el.textContent = d.text;
    const done = () => el.remove();
    el.addEventListener('animationend', done, { once: true });
    setTimeout(done, 1750 + idx * 90);
    stage.appendChild(el);
  });
}

function renderStatusTab(campaign, state, atmo) {
  const { statusFields } = partitionRpgFields(campaign.fields, { perspective: campaign.perspective, duoSide: uiState.duoSide });
  const duoToggle = campaign.perspective === 'duo' ? `<div class="row-inline" style="justify-content:space-between">
    <div class="rpg-duo-switch">
      <button type="button" class="rpg-duo-btn ${uiState.duoSide === 'protagonist' ? 'is-active' : ''}" data-hud-duo="protagonist">主角视角</button>
      <button type="button" class="rpg-duo-btn ${uiState.duoSide === 'partner' ? 'is-active' : ''}" data-hud-duo="partner">${escapeHtml(campaign.sourceCharSnapshot?.name || '伴侣')}</button>
    </div>
    ${uiState.duoSide === 'partner' && campaign.sourceCharSnapshot?.description ? `<span class="hint-text">${escapeHtml(campaign.sourceCharSnapshot.description.slice(0, 40))}</span>` : ''}
  </div>` : '';
  const cards = statusFields.map(f => {
    const val = state[f.key] ?? f.value;
    const editBox = uiState.editKey === f.key ? `<div class="rpg-inline-form">
      <input type="${f.type === 'bar' || f.type === 'counter' ? 'number' : 'text'}" data-hud-edit-input value="${escapeHtml(Array.isArray(val) ? val.join('、') : String(val ?? ''))}" placeholder="输入新值…">
      <button type="button" class="btn btn-primary" data-hud-save-key="${escapeHtml(f.key)}">存</button>
      <button type="button" class="btn" data-hud-cancel-edit>×</button>
    </div>` : '';
    if (f.type === 'bar') {
      const low = atmo.lowAlertKeys.includes(f.key), high = atmo.highAlertKeys.includes(f.key);
      const hint = low && f.lowRule ? f.lowRule : (high && f.highRule ? f.highRule : '');
      return `<div class="rpg-stat-card">
        <div class="rpg-stat-top"><strong>${escapeHtml(f.label)}</strong><button type="button" class="rpg-inline-btn rpg-stat-num" data-hud-edit="${escapeHtml(f.key)}">${escapeHtml(String(val))}/${f.max}</button></div>
        <div class="rpg-bar-track"><div class="rpg-bar-fill ${low ? 'is-low-alert' : ''} ${high ? 'is-high-alert' : ''}" data-color="${escapeHtml(f.color || 'sky')}" style="transform:scaleX(${barRatio(f, val).toFixed(4)})"></div></div>
        ${hint ? `<div class="rpg-threshold-note">${escapeHtml(hint)}</div>` : ''}${editBox}
      </div>`;
    }
    if (f.type === 'counter') {
      return `<div class="rpg-stat-card"><div class="rpg-counter-badge"><span>${escapeHtml(f.label)}</span><button type="button" class="rpg-inline-btn rpg-stat-num" data-hud-edit="${escapeHtml(f.key)}">${escapeHtml(String(val))}${escapeHtml(f.unit || '')}</button></div>${editBox}</div>`;
    }
    const body = f.type === 'tags'
      ? `<div class="rpg-tag-chips">${(Array.isArray(val) ? val : []).map(x => `<span class="rpg-tag-chip">${escapeHtml(x)}</span>`).join('') || '<span class="hint-text">无词条</span>'}</div>`
      : `<div class="hint-text">${escapeHtml(String(val || '—'))}</div>`;
    return `<div class="rpg-stat-card"><div class="rpg-stat-top"><strong>${escapeHtml(f.label)}</strong><button type="button" class="rpg-inline-btn" data-hud-edit="${escapeHtml(f.key)}">改</button></div>${body}${editBox}</div>`;
  }).join('');
  return `${duoToggle}<div class="rpg-stat-grid">${cards}</div>`;
}

function renderBagTab(campaign, state) {
  const { bagFields } = partitionRpgFields(campaign.fields);
  if (!bagFields.length) return '<p class="hint-text">当前剧本未配置行囊或任务列表，可在剧本工作台添加。</p>';
  return bagFields.map(f => {
    const arr = Array.isArray(state[f.key]) ? state[f.key] : [], isQuest = QUEST_RE.test(`${f.key} ${f.label}`);
    const rows = arr.map((item, idx) => {
      const done = isQuest && item.startsWith('✓ ');
      return `<div class="rpg-bag-row ${done ? 'is-done' : ''}"><span>${escapeHtml(item)}</span><div class="row-inline">${isQuest ? `<button type="button" class="btn" data-hud-toggle-q="${escapeHtml(f.key)}:${idx}">${done ? '重开' : '✓'}</button>` : ''}<button type="button" class="btn btn-danger" data-hud-rm-item="${escapeHtml(f.key)}:${idx}">×</button></div></div>`;
    }).join('');
    return `<div class="rpg-edit-card"><div class="rpg-stat-top"><strong>${escapeHtml(f.label)}（${arr.length}）</strong></div><div class="rpg-bag-list">${rows || '<span class="hint-text">空</span>'}</div><div class="rpg-inline-form"><input type="text" data-hud-add-inp="${escapeHtml(f.key)}" placeholder="添加${escapeHtml(f.label)}条目…"><button type="button" class="btn btn-primary" data-hud-add-item="${escapeHtml(f.key)}">＋</button></div></div>`;
  }).join('');
}

function renderChronicleTab(slot) {
  const wm = slot?.worldMemory || { chronicle: '', npcs: '', milestones: '' };
  return `<div class="rpg-edit-card">
    <label class="field-label">L0 冻结世界编年史<textarea data-hud-wm="chronicle" rows="3">${escapeHtml(wm.chronicle || '')}</textarea></label>
    <label class="field-label">NPC 人物志<textarea data-hud-wm="npcs" rows="2">${escapeHtml(wm.npcs || '')}</textarea></label>
    <label class="field-label">里程碑与刻痕<textarea data-hud-wm="milestones" rows="2">${escapeHtml(wm.milestones || '')}</textarea></label>
    <div class="row-inline"><button type="button" class="btn btn-primary" data-hud-save-wm>保存并刷新纪元</button><button type="button" class="btn" data-hud-archive>归档本幕</button><button type="button" class="btn" data-hud-studio>剧本工作台</button></div>
  </div>`;
}

export function openRpgHudTab(tab = 'status') {
  uiState.tab = ['status', 'bag', 'chronicle'].includes(tab) ? tab : 'status';
  uiState.open = true;
  playTaptic('reveal');
  if (lastRenderCtx) renderRpgHudBar(lastRenderCtx.barEl, lastRenderCtx.opts);
}

export function renderRpgHudBar(barEl, opts = {}) {
  lastRenderCtx = barEl ? { barEl, opts } : null;
  const { store, conv, onOpenStudio, onUpdated, showToast } = opts;
  const rootEl = typeof document === 'undefined' ? null : document.getElementById('app');
  const atmoEl = typeof document === 'undefined' ? null : document.getElementById('rpg-atmosphere');
  const { campaign, slot } = conv?.mode === 'rpg' ? resolveRpgContext(conv) : { campaign: null, slot: null };
  if (!conv || conv.mode !== 'rpg' || !campaign) {
    uiState.open = false; uiState.editKey = ''; uiState.convId = '';
    syncRpgVisualState(rootEl, atmoEl, { conv: null });
    if (barEl) { barEl.hidden = true; barEl.replaceChildren(); }
    return;
  }
  if (uiState.convId !== conv.id) { uiState.convId = conv.id; uiState.open = false; uiState.editKey = ''; }

  const msgs = getConversationMessages(store, conv.id);
  const { state } = deriveRpgState({ campaign, slot, messages: msgs });
  const atmo = syncRpgVisualState(rootEl, atmoEl, { conv, campaign, state });
  const lastMsg = msgs.at(-1), msgSig = `${msgs.length}:${lastMsg?.id || ''}:${lastMsg?.meta?.swipeIndex ?? 0}:${lastMsg?.status || ''}`;
  const prevSnap = lastSnapByConv.get(conv.id);
  let pendingDeltas = [];
  if (prevSnap && prevSnap.msgSig !== msgSig && lastMsg?.role === 'assistant' && lastMsg.status === 'sent') {
    const diff = diffRpgStates(prevSnap.state, state, campaign.fields);
    pendingDeltas = diff.deltas;
    if (diff.cue) playTaptic(diff.cue);
  }
  lastSnapByConv.set(conv.id, { msgSig, state: structuredClone(state) });
  if (!barEl) return;

  const pinned = (campaign.fields || []).filter(x => x.type === 'bar' || x.type === 'counter').slice(0, 4);
  const locF = (campaign.fields || []).find(f => f.key === 'location' || /位置|地点|场景|避难所/.test(f.label));
  const clkF = (campaign.fields || []).find(f => f.key === 'clock' || /时辰|时间/.test(f.label));
  const metaText = [locF && state[locF.key], clkF && state[clkF.key]].filter(Boolean).join(' · ');
  const miniChips = pinned.map(f => {
    const v = state[f.key] ?? f.value;
    if (f.type === 'bar') return `<span class="rpg-mini-chip"><span>${escapeHtml(f.label)}</span><span class="rpg-mini-bar-wrap"><span class="rpg-mini-bar-fill rpg-bar-fill" data-color="${escapeHtml(f.color || 'sky')}" style="transform:scaleX(${barRatio(f, v).toFixed(4)})"></span></span><span class="rpg-mini-num">${escapeHtml(String(v))}</span></span>`;
    return `<span class="rpg-mini-chip"><span>${escapeHtml(f.label)}</span><span class="rpg-mini-num">${escapeHtml(String(v))}${escapeHtml(f.unit || '')}</span></span>`;
  }).join('');
  const skinPills = Object.values(RPG_SKINS).map(sk => `<button type="button" class="rpg-skin-pill ${atmo.skin === sk.id ? 'is-active' : ''}" data-hud-skin="${sk.id}">${sk.label}</button>`).join('');
  const panelBody = uiState.open ? (uiState.tab === 'status' ? renderStatusTab(campaign, state, atmo) : (uiState.tab === 'bag' ? renderBagTab(campaign, state) : renderChronicleTab(slot))) : '';

  barEl.hidden = false;
  barEl.innerHTML = `<div class="rpg-hud-mini" data-hud-toggle>
      <div class="rpg-hud-stats">${miniChips || '<span class="rpg-mini-chip">剧本进行中</span>'}${metaText ? `<span class="rpg-mini-meta">${escapeHtml(metaText)}</span>` : ''}</div>
      <button type="button" class="rpg-hud-expand-btn" data-hud-toggle aria-expanded="${uiState.open}">${uiState.open ? '收起 ▴' : '面板 ▾'}</button>
    </div>
    <div class="rpg-ambient-ribbon" aria-hidden="true"></div>
    <div class="rpg-hud-panel" ${uiState.open ? '' : 'hidden'}>
      <div class="rpg-panel-head">
        <div class="rpg-tabs" style="border:none;padding:0">
          <button type="button" class="rpg-tab-btn ${uiState.tab === 'status' ? 'is-active' : ''}" data-hud-tab="status">状态与属性</button>
          <button type="button" class="rpg-tab-btn ${uiState.tab === 'bag' ? 'is-active' : ''}" data-hud-tab="bag">行囊与任务</button>
          <button type="button" class="rpg-tab-btn ${uiState.tab === 'chronicle' ? 'is-active' : ''}" data-hud-tab="chronicle">编年史与人物志</button>
        </div>
        <div class="rpg-skin-pills">${skinPills}</div>
      </div>${panelBody}
    </div>`;
  if (pendingDeltas.length) spawnFloatingDeltas(barEl, pendingDeltas);

  const commitEdits = (edits, cue = 'confirm', toast = '') => {
    const rebased = rebaseRpgState({ campaign, slot, messages: msgs, manualEdits: edits });
    upsertRpgSlot({ ...slot, ...rebased });
    flushNativeSettings(); playTaptic(cue);
    if (toast) showToast?.(toast);
    onUpdated?.();
  };

  barEl.onclick = e => {
    if (e.target.closest?.('[data-hud-toggle]') && !e.target.closest?.('.rpg-hud-panel')) { uiState.open = !uiState.open; uiState.editKey = ''; playTaptic('reveal'); renderRpgHudBar(barEl, opts); return; }
    const tabBtn = e.target.closest?.('[data-hud-tab]');
    if (tabBtn) { uiState.tab = tabBtn.dataset.hudTab; uiState.editKey = ''; playTaptic('tick', { slotIndex: { status: 1, bag: 3, chronicle: 5 }[uiState.tab] || 2 }); renderRpgHudBar(barEl, opts); return; }
    const skinBtn = e.target.closest?.('[data-hud-skin]');
    if (skinBtn) { upsertRpgCampaign({ ...campaign, skin: skinBtn.dataset.hudSkin }, undefined, { markStale: false, syncFts: false }); flushNativeSettings(); playTaptic('tick', { slotIndex: 4 }); onUpdated?.(); return; }
    const duoBtn = e.target.closest?.('[data-hud-duo]');
    if (duoBtn) { uiState.duoSide = duoBtn.dataset.hudDuo; playTaptic('tick', { slotIndex: 2 }); renderRpgHudBar(barEl, opts); return; }
    const editBtn = e.target.closest?.('[data-hud-edit]');
    if (editBtn) { uiState.editKey = editBtn.dataset.hudEdit; playTaptic('tick', { slotIndex: 1 }); renderRpgHudBar(barEl, opts); barEl.querySelector('[data-hud-edit-input]')?.focus(); return; }
    if (e.target.closest?.('[data-hud-cancel-edit]')) { uiState.editKey = ''; playTaptic('cancel'); renderRpgHudBar(barEl, opts); return; }
    const saveKeyBtn = e.target.closest?.('[data-hud-save-key]');
    if (saveKeyBtn) {
      const k = saveKeyBtn.dataset.hudSaveKey, inp = barEl.querySelector('[data-hud-edit-input]'), f = campaign.fields.find(x => x.key === k);
      if (!f || !inp) return;
      if (f.type === 'bar' && (Number(inp.value) < f.min || Number(inp.value) > f.max)) playTaptic('boundary');
      uiState.editKey = '';
      commitEdits({ [k]: inp.value }, 'confirm', `已校正「${f.label}」并锁定基线`);
      return;
    }
    const addBtn = e.target.closest?.('[data-hud-add-item]');
    if (addBtn) {
      const k = addBtn.dataset.hudAddItem, text = String(barEl.querySelector(`[data-hud-add-inp="${k}"]`)?.value || '').trim();
      if (!text) { playTaptic('boundary'); return; }
      const cur = Array.isArray(state[k]) ? [...state[k]] : [];
      if (!cur.includes(text)) cur.push(text);
      commitEdits({ [k]: cur }, 'confirm'); return;
    }
    const rmBtn = e.target.closest?.('[data-hud-rm-item]');
    if (rmBtn) {
      const [k, iStr] = rmBtn.dataset.hudRmItem.split(':'), cur = Array.isArray(state[k]) ? [...state[k]] : [];
      cur.splice(Number(iStr), 1); commitEdits({ [k]: cur }, 'cancel'); return;
    }
    const qBtn = e.target.closest?.('[data-hud-toggle-q]');
    if (qBtn) {
      const [k, iStr] = qBtn.dataset.hudToggleQ.split(':'), cur = Array.isArray(state[k]) ? [...state[k]] : [], idx = Number(iStr);
      if (cur[idx] == null) return;
      cur[idx] = cur[idx].startsWith('✓ ') ? cur[idx].slice(2) : `✓ ${cur[idx]}`;
      commitEdits({ [k]: cur }, 'homeAnchor'); return;
    }
    if (e.target.closest?.('[data-hud-save-wm]')) {
      const nextSlot = { ...slot, worldMemory: { chronicle: barEl.querySelector('[data-hud-wm="chronicle"]')?.value || '', npcs: barEl.querySelector('[data-hud-wm="npcs"]')?.value || '', milestones: barEl.querySelector('[data-hud-wm="milestones"]')?.value || '' } };
      upsertRpgSlot(nextSlot, undefined, { syncFts: true }); ensureRpgEpoch({ campaign, slot: nextSlot, force: true });
      flushNativeSettings(); playTaptic('confirm'); onUpdated?.(); showToast?.('世界记忆账本已保存并刷新冻结纪元'); return;
    }
    if (e.target.closest?.('[data-hud-archive]')) { archiveCurrentRpgAct({ store, conv, onUpdated, showToast }); return; }
    if (e.target.closest?.('[data-hud-studio]')) { uiState.open = false; playTaptic('reveal'); onOpenStudio?.(); }
  };
  barEl.onkeydown = e => {
    if (e.key !== 'Enter') return;
    if (e.target?.matches?.('[data-hud-edit-input]')) { e.preventDefault(); barEl.querySelector('[data-hud-save-key]')?.click(); }
    else if (e.target?.matches?.('[data-hud-add-inp]')) { e.preventDefault(); barEl.querySelector(`[data-hud-add-item="${e.target.dataset.hudAddInp}"]`)?.click(); }
  };
}

export function archiveCurrentRpgAct({ store, conv, onUpdated, showToast } = {}) {
  const { campaign, slot } = resolveRpgContext(conv);
  if (!campaign || !slot) { showToast?.('当前不是 RPG 剧本会话'); return false; }
  const note = prompt('输入本幕归档标题或里程碑摘要（将写入世界编年史并刷新冻结纪元）：');
  if (note == null || !note.trim()) return false;
  const rebased = rebaseRpgState({ campaign, slot, messages: getConversationMessages(store, conv.id) });
  const prevMs = String(slot.worldMemory?.milestones || '').trim(), prevCh = String(slot.worldMemory?.chronicle || '').trim();
  const nextSlot = {
    ...slot, ...rebased,
    worldMemory: { ...slot.worldMemory, milestones: prevMs ? `${prevMs}\n- ${note.trim()}` : `- ${note.trim()}`, chronicle: prevCh ? `${prevCh}\n【本幕归档】${note.trim()}` : `【本幕归档】${note.trim()}` }
  };
  upsertRpgSlot(nextSlot, undefined, { syncFts: true }); ensureRpgEpoch({ campaign, slot: nextSlot, force: true });
  flushNativeSettings(); playTaptic('homeAnchor'); onUpdated?.();
  showToast?.('已归档本幕、锁定基线并刷新冻结纪元');
  return true;
}

export async function exportActiveRpgBlueprint({ conv, showToast } = {}) {
  const { campaign } = resolveRpgContext(conv);
  if (!campaign) { showToast?.('未找到当前剧本蓝图'); return; }
  const json = exportCampaignBlueprintJson(campaign);
  try { await navigator.clipboard.writeText(json); playTaptic('confirm'); showToast?.(`已复制「${campaign.title}」蓝图 JSON 到剪贴板`); }
  catch { prompt('复制下方剧本蓝图 JSON：', json); }
}
