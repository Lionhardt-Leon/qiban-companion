(() => {
  'use strict';

  /**
   * Builds markup and manages non-relocating preview-slot binding for the
   * Android Home "appearance" (角色预览) pane.
   */
  function buildMarkup(ctx) {
    const {
      escape,
      icon,
      selected,
      state,
      modelName,
      readyData,
      button,
      check,
      slider,
      characterNames
    } = ctx;
    const subtitle = (selected || state?.selectedModel)
      ? escape(modelName())
      : '角色资源迁移预览';
    const modelRows = (state.models || []).map(m => {
      const label = escape(m.name || (characterNames[m.id] || m.id));
      const badge = m.id === state.selectedModel
        ? icon('checkmark.circle.fill')
        : icon('chevron.right');
      return `<button data-model="${escape(m.id)}" class="nav-row">`
        + `<span class="row-copy">${label}</span>${badge}</button>`;
    }).join('');
    const modelList = state.models?.length
      ? `<div class="section group">${modelRows}</div>`
      : '';
    const frameControls = readyData?.frameCount
      ? `<div class="inline">`
        + `${button('idle-toggle', '暂停待机')}`
        + `${button('idle-rewind', '回到开头')}`
        + `<span class="muted" id="preview-frame">1/${readyData.frameCount}</span>`
        + `</div>`
      : '';
    const morphControls = readyData?.morphs
      ? `<div class="section">`
        + `${check('expression-blink', '自动眨眼', true)}`
        + `${slider('expression-eyes', '闭眼', 0, 0, 1)}`
        + `${slider('expression-mouth', '张嘴', 0, 0, 1)}`
        + `${slider('expression-smile', '微笑', 0, 0, 1)}`
        + `${button('expression-reset', '重置表情')}`
        + `</div>`
      : '';
    return `<div class="character-preview">${icon('person.crop.rectangle.stack')}</div>`
      + `<p class="muted" style="text-align:center">${subtitle}</p>`
      + `<p style="text-align:center">导入角色 .snowbreak、官方 Q 版小人、.qmotion 通用动作包或网格 JSON。支持拖动旋转、双指缩放。</p>`
      + modelList
      + frameControls
      + morphControls
      + `<div class="grid">`
      + `${button('import', '选择角色 / 动作包', 'primary')}`
      + `${button('assets', 'App 文件夹', 'bordered')}`
      + `</div>`
      + `<p class="muted" style="text-align:center">版本 ${escape(state.version)} · 已导入的素材保存在本机</p>`;
  }

  function attachPreview({ slot, panelEl, modelEl, ready, stageSuspended, stage }) {
    if (!ready || !modelEl || !slot) {
      return false;
    }
    const attached = window.QibanStageLifecycle?.attachPreviewSlot?.(slot, panelEl);
    if (!stageSuspended) {
      stage({ type: 'resume' });
    }
    const blinkToggle = document.querySelector('#expression-blink');
    if (blinkToggle) {
      blinkToggle.onchange = e => {
        stage({ type: 'expression', value: { autoBlink: e.target.checked } });
      };
    }
    return Boolean(attached);
  }

  async function toggleChibi(ctx) {
    const {
      state,
      isSnowbreak,
      characterNames,
      chibiVariantByChar,
      getLastNormalModel,
      setLastNormalModel,
      setPendingChibiVariant,
      preference,
      selectModel,
      stage,
      notice,
      syncARUI
    } = ctx;
    const models = state.models || [];
    const hasHeimdall = models.some(m => m.id === 'HeimdallQ');
    if (state.selectedModel === 'HeimdallQ') {
      const prev = getLastNormalModel();
      const target = (prev && prev !== 'HeimdallQ' && models.some(m => m.id === prev))
        ? prev
        : (models.find(m => m.id !== 'HeimdallQ' && isSnowbreak(m.id))?.id || '');
      await preference('proportionMode', 'normal');
      if (target) {
        await selectModel(target);
        notice('已切回 1:1 原比例：' + (characterNames[target] || target));
      } else {
        stage({ type: 'proportionMode', mode: 'normal' });
        notice('已切回 1:1 原比例。');
      }
      syncARUI();
      return;
    }
    if (hasHeimdall) {
      if (isSnowbreak(state.selectedModel)) {
        setLastNormalModel(state.selectedModel);
      }
      setPendingChibiVariant(chibiVariantByChar[state.selectedModel] || '');
      await preference('proportionMode', 'normal');
      await selectModel('HeimdallQ');
      notice('已切换至海姆达尔向前冲官方 Q 版小人！');
      syncARUI();
      return;
    }
    const next = state.preferences?.proportionMode === 'chibi' ? 'normal' : 'chibi';
    await preference('proportionMode', next);
    stage({ type: 'proportionMode', mode: next });
    syncARUI();
    notice(
      next === 'chibi'
        ? '已切换为程序化 Q 版比例（导入 HeimdallRush-Chibi-4K-v1.snowbreak 可解锁官方 Q 版小人）。'
        : '已恢复 1:1 原比例。'
    );
  }

  window.QibanHomeAppearance = {
    buildMarkup,
    attachPreview,
    toggleChibi
  };
})();
