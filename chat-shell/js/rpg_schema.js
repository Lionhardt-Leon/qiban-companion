/* Pure RPG campaign blueprint schema normalization, personas/cast, JSON import/export & AI blueprint prompt (zero DOM). */

import { createId, now } from './storage.js';
import {
  DEFAULT_RPG_SUMMARY_TEMPLATE, RPG_DIFFICULTY_PACING, RPG_DIFFICULTY_WORLD, RPG_FIELD_OWNERS, RPG_FIELD_TYPES,
  RPG_OWNER_LABELS, RPG_PERSPECTIVES, RPG_PRESETS, RPG_SENSITIVITY_LEVELS, RPG_SKINS, RPG_THRESHOLD_OPS, createParallelNeutralFields
} from './rpg_presets.js';
import { splitDirtyListTokens } from './rpg_parser.js';

export {
  DEFAULT_RPG_SUMMARY_TEMPLATE, RPG_DIFFICULTY_PACING, RPG_DIFFICULTY_WORLD, RPG_FIELD_OWNERS, RPG_FIELD_TYPES,
  RPG_OWNER_LABELS, RPG_PERSPECTIVES, RPG_PRESETS, RPG_SENSITIVITY_LEVELS, RPG_SKINS, RPG_THRESHOLD_OPS, createParallelNeutralFields
};

const clampStr = (v, lim) => String(v ?? '').trim().slice(0, lim);
const clampNum = (v, min, max, fb) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : fb);

const SHARED_OWNER_RE = /(?:affection|好感|clock|时辰|时间|location|场景|地点|位置|避难所|days|天数|共处|status|状态词条|词条|quest|promise|任务|约定|记事|目标|关系)/i;
const PARTNER_OWNER_RE = /(?:^partner_|伴侣|对方|pulse|悸动|心动|张力|羞耻|动情|性欲|情欲|暧昧|兴奋|敏感|outfit|穿着|衣着|服饰|嘴|唇|耳|眼|脸|颈|胸|腰|手|腿|脚|皮肤|部位|神态|呼吸)/i;
const PLAYER_OWNER_RE = /(?:^hp$|^mp$|气血|生命|灵力|真元|魔力|理智|^san$|心魔|魔念|饱食|感染|stamina|体力|精力|gold|stones|supplies|灵石|金币|物资|inventory|行囊|背包)/i;

export function inferDefaultFieldOwner(raw = {}, perspective = 'world') {
  if (RPG_FIELD_OWNERS.includes(raw.owner)) return raw.owner;
  const sig = `${raw.key || ''} ${raw.label || ''} ${Array.isArray(raw.aliases) ? raw.aliases.join(' ') : ''}`;
  if (SHARED_OWNER_RE.test(sig)) return 'shared';
  if (PLAYER_OWNER_RE.test(sig)) return 'player';
  if (PARTNER_OWNER_RE.test(sig)) return 'partner';
  return perspective === 'duo' ? 'partner' : 'player';
}

export function normalizeRpgField(raw = {}, idx = 0, { perspective = 'world' } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const type = RPG_FIELD_TYPES.includes(raw.type) ? raw.type : 'text';
  const label = clampStr(raw.label || raw.name || raw.key || `字段${idx + 1}`, 24);
  if (!label) return null;
  const key = clampStr(raw.key || `f_${idx + 1}`, 32).replace(/[^a-zA-Z0-9_\u4e00-\u9fff-]/g, '_') || `f_${idx + 1}`;
  const aliases = Array.isArray(raw.aliases) ? [...new Set(raw.aliases.map(a => clampStr(a, 24)).filter(Boolean))].slice(0, 8) : [];
  const owner = inferDefaultFieldOwner({ ...raw, key, label, aliases }, perspective);
  const pinned = raw.pinned === true;
  const hint = clampStr(raw.hint || '', 120);
  const base = { id: clampStr(raw.id || `fld_${key}`, 64), key, label, aliases, type, owner, pinned, hint };
  if (type === 'bar') {
    const min = clampNum(raw.min, -999999, 999999, 0);
    const max = Math.max(min + 1, clampNum(raw.max, min + 1, 999999, 100));
    const value = clampNum(raw.value, min, max, Math.min(max, Math.max(min, 50)));
    const out = { ...base, value, min, max, color: clampStr(raw.color || 'sky', 24) || 'sky' };
    if (raw.lowThreshold !== undefined && raw.lowThreshold !== null && raw.lowThreshold !== '') {
      out.lowThreshold = clampNum(raw.lowThreshold, min, max, min);
      out.lowRule = clampStr(raw.lowRule || '', 160);
    }
    if (raw.highThreshold !== undefined && raw.highThreshold !== null && raw.highThreshold !== '') {
      out.highThreshold = clampNum(raw.highThreshold, min, max, max);
      out.highRule = clampStr(raw.highRule || '', 160);
    }
    return out;
  }
  if (type === 'counter') {
    const min = clampNum(raw.min, -999999, 999999, -999999);
    const max = Math.max(min, clampNum(raw.max, min, 999999, 999999));
    return { ...base, value: clampNum(raw.value, min, max, 0), min, max, unit: clampStr(raw.unit || '', 12) };
  }
  if (type === 'tags' || type === 'list') {
    return { ...base, value: splitDirtyListTokens(raw.value) };
  }
  return { ...base, value: clampStr(raw.value || '', 160) };
}

export function normalizeRpgKbEntry(raw = {}, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const content = clampStr(raw.content || raw.text || '', 4000);
  if (!content) return null;
  const activation = ['static', 'keyword', 'threshold'].includes(raw.activation) ? raw.activation : 'keyword';
  const keywords = Array.isArray(raw.keywords)
    ? [...new Set(raw.keywords.map(k => clampStr(k, 24)).filter(Boolean))].slice(0, 16)
    : String(raw.keywords || '').split(/[,，、;\s]+/).map(k => clampStr(k, 24)).filter(Boolean).slice(0, 16);
  const thRaw = raw.threshold && typeof raw.threshold === 'object' ? raw.threshold : null;
  const threshold = activation === 'threshold' && thRaw?.fieldKey
    ? {
        fieldKey: clampStr(thRaw.fieldKey, 32),
        op: RPG_THRESHOLD_OPS.includes(thRaw.op) ? thRaw.op : '>=',
        value: thRaw.op === 'has' ? clampStr(thRaw.value, 48) : (Number.isFinite(Number(thRaw.value)) ? Number(thRaw.value) : clampStr(thRaw.value, 48))
      }
    : null;
  return {
    id: clampStr(raw.id || createId(`rkb${idx}`), 80),
    title: clampStr(raw.title || content.slice(0, 20), 60) || `条目 ${idx + 1}`,
    activation: activation === 'threshold' && !threshold ? 'keyword' : activation,
    keywords, ...(threshold ? { threshold } : {}),
    weight: Math.round(clampNum(raw.weight, 1, 100, 75)),
    content, enabled: raw.enabled !== false, updatedAt: Number(raw.updatedAt) || now()
  };
}

export function replaceRpgMacros(text = '', charName = '伙伴', userName = '你') {
  const s = String(text ?? '');
  if (!s || !s.includes('{{')) return s;
  const c = String(charName || '伙伴').trim() || '伙伴', u = String(userName || '你').trim() || '你';
  return s.replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, k) => (k.toLowerCase() === 'char' ? c : u));
}

export function resolveRpgActorNames(campaign = null, profile = globalThis.window?.QibanProfile) {
  const userName = clampStr(campaign?.playerPersona?.name || readGlobalUserPersona(profile).name || '你', 40) || '你';
  const snapName = campaign?.sourceCharSnapshot?.name || '', partnerName = campaign?.partnerPersona?.name || '';
  const firstCast = Array.isArray(campaign?.cast) ? (campaign.cast[0]?.name || '') : '';
  const charName = clampStr(campaign?.perspective === 'duo' ? (partnerName || snapName || campaign?.title || '伙伴') : (firstCast || partnerName || snapName || campaign?.title || '伙伴'), 60) || '伙伴';
  return { charName, userName };
}

export function readGlobalUserPersona(profile = globalThis.window?.QibanProfile) {
  const p = profile && typeof profile === 'object' ? profile : {};
  let name = clampStr(p.userName || '', 40);
  const hasExplicitDesc = typeof p.userDescription === 'string' || typeof p.userBio === 'string';
  let bio = clampStr(p.userDescription || p.userBio || '', 800);
  if ((!name || (!bio && !hasExplicitDesc)) && typeof p.nativeArchive === 'string' && p.nativeArchive.trim().startsWith('{')) {
    try {
      const arch = JSON.parse(p.nativeArchive);
      const personas = arch?.settings?.personas;
      if (!name && personas?.userName) name = clampStr(personas.userName, 40);
      if (!bio && personas?.userDescription) bio = clampStr(personas.userDescription, 800);
    } catch {}
  }
  if (!bio && !hasExplicitDesc && typeof p.globalPrompt === 'string') {
    const m = p.globalPrompt.match(/【用户人设】\s*\n([\s\S]*?)(?:\n【|$)/);
    if (m) bio = clampStr(m[1].replace(/^称呼[:：][^\n]*\n?/, ''), 800);
  }
  return { name: name || '你', identity: bio, traits: '', relation: '' };
}

const normalizePlayerPersona = (raw = {}) => {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { name: clampStr(r.name || '', 40), identity: clampStr(r.identity || '', 300), traits: clampStr(r.traits || '', 500), relation: clampStr(r.relation || '', 300) };
};

const normalizePartnerPersona = (raw = {}, snap = null) => {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { name: clampStr(r.name || snap?.name || '', 60), appearance: clampStr(r.appearance || '', 500), personality: clampStr(r.personality || snap?.description || '', 800), outfit: clampStr(r.outfit || '', 240), prompt: clampStr(r.prompt || snap?.prompt || '', 12_000) };
};

export function normalizeCastMember(raw = {}, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const name = clampStr(raw.name || '', 40);
  if (!name) return null;
  return {
    id: clampStr(raw.id || createId(`npc${idx}`), 64), name,
    appearance: clampStr(raw.appearance || '', 320), personality: clampStr(raw.personality || '', 400),
    relation: clampStr(raw.relation || '', 160), outfit: clampStr(raw.outfit || '', 200)
  };
}

export function normalizeRpgCampaign(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {}, ts = now();
  const perspective = RPG_PERSPECTIVES.includes(src.perspective) ? src.perspective : 'world';
  const d = src.difficulty && typeof src.difficulty === 'object' ? src.difficulty : {};
  const st = src.styleOverride && typeof src.styleOverride === 'object' ? src.styleOverride : {};
  const ln = src.lensSlot && typeof src.lensSlot === 'object' ? src.lensSlot : {};
  const wm = src.worldMemory && typeof src.worldMemory === 'object' ? src.worldMemory : {};
  const sm = src.summaryConfig && typeof src.summaryConfig === 'object' ? src.summaryConfig : {};
  const sn = src.sourceCharSnapshot && typeof src.sourceCharSnapshot === 'object' ? src.sourceCharSnapshot : null;
  const snapNorm = sn ? { name: clampStr(sn.name || '', 80), avatar: clampStr(sn.avatar || '', 200), description: clampStr(sn.description || '', 300), prompt: clampStr(sn.prompt || '', 120_000) } : null;
  const rawFields = Array.isArray(src.fields) ? src.fields : [];
  const hadExplicitPin = rawFields.some(f => typeof f?.pinned === 'boolean');
  const fields = rawFields.map((f, i) => normalizeRpgField(f, i, { perspective })).filter(Boolean).slice(0, 24);
  if (fields.length && !hadExplicitPin) {
    let pinnedCount = 0;
    for (const f of fields) if ((f.type === 'bar' || f.type === 'counter') && pinnedCount < 4) { f.pinned = true; pinnedCount++; }
  }
  const kbEntries = (Array.isArray(src.kbEntries) ? src.kbEntries : []).map(normalizeRpgKbEntry).filter(Boolean).slice(0, 200);
  const cast = (Array.isArray(src.cast) ? src.cast : []).map(normalizeCastMember).filter(Boolean).slice(0, 5);
  return {
    id: clampStr(src.id || createId('camp'), 80),
    title: clampStr(src.title || src.name || '未命名剧本', 80) || '未命名剧本',
    presetId: clampStr(src.presetId || '', 40),
    skin: RPG_SKINS[src.skin] ? src.skin : (src.presetId === 'xianxia' ? 'ink' : (src.presetId === 'apocalypse' ? 'wasteland' : (perspective === 'duo' || src.presetId === 'intimate_sim' ? 'velvet' : 'tactical'))),
    sensitivity: RPG_SENSITIVITY_LEVELS[src.sensitivity] ? src.sensitivity : 'high',
    choicesEnabled: src.choicesEnabled !== false,
    perspective,
    sourceCharId: clampStr(src.sourceCharId || '', 80),
    ...(snapNorm ? { sourceCharSnapshot: snapNorm } : {}),
    playerPersona: normalizePlayerPersona(src.playerPersona),
    partnerPersona: normalizePartnerPersona(src.partnerPersona, snapNorm),
    cast,
    coreSystemPrompt: clampStr(src.coreSystemPrompt || '', 24_000),
    worldSetting: clampStr(src.worldSetting || '', 40_000),
    opening: clampStr(src.opening || '', 8_000),
    difficulty: { world: RPG_DIFFICULTY_WORLD[d.world] ? d.world : 'standard', pacing: RPG_DIFFICULTY_PACING[d.pacing] ? d.pacing : 'slowburn' },
    fields: fields.length ? fields : RPG_PRESETS[1].fields.map((f, i) => normalizeRpgField(f, i, { perspective })),
    styleOverride: {
      tone: clampStr(st.tone || '', 200), pacingDualSpeed: st.pacingDualSpeed !== false,
      noSkipTime: st.noSkipTime !== false, noGodMod: st.noGodMod !== false, customPrompt: clampStr(st.customPrompt || '', 24_000)
    },
    lensSlot: {
      enabled: ln.enabled === true, content: clampStr(ln.content || '', 6000),
      autoTriggerField: clampStr(ln.autoTriggerField || '', 32),
      autoTriggerOp: RPG_THRESHOLD_OPS.includes(ln.autoTriggerOp) ? ln.autoTriggerOp : '>=',
      autoTriggerValue: Number.isFinite(Number(ln.autoTriggerValue)) ? Number(ln.autoTriggerValue) : 75
    },
    worldMemory: { chronicle: clampStr(wm.chronicle || '', 12_000), npcs: clampStr(wm.npcs || '', 12_000), milestones: clampStr(wm.milestones || '', 8_000) },
    kbEntries,
    summaryConfig: {
      enabled: sm.enabled !== false, msgThreshold: Math.round(clampNum(sm.msgThreshold, 16, 200, 48)),
      tokenThreshold: Math.round(clampNum(sm.tokenThreshold, 4000, 120_000, 24_000)),
      keepRecent: Math.round(clampNum(sm.keepRecent, 4, 40, 10)), template: clampStr(sm.template || '', 6000),
      ...(typeof sm.lazyEnabled === 'boolean' ? { lazyEnabled: sm.lazyEnabled } : {}), ...(sm.lazyIdleMinutes != null ? { lazyIdleMinutes: Math.round(clampNum(sm.lazyIdleMinutes, 5, 240, 25)) } : {}),
      ...(sm.softTokenThreshold != null ? { softTokenThreshold: Math.round(clampNum(sm.softTokenThreshold, 4000, 110_000, 24_000)) } : {}), ...(sm.hardTokenThreshold != null ? { hardTokenThreshold: Math.round(clampNum(sm.hardTokenThreshold, 8000, 120_000, 70_000)) } : {})
    },
    muteAutoTts: src.muteAutoTts === true,
    createdAt: Number(src.createdAt) || ts, updatedAt: Number(src.updatedAt) || ts
  };
}

export function createCampaignFromPreset(presetId = 'fantasy', overrides = {}) {
  const preset = RPG_PRESETS.find(p => p.id === presetId) || RPG_PRESETS[1];
  return normalizeRpgCampaign({
    ...structuredClone(preset),
    id: createId('camp'), presetId: preset.id, title: overrides.title || preset.name,
    ...overrides, createdAt: now(), updatedAt: now()
  });
}

export function createParallelCampaignForChar(sourceChar = {}, overrides = {}) {
  const snap = { name: sourceChar?.name || '', avatar: sourceChar?.avatar || '', description: sourceChar?.description || '', prompt: sourceChar?.prompt || '' };
  return normalizeRpgCampaign({
    id: createId('camp'), presetId: 'parallel_neutral',
    title: overrides.title || `${snap.name || '伴侣'} · 平行剧本`,
    perspective: 'duo', skin: 'velvet', sensitivity: 'high', choicesEnabled: true,
    sourceCharId: sourceChar?.id || '', sourceCharSnapshot: snap,
    partnerPersona: { name: snap.name, personality: snap.description, prompt: snap.prompt },
    worldSetting: '', opening: '',
    difficulty: { world: 'standard', pacing: 'slowburn' },
    fields: createParallelNeutralFields(),
    lensSlot: { enabled: false, content: '近景慢镜头模式：放慢时间流速，聚焦呼吸起伏、指尖触感、眼神躲闪与微妙心理拉扯，禁止跳过过程。', autoTriggerField: 'pulse', autoTriggerOp: '>=', autoTriggerValue: 75 },
    kbEntries: [], ...overrides, createdAt: now(), updatedAt: now()
  });
}

export function exportCampaignBlueprintJson(campaign) {
  return JSON.stringify({ format: 'qiban-rpg-blueprint', version: 2, exportedAt: now(), campaign: normalizeRpgCampaign(campaign) }, null, 2);
}

export function importCampaignBlueprintJson(rawText = '') {
  const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  const src = parsed?.campaign && typeof parsed.campaign === 'object' ? parsed.campaign : parsed;
  if (!src || typeof src !== 'object') throw new Error('无效的剧本蓝图 JSON。');
  return normalizeRpgCampaign({ ...src, id: createId('camp'), createdAt: now(), updatedAt: now() });
}

export function buildAiBlueprintPrompt(description = '', { perspective = 'world', sourceChar = null } = {}) {
  const desc = clampStr(description, 1500);
  if (!desc) throw new Error('请先用一句话描述你想玩的剧本世界。');
  const charHint = sourceChar?.name ? `\n绑定平行角色：${sourceChar.name}（${clampStr(sourceChar.description || '', 120)}）` : '';
  return [
    {
      role: 'system',
      content: `你是 RPG 剧本蓝图设计师。根据用户的一句话灵感，生成严格 JSON 对象（不要任何 Markdown 说明），包含：
- title: 剧本名称（4~20字）
- perspective: "${perspective}"（"duo" 伴侣双人 或 "world" 世界冒险 GM）
- worldSetting: 120~360字世界观背景与核心规则
- opening: 80~200字开场白
- difficulty: {"world":"relaxed|standard|hardcore|nightmare","pacing":"smooth|slowburn|high_resistance"}
- fields: 6~10 个自定义状态栏积木，含 type（bar/counter/tags/text/list）、owner（partner/player/shared）、pinned（布尔）与 hint（可选更新提示）
- cast: 1~3 名初始核心角色（含 name/appearance/personality/relation/outfit）
- kbEntries: 2~4 条初始世界书（activation 支持 "static" / "keyword" / "threshold"）。`
    },
    { role: 'user', content: `剧本灵感：${desc}${charHint}` }
  ];
}

export function parseAiBlueprintJson(rawText = '', { perspective = 'world', sourceChar = null } = {}) {
  const cleaned = String(rawText || '').replace(/<(?:think|reasoning)>[\s\S]*?<\/(?:think|reasoning)>/gi, '')
    .trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('模型未返回有效的蓝图 JSON，请重试。');
  const parsed = JSON.parse(match[0]);
  return normalizeRpgCampaign({
    ...parsed, id: createId('camp'), perspective: parsed.perspective || perspective,
    ...(sourceChar?.id ? { sourceCharId: sourceChar.id, sourceCharSnapshot: { name: sourceChar.name || '', avatar: sourceChar.avatar || '', description: sourceChar.description || '', prompt: sourceChar.prompt || '' } } : {}),
    createdAt: now(), updatedAt: now()
  });
}
