/* Lightweight Display / Speech dual-channel regex rules manager sheet. */

import { escapeHtml } from './markdown.js';
import { createId } from './storage.js';
import { loadRegexRules, resetRegexRules, saveRegexRules, STATUS_CARD_TOKEN, validateRegexRule } from './regex_engine.js';

export function openRegexModal(modal, { onUpdated, showToast } = {}) {
  if (!modal) return;
  let rules = loadRegexRules();

  const render = () => {
    const rows = rules.map(r => {
      const id = escapeHtml(r.id);
      const chan = r.channel === 'speech' ? '朗读 speech' : '展示 display';
      const replNote = r.replacement === STATUS_CARD_TOKEN ? '折叠为状态胶囊卡片' : (r.replacement ? `替换为：${r.replacement}` : '剥离为空');
      return `<div class="rule-item ${r.enabled ? 'is-enabled' : ''}">
        <div class="rule-head">
          <label class="row-inline" style="font-size:13.5px;font-weight:600;cursor:pointer">
            <input type="checkbox" data-rx-toggle="${id}" ${r.enabled ? 'checked' : ''}>
            <span>${escapeHtml(r.name)}</span>
          </label>
          <div class="row-inline">
            <span class="chan-badge chan-${r.channel}">${chan}</span>
            ${r.companionOnly ? '<span class="conv-item-badge">仅伴侣</span>' : ''}
            ${r.builtin ? '<span class="conv-item-badge">内置</span>' : `<button type="button" class="btn btn-danger" data-rx-del="${id}">删除</button>`}
          </div>
        </div>
        <div class="hint-text"><code>/${escapeHtml(r.pattern.slice(0, 72))}${r.pattern.length > 72 ? '…' : ''}/${escapeHtml(r.flags)}</code> → ${escapeHtml(replNote.slice(0, 48))}</div>
      </div>`;
    }).join('');

    modal.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="正则净化规则">
      <div class="sheet-head">
        <h2>展示 / 语音正则规则</h2>
        <div class="row-inline"><button type="button" class="btn" data-rx-reset>恢复默认</button><button type="button" class="btn" data-close>完成</button></div>
      </div>
      <div class="sheet-body">
        <p class="hint-text">展示通道在 Markdown 安全转义前运行（防 XSS）；语音通道在送入 TTS 朗读前清洗文本。纯净办公模式下自动跳过全部伴侣类正则。</p>
        <div class="card-section"><h3>已配置规则（${rules.length}）</h3>${rows}</div>
        <details class="card-section">
          <summary style="cursor:pointer;font-size:13.5px;font-weight:600">＋ 新增自定义正则规则</summary>
          <form id="rx-add-form" style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
            <label class="field-label">规则名称<input id="rx-name" type="text" required maxlength="80" placeholder="如：隐藏系统旁白标记"></label>
            <div class="row-inline">
              <label class="field-label" style="flex:1">生效通道<select id="rx-chan"><option value="display">展示 display（渲染前）</option><option value="speech">语音 speech（朗读前）</option></select></label>
              <label class="field-label" style="width:92px">Flags<input id="rx-flags" type="text" value="g" maxlength="5" placeholder="gi"></label>
            </div>
            <label class="field-label">正则表达式 Pattern<input id="rx-pat" type="text" required maxlength="500" placeholder="例如：\\[旁白\\][^\\n]*"></label>
            <label class="field-label">替换为（留空表示删除，展示通道经 Markdown 转义防 XSS）<input id="rx-rep" type="text" maxlength="2000" placeholder="留空或使用 $1"></label>
            <label class="row-inline" style="font-size:12.5px"><input id="rx-comp" type="checkbox" checked> 仅伴侣模式生效（办公模式自动跳过）</label>
            <div class="row-inline"><button type="submit" class="btn btn-primary">添加规则</button></div>
          </form>
        </details>
      </div>
    </div>`;

    const form = modal.querySelector('#rx-add-form');
    if (form) {
      form.onsubmit = e => {
        e.preventDefault();
        const candidate = {
          id: createId('rx'),
          name: modal.querySelector('#rx-name').value.trim(),
          channel: modal.querySelector('#rx-chan').value,
          pattern: modal.querySelector('#rx-pat').value,
          flags: modal.querySelector('#rx-flags').value.trim() || 'g',
          replacement: modal.querySelector('#rx-rep').value,
          enabled: true,
          builtin: false,
          companionOnly: modal.querySelector('#rx-comp').checked
        };
        const check = validateRegexRule(candidate);
        if (!check.ok) { showToast?.(check.error); return; }
        rules = saveRegexRules([...rules, candidate]);
        showToast?.(`已添加规则：${candidate.name}`);
        render();
        onUpdated?.();
      };
    }
  };

  modal.onchange = e => {
    const toggle = e.target.closest?.('[data-rx-toggle]');
    if (!toggle) return;
    const id = toggle.dataset.rxToggle;
    rules = saveRegexRules(rules.map(r => (r.id === id ? { ...r, enabled: toggle.checked } : r)));
    render();
    onUpdated?.();
  };

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-close]')) { modal.hidden = true; onUpdated?.(); return; }
    if (e.target.closest?.('[data-rx-reset]')) {
      if (!confirm('恢复默认内置规则？自定义规则将被清空。')) return;
      rules = resetRegexRules();
      showToast?.('已恢复默认正则规则');
      render();
      onUpdated?.();
      return;
    }
    const del = e.target.closest?.('[data-rx-del]');
    if (del) {
      const id = del.dataset.rxDel;
      rules = saveRegexRules(rules.filter(r => r.id !== id));
      render();
      onUpdated?.();
    }
  };

  modal.hidden = false;
  render();
}
