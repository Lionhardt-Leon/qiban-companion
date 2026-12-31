/* Zero-DOM, zero-dependency ZIP reader with native DecompressionStream('deflate-raw') support. */

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: false });
const DEFAULT_MAX_ENTRY_BYTES = 12 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const DEFAULT_MAX_ENTRIES = 256;

export function supportsNativeDeflate() {
  return typeof globalThis.DecompressionStream === 'function';
}

export async function inflateRawBytes(compressedBytes, { maxOutputBytes = DEFAULT_MAX_ENTRY_BYTES } = {}) {
  const input = compressedBytes instanceof Uint8Array ? compressedBytes : new Uint8Array(compressedBytes || 0);
  if (!input.length) return new Uint8Array(0);
  if (!supportsNativeDeflate()) {
    const err = new Error('当前运行环境暂不支持外部 DEFLATE 压缩格式解压，请点击「发送 / 保存」用系统应用打开。');
    err.code = 'DEFLATE_UNSUPPORTED';
    throw err;
  }

  const stream = new globalThis.DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const writePromise = writer.write(input).then(() => writer.close()).catch(err => err);
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value || !value.byteLength) continue;
      total += value.byteLength;
      if (total > maxOutputBytes) {
        await reader.cancel().catch(() => {});
        const err = new Error(`解压后单文件体积超过上限（${Math.round(maxOutputBytes / (1024 * 1024))} MiB）。`);
        err.code = 'ZIP_BOMB';
        throw err;
      }
      chunks.push(value);
    }
  } catch (err) {
    await reader.cancel().catch(() => {});
    throw err;
  } finally {
    await writePromise;
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function isSafeZipEntryName(name) {
  if (!name || name.includes('\0') || name.startsWith('/') || name.includes('\\')) return false;
  return !name.split('/').some(seg => seg === '..');
}

export function parseZipDirectory(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 22) return [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocdPos = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) return [];

  const total = view.getUint16(eocdPos + 10, true);
  const cdOffset = view.getUint32(eocdPos + 16, true);
  const entries = [];
  let pos = cdOffset;
  for (let i = 0; i < total && pos + 46 <= eocdPos; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const sizeBytes = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = UTF8_DECODER.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;
    if (!isSafeZipEntryName(name)) continue;

    let rawSlice = null;
    if (localOffset + 30 <= bytes.length && view.getUint32(localOffset, true) === 0x04034b50) {
      const lfNameLen = view.getUint16(localOffset + 26, true);
      const lfExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lfNameLen + lfExtraLen;
      const span = method === 0 ? sizeBytes : compressedSize;
      if (dataStart + span <= bytes.length) {
        rawSlice = bytes.subarray(dataStart, dataStart + span);
      }
    }
    entries.push({ name, method, compressedSize, sizeBytes, dataBytes: method === 0 ? rawSlice : null, rawSlice });
  }
  return entries;
}

const toResultEntry = (entry, extra = {}) => ({
  name: entry.name,
  method: entry.method,
  compressedSize: entry.compressedSize,
  sizeBytes: entry.sizeBytes,
  dataBytes: null,
  ...extra
});

export async function extractZipEntriesAsync(bytes, {
  filter = null,
  maxEntries = DEFAULT_MAX_ENTRIES,
  maxEntryBytes = DEFAULT_MAX_ENTRY_BYTES,
  maxTotalBytes = DEFAULT_MAX_TOTAL_BYTES
} = {}) {
  const dir = parseZipDirectory(bytes).slice(0, maxEntries);
  const out = [];
  let totalInflated = 0;

  for (const entry of dir) {
    const wantDecode = typeof filter === 'function' ? Boolean(filter(entry)) : true;
    if (!wantDecode || entry.name.endsWith('/')) {
      out.push(toResultEntry(entry, { dataBytes: entry.dataBytes }));
      continue;
    }
    if (entry.method === 0) {
      const slice = entry.dataBytes && entry.dataBytes.byteLength <= maxEntryBytes ? entry.dataBytes : null;
      if (slice) totalInflated += slice.byteLength;
      out.push(toResultEntry(entry, { dataBytes: totalInflated <= maxTotalBytes ? slice : null }));
      continue;
    }
    if (entry.method === 8 && entry.rawSlice) {
      const cap = Math.min(maxEntryBytes, Math.max(0, maxTotalBytes - totalInflated));
      if (cap <= 0 || entry.sizeBytes > maxEntryBytes) {
        out.push(toResultEntry(entry, { inflateError: '文件体积超过单次预览解压上限' }));
        continue;
      }
      try {
        const inflated = await inflateRawBytes(entry.rawSlice, { maxOutputBytes: cap });
        totalInflated += inflated.byteLength;
        out.push(toResultEntry(entry, { sizeBytes: entry.sizeBytes || inflated.byteLength, dataBytes: inflated }));
      } catch (err) {
        out.push(toResultEntry(entry, {
          inflateError: String(err?.message || err),
          deflateUnsupported: err?.code === 'DEFLATE_UNSUPPORTED'
        }));
      }
      continue;
    }
    out.push(toResultEntry(entry, { unsupportedMethod: entry.method }));
  }
  return out;
}
