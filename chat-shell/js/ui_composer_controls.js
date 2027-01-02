/* Streamlined composer toolbar: Thinking + Depth 0 + Controls Popover (Pro / Mode / MCP / Continue). */

import { cycleDepth0Slot, loadDepth0Config } from '../adapter/kv-cache.js';
import { getConversationMessages, saveAppStore } from './storage.js';
import {
  flushNativeSettings, getDefaultChatProvider, getProOverrideConfig, getSettings,
  isProOnceArmed, isProOverrideConfigured, resolveEffectiveChatSettings, saveSettings, setProOnceArmed
} from './settings.js';
import { THINKING_LABELS, getThinkingLevelsForProvider, normalizeEffortForProvider } from './llm_request.js';
import { resolveEffectiveParams } from './mode_params.js';
import { loadMcpConfig, shouldEnableMcpForConversation } from './mcp_client.js';
import { resolveRpgContext, upsertRpgCampaign, upsertRpgSlot } from './rpg_store.js';
import { bindReplyLengthControl, guardProSwitchOrRun, hideProColdSwitchBar, renderReplyLengthControl } from './ui_pro_guard.js';
import { iconSvg } from './ui_icons.js';

export { hideProColdSwitchBar };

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
  const isRpg = conv?.mode === 'rpg';
  const effParams = resolveEffectiveParams(settings, conv);

  const effort = normalizeEffortForProvider(provider, effParams.reasoningEffort || 'disabled');
  const tb = $('pill-thinking');
  if (tb) {
    tb.textContent = `思考: ${THINKING_LABELS[effort] || '关闭'}`;
    tb.classList.toggle('is-active', effort !== 'disabled');
  }

  const d0 = loadDepth0Config();
  const slot = d0.slots.find(s => s.id === d0.activeSlot && String(s.content || '').trim());
  const db = $('pill-depth0');
  if (db) {
    if (isRpg) {
      const { campaign, slot: rSlot } = resolveRpgContext(conv);
      const lensOn = rSlot?.lensEnabled === true || (rSlot?.lensEnabled !== false && campaign?.lensSlot?.enabled === true);
      const hasAuto = Boolean(campaign?.lensSlot?.autoTriggerField && campaign?.lensSlot?.content);
      db.textContent = lensOn ? '特写: 剧本开' : (rSlot?.lensEnabled === false ? '特写: 剧本关' : (hasAuto ? '特写: 剧本自动' : '特写: 剧本关'));
      db.classList.toggle('is-active', lensOn);
      db.classList.toggle('is-muted', !lensOn && !hasAuto);
    } else {
      db.textContent = isAssist ? '特写: 办公跳过' : (slot ? `特写: ${slot.name}` : '特写: 关');
      db.classList.toggle('is-active', !isAssist && Boolean(slot));
      db.classList.toggle('is-muted', isAssist);
    }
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
    mb.disabled = isRpg;
    mb.textContent = isRpg ? '剧本模式(锁定)' : (isAssist ? '办公模式' : '伴侣模式');
    mb.classList.toggle('is-active', isAssist || isRpg);
    mb.classList.toggle('is-muted', isRpg);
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

  const sb = $('btn-send');
  if (sb) {
    const label = busy ? '停止生成' : '发送';
    sb.innerHTML = iconSvg(busy ? 'stop' : 'send', 18);
    sb.classList.toggle('is-stop', Boolean(busy));
    sb.setAttribute('aria-label', label);
    sb.setAttribute('title', label);
  }

  const rpgChoiceBtn = $('pill-rpg-choices');
  if (rpgChoiceBtn) {
    rpgChoiceBtn.hidden = !isRpg;
    if (isRpg) {
      const { campaign } = resolveRpgContext(conv);
      const on = campaign?.choicesEnabled !== false;
      rpgChoiceBtn.textContent = on ? '灵感: 开' : '灵感: 关';
      rpgChoiceBtn.classList.toggle('is-active', on);
      rpgChoiceBtn.classList.toggle('is-muted', !on);
    }
  }

  const skipTuning = Boolean(isAssist && effParams.skipCompanionTuning);
  const lengthCfg = renderReplyLengthControl(conv, { skipCompanionTuning: skipTuning });

  const ctrlBtn = $('pill-controls');
  if (ctrlBtn) {
    if (skipTuning) {
      ctrlBtn.textContent = '调控: 办公跳过';
      ctrlBtn.classList.toggle('is-active', false);
      ctrlBtn.classList.toggle('is-muted', true);
    } else {
      const activeCount = (proOn ? 1 : 0) + (mcpOn ? 1 : 0) + (lengthCfg.id !== 'default' ? 1 : 0);
      ctrlBtn.textContent = activeCount > 0 ? `🎛️ 调控 · ${activeCount}` : '🎛️ 调控';
      ctrlBtn.classList.toggle('is-active', activeCount > 0);
      ctrlBtn.classList.toggle('is-muted', false);
    }
  }
}

export function bindComposerControls({
  getStore, setStore, getActiveConv, onToolbarRefresh, onFullRefresh,
  onOpenSettings, onOpenMcp, onContinue, showToast
} = {}) {
  const thinkingBtn = $('pill-thinking');
  if (thinkingBtn) {
    thinkingBtn.onclick = () => {
      const conv = getActiveConv?.();
      const s = getSettings();
      const p = getDefaultChatProvider(s);
      const levels = getThinkingLevelsForProvider(p);
      const eff = resolveEffectiveParams(s, conv);
      const cur = normalizeEffortForProvider(p, eff.reasoningEffort || 'disabled');
      const nextEffort = levels[(levels.indexOf(cur) + 1) % levels.length];
      if (conv?.mode === 'assistant') {
        saveSettings({ assistantParams: { reasoningEffort: nextEffort } });
      } else {
        saveSettings({ reasoningEffort: nextEffort });
      }
      flushNativeSettings();
      onToolbarRefresh?.();
    };
  }

  const depth0Btn = $('pill-depth0');
  if (depth0Btn) {
    depth0Btn.onclick = () => {
      const conv = getActiveConv?.();
      if (conv?.mode === 'assistant') return showToast?.('当前为纯净办公模式，已自动跳过 Depth 0 预设');
      if (conv?.mode === 'rpg') {
        const { campaign, slot: rSlot } = resolveRpgContext(conv);
        if (!rSlot || !campaign?.lensSlot?.content?.trim()) return showToast?.('请先在剧本工作台填写「RPG 专属镜头特写槽」内容');
        const nextVal = rSlot.lensEnabled === true ? false : (rSlot.lensEnabled === false ? null : true);
        upsertRpgSlot({ ...rSlot, lensEnabled: nextVal });
        flushNativeSettings();
        showToast?.(nextVal === true ? '已手动开启本剧本镜头特写' : (nextVal === false ? '已静音本剧本镜头特写' : '已切回剧本阈值自动触发镜头'));
        onToolbarRefresh?.();
        return;
      }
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
      if (isProOnceArmed()) { setProOnceArmed(false); hideProColdSwitchBar(); onToolbarRefresh?.(); return; }
      guardProSwitchOrRun({
        conv: getActiveConv?.(), store: getStore?.(), confirmLabel: '确定切 Pro', showToast,
        onMissingConfig: () => { setControlsPopoverOpen(false); onOpenSettings?.(); },
        onWarnShown: () => setControlsPopoverOpen(false),
        onProceed: () => { setProOnceArmed(true); onToolbarRefresh?.(); showToast?.('已开启本轮 Pro 临时覆盖，发送下一条后自动复位'); }
      });
    };
  }

  bindReplyLengthControl({ getActiveConv, onToolbarRefresh, showToast });

  const modeBtn = $('pill-mode');
  if (modeBtn) {
    modeBtn.onclick = () => {
      const conv = getActiveConv?.(), store = getStore?.();
      if (!conv || !store || conv.type !== 'private') return;
      if (conv.mode === 'rpg') { showToast?.('RPG 剧本会话已锁定模式，不可原地切回伴侣或办公'); return; }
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

  const rpgChoiceBtn = $('pill-rpg-choices');
  if (rpgChoiceBtn) {
    rpgChoiceBtn.onclick = () => {
      const conv = getActiveConv?.();
      if (conv?.mode !== 'rpg') return;
      const { campaign } = resolveRpgContext(conv);
      if (!campaign) return;
      const nextOn = campaign.choicesEnabled === false;
      upsertRpgCampaign({ ...campaign, choicesEnabled: nextOn }, undefined, { markStale: true, syncFts: false });
      flushNativeSettings();
      showToast?.(nextOn ? '已开启 RPG 灵感胶囊' : '已隐藏 RPG 灵感胶囊');
      onFullRefresh?.();
    };
  }
}
