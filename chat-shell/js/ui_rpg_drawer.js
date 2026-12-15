/* Independent RPG Campaigns & Save Slots drawer tab (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { getConversationMessages, saveAppStore } from './storage.js';
import {
  RPG_DIFFICULTY_WORLD,
  RPG_PRESETS,
  createCampaignFromPreset,
  importCampaignBlueprintJson
} from './rpg_schema.js';
import {
  createRpgCampaignSession,
  deleteRpgCampaign,
  deleteRpgSlot,
  listRpgCampaigns,
  listRpgSlotsForCampaign,
  resolveRpgContext
} from './rpg_store.js';
import { launchParallelRpgForCharacter, openRpgStudioModal } from './ui_rpg_studio.js';
import { archiveCurrentRpgAct, exportActiveRpgBlueprint, openRpgHudTab, renderRpgHudBar } from './ui_rpg_hud.js';
import { consumePendingDiceCheck, renderRpgControls } from './ui_rpg_controls.js';

export function renderRpgDrawer(listEl, {
  store, searchQuery = '', onSelectConv, onStoreMutated, onOpenStudio, showToast
} = {}) {
  if (!listEl || !store) return;
  const q = String(searchQuery || '').trim().toLowerCase();
  const campaigns = listRpgCampaigns().filter(c => !q || `${c.title} ${c.worldSetting} ${c.sourceCharSnapshot?.name || ''}`.toLowerCase().includes(q));

  const presetsHtml = RPG_PRESETS.map(p => `<button type="button" class="rpg-preset-card" data-rpg-preset="${escapeHtml(p.id)}">
    <strong>${escapeHtml(p.name)}</strong><span>${escapeHtml(p.subtitle)}</span>
  </button>`).join('');

  const campsHtml = campaigns.map(camp => {
    const slots = listRpgSlotsForCampaign(camp.id);
    const diffLabel = RPG_DIFFICULTY_WORLD[camp.difficulty?.world]?.label || '标准';
    const perspLabel = camp.perspective === 'duo' ? '伴侣双人' : '世界GM';
    const charTag = camp.sourceCharSnapshot?.name ? `<span class="conv-item-badge">平行·${escapeHtml(camp.sourceCharSnapshot.name)}</span>` : '';
    const slotRows = slots.map(sl => {
      const msgCount = getConversationMessages(store, sl.conversationId).length;
      const active = sl.conversationId === store.activeConversationId;
      return `<div class="rpg-slot-row">
        <button type="button" class="rpg-slot-btn ${active ? 'is-active' : ''}" data-rpg-open="${escapeHtml(sl.conversationId)}">
          <span>${escapeHtml(sl.title)}</span><span class="hint-text">${msgCount}条</span>
        </button>
        <button type="button" class="btn btn-danger" data-rpg-delslot="${escapeHtml(sl.id)}" title="删除此存档槽">×</button>
      </div>`;
    }).join('');
    return `<div class="rpg-camp-card" role="listitem">
      <div class="rpg-camp-top">
        <span class="rpg-camp-title">${escapeHtml(camp.title)}</span>
        <div class="row-inline">
          <button type="button" class="btn" data-rpg-edit="${escapeHtml(camp.id)}">工作台</button>
          <button type="button" class="btn" data-rpg-newslot="${escapeHtml(camp.id)}">＋存档</button>
          <button type="button" class="btn btn-danger" data-rpg-delcamp="${escapeHtml(camp.id)}">删</button>
        </div>
      </div>
      <div class="rpg-camp-meta">
        <span class="conv-item-badge">${perspLabel}</span>
        <span class="conv-item-badge">${diffLabel}</span>
        <span class="conv-item-badge">${(camp.fields || []).length}字段</span>
        ${charTag}
      </div>
      <div class="rpg-slot-list">${slotRows || '<p class="hint-text">暂无存档槽，点「＋存档」开启。</p>'}</div>
    </div>`;
  }).join('');

  listEl.innerHTML = `<div class="rpg-drawer-head">
      <button type="button" class="btn btn-primary" data-rpg-new>＋ 新建世界剧本</button>
      <button type="button" class="btn" data-rpg-import>导入蓝图 JSON</button>
    </div>
    <div class="dir-section-title">开箱预设（一键复制开局）</div>
    <div class="rpg-preset-grid">${presetsHtml}</div>
    <div class="dir-section-title">我的剧本与多存档（${campaigns.length}）</div>
    ${campsHtml || '<p class="hint-text" style="padding:10px">还没有剧本，可点上方预设一键开局，或新建纯自定义世界。</p>'}`;

  listEl.onclick = e => {
    const newBtn = e.target.closest?.('[data-rpg-new]');
    if (newBtn) { onOpenStudio?.(null); return; }

    const impBtn = e.target.closest?.('[data-rpg-import]');
    if (impBtn) {
      const raw = prompt('粘贴剧本蓝图 JSON：');
      if (!raw || !raw.trim()) return;
      try {
        const imported = importCampaignBlueprintJson(raw);
        const res = createRpgCampaignSession({ appStore: store, campaign: imported, slotTitle: '存档 1' });
        const saved = saveAppStore(res.appStore);
        onStoreMutated?.(saved);
        showToast?.(`已导入剧本「${imported.title}」并创建存档`);
      } catch (err) {
        showToast?.(`导入失败：${err?.message || err}`);
      }
      return;
    }

    const presetBtn = e.target.closest?.('[data-rpg-preset]');
    if (presetBtn) {
      const camp = createCampaignFromPreset(presetBtn.dataset.rpgPreset);
      const res = createRpgCampaignSession({ appStore: store, campaign: camp, slotTitle: '存档 1' });
      const saved = saveAppStore(res.appStore);
      onStoreMutated?.(saved);
      showToast?.(`已开启「${camp.title}」新剧本`);
      return;
    }

    const openBtn = e.target.closest?.('[data-rpg-open]');
    if (openBtn) { onSelectConv?.(openBtn.dataset.rpgOpen); return; }

    const editBtn = e.target.closest?.('[data-rpg-edit]');
    if (editBtn) {
      const target = campaigns.find(c => c.id === editBtn.dataset.rpgEdit);
      if (target) onOpenStudio?.(target);
      return;
    }

    const slotBtn = e.target.closest?.('[data-rpg-newslot]');
    if (slotBtn) {
      const target = campaigns.find(c => c.id === slotBtn.dataset.rpgNewslot);
      if (!target) return;
      const existing = listRpgSlotsForCampaign(target.id);
      const res = createRpgCampaignSession({ appStore: store, campaign: target, slotTitle: `存档 ${existing.length + 1}` });
      const saved = saveAppStore(res.appStore);
      onStoreMutated?.(saved);
      showToast?.(`已为「${target.title}」开启 ${res.slot.title}`);
      return;
    }

    const delSlotBtn = e.target.closest?.('[data-rpg-delslot]');
    if (delSlotBtn) {
      if (!confirm('确定删除该存档槽及其对话记录？蓝图本身仍会保留。')) return;
      const { removed } = deleteRpgSlot(delSlotBtn.dataset.rpgDelslot);
      if (removed?.conversationId) {
        const nextConvs = (store.conversations || []).filter(c => c.id !== removed.conversationId);
        const nextMsgs = { ...(store.messages || {}) };
        delete nextMsgs[removed.conversationId];
        const activeId = store.activeConversationId === removed.conversationId ? (nextConvs[0]?.id || '') : store.activeConversationId;
        onStoreMutated?.(saveAppStore({ ...store, conversations: nextConvs, messages: nextMsgs, activeConversationId: activeId }));
      } else {
        onStoreMutated?.(store);
      }
      showToast?.('已删除存档槽');
      return;
    }

    const delCampBtn = e.target.closest?.('[data-rpg-delcamp]');
    if (delCampBtn) {
      if (!confirm('确定删除整个剧本蓝图及其全部存档槽与独立检索索引？')) return;
      const { removedConvIds } = deleteRpgCampaign(delCampBtn.dataset.rpgDelcamp);
      const rmSet = new Set(removedConvIds);
      const nextConvs = (store.conversations || []).filter(c => !rmSet.has(c.id));
      const nextMsgs = { ...(store.messages || {}) };
      for (const cid of removedConvIds) delete nextMsgs[cid];
      const activeId = rmSet.has(store.activeConversationId) ? (nextConvs[0]?.id || '') : store.activeConversationId;
      onStoreMutated?.(saveAppStore({ ...store, conversations: nextConvs, messages: nextMsgs, activeConversationId: activeId }));
      showToast?.('已删除剧本与专属索引');
    }
  };
}

export function createRpgUiBridge({ getStore, setStore, activeConv, convChar, getModal, getHudBar, isBusy, sendText, toggleDrawer, renderAll, showToast }) {
  const onLaunched = next => { setStore(next); toggleDrawer(false); renderAll(); };
  const openStudio = (camp = null) => openRpgStudioModal(getModal(), { existingCampaign: camp, getStore, onSaved: renderAll, onLaunched, showToast });
  return {
    renderDrawer: (listEl, { searchQuery, onSelectConv }) => renderRpgDrawer(listEl, { store: getStore(), searchQuery, onSelectConv, onStoreMutated: onLaunched, onOpenStudio: openStudio, showToast }),
    renderHud: () => {
      const store = getStore(), conv = activeConv();
      renderRpgHudBar(getHudBar(), { store, conv, onOpenStudio: () => openStudio(resolveRpgContext(conv).campaign), onStoreMutated: next => { setStore(next); renderAll(); }, onUpdated: renderAll, showToast });
      renderRpgControls({ conv, store, busy: Boolean(isBusy?.()), onSendChoice: t => { if (!isBusy?.()) void sendText?.(t); }, showToast });
    },
    consumePendingDice: convId => consumePendingDiceCheck(convId),
    moreActions: {
      openRpgStudio: () => openStudio(resolveRpgContext(activeConv()).campaign),
      openRpgStatus: () => openRpgHudTab('status'),
      openRpgWorld: () => openRpgHudTab('chronicle'),
      onRpgArchiveAct: () => archiveCurrentRpgAct({ store: getStore(), conv: activeConv(), onUpdated: renderAll, showToast }),
      onRpgExport: () => void exportActiveRpgBlueprint({ conv: activeConv(), showToast }),
      onStartParallelRpg: () => launchParallelRpgForCharacter({ modal: getModal(), character: convChar(activeConv()), getStore, onLaunched, showToast })
    }
  };
}
