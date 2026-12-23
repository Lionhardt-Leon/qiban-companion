/* Periodic companion bond diary engine (zero DOM, strict mainline scope, ISO week dedup, FIFO 12 cap). */

import { searchUnifiedMemory } from '../adapter/kv-cache.js';
import { appendMessage, createId, loadAppStore, now, saveAppStore } from './storage.js';
import { flushNativeSettings, getSettings, resolveBackgroundLightProvider } from './settings.js';
import { requestLlmCompletion } from './llm_request.js';
import { recordDiagEvent } from './diag_logger.js';
import { loadSoulPrefs, loadSoulVault, personaIdOf, saveSoulVault } from './soul_store.js';

export const DIARY_MIN_WEEK_ROLLOUTS = 3, MAX_DIARIES_PER_PERSONA = 12, MAX_DIARY_CHARS = 600;
export const DIARY_SYSTEM_PROMPT = `请以角色的真实第一人称口吻，写一封「近况手信／私密日记」。
要求：1) 字数 250~320 字，像灯下随手写下的心声；2) 至少自然引用输入材料中的 2 个真实具体细节（事件/物件/地点/对话），情绪有来由；3) 严禁总结腔（禁用“总体来说/本周回顾/增进了感情/综上所述/收获颇丰”）；4) 严禁编造输入中不存在的事件、日期、约定或生活记录，无生活打卡时绝不虚构；5) 只输出纯文本正文，不要 JSON、标题栏、代码围栏或元说明。`;

const inFlightDiary = new Set();

function parseLocalDate(input) {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  if (typeof input === 'string') {
    const m = input.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const d = new Date(input ?? Date.now());
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isoWeekKey(date = new Date()) {
  const src = parseLocalDate(date);
  if (!src) return '';
  const tmp = new Date(Date.UTC(src.getFullYear(), src.getMonth(), src.getDate()));
  tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return `${tmp.getUTCFullYear()}-W${String(Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7)).padStart(2, '0')}`;
}

const fmtDate = d => { const s = parseLocalDate(d) || new Date(), p = n => String(n).padStart(2, '0'); return `${s.getFullYear()}-${p(s.getMonth() + 1)}-${p(s.getDate())}`; };
const rolloutWeekKey = r => {
  const seg = String(r?.date || '').trim().split(/[~～]/).map(s => s.trim()).filter(Boolean).at(-1);
  return (seg && isoWeekKey(seg)) || (r?.createdAt ? isoWeekKey(r.createdAt) : '');
};

export function truncateDiaryAtSentence(text = '', maxChars = MAX_DIARY_CHARS) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  const sub = s.slice(0, maxChars);
  let cut = -1;
  for (const mark of ['。', '！', '？', '\n', '；', '!', '?']) { const i = sub.lastIndexOf(mark); if (i > cut) cut = i; }
  return cut >= Math.floor(maxChars * 0.4) ? sub.slice(0, sub[cut] === '\n' ? cut : cut + 1).trim() : sub.trim();
}

function extractLifeLogs(res) {
  if (!res) return '';
  if (typeof res === 'object' && Array.isArray(res.life_logs)) {
    return res.life_logs.map(it => `- [${String(it?.category || '日常').trim()}] ${String(it?.detail || it?.content || '').trim()}`).filter(l => l.length > 5).join('\n');
  }
  const text = String(res || ''), idx = text.indexOf('【近期生活打卡');
  if (idx < 0) return '';
  const lines = [];
  for (const raw of text.slice(idx).split(/\r?\n/).slice(1)) {
    const t = raw.trim();
    if (!t) continue;
    if (t.startsWith('【')) break;
    if (t.startsWith('-')) lines.push(t);
  }
  return lines.join('\n');
}

export function evaluateDiaryTrigger({ pid = '', storage = globalThis.localStorage, date = new Date(), inCall = false } = {}) {
  const key = String(pid || '').trim().slice(0, 100), weekKey = isoWeekKey(date);
  const empty = (reason, extra = {}) => ({ shouldRun: false, reason, pid: key, weekKey, weekRollouts: [], ...extra });
  if (!key || inCall || inFlightDiary.has(key)) return empty(!key ? 'missing-pid' : (inCall ? 'in-call' : 'in-flight'));
  if (loadSoulPrefs(storage).weeklyDiary !== true) return empty('disabled');
  const vault = loadSoulVault(storage);
  if ((Array.isArray(vault.diaries?.[key]) ? vault.diaries[key] : []).some(d => d?.weekKey === weekKey)) return empty('already-generated');
  const rollouts = Array.isArray(vault.personas?.[key]?.rollouts) ? vault.personas[key].rollouts : [];
  const weekRollouts = rollouts.filter(r => r && r.isolated !== true && rolloutWeekKey(r) === weekKey);
  if (weekRollouts.length < DIARY_MIN_WEEK_ROLLOUTS) return empty('insufficient-rollouts', { weekRollouts });
  return { shouldRun: true, reason: 'weekly-ready', pid: key, weekKey, weekRollouts };
}

export async function generateBondDiary({
  character = null, pid = '', chatSettings = null, advancedSettings = null, lightModel = '', useLightModel = true,
  fetchImpl = globalThis.fetch, storage = globalThis.localStorage, searchUnified = searchUnifiedMemory, date = new Date(), flush = flushNativeSettings
} = {}) {
  const key = String(pid || personaIdOf(character) || '').trim().slice(0, 100);
  if (!key || inFlightDiary.has(key)) return { ok: false, reason: !key ? 'missing-pid' : 'in-flight' };
  inFlightDiary.add(key);
  const startedAt = Date.now(), dObj = parseLocalDate(date) || new Date(), weekKey = isoWeekKey(dObj);
  try {
    const bucket = loadSoulVault(storage).personas?.[key] || {};
    const dirText = String(bucket.directory?.text || '').trim().slice(0, 900);
    const mainRollouts = (Array.isArray(bucket.rollouts) ? bucket.rollouts : []).filter(r => r && r.isolated !== true);
    const weekMain = mainRollouts.filter(r => rolloutWeekKey(r) === weekKey);
    const picked = (weekMain.length ? weekMain : mainRollouts.slice(-4)).slice(-8);
    let lifeLogsText = '';
    if (typeof searchUnified === 'function') {
      try { lifeLogsText = extractLifeLogs(await searchUnified({ query: '近期生活打卡', personaId: key, scope: 'private', limit: 3 })); }
      catch { lifeLogsText = ''; }
    }
    const hint = String(character?.description || character?.prompt || '').trim().slice(0, 260);
    const rollText = picked.map((r, i) => `${i + 1}. [${r.date || fmtDate(r.createdAt)}] ${r.title || ''}：${r.summary || ''}${r.moments?.length ? `（瞬间：${r.moments.join('；')}）` : ''}`).join('\n');
    const userMsg = `角色名：${character?.name || '伙伴'}${hint ? `\n角色底色参考：${hint}` : ''}\n日期与周期：${fmtDate(dObj)}（${weekKey}）\n\n【主线记忆总目录】\n${dirText || '（暂无总目录）'}\n\n【本周主线卷宗】\n${rollText || '（暂无本周卷宗）'}\n\n【近期生活打卡（life_logs）】\n${lifeLogsText || '（暂无生活打卡记录，请仅依据上方主线记忆与卷宗来写，严禁虚构生活记录）'}`;
    const resolved = resolveBackgroundLightProvider(chatSettings || getSettings(storage), { lightModel, useLightModel, advancedSettings, storage });
    const raw = await requestLlmCompletion({
      settings: resolved.settings, provider: resolved.provider, reasoningEffort: 'disabled', fetchImpl,
      messages: [{ role: 'system', content: DIARY_SYSTEM_PROMPT }, { role: 'user', content: userMsg }],
      body: { stream: false, temperature: 0.7, max_tokens: 700, __qibanDepth0: false, __qibanDiagKind: 'diary', __qibanBackground: true }
    });
    const text = truncateDiaryAtSentence(String(raw || '').replace(/<(?:think|reasoning)>[\s\S]*?<\/(?:think|reasoning)>/gi, '').trim().replace(/^```[a-zA-Z0-9_-]*\s*/i, '').replace(/\s*```$/, '').trim(), MAX_DIARY_CHARS);
    if (!text) return { ok: false, reason: 'empty' };
    const latest = loadSoulVault(storage), prevList = Array.isArray(latest.diaries?.[key]) ? latest.diaries[key] : [];
    const diary = { id: createId('dry'), pid: key, weekKey, date: fmtDate(dObj), text, rolloutIds: picked.map(r => r.id).filter(Boolean), hasLifeLogs: Boolean(lifeLogsText), unread: true, createdAt: dObj.getTime() };
    latest.diaries[key] = [...prevList, diary].slice(-MAX_DIARIES_PER_PERSONA);
    saveSoulVault(latest, storage); flush?.();
    recordDiagEvent({ kind: 'summary', ok: true, model: resolved.model || '', totalMs: Date.now() - startedAt, detail: `羁绊手信 ${weekKey} (${text.length}字${resolved.switched ? ' · 轻量模型' : ''})` });
    return { ok: true, diary, weekKey, hasLifeLogs: diary.hasLifeLogs, modelUsed: resolved.model, lightModelSwitched: resolved.switched };
  } catch (err) {
    recordDiagEvent({ kind: 'summary', ok: false, totalMs: Date.now() - startedAt, error: String(err?.message || err) });
    return { ok: false, reason: 'error', error: String(err?.message || err) };
  } finally { inFlightDiary.delete(key); }
}

export async function maybeRunBondDiary(opts = {}) {
  const key = String(opts.pid || personaIdOf(opts.character) || '').trim();
  const plan = evaluateDiaryTrigger({ pid: key, storage: opts.storage, date: opts.date, inCall: opts.inCall });
  if (!plan.shouldRun) return { ran: false, reason: plan.reason, weekKey: plan.weekKey };
  const res = await generateBondDiary({ ...opts, pid: key });
  return { ran: Boolean(res.ok), ...res };
}

export const listBondDiaries = (pid, storage = globalThis.localStorage) =>
  (pid ? [...(Array.isArray(loadSoulVault(storage).diaries?.[pid]) ? loadSoulVault(storage).diaries[pid] : [])].reverse() : []);

export const countUnreadDiaries = (pid, storage = globalThis.localStorage) =>
  listBondDiaries(pid, storage).filter(d => d?.unread === true).length;

export function markDiaryRead(pid, diaryId, storage = globalThis.localStorage, flush = flushNativeSettings) {
  const vault = loadSoulVault(storage), list = vault.diaries?.[pid];
  if (!pid || !diaryId || !Array.isArray(list) || !list.some(d => d?.id === diaryId && d.unread)) return false;
  vault.diaries[pid] = list.map(d => (d?.id === diaryId ? { ...d, unread: false } : d));
  saveSoulVault(vault, storage); flush?.();
  return true;
}

export function shareDiaryToConversation(store, conversationId, character, diary, storage = globalThis.localStorage, flush = flushNativeSettings) {
  const base = store || loadAppStore(storage), conv = (base.conversations || []).find(c => c.id === conversationId);
  if (!conv || !diary?.text) return null;
  const msg = { id: createId('msg'), role: 'assistant', speakerId: character?.id || 'assistant', speakerName: character?.name || conv.title || '伙伴', text: `【羁绊手信 · ${diary.weekKey || diary.date || ''}】\n${diary.text}`, attachments: [], createdAt: now(), status: 'sent', meta: { qibanDiary: true, diaryId: diary.id || '', weekKey: diary.weekKey || '' } };
  const saved = saveAppStore(appendMessage(base, conv.id, msg), storage); flush?.();
  return { store: saved, message: msg };
}
