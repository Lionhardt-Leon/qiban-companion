/* Pure-logic bilingual TTS emotion director & breath-safe segmenter (zero DOM, <=260 lines). */

export const TTS_EMOTIONS = ['neutral', 'soft', 'shy', 'intimate', 'tease', 'happy', 'angry', 'sad'];

export const TTS_TONE_OPTIONS = [
  { id: 'auto', label: '自动' }, { id: 'soft', label: '轻柔' }, { id: 'shy', label: '羞涩' },
  { id: 'intimate', label: '气声' }, { id: 'tease', label: '轻笑' }, { id: 'angry', label: '嗔怒' }, { id: 'sad', label: '委屈' }
];

export const EMOTION_PAUSE_MS = {
  neutral: 120, soft: 180, shy: 220, intimate: 260, tease: 110, happy: 110, angry: 140, sad: 240
};

const EMOTION_ALIASES = {
  teasing: 'tease', playful: 'tease', smirk: 'tease',
  whisper: 'soft', gentle: 'soft', warm: 'soft', calm: 'soft',
  breathy: 'intimate', breath: 'intimate', sensual: 'intimate', tender: 'intimate',
  blush: 'shy', bashful: 'shy', flustered: 'shy',
  mad: 'angry', stern: 'angry', sorrow: 'sad', lonely: 'sad', cry: 'sad',
  joy: 'happy', cheerful: 'happy', excited: 'happy'
};

const EMOTION_KEYWORDS = [
  ['intimate', ['轻喘', '喘息', '喘气', '发颤', '颤音', '颤抖', '湿热', '软糯', '呻吟', '吐息', '热气', '气息微乱', '气息不稳', '沙哑', '耳畔', '贴近耳边', '轻吻', '亲吻', '息遣い', '喘ぎ', '震え', 'あえぎ', '息が荒', '熱っぽい']],
  ['shy', ['羞涩', '脸红', '害羞', '支吾', '窘迫', '红着脸', '微红', '羞赧', '不好意思', '别过脸', '扭捏', '吞吞吐吐', '照れ', '恥ずかし', '赤面', '頬を染', 'もじもじ']],
  ['angry', ['冷哼', '嗔怒', '威严', '生气', '冷声', '厉声', '哼了一声', '恼怒', '怒气', '怒意', '斥责', '咬牙', '不悦', '皱眉', '厳しい', '怒る', '怒っ', '睨む', 'ムッ', '苛立']],
  ['sad', ['委屈', '哽咽', '叹气', '叹息', '悲伤', '难过', '眼泪', '泪光', '眼眶', '抽泣', '低落', '失落', '哀伤', '黯然', '悲しい', '涙', '泣く', '泣き', 'ため息', '寂しい', 'しょんぼり', '切ない']],
  ['tease', ['轻笑', '逗弄', '勾唇', '调侃', '坏笑', '戏谑', '打趣', '狡黠', '眨眼', '挑眉', '偷笑', '笑眯眯', 'ふふ', 'くす', 'からかう', '悪戯', 'いたずら', 'ニヤリ', 'にやり', '揶揄']],
  ['happy', ['开心', '欣喜', '笑逐颜开', '高兴', '欢快', '喜悦', '雀跃', '明媚', '灿烂', '微笑', '展颜', '眉眼弯弯', '兴奋', '愉快', '嬉しい', 'うれし', '楽し', '笑顔', '微笑む', 'にっこり', 'わくわく']],
  ['soft', ['轻声', '柔声', '低声', '耳语', '低语', '呢喃', '轻语', '细语', '轻柔', '温柔', '柔和', '悄声', '小声', '喃喃', 'ささやく', '囁く', '囁き', '優しく', 'そっと', '静かに', '柔らかく']]
];

const SHORT_ZH_CHARS = new Set(Array.from('嗯啊唔呜哈哼嘶哦呃哟唉哎呀哇嘿喂呐嘛噢咦吁嘘呵呼'));
const SHORT_JA_TOKENS = new Set(['ん', 'んっ', 'んー', 'んっー', 'あっ', 'あ', 'ああ', 'あー', 'ふぅ', 'ふう', 'ふっ', 'くっ', 'はぁ', 'はあ', 'はっ', 'えっ', 'え', 'ええ', 'うん', 'うっ', 'うぅ', 'おっ', 'やっ']);
const JA_KANA_RE = /[\u3040-\u309F\u30A0-\u30FF]/;
const MENTAL_RE = /(?:心想|心里想|心中想|心里说|内心|心理|暗想|默想|腹诽|thought to (?:herself|himself))/i;
const NARRATION_LINE_RE = /^(?:旁白|动作|心理活动|心理|内心独白|神态|外貌|身体描写|表情|舞台说明|narration|action|thoughts?)\s*[:：]/i;
const ATTR_LINE_RE = /^(?:她|他|恩雅|芬妮)[^。！？!?\n]{0,60}(?:说|说道|问|问道|答|回答)[:：，,]?$/;
const SPEECH_TAG_RE = /^(?:台词|对白|对话|说|答|speech)\s*[:：]\s*/i;
const EMO_TAG_RE = /\[\s*emo\s*:\s*([a-z]+)\s*\]/gi;

export function normalizeEmotion(raw) {
  const key = String(raw || '').trim().toLowerCase();
  return TTS_EMOTIONS.includes(key) ? key : (EMOTION_ALIASES[key] || 'neutral');
}

export function detectEmotionFromCue(cue) {
  const src = String(cue || '').trim().toLowerCase();
  if (!src) return null;
  for (const [emo, words] of EMOTION_KEYWORDS) {
    for (const w of words) if (src.includes(w)) return emo;
  }
  return null;
}

const stripNonWord = text => String(text || '').replace(/[\s\p{P}\p{S}]/gu, '');

export function isShortInterjection(text) {
  const cleaned = stripNonWord(text);
  if (!cleaned || cleaned.length > 3) return false;
  if (SHORT_JA_TOKENS.has(cleaned)) return true;
  const chars = Array.from(cleaned);
  if (chars.every(c => SHORT_ZH_CHARS.has(c))) return true;
  return JA_KANA_RE.test(cleaned) && chars.every(c => 'んあいうえおふはくえっッーぅぁぃぇぉほや'.includes(c));
}

export function detectLanguage(text, fallback = 'zh') {
  return JA_KANA_RE.test(String(text || '')) ? 'ja' : (fallback === 'ja' ? 'ja' : 'zh');
}

function preCleanRaw(input) {
  let tagEmotion = null;
  const text = String(input || '')
    .replace(EMO_TAG_RE, (_, code) => { if (!tagEmotion) tagEmotion = normalizeEmotion(code); return ''; })
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<(think|analysis|reasoning|state)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi, '')
    .replace(/\[状态\][\s\S]*?(?:\[\/状态\]|$)/g, '')
    .replace(/【状态】[\s\S]*?(?:【\/状态】|$)/g, '')
    .replace(/\[\s*(?:act|sticker|expr|expression)\s*:[^\]\r\n]*\]/gi, '')
    .replace(/https?:\/\/\S+/gi, '');
  return { text, tagEmotion };
}

const matchesClose = (open, ch) => ((open === '（' || open === '(') && (ch === '）' || ch === ')')) || (open === '【' && ch === '】') || (open === '[' && ch === ']');

function tokenizeStages(text) {
  const tokens = [];
  let buf = '', i = 0;
  const flush = () => { if (buf) { tokens.push({ kind: 'speech', text: buf }); buf = ''; } };
  while (i < text.length) {
    const ch = text[i];
    if ('（(【['.includes(ch)) {
      const stack = [ch];
      let j = i + 1;
      while (j < text.length && stack.length) {
        const c = text[j++];
        if ('（(【['.includes(c)) stack.push(c);
        else if (matchesClose(stack[stack.length - 1], c)) stack.pop();
      }
      if (!stack.length) { flush(); tokens.push({ kind: 'stage', open: ch, text: text.slice(i + 1, j - 1).trim() }); i = j; continue; }
      flush(); break;
    }
    if (ch === '*' && text[i + 1] !== '*' && text[i - 1] !== '*') {
      const end = text.indexOf('*', i + 1);
      if (end > i + 1 && end - i <= 200 && text[end + 1] !== '*' && !text.slice(i + 1, end).includes('\n\n')) {
        flush(); tokens.push({ kind: 'stage', open: '*', text: text.slice(i + 1, end).trim() }); i = end + 1; continue;
      }
    }
    buf += ch; i++;
  }
  flush();
  return tokens;
}

function extractSpokenFromSpan(raw) {
  const quotes = [], pairs = { '“': '”', '「': '」', '『': '』', '"': '"' };
  let prev = 0;
  for (let i = 0; i < raw.length; i++) {
    const close = pairs[raw[i]];
    if (!close) continue;
    let scan = i + 1, depth = 1;
    while (scan < raw.length && depth > 0) {
      const c = raw[scan++];
      if (c === close) depth--;
      else if (raw[i] !== '"' && c === raw[i]) depth++;
    }
    if (depth === 0) {
      quotes.push({ start: i, end: scan, text: raw.slice(i + 1, scan - 1), before: raw.slice(prev, i) });
      prev = scan; i = scan - 1;
    }
  }
  let inlineCue = null;
  if (quotes.length) {
    let outside = '', cur = 0;
    for (const q of quotes) { outside += raw.slice(cur, q.start); cur = q.end; }
    outside += raw.slice(cur);
    inlineCue = detectEmotionFromCue(outside);
    const isNarr = !stripNonWord(outside) || outside.split('\n').some(l => NARRATION_LINE_RE.test(l.trim()) || ATTR_LINE_RE.test(l.trim())) || quotes.some(q => MENTAL_RE.test(q.before));
    if (isNarr) return { text: quotes.filter(q => !MENTAL_RE.test(q.before)).map(q => q.text.trim()).filter(Boolean).join('\n'), cue: inlineCue };
  }
  const lines = raw.split('\n').map(l => l.trim()).filter(l => l && !NARRATION_LINE_RE.test(l) && !ATTR_LINE_RE.test(l)).map(l => l.replace(SPEECH_TAG_RE, ''));
  return { text: lines.join('\n'), cue: inlineCue };
}

const cleanPiece = s => String(s || '').replace(/[*_`#>]/g, '').replace(/^[“”「」『』"'\s]+|[“”「」『』"'\s]+$/g, '').replace(/[ \t]{2,}/g, ' ').trim();

function splitLongPiece(piece) {
  if (piece.length <= 48) return [piece];
  const out = [];
  let rest = piece;
  while (rest.length > 48) {
    let cut = -1;
    for (let i = Math.min(48, rest.length - 1); i >= 28; i--) {
      if ('，、,；;'.includes(rest[i]) && !isShortInterjection(rest.slice(0, i + 1).trim())) { cut = i + 1; break; }
    }
    if (cut < 0) {
      for (let i = 48; i < Math.min(rest.length, 60); i++) if ('，、,；;。！？!?'.includes(rest[i])) { cut = i + 1; break; }
    }
    if (cut < 0) cut = 44;
    const head = rest.slice(0, cut).trim();
    if (head) out.push(head);
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

function splitPreservingBreath(text) {
  const rawParts = [];
  let buf = '';
  for (const ch of text) {
    buf += ch;
    if ('。！？!?\n'.includes(ch)) {
      const trimmed = cleanPiece(buf);
      if (trimmed) rawParts.push(trimmed);
      buf = '';
    }
  }
  const tail = cleanPiece(buf);
  if (tail) rawParts.push(tail);
  return rawParts.flatMap(splitLongPiece).filter(p => stripNonWord(p).length > 0);
}

function mergeShortInterjections(segments) {
  const out = [];
  let pending = null;
  for (const seg of segments) {
    if (isShortInterjection(seg.text)) {
      pending = pending ? { ...pending, text: `${pending.text}${seg.text}` } : seg;
      continue;
    }
    if (pending) {
      const emotion = seg.emotion !== 'neutral' ? seg.emotion : pending.emotion;
      out.push({ text: `${pending.text}${seg.text}`, lang: seg.lang || pending.lang, emotion, pauseMs: EMOTION_PAUSE_MS[emotion] ?? 120 });
      pending = null;
    } else out.push(seg);
  }
  if (pending) {
    if (out.length) {
      const prev = out[out.length - 1];
      const emotion = prev.emotion !== 'neutral' ? prev.emotion : pending.emotion;
      out[out.length - 1] = { ...prev, text: `${prev.text}${pending.text}`, emotion, pauseMs: EMOTION_PAUSE_MS[emotion] ?? prev.pauseMs };
    } else out.push(pending);
  }
  return out;
}

export function directSpeech(rawText, { language = 'zh', emotionOverride = '', cueSource = '' } = {}) {
  const forced = emotionOverride && emotionOverride !== 'auto' ? normalizeEmotion(emotionOverride) : '';
  const { text: pre, tagEmotion } = preCleanRaw(rawText);
  const cuePre = cueSource ? preCleanRaw(cueSource) : null;
  const fallbackCueEmo = cuePre ? (detectEmotionFromCue(cuePre.text) || cuePre.tagEmotion) : null;
  const tokens = tokenizeStages(pre);
  const rawSegments = [];
  let pendingCue = null;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.kind === 'stage') { const d = detectEmotionFromCue(tok.text); if (d) pendingCue = d; continue; }
    const { text: spoken, cue: inlineCue } = extractSpokenFromSpan(tok.text);
    const nextTok = tokens[i + 1];
    const hasSpeechAfterNext = tokens.slice(i + 2).some(t => t.kind === 'speech' && stripNonWord(t.text).length > 0);
    const trailingCue = nextTok?.kind === 'stage' && !hasSpeechAfterNext ? detectEmotionFromCue(nextTok.text) : null;
    const emo = forced || pendingCue || inlineCue || trailingCue || tagEmotion || fallbackCueEmo || 'neutral';
    if (spoken && stripNonWord(spoken).length > 0) {
      for (const piece of splitPreservingBreath(spoken)) {
        rawSegments.push({ text: piece, lang: detectLanguage(piece, language), emotion: emo, pauseMs: EMOTION_PAUSE_MS[emo] ?? 120 });
      }
      pendingCue = null;
    }
  }

  const segments = mergeShortInterjections(rawSegments);
  const primaryEmotion = forced || segments.find(s => s.emotion !== 'neutral')?.emotion || tagEmotion || fallbackCueEmo || 'neutral';
  return { text: segments.map(s => s.text).join(''), emotion: primaryEmotion, segments };
}

export function buildSpeakPayload(msg, { cleanedText = '', emotionOverride = '', voiceID = '', automatic = false, speakerId = '', speakerName = '', language = 'zh' } = {}) {
  const raw = String(cleanedText || msg?.text || '').trim();
  const explicitZh = typeof msg?.meta?.qibanSpokenChinese === 'string' && msg.meta.qibanSpokenChinese.trim() ? msg.meta.qibanSpokenChinese.trim() : '';
  const explicitJa = typeof msg?.meta?.qibanSpokenJapanese === 'string' && msg.meta.qibanSpokenJapanese.trim() ? msg.meta.qibanSpokenJapanese.trim() : '';
  const directed = directSpeech(explicitZh || raw, { language, emotionOverride, cueSource: explicitZh ? raw : '' });
  if (!directed.segments.length && !explicitJa) return null;
  const payload = { id: msg?.id || '', text: raw, spokenJapanese: explicitJa, automatic: Boolean(automatic), segments: directed.segments, emotion: directed.emotion };
  if (explicitZh) payload.spokenChinese = explicitZh;
  if (voiceID) payload.voiceID = voiceID;
  if (speakerId) payload.speakerId = speakerId;
  if (speakerName) payload.speakerName = speakerName;
  return payload;
}
