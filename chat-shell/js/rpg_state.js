/* Pure RPG state derivation, deterministic rollback, missing-state check & message patcher (zero DOM). */

import { updateMessage } from './storage.js';
import {
  maskStreamingRpgBlocks,
  parseRpgStateBody,
  splitDirtyListTokens,
  splitRpgBlocks
} from './rpg_parser.js';

export { maskStreamingRpgBlocks, parseRpgStateBody, splitDirtyListTokens, splitRpgBlocks };

export function initialStateFromFields(fields = []) {
  const out = {};
  for (const f of fields || []) {
    if (!f?.key) continue;
    out[f.key] = f.type === 'tags' || f.type === 'list' ? splitDirtyListTokens(f.value) : (Array.isArray(f.value) ? [...f.value] : f.value);
  }
  return out;
}

export function applyRpgPatch(stateMap = {}, patch = null, fields = []) {
  const next = {};
  for (const [k, v] of Object.entries(stateMap || {})) next[k] = Array.isArray(v) ? [...v] : v;
  if (!patch || typeof patch !== 'object') return { nextState: next, changes: [] };
  const byKey = new Map((fields || []).map(f => [f.key, f])), changes = [];
  for (const [k, opObj] of Object.entries(patch)) {
    const f = byKey.get(k);
    if (!f || !opObj || typeof opObj !== 'object') continue;
    if (f.type === 'bar' || f.type === 'counter') {
      const prev = Number.isFinite(Number(next[k])) ? Number(next[k]) : Number(f.value) || 0;
      const rawNext = opObj.op === 'add' ? prev + (Number(opObj.delta) || 0) : Number(opObj.value);
      if (!Number.isFinite(rawNext)) continue;
      const min = Number.isFinite(Number(f.min)) ? Number(f.min) : -999999;
      const max = Number.isFinite(Number(f.max)) ? Number(f.max) : 999999;
      const clamped = Math.round(Math.max(min, Math.min(max, rawNext)) * 100) / 100;
      next[k] = clamped;
      if (clamped !== prev) changes.push({ key: k, label: f.label, prev, next: clamped, delta: clamped - prev });
    } else if (f.type === 'tags' || f.type === 'list') {
      const prev = splitDirtyListTokens(Array.isArray(next[k]) ? next[k] : f.value);
      let cur;
      if (opObj.op === 'set') cur = splitDirtyListTokens(opObj.value || []);
      else {
        const rm = new Set(splitDirtyListTokens(opObj.remove || []));
        cur = prev.filter(x => !rm.has(x));
        for (const item of splitDirtyListTokens(opObj.add || [])) { if (!cur.includes(item) && cur.length < 24) cur.push(item); }
      }
      next[k] = cur;
      if (JSON.stringify(prev) !== JSON.stringify(cur)) changes.push({ key: k, label: f.label, prev, next: cur });
    } else {
      const prev = String(next[k] ?? f.value ?? ''), val = String(opObj.value ?? '').trim().slice(0, 160);
      if (val) { next[k] = val; if (val !== prev) changes.push({ key: k, label: f.label, prev, next: val }); }
    }
  }
  return { nextState: next, changes };
}

export function rpgPatchOf(msg) {
  if (!msg || msg.role !== 'assistant' || msg.status === 'typing' || msg.status === 'error') return null;
  const swipes = Array.isArray(msg.meta?.swipes) ? msg.meta.swipes : null;
  let raw = msg.meta?.qibanRpgPatch;
  if (swipes && swipes.length) {
    const idx = Math.max(0, Math.min(swipes.length - 1, Math.floor(Number(msg.meta?.swipeIndex) || 0)));
    const active = swipes[idx];
    if (active && Object.prototype.hasOwnProperty.call(active, 'rpgPatch')) raw = active.rpgPatch;
    else if (swipes.some(s => s && Object.prototype.hasOwnProperty.call(s, 'rpgPatch'))) raw = null;
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) && Object.keys(raw).length ? raw : null;
}

export function deriveRpgState({ campaign, slot = null, messages = [] } = {}) {
  const fields = campaign?.fields || [];
  let state = initialStateFromFields(fields);
  if (slot?.baseState && typeof slot.baseState === 'object') {
    for (const f of fields) {
      if (Object.prototype.hasOwnProperty.call(slot.baseState, f.key)) {
        const v = slot.baseState[f.key];
        state[f.key] = f.type === 'tags' || f.type === 'list' ? splitDirtyListTokens(v) : (Array.isArray(v) ? [...v] : v);
      }
    }
  }
  const list = Array.isArray(messages) ? messages : [], baseMsgId = String(slot?.baseMsgId || '');
  const idx = baseMsgId ? list.findIndex(m => m && m.id === baseMsgId) : -1;
  const startIdx = idx >= 0 ? idx + 1 : 0, filterByTs = baseMsgId && idx < 0 ? Math.max(0, Number(slot?.updatedAt) || 0) : 0;
  let appliedPatches = 0;
  for (let i = startIdx; i < list.length; i++) {
    const m = list[i];
    if (filterByTs && (Number(m?.createdAt) || 0) <= filterByTs) continue;
    const p = rpgPatchOf(m);
    if (!p) continue;
    appliedPatches++;
    state = applyRpgPatch(state, p, fields).nextState;
  }
  return { state, appliedPatches };
}

export function rebaseRpgState({ campaign, slot = null, messages = [], manualEdits = {} } = {}) {
  const fields = campaign?.fields || [], { state } = deriveRpgState({ campaign, slot, messages }), patch = {};
  for (const [k, v] of Object.entries(manualEdits || {})) {
    const f = fields.find(x => x.key === k); if (!f) continue;
    if (f.type === 'bar' || f.type === 'counter') patch[k] = { op: 'set', value: Number(v) };
    else if (f.type === 'tags' || f.type === 'list') patch[k] = { op: 'set', value: splitDirtyListTokens(v) };
    else patch[k] = { op: 'set', value: String(v ?? '') };
  }
  const { nextState } = applyRpgPatch(state, patch, fields);
  let lastId = String(slot?.baseMsgId || '');
  for (let i = (messages || []).length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && m.role === 'assistant' && m.status !== 'typing' && m.status !== 'error' && m.id) { lastId = m.id; break; }
  }
  return { baseState: nextState, baseMsgId: lastId, updatedAt: Date.now() };
}

export function evaluateRpgThreshold(condition, stateMap = {}, fields = []) {
  if (!condition || !condition.fieldKey) return false;
  const f = (fields || []).find(x => x.key === condition.fieldKey || x.label === condition.fieldKey);
  const key = f?.key || condition.fieldKey;
  if (!Object.prototype.hasOwnProperty.call(stateMap, key)) return false;
  const cur = stateMap[key], op = condition.op || '>=';
  if (op === 'has') {
    const needle = String(condition.value || '').trim();
    return Boolean(needle) && (Array.isArray(cur) ? cur.some(x => String(x).includes(needle)) : String(cur || '').includes(needle));
  }
  const nc = Number(cur), nt = Number(condition.value);
  if (!Number.isFinite(nc) || !Number.isFinite(nt)) return op === '==' ? String(cur) === String(condition.value) : false;
  return op === '>=' ? nc >= nt : op === '<=' ? nc <= nt : op === '>' ? nc > nt : op === '<' ? nc < nt : op === '==' ? nc === nt : false;
}

export function hasMissingRpgState(messages = []) {
  const list = Array.isArray(messages) ? messages : [];
  let assistantIdx = -1;
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    if (m?.role === 'assistant' && m.status !== 'typing' && m.status !== 'error') { assistantIdx = i; break; }
  }
  if (assistantIdx < 0) return { missing: false, messageId: '', assistantMsg: null, userMsg: null };
  const assistantMsg = list[assistantIdx];
  if (assistantMsg.meta?.qibanRpgOpening) return { missing: false, messageId: '', assistantMsg, userMsg: null };
  const patch = rpgPatchOf(assistantMsg);
  if (patch) return { missing: false, messageId: assistantMsg.id, assistantMsg, userMsg: null };
  let userMsg = null;
  for (let i = assistantIdx - 1; i >= 0; i--) {
    if (list[i]?.role === 'user') { userMsg = list[i]; break; }
  }
  return { missing: true, messageId: assistantMsg.id, assistantMsg, userMsg };
}

export function applyRpgPatchToMessage(store, conversationId, messageId, patch) {
  if (!store || !conversationId || !messageId || !patch || !Object.keys(patch).length) return store;
  return updateMessage(store, conversationId, messageId, m => {
    const meta = { ...(m.meta || {}), qibanRpgPatch: { ...(m.meta?.qibanRpgPatch || {}), ...patch } };
    if (Array.isArray(meta.swipes) && meta.swipes.length) {
      const idx = Math.max(0, Math.min(meta.swipes.length - 1, Math.floor(Number(meta.swipeIndex) || 0)));
      meta.swipes = meta.swipes.map((s, i) => (i === idx ? { ...s, rpgPatch: { ...(s.rpgPatch || {}), ...patch } } : s));
    }
    return { ...m, meta };
  });
}
