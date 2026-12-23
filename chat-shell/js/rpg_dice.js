/* Pure RPG 1d100 dice checker, mechanical enforcement helpers, atmosphere, delta diffing & owner partitioning (zero DOM). */

export const RPG_SKIN_IDS = Object.freeze(['ink', 'tactical', 'velvet', 'wasteland']);
export const RPG_DICE_INTENT_PRESETS = Object.freeze(['撩拨', '劝说', '强硬压制', '察言观色', '潜行', '强行突破']);

export const RPG_SKIN_PRESET_MAP = Object.freeze({
  xianxia: 'ink',
  fantasy: 'tactical',
  intimate_sim: 'velvet',
  apocalypse: 'wasteland'
});

export const RPG_CHECK_TIERS = Object.freeze({
  crit_success: { id: 'crit_success', label: '大成功', cue: 'homeAnchor', tone: 'crit-ok', delta: 15, rule: '+15~25 与突破性让步/重大收益' },
  success: { id: 'success', label: '成功', cue: 'confirm', tone: 'ok', delta: 8, rule: '+8~15 与实质推进' },
  partial: { id: 'partial', label: '勉强', cue: 'tick', tone: 'partial', delta: 3, rule: '±3~6 并附带代价或条件' },
  fail: { id: 'fail', label: '失败', cue: 'cancel', tone: 'fail', delta: -5, rule: '明确拒绝、受阻或扣减（-5~12）' },
  crit_fail: { id: 'crit_fail', label: '大失败', cue: 'cancel', tone: 'crit-fail', delta: -12, rule: '明显反噬（-12~20）并挂负面状态词条' }
});

const TIER_BY_LABEL = Object.freeze(Object.fromEntries(Object.values(RPG_CHECK_TIERS).map(t => [t.label, t])));

const WORLD_CHECK_TABLE = Object.freeze({
  relaxed: { successMin: 40, partialMin: 20, critHigh: 92, critLow: 3 },
  standard: { successMin: 55, partialMin: 35, critHigh: 95, critLow: 5 },
  hardcore: { successMin: 68, partialMin: 48, critHigh: 97, critLow: 8 },
  nightmare: { successMin: 78, partialMin: 58, critHigh: 99, critLow: 10 }
});

const PACING_CHECK_SHIFT = Object.freeze({ smooth: -5, slowburn: 0, high_resistance: 6 });

const NEGATIVE_BAR_RE = /(?:心魔|魔念|感染|辐射|压力|疲惫|疲劳|诅咒|污染|腐化|焦躁|通缉|风险)/i;
const WARMTH_BAR_RE = /(?:性欲|情欲|悸动|心动|好感|亲密|欲望|张力|动情|羞耻|暧昧|兴奋)/i;
const MILESTONE_TAG_RE = /(?:突破|晋升|筑基|金丹|元婴|化神|升级|满级|觉醒|渡劫|定情|结契)/;
const NEGATIVE_TAG_RE = /(?:负伤|重伤|轻伤|流血|失血|中毒|虚弱|晕眩|昏迷|感染|告急|崩溃|濒死|心魔|灼痛|饥渴)/;
const AMBIENT_RULES = [
  ['combat', /(?:战|厮杀|交锋|追杀|包围|危机|血|劫|警报|濒死|ambush|battle)/i],
  ['intimate', /(?:旖旎|暧昧|悸动|微醺|红晕|床|浴|吻|夜深|温存|暖灯|亲密)/i],
  ['rain', /(?:雨|雷|暴风|雪|霜|灰雾|迷雾|潮湿|孢子|阴霾)/i],
  ['night', /(?:深夜|子时|亥时|丑时|午夜|半夜|月夜|星夜|黑夜|夜色|晚|21:|22:|23:|00:|01:|02:)/i],
  ['dusk', /(?:黄昏|傍晚|暮|夕阳|晚霞|酉时|戌时|残阳)/i],
  ['dawn', /(?:清晨|黎明|拂晓|晨|卯时|辰时|初晓|破晓)/i],
  ['day', /(?:正午|午时|白昼|烈日|晴|上午|下午|日光)/i]
];

export function resolveRpgSkin(campaign = null) {
  const explicit = String(campaign?.skin || '').trim().toLowerCase();
  if (RPG_SKIN_IDS.includes(explicit)) return explicit;
  const byPreset = RPG_SKIN_PRESET_MAP[String(campaign?.presetId || '').trim().toLowerCase()];
  if (byPreset) return byPreset;
  return campaign?.perspective === 'duo' ? 'velvet' : 'tactical';
}

export function rollD100(rng = null) {
  if (typeof rng === 'function') {
    const v = Number(rng());
    if (Number.isFinite(v)) return Math.max(1, Math.min(100, v >= 1 && v <= 100 && Number.isInteger(v) ? v : Math.floor(v * 100) + 1));
  }
  const cryptoObj = globalThis.crypto;
  if (cryptoObj?.getRandomValues) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / 100) * 100;
    let raw = 0;
    do { cryptoObj.getRandomValues(buf); raw = buf[0]; } while (raw >= limit);
    return (raw % 100) + 1;
  }
  return Math.floor(Math.random() * 100) + 1;
}

export function evaluateD100Check({ roll = rollD100(), difficulty = null, field = null, fieldValue = null } = {}) {
  const r = Math.max(1, Math.min(100, Math.round(Number(roll) || 1)));
  const worldKey = difficulty?.world && WORLD_CHECK_TABLE[difficulty.world] ? difficulty.world : 'standard';
  const pacingKey = difficulty?.pacing && Object.prototype.hasOwnProperty.call(PACING_CHECK_SHIFT, difficulty.pacing) ? difficulty.pacing : 'slowburn';
  const cfg = WORLD_CHECK_TABLE[worldKey];
  let bonus = 0;
  if (field?.type === 'bar' && Number.isFinite(Number(fieldValue))) {
    const pct = Math.max(0, Math.min(100, ((Number(fieldValue) - (field.min ?? 0)) / Math.max(1, (field.max ?? 100) - (field.min ?? 0))) * 100));
    const dir = NEGATIVE_BAR_RE.test(`${field.key} ${field.label}`) ? -1 : 1;
    bonus = Math.round(Math.max(-10, Math.min(10, ((pct - 50) / 5) * dir)));
  }
  const shift = PACING_CHECK_SHIFT[pacingKey] - bonus;
  const successMin = Math.max(20, Math.min(90, cfg.successMin + shift));
  const partialMin = Math.max(11, Math.min(successMin - 8, cfg.partialMin + shift));

  let tier = RPG_CHECK_TIERS.fail;
  if (r >= cfg.critHigh) tier = RPG_CHECK_TIERS.crit_success;
  else if (r <= cfg.critLow) tier = RPG_CHECK_TIERS.crit_fail;
  else if (r >= successMin) tier = RPG_CHECK_TIERS.success;
  else if (r >= partialMin) tier = RPG_CHECK_TIERS.partial;

  return { roll: r, tier: tier.id, label: tier.label, cue: tier.cue, tone: tier.tone, successMin, partialMin, critHigh: cfg.critHigh, critLow: cfg.critLow, bonus };
}

export function formatDiceCheckTag({ intent = '', fieldLabel = '', roll = 50, label = '成功' } = {}) {
  const cleanIntent = String(intent || '').trim().slice(0, 32);
  const cleanField = String(fieldLabel || '').trim().slice(0, 18);
  const subject = [cleanField, cleanIntent].filter(Boolean).join(' · ') || '命运检定';
  return `[系统检定：${subject} · 1d100=${roll} · ${label}]`;
}

export function prependDiceCheckTag(existingText = '', tag = '') {
  const cleanTag = String(tag || '').trim();
  if (!cleanTag) return String(existingText || '');
  const stripped = String(existingText || '').replace(/^\[系统检定：[^\]]+\]\s*/u, '');
  return stripped ? `${cleanTag}\n${stripped}` : cleanTag;
}

export function parseDiceCheckTag(text = '') {
  const raw = String(text ?? '');
  const m = raw.match(/^\s*(\[系统检定：([^\]]+)\])(?:\r?\n|\s+)?([\s\S]*)$/u);
  if (!m) return null;
  const tag = m[1], inner = m[2].trim(), body = m[3] || '';
  const parts = inner.split(/\s*·\s*/).filter(Boolean);
  let roll = null, tierLabel = '', subjectParts = [];
  for (const part of parts) {
    const rm = part.match(/^1d100\s*=\s*(\d{1,3})$/i);
    if (rm) { roll = Number(rm[1]); continue; }
    if (TIER_BY_LABEL[part]) { tierLabel = part; continue; }
    subjectParts.push(part);
  }
  const tierObj = TIER_BY_LABEL[tierLabel] || RPG_CHECK_TIERS.partial;
  const subject = subjectParts.join(' · ') || '命运检定';
  return {
    tag, subject, subjectParts, roll,
    tierId: tierObj.id, tierLabel: tierObj.label, tone: tierObj.tone, rule: tierObj.rule,
    body: body.trim()
  };
}

export function computeDiceFallbackPatch({ field = null, tierId = 'partial' } = {}) {
  if (!field || field.type !== 'bar') return null;
  const tier = RPG_CHECK_TIERS[tierId] || RPG_CHECK_TIERS.partial;
  const isNeg = NEGATIVE_BAR_RE.test(`${field.key} ${field.label}`);
  const delta = isNeg ? -tier.delta : tier.delta;
  return delta ? { [field.key]: { op: 'add', delta } } : null;
}

export function computeRpgAtmosphere({ campaign = null, state = {} } = {}) {
  const skin = resolveRpgSkin(campaign);
  const fields = Array.isArray(campaign?.fields) ? campaign.fields : [];
  const lowAlertKeys = [], highAlertKeys = [];
  let lowDanger = false, highArousal = false, highWarmth = false;

  for (const f of fields) {
    if (f.type !== 'bar') continue;
    const val = Number(state?.[f.key] ?? f.value);
    if (!Number.isFinite(val)) continue;
    const min = Number.isFinite(Number(f.min)) ? Number(f.min) : 0;
    const max = Math.max(min + 1, Number.isFinite(Number(f.max)) ? Number(f.max) : 100);
    const pct = ((val - min) / (max - min)) * 100;
    const isLow = f.lowThreshold != null ? val <= Number(f.lowThreshold) : (/(?:hp|气血|生命|理智|san)/i.test(`${f.key} ${f.label}`) && pct <= 25);
    const isHigh = f.highThreshold != null && val >= Number(f.highThreshold);
    if (isLow) { lowAlertKeys.push(f.key); lowDanger = true; }
    if (isHigh) {
      highAlertKeys.push(f.key);
      if (NEGATIVE_BAR_RE.test(`${f.key} ${f.label}`)) lowDanger = true;
      else {
        highArousal = true;
        if (WARMTH_BAR_RE.test(`${f.key} ${f.label}`) || ['rose', 'pink', 'violet'].includes(f.color)) highWarmth = true;
      }
    }
  }

  const probeText = fields
    .filter(f => f.type === 'text' || f.type === 'tags')
    .map(f => (Array.isArray(state?.[f.key]) ? state[f.key].join(' ') : String(state?.[f.key] ?? f.value ?? '')))
    .join(' ');
  let ambientMood = 'neutral';
  if (lowDanger) ambientMood = 'combat';
  else if (highWarmth) ambientMood = 'intimate';
  else {
    for (const [mood, re] of AMBIENT_RULES) { if (re.test(probeText)) { ambientMood = mood; break; } }
  }
  return { skin, ambientMood, lowDanger, highArousal, highWarmth, lowAlertKeys, highAlertKeys };
}

export function diffRpgStates(prevState = null, nextState = null, fields = []) {
  if (!prevState || !nextState) return { deltas: [], cue: null };
  const deltas = [];
  let hasMilestone = false, hasLoss = false, hasGain = false;

  for (const f of fields || []) {
    const pv = prevState[f.key], nv = nextState[f.key];
    if (f.type === 'bar' || f.type === 'counter') {
      const a = Number(pv), b = Number(nv);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) continue;
      const diff = Math.round((b - a) * 100) / 100;
      const isBad = NEGATIVE_BAR_RE.test(`${f.key} ${f.label}`) ? diff > 0 : diff < 0;
      if (isBad) hasLoss = true; else hasGain = true;
      deltas.push({ key: f.key, label: f.label, text: `${diff > 0 ? '+' : ''}${diff} ${f.label}`, kind: isBad ? 'loss' : 'gain' });
    } else if (f.type === 'tags' || f.type === 'list') {
      const pa = Array.isArray(pv) ? pv : [], na = Array.isArray(nv) ? nv : [];
      for (const item of na) {
        if (pa.includes(item)) continue;
        if (MILESTONE_TAG_RE.test(item)) { hasMilestone = true; deltas.push({ key: f.key, label: f.label, text: `↑ ${item}`, kind: 'milestone' }); }
        else if (NEGATIVE_TAG_RE.test(item)) { hasLoss = true; deltas.push({ key: f.key, label: f.label, text: `+${item}`, kind: 'loss' }); }
        else { hasGain = true; deltas.push({ key: f.key, label: f.label, text: `+${item}`, kind: 'gain' }); }
      }
      for (const item of pa) if (!na.includes(item)) deltas.push({ key: f.key, label: f.label, text: `-${item}`, kind: 'neutral' });
    } else if (String(pv ?? '') !== String(nv ?? '') && String(nv ?? '').trim()) {
      const nextStr = String(nv).trim();
      if (MILESTONE_TAG_RE.test(nextStr)) { hasMilestone = true; deltas.push({ key: f.key, label: f.label, text: `↑ ${nextStr.slice(0, 14)}`, kind: 'milestone' }); }
      else { hasGain = true; deltas.push({ key: f.key, label: f.label, text: `${f.label}: ${nextStr.slice(0, 12)}`, kind: 'neutral' }); }
    }
  }
  const cue = hasMilestone ? 'homeAnchor' : (hasLoss ? 'cancel' : (hasGain ? 'confirm' : (deltas.length ? 'tick' : null)));
  return { deltas: deltas.slice(0, 4), cue };
}

export function extractLatestRpgChoices(messages = [], campaign = null) {
  if (!campaign || campaign.choicesEnabled === false) return [];
  const list = Array.isArray(messages) ? messages : [];
  const last = list.at(-1);
  if (!last || last.role !== 'assistant' || last.status === 'typing' || last.status === 'error') return [];
  const swipes = Array.isArray(last.meta?.swipes) ? last.meta.swipes : null;
  let raw = last.meta?.qibanRpgChoices;
  if (swipes && swipes.length) {
    const idx = Math.max(0, Math.min(swipes.length - 1, Math.floor(Number(last.meta?.swipeIndex) || 0)));
    const active = swipes[idx];
    if (active && Object.prototype.hasOwnProperty.call(active, 'rpgChoices')) raw = active.rpgChoices;
    else if (swipes.some(s => s && Object.prototype.hasOwnProperty.call(s, 'rpgChoices'))) raw = [];
  }
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map(x => String(x || '').trim().slice(0, 120)).filter(Boolean))].slice(0, 4);
}

export function partitionRpgFields(fields = [], { perspective = 'world', duoSide = 'partner' } = {}) {
  const all = Array.isArray(fields) ? fields : [];
  const bagFields = all.filter(f => f.type === 'list');
  const statusAll = all.filter(f => f.type !== 'list');
  const sharedFields = statusAll.filter(f => f.owner === 'shared');
  const partnerFields = statusAll.filter(f => f.owner === 'partner');
  const playerFields = statusAll.filter(f => f.owner === 'player');
  if (perspective !== 'duo') return { sharedFields, statusFields: statusAll, partnerFields, playerFields, bagFields };
  const side = duoSide === 'player' || duoSide === 'protagonist' ? 'player' : 'partner';
  return { sharedFields, statusFields: side === 'partner' ? partnerFields : playerFields, partnerFields, playerFields, bagFields };
}
