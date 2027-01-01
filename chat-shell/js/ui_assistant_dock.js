/* Thin UI dock bridge wiring assistant Tasks, Memory, Folder KB, Office Input Bar & `/` Slash Commands. */

import { saveAppStore } from './storage.js';
import { openOrCreateCharacterConversation } from './contacts_directory.js';
import { openOrEnsureBuiltinAssistantHome } from './office_assistant_persona.js';
import { openAssistantTasksModal } from './ui_assistant_tasks.js';
import { openAssistantMemoryModal } from './ui_assistant_memory.js';
import { openAssistantKbModal } from './ui_kb_drawer.js';
import { createOfficeInputBar } from './ui_office_input_bar.js';
import { createSlashCommandPicker } from './ui_slash_commands.js';

export function dismissOpenUiOverlays(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return;
  for (const el of doc.querySelectorAll?.('.sheet-backdrop') || []) {
    if (typeof el._qibanOnDismiss === 'function') el._qibanOnDismiss();
    el.hidden = true;
  }
  const gal = doc.getElementById?.('gal-overlay');
  if (gal) gal.hidden = true;
  const pop = doc.getElementById?.('composer-controls-popover');
  if (pop) pop.hidden = true;
  const slash = doc.getElementById?.('slash-popover');
  if (slash) slash.hidden = true;
  doc.getElementById?.('sidebar')?.classList?.remove?.('is-open');
  const bd = doc.getElementById?.('drawer-backdrop');
  if (bd) {
    bd.classList?.remove?.('is-open');
    bd.setAttribute?.('aria-hidden', 'true');
  }
}

export function createAssistantUiBridge({
  getStore,
  activeConv,
  getTasksModal,
  getMemoryModal,
  getKbModal = () => (typeof document === 'undefined' ? null : document.getElementById('assistant-kb-modal')),
  getPendingAttachments = null,
  addPendingAttachments = null,
  removePendingAttachment = null,
  attachmentState = null,
  onAttachmentsChanged = null,
  sendText = null,
  isBusy = () => false,
  commitSwitch,
  renderHeaderAndToolbar,
  renderAll,
  showToast
}) {
  let officeBar = null;
  let slashPicker = null;

  const activeCharacter = () => {
    const conv = activeConv?.();
    if (!conv || conv.type !== 'private') return null;
    return (getStore()?.characters || []).find(ch => ch.id === conv.memberIds?.[0]) || null;
  };

  const openSessionById = sid => {
    const target = (getStore()?.conversations || []).find(c => c.id === sid || c.qibanSessionId === sid);
    if (!target) {
      showToast?.('未找到对应的历史会话');
      return false;
    }
    dismissOpenUiOverlays();
    commitSwitch({ ...getStore(), activeConversationId: target.id }, { animating: false });
    renderAll?.();
    return true;
  };

  const openAssistantHome = () => {
    dismissOpenUiOverlays();
    const res = openOrEnsureBuiltinAssistantHome(getStore());
    if (!res.conversationId) {
      showToast?.('无法初始化默认办公助手会话');
      return false;
    }
    const nextStore = res.changed ? saveAppStore(res.store) : res.store;
    commitSwitch(nextStore, { animating: false });
    renderAll?.();
    return true;
  };

  const openCompanionChat = ({ characterId = '', sessionId = '' } = {}) => {
    const store = getStore();
    const cid = String(characterId || '').trim();
    const sid = String(sessionId || '').trim();
    const isCompanionConv = c => Boolean(c && c.type === 'private' && c.mode === 'companion');
    if (sid) {
      const exact = (store?.conversations || []).find(c => isCompanionConv(c) && (c.id === sid || c.qibanSessionId === sid));
      if (exact) {
        dismissOpenUiOverlays();
        commitSwitch({ ...store, activeConversationId: exact.id }, { animating: false });
        renderAll?.();
        return true;
      }
    }
    const ch = (store?.characters || []).find(c => (
      c && c.mode !== 'assistant' && c.isBuiltinAssistant !== true
      && (c.id === cid || (c.qibanId && c.qibanId === cid))
    ));
    if (!ch) {
      showToast?.('未找到对应的伴侣角色会话');
      return false;
    }
    const opened = openOrCreateCharacterConversation(store, ch.id);
    if (!opened.conversationId) return false;
    const nextStore = opened.created ? saveAppStore(opened.store) : opened.store;
    dismissOpenUiOverlays();
    commitSwitch(nextStore, { animating: false });
    renderAll?.();
    return true;
  };

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('qiban-open-companion-chat', ev => {
      openCompanionChat(ev?.detail || {});
    });
  }

  const openTasks = () => openAssistantTasksModal(getTasksModal(), {
    getActiveConv: activeConv,
    onJumpSession: openSessionById,
    showToast
  });

  const openMemory = () => openAssistantMemoryModal(getMemoryModal(), {
    showToast,
    onUpdated: renderHeaderAndToolbar
  });

  const openKb = () => openAssistantKbModal(getKbModal(), {
    getActiveConv: activeConv,
    getCharacter: activeCharacter,
    onUpdated: renderHeaderAndToolbar,
    showToast
  });

  const readPending = () => (typeof getPendingAttachments === 'function'
    ? getPendingAttachments()
    : (attachmentState?.pendingAttachments || []));
  const appendPending = list => {
    if (typeof addPendingAttachments === 'function') {
      addPendingAttachments(list);
      return;
    }
    if (attachmentState && Array.isArray(list) && list.length) {
      attachmentState.pendingAttachments.push(...list);
      onAttachmentsChanged?.();
    }
  };
  const dropPending = id => {
    if (typeof removePendingAttachment === 'function') {
      removePendingAttachment(id);
      return;
    }
    if (attachmentState) {
      attachmentState.pendingAttachments = attachmentState.pendingAttachments.filter(x => x.id !== id);
      onAttachmentsChanged?.();
    }
  };

  const bindOfficeInput = inputEl => {
    if (typeof document === 'undefined' || !inputEl) return;
    slashPicker = createSlashCommandPicker({
      popoverEl: document.getElementById('slash-popover'),
      inputEl,
      isOfficeMode: () => activeConv?.()?.mode === 'assistant',
      onTriggerOcr: () => { officeBar?.triggerOcr?.(); },
      showToast
    });
    officeBar = createOfficeInputBar({
      barEl: document.getElementById('office-input-bar'),
      modalEl: document.getElementById('office-input-modal'),
      inputEl,
      getActiveConv: activeConv,
      getPendingAttachments: readPending,
      addAttachments: appendPending,
      removeAttachment: dropPending,
      onSendPrompt: prompt => {
        if (isBusy?.()) {
          showToast?.('请等待当前生成完成');
          return;
        }
        void sendText?.(prompt);
      },
      onToggleSlash: () => slashPicker?.toggleMenu?.(),
      showToast
    });
    officeBar.render();
  };

  const syncOfficeInput = () => {
    officeBar?.render?.();
    if (activeConv?.()?.mode !== 'assistant') slashPicker?.hide?.();
  };

  return {
    openTasks,
    openMemory,
    openKb,
    openSessionById,
    openAssistantHome,
    openCompanionChat,
    bindOfficeInput,
    syncOfficeInput,
    handleComposerKeyDown: e => Boolean(slashPicker?.handleKeyDown?.(e)),
    hideOfficePopovers: () => { slashPicker?.hide?.(); officeBar?.stopVoice?.(); },
    stopOfficeVoice: () => officeBar?.stopVoice?.(),
    headerActions: { onOpenAssistTasks: openTasks, onOpenAssistMemory: openMemory, onOpenAssistKb: openKb },
    moreActions: { openAssistTasks: openTasks, openAssistMemory: openMemory, openAssistKb: openKb }
  };
}
