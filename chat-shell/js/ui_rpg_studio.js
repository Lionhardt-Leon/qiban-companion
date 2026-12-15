/* RPG Campaign Studio modal: blueprint editor, sensitivity, cast/personas, fields, AI generator & KB (zero fetch/localStorage). */

import { escapeHtml } from './markdown.js';
import { saveAppStore } from './storage.js';
import { flushNativeSettings, getAdvancedSettings, saveAdvancedSettings } from './settings.js';
import {
  DEFAULT_RPG_SUMMARY_TEMPLATE,
  RPG_DIFFICULTY_PACING,
  RPG_DIFFICULTY_WORLD,
  RPG_PRESETS,
  RPG_SENSITIVITY_LEVELS,
  RPG_SKINS,
  RPG_THRESHOLD_OPS,
  createCampaignFromPreset,
  createParallelCampaignForChar,
  exportCampaignBlueprintJson,
  normalizeRpgCampaign,
  normalizeRpgKbEntry
} from './rpg_schema.js';
import { generateRpgBlueprintWithAi, refreshCampaignEpochs } from './rpg_prompt.js';
import { createRpgCampaignSession, upsertRpgCampaign } from './rpg_store.js';
import { handleStudioFieldsClick, renderStudioFieldsTab } from './ui_rpg_studio_fields.js';
import { handleStudioCastClick, hydrateStudioCastInputs, readStudioCastTab, renderStudioCastTab } from './ui_rpg_studio_cast.js';

export function openRpgStudioModal(modal, {
  existingCampaign = null, sourceChar = null, getStore, onLaunched, onSaved, showToast
} = {}) {
  if (!modal) return;
  let draft = existingCampaign
    ? structuredClone(normalizeRpgCampaign(existingCampaign))
    : (sourceChar
      ? createParallelCampaignForChar(sourceChar)
      : createCampaignFromPreset('fantasy', { title: '新建世界剧本', perspective: 'world' }));
  let tab = 'basic', aiBusy = false, aiIdea = '', aiPreviewNote = '';
  const uiState = { editFieldIdx: -1 };

  const readCurrentTabIntoDraft = () => {
    const q = sel => modal.querySelector(sel);
    if (tab === 'basic' && q('#rs-title')) {
      draft.title = q('#rs-title').value.trim() || draft.title;
      draft.perspective = q('#rs-persp').value === 'duo' ? 'duo' : 'world';
      draft.skin = q('#rs-skin')?.value || draft.skin;
      draft.sensitivity = q('#rs-sens')?.value || draft.sensitivity;
      draft.difficulty.world = q('#rs-diff-w').value;
      draft.difficulty.pacing = q('#rs-diff-p').value;
      draft.coreSystemPrompt = q('#rs-core-prompt')?.value ?? draft.coreSystemPrompt;
      draft.worldSetting = q('#rs-world').value;
      draft.opening = q('#rs-opening').value;
      draft.styleOverride.tone = q('#rs-tone').value;
      draft.styleOverride.customPrompt = q('#rs-style').value;
      draft.styleOverride.pacingDualSpeed = q('#rs-dual').checked;
      draft.styleOverride.noSkipTime = q('#rs-noskip').checked;
      draft.styleOverride.noGodMod = q('#rs-nogod').checked;
      draft.choicesEnabled = q('#rs-choices')?.checked !== false;
      draft.muteAutoTts = q('#rs-mutetts').checked;
      aiIdea = q('#rs-ai-idea')?.value || aiIdea;
    } else if (tab === 'cast') {
      readStudioCastTab(modal, draft);
    } else if (tab === 'advanced' && q('#rs-lens-text')) {
      draft.lensSlot.enabled = q('#rs-lens-on').checked;
      draft.lensSlot.content = q('#rs-lens-text').value;
      draft.lensSlot.autoTriggerField = q('#rs-lens-field').value;
      draft.lensSlot.autoTriggerOp = q('#rs-lens-op').value;
      draft.lensSlot.autoTriggerValue = Number(q('#rs-lens-val').value) || 75;
      draft.summaryConfig.enabled = q('#rs-sum-on').checked;
      draft.summaryConfig.msgThreshold = Number(q('#rs-sum-msg').value) || 48;
      draft.summaryConfig.keepRecent = Number(q('#rs-sum-keep').value) || 10;
      draft.summaryConfig.template = q('#rs-sum-tpl').value;
      if (q('#rs-bg-light')) saveAdvancedSettings({ backgroundLightModelEnabled: q('#rs-bg-light').checked });
    }
  };

  const renderBasicTab = () => {
    const wOpts = Object.values(RPG_DIFFICULTY_WORLD).map(d => `<option value="${d.id}" ${draft.difficulty.world === d.id ? 'selected' : ''}>${d.label}</option>`).join('');
    const pOpts = Object.values(RPG_DIFFICULTY_PACING).map(d => `<option value="${d.id}" ${draft.difficulty.pacing === d.id ? 'selected' : ''}>${d.label}</option>`).join('');
    const sOpts = Object.values(RPG_SKINS).map(s => `<option value="${s.id}" ${draft.skin === s.id ? 'selected' : ''}>${s.label}·${s.shortDesc || s.desc}</option>`).join('');
    const sensOpts = Object.values(RPG_SENSITIVITY_LEVELS).map(s => `<option value="${s.id}" ${(draft.sensitivity || 'high') === s.id ? 'selected' : ''}>${s.label}${s.id === 'high' ? '（默认）' : ''}</option>`).join('');
    const isBound = Boolean(draft.sourceCharId || draft.sourceCharSnapshot?.name);
    const tplOpts = (isBound ? '<option value="parallel_neutral">承接原角色设定（推荐）</option>' : '') +
      RPG_PRESETS.map(p => `<option value="${p.id}">${p.name}（${p.subtitle.split('·')[0].trim()}）</option>`).join('');
    return `<div class="rpg-ai-box">
      <strong>AI 一键捏开局蓝图（生成后先预览确认）</strong>
      <div class="row-inline"><input id="rs-ai-idea" type="text" style="flex:1" value="${escapeHtml(aiIdea)}" placeholder="一句话描述世界，如：雨夜赛博诊所里共同逃亡的搭档…"><button type="button" class="btn btn-primary" data-rs-ai ${aiBusy ? 'disabled' : ''}>${aiBusy ? '生成中…' : 'AI 生成蓝图'}</button></div>
      ${aiPreviewNote ? `<div class="hint-text">${escapeHtml(aiPreviewNote)}</div>` : ''}
    </div>
    <div class="rpg-edit-card">
      <div class="row-inline" style="justify-content:space-between;gap:6px">
        <span class="hint-text">${isBound ? '默认「承接原角色设定」，不会覆盖世界观与穿着；选择其他风格模板将覆盖世界观/字段。' : '可套用内置风格模板快速填充字段与设定：'}</span>
        <div class="row-inline"><select id="rs-tpl-pick">${tplOpts}</select><button type="button" class="btn" data-rs-apply-tpl>套用</button></div>
      </div>
    </div>
    <div class="rpg-grid-2">
      <label class="field-label">剧本标题<input id="rs-title" type="text" maxlength="80" value="${escapeHtml(draft.title)}"></label>
      <label class="field-label">叙事视角<select id="rs-persp"><option value="world" ${draft.perspective === 'world' ? 'selected' : ''}>世界冒险 GM</option><option value="duo" ${draft.perspective === 'duo' ? 'selected' : ''}>伴侣双人平行世界</option></select></label>
      <label class="field-label">轴 A · 世界生存难度<select id="rs-diff-w">${wOpts}</select></label>
      <label class="field-label">轴 B · 关系与剧情阻力<select id="rs-diff-p">${pOpts}</select></label>
      <label class="field-label">数值灵敏度<select id="rs-sens">${sensOpts}</select></label>
      <label class="field-label">剧本美术皮肤<select id="rs-skin">${sOpts}</select></label>
    </div>
    <label class="field-label">叙事基调<input id="rs-tone" type="text" value="${escapeHtml(draft.styleOverride.tone || '')}" placeholder="如：冷峻悬疑 / 细腻慢热 / 古风克制"></label>
    <label class="field-label">核心系统提示词（置顶最高优先级，留空继承 RPG 默认核心词，支持 {{char}}/{{user}}）<textarea id="rs-core-prompt" rows="2" placeholder="置顶于本剧本系统首段，效力高于默认模板…"></textarea></label>
    <label class="field-label">世界观与规则设定${isBound ? '（留空则完全承接原角色世界观）' : ''}<textarea id="rs-world" rows="3"></textarea></label>
    <label class="field-label">开场白（创建新存档时自动发首条，留空由你主动开场）<textarea id="rs-opening" rows="2"></textarea></label>
    <label class="field-label">专属叙事风格与尺度覆盖槽位（完全自定义）<textarea id="rs-style" rows="3" placeholder="可自由编写文风、感官描写深度与互动边界规则…"></textarea></label>
    <div class="row-inline" style="flex-wrap:wrap">
      <label class="soul-pin-label"><input id="rs-dual" type="checkbox" ${draft.styleOverride.pacingDualSpeed !== false ? 'checked' : ''}> 双速慢镜头</label>
      <label class="soul-pin-label"><input id="rs-noskip" type="checkbox" ${draft.styleOverride.noSkipTime !== false ? 'checked' : ''}> 禁止跳时间</label>
      <label class="soul-pin-label"><input id="rs-nogod" type="checkbox" ${draft.styleOverride.noGodMod !== false ? 'checked' : ''}> 禁止代决策</label>
      <label class="soul-pin-label"><input id="rs-choices" type="checkbox" ${draft.choicesEnabled !== false ? 'checked' : ''}> 灵感胶囊</label>
      <label class="soul-pin-label"><input id="rs-mutetts" type="checkbox" ${draft.muteAutoTts ? 'checked' : ''}> 静音自动朗读</label>
    </div>`;
  };

  const renderKbTab = () => {
    const fOpts = (draft.fields || []).map(f => `<option value="${escapeHtml(f.key)}">${escapeHtml(f.label)}</option>`).join('');
    const opOpts = RPG_THRESHOLD_OPS.map(o => `<option value="${o}">${o}</option>`).join('');
    const rows = (draft.kbEntries || []).map((k, i) => `<div class="rpg-edit-card">
      <div class="row-inline" style="justify-content:space-between">
        <strong>${escapeHtml(k.title)} <span class="conv-item-badge">${k.activation === 'static' ? '常驻锁定' : (k.activation === 'threshold' ? `阈值:${k.threshold?.fieldKey}${k.threshold?.op}${k.threshold?.value}` : '关键词')}</span></strong>
        <button type="button" class="btn btn-danger" data-rs-delkb="${i}">删</button>
      </div>
      <div class="hint-text">${escapeHtml(k.content.slice(0, 120))}</div>
    </div>`).join('');
    return `<div class="rpg-edit-card">
      <strong>新增剧本专属世界书（与伴侣 KB 物理隔离）</strong>
      <div class="rpg-grid-2">
        <input id="rs-nk-title" type="text" placeholder="条目标题">
        <select id="rs-nk-act"><option value="keyword">关键词触发</option><option value="static">常驻锁定 (Epoch)</option><option value="threshold">状态阈值触发</option></select>
        <input id="rs-nk-kw" type="text" placeholder="关键词（逗号分隔）">
        <div class="row-inline"><select id="rs-nk-fld">${fOpts}</select><select id="rs-nk-op">${opOpts}</select><input id="rs-nk-thv" type="text" style="width:68px" value="70"></div>
      </div>
      <textarea id="rs-nk-body" rows="2" placeholder="世界书规则或剧情设定正文…"></textarea>
      <div class="row-inline"><button type="button" class="btn btn-primary" data-rs-addkb>＋ 添加世界书</button></div>
    </div>${rows}`;
  };

  const renderAdvancedTab = () => {
    const fOpts = `<option value="">关闭自动触发</option>` + (draft.fields || []).map(f => `<option value="${escapeHtml(f.key)}" ${draft.lensSlot.autoTriggerField === f.key ? 'selected' : ''}>${escapeHtml(f.label)}</option>`).join('');
    const opOpts = RPG_THRESHOLD_OPS.map(o => `<option value="${o}" ${draft.lensSlot.autoTriggerOp === o ? 'selected' : ''}>${o}</option>`).join('');
    return `<div class="rpg-edit-card">
      <strong>RPG 专属镜头特写槽（拼装于尾槽，不污染伴侣 Depth 0）</strong>
      <label class="soul-pin-label"><input id="rs-lens-on" type="checkbox" ${draft.lensSlot.enabled ? 'checked' : ''}> 默认手动开启镜头特写</label>
      <div class="row-inline"><span class="hint-text">阈值自动挂载：</span><select id="rs-lens-field">${fOpts}</select><select id="rs-lens-op">${opOpts}</select><input id="rs-lens-val" type="number" style="width:74px" value="${draft.lensSlot.autoTriggerValue ?? 75}"></div>
      <textarea id="rs-lens-text" rows="3" placeholder="例如：放慢节奏，聚焦呼吸、动作细节与微表情拉扯…"></textarea>
    </div>
    <div class="rpg-edit-card">
      <strong>剧本专属压缩与纪实模板（绝不触发伴侣 Rollout/Fusion）</strong>
      <label class="soul-pin-label"><input id="rs-sum-on" type="checkbox" ${draft.summaryConfig.enabled !== false ? 'checked' : ''}> 启用本剧本自动压缩</label>
      <label class="soul-pin-label"><input id="rs-bg-light" type="checkbox" ${getAdvancedSettings().backgroundLightModelEnabled !== false ? 'checked' : ''}> 后台压缩与补算切轻量模型（Pro→Flash，省额度提速）</label>
      <div class="rpg-grid-2">
        <label class="field-label">触发消息数阈值<input id="rs-sum-msg" type="number" min="16" max="200" value="${draft.summaryConfig.msgThreshold || 48}"></label>
        <label class="field-label">保留最近原文条数<input id="rs-sum-keep" type="number" min="4" max="40" value="${draft.summaryConfig.keepRecent || 10}"></label>
      </div>
      <label class="field-label">纪实归档提示词模板（留空使用内置 4 段客观模板）<textarea id="rs-sum-tpl" rows="4"></textarea></label>
      <div class="row-inline"><button type="button" class="btn" data-rs-export>导出蓝图 JSON</button></div>
    </div>`;
  };

  const render = () => {
    const bodyHtml = tab === 'basic' ? renderBasicTab() : (tab === 'cast' ? renderStudioCastTab(draft) : (tab === 'fields' ? renderStudioFieldsTab(draft, uiState) : (tab === 'kb' ? renderKbTab() : renderAdvancedTab())));
    modal.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="RPG 剧本工作台">
      <div class="sheet-head"><h2>${existingCampaign ? '编辑剧本蓝图' : '新建 RPG 剧本工作台'}</h2><button type="button" class="btn" data-rs-close>取消</button></div>
      <div class="sheet-body">
        <div class="rpg-tabs">
          <button type="button" class="rpg-tab-btn ${tab === 'basic' ? 'is-active' : ''}" data-rs-tab="basic">基础与难度</button>
          <button type="button" class="rpg-tab-btn ${tab === 'cast' ? 'is-active' : ''}" data-rs-tab="cast">人物设定</button>
          <button type="button" class="rpg-tab-btn ${tab === 'fields' ? 'is-active' : ''}" data-rs-tab="fields">状态栏 (${draft.fields.length})</button>
          <button type="button" class="rpg-tab-btn ${tab === 'kb' ? 'is-active' : ''}" data-rs-tab="kb">世界书 (${draft.kbEntries.length})</button>
          <button type="button" class="rpg-tab-btn ${tab === 'advanced' ? 'is-active' : ''}" data-rs-tab="advanced">镜头与压缩</button>
        </div>
        ${bodyHtml}
        <div class="row-inline" style="margin-top:8px">
          ${existingCampaign ? '<button type="button" class="btn btn-primary" data-rs-save>保存蓝图修改</button>' : ''}
          <button type="button" class="btn ${existingCampaign ? '' : 'btn-primary'}" data-rs-launch>${existingCampaign ? '保存并开新存档' : '确认蓝图并开局'}</button>
        </div>
      </div>
    </div>`;
    if (tab === 'basic') {
      modal.querySelector('#rs-core-prompt').value = draft.coreSystemPrompt || '';
      modal.querySelector('#rs-world').value = draft.worldSetting || '';
      modal.querySelector('#rs-opening').value = draft.opening || '';
      modal.querySelector('#rs-style').value = draft.styleOverride.customPrompt || '';
    } else if (tab === 'cast') {
      hydrateStudioCastInputs(modal, draft);
    } else if (tab === 'advanced') {
      modal.querySelector('#rs-lens-text').value = draft.lensSlot.content || '';
      modal.querySelector('#rs-sum-tpl').value = draft.summaryConfig.template || DEFAULT_RPG_SUMMARY_TEMPLATE;
    }
  };

  modal.onclick = async e => {
    if (e.target === modal || e.target.closest?.('[data-rs-close]')) { modal.hidden = true; return; }
    const tabBtn = e.target.closest?.('[data-rs-tab]');
    if (tabBtn) { readCurrentTabIntoDraft(); tab = tabBtn.dataset.rsTab; uiState.editFieldIdx = -1; render(); return; }
    if (tab === 'fields' && handleStudioFieldsClick(e, { modal, draft, uiState, render, showToast })) return;
    if (tab === 'cast' && handleStudioCastClick(e, { modal, draft, render, showToast })) return;

    if (e.target.closest?.('[data-rs-apply-tpl]')) {
      readCurrentTabIntoDraft();
      const pick = modal.querySelector('#rs-tpl-pick')?.value || 'fantasy';
      const isBound = Boolean(draft.sourceCharId || draft.sourceCharSnapshot?.name);
      if (isBound && pick !== 'parallel_neutral' && !confirm('套用此风格模板将覆盖世界观、开场白与状态栏字段，确定替换原角色承接模板？')) return;
      const base = pick === 'parallel_neutral' && (sourceChar || draft.sourceCharSnapshot)
        ? createParallelCampaignForChar(sourceChar || { id: draft.sourceCharId, ...draft.sourceCharSnapshot }, { id: draft.id, title: draft.title })
        : createCampaignFromPreset(pick, { id: draft.id, title: draft.title, sourceCharId: draft.sourceCharId, sourceCharSnapshot: draft.sourceCharSnapshot });
      draft = normalizeRpgCampaign({ ...base, playerPersona: draft.playerPersona, partnerPersona: draft.partnerPersona, cast: draft.cast });
      render(); showToast?.('已套用模板'); return;
    }
    if (e.target.closest?.('[data-rs-ai]')) {
      readCurrentTabIntoDraft();
      if (!aiIdea.trim()) return showToast?.('请先用一句话描述你想玩的剧本世界');
      aiBusy = true; aiPreviewNote = '正在由主模型生成剧本蓝图与初始字段…'; render();
      try {
        const gen = await generateRpgBlueprintWithAi(aiIdea, { perspective: draft.perspective, sourceChar });
        draft = { ...gen, id: draft.id, playerPersona: draft.playerPersona };
        aiPreviewNote = `已生成「${draft.title}」（${draft.fields.length} 字段 / ${draft.kbEntries.length} 世界书），请检查确认后再开局。`;
      } catch (err) { aiPreviewNote = `生成失败：${err?.message || err}`; }
      finally { aiBusy = false; render(); }
      return;
    }
    if (e.target.closest?.('[data-rs-addkb]')) {
      const content = modal.querySelector('#rs-nk-body')?.value.trim();
      if (!content) return showToast?.('请填写世界书正文');
      const act = modal.querySelector('#rs-nk-act').value;
      const entry = normalizeRpgKbEntry({
        title: modal.querySelector('#rs-nk-title').value.trim(), activation: act, keywords: modal.querySelector('#rs-nk-kw').value,
        threshold: act === 'threshold' ? { fieldKey: modal.querySelector('#rs-nk-fld').value, op: modal.querySelector('#rs-nk-op').value, value: modal.querySelector('#rs-nk-thv').value } : null, content
      }, draft.kbEntries.length);
      if (entry) draft.kbEntries.push(entry);
      render(); return;
    }
    const delKb = e.target.closest?.('[data-rs-delkb]');
    if (delKb) { draft.kbEntries.splice(Number(delKb.dataset.rsDelkb), 1); render(); return; }
    if (e.target.closest?.('[data-rs-export]')) {
      readCurrentTabIntoDraft();
      const json = exportCampaignBlueprintJson(draft);
      try { await navigator.clipboard.writeText(json); showToast?.('蓝图 JSON 已复制到剪贴板'); } catch { prompt('复制蓝图 JSON：', json); }
      return;
    }
    if (e.target.closest?.('[data-rs-save]')) {
      readCurrentTabIntoDraft();
      const saved = upsertRpgCampaign(draft);
      refreshCampaignEpochs(saved);
      flushNativeSettings(); modal.hidden = true; onSaved?.(saved);
      showToast?.(`已保存剧本「${saved.title}」并立即刷新冻结纪元`); return;
    }
    if (e.target.closest?.('[data-rs-launch]')) {
      readCurrentTabIntoDraft();
      const res = createRpgCampaignSession({ appStore: getStore?.(), campaign: draft, sourceChar });
      const nextStore = saveAppStore(res.appStore);
      flushNativeSettings(); modal.hidden = true; onLaunched?.(nextStore, res);
      showToast?.(`已开启剧本「${res.campaign.title}」`);
    }
  };
  modal.hidden = false;
  render();
}

export function launchParallelRpgForCharacter({ modal, character, getStore, onLaunched, showToast } = {}) {
  if (!character?.id) { showToast?.('请先打开一位角色的私聊'); return; }
  openRpgStudioModal(modal, { sourceChar: character, getStore, onLaunched, showToast });
}
