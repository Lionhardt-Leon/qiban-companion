/* ChatGPT-style Assistant Whitebox Core Memory sheet & inline recall source capsules (zero direct fetch/storage). */

import { escapeHtml } from './markdown.js';
import {
  ASSISTANT_MEMORY_CATEGORIES,
  ASSISTANT_MEMORY_MAX_CHARS,
  clearAssistantCoreMemory,
  countMemoryChars,
  deleteAssistantCoreMemory,
  listAssistantCoreMemory,
  saveAssistantCoreMemory
} from './assistant_memory_client.js';

const CAT_LABELS = new Map(ASSISTANT_MEMORY_CATEGORIES.map(c => [c.id, c.label]));

function fmtDate(ms) {
  const d = new Date(Number(ms));
  if (!Number.isFinite(Number(ms)) || Number(ms) <= 0 || Number.isNaN(d.getTime())) return '';
  const p = v => String(v).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const catOptionsHtml = selected => ASSISTANT_MEMORY_CATEGORIES
  .map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${escapeHtml(c.label)}</option>`)
  .join('');

function renderListHtml(items, editingId) {
  if (!items.length) {
    return '<div class="am-empty">尚未保存任何助理长期记忆。你可以手动添加工作习惯，或在对话中直接让助手记住你的偏好。</div>';
  }
  return items.map(it => {
    const id = escapeHtml(it.id);
    const chars = countMemoryChars(it.content);
    const catLabel = CAT_LABELS.get(it.category) || '其他要点';
    if (editingId === it.id) {
      return `<article class="am-card is-editing" data-am-item="${id}">
        <div class="am-edit-box">
          <div class="am-form-row">
            <select class="am-select" data-am-edit-cat="${id}">${catOptionsHtml(it.category)}</select>
            <span class="am-meta-text">${chars} 字</span>
          </div>
          <textarea class="am-textarea" rows="3" maxlength="500" data-am-edit-input="${id}">${escapeHtml(it.content)}</textarea>
          <div class="am-card-actions">
            <button type="button" class="btn btn-primary" data-am-save-edit="${id}">保存修改</button>
            <button type="button" class="btn" data-am-cancel-edit="${id}">取消</button>
          </div>
        </div>
      </article>`;
    }
    return `<article class="am-card" data-am-item="${id}">
      <div class="am-card-head">
        <div class="am-card-meta">
          <span class="am-cat-pill">${escapeHtml(catLabel)}</span>
          <span class="am-meta-text">${chars} 字${it.updatedAtMs ? ` · ${escapeHtml(fmtDate(it.updatedAtMs))}` : ''}</span>
        </div>
        <div class="am-card-actions">
          <button type="button" class="btn am-mini-btn" data-am-edit="${id}">编辑</button>
          <button type="button" class="btn btn-danger am-mini-btn" data-am-del="${id}">删除</button>
        </div>
      </div>
      <p class="am-card-body">${escapeHtml(it.content)}</p>
    </article>`;
  }).join('');
}

export function openAssistantMemoryModal(container, { showToast, onUpdated } = {}) {
  if (!container) return;
  let items = [];
  let totalChars = 0;
  let maxChars = ASSISTANT_MEMORY_MAX_CHARS;
  let editingId = '';
  let clearArmed = false;
  let busy = false;
  let draftCategory = 'preference';
  let draftContent = '';
  let statusBanner = '';

  const reload = async notifyPayload => {
    const res = await listAssistantCoreMemory();
    items = Array.isArray(res?.items) ? res.items : [];
    totalChars = Number(res?.totalChars) || items.reduce((s, it) => s + countMemoryChars(it.content), 0);
    maxChars = Number(res?.maxChars) || ASSISTANT_MEMORY_MAX_CHARS;
    if (notifyPayload !== undefined) onUpdated?.(res);
  };

  const runAction = async fn => {
    busy = true;
    clearArmed = false;
    render();
    try {
      await fn();
    } catch (err) {
      statusBanner = String(err?.message || '操作失败，请重试');
      showToast?.(statusBanner);
    } finally {
      busy = false;
      render();
    }
  };

  const render = () => {
    const pct = Math.min(100, Math.round((totalChars / Math.max(1, maxChars)) * 100));
    const meterTone = pct >= 100 ? 'is-full' : (pct >= 80 ? 'is-warn' : '');
    const draftLen = countMemoryChars(draftContent.trim());
    container.innerHTML = `<div class="sheet-panel am-sheet" role="dialog" aria-label="助理长期记忆">
      <div class="sheet-head">
        <div class="am-head-title">
          <strong>助理长期记忆</strong>
          <span class="am-isolation-badge">仅办公助手生效 · 与伴侣/RPG记忆物理隔离</span>
        </div>
        <button type="button" class="btn" data-close ${busy ? 'disabled' : ''}>完成</button>
      </div>
      <div class="sheet-body am-body">
        <section class="am-meter-card">
          <div class="am-meter-head">
            <span class="am-meter-label">白盒核心记忆容量</span>
            <strong class="am-meter-count ${meterTone}">${totalChars} / ${maxChars} 字</strong>
          </div>
          <div class="am-meter-track"><div class="am-meter-fill ${meterTone}" style="width:${pct}%"></div></div>
          <p class="am-meter-hint">新开办公对话时自动注入系统前缀；当前会话内修改不会破坏上下文缓存。</p>
        </section>
        ${statusBanner ? `<div class="am-status-banner">${escapeHtml(statusBanner)}</div>` : ''}
        <form id="am-add-form" class="am-form">
          <div class="am-form-row">
            <select id="am-cat-select" class="am-select" aria-label="记忆分类">${catOptionsHtml(draftCategory)}</select>
            <span class="am-meta-text" id="am-draft-count">待写入 ${draftLen} 字</span>
          </div>
          <textarea id="am-content-input" class="am-textarea" rows="2" maxlength="500" placeholder="例如：我是前端工程师，回答优先给结论与可运行代码示例…">${escapeHtml(draftContent)}</textarea>
          <div class="am-form-actions">
            <button type="submit" id="am-add-submit" class="btn btn-primary" ${busy ? 'disabled' : ''}>＋ 写入记忆</button>
          </div>
        </form>
        <div id="am-items-list" class="am-list">${renderListHtml(items, editingId)}</div>
        <div class="am-footer">
          <span class="am-meta-text">共 ${items.length} 条记录</span>
          <button type="button" class="btn btn-danger am-clear-btn ${clearArmed ? 'is-armed' : ''}" data-am-clear ${(!items.length || busy) ? 'disabled' : ''}>${clearArmed ? '再次点击确认清空全部' : '清空全部记忆'}</button>
        </div>
      </div>
    </div>`;

    const form = container.querySelector('#am-add-form');
    const catEl = container.querySelector('#am-cat-select');
    const inputEl = container.querySelector('#am-content-input');
    const countEl = container.querySelector('#am-draft-count');
    const submitBtn = container.querySelector('#am-add-submit');
    if (catEl) catEl.onchange = e => { draftCategory = e.target.value; };
    if (inputEl) {
      inputEl.oninput = e => {
        draftContent = e.target.value;
        if (countEl) countEl.textContent = `待写入 ${countMemoryChars(draftContent.trim())} 字`;
      };
    }
    if (form && submitBtn) {
      form.onsubmit = async e => {
        e.preventDefault();
        if (busy) return;
        const text = String(inputEl?.value || '').trim();
        if (!text) {
          showToast?.('请输入要记住的内容');
          return;
        }
        statusBanner = '';
        await runAction(async () => {
          const res = await saveAssistantCoreMemory({ category: draftCategory, content: text });
          if (!res?.ok) {
            statusBanner = res?.error || '保存失败';
            showToast?.(statusBanner);
          } else {
            draftContent = '';
            statusBanner = res.duplicate ? '该要点已存在，无需重复添加。' : '已写入助理长期记忆。';
            await reload(res);
          }
        });
      };
    }
  };

  container.onclick = async e => {
    if (busy) return;
    if (e.target === container || e.target.closest?.('[data-close]')) {
      container.hidden = true;
      return;
    }
    const editBtn = e.target.closest?.('[data-am-edit]');
    if (editBtn) {
      editingId = editBtn.dataset.amEdit || '';
      clearArmed = false;
      render();
      return;
    }
    if (e.target.closest?.('[data-am-cancel-edit]')) {
      editingId = '';
      render();
      return;
    }
    const saveEditBtn = e.target.closest?.('[data-am-save-edit]');
    if (saveEditBtn) {
      const id = saveEditBtn.dataset.amSaveEdit || '';
      const card = container.querySelector(`[data-am-item="${id}"]`);
      const nextText = String(card?.querySelector(`[data-am-edit-input="${id}"]`)?.value || '').trim();
      const nextCat = String(card?.querySelector(`[data-am-edit-cat="${id}"]`)?.value || 'other');
      if (!nextText) {
        showToast?.('内容不能为空');
        return;
      }
      await runAction(async () => {
        const res = await saveAssistantCoreMemory({ id, category: nextCat, content: nextText });
        if (!res?.ok) {
          statusBanner = res?.error || '更新失败';
          showToast?.(statusBanner);
        } else {
          editingId = '';
          statusBanner = '记忆条目已更新。';
          await reload(res);
        }
      });
      return;
    }
    const delBtn = e.target.closest?.('[data-am-del]');
    if (delBtn) {
      const id = delBtn.dataset.amDel || '';
      await runAction(async () => {
        const res = await deleteAssistantCoreMemory(id);
        if (!res?.ok) {
          statusBanner = res?.error || '删除失败，请重试';
          showToast?.(statusBanner);
          return;
        }
        if (editingId === id) editingId = '';
        statusBanner = res?.deleted ? '已删除该条记忆。' : '';
        await reload(res);
      });
      return;
    }
    if (e.target.closest?.('[data-am-clear]')) {
      if (!clearArmed) {
        clearArmed = true;
        render();
        return;
      }
      await runAction(async () => {
        const res = await clearAssistantCoreMemory();
        if (!res?.ok) {
          statusBanner = res?.error || '清空失败，请重试';
          showToast?.(statusBanner);
          return;
        }
        editingId = '';
        statusBanner = `已清空 ${res?.cleared || 0} 条助理记忆。`;
        await reload(res);
      });
    }
  };

  container.hidden = false;
  render();
  void reload().then(() => render());
}

export function buildRecallCapsulesEl(toolCalls = [], { onJumpSession, doc = globalThis.document } = {}) {
  if (!doc || !Array.isArray(toolCalls) || !toolCalls.length) return null;
  const refs = [];
  const seen = new Set();
  for (const tc of toolCalls) {
    const list = Array.isArray(tc?.recallRefs)
      ? tc.recallRefs
      : (Array.isArray(tc?.result?.recallRefs) ? tc.result.recallRefs : []);
    for (const ref of list) {
      const sid = String(ref?.sessionId || '').trim();
      if (!sid || seen.has(sid)) continue;
      seen.add(sid);
      refs.push({
        sessionId: sid,
        sessionTitle: String(ref.sessionTitle || '办公对话').trim() || '办公对话',
        createdAtMs: Number(ref.createdAtMs) || 0,
        snippet: String(ref.snippet || '')
      });
    }
  }
  if (!refs.length) return null;

  const wrap = doc.createElement('div');
  wrap.className = 'am-recall-capsules';
  for (const ref of refs.slice(0, 6)) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'am-recall-pill';
    btn.dataset.amJumpSession = ref.sessionId;
    btn.textContent = `回溯原对话：${ref.sessionTitle}`;
    if (ref.snippet) btn.title = ref.snippet.replace(/\*\*/g, '');
    btn.addEventListener('click', () => onJumpSession?.(ref.sessionId, ref));
    wrap.appendChild(btn);
  }
  return wrap;
}
