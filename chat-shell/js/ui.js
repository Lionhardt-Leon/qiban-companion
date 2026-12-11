/* Kelivo minimalist mobile-first UI controller for Phase 1 clean private chat MVP. */

import { cycleDepth0Slot, dispatchAssistantActions, loadDepth0Config, stripAssistantTags } from '../adapter/kv-cache.js';
import { applyRegenerated, deleteMessage, editMessage, regenerationPlan } from '../adapter/message-ops.js';
import { createThread, listThreads, renameThread, threadTitle } from '../adapter/session-ops.js';
import { appendMessage, createId, ensurePrivateConversation, getConversationMessages, loadAppStore, normalizeCharacterRecord, now, saveAppStore, updateMessage } from './storage.js';
import { getDefaultChatProvider, getSettings, saveSettings } from './settings.js';
import { getMediaDataUrl, isMediaRef, saveBlobAsMedia } from './media_store.js';
import { escapeHtml, renderMarkdown } from './markdown.js';
import { THINKING_LABELS, THINKING_LEVELS } from './llm_request.js';
import { completePrivateMessageReply, requestCharacterReply } from './chat_engine.js';
import { initNativeSync } from './native_sync.js';
import { applyTheme, openSettingsModal } from './ui_settings.js';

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
    const ch = convChar(conv), preview = getConversationMessages(state.store, conv.id).at(-1)?.text || (conv.type === 'group' ? '群聊将在 Phase 2 接入' : '暂无消息');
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
  const sb = $('btn-send'); sb.textContent = state.busy ? '■' : '↑'; sb.classList.toggle('is-stop', state.busy);
}

function renderMessages() {
  const box = $('message-list'), conv = activeConv(), ch = convChar(conv);
  box.innerHTML = '';
  if (!conv) { box.innerHTML = '<div class="empty-state"><h2>欢迎来到栖伴新版通讯</h2><p>极简原生架构，共用现有历史记录与媒体库。</p></div>'; return; }
  if (conv.mode !== 'assistant' && ch?.scenario?.trim()) {
    const sc = ch.scenario.trim().replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, k) => (k.toLowerCase() === 'char' ? ch.name : (window.QibanProfile?.userName || '你')));
    const b = document.createElement('div'); b.className = 'scenario-banner'; b.innerHTML = `<strong>背景引子</strong>${escapeHtml(sc)}`; box.appendChild(b);
  }
  const msgs = getConversationMessages(state.store, conv.id);
  if (!msgs.length) { box.innerHTML += `<div class="empty-state"><h2>${escapeHtml(ch?.name || conv.title)}</h2><p>${conv.mode === 'assistant' ? '纯净办公模式：已跳过 Depth 0 与伴侣记忆，适合写代码与文档。' : '发送第一条消息开始对话。'}</p></div>`; return; }
  for (const m of msgs) {
    const row = document.createElement('article');
    row.className = `message-row ${m.role === 'user' ? 'is-user' : 'is-assistant'} ${m.status === 'error' ? 'is-error' : ''}`; row.dataset.messageId = m.id;
    const meta = document.createElement('div'); meta.className = 'msg-meta';
    meta.textContent = m.role === 'user' ? (window.QibanProfile?.userName || m.speakerName || '你') : (m.speakerName || ch?.name || '助手');
    const bubble = document.createElement('div'); bubble.className = 'msg-bubble';
    if (m.meta?.reasoning) { const det = document.createElement('details'); det.className = 'reasoning-box'; det.innerHTML = `<summary>思考过程（${String(m.meta.reasoning).length} 字）</summary><div class="reasoning-body">${escapeHtml(m.meta.reasoning)}</div>`; bubble.appendChild(det); }
    const content = document.createElement('div'); content.className = 'message-content';
    content.innerHTML = m.status === 'typing' && !m.text ? '<span class="qiban-thinking-live">正在思考…</span>' : (m.role === 'assistant' ? renderMarkdown(m.text || '') : `<p>${escapeHtml(m.text || '').replace(/\n/g, '<br>')}</p>`);
    bubble.appendChild(content);
    const atts = (m.attachments || []).filter(a => a && a.source !== 'tts-reply');
    if (atts.length) {
      const wrap = document.createElement('div'); wrap.className = 'msg-attachments';
      for (const a of atts) {
        if (a.type === 'image') { const img = document.createElement('img'); img.className = 'msg-att-img'; img.alt = a.name || '图片'; hydrateMedia(img, a.dataRef || a.dataUrl || a.url); wrap.appendChild(img); }
        else { const chip = document.createElement('span'); chip.className = 'msg-att-file'; chip.textContent = `📄 ${a.name || '附件'}`; wrap.appendChild(chip); }
      }
      bubble.appendChild(wrap);
    }
    row.append(meta, bubble);
    if (m.status !== 'typing' && conv.type === 'private') {
      const act = document.createElement('div'); act.className = 'msg-actions';
      act.innerHTML = ['copy:复制', 'edit:编辑', 'regen:重生成', 'del:删除'].map(p => { const [k, l] = p.split(':'); return `<button type="button" class="msg-action-btn" data-act="${k}" data-mid="${escapeHtml(m.id)}">${l}</button>`; }).join('');
      row.appendChild(act);
    }
    box.appendChild(row);
  }
  box.scrollTop = box.scrollHeight;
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

const renderAll = () => { renderConversationList(); renderHeaderAndToolbar(); renderMessages(); renderAttachments(); };

function handleLiveDelta(mid, delta) {
  const esc = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(mid) : String(mid).replace(/"/g, '\\"');
  const row = document.querySelector(`article.message-row[data-message-id="${esc}"]`); if (!row) return;
  const bubble = row.querySelector('.msg-bubble'), content = row.querySelector('.message-content');
  if (delta.reasoning) {
    let det = bubble.querySelector('.reasoning-box');
    if (!det) { det = document.createElement('details'); det.className = 'reasoning-box'; det.innerHTML = '<summary></summary><div class="reasoning-body"></div>'; bubble.prepend(det); }
    det.querySelector('summary').textContent = `思考中…（${delta.reasoning.length} 字）`;
    det.querySelector('.reasoning-body').textContent = delta.reasoning;
  }
  if (delta.text) content.textContent = delta.text;
  const sc = $('message-list');
  if (sc && sc.scrollHeight - sc.scrollTop - sc.clientHeight < 180) sc.scrollTop = sc.scrollHeight;
}

async function sendCurrentInput() {
  if (state.busy) { state.abortCtrl?.abort(); return; }
  const conv = activeConv();
  if (!conv) return showToast('请先新建或选择一个角色会话');
  if (conv.type === 'group') return showToast('群聊将在 Phase 2 接入新版通讯；可在主页设置临时切回旧版。');
  const ch = convChar(conv), input = $('composer-input'), text = input.value.trim();
  const atts = state.pendingAttachments.map(({ previewUrl, ...rest }) => rest);
  if (!text && !atts.length) return;
  input.value = ''; input.style.height = 'auto'; state.pendingAttachments = []; renderAttachments();
  const userMsg = { id: createId('msg'), role: 'user', speakerId: 'player', speakerName: window.QibanProfile?.userName || '你', text, attachments: atts, createdAt: now(), status: 'sent', meta: {} };
  state.store = saveAppStore(appendMessage(state.store, conv.id, userMsg));
  state.busy = true; state.abortCtrl = new AbortController(); renderAll();
  try {
    await completePrivateMessageReply({ store: state.store, conversation: conv, character: ch, userMessage: userMsg, text, signal: state.abortCtrl.signal, onStore: next => { state.store = next; renderAll(); }, onDelta: handleLiveDelta });
  } catch (err) { showToast(err?.message || '发送失败'); }
  finally { state.busy = false; state.abortCtrl = null; state.store = loadAppStore(); renderAll(); }
}

async function handleMessageAction(action, mid) {
  const conv = activeConv(); if (!conv || conv.type !== 'private') return;
  const msg = getConversationMessages(state.store, conv.id).find(m => m.id === mid); if (!msg) return;
  if (action === 'copy') { try { await navigator.clipboard.writeText(msg.text || ''); showToast('已复制消息'); } catch { showToast('复制失败'); } return; }
  if (action === 'del') { if (!confirm('确定删除这条消息？')) return; state.store = saveAppStore(deleteMessage(state.store, conv.id, mid)); renderAll(); return; }
  if (action === 'edit') {
    const edited = prompt('编辑消息内容', msg.text || ''); if (edited == null) return;
    try { state.store = saveAppStore(editMessage(state.store, conv.id, mid, edited)); renderAll(); } catch (e) { showToast(e.message); }
    return;
  }
  if (action === 'regen') {
    if (state.busy) return showToast('请等待当前回复完成');
    let typingId = '';
    try {
      const plan = regenerationPlan(state.store, conv.id, mid), ch = convChar(conv), isAssist = conv.mode === 'assistant';
      const trimmed = { ...state.store, messages: { ...state.store.messages, [conv.id]: plan.history } };
      typingId = plan.target?.id || createId('msg');
      state.store = saveAppStore(applyRegenerated(state.store, conv.id, plan, { id: typingId, role: 'assistant', speakerId: ch?.id || 'assistant', speakerName: ch?.name || '助手', text: '', attachments: [], createdAt: plan.target?.createdAt || now(), status: 'typing', meta: { qibanRegenerating: true } }));
      state.busy = true; state.abortCtrl = new AbortController(); renderAll();
      const res = await requestCharacterReply({ store: trimmed, conversation: conv, character: ch, userMessage: plan.user, text: plan.user.text, signal: state.abortCtrl.signal, onDelta: d => handleLiveDelta(typingId, d) });
      const raw = String(res.text || '').trim(), finalText = isAssist ? raw : stripAssistantTags(raw);
      if (!isAssist) void dispatchAssistantActions({ text: raw, personaId: ch?.qibanId || ch?.id || '', characterName: ch?.name || '' });
      state.store = saveAppStore(updateMessage(loadAppStore(), conv.id, typingId, { text: finalText || '（空回复）', status: 'sent', meta: { modelReplySucceeded: true, qibanRegenerating: false, ...(res.reasoning ? { reasoning: res.reasoning, reasoningProvider: res.reasoningProvider } : {}) } }));
    } catch (e) {
      if (typingId) state.store = saveAppStore(updateMessage(loadAppStore(), conv.id, typingId, { text: e?.name === 'AbortError' ? '已停止生成。' : `重生成失败：${e?.message || e}`, status: 'error' }));
      if (e?.name !== 'AbortError') showToast(e?.message || '重生成失败');
    } finally { state.busy = false; state.abortCtrl = null; renderAll(); }
  }
}

function openContactModal(existing = null) {
  const modal = $('contact-modal'); let avatarRef = existing?.avatar || '';
  modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="角色编辑"><div class="sheet-head"><h2>${existing ? '编辑角色人设' : '新建私聊角色'}</h2><button type="button" class="btn" data-close>取消</button></div><form id="contact-form" class="sheet-body"><label class="field-label">角色名称<input id="cf-name" type="text" maxlength="120" required value="${escapeHtml(existing?.name || '')}" placeholder="如：恩雅 / 办公助手"></label><div class="row-inline"><input id="cf-av" type="file" accept="image/*" hidden><button type="button" class="btn" id="cf-av-btn">选择头像（存 IDB）</button><span id="cf-av-note" class="hint-text">${avatarRef ? '已设置头像' : '未设置头像'}</span></div><label class="field-label">人设 Prompt（最高 400 万字）<textarea id="cf-prompt" rows="5" maxlength="4000000"></textarea></label><label class="field-label">情景背景 Scenario（最高 100 万字）<textarea id="cf-scenario" rows="3" maxlength="1000000"></textarea></label><label class="field-label">示例对话 Examples（最高 200 万字）<textarea id="cf-examples" rows="3" maxlength="2000000"></textarea></label><div class="row-inline"><button type="submit" class="btn btn-primary">保存角色</button></div></form></div>`;
  modal.querySelector('#cf-prompt').value = existing?.prompt || '';
  modal.querySelector('#cf-scenario').value = existing?.scenario || '';
  modal.querySelector('#cf-examples').value = existing?.examples || '';
  modal.querySelector('[data-close]').onclick = () => { modal.hidden = true; };
  modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
  modal.querySelector('#cf-av-btn').onclick = () => modal.querySelector('#cf-av').click();
  modal.querySelector('#cf-av').onchange = async e => { const f = e.target.files?.[0]; if (!f) return; const s = await saveBlobAsMedia(f, { name: f.name, mime: f.type, category: 'avatar' }); avatarRef = s.dataRef; modal.querySelector('#cf-av-note').textContent = `已导入：${f.name}`; };
  modal.querySelector('#contact-form').onsubmit = e => {
    e.preventDefault();
    const card = normalizeCharacterRecord({ ...existing, name: modal.querySelector('#cf-name').value.trim(), avatar: avatarRef, prompt: modal.querySelector('#cf-prompt').value, scenario: modal.querySelector('#cf-scenario').value, examples: modal.querySelector('#cf-examples').value, updatedAt: now() });
    const next = { ...state.store, characters: [...state.store.characters] }, idx = next.characters.findIndex(c => c.id === card.id);
    if (idx >= 0) next.characters[idx] = card; else next.characters.unshift(card);
    const conv = ensurePrivateConversation(next, card);
    if (conv) { conv.title = card.name; conv.avatar = card.avatar; next.activeConversationId = conv.id; }
    state.store = saveAppStore(next); modal.hidden = true; toggleDrawer(false); renderAll();
  };
  modal.hidden = false;
}

function openThreadsModal() {
  const conv = activeConv(); if (!conv) return showToast('请先选择一个会话');
  const modal = $('threads-modal'), threads = listThreads(state.store, conv);
  modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="历史对话"><div class="sheet-head"><h2>历史对话线程</h2><div class="row-inline"><button type="button" class="btn btn-primary" id="btn-t-new">＋ 新对话</button><button type="button" class="btn" data-close>关闭</button></div></div><div class="sheet-body">${threads.map(t => `<div class="provider-item ${t.id === conv.id ? 'is-active' : ''}"><div style="flex:1;min-width:0;cursor:pointer" data-pick-t="${escapeHtml(t.id)}"><strong style="font-size:13.5px">${escapeHtml(threadTitle(state.store, t))}</strong><div class="hint-text">${t.messageCount} 条消息 · ${escapeHtml(t.preview.slice(0, 36))}</div></div><button type="button" class="btn" data-ren-t="${escapeHtml(t.id)}">改名</button></div>`).join('')}</div></div>`;
  modal.querySelector('[data-close]').onclick = () => { modal.hidden = true; };
  modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
  modal.querySelector('#btn-t-new').onclick = () => { state.store = saveAppStore(createThread(state.store, conv)); modal.hidden = true; renderAll(); };
  modal.querySelectorAll('[data-pick-t]').forEach(el => { el.onclick = () => { state.store = saveAppStore({ ...state.store, activeConversationId: el.dataset.pickT }); modal.hidden = true; renderAll(); }; });
  modal.querySelectorAll('[data-ren-t]').forEach(b => { b.onclick = () => { const t = prompt('输入新的对话名称'); if (!t) return; try { state.store = saveAppStore(renameThread(state.store, b.dataset.renT, t)); openThreadsModal(); renderAll(); } catch (e) { showToast(e.message); } }; });
  modal.hidden = false;
}

function bindEvents() {
  $('btn-open-drawer').onclick = () => toggleDrawer(true);
  $('drawer-backdrop').onclick = () => toggleDrawer(false);
  $('btn-new-contact').onclick = () => openContactModal(null);
  $('btn-edit-contact').onclick = () => openContactModal(convChar(activeConv()));
  $('btn-threads').onclick = openThreadsModal;
  const openSet = () => openSettingsModal($('settings-modal'), { onUpdated: renderAll, showToast });
  $('btn-open-settings').onclick = openSet;
  $('btn-sidebar-settings').onclick = () => { toggleDrawer(false); openSet(); };
  $('conv-search').oninput = e => { state.searchQuery = e.target.value; renderConversationList(); };
  $('pill-thinking').onclick = () => { const cur = getSettings().reasoningEffort || 'disabled'; saveSettings({ reasoningEffort: THINKING_LEVELS[(THINKING_LEVELS.indexOf(cur) + 1) % THINKING_LEVELS.length] }); renderHeaderAndToolbar(); };
  $('pill-depth0').onclick = () => { if (activeConv()?.mode === 'assistant') return showToast('当前为纯净办公模式，已自动跳过 Depth 0 预设'); const r = cycleDepth0Slot(); if (r.notice) showToast(r.notice); renderHeaderAndToolbar(); };
  $('pill-mode').onclick = () => {
    const conv = activeConv(); if (!conv || conv.type !== 'private') return;
    const nextMode = conv.mode === 'assistant' ? 'companion' : 'assistant';
    state.store = saveAppStore({ ...state.store, conversations: state.store.conversations.map(c => (c.id === conv.id ? { ...c, mode: nextMode } : c)) });
    showToast(nextMode === 'assistant' ? '已切换至纯净办公模式（跳过 Depth 0 与伴侣记忆）' : '已切换至伴侣模式'); renderAll();
  };
  $('btn-attach').onclick = () => $('file-picker').click();
  $('file-picker').onchange = async e => {
    for (const f of Array.from(e.target.files || [])) {
      if (state.pendingAttachments.length >= 8) break;
      if (f.type.startsWith('image/')) { const s = await saveBlobAsMedia(f, { name: f.name, mime: f.type, category: 'attachment' }); state.pendingAttachments.push({ id: s.id, type: 'image', name: f.name, dataRef: s.dataRef, mime: f.type, size: f.size, previewUrl: s.dataUrl }); }
      else if (/\.(txt|md|markdown|json)$/i.test(f.name)) { state.pendingAttachments.push({ id: createId('att'), type: 'file', name: f.name, mime: f.type || 'text/plain', size: f.size, textContent: (await f.text()).slice(0, 60_000) }); }
      else showToast(`暂不支持 ${f.name}（Phase 1 支持图片与 .txt/.md/.json）`);
    }
    e.target.value = ''; renderAttachments();
  };
  const input = $('composer-input');
  input.oninput = () => { input.style.height = 'auto'; input.style.height = `${Math.min(132, input.scrollHeight)}px`; };
  input.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.innerWidth >= 860) { e.preventDefault(); void sendCurrentInput(); } };
  $('composer-form').onsubmit = e => { e.preventDefault(); void sendCurrentInput(); };
  $('message-list').onclick = async e => {
    const cb = e.target.closest?.('[data-copy-code]');
    if (cb) {
      const code = cb.closest('.md-code-block')?.querySelector('code')?.textContent || '';
      try { await navigator.clipboard.writeText(code); cb.textContent = '已复制'; setTimeout(() => { cb.textContent = '复制'; }, 1400); } catch { showToast('复制失败'); }
      return;
    }
    const ab = e.target.closest?.('[data-act]'); if (ab) void handleMessageAction(ab.dataset.act, ab.dataset.mid);
  };
  const syncVvh = () => document.documentElement.style.setProperty('--vvh', `${Math.round(window.visualViewport?.height || window.innerHeight)}px`);
  syncVvh(); window.visualViewport?.addEventListener('resize', syncVvh); window.visualViewport?.addEventListener('scroll', syncVvh); window.addEventListener('resize', syncVvh);
}

export async function initApp() {
  await applyTheme();
  await initNativeSync({ onStoreChanged: next => { state.store = next; renderAll(); }, onOpenThreads: openThreadsModal, onSuspend: () => state.abortCtrl?.abort() });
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
