/* Clean UI sheet for viewing, compressing, editing & clearing conversation context summary (zero fetch/localStorage). */

import {
  DEFAULT_SUMMARY_KEEP_RECENT,
  clearConversationSummary,
  compressConversationHistory,
  getConversationSummaryInfo,
  saveConversationSummary
} from './context_summary.js';
import { getConversationMessages } from './storage.js';
import { escapeHtml } from './markdown.js';
import { maybeRunMemoryRollout, refreshConversationEpoch } from './memory_rollout.js';
import { resolveRpgContext } from './rpg_store.js';
import { onRpgConversationCompressed } from './rpg_prompt.js';

function formatTime(ts) {
  if (!ts) return '未生成';
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  catch { return ''; }
}

export function openSummaryModal(container, { getStore, getActiveConv, getCharacter, onStore, showToast } = {}) {
  if (!container) return;
  const initConv = getActiveConv?.();
  const rpgKeep = initConv?.mode === 'rpg' ? resolveRpgContext(initConv).campaign?.summaryConfig?.keepRecent : null;
  let keepRecent = Number(rpgKeep) || DEFAULT_SUMMARY_KEEP_RECENT;
  let busy = false;
  let abortCtrl = null;
  let statusLine = '';

  const render = () => {
    const store = getStore?.(), conv = getActiveConv?.();
    if (!store || !conv) { container.hidden = true; showToast?.('请先选择一个会话'); return; }
    const msgs = getConversationMessages(store, conv.id);
    const info = getConversationSummaryInfo(conv, msgs);

    container.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="上下文一键压缩摘要">
      <div class="sheet-head"><h2>上下文压缩摘要</h2><button type="button" class="btn" data-close-sum ${busy ? 'disabled' : ''}>完成</button></div>
      <div class="sheet-body">
        <section class="card-section"><h3>当前会话状态</h3>
          <div class="stat-grid">
            <div class="stat-card"><span class="hint-text">完整历史消息</span><strong>${info.validCount}</strong></div>
            <div class="stat-card"><span class="hint-text">锚点已压缩</span><strong>${info.compressedCount}</strong></div>
            <div class="stat-card"><span class="hint-text">原文发包窗口</span><strong>${info.activeRecentCount}</strong></div>
            <div class="stat-card"><span class="hint-text">摘要更新</span><strong style="font-size:12.5px">${escapeHtml(formatTime(info.updatedAt))}</strong></div>
          </div>
          <label class="field-label">保留最近原始消息条数（2–30，默认 8）<input id="sum-keep" type="number" min="2" max="30" value="${keepRecent}" ${busy ? 'disabled' : ''}></label>
          ${statusLine ? `<div class="status-banner">${escapeHtml(statusLine)}</div>` : ''}
          <div class="row-inline">
            <button type="button" class="btn btn-primary" id="btn-run-sum" ${busy ? 'disabled' : ''}>${busy ? '正在由主模型生成摘要…' : '一键压缩旧历史'}</button>
            ${busy ? '<button type="button" class="btn btn-danger" id="btn-abort-sum">取消压缩</button>' : ''}
          </div>
          <p class="hint-text">历史气泡完整保留在界面与本地存储中，绝不删除；仅在发包时以摘要替代锚点之前的旧消息，并锁定前缀以保护 KV-Cache 命中率。</p>
        </section>
        <section class="card-section"><h3>摘要锚点内容（可查看 / 手动编辑 / 清除）</h3>
          <textarea id="sum-text" rows="8" placeholder="尚未生成摘要。点击上方「一键压缩旧历史」或手动输入背景摘要…"></textarea>
          <div class="row-inline">
            <button type="button" class="btn btn-primary" id="btn-save-sum" ${busy ? 'disabled' : ''}>保存摘要修改</button>
            <button type="button" class="btn btn-danger" id="btn-clear-sum" ${busy || !info.hasSummary ? 'disabled' : ''}>一键清除摘要</button>
          </div>
        </section>
      </div></div>`;

    const q = sel => container.querySelector(sel);
    q('#sum-text').value = info.summary;
    q('[data-close-sum]').onclick = () => { if (!busy) container.hidden = true; };
    q('#sum-keep').onchange = e => { keepRecent = Math.max(2, Math.min(30, Math.round(Number(e.target.value) || DEFAULT_SUMMARY_KEEP_RECENT))); };

    q('#btn-run-sum').onclick = async () => {
      keepRecent = Math.max(2, Math.min(30, Math.round(Number(q('#sum-keep').value) || DEFAULT_SUMMARY_KEEP_RECENT)));
      busy = true; abortCtrl = new AbortController(); statusLine = '正在提炼较早历史与文档要点…'; render();
      try {
        const ch = getCharacter?.();
        const res = await compressConversationHistory({
          store: getStore?.(),
          conversationId: conv.id,
          keepRecent,
          character: ch,
          signal: abortCtrl.signal
        });
        if (conv.mode === 'rpg') {
          onRpgConversationCompressed({ conversationId: conv.id, summary: res.summary });
          statusLine = `剧本压缩完成：已归档较早 ${res.compressedCount} 条剧情并刷新世界编年史与冻结纪元，保留最近 ${res.keptCount} 条原文发包。`;
          onStore?.(res.store);
          showToast?.('剧本摘要与编年史已更新');
        } else {
          const ep = refreshConversationEpoch(res.store, conv.id, ch, 'compressed');
          statusLine = `压缩完成：已将较早 ${res.compressedCount} 条消息浓缩为摘要锚点，保留最近 ${res.keptCount} 条原文发包。`;
          onStore?.(ep.store);
          showToast?.('上下文压缩摘要已更新');
          void maybeRunMemoryRollout({ store: ep.store, conversationId: conv.id, character: ch, reason: 'compressed', upToId: res.upToId })
            .then(r => { if (r?.store && (r.ran || r.cursorAdvanced)) onStore?.(r.store); })
            .catch(() => {});
        }
      } catch (err) {
        statusLine = err?.name === 'AbortError' ? '已取消本次压缩。' : `压缩失败：${err?.message || err}`;
        if (err?.name !== 'AbortError') showToast?.(statusLine);
      } finally {
        busy = false; abortCtrl = null; render();
      }
    };

    if (q('#btn-abort-sum')) {
      q('#btn-abort-sum').onclick = () => { abortCtrl?.abort(); };
    }

    q('#btn-save-sum').onclick = () => {
      const nextText = q('#sum-text').value.trim();
      const nextStore = nextText
        ? saveConversationSummary(getStore?.(), conv.id, { summary: nextText, upToId: info.upToId })
        : clearConversationSummary(getStore?.(), conv.id);
      statusLine = nextText ? '已保存手动编辑的摘要内容。' : '已清除本会话摘要锚点。';
      onStore?.(nextStore);
      showToast?.(nextText ? '摘要已保存' : '摘要已清除');
      render();
    };

    q('#btn-clear-sum').onclick = () => {
      if (!confirm('确定清除当前会话的压缩摘要锚点？所有历史消息记录仍完整保留，后续发包将恢复常规历史窗口。')) return;
      const nextStore = clearConversationSummary(getStore?.(), conv.id);
      statusLine = '已清除摘要锚点（原消息未受影响）。';
      onStore?.(nextStore);
      showToast?.('已清除摘要');
      render();
    };
  };

  container.onclick = e => { if (e.target === container && !busy) container.hidden = true; };
  container.hidden = false;
  render();
}
