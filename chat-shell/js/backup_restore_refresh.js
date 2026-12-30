/* Hot-refresh coordinator after `.qbackup` v2 restore: reloads in-memory settings,
 * frozen assistant memory/KB prompt caches, and assistant task caches without App restart (zero DOM). */

import { getSettings, saveSettings } from './settings.js';
import { hydrateAssistantCoreMemory, resetFrozenAssistantMemoryCache } from './assistant_memory_client.js';
import { resetFrozenAssistantKbCache } from './assistant_kb_client.js';
import { listAssistantTasks } from './assistant_task_client.js';

export async function refreshStateAfterBackupRestore({
  storage = globalThis.localStorage,
  restoredStoragePatch = null,
  memoryOpts = {},
  taskOpts = {},
  onSettingsRefreshed = null,
  onTasksRefreshed = null,
  onMemoryRefreshed = null,
  onThemeRefresh = null,
  onStoreRefresh = null
} = {}) {
  if (restoredStoragePatch && typeof restoredStoragePatch === 'object' && storage) {
    for (const [key, val] of Object.entries(restoredStoragePatch)) {
      try {
        if (val === null || val === undefined) {
          storage.removeItem?.(key);
        } else {
          storage.setItem?.(key, String(val));
        }
      } catch {}
    }
  }
  resetFrozenAssistantMemoryCache();
  resetFrozenAssistantKbCache();

  const freshSettings = saveSettings(getSettings(storage), storage);
  onSettingsRefreshed?.(freshSettings);

  const memRes = await hydrateAssistantCoreMemory({ storage, ...memoryOpts }).catch(() => ({ ok: false, items: [] }));
  onMemoryRefreshed?.(memRes);

  const taskRes = await listAssistantTasks({ status: 'all', kind: 'all' }, { storage, ...taskOpts })
    .catch(() => ({ ok: false, tasks: [], overdueCount: 0 }));
  onTasksRefreshed?.(taskRes);

  await onThemeRefresh?.();
  await onStoreRefresh?.();

  return {
    ok: true,
    settings: freshSettings,
    memoryItems: Array.isArray(memRes?.items) ? memRes.items : [],
    tasks: Array.isArray(taskRes?.tasks) ? taskRes.tasks : []
  };
}
