/* Dual-mode rich-tool switches & optional QWeather Vault config section for Settings modal (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { flushNativeSettings } from './settings.js';
import { isNativeToolProxyAvailable, loadToolConfig, normalizeWeatherBaseUrl, saveToolConfig } from './tool_proxy_client.js';

export function renderRichToolSettingsSection() {
  const cfg = loadToolConfig();
  const nativeReady = isNativeToolProxyAvailable();
  const qwActive = Boolean(cfg.weather.baseUrl && cfg.weather.apiKey);
  const statusText = nativeReady ? '原生双泳道并发代理已就绪' : '仅移动端原生容器可用（网页模式自动静默）';
  const weatherStatus = qwActive
    ? `当前天气源：和风天气 QWeather（${escapeHtml(cfg.weather.baseUrl)}）`
    : '当前天气源：默认免 Key Open-Meteo（填下方和风配置后自动升级）';

  return `<section class="card-section"><h3>联网搜图、交互图表与实时天气</h3>
    <p class="hint-text">${statusText} · 协议前缀静态冻结，零破坏 KV-Cache。</p>
    <label class="switch-row"><span>联网搜图与交互图表（助理 / 办公模式 · 默认开启）</span><input id="set-tool-assistant" class="ui-switch" type="checkbox" ${cfg.richTools.assistantEnabled ? 'checked' : ''}></label>
    <label class="switch-row"><span>联网搜图与交互图表（伴侣模式 · 按需开启）</span><input id="set-tool-companion" class="ui-switch" type="checkbox" ${cfg.richTools.companionEnabled ? 'checked' : ''}></label>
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
