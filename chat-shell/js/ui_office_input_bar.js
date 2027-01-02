/* Wave 5D-1 Office Input Bar: document/table staging capsules, local OCR trigger & voice quick-note. */

import { escapeHtml } from './markdown.js';
import { listOfficeFiles } from './office_files_client.js';
import {
  OFFICE_ATTACHMENT_ACCEPT,
  hasLocalOcrSupport,
  parseArchivedOfficeFile,
  parseOfficeDocumentFile,
  runLocalOcrImage
} from './office_attachment_parser.js';
import { buildVoiceNotePrompt, createVoiceNoteController, isVoiceNoteSupported } from './office_voice_note.js';
import { openAttachmentPreviewSheet, openOcrResultSheet, openOfficeCatalogPickerSheet } from './ui_office_ocr_sheet.js';

export function createOfficeInputBar({
  barEl,
  modalEl,
  inputEl,
  getActiveConv = () => null,
  getPendingAttachments = () => [],
  addAttachments = () => {},
  removeAttachment = () => {},
  onSendPrompt = null,
  onToggleSlash = null,
  showToast = null,
  deps = {}
} = {}) {
  if (!barEl) return { render: () => {}, triggerOcr: () => {}, stopVoice: () => {} };

  const win = deps.win ?? globalThis.window;
  const nativeApi = deps.nativeApi !== undefined ? deps.nativeApi : win?.QibanNative;
  const listFilesFn = deps.listOfficeFiles || listOfficeFiles;
  const parseDocFn = deps.parseOfficeDocumentFile || parseOfficeDocumentFile;
  const parseArchivedFn = deps.parseArchivedOfficeFile || parseArchivedOfficeFile;
  const runOcrFn = deps.runLocalOcrImage || runLocalOcrImage;

  const st = { busyLabel: '', voiceListening: false, voiceDraft: '' };

  const voiceCtrl = (deps.createVoiceController || createVoiceNoteController)({
    win,
    onInterim: text => {
      st.voiceDraft = text;
      render();
    },
    onFinal: text => {
      st.voiceDraft = text;
      render();
    },
    onError: msg => {
      showToast?.(msg);
      render();
    },
    onState: ({ listening }) => {
      st.voiceListening = listening;
      render();
    }
  });

  const insertIntoInput = text => {
    if (!inputEl || !text) return;
    const prev = String(inputEl.value || '').trim();
    inputEl.value = prev ? `${prev}\n${text}` : text;
    if (typeof Event === 'function') inputEl.dispatchEvent?.(new Event('input', { bubbles: true }));
    inputEl.focus?.();
  };

  const handleDocFiles = async fileList => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    st.busyLabel = '正在解析文档…';
    render();
    const parsed = [];
    try {
      for (const f of files) {
        try {
          const att = await parseDocFn(f, { nativeApi });
          parsed.push(att);
          if (att.officeMeta?.truncated) {
            showToast?.(`已挂载 ${att.name}（原文 ${att.officeMeta.originalChars} 字，已按 24,000 字截断）`);
          }
        } catch (err) {
          showToast?.(err?.message || `解析 ${f?.name || '文件'} 失败`);
        }
      }
      if (parsed.length) addAttachments(parsed);
    } finally {
      st.busyLabel = '';
      render();
    }
  };

  const handleOcrFile = async file => {
    if (!file) return;
    st.busyLabel = '本地 OCR 识图中…';
    render();
    try {
      const res = await runOcrFn(file, { nativeApi });
      if (res?.unsupported) {
        showToast?.(res.reason || '当前端暂不支持本机离线 OCR，请直接发送图片识图。');
        return;
      }
      openOcrResultSheet(modalEl, {
        result: res,
        showToast,
        onInsertInput: text => {
          insertIntoInput(text);
          showToast?.('已填入 OCR 识别文本');
        },
        onSendExcel: prompt => {
          onSendPrompt?.(prompt);
        }
      });
    } catch (err) {
      showToast?.(err?.message || '本地 OCR 识图失败');
    } finally {
      st.busyLabel = '';
      render();
    }
  };

  const openCatalogPicker = async () => {
    st.busyLabel = '读取办公目录…';
    render();
    try {
      const res = await listFilesFn({}, nativeApi !== undefined ? { native: nativeApi } : {});
      st.busyLabel = '';
      render();
      openOfficeCatalogPickerSheet(modalEl, {
        items: res?.items || [],
        onPickItem: async id => {
          st.busyLabel = '挂载目录文档…';
          render();
          try {
            const att = await parseArchivedFn(id, { nativeApi });
            addAttachments([att]);
            showToast?.(`已挂载「${att.name}」`);
          } catch (err) {
            showToast?.(err?.message || '挂载失败');
          } finally {
            st.busyLabel = '';
            render();
          }
        }
      });
    } catch (err) {
      st.busyLabel = '';
      render();
      showToast?.(err?.message || '无法读取办公文件目录');
    }
  };

  const triggerOcr = () => {
    if (!hasLocalOcrSupport(win)) {
      showToast?.('当前设备未启用本机离线 OCR，请直接点击左下角附件发送图片识图。');
      return false;
    }
    barEl.querySelector('[data-oi-ocr-input]')?.click?.();
    return true;
  };

  const formatChars = n => (n >= 1000 ? `${(n / 1000).toFixed(1)}K字` : `${n}字`);

  const render = () => {
    const conv = getActiveConv?.();
    const isOffice = conv?.mode === 'assistant';
    const docAtts = (getPendingAttachments?.() || []).filter(a => a && a.officeMeta);
    const showBar = isOffice || docAtts.length > 0;
    barEl.hidden = !showBar;
    if (!showBar) return;

    const ocrSupported = hasLocalOcrSupport(win);
    const voiceSupported = isVoiceNoteSupported(win);
    const pillsHtml = isOffice ? `<div class="oi-actions-row">
      <input type="file" data-oi-doc-input accept="${OFFICE_ATTACHMENT_ACCEPT}" multiple hidden>
      <input type="file" data-oi-ocr-input accept="image/*" hidden>
      <button type="button" class="oi-pill" data-oi-doc-btn ${st.busyLabel ? 'disabled' : ''}>📎 传文档/表格</button>
      <button type="button" class="oi-pill" data-oi-catalog-btn ${st.busyLabel ? 'disabled' : ''}>📂 目录直选</button>
      ${ocrSupported ? `<button type="button" class="oi-pill" data-oi-ocr-btn ${st.busyLabel ? 'disabled' : ''}>🔍 本地 OCR 识图</button>` : ''}
      <button type="button" class="oi-pill ${st.voiceListening ? 'is-live' : ''}" data-oi-voice-btn ${voiceSupported ? '' : 'title="当前环境暂不支持语音识别"'}>${st.voiceListening ? '⏹ 停止速记' : '🎙️ 语音速记'}</button>
      <button type="button" class="oi-pill" data-oi-slash-btn>/ 指令</button>
      ${st.busyLabel ? `<span class="oi-busy-tag">${escapeHtml(st.busyLabel)}</span>` : ''}
    </div>` : '';

    const voiceHtml = (st.voiceListening || st.voiceDraft) ? `<div class="oi-voice-card">
      <div class="oi-voice-text"><strong>${st.voiceListening ? '🎙️ 正在听写：' : '📝 语音速记：'}</strong><span>${escapeHtml(st.voiceDraft || '请开始口述内容…')}</span></div>
      ${st.voiceDraft && !st.voiceListening ? `<div class="oi-voice-acts">
        <button type="button" class="oi-mini-btn is-primary" data-oi-voice-todo>转成待办提醒</button>
        <button type="button" class="oi-mini-btn is-primary" data-oi-voice-doc>整理成 Word/TXT 归档</button>
        <button type="button" class="oi-mini-btn" data-oi-voice-fill>填入</button>
        <button type="button" class="oi-mini-btn" data-oi-voice-clear>×</button>
      </div>` : ''}
    </div>` : '';

    const chipsHtml = docAtts.length ? `<div class="oi-chips-row">${docAtts.map(att => {
      const m = att.officeMeta || {};
      const badge = String(m.ext || 'DOC').toUpperCase();
      const stat = `${formatChars(m.charCount || 0)}${m.truncated ? '·截断' : ''}`;
      return `<div class="oi-chip">
        <button type="button" class="oi-chip-main" data-oi-att-preview="${escapeHtml(att.id)}">
          <span class="oi-chip-ext">${escapeHtml(badge)}</span>
          <span class="oi-chip-name">${escapeHtml(att.name || '文档')}</span>
          <span class="oi-chip-stat">${escapeHtml(stat)}</span>
        </button>
        <button type="button" class="oi-chip-rm" data-oi-att-del="${escapeHtml(att.id)}" aria-label="移除文档">×</button>
      </div>`;
    }).join('')}</div>` : '';

    barEl.innerHTML = `${pillsHtml}${voiceHtml}${chipsHtml}`;
    const docInput = barEl.querySelector('[data-oi-doc-input]');
    if (docInput) docInput.onchange = e => { void handleDocFiles(e.target?.files); e.target.value = ''; };
    const ocrInput = barEl.querySelector('[data-oi-ocr-input]');
    if (ocrInput) ocrInput.onchange = e => { void handleOcrFile(e.target?.files?.[0]); e.target.value = ''; };
  };

  barEl.onclick = e => {
    if (e.target?.closest?.('[data-oi-doc-btn]')) { barEl.querySelector('[data-oi-doc-input]')?.click?.(); return; }
    if (e.target?.closest?.('[data-oi-catalog-btn]')) { void openCatalogPicker(); return; }
    if (e.target?.closest?.('[data-oi-ocr-btn]')) { triggerOcr(); return; }
    if (e.target?.closest?.('[data-oi-slash-btn]')) { onToggleSlash?.(); return; }
    if (e.target?.closest?.('[data-oi-voice-btn]')) { voiceCtrl.toggle(); return; }
    if (e.target?.closest?.('[data-oi-voice-todo]')) {
      const prompt = buildVoiceNotePrompt('todo', st.voiceDraft);
      st.voiceDraft = '';
      render();
      if (prompt) onSendPrompt?.(prompt);
      return;
    }
    if (e.target?.closest?.('[data-oi-voice-doc]')) {
      const prompt = buildVoiceNotePrompt('doc', st.voiceDraft);
      st.voiceDraft = '';
      render();
      if (prompt) onSendPrompt?.(prompt);
      return;
    }
    if (e.target?.closest?.('[data-oi-voice-fill]')) {
      insertIntoInput(st.voiceDraft);
      st.voiceDraft = '';
      render();
      return;
    }
    if (e.target?.closest?.('[data-oi-voice-clear]')) {
      voiceCtrl.stop();
      st.voiceDraft = '';
      render();
      return;
    }
    const delBtn = e.target?.closest?.('[data-oi-att-del]');
    if (delBtn) { removeAttachment(delBtn.dataset.oiAttDel); render(); return; }
    const pvBtn = e.target?.closest?.('[data-oi-att-preview]');
    if (pvBtn) {
      const att = (getPendingAttachments?.() || []).find(a => a.id === pvBtn.dataset.oiAttPreview);
      if (att) openAttachmentPreviewSheet(modalEl, { attachment: att, onRemove: id => { removeAttachment(id); render(); } });
    }
  };

  return { render, triggerOcr, stopVoice: () => voiceCtrl.stop(), handleDocFiles, handleOcrFile };
}
