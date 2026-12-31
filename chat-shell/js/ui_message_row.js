/* Single message row DOM builder: quiet bubbles, lazy images, tool cards & swipe/action bar builders. */

import { escapeHtml } from './markdown.js';
import { getMessageSwipes } from './message_actions.js';
import { renderSafeDisplayHtml } from './regex_engine.js';
import { formatAttachmentChipLabel } from './pdf_service.js';
import { iconSvg } from './ui_icons.js';
import { TTS_TONE_OPTIONS } from '../adapter/tts-director.js';
import { parseDiceCheckTag } from './rpg_dice.js';
import { hydrateRichBlocks } from './ui_rich_blocks.js';
import { buildInlineTaskCardEl } from './ui_assistant_tasks.js';
import { buildRecallCapsulesEl } from './ui_assistant_memory.js';
import { appendOfficeGuardBanners } from './ui_office_guards.js';

export function renderUserMessageHtml(text = '') {
  const parsed = parseDiceCheckTag(text);
  if (!parsed) return `<p>${escapeHtml(text || '').replace(/\n/g, '<br>')}</p>`;
  const badge = `<div class="rpg-check-badge is-${escapeHtml(parsed.tone)}"><span>🎲 ${escapeHtml(parsed.subject)}</span><span class="rpg-check-roll">1d100=${parsed.roll ?? '?'}</span><span class="rpg-check-tier">${escapeHtml(parsed.tierLabel)}</span></div>`;
  const body = parsed.body ? `<p>${escapeHtml(parsed.body).replace(/\n/g, '<br>')}</p>` : '';
  return `${badge}${body}`;
}

export function msgSignature(m, isLastAssistant) {
  return JSON.stringify([
    m.id, m.status, m.text, m.meta?.reasoning || '', m.meta?.swipeIndex || 0,
    (m.meta?.swipes || []).length, (m.attachments || []).length, (m.meta?.toolCalls || []).length,
    m.meta?.qibanTruncatedEmpty ? 1 : 0, isLastAssistant ? 1 : 0
  ]);
}

export function buildToolCallsEl(toolCalls = [], { onOpenAssistTasks, onJumpSession, showToast } = {}) {
  if (!Array.isArray(toolCalls) || !toolCalls.length) return null;
  const wrap = document.createElement('div');
  wrap.className = 'tool-call-list';
  const seenUrls = new Set();
  const sources = [];
  for (const tc of toolCalls) {
    for (const s of (Array.isArray(tc?.sources) ? tc.sources : [])) {
      const url = String(s?.url || '').trim();
      if (!/^https?:\/\//i.test(url) || seenUrls.has(url)) continue;
      seenUrls.add(url);
      sources.push({ title: String(s.title || url).slice(0, 120), url, siteName: String(s.siteName || '').slice(0, 40) });
    }
  }
  if (sources.length) {
    const srcDet = document.createElement('details');
    srcDet.className = 'qiban-sources-bar';
    const itemsHtml = sources.slice(0, 12).map((s, idx) =>
      `<div class="qiban-source-item"><span class="qiban-source-idx">[${idx + 1}]</span><a class="qiban-source-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title)}</a>${s.siteName ? `<span class="qiban-source-site">${escapeHtml(s.siteName)}</span>` : ''}</div>`
    ).join('');
    srcDet.innerHTML = `<summary class="qiban-sources-sum"><span>已检索 ${sources.length} 个来源</span><span>展开 ▾</span></summary><div class="qiban-sources-list">${itemsHtml}</div>`;
    wrap.appendChild(srcDet);
  }
  for (const tc of toolCalls) {
    if (tc?.taskCard) {
      const taskEl = buildInlineTaskCardEl(tc.taskCard, { onOpenPanel: onOpenAssistTasks, showToast });
      if (taskEl) wrap.appendChild(taskEl);
    }
    const det = document.createElement('details');
    det.className = `tool-call-card ${tc.isError ? 'is-error' : ''}`;
    const stateLabel = tc.status === 'running' ? '调用中…' : (tc.isError ? '异常' : `${tc.durationMs || 0}ms`);
    const argsStr = typeof tc.args === 'string' ? tc.args : JSON.stringify(tc.args || {}, null, 2);
    const resStr = String(tc.resultText || '').slice(0, 4000);
    det.innerHTML = `<summary><span>${escapeHtml(tc.serverName || 'MCP')} · ${escapeHtml(tc.toolName || 'tool')}</span><span class="tool-call-badge">${escapeHtml(stateLabel)}</span></summary><div class="tool-call-body"><div class="hint-text">入参</div><pre class="tool-call-pre">${escapeHtml(argsStr)}</pre>${resStr ? `<div class="hint-text">返回</div><pre class="tool-call-pre">${escapeHtml(resStr)}</pre>` : ''}</div>`;
    wrap.appendChild(det);
  }
  const recallEl = buildRecallCapsulesEl(toolCalls, { onJumpSession });
  if (recallEl) wrap.appendChild(recallEl);
  return wrap;
}

export function buildActionBarEl(msg, isLastAssistant, isGroup = false) {
  const items = isGroup ? [['copy', '复制'], ['edit', '编辑']] : [['copy', '复制'], ['edit', '编辑'], ['regen', '重生成'], ['pro-override', '⚡Pro 重生']];
  if (msg.role === 'assistant') items.push(['speak', '朗读']);
  if (!isGroup && isLastAssistant) items.push(['continue', '续写']);
  if (!isGroup) items.push(['fork', '开分支']);
  items.push(['del', '删除']);
  const bar = document.createElement('div');
  bar.className = 'msg-action-bar';
  for (const [k, label] of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'msg-action-btn';
    btn.dataset.act = k;
    btn.dataset.mid = msg.id;
    btn.textContent = label;
    bar.appendChild(btn);
    if (k === 'speak') {
      const det = document.createElement('details');
      det.className = 'msg-tone-picker';
      det.addEventListener('click', e => { if (!e.target.closest?.('[data-act]')) e.stopPropagation(); });
      const sum = document.createElement('summary');
      sum.className = 'msg-action-btn msg-tone-summary';
      sum.textContent = '语气重念 ▾';
      const menu = document.createElement('div');
      menu.className = 'msg-tone-menu';
      for (const opt of TTS_TONE_OPTIONS) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.className = 'msg-tone-btn';
        tb.dataset.act = `speak:${opt.id}`;
        tb.dataset.mid = msg.id;
        tb.textContent = opt.label;
        menu.appendChild(tb);
      }
      det.append(sum, menu);
      bar.appendChild(det);
    }
  }
  return bar;
}

export function buildSwipeBar(msg) {
  if (msg.role !== 'assistant' || msg.status === 'typing') return null;
  const { swipes, swipeIndex } = getMessageSwipes(msg);
  if (swipes.length <= 1) return null;
  const bar = document.createElement('div');
  bar.className = 'swipe-bar';
  const prev = document.createElement('button');
  prev.type = 'button'; prev.className = 'swipe-btn'; prev.dataset.swipe = '-1'; prev.dataset.mid = msg.id;
  prev.disabled = swipeIndex <= 0; prev.setAttribute('aria-label', '上一版本'); prev.textContent = '‹';
  const counter = document.createElement('span');
  counter.className = 'swipe-counter'; counter.textContent = `${swipeIndex + 1}/${swipes.length}`;
  const next = document.createElement('button');
  next.type = 'button'; next.className = 'swipe-btn'; next.dataset.swipe = '1'; next.dataset.mid = msg.id;
  next.disabled = swipeIndex >= swipes.length - 1; next.setAttribute('aria-label', '下一版本'); next.textContent = '›';
  bar.append(prev, counter, next);
  return bar;
}

export function buildMessageRow(m, { conv, character, isAssistant, isLastAssistant, menuOpen = false, hydrateMedia, onOpenAssistTasks, onJumpSession, onQuickAction, onForceKbVerify, showToast }) {
  const row = document.createElement('article');
  const open = m.status !== 'typing' && menuOpen;
  row.className = `message-row ${m.role === 'user' ? 'is-user' : 'is-assistant'} ${m.status === 'error' ? 'is-error' : ''} ${open ? 'is-menu-open' : ''}`;
  row.dataset.messageId = m.id;
  row.dataset.isLastAssistant = isLastAssistant ? '1' : '0';

  const metaRow = document.createElement('div');
  metaRow.className = 'msg-meta-row';
  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  const speakerLabel = m.role === 'user' ? (window.QibanProfile?.userName || m.speakerName || '你') : (m.speakerName || character?.name || '助手');
  meta.textContent = m.meta?.qibanDiary ? `${speakerLabel} · 羁绊手信` : (m.meta?.proOverride ? `${speakerLabel} · Pro` : speakerLabel);
  metaRow.appendChild(meta);
  if (m.status !== 'typing') {
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button'; moreBtn.className = 'msg-more-btn'; moreBtn.dataset.msgMenu = m.id;
    moreBtn.setAttribute('aria-label', '消息操作'); moreBtn.innerHTML = iconSvg('more', 15);
    metaRow.appendChild(moreBtn);
  }

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  const toolCards = buildToolCallsEl(m.meta?.toolCalls, { onOpenAssistTasks, onJumpSession, showToast });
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
      : renderUserMessageHtml(m.text || ''));
  if (m.role === 'assistant' && m.text) {
    hydrateRichBlocks(content, {
      onNotice: showToast,
      sourceContext: { conversationId: conv?.id || '', conversationTitle: conv?.title || '', messageId: m.id }
    });
  }
  bubble.appendChild(content);
  appendOfficeGuardBanners(bubble, m, { conv, isLastAssistant, onQuickAction, onForceKbVerify });

  const atts = (m.attachments || []).filter(a => a && a.source !== 'tts-reply');
  if (atts.length) {
    const wrap = document.createElement('div');
    wrap.className = 'msg-attachments';
    for (const a of atts) {
      if (a.type === 'image') {
        const img = document.createElement('img');
        img.className = 'msg-att-img'; img.alt = a.name || '图片'; img.loading = 'lazy'; img.decoding = 'async';
        hydrateMedia?.(img, a.dataRef || a.dataUrl || a.url);
        wrap.appendChild(img);
      } else {
        const chip = document.createElement('span');
        chip.className = 'msg-att-file'; chip.textContent = formatAttachmentChipLabel(a);
        wrap.appendChild(chip);
      }
    }
    bubble.appendChild(wrap);
  }

  const swipeBar = buildSwipeBar(m);
  if (swipeBar) bubble.appendChild(swipeBar);
  row.append(metaRow, bubble);
  if (open) row.appendChild(buildActionBarEl(m, isLastAssistant, conv.type === 'group'));
  return row;
}

export function renderAttachmentChips(wrap, attachments = [], onRemove = null) {
  if (!wrap) return;
  wrap.innerHTML = '';
  wrap.hidden = !attachments.length;
  for (const att of attachments) {
    const chip = document.createElement('div');
    chip.className = 'attach-chip';
    if (att.type === 'image' && att.previewUrl) {
      const img = document.createElement('img');
      img.src = att.previewUrl; img.loading = 'lazy'; img.decoding = 'async';
      chip.appendChild(img);
    }
    const sp = document.createElement('span');
    sp.textContent = formatAttachmentChipLabel(att);
    const rm = document.createElement('button');
    rm.type = 'button'; rm.textContent = '×'; rm.onclick = () => onRemove?.(att.id);
    chip.append(sp, rm);
    wrap.appendChild(chip);
  }
}

export function buildLoadMoreBtnEl({ startIdx = 0, loadedCount = 0, paging = null, pageSize = 50 } = {}) {
  const remoteHasMore = Boolean(paging?.hasMore);
  if (startIdx <= 0 && !remoteHasMore) return null;
  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.className = 'load-more-btn';
  moreBtn.dataset.loadEarlier = '1';
  const remoteRemain = remoteHasMore ? Math.max(0, (paging.totalCount || 0) - loadedCount) : 0;
  const totalRemain = startIdx + remoteRemain;
  if (paging?.loading) {
    moreBtn.disabled = true;
    moreBtn.textContent = '正在加载更早消息…';
  } else {
    moreBtn.textContent = totalRemain > 0
      ? `加载更早消息（还有 ${totalRemain} 条，每次 +${pageSize} 条）`
      : '加载更早消息';
  }
  return moreBtn;
}

export function appendListPreamble(box, { conv, character, store, scenarioSig, sumInfo, isAssistant, isRpg, msgs, paging }) {
  if (scenarioSig) {
    const sc = character.scenario.trim().replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, k) => (
      k.toLowerCase() === 'char' ? character.name : (window.QibanProfile?.userName || '你')
    ));
    const b = document.createElement('div');
    b.className = 'scenario-banner';
    b.innerHTML = `<strong>背景引子</strong>${escapeHtml(sc)}`;
    box.appendChild(b);
  }
  if (sumInfo?.hasSummary) {
    const sb = document.createElement('div');
    sb.className = 'summary-banner';
    const note = sumInfo.compressedCount > 0
      ? `已将较早 ${sumInfo.compressedCount} 条消息压缩为摘要锚点发包（原消息完整保留）`
      : '已启用手动上下文摘要锚点';
    const txt = document.createElement('div');
    txt.className = 'summary-banner-text';
    txt.innerHTML = `<strong>上下文摘要</strong>${escapeHtml(note)}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.dataset.openSummary = '1';
    btn.textContent = '查看 / 编辑';
    sb.append(txt, btn);
    box.appendChild(sb);
  }
  if (msgs.length) return false;
  if (paging && (paging.loading || paging.hasMore)) {
    box.innerHTML += '<div class="empty-state"><p>正在加载历史消息…</p></div>';
    return true;
  }
  const membersText = conv.type === 'group'
    ? `成员：${(conv.memberIds || []).map(id => (store.characters || []).find(c => c.id === id)?.name).filter(Boolean).join('、') || '暂无'} · 输入 @ 可快速点名发言，右上角可开启群通话与群设置。`
    : (isAssistant
      ? '纯净办公模式：已跳过 Depth 0、伴侣正则与伴侣记忆，适合写代码与文档。'
      : (isRpg ? 'RPG 剧本模式：独立世界账本与状态追踪已就绪，输入行动或对白开启冒险。' : '发送第一条消息开始对话。'));
  box.innerHTML += `<div class="empty-state"><h2>${escapeHtml(isRpg ? conv.title : (character?.name || conv.title))}</h2><p>${escapeHtml(membersText)}</p></div>`;
  return true;
}
