/* Pure RPG system prompt (epoch-frozen), dynamic tail, threshold lorebook, lens slot & AI blueprint (zero DOM). */

import { buildWeightedQueryWindow, scoreItemAgainstWindow } from '../adapter/kb-memory-core.js';
import { searchUnifiedMemory } from '../adapter/kv-cache.js';
import { shortHash } from './soul_store.js';
import { getSettings } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';
import {
  RPG_DIFFICULTY_PACING,
  RPG_DIFFICULTY_WORLD,
  buildAiBlueprintPrompt,
  parseAiBlueprintJson
} from './rpg_schema.js';
import { deriveRpgState, evaluateRpgThreshold } from './rpg_state.js';
import { resolveRpgContext, upsertRpgSlot } from './rpg_store.js';

export const RPG_LEDGER_MAX_CHARS = 300;
const RPG_KB_TAIL_MAX_CHARS = 1200;

function formatFieldProtocolLine(f) {
  if (f.type === 'bar') {
    const rules = [
      f.lowThreshold != null && f.lowRule ? `≤${f.lowThreshold}:${f.lowRule}` : '',
      f.highThreshold != null && f.highRule ? `≥${f.highThreshold}:${f.highRule}` : ''
    ].filter(Boolean).join('；');
    return `- ${f.label}（进度条 ${f.min}~${f.max}，用 +N/-N/=值）${rules ? `｜阈值规则：${rules}` : ''}`;
  }
  if (f.type === 'counter') return `- ${f.label}（数值${f.unit ? `/${f.unit}` : ''}，用 +N/-N/=值）`;
  if (f.type === 'tags' || f.type === 'list') return `- ${f.label}（${f.type === 'tags' ? '词条' : '列表'}，用 +新增, -移除）`;
  return `- ${f.label}（文本，用 =新值）`;
}

function buildStaticBlocksText(campaign, slot) {
  const userName = globalThis.window?.QibanProfile?.userName || '你';
  const isDuo = campaign.perspective === 'duo';
  const snap = campaign.sourceCharSnapshot || null;

  // Block 1: Worldview, perspective & static character baseline (ZERO companion memory/diary/nativeMemory)
  const roleLine = isDuo
    ? `【剧本视角：伴侣双人平行世界】\n你将在本平行剧本中扮演「${snap?.name || campaign.title}」，与「${userName}」展开独立于现实主线的平行冒险。`
    : `【剧本视角：世界冒险 GM】\n你是严谨而富有沉浸感的世界主持人（GM），统筹「${campaign.title}」中的场景、NPC、因果与环境变化，引导「${userName}」推进冒险。`;
  const charBase = isDuo && snap?.prompt
    ? `【角色基础底色（仅本平行剧本静态底色）】\n${snap.prompt.slice(0, 12_000)}`
    : '';
  const worldBlock = [roleLine, campaign.worldSetting ? `【世界观与背景】\n${campaign.worldSetting}` : '', charBase].filter(Boolean).join('\n\n');

  // Block 2: Dual-axis difficulty rules
  const wDiff = RPG_DIFFICULTY_WORLD[campaign.difficulty?.world] || RPG_DIFFICULTY_WORLD.standard;
  const pDiff = RPG_DIFFICULTY_PACING[campaign.difficulty?.pacing] || RPG_DIFFICULTY_PACING.slowburn;
  const diffBlock = `【双轴难度规则】\n- 轴A 世界生存难度（${wDiff.label}）：${wDiff.rule}\n- 轴B 关系与剧情推进阻力（${pDiff.label}）：${pDiff.rule}`;

  // Block 3: Narrative & settlement hard separation
  const fieldLines = (campaign.fields || []).map(formatFieldProtocolLine).join('\n');
  const choicesRule = campaign.choicesEnabled !== false
    ? `\n4. 若剧情出现自然分岔，可在回复最末尾附带 2~3 条简短行动灵感（每行 1 条，不超过 24 字，供玩家参考且不强迫选择）：\n<rpg_choices>\n1. 灵感一\n2. 灵感二\n</rpg_choices>`
    : '';
  const settleBlock = `【叙事与结算硬分离】
1. 正文严禁出现任何阿拉伯数字结算、属性面板或括号数值播报（如“好感+5”“HP-10”），所有数值与状态变化必须转化为自然的文学与感官描写。
2. 仅当本轮确实发生状态、数值、词条、行囊或任务变动时，在回复最末尾另起一行输出隐藏结算块：
<rpg_state>
字段名: +15 或 -20 或 =新值 或 +新词条, -旧词条
</rpg_state>
3. 严禁输出未变化的字段；无变化时不输出 <rpg_state>。本剧本受控字段：
${fieldLines}${choicesRule}`;

  // Block 4: Custom narrative style & scale override slot
  const st = campaign.styleOverride || {};
  const styleParts = ['【叙事风格与节奏规则】'];
  if (st.pacingDualSpeed !== false) {
    styleParts.push('- 双速叙事节奏：日常过渡与赶路保持简练明快；一旦进入高张力冲突、关键抉择或亲密互动，自动切入细腻慢镜头，充分铺陈感官、动作与心理细节。');
  }
  if (st.noSkipTime !== false) styleParts.push('- 禁止擅自快进时间、一笔带过关键过程或跳过正在进行的互动。');
  if (st.noGodMod !== false) styleParts.push(`- 禁止替「${userName}」做决定、代说台词或强行推进其行动结果。`);
  if (st.tone) styleParts.push(`- 叙事基调：${st.tone}`);
  if (st.customPrompt) styleParts.push(`【用户专属叙事与尺度覆盖】\n${st.customPrompt}`);
  const styleBlock = styleParts.join('\n');

  // Block 5: Static locked Lorebook + frozen 3-section World Memory Ledger
  const staticKb = (campaign.kbEntries || [])
    .filter(e => e && e.enabled !== false && e.activation === 'static' && e.content)
    .sort((a, b) => (b.weight || 0) - (a.weight || 0))
    .slice(0, 12)
    .map(e => `- [${e.title}] ${e.content}`);
  const wm = slot?.worldMemory || campaign.worldMemory || {};
  const wmLines = [
    wm.chronicle ? `### 世界编年史\n${wm.chronicle}` : '',
    wm.npcs ? `### NPC 人物志\n${wm.npcs}` : '',
    wm.milestones ? `### 关键里程碑与刻痕\n${wm.milestones}` : ''
  ].filter(Boolean);
  const loreBlock = [
    staticKb.length ? `【常驻世界书（锁定规则）】\n${staticKb.join('\n')}` : '',
    wmLines.length ? `【世界记忆账本（冻结纪元快照）】\n${wmLines.join('\n\n')}` : ''
  ].filter(Boolean).join('\n\n');

  return [worldBlock, diffBlock, settleBlock, styleBlock, loreBlock].filter(Boolean).join('\n\n');
}

export function ensureRpgEpoch({ campaign, slot = null, storage = globalThis.localStorage, force = false } = {}) {
  if (!campaign) return { text: '', epoch: null, refreshed: false };
  // Freeze messages[0] during active play: reuse existing non-stale epoch byte-for-byte.
  if (!force && slot?.rpgEpoch?.text && slot.rpgEpoch.stale !== true) {
    return { text: slot.rpgEpoch.text, epoch: slot.rpgEpoch, refreshed: false };
  }
  const text = buildStaticBlocksText(campaign, slot);
  const epoch = { rev: shortHash(text), builtAt: Date.now(), text };
  if (slot) {
    const updatedSlot = { ...slot, rpgEpoch: epoch };
    if (!Object.isFrozen(slot)) slot.rpgEpoch = epoch;
    if (storage) upsertRpgSlot(updatedSlot, storage);
  }
  return { text, epoch, refreshed: true };
}

export function buildRpgSystemPrompt({ conversation, campaign = null, slot = null, storage = globalThis.localStorage, force = false } = {}) {
  const resolved = campaign ? { campaign, slot } : resolveRpgContext(conversation, storage);
  if (!resolved.campaign) {
    return '你是 RPG 剧本主持人。请以沉浸叙事推进剧情，严禁在正文报数字；状态变动请写在末尾 <rpg_state>...</rpg_state> 中。';
  }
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
      if (arr.length) parts.push(`${f.label}:${arr.slice(0, 5).join('/')}`);
    } else if (String(v || '').trim()) {
      parts.push(`${f.label}:${String(v).trim().slice(0, 24)}`);
    }
  }
  const head = '【剧本实时账本（严禁正文报数，变动落末尾<rpg_state>）】\n';
  const bodyBudget = Math.max(40, RPG_LEDGER_MAX_CHARS - head.length);
  let body = parts.join('｜');
  if (body.length > bodyBudget) body = `${body.slice(0, bodyBudget - 1).trimEnd()}…`;
  return `${head}${body}`;
}

export function selectRpgDynamicKb({ campaign, derivedState = {}, query = '', history = [] } = {}) {
  const entries = (campaign?.kbEntries || []).filter(e => e && e.enabled !== false && e.content);
  const thresholdHits = [];
  const keywordScored = [];
  const win = buildWeightedQueryWindow(query, history);

  for (const e of entries) {
    if (e.activation === 'threshold') {
      if (evaluateRpgThreshold(e.threshold, derivedState, campaign.fields)) thresholdHits.push(e);
    } else if (e.activation === 'keyword') {
      const s = scoreItemAgainstWindow(e, win);
      if (s.score > 0) keywordScored.push({ item: e, score: s.finalScore });
    }
  }
  thresholdHits.sort((a, b) => (b.weight || 0) - (a.weight || 0));
  keywordScored.sort((a, b) => b.score - a.score || (b.item.weight || 0) - (a.item.weight || 0));
  return {
    thresholdEntries: thresholdHits.slice(0, 4),
    keywordEntries: keywordScored.slice(0, 5).map(x => x.item)
  };
}

export function resolveRpgLensSlot(campaign, derivedState = {}, slot = null) {
  const lens = campaign?.lensSlot;
  if (!lens || !String(lens.content || '').trim()) return { active: false, reason: '', text: '' };
  if (slot?.lensEnabled === false) return { active: false, reason: 'muted', text: '' };
  if (slot?.lensEnabled === true || lens.enabled === true) {
    return { active: true, reason: 'manual', text: `【本轮剧本镜头特写】\n${lens.content.trim()}` };
  }
  if (lens.autoTriggerField) {
    const triggered = evaluateRpgThreshold(
      { fieldKey: lens.autoTriggerField, op: lens.autoTriggerOp || '>=', value: lens.autoTriggerValue },
      derivedState,
      campaign.fields
    );
    if (triggered) {
      return { active: true, reason: 'threshold', text: `【本轮剧本镜头特写（阈值自动触发）】\n${lens.content.trim()}` };
    }
  }
  return { active: false, reason: '', text: '' };
}

export async function buildRpgDynamicTail({
  conversation, campaign = null, slot = null, messages = [], query = '',
  searchMemory = searchUnifiedMemory, storage = globalThis.localStorage
} = {}) {
  const resolved = campaign ? { campaign, slot } : resolveRpgContext(conversation, storage);
  const camp = resolved.campaign;
  if (!camp) return [];
  const { state: derived } = deriveRpgState({ campaign: camp, slot: resolved.slot, messages });
  const ledger = formatRpgLedgerTail(camp, derived, resolved.slot);
  const { thresholdEntries, keywordEntries } = selectRpgDynamicKb({ campaign: camp, derivedState: derived, query, history: messages });
  const fmtKb = (title, list) => {
    if (!list.length) return '';
    const text = `${title}\n${list.map(e => `- [${e.title}] ${e.content.slice(0, 260)}`).join('\n')}`;
    return text.length > RPG_KB_TAIL_MAX_CHARS ? `${text.slice(0, RPG_KB_TAIL_MAX_CHARS - 1)}…` : text;
  };
  const thresholdBlock = fmtKb('【状态阈值触发世界书】', thresholdEntries);
  const keywordBlock = fmtKb('【剧本动态世界书】', keywordEntries);
  const ftsBlock = searchMemory
    ? await searchMemory({ query, personaId: '', scope: `rpg:${camp.id}`, limit: 4 }).catch(() => '')
    : '';
  const lens = resolveRpgLensSlot(camp, derived, resolved.slot);
  return [
    { text: ledger, priority: 100, preserve: true },
    { text: lens.text, priority: 90 },
    { text: thresholdBlock, priority: 85 },
    { text: keywordBlock, priority: 60 },
    { text: ftsBlock, priority: 45 }
  ].filter(b => b.text);
}

export function onRpgConversationCompressed({ conversationId, summary = '', storage = globalThis.localStorage } = {}) {
  const resolved = resolveRpgContext({ id: conversationId, mode: 'rpg' }, storage);
  if (!resolved.campaign || !resolved.slot) return null;
  const clean = String(summary || '').trim();
  const prevChronicle = String(resolved.slot.worldMemory?.chronicle || '').trim();
  const nextChronicle = clean
    ? (prevChronicle ? `${prevChronicle}\n\n${clean}` : clean).slice(-12_000)
    : prevChronicle;
  const nextSlot = {
    ...resolved.slot,
    worldMemory: { ...resolved.slot.worldMemory, chronicle: nextChronicle },
    rpgEpoch: resolved.slot.rpgEpoch ? { ...resolved.slot.rpgEpoch, stale: true } : undefined
  };
  upsertRpgSlot(nextSlot, storage, { syncFts: true });
  return ensureRpgEpoch({ campaign: resolved.campaign, slot: nextSlot, storage, force: true });
}

export async function generateRpgBlueprintWithAi(description = '', { perspective = 'world', sourceChar = null, chatSettings = null, fetchImpl = globalThis.fetch, storage = globalThis.localStorage } = {}) {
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
