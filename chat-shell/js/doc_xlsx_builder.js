/* Pure ESM OOXML Excel (.xlsx) generator: multi-sheet, CJK widths, ISO dates & real <f> formulas. */

import {
  buildZipStore,
  escapeXml,
  sanitizeDocumentFilename,
  uint8ToBase64,
  utf8Bytes
} from './doc_zip_builder.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CJK_WIDE_RE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE10-\uFE6F\uFF00-\uFF60]/;
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);

export function columnIndexToLetter(idx) {
  let n = Math.max(0, Math.floor(Number(idx) || 0));
  let out = '';
  while (n >= 0) {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}

function isoDateToExcelSerial(str) {
  const m = ISO_DATE_RE.exec(str);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  let serial = Math.round((dt.getTime() - EXCEL_EPOCH_MS) / 86400000);
  if (serial <= 60) serial -= 1;
  return serial > 0 ? serial : null;
}

function normalizeCell(raw) {
  if (raw === null || raw === undefined || raw === '') return { type: 'empty', value: '', display: '' };
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    if (typeof raw.formula === 'string' && raw.formula.trim()) {
      const formula = raw.formula.trim().replace(/^=+/, '').trim();
      if (formula) return { type: 'formula', formula, display: `=${formula}` };
    }
    if ('value' in raw) return normalizeCell(raw.value);
  }
  if (typeof raw === 'boolean') return { type: 'boolean', value: raw, display: raw ? 'TRUE' : 'FALSE' };
  if (typeof raw === 'number' && Number.isFinite(raw)) return { type: 'number', value: raw, display: String(raw) };
  const str = String(raw).replace(/\r\n?/g, '\n');
  const trimmed = str.trim();
  if (trimmed.startsWith('=') && trimmed.length > 1) {
    const formula = trimmed.replace(/^=+/, '').trim();
    if (formula) return { type: 'formula', formula, display: `=${formula}` };
  }
  const serial = isoDateToExcelSerial(trimmed);
  if (serial !== null) return { type: 'date', value: serial, iso: trimmed, display: trimmed };
  return { type: 'string', value: str, display: str };
}

function sanitizeSheetName(rawName, index, usedLower) {
  let base = String(rawName ?? '')
    .replace(/[\u0000-\u001f\u007f\\/?*\[\]:]/g, ' ')
    .replace(/^'+|'+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31);
  if (!base) base = `Sheet${index + 1}`;
  let candidate = base;
  let n = 2;
  while (usedLower.has(candidate.toLowerCase())) {
    const suffix = ` (${n++})`;
    candidate = `${base.slice(0, 31 - suffix.length).trim()}${suffix}`;
  }
  usedLower.add(candidate.toLowerCase());
  return candidate;
}

function estimateDisplayWidth(text) {
  let w = 0;
  for (const ch of String(text ?? '')) {
    w += CJK_WIDE_RE.test(ch) ? 2.05 : 1.05;
  }
  return w;
}

function normalizeSingleSheet(raw, idx, usedLower) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const name = sanitizeSheetName(obj.name || obj.title, idx, usedLower);
  const headers = Array.isArray(obj.headers) ? obj.headers.map(h => String(h ?? '').trim().slice(0, 200)) : [];
  const rawRows = Array.isArray(obj.rows) ? obj.rows : [];
  const rows = rawRows
    .filter(r => Array.isArray(r) || (r && typeof r === 'object'))
    .map(r => (Array.isArray(r) ? r : (headers.length ? headers.map(h => r[h]) : Object.values(r))).map(normalizeCell));
  let colCount = Math.max(headers.length, 1);
  for (let i = 0; i < rows.length; i++) if (rows[i].length > colCount) colCount = rows[i].length;
  const colWidths = Array.from({ length: colCount }, (_, cIdx) => {
    let maxW = headers[cIdx] ? estimateDisplayWidth(headers[cIdx]) : 6;
    for (const row of rows) {
      const cell = row[cIdx];
      if (!cell || cell.type === 'empty') continue;
      maxW = Math.max(maxW, estimateDisplayWidth(cell.display));
    }
    return Math.round(Math.max(10, Math.min(44, maxW + 3.2)) * 10) / 10;
  });
  let formulaCount = 0;
  for (const row of rows) {
    for (const cell of row) {
      if (cell.type === 'formula') formulaCount++;
    }
  }
  return { name, headers, rows, colCount, colWidths, formulaCount };
}

export function normalizeXlsxSpec(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const title = String(src.title || '').trim().slice(0, 200);
  let rawSheets = Array.isArray(src.sheets) ? src.sheets : [];
  if (!rawSheets.length && src.sheet && typeof src.sheet === 'object') rawSheets = [src.sheet];
  if (!rawSheets.length && (Array.isArray(src.headers) || Array.isArray(src.rows))) {
    rawSheets = [{ name: title || 'Sheet1', headers: src.headers, rows: src.rows }];
  }
  const usedLower = new Set();
  const sheets = rawSheets.slice(0, 16).map((sh, i) => normalizeSingleSheet(sh, i, usedLower));
  const rowCount = sheets.reduce((acc, s) => acc + s.rows.length, 0);
  const formulaCount = sheets.reduce((acc, s) => acc + s.formulaCount, 0);
  const cellCount = sheets.reduce((acc, s) => acc + s.rows.reduce((a, r) => a + r.length, 0), 0);
  const stats = { sheetCount: sheets.length, rowCount, formulaCount, cellCount };
  const filename = sanitizeDocumentFilename(src.filename || title, 'xlsx', 'qiban-sheet');
  const autoParts = [`${sheets.length} 个工作表`, formulaCount > 0 ? `含 ${formulaCount} 条公式` : `${rowCount} 行数据`];
  const summary = String(src.summary || '').trim().slice(0, 160) || autoParts.join(' · ');
  return {
    schema: 'qiban-file/1',
    format: 'xlsx',
    filename,
    title: title || filename.replace(/\.xlsx$/i, ''),
    summary,
    sheets,
    stats
  };
}

function buildCellXml(cell, ref, isZebra) {
  if (!cell || cell.type === 'empty') return '';
  if (cell.type === 'formula') return `<c r="${ref}" s="4"><f>${escapeXml(cell.formula)}</f></c>`;
  if (cell.type === 'number') return `<c r="${ref}" s="${isZebra ? 6 : 2}"><v>${cell.value}</v></c>`;
  if (cell.type === 'date') return `<c r="${ref}" s="3"><v>${cell.value}</v></c>`;
  const s = isZebra ? 5 : 0;
  if (cell.type === 'boolean') return `<c r="${ref}" t="b" s="${s}"><v>${cell.value ? 1 : 0}</v></c>`;
  return `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
}

function buildWorksheetXml(sheet, isFirst) {
  const totalRows = (sheet.headers.length ? 1 : 0) + sheet.rows.length;
  const dimRef = `A1:${columnIndexToLetter(Math.max(0, sheet.colCount - 1))}${Math.max(1, totalRows)}`;
  const paneXml = sheet.headers.length ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '';
  const colsXml = sheet.colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const rowsXml = [];
  let rowNum = 1;
  if (sheet.headers.length) {
    const headCells = sheet.headers.map((h, cIdx) => `<c r="${columnIndexToLetter(cIdx)}${rowNum}" t="inlineStr" s="1"><is><t xml:space="preserve">${escapeXml(h)}</t></is></c>`).join('');
    rowsXml.push(`<row r="${rowNum++}" ht="24" customHeight="1">${headCells}</row>`);
  }
  sheet.rows.forEach((row, rIdx) => {
    const cells = row.map((cell, cIdx) => buildCellXml(cell, `${columnIndexToLetter(cIdx)}${rowNum}`, rIdx % 2 === 1)).filter(Boolean).join('');
    rowsXml.push(`<row r="${rowNum++}" ht="20" customHeight="1">${cells}</row>`);
  });
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + `<dimension ref="${dimRef}"/><sheetViews><sheetView${isFirst ? ' tabSelected="1"' : ''} workbookViewId="0">${paneXml}</sheetView></sheetViews>`
    + `<sheetFormatPr defaultRowHeight="20"/><cols>${colsXml}</cols><sheetData>${rowsXml.join('')}</sheetData></worksheet>`;
}

const XLSX_STYLES_XML = [
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts>',
  '<fonts count="3"><font><sz val="11"/><color rgb="FF1E293B"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><color rgb="FF1E3A5F"/><name val="Microsoft YaHei"/></font></fonts>',
  '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1E3A5F"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/><bgColor indexed="64"/></patternFill></fill></fills>',
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border></borders>',
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
  '<cellXfs count="7">',
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>',
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>',
  '<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>',
  '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
  '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>',
  '</cellXfs></styleSheet>'
].join('');

const ROOT_RELS_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
  + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
  + '</Relationships>';

export function buildXlsxBytes(rawSpec) {
  const spec = rawSpec?.format === 'xlsx' && Array.isArray(rawSpec?.sheets) ? rawSpec : normalizeXlsxSpec(rawSpec);
  const sheets = spec.sheets.length ? spec.sheets : [normalizeSingleSheet({ name: 'Sheet1', headers: [], rows: [] }, 0, new Set())];
  const sheetOverrides = sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('');
  const contentTypesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + `${sheetOverrides}</Types>`;
  const sheetEntriesXml = sheets.map((sh, i) => `<sheet name="${escapeXml(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  const workbookXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + `<sheets>${sheetEntriesXml}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
  const wbRelsList = sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('');
  const wbRelsXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + `${wbRelsList}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const bytes = buildZipStore([
    { name: '[Content_Types].xml', data: utf8Bytes(contentTypesXml) },
    { name: '_rels/.rels', data: utf8Bytes(ROOT_RELS_XML) },
    { name: 'xl/workbook.xml', data: utf8Bytes(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: utf8Bytes(wbRelsXml) },
    { name: 'xl/styles.xml', data: utf8Bytes(XLSX_STYLES_XML) },
    ...sheets.map((sh, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: utf8Bytes(buildWorksheetXml(sh, i === 0)) }))
  ]);
  return {
    bytes,
    base64: uint8ToBase64(bytes),
    filename: spec.filename,
    mimeType: XLSX_MIME,
    summary: spec.summary,
    stats: spec.stats
  };
}
