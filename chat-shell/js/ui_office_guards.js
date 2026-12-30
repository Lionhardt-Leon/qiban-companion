/* Message-level office guard banners: thinking truncation actions & KB 0-call false-verification warning (zero fetch/localStorage). */

import {
  KB_GROUNDING_ACTION_LABEL,
  KB_GROUNDING_WARNING_TEXT,
  buildForceKbVerifyPrompt,
  evaluateKbGroundingGuard
} from './kb_grounding_guard.js';

export function buildTruncationActionBarEl(msg, { isLastAssistant = false, onQuickAction = null, doc = globalThis.document } = {}) {
  if (!doc || msg?.role !== 'assistant' || msg?.status === 'typing' || !msg?.meta?.qibanTruncatedEmpty) {
    return null;
  }
  const bar = doc.createElement('div');
  bar.className = 'qiban-guard-banner is-trunc';
  const label = doc.createElement('span');
  label.className = 'qiban-guard-text';
  label.textContent = '触发输出上限：可一键继续补全或重新生成';
  const acts = doc.createElement('div');
  acts.className = 'qiban-guard-acts';
  if (isLastAssistant) {
    const contBtn = doc.createElement('button');
    contBtn.type = 'button';
    contBtn.className = 'btn btn-primary qiban-guard-btn';
    contBtn.textContent = '继续生成';
    contBtn.onclick = e => {
      e?.stopPropagation?.();
      onQuickAction?.('continue', msg.id);
    };
    acts.appendChild(contBtn);
  }
  const retryBtn = doc.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'btn qiban-guard-btn';
  retryBtn.textContent = '重新生成';
  retryBtn.onclick = e => {
    e?.stopPropagation?.();
    onQuickAction?.('regen', msg.id);
  };
  acts.appendChild(retryBtn);
  bar.append(label, acts);
  return bar;
}

export function buildKbGroundingBannerEl(msg, { conv = null, mountedKb = undefined, onForceKbVerify = null, doc = globalThis.document } = {}) {
  if (!doc || msg?.role !== 'assistant' || msg?.status !== 'sent') return null;
  const persisted = msg.meta?.qibanKbUnverified === true;
  const res = evaluateKbGroundingGuard({
    conversation: conv,
    mountedKb,
    toolCalls: msg.meta?.toolCalls,
    text: msg.text || ''
  });
  if (!persisted && !res.triggered) return null;
  const warningText = res.triggered ? res.warningText : KB_GROUNDING_WARNING_TEXT;
  const folderName = res.folderName || String(msg.meta?.qibanKbUnverifiedFolder || '');
  const bar = doc.createElement('div');
  bar.className = 'qiban-guard-banner is-kb-warn';
  bar.setAttribute('role', 'note');
  const txt = doc.createElement('span');
  txt.className = 'qiban-guard-text';
  txt.textContent = warningText;
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = 'btn qiban-guard-btn';
  btn.textContent = KB_GROUNDING_ACTION_LABEL;
  btn.onclick = e => {
    e?.stopPropagation?.();
    onForceKbVerify?.(buildForceKbVerifyPrompt({ folderName }));
  };
  bar.append(txt, btn);
  return bar;
}

export function appendOfficeGuardBanners(bubble, msg, { conv = null, isLastAssistant = false, onQuickAction = null, onForceKbVerify = null } = {}) {
  if (!bubble || !msg) return;
  const doc = bubble.ownerDocument || globalThis.document;
  const truncBar = buildTruncationActionBarEl(msg, { isLastAssistant, onQuickAction, doc });
  if (truncBar) bubble.appendChild(truncBar);
  const kbBar = buildKbGroundingBannerEl(msg, { conv, onForceKbVerify, doc });
  if (kbBar) bubble.appendChild(kbBar);
}
