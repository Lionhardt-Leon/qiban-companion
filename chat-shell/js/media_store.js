/* Direct IndexedDB adapter for fritia_media_store (lossless IDB media inheritance). */

export const MEDIA_DB_NAME = 'fritia_media_store';
export const MEDIA_DB_VERSION = 1;
export const MEDIA_STORE_NAME = 'media';
export const IDB_MEDIA_PREFIX = 'idb-media:';

let dbPromise = null;
export const isMediaRef = v => typeof v === 'string' && v.startsWith(IDB_MEDIA_PREFIX) && v.length > IDB_MEDIA_PREFIX.length;
const extractId = v => (String(v || '').trim().startsWith(IDB_MEDIA_PREFIX) ? String(v).trim().slice(IDB_MEDIA_PREFIX.length) : String(v || '').trim());

function openMediaDb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB 不可用'));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(MEDIA_STORE_NAME)) req.result.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'id' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error || new Error('无法打开媒体库')); };
  });
  return dbPromise;
}

const blobToDataUrl = blob => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result || ''));
  r.onerror = () => rej(r.error || new Error('无法读取媒体文件'));
  r.readAsDataURL(blob);
});

export async function saveBlobAsMedia(blob, meta = {}) {
  const dataUrl = typeof blob === 'string' && blob.startsWith('data:') ? blob : await blobToDataUrl(blob);
  const id = String(meta.id || `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);
  const ts = Date.now();
  const rec = { id, dataUrl, name: String(meta.name || blob?.name || 'media').slice(0, 180), mime: String(meta.mime || blob?.type || 'application/octet-stream').slice(0, 120), size: Number(meta.size || blob?.size || dataUrl.length) || 0, category: String(meta.category || 'attachment').slice(0, 40), createdAt: ts, updatedAt: ts };
  const db = await openMediaDb();
  await new Promise((res, rej) => { const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite'); tx.objectStore(MEDIA_STORE_NAME).put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  return { id, dataRef: IDB_MEDIA_PREFIX + id, dataUrl, name: rec.name, mime: rec.mime, size: rec.size };
}

export async function getMediaDataUrl(refOrId) {
  const id = extractId(refOrId);
  if (!id) return '';
  try {
    const db = await openMediaDb();
    return await new Promise(res => { const req = db.transaction(MEDIA_STORE_NAME, 'readonly').objectStore(MEDIA_STORE_NAME).get(id); req.onsuccess = () => res(String(req.result?.dataUrl || '')); req.onerror = () => res(''); });
  } catch { return ''; }
}

export async function deleteMedia(refOrId) {
  const id = extractId(refOrId);
  if (!id) return false;
  try {
    const db = await openMediaDb();
    await new Promise((res, rej) => { const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite'); tx.objectStore(MEDIA_STORE_NAME).delete(id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    return true;
  } catch { return false; }
}

export async function countMediaItems() {
  if (typeof indexedDB === 'undefined') return { available: false, count: null, error: 'IndexedDB 不可用' };
  try {
    const db = await openMediaDb();
    const count = await new Promise((res, rej) => {
      const req = db.transaction(MEDIA_STORE_NAME, 'readonly').objectStore(MEDIA_STORE_NAME).count();
      req.onsuccess = () => res(Number(req.result) || 0);
      req.onerror = () => rej(req.error || new Error('统计媒体库失败'));
    });
    return { available: true, count, error: '' };
  } catch (err) {
    return { available: false, count: null, error: String(err?.message || err) };
  }
}
