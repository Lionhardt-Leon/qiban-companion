/* Thin UI dock bridge wiring assistant Tasks, Whitebox Memory, Folder KB & session jump. */

import { openAssistantTasksModal } from './ui_assistant_tasks.js';
import { openAssistantMemoryModal } from './ui_assistant_memory.js';
import { openAssistantKbModal } from './ui_kb_drawer.js';

export function createAssistantUiBridge({
  getStore,
  activeConv,
  getTasksModal,
  getMemoryModal,
  getKbModal = () => (typeof document === 'undefined' ? null : document.getElementById('assistant-kb-modal')),
  commitSwitch,
  renderHeaderAndToolbar,
  renderAll,
  showToast
}) {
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
    commitSwitch({ ...getStore(), activeConversationId: target.id }, { animating: false });
    renderAll?.();
    return true;
  };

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

  return {
    openTasks,
    openMemory,
    openKb,
    openSessionById,
    headerActions: { onOpenAssistTasks: openTasks, onOpenAssistMemory: openMemory, onOpenAssistKb: openKb },
    moreActions: { openAssistTasks: openTasks, openAssistMemory: openMemory, openAssistKb: openKb }
  };
}
