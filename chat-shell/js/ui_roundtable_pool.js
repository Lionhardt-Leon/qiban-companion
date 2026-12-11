/* Native Kelivo-themed Roundtable Multi-API Pool settings modal (zero DOM observers, zero direct storage/fetch). */

import {
  buildGroupChannelPool, loadGroupPoolConfig, resetChannelHealth, saveGroupPoolConfig
} from '../adapter/roundtable-pool.js';
import { getAdvancedSettings, getSettings, saveAdvancedSettings } from './settings.js';
import { escapeHtml } from './markdown.js';

export function getGroupPoolChannelCount() {
  return buildGroupChannelPool(getSettings(), loadGroupPoolConfig()).length;
}

export function openRoundtablePoolModal(modal, { getStore, getActiveConv, onUpdated, showToast } = {}) {
  if (!modal) return;
  const render = () => {
    const cfg = loadGroupPoolConfig();
    const settings = getSettings();
    const adv = getAdvancedSettings();
    const pool = buildGroupChannelPool(settings, cfg);
    const store = getStore?.(), conv = getActiveConv?.();
    const members = conv?.type === 'group'
      ? (conv.memberIds || []).map(id => (store?.characters || []).find(c => c.id === id)).filter(Boolean)
      : [];

    const bindingsHtml = members.length ? `<section class="card-section">
      <h3>角色专属通道绑定（默认按角色错峰保缓存）</h3>
      ${members.map(m => `<div class="provider-item"><strong style="font-size:13px">${escapeHtml(m.name)}</strong>
        <select data-bind-char="${escapeHtml(m.id)}" class="pool-bind-sel">
          <option value="">自动分配</option>
          ${pool.map(ch => `<option value="${escapeHtml(ch.id)}" ${cfg.characterBindings?.[m.id] === ch.id ? 'selected' : ''}>${escapeHtml(ch.label)}</option>`).join('')}
        </select></div>`).join('')}
    </section>` : '';

    const poolRows = pool.map((ch, i) => `<div class="hint-text">#${i + 1} · ${escapeHtml(ch.label)}</div>`).join('');

    modal.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="群聊多通道并发池">
      <div class="sheet-head">
        <div><h2>⚡ 群聊多通道并发池</h2><p class="hint-text">当前可用通道 ${pool.length} 条 · 独立 Key 并发 + 429 冷却切换 + KV-Cache 粘性</p></div>
        <button type="button" class="btn" data-close>关闭</button>
      </div>
      <div class="sheet-body">
        <section class="card-section">
          <h3>并发调度策略</h3>
          <label class="field-label">群聊协同模式
            <select id="rp-mode">
              <option value="hybrid" ${cfg.coordinationMode === 'hybrid' ? 'selected' : ''}>协同接力加速（推荐：点名多人并发，自然接话）</option>
              <option value="parallel" ${cfg.coordinationMode === 'parallel' ? 'selected' : ''}>极速全并发（未点名也自动多角色并行分工）</option>
              <option value="serial" ${cfg.coordinationMode === 'serial' ? 'selected' : ''}>严格串行（省额度，保留 429 自动故障转移）</option>
            </select>
          </label>
          <div class="group-num-row">
            <label class="field-label">分配策略
              <select id="rp-strategy">
                <option value="per-character" ${cfg.strategy === 'per-character' ? 'selected' : ''}>按角色绑定独立通道（推荐保缓存）</option>
                <option value="round-robin" ${cfg.strategy === 'round-robin' ? 'selected' : ''}>负载均衡轮询</option>
              </select>
            </label>
            <label class="field-label">最大并发数（1–6）<input id="rp-conc" type="number" min="1" max="6" value="${cfg.maxConcurrency}"></label>
            <label class="field-label">全并发人数（2–4）<input id="rp-pcount" type="number" min="2" max="4" value="${cfg.autoParallelCount}"></label>
          </div>
          <label class="row-inline" style="font-size:13px"><input id="rp-inc-prov" type="checkbox" ${cfg.includeAllProviders ? 'checked' : ''}> 自动纳入「设置」中已配置的其他对话模型提供商</label>
        </section>

        <section class="card-section">
          <h3>扩展 API Key 池（一行一个）</h3>
          <textarea id="rp-keys" rows="4" class="pool-textarea" placeholder="sk-xxxx\nsk-yyyy | https://api.deepseek.com/v1 | deepseek-chat"></textarea>
          <p class="hint-text">支持纯 Key（自动沿用当前地址与模型），或 <code>Key | BaseURL | Model</code> 指定独立通道。</p>
        </section>

        ${bindingsHtml}

        <section class="card-section">
          <h3>圆桌预算与接话率（fritia_advanced_settings）</h3>
          <div class="group-num-row">
            <label class="field-label">接话概率（0–1）<input id="rp-rate" type="number" min="0" max="1" step="0.05" value="${adv.roundtableFollowUpRate}"></label>
            <label class="field-label">3 分钟发言上限（1–500）<input id="rp-call-lim" type="number" min="1" max="500" value="${adv.roundtableCallLimit}"></label>
            <label class="field-label">3 分钟 Token 上限<input id="rp-tok-lim" type="number" min="1000" max="20000000" step="100000" value="${adv.roundtableTokenHardLimit}"></label>
          </div>
        </section>

        <section class="card-section">
          <h3>当前并发通道清单（${pool.length}）</h3>
          ${poolRows || '<p class="hint-text">尚未检测到可用通道，请先在设置中配置对话模型。</p>'}
        </section>

        <div class="row-inline">
          <button type="button" class="btn" id="rp-reset">重置限速冷却</button>
          <button type="button" class="btn btn-primary" id="rp-save">保存并生效</button>
        </div>
      </div>
    </div>`;

    const q = sel => modal.querySelector(sel);
    q('#rp-keys').value = cfg.extraKeysText || '';
    q('[data-close]').onclick = () => { modal.hidden = true; };
    q('#rp-reset').onclick = () => { resetChannelHealth(); showToast?.('已重置全部多通道限速冷却状态'); };
    q('#rp-save').onclick = () => {
      const nextBindings = { ...(cfg.characterBindings || {}) };
      modal.querySelectorAll('[data-bind-char]').forEach(sel => {
        const cid = sel.dataset.bindChar;
        if (!cid) return;
        if (sel.value) nextBindings[cid] = sel.value; else delete nextBindings[cid];
      });
      const saved = saveGroupPoolConfig({
        coordinationMode: q('#rp-mode').value,
        strategy: q('#rp-strategy').value,
        maxConcurrency: Number(q('#rp-conc').value) || 3,
        autoParallelCount: Number(q('#rp-pcount').value) || 2,
        includeAllProviders: q('#rp-inc-prov').checked,
        extraKeysText: q('#rp-keys').value || '',
        characterBindings: nextBindings
      });
      saveAdvancedSettings({
        roundtableFollowUpRate: Number(q('#rp-rate').value),
        roundtableCallLimit: Number(q('#rp-call-lim').value),
        roundtableTokenHardLimit: Number(q('#rp-tok-lim').value)
      });
      resetChannelHealth();
      const count = buildGroupChannelPool(getSettings(), saved).length;
      modal.hidden = true;
      onUpdated?.();
      showToast?.(`多通道并发池已保存：${count} 条通道就绪`);
    };
  };

  modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
  modal.hidden = false;
  render();
}
