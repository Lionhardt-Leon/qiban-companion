/* Assistant Tasks / Reminders / Memos drawer & inline bubble confirmation card (zero direct I/O). */

import { escapeHtml } from './markdown.js';
import {
  createAssistantTask,
  deleteAssistantTask,
  formatTaskDueLabel,
  isNativeAssistantTasksAvailable,
  listAssistantTasks,
  onAssistantTasksChanged,
  syncAssistantTaskCalendar,
  updateAssistantTask
} from './assistant_task_client.js';
import { parseDueInputToMs } from './assistant_task_tools.js';

const KIND_LABELS = Object.freeze({ reminder: '提醒', plan: '计划', memo: '备忘' });
const KIND_CHIPS = Object.freeze([['all', '全部'], ['reminder', '提醒'], ['plan', '计划'], ['memo', '备忘']]);
const REPEAT_OPTS = Object.freeze([['none', '不重复'], ['daily', '每天'], ['weekly', '每周'], ['monthly', '每月']]);

function formatDueForInput(ms) {
  const d = ms ? new Date(ms) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const renderOpts = (entries, selected) => entries
  .map(([v, l]) => `<option value="${v}"${selected === v ? ' selected' : ''}>${l}</option>`).join('');

function mkEl(tag, className, text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function renderTaskItemHtml(t, allowJump) {
  const tid = escapeHtml(t.id);
  const done = t.status === 'done';
  const jumpBtn = t.sessionId && allowJump
    ? `<button type="button" class="btn qtask-mini-btn" data-qtask-jump="${escapeHtml(t.sessionId)}">原会话</button>`
    : '';
  return `<div class="qtask-item${done ? ' is-done' : ''}${t.overdue ? ' is-overdue' : ''}">
    <button type="button" class="qtask-check-btn" data-qtask-toggle="${tid}" aria-pressed="${done ? 'true' : 'false'}" aria-label="${done ? '恢复待办' : '勾选完成'}">${done ? '✓' : ''}</button>
    <div class="qtask-item-main">
      <div class="qtask-item-head"><span class="qtask-kind-pill is-${escapeHtml(t.kind)}">${escapeHtml(KIND_LABELS[t.kind] || '提醒')}</span><strong class="qtask-item-title">${escapeHtml(t.title)}</strong>${t.overdue ? '<span class="qtask-overdue-badge">已逾期</span>' : ''}${t.calendarSynced ? '<span class="qtask-synced-badge">已同步日历</span>' : ''}</div>
      <div class="qtask-item-meta">${escapeHtml(formatTaskDueLabel(t.dueAtMs, t.repeatRule))}</div>
      ${t.notes ? `<div class="qtask-item-notes">${escapeHtml(t.notes)}</div>` : ''}
      <div class="qtask-item-actions"><button type="button" class="btn qtask-mini-btn" data-qtask-edit="${tid}">编辑</button><button type="button" class="btn qtask-mini-btn" data-qtask-sync="${tid}">写入系统日历</button>${jumpBtn}<button type="button" class="btn btn-danger qtask-mini-btn" data-qtask-del="${tid}">删除</button></div>
    </div></div>`;
}

function renderTaskFormHtml(ed) {
  const syncSwitch = isNativeAssistantTasksAvailable()
    ? '<label class="switch-row"><span>保存时同步写入系统日历 / 提醒事项</span><input id="qtask-sync-os" class="ui-switch" type="checkbox"></label>'
    : '';
  return `<section class="card-section qtask-form-card"><h3>${ed ? '编辑任务' : '新建计划 / 提醒 / 备忘'}</h3>
    <form id="qtask-form" class="qtask-form">
      <label class="field-label">标题<input id="qtask-title" type="text" maxlength="200" required placeholder="例如：每周五下午5点清点账目" value="${escapeHtml(ed?.title || '')}"></label>
      <div class="qtask-form-row">
        <label class="field-label">类型<select id="qtask-kind">${renderOpts(KIND_CHIPS.slice(1), ed?.kind || 'reminder')}</select></label>
        <label class="field-label">重复周期<select id="qtask-repeat">${renderOpts(REPEAT_OPTS, ed?.repeatRule || 'none')}</select></label>
      </div>
      <label class="field-label">到期时间（留空无截止；支持 明天 09:00 / 每周五 17:00 / +30m）<input id="qtask-due" type="text" placeholder="2026-12-30 09:00 或 明天 09:00" value="${escapeHtml(formatDueForInput(ed?.dueAtMs))}"></label>
      <label class="field-label">备注<textarea id="qtask-notes" rows="2" placeholder="可选补充详情"></textarea></label>
      ${syncSwitch}
      <div class="row-inline"><button type="submit" class="btn btn-primary" id="btn-qtask-submit">${ed ? '保存修改' : '添加任务'}</button><button type="button" class="btn" id="btn-qtask-cancel">取消</button></div>
    </form></section>`;
}

export function buildInlineTaskCardEl(task, { onOpenPanel, showToast, clientOpts } = {}) {
  if (!task || !task.id || typeof document === 'undefined') return null;
  let current = { ...task };
  const card = mkEl('div', '');
  const checkBtn = mkEl('button', 'qtask-check-btn');
  checkBtn.type = 'button';

  const syncVisual = () => {
    const done = current.status === 'done';
    const overdue = !done && current.dueAtMs !== null && current.dueAtMs < Date.now();
    card.className = `qiban-task-inline-card${done ? ' is-done' : ''}${overdue ? ' is-overdue' : ''}`;
    card.dataset.taskId = current.id;
    checkBtn.setAttribute('aria-pressed', done ? 'true' : 'false');
    checkBtn.setAttribute('aria-label', done ? '标记为未完成' : '标记为已完成');
    checkBtn.textContent = done ? '✓' : '';
  };
  syncVisual();

  const body = mkEl('div', 'qtask-inline-body');
  const titleRow = mkEl('div', 'qtask-inline-title-row');
  titleRow.append(
    mkEl('span', `qtask-kind-pill is-${current.kind || 'reminder'}`, KIND_LABELS[current.kind] || '提醒'),
    mkEl('span', 'qtask-inline-title', current.title || '')
  );
  body.append(titleRow, mkEl('div', 'qtask-inline-meta', formatTaskDueLabel(current.dueAtMs, current.repeatRule)));

  const openBtn = mkEl('button', 'qtask-open-btn', '清单');
  openBtn.type = 'button';
  openBtn.onclick = () => onOpenPanel?.(current);
  checkBtn.onclick = async () => {
    const nextStatus = current.status === 'done' ? 'pending' : 'done';
    checkBtn.disabled = true;
    try {
      const res = await updateAssistantTask({ id: current.id, status: nextStatus, domain: 'office' }, clientOpts);
      current = res.task || { ...current, status: nextStatus };
      syncVisual();
      showToast?.(nextStatus === 'done' ? '已完成该项任务' : '已恢复为待办');
    } catch (err) {
      showToast?.(`更新失败：${err?.message || err}`);
    } finally {
      checkBtn.disabled = false;
    }
  };
  card.append(checkBtn, body, openBtn);
  return card;
}

export function openAssistantTasksModal(container, { getActiveConv, onJumpSession, showToast, clientOpts } = {}) {
  if (!container) return;
  let tab = 'pending';
  let kindFilter = 'all';
  let formOpen = false;
  let editingId = '';
  let tasks = [];
  let overdueCount = 0;
  let loading = true;
  let closed = false;

  const unsubscribe = onAssistantTasksChanged(() => {
    if (!closed && !container.hidden) void reload();
  });
  const closeSheet = () => {
    closed = true;
    unsubscribe();
    container.hidden = true;
  };

  const reload = async () => {
    loading = true;
    render();
    try {
      const res = await listAssistantTasks({ status: tab, kind: kindFilter }, clientOpts);
      tasks = res.tasks || [];
      overdueCount = res.overdueCount || 0;
    } catch (err) {
      showToast?.(`加载任务清单失败：${err?.message || err}`);
    } finally {
      loading = false;
      if (!closed) render();
    }
  };

  const runAction = async (work, errPrefix) => {
    try {
      const msg = await work();
      if (msg) showToast?.(msg);
      await reload();
    } catch (err) {
      showToast?.(`${errPrefix}：${err?.message || err}`);
    }
  };

  const render = () => {
    const editing = editingId ? tasks.find(t => t.id === editingId) || null : null;
    const modeLabel = isNativeAssistantTasksAvailable() ? '原生定时通知已就绪' : '浏览器本地离线清单';
    const emptyMsg = tab === 'done' ? '还没有已完成的任务。' : '当前没有待办任务，可点「＋ 新建」或在对话里直接说「提醒我…」。';
    const listHtml = loading
      ? '<p class="hint-text qtask-empty">正在读取本地清单…</p>'
      : (tasks.length ? tasks.map(t => renderTaskItemHtml(t, Boolean(onJumpSession))).join('') : `<p class="hint-text qtask-empty">${emptyMsg}</p>`);
    container.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="计划与提醒清单">
      <div class="sheet-head"><div><h2>计划与提醒</h2><div class="hint-text">${modeLabel}</div></div>
        <div class="row-inline"><button type="button" class="btn btn-primary" id="btn-qtask-new">＋ 新建</button><button type="button" class="btn" data-close-qtasks>完成</button></div>
      </div>
      <div class="sheet-body">
        <div class="qtask-tabs"><button type="button" class="tool-pill${tab === 'pending' ? ' is-active' : ''}" data-qtask-tab="pending">待办${overdueCount > 0 ? ` · 逾期 ${overdueCount}` : ''}</button><button type="button" class="tool-pill${tab === 'done' ? ' is-active' : ''}" data-qtask-tab="done">已完成</button></div>
        <div class="qtask-chips">${KIND_CHIPS.map(([v, l]) => `<button type="button" class="qtask-chip${kindFilter === v ? ' is-active' : ''}" data-qtask-kind="${v}">${l}</button>`).join('')}</div>
        ${formOpen || editingId ? renderTaskFormHtml(editing) : ''}
        <section class="card-section"><div class="qtask-list">${listHtml}</div></section>
      </div></div>`;

    const q = sel => container.querySelector(sel);
    const bindAll = (sel, fn) => {
      container.querySelectorAll(sel).forEach(el => {
        el.onclick = () => fn(el);
      });
    };
    if (q('#qtask-notes') && editing) q('#qtask-notes').value = editing.notes || '';
    q('[data-close-qtasks]').onclick = closeSheet;
    q('#btn-qtask-new').onclick = () => {
      editingId = '';
      formOpen = !formOpen;
      render();
    };
    if (q('#btn-qtask-cancel')) {
      q('#btn-qtask-cancel').onclick = () => {
        editingId = '';
        formOpen = false;
        render();
      };
    }

    const form = q('#qtask-form');
    const submitBtn = q('#btn-qtask-submit');
    if (form && submitBtn) {
      form.onsubmit = async e => {
        e.preventDefault();
        const dueRaw = q('#qtask-due')?.value?.trim() || '';
        const parsedDue = dueRaw ? parseDueInputToMs(dueRaw) : null;
        if (dueRaw && parsedDue === null) {
          showToast?.('时间格式无法识别，请输入如「明天 09:00」或「2026-12-30 17:00」');
          return;
        }
        submitBtn.disabled = true;
        await runAction(async () => {
          const payload = {
            title: q('#qtask-title')?.value?.trim() || '',
            kind: q('#qtask-kind')?.value || 'reminder',
            repeatRule: q('#qtask-repeat')?.value || 'none',
            notes: q('#qtask-notes')?.value || '',
            dueAtMs: parsedDue,
            syncToCalendar: Boolean(q('#qtask-sync-os')?.checked)
          };
          let msg = '任务已更新';
          if (editingId) {
            await updateAssistantTask({ ...payload, id: editingId, domain: 'office', clearDueAt: !dueRaw }, clientOpts);
          } else {
            const conv = getActiveConv?.();
            const res = await createAssistantTask({ ...payload, sessionId: String(conv?.qibanSessionId || conv?.id || '') }, clientOpts);
            msg = res.permissionNote || '任务已创建';
          }
          editingId = '';
          formOpen = false;
          return msg;
        }, '保存失败');
        submitBtn.disabled = false;
      };
    }

    bindAll('[data-qtask-tab]', btn => {
      tab = btn.dataset.qtaskTab;
      void reload();
    });
    bindAll('[data-qtask-kind]', btn => {
      kindFilter = btn.dataset.qtaskKind;
      void reload();
    });
    bindAll('[data-qtask-edit]', btn => {
      editingId = btn.dataset.qtaskEdit;
      formOpen = true;
      render();
    });
    bindAll('[data-qtask-jump]', btn => {
      const sid = btn.dataset.qtaskJump;
      closeSheet();
      onJumpSession?.(sid);
    });
    bindAll('[data-qtask-toggle]', btn => {
      const cur = tasks.find(t => t.id === btn.dataset.qtaskToggle);
      if (!cur) return;
      const next = cur.status === 'done' ? 'pending' : 'done';
      void runAction(async () => {
        await updateAssistantTask({ id: cur.id, status: next, domain: 'office' }, clientOpts);
        return next === 'done' ? '已完成任务' : '已恢复待办';
      }, '操作失败');
    });
    bindAll('[data-qtask-sync]', btn => {
      const cur = tasks.find(t => t.id === btn.dataset.qtaskSync);
      if (!cur) return;
      void runAction(async () => {
        const res = await syncAssistantTaskCalendar(cur.id, cur.kind === 'plan' ? 'event' : 'reminder', clientOpts);
        return res.synced ? '已写入系统日历 / 提醒事项' : (res.reason || '未能写入系统日历');
      }, '同步失败');
    });
    bindAll('[data-qtask-del]', btn => {
      void runAction(async () => {
        await deleteAssistantTask(btn.dataset.qtaskDel, { ...clientOpts, domain: 'office' });
        return '已删除任务';
      }, '删除失败');
    });
  };
  container.onclick = e => { if (e.target === container) closeSheet(); };
  container.hidden = false;
  void reload();
}
