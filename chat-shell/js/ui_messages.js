/* Segmented message list (50/page), incremental single-bubble updates & delegated quiet-bubble actions. */

import { getConversationMessages } from './storage.js';
import { getConversationPagingState } from './chat_store_paging.js';
import { escapeHtml } from './markdown.js';
import { getConversationSummaryInfo } from './context_summary.js';
import { appendListPreamble, buildActionBarEl, buildLoadMoreBtnEl, buildMessageRow, buildToolCallsEl, msgSignature } from './ui_message_row.js';
import { maskStreamingState } from './state_card.js';
import { maskStreamingRpgBlocks } from './rpg_state.js';
import { renderStreamingRpHtml } from './rp_typography.js';
import { patchStreamingContentHtml, transferMountedRichBlocks } from './ui_rich_blocks.js';
import {
  attachScrollAnchor, captureViewportAnchor, pinScrollToBottom,
  restoreViewportAnchor, syncStreamingRowMinHeight
} from './ui_scroll_anchor.js';

export const MESSAGE_PAGE_SIZE = 50;
const visibleLimitByConv = new Map();
let activeMenuMsgId = '';

export function bumpVisibleMessageLimit(convId, delta = MESSAGE_PAGE_SIZE) {
  if (!convId) return;
  const cur = visibleLimitByConv.get(convId) || MESSAGE_PAGE_SIZE;
  visibleLimitByConv.set(convId, cur + Math.max(1, Math.floor(Number(delta) || MESSAGE_PAGE_SIZE)));
}

const escCss = id => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : String(id).replace(/"/g, '\\"'));

function toggleMessageMenu(listEl, mid) {
  if (!listEl) return;
  const prevId = activeMenuMsgId;
  activeMenuMsgId = prevId === mid ? '' : mid;
  for (const oldBar of listEl.querySelectorAll('.msg-action-bar')) oldBar.remove();
  for (const openRow of listEl.querySelectorAll('.message-row.is-menu-open')) openRow.classList.remove('is-menu-open');
  if (!activeMenuMsgId) return;
  const ctx = listEl._lastCtx;
  if (!ctx?.conv) return;
  const row = listEl.querySelector(`article.message-row[data-message-id="${escCss(activeMenuMsgId)}"]`);
  const msg = getConversationMessages(ctx.store, ctx.conv.id).find(m => m.id === activeMenuMsgId);
  if (!row || !msg || msg.status === 'typing') { activeMenuMsgId = ''; return; }
  row.classList.add('is-menu-open');
  const bar = buildActionBarEl(msg, row.dataset.isLastAssistant === '1', ctx.conv.type === 'group');
  row.appendChild(bar);
  const ensureVisible = () => {
    const lr = listEl.getBoundingClientRect?.(), br = bar.getBoundingClientRect?.();
    if (lr && br && br.bottom > lr.bottom - 10) {
      const dy = br.bottom - (lr.bottom - 12);
      if (typeof listEl.scrollBy === 'function') listEl.scrollBy({ top: dy, behavior: 'smooth' });
      else listEl.scrollTop += dy;
    } else if (typeof bar.scrollIntoView === 'function') {
      bar.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(ensureVisible);
  else ensureVisible();
}

export function renderMessageList(box, { store, conv, character, hydrateMedia, onOpenAssistTasks, onJumpSession, onQuickAction, onForceKbVerify, showToast, forceFull = false, preserveScroll = false } = {}) {
  if (!box) return;
  cancelPendingLiveDeltas(box);
  box._lastCtx = { store, conv, character, hydrateMedia, onOpenAssistTasks, onJumpSession, onQuickAction, onForceKbVerify, showToast };
  if (!conv) {
    activeMenuMsgId = '';
    box._renderMeta = null;
    box.classList?.toggle?.('chat-mode-assistant', false);
    box.innerHTML = '<div class="empty-state"><h2>欢迎来到栖伴新版通讯</h2><p>极简原生架构，共用现有历史记录与媒体库。</p></div>';
    return;
  }

  const isAssistant = conv.mode === 'assistant', isRpg = conv.mode === 'rpg';
  box.classList?.toggle?.('chat-mode-assistant', Boolean(isAssistant && conv.type === 'private'));
  const msgs = getConversationMessages(store, conv.id);
  const sumInfo = conv.type === 'private' ? getConversationSummaryInfo(conv, msgs) : null;
  const scenarioSig = !isAssistant && !isRpg && character?.scenario?.trim() ? character.scenario.trim().slice(0, 120) : '';
  const summarySig = sumInfo?.hasSummary ? `${sumInfo.compressedCount}:${sumInfo.updatedAt}` : '';
  const paging = getConversationPagingState(conv.id);
  const pagingSig = paging ? `${paging.hasMore ? 1 : 0}:${paging.loading ? 1 : 0}:${paging.totalCount}` : '';
  const prev = box._renderMeta;
  if (prev && prev.convId !== conv.id) visibleLimitByConv.delete(prev.convId);
  if (prev && prev.convId === conv.id && msgs.length > prev.totalCount && prev.startIdx > 0) {
    visibleLimitByConv.set(conv.id, (visibleLimitByConv.get(conv.id) || MESSAGE_PAGE_SIZE) + (msgs.length - prev.totalCount));
  }
  const limit = visibleLimitByConv.get(conv.id) || MESSAGE_PAGE_SIZE;
  const startIdx = Math.max(0, msgs.length - limit);
  const windowMsgs = msgs.slice(startIdx);
  const lastMsg = msgs.at(-1);

  // Incremental DOM patch: avoid full list teardown when same conversation only appends/updates tail bubbles.
  const canPatch = !forceFull && prev && prev.convId === conv.id && prev.mode === conv.mode &&
    prev.scenarioSig === scenarioSig && prev.summarySig === summarySig && prev.pagingSig === pagingSig &&
    prev.startIdx === startIdx && windowMsgs.length >= prev.sigs.length && prev.sigs.length > 0;

  if (canPatch) {
    let prefixMatch = true;
    const oldLen = prev.sigs.length;
    for (let i = 0; i < oldLen - 2; i++) {
      if (prev.ids[i] !== windowMsgs[i]?.id || prev.sigs[i] !== msgSignature(windowMsgs[i], windowMsgs[i].id === lastMsg?.id && windowMsgs[i].role === 'assistant')) {
        prefixMatch = false; break;
      }
    }
    if (prefixMatch) {
      const snap = captureViewportAnchor(box);
      const userAppended = windowMsgs.length > oldLen && lastMsg?.role === 'user';
      const newIds = [], newSigs = [];
      for (let i = 0; i < windowMsgs.length; i++) {
        const m = windowMsgs[i], isLastA = m.id === lastMsg?.id && m.role === 'assistant', sig = msgSignature(m, isLastA);
        newIds.push(m.id); newSigs.push(sig);
        const rowOpts = { conv, character, isAssistant, isLastAssistant: isLastA, menuOpen: activeMenuMsgId === m.id, hydrateMedia, onOpenAssistTasks, onJumpSession, onQuickAction, onForceKbVerify, showToast };
        if (i < oldLen) {
          if (prev.ids[i] !== m.id || prev.sigs[i] !== sig) {
            const oldEl = box.querySelector(`article.message-row[data-message-id="${escCss(prev.ids[i])}"]`);
            const nextEl = buildMessageRow(m, rowOpts);
            if (oldEl) { transferMountedRichBlocks(oldEl, nextEl); oldEl.replaceWith(nextEl); } else box.appendChild(nextEl);
            syncStreamingRowMinHeight(nextEl, m.status === 'typing');
          }
        } else {
          const appended = buildMessageRow(m, rowOpts);
          box.appendChild(appended);
          syncStreamingRowMinHeight(appended, m.status === 'typing');
        }
      }
      box._renderMeta = { convId: conv.id, mode: conv.mode, scenarioSig, summarySig, pagingSig, startIdx, totalCount: msgs.length, ids: newIds, sigs: newSigs };
      if (!preserveScroll) {
        if (userAppended) pinScrollToBottom(box, { force: true });
        else restoreViewportAnchor(box, snap);
      }
      return;
    }
  }

  if (prev?.convId !== conv.id) activeMenuMsgId = '';
  box.innerHTML = '';
  const isEmpty = appendListPreamble(box, { conv, character, store, scenarioSig, sumInfo, isAssistant, isRpg, msgs, paging });
  if (isEmpty) {
    box._renderMeta = { convId: conv.id, mode: conv.mode, scenarioSig, summarySig, pagingSig, startIdx: 0, totalCount: 0, ids: [], sigs: [] };
    return;
  }
  const moreBtn = buildLoadMoreBtnEl({ startIdx, loadedCount: msgs.length, paging, pageSize: MESSAGE_PAGE_SIZE });
  if (moreBtn) box.appendChild(moreBtn);
  const frag = document.createDocumentFragment();
  const ids = [], sigs = [];
  for (const m of windowMsgs) {
    const isLastA = m.id === lastMsg?.id && m.role === 'assistant';
    ids.push(m.id); sigs.push(msgSignature(m, isLastA));
    frag.appendChild(buildMessageRow(m, { conv, character, isAssistant, isLastAssistant: isLastA, menuOpen: activeMenuMsgId === m.id, hydrateMedia, onOpenAssistTasks, onJumpSession, onQuickAction, onForceKbVerify, showToast }));
  }
  box.appendChild(frag);
  box._renderMeta = { convId: conv.id, mode: conv.mode, scenarioSig, summarySig, pagingSig, startIdx, totalCount: msgs.length, ids, sigs };
  if (!preserveScroll) pinScrollToBottom(box, { force: prev?.convId !== conv.id });
}

const pendingLiveDeltas = new Map();
let liveRafId = 0;

function cancelPendingLiveDeltas(listEl = null) {
  if (!listEl) pendingLiveDeltas.clear();
  else for (const [mid, entry] of pendingLiveDeltas) if (!entry.listEl || entry.listEl === listEl) pendingLiveDeltas.delete(mid);
  if (!pendingLiveDeltas.size && liveRafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(liveRafId);
    liveRafId = 0;
  }
}

function flushLiveDeltas() {
  liveRafId = 0;
  if (!pendingLiveDeltas.size) return;
  const entries = [...pendingLiveDeltas.entries()];
  pendingLiveDeltas.clear();
  // Read phase before any DOM mutation to capture viewport anchor & avoid forced reflow.
  const anchors = new Map();
  for (const [, { listEl }] of entries) {
    if (listEl && !anchors.has(listEl)) anchors.set(listEl, captureViewportAnchor(listEl));
  }
  // Write phase: mutate all pending streaming bubbles in a single frame batch.
  for (const [mid, { delta, listEl }] of entries) {
    const row = (listEl || document).querySelector(`article.message-row[data-message-id="${escCss(mid)}"]`);
    if (!row) continue;
    const bubble = row.querySelector('.msg-bubble'), content = row.querySelector('.message-content');
    if (!bubble || !content) continue;
    if (delta.toolCalls?.length) {
      const ctx = listEl?._lastCtx || {};
      const oldTools = bubble.querySelector('.tool-call-list');
      const nextTools = buildToolCallsEl(delta.toolCalls, { onOpenAssistTasks: ctx.onOpenAssistTasks, onJumpSession: ctx.onJumpSession, showToast: ctx.showToast });
      if (oldTools && nextTools) oldTools.replaceWith(nextTools);
      else if (nextTools) bubble.prepend(nextTools);
    }
    if (delta.reasoning) {
      let det = bubble.querySelector('.reasoning-box');
      if (!det) { det = document.createElement('details'); det.className = 'reasoning-box'; det.innerHTML = '<summary></summary><div class="reasoning-body"></div>'; bubble.prepend(det); }
      det.querySelector('summary').textContent = `思考中…（${delta.reasoning.length} 字）`;
      det.querySelector('.reasoning-body').textContent = delta.reasoning;
    } else if (!delta.text && delta.reasoningLen > 0) {
      let pill = content.querySelector('.qiban-thinking-live');
      if (!pill) { content.innerHTML = '<span class="qiban-thinking-live"></span>'; pill = content.querySelector('.qiban-thinking-live'); }
      if (pill) pill.textContent = `思考中…（已思考 ${delta.reasoningLen} 字）`;
    }
    if (delta.text) {
      const convMode = listEl?._lastCtx?.conv?.mode, isAssist = convMode === 'assistant';
      const masked = isAssist ? String(delta.text) : (convMode === 'rpg' ? maskStreamingRpgBlocks(delta.text) : maskStreamingState(delta.text));
      const nextText = masked.replace(/\[(?:sticker|expr|expression):[^\]]*\]/gi, '').trimStart() || masked;
      if (content._lastLiveRaw !== nextText) {
        content._lastLiveRaw = nextText;
        patchStreamingContentHtml(content, renderStreamingRpHtml(nextText, { isAssistant: isAssist }), { onNotice: listEl?._lastCtx?.showToast });
      }
    }
    syncStreamingRowMinHeight(row, true);
  }
  for (const [listEl, snap] of anchors) restoreViewportAnchor(listEl, snap);
}

export function updateLiveMessageDelta(mid, delta, listEl) {
  if (!mid || !delta) return;
  pendingLiveDeltas.set(mid, { delta, listEl });
  if (typeof requestAnimationFrame !== 'function') { flushLiveDeltas(); return; }
  if (!liveRafId) liveRafId = requestAnimationFrame(flushLiveDeltas);
}

export function bindMessageListEvents(listEl, { onCopyCode, onSwipe, onAction, onOpenSummary, onLoadEarlier } = {}) {
  if (!listEl) return;
  attachScrollAnchor(listEl);
  let lpTimer = 0, lpStartX = 0, lpStartY = 0, lpFired = false, lastScrollTop = 0;
  const clearLp = () => { clearTimeout(lpTimer); lpTimer = 0; };
  const triggerLoadEarlier = () => {
    const ctx = listEl._lastCtx;
    if (!ctx?.conv) return;
    const msgs = getConversationMessages(ctx.store, ctx.conv.id);
    const curLim = visibleLimitByConv.get(ctx.conv.id) || MESSAGE_PAGE_SIZE;
    if (msgs.length > curLim) {
      const prevH = listEl.scrollHeight, prevTop = listEl.scrollTop;
      visibleLimitByConv.set(ctx.conv.id, curLim + MESSAGE_PAGE_SIZE);
      renderMessageList(listEl, { ...ctx, forceFull: true, preserveScroll: true });
      listEl.scrollTop = prevTop + (listEl.scrollHeight - prevH);
      return;
    }
    const paging = getConversationPagingState(ctx.conv.id);
    if (paging?.hasMore && !paging.loading && typeof onLoadEarlier === 'function') {
      const btn = listEl.querySelector('[data-load-earlier]');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '正在加载更早消息…';
      }
      void onLoadEarlier(ctx.conv.id);
    }
  };
  listEl.addEventListener('scroll', () => {
    const top = listEl.scrollTop;
    const movingUp = top < lastScrollTop;
    lastScrollTop = top;
    if (movingUp && top <= 80 && listEl.scrollHeight > listEl.clientHeight + 40) {
      triggerLoadEarlier();
    }
  }, { passive: true });
  listEl.addEventListener('touchstart', e => {
    const row = e.target.closest?.('article.message-row[data-message-id]');
    if (!row || e.target.closest?.('button,a,summary,input,canvas,label,.qiban-rich-host,.qiban-media-card,.qiban-sources-bar,.qiban-guard-banner')) return;
    const t = e.touches?.[0]; if (!t) return;
    lpStartX = t.clientX; lpStartY = t.clientY; lpFired = false;
    clearLp();
    lpTimer = setTimeout(() => { lpFired = true; toggleMessageMenu(listEl, row.dataset.messageId); }, 480);
  }, { passive: true });
  listEl.addEventListener('touchmove', e => {
    if (!lpTimer) return;
    const t = e.touches?.[0];
    if (t && Math.hypot(t.clientX - lpStartX, t.clientY - lpStartY) > 10) clearLp();
  }, { passive: true });
  listEl.addEventListener('touchend', clearLp, { passive: true });
  listEl.addEventListener('touchcancel', clearLp, { passive: true });

  listEl.onclick = async e => {
    if (lpFired) { lpFired = false; return; }
    if (e.target.closest?.('[data-open-summary]')) { onOpenSummary?.(); return; }
    if (e.target.closest?.('[data-load-earlier]')) {
      triggerLoadEarlier();
      return;
    }
    const copyBtn = e.target.closest?.('[data-copy-code]');
    if (copyBtn) { await onCopyCode?.(copyBtn.closest('.md-code-block')?.querySelector('code')?.textContent || '', copyBtn); return; }
    const swipeBtn = e.target.closest?.('[data-swipe]');
    if (swipeBtn && !swipeBtn.disabled) { onSwipe?.(swipeBtn.dataset.mid, Number(swipeBtn.dataset.swipe) || 0); return; }
    const actBtn = e.target.closest?.('[data-act]');
    if (actBtn) { const act = actBtn.dataset.act, mid = actBtn.dataset.mid; toggleMessageMenu(listEl, ''); void onAction?.(act, mid); return; }
    const menuBtn = e.target.closest?.('[data-msg-menu]');
    if (menuBtn) { toggleMessageMenu(listEl, menuBtn.dataset.msgMenu); return; }
    const bubble = e.target.closest?.('.msg-bubble');
    if (bubble && !e.target.closest?.('a,button,summary,details,input,canvas,label,.qiban-rich-host,.qiban-media-card,.qiban-sources-bar,.qiban-guard-banner')) {
      if (!window.getSelection?.()?.toString()) {
        const row = bubble.closest('article.message-row[data-message-id]');
        if (row) toggleMessageMenu(listEl, row.dataset.messageId);
      }
      return;
    }
    if (activeMenuMsgId) toggleMessageMenu(listEl, '');
  };
}
