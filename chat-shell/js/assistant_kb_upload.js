/* Wave 4C Folder KB file reader & native FileTransferBridge chunked staging (> 2 MiB, zero DOM). */

import { bytesToBase64 } from './diag_export.js';

export const KB_CHUNK_STAGE_THRESHOLD_BYTES = 2 * 1024 * 1024;
const KB_STAGE_CHUNK_BYTES = 65536;

async function readBlobBytes(blob) {
  if (typeof blob?.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = () => reject(reader.error || new Error('文件读取失败'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function readFileAsBase64(file) {
  return bytesToBase64(await readBlobBytes(file));
}

export async function stageKbFileForImport(file, {
  native = globalThis.window?.QibanNative,
  chunkBytes = KB_STAGE_CHUNK_BYTES
} = {}) {
  if (!native?.available || typeof native?.call !== 'function') {
    throw new Error('原生分片通道不可用');
  }
  const hasSlice = typeof file?.slice === 'function' && Number.isFinite(file?.size) && file.size > 0;
  const fullBytes = hasSlice ? null : await readBlobBytes(file);
  const totalSize = hasSlice ? Number(file.size) : fullBytes.length;
  if (!Number.isFinite(totalSize) || totalSize <= 0) {
    throw new Error('待导入文件为空');
  }
  const safeChunk = Math.max(4096, Math.min(KB_STAGE_CHUNK_BYTES, Math.round(Number(chunkBytes) || KB_STAGE_CHUNK_BYTES)));
  const opened = await native.call('beginFile', {
    name: String(file?.name || 'import.bin'),
    mime: String(file?.type || 'application/octet-stream'),
    size: totalSize
  });
  if (!opened?.id) {
    throw new Error('创建原生分片暂存会话失败');
  }
  const step = Math.max(4096, Math.min(safeChunk, Number(opened.chunkBytes) || safeChunk));
  try {
    for (let offset = 0; offset < totalSize; offset += step) {
      const end = Math.min(totalSize, offset + step);
      const chunk = hasSlice
        ? await readBlobBytes(file.slice(offset, end))
        : fullBytes.subarray(offset, end);
      const res = await native.call('fileChunk', {
        id: opened.id,
        offset,
        data: bytesToBase64(chunk)
      });
      if (res?.written !== offset + chunk.length) {
        throw new Error('分片写入长度校验失败');
      }
    }
    const done = await native.call('finishFile', { id: opened.id, stageOnly: true });
    if (!done?.staged || !done?.filePath) {
      throw new Error('原生暂存文件未返回有效路径');
    }
    return { filePath: String(done.filePath), size: totalSize };
  } catch (err) {
    await native.call('cancelFile', { id: opened.id }).catch(() => {});
    throw err;
  }
}

export async function buildKbImportPayload(file, {
  name,
  native = globalThis.window?.QibanNative,
  thresholdBytes = KB_CHUNK_STAGE_THRESHOLD_BYTES
} = {}) {
  const filename = String(file?.name || 'untitled.txt');
  const displayName = String(name || filename.replace(/\.[^.]+$/, '') || '未命名知识库');
  const fileSize = Number(file?.size) || 0;
  if (native?.available && typeof native?.call === 'function' && fileSize > thresholdBytes) {
    const staged = await stageKbFileForImport(file, { native });
    return { filename, name: displayName, filePath: staged.filePath };
  }
  return { filename, name: displayName, contentBase64: await readFileAsBase64(file) };
}
