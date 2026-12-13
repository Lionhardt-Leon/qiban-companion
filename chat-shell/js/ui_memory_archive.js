/* Transparent Emotional Impression Archive sheet (zero innerHTML, zero fetch/localStorage). */

import { loadAppStore, saveAppStore } from './storage.js';
import { flushNativeSettings } from './settings.js';
import { isParallelThread, isSoulConversation, loadSoulVault, personaIdOf } from './soul_store.js';
import { deleteStructuredItem, isLockedMemory, loadStructuredItems, upsertStructuredItem } from './kb_memory_service.js';
import { FACET_META, FACET_ORDER, computeMemRev, ensureMemEpoch, facetOf, hasValidMemEpoch } from './memory_epoch.js';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const fmtTime = ts => (!ts ? '尚未冻结' : (() => { try { return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } })());
const fmtDaysLeft = exp => `剩 ${Math.max(1, Math.ceil((exp - Date.now()) / 86400e3))} 天`;
const sourceLabel = item => (item.source === 'user-edit' ? '🔒 已锁定 · 手改' : (isLockedMemory(item) ? '🔒 已锁定 · 手动' : 'AI 归纳'));

export function openMemoryArchiveModal(modal, { getStore, getActiveConv, getCharacter, onStore, onBack, showToast } = {}) {
  if (!modal) return;
  let editingKey = '', statusNote = '';
  const getCtx = () => {
    const store = getStore?.() || loadAppStore();
    const conv = getActiveConv?.() || (store.conversations || []).find(c => c.id === store.activeConversationId) || null;
    const ch = getCharacter?.() || (conv?.type === 'private' ? (store.characters || []).find(c => c.id === conv.memberIds?.[0]) || null : null);
    return { store, conv, ch, pid: personaIdOf(ch) || String(conv?.memberIds?.[0] || ''), charId: ch?.id || '' };
  };
  const commitNotes = (convId, notes) => {
    const store = getStore?.() || loadAppStore();
    const saved = saveAppStore({ ...store, conversations: (store.conversations || []).map(c => (c.id === convId ? { ...c, qibanThreadNotes: notes } : c)) });
    flushNativeSettings(); onStore?.(saved);
  };

  const buildEditor = (item, defaultFacet, scope) => {
    const form = el('form', 'soul-edit-box');
    const titleIn = Object.assign(el('input', 'soul-field-input'), { type: 'text', maxLength: 80, required: true, placeholder: '印象标题（如：别在工作时叫小名）', value: item?.title || '' });
    const facetSel = el('select', 'soul-field-input');
    for (const f of FACET_ORDER) {
      const opt = Object.assign(el('option', '', FACET_META[f].label), { value: f, selected: (item ? facetOf(item) : defaultFacet) === f });
      facetSel.appendChild(opt);
    }
    const contentTa = Object.assign(el('textarea', 'soul-field-input'), { rows: 3, maxLength: 6000, required: true, placeholder: '具体印象内容…', value: item?.content || '' });
    const whyIn = Object.assign(el('input', 'soul-field-input'), { type: 'text', maxLength: 160, placeholder: '情绪来由（因为…，选填 ≤160 字）', value: item?.why || '' });
    const row = el('div', 'row-inline'), pinWrap = el('label', 'soul-pin-label');
    const pinChk = Object.assign(document.createElement('input'), { type: 'checkbox', checked: item ? (item.activation === 'always' || item.weight >= 85) : defaultFacet === 'taboo' });
    pinWrap.append(pinChk, el('span', '', '常驻前缀'));
    const saveBtn = Object.assign(el('button', 'btn btn-primary', '保存并锁定'), { type: 'submit' });
    const cancelBtn = Object.assign(el('button', 'btn', '取消'), { type: 'button', onclick: () => { editingKey = ''; render(); } });
    row.append(pinWrap, saveBtn, cancelBtn);

    form.onsubmit = e => {
      e.preventDefault();
      try {
        const chosen = facetSel.value, always = pinChk.checked || chosen === 'taboo';
        upsertStructuredItem('memory', {
          id: item?.id || undefined, title: titleIn.value.trim(), facet: chosen,
          category: item?.category || (chosen === 'concern' ? 'daily' : (chosen === 'bond' ? 'experience' : 'preference')),
          content: contentTa.value.trim(), why: whyIn.value.trim(),
          weight: always ? Math.max(88, Number(item?.weight) || 88) : Math.min(79, Number(item?.weight) || 70),
          activation: always ? 'always' : 'keyword', scope: item?.scope || scope
        }, undefined, { byUser: true });
        flushNativeSettings(); editingKey = ''; statusNote = '已保存并自动锁定（🔒 user-edit），后续后台融合不会篡改。'; render();
      } catch (err) { showToast?.(err?.message || '保存失败'); }
    };
    form.append(titleIn, facetSel, contentTa, whyIn, row);
    return form;
  };

  const render = () => {
    const { store, conv, ch, pid, charId } = getCtx();
    const scope = pid || charId || 'global';
    const nowMs = Date.now();
    const allMems = loadStructuredItems('memory');
    const visible = allMems.filter(it =>
      it && (it.scope === 'global' || it.scope === 'all' || it.scope === pid || it.scope === charId) && !(it.expiresAt > 0 && it.expiresAt < nowMs)
    );
    const vault = loadSoulVault();
    const bucket = pid ? (vault.personas?.[pid] || {}) : {};
    const rollCount = Array.isArray(bucket.rollouts) ? bucket.rollouts.length : 0;
    const tombCount = Array.isArray(bucket.tombstones) ? bucket.tombstones.length : 0;

    const panel = el('div', 'sheet-panel sheet-wide');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '透明情绪印象档案');

    const head = el('div', 'sheet-head');
    const headLeft = el('div', 'row-inline');
    if (onBack) {
      const backBtn = el('button', 'btn', '← 记忆库'); backBtn.type = 'button';
      backBtn.onclick = () => onBack();
      headLeft.appendChild(backBtn);
    }
    headLeft.appendChild(el('h2', '', `情绪印象档案 · ${ch?.name || '当前角色'}`));
    const closeBtn = el('button', 'btn', '完成'); closeBtn.type = 'button';
    closeBtn.onclick = () => { modal.hidden = true; };
    head.append(headLeft, closeBtn);

    const body = el('div', 'sheet-body');
    if (isSoulConversation(conv)) {
      const epBar = el('section', 'soul-epoch-bar'), curRev = computeMemRev({ directory: bucket.directory || null, memItems: allMems, pid, characterId: charId, now: nowMs });
      const hasEp = hasValidMemEpoch(conv), stale = !hasEp || conv.qibanMemEpoch.stale === true || conv.qibanMemEpoch.rev !== curRev;
      const meta = el('div', 'soul-epoch-meta');
      meta.append(
        el('strong', '', `记忆纪元：${hasEp ? (stale ? '有新变动待并入' : '已与前缀同步') : '尚未冻结（首轮自动建立）'}`),
        el('span', 'hint-text', `上次冻结 ${fmtTime(conv.qibanMemEpoch?.builtAt)} · 卷宗 ${rollCount} 份${tombCount ? ` · 墓碑 ${tombCount}` : ''}`)
      );
      const mergeBtn = Object.assign(el('button', `btn ${stale ? 'btn-primary' : ''}`, '立即并入前缀（下轮生效）'), {
        type: 'button',
        onclick: () => {
          const clone = { ...conv };
          ensureMemEpoch({ conversation: clone, character: ch, memItems: allMems, reason: 'manual' });
          const saved = saveAppStore({ ...store, conversations: (store.conversations || []).map(c => (c.id === conv.id ? clone : c)) });
          flushNativeSettings(); onStore?.(saved); statusNote = '已立即刷新本会话记忆纪元，下轮发包生效且不破坏本轮前历史。'; showToast?.('已并入记忆前缀'); render();
        }
      });
      epBar.append(meta, mergeBtn);
      body.appendChild(epBar);
    }

    if (statusNote) body.appendChild(el('div', 'status-banner', statusNote));

    if (isParallelThread(conv)) {
      const notesSec = el('section', 'card-section soul-facet-sec');
      const nHead = el('div', 'rule-head');
      nHead.append(el('h3', '', '平行番外 · 本线程专属笔记'), el('span', 'soul-mini-tag is-parallel', '仅本线程生效'));
      notesSec.appendChild(nHead);
      const notes = Array.isArray(conv.qibanThreadNotes) ? conv.qibanThreadNotes : [];
      if (!notes.length) notesSec.appendChild(el('p', 'hint-text', '暂无本线程笔记。平行番外绝不写回全局记忆库。'));
      notes.forEach((txt, idx) => {
        const row = el('div', 'soul-note-row');
        row.appendChild(el('span', '', txt));
        const del = el('button', 'soul-field-del', '×'); del.type = 'button'; del.title = '移除笔记';
        del.onclick = () => { commitNotes(conv.id, notes.filter((_, i) => i !== idx)); render(); };
        row.appendChild(del);
        notesSec.appendChild(row);
      });
      const addForm = el('form', 'soul-add-form');
      const nInput = el('input', 'soul-add-key');
      nInput.type = 'text'; nInput.maxLength = 160; nInput.placeholder = '添加本线程番外笔记（最多 12 条）…';
      const nBtn = el('button', 'soul-add-btn', '＋添加'); nBtn.type = 'submit';
      addForm.onsubmit = e => {
        e.preventDefault();
        const val = nInput.value.trim().slice(0, 160);
        if (!val) return;
        commitNotes(conv.id, [...notes.filter(x => x !== val), val].slice(-12));
        render();
      };
      addForm.append(nInput, nBtn);
      notesSec.appendChild(addForm);
      body.appendChild(notesSec);
    }

    for (const facetId of FACET_ORDER) {
      const meta = FACET_META[facetId];
      const group = visible.filter(it => facetOf(it) === facetId).sort((a, b) => (b.weight || 0) - (a.weight || 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
      const sec = el('section', 'card-section soul-facet-sec');
      const sHead = el('div', 'rule-head');
      const titleBox = el('div', 'row-inline');
      titleBox.append(el('h3', '', `${meta.label} (${group.length})`), el('span', 'hint-text', meta.desc));
      const addBtn = el('button', 'btn', '＋新增'); addBtn.type = 'button';
      addBtn.onclick = () => { editingKey = `new:${facetId}`; render(); };
      sHead.append(titleBox, addBtn);
      sec.appendChild(sHead);
      if (editingKey === `new:${facetId}`) sec.appendChild(buildEditor(null, facetId, scope));
      if (!group.length && editingKey !== `new:${facetId}`) sec.appendChild(el('p', 'hint-text', `暂无${meta.label}记录。`));

      for (const item of group) {
        const card = el('article', 'soul-mem-card');
        if (editingKey === item.id) { card.appendChild(buildEditor(item, facetId, scope)); sec.appendChild(card); continue; }
        const cHead = el('div', 'rule-head');
        const badges = el('div', 'row-inline');
        badges.append(el('strong', 'soul-mem-title', item.title), el('span', `soul-src-badge ${isLockedMemory(item) ? 'is-locked' : ''}`, sourceLabel(item)));
        if (item.expiresAt > 0) badges.appendChild(el('span', 'conv-item-badge', fmtDaysLeft(item.expiresAt)));
        const acts = el('div', 'row-inline');
        const edBtn = el('button', 'btn', '编辑'); edBtn.type = 'button';
        edBtn.onclick = () => { editingKey = item.id; render(); };
        const delBtn = el('button', 'btn btn-danger', '删'); delBtn.type = 'button';
        delBtn.onclick = () => {
          if (!confirm(`确定删除「${item.title}」？将同时写入墓碑，防止后台融合重新复活。`)) return;
          deleteStructuredItem('memory', item.id, undefined, { byUser: true, character: ch });
          onStore?.(loadAppStore());
          flushNativeSettings();
          statusNote = `已删除「${item.title}」并写入墓碑防复活。`;
          render();
        };
        acts.append(edBtn, delBtn);
        cHead.append(badges, acts);
        card.append(cHead, el('p', 'soul-mem-body', item.content));
        if (item.why) card.appendChild(el('div', 'soul-mem-why', item.why.startsWith('因为') ? item.why : `因为：${item.why}`));
        sec.appendChild(card);
      }
      body.appendChild(sec);
    }

    panel.append(head, body);
    modal.replaceChildren(panel);
  };

  modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
  modal.hidden = false;
  render();
}
