/* Pure RPG AI helpers: blueprint generation & one-click missing <rpg_state> backfill (zero DOM). */

import { getSettings, resolveBackgroundLightProvider } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';
import { RPG_SENSITIVITY_LEVELS, buildAiBlueprintPrompt, parseAiBlueprintJson } from './rpg_schema.js';
import { parseRpgStateBody, splitRpgBlocks } from './rpg_state.js';

export async function generateRpgBlueprintWithAi(description = '', {
  perspective = 'world', sourceChar = null, chatSettings = null,
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  const prompt = buildAiBlueprintPrompt(description, { perspective, sourceChar });
  const raw = await requestLlmCompletion({
    settings: chatSettings || getSettings(storage),
    messages: prompt,
    reasoningEffort: 'disabled',
    fetchImpl,
    body: { temperature: 0.5, max_tokens: 2400, stream: false, __qibanDepth0: false, __qibanDiagKind: 'summary', __qibanBackground: true }
  });
  return parseAiBlueprintJson(raw, { perspective, sourceChar });
}

export function buildRpgBackfillMessages({ campaign, currentState = {}, userText = '', assistantText = '' } = {}) {
  const sens = RPG_SENSITIVITY_LEVELS[campaign?.sensitivity] || RPG_SENSITIVITY_LEVELS.high;
  const fieldSpec = (campaign?.fields || []).map(f => {
    const cur = Array.isArray(currentState[f.key]) ? currentState[f.key].join('、') : String(currentState[f.key] ?? f.value ?? '');
    const hint = f.hint ? `（提示:${f.hint}）` : '';
    const extra = f.type === 'bar' ? `当前 ${cur}/${f.max}，用 +N/-N` : (f.type === 'counter' ? `当前 ${cur}${f.unit || ''}，用 +N/-N` : (f.type === 'tags' || f.type === 'list' ? `当前 [${cur}]，用 +单项, -旧项` : `当前「${cur || '-'}」，有变化用 =简短具象描写`));
    return `- ${f.label}：${extra}${hint}`;
  }).join('\n');
  return [
    {
      role: 'system',
      content: `你是 RPG 状态结算提取器。请仅根据最近两轮对话，提取应当发生的数值、情绪、穿着、身体部位与场景变化，只输出 <rpg_state>...</rpg_state> 块，不要输出任何正文或解释。\n步长参考（${sens.label}）：${sens.rule}\n受控字段：\n${fieldSpec}`
    },
    {
      role: 'user',
      content: `【上一轮玩家行动】\n${String(userText || '（无）').slice(0, 1200)}\n\n【最新一轮剧情回复】\n${String(assistantText || '').slice(0, 2400)}\n\n请只输出 <rpg_state>...</rpg_state>：`
    }
  ];
}

export async function backfillRpgStateWithAi({
  campaign, currentState = {}, userText = '', assistantText = '',
  chatSettings = null, advancedSettings = null, lightModel = '', useLightModel = true,
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  if (!campaign) throw new Error('未找到当前剧本配置');
  const messages = buildRpgBackfillMessages({ campaign, currentState, userText, assistantText });
  const baseSettings = chatSettings || getSettings(storage);
  const resolved = resolveBackgroundLightProvider(baseSettings, { lightModel, useLightModel, advancedSettings, storage });
  const raw = await requestLlmCompletion({
    settings: resolved.settings,
    provider: resolved.provider,
    messages,
    reasoningEffort: 'disabled',
    fetchImpl,
    body: { temperature: 0.2, max_tokens: 600, stream: false, __qibanDepth0: false, __qibanDiagKind: 'summary', __qibanBackground: true }
  });
  const split = splitRpgBlocks(raw, campaign.fields || []);
  const patch = split.patch || parseRpgStateBody(raw, campaign.fields || []);
  return { patch, raw, modelUsed: resolved.model, lightModelSwitched: resolved.switched };
}
