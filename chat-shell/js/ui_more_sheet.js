/* Kelivo bottom 9-grid function drawer for header "⋯ 更多" button (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { iconSvg } from './ui_icons.js';

export function openMoreSheet(modal, {
  conv = null,
  character = null,
  hasSummary = false,
  mcpActive = false,
  poolChannels = 1,
  actions = {}
} = {}) {
  if (!modal) return;
  const isGroup = conv?.type === 'group';
  const isAssist = conv?.mode === 'assistant';
  const title = isGroup ? (conv?.title || '群聊功能') : (character?.name || conv?.title || '更多功能');

  const items = isGroup ? [
    { key: 'groupVideo', icon: 'video', label: '群视频通话' },
    { key: 'groupPool', icon: 'bolt', label: `并发池 (${poolChannels})` },
    { key: 'groupTts', icon: 'volume', label: '群聊多音色' },
    { key: 'inspector', icon: 'radar', label: '发包与透视' },
    { key: 'regex', icon: 'regex', label: '正则规则' },
    { key: 'webdav', icon: 'cloud', label: 'WebDAV同步' },
    { key: 'editContact', icon: 'sliders', label: '群聊设置' },
    { key: 'settings', icon: 'settings', label: '设置与外观' }
  ] : [
    { key: 'inspector', icon: 'radar', label: '发包与透视' },
    { key: 'kb', icon: 'book', label: '智能知识库' },
    { key: 'memory', icon: 'brain', label: '智能长期记忆' },
    ...(isAssist ? [] : [{ key: 'stickers', icon: 'smile', label: '表情包管理' }]),
    { key: 'threads', icon: 'history', label: '多会话 / 分支' },
    { key: 'regex', icon: 'regex', label: '正则规则' },
    { key: 'summary', icon: 'compress', label: '手动压缩摘要', dot: hasSummary },
    { key: 'mcp', icon: 'plug', label: 'MCP 工具', dot: mcpActive },
    { key: 'webdav', icon: 'cloud', label: 'WebDAV同步' },
    { key: 'editContact', icon: 'edit', label: '角色人设' },
    { key: 'settings', icon: 'settings', label: '设置与外观' }
  ];

  modal.innerHTML = `<div class="sheet-panel more-sheet" role="dialog" aria-label="更多功能">
    <div class="sheet-head">
      <h2>${escapeHtml(title)}</h2>
      <button type="button" class="btn" data-more-close>关闭</button>
    </div>
    <div class="sheet-body">
      <div class="more-grid">${items.map(it => `<button type="button" class="more-tile" data-more-act="${it.key}">
        <span class="more-tile-icon">${iconSvg(it.icon, 22)}${it.dot ? '<span class="more-dot"></span>' : ''}</span>
        <span class="more-tile-label">${escapeHtml(it.label)}</span>
      </button>`).join('')}</div>
    </div>
  </div>`;

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-more-close]')) { modal.hidden = true; return; }
    const tile = e.target.closest?.('[data-more-act]');
    if (!tile) return;
    const key = tile.dataset.moreAct;
    modal.hidden = true;
    actions[key]?.();
  };
  modal.hidden = false;
}
