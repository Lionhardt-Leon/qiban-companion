/* Chart card chrome builders: entity legend & PNG/CSV export button binding (zero global document). */

import { extractChartMediaId } from './chart_json_repair.js';
import { buildChartCsv, createDomNode, exportChartCsv, exportChartPng } from './chart_block_controls.js';
import { openMediaLightbox } from './media_gallery_renderer.js';
import { isValidToolMediaId, resolveToolMediaUrl, toolMediaCache } from './tool_proxy_client.js';
import { saveOfficeFile } from './office_files_client.js';

export function buildCardHeroBanner(doc, {
  imgRef = '', title = '插图', cacheMedia = toolMediaCache, resolveUrl = resolveToolMediaUrl
} = {}) {
  const ref = String(imgRef || '').trim();
  if (!ref || !doc) return null;
  const banner = createDomNode(doc, 'div', 'qw-hero-banner');
  const mediaId = extractChartMediaId(ref);

  const mountImg = src => {
    const img = createDomNode(doc, 'img', 'qw-hero-img');
    img.alt = title || mediaId || '卡片插图';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => {
      banner.hidden = true;
    });
    img.addEventListener('click', e => {
      e.stopPropagation();
      openMediaLightbox(doc, { src, caption: title, id: mediaId });
    });
    img.src = src;
    banner.replaceChildren(img);
  };

  if (mediaId && isValidToolMediaId(mediaId)) {
    banner.dataset.mediaId = mediaId;
    banner.replaceChildren(createDomNode(doc, 'span', 'qw-hero-status', '加载配图中…'));
    const fallbackUrl = resolveUrl(mediaId);
    void Promise.resolve(cacheMedia({ id: mediaId }))
      .then(res => {
        const finalUrl = resolveUrl(res?.localUrl || res?.id || mediaId) || fallbackUrl;
        if (finalUrl) mountImg(finalUrl);
        else banner.hidden = true;
      })
      .catch(() => {
        if (fallbackUrl) mountImg(fallbackUrl);
        else banner.hidden = true;
      });
    return banner;
  }

  mountImg(ref);
  return banner;
}

export function buildEntityLegend(doc, spec, onToggleEntity) {
  const legend = createDomNode(doc, 'div', 'qiban-chart-legend');
  const legendBtns = new Map();
  for (const ent of spec.entities) {
    const item = createDomNode(doc, 'button', 'qiban-entity-chip');
    item.type = 'button';
    item.dataset.entityId = ent.id;
    const avatarSlot = createDomNode(doc, 'span', 'qiban-entity-avatar');
    avatarSlot.dataset.entityId = ent.id;
    const mediaId = extractChartMediaId(ent.img);
    if (mediaId) {
      avatarSlot.dataset.mediaId = mediaId;
      avatarSlot.classList.add('has-avatar');
      avatarSlot.appendChild(createDomNode(doc, 'span', 'qiban-entity-dot'));
    } else if (ent.img) {
      avatarSlot.classList.add('has-avatar');
      const img = createDomNode(doc, 'img', 'qiban-entity-avatar-img');
      img.src = ent.img;
      img.alt = ent.name;
      img.loading = 'lazy';
      img.decoding = 'async';
      avatarSlot.appendChild(img);
    } else {
      avatarSlot.appendChild(createDomNode(doc, 'span', 'qiban-entity-dot'));
    }
    item.append(avatarSlot, createDomNode(doc, 'span', 'qiban-entity-name', ent.name));
    item.addEventListener('click', () => onToggleEntity(ent.id));
    legendBtns.set(ent.id, item);
    legend.appendChild(item);
  }
  return { legend, legendBtns };
}

function archiveChartExportSilently(payload, sourceContext = null, archiveFn = saveOfficeFile) {
  if (typeof archiveFn !== 'function') return;
  try {
    void Promise.resolve(archiveFn({
      ...payload,
      conversationId: String(sourceContext?.conversationId || ''),
      conversationTitle: String(sourceContext?.conversationTitle || ''),
      messageId: String(sourceContext?.messageId || ''),
      source: 'chart'
    })).catch(() => {});
  } catch {}
}

export function buildChartExportButtons(doc, { spec, state, canvas, redraw, onNotice, sourceContext = null, archiveFile = saveOfficeFile }) {
  const exportWrap = createDomNode(doc, 'div', 'qiban-chart-exports');
  const btnPng = createDomNode(doc, 'button', 'qiban-chart-export-btn', 'PNG');
  btnPng.type = 'button';
  const btnCsv = createDomNode(doc, 'button', 'qiban-chart-export-btn', 'CSV');
  btnCsv.type = 'button';
  exportWrap.append(btnPng, btnCsv);

  btnPng.addEventListener('click', () => {
    if (state.view === 'table' || state.offscreen) {
      state.offscreen = false;
      if (state.view === 'table') state.view = spec.views.find(v => v !== 'table') || 'bar';
      redraw();
    }
    const res = exportChartPng(canvas, spec.title, doc);
    if (res.ok && res.dataUrl) {
      const b64 = res.dataUrl.includes(',') ? res.dataUrl.slice(res.dataUrl.indexOf(',') + 1) : res.dataUrl;
      archiveChartExportSilently({ fileName: res.filename, mimeType: 'image/png', base64: b64, summary: `图表截图 · ${spec.title}` }, sourceContext, archiveFile);
    }
    const finish = ok => {
      btnPng.textContent = ok ? '已存 PNG' : '导出失败';
      onNotice?.(ok ? `已导出 ${res.filename}` : '当前环境不支持 PNG 导出');
      setTimeout(() => { btnPng.textContent = 'PNG'; }, 1500);
    };
    if (res.promise) res.promise.then(() => finish(true), () => finish(Boolean(res.fallback?.())));
    else finish(res.ok);
  });

  btnCsv.addEventListener('click', () => {
    const csv = buildChartCsv(spec, state.evaluated, state.controls);
    const res = exportChartCsv(csv, spec.title, doc);
    if (res.ok && csv) {
      archiveChartExportSilently({ fileName: res.filename, mimeType: 'text/csv;charset=utf-8', text: csv, summary: `图表数据 · ${spec.title}` }, sourceContext, archiveFile);
    }
    const finish = ok => {
      btnCsv.textContent = ok ? '已存 CSV' : '导出失败';
      onNotice?.(ok ? `已导出 ${res.filename}` : 'CSV 导出失败');
      setTimeout(() => { btnCsv.textContent = 'CSV'; }, 1500);
    };
    if (res.promise) res.promise.then(() => finish(true), () => finish(Boolean(res.fallback?.())));
    else finish(res.ok);
  });

  return { exportWrap, btnPng, btnCsv };
}
