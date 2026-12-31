/* Settings Pane A: General & Appearance / API Providers / Pro Override / Rich Tools (zero fetch/localStorage). */

import {
  ACCENT_PRESETS, flushNativeSettings, getProOverrideConfig,
  saveProOverrideConfig, saveSettings, saveThemeSettings
} from './settings.js';
import { pairedAccentForMode } from './theme_tokens.js';
import { deleteMedia, saveBlobAsMedia } from './media_store.js';
import { escapeHtml } from './markdown.js';
import { bindRichToolSettingsEvents, renderRichToolSettingsSection } from './ui_tool_settings.js';
import { openLanTransferModal } from './ui_lan_transfer_modal.js';
import { openOfficeFilesModal } from './ui_office_files_modal.js';

export function resolveEditingProvider(settings, editingId) {
  return (settings.chatProviders || []).find(p => p.id === editingId)
    || settings.chatProviders?.[0]
    || { id: 'custom_1', name: '自定义接口', protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' };
}

export function renderGeneralSettingsSections({ settings, theme, proCfg, editingId }) {
  const active = resolveEditingProvider(settings, editingId);
  const isManaged = active.id === 'qiban-app';
  const visibleProviders = (settings.chatProviders || []).filter(p => p.id !== 'qiban-app-vision');
  const providersHtml = visibleProviders.map(p => {
    const isAct = p.id === settings.defaultChatProviderId;
    return `<div class="provider-item ${isAct ? 'is-active' : ''}">
      <div style="min-width:0;flex:1">
        <strong style="font-size:13.5px">${escapeHtml(p.name || p.id)}</strong>
        <div class="hint-text" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(p.protocol)} · ${escapeHtml(p.model || '未填模型')}</div>
      </div>
      <div class="row-inline">
        <button type="button" class="btn ${isAct ? 'btn-primary' : ''}" data-sel-p="${escapeHtml(p.id)}">${isAct ? '当前' : '选用'}</button>
        <button type="button" class="btn" data-edit-p="${escapeHtml(p.id)}">编辑</button>
      </div>
    </div>`;
  }).join('');

  return `<section class="card-section"><h3>模型与多协议接口</h3>
    <div class="provider-list">${providersHtml}</div>
    <div class="row-inline">
      <button type="button" class="btn" id="btn-add-p">＋ 新增接口</button>
      ${!isManaged && settings.chatProviders.length > 1 ? '<button type="button" class="btn btn-danger" id="btn-del-p">删除编辑项</button>' : ''}
    </div>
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
        ${visibleProviders.map(p => `<option value="${escapeHtml(p.id)}" ${proCfg.providerId === p.id ? 'selected' : ''}>${escapeHtml(p.name || p.id)} (${escapeHtml(p.model || '未填')})</option>`).join('')}
      </select></label>
      <label class="field-label">覆盖模型 ID（留空则用所选提供商默认模型）<input id="pro-model" type="text" value="${escapeHtml(proCfg.modelId || '')}" placeholder="如：deepseek-v4-pro / gpt-5"></label>
      <div class="row-inline">
        <button type="button" class="btn" id="btn-save-pro">保存 Pro 覆盖</button>
        <button type="button" class="btn" id="btn-clr-pro">清空</button>
      </div>
    </div>
  </section>
  <section class="card-section"><h3>双态高定视觉主题</h3>
    <div class="row-inline">
      <button type="button" class="btn ${theme.mode === 'obsidian' ? 'btn-primary' : ''}" data-t-mode="obsidian">暗夜丝绒 Obsidian</button>
      <button type="button" class="btn ${theme.mode === 'paper' ? 'btn-primary' : ''}" data-t-mode="paper">暖调宣纸 Paper</button>
    </div>
    <div class="field-label">主题强调色
      <div class="swatch-row">
        ${ACCENT_PRESETS.map(p => `<button type="button" class="swatch ${theme.accentId === p.id ? 'is-active' : ''}" style="background:${p.color}" title="${escapeHtml(p.name)}" data-acc="${p.id}"></button>`).join('')}
        <input id="acc-custom" type="color" value="${escapeHtml(theme.customAccent)}" title="自定义取色" style="width:36px;height:30px;border:none;background:transparent;padding:0">
      </div>
    </div>
    <div class="row-inline">
      <input id="bg-file" type="file" accept="image/*" hidden>
      <button type="button" class="btn" id="btn-pick-bg">导入全 App 背景图片（存 IDB）</button>
      ${theme.bgMediaRef ? '<button type="button" class="btn btn-danger" id="btn-clr-bg">移除背景图</button>' : ''}
    </div>
    <label class="field-label">背景遮罩透明度：<strong id="val-op">${Math.round(theme.bgOpacity * 100)}%</strong><input id="set-op" type="range" min="0.2" max="0.96" step="0.02" value="${theme.bgOpacity}"></label>
    <label class="field-label">底层壁纸模糊度：<strong id="val-blur">${theme.bgBlur}px</strong><input id="set-blur" type="range" min="0" max="28" step="1" value="${theme.bgBlur}"></label>
  </section>
  <section class="card-section"><h3>局域网网页快传与办公文件目录</h3>
    <p class="hint-text">开启独立临时端口与 6 位 PIN 免装软件电脑传书/传包；所有 AI 生成的 Word / Excel / ZIP / TXT 均自动归档于办公文件目录。</p>
    <div class="row-inline">
      <button type="button" class="btn btn-primary" id="btn-open-lan-transfer">局域网网页快传（电脑传书/传包）</button>
      <button type="button" class="btn" id="btn-open-office-files-gen">办公文件目录</button>
    </div>
  </section>
  ${renderRichToolSettingsSection()}`;
}

export function bindGeneralSettingsEvents(container, {
  getState, setState, applyTheme, scheduleSliderCommit, commitPendingNow, render, onUpdated, showToast
}) {
  const q = sel => container.querySelector(sel);
  const { settings, theme, editingId } = getState();
  const active = resolveEditingProvider(settings, editingId);
  const isManaged = active.id === 'qiban-app';

  container.querySelectorAll('[data-sel-p]').forEach(b => {
    b.onclick = () => {
      const next = saveSettings({ defaultChatProviderId: b.dataset.selP });
      flushNativeSettings();
      setState({ settings: next, editingId: next.defaultChatProviderId });
      render();
      onUpdated?.();
    };
  });
  container.querySelectorAll('[data-edit-p]').forEach(b => {
    b.onclick = () => {
      setState({ editingId: b.dataset.editP });
      render();
    };
  });
  if (q('#btn-add-p')) {
    q('#btn-add-p').onclick = () => {
      const id = `custom_${Date.now().toString(36)}`;
      const cur = getState().settings;
      const next = saveSettings({
        chatProviders: [...cur.chatProviders, { id, name: '新接口', protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat' }],
        defaultChatProviderId: id
      });
      flushNativeSettings();
      setState({ settings: next, editingId: id });
      render();
    };
  }
  if (q('#btn-del-p')) {
    q('#btn-del-p').onclick = () => {
      const cur = getState().settings;
      const list = cur.chatProviders.filter(p => p.id !== active.id);
      const next = saveSettings({ chatProviders: list, defaultChatProviderId: list[0]?.id || '' });
      flushNativeSettings();
      setState({ settings: next, editingId: next.defaultChatProviderId });
      render();
      onUpdated?.();
    };
  }
  if (q('#btn-save-p')) {
    q('#btn-save-p').onclick = () => {
      const cur = getState().settings;
      const upd = {
        ...active,
        name: q('#p-name').value.trim() || active.id,
        protocol: isManaged ? 'qiban-app' : q('#p-proto').value,
        baseUrl: isManaged ? active.baseUrl : q('#p-url').value.trim(),
        apiKey: q('#p-key').value.trim(),
        model: q('#p-model').value.trim()
      };
      const list = cur.chatProviders.some(p => p.id === upd.id)
        ? cur.chatProviders.map(p => (p.id === upd.id ? upd : p))
        : [...cur.chatProviders, upd];
      const next = saveSettings({ chatProviders: list, defaultChatProviderId: upd.id });
      flushNativeSettings();
      setState({ settings: next, editingId: upd.id });
      showToast?.('接口配置已保存');
      render();
      onUpdated?.();
    };
  }
  if (q('#btn-save-pro')) {
    q('#btn-save-pro').onclick = () => {
      const proCfg = saveProOverrideConfig({ providerId: q('#pro-provider').value, modelId: q('#pro-model').value });
      flushNativeSettings();
      setState({ proCfg });
      showToast?.(proCfg.modelId || proCfg.providerId ? '单轮高配（Pro）覆盖模型已保存' : '已清空 Pro 覆盖配置');
      onUpdated?.();
    };
  }
  if (q('#btn-clr-pro')) {
    q('#btn-clr-pro').onclick = () => {
      const proCfg = saveProOverrideConfig({ providerId: '', modelId: '' });
      flushNativeSettings();
      setState({ proCfg });
      render();
      onUpdated?.();
      showToast?.('已清空 Pro 覆盖配置');
    };
  }

  container.querySelectorAll('[data-t-mode]').forEach(b => {
    b.onclick = () => {
      const nextMode = b.dataset.tMode;
      const curTheme = getState().theme;
      const nextTheme = saveThemeSettings({ mode: nextMode, accentId: pairedAccentForMode(curTheme.accentId, nextMode) });
      flushNativeSettings();
      setState({ theme: nextTheme });
      void applyTheme(nextTheme);
      render();
    };
  });
  container.querySelectorAll('[data-acc]').forEach(b => {
    b.onclick = () => {
      const nextTheme = saveThemeSettings({ accentId: b.dataset.acc });
      flushNativeSettings();
      setState({ theme: nextTheme });
      void applyTheme(nextTheme);
      render();
    };
  });
  if (q('#acc-custom')) {
    q('#acc-custom').oninput = e => {
      const nextTheme = saveThemeSettings({ accentId: 'custom', customAccent: e.target.value });
      setState({ theme: nextTheme });
      void applyTheme(nextTheme);
    };
    q('#acc-custom').onchange = () => flushNativeSettings();
  }
  if (q('#btn-pick-bg')) q('#btn-pick-bg').onclick = () => q('#bg-file')?.click();
  if (q('#bg-file')) {
    q('#bg-file').onchange = async e => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const old = getState().theme.bgMediaRef;
        const saved = await saveBlobAsMedia(f, { name: f.name, mime: f.type, category: 'wallpaper' });
        const nextTheme = saveThemeSettings({ bgMediaRef: saved.dataRef });
        flushNativeSettings();
        if (old && old !== saved.dataRef) void deleteMedia(old);
        setState({ theme: nextTheme });
        await applyTheme(nextTheme);
        showToast?.('背景图已保存至媒体库');
        render();
      } catch (err) {
        showToast?.('背景图导入失败：' + (err?.message || err));
      }
    };
  }
  if (q('#btn-clr-bg')) {
    q('#btn-clr-bg').onclick = async () => {
      const old = getState().theme.bgMediaRef;
      const nextTheme = saveThemeSettings({ bgMediaRef: '' });
      flushNativeSettings();
      if (old) void deleteMedia(old);
      setState({ theme: nextTheme });
      await applyTheme(nextTheme);
      render();
    };
  }
  if (q('#set-op')) {
    q('#set-op').oninput = e => {
      const v = Number(e.target.value);
      q('#val-op').textContent = `${Math.round(v * 100)}%`;
      const nextTheme = { ...getState().theme, bgOpacity: v };
      setState({ theme: nextTheme, pendingThemePatch: { bgOpacity: v } });
      void applyTheme(nextTheme);
      scheduleSliderCommit();
    };
    q('#set-op').onchange = () => commitPendingNow();
  }
  if (q('#set-blur')) {
    q('#set-blur').oninput = e => {
      const v = Number(e.target.value);
      q('#val-blur').textContent = `${v}px`;
      const nextTheme = { ...getState().theme, bgBlur: v };
      setState({ theme: nextTheme, pendingThemePatch: { bgBlur: v } });
      void applyTheme(nextTheme);
      scheduleSliderCommit();
    };
    q('#set-blur').onchange = () => commitPendingNow();
  }
  if (q('#btn-open-lan-transfer')) {
    q('#btn-open-lan-transfer').onclick = () => {
      const lanModal = container.ownerDocument?.getElementById?.('lan-transfer-modal');
      if (lanModal) openLanTransferModal(lanModal, { showToast, onUpdated });
    };
  }
  if (q('#btn-open-office-files-gen')) {
    q('#btn-open-office-files-gen').onclick = () => {
      const filesModal = container.ownerDocument?.getElementById?.('office-files-modal');
      if (filesModal) openOfficeFilesModal(filesModal, { showToast });
    };
  }
  bindRichToolSettingsEvents(container, { onUpdated, showToast });
  return { proCfg: getProOverrideConfig(), theme };
}
