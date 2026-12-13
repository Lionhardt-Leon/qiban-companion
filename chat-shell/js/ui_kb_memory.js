/* Kelivo-themed Smart KB & Long-Term Memory sheet (zero direct fetch/storage, Chinese-IME safe search). */

import { escapeHtml } from './markdown.js';
import { loadAppStore } from './storage.js';
import { openMemoryArchiveModal } from './ui_memory_archive.js';
import { openMemoryDirectoryModal } from './ui_memory_directory.js';
import { countUnreadDiaries } from './bond_diary.js';
import { personaIdOf } from './soul_store.js';
import {
  KB_CATEGORIES,
  MEM_CATEGORIES,
  categoryMeta,
  computeKbBadgeSummary,
  deleteStructuredItem,
  extractChatMemoryWithAi,
  importStructuredDocs,
  listStructuredItems,
  loadStructuredItems,
  migrateLegacyGraphMemories,
  readImportFileDocs,
  toggleStructuredItem,
  upsertStructuredItem
} from './kb_memory_service.js';

function renderCardsHtml(items, kind, character) {
  if (!items.length) {
    return `<p class="hint-text" style="padding:12px 0">暂无${kind === 'memory' ? '长期记忆' : '知识库'}条目。可导入 .txt / .md / .zip 或点击「＋ 手动新建」。</p>`;
  }
  const chName = character?.name || '当前角色';
  return items.map(item => {
    const cat = categoryMeta(item.category, kind);
    const scopeLabel = item.scope === 'global' ? '全局' : (item.scope === character?.id || item.scope === character?.qibanId ? chName : '指定角色');
    const id = escapeHtml(item.id);
    return `<article class="rule-item kb-card ${item.enabled ? 'is-enabled' : 'is-off'}">
      <div class="rule-head">
        <div class="row-inline">
          <span class="chan-badge">${escapeHtml(cat.label)}</span>
          <span class="conv-item-badge">${item.activation === 'always' ? '常驻' : '关键词'}</span>
          <span class="conv-item-badge">权重 ${item.weight}</span>
          <span class="conv-item-badge">${escapeHtml(scopeLabel)}</span>
        </div>
        <div class="row-inline">
          <button type="button" class="btn" data-kb-tog="${id}">${item.enabled ? '已启用' : '已停用'}</button>
          <button type="button" class="btn" data-kb-edit="${id}">编辑</button>
          <button type="button" class="btn btn-danger" data-kb-del="${id}">删</button>
        </div>
      </div>
      <strong style="font-size:13.5px">${escapeHtml(item.title)}</strong>
      <p class="hint-text kb-body">${escapeHtml(item.content)}</p>
      ${item.keywords?.length ? `<div class="hint-text">关键词：${escapeHtml(item.keywords.join('、'))}</div>` : ''}
    </article>`;
  }).join('');
}

function renderEditorHtml(editItem, kind, charScope, charName) {
  const cats = kind === 'memory' ? MEM_CATEGORIES : KB_CATEGORIES;
  const it = editItem || { id: '', title: '', category: cats[0].id, activation: 'keyword', weight: 70, scope: charScope, keywords: [], promptMapping: cats[0].defaultMapping, content: '' };
  return `<form id="kb-edit-form" class="card-section">
    <h3>${editItem ? '编辑条目' : `新建${kind === 'memory' ? '长期记忆' : '知识库'}条目`}</h3>
    <label class="field-label">标题<input id="kbf-title" type="text" maxlength="80" required value="${escapeHtml(it.title || '')}" placeholder="如：喜欢手冲咖啡 / 银发外貌"></label>
    <div class="row-inline">
      <label class="field-label" style="flex:1">分类<select id="kbf-cat">${cats.map(c => `<option value="${c.id}" ${it.category === c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}</select></label>
      <label class="field-label" style="flex:1">激活<select id="kbf-act"><option value="always" ${it.activation === 'always' ? 'selected' : ''}>常驻激活</option><option value="keyword" ${it.activation !== 'always' ? 'selected' : ''}>关键词触发</option></select></label>
    </div>
    <div class="row-inline">
      <label class="field-label" style="flex:1">作用域<select id="kbf-scope"><option value="${escapeHtml(charScope)}" ${it.scope !== 'global' ? 'selected' : ''}>当前角色（${escapeHtml(charName)}）</option><option value="global" ${it.scope === 'global' ? 'selected' : ''}>全部角色通用</option></select></label>
      <label class="field-label" style="width:92px">权重<input id="kbf-weight" type="number" min="1" max="100" value="${it.weight || 70}"></label>
    </div>
    <label class="field-label">触发关键词（逗号分隔）<input id="kbf-kw" type="text" value="${escapeHtml((it.keywords || []).join('、'))}" placeholder="咖啡、早安、约定"></label>
    <label class="field-label">用途映射<input id="kbf-map" type="text" maxlength="160" value="${escapeHtml(it.promptMapping || '')}"></label>
    <label class="field-label">正文<textarea id="kbf-content" rows="4" required maxlength="6000"></textarea></label>
    <div class="row-inline"><button type="submit" class="btn btn-primary">保存条目</button><button type="button" class="btn" data-kb-cancel-edit>取消</button></div>
  </form>`;
}

export function openKbMemoryModal(modal, { initialTab = 'kb', getStore, getActiveConv, getCharacter, getMessages, onStore, showToast } = {}) {
  if (!modal) return;
  let activeTab = initialTab === 'memory' ? 'memory' : 'kb';
  let filterCategory = 'all', filterScope = 'current', searchText = '', editingId = '', busyText = '', statusNote = '';

  const refreshListOnly = () => {
    const ch = getCharacter?.();
    const list = listStructuredItems(activeTab, { character: ch, scopeFilter: filterScope, category: filterCategory, query: searchText });
    const { allCategoryCount } = computeKbBadgeSummary({ activeTab, character: ch, scopeFilter: filterScope, query: searchText });
    const listBox = modal.querySelector('#kb-list-box');
    const allChip = modal.querySelector('[data-kb-cat="all"]');
    if (allChip) allChip.textContent = `全部 (${allCategoryCount})`;
    if (listBox) listBox.innerHTML = renderCardsHtml(list, activeTab, ch);
  };

  const render = () => {
    const ch = getCharacter?.();
    const charScope = ch?.qibanId || ch?.id || 'global', charName = ch?.name || '当前角色';
    const cats = activeTab === 'memory' ? MEM_CATEGORIES : KB_CATEGORIES;
    const badges = computeKbBadgeSummary({ activeTab, character: ch, scopeFilter: filterScope, query: searchText });
    const unreadDiaries = activeTab === 'memory' ? countUnreadDiaries(personaIdOf(ch) || charScope) : 0;
    const visible = listStructuredItems(activeTab, { character: ch, scopeFilter: filterScope, category: filterCategory, query: searchText });
    const editItem = editingId && editingId !== '__new__' ? loadStructuredItems(activeTab).find(x => x.id === editingId) : null;

    modal.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="智能知识库与长期记忆">
      <div class="sheet-head">
        <div class="row-inline">
          <button type="button" class="tool-pill ${activeTab === 'kb' ? 'is-active' : ''}" data-kb-tab="kb" ${busyText ? 'disabled' : ''}>知识库 (${badges.kbTabBadge})</button>
          <button type="button" class="tool-pill ${activeTab === 'memory' ? 'is-active' : ''}" data-kb-tab="memory" ${busyText ? 'disabled' : ''}>长期记忆 (${badges.memTabBadge})</button>
        </div>
        <button type="button" class="btn" data-close ${busyText ? 'disabled' : ''}>完成</button>
      </div>
      <div class="sheet-body">
        <div class="row-inline">
          <input id="kb-file-fast" type="file" multiple accept=".txt,.md,.markdown,.json,.zip" hidden>
          <input id="kb-file-ai" type="file" multiple accept=".txt,.md,.markdown,.json,.zip" hidden>
          <button type="button" class="btn btn-primary" data-kb-pick-fast ${busyText ? 'disabled' : ''}>⚡ 极速导入</button>
          <button type="button" class="btn" data-kb-pick-ai ${busyText ? 'disabled' : ''}>✨ AI 整理导入</button>
          ${activeTab === 'memory' ? `<button type="button" class="btn btn-primary" data-kb-archive ${busyText ? 'disabled' : ''}>🫧 情绪印象档案</button><button type="button" class="btn" data-kb-dir ${busyText ? 'disabled' : ''}>📖 总目录与手信${unreadDiaries ? ` (${unreadDiaries})` : ''}</button><button type="button" class="btn" data-kb-extract ${busyText ? 'disabled' : ''}>从对话提炼</button><button type="button" class="btn" data-kb-migrate ${busyText ? 'disabled' : ''}>迁移旧版记忆</button>` : ''}
          <button type="button" class="btn" data-kb-new ${busyText ? 'disabled' : ''}>＋ 新建</button>
        </div>
        ${busyText ? `<div class="status-banner">${escapeHtml(busyText)}</div>` : ''}
        ${statusNote ? `<div class="status-banner">${escapeHtml(statusNote)}</div>` : ''}
        <div class="row-inline">
          <input id="kb-search" type="search" style="flex:1;padding:7px 10px;border:1px solid var(--border-hairline);border-radius:10px;background:var(--bg-elevated)" placeholder="搜索标题、正文、关键词…" value="${escapeHtml(searchText)}">
          <select id="kb-scope-sel" style="padding:7px 10px;border:1px solid var(--border-hairline);border-radius:10px;background:var(--bg-elevated)">
            <option value="current" ${filterScope === 'current' ? 'selected' : ''}>当前角色+全局</option>
            <option value="all" ${filterScope === 'all' ? 'selected' : ''}>全部角色</option>
          </select>
        </div>
        <div class="composer-toolbar">
          <button type="button" class="tool-pill ${filterCategory === 'all' ? 'is-active' : ''}" data-kb-cat="all">全部 (${badges.allCategoryCount})</button>
          ${cats.map(c => `<button type="button" class="tool-pill ${filterCategory === c.id ? 'is-active' : ''}" data-kb-cat="${c.id}">${escapeHtml(c.label)}</button>`).join('')}
        </div>
        ${editingId ? renderEditorHtml(editItem, activeTab, charScope, charName) : ''}
        <div id="kb-list-box" class="kb-list-box">${renderCardsHtml(visible, activeTab, ch)}</div>
      </div>
    </div>`;

    if (editingId) {
      const contentTa = modal.querySelector('#kbf-content');
      if (contentTa) contentTa.value = editItem?.content || '';
      modal.querySelector('#kb-edit-form').onsubmit = e => {
        e.preventDefault();
        try {
          upsertStructuredItem(activeTab, {
            id: editItem?.id || undefined,
            title: modal.querySelector('#kbf-title').value.trim(),
            category: modal.querySelector('#kbf-cat').value,
            activation: modal.querySelector('#kbf-act').value,
            scope: modal.querySelector('#kbf-scope').value,
            weight: Number(modal.querySelector('#kbf-weight').value) || 70,
            keywords: modal.querySelector('#kbf-kw').value,
            promptMapping: modal.querySelector('#kbf-map').value.trim(),
            content: modal.querySelector('#kbf-content').value.trim()
          }, undefined, { byUser: true });
          editingId = ''; statusNote = '条目已保存并同步索引。'; render();
        } catch (err) { showToast?.(err?.message || '保存失败'); }
      };
    }

    const searchInput = modal.querySelector('#kb-search');
    if (searchInput) searchInput.oninput = e => { searchText = e.target.value; refreshListOnly(); };
    const scopeSel = modal.querySelector('#kb-scope-sel');
    if (scopeSel) scopeSel.onchange = e => { filterScope = e.target.value; render(); };
    const runFiles = async (files, useAi) => {
      if (!files?.length || busyText) return;
      const curCh = getCharacter?.(), scope = filterScope === 'current' && curCh ? (curCh.qibanId || curCh.id || 'global') : 'global';
      busyText = useAi ? 'AI 正在分析归纳文件…' : '正在极速解析分类…'; statusNote = ''; render();
      try {
        const docs = await readImportFileDocs(files);
        const res = await importStructuredDocs({ docs, kind: activeTab, scope, characterName: scope === 'global' ? '' : (curCh?.name || ''), useAi, onProgress: t => { busyText = t; const b = modal.querySelector('.status-banner'); if (b) b.textContent = t; } });
        statusNote = `导入完成：解析 ${res.docCount} 个文件，新增 ${res.added} 条、更新 ${res.updated} 条${res.fallbackCount ? `（${res.fallbackCount} 段使用本机引擎兜底）` : ''}。`;
      } catch (err) { statusNote = `导入失败：${err?.message || err}`; }
      finally { busyText = ''; render(); }
    };
    modal.querySelector('#kb-file-fast').onchange = e => void runFiles(e.target.files, false);
    modal.querySelector('#kb-file-ai').onchange = e => void runFiles(e.target.files, true);
  };

  modal.onclick = async e => {
    if ((e.target === modal || e.target.closest?.('[data-close]')) && !busyText) { modal.hidden = true; return; }
    const tab = e.target.closest?.('[data-kb-tab]');
    if (tab && !busyText) { activeTab = tab.dataset.kbTab; filterCategory = 'all'; editingId = ''; statusNote = ''; render(); return; }
    const cat = e.target.closest?.('[data-kb-cat]');
    if (cat) { filterCategory = cat.dataset.kbCat; render(); return; }
    if (e.target.closest?.('[data-kb-pick-fast]')) { modal.querySelector('#kb-file-fast')?.click(); return; }
    if (e.target.closest?.('[data-kb-pick-ai]')) { modal.querySelector('#kb-file-ai')?.click(); return; }
    if (e.target.closest?.('[data-kb-new]')) { editingId = '__new__'; render(); return; }
    if (e.target.closest?.('[data-kb-cancel-edit]')) { editingId = ''; render(); return; }
    if (e.target.closest?.('[data-kb-archive]') && !busyText) {
      openMemoryArchiveModal(modal, {
        getStore, getActiveConv, getCharacter, onStore, showToast,
        onBack: () => openKbMemoryModal(modal, { initialTab: 'memory', getStore, getActiveConv, getCharacter, getMessages, onStore, showToast })
      });
      return;
    }
    if (e.target.closest?.('[data-kb-dir]') && !busyText) {
      openMemoryDirectoryModal(modal, {
        getStore, getActiveConv, getCharacter, onStore, showToast,
        onBack: () => openKbMemoryModal(modal, { initialTab: 'memory', getStore, getActiveConv, getCharacter, getMessages, onStore, showToast })
      });
      return;
    }
    if (e.target.closest?.('[data-kb-extract]') && !busyText) {
      busyText = 'AI 正在从近期对话提炼长期记忆…'; statusNote = ''; render();
      try {
        const res = await extractChatMemoryWithAi({ character: getCharacter?.(), conversation: getActiveConv?.(), messages: getMessages?.() || [], userName: window.QibanProfile?.userName || '你' });
        statusNote = res.isolated
          ? (res.added ? `平行番外提炼完成：已写入 ${res.added} 条本线程专属笔记（未写回全局记忆库）。` : '平行番外近期对话未发现新笔记。')
          : (res.added || res.updated ? `提炼完成：新增 ${res.added} 条、更新 ${res.updated} 条。` : '近期对话未发现新的长期记忆。');
      } catch (err) { statusNote = `提炼失败：${err?.message || err}`; }
      finally { busyText = ''; render(); }
      return;
    }
    if (e.target.closest?.('[data-kb-migrate]')) {
      try {
        const r = migrateLegacyGraphMemories({ character: getCharacter?.() });
        statusNote = r.totalLegacy ? `已从旧版图谱迁移导入 ${r.added} 条（更新 ${r.updated} 条），旧数据原样保留。` : '未检测到可迁移的旧版图谱记忆。';
      } catch (err) { statusNote = `迁移失败：${err?.message || err}`; }
      render(); return;
    }
    const tog = e.target.closest?.('[data-kb-tog]');
    if (tog) { toggleStructuredItem(activeTab, tog.dataset.kbTog); render(); return; }
    const ed = e.target.closest?.('[data-kb-edit]');
    if (ed) { editingId = ed.dataset.kbEdit; render(); return; }
    const del = e.target.closest?.('[data-kb-del]');
    if (del && confirm('确定删除这条记录？')) {
      deleteStructuredItem(activeTab, del.dataset.kbDel, undefined, { byUser: true, character: getCharacter?.() });
      if (activeTab === 'memory') onStore?.(loadAppStore());
      render();
    }
  };

  modal.hidden = false;
  render();
}
