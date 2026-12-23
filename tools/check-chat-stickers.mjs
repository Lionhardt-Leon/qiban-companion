import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  MAX_STICKER_ZIP_BYTES,
  MAX_STICKERS_PER_CHARACTER,
  deriveStickerLabel,
  parseZipImageEntries,
  streamZipImageEntries,
  parseVisionMetadata,
  resolveCharacterStickerPack,
  selectCandidateStickers,
  buildStickerCapabilityPrompt,
  buildStickerDecisionMessages,
  parseStickerDecision,
  extractStickerFromReply,
  formatHistoryStickerHint
} from '../chat-adapter/stickers-core.js';
import {
  ADVANCED_SETTINGS_KEY,
  STICKER_VISION_PROMPT_MAX_CHARS,
  getAdvancedSettings,
  saveAdvancedSettings,
  saveSettings
} from '../chat-shell/js/settings.js';
import {
  DEFAULT_STICKER_VISION_PROMPT,
  DEFAULT_STICKER_VISION_SYSTEM_PROMPT,
  STICKER_STORAGE_KEY,
  analyzeStickerImage,
  analyzeStickerWithVision,
  buildStickerVisionMessages,
  getCharacterStickerPack,
  isStickerPendingTag,
  resolveStickerVisionProvider,
  saveWebPackForCharacter,
  updateStickerMeta
} from '../chat-shell/js/sticker_service.js';
import {
  formatStickerVisionSummary,
  listStickerVisionProviderOptions,
  renderStickerVisionSettings
} from '../chat-shell/js/ui_sticker_vision.js';
import { getLastRequestSnapshot, requestLlmCompletion } from '../chat-shell/js/llm_request.js';
import {
  WEBDAV_ALLOWED_KEYS,
  WEBDAV_FORBIDDEN_KEYS,
  applyWebDavSnapshot,
  assertSnapshotSafe,
  buildWebDavSnapshot
} from '../chat-shell/js/webdav_sync.js';
import { REPLY_LENGTH_KEY, getReplyLengthPresetId, setReplyLengthPresetId } from '../chat-shell/js/composer_guardrails.js';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = entry.nameBytes || Buffer.from(entry.name, 'utf-8');
    const raw = Buffer.from(entry.data);
    const method = entry.deflate ? 8 : 0;
    const payload = entry.deflate ? zlib.deflateRawSync(raw) : raw;
    const flags = entry.utf8Flag === false ? 0 : 0x0800;
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBytes, payload);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);

    offset += local.length + nameBytes.length + payload.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, eocd]);
}

// 1. 1 GB ZIP limit + chunked streaming ZIP extraction (UTF-8 + GBK + skips __MACOSX & txt)
assert.equal(MAX_STICKER_ZIP_BYTES, 1024 * 1024 * 1024);
assert.ok(MAX_STICKERS_PER_CHARACTER >= 500);

const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const gbkLace = Buffer.from([0xc0, 0xd9, 0xcb, 0xbf, 0x2e, 0x70, 0x6e, 0x67]); // "蕾丝.png" in GBK
const zip = buildZip([
  { name: '爱蜜莉雅表情包/01_开心.png', data: fakePng, deflate: true },
  { nameBytes: gbkLace, utf8Flag: false, data: fakePng, deflate: false },
  { name: '__MACOSX/._01_开心.png', data: fakePng, deflate: false },
  { name: '爱蜜莉雅表情包/readme.txt', data: 'ignore me', deflate: true }
]);

const parsed = parseZipImageEntries(zip, payload => new Uint8Array(zlib.inflateRawSync(payload)));
assert.equal(parsed.entries.length, 2);
assert.equal(deriveStickerLabel(parsed.entries[0].name, 1), '开心');
assert.equal(deriveStickerLabel(parsed.entries[1].name, 2), '蕾丝');

const streamed = [];
let rangeReads = 0;
const streamSummary = await streamZipImageEntries(
  zip.byteLength,
  async (start, end) => {
    rangeReads++;
    return new Uint8Array(zip.subarray(start, end));
  },
  payload => new Uint8Array(zlib.inflateRawSync(payload)),
  async entry => {
    streamed.push(entry.name);
    return true;
  }
);
assert.equal(streamSummary.total, 2);
assert.deepEqual(streamed, ['01_开心.png', '蕾丝.png']);
assert.ok(rangeReads >= 4);

// 2. AI vision metadata parser
const vision = parseVisionMetadata(
  '```json\n{"label":"蕾丝","tags":["蕾丝","睡衣","害羞"],"details":"身穿黑色蕾丝花边睡衣，微微低头微笑","background":"暖光卧室","usage":"对方想看蕾丝或晚上聊天时"}\n```',
  '蕾丝'
);
assert.equal(vision.label, '蕾丝');
assert.deepEqual(vision.tags, ['蕾丝', '睡衣', '害羞']);
assert.ok(vision.details.includes('蕾丝花边'));
assert.equal(vision.background, '暖光卧室');
assert.equal(vision.analyzed, true);

// 3. Per-character isolation + rich vision metadata + Step-1 awareness prompt
const emilia = { id: 'char_emilia', qibanId: 'uuid-emilia', name: '爱蜜莉雅', prompt: '温柔可爱的银发少女。' };
const enya = { id: 'char_enya', qibanId: 'uuid-enya', name: '恩雅' };
const webStore = {
  'qiban:uuid-emilia': {
    enabled: true,
    stickers: [
      { id: 'w1', label: '开心', name: '开心.png', mime: 'image/png', size: 12, dataRef: 'media:1', tags: ['开心', '微笑'], details: '双手托腮开心笑着', background: '明亮客厅', usage: '心情好时', analyzed: true },
      { id: 'w2', label: '蕾丝', name: '蕾丝.png', mime: 'image/png', size: 12, dataRef: 'media:2', tags: ['蕾丝', '睡衣', '害羞'], details: '身穿黑色蕾丝花边睡衣，眼神微羞', background: '暖光卧室', usage: '对方说想看蕾丝时', analyzed: true }
    ]
  }
};
const nativeContacts = [
  {
    id: 'qiban_uuid-emilia',
    qibanId: 'uuid-emilia',
    stickers: {
      enabled: true,
      items: [{ id: 's1', label: '吃惊', name: '吃惊.webp', mime: 'image/webp', size: 20, url: 'qiban-stickers/uuid-emilia/s1.webp', tags: ['吃惊', '惊讶'], details: '睁大眼睛一脸震惊', background: '简洁纯色背景', usage: '听到意外消息时', analyzed: true }]
    }
  }
];

const emiliaPack = resolveCharacterStickerPack(emilia, webStore, nativeContacts);
assert.equal(emiliaPack.stickers.length, 3);
assert.equal(resolveCharacterStickerPack(enya, webStore, nativeContacts).stickers.length, 0);

const awareness = buildStickerCapabilityPrompt(emilia, webStore, nativeContacts);
assert.ok(awareness.includes('蕾丝'));
assert.ok(awareness.includes('绝不要说“我发不了图片'));
assert.equal(buildStickerCapabilityPrompt(enya, webStore, nativeContacts), '');

// 4. Candidate ranking even with 200+ stickers ensures "想看蕾丝" ranks "蕾丝" #1
const hugeList = Array.from({ length: 200 }, (_, i) => ({
  id: `b${i}`,
  label: `日常${i}`,
  tags: ['日常'],
  details: '普通日常表情',
  background: '白底',
  usage: '普通聊天'
}));
hugeList.push(emiliaPack.stickers.find(s => s.id === 'w2'));
const ranked = selectCandidateStickers(hugeList, '我想看蕾丝呀', 80);
assert.equal(ranked.length, 80);
assert.equal(ranked[0].id, 'w2');

// 5. Step-2 follow-up decision prompt & parser
const decisionMsgs = buildStickerDecisionMessages({
  character: emilia,
  stickers: emiliaPack.stickers,
  recentMessages: [{ role: 'user', text: '晚上好' }],
  userText: '想看蕾丝',
  assistantText: '哼，真拿你没办法，给你看一眼好了～'
});
assert.equal(decisionMsgs.length, 2);
assert.ok(decisionMsgs[0].content.includes('明确命中必发'));
assert.ok(decisionMsgs[1].content.includes('身穿黑色蕾丝花边睡衣'));
assert.ok(decisionMsgs[1].content.includes('暖光卧室'));

const sendYes = parseStickerDecision('{"send":true,"stickerId":"w2"}', emiliaPack.stickers);
assert.equal(sendYes.send, true);
assert.equal(sendYes.sticker.id, 'w2');
assert.equal(sendYes.attachment.source, 'sticker');
assert.equal(sendYes.attachment.dataRef, 'media:2');

const sendByLabel = parseStickerDecision('```json\n{"send":true,"stickerId":"蕾丝"}\n```', emiliaPack.stickers);
assert.equal(sendByLabel.send, true);
assert.equal(sendByLabel.sticker.id, 'w2');

const sendNo = parseStickerDecision('{"send":false}', emiliaPack.stickers);
assert.equal(sendNo.send, false);
assert.equal(sendNo.attachment, null);

const sendInvalid = parseStickerDecision('{"send":true,"stickerId":"nonexistent"}', emiliaPack.stickers);
assert.equal(sendInvalid.send, false);

// 6. Inline tag fallback still strips cleanly from Step-1 text and preserves matched sticker for Step-2 follow-up
const inline = extractStickerFromReply('给你看一眼哦 [sticker:w2]', emilia, webStore, nativeContacts);
assert.equal(inline.text, '给你看一眼哦');
assert.equal(inline.matchedSticker.id, 'w2');

const historyHint = formatHistoryStickerHint({
  role: 'assistant',
  text: '',
  attachments: [sendYes.attachment]
});
assert.equal(historyHint.attachments.length, 0);
assert.ok(historyHint.text.includes('补发了表情包：蕾丝'));

// 7. Custom stickerVisionPrompt + independent stickerVisionProviderId routing, fallback, refusal interception & WebDAV sync
{
  const makeStorage = () => {
    const map = new Map();
    return {
      getItem: k => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: k => map.delete(k)
    };
  };
  const st = makeStorage();
  assert.equal(STICKER_VISION_PROMPT_MAX_CHARS, 1000);
  assert.equal(analyzeStickerImage, analyzeStickerWithVision);

  // 7A. Advanced settings persistence + 1000-char clamp + empty fallback
  const initAdv = getAdvancedSettings(st);
  assert.equal(initAdv.stickerVisionPrompt, '');
  assert.equal(initAdv.stickerVisionProviderId, '');

  const longPrompt = '自定义表情包识图规则：按JSON输出情绪和动作。' + '细'.repeat(1200);
  const savedAdv = saveAdvancedSettings({ stickerVisionPrompt: longPrompt, stickerVisionProviderId: 'lan_ollama_vl' }, st);
  assert.equal(savedAdv.stickerVisionPrompt.length, 1000);
  assert.equal(savedAdv.stickerVisionProviderId, 'lan_ollama_vl');

  // Empty/whitespace stickerVisionPrompt falls back to built-in anti-refusal default prompt
  saveAdvancedSettings({ stickerVisionPrompt: '   \n  ' }, st);
  assert.equal(getAdvancedSettings(st).stickerVisionPrompt, '');
  const defaultMsgs = buildStickerVisionMessages({ id: 'w1', name: '01_娇羞.png', label: '娇羞' }, '恩雅', 'data:image/png;base64,AA==', { storage: st });
  assert.equal(defaultMsgs[0].content, DEFAULT_STICKER_VISION_SYSTEM_PROMPT);
  assert.ok(defaultMsgs[1].content[0].text.includes(DEFAULT_STICKER_VISION_PROMPT));

  // Non-empty stickerVisionPrompt replaces built-in default prompt
  const customPromptText = '请直接输出单行：情绪：xxx｜神态：xxx｜适用场景：xxx，保留服饰与道具关键词';
  saveAdvancedSettings({ stickerVisionPrompt: customPromptText }, st);
  const customMsgs = buildStickerVisionMessages({ id: 'w1', name: '02_蕾丝.png', label: '蕾丝' }, '恩雅', 'data:image/png;base64,AA==', { storage: st });
  assert.notEqual(customMsgs[0].content, DEFAULT_STICKER_VISION_SYSTEM_PROMPT);
  assert.ok(customMsgs[1].content[0].text.includes(customPromptText));
  assert.ok(customMsgs[1].content[0].text.includes('恩雅') && customMsgs[1].content[0].text.includes('02_蕾丝.png'));

  // 7B. Independent provider routing (third-party Vision / LAN local vision) + safe fallback when missing or disabled
  const managedChat = { id: 'qiban-app', name: '栖伴托管', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' };
  const managedVision = { id: 'qiban-app-vision', name: '栖伴识图托管', protocol: 'qiban-app', baseUrl: 'https://qiban.app/vision/v1', apiKey: 'qiban-app-managed', model: 'qiban-vision' };
  const thirdPartyVision = { id: 'grok_vision', name: 'Grok 视觉通道', protocol: 'openai-chat', baseUrl: 'https://api.x.ai/v1', apiKey: 'sk-vision-secret-1234567890', model: 'grok-2-vision-latest' };
  const lanVision = { id: 'lan_ollama_vl', name: '局域网 Qwen-VL', protocol: 'openai-chat', baseUrl: 'http://192.168.1.50:11434/v1', apiKey: '', model: 'qwen2.5vl:7b' };
  const disabledVision = { id: 'disabled_vl', name: '已停用通道', protocol: 'openai-chat', baseUrl: 'https://off.example.com/v1', apiKey: 'sk-off', model: 'vl-off', enabled: false };
  const settings = saveSettings({
    chatProviders: [managedChat, managedVision, thirdPartyVision, lanVision, disabledVision],
    defaultChatProviderId: 'qiban-app',
    defaultImageCaptionProviderId: 'qiban-app-vision',
    stream: false
  }, st);

  // Selected LAN local vision channel -> routes directly to 192.168.1.50 with qwen2.5vl:7b
  const routeLan = resolveStickerVisionProvider(settings, { storage: st });
  assert.equal(routeLan.isCustomProvider, true);
  assert.equal(routeLan.fellBack, false);
  assert.equal(routeLan.provider.id, 'lan_ollama_vl');

  // Missing provider ID -> safely falls back to default vision channel
  const routeMissing = resolveStickerVisionProvider(settings, { providerId: 'deleted_channel', storage: st });
  assert.equal(routeMissing.isCustomProvider, false);
  assert.equal(routeMissing.fellBack, true);
  assert.equal(routeMissing.provider.id, 'qiban-app-vision');

  // Disabled provider ID -> safely falls back to default vision channel
  const routeDisabled = resolveStickerVisionProvider(settings, { providerId: 'disabled_vl', storage: st });
  assert.equal(routeDisabled.isCustomProvider, false);
  assert.equal(routeDisabled.fellBack, true);
  assert.equal(routeDisabled.provider.id, 'qiban-app-vision');

  // When no dedicated vision channel exists and default chat is deepseek-v4-pro -> falls back cleanly to Flash
  const noVisionSettings = { chatProviders: [managedChat], defaultChatProviderId: 'qiban-app', defaultImageCaptionProviderId: '', model: 'deepseek-v4-pro', stream: false };
  const routeFlashFallback = resolveStickerVisionProvider(noVisionSettings, { providerId: 'nonexistent', storage: st });
  assert.equal(routeFlashFallback.isCustomProvider, false);
  assert.equal(routeFlashFallback.fellBack, true);
  assert.equal(routeFlashFallback.provider.model, 'deepseek-v4-flash');

  // 7C. End-to-end analyzeStickerWithVision: routes to custom provider, sends custom prompt, protects main chat snapshot, and keeps refusal interception active!
  await requestLlmCompletion({
    provider: managedChat, settings,
    messages: [{ role: 'user', content: 'MAIN_CHAT_SNAP_MUST_SURVIVE_STICKER_VISION' }],
    body: { stream: false, __qibanDiagKind: 'chat' },
    fetchImpl: async () => ({
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ model: 'deepseek-v4-pro', choices: [{ message: { content: '主聊正常回复' } }] })
    })
  });

  const stkChar = { id: 'c_vis', qibanId: 'qb_vis', name: '恩雅' };
  const stkItem = { id: 'w1', label: '01', name: '01_害羞捂脸.png', dataUrl: 'data:image/png;base64,AAAA', tags: [], details: '', analyzed: false };
  saveWebPackForCharacter(stkChar, { enabled: true, stickers: [stkItem] }, st);

  saveAdvancedSettings({ stickerVisionProviderId: 'grok_vision', stickerVisionPrompt: customPromptText }, st);
  const calls = [];
  const okMeta = await analyzeStickerWithVision(stkItem, stkChar, {
    settings, storage: st,
    fetchImpl: async (url, init) => {
      calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return {
        ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ choices: [{ message: { content: '情绪：娇羞｜神态：脸红捂眼｜适用场景：被夸可爱时' } }] })
      };
    }
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.x.ai/v1/chat/completions');
  assert.equal(calls[0].body.model, 'grok-2-vision-latest');
  assert.ok(calls[0].body.messages[1].content[0].text.includes(customPromptText));
  assert.equal(okMeta.label, '娇羞');
  assert.equal(okMeta.tagStatus, 'done');
  assert.ok(getLastRequestSnapshot().messages.some(m => m.content === 'MAIN_CHAT_SNAP_MUST_SURVIVE_STICKER_VISION'), 'sticker vision call with __qibanBackground: true never overwrites main chat inspector snapshot');

  // Deleted provider ID at call time -> falls back to qiban-app-vision & empty prompt falls back to anti-refusal default
  saveAdvancedSettings({ stickerVisionProviderId: 'removed_id', stickerVisionPrompt: '' }, st);
  const fallbackMeta = await analyzeStickerWithVision(stkItem, stkChar, {
    settings, storage: st,
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return {
        ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ choices: [{ message: { content: '抱歉，我无法描述涉及敏感违规内容的图片。' } }] })
      };
    }
  });
  assert.equal(calls[1].url, 'https://qiban.app/vision/v1/chat/completions');
  assert.equal(calls[1].body.messages[0].content, DEFAULT_STICKER_VISION_SYSTEM_PROMPT);
  // Refusal interception & filename fallback STILL work!
  assert.equal(fallbackMeta.tagStatus, 'pending');
  assert.equal(fallbackMeta.refused, true);
  assert.equal(fallbackMeta.label, '害羞捂脸');
  assert.equal(fallbackMeta.details, '');
  updateStickerMeta(stkChar, stkItem, fallbackMeta, st);
  const savedAfterRefusal = getCharacterStickerPack(stkChar, { storage: st }).stickers[0];
  assert.equal(savedAfterRefusal.tagStatus, 'pending');
  assert.equal(isStickerPendingTag(savedAfterRefusal), true);
  assert.equal(savedAfterRefusal.label, '害羞捂脸');

  // Refusal interception ALSO remains active when a custom prompt & independent provider are configured!
  saveAdvancedSettings({ stickerVisionProviderId: 'lan_ollama_vl', stickerVisionPrompt: '输出图片标签' }, st);
  const customRefused = await analyzeStickerWithVision(stkItem, stkChar, {
    settings, storage: st,
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return {
        ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ choices: [{ message: { content: "I'm sorry, I cannot describe this inappropriate image." } }] })
      };
    }
  });
  assert.equal(calls[2].url, 'http://192.168.1.50:11434/v1/chat/completions');
  assert.equal(customRefused.tagStatus, 'pending');
  assert.equal(customRefused.refused, true);
  assert.equal(customRefused.label, '害羞捂脸');

  // 7D. UI helper options, summary badge & HTML output
  const opts = listStickerVisionProviderOptions(settings);
  assert.equal(opts[0].id, '');
  assert.ok(opts[0].label.includes('跟随默认'));
  assert.ok(opts.some(o => o.id === 'grok_vision') && opts.some(o => o.id === 'lan_ollama_vl'));
  assert.ok(!opts.some(o => o.id === 'qiban-app-vision') && !opts.some(o => o.id === 'disabled_vl'));
  const badge = formatStickerVisionSummary(settings, getAdvancedSettings(st));
  assert.ok(badge.includes('局域网 Qwen-VL') && badge.includes('自定义词'));
  const panelHtml = renderStickerVisionSettings({ open: true, settings, advanced: getAdvancedSettings(st) });
  assert.ok(panelHtml.includes('id="stk-vision-provider"') && panelHtml.includes('id="stk-vision-prompt"') && panelHtml.includes('id="stk-vision-reset"') && panelHtml.includes('恢复默认防拒答词'));

  // 7E. WebDAV backup whitelist & zero key leakage for all recent 3-wave preferences
  assert.ok(WEBDAV_ALLOWED_KEYS.includes(ADVANCED_SETTINGS_KEY));
  assert.ok(WEBDAV_ALLOWED_KEYS.includes(STICKER_STORAGE_KEY));
  assert.ok(WEBDAV_ALLOWED_KEYS.includes(REPLY_LENGTH_KEY));
  assert.ok(WEBDAV_FORBIDDEN_KEYS.includes('fritia_settings'));

  saveAdvancedSettings({
    tailSaverEnabled: true,
    autoSummaryLazyEnabled: true,
    softTokenThreshold: 40_000,
    hardTokenThreshold: 80_000,
    lazyIdleMinutes: 30,
    stickerVisionPrompt: '测试同步自定义打标词',
    stickerVisionProviderId: 'lan_ollama_vl'
  }, st);
  setReplyLengthPresetId('concise', { conversationId: 'private:c_vis', storage: st });
  setReplyLengthPresetId('standard', { asGlobal: true, storage: st });

  const snap = buildWebDavSnapshot(st);
  const snapJson = assertSnapshotSafe(snap);
  assert.ok(!snapJson.includes('sk-vision-secret-1234567890'), 'API keys from fritia_settings NEVER enter WebDAV snapshot');
  assert.ok(!('fritia_settings' in snap.data));
  assert.equal(snap.data[ADVANCED_SETTINGS_KEY].tailSaverEnabled, true);
  assert.equal(snap.data[ADVANCED_SETTINGS_KEY].softTokenThreshold, 40_000);
  assert.equal(snap.data[ADVANCED_SETTINGS_KEY].stickerVisionPrompt, '测试同步自定义打标词');
  assert.equal(snap.data[ADVANCED_SETTINGS_KEY].stickerVisionProviderId, 'lan_ollama_vl');
  assert.equal(snap.data[REPLY_LENGTH_KEY].globalDefault, 'standard');
  assert.equal(snap.data[REPLY_LENGTH_KEY].byConv['private:c_vis'], 'concise');
  assert.equal(snap.data[STICKER_STORAGE_KEY]['qiban:qb_vis'].stickers[0].tagStatus, 'pending');

  const restoredSt = makeStorage();
  applyWebDavSnapshot(snap, { mode: 'merge', storage: restoredSt });
  const restoredAdv = getAdvancedSettings(restoredSt);
  assert.equal(restoredAdv.tailSaverEnabled, true);
  assert.equal(restoredAdv.softTokenThreshold, 40_000);
  assert.equal(restoredAdv.hardTokenThreshold, 80_000);
  assert.equal(restoredAdv.lazyIdleMinutes, 30);
  assert.equal(restoredAdv.stickerVisionPrompt, '测试同步自定义打标词');
  assert.equal(restoredAdv.stickerVisionProviderId, 'lan_ollama_vl');
  assert.equal(getReplyLengthPresetId('private:c_vis', restoredSt), 'concise');
  assert.equal(getReplyLengthPresetId('private:other', restoredSt), 'standard');
  assert.equal(getCharacterStickerPack(stkChar, { storage: restoredSt }).stickers[0].tagStatus, 'pending');
}

console.log('Per-character AI sticker pack, 1GB streaming ZIP, vision metadata, custom prompt/provider routing & backup checks passed.');
