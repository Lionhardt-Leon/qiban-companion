/* Thin UI bridge for SQLite on-demand conversation loading, scroll-anchored paging & toast notices. */

import { saveAppStore } from './storage.js';
import { isChatStoreActive, setChatStoreNoticeHandler } from './chat_store_sync.js';
import { ensureConversationLoaded, loadEarlierMessagesForConversation } from './chat_store_hydrate.js';
import {
  DEFAULT_PAGE_SIZE,
  getActiveConversationEpoch,
  getConversationPagingState,
  markActiveConversationSwitch,
  needsInitialConversationLoad
} from './chat_store_paging.js';
import { bumpVisibleMessageLimit, renderMessageList } from './ui_messages.js';

export function createChatStoreUiBridge({
  getStore,
  setStore,
  getListEl,
  activeConv,
  convChar,
  hydrateMedia,
  renderAll,
  showToast
} = {}) {
  if (typeof showToast === 'function') {
    setChatStoreNoticeHandler(showToast);
  }
  let drawerPersistTimer = 0;

  function flushPendingDrawerSave() {
    if (!drawerPersistTimer) return;
    clearTimeout(drawerPersistTimer);
    drawerPersistTimer = 0;
    const cur = getStore?.();
    if (cur) setStore?.(saveAppStore(cur));
  }

  function commitConversationSwitch(nextStore, { animating = false } = {}) {
    if (animating && !isChatStoreActive()) {
      setStore?.(nextStore);
      clearTimeout(drawerPersistTimer);
      drawerPersistTimer = setTimeout(() => {
        drawerPersistTimer = 0;
        const cur = getStore?.();
        if (cur) setStore?.(saveAppStore(cur));
      }, 240);
    } else {
      clearTimeout(drawerPersistTimer);
      drawerPersistTimer = 0;
      setStore?.(saveAppStore(nextStore));
    }
    onConversationActivated(nextStore.activeConversationId);
  }

  function renderEarlierWithScrollAnchor(convId, addedCount) {
    const listEl = getListEl?.();
    const conv = activeConv?.();
    if (!listEl || !conv || conv.id !== convId) return;
    const prevH = listEl.scrollHeight;
    const prevTop = listEl.scrollTop;
    if (addedCount > 0) {
      bumpVisibleMessageLimit(convId, addedCount);
    }
    renderMessageList(listEl, {
      store: getStore?.(),
      conv,
      character: convChar?.(conv),
      hydrateMedia,
      forceFull: true,
      preserveScroll: true
    });
    const nextH = listEl.scrollHeight;
    listEl.scrollTop = Math.max(0, prevTop + (nextH - prevH));
  }

  function onConversationActivated(convId) {
    if (!convId) return;
    const { epoch } = markActiveConversationSwitch(convId);
    if (!isChatStoreActive()) return;
    flushPendingDrawerSave();
    if (!needsInitialConversationLoad(convId, getStore?.())) return;
    void ensureConversationLoaded(convId, { expectedEpoch: epoch }).then(res => {
      if (!res?.ok || res.staleEpoch) return;
      if (activeConv?.()?.id !== convId) return;
      if (res.store) setStore?.(res.store);
      renderAll?.();
    });
  }

  async function onLoadEarlier(convId) {
    if (!isChatStoreActive() || !convId) return false;
    const cursor = getConversationPagingState(convId);
    if (!cursor?.hasMore || cursor.loading) return false;
    const { epoch } = getActiveConversationEpoch();
    const res = await loadEarlierMessagesForConversation(convId, {
      limit: DEFAULT_PAGE_SIZE,
      expectedEpoch: epoch
    });
    if (!res?.ok || res.staleEpoch) return false;
    if (activeConv?.()?.id !== convId) return false;
    if (res.store) setStore?.(res.store);
    renderEarlierWithScrollAnchor(convId, res.addedCount || 0);
    return (res.addedCount || 0) > 0;
  }

  return {
    flushPendingDrawerSave,
    commitConversationSwitch,
    onConversationActivated,
    onLoadEarlier
  };
}
