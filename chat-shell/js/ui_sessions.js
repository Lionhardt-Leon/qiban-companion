/* Sidebar list, media avatar hydrator, multi-session history drawer & contact card editor sheet. */

import { getMediaDataUrl, isMediaRef, saveBlobAsMedia } from './media_store.js';
import { escapeHtml } from './markdown.js';
import { getConversationMessages, normalizeCharacterRecord, now, saveAppStore } from './storage.js';
import { getConversationPagingState } from './chat_store_paging.js';
import { flushNativeSettings } from './settings.js';
import { listThreads, threadTitle } from './message_actions.js';
import { buildContactsDirectory } from './contacts_directory.js';
import { isParallelThread, isSoulConversation } from './soul_store.js';

const mediaCache = new Map();

export function hydrateMedia(img, ref) {
  if (!ref || !img) return;
  if (!isMediaRef(ref)) { img.src = ref; return; }
  if (mediaCache.has(ref)) { img.src = mediaCache.get(ref); return; }
  void getMediaDataUrl(ref).then(url => { if (url) { mediaCache.set(ref, url); img.src = url; } });
}

export function setAvatar(el, ref, title) {
  if (!el) return;
  el.innerHTML = '';
  const ch = String(title || '?').trim().slice(0, 1).toUpperCase() || '?';
  if (ref && (ref.startsWith('data:') || ref.startsWith('http') || isMediaRef(ref))) {
    const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.onerror = () => { el.textContent = ch; };
    el.appendChild(img); hydrateMedia(img, ref);
  } else el.textContent = ch;
}

/* Redline #3: ONLY refresh #conv-list, never re-render #conv-search parent (protects Chinese IME). */
export function renderConversationList(listEl, { store, searchQuery = '', convChar, onSelect }) {
  if (!listEl || !store) return;
  const q = searchQuery.trim().toLowerCase();
  const sorted = [...(store.conversations || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const filtered = q ? sorted.filter(c => `${c.title || ''} ${convChar(c)?.name || ''} ${c.qibanThreadTitle || ''}`.toLowerCase().includes(q)) : sorted;
  listEl.innerHTML = filtered.length ? '' : `<p class="hint-text" style="padding:12px">${q ? '没有匹配的会话' : '点击右上角 ＋ 新建角色开始对话'}</p>`;
  for (const conv of filtered) {
    const ch = convChar(conv), last = getConversationMessages(store, conv.id).at(-1);
    const paging = getConversationPagingState(conv.id);
    const emptyText = !last && paging?.hasMore && paging.totalCount > 0 ? `${paging.totalCount} 条历史消息` : '暂无消息';
    const preview = last?.text || (last?.attachments?.length ? '[图片/附件]' : (conv.type === 'group' ? `圆桌群聊 · ${(conv.memberIds || []).length} 位成员` : emptyText));
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = `conv-item ${conv.id === store.activeConversationId ? 'is-active' : ''}`; btn.setAttribute('role', 'listitem');
    const av = document.createElement('div'); av.className = 'avatar'; setAvatar(av, ch?.avatar || conv.avatar, ch?.name || conv.title);
    const body = document.createElement('div'); body.className = 'conv-item-body';
    const badge = conv.type === 'group' ? '群聊' : (conv.mode === 'assistant' ? '办公' : (conv.mode === 'rpg' ? '剧本' : (isParallelThread(conv) ? '番外' : '伴侣')));
    const sub = conv.qibanThreadTitle && conv.qibanThreadTitle !== '新对话' ? ` · ${conv.qibanThreadTitle}` : '';
    const displayName = conv.mode === 'rpg' ? (conv.title || '剧本') : (ch?.name || conv.title || '未命名');
    body.innerHTML = `<div class="conv-item-top"><span class="conv-item-title">${escapeHtml(displayName + sub)}</span><span class="conv-item-badge">${badge}</span></div><div class="conv-item-preview">${escapeHtml(preview.slice(0, 48))}</div>`;
    btn.append(av, body);
    btn.onclick = () => onSelect?.(conv.id);
    listEl.appendChild(btn);
  }
}

/* Contacts tab: deduplicated characters & groups with 1-tap open latest + quick new thread. */
export function renderContactsDirectory(listEl, { store, searchQuery = '', onOpenCharacter, onNewThread, onOpenGroup }) {
  if (!listEl || !store) return;
  const dir = buildContactsDirectory(store, searchQuery);
  const q = searchQuery.trim();
  if (!dir.total) {
    listEl.innerHTML = `<p class="hint-text" style="padding:12px">${q ? '没有匹配的角色或群组' : '暂无角色，点击右上角 ＋ 新建角色'}</p>`;
    return;
  }
  listEl.innerHTML = '';
  const activeConv = (store.conversations || []).find(c => c.id === store.activeConversationId) || null;
  const activeCharId = activeConv?.type === 'private' ? activeConv.memberIds?.[0] : '';

  const addSectionLabel = text => {
    const h = document.createElement('div');
    h.className = 'dir-section-title';
    h.textContent = text;
    listEl.appendChild(h);
  };

  if (dir.characters.length) {
    addSectionLabel(`角色（${dir.characters.length}）`);
    for (const item of dir.characters) {
      const row = document.createElement('div');
      row.className = `dir-row ${item.id === activeCharId ? 'is-active' : ''}`;
      row.setAttribute('role', 'listitem');
      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.className = 'dir-main-btn';
      const av = document.createElement('div');
      av.className = 'avatar';
      setAvatar(av, item.avatar, item.name);
      const body = document.createElement('div');
      body.className = 'conv-item-body';
      const countTag = item.threadCount > 1 ? `<span class="conv-item-badge">${item.threadCount}段</span>` : '';
      body.innerHTML = `<div class="conv-item-top"><span class="conv-item-title">${escapeHtml(item.name)}</span><span class="dir-badges"><span class="conv-item-badge">${escapeHtml(item.badge)}</span>${countTag}</span></div><div class="conv-item-preview">${escapeHtml(item.description)}</div>`;
      mainBtn.append(av, body);
      mainBtn.onclick = () => onOpenCharacter?.(item.id);
      const newBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'dir-new-btn', title: `与 ${item.name} 新建对话`, textContent: '新对话' });
      newBtn.onclick = e => { e.stopPropagation(); onNewThread?.(item.id); };
      row.append(mainBtn, newBtn);
      listEl.appendChild(row);
    }
  }

  if (dir.groups.length) {
    addSectionLabel(`圆桌群组（${dir.groups.length}）`);
    for (const grp of dir.groups) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `conv-item ${grp.id === store.activeConversationId ? 'is-active' : ''}`;
      btn.setAttribute('role', 'listitem');
      const av = document.createElement('div');
      av.className = 'avatar';
      setAvatar(av, grp.avatar, grp.name);
      const body = document.createElement('div');
      body.className = 'conv-item-body';
      body.innerHTML = `<div class="conv-item-top"><span class="conv-item-title">${escapeHtml(grp.name)}</span><span class="conv-item-badge">${escapeHtml(grp.badge)}</span></div><div class="conv-item-preview">${escapeHtml(grp.description)}</div>`;
      btn.append(av, body);
      btn.onclick = () => onOpenGroup?.(grp.latestConvId);
      listEl.appendChild(btn);
    }
  }
}

function formatTime(ts) {
  if (!ts) return '';
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}

export function openThreadsModal(modal, { getStore, getActiveConv, onSelect, onNew, onRename, onDelete, onOpenSummary, onStore, showToast } = {}) {
  if (!modal) return;
  const render = () => {
    const store = getStore?.(), conv = getActiveConv?.();
    if (!store || !conv) { modal.hidden = true; showToast?.('请先选择一个会话'); return; }
    const threads = listThreads(store, conv);
    const canDelete = threads.length > 1;
    const rows = threads.map(t => {
      const id = escapeHtml(t.id);
      const isBranch = Boolean(t.qibanThreadRoot && t.qibanThreadRoot !== t.id);
      const hasSummary = Boolean(t.qibanContextSummary?.trim());
      const soul = isSoulConversation(t);
      const parallel = isParallelThread(t);
      const memToggle = soul ? `<button type="button" class="soul-mode-pill ${parallel ? 'is-parallel' : ''}" data-toggle-mem="${id}" title="切换主线同步或平行番外">${parallel ? '番外' : '主线'}</button>` : '';
      return `<div class="provider-item thread-item ${t.id === conv.id ? 'is-active' : ''}">
        <div class="thread-main" data-pick-t="${id}">
          <div class="row-inline"><strong class="thread-title">${escapeHtml(threadTitle(store, t))}</strong>${t.id === conv.id ? '<span class="mode-badge">当前</span>' : ''}${isBranch ? '<span class="conv-item-badge">分支</span>' : ''}${hasSummary ? '<span class="conv-item-badge">已压缩摘要</span>' : ''}</div>
          <div class="hint-text">${Math.max(t.messageCount, getConversationPagingState(t.id)?.totalCount || 0)} 条消息 · ${escapeHtml(formatTime(t.updatedAt))} · ${escapeHtml(String(t.preview || '').slice(0, 32))}</div>
        </div>
        <div class="row-inline">
          ${memToggle}
          <button type="button" class="btn" data-ren-t="${id}">改名</button>
          <button type="button" class="btn btn-danger" data-del-t="${id}" ${canDelete ? '' : 'disabled'}>删除</button>
        </div>
      </div>`;
    }).join('');

    modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="多会话历史">
      <div class="sheet-head">
        <h2>多会话历史（${threads.length}）</h2>
        <div class="row-inline"><button type="button" class="btn" data-open-sum>压缩摘要</button><button type="button" class="btn btn-primary" data-new-t>＋ 新对话</button><button type="button" class="btn" data-close>关闭</button></div>
      </div>
      <div class="sheet-body">${rows || '<p class="hint-text">暂无历史线程。</p>'}</div>
    </div>`;
  };

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-close]')) { modal.hidden = true; return; }
    if (e.target.closest?.('[data-open-sum]')) { modal.hidden = true; onOpenSummary?.(); return; }
    if (e.target.closest?.('[data-new-t]')) { onNew?.(); modal.hidden = true; return; }
    const pick = e.target.closest?.('[data-pick-t]');
    if (pick) { onSelect?.(pick.dataset.pickT); modal.hidden = true; return; }
    const memBtn = e.target.closest?.('[data-toggle-mem]');
    if (memBtn) {
      const store = getStore?.(); if (!store) return;
      const tid = memBtn.dataset.toggleMem;
      let toParallel = false;
      const conversations = (store.conversations || []).map(c => {
        if (c.id !== tid || !isSoulConversation(c)) return c;
        const next = { ...c };
        if (isParallelThread(c)) delete next.qibanMemoryMode;
        else { next.qibanMemoryMode = 'parallel'; toParallel = true; }
        return next;
      });
      const saved = saveAppStore({ ...store, conversations });
      flushNativeSettings();
      onStore?.(saved);
      showToast?.(toParallel ? '已切换为平行番外线程' : '已切换为主线同步线程');
      render();
      return;
    }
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
  const isBuiltin = existing?.isBuiltinAssistant === true || existing?.id === 'qiban_builtin_office_assistant';
  let avatarRef = existing?.avatar || '';
  let selectedMode = isBuiltin || existing?.mode === 'assistant' ? 'assistant' : 'companion';
  modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="角色编辑">
    <div class="sheet-head"><h2>${isBuiltin ? '编辑内置办公助手' : (existing ? '编辑角色人设' : '新建私聊角色')}</h2><button type="button" class="btn" data-close>取消</button></div>
    <form id="contact-form" class="sheet-body">
      <label class="field-label">角色名称<input id="cf-name" type="text" maxlength="120" required value="${escapeHtml(existing?.name || '')}" placeholder="如：恩雅 / 办公助手"></label>
      <div class="field-label">功能模式
        <div class="contact-mode-seg" role="radiogroup" aria-label="角色功能模式">
          <button type="button" class="contact-mode-btn ${selectedMode === 'companion' ? 'is-active' : ''}" data-contact-mode="companion" aria-pressed="${selectedMode === 'companion'}" ${isBuiltin ? 'disabled' : ''}>情感伴侣</button>
          <button type="button" class="contact-mode-btn ${selectedMode === 'assistant' ? 'is-active' : ''}" data-contact-mode="assistant" aria-pressed="${selectedMode === 'assistant'}">办公助手</button>
        </div>
        <span class="hint-text">${isBuiltin ? '内置固定人设：始终为办公模式且不可彻底删除，自动挂接默认办公提示词与 20 项独立办公参数' : '办公助手启用搜图/图表/文档/提醒/知识库工具并隔离伴侣记忆'}</span>
      </div>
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
  modal.querySelectorAll('[data-contact-mode]').forEach(btn => {
    btn.onclick = () => {
      if (isBuiltin) return;
      selectedMode = btn.dataset.contactMode === 'assistant' ? 'assistant' : 'companion';
      modal.querySelectorAll('[data-contact-mode]').forEach(b => {
        const active = b.dataset.contactMode === selectedMode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    };
  });
  modal.querySelector('[data-close]').onclick = () => { modal.hidden = true; };
  modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
  modal.querySelector('#cf-av-btn').onclick = () => modal.querySelector('#cf-av').click();
  modal.querySelector('#cf-av').onchange = async e => {
    const f = e.target.files?.[0];
    if (!f) return;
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
      mode: isBuiltin ? 'assistant' : selectedMode,
      ...(isBuiltin ? { isBuiltinAssistant: true } : {}),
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
