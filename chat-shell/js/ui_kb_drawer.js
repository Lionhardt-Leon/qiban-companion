/* Wave 4C Folder Knowledge Base Management Drawer (zero direct fetch/localStorage/indexedDB). */

import { escapeHtml } from './markdown.js';
import {
  deleteKbFolder, getKbFolderTree, getMountedKbFolder, importKbFolder,
  listKbFolders, readKbFileRange, setMountedKbFolder, writeKbFile
} from './assistant_kb_client.js';
import { getKbSummarizeState, pauseKbSummarize, summarizeKbFolder } from './assistant_kb_summarizer.js';
import { buildKbImportPayload } from './assistant_kb_upload.js';
import { openKbFilePreview, stopKbChapterAudio } from './ui_kb_preview.js';
import { patchKbProgressInPlace, renderKbCardHtml, renderKbTreeGroupsHtml } from './assistant_kb_cards.js';
import { openLanTransferModal } from './ui_lan_transfer_modal.js';
import { createKbAudiobookUi } from './ui_kb_audiobook_bar.js';

const ACCEPT_EXTS = '.zip,.txt,.md,.csv,.json,.docx,.pdf';
const stripFileExt = name => String(name || '').replace(/\.[^.]+$/, '').trim() || '未命名知识库';

export function openAssistantKbModal(modal, { getActiveConv, getCharacter, onUpdated, showToast, deps = {} } = {}) {
  if (!modal) return;
  const kb = {
    importKbFolder, listKbFolders, getKbFolderTree, readKbFileRange, writeKbFile,
    deleteKbFolder, getMountedKbFolder, setMountedKbFolder, summarizeKbFolder,
    pauseKbSummarize, getKbSummarizeState, openKbFilePreview, stopKbChapterAudio, ...deps
  };
  const api = deps.api !== undefined ? deps.api : globalThis.window?.QibanNative;
  const st = {
    folders: [], expandedId: '', treeCache: new Map(), live: new Map(),
    filter: '', armedDel: '', importing: false, busy: false, banner: '', isErr: false, wakeLock: null
  };
  const releaseWakeLock = () => {
    const lock = st.wakeLock;
    st.wakeLock = null;
    try { void lock?.release?.(); } catch {}
  };
  const acquireWakeLock = async () => {
    try {
      const wl = deps.wakeLock ?? globalThis.navigator?.wakeLock;
      if (typeof wl?.request === 'function') st.wakeLock = await wl.request('screen');
    } catch {}
  };

  const getAssistantConv = () => {
    const c = getActiveConv?.() || null;
    return c?.type === 'private' && c?.mode === 'assistant' ? c : null;
  };
  const setBanner = (banner, isErr = false) => Object.assign(st, { banner, isErr });
  const reloadFolders = async () => {
    const res = await kb.listKbFolders();
    st.folders = Array.isArray(res?.folders) ? res.folders : [];
    render();
  };
  const loadTree = async (folderId, force = false) => {
    if (!force && st.treeCache.has(folderId)) return st.treeCache.get(folderId);
    const res = await kb.getKbFolderTree(folderId);
    if (res?.ok) {
      st.treeCache.set(folderId, res);
      render();
    }
    return res;
  };

  const handleImportFile = async file => {
    if (!file || st.importing) return;
    st.importing = true;
    setBanner(`正在离主线程解压并切分「${file.name}」…`, false);
    render();
    try {
      const payload = await buildKbImportPayload(file, { name: stripFileExt(file.name), native: api });
      const res = await kb.importKbFolder(payload);
      if (!res?.ok) {
        setBanner(res?.error || '导入失败', true);
      } else {
        const f = res.folder;
        setBanner(`已导入《${f?.name || file.name}》（共 ${f?.chapterCount || 0} 章，耗时 ${res.elapsedMs || 0} ms）`, false);
        await reloadFolders();
        if (f?.folderId) {
          st.expandedId = f.folderId;
          await loadTree(f.folderId, true);
        }
        onUpdated?.(res);
      }
      showToast?.(st.banner);
    } catch (err) {
      setBanner(String(err?.message || err || '文件导入异常'), true);
      showToast?.(st.banner);
    } finally {
      st.importing = false;
      render();
    }
  };

  const openEntryPreview = (folder, entry) => {
    audiobook.recordChapterOpened(folder, entry);
    kb.openKbFilePreview(modal, {
      folder, entry, conversation: getActiveConv?.() || null, character: getCharacter?.() || null, showToast,
      deps: { ...deps, readKbFileRange: kb.readKbFileRange, writeKbFile: kb.writeKbFile, api },
      onSaved: () => {
        void loadTree(folder.folderId, true);
        void reloadFolders();
      },
      onBack: () => {
        modal.onclick = handleClick;
        render();
      }
    });
  };
  const audiobook = createKbAudiobookUi({
    modal, getActiveConv, getCharacter, readKbFileRange: kb.readKbFileRange, getKbFolderTree: kb.getKbFolderTree,
    showToast, onOpenChapter: openEntryPreview,
    onRender: () => {
      if (!modal.hidden) render();
    },
    deps: { ...deps, api, stopKbChapterAudio: kb.stopKbChapterAudio }
  });

  const render = () => {
    const assistConv = getAssistantConv();
    const mountedId = assistConv ? (kb.getMountedKbFolder(assistConv.id)?.folderId || '') : '';
    const cardsHtml = st.folders.length
      ? st.folders.map(f => renderKbCardHtml(f, {
        live: st.live.get(f.folderId) || kb.getKbSummarizeState(f.folderId),
        mountedId,
        canMount: Boolean(assistConv),
        expandedId: st.expandedId,
        tree: st.expandedId === f.folderId ? st.treeCache.get(f.folderId) : null,
        filter: st.filter,
        armedDel: st.armedDel,
        importing: st.importing,
        busy: st.busy,
        resumeHtml: audiobook.renderBookResumeHtml(f)
      })).join('')
      : '<div class="kb-empty">尚未导入任何文件夹知识库。点击上方按钮导入百万字小说或文档包（支持 ZIP / TXT / MD / CSV / JSON / DOCX / PDF）。</div>';
    modal.innerHTML = `<div class="sheet-panel kb-sheet" role="dialog" aria-label="本地文件夹知识库"><div class="sheet-head"><div class="kb-head-title"><strong>本地文件夹知识库</strong><span class="kb-badge">离线分章检索 · 独立存储不入云备份</span></div><button type="button" class="btn" data-kb-close>完成</button></div><div class="sheet-body kb-body"><div class="kb-import-bar"><input id="kb-file-input" type="file" accept="${ACCEPT_EXTS}" hidden><button type="button" class="btn btn-primary" data-kb-import ${st.importing ? 'disabled' : ''}>${st.importing ? '正在离主线程解压分章…' : '＋ 导入文档 / ZIP'}</button><button type="button" class="btn" data-kb-lan-transfer>📡 电脑局域网传书</button><span class="kb-meta-text">支持 .zip / .txt / .md / .csv / .json / .docx / .pdf</span></div><div class="kb-status-banner ${st.isErr ? 'is-error' : ''}" data-kb-banner ${st.banner ? '' : 'hidden'}>${escapeHtml(st.banner)}</div>${audiobook.renderBarHtml()}<div class="kb-list">${cardsHtml}</div></div></div>`;
    const fileInput = modal.querySelector('#kb-file-input');
    if (fileInput) fileInput.onchange = e => void handleImportFile(e.target.files?.[0]);
    const filterInput = modal.querySelector('#kb-tree-filter');
    if (filterInput) {
      filterInput.oninput = e => {
        st.filter = e.target.value;
        const groupsEl = modal.querySelector('.kb-tree-groups');
        const tree = st.treeCache.get(st.expandedId);
        if (groupsEl && tree?.groups) groupsEl.innerHTML = renderKbTreeGroupsHtml(st.expandedId, tree.groups, st.filter);
        else render();
      };
    }
  };

  const runSummarize = async (folderId, retryFailedOnly) => {
    setBanner(retryFailedOnly ? '正在重试失败章节建档…' : '正在后台并发建档，可随时暂停…', false);
    st.live.set(folderId, { running: true, status: 'running' });
    render();
    await acquireWakeLock();
    try {
      const res = await kb.summarizeKbFolder(folderId, {
        retryFailedOnly,
        onProgress: prog => {
          st.live.set(folderId, prog);
          if (prog?.etaText) setBanner(prog.etaText, false);
          const folder = st.folders.find(f => f.folderId === folderId);
          const patched = patchKbProgressInPlace(modal, folder, prog, { banner: st.banner, isErr: st.isErr });
          if (!patched) render();
        }
      });
      st.live.delete(folderId);
      setBanner(res?.paused ? '建档已暂停，进度已保存，可随时断点续跑。' : (res?.status === 'partial' ? '部分章节建档失败，可点击「重试失败章」继续。' : (res?.ok ? '并发建档与双档案汇总已完成。' : (res?.error || '建档部分失败，可点击重试失败章。'))), Boolean((!res?.ok || res?.status === 'partial') && !res?.paused));
      await reloadFolders();
      if (st.expandedId === folderId) await loadTree(folderId, true);
      onUpdated?.(res);
    } catch (err) {
      st.live.delete(folderId);
      setBanner(String(err?.message || err || '建档执行异常'), true);
      render();
    } finally {
      releaseWakeLock();
    }
  };

  const handleDelete = async id => {
    if (st.armedDel !== id) {
      st.armedDel = id;
      return render();
    }
    Object.assign(st, { busy: true, armedDel: '' });
    render();
    try {
      const res = await kb.deleteKbFolder(id);
      audiobook.onFolderDeleted(id);
      const assistConv = getAssistantConv();
      if (assistConv && kb.getMountedKbFolder(assistConv.id)?.folderId === id) kb.setMountedKbFolder(assistConv.id, null);
      st.treeCache.delete(id);
      if (st.expandedId === id) st.expandedId = '';
      setBanner(res?.deleted ? '已彻底删除该文件夹知识库与本地索引。' : '未找到待删除目录。', false);
      await reloadFolders();
      onUpdated?.(res);
    } finally {
      st.busy = false;
      render();
    }
  };

  const handleClick = async e => {
    if (e.target === modal || e.target.closest?.('[data-kb-close]')) {
      releaseWakeLock();
      if (!audiobook.isPlaying()) void kb.stopKbChapterAudio(api, deps);
      modal.hidden = true;
      return;
    }
    if (await audiobook.handleClick(e, st)) return;
    if (e.target.closest?.('[data-kb-import]')) return void modal.querySelector('#kb-file-input')?.click?.();
    if (e.target.closest?.('[data-kb-lan-transfer]')) {
      const lanModal = deps.lanTransferModal ?? modal.ownerDocument?.getElementById?.('lan-transfer-modal');
      const opener = deps.openLanTransferModal || openLanTransferModal;
      if (lanModal) {
        opener(lanModal, {
          initialHint: 'kb',
          showToast,
          onKbReceived: () => {
            void reloadFolders();
            onUpdated?.({ lanKbImported: true });
          },
          onClosed: () => { void reloadFolders(); },
          deps: deps.lanDeps || {}
        });
      }
      return;
    }
    const pauseBtn = e.target.closest?.('[data-kb-pause]');
    if (pauseBtn) {
      releaseWakeLock();
      kb.pauseKbSummarize(pauseBtn.dataset.kbPause || '');
      setBanner('已发送暂停指令，等待当前批落盘…', false);
      return render();
    }
    const sumBtn = e.target.closest?.('[data-kb-summarize]');
    if (sumBtn) return void runSummarize(sumBtn.dataset.kbSummarize || '', false);
    const retryBtn = e.target.closest?.('[data-kb-retry]');
    if (retryBtn) return void runSummarize(retryBtn.dataset.kbRetry || '', true);
    const mountBtn = e.target.closest?.('[data-kb-mount]');
    if (mountBtn) {
      const id = mountBtn.dataset.kbMount || '';
      const assistConv = getAssistantConv();
      if (!assistConv) return void showToast?.('仅办公助理私聊支持挂载知识库');
      const next = kb.getMountedKbFolder(assistConv.id)?.folderId === id ? null : st.folders.find(f => f.folderId === id);
      kb.setMountedKbFolder(assistConv.id, next);
      setBanner(next ? `已挂载《${next.name}》到当前对话（新对话或初始前缀生效）` : '已取消当前对话的知识库挂载（新对话或初始前缀生效）', false);
      showToast?.(st.banner);
      onUpdated?.({ mountedFolderId: next?.folderId || null });
      return render();
    }
    const toggleBtn = e.target.closest?.('[data-kb-toggle]');
    if (toggleBtn) {
      const id = toggleBtn.dataset.kbToggle || '';
      Object.assign(st, { expandedId: st.expandedId === id ? '' : id, filter: '', armedDel: '' });
      render();
      if (st.expandedId) await loadTree(st.expandedId);
      return;
    }
    const delBtn = e.target.closest?.('[data-kb-delete]');
    if (delBtn) return handleDelete(delBtn.dataset.kbDelete || '');
    const openBtn = e.target.closest?.('[data-kb-open-file]');
    if (!openBtn) return;
    const path = openBtn.dataset.kbOpenFile || '';
    const folderId = openBtn.dataset.kbFolder || st.expandedId;
    const folder = st.folders.find(f => f.folderId === folderId);
    if (!folder) return;
    const groups = st.treeCache.get(folderId)?.groups || {};
    const entry = [...(groups.chapters || []), ...(groups.index || []), ...(groups.archive || [])].find(it => it.path === path) || { path, name: path };
    openEntryPreview(folder, entry);
  };

  modal.onclick = handleClick;
  modal.hidden = false;
  render();
  void reloadFolders();
}
