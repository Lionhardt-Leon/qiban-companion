/* Group creation/editing modal & IME-safe @ mention picker popover (native ESM, zero direct storage/fetch). */

import { escapeHtml } from './markdown.js';
import { createGroupConversation, DEFAULT_GROUP_SETTINGS, deleteGroupConversation, normalizeGroupSettings, updateGroupConversation } from './storage.js';
import { extractAtQueryAtCursor } from './roundtable_parser.js';

export function openGroupModal(modal, { store, existing = null, onSave, onDelete, onOpenPool, onOpenTts, showToast } = {}) {
  if (!modal) return;
  const chars = store?.characters || [];
  if (!chars.length) { showToast?.('请先创建至少 1 位角色，再组建圆桌群聊。'); return; }
  const isEdit = Boolean(existing);
  const selected = new Set(existing?.memberIds || chars.slice(0, Math.min(3, chars.length)).map(c => c.id));
  const gs = normalizeGroupSettings(existing?.groupSettings || DEFAULT_GROUP_SETTINGS);

  const memberRows = chars.map(c => `
    <label class="group-member-pick">
      <input type="checkbox" data-gm-id="${escapeHtml(c.id)}" ${selected.has(c.id) ? 'checked' : ''}>
      <span class="group-member-name">${escapeHtml(c.name)}</span>
      <span class="hint-text">${escapeHtml(String(c.description || c.prompt || '').slice(0, 28))}</span>
    </label>`).join('');

  modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="${isEdit ? '群聊设置' : '新建圆桌群聊'}">
    <div class="sheet-head">
      <h2>${isEdit ? '圆桌群聊设置' : '新建圆桌群聊'}</h2>
      <button type="button" class="btn" data-close>取消</button>
    </div>
    <form id="group-form" class="sheet-body">
      <label class="field-label">群聊名称<input id="gf-title" type="text" maxlength="100" value="${escapeHtml(existing?.title || '')}" placeholder="留空自动按成员命名，如：茶话会"></label>
      <section class="card-section">
        <h3>选择群成员（已选 <strong id="gf-cnt">${selected.size}</strong> 位）</h3>
        <div class="group-member-grid">${memberRows}</div>
      </section>
      <section class="card-section">
        <h3>圆桌互动规则</h3>
        <label class="row-inline" style="font-size:13px"><input id="gf-auto" type="checkbox" ${gs.autoBotChat ? 'checked' : ''}> 自动回复消息（关闭后仅 @ 点名触发）</label>
        <label class="row-inline" style="font-size:13px"><input id="gf-idle" type="checkbox" ${gs.idleTalk ? 'checked' : ''}> 允许空消息触发群内轻松开场</label>
        <label class="row-inline" style="font-size:13px"><input id="gf-bot-at" type="checkbox" ${gs.botAtMentionTriggersReply ? 'checked' : ''}> 角色句首 @ 互叫时触发被点名角色接话</label>
        <div class="group-num-row">
          <label class="field-label">同场参与人数上限（2–20）<input id="gf-maxp" type="number" min="2" max="20" value="${gs.maxParticipants}"></label>
          <label class="field-label">AI 连续互聊轮次上限（1–6）<input id="gf-chain" type="number" min="1" max="6" value="${gs.botChainLimit}"></label>
        </div>
      </section>
      ${isEdit ? `<section class="card-section">
        <h3>群聊并发与语音能力</h3>
        <div class="row-inline">
          <button type="button" class="btn" id="gf-open-pool">⚡ 多通道并发池</button>
          <button type="button" class="btn" id="gf-open-tts">🔊 群多音色设置</button>
          <button type="button" class="btn btn-danger" id="gf-delete">删除群聊</button>
        </div>
      </section>` : ''}
      <div class="row-inline">
        <button type="submit" class="btn btn-primary">${isEdit ? '保存群设置' : '创建并进入群聊'}</button>
      </div>
    </form>
  </div>`;

  const q = sel => modal.querySelector(sel);
  const close = () => { modal.hidden = true; };
  q('[data-close]').onclick = close;
  modal.onclick = e => { if (e.target === modal) close(); };
  modal.querySelectorAll('[data-gm-id]').forEach(cb => {
    cb.onchange = () => {
      const cnt = modal.querySelectorAll('[data-gm-id]:checked').length;
      if (q('#gf-cnt')) q('#gf-cnt').textContent = String(cnt);
    };
  });
  if (q('#gf-open-pool')) q('#gf-open-pool').onclick = () => { close(); onOpenPool?.(); };
  if (q('#gf-open-tts')) q('#gf-open-tts').onclick = () => { close(); onOpenTts?.(); };
  if (q('#gf-delete')) q('#gf-delete').onclick = () => {
    if (!confirm(`确定删除群聊「${existing.title}」及其全部记录？`)) return;
    const next = deleteGroupConversation(store, existing.id);
    close();
    onDelete?.(next);
  };

  q('#group-form').onsubmit = e => {
    e.preventDefault();
    const memberIds = Array.from(modal.querySelectorAll('[data-gm-id]:checked')).map(el => el.dataset.gmId);
    if (!memberIds.length) { showToast?.('请至少选择 1 位群成员'); return; }
    const groupSettings = normalizeGroupSettings({
      autoBotChat: q('#gf-auto').checked,
      idleTalk: q('#gf-idle').checked,
      botAtMentionTriggersReply: q('#gf-bot-at').checked,
      maxParticipants: Number(q('#gf-maxp').value),
      botChainLimit: Number(q('#gf-chain').value)
    });
    const title = q('#gf-title').value.trim();
    try {
      const next = isEdit
        ? updateGroupConversation(store, existing.id, { title, memberIds, groupSettings })
        : createGroupConversation(store, { title, memberIds, groupSettings });
      close();
      onSave?.(next);
    } catch (err) {
      showToast?.(err?.message || '保存群聊失败');
    }
  };
  modal.hidden = false;
}

/* IME-safe @ mention picker: ONLY updates sibling #mention-popover; NEVER re-renders #composer-input parent. */
export function createAtMentionPicker({ popoverEl, inputEl, getGroupMembers }) {
  if (!popoverEl || !inputEl) return { hide: () => {}, isOpen: () => false, handleKeyDown: () => false };
  let composing = false, activeMatch = null, items = [], activeIdx = 0;

  const hide = () => {
    activeMatch = null;
    items = [];
    activeIdx = 0;
    popoverEl.hidden = true;
    popoverEl.innerHTML = '';
  };

  const applyChoice = item => {
    if (!activeMatch || !item) return;
    const val = inputEl.value;
    const insert = `@${item.name} `;
    inputEl.value = val.slice(0, activeMatch.start) + insert + val.slice(activeMatch.end);
    const caret = activeMatch.start + insert.length;
    try { inputEl.setSelectionRange(caret, caret); } catch {}
    inputEl.focus();
    hide();
  };

  const renderPopover = () => {
    if (!items.length) { hide(); return; }
    popoverEl.innerHTML = items.map((it, idx) =>
      `<button type="button" class="mention-opt ${idx === activeIdx ? 'is-active' : ''}" role="option" data-m-idx="${idx}"><strong>@${escapeHtml(it.name)}</strong><span>${escapeHtml(it.hint || '')}</span></button>`
    ).join('');
    popoverEl.hidden = false;
  };

  const refresh = () => {
    if (composing) return;
    const members = getGroupMembers?.() || [];
    if (!members.length) { hide(); return; }
    const match = extractAtQueryAtCursor(inputEl.value, inputEl.selectionStart);
    if (!match) { hide(); return; }
    const q = match.query.toLowerCase();
    const candidates = [
      { id: 'all', name: '全体', hint: '点名全部在场成员' },
      ...members.map(m => ({ id: m.id, name: m.name, hint: '群成员' }))
    ];
    items = q ? candidates.filter(c => c.name.toLowerCase().includes(q)) : candidates;
    activeMatch = match;
    activeIdx = Math.min(activeIdx, Math.max(0, items.length - 1));
    renderPopover();
  };

  inputEl.addEventListener('compositionstart', () => { composing = true; });
  inputEl.addEventListener('compositionend', () => { composing = false; refresh(); });
  inputEl.addEventListener('input', refresh);
  inputEl.addEventListener('click', refresh);
  inputEl.addEventListener('keyup', e => {
    if (['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
    refresh();
  });

  // Prevent textarea blur when tapping a mention option
  popoverEl.onmousedown = e => e.preventDefault();
  popoverEl.onclick = e => {
    const btn = e.target.closest?.('[data-m-idx]');
    if (!btn) return;
    applyChoice(items[Number(btn.dataset.mIdx)]);
  };

  const handleKeyDown = e => {
    if (popoverEl.hidden || !items.length || e.isComposing) return false;
    if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = (activeIdx + 1) % items.length; renderPopover(); return true; }
    if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = (activeIdx - 1 + items.length) % items.length; renderPopover(); return true; }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); applyChoice(items[activeIdx]); return true; }
    if (e.key === 'Escape') { e.preventDefault(); hide(); return true; }
    return false;
  };

  return { hide, refresh, isOpen: () => !popoverEl.hidden && items.length > 0, handleKeyDown };
}
