/* RPG 1d100 true-random dice checker popover & non-mandatory inspiration capsules (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { getConversationMessages } from './storage.js';
import { RPG_DIFFICULTY_PACING, RPG_DIFFICULTY_WORLD } from './rpg_schema.js';
import { deriveRpgState } from './rpg_state.js';
import { resolveRpgContext } from './rpg_store.js';
import {
  evaluateD100Check,
  extractLatestRpgChoices,
  formatDiceCheckTag,
  prependDiceCheckTag,
  rollD100
} from './rpg_dice.js';

const $ = id => (typeof document === 'undefined' ? null : document.getElementById(id));
const playTaptic = (cue = 'tick', extra = {}) => { void globalThis.window?.QibanNative?.playTaptic?.(cue, extra); };

const diceState = { open: false, rolling: false, fieldKey: '', intent: '', lastResult: null, convId: '' };
let rollTimers = [];
let globalBound = false;

function clearRollTimers() {
  for (const t of rollTimers) clearTimeout(t);
  rollTimers = [];
  diceState.rolling = false;
}

function fillComposerInput(text, { prependTag = false } = {}) {
  const input = $('composer-input');
  if (!input) return;
  input.value = prependTag ? prependDiceCheckTag(input.value, text) : String(text || '');
  input.style.height = 'auto';
  input.style.height = `${Math.min(132, input.scrollHeight)}px`;
  input.focus();
  try { input.setSelectionRange(input.value.length, input.value.length); } catch {}
}

function renderChoicesBar({ conv, store, campaign, busy, onSendChoice }) {
  const bar = $('rpg-choices-bar');
  if (!bar) return;
  if (!conv || conv.mode !== 'rpg' || !campaign || busy) {
    bar.hidden = true;
    bar.replaceChildren();
    return;
  }
  const msgs = getConversationMessages(store, conv.id);
  const choices = extractLatestRpgChoices(msgs, campaign);
  if (!choices.length) {
    bar.hidden = true;
    bar.replaceChildren();
    return;
  }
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
    startX = e.clientX; startY = e.clientY; lpFired = false;
    clearLp();
    const idx = Number(sendBtn.dataset.rpgChoiceSend);
    lpTimer = setTimeout(() => {
      lpFired = true;
      const txt = choices[idx];
      if (!txt) return;
      playTaptic('tick', { slotIndex: 3 });
      fillComposerInput(txt);
    }, 450);
  };
  bar.onpointermove = e => {
    if (!lpTimer) return;
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) clearLp();
  };
  bar.onpointerup = clearLp;
  bar.onpointercancel = clearLp;

  bar.onclick = e => {
    if (lpFired) { lpFired = false; return; }
    const editBtn = e.target.closest?.('[data-rpg-choice-edit]');
    if (editBtn) {
      const txt = choices[Number(editBtn.dataset.rpgChoiceEdit)];
      if (!txt) return;
      playTaptic('tick', { slotIndex: 2 });
      fillComposerInput(txt);
      return;
    }
    const sendBtn = e.target.closest?.('[data-rpg-choice-send]');
    if (sendBtn) {
      const txt = choices[Number(sendBtn.dataset.rpgChoiceSend)];
      if (!txt) return;
      playTaptic('confirm');
      onSendChoice?.(txt);
    }
  };
}

function renderDicePopover({ conv, store, campaign, slot, showToast }) {
  const btn = $('btn-rpg-dice');
  const pop = $('rpg-dice-popover');
  if (!btn || !pop) return;
  const isRpg = Boolean(conv && conv.mode === 'rpg' && campaign);
  btn.hidden = !isRpg;
  if (!isRpg) {
    clearRollTimers();
    diceState.open = false; diceState.convId = ''; diceState.lastResult = null;
    btn.classList.remove('is-open');
    pop.hidden = true; pop.replaceChildren();
    return;
  }
  if (diceState.convId !== conv.id) {
    clearRollTimers();
    diceState.convId = conv.id; diceState.open = false; diceState.fieldKey = ''; diceState.intent = ''; diceState.lastResult = null;
  }

  btn.classList.toggle('is-open', diceState.open);
  btn.onclick = e => {
    e.stopPropagation();
    diceState.open = !diceState.open;
    playTaptic('reveal');
    renderDicePopover({ conv, store, campaign, slot, showToast });
  };

  if (!globalBound && typeof document !== 'undefined') {
    globalBound = true;
    document.addEventListener('click', e => {
      if (!diceState.open) return;
      const p = $('rpg-dice-popover'), b = $('btn-rpg-dice');
      if (p?.contains(e.target) || b?.contains(e.target)) return;
      diceState.open = false;
      if (p) p.hidden = true;
      b?.classList.remove('is-open');
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && diceState.open) {
        diceState.open = false;
        const p = $('rpg-dice-popover'); if (p) p.hidden = true;
        $('btn-rpg-dice')?.classList.remove('is-open');
      }
    });
  }

  if (!diceState.open) { pop.hidden = true; return; }
  const msgs = getConversationMessages(store, conv.id);
  const { state } = deriveRpgState({ campaign, slot, messages: msgs });
  const bars = (campaign.fields || []).filter(f => f.type === 'bar').slice(0, 6);
  const wLbl = RPG_DIFFICULTY_WORLD[campaign.difficulty?.world]?.label || '标准';
  const pLbl = RPG_DIFFICULTY_PACING[campaign.difficulty?.pacing]?.label || '慢热';
  const chips = [`<button type="button" class="rpg-skin-pill ${!diceState.fieldKey ? 'is-active' : ''}" data-dice-field="">自由检定</button>`]
    .concat(bars.map(f => `<button type="button" class="rpg-skin-pill ${diceState.fieldKey === f.key ? 'is-active' : ''}" data-dice-field="${escapeHtml(f.key)}">${escapeHtml(f.label)} ${state[f.key] ?? f.value}</button>`))
    .join('');

  const res = diceState.lastResult;
  const resHtml = res ? `<div class="rpg-dice-result">
    <div><span class="rpg-dice-roll-num" data-dice-num>1d100 = ${res.roll}</span><div class="hint-text">${escapeHtml(res.tag)}</div></div>
    <span class="rpg-dice-tier is-${res.tone}">${escapeHtml(res.label)}</span>
  </div>` : '';

  pop.hidden = false;
  pop.innerHTML = `<div class="rpg-dice-head">
      <span>🎲 真随机 1d100 检定</span>
      <span class="hint-text">${wLbl} · ${pLbl}</span>
      <button type="button" class="btn" data-dice-close>收起</button>
    </div>
    <div class="rpg-dice-chips">${chips}</div>
    <div class="row-inline">
      <input id="rpg-dice-intent" type="text" style="flex:1;padding:6px 9px;border-radius:9px;border:1px solid var(--border-hairline)" value="${escapeHtml(diceState.intent)}" placeholder="检定意图，如：强行突破 / 察言观色 / 强忍克制">
      <button type="button" class="btn btn-primary" data-dice-roll ${diceState.rolling ? 'disabled' : ''}>${diceState.rolling ? '掷骰中…' : '掷骰'}</button>
    </div>
    ${resHtml}`;

  const intentEl = pop.querySelector('#rpg-dice-intent');
  if (intentEl) {
    intentEl.oninput = () => { diceState.intent = intentEl.value; };
    intentEl.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); pop.querySelector('[data-dice-roll]')?.click(); } };
  }

  pop.onclick = e => {
    e.stopPropagation();
    if (e.target.closest?.('[data-dice-close]')) { diceState.open = false; playTaptic('reveal'); renderDicePopover({ conv, store, campaign, slot, showToast }); return; }
    const fBtn = e.target.closest?.('[data-dice-field]');
    if (fBtn) { diceState.fieldKey = fBtn.dataset.diceField; playTaptic('tick', { slotIndex: 2 }); renderDicePopover({ conv, store, campaign, slot, showToast }); return; }
    if (e.target.closest?.('[data-dice-roll]') && !diceState.rolling) {
      clearRollTimers();
      diceState.rolling = true;
      const selField = bars.find(f => f.key === diceState.fieldKey) || null;
      const finalRoll = rollD100();
      const evaluated = evaluateD100Check({ roll: finalRoll, difficulty: campaign.difficulty, field: selField, fieldValue: selField ? state[selField.key] : null });
      const tag = formatDiceCheckTag({ intent: diceState.intent, fieldLabel: selField?.label || '', roll: evaluated.roll, label: evaluated.label });
      [1, 3, 5].forEach((sIdx, i) => {
        rollTimers.push(setTimeout(() => {
          playTaptic('tick', { slotIndex: sIdx });
          const numEl = pop.querySelector('[data-dice-num]');
          if (numEl) numEl.textContent = `1d100 = ${rollD100()}`;
        }, i * 75));
      });
      rollTimers.push(setTimeout(() => {
        diceState.rolling = false;
        diceState.lastResult = { ...evaluated, tag };
        playTaptic(evaluated.cue);
        fillComposerInput(tag, { prependTag: true });
        renderDicePopover({ conv, store, campaign, slot, showToast });
        showToast?.(`已附入检定结果（${evaluated.label}），可继续补写行动后发送`);
      }, 250));
    }
  };
}

export function renderRpgControls({ conv = null, store = null, busy = false, onSendChoice, showToast } = {}) {
  const { campaign, slot } = conv?.mode === 'rpg' ? resolveRpgContext(conv) : { campaign: null, slot: null };
  renderChoicesBar({ conv, store, campaign, busy, onSendChoice });
  renderDicePopover({ conv, store, campaign, slot, showToast });
}
