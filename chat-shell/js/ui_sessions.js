/* Multi-session history drawer (new/switch/rename/delete threads) & contact card editor sheet. */

import { saveBlobAsMedia } from './media_store.js';
import { escapeHtml } from './markdown.js';
import { normalizeCharacterRecord, now } from './storage.js';
import { listThreads, threadTitle } from './message_actions.js';

function formatTime(ts) {
  if (!ts) return '';
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}

export function openThreadsModal(modal, { getStore, getActiveConv, onSelect, onNew, onRename, onDelete, showToast } = {}) {
  if (!modal) return;
  const render = () => {
    const store = getStore?.(), conv = getActiveConv?.();
    if (!store || !conv) { modal.hidden = true; showToast?.('请先选择一个会话'); return; }
    const threads = listThreads(store, conv);
    const canDelete = threads.length > 1;
    const rows = threads.map(t => {
      const id = escapeHtml(t.id);
      const isBranch = Boolean(t.qibanThreadRoot && t.qibanThreadRoot !== t.id);
      return `<div class="provider-item thread-item ${t.id === conv.id ? 'is-active' : ''}">
        <div class="thread-main" data-pick-t="${id}">
          <div class="row-inline"><strong class="thread-title">${escapeHtml(threadTitle(store, t))}</strong>${t.id === conv.id ? '<span class="mode-badge">当前</span>' : ''}${isBranch ? '<span class="conv-item-badge">分支</span>' : ''}</div>
          <div class="hint-text">${t.messageCount} 条消息 · ${escapeHtml(formatTime(t.updatedAt))} · ${escapeHtml(String(t.preview || '').slice(0, 32))}</div>
        </div>
        <div class="row-inline">
          <button type="button" class="btn" data-ren-t="${id}">改名</button>
          <button type="button" class="btn btn-danger" data-del-t="${id}" ${canDelete ? '' : 'disabled'}>删除</button>
        </div>
      </div>`;
    }).join('');

    modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="多会话历史">
      <div class="sheet-head">
        <h2>多会话历史（${threads.length}）</h2>
        <div class="row-inline"><button type="button" class="btn btn-primary" data-new-t>＋ 新对话</button><button type="button" class="btn" data-close>关闭</button></div>
      </div>
      <div class="sheet-body">${rows || '<p class="hint-text">暂无历史线程。</p>'}</div>
    </div>`;
  };

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-close]')) { modal.hidden = true; return; }
    if (e.target.closest?.('[data-new-t]')) { onNew?.(); modal.hidden = true; return; }
    const pick = e.target.closest?.('[data-pick-t]');
    if (pick) { onSelect?.(pick.dataset.pickT); modal.hidden = true; return; }
    const ren = e.target.closest?.('[data-ren-t]');
    if (ren) {
      const nextName = prompt('输入新的对话线程名称');
      if (nextName == null || !nextName.trim()) return;
      onRename?.(ren.dataset.renT, nextName.trim());
      render();
      return;
    }
    const del = e.target.closest?.('[data-del-t]');
    if (del && !del.disabled) {
      if (!confirm('确定删除该对话线程及其消息？此操作不可撤销。')) return;
      onDelete?.(del.dataset.delT);
      render();
    }
  };
  modal.hidden = false;
  render();
}

export function openContactModal(modal, { existing = null, onSave, showToast } = {}) {
  if (!modal) return;
  let avatarRef = existing?.avatar || '';
  modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="角色编辑">
    <div class="sheet-head"><h2>${existing ? '编辑角色人设' : '新建私聊角色'}</h2><button type="button" class="btn" data-close>取消</button></div>
    <form id="contact-form" class="sheet-body">
      <label class="field-label">角色名称<input id="cf-name" type="text" maxlength="120" required value="${escapeHtml(existing?.name || '')}" placeholder="如：恩雅 / 办公助手"></label>
      <div class="row-inline"><input id="cf-av" type="file" accept="image/*" hidden><button type="button" class="btn" id="cf-av-btn">选择头像（存 IDB）</button><span id="cf-av-note" class="hint-text">${avatarRef ? '已设置头像' : '未设置头像'}</span></div>
      <label class="field-label">人设 Prompt（最高 400 万字）<textarea id="cf-prompt" rows="5" maxlength="4000000"></textarea></label>
      <label class="field-label">情景背景 Scenario（最高 100 万字）<textarea id="cf-scenario" rows="3" maxlength="1000000"></textarea></label>
      <label class="field-label">示例对话 Examples（最高 200 万字）<textarea id="cf-examples" rows="3" maxlength="2000000"></textarea></label>
      <div class="row-inline"><button type="submit" class="btn btn-primary">保存角色</button></div>
    </form>
  </div>`;
  modal.querySelector('#cf-prompt').value = existing?.prompt || '';
  modal.querySelector('#cf-scenario').value = existing?.scenario || '';
  modal.querySelector('#cf-examples').value = existing?.examples || '';
  modal.querySelector('[data-close]').onclick = () => { modal.hidden = true; };
  modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
  modal.querySelector('#cf-av-btn').onclick = () => modal.querySelector('#cf-av').click();
  modal.querySelector('#cf-av').onchange = async e => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const s = await saveBlobAsMedia(f, { name: f.name, mime: f.type, category: 'avatar' });
      avatarRef = s.dataRef;
      modal.querySelector('#cf-av-note').textContent = `已导入：${f.name}`;
    } catch (err) { showToast?.(`头像保存失败：${err?.message || err}`); }
  };
  modal.querySelector('#contact-form').onsubmit = e => {
    e.preventDefault();
    const card = normalizeCharacterRecord({
      ...existing,
      name: modal.querySelector('#cf-name').value.trim(),
      avatar: avatarRef,
      prompt: modal.querySelector('#cf-prompt').value,
      scenario: modal.querySelector('#cf-scenario').value,
      examples: modal.querySelector('#cf-examples').value,
      updatedAt: now()
    });
    modal.hidden = true;
    onSave?.(card);
  };
  modal.hidden = false;
}
