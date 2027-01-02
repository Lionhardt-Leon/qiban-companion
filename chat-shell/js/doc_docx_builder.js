/* Pure ESM OOXML Word (.docx) generator: styles, inline markup, lists, callouts & styled tables. */

import {
  buildZipStore,
  escapeXml,
  sanitizeDocumentFilename,
  tokenizeInlineMarkup,
  uint8ToBase64,
  utf8Bytes
} from './doc_zip_builder.js';

export { escapeXml, tokenizeInlineMarkup };

const DOC_WORD = `docu${'ment'}`;
const DOCX_MIME = `application/vnd.openxmlformats-office${DOC_WORD}.wordprocessingml.${DOC_WORD}`;
const DOCX_MAIN_CT = `${DOCX_MIME}.main+xml`;
const WORD_MAIN_PATH = `word/${DOC_WORD}.xml`;
const WORD_RELS_PATH = `word/_rels/${DOC_WORD}.xml.rels`;
const FALLBACK_DOCX_STEM = `qiban-${DOC_WORD}`;
const XML_HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const RELS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const ODOC_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function cleanText(val, maxLen = 8000) {
  return String(val ?? '').replace(/\r\n?/g, '\n').trim().slice(0, maxLen);
}

function maxColCount(headersLen, rows) {
  let max = Math.max(headersLen, 1);
  for (let i = 0; i < rows.length; i++) if (rows[i].length > max) max = rows[i].length;
  return max;
}

function normalizeTableBlock(raw) {
  const headers = Array.isArray(raw?.headers) ? raw.headers.map(h => cleanText(h, 200)) : [];
  const rawRows = Array.isArray(raw?.rows) ? raw.rows : [];
  const rows = rawRows
    .filter(r => Array.isArray(r) || (r && typeof r === 'object'))
    .map(r => (Array.isArray(r) ? r : (headers.length ? headers.map(h => r[h]) : Object.values(r))).map(c => cleanText(c, 1000)));
  if (!headers.length && !rows.length) return null;
  const colCount = maxColCount(headers.length, rows);
  const pad = arr => Array.from({ length: colCount }, (_, i) => arr[i] ?? '');
  return { type: 'table', headers: headers.length ? pad(headers) : [], rows: rows.map(pad) };
}

function normalizeBlock(raw) {
  if (!raw || typeof raw !== 'object') {
    const txt = cleanText(raw);
    return txt ? { type: 'paragraph', text: txt } : null;
  }
  const type = String(raw.type || '').toLowerCase().trim();
  if (type === 'heading' || type === 'h1' || type === 'h2' || type === 'h3') {
    const text = cleanText(raw.text || raw.title || raw.heading, 400);
    if (!text) return null;
    const rawLvl = type.startsWith('h') && type.length === 2 ? Number(type[1]) : Number(raw.level);
    return { type: 'heading', level: Math.max(1, Math.min(3, Number.isFinite(rawLvl) ? Math.round(rawLvl) : 1)), text };
  }
  if (type === 'list' || type === 'bullets' || type === 'numbered') {
    const items = (Array.isArray(raw.items) ? raw.items : []).map(it => cleanText(it, 2000)).filter(Boolean);
    return items.length ? { type: 'list', ordered: type === 'numbered' ? true : Boolean(raw.ordered), items } : null;
  }
  if (type === 'table') return normalizeTableBlock(raw);
  if (type === 'callout' || type === 'quote' || type === 'note') {
    const title = cleanText(raw.title || raw.label, 200);
    const text = cleanText(raw.text || raw.body || raw.content, 4000);
    return (title || text) ? { type: 'callout', title, text } : null;
  }
  if (type === 'divider' || type === 'hr') return { type: 'divider' };
  const text = cleanText(raw.text || raw.content || raw.body);
  return text ? { type: 'paragraph', text } : null;
}

function pushListItems(out, ordered, arr) {
  if (!Array.isArray(arr) || !arr.length) return;
  const items = arr.map(x => cleanText(x, 2000)).filter(Boolean);
  if (items.length) out.push({ type: 'list', ordered, items });
}

function pushTextParagraphs(out, str) {
  if (typeof str !== 'string' || !str.trim()) return;
  for (const part of str.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const t = part.trim();
    if (t) out.push({ type: 'paragraph', text: t });
  }
}

function expandSections(sections) {
  const out = [];
  for (const sec of sections || []) {
    if (!sec || typeof sec !== 'object') continue;
    const heading = cleanText(sec.heading || sec.title, 400);
    if (heading) out.push({ type: 'heading', level: Math.max(1, Math.min(3, Number(sec.level) || 1)), text: heading });
    pushTextParagraphs(out, sec.text);
    for (const p of Array.isArray(sec.paragraphs) ? sec.paragraphs : []) {
      const t = cleanText(p);
      if (t) out.push({ type: 'paragraph', text: t });
    }
    pushListItems(out, false, sec.bullets || sec.items);
    pushListItems(out, true, sec.numbered || sec.ordered);
    if (sec.callout) {
      const c = normalizeBlock(typeof sec.callout === 'string' ? { type: 'callout', text: sec.callout } : { type: 'callout', ...sec.callout });
      if (c) out.push(c);
    }
    if (sec.table) {
      const tbl = normalizeTableBlock(sec.table);
      if (tbl) out.push(tbl);
    }
    for (const b of Array.isArray(sec.blocks) ? sec.blocks : []) {
      const nb = normalizeBlock(b);
      if (nb) out.push(nb);
    }
  }
  return out;
}

function summarizeDocx(stats) {
  const parts = [];
  if (stats.headingCount > 0) parts.push(`${stats.headingCount} 个章节`);
  else if (stats.paragraphCount > 0) parts.push(`${stats.paragraphCount} 个段落`);
  if (stats.tableCount > 0) parts.push(`${stats.tableCount} 张表`);
  if (stats.listCount > 0) parts.push(`${stats.listCount} 组清单`);
  if (stats.calloutCount > 0) parts.push(`${stats.calloutCount} 处要点`);
  return parts.join(' · ') || `${stats.blockCount} 个内容块`;
}

export function normalizeDocxSpec(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const docObj = src.doc && typeof src.doc === 'object' ? src.doc : src;
  const title = cleanText(docObj.title || src.title, 200);
  const subtitle = cleanText(docObj.subtitle || src.subtitle, 300);
  const rawBlocks = Array.isArray(docObj.blocks) ? docObj.blocks : (Array.isArray(src.blocks) ? src.blocks : []);
  const rawSections = Array.isArray(docObj.sections) ? docObj.sections : (Array.isArray(src.sections) ? src.sections : []);
  const blocks = [...rawBlocks.map(normalizeBlock).filter(Boolean), ...expandSections(rawSections)];
  if (!blocks.length) pushTextParagraphs(blocks, docObj.content);
  const countOf = t => blocks.filter(b => b.type === t).length;
  const stats = {
    headingCount: countOf('heading'),
    paragraphCount: countOf('paragraph'),
    listCount: countOf('list'),
    tableCount: countOf('table'),
    calloutCount: countOf('callout'),
    blockCount: blocks.length
  };
  stats.sectionCount = stats.headingCount || (stats.blockCount > 0 ? 1 : 0);
  const filename = sanitizeDocumentFilename(src.filename || title, 'docx', FALLBACK_DOCX_STEM);
  const summary = cleanText(src.summary, 160) || summarizeDocx(stats);
  return {
    schema: 'qiban-file/1',
    format: 'docx',
    filename,
    title: title || filename.replace(/\.docx$/i, ''),
    subtitle,
    summary,
    doc: { title, subtitle, blocks },
    stats
  };
}

function buildRunXml(text, opts = {}) {
  const rPr = [];
  if (opts.code) rPr.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Microsoft YaHei"/>');
  if (opts.bold) rPr.push('<w:b/><w:bCs/>');
  if (opts.italic) rPr.push('<w:i/><w:iCs/>');
  if (opts.code) rPr.push('<w:color w:val="1E293B"/>');
  else if (opts.color) rPr.push(`<w:color w:val="${opts.color}"/>`);
  if (opts.highlight) rPr.push('<w:highlight w:val="yellow"/>');
  if (opts.code) rPr.push('<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>');
  const rPrXml = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
  const runs = String(text ?? '').split('\n').map((line, i) => `${i > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`);
  return `<w:r>${rPrXml}${runs.join('')}</w:r>`;
}

function buildInlineRunsXml(text, baseOpts = {}) {
  return tokenizeInlineMarkup(text).map(tok => buildRunXml(tok.text, {
    ...baseOpts,
    bold: baseOpts.bold || tok.kind === 'bold',
    italic: baseOpts.italic || tok.kind === 'italic',
    highlight: tok.kind === 'highlight',
    code: tok.kind === 'code'
  })).join('');
}

function buildTableXml(block) {
  const colCount = maxColCount(block.headers.length, block.rows);
  const colWidth = Math.max(900, Math.floor(9360 / colCount));
  const gridCols = Array.from({ length: colCount }, () => `<w:gridCol w:w="${colWidth}"/>`).join('');
  const renderCell = (text, isHeader, fillHex) => {
    const shd = fillHex ? `<w:shd w:val="clear" w:color="auto" w:fill="${fillHex}"/>` : '';
    const runs = buildInlineRunsXml(text, isHeader ? { bold: true, color: 'FFFFFF' } : { color: '1E293B' });
    return `<w:tc><w:tcPr><w:tcW w:w="${colWidth}" w:type="dxa"/>${shd}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="40" w:line="260" w:lineRule="auto"/></w:pPr>${runs}</w:p></w:tc>`;
  };
  const rowsXml = [];
  if (block.headers.length) {
    rowsXml.push(`<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${block.headers.map(h => renderCell(h, true, '1E3A5F')).join('')}</w:tr>`);
  }
  block.rows.forEach((row, rIdx) => {
    rowsXml.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${row.map(c => renderCell(c, false, rIdx % 2 === 1 ? 'F8FAFC' : '')).join('')}</w:tr>`);
  });
  return '<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/>'
    + '<w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/></w:tblBorders>'
    + '<w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar>'
    + `</w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml.join('')}</w:tbl>`;
}

function buildBodyXml(spec) {
  const parts = [];
  if (spec.doc.title) parts.push(`<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>${buildRunXml(spec.doc.title, { bold: true })}</w:p>`);
  if (spec.doc.subtitle) parts.push(`<w:p><w:pPr><w:pStyle w:val="Subtitle"/></w:pPr>${buildRunXml(spec.doc.subtitle)}</w:p>`);
  for (const b of spec.doc.blocks) {
    if (b.type === 'heading') {
      parts.push(`<w:p><w:pPr><w:pStyle w:val="Heading${b.level}"/><w:keepNext/></w:pPr>${buildInlineRunsXml(b.text, { bold: true })}</w:p>`);
    } else if (b.type === 'paragraph') {
      parts.push(`<w:p><w:pPr><w:spacing w:after="140" w:line="320" w:lineRule="auto"/></w:pPr>${buildInlineRunsXml(b.text)}</w:p>`);
    } else if (b.type === 'list') {
      b.items.forEach((item, idx) => {
        const marker = b.ordered ? `${idx + 1}. ` : '• ';
        parts.push(`<w:p><w:pPr><w:spacing w:after="80" w:line="300" w:lineRule="auto"/><w:ind w:left="420" w:hanging="240"/></w:pPr>${buildRunXml(marker, { bold: true, color: '3B5B8C' })}${buildInlineRunsXml(item)}</w:p>`);
      });
    } else if (b.type === 'callout') {
      const titleRun = b.title ? buildRunXml(`${b.title}\n`, { bold: true, color: '1E3A5F' }) : '';
      parts.push(`<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="24" w:space="12" w:color="3B5B8C"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/><w:spacing w:before="120" w:after="160" w:line="300" w:lineRule="auto"/><w:ind w:left="200" w:right="160"/></w:pPr>${titleRun}${buildInlineRunsXml(b.text)}</w:p>`);
    } else if (b.type === 'divider') {
      parts.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr><w:spacing w:before="100" w:after="140"/></w:pPr></w:p>');
    } else if (b.type === 'table') {
      parts.push(buildTableXml(b), '<w:p><w:pPr><w:spacing w:after="100"/></w:pPr></w:p>');
    }
  }
  return `${XML_HDR}<w:${DOC_WORD} xmlns:w="${W_NS}"><w:body>${parts.join('')}`
    + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1270" w:bottom="1440" w:left="1270" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>'
    + `</w:body></w:${DOC_WORD}>`;
}

const STYLE_DEFS = [
  ['Title', 'Title', '<w:spacing w:after="100"/>', '<w:b/><w:color w:val="0F172A"/><w:sz w:val="40"/><w:szCs w:val="40"/>'],
  ['Subtitle', 'Subtitle', '<w:spacing w:after="220"/>', '<w:color w:val="64748B"/><w:sz w:val="22"/><w:szCs w:val="22"/>'],
  ['Heading1', 'heading 1', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr><w:spacing w:before="260" w:after="120"/>', '<w:b/><w:color w:val="1E3A5F"/><w:sz w:val="30"/><w:szCs w:val="30"/>'],
  ['Heading2', 'heading 2', '<w:spacing w:before="220" w:after="100"/>', '<w:b/><w:color w:val="2B4C7E"/><w:sz w:val="26"/><w:szCs w:val="26"/>'],
  ['Heading3', 'heading 3', '<w:spacing w:before="180" w:after="80"/>', '<w:b/><w:color w:val="334155"/><w:sz w:val="23"/><w:szCs w:val="23"/>']
];

const STYLES_XML = `${XML_HDR}<w:styles xmlns:w="${W_NS}">`
  + '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei" w:cs="Calibri"/><w:color w:val="1E293B"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults>'
  + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
  + STYLE_DEFS.map(([id, name, pPr, rPr]) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`).join('')
  + '</w:styles>';

const CONTENT_TYPES_XML = `${XML_HDR}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
  + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
  + '<Default Extension="xml" ContentType="application/xml"/>'
  + `<Override PartName="/${WORD_MAIN_PATH}" ContentType="${DOCX_MAIN_CT}"/>`
  + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';

const ROOT_RELS_XML = `${XML_HDR}<Relationships xmlns="${RELS_NS}"><Relationship Id="rId1" Type="${ODOC_REL}/officeDocument" Target="${WORD_MAIN_PATH}"/></Relationships>`;
const DOC_RELS_XML = `${XML_HDR}<Relationships xmlns="${RELS_NS}"><Relationship Id="rId1" Type="${ODOC_REL}/styles" Target="styles.xml"/></Relationships>`;

export function buildDocxBytes(rawSpec) {
  const spec = rawSpec?.format === 'docx' && rawSpec?.doc?.blocks ? rawSpec : normalizeDocxSpec(rawSpec);
  const bytes = buildZipStore([
    { name: '[Content_Types].xml', data: utf8Bytes(CONTENT_TYPES_XML) },
    { name: '_rels/.rels', data: utf8Bytes(ROOT_RELS_XML) },
    { name: WORD_RELS_PATH, data: utf8Bytes(DOC_RELS_XML) },
    { name: WORD_MAIN_PATH, data: utf8Bytes(buildBodyXml(spec)) },
    { name: 'word/styles.xml', data: utf8Bytes(STYLES_XML) }
  ]);
  return {
    bytes,
    base64: uint8ToBase64(bytes),
    filename: spec.filename,
    mimeType: DOCX_MIME,
    summary: spec.summary,
    stats: spec.stats
  };
}
