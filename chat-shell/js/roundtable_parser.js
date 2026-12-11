/* Zero-DOM Roundtable parser: @ mentions, resilient JSON unwrapping, safety filter & speaker selection. */

import { extractStreamingJsonText } from '../adapter/roundtable-pool.js';
import { stripAssistantTags } from '../adapter/kv-cache.js';

export const PLAYER_ID = 'player';
export const ALL_ID = 'all';
export const HANDOFF_INTENT = 'handoff_to_player';

const ALLOWED_INTENTS = new Set(['answer', 'react', 'tease', 'ask', 'shift_topic', 'idle', HANDOFF_INTENT]);
const ALLOWED_EMOTIONS = new Set(['neutral', 'happy', 'shy', 'jealous', 'teasing', 'serious']);

const SAFE_FALLBACKS = Object.freeze({
  answer: ['这个话题我想先听听你的想法。', '嗯，我同意，不过也想听你怎么选。'],
  followup: ['说着说着就热闹起来了，你也来评一句吧。', '我补一句就好，最后还是想听你的决定。'],
  idle: ['安静下来的时候，大家都在等你开口呢。', '要不要选个新话题聊聊？'],
  handoff: ['再让我们聊下去就太热闹了，你来定方向吧？', '这个问题交给你啦，听你的选择。']
});

const HOSTILE_PATTERNS = [
  /让.*远点/, /讨厌(?:她|你|他|它)/, /只能属于我/, /只属于我一个/,
  /配不上/, /抛弃(?:她|她们|其他|别人)/, /滚开/, /不许.*接近/, /你不配/
];

const escapeRegExp = s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pickRandom = list => list[Math.floor(Math.random() * list.length)] || list[0] || '';

export const normalizeAtText = (text = '') => String(text || '').replace(/＠/g, '@').trim();

export function removeLeadingAtToken(text = '') {
  return normalizeAtText(text).replace(/^@\s*[^\s，。！？、：:]+[\s，。！？、：:]*/, '').trim();
}

export function hasAllMention(text = '') {
  const s = normalizeAtText(text);
  return /@(?:全体|所有人|大家|各位|all)(?=$|[\s,，。！？、：:])|大家|各位|所有人|每个人|都说说|一起说/.test(s);
}

export function collectMentionedParticipants(text = '', participants = [], { includeNameKeywords = true } = {}) {
  const source = normalizeAtText(text);
  if (!source || !Array.isArray(participants) || !participants.length) return [];
  if (hasAllMention(source)) return [...participants];
  const scored = [];
  for (const item of participants) {
    const name = String(item?.name || '').trim();
    if (!name) continue;
    const explicitRe = new RegExp(`@\\s*${escapeRegExp(name)}(?=$|[\\s,，。！？、：:])`);
    const expMatch = explicitRe.exec(source);
    if (expMatch) {
      scored.push({ item, pos: expMatch.index, explicit: 1 });
      continue;
    }
    if (includeNameKeywords && [...name].length >= 2) {
      const idx = source.indexOf(name);
      if (idx >= 0) scored.push({ item, pos: idx, explicit: 0 });
    }
  }
  scored.sort((a, b) => b.explicit - a.explicit || a.pos - b.pos);
  const seen = new Set();
  return scored.filter(s => !seen.has(s.item.id) && seen.add(s.item.id)).map(s => s.item);
}

export function collectBotMentionCandidates(text = '', participants = [], speaker = null, groupSettings = {}) {
  const source = groupSettings?.botAtMentionTriggersReply ? text : removeLeadingAtToken(text);
  return collectMentionedParticipants(source, participants, { includeNameKeywords: true })
    .filter(item => item && item.id !== speaker?.id);
}

export function extractAtQueryAtCursor(text = '', cursorPos = 0) {
  const s = String(text || '');
  const pos = Math.max(0, Math.min(s.length, Number(cursorPos) || 0));
  const before = s.slice(0, pos);
  const m = /(?:^|[\s，。！？、：:])([@＠]([^\s@＠，。！？、：:]{0,24}))$/.exec(before);
  if (!m) return null;
  return { start: pos - m[1].length, end: pos, query: m[2] || '' };
}

function extractJsonObjectText(text = '') {
  const s = String(text || '');
  let start = s.indexOf('{');
  while (start >= 0) {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) return s.slice(start, i + 1);
      }
    }
    start = s.indexOf('{', start + 1);
  }
  return '';
}

function tryJson(text) {
  try { return { ok: true, value: JSON.parse(text) }; } catch (error) { return { ok: false, error }; }
}

function repairLooseJson(objText) {
  return String(objText || '')
    .replace(/[“”]([\w$-]+)[“”]\s*:/g, '"$1":')
    .replace(/:\s*[“”]([^“”]*?)[“”](?=\s*[,}\]])/g, ': "$1"')
    .replace(/[‘’]([\w$-]+)[‘’]\s*:/g, '"$1":')
    .replace(/:\s*[‘’]([^‘’]*?)[‘’](?=\s*[,}\]])/g, ': "$1"')
    .replace(/,\s*([}\]])/g, '$1');
}

export function parseRoundtableJson(rawContent = '') {
  const cleaned = String(rawContent || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  if (!cleaned) throw new Error('LLM 返回空内容');

  const direct = tryJson(cleaned);
  if (direct.ok && direct.value && typeof direct.value === 'object') return direct.value;

  const objText = extractJsonObjectText(cleaned);
  if (objText) {
    const ext = tryJson(objText);
    if (ext.ok && ext.value && typeof ext.value === 'object') return ext.value;
    const fixed = tryJson(repairLooseJson(objText));
    if (fixed.ok && fixed.value && typeof fixed.value === 'object') return fixed.value;
  }

  const partial = extractStreamingJsonText(cleaned).trim();
  if (partial) return { text: partial, truncated: true };

  if (!cleaned.startsWith('{') || !cleaned.includes('":')) {
    return { text: cleaned, plainText: true };
  }
  throw new Error('LLM JSON 解析失败');
}

export function sanitizeBotText(value = '', speakerName = '') {
  let text = stripAssistantTags(String(value || ''))
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim();
  if (speakerName) {
    text = text.replace(new RegExp(`^\\s*(?:${escapeRegExp(speakerName)}|我)\\s*[:：]\\s*`), '').trim();
  }
  return text;
}

export const containsHostileText = (text = '') => HOSTILE_PATTERNS.some(re => re.test(String(text || '')));
export const isPassivePlayerText = (text = '') => /^(嗯|恩|好|好的|继续|然后呢|你们说|你们继续|接着说|说吧|啊|哦)[~!！?？。]*$/i.test(String(text || '').trim());

export function normalizeBotPayload(raw, speaker, event = {}, participants = []) {
  const src = raw && typeof raw === 'object' ? raw : {};
  let text = sanitizeBotText(src.text, speaker?.name || '');
  let fallback = false;
  const kind = event.type === 'handoff' ? 'handoff' : (event.type === 'idle' ? 'idle' : (event.type === 'followup' ? 'followup' : 'answer'));
  if (!text || text.length > 600 || containsHostileText(text)) {
    text = pickRandom(SAFE_FALLBACKS[kind] || SAFE_FALLBACKS.answer);
    fallback = true;
  }

  const validTargets = new Set([PLAYER_ID, ALL_ID, ...(participants || []).map(p => p.id)]);
  let targetId = validTargets.has(src.targetId) ? src.targetId : (event.type === 'handoff' ? PLAYER_ID : ALL_ID);
  let intent = ALLOWED_INTENTS.has(src.intent) ? src.intent : (event.type === 'idle' ? 'idle' : (event.type === 'followup' ? 'react' : 'answer'));
  const emotion = ALLOWED_EMOTIONS.has(src.emotion) ? src.emotion : 'neutral';
  let wantsFollowUp = src.wantsFollowUp === true;
  let suggestedFollowUpTargetId = validTargets.has(src.suggestedFollowUpTargetId) && src.suggestedFollowUpTargetId !== speaker?.id
    ? src.suggestedFollowUpTargetId : '';
  const topicHint = String(src.topicHint || '').trim().slice(0, 80);

  if (event.forceHandoff || event.type === 'handoff' || intent === HANDOFF_INTENT) {
    intent = HANDOFF_INTENT;
    targetId = PLAYER_ID;
    wantsFollowUp = false;
    suggestedFollowUpTargetId = '';
  }

  return { text, targetId, intent, emotion, wantsFollowUp, suggestedFollowUpTargetId, topicHint, fallback };
}

export function chooseSpeaker(participants = [], triggerText = '', history = [], lastSpeakerId = '') {
  if (!participants.length) return null;
  const mentioned = collectMentionedParticipants(triggerText, participants, { includeNameKeywords: true });
  if (mentioned.length) return mentioned.find(p => p.id !== lastSpeakerId) || mentioned[0];
  const lastAssistant = [...(history || [])].reverse().find(m => m?.role === 'assistant');
  const qBonus = /[?？吗呢]|\b(?:why|how)\b/i.test(String(triggerText || '')) ? 3 : 0;
  return [...participants]
    .map(item => ({
      item,
      score: Math.random() * 8 + qBonus + (item.id === lastSpeakerId ? -12 : 0) + (item.id === lastAssistant?.speakerId ? -5 : 0)
    }))
    .sort((a, b) => b.score - a.score)[0]?.item || participants[0];
}

export function chooseFollowUpSpeaker(participants = [], speaker = null, event = {}, lastSpeakerId = '') {
  const candidates = (participants || [])
    .filter(item => item && item.id !== speaker?.id)
    .map(item => ({
      item,
      score: Math.random() + (item.id === event?.targetId ? -0.35 : 0) + (item.id === lastSpeakerId ? -0.25 : 0)
    }))
    .sort((a, b) => b.score - a.score);
  return candidates[0]?.item || null;
}

export function ensureTargetPrefix(reply = '', target = null, { inCall = false } = {}) {
  const text = String(reply || '').trim();
  if (!text || inCall || !target?.name || target.id === PLAYER_ID || target.id === ALL_ID) return text;
  if (text.startsWith(`@${target.name}`) || text.startsWith(`＠${target.name}`)) return text;
  return `@${target.name} ${removeLeadingAtToken(text) || text}`.trim();
}

export function stripLifeLogsSection(memBlock = '') {
  return String(memBlock || '').replace(/\n*【近期生活打卡（近7天）】[\s\S]*$/g, '').trim();
}
