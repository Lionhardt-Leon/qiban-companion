/* Read-only Request Payload & KV-Cache Inspector sheet (strictly credential-free). */

import { getLastRequestSnapshot } from './llm_request.js';
import { escapeHtml } from './markdown.js';

function formatMessageText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map(p => (p?.type === 'image_url' ? `[图片: ${p.image_url?.url || ''}]` : (p?.text || JSON.stringify(p)))).join('\n');
  }
  return String(content ?? '');
}

function renderUsageSection(usage) {
  if (!usage) {
    return '<div class="card-section"><h3>Token 与 KV-Cache 统计</h3><p class="hint-text">本次响应未返回 Token / 缓存统计字段（部分第三方中转或本地模型不回传 usage）。</p></div>';
  }
  const hitRate = usage.cache_hit_rate;
  const hitLabel = hitRate != null ? `${hitRate}%` : '—';
  const barHtml = hitRate != null
    ? `<div class="cache-bar"><div class="cache-bar-fill" style="transform:scaleX(${(Math.max(0, Math.min(100, hitRate)) / 100).toFixed(4)})"></div></div>`
    : '';
  return `<div class="card-section">
    <h3>Token 与 KV-Cache 统计</h3>
    <div class="stat-grid">
      <div class="stat-card"><span class="hint-text">Prompt</span><strong>${usage.prompt_tokens ?? '—'}</strong></div>
      <div class="stat-card"><span class="hint-text">Completion</span><strong>${usage.completion_tokens ?? '—'}</strong></div>
      <div class="stat-card"><span class="hint-text">Cache 命中</span><strong>${usage.prompt_cache_hit_tokens ?? '—'}</strong></div>
      <div class="stat-card"><span class="hint-text">命中率估算</span><strong>${hitLabel}</strong></div>
    </div>
    ${barHtml}
  </div>`;
}

export function openInspectorModal(modal, { showToast } = {}) {
  if (!modal) return;
  const snap = getLastRequestSnapshot();
  if (!snap) {
    modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="发包与缓存透视">
      <div class="sheet-head"><h2>发包原文 &amp; KV-Cache 透视</h2><button type="button" class="btn" data-close>关闭</button></div>
      <div class="sheet-body"><p class="hint-text">尚未产生模型请求。发送一条消息、重生成或续写后，可在此查看完整发包消息、Depth 0 注入位置与 KV-Cache 命中率（仅内存缓存，不含任何 API Key）。</p></div>
    </div>`;
    modal.onclick = e => { if (e.target === modal || e.target.closest?.('[data-close]')) modal.hidden = true; };
    modal.hidden = false;
    return;
  }

  const jsonText = JSON.stringify(snap, null, 2);
  const paramPills = Object.entries(snap.params || {}).map(([k, v]) =>
    `<span class="conv-item-badge">${escapeHtml(k)}: ${escapeHtml(typeof v === 'object' ? JSON.stringify(v) : String(v))}</span>`
  ).join('');

  const msgRows = (snap.messages || []).map((m, i) => {
    const body = formatMessageText(m.content);
    return `<details class="msg-inspect-item" ${i === 0 || i === snap.messages.length - 1 ? 'open' : ''}>
      <summary><span class="role-tag role-${escapeHtml(m.role)}">${escapeHtml(m.role)}</span><span>#${i + 1} · ${body.length} 字</span></summary>
      <pre class="json-pre">${escapeHtml(body)}</pre>
    </details>`;
  }).join('');

  const modelDisplay = snap.actualModel && snap.actualModel !== snap.model ? `${snap.model}->${snap.actualModel}` : (snap.actualModel || snap.model);
  const mismatchBadge = snap.actualModel && snap.actualModel !== snap.model ? ' <span class="mode-badge">⚠️ 实际返回与请求模型不一致</span>' : '';

  modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="发包与缓存透视">
    <div class="sheet-head">
      <h2>发包 &amp; KV-Cache 透视</h2>
      <div class="row-inline"><button type="button" class="btn btn-primary" data-copy-json>复制 JSON</button><button type="button" class="btn" data-close>关闭</button></div>
    </div>
    <div class="sheet-body">
      <div class="card-section">
        <h3>最近一次请求摘要（已脱敏 · 仅内存）</h3>
        <div class="hint-text"><strong>URL：</strong>${escapeHtml(snap.url)}</div>
        <div class="hint-text"><strong>模型：</strong>${escapeHtml(modelDisplay)}${snap.proOverride ? ' <span class="mode-badge">⚡ 本轮 Pro 覆盖</span>' : ''}${mismatchBadge} · <strong>协议：</strong>${escapeHtml(snap.protocol)} · <strong>状态：</strong>${escapeHtml(snap.status)}${snap.httpStatus ? ` (${snap.httpStatus})` : ''}${snap.durationMs != null ? ` · ${snap.durationMs}ms` : ''}</div>
        <div class="row-inline">${paramPills || '<span class="hint-text">无额外采样参数</span>'}</div>
      </div>
      ${renderUsageSection(snap.usage)}
      <div class="card-section">
        <h3>完整 messages 数组（${(snap.messages || []).length} 条）</h3>
        ${msgRows}
      </div>
      <details class="card-section">
        <summary style="cursor:pointer;font-size:13px;font-weight:600">原始只读 JSON 快照</summary>
        <pre class="json-pre">${escapeHtml(jsonText)}</pre>
      </details>
    </div>
  </div>`;

  modal.onclick = async e => {
    if (e.target === modal || e.target.closest?.('[data-close]')) { modal.hidden = true; return; }
    if (e.target.closest?.('[data-copy-json]')) {
      try { await navigator.clipboard.writeText(jsonText); showToast?.('已复制脱敏发包 JSON'); }
      catch { showToast?.('复制失败'); }
    }
  };
  modal.hidden = false;
}
