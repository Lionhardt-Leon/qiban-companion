/* Local zero-latency .docx / .xlsx delivery card renderer & export bridge (zero global doc/innerHTML). */

import { parseRelaxedJson } from './chart_json_repair.js';
import {
  createDomNode,
  exportViaNativeFileBridge,
  renderRichFallback
} from './chart_block_controls.js';
import { buildDocxBytes, normalizeDocxSpec } from './doc_docx_builder.js';
import { buildXlsxBytes, normalizeXlsxSpec } from './doc_xlsx_builder.js';
import {
  buildTextDocBytes,
  buildZipBundleBytes,
  normalizeTextDocSpec,
  normalizeZipBundleSpec
} from './doc_text_zip_builder.js';
import { formatByteSize } from './doc_zip_builder.js';
import { openDocPreviewModal } from './doc_card_preview.js';

const FORMAT_LABELS = Object.freeze({
  docx: ['DOCX', '文档'],
  xlsx: ['XLSX', '表格'],
  zip: ['ZIP', '压缩包'],
  txt: ['TXT', '文本'],
  md: ['MD', '文档']
});

function inferDocFormat(obj) {
  const fmt = String(obj?.format || '').toLowerCase().trim();
  if (fmt === 'docx' || fmt === 'word' || fmt === 'doc') return 'docx';
  if (fmt === 'xlsx' || fmt === 'excel' || fmt === 'xls' || fmt === 'sheet') return 'xlsx';
  if (fmt === 'zip' || fmt === 'archive' || fmt === 'bundle') return 'zip';
  if (fmt === 'txt' || fmt === 'text') return 'txt';
  if (fmt === 'md' || fmt === 'markdown') return 'md';
  const name = String(obj?.filename || '').toLowerCase();
  if (name.endsWith('.xlsx')) return 'xlsx';
  if (name.endsWith('.docx')) return 'docx';
  if (name.endsWith('.zip')) return 'zip';
  if (name.endsWith('.txt')) return 'txt';
  if (name.endsWith('.md')) return 'md';
  if (Array.isArray(obj?.files) || Array.isArray(obj?.entries)) return 'zip';
  if (Array.isArray(obj?.sheets) || obj?.sheet) return 'xlsx';
  if (obj?.doc || Array.isArray(obj?.blocks) || Array.isArray(obj?.sections)) return 'docx';
  if (typeof obj?.content === 'string' || typeof obj?.text === 'string') return 'txt';
  return '';
}

export function parseDocFilePayload(rawText) {
  const parsed = parseRelaxedJson(rawText);
  if (!parsed.ok) {
    return { ok: false, spec: null, warnings: parsed.warnings || [], error: parsed.error || 'JSON 解析失败' };
  }
  const obj = parsed.value;
  if (obj.schema && String(obj.schema).trim() !== 'qiban-file/1') {
    return { ok: false, spec: null, warnings: parsed.warnings, error: `不支持的协议版本：${obj.schema}` };
  }
  const format = inferDocFormat(obj);
  if (format === 'docx') {
    const spec = normalizeDocxSpec(obj);
    if (!spec.doc.blocks.length && !spec.doc.title) {
      return { ok: false, spec: null, warnings: parsed.warnings, error: 'Word 文档缺少正文内容或标题' };
    }
    return { ok: true, spec, warnings: parsed.warnings, error: '' };
  }
  if (format === 'xlsx') {
    const spec = normalizeXlsxSpec(obj);
    if (!spec.sheets.length) {
      return { ok: false, spec: null, warnings: parsed.warnings, error: 'Excel 工作簿至少需要 1 个工作表' };
    }
    return { ok: true, spec, warnings: parsed.warnings, error: '' };
  }
  if (format === 'zip') {
    const spec = normalizeZipBundleSpec(obj);
    if (!spec.files.length) {
      return { ok: false, spec: null, warnings: parsed.warnings, error: 'ZIP 压缩包至少需要 1 个打包文件' };
    }
    return { ok: true, spec, warnings: parsed.warnings, error: '' };
  }
  if (format === 'txt' || format === 'md') {
    const spec = normalizeTextDocSpec(obj, format);
    if (!spec.content.trim()) {
      return { ok: false, spec: null, warnings: parsed.warnings, error: `${format.toUpperCase()} 文件缺少正文内容` };
    }
    return { ok: true, spec, warnings: parsed.warnings, error: '' };
  }
  return { ok: false, spec: null, warnings: parsed.warnings, error: '未识别的文件格式（支持 docx / xlsx / zip / txt / md）' };
}

export function buildDocumentArtifact(spec) {
  if (!spec || typeof spec !== 'object') {
    throw new Error('缺少有效的文档规格');
  }
  if (spec.format === 'xlsx') return buildXlsxBytes(spec);
  if (spec.format === 'docx') return buildDocxBytes(spec);
  if (spec.format === 'zip') return buildZipBundleBytes(spec);
  if (spec.format === 'txt' || spec.format === 'md') return buildTextDocBytes(spec);
  const parsed = parseDocFilePayload(spec);
  if (!parsed.ok) throw new Error(parsed.error);
  return buildDocumentArtifact(parsed.spec);
}

function triggerBrowserBlobDownload(artifact, doc) {
  if (!doc?.createElement || !doc?.body) return false;
  if (typeof Blob !== 'function' || typeof URL?.createObjectURL !== 'function') return false;
  const blob = new Blob([artifact.bytes], { type: artifact.mimeType });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = artifact.filename;
  link.style.display = 'none';
  doc.body.appendChild(link);
  link.click?.();
  link.remove?.();
  setTimeout(() => URL.revokeObjectURL?.(url), 1500);
  return true;
}

function buildStructureChips(doc, spec) {
  const row = createDomNode(doc, 'div', 'qiban-doc-chips');
  if (spec.format === 'docx') {
    const headings = spec.doc.blocks.filter(b => b.type === 'heading').slice(0, 3);
    for (const h of headings) row.appendChild(createDomNode(doc, 'span', 'qiban-doc-chip', h.text.slice(0, 22)));
    if (!headings.length) row.appendChild(createDomNode(doc, 'span', 'qiban-doc-chip', '标准 OOXML Word 文档'));
  } else if (spec.format === 'xlsx') {
    for (const sh of spec.sheets.slice(0, 3)) row.appendChild(createDomNode(doc, 'span', 'qiban-doc-chip', sh.name));
    if (spec.stats.formulaCount > 0) {
      row.appendChild(createDomNode(doc, 'span', 'qiban-doc-chip is-formula', `fx ${spec.stats.formulaCount} 条实时公式`));
    }
  } else if (spec.format === 'zip') {
    for (const f of (spec.files || []).slice(0, 3)) row.appendChild(createDomNode(doc, 'span', 'qiban-doc-chip', f.name.slice(0, 24)));
  } else {
    row.appendChild(createDomNode(doc, 'span', 'qiban-doc-chip', spec.format === 'md' ? 'UTF-8 Markdown' : 'UTF-8 纯文本'));
  }
  return row;
}

export function mountDocCard(hostEl, rawText, { doc: optDoc, onNotice, exportBridge } = {}) {
  const doc = optDoc || hostEl?.ownerDocument;
  if (!hostEl || !doc) return { ok: false, error: '缺少挂载容器', destroy() {}, redraw() {} };

  const parsed = parseDocFilePayload(rawText);
  if (!parsed.ok) {
    const rawStr = typeof rawText === 'string' ? rawText : JSON.stringify(rawText, null, 2);
    renderRichFallback(hostEl, doc, '文件卡片', parsed.error, rawStr);
    return { ok: false, error: parsed.error, destroy() {}, redraw() {} };
  }

  const spec = parsed.spec;
  const artifact = buildDocumentArtifact(spec);
  const [extLabel, kindLabel] = FORMAT_LABELS[spec.format] || [spec.format.toUpperCase(), '文件'];
  let activeModal = null;

  const card = createDomNode(doc, 'section', `qiban-doc-card is-${spec.format}`);
  card.setAttribute('aria-label', `${spec.filename} 文件交付卡片`);

  const top = createDomNode(doc, 'div', 'qiban-doc-top');
  const iconBox = createDomNode(doc, 'div', `qiban-doc-icon is-${spec.format}`);
  iconBox.append(
    createDomNode(doc, 'span', 'qiban-doc-ext', extLabel),
    createDomNode(doc, 'span', 'qiban-doc-kind', kindLabel)
  );

  const info = createDomNode(doc, 'div', 'qiban-doc-info');
  info.appendChild(createDomNode(doc, 'h4', 'qiban-doc-filename', artifact.filename));
  if (spec.title && spec.title !== artifact.filename.replace(/\.(docx|xlsx|zip|txt|md)$/i, '')) {
    info.appendChild(createDomNode(doc, 'div', 'qiban-doc-title', spec.title));
  }
  const meta = createDomNode(doc, 'div', 'qiban-doc-meta');
  meta.append(
    createDomNode(doc, 'span', 'qiban-doc-summary', artifact.summary),
    createDomNode(doc, 'span', 'qiban-doc-dot', '·'),
    createDomNode(doc, 'span', 'qiban-doc-size', formatByteSize(artifact.bytes.length))
  );
  info.appendChild(meta);
  top.append(iconBox, info);

  const chips = buildStructureChips(doc, spec);
  const actions = createDomNode(doc, 'div', 'qiban-doc-actions');
  const previewBtn = createDomNode(doc, 'button', 'qiban-doc-btn is-secondary', '应用内预览');
  previewBtn.type = 'button';
  previewBtn.dataset.docAction = 'preview';

  const exportBtn = createDomNode(doc, 'button', 'qiban-doc-btn is-primary', '发送 / 保存文件');
  exportBtn.type = 'button';
  exportBtn.dataset.docAction = 'export';
  actions.append(previewBtn, exportBtn);

  function triggerExport(triggerBtn = exportBtn) {
    const fresh = buildDocumentArtifact(spec);
    const bridgeFn = typeof exportBridge === 'function' ? exportBridge : exportViaNativeFileBridge;
    const origLabel = triggerBtn.textContent;
    const finish = (ok, viaNative) => {
      triggerBtn.textContent = ok ? (viaNative ? '已唤起发送' : '已下载文件') : '导出失败';
      onNotice?.(ok ? `已生成 ${fresh.filename}（${formatByteSize(fresh.bytes.length)}）` : '当前环境不支持文件保存');
      setTimeout(() => { triggerBtn.textContent = origLabel; }, 1600);
    };
    const payload = {
      filename: fresh.filename,
      mimeType: fresh.mimeType,
      base64: fresh.base64
    };
    let nativeResult = null;
    try {
      nativeResult = bridgeFn(payload);
    } catch {
      nativeResult = null;
    }
    if (nativeResult && typeof nativeResult.then === 'function') {
      nativeResult.then(
        () => finish(true, true),
        () => finish(triggerBrowserBlobDownload(fresh, doc), false)
      );
      return;
    }
    if (nativeResult) {
      finish(true, true);
      return;
    }
    finish(triggerBrowserBlobDownload(fresh, doc), false);
  }

  previewBtn.addEventListener('click', () => {
    activeModal?.close?.();
    activeModal = openDocPreviewModal(doc, spec, artifact, { onExport: triggerExport });
  });
  exportBtn.addEventListener('click', () => triggerExport(exportBtn));

  card.append(top, chips, actions);
  hostEl.replaceChildren(card);

  return {
    ok: true,
    spec,
    artifact,
    redraw() {},
    destroy() {
      activeModal?.close?.();
      activeModal = null;
    }
  };
}
