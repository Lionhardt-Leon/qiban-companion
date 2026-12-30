/* Dual-mode rich-tool switches, overseas image toggle, optional Serper Google & QWeather Vault config (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { flushNativeSettings } from './settings.js';
import { isNativeToolProxyAvailable, loadToolConfig, normalizeWeatherBaseUrl, saveToolConfig } from './tool_proxy_client.js';

export function renderRichToolSettingsSection() {
  const cfg = loadToolConfig();
  const nativeReady = isNativeToolProxyAvailable();
  const qwActive = Boolean(cfg.weather.baseUrl && cfg.weather.apiKey);
  const serperActive = Boolean(cfg.search?.serperApiKey);
  const statusText = nativeReady ? '原生双泳道并发代理已就绪' : '仅移动端原生容器可用（网页模式自动静默）';
  const weatherStatus = qwActive
    ? `当前天气源：和风天气 QWeather（${escapeHtml(cfg.weather.baseUrl)}）`
    : '当前天气源：默认免 Key Open-Meteo（填下方和风配置后自动升级）';
  const serperStatus = serperActive
    ? '已配置 Serper API Key：开启外网检索后叠加正牌 Google 搜索与 Google 图片（硬件 Vault 加密）'
    : '未配置（选填；不填仍可免费使用上述 6 大免 Key 海外图源与百科）';

  return `<section class="card-section"><h3>联网搜图、海外图源与实时天气</h3>
    <p class="hint-text">${statusText} · 协议前缀静态冻结，零破坏 KV-Cache。</p>
    <label class="switch-row"><span>联网搜图与交互图表（助理 / 办公模式 · 默认开启）</span><input id="set-tool-assistant" class="ui-switch" type="checkbox" ${cfg.richTools.assistantEnabled ? 'checked' : ''}></label>
    <label class="switch-row"><span>联网搜图与交互图表（伴侣模式 · 按需开启）</span><input id="set-tool-companion" class="ui-switch" type="checkbox" ${cfg.richTools.companionEnabled ? 'checked' : ''}></label>
    <div style="padding-top:8px;border-top:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:8px">
      <label class="switch-row"><span>启用外网检索与海外图源（需配合 VPN）</span><input id="set-tool-overseas" class="ui-switch" type="checkbox" ${cfg.overseasSearch ? 'checked' : ''}></label>
      <p class="hint-text">开启后并发接入 Bing 国际版、DuckDuckGo、维基百科 / Wikimedia、Openverse 与 Bangumi / Jikan 角色库（默认关闭；关闭时仅用国内免 VPN 兜底）。</p>
      <strong style="font-size:13px">Google 搜索 / 搜图（Serper API Key · 选填）</strong>
      <p class="hint-text" id="tool-serper-status">${serperStatus}</p>
      <label class="field-label">Serper API Key（填入后叠加正牌 Google 搜索与搜图，硬件 Vault 加密保护）<input id="tool-serper-key" type="password" value="${escapeHtml(cfg.search?.serperApiKey || '')}" placeholder="选填，留空仍免费使用 6 大海外源" autocomplete="off"></label>
      <div class="row-inline">
        <button type="button" class="btn btn-primary" id="btn-save-serper">保存 Google Key</button>
        <button type="button" class="btn" id="btn-clr-serper">清除 Key</button>
      </div>
    </div>
    <div style="padding-top:8px;border-top:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:8px">
      <strong style="font-size:13px">和风天气（QWeather）自定义配置（可选）</strong>
      <p class="hint-text" id="tool-qw-status">${weatherStatus}</p>
      <label class="field-label">自定义 API Host（留空走 Open-Meteo）<input id="tool-qw-host" type="url" value="${escapeHtml(cfg.weather.baseUrl || '')}" placeholder="https://your-host.qweatherapi.com"></label>
      <label class="field-label">和风 API Key（自动经设备硬件钥匙串加密）<input id="tool-qw-key" type="password" value="${escapeHtml(cfg.weather.apiKey || '')}" placeholder="留空默认走免 Key Open-Meteo" autocomplete="off"></label>
      <div class="row-inline">
        <button type="button" class="btn btn-primary" id="btn-save-qweather">保存和风配置</button>
        <button type="button" class="btn" id="btn-clr-qweather">恢复免 Key</button>
      </div>
    </div>
  </section>`;
}

export function bindRichToolSettingsEvents(container, { onUpdated, showToast } = {}) {
  const q = sel => container?.querySelector?.(sel);
  const assistEl = q('#set-tool-assistant');
  if (assistEl) {
    assistEl.onchange = e => {
      saveToolConfig({ richTools: { assistantEnabled: e.target.checked } });
      flushNativeSettings();
      onUpdated?.();
    };
  }
  const compEl = q('#set-tool-companion');
  if (compEl) {
    compEl.onchange = e => {
      saveToolConfig({ richTools: { companionEnabled: e.target.checked } });
      flushNativeSettings();
      onUpdated?.();
    };
  }
  const overseasEl = q('#set-tool-overseas');
  if (overseasEl) {
    overseasEl.onchange = e => {
      saveToolConfig({ overseasSearch: e.target.checked });
      flushNativeSettings();
      showToast?.(e.target.checked ? '已开启外网检索与 6 大海外图源（需 VPN）' : '已关闭外网检索，仅走国内免 VPN 源');
      onUpdated?.();
    };
  }
  const saveSerperBtn = q('#btn-save-serper');
  if (saveSerperBtn) {
    saveSerperBtn.onclick = () => {
      const rawKey = q('#tool-serper-key')?.value?.trim() || '';
      const saved = saveToolConfig({ search: { serperApiKey: rawKey } });
      flushNativeSettings();
      const statusEl = q('#tool-serper-status');
      if (statusEl) {
        statusEl.textContent = saved.search?.serperApiKey
          ? '已配置 Serper API Key：开启外网检索后叠加正牌 Google 搜索与 Google 图片（硬件 Vault 加密）'
          : '未配置（选填；不填仍可免费使用上述 6 大免 Key 海外图源与百科）';
      }
      showToast?.(saved.search?.serperApiKey ? 'Serper Google API Key 已加密保存' : '已清除 Serper Key');
      onUpdated?.();
    };
  }
  const clrSerperBtn = q('#btn-clr-serper');
  if (clrSerperBtn) {
    clrSerperBtn.onclick = () => {
      saveToolConfig({ search: { serperApiKey: '' } });
      flushNativeSettings();
      if (q('#tool-serper-key')) q('#tool-serper-key').value = '';
      const statusEl = q('#tool-serper-status');
      if (statusEl) statusEl.textContent = '未配置（选填；不填仍可免费使用上述 6 大免 Key 海外图源与百科）';
      showToast?.('已清除 Serper Key，继续免费使用 6 大海外源');
      onUpdated?.();
    };
  }
  const saveBtn = q('#btn-save-qweather');
  if (saveBtn) {
    saveBtn.onclick = () => {
      const rawHost = q('#tool-qw-host')?.value?.trim() || '';
      const rawKey = q('#tool-qw-key')?.value?.trim() || '';
      if (rawKey && !rawHost) {
        showToast?.('填写和风 API Key 时需同时填写有效的自定义 Host');
        return;
      }
      const normHost = rawHost ? normalizeWeatherBaseUrl(rawHost) : '';
      if (rawHost && !normHost) {
        showToast?.('和风天气 Host 格式无效，请填写 https://... 地址');
        return;
      }
      const saved = saveToolConfig({ weather: { baseUrl: normHost, apiKey: normHost ? rawKey : '' } });
      flushNativeSettings();
      const statusEl = q('#tool-qw-status');
      if (statusEl) {
        statusEl.textContent = saved.weather.baseUrl && saved.weather.apiKey
          ? `当前天气源：和风天气 QWeather（${saved.weather.baseUrl}）`
          : '当前天气源：默认免 Key Open-Meteo（填下方和风配置后自动升级）';
      }
      if (q('#tool-qw-host')) q('#tool-qw-host').value = saved.weather.baseUrl;
      showToast?.(saved.weather.baseUrl && saved.weather.apiKey ? '和风天气配置已加密保存' : '已切换回免 Key Open-Meteo');
      onUpdated?.();
    };
  }
  const clrBtn = q('#btn-clr-qweather');
  if (clrBtn) {
    clrBtn.onclick = () => {
      saveToolConfig({ weather: { baseUrl: '', apiKey: '' } });
      flushNativeSettings();
      if (q('#tool-qw-host')) q('#tool-qw-host').value = '';
      if (q('#tool-qw-key')) q('#tool-qw-key').value = '';
      const statusEl = q('#tool-qw-status');
      if (statusEl) statusEl.textContent = '当前天气源：默认免 Key Open-Meteo（填下方和风配置后自动升级）';
      showToast?.('已清除和风配置，默认走免 Key Open-Meteo');
      onUpdated?.();
    };
  }
}
