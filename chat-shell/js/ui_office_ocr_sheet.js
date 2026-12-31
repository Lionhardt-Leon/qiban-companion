/* Wave 5D-1 Office OCR Result Editor, Attachment Preview & Catalog Picker Sheets (zero storage/fetch). */

import { escapeHtml } from './markdown.js';
import { formatByteSize } from './doc_zip_builder.js';
import { buildOcrToExcelPrompt } from './office_attachment_parser.js';

export function openOcrResultSheet(modalEl, {
  result = {},
  onInsertInput = null,
  onSendExcel = null,
  showToast = null
} = {}) {
  if (!modalEl) return;
  const lineCount = Number(result.lineCount) || 0;
  const tableTag = result.tableLike ? '检测到多列表格结构' : '文本段落';
  const elapsed = result.elapsedMs ? ` · ${Math.round(result.elapsedMs)}ms` : '';
  modalEl.innerHTML = `<div class="sheet-panel oi-sheet" role="dialog" aria-label="本地 OCR 识图结果">
    <div class="sheet-head">
      <div class="oi-sheet-title"><strong>本机离线 OCR 识图结果</strong><span class="oi-badge">${escapeHtml(`${lineCount} 行 · ${tableTag}${elapsed}`)}</span></div>
      <button type="button" class="btn" data-oi-close>关闭</button>
    </div>
    <div class="sheet-body oi-sheet-body">
      <div class="oi-hint">已按行列几何对齐（Tab 分列），可直接编辑校对后填入输入框，或一键让办公助手整理成带公式 Excel 并自动归档。</div>
      <textarea class="oi-ocr-textarea" data-oi-ocr-text rows="10" placeholder="未识别到清晰文字，可手动补充…">${escapeHtml(result.text || '')}</textarea>
      <div class="oi-sheet-actions">
        <button type="button" class="btn" data-oi-ocr-insert>填入输入框</button>
        <button type="button" class="btn btn-primary" data-oi-ocr-excel>直接让 AI 整理成 Excel</button>
      </div>
    </div>
  </div>`;

  modalEl.onclick = e => {
    if (e.target === modalEl || e.target?.closest?.('[data-oi-close]')) {
      modalEl.hidden = true;
      return;
    }
    const ta = modalEl.querySelector('[data-oi-ocr-text]');
    const edited = String(ta?.value || '').trim();
    if (e.target?.closest?.('[data-oi-ocr-insert]')) {
      if (!edited) { showToast?.('识别文本为空'); return; }
      modalEl.hidden = true;
      onInsertInput?.(edited);
      return;
    }
    if (e.target?.closest?.('[data-oi-ocr-excel]')) {
      if (!edited) { showToast?.('识别文本为空'); return; }
      modalEl.hidden = true;
      onSendExcel?.(buildOcrToExcelPrompt(edited), edited);
    }
  };
  modalEl.hidden = false;
}

export function openAttachmentPreviewSheet(modalEl, {
  attachment = null,
  onRemove = null
} = {}) {
  if (!modalEl || !attachment) return;
  const meta = attachment.officeMeta || {};
  const stat = [
    meta.ext ? meta.ext.toUpperCase() : '',
    meta.charCount ? `${meta.charCount} 字` : '',
    meta.truncated ? `原文 ${meta.originalChars || 0} 字（已截断）` : ''
  ].filter(Boolean).join(' · ');

  modalEl.innerHTML = `<div class="sheet-panel oi-sheet" role="dialog" aria-label="文档附件预览">
    <div class="sheet-head">
      <div class="oi-sheet-title"><strong>${escapeHtml(attachment.name || '文档附件')}</strong>${stat ? `<span class="oi-badge">${escapeHtml(stat)}</span>` : ''}</div>
      <div class="row-inline">
        <button type="button" class="btn btn-danger" data-oi-att-rm>移除附件</button>
        <button type="button" class="btn" data-oi-att-close>完成</button>
      </div>
    </div>
    <div class="sheet-body oi-sheet-body">
      <div class="oi-hint">本附件正文将仅随当前这一轮用户消息发包，绝不修改静态系统前缀（保 KV-Cache）。</div>
      <pre class="oi-preview-pre">${escapeHtml(attachment.textContent || '（无可预览文本）')}</pre>
    </div>
  </div>`;

  modalEl.onclick = e => {
    if (e.target === modalEl || e.target?.closest?.('[data-oi-att-close]')) {
      modalEl.hidden = true;
      return;
    }
    if (e.target?.closest?.('[data-oi-att-rm]')) {
      modalEl.hidden = true;
      onRemove?.(attachment.id);
    }
  };
  modalEl.hidden = false;
}

export function openOfficeCatalogPickerSheet(modalEl, {
  items = [],
  onPickItem = null
} = {}) {
  if (!modalEl) return;
  const attachable = (items || []).filter(it => ['txt', 'md', 'csv', 'docx', 'xlsx', 'pdf'].includes(String(it.ext || '').toLowerCase()));
  const bodyHtml = attachable.length
    ? `<div class="oi-cat-list">${attachable.map(it => `<button type="button" class="oi-cat-item" data-oi-pick-item="${escapeHtml(it.id)}">
        <span class="oi-cat-ext">${escapeHtml(String(it.ext || '').toUpperCase())}</span>
        <span class="oi-cat-meta"><b>${escapeHtml(it.fileName || '')}</b><small>${escapeHtml(formatByteSize(it.sizeBytes))}</small></span>
        <span class="oi-cat-cta">挂载</span>
      </button>`).join('')}</div>`
    : '<div class="oi-empty">办公文件目录中暂无可挂载文档（支持 TXT / MD / CSV / DOCX / XLSX / PDF）。</div>';

  modalEl.innerHTML = `<div class="sheet-panel oi-sheet" role="dialog" aria-label="从办公文件目录挂载">
    <div class="sheet-head">
      <div class="oi-sheet-title"><strong>从办公文件目录直选挂载</strong><span class="oi-badge">${attachable.length} 个可用</span></div>
      <button type="button" class="btn" data-oi-cat-close>取消</button>
    </div>
    <div class="sheet-body oi-sheet-body">${bodyHtml}</div>
  </div>`;

  modalEl.onclick = e => {
    if (e.target === modalEl || e.target?.closest?.('[data-oi-cat-close]')) {
      modalEl.hidden = true;
      return;
    }
    const btn = e.target?.closest?.('[data-oi-pick-item]');
    if (btn) {
      const id = btn.dataset.oiPickItem;
      modalEl.hidden = true;
      if (id) onPickItem?.(id);
    }
  };
  modalEl.hidden = false;
}
