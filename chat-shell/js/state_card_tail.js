/* Pure state card dynamic tail formatting, anti-omission reminder & deterministic periodic baseline policy (zero DOM). */

import { sanitizeFieldName, sanitizeStateMap } from './soul_store.js';

export const DEFAULT_STATE_FIELDS = Object.freeze(['场景', '穿着', '身体', '心境']);
export const MAX_COMPACT_FIELDS = 8, MAX_DETAILED_FIELDS = 16;
export const STATE_TAIL_MAX_CHARS = 700, STATE_TAIL_SAVER_MAX_CHARS = 480;
export const STATE_BASELINE_INTERVAL_TURNS = 10;

const PURE_STICKER_TAG_RE = /(?:\[|【)\s*sticker\s*[:：][^\]】\r\n]{0,120}(?:\]|】)|[（(]\s*补发了表情包\s*[:：][^）)\r\n]{0,120}[）)]/gi;

function activeAssistantText(msg) {
  const swipes = Array.isArray(msg?.meta?.swipes) ? msg.meta.swipes : null;
  if (swipes && swipes.length) {
    const idx = Math.max(0, Math.min(swipes.length - 1, Math.floor(Number(msg.meta?.swipeIndex) || 0)));
    const active = swipes[idx];
    if (active && typeof active.text === 'string') return active.text;
  }
  return typeof msg?.text === 'string' ? msg.text : (typeof msg?.content === 'string' ? msg.content : '');
}

export function isPureStickerFollowUpMessage(msg) {
  if (!msg || msg.role !== 'assistant' || patchOf(msg)) return false;
  const meta = msg.meta && typeof msg.meta === 'object' ? msg.meta : null;
  if (meta?.qibanStickerFollowUp === true || meta?.stickerFollowUp === true) return true;
  const trimmedRaw = activeAssistantText(msg).trim();
  const stripped = trimmedRaw.replace(PURE_STICKER_TAG_RE, '').trim();
  if (stripped) return false;
  if (trimmedRaw) return true;
  if (meta?.qibanStickerId) return true;
  const atts = Array.isArray(msg.attachments) ? msg.attachments : [];
  return atts.some(a => a && (a.source === 'sticker' || String(a.id || '').startsWith('aisticker_')));
}

export function getCompactFields(prefs = {}) {
  const out = [...DEFAULT_STATE_FIELDS], seen = new Set(out);
  for (const item of prefs?.customStateFields || []) {
    const name = sanitizeFieldName(item);
    if (name && !seen.has(name) && out.length < MAX_COMPACT_FIELDS) { seen.add(name); out.push(name); }
  }
  return out;
}

export function getActiveStateFields(prefs = {}, derived = null) {
  const detailed = prefs?.stateCardMode === 'detailed';
  const cap = detailed ? MAX_DETAILED_FIELDS : MAX_COMPACT_FIELDS;
  const out = [...DEFAULT_STATE_FIELDS], seen = new Set(out);
  for (const item of prefs?.customStateFields || []) {
    const name = sanitizeFieldName(item);
    if (name && !seen.has(name) && out.length < cap) { seen.add(name); out.push(name); }
  }
  if (detailed && derived && typeof derived === 'object') {
    for (const k of Object.keys(derived)) {
      const name = sanitizeFieldName(k);
      if (name && !seen.has(name) && out.length < cap) { seen.add(name); out.push(name); }
    }
  }
  return out;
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

export function buildStateReminderTail(derived = {}, prefs = {}) {
  const detailed = prefs?.stateCardMode === 'detailed';
  const fields = getActiveStateFields(prefs, derived);
  const shown = fields.length > 10 ? `${fields.slice(0, 10).join('/')}等` : fields.join('/');
  const hasValues = Boolean(derived && Object.keys(sanitizeStateMap(derived, MAX_DETAILED_FIELDS)).length);
  if (detailed) {
    return hasValues
      ? `【状态卡】末尾必附<state>（${shown}），详细承接可细写自定义部位/状态变化栏，单栏≤20字。`
      : `【状态卡】末尾必附<state>（${shown}），当前全空请初始化，详细承接可细写部位/状态字段，单栏≤20字。`;
  }
  return hasValues
    ? `【状态卡】末尾必附<state>（${shown}），限核心字段简洁写变化栏。`
    : `【状态卡】末尾必附<state>（${shown}），当前全空请按场景初始化核心字段，简洁≤20字。`;
}

export function shouldInjectStateBaseline(conv, prior = [], { intervalTurns = STATE_BASELINE_INTERVAL_TURNS } = {}) {
  const valid = (Array.isArray(prior) ? prior : []).filter(
    m => m && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error'
  );
  const isRealAssistant = m => m.role === 'assistant' && !isPureStickerFollowUpMessage(m);
  const priorAssistants = valid.filter(isRealAssistant);
  if (!priorAssistants.length) return { inject: true, reason: 'first-turn', turnsSinceBaseline: 0 };

  const summary = typeof conv?.qibanContextSummary === 'string' ? conv.qibanContextSummary.trim() : '';
  const upToId = typeof conv?.qibanSummaryUpToId === 'string' ? conv.qibanSummaryUpToId.trim() : '';
  const sumTs = Math.max(0, Number(conv?.qibanSummaryUpdatedAt) || 0);
  let cycleAssistants = priorAssistants;
  if (summary) {
    const anchorIdx = upToId ? valid.findIndex(m => m.id === upToId) : -1;
    const afterAnchor = (anchorIdx >= 0 ? valid.slice(anchorIdx + 1) : valid).filter(isRealAssistant);
    if (!afterAnchor.length) return { inject: true, reason: 'post-summary', turnsSinceBaseline: 0 };
    if (sumTs > 0) {
      const afterTs = afterAnchor.filter(m => (Number(m.createdAt) || 0) > sumTs);
      if (!afterTs.length) return { inject: true, reason: 'post-summary', turnsSinceBaseline: 0 };
      cycleAssistants = afterTs;
    } else {
      cycleAssistants = afterAnchor;
    }
  }

  const stored = conv?.qibanStateCard && typeof conv.qibanStateCard === 'object' ? conv.qibanStateCard : null;
  const hasStoredBase = Boolean(stored?.base && Object.keys(sanitizeStateMap(stored.base, MAX_DETAILED_FIELDS)).length);
  const isManualCard = hasStoredBase && stored.autoRebased !== true;
  let manualAfterCycleIdx = -2;
  let manualEditNextTurn = false;
  if (isManualCard) {
    let bId = String(stored.baseMsgId || '');
    if (bId && !priorAssistants.some(m => m.id === bId)) {
      const rawIdx = valid.findIndex(m => m.id === bId);
      if (rawIdx >= 0 && isPureStickerFollowUpMessage(valid[rawIdx])) {
        for (let i = rawIdx - 1; i >= 0; i--) {
          if (isRealAssistant(valid[i])) { bId = valid[i].id; break; }
        }
      }
    }
    if (bId) {
      const inCycle = cycleAssistants.findIndex(m => m.id === bId);
      if (inCycle >= 0) {
        manualAfterCycleIdx = inCycle;
        if (inCycle === cycleAssistants.length - 1) manualEditNextTurn = true;
      } else if (!priorAssistants.some(m => m.id === bId)) {
        const upd = Math.max(0, Number(stored.updatedAt) || 0);
        const anyAfterTs = upd > 0 && priorAssistants.some(m => (Number(m.createdAt) || 0) > upd);
        const anyPatch = priorAssistants.some(m => Boolean(patchOf(m)));
        if (!anyAfterTs || !anyPatch) manualEditNextTurn = true;
      }
    } else {
      manualAfterCycleIdx = -1;
    }
  }
  if (manualEditNextTurn) return { inject: true, reason: 'manual-edit', turnsSinceBaseline: 0 };

  if (
    priorAssistants.length >= 2
    && !patchOf(priorAssistants[priorAssistants.length - 1])
    && !patchOf(priorAssistants[priorAssistants.length - 2])
  ) {
    return { inject: true, reason: 'missing-state-2', turnsSinceBaseline: 0 };
  }

  const step = Math.max(1, Math.floor(Number(intervalTurns) || STATE_BASELINE_INTERVAL_TURNS));
  const total = cycleAssistants.length;
  let lastBaselineTurn = 0;
  for (let t = 1; t < total; t++) {
    const hitManual = manualAfterCycleIdx === t - 1;
    const hitMissing2 = t >= 2 && !patchOf(cycleAssistants[t - 1]) && !patchOf(cycleAssistants[t - 2]);
    const hitPeriodic = t - lastBaselineTurn >= step;
    if (hitManual || hitMissing2 || hitPeriodic) lastBaselineTurn = t;
  }
  const turnsSinceBaseline = total - lastBaselineTurn;
  if (turnsSinceBaseline >= step) return { inject: true, reason: 'periodic-10', turnsSinceBaseline };
  return { inject: false, reason: 'skipped-recent', turnsSinceBaseline };
}

export function formatStateTail(card, { maxChars = STATE_TAIL_MAX_CHARS, coreFields = DEFAULT_STATE_FIELDS } = {}) {
  const raw = card && typeof card === 'object' ? (card.base && typeof card.base === 'object' ? card.base : card) : null;
  const entries = Object.entries(sanitizeStateMap(raw || {}, MAX_DETAILED_FIELDS));
  if (!entries.length) return '';
  const header = '【当前状态卡（权威记录，用户可能已手动校正，请自然延续；有变化时按协议在末尾输出<state>）】';
  const full = `${header}\n${entries.map(([k, v]) => `${k}: ${v}`).join('\n')}`;
  const cap = Number.isFinite(Number(maxChars)) && Number(maxChars) > 0 ? Math.floor(Number(maxChars)) : STATE_TAIL_MAX_CHARS;
  if (full.length <= cap) return full;
  const coreSet = new Set(Array.isArray(coreFields) ? coreFields : DEFAULT_STATE_FIELDS);
  const coreList = [...coreSet].map(k => entries.find(([ek]) => ek === k)).filter(Boolean);
  const extraNewest = entries.filter(([k]) => !coreSet.has(k)).reverse();
  const budget = Math.max(32, cap - header.length - 1);
  const lines = [];
  let used = 0;
  const pushFit = (k, v, perValCap = 0) => {
    const prefix = `${k}: `, sep = lines.length ? 1 : 0;
    const remain = budget - used - sep - prefix.length;
    if (remain < 6) return false;
    const lim = perValCap > 0 ? Math.min(remain, perValCap) : remain;
    const val = v.length > lim ? `${v.slice(0, Math.max(1, lim - 1)).trimEnd()}…` : v;
    lines.push(`${prefix}${val}`);
    used += sep + prefix.length + val.length;
    return true;
  };
  if (coreList.length) {
    const rawCore = coreList.reduce((s, [k, v], i) => s + k.length + 2 + v.length + (i ? 1 : 0), 0);
    const perCore = rawCore > budget ? Math.max(12, Math.floor((budget - coreList.reduce((s, [k], i) => s + k.length + 2 + (i ? 1 : 0), 0)) / coreList.length)) : 0;
    for (const [k, v] of coreList) pushFit(k, v, perCore);
  }
  for (const [k, v] of extraNewest) {
    const sep = lines.length ? 1 : 0;
    if (used + sep + k.length + 2 + v.length <= budget) pushFit(k, v);
    else if (budget - used - sep - k.length - 2 >= 18) { pushFit(k, v); break; }
  }
  return lines.length ? `${header}\n${lines.join('\n')}` : `${header}\n${entries[0][0]}: ${entries[0][1].slice(0, Math.max(1, budget - entries[0][0].length - 3))}…`;
}
