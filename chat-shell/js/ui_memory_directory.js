/* High-Density Memory Directory, Rollout Vault & Bond Diary sheet (zero innerHTML, zero fetch/localStorage). */

import { loadAppStore } from './storage.js';
import { flushNativeSettings } from './settings.js';
import { isSoulConversation, loadSoulPrefs, loadSoulVault, personaIdOf, saveSoulPrefs } from './soul_store.js';
import { deletePersonaRollout, runManualFusion, saveUserDirectoryEdit, undoLastDirectoryFusion } from './memory_fusion.js';
import { countUnreadDiaries, generateBondDiary, listBondDiaries, markDiaryRead, shareDiaryToConversation } from './bond_diary.js';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const btn = (cls, text, onClick, disabled = false) => {
  const b = Object.assign(el('button', cls, text), { type: 'button', disabled });
  if (onClick) b.onclick = onClick;
  return b;
};

export function openMemoryDirectoryModal(modal, { getStore, getActiveConv, getCharacter, onStore, onBack, showToast } = {}) {
  if (!modal) return;
  let editingDir = false, busyText = '', statusNote = '';
  const expandedRollouts = new Set();

  const getCtx = () => {
    const store = getStore?.() || loadAppStore();
    const conv = getActiveConv?.() || (store.conversations || []).find(c => c.id === store.activeConversationId) || null;
    const ch = getCharacter?.() || (conv?.type === 'private' ? (store.characters || []).find(c => c.id === conv.memberIds?.[0]) || null : null);
    return { store, conv, ch, pid: personaIdOf(ch) || String(conv?.memberIds?.[0] || '') };
  };

  const render = () => {
    const { store, conv, ch, pid } = getCtx();
    const prefs = loadSoulPrefs();
    const bucket = pid ? (loadSoulVault().personas?.[pid] || {}) : {};
    const dir = bucket.directory && typeof bucket.directory === 'object' ? bucket.directory : null;
    const rollouts = [...(Array.isArray(bucket.rollouts) ? bucket.rollouts : [])]
      .sort((a, b) => (Number(b?.createdAt) || 0) - (Number(a?.createdAt) || 0));
    const pendingCount = rollouts.filter(r => r && r.isolated !== true && r.fused !== true).length;
    const diaries = listBondDiaries(pid), unreadCount = countUnreadDiaries(pid);
    const busy = Boolean(busyText);

    const panel = el('div', 'sheet-panel sheet-wide');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '记忆总目录与羁绊手信');
    const head = el('div', 'sheet-head'), headLeft = el('div', 'row-inline');
    if (onBack) headLeft.appendChild(btn('btn', '← 记忆库', () => onBack(), busy));
    headLeft.appendChild(el('h2', '', `总目录与手信 · ${ch?.name || '当前角色'}`));
    head.append(headLeft, btn('btn', '完成', () => { modal.hidden = true; }, busy));

    const body = el('div', 'sheet-body');
    if (busyText) body.appendChild(el('div', 'status-banner', busyText));
    if (statusNote) body.appendChild(el('div', 'status-banner', statusNote));

    // Section 1: High-density Directory + Manual Fusion + Recall Toggle
    const dirSec = el('section', 'card-section soul-facet-sec');
    const dHead = el('div', 'rule-head'), dTitle = el('div', 'row-inline'), dActs = el('div', 'row-inline');
    dTitle.append(el('h3', '', '高密度总目录'), el('span', 'conv-item-badge', `v${dir?.rev || 0}`));
    if (dir?.editedByUser) dTitle.appendChild(el('span', 'soul-src-badge is-locked', '用户修订'));
    dActs.appendChild(btn('btn btn-primary', `立即整理（待融合 ${pendingCount} 份）`, async () => {
      if (!pid) return showToast?.('未识别当前角色');
      if (!pendingCount) return showToast?.('暂无待融合的主线卷宗');
      busyText = '正在融合主线卷宗并重写高密度总目录…'; statusNote = ''; render();
      try {
        const res = await runManualFusion({ pid, character: ch });
        statusNote = res.ran
          ? `整理完成：已融合 ${res.fusedRolloutIds.length} 份卷宗，总目录升至 v${res.directory.rev}（下个纪元边界自动并入前缀）。`
          : `整理未写入：${res.reason || '校验未通过，已原子回滚'}`;
      } catch (err) { statusNote = `整理失败：${err?.message || err}`; }
      finally { busyText = ''; render(); }
    }, busy));
    if (!editingDir) dActs.appendChild(btn('btn', '编辑目录', () => { editingDir = true; render(); }, busy));
    if (dir?.prevText) {
      dActs.appendChild(btn('btn', '撤销上次融合', () => {
        const restored = undoLastDirectoryFusion(pid);
        if (restored) { statusNote = `已撤销上次融合并恢复旧版总目录（v${restored.rev}）。`; showToast?.('已恢复旧版总目录'); }
        render();
      }, busy));
    }
    dHead.append(dTitle, dActs);
    dirSec.appendChild(dHead);

    if (editingDir) {
      const form = el('form', 'soul-edit-box');
      const ta = Object.assign(el('textarea', 'soul-field-input'), { rows: 8, maxLength: 1200, placeholder: '编辑高密度总目录（保留 6 个小标题效果最佳）…', value: dir?.text || '' });
      const row = el('div', 'row-inline');
      row.append(Object.assign(el('button', 'btn btn-primary', '保存修订'), { type: 'submit' }), btn('btn', '取消', () => { editingDir = false; render(); }));
      form.onsubmit = e => {
        e.preventDefault();
        if (!pid) return;
        saveUserDirectoryEdit(pid, ta.value);
        editingDir = false; statusNote = '总目录修订已保存（已标为手动修订，后续融合将尽量保留你的原话）。'; render();
      };
      form.append(ta, row);
      dirSec.appendChild(form);
    } else {
      dirSec.appendChild(el('div', 'soul-dir-body', dir?.text || '暂无总目录。累计 4 份主线卷宗或间隔 7 天后自动后台融合，也可随时点击「立即整理」。'));
    }

    const toggleWrap = el('label', 'soul-toggle-row');
    const recallChk = Object.assign(document.createElement('input'), { type: 'checkbox', checked: prefs.recallTool === true, disabled: busy });
    recallChk.onchange = () => {
      saveSoulPrefs({ recallTool: recallChk.checked });
      flushNativeSettings();
      showToast?.(recallChk.checked ? '已开启主动查档（仅伴侣私聊生效）' : '已关闭主动查档');
      render();
    };
    const toggleTxt = el('div', 'soul-epoch-meta');
    toggleTxt.append(el('strong', '', `主动查档工具：${prefs.recallTool ? '已开启' : '默认关闭'}`), el('span', 'hint-text', '默认关，开启后允许 AI 主动翻几个月前的卷宗（办公模式禁用）。'));
    toggleWrap.append(recallChk, toggleTxt);
    dirSec.appendChild(toggleWrap);
    body.appendChild(dirSec);

    // Section 2: Session Rollout Vault
    const rollSec = el('section', 'card-section soul-facet-sec');
    rollSec.appendChild(el('h3', '', `会话卷宗库 (${rollouts.length})`));
    if (!rollouts.length) rollSec.appendChild(el('p', 'hint-text', '暂无归档卷宗。伴侣私聊产生足够轮次或压缩上下文后将自动沉淀。'));
    for (const r of rollouts) {
      const card = el('article', 'soul-rollout-card'), rHead = el('div', 'rule-head'), meta = el('div', 'row-inline'), acts = el('div', 'row-inline');
      const isOpen = expandedRollouts.has(r.id);
      meta.append(
        el('strong', 'soul-mem-title', r.title || '未命名卷宗'),
        el('span', 'conv-item-badge', r.date || '未知日期'),
        el('span', `soul-src-badge ${r.fused ? 'is-locked' : ''}`, r.fused ? '已融合' : '待融合')
      );
      if (r.isolated) meta.appendChild(el('span', 'soul-mini-tag is-parallel', '番外'));
      acts.append(
        btn('btn', isOpen ? '收起' : '详情', () => { isOpen ? expandedRollouts.delete(r.id) : expandedRollouts.add(r.id); render(); }),
        btn('btn btn-danger', '删', () => {
          if (!confirm(`确定删除卷宗「${r.title || r.id}」？`)) return;
          deletePersonaRollout(pid, r.id); expandedRollouts.delete(r.id); statusNote = '已删除该会话卷宗。'; render();
        }, busy)
      );
      rHead.append(meta, acts); card.appendChild(rHead);
      if (Array.isArray(r.tags) && r.tags.length) {
        const tagRow = el('div', 'soul-tag-row');
        r.tags.forEach(t => tagRow.appendChild(el('span', 'conv-item-badge', `#${t}`)));
        card.appendChild(tagRow);
      }
      if (isOpen) {
        const det = el('div', 'soul-rollout-detail');
        if (r.mood) det.appendChild(el('div', 'hint-text', `心情底色：${r.mood}`));
        det.appendChild(el('p', 'soul-mem-body', r.summary || '（无摘要）'));
        if (Array.isArray(r.moments) && r.moments.length) det.appendChild(el('div', 'soul-mem-why', `瞬间：${r.moments.join('；')}`));
        card.appendChild(det);
      }
      rollSec.appendChild(card);
    }
    body.appendChild(rollSec);

    // Section 3: Bond Diaries
    const diarySec = el('section', 'card-section soul-facet-sec');
    const dyHead = el('div', 'rule-head'), dyTitle = el('div', 'row-inline');
    dyTitle.appendChild(el('h3', '', `羁绊手信 (${diaries.length})`));
    if (unreadCount) dyTitle.appendChild(el('span', 'soul-unread-badge', `${unreadCount} 未读`));
    dyHead.append(dyTitle, btn('btn btn-primary', '✍ 写一封近况手信', async () => {
      if (!pid) return showToast?.('未识别当前角色');
      busyText = `正在请 ${ch?.name || '角色'} 写一封近况手信…`; statusNote = ''; render();
      try {
        const res = await generateBondDiary({ character: ch, pid });
        statusNote = res.ok ? `已收到 ${res.weekKey} 的近况手信（仅保存于手信箱，未自动插入聊天）。` : `生成未完成：${res.reason || '请稍后重试'}`;
      } catch (err) { statusNote = `生成失败：${err?.message || err}`; }
      finally { busyText = ''; render(); }
    }, busy));
    diarySec.appendChild(dyHead);
    if (!diaries.length) diarySec.appendChild(el('p', 'hint-text', '暂无羁绊手信。每周累计 ≥3 份主线卷宗时静默生成，也可点击上方按钮随时写一封。'));
    for (const d of diaries) {
      const card = el('article', 'soul-diary-card'), cHead = el('div', 'rule-head'), cMeta = el('div', 'row-inline'), cActs = el('div', 'row-inline');
      if (d.unread) cMeta.appendChild(el('span', 'soul-unread-dot'));
      cMeta.append(el('strong', 'soul-mem-title', `${d.weekKey || '近况'} · ${d.date || ''}`));
      if (d.unread) cActs.appendChild(btn('btn', '标记已读', () => { markDiaryRead(pid, d.id); render(); }));
      cActs.appendChild(btn('btn', '分享到聊天', () => {
        if (!conv || !isSoulConversation(conv)) return showToast?.('请先切回伴侣私聊会话后再分享手信');
        markDiaryRead(pid, d.id);
        const shared = shareDiaryToConversation(store, conv.id, ch, d);
        if (shared?.store) { onStore?.(shared.store); showToast?.('已分享到当前聊天末尾'); statusNote = '已追加至当前会话末尾（未改写历史前缀）。'; render(); }
      }, busy));
      cHead.append(cMeta, cActs);
      const bodyP = el('p', 'soul-mem-body', d.text || '');
      if (d.unread) bodyP.onclick = () => { markDiaryRead(pid, d.id); render(); };
      card.append(cHead, bodyP);
      diarySec.appendChild(card);
    }
    body.appendChild(diarySec);

    panel.append(head, body);
    modal.replaceChildren(panel);
  };

  modal.onclick = e => { if (e.target === modal && !busyText) modal.hidden = true; };
  modal.hidden = false;
  render();
}
