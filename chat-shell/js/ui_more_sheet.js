/* Unified "角色与灵魂" 3-group bottom drawer replacing dual native + web More menus (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { countUnreadDiaries } from './bond_diary.js';
import { loadMcpConfig, shouldEnableMcpForConversation } from './mcp_client.js';
import { personaIdOf } from './soul_store.js';
import { iconSvg } from './ui_icons.js';
import { openStateCardPanel } from './ui_state_card.js';
import { openMemoryArchiveModal } from './ui_memory_archive.js';
import { openMemoryDirectoryModal } from './ui_memory_directory.js';
import { openCompanionMemoryModal } from './ui_companion_memory_modal.js';
import { openCompanionRemindersModal } from './ui_companion_reminders_modal.js';
import { getGroupPoolChannelCount } from './ui_roundtable_pool.js';

export function buildMoreGroups({
  conv = null,
  hasSummary = false,
  mcpActive = false,
  unreadDiaries = 0,
  poolChannels = 1
} = {}) {
  const isGroup = conv?.type === 'group';
  const isRpg = conv?.mode === 'rpg';
  if (isRpg) {
    return [
      {
        id: 'rpg',
        title: '剧本与世界',
        items: [
          { key: 'rpgStudio', icon: 'sliders', label: '剧本工作台' },
          { key: 'rpgStatus', icon: 'card', label: '状态与行囊' },
          { key: 'rpgWorld', icon: 'book', label: '世界志与人物志' },
          { key: 'rpgArchiveAct', icon: 'sparkles', label: '归档本幕' }
        ]
      },
      {
        id: 'tools',
        title: '会话与蓝图',
        items: [
          { key: 'summary', icon: 'compress', label: '手动压缩摘要', dot: hasSummary },
          { key: 'rpgExport', icon: 'cloud', label: '导出蓝图' },
          { key: 'regex', icon: 'regex', label: '正则规则' },
          { key: 'mcp', icon: 'plug', label: 'MCP 工具', dot: mcpActive },
          { key: 'inspector', icon: 'radar', label: '发包与透视' }
        ]
      }
    ];
  }
  if (isGroup) {
    return [
      {
        id: 'stage',
        title: '舞台与通话',
        items: [
          { key: 'groupVoice', icon: 'phone', label: '群语音通话' },
          { key: 'groupVideo', icon: 'video', label: '群视频通话' },
          { key: 'groupTts', icon: 'shield', label: '通话防外放设置' }
        ]
      },
      {
        id: 'group',
        title: '群聊配置',
        items: [
          { key: 'groupPool', icon: 'bolt', label: `并发池 (${poolChannels})` },
          { key: 'editContact', icon: 'sliders', label: '群聊设置' }
        ]
      },
      {
        id: 'tools',
        title: '会话工具',
        items: [
          { key: 'regex', icon: 'regex', label: '正则规则' },
          { key: 'inspector', icon: 'radar', label: '发包与透视' },
          { key: 'webdav', icon: 'cloud', label: 'WebDAV 同步' }
        ]
      }
    ];
  }
  if (conv?.mode === 'assistant') {
    return [
      {
        id: 'assistant',
        title: '效率助理',
        items: [
          { key: 'assistTasks', icon: 'calendar', label: '计划与备忘录' },
          { key: 'assistMemory', icon: 'bookmark', label: '助理长期记忆' },
          { key: 'assistKb', icon: 'folder', label: '文件夹知识库' },
          { key: 'editContact', icon: 'edit', label: '办公提示词' }
        ]
      },
      {
        id: 'tools',
        title: '会话工具',
        items: [
          { key: 'newThread', icon: 'plus', label: '开启新对话' },
          { key: 'threads', icon: 'history', label: '多会话/分支' },
          { key: 'summary', icon: 'compress', label: '手动压缩摘要', dot: hasSummary },
          { key: 'mcp', icon: 'plug', label: 'MCP 工具', dot: mcpActive },
          { key: 'inspector', icon: 'radar', label: '发包与透视' }
        ]
      }
    ];
  }
  return [
    {
      id: 'stage',
      title: '舞台与通话',
      items: [
        { key: 'gal', icon: 'sparkles', label: '面对面 2D/3D' },
        { key: 'voiceCall', icon: 'phone', label: '语音通话' },
        { key: 'callAudio', icon: 'shield', label: '通话防外放设置' },
        { key: 'importPortrait', icon: 'image', label: '导入立绘' }
      ]
    },
    {
      id: 'soul',
      title: '伴侣灵魂',
      items: [
        { key: 'stateCard', icon: 'card', label: '状态卡' },
        { key: 'memoryArchive', icon: 'brain', label: '情绪印象档案' },
        { key: 'memoryDirectory', icon: 'mail', label: '总目录与羁绊手信', dot: unreadDiaries > 0 },
        { key: 'companionMemory', icon: 'shield', label: '伴侣白盒记忆体检' },
        { key: 'companionReminders', icon: 'calendar', label: '伴侣轻提醒' },
        { key: 'kb', icon: 'book', label: '知识库' },
        { key: 'editContact', icon: 'edit', label: '角色人设' }
      ]
    },
    {
      id: 'tools',
      title: '会话工具',
      items: [
        { key: 'newThread', icon: 'plus', label: '开启新对话' },
        { key: 'threads', icon: 'history', label: '多会话/分支' },
        ...(conv?.mode !== 'assistant' ? [{ key: 'startParallelRpg', icon: 'sparkles', label: '开启平行 RPG 剧本' }] : []),
        { key: 'summary', icon: 'compress', label: '手动压缩摘要', dot: hasSummary },
        { key: 'regex', icon: 'regex', label: '正则规则' },
        { key: 'stickers', icon: 'smile', label: '表情包管理' },
        { key: 'mcp', icon: 'plug', label: 'MCP 工具', dot: mcpActive },
        { key: 'inspector', icon: 'radar', label: '发包与透视' }
      ]
    }
  ];
}

export function openMoreSheet(modal, {
  conv = null,
  character = null,
  hasSummary = false,
  mcpActive = false,
  unreadDiaries = 0,
  poolChannels = 1,
  actions = {}
} = {}) {
  if (!modal) return;
  const isGroup = conv?.type === 'group', isRpg = conv?.mode === 'rpg';
  const name = isGroup ? (conv?.title || '圆桌群聊') : (isRpg ? (conv?.title || 'RPG 剧本') : (character?.name || conv?.title || '当前角色'));
  const title = isGroup ? `群聊与工具 · ${name}` : (isRpg ? `剧本与世界 · ${name}` : `角色与灵魂 · ${name}`);
  const groups = buildMoreGroups({ conv, hasSummary, mcpActive, unreadDiaries, poolChannels });

  modal.innerHTML = `<div class="sheet-panel more-sheet" role="dialog" aria-label="角色与灵魂">
    <div class="sheet-head">
      <h2>${escapeHtml(title)}</h2>
      <div class="row-inline">
        <button type="button" class="btn" data-more-act="settings">设置</button>
        <button type="button" class="btn" data-more-close>关闭</button>
      </div>
    </div>
    <div class="sheet-body">
      ${groups.map(g => `<section class="more-group" data-more-group="${g.id}">
        <h3 class="more-group-title">${escapeHtml(g.title)}</h3>
        <div class="more-grid more-grid-4">${g.items.map(it => `<button type="button" class="more-tile" data-more-act="${it.key}">
          <span class="more-tile-icon">${iconSvg(it.icon, 20)}${it.dot ? '<span class="more-dot"></span>' : ''}</span>
          <span class="more-tile-label">${escapeHtml(it.label)}</span>
        </button>`).join('')}</div>
      </section>`).join('')}
    </div>
  </div>`;

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-more-close]')) {
      e.stopPropagation?.();
      modal.hidden = true;
      return;
    }
    const tile = e.target.closest?.('[data-more-act]');
    if (!tile) return;
    e.stopPropagation?.();
    const key = tile.dataset.moreAct;
    modal.hidden = true;
    actions[key]?.();
  };
  modal.hidden = false;
}

export function createMoreDrawerOpener({
  moreModal, kbModal, getStore, getActiveConv, getCharacter, onStore, showToast,
  openKb, openGal, openThreads, onNewThread, openSummary, openRegex, openStickers,
  openMcp, openInspector, openWebDav, openSettings, openGroupCall, openGroupPool,
  openGroupTts, openGroupSheet, openContactSheet, openRpgStudio, openRpgStatus,
  openRpgWorld, onRpgArchiveAct, onRpgExport, onStartParallelRpg,
  openAssistTasks, openAssistMemory, openAssistKb
}) {
  const openArchive = () => openMemoryArchiveModal(kbModal, {
    getStore, getActiveConv, getCharacter, onStore, onBack: () => openKb('memory'), showToast
  });
  const openDirectory = () => openMemoryDirectoryModal(kbModal, {
    getStore, getActiveConv, getCharacter, onStore, onBack: () => openKb('memory'), showToast
  });
  const openCompanionMemory = () => openCompanionMemoryModal(
    (typeof document !== 'undefined' && document.getElementById('companion-memory-modal')) || kbModal,
    { getStore, getActiveConv, getCharacter, onStore, showToast }
  );
  const openCompanionReminders = () => openCompanionRemindersModal(
    (typeof document !== 'undefined' && document.getElementById('companion-reminders-modal')) || kbModal,
    { getStore, getActiveConv, getCharacter, showToast }
  );
  const openCallAudio = () => {
    void window.QibanNative?.openCallTheme?.()
      .then(res => { if (res?.supported === false) openGroupTts(); })
      .catch(() => openGroupTts());
  };
  const openImportPortrait = () => {
    if (!window.QibanNative?.available) return showToast?.('仅移动端本地容器支持导入立绘素材包');
    void window.QibanNative.call('importPortraits').catch(e => showToast?.(e?.message || '无法打开立绘导入'));
  };
  return () => {
    const c = getActiveConv(), ch = getCharacter(), pid = personaIdOf(ch) || ch?.id || '';
    openMoreSheet(moreModal, {
      conv: c, character: ch, hasSummary: Boolean(c?.qibanContextSummary?.trim()),
      mcpActive: Boolean(c?.type === 'private' && shouldEnableMcpForConversation(c, loadMcpConfig())),
      unreadDiaries: c?.type === 'private' && c?.mode === 'companion' && pid ? countUnreadDiaries(pid) : 0,
      poolChannels: getGroupPoolChannelCount(),
      actions: {
        gal: () => void openGal(),
        voiceCall: () => void window.QibanNative?.startCall?.({ mode: 'full' }).catch(e => showToast?.(e?.message || '无法发起语音通话')),
        callAudio: openCallAudio, importPortrait: openImportPortrait,
        stateCard: () => { const r = openStateCardPanel(); if (!r.ok && r.reason) showToast?.(r.reason); },
        memoryArchive: openArchive, memoryDirectory: openDirectory,
        companionMemory: openCompanionMemory, companionReminders: openCompanionReminders, kb: () => openKb('kb'),
        newThread: onNewThread, threads: openThreads, summary: openSummary, regex: openRegex,
        stickers: openStickers, mcp: openMcp, inspector: openInspector, webdav: openWebDav, settings: openSettings,
        groupVoice: () => openGroupCall('voice'), groupVideo: () => openGroupCall('video'),
        groupPool: openGroupPool, groupTts: openGroupTts,
        rpgStudio: openRpgStudio, rpgStatus: openRpgStatus, rpgWorld: openRpgWorld,
        rpgArchiveAct: onRpgArchiveAct, rpgExport: onRpgExport, startParallelRpg: onStartParallelRpg,
        assistTasks: openAssistTasks, assistMemory: openAssistMemory, assistKb: openAssistKb,
        editContact: () => { if (c?.type === 'group') openGroupSheet(c); else openContactSheet(ch); }
      }
    });
  };
}
