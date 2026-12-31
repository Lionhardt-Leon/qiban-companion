/* UI hydration, streaming zero-flicker host preservation & offscreen Canvas VRAM release bridge. */

import { mountChartBlock } from './chart_block_renderer.js';
import { mountWeatherWidget } from './widget_weather_renderer.js';
import { mountChecklistWidget } from './widget_checklist_renderer.js';
import { mountFlowWidget } from './widget_flow_renderer.js';
import { mountInfoCardWidget } from './widget_info_card_renderer.js';
import { mountMediaListWidget } from './widget_media_list_renderer.js';
import { mountDocCard } from './doc_card_renderer.js';
import { parseRelaxedJson } from './chart_json_repair.js';
import { hydrateChartEntityAvatars, hydrateMediaGalleries } from './media_gallery_renderer.js';

const mountedEntries = new Map();
let resizeBound = false;
let resizeRafId = 0;
let postMountRafId = 0;
let visibilityObserver = null;

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function computeRichHostKey(host) {
  if (!host) return '';
  if (host.dataset?.richKey) return host.dataset.richKey;
  const type = String(host.dataset?.richType || '').toLowerCase();
  const rawEl = host.querySelector?.('.qiban-rich-raw');
  const rawText = rawEl ? String(rawEl.textContent || '') : '';
  return `${type}:${rawText.length}:${fnv1a32(rawText)}`;
}

function ensureVisibilityObserver() {
  if (visibilityObserver || typeof IntersectionObserver !== 'function') return visibilityObserver;
  visibilityObserver = new IntersectionObserver(entries => {
    for (const item of entries) {
      const ctrl = item.target?._qibanRichCtrl;
      if (!ctrl) continue;
      if (item.isIntersecting) {
        ctrl.restoreCanvas?.();
      } else {
        ctrl.releaseCanvas?.();
      }
    }
  }, { rootMargin: '1800px 0px', threshold: 0 });
  return visibilityObserver;
}

function untrackHost(host) {
  const entry = mountedEntries.get(host);
  if (!entry) return;
  mountedEntries.delete(host);
  visibilityObserver?.unobserve?.(host);
  entry.ctrl?.destroy?.();
}

function pruneAndRedraw() {
  for (const [host, entry] of [...mountedEntries.entries()]) {
    if (!host?.isConnected) {
      untrackHost(host);
      continue;
    }
    entry.ctrl?.redraw?.();
  }
}

function ensureResizeListener() {
  if (resizeBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  resizeBound = true;
  window.addEventListener('resize', () => {
    if (typeof requestAnimationFrame !== 'function') {
      pruneAndRedraw();
      return;
    }
    if (!resizeRafId) {
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        pruneAndRedraw();
      });
    }
  }, { passive: true });
}

function schedulePostMountMeasure() {
  if (typeof requestAnimationFrame !== 'function' || postMountRafId) return;
  postMountRafId = requestAnimationFrame(() => {
    postMountRafId = 0;
    for (const [host, entry] of mountedEntries) {
      if (host?.isConnected) entry.ctrl?.redraw?.();
    }
  });
}

function collectMountedByKey(rootEl, selector, keyOf) {
  const buckets = new Map();
  if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return buckets;
  for (const node of rootEl.querySelectorAll(selector)) {
    const key = keyOf(node);
    if (!key) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(node);
  }
  return buckets;
}

function reuseFromBuckets(nextRoot, selector, keyOf, buckets) {
  if (!buckets.size || !nextRoot || typeof nextRoot.querySelectorAll !== 'function') return 0;
  let reused = 0;
  for (const placeholder of nextRoot.querySelectorAll(selector)) {
    const key = keyOf(placeholder);
    const list = buckets.get(key);
    if (list && list.length) {
      const liveNode = list.shift();
      placeholder.replaceWith(liveNode);
      reused++;
    }
  }
  return reused;
}

export function transferMountedRichBlocks(oldRootEl, nextRootEl) {
  if (!oldRootEl || !nextRootEl) return 0;
  const richBuckets = collectMountedByKey(
    oldRootEl,
    '.qiban-rich-host[data-rich-mounted="1"]',
    n => n.dataset.richKey || computeRichHostKey(n)
  );
  const mediaBuckets = collectMountedByKey(
    oldRootEl,
    '.qiban-media-card[data-media-mounted="1"]',
    n => n.dataset.mediaKey || `${n.dataset.mediaId || ''}|${n.dataset.mediaCaption || ''}`
  );
  const reusedRich = reuseFromBuckets(
    nextRootEl,
    '.qiban-rich-host',
    computeRichHostKey,
    richBuckets
  );
  const reusedMedia = reuseFromBuckets(
    nextRootEl,
    '.qiban-media-card[data-media-id]',
    n => `${n.dataset.mediaId || ''}|${n.dataset.mediaCaption || ''}`,
    mediaBuckets
  );
  for (const unusedList of richBuckets.values()) {
    for (const stale of unusedList) untrackHost(stale);
  }
  return reusedRich + reusedMedia;
}

export function patchStreamingContentHtml(contentEl, nextHtml, options = {}) {
  if (!contentEl) return 0;
  const doc = options.doc || contentEl.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc) {
    contentEl.innerHTML = nextHtml;
    return hydrateRichBlocks(contentEl, options);
  }
  const hasMounted = Boolean(
    contentEl.querySelector?.('.qiban-rich-host[data-rich-mounted="1"], .qiban-media-card[data-media-mounted="1"]')
  );
  if (!hasMounted) {
    contentEl.innerHTML = nextHtml;
    return hydrateRichBlocks(contentEl, options);
  }
  const staged = doc.createElement('div');
  staged.innerHTML = nextHtml;
  transferMountedRichBlocks(contentEl, staged);
  contentEl.replaceChildren(...staged.childNodes);
  return hydrateRichBlocks(contentEl, options);
}

function mountWidgetByKind(host, rawText, { doc, onNotice, storage, cacheMedia, resolveUrl } = {}) {
  const parsed = parseRelaxedJson(rawText);
  const obj = parsed.ok ? parsed.value : null;
  const kind = String(obj?.kind || '').trim().toLowerCase();
  const hasMediaItems = Array.isArray(obj?.items)
    && obj.items.some(it => it && typeof it === 'object' && (it.img || it.image || it.cover));
  if (['media-list', 'medialist', 'gallery-list', 'card-list', 'media_list'].includes(kind) || (!kind && hasMediaItems)) {
    return mountMediaListWidget(host, rawText, { doc, cacheMedia, resolveUrl });
  }
  if (['checklist', 'todo', 'tasks', 'task-list'].includes(kind) || (!kind && Array.isArray(obj?.items) && !obj?.steps)) {
    return mountChecklistWidget(host, rawText, { doc, onNotice, storage });
  }
  if (['flow', 'flowchart', 'architecture', 'process', 'diagram'].includes(kind) || (!kind && (Array.isArray(obj?.steps) || Array.isArray(obj?.nodes)))) {
    return mountFlowWidget(host, rawText, { doc });
  }
  if (['info-card', 'infocard', 'info', 'comparison', 'summary-card', 'table-card', 'kpi'].includes(kind) || (!kind && (Array.isArray(obj?.columns) || Array.isArray(obj?.metrics)))) {
    return mountInfoCardWidget(host, rawText, { doc, cacheMedia, resolveUrl });
  }
  return mountWeatherWidget(host, rawText, { doc });
}

export function hydrateRichBlocks(rootEl, { onNotice, cacheMedia, resolveUrl, storage, sourceContext } = {}) {
  if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return 0;
  const doc = rootEl.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc) return 0;
  ensureResizeListener();
  const obs = ensureVisibilityObserver();
  let count = 0;
  const hosts = rootEl.querySelectorAll('.qiban-rich-host');
  for (const host of hosts) {
    if (host.dataset.richMounted === '1') continue;
    const type = String(host.dataset.richType || '').toLowerCase();
    const rawEl = host.querySelector('.qiban-rich-raw');
    const rawText = rawEl ? rawEl.textContent : '';
    const key = computeRichHostKey(host);
    let ctrl = null;
    if (type === 'qiban-chart') {
      ctrl = mountChartBlock(host, rawText, { doc, onNotice, cacheMedia, resolveUrl, sourceContext });
    } else if (type === 'qiban-widget') {
      ctrl = mountWidgetByKind(host, rawText, { doc, onNotice, storage, cacheMedia, resolveUrl });
    } else if (type === 'qiban-file') {
      ctrl = mountDocCard(host, rawText, { doc, onNotice });
    }
    if (ctrl) {
      host.dataset.richMounted = '1';
      host.dataset.richKey = key;
      host._qibanRichCtrl = ctrl;
      mountedEntries.set(host, { host, ctrl, type });
      if (type === 'qiban-chart' && obs) obs.observe(host);
      count++;
    }
  }
  hydrateChartEntityAvatars(rootEl, { doc, cacheMedia, resolveUrl });
  hydrateMediaGalleries(rootEl, { doc, cacheMedia, resolveUrl });
  if (count > 0) {
    schedulePostMountMeasure();
  }
  return count;
}

export function refreshRichBlockThemes() {
  pruneAndRedraw();
}
