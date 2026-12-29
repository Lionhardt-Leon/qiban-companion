/* Settings & Kelivo theme customization sheet (API protocols, sampling, auto-summary, Depth 0, theme/wallpaper). */

import { loadDepth0Config, saveDepth0Config } from '../adapter/kv-cache.js';
import {
  ACCENT_PRESETS, AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS, flushNativeSettings, getAdvancedSettings, getProOverrideConfig,
  getSettings, getThemeSettings, saveAdvancedSettings, saveProOverrideConfig, saveSettings, saveThemeSettings
} from './settings.js';
import { pairedAccentForMode, resolveThemeVisuals } from './theme_tokens.js';
import { deleteMedia, getMediaDataUrl, isMediaRef, saveBlobAsMedia } from './media_store.js';
import { THINKING_LABELS, getThinkingLevelsForProvider, normalizeEffortForProvider } from './llm_request.js';
import { escapeHtml } from './markdown.js';
import { canExtractPdfNative } from './pdf_service.js';
import { iconSvg } from './ui_icons.js';
import { getMcpSummaryLabel } from './ui_mcp.js';
import { getWebDavSummaryLabel } from './ui_webdav.js';
import { refreshRichBlockThemes } from './ui_rich_blocks.js';
import { bindRichToolSettingsEvents, renderRichToolSettingsSection } from './ui_tool_settings.js';
import { bindOfficePromptCardEvents, renderOfficePromptCard } from './ui_office_prompt_card.js';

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

export function openSettingsModal(container, { onUpdated, showToast, onOpenPrompts, onOpenRegex, onOpenInspector, onOpenMcp, onOpenWebDav, onOpenSummary, onOpenDiagnostics, onOpenAssistTasks, onOpenAssistMemory } = {}) {
  let settings = getSettings(), advanced = getAdvancedSettings(), theme = getThemeSettings(), depth0 = loadDepth0Config(), proCfg = getProOverrideConfig();
  let editingId = settings.defaultChatProviderId || settings.chatProviders[0]?.id || '';
  let pendingSettingsPatch = null, pendingThemePatch = null, pendingDepth0 = null, sliderTimer = 0;

  const commitPendingNow = () => {
    clearTimeout(sliderTimer); sliderTimer = 0;
    if (pendingSettingsPatch) { settings = saveSettings(pendingSettingsPatch); pendingSettingsPatch = null; }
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

  const render = () => {
    const active = settings.chatProviders.find(p => p.id === editingId) || settings.chatProviders[0] ||
      { id: 'custom_1', name: '自定义接口', protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' };
    const isManaged = active.id === 'qiban-app';
    const providersHtml = settings.chatProviders.filter(p => p.id !== 'qiban-app-vision').map(p =>
      `<div class="provider-item ${p.id === settings.defaultChatProviderId ? 'is-active' : ''}"><div style="min-width:0;flex:1"><strong style="font-size:13.5px">${escapeHtml(p.name || p.id)}</strong><div class="hint-text" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(p.protocol)} · ${escapeHtml(p.model || '未填模型')}</div></div><div class="row-inline"><button type="button" class="btn ${p.id === settings.defaultChatProviderId ? 'btn-primary' : ''}" data-sel-p="${escapeHtml(p.id)}">${p.id === settings.defaultChatProviderId ? '当前' : '选用'}</button><button type="button" class="btn" data-edit-p="${escapeHtml(p.id)}">编辑</button></div></div>`
    ).join('');

    container.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="设置">
      <div class="sheet-head"><h2>设置与外观</h2><button type="button" class="btn btn-primary" data-close-settings>完成</button></div>
      <div class="sheet-body">
        <section class="card-section"><h3>模型与多协议接口</h3>
          <div class="provider-list">${providersHtml}</div>
          <div class="row-inline"><button type="button" class="btn" id="btn-add-p">＋ 新增接口</button>${!isManaged && settings.chatProviders.length > 1 ? '<button type="button" class="btn btn-danger" id="btn-del-p">删除编辑项</button>' : ''}</div>
          <label class="field-label">名称<input id="p-name" type="text" value="${escapeHtml(active.name || '')}"></label>
          <label class="field-label">协议<select id="p-proto" ${isManaged ? 'disabled' : ''}>
            <option value="qiban-app" ${active.protocol === 'qiban-app' ? 'selected' : ''}>栖伴 App 托管（qiban.app）</option>
            <option value="openai-chat" ${active.protocol === 'openai-chat' ? 'selected' : ''}>OpenAI Chat Completions（DeepSeek / Grok / 中转 / Ollama）</option>
            <option value="openai-responses" ${active.protocol === 'openai-responses' ? 'selected' : ''}>OpenAI Responses API</option>
          </select></label>
          <label class="field-label">接口地址（Base URL）<input id="p-url" type="url" value="${escapeHtml(active.baseUrl || '')}" placeholder="https://api.deepseek.com/v1" ${isManaged ? 'readonly' : ''}></label>
          <label class="field-label">API Key（自动经设备钥匙串加密）<input id="p-key" type="password" value="${escapeHtml(active.apiKey || '')}" placeholder="${isManaged ? '默认复用主 App 钥匙串密钥' : 'sk-...'}" autocomplete="off"></label>
          <label class="field-label">模型名称<input id="p-model" type="text" value="${escapeHtml(active.model || '')}" placeholder="deepseek-flash / gpt-4o"></label>
          <div class="row-inline"><button type="button" class="btn btn-primary" id="btn-save-p">保存接口配置</button></div>
          <div style="padding-top:8px;border-top:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:8px">
            <strong style="font-size:13px">单轮高配（Pro）覆盖模型（私聊 / 群聊通用 · 可选）</strong>
            <label class="field-label">高配提供商<select id="pro-provider">
              <option value="" ${!proCfg.providerId ? 'selected' : ''}>沿用当前默认通道（同通道换模型）</option>
              ${settings.chatProviders.filter(p => p.id !== 'qiban-app-vision').map(p => `<option value="${escapeHtml(p.id)}" ${proCfg.providerId === p.id ? 'selected' : ''}>${escapeHtml(p.name || p.id)} (${escapeHtml(p.model || '未填')})</option>`).join('')}
            </select></label>
            <label class="field-label">覆盖模型 ID（留空则用所选提供商默认模型）<input id="pro-model" type="text" value="${escapeHtml(proCfg.modelId || '')}" placeholder="如：deepseek-v4-pro / gpt-5"></label>
            <div class="row-inline"><button type="button" class="btn" id="btn-save-pro">保存 Pro 覆盖</button><button type="button" class="btn" id="btn-clr-pro">清空</button></div>
          </div>
        </section>
        <section class="card-section"><h3>采样与思考参数</h3>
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
        <section class="card-section"><h3>分块自动上下文压缩（零额外判定费）</h3>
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
            <label class="field-label">保留最近原文（条，≤ 阈值-${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS}）<input id="set-autosum-keep" type="number" min="6" max="${Math.max(6, advanced.autoSummaryMsgThreshold - AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS)}" value="${advanced.autoSummaryKeepRecent}"></label>
          </div>
          <p class="hint-text">开启冷缓存懒压缩时，估算在 [软阈值, 硬顶) 且热聊中（&lt;15分钟）延迟不压以保高命中缓存；离开 ≥${advanced.lazyIdleMinutes} 分钟回流发新消息前或触及硬顶时自动由轻量 Flash 压缩（仍需可压旧消息 ≥${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS} 条）。</p>
        </section>
        <section class="card-section"><h3>Depth 0 阅后即焚预设（3 槽 · 不限字数）</h3>
          <p class="hint-text">仅伴侣模式发包时深拷贝追加至末尾，绝不入历史、不破坏 KV-Cache；办公模式自动跳过。</p>
          <div class="row-inline">${[0, 1, 2, 3].map(s => `<button type="button" class="tool-pill ${depth0.activeSlot === s ? 'is-active' : ''}" data-d0-act="${s}">${s === 0 ? '关闭' : `槽 ${s}`}</button>`).join('')}</div>
          ${depth0.slots.map(s => `<div style="display:flex;flex-direction:column;gap:5px;padding-top:6px;border-top:1px solid var(--border-hairline)"><div class="row-inline"><strong style="font-size:12.5px">槽 ${s.id}</strong><input type="text" data-d0-name="${s.id}" value="${escapeHtml(s.name)}" style="flex:1;padding:6px 8px;border:1px solid var(--border-hairline);border-radius:8px;background:var(--bg-surface)"><button type="button" class="btn" data-d0-clr="${s.id}">清空</button></div><textarea data-d0-txt="${s.id}" rows="3" placeholder="粘贴任意长度预设（不限字数）" style="width:100%;padding:8px;border:1px solid var(--border-hairline);border-radius:10px;background:var(--bg-surface);resize:vertical"></textarea></div>`).join('')}
        </section>
        <section class="card-section"><h3>双态高定视觉主题</h3>
          <div class="row-inline">
            <button type="button" class="btn ${theme.mode === 'obsidian' ? 'btn-primary' : ''}" data-t-mode="obsidian">暗夜丝绒 Obsidian</button>
            <button type="button" class="btn ${theme.mode === 'paper' ? 'btn-primary' : ''}" data-t-mode="paper">暖调宣纸 Paper</button>
          </div>
          <div class="field-label">主题强调色<div class="swatch-row">${ACCENT_PRESETS.map(p => `<button type="button" class="swatch ${theme.accentId === p.id ? 'is-active' : ''}" style="background:${p.color}" title="${escapeHtml(p.name)}" data-acc="${p.id}"></button>`).join('')}<input id="acc-custom" type="color" value="${escapeHtml(theme.customAccent)}" title="自定义取色" style="width:36px;height:30px;border:none;background:transparent;padding:0"></div></div>
          <div class="row-inline"><input id="bg-file" type="file" accept="image/*" hidden><button type="button" class="btn" id="btn-pick-bg">导入全 App 背景图片（存 IDB）</button>${theme.bgMediaRef ? '<button type="button" class="btn btn-danger" id="btn-clr-bg">移除背景图</button>' : ''}</div>
          <label class="field-label">背景遮罩透明度：<strong id="val-op">${Math.round(theme.bgOpacity * 100)}%</strong><input id="set-op" type="range" min="0.2" max="0.96" step="0.02" value="${theme.bgOpacity}"></label>
          <label class="field-label">底层壁纸模糊度：<strong id="val-blur">${theme.bgBlur}px</strong><input id="set-blur" type="range" min="0" max="28" step="1" value="${theme.bgBlur}"></label>
        </section>
        ${renderRichToolSettingsSection()}
        <section class="card-section"><h3>全能办公与效率套件</h3>
          <div class="row-inline">
            <button type="button" class="btn" id="btn-set-mcp">远程 MCP 工具（${escapeHtml(getMcpSummaryLabel())}）</button>
            <button type="button" class="btn" id="btn-set-webdav">WebDAV 同步（${escapeHtml(getWebDavSummaryLabel())}）</button>
            <button type="button" class="btn" id="btn-set-summary">上下文压缩摘要</button>
            <button type="button" class="btn" id="btn-set-assist-tasks">计划与备忘录</button>
            <button type="button" class="btn" id="btn-set-assist-memory">助理长期记忆</button>
          </div>
          <p class="hint-text">PDF 文档解析：${canExtractPdfNative() ? 'iOS 原生 PDFKit 已就绪（点击输入框附件按钮即可选择 .pdf 提取纯文本）。' : '当前平台暂不支持本地 PDF 提取（仅 iOS 原生 PDFKit 支持）。'}</p>
        </section>
        <section class="card-section"><h3>系统提示词与 RP 净化诊断</h3>
          <div class="row-inline">
            <button type="button" class="btn btn-primary" id="btn-set-prompts">系统提示词（伴侣模式 / RPG）</button>
            <button type="button" class="btn" id="btn-set-regex">展示 / 语音正则规则</button>
            <button type="button" class="btn" id="btn-set-inspector">发包 &amp; KV-Cache 透视</button>
          </div>
        </section>
        ${renderOfficePromptCard(settings)}
        <section class="card-section"><h3>真机自检与性能实验室</h3>
          <p class="hint-text">内置黑匣子运行遥测、本地存储/语音/摄像头/API 专项体检、白名单命令台与一键脱敏日志导出（绝不泄露任何密钥）。</p>
          <div class="row-inline"><button type="button" class="btn btn-primary" id="btn-set-diag">打开自检日志与测试台</button></div>
        </section>
      </div></div>`;

    for (const s of depth0.slots) { const ta = container.querySelector(`[data-d0-txt="${s.id}"]`); if (ta) ta.value = s.content; }
    const q = sel => container.querySelector(sel);
    q('[data-close-settings]').onclick = closeSheet;
    container.querySelectorAll('[data-sel-p]').forEach(b => { b.onclick = () => { settings = saveSettings({ defaultChatProviderId: b.dataset.selP }); flushNativeSettings(); editingId = settings.defaultChatProviderId; render(); onUpdated?.(); }; });
    container.querySelectorAll('[data-edit-p]').forEach(b => { b.onclick = () => { editingId = b.dataset.editP; render(); }; });
    q('#btn-add-p').onclick = () => { const id = `custom_${Date.now().toString(36)}`; settings = saveSettings({ chatProviders: [...settings.chatProviders, { id, name: '新接口', protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' }], defaultChatProviderId: id }); flushNativeSettings(); editingId = id; render(); };
    if (q('#btn-del-p')) q('#btn-del-p').onclick = () => { const list = settings.chatProviders.filter(p => p.id !== active.id); settings = saveSettings({ chatProviders: list, defaultChatProviderId: list[0]?.id || '' }); flushNativeSettings(); editingId = settings.defaultChatProviderId; render(); onUpdated?.(); };
    q('#btn-save-p').onclick = () => {
      const upd = { ...active, name: q('#p-name').value.trim() || active.id, protocol: isManaged ? 'qiban-app' : q('#p-proto').value, baseUrl: isManaged ? active.baseUrl : q('#p-url').value.trim(), apiKey: q('#p-key').value.trim(), model: q('#p-model').value.trim() };
      const list = settings.chatProviders.some(p => p.id === upd.id) ? settings.chatProviders.map(p => (p.id === upd.id ? upd : p)) : [...settings.chatProviders, upd];
      settings = saveSettings({ chatProviders: list, defaultChatProviderId: upd.id }); flushNativeSettings(); editingId = upd.id; showToast?.('接口配置已保存'); render(); onUpdated?.();
    };
    q('#btn-save-pro').onclick = () => {
      proCfg = saveProOverrideConfig({ providerId: q('#pro-provider').value, modelId: q('#pro-model').value });
      flushNativeSettings();
      showToast?.(proCfg.modelId || proCfg.providerId ? '单轮高配（Pro）覆盖模型已保存' : '已清空 Pro 覆盖配置');
      onUpdated?.();
    };
    q('#btn-clr-pro').onclick = () => { proCfg = saveProOverrideConfig({ providerId: '', modelId: '' }); flushNativeSettings(); render(); onUpdated?.(); showToast?.('已清空 Pro 覆盖配置'); };

    const bindSamplingSlider = (sel, valSel, key, extra) => {
      const el = q(sel); if (!el) return;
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
    q('#set-autosum-hard').onchange = e => {
      advanced = saveAdvancedSettings({ hardTokenThreshold: Number(e.target.value) }); flushNativeSettings();
      e.target.value = String(advanced.hardTokenThreshold);
    };
    q('#set-autosum-idle').onchange = e => {
      advanced = saveAdvancedSettings({ lazyIdleMinutes: Number(e.target.value) }); flushNativeSettings();
      e.target.value = String(advanced.lazyIdleMinutes);
    };
    q('#set-autosum-msg').onchange = e => {
      const prevKeep = advanced.autoSummaryKeepRecent;
      advanced = saveAdvancedSettings({ autoSummaryMsgThreshold: Number(e.target.value) });
      flushNativeSettings();
      const keepEl = q('#set-autosum-keep');
      if (keepEl) { keepEl.max = String(Math.max(6, advanced.autoSummaryMsgThreshold - AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS)); keepEl.value = String(advanced.autoSummaryKeepRecent); }
      if (advanced.autoSummaryKeepRecent !== prevKeep) showToast?.(`保留条数已校准为 ${advanced.autoSummaryKeepRecent}（需至少比消息阈值小 ${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS} 条）`);
    };
    q('#set-autosum-tok').onchange = e => { advanced = saveAdvancedSettings({ autoSummaryTokenThreshold: Number(e.target.value) }); flushNativeSettings(); };
    q('#set-autosum-keep').onchange = e => {
      const reqKeep = Math.round(Number(e.target.value));
      advanced = saveAdvancedSettings({ autoSummaryKeepRecent: reqKeep });
      flushNativeSettings();
      e.target.value = String(advanced.autoSummaryKeepRecent);
      if (Number.isFinite(reqKeep) && reqKeep > advanced.autoSummaryKeepRecent) showToast?.(`保留条数上限为消息阈值-${AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS}，已校准为 ${advanced.autoSummaryKeepRecent} 条`);
    };

    const saveD0 = () => { depth0 = { ...depth0, slots: depth0.slots.map(s => ({ id: s.id, name: q(`[data-d0-name="${s.id}"]`)?.value.trim() || `槽${s.id}`, content: q(`[data-d0-txt="${s.id}"]`)?.value || '' })) }; saveDepth0Config(depth0); onUpdated?.(); };
    container.querySelectorAll('[data-d0-act]').forEach(b => { b.onclick = () => { depth0 = { ...depth0, activeSlot: Number(b.dataset.d0Act) || 0 }; saveDepth0Config(depth0); flushNativeSettings(); render(); onUpdated?.(); }; });
    container.querySelectorAll('[data-d0-name],[data-d0-txt]').forEach(el => { el.oninput = saveD0; el.onchange = () => { saveD0(); flushNativeSettings(); }; });
    container.querySelectorAll('[data-d0-clr]').forEach(b => { b.onclick = () => { const ta = q(`[data-d0-txt="${b.dataset.d0Clr}"]`); if (ta) ta.value = ''; saveD0(); flushNativeSettings(); }; });

    container.querySelectorAll('[data-t-mode]').forEach(b => { b.onclick = () => { const nextMode = b.dataset.tMode; const nextAcc = pairedAccentForMode(theme.accentId, nextMode); theme = saveThemeSettings({ mode: nextMode, accentId: nextAcc }); flushNativeSettings(); void applyTheme(theme); render(); }; });
    container.querySelectorAll('[data-acc]').forEach(b => { b.onclick = () => { theme = saveThemeSettings({ accentId: b.dataset.acc }); flushNativeSettings(); void applyTheme(theme); render(); }; });
    q('#acc-custom').oninput = e => { theme = saveThemeSettings({ accentId: 'custom', customAccent: e.target.value }); void applyTheme(theme); };
    q('#acc-custom').onchange = () => flushNativeSettings();
    q('#btn-pick-bg').onclick = () => q('#bg-file').click();
    q('#bg-file').onchange = async e => {
      const f = e.target.files?.[0]; if (!f) return;
      try { const old = theme.bgMediaRef; const saved = await saveBlobAsMedia(f, { name: f.name, mime: f.type, category: 'wallpaper' }); theme = saveThemeSettings({ bgMediaRef: saved.dataRef }); flushNativeSettings(); if (old && old !== saved.dataRef) void deleteMedia(old); await applyTheme(theme); showToast?.('背景图已保存至媒体库'); render(); }
      catch (err) { showToast?.('背景图导入失败：' + (err?.message || err)); }
    };
    if (q('#btn-clr-bg')) q('#btn-clr-bg').onclick = async () => { const old = theme.bgMediaRef; theme = saveThemeSettings({ bgMediaRef: '' }); flushNativeSettings(); if (old) void deleteMedia(old); await applyTheme(theme); render(); };
    q('#set-op').oninput = e => { const v = Number(e.target.value); q('#val-op').textContent = `${Math.round(v * 100)}%`; theme = { ...theme, bgOpacity: v }; pendingThemePatch = { ...(pendingThemePatch || {}), bgOpacity: v }; void applyTheme(theme); scheduleSliderCommit(); };
    q('#set-op').onchange = () => commitPendingNow();
    q('#set-blur').oninput = e => { const v = Number(e.target.value); q('#val-blur').textContent = `${v}px`; theme = { ...theme, bgBlur: v }; pendingThemePatch = { ...(pendingThemePatch || {}), bgBlur: v }; void applyTheme(theme); scheduleSliderCommit(); };
    q('#set-blur').onchange = () => commitPendingNow();
    bindRichToolSettingsEvents(container, { onUpdated, showToast });
    bindOfficePromptCardEvents(container, { onUpdated, showToast });
    if (q('#btn-set-mcp')) q('#btn-set-mcp').onclick = () => { commitPendingNow(); container.hidden = true; onOpenMcp?.(); };
    if (q('#btn-set-webdav')) q('#btn-set-webdav').onclick = () => { commitPendingNow(); container.hidden = true; onOpenWebDav?.(); };
    if (q('#btn-set-summary')) q('#btn-set-summary').onclick = () => { commitPendingNow(); container.hidden = true; onOpenSummary?.(); };
    if (q('#btn-set-assist-tasks')) q('#btn-set-assist-tasks').onclick = () => { commitPendingNow(); container.hidden = true; onOpenAssistTasks?.(); };
    if (q('#btn-set-assist-memory')) q('#btn-set-assist-memory').onclick = () => { commitPendingNow(); container.hidden = true; onOpenAssistMemory?.(); };
    if (q('#btn-set-prompts')) q('#btn-set-prompts').onclick = () => { commitPendingNow(); container.hidden = true; onOpenPrompts?.(); };
    if (q('#btn-set-regex')) q('#btn-set-regex').onclick = () => { commitPendingNow(); container.hidden = true; onOpenRegex?.(); };
    if (q('#btn-set-inspector')) q('#btn-set-inspector').onclick = () => { commitPendingNow(); container.hidden = true; onOpenInspector?.(); };
    if (q('#btn-set-diag')) q('#btn-set-diag').onclick = () => { commitPendingNow(); container.hidden = true; onOpenDiagnostics?.(); };
  };

  container.onclick = e => { if (e.target === container) closeSheet(); };
  container.hidden = false;
  render();
}
