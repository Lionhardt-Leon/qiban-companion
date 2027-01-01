/* Anti-410 inline image gallery hydration, chart avatar wiring & lightweight fullscreen lightbox (zero global document). */

import { isValidToolMediaId, resolveToolMediaUrl, toolMediaCache } from './tool_proxy_client.js';

function createNode(doc, tag, className = '', text = '') {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text !== '') el.textContent = text;
  return el;
}

export function openMediaLightbox(doc, { src = '', caption = '', id = '' } = {}) {
  if (!doc?.body || !src) return null;
  let overlay = doc.querySelector('.qiban-lightbox');
  if (overlay) {
    if (typeof overlay._qibanClose === 'function') overlay._qibanClose();
    else overlay.remove();
  }

  let scale = 1;
  let pinchStartDist = 0;
  let pinchStartScale = 1;

  overlay = createNode(doc, 'div', 'qiban-lightbox');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', caption || '图片预览');

  const topBar = createNode(doc, 'div', 'qiban-lightbox-bar');
  const titleEl = createNode(doc, 'span', 'qiban-lightbox-title', caption || id || '图片预览');
  const actions = createNode(doc, 'div', 'qiban-lightbox-actions');
  const btnOut = createNode(doc, 'button', 'qiban-lightbox-btn', '－');
  const btnReset = createNode(doc, 'button', 'qiban-lightbox-btn', '1×');
  const btnIn = createNode(doc, 'button', 'qiban-lightbox-btn', '＋');
  const btnClose = createNode(doc, 'button', 'qiban-lightbox-btn is-close', '关闭');
  for (const b of [btnOut, btnReset, btnIn, btnClose]) b.type = 'button';
  actions.append(btnOut, btnReset, btnIn, btnClose);
  topBar.append(titleEl, actions);

  const stage = createNode(doc, 'div', 'qiban-lightbox-stage');
  const img = createNode(doc, 'img', 'qiban-lightbox-img');
  img.src = src;
  img.alt = caption || id || '预览图';
  img.decoding = 'async';
  stage.appendChild(img);

  const applyScale = next => {
    scale = Math.max(1, Math.min(4, Math.round(next * 20) / 20));
    img.style.transform = `scale(${scale})`;
    btnReset.textContent = `${Number(scale.toFixed(1))}×`;
  };

  const close = () => {
    doc.removeEventListener?.('keydown', onKeyDown);
    overlay.remove();
  };
  overlay._qibanClose = close;
  const onKeyDown = e => {
    if (e.key === 'Escape') close();
  };

  btnIn.addEventListener('click', () => applyScale(scale + 0.5));
  btnOut.addEventListener('click', () => applyScale(scale - 0.5));
  btnReset.addEventListener('click', () => applyScale(1));
  btnClose.addEventListener('click', close);
  stage.addEventListener('click', e => {
    if (e.target === stage) close();
  });

  stage.addEventListener('touchstart', e => {
    if (e.touches?.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDist = Math.hypot(dx, dy);
      pinchStartScale = scale;
    }
  }, { passive: true });

  stage.addEventListener('touchmove', e => {
    if (e.touches?.length === 2 && pinchStartDist > 10) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      applyScale(pinchStartScale * (dist / pinchStartDist));
    }
  }, { passive: true });

  doc.addEventListener?.('keydown', onKeyDown);
  overlay.append(topBar, stage);
  doc.body.appendChild(overlay);
  return { overlay, close, setScale: applyScale, getScale: () => scale };
}

function mountSingleMediaCard(card, doc, { cacheMedia, resolveUrl, onPreview }) {
  const id = String(card.dataset.mediaId || '').trim();
  const caption = String(card.dataset.mediaCaption || '').trim();
  const frame = card.querySelector('.qiban-media-frame');
  if (!id || !isValidToolMediaId(id) || !frame) return false;

  card.dataset.mediaMounted = '1';
  card.dataset.mediaKey = `${id}|${caption}`;

  const renderLoading = () => {
    card.classList.remove('is-loaded', 'is-error');
    const sk = createNode(doc, 'div', 'qiban-media-skeleton');
    sk.append(createNode(doc, 'span', 'qiban-rich-dot'), createNode(doc, 'span', '', '缓存图片中…'));
    frame.replaceChildren(sk);
  };

  const renderError = reason => {
    card.classList.remove('is-loaded');
    card.classList.add('is-error');
    const errBox = createNode(doc, 'div', 'qiban-media-error');
    errBox.appendChild(createNode(doc, 'span', 'qiban-media-err-text', reason || '图片加载失败'));
    const retryBtn = createNode(doc, 'button', 'qiban-media-retry-btn', '重试');
    retryBtn.type = 'button';
    retryBtn.addEventListener('click', e => {
      e.stopPropagation();
      void loadImage(true);
    });
    errBox.appendChild(retryBtn);
    frame.replaceChildren(errBox);
  };

  const bindImage = src => {
    const img = createNode(doc, 'img', 'qiban-media-img');
    img.alt = caption || id;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('load', () => {
      card.classList.remove('is-error');
      card.classList.add('is-loaded');
    });
    img.addEventListener('error', () => {
      renderError('图片缓存读取失败');
    });
    img.addEventListener('click', e => {
      e.stopPropagation();
      if (typeof onPreview === 'function') {
        onPreview({ src, caption, id, doc });
      } else {
        openMediaLightbox(doc, { src, caption, id });
      }
    });
    img.src = src;
    frame.replaceChildren(img);
  };

  const loadImage = async (isRetry = false) => {
    renderLoading();
    const fallbackUrl = resolveUrl(id);
    try {
      const res = await cacheMedia({ id }, { bypassDedup: isRetry });
      const finalUrl = resolveUrl(res?.localUrl || res?.id || id) || fallbackUrl;
      if (!finalUrl) {
        renderError('图片地址无效');
        return;
      }
      bindImage(finalUrl);
    } catch {
      if (fallbackUrl && !isRetry) {
        bindImage(fallbackUrl);
      } else {
        renderError('无法获取本地缓存图');
      }
    }
  };

  void loadImage(false);
  return true;
}

export function hydrateMediaGalleries(rootEl, {
  doc = null,
  cacheMedia = toolMediaCache,
  resolveUrl = resolveToolMediaUrl,
  onPreview = null
} = {}) {
  if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return 0;
  const cards = rootEl.querySelectorAll('.qiban-media-card[data-media-id]');
  if (!cards || !cards.length) return 0;
  const ownerDoc = doc || rootEl.ownerDocument;
  if (!ownerDoc) return 0;
  let count = 0;
  for (const card of cards) {
    if (card.dataset.mediaMounted === '1') continue;
    if (mountSingleMediaCard(card, ownerDoc, { cacheMedia, resolveUrl, onPreview })) {
      count++;
    }
  }
  return count;
}

export function hydrateChartEntityAvatars(rootEl, {
  doc = null,
  cacheMedia = toolMediaCache,
  resolveUrl = resolveToolMediaUrl
} = {}) {
  if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return 0;
  const slots = rootEl.querySelectorAll('.qiban-entity-avatar[data-media-id]');
  if (!slots || !slots.length) return 0;
  const ownerDoc = doc || rootEl.ownerDocument;
  if (!ownerDoc) return 0;
  let count = 0;
  for (const slot of slots) {
    if (slot.dataset.avatarHydrated === '1') continue;
    const id = String(slot.dataset.mediaId || '').trim();
    if (!isValidToolMediaId(id)) continue;
    slot.dataset.avatarHydrated = '1';
    count++;

    const applyAvatar = src => {
      const existingDot = slot.querySelector('.qiban-entity-dot');
      const dotColor = existingDot?.style?.backgroundColor || '';
      const img = createNode(ownerDoc, 'img', 'qiban-entity-avatar-img');
      img.alt = slot.dataset.entityId || id;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => {
        const dot = createNode(ownerDoc, 'span', 'qiban-entity-dot');
        if (dotColor) dot.style.backgroundColor = dotColor;
        slot.replaceChildren(dot);
      });
      img.src = src;
      slot.replaceChildren(img);
    };

    const fallbackUrl = resolveUrl(id);
    void Promise.resolve(cacheMedia({ id }))
      .then(res => {
        const finalUrl = resolveUrl(res?.localUrl || res?.id || id) || fallbackUrl;
        if (finalUrl) applyAvatar(finalUrl);
      })
      .catch(() => {
        if (fallbackUrl) applyAvatar(fallbackUrl);
      });
  }
  return count;
}
