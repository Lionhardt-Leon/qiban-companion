/* Wave 5D-1 IME-safe `/` Slash Commands Popover & Custom Command Editor (zero storage/fetch calls). */

import { escapeHtml } from './markdown.js';
import {
  deleteCustomSlashCommand,
  extractSlashQueryAtCursor,
  filterSlashCommands,
  loadSlashCommands,
  saveCustomSlashCommand
} from './slash_commands_store.js';

export function createSlashCommandPicker({
  popoverEl,
  inputEl,
  isOfficeMode = () => true,
  onTriggerOcr = null,
  onSelectCommand = null,
  showToast = null,
  storage = undefined
} = {}) {
  if (!popoverEl || !inputEl) {
    return { hide: () => {}, openMenu: () => {}, toggleMenu: () => {}, isOpen: () => false, handleKeyDown: () => false };
  }

  let composing = false;
  let manualOpen = false;
  let editing = null;
  let activeMatch = null;
  let items = [];
  let activeIdx = 0;

  const readAll = () => loadSlashCommands(storage);

  const hide = () => {
    manualOpen = false;
    editing = null;
    activeMatch = null;
    items = [];
    activeIdx = 0;
    popoverEl.hidden = true;
    popoverEl.innerHTML = '';
  };

  const applyCommand = item => {
    if (!item) return;
    const val = String(inputEl.value || '');
    if (item.action === 'ocr') {
      if (activeMatch) {
        inputEl.value = (val.slice(0, activeMatch.start) + val.slice(activeMatch.end)).trimStart();
      }
      hide();
      if (typeof onTriggerOcr === 'function') {
        onTriggerOcr(item);
        return;
      }
    }
    const insert = `${item.prompt}\n`;
    if (activeMatch) {
      inputEl.value = val.slice(0, activeMatch.start) + insert + val.slice(activeMatch.end);
      const caret = activeMatch.start + insert.length;
      try { inputEl.setSelectionRange(caret, caret); } catch {}
    } else {
      const prefix = val && !val.endsWith('\n') ? `${val}\n` : val;
      inputEl.value = prefix + insert;
    }
    inputEl.focus?.();
    onSelectCommand?.(item);
    hide();
  };

  const renderEditor = () => {
    const cur = editing || { id: '', command: '/', label: '', hint: '', prompt: '' };
    popoverEl.innerHTML = `<div class="slash-head">
      <strong>${cur.id ? '编辑自定义指令' : '新增自定义 `/` 指令'}</strong>
      <button type="button" class="slash-mini-btn" data-slash-cancel>返回</button>
    </div>
    <div class="slash-editor">
      <div class="slash-ed-row">
        <input type="text" class="slash-ed-input" data-slash-field="command" maxlength="24" placeholder="/周报" value="${escapeHtml(cur.command)}">
        <input type="text" class="slash-ed-input" data-slash-field="label" maxlength="32" placeholder="简短标题" value="${escapeHtml(cur.label)}">
      </div>
      <textarea class="slash-ed-textarea" data-slash-field="prompt" rows="3" maxlength="1200" placeholder="选中指令后自动展开的办公提示词…">${escapeHtml(cur.prompt)}</textarea>
      <div class="slash-ed-foot">
        <span class="slash-ed-note">仅存于本机轻量配置，不占用密钥保险箱</span>
        <button type="button" class="btn btn-primary" data-slash-save>保存指令</button>
      </div>
    </div>`;
    popoverEl.hidden = false;
  };

  const renderList = () => {
    if (editing) {
      renderEditor();
      return;
    }
    if (!items.length && !manualOpen) {
      hide();
      return;
    }
    const rowsHtml = items.length
      ? items.map((it, idx) => `<div class="slash-row ${idx === activeIdx ? 'is-active' : ''}">
          <button type="button" class="slash-opt" role="option" aria-selected="${idx === activeIdx}" data-slash-pick="${idx}">
            <span class="slash-cmd">${escapeHtml(it.command)}</span>
            <span class="slash-meta"><b>${escapeHtml(it.label)}</b><small>${escapeHtml(it.hint || '')}</small></span>
          </button>
          ${it.builtin ? '' : `<div class="slash-row-ops">
            <button type="button" class="slash-mini-btn" data-slash-edit="${escapeHtml(it.id)}">编辑</button>
            <button type="button" class="slash-mini-btn is-danger" data-slash-del="${escapeHtml(it.id)}">删</button>
          </div>`}
        </div>`).join('')
      : '<div class="slash-empty">没有匹配的 `/` 快捷指令，可点右上角自定义新增。</div>';

    popoverEl.innerHTML = `<div class="slash-head">
      <strong>办公快捷指令</strong>
      <div class="slash-head-acts">
        <button type="button" class="slash-mini-btn" data-slash-add>＋ 自定义</button>
        <button type="button" class="slash-mini-btn" data-slash-close>×</button>
      </div>
    </div>
    <div class="slash-list">${rowsHtml}</div>`;
    popoverEl.hidden = false;
  };

  const refresh = () => {
    if (composing || editing) return;
    if (!isOfficeMode?.()) {
      if (!popoverEl.hidden) hide();
      return;
    }
    const match = extractSlashQueryAtCursor(inputEl.value, inputEl.selectionStart);
    if (!match && !manualOpen) {
      if (!popoverEl.hidden) hide();
      return;
    }
    activeMatch = match;
    items = filterSlashCommands(readAll(), match ? match.query : '');
    activeIdx = Math.min(activeIdx, Math.max(0, items.length - 1));
    renderList();
  };

  const openMenu = () => {
    editing = null;
    manualOpen = true;
    activeMatch = extractSlashQueryAtCursor(inputEl.value, inputEl.selectionStart);
    items = filterSlashCommands(readAll(), activeMatch ? activeMatch.query : '');
    activeIdx = 0;
    renderList();
  };

  const toggleMenu = () => {
    if (!popoverEl.hidden) hide();
    else openMenu();
  };

  inputEl.addEventListener?.('compositionstart', () => { composing = true; });
  inputEl.addEventListener?.('compositionend', () => { composing = false; refresh(); });
  inputEl.addEventListener?.('input', () => {
    if (manualOpen && !String(inputEl.value || '').includes('/')) manualOpen = false;
    refresh();
  });
  inputEl.addEventListener?.('click', refresh);
  inputEl.addEventListener?.('keyup', e => {
    if (['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(e.key)) return;
    refresh();
  });

  popoverEl.onmousedown = e => {
    if (!e.target?.closest?.('input,textarea')) e.preventDefault?.();
  };

  popoverEl.onclick = e => {
    const closeBtn = e.target?.closest?.('[data-slash-close]');
    if (closeBtn) { hide(); return; }
    const cancelBtn = e.target?.closest?.('[data-slash-cancel]');
    if (cancelBtn) { editing = null; openMenu(); return; }
    const addBtn = e.target?.closest?.('[data-slash-add]');
    if (addBtn) { editing = { id: '', command: '/', label: '', hint: '', prompt: '' }; renderEditor(); return; }
    const saveBtn = e.target?.closest?.('[data-slash-save]');
    if (saveBtn) {
      const cmd = popoverEl.querySelector('[data-slash-field="command"]')?.value || '';
      const label = popoverEl.querySelector('[data-slash-field="label"]')?.value || '';
      const prompt = popoverEl.querySelector('[data-slash-field="prompt"]')?.value || '';
      try {
        const saved = saveCustomSlashCommand({ id: editing?.id || '', command: cmd, label, prompt }, storage);
        editing = null;
        showToast?.(`已保存快捷指令 ${saved.command}`);
        openMenu();
      } catch (err) {
        showToast?.(err?.message || '保存失败');
      }
      return;
    }
    const editBtn = e.target?.closest?.('[data-slash-edit]');
    if (editBtn) {
      const found = readAll().find(x => x.id === editBtn.dataset.slashEdit && !x.builtin);
      if (found) { editing = { ...found }; renderEditor(); }
      return;
    }
    const delBtn = e.target?.closest?.('[data-slash-del]');
    if (delBtn) {
      if (deleteCustomSlashCommand(delBtn.dataset.slashDel, storage)) {
        showToast?.('已删除自定义指令');
        openMenu();
      }
      return;
    }
    const pickBtn = e.target?.closest?.('[data-slash-pick]');
    if (pickBtn) {
      applyCommand(items[Number(pickBtn.dataset.slashPick)]);
    }
  };

  const handleKeyDown = e => {
    if (popoverEl.hidden || editing || !items.length || e.isComposing) return false;
    if (e.key === 'ArrowDown') { e.preventDefault?.(); activeIdx = (activeIdx + 1) % items.length; renderList(); return true; }
    if (e.key === 'ArrowUp') { e.preventDefault?.(); activeIdx = (activeIdx - 1 + items.length) % items.length; renderList(); return true; }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault?.(); applyCommand(items[activeIdx]); return true; }
    if (e.key === 'Escape') { e.preventDefault?.(); hide(); return true; }
    return false;
  };

  return {
    hide,
    openMenu,
    toggleMenu,
    refresh,
    isOpen: () => !popoverEl.hidden,
    handleKeyDown
  };
}
