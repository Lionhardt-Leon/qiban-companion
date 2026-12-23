/* Lightweight quick emotion-chip tagging subpanel for sticker manager (zero fetch/localStorage/indexedDB). */

import { escapeHtml } from './markdown.js';
import { flushNativeSettings } from './settings.js';
import { normalizeTags, updateStickerMeta } from './sticker_service.js';

export const QUICK_EMOTION_CHIPS = Object.freeze([
  '娇羞', '撩拨', '撒娇', '微醺', '亲密', '坏笑', '委屈', '得意', '温柔', '傲娇'
]);

export function buildQuickTagMeta(sticker, selectedChips = [], customText = '') {
  const chips = Array.isArray(selectedChips) ? selectedChips : [...(selectedChips || [])];
  const extras = String(customText || '').split(/[,，、;；/|\s]+/).map(s => s.trim()).filter(Boolean);
  const tags = normalizeTags([...chips, ...extras]);
  if (!tags.length) return null;
  const label = tags.slice(0, 2).join('·').slice(0, 30);
  const mood = tags[0];
  const scene = `伴侣${tags.slice(0, 3).join('/')}互动时`;
  const details = `情绪：${tags.slice(0, 3).join('、')}｜神态：${mood}｜适用场景：${scene}`.slice(0, 60);
  return {
    label,
    tags,
    details,
    background: String(sticker?.background || '').trim().slice(0, 160),
    usage: scene.slice(0, 160),
    analyzed: true,
    tagStatus: 'done'
  };
}

export function renderQuickChipPanel(sticker, selectedSet = new Set()) {
  if (!sticker) return '';
  const chipsHtml = QUICK_EMOTION_CHIPS.map(chip => {
    const active = selectedSet.has(chip) ? ' is-active' : '';
    return `<button type="button" class="sticker-chip${active}" data-stk-chip="${escapeHtml(chip)}" aria-pressed="${selectedSet.has(chip)}">${escapeHtml(chip)}</button>`;
  }).join('');
  return `<section class="card-section sticker-chip-panel" aria-label="一键情绪芯片快标">
    <div class="row-inline" style="justify-content:space-between">
      <h3>一键情绪快标（${escapeHtml(sticker.label || sticker.id)}）</h3>
      <button type="button" class="msg-action-btn" data-stk-chip-close>收起</button>
    </div>
    <p class="hint-text">点选 1~3 个情绪芯片组合，点击保存即可 2 秒补标落盘并立即生效：</p>
    <div class="sticker-chip-list">${chipsHtml}</div>
    <div class="row-inline">
      <input id="stk-chip-custom" type="text" maxlength="30" placeholder="可选补充词（如：晚安、比心）" style="flex:1;min-width:120px;padding:6px 9px;border:1px solid var(--border-hairline);border-radius:9px;background:var(--bg-surface)">
      <button type="button" class="btn btn-primary" data-stk-chip-save>立即落盘</button>
      <button type="button" class="btn" data-stk-chip-clear>清空</button>
    </div>
  </section>`;
}

export function handleQuickChipClick(e, { modal, sticker, selectedSet, character, onSaved, onClose, showToast } = {}) {
  const chipBtn = e.target.closest?.('[data-stk-chip]');
  if (chipBtn) {
    const chip = chipBtn.dataset.stkChip;
    if (selectedSet.has(chip)) selectedSet.delete(chip);
    else selectedSet.add(chip);
    chipBtn.classList.toggle('is-active', selectedSet.has(chip));
    chipBtn.setAttribute('aria-pressed', String(selectedSet.has(chip)));
    return true;
  }
  if (e.target.closest?.('[data-stk-chip-clear]')) {
    selectedSet.clear();
    modal?.querySelectorAll?.('[data-stk-chip]').forEach(btn => {
      btn.classList.remove('is-active');
      btn.setAttribute('aria-pressed', 'false');
    });
    const inp = modal?.querySelector?.('#stk-chip-custom');
    if (inp) inp.value = '';
    return true;
  }
  if (e.target.closest?.('[data-stk-chip-close]')) {
    onClose?.();
    return true;
  }
  if (e.target.closest?.('[data-stk-chip-save]')) {
    if (!character || !sticker) return true;
    const customText = modal?.querySelector?.('#stk-chip-custom')?.value || '';
    const meta = buildQuickTagMeta(sticker, selectedSet, customText);
    if (!meta) {
      showToast?.('请至少点选一个情绪芯片或填写补充词');
      return true;
    }
    updateStickerMeta(character, sticker, meta);
    flushNativeSettings();
    showToast?.(`已补标落盘：${meta.label}`);
    onSaved?.(meta);
    return true;
  }
  return false;
}
