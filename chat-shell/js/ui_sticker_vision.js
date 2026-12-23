/* Lightweight collapsible Sticker Vision Tagging settings subpanel (zero fetch/localStorage/indexedDB). */

import { escapeHtml } from './markdown.js';
import {
  STICKER_VISION_PROMPT_MAX_CHARS,
  flushNativeSettings,
  getAdvancedSettings,
  getSettings,
  saveAdvancedSettings
} from './settings.js';
import { DEFAULT_STICKER_VISION_PROMPT, resolveStickerVisionProvider } from './sticker_service.js';

export function listStickerVisionProviderOptions(settings = getSettings()) {
  const providers = Array.isArray(settings?.chatProviders) ? settings.chatProviders : [];
  const extras = providers
    .filter(p => p && p.id && p.id !== 'qiban-app-vision' && p.enabled !== false)
    .map(p => ({
      id: p.id,
      label: p.model ? `${p.name || p.id}（${p.model}）` : (p.name || p.id)
    }));
  return [{ id: '', label: '跟随默认（推荐/Flash）' }, ...extras];
}

export function formatStickerVisionSummary(settings = getSettings(), advanced = getAdvancedSettings()) {
  const route = resolveStickerVisionProvider(settings, { advancedSettings: advanced });
  const chan = route.isCustomProvider ? (route.provider?.name || route.provider?.id || '独立通道') : '默认通道';
  const promptTag = advanced?.stickerVisionPrompt ? '自定义词' : '默认防拒答词';
  return `${chan} · ${promptTag}`;
}

export function renderStickerVisionSettings({
  open = false,
  settings = getSettings(),
  advanced = getAdvancedSettings()
} = {}) {
  const opts = listStickerVisionProviderOptions(settings);
  const selectedId = String(advanced?.stickerVisionProviderId || '').trim();
  const route = resolveStickerVisionProvider(settings, { advancedSettings: advanced });
  const hasSelectedOption = !selectedId || opts.some(o => o.id === selectedId);
  const effectiveSelectValue = hasSelectedOption ? selectedId : '';
  const fallbackWarn = selectedId && route.fellBack
    ? '当前已选通道已移除、停用或未填模型，打标时将自动回落默认识图通道。'
    : '';
  const promptLen = String(advanced?.stickerVisionPrompt || '').length;
  const badge = formatStickerVisionSummary(settings, advanced);

  return `<details id="stk-vision-details" class="card-section sticker-vision-settings"${open ? ' open' : ''}>
    <summary class="sticker-vision-summary">
      <span>识图打标设置</span>
      <span id="stk-vision-badge" class="conv-item-badge">${escapeHtml(badge)}</span>
    </summary>
    <div class="sticker-vision-body">
      <label class="field-label">打标识图接口
        <select id="stk-vision-provider">
          ${opts.map(o => `<option value="${escapeHtml(o.id)}"${effectiveSelectValue === o.id ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
        </select>
      </label>
      <p id="stk-vision-fallback" class="hint-text" style="color:var(--warning)"${fallbackWarn ? '' : ' hidden'}>${escapeHtml(fallbackWarn)}</p>
      <p class="hint-text">默认跟随系统识图/Flash 通道；也可切换至设置中已建立的第三方低审查 Vision 或局域网本地视觉通道（API Key 仍由硬件钥匙串隔离，绝不写入此处）。</p>
      <label class="field-label">自定义打标提示词（留空回退内置防拒答词 · 上限 ${STICKER_VISION_PROMPT_MAX_CHARS} 字）
        <textarea id="stk-vision-prompt" rows="3" maxlength="${STICKER_VISION_PROMPT_MAX_CHARS}" placeholder="${escapeHtml(DEFAULT_STICKER_VISION_PROMPT)}"></textarea>
      </label>
      <div class="row-inline" style="justify-content:space-between">
        <span id="stk-vision-count" class="hint-text">${promptLen}/${STICKER_VISION_PROMPT_MAX_CHARS}</span>
        <button type="button" class="btn" id="stk-vision-reset">恢复默认防拒答词</button>
      </div>
    </div>
  </details>`;
}

export function bindStickerVisionSettings(modal, { onToggleOpen = null, showToast = null } = {}) {
  if (!modal) return () => {};
  const details = modal.querySelector('#stk-vision-details');
  const select = modal.querySelector('#stk-vision-provider');
  const textarea = modal.querySelector('#stk-vision-prompt');
  const resetBtn = modal.querySelector('#stk-vision-reset');
  const countEl = modal.querySelector('#stk-vision-count');
  const badgeEl = modal.querySelector('#stk-vision-badge');
  const fallbackEl = modal.querySelector('#stk-vision-fallback');
  let flushTimer = 0, pendingFlush = false;

  const refreshMeta = adv => {
    const settings = getSettings();
    if (countEl) countEl.textContent = `${String(adv.stickerVisionPrompt || '').length}/${STICKER_VISION_PROMPT_MAX_CHARS}`;
    if (badgeEl) badgeEl.textContent = formatStickerVisionSummary(settings, adv);
    if (fallbackEl) {
      const route = resolveStickerVisionProvider(settings, { advancedSettings: adv });
      const warn = adv.stickerVisionProviderId && route.fellBack
        ? '当前已选通道已移除、停用或未填模型，打标时将自动回落默认识图通道。'
        : '';
      fallbackEl.textContent = warn;
      fallbackEl.hidden = !warn;
    }
  };

  const flushNow = () => {
    if (!pendingFlush && !flushTimer) return;
    if (flushTimer) { clearTimeout(flushTimer); flushTimer = 0; }
    pendingFlush = false;
    if (textarea) saveAdvancedSettings({ stickerVisionPrompt: textarea.value });
    flushNativeSettings();
  };

  if (textarea) textarea.value = getAdvancedSettings().stickerVisionPrompt || '';
  if (details) details.ontoggle = () => onToggleOpen?.(Boolean(details.open));

  if (select) {
    select.onchange = () => {
      const saved = saveAdvancedSettings({ stickerVisionProviderId: select.value });
      flushNativeSettings();
      refreshMeta(saved);
      showToast?.(saved.stickerVisionProviderId ? '已切换独立识图打标接口' : '已切换为跟随默认识图接口');
    };
  }

  if (textarea) {
    textarea.oninput = () => {
      const saved = saveAdvancedSettings({ stickerVisionPrompt: textarea.value });
      refreshMeta(saved);
      pendingFlush = true;
      clearTimeout(flushTimer);
      flushTimer = setTimeout(() => { flushTimer = 0; pendingFlush = false; flushNativeSettings(); }, 250);
    };
    textarea.onchange = () => {
      if (flushTimer) { clearTimeout(flushTimer); flushTimer = 0; }
      pendingFlush = false;
      const saved = saveAdvancedSettings({ stickerVisionPrompt: textarea.value });
      flushNativeSettings();
      refreshMeta(saved);
    };
  }

  if (resetBtn) {
    resetBtn.onclick = () => {
      if (flushTimer) { clearTimeout(flushTimer); flushTimer = 0; }
      pendingFlush = false;
      if (textarea) textarea.value = '';
      const saved = saveAdvancedSettings({ stickerVisionPrompt: '' });
      flushNativeSettings();
      refreshMeta(saved);
      showToast?.('已恢复默认防拒答打标提示词');
    };
  }

  return flushNow;
}
