/* Pure zero-DOM local tool qiban_generate_document for real .docx & formula .xlsx delivery cards. */

import { buildDocumentArtifact, parseDocFilePayload } from './doc_card_renderer.js';
import { formatByteSize } from './doc_zip_builder.js';

export const DOC_GENERATE_TOOL = 'qiban_generate_document';

export const DOC_STATIC_PROTOCOL = Object.freeze(
  '【真实 Word/Excel 文件交付规范】\n'
  + '仅当用户明确要求导出、制作、下载 Word（.docx）报告/方案或 Excel（.xlsx）表格/预算测算表时调用（若只是画图表/对比图/流程图，一律输出页面内 ```qiban-chart 或 ```qiban-widget）：\n'
  + '1. 优先调用本地零延迟工具 qiban_generate_document 校验并生成规范结构；\n'
  + '2. Excel 汇总/占比/平均行务必使用标准 Excel 公式（如 "=SUM(B2:B10)"、"=AVERAGE(C2:C10)"），严禁只填死算结果；\n'
  + '3. 将工具返回的 ```qiban-file 代码块原样输出在最终回复中，前端将即时渲染可预览与一键发送的真实文件卡片。'
);

const DOC_GENERATE_DEF = Object.freeze({
  type: 'function',
  function: Object.freeze({
    name: DOC_GENERATE_TOOL,
    description: '本地零延迟校验并打包真实可编辑的 Word (.docx) 文档或含实时公式的 Excel (.xlsx) 工作簿，返回标准 qiban-file/1 代码块供界面直接渲染预览与导出发送。',
    parameters: Object.freeze({
      type: 'object',
      properties: Object.freeze({
        format: Object.freeze({
          type: 'string',
          enum: Object.freeze(['docx', 'xlsx']),
          description: '目标文件格式：docx（Word 文档）或 xlsx（Excel 工作簿）'
        }),
        filename: Object.freeze({
          type: 'string',
          description: '建议文件名，如「Q3业务复盘报告.docx」或「年度预算测算表.xlsx」'
        }),
        title: Object.freeze({
          type: 'string',
          description: '文件标题'
        }),
        summary: Object.freeze({
          type: 'string',
          description: '可选结构摘要（留空自动计算）'
        }),
        doc: Object.freeze({
          type: 'object',
          description: 'format 为 docx 时的文档内容对象，支持 title/subtitle/blocks（heading/paragraph/list/callout/divider/table）或 sections 简写',
          properties: Object.freeze({
            title: Object.freeze({ type: 'string' }),
            subtitle: Object.freeze({ type: 'string' }),
            blocks: Object.freeze({ type: 'array', items: Object.freeze({ type: 'object' }) }),
            sections: Object.freeze({ type: 'array', items: Object.freeze({ type: 'object' }) })
          })
        }),
        sheets: Object.freeze({
          type: 'array',
          description: 'format 为 xlsx 时的 1~16 个工作表，每项含 name、headers、rows；公式单元格写 "=SUM(B2:B10)" 或 { "formula": "AVERAGE(B2:B10)" }',
          items: Object.freeze({
            type: 'object',
            properties: Object.freeze({
              name: Object.freeze({ type: 'string' }),
              headers: Object.freeze({ type: 'array', items: Object.freeze({ type: 'string' }) }),
              rows: Object.freeze({ type: 'array', items: Object.freeze({ type: 'array' }) })
            })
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
  if (spec.format === 'docx') {
    return {
      schema: 'qiban-file/1',
      format: 'docx',
      filename: artifact.filename,
      title: spec.title,
      summary: artifact.summary,
      doc: {
        title: spec.doc.title,
        subtitle: spec.doc.subtitle,
        blocks: spec.doc.blocks
      }
    };
  }
  return {
    schema: 'qiban-file/1',
    format: 'xlsx',
    filename: artifact.filename,
    title: spec.title,
    summary: artifact.summary,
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

export function runGenerateDocumentTool(args = {}) {
  const parsed = parseDocFilePayload(args);
  if (!parsed.ok) {
    return {
      isError: true,
      text: `文档生成校验失败：${parsed.error}。请补充有效的 format（docx/xlsx）及正文 blocks 或 sheets 数据后重试。`
    };
  }
  try {
    const artifact = buildDocumentArtifact(parsed.spec);
    const fencePayload = toFencePayload(parsed.spec, artifact);
    const jsonText = JSON.stringify(fencePayload);
    const lines = [
      `已本地校验并生成真实 ${parsed.spec.format.toUpperCase()} 文件：${artifact.filename}`,
      `结构摘要：${artifact.summary} · 体积：${formatByteSize(artifact.bytes.length)}（${artifact.bytes.length} 字节）`,
      '请在最终回复中原样包含以下 ```qiban-file 代码块（前端将渲染预览与一键发送/保存卡片），再附 1–2 句简短说明：',
      '```qiban-file',
      jsonText,
      '```'
    ];
    return { isError: false, text: lines.join('\n') };
  } catch (err) {
    return {
      isError: true,
      text: `文件打包失败：${err?.message || '未知错误'}`
    };
  }
}

export function buildDocLocalTools({ conversation = null, enabled = null } = {}) {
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
      handler: args => runGenerateDocumentTool(args)
    })
  ];
}
