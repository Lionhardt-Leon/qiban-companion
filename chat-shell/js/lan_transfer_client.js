/* Pure ESM client & formatters for temporary LAN web file transfer (zero DOM). */

const resolveNative = opts => (opts?.native !== undefined ? opts.native : globalThis.window?.QibanNative);

export function isNativeLanTransferAvailable(native = globalThis.window?.QibanNative) {
  return Boolean(native?.available && typeof native.call === 'function');
}

async function callLan(command, payload = {}, opts = {}) {
  const native = resolveNative(opts);
  if (!isNativeLanTransferAvailable(native)) {
    return {
      ok: false,
      running: false,
      lanUnavailable: true,
      lanWarning: '仅移动端栖伴 App 支持开启本机局域网网页快传。',
      inboxItems: [],
      kbRecords: [],
      error: '仅移动端栖伴 App 支持局域网网页快传。'
    };
  }
  const res = await native.call(command, payload);
  return res && typeof res === 'object' ? res : { ok: false, error: '原生接口未返回有效状态。' };
}

export const startLanTransfer = (opts = {}) => callLan('lanTransferStart', {}, opts);
export const getLanTransferStatus = (opts = {}) => callLan('lanTransferStatus', {}, opts);
export const stopLanTransfer = (opts = {}) => callLan('lanTransferStop', {}, opts);
export const rotateLanTransferPin = (opts = {}) => callLan('lanTransferRotatePin', {}, opts);
export const importLanTransferItem = (itemId, opts = {}) =>
  callLan('lanTransferImportItem', { itemId: String(itemId || '').trim() }, opts);
export const deleteLanTransferItem = (itemId, opts = {}) =>
  callLan('lanTransferDeleteItem', { itemId: String(itemId || '').trim() }, opts);
export const clearLanTransferInbox = (opts = {}) =>
  callLan('lanTransferDeleteItem', { clearAll: true }, opts);

export function formatLanBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatLanCountdown(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  if (s <= 0) return '00:00';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatPinDisplay(pin) {
  const digits = String(pin || '').replace(/\D+/g, '').slice(0, 6);
  return digits.length === 6 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : (digits || '------');
}

export function formatLanTime(tsMs) {
  const n = Number(tsMs) || 0;
  if (!n) return '';
  try {
    return new Date(n).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}
