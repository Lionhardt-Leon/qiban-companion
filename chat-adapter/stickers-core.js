/* Per-character AI sticker packs, streaming 1GB ZIP extraction, vision metadata & two-step follow-up decision. Copyright (c) Qiban Companion. */

export const MAX_STICKERS_PER_CHARACTER = 500;
export const MAX_STICKER_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_STICKER_ZIP_BYTES = 1024 * 1024 * 1024; // 1 GB
const MAX_ZIP_ENTRIES = 10000;
const MAX_CENTRAL_DIR_BYTES = 16 * 1024 * 1024;

export const STICKER_IMAGE_MIMES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif'
};

export function extensionOf(name = '') {
  const clean = String(name || '').split(/[\\/]/).pop() || '';
  const dot = clean.lastIndexOf('.');
  return dot > 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

export function deriveStickerLabel(filename = '', fallbackIndex = 1) {
  const base = (String(filename || '').split(/[\\/]/).pop() || '').replace(/\.[^.]+$/, '');
  const cleaned = base
    .replace(/^\d+[\s._\-]+/, '')
    .replace(/_+/g, ' ')
    .trim();
  return (cleaned || `表情${fallbackIndex}`).slice(0, 40);
}

export function decodeZipFilename(bytes, utf8Flag = false) {
  if (utf8Flag) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {}
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {}
  try {
    return new TextDecoder('gb18030').decode(bytes);
  } catch {}
  try {
    return new TextDecoder('latin1').decode(bytes);
  } catch {
    return String.fromCharCode(...bytes);
  }
}

function isSafeImageZipPath(rawName) {
  const normalized = String(rawName || '').replace(/\\/g, '/');
  if (!normalized || normalized.endsWith('/')) return false;
  const parts = normalized.split('/').filter(Boolean);
  if (!parts.length) return false;
  if (parts.some(part => part === '__MACOSX' || part === '..' || part.startsWith('.'))) return false;
  const base = parts[parts.length - 1];
  if (!base || base.startsWith('._') || base === '.DS_Store') return false;
  return Boolean(STICKER_IMAGE_MIMES[extensionOf(base)]);
}

function readUint16(view, offset) {
  return view.getUint16(offset, true);
}

function readUint32(view, offset) {
  return view.getUint32(offset, true);
}

/**
 * Streaming ZIP image extractor that reads only small byte ranges (safe for 1 GB ZIPs in WKWebView).
 * `readRange(start, end)` must resolve to a Uint8Array covering [start, end).
 */
export async function streamZipImageEntries(size, readRange, inflateRaw, onEntry) {
  if (!Number.isFinite(size) || size < 22 || size > MAX_STICKER_ZIP_BYTES) {
    throw new Error('表情包压缩文件大小无效或超过 1GB 上限。');
  }

  const tailSize = Math.min(size, 65557);
  const tailStart = size - tailSize;
  const tail = await readRange(tailStart, size);
  const tailView = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);

  let eocd = -1;
  for (let offset = tail.byteLength - 22; offset >= 0; offset--) {
    if (readUint32(tailView, offset) === 0x06054b50) {
      const commentLen = readUint16(tailView, offset + 20);
      if (offset + 22 + commentLen === tail.byteLength) {
        eocd = offset;
        break;
      }
    }
  }
  if (eocd < 0) throw new Error('不是有效的 ZIP 表情包文件。');

  const entryCount = readUint16(tailView, eocd + 10);
  const centralSize = readUint32(tailView, eocd + 12);
  const centralOffset = readUint32(tailView, eocd + 16);
  if (entryCount === 0 || entryCount > MAX_ZIP_ENTRIES || centralSize > MAX_CENTRAL_DIR_BYTES || centralOffset + centralSize > size) {
    throw new Error('ZIP 目录无效或条目数量过多。');
  }

  const central = await readRange(centralOffset, centralOffset + centralSize);
  const centralView = new DataView(central.buffer, central.byteOffset, central.byteLength);

  const candidates = [];
  let cursor = 0;
  let skipped = 0;

  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > central.byteLength || readUint32(centralView, cursor) !== 0x02014b50) {
      throw new Error('ZIP 目录已损坏。');
    }
    const flags = readUint16(centralView, cursor + 8);
    const method = readUint16(centralView, cursor + 10);
    const compressedSize = readUint32(centralView, cursor + 20);
    const uncompressedSize = readUint32(centralView, cursor + 24);
    const nameLen = readUint16(centralView, cursor + 28);
    const extraLen = readUint16(centralView, cursor + 30);
    const commentLen = readUint16(centralView, cursor + 32);
    const localOffset = readUint32(centralView, cursor + 42);
    const nextCursor = cursor + 46 + nameLen + extraLen + commentLen;
    if (nextCursor > central.byteLength) throw new Error('ZIP 条目长度无效。');

    const nameBytes = central.subarray(cursor + 46, cursor + 46 + nameLen);
    const rawName = decodeZipFilename(nameBytes, (flags & 0x0800) !== 0);
    cursor = nextCursor;

    if (!isSafeImageZipPath(rawName)) continue;
    if ((flags & 0x0001) !== 0 || (method !== 0 && method !== 8)) {
      skipped++;
      continue;
    }
    if (uncompressedSize <= 0 || uncompressedSize > MAX_STICKER_IMAGE_BYTES || compressedSize > MAX_STICKER_IMAGE_BYTES + 4096) {
      skipped++;
      continue;
    }
    candidates.push({ rawName, method, compressedSize, uncompressedSize, localOffset });
  }

  const total = candidates.length;
  let processed = 0;
  for (const item of candidates) {
    if (item.localOffset + 30 > size) {
      skipped++;
      continue;
    }
    const localHead = await readRange(item.localOffset, item.localOffset + 30);
    const localView = new DataView(localHead.buffer, localHead.byteOffset, localHead.byteLength);
    if (readUint32(localView, 0) !== 0x04034b50) {
      skipped++;
      continue;
    }
    const localNameLen = readUint16(localView, 26);
    const localExtraLen = readUint16(localView, 28);
    const dataStart = item.localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + item.compressedSize > size) {
      skipped++;
      continue;
    }
    const payload = await readRange(dataStart, dataStart + item.compressedSize);
    let data;
    if (item.method === 0) {
      data = payload;
    } else {
      if (typeof inflateRaw !== 'function') throw new Error('当前环境缺少 ZIP 解压函数。');
      try {
        data = inflateRaw(payload, item.uncompressedSize);
      } catch {
        skipped++;
        continue;
      }
    }
    if (!data || !data.byteLength || data.byteLength > MAX_STICKER_IMAGE_BYTES) {
      skipped++;
      continue;
    }
    const fileName = item.rawName.replace(/\\/g, '/').split('/').pop() || 'sticker.png';
    const ext = extensionOf(fileName);
    processed++;
    const keepGoing = await onEntry({
      name: fileName,
      ext,
      mime: STICKER_IMAGE_MIMES[ext] || 'image/png',
      data
    }, processed, total);
    if (keepGoing === false) {
      skipped += Math.max(0, total - processed);
      break;
    }
  }

  return { total, processed, skipped };
}

/**
 * Synchronous in-memory ZIP helper for unit tests and small buffers.
 */
export function parseZipImageEntries(input, inflateRaw) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 22 || bytes.byteLength > MAX_STICKER_ZIP_BYTES) {
    throw new Error('表情包压缩文件大小无效或超过 1GB 上限。');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  let eocd = -1;
  for (let offset = bytes.byteLength - 22; offset >= minOffset; offset--) {
    if (readUint32(view, offset) === 0x06054b50) {
      const commentLen = readUint16(view, offset + 20);
      if (offset + 22 + commentLen === bytes.byteLength) {
        eocd = offset;
        break;
      }
    }
  }
  if (eocd < 0) throw new Error('不是有效的 ZIP 表情包文件。');

  const entryCount = readUint16(view, eocd + 10);
  const centralSize = readUint32(view, eocd + 12);
  const centralOffset = readUint32(view, eocd + 16);
  if (entryCount === 0 || entryCount > MAX_ZIP_ENTRIES || centralSize > MAX_CENTRAL_DIR_BYTES || centralOffset + centralSize > bytes.byteLength) {
    throw new Error('ZIP 目录无效或条目数量过多。');
  }

  const results = [];
  let cursor = centralOffset;
  let skipped = 0;

  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > centralOffset + centralSize || readUint32(view, cursor) !== 0x02014b50) {
      throw new Error('ZIP 目录已损坏。');
    }
    const flags = readUint16(view, cursor + 8);
    const method = readUint16(view, cursor + 10);
    const compressedSize = readUint32(view, cursor + 20);
    const uncompressedSize = readUint32(view, cursor + 24);
    const nameLen = readUint16(view, cursor + 28);
    const extraLen = readUint16(view, cursor + 30);
    const commentLen = readUint16(view, cursor + 32);
    const localOffset = readUint32(view, cursor + 42);
    const nextCursor = cursor + 46 + nameLen + extraLen + commentLen;
    if (nextCursor > bytes.byteLength) throw new Error('ZIP 条目长度无效。');

    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const rawName = decodeZipFilename(nameBytes, (flags & 0x0800) !== 0);
    cursor = nextCursor;

    if (!isSafeImageZipPath(rawName)) continue;
    if ((flags & 0x0001) !== 0 || (method !== 0 && method !== 8)) {
      skipped++;
      continue;
    }
    if (uncompressedSize <= 0 || uncompressedSize > MAX_STICKER_IMAGE_BYTES) {
      skipped++;
      continue;
    }
    if (results.length >= MAX_STICKERS_PER_CHARACTER) {
      skipped++;
      continue;
    }
    if (localOffset + 30 > bytes.byteLength || readUint32(view, localOffset) !== 0x04034b50) {
      skipped++;
      continue;
    }
    const localNameLen = readUint16(view, localOffset + 26);
    const localExtraLen = readUint16(view, localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compressedSize > bytes.byteLength) {
      skipped++;
      continue;
    }
    const payload = bytes.subarray(dataStart, dataStart + compressedSize);
    let data;
    if (method === 0) {
      data = payload.slice();
    } else {
      if (typeof inflateRaw !== 'function') throw new Error('当前环境缺少 ZIP 解压函数。');
      data = inflateRaw(payload, uncompressedSize);
    }
    if (!data || !data.byteLength || data.byteLength > MAX_STICKER_IMAGE_BYTES) {
      skipped++;
      continue;
    }
    const fileName = rawName.replace(/\\/g, '/').split('/').pop() || 'sticker.png';
    const ext = extensionOf(fileName);
    results.push({
      name: fileName,
      ext,
      mime: STICKER_IMAGE_MIMES[ext] || 'image/png',
      data
    });
  }

  return { entries: results, skipped };
}

export function normalizeTags(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,，、;；/|\n]+/)
      : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = String(item || '').trim().slice(0, 24);
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

const VISION_REFUSAL_RE = /(?:无法描述|无法识别|无法生成|无法处理|无法提供|无法完成|不能提供|不能描述|不能处理|抱歉|对不起|很遗憾|违规|敏感(?:内容|画面|图像|信息)?|不便(?:描述|展示|提供|处理)?|不符合(?:规范|政策|安全)|安全政策|色情|低俗|露骨|成人内容|nsfw|\bsorry\b|\bapologize\b|\bcannot\b|\bcan't\b|\bunable\s+to\b|\binappropriate\b|\bpolicy\b|\bguidelines?\b|\bexplicit\b|\bviolat(?:e|es|ion)\b|\brefus(?:e|al)\b)/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GARBAGE_FILE_RE = /^(?:(?:img|gem[_-]?photo|dsc|dcim|pxl|mvimg|screenshot|wx[_-]?camera|mmexport|retouch|photo|image|sticker|pic|file|tmp|temp|untitled)[\s._\-]*[\da-f_\-]*|[\da-f]{12,}|[\d\s._\-()]+|表情\d+|w\d+|s\d+)$/i;

export function isVisionRefusalText(rawText = '') {
  const s = String(rawText || '').trim();
  if (!s) return true;
  return VISION_REFUSAL_RE.test(s);
}

export function extractMeaningfulFilenameLabel(filename = '') {
  const base = (String(filename || '').split(/[\\/]/).pop() || '').replace(/\.[^.]+$/, '').trim();
  if (!base || UUID_RE.test(base) || GARBAGE_FILE_RE.test(base)) return '';
  let cleaned = base
    .replace(/^(?:img|gem[_-]?photo|dsc|dcim|pxl|mvimg|screenshot|wx[_-]?camera|mmexport|retouch)[\s._\-]+/i, '')
    .replace(/^\d+[\s._\-]+/, '')
    .replace(/[\s._\-]+\d{6,}$/, '')
    .replace(/\(\d+\)$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || UUID_RE.test(cleaned) || GARBAGE_FILE_RE.test(cleaned) || isVisionRefusalText(cleaned)) return '';
  const hasCjk = /[\u4e00-\u9fff]/.test(cleaned);
  const hasWord = /[a-zA-Z]{2,}/.test(cleaned);
  if (!hasCjk && !hasWord) return '';
  return cleaned.slice(0, 30);
}

export function isStickerPendingTag(sticker) {
  if (!sticker || typeof sticker !== 'object') return true;
  if (sticker.tagStatus === 'pending') return true;
  const label = String(sticker.label || '').trim();
  if (!label || isVisionRefusalText(label) || (sticker.details && isVisionRefusalText(sticker.details))) return true;
  if (!sticker.analyzed && !(sticker.tags || []).length && !String(sticker.details || '').trim()) return true;
  return false;
}

const STICKER_HEADER_RULES = [
  ['label', /^(?:核心名称\s*[/／|｜]\s*标签|核心名称|核心标签|名称\s*[/／|｜]\s*标签|表情名称|名称|标签)/i],
  ['tags', /^(?:关键词\s*[（(][^）)\r\n]{0,16}[）)]|关键词|标签词|情绪词)/i],
  ['details', /^(?:画面内容与细节|画面内容|画面细节|内容与细节|画面描述|细节描述)/i],
  ['background', /^(?:背景氛围|背景与氛围|场景氛围|氛围背景|背景|氛围)/i],
  ['usage', /^(?:适用语境|适用场景|使用语境|使用场景|触发语境|触发场景|语境|场景)/i]
];
const STICKER_INLINE_HEADER_RE = /(?:^|[\s\r\n，,；;｜|]+)(?:[-*•·>]\s*|\d+[.)、]\s*)*(?:[*_`#]+\s*)*[【\[]?(?:核心名称\s*[/／|｜]\s*标签|核心名称|核心标签|名称\s*[/／|｜]\s*标签|表情名称|关键词\s*[（(][^）)\r\n]{0,16}[）)]|关键词|标签词|画面内容与细节|画面内容|画面细节|内容与细节|画面描述|细节描述|背景氛围|背景与氛围|场景氛围|适用语境|适用场景|使用语境|使用场景|触发语境|触发场景)[】\]]?(?:\s*[*_`]+)*\s*[:：]\s*/gi;
const STICKER_PLACEHOLDER_RE = /^(?:无|暂无|未填写|待补标|待补充|空|none|null|n\/a|-+|—+)$/i;
const STICKER_INTERNAL_BLOCKS_RE = /<(?:state|rpg_state|rpg_choices)\b[^>]*>[\s\S]*?(?:<\/(?:state|rpg_state|rpg_choices)>|$)/gi;
const STICKER_INTERNAL_TAGS_RE = /(?:\[|【)\s*(?:act|gal|sticker)\s*[:：][^\]】\r\n]{0,120}(?:\]|】)/gi;
const LEGACY_DETAILS_FALLBACK_MAX_CHARS = 96;

function matchStickerHeaderLine(rawLine = '') {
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
    for (const [field, re] of STICKER_HEADER_RULES) {
      const m = head.match(re);
      if (m && m[0].length === head.length) return { field, value: rest };
    }
    return null;
  }
  for (const [field, re] of STICKER_HEADER_RULES) {
    const m = s.match(re);
    if (!m) continue;
    const after = s.slice(m[0].length).replace(/^\s*[*_`]+/, '');
    if (!after.trim() || /^\s*[:：]\s*$/.test(after)) return { field, value: '' };
    const colon = after.match(/^\s*[:：]\s*(.+)$/);
    if (colon) return { field, value: colon[1].trim() };
  }
  return null;
}

const isStickerHeaderLiteral = raw => Boolean(String(raw || '').trim() && matchStickerHeaderLine(raw));

function stripStickerHeaderPrefix(raw = '') {
  let cur = String(raw || '').trim();
  for (let i = 0; i < 3 && cur; i++) {
    const hit = matchStickerHeaderLine(cur);
    if (!hit) break;
    cur = hit.value.trim();
  }
  return cur.replace(/^[:：\-—\s]+/, '').trim();
}

function cleanStickerTagsList(raw) {
  const list = Array.isArray(raw) ? raw : (typeof raw === 'string' ? [raw] : []);
  const expanded = [];
  for (const item of list) {
    const cleaned = stripStickerHeaderPrefix(item);
    if (!cleaned || STICKER_PLACEHOLDER_RE.test(cleaned)) continue;
    expanded.push(...cleaned.split(/[,，、;；/|\n]+/));
  }
  return normalizeTags(expanded).filter(t => !isStickerHeaderLiteral(t) && !isVisionRefusalText(t));
}

function cleanStickerDetailsText(raw = '') {
  const kept = [];
  for (const rawLine of String(raw || '').split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    const hit = matchStickerHeaderLine(line);
    if (hit) line = hit.value.trim();
    line = line.replace(STICKER_INLINE_HEADER_RE, '；').replace(/\s+/g, ' ').replace(/^[；;：:\s]+|[；;：\s]+$/g, '').trim();
    if (!line || STICKER_PLACEHOLDER_RE.test(line) || isVisionRefusalText(line)) continue;
    kept.push(line);
  }
  return kept.join('；').replace(/([。！？；，、])；/g, '$1').replace(/；{2,}/g, '；').trim();
}

const clipStickerText = (text = '', maxChars = 96) => {
  const s = String(text || '').trim();
  return !s || s.length <= maxChars ? s : `${s.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
};

function parseChineseFiveFieldText(rawText = '') {
  const normalized = String(rawText || '').replace(/[|｜](?=\s*(?:[-*•·>\d.)、\s*_`#【\[]*(?:核心名称|关键词|画面内容|画面细节|背景氛围|适用语境|适用场景)))/g, '\n');
  const buckets = { label: [], tags: [], details: [], background: [], usage: [] };
  let active = '', matchedHeaders = 0;
  for (const rawLine of normalized.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const hit = matchStickerHeaderLine(trimmed);
    if (hit) {
      matchedHeaders++;
      active = hit.field;
      if (hit.value) buckets[active].push(hit.value);
      continue;
    }
    if (active) buckets[active].push(trimmed);
  }
  if (!matchedHeaders) return null;
  const joinClean = arr => arr.map(stripStickerHeaderPrefix).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return {
    label: joinClean(buckets.label),
    tagsRaw: buckets.tags.map(stripStickerHeaderPrefix).filter(Boolean).join(','),
    details: joinClean(buckets.details),
    background: joinClean(buckets.background),
    usage: joinClean(buckets.usage)
  };
}

function buildPendingFallback(fallbackLabel = '', filename = '') {
  const fnLabel = extractMeaningfulFilenameLabel(filename) || extractMeaningfulFilenameLabel(fallbackLabel);
  const prevClean = stripStickerHeaderPrefix(fallbackLabel);
  const safePrev = prevClean && !isVisionRefusalText(prevClean) ? prevClean.slice(0, 40) : '';
  return {
    label: fnLabel || safePrev,
    tags: fnLabel ? normalizeTags([fnLabel]) : [],
    details: '',
    background: '',
    usage: '',
    analyzed: false,
    tagStatus: 'pending',
    refused: true,
    fallbackUsed: Boolean(fnLabel)
  };
}

export function parseVisionMetadata(rawText, fallbackLabel = '', { filename = '' } = {}) {
  const text = String(rawText || '').trim();
  if (isVisionRefusalText(text)) return buildPendingFallback(fallbackLabel, filename);
  const candidate = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (isVisionRefusalText(candidate)) return buildPendingFallback(fallbackLabel, filename);

  const safeFallback = stripStickerHeaderPrefix(fallbackLabel).slice(0, 40);
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(candidate.slice(start, end + 1));
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const rawL = stripStickerHeaderPrefix(obj.label ?? obj.name ?? obj['核心名称'] ?? obj['标签'] ?? '');
        const rawD = stripStickerHeaderPrefix(obj.details ?? obj.description ?? obj['画面内容与细节'] ?? obj['画面细节'] ?? '');
        const rawB = stripStickerHeaderPrefix(obj.background ?? obj['背景氛围'] ?? '');
        const rawU = stripStickerHeaderPrefix(obj.usage ?? obj.scene ?? obj['适用语境'] ?? obj['适用场景'] ?? '');
        const tags = cleanStickerTagsList(obj.tags ?? obj.keywords ?? obj['关键词'] ?? []);
        const probe = [rawL, rawD, rawB, rawU, ...tags].filter(Boolean).join(' ');
        if (!probe.trim() || isVisionRefusalText(probe)) return buildPendingFallback(fallbackLabel, filename);
        const label = (rawL || tags[0] || safeFallback).slice(0, 40);
        return {
          label,
          tags: tags.length ? tags : normalizeTags(label ? [label] : []),
          details: rawD.slice(0, 300),
          background: rawB.slice(0, 160),
          usage: rawU.slice(0, 160),
          analyzed: true,
          tagStatus: 'done',
          refused: false
        };
      }
    } catch {}
  }

  const firstLine = candidate.split(/\r?\n/).map(l => l.trim()).find(Boolean) || '';
  if (/[|｜]/.test(firstLine)) {
    const segs = firstLine.split(/[|｜]/).map(s => s.trim()).filter(Boolean);
    let mood = '', expr = '', usage = '';
    for (const seg of segs) {
      const m = seg.match(/^(情绪|神态|表情|适用场景|场景|语境)\s*[:：]\s*(.+)$/);
      if (!m) continue;
      const k = m[1], v = m[2].trim();
      if (!v || isVisionRefusalText(v)) continue;
      if (k === '情绪') mood = v;
      else if (k === '神态' || k === '表情') expr = v;
      else usage = v;
    }
    if (mood || expr || usage) {
      const label = (mood || expr || safeFallback || '表情').slice(0, 40);
      const tags = normalizeTags([mood, ...expr.split(/[、，,\s/／]+/), ...usage.split(/[、，,\s/／]+/)].filter(Boolean));
      const summary = [mood ? `情绪：${mood}` : '', expr ? `神态：${expr}` : '', usage ? `适用场景：${usage}` : ''].filter(Boolean).join('｜').slice(0, 60);
      return {
        label,
        tags: tags.length ? tags : normalizeTags([label]),
        details: summary,
        background: '',
        usage: usage.slice(0, 160),
        analyzed: true,
        tagStatus: 'done',
        refused: false
      };
    }
  }

  const sec = parseChineseFiveFieldText(candidate);
  if (sec) {
    const tags = cleanStickerTagsList(sec.tagsRaw);
    const probe = [sec.label, sec.details, sec.background, sec.usage, ...tags].filter(Boolean).join(' ');
    if (!probe.trim() || isVisionRefusalText(probe)) return buildPendingFallback(fallbackLabel, filename);
    const label = (sec.label || tags[0] || safeFallback || '表情').slice(0, 40);
    return {
      label,
      tags: tags.length ? tags : normalizeTags(label ? [label] : []),
      details: sec.details.slice(0, 300),
      background: sec.background.slice(0, 160),
      usage: sec.usage.slice(0, 160),
      analyzed: true,
      tagStatus: 'done',
      refused: false
    };
  }

  const compact = stripStickerHeaderPrefix(firstLine.replace(/^["'「『【]+|["'」』】]+$/g, '').trim());
  if (!compact || isVisionRefusalText(compact)) return buildPendingFallback(fallbackLabel, filename);
  const label = (compact || safeFallback).slice(0, 30);
  return {
    label,
    tags: normalizeTags(label ? [label] : []),
    details: cleanStickerDetailsText(candidate).slice(0, 300),
    background: '',
    usage: '',
    analyzed: true,
    tagStatus: 'done',
    refused: false
  };
}

export function characterStickerKeys(character) {
  const keys = [];
  if (character?.qibanId) keys.push(`qiban:${character.qibanId}`);
  if (character?.id) keys.push(String(character.id));
  return [...new Set(keys)];
}

export function primaryStickerKey(character) {
  return character?.qibanId ? `qiban:${character.qibanId}` : String(character?.id || '');
}

export function resolveCharacterStickerPack(character, webStore = {}, nativeContacts = []) {
  if (!character) return { enabled: true, stickers: [], key: '' };
  const keys = characterStickerKeys(character);
  const key = primaryStickerKey(character);

  const webPacks = keys
    .map(k => webStore?.[k])
    .filter(item => item && typeof item === 'object');

  const nativeContact = Array.isArray(nativeContacts)
    ? nativeContacts.find(c =>
        (character.qibanId && c?.qibanId === character.qibanId) ||
        (character.id && c?.id === character.id)
      )
    : null;
  const nativePack = nativeContact?.stickers && typeof nativeContact.stickers === 'object'
    ? nativeContact.stickers
    : null;

  let enabled = nativePack?.enabled !== false;
  const nativeOverrides = {};
  for (const pack of webPacks) {
    if (typeof pack.enabled === 'boolean') enabled = pack.enabled;
    if (pack.nativeMeta && typeof pack.nativeMeta === 'object') {
      Object.assign(nativeOverrides, pack.nativeMeta);
    }
  }

  const merged = [];
  const seen = new Set();

  if (Array.isArray(nativePack?.items)) {
    for (const item of nativePack.items) {
      if (!item?.id || !item?.url) continue;
      const id = String(item.id);
      if (seen.has(id)) continue;
      seen.add(id);
      const override = nativeOverrides[id] || {};
      merged.push({
        id,
        label: String(override.label || item.label || deriveStickerLabel(item.name || id, merged.length + 1)).slice(0, 40),
        name: String(item.name || item.label || id),
        mime: String(item.mime || 'image/png'),
        size: Number(item.size) || 0,
        url: String(item.url),
        tags: normalizeTags(override.tags?.length ? override.tags : (item.tags?.length ? item.tags : item.keywords)),
        details: String(override.details ?? override.description ?? item.details ?? item.description ?? '').slice(0, 300),
        background: String(override.background ?? item.background ?? '').slice(0, 160),
        usage: String(override.usage ?? item.usage ?? '').slice(0, 160),
        analyzed: Boolean(override.analyzed ?? item.analyzed),
        ...(override.tagStatus || item.tagStatus ? { tagStatus: String(override.tagStatus || item.tagStatus) } : {}),
        width: Number(item.width) || 256,
        height: Number(item.height) || 256,
        origin: 'native',
        cardID: nativeContact?.qibanId || character.qibanId || ''
      });
    }
  }

  for (const pack of webPacks) {
    for (const item of Array.isArray(pack.stickers) ? pack.stickers : []) {
      if (!item?.id || (!item.dataRef && !item.url && !item.dataUrl)) continue;
      const id = String(item.id);
      if (seen.has(id)) continue;
      seen.add(id);
      merged.push({
        id,
        label: String(item.label || deriveStickerLabel(item.name || id, merged.length + 1)).slice(0, 40),
        name: String(item.name || item.label || id),
        mime: String(item.mime || 'image/png'),
        size: Number(item.size) || 0,
        ...(item.dataRef ? { dataRef: String(item.dataRef) } : {}),
        ...(item.url ? { url: String(item.url) } : {}),
        ...(item.dataUrl ? { dataUrl: String(item.dataUrl) } : {}),
        tags: normalizeTags(item.tags?.length ? item.tags : item.keywords),
        details: String(item.details || item.description || '').slice(0, 300),
        background: String(item.background || '').slice(0, 160),
        usage: String(item.usage || '').slice(0, 160),
        analyzed: Boolean(item.analyzed),
        ...(item.tagStatus ? { tagStatus: String(item.tagStatus) } : {}),
        width: Number(item.width) || 256,
        height: Number(item.height) || 256,
        origin: 'web'
      });
    }
  }

  return { enabled, stickers: merged.slice(0, MAX_STICKERS_PER_CHARACTER), key };
}

export function stickerToAttachment(sticker) {
  return {
    id: `aisticker_${sticker.id}_${Date.now().toString(36)}`,
    type: 'image',
    name: sticker.label || sticker.name || sticker.id,
    mime: sticker.mime || 'image/png',
    size: sticker.size || 0,
    ...(sticker.dataRef ? { dataRef: sticker.dataRef } : {}),
    ...(sticker.url ? { url: sticker.url } : {}),
    ...(sticker.dataUrl ? { dataUrl: sticker.dataUrl } : {}),
    source: 'sticker',
    width: sticker.width || 256,
    height: sticker.height || 256
  };
}

export function selectCandidateStickers(stickers = [], queryText = '', limit = 80) {
  if (!Array.isArray(stickers) || stickers.length <= limit) return [...(stickers || [])];
  const query = String(queryText || '').toLowerCase();
  const terms = new Set();
  for (const word of query.split(/[\s,，。！？!?、:：;；（）()【】\[\]"'“”‘’]+/)) {
    if (word.length >= 2) terms.add(word);
  }
  const cjk = query.replace(/[^\u4e00-\u9fff]/g, '');
  for (let i = 0; i + 1 < cjk.length; i++) {
    terms.add(cjk.slice(i, i + 2));
  }
  const scored = stickers.map((item, idx) => {
    const haystack = [item.label, ...(item.tags || []), item.details, item.background, item.usage, item.name]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    let score = 0;
    if (item.label && query.includes(item.label.toLowerCase())) score += 20;
    for (const tag of item.tags || []) {
      if (tag && query.includes(tag.toLowerCase())) score += 12;
    }
    for (const term of terms) {
      if (haystack.includes(term)) score += 3;
    }
    return { item, idx, score };
  });
  const topMatched = scored.filter(entry => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, Math.min(60, limit));
  const picked = new Set(topMatched.map(e => e.item.id));
  const result = topMatched.map(e => e.item);
  const rest = stickers.filter(item => !picked.has(item.id));
  const remainingSlots = limit - result.length;
  if (remainingSlots > 0 && rest.length) {
    const step = Math.max(1, Math.floor(rest.length / remainingSlots));
    for (let i = 0; i < rest.length && result.length < limit; i += step) {
      result.push(rest[i]);
    }
  }
  return result;
}

export function formatStickerKnowledgeLine(item = {}) {
  const id = String(item?.id || '').trim();
  const rawLabel = String(item?.label || '').trim();
  const rawUsage = String(item?.usage || '').trim();
  const rawDetails = String(item?.details || item?.description || '').trim();
  const rawTagsList = Array.isArray(item?.tags) ? item.tags
    : (Array.isArray(item?.keywords) ? item.keywords : (typeof item?.tags === 'string' ? [item.tags] : (typeof item?.keywords === 'string' ? [item.keywords] : [])));

  const labelHitHeader = isStickerHeaderLiteral(rawLabel);
  const usageHitHeader = isStickerHeaderLiteral(rawUsage);
  const tagsHitHeader = rawTagsList.some(t => isStickerHeaderLiteral(t));

  let cleanLabel = stripStickerHeaderPrefix(rawLabel);
  if (STICKER_PLACEHOLDER_RE.test(cleanLabel) || isVisionRefusalText(cleanLabel)) cleanLabel = '';
  let cleanUsage = stripStickerHeaderPrefix(rawUsage);
  if (STICKER_PLACEHOLDER_RE.test(cleanUsage) || isVisionRefusalText(cleanUsage)) cleanUsage = '';
  const cleanTags = cleanStickerTagsList(rawTagsList);

  const isLegacyOrIncomplete = !cleanUsage || usageHitHeader || !cleanLabel || labelHitHeader || !cleanTags.length || tagsHitHeader;
  const fallbackLabel = cleanLabel || extractMeaningfulFilenameLabel(item?.name || '');

  if (!isLegacyOrIncomplete) {
    const compactTags = cleanTags.slice(0, 3).join('/');
    return [id, clipStickerText(cleanLabel, 14), clipStickerText(cleanUsage, 28), clipStickerText(compactTags, 16)].join('|');
  }

  const cleanedDetails = cleanStickerDetailsText(rawDetails);
  const parts = [id];
  if (fallbackLabel) parts.push(clipStickerText(fallbackLabel, 14));
  if (cleanUsage) parts.push(clipStickerText(cleanUsage, 36));
  if (cleanTags.length) parts.push(`词:${clipStickerText(cleanTags.slice(0, 5).join('/'), 24)}`);
  if (cleanedDetails) parts.push(`细节:${clipStickerText(cleanedDetails, LEGACY_DETAILS_FALLBACK_MAX_CHARS)}`);
  return parts.join('|');
}

const stripInternalBlocks = text => String(text || '')
  .replace(STICKER_INTERNAL_BLOCKS_RE, '')
  .replace(STICKER_INTERNAL_TAGS_RE, '')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

function cleanStickerPreviewLabel(raw = '') {
  const cleaned = String(raw || '')
    .split(/\r?\n/)
    .map(line => stripStickerHeaderPrefix(line).replace(STICKER_INLINE_HEADER_RE, ' ').trim())
    .filter(s => s && !STICKER_PLACEHOLDER_RE.test(s) && !isVisionRefusalText(s))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned && !STICKER_PLACEHOLDER_RE.test(cleaned) && !isVisionRefusalText(cleaned) ? cleaned : '';
}

function formatStickerCapabilityPreviewItem(item = {}) {
  const cleanLabel = cleanStickerPreviewLabel(item?.label || '');
  const cleanTags = cleanStickerTagsList(item?.tags?.length ? item.tags : (item?.keywords || []));
  let displayLabel = cleanLabel || extractMeaningfulFilenameLabel(item?.name || '');
  if (!displayLabel) {
    const cleanedDetails = cleanStickerDetailsText(item?.details || item?.description || '');
    const firstDetailSeg = cleanedDetails
      .split(/[；;。！？!?\r\n]+/)
      .map(s => s.trim())
      .find(Boolean) || '';
    if (firstDetailSeg) displayLabel = clipStickerText(firstDetailSeg, 16);
  }
  if (!displayLabel) {
    const cleanUsage = cleanStickerPreviewLabel(item?.usage || '');
    const firstUsageSeg = cleanUsage
      .split(/[；;。！？!?\r\n]+/)
      .map(s => s.trim())
      .find(Boolean) || '';
    if (firstUsageSeg) displayLabel = clipStickerText(firstUsageSeg, 16);
  }
  if (!displayLabel && cleanTags.length) displayLabel = cleanTags[0];
  if (!displayLabel) return '';
  const shownTags = cleanTags.slice(0, 3);
  if (!shownTags.length || (shownTags.length === 1 && shownTags[0].toLowerCase() === displayLabel.toLowerCase())) {
    return displayLabel;
  }
  return `${displayLabel}(${shownTags.join('/')})`;
}

/**
 * Compact awareness block placed at the END of the Step-1 reply system prompt so the roleplay model
 * knows it owns these stickers/photos and will respond naturally (never claiming "I cannot send images").
 */
export function buildStickerCapabilityPrompt(character, webStore = {}, nativeContacts = [], options = {}) {
  const pack = resolveCharacterStickerPack(character, webStore, nativeContacts);
  if (!pack.enabled || !pack.stickers.length) return '';
  const preview = pack.stickers
    .slice(0, 30)
    .map(formatStickerCapabilityPreviewItem)
    .filter(Boolean)
    .join('、');
  const more = pack.stickers.length > 30 ? ` 等共 ${pack.stickers.length} 张` : `（共 ${pack.stickers.length} 张）`;
  const summaryLine = preview
    ? `你（${character?.name || '当前角色'}）拥有自己的专属表情包／配图库，涵盖：${preview}${more}。`
    : `你（${character?.name || '当前角色'}）拥有自己的专属表情包／配图库（共 ${pack.stickers.length} 张）。`;
  return [
    '【角色专属表情包／配图能力说明】',
    summaryLine,
    '你发完本条文字回复后，系统会由你自行判断并紧接着补发一张最合适的专属表情包／配图作为单独的下一条消息。',
    '因此：当用户想看你表情包里有的内容（例如提到某个标签、穿搭、表情、场景或风格）时，请按人设自然答应或回应，绝不要说“我发不了图片／我没有表情包”；本条只需输出自然的对话文字即可，无需在文字里写技术标签。'
  ].join('\n');
}

/**
 * Step-2 autonomous follow-up sticker decision prompt.
 * Deterministic catalog in static system prefix (Flash KV-Cache friendly) + slim 1-2 turn dynamic user context.
 */
export function buildStickerDecisionMessages({
  character,
  stickers = [],
  recentMessages = [],
  userText = '',
  assistantText = '',
  limit = 80
}) {
  const cap = Math.max(1, Math.floor(Number(limit) || 80));
  const candidates = Array.isArray(stickers) ? stickers.slice(0, cap) : [];
  const catalog = candidates.map(formatStickerKnowledgeLine).join('\n');
  const personaSnippet = String(character?.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const cleanUser = clipStickerText(stripInternalBlocks(userText), 220);
  const cleanAssistant = clipStickerText(stripInternalBlocks(assistantText), 260);

  const priorFiltered = (Array.isArray(recentMessages) ? recentMessages : []).slice(-4).map(item => {
    const who = item.role === 'user' ? '用户' : (item.speakerName || character?.name || '角色');
    const hint = formatHistoryStickerHint(item);
    const body = clipStickerText(stripInternalBlocks(hint.text || ''), 100);
    return { role: item.role, text: body, line: body ? `${who}：${body}` : '' };
  }).filter(x => x.line);

  while (priorFiltered.length && cleanAssistant && priorFiltered.at(-1).role === 'assistant' && priorFiltered.at(-1).text === clipStickerText(cleanAssistant, 100)) {
    priorFiltered.pop();
  }
  while (priorFiltered.length && cleanUser && priorFiltered.at(-1).role === 'user' && priorFiltered.at(-1).text === clipStickerText(cleanUser, 100)) {
    priorFiltered.pop();
  }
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

  return [
    { role: 'system', content: system },
    { role: 'user', content: user }
  ];
}

export function matchStickerInList(token, stickers = []) {
  const value = String(token || '').trim();
  if (!value) return null;
  const lower = value.toLowerCase();
  return stickers.find(item => item.id.toLowerCase() === lower)
    || stickers.find(item => item.label.trim().toLowerCase() === lower)
    || stickers.find(item => (item.tags || []).some(tag => tag.trim().toLowerCase() === lower))
    || stickers.find(item => lower.length >= 2 && item.label.trim().toLowerCase().includes(lower))
    || null;
}

export function parseStickerDecision(rawText, stickers = []) {
  const text = String(rawText || '').trim();
  if (!text) return { send: false, sticker: null, attachment: null };

  const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(unfenced.slice(start, end + 1));
      if (obj && typeof obj === 'object') {
        if (obj.send === false || String(obj.send).toLowerCase() === 'false') return { send: false, sticker: null, attachment: null };
        const rawId = obj.stickerId || obj.sticker_id || obj.id || obj.sticker || '';
        const matched = matchStickerInList(rawId, stickers);
        if (matched && (obj.send === true || obj.send === undefined)) {
          return { send: true, sticker: matched, attachment: stickerToAttachment(matched) };
        }
        return { send: false, sticker: null, attachment: null };
      }
    } catch {}
  }

  const tagMatch = /(?:\[|【)\s*sticker\s*[:：]\s*([^\]】\r\n]{1,64})\s*(?:\]|】)/i.exec(unfenced)
    || /"sticker(?:Id|_id)?"\s*:\s*"([^"]+)"/i.exec(unfenced);
  if (tagMatch) {
    const matched = matchStickerInList(tagMatch[1], stickers);
    if (matched) return { send: true, sticker: matched, attachment: stickerToAttachment(matched) };
  }

  return { send: false, sticker: null, attachment: null };
}

const STICKER_TAG_RE = /(?:\[|【)\s*sticker\s*[:：]\s*([^\]】\r\n]{1,64})\s*(?:\]|】)/gi;

export function extractStickerFromReply(text, character, webStore = {}, nativeContacts = []) {
  const raw = String(text ?? '');
  const tokens = [];
  const cleaned = raw
    .replace(STICKER_TAG_RE, (_, token) => {
      const value = String(token || '').trim();
      if (value) tokens.push(value);
      return '';
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!tokens.length) {
    return { text: raw, attachments: [], matchedSticker: null, strippedCount: 0 };
  }

  const pack = resolveCharacterStickerPack(character, webStore, nativeContacts);
  if (!pack.enabled || !pack.stickers.length) {
    return { text: cleaned, attachments: [], matchedSticker: null, strippedCount: tokens.length };
  }

  let matched = null;
  for (const token of tokens) {
    matched = matchStickerInList(token, pack.stickers);
    if (matched) break;
  }

  if (!matched) {
    return { text: cleaned, attachments: [], matchedSticker: null, strippedCount: tokens.length };
  }

  return {
    text: cleaned,
    attachments: [stickerToAttachment(matched)],
    matchedSticker: matched,
    strippedCount: tokens.length
  };
}

export function formatHistoryStickerHint(item) {
  const text = String(item?.text || '');
  const attachments = Array.isArray(item?.attachments) ? item.attachments : [];
  if (item?.role !== 'assistant' || !attachments.length) {
    return { text, attachments };
  }
  const stickers = attachments.filter(att => att?.type === 'image' && att?.source === 'sticker');
  if (!stickers.length) return { text, attachments };
  const others = attachments.filter(att => !(att?.type === 'image' && att?.source === 'sticker'));
  const labels = stickers.map(att => att.name || '表情包').join('、');
  const suffix = `（补发了表情包：${labels}）`;
  return {
    text: text ? `${text}\n${suffix}` : suffix,
    attachments: others
  };
}
