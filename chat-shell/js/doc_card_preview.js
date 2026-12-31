/* Lightweight dual-theme in-app preview overlay for .docx and .xlsx delivery cards (zero global doc/innerHTML). */

import { createDomNode } from './chart_block_controls.js';
import { columnIndexToLetter } from './doc_xlsx_builder.js';
import { buildTextZipPreviewBody } from './doc_text_zip_builder.js';
import { formatByteSize, tokenizeInlineMarkup } from './doc_zip_builder.js';

const INLINE_TAG_MAP = Object.freeze({
  bold: ['strong', 'qiban-doc-b'],
  italic: ['em', 'qiban-doc-i'],
  highlight: ['mark', 'qiban-doc-hl'],
  code: ['code', 'qiban-doc-code']
});

function appendFormattedText(doc, parent, text) {
  for (const tok of tokenizeInlineMarkup(text)) {
    if (!tok.text) continue;
    const spec = INLINE_TAG_MAP[tok.kind];
    if (spec) {
      parent.appendChild(createDomNode(doc, spec[0], spec[1], tok.text));
    } else if (typeof doc.createTextNode === 'function') {
      parent.appendChild(doc.createTextNode(tok.text));
    } else {
      parent.appendChild(createDomNode(doc, 'span', '', tok.text));
    }
  }
}

function buildDocxPreviewBody(doc, spec) {
  const page = createDomNode(doc, 'article', 'qiban-doc-page');
  if (spec.doc.title) page.appendChild(createDomNode(doc, 'h2', 'qiban-doc-page-title', spec.doc.title));
  if (spec.doc.subtitle) page.appendChild(createDomNode(doc, 'p', 'qiban-doc-page-sub', spec.doc.subtitle));
  for (const block of spec.doc.blocks) {
    if (block.type === 'heading') {
      const tag = block.level === 1 ? 'h3' : (block.level === 2 ? 'h4' : 'h5');
      const h = createDomNode(doc, tag, `qiban-doc-h${block.level}`);
      appendFormattedText(doc, h, block.text);
      page.appendChild(h);
    } else if (block.type === 'paragraph') {
      const p = createDomNode(doc, 'p', 'qiban-doc-p');
      appendFormattedText(doc, p, block.text);
      page.appendChild(p);
    } else if (block.type === 'list') {
      const list = createDomNode(doc, block.ordered ? 'ol' : 'ul', 'qiban-doc-list');
      for (const item of block.items) {
        const li = createDomNode(doc, 'li', 'qiban-doc-li');
        appendFormattedText(doc, li, item);
        list.appendChild(li);
      }
      page.appendChild(list);
    } else if (block.type === 'callout') {
      const box = createDomNode(doc, 'aside', 'qiban-doc-callout');
      if (block.title) box.appendChild(createDomNode(doc, 'div', 'qiban-doc-callout-title', block.title));
      const body = createDomNode(doc, 'p', 'qiban-doc-callout-body');
      appendFormattedText(doc, body, block.text);
      box.appendChild(body);
      page.appendChild(box);
    } else if (block.type === 'divider') {
      page.appendChild(createDomNode(doc, 'hr', 'qiban-doc-hr'));
    } else if (block.type === 'table') {
      const wrap = createDomNode(doc, 'div', 'qiban-doc-table-wrap');
      const table = createDomNode(doc, 'table', 'qiban-doc-table');
      if (block.headers.length) {
        const thead = createDomNode(doc, 'thead');
        const tr = createDomNode(doc, 'tr');
        for (const h of block.headers) tr.appendChild(createDomNode(doc, 'th', '', h));
        thead.appendChild(tr);
        table.appendChild(thead);
      }
      const tbody = createDomNode(doc, 'tbody');
      for (const row of block.rows) {
        const tr = createDomNode(doc, 'tr');
        for (const cell of row) {
          const td = createDomNode(doc, 'td');
          appendFormattedText(doc, td, cell);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      wrap.appendChild(table);
      page.appendChild(wrap);
    }
  }
  return page;
}

function buildSheetTable(doc, sheet, onInspectFormula) {
  const wrap = createDomNode(doc, 'div', 'qiban-doc-sheet-wrap');
  const table = createDomNode(doc, 'table', 'qiban-doc-sheet-table');
  const thead = createDomNode(doc, 'thead');
  const colRow = createDomNode(doc, 'tr', 'qiban-doc-col-row');
  colRow.appendChild(createDomNode(doc, 'th', 'qiban-doc-row-idx', ''));
  for (let c = 0; c < sheet.colCount; c++) {
    colRow.appendChild(createDomNode(doc, 'th', 'qiban-doc-col-letter', columnIndexToLetter(c)));
  }
  thead.appendChild(colRow);
  table.appendChild(thead);

  const tbody = createDomNode(doc, 'tbody');
  let excelRow = 1;
  if (sheet.headers.length) {
    const tr = createDomNode(doc, 'tr', 'qiban-doc-sheet-head');
    tr.appendChild(createDomNode(doc, 'th', 'qiban-doc-row-idx', String(excelRow++)));
    for (let c = 0; c < sheet.colCount; c++) {
      tr.appendChild(createDomNode(doc, 'td', 'qiban-doc-head-cell', sheet.headers[c] || ''));
    }
    tbody.appendChild(tr);
  }
  for (const row of sheet.rows) {
    const rowNo = excelRow++;
    const tr = createDomNode(doc, 'tr');
    tr.appendChild(createDomNode(doc, 'th', 'qiban-doc-row-idx', String(rowNo)));
    for (let c = 0; c < sheet.colCount; c++) {
      const cell = row[c] || { type: 'empty', display: '' };
      const ref = `${columnIndexToLetter(c)}${rowNo}`;
      if (cell.type === 'formula') {
        const td = createDomNode(doc, 'td', 'qiban-doc-cell is-formula');
        td.dataset.cellRef = ref;
        td.dataset.formula = cell.display;
        td.append(createDomNode(doc, 'span', 'qiban-doc-fx-badge', 'fx'), createDomNode(doc, 'span', 'qiban-doc-fx-expr', cell.display));
        td.addEventListener('click', () => onInspectFormula(ref, cell.display));
        tr.appendChild(td);
      } else {
        const cls = cell.type === 'number' ? 'qiban-doc-cell is-num' : (cell.type === 'date' ? 'qiban-doc-cell is-date' : 'qiban-doc-cell');
        tr.appendChild(createDomNode(doc, 'td', cls, cell.display));
      }
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

function buildXlsxPreviewBody(doc, spec) {
  const container = createDomNode(doc, 'div', 'qiban-doc-xlsx-view');
  const sheets = spec.sheets || [];
  let activeIdx = 0;
  const tabs = createDomNode(doc, 'div', 'qiban-doc-sheet-tabs');
  tabs.setAttribute('role', 'tablist');
  const formulaBar = createDomNode(doc, 'div', 'qiban-doc-formula-bar');
  const formulaText = createDomNode(
    doc,
    'span',
    'qiban-doc-formula-text',
    spec.stats.formulaCount > 0
      ? `含 ${spec.stats.formulaCount} 条实时 Excel 公式，导出用 Excel / WPS 打开后自动计算`
      : '纯数据工作表，点击导出生成标准 .xlsx 文件'
  );
  formulaBar.append(createDomNode(doc, 'span', 'qiban-doc-fx-badge', 'fx'), formulaText);
  const stage = createDomNode(doc, 'div', 'qiban-doc-sheet-stage');
  const tabBtns = [];

  function selectSheet(idx) {
    activeIdx = Math.max(0, Math.min(sheets.length - 1, idx));
    tabBtns.forEach((btn, i) => {
      const on = i === activeIdx;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    const current = sheets[activeIdx];
    if (current) {
      stage.replaceChildren(buildSheetTable(doc, current, (ref, expr) => {
        formulaText.textContent = `${current.name}!${ref}  ${expr}`;
      }));
    }
  }
  sheets.forEach((sh, i) => {
    const btn = createDomNode(doc, 'button', 'qiban-doc-sheet-tab', sh.name);
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.dataset.sheetIndex = String(i);
    btn.addEventListener('click', () => selectSheet(i));
    tabBtns.push(btn);
    tabs.appendChild(btn);
  });
  container.append(tabs, formulaBar, stage);
  if (sheets.length) selectSheet(0);
  return container;
}

export function openDocPreviewModal(doc, spec, artifact, { onExport } = {}) {
  const mountRoot = doc?.body || doc?.documentElement;
  if (!doc || !mountRoot) return { close() {}, modalEl: null };
  const backdrop = createDomNode(doc, 'div', 'qiban-doc-preview-backdrop');
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', `${spec.filename} 预览`);

  const sheet = createDomNode(doc, 'div', 'qiban-doc-preview-sheet');
  const header = createDomNode(doc, 'div', 'qiban-doc-preview-head');
  const metaWrap = createDomNode(doc, 'div', 'qiban-doc-preview-meta');
  const titleBox = createDomNode(doc, 'div', 'qiban-doc-preview-titles');
  titleBox.append(
    createDomNode(doc, 'div', 'qiban-doc-preview-name', spec.filename),
    createDomNode(doc, 'div', 'qiban-doc-preview-sub', `${spec.summary} · ${formatByteSize(artifact.bytes.length)}`)
  );
  metaWrap.append(createDomNode(doc, 'span', `qiban-doc-badge is-${spec.format}`, spec.format.toUpperCase()), titleBox);

  const actions = createDomNode(doc, 'div', 'qiban-doc-preview-actions');
  const exportBtn = createDomNode(doc, 'button', 'qiban-doc-btn is-primary', '发送 / 保存');
  exportBtn.type = 'button';
  exportBtn.addEventListener('click', () => onExport?.(exportBtn));
  const closeBtn = createDomNode(doc, 'button', 'qiban-doc-btn is-ghost', '关闭');
  closeBtn.type = 'button';
  actions.append(exportBtn, closeBtn);
  header.append(metaWrap, actions);

  const body = createDomNode(doc, 'div', 'qiban-doc-preview-body');
  const previewNode = spec.format === 'xlsx'
    ? buildXlsxPreviewBody(doc, spec)
    : (spec.format === 'docx' ? buildDocxPreviewBody(doc, spec) : buildTextZipPreviewBody(doc, spec, artifact));
  body.appendChild(previewNode);
  sheet.append(header, body);
  backdrop.appendChild(sheet);

  let closed = false;
  const win = doc.defaultView;
  const onKeyDown = e => {
    if (e?.key === 'Escape') close();
  };
  function close() {
    if (closed) return;
    closed = true;
    win?.removeEventListener?.('keydown', onKeyDown);
    backdrop.remove?.();
  }
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) close();
  });
  win?.addEventListener?.('keydown', onKeyDown);
  mountRoot.appendChild(backdrop);
  return { close, modalEl: backdrop };
}
