/* Pure zero-DOM table-driven incremental streaming text filter for qiban-stream-tts/1. */

import { applySpeechRegex, loadRegexRules } from './regex_engine.js';
import {
  ANGLE_CLOSE_RE,
  ANGLE_OPEN_RE,
  BLANK_LINE_RE,
  IMG_TAG_OPEN_RE,
  INLINE_TAG_OPEN_RE,
  STATUS_BLOCK_OPEN_RE,
  URL_END_RE,
  URL_OPEN_RE,
  XML_OPEN_RE,
  findNextTrigger,
  isPossibleAnglePrefix,
  isPossibleBracketPrefix,
  isPossibleUrlPrefix,
  isPossibleXmlPrefix,
  isTruncatedOpener
} from './tts_stream_rules.js';

function enterMode(state, mode, cutLen, out, patch = null) {
  state.buf = state.buf.slice(cutLen);
  state.mode = mode;
  if (patch) Object.assign(state, patch);
  return { out, cont: true };
}

function dropPending(state, out) {
  state.buf = '';
  return { out, cont: false };
}

function skipUntil(state, final, hitEnd, keepTail) {
  if (hitEnd >= 0) {
    state.buf = state.buf.slice(hitEnd);
    state.mode = 'normal';
    return true;
  }
  state.buf = final ? '' : (state.buf.length > keepTail ? state.buf.slice(-keepTail) : state.buf);
  return false;
}

function stepNormal(state, final, stripStages) {
  const idx = findNextTrigger(state.buf, stripStages);
  if (idx < 0) {
    const chunk = state.buf;
    state.buf = '';
    return { out: chunk, cont: false };
  }
  const out = idx > 0 ? state.buf.slice(0, idx) : '';
  if (idx > 0) state.buf = state.buf.slice(idx);
  const ch = state.buf[0];
  if (ch === '<') {
    const ang = ANGLE_OPEN_RE.exec(state.buf);
    if (ang) return enterMode(state, 'angle_fence', ang[0].length, out);
    const xml = XML_OPEN_RE.exec(state.buf);
    if (xml) return enterMode(state, 'xml_body', xml[0].length, out, { xmlTag: xml[1].toLowerCase() });
    if (!final && (isPossibleAnglePrefix(state.buf) || isPossibleXmlPrefix(state.buf))) return { out, cont: false };
    if (final && isTruncatedOpener(state.buf)) return dropPending(state, out);
  } else if (ch === '`') {
    if (state.buf.startsWith('```')) return enterMode(state, 'code_fence', 3, out);
    if (!final && (state.buf === '`' || state.buf === '``')) return { out, cont: false };
    if (final && (state.buf === '`' || state.buf === '``')) return dropPending(state, out);
    return enterMode(state, 'normal', 1, out);
  } else if (ch === '[' || ch === '【') {
    const img = IMG_TAG_OPEN_RE.exec(state.buf);
    if (img) return enterMode(state, 'img_tag', img[0].length, out, { inlineSkipped: 0 });
    const sb = STATUS_BLOCK_OPEN_RE.exec(state.buf);
    if (sb) {
      return enterMode(state, 'status_block', sb[0].length, out, {
        statusClose: sb[0] === '[状态]' ? '[/状态]' : '【/状态】'
      });
    }
    const it = INLINE_TAG_OPEN_RE.exec(state.buf);
    if (it) {
      return enterMode(state, 'inline_tag', it[0].length, out, {
        inlineClose: ch === '【' ? '】' : ']',
        inlineSkipped: 0
      });
    }
    if (!final && isPossibleBracketPrefix(state.buf)) return { out, cont: false };
    if (final && isTruncatedOpener(state.buf)) return dropPending(state, out);
  } else if (ch === 'h' || ch === 'H') {
    const u = URL_OPEN_RE.exec(state.buf);
    if (u) return enterMode(state, 'url', u[0].length, out);
    if (!final && isPossibleUrlPrefix(state.buf)) return { out, cont: false };
  } else if (ch === '*') {
    if (state.buf.startsWith('**')) return enterMode(state, 'normal', 2, out);
    if (!final && state.buf === '*') return { out, cont: false };
    if (stripStages && state.buf.length >= 2 && !/\s/.test(state.buf[1])) {
      return enterMode(state, 'stage_star', 1, out, { stageBuf: '' });
    }
  } else if (stripStages && (ch === '（' || ch === '(')) {
    return enterMode(state, 'stage_paren', 1, out, { parenDepth: 1, stageBuf: '' });
  }
  state.buf = state.buf.slice(1);
  return { out: out + ch, cont: true };
}

function stepStage(state, final) {
  const isParen = state.mode === 'stage_paren';
  const maxLen = isParen ? 200 : 160;
  let closed = false;
  let aborted = false;
  let i = 0;
  for (; i < state.buf.length; i++) {
    const c = state.buf[i];
    if (isParen && (c === '（' || c === '(')) {
      state.parenDepth++;
    } else if (isParen && (c === '）' || c === ')')) {
      state.parenDepth--;
      if (state.parenDepth === 0) {
        closed = true;
        i++;
        break;
      }
    } else if (!isParen && c === '*') {
      closed = true;
      i++;
      break;
    }
    state.stageBuf += c;
    if (state.stageBuf.length > maxLen || state.stageBuf.includes('\n\n')) {
      aborted = true;
      i++;
      break;
    }
  }
  state.buf = state.buf.slice(i);
  if (closed || (final && isParen)) {
    state.stageBuf = '';
    state.parenDepth = 0;
    state.mode = 'normal';
    return { out: '', cont: closed };
  }
  if (aborted || (final && !isParen)) {
    const released = state.stageBuf;
    state.stageBuf = '';
    state.parenDepth = 0;
    state.mode = 'normal';
    return { out: released, cont: !final };
  }
  return { out: '', cont: false };
}

function stepSkippingMode(state, final) {
  if (state.mode === 'xml_body') {
    const tag = `</${state.xmlTag}>`;
    const p = state.buf.toLowerCase().indexOf(tag);
    const moved = skipUntil(state, final, p >= 0 ? p + tag.length : -1, tag.length - 1);
    if (moved) state.xmlTag = '';
    return moved;
  }
  if (state.mode === 'angle_fence') {
    const m = ANGLE_CLOSE_RE.exec(state.buf);
    return skipUntil(state, final, m ? m.index + m[0].length : -1, 28);
  }
  if (state.mode === 'code_fence') {
    const p = state.buf.indexOf('```');
    return skipUntil(state, final, p >= 0 ? p + 3 : -1, 2);
  }
  if (state.mode === 'img_tag') {
    const cIdx = state.buf.indexOf(']]');
    const nIdx = state.buf.indexOf('\n');
    const hitNewline = nIdx >= 0 && (cIdx < 0 || nIdx < cIdx);
    if (cIdx >= 0 && !hitNewline) {
      state.buf = state.buf.slice(cIdx + 2);
      state.inlineSkipped = 0;
      state.mode = 'normal';
      return true;
    }
    if (hitNewline) {
      state.buf = state.buf.slice(nIdx);
      state.inlineSkipped = 0;
      state.mode = 'normal';
      return true;
    }
    const keep = !final && state.buf.endsWith(']') ? 1 : 0;
    state.inlineSkipped += Math.max(0, state.buf.length - keep);
    state.buf = keep ? ']' : '';
    if (state.inlineSkipped > 400) {
      state.inlineSkipped = 0;
      state.mode = 'normal';
    }
    return false;
  }
  if (state.mode === 'status_block') {
    const cp = state.buf.indexOf(state.statusClose);
    const bl = BLANK_LINE_RE.exec(state.buf);
    const hit = cp >= 0 && (!bl || cp <= bl.index)
      ? cp + state.statusClose.length
      : (bl ? bl.index + bl[0].length : -1);
    return skipUntil(state, final, hit, 6);
  }
  if (state.mode === 'inline_tag') {
    const cIdx = state.buf.indexOf(state.inlineClose);
    const nIdx = state.buf.indexOf('\n');
    const idx = cIdx >= 0 && nIdx >= 0 ? Math.min(cIdx, nIdx) : (cIdx >= 0 ? cIdx : nIdx);
    if (idx >= 0) {
      state.buf = state.buf.slice(state.buf[idx] === '\n' ? idx : idx + 1);
      state.inlineSkipped = 0;
      state.mode = 'normal';
      return true;
    }
    state.inlineSkipped += state.buf.length;
    state.buf = '';
    if (state.inlineSkipped > 240) {
      state.inlineSkipped = 0;
      state.mode = 'normal';
    }
    return false;
  }
  const m = URL_END_RE.exec(state.buf);
  if (m) {
    state.buf = state.buf.slice(m.index);
    state.mode = 'normal';
    return true;
  }
  state.buf = '';
  return false;
}

const initialState = () => ({
  mode: 'normal', buf: '', xmlTag: '', statusClose: '[/状态]',
  inlineClose: ']', inlineSkipped: 0, parenDepth: 0, stageBuf: ''
});

export function createTtsStreamFilter({
  stripStageDirections = true,
  isAssistant = false,
  rules = null,
  storage = globalThis.localStorage
} = {}) {
  const list = Array.isArray(rules) ? rules : loadRegexRules(storage);
  const customRules = (list || []).filter(r => r && r.enabled && r.channel === 'speech' && !r.builtin);
  const stripStages = Boolean(stripStageDirections && !isAssistant);
  const state = initialState();

  function drain(final) {
    let out = '';
    while (state.buf.length > 0) {
      if (state.mode === 'normal') {
        const res = stepNormal(state, final, stripStages);
        out += res.out;
        if (!res.cont) break;
      } else if (state.mode === 'stage_paren' || state.mode === 'stage_star') {
        const st = stepStage(state, final);
        out += st.out;
        if (!st.cont) break;
      } else if (!stepSkippingMode(state, final)) {
        break;
      }
    }
    if (final && state.mode === 'stage_star' && state.stageBuf) {
      out += state.stageBuf;
      state.stageBuf = '';
      state.mode = 'normal';
    }
    if (!out) return '';
    return customRules.length ? applySpeechRegex(out, { isAssistant, rules: customRules, storage }) : out;
  }

  return {
    push(delta = '') {
      const s = String(delta ?? '');
      if (!s) return '';
      state.buf += s;
      return drain(false);
    },
    flush: () => drain(true),
    reset: () => Object.assign(state, initialState())
  };
}

export function filterTextForStreamingTts(rawText = '', options = {}) {
  const filter = createTtsStreamFilter(options);
  return (filter.push(String(rawText ?? '')) + filter.flush()).trim();
}
