/* Dedicated lightweight System Prompts sheet: Companion Global Prompt (3D Home hot-sync) & RPG Default Core Prompt (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { flushNativeSettings, getCompanionGlobalPrompt, saveCompanionGlobalPrompt } from './settings.js';
import { getRpgDefaultSystemPrompt, saveRpgDefaultSystemPrompt } from './rpg_store.js';
import { refreshAllRpgEpochs } from './rpg_prompt.js';
import { bindOfficePromptCardEvents, renderOfficePromptCard } from './ui_office_prompt_card.js';

export function openSystemPromptsModal(modal, { onUpdated, showToast } = {}) {
  if (!modal) return;
  const native = globalThis.window?.QibanNative;
  const hasNative = Boolean(native?.available && typeof native?.setGlobalPrompt === 'function');
  let companionText = getCompanionGlobalPrompt();
  let rpgText = getRpgDefaultSystemPrompt();
  let busy = false;
  let syncNote = hasNative ? '已连接 3D 主页双向热同步（无需重启 App）' : 'Web 本地模式（保存在本地存储）';

  const onSyncEvent = ev => {
    const incoming = ev?.detail?.systemPrompt;
    if (typeof incoming !== 'string' || modal.hidden) return;
    companionText = incoming;
    const ta = modal.querySelector('#sp-companion');
    if (ta && document.activeElement !== ta) ta.value = incoming;
    const cnt = modal.querySelector('#sp-companion-len');
    if (cnt) cnt.textContent = `${incoming.length} 字`;
  };
  document.addEventListener('qiban-global-prompt-sync', onSyncEvent);

  const closeModal = () => {
    document.removeEventListener('qiban-global-prompt-sync', onSyncEvent);
    modal.hidden = true;
  };

  const render = () => {
    modal.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="系统提示词管理">
      <div class="sheet-head">
        <h2>系统提示词管理</h2>
        <button type="button" class="btn btn-primary" data-sp-close>完成</button>
      </div>
      <div class="sheet-body">
        <section class="card-section">
          <div class="row-inline" style="justify-content:space-between;flex-wrap:wrap">
            <h3>系统提示词（伴侣模式）</h3>
            <span class="conv-item-badge" id="sp-companion-len">${companionText.length} 字</span>
          </div>
          <p class="hint-text">${escapeHtml(syncNote)} · 对所有伴侣私聊生效，修改后立即与 3D 主页「全局系统提示词」双向同步。</p>
          <textarea id="sp-companion" rows="6" placeholder="编写所有伴侣角色共用的语言风格、回复长度与相处规则（支持 {{char}} / {{user}}）…" ${busy ? 'disabled' : ''}></textarea>
          <div class="row-inline">
            <button type="button" class="btn btn-primary" id="btn-sp-save-comp" ${busy ? 'disabled' : ''}>${busy ? '同步中…' : (hasNative ? '保存并同步到 3D 主页' : '保存伴侣全局词')}</button>
            ${hasNative ? `<button type="button" class="btn" id="btn-sp-pull-comp" ${busy ? 'disabled' : ''}>从主页重新读取</button>` : ''}
          </div>
        </section>
        <section class="card-section">
          <div class="row-inline" style="justify-content:space-between;flex-wrap:wrap">
            <h3>RPG 默认核心系统提示词</h3>
            <span class="conv-item-badge" id="sp-rpg-len">${rpgText.length} 字</span>
          </div>
          <p class="hint-text">独立存于 RPG 专属仓库（<code>fritia_qiban_rpg_store_v1</code>），置顶于 RPG 系统消息首段且效力高于默认模板；各剧本工作台也可单独覆盖。</p>
          <textarea id="sp-rpg" rows="6" placeholder="编写 RPG 剧本默认置顶核心提示词与文风规则（支持 {{char}} / {{user}}）…"></textarea>
          <div class="row-inline" style="flex-wrap:wrap">
            <button type="button" class="btn btn-primary" id="btn-sp-save-rpg">保存并刷新剧本纪元</button>
            <button type="button" class="btn" id="btn-sp-copy-comp">一键从伴侣词复制</button>
            <button type="button" class="btn btn-danger" id="btn-sp-clr-rpg">清空</button>
          </div>
        </section>
        ${renderOfficePromptCard()}
      </div>
    </div>`;

    const q = sel => modal.querySelector(sel);
    const compTa = q('#sp-companion'), rpgTa = q('#sp-rpg');
    compTa.value = companionText;
    rpgTa.value = rpgText;
    compTa.oninput = () => { companionText = compTa.value; q('#sp-companion-len').textContent = `${companionText.length} 字`; };
    rpgTa.oninput = () => { rpgText = rpgTa.value; q('#sp-rpg-len').textContent = `${rpgText.length} 字`; };
    q('[data-sp-close]').onclick = closeModal;

    q('#btn-sp-save-comp').onclick = async () => {
      if (busy) return;
      companionText = compTa.value;
      if (hasNative) {
        busy = true; render();
        try {
          const res = await native.setGlobalPrompt(companionText);
          saveCompanionGlobalPrompt(typeof res?.systemPrompt === 'string' ? res.systemPrompt : companionText);
          syncNote = '已保存并双向同步至 3D 主页';
          showToast?.('伴侣全局系统提示词已保存并同步到 3D 主页');
          onUpdated?.();
        } catch (err) {
          showToast?.(`同步失败：${err?.message || err}`);
        } finally { busy = false; render(); }
      } else {
        saveCompanionGlobalPrompt(companionText);
        showToast?.('伴侣全局系统提示词已保存');
        onUpdated?.();
      }
    };

    const pullBtn = q('#btn-sp-pull-comp');
    if (pullBtn) {
      pullBtn.onclick = async () => {
        if (busy) return;
        busy = true; render();
        try {
          const res = await native.getGlobalPrompt();
          if (typeof res?.systemPrompt === 'string') {
            companionText = res.systemPrompt;
            saveCompanionGlobalPrompt(companionText);
            showToast?.('已从 3D 主页同步最新伴侣全局词');
          }
        } catch (err) {
          showToast?.(`读取失败：${err?.message || err}`);
        } finally { busy = false; render(); }
      };
    }

    q('#btn-sp-save-rpg').onclick = () => {
      rpgText = saveRpgDefaultSystemPrompt(rpgTa.value);
      const count = refreshAllRpgEpochs();
      flushNativeSettings();
      showToast?.(count > 0 ? `RPG 默认核心词已保存，已立即刷新 ${count} 个剧本冻结纪元` : 'RPG 默认核心系统提示词已保存');
      onUpdated?.();
      render();
    };

    q('#btn-sp-copy-comp').onclick = () => {
      const src = compTa.value.trim();
      if (!src) return showToast?.('伴侣全局系统提示词当前为空');
      rpgText = src;
      rpgTa.value = rpgText;
      q('#sp-rpg-len').textContent = `${rpgText.length} 字`;
      showToast?.('已复制伴侣全局词到 RPG 编辑框，点击「保存」生效');
    };

    q('#btn-sp-clr-rpg').onclick = () => {
      rpgText = saveRpgDefaultSystemPrompt('');
      refreshAllRpgEpochs();
      flushNativeSettings();
      showToast?.('已清空 RPG 默认核心系统提示词');
      onUpdated?.();
      render();
    };
    bindOfficePromptCardEvents(modal, { onUpdated, showToast });
  };

  modal._qibanOnDismiss = closeModal;
  modal.onclick = e => { if (e.target === modal) closeModal(); };
  modal.hidden = false;
  render();
  if (hasNative && typeof native.getGlobalPrompt === 'function') {
    void native.getGlobalPrompt().then(res => {
      if (!modal.hidden && typeof res?.systemPrompt === 'string' && res.systemPrompt !== companionText) {
        companionText = res.systemPrompt;
        saveCompanionGlobalPrompt(companionText);
        render();
      }
    }).catch(() => {});
  }
}
