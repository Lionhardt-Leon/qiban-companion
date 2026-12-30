/* Lightweight UI helpers for Flash->Pro cold-switch bar & composer reply-length segment (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { flushNativeSettings, getProOverrideConfig, getSettings, isProOverrideConfigured } from './settings.js';
import { resolveEffectiveParams } from './mode_params.js';
import { getConversationMessages } from './storage.js';
import {
  evaluateProColdSwitchGuard,
  muteProColdSwitchForConversation,
  resolveReplyLengthConfig,
  setReplyLengthPresetId
} from './composer_guardrails.js';

const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));

let activeBar = null;
let keyBound = false;

export function isProColdSwitchBarOpen() {
  return Boolean(activeBar);
}

export function hideProColdSwitchBar() {
  const bar = $('pro-guard-bar');
  activeBar = null;
  if (!bar) return;
  bar.hidden = true;
  bar.replaceChildren();
}

export function showProColdSwitchBar({
  guard = null,
  confirmLabel = '确定切 Pro',
  onConfirm = null,
  onCancel = null
} = {}) {
  const bar = $('pro-guard-bar');
  if (!bar || !guard?.message) {
    onConfirm?.({ muteSession: false });
    return false;
  }

  if (!keyBound && typeof document !== 'undefined') {
    keyBound = true;
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && activeBar) {
        const cancelCb = activeBar.onCancel;
        hideProColdSwitchBar();
        cancelCb?.();
      }
    });
  }

  activeBar = { guard, onConfirm, onCancel };
  bar.hidden = false;
  bar.innerHTML = `<div class="pro-guard-msg">⚡ ${escapeHtml(guard.message)}</div>
    <div class="pro-guard-foot">
      <label class="pro-guard-mute"><input type="checkbox" id="pro-guard-mute-chk"> 本会话免再提醒</label>
      <div class="pro-guard-acts">
        <button type="button" class="btn" data-pro-guard-cancel>取消</button>
        <button type="button" class="btn btn-primary" data-pro-guard-ok>${escapeHtml(confirmLabel)}</button>
      </div>
    </div>`;

  bar.onclick = e => {
    if (e.target.closest?.('[data-pro-guard-cancel]')) {
      const cancelCb = activeBar?.onCancel;
      hideProColdSwitchBar();
      cancelCb?.();
      return;
    }
    if (e.target.closest?.('[data-pro-guard-ok]')) {
      const muteSession = Boolean(bar.querySelector('#pro-guard-mute-chk')?.checked);
      const convId = activeBar?.guard?.convId || '';
      const confirmCb = activeBar?.onConfirm;
      if (muteSession && convId) muteProColdSwitchForConversation(convId);
      hideProColdSwitchBar();
      confirmCb?.({ muteSession });
    }
  };
  return true;
}

export function guardProSwitchOrRun({
  conv = null,
  store = null,
  confirmLabel = '确定切 Pro',
  onMissingConfig = null,
  onWarnShown = null,
  onProceed = null,
  showToast = null
} = {}) {
  const s = getSettings(), proCfg = getProOverrideConfig();
  if (!isProOverrideConfigured(proCfg, s)) {
    showToast?.('请先在设置 → 模型区配置「单轮高配（Pro）覆盖模型」');
    onMissingConfig?.();
    return false;
  }
  const guard = evaluateProColdSwitchGuard({
    conversation: conv,
    messages: conv && store ? getConversationMessages(store, conv.id) : [],
    settings: s,
    proConfig: proCfg
  });
  if (guard.shouldWarn) {
    onWarnShown?.(guard);
    showProColdSwitchBar({ guard, confirmLabel, onConfirm: () => { void onProceed?.(); } });
    return false;
  }
  void onProceed?.();
  return true;
}

export function renderReplyLengthControl(conv = null, { skipCompanionTuning = false } = {}) {
  const cfg = skipCompanionTuning ? resolveReplyLengthConfig(conv, { presetId: 'default' }) : resolveReplyLengthConfig(conv);
  const hint = $('reply-len-hint');
  if (hint) hint.textContent = skipCompanionTuning ? '办公跳过（使用双档上限）' : cfg.hintLabel;
  const seg = $('reply-len-seg');
  if (seg) {
    seg.classList.toggle('is-muted', Boolean(skipCompanionTuning));
    seg.querySelectorAll('[data-reply-len]').forEach(btn => {
      const on = !skipCompanionTuning && btn.dataset.replyLen === cfg.id;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    });
  }
  return cfg;
}

export function bindReplyLengthControl({ getActiveConv, onToolbarRefresh, showToast } = {}) {
  const seg = $('reply-len-seg');
  if (!seg) return;
  seg.onclick = e => {
    const btn = e.target.closest?.('[data-reply-len]');
    if (!btn) return;
    const conv = getActiveConv?.();
    if (conv?.mode === 'assistant' && resolveEffectiveParams(getSettings(), conv).skipCompanionTuning) {
      showToast?.('办公模式已自动跳过伴侣篇幅调控，可在「设置 → 办公助手参数」调整');
      return;
    }
    const { preset } = setReplyLengthPresetId(btn.dataset.replyLen, { conversationId: conv?.id || '' });
    flushNativeSettings();
    onToolbarRefresh?.();
    showToast?.(preset.id === 'default' ? '已恢复默认回复篇幅（不限 max_tokens）' : `已切换回复篇幅：${preset.label}（上限 ${preset.maxTokens} tok）`);
  };
}
