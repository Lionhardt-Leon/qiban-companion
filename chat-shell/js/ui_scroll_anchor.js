/* Strict user-intent scroll anchor & monotonic streaming min-height guard (zero global document). */

export const UNPIN_DISTANCE_PX = 36;
export const REPIN_DISTANCE_PX = 24;

const stateByEl = new WeakMap();

export function distanceFromBottom(listEl) {
  if (!listEl) return 0;
  return Math.max(0, (Number(listEl.scrollHeight) || 0) - (Number(listEl.scrollTop) || 0) - (Number(listEl.clientHeight) || 0));
}

function ensureState(listEl) {
  let st = stateByEl.get(listEl);
  if (!st) {
    st = { attached: false, pinnedToBottom: true, userTouching: false, writing: false, guardUntil: 0, lastScrollTop: Number(listEl?.scrollTop) || 0 };
    stateByEl.set(listEl, st);
  }
  return st;
}

function writeScrollTop(listEl, nextTop) {
  if (!listEl) return;
  const st = ensureState(listEl);
  const clamped = Math.max(0, Number(nextTop) || 0);
  st.writing = true;
  st.guardUntil = Date.now() + 80;
  listEl.scrollTop = clamped;
  st.lastScrollTop = Number(listEl.scrollTop) || clamped;
  st.writing = false;
}

function updateIntentFromPosition(listEl, st, movedUp = false) {
  const dist = distanceFromBottom(listEl);
  if (dist > UNPIN_DISTANCE_PX || (movedUp && dist > 4)) {
    st.pinnedToBottom = false;
  } else if (!st.userTouching && dist <= REPIN_DISTANCE_PX) {
    st.pinnedToBottom = true;
  }
}

export function attachScrollAnchor(listEl) {
  if (!listEl || typeof listEl.addEventListener !== 'function') return ensureState(listEl);
  const st = ensureState(listEl);
  if (st.attached) return st;
  st.attached = true;

  listEl.addEventListener('touchstart', () => {
    st.userTouching = true;
    st.guardUntil = 0;
    if (distanceFromBottom(listEl) > UNPIN_DISTANCE_PX) st.pinnedToBottom = false;
  }, { passive: true });

  listEl.addEventListener('touchmove', () => {
    st.userTouching = true;
    st.guardUntil = 0;
    updateIntentFromPosition(listEl, st, true);
  }, { passive: true });

  const endTouch = () => {
    st.userTouching = false;
    updateIntentFromPosition(listEl, st, false);
  };
  listEl.addEventListener('touchend', endTouch, { passive: true });
  listEl.addEventListener('touchcancel', endTouch, { passive: true });

  listEl.addEventListener('wheel', e => {
    st.guardUntil = 0;
    const dy = Number(e?.deltaY) || 0;
    if (dy < 0) st.pinnedToBottom = false;
    else if (dy > 0 && distanceFromBottom(listEl) <= REPIN_DISTANCE_PX) st.pinnedToBottom = true;
  }, { passive: true });

  listEl.addEventListener('scroll', () => {
    const curTop = Number(listEl.scrollTop) || 0;
    const prevTop = st.lastScrollTop;
    st.lastScrollTop = curTop;
    if (st.writing || Date.now() < st.guardUntil) return;
    updateIntentFromPosition(listEl, st, curTop < prevTop - 1);
  }, { passive: true });

  return st;
}

export function getScrollAnchorState(listEl) {
  const st = ensureState(listEl);
  return { pinnedToBottom: st.pinnedToBottom, userTouching: st.userTouching, distanceFromBottom: distanceFromBottom(listEl) };
}

export function isScrollPinnedToBottom(listEl) {
  const st = ensureState(listEl);
  return st.pinnedToBottom && !st.userTouching;
}

export function pinScrollToBottom(listEl, { force = false } = {}) {
  if (!listEl) return false;
  const st = ensureState(listEl);
  if (force) st.pinnedToBottom = true;
  if (!st.pinnedToBottom || (!force && st.userTouching)) return false;
  writeScrollTop(listEl, listEl.scrollHeight || 0);
  return true;
}

export function captureViewportAnchor(listEl) {
  if (!listEl) return null;
  const st = ensureState(listEl);
  const top = Number(listEl.scrollTop) || 0;
  if (st.pinnedToBottom && !st.userTouching) return { pinned: true, scrollTop: top, anchorId: '', anchorOffset: 0 };
  let anchorId = '';
  let anchorOffset = 0;
  for (const row of listEl.querySelectorAll?.('article.message-row[data-message-id]') || []) {
    const rowTop = Number(row.offsetTop);
    const rowH = Number(row.offsetHeight) || 0;
    if (Number.isFinite(rowTop) && rowTop + rowH >= top) {
      anchorId = row.dataset?.messageId || '';
      anchorOffset = top - rowTop;
      break;
    }
  }
  return { pinned: false, scrollTop: top, anchorId, anchorOffset };
}

export function restoreViewportAnchor(listEl, snapshot) {
  if (!listEl) return;
  const st = ensureState(listEl);
  if (!snapshot || (snapshot.pinned && st.pinnedToBottom && !st.userTouching)) {
    pinScrollToBottom(listEl, { force: false });
    return;
  }
  let targetTop = snapshot.scrollTop;
  if (snapshot.anchorId && typeof listEl.querySelector === 'function') {
    const esc = String(snapshot.anchorId).replace(/"/g, '\\"');
    const row = listEl.querySelector(`article.message-row[data-message-id="${esc}"]`);
    if (row && Number.isFinite(Number(row.offsetTop))) {
      targetTop = Math.max(0, Number(row.offsetTop) + snapshot.anchorOffset);
    }
  }
  if (Math.abs((Number(listEl.scrollTop) || 0) - targetTop) >= 0.5) writeScrollTop(listEl, targetTop);
}

export function syncStreamingRowMinHeight(row, active = true) {
  if (!row || !row.style) return 0;
  if (!active) {
    row._qibanStreamMinH = 0;
    if (row.style.minHeight) row.style.minHeight = '';
    return 0;
  }
  const measured = Math.ceil(Number(row.offsetHeight) || Number(row.getBoundingClientRect?.()?.height) || 0);
  const nextMin = Math.max(Number(row._qibanStreamMinH) || 0, measured);
  row._qibanStreamMinH = nextMin;
  if (nextMin > 0) row.style.minHeight = `${nextMin}px`;
  return nextMin;
}
