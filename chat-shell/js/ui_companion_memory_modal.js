/* Companion whitebox memory audit, inline edit & legacy one-click slimming modal (zero localStorage/fetch). */

import { escapeHtml } from './markdown.js';
import { flushNativeSettings } from './settings.js';
import { FACET_META, FACET_ORDER } from './memory_epoch.js';
import { auditLegacyMemory, slimLegacyMemory } from './companion_memory_hygiene.js';
import {
  deleteCompanionMemoryItem, explicitlyRefreshCompanionEpoch,
  listCompanionWhiteboxMemories, saveCompanionMemoryEdit, toggleCompanionMemoryPin
} from './companion_hub_service.js';

const SOURCE_LABELS = Object.freeze({
  'user-edit': '人工校验',
  manual: '手动录入',
  migrated: '旧版迁移',
  'ai-fusion': '阶段融合'
});

function fmtTime(ts) {
  const n = Number(ts) || 0;
  if (!n) return '未知时间';
  try {
    return new Date(n).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

const sourceTag = item => SOURCE_LABELS[item?.source] || 'AI 归纳';

function renderEditorHtml(item) {
  const facetOpts = FACET_ORDER.map(f => (
    `<option value="${f}"${item.facetId === f ? ' selected' : ''}>${escapeHtml(FACET_META[f].label)}</option>`
  )).join('');
  return `<form class="soul-edit-box" data-cmem-edit-form="${escapeHtml(item.id)}">
    <input class="chub-input" name="title" type="text" maxlength="80" required placeholder="记忆标题" value="${escapeHtml(item.title || '')}">
    <select class="chub-select" name="facet">${facetOpts}</select>
    <textarea class="chub-input" name="content" rows="3" maxlength="4000" required placeholder="修正后的准确事实或偏好…"></textarea>
    <input class="chub-input" name="why" type="text" maxlength="160" placeholder="来由说明（选填）" value="${escapeHtml(item.why || '')}">
    <div class="row-inline">
      <label class="soul-pin-label"><input type="checkbox" name="pinned"${item.pinned ? ' checked' : ''}><span>置顶保护</span></label>
      <button type="submit" class="btn btn-primary">保存修正</button>
      <button type="button" class="btn" data-cmem-cancel-edit>取消</button>
    </div>
  </form>`;
}

function renderCardsHtml(items, editingId) {
  if (!items.length) {
    return '<p class="hint-text" style="padding:12px 0">当前筛选下暂无伴侣白盒记忆条目。</p>';
  }
  return items.map(item => {
    const id = escapeHtml(item.id);
    if (editingId === item.id) {
      return `<article class="chub-mem-card${item.pinned ? ' is-pinned' : ''}">${renderEditorHtml(item)}</article>`;
    }
    return `<article class="chub-mem-card${item.pinned ? ' is-pinned' : ''}" data-cmem-id="${id}">
      <div class="rule-head">
        <div class="row-inline">
          <span class="chub-badge">${escapeHtml(item.owner.characterName)}</span>
          <span class="chub-badge">${escapeHtml(item.facetLabel)}</span>
          <span class="chub-badge${item.locked ? ' is-lock' : ''}">${escapeHtml(sourceTag(item))}</span>
          ${item.pinned ? '<span class="chub-badge is-pin">置顶</span>' : ''}
        </div>
        <span class="hint-text">${escapeHtml(fmtTime(item.updatedAt || item.createdAt))}</span>
      </div>
      <strong class="soul-mem-title">${escapeHtml(item.title)}</strong>
      <p class="chub-mem-body">${escapeHtml(item.content)}</p>
      ${item.why ? `<div class="chub-mem-why">${escapeHtml(item.why)}</div>` : ''}
      <div class="row-inline">
        <button type="button" class="btn qtask-mini-btn" data-cmem-edit="${id}">编辑</button>
        <button type="button" class="btn qtask-mini-btn" data-cmem-pin="${id}">${item.pinned ? '取消置顶' : '置顶'}</button>
        <button type="button" class="btn btn-danger qtask-mini-btn" data-cmem-del="${id}">删除</button>
      </div>
    </article>`;
  }).join('');
}

function renderLegacyPanelHtml(open, audit, slimReport) {
  const toggleLbl = open ? '收起' : '展开';
  if (!open) {
    return `<section class="chub-legacy-box">
      <div class="rule-head">
        <div><strong>旧长期记忆体检 &amp; 一键瘦身</strong><div class="hint-text">只读扫描重复、孤儿与陈旧低权项，严格保护置顶与人工编辑记忆</div></div>
        <button type="button" class="btn" data-cmem-legacy-toggle>${toggleLbl}</button>
      </div>
    </section>`;
  }
  let detailHtml = '<p class="hint-text">点击「扫描体检」先进行只读干跑诊断，不会改动任何存档。</p>';
  if (audit) {
    const b = audit.breakdown || {};
    detailHtml = `<div class="status-banner">${escapeHtml(audit.summaryText)}</div>
      <div class="chub-legacy-grid">
        <div class="chub-legacy-metric">总条数：<strong>${audit.totalCount}</strong>（${(audit.totalBytes / 1024).toFixed(1)} KB）</div>
        <div class="chub-legacy-metric">受保护核心：<strong>${audit.protectedCount}</strong> 条</div>
        <div class="chub-legacy-metric">空白/过短：<strong>${b.emptyOrShort || 0}</strong> · 重复：<strong>${b.duplicate || 0}</strong></div>
        <div class="chub-legacy-metric">孤儿失效：<strong>${b.orphan || 0}</strong> · 陈旧低权：<strong>${b.staleLowWeight || 0}</strong></div>
      </div>`;
  }
  const slimBanner = slimReport
    ? `<div class="status-banner">${escapeHtml(slimReport)}</div>`
    : '';
  const canSlim = Boolean(audit && audit.exists && !audit.corrupted && audit.removableCount > 0);
  return `<section class="chub-legacy-box">
    <div class="rule-head">
      <strong>旧长期记忆体检 &amp; 一键瘦身</strong>
      <button type="button" class="btn" data-cmem-legacy-toggle>${toggleLbl}</button>
    </div>
    ${detailHtml}
    ${slimBanner}
    <div class="row-inline">
      <button type="button" class="btn btn-primary" data-cmem-legacy-scan>扫描体检</button>
      <button type="button" class="btn btn-danger" data-cmem-legacy-slim${canSlim ? '' : ' disabled'}>确认一键瘦身</button>
    </div>
  </section>`;
}

export function openCompanionMemoryModal(modal, {
  getStore, getActiveConv, getCharacter, onStore, showToast, storage = undefined, syncHooks = {}
} = {}) {
  if (!modal) return;
  const activeCh = getCharacter?.();
  let characterFilter = activeCh && activeCh.mode !== 'assistant' && !activeCh.isBuiltinAssistant ? activeCh.id : 'all';
  let searchQuery = '';
  let editingId = '';
  let legacyOpen = false;
  let legacyAudit = null;
  let slimReport = '';
  let statusNote = '';

  const readView = () => listCompanionWhiteboxMemories({ appStore: getStore?.(), characterFilter, query: searchQuery, storage });

  const bindEditForm = items => {
    if (!editingId) return;
    const form = modal.querySelector('[data-cmem-edit-form]');
    const cur = items.find(x => x.id === editingId);
    if (!form || !cur) return;
    const contentTa = form.querySelector('textarea[name="content"]');
    if (contentTa) contentTa.value = cur.content || '';
    form.onsubmit = e => {
      e.preventDefault();
      try {
        saveCompanionMemoryEdit({
          id: cur.id,
          title: form.querySelector('input[name="title"]')?.value?.trim() || '',
          facet: form.querySelector('select[name="facet"]')?.value || cur.facetId,
          content: contentTa?.value?.trim() || '',
          why: form.querySelector('input[name="why"]')?.value?.trim() || '',
          pinned: Boolean(form.querySelector('input[name="pinned"]')?.checked)
        }, { storage, replaceUnified: syncHooks.replaceUnified });
        flushNativeSettings();
        editingId = '';
        statusNote = '已保存并标记人工校验保护（当前会话前缀保持冻结，下轮新会话或刷新纪元后生效）。';
        render();
      } catch (err) {
        showToast?.(err?.message || '保存失败');
      }
    };
  };

  const refreshListOnly = () => {
    const view = readView();
    const listBox = modal.querySelector('#cmem-list-box');
    const visStat = modal.querySelector('#cmem-vis-stat');
    if (visStat) visStat.textContent = `显示 ${view.stats.visibleCount} / ${view.stats.totalCount} 条`;
    if (listBox) listBox.innerHTML = renderCardsHtml(view.items, editingId);
    bindEditForm(view.items);
  };

  const render = () => {
    const view = readView();
    const charOpts = [
      `<option value="all"${characterFilter === 'all' ? ' selected' : ''}>全部伴侣 (${view.companions.length})</option>`,
      ...view.companions.map(c => (
        `<option value="${escapeHtml(c.id)}"${characterFilter === c.id ? ' selected' : ''}>${escapeHtml(c.name)}</option>`
      ))
    ].join('');
    modal.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="伴侣白盒记忆体检">
      <div class="sheet-head">
        <div><h2>伴侣白盒记忆体检</h2><div class="hint-text">仅包含伴侣记忆，与办公助理记忆 100% 物理隔离</div></div>
        <button type="button" class="btn" data-cmem-close>完成</button>
      </div>
      <div class="sheet-body">
        <div class="chub-summary-bar">
          <div class="chub-stat-row">
            <span id="cmem-vis-stat" class="chub-stat-pill">显示 ${view.stats.visibleCount} / ${view.stats.totalCount} 条</span>
            <span class="chub-stat-pill">体积 ${view.stats.totalKb} KB</span>
            <span class="chub-stat-pill">置顶 ${view.stats.pinnedCount} 条</span>
          </div>
          <button type="button" class="btn qtask-mini-btn" data-cmem-refresh-epoch>显式刷新当前纪元</button>
        </div>
        ${statusNote ? `<div class="status-banner">${escapeHtml(statusNote)}</div>` : ''}
        <div class="chub-filter-row">
          <select id="cmem-char-filter" class="chub-select" aria-label="按伴侣角色筛选">${charOpts}</select>
          <input id="cmem-search" class="chub-search-input" type="search" placeholder="搜索伴侣记忆关键词…" value="${escapeHtml(searchQuery)}">
        </div>
        ${renderLegacyPanelHtml(legacyOpen, legacyAudit, slimReport)}
        <div id="cmem-list-box" class="chub-mem-list">${renderCardsHtml(view.items, editingId)}</div>
      </div>
    </div>`;

    const sel = modal.querySelector('#cmem-char-filter');
    if (sel) sel.onchange = e => { characterFilter = e.target.value; editingId = ''; render(); };
    const inp = modal.querySelector('#cmem-search');
    if (inp) inp.oninput = e => { searchQuery = e.target.value; refreshListOnly(); };
    bindEditForm(view.items);
  };

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-cmem-close]')) { modal.hidden = true; return; }
    if (e.target.closest?.('[data-cmem-cancel-edit]')) { editingId = ''; render(); return; }
    if (e.target.closest?.('[data-cmem-legacy-toggle]')) { legacyOpen = !legacyOpen; render(); return; }
    if (e.target.closest?.('[data-cmem-legacy-scan]')) {
      legacyAudit = auditLegacyMemory({ appStore: getStore?.(), storage });
      slimReport = '';
      render();
      return;
    }
    if (e.target.closest?.('[data-cmem-legacy-slim]')) {
      const res = slimLegacyMemory({ appStore: getStore?.(), storage }, { syncUnified: syncHooks.syncUnified });
      legacyAudit = auditLegacyMemory({ appStore: getStore?.(), storage });
      if (!res.applied) {
        slimReport = '暂无可回收项，旧长期记忆未做改动。';
        flushNativeSettings();
        render();
        return;
      }
      const isNativeMem = Boolean(
        syncHooks.syncUnified
        || globalThis.window?.QibanNative?.available
        || globalThis.window?.QibanAndroid
      );
      slimReport = `瘦身完成：${res.beforeCount} → ${res.afterCount} 条，体积 ${(res.beforeBytes / 1024).toFixed(1)} KB → ${(res.afterBytes / 1024).toFixed(1)} KB（释放 ${(res.freedBytes / 1024).toFixed(1)} KB），${isNativeMem ? '正在同步原生索引…' : '已保存本地。'}`;
      render();
      void Promise.resolve(res.syncPromise).then(ok => {
        const synced = Boolean(ok);
        const tail = !isNativeMem
          ? '已保存本地（网页离线模式无原生索引）。'
          : (synced ? '已同步原生索引。' : '原生索引同步失败，请稍后重试。');
        slimReport = `瘦身完成：${res.beforeCount} → ${res.afterCount} 条，体积 ${(res.beforeBytes / 1024).toFixed(1)} KB → ${(res.afterBytes / 1024).toFixed(1)} KB（释放 ${(res.freedBytes / 1024).toFixed(1)} KB），${tail}`;
        if (isNativeMem && !synced) showToast?.('瘦身已本地保存，但原生索引同步失败，请稍后重试');
        flushNativeSettings();
        if (!modal.hidden) render();
      });
      return;
    }
    if (e.target.closest?.('[data-cmem-refresh-epoch]')) {
      const conv = getActiveConv?.();
      const res = explicitlyRefreshCompanionEpoch({ store: getStore?.(), conversationId: conv?.id || '', character: getCharacter?.(), storage });
      if (res.refreshed) {
        flushNativeSettings();
        onStore?.(res.store);
        statusNote = '已显式刷新当前会话记忆纪元（下轮发包生效）。';
      } else {
        statusNote = '当前会话非伴侣私聊或无需刷新。';
      }
      render();
      return;
    }
    const edBtn = e.target.closest?.('[data-cmem-edit]');
    if (edBtn) { editingId = edBtn.dataset.cmemEdit; render(); return; }
    const pinBtn = e.target.closest?.('[data-cmem-pin]');
    if (pinBtn) {
      try {
        const updated = toggleCompanionMemoryPin(pinBtn.dataset.cmemPin, { storage, replaceUnified: syncHooks.replaceUnified });
        flushNativeSettings();
        statusNote = updated.activation === 'always' ? `已置顶保护「${updated.title}」。` : `已取消置顶「${updated.title}」。`;
        render();
      } catch (err) { showToast?.(err?.message || '操作失败'); }
      return;
    }
    const delBtn = e.target.closest?.('[data-cmem-del]');
    if (delBtn) {
      const res = deleteCompanionMemoryItem(delBtn.dataset.cmemDel, {
        character: getCharacter?.(), storage,
        deleteUnified: syncHooks.deleteUnified, replaceUnified: syncHooks.replaceUnified
      });
      if (res.deleted) {
        flushNativeSettings();
        statusNote = `已删除「${res.removed?.title || '条目'}」并同步通知本机索引清理。`;
        render();
      }
    }
  };

  modal.hidden = false;
  render();
}
