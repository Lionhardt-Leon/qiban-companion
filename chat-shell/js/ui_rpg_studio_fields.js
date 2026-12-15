/* RPG Studio status fields tab: owner badges, pinned toggle, AI update hints & in-place edit (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { createId } from './storage.js';
import { RPG_FIELD_OWNERS, RPG_FIELD_TYPES, RPG_OWNER_LABELS, normalizeRpgField } from './rpg_schema.js';

const FIELD_TYPE_LABELS = { bar: '进度条', counter: '数值徽章', tags: '词条胶囊', text: '文本状态', list: '列表/行囊' };

const ownerOptions = selected => RPG_FIELD_OWNERS.map(o => `<option value="${o}" ${selected === o ? 'selected' : ''}>${RPG_OWNER_LABELS[o]}</option>`).join('');
const typeOptions = selected => RPG_FIELD_TYPES.map(t => `<option value="${t}" ${selected === t ? 'selected' : ''}>${FIELD_TYPE_LABELS[t]}</option>`).join('');

export function renderStudioFieldsTab(draft, uiState) {
  const defaultOwner = draft.perspective === 'duo' ? 'partner' : 'player';
  const rows = (draft.fields || []).map((f, i) => {
    const valStr = Array.isArray(f.value) ? f.value.join('、') : String(f.value ?? '');
    if (uiState.editFieldIdx === i) {
      return `<div class="rpg-edit-card">
        <strong>编辑字段 · ${escapeHtml(f.label)}</strong>
        <div class="rpg-grid-2">
          <label class="field-label">名称<input id="rs-ef-label" type="text" maxlength="24" value="${escapeHtml(f.label)}"></label>
          <label class="field-label">归属方<select id="rs-ef-owner">${ownerOptions(f.owner)}</select></label>
          <label class="field-label">类型<select id="rs-ef-type">${typeOptions(f.type)}</select></label>
          <label class="field-label">上限<input id="rs-ef-max" type="number" value="${f.max ?? 100}"></label>
        </div>
        <label class="field-label">初始值<input id="rs-ef-val" type="text" value="${escapeHtml(valStr)}" placeholder="初始值"></label>
        <div class="hint-text">词条/列表请用逗号分隔；文本可填初始描写或留空</div>
        <label class="field-label">AI 更新提示（可选）<input id="rs-ef-hint" type="text" maxlength="120" value="${escapeHtml(f.hint || '')}" placeholder="如：有身体接触或情绪波动时更新简短具象状态"></label>
        <div class="row-inline" style="justify-content:space-between">
          <label class="soul-pin-label"><input id="rs-ef-pin" type="checkbox" ${f.pinned ? 'checked' : ''}> 钉选顶栏</label>
          <div class="row-inline">
            <button type="button" class="btn btn-primary" data-rs-savefld="${i}">保存</button>
            <button type="button" class="btn" data-rs-cancelfld>取消</button>
          </div>
        </div>
      </div>`;
    }
    return `<div class="rpg-edit-card">
      <div class="row-inline" style="justify-content:space-between;gap:6px">
        <div class="row-inline" style="flex-wrap:wrap;gap:4px">
          <strong>${escapeHtml(f.label)}</strong>
          <span class="rpg-owner-badge is-${escapeHtml(f.owner || 'shared')}">${RPG_OWNER_LABELS[f.owner] || '公共场景'}</span>
          <span class="conv-item-badge">${FIELD_TYPE_LABELS[f.type] || f.type}</span>
          ${f.pinned ? '<span class="conv-item-badge">★顶栏</span>' : ''}
        </div>
        <div class="row-inline">
          <button type="button" class="btn" data-rs-editfld="${i}">编</button>
          <button type="button" class="btn btn-danger" data-rs-delfld="${i}">删</button>
        </div>
      </div>
      <div class="hint-text">初始: ${escapeHtml(valStr || '—')}${f.type === 'bar' ? ` / ${f.max}` : ''}${f.hint ? ` · 提示: ${escapeHtml(f.hint)}` : ''}</div>
    </div>`;
  }).join('');

  return `<div class="rpg-edit-card">
    <strong>新增自定义状态栏积木（5 种类型 · 三方归属）</strong>
    <div class="rpg-grid-2">
      <input id="rs-nf-label" type="text" maxlength="24" placeholder="名称，如：嘴巴 / 羞耻 / 体力">
      <select id="rs-nf-owner" aria-label="归属方">${ownerOptions(defaultOwner)}</select>
      <select id="rs-nf-type" aria-label="字段类型">${typeOptions('bar')}</select>
      <input id="rs-nf-max" type="number" value="100" placeholder="上限">
    </div>
    <input id="rs-nf-val" type="text" placeholder="初始值">
    <div class="hint-text">词条/列表用逗号分隔；文本可留空或填初始描写</div>
    <input id="rs-nf-hint" type="text" maxlength="120" placeholder="AI 更新提示（可选），如：有身体接触或情绪波动时更新简短具象状态">
    <div class="row-inline" style="justify-content:space-between">
      <label class="soul-pin-label"><input id="rs-nf-pin" type="checkbox"> 钉选顶栏</label>
      <button type="button" class="btn btn-primary" data-rs-addfld>＋ 添加字段</button>
    </div>
  </div>${rows}`;
}

export function handleStudioFieldsClick(e, { modal, draft, uiState, render, showToast }) {
  if (e.target.closest?.('[data-rs-addfld]')) {
    const label = modal.querySelector('#rs-nf-label')?.value.trim();
    if (!label) { showToast?.('请填写字段名称'); return true; }
    const f = normalizeRpgField({
      key: createId('f').slice(0, 14),
      label,
      owner: modal.querySelector('#rs-nf-owner')?.value || (draft.perspective === 'duo' ? 'partner' : 'player'),
      type: modal.querySelector('#rs-nf-type')?.value || 'text',
      value: modal.querySelector('#rs-nf-val')?.value || '',
      max: Number(modal.querySelector('#rs-nf-max')?.value) || 100,
      pinned: modal.querySelector('#rs-nf-pin')?.checked === true,
      hint: modal.querySelector('#rs-nf-hint')?.value || ''
    }, draft.fields.length, { perspective: draft.perspective });
    if (f) draft.fields.push(f);
    uiState.editFieldIdx = -1;
    render();
    return true;
  }

  const editBtn = e.target.closest?.('[data-rs-editfld]');
  if (editBtn) {
    uiState.editFieldIdx = Number(editBtn.dataset.rsEditfld);
    render();
    return true;
  }

  if (e.target.closest?.('[data-rs-cancelfld]')) {
    uiState.editFieldIdx = -1;
    render();
    return true;
  }

  const saveBtn = e.target.closest?.('[data-rs-savefld]');
  if (saveBtn) {
    const idx = Number(saveBtn.dataset.rsSavefld);
    const old = draft.fields[idx];
    const label = modal.querySelector('#rs-ef-label')?.value.trim();
    if (!old || !label) { showToast?.('字段名称不能为空'); return true; }
    const updated = normalizeRpgField({
      ...old,
      label,
      owner: modal.querySelector('#rs-ef-owner')?.value || old.owner,
      type: modal.querySelector('#rs-ef-type')?.value || old.type,
      value: modal.querySelector('#rs-ef-val')?.value ?? '',
      max: Number(modal.querySelector('#rs-ef-max')?.value) || 100,
      pinned: modal.querySelector('#rs-ef-pin')?.checked === true,
      hint: modal.querySelector('#rs-ef-hint')?.value || ''
    }, idx, { perspective: draft.perspective });
    if (updated) draft.fields[idx] = updated;
    uiState.editFieldIdx = -1;
    render();
    return true;
  }

  const delBtn = e.target.closest?.('[data-rs-delfld]');
  if (delBtn) {
    const idx = Number(delBtn.dataset.rsDelfld);
    draft.fields.splice(idx, 1);
    if (uiState.editFieldIdx === idx) uiState.editFieldIdx = -1;
    else if (uiState.editFieldIdx > idx) uiState.editFieldIdx--;
    render();
    return true;
  }

  return false;
}
