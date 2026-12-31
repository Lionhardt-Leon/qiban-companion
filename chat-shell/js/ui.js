/* Kelivo minimalist mobile-first UI coordinator (Phase 4.5: Contacts tab, 44px header, More 9-grid, auto-summary). */

import { appendMessage, createId, ensurePrivateConversation, getConversationMessages, loadAppStore, now, onStoreUpdated, saveAppStore } from './storage.js';
import { ensureInitialStorePersonas } from './office_assistant_persona.js';
import { getDefaultChatProvider, getSettings, setProOnceArmed } from './settings.js';
import { completePrivateMessageReply, continuePrivateMessageReply } from './chat_engine.js';
import { preemptRoundtable, runRoundtableTurn, sendGroupPlayerMessage } from './roundtable_engine.js';
import { isGroupCallActiveFor, suspendGroupCall } from './group_call_service.js';
import { initNativeSync } from './native_sync.js';
import { stickerToAttachment } from './sticker_service.js';
import { createThread, deleteThread, renameThread, switchMessageSwipe } from './message_actions.js';
import { processSelectedFiles } from './pdf_service.js';
import { openOrCreateCharacterConversation } from './contacts_directory.js';
import { maybeRunAutoSummary, maybeRunPreSendLazySummary } from './auto_summary.js';
import { iconSvg, mountChromeIcons } from './ui_icons.js';
import { bindHeaderEvents, renderHeaderBar } from './ui_header.js';
import { bindComposerControls, hideProColdSwitchBar, renderComposerControls, setControlsPopoverOpen } from './ui_composer_controls.js';
import { createMoreDrawerOpener } from './ui_more_sheet.js';
import { applyTheme, openSettingsModal, toggleQuickTheme } from './ui_settings.js';
import { openSystemPromptsModal } from './ui_prompts.js';
import { bindMessageListEvents, renderMessageList, updateLiveMessageDelta } from './ui_messages.js';
import { renderAttachmentChips } from './ui_message_row.js';
import { createMessageActionHandler } from './ui_message_actions.js';
import { hydrateMedia, openContactModal, openThreadsModal, renderContactsDirectory, renderConversationList } from './ui_sessions.js';
import { openInspectorModal } from './ui_inspector.js';
import { openRegexModal } from './ui_regex.js';
import { openKbMemoryModal } from './ui_kb_memory.js';
import { openStickersModal } from './ui_stickers.js';
import { openGalStage, playGalExpression, refreshGalStage, reloadGalCatalog } from './ui_gal.js';
import { createAtMentionPicker, openGroupModal } from './ui_group.js';
import { openRoundtablePoolModal } from './ui_roundtable_pool.js';
import { openGroupCallOverlay } from './ui_group_call.js';
import { openGroupTtsModal } from './ui_group_tts.js';
import { openMcpModal } from './ui_mcp.js';
import { openWebDavModal } from './ui_webdav.js';
import { openSummaryModal } from './ui_summary.js';
import { openDiagnosticsModal } from './ui_diagnostics.js';
import { createRpgUiBridge } from './ui_rpg_drawer.js';
import { createChatStoreUiBridge } from './ui_chat_store.js';
import { interruptStreamingTts } from './tts_stream_service.js';
import { createAssistantUiBridge } from './ui_assistant_dock.js';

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
const toggleDrawer = open => {
  $('sidebar')?.classList.toggle('is-open', open);
  const bd = $('drawer-backdrop');
  if (bd) { bd.classList.toggle('is-open', open); bd.setAttribute('aria-hidden', String(!open)); }
};

function syncSidebarTabs() {
  for (const [id, tab] of [['tab-chats', 'chats'], ['tab-contacts', 'contacts'], ['tab-rpg', 'rpg']]) {
    const on = state.sidebarTab === tab;
    $(id)?.classList.toggle('is-active', on);
    $(id)?.setAttribute('aria-selected', String(on));
  }
}

function renderHeaderAndToolbar() {
  const conv = activeConv(), ch = convChar(conv), settings = getSettings(), provider = getDefaultChatProvider(settings);
  renderHeaderBar({ conv, character: ch, groupCount: groupMembers(conv).length, providerModel: provider?.model || '' });
  renderComposerControls({ conv, store: state.store, busy: state.busy });
  const sb = $('btn-send'); sb.innerHTML = iconSvg(state.busy ? 'stop' : 'send', 18); sb.classList.toggle('is-stop', state.busy);
}

const renderAttachments = () => {
  renderAttachmentChips($('attach-preview'), state.pendingAttachments.filter(a => !a?.officeMeta), id => {
    state.pendingAttachments = state.pendingAttachments.filter(x => x.id !== id);
    renderAttachments();
  });
  assistUi.syncOfficeInput();
};

function renderSidebar() {
  syncSidebarTabs();
  const drawerOpen = () => $('sidebar')?.classList.contains('is-open');
  const commitConvSwitch = nextStore => {
    interruptStreamingTts('explicit_stop');
    const animating = drawerOpen();
    toggleDrawer(false); mentionPicker?.hide(); assistUi.hideOfficePopovers(); setControlsPopoverOpen(false); hideProColdSwitchBar();
    chatStoreUi.commitConversationSwitch(nextStore, { animating });
    renderAll();
  };
  const selectConv = id => commitConvSwitch({ ...state.store, activeConversationId: id });
  if (state.sidebarTab === 'contacts') {
    renderContactsDirectory($('conv-list'), {
      store: state.store, searchQuery: state.searchQuery,
      onOpenCharacter: cid => { const r = openOrCreateCharacterConversation(state.store, cid); if (r.conversationId) commitConvSwitch(r.store); },
      onNewThread: cid => { const r = openOrCreateCharacterConversation(state.store, cid, { forceNew: true }); if (r.conversationId) { state.sidebarTab = 'chats'; commitConvSwitch(r.store); showToast('已新建对话线程'); } },
      onOpenGroup: selectConv
    });
    return;
  }
  if (state.sidebarTab === 'rpg') { rpgUi.renderDrawer($('conv-list'), { searchQuery: state.searchQuery, onSelectConv: selectConv }); return; }
  renderConversationList($('conv-list'), { store: state.store, searchQuery: state.searchQuery, convChar, onSelect: selectConv });
}

const renderAll = () => {
  renderSidebar(); renderHeaderAndToolbar();
  const conv = activeConv();
  const onForceKbVerify = t => { if (!state.busy) void dispatchUserMessage(t, []); };
  renderMessageList($('message-list'), { store: state.store, conv, character: convChar(conv), hydrateMedia, onOpenAssistTasks: assistUi.openTasks, onJumpSession: assistUi.openSessionById, onQuickAction: handleMessageAction, onForceKbVerify, showToast });
  rpgUi.renderHud(); renderAttachments(); refreshGalStage();
};

const onLiveDelta = (mid, delta) => updateLiveMessageDelta(mid, delta, $('message-list'));

async function dispatchUserMessage(text, atts = [], extraMeta = null) {
  interruptStreamingTts('user_barge_in');
  chatStoreUi.flushPendingDrawerSave();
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
      const ch = convChar(conv), preSum = await maybeRunPreSendLazySummary({ store: state.store, conversationId: conv.id, character: ch, inCall: isGroupCallActiveFor(conv.id), signal: state.abortCtrl.signal, onBeforeCompress: ev => { if (ev?.isColdIdleReturn) showToast('轻量整理前情中…'); } });
      if (preSum?.triggered && preSum.store) { state.store = preSum.store; hasPersistedUpdate = true; }
      const effConv = (state.store.conversations || []).find(c => c.id === conv.id) || conv, userMsg = { id: createId('msg'), role: 'user', speakerId: 'player', speakerName: window.QibanProfile?.userName || '你', text, attachments: atts, createdAt: now(), status: 'sent', meta: extraMeta || {} };
      state.store = saveAppStore(appendMessage(state.store, effConv.id, userMsg)); hasPersistedUpdate = true;
      const reply = await completePrivateMessageReply({ store: state.store, conversation: effConv, character: ch, userMessage: userMsg, text, signal: state.abortCtrl.signal, onStore: applyStore, onDelta: onLiveDelta });
      if (reply) completedPrivate = { convId: effConv.id, character: ch };
    }
  } catch (err) { showToast(err?.message || '发送失败'); }
  finally { setProOnceArmed(false); state.busy = false; state.abortCtrl = null; if (!hasPersistedUpdate) state.store = loadAppStore(); renderAll(); }
  if (completedPrivate) void maybeRunAutoSummary({ store: state.store, conversationId: completedPrivate.convId, character: completedPrivate.character, inCall: isGroupCallActiveFor(completedPrivate.convId), onCompressed: res => { if (res?.store) { state.store = res.store; renderAll(); showToast('已自动整理早期上下文'); } } });
}

async function sendCurrentInput() {
  if (state.busy) {
    interruptStreamingTts('explicit_stop');
    state.abortCtrl?.abort();
    if (activeConv()?.type === 'group') preemptRoundtable(activeConv().id);
    return;
  }
  mentionPicker?.hide(); assistUi.hideOfficePopovers();
  const input = $('composer-input'), rawText = input.value.trim();
  const dice = activeConv()?.mode === 'rpg' ? rpgUi.consumePendingDice(activeConv()?.id) : null;
  const text = dice ? (rawText ? `${dice.tag}\n${rawText}` : dice.tag) : rawText;
  const extraMeta = dice ? { qibanRpgDice: { fieldKey: dice.fieldKey, tierId: dice.tier, fallbackEnabled: dice.fallbackEnabled } } : null;
  const atts = state.pendingAttachments.map(({ previewUrl, ...rest }) => rest);
  if (!text && !atts.length && !(activeConv()?.type === 'group' && activeConv()?.groupSettings?.idleTalk)) return;
  input.value = ''; input.style.height = 'auto'; state.pendingAttachments = []; renderAttachments();
  await dispatchUserMessage(text, atts, extraMeta);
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
  state, activeConv, convChar, onLiveDelta, onContinue: handleContinueLast, onOpenSettings: () => openSet(), renderAll, showToast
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
const openPromptsSheet = () => openSystemPromptsModal($('prompts-modal'), { onUpdated: renderAll, showToast });
const openSet = () => openSettingsModal($('settings-modal'), { activeConversation: activeConv(), onUpdated: renderAll, showToast, onOpenPrompts: openPromptsSheet, onOpenRegex: openRegexSheet, onOpenInspector: openInspectorSheet, onOpenMcp: openMcpSheet, onOpenWebDav: openWebDavSheet, onOpenSummary: openSummarySheet, onOpenDiagnostics: openDiagSheet, onOpenAssistTasks: assistUi.openTasks, onOpenAssistMemory: assistUi.openMemory });
const openThreadsSheet = () => openThreadsModal($('threads-modal'), { getStore: () => state.store, getActiveConv: activeConv, showToast, onOpenSummary: openSummarySheet, onStore: s => { state.store = s; renderAll(); }, onSelect: id => { state.store = saveAppStore({ ...state.store, activeConversationId: id }); chatStoreUi.onConversationActivated(id); renderAll(); }, onNew: () => { const c = activeConv(); if (c) { state.store = saveAppStore(createThread(state.store, c)); renderAll(); } }, onRename: (id, t) => { try { state.store = saveAppStore(renameThread(state.store, id, t)); renderAll(); } catch (e) { showToast(e.message); } }, onDelete: id => { try { state.store = saveAppStore(deleteThread(state.store, id)); showToast('已删除对话线程'); renderAll(); } catch (e) { showToast(e.message); } } });
const openKbSheet = (tab = 'kb') => openKbMemoryModal($('kb-memory-modal'), { initialTab: tab, showToast, getStore: () => state.store, getActiveConv: activeConv, onStore: s => { state.store = s; renderAll(); }, getCharacter: () => convChar(activeConv()), getMessages: () => { const c = activeConv(); return c ? getConversationMessages(state.store, c.id) : []; } });
const startNewThread = () => {
  const c = activeConv(); if (!c) return showToast('请先选择一个角色会话');
  state.store = saveAppStore(createThread(state.store, c)); renderAll(); showToast('已开启新对话（原记录保留在多会话列表）');
};
const openStickersSheet = () => openStickersModal($('stickers-modal'), { showToast, getCharacter: () => convChar(activeConv()), onSendSticker: s => { if (!state.busy) void dispatchUserMessage('', [stickerToAttachment(s)]); } });
const openGal = () => openGalStage($('gal-overlay'), { getState: () => { const c = activeConv(); return { store: state.store, conversation: c, character: convChar(c) }; }, isBusy: () => state.busy, showToast, hydrateMedia, sendText: t => dispatchUserMessage(t, []) });
const openContactSheet = (existing = null) => openContactModal($('contact-modal'), {
  existing, showToast,
  onSave: card => {
    const next = { ...state.store, characters: [...state.store.characters] }, idx = next.characters.findIndex(c => c.id === card.id);
    if (idx >= 0) next.characters[idx] = card; else next.characters.unshift(card);
    const conv = ensurePrivateConversation(next, card, { syncMode: true });
    if (conv) { conv.title = card.name; conv.avatar = card.avatar; next.activeConversationId = conv.id; }
    state.store = saveAppStore(next); toggleDrawer(false); renderAll();
  }
});
const rpgUi = createRpgUiBridge({ getStore: () => state.store, setStore: s => { state.store = s; }, activeConv, convChar, getModal: () => $('rpg-modal'), getHudBar: () => $('rpg-hud-bar'), isBusy: () => state.busy, sendText: t => dispatchUserMessage(t, []), toggleDrawer, renderAll, showToast });
const chatStoreUi = createChatStoreUiBridge({
  getStore: () => state.store, setStore: s => { state.store = s; }, getListEl: () => $('message-list'),
  activeConv, convChar, hydrateMedia, renderAll, showToast
});
const assistUi = createAssistantUiBridge({
  getStore: () => state.store, activeConv, getTasksModal: () => $('assistant-tasks-modal'), getMemoryModal: () => $('assistant-memory-modal'),
  attachmentState: state, onAttachmentsChanged: renderAttachments, sendText: t => dispatchUserMessage(t, []), isBusy: () => state.busy,
  commitSwitch: (next, opts) => chatStoreUi.commitConversationSwitch(next, opts), renderHeaderAndToolbar, renderAll, showToast
});
export const openAssistantSessionById = sid => assistUi.openSessionById(sid);
export const openAssistantHome = () => assistUi.openAssistantHome();
const openMoreDrawer = () => createMoreDrawerOpener({
  moreModal: $('more-modal'), kbModal: $('kb-memory-modal'), getStore: () => state.store, getActiveConv: activeConv,
  getCharacter: () => convChar(activeConv()), onStore: s => { state.store = s; renderAll(); }, showToast,
  openKb: openKbSheet, openGal, openThreads: openThreadsSheet, onNewThread: startNewThread, openSummary: openSummarySheet,
  openRegex: openRegexSheet, openStickers: openStickersSheet, openMcp: openMcpSheet, openInspector: openInspectorSheet,
  openWebDav: openWebDavSheet, openSettings: openSet, openGroupCall, openGroupPool: openPoolSheet,
  openGroupTts: openGroupTtsSheet, openGroupSheet, openContactSheet, ...assistUi.moreActions, ...rpgUi.moreActions
})();

function bindEvents() {
  mountChromeIcons();
  bindHeaderEvents({ onOpenDrawer: () => toggleDrawer(true), onGroupVoice: () => openGroupCall('voice'), onOpenMore: openMoreDrawer, ...assistUi.headerActions, showToast });
  $('drawer-backdrop').onclick = () => toggleDrawer(false);
  $('tab-chats').onclick = () => { state.sidebarTab = 'chats'; renderSidebar(); };
  $('tab-contacts').onclick = () => { state.sidebarTab = 'contacts'; renderSidebar(); };
  $('tab-rpg').onclick = () => { state.sidebarTab = 'rpg'; renderSidebar(); };
  $('btn-new-group').onclick = () => openGroupSheet(null); $('btn-new-contact').onclick = () => openContactSheet(null);
  $('btn-stickers').onclick = openStickersSheet;
  $('btn-sidebar-settings').onclick = () => { toggleDrawer(false); openSet(); };
  $('btn-sidebar-theme').onclick = () => toggleQuickTheme(showToast);
  $('conv-search').oninput = e => { state.searchQuery = e.target.value; renderSidebar(); };
  bindComposerControls({
    getStore: () => state.store, setStore: next => { state.store = next; }, getActiveConv: activeConv,
    onToolbarRefresh: renderHeaderAndToolbar, onFullRefresh: renderAll,
    onOpenSettings: openSet, onOpenMcp: openMcpSheet, onContinue: handleContinueLast, showToast
  });
  $('btn-attach').onclick = () => $('file-picker').click();
  $('file-picker').onchange = async e => {
    const canvasFactory = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
    const added = await processSelectedFiles(e.target.files, { currentCount: state.pendingAttachments.length, canvasFactory, onNotice: showToast });
    if (added.length) state.pendingAttachments.push(...added);
    e.target.value = ''; renderAttachments();
  };
  const input = $('composer-input');
  mentionPicker = createAtMentionPicker({ popoverEl: $('mention-popover'), inputEl: input, getGroupMembers: () => groupMembers(activeConv()) });
  assistUi.bindOfficeInput(input);
  input.oninput = () => { input.style.height = 'auto'; input.style.height = `${Math.min(132, input.scrollHeight)}px`; };
  input.onkeydown = e => { if (mentionPicker.handleKeyDown(e) || assistUi.handleComposerKeyDown(e)) return; if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.innerWidth >= 860) { e.preventDefault(); void sendCurrentInput(); } };
  $('composer-form').onsubmit = e => { e.preventDefault(); void sendCurrentInput(); };
  bindMessageListEvents($('message-list'), {
    onCopyCode: async (code, btn) => { try { await navigator.clipboard.writeText(code); btn.textContent = '已复制'; setTimeout(() => { btn.textContent = '复制'; }, 1400); } catch { showToast('复制失败'); } },
    onSwipe: (mid, delta) => { const c = activeConv(); if (!c || state.busy) return; state.store = saveAppStore(switchMessageSwipe(state.store, c.id, mid, delta, { relative: true })); renderAll(); },
    onAction: handleMessageAction, onOpenSummary: openSummarySheet,
    onLoadEarlier: cid => chatStoreUi.onLoadEarlier(cid)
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
    onSuspend: () => { chatStoreUi.flushPendingDrawerSave(); state.abortCtrl?.abort(); suspendGroupCall(); assistUi.stopOfficeVoice(); }
  });
  state.store = ensureInitialStorePersonas(loadAppStore());
  bindEvents(); await applyTheme(); chatStoreUi.onConversationActivated(state.store.activeConversationId); renderAll();
  onStoreUpdated(next => { state.store = next; });
}
