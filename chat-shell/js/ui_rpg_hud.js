/* RPG mini HUD bar, missing-state backfill button, compact skin menu, 4-skin atmosphere sync & floating deltas (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { getConversationMessages, saveAppStore } from './storage.js';
import { flushNativeSettings } from './settings.js';
import { RPG_SKINS, exportCampaignBlueprintJson } from './rpg_schema.js';
import { applyRpgPatchToMessage, deriveRpgState, hasMissingRpgState, rebaseRpgState } from './rpg_state.js';
import { backfillRpgStateWithAi, ensureRpgEpoch } from './rpg_prompt.js';
import { resolveRpgContext, upsertRpgCampaign, upsertRpgSlot } from './rpg_store.js';
import { computeRpgAtmosphere, diffRpgStates } from './rpg_dice.js';
import { handleHudPanelClick, renderHudBagTab, renderHudChronicleTab, renderHudStatusTab } from './ui_rpg_hud_panel.js';

const uiState = { open: false, tab: 'status', duoSide: 'partner', editKey: '', convId: '', backfilling: false };
const lastSnapByConv = new Map();
let lastRenderCtx = null;

const playTaptic = (cue = 'tick', extra = {}) => { void globalThis.window?.QibanNative?.playTaptic?.(cue, extra); };
const barRatio = (f, val) => Math.max(0, Math.min(1, (Number(val) - (f.min ?? 0)) / Math.max(1, (f.max ?? 100) - (f.min ?? 0))));

export function syncRpgVisualState(rootEl, atmoEl, { conv = null, campaign = null, state = null } = {}) {
  if (!rootEl) return { active: false };
  if (!conv || conv.mode !== 'rpg' || !campaign) {
    for (const a of ['data-rpg-skin', 'data-rpg-ambient', 'data-rpg-danger', 'data-rpg-warmth']) rootEl.removeAttribute(a);
    if (atmoEl) atmoEl.hidden = true;
    return { active: false };
  }
  const atmo = computeRpgAtmosphere({ campaign, state: state || {} });
  rootEl.setAttribute('data-rpg-skin', atmo.skin);
  rootEl.setAttribute('data-rpg-ambient', atmo.ambientMood);
  if (atmo.lowDanger) rootEl.setAttribute('data-rpg-danger', '1'); else rootEl.removeAttribute('data-rpg-danger');
  if (atmo.highWarmth) rootEl.setAttribute('data-rpg-warmth', '1'); else rootEl.removeAttribute('data-rpg-warmth');
  if (atmoEl) atmoEl.hidden = !atmo.lowDanger && !atmo.highWarmth;
  return { active: true, ...atmo };
}

function spawnFloatingDeltas(barEl, deltas = []) {
  if (!barEl || !deltas.length || typeof document === 'undefined') return;
  let stage = barEl.querySelector('.rpg-delta-stage');
  if (!stage) { stage = document.createElement('div'); stage.className = 'rpg-delta-stage'; barEl.appendChild(stage); }
  deltas.forEach((d, idx) => {
    const el = document.createElement('span');
    el.className = `rpg-float-delta is-${d.kind || 'neutral'}`;
    el.style.animationDelay = `${idx * 90}ms`;
    el.textContent = d.text;
    const done = () => el.remove();
    el.addEventListener('animationend', done, { once: true });
    setTimeout(done, 1750 + idx * 90);
    stage.appendChild(el);
  });
}

export function openRpgHudTab(tab = 'status') {
  uiState.tab = ['status', 'bag', 'chronicle'].includes(tab) ? tab : 'status';
  uiState.open = true;
  playTaptic('reveal');
  if (lastRenderCtx) renderRpgHudBar(lastRenderCtx.barEl, lastRenderCtx.opts);
}

export function renderRpgHudBar(barEl, opts = {}) {
  lastRenderCtx = barEl ? { barEl, opts } : null;
  const { store, conv, onOpenStudio, onStoreMutated, onUpdated, showToast } = opts;
  const rootEl = typeof document === 'undefined' ? null : document.getElementById('app');
  const atmoEl = typeof document === 'undefined' ? null : document.getElementById('rpg-atmosphere');
  const { campaign, slot } = conv?.mode === 'rpg' ? resolveRpgContext(conv) : { campaign: null, slot: null };
  if (!conv || conv.mode !== 'rpg' || !campaign) {
    uiState.open = false; uiState.editKey = ''; uiState.convId = ''; uiState.backfilling = false;
    syncRpgVisualState(rootEl, atmoEl, { conv: null });
    if (barEl) { barEl.hidden = true; barEl.replaceChildren(); }
    return;
  }
  if (uiState.convId !== conv.id) {
    uiState.convId = conv.id; uiState.open = false; uiState.editKey = ''; uiState.duoSide = 'partner'; uiState.backfilling = false;
  }

  const msgs = getConversationMessages(store, conv.id);
  const { state, appliedPatches } = deriveRpgState({ campaign, slot, messages: msgs });
  const atmo = syncRpgVisualState(rootEl, atmoEl, { conv, campaign, state });
  const lastMsg = msgs.at(-1);
  const msgSig = `${msgs.length}:${lastMsg?.id || ''}:${lastMsg?.meta?.swipeIndex ?? 0}:${lastMsg?.status || ''}:${appliedPatches}`;
  const prevSnap = lastSnapByConv.get(conv.id);
  let pendingDeltas = [];
  if (prevSnap && prevSnap.msgSig !== msgSig && lastMsg?.role === 'assistant' && lastMsg.status === 'sent') {
    const diff = diffRpgStates(prevSnap.state, state, campaign.fields);
    pendingDeltas = diff.deltas;
    if (diff.cue) playTaptic(diff.cue);
  }
  lastSnapByConv.set(conv.id, { msgSig, state: structuredClone(state) });
  if (!barEl) return;

  const explicitPinned = (campaign.fields || []).filter(x => x.pinned === true).slice(0, 4);
  const pinned = explicitPinned.length ? explicitPinned : (campaign.fields || []).filter(x => x.type === 'bar' || x.type === 'counter').slice(0, 4);
  const locF = (campaign.fields || []).find(f => f.key === 'location' || /位置|地点|场景|避难所/.test(f.label));
  const clkF = (campaign.fields || []).find(f => f.key === 'clock' || /时辰|时间/.test(f.label));
  const metaText = [locF && state[locF.key], clkF && state[clkF.key]].filter(Boolean).join(' · ');
  const miniChips = pinned.map(f => {
    const v = state[f.key] ?? f.value;
    if (f.type === 'bar') return `<span class="rpg-mini-chip"><span>${escapeHtml(f.label)}</span><span class="rpg-mini-bar-wrap"><span class="rpg-mini-bar-fill rpg-bar-fill" data-color="${escapeHtml(f.color || 'sky')}" style="transform:scaleX(${barRatio(f, v).toFixed(4)})"></span></span><span class="rpg-mini-num">${escapeHtml(String(v))}</span></span>`;
    if (f.type === 'counter') return `<span class="rpg-mini-chip"><span>${escapeHtml(f.label)}</span><span class="rpg-mini-num">${escapeHtml(String(v))}${escapeHtml(f.unit || '')}</span></span>`;
    const str = Array.isArray(v) ? v.slice(0, 2).join('、') : String(v || '—');
    return `<span class="rpg-mini-chip"><span>${escapeHtml(f.label)}</span><span class="rpg-mini-num">${escapeHtml(str.slice(0, 10))}</span></span>`;
  }).join('');

  const missingInfo = hasMissingRpgState(msgs);
  const backfillBtn = missingInfo.missing
    ? `<button type="button" class="rpg-backfill-btn" data-hud-backfill ${uiState.backfilling ? 'disabled' : ''} title="本轮未检测到数值结算，点击轻量补算">${uiState.backfilling ? '补算中…' : '补算'}</button>`
    : '';
  const skinPills = Object.values(RPG_SKINS).map(sk => `<button type="button" class="rpg-skin-pill ${atmo.skin === sk.id ? 'is-active' : ''}" data-hud-skin="${sk.id}">${sk.label}</button>`).join('');
  const skinMenu = `<details class="rpg-skin-menu"><summary class="rpg-skin-trigger">${escapeHtml(RPG_SKINS[atmo.skin]?.label || '皮肤')} ▾</summary><div class="rpg-skin-dropdown">${skinPills}</div></details>`;
  const panelBody = uiState.open ? (uiState.tab === 'status' ? renderHudStatusTab(campaign, state, atmo, uiState) : (uiState.tab === 'bag' ? renderHudBagTab(campaign, state) : renderHudChronicleTab(slot))) : '';

  barEl.hidden = false;
  barEl.innerHTML = `<div class="rpg-hud-mini" data-hud-toggle>
      <div class="rpg-hud-stats">${miniChips || '<span class="rpg-mini-chip">剧本进行中</span>'}${metaText ? `<span class="rpg-mini-meta">${escapeHtml(metaText)}</span>` : ''}</div>
      <div class="rpg-hud-actions">${backfillBtn}<button type="button" class="rpg-hud-expand-btn" data-hud-toggle aria-expanded="${uiState.open}">${uiState.open ? '收起 ▴' : '面板 ▾'}</button></div>
    </div>
    <div class="rpg-ambient-ribbon" aria-hidden="true"></div>
    <div class="rpg-hud-panel" ${uiState.open ? '' : 'hidden'}>
      <div class="rpg-panel-head">
        <div class="rpg-tabs" style="border:none;padding:0">
          <button type="button" class="rpg-tab-btn ${uiState.tab === 'status' ? 'is-active' : ''}" data-hud-tab="status">状态与属性</button>
          <button type="button" class="rpg-tab-btn ${uiState.tab === 'bag' ? 'is-active' : ''}" data-hud-tab="bag">行囊与任务</button>
          <button type="button" class="rpg-tab-btn ${uiState.tab === 'chronicle' ? 'is-active' : ''}" data-hud-tab="chronicle">编年史</button>
        </div>
        ${skinMenu}
      </div>${panelBody}
    </div>`;
  if (pendingDeltas.length) spawnFloatingDeltas(barEl, pendingDeltas);

  const commitEdits = (edits, cue = 'confirm', toast = '') => {
    const rebased = rebaseRpgState({ campaign, slot, messages: msgs, manualEdits: edits });
    upsertRpgSlot({ ...slot, ...rebased });
    flushNativeSettings(); playTaptic(cue);
    if (toast) showToast?.(toast);
    onUpdated?.();
  };

  barEl.onclick = async e => {
    if (e.target.closest?.('[data-hud-backfill]')) {
      e.stopPropagation();
      if (uiState.backfilling || !missingInfo.missing) return;
      uiState.backfilling = true; renderRpgHudBar(barEl, opts);
      try {
        const res = await backfillRpgStateWithAi({ campaign, currentState: state, userText: missingInfo.userMsg?.text || '', assistantText: missingInfo.assistantMsg?.text || '' });
        if (res.patch && Object.keys(res.patch).length) {
          const nextStore = saveAppStore(applyRpgPatchToMessage(store, conv.id, missingInfo.messageId, res.patch));
          uiState.backfilling = false;
          onStoreMutated?.(nextStore);
          showToast?.('已补算本轮状态与数值');
        } else {
          uiState.backfilling = false;
          renderRpgHudBar(barEl, opts);
          showToast?.('本轮暂无可补算的状态变化');
        }
      } catch (err) {
        uiState.backfilling = false; renderRpgHudBar(barEl, opts);
        showToast?.(`补算失败：${err?.message || err}`);
      }
      return;
    }
    if (e.target.closest?.('[data-hud-toggle]') && !e.target.closest?.('.rpg-hud-panel')) {
      uiState.open = !uiState.open; uiState.editKey = ''; playTaptic('reveal'); renderRpgHudBar(barEl, opts); return;
    }
    const tabBtn = e.target.closest?.('[data-hud-tab]');
    if (tabBtn) { uiState.tab = tabBtn.dataset.hudTab; uiState.editKey = ''; playTaptic('tick', { slotIndex: { status: 1, bag: 3, chronicle: 5 }[uiState.tab] || 2 }); renderRpgHudBar(barEl, opts); return; }
    const skinBtn = e.target.closest?.('[data-hud-skin]');
    if (skinBtn) { upsertRpgCampaign({ ...campaign, skin: skinBtn.dataset.hudSkin }, undefined, { markStale: false, syncFts: false }); flushNativeSettings(); playTaptic('tick', { slotIndex: 4 }); onUpdated?.(); return; }
    handleHudPanelClick(e, {
      barEl, campaign, slot, state, uiState, playTaptic, commitEdits, onOpenStudio,
      rerender: () => renderRpgHudBar(barEl, opts),
      onSaveWm: () => {
        const nextSlot = { ...slot, worldMemory: { chronicle: barEl.querySelector('[data-hud-wm="chronicle"]')?.value || '', npcs: barEl.querySelector('[data-hud-wm="npcs"]')?.value || '', milestones: barEl.querySelector('[data-hud-wm="milestones"]')?.value || '' } };
        upsertRpgSlot(nextSlot, undefined, { syncFts: true }); ensureRpgEpoch({ campaign, slot: nextSlot, force: true });
        flushNativeSettings(); playTaptic('confirm'); onUpdated?.(); showToast?.('世界记忆账本已保存并刷新冻结纪元');
      },
      onArchive: () => archiveCurrentRpgAct({ store, conv, onUpdated, showToast })
    });
  };
  barEl.onkeydown = e => {
    if (e.key !== 'Enter') return;
    if (e.target?.matches?.('[data-hud-edit-input]')) { e.preventDefault(); barEl.querySelector('[data-hud-save-key]')?.click(); }
    else if (e.target?.matches?.('[data-hud-add-inp]')) { e.preventDefault(); barEl.querySelector(`[data-hud-add-item="${e.target.dataset.hudAddInp}"]`)?.click(); }
  };
}

export function archiveCurrentRpgAct({ store, conv, onUpdated, showToast } = {}) {
  const { campaign, slot } = resolveRpgContext(conv);
  if (!campaign || !slot) { showToast?.('当前不是 RPG 剧本会话'); return false; }
  const note = prompt('输入本幕归档标题或里程碑摘要（将写入世界编年史并刷新冻结纪元）：');
  if (note == null || !note.trim()) return false;
  const rebased = rebaseRpgState({ campaign, slot, messages: getConversationMessages(store, conv.id) });
  const prevMs = String(slot.worldMemory?.milestones || '').trim(), prevCh = String(slot.worldMemory?.chronicle || '').trim();
  const nextSlot = {
    ...slot, ...rebased,
    worldMemory: { ...slot.worldMemory, milestones: prevMs ? `${prevMs}\n- ${note.trim()}` : `- ${note.trim()}`, chronicle: prevCh ? `${prevCh}\n【本幕归档】${note.trim()}` : `【本幕归档】${note.trim()}` }
  };
  upsertRpgSlot(nextSlot, undefined, { syncFts: true }); ensureRpgEpoch({ campaign, slot: nextSlot, force: true });
  flushNativeSettings(); playTaptic('homeAnchor'); onUpdated?.();
  showToast?.('已归档本幕、锁定基线并刷新冻结纪元');
  return true;
}

export async function exportActiveRpgBlueprint({ conv, showToast } = {}) {
  const { campaign } = resolveRpgContext(conv);
  if (!campaign) { showToast?.('未找到当前剧本蓝图'); return; }
  const json = exportCampaignBlueprintJson(campaign);
  try { await navigator.clipboard.writeText(json); playTaptic('confirm'); showToast?.(`已复制「${campaign.title}」蓝图 JSON 到剪贴板`); }
  catch { prompt('复制下方剧本蓝图 JSON：', json); }
}
