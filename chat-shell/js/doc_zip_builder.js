/* Pure ESM standard ZIP Store builder (method=0, IEEE CRC32, UTF-8 bit 0x0800) & XML/filename helpers. */

const UTF8_ENCODER = new TextEncoder();
const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const ILLEGAL_XML_CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const INLINE_TOKEN_RE = /\*\*([^*\n]+)\*\*|==([^=\n]+)==|`([^`\n]+)`|\*([^*\n]+)\*/g;

export function tokenizeInlineMarkup(text) {
  const src = String(text ?? '');
  const tokens = [];
  let lastIdx = 0;
  INLINE_TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = INLINE_TOKEN_RE.exec(src)) !== null) {
    if (m.index > lastIdx) tokens.push({ kind: 'text', text: src.slice(lastIdx, m.index) });
    if (m[1] !== undefined) tokens.push({ kind: 'bold', text: m[1] });
    else if (m[2] !== undefined) tokens.push({ kind: 'highlight', text: m[2] });
    else if (m[3] !== undefined) tokens.push({ kind: 'code', text: m[3] });
    else if (m[4] !== undefined) tokens.push({ kind: 'italic', text: m[4] });
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < src.length) tokens.push({ kind: 'text', text: src.slice(lastIdx) });
  return tokens.length ? tokens : [{ kind: 'text', text: '' }];
}

let crcTable = null;

function getCrc32Table() {
  if (crcTable) return crcTable;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  crcTable = table;
  return table;
}

export function utf8Bytes(str) {
  if (str instanceof Uint8Array) return str;
  return UTF8_ENCODER.encode(String(str ?? ''));
}

export function crc32(input) {
  const bytes = input instanceof Uint8Array ? input : utf8Bytes(input);
  const table = getCrc32Table();
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function uint8ToBase64(bytes) {
  const src = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  const len = src.length;
  if (!len) return '';
  const chunks = [];
  let i = 0;
  while (i < len) {
    const a = src[i++];
    const hasB = i < len;
    const b = hasB ? src[i++] : 0;
    const hasC = i < len;
    const c = hasC ? src[i++] : 0;
    const triple = (a << 16) | (b << 8) | c;
    chunks.push(
      B64_ALPHABET[(triple >>> 18) & 63],
      B64_ALPHABET[(triple >>> 12) & 63],
      hasB ? B64_ALPHABET[(triple >>> 6) & 63] : '=',
      hasC ? B64_ALPHABET[triple & 63] : '='
    );
  }
  return chunks.join('');
}

export function escapeXml(value) {
  return String(value ?? '')
    .replace(ILLEGAL_XML_CTRL_RE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeDocumentFilename(rawName, expectedExt = 'docx', fallbackStem = 'qiban-file') {
  const ext = String(expectedExt || 'docx').toLowerCase().replace(/[^a-z0-9]/g, '') || 'docx';
  const raw = String(rawName ?? '').replace(ILLEGAL_XML_CTRL_RE, '').trim();
  const segments = raw
    .split(/[\\/]+/)
    .map(seg => seg.trim())
    .filter(seg => seg && seg !== '.' && seg !== '..');
  let base = segments.length ? segments[segments.length - 1] : '';
  const extSuffix = `.${ext}`;
  if (base.toLowerCase().endsWith(extSuffix)) {
    base = base.slice(0, -extSuffix.length);
  }
  base = base
    .replace(/\.{2,}/g, '_')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s_-]+/, '')
    .replace(/[.\s]+$/, '')
    .slice(0, 80)
    .replace(/[.\s]+$/, '');
  const stem = base || fallbackStem;
  return `${stem}.${ext}`;
}

export function formatByteSize(byteLength) {
  const n = Math.max(0, Number(byteLength) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function encodeDosDateTime(dateInput) {
  const d = dateInput instanceof Date && !Number.isNaN(dateInput.getTime())
    ? dateInput
    : new Date(2026, 0, 1, 12, 0, 0);
  const year = Math.max(1980, Math.min(2107, d.getFullYear()));
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const seconds = Math.floor(d.getSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

function normalizeZipPath(rawName) {
  const clean = String(rawName ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const parts = clean.split('/').filter(Boolean);
  if (!parts.length || parts.some(p => p === '.' || p === '..')) {
    throw new Error(`Invalid ZIP entry path: ${rawName}`);
  }
  return parts.join('/');
}

export function buildZipStore(entries = []) {
  const records = [];
  let localTotal = 0;
  let centralTotal = 0;

  for (const entry of entries || []) {
    const entryName = normalizeZipPath(entry?.name);
    const nameBytes = utf8Bytes(entryName);
    const dataBytes = entry?.data instanceof Uint8Array ? entry.data : utf8Bytes(entry?.data ?? '');
    const checksum = crc32(dataBytes);
    const { dosTime, dosDate } = encodeDosDateTime(entry?.date);
    const offset = localTotal;
    localTotal += 30 + nameBytes.length + dataBytes.length;
    centralTotal += 46 + nameBytes.length;
    records.push({ nameBytes, dataBytes, checksum, dosTime, dosDate, offset });
  }

  const totalSize = localTotal + centralTotal + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  let pos = 0;

  for (const rec of records) {
    view.setUint32(pos, 0x04034b50, true);
    view.setUint16(pos + 4, 20, true);
    view.setUint16(pos + 6, 0x0800, true);
    view.setUint16(pos + 8, 0, true);
    view.setUint16(pos + 10, rec.dosTime, true);
    view.setUint16(pos + 12, rec.dosDate, true);
    view.setUint32(pos + 14, rec.checksum, true);
    view.setUint32(pos + 18, rec.dataBytes.length, true);
    view.setUint32(pos + 22, rec.dataBytes.length, true);
    view.setUint16(pos + 26, rec.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true);
    pos += 30;
    out.set(rec.nameBytes, pos);
    pos += rec.nameBytes.length;
    out.set(rec.dataBytes, pos);
    pos += rec.dataBytes.length;
  }

  const centralOffset = pos;
  for (const rec of records) {
    view.setUint32(pos, 0x02014b50, true);
    view.setUint16(pos + 4, 20, true);
    view.setUint16(pos + 6, 20, true);
    view.setUint16(pos + 8, 0x0800, true);
    view.setUint16(pos + 10, 0, true);
    view.setUint16(pos + 12, rec.dosTime, true);
    view.setUint16(pos + 14, rec.dosDate, true);
    view.setUint32(pos + 16, rec.checksum, true);
    view.setUint32(pos + 20, rec.dataBytes.length, true);
    view.setUint32(pos + 24, rec.dataBytes.length, true);
    view.setUint16(pos + 28, rec.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true);
    view.setUint16(pos + 32, 0, true);
    view.setUint16(pos + 34, 0, true);
    view.setUint16(pos + 36, 0, true);
    view.setUint32(pos + 38, 0, true);
    view.setUint32(pos + 42, rec.offset, true);
    pos += 46;
    out.set(rec.nameBytes, pos);
    pos += rec.nameBytes.length;
  }

  view.setUint32(pos, 0x06054b50, true);
  view.setUint16(pos + 4, 0, true);
  view.setUint16(pos + 6, 0, true);
  view.setUint16(pos + 8, records.length, true);
  view.setUint16(pos + 10, records.length, true);
  view.setUint32(pos + 12, centralTotal, true);
  view.setUint32(pos + 16, centralOffset, true);
  view.setUint16(pos + 20, 0, true);
  return out;
}
