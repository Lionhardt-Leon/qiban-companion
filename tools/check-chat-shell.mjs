import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  STORAGE_KEY,
  appendMessage,
  loadAppStore,
  normalizeCharacterRecord,
  onStoreUpdated,
  saveAppStore
} from '../chat-shell/js/storage.js';
import {
  SETTINGS_KEY,
  THEME_KEY,
  getDefaultTtsProvider,
  getSettings,
  getThemeSettings,
  onSettingsUpdated,
  saveSettings,
  saveThemeSettings
} from '../chat-shell/js/settings.js';
import { escapeHtml, renderMarkdown } from '../chat-shell/js/markdown.js';
import {
  buildProviderRequest,
  isDeepSeekEndpoint,
  parseSseStream,
  requestLlmCompletion
} from '../chat-shell/js/llm_request.js';
import { buildPrivateMessages, requestCharacterReply } from '../chat-shell/js/chat_engine.js';
import { handleCallTurnDetail, handleSuspend, installSafeNativeHooks, shouldSuppressBulkAutoTts } from '../chat-shell/js/native_sync.js';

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
  check(() => assert.ok(!src.includes('fritia_long_term_memory') && !src.includes('chenbai_character_settings'), `${file} must not reference legacy RAG or graph memory`));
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
check(() => assert.equal(savedTheme.mode, 'dark'));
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

for (const lv of ['low', 'medium', 'high']) {
  const req = buildProviderRequest({ provider: dsProvider, settings: { temperature: 0.9, frequencyPenalty: 0.35, presencePenalty: 0.2 }, messages: sampleMsgs, reasoningEffort: lv, depth0Config: { activeSlot: 0, frequencyPenalty: 0, slots: [] } });
  check(() => assert.deepEqual(req.body.thinking, { type: 'enabled' }));
  check(() => assert.equal(req.body.reasoning_effort, lv));
  check(() => assert.equal(req.body.frequency_penalty, 0.35));
  check(() => assert.equal(req.body.presence_penalty, 0.2));
}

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

console.log(JSON.stringify({ chatShellChecks: checks, passed: true, noNetwork: true }));
