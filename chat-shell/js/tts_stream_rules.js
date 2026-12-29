/* Pure zero-DOM pattern & prefix matcher tables for qiban-stream-tts/1 streaming filter. */

export const XML_BLOCK_TAGS = Object.freeze(['think', 'analysis', 'reasoning', 'state', 'rpg_state', 'rpg_choices']);
export const INLINE_TAG_PREFIXES = Object.freeze(['状态', 'sticker', 'expr', 'expression', 'action', 'mood', 'act', 'emo', '表情', '动作']);

export const ANGLE_OPEN_RE = /^<<<\s*(?:state|meta|status|rpg(?:_state|_choices)?)\s*>>>/i;
export const ANGLE_CLOSE_RE = /<<<\s*(?:\/?\s*(?:end(?:_[a-z_]+)?|state|meta|status|rpg(?:_state|_choices)?))\s*>>>/i;
export const XML_OPEN_RE = /^<(think|analysis|reasoning|state|rpg_state|rpg_choices)(?=[\s>/])[^>]*>/i;
export const STATUS_BLOCK_OPEN_RE = /^(?:\[状态\]|【状态】)/;
export const INLINE_TAG_OPEN_RE = /^(?:\[|【)\s*(?:状态\s*[:：\s]|(?:sticker|expr|expression|action|mood|act|emo|表情|动作)\s*[:：])/i;
export const IMG_TAG_OPEN_RE = /^\[\[\s*img\s*:/i;
export const URL_OPEN_RE = /^https?:\/\//i;
export const URL_END_RE = /[\s\u3000-\u303F\uFF00-\uFFEF\u4E00-\u9FFF<>)\]"']/;
export const BLANK_LINE_RE = /\r?\n[ \t]*\r?\n/;

export function isPossibleAnglePrefix(buf) {
  if (buf === '<' || buf === '<<') return true;
  if (!buf.startsWith('<<<') || buf.length >= 28 || buf.includes('>>>')) return false;
  return /^<<<\s*[a-z_]*\s*>{0,2}$/i.test(buf);
}

export function isPossibleXmlPrefix(buf) {
  if (!buf.startsWith('<') || buf.length >= 48 || buf.includes('>')) return false;
  const body = buf.slice(1).toLowerCase();
  if (!body) return true;
  const sep = body.search(/[\s/]/);
  const head = sep < 0 ? body : body.slice(0, sep);
  return sep < 0 ? XML_BLOCK_TAGS.some(t => t.startsWith(head)) : XML_BLOCK_TAGS.includes(head);
}

export function isPossibleImgPrefix(buf) {
  if (!buf.startsWith('[') || buf.length >= 16 || /[\]\r\n]/.test(buf)) return false;
  if (buf === '[') return true;
  return /^\[\[\s*(?:i(?:m(?:g\s*)?)?)?$/i.test(buf);
}

export function isPossibleBracketPrefix(buf) {
  if (isPossibleImgPrefix(buf)) return true;
  if ((buf[0] !== '[' && buf[0] !== '【') || buf.length >= 20 || /[\]】\r\n]/.test(buf)) return false;
  const inner = buf.slice(1).trimStart().toLowerCase();
  if (!inner) return true;
  const sep = inner.search(/[:：\s]/);
  return sep < 0 ? INLINE_TAG_PREFIXES.some(p => p.startsWith(inner)) : INLINE_TAG_PREFIXES.includes(inner.slice(0, sep));
}

export function isPossibleUrlPrefix(buf) {
  if (buf.length >= 8) return false;
  const low = buf.toLowerCase();
  return 'https://'.startsWith(low) || 'http://'.startsWith(low);
}

export function isTruncatedOpener(buf) {
  if (!buf) return false;
  if (buf === '`' || buf === '``') return true;
  if (buf.startsWith('<')) return isPossibleAnglePrefix(buf) || isPossibleXmlPrefix(buf);
  return (buf[0] === '[' || buf[0] === '【') && isPossibleBracketPrefix(buf);
}

export function findNextTrigger(text, stripStages) {
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '<' || ch === '`' || ch === '[' || ch === '【' || ch === '*' || ch === 'h' || ch === 'H') return i;
    if (stripStages && (ch === '（' || ch === '(')) return i;
  }
  return -1;
}
