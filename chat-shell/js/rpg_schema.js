/* Pure RPG campaign blueprint schema normalization, JSON import/export & AI blueprint prompt (zero DOM). */

import { createId, now } from './storage.js';
import {
  DEFAULT_RPG_SUMMARY_TEMPLATE,
  RPG_DIFFICULTY_PACING,
  RPG_DIFFICULTY_WORLD,
  RPG_FIELD_TYPES,
  RPG_PERSPECTIVES,
  RPG_PRESETS,
  RPG_SKINS,
  RPG_THRESHOLD_OPS
} from './rpg_presets.js';

export {
  DEFAULT_RPG_SUMMARY_TEMPLATE,
  RPG_DIFFICULTY_PACING,
  RPG_DIFFICULTY_WORLD,
  RPG_FIELD_TYPES,
  RPG_PERSPECTIVES,
  RPG_PRESETS,
  RPG_SKINS,
  RPG_THRESHOLD_OPS
};

const clampStr = (v, lim) => String(v ?? '').trim().slice(0, lim);
const clampNum = (v, min, max, fb) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : fb);

export function normalizeRpgField(raw = {}, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const type = RPG_FIELD_TYPES.includes(raw.type) ? raw.type : 'text';
  const label = clampStr(raw.label || raw.name || raw.key || `字段${idx + 1}`, 24);
  if (!label) return null;
  const key = clampStr(raw.key || `f_${idx + 1}`, 32).replace(/[^a-zA-Z0-9_\u4e00-\u9fff-]/g, '_') || `f_${idx + 1}`;
  const aliases = Array.isArray(raw.aliases) ? [...new Set(raw.aliases.map(a => clampStr(a, 24)).filter(Boolean))].slice(0, 8) : [];
  const base = { id: clampStr(raw.id || `fld_${key}`, 64), key, label, aliases, type };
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
    const list = Array.isArray(raw.value) ? raw.value : String(raw.value || '').split(/[,，、;\n]+/);
    return { ...base, value: [...new Set(list.map(x => clampStr(x, 48)).filter(Boolean))].slice(0, 24) };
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

export function normalizeRpgCampaign(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {}, ts = now();
  const perspective = RPG_PERSPECTIVES.includes(src.perspective) ? src.perspective : 'world';
  const d = src.difficulty && typeof src.difficulty === 'object' ? src.difficulty : {};
  const st = src.styleOverride && typeof src.styleOverride === 'object' ? src.styleOverride : {};
  const ln = src.lensSlot && typeof src.lensSlot === 'object' ? src.lensSlot : {};
  const wm = src.worldMemory && typeof src.worldMemory === 'object' ? src.worldMemory : {};
  const sm = src.summaryConfig && typeof src.summaryConfig === 'object' ? src.summaryConfig : {};
  const sn = src.sourceCharSnapshot && typeof src.sourceCharSnapshot === 'object' ? src.sourceCharSnapshot : null;
  const fields = (Array.isArray(src.fields) ? src.fields : []).map(normalizeRpgField).filter(Boolean).slice(0, 24);
  const kbEntries = (Array.isArray(src.kbEntries) ? src.kbEntries : []).map(normalizeRpgKbEntry).filter(Boolean).slice(0, 200);
  return {
    id: clampStr(src.id || createId('camp'), 80),
    title: clampStr(src.title || src.name || '未命名剧本', 80) || '未命名剧本',
    presetId: clampStr(src.presetId || '', 40),
    skin: RPG_SKINS[src.skin] ? src.skin : (src.presetId === 'xianxia' ? 'ink' : (src.presetId === 'apocalypse' ? 'wasteland' : (perspective === 'duo' || src.presetId === 'intimate_sim' ? 'velvet' : 'tactical'))),
    choicesEnabled: src.choicesEnabled !== false,
    perspective,
    sourceCharId: clampStr(src.sourceCharId || '', 80),
    ...(sn ? { sourceCharSnapshot: { name: clampStr(sn.name || '', 80), avatar: clampStr(sn.avatar || '', 200), description: clampStr(sn.description || '', 300), prompt: clampStr(sn.prompt || '', 120_000) } } : {}),
    worldSetting: clampStr(src.worldSetting || '', 40_000),
    opening: clampStr(src.opening || '', 8_000),
    difficulty: { world: RPG_DIFFICULTY_WORLD[d.world] ? d.world : 'standard', pacing: RPG_DIFFICULTY_PACING[d.pacing] ? d.pacing : 'slowburn' },
    fields: fields.length ? fields : RPG_PRESETS[1].fields.map(normalizeRpgField),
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
      enabled: sm.enabled !== false,
      msgThreshold: Math.round(clampNum(sm.msgThreshold, 16, 200, 48)),
      tokenThreshold: Math.round(clampNum(sm.tokenThreshold, 4000, 120_000, 24_000)),
      keepRecent: Math.round(clampNum(sm.keepRecent, 4, 40, 10)),
      template: clampStr(sm.template || '', 6000)
    },
    muteAutoTts: src.muteAutoTts === true,
    createdAt: Number(src.createdAt) || ts,
    updatedAt: Number(src.updatedAt) || ts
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

export function exportCampaignBlueprintJson(campaign) {
  return JSON.stringify({ format: 'qiban-rpg-blueprint', version: 1, exportedAt: now(), campaign: normalizeRpgCampaign(campaign) }, null, 2);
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
- fields: 6~10 个自定义状态栏积木，支持 5 种 type（bar/counter/tags/text/list，务必含时辰/位置与行囊）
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
