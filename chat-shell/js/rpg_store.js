/* Pure isolated RPG persistence store (fritia_qiban_rpg_store_v1), WebDAV merge & FTS5 sync (zero DOM). */

import { clearRecallCooldown, deleteUnifiedMemoryScope, upsertRpgUnifiedMemoryItems } from '../adapter/kv-cache.js';
import { createId, normalizeConversationRecord, now } from './storage.js';
import { normalizeRpgCampaign, replaceRpgMacros, resolveRpgActorNames } from './rpg_schema.js';
import { splitDirtyListTokens } from './rpg_parser.js';

export const RPG_STORE_KEY = 'fritia_qiban_rpg_store_v1';
export const MAX_RPG_STORE_BYTES = 1024 * 1024;
const SECRET_KEY_RE = /(?:api[_-]?key|token|secret|password|authorization|cookie|credential)/i;
const SAFE_TOKEN_THRESHOLD_RE = /^(?:tokenThreshold|softTokenThreshold|hardTokenThreshold)$/;
const listeners = new Set();

export function onRpgStoreUpdated(fn) {
  if (typeof fn === 'function') listeners.add(fn);
  return () => listeners.delete(fn);
}

const clampStr = (v, lim) => String(v ?? '').trim().slice(0, lim);
const utf8Bytes = str => {
  if (!str) return 0;
  try { if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str).length; } catch {}
  return str.length * 2;
};

function stripSecrets(obj, depth = 0) {
  if (depth > 8 || !obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(item => stripSecrets(item, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (!SECRET_KEY_RE.test(k) || SAFE_TOKEN_THRESHOLD_RE.test(k)) out[k] = stripSecrets(v, depth + 1);
  return out;
}

export function normalizeRpgSlot(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const campaignId = clampStr(raw.campaignId || '', 80), conversationId = clampStr(raw.conversationId || '', 100);
  if (!campaignId || !conversationId) return null;
  const ts = now(), baseState = {};
  if (raw.baseState && typeof raw.baseState === 'object' && !Array.isArray(raw.baseState)) {
    for (const [k, v] of Object.entries(raw.baseState)) {
      const ck = clampStr(k, 32); if (!ck) continue;
      if (Array.isArray(v)) baseState[ck] = splitDirtyListTokens(v);
      else if (typeof v === 'number' && Number.isFinite(v)) baseState[ck] = v;
      else baseState[ck] = clampStr(v, 160);
    }
  }
  const ep = raw.rpgEpoch && typeof raw.rpgEpoch === 'object' ? raw.rpgEpoch : null;
  const rpgEpoch = ep && (ep.rev || ep.text || ep.builtAt)
    ? { rev: clampStr(ep.rev || '', 64), builtAt: Math.max(0, Number(ep.builtAt) || 0), text: clampStr(ep.text || '', 64_000), ...(ep.stale === true ? { stale: true } : {}) }
    : null;
  const wm = raw.worldMemory && typeof raw.worldMemory === 'object' ? raw.worldMemory : {};
  const clk = raw.inGameClock && typeof raw.inGameClock === 'object' ? raw.inGameClock : {};
  return {
    id: clampStr(raw.id || createId('rslot'), 80), campaignId, conversationId,
    title: clampStr(raw.title || '存档 1', 80) || '存档 1',
    baseState, baseMsgId: clampStr(raw.baseMsgId || '', 100), ...(rpgEpoch ? { rpgEpoch } : {}),
    worldMemory: { chronicle: clampStr(wm.chronicle || '', 12_000), npcs: clampStr(wm.npcs || '', 12_000), milestones: clampStr(wm.milestones || '', 8_000) },
    inGameClock: { day: Math.max(1, Math.floor(Number(clk.day) || 1)), timeOfDay: clampStr(clk.timeOfDay || '', 32) },
    lensEnabled: typeof raw.lensEnabled === 'boolean' ? raw.lensEnabled : null,
    createdAt: Number(raw.createdAt) || ts, updatedAt: Number(raw.updatedAt) || ts
  };
}

export function normalizeRpgStore(raw = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? stripSecrets(raw) : {};
  const campaigns = {}, slots = {};
  for (const c of Array.isArray(src.campaigns) ? src.campaigns : Object.values(src.campaigns || {})) {
    const norm = normalizeRpgCampaign(c); if (norm?.id) campaigns[norm.id] = norm;
  }
  for (const s of Array.isArray(src.slots) ? src.slots : Object.values(src.slots || {})) {
    const norm = normalizeRpgSlot(s); if (norm?.id && campaigns[norm.campaignId]) slots[norm.id] = norm;
  }
  return { v: 1, updatedAt: Math.max(0, Number(src.updatedAt) || 0), defaultSystemPrompt: clampStr(src.defaultSystemPrompt || '', 24_000), campaigns, slots };
}

function enforceStoreLimit(store) {
  let bytes = utf8Bytes(JSON.stringify(store));
  if (bytes <= MAX_RPG_STORE_BYTES) return store;
  const slots = Object.values(store.slots).sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
  for (const s of slots) {
    if (bytes <= MAX_RPG_STORE_BYTES) break;
    if (s.rpgEpoch?.text) { delete s.rpgEpoch; bytes = utf8Bytes(JSON.stringify(store)); }
  }
  for (const s of slots) {
    if (bytes <= MAX_RPG_STORE_BYTES) break;
    if (s.worldMemory?.chronicle?.length > 4000) { s.worldMemory.chronicle = s.worldMemory.chronicle.slice(-4000); bytes = utf8Bytes(JSON.stringify(store)); }
  }
  return store;
}

export function loadRpgStore(storage = globalThis.localStorage) {
  try { const raw = storage?.getItem?.(RPG_STORE_KEY); return normalizeRpgStore(raw ? JSON.parse(raw) : {}); }
  catch { return normalizeRpgStore({}); }
}

export function saveRpgStore(store = {}, storage = globalThis.localStorage) {
  const next = enforceStoreLimit(normalizeRpgStore({ ...(store && typeof store === 'object' ? store : {}), updatedAt: now() }));
  try { storage?.setItem?.(RPG_STORE_KEY, JSON.stringify(next)); } catch {}
  for (const fn of listeners) { try { fn(next); } catch {} }
  return next;
}

export function mergeRpgStoreSnapshots(localRaw = {}, remoteRaw = {}) {
  const loc = normalizeRpgStore(localRaw), rem = normalizeRpgStore(remoteRaw);
  const campaigns = { ...loc.campaigns }, slots = { ...loc.slots };
  for (const [id, camp] of Object.entries(rem.campaigns)) {
    if (!campaigns[id] || (Number(camp.updatedAt) || 0) >= (Number(campaigns[id].updatedAt) || 0)) campaigns[id] = camp;
  }
  for (const [id, slot] of Object.entries(rem.slots)) {
    if (!slots[id] || (Number(slot.updatedAt) || 0) >= (Number(slots[id].updatedAt) || 0)) slots[id] = slot;
  }
  const defaultSystemPrompt = (rem.updatedAt >= loc.updatedAt ? rem.defaultSystemPrompt : loc.defaultSystemPrompt) || loc.defaultSystemPrompt || rem.defaultSystemPrompt || '';
  return normalizeRpgStore({ v: 1, updatedAt: Math.max(loc.updatedAt, rem.updatedAt, now()), defaultSystemPrompt, campaigns, slots });
}

export const getRpgDefaultSystemPrompt = (storage = globalThis.localStorage) => loadRpgStore(storage).defaultSystemPrompt || '';
export function saveRpgDefaultSystemPrompt(text = '', storage = globalThis.localStorage) {
  const st = loadRpgStore(storage);
  st.defaultSystemPrompt = clampStr(text || '', 24_000);
  for (const slot of Object.values(st.slots)) if (slot.rpgEpoch) slot.rpgEpoch = { ...slot.rpgEpoch, stale: true };
  return saveRpgStore(st, storage).defaultSystemPrompt;
}

export const getRpgCampaign = (campaignId, storage = globalThis.localStorage) => (campaignId ? loadRpgStore(storage).campaigns[campaignId] || null : null);
export const listRpgCampaigns = (storage = globalThis.localStorage) => Object.values(loadRpgStore(storage).campaigns).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
export const listRpgSlotsForCampaign = (campaignId, storage = globalThis.localStorage) =>
  Object.values(loadRpgStore(storage).slots).filter(s => s.campaignId === campaignId).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
export const getRpgSlotByConvId = (conversationId, storage = globalThis.localStorage) =>
  (conversationId ? Object.values(loadRpgStore(storage).slots).find(s => s.conversationId === conversationId) || null : null);

export function resolveRpgContext(conversation, storage = globalThis.localStorage) {
  if (!conversation || conversation.mode !== 'rpg') return { campaign: null, slot: null };
  const st = loadRpgStore(storage);
  const slot = Object.values(st.slots).find(s => s.conversationId === conversation.id) || null;
  const cid = conversation.qibanRpgCampaignId || slot?.campaignId || '';
  return { campaign: cid ? st.campaigns[cid] || null : null, slot };
}

export function syncRpgCampaignToFts(campaign, slot = null) {
  if (!campaign?.id) return Promise.resolve(false);
  const entries = [];
  for (const kb of campaign.kbEntries || []) {
    if (kb && kb.enabled !== false && kb.content) entries.push({ id: `kb_${kb.id}`, title: kb.title, content: kb.content, weight: kb.weight || 75, createdAt: kb.updatedAt || now() });
  }
  const wm = slot?.worldMemory || campaign.worldMemory || {};
  for (const [k, label, text] of [['chronicle', '世界编年史', wm.chronicle], ['npcs', 'NPC人物志', wm.npcs], ['milestones', '关键里程碑与刻痕', wm.milestones]]) {
    if (String(text || '').trim()) entries.push({ id: `wm_${slot?.id || 'camp'}_${k}`, title: label, content: String(text).trim(), weight: 85, createdAt: now() });
  }
  return entries.length ? upsertRpgUnifiedMemoryItems(campaign.id, entries) : Promise.resolve(false);
}

export function upsertRpgCampaign(campaignRaw, storage = globalThis.localStorage, { markStale = true, syncFts = true } = {}) {
  const st = loadRpgStore(storage), norm = normalizeRpgCampaign({ ...campaignRaw, updatedAt: now() });
  st.campaigns[norm.id] = norm;
  if (markStale) {
    for (const slot of Object.values(st.slots)) if (slot.campaignId === norm.id && slot.rpgEpoch) slot.rpgEpoch = { ...slot.rpgEpoch, stale: true };
  }
  saveRpgStore(st, storage);
  if (syncFts && storage === globalThis.localStorage) void syncRpgCampaignToFts(norm);
  return norm;
}

export function upsertRpgSlot(slotRaw, storage = globalThis.localStorage, { syncFts = false } = {}) {
  const st = loadRpgStore(storage), norm = normalizeRpgSlot({ ...slotRaw, updatedAt: now() });
  if (!norm || !st.campaigns[norm.campaignId]) return null;
  st.slots[norm.id] = norm;
  saveRpgStore(st, storage);
  if (syncFts && storage === globalThis.localStorage) void syncRpgCampaignToFts(st.campaigns[norm.campaignId], norm);
  return norm;
}

export function deleteRpgSlot(slotId, storage = globalThis.localStorage) {
  const st = loadRpgStore(storage), target = st.slots[slotId];
  if (!target) return { removed: null, store: st };
  delete st.slots[slotId];
  clearRecallCooldown(target.conversationId);
  return { removed: target, store: saveRpgStore(st, storage) };
}

export function deleteRpgCampaign(campaignId, storage = globalThis.localStorage) {
  const st = loadRpgStore(storage);
  if (!st.campaigns[campaignId]) return { removedConvIds: [], store: st };
  delete st.campaigns[campaignId];
  const removedConvIds = [];
  for (const [sid, slot] of Object.entries(st.slots)) {
    if (slot.campaignId === campaignId) { removedConvIds.push(slot.conversationId); delete st.slots[sid]; }
  }
  const saved = saveRpgStore(st, storage);
  clearRecallCooldown('', `rpg:${campaignId}`);
  if (storage === globalThis.localStorage) void deleteUnifiedMemoryScope(`rpg:${campaignId}`);
  return { removedConvIds, store: saved };
}

export function createRpgCampaignSession({ appStore, campaign, slotTitle = '', sourceChar = null, storage = globalThis.localStorage } = {}) {
  const st = loadRpgStore(storage);
  const charSnap = sourceChar?.id ? { name: sourceChar.name || '', avatar: sourceChar.avatar || '', description: sourceChar.description || '', prompt: sourceChar.prompt || '' } : campaign?.sourceCharSnapshot;
  const normCamp = normalizeRpgCampaign({
    ...campaign,
    ...(sourceChar?.id ? { sourceCharId: sourceChar.id, sourceCharSnapshot: charSnap, perspective: campaign?.perspective || 'duo' } : {}),
    updatedAt: now()
  });
  st.campaigns[normCamp.id] = normCamp;
  const count = Object.values(st.slots).filter(s => s.campaignId === normCamp.id).length;
  const sTitle = clampStr(slotTitle || `存档 ${count + 1}`, 80), ts = now(), convId = `rpg:${createId('s')}`;
  const baseState = {};
  for (const f of normCamp.fields) baseState[f.key] = Array.isArray(f.value) ? [...f.value] : f.value;
  const slot = normalizeRpgSlot({
    id: createId('rslot'), campaignId: normCamp.id, conversationId: convId, title: sTitle,
    baseState, baseMsgId: '', worldMemory: structuredClone(normCamp.worldMemory), createdAt: ts, updatedAt: ts
  });
  st.slots[slot.id] = slot;
  const rpgStore = saveRpgStore(st, storage);
  if (storage === globalThis.localStorage) void syncRpgCampaignToFts(normCamp, slot);
  const conv = normalizeConversationRecord({
    id: convId, type: 'private', mode: 'rpg', title: normCamp.title, avatar: charSnap?.avatar || '', memberIds: [],
    qibanThreadTitle: sTitle, qibanThreadRoot: `rpg:${normCamp.id}`,
    qibanRpgCampaignId: normCamp.id, qibanRpgSourceCharId: normCamp.sourceCharId || '', qibanRpgMuteTts: normCamp.muteAutoTts === true,
    createdAt: ts, updatedAt: ts, unread: 0
  });
  const { charName, userName } = resolveRpgActorNames(normCamp);
  const openingText = normCamp.opening ? replaceRpgMacros(normCamp.opening, charName, userName) : '';
  const initMsgs = openingText
    ? [{ id: createId('msg'), role: 'assistant', speakerId: normCamp.sourceCharId || 'rpg_gm', speakerName: normCamp.perspective === 'duo' && charSnap?.name ? charSnap.name : normCamp.title, text: openingText, attachments: [], createdAt: ts, status: 'sent', meta: { qibanRpgOpening: true } }]
    : [];
  clearRecallCooldown(convId, `rpg:${normCamp.id}`);
  const nextAppStore = { ...appStore, conversations: [conv, ...(appStore?.conversations || [])], messages: { ...(appStore?.messages || {}), [conv.id]: initMsgs }, activeConversationId: conv.id, updatedAt: ts };
  return { appStore: nextAppStore, rpgStore, campaign: normCamp, slot, conversation: conv };
}
