/* Dedicated Office Mode System Prompt editor card (all buttons rendered & wired in one file, zero fetch/localStorage). */

import { DEFAULT_ASSISTANT_SYSTEM_PROMPT, hasCustomAssistantPrompt } from './assistant_office_prompt.js';
import { flushNativeSettings, getSettings, saveSettings } from './settings.js';

export function renderOfficePromptCard(settings = getSettings()) {
  const isCustom = hasCustomAssistantPrompt(settings);
  const displayText = isCustom ? String(settings.assistantSystemPrompt || '') : DEFAULT_ASSISTANT_SYSTEM_PROMPT;
  const badgeText = isCustom ? '已自定义' : '默认模板';
  return `<section class="card-section">
    <div class="row-inline" style="justify-content:space-between;flex-wrap:wrap">
      <h3>办公模式系统提示词</h3>
      <div class="row-inline" style="gap:6px">
        <span class="conv-item-badge" id="office-prompt-badge">${badgeText}</span>
        <span class="conv-item-badge" id="office-prompt-len">${displayText.length} 字</span>
      </div>
    </div>
    <p class="hint-text">独立作用于办公 / 助理模式（首轮静态冻结保 KV-Cache），与伴侣模式物理隔离；留空或点击恢复将使用内置完整默认模板。</p>
    <details>
      <summary style="cursor:pointer;font-size:13px;font-weight:600">展开查看 / 自定义办公模式系统提示词</summary>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
        <textarea id="office-prompt-input" rows="8" placeholder="办公模式专属系统提示词（留空则自动使用内置完整版默认模板）" style="width:100%;padding:8px;border:1px solid var(--border-hairline);border-radius:10px;background:var(--bg-surface);resize:vertical"></textarea>
        <div class="row-inline" style="flex-wrap:wrap">
          <button type="button" class="btn btn-primary" id="btn-save-office-prompt">保存办公提示词</button>
          <button type="button" class="btn" id="btn-reset-office-prompt">恢复默认模板</button>
        </div>
      </div>
    </details>
  </section>`;
}

export function bindOfficePromptCardEvents(container, { onUpdated, showToast } = {}) {
  const q = sel => container?.querySelector?.(sel);
  const ta = q('#office-prompt-input');
  const badge = q('#office-prompt-badge');
  const lenEl = q('#office-prompt-len');
  const saveBtn = q('#btn-save-office-prompt');
  const resetBtn = q('#btn-reset-office-prompt');
  if (!ta) return;

  const current = getSettings();
  const initialCustom = hasCustomAssistantPrompt(current);
  ta.value = initialCustom ? String(current.assistantSystemPrompt || '') : DEFAULT_ASSISTANT_SYSTEM_PROMPT;

  const syncMeta = (customFlag, len) => {
    if (badge) badge.textContent = customFlag ? '已自定义' : '默认模板';
    if (lenEl) lenEl.textContent = `${len} 字`;
  };

  syncMeta(initialCustom, ta.value.length);

  ta.oninput = () => {
    const raw = ta.value;
    const isModified = Boolean(raw.trim()) && raw.trim() !== DEFAULT_ASSISTANT_SYSTEM_PROMPT.trim();
    syncMeta(isModified, raw.length);
  };

  if (saveBtn) {
    saveBtn.onclick = () => {
      const raw = ta.value;
      const trimmed = raw.trim();
      const useDefault = !trimmed || trimmed === DEFAULT_ASSISTANT_SYSTEM_PROMPT.trim();
      saveSettings({ assistantSystemPrompt: useDefault ? '' : raw });
      flushNativeSettings();
      if (useDefault) {
        ta.value = DEFAULT_ASSISTANT_SYSTEM_PROMPT;
      }
      syncMeta(!useDefault, ta.value.length);
      showToast?.(useDefault ? '已使用办公模式内置默认模板' : '办公模式系统提示词已保存');
      onUpdated?.();
    };
  }

  if (resetBtn) {
    resetBtn.onclick = () => {
      saveSettings({ assistantSystemPrompt: '' });
      flushNativeSettings();
      ta.value = DEFAULT_ASSISTANT_SYSTEM_PROMPT;
      syncMeta(false, ta.value.length);
      showToast?.('已恢复办公模式默认系统提示词');
      onUpdated?.();
    };
  }
}
