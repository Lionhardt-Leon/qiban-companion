/* Pure ESM client for QibanOfficeFiles native bridge with Web/Node memory fallback (zero DOM). */

import { dispatchMemoryOfficeFiles, resetMemoryOfficeFiles } from './office_files_memory_fallback.js';

export { resetMemoryOfficeFiles };

export function isNativeOfficeFilesAvailable(native = globalThis.window?.QibanNative) {
  return Boolean(
    native?.available
    && typeof native.call === 'function'
    && native.supportsOfficeFiles !== false
  );
}

async function callOffice(command, payload = {}, opts = {}) {
  const native = opts?.native !== undefined ? opts.native : globalThis.window?.QibanNative;
  if (isNativeOfficeFilesAvailable(native)) {
    const res = await native.call(command, payload);
    if (res && typeof res === 'object') return res;
  }
  return dispatchMemoryOfficeFiles(command, payload);
}

export function saveOfficeFile(payload = {}, opts = {}) {
  return callOffice('officeFilesSave', payload, opts);
}

export function listOfficeFiles(filter = {}, opts = {}) {
  return callOffice('officeFilesList', filter, opts);
}

export function readOfficeFile(id, opts = {}) {
  return callOffice('officeFilesRead', { id: String(id || '').trim() }, opts);
}

export function shareOfficeFile(id, opts = {}) {
  return callOffice('officeFilesShare', { id: String(id || '').trim() }, opts);
}

export function deleteOfficeFile(id, opts = {}) {
  return callOffice('officeFilesDelete', { id: String(id || '').trim() }, opts);
}

export function renameOfficeFile(id, fileName, opts = {}) {
  return callOffice('officeFilesRename', {
    id: String(id || '').trim(),
    fileName: String(fileName || '').trim()
  }, opts);
}

export function clearOfficeFiles(opts = {}) {
  return callOffice('officeFilesClear', {}, opts);
}
