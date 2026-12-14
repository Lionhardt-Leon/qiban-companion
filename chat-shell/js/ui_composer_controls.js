/* Streamlined composer toolbar: Thinking + Depth 0 + Controls Popover (Pro / Mode / MCP / Continue). */

import { cycleDepth0Slot, loadDepth0Config } from '../adapter/kv-cache.js';
import { getConversationMessages, saveAppStore } from './storage.js';
import {
  flushNativeSettings, getDefaultChatProvider, getProOverrideConfig, getSettings,
  isProOnceArmed, isProOverrideConfigured, resolveEffectiveChatSettings, saveSettings, setProOnceArmed
} from './settings.js';
import { THINKING_LABELS, getThinkingLevelsForProvider, normalizeEffortForProvider } from './llm_request.js';
import { loadMcpConfig, shouldEnableMcpForConversation } from './mcp_client.js';

const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));

export function setControlsPopoverOpen(open) {
  const pop = $('composer-controls-popover');
  const btn = $('pill-controls');
  if (!pop || !btn) return false;
  const next = Boolean(open);
  pop.hidden = !next;
  btn.setAttribute('aria-expanded', String(next));
  btn.classList.toggle('is-open', next);
  return next;
}

export function renderComposerControls({ conv = null, store = null, busy = false } = {}) {
  const settings = getSettings();
  const provider = getDefaultChatProvider(settings);
  const isPriv = conv?.type === 'private';
  const isGroup = conv?.type === 'group';
  const isAssist = conv?.mode === 'assistant';

  const effort = normalizeEffortForProvider(provider, settings.reasoningEffort || 'disabled');
  const tb = $('pill-thinking');
  if (tb) {
    tb.textContent = `思考: ${THINKING_LABELS[effort] || '关闭'}`;
    tb.classList.toggle('is-active', effort !== 'disabled');
  }

  const d0 = loadDepth0Config();
  const slot = d0.slots.find(s => s.id === d0.activeSlot && String(s.content || '').trim());
  const db = $('pill-depth0');
  if (db) {
    db.textContent = isAssist ? '特写: 办公跳过' : (slot ? `特写: ${slot.name}` : '特写: 关');
    db.classList.toggle('is-active', !isAssist && Boolean(slot));
    db.classList.toggle('is-muted', isAssist);
  }

  const proOn = isProOnceArmed();
  const proCfg = getProOverrideConfig();
  const proReady = isProOverrideConfigured(proCfg, settings);
  const proRes = proReady ? resolveEffectiveChatSettings(settings, { proOnce: true, proConfig: proCfg }) : null;
  const pb = $('pill-pro');
  if (pb) {
    pb.textContent = proOn && proRes?.proLabel ? `本轮 Pro: ${proRes.proLabel}` : (proOn ? '本轮 Pro: 开' : '本轮 Pro: 关');
    pb.classList.toggle('is-active', proOn);
    pb.classList.toggle('is-muted', !proOn && !proReady);
  }

  const mb = $('pill-mode');
  if (mb) {
    mb.hidden = isGroup;
    mb.textContent = isAssist ? '办公模式' : '伴侣模式';
    mb.classList.toggle('is-active', isAssist);
  }

  const mcpCfg = loadMcpConfig();
  const mcpOn = isPriv && shouldEnableMcpForConversation(conv, mcpCfg);
  const mcpBtn = $('pill-mcp');
  if (mcpBtn) {
    mcpBtn.hidden = !isPriv;
    mcpBtn.textContent = mcpOn ? 'MCP: 开' : 'MCP: 关';
    mcpBtn.classList.toggle('is-active', mcpOn);
    mcpBtn.classList.toggle('is-muted', !mcpCfg.enabled);
  }

  const lastMsg = conv && store ? getConversationMessages(store, conv.id).at(-1) : null;
  const canContinue = Boolean(isPriv && !busy && lastMsg?.role === 'assistant' && lastMsg.status !== 'typing');
  const cb = $('pill-continue');
  if (cb) {
    cb.disabled = !canContinue;
    cb.classList.toggle('is-muted', !canContinue);
  }

  const ctrlBtn = $('pill-controls');
  if (ctrlBtn) {
    const activeCount = (proOn ? 1 : 0) + (isAssist && isPriv ? 1 : 0) + (mcpOn ? 1 : 0);
    ctrlBtn.textContent = activeCount > 0 ? `🎛️ 调控 · ${activeCount}` : '🎛️ 调控';
    ctrlBtn.classList.toggle('is-active', activeCount > 0);
  }
}

export function bindComposerControls({
  getStore, setStore, getActiveConv, onToolbarRefresh, onFullRefresh,
  onOpenSettings, onOpenMcp, onContinue, showToast
} = {}) {
  const thinkingBtn = $('pill-thinking');
  if (thinkingBtn) {
    thinkingBtn.onclick = () => {
      const s = getSettings();
      const p = getDefaultChatProvider(s);
      const levels = getThinkingLevelsForProvider(p);
      const cur = normalizeEffortForProvider(p, s.reasoningEffort || 'disabled');
      saveSettings({ reasoningEffort: levels[(levels.indexOf(cur) + 1) % levels.length] });
      flushNativeSettings();
      onToolbarRefresh?.();
    };
  }

  const depth0Btn = $('pill-depth0');
  if (depth0Btn) {
    depth0Btn.onclick = () => {
      if (getActiveConv?.()?.mode === 'assistant') return showToast?.('当前为纯净办公模式，已自动跳过 Depth 0 预设');
      const r = cycleDepth0Slot();
      if (r.notice) showToast?.(r.notice);
      onToolbarRefresh?.();
    };
  }

  const ctrlBtn = $('pill-controls');
  const pop = $('composer-controls-popover');
  if (ctrlBtn && pop) {
    ctrlBtn.onclick = e => {
      e.stopPropagation();
      setControlsPopoverOpen(pop.hidden);
    };
    document.addEventListener('click', e => {
      if (pop.hidden) return;
      if (pop.contains(e.target) || ctrlBtn.contains(e.target)) return;
      setControlsPopoverOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !pop.hidden) setControlsPopoverOpen(false);
    });
  }

  const proBtn = $('pill-pro');
  if (proBtn) {
    proBtn.onclick = () => {
      if (isProOnceArmed()) { setProOnceArmed(false); onToolbarRefresh?.(); return; }
      if (!isProOverrideConfigured(getProOverrideConfig(), getSettings())) {
        setControlsPopoverOpen(false);
        showToast?.('请先在设置 → 模型区配置「单轮高配（Pro）覆盖模型」');
        onOpenSettings?.();
        return;
      }
      setProOnceArmed(true);
      onToolbarRefresh?.();
      showToast?.('已开启本轮 Pro 临时覆盖，发送下一条后自动复位');
    };
  }

  const modeBtn = $('pill-mode');
  if (modeBtn) {
    modeBtn.onclick = () => {
      const conv = getActiveConv?.(), store = getStore?.();
      if (!conv || !store || conv.type !== 'private') return;
      const nextMode = conv.mode === 'assistant' ? 'companion' : 'assistant';
      setStore?.(saveAppStore({ ...store, conversations: store.conversations.map(c => (c.id === conv.id ? { ...c, mode: nextMode } : c)) }));
      showToast?.(nextMode === 'assistant' ? '已切换至纯净办公模式' : '已切换至伴侣模式');
      setControlsPopoverOpen(false);
      onFullRefresh?.();
    };
  }

  const mcpBtn = $('pill-mcp');
  if (mcpBtn) {
    mcpBtn.onclick = () => {
      const conv = getActiveConv?.(), store = getStore?.(), cfg = loadMcpConfig();
      if (!conv || !store || conv.type !== 'private') return;
      if (!cfg.enabled || !cfg.servers.some(s => s.enabled)) {
        setControlsPopoverOpen(false);
        showToast?.('请先添加远程 MCP 服务并开启全局开关');
        onOpenMcp?.();
        return;
      }
      const nextOn = !shouldEnableMcpForConversation(conv, cfg);
      setStore?.(saveAppStore({ ...store, conversations: store.conversations.map(c => (c.id === conv.id ? { ...c, mcpEnabled: nextOn } : c)) }));
      showToast?.(nextOn ? '已为本会话开启远程 MCP 工具' : '已为本会话关闭远程 MCP 工具');
      onToolbarRefresh?.();
    };
  }

  const contBtn = $('pill-continue');
  if (contBtn) {
    contBtn.onclick = () => {
      setControlsPopoverOpen(false);
      onContinue?.('');
    };
  }
}
