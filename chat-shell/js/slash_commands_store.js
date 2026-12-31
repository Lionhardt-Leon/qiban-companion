/* Zero-DOM Wave 5D-1 slash command store (6 built-in office commands + custom CRUD on qiban_slash_commands_v1). */

export const SLASH_COMMANDS_STORAGE_KEY = 'qiban_slash_commands_v1';

export const BUILTIN_SLASH_COMMANDS = Object.freeze([
  Object.freeze({
    id: 'builtin_compare_chart',
    command: '/对比图',
    label: '多维对比交互图',
    hint: '量化对比并输出带滑块/切换控件的 qiban-chart',
    action: 'insert',
    builtin: true,
    prompt: '请对以下主题做多维量化对比分析，并主动输出一个带交互滑块或维度切换控件的 `qiban-chart` 交互图表，同时给出简明结论：'
  }),
  Object.freeze({
    id: 'builtin_verify_kb',
    command: '/查原著',
    label: '检索知识库核对原文',
    hint: '强制先查知识库并引原文核对，禁止凭记忆推断',
    action: 'insert',
    builtin: true,
    prompt: '请务必先调用本地文件夹知识库检索工具（`qiban_kb_search` / `qiban_kb_read_range`）逐段核对原文，明确标注章节来源并摘录关键原文依据，严禁凭记忆推断：'
  }),
  Object.freeze({
    id: 'builtin_to_excel',
    command: '/转Excel',
    label: '结构化导出 Excel',
    hint: '整理结构化表格并生成含公式 .xlsx 自动归档',
    action: 'insert',
    builtin: true,
    prompt: '请将以下内容清洗整理为规范结构化表格（在汇总/合计处使用真实 Excel 公式），并调用 `qiban_generate_document`（`format: "xlsx"`）直接生成 `.xlsx` 文件自动归档至办公文件目录：'
  }),
  Object.freeze({
    id: 'builtin_deep_dive',
    command: '/深度拆解',
    label: '结论→流程图→拆解→清单',
    hint: '按结论、流程图/卡片、深度拆解、可勾选清单一次性写透',
    action: 'insert',
    builtin: true,
    prompt: '请按「一、核心结论 → 二、结构流程图或要点卡片 → 三、分模块深度拆解 → 四、可勾选行动清单」的杂志级结构一次性写透以下问题：'
  }),
  Object.freeze({
    id: 'builtin_ocr_table',
    command: '/识图转表',
    label: '本地 OCR 识图转表',
    hint: 'iOS 唤起 Vision 本地 OCR 识图并一键整理为 Excel',
    action: 'ocr',
    builtin: true,
    prompt: '请根据我发送的图片内容识别文字与表格数据，校对对齐后调用 `qiban_generate_document` 生成含公式 `.xlsx` 文件：'
  }),
  Object.freeze({
    id: 'builtin_add_todo',
    command: '/记待办',
    label: '提取时间与事项落盘',
    hint: '提取截止时间与事项并调用日程提醒工具保存',
    action: 'insert',
    builtin: true,
    prompt: '请从以下内容中提取清晰事项、截止时间与优先级，并直接调用日程提醒工具（`qiban_task_create`）逐条落盘保存：'
  })
]);

export function normalizeCommandToken(raw = '') {
  const clean = String(raw || '').trim().replace(/\s+/g, '');
  if (!clean) return '';
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export function loadCustomSlashCommands(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(SLASH_COMMANDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(item => ({
        id: String(item?.id || '').trim() || `custom_${Math.random().toString(36).slice(2, 8)}`,
        command: normalizeCommandToken(item?.command),
        label: String(item?.label || '').trim().slice(0, 32),
        hint: String(item?.hint || '').trim().slice(0, 80),
        prompt: String(item?.prompt || '').trim().slice(0, 1200),
        action: 'insert',
        builtin: false
      }))
      .filter(item => item.command.length > 1 && item.prompt.length > 0);
  } catch {
    return [];
  }
}

export function loadSlashCommands(storage = globalThis.localStorage) {
  return [...BUILTIN_SLASH_COMMANDS, ...loadCustomSlashCommands(storage)];
}

export function saveCustomSlashCommand(entry = {}, storage = globalThis.localStorage) {
  const command = normalizeCommandToken(entry.command);
  const prompt = String(entry.prompt || '').trim().slice(0, 1200);
  if (command.length < 2 || command.length > 24) {
    throw new Error('快捷指令名需为 1–23 个字符（例如 /周报）。');
  }
  if (!prompt) {
    throw new Error('请填写该快捷指令展开的提示词内容。');
  }
  const lower = command.toLowerCase();
  if (BUILTIN_SLASH_COMMANDS.some(b => b.command.toLowerCase() === lower)) {
    throw new Error(`「${command}」为系统内置指令，请使用其他自定义名称。`);
  }

  const list = loadCustomSlashCommands(storage);
  const existingId = String(entry.id || '').trim();
  const conflict = list.find(c => c.command.toLowerCase() === lower && c.id !== existingId);
  if (conflict) {
    throw new Error(`已存在同名自定义指令「${command}」。`);
  }

  const record = {
    id: existingId || `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    command,
    label: String(entry.label || command.slice(1)).trim().slice(0, 32) || command.slice(1),
    hint: String(entry.hint || prompt.slice(0, 36)).trim().slice(0, 80),
    prompt,
    action: 'insert',
    builtin: false
  };
  const next = existingId && list.some(c => c.id === existingId)
    ? list.map(c => (c.id === existingId ? record : c))
    : [...list, record];
  try {
    storage?.setItem?.(SLASH_COMMANDS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    throw new Error('保存自定义快捷指令失败（本机存储不可用）。');
  }
  return record;
}

export function deleteCustomSlashCommand(id = '', storage = globalThis.localStorage) {
  const cleanId = String(id || '').trim();
  if (!cleanId || BUILTIN_SLASH_COMMANDS.some(b => b.id === cleanId)) {
    return false;
  }
  const list = loadCustomSlashCommands(storage);
  const next = list.filter(c => c.id !== cleanId);
  if (next.length === list.length) return false;
  try {
    storage?.setItem?.(SLASH_COMMANDS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return true;
}

export function filterSlashCommands(commands = [], rawQuery = '') {
  const q = String(rawQuery || '').trim().replace(/^\/+/, '').toLowerCase();
  if (!q) return [...commands];
  return commands.filter(item =>
    String(item.command || '').toLowerCase().includes(q)
    || String(item.label || '').toLowerCase().includes(q)
    || String(item.hint || '').toLowerCase().includes(q)
  );
}

export function extractSlashQueryAtCursor(text = '', cursorPos = null) {
  const val = String(text || '');
  const pos = Number.isInteger(cursorPos) ? Math.max(0, Math.min(val.length, cursorPos)) : val.length;
  const before = val.slice(0, pos);
  const m = /(^|[\s\n])(\/[^\s/]{0,24})$/.exec(before);
  if (!m) return null;
  const token = m[2];
  return {
    start: pos - token.length,
    end: pos,
    query: token.slice(1)
  };
}
