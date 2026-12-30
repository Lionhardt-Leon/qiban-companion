/* Pure zero-DOM thinking/length truncation detection & assistant reply metadata builder. */

export function evaluateTruncatedEmptyReply({
  text = '',
  reasoning = '',
  finishReason = '',
  usage = null,
  maxTokens = 0,
  isAssistant = false
} = {}) {
  const hasText = Boolean(String(text || '').trim());
  const reasoningLen = String(reasoning || '').trim().length;
  const compTokens = Number(usage?.completion_tokens) || 0;
  const maxTok = Number(maxTokens) > 0 ? Math.round(Number(maxTokens)) : 0;
  const fr = String(finishReason || '').trim().toLowerCase();
  const hitBudget = fr === 'length' || (maxTok > 0 && compTokens >= maxTok * 0.92);
  const thinkingExhausted = !hasText && reasoningLen > 0 && (hitBudget || maxTok > 0 || reasoningLen >= 100);
  const lengthEmpty = !hasText && fr === 'length';
  const truncatedEmpty = thinkingExhausted || lengthEmpty;
  const truncatedPartial = hasText && (fr === 'length' || (maxTok > 0 && compTokens >= maxTok * 0.98));
  let notice = '';
  let reason = 'ok';
  if (thinkingExhausted) {
    reason = 'thinking_budget_exhausted';
    notice = isAssistant
      ? '思考过程耗尽当前输出上限，正文未能输出。可在「设置 → 办公助手参数」调高思考输出上限，或点击下方继续生成 / 重试。'
      : '思考过程耗尽当前输出上限，正文未能输出。可适当降低思考档位或点击下方继续生成 / 重试。';
  } else if (lengthEmpty) {
    reason = 'length_empty';
    notice = isAssistant
      ? '回复触及当前输出上限未能生成正文。可在「设置 → 办公助手参数」调高输出上限，或点击下方重试。'
      : '回复触及当前输出上限未能生成正文，请点击下方重试。';
  } else if (truncatedPartial) {
    reason = 'length_partial';
  }
  return {
    truncatedEmpty,
    truncatedPartial,
    reason,
    notice,
    maxTokens: maxTok,
    completionTokens: compTokens,
    reasoningLen
  };
}

export function buildCompletedAssistantMeta({
  result = {},
  replyText = '',
  trunc = null,
  kbGuard = null,
  savedTs = Date.now(),
  statePatch = null,
  rpgPatch = null,
  rpgChoices = null,
  galExpressionId = ''
} = {}) {
  const swipeEntry = {
    text: replyText,
    reasoning: result.reasoning || '',
    model: result.model || '',
    createdAt: savedTs,
    ...(result.proApplied ? { proOverride: true } : {}),
    ...(statePatch ? { statePatch } : {}),
    ...(rpgPatch ? { rpgPatch } : {}),
    ...(rpgChoices?.length ? { rpgChoices } : {})
  };
  return {
    modelReplySucceeded: true,
    swipes: [swipeEntry],
    swipeIndex: 0,
    ...(trunc?.truncatedEmpty ? { qibanTruncatedEmpty: true, qibanTruncatedReason: trunc.reason } : {}),
    ...(kbGuard?.triggered ? { qibanKbUnverified: true, ...(kbGuard.folderName ? { qibanKbUnverifiedFolder: kbGuard.folderName } : {}) } : {}),
    ...(statePatch ? { qibanStatePatch: statePatch } : {}),
    ...(rpgPatch ? { qibanRpgPatch: rpgPatch } : {}),
    ...(rpgChoices?.length ? { qibanRpgChoices: rpgChoices } : {}),
    ...(galExpressionId ? { qibanGalExpression: galExpressionId } : {}),
    ...(result.model ? { model: result.model } : {}),
    ...(result.proApplied ? { proOverride: true } : {}),
    ...(result.toolCalls?.length ? { toolCalls: result.toolCalls } : {}),
    ...(result.reasoning ? { reasoning: result.reasoning, reasoningProvider: result.reasoningProvider } : {})
  };
}
