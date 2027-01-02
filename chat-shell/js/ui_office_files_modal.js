/* Settings Office File Catalog Modal: search, filter, preview, import, rename, share, jump & delete (zero fetch/localStorage). */

import { formatByteSize } from './doc_zip_builder.js';
import {
  clearOfficeFiles,
  deleteOfficeFile,
  listOfficeFiles,
  readOfficeFile,
  renameOfficeFile,
  saveOfficeFile,
  shareOfficeFile
} from './office_files_client.js';
import { buildCatalogPreviewModelAsync } from './office_file_decoder.js';
import {
  buildOfficeModalShellHtml,
  filterOfficeItems,
  handleOfficeModalClick,
  handleOfficeRenameKeydown,
  importOfficeFileIntoCatalog,
  renderOfficeContentHtml,
  renderRenameBarHtml,
  submitOfficeRename,
  triggerWebDownload
} from './office_files_actions.js';

const CATEGORIES = Object.freeze([
  ['all', '全部'],
  ['word', 'Word'],
  ['excel', 'Excel'],
  ['zip', 'ZIP'],
  ['text', 'TXT/MD'],
  ['chart', '图表/其他']
]);

export function openOfficeFilesModal(modal, {
  showToast, onJumpConversation, onChanged, deps = {}
} = {}) {
  if (!modal) return;
  const api = {
    listOfficeFiles,
    readOfficeFile,
    shareOfficeFile,
    deleteOfficeFile,
    renameOfficeFile,
    saveOfficeFile,
    clearOfficeFiles,
    ...deps
  };
  const callOpts = deps.native !== undefined ? { native: deps.native } : {};
  const st = {
    allItems: [], totalCount: 0, totalBytes: 0,
    category: 'all', query: '', busy: false, confirmClear: false, rename: null, previewModel: null, error: ''
  };

  modal.innerHTML = buildOfficeModalShellHtml(CATEGORIES);
  const statsEl = modal.querySelector('[data-of-stats]');
  const clearAskBtn = modal.querySelector('[data-of-clear-ask]');
  const importBtn = modal.querySelector('[data-of-import-btn]');
  const importInput = modal.querySelector('[data-of-import-input]');
  const confirmBar = modal.querySelector('[data-of-confirm-bar]');
  const renameBar = modal.querySelector('[data-of-rename-bar]');
  const contentEl = modal.querySelector('[data-of-content]');
  const searchEl = modal.querySelector('[data-of-search]');

  const renderContent = () => {
    if (statsEl) statsEl.textContent = `${st.totalCount} 个文件 · ${formatByteSize(st.totalBytes)}`;
    if (clearAskBtn) clearAskBtn.disabled = st.busy || st.totalCount === 0;
    if (importBtn) importBtn.disabled = st.busy;
    if (confirmBar) confirmBar.hidden = !st.confirmClear;
    if (renameBar) {
      renameBar.hidden = !st.rename;
      renameBar.innerHTML = st.rename ? renderRenameBarHtml(st.rename, { busy: st.busy }) : '';
    }
    modal.querySelectorAll('[data-of-cat]').forEach(btn => {
      const on = btn.dataset.ofCat === st.category;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    if (!contentEl) return;
    contentEl.innerHTML = renderOfficeContentHtml(st, filterOfficeItems(st.allItems, st));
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
      if (st.rename?.id === id) st.rename = null;
      showToast?.('已删除该办公文件');
      await reload();
    } catch (err) {
      showToast?.(`删除失败：${err?.message || err}`);
    }
  };

  const doRenameSave = async () => {
    if (st.busy || !st.rename) return;
    const draft = String(modal.querySelector('[data-of-rename-input]')?.value ?? st.rename.draft ?? '').trim();
    st.rename.draft = draft;
    st.busy = true;
    renderContent();
    let res;
    try {
      res = await submitOfficeRename({
        id: st.rename.id,
        fileName: draft,
        renameFile: api.renameOfficeFile,
        callOpts
      });
    } finally {
      st.busy = false;
    }
    if (!res.ok) {
      if (st.rename) st.rename.error = res.error;
      showToast?.(res.error);
      renderContent();
      return;
    }
    st.rename = null;
    showToast?.(`已重命名为 ${res.entry?.fileName || draft}`);
    await reload();
  };

  const doImport = async file => {
    if (!file) return;
    st.busy = true;
    renderContent();
    try {
      const res = await importOfficeFileIntoCatalog(file, { saveFile: api.saveOfficeFile, callOpts });
      showToast?.(`已导入 ${res.item?.fileName || file.name}`);
      await reload();
    } catch (err) {
      st.busy = false;
      renderContent();
      showToast?.(`导入失败：${err?.message || err}`);
    }
  };

  const doClearAll = async () => {
    st.confirmClear = false;
    try {
      const res = await api.clearOfficeFiles(callOpts);
      st.previewModel = null;
      st.rename = null;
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
  if (importInput) {
    importInput.onchange = e => {
      void doImport(e.target?.files?.[0]);
      e.target.value = '';
    };
  }

  modal.onkeydown = e => handleOfficeRenameKeydown(e, {
    st,
    onSave: () => {
      void doRenameSave();
    },
    onCancel: () => {
      st.rename = null;
      renderContent();
    }
  });

  modal.onclick = e => handleOfficeModalClick(e, {
    st,
    modal,
    importInput,
    renderContent,
    doClearAll,
    doRenameSave,
    doPreview,
    doShare,
    doJump,
    doDelete
  });

  modal.hidden = false;
  void reload();
  return { refresh: reload, close: () => { modal.hidden = true; } };
}
