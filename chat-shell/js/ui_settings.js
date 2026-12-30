/* Settings & Kelivo theme customization sheet: 3-section isolated tabs (General / Companion / Office). */

import { loadDepth0Config, saveDepth0Config } from '../adapter/kv-cache.js';
import {
  AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS, flushNativeSettings, getAdvancedSettings, getProOverrideConfig,
  getSettings, getThemeSettings, saveAdvancedSettings, saveSettings, saveThemeSettings
} from './settings.js';
import { pairedAccentForMode, resolveThemeVisuals } from './theme_tokens.js';
import { getMediaDataUrl, isMediaRef } from './media_store.js';
import { THINKING_LABELS, getThinkingLevelsForProvider, normalizeEffortForProvider } from './llm_request.js';
import { escapeHtml } from './markdown.js';
import { canExtractPdfNative } from './pdf_service.js';
import { iconSvg } from './ui_icons.js';
import { getMcpSummaryLabel } from './ui_mcp.js';
import { getWebDavSummaryLabel } from './ui_webdav.js';
import { refreshRichBlockThemes } from './ui_rich_blocks.js';
import { bindGeneralSettingsEvents, renderGeneralSettingsSections, resolveEditingProvider } from './ui_settings_general.js';
import { bindOfficeSettingsEvents, renderOfficeSettingsSections } from './ui_settings_office.js';

export async function applyTheme(theme = getThemeSettings(), { syncNative = true } = {}) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const vis = resolveThemeVisuals(theme);
  root.dataset.theme = vis.mode;
  root.style.setProperty('--accent', vis.accent);
  root.style.setProperty('--accent-ink', vis.accentInk);
  root.style.setProperty('--bg-scrim-alpha', String(theme.bgOpacity));
  root.style.setProperty('--bg-blur', `${theme.bgBlur}px`);
  refreshRichBlockThemes();
  const toggleBtn = document.getElementById('btn-sidebar-theme');
  if (toggleBtn) {
    const isPaper = vis.mode === 'paper';
    toggleBtn.innerHTML = iconSvg(isPaper ? 'moon' : 'sun', 16);
    toggleBtn.title = isPaper ? '切换至暗夜丝绒（Obsidian）' : '切换至暖调宣纸（Paper）';
    toggleBtn.setAttribute('aria-label', toggleBtn.title);
  }
  if (syncNative) {
    void globalThis.window?.QibanNative?.setThemeMode?.(vis.mode, { accentId: theme.accentId, accentColor: vis.accent })?.catch?.(() => {});
  }
  const bg = document.getElementById('app-bg');
  if (!bg) return;
  if (isMediaRef(theme.bgMediaRef)) {
    const url = await getMediaDataUrl(theme.bgMediaRef);
    if (url) { bg.style.backgroundImage = `url("${url}")`; document.body.classList.add('has-bg'); return; }
  }
  bg.style.backgroundImage = '';
  document.body.classList.remove('has-bg');
}

export function toggleQuickTheme(showToast) {
  const cur = getThemeSettings();
  const nextMode = cur.mode === 'obsidian' ? 'paper' : 'obsidian';
  const saved = saveThemeSettings({ mode: nextMode, accentId: pairedAccentForMode(cur.accentId, nextMode) });
  flushNativeSettings();
  void applyTheme(saved);
  showToast?.(nextMode === 'paper' ? '已切换至暖调宣纸（Paper）' : '已切换至暗夜丝绒（Obsidian）');
}

export function resolveInitialSettingsTab(conversation = null) {
  if (!conversation || typeof conversation !== 'object') return 'general';
  if (conversation.mode === 'assistant' && conversation.type !== 'group') return 'office';
  return 'companion';
}

export function openSettingsModal(container, {
  initialTab = '', activeConversation = null, onUpdated, showToast, onOpenPrompts, onOpenRegex, onOpenInspector,
  onOpenMcp, onOpenWebDav, onOpenSummary, onOpenDiagnostics, onOpenAssistTasks, onOpenAssistMemory
} = {}) {
  let settings = getSettings(), advanced = getAdvancedSettings(), theme = getThemeSettings(), depth0 = loadDepth0Config(), proCfg = getProOverrideConfig();
  let editingId = settings.defaultChatProviderId || settings.chatProviders[0]?.id || '';
  let activeTab = ['general', 'companion', 'office'].includes(initialTab) ? initialTab : resolveInitialSettingsTab(activeConversation);
  let pendingSettingsPatch = null, pendingOfficePatch = null, pendingThemePatch = null, pendingDepth0 = null, sliderTimer = 0;

  const commitPendingNow = () => {
    clearTimeout(sliderTimer);
    sliderTimer = 0;
    if (pendingSettingsPatch || pendingOfficePatch) {
      const patch = { ...(pendingSettingsPatch || {}) };
      if (pendingOfficePatch) patch.assistantParams = pendingOfficePatch;
      settings = saveSettings(patch);
      pendingSettingsPatch = null;
      pendingOfficePatch = null;
    }
    if (pendingDepth0) { depth0 = pendingDepth0; saveDepth0Config(depth0); pendingDepth0 = null; }
    if (pendingThemePatch) { theme = saveThemeSettings(pendingThemePatch); pendingThemePatch = null; }
    flushNativeSettings();
  };
  const scheduleSliderCommit = () => {
    clearTimeout(sliderTimer);
    sliderTimer = setTimeout(commitPendingNow, 150);
  };
  const closeSheet = () => {
    commitPendingNow();
    container.hidden = true;
    onUpdated?.();
  };
  const openSubModal = cb => () => {
    commitPendingNow();
    container.hidden = true;
    cb?.();
  };

  const render = () => {
    const active = resolveEditingProvider(settings, editingId);
    const maxKeep = Math.max(6, advanced.autoSummaryMsgThreshold - AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS);
    const tabBtn = (id, label) =>
      `<button type="button" class="settings-tab-btn ${activeTab === id ? 'is-active' : ''}" role="tab" aria-selected="${activeTab === id}" data-set-tab="${id}">${label}</button>`;

    container.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="设置">
      <div class="sheet-head"><h2>设置与外观</h2><button type="button" class="btn btn-primary" data-close-settings>完成</button></div>
      <div class="settings-tabs" role="tablist" aria-label="设置分区">
        ${tabBtn('general', '通用与工具')}
        ${tabBtn('companion', '情感伴侣参数')}
        ${tabBtn('office', '办公助手参数')}
      </div>
      <div class="sheet-body">
        <div class="settings-pane" data-set-pane="general" ${activeTab === 'general' ? '' : 'hidden'}>
          ${renderGeneralSettingsSections({ settings, theme, proCfg, editingId })}
          <section class="card-section"><h3>跨模式工具与数据同步</h3>
            <div class="row-inline">
              <button type="button" class="btn" id="btn-set-mcp">远程 MCP 工具（${escapeHtml(getMcpSummaryLabel())}）</button>
              <button type="button" class="btn" id="btn-set-webdav">WebDAV 同步（${escapeHtml(getWebDavSummaryLabel())}）</button>
              <button type="button" class="btn" id="btn-set-summary">上下文压缩摘要</button>
            </div>
            <p class="hint-text">PDF 文档解析：${canExtractPdfNative() ? 'iOS 原生 PDFKit 已就绪（点击输入框附件按钮即可选择 .pdf 提取纯文本）。' : '当前平台暂不支持本地 PDF 提取（仅 iOS 原生 PDFKit 支持）。'}</p>
          </section>
          <section class="card-section"><h3>真机自检与性能实验室</h3>
            <p class="hint-text">内置黑匣子运行遥测、本地存储/语音/摄像头/API 专项体检、白名单命令台与一键脱敏日志导出（绝不泄露任何密钥）。</p>
            <div class="row-inline"><button type="button" class="btn btn-primary" id="btn-set-diag">打开自检日志与测试台</button></div>
          </section>
        </div>
        <div class="settings-pane" data-set-pane="companion" ${activeTab === 'companion' ? '' : 'hidden'}>
          <div class="settings-scope-banner">
            <strong>情感伴侣模式专属参数</strong>
            <span>仅作用于情感伴侣 / 群聊 / RPG，与办公助手参数完全隔离、互不串扰。</span>
          </div>
          <section class="card-section"><h3>伴侣采样与思考参数</h3>
            <label class="field-label">温度 Temperature：<strong id="val-temp">${settings.temperature.toFixed(2)}</strong><input id="set-temp" type="range" min="0" max="2" step="0.05" value="${settings.temperature}"></label>
            <label class="field-label">DeepSeek / 推理思考档位<select id="set-thinking">${getThinkingLevelsForProvider(active).map(lv => `<option value="${lv}" ${normalizeEffortForProvider(active, settings.reasoningEffort) === lv ? 'selected' : ''}>${THINKING_LABELS[lv]}（${lv}）</option>`).join('')}</select></label>
            <label class="switch-row"><span>启用流式输出（SSE）</span><input id="set-stream" class="ui-switch" type="checkbox" ${settings.stream ? 'checked' : ''}></label>
            <label class="field-label">历史上下文基准条数（KV-Cache 分块对齐）<input id="set-hist" type="number" min="4" max="240" value="${advanced.historyLimit}"></label>
            <details><summary style="cursor:pointer;font-size:13px;font-weight:600">高级惩罚参数（频率 / 存在惩罚，为 0 不传）</summary>
              <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
                <label class="field-label">频率惩罚 frequency_penalty：<strong id="val-fp">${settings.frequencyPenalty.toFixed(2)}</strong><input id="set-fp" type="range" min="0" max="1" step="0.05" value="${settings.frequencyPenalty}"></label>
                <label class="field-label">存在惩罚 presence_penalty：<strong id="val-pp">${settings.presencePenalty.toFixed(2)}</strong><input id="set-pp" type="range" min="0" max="1" step="0.05" value="${settings.presencePenalty}"></label>
              </div>
            </details>
          </section>
          <section class="card-section"><h3>分块自动上下文压缩（伴侣模式 · 零额外判定费）</h3>
            <label class="switch-row"><span>自动压缩上下文（默认开启）</span><input id="set-autosum-on" class="ui-switch" type="checkbox" ${advanced.autoSummaryEnabled ? 'checked' : ''}></label>
            <label class="switch-row"><span>冷缓存懒压缩（长对话省流，默认开启）</span><input id="set-autosum-lazy" class="ui-switch" type="checkbox" ${advanced.autoSummaryLazyEnabled !== false ? 'checked' : ''}></label>
            <label class="switch-row"><span>后台摘要、记忆任务与 RPG 补算切轻量模型（Pro→Flash）</span><input id="set-bg-light" class="ui-switch" type="checkbox" ${advanced.backgroundLightModelEnabled !== false ? 'checked' : ''}></label>
            <label class="switch-row"><span>尾槽省流模式（动态尾槽 3,000→1,200 字，保状态卡与精简召回）</span><input id="set-tail-saver" class="ui-switch" type="checkbox" ${advanced.tailSaverEnabled ? 'checked' : ''}></label>
            <div class="settings-grid-2">
              <label class="field-label">懒压缩软阈值（tok）<input id="set-autosum-soft" type="number" min="4000" max="110000" step="1000" value="${advanced.softTokenThreshold}"></label>
              <label class="field-label">硬顶强压阈值（tok）<input id="set-autosum-hard" type="number" min="8000" max="120000" step="1000" value="${advanced.hardTokenThreshold}"></label>
              <label class="field-label">离线懒触发时长（分钟）<input id="set-autosum-idle" type="number" min="5" max="240" step="5" value="${advanced.lazyIdleMinutes}"></label>
              <label class="field-label">消息触发阈值（条）<input id="set-autosum-msg" type="number" min="24" max="200" value="${advanced.autoSummaryMsgThreshold}"></label>
              <label class="field-label">即时模式 Token 阈值<input id="set-autosum-tok" type="number" min="4000" max="120000" step="1000" value="${advanced.autoSummaryTokenThreshold}"></label>
              <label class="field-label">保留最近原文（条，≤ 阈值-${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS}）<input id="set-autosum-keep" type="number" min="6" max="${maxKeep}" value="${advanced.autoSummaryKeepRecent}"></label>
            </div>
            <p class="hint-text">开启冷缓存懒压缩时，估算在 [软阈值, 硬顶) 且热聊中（&lt;15分钟）延迟不压以保高命中缓存；离开 ≥${advanced.lazyIdleMinutes} 分钟回流发新消息前或触及硬顶时自动由轻量 Flash 压缩（仍需可压旧消息 ≥${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS} 条）。</p>
          </section>
          <section class="card-section"><h3>Depth 0 阅后即焚预设（3 槽 · 伴侣专属）</h3>
            <p class="hint-text">仅伴侣模式发包时深拷贝追加至末尾，绝不入历史、不破坏 KV-Cache；办公模式自动跳过。</p>
            <div class="row-inline">${[0, 1, 2, 3].map(s => `<button type="button" class="tool-pill ${depth0.activeSlot === s ? 'is-active' : ''}" data-d0-act="${s}">${s === 0 ? '关闭' : `槽 ${s}`}</button>`).join('')}</div>
            ${depth0.slots.map(s => `<div style="display:flex;flex-direction:column;gap:5px;padding-top:6px;border-top:1px solid var(--border-hairline)"><div class="row-inline"><strong style="font-size:12.5px">槽 ${s.id}</strong><input type="text" data-d0-name="${s.id}" value="${escapeHtml(s.name)}" style="flex:1;padding:6px 8px;border:1px solid var(--border-hairline);border-radius:8px;background:var(--bg-surface)"><button type="button" class="btn" data-d0-clr="${s.id}">清空</button></div><textarea data-d0-txt="${s.id}" rows="3" placeholder="粘贴任意长度预设（不限字数）" style="width:100%;padding:8px;border:1px solid var(--border-hairline);border-radius:10px;background:var(--bg-surface);resize:vertical"></textarea></div>`).join('')}
          </section>
          <section class="card-section"><h3>伴侣提示词、正则与发包透视</h3>
            <div class="row-inline">
              <button type="button" class="btn btn-primary" id="btn-set-prompts">系统提示词（伴侣模式 / RPG）</button>
              <button type="button" class="btn" id="btn-set-regex">展示 / 语音正则规则</button>
              <button type="button" class="btn" id="btn-set-inspector">发包 &amp; KV-Cache 透视</button>
            </div>
          </section>
        </div>
        <div class="settings-pane" data-set-pane="office" ${activeTab === 'office' ? '' : 'hidden'}>
          ${renderOfficeSettingsSections({ settings, activeProvider: active })}
        </div>
      </div></div>`;

    for (const s of depth0.slots) { const ta = container.querySelector(`[data-d0-txt="${s.id}"]`); if (ta) ta.value = s.content; }
    const q = sel => container.querySelector(sel);
    q('[data-close-settings]').onclick = closeSheet;
    container.querySelectorAll('[data-set-tab]').forEach(btn => {
      btn.onclick = () => {
        const nextTab = btn.dataset.setTab;
        if (!nextTab || nextTab === activeTab) return;
        commitPendingNow();
        activeTab = nextTab;
        container.querySelectorAll('[data-set-tab]').forEach(b => {
          const on = b.dataset.setTab === activeTab;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', String(on));
        });
        container.querySelectorAll('[data-set-pane]').forEach(p => { p.hidden = p.dataset.setPane !== activeTab; });
      };
    });

    bindGeneralSettingsEvents(container, {
      getState: () => ({ settings, theme, proCfg, editingId }),
      setState: patch => {
        if ('settings' in patch) settings = patch.settings;
        if ('theme' in patch) theme = patch.theme;
        if ('proCfg' in patch) proCfg = patch.proCfg;
        if ('editingId' in patch) editingId = patch.editingId;
        if ('pendingThemePatch' in patch) pendingThemePatch = { ...(pendingThemePatch || {}), ...patch.pendingThemePatch };
      },
      applyTheme, scheduleSliderCommit, commitPendingNow, render, onUpdated, showToast
    });

    const bindSamplingSlider = (sel, valSel, key, extra) => {
      const el = q(sel);
      if (!el) return;
      el.oninput = e => {
        const v = Number(e.target.value);
        q(valSel).textContent = v.toFixed(2);
        pendingSettingsPatch = { ...(pendingSettingsPatch || {}), [key]: v };
        if (extra) extra(v);
        scheduleSliderCommit();
      };
      el.onchange = e => {
        const v = Number(e.target.value);
        q(valSel).textContent = v.toFixed(2);
        pendingSettingsPatch = { ...(pendingSettingsPatch || {}), [key]: v };
        if (extra) extra(v);
        commitPendingNow();
      };
    };
    bindSamplingSlider('#set-temp', '#val-temp', 'temperature');
    bindSamplingSlider('#set-fp', '#val-fp', 'frequencyPenalty', v => { pendingDepth0 = { ...depth0, frequencyPenalty: v }; });
    bindSamplingSlider('#set-pp', '#val-pp', 'presencePenalty');

    q('#set-thinking').onchange = e => { settings = saveSettings({ reasoningEffort: e.target.value }); flushNativeSettings(); onUpdated?.(); };
    q('#set-stream').onchange = e => { settings = saveSettings({ stream: e.target.checked }); flushNativeSettings(); };
    q('#set-hist').onchange = e => { advanced = saveAdvancedSettings({ historyLimit: Number(e.target.value) }); flushNativeSettings(); };
    q('#set-autosum-on').onchange = e => { advanced = saveAdvancedSettings({ autoSummaryEnabled: e.target.checked }); flushNativeSettings(); };
    q('#set-autosum-lazy').onchange = e => { advanced = saveAdvancedSettings({ autoSummaryLazyEnabled: e.target.checked }); flushNativeSettings(); };
    q('#set-bg-light').onchange = e => { advanced = saveAdvancedSettings({ backgroundLightModelEnabled: e.target.checked }); flushNativeSettings(); };
    q('#set-tail-saver').onchange = e => { advanced = saveAdvancedSettings({ tailSaverEnabled: e.target.checked }); flushNativeSettings(); };
    q('#set-autosum-soft').onchange = e => {
      advanced = saveAdvancedSettings({ softTokenThreshold: Number(e.target.value) }); flushNativeSettings();
      e.target.value = String(advanced.softTokenThreshold);
      if (q('#set-autosum-hard')) q('#set-autosum-hard').value = String(advanced.hardTokenThreshold);
    };
    q('#set-autosum-hard').onchange = e => { advanced = saveAdvancedSettings({ hardTokenThreshold: Number(e.target.value) }); flushNativeSettings(); e.target.value = String(advanced.hardTokenThreshold); };
    q('#set-autosum-idle').onchange = e => { advanced = saveAdvancedSettings({ lazyIdleMinutes: Number(e.target.value) }); flushNativeSettings(); e.target.value = String(advanced.lazyIdleMinutes); };
    q('#set-autosum-msg').onchange = e => {
      const prevKeep = advanced.autoSummaryKeepRecent;
      advanced = saveAdvancedSettings({ autoSummaryMsgThreshold: Number(e.target.value) }); flushNativeSettings();
      const keepEl = q('#set-autosum-keep');
      if (keepEl) { keepEl.max = String(Math.max(6, advanced.autoSummaryMsgThreshold - AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS)); keepEl.value = String(advanced.autoSummaryKeepRecent); }
      if (advanced.autoSummaryKeepRecent !== prevKeep) showToast?.(`保留条数已校准为 ${advanced.autoSummaryKeepRecent}（需至少比消息阈值小 ${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS} 条）`);
    };
    q('#set-autosum-tok').onchange = e => { advanced = saveAdvancedSettings({ autoSummaryTokenThreshold: Number(e.target.value) }); flushNativeSettings(); };
    q('#set-autosum-keep').onchange = e => {
      const reqKeep = Math.round(Number(e.target.value));
      advanced = saveAdvancedSettings({ autoSummaryKeepRecent: reqKeep }); flushNativeSettings();
      e.target.value = String(advanced.autoSummaryKeepRecent);
      if (Number.isFinite(reqKeep) && reqKeep > advanced.autoSummaryKeepRecent) showToast?.(`保留条数上限为消息阈值-${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS}，已校准为 ${advanced.autoSummaryKeepRecent} 条`);
    };

    const saveD0 = () => { depth0 = { ...depth0, slots: depth0.slots.map(s => ({ id: s.id, name: q(`[data-d0-name="${s.id}"]`)?.value.trim() || `槽${s.id}`, content: q(`[data-d0-txt="${s.id}"]`)?.value || '' })) }; saveDepth0Config(depth0); onUpdated?.(); };
    container.querySelectorAll('[data-d0-act]').forEach(b => { b.onclick = () => { depth0 = { ...depth0, activeSlot: Number(b.dataset.d0Act) || 0 }; saveDepth0Config(depth0); flushNativeSettings(); render(); onUpdated?.(); }; });
    container.querySelectorAll('[data-d0-name],[data-d0-txt]').forEach(el => { el.oninput = saveD0; el.onchange = () => { saveD0(); flushNativeSettings(); }; });
    container.querySelectorAll('[data-d0-clr]').forEach(b => { b.onclick = () => { const ta = q(`[data-d0-txt="${b.dataset.d0Clr}"]`); if (ta) ta.value = ''; saveD0(); flushNativeSettings(); }; });

    bindOfficeSettingsEvents(container, {
      onSettingsSaved: next => { settings = next; },
      stageOfficePatch: p => { pendingOfficePatch = { ...(pendingOfficePatch || {}), ...p }; },
      scheduleSliderCommit, commitPendingNow, render, onUpdated, showToast,
      onOpenAssistTasks: openSubModal(onOpenAssistTasks),
      onOpenAssistMemory: openSubModal(onOpenAssistMemory)
    });

    if (q('#btn-set-mcp')) q('#btn-set-mcp').onclick = openSubModal(onOpenMcp);
    if (q('#btn-set-webdav')) q('#btn-set-webdav').onclick = openSubModal(onOpenWebDav);
    if (q('#btn-set-summary')) q('#btn-set-summary').onclick = openSubModal(onOpenSummary);
    if (q('#btn-set-prompts')) q('#btn-set-prompts').onclick = openSubModal(onOpenPrompts);
    if (q('#btn-set-regex')) q('#btn-set-regex').onclick = openSubModal(onOpenRegex);
    if (q('#btn-set-inspector')) q('#btn-set-inspector').onclick = openSubModal(onOpenInspector);
    if (q('#btn-set-diag')) q('#btn-set-diag').onclick = openSubModal(onOpenDiagnostics);
  };

  container.onclick = e => { if (e.target === container) closeSheet(); };
  container.hidden = false;
  render();
}
