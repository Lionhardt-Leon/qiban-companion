/* Pure RPG system prompt (epoch-frozen), forced settlement tail, dice enforcement & threshold lorebook (zero DOM). */

import { buildWeightedQueryWindow, scoreItemAgainstWindow } from '../adapter/kb-memory-core.js';
import { clearRecallCooldown, getRecallCooldownSets, recallCooldownKey, recordRecallCooldown, searchUnifiedMemory } from '../adapter/kv-cache.js';
import { shortHash } from './soul_store.js';
import { RPG_DIFFICULTY_PACING, RPG_DIFFICULTY_WORLD, RPG_SENSITIVITY_LEVELS, readGlobalUserPersona, replaceRpgMacros, resolveRpgActorNames } from './rpg_schema.js';
import { deriveRpgState, evaluateRpgThreshold } from './rpg_state.js';
import { getRpgDefaultSystemPrompt, listRpgCampaigns, listRpgSlotsForCampaign, resolveRpgContext, upsertRpgSlot } from './rpg_store.js';
import { parseDiceCheckTag } from './rpg_dice.js';
import { backfillRpgStateWithAi, generateRpgBlueprintWithAi } from './rpg_ai.js';

export { backfillRpgStateWithAi, generateRpgBlueprintWithAi, replaceRpgMacros };
export const RPG_LEDGER_MAX_CHARS = 300;
const RPG_KB_TAIL_MAX_CHARS = 1200;
const normPromptSig = s => String(s || '').replace(/\s+/g, ' ').trim();

function resolveTopCustomPrompts(campaign, storage, sub) {
  const core = sub(String(campaign?.coreSystemPrompt || '').trim() || getRpgDefaultSystemPrompt(storage)).trim();
  const style = sub(String(campaign?.styleOverride?.customPrompt || '').trim()).trim();
  const seen = new Set(), items = [];
  for (const part of [core, style]) { const sig = normPromptSig(part); if (sig && !seen.has(sig)) { seen.add(sig); items.push(part); } }
  return { items, seen };
}

function formatFieldProtocolLine(f) {
  const hint = f.hint ? `｜更新指引：${f.hint}` : '';
  if (f.type === 'bar') {
    const rules = [
      f.lowThreshold != null && f.lowRule ? `≤${f.lowThreshold}:${f.lowRule}` : '',
      f.highThreshold != null && f.highRule ? `≥${f.highThreshold}:${f.highRule}` : ''
    ].filter(Boolean).join('；');
    return `- ${f.label}（进度条 ${f.min}~${f.max}，+N/-N/=值）${rules ? `｜阈值：${rules}` : ''}${hint}`;
  }
  if (f.type === 'counter') return `- ${f.label}（数值${f.unit ? `/${f.unit}` : ''}，+N/-N/=值）${hint}`;
  if (f.type === 'tags' || f.type === 'list') return `- ${f.label}（${f.type === 'tags' ? '单项词条' : '列表'}，+新增, -移除）${hint}`;
  return `- ${f.label}（文本，=简短具象描写）${hint}`;
}

function buildPersonaBlocks(campaign, charName, userName, sub) {
  const globalUser = readGlobalUserPersona(), pp = campaign.playerPersona || {};
  const playerBlock = `【主角档案】\n${[`- 称呼：${userName}`, (pp.identity || globalUser.identity) ? `- 身份背景：${sub(pp.identity || globalUser.identity)}` : '', pp.traits ? `- 性格外貌：${sub(pp.traits)}` : '', pp.relation ? `- 与核心角色关系：${sub(pp.relation)}` : ''].filter(Boolean).join('\n')}`;
  const isDuo = campaign.perspective === 'duo', snap = campaign.sourceCharSnapshot || null, pt = campaign.partnerPersona || {};
  let castBlock = '';
  if (isDuo && (snap || pt.name || pt.prompt || pt.personality || pt.appearance)) {
    const pName = pt.name || snap?.name || charName;
    castBlock = [`【对方角色档案（${pName}）】`, pt.appearance ? `- 外貌特征：${sub(pt.appearance)}` : '', pt.outfit ? `- 初始衣着：${sub(pt.outfit)}` : '', pt.personality ? `- 性格与核心设定：${sub(pt.personality)}` : '', pt.prompt ? `【角色基础底色（仅本平行剧本静态底色）】\n${sub(pt.prompt.slice(0, 12_000))}` : '', (!campaign.worldSetting && snap) ? '- 承接原则：完整延续该角色原本的世界观、时代背景与衣着气质，严禁擅自改写成现代都市同居场景。' : ''].filter(Boolean).join('\n');
  } else if (Array.isArray(campaign.cast) && campaign.cast.length) {
    castBlock = `【核心角色 / 初始 NPC 设定】\n${campaign.cast.map(c => `- ${[c.name, c.relation ? `关系:${sub(c.relation)}` : '', c.appearance ? `外貌:${sub(c.appearance)}` : '', c.personality ? `性格:${sub(c.personality)}` : '', c.outfit ? `穿着:${sub(c.outfit)}` : ''].filter(Boolean).join('｜')}`).join('\n')}`;
  }
  return { userName, playerBlock, castBlock };
}

function buildStaticBlocksText(campaign, slot, storage = globalThis.localStorage) {
  const isDuo = campaign.perspective === 'duo';
  const { charName, userName } = resolveRpgActorNames(campaign);
  const sub = t => replaceRpgMacros(t, charName, userName);
  const { items: topItems, seen: topSigs } = resolveTopCustomPrompts(campaign, storage, sub);
  const topPriorityBlock = topItems.length
    ? `【最高优先级：用户自定义核心系统提示词与叙事覆盖（高于以下所有默认模板规则，冲突时一律严格以此段为准）】\n${topItems.join('\n\n')}`
    : '';
  const { playerBlock, castBlock } = buildPersonaBlocks(campaign, charName, userName, sub);
  const roleLine = isDuo
    ? `【剧本视角：伴侣双人平行世界】\n你将在本平行剧本中扮演「${charName}」，与「${userName}」展开独立于现实主线的平行互动与冒险。`
    : `【剧本视角：世界冒险 GM】\n你是严谨而富有沉浸感的世界主持人（GM），统筹「${campaign.title}」中的场景、NPC、因果与环境变化，引导「${userName}」推进冒险。`;
  const worldSub = sub(campaign.worldSetting || '').trim();
  const worldLine = worldSub && !topSigs.has(normPromptSig(worldSub)) ? `【世界观与背景】\n${worldSub}` : '';
  const worldBlock = [roleLine, worldLine, playerBlock, castBlock].filter(Boolean).join('\n\n');

  const wDiff = RPG_DIFFICULTY_WORLD[campaign.difficulty?.world] || RPG_DIFFICULTY_WORLD.standard;
  const pDiff = RPG_DIFFICULTY_PACING[campaign.difficulty?.pacing] || RPG_DIFFICULTY_PACING.slowburn;
  const sens = RPG_SENSITIVITY_LEVELS[campaign.sensitivity] || RPG_SENSITIVITY_LEVELS.high;
  const diffBlock = `【双轴难度与数值灵敏度】\n- 轴A 世界生存难度（${wDiff.label}）：${wDiff.rule}\n- 轴B 关系与剧情阻力（${pDiff.label}）：${pDiff.rule}\n- 数值灵敏度（${sens.label}）：${sens.rule}`;

  const grouped = [['partner', '对方专属'], ['player', '主角专属'], ['shared', '公共场景']].map(([ow, title]) => {
    const list = (campaign.fields || []).filter(f => f.owner === ow);
    return list.length ? `### ${title}\n${list.map(formatFieldProtocolLine).join('\n')}` : '';
  }).filter(Boolean).join('\n');
  const choicesRule = campaign.choicesEnabled !== false
    ? `\n4. 若剧情出现自然分岔，可在回复最末尾附带 2~3 条简短行动灵感（每行 1 条，不超过 24 字）：\n<rpg_choices>\n1. 灵感一\n2. 灵感二\n</rpg_choices>`
    : '';
  const settleBlock = `【叙事与结算硬分离】
1. 正文严禁出现阿拉伯数字结算、属性面板或括号数值播报，所有数值与状态变化必须转化为自然的文学与感官描写。
2. 每轮回复最末尾必须另起一行输出隐藏结算块（绝不可静默省略；有互动即按灵敏度如实结算）：
<rpg_state>
字段名: +8 或 -5 或 =简短具象状态 或 +新词条, -旧词条
</rpg_state>
3. 文本/部位字段只要剧情涉及对应接触、动作、衣着或神态变化，必须立即更新为简短具象描写（替换初始“-”）。本剧本受控字段：
${grouped}${choicesRule}`;

  const st = campaign.styleOverride || {};
  const styleParts = ['【叙事风格与节奏规则】'];
  if (st.pacingDualSpeed !== false) styleParts.push('- 双速叙事节奏：日常过渡保持简练；进入高张力冲突、关键抉择或亲密互动时，自动切入细腻慢镜头，铺陈感官、动作与心理细节。');
  if (st.noSkipTime !== false) styleParts.push('- 禁止擅自快进时间、一笔带过关键过程或跳过正在进行的互动。');
  if (st.noGodMod !== false) styleParts.push(`- 禁止替「${userName}」做决定、代说台词或强行推进其行动结果。`);
  if (st.tone) styleParts.push(`- 叙事基调：${sub(st.tone)}`);
  const styleBlock = styleParts.join('\n');

  const staticKb = (campaign.kbEntries || [])
    .filter(e => e && e.enabled !== false && e.activation === 'static' && e.content)
    .sort((a, b) => (b.weight || 0) - (a.weight || 0)).slice(0, 12).map(e => `- [${sub(e.title)}] ${sub(e.content)}`);
  const wm = slot?.worldMemory || campaign.worldMemory || {};
  const wmLines = [
    wm.chronicle ? `### 世界编年史\n${sub(wm.chronicle)}` : '',
    wm.npcs ? `### NPC 人物志\n${sub(wm.npcs)}` : '',
    wm.milestones ? `### 关键里程碑与刻痕\n${sub(wm.milestones)}` : ''
  ].filter(Boolean);
  const loreBlock = [
    staticKb.length ? `【常驻世界书（锁定规则）】\n${staticKb.join('\n')}` : '',
    wmLines.length ? `【世界记忆账本（冻结纪元快照）】\n${wmLines.join('\n\n')}` : ''
  ].filter(Boolean).join('\n\n');

  return [topPriorityBlock, worldBlock, diffBlock, settleBlock, styleBlock, loreBlock].filter(Boolean).join('\n\n');
}

export function ensureRpgEpoch({ campaign, slot = null, storage = globalThis.localStorage, force = false } = {}) {
  if (!campaign) return { text: '', epoch: null, refreshed: false };
  if (!force && slot?.rpgEpoch?.text && slot.rpgEpoch.stale !== true) {
    return { text: slot.rpgEpoch.text, epoch: slot.rpgEpoch, refreshed: false };
  }
  const text = buildStaticBlocksText(campaign, slot, storage);
  const epoch = { rev: shortHash(text), builtAt: Date.now(), text };
  if (slot) {
    const updatedSlot = { ...slot, rpgEpoch: epoch };
    delete updatedSlot.frozenSystemPrompt;
    if (!Object.isFrozen(slot)) { slot.rpgEpoch = epoch; delete slot.frozenSystemPrompt; }
    if (storage) upsertRpgSlot(updatedSlot, storage);
  }
  return { text, epoch, refreshed: true };
}

export function refreshCampaignEpochs(campaign, storage = globalThis.localStorage) {
  if (!campaign?.id) return 0;
  const slots = listRpgSlotsForCampaign(campaign.id, storage);
  for (const slot of slots) ensureRpgEpoch({ campaign, slot, storage, force: true });
  return slots.length;
}

export function refreshAllRpgEpochs(storage = globalThis.localStorage) {
  let count = 0;
  for (const camp of listRpgCampaigns(storage)) count += refreshCampaignEpochs(camp, storage);
  return count;
}

export function buildRpgSystemPrompt({ conversation, campaign = null, slot = null, storage = globalThis.localStorage, force = false } = {}) {
  const resolved = campaign ? { campaign, slot } : resolveRpgContext(conversation, storage);
  if (!resolved.campaign) return '你是 RPG 剧本主持人。请以沉浸叙事推进剧情，严禁在正文报数字；状态变动请写在末尾 <rpg_state>...</rpg_state> 中。';
  return ensureRpgEpoch({ campaign: resolved.campaign, slot: resolved.slot, storage, force }).text;
}

export function formatRpgLedgerTail(campaign, derivedState = {}, slot = null) {
  if (!campaign) return '';
  const parts = [];
  const clockField = (campaign.fields || []).find(f => f.key === 'clock' || f.label === '时辰');
  const clockVal = clockField ? String(derivedState[clockField.key] ?? clockField.value ?? '').trim() : '';
  if (clockVal) parts.push(`时辰:${clockVal}`);
  else if (slot?.inGameClock?.day) parts.push(`第${slot.inGameClock.day}日${slot.inGameClock.timeOfDay ? '·' + slot.inGameClock.timeOfDay : ''}`);
  for (const f of campaign.fields || []) {
    if (clockField && f.key === clockField.key) continue;
    const v = derivedState[f.key];
    if (f.type === 'bar') parts.push(`${f.label}:${v}/${f.max}`);
    else if (f.type === 'counter') parts.push(`${f.label}:${v}${f.unit || ''}`);
    else if (f.type === 'tags' || f.type === 'list') {
      const arr = Array.isArray(v) ? v : [];
      if (arr.length) parts.push(`${f.label}:${arr.slice(0, 5).join('、')}`);
    } else if (String(v || '').trim()) parts.push(`${f.label}:${String(v).trim().slice(0, 24)}`);
  }
  const head = '【剧本实时账本（严禁正文报数，变动落末尾<rpg_state>）】\n';
  const bodyBudget = Math.max(40, RPG_LEDGER_MAX_CHARS - head.length);
  let body = parts.join('｜');
  if (body.length > bodyBudget) body = `${body.slice(0, bodyBudget - 1).trimEnd()}…`;
  return `${head}${body}`;
}

export function buildRpgSettlementTail(campaign) {
  if (!campaign?.fields?.length) return '';
  const sens = RPG_SENSITIVITY_LEVELS[campaign.sensitivity] || RPG_SENSITIVITY_LEVELS.high;
  const rawGroups = [['partner', '对方'], ['player', '主角'], ['shared', '公共']].map(([ow, lbl]) => {
    const items = campaign.fields.filter(f => f.owner === ow).map(f => (f.hint ? `${f.label}(${f.hint.slice(0, 22)})` : f.label));
    return items.length ? `${lbl}：${items.join('、')}` : '';
  }).filter(Boolean).join('；');
  const groups = rawGroups.length > 360 ? `${rawGroups.slice(0, 359)}…` : rawGroups;
  const slowNote = campaign.difficulty?.pacing === 'slowburn'
    ? '\n- 注意：拉扯慢热只体现在角色言行克制与防线过渡，内心悸动、羞耻及身体部位反馈反而应随试探敏锐变化。'
    : '';
  return `【本轮结算强制清单】
- 每轮回复末尾必须输出 <rpg_state>...</rpg_state>，绝不可静默省略！
- 维护字段：${groups}
- 步长标尺（${sens.label}）：${sens.rule}；文本/部位字段只要涉及接触、动作或神态变化，立即更新为简短具象描写（替换“-”）。${slowNote}`;
}

export function buildDiceCheckEnforcementTail(query = '', campaign = null) {
  const parsed = parseDiceCheckTag(query);
  if (!parsed) return '';
  const fields = campaign?.fields || [];
  const matchedField = parsed.subjectParts.map(p => fields.find(f => f.label === p || f.key === p || (f.aliases || []).includes(p))).find(Boolean);
  const fieldNote = matchedField ? `关联字段「${matchedField.label}」必须按本档位如实增减；` : '';
  return `【强制检定结算指令】本轮触发「${parsed.subject}」（1d100=${parsed.roll ?? '?'}，结果：${parsed.tierLabel}）。${fieldNote}剧情结果与 <rpg_state> 必须严格落地：${parsed.rule}（绝不可无视检定或给零变化）。`;
}

export function selectRpgDynamicKb({ campaign, derivedState = {}, query = '', history = [], excludeIds = null } = {}) {
  const entries = (campaign?.kbEntries || []).filter(e => e && e.enabled !== false && e.content);
  const excludeSet = excludeIds instanceof Set ? excludeIds : (Array.isArray(excludeIds) && excludeIds.length ? new Set(excludeIds.map(String)) : null);
  const thresholdHits = [], keywordScored = [], win = buildWeightedQueryWindow(query, history);
  for (const e of entries) {
    if (e.activation === 'threshold') { if (evaluateRpgThreshold(e.threshold, derivedState, campaign.fields)) thresholdHits.push(e); }
    else if (e.activation === 'keyword' && !excludeSet?.has(String(e.id || ''))) { const s = scoreItemAgainstWindow(e, win); if (s.score > 0) keywordScored.push({ item: e, score: s.finalScore }); }
  }
  thresholdHits.sort((a, b) => (b.weight || 0) - (a.weight || 0));
  keywordScored.sort((a, b) => b.score - a.score || (b.item.weight || 0) - (a.item.weight || 0));
  return { thresholdEntries: thresholdHits.slice(0, 4), keywordEntries: keywordScored.slice(0, 5).map(x => x.item) };
}

export function resolveRpgLensSlot(campaign, derivedState = {}, slot = null, { storage = globalThis.localStorage } = {}) {
  const lens = campaign?.lensSlot;
  if (!lens || !String(lens.content || '').trim() || slot?.lensEnabled === false) return { active: false, reason: '', text: '' };
  const { charName, userName } = resolveRpgActorNames(campaign);
  const sub = t => replaceRpgMacros(t, charName, userName);
  const content = sub(lens.content).trim();
  const { seen: topSigs } = resolveTopCustomPrompts(campaign, storage, sub);
  if (topSigs.has(normPromptSig(content))) return { active: false, reason: 'deduped', text: '' };
  if (slot?.lensEnabled === true || lens.enabled === true) return { active: true, reason: 'manual', text: `【本轮剧本镜头特写】\n${content}` };
  if (lens.autoTriggerField && evaluateRpgThreshold({ fieldKey: lens.autoTriggerField, op: lens.autoTriggerOp || '>=', value: lens.autoTriggerValue }, derivedState, campaign.fields)) {
    return { active: true, reason: 'threshold', text: `【本轮剧本镜头特写（阈值自动触发）】\n${content}` };
  }
  return { active: false, reason: '', text: '' };
}

export async function buildRpgDynamicTail({
  conversation, campaign = null, slot = null, messages = [], query = '', userMessage = null,
  searchMemory = searchUnifiedMemory, storage = globalThis.localStorage
} = {}) {
  const resolved = campaign ? { campaign, slot } : resolveRpgContext(conversation, storage), camp = resolved.campaign;
  if (!camp) return [];
  const { charName, userName } = resolveRpgActorNames(camp), sub = t => replaceRpgMacros(t, charName, userName);
  const { items: topItems } = resolveTopCustomPrompts(camp, storage, sub);
  const { state: derived } = deriveRpgState({ campaign: camp, slot: resolved.slot, messages });
  const rpgScope = `rpg:${camp.id}`, cdKey = recallCooldownKey(conversation, rpgScope), curId = String(userMessage?.id || '');
  const sumAnchor = String(conversation?.qibanSummaryUpToId || '') || String(conversation?.qibanSummaryUpdatedAt || '');
  const cd = getRecallCooldownSets(cdKey, { prior: messages, currentMsgId: curId, summaryAnchor: sumAnchor, scope: rpgScope });
  const { thresholdEntries, keywordEntries } = selectRpgDynamicKb({ campaign: camp, derivedState: derived, query, history: messages, excludeIds: cd.kbIds });
  const fmtKb = (title, list) => {
    if (!list.length) return '';
    const text = `${title}\n${list.map(e => `- [${sub(e.title)}] ${sub(e.content).slice(0, 260)}`).join('\n')}`;
    return text.length > RPG_KB_TAIL_MAX_CHARS ? `${text.slice(0, RPG_KB_TAIL_MAX_CHARS - 1)}…` : text;
  };
  const selectedFtsIds = [], kwText = fmtKb('【剧本动态世界书】', keywordEntries);
  const ftsBlock = searchMemory ? await searchMemory({ query, personaId: '', scope: rpgScope, limit: 4, excludeIds: cd.ftsIds, onSelectedIds: ids => selectedFtsIds.push(...ids) }).catch(() => '') : '';
  recordRecallCooldown(cdKey, { turn: cd.currentTurn, msgId: curId, summaryAnchor: sumAnchor, scope: rpgScope, kbIds: kwText ? keywordEntries.map(e => e.id).filter(Boolean) : [], ftsIds: ftsBlock ? selectedFtsIds : [] });
  const lens = resolveRpgLensSlot(camp, derived, resolved.slot, { storage });
  const coreReminder = !lens.active && topItems.length ? '【执行提醒】严格优先遵循系统首段的用户自定义核心系统提示词与叙事覆盖规则，不得遗漏。' : '';
  return [
    { text: formatRpgLedgerTail(camp, derived, resolved.slot), priority: 100, preserve: true },
    { text: buildDiceCheckEnforcementTail(query, camp), priority: 98, preserve: true },
    { text: buildRpgSettlementTail(camp), priority: 95, preserve: true },
    { text: lens.text || coreReminder, priority: 90 },
    { text: fmtKb('【状态阈值触发世界书】', thresholdEntries), priority: 85 },
    { text: kwText, priority: 60 },
    { text: ftsBlock, priority: 45 }
  ].filter(b => b.text);
}

export function onRpgConversationCompressed({ conversationId, summary = '', storage = globalThis.localStorage } = {}) {
  clearRecallCooldown(conversationId);
  const resolved = resolveRpgContext({ id: conversationId, mode: 'rpg' }, storage);
  if (!resolved.campaign || !resolved.slot) return null;
  const clean = String(summary || '').trim(), prev = String(resolved.slot.worldMemory?.chronicle || '').trim();
  const nextChronicle = clean ? (prev ? `${prev}\n\n${clean}` : clean).slice(-12_000) : prev;
  const nextSlot = {
    ...resolved.slot, worldMemory: { ...resolved.slot.worldMemory, chronicle: nextChronicle },
    rpgEpoch: resolved.slot.rpgEpoch ? { ...resolved.slot.rpgEpoch, stale: true } : undefined
  };
  upsertRpgSlot(nextSlot, storage, { syncFts: true });
  return ensureRpgEpoch({ campaign: resolved.campaign, slot: nextSlot, storage, force: true });
}
