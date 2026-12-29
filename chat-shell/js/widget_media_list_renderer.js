/* GPT-style left-thumbnail, right-text media-list qiban-widget/1 renderer (zero global document, zero innerHTML). */

import { extractChartMediaId, isSafeChartImgRef, parseRelaxedJson, sanitizeStr } from './chart_json_repair.js';
import { createDomNode, renderRichFallback } from './chart_block_controls.js';
import { openMediaLightbox } from './media_gallery_renderer.js';
import { isValidToolMediaId, resolveToolMediaUrl, toolMediaCache } from './tool_proxy_client.js';

const MEDIA_LIST_KINDS = new Set(['media-list', 'medialist', 'gallery-list', 'card-list', 'media_list']);

export function validateMediaListSpec(rawOrObj) {
  const parsed = parseRelaxedJson(rawOrObj);
  if (!parsed.ok) return { ok: false, spec: null, warnings: parsed.warnings, error: parsed.error };
  const obj = parsed.value;
  const warnings = [...parsed.warnings];
  const schema = sanitizeStr(obj.schema, 40, 'qiban-widget/1');
  if (!schema.startsWith('qiban-widget/')) {
    return { ok: false, spec: null, warnings, error: `协议不匹配：期望 qiban-widget/1，实际 ${schema}` };
  }
  const kind = sanitizeStr(obj.kind, 32).toLowerCase();
  if (kind && !MEDIA_LIST_KINDS.has(kind)) {
    return { ok: false, spec: null, warnings, error: `组件类型不匹配：期望 media-list，实际 ${kind}` };
  }

  const rawItems = Array.isArray(obj.items) ? obj.items : (Array.isArray(obj.cards) ? obj.cards : []);
  const items = rawItems.slice(0, 12).map((it, idx) => {
    if (!it || typeof it !== 'object') return null;
    const title = sanitizeStr(it.title ?? it.name ?? it.label, 80);
    const desc = sanitizeStr(it.desc ?? it.description ?? it.summary ?? it.text, 240);
    const rawImg = sanitizeStr(it.img ?? it.image ?? it.cover ?? it.thumbnail, 300);
    const img = isSafeChartImgRef(rawImg) ? rawImg : '';
    const mediaId = extractChartMediaId(img);
    if (!title && !desc && !img) return null;
    return {
      id: sanitizeStr(it.id, 32, `ml_${idx + 1}`),
      title: title || `条目 ${idx + 1}`,
      desc,
      img,
      mediaId,
      badge: sanitizeStr(it.badge ?? it.tag, 24),
      meta: sanitizeStr(it.meta ?? it.sub ?? it.source, 64)
    };
  }).filter(Boolean);

  if (!items.length) {
    return { ok: false, spec: null, warnings, error: '图文列表缺少有效 items 数据' };
  }

  return {
    ok: true,
    error: '',
    warnings,
    spec: {
      schema: 'qiban-widget/1',
      kind: 'media-list',
      title: sanitizeStr(obj.title, 72, '图文速览'),
      subtitle: sanitizeStr(obj.subtitle, 140),
      badge: sanitizeStr(obj.badge, 24),
      items
    }
  };
}

function hydrateThumbSlot(thumbEl, item, doc, { cacheMedia, resolveUrl }) {
  const mediaId = item.mediaId;
  const renderPlaceholder = label => {
    thumbEl.classList.remove('is-loaded');
    thumbEl.classList.add('is-empty');
    thumbEl.replaceChildren(createDomNode(doc, 'span', 'qw-ml-thumb-fb', label));
  };

  const bindImg = src => {
    thumbEl.classList.remove('is-empty', 'is-error');
    const img = createDomNode(doc, 'img', 'qw-ml-img');
    img.alt = item.title;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('load', () => {
      thumbEl.classList.remove('is-error');
      thumbEl.classList.add('is-loaded');
    });
    img.addEventListener('error', () => {
      thumbEl.classList.add('is-error');
      renderPlaceholder('图暂不可用');
    });
    img.addEventListener('click', e => {
      e.stopPropagation();
      openMediaLightbox(doc, { src, caption: item.title, id: mediaId || item.id });
    });
    img.src = src;
    thumbEl.replaceChildren(img);
  };

  if (mediaId && isValidToolMediaId(mediaId)) {
    thumbEl.dataset.mediaId = mediaId;
    thumbEl.replaceChildren(createDomNode(doc, 'span', 'qw-ml-thumb-fb', '加载中'));
    const fallbackUrl = resolveUrl(mediaId);
    void Promise.resolve(cacheMedia({ id: mediaId }))
      .then(res => {
        const finalUrl = resolveUrl(res?.localUrl || res?.id || mediaId) || fallbackUrl;
        if (finalUrl) bindImg(finalUrl);
        else renderPlaceholder('无配图');
      })
      .catch(() => {
        if (fallbackUrl) bindImg(fallbackUrl);
        else renderPlaceholder('加载失败');
      });
    return;
  }

  if (item.img) {
    bindImg(item.img);
  } else {
    renderPlaceholder('无图');
  }
}

export function mountMediaListWidget(hostEl, rawOrSpec, options = {}) {
  const doc = options.doc || hostEl?.ownerDocument;
  if (!hostEl || !doc) return { ok: false, error: '缺少挂载容器' };
  const validated = validateMediaListSpec(rawOrSpec);
  if (!validated.ok) {
    const rawStr = typeof rawOrSpec === 'string' ? rawOrSpec : JSON.stringify(rawOrSpec, null, 2);
    renderRichFallback(hostEl, doc, '图文列表', validated.error, rawStr);
    return { ok: false, error: validated.error };
  }

  const spec = validated.spec;
  const cacheMedia = options.cacheMedia || toolMediaCache;
  const resolveUrl = options.resolveUrl || resolveToolMediaUrl;

  const card = createDomNode(doc, 'section', 'qw-office-card qw-media-list-card');
  card.setAttribute('aria-label', spec.title);

  const head = createDomNode(doc, 'div', 'qw-office-head');
  const titleCol = createDomNode(doc, 'div', 'qw-office-title-col');
  const titleRow = createDomNode(doc, 'div', 'qw-office-title-row');
  titleRow.appendChild(createDomNode(doc, 'h4', 'qw-office-title', spec.title));
  if (spec.badge) titleRow.appendChild(createDomNode(doc, 'span', 'qw-office-badge', spec.badge));
  titleCol.appendChild(titleRow);
  if (spec.subtitle) titleCol.appendChild(createDomNode(doc, 'p', 'qw-office-sub', spec.subtitle));
  head.appendChild(titleCol);
  card.appendChild(head);

  const list = createDomNode(doc, 'div', 'qw-ml-list');
  for (const item of spec.items) {
    const row = createDomNode(doc, 'article', 'qw-ml-item');
    const thumb = createDomNode(doc, 'div', 'qw-ml-thumb');
    hydrateThumbSlot(thumb, item, doc, { cacheMedia, resolveUrl });

    const body = createDomNode(doc, 'div', 'qw-ml-body');
    const top = createDomNode(doc, 'div', 'qw-ml-top');
    top.appendChild(createDomNode(doc, 'strong', 'qw-ml-title', item.title));
    if (item.badge) top.appendChild(createDomNode(doc, 'span', 'qw-ml-badge', item.badge));
    body.appendChild(top);
    if (item.desc) body.appendChild(createDomNode(doc, 'p', 'qw-ml-desc', item.desc));
    if (item.meta) body.appendChild(createDomNode(doc, 'span', 'qw-ml-meta', item.meta));

    row.append(thumb, body);
    list.appendChild(row);
  }
  card.appendChild(list);

  hostEl.replaceChildren(card);
  return { ok: true, spec, redraw() {}, destroy() {} };
}
