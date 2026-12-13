/* Pure FNV-1a hash & safe slimming helpers for fritia_qiban_mirrors (zero DOM, legacy-fallback safe). */

import { signature } from '../adapter/identity.js';
import { shortHash } from './soul_store.js';

export const LEGACY_MIRROR_FIELDS = Object.freeze(['signatures', 'prompt', 'examples', 'scenario']);

export const hashMirrorText = (text = '') => shortHash(String(text || ''));
export const hashMessageSignature = message => hashMirrorText(signature(message));

export function pruneMapByIds(map, validIdSet) {
  const out = {};
  if (!map || typeof map !== 'object') return out;
  for (const [id, val] of Object.entries(map)) {
    if (validIdSet.has(id) && val !== undefined) out[id] = val;
  }
  return out;
}

export function migrateSigHashes(old = {}, validIdSet = new Set()) {
  const out = {};
  if (old?.signatures && typeof old.signatures === 'object') {
    for (const [id, rawSig] of Object.entries(old.signatures)) {
      if (validIdSet.has(id) && typeof rawSig === 'string') out[id] = hashMirrorText(rawSig);
    }
  }
  if (old?.sigHashes && typeof old.sigHashes === 'object') {
    for (const [id, h] of Object.entries(old.sigHashes)) {
      if (validIdSet.has(id) && typeof h === 'string') out[id] = h;
    }
  }
  return out;
}

export function isMessageMirrorChanged(message, old = {}) {
  const rawSig = signature(message);
  const hash = hashMirrorText(rawSig);
  if (old?.sigHashes && Object.prototype.hasOwnProperty.call(old.sigHashes, message.id)) {
    return old.sigHashes[message.id] !== hash;
  }
  if (old?.signatures && Object.prototype.hasOwnProperty.call(old.signatures, message.id)) {
    return old.signatures[message.id] !== rawSig;
  }
  return true;
}

export function computeMirrorFieldEdits(old = {}, card = {}, profile = null) {
  const prompt = card.prompt || '';
  const examples = card.examples || '';
  const scenario = card.scenario || '';
  const promptHash = hashMirrorText(prompt);
  const examplesHash = hashMirrorText(examples);
  const scenarioHash = hashMirrorText(scenario);
  const baseContact = profile?.contacts?.find(c => c.qibanId === card.qibanId);

  const promptEdited = old.promptHash !== undefined
    ? old.promptHash !== promptHash
    : (old.prompt !== undefined ? old.prompt !== prompt : !card.qibanId);

  const baseEx = old.examples ?? baseContact?.examples;
  const examplesEdited = old.examplesHash !== undefined
    ? old.examplesHash !== examplesHash
    : (baseEx !== undefined ? baseEx !== examples : !card.qibanId);

  const baseSc = old.scenario ?? baseContact?.scenario ?? '';
  const scenarioEdited = old.scenarioHash !== undefined
    ? old.scenarioHash !== scenarioHash
    : (old.scenario !== undefined ? old.scenario !== scenario : (baseSc !== scenario || (!card.qibanId && Boolean(scenario))));

  return { prompt, examples, scenario, promptHash, examplesHash, scenarioHash, promptEdited, examplesEdited, scenarioEdited };
}

export function needsMirrorSlimming(old = {}, validIdSet = new Set()) {
  if (!old || typeof old !== 'object') return false;
  if (LEGACY_MIRROR_FIELDS.some(k => k in old)) return true;
  if (old.sigHashes && Object.keys(old.sigHashes).some(id => !validIdSet.has(id))) return true;
  if (old.nativeIDs && Object.keys(old.nativeIDs).some(id => !validIdSet.has(id))) return true;
  return false;
}

export function buildSlimMirrorEntry(base = {}, fields = {}, validIdSet = new Set()) {
  const next = { ...(base && typeof base === 'object' ? base : {}), ...fields };
  next.sigHashes = pruneMapByIds(next.sigHashes, validIdSet);
  next.nativeIDs = pruneMapByIds(next.nativeIDs, validIdSet);
  for (const legacyKey of LEGACY_MIRROR_FIELDS) delete next[legacyKey];
  return next;
}

export function slimMirrorsMap(mirrors = {}, messagesByConv = {}) {
  const out = { ...(mirrors && typeof mirrors === 'object' ? mirrors : {}) };
  for (const [cid, entry] of Object.entries(out)) {
    if (!entry || typeof entry !== 'object') continue;
    const validIds = new Set((messagesByConv[cid] || []).map(m => m.id));
    if (!needsMirrorSlimming(entry, validIds)) continue;
    out[cid] = buildSlimMirrorEntry(entry, {
      ...(entry.prompt !== undefined && entry.promptHash === undefined ? { promptHash: hashMirrorText(entry.prompt) } : {}),
      ...(entry.examples !== undefined && entry.examplesHash === undefined ? { examplesHash: hashMirrorText(entry.examples) } : {}),
      ...(entry.scenario !== undefined && entry.scenarioHash === undefined ? { scenarioHash: hashMirrorText(entry.scenario) } : {}),
      sigHashes: migrateSigHashes(entry, validIds)
    }, validIds);
  }
  return out;
}
