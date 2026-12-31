/* Settings Pane C: Office Assistant isolated parameters (sampling, dual max_tokens, compaction, prompt, reset). */

import { flushNativeSettings, getSettings, resetAssistantParams, saveSettings } from './settings.js';
import { normalizeAssistantParams } from './mode_params.js';
import { THINKING_LABELS, getThinkingLevelsForProvider, normalizeEffortForProvider } from './llm_request.js';
import { bindOfficePromptCardEvents, renderOfficePromptCard } from './ui_office_prompt_card.js';
import { bindOfficeCompactionEvents, renderOfficeCompactionSection } from './ui_settings_office_comp.js';
import { listOfficeFiles } from './office_files_client.js';
import { openOfficeFilesModal } from './ui_office_files_modal.js';

export function renderOfficeSettingsSections({ settings, activeProvider }) {
  const ap = normalizeAssistantParams(settings?.assistantParams);
  const levels = getThinkingLevelsForProvider(activeProvider);
  const curEffort = normalizeEffortForProvider(activeProvider, ap.reasoningEffort);

  return `<div class="settings-scope-banner">
    <strong>办公助手模式专属参数</strong>
    <span>仅作用于办公助手及所有办公模式角色，与情感伴侣参数 1:1 物理隔离、互不串扰。</span>
  </div>
  <section class="card-section">
    <div class="of-entry-row">
      <div style="min-width:0;flex:1">
        <h3 style="margin:0 0 4px">办公文件目录（全部 AI 生成的 Word / Excel / ZIP / TXT）</h3>
        <p class="hint-text" style="margin:0">自动归档每次生成的交付文档与图表导出文件，独立存放且不计入 .qbackup 备份体积。</p>
      </div>
      <span class="of-stat-pill" id="off-files-count-badge">读取中…</span>
    </div>
    <div class="row-inline"><button type="button" class="btn btn-primary" id="btn-open-office-files">打开办公文件目录</button></div>
  </section>
  ${renderOfficePromptCard(settings)}
  <section class="card-section"><h3>办公采样、思考与双档输出上限</h3>
    <label class="field-label">办公温度 Temperature（默认 0.25，严谨事实与工具调用）：<strong id="val-off-temp">${ap.temperature.toFixed(2)}</strong><input id="off-temp" type="range" min="0" max="2" step="0.05" value="${ap.temperature}"></label>
    <label class="field-label">办公默认思考档位<select id="off-thinking">${levels.map(lv => `<option value="${lv}" ${curEffort === lv ? 'selected' : ''}>${THINKING_LABELS[lv]}（${lv}）</option>`).join('')}</select></label>
    <div class="settings-grid-2">
      <label class="field-label">关闭思考最大输出（tok · 默认 8192）<input id="off-max-tok" type="number" min="256" max="65536" step="256" value="${ap.maxTokens}"></label>
      <label class="field-label">开启思考最大输出（tok · 默认 32768）<input id="off-think-max-tok" type="number" min="1024" max="65536" step="1024" value="${ap.thinkingMaxTokens}"></label>
    </div>
    <p class="hint-text">关闭思考时默认采用 ${ap.maxTokens} tok 上限；开启思考（低 / 中 / 高）自动切至 ${ap.thinkingMaxTokens} tok 上限且不倒压更高设置，防止思考过程吃光预算造成空回复。</p>
    <label class="switch-row"><span>启用流式输出（SSE）</span><input id="off-stream" class="ui-switch" type="checkbox" ${ap.stream !== false ? 'checked' : ''}></label>
    <details><summary style="cursor:pointer;font-size:13px;font-weight:600">高级惩罚参数（频率 / 存在惩罚，为 0 不传）</summary>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
        <label class="field-label">频率惩罚 frequency_penalty：<strong id="val-off-fp">${ap.frequencyPenalty.toFixed(2)}</strong><input id="off-fp" type="range" min="0" max="1" step="0.05" value="${ap.frequencyPenalty}"></label>
        <label class="field-label">存在惩罚 presence_penalty：<strong id="val-off-pp">${ap.presencePenalty.toFixed(2)}</strong><input id="off-pp" type="range" min="0" max="1" step="0.05" value="${ap.presencePenalty}"></label>
      </div>
    </details>
  </section>
  ${renderOfficeCompactionSection(ap)}
  <section class="card-section"><h3>办公模式隔离与专属效率入口</h3>
    <label class="switch-row"><span>自动跳过伴侣侧「调控 / 篇幅」预设（推荐开启）</span><input id="off-skip-tuning" class="ui-switch" type="checkbox" ${ap.skipCompanionTuning !== false ? 'checked' : ''}></label>
    <p class="hint-text">Depth 0 阅后即焚预设在办公模式下始终自动跳过，绝不串入伴侣文风或情感记忆。</p>
    <div class="row-inline">
      <button type="button" class="btn" id="btn-off-assist-tasks">计划与备忘录</button>
      <button type="button" class="btn" id="btn-off-assist-memory">助理长期记忆</button>
      <button type="button" class="btn btn-danger" id="btn-reset-office-params">一键恢复办公默认参数</button>
    </div>
  </section>`;
}

export function bindOfficeSettingsEvents(container, {
  onSettingsSaved, scheduleSliderCommit, commitPendingNow, stageOfficePatch,
  onOpenAssistTasks, onOpenAssistMemory, render, onUpdated, showToast
} = {}) {
  const q = sel => container?.querySelector?.(sel);
  const saveImmediate = patch => {
    const next = saveSettings({ assistantParams: patch });
    flushNativeSettings();
    onSettingsSaved?.(next);
    return next.assistantParams;
  };

  const bindOfficeSlider = (sel, valSel, key) => {
    const el = q(sel);
    if (!el) return;
    el.oninput = e => {
      const v = Number(e.target.value);
      if (q(valSel)) q(valSel).textContent = v.toFixed(2);
      stageOfficePatch?.({ [key]: v });
      scheduleSliderCommit?.();
    };
    el.onchange = e => {
      const v = Number(e.target.value);
      if (q(valSel)) q(valSel).textContent = v.toFixed(2);
      stageOfficePatch?.({ [key]: v });
      commitPendingNow?.();
    };
  };
  bindOfficeSlider('#off-temp', '#val-off-temp', 'temperature');
  bindOfficeSlider('#off-fp', '#val-off-fp', 'frequencyPenalty');
  bindOfficeSlider('#off-pp', '#val-off-pp', 'presencePenalty');

  if (q('#off-thinking')) {
    q('#off-thinking').onchange = e => {
      saveImmediate({ reasoningEffort: e.target.value });
      onUpdated?.();
    };
  }
  if (q('#off-max-tok')) {
    q('#off-max-tok').onchange = e => {
      const ap = saveImmediate({ maxTokens: Number(e.target.value) });
      e.target.value = String(ap.maxTokens);
      onUpdated?.();
    };
  }
  if (q('#off-think-max-tok')) {
    q('#off-think-max-tok').onchange = e => {
      const ap = saveImmediate({ thinkingMaxTokens: Number(e.target.value) });
      e.target.value = String(ap.thinkingMaxTokens);
      onUpdated?.();
    };
  }
  if (q('#off-stream')) q('#off-stream').onchange = e => saveImmediate({ stream: e.target.checked });
  if (q('#off-skip-tuning')) {
    q('#off-skip-tuning').onchange = e => {
      saveImmediate({ skipCompanionTuning: e.target.checked });
      onUpdated?.();
    };
  }

  bindOfficePromptCardEvents(container, {
    onUpdated: () => {
      onSettingsSaved?.(getSettings());
      onUpdated?.();
    },
    showToast
  });
  bindOfficeCompactionEvents(container, { onSettingsSaved, showToast });

  if (q('#btn-open-office-files')) {
    const badge = q('#off-files-count-badge');
    const syncBadge = total => {
      if (badge) badge.textContent = `已存 ${Number(total) || 0} 个文件`;
    };
    void listOfficeFiles().then(res => syncBadge(res?.totalCount ?? res?.items?.length ?? 0)).catch(() => syncBadge(0));
    q('#btn-open-office-files').onclick = () => {
      const filesModal = container.ownerDocument?.getElementById?.('office-files-modal');
      if (filesModal) openOfficeFilesModal(filesModal, { showToast, onChanged: s => syncBadge(s?.totalCount) });
    };
  }
  if (q('#btn-off-assist-tasks')) q('#btn-off-assist-tasks').onclick = () => onOpenAssistTasks?.();
  if (q('#btn-off-assist-memory')) q('#btn-off-assist-memory').onclick = () => onOpenAssistMemory?.();
  if (q('#btn-reset-office-params')) {
    q('#btn-reset-office-params').onclick = () => {
      commitPendingNow?.();
      const next = resetAssistantParams();
      flushNativeSettings();
      onSettingsSaved?.(next);
      showToast?.('已恢复办公助手全部默认参数（伴侣参数未受影响）');
      render?.();
      onUpdated?.();
    };
  }
}
