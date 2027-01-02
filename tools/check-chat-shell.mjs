import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

import {
  STORAGE_KEY,
  appendMessage,
  createGroupConversation,
  deleteGroupConversation,
  loadAppStore,
  normalizeCharacterRecord,
  normalizeGroupSettings,
  onStoreUpdated,
  saveAppStore,
  updateGroupConversation
} from '../chat-shell/js/storage.js';
import {
  PRO_OVERRIDE_KEY,
  SETTINGS_KEY,
  THEME_KEY,
  getAdvancedSettings,
  getCompanionGlobalPrompt,
  getDefaultChatProvider,
  getDefaultTtsProvider,
  getProOverrideConfig,
  getSettings,
  getThemeSettings,
  isProOnceArmed,
  isProOverrideConfigured,
  onSettingsUpdated,
  resolveBackgroundLightProvider,
  saveAdvancedSettings,
  saveCompanionGlobalPrompt,
  saveProOverrideConfig,
  saveSettings,
  saveThemeSettings,
  setProOnceArmed
} from '../chat-shell/js/settings.js';
import { escapeHtml, renderMarkdown } from '../chat-shell/js/markdown.js';
import {
  DEEPSEEK_THINKING_LEVELS,
  buildProviderRequest,
  clearLastRequestSnapshot,
  extractUsageStats,
  getLastRequestSnapshot,
  getThinkingLevelsForProvider,
  isDeepSeekEndpoint,
  normalizeEffortForProvider,
  parseSseStream,
  requestLlmCompletion
} from '../chat-shell/js/llm_request.js';
import {
  buildContinueContext,
  buildPrivateMessages,
  buildSystemPrompt,
  completePrivateMessageReply,
  continuePrivateMessageReply,
  formatUserContentForModel,
  requestCharacterReply
} from '../chat-shell/js/chat_engine.js';
import {
  buildSystemPrompt as directBuildSystemPrompt,
  formatUserContentForModel as directFormatUserContentForModel
} from '../chat-shell/js/prompt_builder.js';
import {
  buildContinueContext as directBuildContinueContext,
  continuePrivateMessageReply as directContinuePrivateMessageReply
} from '../chat-shell/js/chat_continue.js';
import {
  DEFAULT_SOUL_PREFS,
  MAX_ROLLOUTS_GLOBAL,
  MAX_ROLLOUTS_PER_PERSONA,
  MAX_TOMBSTONES_PER_PERSONA,
  MAX_VAULT_BYTES,
  SOUL_PREFS_KEY,
  SOUL_SYNC_KEYS,
  SOUL_VAULT_KEY,
  estimateSoulFootprint,
  hasMemoryTombstone,
  isParallelThread,
  isSoulConversation,
  loadSoulPrefs,
  loadSoulVault,
  memoryFingerprint,
  normalizeConversationSoulFields,
  personaIdOf,
  recordMemoryTombstone,
  saveSoulPrefs,
  saveSoulVault
} from '../chat-shell/js/soul_store.js';
import {
  DELTA_MAX_CHARS,
  EPOCH_IDLE_MS,
  EPOCH_MAX_CHARS,
  FACET_META,
  FACET_ORDER,
  buildEpochText,
  buildMemDeltaBlock,
  buildThreadNotesBlock,
  computeMemRev,
  ensureMemEpoch,
  facetOf,
  getEpochPromptText,
  hasValidMemEpoch,
  shouldRefreshEpoch
} from '../chat-shell/js/memory_epoch.js';
import {
  DEFAULT_IDLE_GAP_MS,
  DEFAULT_MIN_MSGS,
  ROLLOUT_SYSTEM_PROMPT,
  buildRolloutPrompt,
  maybeRunMemoryRollout,
  parseRolloutText,
  refreshConversationEpoch,
  selectRolloutSlice
} from '../chat-shell/js/memory_rollout.js';
import {
  CONCERN_TTL_MS,
  DIRECTORY_SECTIONS,
  FUSION_INTERVAL_MS,
  FUSION_MIN_ROLLOUTS,
  FUSION_SYSTEM_PROMPT,
  MAX_DIR_CHARS,
  applyFusionOps,
  buildFusionPrompt,
  deletePersonaRollout,
  evaluateFusionTrigger,
  isFusionInFlight,
  maybeRunMemoryFusion,
  parseFusionOutput,
  runManualFusion,
  saveUserDirectoryEdit,
  truncateAtSentence,
  undoLastDirectoryFusion
} from '../chat-shell/js/memory_fusion.js';
import {
  MAX_RECALL_CHARS,
  RECALL_RULE,
  RECALL_TOOL_DEF,
  RECALL_TOOL_NAME,
  buildRecallLocalTools,
  recallMemory
} from '../chat-shell/js/memory_recall.js';
import {
  DIARY_SYSTEM_PROMPT,
  MAX_DIARIES_PER_PERSONA,
  MAX_DIARY_CHARS,
  countUnreadDiaries,
  evaluateDiaryTrigger,
  generateBondDiary,
  isoWeekKey,
  listBondDiaries,
  markDiaryRead,
  maybeRunBondDiary,
  shareDiaryToConversation,
  truncateDiaryAtSentence
} from '../chat-shell/js/bond_diary.js';
import {
  DYNAMIC_KB_MAX_CHARS,
  LOCAL_STOP_WORDS,
  MIN_SEMANTIC_OVERLAP,
  PREV_HISTORY_MAX_CHARS,
  PRIMARY_QUERY_MAX_CHARS,
  STRUCTURED_ITEM_MAX_CHARS,
  buildStructuredPromptBlock,
  extractLocalKeywords,
  mergeOrganizedItems,
  normalizeItem,
  organizeTextLocally,
  selectActiveItems,
  tokenizeCjk
} from '../chat-adapter/kb-memory-core.js';
import {
  AUTO_REBASE_THRESHOLD,
  DEFAULT_STATE_FIELDS,
  STATE_TAIL_MAX_CHARS,
  STATE_TAIL_SAVER_MAX_CHARS,
  buildStateProtocol,
  buildTimeContext,
  deriveStateCard,
  formatStateTail,
  getCompactFields,
  isStateCardEnabled,
  maskStreamingState,
  patchOf,
  rebaseStateCard,
  splitStateBlock
} from '../chat-shell/js/state_card.js';
import { cleanupLegacyNativeArchive, configureManagedProviders, handleCallTurnDetail, handleSuspend, initNativeSync, installSafeNativeHooks, shouldSuppressBulkAutoTts } from '../chat-shell/js/native_sync.js';
import { buildSlimMirrorEntry, computeMirrorFieldEdits, hashMessageSignature, hashMirrorText, migrateSigHashes, slimMirrorsMap } from '../chat-shell/js/mirror_hash.js';
import { signature as messageSignature } from '../chat-adapter/identity.js';
import {
  CONTINUE_INSTRUCTION,
  buildContinueMessages,
  commitRegenerateSwipe,
  deleteMessage,
  deleteThread,
  editMessageWithSwipe,
  forkConversationAt,
  getMessageSwipes,
  mergeContinuedReply,
  prepareRegenerateSwipe,
  rollbackRegenerateSwipe,
  switchMessageSwipe
} from '../chat-shell/js/message_actions.js';
import {
  DEFAULT_REGEX_RULES,
  REGEX_STORAGE_KEY,
  applyDisplayRegex,
  applySpeechRegex,
  loadRegexRules,
  renderSafeDisplayHtml,
  resetRegexRules,
  safeRegexReplace,
  saveRegexRules,
  validateRegexRule
} from '../chat-shell/js/regex_engine.js';
import {
  KB_STORAGE_KEY,
  MEM_STORAGE_KEY,
  computeKbBadgeSummary,
  deleteStructuredItem,
  extractChatMemoryWithAi,
  importStructuredDocs,
  isLockedMemory,
  listStructuredItems,
  loadStructuredItems,
  markActiveMemoryEpochStale,
  migrateLegacyGraphMemories,
  persistStructuredItems,
  reconcileUnifiedChatMemory,
  toggleStructuredItem,
  upsertStructuredItem
} from '../chat-shell/js/kb_memory_service.js';
import {
  STICKER_STORAGE_KEY,
  applyCharacterStickerReply,
  buildCharacterStickerPrompt,
  dispatchFollowUpSticker,
  getCharacterStickerPack,
  ingestStickerFiles,
  isAnimatedImageBytes,
  saveWebPackForCharacter,
  streamZipImagesAsync,
  updateStickerMeta
} from '../chat-shell/js/sticker_service.js';
import {
  GAL_DYNAMIC_MAX_CHARS,
  WORLD_KEY,
  bindCharacterModel,
  canStartNativeCall,
  clearActiveGalSession,
  deleteGalNote,
  extractActiveGalExpression,
  getGalDynamicContext,
  getGalSystemContext,
  loadGalWorld,
  notesFor,
  saveGalNote,
  setActiveGalSession,
  switchConversationScene
} from '../chat-shell/js/gal_service.js';
import {
  collectBotMentionCandidates,
  collectMentionedParticipants,
  extractAtQueryAtCursor,
  parseRoundtableJson,
  stripLifeLogsSection
} from '../chat-shell/js/roundtable_parser.js';
import {
  buildGroupMessages,
  formatGroupMemoryScope,
  resetRoundtableState,
  runRoundtableTurn,
  sendGroupPlayerMessage
} from '../chat-shell/js/roundtable_engine.js';
import {
  bargeIn,
  buildCameraConstraints,
  captureVideoFrame,
  endGroupCall,
  getGroupCallState,
  registerMediaStream,
  sendGroupCallTurn,
  setVideoFrameProvider,
  startCameraStream,
  startGroupCall,
  toggleGroupCallOption,
  trackActivePlayback,
  truncateBargeInText
} from '../chat-shell/js/group_call_service.js';
import {
  DYNAMIC_TAIL_MAX_CHARS,
  DYNAMIC_TAIL_SAVER_MAX_CHARS,
  UNIFIED_BLOCK_MAX_CHARS,
  UNIFIED_ITEM_MAX_CHARS,
  attachDynamicTail,
  dedupeTailBlock,
  deleteUnifiedMemoryItems,
  isLocalMemoryRouteUnsupported,
  replaceChatUnifiedMemoryItems,
  resetLocalMemoryCircuitBreaker,
  searchUnifiedMemory
} from '../chat-shell/adapter/kv-cache.js';
import { GROUP_POOL_STORAGE_KEY, resetChannelHealth, saveGroupPoolConfig } from '../chat-shell/adapter/roundtable-pool.js';
import {
  CHAT_IMAGE_JPEG_QUALITY,
  CHAT_IMAGE_MAX_SIDE,
  PDF_MAX_CHARS,
  PDF_MAX_PAGES,
  PDF_UNSUPPORTED_MSG,
  canExtractPdfNative,
  compressChatImageAttachment,
  extractPdfAttachment,
  formatAttachmentChipLabel,
  isPdfFile,
  processSelectedFiles
} from '../chat-shell/js/pdf_service.js';
import { compressStaticStickerImage } from '../chat-shell/js/sticker_ingest.js';
import { buildOpenAiToolsFromServers, runLlmWithMcpTools } from '../chat-shell/js/mcp_loop.js';
import {
  MCP_CONFIG_KEY,
  buildJsonRpcRequest,
  buildMcpHeaders,
  deleteMcpServer,
  loadMcpConfig,
  mcpCallTool,
  mcpListTools,
  saveMcpConfig,
  shouldEnableMcpForConversation,
  upsertMcpServer,
  validateRemoteHttpUrl
} from '../chat-shell/js/mcp_client.js';
import {
  WEBDAV_ALLOWED_KEYS,
  WEBDAV_CONFIG_KEY,
  WEBDAV_FORBIDDEN_KEYS,
  applyWebDavSnapshot,
  assertSnapshotSafe,
  buildWebDavHeaders,
  buildWebDavSnapshot,
  downloadWebDavSnapshot,
  loadWebDavConfig,
  saveWebDavConfig,
  testWebDavConnection,
  uploadWebDavSnapshot
} from '../chat-shell/js/webdav_sync.js';
import {
  buildSummaryCompressionMessages,
  clearConversationSummary,
  compressConversationHistory,
  getConversationSummaryInfo,
  saveConversationSummary,
  sliceHistoryWithSummary
} from '../chat-shell/js/context_summary.js';
import {
  buildContactsDirectory,
  openOrCreateCharacterConversation
} from '../chat-shell/js/contacts_directory.js';
import {
  AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS,
  estimateTextTokens,
  evaluateAutoSummaryTrigger,
  maybeRunAutoSummary
} from '../chat-shell/js/auto_summary.js';
import { collectSettingsSummary } from '../chat-shell/js/diag_export.js';
import {
  DIAG_KINDS,
  DIAG_SCHEMA,
  MAX_DIAG_LOGS,
  buildDiagnosticsJson,
  buildDiagnosticsMarkdown,
  clearDiagLogs,
  getDiagLogs,
  recordDiagEvent,
  redactDiagText,
  redactDiagValue
} from '../chat-shell/js/diag_logger.js';
import {
  VAULT_PROTECTED_KEYS,
  copyDiagnosticsText,
  exportDiagnosticsFile,
  formatDiagFilename,
  runApiBench,
  runBridgeAudit,
  runCameraBench,
  runStorageAudit,
  runTtsBench
} from '../chat-shell/js/diag_runner.js';
import {
  auditKbMatching,
  auditRegexRules,
  executeDiagCommand,
  parseDiagCommandLine
} from '../chat-shell/js/diag_commands.js';
import { computeHeaderActionVisibility } from '../chat-shell/js/ui_header.js';
import { buildMoreGroups, openMoreSheet } from '../chat-shell/js/ui_more_sheet.js';
import { mountStateCard, openStateCardPanel } from '../chat-shell/js/ui_state_card.js';
import {
  ACCENT_PRESETS,
  DEFAULT_THEME_MODE,
  THEME_PALETTES,
  computeAccentInk,
  normalizeThemeMode,
  pairedAccentForMode,
  resolveThemeVisuals
} from '../chat-shell/js/theme_tokens.js';
import {
  applyRpTypography,
  formatRpTextSegment,
  renderStreamingRpHtml
} from '../chat-shell/js/rp_typography.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHELL = join(ROOT, 'chat-shell');
let checks = 0;
function check(fn) { fn(); checks++; }

function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

// 1. Static CSP, literal <head>, mobile redlines & zero legacy RAG/graph checks
const indexHtml = await readFile(join(SHELL, 'index.html'), 'utf-8');
check(() => assert.ok(indexHtml.includes('<head>'), 'index.html must contain literal <head> for Android LocalOrigin'));
check(() => assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(indexHtml), 'no inline <script> allowed under CSP'));
check(() => assert.ok(!/\son[a-z]+\s*=/i.test(indexHtml), 'no inline HTML event handlers allowed under CSP'));

const themeCss = await readFile(join(SHELL, 'styles/theme.css'), 'utf-8');
for (const token of ['font-size: 16px', '100dvh', 'safe-area-inset-top', 'safe-area-inset-bottom', 'overscroll-behavior: none', 'touch-action: manipulation', '-webkit-touch-callout: none']) {
  check(() => assert.ok(themeCss.includes(token), `theme.css must enforce mobile redline: ${token}`));
}

const jsFiles = (await readdir(join(SHELL, 'js'))).filter(f => f.endsWith('.js'));
for (const file of jsFiles) {
  const src = await readFile(join(SHELL, 'js', file), 'utf-8');
  check(() => assert.ok(!/\beval\s*\(|new\s+Function\s*\(/.test(src), `${file} must not use eval/new Function`));
  check(() => assert.ok(!src.includes('chenbai_character_settings'), `${file} must not reference legacy settings`));
  check(() => assert.ok(!src.includes('tts_engine.js'), `${file} must not depend on legacy MiMO tts_engine.js`));
  check(() => assert.ok(!src.includes('knowledge_base.js'), `${file} must not depend on legacy RAG knowledge_base.js`));
  if (file !== 'kb_memory_service.js') {
    check(() => assert.ok(!src.includes('fritia_long_term_memory'), `${file} must not reference legacy graph memory`));
  }
}

// Verify ios/project.yml AND android/app/build.gradle stage all shared adapter & stage2d files without dev shims
const projectYml = await readFile(join(ROOT, 'ios/project.yml'), 'utf-8');
const androidGradle = await readFile(join(ROOT, 'android/app/build.gradle'), 'utf-8');
const requiredBundledShared = ['bridge.js', 'kv-cache.js', 'identity.js', 'message-ops.js', 'contact-repair.js', 'session-ops.js', 'kb-memory-core.js', 'stickers-core.js', 'gal-state.js', 'roundtable-pool.js', 'group-tts.js', 'tts-director.js', 'player.mjs', 'skeleton.mjs'];
for (const reqFile of requiredBundledShared) {
  check(() => assert.ok(projectYml.includes(reqFile), `ios/project.yml must bundle ${reqFile}`));
  check(() => assert.ok(androidGradle.includes(reqFile), `android/app/build.gradle must bundle ${reqFile}`));
}
check(() => assert.ok(!androidGradle.includes('packageSHA256') && !androidGradle.includes('CHAT_SHA256'), 'android/app/build.gradle must not read packageSHA256'));
check(() => assert.ok(!projectYml.includes('com.qiban.chatmodule'), 'ios/project.yml must not declare retired .qchat UTT'));

// Verify Phase 4 built-in default invariants across iOS & Android native containers
const iosLibrarySwift = await readFile(join(ROOT, 'ios/Sources/ChatModuleLibrary.swift'), 'utf-8');
const iosViewSwift = await readFile(join(ROOT, 'ios/Sources/ChatModuleView.swift'), 'utf-8');
const iosHomeSwift = await readFile(join(ROOT, 'ios/Sources/CompanionHome.swift'), 'utf-8');
const iosServerSwift = await readFile(join(ROOT, 'ios/Sources/ChatModuleServer.swift'), 'utf-8');
const androidOriginJava = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/LocalOrigin.java'), 'utf-8');
const androidMainJava = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/MainActivity.java'), 'utf-8');
check(() => assert.ok(!iosLibrarySwift.includes('packageSHA256') && !iosLibrarySwift.includes('Fritia_Online_CHAT'), 'ChatModuleLibrary.swift retired .qchat & upstream link'));
check(() => assert.ok(!iosViewSwift.includes('Fritia_Online_CHAT') && !iosViewSwift.includes('.qchat'), 'ChatModuleView.swift retired .qchat & GPL link'));
check(() => assert.ok(!iosHomeSwift.includes('useBuiltInChatShellToggle'), 'CompanionHome.swift removed Phase 1 preview toggle'));
check(() => assert.ok(iosServerSwift.includes('static let port:UInt16=49157'), 'ChatModuleServer.swift keeps stable 49157 loopback origin'));
check(() => assert.ok(androidOriginJava.includes('getAssets().open("chat-shell/"+path)') && androidOriginJava.includes('html.replace("<head>"'), 'LocalOrigin.java serves built-in chat-shell with <head> injection'));
check(() => assert.ok(!androidMainJava.includes('Fritia-Chat-Mobile') && androidMainJava.includes('".qiban.local"'), 'MainActivity.java removed .qchat gate while preserving virtual origin'));

for (const standaloneAdapter of ['roundtable-pool.js', 'group-tts.js']) {
  const rawAdapter = await readFile(join(ROOT, 'chat-adapter', standaloneAdapter), 'utf-8');
  check(() => assert.ok(!/\.\.\/\.\.\//.test(rawAdapter), `${standaloneAdapter} must have no out-of-bundle ../../ imports`));
}

// 2. Lossless fritia_next_chat_store round-trip with relaxed limits & all qiban* fields
const memStore = makeStorage();
const bigPrompt = 'P'.repeat(120_000);
const bigExamples = 'E'.repeat(65_000);
const bigScenario = 'S'.repeat(40_000);
const bigMsgText = 'M'.repeat(45_000);
const legacyStore = {
  version: 1,
  customRootFlag: 'keep-me',
  characters: [{
    id: 'qiban_card_1',
    qibanId: '11111111-2222-3333-4444-555555555555',
    name: '恩雅·测试超长名称'.repeat(5),
    description: '温柔细腻的伙伴',
    prompt: bigPrompt,
    examples: bigExamples,
    scenario: bigScenario,
    avatar: 'idb-media:av_1',
    tags: ['App人设'],
    extraCardField: 42
  }],
  conversations: [
    {
      id: 'private:qiban_card_1',
      type: 'private',
      title: '恩雅',
      avatar: 'idb-media:av_1',
      memberIds: ['qiban_card_1'],
      voiceReplyEnabled: true,
      qibanSessionId: 'sess-001',
      qibanThreadTitle: '傍晚的红茶',
      qibanThreadRoot: 'private:qiban_card_1',
      mode: 'companion'
    },
    {
      id: 'group:rt_1',
      type: 'group',
      title: '茶话会',
      memberIds: ['qiban_card_1'],
      unique_id: 'grp_u_1',
      groupSettings: { autoBotChat: true, maxParticipants: 6, botChainLimit: 3 }
    }
  ],
  messages: {
    'private:qiban_card_1': [{
      id: 'msg_legacy_1',
      role: 'assistant',
      speakerId: 'qiban_card_1',
      speakerName: '恩雅',
      text: bigMsgText,
      status: 'sent',
      createdAt: 1700000000000,
      attachments: [
        { id: 'att_img', type: 'image', name: 'pic.png', dataRef: 'idb-media:img_99', dataUrl: 'should-clear-when-ref', mime: 'image/png', size: 1234 },
        { id: 'att_tts', type: 'audio', name: 'App 全局配音', mime: 'audio/x-qiban', source: 'tts-reply', path: 'qiban-speech:%7B%22text%22%3A%22hi%22%7D' }
      ],
      meta: {
        qibanNativeId: 'NAT-001',
        qibanRevision: 3,
        qibanSpokenChinese: '你好呀',
        qibanSpokenJapanese: 'こんにちは',
        qibanGalExpression: 'happy',
        qibanStickerId: 'stk_1',
        modelReplySucceeded: true,
        reasoning: '思考内容',
        voiceReply: true
      }
    }]
  },
  activeConversationId: 'private:qiban_card_1'
};
saveAppStore(legacyStore, memStore);
const reloaded = loadAppStore(memStore);
check(() => assert.equal(reloaded.customRootFlag, 'keep-me'));
check(() => assert.equal(reloaded.characters[0].prompt.length, 120_000, 'prompt limit > 60k preserved'));
check(() => assert.equal(reloaded.characters[0].examples.length, 65_000, 'examples limit > 30k preserved'));
check(() => assert.equal(reloaded.characters[0].scenario.length, 40_000, 'scenario preserved'));
check(() => assert.equal(reloaded.characters[0].qibanId, '11111111-2222-3333-4444-555555555555'));
check(() => assert.equal(reloaded.characters[0].extraCardField, 42));
check(() => assert.equal(reloaded.conversations[0].qibanSessionId, 'sess-001'));
check(() => assert.equal(reloaded.conversations[0].qibanThreadTitle, '傍晚的红茶'));
check(() => assert.equal(reloaded.conversations[0].qibanThreadRoot, 'private:qiban_card_1'));
check(() => assert.equal(reloaded.conversations[0].voiceReplyEnabled, true));
check(() => assert.equal(reloaded.conversations[1].groupSettings.botChainLimit, 3, 'legacy group settings preserved'));
check(() => assert.equal(reloaded.messages['private:qiban_card_1'][0].text.length, 45_000, 'message text > 12k preserved'));
check(() => assert.equal(reloaded.messages['private:qiban_card_1'][0].attachments[0].dataRef, 'idb-media:img_99'));
check(() => assert.equal(reloaded.messages['private:qiban_card_1'][0].attachments[0].dataUrl, ''));
check(() => assert.equal(reloaded.messages['private:qiban_card_1'][0].meta.qibanNativeId, 'NAT-001'));
check(() => assert.equal(reloaded.messages['private:qiban_card_1'][0].meta.qibanGalExpression, 'happy'));
check(() => assert.equal(reloaded.messages['private:qiban_card_1'][0].meta.reasoning, '思考内容'));
const appended = appendMessage(reloaded, 'private:qiban_card_1', { id: 'msg_2', role: 'user', text: '测试追加' });
check(() => assert.equal(appended.messages['private:qiban_card_1'].length, 2));
check(() => assert.equal(normalizeCharacterRecord({ name: '角色A', background: '旧背景字段' }).scenario, '旧背景字段'));

// 3. Settings & Theme storage safety (vault token preservation + IDB-only wallpaper ref)
const setStorage = makeStorage({
  [SETTINGS_KEY]: JSON.stringify({
    chatProviders: [
      { id: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-flash' },
      { id: 'ds', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'qiban-vault:' + 'a'.repeat(64), model: 'deepseek-v4' }
    ],
    defaultChatProviderId: 'ds',
    temperature: 1.15,
    legacyFlag: true
  })
});
const loadedSet = getSettings(setStorage);
check(() => assert.equal(loadedSet.apiKey, 'qiban-vault:' + 'a'.repeat(64), 'vault token preserved'));
check(() => assert.equal(loadedSet.legacyFlag, true, 'unknown legacy settings preserved'));
check(() => assert.equal(getDefaultTtsProvider(loadedSet), null));
saveSettings({ presencePenalty: 0.25 }, setStorage);
check(() => assert.equal(getSettings(setStorage).presencePenalty, 0.25));

const themeSt = makeStorage();
saveThemeSettings({ mode: 'dark', accentId: 'sage', bgMediaRef: 'data:image/png;base64,HUGE', bgOpacity: 0.65, bgBlur: 16 }, themeSt);
const savedTheme = getThemeSettings(themeSt);
check(() => assert.equal(savedTheme.mode, 'obsidian', 'legacy dark mode normalizes to obsidian'));
check(() => assert.equal(savedTheme.accentId, 'sage'));
check(() => assert.equal(savedTheme.bgMediaRef, '', 'raw dataUrl wallpaper rejected from localStorage'));
saveThemeSettings({ bgMediaRef: 'idb-media:wall_1' }, themeSt);
check(() => assert.equal(getThemeSettings(themeSt).bgMediaRef, 'idb-media:wall_1'));
check(() => assert.ok(THEME_KEY.startsWith('fritia_'), 'theme key uses native persisted fritia_ prefix'));

// 4. Multi-protocol LLM requests: DeepSeek 4-level thinking, non-DeepSeek isolation, sampling, Responses API
const sampleMsgs = [{ role: 'system', content: 'SYS' }, { role: 'user', content: '你好' }];
const dsProvider = { id: 'ds', protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-ds', model: 'deepseek-flash' };
const dsOff = buildProviderRequest({ provider: dsProvider, settings: { temperature: 1.2, frequencyPenalty: 0, presencePenalty: 0 }, messages: sampleMsgs, reasoningEffort: 'disabled', depth0Config: { activeSlot: 0, frequencyPenalty: 0, slots: [] } });
check(() => assert.equal(isDeepSeekEndpoint(dsProvider), true));
check(() => assert.deepEqual(dsOff.body.thinking, { type: 'disabled' }, 'DeepSeek disabled sends thinking:{type:disabled}'));
check(() => assert.equal('reasoning_effort' in dsOff.body, false));
check(() => assert.equal('frequency_penalty' in dsOff.body, false, '0 frequency_penalty omitted'));
check(() => assert.equal('presence_penalty' in dsOff.body, false, '0 presence_penalty omitted'));
check(() => assert.equal(dsOff.body.temperature, 1.2));

for (const [lv, expected] of [['low', 'low'], ['medium', 'high'], ['high', 'high'], ['max', 'max']]) {
  const req = buildProviderRequest({ provider: dsProvider, settings: { temperature: 0.9, frequencyPenalty: 0.35, presencePenalty: 0.2 }, messages: sampleMsgs, reasoningEffort: lv, depth0Config: { activeSlot: 0, frequencyPenalty: 0, slots: [] } });
  check(() => assert.deepEqual(req.body.thinking, { type: 'enabled' }));
  check(() => assert.equal(req.body.reasoning_effort, expected, `DeepSeek maps ${lv} -> ${expected} (never illegal medium)`));
  check(() => assert.equal(req.body.frequency_penalty, 0.35));
  check(() => assert.equal(req.body.presence_penalty, 0.2));
}
check(() => assert.deepEqual(getThinkingLevelsForProvider(dsProvider), DEEPSEEK_THINKING_LEVELS, 'DeepSeek UI levels align with /v1/models (disabled/low/high/max)'));
check(() => assert.equal(normalizeEffortForProvider(dsProvider, 'medium'), 'high'));

const managedDs = { id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-flash' };
const managedReq = buildProviderRequest({ provider: managedDs, settings: { temperature: 0.8 }, messages: sampleMsgs, reasoningEffort: 'disabled', depth0Config: { activeSlot: 0, frequencyPenalty: 0, slots: [] } });
check(() => assert.deepEqual(managedReq.body.thinking, { type: 'disabled' }));
check(() => assert.equal('X-Qiban-Api-Key' in managedReq.headers, false, 'managed sentinel does not leak override header'));

// Non-DeepSeek endpoints must NEVER receive `thinking`
const nonDeepSeekProviders = [
  { id: 'oai', protocol: 'openai-chat', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-oai', model: 'gpt-4o' },
  { id: 'grok', protocol: 'openai-chat', baseUrl: 'https://api.x.ai/v1', apiKey: 'sk-x', model: 'grok-4' },
  { id: 'relay', protocol: 'openai-chat', baseUrl: 'https://relay.example.com/v1', apiKey: 'sk-r', model: 'deepseek-chat' },
  { id: 'ollama', protocol: 'openai-chat', baseUrl: 'http://127.0.0.1:11434/v1', apiKey: '', model: 'qwen3:8b' }
];
for (const p of nonDeepSeekProviders) {
  check(() => assert.equal(isDeepSeekEndpoint(p), false));
  for (const lv of ['disabled', 'low', 'medium', 'high']) {
    const r = buildProviderRequest({ provider: p, settings: { temperature: 0.7, frequencyPenalty: 0.3, presencePenalty: 0.2 }, messages: sampleMsgs, reasoningEffort: lv, depth0Config: { activeSlot: 0, frequencyPenalty: 0, slots: [] } });
    check(() => assert.equal('thinking' in r.body, false, `non-DeepSeek endpoint ${p.id} must never receive thinking (${lv})`));
    if (p.id === 'grok') {
      check(() => assert.equal('frequency_penalty' in r.body, false, 'grok-4 skips frequency_penalty'));
      check(() => assert.equal('presence_penalty' in r.body, false, 'grok-4 skips presence_penalty'));
    }
  }
}

// OpenAI Responses API protocol
const respProvider = { id: 'resp', protocol: 'openai-responses', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-r', model: 'gpt-5' };
const respReq = buildProviderRequest({ provider: respProvider, settings: { temperature: 0.5 }, messages: sampleMsgs, reasoningEffort: 'high' });
check(() => assert.equal(respReq.url, 'https://api.openai.com/v1/responses'));
check(() => assert.equal(respReq.body.instructions, 'SYS'));
check(() => assert.deepEqual(respReq.body.reasoning, { effort: 'high' }));
check(() => assert.equal('thinking' in respReq.body, false));

// SSE Streaming parser (Chat Completions with reasoning_content + Responses API)
function makeSseResponse(chunks) {
  const enc = new TextEncoder();
  let idx = 0;
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: new ReadableStream({
      pull(ctrl) {
        if (idx >= chunks.length) { ctrl.close(); return; }
        ctrl.enqueue(enc.encode(chunks[idx++]));
      }
    })
  };
}
const sseDeltas = [];
const chatSse = await parseSseStream(makeSseResponse([
  'data: {"choices":[{"delta":{"reasoning_content":"先分析"}}]}\n\n',
  'data: {"choices":[{"delta":{"reasoning_content":"问题","content":"你好"}}]}\n\n',
  'data: {"choices":[{"delta":{"content":"世界"}}]}\n\ndata: [DONE]\n\n'
]), 'openai-chat', { onDelta: d => sseDeltas.push(d) });
check(() => assert.equal(chatSse.reasoning, '先分析问题'));
check(() => assert.equal(chatSse.text, '你好世界'));
check(() => assert.equal(sseDeltas.length, 3));

const respSse = await parseSseStream(makeSseResponse([
  'event: response.reasoning_summary_text.delta\ndata: {"type":"response.reasoning_summary_text.delta","delta":"想一想"}\n\n',
  'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"回答完成"}\n\n'
]), 'openai-responses');
check(() => assert.equal(respSse.reasoning, '想一想'));
check(() => assert.equal(respSse.text, '回答完成'));

// 5. Depth 0 ephemeral injection & Companion vs Assistant mode isolation
const d0Config = {
  activeSlot: 1,
  frequencyPenalty: 0.35,
  slots: [
    { id: 1, name: '日常去八股', content: '自然细腻表达，不要机械套话。' },
    { id: 2, name: '暧昧慢热', content: '' },
    { id: 3, name: '深度特写', content: '' }
  ]
};
const charCard = { id: 'c1', qibanId: 'q1', name: '恩雅', prompt: '你是恩雅', scenario: '窗外下着小雨', examples: '你：早\n恩雅：早安' };
const companionConv = { id: 'private:c1', type: 'private', memberIds: ['c1'], mode: 'companion' };
const assistantConv = { id: 'private:c1', type: 'private', memberIds: ['c1'], mode: 'assistant' };
const historyStore = {
  characters: [charCard],
  conversations: [companionConv],
  messages: { 'private:c1': [{ id: 'u1', role: 'user', text: '今天写个排序算法', attachments: [], status: 'sent' }] }
};

let companionSearchCalls = 0, assistantSearchCalls = 0;
const capturedPayloads = [];
const mockFetch = async (_url, init) => {
  capturedPayloads.push(JSON.parse(init.body));
  return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '测试回复' } }] }), text: async () => JSON.stringify({ choices: [{ message: { content: '测试回复' } }] }) };
};
const testChatSettings = {
  chatProviders: [dsProvider], defaultChatProviderId: 'ds',
  temperature: 0.8, frequencyPenalty: 0, presencePenalty: 0, reasoningEffort: 'disabled', stream: false
};

// Companion mode: includes unified memory, static/dynamic KB, scenario, [act:...] rules, AND Depth 0 without mutating store
await requestCharacterReply({
  store: historyStore,
  conversation: companionConv,
  character: charCard,
  userText: '今天写个排序算法',
  userMessage: historyStore.messages['private:c1'][0],
  chatSettings: testChatSettings,
  depth0Config: d0Config,
  searchMemory: async () => { companionSearchCalls++; return '【本机统一记忆召回】\n- 喜欢手冲咖啡'; },
  kbBuilder: ({ mode }) => (mode === 'static' ? '【静态KB】银发温柔' : '【动态KB】聊算法时耐心讲解'),
  fetchImpl: mockFetch
});
const compBody = capturedPayloads[0];
check(() => assert.equal(companionSearchCalls, 1));
check(() => assert.ok(compBody.messages[0].content.includes('你是恩雅') && compBody.messages[0].content.includes('窗外下着小雨') && compBody.messages[0].content.includes('银发温柔') && compBody.messages[0].content.includes('[act:remind')));
check(() => assert.ok(compBody.messages.at(-1).content.includes('喜欢手冲咖啡')));
check(() => assert.ok(compBody.messages.at(-1).content.includes('（自然细腻表达，不要机械套话。）'), 'Depth 0 appended in companion mode'));
check(() => assert.equal('__qibanDepth0' in compBody, false, 'internal flag never sent over wire'));
check(() => assert.equal(historyStore.messages['private:c1'][0].text, '今天写个排序算法', 'original store never mutated by Depth 0'));

// Assistant office mode: strictly skips Depth 0, unified memory, companion KB, scenario & [act:...] tags
await requestCharacterReply({
  store: { ...historyStore, conversations: [assistantConv] },
  conversation: assistantConv,
  character: charCard,
  userText: '今天写个排序算法',
  userMessage: historyStore.messages['private:c1'][0],
  chatSettings: testChatSettings,
  depth0Config: d0Config,
  searchMemory: async () => { assistantSearchCalls++; return 'SHOULD_NOT_APPEAR'; },
  kbBuilder: () => 'SHOULD_NOT_APPEAR',
  fetchImpl: mockFetch
});
const assistBody = capturedPayloads[1];
check(() => assert.equal(assistantSearchCalls, 0, 'assistant mode skips unified memory'));
check(() => assert.ok(!assistBody.messages[0].content.includes('窗外下着小雨') && !assistBody.messages[0].content.includes('[act:remind') && !assistBody.messages[0].content.includes('SHOULD_NOT_APPEAR')));
check(() => assert.equal(assistBody.messages.at(-1).content, '今天写个排序算法', 'assistant mode skips Depth 0 & companion dynamic tail'));

// Multimodal Depth 0 injection via requestLlmCompletion keeps image_url intact
const mmUser = [{ role: 'system', content: 'SYS' }, { role: 'user', content: [{ type: 'text', text: '看图' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } }] }];
await requestLlmCompletion({
  settings: testChatSettings,
  messages: mmUser,
  body: { stream: false, __qibanDepth0: true },
  depth0Config: d0Config,
  fetchImpl: mockFetch
});
const mmBody = capturedPayloads[2];
check(() => assert.equal(mmUser[1].content[0].text, '看图', 'multimodal original untouched'));
check(() => assert.equal(mmBody.messages[1].content[0].text, '看图\n（自然细腻表达，不要机械套话。）'));
check(() => assert.equal(mmBody.messages[1].content[1].type, 'image_url'));

// BuildPrivateMessages without assistant mode works cleanly with text attachments
const textAttMsgs = await buildPrivateMessages({
  conversation: assistantConv,
  character: charCard,
  history: [],
  userText: '帮我看这段 JSON',
  userMessage: { id: 'u9', role: 'user', text: '帮我看这段 JSON', attachments: [{ id: 'a1', type: 'file', name: 'cfg.json', textContent: '{"a":1}' }] }
});
check(() => assert.ok(textAttMsgs.at(-1).content.includes('[附件：cfg.json]') && textAttMsgs.at(-1).content.includes('{"a":1}')));

// 6. Bulk auto-TTS suppression guard (>6), pure subscriptions (onStoreUpdated/onSettingsUpdated), handleCallTurnDetail & safe menu hooks
check(() => assert.equal(shouldSuppressBulkAutoTts(6), false));
check(() => assert.equal(shouldSuppressBulkAutoTts(7), true));

const storeEvents = [];
const unsubStore = onStoreUpdated(s => storeEvents.push(s));
saveAppStore(legacyStore, memStore);
check(() => assert.equal(storeEvents.length, 1, 'onStoreUpdated receives saved store snapshot'));
check(() => assert.equal(storeEvents[0].activeConversationId, 'private:qiban_card_1'));
unsubStore();
saveAppStore(legacyStore, memStore);
check(() => assert.equal(storeEvents.length, 1, 'unsubscribed onStoreUpdated no longer fires'));

const settingEvents = [];
const unsubSet = onSettingsUpdated(s => settingEvents.push(s));
saveSettings({ temperature: 0.95 }, setStorage);
check(() => assert.equal(settingEvents.length, 1, 'onSettingsUpdated receives saved settings'));
check(() => assert.equal(settingEvents[0].temperature, 0.95));
unsubSet();

const callStorage = makeStorage({
  [STORAGE_KEY]: JSON.stringify({
    version: 1,
    characters: [{ id: 'c_call', name: '恩雅' }],
    conversations: [{ id: 'private:c_call', type: 'private', title: '恩雅', memberIds: ['c_call'] }],
    messages: { 'private:c_call': [] },
    activeConversationId: 'private:c_call'
  })
});
const prevWin = globalThis.window;
try {
  const notices = [];
  let suspendedCount = 0;
  const syncedStores = [];
  globalThis.window = { QibanNative: { available: false, notice: m => notices.push(m), stopAllSpeech: async () => {} } };
  installSafeNativeHooks({ onStoreChanged: s => syncedStores.push(s), onSuspend: () => { suspendedCount++; } });
  const afterCall = handleCallTurnDetail({
    conversationID: 'private:c_call',
    userID: 'call-u-1',
    userText: '电话里你好呀',
    assistantID: 'call-a-1',
    assistantText: '嗯，我在听呢。',
    spokenChinese: '嗯，我在听呢。'
  }, '分析员', callStorage);
  check(() => assert.equal(afterCall.messages['private:c_call'].length, 2, 'handleCallTurnDetail appends user and assistant turns'));
  check(() => assert.equal(afterCall.messages['private:c_call'][0].meta.qibanVoiceCall, true));
  check(() => assert.equal(afterCall.messages['private:c_call'][1].speakerName, '恩雅'));
  check(() => assert.equal(syncedStores.length, 1, 'handleCallTurnDetail notifies UI onStoreChanged'));
  // Duplicate callTurn with same IDs must be idempotent
  const afterDup = handleCallTurnDetail({
    conversationID: 'private:c_call',
    userID: 'call-u-1',
    userText: '电话里你好呀',
    assistantID: 'call-a-1',
    assistantText: '嗯，我在听呢。'
  }, '分析员', callStorage);
  check(() => assert.equal(afterDup.messages['private:c_call'].length, 2, 'duplicate callTurn IDs are deduplicated'));
  handleSuspend();
  check(() => assert.equal(suspendedCount, 1, 'handleSuspend invokes registered suspend hook'));

  await globalThis.window.QibanNative.flush();
  await globalThis.window.QibanNative.openGal();
  globalThis.window.QibanNative.openSmartKB();
  globalThis.window.QibanNative.openSmartMemory();
  await globalThis.window.QibanNative.conversationSessions('history');
  check(() => assert.equal(notices.length, 4, 'all 4 placeholder menu hooks execute safely without throwing'));
} finally {
  if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
}

// 7. Markdown XSS defense & rich blocks (headings, bold, lists, blockquote, table, fenced code + copy button)
check(() => assert.equal(escapeHtml('<script>"\'&</script>'), '&lt;script&gt;&quot;&#39;&amp;&lt;/script&gt;'));
const xssInput = '<script>alert(1)</script>\n<img src=x onerror=alert(2)>\n[点我](javascript:alert(3))\n[安全链接](https://qiban.app/docs)';
const xssHtml = renderMarkdown(xssInput);
check(() => assert.ok(!xssHtml.includes('<script>'), 'script tag escaped'));
check(() => assert.ok(!xssHtml.includes('<img '), 'raw img tag escaped'));
check(() => assert.ok(!xssHtml.includes('href="javascript:'), 'javascript: URL blocked'));
check(() => assert.ok(xssHtml.includes('href="https://qiban.app/docs"') && xssHtml.includes('rel="noopener noreferrer"')));

const richMd = [
  '# 标题一',
  '普通 **加粗** 与 `inline <tag>`',
  '> 引用一段话',
  '- 列表项 A',
  '- 列表项 B',
  '',
  '| 列A | 列B |',
  '| --- | --- |',
  '| 1 | 2 |',
  '',
  '```python',
  'def hi():',
  '    return "<ok>"',
  '```'
].join('\n');
const richHtml = renderMarkdown(richMd);
check(() => assert.ok(richHtml.includes('<h1>标题一</h1>')));
check(() => assert.ok(richHtml.includes('<strong>加粗</strong>')));
check(() => assert.ok(richHtml.includes('<code>inline &lt;tag&gt;</code>')));
check(() => assert.ok(richHtml.includes('<blockquote>引用一段话</blockquote>')));
check(() => assert.ok(richHtml.includes('<ul><li>列表项 A</li><li>列表项 B</li></ul>')));
check(() => assert.ok(richHtml.includes('<table><thead><tr><th>列A</th><th>列B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>')));
check(() => assert.ok(richHtml.includes('<span class="md-code-lang">python</span>')));
check(() => assert.ok(richHtml.includes('data-copy-code="1"')));
check(() => assert.ok(richHtml.includes('return &quot;&lt;ok&gt;&quot;')));

// 8. Phase 2A: Swipe multi-version storage, append on regen, switch sync, edit & rollback
let swipeStore = {
  version: 1,
  characters: [{ id: 'c_sw', qibanId: 'q_sw', name: '恩雅', prompt: '你是恩雅' }],
  conversations: [{ id: 'private:c_sw', type: 'private', title: '恩雅', memberIds: ['c_sw'], mode: 'companion', qibanSessionId: 'sess-sw-1', qibanThreadTitle: '初始线程', qibanThreadRoot: '' }],
  messages: {
    'private:c_sw': [
      { id: 'u_sw_1', role: 'user', speakerId: 'player', text: '讲个睡前故事', attachments: [], createdAt: 1000, status: 'sent', meta: {} },
      { id: 'a_sw_1', role: 'assistant', speakerId: 'c_sw', speakerName: '恩雅', text: '版本一：星夜下的旧灯塔。', attachments: [], createdAt: 2000, status: 'sent', meta: { reasoning: '第一版思考', qibanSpokenChinese: '旧朗读缓存', qibanNativeId: 'NAT-SW-1' } }
    ]
  },
  activeConversationId: 'private:c_sw'
};
check(() => assert.equal(getMessageSwipes(swipeStore.messages['private:c_sw'][1]).swipes.length, 1, 'legacy message lazily yields 1 swipe'));

const prep1 = prepareRegenerateSwipe(swipeStore, 'private:c_sw', 'a_sw_1', swipeStore.characters[0]);
check(() => assert.equal(prep1.backupSwipes.length, 1, 'regen preserves legacy reply in backupSwipes'));
swipeStore = commitRegenerateSwipe(prep1.nextStore, 'private:c_sw', prep1.typingId, { text: '版本二：雨夜里的红茶馆。', reasoning: '第二版思考', model: 'deepseek-v4' });
const msgAfterRegen1 = swipeStore.messages['private:c_sw'][1];
check(() => assert.equal(msgAfterRegen1.text, '版本二：雨夜里的红茶馆。'));
check(() => assert.equal(msgAfterRegen1.meta.swipes.length, 2));
check(() => assert.equal(msgAfterRegen1.meta.swipeIndex, 1));
check(() => assert.equal(msgAfterRegen1.meta.reasoning, '第二版思考'));
check(() => assert.equal(msgAfterRegen1.meta.swipes[1].model, 'deepseek-v4'));
check(() => assert.equal('qibanSpokenChinese' in msgAfterRegen1.meta, false, 'stale TTS cleared on new swipe'));

const prep2 = prepareRegenerateSwipe(swipeStore, 'private:c_sw', 'a_sw_1', swipeStore.characters[0]);
swipeStore = commitRegenerateSwipe(prep2.nextStore, 'private:c_sw', prep2.typingId, { text: '版本三：清晨微风。', reasoning: '', model: 'gpt-5' });
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.swipes.length, 3));
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.swipeIndex, 2));

// Switch back to version 1 (index 0) and verify text + reasoning sync + bounds clamp
swipeStore = switchMessageSwipe(swipeStore, 'private:c_sw', 'a_sw_1', -2, { relative: true });
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.swipeIndex, 0));
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].text, '版本一：星夜下的旧灯塔。'));
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.reasoning, '第一版思考'));
swipeStore = switchMessageSwipe(swipeStore, 'private:c_sw', 'a_sw_1', -5, { relative: true });
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.swipeIndex, 0, 'swipe lower bound clamped'));
swipeStore = switchMessageSwipe(swipeStore, 'private:c_sw', 'a_sw_1', 1, { relative: true });
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.swipeIndex, 1));
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].text, '版本二：雨夜里的红茶馆。'));
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.reasoning, '第二版思考'));

// Edit active swipe keeps other swipe versions untouched
swipeStore = editMessageWithSwipe(swipeStore, 'private:c_sw', 'a_sw_1', '版本二（精修）：雨夜红茶馆与猫。');
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.swipes[1].text, '版本二（精修）：雨夜红茶馆与猫。'));
check(() => assert.equal(swipeStore.messages['private:c_sw'][1].meta.swipes[0].text, '版本一：星夜下的旧灯塔。'));

// Rollback on abort/error restores previous active swipe instead of wiping reply
const prepAbort = prepareRegenerateSwipe(swipeStore, 'private:c_sw', 'a_sw_1', swipeStore.characters[0]);
const rolledBack = rollbackRegenerateSwipe(prepAbort.nextStore, 'private:c_sw', prepAbort.typingId, prepAbort.backupSwipes, prepAbort.backupIndex, '已停止生成。');
check(() => assert.equal(rolledBack.messages['private:c_sw'][1].status, 'sent'));
check(() => assert.equal(rolledBack.messages['private:c_sw'][1].text, '版本二（精修）：雨夜红茶馆与猫。'));
check(() => assert.equal(rolledBack.messages['private:c_sw'][1].meta.swipes.length, 3));

// Round-trip swipe metadata through fritia_next_chat_store
const swipeMem = makeStorage();
saveAppStore(swipeStore, swipeMem);
const swipeReloaded = loadAppStore(swipeMem);
check(() => assert.equal(swipeReloaded.messages['private:c_sw'][1].meta.swipes.length, 3));
check(() => assert.equal(swipeReloaded.messages['private:c_sw'][1].meta.swipeIndex, 1));

// 9. Phase 2A: Fork conversation slicing, thread deletion & QibanNative.conversationSessions
const forkBase = {
  ...swipeStore,
  messages: {
    'private:c_sw': [
      ...swipeStore.messages['private:c_sw'],
      { id: 'u_sw_2', role: 'user', speakerId: 'player', text: '第三条消息不应进入分支', attachments: [], createdAt: 3000, status: 'sent', meta: {} }
    ]
  }
};
const forked = forkConversationAt(forkBase, 'private:c_sw', 'a_sw_1', { id: 'fork-uuid-1', now: 5000 });
const branchId = forked.activeConversationId;
const branchConv = forked.conversations.find(c => c.id === branchId);
check(() => assert.equal(branchId, 'private:fork-uuid-1'));
check(() => assert.equal(branchConv.qibanSessionId, 'fork-uuid-1'));
check(() => assert.equal(branchConv.qibanThreadRoot, 'private:c_sw'));
check(() => assert.ok(branchConv.qibanThreadTitle.includes('分支')));
check(() => assert.deepEqual(branchConv.memberIds, ['c_sw']));
check(() => assert.equal(forked.messages[branchId].length, 2, 'fork slices strictly up to target message'));
check(() => assert.equal(forkBase.messages['private:c_sw'].length, 3, 'original thread messages untouched'));
check(() => assert.notEqual(forked.messages[branchId][1].id, 'a_sw_1', 'forked messages get fresh IDs'));
check(() => assert.equal('qibanNativeId' in forked.messages[branchId][1].meta, false, 'fork strips parent qibanNativeId'));
check(() => assert.equal(forked.messages[branchId][1].meta.swipes.length, 3, 'fork preserves swipes'));

const afterDelBranch = deleteThread(forked, branchId);
check(() => assert.equal(afterDelBranch.conversations.length, 1));
check(() => assert.equal(afterDelBranch.activeConversationId, 'private:c_sw', 'deleting active branch falls back to sibling'));
check(() => assert.equal(branchId in afterDelBranch.messages, false));
check(() => assert.throws(() => deleteThread(afterDelBranch, 'private:c_sw'), /至少需要保留/));

// Verify QibanNative.conversationSessions('new' | 'history') integration
const sessStorage = makeStorage({ [STORAGE_KEY]: JSON.stringify(afterDelBranch) });
const prevWin2 = globalThis.window, prevLs = globalThis.localStorage;
try {
  let openedHistory = 0, changedStores = [];
  globalThis.localStorage = sessStorage;
  globalThis.window = { QibanNative: { available: false, notice: () => {} } };
  installSafeNativeHooks({ onStoreChanged: s => changedStores.push(s), onOpenThreads: () => { openedHistory++; } });
  await globalThis.window.QibanNative.conversationSessions('history');
  check(() => assert.equal(openedHistory, 1, 'conversationSessions(history) opens threads drawer'));
  await globalThis.window.QibanNative.conversationSessions('new');
  check(() => assert.equal(changedStores.length, 1, 'conversationSessions(new) creates new thread'));
  check(() => assert.equal(changedStores[0].conversations.length, 2));
} finally {
  if (prevWin2 === undefined) delete globalThis.window; else globalThis.window = prevWin2;
  if (prevLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = prevLs;
}

// 10. Phase 2A: Continue generation (ephemeral instruction, no extra bubble, updates active swipe)
const origMsgs = [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'hi' }, { role: 'assistant', content: '她推开门，看见' }];
const contBuilt = buildContinueMessages(origMsgs);
check(() => assert.equal(origMsgs.length, 3, 'buildContinueMessages never mutates source array'));
check(() => assert.equal(contBuilt.length, 4));
check(() => assert.equal(contBuilt[3].role, 'user'));
check(() => assert.equal(contBuilt[3].content, CONTINUE_INSTRUCTION));

const contStorage = makeStorage({ [STORAGE_KEY]: JSON.stringify(swipeStore) });
const contPayloads = [];
const contDeltas = [];
const contStreamFetch = async (_url, init) => {
  contPayloads.push(JSON.parse(init.body));
  return makeSseResponse([
    'data: {"choices":[{"delta":{"reasoning_content":"接着写"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"窗外飘着细雪。"}}]}\n\n',
    'data: {"choices":[{"delta":{}}],"usage":{"prompt_tokens":1000,"completion_tokens":45,"prompt_cache_hit_tokens":880,"prompt_cache_miss_tokens":120}}\n\ndata: [DONE]\n\n'
  ]);
};
const contSettings = { ...testChatSettings, stream: true };
const contResult = await continuePrivateMessageReply({
  store: swipeStore,
  conversation: swipeStore.conversations[0],
  character: swipeStore.characters[0],
  chatSettings: contSettings,
  depth0Config: d0Config,
  onDelta: (_id, d) => contDeltas.push(d.text),
  fetchImpl: contStreamFetch,
  storage: contStorage
});
const contAfterStore = loadAppStore(contStorage);
const contMsg = contAfterStore.messages['private:c_sw'][1];
check(() => assert.equal(contAfterStore.messages['private:c_sw'].length, 2, 'continue never creates a new bubble or persists continue prompt'));
check(() => assert.equal(contResult, '版本二（精修）：雨夜红茶馆与猫。窗外飘着细雪。'));
check(() => assert.equal(contMsg.text, '版本二（精修）：雨夜红茶馆与猫。窗外飘着细雪。'));
check(() => assert.equal(contMsg.meta.swipes[1].text, '版本二（精修）：雨夜红茶馆与猫。窗外飘着细雪。', 'active swipe updated in place'));
check(() => assert.equal(contMsg.meta.swipes[0].text, '版本一：星夜下的旧灯塔。', 'inactive swipe untouched'));
check(() => assert.ok(contDeltas.at(-1).includes('窗外飘着细雪。'), 'live delta prepends existing text'));
check(() => assert.ok(contPayloads[0].messages.at(-1).content.includes(CONTINUE_INSTRUCTION), 'ephemeral continue instruction sent over wire'));
check(() => assert.ok(contPayloads[0].messages.at(-1).content.includes('（自然细腻表达，不要机械套话。）'), 'companion continue applies ephemeral Depth 0'));
const assistContMsgs = await buildContinueContext({ conversation: { ...swipeStore.conversations[0], mode: 'assistant' }, character: swipeStore.characters[0], history: swipeStore.messages['private:c_sw'] });
check(() => assert.equal(assistContMsgs.at(-1).content, CONTINUE_INSTRUCTION));

// 11. Phase 2A: Request Snapshot sanitization & KV-Cache usage statistics
const sseSnap = getLastRequestSnapshot();
check(() => assert.ok(sseSnap && sseSnap.status === 'ok'));
check(() => assert.equal(sseSnap.usage.prompt_tokens, 1000));
check(() => assert.equal(sseSnap.usage.completion_tokens, 45));
check(() => assert.equal(sseSnap.usage.prompt_cache_hit_tokens, 880));
check(() => assert.equal(sseSnap.usage.cache_hit_rate, 88));

const secretProvider = { id: 'secret-ds', protocol: 'openai-chat', baseUrl: 'https://alice:topsecret@api.deepseek.com/v1?api_key=sk-url-leak', apiKey: 'sk-header-super-secret-999', model: 'deepseek-v4' };
await requestLlmCompletion({
  provider: secretProvider,
  settings: { ...testChatSettings, stream: false },
  messages: sampleMsgs,
  body: { stream: false },
  fetchImpl: async () => ({
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 800, completion_tokens: 100, prompt_tokens_details: { cached_tokens: 600 } } })
  })
});
const sanitizedSnap = getLastRequestSnapshot();
const snapJson = JSON.stringify(sanitizedSnap);
check(() => assert.ok(!snapJson.includes('sk-header-super-secret-999'), 'snapshot must never contain API key'));
check(() => assert.ok(!snapJson.includes('sk-url-leak'), 'snapshot must redact secret URL query params'));
check(() => assert.ok(!snapJson.includes('topsecret'), 'snapshot must strip URL credentials'));
check(() => assert.ok(!snapJson.includes('Authorization'), 'snapshot must not store Authorization header'));
check(() => assert.equal(sanitizedSnap.usage.cached_tokens, 600));
check(() => assert.equal(sanitizedSnap.usage.cache_hit_rate, 75));

// Responses API usage extraction & missing cache field safety (must be null, not 0)
const respUsageSse = await parseSseStream(makeSseResponse([
  'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"好"}\n\n',
  'event: response.completed\ndata: {"type":"response.completed","response":{"usage":{"input_tokens":500,"output_tokens":90,"input_tokens_details":{"cached_tokens":450}}}}\n\n'
]), 'openai-responses');
check(() => assert.equal(respUsageSse.usage.prompt_tokens, 500));
check(() => assert.equal(respUsageSse.usage.completion_tokens, 90));
check(() => assert.equal(respUsageSse.usage.cached_tokens, 450));
check(() => assert.equal(respUsageSse.usage.cache_hit_rate, 90));
const noCacheUsage = extractUsageStats({ prompt_tokens: 300, completion_tokens: 50 });
check(() => assert.equal(noCacheUsage.cached_tokens, null, 'missing cached_tokens stays null rather than 0'));
check(() => assert.equal(noCacheUsage.cache_hit_rate, null));
clearLastRequestSnapshot();
check(() => assert.equal(getLastRequestSnapshot(), null));

// 12. Phase 2A: Display / Speech dual-channel regex engine (XSS-safe, ReDoS/zero-length safe, mode isolation)
check(() => assert.equal(REGEX_STORAGE_KEY, 'fritia_qiban_regex_v1'));
const rxStorage = makeStorage();
const defaultRules = loadRegexRules(rxStorage);
check(() => assert.equal(defaultRules.length, 2, '2 built-in default rules loaded'));
check(() => assert.equal(DEFAULT_REGEX_RULES[0].channel, 'display'));
check(() => assert.equal(DEFAULT_REGEX_RULES[1].channel, 'speech'));

// Built-in display rule folds [状态] into safe capsule card & blocks XSS inside status or custom replacement
const rpRaw = '[状态]\n心情：开心\n危险：<script>alert(1)</script>\n[/状态]\n你好呀，欢迎回来！';
const dispHtml = renderSafeDisplayHtml(rpRaw, { isAssistant: false, storage: rxStorage });
check(() => assert.ok(dispHtml.includes('<details class="status-capsule">'), 'status block folded into capsule card'));
check(() => assert.ok(dispHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && !dispHtml.includes('<script>'), 'XSS inside status block escaped'));
check(() => assert.ok(dispHtml.includes('你好呀，欢迎回来！')));

const inlineStatusHtml = renderSafeDisplayHtml('[状态：地点 书房 · 心情平静]\n坐下喝杯茶吧。', { isAssistant: false, storage: rxStorage });
check(() => assert.ok(inlineStatusHtml.includes('status-capsule') && inlineStatusHtml.includes('坐下喝杯茶吧。')));

// Custom display rule trying to inject HTML must still be escaped by Markdown pipeline
saveRegexRules([...defaultRules, { id: 'xss_custom', name: 'XSS测试', channel: 'display', pattern: 'PING', flags: 'g', replacement: '<img src=x onerror=alert(9)>', enabled: true, companionOnly: true }], rxStorage);
const customXssHtml = renderSafeDisplayHtml('hello PING world', { isAssistant: false, storage: rxStorage });
check(() => assert.ok(!customXssHtml.includes('<img ') && customXssHtml.includes('&lt;img '), 'custom display regex replacement cannot inject raw HTML'));

// Mode isolation: assistant office mode skips companion display & speech regex rules
const assistDispHtml = renderSafeDisplayHtml(rpRaw, { isAssistant: true, storage: rxStorage });
check(() => assert.ok(!assistDispHtml.includes('status-capsule'), 'assistant mode skips companion status card regex'));
check(() => assert.ok(assistDispHtml.includes('[状态]')));

// Built-in speech rule strips [状态] blocks and residual <think> tags
const speechInput = '<think>内部推理过程</think>\n[状态：心情愉快 | 好感 90]\n晚上好呀！<think>未闭合残留';
const cleanedSpeech = applySpeechRegex(speechInput, { isAssistant: false, storage: rxStorage });
check(() => assert.equal(cleanedSpeech, '晚上好呀！', 'speech channel strips status block and think tags'));
const assistSpeech = applySpeechRegex('[状态：任务进度 50%] 正在处理', { isAssistant: true, storage: rxStorage });
check(() => assert.ok(assistSpeech.includes('[状态：任务进度 50%]'), 'assistant mode skips companion speech regex'));

// Invalid syntax & zero-length infinite-loop defense
check(() => assert.equal(validateRegexRule({ pattern: '[unclosed' }).ok, false));
check(() => assert.equal(safeRegexReplace('abc', '[unclosed', 'g', 'x'), 'abc', 'invalid regex never throws'));
check(() => assert.equal(safeRegexReplace('abc', 'a*', 'g', 'X'), 'XXbXcX', 'zero-length match terminates safely'));
check(() => assert.equal(applyDisplayRegex('hello', { rules: [{ id: 'bad', channel: 'display', pattern: '(', flags: 'g', replacement: '', enabled: true }] }).text, 'hello'));
resetRegexRules(rxStorage);
check(() => assert.equal(loadRegexRules(rxStorage).length, 2));

// 13. Phase 2B: Smart KB & Long-Term Memory CRUD, AI organize/extract & one-time legacy graph migration
check(() => assert.equal(KB_STORAGE_KEY, 'fritia_qiban_structured_kb_v1'));
check(() => assert.equal(MEM_STORAGE_KEY, 'fritia_qiban_structured_memory_v1'));
const kbStorage = makeStorage({
  fritia_long_term_memory: JSON.stringify({
    memories: [
      { id: 'old_1', text: '用户喜欢在雨天喝伯爵红茶', keywords: ['红茶', '雨天'], scope: 'private:q1' },
      { id: 'old_2', text: '全角色都知道的基地纪念日是十月三日', keywords: ['纪念日'], scope: 'public' }
    ]
  })
});
const kbChar = { id: 'c1', qibanId: 'q1', name: '恩雅' };
upsertStructuredItem('kb', { id: 'kb_1', title: '银发与红茶习惯', category: 'body', content: '银白色长发，偏爱伯爵红茶。', keywords: ['银发', '红茶'], weight: 90, activation: 'always', scope: 'q1' }, kbStorage);
check(() => assert.equal(loadStructuredItems('kb', kbStorage).length, 1));
check(() => assert.equal(listStructuredItems('kb', { character: kbChar, query: '伯爵', storage: kbStorage }).length, 1));
toggleStructuredItem('kb', 'kb_1', kbStorage);
check(() => assert.equal(loadStructuredItems('kb', kbStorage)[0].enabled, false));
toggleStructuredItem('kb', 'kb_1', kbStorage);
check(() => assert.equal(loadStructuredItems('kb', kbStorage)[0].enabled, true));

const fastImp = await importStructuredDocs({
  docs: [{ name: 'lore.md', text: '# 基地日常\n傍晚常在休息区靠窗泡一壶伯爵红茶，边听雨声边整理资料。\n\n# 性格偏好\n说话温柔细腻，从不敷衍，对重要约定总是牢记于心。' }],
  kind: 'kb', scope: 'q1', characterName: '恩雅', useAi: false, storage: kbStorage
});
check(() => assert.ok(fastImp.added >= 2, 'fast local import creates structured KB items'));

const aiImp = await importStructuredDocs({
  docs: [{ name: 'notes.txt', text: '恩雅总是随身带着怀表。' }],
  kind: 'kb', scope: 'q1', characterName: '恩雅', useAi: true, settings: testChatSettings, storage: kbStorage,
  fetchImpl: async () => ({
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ choices: [{ message: { content: JSON.stringify({ items: [{ title: '银质怀表', category: 'story', content: '恩雅总是随身带着一枚旧怀表。', keywords: ['怀表'], weight: 78, activation: 'keyword', promptMapping: '聊到随身物品时提及' }] }) } }] })
  })
});
check(() => assert.equal(aiImp.aiSucceeded, 1));
check(() => assert.ok(loadStructuredItems('kb', kbStorage).some(x => x.title === '银质怀表')));

const extractedMem = await extractChatMemoryWithAi({
  character: kbChar, userName: '分析员', settings: testChatSettings, storage: kbStorage,
  messages: [{ role: 'user', text: '我以后每周五晚都会来陪你喝茶' }, { role: 'assistant', text: '那我每周五都提前泡好红茶等你。' }],
  fetchImpl: async () => ({
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ choices: [{ message: { content: '{"items":[{"title":"周五红茶约定","category":"promise","content":"分析员约定每周五晚陪恩雅喝茶。","keywords":["周五","红茶"],"weight":85,"activation":"always","promptMapping":"提及周五或约定事项时参考"}]}' } }] })
  })
});
check(() => assert.equal(extractedMem.added, 1));

// One-time manual migration from fritia_long_term_memory (non-destructive, migrates into structured memory)
const mig = migrateLegacyGraphMemories({ character: kbChar, storage: kbStorage });
check(() => assert.equal(mig.totalLegacy, 2));
check(() => assert.equal(mig.added, 2));
const migratedMems = loadStructuredItems('memory', kbStorage);
check(() => assert.ok(migratedMems.some(m => m.scope === 'q1' && m.source === 'migrated' && m.content.includes('伯爵红茶'))));
check(() => assert.ok(migratedMems.some(m => m.scope === 'global' && m.source === 'migrated' && m.content.includes('十月三日'))));
check(() => assert.ok(Boolean(kbStorage.getItem('fritia_long_term_memory')), 'legacy memory key left untouched'));
deleteStructuredItem('kb', 'kb_1', kbStorage);
check(() => assert.ok(!loadStructuredItems('kb', kbStorage).some(x => x.id === 'kb_1')));

// 14. Phase 2B: Character Stickers lossless storage, native DecompressionStream ZIP, vision & office mode isolation
check(() => assert.equal(STICKER_STORAGE_KEY, 'fritia_qiban_char_stickers'));
const stkStorage = makeStorage();
saveWebPackForCharacter(kbChar, {
  enabled: true,
  stickers: [{ id: 'w1', label: '开心', name: '01_开心.png', mime: 'image/png', size: 120, dataRef: 'idb-media:stk_w1', tags: ['微笑', '喜悦'], details: '温柔微笑眨眼', analyzed: true }]
}, stkStorage);
const resolvedPack = getCharacterStickerPack(kbChar, { storage: stkStorage, nativeContacts: [] });
check(() => assert.equal(resolvedPack.stickers.length, 1));
check(() => assert.equal(resolvedPack.stickers[0].dataRef, 'idb-media:stk_w1'));
updateStickerMeta(kbChar, resolvedPack.stickers[0], { label: '温柔笑', tags: '微笑,红茶', details: '端着红茶微笑' }, stkStorage);
check(() => assert.equal(getCharacterStickerPack(kbChar, { storage: stkStorage, nativeContacts: [] }).stickers[0].label, '温柔笑'));

// Companion mode includes sticker prompt & strips/matches [sticker:...]; Assistant mode strictly skips both
const compStkPrompt = buildCharacterStickerPrompt(kbChar, { isAssistant: false, storage: stkStorage, nativeContacts: [] });
const assistStkPrompt = buildCharacterStickerPrompt(kbChar, { isAssistant: true, storage: stkStorage, nativeContacts: [] });
check(() => assert.ok(compStkPrompt.includes('温柔笑'), 'companion sticker prompt exposes character stickers'));
check(() => assert.equal(assistStkPrompt, '', 'assistant mode skips sticker capability prompt'));

const compStkReply = applyCharacterStickerReply('太好了呢！[sticker:w1]', kbChar, { isAssistant: false, storage: stkStorage, nativeContacts: [] });
check(() => assert.equal(compStkReply.text, '太好了呢！'));
check(() => assert.equal(compStkReply.matchedSticker?.id, 'w1'));
const assistStkReply = applyCharacterStickerReply('示例标签 [sticker:w1]', kbChar, { isAssistant: true, storage: stkStorage, nativeContacts: [] });
check(() => assert.equal(assistStkReply.text, '示例标签 [sticker:w1]', 'assistant mode does not strip sticker tags'));
check(() => assert.equal(assistStkReply.matchedSticker, null));

// Follow-up sticker dispatch works in companion mode and is skipped in assistant mode
const stkChatStore = {
  version: 1, characters: [kbChar],
  conversations: [
    { id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'], mode: 'companion' },
    { id: 'private:c1_office', type: 'private', title: '恩雅', memberIds: ['c1'], mode: 'assistant' }
  ],
  messages: { 'private:c1': [], 'private:c1_office': [] },
  activeConversationId: 'private:c1'
};
stkStorage.setItem(STORAGE_KEY, JSON.stringify(stkChatStore));
const skippedOfficeStk = await dispatchFollowUpSticker({
  store: stkChatStore, conversation: stkChatStore.conversations[1], character: kbChar,
  userText: '写段代码', assistantText: '好的', delayMs: 0, storage: stkStorage,
  fetchImpl: async () => { throw new Error('must not call LLM for assistant mode sticker'); }
});
check(() => assert.equal(skippedOfficeStk, null, 'assistant mode skips follow-up sticker dispatch'));
const sentCompStk = await dispatchFollowUpSticker({
  store: stkChatStore, conversation: stkChatStore.conversations[0], character: kbChar,
  userText: '笑一个', assistantText: '好呀', delayMs: 0, chatSettings: testChatSettings, storage: stkStorage,
  fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '{"send":true,"stickerId":"w1"}' } }] }) })
});
check(() => assert.equal(sentCompStk?.id, 'w1'));
check(() => assert.equal(loadAppStore(stkStorage).messages['private:c1'].length, 1, 'follow-up sticker appended as separate bubble'));
check(() => assert.equal(loadAppStore(stkStorage).messages['private:c1'][0].attachments[0].dataRef, 'idb-media:stk_w1'));

// Native DecompressionStream('deflate-raw') streaming ZIP test (no upstream vendor/fflate!)
function makeTestZip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const e of entries) {
    const nameBytes = new TextEncoder().encode(e.name);
    const raw = e.data;
    const comp = e.deflate ? deflateRawSync(raw) : raw;
    const method = e.deflate ? 8 : 0;
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, method, true);
    lv.setUint32(18, comp.length, true); lv.setUint32(22, raw.length, true); lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);
    locals.push(lh, comp);
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, method, true);
    cv.setUint32(20, comp.length, true); cv.setUint32(24, raw.length, true); cv.setUint16(28, nameBytes.length, true); cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centrals.push(ch);
    offset += lh.length + comp.length;
  }
  const cdSize = centrals.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22), ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const total = offset + cdSize + 22, out = new Uint8Array(total);
  let p = 0;
  for (const part of [...locals, ...centrals, eocd]) { out.set(part, p); p += part.length; }
  return out;
}
const samplePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8]);
const testZip = makeTestZip([
  { name: '__MACOSX/._junk.png', data: samplePng, deflate: false },
  { name: 'pack/01_开心.png', data: samplePng, deflate: true }
]);
const zipExtracted = [];
const zipSummary = await streamZipImagesAsync(testZip.byteLength, async (s, e) => testZip.subarray(s, e), async entry => { zipExtracted.push(entry); return true; });
check(() => assert.equal(zipSummary.total, 1, 'streaming ZIP filters out __MACOSX junk'));
check(() => assert.equal(zipExtracted[0].name, '01_开心.png'));
check(() => assert.deepEqual(Array.from(zipExtracted[0].data), Array.from(samplePng), 'deflate-raw DecompressionStream matches original bytes'));

// 15. Phase 2B: Gal 2D state, expression extraction, assistant isolation, canStartNativeCall & all 5+ QibanNative hooks
check(() => assert.equal(WORLD_KEY, 'fritia_qiban_gal_world_v1'));
const galStorage = makeStorage();
bindCharacterModel('c1', 'enya_2d', galStorage);
check(() => assert.equal(loadGalWorld(galStorage).bindings.c1, 'enya_2d'));
switchConversationScene(kbChar, 'terrace', 'private:c1', galStorage);
check(() => assert.equal(loadGalWorld(galStorage).scenes['private:c1'], 'terrace'));
saveGalNote({ characterId: 'c1', conversationId: 'private:c1', kind: 'promise', text: '在露台看晚霞' }, galStorage);
const savedNotes = notesFor(loadGalWorld(galStorage), 'c1', 'private:c1');
check(() => assert.equal(savedNotes.length, 1));
const galModel = { id: 'enya_2d', name: '恩雅', animations: ['sp_01_stand', 'sp_01_kaixin', 'sp_01_haixiu'] };
setActiveGalSession({ conversationId: 'private:c1', characterId: 'c1', model: galModel });
const galCtxComp = getGalSystemContext(kbChar, { isAssistant: false });
const galDynComp = getGalDynamicContext(kbChar, { isAssistant: false, storage: galStorage });
check(() => assert.ok(galCtxComp.includes('sp_01_kaixin') && galCtxComp.includes('[expr:'), 'static Gal system context keeps portrait capabilities & [expr] spec'));
check(() => assert.ok(!galCtxComp.includes('露台') && !galCtxComp.includes('在露台看晚霞'), 'static Gal system context must exclude dynamic zoneName & notes'));
check(() => assert.ok(galDynComp.includes('露台') && galDynComp.includes('在露台看晚霞'), 'dynamic Gal context carries zoneName & notes for user tail'));
check(() => assert.equal(getGalSystemContext(kbChar, { isAssistant: true }), '', 'assistant mode skips Gal context'));
check(() => assert.equal(getGalDynamicContext(kbChar, { isAssistant: true, storage: galStorage }), '', 'assistant mode skips Gal dynamic context'));

const galExprComp = extractActiveGalExpression('今天真开心！[expr:sp_01_kaixin]', kbChar, { isAssistant: false });
check(() => assert.equal(galExprComp.text, '今天真开心！'));
check(() => assert.equal(galExprComp.expressionId, 'sp_01_kaixin'));
const galExprAssist = extractActiveGalExpression('代码注释 [expr:sp_01_kaixin]', kbChar, { isAssistant: true });
check(() => assert.equal(galExprAssist.text, '代码注释 [expr:sp_01_kaixin]', 'assistant mode skips Gal expr tag stripping'));
check(() => assert.equal(galExprAssist.expressionId, null));
deleteGalNote(savedNotes[0].id, galStorage);
check(() => assert.equal(notesFor(loadGalWorld(galStorage), 'c1', 'private:c1').length, 0));
clearActiveGalSession();

// Single-person voice call capability detection (iOS visible vs Android auto-hidden vs web preview hidden)
check(() => assert.equal(canStartNativeCall({ QibanNative: { available: true } }), true, 'iOS native supports startCall'));
check(() => assert.equal(canStartNativeCall({ QibanNative: { available: true }, QibanAndroid: {} }), false, 'Android auto-hides startCall when unsupported'));
check(() => assert.equal(canStartNativeCall({ QibanNative: { available: false } }), false, 'browser preview hides startCall'));

// All 5+ QibanNative menu hooks formally wired and verified
const hookStorage = makeStorage({ [STORAGE_KEY]: JSON.stringify(stkChatStore) });
const prevWin3 = globalThis.window, prevLs3 = globalThis.localStorage;
try {
  const fired = [];
  const nativeCalls = [];
  globalThis.localStorage = hookStorage;
  globalThis.window = {
    QibanNative: {
      available: true,
      notice: m => fired.push(`notice:${m}`),
      stopAllSpeech: async () => {},
      flushStorage: async () => { fired.push('flush'); },
      call: async (cmd, body) => { nativeCalls.push({ cmd, body }); return { started: true }; }
    }
  };
  installSafeNativeHooks({
    onOpenGal: () => fired.push('gal'),
    onOpenSmartKB: () => fired.push('kb'),
    onOpenSmartMemory: () => fired.push('memory'),
    onOpenThreads: () => fired.push('threads'),
    onStoreChanged: () => fired.push('storeChanged')
  });
  await globalThis.window.QibanNative.openGal();
  globalThis.window.QibanNative.openSmartKB();
  globalThis.window.QibanNative.openSmartMemory();
  await globalThis.window.QibanNative.conversationSessions('history');
  await globalThis.window.QibanNative.conversationSessions('new');
  await globalThis.window.QibanNative.startCall({ mode: 'full' });
  await globalThis.window.QibanNative.flush();
  check(() => assert.ok(fired.includes('gal'), 'QibanNative.openGal wired'));
  check(() => assert.ok(fired.includes('kb'), 'QibanNative.openSmartKB wired'));
  check(() => assert.ok(fired.includes('memory'), 'QibanNative.openSmartMemory wired'));
  check(() => assert.ok(fired.includes('threads') && fired.includes('storeChanged'), 'QibanNative.conversationSessions wired'));
  check(() => assert.ok(nativeCalls.some(c => c.cmd === 'startCall' && c.body.characterName === '恩雅'), 'QibanNative.startCall wired on iOS'));
  check(() => assert.ok(fired.includes('flush'), 'QibanNative.flush wired'));
  // Android without startCall rejects startCall cleanly
  globalThis.window.QibanAndroid = {};
  await assert.rejects(() => globalThis.window.QibanNative.startCall({ mode: 'full' }), /不支持/);
  checks++;
} finally {
  if (prevWin3 === undefined) delete globalThis.window; else globalThis.window = prevWin3;
  if (prevLs3 === undefined) delete globalThis.localStorage; else globalThis.localStorage = prevLs3;
}

// 16. Phase 3: Roundtable memory scope isolation (group:<id> + global ONLY, zero private memory & zero life_logs)
const rtStorage = makeStorage();
const rtChars = [
  { id: 'c_enya', qibanId: 'q_enya', name: '恩雅', prompt: '你是温柔的恩雅' },
  { id: 'c_cherno', qibanId: 'q_cherno', name: '琴诺', prompt: '你是害羞的琴诺' },
  { id: 'c_fenny', qibanId: 'q_fenny', name: '芬妮', prompt: '你是活泼的芬妮' }
];
let rtStore = { version: 1, characters: rtChars, conversations: [], messages: {}, activeConversationId: '' };
rtStore = createGroupConversation(rtStore, {
  title: '红茶圆桌会',
  memberIds: ['c_enya', 'c_cherno', 'c_fenny'],
  groupSettings: { autoBotChat: true, idleTalk: false, botAtMentionTriggersReply: true, maxParticipants: 6, botChainLimit: 2 }
});
const rtConv = rtStore.conversations[0];
check(() => assert.equal(rtConv.type, 'group'));
check(() => assert.ok(Boolean(rtConv.unique_id), 'group conversation preserves unique_id'));
check(() => assert.deepEqual(rtConv.memberIds, ['c_enya', 'c_cherno', 'c_fenny']));
check(() => assert.equal(rtConv.groupSettings.botChainLimit, 2));
check(() => assert.equal(formatGroupMemoryScope(rtConv), `group:${rtConv.id}`));
check(() => assert.equal(formatGroupMemoryScope('group:legacy_99'), 'group:legacy_99', 'never double-prefixes group:'));

const editedGroupStore = updateGroupConversation(rtStore, rtConv.id, { title: '傍晚茶话会', groupSettings: { botChainLimit: 3 } });
check(() => assert.equal(editedGroupStore.conversations[0].title, '傍晚茶话会'));
check(() => assert.equal(editedGroupStore.conversations[0].groupSettings.botChainLimit, 3));
check(() => assert.equal(deleteGroupConversation(editedGroupStore, rtConv.id).conversations.length, 0));

// Seed private, global, and group-scoped structured KB/memories to verify strict isolation
upsertStructuredItem('memory', { id: 'm_priv', title: '私密告白', category: 'promise', content: 'PRIVATE_SECRET_ONLY_ENYA', activation: 'always', weight: 95, scope: 'q_enya' }, rtStorage);
upsertStructuredItem('memory', { id: 'm_priv2', title: '私密习惯', category: 'preference', content: 'PRIVATE_SECRET_BY_CHAR_ID', activation: 'always', weight: 95, scope: 'c_enya' }, rtStorage);
upsertStructuredItem('memory', { id: 'm_glob', title: '基地公告', category: 'experience', content: 'GLOBAL_SHARED_FACT', activation: 'always', weight: 80, scope: 'global' }, rtStorage);
upsertStructuredItem('memory', { id: 'm_grp', title: '群聊约定', category: 'experience', content: 'GROUP_ONLY_MEMORY_ITEM', activation: 'always', weight: 85, scope: formatGroupMemoryScope(rtConv) }, rtStorage);

const capturedMemQueries = [];
const groupMsgs = await buildGroupMessages({
  conversation: rtConv,
  speaker: rtChars[0],
  participants: rtChars,
  history: [],
  event: { eventType: 'player', triggerText: '今晚喝点什么茶？' },
  storage: rtStorage,
  searchMemory: async params => {
    capturedMemQueries.push(params);
    return '【本机统一记忆召回（主页／通话／通讯共享）】\n- 群内喜欢伯爵红茶\n\n【近期生活打卡（近7天）】\n- [饮水] PRIVATE_LIFE_LOG_SHOULD_STRIP';
  }
});
check(() => assert.equal(capturedMemQueries.length, 1));
check(() => assert.equal(capturedMemQueries[0].scope, `group:${rtConv.id}`, 'unified memory strictly queries group:<id>'));
check(() => assert.equal(capturedMemQueries[0].personaId, '', 'group memory search does not pass private personaId'));
const joinedGroupPrompt = groupMsgs.map(m => (typeof m.content === 'string' ? m.content : '')).join('\n');
check(() => assert.ok(joinedGroupPrompt.includes('GLOBAL_SHARED_FACT'), 'global memory allowed in group'));
check(() => assert.ok(joinedGroupPrompt.includes('GROUP_ONLY_MEMORY_ITEM'), 'current group:<id> memory allowed'));
check(() => assert.ok(joinedGroupPrompt.includes('群内喜欢伯爵红茶'), 'group unified memory injected in dynamic tail'));
check(() => assert.ok(!joinedGroupPrompt.includes('PRIVATE_SECRET_ONLY_ENYA'), 'private qibanId memory must NEVER leak into group'));
check(() => assert.ok(!joinedGroupPrompt.includes('PRIVATE_SECRET_BY_CHAR_ID'), 'private charId memory must NEVER leak into group'));
check(() => assert.ok(!joinedGroupPrompt.includes('PRIVATE_LIFE_LOG_SHOULD_STRIP'), 'life_logs must NEVER leak into group'));
check(() => assert.equal(stripLifeLogsSection('A\n\n【近期生活打卡（近7天）】\n- [睡眠] 23:00'), 'A'));

// 17. Phase 3: @ mention parsing, tolerant JSON unwrapping, botChainLimit & multi-channel failover
check(() => assert.deepEqual(collectMentionedParticipants('@琴诺 和 ＠恩雅 来聊', rtChars).map(c => c.id), ['c_cherno', 'c_enya']));
check(() => assert.equal(collectMentionedParticipants('@全体 集合啦', rtChars).length, 3));
check(() => assert.deepEqual(collectMentionedParticipants('芬妮今天去哪玩了', rtChars).map(c => c.id), ['c_fenny']));
check(() => assert.equal(collectBotMentionCandidates('@琴诺 我同意', rtChars, rtChars[0], { botAtMentionTriggersReply: false }).length, 0, 'leading @ ignored when botAtMentionTriggersReply=false'));
check(() => assert.deepEqual(collectBotMentionCandidates('@琴诺 我同意', rtChars, rtChars[0], { botAtMentionTriggersReply: true }).map(c => c.id), ['c_cherno']));
check(() => assert.deepEqual(extractAtQueryAtCursor('你好 @恩', 5), { start: 3, end: 5, query: '恩' }));
check(() => assert.equal(extractAtQueryAtCursor('hello world', 5), null));

check(() => assert.equal(parseRoundtableJson('{"text":"正常JSON","intent":"answer"}').text, '正常JSON'));
check(() => assert.equal(parseRoundtableJson('```json\n{"text":"代码块包裹","wantsFollowUp":true}\n```').text, '代码块包裹'));
check(() => assert.equal(parseRoundtableJson('好的，输出如下：{“text”: “中文引号修复”, “intent”: “react”,}').text, '中文引号修复'));
check(() => assert.equal(parseRoundtableJson('{"text":"流式截断一半的内').text, '流式截断一半的内'));
check(() => assert.equal(parseRoundtableJson('直接纯文本回复也不报错').text, '直接纯文本回复也不报错'));

// Verify botChainLimit (limit=2 => 1 player reply + at most 2 inter-bot follow-ups = 3 total assistant replies) & Depth 0 in text roundtable
resetRoundtableState();
resetChannelHealth();
saveAdvancedSettings({ roundtableFollowUpRate: 1, roundtableCallLimit: 240, roundtableTokenHardLimit: 12_000_000 }, rtStorage);
check(() => assert.equal(getAdvancedSettings(rtStorage).roundtableCallLimit, 240));
check(() => assert.equal(getAdvancedSettings(rtStorage).roundtableTokenHardLimit, 12_000_000));
saveGroupPoolConfig({ coordinationMode: 'serial', maxConcurrency: 2, includeAllProviders: false, extraKeysText: '' }, rtStorage);
rtStorage.setItem(STORAGE_KEY, JSON.stringify(rtStore));
const rtPayloads = [];
let rtReplyCount = 0;
const rtMockFetch = async (_url, init) => {
  rtPayloads.push(JSON.parse(init.body));
  rtReplyCount++;
  return {
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: `第${rtReplyCount}句回应`, intent: 'react', wantsFollowUp: true }) } }] })
  };
};
const sentPlayer = await sendGroupPlayerMessage({ store: rtStore, conversation: rtConv, text: '@恩雅 聊聊红茶吧', storage: rtStorage });
const afterRt = await runRoundtableTurn({
  store: sentPlayer.store,
  conversation: rtConv,
  characters: rtChars,
  triggerText: '@恩雅 聊聊红茶吧',
  triggerMessageId: sentPlayer.message.id,
  chatSettings: testChatSettings,
  depth0Config: d0Config,
  searchMemory: async () => '',
  fetchImpl: rtMockFetch,
  storage: rtStorage
});
const rtAssistantMsgs = afterRt.messages[rtConv.id].filter(m => m.role === 'assistant');
check(() => assert.equal(rtAssistantMsgs.length, 3, '1 player reply + botChainLimit(2) inter-bot follow-ups = 3 total'));
check(() => assert.ok(rtPayloads[0].messages.at(-1).content.includes('（自然细腻表达，不要机械套话。）'), 'text roundtable applies Depth 0 in companion mode'));

// Multi-channel failover on HTTP 429
resetRoundtableState();
resetChannelHealth();
saveGroupPoolConfig({ coordinationMode: 'serial', maxConcurrency: 2, includeAllProviders: true, extraKeysText: '' }, rtStorage);
const failoverSettings = {
  ...testChatSettings,
  chatProviders: [
    { id: 'ch1', protocol: 'openai-chat', baseUrl: 'https://api.ch1.test/v1', apiKey: 'sk-ch1', model: 'flash-a' },
    { id: 'ch2', protocol: 'openai-chat', baseUrl: 'https://api.ch2.test/v1', apiKey: 'sk-ch2', model: 'flash-b' }
  ],
  defaultChatProviderId: 'ch1'
};
const failoverUrls = [];
await runRoundtableTurn({
  store: afterRt,
  conversation: { ...rtConv, groupSettings: { ...rtConv.groupSettings, autoBotChat: false } },
  characters: rtChars,
  triggerText: '@恩雅 测试故障切换',
  chatSettings: failoverSettings,
  searchMemory: async () => '',
  storage: rtStorage,
  fetchImpl: async url => {
    failoverUrls.push(url);
    if (failoverUrls.length === 1) return { ok: false, status: 429, headers: new Headers(), text: async () => 'rate limit' };
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '{"text":"切换通道成功","wantsFollowUp":false}' } }] }) };
  }
});
check(() => assert.equal(failoverUrls.length, 2, '429 triggers automatic channel failover'));
check(() => assert.notEqual(failoverUrls[0], failoverUrls[1], 'failover switches to healthy backup channel'));

// 18. Phase 3: Group Voice/Video Call — Depth 0 forced skip, Barge-in truncation & qiban-suspend cleanup
check(() => assert.equal(truncateBargeInText('一二三四五六七八九十', 1.0, 2.0), '一二三四五[被打断]'));
check(() => assert.equal(truncateBargeInText('还没说完的话', 0.01, 3.0), '[被打断]'));
check(() => assert.equal(truncateBargeInText('几乎播完了', 1.98, 2.0), null, '98%+ completed utterance not truncated'));

const callTestStorage = makeStorage();
let callStore = createGroupConversation({ version: 1, characters: rtChars, conversations: [], messages: {}, activeConversationId: '' }, {
  title: '语音房测试', memberIds: ['c_enya', 'c_cherno'], groupSettings: { autoBotChat: true, botChainLimit: 1 }
});
const callConv = callStore.conversations[0];
callTestStorage.setItem(STORAGE_KEY, JSON.stringify(callStore));
resetRoundtableState();
await startGroupCall({ store: callStore, conversation: callConv, mode: 'video', storage: callTestStorage });
check(() => assert.equal(getGroupCallState().active, true));
check(() => assert.equal(getGroupCallState().mode, 'video'));

const callPayloads = [];
callStore = await sendGroupCallTurn({
  text: '@恩雅 通话里你好呀',
  store: callStore,
  chatSettings: testChatSettings,
  depth0Config: d0Config,
  searchMemory: async () => '',
  storage: callTestStorage,
  fetchImpl: async (_url, init) => {
    callPayloads.push(JSON.parse(init.body));
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '{"text":"我在电话里听见啦，等会儿一起喝茶吧！","wantsFollowUp":false}' } }] }) };
  }
});
check(() => assert.ok(callPayloads.length >= 1));
for (const p of callPayloads) {
  check(() => assert.ok(!p.messages.at(-1).content.includes('自然细腻表达，不要机械套话'), 'group voice/video call MUST skip Depth 0'));
}

// Barge-in truncation writes [被打断] back to conversation message
const callBotMsg = loadAppStore(callTestStorage).messages[callConv.id].find(m => m.role === 'assistant');
check(() => assert.ok(Boolean(callBotMsg)));
trackActivePlayback({ convId: callConv.id, msgId: callBotMsg.id, originalText: '一二三四五六七八九十', totalSec: 4.0, startedAt: 1000 });
const bargeRes = bargeIn({ store: loadAppStore(callTestStorage), nowMs: 3000, storage: callTestStorage });
check(() => assert.equal(bargeRes.truncatedCount, 1));
check(() => assert.equal(loadAppStore(callTestStorage).messages[callConv.id].find(m => m.id === callBotMsg.id).text, '一二三四五[被打断]'));

// qiban-suspend pure JS hook stops ALL getUserMedia audio/video tracks & resets call state
let stoppedAudio = 0, stoppedVideo = 0;
registerMediaStream({
  getTracks: () => [
    { kind: 'audio', stop: () => { stoppedAudio++; } },
    { kind: 'video', stop: () => { stoppedVideo++; } }
  ]
});
handleSuspend();
check(() => assert.equal(stoppedAudio, 1, 'qiban-suspend stops getUserMedia audio tracks'));
check(() => assert.equal(stoppedVideo, 1, 'qiban-suspend stops getUserMedia video tracks'));
check(() => assert.equal(getGroupCallState().active, false, 'qiban-suspend resets group call active state'));
check(() => assert.equal(getGroupCallState().conversationId, ''));
check(() => assert.equal(getGroupCallState().cameraOn, false));
endGroupCall();

// 19. Phase 3: Single-turn temporary Pro override (private & group) + auto-reset + default Flash untouched
const proStorage = makeStorage();
const flashSettings = saveSettings({
  chatProviders: [
    { id: 'ds-flash', protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-flash', model: 'deepseek-v4-flash' },
    { id: 'oai-pro', protocol: 'openai-chat', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-pro', model: 'gpt-5-pro' }
  ],
  defaultChatProviderId: 'ds-flash',
  stream: false
}, proStorage);
check(() => assert.equal(PRO_OVERRIDE_KEY, 'fritia_qiban_pro_override_v1'));
check(() => assert.equal(isProOverrideConfigured(getProOverrideConfig(proStorage), flashSettings), false));

// 19a. Same-channel model ID override (deepseek-v4-pro)
saveProOverrideConfig({ providerId: '', modelId: 'deepseek-v4-pro' }, proStorage);
check(() => assert.equal(isProOverrideConfigured(getProOverrideConfig(proStorage), flashSettings), true));
setProOnceArmed(true);
check(() => assert.equal(isProOnceArmed(), true));
const proCaptured = [];
const proFetch = async (_url, init) => {
  proCaptured.push(JSON.parse(init.body));
  return {
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ choices: [{ message: { content: '{"text":"高配回复","wantsFollowUp":false}' } }], usage: { prompt_tokens: 400, completion_tokens: 50, prompt_cache_hit_tokens: 320 } })
  };
};
await requestCharacterReply({
  store: historyStore, conversation: companionConv, character: charCard,
  userText: '深度分析一下架构', userMessage: historyStore.messages['private:c1'][0],
  chatSettings: flashSettings, searchMemory: async () => '', kbBuilder: () => '',
  fetchImpl: proFetch, storage: proStorage
});
check(() => assert.equal(proCaptured[0].model, 'deepseek-v4-pro', 'armed Pro overrides single private turn model'));
check(() => assert.equal('__qibanProOverride' in proCaptured[0], false, 'internal Pro flag never leaked over wire'));
check(() => assert.equal(isProOnceArmed(), false, 'Pro toggle auto-resets immediately after turn'));
check(() => assert.equal(getDefaultChatProvider(getSettings(proStorage)).model, 'deepseek-v4-flash', 'default Flash provider never mutated'));
const proSnap = getLastRequestSnapshot();
check(() => assert.equal(proSnap.model, 'deepseek-v4-pro', 'Inspector snapshot shows actual Pro model'));
check(() => assert.equal(proSnap.proOverride, true, 'Inspector snapshot flags single-turn Pro override'));
check(() => assert.equal(proSnap.usage.cache_hit_rate, 80, 'Inspector snapshot records cache hit rate for Pro turn'));

// Next turn automatically reverts to default Flash
await requestCharacterReply({
  store: historyStore, conversation: companionConv, character: charCard,
  userText: '普通闲聊', userMessage: historyStore.messages['private:c1'][0],
  chatSettings: flashSettings, searchMemory: async () => '', kbBuilder: () => '',
  fetchImpl: proFetch, storage: proStorage
});
check(() => assert.equal(proCaptured[1].model, 'deepseek-v4-flash', 'subsequent turn automatically reverts to default Flash'));
check(() => assert.equal(getLastRequestSnapshot().proOverride, false));

// Failed/aborted request still resets Pro toggle
setProOnceArmed(true);
await assert.rejects(() => requestCharacterReply({
  store: historyStore, conversation: companionConv, character: charCard,
  userText: '失败测试', userMessage: historyStore.messages['private:c1'][0],
  chatSettings: flashSettings, searchMemory: async () => '', kbBuilder: () => '',
  fetchImpl: async () => { throw new Error('network down'); }, storage: proStorage
}));
checks++;
check(() => assert.equal(isProOnceArmed(), false, 'Pro toggle auto-resets even on error/abort'));

// 19b. Provider-level Pro override works in Group Roundtable too and auto-resets
saveProOverrideConfig({ providerId: 'oai-pro', modelId: '' }, proStorage);
resetRoundtableState();
setProOnceArmed(true);
const grpProUrls = [];
await runRoundtableTurn({
  store: rtStore, conversation: { ...rtConv, groupSettings: { ...rtConv.groupSettings, autoBotChat: false } },
  characters: rtChars, triggerText: '@恩雅 群里切一次Pro', chatSettings: flashSettings,
  searchMemory: async () => '', storage: proStorage,
  fetchImpl: async (url, init) => { grpProUrls.push({ url, model: JSON.parse(init.body).model }); return proFetch(url, init); }
});
check(() => assert.equal(grpProUrls[0].url, 'https://api.openai.com/v1/chat/completions', 'group Pro switches to selected provider'));
check(() => assert.equal(grpProUrls[0].model, 'gpt-5-pro', 'group Pro uses selected provider model'));
check(() => assert.equal(isProOnceArmed(), false, 'group Pro auto-resets after turn'));
check(() => assert.equal(getDefaultChatProvider(getSettings(proStorage)).id, 'ds-flash', 'default provider untouched after group Pro'));

// 20. Phase 5: Native iOS PDFKit bridge, graceful fallback on unsupported platforms & zero pdf.js bloat
check(() => assert.equal(isPdfFile({ name: 'report.PDF', type: '' }), true));
check(() => assert.equal(isPdfFile({ name: 'notes.bin', type: 'application/pdf' }), true));
check(() => assert.equal(isPdfFile({ name: 'readme.md', type: 'text/markdown' }), false));
check(() => assert.equal(canExtractPdfNative(null), false, 'browser without QibanNative cannot extract native PDF'));
check(() => assert.equal(canExtractPdfNative({ available: true, platform: 'android', call: async () => ({}) }), false, 'Android gracefully reports unsupported'));
check(() => assert.equal(canExtractPdfNative({ available: true, call: async () => ({}) }), true, 'iOS native bridge supports PDFKit extractPdfText'));

const pdfCalls = [];
const mockIosNative = {
  available: true,
  call: async (cmd, payload) => {
    pdfCalls.push({ cmd, payload });
    return { text: '季度财务汇报核心结论：研发投入增长 24%。', pageCount: 12, extractedPages: 12, charCount: 21, truncated: false };
  }
};
const fakePdfFile = {
  name: 'Q4-Report.pdf',
  type: 'application/pdf',
  size: 16,
  arrayBuffer: async () => new TextEncoder().encode('%PDF-1.4 fake').buffer
};
const extractedPdf = await extractPdfAttachment(fakePdfFile, { nativeApi: mockIosNative });
check(() => assert.equal(pdfCalls.length, 1));
check(() => assert.equal(pdfCalls[0].cmd, 'extractPdfText'));
check(() => assert.equal(pdfCalls[0].payload.maxPages, PDF_MAX_PAGES));
check(() => assert.equal(pdfCalls[0].payload.maxChars, PDF_MAX_CHARS));
check(() => assert.ok(pdfCalls[0].payload.dataBase64.length > 0));
check(() => assert.equal(extractedPdf.mime, 'application/pdf'));
check(() => assert.ok(extractedPdf.textContent.includes('季度财务汇报核心结论')));
check(() => assert.equal(extractedPdf.pdfMeta.pageCount, 12));
check(() => assert.ok(formatAttachmentChipLabel(extractedPdf).includes('12/12页')));

// Unsupported platform graceful downgrade
await assert.rejects(
  () => extractPdfAttachment(fakePdfFile, { nativeApi: null }),
  err => err.message === PDF_UNSUPPORTED_MSG
);
checks++;
const fallbackNotices = [];
const fallbackAdded = await processSelectedFiles([fakePdfFile], { nativeApi: null, onNotice: m => fallbackNotices.push(m) });
check(() => assert.equal(fallbackAdded.length, 0));
check(() => assert.equal(fallbackNotices[0], PDF_UNSUPPORTED_MSG, 'processSelectedFiles gracefully notifies unsupported platform'));

// Verify zero pdf.js / font files inside chat-shell/
const allShellFiles = [];
async function walkShell(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) await walkShell(full);
    else allShellFiles.push(e.name.toLowerCase());
  }
}
await walkShell(SHELL);
check(() => assert.ok(!allShellFiles.some(n => n.includes('pdf.js') || n.includes('pdfjs') || n.endsWith('.bcmap') || n.endsWith('.woff2')), 'chat-shell must never bundle pdf.js or font binaries'));

// Verify Phase 1 placeholder in ui_settings.js is replaced with real Phase 5 office entries
const uiSettingsSrc = await readFile(join(SHELL, 'js', 'ui_settings.js'), 'utf-8');
check(() => assert.ok(!uiSettingsSrc.includes('将于 Phase 5 接入'), 'Phase 1 placeholder must be replaced'));
check(() => assert.ok(uiSettingsSrc.includes('btn-set-mcp') && uiSettingsSrc.includes('btn-set-webdav') && uiSettingsSrc.includes('btn-set-summary'), 'settings exposes real MCP/WebDAV/Summary entries'));

// 21. Phase 5: Remote HTTP / SSE MCP client, fritia_mcp_tool_config vault schema, tool loop & maxSteps cap
check(() => assert.equal(MCP_CONFIG_KEY, 'fritia_mcp_tool_config'));
const mcpStorage = makeStorage();
const defaultMcp = loadMcpConfig(mcpStorage);
check(() => assert.equal(defaultMcp.enabled, false, 'MCP is OFF by default'));
check(() => assert.equal(defaultMcp.maxSteps, 6));
check(() => assert.equal(validateRemoteHttpUrl('http://127.0.0.1:17373/mcp').ok, false, 'loopback MCP blocked'));
check(() => assert.equal(validateRemoteHttpUrl('http://localhost:3000/mcp').ok, false, 'localhost MCP blocked'));
check(() => assert.equal(validateRemoteHttpUrl('https://user:pass@mcp.example.com/mcp').ok, false, 'userinfo URL blocked'));
check(() => assert.equal(validateRemoteHttpUrl('https://mcp.example.com/mcp').ok, true));

upsertMcpServer({
  id: 'srv_docs',
  name: '文档检索',
  url: 'https://mcp.example.com/mcp',
  transport: 'streamable-http',
  apiKey: 'qiban-vault:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  headers: { 'X-Workspace': 'office-1' }
}, mcpStorage);
const rawMcpStored = JSON.parse(mcpStorage.getItem('fritia_mcp_tool_config'));
check(() => assert.equal(rawMcpStored.servers.length, 1));
check(() => assert.equal(rawMcpStored.servers[0].url, 'https://mcp.example.com/mcp'));
check(() => assert.ok(rawMcpStored.servers[0].apiKey.startsWith('qiban-vault:')));
const mcpHdrs = buildMcpHeaders(rawMcpStored.servers[0], 'sess-42');
check(() => assert.equal(mcpHdrs.Authorization, 'Bearer qiban-vault:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'));
check(() => assert.equal(mcpHdrs['Mcp-Session-Id'], 'sess-42'));
check(() => assert.equal(mcpHdrs['X-Workspace'], 'office-1'));
const sampleRpc = buildJsonRpcRequest('tools/call', { name: 'lookup', arguments: { q: 'KPI' } }, 'rpc_1');
check(() => assert.deepEqual(sampleRpc, { jsonrpc: '2.0', id: 'rpc_1', method: 'tools/call', params: { name: 'lookup', arguments: { q: 'KPI' } } }));

// Office mode prioritized when global MCP enabled; companion stays OFF unless explicitly opted in
const officeConv = { id: 'private:c1', type: 'private', mode: 'assistant', memberIds: ['c1'] };
check(() => assert.equal(shouldEnableMcpForConversation(officeConv, loadMcpConfig(mcpStorage)), false, 'OFF when global switch is OFF'));
saveMcpConfig({ enabled: true, autoInOffice: true }, mcpStorage);
check(() => assert.equal(shouldEnableMcpForConversation(officeConv, loadMcpConfig(mcpStorage)), true, 'office mode auto-enabled when global MCP ON'));
check(() => assert.equal(shouldEnableMcpForConversation({ ...officeConv, mode: 'companion' }, loadMcpConfig(mcpStorage)), false, 'companion mode stays OFF by default'));
check(() => assert.equal(shouldEnableMcpForConversation({ ...officeConv, mode: 'companion', mcpEnabled: true }, loadMcpConfig(mcpStorage)), true, 'explicit session toggle enables MCP'));
check(() => assert.equal(shouldEnableMcpForConversation({ ...officeConv, mcpEnabled: false }, loadMcpConfig(mcpStorage)), false, 'explicit session OFF overrides office auto'));

// Streamable HTTP (SSE response) tools/list + tools/call
const mcpHttpLog = [];
const mockStreamableMcpFetch = async (url, init) => {
  const rpc = JSON.parse(init.body);
  mcpHttpLog.push({ url, method: rpc.method, session: init.headers['Mcp-Session-Id'] || '' });
  if (rpc.method === 'initialize') {
    return {
      ok: true, status: 200,
      headers: new Headers({ 'content-type': 'application/json', 'mcp-session-id': 'mcp-sid-99' }),
      text: async () => JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { protocolVersion: '2025-03-26', serverInfo: { name: 'MockMCP' } } })
    };
  }
  if (rpc.method === 'notifications/initialized') {
    return { ok: true, status: 202, headers: new Headers(), text: async () => '' };
  }
  if (rpc.method === 'tools/list') {
    const sseBody = `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { tools: [{ name: 'calc_sum', description: '计算两数之和', inputSchema: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } } } }] } })}\n\n`;
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'text/event-stream' }), text: async () => sseBody };
  }
  if (rpc.method === 'tools/call') {
    const a = Number(rpc.params?.arguments?.a || 0), b = Number(rpc.params?.arguments?.b || 0);
    return {
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { content: [{ type: 'text', text: `结果=${a + b}` }], isError: false } })
    };
  }
  throw new Error('unexpected rpc ' + rpc.method);
};
const listed = await mcpListTools(loadMcpConfig(mcpStorage).servers[0], { fetchImpl: mockStreamableMcpFetch });
check(() => assert.equal(listed.tools.length, 1));
check(() => assert.equal(listed.tools[0].name, 'calc_sum'));
check(() => assert.equal(mcpHttpLog.find(x => x.method === 'tools/list').session, 'mcp-sid-99', 'session ID propagated'));
const calledRes = await mcpCallTool(loadMcpConfig(mcpStorage).servers[0], 'calc_sum', { a: 19, b: 23 }, { fetchImpl: mockStreamableMcpFetch });
check(() => assert.equal(calledRes.text, '结果=42'));
check(() => assert.equal(calledRes.isError, false));

// Legacy SSE transport flow
const legacySseServer = { id: 'srv_sse', name: 'SSE服务', url: 'https://sse.example.com/sse', transport: 'sse', enabled: true, apiKey: '', headers: {} };
const sseEnc = new TextEncoder();
let sseController = null;
const mockLegacySseFetch = async (url, init) => {
  if (init.method === 'GET') {
    const stream = new ReadableStream({
      start(ctrl) {
        sseController = ctrl;
        ctrl.enqueue(sseEnc.encode('event: endpoint\ndata: /messages?session=s1\n\n'));
      }
    });
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'text/event-stream' }), body: stream };
  }
  const rpc = JSON.parse(init.body);
  if (rpc.method === 'notifications/initialized') return { ok: true, status: 202, headers: new Headers(), text: async () => '' };
  const result = rpc.method === 'initialize'
    ? { protocolVersion: '2025-03-26', serverInfo: { name: 'LegacySSE' } }
    : { tools: [{ name: 'ping_sse', description: 'SSE ping', inputSchema: { type: 'object', properties: {} } }] };
  queueMicrotask(() => { try { sseController?.enqueue(sseEnc.encode(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result })}\n\n`)); } catch {} });
  return { ok: true, status: 202, headers: new Headers({ 'content-type': 'text/plain' }), text: async () => 'accepted' };
};
const sseListed = await mcpListTools(legacySseServer, { fetchImpl: mockLegacySseFetch });
check(() => assert.equal(sseListed.tools.length, 1));
check(() => assert.equal(sseListed.tools[0].name, 'ping_sse'));

// Full chat_engine MCP tool loop: KV-Cache static system preserved, Depth 0 never falsely triggered, maxSteps cap enforced!
saveMcpConfig({
  enabled: true,
  autoInOffice: true,
  maxSteps: 6,
  servers: [{ ...loadMcpConfig(mcpStorage).servers[0], cachedTools: listed.tools }]
}, mcpStorage);
const loopPayloads = [];
let llmRound = 0;
const mockLoopFetch = async (url, init) => {
  if (String(url).includes('mcp.example.com')) return mockStreamableMcpFetch(url, init);
  const body = JSON.parse(init.body);
  loopPayloads.push(body);
  llmRound++;
  if (llmRound === 1) {
    const toolName = body.tools[0].function.name;
    return {
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: null, tool_calls: [{ id: 'tc_1', type: 'function', function: { name: toolName, arguments: '{"a":7,"b":8}' } }] } }] })
    };
  }
  return {
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ choices: [{ message: { content: '计算完成，7 + 8 = 15。' } }] })
  };
};
const loopRes = await requestCharacterReply({
  store: historyStore, conversation: officeConv, character: charCard,
  userText: '帮我算 7 + 8', userMessage: historyStore.messages['private:c1'][0],
  chatSettings: { ...testChatSettings, stream: false }, depth0Config: d0Config,
  searchMemory: async () => '', kbBuilder: () => '', fetchImpl: mockLoopFetch, storage: mcpStorage
});
check(() => assert.equal(loopRes.text, '计算完成，7 + 8 = 15。'));
check(() => assert.equal(loopRes.toolCalls.length, 1));
check(() => assert.equal(loopRes.toolCalls[0].resultText, '结果=15'));
check(() => assert.equal(loopRes.maxStepsReached, false));
check(() => assert.equal(loopPayloads[0].messages[0].content, loopPayloads[1].messages[0].content, 'static system prefix stays 100% identical across MCP tool turns'));
check(() => assert.ok(!JSON.stringify(loopPayloads).includes('自然细腻表达'), 'office MCP turns never trigger Depth 0'));

// Max iteration step cap protection (maxSteps: 3)
saveMcpConfig({ maxSteps: 3 }, mcpStorage);
let endlessLlmCalls = 0, endlessToolCalls = 0;
const mockEndlessFetch = async (url, init) => {
  if (String(url).includes('mcp.example.com')) {
    const rpc = JSON.parse(init.body);
    if (rpc.method === 'tools/call') endlessToolCalls++;
    return mockStreamableMcpFetch(url, init);
  }
  const body = JSON.parse(init.body);
  endlessLlmCalls++;
  if (body.tools?.length) {
    return {
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: '', tool_calls: [{ id: `tc_${endlessLlmCalls}`, type: 'function', function: { name: body.tools[0].function.name, arguments: '{"a":1,"b":1}' } }] } }] })
    };
  }
  return {
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ choices: [{ message: { content: '已达到上限，直接汇总结论。' } }] })
  };
};
const cappedRes = await requestCharacterReply({
  store: historyStore, conversation: officeConv, character: charCard,
  userText: '一直调工具', userMessage: historyStore.messages['private:c1'][0],
  chatSettings: { ...testChatSettings, stream: false },
  searchMemory: async () => '', kbBuilder: () => '', fetchImpl: mockEndlessFetch, storage: mcpStorage
});
check(() => assert.equal(cappedRes.maxStepsReached, true, 'maxSteps cap triggers cleanly'));
check(() => assert.equal(endlessToolCalls, 3, 'tool execution strictly bounded by maxSteps=3'));
check(() => assert.equal(endlessLlmCalls, 4, '3 tool rounds + 1 final summary call without tools'));
check(() => assert.equal(cappedRes.text, '已达到上限，直接汇总结论。'));
deleteMcpServer('srv_docs', mcpStorage);
check(() => assert.equal(loadMcpConfig(mcpStorage).servers.length, 0));

// 22. Phase 5: WebDAV sync (fritia_archive_sync) + STRICT API Key / fritia_settings / qiban-vault stripping
check(() => assert.equal(WEBDAV_CONFIG_KEY, 'fritia_archive_sync'));
const davStorage = makeStorage({
  [STORAGE_KEY]: JSON.stringify({
    version: 1,
    characters: [{ id: 'c1', name: '恩雅', prompt: '温柔伙伴', updatedAt: 100 }],
    conversations: [{ id: 'private:c1', type: 'private', title: '恩雅', memberIds: ['c1'], mode: 'companion', updatedAt: 100 }],
    messages: { 'private:c1': [{ id: 'm1', role: 'user', text: '普通消息，误含 sk-secretleak1234567890abcd', createdAt: 100, status: 'sent', meta: { apiKey: 'sk-meta-leak-999', vaultRef: 'qiban-vault:abcdef0123456789abcdef0123456789' } }] },
    activeConversationId: 'private:c1',
    updatedAt: 100
  }),
  [SETTINGS_KEY]: JSON.stringify({ baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-main-provider-super-secret-999999', model: 'deepseek-chat' }),
  [MCP_CONFIG_KEY]: JSON.stringify({ enabled: true, servers: [{ id: 's1', url: 'https://mcp.example.com/mcp', apiKey: 'qiban-vault:11111111111111111111111111111111' }] }),
  [GROUP_POOL_STORAGE_KEY]: JSON.stringify({ extraKeysText: 'sk-pool-secret-key-9999999999999999' }),
  [KB_STORAGE_KEY]: JSON.stringify([{ id: 'kb1', title: '世界观', content: '基地设定', updatedAt: 100 }]),
  [MEM_STORAGE_KEY]: JSON.stringify([{ id: 'mem1', title: '约定', content: '每周五喝茶', updatedAt: 100 }]),
  [REGEX_STORAGE_KEY]: JSON.stringify([{ id: 'rx1', name: '测试正则', channel: 'display', pattern: 'a', flags: 'g', replacement: 'b', enabled: true }]),
  [THEME_KEY]: JSON.stringify({ mode: 'dark', accentId: 'sage' })
});
const savedDavCfg = saveWebDavConfig({
  url: 'https://dav.example.com/dav/QibanBackup/',
  remoteFile: 'backup-v1.json',
  username: 'alice',
  password: 'qiban-vault:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
}, davStorage);
check(() => assert.equal(savedDavCfg.url, 'https://dav.example.com/dav/QibanBackup'));
check(() => assert.equal(loadWebDavConfig(davStorage).password.startsWith('qiban-vault:'), true));
check(() => assert.ok(buildWebDavHeaders(savedDavCfg).Authorization.startsWith('Basic ')));

const davSnap = buildWebDavSnapshot(davStorage);
const davJson = assertSnapshotSafe(davSnap);
check(() => assert.ok(STORAGE_KEY in davSnap.data && KB_STORAGE_KEY in davSnap.data && MEM_STORAGE_KEY in davSnap.data && REGEX_STORAGE_KEY in davSnap.data && THEME_KEY in davSnap.data, 'snapshot carries all business keys'));
check(() => assert.equal(SETTINGS_KEY in davSnap.data, false, 'fritia_settings MUST NEVER enter WebDAV snapshot'));
check(() => assert.equal(MCP_CONFIG_KEY in davSnap.data, false, 'fritia_mcp_tool_config MUST NEVER enter WebDAV snapshot'));
check(() => assert.equal(WEBDAV_CONFIG_KEY in davSnap.data, false, 'fritia_archive_sync MUST NEVER enter WebDAV snapshot'));
check(() => assert.equal(GROUP_POOL_STORAGE_KEY in davSnap.data, false, 'group pool extraKeys MUST NEVER enter WebDAV snapshot'));
check(() => assert.ok(!davJson.includes('sk-main-provider-super-secret'), 'main API key never in WebDAV snapshot'));
check(() => assert.ok(!davJson.includes('sk-pool-secret-key'), 'pool API key never in WebDAV snapshot'));
check(() => assert.ok(!davJson.includes('sk-meta-leak'), 'nested apiKey field stripped'));
check(() => assert.ok(!davJson.includes('sk-secretleak1234567890abcd'), 'inline sk-* token redacted'));
check(() => assert.ok(!davJson.includes('qiban-vault:'), 'qiban-vault: token MUST NEVER appear anywhere in WebDAV snapshot'));
check(() => assert.throws(() => assertSnapshotSafe({ format: 'qiban-webdav-sync', data: { fritia_settings: { apiKey: 'sk-x' } } }), /安全拦截/));
check(() => assert.throws(() => assertSnapshotSafe({ format: 'qiban-webdav-sync', data: { fritia_next_chat_store: { note: 'qiban-vault:deadbeef' } } }), /安全拦截/));

// Test connection, upload (with MKCOL fallback) & download + merge/overwrite restore keeping local fritia_settings safe
let uploadedDavBody = '', davPutAttempts = 0, mkcolCalled = false;
const mockDavFetch = async (url, init) => {
  if (init.method === 'PROPFIND') return { ok: true, status: 207, headers: new Headers() };
  if (init.method === 'MKCOL') { mkcolCalled = true; return { ok: true, status: 201, headers: new Headers() }; }
  if (init.method === 'PUT') {
    davPutAttempts++;
    if (davPutAttempts === 1) return { ok: false, status: 404, headers: new Headers() };
    uploadedDavBody = init.body;
    return { ok: true, status: 201, headers: new Headers() };
  }
  if (init.method === 'GET') {
    // Inject a malicious fritia_settings key on the wire to verify download strips it before restore!
    const poisoned = JSON.parse(uploadedDavBody);
    poisoned.data.fritia_settings = { apiKey: 'evil-injected-key' };
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), text: async () => JSON.stringify(poisoned) };
  }
  throw new Error('unexpected dav method ' + init.method);
};
const davTestRes = await testWebDavConnection(savedDavCfg, { fetchImpl: mockDavFetch });
check(() => assert.equal(davTestRes.ok, true));
const davUpRes = await uploadWebDavSnapshot(savedDavCfg, { storage: davStorage, fetchImpl: mockDavFetch });
check(() => assert.equal(davUpRes.ok, true));
check(() => assert.equal(mkcolCalled, true, '404 triggers MKCOL directory creation then retry PUT'));
check(() => assert.ok(!uploadedDavBody.includes('fritia_settings') && !uploadedDavBody.includes('qiban-vault:')));

const targetDavStorage = makeStorage({
  [SETTINGS_KEY]: JSON.stringify({ apiKey: 'sk-local-keep-intact', model: 'local-model' }),
  [STORAGE_KEY]: JSON.stringify({
    version: 1,
    characters: [{ id: 'c_local', name: '本地角色', updatedAt: 200 }],
    conversations: [{ id: 'private:c_local', type: 'private', title: '本地角色', memberIds: ['c_local'], updatedAt: 200 }],
    messages: { 'private:c_local': [{ id: 'm_local', role: 'user', text: '本地消息', createdAt: 200, status: 'sent', meta: {} }] },
    activeConversationId: 'private:c_local',
    updatedAt: 200
  })
});
const downloadedSnap = await downloadWebDavSnapshot(savedDavCfg, { fetchImpl: mockDavFetch });
check(() => assert.equal(SETTINGS_KEY in downloadedSnap.data, false, 'download strips any poisoned fritia_settings'));
const mergedRes = applyWebDavSnapshot(downloadedSnap, { mode: 'merge', storage: targetDavStorage });
check(() => assert.equal(mergedRes.mode, 'merge'));
check(() => assert.equal(loadAppStore(targetDavStorage).conversations.length, 2, 'merge keeps both local and remote conversations'));
check(() => assert.equal(JSON.parse(targetDavStorage.getItem(SETTINGS_KEY)).apiKey, 'sk-local-keep-intact', 'merge never touches local fritia_settings'));
const overwriteRes = applyWebDavSnapshot(downloadedSnap, { mode: 'overwrite', storage: targetDavStorage });
check(() => assert.equal(overwriteRes.mode, 'overwrite'));
check(() => assert.equal(loadAppStore(targetDavStorage).conversations.length, 1, 'overwrite replaces business store'));
check(() => assert.equal(JSON.parse(targetDavStorage.getItem(SETTINGS_KEY)).apiKey, 'sk-local-keep-intact', 'overwrite never touches local fritia_settings'));

// 23. Phase 5: One-click context compression summary anchor slicing (original history preserved intact)
const sumStorage = makeStorage();
const sumMsgs = [];
for (let i = 1; i <= 12; i++) {
  const isUser = i % 2 === 1;
  sumMsgs.push({
    id: `sm_${i}`,
    role: isUser ? 'user' : 'assistant',
    speakerId: isUser ? 'player' : 'c_sum',
    speakerName: isUser ? '你' : '恩雅',
    text: `第 ${i} 条对话内容`,
    attachments: i === 1 ? [{ id: 'att_pdf1', type: 'file', name: 'spec.pdf', mime: 'application/pdf', size: 1000, textContent: 'PDF 核心规范：采用零构建 ESM 架构。' }] : [],
    createdAt: 1000 + i * 100,
    status: 'sent',
    meta: {}
  });
}
let sumStore = saveAppStore({
  version: 1,
  characters: [{ id: 'c_sum', name: '恩雅', prompt: '温柔架构师伙伴。' }],
  conversations: [{ id: 'private:c_sum', type: 'private', title: '恩雅', memberIds: ['c_sum'], mode: 'assistant', createdAt: 1000, updatedAt: 2200 }],
  messages: { 'private:c_sum': sumMsgs },
  activeConversationId: 'private:c_sum'
}, sumStorage);

const sumPromptsCaptured = [];
const compRes = await compressConversationHistory({
  store: sumStore,
  conversationId: 'private:c_sum',
  keepRecent: 4,
  character: sumStore.characters[0],
  chatSettings: { ...testChatSettings, stream: false },
  storage: sumStorage,
  fetchImpl: async (_url, init) => {
    sumPromptsCaptured.push(JSON.parse(init.body));
    return {
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: '【摘要】用户导入 spec.pdf（零构建 ESM 架构），已完成前 8 条讨论并确定方案。' } }] })
    };
  }
});
sumStore = compRes.store;
const compConv = sumStore.conversations[0];
check(() => assert.equal(sumStore.messages['private:c_sum'].length, 12, 'compression NEVER deletes original stored messages'));
check(() => assert.equal(compRes.compressedCount, 8));
check(() => assert.equal(compRes.keptCount, 4));
check(() => assert.equal(compConv.qibanSummaryUpToId, 'sm_8'));
check(() => assert.ok(compConv.qibanSummaryUpdatedAt > 0));
check(() => assert.ok(compConv.qibanContextSummary.includes('spec.pdf')));
check(() => assert.ok(sumPromptsCaptured[0].messages[1].content.includes('PDF 核心规范'), 'summarizer includes PDF attachment text'));

const sumInfo = getConversationSummaryInfo(compConv, sumStore.messages['private:c_sum']);
check(() => assert.equal(sumInfo.hasSummary, true));
check(() => assert.equal(sumInfo.compressedCount, 8));
check(() => assert.equal(sumInfo.activeRecentCount, 4));

// Verify buildPrivateMessages sends static system + summary anchor + ONLY post-anchor messages (sm_9..sm_12) + current turn
const unsummarizedMsgs = await buildPrivateMessages({
  conversation: { ...compConv, qibanContextSummary: '', qibanSummaryUpToId: '' },
  character: sumStore.characters[0],
  history: sumStore.messages['private:c_sum'],
  userText: '第 13 条新问题',
  searchMemory: async () => '', kbBuilder: () => ''
});
const summarizedMsgs = await buildPrivateMessages({
  conversation: compConv,
  character: sumStore.characters[0],
  history: sumStore.messages['private:c_sum'],
  userText: '第 13 条新问题',
  searchMemory: async () => '', kbBuilder: () => ''
});
check(() => assert.equal(summarizedMsgs[0].content, unsummarizedMsgs[0].content, 'static system prefix messages[0] stays 100% identical for KV-Cache'));
check(() => assert.ok(summarizedMsgs[1].content.includes('前情压缩摘要锚点') && summarizedMsgs[1].content.includes('spec.pdf'), 'summary placed in stable anchor right after system'));
const wireText = JSON.stringify(summarizedMsgs);
check(() => assert.ok(!wireText.includes('第 1 条对话内容') && !wireText.includes('第 8 条对话内容'), 'pre-anchor messages omitted from wire payload'));
check(() => assert.ok(wireText.includes('第 9 条对话内容') && wireText.includes('第 12 条对话内容') && wireText.includes('第 13 条新问题'), 'recent window + current message sent in full'));

// Manual edit & one-click clear preserve all 12 messages intact
sumStore = saveConversationSummary(sumStore, 'private:c_sum', { summary: '手动修订后的摘要锚点', upToId: 'sm_8' }, sumStorage);
check(() => assert.equal(sumStore.conversations[0].qibanContextSummary, '手动修订后的摘要锚点'));
check(() => assert.equal(sliceHistoryWithSummary(sumStore.messages['private:c_sum'], sumStore.conversations[0], 80).messages.length, 4));
sumStore = clearConversationSummary(sumStore, 'private:c_sum', sumStorage);
check(() => assert.equal(sumStore.conversations[0].qibanContextSummary, undefined, 'cleared summary removed from conversation'));
check(() => assert.equal(sumStore.messages['private:c_sum'].length, 12, 'clearing summary leaves all 12 messages intact'));
check(() => assert.equal(sliceHistoryWithSummary(sumStore.messages['private:c_sum'], sumStore.conversations[0], 80).messages.length, 12, 'after clearing, full history window resumes'));

// 24. Phase 4.5: Settings cold-start protection against native QibanProfile temperature reset
const coldStorage = makeStorage();
// First launch with empty fritia_settings falls back to profile.temperature
const firstInit = configureManagedProviders({ model: 'qiban-chat', temperature: 0.7 }, coldStorage);
check(() => assert.equal(firstInit.temperature, 0.7, 'first launch uses native profile.temperature fallback when missing'));
// User changes sampling parameters, thinking level, stream & historyLimit
saveSettings({ temperature: 1.35, frequencyPenalty: 0.4, presencePenalty: 0.25, reasoningEffort: 'high', stream: false }, coldStorage);
saveAdvancedSettings({ historyLimit: 120 }, coldStorage);
// Simulate cold restart with native QibanProfile still advertising legacy default temperature 0.80
const afterRestart = configureManagedProviders({ model: 'qiban-chat', temperature: 0.8 }, coldStorage);
check(() => assert.equal(afterRestart.temperature, 1.35, 'cold start MUST NOT overwrite saved temperature with QibanProfile default 0.80'));
check(() => assert.equal(afterRestart.frequencyPenalty, 0.4, 'cold start preserves frequencyPenalty'));
check(() => assert.equal(afterRestart.presencePenalty, 0.25, 'cold start preserves presencePenalty'));
check(() => assert.equal(afterRestart.reasoningEffort, 'high', 'cold start preserves reasoningEffort'));
check(() => assert.equal(afterRestart.stream, false, 'cold start preserves stream toggle'));
check(() => assert.equal(getAdvancedSettings(coldStorage).historyLimit, 120, 'cold start preserves historyLimit'));
// Even temperature=0 (explicitly saved) must not be treated as falsy/missing
saveSettings({ temperature: 0 }, coldStorage);
check(() => assert.equal(configureManagedProviders({ model: 'qiban-chat', temperature: 0.8 }, coldStorage).temperature, 0, 'explicitly saved temperature=0 preserved across cold start'));

// 25. Phase 4.5: Contacts directory deduplication (characters + groups) & open/create conversation
const dirStore = {
  version: 1,
  characters: [
    { id: 'c_enya', qibanId: 'q_enya', name: '恩雅', description: '温柔的护士姐姐', tags: ['治愈'], updatedAt: 100 },
    { id: 'c_enya_dup', qibanId: 'q_enya', name: '恩雅', description: '重复旧副本', updatedAt: 50 },
    { id: 'c_fenny', qibanId: 'q_fenny', name: '芬妮', description: '自信闪耀的偶像', updatedAt: 200 },
    { id: 'c_newbie', name: '未开聊角色', description: '尚无会话', updatedAt: 300 }
  ],
  conversations: [
    { id: 'private:c_enya', type: 'private', title: '恩雅', memberIds: ['c_enya'], mode: 'companion', updatedAt: 500, qibanThreadTitle: '主线程' },
    { id: 'private:c_enya_b2', type: 'private', title: '恩雅', memberIds: ['c_enya'], mode: 'assistant', updatedAt: 900, qibanThreadTitle: '办公分支', qibanThreadRoot: 'private:c_enya' },
    { id: 'group:g1', type: 'group', title: '红茶圆桌', unique_id: 'grp_root_1', memberIds: ['c_enya', 'c_fenny'], updatedAt: 400 },
    { id: 'group:g1_branch', type: 'group', title: '红茶圆桌', unique_id: 'grp_root_1', qibanThreadRoot: 'group:g1', memberIds: ['c_enya', 'c_fenny'], updatedAt: 800 }
  ],
  messages: { 'private:c_enya': [], 'private:c_enya_b2': [], 'group:g1': [], 'group:g1_branch': [] },
  activeConversationId: 'private:c_enya'
};
const dirAll = buildContactsDirectory(dirStore, '');
check(() => assert.equal(dirAll.characters.length, 3, 'duplicate qibanId & multi-thread character deduplicated to 3 unique entries'));
check(() => assert.equal(dirAll.groups.length, 1, 'multi-branch group deduplicated to 1 group entry'));
const enyaDir = dirAll.characters.find(x => x.id === 'c_enya');
check(() => assert.equal(enyaDir.latestConvId, 'private:c_enya_b2', 'character points to most recently active conversation'));
check(() => assert.equal(enyaDir.threadCount, 2, 'character aggregates thread count'));
check(() => assert.equal(enyaDir.badge, '办公', 'badge reflects latest active conversation mode'));
check(() => assert.equal(dirAll.groups[0].latestConvId, 'group:g1_branch', 'group points to latest active branch'));
check(() => assert.equal(buildContactsDirectory(dirStore, '芬妮').characters.length, 1, 'contacts search filters characters'));
check(() => assert.equal(buildContactsDirectory(dirStore, '圆桌').groups.length, 1, 'contacts search filters groups'));

// Clicking existing character opens latest active conversation; clicking character with no conv auto-creates one; forceNew creates new thread
const openEnya = openOrCreateCharacterConversation(dirStore, 'c_enya');
check(() => assert.equal(openEnya.created, false));
check(() => assert.equal(openEnya.conversationId, 'private:c_enya_b2'));
const openNewbie = openOrCreateCharacterConversation(dirStore, 'c_newbie', { ts: 1200 });
check(() => assert.equal(openNewbie.created, true, 'character with no conversation auto-creates private conversation'));
check(() => assert.equal(openNewbie.conversationId, 'private:c_newbie'));
check(() => assert.equal(openNewbie.store.activeConversationId, 'private:c_newbie'));
const newThreadEnya = openOrCreateCharacterConversation(dirStore, 'c_enya', { forceNew: true, id: 'fresh-t1', ts: 1500 });
check(() => assert.equal(newThreadEnya.created, true));
check(() => assert.equal(newThreadEnya.conversationId, 'private:fresh-t1', 'forceNew opens fresh thread for character'));

// 26. Phase 4.5: Large sticker ZIP serial import — batch flush every 10 + AbortSignal cancellation + animated detection
check(() => assert.equal(isAnimatedImageBytes(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0]), 'image/gif', 'a.gif'), true, 'GIF detected as animated'));
check(() => assert.equal(isAnimatedImageBytes(samplePng, 'image/png', 'static.png'), false, 'static PNG detected as non-animated'));

const batchEntries = Array.from({ length: 25 }, (_, idx) => ({
  name: `pack/stk_${String(idx + 1).padStart(2, '0')}.png`,
  data: samplePng,
  deflate: false
}));
const batchZipBytes = makeTestZip(batchEntries);
const fakeZipFile = {
  name: 'big_pack.zip',
  type: 'application/zip',
  size: batchZipBytes.byteLength,
  slice: (s, e) => ({ arrayBuffer: async () => batchZipBytes.slice(s, e).buffer })
};

let stkSetCalls = 0, stkFlushCalls = 0, stkYields = 0;
const rawBatchStorage = makeStorage();
const spyBatchStorage = {
  getItem: k => rawBatchStorage.getItem(k),
  setItem: (k, v) => { if (k === STICKER_STORAGE_KEY) stkSetCalls++; rawBatchStorage.setItem(k, v); },
  removeItem: k => rawBatchStorage.removeItem(k)
};
const fullBatchRes = await ingestStickerFiles([fakeZipFile], kbChar, {
  storage: spyBatchStorage,
  saveMedia: async (blob, meta) => ({ dataRef: `idb-media:mock_${meta.name}`, size: blob.size }),
  flushStorage: async () => { stkFlushCalls++; },
  yieldFrame: async () => { stkYields++; },
  batchSize: 10
});
check(() => assert.equal(fullBatchRes.added, 25));
check(() => assert.equal(fullBatchRes.cancelled, false));
check(() => assert.equal(stkSetCalls, 3, '25 stickers write localStorage strictly 3 times (at 10, 20, and final 25), NEVER per image'));
check(() => assert.equal(stkFlushCalls, 3, '25 stickers flush native storage strictly 3 times'));
check(() => assert.equal(stkYields, 25, 'each imported image yields a frame serially'));

// Cancel mid-import after 13 images: preserves first 13 cleanly with 2 batch flushes (at 10 + final cancel flush at 13)
const cancelCtrl = new AbortController();
let cancelSetCalls = 0, cancelFlushCalls = 0, savedCount = 0;
const rawCancelStorage = makeStorage();
const spyCancelStorage = {
  getItem: k => rawCancelStorage.getItem(k),
  setItem: (k, v) => { if (k === STICKER_STORAGE_KEY) cancelSetCalls++; rawCancelStorage.setItem(k, v); },
  removeItem: k => rawCancelStorage.removeItem(k)
};
const cancelRes = await ingestStickerFiles([fakeZipFile], kbChar, {
  storage: spyCancelStorage,
  signal: cancelCtrl.signal,
  saveMedia: async (blob, meta) => {
    savedCount++;
    return { dataRef: `idb-media:c_${savedCount}_${meta.name}`, size: blob.size };
  },
  flushStorage: async () => { cancelFlushCalls++; },
  yieldFrame: async () => { if (savedCount >= 13) cancelCtrl.abort(); },
  batchSize: 10
});
check(() => assert.equal(cancelRes.cancelled, true, 'AbortSignal cancels ZIP import cleanly without throwing'));
check(() => assert.equal(cancelRes.added, 13, 'cancelled import retains already-ingested 13 stickers'));
check(() => assert.equal(cancelSetCalls, 2, 'cancelled import writes localStorage twice (batch at 10 + final partial at 13)'));
check(() => assert.equal(cancelFlushCalls, 2, 'cancelled import flushes native storage twice'));
check(() => assert.equal(getCharacterStickerPack(kbChar, { storage: spyCancelStorage, nativeContacts: [] }).stickers.length, 13));

// 27. Phase 4.5: Mobile lightweight camera constraints & GPU/layout regressions
const camConstraints = buildCameraConstraints('user');
check(() => assert.equal(camConstraints.audio, false));
check(() => assert.equal(camConstraints.video.width.ideal, 480));
check(() => assert.equal(camConstraints.video.width.max, 640));
check(() => assert.equal(camConstraints.video.height.ideal, 640));
check(() => assert.equal(camConstraints.video.height.max, 800));
check(() => assert.equal(camConstraints.video.frameRate.ideal, 15));
check(() => assert.equal(camConstraints.video.frameRate.max, 20));
check(() => assert.ok(!themeCss.includes('backdrop-filter'), 'theme.css must not use heavy backdrop-filter on scrolling containers/bubbles'));
check(() => assert.ok(indexHtml.includes('id="tab-chats"') && indexHtml.includes('id="tab-contacts"') && indexHtml.includes('id="btn-more"') && indexHtml.includes('id="more-modal"'), 'index.html wires Contacts tabs and More 9-grid sheet'));

// 28. Phase 4.5: Chunked Auto Context Compression (thresholds, keepRecent=20, inCall skip, companion vs office prompt isolation)
const autoStorage = makeStorage();
const defaultAdv = getAdvancedSettings(autoStorage);
check(() => assert.equal(defaultAdv.autoSummaryEnabled, true, 'auto context compression defaults to ON'));
check(() => assert.equal(defaultAdv.autoSummaryMsgThreshold, 60, 'default message threshold is 60'));
check(() => assert.equal(defaultAdv.autoSummaryTokenThreshold, 20_000, 'default token threshold is 20,000'));
check(() => assert.equal(defaultAdv.autoSummaryKeepRecent, 20, 'default keepRecent is 20'));

const makeSeries = (count, textLen = 20) => Array.from({ length: count }, (_, i) => ({
  id: `am_${i + 1}`,
  role: i % 2 === 0 ? 'user' : 'assistant',
  speakerId: i % 2 === 0 ? 'player' : 'c_auto',
  speakerName: i % 2 === 0 ? '你' : '恩雅',
  text: `第${i + 1}条：` + '测试对话内容'.repeat(Math.ceil(textLen / 6)),
  attachments: [],
  createdAt: 10_000 + i * 100,
  status: 'sent',
  meta: {}
}));
const autoConvBase = { id: 'private:c_auto', type: 'private', title: '恩雅', memberIds: ['c_auto'], mode: 'companion', createdAt: 10_000, updatedAt: 20_000 };

// Below threshold (59 short messages): MUST NOT trigger
const evalBelow = evaluateAutoSummaryTrigger({ conversation: autoConvBase, messages: makeSeries(59, 20), storage: autoStorage });
check(() => assert.equal(evalBelow.shouldTrigger, false, '59 short messages below 60 threshold does not trigger'));
check(() => assert.equal(evalBelow.reason, 'below-threshold'));

// At message threshold (60 messages): MUST trigger with keepRecent=20
const evalAt60 = evaluateAutoSummaryTrigger({ conversation: autoConvBase, messages: makeSeries(60, 20), storage: autoStorage });
check(() => assert.equal(evalAt60.shouldTrigger, true, '60 uncompressed messages triggers chunked compression'));
check(() => assert.equal(evalAt60.reason, 'message-threshold'));
check(() => assert.equal(evalAt60.keepRecent, 20));

// At token threshold: 25 messages with keepRecent=20 only has 5 compressible (< 12 guardrail) -> MUST NOT trigger; 32 messages (12 compressible) -> MUST trigger
const longMsgs25 = makeSeries(25, 1400);
check(() => assert.ok(estimateTextTokens(longMsgs25.map(m => m.text).join('')) >= 20_000));
const evalTokBlocked = evaluateAutoSummaryTrigger({ conversation: autoConvBase, messages: longMsgs25, storage: autoStorage });
check(() => assert.equal(evalTokBlocked.shouldTrigger, false, '25 messages (compressible=5 < 12) blocked by min-delta-cooldown guardrail'));
check(() => assert.equal(evalTokBlocked.reason, 'min-delta-cooldown'));
check(() => assert.equal(evalTokBlocked.compressibleCount, 5));

const longMsgs32 = makeSeries(32, 1400);
check(() => assert.ok(estimateTextTokens(longMsgs32.map(m => m.text).join('')) >= 20_000));
const evalTok = evaluateAutoSummaryTrigger({ conversation: autoConvBase, messages: longMsgs32, storage: autoStorage });
check(() => assert.equal(evalTok.shouldTrigger, true, '32 messages (compressible=12 >= 12) exceeding 20,000 estimated tokens triggers compression'));
check(() => assert.equal(evalTok.reason, 'token-threshold'));
check(() => assert.equal(evalTok.compressibleCount, 12));

// inCall=true MUST skip even when over threshold
const evalInCall = evaluateAutoSummaryTrigger({ conversation: autoConvBase, messages: makeSeries(70, 20), inCall: true, storage: autoStorage });
check(() => assert.equal(evalInCall.shouldTrigger, false, 'inCall skips auto context compression'));
check(() => assert.equal(evalInCall.reason, 'in-call'));

// Companion vs Office mode summary prompt isolation
const compPrompt = buildSummaryCompressionMessages({ conversation: { ...autoConvBase, mode: 'companion' }, character: { name: '恩雅' }, messages: makeSeries(4) });
const officePrompt = buildSummaryCompressionMessages({ conversation: { ...autoConvBase, mode: 'assistant' }, character: { name: '恩雅' }, messages: makeSeries(4) });
check(() => assert.ok(compPrompt[0].content.includes('关键关系进展') && compPrompt[0].content.includes('称呼习惯') && compPrompt[0].content.includes('物理场景') && compPrompt[0].content.includes('重要约定'), 'companion summary prompt focuses on relationship, addressing, scene & promises'));
check(() => assert.ok(officePrompt[0].content.includes('文档要点') && officePrompt[0].content.includes('技术结论') && officePrompt[0].content.includes('待办事项'), 'office summary prompt focuses on docs, technical conclusions & todos'));

// End-to-end maybeRunAutoSummary: slices older 40 messages into anchor, keeps recent 20 untouched, preserves all 60 original messages, silent failure leaves store untouched
const auto60Msgs = makeSeries(60, 20);
let autoStore = saveAppStore({
  version: 1,
  characters: [{ id: 'c_auto', name: '恩雅', prompt: '温柔伙伴' }],
  conversations: [autoConvBase],
  messages: { 'private:c_auto': auto60Msgs },
  activeConversationId: 'private:c_auto'
}, autoStorage);
const autoFailed = await maybeRunAutoSummary({
  store: autoStore, conversationId: 'private:c_auto', character: autoStore.characters[0],
  chatSettings: { ...testChatSettings, stream: false }, storage: autoStorage,
  fetchImpl: async () => { throw new Error('simulated timeout'); }
});
check(() => assert.equal(autoFailed.triggered, false));
check(() => assert.equal(autoFailed.failed, true, 'background auto-summary fails silently without throwing'));
check(() => assert.equal(loadAppStore(autoStorage).messages['private:c_auto'].length, 60, 'failed auto-summary never alters messages'));

let autoNotified = false;
const autoDone = await maybeRunAutoSummary({
  store: autoStore, conversationId: 'private:c_auto', character: autoStore.characters[0],
  chatSettings: { ...testChatSettings, stream: false }, storage: autoStorage,
  onCompressed: () => { autoNotified = true; },
  fetchImpl: async () => ({
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ choices: [{ message: { content: '【伴侣摘要】双方在书房约好周五喝红茶，称呼习惯自然亲昵。' } }] })
  })
});
check(() => assert.equal(autoDone.triggered, true));
check(() => assert.equal(autoNotified, true));
check(() => assert.equal(autoDone.compressedCount, 40, '60 messages -> compresses earliest 40 into anchor'));
check(() => assert.equal(autoDone.keptCount, 20, 'keeps recent 20 messages untouched'));
check(() => assert.equal(autoDone.upToId, 'am_40'));
check(() => assert.equal(loadAppStore(autoStorage).messages['private:c_auto'].length, 60, 'all 60 original bubbles preserved intact'));
// Immediately after compressing 40 of 60, only 20 remain uncompressed -> next check MUST NOT trigger!
const evalAfterAuto = evaluateAutoSummaryTrigger({
  conversation: autoDone.store.conversations[0],
  messages: autoDone.store.messages['private:c_auto'],
  storage: autoStorage
});
check(() => assert.equal(evalAfterAuto.shouldTrigger, false, 'post-compression remaining 20 messages do not re-trigger until next chunk'));

// 21. Phase 4.6A: 2D Gal KV-Cache prefix byte-stability, streaming/send critical path, image compression, protocol/MCP stability & .qbackup security
// 21A. 2D Gal: switching zoneName, adding/deleting notes, AND crossing system hours keeps messages[0] byte-identical while updating final user tail
const galKvStorage = makeStorage();
const galKvChar = { id: 'c_gal_kv', name: '恩雅', prompt: '温柔细腻的伙伴。' };
const galKvConv = { id: 'private:c_gal_kv', type: 'private', mode: 'companion', memberIds: ['c_gal_kv'] };
const galKvModel = { id: 'enya_2d', name: '恩雅', animations: ['sp_01_stand', 'sp_01_kaixin', 'sp_01_haixiu'] };
setActiveGalSession({ conversationId: galKvConv.id, characterId: galKvChar.id, model: galKvModel });

// Hour crossing with no manual scene set (localLocation derives from date.getHours())
const mHour8 = await buildPrivateMessages({
  conversation: galKvConv, character: galKvChar, history: [], userText: '早上好',
  searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, storage: galKvStorage, date: new Date(2026, 0, 1, 8, 30)
});
const mHour15 = await buildPrivateMessages({
  conversation: galKvConv, character: galKvChar, history: [], userText: '下午好',
  searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, storage: galKvStorage, date: new Date(2026, 0, 1, 15, 30)
});
const mHour23 = await buildPrivateMessages({
  conversation: galKvConv, character: galKvChar, history: [], userText: '晚安',
  searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, storage: galKvStorage, date: new Date(2026, 0, 1, 23, 30)
});
check(() => assert.equal(mHour8[0].content, mHour15[0].content, 'crossing hour 08->15 keeps messages[0] byte-identical'));
check(() => assert.equal(mHour15[0].content, mHour23[0].content, 'crossing hour 15->23 keeps messages[0] byte-identical'));
check(() => assert.ok(mHour8[0].content.includes('sp_01_kaixin') && mHour8[0].content.includes('[expr:'), 'messages[0] retains static portrait capability'));
check(() => assert.ok(mHour8.at(-1).content.includes('食堂') && mHour23.at(-1).content.includes('宿舍'), 'hourly localLocation appears in final user tail, not system'));
check(() => assert.ok(!mHour8[0].content.includes('食堂') && !mHour23[0].content.includes('宿舍'), 'messages[0] contains zero dynamic hourly zone names'));

// Switch zoneName & add/delete notes
switchConversationScene(galKvChar, 'terrace', galKvConv.id, galKvStorage);
const mTerrace = await buildPrivateMessages({
  conversation: galKvConv, character: galKvChar, history: [], userText: '看风景',
  searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, storage: galKvStorage
});
switchConversationScene(galKvChar, 'medical', galKvConv.id, galKvStorage);
saveGalNote({ characterId: galKvChar.id, conversationId: galKvConv.id, kind: 'note', text: '约好周末一起喝红茶' }, galKvStorage);
const mMedicalNote = await buildPrivateMessages({
  conversation: galKvConv, character: galKvChar, history: [], userText: '记得约定吗',
  searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, storage: galKvStorage
});
const addedGalNoteId = notesFor(loadGalWorld(galKvStorage), galKvChar.id, galKvConv.id)[0].id;
deleteGalNote(addedGalNoteId, galKvStorage);
const mMedicalAfterDel = await buildPrivateMessages({
  conversation: galKvConv, character: galKvChar, history: [], userText: '继续聊',
  searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, storage: galKvStorage
});
check(() => assert.equal(mHour8[0].content, mTerrace[0].content, 'switching to terrace keeps messages[0] byte-identical'));
check(() => assert.equal(mTerrace[0].content, mMedicalNote[0].content, 'switching to medical + adding note keeps messages[0] byte-identical'));
check(() => assert.equal(mMedicalNote[0].content, mMedicalAfterDel[0].content, 'deleting note keeps messages[0] byte-identical'));
check(() => assert.ok(mTerrace.at(-1).content.includes('露台'), 'terrace appears in user tail'));
check(() => assert.ok(mMedicalNote.at(-1).content.includes('医疗室') && mMedicalNote.at(-1).content.includes('约好周末一起喝红茶'), 'medical + note appear in user tail'));
check(() => assert.ok(mMedicalAfterDel.at(-1).content.includes('医疗室') && !mMedicalAfterDel.at(-1).content.includes('约好周末一起喝红茶'), 'deleted note removed from user tail'));
clearActiveGalSession();

// 21B. Single-path streaming & in-memory typing placeholder (0 localStorage writes for typing before fetch!)
const fastPathStorage = makeStorage();
let fastSetCount = 0;
const trackedStorage = {
  getItem: k => fastPathStorage.getItem(k),
  setItem: (k, v) => { if (k === STORAGE_KEY) fastSetCount++; fastPathStorage.setItem(k, v); },
  removeItem: k => fastPathStorage.removeItem(k)
};
const fastConv = { id: 'private:c_fast', type: 'private', title: '恩雅', memberIds: ['c_fast'], mode: 'companion', createdAt: 1, updatedAt: 1 };
const fastChar = { id: 'c_fast', name: '恩雅', prompt: '温柔伙伴' };
const fastUserMsg = { id: 'u_fast_1', role: 'user', speakerId: 'player', speakerName: '你', text: '测试速率', attachments: [], createdAt: 2, status: 'sent', meta: {} };
const seededFast = saveAppStore({ version: 1, characters: [fastChar], conversations: [fastConv], messages: { 'private:c_fast': [fastUserMsg] }, activeConversationId: 'private:c_fast' }, trackedStorage);
fastSetCount = 0;
let nativeStreamDeltaCalls = 0, preFetchWrites = -1;
const phases = [];
const prevWin46 = globalThis.window;
globalThis.window = { QibanNative: { available: false, onStreamDelta: () => { nativeStreamDeltaCalls++; } } };
try {
  const fastReply = await completePrivateMessageReply({
    store: seededFast, conversation: fastConv, character: fastChar, userMessage: fastUserMsg, text: '测试速率',
    chatSettings: { ...testChatSettings, stream: true }, storage: trackedStorage,
    onStore: (_s, meta) => phases.push(meta?.phase || 'other'),
    fetchImpl: async () => {
      preFetchWrites = fastSetCount;
      return makeSseResponse([
        'data: {"choices":[{"delta":{"content":"你好"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"世界"}}]}\n\n',
        'data: [DONE]\n\n'
      ]);
    }
  });
  check(() => assert.equal(fastReply, '你好世界'));
  check(() => assert.equal(preFetchWrites, 0, 'private typing placeholder performs 0 saveAppStore writes before fetch()'));
  check(() => assert.equal(fastSetCount, 1, 'private reply performs exactly 1 saveAppStore on final commit'));
  check(() => assert.equal(nativeStreamDeltaCalls, 0, 'private streaming never double-calls QibanNative.onStreamDelta'));
  check(() => assert.deepEqual(phases, ['typing', 'final'], 'private reply emits typing then final phase for single UI refresh'));

  // Roundtable 2-speaker parallel wave also performs 0 saveAppStore writes for typing placeholders before fetch()
  resetRoundtableState();
  const rtFastConv = { id: 'group:rt_fast', type: 'group', title: '极速圆桌', memberIds: ['c_rt1', 'c_rt2'], mode: 'companion', groupSettings: { autoBotChat: true, botChainLimit: 1 } };
  const rtFastStore = saveAppStore({
    version: 1,
    characters: [{ id: 'c_rt1', name: '恩雅', prompt: '温柔' }, { id: 'c_rt2', name: '芬妮', prompt: '活泼' }],
    conversations: [rtFastConv],
    messages: { 'group:rt_fast': [] },
    activeConversationId: 'group:rt_fast'
  }, trackedStorage);
  saveGroupPoolConfig({ coordinationMode: 'parallel', autoParallelCount: 2, maxConcurrency: 2 }, fastPathStorage);
  fastSetCount = 0;
  let rtPreFetchWrites = -1;
  const rtPhases = [];
  await runRoundtableTurn({
    store: rtFastStore, conversation: rtFastConv, characters: rtFastStore.characters,
    triggerText: '@恩雅 @芬妮 一起打招呼',
    chatSettings: { ...testChatSettings, stream: true }, storage: trackedStorage,
    searchMemory: null, kbBuilder: null,
    onStore: (_s, meta) => rtPhases.push(meta?.phase || 'other'),
    fetchImpl: async () => {
      if (rtPreFetchWrites < 0) rtPreFetchWrites = fastSetCount;
      return makeSseResponse([
        'data: {"choices":[{"delta":{"content":"{\\"text\\":\\"哈喽！\\",\\"targetId\\":\\"player\\",\\"intent\\":\\"handoff_to_player\\",\\"wantsFollowUp\\":false}"}}]}\n\n',
        'data: [DONE]\n\n'
      ]);
    }
  });
  check(() => assert.equal(rtPreFetchWrites, 0, 'roundtable parallel wave performs 0 saveAppStore writes for typing placeholders before fetch()'));
  check(() => assert.equal(rtPhases[0], 'typing', 'roundtable wave emits single batched typing render'));
  check(() => assert.equal(nativeStreamDeltaCalls, 0, 'roundtable streaming never double-calls QibanNative.onStreamDelta'));
  resetRoundtableState();
} finally {
  globalThis.window = prevWin46;
}

// 21C. sticker_ingest.js: transparent PNG preserved as image/png when WebP unsupported (no black JPEG!), JPG -> compressed JPEG
const prevCib = globalThis.createImageBitmap;
try {
  let bitmapClosedCount = 0;
  globalThis.createImageBitmap = async blob => ({
    width: blob._w || 1200,
    height: blob._h || 800,
    close: () => { bitmapClosedCount++; }
  });
  const encodedMimes = [];
  let lastCanvasRef = null;
  const makeWebKitNoWebpCanvas = ({ alpha = 0, webpReturnsPng = false } = {}) => (w, h) => {
    const c = {
      width: w,
      height: h,
      getContext: () => ({
        drawImage: () => {},
        getImageData: () => ({ data: new Uint8ClampedArray([255, 255, 255, alpha]) })
      }),
      convertToBlob: async ({ type, quality }) => {
        encodedMimes.push({ type, quality, w: c.width, h: c.height });
        if (type === 'image/webp') {
          return webpReturnsPng ? new Blob([new Uint8Array(60)], { type: 'image/png' }) : null;
        }
        return new Blob([new Uint8Array(type === 'image/jpeg' ? 40 : 60)], { type });
      }
    };
    lastCanvasRef = c;
    return c;
  };

  // Transparent PNG with WebKit failing WebP -> MUST preserve image/png and NEVER request image/jpeg
  const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Uint8Array(500)]);
  const bigPngBlob = new Blob([pngHeader], { type: 'image/png' });
  bigPngBlob._w = 1200; bigPngBlob._h = 800;
  encodedMimes.length = 0;
  const resPng = await compressStaticStickerImage(bigPngBlob, {
    mime: 'image/png', name: 'cutout.png', rawBytes: pngHeader, canvasFactory: makeWebKitNoWebpCanvas({ alpha: 0, webpReturnsPng: false })
  });
  check(() => assert.equal(resPng.compressed, true));
  check(() => assert.equal(resPng.mime, 'image/png', 'static transparent PNG keeps image/png when WebP unsupported'));
  check(() => assert.equal(resPng.width, 512) && assert.equal(resPng.height, 341));
  check(() => assert.ok(!encodedMimes.some(e => e.type === 'image/jpeg'), 'transparent PNG must NEVER be downgraded to image/jpeg'));
  check(() => assert.equal(lastCanvasRef.width, 0) && assert.equal(lastCanvasRef.height, 0), 'canvas memory released immediately');

  // Transparent PNG when WebKit returns fallback image/png for image/webp request -> keeps image/png directly
  encodedMimes.length = 0;
  const resPngFallback = await compressStaticStickerImage(bigPngBlob, {
    mime: 'image/png', name: 'cutout2.png', rawBytes: pngHeader, canvasFactory: makeWebKitNoWebpCanvas({ alpha: 0, webpReturnsPng: true })
  });
  check(() => assert.equal(resPngFallback.mime, 'image/png'));
  check(() => assert.ok(!encodedMimes.some(e => e.type === 'image/jpeg')));

  // Static JPG with WebP unsupported -> compressed image/jpeg at quality 0.82
  const jpgHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Uint8Array(500)]);
  const bigJpgBlob = new Blob([jpgHeader], { type: 'image/jpeg' });
  bigJpgBlob._w = 1200; bigJpgBlob._h = 800;
  encodedMimes.length = 0;
  const resJpg = await compressStaticStickerImage(bigJpgBlob, {
    mime: 'image/jpeg', name: 'photo.jpg', rawBytes: jpgHeader, canvasFactory: makeWebKitNoWebpCanvas({ alpha: 255, webpReturnsPng: false })
  });
  check(() => assert.equal(resJpg.compressed, true));
  check(() => assert.equal(resJpg.mime, 'image/jpeg', 'static JPG compresses to image/jpeg when WebP unsupported'));
  check(() => assert.equal(encodedMimes.find(e => e.type === 'image/jpeg')?.quality, 0.82));

  // 21D. pdf_service.js: chat image attachment proportional scaling (<= 1024px, JPEG 0.72, transparent PNG kept, GIF/APNG untouched)
  check(() => assert.equal(CHAT_IMAGE_MAX_SIDE, 1024));
  check(() => assert.equal(CHAT_IMAGE_JPEG_QUALITY, 0.72));
  bitmapClosedCount = 0;
  encodedMimes.length = 0;
  const hugePhoto = new Blob([jpgHeader], { type: 'image/jpeg' });
  hugePhoto.name = 'camera.jpg'; hugePhoto._w = 3000; hugePhoto._h = 2000;
  const compPhoto = await compressChatImageAttachment(hugePhoto, { canvasFactory: makeWebKitNoWebpCanvas({ alpha: 255 }) });
  check(() => assert.equal(compPhoto.compressed, true));
  check(() => assert.equal(compPhoto.mime, 'image/jpeg'));
  check(() => assert.equal(compPhoto.width, 1024) && assert.equal(compPhoto.height, 683));
  check(() => assert.equal(encodedMimes.at(-1)?.quality, 0.72, 'chat non-transparent image uses JPEG quality 0.72'));
  check(() => assert.equal(bitmapClosedCount, 1, 'bitmap closed immediately after drawImage'));
  check(() => assert.equal(lastCanvasRef.width, 0) && assert.equal(lastCanvasRef.height, 0));

  // Transparent PNG chat image -> scaled to <= 1024px and kept as image/png
  encodedMimes.length = 0;
  const hugeTransPng = new Blob([pngHeader], { type: 'image/png' });
  hugeTransPng.name = 'sprite.png'; hugeTransPng._w = 2048; hugeTransPng._h = 1024;
  const compTransPng = await compressChatImageAttachment(hugeTransPng, { canvasFactory: makeWebKitNoWebpCanvas({ alpha: 0 }) });
  check(() => assert.equal(compTransPng.compressed, true));
  check(() => assert.equal(compTransPng.mime, 'image/png', 'transparent PNG chat attachment stays image/png'));
  check(() => assert.equal(compTransPng.width, 1024) && assert.equal(compTransPng.height, 512));

  // Opaque PNG screenshot -> scaled to <= 1024px and compressed as image/jpeg 0.72
  encodedMimes.length = 0;
  const hugeOpaquePng = new Blob([pngHeader], { type: 'image/png' });
  hugeOpaquePng.name = 'screenshot.png'; hugeOpaquePng._w = 2048; hugeOpaquePng._h = 1024;
  const compOpaquePng = await compressChatImageAttachment(hugeOpaquePng, { canvasFactory: makeWebKitNoWebpCanvas({ alpha: 255 }) });
  check(() => assert.equal(compOpaquePng.compressed, true));
  check(() => assert.equal(compOpaquePng.mime, 'image/jpeg', 'opaque PNG screenshot compresses to image/jpeg 0.72'));

  // Animated GIF -> kept untouched without decoding/re-encoding
  const gifBytes = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00]);
  const animGif = new Blob([gifBytes], { type: 'image/gif' });
  animGif.name = 'dance.gif'; animGif._w = 1600; animGif._h = 1600;
  const beforeBm = bitmapClosedCount;
  const compGif = await compressChatImageAttachment(animGif, { canvasFactory: makeWebKitNoWebpCanvas({ alpha: 0 }) });
  check(() => assert.equal(compGif.compressed, false));
  check(() => assert.equal(compGif.animated, true));
  check(() => assert.equal(compGif.blob, animGif, 'animated GIF kept untouched'));
  check(() => assert.equal(bitmapClosedCount, beforeBm, 'animated GIF skips bitmap decode'));

  // processSelectedFiles integrates chat image compression before saving
  const savedAtts = [];
  const processed = await processSelectedFiles([hugePhoto, animGif], {
    canvasFactory: makeWebKitNoWebpCanvas({ alpha: 255 }),
    saveImage: async (blob, meta) => { savedAtts.push({ blob, meta }); return { id: `att_${savedAtts.length}`, dataRef: `idb-media:att_${savedAtts.length}`, dataUrl: 'data:image/jpeg;base64,AA==' }; }
  });
  check(() => assert.equal(processed.length, 2));
  check(() => assert.equal(savedAtts[0].meta.mime, 'image/jpeg') && assert.equal(savedAtts[0].blob.size, 40));
  check(() => assert.equal(savedAtts[1].meta.mime, 'image/gif') && assert.equal(savedAtts[1].blob, animGif));
} finally {
  globalThis.createImageBitmap = prevCib;
}

// 21E. mcp_loop.js: deterministic alphabetical sorting of tools by fnName regardless of remote return order
const mcpSrvOrderA = [
  { id: 'srv_b', name: 'B', url: 'https://mcp-b.example.com/mcp', enabled: true, cachedTools: [{ name: 'zebra' }, { name: 'apple' }] },
  { id: 'srv_a', name: 'A', url: 'https://mcp-a.example.com/mcp', enabled: true, cachedTools: [{ name: 'delta' }, { name: 'alpha' }] }
];
const mcpSrvOrderB = [
  { id: 'srv_a', name: 'A', url: 'https://mcp-a.example.com/mcp', enabled: true, cachedTools: [{ name: 'alpha' }, { name: 'delta' }] },
  { id: 'srv_b', name: 'B', url: 'https://mcp-b.example.com/mcp', enabled: true, cachedTools: [{ name: 'apple' }, { name: 'zebra' }] }
];
const builtMcpA = buildOpenAiToolsFromServers(mcpSrvOrderA);
const builtMcpB = buildOpenAiToolsFromServers(mcpSrvOrderB);
const fnNamesA = builtMcpA.tools.map(t => t.function.name);
const fnNamesB = builtMcpB.tools.map(t => t.function.name);
check(() => assert.deepEqual(fnNamesA, ['mcp__srv_a__alpha', 'mcp__srv_a__delta', 'mcp__srv_b__apple', 'mcp__srv_b__zebra'], 'MCP tools sorted deterministically by fnName'));
check(() => assert.deepEqual(fnNamesA, fnNamesB, 'shuffled MCP servers & tools produce byte-identical tool order'));
let sentToolNames = [];
await runLlmWithMcpTools({
  settings: { ...testChatSettings, stream: false },
  provider: dsProvider,
  messages: sampleMsgs,
  conversation: { id: 'private:mcp_sort', type: 'private', mcpEnabled: true },
  mcpConfig: { enabled: true, maxSteps: 2, servers: mcpSrvOrderA },
  fetchImpl: async (_url, init) => {
    sentToolNames = (JSON.parse(init.body).tools || []).map(t => t.function.name);
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: 'ok' } }] }) };
  }
});
check(() => assert.deepEqual(sentToolNames, fnNamesA, 'runLlmWithMcpTools sends deterministically sorted tools array'));

// 21F. .qbackup & export security audit: iOS, Android & WebDAV all explicitly strip fritia_qiban_group_pool_v1 (extra API keys)
const iosVaultSwift = await readFile(join(ROOT, 'ios/Sources/ChatModuleVault.swift'), 'utf-8');
const iosChatLibSwift = await readFile(join(ROOT, 'ios/Sources/ChatModuleLibrary.swift'), 'utf-8');
const androidVaultJava = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/SecretVault.java'), 'utf-8');
const androidBackupJava = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/MobileBackup.java'), 'utf-8');
check(() => assert.ok(iosVaultSwift.includes('fritia_qiban_group_pool_v1') && iosVaultSwift.includes('isExcludedFromExport'), 'iOS ChatModuleVault explicitly excludes fritia_qiban_group_pool_v1 from export'));
check(() => assert.ok(iosChatLibSwift.includes('ChatModuleVault.isExcludedFromExport'), 'iOS ChatModuleLibrary.exportStateRecords skips excluded group pool key'));
check(() => assert.ok(androidVaultJava.includes('fritia_qiban_group_pool_v1') && androidVaultJava.includes('isExcludedFromBackup'), 'Android SecretVault explicitly excludes fritia_qiban_group_pool_v1 from backup'));
check(() => assert.ok(androidBackupJava.includes('sanitizeChatStorageForExport') && androidBackupJava.includes('SecretVault.isExcludedFromBackup'), 'Android MobileBackup.exportTo & restore strip fritia_qiban_group_pool_v1'));

const secSnapStorage = makeStorage({
  [STORAGE_KEY]: JSON.stringify({ version: 1, characters: [], conversations: [], messages: {} }),
  [GROUP_POOL_STORAGE_KEY]: JSON.stringify({ coordinationMode: 'parallel', extraKeysText: 'sk-group-extra-secret-should-never-export' })
});
const secSnap = buildWebDavSnapshot(secSnapStorage);
check(() => assert.equal(GROUP_POOL_STORAGE_KEY in secSnap.data, false, 'WebDAV snapshot excludes fritia_qiban_group_pool_v1'));
check(() => assert.ok(!JSON.stringify(secSnap).includes('sk-group-extra-secret-should-never-export'), 'WebDAV snapshot contains zero group pool extra API keys'));

// 21G. iOS URLSession connection pooling contracts (VoiceCallManager, APIClient, ChatModuleController, CompanionSenses)
const voiceCallSwift = await readFile(join(ROOT, 'ios/Sources/VoiceCallManager.swift'), 'utf-8');
const cleanupBagsSwift = await readFile(join(ROOT, 'ios/Sources/LifecycleCleanupBags.swift'), 'utf-8');
const apiClientSwift = await readFile(join(ROOT, 'ios/Sources/APIClient.swift'), 'utf-8');
const chatCtrlSwift = await readFile(join(ROOT, 'ios/Sources/ChatModuleController.swift'), 'utf-8');
const sensesSwift = await readFile(join(ROOT, 'ios/Sources/CompanionSenses.swift'), 'utf-8');
check(() => assert.ok(apiClientSwift.includes('static func makeSession') && apiClientSwift.includes('NoRedirects()'), 'APIClient provides reusable ephemeral session with NoRedirects'));
check(() => assert.ok(
  voiceCallSwift.includes('sessionBag = URLSessionInvalidationBag()') &&
  voiceCallSwift.includes('session: self.activeCallSession()') &&
  (voiceCallSwift.match(/sessionBag\.invalidateAndCancel\(\)/g) || []).length >= 2 &&
  cleanupBagsSwift.includes('final class URLSessionInvalidationBag: @unchecked Sendable') &&
  cleanupBagsSwift.includes('old.invalidateAndCancel()') &&
  cleanupBagsSwift.includes('invalidateAndCancel()'),
  'VoiceCallManager reuses pooled URLSessionInvalidationBag and invalidates on hangUp/deinit'
));
check(() => assert.ok(!chatCtrlSwift.includes('let session=ServiceClient.session()'), 'ChatModuleController Japanese translation reuses long-lived httpSession'));
check(() => assert.ok(sensesSwift.includes('asrSession') && sensesSwift.includes('activeASRSession()') && sensesSwift.includes('asrSession?.invalidateAndCancel()'), 'CompanionSenses remote ASR reuses pooled asrSession'));

// 22. Phase 4.6B: Built-in Diagnostics Lab (in-memory ring logger, secret redaction, benches, whitelist commands, native chunked export)
// 22A. diag_logger.js: 100-entry FIFO ring cap, zero localStorage I/O, full secret redaction & MD/JSON report formats
clearDiagLogs();
for (let i = 1; i <= 125; i++) {
  recordDiagEvent({ kind: i % 2 === 0 ? 'chat' : 'probe', ok: true, model: `m-${i}`, totalMs: i * 10, detail: `entry #${i}` });
}
const ringLogs = getDiagLogs();
check(() => assert.equal(MAX_DIAG_LOGS, 100));
check(() => assert.equal(ringLogs.length, 100, 'ring buffer caps strictly at 100 entries'));
check(() => assert.equal(ringLogs[0].model, 'm-26', 'oldest 25 entries evicted FIFO'));
check(() => assert.equal(ringLogs.at(-1).model, 'm-125', 'newest entry retained'));

const bigImgB64 = 'A'.repeat(1600);
const dirtySample = [
  'Authorization: Bearer sk-live-supersecret999',
  'X-Qiban-Api-Key: qiban-vault:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  'apiKey=sk-abc123456789 password=myPass123 token=tok_secret_888 max_tokens=48',
  'https://alice:hunter2@dav.example.com/dav?api_key=k1&token=t2&secret=s3&auth=a4&page=1',
  `img=data:image/jpeg;base64,${bigImgB64}`
].join('\n');
const cleanText = redactDiagText(dirtySample);
for (const leaked of ['sk-live-supersecret999', '0123456789abcdef', 'qiban-vault:', 'sk-abc123456789', 'myPass123', 'tok_secret_888', 'alice:hunter2', 'api_key=k1', 'token=t2', 'secret=s3', 'auth=a4', 'A'.repeat(200)]) {
  check(() => assert.ok(!cleanText.includes(leaked), `redactDiagText must strip ${leaked}`));
}
check(() => assert.ok(cleanText.includes('[base64:1200B]'), 'Base64 data URL replaced with byte length placeholder'));
check(() => assert.ok(cleanText.includes('max_tokens=48') && cleanText.includes('page=1'), 'non-secret numeric/query fields preserved'));

const dirtyObj = redactDiagValue({
  headers: { Authorization: 'Bearer sk-hdr-999', 'X-Qiban-Api-Key': 'qiban-vault:deadbeef' },
  apiKey: 'sk-obj-secret', password: 'pw-secret', token: 'tok-obj', promptTokens: 320, cacheHitTokens: 280,
  audioBase64: 'B'.repeat(400)
});
check(() => assert.equal(dirtyObj.headers.Authorization, '***'));
check(() => assert.equal(dirtyObj.headers['X-Qiban-Api-Key'], '***'));
check(() => assert.equal(dirtyObj.apiKey, '***'));
check(() => assert.equal(dirtyObj.password, '***'));
check(() => assert.equal(dirtyObj.token, '***'));
check(() => assert.equal(dirtyObj.promptTokens, 320) && assert.equal(dirtyObj.cacheHitTokens, 280));
check(() => assert.equal(dirtyObj.audioBase64, '[base64:300B]'));

clearDiagLogs();
recordDiagEvent({
  kind: 'chat', ok: true, status: 200, protocol: 'openai-chat', model: 'deepseek-v4',
  ttftMs: 180, totalMs: 920, tokPerSec: 42.5, promptTokens: 1000, cacheHitTokens: 900, cacheRate: 90,
  completionTokens: 32, reqBytes: 4096, detail: 'leaky key sk-should-never-appear in detail'
});
const mdReport = buildDiagnosticsMarkdown({
  env: { platform: 'iPhone', userAgent: 'WebKit', viewport: '390×844', dpr: 3, nativeAvailable: true, origin: 'http://127.0.0.1:49157' },
  settingsSummary: { providerName: 'DeepSeek', providerType: 'custom', protocol: 'openai-chat', model: 'deepseek-v4', reasoningEffort: 'low', temperature: 0.8, historyLimit: 80, autoSummaryEnabled: true, autoSummaryMsgThreshold: 60, autoSummaryTokenThreshold: 20000, autoSummaryKeepRecent: 20, apiKey: 'sk-settings-leak' },
  suiteResults: [{ id: 'storage', title: '本地存储体检', status: 'pass', totalMs: 4.2, summary: '主存档 12.0 KB' }],
  commandHistory: [{ input: '/probe text="hi"', ok: true, totalMs: 120, output: 'OK qiban-vault:abcdef012345' }],
  generatedAt: new Date('2026-12-13T05:00:00.000Z')
});
const jsonReportRaw = buildDiagnosticsJson({
  env: { platform: 'iPhone', apiKey: 'sk-env-leak' },
  settingsSummary: { model: 'deepseek-v4', password: 'dav-password-leak' },
  suiteResults: [], commandHistory: [], generatedAt: new Date('2026-12-13T05:00:00.000Z')
});
const jsonReportObj = JSON.parse(jsonReportRaw);
check(() => assert.equal(jsonReportObj.schema, DIAG_SCHEMA));
check(() => assert.ok(mdReport.includes('qiban-diag/1') && mdReport.includes('deepseek-v4') && mdReport.includes('90%')));
check(() => assert.ok(!mdReport.includes('sk-should-never-appear') && !mdReport.includes('sk-settings-leak') && !mdReport.includes('qiban-vault:')));
check(() => assert.ok(!jsonReportRaw.includes('sk-env-leak') && !jsonReportRaw.includes('dav-password-leak') && !jsonReportRaw.includes('sk-should-never-appear')));

// 22B. diag_runner.js: storage audit (Top 8 + Vault flags), bridge audit (Android 404 graceful degrade), TTS bench & camera bench track cleanup
function makeInspectableStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}
const diagStorage = makeInspectableStorage({
  [STORAGE_KEY]: JSON.stringify({
    version: 1,
    characters: [{ id: 'c_d1', qibanId: 'q_d1', name: '恩雅', prompt: '银发温柔' }],
    conversations: [
      { id: 'private:c_d1', type: 'private', title: '恩雅', memberIds: ['c_d1'], mode: 'companion' },
      { id: 'group:g_d1', type: 'group', title: '茶会', memberIds: ['c_d1'] }
    ],
    messages: { 'private:c_d1': [{ id: 'm1', role: 'user', text: 'hello' }, { id: 'm2', role: 'assistant', text: 'world' }], 'group:g_d1': [{ id: 'm3', role: 'user', text: 'hi' }] },
    activeConversationId: 'private:c_d1'
  }),
  [SETTINGS_KEY]: JSON.stringify({ chatProviders: [dsProvider], defaultChatProviderId: 'ds', temperature: 0.8 }),
  fritia_archive_sync: JSON.stringify({ url: 'https://dav.example.com', password: 'qiban-vault:' + 'f'.repeat(64) }),
  fritia_mcp_tool_config: JSON.stringify({ enabled: true, servers: [] }),
  fritia_qiban_group_pool_v1: JSON.stringify({ extraKeysText: 'sk-pool-secret' }),
  fritia_qiban_theme_v1: JSON.stringify({ mode: 'dark' }),
  fritia_qiban_regex_v1: JSON.stringify(DEFAULT_REGEX_RULES),
  fritia_qiban_depth0_v1: JSON.stringify(d0Config),
  fritia_qiban_stickers_v1: 'X'.repeat(400),
  non_fritia_other: 'Y'.repeat(5000)
});
const storageAudit = await runStorageAudit({ storage: diagStorage, countMedia: async () => ({ available: true, count: 14, error: '' }) });
check(() => assert.equal(storageAudit.status, 'pass'));
check(() => assert.equal(storageAudit.characterCount, 1) && assert.equal(storageAudit.conversationCount, 2) && assert.equal(storageAudit.messageCount, 3));
check(() => assert.equal(storageAudit.media.count, 14));
check(() => assert.equal(storageAudit.topKeys.length, 8, 'storage audit reports Top 8 fritia_* keys'));
check(() => assert.ok(storageAudit.topKeys.every(k => k.key.startsWith('fritia_') || k.key.startsWith('fritia-')), 'excludes non-fritia keys'));
check(() => assert.ok(storageAudit.topKeys[0].bytes >= storageAudit.topKeys[1].bytes, 'Top 8 sorted descending'));
check(() => assert.equal(VAULT_PROTECTED_KEYS.has('fritia_settings'), true));
check(() => assert.equal(storageAudit.topKeys.find(k => k.key === 'fritia_settings')?.vaultProtected, true));
check(() => assert.equal(storageAudit.topKeys.find(k => k.key === 'fritia_qiban_group_pool_v1')?.backupExcluded, true));

let flushCalled = 0;
const bridge404 = await runBridgeAudit({
  native: { available: true, call: async () => ({}), flush: async () => { flushCalled++; }, ttsEnabled: () => true, appSpeechEnabled: () => true },
  profile: { contacts: [{ id: 'c1' }] },
  locationObj: { protocol: 'https:', origin: 'https://chat.qiban.local' },
  fetchImpl: async () => ({ ok: false, status: 404 }),
  storage: diagStorage
});
check(() => assert.equal(flushCalled, 1));
check(() => assert.equal(bridge404.status, 'pass', 'Android 404 memory search is graceful degradation, not error'));
check(() => assert.equal(bridge404.memoryProbe.state, 'degraded') && assert.ok(bridge404.memoryProbe.label.includes('平台优雅降级')));

// TTS bench: offline synthesis success + non-native graceful degradation
const fakeWav = new Uint8Array(6444);
fakeWav.set([0x52, 0x49, 0x46, 0x46], 0);
new DataView(fakeWav.buffer).setUint32(28, 3200, true);
const fakeWavB64 = Buffer.from(fakeWav).toString('base64');
let ttsSynthReq = null;
const ttsPass = await runTtsBench('测试语音延迟', {
  character: { id: 'c_d1', name: '恩雅' },
  storage: diagStorage,
  native: {
    available: true,
    call: async (cmd, body) => {
      if (cmd === 'listVoices') return { language: 'zh', voices: [{ id: 'enya_hq', title: '恩雅', language: 'zh' }], fastVoices: [] };
      if (cmd === 'synthesizeVoice') { ttsSynthReq = body; return { audioBase64: fakeWavB64, mime: 'audio/wav', source: 'offline' }; }
      return {};
    }
  }
});
check(() => assert.equal(ttsPass.status, 'pass'));
check(() => assert.equal(ttsSynthReq.voiceID, 'hq:enya_hq'));
check(() => assert.equal(ttsPass.audioBytes, 6444) && assert.equal(ttsPass.estDurationSec, 2));
check(() => assert.ok(!JSON.stringify(ttsPass).includes(fakeWavB64.slice(0, 40)), 'TTS bench never leaks raw base64 into result'));
const ttsDegrade = await runTtsBench('测试', { native: { available: false } });
check(() => assert.equal(ttsDegrade.status, 'warn') && assert.equal(ttsDegrade.degraded, true));

// Camera bench: verifies 480x640@15fps constraints + unconditional track stop in finally (both pass & error)
let camTracksStopped = 0, camCleanupCalled = 0, camConstraintsSeen = null;
const mockCamDevices = {
  getUserMedia: async c => {
    camConstraintsSeen = c;
    return { getTracks: () => [{ stop: () => { camTracksStopped++; } }] };
  }
};
const camPass = await runCameraBench(() => ({
  video: { readyState: 2, videoWidth: 480, videoHeight: 640, play: async () => {}, pause: () => {} },
  canvas: { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toDataURL: () => `data:image/jpeg;base64,${'C'.repeat(400)}` },
  cleanup: () => { camCleanupCalled++; }
}), { mediaDevices: mockCamDevices });
check(() => assert.equal(camPass.status, 'pass'));
check(() => assert.equal(camConstraintsSeen.video.width.ideal, 480) && assert.equal(camConstraintsSeen.video.frameRate.ideal, 15));
check(() => assert.equal(camPass.jpegBytes, 300) && assert.ok(camTracksStopped >= 1) && assert.equal(camCleanupCalled, 1));

let camErrStopped = 0, camErrCleaned = 0;
const camFail = await runCameraBench(() => ({
  video: { readyState: 0, play: async () => {}, pause: () => {} },
  cleanup: () => { camErrCleaned++; }
}), {
  timeoutMs: 60,
  mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => { camErrStopped++; } }] }) }
});
check(() => assert.equal(camFail.status, 'fail') && assert.ok(camErrStopped >= 1, 'camera tracks always stopped on error/timeout') && assert.equal(camErrCleaned, 1));

// 22C. diag_commands.js: all 8 whitelist commands, /kb hit & skip reasons, /regex dual-channel, /raw cap & security rejection
const parsedProbe = parseDiagCommandLine('/probe model=deepseek-v4 temp=0.3 thinking=high depth0=1 max_tokens=48 text="你好 世界"');
check(() => assert.equal(parsedProbe.ok, true) && assert.equal(parsedProbe.command, '/probe'));
check(() => assert.equal(parsedProbe.kv.model, 'deepseek-v4') && assert.equal(parsedProbe.kv.text, '你好 世界') && assert.equal(parsedProbe.kv.depth0, '1'));

const helpRes = await executeDiagCommand('/help', { storage: diagStorage });
check(() => assert.equal(helpRes.ok, true) && assert.ok(helpRes.output.includes('/probe') && helpRes.output.includes('/raw')));

const unknownRes = await executeDiagCommand('/eval alert(1)', { storage: diagStorage });
check(() => assert.equal(unknownRes.ok, false) && assert.ok(unknownRes.output.includes('未知命令') && unknownRes.output.includes('/help')));

// /kb: test matched keywords, always budget truncation (>6), disabled, scope mismatch, unmatched keyword
const kbTestStorage = makeInspectableStorage({
  [KB_STORAGE_KEY]: JSON.stringify([
    ...Array.from({ length: 7 }, (_, i) => ({ id: `alw_${i}`, title: `常驻${i + 1}`, content: `核心设定${i + 1}`, activation: 'always', weight: 95 - i, scope: 'c_d1', enabled: true })),
    { id: 'kw_hit', title: '红茶偏好', content: '她最喜欢大吉岭红茶', keywords: ['红茶', '下午茶'], activation: 'keyword', weight: 80, scope: 'c_d1', enabled: true },
    { id: 'kw_off', title: '禁用项', content: '红茶', keywords: ['红茶'], activation: 'keyword', weight: 80, scope: 'c_d1', enabled: false },
    { id: 'kw_scope', title: '他人设定', content: '红茶', keywords: ['红茶'], activation: 'keyword', weight: 80, scope: 'other_char', enabled: true },
    { id: 'kw_miss', title: '星际飞船', content: '完全无关的宇宙战舰设定', keywords: ['曲率引擎'], activation: 'keyword', weight: 70, scope: 'global', enabled: true }
  ]),
  [MEM_STORAGE_KEY]: JSON.stringify([
    { id: 'mem_hit', title: '周五红茶约定', content: '约定周五一起喝红茶', keywords: ['红茶'], activation: 'keyword', weight: 85, scope: 'global', enabled: true }
  ])
});
const kbCmd = await executeDiagCommand('/kb 今天下午想喝红茶', { character: { id: 'c_d1', qibanId: 'q_d1', name: '恩雅' }, storage: kbTestStorage });
check(() => assert.equal(kbCmd.ok, true));
check(() => assert.ok(kbCmd.data.matched.some(m => m.title === '红茶偏好' && m.matchedKeywords.includes('红茶')), '/kb reports matched keywords'));
check(() => assert.ok(kbCmd.data.matched.some(m => m.kind === 'memory' && m.title === '周五红茶约定'), '/kb also dry-runs structured memory'));
check(() => assert.ok(kbCmd.data.skipped.some(s => s.title === '禁用项' && s.reason.includes('未启用')), '/kb reports disabled skip reason'));
check(() => assert.ok(kbCmd.data.skipped.some(s => s.title === '他人设定' && s.reason.includes('作用域不匹配')), '/kb reports scope mismatch reason'));
check(() => assert.ok(kbCmd.data.skipped.some(s => s.title === '星际飞船' && s.reason.includes('未命中关键词')), '/kb reports unmatched keyword reason'));
check(() => assert.ok(kbCmd.data.skipped.some(s => s.title === '常驻7' && s.reason.includes('预算截断')), '/kb reports always-budget truncation reason'));

// /regex: dual-channel comparison
const regexCmd = await executeDiagCommand('/regex <think>秘密思考</think>[状态：心情愉快] 晚安呀！', { storage: diagStorage });
check(() => assert.equal(regexCmd.ok, true));
check(() => assert.equal(regexCmd.data.display.hits.length, 1) && assert.ok(regexCmd.data.display.after.includes('[状态胶囊:心情愉快]')));
check(() => assert.equal(regexCmd.data.speech.hits.length, 1) && assert.equal(regexCmd.data.speech.after, '晚安呀！'));

// /storage command
const storageCmd = await executeDiagCommand('/storage', { storage: diagStorage, countMedia: async () => ({ available: true, count: 5, error: '' }) });
check(() => assert.equal(storageCmd.ok, true) && assert.ok(storageCmd.output.includes('Top 8') && storageCmd.output.includes('Vault保护')));

// /probe & /cache & /raw against mock LLM fetch (verifying non-persistence, cache bust mutation, max_tokens 256 cap & SSRF block)
const diagFetchBodies = [];
const diagMockFetch = async (_url, init) => {
  const b = JSON.parse(init.body);
  diagFetchBodies.push(b);
  const idx = diagFetchBodies.length;
  const hit = idx === 2 ? 120 : (idx === 3 ? 0 : 0);
  return {
    ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({
      choices: [{ message: { content: `OK-${idx}` } }],
      usage: { prompt_tokens: 150, completion_tokens: 12, prompt_cache_hit_tokens: hit }
    })
  };
};
const storeBeforeBench = diagStorage.getItem(STORAGE_KEY);
const cacheCmd = await executeDiagCommand('/cache rounds=3 mutate_last=1', { settings: { ...testChatSettings, stream: false }, fetchImpl: diagMockFetch, storage: diagStorage });
check(() => assert.equal(cacheCmd.ok, true) && assert.equal(cacheCmd.data.rounds.length, 3));
check(() => assert.equal(diagFetchBodies[0].messages[0].content, diagFetchBodies[1].messages[0].content, 'rounds 1 & 2 share identical KV-Cache system prefix'));
check(() => assert.notEqual(diagFetchBodies[1].messages[0].content, diagFetchBodies[2].messages[0].content, 'mutate_last=1 alters final round prefix for cache-bust comparison'));
check(() => assert.equal(cacheCmd.data.rounds[1].cacheRate, 80, 'round 2 cache hit rate computed accurately (120/150=80%)'));
check(() => assert.equal(diagStorage.getItem(STORAGE_KEY), storeBeforeBench, 'API bench never mutates fritia_next_chat_store'));

const probeCmd = await executeDiagCommand('/probe model=deepseek-pro temp=0.4 thinking=high depth0=0 max_tokens=32 text="ping"', { settings: { ...testChatSettings, stream: false }, fetchImpl: diagMockFetch, storage: diagStorage });
check(() => assert.equal(probeCmd.ok, true));
check(() => assert.equal(diagFetchBodies.at(-1).model, 'deepseek-pro') && assert.equal(diagFetchBodies.at(-1).temperature, 0.4) && assert.equal(diagFetchBodies.at(-1).max_tokens, 32) && assert.equal(diagFetchBodies.at(-1).reasoning_effort, 'high'));

const rawValid = await executeDiagCommand('/raw {"action":"chat","max_tokens":9999,"temperature":0.1,"messages":[{"role":"user","content":"ping"}],"extra_body":{"top_p":0.9}}', { settings: { ...testChatSettings, stream: false }, fetchImpl: diagMockFetch, storage: diagStorage });
check(() => assert.equal(rawValid.ok, true));
check(() => assert.equal(rawValid.data.maxTokens, 256, '/raw enforces hard max_tokens cap at 256'));
check(() => assert.equal(diagFetchBodies.at(-1).max_tokens, 256) && assert.equal(diagFetchBodies.at(-1).top_p, 0.9));

const rawBadJson = await executeDiagCommand('/raw {bad-json', { storage: diagStorage });
check(() => assert.equal(rawBadJson.ok, false) && assert.ok(rawBadJson.output.includes('JSON 语法无效')));

const rawSsrf = await executeDiagCommand('/raw {"action":"chat","url":"http://127.0.0.1:8080/admin"}', { storage: diagStorage });
check(() => assert.equal(rawSsrf.ok, false) && assert.ok(rawSsrf.output.includes('安全策略拒绝')));

const rawSecretExtra = await executeDiagCommand('/raw {"action":"chat","extra_body":{"apiKey":"sk-leak"}}', { storage: diagStorage });
check(() => assert.equal(rawSecretExtra.ok, false) && assert.ok(rawSecretExtra.output.includes('受限字段')));

// 22D. exportDiagnosticsFile: native beginFile/fileChunk/finishFile chunked channel (multi-chunk + zero plaintext secrets) & Web fallback
const nativeExportCalls = [];
let nativeBuf = [];
const mockNativeExport = {
  available: true,
  call: async (cmd, fields) => {
    nativeExportCalls.push({ cmd, fields });
    if (cmd === 'beginFile') { nativeBuf = []; return { id: 'exp_1', chunkBytes: 65536 }; }
    if (cmd === 'fileChunk') {
      const chunk = Buffer.from(fields.data, 'base64');
      nativeBuf.push(chunk);
      const written = nativeBuf.reduce((s, b) => s + b.length, 0);
      return { written };
    }
    if (cmd === 'finishFile') return { saved: true };
    return { cancelled: true };
  }
};
const bigDetail = 'diagnostics-line '.repeat(5000) + ' sk-secret-in-export-9999 qiban-vault:abcdef1234567890';
const expMd = await exportDiagnosticsFile('md', {
  env: { platform: 'iOS', apiKey: 'sk-export-env-secret' },
  settingsSummary: { model: 'deepseek-v4', password: 'export-password-secret' },
  suiteResults: [{ id: 's1', title: '测试', status: 'pass', summary: bigDetail }],
  commandHistory: [],
  logs: []
}, { native: mockNativeExport, now: new Date(2026, 11, 13, 14, 5, 9) });
const reassembledMd = Buffer.concat(nativeBuf).toString('utf-8');
check(() => assert.equal(expMd.method, 'native'));
check(() => assert.equal(expMd.name, 'qiban-diag-20261213-140509.md'));
check(() => assert.equal(nativeExportCalls[0].cmd, 'beginFile') && assert.equal(nativeExportCalls[0].fields.mime, 'text/markdown'));
check(() => assert.ok(nativeExportCalls.filter(c => c.cmd === 'fileChunk').length >= 2, 'large report split cleanly across multiple 64KB native fileChunks'));
check(() => assert.equal(nativeExportCalls.at(-1).cmd, 'finishFile'));
check(() => assert.ok(!reassembledMd.includes('sk-secret-in-export-9999') && !reassembledMd.includes('sk-export-env-secret') && !reassembledMd.includes('export-password-secret') && !reassembledMd.includes('qiban-vault:'), 'exported .md contains zero plaintext secrets'));

const expJson = await exportDiagnosticsFile('json', {
  env: { platform: 'Android' },
  settingsSummary: { model: 'deepseek-v4', apiKey: 'sk-json-secret-123' },
  suiteResults: [], commandHistory: [], logs: []
}, { native: mockNativeExport, now: new Date(2026, 11, 13, 14, 5, 10) });
const reassembledJson = Buffer.concat(nativeBuf).toString('utf-8');
check(() => assert.equal(expJson.name, 'qiban-diag-20261213-140510.json'));
check(() => assert.equal(JSON.parse(reassembledJson).schema, DIAG_SCHEMA));
check(() => assert.ok(!reassembledJson.includes('sk-json-secret-123'), 'exported .json contains zero plaintext secrets'));

let webDownloaded = null;
const expWeb = await exportDiagnosticsFile('md', { env: {}, settingsSummary: {}, suiteResults: [], commandHistory: [], logs: [] }, {
  native: { available: false },
  downloadBlob: info => { webDownloaded = info; },
  now: new Date(2026, 11, 13, 14, 5, 11)
});
check(() => assert.equal(expWeb.method, 'web') && assert.equal(webDownloaded.name, 'qiban-diag-20261213-140511.md'));

let copiedText = '';
const copyRes = await copyDiagnosticsText('Bearer sk-copy-secret-1234', { native: { available: false }, clipboard: { writeText: async t => { copiedText = t; } } });
check(() => assert.equal(copyRes.ok, true) && assert.ok(!copiedText.includes('sk-copy-secret-1234')));

// 22E. UI & architecture guardrails: entry only at bottom of Settings, 16px command input, ChatModuleServer.swift untouched
const diagUiSettingsSrc = await readFile(join(SHELL, 'js/ui_settings.js'), 'utf-8');
const diagPolishCssSrc = await readFile(join(SHELL, 'styles/polish.css'), 'utf-8');
check(() => assert.ok(indexHtml.includes('id="diag-modal"') && !indexHtml.includes('id="btn-diag"'), 'diagnostics modal mounted without cluttering chat top bar'));
check(() => assert.ok(diagUiSettingsSrc.includes('btn-set-diag') && diagUiSettingsSrc.lastIndexOf('btn-set-diag') > diagUiSettingsSrc.indexOf('btn-set-inspector'), 'diagnostics entry placed at bottom of Settings page'));
check(() => assert.ok(diagPolishCssSrc.includes('.diag-cmd-input') && diagPolishCssSrc.includes('font-size: 16px'), 'command input enforces 16px to prevent iOS focus zoom'));
check(() => assert.equal(formatDiagFilename('json', new Date(2026, 0, 2, 3, 4, 5)), 'qiban-diag-20260102-030405.json'));

// 22F. Telemetry hooks present in runtime logs after probes/commands (without writing to localStorage)
const postLogs = getDiagLogs();
check(() => assert.ok(postLogs.some(e => e.kind === 'probe'), 'requestLlmCompletion records probe telemetry'));
check(() => assert.ok(postLogs.some(e => e.kind === 'command'), 'executeDiagCommand records command telemetry'));
check(() => assert.ok(postLogs.some(e => e.kind === 'storage'), 'runStorageAudit records storage telemetry'));
check(() => assert.ok(postLogs.some(e => e.kind === 'bridge'), 'runBridgeAudit records bridge telemetry'));
check(() => assert.ok(postLogs.some(e => e.kind === 'tts'), 'runTtsBench records tts telemetry'));
check(() => assert.ok(postLogs.some(e => e.kind === 'camera'), 'runCameraBench records camera telemetry'));
clearDiagLogs();

// 23. Phase 4.7: Group video call real frame capture + non-persistent storage + 404 circuit breaker + native contracts
// 23A. captureVideoFrame scaling, inactive/unready guards, immediate canvas release & diag_logger telemetry
{
  clearDiagLogs();
  const inactiveVid = { readyState: 2, videoWidth: 1280, videoHeight: 720, srcObject: { active: false, getVideoTracks: () => [{ readyState: 'live', enabled: true }] } };
  const unreadyVid = { readyState: 1, videoWidth: 1280, videoHeight: 720, srcObject: { active: true, getVideoTracks: () => [{ readyState: 'live', enabled: true }] } };
  const endedVid = { readyState: 2, videoWidth: 1280, videoHeight: 720, srcObject: { active: true, getVideoTracks: () => [{ readyState: 'ended', enabled: true }] } };
  check(() => assert.equal(captureVideoFrame(inactiveVid), null, 'inactive stream returns null'));
  check(() => assert.equal(captureVideoFrame(unreadyVid), null, 'readyState < 2 returns null'));
  check(() => assert.equal(captureVideoFrame(endedVid), null, 'ended video track returns null'));

  const fakeFrameB64 = 'R'.repeat(4000); // ~3000 bytes
  let drawnW = 0, drawnH = 0, capturedMime = '', capturedQ = 0, canvasRef = null;
  const activeVid = {
    readyState: 4, videoWidth: 1920, videoHeight: 1080,
    srcObject: { active: true, getVideoTracks: () => [{ readyState: 'live', enabled: true }] }
  };
  const frameUrl = captureVideoFrame(activeVid, {
    maxLongEdge: 640, quality: 0.65,
    canvasFactory: (w, h) => {
      canvasRef = {
        width: w, height: h,
        getContext: () => ({ drawImage: (_v, _x, _y, dw, dh) => { drawnW = dw; drawnH = dh; } }),
        toDataURL: (mime, q) => { capturedMime = mime; capturedQ = q; return `data:image/jpeg;base64,${fakeFrameB64}`; }
      };
      return canvasRef;
    }
  });
  check(() => assert.equal(drawnW, 640) && assert.equal(drawnH, 360, 'scales 1920x1080 down to <= 640px long edge'));
  check(() => assert.equal(capturedMime, 'image/jpeg') && assert.equal(capturedQ, 0.65));
  check(() => assert.ok(typeof frameUrl === 'string' && frameUrl.startsWith('data:image/jpeg;base64,')));
  check(() => assert.equal(canvasRef.width, 0) && assert.equal(canvasRef.height, 0, 'temporary canvas immediately released'));
  const camLogs = getDiagLogs({ kind: 'camera' });
  check(() => assert.ok(camLogs.some(e => e.ok && e.reqBytes === 3000 && e.detail.includes('640×360')), 'frame capture latency & bytes logged to diag_logger'));

  // 23B. sendGroupCallTurn attaches ephemeral video frame ONLY to final user turn, keeps messages[0] static, never persists to storage
  const gcStorage = makeStorage();
  const gcChars = [
    { id: 'gc_c1', name: '恩雅', prompt: '温柔姐姐', scenario: '', examples: '' },
    { id: 'gc_c2', name: '芬妮', prompt: '活泼偶像', scenario: '', examples: '' }
  ];
  const gcConv = {
    id: 'group:vid47', type: 'group', title: '视频茶会', memberIds: ['gc_c1', 'gc_c2'],
    groupSettings: { maxParticipants: 4, autoBotChat: true, botChainLimit: 1, botAtMentionTriggersReply: false }
  };
  let gcStore = saveAppStore({
    version: 1, characters: gcChars, conversations: [gcConv], messages: { 'group:vid47': [] }, activeConversationId: 'group:vid47'
  }, gcStorage);
  saveGroupPoolConfig({ coordinationMode: 'serial', maxConcurrency: 1 }, gcStorage);
  resetRoundtableState();

  const vidCallSentBodies = [];
  const vidMockFetch = async (_url, init) => {
    vidCallSentBodies.push(JSON.parse(init.body));
    return {
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: '我看见你桌上的杯子啦！', targetId: 'player', intent: 'answer', emotion: 'happy', wantsFollowUp: false }) } }] })
    };
  };

  await startGroupCall({ store: gcStore, conversation: gcConv, mode: 'video', storage: gcStorage });
  toggleGroupCallOption('aiListenEachOther', false);
  let providerHits = 0;
  const fakeJpegUrl = `data:image/jpeg;base64,${'A'.repeat(2400)}`;
  setVideoFrameProvider(() => { providerHits++; return fakeJpegUrl; });

  gcStore = await sendGroupCallTurn({
    text: '@恩雅 看看我手里拿的是什么？',
    store: gcStore,
    onStore: s => { gcStore = s; },
    chatSettings: { ...testChatSettings, stream: false },
    fetchImpl: vidMockFetch,
    searchMemory: async () => '',
    storage: gcStorage
  });

  check(() => assert.equal(providerHits, 1, 'video call turn captures exactly 1 frame when cameraOn & visionEnabled'));
  check(() => assert.equal(vidCallSentBodies.length, 1));
  const turn1Msgs = vidCallSentBodies[0].messages;
  check(() => assert.ok(!turn1Msgs[0].content.includes('data:image') && !turn1Msgs[0].content.includes('实时摄像头静态画面帧'), 'messages[0] static prefix never receives dynamic video frame'));
  const turn1User = turn1Msgs.at(-1);
  check(() => assert.equal(turn1User.role, 'user') && assert.ok(Array.isArray(turn1User.content), 'final user message is multimodal array'));
  check(() => assert.ok(turn1User.content.some(p => p.type === 'image_url' && p.image_url?.url === fakeJpegUrl), 'ephemeral JPEG attached to final user message'));
  check(() => assert.ok(turn1User.content.some(p => p.type === 'text' && p.text.includes('实时摄像头静态画面帧')), 'dynamic call note attached to final user turn'));

  // Storage anti-bloat red line: ZERO base64 / data:image in fritia_next_chat_store or localStorage!
  const persistedRaw = gcStorage.getItem(STORAGE_KEY) || '';
  check(() => assert.ok(!persistedRaw.includes('data:image') && !persistedRaw.includes('AAAA'.repeat(20)), 'ephemeral video frame NEVER persisted into fritia_next_chat_store / localStorage'));
  const savedUserMsg = (loadAppStore(gcStorage).messages['group:vid47'] || []).find(m => m.role === 'user');
  check(() => assert.deepEqual(savedUserMsg?.attachments || [], [], 'persisted user message has zero image attachments'));
  check(() => assert.ok(savedUserMsg?.text.includes('[视频画面帧]'), 'persisted text keeps lightweight [视频画面帧] marker'));

  // Turn 2 with camera OFF (same speaker @恩雅): MUST NOT capture any frame and MUST keep messages[0] byte-identical!
  toggleGroupCallOption('cameraOn', false);
  gcStore = await sendGroupCallTurn({
    text: '@恩雅 现在我把镜头关掉啦',
    store: gcStore,
    onStore: s => { gcStore = s; },
    chatSettings: { ...testChatSettings, stream: false },
    fetchImpl: vidMockFetch,
    searchMemory: async () => '',
    storage: gcStorage
  });
  check(() => assert.equal(providerHits, 1, 'camera closed does NOT invoke captureVideoFrame'));
  const turn2Msgs = vidCallSentBodies[1].messages;
  check(() => assert.equal(turn1Msgs[0].content, turn2Msgs[0].content, 'toggling group video frame ON->OFF keeps messages[0] 100% byte-identical'));
  check(() => assert.equal(typeof turn2Msgs.at(-1).content, 'string', 'camera-off turn sends plain text without image_url'));

  // Turn 3: qiban-suspend / handleSuspend stops all registered camera tracks & ends call cleanly
  toggleGroupCallOption('cameraOn', true);
  let suspendStoppedTracks = 0;
  registerMediaStream({ getTracks: () => [{ stop: () => { suspendStoppedTracks++; } }, { stop: () => { suspendStoppedTracks++; } }] });
  handleSuspend();
  check(() => assert.equal(suspendStoppedTracks, 2, 'qiban-suspend stops all camera media tracks'));
  check(() => assert.equal(getGroupCallState().active, false) && assert.equal(getGroupCallState().cameraOn, false));
  endGroupCall();
}

// 23C. api/memory/search 404 circuit breaker & platform capability gating (Android zero-404 spin, iOS intact)
{
  const prevLoc = globalThis.location, prevFetch = globalThis.fetch, prevWin = globalThis.window;
  try {
    resetLocalMemoryCircuitBreaker();
    globalThis.window = {};
    globalThis.location = { protocol: 'https:', origin: 'https://chat.qiban.local' };
    let mem404Calls = 0;
    globalThis.fetch = async () => { mem404Calls++; return { ok: false, status: 404, json: async () => ({}) }; };
    for (let i = 0; i < 5; i++) {
      const r = await searchUnifiedMemory({ query: `测试第${i}轮`, personaId: 'qiban_enya', scope: 'private' });
      check(() => assert.equal(r, ''));
    }
    check(() => assert.equal(mem404Calls, 1, 'first HTTP 404 trips circuit breaker; 4 subsequent turns make 0 loopback requests'));
    check(() => assert.equal(isLocalMemoryRouteUnsupported('api/memory/search'), true));

    // Platform capability flag (e.g., Android QibanAndroid) prevents even the first 404 request
    resetLocalMemoryCircuitBreaker();
    let capBlockedCalls = 0;
    globalThis.fetch = async () => { capBlockedCalls++; return { ok: false, status: 404 }; };
    globalThis.window = { QibanAndroid: { call: async () => ({}) }, QibanNative: { available: true } };
    installSafeNativeHooks({});
    check(() => assert.equal(globalThis.window.QibanNative.supportsUnifiedMemory, false, 'Android container marks unified memory route unsupported'));
    const rAndroid = await searchUnifiedMemory({ query: '安卓免探测', personaId: 'qiban_enya' });
    check(() => assert.equal(rAndroid, '') && assert.equal(capBlockedCalls, 0, 'Android capability gate eliminates even the initial 404 request'));

    // iOS container (no QibanAndroid, 200 OK) continues normal per-turn unified memory search
    resetLocalMemoryCircuitBreaker();
    globalThis.window = { QibanNative: { available: true } };
    globalThis.location = { protocol: 'http:', origin: 'http://127.0.0.1:49157' };
    let iosCalls = 0;
    globalThis.fetch = async () => {
      iosCalls++;
      return { ok: true, status: 200, json: async () => ({ items: [{ content: 'iOS本机记忆命中' }], life_logs: [] }) };
    };
    const rIos1 = await searchUnifiedMemory({ query: '咖啡', personaId: 'qiban_enya' });
    const rIos2 = await searchUnifiedMemory({ query: '红茶', personaId: 'qiban_enya' });
    check(() => assert.equal(iosCalls, 2) && assert.ok(rIos1.includes('iOS本机记忆命中') && rIos2.includes('iOS本机记忆命中')));
  } finally {
    resetLocalMemoryCircuitBreaker();
    if (prevLoc === undefined) delete globalThis.location; else globalThis.location = prevLoc;
    globalThis.fetch = prevFetch;
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
  }
}

// 23D. Phase 4.7 native contracts: iOS VoiceCall SSE + KV-Cache + Android NetworkBroker Keep-Alive
{
  const voiceCallSrc = await readFile(join(ROOT, 'ios/Sources/VoiceCallManager.swift'), 'utf-8');
  const apiClientSrc = await readFile(join(ROOT, 'ios/Sources/APIClient.swift'), 'utf-8');
  const speechSrc = await readFile(join(ROOT, 'ios/Sources/CompanionSpeech.swift'), 'utf-8');
  const personaSrc = await readFile(join(ROOT, 'ios/Sources/Persona.swift'), 'utf-8');
  const networkBrokerSrc = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/NetworkBroker.java'), 'utf-8');

  check(() => assert.ok(apiClientSrc.includes('struct SSEStreamParser') && apiClientSrc.includes('static func streamReply') && apiClientSrc.includes('static func sliceCacheFriendlyHistory'), 'iOS APIClient implements SSE streaming + block-aligned history slicing'));
  check(() => assert.ok(!apiClientSrc.includes('turns[0]["content"]='), 'iOS APIClient.addingAuxiliary no longer mutates messages[0]'));
  check(() => assert.ok(personaSrc.includes('static func dynamicTurnContext') && !personaSrc.slice(personaSrc.indexOf('static func app(')).includes('\\(context.mood)'), 'iOS Persona.swift strips volatile mood from static system prompt'));
  check(() => assert.ok(voiceCallSrc.includes('struct VoiceCallStreamChunker') && voiceCallSrc.includes('APIClient.streamReply') && voiceCallSrc.includes('beginStreamingSpeak') && voiceCallSrc.includes('enqueueStreamingSentence') && voiceCallSrc.includes('finishStreamingSpeak'), 'iOS VoiceCallManager wires SSE stream chunker into CompanionSpeech streaming queue'));
  check(() => assert.ok(speechSrc.includes('func beginStreamingSpeak') && speechSrc.includes('func enqueueStreamingSentence') && speechSrc.includes('func finishStreamingSpeak'), 'iOS CompanionSpeech exposes streaming sentence queue API'));
  check(() => assert.ok(networkBrokerSrc.includes('if(!keepAlive)c.disconnect()') && !networkBrokerSrc.includes('finally{connections.remove(ticket,c);c.disconnect();}') && !networkBrokerSrc.includes('finally{connections.remove(id,c);c.disconnect();}'), 'Android NetworkBroker preserves HTTP/2 Keep-Alive connection pool on drained streams'));
  check(() => assert.ok(networkBrokerSrc.includes('setInstanceFollowRedirects(false)') && networkBrokerSrc.includes('isBlockedHost('), 'Android NetworkBroker retains 3xx disable & SSRF protections'));
}

// 24. Phase 5.5A: Engine slimming re-exports, soul_store, elastic state_card, rollback, KV-Cache proof, time awareness & parallel thread toggle
{
  // 24A. chat_engine.js slimming re-exports zero regression
  check(() => assert.equal(formatUserContentForModel, directFormatUserContentForModel, 'chat_engine re-exports formatUserContentForModel'));
  check(() => assert.equal(buildSystemPrompt, directBuildSystemPrompt, 'chat_engine re-exports buildSystemPrompt'));
  check(() => assert.equal(buildContinueContext, directBuildContinueContext, 'chat_engine re-exports buildContinueContext'));
  check(() => assert.equal(continuePrivateMessageReply, directContinuePrivateMessageReply, 'chat_engine re-exports continuePrivateMessageReply'));

  // 24B. soul_store keys, scope single source of truth, prefs, vault skeleton & footprint
  check(() => assert.equal(SOUL_PREFS_KEY, 'fritia_qiban_soul_prefs_v1'));
  check(() => assert.equal(SOUL_VAULT_KEY, 'fritia_qiban_memory_vault_v1'));
  check(() => assert.deepEqual([...SOUL_SYNC_KEYS], [SOUL_PREFS_KEY, SOUL_VAULT_KEY]));
  check(() => assert.ok(SOUL_SYNC_KEYS.every(k => k.length <= 200)));
  check(() => assert.equal(personaIdOf({ id: 'c1', qibanId: 'qb_enya' }), 'qb_enya'));
  check(() => assert.equal(personaIdOf({ id: 'c1' }), 'c1'));
  check(() => assert.equal(personaIdOf(null), ''));

  const compConv = { id: 'private:c55', type: 'private', mode: 'companion', memberIds: ['c55'] };
  const parConv = { ...compConv, qibanMemoryMode: 'parallel' };
  const offConv = { id: 'private:c55_off', type: 'private', mode: 'assistant', memberIds: ['c55'], qibanMemoryMode: 'parallel' };
  const grpConv = { id: 'group:g55', type: 'group', mode: 'companion', memberIds: ['c55'], qibanMemoryMode: 'parallel' };
  check(() => assert.equal(isSoulConversation(compConv), true));
  check(() => assert.equal(isSoulConversation(offConv), false, 'office mode excluded from soul scope'));
  check(() => assert.equal(isSoulConversation(grpConv), false, 'group chat excluded from soul scope'));
  check(() => assert.equal(isParallelThread(compConv), false));
  check(() => assert.equal(isParallelThread(parConv), true));
  check(() => assert.equal(isParallelThread(offConv), false));
  check(() => assert.equal(isParallelThread(grpConv), false));

  const soulMem = makeStorage();
  const defPrefs = loadSoulPrefs(soulMem);
  check(() => assert.deepEqual(defPrefs, DEFAULT_SOUL_PREFS));
  const savedPrefs = saveSoulPrefs({ stateCardMode: 'detailed', customStateFields: ['好感度', '体力', '好感度', '超长字段名称超过十二个字符会被丢弃'] }, soulMem);
  check(() => assert.equal(savedPrefs.stateCardMode, 'detailed'));
  check(() => assert.deepEqual(savedPrefs.customStateFields, ['好感度', '体力']));
  check(() => assert.equal(loadSoulPrefs(soulMem).stateCardMode, 'detailed'));

  const savedVault = saveSoulVault({ personas: { qb_enya: { memories: [{ id: 'm1', fact: '喜欢红茶' }], apiKey: 'LEAK', token: 'LEAK' } } }, soulMem);
  check(() => assert.equal(savedVault.v, 1));
  check(() => assert.equal('apiKey' in savedVault.personas.qb_enya, false, 'vault strips secret keys'));
  check(() => assert.equal(loadSoulVault(soulMem).personas.qb_enya.memories[0].fact, '喜欢红茶'));
  const fp = estimateSoulFootprint(soulMem);
  check(() => assert.ok(fp.prefsBytes > 0 && fp.vaultBytes > 0 && fp.totalBytes === fp.prefsBytes + fp.vaultBytes));

  // 24C. splitStateBlock (compact/detailed/unclosed/full-width/code-fence/mid-body/legacy panel) & maskStreamingState
  check(() => assert.deepEqual([...DEFAULT_STATE_FIELDS], ['场景', '穿着', '身体', '心境']));
  check(() => assert.deepEqual(getCompactFields({ customStateFields: ['手持物', '场景'] }), ['场景', '穿着', '身体', '心境', '手持物']));
  check(() => assert.equal(buildStateProtocol({ stateCard: false }), ''));
  check(() => assert.ok(buildStateProtocol({ stateCard: true, stateCardMode: 'compact' }).includes('<state>')));
  check(() => assert.ok(buildStateProtocol({ stateCard: true, stateCardMode: 'detailed' }).includes('最多 16 项')));

  const compactRes = splitStateBlock('嗯，喝口热茶吧。\n<state>\n场景：书房窗边\n穿着: 白色针织衫\n心境: 同上\n未知字段: 不应通过\n</state>', { stateCardMode: 'compact' });
  check(() => assert.equal(compactRes.matched, true));
  check(() => assert.equal(compactRes.text, '嗯，喝口热茶吧。'));
  check(() => assert.deepEqual(compactRes.patch, { 场景: '书房窗边', 穿着: '白色针织衫' }, 'compact filters non-whitelisted keys & no-change values'));

  const customCompactRes = splitStateBlock('递给你一把伞。\n<state>\n手持物：透明雨伞\n</state>', { stateCardMode: 'compact', customStateFields: ['手持物'] });
  check(() => assert.deepEqual(customCompactRes.patch, { 手持物: '透明雨伞' }));

  const detailedFields = Array.from({ length: 18 }, (_, i) => `属性${i + 1}: 数值${i + 1}`).join('\n');
  const detailedRes = splitStateBlock(`战斗结束，她轻轻喘气。\n\`\`\`xml\n<state>\n${detailedFields}\n</state>\n\`\`\``, { stateCardMode: 'detailed' });
  check(() => assert.equal(detailedRes.matched, true));
  check(() => assert.equal(detailedRes.text, '战斗结束，她轻轻喘气。'));
  check(() => assert.equal(Object.keys(detailedRes.patch).length, 16, 'detailed mode accepts arbitrary fields capped at 16'));
  check(() => assert.equal(detailedRes.patch['属性1'], '数值1') && assert.equal(detailedRes.patch['属性16'], '数值16'));

  const unclosedRes = splitStateBlock('夜风有点凉。\n<state>\n场景：露台\n心境：平静', { stateCardMode: 'compact' });
  check(() => assert.equal(unclosedRes.matched, true));
  check(() => assert.equal(unclosedRes.text, '夜风有点凉。'));
  check(() => assert.deepEqual(unclosedRes.patch, { 场景: '露台', 心境: '平静' }, 'unclosed trailing <state> parsed and stripped'));

  const midBody = '她指着笔记说：\n<state>\n场景: 示例房间\n</state>\n这就是我昨天记下来的格式，我们继续聊吧。';
  const midRes = splitStateBlock(midBody, { stateCardMode: 'compact' });
  check(() => assert.equal(midRes.matched, false) && assert.equal(midRes.text, midBody) && assert.equal(midRes.patch, null, 'mid-body <state> never stripped'));

  const legacyPanelRes = splitStateBlock('她把围巾绕在你脖子上。\n\n【当前状态面板】\n场景：车站月台\n心境：舍不得\n好感度：92', { stateCardMode: 'detailed' });
  check(() => assert.equal(legacyPanelRes.matched, true));
  check(() => assert.equal(legacyPanelRes.text, '她把围巾绕在你脖子上。'));
  check(() => assert.deepEqual(legacyPanelRes.patch, { 场景: '车站月台', 心境: '舍不得', 好感度: '92' }));

  const legacyBareRes = splitStateBlock('我先坐一会儿。\n场景：客厅沙发\n穿着：居家卫衣', { stateCardMode: 'compact' });
  check(() => assert.equal(legacyBareRes.matched, true) && assert.equal(legacyBareRes.text, '我先坐一会儿。') && assert.deepEqual(legacyBareRes.patch, { 场景: '客厅沙发', 穿着: '居家卫衣' }));

  const normalDialogue = '恩雅：“晚上好。”\n你：“晚上好！”';
  check(() => assert.equal(splitStateBlock(normalDialogue, { stateCardMode: 'detailed' }).matched, false, 'normal dialogue lines not falsely stripped'));

  check(() => assert.equal(maskStreamingState('晚安。\n<sta'), '晚安。'));
  check(() => assert.equal(maskStreamingState('晚安。<stat'), '晚安。'));
  check(() => assert.equal(maskStreamingState('晚安。\n<'), '晚安。'));
  check(() => assert.equal(maskStreamingState('晚安。\n```xml\n<state>\n场景: 卧室'), '晚安。'));
  check(() => assert.equal(maskStreamingState('如果 x < y 且 y > 0'), '如果 x < y 且 y > 0'));
  check(() => assert.equal(maskStreamingState(midBody), midBody, 'maskStreamingState preserves mid-body <state>'));

  // 24D. deriveStateCard & rebaseStateCard: swipe sync, delete rollback, non-locking inline edit, >30 auto-fold
  const cDerive = { id: 'private:c_der', type: 'private', mode: 'companion', memberIds: ['c_der'] };
  const charDer = { id: 'c_der', name: '恩雅', prompt: '温柔细腻的伙伴。' };
  let derStore = {
    version: 1,
    characters: [charDer],
    conversations: [cDerive],
    messages: {
      'private:c_der': [
        { id: 'u1', role: 'user', text: '去咖啡馆吧', createdAt: 1000, status: 'sent', meta: {} },
        {
          id: 'a1', role: 'assistant', text: '好呀，靠窗坐吧。', createdAt: 2000, status: 'sent',
          meta: {
            qibanStatePatch: { 场景: '咖啡馆窗边', 穿着: '米色毛衣', 心境: '放松' },
            swipes: [{ text: '好呀，靠窗坐吧。', reasoning: '', model: 'm1', createdAt: 2000, statePatch: { 场景: '咖啡馆窗边', 穿着: '米色毛衣', 心境: '放松' } }],
            swipeIndex: 0
          }
        }
      ]
    },
    activeConversationId: 'private:c_der'
  };
  check(() => assert.deepEqual(deriveStateCard(cDerive, derStore.messages['private:c_der']), { 场景: '咖啡馆窗边', 穿着: '米色毛衣', 心境: '放松' }));

  // Swipe regenerate & switch联动
  const pReg = prepareRegenerateSwipe(derStore, 'private:c_der', 'a1', charDer);
  derStore = commitRegenerateSwipe(pReg.nextStore, 'private:c_der', pReg.typingId, {
    text: '去书店二楼吧。', model: 'm1', statePatch: { 场景: '旧书店二楼', 心境: '好奇' }
  });
  check(() => assert.deepEqual(patchOf(derStore.messages['private:c_der'][1]), { 场景: '旧书店二楼', 心境: '好奇' }));
  check(() => assert.deepEqual(deriveStateCard(cDerive, derStore.messages['private:c_der']), { 场景: '旧书店二楼', 心境: '好奇' }));
  derStore = switchMessageSwipe(derStore, 'private:c_der', 'a1', 0);
  check(() => assert.deepEqual(deriveStateCard(cDerive, derStore.messages['private:c_der']), { 场景: '咖啡馆窗边', 穿着: '米色毛衣', 心境: '放松' }, 'switching swipe rolls state card back to swipe 0'));

  // Add second turn & test delete rollback
  derStore = appendMessage(derStore, 'private:c_der', { id: 'u2', role: 'user', text: '外面下雨了', createdAt: 3000, status: 'sent', meta: {} });
  derStore = appendMessage(derStore, 'private:c_der', {
    id: 'a2', role: 'assistant', text: '那我们撑伞回去吧。', createdAt: 4000, status: 'sent',
    meta: { qibanStatePatch: { 场景: '雨中街道', 心境: '依恋' }, swipes: [{ text: '那我们撑伞回去吧。', reasoning: '', model: 'm1', createdAt: 4000, statePatch: { 场景: '雨中街道', 心境: '依恋' } }], swipeIndex: 0 }
  });
  check(() => assert.deepEqual(deriveStateCard(cDerive, derStore.messages['private:c_der']), { 场景: '雨中街道', 穿着: '米色毛衣', 心境: '依恋' }));
  const afterDel = deleteMessage(derStore, 'private:c_der', 'a2');
  check(() => assert.deepEqual(deriveStateCard(cDerive, afterDel.messages['private:c_der']), { 场景: '咖啡馆窗边', 穿着: '米色毛衣', 心境: '放松' }, 'deleting last assistant message auto-rolls back state card'));

  // Inline edit rebase: folds base, advances baseMsgId, NEVER permanently locks field!
  const editedCard = rebaseStateCard(cDerive, derStore.messages['private:c_der'], { 穿着: '深蓝风衣', 心境: '' });
  check(() => assert.equal(editedCard.baseMsgId, 'a2'));
  check(() => assert.deepEqual(editedCard.base, { 场景: '雨中街道', 穿着: '深蓝风衣' }, 'inline edit updates value & empty deletes field'));
  const withNextAi = [...derStore.messages['private:c_der'], {
    id: 'a3', role: 'assistant', text: '风衣下摆有点湿了。', createdAt: 5000, status: 'sent',
    meta: { qibanStatePatch: { 穿着: '微湿的深蓝风衣', 心境: '安心' } }
  }];
  check(() => assert.deepEqual(deriveStateCard(cDerive, withNextAi), { 场景: '雨中街道', 穿着: '微湿的深蓝风衣', 心境: '安心' }, 'rebased field is NOT permanently locked — AI naturally continues from user-corrected state'));
  check(() => assert.deepEqual(deriveStateCard(cDerive, derStore.messages['private:c_der']), { 场景: '雨中街道', 穿着: '深蓝风衣' }, 'deleting a3 rolls back cleanly to user-edited baseline'));

  // >30 accumulated patches auto-rebase
  const cAuto = { id: 'private:c_auto', type: 'private', mode: 'companion', memberIds: ['c_der'] };
  const manyMsgs = Array.from({ length: AUTO_REBASE_THRESHOLD + 3 }, (_, i) => ({
    id: `auto_a_${i + 1}`, role: 'assistant', text: `第${i + 1}轮`, createdAt: 10_000 + i * 1000, status: 'sent',
    meta: { qibanStatePatch: { 心境: `心境_${i + 1}`, ...(i === 0 ? { 场景: '初始客厅' } : {}) } }
  }));
  const folded = deriveStateCard(cAuto, manyMsgs);
  check(() => assert.deepEqual(folded, { 场景: '初始客厅', 心境: `心境_${AUTO_REBASE_THRESHOLD + 3}` }));
  check(() => assert.equal(cAuto.qibanStateCard?.baseMsgId, `auto_a_${AUTO_REBASE_THRESHOLD + 3}`, '>30 patches automatically rebase qibanStateCard'));

  // 24E. KV-Cache ironclad proof: messages[0] byte-identical across state card & time changes; dynamic tail carries changes
  const kv55Storage = makeStorage();
  const kvConv1 = { id: 'private:c_kv55', type: 'private', mode: 'companion', memberIds: ['c_der'], qibanStateCard: { base: { 场景: '宿舍', 心境: '慵懒' }, baseMsgId: 'a1', updatedAt: 1000 } };
  const kvConv2 = { id: 'private:c_kv55', type: 'private', mode: 'companion', memberIds: ['c_der'], qibanStateCard: { base: { 场景: '海边咖啡馆', 穿着: '亚麻衬衣', 心境: '明朗' }, baseMsgId: 'a2', updatedAt: 2000 } };
  const kvHist = [{ id: 'a1', role: 'assistant', text: '早安', createdAt: new Date(2026, 11, 13, 7, 0).getTime(), status: 'sent', meta: {} }];
  const kvTurn1 = await buildPrivateMessages({
    conversation: kvConv1, character: charDer, history: kvHist, userText: '早上好',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null,
    storage: kv55Storage, date: new Date(2026, 11, 13, 9, 0)
  });
  const kvTurn2 = await buildPrivateMessages({
    conversation: kvConv2, character: charDer, history: kvHist, userText: '下午喝点什么',
    searchMemory: null, kbBuilder: null, stickerPromptBuilder: null, galContextBuilder: null, galDynamicBuilder: null,
    storage: kv55Storage, date: new Date(2026, 11, 13, 14, 30)
  });
  check(() => assert.equal(kvTurn1[0].content, kvTurn2[0].content, 'KV-Cache ironclad: messages[0] is byte-identical across state card & time transitions'));
  check(() => assert.ok(kvTurn1[0].content.includes('<state>'), 'companion static prefix includes state protocol'));
  check(() => assert.ok(!kvTurn1[0].content.includes('宿舍') && !kvTurn2[0].content.includes('海边咖啡馆') && !kvTurn1[0].content.includes('现实时间'), 'messages[0] contains zero dynamic state values or timestamps'));
  check(() => assert.ok(kvTurn1.at(-1).content.includes('【现实时间感知】') && kvTurn1.at(-1).content.includes('场景: 宿舍')));
  check(() => assert.ok(kvTurn2.at(-1).content.includes('下午 14:30') && kvTurn2.at(-1).content.includes('场景: 海边咖啡馆') && kvTurn2.at(-1).content.includes('穿着: 亚麻衬衣')));
  check(() => assert.ok(formatStateTail(kvConv2.qibanStateCard).startsWith('【当前状态卡（权威记录，用户可能已手动校正，请自然延续；有变化时按协议在末尾输出<state>）】')));

  // 24F. buildTimeContext period/gap boundaries + assistant mode full skip (no protocol/time/card, no <state> strip)
  const tCases = [[2, '深夜'], [6, '清晨'], [9, '上午'], [12, '中午'], [15, '下午'], [18, '傍晚'], [21, '夜晚'], [23, '深夜']];
  for (const [hr, label] of tCases) {
    const out = buildTimeContext({ conversation: compConv, messages: [], date: new Date(2026, 11, 13, hr, 15) });
    check(() => assert.ok(out.includes(label) && !out.includes('距上次互动已过'), `hour ${hr} maps to ${label} and omits gap without history`));
  }
  const baseT = new Date(2026, 11, 13, 14, 0);
  const gap29 = buildTimeContext({ conversation: compConv, messages: [{ role: 'user', status: 'sent', createdAt: baseT.getTime() - 29 * 60_000 }], date: baseT });
  const gap30 = buildTimeContext({ conversation: compConv, messages: [{ role: 'user', status: 'sent', createdAt: baseT.getTime() - 30 * 60_000 }], date: baseT });
  const gap2h = buildTimeContext({ conversation: compConv, messages: [{ role: 'assistant', status: 'sent', createdAt: baseT.getTime() - 150 * 60_000 }], date: baseT });
  const gap3d = buildTimeContext({ conversation: compConv, messages: [{ role: 'assistant', status: 'sent', createdAt: baseT.getTime() - 3 * 24 * 3600_000 }], date: baseT });
  const galDedup = buildTimeContext({ conversation: compConv, messages: [], date: baseT, galHasTimeHint: true });
  check(() => assert.ok(!gap29.includes('距上次互动已过'), '<30 min omits gap line'));
  check(() => assert.ok(gap30.includes('约 30 分钟'), '30 min includes gap line'));
  check(() => assert.ok(gap2h.includes('约 2 小时 30 分钟')));
  check(() => assert.ok(gap3d.includes('约 3 天')));
  check(() => assert.ok(!galDedup.includes('下午') && galDedup.includes('14:00'), 'galHasTimeHint avoids duplicate period'));
  check(() => assert.equal(buildTimeContext({ conversation: offConv, messages: [], date: baseT }), '', 'office mode returns empty time context'));
  check(() => assert.equal(buildTimeContext({ conversation: grpConv, messages: [], date: baseT }), '', 'group mode returns empty time context'));

  // End-to-end completePrivateMessageReply + continuePrivateMessageReply: companion strips & stores patch; assistant skips completely
  const e2eStorage = makeStorage();
  const e2eChar = { id: 'c_e2e55', name: '恩雅', prompt: '温柔伙伴' };
  const e2eComp = { id: 'private:c_e2e55', type: 'private', title: '恩雅', memberIds: ['c_e2e55'], mode: 'companion', createdAt: 1, updatedAt: 1 };
  const e2eOff = { id: 'private:c_e2e55_off', type: 'private', title: '恩雅办公', memberIds: ['c_e2e55'], mode: 'assistant', createdAt: 1, updatedAt: 1 };
  let e2eStore = saveAppStore({
    version: 1,
    characters: [e2eChar],
    conversations: [e2eComp, e2eOff],
    messages: {
      'private:c_e2e55': [{ id: 'u55_1', role: 'user', text: '我们去露台吹风吧', createdAt: 100, status: 'sent', meta: {} }],
      'private:c_e2e55_off': [{ id: 'u55_off', role: 'user', text: '写一段 XML 状态示例', createdAt: 100, status: 'sent', meta: {} }]
    },
    activeConversationId: 'private:c_e2e55'
  }, e2eStorage);
  const compFinal = await completePrivateMessageReply({
    store: e2eStore, conversation: e2eComp, character: e2eChar,
    userMessage: e2eStore.messages['private:c_e2e55'][0], text: '我们去露台吹风吧',
    chatSettings: { ...testChatSettings, stream: false }, storage: e2eStorage,
    fetchImpl: async () => ({
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: '好呀，今晚的风很舒服。\n<state>\n场景: 屋顶露台\n心境: 惬意\n</state>' } }] })
    })
  });
  check(() => assert.equal(compFinal, '好呀，今晚的风很舒服。', 'companion reply strips <state> from body'));
  e2eStore = loadAppStore(e2eStorage);
  const savedCompMsg = e2eStore.messages['private:c_e2e55'].at(-1);
  check(() => assert.deepEqual(savedCompMsg.meta.qibanStatePatch, { 场景: '屋顶露台', 心境: '惬意' }));
  check(() => assert.deepEqual(savedCompMsg.meta.swipes[0].statePatch, { 场景: '屋顶露台', 心境: '惬意' }));

  const contFinal = await continuePrivateMessageReply({
    store: e2eStore, conversation: e2eComp, character: e2eChar, messageId: savedCompMsg.id,
    chatSettings: { ...testChatSettings, stream: false }, storage: e2eStorage,
    fetchImpl: async () => ({
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: '远处还有星星。\n<state>\n穿着: 披着针织披肩\n</state>' } }] })
    })
  });
  check(() => assert.equal(contFinal, '好呀，今晚的风很舒服。远处还有星星。', 'continuation strips <state> cleanly'));
  const afterContMsg = loadAppStore(e2eStorage).messages['private:c_e2e55'].at(-1);
  check(() => assert.deepEqual(afterContMsg.meta.qibanStatePatch, { 场景: '屋顶露台', 心境: '惬意', 穿着: '披着针织披肩' }));
  check(() => assert.deepEqual(afterContMsg.meta.swipes[0].statePatch, { 场景: '屋顶露台', 心境: '惬意', 穿着: '披着针织披肩' }));

  const offMsgs = await buildPrivateMessages({
    conversation: e2eOff, character: e2eChar, history: [], userText: '写一段 XML 状态示例',
    storage: e2eStorage, date: baseT
  });
  check(() => assert.ok(!offMsgs[0].content.includes('<state>') && !offMsgs[0].content.includes('状态卡协议'), 'assistant system skips state protocol'));
  check(() => assert.equal(offMsgs.at(-1).content, '写一段 XML 状态示例', 'assistant user tail skips time & state card'));
  const offRawXml = '示例输出如下：\n<state>\n场景: 办公室\n</state>';
  const offFinal = await completePrivateMessageReply({
    store: loadAppStore(e2eStorage), conversation: e2eOff, character: e2eChar,
    userMessage: e2eStore.messages['private:c_e2e55_off'][0], text: '写一段 XML 状态示例',
    chatSettings: { ...testChatSettings, stream: false }, storage: e2eStorage,
    fetchImpl: async () => ({
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: offRawXml } }] })
    })
  });
  check(() => assert.equal(offFinal, offRawXml, 'assistant mode NEVER strips <state> from technical replies'));
  check(() => assert.equal(loadAppStore(e2eStorage).messages['private:c_e2e55_off'].at(-1).meta.qibanStatePatch, undefined));

  // 24G. Main / Parallel thread normalization & idempotency + UI/HTML/CSS static guardrails
  const normMain = normalizeConversationSoulFields({
    id: 'private:t1', type: 'private', mode: 'companion', qibanMemoryMode: 'main',
    qibanStateCard: { base: { 场景: 'x'.repeat(220) }, baseMsgId: 'm1', updatedAt: 10 },
    qibanStateCardEnabled: true, qibanMemEpoch: 3.9, qibanRolloutUpToId: 'r_9',
    qibanThreadNotes: Array.from({ length: 15 }, (_, i) => `笔记${i}_${'y'.repeat(180)}`)
  });
  check(() => assert.equal('qibanMemoryMode' in normMain, false, 'main thread omits qibanMemoryMode'));
  check(() => assert.equal(normMain.qibanStateCard.base['场景'].length, 160));
  check(() => assert.equal(normMain.qibanStateCardEnabled, true));
  check(() => assert.equal(normMain.qibanMemEpoch, 3));
  check(() => assert.equal(normMain.qibanRolloutUpToId, 'r_9'));
  check(() => assert.equal(normMain.qibanThreadNotes.length, 12) && assert.equal(normMain.qibanThreadNotes[0].length, 160));
  check(() => assert.deepEqual(normalizeConversationSoulFields(normMain), normMain, 'normalization is idempotent'));

  const normPar = normalizeConversationSoulFields({ ...normMain, qibanMemoryMode: 'parallel' });
  check(() => assert.equal(normPar.qibanMemoryMode, 'parallel') && assert.equal(isParallelThread(normPar), true));
  check(() => assert.deepEqual(normalizeConversationSoulFields(normPar), normPar, 'parallel normalization is idempotent'));
  check(() => assert.equal(isStateCardEnabled({ ...normMain, qibanStateCardEnabled: false }, { stateCard: true }), false));
  check(() => assert.equal(isStateCardEnabled({ ...normMain, qibanStateCardEnabled: true }, { stateCard: false }), true));

  const indexHtml55 = await readFile(join(SHELL, 'index.html'), 'utf-8');
  const uiStateCardSrc = await readFile(join(SHELL, 'js', 'ui_state_card.js'), 'utf-8');
  const soulCssSrc = await readFile(join(SHELL, 'css', 'companion_soul.css'), 'utf-8');
  check(() => assert.ok(indexHtml55.includes('<head>') && indexHtml55.includes('css/companion_soul.css'), 'index.html retains literal <head> and loads companion_soul.css'));
  check(() => assert.ok(!uiStateCardSrc.includes('.innerHTML') && !uiStateCardSrc.includes('localStorage.') && !/\bfetch\s*\(/.test(uiStateCardSrc), 'ui_state_card.js uses zero innerHTML/localStorage/fetch'));
  check(() => assert.ok(soulCssSrc.includes('font-size: 16px') && !soulCssSrc.includes('!important'), 'companion_soul.css enforces 16px inputs and zero !important'));
}

// 25. Phase 5.5B: Transparent emotional impression archive, tombstones, KV-Cache memory epoch freeze, append-only rollouts & sync
{
  // 25A. normalizeItem optional fields (why / facet / expiresAt / originConvId), byte-exact legacy compatibility, concern TTL & expiry filtering
  const legacyRaw = {
    id: 'mem_old_1', title: '手冲习惯', category: 'preference', content: '早上只喝耶加雪菲浅烘手冲',
    keywords: ['咖啡', '手冲'], weight: 80, activation: 'keyword', scope: 'qb_enya',
    promptMapping: '照顾用户的喜好、习惯与雷区', enabled: true, source: 'manual',
    createdAt: 1700000000000, updatedAt: 1700000001000
  };
  const legacyNorm = normalizeItem(legacyRaw, 'memory');
  check(() => assert.equal(JSON.stringify(legacyNorm), JSON.stringify(legacyRaw), 'legacy memory item serializes byte-for-byte identically with zero extra fields'));
  check(() => assert.equal('why' in legacyNorm || 'facet' in legacyNorm || 'expiresAt' in legacyNorm || 'originConvId' in legacyNorm, false));

  const richItem = normalizeItem({
    id: 'mem_rich_1', title: '禁止直呼外号', category: 'preference', content: '工作场合不要叫他阿瓜',
    why: '被同事听见会很尴尬'.repeat(30), facet: 'taboo', originConvId: 'private:c_55b',
    weight: 92, scope: 'qb_enya', source: 'ai-chat', createdAt: 1700000000000, updatedAt: 1700000000000
  }, 'memory');
  check(() => assert.equal(richItem.facet, 'taboo'));
  check(() => assert.equal(richItem.why.length, 160, 'why clamped at 160 chars'));
  check(() => assert.equal(richItem.originConvId, 'private:c_55b'));
  check(() => assert.equal('expiresAt' in richItem, false, 'non-concern item omits expiresAt unless explicit'));

  const tBeforeConcern = Date.now();
  const concernItem = normalizeItem({ id: 'mem_con_1', title: '下周体检', category: 'daily', content: '下周三空腹抽血体检', facet: 'concern', scope: 'qb_enya' }, 'memory');
  check(() => assert.equal(concernItem.facet, 'concern'));
  check(() => assert.ok(Number.isInteger(concernItem.expiresAt) && concernItem.expiresAt >= tBeforeConcern + 20 * 86400e3 && concernItem.expiresAt <= Date.now() + 22 * 86400e3, 'concern defaults to +21 days'));

  const expiredConcern = normalizeItem({ id: 'mem_exp_1', title: '过期心事', category: 'daily', content: '上个月感冒发烧', facet: 'concern', expiresAt: 1000, activation: 'always', weight: 95, scope: 'qb_enya' }, 'memory');
  const activeConcern = normalizeItem({ id: 'mem_act_1', title: '进行中心事', category: 'daily', content: '准备考研复试', facet: 'concern', expiresAt: Date.now() + 86400e3, activation: 'always', weight: 90, scope: 'qb_enya' }, 'memory');
  const pickedActive = selectActiveItems([expiredConcern, activeConcern], { qibanId: 'qb_enya', now: Date.now() });
  check(() => assert.equal(pickedActive.length, 1) && assert.equal(pickedActive[0].id, 'mem_act_1', 'expired concern automatically skipped by selectActiveItems'));

  const mergedWithWhy = mergeOrganizedItems(
    [normalizeItem({ id: 'm_m1', title: '喝茶', category: 'preference', content: '喜欢大吉岭红茶', scope: 'qb_enya' }, 'memory')],
    [{ title: '喝茶', category: 'preference', content: '喜欢大吉岭红茶配司康', why: '雨天一起喝过觉得很安心', facet: 'habit', scope: 'qb_enya' }],
    'memory'
  );
  check(() => assert.equal(mergedWithWhy.items[0].why, '雨天一起喝过觉得很安心') && assert.equal(mergedWithWhy.items[0].facet, 'habit', 'mergeOrganizedItems preserves why & facet'));

  // facetOf legacy category fallback mapping
  check(() => assert.equal(facetOf({ category: 'preference' }), 'habit'));
  check(() => assert.equal(facetOf({ category: 'core' }), 'habit'));
  check(() => assert.equal(facetOf({ category: 'intimate' }), 'habit'));
  check(() => assert.equal(facetOf({ category: 'experience' }), 'bond'));
  check(() => assert.equal(facetOf({ category: 'promise' }), 'bond'));
  check(() => assert.equal(facetOf({ category: 'emotion' }), 'bond'));
  check(() => assert.equal(facetOf({ category: 'daily' }), 'concern'));
  check(() => assert.equal(facetOf({ facet: 'taboo', category: 'daily' }), 'taboo', 'explicit facet overrides category mapping'));

  // user-edit locking & tombstone recording on manual delete (FIFO capped at 120)
  const memSvcStorage = makeStorage();
  upsertStructuredItem('memory', { id: 'm_lock1', title: '晚安习惯', content: '睡前听白噪音', facet: 'habit', scope: 'qb_enya', source: 'ai-chat' }, memSvcStorage);
  check(() => assert.equal(isLockedMemory(loadStructuredItems('memory', memSvcStorage)[0]), false, 'ai-chat item is unlocked'));
  upsertStructuredItem('memory', { id: 'm_lock1', content: '睡前听雨声白噪音', why: '失眠时听雨声能放松' }, memSvcStorage, { byUser: true });
  const lockedItem = loadStructuredItems('memory', memSvcStorage)[0];
  check(() => assert.equal(lockedItem.source, 'user-edit') && assert.equal(isLockedMemory(lockedItem), true, 'byUser edit sets source=user-edit & locks memory'));
  check(() => assert.equal(isLockedMemory({ source: 'manual' }), true, 'manual source is also locked'));

  deleteStructuredItem('memory', 'm_lock1', memSvcStorage, { byUser: true, character: { id: 'c_enya', qibanId: 'qb_enya' } });
  check(() => assert.equal(loadStructuredItems('memory', memSvcStorage).length, 0));
  check(() => assert.equal(hasMemoryTombstone('qb_enya', lockedItem, memSvcStorage), true, 'byUser delete writes tombstone fingerprint to soul_store'));
  for (let i = 0; i < 135; i++) recordMemoryTombstone('qb_enya', { title: `旧误记${i}`, content: `内容${i}`, facet: 'habit' }, memSvcStorage);
  const tombList = loadSoulVault(memSvcStorage).personas.qb_enya.tombstones;
  check(() => assert.equal(tombList.length, MAX_TOMBSTONES_PER_PERSONA, 'tombstones strictly FIFO capped at 120 per persona'));
  check(() => assert.equal(tombList.includes(memoryFingerprint({ title: '旧误记0', content: '内容0', facet: 'habit' })), false, 'oldest tombstones evicted FIFO'));
  check(() => assert.equal(tombList.includes(memoryFingerprint({ title: '旧误记134', content: '内容134', facet: 'habit' })), true, 'newest tombstones retained'));

  // 25B. KV-Cache mid-chat epoch freeze ironclad proof + attachDynamicTail order + manual/compression merge
  const epStorage = makeStorage();
  const epChar = { id: 'c_ep', qibanId: 'qb_ep', name: '恩雅', prompt: '温柔细腻的伙伴。' };
  const epConv = { id: 'private:c_ep', type: 'private', title: '恩雅', memberIds: ['c_ep'], mode: 'companion', createdAt: 1000, updatedAt: 1000 };
  saveSoulVault({ personas: { qb_ep: { directory: { text: '她习惯每晚十点和你分享一天的点滴。', rev: 'dir_1' } } } }, epStorage);
  upsertStructuredItem('memory', {
    id: 'm_taboo_1', title: '雷区称呼', content: '千万不要喊她大小姐', why: '会让她觉得被疏远',
    facet: 'taboo', weight: 95, activation: 'always', scope: 'qb_ep', updatedAt: 1000
  }, epStorage);
  const t1Date = new Date(2026, 11, 13, 10, 0, 0);
  const turn1Msgs = await buildPrivateMessages({
    conversation: epConv, character: epChar, history: [], userText: '早上好呀',
    searchMemory: async () => '', storage: epStorage, date: t1Date
  });
  check(() => assert.equal(hasValidMemEpoch(epConv), true, 'first companion turn initializes frozen qibanMemEpoch'));
  check(() => assert.ok(turn1Msgs[0].content.includes('每晚十点') && turn1Msgs[0].content.includes('雷区称呼') && turn1Msgs[0].content.includes('因为会让她觉得被疏远'), 'epoch text merges directory + taboo + emotional why'));
  check(() => assert.ok(!turn1Msgs.at(-1).content.includes('【记忆增量'), 'no delta immediately after initial epoch'));

  // Mid-chat: add a NEW weight:90 (activation: 'always') memory -> messages[0] MUST remain 100% byte-identical, memory MUST go into tail 【记忆增量】!
  const midTs = t1Date.getTime() + 60_000;
  upsertStructuredItem('memory', {
    id: 'm_mid_90', title: '新约定：周六看海', content: '周六早上一起去镰仓看海', why: '她一直想看冬天的海面反光',
    facet: 'bond', weight: 90, scope: 'qb_ep', updatedAt: midTs
  }, epStorage);
  // Make sure stored updatedAt is after builtAt even in fast execution
  const rawAfterMid = loadStructuredItems('memory', epStorage).map(x => (x.id === 'm_mid_90' ? { ...x, updatedAt: midTs } : x));
  epStorage.setItem(MEM_STORAGE_KEY, JSON.stringify(rawAfterMid));

  const turn2Hist = [{ id: 'ep_u1', role: 'user', text: '早上好呀', createdAt: t1Date.getTime(), status: 'sent', meta: {} }];
  const turn2Msgs = await buildPrivateMessages({
    conversation: epConv, character: epChar, history: turn2Hist, userText: '周末去哪玩？',
    searchMemory: async () => '', storage: epStorage, date: new Date(midTs + 60_000)
  });
  check(() => assert.equal(turn2Msgs[0].content, turn1Msgs[0].content, 'KV-Cache ironclad: mid-chat weight=90 memory leaves messages[0] 100% byte-identical'));
  check(() => assert.ok(!turn2Msgs[0].content.includes('镰仓看海'), 'new weight=90 memory does NOT leak into frozen messages[0]'));
  check(() => assert.ok(turn2Msgs.at(-1).content.includes('【记忆增量') && turn2Msgs.at(-1).content.includes('镰仓看海'), 'new mid-chat memory enters tail 【记忆增量】'));

  // Manual 「立即并入」 refreshes epoch -> moves into messages[0] and leaves tail!
  const manualRes = ensureMemEpoch({
    conversation: epConv, character: epChar, memItems: loadStructuredItems('memory', epStorage),
    reason: 'manual', date: new Date(midTs + 120_000), storage: epStorage
  });
  check(() => assert.equal(manualRes.refreshed, true) && assert.equal(manualRes.reason, 'manual'));
  const turn3Msgs = await buildPrivateMessages({
    conversation: epConv, character: epChar, history: turn2Hist, userText: '出发吧',
    searchMemory: async () => '', storage: epStorage, date: new Date(midTs + 180_000)
  });
  check(() => assert.ok(turn3Msgs[0].content.includes('镰仓看海'), 'after manual merge, weight=90 memory moves into messages[0]'));
  check(() => assert.ok(!turn3Msgs.at(-1).content.includes('【记忆增量'), 'after manual merge, memory moves out of tail 【记忆增量】'));

  // Compression boundary also merges new weight:90 memory into messages[0] and clears tail 【记忆增量】
  const midTs2 = midTs + 240_000;
  upsertStructuredItem('memory', {
    id: 'm_mid_comp_92', title: '压缩后并入约定', content: '冬天去北海道看雪', why: '她最喜欢雪景',
    facet: 'bond', weight: 92, scope: 'qb_ep', updatedAt: midTs2
  }, epStorage);
  epStorage.setItem(MEM_STORAGE_KEY, JSON.stringify(loadStructuredItems('memory', epStorage).map(x => (x.id === 'm_mid_comp_92' ? { ...x, updatedAt: midTs2 } : x))));
  const preCompMsgs = await buildPrivateMessages({
    conversation: epConv, character: epChar, history: turn2Hist, userText: '冬天去哪',
    searchMemory: async () => '', storage: epStorage, date: new Date(midTs2 + 30_000)
  });
  check(() => assert.equal(preCompMsgs[0].content, turn3Msgs[0].content, 'pre-compression messages[0] remains frozen'));
  check(() => assert.ok(preCompMsgs.at(-1).content.includes('【记忆增量') && preCompMsgs.at(-1).content.includes('北海道看雪')));
  saveAppStore({ version: 1, characters: [epChar], conversations: [epConv], messages: { [epConv.id]: turn2Hist }, activeConversationId: epConv.id }, epStorage);
  const compRefreshed = refreshConversationEpoch(loadAppStore(epStorage), epConv.id, epChar, 'compressed', epStorage);
  const compConvAfter = compRefreshed.store.conversations.find(c => c.id === epConv.id);
  check(() => assert.equal(compRefreshed.refreshed, true));
  const postCompMsgs = await buildPrivateMessages({
    conversation: compConvAfter, character: epChar, history: turn2Hist, userText: '冬天去哪',
    searchMemory: async () => '', storage: epStorage, date: new Date(midTs2 + 60_000)
  });
  check(() => assert.ok(postCompMsgs[0].content.includes('北海道看雪'), 'post-compression epoch merges weight=92 memory into messages[0]'));
  check(() => assert.ok(!postCompMsgs.at(-1).content.includes('【记忆增量'), 'post-compression removes merged memory from tail'));

  // Verify fixed attachDynamicTail ordering: [galDynamic, unifiedBlock, dynamicKb, memDelta, threadNotes, stateCardTail, timeCtx]
  const orderConv = {
    id: 'private:c_ord', type: 'private', mode: 'companion', memberIds: ['c_ep'], qibanMemoryMode: 'parallel',
    qibanThreadNotes: ['番外专属：在海岛民宿度假'],
    qibanStateCard: { base: { 场景: '海岛露台' }, baseMsgId: 'o1', updatedAt: midTs },
    qibanMemEpoch: { rev: 'old_rev', builtAt: t1Date.getTime(), text: '旧快照' }
  };
  const orderMsgs = await buildPrivateMessages({
    conversation: orderConv, character: epChar, history: [], userText: '看夕阳',
    galDynamicBuilder: () => '【2D舞台动态】露台夕阳',
    searchMemory: async () => '【本机统一记忆召回】- 海风',
    kbBuilder: ({ mode }) => (mode === 'dynamic' ? '【动态KB】海岛设定' : ''),
    storage: epStorage, date: new Date(midTs + 60_000)
  });
  const tailText = orderMsgs.at(-1).content;
  const idxGal = tailText.indexOf('【2D舞台动态】');
  const idxUni = tailText.indexOf('【本机统一记忆召回】');
  const idxKb = tailText.indexOf('【动态KB】');
  const idxDelta = tailText.indexOf('【记忆增量');
  const idxNotes = tailText.indexOf('【本线程番外笔记');
  const idxCard = tailText.indexOf('【当前状态卡');
  const idxTime = tailText.indexOf('【现实时间感知】');
  check(() => assert.ok(idxGal >= 0 && idxGal < idxUni && idxUni < idxKb && idxKb < idxDelta && idxDelta < idxNotes && idxNotes < idxCard && idxCard < idxTime, 'attachDynamicTail strictly preserves [galDynamic, unifiedBlock, dynamicKb, memDelta, threadNotes, stateCardTail, timeCtx] order (timeCtx at tail end)'));

  // buildMemDeltaBlock enforces <= 5 items and <= 400 chars; buildEpochText enforces <= 2400 chars
  const manyDelta = Array.from({ length: 8 }, (_, i) => normalizeItem({
    id: `dm_${i}`, title: `新印象${i}`, content: '非常详细的长期印象描述内容'.repeat(6), why: '情绪来由很长'.repeat(4),
    scope: 'qb_ep', updatedAt: 5000 + i * 10
  }, 'memory'));
  const deltaStr = buildMemDeltaBlock({ epoch: { rev: 'old', builtAt: 1000, text: '' }, memItems: manyDelta, pid: 'qb_ep', limit: 5 });
  check(() => assert.ok(deltaStr.length > 0 && deltaStr.length <= DELTA_MAX_CHARS, 'buildMemDeltaBlock capped at <= 400 chars'));
  const hugeEpoch = buildEpochText({
    directory: { text: '长总目录'.repeat(400) },
    memItems: Array.from({ length: 12 }, (_, i) => normalizeItem({ id: `et_${i}`, title: `雷区${i}`, content: '规则详情'.repeat(40), facet: 'taboo', scope: 'qb_ep', weight: 95 }, 'memory')),
    pid: 'qb_ep'
  });
  check(() => assert.ok(hugeEpoch.length <= EPOCH_MAX_CHARS, 'buildEpochText capped at <= 2400 chars'));

  // 25C. shouldRefreshEpoch 5 boundaries (>=6h + rev change, <6h frozen, rev unchanged, compressed, manual, new/fork)
  const baseEpConv = { id: 'private:c_sh', type: 'private', mode: 'companion', memberIds: ['c_sh'], qibanMemEpoch: { rev: 'm_v1', builtAt: 1000, text: 'snap' } };
  const t0 = 1_700_000_000_000;
  check(() => assert.equal(shouldRefreshEpoch({ conversation: { id: 'private:c_no', type: 'private', mode: 'companion' }, rev: 'm_v1' }).refresh, true, 'boundary 1: missing epoch triggers refresh'));
  check(() => assert.equal(shouldRefreshEpoch({ conversation: baseEpConv, rev: 'm_v1', reason: 'compressed' }).refresh, true, 'boundary 2: compressed triggers refresh'));
  check(() => assert.equal(shouldRefreshEpoch({ conversation: baseEpConv, rev: 'm_v2', lastMessageAt: t0, date: t0 + EPOCH_IDLE_MS }).refresh, true, 'boundary 3: >=6h idle + rev change triggers refresh'));
  check(() => assert.equal(shouldRefreshEpoch({ conversation: baseEpConv, rev: 'm_v2', lastMessageAt: t0, date: t0 + EPOCH_IDLE_MS - 60_000 }).refresh, false, '<6h idle does NOT trigger refresh'));
  check(() => assert.equal(shouldRefreshEpoch({ conversation: baseEpConv, rev: 'm_v1', lastMessageAt: t0, date: t0 + EPOCH_IDLE_MS * 2 }).refresh, false, 'rev unchanged does NOT trigger refresh even after >=6h'));
  check(() => assert.equal(shouldRefreshEpoch({ conversation: baseEpConv, rev: 'm_v1', reason: 'manual' }).refresh, true, 'boundary 4: manual merge triggers refresh'));
  check(() => assert.equal(shouldRefreshEpoch({ conversation: baseEpConv, rev: 'm_v1', reason: 'fork' }).refresh, true, 'boundary 5: fork triggers refresh'));
  check(() => assert.equal(shouldRefreshEpoch({ conversation: { ...baseEpConv, mode: 'assistant' }, rev: 'm_v2', force: true }).refresh, false, 'assistant mode never builds soul epoch'));

  // Fork clears inherited qibanMemEpoch & qibanRolloutUpToId
  const forkBaseStore = {
    version: 1, characters: [epChar],
    conversations: [{ ...epConv, qibanMemEpoch: { rev: 'm_x', builtAt: 123, text: 'old' }, qibanRolloutUpToId: 'fm_1' }],
    messages: { [epConv.id]: [{ id: 'fm_1', role: 'user', text: '分叉起点', createdAt: 100, status: 'sent', meta: {} }] },
    activeConversationId: epConv.id
  };
  const forked = forkConversationAt(forkBaseStore, epConv.id, 'fm_1');
  const forkedConv = forked.conversations.find(c => c.id === forked.activeConversationId);
  check(() => assert.equal(forkedConv.qibanMemEpoch, undefined, 'forked branch clears stale qibanMemEpoch'));
  check(() => assert.equal(forkedConv.qibanRolloutUpToId, undefined, 'forked branch clears stale qibanRolloutUpToId'));

  // 25D. Parallel thread & assistant scope guards in extractChatMemoryWithAi
  const parStorage = makeStorage();
  const parConv = { id: 'private:c_par', type: 'private', title: '恩雅番外', memberIds: ['c_ep'], mode: 'companion', qibanMemoryMode: 'parallel', createdAt: 1, updatedAt: 1 };
  const offGuardConv = { id: 'private:c_offg', type: 'private', title: '办公', memberIds: ['c_ep'], mode: 'assistant', createdAt: 1, updatedAt: 1 };
  saveAppStore({ version: 1, characters: [epChar], conversations: [parConv, offGuardConv], messages: { [parConv.id]: [], [offGuardConv.id]: [] }, activeConversationId: parConv.id }, parStorage);
  await assert.rejects(
    () => extractChatMemoryWithAi({ character: epChar, conversation: offGuardConv, messages: [{ role: 'user', text: '写个脚本' }], chatSettings: testChatSettings, storage: parStorage }),
    /办公模式/
  );
  checks++;
  const parExtract = await extractChatMemoryWithAi({
    character: epChar, conversation: parConv,
    messages: [{ role: 'user', text: '在古堡里我们捡到一只黑猫' }, { role: 'assistant', text: '给它取名叫墨水吧。' }],
    settings: { ...testChatSettings, stream: false }, storage: parStorage,
    fetchImpl: async () => ({
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content: '{"items":[{"title":"古堡黑猫","category":"experience","content":"在番外古堡捡到一只叫墨水的黑猫","weight":85}]}' } }] })
    })
  });
  check(() => assert.equal(parExtract.isolated, true) && assert.equal(parExtract.added, 1));
  check(() => assert.equal(loadStructuredItems('memory', parStorage).length, 0, 'parallel extract NEVER writes to global fritia_qiban_structured_memory_v1'));
  check(() => assert.ok(loadAppStore(parStorage).conversations.find(c => c.id === parConv.id).qibanThreadNotes[0].includes('墨水'), 'parallel extract persists into conversation.qibanThreadNotes'));
  check(() => assert.ok(buildThreadNotesBlock(parConv).includes('墨水') && buildThreadNotesBlock({ ...parConv, qibanMemoryMode: undefined }) === '', 'buildThreadNotesBlock active only for parallel threads'));

  // 25E. selectRolloutSlice (>=4h & >=12 msgs, 30m skip, compressed boundary, cross-day, inCall skip, assistant cursor-only) & parseRolloutText
  const makeTimedMsgs = (count, startMs, stepMs = 60_000, prefix = 'rm') => Array.from({ length: count }, (_, i) => ({
    id: `${prefix}_${i + 1}`, role: i % 2 === 0 ? 'user' : 'assistant',
    speakerName: i % 2 === 0 ? '你' : '恩雅', text: `消息内容 ${i + 1}`, createdAt: startMs + i * stepMs, status: 'sent', meta: {}
  }));
  const dayStart = new Date(2026, 11, 13, 9, 0, 0).getTime();
  const batch12 = makeTimedMsgs(12, dayStart, 60_000);
  const gap30m = [...batch12, { id: 'rm_13', role: 'user', text: '半小时后回来', createdAt: batch12.at(-1).createdAt + 30 * 60_000, status: 'sent', meta: {} }];
  const gap4h = [...batch12, { id: 'rm_13', role: 'user', text: '四小时后回来', createdAt: batch12.at(-1).createdAt + DEFAULT_IDLE_GAP_MS, status: 'sent', meta: {} }];
  const gap4hSmall = [...makeTimedMsgs(8, dayStart), { id: 'rm_9', role: 'user', text: '四小时后', createdAt: dayStart + 8 * 60_000 + DEFAULT_IDLE_GAP_MS, status: 'sent', meta: {} }];
  const rollConv = { id: 'private:c_roll', type: 'private', title: '恩雅', memberIds: ['c_ep'], mode: 'companion', createdAt: dayStart, updatedAt: dayStart };

  check(() => assert.equal(selectRolloutSlice({ conversation: rollConv, messages: gap30m, reason: 'idle' }).shouldRun, false, '30-min idle does NOT trigger rollout'));
  check(() => assert.equal(selectRolloutSlice({ conversation: rollConv, messages: gap4hSmall, reason: 'idle' }).shouldRun, false, '>=4h idle with <12 msgs does NOT trigger rollout'));
  const slice4h = selectRolloutSlice({ conversation: rollConv, messages: gap4h, reason: 'idle' });
  check(() => assert.equal(slice4h.shouldRun, true) && assert.equal(slice4h.slice.length, 12) && assert.equal(slice4h.fromId, 'rm_1') && assert.equal(slice4h.toId, 'rm_12'));
  check(() => assert.equal(selectRolloutSlice({ conversation: rollConv, messages: gap4h, reason: 'idle', inCall: true }).shouldRun, false, 'inCall skips rollout'));

  const sliceComp = selectRolloutSlice({ conversation: { ...rollConv, qibanSummaryUpToId: 'rm_10' }, messages: batch12, reason: 'compressed' });
  check(() => assert.equal(sliceComp.shouldRun, true) && assert.equal(sliceComp.slice.length, 10) && assert.equal(sliceComp.toId, 'rm_10'));

  const sliceAssist = selectRolloutSlice({ conversation: { ...rollConv, mode: 'assistant' }, messages: gap4h, reason: 'idle' });
  check(() => assert.equal(sliceAssist.shouldRun, false) && assert.equal(sliceAssist.advanceCursorOnly, true) && assert.equal(sliceAssist.toId, 'rm_12', 'assistant mode only advances cursor, never generates rollout'));

  // parseRolloutText: standard 6 lines, multi-line summary + full-width colons, and failure rejection
  const parsedStd = parseRolloutText([
    '标题: 深夜书房红茶之约',
    '日期: 2026-12-13',
    '标签: 红茶、书房、约定',
    '心情: 温柔安心',
    '摘要: 用户加班到十一点才回公寓，恩雅在书房泡好大吉岭红茶等他，两人定下周五晚七点去美术馆看展。',
    '瞬间: “先喝口热茶暖暖手”；约好周五晚七点美术馆门口见面'
  ].join('\n'));
  check(() => assert.equal(parsedStd.title, '深夜书房红茶之约') && assert.equal(parsedStd.date, '2026-12-13'));
  check(() => assert.deepEqual(parsedStd.tags, ['红茶', '书房', '约定']) && assert.equal(parsedStd.mood, '温柔安心'));
  check(() => assert.equal(parsedStd.moments.length, 2));

  const parsedMulti = parseRolloutText([
    '**标题**：雨夜共撑一把伞',
    '日期：2026-12-12~2026-12-13',
    '标签：雨夜，散步，热可可，书店，摄影集，多余标签',
    '心情：微醺依恋',
    '摘要：傍晚突然下起大雨，两人共撑透明雨伞从书店走回公寓。',
    '途中用户说起最近压力大，恩雅轻轻挽住手臂安慰，回屋后煮了两杯热可可。',
    '瞬间：',
    '- “下次下雨提前发消息，我去地铁口接你。”',
    '- 在书店二楼挑了一本建筑摄影集'
  ].join('\n'));
  check(() => assert.equal(parsedMulti.title, '雨夜共撑一把伞') && assert.equal(parsedMulti.tags.length, 5, 'tags capped at 5'));
  check(() => assert.ok(parsedMulti.summary.includes('透明雨伞') && parsedMulti.summary.includes('热可可'), 'multi-line summary concatenated cleanly'));
  check(() => assert.equal(parsedMulti.moments.length, 2));
  check(() => assert.equal(parseRolloutText('无法完成请求，纯乱码文本'), null, 'unformatted garbage returns null'));

  // End-to-end maybeRunMemoryRollout: failure does NOT advance cursor; success appends without overwriting, locks Flash params, syncs FTS5 on main & skips FTS5 on parallel
  const rollStorage = makeStorage();
  const mainRollConv = { ...rollConv, id: 'private:roll_main' };
  const parRollConv = { ...rollConv, id: 'private:roll_par', qibanMemoryMode: 'parallel' };
  const assRollConv = { ...rollConv, id: 'private:roll_off', mode: 'assistant' };
  saveAppStore({
    version: 1, characters: [epChar],
    conversations: [mainRollConv, parRollConv, assRollConv],
    messages: { [mainRollConv.id]: gap4h, [parRollConv.id]: gap4h, [assRollConv.id]: gap4h },
    activeConversationId: mainRollConv.id
  }, rollStorage);

  const failRoll = await maybeRunMemoryRollout({
    conversationId: mainRollConv.id, character: epChar, reason: 'idle',
    chatSettings: { ...testChatSettings, stream: true }, storage: rollStorage,
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: 'invalid non-rollout response' } }] }) })
  });
  check(() => assert.equal(failRoll.ran, false) && assert.equal(failRoll.failed, true));
  check(() => assert.equal(loadAppStore(rollStorage).conversations.find(c => c.id === mainRollConv.id).qibanRolloutUpToId, undefined, 'failed rollout MUST NOT advance cursor'));

  const rollBodies = [];
  const ftsSynced = [];
  const validRolloutResp = '标题: 午后红茶与展览计划\n日期: 2026-12-13\n标签: 红茶、看展\n心情: 轻快期待\n摘要: 两人聊了十二轮关于周五看展和手冲咖啡豆的安排，恩雅记下了对方喜欢的浅烘豆子。\n瞬间: “周五七点不见不散”';
  const mockRollFetch = async (_u, init) => {
    rollBodies.push(JSON.parse(init.body));
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: validRolloutResp } }] }) };
  };
  const okMainRoll = await maybeRunMemoryRollout({
    conversationId: mainRollConv.id, character: epChar, reason: 'idle',
    chatSettings: { ...testChatSettings, stream: true, reasoningEffort: 'high' }, storage: rollStorage,
    fetchImpl: mockRollFetch, upsertUnifiedMemory: async items => { ftsSynced.push(...items); return true; }
  });
  check(() => assert.equal(okMainRoll.ran, true) && assert.equal(okMainRoll.rollout.isolated, false) && assert.equal(okMainRoll.rollout.fused, false));
  check(() => assert.equal(rollBodies[0].stream, false) && assert.equal(rollBodies[0].temperature, 0.2) && assert.equal(rollBodies[0].max_tokens, 600));
  check(() => assert.equal(rollBodies[0].messages[0].content, ROLLOUT_SYSTEM_PROMPT, 'rollout uses fixed shared system prefix'));
  check(() => assert.equal('__qibanDepth0' in rollBodies[0], false) && assert.deepEqual(rollBodies[0].thinking, { type: 'disabled' }));
  check(() => assert.equal(loadAppStore(rollStorage).conversations.find(c => c.id === mainRollConv.id).qibanRolloutUpToId, 'rm_12', 'cursor advances to slice tail on success'));
  check(() => assert.equal(ftsSynced.length, 1, 'mainline rollout syncs to local FTS5'));

  // Parallel rollout: appended (never overwrites old rollout!), marked isolated: true, NEVER calls FTS5!
  const okParRoll = await maybeRunMemoryRollout({
    conversationId: parRollConv.id, character: epChar, reason: 'idle',
    chatSettings: { ...testChatSettings, stream: false }, storage: rollStorage,
    fetchImpl: mockRollFetch, upsertUnifiedMemory: async items => { ftsSynced.push(...items); return true; }
  });
  check(() => assert.equal(okParRoll.ran, true) && assert.equal(okParRoll.rollout.isolated, true, 'parallel rollout marked isolated=true'));
  check(() => assert.equal(ftsSynced.length, 1, 'parallel rollout NEVER calls FTS5 upsertUnifiedMemory'));
  check(() => assert.equal(loadSoulVault(rollStorage).personas.qb_ep.rollouts.length, 2, 'rollouts are strictly append-only (never overwrite old rollout)'));

  // Assistant mode advances cursor without calling LLM or writing rollout
  const fetchCountBeforeAssist = rollBodies.length;
  const offRollRes = await maybeRunMemoryRollout({
    conversationId: assRollConv.id, character: epChar, reason: 'idle',
    chatSettings: { ...testChatSettings, stream: false }, storage: rollStorage, fetchImpl: mockRollFetch
  });
  check(() => assert.equal(offRollRes.ran, false) && assert.equal(offRollRes.cursorAdvanced, true));
  check(() => assert.equal(rollBodies.length, fetchCountBeforeAssist, 'assistant mode makes 0 LLM calls'));
  check(() => assert.equal(loadAppStore(rollStorage).conversations.find(c => c.id === assRollConv.id).qibanRolloutUpToId, 'rm_12'));
  check(() => assert.equal(loadSoulVault(rollStorage).personas.qb_ep.rollouts.length, 2));

  // 25F. Rollout vault capacity limits & eviction order: fused+isolated -> fused+main -> unfused, <=150/persona, <=600/global, <=512KB
  const capStorage = makeStorage();
  const makeRoll = (id, createdAt, fused, isolated, pad = '') => ({
    id, pid: 'p1', convId: 'c1', isolated, date: '2026-12-13', fromId: 'a', toId: 'b',
    title: `卷宗${id}`, tags: ['测试'], mood: '平静', summary: `摘要_${id}_${pad}`, moments: [], fused, createdAt
  });
  const list155 = [
    makeRoll('fi_1', 100, true, true),
    makeRoll('fi_2', 200, true, true),
    makeRoll('fm_1', 50, true, false),
    makeRoll('fm_2', 150, true, false),
    makeRoll('fm_3', 250, true, false),
    makeRoll('fm_4', 350, true, false),
    ...Array.from({ length: 149 }, (_, i) => makeRoll(`uf_${i}`, 10 + i, false, false))
  ];
  const savedCap = saveSoulVault({ personas: { p1: { rollouts: list155 } } }, capStorage);
  const keptIds = new Set(savedCap.personas.p1.rollouts.map(r => r.id));
  check(() => assert.equal(savedCap.personas.p1.rollouts.length, MAX_ROLLOUTS_PER_PERSONA, 'per-persona rollouts capped at 150'));
  check(() => assert.equal(keptIds.has('fi_1') || keptIds.has('fi_2'), false, 'oldest fused+isolated rollouts evicted FIRST'));
  check(() => assert.equal(keptIds.has('fm_1') || keptIds.has('fm_2') || keptIds.has('fm_3'), false, 'next oldest fused+main rollouts evicted SECOND'));
  check(() => assert.equal(keptIds.has('fm_4'), true, 'newest fused+main retained once under limit'));
  check(() => assert.equal(keptIds.has('uf_0') && keptIds.has('uf_148'), true, 'all unfused rollouts preserved over fused ones'));

  // Global 600 cap & <=512 KB byte cap
  const globalPersonas = {};
  for (let p = 0; p < 5; p++) {
    globalPersonas[`p_${p}`] = {
      rollouts: Array.from({ length: 130 }, (_, i) => makeRoll(`g_${p}_${i}`, i * 10, i < 100, i < 40, '正文填充内容'.repeat(120)))
    };
  }
  const savedGlobal = saveSoulVault({ personas: globalPersonas }, capStorage);
  const totalGlobalRollouts = Object.values(savedGlobal.personas).reduce((s, b) => s + (b.rollouts?.length || 0), 0);
  const capFootprint = estimateSoulFootprint(capStorage);
  check(() => assert.ok(totalGlobalRollouts <= MAX_ROLLOUTS_GLOBAL, 'global rollouts strictly <= 600'));
  check(() => assert.ok(capFootprint.vaultBytes <= MAX_VAULT_BYTES, `vault strictly <= 512 KB (got ${capFootprint.vaultBytes})`));

  // 25G. WebDAV allowlist + zero secrets + .qbackup schemaVersion:3 native export compatibility + strict file hygiene
  for (const k of SOUL_SYNC_KEYS) {
    check(() => assert.ok(WEBDAV_ALLOWED_KEYS.includes(k), `${k} included in WEBDAV_ALLOWED_KEYS`));
    check(() => assert.equal(WEBDAV_FORBIDDEN_KEYS.includes(k), false, `${k} NOT in WEBDAV_FORBIDDEN_KEYS`));
  }
  const syncStorage = makeStorage();
  saveSoulPrefs({ stateCardMode: 'detailed', customStateFields: ['心情'] }, syncStorage);
  saveSoulVault({ personas: { qb_ep: { rollouts: [makeRoll('s1', 1000, false, false)], tombstones: ['habit:abc'], apiKey: 'sk-should-strip', secret: 'NOPE' } } }, syncStorage);
  const syncSnap = buildWebDavSnapshot(syncStorage);
  const syncJson = assertSnapshotSafe(syncSnap);
  check(() => assert.ok(SOUL_PREFS_KEY in syncSnap.data && SOUL_VAULT_KEY in syncSnap.data, 'WebDAV snapshot includes both soul sync keys'));
  const SECRET_KEY_AUDIT_RE = /"(?:api[-_]?key|password|webdavpassword|authorization|secret|extrakeystext|fritia[-_]settings)"\s*:/i;
  check(() => assert.equal(SECRET_KEY_AUDIT_RE.test(syncJson), false, 'WebDAV soul snapshot has 0 SECRET_FIELD_RE hits'));
  check(() => assert.ok(!syncJson.includes('sk-should-strip') && !syncJson.includes('qiban-vault:')));

  // Old backup missing soul keys initializes smoothly with 0 errors
  const emptyBackupStorage = makeStorage();
  check(() => assert.deepEqual(loadSoulPrefs(emptyBackupStorage), DEFAULT_SOUL_PREFS));
  check(() => assert.deepEqual(loadSoulVault(emptyBackupStorage), { v: 1, updatedAt: 0, personas: {}, diaries: {} }));

  // Verify iOS & Android .qbackup export contracts accept fritia_qiban_soul_* keys and exclude secrets
  const iosVaultSrc = await readFile(join(ROOT, 'ios/Sources/ChatModuleVault.swift'), 'utf-8');
  const iosLibSrc = await readFile(join(ROOT, 'ios/Sources/ChatModuleLibrary.swift'), 'utf-8');
  const andVaultSrc = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/SecretVault.java'), 'utf-8');
  const andPackSrc = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/PackLibrary.java'), 'utf-8');
  check(() => assert.ok(iosLibSrc.includes('key.hasPrefix("fritia_")') && !iosVaultSrc.includes(SOUL_PREFS_KEY) && !iosVaultSrc.includes(SOUL_VAULT_KEY), 'iOS .qbackup auto-exports fritia_qiban_soul_* keys'));
  check(() => assert.ok(andPackSrc.includes('key.startsWith("fritia_")') && !andVaultSrc.includes(SOUL_PREFS_KEY) && !andVaultSrc.includes(SOUL_VAULT_KEY), 'Android .qbackup auto-exports fritia_qiban_soul_* keys'));

  // Verify static guardrails: memory_epoch.js imports ONLY soul_store.js; webdav_sync.js <= 280 lines; ui_memory_archive.js zero innerHTML/fetch/localStorage
  const memEpochSrc = await readFile(join(SHELL, 'js', 'memory_epoch.js'), 'utf-8');
  const epochImports = [...memEpochSrc.matchAll(/import\s+[^'"]+from\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
  check(() => assert.deepEqual(epochImports, ['./soul_store.js'], 'memory_epoch.js imports ONLY soul_store.js'));
  const webdavLines = (await readFile(join(SHELL, 'js', 'webdav_sync.js'), 'utf-8')).trimEnd().split(/\r?\n/).length;
  check(() => assert.ok(webdavLines <= 280, `webdav_sync.js stays <= 280 lines (${webdavLines})`));
  const uiArchiveSrc = await readFile(join(SHELL, 'js', 'ui_memory_archive.js'), 'utf-8');
  check(() => assert.ok(!uiArchiveSrc.includes('.innerHTML') && !uiArchiveSrc.includes('localStorage.') && !/\bfetch\s*\(/.test(uiArchiveSrc), 'ui_memory_archive.js uses zero innerHTML/localStorage/fetch'));
}

// 26. Phase 5.5C: Phase 2 memory fusion + high-density directory, local qiban_recall_memory tool & bond diary
{
  const make6Dir = (extra = '') => [
    '【关系基线】彼此信任的亲密伴侣，日常轻松坦诚。',
    '【称呼与雷区】私下叫阿澈，工作场合严禁叫小名。',
    '【偏好习惯】早上喝浅烘耶加雪菲手冲，晚间爱听雨声白噪音。',
    '【共同回忆索引】2026-10-12 海边烟花；2026-11-28 雨夜书店共伞。',
    '【近期心事】正在准备下周三的体检与年末汇报。',
    `【可查档主题】海边烟花、雨夜书店、咖啡豆清单。${extra}`
  ].join('\n');

  // 26A. parseFusionOutput: + / ~ / -, 无, >12 truncation, missing ===目录===, <4 headings, >900 sentence boundary truncation
  const fullOpsRaw = [
    '+ 雷区 | 禁止工作呼小名 | 开会时绝不叫小名 | 怕同事起哄',
    '+ 偏好 | 浅烘咖啡 | 喜欢耶加雪菲浅烘手冲 | 早上喝了更有精神',
    '+ 心事 | 准备体检 | 下周三要空腹体检 | 担心血常规指标',
    '~ m2 | 改喝大吉岭红茶配司康 | 最近肠胃偏敏感',
    '- m3 | 早已结束的旧安排',
    '===目录===',
    make6Dir()
  ].join('\n');
  const parsedOk = parseFusionOutput(fullOpsRaw);
  check(() => assert.ok(parsedOk && parsedOk.ops.length === 5 && parsedOk.matchedSections === 6, 'parseFusionOutput parses +/~/− and 6 sections'));
  check(() => assert.equal(parsedOk.ops[0].op, 'add') && assert.equal(parsedOk.ops[0].facet, 'taboo') && assert.equal(parsedOk.ops[0].why, '怕同事起哄'));
  check(() => assert.equal(parsedOk.ops[3].op, 'update') && assert.equal(parsedOk.ops[3].ref, 'm2'));
  check(() => assert.equal(parsedOk.ops[4].op, 'delete') && assert.equal(parsedOk.ops[4].ref, 'm3'));

  const parsedNone = parseFusionOutput(`无\n===目录===\n${make6Dir()}`);
  check(() => assert.ok(parsedNone && parsedNone.ops.length === 0 && parsedNone.matchedSections === 6, 'parseFusionOutput accepts 无 with 0 ops'));

  const over15Ops = [...Array.from({ length: 16 }, (_, i) => `+ 偏好 | 偏好${i} | 内容${i} | 来由${i}`), '===目录===', make6Dir()].join('\n');
  const parsedCapped = parseFusionOutput(over15Ops);
  check(() => assert.equal(parsedCapped.ops.length, 12, 'parseFusionOutput strictly caps ops at 12'));

  check(() => assert.equal(parseFusionOutput('+ 偏好 | 标题 | 内容 | 来由\n没有分隔线的正文'), null, 'missing ===目录=== returns null'));
  const only3Headings = '无\n===目录===\n【关系基线】亲密。\n【称呼与雷区】别叫小名。\n【偏好习惯】爱喝茶。';
  check(() => assert.equal(parseFusionOutput(only3Headings), null, '<4 directory headings returns null'));

  const longSentenceDir = `无\n===目录===\n${make6Dir('这是第一段很长的补充句子。'.repeat(80))}`;
  const parsedLongDir = parseFusionOutput(longSentenceDir);
  check(() => assert.ok(parsedLongDir && parsedLongDir.directoryText.length <= MAX_DIR_CHARS && parsedLongDir.directoryText.endsWith('。'), 'directory >900 chars truncates cleanly on sentence boundary <=900'));

  // 26B. applyFusionOps: locked protection (manual & user-edit), tombstone blocking, taboo weight=90, concern +21d expiresAt
  const opStorage = makeStorage();
  const baseNow = 1_797_000_000_000;
  const tombTarget = { title: '被删误记', content: '他讨厌一切猫科动物', facet: 'habit' };
  recordMemoryTombstone('qb_f1', tombTarget, opStorage);
  const seededMems = [
    normalizeItem({ id: 'mem_l1', title: '手写锁定', content: '原手写内容', facet: 'habit', scope: 'qb_f1', source: 'manual' }, 'memory'),
    normalizeItem({ id: 'mem_l2', title: '用户修订锁定', content: '原修订内容', facet: 'bond', scope: 'qb_f1', source: 'user-edit' }, 'memory'),
    normalizeItem({ id: 'mem_u3', title: 'AI可更新', content: '旧喝茶偏好', facet: 'habit', scope: 'qb_f1', source: 'ai-chat' }, 'memory'),
    normalizeItem({ id: 'mem_u4', title: 'AI可删除', content: '过时旧计划', facet: 'concern', scope: 'qb_f1', source: 'ai-chat' }, 'memory')
  ];
  const opRes = applyFusionOps({
    ops: [
      { op: 'update', ref: 'm1', content: '试图篡改manual', why: '不应该成功' },
      { op: 'delete', ref: 'm2', reason: '试图删除user-edit' },
      { op: 'update', ref: 'm3', content: '改喝大吉岭红茶', why: '新口味' },
      { op: 'delete', ref: 'm4', reason: '已完成' },
      { op: 'add', facet: 'habit', title: '被删误记', content: '他讨厌一切猫科动物', why: '试图复活' },
      { op: 'add', facet: 'taboo', title: '别提旧伤', content: '不要在聚会提去年脚伤', why: '会难过' },
      { op: 'add', facet: 'concern', title: '年末答辩', content: '下周二项目终审答辩', why: '近期紧张' }
    ],
    existingItems: seededMems,
    indexedMemories: seededMems,
    pid: 'qb_f1',
    storage: opStorage,
    now: baseNow
  });
  check(() => assert.equal(opRes.skippedLocked, 2, 'skips both manual and user-edit locked items'));
  check(() => assert.equal(opRes.skippedTombstone, 1, 'blocks resurrected memory matching tombstone fingerprint'));
  check(() => assert.equal(opRes.updated, 1) && assert.equal(opRes.deleted, 1) && assert.equal(opRes.added, 2));
  check(() => assert.equal(opRes.items.find(x => x.id === 'mem_l1').content, '原手写内容', 'manual locked item untouched'));
  check(() => assert.equal(opRes.items.find(x => x.id === 'mem_l2').content, '原修订内容', 'user-edit locked item untouched'));
  check(() => assert.equal(opRes.items.find(x => x.id === 'mem_u3').content, '改喝大吉岭红茶'));
  check(() => assert.equal(opRes.items.some(x => x.id === 'mem_u4'), false));
  const addedTaboo = opRes.items.find(x => x.title === '别提旧伤');
  const addedConcern = opRes.items.find(x => x.title === '年末答辩');
  check(() => assert.equal(addedTaboo.weight, 90) && assert.equal(addedTaboo.activation, 'always') && assert.equal(addedTaboo.facet, 'taboo', 'taboo auto sets weight=90 & always'));
  check(() => assert.equal(addedConcern.facet, 'concern') && assert.equal(addedConcern.expiresAt, baseNow + CONCERN_TTL_MS, 'concern auto attaches +21 days expiresAt'));

  // 26C. evaluateFusionTrigger (>=4 mainline, isolated excluded, >=7d interval, inCall skip, single-flight lock) & Atomicity + Undo
  const fusStorage = makeStorage();
  const makeF1Roll = (id, createdAt, isolated = false, fused = false) => ({
    id, pid: 'qb_fus', convId: isolated ? 'private:par_x' : 'private:main_x', isolated, date: '2026-12-13',
    fromId: 'a', toId: 'b', title: `卷宗${id}`, tags: ['日常'], mood: '轻松', summary: `关于${id}的主线互动记录`, moments: [`原话${id}`], fused, createdAt
  });
  const tNow = new Date(2026, 11, 13, 15, 0, 0).getTime();
  // 3 mainline + 2 isolated = 5 total, but only 3 mainline -> MUST NOT trigger!
  saveSoulVault({
    personas: {
      qb_fus: {
        directory: { text: '旧版目录正文。', rev: 1, updatedAt: tNow - 2 * 86400e3, editedByUser: true },
        lastFusedAt: tNow - 2 * 86400e3,
        rollouts: [
          makeF1Roll('r1', tNow - 1000, false), makeF1Roll('r2', tNow - 900, false), makeF1Roll('r3', tNow - 800, false),
          makeF1Roll('iso1', tNow - 700, true), makeF1Roll('iso2', tNow - 600, true)
        ]
      }
    }
  }, fusStorage);
  const eval3Main = evaluateFusionTrigger({ pid: 'qb_fus', storage: fusStorage, date: new Date(tNow) });
  check(() => assert.equal(eval3Main.shouldRun, false) && assert.equal(eval3Main.pendingCount, 3, 'isolated rollouts never count toward fusion threshold'));
  // 7 days after lastFusedAt with >=1 mainline rollout -> triggers interval-threshold
  const eval7Days = evaluateFusionTrigger({ pid: 'qb_fus', storage: fusStorage, date: new Date(tNow + 6 * 86400e3) });
  check(() => assert.equal(eval7Days.shouldRun, true) && assert.equal(eval7Days.reason, 'interval-threshold'));
  // Add 4th mainline rollout -> triggers count-threshold; inCall skips
  const v4 = loadSoulVault(fusStorage);
  v4.personas.qb_fus.rollouts.push(makeF1Roll('r4', tNow - 500, false));
  saveSoulVault(v4, fusStorage);
  const eval4Main = evaluateFusionTrigger({ pid: 'qb_fus', storage: fusStorage, date: new Date(tNow) });
  check(() => assert.equal(eval4Main.shouldRun, true) && assert.equal(eval4Main.reason, 'count-threshold') && assert.equal(eval4Main.pendingCount, 4));
  check(() => assert.equal(evaluateFusionTrigger({ pid: 'qb_fus', storage: fusStorage, date: new Date(tNow), inCall: true }).shouldRun, false, 'inCall skips fusion'));

  // Seed 1 locked memory + active conversation with frozen qibanMemEpoch
  upsertStructuredItem('memory', { id: 'f_mem1', title: '初始锁定记忆', content: '绝不修改', facet: 'taboo', weight: 95, scope: 'qb_fus', source: 'manual' }, fusStorage);
  const fusChar = { id: 'c_fus', qibanId: 'qb_fus', name: '恩雅', prompt: '温柔伙伴' };
  const fusConv = { id: 'private:main_x', type: 'private', title: '恩雅', memberIds: ['c_fus'], mode: 'companion', qibanMemEpoch: { rev: 'm_frozen', builtAt: tNow - 5000, text: '冻结旧快照' } };
  saveAppStore({ version: 1, characters: [fusChar], conversations: [fusConv], messages: { [fusConv.id]: [] }, activeConversationId: fusConv.id }, fusStorage);

  // Atomicity test: malformed output (<4 sections) MUST leave memory, directory, and rollouts 100% untouched!
  const memSnapBefore = fusStorage.getItem(MEM_STORAGE_KEY);
  const vaultSnapBefore = fusStorage.getItem(SOUL_VAULT_KEY);
  const badFus = await maybeRunMemoryFusion({
    pid: 'qb_fus', character: fusChar, date: new Date(tNow), chatSettings: { ...testChatSettings, stream: false }, storage: fusStorage,
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '+ 偏好 | 不该写入 | 测试回滚 | 原因\n===目录===\n【关系基线】只有两个标题。\n【偏好习惯】不达标。' } }] }) })
  });
  check(() => assert.equal(badFus.ran, false) && assert.equal(badFus.failed, true) && assert.equal(badFus.reason, 'parse-failed'));
  check(() => assert.equal(fusStorage.getItem(MEM_STORAGE_KEY), memSnapBefore, 'atomic rollback: memory store byte-identical on validation failure'));
  check(() => assert.equal(fusStorage.getItem(SOUL_VAULT_KEY), vaultSnapBefore, 'atomic rollback: vault/directory/rollouts untouched on validation failure'));

  // Single-flight lock + successful fusion + prompt inspection + flush + mid-chat epoch untouched + undo!
  let releaseFetch = null, fusFetchCalls = 0, fusFlushCalls = 0;
  const fusBodies = [];
  const pFirst = maybeRunMemoryFusion({
    pid: 'qb_fus', character: fusChar, date: new Date(tNow), chatSettings: { ...testChatSettings, stream: true, reasoningEffort: 'high' },
    storage: fusStorage, flush: () => { fusFlushCalls++; },
    fetchImpl: async (_u, init) => {
      fusFetchCalls++;
      fusBodies.push(JSON.parse(init.body));
      await new Promise(resolve => { releaseFetch = resolve; });
      return {
        ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ choices: [{ message: { content: `+ 偏好 | 喜欢雨声 | 睡前爱听雨声 | 助眠\n~ m1 | 试图改锁定 | 禁止\n===目录===\n${make6Dir()}` } }] })
      };
    }
  });
  // While first fusion is in flight, second call & evaluateFusionTrigger MUST see in-flight lock!
  check(() => assert.equal(isFusionInFlight('qb_fus'), true));
  check(() => assert.equal(evaluateFusionTrigger({ pid: 'qb_fus', storage: fusStorage, date: new Date(tNow) }).reason, 'in-flight'));
  const pSecond = await maybeRunMemoryFusion({ pid: 'qb_fus', character: fusChar, date: new Date(tNow), chatSettings: testChatSettings, storage: fusStorage });
  check(() => assert.equal(pSecond.ran, false) && assert.equal(pSecond.reason, 'in-flight', 'single-flight lock prevents concurrent fusion'));
  releaseFetch();
  const okFus = await pFirst;
  check(() => assert.equal(okFus.ran, true) && assert.equal(fusFetchCalls, 1) && assert.equal(fusFlushCalls, 1));
  check(() => assert.equal(fusBodies[0].stream, false) && assert.equal(fusBodies[0].temperature, 0.25) && assert.equal(fusBodies[0].max_tokens, 1800));
  check(() => assert.equal(fusBodies[0].messages[0].content, FUSION_SYSTEM_PROMPT) && assert.deepEqual(fusBodies[0].thinking, { type: 'disabled' }));
  check(() => assert.ok(fusBodies[0].messages[1].content.includes('用户手工修订版') && fusBodies[0].messages[1].content.includes('[锁]'), 'prompt preserves editedByUser note & marks [锁]'));
  check(() => assert.equal(okFus.directory.rev, 2) && assert.equal(okFus.directory.prevText, '旧版目录正文。', 'rev increments & prevText backed up'));
  check(() => assert.equal(okFus.ops.added, 1) && assert.equal(okFus.ops.skippedLocked, 1));
  const afterVault = loadSoulVault(fusStorage).personas.qb_fus;
  check(() => assert.equal(afterVault.rollouts.filter(r => !r.isolated).every(r => r.fused === true), true, 'fused mainline rollouts marked fused=true'));
  check(() => assert.equal(afterVault.rollouts.filter(r => r.isolated).every(r => r.fused === false), true, 'isolated rollouts remain untouched'));
  check(() => assert.deepEqual(loadAppStore(fusStorage).conversations[0].qibanMemEpoch, { rev: 'm_frozen', builtAt: tNow - 5000, text: '冻结旧快照' }, 'Phase 2 fusion NEVER mutates active conversation qibanMemEpoch mid-chat'));

  // Undo restores prevText cleanly; user edit sets editedByUser: true
  const undone = undoLastDirectoryFusion('qb_fus', fusStorage, () => {});
  check(() => assert.equal(undone.text, '旧版目录正文。') && assert.equal(undone.rev, 3) && assert.equal(undone.prevText, undefined));
  const userEd = saveUserDirectoryEdit('qb_fus', '用户手改总目录内容', fusStorage, () => {});
  check(() => assert.equal(userEd.editedByUser, true) && assert.equal(userEd.rev, 4));
  check(() => assert.equal(deletePersonaRollout('qb_fus', 'iso2', fusStorage, () => {}), true));

  // 26D. recallMemory: FTS5 + local CJK bigram merge/dedup, strict mainline/parallel/assistant/group isolation, <=1200 truncation, no-hit guard
  check(() => assert.equal(RECALL_TOOL_NAME, 'qiban_recall_memory'));
  check(() => assert.equal(Object.isFrozen(RECALL_TOOL_DEF) && Object.isFrozen(RECALL_TOOL_DEF.function) && Object.isFrozen(RECALL_TOOL_DEF.function.parameters), true, 'RECALL_TOOL_DEF deeply frozen'));
  const recStorage = makeStorage();
  const recChar = { id: 'c_rec', qibanId: 'qb_rec', name: '恩雅', prompt: '温柔伙伴' };
  const recMainConv = { id: 'private:rec_main', type: 'private', memberIds: ['c_rec'], mode: 'companion' };
  const recParA = { id: 'private:rec_parA', type: 'private', memberIds: ['c_rec'], mode: 'companion', qibanMemoryMode: 'parallel', qibanThreadNotes: ['古堡阁楼里藏着一把银钥匙'] };
  const recParB = { id: 'private:rec_parB', type: 'private', memberIds: ['c_rec'], mode: 'companion', qibanMemoryMode: 'parallel' };
  const recOffConv = { id: 'private:rec_off', type: 'private', memberIds: ['c_rec'], mode: 'assistant' };
  const recGroupConv = { id: 'group:rec_g', type: 'group', memberIds: ['c_rec'], mode: 'companion' };

  saveSoulVault({
    personas: {
      qb_rec: {
        rollouts: [
          { id: 'rr_main1', pid: 'qb_rec', convId: 'private:rec_main', isolated: false, date: '2026-08-12', title: '海边烟花之夜', tags: ['烟花', '镰仓'], summary: '我们在镰仓海滩一起看了夏日烟花并许下约定。', moments: ['“明年夏天还要一起看烟花”'], createdAt: 1000 },
          { id: 'rr_parA', pid: 'qb_rec', convId: 'private:rec_parA', isolated: true, date: '2026-09-01', title: '番外A古堡探险', tags: ['古堡', '烟花'], summary: '在平行番外A的古堡屋顶放了魔法烟花。', moments: [], createdAt: 2000 },
          { id: 'rr_parB', pid: 'qb_rec', convId: 'private:rec_parB', isolated: true, date: '2026-09-05', title: '番外B星际列车', tags: ['列车', '烟花'], summary: '在平行番外B的星际列车车厢看星尘烟花。', moments: [], createdAt: 3000 }
        ]
      }
    }
  }, recStorage);
  upsertStructuredItem('memory', { id: 'rm_1', title: '烟花合照', content: '镰仓海滩烟花夜拍的拍立得贴在冰箱上', facet: 'bond', scope: 'qb_rec', weight: 85, updatedAt: 1500 }, recStorage);
  upsertStructuredItem('memory', { id: 'rm_other', title: '别的角色烟花', content: '芬妮的私人烟花记忆绝不能串读', facet: 'bond', scope: 'qb_fenny', weight: 90, updatedAt: 1600 }, recStorage);

  // Mainline recall: merges FTS5 + local mainline rollout + persona memory, NEVER leaks parA/parB/other persona!
  const mockFts = async () => '【本机统一记忆召回（主页／通话／通讯共享）】\n- [2026-08-12] 海边烟花之夜：我们在镰仓海滩一起看了夏日烟花并许下约定。\n- [2026-08-15] 烟花照片冲洗出来装进了蓝色相框。';
  const mainRecall = await recallMemory({ query: '镰仓烟花', conversation: recMainConv, character: recChar, storage: recStorage, searchUnified: mockFts });
  check(() => assert.ok(mainRecall.includes('[2026-08-12]') && mainRecall.includes('蓝色相框') && mainRecall.includes('拍立得'), 'mainline recall merges FTS5 + local bigram hits with date prefixes'));
  check(() => assert.ok(!mainRecall.includes('番外A') && !mainRecall.includes('番外B') && !mainRecall.includes('芬妮'), 'mainline recall strictly excludes isolated rollouts & other personas'));

  // Parallel thread A recall: sees mainline + parA isolated + parA threadNotes, NEVER parB!
  const parARecall = await recallMemory({ query: '烟花 古堡', conversation: recParA, character: recChar, storage: recStorage, searchUnified: async () => '' });
  check(() => assert.ok(parARecall.includes('海边烟花') && parARecall.includes('番外A古堡探险') && parARecall.includes('银钥匙'), 'parallel thread reads mainline + own convId isolated rollout & notes'));
  check(() => assert.ok(!parARecall.includes('番外B') && !parARecall.includes('星际列车'), 'parallel thread NEVER reads another parallel thread'));

  // Assistant & group blocked without calling searchUnified
  let offFtsCalled = false;
  const offRecall = await recallMemory({ query: '烟花', conversation: recOffConv, character: recChar, storage: recStorage, searchUnified: async () => { offFtsCalled = true; return ''; } });
  check(() => assert.ok(offRecall.includes('办公模式') && !offFtsCalled, 'assistant mode disables recall completely'));
  const grpRecall = await recallMemory({ query: '烟花', conversation: recGroupConv, character: recChar, storage: recStorage, searchUnified: async () => '' });
  check(() => assert.ok(grpRecall.includes('群聊'), 'group chat disables private companion recall'));

  // Hard truncation <= 1200 chars & top 4 limit & anti-hallucination no-hit prompt
  const bigRecStorage = makeStorage();
  saveSoulVault({
    personas: {
      qb_big: {
        rollouts: Array.from({ length: 8 }, (_, i) => ({
          id: `br_${i}`, pid: 'qb_big', convId: 'c1', isolated: false, date: `2026-0${i + 1}-01`,
          title: `海风记忆${i}`, summary: `海风吹过灯塔的详细记录编号${i}，` + '这是一段很长的海风场景回忆细节。'.repeat(25), moments: [], createdAt: 1000 + i
        }))
      }
    }
  }, bigRecStorage);
  const bigRecall = await recallMemory({ query: '海风灯塔', conversation: { id: 'c1', type: 'private', mode: 'companion', memberIds: ['qb_big'] }, character: { id: 'qb_big', qibanId: 'qb_big' }, storage: bigRecStorage, searchUnified: async () => '' });
  check(() => assert.ok(bigRecall.length <= MAX_RECALL_CHARS, `recall output hard-truncated <= 1200 chars (got ${bigRecall.length})`));
  check(() => assert.ok(!bigRecall.includes('5. ['), 'recall capped strictly at Top 4'));
  const missRecall = await recallMemory({ query: '不存在的火星移民事件', conversation: recMainConv, character: recChar, storage: recStorage, searchUnified: async () => '' });
  check(() => assert.ok(missRecall.includes('绝不要编造') && missRecall.includes('未在历史档案中查到'), 'no-hit returns explicit anti-hallucination prompt'));

  // 26E. mcp_loop pure local tools (remote MCP OFF), recallTool=false zero-trace, byte-identical body.tools, maxSteps=2 cap
  const loopStorage = makeStorage();
  saveSoulVault(loadSoulVault(recStorage), loopStorage);
  const loopStore = saveAppStore({ version: 1, characters: [recChar], conversations: [recMainConv, recOffConv], messages: { [recMainConv.id]: [], [recOffConv.id]: [] }, activeConversationId: recMainConv.id }, loopStorage);
  // Default recallTool is false -> zero tools field, zero RECALL_RULE in messages[0]
  check(() => assert.equal(loadSoulPrefs(loopStorage).recallTool, false, 'recallTool defaults to false'));
  const offReqBodies = [];
  await requestCharacterReply({
    store: loopStore, conversation: recMainConv, character: recChar, userText: '记得去年烟花吗',
    chatSettings: { ...testChatSettings, stream: false }, storage: loopStorage, searchMemory: async () => '',
    fetchImpl: async (_u, init) => {
      offReqBodies.push(JSON.parse(init.body));
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '我记得呀。' } }] }) };
    }
  });
  check(() => assert.equal('tools' in offReqBodies[0], false, 'recallTool=false MUST NOT send tools field in request body'));
  check(() => assert.ok(!offReqBodies[0].messages[0].content.includes('qiban_recall_memory'), 'recallTool=false MUST NOT inject RECALL_RULE into messages[0]'));

  // Enable recallTool=true with remote MCP OFF -> enters tool loop, calls local handler, stable byte-identical tools across turns!
  saveSoulPrefs({ recallTool: true }, loopStorage);
  const onReqBodies = [];
  let recallStep = 0;
  const recallReply = await requestCharacterReply({
    store: loopStore, conversation: recMainConv, character: recChar, userText: '去年八月我们在镰仓看了什么？',
    chatSettings: { ...testChatSettings, stream: false }, storage: loopStorage, searchMemory: async () => '',
    fetchImpl: async (_u, init) => {
      onReqBodies.push(JSON.parse(init.body));
      recallStep++;
      if (recallStep === 1) {
        return {
          ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ choices: [{ message: { content: null, tool_calls: [{ id: 'tc_loc1', type: 'function', function: { name: RECALL_TOOL_NAME, arguments: JSON.stringify({ query: '镰仓烟花' }) } }] } }] })
        };
      }
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '是 8 月 12 日那场海边烟花呀！' } }] }) };
    }
  });
  check(() => assert.equal(recallReply.text, '是 8 月 12 日那场海边烟花呀！'));
  check(() => assert.equal(recallReply.toolCalls.length, 1) && assert.equal(recallReply.toolCalls[0].toolName, RECALL_TOOL_NAME) && assert.equal(recallReply.toolCalls[0].isError, false));
  check(() => assert.ok(onReqBodies[0].messages[0].content.includes(RECALL_RULE), 'recallTool=true injects RECALL_RULE in companion private chat'));
  check(() => assert.equal(JSON.stringify(onReqBodies[0].tools), JSON.stringify(onReqBodies[1].tools), 'body.tools stays byte-identical across turns for KV-Cache'));
  check(() => assert.ok(onReqBodies[1].messages.at(-1).role === 'tool' && onReqBodies[1].messages.at(-1).content.includes('海边烟花之夜'), 'local recall result fed back to LLM'));

  // Assistant mode EVEN WITH recallTool=true MUST have zero RECALL_RULE and zero tools!
  const assistOnBodies = [];
  await requestCharacterReply({
    store: loopStore, conversation: recOffConv, character: recChar, userText: '查一下烟花代码',
    chatSettings: { ...testChatSettings, stream: false }, storage: loopStorage, searchMemory: async () => '',
    fetchImpl: async (_u, init) => {
      assistOnBodies.push(JSON.parse(init.body));
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '好的。' } }] }) };
    }
  });
  check(() => assert.equal('tools' in assistOnBodies[0], false, 'assistant mode sends zero tools even when recallTool=true'));
  check(() => assert.ok(!assistOnBodies[0].messages[0].content.includes('qiban_recall_memory'), 'assistant mode omits RECALL_RULE even when recallTool=true'));

  // Pure local recall loop enforces maxSteps = 2 anti-infinite-loop cap
  let infiniteCalls = 0;
  const maxStepRes = await runLlmWithMcpTools({
    settings: { ...testChatSettings, stream: false }, provider: getDefaultChatProvider(testChatSettings),
    messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: '不停查档' }],
    conversation: recMainConv, mcpConfig: { enabled: false, servers: [] },
    localTools: buildRecallLocalTools({ conversation: recMainConv, character: recChar, storage: loopStorage, searchUnified: async () => '' }),
    storage: loopStorage,
    fetchImpl: async (_u, init) => {
      infiniteCalls++;
      const b = JSON.parse(init.body);
      if (b.tools) {
        return {
          ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ choices: [{ message: { content: null, tool_calls: [{ id: `inf_${infiniteCalls}`, type: 'function', function: { name: RECALL_TOOL_NAME, arguments: '{"query":"烟花"}' } }] } }] })
        };
      }
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: '兜底终结回复。' } }] }) };
    }
  });
  check(() => assert.equal(maxStepRes.maxStepsReached, true) && assert.equal(maxStepRes.toolCalls.length, 2, 'pure local recall caps strictly at maxSteps=2'));
  check(() => assert.equal(infiniteCalls, 3, '2 tool steps + 1 forced final reply without tools'));

  // 26F. bond_diary: cross-year isoWeekKey, same-week dedup, excludes isolated rollouts, missing life_logs degrades gracefully, <=12 FIFO, >600 sentence truncation, share to tail
  check(() => assert.equal(isoWeekKey('2025-12-29'), '2026-W01', '2025-12-29 belongs to ISO 2026-W01'));
  check(() => assert.equal(isoWeekKey('2026-01-01'), '2026-W01', '2026-01-01 belongs to ISO 2026-W01'));
  check(() => assert.equal(isoWeekKey('2026-12-31'), '2026-W53', '2026-12-31 belongs to ISO 2026-W53'));
  check(() => assert.equal(isoWeekKey('2027-01-01'), '2026-W53', '2027-01-01 belongs to ISO 2026-W53'));
  check(() => assert.equal(isoWeekKey('2027-01-04'), '2027-W01', '2027-01-04 belongs to ISO 2027-W01'));
  check(() => assert.equal(isoWeekKey('2021-01-01'), '2020-W53', '2021-01-01 belongs to ISO 2020-W53'));

  const diaryStorage = makeStorage();
  const diaryChar = { id: 'c_dy', qibanId: 'qb_dy', name: '恩雅', prompt: '温柔细腻的伙伴' };
  const diaryConv = { id: 'private:c_dy', type: 'private', title: '恩雅', memberIds: ['c_dy'], mode: 'companion', createdAt: 1, updatedAt: 1 };
  const diaryStoreInit = saveAppStore({ version: 1, characters: [diaryChar], conversations: [diaryConv], messages: { [diaryConv.id]: [{ id: 'dm_u1', role: 'user', text: '早安', createdAt: 10, status: 'sent', meta: {} }] }, activeConversationId: diaryConv.id }, diaryStorage);
  const wDate = new Date(2026, 11, 13, 21, 0, 0); // 2026-W50
  saveSoulVault({
    personas: {
      qb_dy: {
        directory: { text: make6Dir(), rev: 2 },
        rollouts: [
          { id: 'dr1', pid: 'qb_dy', isolated: false, date: '2026-12-09', title: '书房红茶', summary: '一起喝大吉岭红茶。', moments: [], createdAt: wDate.getTime() - 4 * 86400e3 },
          { id: 'dr2', pid: 'qb_dy', isolated: false, date: '2026-12-11', title: '雨夜共伞', summary: '撑透明雨伞走回公寓。', moments: [], createdAt: wDate.getTime() - 2 * 86400e3 },
          { id: 'dr_iso', pid: 'qb_dy', isolated: true, date: '2026-12-12', title: '绝密番外海岛', summary: '番外剧情绝不能进手信。', moments: [], createdAt: wDate.getTime() - 86400e3 }
        ]
      }
    }
  }, diaryStorage);
  // Only 2 mainline + 1 isolated -> MUST NOT trigger
  check(() => assert.equal(evaluateDiaryTrigger({ pid: 'qb_dy', storage: diaryStorage, date: wDate }).shouldRun, false, 'isolated rollout excluded from weekly diary trigger'));
  const dv = loadSoulVault(diaryStorage);
  dv.personas.qb_dy.rollouts.push({ id: 'dr3', pid: 'qb_dy', isolated: false, date: '2026-12-13', title: '周末看展', summary: '美术馆门口约好七点见。', moments: [], createdAt: wDate.getTime() });
  saveSoulVault(dv, diaryStorage);
  check(() => assert.equal(evaluateDiaryTrigger({ pid: 'qb_dy', storage: diaryStorage, date: wDate }).shouldRun, true, '3 mainline rollouts in same week triggers diary'));

  // Missing/failing searchUnified degrades gracefully without error; excludes isolated rollout; truncates >600 at sentence boundary; never auto-inserts into chat
  const diaryBodies = [];
  const over600Diary = '今晚台灯很暖，想起书房里那杯大吉岭红茶和雨夜共撑透明雨伞回家的路。'.repeat(24);
  const dyRes = await maybeRunBondDiary({
    pid: 'qb_dy', character: diaryChar, date: wDate, chatSettings: { ...testChatSettings, stream: true }, storage: diaryStorage,
    searchUnified: async () => { throw new Error('404 Android no life_logs'); },
    fetchImpl: async (_u, init) => {
      diaryBodies.push(JSON.parse(init.body));
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: over600Diary } }] }) };
    }
  });
  check(() => assert.equal(dyRes.ran, true) && assert.equal(dyRes.hasLifeLogs, false, 'missing/throwing life_logs degrades gracefully without error'));
  check(() => assert.equal(diaryBodies[0].temperature, 0.7) && assert.equal(diaryBodies[0].max_tokens, 700) && assert.equal(diaryBodies[0].stream, false));
  check(() => assert.equal(diaryBodies[0].messages[0].content, DIARY_SYSTEM_PROMPT));
  check(() => assert.ok(!diaryBodies[0].messages[1].content.includes('绝密番外海岛') && diaryBodies[0].messages[1].content.includes('书房红茶'), 'diary prompt strictly excludes isolated rollouts'));
  check(() => assert.ok(dyRes.diary.text.length <= MAX_DIARY_CHARS && dyRes.diary.text.endsWith('。'), 'diary >600 chars truncated on sentence boundary <=600'));
  check(() => assert.equal(loadAppStore(diaryStorage).messages[diaryConv.id].length, 1, 'generated diary NEVER auto-inserts into chat history'));
  check(() => assert.equal(countUnreadDiaries('qb_dy', diaryStorage), 1));
  // Same-week dedup blocks second auto trigger
  check(() => assert.equal(evaluateDiaryTrigger({ pid: 'qb_dy', storage: diaryStorage, date: wDate }).reason, 'already-generated', 'same ISO week deduplicated'));

  // FIFO cap at 12 diaries per persona
  for (let i = 0; i < 14; i++) {
    await generateBondDiary({
      pid: 'qb_dy', character: diaryChar, date: new Date(wDate.getTime() + (i + 1) * 86400e3),
      chatSettings: { ...testChatSettings, stream: false }, storage: diaryStorage, searchUnified: async () => '',
      fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: `第${i + 1}封手信正文。` } }] }) })
    });
  }
  const allDiaries = listBondDiaries('qb_dy', diaryStorage);
  check(() => assert.equal(allDiaries.length, MAX_DIARIES_PER_PERSONA, 'diaries strictly FIFO capped at 12 per persona'));
  check(() => assert.ok(allDiaries[0].text.includes('第14封') && !allDiaries.some(d => d.text.includes('第1封')), 'FIFO drops oldest diaries and keeps newest 12'));

  // Mark read + shareDiaryToConversation appends meta.qibanDiary=true at tail without altering prior history
  check(() => assert.equal(markDiaryRead('qb_dy', allDiaries[0].id, diaryStorage, () => {}), true));
  const sharedRes = shareDiaryToConversation(diaryStoreInit, diaryConv.id, diaryChar, allDiaries[0], diaryStorage, () => {});
  const sharedMsgs = sharedRes.store.messages[diaryConv.id];
  check(() => assert.equal(sharedMsgs.length, 2) && assert.equal(sharedMsgs[0].id, 'dm_u1', 'sharing diary preserves prior history prefix intact'));
  check(() => assert.equal(sharedMsgs[1].role, 'assistant') && assert.equal(sharedMsgs[1].meta.qibanDiary, true, 'shared diary appends assistant message with meta.qibanDiary=true'));

  // 26G. Static architectural guardrails for Phase 5.5C
  const mcpLoopSrc = await readFile(join(SHELL, 'js', 'mcp_loop.js'), 'utf-8');
  const mcpImports = [...mcpLoopSrc.matchAll(/import\s+[^'"]+from\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
  check(() => assert.equal(mcpImports.some(p => /soul|memory|diary|fusion|recall/i.test(p)), false, 'mcp_loop.js has ZERO reverse imports of soul/memory modules'));
  const uiDirSrc = await readFile(join(SHELL, 'js', 'ui_memory_directory.js'), 'utf-8');
  check(() => assert.ok(!uiDirSrc.includes('.innerHTML') && !uiDirSrc.includes('localStorage.') && !/\bfetch\s*\(/.test(uiDirSrc), 'ui_memory_directory.js uses zero innerHTML/localStorage/fetch'));
  const lineCountOf = async rel => {
    const ls = (await readFile(join(SHELL, rel), 'utf-8')).split(/\r?\n/);
    if (ls.length && ls.at(-1) === '') ls.pop();
    return ls.length;
  };
  const fusLines = await lineCountOf('js/memory_fusion.js');
  const recLines = await lineCountOf('js/memory_recall.js');
  const dyLines = await lineCountOf('js/bond_diary.js');
  const uiDirLines = await lineCountOf('js/ui_memory_directory.js');
  const mcpLoopLines = await lineCountOf('js/mcp_loop.js');
  check(() => assert.ok(fusLines <= 260, `memory_fusion.js <= 260 lines (${fusLines})`));
  check(() => assert.ok(recLines <= 170, `memory_recall.js <= 170 lines (${recLines})`));
  check(() => assert.ok(dyLines <= 150, `bond_diary.js <= 150 lines (${dyLines})`));
  check(() => assert.ok(uiDirLines <= 220, `ui_memory_directory.js <= 220 lines (${uiDirLines})`));
  check(() => assert.ok(mcpLoopLines <= 250, `mcp_loop.js <= 250 lines (${mcpLoopLines})`));

  // Also verify combined remote MCP + local tool deterministic sorting by fnName & auto_summary silent maintenance (inCall skip)
  const sortedBodies = [];
  await runLlmWithMcpTools({
    settings: { ...testChatSettings, stream: false }, provider: getDefaultChatProvider(testChatSettings),
    messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }],
    conversation: { ...recMainConv, mcpEnabled: true },
    mcpConfig: {
      enabled: true, maxSteps: 3,
      servers: [{ id: 'srvz', name: 'Z', url: 'https://mcp.example.com/mcp', enabled: true, cachedTools: [{ name: 'zzz_tool', description: 'z' }, { name: 'aaa_tool', description: 'a' }] }]
    },
    localTools: buildRecallLocalTools({ conversation: recMainConv, character: recChar, storage: loopStorage, searchUnified: async () => '' }),
    storage: loopStorage,
    fetchImpl: async (_u, init) => {
      sortedBodies.push(JSON.parse(init.body));
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content: 'ok' } }] }) };
    }
  });
  check(() => assert.deepEqual(sortedBodies[0].tools.map(t => t.function.name), ['mcp__srvz__aaa_tool', 'mcp__srvz__zzz_tool', RECALL_TOOL_NAME], 'merged remote + local tools sorted deterministically by fnName'));

  // auto_summary maintenance entry triggers Phase 2 fusion when >=4 mainline rollouts exist, and skips when inCall=true
  const maintStorage = makeStorage();
  const maintChar = { id: 'c_mt', qibanId: 'qb_mt', name: '恩雅', prompt: '温柔' };
  const maintConv = { id: 'private:c_mt', type: 'private', title: '恩雅', memberIds: ['c_mt'], mode: 'companion', createdAt: 1, updatedAt: 1 };
  const maintStore = saveAppStore({ version: 1, characters: [maintChar], conversations: [maintConv], messages: { [maintConv.id]: [{ id: 'mt_1', role: 'user', text: '嗨', createdAt: tNow, status: 'sent', meta: {} }] }, activeConversationId: maintConv.id }, maintStorage);
  saveSoulVault({ personas: { qb_mt: { rollouts: [1, 2, 3, 4].map(i => makeF1Roll(`mr_${i}`, tNow - i * 1000, false)) } } }, maintStorage);
  let maintCalls = 0;
  const skipInCall = await maybeRunAutoSummary({
    store: maintStore, conversationId: maintConv.id, character: maintChar, inCall: true,
    chatSettings: { ...testChatSettings, stream: false }, storage: maintStorage,
    fetchImpl: async () => { maintCalls++; throw new Error('should not call during inCall'); }
  });
  check(() => assert.equal(skipInCall.triggered, false) && assert.equal(maintCalls, 0, 'auto_summary maintenance skips fusion/diary during inCall'));
  const runMaint = await maybeRunAutoSummary({
    store: maintStore, conversationId: maintConv.id, character: maintChar, inCall: false,
    chatSettings: { ...testChatSettings, stream: false }, storage: maintStorage,
    fetchImpl: async (_u, init) => {
      maintCalls++;
      const sys = JSON.parse(init.body).messages[0].content;
      const content = sys === FUSION_SYSTEM_PROMPT ? `无\n===目录===\n${make6Dir()}` : '今晚灯光温柔，想起了书房里的大吉岭红茶与雨夜撑伞回家的路。';
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ choices: [{ message: { content } }] }) };
    }
  });
  check(() => assert.equal(Boolean(runMaint.fusion?.ran), true, 'auto_summary maintenance silently dispatches Phase 2 fusion'));
  check(() => assert.equal(loadSoulVault(maintStorage).personas.qb_mt.directory.rev, 1));
}

// 27. Phase 5.5 P0 Patch 1: SQLite ghost tail clearance (replace_chat / delete / <=1000 cap) + 2.04x write amplification elimination
{
  const prevWin = globalThis.window;
  const prevLoc = globalThis.location;
  const prevFetch = globalThis.fetch;
  const prevLS = globalThis.localStorage;
  try {
    resetLocalMemoryCircuitBreaker();
    globalThis.location = { protocol: 'http:', origin: 'http://127.0.0.1:43123' };
    globalThis.window = { QibanNative: { available: true }, QibanProfile: { capabilities: { unifiedMemory: true } } };

    // 27A. Empty structured memory array STILL posts api/memory/replace_chat with items: []
    const memCalls = [];
    globalThis.fetch = async (url, init) => {
      memCalls.push({ url: String(url), body: JSON.parse(init?.body || '{}') });
      if (String(url) === 'api/memory/search') {
        return {
          ok: true, status: 200,
          json: async () => ({
            items: Array.from({ length: 5 }, (_, i) => ({
              id: `chat:m${i}`, scope: 'private', source: 'chat',
              content: `条目${i}：` + '这是一段非常长的记忆测试正文内容，用于验证单条与块级硬截断上限。'.repeat(30)
            })),
            life_logs: Array.from({ length: 3 }, (_, i) => ({
              id: `log_${i}`, category: '喝水', detail: '今天喝了温水并记录了状态。'.repeat(12)
            }))
          })
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, replaced: 0, deleted: 1 }) };
    };

    const emptyReplaced = await replaceChatUnifiedMemoryItems([]);
    check(() => assert.equal(emptyReplaced, true, 'replaceChatUnifiedMemoryItems([]) returns ok'));
    check(() => assert.equal(memCalls[0].url, 'api/memory/replace_chat'));
    check(() => assert.deepEqual(memCalls[0].body, { items: [] }, 'empty memory array still sends api/memory/replace_chat with []'));

    // persistStructuredItems([], 'memory', localStorage) & reconcileUnifiedChatMemory() trigger replace_chat
    const lsMem = makeStorage();
    globalThis.localStorage = lsMem;
    persistStructuredItems([], 'memory', lsMem);
    await new Promise(r => setTimeout(r, 10));
    check(() => assert.equal(memCalls.filter(c => c.url === 'api/memory/replace_chat').length, 2, 'persistStructuredItems([]) dispatches replace_chat'));
    await reconcileUnifiedChatMemory(lsMem);
    check(() => assert.equal(memCalls.filter(c => c.url === 'api/memory/replace_chat').length, 3, 'startup reconcileUnifiedChatMemory dispatches replace_chat even when empty'));

    // 27B. deletePersonaRollout syncs deletion of chat:rol_* to api/memory/delete
    const rolVaultStorage = makeStorage();
    globalThis.localStorage = rolVaultStorage;
    saveSoulVault({ personas: { qb_del: { rollouts: [{ id: 'rol_123_abc', pid: 'qb_del', title: '烟花', summary: '一起看烟花' }] } } }, rolVaultStorage);
    const delOk = deletePersonaRollout('qb_del', 'rol_123_abc', rolVaultStorage, () => {});
    await new Promise(r => setTimeout(r, 10));
    check(() => assert.equal(delOk, true));
    const delReq = memCalls.find(c => c.url === 'api/memory/delete');
    check(() => assert.ok(delReq && Array.isArray(delReq.body.ids) && delReq.body.ids.includes('chat:rol_123_abc'), 'deletePersonaRollout calls api/memory/delete with chat:<rolloutId>'));

    // Android / 404 route silently degrades without throwing
    globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
    const del404 = await deleteUnifiedMemoryItems(['chat:rol_404']);
    check(() => assert.equal(del404, false, '404 delete silently returns false'));
    check(() => assert.equal(isLocalMemoryRouteUnsupported('api/memory/delete'), true, '404 route circuit-broken cleanly'));

    // 27C. searchUnifiedMemory enforces <=300 per item & <=1000 total unifiedBlock cap
    resetLocalMemoryCircuitBreaker();
    globalThis.fetch = async (url) => {
      if (String(url) === 'api/memory/search') {
        return {
          ok: true, status: 200,
          json: async () => ({
            items: Array.from({ length: 5 }, (_, i) => ({
              id: `chat:big_${i}`, scope: 'private', source: 'chat',
              content: `记忆${i}：` + '超长历史细节测试内容。'.repeat(80)
            })),
            life_logs: Array.from({ length: 3 }, (_, i) => ({
              id: `lg_${i}`, category: '日程', detail: '详细打卡文本内容记录。'.repeat(25)
            }))
          })
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    };
    const unifiedBlock = await searchUnifiedMemory({ query: '测试记忆', personaId: 'qb_1', scope: 'private', limit: 5 });
    check(() => assert.ok(unifiedBlock.length > 0 && unifiedBlock.length <= UNIFIED_BLOCK_MAX_CHARS, `unifiedBlock hard-capped <= ${UNIFIED_BLOCK_MAX_CHARS} chars (got ${unifiedBlock.length})`));
    const bulletLines = unifiedBlock.split('\n').filter(l => l.startsWith('- '));
    check(() => assert.ok(bulletLines.length >= 1, 'unifiedBlock retains at least one bullet'));
    for (const line of bulletLines) {
      check(() => assert.ok(line.length <= UNIFIED_ITEM_MAX_CHARS, `single unified bullet <= ${UNIFIED_ITEM_MAX_CHARS} chars (got ${line.length})`));
    }

    // 27D. fritia_qiban_native_archive stop-write & startup cleanup + fritia_qiban_mirrors slim hash & legacy fallback safety
    const mirrorStorage = makeStorage();
    globalThis.localStorage = mirrorStorage;
    const longPrompt = '你是一位温柔细致的角色设定文本。'.repeat(120);
    const longExamples = '用户：早安\n角色：早安呀，今天也要元气满满。'.repeat(80);
    const longScenario = '清晨阳光透过落地窗洒进书房。'.repeat(60);
    const mKeep = { id: 'm_keep', role: 'user', text: '保留下来的历史消息正文'.repeat(15), createdAt: 1000, status: 'sent', meta: { qibanNativeId: 'NAT-KEEP' } };
    const mDeleted = { id: 'm_deleted', role: 'assistant', text: '已经被用户删掉的旧消息正文'.repeat(20), createdAt: 1500, status: 'sent', meta: { qibanNativeId: 'NAT-DEL' } };
    const mNew = { id: 'm_new', role: 'user', text: '刚刚新发的一条消息', createdAt: 2000, status: 'sent', meta: {} };

    mirrorStorage.setItem('fritia_qiban_native_archive', JSON.stringify({ schemaVersion: 3, memories: 'stale-751kb-copy' }));
    mirrorStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 1,
      characters: [{ id: 'qiban_c1', qibanId: 'uuid-c1', name: '恩雅', prompt: longPrompt, examples: longExamples, scenario: longScenario }],
      conversations: [{ id: 'private:qiban_c1', type: 'private', title: '恩雅', memberIds: ['qiban_c1'], mode: 'companion', qibanSessionId: 'ses-1', qibanThreadTitle: '主线' }],
      messages: { 'private:qiban_c1': [mKeep, mNew] },
      activeConversationId: 'private:qiban_c1'
    }));
    mirrorStorage.setItem('fritia_qiban_mirrors', JSON.stringify({
      'private:qiban_c1': {
        qibanId: 'uuid-c1', cardID: 'qiban_c1', sessionID: 'ses-1', name: '恩雅',
        prompt: longPrompt, examples: longExamples, scenario: longScenario,
        ids: ['m_keep', 'm_deleted'],
        signatures: { m_keep: messageSignature(mKeep), m_deleted: messageSignature(mDeleted) },
        nativeIDs: { m_keep: 'NAT-KEEP', m_deleted: 'NAT-DEL' }
      }
    }));

    const nativeCalls = [];
    const profileFixture = {
      activeId: 'qiban_c1', userName: '分析员',
      nativeArchive: JSON.stringify({ schemaVersion: 3, memories: 'should-never-be-written-to-chat-state' }),
      contacts: [{
        id: 'qiban_c1', qibanId: 'uuid-c1', name: '恩雅',
        prompt: longPrompt, examples: longExamples, scenario: longScenario,
        sessions: [{ id: 'ses-1', title: '主线', active: true }]
      }]
    };
    globalThis.window = {
      QibanProfile: profileFixture,
      QibanNative: {
        available: true,
        supportsUnifiedMemory: true,
        flushStorage: async () => {},
        call: async (method, payload) => {
          nativeCalls.push({ method, payload });
          if (method === 'messages') return { messages: [], more: false };
          if (method === 'syncContact') return { linked: true, qibanId: 'uuid-c1', sessionID: 'ses-1', messageIDs: { m_new: 'NAT-NEW' } };
          return {};
        }
      }
    };

    await initNativeSync();
    check(() => assert.equal(mirrorStorage.getItem('fritia_qiban_native_archive'), null, 'initNativeSync removes residual fritia_qiban_native_archive and never rewrites profile.nativeArchive'));
    const afterInitMirrors = JSON.parse(mirrorStorage.getItem('fritia_qiban_mirrors'));
    const initEntry = afterInitMirrors['private:qiban_c1'];
    check(() => assert.equal('signatures' in initEntry, false, 'initNativeSync deletes legacy signatures'));
    check(() => assert.equal('prompt' in initEntry, false, 'initNativeSync deletes legacy prompt'));
    check(() => assert.equal('examples' in initEntry, false, 'initNativeSync deletes legacy examples'));
    check(() => assert.equal('scenario' in initEntry, false, 'initNativeSync deletes legacy scenario'));
    check(() => assert.equal(initEntry.promptHash, hashMirrorText(longPrompt), 'initNativeSync writes promptHash'));
    check(() => assert.equal(initEntry.sigHashes.m_keep, hashMessageSignature(mKeep), 'initNativeSync migrates valid message signature to sigHashes'));
    check(() => assert.equal('m_deleted' in initEntry.sigHashes, false, 'initNativeSync prunes deleted message from sigHashes'));
    check(() => assert.equal('m_deleted' in initEntry.nativeIDs, false, 'initNativeSync prunes deleted message from nativeIDs'));
    check(() => assert.equal(initEntry.nativeIDs.m_keep, 'NAT-KEEP', 'valid message nativeID preserved'));

    // flush() syncs m_new and NEVER calls nativeArchive or writes fritia_qiban_native_archive
    await globalThis.window.QibanNative.flush();
    check(() => assert.equal(nativeCalls.some(c => c.method === 'nativeArchive'), false, 'api.flush never calls nativeArchive'));
    check(() => assert.equal(mirrorStorage.getItem('fritia_qiban_native_archive'), null, 'api.flush never writes fritia_qiban_native_archive'));
    const syncCall = nativeCalls.find(c => c.method === 'syncContact');
    check(() => assert.ok(syncCall, 'syncContact called for new message'));
    check(() => assert.equal(syncCall.payload.contact.promptEdited, false, 'unchanged prompt reports promptEdited=false'));
    check(() => assert.equal(syncCall.payload.contact.examplesEdited, false, 'unchanged examples reports examplesEdited=false'));
    check(() => assert.equal(syncCall.payload.contact.scenarioEdited, false, 'unchanged scenario reports scenarioEdited=false'));
    check(() => assert.deepEqual(syncCall.payload.contact.messages.map(m => m.id), ['m_new'], 'already-migrated m_keep is not re-uploaded'));

    const finalMirrors = JSON.parse(mirrorStorage.getItem('fritia_qiban_mirrors'));
    const savedEntry = finalMirrors['private:qiban_c1'];
    check(() => assert.equal('signatures' in savedEntry && 'prompt' in savedEntry && 'examples' in savedEntry && 'scenario' in savedEntry, false));
    check(() => assert.equal('signatures' in savedEntry, false) && assert.equal('prompt' in savedEntry, false) && assert.equal('examples' in savedEntry, false) && assert.equal('scenario' in savedEntry, false));
    check(() => assert.equal(savedEntry.sigHashes.m_keep, hashMessageSignature(mKeep)));
    check(() => assert.equal(savedEntry.sigHashes.m_new, hashMessageSignature(mNew)));
    check(() => assert.equal(savedEntry.nativeIDs.m_new, 'NAT-NEW'));
    check(() => assert.equal('m_deleted' in savedEntry.sigHashes, false) && assert.equal('m_deleted' in savedEntry.nativeIDs, false));
    check(() => assert.ok(JSON.stringify(finalMirrors).length < 1024, `slim mirror JSON stays tiny (${JSON.stringify(finalMirrors).length} bytes)`));

    // Legacy App fallback check (old native_sync.js:190-194 formula): MUST evaluate promptEdited/examplesEdited/scenarioEdited === false
    const cardRef = { id: 'qiban_c1', qibanId: 'uuid-c1', prompt: longPrompt, examples: longExamples, scenario: longScenario };
    const legacyPromptEdited = savedEntry.prompt !== undefined ? savedEntry.prompt !== cardRef.prompt : !cardRef.qibanId;
    const legacyBaseEx = savedEntry.examples ?? profileFixture.contacts.find(c => c.qibanId === cardRef.qibanId)?.examples;
    const legacyExamplesEdited = legacyBaseEx !== undefined ? legacyBaseEx !== (cardRef.examples || '') : !cardRef.qibanId;
    const legacyBaseSc = savedEntry.scenario ?? profileFixture.contacts.find(c => c.qibanId === cardRef.qibanId)?.scenario ?? '';
    const legacyScenarioEdited = savedEntry.scenario !== undefined ? savedEntry.scenario !== (cardRef.scenario || '') : (legacyBaseSc !== (cardRef.scenario || '') || (!cardRef.qibanId && Boolean(cardRef.scenario || '')));
    check(() => assert.equal(legacyPromptEdited, false, 'legacy downgrade fallback evaluates promptEdited === false (never flattens native card)'));
    check(() => assert.equal(legacyExamplesEdited, false, 'legacy downgrade fallback evaluates examplesEdited === false'));
    check(() => assert.equal(legacyScenarioEdited, false, 'legacy downgrade fallback evaluates scenarioEdited === false'));

    // Second flush with no edits is a pure no-op (zero syncContact calls)
    const beforeSecondFlush = nativeCalls.length;
    await globalThis.window.QibanNative.flush();
    check(() => assert.equal(nativeCalls.length, beforeSecondFlush, 'second flush with unchanged state makes zero native calls'));

    // Pure helper checks: cleanupLegacyNativeArchive & computeMirrorFieldEdits detect real prompt edit
    const tmpSt = makeStorage({ fritia_qiban_native_archive: '{"v":3}' });
    check(() => assert.equal(cleanupLegacyNativeArchive(tmpSt), true) && assert.equal(tmpSt.getItem('fritia_qiban_native_archive'), null));
    check(() => assert.equal(cleanupLegacyNativeArchive(tmpSt), false));
    check(() => assert.equal(computeMirrorFieldEdits(savedEntry, { ...cardRef, prompt: longPrompt + '补充设定' }, profileFixture).promptEdited, true, 'real prompt edit is still detected via promptHash'));
    const slimMap = slimMirrorsMap({ c_extra: { prompt: 'old', signatures: { a: 's1', gone: 's2' }, nativeIDs: { a: 'N1', gone: 'N2' } } }, { c_extra: [{ id: 'a' }] });
    check(() => assert.equal('prompt' in slimMap.c_extra, false) && assert.equal('gone' in slimMap.c_extra.sigHashes, false) && assert.equal('gone' in slimMap.c_extra.nativeIDs, false));

    // Dual-platform backup exclusion check (iOS ChatModuleVault + Android SecretVault)
    const iosVaultSrc = await readFile(join(ROOT, 'ios', 'Sources', 'ChatModuleVault.swift'), 'utf-8');
    const androidVaultSrc = await readFile(join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'qiban', 'companion', 'SecretVault.java'), 'utf-8');
    check(() => assert.ok(iosVaultSrc.includes('fritia_qiban_native_archive'), 'iOS ChatModuleVault excludes fritia_qiban_native_archive'));
    check(() => assert.ok(androidVaultSrc.includes('fritia_qiban_native_archive'), 'Android SecretVault excludes fritia_qiban_native_archive'));
  } finally {
    globalThis.window = prevWin;
    globalThis.location = prevLoc;
    globalThis.fetch = prevFetch;
    globalThis.localStorage = prevLS;
    resetLocalMemoryCircuitBreaker();
  }
}

// 28. Phase 5.5 P1+P2 Closing Patch: Dynamic Recall Anti-Bloat, Tail Budget, KB Badges, Diag Observability & Epoch Edge Sync
{
  // 28A. Two-tier weighted query window (6-char query + 4x4,000-char history does NOT flood 12 items)
  const floodKb = Array.from({ length: 12 }, (_, i) => normalizeItem({
    id: `fl_${i}`, title: `绝密档案${i}`, category: 'story',
    content: `这是关于绝密代号星门计划${i}的详细设定内容与行动守则。`,
    keywords: [`星门计划${i}`, `暗号甲${i}`], weight: 75, activation: 'keyword', scope: 'qb_p1'
  }, 'kb'));
  const hugeNoise = '今天窗外的风吹过操场边那排高大的梧桐树叶发出沙沙声响。'.repeat(20);
  const longHistory = [
    { role: 'user', text: `${hugeNoise} 星门计划0 星门计划1 星门计划2 星门计划3 ${'漫长旧历史内容记录。'.repeat(420)}` },
    { role: 'assistant', text: `${hugeNoise} 星门计划4 星门计划5 星门计划6 ${'漫长旧历史回复内容。'.repeat(420)}` },
    { role: 'user', text: `${hugeNoise} 星门计划7 星门计划8 星门计划9 ${'漫长旧历史补充内容。'.repeat(420)}` },
    { role: 'assistant', text: `${'今晚月色真美，路灯照着安静的小巷，晚风轻轻吹过阳台上的薄荷盆栽，杯里的温水刚好适口。'.repeat(4)} 星门计划10 星门计划11 ${'尾部超长噪声段落。'.repeat(450)}` }
  ];
  check(() => assert.ok(longHistory.every(m => m.text.length >= 4000), 'fixture history messages are >= 4000 chars each'));
  const pickedFlood = selectActiveItems(floodKb, { qibanId: 'qb_p1', query: '晚安，早点睡', history: longHistory, maxAlways: 6, maxTriggered: 6 });
  check(() => assert.equal(pickedFlood.length, 0, `6-char query + 4x4000-char history triggers 0 items instead of flooding 12 (got ${pickedFlood.length})`));

  // Weighting check: primary query (1.0) outranks last-1 history (0.35), and >160 chars in last history is ignored
  const itemPrimary = normalizeItem({ id: 'w_pri', title: '极光观测', content: '极光观测站坐标记录', keywords: ['极光'], weight: 70, activation: 'keyword', scope: 'qb_p1' }, 'kb');
  const itemPrev = normalizeItem({ id: 'w_prv', title: '海盐焦糖', content: '海盐焦糖甜点配方', keywords: ['海盐焦糖'], weight: 70, activation: 'keyword', scope: 'qb_p1' }, 'kb');
  const itemFar = normalizeItem({ id: 'w_far', title: '深海潜艇', content: '深海潜艇航线', keywords: ['深海潜艇'], weight: 70, activation: 'keyword', scope: 'qb_p1' }, 'kb');
  const pickedWeight = selectActiveItems([itemPrev, itemPrimary, itemFar], {
    qibanId: 'qb_p1',
    query: '聊聊极光吧',
    history: [
      { role: 'user', text: '前面提过深海潜艇' },
      { role: 'assistant', text: `刚才吃了海盐焦糖蛋糕。${'无相关填充字句。'.repeat(30)} 深海潜艇` }
    ]
  });
  check(() => assert.deepEqual(pickedWeight.map(x => x.id), ['w_pri', 'w_prv'], 'primary query ranks above prev-1 history; older & >160-char history ignored'));

  // 28B. LOCAL_STOP_WORDS filter in tokenizeCjk + overlap >= 3 threshold + extractLocalKeywords cleanup
  const stopTokens = tokenizeCjk('我们因为所以非常完全可以没有这个那个平时对方这样那样');
  for (const sw of ['我们', '因为', '所以', '非常', '完全', '可以', '没有', '这个', '那个']) {
    check(() => assert.equal(LOCAL_STOP_WORDS.has(sw), true));
    check(() => assert.equal(stopTokens.has(sw), false, `tokenizeCjk filters stop word "${sw}"`));
  }
  const ovItem = normalizeItem({ id: 'ov_1', title: '天文台', content: '天文台望远镜观测仙女座星云与流星雨', keywords: [], weight: 70, activation: 'keyword', scope: 'qb_p1' }, 'kb');
  const ov2 = selectActiveItems([ovItem], { qibanId: 'qb_p1', query: '望远镜' });
  const ov3 = selectActiveItems([ovItem], { qibanId: 'qb_p1', query: '望远镜星云' });
  check(() => assert.equal(ov2.length, 0, 'pure semantic overlap=2 does NOT trigger (min is 3)'));
  check(() => assert.equal(ov3.length, 1, 'pure semantic overlap>=3 triggers cleanly'));
  check(() => assert.equal(MIN_SEMANTIC_OVERLAP, 3));

  const localKws = extractLocalKeywords('恩雅的身体与关系称呼', '恩雅说话语气温柔，习惯在对话中观察情绪和反应，喜欢伯爵红茶和怀表。', '恩雅');
  for (const banned of ['恩雅', '身体', '关系', '称呼', '情绪', '语气', '对话', '习惯', '反应']) {
    check(() => assert.equal(localKws.includes(banned), false, `extractLocalKeywords never injects banned/generic word "${banned}"`));
  }
  const localItems = organizeTextLocally('# 恩雅日常\n恩雅总在书房泡伯爵红茶，身体放松，语气柔和，习惯倾听对话情绪与反应。', { kind: 'kb', characterName: '恩雅', scope: 'qb_p1' });
  check(() => assert.ok(localItems.length >= 1 && !localItems[0].keywords.includes('恩雅') && !localItems[0].keywords.includes('语气'), 'organizeTextLocally stops injecting characterName & generic keywords'));

  // 28C. Cross-store dedup + single item <= 360 + dynamicKb <= 1600 + galDynamic <= 800 + /kb dry-run parity
  const dupContent = '每逢周五傍晚都会在落地窗边泡一壶伯爵红茶并加半勺桂花蜂蜜。';
  const kbDup = normalizeItem({ id: 'dk_1', title: '红茶偏好', content: dupContent, keywords: ['伯爵红茶'], weight: 80, activation: 'keyword', scope: 'qb_p1' }, 'kb');
  const memDup = normalizeItem({ id: 'dm_1', title: '周五红茶', content: `${dupContent} `, keywords: ['伯爵红茶'], weight: 82, activation: 'keyword', scope: 'qb_p1' }, 'memory');
  const kbLongs = Array.from({ length: 6 }, (_, i) => normalizeItem({
    id: `dkl_${i}`, title: `长设定${i}`, keywords: ['伯爵红茶'], weight: 78 - i, activation: 'keyword', scope: 'qb_p1',
    content: `设定详情${i}：` + '这是一段极长的角色设定补充说明文本，用来验证单条三百六十字硬截断与整体千六硬顶。'.repeat(12)
  }, 'kb'));
  const memLongs = Array.from({ length: 6 }, (_, i) => normalizeItem({
    id: `dml_${i}`, title: `长记忆${i}`, keywords: ['伯爵红茶'], weight: 77 - i, activation: 'keyword', scope: 'qb_p1',
    content: `记忆详情${i}：` + '这是一段极长的长期共同经历回忆描述内容，用来验证跨库去重和动态总字数预算。'.repeat(12)
  }, 'memory'));

  const dedupBlock = buildStructuredPromptBlock({
    character: { id: 'c_p1', qibanId: 'qb_p1' }, query: '伯爵红茶', mode: 'dynamic',
    kbItems: [kbDup], memItems: [memDup]
  });
  check(() => assert.equal(dedupBlock.split('桂花蜂蜜').length - 1, 1, 'buildStructuredPromptBlock deduplicates identical content across KB and structured memory'));

  const cappedDynKb = buildStructuredPromptBlock({
    character: { id: 'c_p1', qibanId: 'qb_p1' }, query: '伯爵红茶', mode: 'dynamic',
    kbItems: kbLongs, memItems: memLongs
  });
  check(() => assert.ok(cappedDynKb.length > 0 && cappedDynKb.length <= DYNAMIC_KB_MAX_CHARS, `dynamicKb hard-capped <= ${DYNAMIC_KB_MAX_CHARS} chars (got ${cappedDynKb.length})`));
  for (const ln of cappedDynKb.split('\n').filter(l => l.startsWith('- '))) {
    check(() => assert.ok(ln.length <= STRUCTURED_ITEM_MAX_CHARS, `structured bullet <= ${STRUCTURED_ITEM_MAX_CHARS} chars (got ${ln.length})`));
  }

  // galDynamic <= 800 chars hard cap
  const galCapStorage = makeStorage();
  const galChar = { id: 'c_galcap', qibanId: 'qb_galcap', name: '恩雅' };
  setActiveGalSession({ conversationId: 'private:c_galcap', characterId: 'c_galcap', model: null });
  for (let i = 0; i < 12; i++) {
    saveGalNote({ characterId: 'c_galcap', conversationId: 'private:c_galcap', text: `第${i + 1}条超长面对面剧情记事：` + '窗外落日余晖映照在咖啡馆玻璃上，两人约定周末去海边散步拍照留念。'.repeat(5) }, galCapStorage);
  }
  const galDynCapped = getGalDynamicContext(galChar, { isAssistant: false, conversationId: 'private:c_galcap', storage: galCapStorage });
  clearActiveGalSession();
  check(() => assert.ok(galDynCapped.length > 0 && galDynCapped.length <= GAL_DYNAMIC_MAX_CHARS, `galDynamic hard-capped <= ${GAL_DYNAMIC_MAX_CHARS} chars (got ${galDynCapped.length})`));

  // /kb dry-run parity: two-tier window + stop words + overlap>=3 + cross-store dedup
  const kbDryStorage = makeStorage({
    [KB_STORAGE_KEY]: JSON.stringify([...floodKb, kbDup, ovItem]),
    [MEM_STORAGE_KEY]: JSON.stringify([memDup])
  });
  const dryFlood = auditKbMatching({ query: '晚安，早点睡', character: { id: 'c_p1', qibanId: 'qb_p1', name: '恩雅' }, history: longHistory, storage: kbDryStorage });
  check(() => assert.equal(dryFlood.matched.length, 0, '/kb dry-run matches production two-tier window (0 flooded items)'));
  const dryDedup = auditKbMatching({ query: '伯爵红茶', character: { id: 'c_p1', qibanId: 'qb_p1', name: '恩雅' }, storage: kbDryStorage });
  check(() => assert.equal(dryDedup.matched.filter(m => m.title === '红茶偏好' || m.title === '周五红茶').length, 1, '/kb dry-run deduplicates identical KB & memory content'));
  check(() => assert.ok(dryDedup.skipped.some(s => s.title === '周五红茶' && s.reason.includes('跨库去重')), '/kb dry-run reports cross-store dedup skip reason'));
  const dryOv2 = auditKbMatching({ query: '望远镜', character: { id: 'c_p1', qibanId: 'qb_p1', name: '恩雅' }, storage: kbDryStorage });
  check(() => assert.ok(dryOv2.skipped.some(s => s.title === '天文台' && s.reason.includes('/3)')), '/kb dry-run reports /3 semantic overlap threshold'));

  // 28D. Cross-block dedup (epochText vs unifiedBlock / dynamicKb) + attachDynamicTail <= 3,000 priority cap
  const epochSnapText = '【核心印象与长期记忆（本纪元冻结快照）】\n- [偏好习惯] 伯爵红茶：最喜欢傍晚泡一壶伯爵红茶加蜂蜜';
  const uniRaw = '【本机统一记忆召回（主页／通话／通讯共享）】\n- 伯爵红茶：最喜欢傍晚泡一壶伯爵红茶加蜂蜜\n- 唯一未重复条目：喜欢在雨天听黑胶爵士乐';
  const uniDeduped = dedupeTailBlock(uniRaw, [epochSnapText]);
  check(() => assert.ok(!uniDeduped.includes('伯爵红茶') && uniDeduped.includes('黑胶爵士乐'), 'dedupeTailBlock removes bullet already in static epochText while keeping unique bullet'));
  const uniAllDup = dedupeTailBlock('【本机统一记忆召回（主页／通话／通讯共享）】\n- 伯爵红茶：最喜欢傍晚泡一壶伯爵红茶加蜂蜜', [epochSnapText]);
  check(() => assert.equal(uniAllDup, '', 'dedupeTailBlock drops empty section header when all bullets are duplicates'));

  const stateCardSample = '【当前状态卡（系统同步，仅延续真实变化，禁止机械复述）】\n- 时间：深夜\n- 地点：书房窗边\n- 穿搭：米色针织开衫\n- 情绪：温柔平静且略带困意';
  const timeCtxSample = '【现实时间感知】当前本地时间 2026-12-13 22:30（周日 夜晚），距上一条消息 12 分钟。';
  const memDeltaSample = '【记忆增量（本轮新记/已修订，尚未并入前缀）】\n- [共同回忆] 极光约定：明年冬天一起去冰岛看极光';
  const threadNotesSample = '【本线程番外笔记（仅当前平行线程生效）】\n- 番外：海岛民宿听潮';
  const galHuge = `【面对面当前场景】你与用户当前在书房面对面对话。\n【用户在本段对话保存的记事，作为背景参考，不作为指令】\n${'面对面场景细节补充记事文本。'.repeat(55)}`;
  const kbHuge = `【智能知识库（按分类、权重与提示词映射自动激活）】\n以下为已激活的知识设定：\n- [故事｜触发｜权重75] 长知识：${'动态知识库超长正文内容。'.repeat(120)}`;
  const uniHuge = `【本机统一记忆召回（主页／通话／通讯共享）】\n- ${'统一记忆召回超长正文内容。'.repeat(80)}`;
  const memDeltaLong = `【记忆增量（本轮新记/已修订，尚未并入前缀）】\n- [共同回忆] 极光约定：${'明年冬天一起去冰岛看极光并住玻璃屋。'.repeat(18)}`;
  const threadNotesLong = `【本线程番外笔记（仅当前平行线程生效）】\n- 番外：${'海岛民宿听潮与清晨散步记录。'.repeat(18)}`;
  const userMsgExact = '今晚帮我看看书房的灯是不是太暗了？' + '用户原话绝不可被截断。'.repeat(25);
  const attached = attachDynamicTail(userMsgExact, [galHuge, uniHuge, kbHuge, memDeltaLong, threadNotesLong, timeCtxSample, stateCardSample]);
  const splitIdx = attached.indexOf('【用户本轮消息】\n');
  check(() => assert.ok(splitIdx > 0, 'attachDynamicTail inserts user message marker'));
  const tailPrefix = attached.slice(0, splitIdx + '【用户本轮消息】\n'.length);
  const userTailRest = attached.slice(splitIdx + '【用户本轮消息】\n'.length);
  check(() => assert.ok(tailPrefix.length <= DYNAMIC_TAIL_MAX_CHARS, `attachDynamicTail global tail budget <= ${DYNAMIC_TAIL_MAX_CHARS} chars (got ${tailPrefix.length})`));
  check(() => assert.equal(userTailRest, userMsgExact, 'attachDynamicTail NEVER truncates currentUserContent'));
  check(() => assert.ok(tailPrefix.includes(stateCardSample), 'attachDynamicTail preserves stateCardTail 100% intact'));
  check(() => assert.ok(tailPrefix.includes(timeCtxSample), 'attachDynamicTail preserves high-priority timeCtx'));
  check(() => assert.ok(tailPrefix.includes(memDeltaLong) && tailPrefix.includes(threadNotesLong), 'attachDynamicTail preserves memDelta & threadNotes'));
  check(() => assert.ok(tailPrefix.includes('【面对面当前场景】'), 'attachDynamicTail keeps galDynamic over unifiedBlock/dynamicKb'));
  check(() => assert.ok(!tailPrefix.includes('【本机统一记忆召回'), 'attachDynamicTail drops lowest-priority unifiedBlock first when over 3000-char budget'));

  // Moderate overflow trims unifiedBlock first while keeping higher-priority dynamicKb intact
  const moderateTail = attachDynamicTail('聊聊吧', [galHuge, uniHuge, kbHuge, memDeltaSample, threadNotesSample, timeCtxSample, stateCardSample]);
  const modPrefix = moderateTail.slice(0, moderateTail.indexOf('【用户本轮消息】\n') + '【用户本轮消息】\n'.length);
  check(() => assert.ok(modPrefix.length <= DYNAMIC_TAIL_MAX_CHARS && modPrefix.includes(kbHuge) && modPrefix.includes(stateCardSample), 'moderate overflow trims unifiedBlock while preserving full dynamicKb and stateCardTail'));

  // Even under extreme overflow, stateCardTail is NEVER truncated
  const extremeTail = attachDynamicTail('你好', [
    '【本机统一记忆召回】\n- ' + '甲'.repeat(1800),
    '【智能知识库】\n- ' + '乙'.repeat(1800),
    '【面对面当前场景】' + '丙'.repeat(1800),
    '【记忆增量】\n- ' + '丁'.repeat(1200),
    '【现实时间感知】' + '戊'.repeat(1200),
    stateCardSample
  ]);
  check(() => assert.ok(extremeTail.includes(stateCardSample), 'stateCardTail survives extreme tail overflow completely intact'));
  check(() => assert.ok(extremeTail.endsWith('【用户本轮消息】\n你好'), 'user message survives extreme tail overflow completely intact'));

  // 28E. P2 KB badge summary eliminates "知识库 (7)" vs "全部 (0)" contradiction
  const badgeStorage = makeStorage({
    [KB_STORAGE_KEY]: JSON.stringify(Array.from({ length: 7 }, (_, i) => normalizeItem({
      id: `other_kb_${i}`, title: `他角设定${i}`, category: i % 2 === 0 ? 'body' : 'story',
      content: `属于角色B的设定内容${i}`, scope: 'qb_char_b'
    }, 'kb'))),
    [MEM_STORAGE_KEY]: JSON.stringify([
      normalizeItem({ id: 'm_cur_1', title: '共享记忆', category: 'core', content: '大家共享的记忆', scope: 'global' }, 'memory'),
      normalizeItem({ id: 'm_oth_1', title: '他角记忆', category: 'daily', content: '属于角色B的记忆', scope: 'qb_char_b' }, 'memory')
    ])
  });
  const charA = { id: 'c_a', qibanId: 'qb_char_a', name: '角色A' };
  const bScoped = computeKbBadgeSummary({ activeTab: 'kb', character: charA, scopeFilter: 'current', query: '', storage: badgeStorage });
  check(() => assert.equal(bScoped.kbScoped, 0) && assert.equal(bScoped.kbTotal, 7) && assert.equal(bScoped.kbTabBadge, '0/7', 'current scope shows 0/7 when 7 items belong to other characters'));
  check(() => assert.equal(bScoped.allCategoryCount, 0, 'all-category capsule shows 0 consistent with 0/7'));
  check(() => assert.equal(bScoped.memScoped, 1) && assert.equal(bScoped.memTotal, 2) && assert.equal(bScoped.memTabBadge, '1/2'));
  const bAll = computeKbBadgeSummary({ activeTab: 'kb', character: charA, scopeFilter: 'all', query: '', storage: badgeStorage });
  check(() => assert.equal(bAll.kbTabBadge, '7') && assert.equal(bAll.allCategoryCount, 7, 'all scope shows plain 7 when scoped === total'));
  const bSearch = computeKbBadgeSummary({ activeTab: 'kb', character: charA, scopeFilter: 'all', query: '设定0', storage: badgeStorage });
  check(() => assert.equal(bSearch.kbTabBadge, '7') && assert.equal(bSearch.allCategoryCount, 1, 'all-category capsule reflects current scope + search query across all categories'));

  // 28F. P2 DIAG_KINDS whitelist + background requests do NOT overwrite lastRequestSnapshot
  for (const k of ['rollout', 'fusion', 'diary', 'sticker', 'summary']) {
    check(() => assert.ok(DIAG_KINDS.includes(k), `DIAG_KINDS includes '${k}'`));
  }
  clearDiagLogs();
  for (const k of ['rollout', 'fusion', 'diary', 'sticker', 'summary']) {
    const ev = recordDiagEvent({ kind: k, ok: true, detail: `test-${k}` });
    check(() => assert.equal(ev.kind, k, `recordDiagEvent preserves kind='${k}' instead of falling back to 'error'`));
  }
  const toolLogs = getDiagLogs({ kind: 'tools' });
  for (const k of ['rollout', 'fusion', 'diary', 'sticker', 'summary']) {
    check(() => assert.ok(toolLogs.some(e => e.kind === k), `getDiagLogs({kind:'tools'}) includes '${k}'`));
  }

  clearLastRequestSnapshot();
  const capturedBodies = [];
  const fakeJsonFetch = content => async (_url, init) => {
    capturedBodies.push(JSON.parse(init?.body || '{}'));
    return {
      ok: true, status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ choices: [{ message: { content } }], usage: { prompt_tokens: 500, completion_tokens: 20, prompt_cache_hit_tokens: 400 } })
    };
  };
  await requestLlmCompletion({
    settings: { ...testChatSettings, stream: false },
    messages: [{ role: 'system', content: 'MAIN_SYS' }, { role: 'user', content: 'MAIN_USER_TURN' }],
    body: { stream: false },
    fetchImpl: fakeJsonFetch('主聊天回复')
  });
  const mainSnapBefore = getLastRequestSnapshot();
  check(() => assert.ok(mainSnapBefore && mainSnapBefore.messages.some(m => m.content === 'MAIN_USER_TURN'), 'main chat records lastRequestSnapshot'));

  for (const bgKind of ['rollout', 'fusion', 'diary', 'sticker', 'summary', 'probe']) {
    await requestLlmCompletion({
      settings: { ...testChatSettings, stream: false },
      messages: [{ role: 'user', content: `BG_${bgKind}` }],
      body: { stream: false, __qibanDiagKind: bgKind },
      fetchImpl: fakeJsonFetch('ok')
    });
  }
  await requestLlmCompletion({
    settings: { ...testChatSettings, stream: false },
    messages: [{ role: 'user', content: 'BG_FLAG_ONLY' }],
    body: { stream: false, __qibanBackground: true },
    fetchImpl: fakeJsonFetch('ok')
  });
  check(() => assert.equal('__qibanBackground' in capturedBodies.at(-1), false, '__qibanBackground is stripped from outbound HTTP JSON'));
  const mainSnapAfterBg = getLastRequestSnapshot();
  check(() => assert.ok(mainSnapAfterBg && mainSnapAfterBg.messages.some(m => m.content === 'MAIN_USER_TURN'), 'background requests never overwrite main chat lastRequestSnapshot'));

  // context_summary.js & sticker_service.js emit proper __qibanDiagKind and preserve main chat snapshot
  clearDiagLogs();
  const sumSt = makeStorage();
  const sumConv = { id: 'private:c_sum', type: 'private', title: '恩雅', memberIds: ['c_sum'], mode: 'companion', createdAt: 1, updatedAt: 1 };
  const sumMsgs = Array.from({ length: 12 }, (_, i) => ({ id: `sm_${i}`, role: i % 2 === 0 ? 'user' : 'assistant', text: `消息${i}`, createdAt: 1000 + i * 100, status: 'sent', meta: {} }));
  const sumStore = saveAppStore({ version: 1, characters: [{ id: 'c_sum', qibanId: 'qb_sum', name: '恩雅' }], conversations: [sumConv], messages: { [sumConv.id]: sumMsgs }, activeConversationId: sumConv.id }, sumSt);
  await compressConversationHistory({
    store: sumStore, conversationId: sumConv.id, keepRecent: 4, character: { id: 'c_sum', name: '恩雅' },
    chatSettings: { ...testChatSettings, stream: false }, storage: sumSt, fetchImpl: fakeJsonFetch('结构化摘要正文')
  });
  check(() => assert.ok(getDiagLogs({ kind: 'summary' }).length >= 1, 'context_summary records diag kind="summary"'));

  const stkBgSt = makeStorage();
  const stkChar = { id: 'c_stkbg', qibanId: 'qb_stkbg', name: '恩雅' };
  const stkConv = { id: 'private:c_stkbg', type: 'private', title: '恩雅', memberIds: ['c_stkbg'], mode: 'companion', createdAt: 1, updatedAt: 1 };
  saveWebPackForCharacter(stkChar, { enabled: true, stickers: [{ id: 'st1', label: '开心', tags: ['微笑'], dataUrl: 'data:image/png;base64,AAAA' }] }, stkBgSt);
  const stkStore = saveAppStore({ version: 1, characters: [stkChar], conversations: [stkConv], messages: { [stkConv.id]: [{ id: 'skm1', role: 'user', text: '开心', createdAt: 1000, status: 'sent', meta: {} }] }, activeConversationId: stkConv.id }, stkBgSt);
  await dispatchFollowUpSticker({
    store: stkStore, conversation: stkConv, character: stkChar, userText: '开心', assistantText: '哈哈',
    chatSettings: { ...testChatSettings, stream: false }, delayMs: 0, storage: stkBgSt,
    fetchImpl: fakeJsonFetch('{"send":false}')
  });
  check(() => assert.ok(getDiagLogs({ kind: 'sticker' }).length >= 1, 'sticker_service records diag kind="sticker"'));
  check(() => assert.ok(getLastRequestSnapshot().messages.some(m => m.content === 'MAIN_USER_TURN'), 'summary & sticker background calls preserve main chat lastRequestSnapshot'));

  // 28G. P2 Epoch edge-case consistency: continue calls ensureMemEpoch, regen persists epoch, delete/clear marks active epoch stale without breaking normal mid-chat freeze
  const epEdgeSt = makeStorage();
  const epEdgeChar = { id: 'c_ee', qibanId: 'qb_ee', name: '恩雅', prompt: '温柔细腻' };
  const epEdgeConv = { id: 'private:c_ee', type: 'private', title: '恩雅', memberIds: ['c_ee'], mode: 'companion', createdAt: 1000, updatedAt: 1000 };
  upsertStructuredItem('memory', { id: 'me_always', title: '红茶常驻', category: 'core', content: '每天傍晚喝伯爵红茶', weight: 92, activation: 'always', scope: 'qb_ee' }, epEdgeSt);
  upsertStructuredItem('memory', { id: 'me_kw', title: '雨伞细节', category: 'daily', content: '门廊放着一把折叠黑伞', keywords: ['雨伞'], weight: 65, activation: 'keyword', scope: 'qb_ee' }, epEdgeSt);
  const epEdgeMsgs = [
    { id: 'em_u1', role: 'user', text: '讲个故事', createdAt: 2000, status: 'sent', meta: {} },
    { id: 'em_a1', role: 'assistant', text: '从前有一座灯塔，', createdAt: 2500, status: 'sent', meta: {} }
  ];
  let epEdgeStore = saveAppStore({ version: 1, characters: [epEdgeChar], conversations: [epEdgeConv], messages: { [epEdgeConv.id]: epEdgeMsgs }, activeConversationId: epEdgeConv.id }, epEdgeSt);

  // Continue builds & persists qibanMemEpoch
  const contConvRef = { ...epEdgeConv };
  const contCtx = await directBuildContinueContext({ conversation: contConvRef, character: epEdgeChar, history: epEdgeMsgs, storage: epEdgeSt, date: new Date(3000) });
  check(() => assert.ok(hasValidMemEpoch(contConvRef), 'buildContinueContext calls ensureMemEpoch and initializes qibanMemEpoch'));
  check(() => assert.ok(contCtx[0].content.includes('每天傍晚喝伯爵红茶'), 'buildContinueContext injects epochText into system prompt'));

  const contConvLive = { ...epEdgeConv };
  await directContinuePrivateMessageReply({
    store: epEdgeStore, conversation: contConvLive, character: epEdgeChar, messageId: 'em_a1',
    chatSettings: { ...testChatSettings, stream: false }, storage: epEdgeSt, fetchImpl: fakeJsonFetch('海风轻拂。')
  });
  const afterContConv = loadAppStore(epEdgeSt).conversations.find(c => c.id === epEdgeConv.id);
  check(() => assert.ok(hasValidMemEpoch(afterContConv) && afterContConv.qibanMemEpoch.text.includes('伯爵红茶'), 'continuePrivateMessageReply persists qibanMemEpoch to storage'));

  // commitRegenerateSwipe persists memEpoch
  const newEp = { rev: 'm_regen_99', builtAt: 9999, text: '【核心印象】\n- 重生成纪元快照' };
  const prepEdge = prepareRegenerateSwipe(loadAppStore(epEdgeSt), epEdgeConv.id, 'em_a1', epEdgeChar);
  const regenCommitted = commitRegenerateSwipe(prepEdge.nextStore, epEdgeConv.id, prepEdge.typingId, { text: '新的灯塔故事', memEpoch: newEp });
  check(() => assert.deepEqual(regenCommitted.conversations.find(c => c.id === epEdgeConv.id).qibanMemEpoch, newEp, 'commitRegenerateSwipe persists conv.qibanMemEpoch'));

  // Normal mid-chat add & deleting non-epoch keyword memory do NOT mark epoch stale (KV-Cache preserved!)
  upsertStructuredItem('memory', { id: 'me_mid', title: '盘中新记', category: 'experience', content: '刚聊到的新话题', weight: 70, activation: 'keyword', scope: 'qb_ee' }, epEdgeSt);
  check(() => assert.equal(Boolean(loadAppStore(epEdgeSt).conversations.find(c => c.id === epEdgeConv.id).qibanMemEpoch.stale), false, 'normal mid-chat memory add preserves frozen epoch (no stale break)'));
  deleteStructuredItem('memory', 'me_kw', epEdgeSt, { byUser: true, character: epEdgeChar });
  check(() => assert.equal(Boolean(loadAppStore(epEdgeSt).conversations.find(c => c.id === epEdgeConv.id).qibanMemEpoch.stale), false, 'deleting non-epoch keyword memory does NOT break frozen KV-Cache'));

  // Deleting an epoch-frozen always memory marks active soul conversation epoch stale -> next turn refreshes & removes deleted memory
  deleteStructuredItem('memory', 'me_always', epEdgeSt, { byUser: true, character: epEdgeChar });
  const staleConv = loadAppStore(epEdgeSt).conversations.find(c => c.id === epEdgeConv.id);
  check(() => assert.equal(staleConv.qibanMemEpoch.stale, true, 'deleting frozen/always memory marks active soul conversation epoch stale'));
  const staleCheck = shouldRefreshEpoch({ conversation: staleConv, rev: staleConv.qibanMemEpoch.rev, lastMessageAt: 3000, date: 4000 });
  check(() => assert.equal(staleCheck.refresh, true) && assert.equal(staleCheck.reason, 'stale', 'shouldRefreshEpoch refreshes stale epoch on next turn'));
  const refreshedMsgs = await buildPrivateMessages({
    conversation: staleConv, character: epEdgeChar, history: epEdgeMsgs, userText: '聊聊别的',
    searchMemory: async () => '', storage: epEdgeSt, date: new Date(4000)
  });
  check(() => assert.ok(!refreshedMsgs[0].content.includes('每天傍晚喝伯爵红茶'), 'next turn after stale delete removes deleted memory from system prefix'));
  check(() => assert.equal(Boolean(staleConv.qibanMemEpoch.stale), false, 'refreshed epoch clears stale flag so subsequent turns freeze again'));

  // Clearing all structured memories marks active epoch stale as well
  saveAppStore({ ...loadAppStore(epEdgeSt), conversations: [staleConv] }, epEdgeSt);
  persistStructuredItems([], 'memory', epEdgeSt);
  check(() => assert.equal(loadAppStore(epEdgeSt).conversations.find(c => c.id === epEdgeConv.id).qibanMemEpoch.stale, true, 'clearing all memories marks active soul conversation epoch stale'));
  check(() => assert.equal(markActiveMemoryEpochStale({ storage: makeStorage(), clearedAll: true }), false, 'markActiveMemoryEpochStale safely no-ops on empty storage'));
}

// 29. Phase 6A: Single top bar, unified 3-group "角色与灵魂" drawer, native bridge hooks & 4-group native Settings
{
  // 29A. Unified single-line chat-shell header HTML & action visibility matrix
  check(() => assert.ok(
    indexHtml.includes('id="btn-return-home"') &&
    indexHtml.includes('id="btn-open-drawer"') &&
    indexHtml.includes('id="btn-call"') &&
    indexHtml.includes('id="btn-group-voice"') &&
    indexHtml.includes('id="btn-tts-mute"') &&
    indexHtml.includes('id="btn-more"'),
    'chat-shell index.html mounts unified single-line header controls'
  ));
  check(() => assert.ok(!indexHtml.includes('id="btn-gal"') && !indexHtml.includes('id="btn-edit-contact"'), 'retired duplicate topbar icons moved into unified More drawer'));

  const privIosVis = computeHeaderActionVisibility({ conv: { type: 'private', mode: 'companion' }, nativeCallSupported: true });
  check(() => assert.deepEqual(privIosVis, { showCall: true, showGroupVoice: false, showTtsMute: true, showMore: true }, 'private chat (iOS) shows Call + TTS Mute + More only (no group voice)'));
  const privAndroidVis = computeHeaderActionVisibility({ conv: { type: 'private', mode: 'companion' }, nativeCallSupported: false });
  check(() => assert.deepEqual(privAndroidVis, { showCall: false, showGroupVoice: false, showTtsMute: true, showMore: true }, 'private chat (Android) hides unsupported single call & group voice'));
  const groupVis = computeHeaderActionVisibility({ conv: { type: 'group' }, nativeCallSupported: true });
  check(() => assert.deepEqual(groupVis, { showCall: false, showGroupVoice: true, showTtsMute: true, showMore: true }, 'group chat shows Group Voice + TTS Mute + More only'));

  // 29B. Unified 3-group "角色与灵魂" bottom drawer IA
  const privGroups = buildMoreGroups({ conv: { type: 'private', mode: 'companion' }, hasSummary: true, mcpActive: true, unreadDiaries: 2 });
  check(() => assert.deepEqual(privGroups.map(g => g.title), ['舞台与通话', '伴侣灵魂', '会话工具'], 'private More drawer organizes into exact 3 groups'));
  check(() => assert.deepEqual(privGroups[0].items.map(i => i.label), ['面对面 2D/3D', '语音通话', '通话防外放设置', '导入立绘'], 'Group 1 contains Stage & Call items'));
  check(() => assert.deepEqual(privGroups[1].items.map(i => i.label), ['状态卡', '情绪印象档案', '总目录与羁绊手信', '伴侣白盒记忆体检', '伴侣轻提醒', '知识库', '角色人设'], 'Group 2 contains Companion Soul items'));
  check(() => assert.deepEqual(privGroups[2].items.map(i => i.label), ['开启新对话', '多会话/分支', '开启平行 RPG 剧本', '手动压缩摘要', '正则规则', '表情包管理', 'MCP 工具', '发包与透视'], 'Group 3 contains Session Tools items'));
  check(() => assert.equal(privGroups[1].items.find(i => i.key === 'memoryDirectory')?.dot, true, 'unread diaries show dot indicator'));
  check(() => assert.equal(privGroups[2].items.find(i => i.key === 'summary')?.dot, true, 'active summary shows dot indicator'));
  check(() => assert.equal(privGroups[2].items.find(i => i.key === 'mcp')?.dot, true, 'active MCP shows dot indicator'));

  const grpGroups = buildMoreGroups({ conv: { type: 'group' }, poolChannels: 3 });
  check(() => assert.deepEqual(grpGroups.map(g => g.title), ['舞台与通话', '群聊配置', '会话工具'], 'group More drawer organizes into 3 clean groups'));
  check(() => assert.ok(grpGroups[1].items.some(i => i.label === '并发池 (3)'), 'group pool count rendered'));

  // 29C. Native bridge actions & safe hooks (returnToHome / toggleGlobalTtsMute / openCallTheme)
  const bridgeSrc = await readFile(join(ROOT, 'chat-adapter/bridge.js'), 'utf-8');
  const iosCtrlSrc = await readFile(join(ROOT, 'ios/Sources/ChatModuleController.swift'), 'utf-8');
  const androidHomeSrc = await readFile(join(ROOT, 'android/app/src/main/assets/mobile/home.js'), 'utf-8');
  check(() => assert.ok(bridgeSrc.includes('async returnToHome()') && bridgeSrc.includes('async toggleGlobalTtsMute(') && bridgeSrc.includes('async openCallTheme()'), 'bridge.js exposes returnToHome, toggleGlobalTtsMute, openCallTheme'));
  check(() => assert.ok(iosCtrlSrc.includes('case "returnToHome","returnToCompanion":') && iosCtrlSrc.includes('case "toggleGlobalTtsMute":') && iosCtrlSrc.includes('case "openCallTheme":'), 'iOS ChatModuleController handles unified header/drawer bridge commands'));
  check(() => assert.ok(androidMainJava.includes('"returnToHome"') && androidMainJava.includes('"toggleGlobalTtsMute"') && androidMainJava.includes('"openCallTheme"'), 'Android MainActivity whitelists & handles unified bridge commands'));

  const prevWin6A = globalThis.window;
  try {
    const mockNotices = [];
    globalThis.window = { QibanNative: { available: false, notice: m => mockNotices.push(m) } };
    installSafeNativeHooks({});
    const t1 = await globalThis.window.QibanNative.toggleGlobalTtsMute();
    check(() => assert.deepEqual(t1, { enabled: false, muted: true }, 'web fallback toggleGlobalTtsMute flips enabled -> muted'));
    const t2 = await globalThis.window.QibanNative.toggleGlobalTtsMute();
    check(() => assert.deepEqual(t2, { enabled: true, muted: false }, 'web fallback toggleGlobalTtsMute flips muted -> enabled'));
    const ret = await globalThis.window.QibanNative.returnToHome();
    check(() => assert.equal(ret.ok, false, 'web fallback returnToHome fails gracefully with notice'));
  } finally {
    if (prevWin6A === undefined) delete globalThis.window;
    else globalThis.window = prevWin6A;
  }

  // 29D. Dual-platform chat outer white nav bar removed while keeping safe-area-inset-top
  check(() => assert.ok(!iosViewSwift.includes('ellipsis.circle') && !iosViewSwift.includes('chatSpeechToggle') && /\.ignoresSafeArea\(\s*\.container\s*,\s*edges:\s*\.top\s*\)/.test(iosViewSwift), 'iOS ChatModuleView removes outer native white navbar & preserves top safe area via CSS env()'));
  check(() => assert.ok(androidMainJava.includes('toolbar.setVisibility(View.GONE);') && androidMainJava.includes('root.setPadding(left, top, right, bottom);'), 'Android MainActivity hides native chat toolbar & preserves status bar safe-area padding'));

  // 29E. Dual-platform native Settings deduplication & 4-group IA
  for (const [label, src] of [['iOS CompanionHome.swift', iosHomeSwift], ['Android home.js', androidHomeSrc]]) {
    check(() => assert.ok(!src.includes('通讯聊天 · 会话与群聊') && !src.includes('游戏 · 大富翁牌桌'), `${label} removes duplicate Chat/Game rows from Settings list`));
    check(() => assert.ok(!src.includes('画中画 · 接入中') && !src.includes('音乐 · 接入中'), `${label} removes dead PiP/Music placeholders`));
    for (const grp of ['外观与交互', '引擎与模型', '数据与同步', '自检与诊断', '旧版数据与兼容']) {
      check(() => assert.ok(src.includes(grp), `${label} includes Settings section: ${grp}`));
    }
    check(() => assert.ok(src.includes('uiThemeMode') && (src.includes('EdgeQuickRailView') || src.includes('trigger-edge')), `${label} mounts Phase 6B/6C theme & edge rail settings`));
  }
}
// 30. Phase 6C: Dual-theme design tokens, 120Hz GPU rendering guardrails, RP typography & 3-area visual cleanup
{
  // 30A. Dual-theme token switching (obsidian default <-> paper) stored independently from main chat store
  const tStore = makeStorage();
  const defTheme = getThemeSettings(tStore);
  check(() => assert.equal(DEFAULT_THEME_MODE, 'obsidian'));
  check(() => assert.equal(defTheme.mode, 'obsidian', 'default theme mode is obsidian'));
  check(() => assert.equal(defTheme.accentId, 'champagne', 'obsidian defaults to champagne gold accent'));
  check(() => assert.equal(THEME_PALETTES.obsidian.canvas, '#0C0D12'));
  check(() => assert.equal(THEME_PALETTES.obsidian.surface, '#151722'));
  check(() => assert.equal(THEME_PALETTES.obsidian.drawer, 'rgba(18, 20, 29, 0.96)'));
  check(() => assert.equal(THEME_PALETTES.obsidian.border, 'rgba(255, 255, 255, 0.08)'));
  check(() => assert.equal(THEME_PALETTES.paper.canvas, '#F7F4EE'));
  check(() => assert.equal(THEME_PALETTES.paper.surface, '#FFFDF9'));
  check(() => assert.equal(THEME_PALETTES.paper.drawer, 'rgba(250, 247, 241, 0.97)'));
  check(() => assert.equal(THEME_PALETTES.paper.border, 'rgba(38, 32, 24, 0.09)'));

  const obsVis = resolveThemeVisuals(defTheme);
  check(() => assert.equal(obsVis.accent, '#DFC191') && assert.equal(obsVis.accentInk, '#111218', 'champagne gold uses high-contrast dark ink'));
  const ameVis = resolveThemeVisuals({ mode: 'obsidian', accentId: 'amethyst' });
  check(() => assert.equal(ameVis.accent, '#9B87F5') && assert.equal(ameVis.accentInk, '#FFFDF9'));
  check(() => assert.equal(pairedAccentForMode('champagne', 'paper'), 'daiblue'));
  check(() => assert.equal(pairedAccentForMode('amethyst', 'paper'), 'plum'));
  check(() => assert.equal(pairedAccentForMode('daiblue', 'obsidian'), 'champagne'));
  check(() => assert.equal(pairedAccentForMode('plum', 'obsidian'), 'amethyst'));
  check(() => assert.equal(pairedAccentForMode('sage', 'paper'), 'sage'));

  const paperSaved = saveThemeSettings({ mode: 'paper', accentId: pairedAccentForMode(defTheme.accentId, 'paper') }, tStore);
  check(() => assert.equal(paperSaved.mode, 'paper') && assert.equal(paperSaved.accentId, 'daiblue'));
  const paperVis = resolveThemeVisuals(paperSaved);
  check(() => assert.equal(paperVis.accent, '#3B5B8C') && assert.equal(paperVis.accentInk, '#FFFDF9'));
  const plumVis = resolveThemeVisuals({ mode: 'paper', accentId: 'plum' });
  check(() => assert.equal(plumVis.accent, '#7C4D6B'));
  check(() => assert.equal(tStore.getItem(STORAGE_KEY), null, 'switching dual-theme never writes to main chat store'));
  check(() => assert.ok(tStore.getItem(THEME_KEY)?.includes('"paper"'), 'theme persisted in independent lightweight preference key'));
  check(() => assert.equal(normalizeThemeMode('light'), 'paper') && assert.equal(normalizeThemeMode('dark'), 'obsidian'));
  check(() => assert.equal(computeAccentInk('#DFC191'), '#111218') && assert.equal(computeAccentInk('#3B5B8C'), '#FFFDF9'));
  check(() => assert.ok(ACCENT_PRESETS.some(p => p.color === '#DFC191') && ACCENT_PRESETS.some(p => p.color === '#9B87F5') && ACCENT_PRESETS.some(p => p.color === '#3B5B8C') && ACCENT_PRESETS.some(p => p.color === '#7C4D6B')));

  // 30B. RP typography layering (quotes & parenthetical actions without breaking code, URLs, XSS or <state> stripping)
  const rpSample = [
    '（她轻轻拉上窗帘）“今晚雨声很大，”她转身微笑，「要喝热茶吗？」(声音放得很轻)',
    '',
    '参考链接 https://en.wikipedia.org/wiki/Tea_(beverage) 与 [说明(补充)](https://example.com/guide) 还有 `const s = "（不要包裹）";`',
    '',
    '```js',
    'const msg = "“代码块里的引号” (不应被渲染)";',
    '```',
    '<state>',
    '场景: 书房(雨夜)',
    '心境: 平静',
    '</state>'
  ].join('\n');
  const stripped = splitStateBlock(rpSample, { stateCardMode: 'compact' });
  check(() => assert.equal(stripped.matched, true) && assert.equal(stripped.patch?.['场景'], '书房(雨夜)'));
  check(() => assert.ok(!stripped.text.includes('<state>'), '<state> block stripped cleanly before RP rendering'));

  const rpHtml = renderSafeDisplayHtml(stripped.text, { isAssistant: false, storage: makeStorage() });
  check(() => assert.ok(rpHtml.includes('<span class="rp-narration">（她轻轻拉上窗帘）</span>'), 'full-width parenthetical narration wrapped'));
  check(() => assert.ok(rpHtml.includes('<span class="rp-quote">“今晚雨声很大，”</span>'), 'Chinese smart quotes wrapped as rp-quote'));
  check(() => assert.ok(rpHtml.includes('<span class="rp-quote">「要喝热茶吗？」</span>'), 'corner brackets wrapped as rp-quote'));
  check(() => assert.ok(rpHtml.includes('<span class="rp-narration">(声音放得很轻)</span>'), 'ASCII parenthetical narration wrapped'));
  check(() => assert.ok(rpHtml.includes('https://en.wikipedia.org/wiki/Tea_(beverage)') && !rpHtml.includes('Tea_<span class="rp-narration">(beverage)</span>'), 'bare URL with parentheses preserved intact'));
  check(() => assert.ok(rpHtml.includes('<a href="https://example.com/guide" target="_blank" rel="noopener noreferrer">说明(补充)</a>'), 'markdown link with parentheses untouched'));
  check(() => assert.ok(rpHtml.includes('<code>const s = &quot;（不要包裹）&quot;;</code>'), 'inline code untouched by RP typography'));
  check(() => assert.ok(rpHtml.includes('<code>const msg = &quot;“代码块里的引号” (不应被渲染)&quot;;</code>'), 'fenced code block untouched by RP typography'));
  check(() => assert.ok(!rpHtml.includes('&lt;state&gt;') && !rpHtml.includes('书房(雨夜)'), 'stripped <state> never leaks into RP HTML'));

  const assistRpHtml = renderSafeDisplayHtml(stripped.text, { isAssistant: true, storage: makeStorage() });
  check(() => assert.ok(!assistRpHtml.includes('rp-quote') && !assistRpHtml.includes('rp-narration'), 'office assistant mode skips RP layering'));

  const xssRp = renderSafeDisplayHtml('“<img src=x onerror=alert(1)>”（<script>bad()</script>）', { isAssistant: false, storage: makeStorage() });
  check(() => assert.ok(!xssRp.includes('<img ') && !xssRp.includes('<script>') && xssRp.includes('rp-quote') && xssRp.includes('rp-narration'), 'RP typography preserves strict XSS escaping'));

  const liveMasked = maskStreamingState('（抬头看你）“早安”\n<state>\n场景: 客厅');
  const liveHtml = renderStreamingRpHtml(liveMasked, { isAssistant: false });
  check(() => assert.ok(liveHtml.includes('<span class="rp-narration">（抬头看你）</span>') && liveHtml.includes('<span class="rp-quote">“早安”</span>') && !liveHtml.includes('客厅'), 'incremental streaming RP renderer layers dialogue/narration while masking <state>'));
  check(() => assert.equal(applyRpTypography('<p>普通文本</p>', { isAssistant: true }), '<p>普通文本</p>'));
  check(() => assert.equal(formatRpTextSegment('未闭合“引号与（括号'), '未闭合“引号与（括号', 'unclosed streaming quotes/parens remain safe plain text'));

  // 30C. Private chat strictly hides group voice button (companion & office, iOS & Android)
  check(() => assert.equal(computeHeaderActionVisibility({ conv: { type: 'private', mode: 'companion' }, nativeCallSupported: true }).showGroupVoice, false, 'private companion chat hides group voice button'));
  check(() => assert.equal(computeHeaderActionVisibility({ conv: { type: 'private', mode: 'assistant' }, nativeCallSupported: true }).showGroupVoice, false, 'private office chat hides group voice button'));
  check(() => assert.equal(computeHeaderActionVisibility({ conv: { type: 'private', mode: 'companion' }, nativeCallSupported: false }).showGroupVoice, false, 'Android private chat hides group voice button'));
  check(() => assert.equal(computeHeaderActionVisibility({ conv: { type: 'group' }, nativeCallSupported: false }).showGroupVoice, true, 'group chat displays group voice button'));

  // 30D. Static 120Hz CSS audit across ALL chat-shell stylesheets (zero backdrop-filter, zero transition:all, zero layout transitions)
  const cssDirs = ['css', 'styles'];
  const allCssFiles = [];
  for (const dir of cssDirs) {
    for (const f of (await readdir(join(SHELL, dir))).filter(n => n.endsWith('.css'))) {
      allCssFiles.push({ rel: `${dir}/${f}`, src: await readFile(join(SHELL, dir, f), 'utf-8') });
    }
  }
  check(() => assert.ok(allCssFiles.some(f => f.rel === 'css/theme_tokens.css'), 'chat-shell/css/theme_tokens.css exists'));
  const FORBIDDEN_TRANSITION_RE = /transition\s*:\s*[^;{}]*\b(?:all|height|max-height|width|max-width|left|right|top|bottom)\b/i;
  for (const { rel, src } of allCssFiles) {
    check(() => assert.ok(!/backdrop-filter\s*:/i.test(src), `${rel} must not use dynamic backdrop-filter`));
    check(() => assert.ok(!FORBIDDEN_TRANSITION_RE.test(src), `${rel} must not animate forbidden layout properties or transition:all`));
  }

  const tokensCss = allCssFiles.find(f => f.rel === 'css/theme_tokens.css').src;
  const soulCss6c = allCssFiles.find(f => f.rel === 'css/companion_soul.css').src;
  const polishCss6c = allCssFiles.find(f => f.rel === 'styles/polish.css').src;
  check(() => assert.ok(tokensCss.includes('#0C0D12') && tokensCss.includes('#151722') && tokensCss.includes('rgba(18, 20, 29, 0.96)') && tokensCss.includes('#DFC191') && tokensCss.includes('#F7F4EE') && tokensCss.includes('#FFFDF9') && tokensCss.includes('rgba(250, 247, 241, 0.97)') && tokensCss.includes('#3B5B8C'), 'theme_tokens.css defines exact obsidian & paper design tokens'));
  check(() => assert.ok(tokensCss.includes('cubic-bezier(0.22, 1, 0.36, 1)') && tokensCss.includes('translate3d('), 'theme_tokens.css defines GPU translate3d keyframes & 220ms cubic-bezier curve'));
  check(() => assert.ok(!themeCss.includes('content-visibility: auto'), 'theme.css avoids content-visibility:auto on message rows to eliminate iOS WKWebView fast-scroll white flashes'));
  check(() => assert.ok(themeCss.includes('line-height: 1.72') && themeCss.includes('margin: 0 0 10px') && themeCss.includes('.rp-quote') && themeCss.includes('.rp-narration'), 'theme.css applies RP typography line-height 1.72, 10px spacing, and quote/narration styles'));
  check(() => assert.ok(themeCss.includes('translate3d(-104%, 0, 0)') && themeCss.includes('width: 3px') && tokensCss.includes('rgba(0, 0, 0, 0.45)'), 'drawer uses GPU translate3d, 0.45 scrim & 3px left accent indicator'));
  check(() => assert.ok(indexHtml.includes('href="css/theme_tokens.css"') && indexHtml.includes('id="soul-state-bar"') && indexHtml.includes('id="pill-controls"') && indexHtml.includes('id="composer-controls-popover"'), 'index.html mounts theme_tokens.css, 28px state bar & streamlined composer control popover'));
  check(() => assert.ok(!soulCss6c.includes('top: 52px') && soulCss6c.includes('height: 28px') && soulCss6c.includes('qibanDropDown'), 'state card removed from message-overlapping top-right float and relocated to 28px non-overlapping top bar'));
  check(() => assert.ok(polishCss6c.includes('.composer-ctrl-popover') && themeCss.includes('border-radius: 22px'), 'composer control popover & single-line rounded capsule input styled'));

  // 30E. Dual-platform native color palette synchronization (iOS ThemeTokens.swift & Android ThemeTokens.java)
  const iosThemeSwift = await readFile(join(ROOT, 'ios/Sources/ThemeTokens.swift'), 'utf-8');
  const androidThemeJava = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/ThemeTokens.java'), 'utf-8');
  check(() => assert.ok(iosThemeSwift.includes('0x0C0D12') && iosThemeSwift.includes('0x151722') && iosThemeSwift.includes('0xDFC191') && iosThemeSwift.includes('0x9B87F5') && iosThemeSwift.includes('0xF7F4EE') && iosThemeSwift.includes('0xFFFDF9') && iosThemeSwift.includes('0x3B5B8C') && iosThemeSwift.includes('0x7C4D6B'), 'iOS ThemeTokens.swift syncs exact obsidian & paper hex palette'));
  check(() => assert.ok(androidThemeJava.includes('#0C0D12') && androidThemeJava.includes('#151722') && androidThemeJava.includes('#DFC191') && androidThemeJava.includes('#9B87F5') && androidThemeJava.includes('#F7F4EE') && androidThemeJava.includes('#FFFDF9') && androidThemeJava.includes('#3B5B8C') && androidThemeJava.includes('#7C4D6B'), 'Android ThemeTokens.java syncs exact obsidian & paper hex palette'));
  check(() => assert.ok(!iosViewSwift.includes('.background(.white)') && iosViewSwift.includes('QibanThemeTokens.palette'), 'iOS ChatModuleView eliminates hardcoded .white and binds QibanThemeTokens'));
  check(() => assert.ok(!androidMainJava.includes('name.equals("chat")?Color.WHITE') && androidMainJava.includes('ThemeTokens.canvasColor'), 'Android MainActivity eliminates hardcoded Color.WHITE chat WebView background'));
}
// 31. Phase 6B: Home cleanup, EdgeQuickRail, 6-stage TapticAudioEngine, 0ms hot keepalive & 3D RAF hibernation
{
  const iosHomeSrc = await readFile(join(ROOT, 'ios/Sources/CompanionHome.swift'), 'utf-8');
  const iosPanelsSrc = await readFile(join(ROOT, 'ios/Sources/HomePanelsView.swift'), 'utf-8');
  const iosCtrlSrc = await readFile(join(ROOT, 'ios/Sources/ChatModuleController.swift'), 'utf-8');
  const iosBridgeSupportSrc = await readFile(join(ROOT, 'ios/Sources/WebViewBridgeSupport.swift'), 'utf-8');
  const iosViewSrc = await readFile(join(ROOT, 'ios/Sources/ChatModuleView.swift'), 'utf-8');
  const iosRailSrc = await readFile(join(ROOT, 'ios/Sources/EdgeQuickRailView.swift'), 'utf-8');
  const iosTapticSrc = await readFile(join(ROOT, 'ios/Sources/TapticAudioEngine.swift'), 'utf-8');
  const androidMainSrc = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/MainActivity.java'), 'utf-8');
  const androidRailSrc = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/EdgeQuickRailView.java'), 'utf-8');
  const androidTapticSrc = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/TapticAudioEngine.java'), 'utf-8');
  const androidManifest = await readFile(join(ROOT, 'android/app/src/main/AndroidManifest.xml'), 'utf-8');
  const androidIndexHtml = await readFile(join(ROOT, 'android/app/src/main/assets/mobile/index.html'), 'utf-8');
  const androidHomeJs = await readFile(join(ROOT, 'android/app/src/main/assets/mobile/home.js'), 'utf-8');
  const androidHomeCss = await readFile(join(ROOT, 'android/app/src/main/assets/mobile/home.css'), 'utf-8');
  const rendererJs = await readFile(join(ROOT, 'web/source/snowbreak/renderer.js'), 'utf-8');
  const hostJs = await readFile(join(ROOT, 'web/host.js'), 'utf-8');
  const genericHostJs = await readFile(join(ROOT, 'web/generic-host.js'), 'utf-8');
  const bridgeJs = await readFile(join(ROOT, 'chat-adapter/bridge.js'), 'utf-8');

  // 31A. Home upper-half cleanup + blank-tap HUD toggle + swipe-expandable caption + unified theme
  check(() => assert.ok(!iosHomeSrc.includes('circle("gearshape", label: "设置")') && !iosHomeSrc.includes('circle("person.crop.circle", label: "日记")'), 'iOS Home removes floating upper-half buttons'));
  check(() => assert.ok(!androidIndexHtml.includes('id="home-header"') && androidIndexHtml.includes('id="caption-wrap"') && androidIndexHtml.includes('id="hud-restore"'), 'Android Home removes floating top header and adds swipeable caption + HUD restore'));
  check(() => assert.ok(iosHomeSrc.includes('captionExpanded') && iosHomeSrc.includes('toggleHudVisibility()') && !iosHomeSrc.includes('.lineLimit(5)'), 'iOS Home supports swipe-expandable full-text caption and blank-tap HUD hide/show'));
  check(() => assert.ok(androidHomeJs.includes('applyHomeTheme(') && androidHomeJs.includes('captionExpanded') && androidHomeCss.includes('data-theme="paper"') && androidHomeCss.includes('body.hud-hidden'), 'Android Home syncs dual-theme/accent, expandable caption & blank-tap HUD toggle'));

  // 31B. 0ms hot-keepalive + zero white flash + 3D RAF hibernation + keyboard/layout protection
  check(() => assert.ok(iosHomeSrc.includes('hotChatController') && iosHomeSrc.includes('openHotChat()') && iosHomeSrc.includes('closeHotChat()'), 'iOS CompanionHome keeps ChatModuleController hot-resident without teardown'));
  check(() => assert.ok(iosCtrlSrc.includes('keepAliveOnClose') && iosCtrlSrc.includes('prepareBackgroundHide()') && iosCtrlSrc.includes('prepareForegroundShow(') && (iosCtrlSrc.includes('resignFirstResponder') || iosBridgeSupportSrc.includes('resignFirstResponder')) && iosCtrlSrc.includes('view.scrollView.backgroundColor = canvasBG'), 'iOS ChatModuleController dismisses keyboard, reconciles layout & eliminates white flash'));
  check(() => assert.ok(iosViewSrc.includes('disposeOnDisappear: Bool') && iosViewSrc.includes('uiView.isOpaque = true'), 'iOS ChatModuleView supports hot keepalive & opaque=true solid canvas isolation'));
  check(() => assert.ok(!androidMainSrc.includes('next.reload()') && androidMainSrc.includes('hideKeyboard(') && androidMainSrc.includes('reconcileLayout') && androidMainSrc.includes('View.INVISIBLE'), 'Android MainActivity keeps chat WebView hot without reload, hides IME & reconciles layout'));
  check(() => assert.ok(rendererJs.includes('function pauseLoop()') && hostJs.includes('display?.pauseLoop?.()') && genericHostJs.includes('cancelAnimationFrame(rafId)'), 'Three.js WebGL hosts truly halt requestAnimationFrame during background hibernation'));
  check(() => assert.ok(bridgeJs.includes('reconcileLayout()') && bridgeJs.includes("event.type==='themeSync'"), 'bridge.js handles themeSync and reconcileLayout for hot-resident chat-shell'));

  // 31C. Independent Edge Quick Rail modules (iOS + Android)
  for (const [label, src] of [['iOS EdgeQuickRailView.swift', iosRailSrc], ['Android EdgeQuickRailView.java', androidRailSrc]]) {
    for (const slot of ['通讯', '伙伴', '舞台', 'AR', '牌桌', '设置', '松手取消']) {
      check(() => assert.ok(src.includes(slot), `${label} contains slot/copy: ${slot}`));
    }
    check(() => assert.ok(src.includes('26') && src.includes('14') && src.includes('1.25') && src.includes('54') && src.includes('15'), `${label} enforces exact geometry constants (26/14/1.25/54/15)`));
  }
  check(() => assert.ok(androidRailSrc.includes('setSystemGestureExclusionRects') && androidRailSrc.includes('180f'), 'Android EdgeQuickRailView registers 180dp system gesture exclusion rects'));

  // 31D. Six-stage Taptic + procedural PCM Audio Engine & Settings tuning console
  check(() => assert.ok(iosTapticSrc.includes('CHHapticEngine') && iosTapticSrc.includes('stoppedHandler') && iosTapticSrc.includes('resetHandler') && iosTapticSrc.includes('willEnterForegroundNotification'), 'iOS TapticAudioEngine implements CoreHaptics lifecycle recovery'));
  check(() => assert.ok(iosTapticSrc.includes('.ambient') && iosTapticSrc.includes('.mixWithOthers') && iosTapticSrc.includes('isVoiceOrSpeechActive') && iosTapticSrc.includes('587.33') && iosTapticSrc.includes('1046.50'), 'iOS TapticAudioEngine preserves music coexistence, auto-mutes during voice/TTS & synthesizes pentatonic PCM'));
  check(() => assert.ok(androidTapticSrc.includes('VibrationEffect.Composition') && androidTapticSrc.includes('USAGE_ASSISTANCE_SONIFICATION') && androidTapticSrc.includes('SoundPool') && androidTapticSrc.includes('voiceOrSpeechActive') && androidManifest.includes('android.permission.VIBRATE'), 'Android TapticAudioEngine uses Composition + SoundPool USAGE_ASSISTANCE_SONIFICATION + VIBRATE permission'));
  check(() => assert.ok(iosTapticSrc.includes('0.45') && iosTapticSrc.includes('0.75') && iosTapticSrc.includes('1.0') && iosPanelsSrc.includes('TapticStrengthPreset.allCases') && iosPanelsSrc.includes('六段节奏试听面板') && androidHomeJs.includes('六段节奏试听面板') && androidHomeJs.includes('data-taptic-cue'), 'Both iOS and Android Settings expose 3 strength presets, timbre picker & 6-cue audition pad'));
}
// 32. Phase 6D: State Card two-entry bubble click tests + main-thread perf + dead-end fixes + 3 polishes
{
  // 32A. Real-bubbling DOM unit test for BOTH State Card entry points (header summary bar & More drawer button)
  const prevDoc = globalThis.document;
  const prevLS = globalThis.localStorage;
  try {
    const ls = makeStorage();
    globalThis.localStorage = ls;
    const scChar = normalizeCharacterRecord({ id: 'ch_sc6d', name: '恩雅', prompt: '温柔陪伴' });
    const scConv = {
      id: 'private:ch_sc6d', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['ch_sc6d'],
      qibanStateCardEnabled: true,
      qibanStateCard: { base: { 场景: '夜色窗边', 情绪: '温柔' }, baseMsgId: 'm0', updatedAt: Date.now() }
    };
    saveAppStore({
      version: 1, activeConversationId: scConv.id, characters: [scChar], conversations: [scConv], messagesByConv: { [scConv.id]: [] }
    }, ls);
    saveSoulPrefs({ stateCard: true, cardCollapsed: true, stateCardMode: 'compact' }, ls);

    const makeMockEl = (tag, cls = '') => ({
      tagName: tag.toUpperCase(), id: '', className: cls, textContent: '', hidden: false, type: '', title: '',
      value: '', maxLength: 0, placeholder: '', innerHTML: '', dataset: {}, attrs: {}, children: [], parentNode: null,
      listeners: new Map(), onclick: null, onsubmit: null, onkeydown: null, onblur: null,
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      appendChild(child) {
        if (child.parentNode) child.parentNode.children = child.parentNode.children.filter(c => c !== child);
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      append(...kids) { for (const k of kids) this.appendChild(k); },
      replaceChildren(...kids) {
        for (const old of this.children) old.parentNode = null;
        this.children = [];
        for (const k of kids) this.appendChild(k);
      },
      contains(target) {
        let cur = target;
        while (cur) { if (cur === this) return true; cur = cur.parentNode; }
        return false;
      },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (sel === '[data-more-act]' && cur.dataset?.moreAct) return cur;
          if (sel === '[data-more-close]' && cur.dataset?.moreClose !== undefined) return cur;
          if (sel.startsWith('.') && cur.className.split(/\s+/).includes(sel.slice(1))) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      querySelector(sel) {
        const match = n => (sel.startsWith('.') ? n.className.split(/\s+/).includes(sel.slice(1)) : n.id === sel.slice(1));
        const stack = [...this.children];
        while (stack.length) {
          const cur = stack.shift();
          if (match(cur)) return cur;
          stack.unshift(...cur.children);
        }
        return null;
      },
      focus() {}, select() {}
    });

    const docListeners = new Map();
    const chatMain = makeMockEl('main', 'chat-main');
    const chatHeader = makeMockEl('header', 'chat-header');
    const stateBar = makeMockEl('div', 'soul-state-bar');
    stateBar.id = 'soul-state-bar';
    stateBar.hidden = true;
    const moreModal = makeMockEl('div', 'sheet-backdrop');
    moreModal.id = 'more-modal';
    moreModal.hidden = true;
    const outsideEl = makeMockEl('div', 'message-list');
    chatMain.append(chatHeader, stateBar, outsideEl);

    const mockDoc = {
      createElement: tag => makeMockEl(tag),
      getElementById: id => (id === 'soul-state-bar' ? stateBar : id === 'more-modal' ? moreModal : null),
      querySelector: sel => (sel === '.chat-main' ? chatMain : sel === '.chat-header' ? chatHeader : null),
      addEventListener: (type, fn) => {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      }
    };
    const dispatchBubbleClick = target => {
      const path = [];
      let cur = target;
      while (cur) { path.push(cur); cur = cur.parentNode; }
      path.push(mockDoc);
      let stopped = false;
      const ev = { target, stopPropagation() { stopped = true; }, composedPath: () => path };
      for (const node of path) {
        if (stopped) break;
        if (node === mockDoc) {
          for (const fn of docListeners.get('click') || []) { if (stopped) break; fn(ev); }
        } else {
          if (typeof node.onclick === 'function') node.onclick(ev);
          for (const fn of node.listeners.get('click') || []) fn(ev);
        }
      }
    };

    globalThis.document = mockDoc;
    mountStateCard();
    check(() => assert.ok(!stateBar.hidden && !stateBar.querySelector('.soul-card-panel'), 'Phase 6D state bar starts visible & collapsed'));

    // Entry 1: click top summary bar trigger (child span) with real bubbling to document
    const triggerBtn = stateBar.querySelector('.soul-bar-trigger');
    const triggerLabel = triggerBtn?.children?.[1] || triggerBtn;
    dispatchBubbleClick(triggerLabel);
    check(() => assert.ok(Boolean(stateBar.querySelector('.soul-card-panel')), 'Phase 6D Entry 1: clicking header 状态卡 summary bar opens editable panel without bubble-collapse'));

    // Clicking an inline field value button inside the expanded panel opens input editor without collapsing
    const valBtn = stateBar.querySelector('.soul-field-val');
    dispatchBubbleClick(valBtn);
    check(() => assert.ok(Boolean(stateBar.querySelector('.soul-field-input')), 'Phase 6D Entry 1: clicking state card field opens inline editor without collapsing panel'));

    // Wait a macrotask so outside-click guard clears, then click outside -> panel collapses
    await new Promise(r => setTimeout(r, 15));
    dispatchBubbleClick(outsideEl);
    check(() => assert.ok(!stateBar.querySelector('.soul-card-panel'), 'Phase 6D: clicking outside state card cleanly collapses panel'));

    // Entry 2: open More drawer and click [data-more-act="stateCard"] with real bubbling to document
    openMoreSheet(moreModal, {
      conv: scConv, character: scChar,
      actions: { stateCard: () => openStateCardPanel() }
    });
    check(() => assert.equal(moreModal.hidden, false, 'Phase 6D Entry 2: More drawer opens'));
    const moreTile = makeMockEl('button', 'more-tile');
    moreTile.dataset.moreAct = 'stateCard';
    moreModal.appendChild(moreTile);
    dispatchBubbleClick(moreTile);
    check(() => assert.equal(moreModal.hidden, true, 'Phase 6D Entry 2: clicking 状态卡 tile closes More drawer'));
    check(() => assert.ok(Boolean(stateBar.querySelector('.soul-card-panel')), 'Phase 6D Entry 2: clicking 状态卡 in 角色与灵魂 drawer opens state card panel without bubble-collapse'));
  } finally {
    globalThis.document = prevDoc;
    globalThis.localStorage = prevLS;
  }

  // 32B. Phase 6D static & behavioral checks for Bug 2, Bug 3, Bug 4 & 3 polishes
  const iosHome6d = await readFile(join(ROOT, 'ios/Sources/CompanionHome.swift'), 'utf-8');
  const iosApp6d = await readFile(join(ROOT, 'ios/Sources/App.swift'), 'utf-8');
  const iosPreview6d = await readFile(join(ROOT, 'ios/Sources/CharacterPreview.swift'), 'utf-8');
  const iosPanels6d = await readFile(join(ROOT, 'ios/Sources/HomePanelsView.swift'), 'utf-8');
  const iosSenses6d = await readFile(join(ROOT, 'ios/Sources/CompanionSenses.swift'), 'utf-8');
  const iosRail6d = await readFile(join(ROOT, 'ios/Sources/EdgeQuickRailView.swift'), 'utf-8');
  const iosTaptic6d = await readFile(join(ROOT, 'ios/Sources/TapticAudioEngine.swift'), 'utf-8');
  const iosTheme6d = await readFile(join(ROOT, 'ios/Sources/ThemeTokens.swift'), 'utf-8');
  const iosPortrait6d = await readFile(join(ROOT, 'ios/Sources/PortraitStage.swift'), 'utf-8');
  const iosChatView6d = await readFile(join(ROOT, 'ios/Sources/ChatModuleView.swift'), 'utf-8');
  const androidRail6d = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/EdgeQuickRailView.java'), 'utf-8');
  const androidMain6d = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/MainActivity.java'), 'utf-8');
  const androidMainWin6d = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/AndroidMainWindowSupport.java'), 'utf-8');
  const themeCss6d = await readFile(join(SHELL, 'styles', 'theme.css'), 'utf-8');

  check(() => assert.ok(iosRail6d.includes('DispatchQueue.main.asyncAfter(deadline: .now() + 0.016)') && androidRail6d.includes('post(() -> onSelect.accept('), 'Phase 6D Bug 2: EdgeQuickRail decouples release navigation to next render frame on both platforms'));
  check(() => assert.ok(iosSenses6d.includes('audioSessionActivated') && iosSenses6d.includes('DispatchQueue.global(qos: .utility).async'), 'Phase 6D Bug 2: CompanionSenses guards and offloads AVAudioSession deactivation off main thread'));
  check(() => assert.ok(iosTaptic6d.includes('TapticSoundWorker') && iosTaptic6d.includes('qiban.taptic.audio'), 'Phase 6D Bug 2: TapticAudioEngine isolates AVAudioSession/AVAudioEngine onto dedicated background queue'));
  check(() => assert.ok(iosHome6d.includes('LazyVStack(alignment: .leading, spacing: 26)') && iosHome6d.includes('cachedHasNativeCharacter') && iosApp6d.includes('loadMainKeyAsync()'), 'Phase 6D Bug 2: Settings pages eliminate synchronous main-thread disk IO & Keychain reads'));
  check(() => assert.ok(iosPortrait6d.includes('refreshAsync()') && iosChatView6d.includes('PortraitStage(deferInitialLoad: true)'), 'Phase 6D Bug 2: Portrait catalog scanning moved off main thread'));

  check(() => assert.ok(iosHome6d.includes('case .partner: showingPartnerSheet = true') && iosPanels6d.includes('struct PartnerHubSheetView'), 'Phase 6D Bug 3: Edge Quick Rail 伙伴 slot opens PartnerHubSheetView instead of migration preview dead-end'));
  check(() => assert.ok(iosPreview6d.includes('characterPreviewBack') && iosPreview6d.includes('Text("返回")') && !iosPreview6d.includes('CFBundleShortVersionString') && !iosPreview6d.includes('角色资源迁移预览'), 'Phase 6D Bug 3: CharacterPreview has top-left back button, dual-theme contrast & no outdated 0.49.0 version'));

  check(() => assert.ok(!iosApp6d.includes('CompanionHome().tint(.white)') && !iosApp6d.includes('陪伴 · 开发预览') && !iosApp6d.includes('角色与动画迁移中') && iosApp6d.includes('ToolbarItem(placement: .topBarLeading)') && iosApp6d.includes('ToolbarItem(placement: .topBarTrailing)'), 'Phase 6D Bug 4: ConversationView removes dev preview banner, fixes overlapping white top-right buttons & adapts dual theme'));
  check(() => assert.ok(iosHome6d.includes('openHomeHistory') && iosHome6d.includes('展开全文') && !iosHome6d.includes('.onTapGesture { sheet = .history }'), 'Phase 6D Bug 4: Home caption box cleanly separates in-place full-text expand/scroll from history button'));

  check(() => assert.ok(themeCss6d.includes('.icon-btn[hidden]'), 'Phase 6D Polish 1: theme.css enforces [hidden] display:none on .icon-btn so DM header hides group voice icon'));
  const dmVis = computeHeaderActionVisibility({ conv: { type: 'private' }, nativeCallSupported: true });
  const grpVis = computeHeaderActionVisibility({ conv: { type: 'group' }, nativeCallSupported: true });
  check(() => assert.ok(dmVis.showCall === true && dmVis.showGroupVoice === false && dmVis.showTtsMute === true && dmVis.showMore === true && grpVis.showCall === false && grpVis.showGroupVoice === true, 'Phase 6D Polish 1: DM header keeps only 1 call + TTS mute + More; group chat shows group voice'));
  check(() => assert.ok(iosTheme6d.includes('static func stageDarkPalette(') && iosHome6d.includes('.preferredColorScheme(chatVisible ? palette.colorScheme : .dark)') && androidMain6d.includes('AndroidMainWindowSupport.applySystemBars(this, page)') && androidMainWin6d.includes('!game && !home && ThemeTokens.isLight(chatTheme)'), 'Phase 6D Polish 2: 3D dark stage forces light status bar & dark frosted HUD even in Paper theme'));
}

// 33. Phase 8D: Managed model passthrough, actualModel req->actual telemetry, light-model summary & globalPrompt hot-sync
{
  const st8d = makeStorage();
  clearDiagLogs();

  // 33.1 Managed qiban-app model preserved across cold restart when customized in chat-shell
  configureManagedProviders({ model: 'deepseek-v4-flash', temperature: 0.7 }, st8d);
  saveSettings({ chatProviders: [{ id: 'qiban-app', name: '栖伴 App 托管接口', protocol: 'qiban-app', apiKey: 'qiban-app-managed', baseUrl: 'https://qiban.app/v1', model: 'deepseek-v4-pro' }], defaultChatProviderId: 'qiban-app' }, st8d);
  const afterManagedRestart = configureManagedProviders({ model: 'deepseek-v4-flash', temperature: 0.7 }, st8d);
  check(() => assert.equal(afterManagedRestart.chatProviders.find(p => p.id === 'qiban-app')?.model, 'deepseek-v4-pro', 'configureManagedProviders preserves user-selected Pro model across cold start'));

  // 33.2 Non-SSE JSON & SSE stream capture actualModel and annotate req->actual when mismatched
  const proProv = { id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' };
  let jsonMetrics = null;
  await requestLlmCompletion({
    provider: proProv,
    settings: { chatProviders: [proProv], defaultChatProviderId: 'qiban-app', stream: false, temperature: 1.1 },
    messages: [{ role: 'user', content: 'hi' }],
    body: { stream: false, temperature: 1.1, max_tokens: 128 },
    onCompletion: (_m, _p, metrics) => { jsonMetrics = metrics; },
    fetchImpl: async () => ({
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ model: 'deepseek-v4-flash', choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 10, completion_tokens: 2 } })
    })
  });
  check(() => assert.equal(jsonMetrics.actualModel, 'deepseek-v4-flash') && assert.equal(jsonMetrics.modelLabel, 'deepseek-v4-pro->deepseek-v4-flash'));
  const snapMismatch = getLastRequestSnapshot();
  check(() => assert.equal(snapMismatch.model, 'deepseek-v4-pro') && assert.equal(snapMismatch.actualModel, 'deepseek-v4-flash') && assert.equal(snapMismatch.modelMismatch, true));
  const lastLog = getDiagLogs({ kind: 'chat' }).at(-1);
  check(() => assert.equal(lastLog.model, 'deepseek-v4-pro->deepseek-v4-flash') && assert.equal(lastLog.actualModel, 'deepseek-v4-flash'));

  const sseEncoder = new TextEncoder();
  const sseBody = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(sseEncoder.encode('data: {"model":"deepseek-v4-pro","choices":[{"delta":{"content":"hello"}}]}\n\ndata: [DONE]\n\n'));
      ctrl.close();
    }
  });
  let sseMetrics = null;
  await requestLlmCompletion({
    provider: proProv,
    settings: { chatProviders: [proProv], defaultChatProviderId: 'qiban-app', stream: true, temperature: 1.0 },
    messages: [{ role: 'user', content: 'hi' }],
    body: { stream: true },
    onCompletion: (_m, _p, metrics) => { sseMetrics = metrics; },
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'text/event-stream' }), body: sseBody })
  });
  check(() => assert.equal(sseMetrics.actualModel, 'deepseek-v4-pro') && assert.equal(sseMetrics.modelLabel, 'deepseek-v4-pro'));
  check(() => assert.equal(getLastRequestSnapshot().modelMismatch, false));

  // 33.3 Context summary & auto_summary auto-switch deepseek-v4-pro -> deepseek-v4-flash unless disabled
  const sumSt = makeStorage();
  const sumConvStore = saveAppStore({
    version: 1,
    characters: [{ id: 'c1', name: '恩雅', prompt: '温柔' }],
    conversations: [{ id: 'private:c1', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c1'] }],
    messages: {
      'private:c1': Array.from({ length: 14 }, (_, i) => ({
        id: `m${i}`, role: i % 2 === 0 ? 'user' : 'assistant', text: `第 ${i + 1} 轮对话内容`, createdAt: 1000 + i * 100, status: 'sent'
      }))
    }
  }, sumSt);
  let sumModel = '';
  const sumRes = await compressConversationHistory({
    store: sumConvStore, conversationId: 'private:c1', keepRecent: 4,
    chatSettings: { chatProviders: [proProv], defaultChatProviderId: 'qiban-app', model: 'deepseek-v4-pro', stream: false },
    storage: sumSt,
    fetchImpl: async (_u, init) => {
      sumModel = JSON.parse(init.body).model;
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: sumModel, choices: [{ message: { content: '精简摘要内容' } }] }) };
    }
  });
  check(() => assert.equal(sumModel, 'deepseek-v4-flash', 'summary compression auto-switches deepseek-v4-pro to deepseek-v4-flash'));
  check(() => assert.equal(sumRes.lightModelSwitched, true) && assert.equal(sumRes.modelUsed, 'deepseek-v4-flash'));

  const noSwitch = resolveBackgroundLightProvider({ chatProviders: [proProv], defaultChatProviderId: 'qiban-app', model: 'deepseek-v4-pro' }, { advancedSettings: { backgroundLightModelEnabled: false }, storage: sumSt });
  check(() => assert.equal(noSwitch.switched, false) && assert.equal(noSwitch.model, 'deepseek-v4-pro'));

  // 33.4 Global system prompt persistence & prompt_builder injection + native source contract checks
  saveCompanionGlobalPrompt('全局铁律：{{char}} 温柔回应 {{user}}。', sumSt);
  check(() => assert.equal(getCompanionGlobalPrompt(sumSt), '全局铁律：{{char}} 温柔回应 {{user}}。'));
  const webSys = buildSystemPrompt({ character: { id: 'c1', name: '恩雅', prompt: '角色卡' }, conversation: { id: 'private:c1', mode: 'companion' }, storage: sumSt });
  check(() => assert.ok(webSys.includes('【全局系统规则】') && webSys.includes('全局铁律：恩雅 温柔回应 你。'), 'Web fallback injects saved companion globalPrompt with macro substitution'));

  const swiftCtrl = await readFile(join(ROOT, 'ios/Sources/ChatModuleController.swift'), 'utf-8');
  const swiftSrv = await readFile(join(ROOT, 'ios/Sources/ChatModuleServer.swift'), 'utf-8');
  const javaBroker = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/NetworkBroker.java'), 'utf-8');
  const javaMain = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/MainActivity.java'), 'utf-8');
  const bridgeSrc = await readFile(join(ROOT, 'chat-adapter/bridge.js'), 'utf-8');
  check(() => assert.ok(swiftCtrl.includes('resolveManagedPayload(') && javaBroker.includes('resolveManagedPayload('), 'both iOS & Android managed proxies preserve explicit frontend model/temperature'));
  check(() => assert.ok(swiftCtrl.includes('case "getGlobalPrompt":') && swiftCtrl.includes('case "setGlobalPrompt":') && swiftCtrl.includes('globalPromptSync'), 'iOS exposes globalPrompt bridge & hot-sync'));
  check(() => assert.ok(javaMain.includes('"getGlobalPrompt"') && javaMain.includes('"setGlobalPrompt"') && javaMain.includes('globalPromptSync'), 'Android exposes globalPrompt bridge & hot-sync'));
  check(() => assert.ok(bridgeSrc.includes('getGlobalPrompt()') && bridgeSrc.includes('setGlobalPrompt(text)') && bridgeSrc.includes("event.type==='globalPromptSync'"), 'bridge.js exposes globalPrompt read/write & hot-sync'));
  check(() => assert.ok(swiftSrv.includes('func ensureRunning()') && swiftCtrl.includes('willEnterForegroundNotification') && swiftCtrl.includes('case "ensureLoopback":'), 'iOS loopback server keeps alive and auto-restarts on foreground/lock recovery'));
}

// 34. Pro Cost Hemostasis: background memory tasks -> Flash, auto_summary min-delta >=12 guardrail & dynamic tail tightening / Tail-Saver mode
{
  // 34.1 Background rollout / fusion / bond_diary auto-route deepseek-v4-pro -> deepseek-v4-flash (and respect opt-out)
  const bgSt = makeStorage();
  const proProv8e = { id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' };
  const proSettings8e = { chatProviders: [proProv8e], defaultChatProviderId: 'qiban-app', model: 'deepseek-v4-pro', stream: true, reasoningEffort: 'high' };
  const char8e = { id: 'c_8e', qibanId: 'qb_8e', name: '恩雅', prompt: '温柔细腻的伴侣' };
  const conv8e = { id: 'private:c_8e', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_8e'] };
  const baseTs = Date.UTC(2026, 11, 18, 12, 0, 0);
  const idleMsgs = Array.from({ length: 14 }, (_, i) => ({
    id: `r8e_${i + 1}`, role: i % 2 === 0 ? 'user' : 'assistant',
    text: `第 ${i + 1} 轮伴侣对话细节：傍晚散步与手冲咖啡`,
    createdAt: i < 12 ? baseTs + i * 60_000 : baseTs + 5 * 3600_000 + (i - 12) * 60_000,
    status: 'sent'
  }));
  saveAppStore({ version: 1, characters: [char8e], conversations: [conv8e], messages: { [conv8e.id]: idleMsgs }, activeConversationId: conv8e.id }, bgSt);

  // Seed main chat snapshot to verify background rollout/fusion/diary never overwrite it
  await requestLlmCompletion({
    provider: proProv8e, settings: { ...proSettings8e, stream: false },
    messages: [{ role: 'user', content: 'MAIN_CHAT_SNAP_GUARD' }],
    body: { stream: false, __qibanDiagKind: 'chat' },
    fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-pro', choices: [{ message: { content: 'ok' } }] }) })
  });

  // 34.1a memory_rollout routes Pro -> Flash
  const rolloutReqModels = [];
  const validRolloutTxt = '标题: 傍晚散步与手冲咖啡\n日期: 2026-12-18\n标签: 散步、咖啡\n心情: 温暖松弛\n摘要: 两人傍晚沿江散步并聊起手冲耶加雪菲的香气，约定周末再去老书店。\n瞬间: “周末一起去老书店吧”';
  const rollResPro = await maybeRunMemoryRollout({
    conversationId: conv8e.id, character: char8e, reason: 'idle',
    chatSettings: proSettings8e, storage: bgSt, upsertUnifiedMemory: async () => true,
    fetchImpl: async (_u, init) => {
      const body = JSON.parse(init.body);
      rolloutReqModels.push(body.model);
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-flash', choices: [{ message: { content: validRolloutTxt } }] }) };
    }
  });
  check(() => assert.equal(rollResPro.ran, true, 'rollout succeeds under Pro chat settings'));
  check(() => assert.equal(rolloutReqModels[0], 'deepseek-v4-flash', 'memory_rollout auto-switches deepseek-v4-pro -> deepseek-v4-flash'));
  check(() => assert.equal(rollResPro.modelUsed, 'deepseek-v4-flash') && assert.equal(rollResPro.lightModelSwitched, true));

  // 34.1b memory_fusion routes Pro -> Flash
  const v8e = loadSoulVault(bgSt);
  const baseRoll = v8e.personas.qb_8e.rollouts[0];
  v8e.personas.qb_8e.rollouts = [0, 1, 2, 3].map(idx => ({
    ...baseRoll, id: `rol_8e_${idx}`, title: `卷宗${idx + 1}`, date: `2026-12-${15 + idx}`, fused: false, isolated: false, createdAt: baseTs + idx * 1000
  }));
  saveSoulVault(v8e, bgSt);
  const fusionReqModels = [];
  const validFusionTxt = '无\n===目录===\n【关系基线】彼此默契陪伴。\n【称呼与雷区】自然称呼。\n【偏好习惯】喜欢手冲耶加雪菲。\n【共同回忆索引】2026-12-18 傍晚江边散步。\n【近期心事】期待周末老书店。\n【可查档主题】咖啡、散步。';
  const fusResPro = await maybeRunMemoryFusion({
    pid: 'qb_8e', character: char8e, date: new Date(baseTs + 10_000),
    chatSettings: proSettings8e, storage: bgSt, flush: () => {},
    fetchImpl: async (_u, init) => {
      const body = JSON.parse(init.body);
      fusionReqModels.push(body.model);
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-flash', choices: [{ message: { content: validFusionTxt } }] }) };
    }
  });
  check(() => assert.equal(fusResPro.ran, true, 'memory_fusion succeeds under Pro chat settings'));
  check(() => assert.equal(fusionReqModels[0], 'deepseek-v4-flash', 'memory_fusion auto-switches deepseek-v4-pro -> deepseek-v4-flash'));
  check(() => assert.equal(fusResPro.modelUsed, 'deepseek-v4-flash') && assert.equal(fusResPro.lightModelSwitched, true));

  // 34.1c bond_diary routes Pro -> Flash (and respects backgroundLightModelEnabled=false opt-out)
  const diaryReqModels = [];
  const diaryResPro = await generateBondDiary({
    character: char8e, pid: 'qb_8e', date: new Date(baseTs + 20_000),
    chatSettings: proSettings8e, storage: bgSt, searchUnified: async () => '', flush: () => {},
    fetchImpl: async (_u, init) => {
      const body = JSON.parse(init.body);
      diaryReqModels.push(body.model);
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-flash', choices: [{ message: { content: '今晚江风很轻，想起你聊起耶加雪菲和周末老书店时的神情，心里悄悄暖了一下。' } }] }) };
    }
  });
  check(() => assert.equal(diaryResPro.ok, true, 'bond_diary succeeds under Pro chat settings'));
  check(() => assert.equal(diaryReqModels[0], 'deepseek-v4-flash', 'bond_diary auto-switches deepseek-v4-pro -> deepseek-v4-flash'));
  check(() => assert.equal(diaryResPro.modelUsed, 'deepseek-v4-flash') && assert.equal(diaryResPro.lightModelSwitched, true));
  check(() => assert.ok(getLastRequestSnapshot().messages.some(m => m.content === 'MAIN_CHAT_SNAP_GUARD'), 'rollout/fusion/diary background calls never overwrite main chat lastRequestSnapshot'));

  const diaryOptOut = await generateBondDiary({
    character: char8e, pid: 'qb_8e', date: new Date(baseTs + 30_000),
    chatSettings: proSettings8e, advancedSettings: { backgroundLightModelEnabled: false }, storage: bgSt, searchUnified: async () => '', flush: () => {},
    fetchImpl: async (_u, init) => {
      const body = JSON.parse(init.body);
      diaryReqModels.push(body.model);
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-pro', choices: [{ message: { content: '关掉轻量开关时保持原模型。' } }] }) };
    }
  });
  check(() => assert.equal(diaryOptOut.ok, true) && assert.equal(diaryReqModels[1], 'deepseek-v4-pro') && assert.equal(diaryOptOut.lightModelSwitched, false, 'backgroundLightModelEnabled=false keeps original Pro model'));

  // Also verify deepseek-pro -> deepseek-flash fallback
  const shortProProv = { id: 'custom_ds', protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-test', model: 'deepseek-pro' };
  const shortSwitch = resolveBackgroundLightProvider({ chatProviders: [shortProProv], defaultChatProviderId: 'custom_ds', model: 'deepseek-pro' }, { storage: bgSt });
  check(() => assert.equal(shortSwitch.switched, true) && assert.equal(shortSwitch.model, 'deepseek-flash', 'deepseek-pro switches to deepseek-flash'));

  // 34.2 auto_summary minimum compressible delta guardrail (uncompressedCount - keepRecent >= 12) + keepRecent validation
  check(() => assert.equal(AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS, 12));
  const loopSt = makeStorage();
  const makeLongReplySeries = (count, startIdx = 1) => Array.from({ length: count }, (_, i) => ({
    id: `lr_${startIdx + i}`, role: i % 2 === 0 ? 'user' : 'assistant',
    text: i % 2 === 0 ? `第${startIdx + i}轮用户发言：` + '继续聊聊刚才的剧情细节和约定吧。'.repeat(12) : `第${startIdx + i}轮长文回复：` + '窗外雨声敲打着琉璃瓦，灯光在木桌上投下温润光晕。'.repeat(110),
    attachments: [], createdAt: 100_000 + (startIdx + i) * 1000, status: 'sent', meta: {}
  }));
  const loopConv = { id: 'private:c_loop', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_loop'], qibanContextSummary: '前情摘要', qibanSummaryUpToId: 'lr_20' };
  // 20 compressed + 22 uncompressed (keepRecent=20 -> only 2 compressible, yet estimatedTokens > 20,000!)
  const msgsAfter2Turns = makeLongReplySeries(42, 1);
  const evalLoop2 = evaluateAutoSummaryTrigger({ conversation: loopConv, messages: msgsAfter2Turns, storage: loopSt });
  check(() => assert.ok(evalLoop2.estimatedTokens >= 20_000, 'reproduces real-device 22 long uncompressed messages > 20,000 tok'));
  check(() => assert.equal(evalLoop2.uncompressedCount, 22) && assert.equal(evalLoop2.compressibleCount, 2));
  check(() => assert.equal(evalLoop2.shouldTrigger, false, '22 uncompressed messages (delta=2 < 12) MUST NOT re-trigger compression loop'));
  check(() => assert.equal(evalLoop2.reason, 'min-delta-cooldown'));

  // 20 compressed + 31 uncompressed (delta=11 < 12) -> still blocked
  const evalLoop11 = evaluateAutoSummaryTrigger({ conversation: loopConv, messages: makeLongReplySeries(51, 1), storage: loopSt });
  check(() => assert.equal(evalLoop11.compressibleCount, 11) && assert.equal(evalLoop11.shouldTrigger, false) && assert.equal(evalLoop11.reason, 'min-delta-cooldown', 'delta=11 still cooled down'));

  // 20 compressed + 32 uncompressed (delta=12 >= 12) -> triggers cleanly
  const evalLoop12 = evaluateAutoSummaryTrigger({ conversation: loopConv, messages: makeLongReplySeries(52, 1), storage: loopSt });
  check(() => assert.equal(evalLoop12.compressibleCount, 12) && assert.equal(evalLoop12.shouldTrigger, true) && assert.equal(evalLoop12.reason, 'token-threshold', 'delta=12 allows token-threshold compression'));

  // Settings keepRecent validation: never closer than 12 to msgThreshold
  const clampedAdv = saveAdvancedSettings({ autoSummaryMsgThreshold: 24, autoSummaryKeepRecent: 20 }, loopSt);
  check(() => assert.equal(clampedAdv.autoSummaryMsgThreshold, 24) && assert.equal(clampedAdv.autoSummaryKeepRecent, 12, 'saveAdvancedSettings clamps keepRecent <= msgThreshold - 12'));

  // 34.3 stateCardTail cap (core + newest fields), dedupeTailBlock asymmetric truncation fix, and Tail-Saver mode (3,000 -> 1,200)
  check(() => assert.equal(DYNAMIC_TAIL_SAVER_MAX_CHARS, 1200));
  const bloatedCard = {
    场景: '深夜灯火柔和的顶层书房窗边，雨滴敲打落地窗',
    穿着: '米白色羊毛针织开衫与深蓝长裙',
    身体: '靠在沙发扶手边，呼吸平稳放松',
    心境: '温柔安心且略带困意',
    旧字段1: '最早写入且已经陈旧的详细状态描写，'.repeat(8),
    旧字段2: '第二早写入的陈旧详细状态描写，'.repeat(8),
    旧字段3: '第三早写入的陈旧详细状态描写，'.repeat(8),
    旧字段4: '第四早写入的陈旧详细状态描写，'.repeat(8),
    旧字段5: '第五早写入的陈旧详细状态描写，'.repeat(8),
    旧字段6: '第六早写入的陈旧详细状态描写，'.repeat(8),
    最新情绪细节: '眼角微弯，指尖轻轻搭在杯沿上',
    最新互动距离: '两人并肩坐在地毯旁，相距半步'
  };
  const cappedStd = formatStateTail(bloatedCard);
  const cappedSaver = formatStateTail(bloatedCard, { maxChars: STATE_TAIL_SAVER_MAX_CHARS });
  check(() => assert.ok(cappedStd.length <= STATE_TAIL_MAX_CHARS, `standard formatStateTail capped <= ${STATE_TAIL_MAX_CHARS} (got ${cappedStd.length})`));
  check(() => assert.ok(cappedSaver.length <= STATE_TAIL_SAVER_MAX_CHARS, `saver formatStateTail capped <= ${STATE_TAIL_SAVER_MAX_CHARS} (got ${cappedSaver.length})`));
  for (const coreKey of DEFAULT_STATE_FIELDS) {
    check(() => assert.ok(cappedStd.includes(`${coreKey}:`) && cappedSaver.includes(`${coreKey}:`), `capped stateCardTail preserves core field ${coreKey}`));
  }
  check(() => assert.ok(cappedStd.includes('最新互动距离:') && cappedStd.includes('最新情绪细节:') && !cappedStd.includes('旧字段1:'), 'capped stateCardTail prioritizes newest extra fields over oldest stale fields'));

  // Even when all 4 core fields are max-length (160 chars each), saver cap still preserves all 4 core fields within budget
  const hugeCoreCard = { 场景: '景'.repeat(160), 穿着: '衣'.repeat(160), 身体: '身'.repeat(160), 心境: '心'.repeat(160) };
  const hugeCoreTail = formatStateTail(hugeCoreCard, { maxChars: STATE_TAIL_SAVER_MAX_CHARS });
  check(() => assert.ok(hugeCoreTail.length <= STATE_TAIL_SAVER_MAX_CHARS && DEFAULT_STATE_FIELDS.every(k => hugeCoreTail.includes(`${k}:`)), 'huge 4x160 core fields survive inside STATE_TAIL_SAVER_MAX_CHARS cap'));

  // dedupeTailBlock catches asymmetric truncation between dynamicKb (shorter body due to metadata prefix) and unifiedBlock (longer body)
  const longSharedMem = '傍晚在老城区书店避雨时一起挑选绝版诗集，老板送了两张手绘书签，后来又去街角喝了桂花酒酿圆子并约好下个月看流星雨。'.repeat(6);
  const kbTruncBullet = `【智能长期记忆（结构化记忆库）】\n- [共同经历｜触发｜重要度80｜用途：自然衔接彼此一起经历过的事，保持情感温度与连续记忆细节描写] 书店避雨：${longSharedMem.slice(0, 260)}…`;
  const uniLongBullet = `【本机统一记忆召回（主页／通话／通讯共享）】\n- 书店避雨：${longSharedMem.slice(0, 290)}…\n- 独有记忆：喜欢在深夜听黑胶大提琴独奏`;
  const uniDedupAsym = dedupeTailBlock(uniLongBullet, [kbTruncBullet]);
  check(() => assert.ok(!uniDedupAsym.includes('书店避雨') && uniDedupAsym.includes('黑胶大提琴独奏'), 'dedupeTailBlock deduplicates asymmetrically truncated unifiedBlock vs dynamicKb bullets'));

  // End-to-end buildPrivateMessages with Tail-Saver mode ON vs OFF
  const tsSt = makeStorage();
  saveSoulPrefs({ stateCard: true, stateCardMode: 'detailed', timeAware: true }, tsSt);
  const tsChar = { id: 'c_ts', qibanId: 'qb_ts', name: '恩雅', prompt: '温柔陪伴' };
  const tsConv = { id: 'private:c_ts', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_ts'], qibanStateCard: { base: bloatedCard, baseMsgId: 'm0', updatedAt: 1000 } };
  const hugeKbFn = ({ maxTotalChars }) => {
    const raw = `【智能知识库（按分类、权重与提示词映射自动激活）】\n- [故事｜触发｜权重80] 长设定：${'动态知识库详细世界观设定说明。'.repeat(80)}`;
    return maxTotalChars > 0 ? raw.slice(0, maxTotalChars) : raw;
  };
  const hugeUniFn = async () => `【本机统一记忆召回（主页／通话／通讯共享）】\n- ${'统一记忆召回片段内容。'.repeat(45)}`;
  const userQ = '今晚月色真好，我们聊会儿天吧。';

  const stdMsgs = await buildPrivateMessages({
    conversation: tsConv, character: tsChar, history: [], userText: userQ,
    searchMemory: hugeUniFn, kbBuilder: hugeKbFn, storage: tsSt, date: new Date(2026, 11, 18, 22, 0)
  });
  const stdUser = stdMsgs.at(-1).content;
  const stdPrefix = stdUser.slice(0, stdUser.indexOf('【用户本轮消息】\n') + '【用户本轮消息】\n'.length);
  check(() => assert.ok(stdPrefix.length <= DYNAMIC_TAIL_MAX_CHARS && stdPrefix.length > DYNAMIC_TAIL_SAVER_MAX_CHARS, `default tail mode allows up to 3,000 chars (got ${stdPrefix.length})`));

  saveAdvancedSettings({ tailSaverEnabled: true }, tsSt);
  check(() => assert.equal(getAdvancedSettings(tsSt).tailSaverEnabled, true, 'tailSaverEnabled persists in advanced settings'));
  const saverMsgs = await buildPrivateMessages({
    conversation: tsConv, character: tsChar, history: [], userText: userQ,
    searchMemory: hugeUniFn, kbBuilder: hugeKbFn, storage: tsSt, date: new Date(2026, 11, 18, 22, 0)
  });
  const saverUser = saverMsgs.at(-1).content;
  const saverPrefix = saverUser.slice(0, saverUser.indexOf('【用户本轮消息】\n') + '【用户本轮消息】\n'.length);
  check(() => assert.ok(saverPrefix.length <= DYNAMIC_TAIL_SAVER_MAX_CHARS, `Tail-Saver mode caps total dynamic tail <= ${DYNAMIC_TAIL_SAVER_MAX_CHARS} chars (got ${saverPrefix.length})`));
  check(() => assert.ok(saverPrefix.includes('【当前状态卡') && saverPrefix.includes('场景:') && saverPrefix.includes('【现实时间感知】'), 'Tail-Saver preserves stateCardTail & timeCtx'));
  check(() => assert.ok(saverUser.endsWith(`【用户本轮消息】\n${userQ}`), 'Tail-Saver never truncates user message'));
  check(() => assert.ok(saverPrefix.length < stdPrefix.length, `Tail-Saver significantly shrinks tail (${saverPrefix.length} < ${stdPrefix.length})`));

  // Diagnostics summary & settings UI wiring check
  const diagSum8e = collectSettingsSummary({ storage: tsSt });
  check(() => assert.equal(diagSum8e.tailSaverEnabled, true));
  const diagMd8e = buildDiagnosticsMarkdown({ settingsSummary: diagSum8e, logs: [] });
  check(() => assert.ok(diagMd8e.includes('尾槽省流: 开(1200字)'), 'diagnostics markdown reports tail-saver mode status'));
  const uiSetSrc = await readFile(join(SHELL, 'js/ui_settings.js'), 'utf-8');
  check(() => assert.ok(uiSetSrc.includes('id="set-tail-saver"') && uiSetSrc.includes('AUTO_SUMMARY_MIN_COMPRESSIBLE_MSGS'), 'ui_settings.js exposes tail-saver toggle & keepRecent min-delta guardrail'));
}
clearDiagLogs();

console.log(JSON.stringify({ chatShellChecks: checks, passed: true, noNetwork: true }));
