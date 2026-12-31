/* Unified Assistant Core local tool registry (Wave 4B doc/task/memory + Wave 4C folder KB, zero DOM). */

import { DOC_STATIC_PROTOCOL, buildDocLocalTools } from './doc_tool_handlers.js';
import { ASSISTANT_TASK_STATIC_PROTOCOL, buildAssistantTaskTools } from './assistant_task_tools.js';
import { ASSISTANT_MEMORY_STATIC_PROTOCOL, buildAssistantMemoryTools } from './assistant_memory_tools.js';
import { ASSISTANT_KB_STATIC_PROTOCOL, buildAssistantKbTools } from './assistant_kb_tools.js';

export const ASSISTANT_VIZ_STATIC_PROTOCOL = Object.freeze(
  '【办公主动可视化与组件协议】\n'
  + '1. 主动出图直觉：多对象/多方案数值对比主动输出 ```qiban-chart；架构/流程/结算机制拆解主动输出 ```qiban-widget（kind:"flow"）；实施计划/修改建议/核对清单主动输出 ```qiban-widget（kind:"checklist"）；指标结论对比表可用 kind:"info-card"。普通简短问答保持纯文本，绝不画蛇添足。\n'
  + '2. 图表与文档分界：用户要“直观一点/画图/柱状图/对比图”一律输出页面内 ```qiban-chart 或 ```qiban-widget，首轮直接给完整图无需反问；仅当用户明确要求导出或下载 Word/Excel 文档时，才调用 qiban_generate_document。\n'
  + '3. 图表极简零错写法（支持 controls 切模式映射或滑块 expr 公式，可用 x 与控件 id）：\n'
  + '```qiban-chart\n'
  + '{"schema":"qiban-chart/1","type":"bar","title":"方案对比","unit":"分","labels":["伤害","手感"],"controls":[{"id":"mode","type":"segmented","label":"版本","options":[{"label":"原版","value":"old"},{"label":"平衡","value":"new"}],"default":"old"}],"series":[{"entity":"甲","values":{"old":[5,4],"new":[3.5,3.8]}}]}\n'
  + '```\n'
  + '滑块重算可在 series 写 "expr":"round(x * rate, 1)"（x 自动取横轴数值）。'
);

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
  messageId = '',
  storage = globalThis.localStorage,
  fetchImpl = globalThis.fetch,
  enabled = null
} = {}) {
  const allow = enabled === null ? shouldEnableAssistantCoreTools({ conversation }) : Boolean(enabled);
  if (!allow || !conversation || conversation.type === 'group' || conversation.mode !== 'assistant') {
    return [];
  }
  return [
    ...buildDocLocalTools({ conversation, messageId, enabled: true }),
    ...buildAssistantTaskTools({ conversation, storage, fetchImpl, enabled: true }),
    ...buildAssistantMemoryTools({ conversation, store, storage, fetchImpl, enabled: true }),
    ...buildAssistantKbTools({ conversation, storage, fetchImpl, enabled: true })
  ];
}
