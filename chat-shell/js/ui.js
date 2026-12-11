/* Kelivo minimalist mobile-first UI coordinator (Phase 2A: Swipe, Fork, Continue, Inspector, Regex). */

import { cycleDepth0Slot, dispatchAssistantActions, loadDepth0Config, stripAssistantTags } from '../adapter/kv-cache.js';
import { appendMessage, createId, ensurePrivateConversation, getConversationMessages, loadAppStore, normalizeCharacterRecord, now, saveAppStore } from './storage.js';
import { getDefaultChatProvider, getSettings, saveSettings } from './settings.js';
import { getMediaDataUrl, isMediaRef, saveBlobAsMedia } from './media_store.js';
import { escapeHtml } from './markdown.js';
import { THINKING_LABELS, THINKING_LEVELS } from './llm_request.js';
import { completePrivateMessageReply, continuePrivateMessageReply, requestCharacterReply } from './chat_engine.js';
import { initNativeSync } from './native_sync.js';
import { applySpeechRegex } from './regex_engine.js';
import {
  commitRegenerateSwipe, createThread, deleteMessage, deleteThread, editMessageWithSwipe,
  forkConversationAt, prepareRegenerateSwipe, renameThread, rollbackRegenerateSwipe, switchMessageSwipe
} from './message_actions.js';
import { applyTheme, openSettingsModal } from './ui_settings.js';
import { bindMessageListEvents, renderMessageList, updateLiveMessageDelta } from './ui_messages.js';
import { openContactModal, openThreadsModal } from './ui_sessions.js';
import { openInspectorModal } from './ui_inspector.js';
import { openRegexModal } from './ui_regex.js';

const mediaCache = new Map();
const state = { store: null, searchQuery: '', pendingAttachments: [], busy: false, abortCtrl: null };
const $ = id => document.getElementById(id);

function showToast(msg) {
  const box = $('toast-box'); if (!box) return;
  box.textContent = String(msg || ''); box.hidden = false;
  clearTimeout(box._t); box._t = setTimeout(() => { box.hidden = true; }, 3200);
}

function hydrateMedia(img, ref) {
  if (!ref) return;
  if (!isMediaRef(ref)) { img.src = ref; return; }
  if (mediaCache.has(ref)) { img.src = mediaCache.get(ref); return; }
  void getMediaDataUrl(ref).then(url => { if (url) { mediaCache.set(ref, url); img.src = url; } });
}

function setAvatar(el, ref, title) {
  el.innerHTML = '';
  const ch = String(title || '?').trim().slice(0, 1).toUpperCase() || '?';
  if (ref && (ref.startsWith('data:') || ref.startsWith('http') || isMediaRef(ref))) {
    const img = document.createElement('img'); img.alt = ''; img.onerror = () => { el.textContent = ch; };
    el.appendChild(img); hydrateMedia(img, ref);
  } else el.textContent = ch;
}

const activeConv = () => (state.store?.conversations || []).find(c => c.id === state.store?.activeConversationId) || null;
const convChar = c => (c?.type === 'private' ? (state.store?.characters || []).find(x => x.id === c.memberIds?.[0]) || null : null);
const toggleDrawer = open => { $('sidebar')?.classList.toggle('is-open', open); const bd = $('drawer-backdrop'); if (bd) bd.hidden = !open; };

/* Redline #3: ONLY refresh #conv-list, never re-render #conv-search parent (protects Chinese IME). */
function renderConversationList() {
  const listEl = $('conv-list'); if (!listEl) return;
  const q = state.searchQuery.trim().toLowerCase();
  const sorted = [...(state.store.conversations || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const filtered = q ? sorted.filter(c => `${c.title || ''} ${convChar(c)?.name || ''} ${c.qibanThreadTitle || ''}`.toLowerCase().includes(q)) : sorted;
  listEl.innerHTML = filtered.length ? '' : `<p class="hint-text" style="padding:12px">${q ? '没有匹配的会话' : '点击右上角 ＋ 新建角色开始对话'}</p>`;
  for (const conv of filtered) {
    const ch = convChar(conv), preview = getConversationMessages(state.store, conv.id).at(-1)?.text || (conv.type === 'group' ? '群聊将在 Phase 2B 接入' : '暂无消息');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = `conv-item ${conv.id === state.store.activeConversationId ? 'is-active' : ''}`; btn.setAttribute('role', 'listitem');
    const av = document.createElement('div'); av.className = 'avatar'; setAvatar(av, ch?.avatar || conv.avatar, ch?.name || conv.title);
    const body = document.createElement('div'); body.className = 'conv-item-body';
    const badge = conv.type === 'group' ? '群聊' : (conv.mode === 'assistant' ? '办公' : '伴侣');
    const sub = conv.qibanThreadTitle && conv.qibanThreadTitle !== '新对话' ? ` · ${conv.qibanThreadTitle}` : '';
    body.innerHTML = `<div class="conv-item-top"><span class="conv-item-title">${escapeHtml((ch?.name || conv.title || '未命名') + sub)}</span><span class="conv-item-badge">${badge}</span></div><div class="conv-item-preview">${escapeHtml(preview.slice(0, 48))}</div>`;
    btn.append(av, body);
    btn.onclick = () => { state.store = saveAppStore({ ...state.store, activeConversationId: conv.id }); toggleDrawer(false); renderAll(); };
    listEl.appendChild(btn);
  }
}

function renderHeaderAndToolbar() {
  const conv = activeConv(), ch = convChar(conv), settings = getSettings(), provider = getDefaultChatProvider(settings);
  const title = ch?.name || conv?.title || '栖伴通讯', isAssist = conv?.mode === 'assistant';
  $('header-title').textContent = title;
  $('header-mode-badge').textContent = conv?.type === 'group' ? '群聊（只读）' : (isAssist ? '办公' : '伴侣');
  $('header-subtitle').textContent = provider?.model ? `${provider.model}${conv?.qibanThreadTitle ? ' · ' + conv.qibanThreadTitle : ''}` : '点右上角 ⚙ 配置接口与模型';
  setAvatar($('header-avatar'), ch?.avatar || conv?.avatar, title);

  const effort = settings.reasoningEffort || 'disabled';
  const tb = $('pill-thinking'); tb.textContent = `思考: ${THINKING_LABELS[effort] || '关闭'}`; tb.classList.toggle('is-active', effort !== 'disabled');
  const d0 = loadDepth0Config(), slot = d0.slots.find(s => s.id === d0.activeSlot && String(s.content || '').trim());
  const db = $('pill-depth0'); db.textContent = isAssist ? '特写: 办公跳过' : (slot ? `特写: ${slot.name}` : '特写: 关');
  db.classList.toggle('is-active', !isAssist && Boolean(slot)); db.classList.toggle('is-muted', isAssist);
  const mb = $('pill-mode'); mb.textContent = isAssist ? '办公模式' : '伴侣模式'; mb.classList.toggle('is-active', isAssist);
  const lastMsg = conv ? getConversationMessages(state.store, conv.id).at(-1) : null;
  const canContinue = Boolean(conv?.type === 'private' && !state.busy && lastMsg?.role === 'assistant' && lastMsg.status !== 'typing');
  const cb = $('pill-continue'); if (cb) { cb.disabled = !canContinue; cb.classList.toggle('is-muted', !canContinue); }
  const sb = $('btn-send'); sb.textContent = state.busy ? '■' : '↑'; sb.classList.toggle('is-stop', state.busy);
}

function renderAttachments() {
  const wrap = $('attach-preview'); wrap.innerHTML = ''; wrap.hidden = !state.pendingAttachments.length;
  for (const att of state.pendingAttachments) {
    const chip = document.createElement('div'); chip.className = 'attach-chip';
    if (att.type === 'image' && att.previewUrl) { const img = document.createElement('img'); img.src = att.previewUrl; chip.appendChild(img); }
    const sp = document.createElement('span'); sp.textContent = att.name || '附件';
    const rm = document.createElement('button'); rm.type = 'button'; rm.textContent = '×';
    rm.onclick = () => { state.pendingAttachments = state.pendingAttachments.filter(x => x.id !== att.id); renderAttachments(); };
    chip.append(sp, rm); wrap.appendChild(chip);
  }
}

const renderAll = () => {
  renderConversationList();
  renderHeaderAndToolbar();
  const conv = activeConv();
  renderMessageList($('message-list'), { store: state.store, conv, character: convChar(conv), hydrateMedia });
  renderAttachments();
};

const onLiveDelta = (mid, delta) => updateLiveMessageDelta(mid, delta, $('message-list'));

async function sendCurrentInput() {
  if (state.busy) { state.abortCtrl?.abort(); return; }
  const conv = activeConv();
  if (!conv) return showToast('请先新建或选择一个角色会话');
  if (conv.type === 'group') return showToast('群聊将在 Phase 2B 接入新版通讯；可在主页设置临时切回旧版。');
  const ch = convChar(conv), input = $('composer-input'), text = input.value.trim();
  const atts = state.pendingAttachments.map(({ previewUrl, ...rest }) => rest);
  if (!text && !atts.length) return;
  input.value = ''; input.style.height = 'auto'; state.pendingAttachments = []; renderAttachments();
  const userMsg = { id: createId('msg'), role: 'user', speakerId: 'player', speakerName: window.QibanProfile?.userName || '你', text, attachments: atts, createdAt: now(), status: 'sent', meta: {} };
  state.store = saveAppStore(appendMessage(state.store, conv.id, userMsg));
  state.busy = true; state.abortCtrl = new AbortController(); renderAll();
  try {
    await completePrivateMessageReply({ store: state.store, conversation: conv, character: ch, userMessage: userMsg, text, signal: state.abortCtrl.signal, onStore: next => { state.store = next; renderAll(); }, onDelta: onLiveDelta });
  } catch (err) { showToast(err?.message || '发送失败'); }
  finally { state.busy = false; state.abortCtrl = null; state.store = loadAppStore(); renderAll(); }
}

async function handleContinueLast(mid = '') {
  if (state.busy) return showToast('请等待当前生成完成');
  const conv = activeConv(); if (!conv || conv.type !== 'private') return;
  state.busy = true; state.abortCtrl = new AbortController(); renderHeaderAndToolbar();
  try {
    await continuePrivateMessageReply({
      store: state.store, conversation: conv, character: convChar(conv), messageId: mid,
      signal: state.abortCtrl.signal, onStore: next => { state.store = next; renderAll(); }, onDelta: onLiveDelta
    });
  } catch (err) { showToast(err?.message || '续写失败'); }
  finally { state.busy = false; state.abortCtrl = null; state.store = loadAppStore(); renderAll(); }
}

function handleSwipe(mid, delta) {
  const conv = activeConv(); if (!conv || state.busy) return;
  state.store = saveAppStore(switchMessageSwipe(state.store, conv.id, mid, delta, { relative: true }));
  renderAll();
}

async function handleMessageAction(action, mid) {
  const conv = activeConv(); if (!conv || conv.type !== 'private') return;
  const msg = getConversationMessages(state.store, conv.id).find(m => m.id === mid); if (!msg) return;
  if (action === 'copy') { try { await navigator.clipboard.writeText(msg.text || ''); showToast('已复制消息'); } catch { showToast('复制失败'); } return; }
  if (action === 'del') { if (!confirm('确定删除这条消息？')) return; state.store = saveAppStore(deleteMessage(state.store, conv.id, mid)); renderAll(); return; }
  if (action === 'edit') {
    const edited = prompt('编辑消息内容', msg.text || ''); if (edited == null) return;
    try { state.store = saveAppStore(editMessageWithSwipe(state.store, conv.id, mid, edited)); renderAll(); } catch (e) { showToast(e.message); }
    return;
  }
  if (action === 'fork') {
    try { state.store = saveAppStore(forkConversationAt(state.store, conv.id, mid)); showToast('已从此处开启新对话分支'); renderAll(); } catch (e) { showToast(e.message); }
    return;
  }
  if (action === 'continue') { await handleContinueLast(mid); return; }
  if (action === 'speak') {
    const cleaned = applySpeechRegex(msg.text || '', { isAssistant: conv.mode === 'assistant' });
    if (!cleaned) return showToast('清洗后无可朗读正文');
    const ch = convChar(conv);
    if (typeof window.QibanNative?.speak === 'function') {
      try {
        const res = await window.QibanNative.speak({ id: msg.id, text: cleaned, spokenJapanese: msg.meta?.qibanSpokenJapanese || '', spokenChinese: cleaned, speakerId: msg.speakerId || ch?.id || '', speakerName: msg.speakerName || ch?.name || '', automatic: false });
        if (res?.skipped) showToast('语音朗读未开启，请在 App 设置中启用');
      } catch (e) { showToast(e?.message || '朗读失败'); }
    } else showToast('朗读需在栖伴移动端容器中使用');
    return;
  }
  if (action === 'regen') {
    if (state.busy) return showToast('请等待当前回复完成');
    let prep = null;
    try {
      const ch = convChar(conv), isAssist = conv.mode === 'assistant';
      prep = prepareRegenerateSwipe(state.store, conv.id, mid, ch);
      const trimmed = { ...state.store, messages: { ...state.store.messages, [conv.id]: prep.plan.history } };
      state.store = saveAppStore(prep.nextStore); state.busy = true; state.abortCtrl = new AbortController(); renderAll();
      const res = await requestCharacterReply({ store: trimmed, conversation: conv, character: ch, userMessage: prep.plan.user, text: prep.plan.user.text, signal: state.abortCtrl.signal, onDelta: d => onLiveDelta(prep.typingId, d) });
      const raw = String(res.text || '').trim(), finalText = isAssist ? raw : stripAssistantTags(raw);
      if (!isAssist) void dispatchAssistantActions({ text: raw, personaId: ch?.qibanId || ch?.id || '', characterName: ch?.name || '' });
      state.store = saveAppStore(commitRegenerateSwipe(loadAppStore(), conv.id, prep.typingId, { text: finalText, reasoning: res.reasoning, model: res.model }));
    } catch (e) {
      if (prep) state.store = saveAppStore(rollbackRegenerateSwipe(loadAppStore(), conv.id, prep.typingId, prep.backupSwipes, prep.backupIndex, e?.name === 'AbortError' ? '已停止生成。' : `重生成失败：${e?.message || e}`));
      if (e?.name !== 'AbortError') showToast(e?.message || '重生成失败');
    } finally { state.busy = false; state.abortCtrl = null; renderAll(); }
  }
}

function openThreadsSheet() {
  openThreadsModal($('threads-modal'), {
    getStore: () => state.store, getActiveConv: activeConv, showToast,
    onSelect: id => { state.store = saveAppStore({ ...state.store, activeConversationId: id }); renderAll(); },
    onNew: () => { const c = activeConv(); if (!c) return; state.store = saveAppStore(createThread(state.store, c)); renderAll(); },
    onRename: (id, title) => { try { state.store = saveAppStore(renameThread(state.store, id, title)); renderAll(); } catch (e) { showToast(e.message); } },
    onDelete: id => { try { state.store = saveAppStore(deleteThread(state.store, id)); showToast('已删除对话线程'); renderAll(); } catch (e) { showToast(e.message); } }
  });
}

function openContactSheet(existing = null) {
  openContactModal($('contact-modal'), {
    existing, showToast,
    onSave: card => {
      const next = { ...state.store, characters: [...state.store.characters] }, idx = next.characters.findIndex(c => c.id === card.id);
      if (idx >= 0) next.characters[idx] = card; else next.characters.unshift(card);
      const conv = ensurePrivateConversation(next, card);
      if (conv) { conv.title = card.name; conv.avatar = card.avatar; next.activeConversationId = conv.id; }
      state.store = saveAppStore(next); toggleDrawer(false); renderAll();
    }
  });
}

function bindEvents() {
  $('btn-open-drawer').onclick = () => toggleDrawer(true);
  $('drawer-backdrop').onclick = () => toggleDrawer(false);
  $('btn-new-contact').onclick = () => openContactSheet(null);
  $('btn-edit-contact').onclick = () => openContactSheet(convChar(activeConv()));
  $('btn-threads').onclick = openThreadsSheet;
  $('btn-inspector').onclick = () => openInspectorModal($('inspector-modal'), { showToast });
  $('btn-regex').onclick = () => openRegexModal($('regex-modal'), { onUpdated: renderAll, showToast });
  const openSet = () => openSettingsModal($('settings-modal'), { onUpdated: renderAll, showToast, onOpenRegex: () => openRegexModal($('regex-modal'), { onUpdated: renderAll, showToast }), onOpenInspector: () => openInspectorModal($('inspector-modal'), { showToast }) });
  $('btn-open-settings').onclick = openSet;
  $('btn-sidebar-settings').onclick = () => { toggleDrawer(false); openSet(); };
  $('conv-search').oninput = e => { state.searchQuery = e.target.value; renderConversationList(); };
  $('pill-thinking').onclick = () => { const cur = getSettings().reasoningEffort || 'disabled'; saveSettings({ reasoningEffort: THINKING_LEVELS[(THINKING_LEVELS.indexOf(cur) + 1) % THINKING_LEVELS.length] }); renderHeaderAndToolbar(); };
  $('pill-depth0').onclick = () => { if (activeConv()?.mode === 'assistant') return showToast('当前为纯净办公模式，已自动跳过 Depth 0 预设'); const r = cycleDepth0Slot(); if (r.notice) showToast(r.notice); renderHeaderAndToolbar(); };
  $('pill-mode').onclick = () => {
    const conv = activeConv(); if (!conv || conv.type !== 'private') return;
    const nextMode = conv.mode === 'assistant' ? 'companion' : 'assistant';
    state.store = saveAppStore({ ...state.store, conversations: state.store.conversations.map(c => (c.id === conv.id ? { ...c, mode: nextMode } : c)) });
    showToast(nextMode === 'assistant' ? '已切换至纯净办公模式（跳过 Depth 0、伴侣正则与伴侣记忆）' : '已切换至伴侣模式'); renderAll();
  };
  $('pill-continue').onclick = () => void handleContinueLast('');
  $('btn-attach').onclick = () => $('file-picker').click();
  $('file-picker').onchange = async e => {
    for (const f of Array.from(e.target.files || [])) {
      if (state.pendingAttachments.length >= 8) break;
      if (f.type.startsWith('image/')) { const s = await saveBlobAsMedia(f, { name: f.name, mime: f.type, category: 'attachment' }); state.pendingAttachments.push({ id: s.id, type: 'image', name: f.name, dataRef: s.dataRef, mime: f.type, size: f.size, previewUrl: s.dataUrl }); }
      else if (/\.(txt|md|markdown|json)$/i.test(f.name)) { state.pendingAttachments.push({ id: createId('att'), type: 'file', name: f.name, mime: f.type || 'text/plain', size: f.size, textContent: (await f.text()).slice(0, 60_000) }); }
      else showToast(`暂不支持 ${f.name}（支持图片与 .txt/.md/.json）`);
    }
    e.target.value = ''; renderAttachments();
  };
  const input = $('composer-input');
  input.oninput = () => { input.style.height = 'auto'; input.style.height = `${Math.min(132, input.scrollHeight)}px`; };
  input.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.innerWidth >= 860) { e.preventDefault(); void sendCurrentInput(); } };
  $('composer-form').onsubmit = e => { e.preventDefault(); void sendCurrentInput(); };
  bindMessageListEvents($('message-list'), {
    onCopyCode: async (code, btn) => { try { await navigator.clipboard.writeText(code); btn.textContent = '已复制'; setTimeout(() => { btn.textContent = '复制'; }, 1400); } catch { showToast('复制失败'); } },
    onSwipe: handleSwipe,
    onAction: handleMessageAction
  });
  const syncVvh = () => document.documentElement.style.setProperty('--vvh', `${Math.round(window.visualViewport?.height || window.innerHeight)}px`);
  syncVvh(); window.visualViewport?.addEventListener('resize', syncVvh); window.visualViewport?.addEventListener('scroll', syncVvh); window.addEventListener('resize', syncVvh);
}

export async function initApp() {
  await applyTheme();
  await initNativeSync({ onStoreChanged: next => { state.store = next; renderAll(); }, onOpenThreads: openThreadsSheet, onSuspend: () => state.abortCtrl?.abort() });
  state.store = loadAppStore();
  if (!state.store.conversations.length) {
    const starter = normalizeCharacterRecord({ id: 'qiban_assistant_default', name: '栖伴助手', prompt: '你是温柔细致、自然真诚的伙伴，也擅长高效解答日常与编程问题。' });
    state.store.characters.push(starter);
    const conv = ensurePrivateConversation(state.store, starter);
    state.store.activeConversationId = conv.id;
    state.store = saveAppStore(state.store);
  }
  bindEvents(); renderAll();
}
