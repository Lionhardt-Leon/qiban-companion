/* Native 2D Gal stage UI (event-driven, reuses stage2d/player.mjs + theme.css variables). */

import { PortraitPlayer } from '../stage2d/player.mjs';
import {
  applyGalOrientationChange, attachGalPlayer, clearGalOrientTimer, detachGalPlayer,
  endGalOpen, getGalPortraitFit, invalidateGalOpen, isCompanionGalSession,
  isGalOpenSeqCurrent, setGalExplicitPaused, setGalViewActive,
  syncGalPlayerState, tryBeginGalOpen
} from './gal_lifecycle.js';
import { escapeHtml } from './markdown.js';
import { getConversationMessages } from './storage.js';
import { applySpeechRegex } from './regex_engine.js';
import { buildSpeakPayload } from '../adapter/tts-director.js';
import {
  ZONES, bindCharacterModel, canStartNativeCall, clearActiveGalSession,
  deleteGalNote, describePortraitAction, loadGalWorld, localLocation,
  matchingModel, messageMood, notesFor, saveGalNote,
  setActiveGalSession, switchConversationScene
} from './gal_service.js';

let host = null, root = null, player = null, catalog = { models: [], scenes: [] };
let current = null, lastSig = '', seen = new Set(), selectedMsg = null;
let autoSpeak = true, landscape = false, typingTimer = 0, loadTicket = 0, subDialog = null;

const sameOrigin = (p, base = location.href) => { try { const u = new URL(p, base); return u.origin === location.origin ? u.href : ''; } catch { return ''; } };
const $q = s => root?.querySelector(s);
const activeModel = () => (current?.character ? matchingModel(current.character, catalog.models || [], loadGalWorld()) : null);
const findScene = zone => (catalog.scenes || []).find(s => s.id.endsWith('/' + zone) || s.id === zone);

export function playGalExpression(exprId) {
  if (root && exprId && player) player.expression(exprId, !exprId.includes('_stand_'));
}
export function pauseGalPlayer(hidden) {
  setGalExplicitPaused(Boolean(hidden));
  if (root && hidden) void window.QibanNative?.stopAllSpeech?.().catch?.(() => {});
}
export function handleGalSpeechLevel(value) { if (root && player) player.level(value); }
export function handleGalSpeechState(d = {}) {
  if (!root) return;
  const st = $q('.gal-voice-status');
  if (st) st.textContent = d.busy ? (d.status || '正在配音') : '';
  if (!d.busy) { player?.level(0); if (d.id === selectedMsg?.id) revealText(); }
}
export function handleGalTtsState(enabled) {
  if (!root) return;
  const b = $q('[data-gal-tts]'); if (b) b.textContent = enabled ? '配音开' : '配音关';
  if (!enabled) player?.level(0);
}
export async function reloadGalCatalog() {
  if (!window.QibanNative?.available) return;
  try { catalog = (await window.QibanNative.call('presentationCatalog')) || { models: [], scenes: [] }; } catch {}
  if (root) await mountModel();
}

function setSceneBg(zone) {
  if (!root) return;
  const s = findScene(zone), href = s ? sameOrigin(s.path) : '';
  $q('.gal-bg').style.backgroundImage = href ? `url(${JSON.stringify(href)})` : '';
  $q('.gal-scene-btn').textContent = ZONES.find(z => z[0] === zone)?.[2] || s?.name || '切换场景';
}

function revealText() {
  clearTimeout(typingTimer);
  const sp = $q('.gal-speech'); if (sp) sp.textContent = sp.dataset.full || '';
}

function showMessage(msg, streaming = false) {
  selectedMsg = msg; clearTimeout(typingTimer);
  $q('.gal-speaker').textContent = msg.speakerName || current.character.name;
  const raw = String(msg.text || ''), narr = [];
  const speech = raw.replace(/（[^）]*）|\([^)]*\)|\*[^*]+\*/g, m => { narr.push(m); return ''; }).trim();
  $q('.gal-narration').textContent = narr.join(' ');
  const sp = $q('.gal-speech'); sp.dataset.full = speech || raw; sp.textContent = streaming ? (speech || '…') : '';
  const expr = msg.meta?.qibanGalExpression;
  if (expr) player?.expression(expr, !expr.includes('_stand_'));
  else player?.mood(messageMood(raw));
  if (!streaming) {
    let n = 0; const chars = Array.from(speech || raw);
    const step = () => { if (!root) return; n = Math.min(chars.length, n + 2); sp.textContent = chars.slice(0, n).join(''); if (n < chars.length) typingTimer = setTimeout(step, 28); };
    step();
  }
}

async function speakMsg(msg, automatic) {
  const api = window.QibanNative;
  if (!root || !msg || msg.status === 'typing' || !api?.ttsEnabled?.()) return;
  const cleaned = applySpeechRegex(msg.text || '', { isAssistant: current?.conversation?.mode === 'assistant' });
  if (!cleaned) return;
  const payload = buildSpeakPayload(msg, { cleanedText: cleaned, automatic, voiceID: api.resolveVoiceForMessage?.(msg) || '' });
  if (payload) await api.speak(payload);
}

async function mountModel() {
  if (!root || !current) return;
  const ticket = ++loadTicket, model = activeModel();
  setActiveGalSession({ conversationId: current.conversation.id, characterId: current.character.id, model });
  const canvas = $q('canvas'), staticImg = $q('.gal-static'), statusEl = $q('.gal-load');
  canvas.hidden = !model; staticImg.hidden = Boolean(model);
  if (model) {
    $q('.gal-model-sub').textContent = `2D 动态立绘 · ${model.name}`;
    setGalViewActive(true);
    try {
      await player.load({ ...model, fit: getGalPortraitFit(landscape) }, sameOrigin(model.base));
      if (ticket !== loadTicket || !player || !root) return;
      syncGalPlayerState();
    } catch (e) {
      if (ticket === loadTicket && root) {
        setGalViewActive(false);
        statusEl.textContent = `2D 加载失败：${e?.message || e}`;
      }
    }
  } else {
    setGalViewActive(false);
    player?.release?.();
    $q('.gal-model-sub').textContent = '静态立绘 · 点此切换 2D 形象';
    const av = current.character?.avatar || '';
    if (av) { staticImg.hidden = false; host?.hydrateMedia?.(staticImg, av); } else staticImg.hidden = true;
    statusEl.textContent = (catalog.models || []).length ? '点击左上角为此角色绑定 2D 动态立绘' : '导入 .qstage 2D 立绘包即可显示动态角色。';
  }
}

export function refreshGalStage() {
  if (!root || !host) return;
  const s = host.getState();
  if (!s.conversation || s.conversation.id !== current?.conversation?.id) { void closeGalStage(); return; }
  current = s;
  const msgs = getConversationMessages(s.store, s.conversation.id);
  const last = [...msgs].reverse().find(m => m.role === 'assistant' && m.status !== 'error');
  const sendBtn = $q('.gal-send');
  if (sendBtn) { sendBtn.disabled = host.isBusy(); sendBtn.textContent = host.isBusy() ? '回复中' : '发送'; }
  if (!last) { $q('.gal-speaker').textContent = s.character.name; $q('.gal-speech').textContent = '想聊些什么？'; return; }
  const sig = JSON.stringify([last.id, last.text, last.status, last.meta?.qibanGalExpression || '']);
  if (sig === lastSig) return;
  lastSig = sig;
  showMessage(last, last.status === 'typing');
  if (last.status !== 'typing' && !last.meta?.qibanRegenerating && !seen.has(last.id)) {
    seen.add(last.id);
    if (autoSpeak) void speakMsg(last, true).catch(() => {});
  }
}

function closeSubDialog() { subDialog?.remove(); subDialog = null; }
function openSubDialog(title, bodyHtml, onClick) {
  closeSubDialog();
  subDialog = document.createElement('div');
  subDialog.className = 'sheet-backdrop gal-sub-backdrop';
  subDialog.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="${escapeHtml(title)}"><div class="sheet-head"><h2>${escapeHtml(title)}</h2><button type="button" class="btn" data-sub-close>关闭</button></div><div class="sheet-body">${bodyHtml}</div></div>`;
  subDialog.onclick = e => {
    if (e.target === subDialog || e.target.closest?.('[data-sub-close]')) { closeSubDialog(); return; }
    onClick?.(e);
  };
  root.appendChild(subDialog);
}

function openScenePicker() {
  const html = `<div class="gal-choice-grid">${ZONES.map(([id, code, name]) =>
    `<button type="button" class="btn gal-choice-btn" data-gal-zone="${id}"><strong>${escapeHtml(name)}</strong><span class="hint-text">${code}</span></button>`
  ).join('')}</div>`;
  openSubDialog('切换场景区域', html, e => {
    const b = e.target.closest?.('[data-gal-zone]'); if (!b) return;
    switchConversationScene(current.character, b.dataset.galZone, current.conversation.id);
    setSceneBg(b.dataset.galZone); closeSubDialog();
  });
}

function openModelPicker() {
  const models = catalog.models || [];
  const listHtml = models.length
    ? `<div class="gal-choice-grid">${models.map(m => `<button type="button" class="btn gal-choice-btn" data-gal-model="${escapeHtml(m.id)}"><strong>${escapeHtml(m.name)}</strong><span class="hint-text">${(m.animations || []).length} 段动作</span></button>`).join('')}</div>`
    : '<p class="hint-text">尚未导入 .qstage 2D 动态立绘素材包。</p>';
  openSubDialog('选择 2D 动态形象', `${window.QibanNative?.available ? '<div class="row-inline"><button type="button" class="btn btn-primary" data-gal-imp>导入 .qstage 素材包</button></div>' : ''}${listHtml}`, async e => {
    if (e.target.closest?.('[data-gal-imp]')) { void window.QibanNative?.call('importPortraits').catch(() => {}); closeSubDialog(); return; }
    const b = e.target.closest?.('[data-gal-model]'); if (!b) return;
    bindCharacterModel(current.character.id, b.dataset.galModel);
    closeSubDialog();
    await mountModel();
  });
}

function openActionsPicker() {
  const m = activeModel();
  const presets = ['（向她挥挥手）', '（在她身旁坐下）', '（递给她一杯热饮）', '（安静地陪着她）'];
  const animsHtml = m?.animations?.length
    ? `<h3>原作表情预览</h3><div class="row-inline">${m.animations.map(id => { const info = describePortraitAction(id); return `<button type="button" class="btn" data-gal-anim="${escapeHtml(id)}">${escapeHtml(info ? info.shortLabel : id)}</button>`; }).join('')}</div>` : '';
  openSubDialog('互动动作与表情', `<div class="row-inline">${presets.map(t => `<button type="button" class="btn" data-gal-preset="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('')}</div>${animsHtml}`, e => {
    const p = e.target.closest?.('[data-gal-preset]');
    if (p) { const ta = $q('.gal-input'); if (ta) { ta.value = p.dataset.galPreset; ta.focus(); } closeSubDialog(); return; }
    const a = e.target.closest?.('[data-gal-anim]');
    if (a) playGalExpression(a.dataset.galAnim);
  });
}

function openNotesSheet() {
  const list = notesFor(loadGalWorld(), current.character.id, current.conversation.id);
  const rows = list.map(n => `<div class="provider-item"><div style="flex:1"><div style="font-size:13px">${escapeHtml(n.text)}</div><div class="hint-text">${escapeHtml(n.kind)}</div></div><button type="button" class="btn btn-danger" data-gal-delnote="${escapeHtml(n.id)}">删</button></div>`).join('');
  openSubDialog(`${current.character.name} 的记事`, `<form id="gal-note-form" class="row-inline"><input id="gal-note-in" type="text" style="flex:1;padding:7px 10px;border:1px solid var(--border-hairline);border-radius:10px;background:var(--bg-elevated)" placeholder="写下想让她在面对面记住的事…" maxlength="2000"><button type="submit" class="btn btn-primary">记下</button></form>${rows || '<p class="hint-text">暂无本段对话记事。</p>'}`, e => {
    const d = e.target.closest?.('[data-gal-delnote]');
    if (d) { deleteGalNote(d.dataset.galDelnote); openNotesSheet(); }
  });
  subDialog.querySelector('#gal-note-form').onsubmit = e => {
    e.preventDefault();
    const v = subDialog.querySelector('#gal-note-in').value.trim(); if (!v) return;
    saveGalNote({ characterId: current.character.id, conversationId: current.conversation.id, kind: 'note', text: v });
    openNotesSheet();
  };
}

export async function openGalStage(mountEl, context) {
  if (root || !mountEl) return;
  const seq = tryBeginGalOpen();
  if (!seq) return;
  try {
    host = context;
    const s = host.getState();
    if (!s.conversation || s.conversation.type !== 'private' || !s.character) { host.showToast?.('请先选择一个私聊角色'); return; }
    if (s.conversation.mode !== 'companion') { host.showToast?.(s.conversation.mode === 'rpg' ? '当前为 RPG 剧本模式，已隔离伴侣面对面舞台' : '当前为纯净办公模式，请切换回伴侣模式再进入面对面'); return; }
    const convId = s.conversation.id;
    const stillValid = () => isGalOpenSeqCurrent(seq) && !root && mountEl.isConnected !== false && isCompanionGalSession(host.getState(), convId);
    await window.QibanNative?.stopAllSpeech?.().catch?.(() => {});
    if (!stillValid()) return;
    if (window.QibanNative?.available) {
      try { catalog = (await window.QibanNative.call('presentationCatalog')) || { models: [], scenes: [] }; } catch { catalog = { models: [], scenes: [] }; }
    }
    if (!stillValid()) return;
    current = host.getState();
    seen = new Set(getConversationMessages(current.store, convId).filter(m => m.status !== 'typing').map(m => m.id));
    lastSig = ''; landscape = false;
    const callHtml = canStartNativeCall() ? '<button type="button" class="btn" data-gal-call="lite">轻通话</button><button type="button" class="btn" data-gal-call="full">电话</button>' : '';
    const orientHtml = window.QibanNative?.available ? '<button type="button" class="btn" data-gal-orient>横屏</button>' : '';
    mountEl.innerHTML = `<section class="gal-stage" aria-label="面对面 2D 舞台">
    <div class="gal-bg"></div><div class="gal-scrim"></div>
    <div class="gal-actor"><canvas aria-label="2D 动态立绘"></canvas><img class="gal-static" alt="静态立绘" hidden><p class="gal-load" role="status"></p></div>
    <header class="gal-top"><button type="button" class="gal-identity" data-gal-models><strong>${escapeHtml(current.character.name)}</strong><small class="gal-model-sub"></small></button><nav class="row-inline"><button type="button" class="btn" data-gal-scene>场景</button><button type="button" class="btn" data-gal-notes>记事</button>${callHtml}${orientHtml}<button type="button" class="btn btn-primary" data-gal-close>返回聊天</button></nav></header>
    <button type="button" class="tool-pill gal-scene-btn" data-gal-scene></button>
    <main class="gal-dialogue"><div class="gal-dlg-head"><strong class="gal-speaker">${escapeHtml(current.character.name)}</strong><span class="gal-voice-status"></span><div class="row-inline"><button type="button" class="msg-action-btn" data-gal-replay>重播</button><button type="button" class="msg-action-btn" data-gal-skip>跳过</button><button type="button" class="msg-action-btn" data-gal-tts>${window.QibanNative?.ttsEnabled?.() ? '配音开' : '配音关'}</button></div></div><div class="gal-lines"><p class="gal-narration"></p><p class="gal-speech"></p></div><form class="gal-compose"><button type="button" class="btn" data-gal-actions>动作</button><textarea class="gal-input" rows="1" placeholder="说些什么，或写下动作…"></textarea><button type="submit" class="btn btn-primary gal-send">发送</button></form></main>
  </section>`;
    mountEl.hidden = false;
    root = mountEl.querySelector('.gal-stage');
    player = new PortraitPlayer($q('canvas'), { onStatus: t => { if (root) $q('.gal-load').textContent = t; } });
    attachGalPlayer(player);
    const world = loadGalWorld();
    setSceneBg(world.scenes?.[convId] || localLocation(current.character, world).zone);
    root.onclick = async e => {
      if (e.target.closest?.('[data-gal-close]')) { await closeGalStage(); return; }
      if (e.target.closest?.('[data-gal-models]')) { openModelPicker(); return; }
      if (e.target.closest?.('[data-gal-scene]')) { openScenePicker(); return; }
      if (e.target.closest?.('[data-gal-actions]')) { openActionsPicker(); return; }
      if (e.target.closest?.('[data-gal-notes]')) { openNotesSheet(); return; }
      if (e.target.closest?.('[data-gal-replay]')) { void speakMsg(selectedMsg, false); return; }
      if (e.target.closest?.('[data-gal-skip]')) { revealText(); void window.QibanNative?.stopAllSpeech?.().catch?.(() => {}); return; }
      if (e.target.closest?.('[data-gal-tts]')) { void window.QibanNative?.setTTSEnabled?.(!window.QibanNative.ttsEnabled()).catch?.(() => {}); return; }
      if (e.target.closest?.('[data-gal-orient]')) {
        landscape = !landscape;
        applyGalOrientationChange(root, landscape, () => player, () => root);
        return;
      }
      const callBtn = e.target.closest?.('[data-gal-call]');
      if (callBtn) {
        try { await window.QibanNative?.startCall?.({ mode: callBtn.dataset.galCall, inGal: true, animations: activeModel()?.animations || [] }); }
        catch (err) { host?.showToast?.(err?.message || '无法发起通话'); }
      }
    };
    $q('.gal-compose').onsubmit = e => {
      e.preventDefault();
      const ta = $q('.gal-input'), txt = ta.value.trim();
      if (!txt || host.isBusy()) return;
      ta.value = ''; void host.sendText(txt);
    };
    await mountModel();
    refreshGalStage();
  } finally {
    endGalOpen();
  }
}

export async function closeGalStage() {
  invalidateGalOpen();
  clearGalOrientTimer();
  if (!root) return;
  const wasLandscape = landscape; landscape = false;
  closeSubDialog(); clearTimeout(typingTimer); ++loadTicket;
  const oldPlayer = player, container = root.parentElement;
  player = null; root = null; current = null; selectedMsg = null;
  detachGalPlayer(oldPlayer);
  clearActiveGalSession();
  oldPlayer?.dispose();
  if (container) { container.innerHTML = ''; container.hidden = true; }
  if (wasLandscape) await window.QibanNative?.call('setOrientation', { landscape: false }).catch(() => {});
  await window.QibanNative?.stopAllSpeech?.().catch?.(() => {});
}
