/* Pure HTML card/tree renderers & zero-rebuild in-place progress patcher for KB drawer. */

import { escapeHtml } from './markdown.js';

export const TREE_GROUPS = Object.freeze([
  ['chapters', '原著分章/', '只读原文'],
  ['index', '索引/', '目录与梗概'],
  ['archive', '档案/', '人物与笔记']
]);

export const formatCharCount = n => (
  (Number(n) || 0) >= 10000 ? `${((Number(n) || 0) / 10000).toFixed(1)} 万字` : `${Number(n) || 0} 字`
);

const posInt = v => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

export function resolveKbProgress(folder, live) {
  const f = folder || {};
  const liveActive = Boolean(live && (
    live.running || live.hasRun === true
    || (live.status && live.status !== 'idle')
    || posInt(live.total) > 0
  ));
  const total = posInt(live?.total) || posInt(f.summaryTotal) || posInt(f.chapterCount) || 0;
  const rawDone = liveActive ? (live?.done ?? f.summaryDone) : (f.summaryDone ?? live?.done);
  const done = Math.min(total, Math.max(0, Number(rawDone) || 0));
  const failed = Array.isArray(live?.failed)
    ? live.failed.length
    : Math.max(0, Number(liveActive ? (live?.failedCount ?? live?.failed ?? 0) : (f.summaryFailed ?? live?.failedCount ?? live?.failed ?? 0)) || 0);
  const status = String((liveActive ? live?.status : f.summaryStatus) || live?.status || f.summaryStatus || 'idle');
  const running = Boolean(live?.running || status === 'running');
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const label = running
    ? '并发建档中…'
    : (status === 'paused'
      ? '已暂停'
      : (pct >= 100 && total > 0 ? '建档已完成' : (failed > 0 ? `部分失败 (${failed})` : '待建档')));
  return {
    total, done, failed, status, running, pct, label,
    etaShort: String(live?.etaShort || ''),
    etaText: String(live?.etaText || '')
  };
}

export function renderKbTreeGroupsHtml(folderId, groups, query) {
  const q = String(query || '').trim().toLowerCase();
  return TREE_GROUPS.map(([key, label, badge]) => {
    const list = (groups?.[key] || []).filter(item => (
      !q || `${item.title || ''} ${item.name || ''} ${item.path || ''}`.toLowerCase().includes(q)
    ));
    const itemsHtml = list.length
      ? list.map(it => (
        `<button type="button" class="kb-tree-entry" data-kb-open-file="${escapeHtml(it.path)}" data-kb-folder="${escapeHtml(folderId)}">`
        + `<span class="kb-entry-name">${escapeHtml(it.title || it.name || it.path)}</span>`
        + `<span class="kb-entry-meta">${escapeHtml(formatCharCount(it.charCount || 0))}</span>`
        + '</button>'
      )).join('')
      : '<div class="kb-tree-empty">无匹配文档</div>';
    return `<div class="kb-tree-group"><div class="kb-tree-group-head"><strong>${escapeHtml(label)}</strong><span class="kb-meta-text">${list.length} 项 · ${escapeHtml(badge)}</span></div><div class="kb-tree-items">${itemsHtml}</div></div>`;
  }).join('');
}

export function renderKbCardHtml(folder, { live, mountedId, canMount, expandedId, tree, filter, armedDel, importing, busy, resumeHtml = '' }) {
  const id = escapeHtml(folder.folderId);
  const p = resolveKbProgress(folder, live);
  const isMounted = mountedId === folder.folderId;
  const isExpanded = expandedId === folder.folderId;
  const isArmed = armedDel === folder.folderId;
  const tone = p.pct >= 100 && p.total > 0 ? 'is-done' : (p.failed > 0 ? 'is-warn' : '');
  const treeHtml = isExpanded
    ? `<div class="kb-tree-panel"><input id="kb-tree-filter" class="kb-filter-input" type="search" placeholder="快速过滤章节或档案…" value="${escapeHtml(filter)}"><div class="kb-tree-groups">${tree?.groups ? renderKbTreeGroupsHtml(folder.folderId, tree.groups, filter) : '<div class="kb-tree-empty">正在加载目录树…</div>'}</div></div>`
    : '';
  const scale = (p.pct / 100).toFixed(4);
  const actionMain = p.running
    ? `<button type="button" class="btn kb-mini-btn" data-kb-pause="${id}">暂停建档</button>`
    : `<button type="button" class="btn btn-primary kb-mini-btn" data-kb-summarize="${id}" ${importing ? 'disabled' : ''}>${p.done > 0 && p.done < p.total ? '断点续跑' : '一键并发建档'}</button>`;
  const retryBtn = !p.running && (p.failed > 0 || p.status === 'partial')
    ? `<button type="button" class="btn kb-mini-btn" data-kb-retry="${id}">重试失败章</button>`
    : '';
  return `<article class="kb-card ${isMounted ? 'is-mounted' : ''}" data-kb-card="${id}">
    <div class="kb-card-head">
      <div class="kb-card-title-row"><strong class="kb-card-name">${escapeHtml(folder.name || folder.folderId)}</strong><span class="kb-format-pill">${escapeHtml(String(folder.format || 'txt').toUpperCase())}</span></div>
      <div class="kb-meta-row"><span>${escapeHtml(formatCharCount(folder.totalChars))}</span><span class="kb-meta-sep" aria-hidden="true">·</span><span>共 ${Number(folder.chapterCount) || 0} 章</span><span class="kb-meta-sep" aria-hidden="true">·</span><span data-kb-prog-label="${id}">${escapeHtml(p.label)}</span></div>
    </div>
    <div class="kb-prog-wrap" data-kb-progress-id="${id}">
      <div class="kb-prog-head"><span class="kb-meta-text">建档进度</span><strong class="kb-prog-count" data-kb-prog-count="${id}">已完成 ${p.done} / ${p.total} 章${p.etaShort ? ` · ${escapeHtml(p.etaShort)}` : ''}</strong></div>
      <div class="kb-prog-track"><div class="kb-prog-fill ${tone}" data-kb-prog-fill="${id}" style="transform:scaleX(${scale})"></div></div>
      ${p.running ? '<div class="kb-wake-hint">建档中保持亮屏更快（随时支持暂停续跑）</div>' : ''}
    </div>
    ${resumeHtml}
    <div class="kb-card-actions">
      ${actionMain}${retryBtn}
      <button type="button" class="btn kb-mini-btn kb-mount-btn ${isMounted ? 'is-mounted' : ''}" data-kb-mount="${id}" ${canMount ? '' : 'disabled title="仅助理私聊支持挂载"'}>${isMounted ? '已挂载' : '挂载到当前对话'}</button>
      <button type="button" class="btn kb-mini-btn" data-kb-toggle="${id}">${isExpanded ? '收起目录' : '展开目录'}</button>
      <button type="button" class="btn btn-danger kb-mini-btn kb-del-btn ${isArmed ? 'is-armed' : ''}" data-kb-delete="${id}" ${busy ? 'disabled' : ''}>${isArmed ? '确认删除' : '删除'}</button>
    </div>${treeHtml}
  </article>`;
}

export function patchKbProgressInPlace(modal, folder, live, { banner = '', isErr = false } = {}) {
  if (!modal || !folder) return false;
  const esc = String(folder.folderId).replace(/"/g, '\\"');
  const wrap = modal.querySelector?.(`[data-kb-progress-id="${esc}"]`);
  const fill = wrap?.querySelector?.('.kb-prog-fill') || modal.querySelector?.(`[data-kb-prog-fill="${esc}"]`);
  const countEl = wrap?.querySelector?.('.kb-prog-count') || modal.querySelector?.(`[data-kb-prog-count="${esc}"]`);
  if (!wrap || !fill || !countEl) return false;
  const p = resolveKbProgress(folder, live);
  if (fill.style) fill.style.transform = `scaleX(${(p.pct / 100).toFixed(4)})`;
  fill.classList?.toggle?.('is-done', p.pct >= 100 && p.total > 0);
  fill.classList?.toggle?.('is-warn', p.failed > 0 && !(p.pct >= 100 && p.total > 0));
  countEl.textContent = `已完成 ${p.done} / ${p.total} 章${p.etaShort ? ` · ${p.etaShort}` : ''}`;
  const labelEl = modal.querySelector?.(`[data-kb-prog-label="${esc}"]`);
  if (labelEl) labelEl.textContent = p.label;
  const bannerEl = modal.querySelector?.('[data-kb-banner]');
  if (bannerEl) {
    bannerEl.hidden = !banner;
    bannerEl.textContent = banner;
    bannerEl.classList?.toggle?.('is-error', Boolean(isErr));
  }
  return true;
}
