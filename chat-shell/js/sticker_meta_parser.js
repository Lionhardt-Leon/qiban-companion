/* Pure zero-DOM sticker metadata parser, custom JSON contract & tiered slim follow-up catalog builder. */

import {
  extractMeaningfulFilenameLabel,
  formatHistoryStickerHint,
  isVisionRefusalText,
  normalizeTags
} from '../adapter/stickers-core.js';

export const CUSTOM_STICKER_VISION_MAX_TOKENS = 480;
export const CUSTOM_STICKER_VISION_SYSTEM_PROMPT = '你是聊天表情包图像标注助手，请严格遵循用户的打标要求，并仅输出符合指定 5 栏结构的纯 JSON 对象，严禁把字段标题字面量写进值中。';
export const CUSTOM_STICKER_JSON_CONTRACT = [
  '【输出格式要求（严格只输出单个合法 JSON 对象，不要 Markdown 代码块，不要把标题字面量写进值里）】',
  '{"label":"核心名称/标签(<=20字)","tags":["关键词1","关键词2","关键词3"],"details":"画面内容与细节(简洁描述神态动作穿搭)","background":"背景氛围(<=40字)","usage":"适用语境(聊天中什么情景触发发送这张图)"}'
].join('\n');
export const DEFAULT_DECISION_CATALOG_LIMIT = 80;
export const LEGACY_DETAILS_FALLBACK_MAX_CHARS = 96;

const HEADER_RULES = [
  ['label', /^(?:核心名称\s*[/／|｜]\s*标签|核心名称|核心标签|名称\s*[/／|｜]\s*标签|表情名称|名称|标签)/i],
  ['tags', /^(?:关键词\s*[（(][^）)\r\n]{0,16}[）)]|关键词|标签词|情绪词)/i],
  ['details', /^(?:画面内容与细节|画面内容|画面细节|内容与细节|画面描述|细节描述)/i],
  ['background', /^(?:背景氛围|背景与氛围|场景氛围|氛围背景|背景|氛围)/i],
  ['usage', /^(?:适用语境|适用场景|使用语境|使用场景|触发语境|触发场景|语境|场景)/i]
];
const INLINE_HEADER_RE = /(?:^|[\s\r\n，,；;｜|]+)(?:[-*•·>]\s*|\d+[.)、]\s*)*(?:[*_`#]+\s*)*[【\[]?(?:核心名称\s*[/／|｜]\s*标签|核心名称|核心标签|名称\s*[/／|｜]\s*标签|表情名称|关键词\s*[（(][^）)\r\n]{0,16}[）)]|关键词|标签词|画面内容与细节|画面内容|画面细节|内容与细节|画面描述|细节描述|背景氛围|背景与氛围|场景氛围|适用语境|适用场景|使用语境|使用场景|触发语境|触发场景)[】\]]?(?:\s*[*_`]+)*\s*[:：]\s*/gi;
const PIPE_FIVE_FIELD_RE = /[|｜](?=\s*(?:[-*•·>\d.)、\s*_`#【\[]*(?:核心名称|关键词|画面内容|画面细节|背景氛围|适用语境|适用场景)))/g;
const PLACEHOLDER_VAL_RE = /^(?:无|暂无|未填写|待补标|待补充|空|none|null|n\/a|-+|—+)$/i;
const INTERNAL_BLOCKS_RE = /<(?:state|rpg_state|rpg_choices)\b[^>]*>[\s\S]*?(?:<\/(?:state|rpg_state|rpg_choices)>|$)/gi;
const INTERNAL_TAGS_RE = /(?:\[|【)\s*(?:act|gal|sticker)\s*[:：][^\]】\r\n]{0,120}(?:\]|】)/gi;

const clipText = (text = '', maxChars = 96) => {
  const s = String(text || '').trim();
  return !s || s.length <= maxChars ? s : `${s.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
};

function matchHeaderLine(rawLine = '') {
  const s = String(rawLine || '').trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[-*•·|｜>\u2022\u25aa]+\s*/, '')
    .replace(/^(?:\d+[.)、]|[（(]\d+[）)])\s*/, '')
    .replace(/^[*_`]+|[*_`]+$/g, '')
    .trim();
  if (!s) return null;
  if ((s.startsWith('【') && s.includes('】')) || (s.startsWith('[') && s.includes(']'))) {
    const close = s.startsWith('【') ? s.indexOf('】') : s.indexOf(']');
    const head = s.slice(1, close).replace(/[*_`]+/g, '').trim();
    const rest = s.slice(close + 1).replace(/^\s*[*_`]*\s*[:：]?\s*/, '').trim();
    for (const [field, re] of HEADER_RULES) {
      const m = head.match(re);
      if (m && m[0].length === head.length) return { field, value: rest };
    }
    return null;
  }
  for (const [field, re] of HEADER_RULES) {
    const m = s.match(re);
    if (!m) continue;
    const after = s.slice(m[0].length).replace(/^\s*[*_`]+/, '');
    if (!after.trim() || /^\s*[:：]\s*$/.test(after)) return { field, value: '' };
    const colon = after.match(/^\s*[:：]\s*(.+)$/);
    if (colon) return { field, value: colon[1].trim() };
  }
  return null;
}

export const isStickerHeaderLiteral = (raw = '') => Boolean(String(raw || '').trim() && matchHeaderLine(raw));

export function stripStickerHeaderPrefix(raw = '') {
  let cur = String(raw || '').trim();
  for (let i = 0; i < 3 && cur; i++) {
    const hit = matchHeaderLine(cur);
    if (!hit) break;
    cur = hit.value.trim();
  }
  return cur.replace(/^[:：\-—\s]+/, '').trim();
}

export function appendStickerVisionJsonContract(customPrompt = '') {
  const clean = String(customPrompt || '').trim();
  return clean ? `${clean}\n\n${CUSTOM_STICKER_JSON_CONTRACT}` : '';
}

function buildPendingFallback(fallbackLabel = '', filename = '') {
  const fnLabel = extractMeaningfulFilenameLabel(filename) || extractMeaningfulFilenameLabel(fallbackLabel);
  const prevClean = stripStickerHeaderPrefix(fallbackLabel);
  const safePrev = prevClean && !isVisionRefusalText(prevClean) ? prevClean.slice(0, 40) : '';
  return {
    label: fnLabel || safePrev, tags: fnLabel ? normalizeTags([fnLabel]) : [],
    details: '', background: '', usage: '', analyzed: false, tagStatus: 'pending', refused: true, fallbackUsed: Boolean(fnLabel)
  };
}

function cleanTagsInput(raw) {
  const list = Array.isArray(raw) ? raw : (typeof raw === 'string' ? [raw] : []);
  const expanded = [];
  for (const item of list) {
    const cleaned = stripStickerHeaderPrefix(item);
    if (!cleaned || PLACEHOLDER_VAL_RE.test(cleaned)) continue;
    expanded.push(...cleaned.split(/[,，、;；/|\n]+/));
  }
  return normalizeTags(expanded).filter(t => !isStickerHeaderLiteral(t) && !isVisionRefusalText(t));
}

export function parseChineseFiveFieldSections(rawText = '') {
  const buckets = { label: [], tags: [], details: [], background: [], usage: [] };
  let active = '', matchedHeaders = 0;
  for (const rawLine of String(rawText || '').replace(PIPE_FIVE_FIELD_RE, '\n').split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const hit = matchHeaderLine(trimmed);
    if (hit) {
      matchedHeaders++; active = hit.field;
      if (hit.value) buckets[active].push(hit.value);
      continue;
    }
    if (active) buckets[active].push(trimmed);
  }
  if (!matchedHeaders) return null;
  const joinClean = arr => arr.map(stripStickerHeaderPrefix).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return {
    matchedHeaders,
    label: joinClean(buckets.label),
    tagsRaw: buckets.tags.map(stripStickerHeaderPrefix).filter(Boolean).join(','),
    details: joinClean(buckets.details),
    background: joinClean(buckets.background),
    usage: joinClean(buckets.usage)
  };
}

function finalizeParsedMeta({ label, tags, details, background, usage }, fallbackLabel, filename) {
  const probe = [label, details, background, usage, ...tags].filter(Boolean).join(' ');
  if (!probe.trim() || isVisionRefusalText(probe)) return buildPendingFallback(fallbackLabel, filename);
  const safeFallback = stripStickerHeaderPrefix(fallbackLabel).slice(0, 40);
  const finalLabel = (label || tags[0] || safeFallback || '表情').slice(0, 40);
  return {
    label: finalLabel, tags: tags.length ? tags : normalizeTags(finalLabel ? [finalLabel] : []),
    details: String(details || '').slice(0, 300), background: String(background || '').slice(0, 160),
    usage: String(usage || '').slice(0, 160), analyzed: true, tagStatus: 'done', refused: false
  };
}

export function cleanDetailsForFallback(raw = '') {
  const kept = [];
  for (const rawLine of String(raw || '').split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    const hit = matchHeaderLine(line);
    if (hit) line = hit.value.trim();
    line = line.replace(INLINE_HEADER_RE, '；').replace(/\s+/g, ' ').replace(/^[；;：:\s]+|[；;：\s]+$/g, '').trim();
    if (!line || PLACEHOLDER_VAL_RE.test(line) || isVisionRefusalText(line)) continue;
    kept.push(line);
  }
  return kept.join('；').replace(/([。！？；，、])；/g, '$1').replace(/；{2,}/g, '；').trim();
}

export function parseStickerVisionMetadata(rawText, fallbackLabel = '', { filename = '' } = {}) {
  const text = String(rawText || '').trim();
  if (isVisionRefusalText(text)) return buildPendingFallback(fallbackLabel, filename);
  const candidate = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (isVisionRefusalText(candidate)) return buildPendingFallback(fallbackLabel, filename);

  const start = candidate.indexOf('{'), end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(candidate.slice(start, end + 1));
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        return finalizeParsedMeta({
          label: stripStickerHeaderPrefix(obj.label ?? obj.name ?? obj['核心名称'] ?? obj['标签'] ?? ''),
          tags: cleanTagsInput(obj.tags ?? obj.keywords ?? obj['关键词'] ?? []),
          details: stripStickerHeaderPrefix(obj.details ?? obj.description ?? obj['画面内容与细节'] ?? obj['画面细节'] ?? ''),
          background: stripStickerHeaderPrefix(obj.background ?? obj['背景氛围'] ?? ''),
          usage: stripStickerHeaderPrefix(obj.usage ?? obj.scene ?? obj['适用语境'] ?? obj['适用场景'] ?? '')
        }, fallbackLabel, filename);
      }
    } catch {}
  }

  const firstLine = candidate.split(/\r?\n/).map(l => l.trim()).find(Boolean) || '';
  if (/[|｜]/.test(firstLine)) {
    let mood = '', expr = '', usage = '';
    for (const seg of firstLine.split(/[|｜]/).map(s => s.trim()).filter(Boolean)) {
      const m = seg.match(/^(情绪|神态|表情|适用场景|场景|语境)\s*[:：]\s*(.+)$/);
      if (!m || !m[2].trim() || isVisionRefusalText(m[2])) continue;
      if (m[1] === '情绪') mood = m[2].trim();
      else if (m[1] === '神态' || m[1] === '表情') expr = m[2].trim();
      else usage = m[2].trim();
    }
    if (mood || expr || usage) {
      const summary = [mood ? `情绪：${mood}` : '', expr ? `神态：${expr}` : '', usage ? `适用场景：${usage}` : ''].filter(Boolean).join('｜').slice(0, 60);
      return finalizeParsedMeta({
        label: mood || expr,
        tags: normalizeTags([mood, ...expr.split(/[、，,\s/／]+/), ...usage.split(/[、，,\s/／]+/)].filter(Boolean)),
        details: summary, background: '', usage
      }, fallbackLabel, filename);
    }
  }

  const sec = parseChineseFiveFieldSections(candidate);
  if (sec) {
    return finalizeParsedMeta({
      label: sec.label, tags: cleanTagsInput(sec.tagsRaw),
      details: sec.details, background: sec.background, usage: sec.usage
    }, fallbackLabel, filename);
  }

  const compact = stripStickerHeaderPrefix(firstLine.replace(/^["'「『【]+|["'」』】]+$/g, '').trim());
  if (!compact || isVisionRefusalText(compact)) return buildPendingFallback(fallbackLabel, filename);
  const label = compact.slice(0, 30);
  return {
    label, tags: normalizeTags(label ? [label] : []),
    details: cleanDetailsForFallback(candidate).slice(0, 300), background: '', usage: '',
    analyzed: true, tagStatus: 'done', refused: false
  };
}

export const stripInternalBlocksForSticker = (text = '') =>
  String(text || '').replace(INTERNAL_BLOCKS_RE, '').replace(INTERNAL_TAGS_RE, '').replace(/\n{3,}/g, '\n\n').trim();

export function selectDeterministicStickers(stickers = [], limit = DEFAULT_DECISION_CATALOG_LIMIT) {
  if (!Array.isArray(stickers) || !stickers.length) return [];
  return stickers.slice(0, Math.max(1, Math.floor(Number(limit) || DEFAULT_DECISION_CATALOG_LIMIT)));
}

export function formatStickerCatalogLine(item = {}) {
  const id = String(item?.id || '').trim();
  const rawLabel = String(item?.label || '').trim(), rawUsage = String(item?.usage || '').trim();
  const rawDetails = String(item?.details || item?.description || '').trim();
  const rawTagsList = Array.isArray(item?.tags) ? item.tags
    : (Array.isArray(item?.keywords) ? item.keywords : (typeof item?.tags === 'string' ? [item.tags] : (typeof item?.keywords === 'string' ? [item.keywords] : [])));
  const labelHitHeader = isStickerHeaderLiteral(rawLabel), usageHitHeader = isStickerHeaderLiteral(rawUsage);
  const tagsHitHeader = rawTagsList.some(t => isStickerHeaderLiteral(t));

  let cleanLabel = stripStickerHeaderPrefix(rawLabel), cleanUsage = stripStickerHeaderPrefix(rawUsage);
  if (PLACEHOLDER_VAL_RE.test(cleanLabel) || isVisionRefusalText(cleanLabel)) cleanLabel = '';
  if (PLACEHOLDER_VAL_RE.test(cleanUsage) || isVisionRefusalText(cleanUsage)) cleanUsage = '';
  const cleanTags = cleanTagsInput(rawTagsList);
  const isLegacyOrIncomplete = !cleanUsage || usageHitHeader || !cleanLabel || labelHitHeader || !cleanTags.length || tagsHitHeader;

  if (!isLegacyOrIncomplete) {
    const compactTags = cleanTags.slice(0, 3).join('/');
    return [id, clipText(cleanLabel, 14), clipText(cleanUsage, 28), clipText(compactTags, 16)].join('|');
  }
  const fallbackLabel = cleanLabel || extractMeaningfulFilenameLabel(item?.name || '');
  const cleanedDetails = cleanDetailsForFallback(rawDetails);
  const parts = [id];
  if (fallbackLabel) parts.push(clipText(fallbackLabel, 14));
  if (cleanUsage) parts.push(clipText(cleanUsage, 36));
  if (cleanTags.length) parts.push(`词:${clipText(cleanTags.slice(0, 5).join('/'), 24)}`);
  if (cleanedDetails) parts.push(`细节:${clipText(cleanedDetails, LEGACY_DETAILS_FALLBACK_MAX_CHARS)}`);
  return parts.join('|');
}

export function buildSlimStickerDecisionMessages({
  character, stickers = [], recentMessages = [], userText = '', assistantText = '', limit = DEFAULT_DECISION_CATALOG_LIMIT
} = {}) {
  const candidates = selectDeterministicStickers(stickers, limit);
  const catalog = candidates.map(formatStickerCatalogLine).join('\n');
  const personaSnippet = String(character?.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const cleanUser = clipText(stripInternalBlocksForSticker(userText), 220);
  const cleanAssistant = clipText(stripInternalBlocksForSticker(assistantText), 260);

  const priorFiltered = (Array.isArray(recentMessages) ? recentMessages : []).slice(-4).map(item => {
    const who = item.role === 'user' ? '用户' : (item.speakerName || character?.name || '角色');
    const body = clipText(stripInternalBlocksForSticker(formatHistoryStickerHint(item).text || ''), 100);
    return { role: item.role, text: body, line: body ? `${who}：${body}` : '' };
  }).filter(x => x.line);
  while (priorFiltered.length && cleanAssistant && priorFiltered.at(-1).role === 'assistant' && priorFiltered.at(-1).text === clipText(cleanAssistant, 100)) priorFiltered.pop();
  while (priorFiltered.length && cleanUser && priorFiltered.at(-1).role === 'user' && priorFiltered.at(-1).text === clipText(cleanUser, 100)) priorFiltered.pop();
  const compactRecent = priorFiltered.slice(-2).map(x => x.line);

  const system = [
    `你是「${character?.name || '当前角色'}」的表情包追发决策器。规则：1.【明确命中必发】对话提到或暗示某张图名称/关键词/语境/细节时必选最匹配 ID；2.【自然语境】情绪明显且契合时可补发；3.【不刷屏】平淡问答或刚发过图且未再要图时返回 {"send":false}；4. 仅选目录真实 ID，只输出一行 JSON：{"send":true,"stickerId":"ID"} 或 {"send":false}。`,
    personaSnippet ? `【人设】${personaSnippet}` : '',
    `【候选目录(ID|名称|语境|关键词，${candidates.length}/${stickers.length})】\n${catalog}`
  ].filter(Boolean).join('\n\n');

  const user = [
    compactRecent.length ? `【近期】\n${compactRecent.join('\n')}` : '',
    `【用户】${cleanUser || '（无文字）'}`,
    `【回复】${cleanAssistant || '（无文字）'}`,
    '仅输出一行JSON：'
  ].filter(Boolean).join('\n');

  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}
