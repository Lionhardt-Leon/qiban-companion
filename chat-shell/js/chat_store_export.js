/* On-demand full SQLite snapshot hydration for WebDAV cloud backups (zero DOM, zero live-window bloat). */

import { fetchChatStoreMessagesPage } from './chat_store_client.js';
import { getConversationPagingState, hasUnloadedHistory } from './chat_store_paging.js';
import { getChatStoreRuntimeContext } from './chat_store_sync.js';
import { normalizeAppStore, normalizeMessageRecord } from './storage.js';

const PAGE_LIMIT = 200;
const MAX_PAGES_PER_CONV = 200;

export async function loadFullStoreForExport(baseStore, {
  fetchImpl = null,
  win = null,
  locationObj = null
} = {}) {
  const store = normalizeAppStore(baseStore || {});
  const ctx = getChatStoreRuntimeContext();
  const effFetch = fetchImpl || ctx.fetchImpl || globalThis.fetch;
  const effWin = win || ctx.win || globalThis.window;
  const effLoc = locationObj !== undefined ? locationObj : ctx.locationObj;

  const messages = { ...(store.messages || {}) };
  for (const conv of store.conversations || []) {
    const cid = conv?.id;
    if (!cid || !hasUnloadedHistory(cid)) continue;
    const state = getConversationPagingState(cid);
    const localList = Array.isArray(messages[cid]) ? messages[cid] : [];
    const seenIds = new Set(localList.map(m => m?.id).filter(Boolean));
    let beforeSeq = state?.nextBeforeSeq ?? state?.oldestSeq ?? undefined;
    const olderChunks = [];
    let pages = 0;

    while (pages < MAX_PAGES_PER_CONV) {
      pages += 1;
      const payload = { convId: cid, limit: PAGE_LIMIT };
      if (Number.isFinite(Number(beforeSeq)) && Number(beforeSeq) > 0) {
        payload.beforeSeq = Math.floor(Number(beforeSeq));
      }
      const res = await fetchChatStoreMessagesPage(payload, {
        fetchImpl: effFetch,
        win: effWin,
        locationObj: effLoc
      });
      if (!res.ok) {
        throw new Error(`无法完整读取会话「${conv.title || cid}」历史记录，已中止 WebDAV 上传以免覆盖云端完整备份。`);
      }
      const page = res.data || {};
      const rows = (Array.isArray(page.messages) ? page.messages : [])
        .map(normalizeMessageRecord)
        .filter(m => m && !seenIds.has(m.id));
      for (const m of rows) seenIds.add(m.id);
      if (rows.length) olderChunks.unshift(rows);
      const nextBefore = Number.isFinite(Number(page.nextBeforeSeq)) ? Number(page.nextBeforeSeq) : null;
      if (!page.hasMore || nextBefore == null || (beforeSeq != null && nextBefore >= beforeSeq)) {
        break;
      }
      beforeSeq = nextBefore;
    }

    if (olderChunks.length) {
      messages[cid] = [...olderChunks.flat(), ...localList];
    }
  }
  return { ...store, messages };
}
