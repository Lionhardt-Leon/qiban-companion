/* Office Assistant isolated history window & chunked auto-summary controls (zero fetch/localStorage). */

import { AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS, flushNativeSettings, saveSettings } from './settings.js';
import { escapeHtml } from './markdown.js';

export function renderOfficeCompactionSection(ap) {
  const maxKeep = Math.max(6, ap.autoSummaryMsgThreshold - AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS);
  return `<section class="card-section"><h3>办公上下文与分块自动压缩（独立配置）</h3>
    <label class="field-label">办公历史上下文基准条数（KV-Cache 分块对齐 · 默认 120）<input id="off-hist" type="number" min="4" max="240" value="${ap.historyLimit}"></label>
    <label class="switch-row"><span>办公自动压缩上下文（默认开启）</span><input id="off-autosum-on" class="ui-switch" type="checkbox" ${ap.autoSummaryEnabled ? 'checked' : ''}></label>
    <label class="switch-row"><span>办公冷缓存懒压缩（长任务省流，默认开启）</span><input id="off-autosum-lazy" class="ui-switch" type="checkbox" ${ap.autoSummaryLazyEnabled !== false ? 'checked' : ''}></label>
    <label class="switch-row"><span>办公后台摘要切轻量模型（Pro→Flash）</span><input id="off-bg-light" class="ui-switch" type="checkbox" ${ap.backgroundLightModelEnabled !== false ? 'checked' : ''}></label>
    <label class="field-label">办公后台轻量模型 ID（留空自动 Pro→Flash）<input id="off-bg-light-model" type="text" value="${escapeHtml(ap.backgroundLightModel || '')}" placeholder="如：deepseek-v4-flash（留空自动推导）"></label>
    <label class="switch-row"><span>尾槽省流模式（与伴侣区 1:1 镜像，独立保存）</span><input id="off-tail-saver" class="ui-switch" type="checkbox" ${ap.tailSaverEnabled ? 'checked' : ''}></label>
    <div class="settings-grid-2">
      <label class="field-label">懒压缩软阈值（tok）<input id="off-autosum-soft" type="number" min="4000" max="110000" step="1000" value="${ap.softTokenThreshold}"></label>
      <label class="field-label">硬顶强压阈值（tok）<input id="off-autosum-hard" type="number" min="8000" max="120000" step="1000" value="${ap.hardTokenThreshold}"></label>
      <label class="field-label">离线懒触发时长（分钟）<input id="off-autosum-idle" type="number" min="5" max="240" step="5" value="${ap.lazyIdleMinutes}"></label>
      <label class="field-label">消息触发阈值（条）<input id="off-autosum-msg" type="number" min="24" max="200" value="${ap.autoSummaryMsgThreshold}"></label>
      <label class="field-label">即时模式 Token 阈值<input id="off-autosum-tok" type="number" min="4000" max="120000" step="1000" value="${ap.autoSummaryTokenThreshold}"></label>
      <label class="field-label">保留最近原文（条，≤ 阈值-${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS}）<input id="off-autosum-keep" type="number" min="6" max="${maxKeep}" value="${ap.autoSummaryKeepRecent}"></label>
    </div>
    <p class="hint-text">上述历史条数与分块压缩参数仅作用于办公助手及全部办公模式角色，调整时完全不影响伴侣模式参数。</p>
  </section>`;
}

export function bindOfficeCompactionEvents(container, { onSettingsSaved, showToast } = {}) {
  const q = sel => container?.querySelector?.(sel);
  const savePatch = patch => {
    const next = saveSettings({ assistantParams: patch });
    flushNativeSettings();
    onSettingsSaved?.(next);
    return next.assistantParams;
  };

  if (q('#off-hist')) {
    q('#off-hist').onchange = e => {
      const ap = savePatch({ historyLimit: Number(e.target.value) });
      e.target.value = String(ap.historyLimit);
    };
  }
  if (q('#off-autosum-on')) q('#off-autosum-on').onchange = e => savePatch({ autoSummaryEnabled: e.target.checked });
  if (q('#off-autosum-lazy')) q('#off-autosum-lazy').onchange = e => savePatch({ autoSummaryLazyEnabled: e.target.checked });
  if (q('#off-bg-light')) q('#off-bg-light').onchange = e => savePatch({ backgroundLightModelEnabled: e.target.checked });
  if (q('#off-bg-light-model')) q('#off-bg-light-model').onchange = e => savePatch({ backgroundLightModel: e.target.value });
  if (q('#off-tail-saver')) q('#off-tail-saver').onchange = e => savePatch({ tailSaverEnabled: e.target.checked });

  if (q('#off-autosum-soft')) {
    q('#off-autosum-soft').onchange = e => {
      const ap = savePatch({ softTokenThreshold: Number(e.target.value) });
      e.target.value = String(ap.softTokenThreshold);
      if (q('#off-autosum-hard')) q('#off-autosum-hard').value = String(ap.hardTokenThreshold);
    };
  }
  if (q('#off-autosum-hard')) {
    q('#off-autosum-hard').onchange = e => {
      const ap = savePatch({ hardTokenThreshold: Number(e.target.value) });
      e.target.value = String(ap.hardTokenThreshold);
    };
  }
  if (q('#off-autosum-idle')) {
    q('#off-autosum-idle').onchange = e => {
      const ap = savePatch({ lazyIdleMinutes: Number(e.target.value) });
      e.target.value = String(ap.lazyIdleMinutes);
    };
  }
  if (q('#off-autosum-msg')) {
    q('#off-autosum-msg').onchange = e => {
      const prevKeep = Number(q('#off-autosum-keep')?.value) || 0;
      const ap = savePatch({ autoSummaryMsgThreshold: Number(e.target.value) });
      e.target.value = String(ap.autoSummaryMsgThreshold);
      const keepEl = q('#off-autosum-keep');
      if (keepEl) {
        keepEl.max = String(Math.max(6, ap.autoSummaryMsgThreshold - AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS));
        keepEl.value = String(ap.autoSummaryKeepRecent);
      }
      if (prevKeep && ap.autoSummaryKeepRecent !== prevKeep) {
        showToast?.(`办公保留条数已校准为 ${ap.autoSummaryKeepRecent}（需至少比消息阈值小 ${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS} 条）`);
      }
    };
  }
  if (q('#off-autosum-tok')) {
    q('#off-autosum-tok').onchange = e => {
      const ap = savePatch({ autoSummaryTokenThreshold: Number(e.target.value) });
      e.target.value = String(ap.autoSummaryTokenThreshold);
    };
  }
  if (q('#off-autosum-keep')) {
    q('#off-autosum-keep').onchange = e => {
      const reqKeep = Math.round(Number(e.target.value));
      const ap = savePatch({ autoSummaryKeepRecent: reqKeep });
      e.target.value = String(ap.autoSummaryKeepRecent);
      if (Number.isFinite(reqKeep) && reqKeep > ap.autoSummaryKeepRecent) {
        showToast?.(`办公保留条数上限为消息阈值-${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS}，已校准为 ${ap.autoSummaryKeepRecent} 条`);
      }
    };
  }
}
