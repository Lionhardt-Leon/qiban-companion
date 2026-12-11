/* Message list renderer, swipe pager, display regex rendering & delegated message action events. */

import { getConversationMessages } from './storage.js';
import { escapeHtml } from './markdown.js';
import { getMessageSwipes } from './message_actions.js';
import { renderSafeDisplayHtml } from './regex_engine.js';
import { formatAttachmentChipLabel } from './pdf_service.js';
import { getConversationSummaryInfo } from './context_summary.js';

function buildToolCallsEl(toolCalls = []) {
  if (!Array.isArray(toolCalls) || !toolCalls.length) return null;
  const wrap = document.createElement('div');
  wrap.className = 'tool-call-list';
  for (const tc of toolCalls) {
    const det = document.createElement('details');
    det.className = `tool-call-card ${tc.isError ? 'is-error' : ''}`;
    const stateLabel = tc.status === 'running' ? '调用中…' : (tc.isError ? '异常' : `${tc.durationMs || 0}ms`);
    const argsStr = typeof tc.args === 'string' ? tc.args : JSON.stringify(tc.args || {}, null, 2);
    const resStr = String(tc.resultText || '').slice(0, 4000);
    det.innerHTML = `<summary><span>🔧 ${escapeHtml(tc.serverName || 'MCP')} · ${escapeHtml(tc.toolName || 'tool')}</span><span class="tool-call-badge">${escapeHtml(stateLabel)}</span></summary><div class="tool-call-body"><div class="hint-text">入参</div><pre class="tool-call-pre">${escapeHtml(argsStr)}</pre>${resStr ? `<div class="hint-text">返回</div><pre class="tool-call-pre">${escapeHtml(resStr)}</pre>` : ''}</div>`;
    wrap.appendChild(det);
  }
  return wrap;
}

function buildActionsHtml(msg, isLastAssistant, isGroup = false) {
  const items = isGroup ? [['copy', '复制'], ['edit', '编辑']] : [['copy', '复制'], ['edit', '编辑'], ['regen', '重生成']];
  if (msg.role === 'assistant') items.push(['speak', '朗读']);
  if (!isGroup && isLastAssistant) items.push(['continue', '续写']);
  if (!isGroup) items.push(['fork', '分支']);
  items.push(['del', '删除']);
  const mid = escapeHtml(msg.id);
  return items.map(([k, label]) => `<button type="button" class="msg-action-btn" data-act="${k}" data-mid="${mid}">${label}</button>`).join('');
}

function buildSwipeBar(msg) {
  if (msg.role !== 'assistant' || msg.status === 'typing') return null;
  const { swipes, swipeIndex } = getMessageSwipes(msg);
  if (swipes.length <= 1) return null;
  const bar = document.createElement('div');
  bar.className = 'swipe-bar';
  const mid = escapeHtml(msg.id);
  bar.innerHTML = `<button type="button" class="swipe-btn" data-swipe="-1" data-mid="${mid}" ${swipeIndex <= 0 ? 'disabled' : ''} aria-label="上一版本">‹</button><span class="swipe-counter">${swipeIndex + 1}/${swipes.length}</span><button type="button" class="swipe-btn" data-swipe="1" data-mid="${mid}" ${swipeIndex >= swipes.length - 1 ? 'disabled' : ''} aria-label="下一版本">›</button>`;
  return bar;
}

export function renderMessageList(box, { store, conv, character, hydrateMedia }) {
  if (!box) return;
  box.innerHTML = '';
  if (!conv) {
    box.innerHTML = '<div class="empty-state"><h2>欢迎来到栖伴新版通讯</h2><p>极简原生架构，共用现有历史记录与媒体库。</p></div>';
    return;
  }
  const isAssistant = conv.mode === 'assistant';
  if (!isAssistant && character?.scenario?.trim()) {
    const sc = character.scenario.trim().replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, k) =>
      (k.toLowerCase() === 'char' ? character.name : (window.QibanProfile?.userName || '你')));
    const b = document.createElement('div');
    b.className = 'scenario-banner';
    b.innerHTML = `<strong>背景引子</strong>${escapeHtml(sc)}`;
    box.appendChild(b);
  }
  const msgs = getConversationMessages(store, conv.id);
  const sumInfo = conv.type === 'private' ? getConversationSummaryInfo(conv, msgs) : null;
  if (sumInfo?.hasSummary) {
    const sb = document.createElement('div');
    sb.className = 'summary-banner';
    const note = sumInfo.compressedCount > 0 ? `已将较早 ${sumInfo.compressedCount} 条消息压缩为摘要锚点发包（原消息完整保留）` : '已启用手动上下文摘要锚点';
    sb.innerHTML = `<div class="summary-banner-text"><strong>上下文摘要</strong>${escapeHtml(note)}</div><button type="button" class="btn" data-open-summary>查看 / 编辑</button>`;
    box.appendChild(sb);
  }
  if (!msgs.length) {
    const membersText = conv.type === 'group'
      ? `成员：${(conv.memberIds || []).map(id => (store.characters || []).find(c => c.id === id)?.name).filter(Boolean).join('、') || '暂无'} · 输入 @ 可快速点名发言，右上角可开启群语音通话与多通道并发池。`
      : (isAssistant ? '纯净办公模式：已跳过 Depth 0、伴侣正则与伴侣记忆，适合写代码与文档。' : '发送第一条消息开始对话。');
    box.innerHTML += `<div class="empty-state"><h2>${escapeHtml(character?.name || conv.title)}</h2><p>${escapeHtml(membersText)}</p></div>`;
    return;
  }
  const lastMsg = msgs.at(-1);
  for (const m of msgs) {
    const row = document.createElement('article');
    row.className = `message-row ${m.role === 'user' ? 'is-user' : 'is-assistant'} ${m.status === 'error' ? 'is-error' : ''}`;
    row.dataset.messageId = m.id;

    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    const speakerLabel = m.role === 'user' ? (window.QibanProfile?.userName || m.speakerName || '你') : (m.speakerName || character?.name || '助手');
    meta.textContent = m.meta?.proOverride ? `${speakerLabel} · Pro` : speakerLabel;

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    const toolCards = buildToolCallsEl(m.meta?.toolCalls);
    if (toolCards) bubble.appendChild(toolCards);
    if (m.meta?.reasoning) {
      const det = document.createElement('details');
      det.className = 'reasoning-box';
      det.innerHTML = `<summary>思考过程（${String(m.meta.reasoning).length} 字）</summary><div class="reasoning-body">${escapeHtml(m.meta.reasoning)}</div>`;
      bubble.appendChild(det);
    }

    const content = document.createElement('div');
    content.className = 'message-content';
    content.innerHTML = m.status === 'typing' && !m.text
      ? '<span class="qiban-thinking-live">正在思考…</span>'
      : (m.role === 'assistant'
        ? renderSafeDisplayHtml(m.text || '', { isAssistant })
        : `<p>${escapeHtml(m.text || '').replace(/\n/g, '<br>')}</p>`);
    bubble.appendChild(content);

    const atts = (m.attachments || []).filter(a => a && a.source !== 'tts-reply');
    if (atts.length) {
      const wrap = document.createElement('div');
      wrap.className = 'msg-attachments';
      for (const a of atts) {
        if (a.type === 'image') {
          const img = document.createElement('img');
          img.className = 'msg-att-img';
          img.alt = a.name || '图片';
          hydrateMedia?.(img, a.dataRef || a.dataUrl || a.url);
          wrap.appendChild(img);
        } else {
          const chip = document.createElement('span');
          chip.className = 'msg-att-file';
          chip.textContent = `📄 ${formatAttachmentChipLabel(a)}`;
          wrap.appendChild(chip);
        }
      }
      bubble.appendChild(wrap);
    }

    const swipeBar = buildSwipeBar(m);
    if (swipeBar) bubble.appendChild(swipeBar);
    row.append(meta, bubble);

    if (m.status !== 'typing') {
      const act = document.createElement('div');
      act.className = 'msg-actions';
      act.innerHTML = buildActionsHtml(m, m.id === lastMsg?.id && m.role === 'assistant', conv.type === 'group');
      row.appendChild(act);
    }
    box.appendChild(row);
  }
  box.scrollTop = box.scrollHeight;
}

export function updateLiveMessageDelta(mid, delta, listEl) {
  const esc = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(mid) : String(mid).replace(/"/g, '\\"');
  const row = (listEl || document).querySelector(`article.message-row[data-message-id="${esc}"]`);
  if (!row) return;
  const bubble = row.querySelector('.msg-bubble');
  const content = row.querySelector('.message-content');
  if (delta.toolCalls?.length) {
    const oldTools = bubble.querySelector('.tool-call-list');
    const nextTools = buildToolCallsEl(delta.toolCalls);
    if (oldTools && nextTools) oldTools.replaceWith(nextTools);
    else if (nextTools) bubble.prepend(nextTools);
  }
  if (delta.reasoning) {
    let det = bubble.querySelector('.reasoning-box');
    if (!det) {
      det = document.createElement('details');
      det.className = 'reasoning-box';
      det.innerHTML = '<summary></summary><div class="reasoning-body"></div>';
      bubble.prepend(det);
    }
    det.querySelector('summary').textContent = `思考中…（${delta.reasoning.length} 字）`;
    det.querySelector('.reasoning-body').textContent = delta.reasoning;
  }
  if (delta.text) content.textContent = delta.text;
  if (listEl && listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 180) listEl.scrollTop = listEl.scrollHeight;
}

export function bindMessageListEvents(listEl, { onCopyCode, onSwipe, onAction, onOpenSummary } = {}) {
  if (!listEl) return;
  listEl.onclick = async e => {
    if (e.target.closest?.('[data-open-summary]')) { onOpenSummary?.(); return; }
    const copyBtn = e.target.closest?.('[data-copy-code]');
    if (copyBtn) {
      const code = copyBtn.closest('.md-code-block')?.querySelector('code')?.textContent || '';
      await onCopyCode?.(code, copyBtn);
      return;
    }
    const swipeBtn = e.target.closest?.('[data-swipe]');
    if (swipeBtn && !swipeBtn.disabled) {
      onSwipe?.(swipeBtn.dataset.mid, Number(swipeBtn.dataset.swipe) || 0);
      return;
    }
    const actBtn = e.target.closest?.('[data-act]');
    if (actBtn) void onAction?.(actBtn.dataset.act, actBtn.dataset.mid);
  };
}
