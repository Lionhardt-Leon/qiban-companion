/* Helper routines for Office File Catalog Modal: templates, download, inline rename & local import (zero fetch/storage/DOM). */

import { bytesToBase64 } from './diag_export.js';
import { formatByteSize } from './doc_zip_builder.js';
import { escapeHtml } from './markdown.js';
import { base64ToBytes, formatOfficeTime, renderOfficePreviewBodyHtml } from './office_file_decoder.js';
import { renameOfficeFile, saveOfficeFile } from './office_files_client.js';

export const OFFICE_IMPORT_ACCEPT = '.docx,.xlsx,.zip,.txt,.md,.csv,.json,.pdf,.png';
const OFFICE_IMPORT_MAX_BYTES = 32 * 1024 * 1024;
const ALLOWED_IMPORT_EXTS = new Set(['docx', 'xlsx', 'zip', 'txt', 'md', 'csv', 'json', 'pdf', 'png']);

export function triggerWebDownload(doc, { fileName, mimeType, base64, text }) {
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

export function buildOfficeModalShellHtml(categories) {
  const catsHtml = categories.map(([id, label]) => (
    `<button type="button" class="of-cat-pill ${id === 'all' ? 'is-active' : ''}" role="tab" aria-selected="${id === 'all'}" data-of-cat="${id}">${label}</button>`
  )).join('');
  return `<div class="sheet-panel of-sheet" role="dialog" aria-label="办公文件目录">
    <div class="sheet-head">
      <div class="of-head-title"><strong>办公文件目录</strong><span class="of-stat-pill" data-of-stats>0 个文件 · 0 B</span></div>
      <div class="row-inline">
        <input type="file" data-of-import-input accept="${OFFICE_IMPORT_ACCEPT}" hidden>
        <button type="button" class="btn" data-of-import-btn>导入</button>
        <button type="button" class="btn btn-danger" data-of-clear-ask>清空全部</button>
        <button type="button" class="btn" data-of-close>完成</button>
      </div>
    </div>
    <div class="of-toolbar">
      <input type="search" class="of-search" data-of-search placeholder="按文件名或来源会话搜索…" autocomplete="off" spellcheck="false">
      <div class="of-cats" role="tablist" aria-label="文件分类">${catsHtml}</div>
    </div>
    <div class="of-confirm-bar" data-of-confirm-bar hidden>
      <span>确定清空全部已归档的办公文件？此操作不可撤销（不影响原聊天记录）。</span>
      <div class="row-inline"><button type="button" class="btn btn-danger" data-of-clear-yes>确认清空</button><button type="button" class="btn" data-of-clear-no>取消</button></div>
    </div>
    <div class="of-rename-bar" data-of-rename-bar hidden></div>
    <div class="sheet-body of-body" data-of-content></div>
  </div>`;
}

export function renderPreviewHtml(model) {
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

export function renderOfficeCardsHtml(list, { busy = false } = {}) {
  return `<div class="of-list">${list.map(it => {
    const extUp = escapeHtml(String(it.ext || 'file').toUpperCase());
    const convLabel = it.conversationTitle ? `来源：${it.conversationTitle}` : (it.source === 'chart' ? '来源：图表导出' : (it.source === 'manual' ? '来源：手动导入' : '来源：办公生成'));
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
        <button type="button" class="btn" data-of-preview="${escapeHtml(it.id)}" ${busy ? 'disabled' : ''}>预览</button>
        <button type="button" class="btn" data-of-rename="${escapeHtml(it.id)}" ${busy ? 'disabled' : ''}>重命名</button>
        <button type="button" class="btn btn-primary" data-of-share="${escapeHtml(it.id)}" ${busy ? 'disabled' : ''}>发送 / 保存</button>
        <button type="button" class="btn" data-of-jump="${escapeHtml(it.conversationId || '')}" ${hasConv ? '' : 'disabled'}>原对话</button>
        <button type="button" class="btn btn-danger" data-of-del="${escapeHtml(it.id)}" ${busy ? 'disabled' : ''}>删除</button>
      </div>
    </div>`;
  }).join('')}</div>`;
}

export function renderRenameBarHtml(renameState, { busy = false } = {}) {
  if (!renameState) return '';
  const disabled = busy ? 'disabled' : '';
  const errHtml = renameState.error ? `<div class="of-rename-err">${escapeHtml(renameState.error)}</div>` : '';
  return `<div class="of-rename-row">
    <input type="text" class="of-search of-rename-input" data-of-rename-input value="${escapeHtml(renameState.draft || '')}" placeholder="输入新文件名（保留原扩展名）" autocomplete="off" spellcheck="false" maxlength="140" ${disabled}>
    <button type="button" class="btn btn-primary" data-of-rename-yes ${disabled}>保存</button>
    <button type="button" class="btn" data-of-rename-no ${disabled}>取消</button>
  </div>${errHtml}`;
}

export function filterOfficeItems(items, { category = 'all', query = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  return (Array.isArray(items) ? items : []).filter(it => {
    if (category !== 'all' && it.category !== category) return false;
    if (!q) return true;
    return String(it.fileName || '').toLowerCase().includes(q)
      || String(it.conversationTitle || '').toLowerCase().includes(q)
      || String(it.ext || '').toLowerCase().includes(q);
  });
}

export function renderOfficeContentHtml(st, list) {
  if (st.previewModel) {
    return renderPreviewHtml(st.previewModel);
  }
  const errHtml = st.error ? `<div class="of-alert">${escapeHtml(st.error)}</div>` : '';
  if (!list.length) {
    const emptyMsg = st.totalCount === 0
      ? '暂无归档文件。让办公助手生成 Word / Excel / ZIP / TXT 或在交互图表导出 PNG / CSV 时，将自动归档至此。'
      : '当前筛选条件下没有匹配的办公文件。';
    return `${errHtml}<div class="of-empty">${emptyMsg}</div>`;
  }
  return `${errHtml}${renderOfficeCardsHtml(list, { busy: st.busy })}`;
}

export function handleOfficeRenameKeydown(e, { st, onSave, onCancel }) {
  if (!st.rename || !e.target?.closest?.('[data-of-rename-input]')) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    e.stopPropagation?.();
    onSave?.();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation?.();
    if (!st.busy) {
      onCancel?.();
    }
  }
}

export function resolveOfficeModalAction(e, modal) {
  if (e.target === modal || e.target.closest?.('[data-of-close]')) {
    return { type: 'close' };
  }
  const matchers = [
    ['[data-of-cat]', el => ({ type: 'cat', value: el.dataset.ofCat || 'all' })],
    ['[data-of-back]', () => ({ type: 'back' })],
    ['[data-of-clear-ask]', () => ({ type: 'clearAsk' })],
    ['[data-of-clear-no]', () => ({ type: 'clearNo' })],
    ['[data-of-clear-yes]', () => ({ type: 'clearYes' })],
    ['[data-of-import-btn]', () => ({ type: 'import' })],
    ['[data-of-rename-no]', () => ({ type: 'renameNo' })],
    ['[data-of-rename-yes]', () => ({ type: 'renameYes' })],
    ['[data-of-rename]', el => ({ type: 'renameStart', value: el.dataset.ofRename })],
    ['[data-of-preview]', el => ({ type: 'preview', value: el.dataset.ofPreview })],
    ['[data-of-share]', el => ({ type: 'share', value: el.dataset.ofShare })],
    ['[data-of-jump]', el => (el.disabled ? null : { type: 'jump', value: el.dataset.ofJump })],
    ['[data-of-del]', el => ({ type: 'delete', value: el.dataset.ofDel })]
  ];
  for (const [selector, build] of matchers) {
    const el = e.target.closest?.(selector);
    if (el) return build(el);
  }
  return null;
}

export function handleOfficeModalClick(e, ctx) {
  const action = resolveOfficeModalAction(e, ctx.modal);
  if (!action) return;
  const { st, modal, renderContent } = ctx;
  const table = {
    close: () => {
      modal.hidden = true;
    },
    cat: v => {
      st.category = v;
      st.previewModel = null;
      renderContent();
    },
    back: () => {
      st.previewModel = null;
      renderContent();
    },
    clearAsk: () => {
      st.rename = null;
      st.confirmClear = true;
      renderContent();
    },
    clearNo: () => {
      st.confirmClear = false;
      renderContent();
    },
    clearYes: () => void ctx.doClearAll(),
    import: () => ctx.importInput?.click?.(),
    renameNo: () => {
      if (!st.busy) {
        st.rename = null;
        renderContent();
      }
    },
    renameYes: () => void ctx.doRenameSave(),
    renameStart: v => {
      const it = st.allItems.find(x => x.id === v);
      if (!it) return;
      st.confirmClear = false;
      st.rename = { id: it.id, draft: it.fileName || '', error: '' };
      renderContent();
      modal.querySelector('[data-of-rename-input]')?.focus?.();
    },
    preview: v => void ctx.doPreview(v),
    share: v => void ctx.doShare(v),
    jump: v => ctx.doJump(v),
    delete: v => void ctx.doDelete(v)
  };
  table[action.type]?.(action.value);
}

export async function submitOfficeRename({ id, fileName, renameFile = renameOfficeFile, callOpts = {} } = {}) {
  const cleanId = String(id || '').trim();
  const cleanName = String(fileName || '').trim();
  if (!cleanId) return { ok: false, error: '缺少文件 ID。' };
  if (!cleanName) return { ok: false, error: '请输入新的文件名。' };
  try {
    const res = await renameFile(cleanId, cleanName, callOpts);
    if (!res || res.ok === false) {
      return { ok: false, error: String(res?.error || '重命名失败，请换一个名称重试。') };
    }
    return { ok: true, entry: res.entry || res.item || null };
  } catch (err) {
    return { ok: false, error: String(err?.message || err || '重命名失败。') };
  }
}

async function readImportBytes(file) {
  if (file instanceof Uint8Array) return file;
  if (file?.bytes instanceof Uint8Array) return file.bytes;
  if (typeof file?.arrayBuffer === 'function') return new Uint8Array(await file.arrayBuffer());
  return new Uint8Array(0);
}

export async function importOfficeFileIntoCatalog(file, { saveFile = saveOfficeFile, callOpts = {} } = {}) {
  if (!file) throw new Error('请选择要导入的文件。');
  const fileName = String(file.name || '').trim();
  const dot = fileName.lastIndexOf('.');
  const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  if (!ext || !ALLOWED_IMPORT_EXTS.has(ext)) {
    throw new Error(`暂不支持导入 .${ext || '未知'} 格式（支持 ${[...ALLOWED_IMPORT_EXTS].join('/')}）。`);
  }
  if (Number(file.size) > OFFICE_IMPORT_MAX_BYTES) throw new Error('文件超过 32 MiB 大小限制。');
  const bytes = await readImportBytes(file);
  if (!bytes.length) throw new Error(`文件「${fileName}」内容为空。`);
  if (bytes.length > OFFICE_IMPORT_MAX_BYTES) throw new Error('文件超过 32 MiB 大小限制。');
  const res = await saveFile({
    fileName,
    base64: bytesToBase64(bytes),
    mimeType: String(file.type || ''),
    source: 'manual',
    summary: '手动导入'
  }, callOpts);
  if (!res || res.ok === false) throw new Error(String(res?.error || '导入办公文件失败。'));
  return res;
}
