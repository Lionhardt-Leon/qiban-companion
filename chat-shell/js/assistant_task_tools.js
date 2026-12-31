/* LLM function-calling tools & natural Chinese/ISO due-date parser for Assistant Tasks (zero DOM). */

import {
  createAssistantTask,
  formatTaskDueLabel,
  listAssistantTasks,
  updateAssistantTask
} from './assistant_task_client.js';

export const TASK_CREATE_TOOL = 'qiban_task_create';
export const TASK_LIST_TOOL = 'qiban_task_list';
export const TASK_UPDATE_TOOL = 'qiban_task_update';

export const ASSISTANT_TASK_STATIC_PROTOCOL = Object.freeze(
  '【本地计划、备忘与系统定时提醒规范】\n'
  + '1. 当用户提出安排提醒、周期计划、待办或备忘（如「明天上午9点提醒我…」「每周五下午5点…」「帮我记一下…」），直接调用 qiban_task_create 落地到本机日程与定时通知，绝不口头假装已设好。\n'
  + '2. 用户询问「我有哪些待办/提醒」「今天有什么计划」时调用 qiban_task_list；要求勾选完成、修改时间或标题时先查清 ID 再调用 qiban_task_update。\n'
  + '3. 除非用户明确要求「同步到系统日历/提醒事项」，否则不要将 syncToCalendar 设为 true。'
);

const WEEKDAY_MAP = Object.freeze({
  '日': 0, '天': 0, '七': 0, '一': 1, '1': 1, '二': 2, '2': 2,
  '三': 3, '3': 3, '四': 4, '4': 4, '五': 5, '5': 5, '六': 6, '6': 6
});
const CN_NUM = Object.freeze({
  '零': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5,
  '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '十一': 11, '十二': 12
});
const DAY_OFFSETS = Object.freeze({
  '今天': 0, '今日': 0, '今晚': 0, '每天': 0, '每日': 0,
  '明天': 1, '明日': 1, '明早': 1, '后天': 2, '大后天': 3
});

function parseCnOrDigitInt(raw) {
  const s = String(raw || '').trim();
  if (!s) return NaN;
  if (/^\d+$/.test(s)) return Number(s);
  if (Object.prototype.hasOwnProperty.call(CN_NUM, s)) return CN_NUM[s];
  if (s.startsWith('十') && s.length === 2 && CN_NUM[s[1]] !== undefined) return 10 + CN_NUM[s[1]];
  if (s.length === 2 && s[1] === '十' && CN_NUM[s[0]] !== undefined) return CN_NUM[s[0]] * 10;
  return NaN;
}

function parseClockTime(text, defaultHour = 9, defaultMin = 0) {
  const s = String(text || '');
  const hasPm = /(?:下午|晚上|今晚|傍晚|晚间|午后|pm)/i.test(s);
  const hasAm = /(?:上午|早上|明早|清晨|凌晨|早间|am)/i.test(s);
  const hasNoon = /中午/.test(s);
  let hour = defaultHour;
  let minute = defaultMin;
  let matched = false;
  const colon = s.match(/(\d{1,2})\s*[:：]\s*(\d{1,2})(?:\s*[:：]\s*(\d{1,2}))?/);
  if (colon) {
    hour = Number(colon[1]);
    minute = Number(colon[2]);
    matched = true;
  } else {
    const cn = s.match(/(\d{1,2}|十一|十二|十|[一二两三四五六七八九])\s*[点时](?:\s*(半|一刻|三刻|\d{1,2}\s*分?))?/);
    if (cn) {
      hour = parseCnOrDigitInt(cn[1]);
      const tail = cn[2] || '';
      minute = tail === '半' ? 30 : (tail === '一刻' ? 15 : (tail === '三刻' ? 45 : (Number(tail.replace(/分/, '')) || 0)));
      matched = Number.isFinite(hour);
    }
  }
  if (!matched) return { hour: defaultHour, minute: defaultMin };
  if (hasPm && hour >= 1 && hour <= 11) hour += 12;
  else if (hasNoon && hour >= 1 && hour <= 5) hour += 12;
  else if (hasAm && hour === 12) hour = 0;
  return (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) ? { hour, minute } : null;
}

function inferRepeatRuleFromText(raw) {
  const s = String(raw || '').trim();
  if (/^(?:每天|每日)/.test(s)) return 'daily';
  if (/^(?:每周|每星期|每礼拜)/.test(s)) return 'weekly';
  return /^每月/.test(s) ? 'monthly' : '';
}

function parseRelativeOffsetMs(text, nowMs) {
  if (/^半\s*小时后?$/.test(text)) return nowMs + 30 * 60_000;
  if (/^一刻钟后?$/.test(text)) return nowMs + 15 * 60_000;
  const en = text.match(/^\+?\s*(\d+(?:\.\d+)?)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)$/i);
  if (en) {
    const u = en[2].toLowerCase();
    const mult = u.startsWith('d') ? 86_400_000 : (u.startsWith('h') ? 3_600_000 : 60_000);
    return Math.round(nowMs + Number(en[1]) * mult);
  }
  const cn = text.match(/^(\d+(?:\.\d+)?)\s*(?:个)?(分钟|分|小时|天|日)后$/);
  if (cn) {
    const u = cn[2];
    const mult = (u === '天' || u === '日') ? 86_400_000 : (u === '小时' ? 3_600_000 : 60_000);
    return Math.round(nowMs + Number(cn[1]) * mult);
  }
  return null;
}

export function parseDueInputToMs(raw, nowDate = new Date()) {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw < 1e11 ? raw * 1000 : raw) : null;
  }
  const text = String(raw).trim();
  if (!text || /^(?:none|null|无|未定)$/i.test(text)) return null;
  if (/^\d{10,13}$/.test(text)) return text.length <= 10 ? Number(text) * 1000 : Number(text);

  const rel = parseRelativeOffsetMs(text, nowMs);
  if (rel !== null) return rel;

  const dayRel = text.match(/^(今天|今日|今晚|明天|明日|明早|后天|大后天|每天|每日)(.*)$/);
  if (dayRel) {
    const kw = dayRel[1];
    const clock = parseClockTime(dayRel[2], kw === '今晚' ? 19 : (kw === '明早' ? 8 : 9), 0);
    if (!clock) return null;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAY_OFFSETS[kw], clock.hour, clock.minute, 0, 0);
    if ((kw === '每天' || kw === '每日') && d.getTime() <= nowMs) d.setDate(d.getDate() + 1);
    return d.getTime();
  }

  const wdMatch = text.match(/^(每|下|本|这)?(?:周|星期|礼拜)([日天七一二三四五六1-6])(.*)$/);
  if (wdMatch) {
    const scope = wdMatch[1] || '';
    const targetDow = WEEKDAY_MAP[wdMatch[2]];
    const clock = parseClockTime(wdMatch[3], 9, 0);
    if (targetDow === undefined || !clock) return null;
    const curDow = now.getDay();
    let delta = (targetDow - curDow + 7) % 7;
    if (scope === '下') {
      delta = (((1 - curDow + 7) % 7) || 7) + ((targetDow + 6) % 7);
    }
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta, clock.hour, clock.minute, 0, 0);
    if (scope !== '下' && d.getTime() <= nowMs) d.setDate(d.getDate() + 7);
    return d.getTime();
  }

  const monthMatch = text.match(/^每月\s*(\d{1,2})\s*[日号]?(.*)$/);
  if (monthMatch) {
    const dayNum = Number(monthMatch[1]);
    const clock = parseClockTime(monthMatch[2], 9, 0);
    if (!clock || dayNum < 1 || dayNum > 31) return null;
    const clamp = (y, m) => Math.min(dayNum, new Date(y, m + 1, 0).getDate());
    let m = now.getMonth();
    let d = new Date(now.getFullYear(), m, clamp(now.getFullYear(), m), clock.hour, clock.minute, 0, 0);
    if (d.getTime() <= nowMs) {
      m += 1;
      d = new Date(now.getFullYear(), m, clamp(now.getFullYear(), m), clock.hour, clock.minute, 0, 0);
    }
    return d.getTime();
  }

  const ymd = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (ymd) {
    const d = new Date(
      Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]),
      ymd[4] !== undefined ? Number(ymd[4]) : 9,
      ymd[5] !== undefined ? Number(ymd[5]) : 0,
      ymd[6] !== undefined ? Number(ymd[6]) : 0, 0
    );
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const parsed = Date.parse(text);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

const KIND_ENUM = ['reminder', 'plan', 'memo'];
const REPEAT_ENUM = ['none', 'daily', 'weekly', 'monthly'];
const fnDef = (name, description, properties, required = []) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: {
      type: 'object',
      properties,
      ...(required.length ? { required } : {}),
      additionalProperties: false
    }
  }
});

const TOOL_DEFS = Object.freeze({
  create: fnDef(TASK_CREATE_TOOL, '创建本地计划、定时提醒或备忘录，并在移动端安排系统定时通知。', {
    title: { type: 'string', description: '任务/提醒标题（必填）' },
    notes: { type: 'string', description: '补充说明（可选）' },
    kind: { type: 'string', enum: KIND_ENUM, description: 'reminder / plan / memo' },
    dueAt: { type: 'string', description: '到期时间：ISO、YYYY-MM-DD HH:mm、明天 09:00、每周五 17:00、+30m' },
    dueAtMs: { type: 'integer', description: '可选毫秒时间戳' },
    repeatRule: { type: 'string', enum: REPEAT_ENUM },
    syncToCalendar: { type: 'boolean', description: '仅用户明确要求写入系统日历/提醒事项时设为 true' }
  }, ['title']),
  list: fnDef(TASK_LIST_TOOL, '查询用户已创建的本地计划、定时提醒与备忘列表。', {
    status: { type: 'string', enum: ['all', 'pending', 'done'] },
    kind: { type: 'string', enum: ['all', ...KIND_ENUM] },
    currentSessionOnly: { type: 'boolean' }
  }),
  update: fnDef(TASK_UPDATE_TOOL, '更新已有任务状态、标题、备注、截止时间或重复规则。', {
    id: { type: 'string', description: '任务 ID（必填）' },
    title: { type: 'string' },
    notes: { type: 'string' },
    kind: { type: 'string', enum: KIND_ENUM },
    dueAt: { type: 'string' },
    dueAtMs: { type: 'integer' },
    clearDueAt: { type: 'boolean' },
    repeatRule: { type: 'string', enum: REPEAT_ENUM },
    status: { type: 'string', enum: ['pending', 'done'] },
    syncToCalendar: { type: 'boolean' }
  }, ['id'])
});

export function buildAssistantTaskTools({
  conversation = null,
  storage = globalThis.localStorage,
  fetchImpl = globalThis.fetch,
  enabled = null
} = {}) {
  if (enabled === false) return [];
  if (enabled === null && conversation && (conversation.type === 'group' || conversation.mode === 'rpg')) return [];
  const sessionId = String(conversation?.qibanSessionId || conversation?.id || '').trim();
  const baseOpts = { storage, fetchImpl };
  const makeTool = (name, definition, handler) => Object.freeze({
    name,
    serverName: '计划提醒',
    toolName: name,
    allowAssistant: true,
    maxSteps: 4,
    definition,
    handler
  });

  return [
    makeTool(TASK_CREATE_TOOL, TOOL_DEFS.create, async (args = {}, ctx = {}) => {
      const dueAtMs = args.dueAtMs !== undefined ? parseDueInputToMs(args.dueAtMs) : parseDueInputToMs(args.dueAt);
      const repeatRule = args.repeatRule || inferRepeatRuleFromText(args.dueAt) || 'none';
      const res = await createAssistantTask({
        title: args.title,
        notes: args.notes || '',
        kind: args.kind,
        dueAtMs,
        repeatRule,
        sessionId,
        syncToCalendar: Boolean(args.syncToCalendar)
      }, { ...baseOpts, signal: ctx?.signal });
      const dueStr = formatTaskDueLabel(res.task.dueAtMs, res.task.repeatRule);
      const extra = res.permissionNote ? `（${res.permissionNote}）` : '';
      return {
        text: `已创建任务 [${res.task.id}]「${res.task.title}」 · ${dueStr} · 系统提醒：${res.notificationScheduled ? '已安排' : '仅清单保存'}${extra}`,
        isError: false,
        taskCard: res.task
      };
    }),
    makeTool(TASK_LIST_TOOL, TOOL_DEFS.list, async (args = {}, ctx = {}) => {
      const res = await listAssistantTasks({
        status: args.status || 'all',
        kind: args.kind || 'all',
        sessionId: args.currentSessionOnly ? sessionId : ''
      }, { ...baseOpts, signal: ctx?.signal });
      if (!res.tasks.length) return { text: '当前清单为空，没有符合条件的计划或提醒。', isError: false };
      const lines = res.tasks.slice(0, 30).map((t, idx) => {
        const mark = t.status === 'done' ? '✓' : (t.overdue ? '!' : '○');
        return `${idx + 1}. [${mark}] (${t.id}) ${t.title} · ${t.kind} · ${formatTaskDueLabel(t.dueAtMs, t.repeatRule)}${t.overdue ? ' [已逾期]' : ''}`;
      });
      return { text: `共 ${res.tasks.length} 条任务（逾期 ${res.overdueCount} 条）：\n${lines.join('\n')}`, isError: false };
    }),
    makeTool(TASK_UPDATE_TOOL, TOOL_DEFS.update, async (args = {}, ctx = {}) => {
      const patch = { id: args.id, domain: 'office' };
      for (const k of ['title', 'notes', 'kind', 'repeatRule', 'status']) {
        if (args[k] !== undefined) patch[k] = args[k];
      }
      if (args.clearDueAt) patch.clearDueAt = true;
      else if (args.dueAtMs !== undefined) patch.dueAtMs = parseDueInputToMs(args.dueAtMs);
      else if (args.dueAt !== undefined) patch.dueAtMs = parseDueInputToMs(args.dueAt);
      if (args.syncToCalendar !== undefined) patch.syncToCalendar = Boolean(args.syncToCalendar);
      const res = await updateAssistantTask(patch, { ...baseOpts, signal: ctx?.signal });
      return {
        text: `已更新任务 [${res.task.id}]「${res.task.title}」 · 状态：${res.task.status} · ${formatTaskDueLabel(res.task.dueAtMs, res.task.repeatRule)}`,
        isError: false,
        taskCard: res.task
      };
    })
  ];
}
