/* Qiban Group Chat Multi-API Acceleration Settings UI. GPL-3.0-or-later. */
import {
  loadGroupPoolConfig,
  saveGroupPoolConfig,
  buildGroupChannelPool,
  resetChannelHealth
} from './qiban_roundtable_pool.js';
import { getSettings } from './settings.js';

let hooks = null;
let overlay = null;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getActiveGroupConversation() {
  const store = hooks?.getStore?.();
  if (!store) return null;
  const conv = store.conversations?.find(c => c.id === store.activeConversationId);
  return conv?.type === 'group' ? conv : null;
}

function getGroupMembers(conv) {
  const store = hooks?.getStore?.();
  if (!store || !conv) return [];
  return (conv.memberIds || [])
    .map(id => store.characters?.find(c => c.id === id))
    .filter(Boolean);
}

function closeModal() {
  if (overlay) {
    overlay.remove();
    overlay = null;
  }
}

function renderModal() {
  closeModal();
  const cfg = loadGroupPoolConfig();
  const settings = getSettings();
  const pool = buildGroupChannelPool(settings, cfg);
  const conv = getActiveGroupConversation();
  const members = getGroupMembers(conv);

  overlay = document.createElement('div');
  overlay.className = 'qgp-overlay';
  overlay.innerHTML = `
    <div class="qgp-sheet" role="dialog" aria-modal="true" aria-label="群聊多 Key 并发加速设置">
      <header class="qgp-head">
        <div>
          <h3>⚡ 群聊多 API 并发与协同加速</h3>
          <small>当前可用通道：<strong>${pool.length}</strong> 条 · 独立 Key 并发 + 429 自动切换 + 静态前缀缓存</small>
        </div>
        <button type="button" class="qgp-close" aria-label="关闭">✕</button>
      </header>
      <div class="qgp-body">
        <div class="qgp-field">
          <label>群聊协同模式</label>
          <select id="qgp-mode">
            <option value="hybrid" ${cfg.coordinationMode === 'hybrid' ? 'selected' : ''}>协同接力加速（推荐：点名多人真并发，接话零阻塞顺接）</option>
            <option value="parallel" ${cfg.coordinationMode === 'parallel' ? 'selected' : ''}>极速全并发（每条消息自动多角色并行回复 + 视角分工）</option>
            <option value="serial" ${cfg.coordinationMode === 'serial' ? 'selected' : ''}>严格串行（省额度：逐条接话，保留缓存与 429 切换）</option>
          </select>
        </div>

        <div class="qgp-row">
          <div class="qgp-field">
            <label>Key 分配策略</label>
            <select id="qgp-strategy">
              <option value="per-character" ${cfg.strategy === 'per-character' ? 'selected' : ''}>按角色绑定独立 Key（推荐，兼顾缓存）</option>
              <option value="round-robin" ${cfg.strategy === 'round-robin' ? 'selected' : ''}>负载均衡轮询</option>
            </select>
          </div>
          <div class="qgp-field qgp-field-sm">
            <label>最大并发数</label>
            <input id="qgp-concurrency" type="number" min="1" max="6" value="${cfg.maxConcurrency}">
          </div>
          <div class="qgp-field qgp-field-sm">
            <label>全并发人数</label>
            <input id="qgp-parallel-count" type="number" min="2" max="4" value="${cfg.autoParallelCount}">
          </div>
        </div>

        <label class="qgp-check">
          <input id="qgp-include-providers" type="checkbox" ${cfg.includeAllProviders ? 'checked' : ''}>
          <span>自动把「模型设置」里已配置的其他 API 提供商一并加入并发池</span>
        </label>

        <div class="qgp-field">
          <label>扩展 API Key 池（一行一个，自动加速多角色并发）</label>
          <textarea id="qgp-extra-keys" rows="4" placeholder="每行填一个 API Key（自动沿用当前模型与地址），例如：\nsk-xxxxxxxxxxxxxxxxxxxx\nsk-yyyyyyyyyyyyyyyyyyyy\n\n高级格式（可选指定不同地址与模型）：\nsk-zzzz | https://api.deepseek.com/v1 | deepseek-chat">${esc(cfg.extraKeysText)}</textarea>
          <small class="qgp-hint">填 2~4 个 Key 时，群里每个角色自动分到专属 Key 并发请求，互不抢限速且各自保持 KV-Cache 命中。</small>
        </div>

        ${members.length ? `
        <div class="qgp-field">
          <label>角色专属通道绑定（可选，默认自动错峰分配）</label>
          <div class="qgp-bindings">
            ${members.map(m => `
              <div class="qgp-bind-row">
                <span>${esc(m.name)}</span>
                <select data-bind-char="${esc(m.id)}">
                  <option value="">自动分配（按角色错峰）</option>
                  ${pool.map(ch => `<option value="${esc(ch.id)}" ${cfg.characterBindings?.[m.id] === ch.id ? 'selected' : ''}>${esc(ch.label)}</option>`).join('')}
                </select>
              </div>
            `).join('')}
          </div>
        </div>` : ''}

        <div class="qgp-pool-preview">
          <strong>当前并发通道清单（${pool.length}）</strong>
          <ul>
            ${pool.map((ch, i) => `<li><span>#${i + 1}</span> ${esc(ch.label)}</li>`).join('')}
          </ul>
        </div>
      </div>
      <footer class="qgp-foot">
        <button type="button" class="qgp-btn qgp-btn-soft" id="qgp-reset-health">重置限速状态</button>
        <button type="button" class="qgp-btn qgp-btn-primary" id="qgp-save">保存并生效</button>
      </footer>
    </div>
  `;

  overlay.addEventListener('click', e => {
    if (e.target === overlay || e.target.closest('.qgp-close')) closeModal();
  });

  overlay.querySelector('#qgp-reset-health')?.addEventListener('click', () => {
    resetChannelHealth();
    hooks?.notice?.('已重置全部多 Key 通道冷却状态。');
  });

  overlay.querySelector('#qgp-save')?.addEventListener('click', () => {
    const nextBindings = { ...(cfg.characterBindings || {}) };
    overlay.querySelectorAll('select[data-bind-char]').forEach(sel => {
      const charId = sel.getAttribute('data-bind-char');
      if (!charId) return;
      if (sel.value) nextBindings[charId] = sel.value;
      else delete nextBindings[charId];
    });
    const saved = saveGroupPoolConfig({
      coordinationMode: overlay.querySelector('#qgp-mode')?.value || 'hybrid',
      strategy: overlay.querySelector('#qgp-strategy')?.value || 'per-character',
      maxConcurrency: Number(overlay.querySelector('#qgp-concurrency')?.value) || 3,
      autoParallelCount: Number(overlay.querySelector('#qgp-parallel-count')?.value) || 2,
      includeAllProviders: Boolean(overlay.querySelector('#qgp-include-providers')?.checked),
      extraKeysText: overlay.querySelector('#qgp-extra-keys')?.value || '',
      characterBindings: nextBindings
    });
    resetChannelHealth();
    const newPool = buildGroupChannelPool(getSettings(), saved);
    updateBadges();
    hooks?.notice?.(`群聊加速已保存：${newPool.length} 条通道就绪（${saved.coordinationMode === 'parallel' ? '极速全并发' : saved.coordinationMode === 'serial' ? '严格串行' : '协同接力加速'}）。`);
    closeModal();
  });

  document.body.appendChild(overlay);
}

function ensureGroupActionBar() {
  const head = document.querySelector('.chat-head');
  if (!head || !head.parentElement) return null;
  let bar = head.parentElement.querySelector('.qgb-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'qgb-bar';
    bar.hidden = true;
    head.insertAdjacentElement('afterend', bar);
  }
  return bar;
}

function updateBadges() {
  const conv = getActiveGroupConversation();
  const cfg = loadGroupPoolConfig();
  const pool = buildGroupChannelPool(getSettings(), cfg);
  const label = `⚡ 并发(${pool.length})`;
  const bar = ensureGroupActionBar();
  if (bar) {
    const shouldHide = !conv;
    if (bar.hidden !== shouldHide) bar.hidden = shouldHide;
    let btn = bar.querySelector('.qgp-head-btn');
    if (conv) {
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'qgb-btn qgp-head-btn';
        btn.addEventListener('click', () => renderModal());
        bar.prepend(btn);
      }
      if (btn.textContent !== label) btn.textContent = label;
    }
  }
  const groupInfoMore = document.getElementById('group-info-more-settings');
  if (groupInfoMore?.parentElement && !groupInfoMore.parentElement.querySelector('.qgp-info-row')) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'group-setting-row group-setting-button qgp-info-row';
    row.innerHTML = '<span>⚡ 多 API Key 并发加速</span><small class="qgp-info-count"></small>';
    row.addEventListener('click', () => renderModal());
    groupInfoMore.parentElement.insertBefore(row, groupInfoMore);
  }
  const infoCount = document.querySelector('.qgp-info-count');
  const nextCount = `${pool.length} 通道 ›`;
  if (infoCount && infoCount.textContent !== nextCount) infoCount.textContent = nextCount;
}

export function initQibanGroupAccel(context) {
  hooks = context;
  if (window.QibanNative) {
    window.QibanNative.openGroupPoolSettings = () => renderModal();
  }
  let timer = 0;
  const scheduleUpdate = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      updateBadges();
    }, 80);
  };
  const obs = new MutationObserver(scheduleUpdate);
  obs.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('fritia-next-chat-store-updated', scheduleUpdate);
  document.addEventListener('fritia-settings-updated', scheduleUpdate);
  updateBadges();
}
