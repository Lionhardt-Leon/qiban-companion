/* RPG Studio personas & cast tab: player persona, bound partner persona & standalone NPC cast (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { normalizeCastMember, readGlobalUserPersona } from './rpg_schema.js';

export function readStudioCastTab(modal, draft) {
  const q = sel => modal.querySelector(sel);
  if (q('#rs-pp-name')) {
    draft.playerPersona = {
      name: q('#rs-pp-name').value.trim(),
      identity: q('#rs-pp-id')?.value.trim() || '',
      traits: q('#rs-pp-traits')?.value.trim() || '',
      relation: q('#rs-pp-rel')?.value.trim() || ''
    };
  }
  if (q('#rs-pt-name')) {
    draft.partnerPersona = {
      name: q('#rs-pt-name').value.trim(),
      outfit: q('#rs-pt-outfit')?.value.trim() || '',
      appearance: q('#rs-pt-app')?.value.trim() || '',
      personality: q('#rs-pt-pers')?.value.trim() || '',
      prompt: q('#rs-pt-prompt')?.value.trim() || ''
    };
  }
}

export function hydrateStudioCastInputs(modal, draft) {
  const pp = draft.playerPersona || {};
  const pt = draft.partnerPersona || {};
  const setVal = (sel, v) => { const el = modal.querySelector(sel); if (el) el.value = v || ''; };
  setVal('#rs-pp-traits', pp.traits);
  setVal('#rs-pt-app', pt.appearance);
  setVal('#rs-pt-pers', pt.personality);
  setVal('#rs-pt-prompt', pt.prompt);
}

export function renderStudioCastTab(draft) {
  const pp = draft.playerPersona || {};
  const pt = draft.partnerPersona || {};
  const isBound = Boolean(draft.sourceCharId || draft.sourceCharSnapshot?.name);
  const showPartnerCard = isBound || draft.perspective === 'duo';
  const cast = Array.isArray(draft.cast) ? draft.cast : [];

  const playerCard = `<div class="rpg-edit-card">
    <div class="row-inline" style="justify-content:space-between;flex-wrap:wrap">
      <strong>主角人设（冻结写入本剧本系统档案）</strong>
      <button type="button" class="btn" data-rs-import-user>一键带入全局默认人设</button>
    </div>
    <div class="rpg-grid-2">
      <label class="field-label">主角称呼<input id="rs-pp-name" type="text" maxlength="40" value="${escapeHtml(pp.name || '')}" placeholder="留空则沿用全局称呼"></label>
      <label class="field-label">与核心角色关系<input id="rs-pp-rel" type="text" maxlength="200" value="${escapeHtml(pp.relation || '')}" placeholder="如：同门师弟 / 雇主 / 青梅竹马"></label>
    </div>
    <label class="field-label">身份背景<input id="rs-pp-id" type="text" maxlength="300" value="${escapeHtml(pp.identity || '')}" placeholder="如：流落边境的剑客 / 刚入职的研究员"></label>
    <label class="field-label">性格与外貌描写<textarea id="rs-pp-traits" rows="2" placeholder="主角的性格底色、外貌特征、习惯或底线…"></textarea></label>
  </div>`;

  const partnerCard = showPartnerCard ? `<div class="rpg-edit-card">
    <strong>对方 / 核心角色人设${isBound ? `（已读取「${escapeHtml(draft.sourceCharSnapshot?.name || pt.name)}」底色）` : ''}</strong>
    ${isBound ? '<div class="hint-text">平行剧本默认承接原角色世界观与衣着，不会被现代都市同居模板强行覆盖；可在下方微调。</div>' : ''}
    <div class="rpg-grid-2">
      <label class="field-label">角色名称<input id="rs-pt-name" type="text" maxlength="60" value="${escapeHtml(pt.name || '')}" placeholder="对方角色名"></label>
      <label class="field-label">初始穿着（可选）<input id="rs-pt-outfit" type="text" maxlength="200" value="${escapeHtml(pt.outfit || '')}" placeholder="留空则承接角色原设衣着"></label>
    </div>
    <label class="field-label">外貌特征<textarea id="rs-pt-app" rows="2" placeholder="身形、发色、神态或标志性细节…"></textarea></label>
    <label class="field-label">性格与关系设定<textarea id="rs-pt-pers" rows="2" placeholder="性格反差、说话口吻、对待主角的态度…"></textarea></label>
    <label class="field-label">角色底色完整设定（仅本平行剧本静态生效）<textarea id="rs-pt-prompt" rows="3" placeholder="角色背景、世界观底色与核心人设…"></textarea></label>
  </div>` : '';

  const castRows = cast.map((c, i) => `<div class="rpg-edit-card">
    <div class="row-inline" style="justify-content:space-between">
      <strong>${escapeHtml(c.name)}${c.relation ? ` <span class="conv-item-badge">${escapeHtml(c.relation)}</span>` : ''}</strong>
      <button type="button" class="btn btn-danger" data-rs-delcast="${i}">删</button>
    </div>
    <div class="hint-text">${escapeHtml([c.outfit && `穿着:${c.outfit}`, c.appearance && `外貌:${c.appearance}`, c.personality && `性格:${c.personality}`].filter(Boolean).join(' · ') || '基础角色')}</div>
  </div>`).join('');

  const castCard = !isBound ? `<div class="rpg-edit-card">
    <strong>核心角色 / 初始 NPC 列表（${cast.length}/5 · 冻结写入开局）</strong>
    <div class="hint-text">独立世界剧本可预设 1–5 名初始角色，避免 AI 随机生成无关路人。</div>
    <div class="rpg-grid-2">
      <input id="rs-nc-name" type="text" maxlength="40" placeholder="角色姓名">
      <input id="rs-nc-rel" type="text" maxlength="120" placeholder="与主角关系，如：师姐 / 线人">
      <input id="rs-nc-outfit" type="text" maxlength="160" placeholder="初始穿着/装备">
      <input id="rs-nc-app" type="text" maxlength="200" placeholder="外貌特征">
    </div>
    <textarea id="rs-nc-pers" rows="2" placeholder="性格、立场与说话风格…"></textarea>
    <div class="row-inline"><button type="button" class="btn btn-primary" data-rs-addcast ${cast.length >= 5 ? 'disabled' : ''}>＋ 添加初始角色</button></div>
  </div>${castRows}` : '';

  return `${playerCard}${partnerCard}${castCard}`;
}

export function handleStudioCastClick(e, { modal, draft, render, showToast }) {
  if (e.target.closest?.('[data-rs-import-user]')) {
    readStudioCastTab(modal, draft);
    const gp = readGlobalUserPersona();
    draft.playerPersona = {
      ...draft.playerPersona,
      name: gp.name || draft.playerPersona?.name || '',
      identity: gp.identity || draft.playerPersona?.identity || ''
    };
    render();
    showToast?.(gp.identity ? `已带入全局人设「${gp.name}」` : `已带入全局称呼「${gp.name}」（全局简介为空，可手动补充）`);
    return true;
  }

  if (e.target.closest?.('[data-rs-addcast]')) {
    readStudioCastTab(modal, draft);
    if ((draft.cast || []).length >= 5) { showToast?.('最多添加 5 名初始角色'); return true; }
    const name = modal.querySelector('#rs-nc-name')?.value.trim();
    if (!name) { showToast?.('请填写角色姓名'); return true; }
    const member = normalizeCastMember({
      name,
      relation: modal.querySelector('#rs-nc-rel')?.value || '',
      outfit: modal.querySelector('#rs-nc-outfit')?.value || '',
      appearance: modal.querySelector('#rs-nc-app')?.value || '',
      personality: modal.querySelector('#rs-nc-pers')?.value || ''
    }, (draft.cast || []).length);
    if (member) {
      if (!Array.isArray(draft.cast)) draft.cast = [];
      draft.cast.push(member);
    }
    render();
    return true;
  }

  const delBtn = e.target.closest?.('[data-rs-delcast]');
  if (delBtn) {
    readStudioCastTab(modal, draft);
    draft.cast.splice(Number(delBtn.dataset.rsDelcast), 1);
    render();
    return true;
  }

  return false;
}
