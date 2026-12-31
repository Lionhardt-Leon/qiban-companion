/* Settings Office File Catalog Modal: search, category pills, in-app preview, share, jump to chat & delete (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { formatByteSize } from './doc_zip_builder.js';
import {
  clearOfficeFiles, deleteOfficeFile, listOfficeFiles, readOfficeFile, shareOfficeFile
} from './office_files_client.js';
import { base64ToBytes, buildCatalogPreviewModelAsync, formatOfficeTime, renderOfficePreviewBodyHtml } from './office_file_decoder.js';

const CATEGORIES = Object.freeze([
  ['all', '全部'],
  ['word', 'Word'],
  ['excel', 'Excel'],
  ['zip', 'ZIP'],
  ['text', 'TXT/MD'],
  ['chart', '图表/其他']
]);

function triggerWebDownload(doc, { fileName, mimeType, base64, text }) {
  if (!doc?.createElement || !doc?.body || typeof Blob !== 'function' || typeof URL?.createObjectURL !== 'function') return false;
  const part = base64 ? base64ToBytes(base64) : String(text || '');
  const blob = new Blob([part], { type: mimeType || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = fileName || 'office-file';
  link.style.display = 'none';
  doc.body.appendChild(link);
  link.click?.();
  link.remove?.();
  setTimeout(() => URL.revokeObjectURL?.(url), 1500);
  return true;
}

function renderPreviewHtml(model) {
  if (!model) return '';
  const item = model.item || {};
  return `<div class="of-preview-pane">
    <div class="of-preview-head">
      <div class="of-preview-meta"><strong>${escapeHtml(item.fileName || '')}</strong><span class="of-meta">${escapeHtml(formatByteSize(item.sizeBytes))}${item.conversationTitle ? ` · 来自「${escapeHtml(item.conversationTitle)}」` : ''}</span></div>
      <div class="of-row-actions">
        <button type="button" class="btn btn-primary" data-of-share="${escapeHtml(item.id || '')}">发送 / 保存</button>
        <button type="button" class="btn" data-of-back>返回列表</button>
      </div>
    </div>
    <div class="of-preview-body">${renderOfficePreviewBodyHtml(model)}</div>
  </div>`;
}

export function openOfficeFilesModal(modal, {
  showToast, onJumpConversation, onChanged, deps = {}
} = {}) {
  if (!modal) return;
  const api = { listOfficeFiles, readOfficeFile, shareOfficeFile, deleteOfficeFile, clearOfficeFiles, ...deps };
  const callOpts = deps.native !== undefined ? { native: deps.native } : {};
  const st = {
    allItems: [], totalCount: 0, totalBytes: 0,
    category: 'all', query: '', busy: false, confirmClear: false, previewModel: null, error: ''
  };

  modal.innerHTML = `<div class="sheet-panel of-sheet" role="dialog" aria-label="办公文件目录">
    <div class="sheet-head">
      <div class="of-head-title"><strong>办公文件目录</strong><span class="of-stat-pill" data-of-stats>0 个文件 · 0 B</span></div>
      <div class="row-inline">
        <button type="button" class="btn btn-danger" data-of-clear-ask>清空全部</button>
        <button type="button" class="btn" data-of-close>完成</button>
      </div>
    </div>
    <div class="of-toolbar">
      <input type="search" class="of-search" data-of-search placeholder="按文件名或来源会话搜索…" autocomplete="off" spellcheck="false">
      <div class="of-cats" role="tablist" aria-label="文件分类">${CATEGORIES.map(([id, label]) => `<button type="button" class="of-cat-pill ${id === 'all' ? 'is-active' : ''}" role="tab" aria-selected="${id === 'all'}" data-of-cat="${id}">${label}</button>`).join('')}</div>
    </div>
    <div class="of-confirm-bar" data-of-confirm-bar hidden>
      <span>确定清空全部已归档的办公文件？此操作不可撤销（不影响原聊天记录）。</span>
      <div class="row-inline"><button type="button" class="btn btn-danger" data-of-clear-yes>确认清空</button><button type="button" class="btn" data-of-clear-no>取消</button></div>
    </div>
    <div class="sheet-body of-body" data-of-content></div>
  </div>`;

  const statsEl = modal.querySelector('[data-of-stats]');
  const clearAskBtn = modal.querySelector('[data-of-clear-ask]');
  const confirmBar = modal.querySelector('[data-of-confirm-bar]');
  const contentEl = modal.querySelector('[data-of-content]');
  const searchEl = modal.querySelector('[data-of-search]');

  const filteredItems = () => {
    const q = st.query.trim().toLowerCase();
    return st.allItems.filter(it => {
      if (st.category !== 'all' && it.category !== st.category) return false;
      if (!q) return true;
      return String(it.fileName || '').toLowerCase().includes(q)
        || String(it.conversationTitle || '').toLowerCase().includes(q)
        || String(it.ext || '').toLowerCase().includes(q);
    });
  };

  const renderContent = () => {
    if (statsEl) statsEl.textContent = `${st.totalCount} 个文件 · ${formatByteSize(st.totalBytes)}`;
    if (clearAskBtn) clearAskBtn.disabled = st.busy || st.totalCount === 0;
    if (confirmBar) confirmBar.hidden = !st.confirmClear;
    modal.querySelectorAll('[data-of-cat]').forEach(btn => {
      const on = btn.dataset.ofCat === st.category;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    if (!contentEl) return;
    if (st.previewModel) {
      contentEl.innerHTML = renderPreviewHtml(st.previewModel);
      return;
    }
    const list = filteredItems();
    const errHtml = st.error ? `<div class="of-alert">${escapeHtml(st.error)}</div>` : '';
    if (!list.length) {
      const emptyMsg = st.totalCount === 0
        ? '暂无归档文件。让办公助手生成 Word / Excel / ZIP / TXT 或在交互图表导出 PNG / CSV 时，将自动归档至此。'
        : '当前筛选条件下没有匹配的办公文件。';
      contentEl.innerHTML = `${errHtml}<div class="of-empty">${emptyMsg}</div>`;
      return;
    }
    contentEl.innerHTML = `${errHtml}<div class="of-list">${list.map(it => {
      const extUp = escapeHtml(String(it.ext || 'file').toUpperCase());
      const convLabel = it.conversationTitle ? `来源：${it.conversationTitle}` : (it.source === 'chart' ? '来源：图表导出' : '来源：办公生成');
      const hasConv = Boolean(String(it.conversationId || '').trim());
      return `<div class="of-card">
        <div class="of-card-top">
          <span class="of-ext-badge is-${escapeHtml(it.category || 'chart')}">${extUp}</span>
          <div class="of-card-info">
            <strong class="of-name">${escapeHtml(it.fileName)}</strong>
            <div class="of-meta">${escapeHtml(formatByteSize(it.sizeBytes))} · ${escapeHtml(formatOfficeTime(it.createdAt))} · ${escapeHtml(convLabel)}</div>
          </div>
        </div>
        <div class="of-row-actions">
          <button type="button" class="btn" data-of-preview="${escapeHtml(it.id)}" ${st.busy ? 'disabled' : ''}>预览</button>
          <button type="button" class="btn btn-primary" data-of-share="${escapeHtml(it.id)}" ${st.busy ? 'disabled' : ''}>发送 / 保存</button>
          <button type="button" class="btn" data-of-jump="${escapeHtml(it.conversationId || '')}" ${hasConv ? '' : 'disabled'}>原对话</button>
          <button type="button" class="btn btn-danger" data-of-del="${escapeHtml(it.id)}" ${st.busy ? 'disabled' : ''}>删除</button>
        </div>
      </div>`;
    }).join('')}</div>`;
  };

  const reload = async () => {
    st.busy = true;
    st.error = '';
    renderContent();
    try {
      const res = await api.listOfficeFiles({}, callOpts);
      st.allItems = Array.isArray(res?.items) ? res.items : [];
      st.totalCount = Number(res?.totalCount ?? st.allItems.length) || 0;
      st.totalBytes = Number(res?.totalBytes ?? 0) || 0;
      onChanged?.({ totalCount: st.totalCount, totalBytes: st.totalBytes });
    } catch (err) {
      st.error = String(err?.message || err || '读取办公文件目录失败');
    } finally {
      st.busy = false;
      renderContent();
    }
  };

  const doPreview = async id => {
    st.busy = true;
    st.error = '';
    renderContent();
    try {
      const res = await api.readOfficeFile(id, callOpts);
      st.previewModel = await buildCatalogPreviewModelAsync(res);
    } catch (err) {
      st.error = String(err?.message || err || '无法读取文件预览');
      showToast?.(st.error);
    } finally {
      st.busy = false;
      renderContent();
    }
  };

  const doShare = async id => {
    try {
      const res = await api.shareOfficeFile(id, callOpts);
      if (res?.fallbackDownload) {
        const ok = triggerWebDownload(modal.ownerDocument, {
          fileName: res.item?.fileName, mimeType: res.item?.mimeType, base64: res.base64, text: res.text
        });
        showToast?.(ok ? `已开始下载 ${res.item?.fileName || '文件'}` : '当前环境不支持直接下载');
      } else {
        showToast?.(`已唤起系统分享：${res?.item?.fileName || '办公文件'}`);
      }
    } catch (err) {
      showToast?.(`发送失败：${err?.message || err}`);
    }
  };

  const doDelete = async id => {
    try {
      await api.deleteOfficeFile(id, callOpts);
      if (st.previewModel?.item?.id === id) st.previewModel = null;
      showToast?.('已删除该办公文件');
      await reload();
    } catch (err) {
      showToast?.(`删除失败：${err?.message || err}`);
    }
  };

  const doClearAll = async () => {
    st.confirmClear = false;
    try {
      const res = await api.clearOfficeFiles(callOpts);
      st.previewModel = null;
      showToast?.(`已清空 ${Number(res?.cleared) || 0} 个办公文件`);
      await reload();
    } catch (err) {
      showToast?.(`清空失败：${err?.message || err}`);
    }
  };

  const doJump = convId => {
    const cid = String(convId || '').trim();
    if (!cid) return;
    modal.hidden = true;
    const settingsModal = modal.ownerDocument?.getElementById?.('settings-modal');
    if (settingsModal) settingsModal.hidden = true;
    if (typeof onJumpConversation === 'function') {
      onJumpConversation(cid);
    } else if (typeof globalThis.window?.QibanNative?.openAssistantSession === 'function') {
      globalThis.window.QibanNative.openAssistantSession(cid);
    } else {
      modal.ownerDocument?.dispatchEvent?.(new CustomEvent('qiban-open-assistant-session', { detail: { sessionId: cid } }));
    }
  };

  if (searchEl) {
    searchEl.oninput = e => {
      st.query = String(e.target.value || '');
      st.previewModel = null;
      renderContent();
    };
  }

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-of-close]')) {
      modal.hidden = true;
      return;
    }
    const catBtn = e.target.closest?.('[data-of-cat]');
    if (catBtn) {
      st.category = catBtn.dataset.ofCat || 'all';
      st.previewModel = null;
      renderContent();
      return;
    }
    if (e.target.closest?.('[data-of-back]')) { st.previewModel = null; renderContent(); return; }
    if (e.target.closest?.('[data-of-clear-ask]')) { st.confirmClear = true; renderContent(); return; }
    if (e.target.closest?.('[data-of-clear-no]')) { st.confirmClear = false; renderContent(); return; }
    if (e.target.closest?.('[data-of-clear-yes]')) { void doClearAll(); return; }
    const pv = e.target.closest?.('[data-of-preview]');
    if (pv) { void doPreview(pv.dataset.ofPreview); return; }
    const sh = e.target.closest?.('[data-of-share]');
    if (sh) { void doShare(sh.dataset.ofShare); return; }
    const jp = e.target.closest?.('[data-of-jump]');
    if (jp && !jp.disabled) { doJump(jp.dataset.ofJump); return; }
    const dl = e.target.closest?.('[data-of-del]');
    if (dl) { void doDelete(dl.dataset.ofDel); }
  };

  modal.hidden = false;
  void reload();
  return { refresh: reload, close: () => { modal.hidden = true; } };
}
