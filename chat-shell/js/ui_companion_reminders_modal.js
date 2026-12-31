/* Companion-tone light reminders modal (self-contained, 100% isolated from office todos, zero localStorage/fetch). */

import { escapeHtml } from './markdown.js';
import {
  formatTaskDueLabel,
  isNativeAssistantTasksAvailable,
  onAssistantTasksChanged
} from './assistant_task_client.js';
import { listCompanionCharacters } from './companion_hub_service.js';
import {
  QUICK_REMINDER_CHIPS,
  buildCompanionToneCopy,
  createCompanionReminder,
  deleteCompanionReminder,
  listCompanionReminders,
  resolveQuickReminderDueMs,
  toggleCompanionReminderStatus
} from './companion_reminders_service.js';

function renderReminderItemHtml(item) {
  const id = escapeHtml(item.id);
  const done = item.status === 'done';
  const who = item.characterName || '伴侣';
  return `<article class="chub-rem-card${done ? ' is-done' : ''}" data-crem-id="${id}">
    <div class="chub-rem-row">
      <button type="button" class="qtask-check-btn" data-crem-toggle="${id}" aria-pressed="${done ? 'true' : 'false'}" aria-label="${done ? '恢复提醒' : '标记完成'}">${done ? '✓' : ''}</button>
      <div class="qtask-item-main">
        <div class="qtask-item-head">
          <span class="chub-badge is-pin">${escapeHtml(who)}</span>
          <strong class="qtask-item-title">${escapeHtml(item.title)}</strong>
          ${item.overdue ? '<span class="qtask-overdue-badge">已过时</span>' : ''}
        </div>
        <div class="qtask-item-meta">${escapeHtml(formatTaskDueLabel(item.dueAtMs, item.repeatRule))}</div>
        ${item.notes ? `<div class="qtask-item-notes">${escapeHtml(item.notes)}</div>` : ''}
        <div class="qtask-item-actions">
          <button type="button" class="btn btn-danger qtask-mini-btn" data-crem-del="${id}">删除</button>
        </div>
      </div>
    </div>
  </article>`;
}

export function openCompanionRemindersModal(modal, {
  getStore,
  getActiveConv,
  getCharacter,
  showToast,
  clientOpts
} = {}) {
  if (!modal) return;
  const initConv = getActiveConv?.();
  if (initConv?.mode === 'assistant') {
    showToast?.('办公模式请使用「计划与备忘录」，伴侣轻提醒仅在伴侣私聊可用。');
    return;
  }
  const initChar = getCharacter?.();
  let scopeMode = initChar && initChar.mode !== 'assistant' ? 'current' : 'all';
  let statusTab = 'pending';
  let activeChip = 'plus30m';
  let draftTitle = '';
  let customDueText = '';
  let usePersonaTone = true;
  let reminders = [];
  let loading = true;
  let closed = false;
  let statusNote = '';

  const getCompanions = () => listCompanionCharacters(getStore?.());
  const getTargetChar = () => {
    const ch = getCharacter?.();
    if (ch && ch.mode !== 'assistant' && !ch.isBuiltinAssistant) return ch;
    return getCompanions()[0] || null;
  };

  const unsubscribe = onAssistantTasksChanged(() => {
    if (!closed && !modal.hidden) void reload();
  });
  const closeModal = () => {
    closed = true;
    unsubscribe();
    modal.hidden = true;
  };

  const reload = async () => {
    loading = true;
    render();
    try {
      const target = getTargetChar();
      const charId = scopeMode === 'current' && target ? target.id : '';
      const res = await listCompanionReminders({ characterId: charId, status: statusTab }, clientOpts);
      reminders = Array.isArray(res.tasks) ? res.tasks : [];
    } catch (err) {
      showToast?.(`读取伴侣轻提醒失败：${err?.message || err}`);
    } finally {
      loading = false;
      if (!closed) render();
    }
  };

  const updatePreview = () => {
    const box = modal.querySelector('#crem-tone-preview');
    if (!box) return;
    const chName = getTargetChar()?.name || '伴侣';
    const preview = buildCompanionToneCopy(chName, draftTitle || '睡前喝杯温水', usePersonaTone);
    box.textContent = `通知口吻预览：${chName} · ${preview}`;
  };

  const render = () => {
    const target = getTargetChar();
    const charName = target?.name || '伴侣';
    const nativeReady = isNativeAssistantTasksAvailable();
    const chipsHtml = QUICK_REMINDER_CHIPS.map(c => (
      `<button type="button" class="chub-rem-chip${activeChip === c.id ? ' is-active' : ''}" data-crem-chip="${c.id}">${escapeHtml(c.label)}</button>`
    )).join('');
    const listHtml = loading
      ? '<p class="hint-text qtask-empty">正在读取伴侣轻提醒…</p>'
      : (reminders.length
        ? reminders.map(renderReminderItemHtml).join('')
        : `<p class="hint-text qtask-empty">${statusTab === 'done' ? '暂无已完成的轻提醒。' : '还没有伴侣轻提醒，点上方快捷时间即可创建一个。'}</p>`);

    modal.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="伴侣轻提醒">
      <div class="sheet-head">
        <div>
          <h2>伴侣轻提醒 · ${escapeHtml(charName)}</h2>
          <div class="hint-text">${nativeReady ? '本机定时通知就绪 · 点击通知直达该伴侣私聊' : '本地离线保存 · 与办公待办 100% 物理隔离'}</div>
        </div>
        <button type="button" class="btn" data-crem-close>完成</button>
      </div>
      <div class="sheet-body">
        ${statusNote ? `<div class="status-banner">${escapeHtml(statusNote)}</div>` : ''}
        <section class="card-section">
          <form id="crem-form" class="qtask-form">
            <label class="field-label">想让 ${escapeHtml(charName)} 提醒你什么？
              <input id="crem-title" class="chub-input" type="text" maxlength="160" required placeholder="例如：睡前喝杯温水 / 明天记得带伞" value="${escapeHtml(draftTitle)}">
            </label>
            <div class="chub-rem-chips">${chipsHtml}</div>
            ${activeChip === 'custom'
              ? `<label class="field-label">自定义时间（支持 明天 18:30 / +45m / 2026-12-31 21:00）
                  <input id="crem-custom-due" class="chub-input" type="text" placeholder="明天 09:00 或 +45m" value="${escapeHtml(customDueText)}">
                </label>`
              : ''}
            <label class="switch-row">
              <span>套用 ${escapeHtml(charName)} 的温柔伴侣口吻模板</span>
              <input id="crem-tone-toggle" class="ui-switch" type="checkbox"${usePersonaTone ? ' checked' : ''}>
            </label>
            <div id="crem-tone-preview" class="chub-rem-preview"></div>
            <div class="row-inline">
              <button type="submit" class="btn btn-primary" id="btn-crem-create">设好轻提醒</button>
            </div>
          </form>
        </section>
        <div class="row-inline" style="justify-content:space-between;flex-wrap:wrap">
          <div class="qtask-tabs">
            <button type="button" class="tool-pill${statusTab === 'pending' ? ' is-active' : ''}" data-crem-status="pending">待提醒</button>
            <button type="button" class="tool-pill${statusTab === 'done' ? ' is-active' : ''}" data-crem-status="done">已完成</button>
          </div>
          <div class="qtask-tabs">
            <button type="button" class="qtask-chip${scopeMode === 'current' ? ' is-active' : ''}" data-crem-scope="current">仅 ${escapeHtml(charName)}</button>
            <button type="button" class="qtask-chip${scopeMode === 'all' ? ' is-active' : ''}" data-crem-scope="all">全部伴侣</button>
          </div>
        </div>
        <div class="chub-rem-list">${listHtml}</div>
      </div>
    </div>`;

    updatePreview();
    const titleIn = modal.querySelector('#crem-title');
    if (titleIn) titleIn.oninput = e => { draftTitle = e.target.value; updatePreview(); };
    const customIn = modal.querySelector('#crem-custom-due');
    if (customIn) customIn.oninput = e => { customDueText = e.target.value; };
    const toneChk = modal.querySelector('#crem-tone-toggle');
    if (toneChk) toneChk.onchange = e => { usePersonaTone = e.target.checked; updatePreview(); };
    const form = modal.querySelector('#crem-form');
    const submitBtn = modal.querySelector('#btn-crem-create');
    if (form && submitBtn) {
      form.onsubmit = async e => {
        e.preventDefault();
        const ch = getTargetChar();
        if (!ch) { showToast?.('未识别到当前伴侣角色'); return; }
        const dueAtMs = resolveQuickReminderDueMs(activeChip, customDueText);
        if (dueAtMs === null) {
          showToast?.('自定义时间格式无法识别，请输入如「明天 09:00」或「+45m」');
          return;
        }
        submitBtn.disabled = true;
        try {
          const conv = getActiveConv?.();
          const res = await createCompanionReminder({
            title: draftTitle,
            dueAtMs,
            character: ch,
            sessionId: String(conv?.id || ''),
            usePersonaTone
          }, clientOpts);
          draftTitle = '';
          customDueText = '';
          statusNote = res.notificationScheduled
            ? `${ch.name} 已记下这条轻提醒，到时候会来叫你。`
            : (res.permissionNote || `${ch.name} 已记下这条轻提醒。`);
          await reload();
        } catch (err) {
          showToast?.(`创建失败：${err?.message || err}`);
        } finally {
          submitBtn.disabled = false;
        }
      };
    }
  };

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-crem-close]')) { closeModal(); return; }
    const chip = e.target.closest?.('[data-crem-chip]');
    if (chip) { activeChip = chip.dataset.cremChip; render(); return; }
    const stBtn = e.target.closest?.('[data-crem-status]');
    if (stBtn) { statusTab = stBtn.dataset.cremStatus; void reload(); return; }
    const scBtn = e.target.closest?.('[data-crem-scope]');
    if (scBtn) { scopeMode = scBtn.dataset.cremScope; void reload(); return; }
    const tog = e.target.closest?.('[data-crem-toggle]');
    if (tog) {
      const cur = reminders.find(r => r.id === tog.dataset.cremToggle);
      if (cur) {
        void toggleCompanionReminderStatus(cur, clientOpts)
          .then(() => reload())
          .catch(err => showToast?.(`操作失败：${err?.message || err}`));
      }
      return;
    }
    const del = e.target.closest?.('[data-crem-del]');
    if (del) {
      void deleteCompanionReminder(del.dataset.cremDel, clientOpts)
        .then(() => { statusNote = '已删除该伴侣轻提醒。'; return reload(); })
        .catch(err => showToast?.(`删除失败：${err?.message || err}`));
    }
  };

  modal.hidden = false;
  void reload();
}
