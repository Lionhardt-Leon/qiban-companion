/* Kelivo minimalist mobile-first UI coordinator (Phase 5: Office Suite, PDF, MCP, WebDAV & Context Summary). */

import { cycleDepth0Slot, dispatchAssistantActions, loadDepth0Config, stripAssistantTags } from '../adapter/kv-cache.js';
import { appendMessage, createId, ensurePrivateConversation, getConversationMessages, loadAppStore, normalizeCharacterRecord, now, saveAppStore } from './storage.js';
import { getDefaultChatProvider, getProOverrideConfig, getSettings, isProOnceArmed, isProOverrideConfigured, resolveEffectiveChatSettings, saveSettings, setProOnceArmed } from './settings.js';
import { THINKING_LABELS, THINKING_LEVELS } from './llm_request.js';
import { completePrivateMessageReply, continuePrivateMessageReply, requestCharacterReply } from './chat_engine.js';
import { preemptRoundtable, runRoundtableTurn, sendGroupPlayerMessage } from './roundtable_engine.js';
import { suspendGroupCall } from './group_call_service.js';
import { initNativeSync } from './native_sync.js';
import { applySpeechRegex } from './regex_engine.js';
import { applyCharacterStickerReply, stickerToAttachment } from './sticker_service.js';
import { canStartNativeCall, extractActiveGalExpression } from './gal_service.js';
import { commitRegenerateSwipe, createThread, deleteMessage, deleteThread, editMessageWithSwipe, forkConversationAt, prepareRegenerateSwipe, renameThread, rollbackRegenerateSwipe, switchMessageSwipe } from './message_actions.js';
import { formatAttachmentChipLabel, processSelectedFiles } from './pdf_service.js';
import { loadMcpConfig, shouldEnableMcpForConversation } from './mcp_client.js';
import { applyTheme, openSettingsModal } from './ui_settings.js';
import { bindMessageListEvents, renderMessageList, updateLiveMessageDelta } from './ui_messages.js';
import { hydrateMedia, openContactModal, openThreadsModal, renderConversationList, setAvatar } from './ui_sessions.js';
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

const state = { store: null, searchQuery: '', pendingAttachments: [], busy: false, abortCtrl: null };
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

function renderHeaderAndToolbar() {
  const conv = activeConv(), ch = convChar(conv), settings = getSettings(), provider = getDefaultChatProvider(settings);
  const title = ch?.name || conv?.title || '栖伴通讯', isPriv = conv?.type === 'private', isGroup = conv?.type === 'group', isAssist = conv?.mode === 'assistant';
  $('header-title').textContent = title;
  $('header-mode-badge').textContent = isGroup ? '圆桌' : (isAssist ? '办公' : '伴侣');
  $('header-subtitle').textContent = isGroup
    ? `${groupMembers(conv).length} 位成员 · ${getGroupPoolChannelCount()} 路并发${provider?.model ? ' · ' + provider.model : ''}`
    : (provider?.model ? `${provider.model}${conv?.qibanThreadTitle ? ' · ' + conv.qibanThreadTitle : ''}` : '点右上角 ⚙ 配置接口与模型');
  setAvatar($('header-avatar'), ch?.avatar || conv?.avatar, title);

  setHidden('btn-gal', !isPriv || isAssist); setHidden('btn-call', !isPriv || !canStartNativeCall());
  setHidden('btn-kb-mem', !isPriv); setHidden('btn-threads', !isPriv); setHidden('btn-summary', !isPriv); setHidden('btn-stickers', !isPriv || isAssist);
  setHidden('btn-group-voice', !isGroup); setHidden('btn-group-video', !isGroup); setHidden('btn-group-pool', !isGroup);
  $('btn-summary')?.classList.toggle('is-active', Boolean(isPriv && conv?.qibanContextSummary?.trim()));

  const effort = settings.reasoningEffort || 'disabled';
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
  const sb = $('btn-send'); sb.textContent = state.busy ? '■' : '↑'; sb.classList.toggle('is-stop', state.busy);
}

function renderAttachments() {
  const wrap = $('attach-preview'); wrap.innerHTML = ''; wrap.hidden = !state.pendingAttachments.length;
  for (const att of state.pendingAttachments) {
    const chip = document.createElement('div'); chip.className = 'attach-chip';
    if (att.type === 'image' && att.previewUrl) { const img = document.createElement('img'); img.src = att.previewUrl; chip.appendChild(img); }
    const sp = document.createElement('span'); sp.textContent = formatAttachmentChipLabel(att);
    const rm = document.createElement('button'); rm.type = 'button'; rm.textContent = '×'; rm.onclick = () => { state.pendingAttachments = state.pendingAttachments.filter(x => x.id !== att.id); renderAttachments(); };
    chip.append(sp, rm); wrap.appendChild(chip);
  }
}

const renderSidebar = () => renderConversationList($('conv-list'), {
  store: state.store, searchQuery: state.searchQuery, convChar,
  onSelect: id => { state.store = saveAppStore({ ...state.store, activeConversationId: id }); toggleDrawer(false); mentionPicker?.hide(); renderAll(); }
});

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
  try {
    if (conv.type === 'group') {
      let sent = { store: state.store, message: null };
      if (text || atts.length) sent = await sendGroupPlayerMessage({ store: state.store, conversation: conv, text, attachments: atts, onStore: next => { state.store = next; renderAll(); } });
      else renderHeaderAndToolbar();
      await runRoundtableTurn({
        store: sent.store, conversation: conv, characters: sent.store.characters, triggerText: text, triggerAttachments: atts,
        triggerMessageId: sent.message?.id || '', signal: state.abortCtrl.signal,
        onStore: next => { state.store = next; renderAll(); }, onDelta: onLiveDelta
      });
    } else {
      const ch = convChar(conv);
      const userMsg = { id: createId('msg'), role: 'user', speakerId: 'player', speakerName: window.QibanProfile?.userName || '你', text, attachments: atts, createdAt: now(), status: 'sent', meta: {} };
      state.store = saveAppStore(appendMessage(state.store, conv.id, userMsg)); renderAll();
      await completePrivateMessageReply({ store: state.store, conversation: conv, character: ch, userMessage: userMsg, text, signal: state.abortCtrl.signal, onStore: next => { state.store = next; renderAll(); }, onDelta: onLiveDelta });
    }
  } catch (err) { showToast(err?.message || '发送失败'); }
  finally { setProOnceArmed(false); state.busy = false; state.abortCtrl = null; state.store = loadAppStore(); renderAll(); }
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
  try {
    await continuePrivateMessageReply({ store: state.store, conversation: conv, character: convChar(conv), messageId: mid, signal: state.abortCtrl.signal, onStore: next => { state.store = next; renderAll(); }, onDelta: onLiveDelta });
  } catch (err) { showToast(err?.message || '续写失败'); }
  finally { setProOnceArmed(false); state.busy = false; state.abortCtrl = null; state.store = loadAppStore(); renderAll(); }
}

async function handleMessageAction(action, mid) {
  const conv = activeConv(); if (!conv) return;
  const msg = getConversationMessages(state.store, conv.id).find(m => m.id === mid); if (!msg) return;
  if (action === 'copy') { try { await navigator.clipboard.writeText(msg.text || ''); showToast('已复制消息'); } catch { showToast('复制失败'); } return; }
  if (action === 'del') { if (!confirm('确定删除这条消息？')) return; state.store = saveAppStore(deleteMessage(state.store, conv.id, mid)); renderAll(); return; }
  if (action === 'edit') { const edited = prompt('编辑消息内容', msg.text || ''); if (edited == null) return; try { state.store = saveAppStore(editMessageWithSwipe(state.store, conv.id, mid, edited)); renderAll(); } catch (e) { showToast(e.message); } return; }
  if (action === 'speak') {
    const cleaned = applySpeechRegex(msg.text || '', { isAssistant: conv.mode === 'assistant' });
    if (!cleaned) return showToast('清洗后无可朗读正文');
    if (typeof window.QibanNative?.speak === 'function') {
      try {
        const res = await window.QibanNative.speak({ id: msg.id, text: cleaned, spokenJapanese: msg.meta?.qibanSpokenJapanese || '', spokenChinese: cleaned, speakerId: msg.speakerId || convChar(conv)?.id || '', speakerName: msg.speakerName || convChar(conv)?.name || '', automatic: false });
        if (res?.skipped) showToast('语音朗读未开启，请在 App 设置中启用');
      } catch (e) { showToast(e?.message || '朗读失败'); }
    } else showToast('朗读需在栖伴移动端容器中使用');
    return;
  }
  if (conv.type !== 'private') return;
  if (action === 'fork') { try { state.store = saveAppStore(forkConversationAt(state.store, conv.id, mid)); showToast('已从此处开启新对话分支'); renderAll(); } catch (e) { showToast(e.message); } return; }
  if (action === 'continue') { await handleContinueLast(mid); return; }
  if (action === 'regen') {
    if (state.busy) return showToast('请等待当前回复完成');
    let prep = null;
    try {
      const ch = convChar(conv), isAssist = conv.mode === 'assistant';
      prep = prepareRegenerateSwipe(state.store, conv.id, mid, ch);
      const trimmed = { ...state.store, messages: { ...state.store.messages, [conv.id]: prep.plan.history } };
      state.store = saveAppStore(prep.nextStore); state.busy = true; state.abortCtrl = new AbortController(); renderAll();
      const res = await requestCharacterReply({ store: trimmed, conversation: conv, character: ch, userMessage: prep.plan.user, text: prep.plan.user.text, signal: state.abortCtrl.signal, onDelta: d => onLiveDelta(prep.typingId, d) });
      const raw = String(res.text || '').trim();
      const galRes = extractActiveGalExpression(isAssist ? raw : stripAssistantTags(raw), ch, { isAssistant: isAssist });
      const stkRes = applyCharacterStickerReply(galRes.text, ch, { isAssistant: isAssist });
      if (!isAssist) void dispatchAssistantActions({ text: raw, personaId: ch?.qibanId || ch?.id || '', characterName: ch?.name || '' });
      state.store = saveAppStore(commitRegenerateSwipe(loadAppStore(), conv.id, prep.typingId, { text: stkRes.text, reasoning: res.reasoning, model: res.model }));
    } catch (e) {
      if (prep) state.store = saveAppStore(rollbackRegenerateSwipe(loadAppStore(), conv.id, prep.typingId, prep.backupSwipes, prep.backupIndex, e?.name === 'AbortError' ? '已停止生成。' : `重生成失败：${e?.message || e}`));
      if (e?.name !== 'AbortError') showToast(e?.message || '重生成失败');
    } finally { setProOnceArmed(false); state.busy = false; state.abortCtrl = null; renderAll(); }
  }
}

const openPoolSheet = () => openRoundtablePoolModal($('pool-modal'), { getStore: () => state.store, getActiveConv: activeConv, onUpdated: renderHeaderAndToolbar, showToast });
const openGroupTtsSheet = () => void openGroupTtsModal($('group-tts-modal'), { getStore: () => state.store, getActiveConv: activeConv, showToast });
const openGroupCall = (mode = 'voice') => void openGroupCallOverlay($('group-call-overlay'), { mode, getStore: () => state.store, getActiveConv: activeConv, onStore: next => { state.store = next; renderAll(); }, onOpenPool: openPoolSheet, onOpenTts: openGroupTtsSheet, showToast });
const openGroupSheet = (existing = null) => openGroupModal($('group-modal'), {
  store: state.store, existing, showToast, onOpenPool: openPoolSheet, onOpenTts: openGroupTtsSheet,
  onSave: next => { state.store = saveAppStore(next); toggleDrawer(false); renderAll(); },
  onDelete: next => { state.store = saveAppStore(next); showToast('已删除群聊'); renderAll(); }
});
const openMcpSheet = () => openMcpModal($('mcp-modal'), { onUpdated: renderHeaderAndToolbar, showToast });
const openWebDavSheet = () => openWebDavModal($('webdav-modal'), { showToast, onUpdated: renderHeaderAndToolbar, onRestored: () => { state.store = loadAppStore(); void applyTheme(); renderAll(); } });
const openSummarySheet = () => openSummaryModal($('summary-modal'), { getStore: () => state.store, getActiveConv: activeConv, getCharacter: () => convChar(activeConv()), onStore: next => { state.store = next; renderAll(); }, showToast });
const openSet = () => openSettingsModal($('settings-modal'), { onUpdated: renderAll, showToast, onOpenRegex: () => openRegexModal($('regex-modal'), { onUpdated: renderAll, showToast }), onOpenInspector: () => openInspectorModal($('inspector-modal'), { showToast }), onOpenMcp: openMcpSheet, onOpenWebDav: openWebDavSheet, onOpenSummary: openSummarySheet });
const openThreadsSheet = () => openThreadsModal($('threads-modal'), { getStore: () => state.store, getActiveConv: activeConv, showToast, onOpenSummary: openSummarySheet, onSelect: id => { state.store = saveAppStore({ ...state.store, activeConversationId: id }); renderAll(); }, onNew: () => { const c = activeConv(); if (c) { state.store = saveAppStore(createThread(state.store, c)); renderAll(); } }, onRename: (id, t) => { try { state.store = saveAppStore(renameThread(state.store, id, t)); renderAll(); } catch (e) { showToast(e.message); } }, onDelete: id => { try { state.store = saveAppStore(deleteThread(state.store, id)); showToast('已删除对话线程'); renderAll(); } catch (e) { showToast(e.message); } } });
const openKbSheet = (tab = 'kb') => openKbMemoryModal($('kb-memory-modal'), { initialTab: tab, showToast, getCharacter: () => convChar(activeConv()), getMessages: () => { const c = activeConv(); return c ? getConversationMessages(state.store, c.id) : []; } });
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

function bindEvents() {
  $('btn-open-drawer').onclick = () => toggleDrawer(true); $('drawer-backdrop').onclick = () => toggleDrawer(false);
  $('btn-new-group').onclick = () => openGroupSheet(null); $('btn-new-contact').onclick = () => openContactSheet(null);
  $('btn-edit-contact').onclick = () => { const c = activeConv(); if (c?.type === 'group') openGroupSheet(c); else openContactSheet(convChar(c)); };
  $('btn-group-voice').onclick = () => openGroupCall('voice'); $('btn-group-video').onclick = () => openGroupCall('video');
  $('btn-group-pool').onclick = openPoolSheet; $('btn-gal').onclick = () => void openGal();
  $('btn-call').onclick = () => void window.QibanNative?.startCall?.({ mode: 'full' }).catch(e => showToast(e?.message || '无法发起语音通话'));
  $('btn-kb-mem').onclick = () => openKbSheet('kb'); $('btn-stickers').onclick = openStickersSheet; $('btn-summary').onclick = openSummarySheet; $('btn-threads').onclick = openThreadsSheet;
  $('btn-inspector').onclick = () => openInspectorModal($('inspector-modal'), { showToast });
  $('btn-regex').onclick = () => openRegexModal($('regex-modal'), { onUpdated: renderAll, showToast });
  $('btn-open-settings').onclick = openSet; $('btn-sidebar-settings').onclick = () => { toggleDrawer(false); openSet(); };
  $('conv-search').oninput = e => { state.searchQuery = e.target.value; renderSidebar(); };
  $('pill-thinking').onclick = () => { const cur = getSettings().reasoningEffort || 'disabled'; saveSettings({ reasoningEffort: THINKING_LEVELS[(THINKING_LEVELS.indexOf(cur) + 1) % THINKING_LEVELS.length] }); renderHeaderAndToolbar(); };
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
    const added = await processSelectedFiles(e.target.files, { currentCount: state.pendingAttachments.length, onNotice: showToast });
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
}
