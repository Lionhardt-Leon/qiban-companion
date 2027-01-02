/* Native + localStorage fallback client for Assistant Tasks, Reminders & Memos (zero DOM). */

export const ASSISTANT_TASKS_STORAGE_KEY = 'fritia_qiban_assistant_tasks_v1';

const VALID_KINDS = new Set(['reminder', 'plan', 'memo']);
const VALID_REPEATS = new Set(['none', 'daily', 'weekly', 'monthly']);
const VALID_STATUSES = new Set(['pending', 'done']);
const VALID_DOMAINS = new Set(['office', 'companion']);
const REPEAT_LABELS = Object.freeze({ none: '', daily: '每天', weekly: '每周', monthly: '每月' });
const listeners = new Set();

export function isNativeAssistantTasksAvailable() {
  const native = globalThis.window?.QibanNative;
  const caps = globalThis.window?.QibanProfile?.capabilities;
  return Boolean(native?.available && caps?.assistantTasks === true);
}

export function onAssistantTasksChanged(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function emitChanged(detail) {
  for (const fn of [...listeners]) {
    try { fn(detail); } catch {}
  }
}

const normIn = (raw, set, fb) => {
  const s = String(raw || '').trim().toLowerCase();
  return set.has(s) ? s : fb;
};
const normStrictDomain = raw => {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'office';
  if (!VALID_DOMAINS.has(s)) throw new Error('任务域参数无效');
  return s;
};

function normalizeDueMs(raw) {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function normalizeTaskRecord(raw, fallbackNow = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const title = String(raw.title || '').trim().slice(0, 200);
  if (!id || !title) return null;
  const dueAtMs = normalizeDueMs(raw.dueAtMs);
  const createdAtMs = normalizeDueMs(raw.createdAtMs) || fallbackNow;
  const updatedAtMs = normalizeDueMs(raw.updatedAtMs) || createdAtMs;
  const status = normIn(raw.status, VALID_STATUSES, 'pending');
  const osEventId = String(raw.osEventId || '').trim().slice(0, 240);
  return {
    id, title, notes: String(raw.notes || '').trim().slice(0, 2000),
    kind: normIn(raw.kind, VALID_KINDS, dueAtMs !== null ? 'reminder' : 'memo'),
    dueAtMs, repeatRule: normIn(raw.repeatRule, VALID_REPEATS, 'none'), status,
    domain: normIn(raw.domain, VALID_DOMAINS, 'office'),
    characterId: String(raw.characterId || '').trim().slice(0, 120),
    characterName: String(raw.characterName || '').trim().slice(0, 80),
    sessionId: String(raw.sessionId || '').trim().slice(0, 160), osEventId,
    calendarSynced: Boolean(raw.calendarSynced || osEventId), createdAtMs, updatedAtMs,
    overdue: status === 'pending' && dueAtMs !== null && dueAtMs < fallbackNow
  };
}

function sortTasks(list) {
  return [...list].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
    if (a.status === 'pending') {
      if (a.dueAtMs !== null && b.dueAtMs !== null && a.dueAtMs !== b.dueAtMs) return a.dueAtMs - b.dueAtMs;
      if (a.dueAtMs !== null && b.dueAtMs === null) return -1;
      if (a.dueAtMs === null && b.dueAtMs !== null) return 1;
    }
    if (b.updatedAtMs !== a.updatedAtMs) return b.updatedAtMs - a.updatedAtMs;
    return a.id.localeCompare(b.id);
  });
}

function readLocalTasks(storage = globalThis.localStorage, nowMs = Date.now()) {
  try {
    const raw = storage?.getItem?.(ASSISTANT_TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.tasks) ? parsed.tasks : []);
    return arr.map(it => normalizeTaskRecord(it, nowMs)).filter(Boolean);
  } catch {
    return [];
  }
}

function writeLocalTasks(tasks, storage = globalThis.localStorage) {
  const sorted = sortTasks(tasks);
  storage?.setItem?.(ASSISTANT_TASKS_STORAGE_KEY, JSON.stringify({ version: 1, tasks: sorted }));
  return sorted;
}

function shouldUseNative(opts = {}) {
  if (opts.forceLocal === true) return false;
  return typeof opts.useNative === 'boolean' ? opts.useNative : isNativeAssistantTasksAvailable();
}

async function postTaskApi(path, payload, { fetchImpl = globalThis.fetch, signal = null } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch 不可用，无法访问原生提醒接口');
  const resp = await fetchImpl(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
    signal
  });
  let data = null;
  try { data = await resp.json(); } catch {}
  if (!resp.ok || !data || data.ok === false) {
    throw new Error(data?.error || `任务接口请求失败 (HTTP ${resp.status})`);
  }
  return data;
}

function wrapNativeWrite(data, action, nowMs) {
  const task = normalizeTaskRecord(data.task, nowMs);
  emitChanged({ action, task });
  return {
    ok: true,
    task,
    notificationScheduled: Boolean(data.notificationScheduled),
    calendarSynced: Boolean(data.calendarSynced),
    ...(data.permissionNote ? { permissionNote: String(data.permissionNote) } : {})
  };
}

export async function listAssistantTasks(filter = {}, opts = {}) {
  const nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
  const rawDomain = String(filter?.domain || 'office').trim().toLowerCase();
  const cleanFilter = {
    status: String(filter?.status || 'all').trim().toLowerCase() || 'all',
    kind: String(filter?.kind || 'all').trim().toLowerCase() || 'all',
    sessionId: String(filter?.sessionId || '').trim(),
    domain: rawDomain === 'all' ? 'all' : normIn(rawDomain, VALID_DOMAINS, 'office'),
    characterId: String(filter?.characterId || '').trim()
  };
  if (shouldUseNative(opts)) {
    const data = await postTaskApi('api/assistant-tasks/list', cleanFilter, opts);
    const tasks = Array.isArray(data.tasks) ? data.tasks.map(t => normalizeTaskRecord(t, nowMs)).filter(Boolean) : [];
    const overdueCount = Number.isFinite(Number(data.overdueCount))
      ? Number(data.overdueCount)
      : tasks.filter(t => t.overdue).length;
    return { ok: true, tasks: sortTasks(tasks), overdueCount };
  }
  const scoped = readLocalTasks(opts.storage, nowMs).filter(t => (
    (cleanFilter.domain === 'all' || t.domain === cleanFilter.domain)
    && (cleanFilter.kind === 'all' || t.kind === cleanFilter.kind)
    && (!cleanFilter.sessionId || t.sessionId === cleanFilter.sessionId)
    && (!cleanFilter.characterId || t.characterId === cleanFilter.characterId)
  ));
  const overdueCount = scoped.filter(t => t.status === 'pending' && t.dueAtMs !== null && t.dueAtMs < nowMs).length;
  const filtered = scoped.filter(t => (
    cleanFilter.status === 'pending' ? t.status === 'pending'
      : (cleanFilter.status === 'done' ? t.status === 'done' : true)
  ));
  return { ok: true, tasks: sortTasks(filtered), overdueCount };
}

export async function createAssistantTask(input = {}, opts = {}) {
  const nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
  const title = String(input?.title || '').trim().slice(0, 200);
  if (!title) throw new Error('任务标题不能为空');
  const dueAtMs = normalizeDueMs(input?.dueAtMs);
  const payload = {
    title,
    notes: String(input?.notes || '').trim().slice(0, 2000),
    kind: normIn(input?.kind, VALID_KINDS, dueAtMs !== null ? 'reminder' : 'memo'),
    dueAtMs,
    repeatRule: normIn(input?.repeatRule, VALID_REPEATS, 'none'),
    domain: normStrictDomain(input?.domain),
    characterId: String(input?.characterId || '').trim().slice(0, 120),
    characterName: String(input?.characterName || '').trim().slice(0, 80),
    sessionId: String(input?.sessionId || '').trim().slice(0, 160),
    syncToCalendar: Boolean(input?.syncToCalendar)
  };
  if (shouldUseNative(opts)) {
    return wrapNativeWrite(await postTaskApi('api/assistant-tasks/create', payload, opts), 'create', nowMs);
  }
  const task = normalizeTaskRecord({
    id: `task_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
    ...payload,
    status: 'pending',
    osEventId: '',
    calendarSynced: false,
    createdAtMs: nowMs,
    updatedAtMs: nowMs
  }, nowMs);
  writeLocalTasks([...readLocalTasks(opts.storage, nowMs), task], opts.storage);
  emitChanged({ action: 'create', task });
  return {
    ok: true,
    task,
    notificationScheduled: false,
    calendarSynced: false,
    permissionNote: '当前为网页离线模式，任务已保存在本地清单。'
  };
}

export async function updateAssistantTask(patch = {}, opts = {}) {
  const nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
  const id = String(patch?.id || '').trim();
  if (!id) throw new Error('缺少任务 ID');
  const expectedDomain = normStrictDomain(patch?.domain);
  if (shouldUseNative(opts)) {
    return wrapNativeWrite(await postTaskApi('api/assistant-tasks/update', { ...patch, id, domain: expectedDomain }, opts), 'update', nowMs);
  }
  const list = readLocalTasks(opts.storage, nowMs);
  const idx = list.findIndex(t => t.id === id);
  if (idx < 0) throw new Error('未找到对应任务');
  const cur = list[idx];
  if (cur.domain !== expectedDomain) throw new Error('任务所属域不匹配');
  const nextTitle = patch.title !== undefined ? String(patch.title || '').trim().slice(0, 200) : cur.title;
  if (!nextTitle) throw new Error('任务标题不能为空');
  const clearDue = patch.clearDueAt === true || patch.dueAtMs === null;
  const nextDue = clearDue ? null : (patch.dueAtMs !== undefined ? normalizeDueMs(patch.dueAtMs) : cur.dueAtMs);
  const updated = normalizeTaskRecord({
    ...cur,
    title: nextTitle,
    notes: patch.notes !== undefined ? String(patch.notes || '').trim().slice(0, 2000) : cur.notes,
    kind: patch.kind !== undefined ? normIn(patch.kind, VALID_KINDS, nextDue !== null ? 'reminder' : 'memo') : cur.kind,
    dueAtMs: nextDue,
    repeatRule: patch.repeatRule !== undefined ? normIn(patch.repeatRule, VALID_REPEATS, 'none') : cur.repeatRule,
    status: patch.status !== undefined ? normIn(patch.status, VALID_STATUSES, 'pending') : cur.status,
    updatedAtMs: nowMs
  }, nowMs);
  list[idx] = updated;
  writeLocalTasks(list, opts.storage);
  emitChanged({ action: 'update', task: updated });
  return { ok: true, task: updated, notificationScheduled: false, calendarSynced: updated.calendarSynced };
}

export async function deleteAssistantTask(id, opts = {}) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('缺少任务 ID');
  const expectedDomain = normStrictDomain(opts?.domain);
  if (shouldUseNative(opts)) {
    const data = await postTaskApi('api/assistant-tasks/delete', { id: cleanId, domain: expectedDomain }, opts);
    emitChanged({ action: 'delete', id: cleanId });
    return { ok: true, deleted: Boolean(data.deleted), id: cleanId };
  }
  const list = readLocalTasks(opts.storage);
  const next = list.filter(t => !(t.id === cleanId && t.domain === expectedDomain));
  const deleted = next.length !== list.length;
  if (deleted) writeLocalTasks(next, opts.storage);
  emitChanged({ action: 'delete', id: cleanId });
  return { ok: true, deleted, id: cleanId };
}

export async function syncAssistantTaskCalendar(id, target = 'reminder', opts = {}) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('缺少任务 ID');
  const domain = normStrictDomain(opts?.domain);
  if (domain === 'companion') {
    return { ok: true, synced: false, osEventId: '', reason: '伴侣轻提醒仅保存在应用内，不支持同步至系统办公日历。' };
  }
  if (shouldUseNative(opts)) {
    const data = await postTaskApi('api/assistant-tasks/sync-calendar', { id: cleanId, target: target === 'event' ? 'event' : 'reminder', domain }, opts);
    const task = data.task ? normalizeTaskRecord(data.task) : null;
    if (data.synced) emitChanged({ action: 'sync', id: cleanId, task });
    return {
      ok: true, synced: Boolean(data.synced), osEventId: String(data.osEventId || ''),
      ...(data.reason ? { reason: String(data.reason) } : {}), ...(task ? { task } : {})
    };
  }
  return { ok: true, synced: false, osEventId: '', reason: '当前为网页模式，需在原生 App 中写入系统日历或提醒事项。' };
}

export function formatTaskDueLabel(dueAtMs, repeatRule = 'none', nowMs = Date.now()) {
  const rep = REPEAT_LABELS[normIn(repeatRule, VALID_REPEATS, 'none')] || '';
  const due = normalizeDueMs(dueAtMs);
  if (due === null) return rep ? `周期：${rep}` : '无截止时间';
  const d = new Date(due);
  const now = new Date(nowMs);
  const pad = n => String(n).padStart(2, '0');
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dayStart = dt => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round((dayStart(d) - dayStart(now)) / 86_400_000);
  const named = { 0: '今天', 1: '明天', 2: '后天', '-1': '昨天' }[diffDays];
  const dayLabel = named || (d.getFullYear() === now.getFullYear()
    ? `${d.getMonth() + 1}月${d.getDate()}日`
    : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`);
  return rep ? `${dayLabel} ${hm} · ${rep}` : `${dayLabel} ${hm}`;
}
