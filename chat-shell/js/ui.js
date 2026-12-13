/* Kelivo minimalist mobile-first UI coordinator (Phase 4.5: Contacts tab, 44px header, More 9-grid, auto-summary). */

import { cycleDepth0Slot, loadDepth0Config } from '../adapter/kv-cache.js';
import { appendMessage, createId, ensurePrivateConversation, getConversationMessages, loadAppStore, normalizeCharacterRecord, now, onStoreUpdated, saveAppStore } from './storage.js';
import { flushNativeSettings, getDefaultChatProvider, getProOverrideConfig, getSettings, isProOnceArmed, isProOverrideConfigured, resolveEffectiveChatSettings, saveSettings, setProOnceArmed } from './settings.js';
import { THINKING_LABELS, getThinkingLevelsForProvider, normalizeEffortForProvider } from './llm_request.js';
import { completePrivateMessageReply, continuePrivateMessageReply } from './chat_engine.js';
import { preemptRoundtable, runRoundtableTurn, sendGroupPlayerMessage } from './roundtable_engine.js';
import { isGroupCallActiveFor, suspendGroupCall } from './group_call_service.js';
import { initNativeSync } from './native_sync.js';
import { stickerToAttachment } from './sticker_service.js';
import { canStartNativeCall } from './gal_service.js';
import { createThread, deleteThread, renameThread, switchMessageSwipe } from './message_actions.js';
import { processSelectedFiles } from './pdf_service.js';
import { loadMcpConfig, shouldEnableMcpForConversation } from './mcp_client.js';
import { openOrCreateCharacterConversation } from './contacts_directory.js';
import { maybeRunAutoSummary } from './auto_summary.js';
import { iconSvg, mountChromeIcons } from './ui_icons.js';
import { openMoreSheet } from './ui_more_sheet.js';
import { applyTheme, openSettingsModal } from './ui_settings.js';
import { bindMessageListEvents, renderMessageList, updateLiveMessageDelta } from './ui_messages.js';
import { renderAttachmentChips } from './ui_message_row.js';
import { createMessageActionHandler } from './ui_message_actions.js';
import { hydrateMedia, openContactModal, openThreadsModal, renderContactsDirectory, renderConversationList, setAvatar } from './ui_sessions.js';
import { openInspectorModal } from './ui_inspector.js';
import { openRegexModal } from './ui_regex.js';
import { openKbMemoryModal } from './ui_kb_memory.js';
import { openStickersModal } from './ui_stickers.js';
import { openGalStage, playGalExpression, refreshGalStage, reloadGalCatalog } from './ui_gal.js';
import { createAtMentionPicker, openGroupModal } from './ui_group.js';
import { getGroupPoolChannelCount, openRoundtablePoolModal } from './ui_roundtable_pool.js';
import { openGroupCallOverlay } from './ui_group_call.js';
import { openGroupTtsModal } from './ui_group_tts.js';
import { openMcpModal } from './ui_mcp.js';
import { openWebDavModal } from './ui_webdav.js';
import { openSummaryModal } from './ui_summary.js';
import { openDiagnosticsModal } from './ui_diagnostics.js';

const state = { store: null, sidebarTab: 'chats', searchQuery: '', pendingAttachments: [], busy: false, abortCtrl: null };
let mentionPicker = null;
const $ = id => document.getElementById(id);

function showToast(msg) {
  const box = $('toast-box'); if (!box) return;
  box.textContent = String(msg || ''); box.hidden = false;
  clearTimeout(box._t); box._t = setTimeout(() => { box.hidden = true; }, 3200);
}

const activeConv = () => (state.store?.conversations || []).find(c => c.id === state.store?.activeConversationId) || null;
const convChar = c => (c?.type === 'private' ? (state.store?.characters || []).find(x => x.id === c.memberIds?.[0]) || null : null);
const groupMembers = c => (c?.type === 'group' ? (c.memberIds || []).map(id => (state.store?.characters || []).find(x => x.id === id)).filter(Boolean) : []);
const toggleDrawer = open => { $('sidebar')?.classList.toggle('is-open', open); const bd = $('drawer-backdrop'); if (bd) bd.hidden = !open; };
const setHidden = (id, hide) => { const el = $(id); if (el) el.hidden = hide; };

function syncSidebarTabs() {
  const isContacts = state.sidebarTab === 'contacts';
  $('tab-chats')?.classList.toggle('is-active', !isContacts);
  $('tab-contacts')?.classList.toggle('is-active', isContacts);
  $('tab-chats')?.setAttribute('aria-selected', String(!isContacts));
  $('tab-contacts')?.setAttribute('aria-selected', String(isContacts));
}

function renderHeaderAndToolbar() {
  const conv = activeConv(), ch = convChar(conv), settings = getSettings(), provider = getDefaultChatProvider(settings);
  const title = ch?.name || conv?.title || '栖伴通讯', isPriv = conv?.type === 'private', isGroup = conv?.type === 'group', isAssist = conv?.mode === 'assistant';
  $('header-title').textContent = title;
  $('header-mode-badge').textContent = isGroup ? '圆桌' : (isAssist ? '办公' : '伴侣');
  $('header-subtitle').textContent = isGroup ? `${groupMembers(conv).length} 位成员` : (provider?.model || '');
  setAvatar($('header-avatar'), ch?.avatar || conv?.avatar, title);

  // Max 3 header action icons: private (Call, 2D Gal, More) / group (Group Voice, Group Settings, More)
  setHidden('btn-call', !isPriv || !canStartNativeCall());
  setHidden('btn-gal', !isPriv || isAssist);
  setHidden('btn-group-voice', !isGroup);
  setHidden('btn-edit-contact', !isGroup);
  setHidden('btn-stickers', !isPriv || isAssist);

  const effort = normalizeEffortForProvider(provider, settings.reasoningEffort || 'disabled');
  const tb = $('pill-thinking'); tb.textContent = `思考: ${THINKING_LABELS[effort] || '关闭'}`; tb.classList.toggle('is-active', effort !== 'disabled');
  const d0 = loadDepth0Config(), slot = d0.slots.find(s => s.id === d0.activeSlot && String(s.content || '').trim());
  const db = $('pill-depth0'); db.textContent = isAssist ? '特写: 办公跳过' : (slot ? `特写: ${slot.name}` : '特写: 关');
  db.classList.toggle('is-active', !isAssist && Boolean(slot)); db.classList.toggle('is-muted', isAssist);

  const proOn = isProOnceArmed(), proCfg = getProOverrideConfig(), proReady = isProOverrideConfigured(proCfg, settings);
  const proRes = proReady ? resolveEffectiveChatSettings(settings, { proOnce: true, proConfig: proCfg }) : null;
  const pb = $('pill-pro');
  if (pb) { pb.textContent = proOn && proRes?.proLabel ? `本轮 Pro: ${proRes.proLabel}` : (proOn ? '本轮 Pro: 开' : '本轮 Pro: 关'); pb.classList.toggle('is-active', proOn); pb.classList.toggle('is-muted', !proOn && !proReady); }
  const mb = $('pill-mode'); mb.hidden = isGroup; mb.textContent = isAssist ? '办公模式' : '伴侣模式'; mb.classList.toggle('is-active', isAssist);
  const mcpCfg = loadMcpConfig(), mcpOn = isPriv && shouldEnableMcpForConversation(conv, mcpCfg), mcpBtn = $('pill-mcp');
  if (mcpBtn) { mcpBtn.hidden = !isPriv; mcpBtn.textContent = mcpOn ? 'MCP: 开' : 'MCP: 关'; mcpBtn.classList.toggle('is-active', mcpOn); mcpBtn.classList.toggle('is-muted', !mcpCfg.enabled); }
  const lastMsg = conv ? getConversationMessages(state.store, conv.id).at(-1) : null;
  const canContinue = Boolean(isPriv && !state.busy && lastMsg?.role === 'assistant' && lastMsg.status !== 'typing');
  const cb = $('pill-continue'); if (cb) { cb.disabled = !canContinue; cb.classList.toggle('is-muted', !canContinue); }
  const sb = $('btn-send'); sb.innerHTML = iconSvg(state.busy ? 'stop' : 'send', 18); sb.classList.toggle('is-stop', state.busy);
}

const renderAttachments = () => renderAttachmentChips($('attach-preview'), state.pendingAttachments, id => {
  state.pendingAttachments = state.pendingAttachments.filter(x => x.id !== id);
  renderAttachments();
});

function renderSidebar() {
  syncSidebarTabs();
  const selectConv = id => { state.store = saveAppStore({ ...state.store, activeConversationId: id }); toggleDrawer(false); mentionPicker?.hide(); renderAll(); };
  if (state.sidebarTab === 'contacts') {
    renderContactsDirectory($('conv-list'), {
      store: state.store, searchQuery: state.searchQuery,
      onOpenCharacter: cid => { const r = openOrCreateCharacterConversation(state.store, cid); if (r.conversationId) { state.store = saveAppStore(r.store); toggleDrawer(false); mentionPicker?.hide(); renderAll(); } },
      onNewThread: cid => { const r = openOrCreateCharacterConversation(state.store, cid, { forceNew: true }); if (r.conversationId) { state.store = saveAppStore(r.store); state.sidebarTab = 'chats'; toggleDrawer(false); mentionPicker?.hide(); renderAll(); showToast('已新建对话线程'); } },
      onOpenGroup: selectConv
    });
    return;
  }
  renderConversationList($('conv-list'), { store: state.store, searchQuery: state.searchQuery, convChar, onSelect: selectConv });
}

const renderAll = () => {
  renderSidebar(); renderHeaderAndToolbar();
  const conv = activeConv();
  renderMessageList($('message-list'), { store: state.store, conv, character: convChar(conv), hydrateMedia });
  renderAttachments(); refreshGalStage();
};

const onLiveDelta = (mid, delta) => updateLiveMessageDelta(mid, delta, $('message-list'));

async function dispatchUserMessage(text, atts = []) {
  const conv = activeConv();
  if (!conv) return showToast('请先新建或选择一个角色会话');
  if (!text && !atts.length && !(conv.type === 'group' && conv.groupSettings?.idleTalk)) return;
  state.busy = true; state.abortCtrl = new AbortController();
  let completedPrivate = null, hasPersistedUpdate = false;
  const applyStore = (next, meta) => {
    state.store = next;
    if (meta?.phase === 'final') { hasPersistedUpdate = true; return; }
    hasPersistedUpdate = meta?.phase === 'turn';
    renderAll();
  };
  try {
    if (conv.type === 'group') {
      let sent = { store: state.store, message: null };
      if (text || atts.length) sent = await sendGroupPlayerMessage({ store: state.store, conversation: conv, text, attachments: atts, onStore: next => { state.store = next; hasPersistedUpdate = true; } });
      else renderHeaderAndToolbar();
      const after = await runRoundtableTurn({ store: sent.store, conversation: conv, characters: sent.store.characters, triggerText: text, triggerAttachments: atts, triggerMessageId: sent.message?.id || '', signal: state.abortCtrl.signal, onStore: applyStore, onDelta: onLiveDelta });
      if (after) { state.store = after; hasPersistedUpdate = true; }
    } else {
      const ch = convChar(conv), userMsg = { id: createId('msg'), role: 'user', speakerId: 'player', speakerName: window.QibanProfile?.userName || '你', text, attachments: atts, createdAt: now(), status: 'sent', meta: {} };
      state.store = saveAppStore(appendMessage(state.store, conv.id, userMsg)); hasPersistedUpdate = true;
      const reply = await completePrivateMessageReply({ store: state.store, conversation: conv, character: ch, userMessage: userMsg, text, signal: state.abortCtrl.signal, onStore: applyStore, onDelta: onLiveDelta });
      if (reply) completedPrivate = { convId: conv.id, character: ch };
    }
  } catch (err) { showToast(err?.message || '发送失败'); }
  finally { setProOnceArmed(false); state.busy = false; state.abortCtrl = null; if (!hasPersistedUpdate) state.store = loadAppStore(); renderAll(); }
  if (completedPrivate) void maybeRunAutoSummary({ store: state.store, conversationId: completedPrivate.convId, character: completedPrivate.character, inCall: isGroupCallActiveFor(completedPrivate.convId), onCompressed: res => { if (res?.store) { state.store = res.store; renderAll(); showToast('已自动整理早期上下文'); } } });
}

async function sendCurrentInput() {
  if (state.busy) { state.abortCtrl?.abort(); if (activeConv()?.type === 'group') preemptRoundtable(activeConv().id); return; }
  mentionPicker?.hide();
  const input = $('composer-input'), text = input.value.trim();
  const atts = state.pendingAttachments.map(({ previewUrl, ...rest }) => rest);
  if (!text && !atts.length && !(activeConv()?.type === 'group' && activeConv()?.groupSettings?.idleTalk)) return;
  input.value = ''; input.style.height = 'auto'; state.pendingAttachments = []; renderAttachments();
  await dispatchUserMessage(text, atts);
}

async function handleContinueLast(mid = '') {
  if (state.busy) return showToast('请等待当前生成完成');
  const conv = activeConv(); if (!conv || conv.type !== 'private') return;
  state.busy = true; state.abortCtrl = new AbortController(); renderHeaderAndToolbar();
  let updated = false;
  try {
    await continuePrivateMessageReply({ store: state.store, conversation: conv, character: convChar(conv), messageId: mid, signal: state.abortCtrl.signal, onStore: next => { state.store = next; updated = true; }, onDelta: onLiveDelta });
  } catch (err) { showToast(err?.message || '续写失败'); }
  finally { setProOnceArmed(false); state.busy = false; state.abortCtrl = null; if (!updated) state.store = loadAppStore(); renderAll(); }
}

const handleMessageAction = createMessageActionHandler({
  state, activeConv, convChar, onLiveDelta, onContinue: handleContinueLast, renderAll, showToast
});

const openPoolSheet = () => openRoundtablePoolModal($('pool-modal'), { getStore: () => state.store, getActiveConv: activeConv, onUpdated: renderHeaderAndToolbar, showToast });
const openGroupTtsSheet = () => void openGroupTtsModal($('group-tts-modal'), { getStore: () => state.store, getActiveConv: activeConv, showToast });
const openGroupCall = (mode = 'voice') => void openGroupCallOverlay($('group-call-overlay'), { mode, getStore: () => state.store, getActiveConv: activeConv, onStore: next => { state.store = next; renderAll(); }, onOpenPool: openPoolSheet, onOpenTts: openGroupTtsSheet, showToast });
const openGroupSheet = (existing = null) => openGroupModal($('group-modal'), { store: state.store, existing, showToast, onOpenPool: openPoolSheet, onOpenTts: openGroupTtsSheet, onSave: next => { state.store = saveAppStore(next); toggleDrawer(false); renderAll(); }, onDelete: next => { state.store = saveAppStore(next); showToast('已删除群聊'); renderAll(); } });
const openMcpSheet = () => openMcpModal($('mcp-modal'), { onUpdated: renderHeaderAndToolbar, showToast });
const openWebDavSheet = () => openWebDavModal($('webdav-modal'), { showToast, onUpdated: renderHeaderAndToolbar, onRestored: () => { state.store = loadAppStore(); void applyTheme(); renderAll(); } });
const openSummarySheet = () => openSummaryModal($('summary-modal'), { getStore: () => state.store, getActiveConv: activeConv, getCharacter: () => convChar(activeConv()), onStore: next => { state.store = next; renderAll(); }, showToast });
const openRegexSheet = () => openRegexModal($('regex-modal'), { onUpdated: renderAll, showToast });
const openInspectorSheet = () => openInspectorModal($('inspector-modal'), { showToast });
const openDiagSheet = () => openDiagnosticsModal($('diag-modal'), { getStore: () => state.store, getActiveConv: activeConv, getCharacter: () => convChar(activeConv()), showToast });
const openSet = () => openSettingsModal($('settings-modal'), { onUpdated: renderAll, showToast, onOpenRegex: openRegexSheet, onOpenInspector: openInspectorSheet, onOpenMcp: openMcpSheet, onOpenWebDav: openWebDavSheet, onOpenSummary: openSummarySheet, onOpenDiagnostics: openDiagSheet });
const openThreadsSheet = () => openThreadsModal($('threads-modal'), { getStore: () => state.store, getActiveConv: activeConv, showToast, onOpenSummary: openSummarySheet, onStore: s => { state.store = s; renderAll(); }, onSelect: id => { state.store = saveAppStore({ ...state.store, activeConversationId: id }); renderAll(); }, onNew: () => { const c = activeConv(); if (c) { state.store = saveAppStore(createThread(state.store, c)); renderAll(); } }, onRename: (id, t) => { try { state.store = saveAppStore(renameThread(state.store, id, t)); renderAll(); } catch (e) { showToast(e.message); } }, onDelete: id => { try { state.store = saveAppStore(deleteThread(state.store, id)); showToast('已删除对话线程'); renderAll(); } catch (e) { showToast(e.message); } } });
const openKbSheet = (tab = 'kb') => openKbMemoryModal($('kb-memory-modal'), { initialTab: tab, showToast, getStore: () => state.store, getActiveConv: activeConv, onStore: s => { state.store = s; renderAll(); }, getCharacter: () => convChar(activeConv()), getMessages: () => { const c = activeConv(); return c ? getConversationMessages(state.store, c.id) : []; } });
const openStickersSheet = () => openStickersModal($('stickers-modal'), { showToast, getCharacter: () => convChar(activeConv()), onSendSticker: s => { if (!state.busy) void dispatchUserMessage('', [stickerToAttachment(s)]); } });
const openGal = () => openGalStage($('gal-overlay'), { getState: () => { const c = activeConv(); return { store: state.store, conversation: c, character: convChar(c) }; }, isBusy: () => state.busy, showToast, hydrateMedia, sendText: t => dispatchUserMessage(t, []) });
const openContactSheet = (existing = null) => openContactModal($('contact-modal'), {
  existing, showToast,
  onSave: card => {
    const next = { ...state.store, characters: [...state.store.characters] }, idx = next.characters.findIndex(c => c.id === card.id);
    if (idx >= 0) next.characters[idx] = card; else next.characters.unshift(card);
    const conv = ensurePrivateConversation(next, card);
    if (conv) { conv.title = card.name; conv.avatar = card.avatar; next.activeConversationId = conv.id; }
    state.store = saveAppStore(next); toggleDrawer(false); renderAll();
  }
});
const openMoreDrawer = () => {
  const c = activeConv();
  openMoreSheet($('more-modal'), {
    conv: c, character: convChar(c), hasSummary: Boolean(c?.qibanContextSummary?.trim()),
    mcpActive: Boolean(c?.type === 'private' && shouldEnableMcpForConversation(c, loadMcpConfig())),
    poolChannels: getGroupPoolChannelCount(),
    actions: {
      inspector: openInspectorSheet, kb: () => openKbSheet('kb'), memory: () => openKbSheet('memory'),
      stickers: openStickersSheet, threads: openThreadsSheet, regex: openRegexSheet, summary: openSummarySheet,
      mcp: openMcpSheet, webdav: openWebDavSheet, settings: openSet,
      groupVideo: () => openGroupCall('video'), groupPool: openPoolSheet, groupTts: openGroupTtsSheet,
      editContact: () => { if (c?.type === 'group') openGroupSheet(c); else openContactSheet(convChar(c)); }
    }
  });
};

function bindEvents() {
  mountChromeIcons();
  $('btn-open-drawer').onclick = () => toggleDrawer(true); $('drawer-backdrop').onclick = () => toggleDrawer(false);
  $('tab-chats').onclick = () => { state.sidebarTab = 'chats'; renderSidebar(); };
  $('tab-contacts').onclick = () => { state.sidebarTab = 'contacts'; renderSidebar(); };
  $('btn-new-group').onclick = () => openGroupSheet(null); $('btn-new-contact').onclick = () => openContactSheet(null);
  $('btn-edit-contact').onclick = () => { const c = activeConv(); if (c?.type === 'group') openGroupSheet(c); else openContactSheet(convChar(c)); };
  $('btn-group-voice').onclick = () => openGroupCall('voice'); $('btn-gal').onclick = () => void openGal();
  $('btn-call').onclick = () => void window.QibanNative?.startCall?.({ mode: 'full' }).catch(e => showToast(e?.message || '无法发起语音通话'));
  $('btn-more').onclick = openMoreDrawer; $('btn-stickers').onclick = openStickersSheet;
  $('btn-sidebar-settings').onclick = () => { toggleDrawer(false); openSet(); };
  $('conv-search').oninput = e => { state.searchQuery = e.target.value; renderSidebar(); };
  $('pill-thinking').onclick = () => { const s = getSettings(), p = getDefaultChatProvider(s), levels = getThinkingLevelsForProvider(p), cur = normalizeEffortForProvider(p, s.reasoningEffort || 'disabled'); saveSettings({ reasoningEffort: levels[(levels.indexOf(cur) + 1) % levels.length] }); flushNativeSettings(); renderHeaderAndToolbar(); };
  $('pill-depth0').onclick = () => { if (activeConv()?.mode === 'assistant') return showToast('当前为纯净办公模式，已自动跳过 Depth 0 预设'); const r = cycleDepth0Slot(); if (r.notice) showToast(r.notice); renderHeaderAndToolbar(); };
  $('pill-pro').onclick = () => {
    if (isProOnceArmed()) { setProOnceArmed(false); renderHeaderAndToolbar(); return; }
    if (!isProOverrideConfigured(getProOverrideConfig(), getSettings())) { showToast('请先在设置 → 模型区配置「单轮高配（Pro）覆盖模型」'); openSet(); return; }
    setProOnceArmed(true); renderHeaderAndToolbar(); showToast('已开启本轮 Pro 临时覆盖，发送下一条后自动复位');
  };
  $('pill-mode').onclick = () => {
    const conv = activeConv(); if (!conv || conv.type !== 'private') return;
    const nextMode = conv.mode === 'assistant' ? 'companion' : 'assistant';
    state.store = saveAppStore({ ...state.store, conversations: state.store.conversations.map(c => (c.id === conv.id ? { ...c, mode: nextMode } : c)) });
    showToast(nextMode === 'assistant' ? '已切换至纯净办公模式' : '已切换至伴侣模式'); renderAll();
  };
  $('pill-mcp').onclick = () => {
    const conv = activeConv(), cfg = loadMcpConfig(); if (!conv || conv.type !== 'private') return;
    if (!cfg.enabled || !cfg.servers.some(s => s.enabled)) { showToast('请先添加远程 MCP 服务并开启全局开关'); openMcpSheet(); return; }
    const nextOn = !shouldEnableMcpForConversation(conv, cfg);
    state.store = saveAppStore({ ...state.store, conversations: state.store.conversations.map(c => (c.id === conv.id ? { ...c, mcpEnabled: nextOn } : c)) });
    showToast(nextOn ? '已为本会话开启远程 MCP 工具' : '已为本会话关闭远程 MCP 工具'); renderHeaderAndToolbar();
  };
  $('pill-continue').onclick = () => void handleContinueLast('');
  $('btn-attach').onclick = () => $('file-picker').click();
  $('file-picker').onchange = async e => {
    const canvasFactory = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
    const added = await processSelectedFiles(e.target.files, { currentCount: state.pendingAttachments.length, canvasFactory, onNotice: showToast });
    if (added.length) state.pendingAttachments.push(...added);
    e.target.value = ''; renderAttachments();
  };
  const input = $('composer-input');
  mentionPicker = createAtMentionPicker({ popoverEl: $('mention-popover'), inputEl: input, getGroupMembers: () => groupMembers(activeConv()) });
  input.oninput = () => { input.style.height = 'auto'; input.style.height = `${Math.min(132, input.scrollHeight)}px`; };
  input.onkeydown = e => { if (mentionPicker.handleKeyDown(e)) return; if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.innerWidth >= 860) { e.preventDefault(); void sendCurrentInput(); } };
  $('composer-form').onsubmit = e => { e.preventDefault(); void sendCurrentInput(); };
  bindMessageListEvents($('message-list'), {
    onCopyCode: async (code, btn) => { try { await navigator.clipboard.writeText(code); btn.textContent = '已复制'; setTimeout(() => { btn.textContent = '复制'; }, 1400); } catch { showToast('复制失败'); } },
    onSwipe: (mid, delta) => { const c = activeConv(); if (!c || state.busy) return; state.store = saveAppStore(switchMessageSwipe(state.store, c.id, mid, delta, { relative: true })); renderAll(); },
    onAction: handleMessageAction, onOpenSummary: openSummarySheet
  });
  const syncVvh = () => document.documentElement.style.setProperty('--vvh', `${Math.round(window.visualViewport?.height || window.innerHeight)}px`);
  syncVvh(); window.visualViewport?.addEventListener('resize', syncVvh); window.visualViewport?.addEventListener('scroll', syncVvh); window.addEventListener('resize', syncVvh);
}

export async function initApp() {
  await applyTheme();
  await initNativeSync({
    onStoreChanged: next => { state.store = next; renderAll(); },
    onOpenThreads: openThreadsSheet, onOpenGal: openGal, onOpenSmartKB: () => openKbSheet('kb'), onOpenSmartMemory: () => openKbSheet('memory'),
    onOpenGroupPool: openPoolSheet, onOpenGroupCall: openGroupCall, onOpenGroupTts: openGroupTtsSheet,
    onPresentationChanged: reloadGalCatalog, onPlayGalExpression: playGalExpression,
    onSuspend: () => { state.abortCtrl?.abort(); suspendGroupCall(); }
  });
  state.store = loadAppStore();
  if (!state.store.conversations.length) {
    const starter = normalizeCharacterRecord({ id: 'qiban_assistant_default', name: '栖伴助手', prompt: '你是温柔细致、自然真诚的伙伴，也擅长高效解答日常与编程问题。' });
    state.store.characters.push(starter);
    const conv = ensurePrivateConversation(state.store, starter);
    state.store.activeConversationId = conv.id;
    state.store = saveAppStore(state.store);
  }
  bindEvents(); renderAll();
  onStoreUpdated(next => { state.store = next; });
}
