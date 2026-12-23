/* RPG 1d100 decoupled dice checker, pending check chip & non-mandatory inspiration capsules (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { getConversationMessages } from './storage.js';
import { RPG_DIFFICULTY_PACING, RPG_DIFFICULTY_WORLD } from './rpg_schema.js';
import { deriveRpgState } from './rpg_state.js';
import { resolveRpgContext } from './rpg_store.js';
import {
  RPG_DICE_INTENT_PRESETS,
  evaluateD100Check,
  extractLatestRpgChoices,
  formatDiceCheckTag,
  rollD100
} from './rpg_dice.js';

const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));
const playTaptic = (cue = 'tick', extra = {}) => { void globalThis.window?.QibanNative?.playTaptic?.(cue, extra); };

const diceState = { open: false, rolling: false, fieldKey: '', intent: '', fallbackEnabled: true, pendingCheck: null, convId: '' };
let rollTimers = [];
let globalBound = false;

function clearRollTimers() {
  for (const t of rollTimers) clearTimeout(t);
  rollTimers = [];
  diceState.rolling = false;
}

function fillComposerInput(text) {
  const input = $('composer-input');
  if (!input) return;
  input.value = String(text || '');
  input.style.height = 'auto';
  input.style.height = `${Math.min(132, input.scrollHeight)}px`;
  input.focus();
  try { input.setSelectionRange(input.value.length, input.value.length); } catch {}
}

export function hasPendingDiceCheck(convId = '') {
  return Boolean(diceState.pendingCheck && (!convId || diceState.pendingCheck.convId === convId));
}

export function consumePendingDiceCheck(convId = '') {
  if (!diceState.pendingCheck || (convId && diceState.pendingCheck.convId !== convId)) return null;
  const item = diceState.pendingCheck;
  diceState.pendingCheck = null;
  const wrap = $('rpg-dice-pending');
  if (wrap) { wrap.hidden = true; wrap.replaceChildren(); }
  return item;
}

function renderPendingDiceChip(conv) {
  const wrap = $('rpg-dice-pending');
  if (!wrap) return;
  const p = diceState.pendingCheck;
  if (!conv || conv.mode !== 'rpg' || !p || p.convId !== conv.id) {
    wrap.hidden = true; wrap.replaceChildren(); return;
  }
  const subject = [p.fieldLabel, p.intent].filter(Boolean).join(' · ') || '命运检定';
  wrap.hidden = false;
  wrap.innerHTML = `<div class="rpg-dice-chip is-${escapeHtml(p.tone)}">
    <span>🎲 ${escapeHtml(subject)} · 1d100=${p.roll} · <strong>${escapeHtml(p.label)}</strong>${p.fallbackEnabled && p.fieldKey ? ' · 保底' : ''}</span>
    <button type="button" class="rpg-dice-clear" data-dice-clear title="移除本轮检定" aria-label="移除检定">×</button>
  </div>`;
  wrap.onclick = e => {
    if (!e.target.closest?.('[data-dice-clear]')) return;
    diceState.pendingCheck = null;
    playTaptic('cancel');
    renderPendingDiceChip(conv);
  };
}

function renderChoicesBar({ conv, store, campaign, busy, onSendChoice }) {
  const bar = $('rpg-choices-bar');
  if (!bar) return;
  if (!conv || conv.mode !== 'rpg' || !campaign || busy) {
    bar.hidden = true; bar.replaceChildren(); return;
  }
  const choices = extractLatestRpgChoices(getConversationMessages(store, conv.id), campaign);
  if (!choices.length) { bar.hidden = true; bar.replaceChildren(); return; }
  bar.hidden = false;
  bar.innerHTML = choices.map((text, idx) => `<div class="rpg-choice-chip" data-rpg-choice-idx="${idx}">
    <button type="button" class="rpg-choice-text" data-rpg-choice-send="${idx}" title="轻点直接发送；长按填入输入框改写">${escapeHtml(text)}</button>
    <button type="button" class="rpg-choice-edit" data-rpg-choice-edit="${idx}" title="填入输入框自由改写" aria-label="改写灵感">✎</button>
  </div>`).join('');

  let lpTimer = 0, lpFired = false, startX = 0, startY = 0;
  const clearLp = () => { clearTimeout(lpTimer); lpTimer = 0; };
  bar.onpointerdown = e => {
    const sendBtn = e.target.closest?.('[data-rpg-choice-send]');
    if (!sendBtn) return;
    startX = e.clientX; startY = e.clientY; lpFired = false; clearLp();
    const idx = Number(sendBtn.dataset.rpgChoiceSend);
    lpTimer = setTimeout(() => { lpFired = true; const txt = choices[idx]; if (txt) { playTaptic('tick', { slotIndex: 3 }); fillComposerInput(txt); } }, 450);
  };
  bar.onpointermove = e => { if (lpTimer && Math.hypot(e.clientX - startX, e.clientY - startY) > 10) clearLp(); };
  bar.onpointerup = clearLp;
  bar.onpointercancel = clearLp;
  bar.onclick = e => {
    if (lpFired) { lpFired = false; return; }
    const editBtn = e.target.closest?.('[data-rpg-choice-edit]');
    if (editBtn) { const txt = choices[Number(editBtn.dataset.rpgChoiceEdit)]; if (txt) { playTaptic('tick', { slotIndex: 2 }); fillComposerInput(txt); } return; }
    const sendBtn = e.target.closest?.('[data-rpg-choice-send]');
    if (sendBtn) { const txt = choices[Number(sendBtn.dataset.rpgChoiceSend)]; if (txt) { playTaptic('confirm'); onSendChoice?.(txt); } }
  };
}

function renderDicePopover({ conv, store, campaign, slot, showToast }) {
  const btn = $('btn-rpg-dice'), pop = $('rpg-dice-popover');
  if (!btn || !pop) return;
  const isRpg = Boolean(conv && conv.mode === 'rpg' && campaign);
  btn.hidden = !isRpg;
  if (!isRpg) {
    clearRollTimers();
    diceState.open = false; diceState.convId = ''; diceState.pendingCheck = null;
    btn.classList.remove('is-open'); pop.hidden = true; pop.replaceChildren();
    renderPendingDiceChip(null);
    return;
  }
  if (diceState.convId !== conv.id) {
    clearRollTimers();
    diceState.convId = conv.id; diceState.open = false; diceState.fieldKey = ''; diceState.intent = ''; diceState.pendingCheck = null;
  }
  renderPendingDiceChip(conv);
  btn.classList.toggle('is-open', diceState.open);
  btn.onclick = e => { e.stopPropagation(); diceState.open = !diceState.open; playTaptic('reveal'); renderDicePopover({ conv, store, campaign, slot, showToast }); };

  if (!globalBound && typeof document !== 'undefined') {
    globalBound = true;
    document.addEventListener('click', e => {
      if (!diceState.open) return;
      const p = $('rpg-dice-popover'), b = $('btn-rpg-dice');
      if (p?.contains(e.target) || b?.contains(e.target)) return;
      diceState.open = false; if (p) p.hidden = true; b?.classList.remove('is-open');
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && diceState.open) {
        diceState.open = false; const p = $('rpg-dice-popover'); if (p) p.hidden = true; $('btn-rpg-dice')?.classList.remove('is-open');
      }
    });
  }

  if (!diceState.open) { pop.hidden = true; return; }
  const { state } = deriveRpgState({ campaign, slot, messages: getConversationMessages(store, conv.id) });
  const bars = (campaign.fields || []).filter(f => f.type === 'bar').slice(0, 8);
  const wLbl = RPG_DIFFICULTY_WORLD[campaign.difficulty?.world]?.label || '标准';
  const pLbl = RPG_DIFFICULTY_PACING[campaign.difficulty?.pacing]?.label || '慢热';
  const intentChips = RPG_DICE_INTENT_PRESETS.map(p => `<button type="button" class="rpg-skin-pill ${diceState.intent === p ? 'is-active' : ''}" data-dice-intent="${escapeHtml(p)}">${escapeHtml(p)}</button>`).join('');
  const fieldChips = [`<button type="button" class="rpg-skin-pill ${!diceState.fieldKey ? 'is-active' : ''}" data-dice-field="">自由检定</button>`]
    .concat(bars.map(f => `<button type="button" class="rpg-skin-pill ${diceState.fieldKey === f.key ? 'is-active' : ''}" data-dice-field="${escapeHtml(f.key)}">${escapeHtml(f.label)} ${state[f.key] ?? f.value}</button>`)).join('');
  const res = diceState.pendingCheck?.convId === conv.id ? diceState.pendingCheck : null;
  const resHtml = res ? `<div class="rpg-dice-result"><div><span class="rpg-dice-roll-num" data-dice-num>1d100 = ${res.roll}</span><div class="hint-text">已挂入待发区，直接输入台词与动作即可发送</div></div><span class="rpg-dice-tier is-${res.tone}">${escapeHtml(res.label)}</span></div>` : '';

  pop.hidden = false;
  pop.innerHTML = `<div class="rpg-dice-head"><span>🎲 真随机 1d100 检定</span><span class="hint-text">${wLbl} · ${pLbl}</span><button type="button" class="btn" data-dice-close>收起</button></div>
    <div class="hint-text">检定意图（短标签，正文留在输入框自由写）</div>
    <div class="rpg-dice-chips">${intentChips}</div>
    <div class="row-inline">
      <input id="rpg-dice-intent" type="text" maxlength="24" style="flex:1;padding:6px 9px;border-radius:9px;border:1px solid var(--border-hairline)" value="${escapeHtml(diceState.intent)}" placeholder="自定义短意图，如：撩拨 / 劝说 / 潜行">
      <button type="button" class="btn btn-primary" data-dice-roll ${diceState.rolling ? 'disabled' : ''}>${diceState.rolling ? '掷骰中…' : '掷骰'}</button>
    </div>
    <div class="hint-text">关联状态字段（可选，触发数值保底与属性加权）</div>
    <div class="rpg-dice-chips">${fieldChips}</div>
    <label class="soul-pin-label"><input id="rpg-dice-fallback" type="checkbox" ${diceState.fallbackEnabled ? 'checked' : ''}> 保底即时生效（关联进度条若 AI 漏算，前端按档位自动兜底）</label>
    ${resHtml}`;

  const intentEl = pop.querySelector('#rpg-dice-intent');
  if (intentEl) {
    intentEl.oninput = () => { diceState.intent = intentEl.value; };
    intentEl.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('[data-dice-roll]')?.click(); } };
  }
  const fbEl = pop.querySelector('#rpg-dice-fallback');
  if (fbEl) fbEl.onchange = () => { diceState.fallbackEnabled = fbEl.checked; };

  pop.onclick = e => {
    e.stopPropagation();
    if (e.target.closest?.('[data-dice-close]')) { diceState.open = false; playTaptic('reveal'); renderDicePopover({ conv, store, campaign, slot, showToast }); return; }
    const iBtn = e.target.closest?.('[data-dice-intent]');
    if (iBtn) { diceState.intent = iBtn.dataset.diceIntent; playTaptic('tick', { slotIndex: 1 }); renderDicePopover({ conv, store, campaign, slot, showToast }); return; }
    const fBtn = e.target.closest?.('[data-dice-field]');
    if (fBtn) { diceState.fieldKey = fBtn.dataset.diceField; playTaptic('tick', { slotIndex: 2 }); renderDicePopover({ conv, store, campaign, slot, showToast }); return; }
    if (e.target.closest?.('[data-dice-roll]') && !diceState.rolling) {
      clearRollTimers(); diceState.rolling = true;
      const selField = bars.find(f => f.key === diceState.fieldKey) || null;
      const evaluated = evaluateD100Check({ roll: rollD100(), difficulty: campaign.difficulty, field: selField, fieldValue: selField ? state[selField.key] : null });
      const tag = formatDiceCheckTag({ intent: diceState.intent, fieldLabel: selField?.label || '', roll: evaluated.roll, label: evaluated.label });
      [1, 3, 5].forEach((sIdx, i) => rollTimers.push(setTimeout(() => { playTaptic('tick', { slotIndex: sIdx }); const n = pop.querySelector('[data-dice-num]'); if (n) n.textContent = `1d100 = ${rollD100()}`; }, i * 75)));
      rollTimers.push(setTimeout(() => {
        diceState.rolling = false;
        diceState.pendingCheck = { ...evaluated, tag, convId: conv.id, fieldKey: selField?.key || '', fieldLabel: selField?.label || '', intent: diceState.intent.trim(), fallbackEnabled: diceState.fallbackEnabled };
        diceState.open = false;
        playTaptic(evaluated.cue);
        renderDicePopover({ conv, store, campaign, slot, showToast });
        $('composer-input')?.focus();
        showToast?.(`掷出 ${evaluated.roll}（${evaluated.label}），直接输入行动台词发送即可`);
      }, 240));
    }
  };
}

export function renderRpgControls({ conv = null, store = null, busy = false, onSendChoice, showToast } = {}) {
  const { campaign, slot } = conv?.mode === 'rpg' ? resolveRpgContext(conv) : { campaign: null, slot: null };
  renderChoicesBar({ conv, store, campaign, busy, onSendChoice });
  renderDicePopover({ conv, store, campaign, slot, showToast });
}
