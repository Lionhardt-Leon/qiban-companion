/* Pure ESM Web / Node offline in-memory fallback catalog for QibanOfficeFiles (zero DOM). */

const ALLOWED_EXTS = new Set(['docx', 'xlsx', 'zip', 'txt', 'md', 'csv', 'json', 'pdf', 'png']);
const MAX_MEM_BYTES = 32 * 1024 * 1024;
const CAT_MAP = { docx: 'word', xlsx: 'excel', zip: 'zip', txt: 'text', md: 'text' };
const MIME_MAP = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip', txt: 'text/plain;charset=utf-8', md: 'text/markdown;charset=utf-8',
  csv: 'text/csv;charset=utf-8', json: 'application/json;charset=utf-8', pdf: 'application/pdf', png: 'image/png'
};

let memSeq = 1;
const memCatalog = new Map();

export function resetMemoryOfficeFiles() {
  memCatalog.clear();
  memSeq = 1;
}

function totals() {
  let totalBytes = 0;
  for (const r of memCatalog.values()) totalBytes += r.item.sizeBytes;
  return { totalCount: memCatalog.size, totalBytes };
}

export function dispatchMemoryOfficeFiles(command, payload = {}) {
  const id = String(payload?.id || '').trim();
  if (command === 'officeFilesSave') {
    const raw = String(payload.fileName || payload.filename || '').trim();
    if (!raw || raw.length > 140 || /[/\\]|\.\.|[\u0000-\u001f\u007f]/.test(raw)) {
      throw new Error('文件名无效或包含路径穿越字符');
    }
    const dot = raw.lastIndexOf('.');
    const stem = dot > 0 ? raw.slice(0, dot).trim() : '';
    const ext = dot > 0 ? raw.slice(dot + 1).toLowerCase() : '';
    if (!stem || !ALLOWED_EXTS.has(ext)) throw new Error(`不支持的办公文件格式：.${ext}`);
    const used = new Set(['manifest.json', ...[...memCatalog.values()].map(r => r.item.fileName.toLowerCase())]);
    let fileName = `${stem}.${ext}`;
    let seq = 2;
    while (used.has(fileName.toLowerCase())) fileName = `${stem} (${seq++}).${ext}`;
    const base64 = typeof payload.base64 === 'string' && payload.base64 ? payload.base64.replace(/^data:[^,]+,/, '') : '';
    const text = typeof payload.text === 'string' ? payload.text : '';
    const sizeBytes = base64 ? Math.floor((base64.replace(/=+$/, '').length * 3) / 4) : new TextEncoder().encode(text).length;
    if (sizeBytes > MAX_MEM_BYTES) throw new Error('文件超过 32 MiB 硬顶限制');
    const item = {
      id: `mem_of_${memSeq++}`, fileName, ext, category: CAT_MAP[ext] || 'chart',
      mimeType: String(payload.mimeType || '').trim() || MIME_MAP[ext] || 'application/octet-stream',
      sizeBytes, createdAt: Number(payload.createdAt) || Date.now(),
      conversationId: String(payload.conversationId || '').slice(0, 120),
      conversationTitle: String(payload.conversationTitle || '').slice(0, 120),
      messageId: String(payload.messageId || '').slice(0, 120),
      source: ['docgen', 'chart', 'manual'].includes(payload.source) ? payload.source : 'docgen',
      summary: String(payload.summary || '').slice(0, 240)
    };
    memCatalog.set(item.id, { item, base64, text });
    return { ok: true, item, ...totals() };
  }
  if (command === 'officeFilesList') {
    const cat = String(payload?.category || '').toLowerCase().trim();
    const q = String(payload?.query || '').toLowerCase().trim();
    const items = [...memCatalog.values()].map(r => r.item).sort((a, b) => b.createdAt - a.createdAt)
      .filter(it => (!cat || cat === 'all' || it.category === cat)
        && (!q || it.fileName.toLowerCase().includes(q) || it.conversationTitle.toLowerCase().includes(q) || it.ext.includes(q)));
    return { ok: true, items, ...totals() };
  }
  if (command === 'officeFilesRead' || command === 'officeFilesShare') {
    const rec = memCatalog.get(id);
    if (!rec) throw new Error('未找到该办公文件');
    return {
      ok: true, shared: false, fallbackDownload: true,
      item: rec.item, mimeType: rec.item.mimeType, base64: rec.base64,
      ...(rec.text ? { text: rec.text } : {})
    };
  }
  if (command === 'officeFilesRename') {
    const rec = memCatalog.get(id);
    if (!rec) throw new Error('未找到该办公文件');
    const raw = String(payload.fileName || payload.filename || '').trim();
    if (!raw || raw.length > 140 || /[/\\]|\.\.|[\u0000-\u001f\u007f]/.test(raw)) {
      throw new Error('文件名无效或包含路径穿越字符');
    }
    const candidate = raw.includes('.') ? raw : `${raw}.${rec.item.ext}`;
    if (candidate.length > 140) {
      throw new Error('文件名无效或超过 140 字符长度限制。');
    }
    const dot = candidate.lastIndexOf('.');
    const stem = dot > 0 ? candidate.slice(0, dot).trim() : '';
    const ext = dot > 0 ? candidate.slice(dot + 1).toLowerCase() : '';
    if (!stem) throw new Error('文件名无效，请输入有效的名称。');
    if (ext !== rec.item.ext) throw new Error(`重命名时不能修改文件扩展名（当前为 .${rec.item.ext}）。`);
    const nextName = `${stem}.${rec.item.ext}`;
    if (nextName === rec.item.fileName) return { ok: true, entry: rec.item, item: rec.item, ...totals() };
    const lowerNext = nextName.toLowerCase();
    if (lowerNext === 'manifest.json' || [...memCatalog.values()].some(r => r.item.id !== id && r.item.fileName.toLowerCase() === lowerNext)) {
      throw new Error('同名文件已存在，请换一个名称。');
    }
    rec.item = { ...rec.item, fileName: nextName };
    return { ok: true, entry: rec.item, item: rec.item, ...totals() };
  }
  if (command === 'officeFilesDelete') return { ok: true, deleted: memCatalog.delete(id), id, ...totals() };
  const cleared = memCatalog.size;
  memCatalog.clear();
  return { ok: true, cleared, totalCount: 0, totalBytes: 0 };
}
