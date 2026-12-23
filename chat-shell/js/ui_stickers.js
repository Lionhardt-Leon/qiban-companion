/* Kelivo-themed Character Sticker Pack manager with IntersectionObserver lazy load & manual send. */

import { escapeHtml } from './markdown.js';
import {
  analyzeStickerWithVision,
  clearWebStickers,
  getCharacterStickerPack,
  getWebPackForCharacter,
  ingestStickerFiles,
  isStickerPendingTag,
  removeWebSticker,
  resolveStickerImageUrl,
  saveWebPackForCharacter,
  updateStickerMeta
} from './sticker_service.js';
import { QUICK_EMOTION_CHIPS, handleQuickChipClick, renderQuickChipPanel } from './ui_sticker_chips.js';
import { bindStickerVisionSettings, renderStickerVisionSettings } from './ui_sticker_vision.js';

export function openStickersModal(modal, { getCharacter, onSendSticker, showToast } = {}) {
  if (!modal) return;
  let editingId = '', quickTagId = '', busyText = '', abortToken = null, importAbortCtrl = null, observer = null;
  let visionPanelOpen = false, visionFlush = null;
  const quickChips = new Set();

  const detachObserver = () => { observer?.disconnect(); observer = null; };
  const close = () => {
    visionFlush?.(); visionFlush = null;
    if (abortToken) { abortToken.aborted = true; abortToken = null; }
    if (importAbortCtrl) { importAbortCtrl.abort(); importAbortCtrl = null; }
    detachObserver();
    modal.hidden = true;
  };

  const render = () => {
    visionFlush?.(); visionFlush = null;
    detachObserver();
    const ch = getCharacter?.();
    if (!ch) { close(); showToast?.('请先选择一个私聊角色'); return; }
    const pack = getCharacterStickerPack(ch);
    const webPack = getWebPackForCharacter(ch).pack;
    const analyzedCount = pack.stickers.filter(s => s.analyzed && !isStickerPendingTag(s)).length;
    const pendingCount = pack.stickers.filter(s => isStickerPendingTag(s)).length;
    const editSticker = editingId ? pack.stickers.find(s => s.id === editingId) : null;
    const quickSticker = quickTagId ? pack.stickers.find(s => s.id === quickTagId) : null;
    const quickPanelHtml = quickSticker ? renderQuickChipPanel(quickSticker, quickChips) : '';

    const editFormHtml = editSticker ? `<form id="stk-edit-form" class="card-section">
      <h3>编辑表情档案（${escapeHtml(editSticker.id)}）</h3>
      <label class="field-label">核心名称 / 标签<input id="sf-label" type="text" maxlength="40" required value="${escapeHtml(editSticker.label)}"></label>
      <label class="field-label">关键词（逗号分隔）<input id="sf-tags" type="text" value="${escapeHtml((editSticker.tags || []).join('、'))}" placeholder="开心、害羞、晚安"></label>
      <label class="field-label">画面内容与细节<textarea id="sf-details" rows="2" maxlength="300"></textarea></label>
      <div class="row-inline">
        <label class="field-label" style="flex:1">背景氛围<input id="sf-bg" type="text" maxlength="160" value="${escapeHtml(editSticker.background || '')}"></label>
        <label class="field-label" style="flex:1">适用语境<input id="sf-usage" type="text" maxlength="160" value="${escapeHtml(editSticker.usage || '')}"></label>
      </div>
      <div class="row-inline"><button type="submit" class="btn btn-primary">保存档案</button><button type="button" class="btn" data-stk-cancel-edit>取消</button></div>
    </form>` : '';

    const gridHtml = pack.stickers.length
      ? `<div id="stk-grid" class="sticker-grid">${pack.stickers.map(s => {
          const id = escapeHtml(s.id);
          const pending = isStickerPendingTag(s);
          return `<div class="sticker-card ${pending ? 'is-pending' : (s.analyzed ? 'is-analyzed' : '')}">
            ${pending ? `<button type="button" class="sticker-pending-badge" data-stk-quick="${id}" title="待补标，点击一键情绪快标">待补标</button>` : ''}
            <button type="button" class="sticker-thumb-btn" data-stk-send="${id}" title="点击发送该表情">
              <img class="sticker-thumb" data-stk-img="${id}" alt="${escapeHtml(s.label)}" loading="lazy" decoding="async">
            </button>
            <div class="sticker-label" title="${escapeHtml([s.label, s.details].filter(Boolean).join(' · '))}">${escapeHtml(s.label)}</div>
            <div class="row-inline sticker-acts">
              <button type="button" class="msg-action-btn" data-stk-quick="${id}">快标</button>
              <button type="button" class="msg-action-btn" data-stk-edit="${id}">${s.analyzed && !pending ? '档案' : '编辑'}</button>
              ${s.origin === 'web' ? `<button type="button" class="msg-action-btn btn-danger" data-stk-del="${id}">删</button>` : '<span class="conv-item-badge">App</span>'}
            </div>
          </div>`;
        }).join('')}</div>`
      : '<p class="hint-text">尚未导入此角色的表情包。支持单图或最高 1GB .zip 流式解压（UTF-8 / GBK 文件名），导入后可一键 AI 识图打标。</p>';

    modal.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="角色表情包">
      <div class="sheet-head">
        <h2>${escapeHtml(ch.name)} 的表情包（${pack.stickers.length}）</h2>
        <button type="button" class="btn" data-close>完成</button>
      </div>
      <div class="sheet-body">
        <label class="row-inline" style="font-size:13px;cursor:pointer">
          <input id="stk-enabled" type="checkbox" ${pack.enabled !== false ? 'checked' : ''}>
          <span>允许 AI 在伴侣模式下自主补发表情包（已识图 ${analyzedCount}/${pack.stickers.length}）</span>
        </label>
        <div class="row-inline">
          <input id="stk-file" type="file" multiple accept=".zip,application/zip,image/png,image/jpeg,image/webp,image/gif" hidden>
          <button type="button" class="btn btn-primary" data-stk-import ${busyText ? 'disabled' : ''}>导入 .zip / 图片</button>
          ${pack.stickers.length ? `<button type="button" class="btn" data-stk-vision ${importAbortCtrl ? 'disabled' : ''}>${abortToken ? '停止识图' : (pendingCount > 0 ? `AI 识图打标 (${pendingCount})` : 'AI 重新识图')}</button>` : ''}
          ${(webPack.stickers || []).length ? `<button type="button" class="btn btn-danger" data-stk-clear ${importAbortCtrl ? 'disabled' : ''}>清空已导入</button>` : ''}
        </div>
        ${busyText ? `<div class="status-banner-row"><div id="stk-status" class="status-banner" style="flex:1">${escapeHtml(busyText)}</div>${importAbortCtrl ? '<button type="button" class="btn btn-danger" data-stk-cancel-import>取消导入</button>' : ''}</div>` : '<div id="stk-status" class="status-banner" hidden></div>'}
        ${renderStickerVisionSettings({ open: visionPanelOpen })}
        ${quickPanelHtml}
        ${editFormHtml}
        ${gridHtml}
      </div>
    </div>`;

    visionFlush = bindStickerVisionSettings(modal, {
      onToggleOpen: isOpen => { visionPanelOpen = isOpen; },
      showToast
    });

    if (editSticker) {
      modal.querySelector('#sf-details').value = editSticker.details || '';
      modal.querySelector('#stk-edit-form').onsubmit = e => {
        e.preventDefault();
        updateStickerMeta(ch, editSticker, {
          label: modal.querySelector('#sf-label').value,
          tags: modal.querySelector('#sf-tags').value,
          details: modal.querySelector('#sf-details').value,
          background: modal.querySelector('#sf-bg').value,
          usage: modal.querySelector('#sf-usage').value
        });
        editingId = ''; showToast?.('表情档案已更新'); render();
      };
    }

    modal.querySelector('#stk-enabled').onchange = e => {
      const { pack: wp } = getWebPackForCharacter(ch);
      saveWebPackForCharacter(ch, { ...wp, enabled: e.target.checked });
    };

    modal.querySelector('#stk-file').onchange = async e => {
      const files = e.target.files; if (!files?.length) return;
      const ctrl = new AbortController();
      importAbortCtrl = ctrl;
      busyText = '正在读取压缩包与图片…'; render();
      const canvasFactory = (w, h) => {
        if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
        const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
      };
      try {
        const res = await ingestStickerFiles(files, ch, {
          signal: ctrl.signal,
          canvasFactory,
          onProgress: t => { busyText = t; const s = modal.querySelector('#stk-status'); if (s) { s.hidden = false; s.textContent = t; } }
        });
        if (res.cancelled) showToast?.(res.added ? `已取消导入，已保留先入库的 ${res.added} 张表情` : '已取消导入');
        else showToast?.(`已导入 ${res.added} 张表情包${res.skipped ? `（跳过 ${res.skipped} 项）` : ''}`);
      } catch (err) { showToast?.(err?.message || '表情包导入失败'); }
      finally {
        if (importAbortCtrl === ctrl) importAbortCtrl = null;
        busyText = '';
        render();
      }
    };

    const byId = new Map(pack.stickers.map(s => [s.id, s]));
    const loadImg = img => {
      const item = byId.get(img.dataset.stkImg);
      if (item) void resolveStickerImageUrl(item).then(url => { if (url) img.src = url; });
    };
    const imgs = [...modal.querySelectorAll('[data-stk-img]')];
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(entries => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          observer.unobserve(en.target);
          loadImg(en.target);
        }
      }, { rootMargin: '200px' });
      for (const img of imgs) observer.observe(img);
    } else for (const img of imgs) loadImg(img);
  };

  modal.onclick = async e => {
    const ch = getCharacter?.();
    if (e.target === modal || e.target.closest?.('[data-close]')) { close(); return; }
    if (quickTagId && ch) {
      const qTarget = getCharacterStickerPack(ch).stickers.find(s => s.id === quickTagId);
      if (handleQuickChipClick(e, {
        modal, sticker: qTarget, selectedSet: quickChips, character: ch, showToast,
        onSaved: () => { quickTagId = ''; quickChips.clear(); render(); },
        onClose: () => { quickTagId = ''; quickChips.clear(); render(); }
      })) return;
    }
    const quickBtn = e.target.closest?.('[data-stk-quick]');
    if (quickBtn && ch) {
      const targetId = quickBtn.dataset.stkQuick;
      quickChips.clear();
      if (quickTagId === targetId) { quickTagId = ''; }
      else {
        quickTagId = targetId; editingId = '';
        const target = getCharacterStickerPack(ch).stickers.find(s => s.id === targetId);
        for (const t of target?.tags || []) if (QUICK_EMOTION_CHIPS.includes(t)) quickChips.add(t);
      }
      render(); return;
    }
    if (e.target.closest?.('[data-stk-import]')) { modal.querySelector('#stk-file')?.click(); return; }
    if (e.target.closest?.('[data-stk-cancel-import]')) {
      if (importAbortCtrl) { importAbortCtrl.abort(); busyText = '正在中止导入并保存已入库表情…'; const s = modal.querySelector('#stk-status'); if (s) { s.hidden = false; s.textContent = busyText; } }
      return;
    }
    if (e.target.closest?.('[data-stk-cancel-edit]')) { editingId = ''; render(); return; }
    const sendBtn = e.target.closest?.('[data-stk-send]');
    if (sendBtn && ch) {
      const target = getCharacterStickerPack(ch).stickers.find(s => s.id === sendBtn.dataset.stkSend);
      if (target) { close(); onSendSticker?.(target); }
      return;
    }
    const editBtn = e.target.closest?.('[data-stk-edit]');
    if (editBtn) { editingId = editBtn.dataset.stkEdit; quickTagId = ''; quickChips.clear(); render(); return; }
    const delBtn = e.target.closest?.('[data-stk-del]');
    if (delBtn && ch) { await removeWebSticker(ch, delBtn.dataset.stkDel); render(); return; }
    if (e.target.closest?.('[data-stk-clear]') && ch) {
      if (!confirm('清空当前角色全部已导入的表情包？')) return;
      await clearWebStickers(ch); showToast?.('已清空导入表情包'); render(); return;
    }
    if (e.target.closest?.('[data-stk-vision]') && ch) {
      visionFlush?.();
      if (abortToken) { abortToken.aborted = true; abortToken = null; busyText = ''; render(); return; }
      const all = getCharacterStickerPack(ch).stickers;
      const pending = all.filter(s => isStickerPendingTag(s));
      const targets = pending.length ? pending : all;
      const token = { aborted: false }; abortToken = token;
      let done = 0, pendingRefused = 0, failed = 0, firstErr = '';
      busyText = `AI 正在识图（0/${targets.length}）…`; render();
      for (const s of targets) {
        if (token.aborted) break;
        busyText = `AI 正在识别「${s.label}」（${done + pendingRefused + 1}/${targets.length}）…`;
        const st = modal.querySelector('#stk-status'); if (st) { st.hidden = false; st.textContent = busyText; }
        try {
          const meta = await analyzeStickerWithVision(s, ch);
          if (token.aborted) break;
          updateStickerMeta(ch, s, meta);
          if (meta.tagStatus === 'pending') pendingRefused++; else done++;
        } catch (err) { failed++; if (!firstErr) firstErr = err?.message || '识图失败'; }
      }
      if (abortToken === token) abortToken = null;
      busyText = '';
      const msgParts = [];
      if (done) msgParts.push(`成功 ${done} 张`);
      if (pendingRefused) msgParts.push(`待补标 ${pendingRefused} 张`);
      if (failed) msgParts.push(`失败 ${failed} 张`);
      showToast?.(msgParts.length ? `AI 识图完成：${msgParts.join('，')}` : (firstErr || '识图未完成'));
      render();
    }
  };

  modal.hidden = false;
  render();
}
