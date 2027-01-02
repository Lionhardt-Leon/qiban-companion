/* Pure zero-DOM local tool qiban_generate_document for .docx / .xlsx / .zip / .txt / .md + silent auto-archive. */

import { buildDocumentArtifact, parseDocFilePayload } from './doc_card_renderer.js';
import { formatByteSize } from './doc_zip_builder.js';
import { saveOfficeFile } from './office_files_client.js';

export const DOC_GENERATE_TOOL = 'qiban_generate_document';

export const DOC_STATIC_PROTOCOL = Object.freeze(
  '【真实 Word / Excel / ZIP / TXT 文件交付规范】\n'
  + '仅当用户明确要求导出、制作、打包或下载 Word（.docx）、Excel（.xlsx）、ZIP 压缩包（.zip）或 TXT/Markdown（.txt/.md）文件时调用（页内图表/流程图仍用 ```qiban-chart 或 ```qiban-widget）：\n'
  + '1. 优先调用本地零延迟工具 qiban_generate_document 生成规范文件并自动归档至「办公文件目录」；\n'
  + '2. Excel 汇总/占比/平均行务必使用标准 Excel 公式（如 "=SUM(B2:B10)"），多文件打包用 format:"zip" 与 files:[{name,content}]；\n'
  + '3. 将工具返回的 ```qiban-file 代码块原样输出在最终回复中，前端将即时渲染可预览与一键发送的真实文件卡片。'
);

const DOC_GENERATE_DEF = Object.freeze({
  type: 'function',
  function: Object.freeze({
    name: DOC_GENERATE_TOOL,
    description: '本地零延迟校验并生成 Word (.docx)、含公式 Excel (.xlsx)、多文件压缩包 (.zip) 或纯文本/Markdown (.txt/.md)，自动归档至办公文件目录并返回标准 qiban-file/1 代码块。',
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze({
        format: Object.freeze({
          type: 'string',
          enum: Object.freeze(['docx', 'xlsx', 'zip', 'txt', 'md']),
          description: '目标格式：docx（Word）、xlsx（Excel）、zip（多文件打包）、txt（纯文本）或 md（Markdown）'
        }),
        filename: Object.freeze({
          type: 'string',
          description: '建议文件名，如「Q3复盘报告.docx」「预算表.xlsx」「交付包.zip」「备忘录.txt」'
        }),
        title: Object.freeze({ type: 'string', description: '文件标题' }),
        summary: Object.freeze({ type: 'string', description: '可选结构摘要（留空自动计算）' }),
        doc: Object.freeze({
          type: 'object',
          description: 'format 为 docx 时的文档对象，支持 title/subtitle/blocks 或 sections',
          properties: Object.freeze({
            title: Object.freeze({ type: 'string' }),
            subtitle: Object.freeze({ type: 'string' }),
            blocks: Object.freeze({ type: 'array', items: Object.freeze({ type: 'object' }) }),
            sections: Object.freeze({ type: 'array', items: Object.freeze({ type: 'object' }) })
          })
        }),
        sheets: Object.freeze({
          type: 'array',
          description: 'format 为 xlsx 时的 1~16 个工作表（含 name、headers、rows，支持 "=SUM(...)" 公式）',
          items: Object.freeze({
            type: 'object',
            properties: Object.freeze({
              name: Object.freeze({ type: 'string' }),
              headers: Object.freeze({ type: 'array', items: Object.freeze({ type: 'string' }) }),
              rows: Object.freeze({ type: 'array', items: Object.freeze({ type: 'array' }) })
            })
          })
        }),
        content: Object.freeze({
          type: 'string',
          description: 'format 为 txt 或 md 时的正文文本内容'
        }),
        files: Object.freeze({
          type: 'array',
          description: 'format 为 zip 时的打包文件清单（每项含 name 与 content）',
          items: Object.freeze({
            type: 'object',
            properties: Object.freeze({
              name: Object.freeze({ type: 'string' }),
              content: Object.freeze({ type: 'string' })
            }),
            required: Object.freeze(['name', 'content'])
          })
        })
      }),
      required: Object.freeze(['format']),
      additionalProperties: true
    })
  })
});

export function isDocToolCapable() {
  return typeof TextEncoder === 'function' && typeof Uint8Array === 'function';
}

function toFencePayload(spec, artifact) {
  const base = {
    schema: 'qiban-file/1',
    format: spec.format,
    filename: artifact.filename,
    title: spec.title,
    summary: artifact.summary
  };
  if (spec.format === 'docx') {
    return { ...base, doc: { title: spec.doc.title, subtitle: spec.doc.subtitle, blocks: spec.doc.blocks } };
  }
  if (spec.format === 'xlsx') {
    return {
      ...base,
      sheets: spec.sheets.map(sh => ({
        name: sh.name,
        headers: sh.headers,
        rows: sh.rows.map(row => row.map(cell => {
          if (cell.type === 'formula') return cell.display;
          if (cell.type === 'date') return cell.iso;
          if (cell.type === 'empty') return '';
          return cell.value;
        }))
      }))
    };
  }
  if (spec.format === 'zip') {
    return { ...base, files: spec.files.map(f => ({ name: f.name, content: f.content })) };
  }
  return { ...base, content: spec.content };
}

function buildArchivePayload(artifact, conversation, messageId) {
  return {
    fileName: artifact.filename,
    base64: artifact.base64,
    mimeType: artifact.mimeType,
    conversationId: String(conversation?.id || ''),
    conversationTitle: String(conversation?.title || ''),
    messageId: String(messageId || ''),
    source: 'docgen',
    summary: artifact.summary
  };
}

function formatToolSuccess(spec, artifact, archiveNote) {
  const fencePayload = toFencePayload(spec, artifact);
  const lines = [
    `已本地校验并生成真实 ${spec.format.toUpperCase()} 文件：${artifact.filename}（${archiveNote}）`,
    `结构摘要：${artifact.summary} · 体积：${formatByteSize(artifact.bytes.length)}（${artifact.bytes.length} 字节）`,
    '请在最终回复中原样包含以下 ```qiban-file 代码块（前端将渲染预览与一键发送/保存卡片），再附 1–2 句简短说明：',
    '```qiban-file',
    JSON.stringify(fencePayload),
    '```'
  ];
  return { isError: false, text: lines.join('\n') };
}

function formatArchiveResult(res) {
  if (!res || res.ok === false) {
    return `自动归档失败：${String(res?.error || '未返回成功确认')}`;
  }
  return '已自动归档至「办公文件目录」';
}

function triggerSyncArchive(artifact, { conversation = null, messageId = '', archiveFile = saveOfficeFile } = {}) {
  if (typeof archiveFile !== 'function') return '未启用自动归档';
  try {
    const out = archiveFile(buildArchivePayload(artifact, conversation, messageId));
    if (out && typeof out.then === 'function') {
      void out.catch(() => {});
      return '正在后台归档至「办公文件目录」';
    }
    return formatArchiveResult(out);
  } catch (err) {
    return `自动归档失败：${err?.message || '未知错误'}`;
  }
}

async function awaitArchiveResult(artifact, { conversation = null, messageId = '', archiveFile = saveOfficeFile } = {}) {
  if (typeof archiveFile !== 'function') return '未启用自动归档';
  try {
    const res = await archiveFile(buildArchivePayload(artifact, conversation, messageId));
    return formatArchiveResult(res);
  } catch (err) {
    return `自动归档失败：${err?.message || '未知错误'}`;
  }
}

export function runGenerateDocumentTool(args = {}, ctx = {}) {
  const parsed = parseDocFilePayload(args);
  if (!parsed.ok) {
    return {
      isError: true,
      text: `文档生成校验失败：${parsed.error}。请补充有效的 format（docx/xlsx/zip/txt/md）及对应内容后重试。`
    };
  }
  try {
    const artifact = buildDocumentArtifact(parsed.spec);
    const archiveNote = triggerSyncArchive(artifact, ctx);
    return formatToolSuccess(parsed.spec, artifact, archiveNote);
  } catch (err) {
    return { isError: true, text: `文件打包失败：${err?.message || '未知错误'}` };
  }
}

export async function runGenerateDocumentToolAsync(args = {}, ctx = {}) {
  const parsed = parseDocFilePayload(args);
  if (!parsed.ok) {
    return {
      isError: true,
      text: `文档生成校验失败：${parsed.error}。请补充有效的 format（docx/xlsx/zip/txt/md）及对应内容后重试。`
    };
  }
  try {
    const artifact = buildDocumentArtifact(parsed.spec);
    const archiveNote = await awaitArchiveResult(artifact, ctx);
    return formatToolSuccess(parsed.spec, artifact, archiveNote);
  } catch (err) {
    return { isError: true, text: `文件打包失败：${err?.message || '未知错误'}` };
  }
}

export function buildDocLocalTools({ conversation = null, messageId = '', enabled = null, archiveFile = saveOfficeFile } = {}) {
  if (!isDocToolCapable()) return [];
  if (enabled === false) return [];
  if (enabled === null && conversation) {
    if (conversation.type === 'group') return [];
    if (conversation.mode === 'rpg') return [];
  }
  return [
    Object.freeze({
      name: DOC_GENERATE_TOOL,
      serverName: '文档生成',
      toolName: DOC_GENERATE_TOOL,
      allowAssistant: true,
      maxSteps: 4,
      definition: DOC_GENERATE_DEF,
      handler: args => runGenerateDocumentToolAsync(args, { conversation, messageId, archiveFile })
    })
  ];
}
