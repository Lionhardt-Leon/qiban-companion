/* Native Kelivo-styled Group Voice/Video Call overlay (zero DOM observers, zero MiMO, gesture-safe AudioContext). */

import { escapeHtml } from './markdown.js';
import { setAvatar } from './ui_sessions.js';
import { getGroupPoolChannelCount } from './ui_roundtable_pool.js';
import {
  bargeIn, captureVideoFrame, endGroupCall, getGroupCallState, loadGroupTtsConfig, onGroupCallState,
  resumeAudioGesture, saveGroupTtsConfig, sendGroupCallTurn, setActiveRecStopper,
  setGroupCallNoticeHook, setVideoFrameProvider, startCameraStream, startGroupCall, stopAllMediaTracks, syncAudioRoute, toggleGroupCallOption
} from './group_call_service.js';

let overlayRef = null, unsubState = null, timerId = 0, recognition = null;

function formatTimer(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function stopRecognition() {
  if (recognition) { try { recognition.stop(); } catch {} recognition = null; }
  toggleGroupCallOption('listening', false);
}

function detachVideoElement(video) {
  if (!video) return;
  const old = video.srcObject;
  if (old && typeof old.getTracks === 'function') {
    for (const t of old.getTracks()) { try { t.stop(); } catch {} }
  }
  try { video.pause(); } catch {}
  video.srcObject = null;
  video.hidden = true;
}

const selfInitials = () => (window.QibanProfile?.userName || '你').slice(0, 2);

function syncCallView(st) {
  if (!overlayRef) return;
  if (!st.active) {
    clearInterval(timerId); timerId = 0;
    setVideoFrameProvider(null);
    detachVideoElement(overlayRef.querySelector('.qgc-self-video'));
    overlayRef.hidden = true;
    overlayRef.innerHTML = '';
    return;
  }
  const vid = overlayRef.querySelector('.qgc-self-video');
  const fb = overlayRef.querySelector('.qgc-self-fallback');
  if (vid && !st.cameraOn) {
    detachVideoElement(vid);
    if (fb) { fb.textContent = selfInitials(); fb.hidden = false; }
  } else if (fb && st.cameraOn && st.cameraLoading) {
    fb.textContent = '正在开启摄像头…';
    fb.hidden = false;
  }
  const cfg = loadGroupTtsConfig();
  const routeBtn = overlayRef.querySelector('[data-qgc-route]');
  if (routeBtn) {
    const bt = cfg.audioOutputMode !== 'speaker';
    routeBtn.classList.toggle('is-active', bt && !st.audioRoute.blocked);
    routeBtn.classList.toggle('is-warn', bt && st.audioRoute.blocked);
    routeBtn.textContent = bt ? (st.audioRoute.connected ? '🎧 仅耳机' : '🔇 未连耳机') : '📢 外放';
  }
  const pbBtn = overlayRef.querySelector('[data-qgc-pb]');
  if (pbBtn) pbBtn.textContent = cfg.playbackMode === 'simultaneous' ? '🔊 同时发声' : '🔊 无缝轮播';
  const listenBtn = overlayRef.querySelector('[data-qgc-listen]');
  if (listenBtn) {
    listenBtn.classList.toggle('is-active', st.aiListenEachOther);
    listenBtn.textContent = st.aiListenEachOther ? '👂 AI互听:开' : '👂 AI互听:关';
  }
  const visionBtn = overlayRef.querySelector('[data-qgc-vision]');
  if (visionBtn) {
    const activeVision = Boolean(st.cameraOn && st.visionEnabled);
    visionBtn.classList.toggle('is-active', activeVision);
    visionBtn.textContent = !st.cameraOn ? '👁 镜头已关' : (st.visionEnabled ? '👁 实时识图:开' : '👁 识图:关');
  }
  const metrics = overlayRef.querySelector('.qgc-metrics');
  if (metrics) metrics.textContent = `${getGroupPoolChannelCount()} 路AI · TTS ${st.ttsStats.synthesizing}/${cfg.maxConcurrentSynth} · 播 ${st.ttsStats.playing}`;
  const mic = overlayRef.querySelector('[data-qgc-mic]');
  if (mic) {
    mic.classList.toggle('is-active', st.listening);
    mic.textContent = st.listening ? '🔴 听你中' : '🎤 说话';
  }
  for (const m of st.members) {
    const esc = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(m.id) : m.id;
    const tile = overlayRef.querySelector(`.qgc-tile[data-cid="${esc}"]`);
    if (!tile) continue;
    const ts = st.tiles[m.id] || { status: '在线', subtitle: '', level: 0 };
    const sb = tile.querySelector('.qgc-tile-status'); if (sb) sb.textContent = ts.status || '在线';
    const sub = tile.querySelector('.qgc-tile-sub'); if (sub) { sub.textContent = ts.subtitle || ''; sub.hidden = !ts.subtitle; }
    tile.classList.toggle('is-speaking', ts.level > 0.04 || ts.status === '正在说话');
    tile.style.setProperty('--qgc-level', String(Math.min(1, ts.level || 0).toFixed(2)));
  }
  const capBox = overlayRef.querySelector('.qgc-captions');
  if (capBox) {
    capBox.innerHTML = st.captions.map(c => `<div class="qgc-cap ${c.isSelf ? 'is-self' : ''}"><strong>${escapeHtml(c.speakerName)}</strong><span>${escapeHtml(c.text)}</span></div>`).join('');
    capBox.scrollTop = capBox.scrollHeight;
  }
}

async function attachCameraPreview() {
  if (!overlayRef) return;
  const video = overlayRef.querySelector('.qgc-self-video');
  const fb = overlayRef.querySelector('.qgc-self-fallback');
  if (!video) return;
  detachVideoElement(video);
  const st = getGroupCallState();
  if (!st.active || !st.cameraOn) {
    stopAllMediaTracks();
    if (fb) { fb.textContent = selfInitials(); fb.hidden = false; }
    return;
  }
  if (fb) { fb.textContent = '正在开启摄像头…'; fb.hidden = false; }
  try {
    const stream = await startCameraStream();
    const cur = getGroupCallState();
    if (stream && cur.active && cur.cameraOn && overlayRef?.contains(video)) {
      video.srcObject = stream; video.hidden = false;
      if (fb) fb.hidden = true;
      await video.play().catch(() => {});
      return;
    }
    if (stream) { for (const t of stream.getTracks?.() || []) { try { t.stop(); } catch {} } }
  } catch {}
  detachVideoElement(video);
  if (fb) { fb.textContent = getGroupCallState().cameraOn ? '镜头不可用' : selfInitials(); fb.hidden = false; }
}

export async function openGroupCallOverlay(overlayEl, { mode = 'voice', getStore, getActiveConv, onStore, onOpenPool, onOpenTts, showToast } = {}) {
  if (!overlayEl) return;
  // Critical: resume WebAudio AudioContext synchronously inside user click gesture!
  resumeAudioGesture();
  setGroupCallNoticeHook(showToast);
  const store = getStore?.(), conv = getActiveConv?.();
  if (!conv || conv.type !== 'group') { showToast?.('请先进入一个群聊再发起群通话。'); return; }
  const limit = Math.max(2, Math.min(conv.groupSettings?.maxParticipants || 6, 8));
  const previewMembers = (conv.memberIds || []).map(id => (store?.characters || []).find(c => c.id === id)).filter(Boolean).slice(0, limit);
  if (!previewMembers.length) { showToast?.('当前群聊还没有成员。'); return; }
  const isVideo = mode === 'video';
  overlayRef = overlayEl;
  if (!unsubState) unsubState = onGroupCallState(syncCallView);

  // Render call stage + camera loading placeholder FIRST to prevent UI freeze while audio/camera warm up.
  overlayEl.innerHTML = `<div class="qgc-stage" role="dialog" aria-modal="true" aria-label="${isVideo ? '群组视频通话' : '群组语音通话'}">
    <header class="qgc-top">
      <div class="qgc-title">
        <strong>${escapeHtml(conv.title || '群聊通话')}</strong>
        <small>${isVideo ? '视频群聊' : '语音群聊'} · <span class="qgc-timer">00:00</span> · <span class="qgc-metrics">正在连接…</span></small>
      </div>
      <div class="qgc-top-actions">
        <button type="button" class="tool-pill" data-qgc-route>🎧 仅耳机</button>
        ${isVideo ? '<button type="button" class="tool-pill is-active" data-qgc-vision>👁 实时识图:开</button>' : ''}
        <button type="button" class="tool-pill is-active" data-qgc-listen>👂 AI互听:开</button>
        <button type="button" class="tool-pill" data-qgc-pb>🔊 无缝轮播</button>
        <button type="button" class="tool-pill" data-qgc-tts>音色</button>
        <button type="button" class="tool-pill" data-qgc-pool>⚡ 多Key</button>
        <button type="button" class="btn btn-danger" data-qgc-hangup>挂断</button>
      </div>
    </header>
    <main class="qgc-grid">${previewMembers.map(m => `<article class="qgc-tile" data-cid="${escapeHtml(m.id)}">
      <div class="qgc-av-wrap"><div class="avatar qgc-av" data-qgc-av="${escapeHtml(m.id)}"></div><span class="qgc-ring"></span></div>
      <div class="qgc-tile-meta"><b>${escapeHtml(m.name)}</b><span class="qgc-tile-status">在线</span></div>
      <p class="qgc-tile-sub" hidden></p>
    </article>`).join('')}</main>
    ${isVideo ? `<div class="qgc-pip">
      <video class="qgc-self-video" autoplay muted playsinline hidden></video>
      <div class="qgc-self-fallback">正在开启摄像头…</div>
      <div class="qgc-pip-acts"><button type="button" class="icon-btn" data-qgc-cam title="开关镜头">📷</button><button type="button" class="icon-btn" data-qgc-flip title="前后切换">🔄</button></div>
    </div>` : ''}
    <section class="qgc-captions" aria-live="polite"></section>
    <footer class="qgc-dock">
      <div class="qgc-quick-row">
        <button type="button" class="tool-pill" data-qgc-at="@全体 ">@全体</button>
        ${previewMembers.map(m => `<button type="button" class="tool-pill" data-qgc-at="@${escapeHtml(m.name)} ">@${escapeHtml(m.name)}</button>`).join('')}
        <button type="button" class="tool-pill" data-qgc-cont>💬 继续聊</button>
        <button type="button" class="tool-pill" data-qgc-barge>⏹ 打断</button>
      </div>
      <form class="qgc-compose">
        <button type="button" class="btn" data-qgc-mic>🎤 说话</button>
        <input type="text" class="qgc-input" placeholder="说话或输入文字，群成员实时语音回应…">
        <button type="submit" class="btn btn-primary">发送</button>
      </form>
    </footer>
  </div>`;

  for (const m of previewMembers) {
    const esc = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(m.id) : m.id;
    setAvatar(overlayEl.querySelector(`[data-qgc-av="${esc}"]`), m.avatar, m.name);
  }
  const q = sel => overlayEl.querySelector(sel);
  const runTurn = (txt, opts = {}) => void sendGroupCallTurn({ text: txt, ...opts, store: getStore?.(), onStore });

  q('[data-qgc-hangup]').onclick = () => { stopRecognition(); endGroupCall(); };
  q('[data-qgc-tts]').onclick = () => onOpenTts?.();
  q('[data-qgc-pool]').onclick = () => onOpenPool?.();
  q('[data-qgc-barge]').onclick = () => { resumeAudioGesture(); bargeIn({ store: getStore?.(), onStore }); };
  q('[data-qgc-cont]').onclick = () => { resumeAudioGesture(); runTurn('', { isAiContinue: true }); };
  q('[data-qgc-listen]').onclick = () => toggleGroupCallOption('aiListenEachOther');
  q('[data-qgc-pb]').onclick = () => {
    const cfg = loadGroupTtsConfig();
    const next = cfg.playbackMode === 'simultaneous' ? 'pipeline' : 'simultaneous';
    saveGroupTtsConfig({ ...cfg, playbackMode: next });
    syncCallView(getGroupCallState());
    showToast?.(next === 'simultaneous' ? '已切换：多轨同时发声' : '已切换：并发预合成无缝轮播');
  };
  q('[data-qgc-route]').onclick = async () => {
    const cfg = loadGroupTtsConfig();
    const next = cfg.audioOutputMode === 'speaker' ? 'bluetooth-only' : 'speaker';
    saveGroupTtsConfig({ ...cfg, audioOutputMode: next });
    const r = await syncAudioRoute(true);
    showToast?.(next === 'bluetooth-only' ? (r.connected ? '仅耳机/蓝牙播放' : '未连耳机已自动静音防外放') : '已允许扬声器外放');
  };
  if (q('[data-qgc-cam]')) q('[data-qgc-cam]').onclick = () => { toggleGroupCallOption('cameraOn'); void attachCameraPreview(); };
  if (q('[data-qgc-flip]')) q('[data-qgc-flip]').onclick = () => { toggleGroupCallOption('cameraFacing'); void attachCameraPreview(); };
  if (q('[data-qgc-vision]')) q('[data-qgc-vision]').onclick = () => {
    if (!getGroupCallState().cameraOn) { showToast?.('摄像头已关闭，开启镜头后自动恢复识图。'); return; }
    const next = toggleGroupCallOption('visionEnabled');
    showToast?.(next.visionEnabled ? '已开启实时画面识图（仅当轮发包，不落盘）' : '已暂停画面识图（仅保留本地自拍预览）');
  };
  setVideoFrameProvider(isVideo ? () => captureVideoFrame(overlayRef?.querySelector('.qgc-self-video'), { maxLongEdge: 640, quality: 0.65 }) : null);
  overlayEl.querySelectorAll('[data-qgc-at]').forEach(btn => {
    btn.onclick = () => { const inp = q('.qgc-input'); if (!inp) return; inp.value = btn.dataset.qgcAt + inp.value.replace(/^@\S+\s*/, ''); inp.focus(); };
  });
  q('[data-qgc-mic]').onclick = () => {
    resumeAudioGesture();
    if (getGroupCallState().listening) { stopRecognition(); return; }
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) { showToast?.('当前环境不支持浏览器语音识别，请直接打字发送'); q('.qgc-input')?.focus(); return; }
    const rec = new Rec(); rec.lang = 'zh-CN'; rec.interimResults = true; rec.continuous = false;
    recognition = rec; setActiveRecStopper(stopRecognition); toggleGroupCallOption('listening', true);
    let finalTxt = '';
    rec.onresult = ev => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) finalTxt += ev.results[i][0]?.transcript || '';
        else interim += ev.results[i][0]?.transcript || '';
      }
      const inp = q('.qgc-input'); if (inp) inp.value = (finalTxt + interim).trim();
    };
    rec.onerror = stopRecognition;
    rec.onend = () => {
      const inp = q('.qgc-input'), spoken = (finalTxt || inp?.value || '').trim();
      stopRecognition();
      if (spoken && getGroupCallState().active) { if (inp) inp.value = ''; runTurn(spoken); }
    };
    try { bargeIn({ store: getStore?.(), onStore }); rec.start(); } catch { stopRecognition(); }
  };
  q('.qgc-compose').onsubmit = e => {
    e.preventDefault();
    resumeAudioGesture();
    const inp = q('.qgc-input'), val = inp.value.trim();
    if (!val) return;
    inp.value = '';
    runTurn(val);
  };

  overlayEl.hidden = false;
  clearInterval(timerId);
  timerId = setInterval(() => {
    const el = overlayRef?.querySelector('.qgc-timer'), cur = getGroupCallState();
    if (el && cur.active) el.textContent = formatTimer(Date.now() - cur.startedAt);
  }, 1000);

  try {
    await startGroupCall({ store, conversation: conv, mode });
  } catch (err) {
    overlayEl.hidden = true; overlayEl.innerHTML = '';
    clearInterval(timerId); timerId = 0;
    showToast?.(err?.message || '无法发起群通话');
    return;
  }
  const st = getGroupCallState();
  if (!st.active) return;
  syncCallView(st);
  if (st.mode === 'video' && st.cameraOn) {
    // Defer camera open after voice prewarm & first paint to avoid main-thread contention.
    setTimeout(() => { if (getGroupCallState().active && getGroupCallState().cameraOn) void attachCameraPreview(); }, 80);
  }
}
