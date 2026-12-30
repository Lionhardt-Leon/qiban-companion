/* Zero-DOM Companion vs Office (Assistant) 1:1 isolated parameter model, dual max_tokens & truncation guard. */

export const DEFAULT_ASSISTANT_MAX_TOKENS = 8192;
export const DEFAULT_ASSISTANT_THINKING_MAX_TOKENS = 32768;
export const MODE_AUTO_SUMMARY_MIN_COMPRESSIBLE = 12;

const VALID_EFFORTS = new Set(['disabled', 'low', 'medium', 'high', 'max']);
const THINKING_OFF_VALUES = new Set(['', 'disabled', 'none', 'off', 'false', '0']);

const clampNum = (v, min, max, fb) => {
  if (v === null || v === undefined || v === '') return fb;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
};

export const DEFAULT_ASSISTANT_PARAMS = Object.freeze({
  temperature: 0.25,
  frequencyPenalty: 0,
  presencePenalty: 0,
  reasoningEffort: 'low',
  maxTokens: DEFAULT_ASSISTANT_MAX_TOKENS,
  thinkingMaxTokens: DEFAULT_ASSISTANT_THINKING_MAX_TOKENS,
  stream: true,
  historyLimit: 120,
  autoSummaryEnabled: true,
  autoSummaryLazyEnabled: true,
  backgroundLightModelEnabled: true,
  backgroundLightModel: '',
  tailSaverEnabled: false,
  softTokenThreshold: 35_000,
  hardTokenThreshold: 70_000,
  lazyIdleMinutes: 25,
  autoSummaryMsgThreshold: 60,
  autoSummaryTokenThreshold: 20_000,
  autoSummaryKeepRecent: 20,
  skipCompanionTuning: true
});

export function getDefaultAssistantParams() {
  return { ...DEFAULT_ASSISTANT_PARAMS };
}

export function isThinkingEnabledEffort(effort = '') {
  return !THINKING_OFF_VALUES.has(String(effort ?? '').trim().toLowerCase());
}

export function normalizeAssistantParams(raw = null) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawEffort = src.reasoningEffort ?? src.thinkingMode;
  const effortStr = String(rawEffort ?? '').trim().toLowerCase();
  const reasoningEffort = VALID_EFFORTS.has(effortStr)
    ? effortStr
    : (effortStr === 'off' || effortStr === 'none' ? 'disabled' : DEFAULT_ASSISTANT_PARAMS.reasoningEffort);
  const autoSummaryMsgThreshold = Math.round(
    clampNum(src.autoSummaryMsgThreshold, 24, 200, DEFAULT_ASSISTANT_PARAMS.autoSummaryMsgThreshold)
  );
  const maxKeepRecent = Math.max(6, Math.min(60, autoSummaryMsgThreshold - MODE_AUTO_SUMMARY_MIN_COMPRESSIBLE));
  const softTokenThreshold = Math.round(
    clampNum(src.softTokenThreshold, 4_000, 110_000, DEFAULT_ASSISTANT_PARAMS.softTokenThreshold)
  );
  const hardTokenThreshold = Math.round(
    clampNum(
      src.hardTokenThreshold,
      softTokenThreshold,
      120_000,
      Math.max(softTokenThreshold, DEFAULT_ASSISTANT_PARAMS.hardTokenThreshold)
    )
  );
  const maxTokens = Math.round(clampNum(src.maxTokens, 256, 65_536, DEFAULT_ASSISTANT_MAX_TOKENS));
  const thinkingMaxTokens = Math.round(
    clampNum(src.thinkingMaxTokens, 1024, 65_536, DEFAULT_ASSISTANT_THINKING_MAX_TOKENS)
  );
  return {
    temperature: Math.round(clampNum(src.temperature, 0, 2, DEFAULT_ASSISTANT_PARAMS.temperature) * 100) / 100,
    frequencyPenalty: Math.round(clampNum(src.frequencyPenalty, 0, 1, DEFAULT_ASSISTANT_PARAMS.frequencyPenalty) * 100) / 100,
    presencePenalty: Math.round(clampNum(src.presencePenalty, 0, 1, DEFAULT_ASSISTANT_PARAMS.presencePenalty) * 100) / 100,
    reasoningEffort,
    maxTokens,
    thinkingMaxTokens,
    stream: src.stream !== false,
    historyLimit: Math.round(clampNum(src.historyLimit, 4, 240, DEFAULT_ASSISTANT_PARAMS.historyLimit)),
    autoSummaryEnabled: src.autoSummaryEnabled !== false,
    autoSummaryLazyEnabled: src.autoSummaryLazyEnabled !== false,
    backgroundLightModelEnabled: src.backgroundLightModelEnabled !== false,
    backgroundLightModel: String(src.backgroundLightModel || '').trim().slice(0, 120),
    tailSaverEnabled: src.tailSaverEnabled === true,
    softTokenThreshold,
    hardTokenThreshold,
    lazyIdleMinutes: Math.round(clampNum(src.lazyIdleMinutes, 5, 240, DEFAULT_ASSISTANT_PARAMS.lazyIdleMinutes)),
    autoSummaryMsgThreshold,
    autoSummaryTokenThreshold: Math.round(
      clampNum(src.autoSummaryTokenThreshold, 4_000, 120_000, DEFAULT_ASSISTANT_PARAMS.autoSummaryTokenThreshold)
    ),
    autoSummaryKeepRecent: Math.round(
      clampNum(
        src.autoSummaryKeepRecent,
        6,
        maxKeepRecent,
        Math.min(DEFAULT_ASSISTANT_PARAMS.autoSummaryKeepRecent, maxKeepRecent)
      )
    ),
    skipCompanionTuning: src.skipCompanionTuning !== false
  };
}

export function isAssistantConversation(conversation = null) {
  return conversation?.mode === 'assistant';
}

export function resolveEffectiveParams(settings = {}, conversation = null, { advancedSettings = null } = {}) {
  const s = settings && typeof settings === 'object' ? settings : {};
  if (isAssistantConversation(conversation)) {
    return {
      mode: 'assistant',
      ...normalizeAssistantParams(s.assistantParams)
    };
  }
  const adv = advancedSettings && typeof advancedSettings === 'object' ? advancedSettings : {};
  const msgThreshold = Math.round(clampNum(adv.autoSummaryMsgThreshold, 24, 200, 60));
  const maxKeep = Math.max(6, Math.min(60, msgThreshold - MODE_AUTO_SUMMARY_MIN_COMPRESSIBLE));
  const softTok = Math.round(clampNum(adv.softTokenThreshold, 4_000, 110_000, 35_000));
  const hardTok = Math.round(clampNum(adv.hardTokenThreshold, softTok, 120_000, Math.max(softTok, 70_000)));
  const compEffort = VALID_EFFORTS.has(s.reasoningEffort) ? s.reasoningEffort : 'disabled';
  return {
    mode: conversation?.mode || 'companion',
    temperature: Math.round(clampNum(s.temperature, 0, 2, 0.8) * 100) / 100,
    frequencyPenalty: Math.round(clampNum(s.frequencyPenalty, 0, 1, 0) * 100) / 100,
    presencePenalty: Math.round(clampNum(s.presencePenalty, 0, 1, 0) * 100) / 100,
    reasoningEffort: compEffort,
    maxTokens: Number.isFinite(Number(s.maxTokens)) && Number(s.maxTokens) > 0 ? Math.round(Number(s.maxTokens)) : 0,
    thinkingMaxTokens: 0,
    stream: s.stream !== false,
    historyLimit: Math.round(clampNum(adv.historyLimit, 4, 240, 80)),
    autoSummaryEnabled: adv.autoSummaryEnabled !== false,
    autoSummaryLazyEnabled: adv.autoSummaryLazyEnabled !== false,
    backgroundLightModelEnabled: adv.backgroundLightModelEnabled !== false,
    backgroundLightModel: String(adv.backgroundLightModel || '').trim().slice(0, 120),
    tailSaverEnabled: adv.tailSaverEnabled === true,
    softTokenThreshold: softTok,
    hardTokenThreshold: hardTok,
    lazyIdleMinutes: Math.round(clampNum(adv.lazyIdleMinutes, 5, 240, 25)),
    autoSummaryMsgThreshold: msgThreshold,
    autoSummaryTokenThreshold: Math.round(clampNum(adv.autoSummaryTokenThreshold, 4_000, 120_000, 20_000)),
    autoSummaryKeepRecent: Math.round(clampNum(adv.autoSummaryKeepRecent, 6, maxKeep, Math.min(20, maxKeep))),
    skipCompanionTuning: false
  };
}

export function applyEffectiveModeToSettings(settings = {}, conversation = null, { advancedSettings = null } = {}) {
  const effParams = resolveEffectiveParams(settings, conversation, { advancedSettings });
  const effectiveSettings = isAssistantConversation(conversation)
    ? {
      ...settings,
      temperature: effParams.temperature,
      frequencyPenalty: effParams.frequencyPenalty,
      presencePenalty: effParams.presencePenalty,
      reasoningEffort: effParams.reasoningEffort,
      stream: effParams.stream
    }
    : settings;
  const effectiveAdvanced = isAssistantConversation(conversation)
    ? {
      ...(advancedSettings || {}),
      historyLimit: effParams.historyLimit,
      autoSummaryEnabled: effParams.autoSummaryEnabled,
      autoSummaryLazyEnabled: effParams.autoSummaryLazyEnabled,
      backgroundLightModelEnabled: effParams.backgroundLightModelEnabled,
      backgroundLightModel: effParams.backgroundLightModel,
      tailSaverEnabled: effParams.tailSaverEnabled,
      softTokenThreshold: effParams.softTokenThreshold,
      hardTokenThreshold: effParams.hardTokenThreshold,
      lazyIdleMinutes: effParams.lazyIdleMinutes,
      autoSummaryMsgThreshold: effParams.autoSummaryMsgThreshold,
      autoSummaryTokenThreshold: effParams.autoSummaryTokenThreshold,
      autoSummaryKeepRecent: effParams.autoSummaryKeepRecent
    }
    : (advancedSettings || {});
  return { effParams, effectiveSettings, effectiveAdvanced };
}

export function resolveEffectiveMaxTokens(settings = null, conversation = null, {
  thinkingEnabled = null,
  reasoningEffort = '',
  lengthCfg = null
} = {}) {
  const presetCap = Number(lengthCfg?.maxTokens) > 0 ? Math.round(Number(lengthCfg.maxTokens)) : 0;
  if (!isAssistantConversation(conversation)) {
    return presetCap;
  }
  const hasExplicitAp = Boolean(settings && typeof settings === 'object' && settings.assistantParams && typeof settings.assistantParams === 'object');
  const ap = normalizeAssistantParams(settings?.assistantParams);
  const legacyMax = Number.isFinite(Number(settings?.maxTokens)) && Number(settings?.maxTokens) > 0
    ? Math.round(Number(settings.maxTokens))
    : 0;
  const isThinking = typeof thinkingEnabled === 'boolean'
    ? thinkingEnabled
    : isThinkingEnabledEffort(reasoningEffort || ap.reasoningEffort);
  if (isThinking) {
    return Math.max(ap.thinkingMaxTokens, ap.maxTokens, legacyMax);
  }
  if (!ap.skipCompanionTuning && presetCap > 0) {
    return presetCap;
  }
  if (!hasExplicitAp && legacyMax > 0) {
    return legacyMax;
  }
  return Math.max(ap.maxTokens, legacyMax);
}
