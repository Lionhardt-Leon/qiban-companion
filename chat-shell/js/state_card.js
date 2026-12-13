/* Pure state card protocol, parser, rollback derivation & real-time awareness (zero DOM). */

import { isSoulConversation, sanitizeFieldName, sanitizeStateMap } from './soul_store.js';

export const DEFAULT_STATE_FIELDS = Object.freeze(['场景', '穿着', '身体', '心境']);
export const MAX_COMPACT_FIELDS = 8, MAX_DETAILED_FIELDS = 16, AUTO_REBASE_THRESHOLD = 30;

const MAX_VAL_LEN = 160;
const NO_CHANGE_RE = /^(?:同上|无变化|不变|保持不变|暂无变化|没变化|没有变化|unchanged|same|n\/a|none|null|-+|—+|无)$/i;
const PANEL_HEADER_RE = /^[ \t]*(?:【[^】\n]{1,22}(?:面板|状态|信息|属性|档案|卡片|栏|记录|Panel|Status)[^】\n]{0,8}】|\[[^\]\n]{1,22}(?:面板|状态|信息|属性|档案|卡片|栏|Panel|Status)[^\]\n]{0,8}\]|-{3,}|─{3,}|═{3,})[ \t]*$/i;
const COMMON_KEYS = new Set(['场景', '穿着', '身体', '心境', '地点', '位置', '环境', '时间', '天气', '服装', '衣着', '服饰', '状态', '情绪', '心情', '好感', '好感度', '体力', '精力', '姿势', '动作', '距离', '体温', '氛围', '衣衫', '表情', '心率']);
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const cleanVal = v => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, MAX_VAL_LEN);

export function getCompactFields(prefs = {}) {
  const out = [...DEFAULT_STATE_FIELDS], seen = new Set(out);
  for (const item of prefs?.customStateFields || []) {
    const name = sanitizeFieldName(item);
    if (name && !seen.has(name) && out.length < MAX_COMPACT_FIELDS) { seen.add(name); out.push(name); }
  }
  return out;
}

export const isStateCardEnabled = (conv, prefs = {}) =>
  (isSoulConversation(conv) ? (typeof conv?.qibanStateCardEnabled === 'boolean' ? conv.qibanStateCardEnabled : prefs?.stateCard !== false) : false);

export function buildStateProtocol(prefs = {}) {
  if (prefs && prefs.stateCard === false) return '';
  const detailed = prefs?.stateCardMode === 'detailed';
  const head = detailed ? '【状态卡协议（详细面板承接）】' : '【状态卡协议】';
  const scope = detailed
    ? '仅当场景、穿着、身体、心境或人设约定的各类面板字段发生实际变化时，在回复最末尾另起一行输出（最多 16 项）：'
    : `仅当以下状态字段（${getCompactFields(prefs).join('、')}）发生实际变化时，在回复最末尾另起一行输出：`;
  return `${head}\n正文专注自然对白、神态与动作描写，不要在正文中插入状态栏或数值面板。\n${scope}\n<state>\n字段名: 新值\n</state>\n仅输出发生变化的字段，严禁写“同上/无变化/SAME”；若无变化则完全不要输出 <state> 块。`;
}

function parseKvLine(line) {
  const s = String(line || '').trim().replace(/^[-*•·|｜]+\s*/, '');
  if (!s || PANEL_HEADER_RE.test(s) || /^```/.test(s)) return null;
  const m = s.match(/^([^:：=]{1,18}?)\s*[:：=]\s*(.+)$/);
  if (!m) return null;
  const key = sanitizeFieldName(m[1]), val = cleanVal(m[2]);
  return key && val ? { key, val } : null;
}

function parsePatchLines(body, prefs = {}) {
  const detailed = prefs?.stateCardMode === 'detailed', allowed = detailed ? null : new Set(getCompactFields(prefs));
  const limit = detailed ? MAX_DETAILED_FIELDS : MAX_COMPACT_FIELDS, patch = {};
  for (const line of String(body || '').split(/\r?\n/)) {
    const kv = parseKvLine(line);
    if (!kv || NO_CHANGE_RE.test(kv.val) || (allowed && !allowed.has(kv.key))) continue;
    if (!(kv.key in patch) && Object.keys(patch).length >= limit) continue;
    patch[kv.key] = kv.val;
  }
  return Object.keys(patch).length ? patch : null;
}

const rewindFenceBefore = (raw, pos) => {
  const fence = raw.slice(0, pos).match(/(?:^|\r?\n)[ \t]*```[a-zA-Z0-9_-]*[ \t]*\r?\n[ \t]*$/);
  return fence ? pos - fence[0].length : pos;
};

function stripTrailingLegacyPanel(raw, prefs = {}) {
  const lines = raw.split(/\r?\n/);
  let end = lines.length - 1;
  while (end >= 0 && !lines[end].trim()) end--;
  if (end < 1) return null;
  const hasFence = /^[ \t]*```[ \t]*$/.test(lines[end]);
  if (hasFence) end--;
  while (end >= 0 && !lines[end].trim()) end--;
  const kvLines = [];
  let cur = end;
  while (cur >= 0 && lines[cur].trim() && !PANEL_HEADER_RE.test(lines[cur])) {
    const kv = parseKvLine(lines[cur]);
    if (!kv) break;
    kvLines.unshift(kv); cur--;
  }
  if (kvLines.length < 2) return null;
  let start = cur + 1, hasHeader = false;
  while (start > 0 && PANEL_HEADER_RE.test(lines[start - 1])) { hasHeader = true; start--; }
  if (hasFence && start > 0 && /^[ \t]*```[a-zA-Z0-9_-]*[ \t]*$/.test(lines[start - 1])) start--;
  const headText = lines.slice(0, start).join('\n').trimEnd();
  if (!headText) return null;
  const known = new Set([...COMMON_KEYS, ...getCompactFields(prefs)]);
  const hits = kvLines.filter(kv => known.has(kv.key)).length;
  if (!hasHeader && (kvLines.some(kv => /^[“"「『]/.test(kv.val)) || hits < 2)) return null;
  const patch = parsePatchLines(lines.slice(cur + 1, end + 1).join('\n'), prefs);
  return patch ? { text: headText, patch, matched: true } : null;
}

export function splitStateBlock(text, prefs = {}) {
  const raw = String(text ?? '');
  if (!raw.trim()) return { text: raw, patch: null, matched: false };
  const openIdx = raw.toLowerCase().lastIndexOf('<state>');
  if (openIdx >= 0) {
    const after = raw.slice(openIdx + 7), closeIdx = after.toLowerCase().indexOf('</state>');
    if (closeIdx >= 0) {
      const tail = after.slice(closeIdx + 8);
      if (/^[ \t]*(?:\r?\n[ \t]*```)?[ \t]*$/.test(tail)) {
        const cut = tail.includes('```') ? rewindFenceBefore(raw, openIdx) : openIdx;
        return { text: raw.slice(0, cut).trimEnd(), patch: parsePatchLines(after.slice(0, closeIdx), prefs), matched: true };
      }
    } else {
      const linePrefix = raw.slice(raw.lastIndexOf('\n', openIdx) + 1, openIdx);
      const inner = after.replace(/\r?\n[ \t]*```[ \t]*$/, '');
      const ls = inner.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      if (!linePrefix.trim() && ls.length <= 20 && ls.every(l => parseKvLine(l) || NO_CHANGE_RE.test(l) || PANEL_HEADER_RE.test(l))) {
        const cut = after.includes('```') ? rewindFenceBefore(raw, openIdx) : openIdx;
        return { text: raw.slice(0, cut).trimEnd(), patch: parsePatchLines(inner, prefs), matched: true };
      }
    }
  }
  return stripTrailingLegacyPanel(raw, prefs) || { text: raw, patch: null, matched: false };
}

export function maskStreamingState(text) {
  const raw = String(text ?? '');
  if (!raw) return '';
  const lower = raw.toLowerCase(), openIdx = lower.lastIndexOf('<state');
  if (openIdx >= 0) {
    const after = lower.slice(openIdx), closeIdx = after.indexOf('</state>');
    if (closeIdx < 0 || /^[ \t]*(?:\r?\n[ \t]*```)?[ \t]*$/.test(after.slice(closeIdx + 8))) {
      return raw.slice(0, rewindFenceBefore(raw, openIdx)).trimEnd();
    }
  }
  const partial = raw.match(/(?:\r?\n[ \t]*(?:```[a-zA-Z0-9_-]*[ \t]*\r?\n)?[ \t]*<(?:s(?:t(?:a(?:t(?:e)?)?)?)?)?|<st(?:a(?:t(?:e)?)?)?)[ \t]*$/i);
  return partial ? raw.slice(0, partial.index).trimEnd() : raw;
}

export function patchOf(msg) {
  if (!msg || msg.role !== 'assistant' || msg.status === 'typing' || msg.status === 'error') return null;
  const swipes = Array.isArray(msg.meta?.swipes) ? msg.meta.swipes : null;
  let raw = msg.meta?.qibanStatePatch;
  if (swipes && swipes.length) {
    const idx = Math.max(0, Math.min(swipes.length - 1, Math.floor(Number(msg.meta?.swipeIndex) || 0)));
    const active = swipes[idx];
    if (active && Object.prototype.hasOwnProperty.call(active, 'statePatch')) raw = active.statePatch;
    else if (swipes.some(s => s && Object.prototype.hasOwnProperty.call(s, 'statePatch'))) raw = null;
  }
  const clean = sanitizeStateMap(raw, MAX_DETAILED_FIELDS);
  return Object.keys(clean).length ? clean : null;
}

function setBounded(map, key, val) {
  const ck = sanitizeFieldName(key), cv = cleanVal(val);
  if (!ck) return;
  if (!cv) { delete map[ck]; return; }
  if (!(ck in map) && Object.keys(map).length >= MAX_DETAILED_FIELDS) delete map[Object.keys(map)[0]];
  map[ck] = cv;
}

function computeDerived(conv, messages = []) {
  const stored = conv?.qibanStateCard && typeof conv.qibanStateCard === 'object' ? conv.qibanStateCard : null;
  const fields = sanitizeStateMap(stored?.base || {}, MAX_DETAILED_FIELDS);
  const list = Array.isArray(messages) ? messages : [], baseMsgId = String(stored?.baseMsgId || '');
  const idx = baseMsgId ? list.findIndex(m => m && m.id === baseMsgId) : -1;
  const startIdx = idx >= 0 ? idx + 1 : 0, filterByTs = baseMsgId && idx < 0 ? Math.max(0, Number(stored?.updatedAt) || 0) : 0;
  let patchCount = 0;
  for (let i = startIdx; i < list.length; i++) {
    const msg = list[i];
    if (filterByTs && (Number(msg?.createdAt) || 0) <= filterByTs) continue;
    const p = patchOf(msg);
    if (!p) continue;
    patchCount++;
    for (const [k, v] of Object.entries(p)) setBounded(fields, k, v);
  }
  return { fields, patchCount };
}

export function rebaseStateCard(conv, messages = [], edit = null) {
  const nextBase = { ...computeDerived(conv, messages).fields };
  if (edit && typeof edit === 'object') {
    if (Array.isArray(edit.remove) || (edit.set && typeof edit.set === 'object')) {
      for (const k of edit.remove || []) delete nextBase[sanitizeFieldName(k)];
      for (const [k, v] of Object.entries(edit.set || {})) setBounded(nextBase, k, v);
    } else if (typeof edit.key === 'string' && ('value' in edit || edit.delete)) {
      setBounded(nextBase, edit.key, edit.delete ? '' : edit.value);
    } else {
      for (const [k, v] of Object.entries(edit)) setBounded(nextBase, k, v == null ? '' : v);
    }
  }
  let lastId = String(conv?.qibanStateCard?.baseMsgId || '');
  for (let i = (messages || []).length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && m.role === 'assistant' && m.status !== 'typing' && m.status !== 'error' && m.id) { lastId = m.id; break; }
  }
  const card = { base: sanitizeStateMap(nextBase, MAX_DETAILED_FIELDS), baseMsgId: lastId, updatedAt: Date.now() };
  if (conv && typeof conv === 'object' && !Object.isFrozen(conv)) conv.qibanStateCard = card;
  return card;
}

export function deriveStateCard(conv, messages = []) {
  const { fields, patchCount } = computeDerived(conv, messages);
  return patchCount > AUTO_REBASE_THRESHOLD ? rebaseStateCard(conv, messages).base : fields;
}

export function formatStateTail(card) {
  const raw = card && typeof card === 'object' ? (card.base && typeof card.base === 'object' ? card.base : card) : null;
  const entries = Object.entries(sanitizeStateMap(raw || {}, MAX_DETAILED_FIELDS));
  if (!entries.length) return '';
  return `【当前状态卡（权威记录，用户可能已手动校正，请自然延续；有变化时按协议在末尾输出<state>）】\n${entries.map(([k, v]) => `${k}: ${v}`).join('\n')}`;
}

const periodOfHour = h => (h < 5 || h >= 23 ? '深夜' : h < 8 ? '清晨' : h < 11 ? '上午' : h < 13 ? '中午' : h < 17 ? '下午' : h < 19 ? '傍晚' : '夜晚');
const formatGap = min => {
  if (min < 60) return `约 ${min} 分钟`;
  const hrs = Math.floor(min / 60), remM = min % 60;
  if (hrs < 24) return remM >= 15 ? `约 ${hrs} 小时 ${remM} 分钟` : `约 ${hrs} 小时`;
  const days = Math.floor(hrs / 24), remH = hrs % 24;
  return days >= 7 || remH < 2 ? `约 ${days} 天` : `约 ${days} 天 ${remH} 小时`;
};

export function buildTimeContext({ conversation, messages = [], date = new Date(), galHasTimeHint = false } = {}) {
  if (!isSoulConversation(conversation)) return '';
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const pad = n => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 周${WEEKDAYS[d.getDay()]}`;
  const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const head = galHasTimeHint ? `当前现实时间：${stamp} ${clock}` : `当前现实时间：${stamp} ${periodOfHour(d.getHours())} ${clock}`;
  let lastTs = 0;
  for (let i = (messages || []).length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error') {
      const ts = Number(m.createdAt) || 0;
      if (ts > 0 && ts <= d.getTime()) { lastTs = ts; break; }
    }
  }
  const diffMin = lastTs ? Math.floor((d.getTime() - lastTs) / 60_000) : 0;
  return diffMin >= 30 ? `【现实时间感知】\n${head}\n距上次互动已过：${formatGap(diffMin)}` : `【现实时间感知】\n${head}`;
}
