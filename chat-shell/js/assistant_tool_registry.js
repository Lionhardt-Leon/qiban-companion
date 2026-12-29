/* Unified Assistant Core local tool registry (Wave 4B doc/task/memory + Wave 4C folder KB, zero DOM). */

import { DOC_STATIC_PROTOCOL, buildDocLocalTools } from './doc_tool_handlers.js';
import { ASSISTANT_TASK_STATIC_PROTOCOL, buildAssistantTaskTools } from './assistant_task_tools.js';
import { ASSISTANT_MEMORY_STATIC_PROTOCOL, buildAssistantMemoryTools } from './assistant_memory_tools.js';
import { ASSISTANT_KB_STATIC_PROTOCOL, buildAssistantKbTools } from './assistant_kb_tools.js';

export const ASSISTANT_CORE_STATIC_PROTOCOL = Object.freeze([
  DOC_STATIC_PROTOCOL,
  ASSISTANT_TASK_STATIC_PROTOCOL,
  ASSISTANT_MEMORY_STATIC_PROTOCOL,
  ASSISTANT_KB_STATIC_PROTOCOL
].join('\n\n'));

export function isAssistantCoreToolsCapable() {
  const caps = globalThis.window?.QibanProfile?.capabilities;
  return Boolean(
    caps?.assistantTasks === true
    || caps?.assistantLongTermMemory === true
    || caps?.assistantDocGen === true
    || caps?.assistantFolderKb === true
    || caps?.nativeFileExport === true
  );
}

export function shouldEnableAssistantCoreTools({ conversation = null, nativeAvailable = null } = {}) {
  if (!conversation || conversation.type === 'group' || conversation.mode !== 'assistant') return false;
  return nativeAvailable === null ? isAssistantCoreToolsCapable() : Boolean(nativeAvailable);
}

export function buildAssistantCoreTools({
  conversation = null,
  store = null,
  storage = globalThis.localStorage,
  fetchImpl = globalThis.fetch,
  enabled = null
} = {}) {
  const allow = enabled === null ? shouldEnableAssistantCoreTools({ conversation }) : Boolean(enabled);
  if (!allow || !conversation || conversation.type === 'group' || conversation.mode !== 'assistant') {
    return [];
  }
  return [
    ...buildDocLocalTools({ conversation, enabled: true }),
    ...buildAssistantTaskTools({ conversation, storage, fetchImpl, enabled: true }),
    ...buildAssistantMemoryTools({ conversation, store, storage, fetchImpl, enabled: true }),
    ...buildAssistantKbTools({ conversation, storage, fetchImpl, enabled: true })
  ];
}
