/* Wave 4C Folder Knowledge Base Management Drawer (zero direct fetch/localStorage/indexedDB). */

import { escapeHtml } from './markdown.js';
import {
  deleteKbFolder, getKbFolderTree, getMountedKbFolder, importKbFolder,
  listKbFolders, readKbFileRange, setMountedKbFolder, writeKbFile
} from './assistant_kb_client.js';
import { getKbSummarizeState, pauseKbSummarize, summarizeKbFolder } from './assistant_kb_summarizer.js';
import { buildKbImportPayload } from './assistant_kb_upload.js';
import { openKbFilePreview, stopKbChapterAudio } from './ui_kb_preview.js';

const ACCEPT_EXTS = '.zip,.txt,.md,.csv,.json,.docx';
const TREE_GROUPS = Object.freeze([
  ['chapters', '原著分章/', '只读原文'],
  ['index', '索引/', '目录与梗概'],
  ['archive', '档案/', '人物与笔记']
]);

const formatCharCount = n => ((Number(n) || 0) >= 10000 ? `${((Number(n) || 0) / 10000).toFixed(1)} 万字` : `${Number(n) || 0} 字`);
const stripFileExt = name => String(name || '').replace(/\.[^.]+$/, '').trim() || '未命名知识库';

function resolveProgress(folder, live) {
  const total = Math.max(0, Number(live?.total ?? folder.summaryTotal ?? folder.chapterCount) || 0);
  const done = Math.min(total, Math.max(0, Number(live?.done ?? folder.summaryDone) || 0));
  const failed = Array.isArray(live?.failed) ? live.failed.length : Math.max(0, Number(live?.failedCount ?? live?.failed ?? 0) || 0);
  const status = String(live?.status || folder.summaryStatus || 'idle');
  const running = Boolean(live?.running || status === 'running');
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const label = running ? '并发建档中…' : (status === 'paused' ? '已暂停' : (pct >= 100 && total > 0 ? '建档已完成' : (failed > 0 ? `部分失败 (${failed})` : '待建档')));
  return { total, done, failed, status, running, pct, label, etaShort: String(live?.etaShort || ''), etaText: String(live?.etaText || '') };
}

function renderTreeGroupsHtml(folderId, groups, query) {
  const q = String(query || '').trim().toLowerCase();
  return TREE_GROUPS.map(([key, label, badge]) => {
    const list = (groups?.[key] || []).filter(item => !q || `${item.title || ''} ${item.name || ''} ${item.path || ''}`.toLowerCase().includes(q));
    const itemsHtml = list.length
      ? list.map(it => `<button type="button" class="kb-tree-entry" data-kb-open-file="${escapeHtml(it.path)}" data-kb-folder="${escapeHtml(folderId)}"><span class="kb-entry-name">${escapeHtml(it.title || it.name || it.path)}</span><span class="kb-entry-meta">${escapeHtml(formatCharCount(it.charCount || 0))}</span></button>`).join('')
      : '<div class="kb-tree-empty">无匹配文档</div>';
    return `<div class="kb-tree-group"><div class="kb-tree-group-head"><strong>${escapeHtml(label)}</strong><span class="kb-meta-text">${list.length} 项 · ${escapeHtml(badge)}</span></div><div class="kb-tree-items">${itemsHtml}</div></div>`;
  }).join('');
}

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

  const renderCard = (folder, mountedId, canMount) => {
    const id = escapeHtml(folder.folderId);
    const p = resolveProgress(folder, st.live.get(folder.folderId) || kb.getKbSummarizeState(folder.folderId));
    const isMounted = mountedId === folder.folderId;
    const isExpanded = st.expandedId === folder.folderId;
    const isArmed = st.armedDel === folder.folderId;
    const tone = p.pct >= 100 && p.total > 0 ? 'is-done' : (p.failed > 0 ? 'is-warn' : '');
    const tree = isExpanded ? st.treeCache.get(folder.folderId) : null;
    const treeHtml = isExpanded
      ? `<div class="kb-tree-panel"><input id="kb-tree-filter" class="kb-filter-input" type="search" placeholder="快速过滤章节或档案…" value="${escapeHtml(st.filter)}"><div class="kb-tree-groups">${tree?.groups ? renderTreeGroupsHtml(folder.folderId, tree.groups, st.filter) : '<div class="kb-tree-empty">正在加载目录树…</div>'}</div></div>`
      : '';
    return `<article class="kb-card ${isMounted ? 'is-mounted' : ''}" data-kb-card="${id}">
      <div class="kb-card-head">
        <div class="kb-card-title-row"><strong class="kb-card-name">${escapeHtml(folder.name || folder.folderId)}</strong><span class="kb-format-pill">${escapeHtml(String(folder.format || 'txt').toUpperCase())}</span></div>
        <div class="kb-meta-row"><span>${escapeHtml(formatCharCount(folder.totalChars))}</span><span>共 ${Number(folder.chapterCount) || 0} 章</span><span>${escapeHtml(p.label)}</span></div>
      </div>
      <div class="kb-prog-wrap">
        <div class="kb-prog-head"><span class="kb-meta-text">建档进度</span><strong class="kb-prog-count">已完成 ${p.done} / ${p.total} 章${p.etaShort ? ` · ${escapeHtml(p.etaShort)}` : ''}</strong></div>
        <div class="kb-prog-track"><div class="kb-prog-fill ${tone}" style="width:${p.pct}%"></div></div>
        ${p.running ? '<div class="kb-wake-hint">建档中保持亮屏更快（随时支持暂停续跑）</div>' : ''}
      </div>
      <div class="kb-card-actions">
        ${p.running ? `<button type="button" class="btn kb-mini-btn" data-kb-pause="${id}">暂停建档</button>` : `<button type="button" class="btn btn-primary kb-mini-btn" data-kb-summarize="${id}" ${st.importing ? 'disabled' : ''}>${p.done > 0 && p.done < p.total ? '断点续跑' : '一键并发建档'}</button>`}
        ${!p.running && (p.failed > 0 || p.status === 'partial') ? `<button type="button" class="btn kb-mini-btn" data-kb-retry="${id}">重试失败章</button>` : ''}
        <button type="button" class="btn kb-mini-btn kb-mount-btn ${isMounted ? 'is-mounted' : ''}" data-kb-mount="${id}" ${canMount ? '' : 'disabled title="仅助理私聊支持挂载"'}>${isMounted ? '已挂载' : '挂载到当前对话'}</button>
        <button type="button" class="btn kb-mini-btn" data-kb-toggle="${id}">${isExpanded ? '收起目录' : '展开目录'}</button>
        <button type="button" class="btn btn-danger kb-mini-btn kb-del-btn ${isArmed ? 'is-armed' : ''}" data-kb-delete="${id}" ${st.busy ? 'disabled' : ''}>${isArmed ? '确认删除' : '删除'}</button>
      </div>${treeHtml}
    </article>`;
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

  const render = () => {
    const assistConv = getAssistantConv();
    const mountedId = assistConv ? (kb.getMountedKbFolder(assistConv.id)?.folderId || '') : '';
    const cardsHtml = st.folders.length
      ? st.folders.map(f => renderCard(f, mountedId, Boolean(assistConv))).join('')
      : '<div class="kb-empty">尚未导入任何文件夹知识库。点击上方按钮导入百万字小说或文档包（支持 ZIP / TXT / MD / CSV / JSON / DOCX）。</div>';
    modal.innerHTML = `<div class="sheet-panel kb-sheet" role="dialog" aria-label="本地文件夹知识库"><div class="sheet-head"><div class="kb-head-title"><strong>本地文件夹知识库</strong><span class="kb-badge">离线分章检索 · 独立存储不入云备份</span></div><button type="button" class="btn" data-kb-close>完成</button></div><div class="sheet-body kb-body"><div class="kb-import-bar"><input id="kb-file-input" type="file" accept="${ACCEPT_EXTS}" hidden><button type="button" class="btn btn-primary" data-kb-import ${st.importing ? 'disabled' : ''}>${st.importing ? '正在离主线程解压分章…' : '＋ 导入文档 / ZIP'}</button><span class="kb-meta-text">支持 .zip / .txt / .md / .csv / .json / .docx</span></div>${st.banner ? `<div class="kb-status-banner ${st.isErr ? 'is-error' : ''}">${escapeHtml(st.banner)}</div>` : ''}<div class="kb-list">${cardsHtml}</div></div></div>`;
    const fileInput = modal.querySelector('#kb-file-input');
    if (fileInput) fileInput.onchange = e => void handleImportFile(e.target.files?.[0]);
    const filterInput = modal.querySelector('#kb-tree-filter');
    if (filterInput) {
      filterInput.oninput = e => {
        st.filter = e.target.value;
        const groupsEl = modal.querySelector('.kb-tree-groups');
        const tree = st.treeCache.get(st.expandedId);
        if (groupsEl && tree?.groups) groupsEl.innerHTML = renderTreeGroupsHtml(st.expandedId, tree.groups, st.filter);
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
          render();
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
      void kb.stopKbChapterAudio(api, deps);
      modal.hidden = true;
      return;
    }
    if (e.target.closest?.('[data-kb-import]')) return void modal.querySelector('#kb-file-input')?.click?.();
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
    kb.openKbFilePreview(modal, {
      folder, entry, conversation: getActiveConv?.() || null, character: getCharacter?.() || null, showToast,
      deps: { ...deps, readKbFileRange: kb.readKbFileRange, writeKbFile: kb.writeKbFile, api },
      onSaved: () => {
        void loadTree(folderId, true);
        void reloadFolders();
      },
      onBack: () => {
        modal.onclick = handleClick;
        render();
      }
    });
  };

  modal.onclick = handleClick;
  modal.hidden = false;
  render();
  void reloadFolders();
}
