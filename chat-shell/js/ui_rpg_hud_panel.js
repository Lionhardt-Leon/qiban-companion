/* RPG HUD 3-tab dropdown panel renderer & delegated click handler (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { partitionRpgFields } from './rpg_dice.js';

const QUEST_RE = /(?:quest|task|mission|promise|目标|任务|委托|约定|记事)/i;
const barRatio = (f, val) => Math.max(0, Math.min(1, (Number(val) - (f.min ?? 0)) / Math.max(1, (f.max ?? 100) - (f.min ?? 0))));

function renderFieldCard(f, state, atmo, editKey) {
  const val = state[f.key] ?? f.value;
  const editBox = editKey === f.key ? `<div class="rpg-inline-form">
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
}

export function renderHudStatusTab(campaign, state, atmo, uiState) {
  const isDuo = campaign.perspective === 'duo';
  const side = uiState.duoSide === 'player' ? 'player' : 'partner';
  const { sharedFields, statusFields } = partitionRpgFields(campaign.fields, { perspective: campaign.perspective, duoSide: side });
  if (!isDuo) {
    return `<div class="rpg-stat-grid">${statusFields.map(f => renderFieldCard(f, state, atmo, uiState.editKey)).join('')}</div>`;
  }
  const partnerName = campaign.partnerPersona?.name || campaign.sourceCharSnapshot?.name || '对方';
  const playerName = campaign.playerPersona?.name || '主角';
  const sharedSection = sharedFields.length
    ? `<div class="rpg-shared-section"><div class="rpg-section-label">公共场景与关系</div><div class="rpg-stat-grid">${sharedFields.map(f => renderFieldCard(f, state, atmo, uiState.editKey)).join('')}</div></div>`
    : '';
  const duoToggle = `<div class="row-inline" style="justify-content:space-between;flex-wrap:wrap">
    <div class="rpg-duo-switch">
      <button type="button" class="rpg-duo-btn ${side === 'partner' ? 'is-active' : ''}" data-hud-duo="partner">${escapeHtml(partnerName)}</button>
      <button type="button" class="rpg-duo-btn ${side === 'player' ? 'is-active' : ''}" data-hud-duo="player">${escapeHtml(playerName)}</button>
    </div>
    ${side === 'partner' && campaign.partnerPersona?.personality ? `<span class="hint-text">${escapeHtml(campaign.partnerPersona.personality.slice(0, 36))}</span>` : ''}
  </div>`;
  const roleCards = statusFields.length
    ? `<div class="rpg-stat-grid">${statusFields.map(f => renderFieldCard(f, state, atmo, uiState.editKey)).join('')}</div>`
    : `<p class="hint-text">${side === 'partner' ? '对方' : '主角'}暂无专属状态字段，可在「剧本工作台 → 状态栏」中新增。</p>`;
  return `${sharedSection}${duoToggle}${roleCards}`;
}

export function renderHudBagTab(campaign, state) {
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

export function renderHudChronicleTab(slot) {
  const wm = slot?.worldMemory || { chronicle: '', npcs: '', milestones: '' };
  return `<div class="rpg-edit-card">
    <label class="field-label">L0 冻结世界编年史<textarea data-hud-wm="chronicle" rows="3">${escapeHtml(wm.chronicle || '')}</textarea></label>
    <label class="field-label">NPC 人物志<textarea data-hud-wm="npcs" rows="2">${escapeHtml(wm.npcs || '')}</textarea></label>
    <label class="field-label">里程碑与刻痕<textarea data-hud-wm="milestones" rows="2">${escapeHtml(wm.milestones || '')}</textarea></label>
    <div class="row-inline"><button type="button" class="btn btn-primary" data-hud-save-wm>保存并刷新纪元</button><button type="button" class="btn" data-hud-archive>归档本幕</button><button type="button" class="btn" data-hud-studio>剧本工作台</button></div>
  </div>`;
}

export function handleHudPanelClick(e, { barEl, campaign, slot, state, uiState, playTaptic, commitEdits, onSaveWm, onArchive, onOpenStudio, rerender }) {
  const duoBtn = e.target.closest?.('[data-hud-duo]');
  if (duoBtn) { uiState.duoSide = duoBtn.dataset.hudDuo === 'player' ? 'player' : 'partner'; uiState.editKey = ''; playTaptic('tick', { slotIndex: 2 }); rerender(); return true; }
  const editBtn = e.target.closest?.('[data-hud-edit]');
  if (editBtn) { uiState.editKey = editBtn.dataset.hudEdit; playTaptic('tick', { slotIndex: 1 }); rerender(); barEl.querySelector('[data-hud-edit-input]')?.focus(); return true; }
  if (e.target.closest?.('[data-hud-cancel-edit]')) { uiState.editKey = ''; playTaptic('cancel'); rerender(); return true; }
  const saveKeyBtn = e.target.closest?.('[data-hud-save-key]');
  if (saveKeyBtn) {
    const k = saveKeyBtn.dataset.hudSaveKey, inp = barEl.querySelector('[data-hud-edit-input]'), f = campaign.fields.find(x => x.key === k);
    if (!f || !inp) return true;
    if (f.type === 'bar' && (Number(inp.value) < f.min || Number(inp.value) > f.max)) playTaptic('boundary');
    uiState.editKey = '';
    commitEdits({ [k]: inp.value }, 'confirm', `已校正「${f.label}」并锁定基线`);
    return true;
  }
  const addBtn = e.target.closest?.('[data-hud-add-item]');
  if (addBtn) {
    const k = addBtn.dataset.hudAddItem, text = String(barEl.querySelector(`[data-hud-add-inp="${k}"]`)?.value || '').trim();
    if (!text) { playTaptic('boundary'); return true; }
    const cur = Array.isArray(state[k]) ? [...state[k]] : [];
    if (!cur.includes(text)) cur.push(text);
    commitEdits({ [k]: cur }, 'confirm');
    return true;
  }
  const rmBtn = e.target.closest?.('[data-hud-rm-item]');
  if (rmBtn) {
    const [k, iStr] = rmBtn.dataset.hudRmItem.split(':'), cur = Array.isArray(state[k]) ? [...state[k]] : [];
    cur.splice(Number(iStr), 1); commitEdits({ [k]: cur }, 'cancel');
    return true;
  }
  const qBtn = e.target.closest?.('[data-hud-toggle-q]');
  if (qBtn) {
    const [k, iStr] = qBtn.dataset.hudToggleQ.split(':'), cur = Array.isArray(state[k]) ? [...state[k]] : [], idx = Number(iStr);
    if (cur[idx] == null) return true;
    cur[idx] = cur[idx].startsWith('✓ ') ? cur[idx].slice(2) : `✓ ${cur[idx]}`;
    commitEdits({ [k]: cur }, 'homeAnchor');
    return true;
  }
  if (e.target.closest?.('[data-hud-save-wm]')) { onSaveWm(); return true; }
  if (e.target.closest?.('[data-hud-archive]')) { onArchive(); return true; }
  if (e.target.closest?.('[data-hud-studio]')) { uiState.open = false; playTaptic('reveal'); onOpenStudio?.(); return true; }
  return false;
}
