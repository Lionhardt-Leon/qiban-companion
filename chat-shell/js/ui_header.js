/* Unified single-line chat header controller (return home, drawer, context-valid call, TTS mute & More). */

import { canStartNativeCall } from './gal_service.js';
import { iconSvg } from './ui_icons.js';
import { setAvatar } from './ui_sessions.js';
import { interruptStreamingTts } from './tts_stream_service.js';

let ttsEnabledState = true;
const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));
const setHidden = (id, hide) => { const el = $(id); if (el) el.hidden = hide; };

export function computeHeaderActionVisibility({ conv = null, nativeCallSupported = canStartNativeCall() } = {}) {
  const isPriv = conv?.type === 'private';
  const isGroup = conv?.type === 'group';
  const isRpg = conv?.mode === 'rpg';
  return {
    showCall: Boolean(isPriv && !isRpg && nativeCallSupported),
    showGroupVoice: Boolean(isGroup),
    showTtsMute: true,
    showMore: true
  };
}

export function syncHeaderTtsMute(enabled) {
  if (typeof enabled === 'boolean') ttsEnabledState = enabled;
  else if (typeof window !== 'undefined' && window.QibanNative?.available) {
    ttsEnabledState = window.QibanNative.ttsEnabled?.() !== false;
  }
  const btn = $('btn-tts-mute');
  if (!btn) return ttsEnabledState;
  const muted = !ttsEnabledState;
  btn.innerHTML = iconSvg(muted ? 'volumeOff' : 'volume', 17);
  btn.classList.toggle('is-tts-muted', muted);
  btn.setAttribute('aria-pressed', String(muted));
  btn.setAttribute('aria-label', muted ? '取消 TTS 静音' : '静音 TTS 语音');
  btn.title = muted ? 'TTS 语音：已静音（点击开启）' : 'TTS 语音：开启（点击静音）';
  return ttsEnabledState;
}

export function renderHeaderBar({ conv = null, character = null, groupCount = 0, providerModel = '' } = {}) {
  const isPriv = conv?.type === 'private', isGroup = conv?.type === 'group', isAssist = conv?.mode === 'assistant', isRpg = conv?.mode === 'rpg';
  const title = isRpg ? (conv?.title || '剧本冒险') : (character?.name || conv?.title || '栖伴通讯');
  const titleEl = $('header-title'); if (titleEl) titleEl.textContent = title;
  const badgeEl = $('header-mode-badge'); if (badgeEl) badgeEl.textContent = isGroup ? '圆桌' : (isAssist ? '办公' : (isRpg ? '剧本' : '伴侣'));
  const subEl = $('header-subtitle'); if (subEl) subEl.textContent = isGroup ? `${groupCount} 位成员` : (isRpg && conv?.qibanThreadTitle ? `${conv.qibanThreadTitle}${providerModel ? ' · ' + providerModel : ''}` : providerModel);
  setAvatar($('header-avatar'), (isRpg ? conv?.avatar : (character?.avatar || conv?.avatar)), title);

  const vis = computeHeaderActionVisibility({ conv });
  setHidden('btn-call', !vis.showCall);
  setHidden('btn-group-voice', !vis.showGroupVoice);
  setHidden('btn-assist-tasks', !(isPriv && isAssist));
  setHidden('btn-assist-memory', !(isPriv && isAssist));
  setHidden('btn-assist-kb', !(isPriv && isAssist));
  setHidden('btn-tts-mute', !vis.showTtsMute);
  setHidden('btn-more', !vis.showMore);
  setHidden('btn-stickers', !isPriv || isAssist || isRpg);
  syncHeaderTtsMute();
}

export function bindHeaderEvents({ onOpenDrawer, onGroupVoice, onOpenMore, onOpenAssistTasks, onOpenAssistMemory, onOpenAssistKb, showToast } = {}) {
  const backBtn = $('btn-return-home');
  if (backBtn) {
    backBtn.onclick = () => {
      void window.QibanNative?.returnToHome?.().catch(e => showToast?.(e?.message || '返回主页失败'));
    };
  }
  const drawerBtn = $('btn-open-drawer');
  if (drawerBtn) drawerBtn.onclick = () => onOpenDrawer?.();
  const callBtn = $('btn-call');
  if (callBtn) {
    callBtn.onclick = () => void window.QibanNative?.startCall?.({ mode: 'full' }).catch(e => showToast?.(e?.message || '无法发起语音通话'));
  }
  const gvBtn = $('btn-group-voice');
  if (gvBtn) gvBtn.onclick = () => onGroupVoice?.();
  const ttsBtn = $('btn-tts-mute');
  if (ttsBtn) {
    ttsBtn.onclick = async () => {
      try {
        const res = await window.QibanNative?.toggleGlobalTtsMute?.();
        const enabled = res?.enabled !== undefined ? Boolean(res.enabled) : !ttsEnabledState;
        if (!enabled) void interruptStreamingTts('explicit_stop');
        syncHeaderTtsMute(enabled);
        showToast?.(enabled ? '已开启全局 TTS 语音' : '已静音全局 TTS 语音');
      } catch (e) {
        showToast?.(e?.message || '切换 TTS 静音失败');
      }
    };
  }
  const moreBtn = $('btn-more');
  if (moreBtn) moreBtn.onclick = () => onOpenMore?.();
  const tasksBtn = $('btn-assist-tasks');
  if (tasksBtn) tasksBtn.onclick = () => onOpenAssistTasks?.();
  const memBtn = $('btn-assist-memory');
  if (memBtn) memBtn.onclick = () => onOpenAssistMemory?.();
  const kbBtn = $('btn-assist-kb');
  if (kbBtn) kbBtn.onclick = () => onOpenAssistKb?.();
  syncHeaderTtsMute();
}
