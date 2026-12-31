/* Domain-isolated companion light reminders service (zero DOM, 100% isolated from office todos). */

import { isAssistantCharacter } from './companion_hub_service.js';
import {
  createAssistantTask,
  deleteAssistantTask,
  listAssistantTasks,
  updateAssistantTask
} from './assistant_task_client.js';
import { parseDueInputToMs } from './assistant_task_tools.js';

export const COMPANION_DOMAIN = 'companion';

export const QUICK_REMINDER_CHIPS = Object.freeze([
  { id: 'plus30m', label: '30 分钟后' },
  { id: 'tonight22', label: '今晚 22:00' },
  { id: 'tomorrow09', label: '明早 09:00' },
  { id: 'custom', label: '自定义时间' }
]);

export function resolveQuickReminderDueMs(chipId = 'plus30m', customInput = '', nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) return null;
  if (chipId === 'plus30m') return nowMs + 30 * 60_000;
  if (chipId === 'tonight22') {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 22, 0, 0, 0);
    if (d.getTime() <= nowMs) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  if (chipId === 'tomorrow09') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0).getTime();
  }
  return parseDueInputToMs(customInput, now);
}

export function buildCompanionToneCopy(characterName = '我', title = '', usePersonaTone = true) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return '';
  if (!usePersonaTone) return cleanTitle;
  const who = String(characterName || '我').trim() || '我';
  if (/^(?:记得|别忘了|该|快去)/.test(cleanTitle)) {
    return `${who}来轻轻提醒你：${cleanTitle}，忙完记得回来找我聊聊天。`;
  }
  return `${who}来轻轻提醒你，别忘了「${cleanTitle}」呀，我会在这里等你。`;
}

export function listCompanionReminders({ characterId = '', status = 'all' } = {}, opts = {}) {
  return listAssistantTasks({
    domain: COMPANION_DOMAIN,
    characterId: String(characterId || '').trim(),
    status,
    kind: 'all'
  }, opts);
}

export function createCompanionReminder({
  title = '',
  dueAtMs = null,
  character = null,
  sessionId = '',
  usePersonaTone = true,
  customToneNote = ''
} = {}, opts = {}) {
  if (isAssistantCharacter(character)) {
    throw new Error('办公助手角色不能创建伴侣轻提醒。');
  }
  const charId = String(character?.id || '').trim();
  const charName = String(character?.name || '').trim() || '伴侣';
  const notes = String(customToneNote || '').trim() || buildCompanionToneCopy(charName, title, usePersonaTone);
  return createAssistantTask({
    title,
    notes,
    kind: 'reminder',
    dueAtMs,
    repeatRule: 'none',
    sessionId: String(sessionId || '').trim(),
    domain: COMPANION_DOMAIN,
    characterId: charId,
    characterName: charName,
    syncToCalendar: false
  }, opts);
}

export function toggleCompanionReminderStatus(task, opts = {}) {
  const nextStatus = task?.status === 'done' ? 'pending' : 'done';
  return updateAssistantTask({ id: task?.id, status: nextStatus, domain: COMPANION_DOMAIN }, opts);
}

export function deleteCompanionReminder(id, opts = {}) {
  return deleteAssistantTask(id, { ...opts, domain: COMPANION_DOMAIN });
}
