/* Qiban Multi-AI Group Voice & Video Call Room (with AI-to-AI Live Hearing & Text Input).
 * GPL-3.0-or-later. */
import {
  GroupTtsEngine,
  loadGroupTtsConfig,
  saveGroupTtsConfig,
  cleanSpokenCallLine,
  matchLocalVoiceForCharacter
} from './qiban_group_tts.js';
import {
  loadGroupPoolConfig,
  buildGroupChannelPool
} from './qiban_roundtable_pool.js';
import { getSettings, getDefaultTtsProvider } from './settings.js';
import { synthesizeMimoVoiceClone } from './tts_engine.js';
import { sendGroupPlayerMessage, runRoundtableTurn } from './roundtable.js';
import { loadAppStore, appendMessage, createId, now } from './storage.js';

let hooks = null;
let root = null;
let ttsModal = null;
let callMode = 'voice'; // 'voice' | 'video'
let callConvId = '';
let callStartedAt = 0;
let timerId = 0;
let callTicket = 0;
let aiListenEachOther = true;
let aiBanterMaxRounds = 3;
let cameraStream = null;
let cameraFacing = 'user';
let cameraOn = true;
let cameraTicket = 0;
let openingCall = false;
let openingModalTicket = 0;
let recognition = null;
let listening = false;
let handsFree = false;
let audioRouteState = { connected: false, routeName: '', blocked: false };
let routeListener = null;
let seenCallMsgIds = new Set();
let spokenByWave = new Map(); // msgId -> speakerName
let tileState = new Map(); // charId -> { status, subtitle, level }
let activePlayback = new Map(); // msgId -> { convId, msgId, originalText, totalSec, startedAt }

export function truncateBargeInText(text, elapsedSec, totalSec) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const t = Number(totalSec) || 0, e = Math.max(0, Number(elapsedSec) || 0);
  if (t > 0.05 && e / t >= 0.98) return null;
  const chars = [...raw], keep = e <= 0.02 ? 0 : Math.max(1, Math.min(chars.length - 1, Math.round(chars.length * (t > 0.05 ? Math.min(1, e / t) : 0))));
  return `${chars.slice(0, keep).join('')}[被打断]`;
}

const ttsEngine = new GroupTtsEngine({
  synthesizeMimo: synthesizeMimoVoiceClone,
  getTtsProvider: () => getDefaultTtsProvider(getSettings())
});

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function activeGroup() {
  const store = hooks?.getStore?.() || loadAppStore();
  const id = callConvId || store.activeConversationId;
  const conv = store.conversations?.find(c => c.id === id);
  return conv?.type === 'group' ? { store, conv } : null;
}

function groupParticipants(store, conv) {
  if (!store || !conv) return [];
  const limit = Math.max(2, Math.min(conv.groupSettings?.maxParticipants || 6, 8));
  return (conv.memberIds || [])
    .map(id => store.characters?.find(c => c.id === id))
    .filter(Boolean)
    .slice(0, limit);
}

function avatarSrc(char) {
  const raw = char?.avatar;
  if (typeof raw === 'string' && raw) return raw;
  if (raw?.dataUrl) return raw.dataUrl;
  return 'src/_logo/emoji/chat.svg';
}

function formatTimer(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function updateTileDom(charId) {
  if (!root) return;
  const card = root.querySelector(`.qgc-tile[data-char-id="${CSS.escape(charId)}"]`);
  if (!card) return;
  const st = tileState.get(charId) || { status: '在线', subtitle: '', level: 0 };
  const badge = card.querySelector('.qgc-tile-status');
  if (badge) badge.textContent = st.status || '在线';
  const sub = card.querySelector('.qgc-tile-sub');
  if (sub) {
    sub.textContent = st.subtitle || '';
    sub.hidden = !st.subtitle;
  }
  const speaking = st.level > 0.04 || st.status === '正在说话';
  card.classList.toggle('is-speaking', speaking);
  card.classList.toggle('is-listening', st.status?.startsWith('正在听'));
  card.style.setProperty('--qgc-level', String(Math.min(1, st.level || 0).toFixed(2)));
}

function setTile(charId, patch) {
  const prev = tileState.get(charId) || { status: '在线', subtitle: '', level: 0 };
  tileState.set(charId, { ...prev, ...patch });
  updateTileDom(charId);
}

function appendCaption(speakerName, text, isSelf = false) {
  if (!root) return;
  const feed = root.querySelector('.qgc-captions');
  if (!feed) return;
  const row = document.createElement('div');
  row.className = `qgc-cap${isSelf ? ' is-self' : ''}`;
  const b = document.createElement('strong');
  b.textContent = speakerName;
  const span = document.createElement('span');
  span.textContent = text;
  row.append(b, span);
  feed.appendChild(row);
  while (feed.children.length > 24) feed.firstElementChild.remove();
  feed.scrollTop = feed.scrollHeight;
}

function updateStatusBar() {
  if (!root) return;
  const cfg = loadGroupTtsConfig();
  const pool = buildGroupChannelPool(getSettings(), loadGroupPoolConfig());
  const modePill = root.querySelector('.qgc-playback-toggle');
  if (modePill) {
    modePill.textContent = cfg.playbackMode === 'simultaneous' ? '🔊 同时发声' : '🔊 无缝轮播';
  }
  const routePill = root.querySelector('.qgc-route-toggle');
  if (routePill) {
    const btOnly = cfg.audioOutputMode !== 'speaker';
    routePill.classList.toggle('is-on', btOnly && !audioRouteState.blocked);
    routePill.classList.toggle('is-warn', btOnly && audioRouteState.blocked);
    routePill.textContent = btOnly
      ? (audioRouteState.connected ? `🎧 仅耳机(${(audioRouteState.routeName || '已连').slice(0, 6)})` : '🔇 未连耳机·已静音')
      : '📢 外放:开';
  }
  const info = root.querySelector('.qgc-metrics');
  if (info) {
    const s = ttsEngine.stats;
    info.textContent = `${pool.length} 路AI · TTS并发 ${s.synthesizing}/${cfg.maxConcurrentSynth} · 发声轨 ${s.playing}`;
  }
}

async function startCamera() {
  if (!root || callMode !== 'video') return;
  stopCamera();
  if (!cameraOn) return;
  const video = root.querySelector('.qgc-self-video');
  if (!video || !navigator.mediaDevices?.getUserMedia) return;
  const ticket = ++cameraTicket;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: cameraFacing, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });
    if (ticket !== cameraTicket || !root || !cameraOn || callMode !== 'video') {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    cameraStream = stream;
    video.srcObject = stream;
    video.hidden = false;
    root.querySelector('.qgc-self-fallback')?.setAttribute('hidden', '');
    await video.play().catch(() => {});
  } catch {
    if (ticket !== cameraTicket || !root) return;
    video.hidden = true;
    root.querySelector('.qgc-self-fallback')?.removeAttribute('hidden');
  }
}

function stopCamera() {
  cameraTicket += 1;
  if (cameraStream) {
    for (const track of cameraStream.getTracks()) track.stop();
    cameraStream = null;
  }
  const video = root?.querySelector('.qgc-self-video');
  if (video) {
    video.srcObject = null;
    video.hidden = true;
  }
  root?.querySelector('.qgc-self-fallback')?.removeAttribute('hidden');
}

function stopListening() {
  listening = false;
  if (recognition) {
    try { recognition.stop(); } catch {}
    recognition = null;
  }
  const micBtn = root?.querySelector('.qgc-mic-btn');
  if (micBtn) {
    micBtn.classList.remove('is-active');
    micBtn.textContent = '🎤 按住/点按说话';
  }
}

function toggleListening() {
  if (listening) {
    handsFree = false;
    stopListening();
    return;
  }
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) {
    hooks?.notice?.('当前环境不支持浏览器语音识别，可直接在通话下方输入文字，AI 会实时语音回复。');
    root?.querySelector('.qgc-input')?.focus();
    return;
  }
  ttsEngine.ensureAudioContext();
  const rec = new Rec();
  rec.lang = 'zh-CN';
  rec.interimResults = true;
  rec.continuous = false;
  recognition = rec;
  listening = true;
  const micBtn = root?.querySelector('.qgc-mic-btn');
  const input = root?.querySelector('.qgc-input');
  if (micBtn) {
    micBtn.classList.add('is-active');
    micBtn.textContent = '🔴 正在听你说…';
  }
  let finalTranscript = '';
  rec.onresult = event => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) finalTranscript += piece;
      else interim += piece;
    }
    if (input) input.value = (finalTranscript + interim).trim();
  };
  rec.onerror = () => {
    stopListening();
  };
  rec.onend = () => {
    const spoken = (finalTranscript || input?.value || '').trim();
    stopListening();
    if (spoken && root) {
      if (input) input.value = '';
      void sendCallTurn(spoken);
    } else if (handsFree && root) {
      setTimeout(() => { if (handsFree && root && !listening) toggleListening(); }, 600);
    }
  };
  try {
    // Barge-in when user starts speaking!
    bargeIn();
    rec.start();
  } catch {
    stopListening();
  }
}

function bargeIn() {
  const ctx = activeGroup();
  if (activePlayback.size) {
    const updates = new Map();
    const nowMs = performance.now();
    for (const [msgId, pb] of activePlayback.entries()) {
      const truncated = truncateBargeInText(pb.originalText, (nowMs - pb.startedAt) / 1000, pb.totalSec);
      if (truncated) updates.set(msgId, truncated);
    }
    activePlayback.clear();
    if (ctx && updates.size) {
      const list = ctx.store.messages?.[ctx.conv.id] || [];
      const nextList = list.map(m => (updates.has(m.id) ? { ...m, text: updates.get(m.id) } : m));
      hooks?.replaceStore?.({ ...ctx.store, messages: { ...(ctx.store.messages || {}), [ctx.conv.id]: nextList } });
    }
  }
  callTicket += 1;
  ttsEngine.stopAll();
  if (ctx) {
    for (const member of groupParticipants(ctx.store, ctx.conv)) {
      setTile(member.id, { status: '在线', level: 0 });
    }
  }
  updateStatusBar();
}

/**
 * Trigger live multi-AI response & AI-to-AI listening reaction!
 */
async function sendCallTurn(text, { isAiContinue = false } = {}) {
  const ctx = activeGroup();
  if (!ctx || !root) return;
  const clean = String(text || '').trim();
  if (!clean && !isAiContinue) return;

  ttsEngine.ensureAudioContext();
  if (!isAiContinue) {
    bargeIn();
  }
  const ticket = callTicket;
  const members = groupParticipants(ctx.store, ctx.conv);
  const runtime = hooks?.buildGroupRuntime?.(ctx.conv.id) || { settings: getSettings(), reasoningEffort: '' };

  let currentStore = ctx.store;
  let triggerText = clean;
  let triggerMessageId = '';

  if (!isAiContinue) {
    appendCaption(window.QibanProfile?.userName || '分析员', clean, true);
    const sent = await sendGroupPlayerMessage({
      store: currentStore,
      conversation: ctx.conv,
      text: clean,
      attachments: [],
      onStore: next => {
        currentStore = next;
        hooks?.replaceStore?.(next);
      }
    });
    currentStore = sent.store;
    triggerMessageId = sent.message.id;
    seenCallMsgIds.add(sent.message.id);
  } else {
    // Organic AI-to-AI continuation prompt based on who just spoke!
    const history = currentStore.messages?.[ctx.conv.id] || [];
    const lastBot = [...history].reverse().find(m => m.role === 'assistant' && m.status === 'sent' && m.text);
    const prevName = lastBot?.speakerName || '大家';
    const prevLine = cleanSpokenCallLine(lastBot?.text || '').slice(0, 100);
    triggerText = prevLine
      ? `（通话实时场景：你刚刚听到 ${prevName} 在语音里说「${prevLine}」，请顺着她的话直接和她对话、调侃或接梗，像真实群组通话一样自然互动！）`
      : '（通话实时场景：大家正在多人通话中，请自然聊聊轻松的话题并互相接话。）';
  }

  for (const m of members) {
    setTile(m.id, { status: '思考中…' });
  }

  // Subscribe to newly completed assistant messages during this call wave so TTS launches INSTANTLY as each AI finishes!
  const pendingAudioPromises = [];
  const handleStoreProgress = nextStore => {
    currentStore = nextStore;
    hooks?.replaceStore?.(nextStore);
    if (ticket !== callTicket || !root) return;
    const list = nextStore.messages?.[ctx.conv.id] || [];
    for (const msg of list) {
      if (msg.role !== 'assistant' || msg.status !== 'sent' || !msg.text || seenCallMsgIds.has(msg.id)) continue;
      seenCallMsgIds.add(msg.id);
      const speaker = members.find(m => m.id === msg.speakerId) || { id: msg.speakerId, name: msg.speakerName };
      const speakerIdx = Math.max(0, members.findIndex(m => m.id === speaker.id));
      const spokenLine = cleanSpokenCallLine(msg.text);
      appendCaption(speaker.name || msg.speakerName, msg.text, false);
      setTile(speaker.id, { status: '合成语音…', subtitle: spokenLine || msg.text });

      // Mark OTHER AIs as actively listening to this speaker!
      if (aiListenEachOther) {
        for (const other of members) {
          if (other.id !== speaker.id) {
            const st = tileState.get(other.id);
            if (!st || st.status === '在线' || st.status === '思考中…') {
              setTile(other.id, { status: `正在听 ${speaker.name} 说话…` });
            }
          }
        }
      }

      const task = ttsEngine.enqueueSpeech({
        id: msg.id,
        character: speaker,
        speakerIndex: speakerIdx,
        totalSpeakers: members.length,
        text: msg.text,
        onSynthStart: () => {
          if (ticket === callTicket) {
            setTile(speaker.id, { status: '合成语音…' });
            updateStatusBar();
          }
        },
        onPlayStart: durationSec => {
          activePlayback.set(msg.id, { convId: ctx.conv.id, msgId: msg.id, originalText: msg.text, totalSec: Number(durationSec) || Math.max(0.8, [...msg.text].length / 4.8), startedAt: performance.now() });
          if (ticket === callTicket) { setTile(speaker.id, { status: '正在说话' }); updateStatusBar(); }
        },
        onLevel: level => {
          if (ticket === callTicket) setTile(speaker.id, { level });
        },
        onPlayEnd: ok => {
          if (ok) activePlayback.delete(msg.id);
          if (ticket === callTicket) {
            setTile(speaker.id, { status: '在线', level: 0 });
            updateStatusBar();
          }
        }
      });
      pendingAudioPromises.push(task.playPromise);
    }
  };

  // Run the roundtable engine with live-call AI-to-AI listening enabled!
  const convForCall = {
    ...ctx.conv,
    groupSettings: {
      ...(ctx.conv.groupSettings || {}),
      autoBotChat: true,
      botAtMentionTriggersReply: aiListenEachOther,
      botChainLimit: aiListenEachOther ? Math.max(2, aiBanterMaxRounds) : 1
    }
  };

  await runRoundtableTurn({
    store: currentStore,
    conversation: convForCall,
    characters: currentStore.characters,
    triggerText,
    triggerAttachments: [],
    triggerMessageId,
    chatSettings: runtime.settings,
    reasoningEffort: runtime.reasoningEffort,
    callContext: {
      inCall: true,
      mode: callMode,
      aiListenEachOther
    },
    onStore: handleStoreProgress
  });

  // Reset any idle tiles still showing "思考中…" or "正在听…"
  if (ticket === callTicket) {
    for (const m of members) {
      const st = tileState.get(m.id);
      if (st?.status === '思考中…' || st?.status?.startsWith('正在听')) setTile(m.id, { status: '在线' });
    }
  }

  await Promise.allSettled(pendingAudioPromises);
  if (ticket === callTicket && handsFree && root && !listening) {
    setTimeout(() => { if (ticket === callTicket && handsFree && root && !listening) toggleListening(); }, 450);
  }
}

async function openTtsSettingsModal() {
  const modalTicket = ++openingModalTicket;
  if (ttsModal) { ttsModal.remove(); ttsModal = null; }
  await ttsEngine.refreshNativeVoices();
  if (modalTicket !== openingModalTicket) return;
  const cfg = loadGroupTtsConfig();
  const ctx = activeGroup();
  const members = ctx ? groupParticipants(ctx.store, ctx.conv) : [];
  const nativeInfo = ttsEngine.nativeVoices || { remoteEnabled: false, fastVoices: [], voices: [] };
  const localVoices = [...(nativeInfo.voices || []), ...(nativeInfo.fastVoices || [])];

  ttsModal = document.createElement('div');
  ttsModal.className = 'qgp-overlay';
  ttsModal.innerHTML = `
    <div class="qgp-sheet" role="dialog" aria-modal="true" aria-label="群聊本地多音色并发 TTS 设置">
      <header class="qgp-head">
        <div>
          <h3>🔊 群聊本地多音色并发 TTS 引擎</h3>
          <small>${localVoices.length ? `✅ 已检测到 ${localVoices.length} 个本机离线音色 · 支持多角色本地并发合成` : '未检测到本地 .qvoice 音色包（可导入离线包或填云端 TTS）'}</small>
        </div>
        <button type="button" class="qgp-close" aria-label="关闭">✕</button>
      </header>
      <div class="qgp-body">
        <div class="qgp-row">
          <div class="qgp-field">
            <label>播放协同模式</label>
            <select id="qgtts-mode">
              <option value="pipeline" ${cfg.playbackMode === 'pipeline' ? 'selected' : ''}>并发预合成·无缝轮播（推荐，0延迟接话）</option>
              <option value="simultaneous" ${cfg.playbackMode === 'simultaneous' ? 'selected' : ''}>真·多轨同时发声（空间立体声混音）</option>
            </select>
          </div>
          <div class="qgp-field qgp-field-sm">
            <label>TTS并发数</label>
            <input id="qgtts-conc" type="number" min="1" max="4" value="${cfg.maxConcurrentSynth}">
          </div>
          <div class="qgp-field qgp-field-sm">
            <label>接话轻叠ms</label>
            <input id="qgtts-overlap" type="number" min="0" max="500" step="20" value="${cfg.overlapMs}">
          </div>
        </div>

        <label class="qgp-check">
          <input id="qgtts-bt-only" type="checkbox" ${cfg.audioOutputMode !== 'speaker' ? 'checked' : ''}>
          <span>🎧 仅蓝牙/耳机播放（防外放社恐：未连耳机或耳机断开时自动静音，仍显示字幕）</span>
        </label>

        <label class="qgp-check">
          <input id="qgtts-stereo" type="checkbox" ${cfg.spatialStereo ? 'checked' : ''}>
          <span>开启空间立体声定位（不同 AI 分布在左/中/右声道，戴耳机听感极清晰）</span>
        </label>

        ${members.length ? `
        <div class="qgp-field">
          <label>每个角色独立本地音色绑定（群聊文字、语音通话与私聊均生效；未手动指定时群聊自动按角色名匹配）</label>
          <div class="qgp-bindings">
            ${members.map((m, idx) => {
              const cur = cfg.characterVoices?.[m.id] || { source: 'auto', voiceId: '' };
              const autoMatch = matchLocalVoiceForCharacter(m, localVoices, idx);
              return `
                <div class="qgp-bind-row qgtts-bind-row">
                  <span>${esc(m.name)}</span>
                  <select data-tts-src="${esc(m.id)}">
                    <option value="auto" ${cur.source === 'auto' ? 'selected' : ''}>自动(优先本地)</option>
                    <option value="native" ${cur.source === 'native' ? 'selected' : ''}>本地离线/App TTS</option>
                    <option value="mimo" ${cur.source === 'mimo' ? 'selected' : ''}>MiMO 克隆</option>
                    <option value="cloud" ${cur.source === 'cloud' ? 'selected' : ''}>云端 TTS 池</option>
                    <option value="webspeech" ${cur.source === 'webspeech' ? 'selected' : ''}>系统分音高</option>
                  </select>
                  ${localVoices.length ? `
                  <select data-tts-vid="${esc(m.id)}">
                    <option value="">自动匹配${autoMatch ? `（${esc(autoMatch.title)}）` : ''}</option>
                    ${localVoices.map(v => `<option value="${esc(v.id)}" ${cur.voiceId === v.id ? 'selected' : ''}>${esc(v.title)}</option>`).join('')}
                  </select>` : `
                  <input data-tts-vid="${esc(m.id)}" placeholder="音色ID(如 nova 或留空自动)" value="${esc(cur.voiceId || '')}">`}
                </div>
              `;
            }).join('')}
          </div>
        </div>` : ''}

        <div class="qgp-field">
          <label>扩展云端并发 TTS 通道池（选填；留空则优先使用本机离线多音色并发）</label>
          <textarea id="qgtts-endpoints" rows="2" placeholder="可选格式：接口地址 | API Key | 模型 | 音色ID | 协议(openai或deepseek)">${esc(cfg.extraTtsEndpointsText)}</textarea>
        </div>
      </div>
      <footer class="qgp-foot">
        ${members.length ? '<button type="button" class="qgp-btn qgp-btn-soft" id="qgtts-test-all">🎵 并发试听全员声线</button>' : ''}
        <button type="button" class="qgp-btn qgp-btn-primary" id="qgtts-save">保存多音色设置</button>
      </footer>
    </div>
  `;

  const closeTtsModal = () => {
    ttsModal?.remove();
    ttsModal = null;
    if (!root) {
      ttsEngine.stopAll();
      void syncAudioRoute(false);
    }
  };
  ttsModal.addEventListener('click', e => {
    if (e.target === ttsModal || e.target.closest('.qgp-close')) {
      closeTtsModal();
    }
  });

  const collectAndSave = () => {
    const nextVoices = { ...(cfg.characterVoices || {}) };
    ttsModal.querySelectorAll('[data-tts-src]').forEach(sel => {
      const cid = sel.getAttribute('data-tts-src');
      const vid = ttsModal.querySelector(`[data-tts-vid="${CSS.escape(cid)}"]`)?.value?.trim() || '';
      const member = members.find(m => m.id === cid);
      nextVoices[cid] = { ...(nextVoices[cid] || {}), source: sel.value, voiceId: vid, name: member?.name || nextVoices[cid]?.name || '' };
    });
    const rawOverlap = ttsModal.querySelector('#qgtts-overlap')?.value;
    const overlapMs = rawOverlap === '' || rawOverlap == null ? 160 : Number(rawOverlap);
    const saved = saveGroupTtsConfig({
      playbackMode: ttsModal.querySelector('#qgtts-mode')?.value || 'pipeline',
      audioOutputMode: ttsModal.querySelector('#qgtts-bt-only')?.checked ? 'bluetooth-only' : 'speaker',
      maxConcurrentSynth: Number(ttsModal.querySelector('#qgtts-conc')?.value) || 3,
      overlapMs: Number.isFinite(overlapMs) ? overlapMs : 160,
      spatialStereo: Boolean(ttsModal.querySelector('#qgtts-stereo')?.checked),
      extraTtsEndpointsText: ttsModal.querySelector('#qgtts-endpoints')?.value || '',
      characterVoices: nextVoices
    });
    document.dispatchEvent(new CustomEvent('qiban-group-tts-updated', { detail: saved }));
    if (window.QibanNative?.available && members.length) {
      const voiceIDs = [...new Set(members.map((m, idx) => ttsEngine.resolveSpeakerVoice(m, idx, saved)?.voiceId).filter(Boolean))];
      if (voiceIDs.length) window.QibanNative.call('prewarmVoices', { voiceIDs }).catch(() => {});
    }
    return saved;
  };

  ttsModal.querySelector('#qgtts-test-all')?.addEventListener('click', async () => {
    collectAndSave();
    await syncAudioRoute(true);
    ttsEngine.ensureAudioContext();
    ttsEngine.stopAll();
    members.slice(0, 3).forEach((m, idx) => {
      ttsEngine.enqueueSpeech({
        id: `preview_${m.id}_${Date.now()}`,
        character: m,
        speakerIndex: idx,
        totalSpeakers: Math.min(3, members.length),
        text: `你好呀，我是${m.name}，现在正在本地并发语音测试中。`
      });
    });
    hooks?.notice?.(`已同时触发 ${Math.min(3, members.length)} 位角色的本地多音色并发试听。`);
  });

  ttsModal.querySelector('#qgtts-save')?.addEventListener('click', () => {
    collectAndSave();
    void syncAudioRoute(Boolean(root));
    updateStatusBar();
    hooks?.notice?.('群聊本地多音色并发 TTS 设置已保存。');
    closeTtsModal();
  });

  document.body.appendChild(ttsModal);
}

async function openGroupCall(mode = 'voice') {
  if (root || openingCall) return;
  const ctx = activeGroup();
  if (!ctx) {
    hooks?.notice?.('请先进入一个群聊，再开启群组语音/视频通话。');
    return;
  }
  const members = groupParticipants(ctx.store, ctx.conv);
  if (!members.length) {
    hooks?.notice?.('当前群聊还没有成员。');
    return;
  }

  openingCall = true;
  const openTicket = ++callTicket;
  try {
    callMode = mode === 'video' ? 'video' : 'voice';
    callConvId = ctx.conv.id;
    callStartedAt = Date.now();
    cameraOn = callMode === 'video';
    tileState.clear();
    seenCallMsgIds = new Set((ctx.store.messages?.[ctx.conv.id] || []).map(m => m.id));
    for (const m of members) tileState.set(m.id, { status: '在线', subtitle: '', level: 0 });

    await window.QibanNative?.stopAllSpeech?.().catch(() => {});
    if (openTicket !== callTicket) return;
    ttsEngine.ensureAudioContext();
    await ttsEngine.refreshNativeVoices();
    if (openTicket !== callTicket) return;
  // Prewarm all group members' local offline TTS engines in parallel on-device!
  if (window.QibanNative?.available) {
    const cfg = loadGroupTtsConfig();
    const voiceIDs = [...new Set(members.map((m, idx) => ttsEngine.resolveSpeakerVoice(m, idx, cfg)?.voiceId).filter(Boolean))];
    if (voiceIDs.length) window.QibanNative.call('prewarmVoices', { voiceIDs }).catch(() => {});
  }
  ttsEngine.onStats = () => updateStatusBar();

  root = document.createElement('section');
  root.className = `qgc-stage is-${callMode}`;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', callMode === 'video' ? '群组视频通话' : '群组语音通话');
  root.innerHTML = `
    <header class="qgc-top">
      <div class="qgc-title">
        <strong>${esc(ctx.conv.title || '群聊通话')}</strong>
        <small><span class="qgc-mode-badge">${callMode === 'video' ? '📹 视频群聊' : '📞 语音群聊'}</span> · <span class="qgc-timer">00:00</span> · <span class="qgc-metrics">就绪</span></small>
      </div>
      <div class="qgc-top-actions">
        <button type="button" class="qgc-chip qgc-route-toggle">🎧 仅耳机/蓝牙</button>
        <button type="button" class="qgc-chip qgc-listen-toggle is-on">👂 AI互听:开</button>
        <button type="button" class="qgc-chip qgc-playback-toggle">🔊 无缝轮播</button>
        <button type="button" class="qgc-chip qgc-tts-btn">音色池</button>
        <button type="button" class="qgc-chip qgc-pool-btn">⚡ 多Key</button>
        <button type="button" class="qgc-hangup" aria-label="挂断">挂断</button>
      </div>
    </header>

    <main class="qgc-grid" data-count="${members.length}">
      ${members.map(m => `
        <article class="qgc-tile" data-char-id="${esc(m.id)}">
          <div class="qgc-avatar-wrap">
            <img class="qgc-avatar" src="${esc(avatarSrc(m))}" alt="${esc(m.name)}">
            <span class="qgc-ring" aria-hidden="true"></span>
          </div>
          <div class="qgc-tile-meta">
            <b>${esc(m.name)}</b>
            <span class="qgc-tile-status">在线</span>
          </div>
          <div class="qgc-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <p class="qgc-tile-sub" hidden></p>
        </article>
      `).join('')}
    </main>

    ${callMode === 'video' ? `
    <div class="qgc-self-pip">
      <video class="qgc-self-video" autoplay muted playsinline hidden></video>
      <div class="qgc-self-fallback">${esc((window.QibanProfile?.userName || '你').slice(0, 2))}</div>
      <div class="qgc-self-pip-actions">
        <button type="button" class="qgc-cam-toggle" title="开关摄像头">📷</button>
        <button type="button" class="qgc-cam-flip" title="切换前后摄">🔄</button>
      </div>
    </div>` : ''}

    <section class="qgc-captions" aria-live="polite"></section>

    <footer class="qgc-dock">
      <div class="qgc-quick-row">
        <button type="button" class="qgc-quick-chip" data-mention="@全体 ">@全体</button>
        ${members.map(m => `<button type="button" class="qgc-quick-chip" data-mention="@${esc(m.name)} ">@${esc(m.name)}</button>`).join('')}
        <button type="button" class="qgc-quick-chip qgc-continue-btn">💬 让她们继续聊</button>
        <button type="button" class="qgc-quick-chip qgc-barge-btn">⏹ 打断</button>
      </div>
      <form class="qgc-compose">
        <button type="button" class="qgc-mic-btn">🎤 按住/点按说话</button>
        <input type="text" class="qgc-input" placeholder="说话或直接打字，所有 AI 都能实时听见并互聊…">
        <button type="submit" class="qgc-send-btn">发送</button>
      </form>
    </footer>
  `;

  root.querySelector('.qgc-hangup')?.addEventListener('click', closeGroupCall);
  root.querySelector('.qgc-tts-btn')?.addEventListener('click', () => openTtsSettingsModal());
  root.querySelector('.qgc-pool-btn')?.addEventListener('click', () => window.QibanNative?.openGroupPoolSettings?.());
  root.querySelector('.qgc-barge-btn')?.addEventListener('click', bargeIn);
  root.querySelector('.qgc-continue-btn')?.addEventListener('click', () => void sendCallTurn('', { isAiContinue: true }));
  root.querySelector('.qgc-mic-btn')?.addEventListener('click', toggleListening);

  root.querySelector('.qgc-route-toggle')?.addEventListener('click', async () => {
    const cfg = loadGroupTtsConfig();
    const nextOut = cfg.audioOutputMode === 'speaker' ? 'bluetooth-only' : 'speaker';
    saveGroupTtsConfig({ ...cfg, audioOutputMode: nextOut });
    await syncAudioRoute(true);
    hooks?.notice?.(nextOut === 'bluetooth-only'
      ? (audioRouteState.connected ? '已开启防外放：仅通过蓝牙/耳机播放。' : '已开启防外放：当前未连耳机/蓝牙，已自动静音（字幕仍正常显示）。')
      : '已切换为允许扬声器外放。');
  });

  root.querySelector('.qgc-listen-toggle')?.addEventListener('click', e => {
    aiListenEachOther = !aiListenEachOther;
    e.currentTarget.classList.toggle('is-on', aiListenEachOther);
    e.currentTarget.textContent = aiListenEachOther ? '👂 AI互听:开' : '👂 AI互听:关';
  });

  root.querySelector('.qgc-playback-toggle')?.addEventListener('click', () => {
    const cfg = loadGroupTtsConfig();
    const nextMode = cfg.playbackMode === 'simultaneous' ? 'pipeline' : 'simultaneous';
    saveGroupTtsConfig({ ...cfg, playbackMode: nextMode });
    updateStatusBar();
    hooks?.notice?.(nextMode === 'simultaneous' ? '已切换：真·多轨同时发声（空间立体声）' : '已切换：并发预合成·无缝轮播');
  });

  root.querySelector('.qgc-cam-toggle')?.addEventListener('click', () => {
    cameraOn = !cameraOn;
    if (cameraOn) void startCamera();
    else stopCamera();
  });
  root.querySelector('.qgc-cam-flip')?.addEventListener('click', () => {
    cameraFacing = cameraFacing === 'user' ? 'environment' : 'user';
    if (cameraOn) void startCamera();
  });

  root.querySelectorAll('[data-mention]').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = root.querySelector('.qgc-input');
      if (!input) return;
      input.value = `${btn.getAttribute('data-mention')}${input.value.replace(/^@\S+\s*/, '')}`;
      input.focus();
    });
  });

  root.querySelector('.qgc-compose')?.addEventListener('submit', e => {
    e.preventDefault();
    const input = root.querySelector('.qgc-input');
    const val = input?.value?.trim() || '';
    if (!val) return;
    input.value = '';
    void sendCallTurn(val);
  });

  document.body.appendChild(root);
  await syncAudioRoute(true);
  if (!root || openTicket !== callTicket) return;
  routeListener = e => {
    const d = e.detail || {};
    const cfg = loadGroupTtsConfig();
    const btOnly = cfg.audioOutputMode !== 'speaker';
    const wasBlocked = audioRouteState.blocked;
    audioRouteState = {
      connected: Boolean(d.connected),
      routeName: d.routeName || '',
      blocked: Boolean(window.QibanNative?.available && btOnly && !d.connected)
    };
    ttsEngine.setOutputBlocked(audioRouteState.blocked);
    updateStatusBar();
    if (audioRouteState.blocked && !wasBlocked) {
      hooks?.notice?.('🎧 耳机/蓝牙已断开，已立即静音防外放（点顶部按钮可手动切外放）。');
    }
  };
  document.addEventListener('qiban-audio-route', routeListener);
  updateStatusBar();
  timerId = setInterval(() => {
    const t = root?.querySelector('.qgc-timer');
    if (t) t.textContent = formatTimer(Date.now() - callStartedAt);
  }, 1000);

  if (callMode === 'video') {
    void startCamera();
  }
  } finally {
    openingCall = false;
  }
}

export function closeGroupCall() {
  callTicket += 1;
  activePlayback.clear();
  openingCall = false;
  clearInterval(timerId);
  timerId = 0;
  handsFree = false;
  stopListening();
  stopCamera();
  if (routeListener) {
    document.removeEventListener('qiban-audio-route', routeListener);
    routeListener = null;
  }
  void syncAudioRoute(false);
  ttsEngine.setOutputBlocked(false);
  ttsEngine.stopAll();
  ttsEngine.suspendAudio();
  ttsEngine.onStats = null;
  if (ttsModal) { ttsModal.remove(); ttsModal = null; }
  if (root) { root.remove(); root = null; }
  callConvId = '';
}

async function syncAudioRoute(active = true) {
  const cfg = loadGroupTtsConfig();
  const btOnly = cfg.audioOutputMode !== 'speaker';
  if (!window.QibanNative?.available) {
    audioRouteState = { connected: true, routeName: '', blocked: false };
    ttsEngine.setOutputBlocked(false);
    updateStatusBar();
    return;
  }
  try {
    const res = await window.QibanNative.call('audioRoute', {
      active: Boolean(active),
      bluetoothOnly: btOnly,
      speakerphone: !btOnly
    });
    audioRouteState = {
      connected: Boolean(res?.connected),
      routeName: res?.routeName || '',
      blocked: Boolean(active && btOnly && !res?.connected)
    };
  } catch {
    audioRouteState = { connected: false, routeName: '', blocked: false };
  }
  ttsEngine.setOutputBlocked(audioRouteState.blocked);
  updateStatusBar();
}

function ensureGroupActionBar() {
  const head = document.querySelector('.chat-head');
  if (!head || !head.parentElement) return null;
  let bar = head.parentElement.querySelector('.qgb-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'qgb-bar';
    bar.hidden = true;
    head.insertAdjacentElement('afterend', bar);
  }
  return bar;
}

function injectGroupCallButtons() {
  const ctx = activeGroup();
  const bar = ensureGroupActionBar();
  if (!bar) return;
  const shouldHide = !ctx;
  if (bar.hidden !== shouldHide) bar.hidden = shouldHide;
  if (!ctx) return;

  if (!bar.querySelector('.qgc-open-voice')) {
    const vBtn = document.createElement('button');
    vBtn.type = 'button';
    vBtn.className = 'qgb-btn qgc-open-voice';
    vBtn.textContent = '📞 群语音';
    vBtn.addEventListener('click', () => void openGroupCall('voice'));
    bar.appendChild(vBtn);
  }
  if (!bar.querySelector('.qgc-open-video')) {
    const vidBtn = document.createElement('button');
    vidBtn.type = 'button';
    vidBtn.className = 'qgb-btn qgc-open-video';
    vidBtn.textContent = '📹 群视频';
    vidBtn.addEventListener('click', () => void openGroupCall('video'));
    bar.appendChild(vidBtn);
  }
  if (!bar.querySelector('.qgc-open-tts')) {
    const tBtn = document.createElement('button');
    tBtn.type = 'button';
    tBtn.className = 'qgb-btn qgc-open-tts';
    tBtn.textContent = '🔊 多音色';
    tBtn.addEventListener('click', () => void openTtsSettingsModal());
    bar.appendChild(tBtn);
  }
}

export function initQibanGroupCall(context) {
  hooks = context;
  if (window.QibanNative) {
    window.QibanNative.openGroupCall = mode => openGroupCall(mode);
    window.QibanNative.openGroupTtsSettings = () => openTtsSettingsModal();
    window.QibanNative.groupCallOwnsSpeech = id => Boolean(root && callConvId === id);
    window.QibanNative.groupTtsEngine = ttsEngine;
  }
  let timer = 0;
  const schedule = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      injectGroupCallButtons();
    }, 80);
  };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('fritia-next-chat-store-updated', schedule);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && root) closeGroupCall(); });
  injectGroupCallButtons();
}
