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
  CUSTOM_STICKER_JSON_CONTRACT,
  CUSTOM_STICKER_VISION_MAX_TOKENS,
  DEFAULT_STICKER_VISION_PROMPT,
  DEFAULT_STICKER_VISION_SYSTEM_PROMPT,
  STICKER_STORAGE_KEY,
  analyzeStickerImage,
  analyzeStickerWithVision,
  buildSlimStickerDecisionMessages,
  buildStickerVisionMessages,
  dispatchFollowUpSticker,
  formatStickerCatalogLine,
  getCharacterStickerPack,
  isStickerPendingTag,
  parseStickerVisionMetadata,
  resolveStickerVisionProvider,
  saveWebPackForCharacter,
  updateStickerMeta
} from '../chat-shell/js/sticker_service.js';
import { LEGACY_DETAILS_FALLBACK_MAX_CHARS, isStickerHeaderLiteral, stripStickerHeaderPrefix } from '../chat-shell/js/sticker_meta_parser.js';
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

// 5. Step-2 follow-up decision prompt (Phase 8I slim deterministic catalog + static system prefix) & parser
const decisionMsgs = buildStickerDecisionMessages({
  character: emilia,
  stickers: emiliaPack.stickers,
  recentMessages: [{ role: 'user', text: '晚上好' }],
  userText: '想看蕾丝',
  assistantText: '哼，真拿你没办法，给你看一眼好了～'
});
assert.equal(decisionMsgs.length, 2);
assert.ok(decisionMsgs[0].content.includes('明确命中必发'));
assert.ok(decisionMsgs[0].content.includes('w2') && decisionMsgs[0].content.includes('蕾丝') && decisionMsgs[0].content.includes('对方说想看蕾丝时'));
assert.ok(!decisionMsgs[0].content.includes('身穿黑色蕾丝花边睡衣'), 'normal complete 5-field sticker omits verbose details in slim catalog');
assert.ok(!decisionMsgs[0].content.includes('暖光卧室'), 'normal complete 5-field sticker omits background in slim catalog');
assert.ok(decisionMsgs[1].content.includes('想看蕾丝') && decisionMsgs[1].content.includes('给你看一眼好了～'));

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
  assert.equal(calls[0].body.max_tokens, CUSTOM_STICKER_VISION_MAX_TOKENS, 'custom vision tagging lifts max_tokens to 480');
  assert.equal(CUSTOM_STICKER_VISION_MAX_TOKENS, 480);
  assert.ok(calls[0].body.messages[1].content[0].text.includes(customPromptText));
  assert.ok(calls[0].body.messages[1].content[0].text.includes(CUSTOM_STICKER_JSON_CONTRACT), 'custom vision prompt auto-appends strict 5-field JSON contract');
  assert.ok(calls[0].body.messages[1].content[0].text.includes('"label"') && calls[0].body.messages[1].content[0].text.includes('"tags"') && calls[0].body.messages[1].content[0].text.includes('"details"') && calls[0].body.messages[1].content[0].text.includes('"background"') && calls[0].body.messages[1].content[0].text.includes('"usage"'));
  assert.equal(okMeta.label, '娇羞');
  assert.equal(okMeta.tagStatus, 'done');
  assert.ok(getLastRequestSnapshot().messages.some(m => m.content === 'MAIN_CHAT_SNAP_MUST_SURVIVE_STICKER_VISION'), 'sticker vision call with __qibanBackground: true never overwrites main chat inspector snapshot');

  // Deleted provider ID at call time -> falls back to qiban-app-vision & empty prompt falls back to anti-refusal default (max_tokens=120)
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
  assert.equal(calls[1].body.max_tokens, 120, 'default anti-refusal vision prompt keeps compact max_tokens=120');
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

// 8. Phase 8I: Chinese 5-field newline parser + follow-up catalog slimming + legacy misaligned fallback + deterministic Flash prefix
{
  // 8A. Chinese 5-field response with newline immediately after each header (verified in both sticker_meta_parser & stickers-core)
  const zhFiveFieldNewline = [
    '核心名称 / 标签：',
    '娇羞捂脸',
    '',
    '关键词（逗号分隔）：',
    '娇羞，脸红，捂脸，撒娇',
    '',
    '画面内容与细节：',
    '银发少女双手轻捂泛红脸颊，眼神微微闪躲望向镜头，唇角带着腼腆笑意。',
    '',
    '背景氛围：',
    '柔和暖光室内',
    '',
    '适用语境：',
    '被对方夸奖可爱或撒娇害羞时发送'
  ].join('\n');

  for (const parser of [parseStickerVisionMetadata, parseVisionMetadata]) {
    const res = parser(zhFiveFieldNewline, 'IMG_001', { filename: 'IMG_001.png' });
    assert.equal(res.label, '娇羞捂脸');
    assert.deepEqual(res.tags, ['娇羞', '脸红', '捂脸', '撒娇']);
    assert.ok(res.details.includes('双手轻捂泛红脸颊'));
    assert.equal(res.background, '柔和暖光室内');
    assert.equal(res.usage, '被对方夸奖可爱或撒娇害羞时发送');
    assert.equal(res.tagStatus, 'done');
    assert.equal(res.refused, false);
    assert.ok(!isStickerHeaderLiteral(res.label) && !res.tags.some(isStickerHeaderLiteral));
  }

  // Markdown / numbered mixed inline & newline headers
  const zhNumbered = [
    '1. **核心名称**：委屈巴巴',
    '2. **关键词（逗号分隔）**：',
    '委屈, 眼眶湿润, 求安慰',
    '3. 【画面细节】',
    '低头拉着衣角，眼睛水汪汪看着对方',
    '4. 背景氛围：昏暗窗边',
    '5. 适用语境：',
    '被冷落或想要讨抱抱安慰的时候'
  ].join('\n');
  const numRes = parseStickerVisionMetadata(zhNumbered, 'w9');
  assert.equal(numRes.label, '委屈巴巴');
  assert.deepEqual(numRes.tags, ['委屈', '眼眶湿润', '求安慰']);
  assert.ok(numRes.details.includes('低头拉着衣角'));
  assert.equal(numRes.background, '昏暗窗边');
  assert.equal(numRes.usage, '被冷落或想要讨抱抱安慰的时候');

  // Bare header literals with no values must NEVER be persisted as label/tags; refusal inside Chinese sections still intercepted!
  const headerOnly = '核心名称 / 标签：\n关键词（逗号分隔）：\n画面内容与细节：\n背景氛围：\n适用语境：';
  const headerOnlyRes = parseStickerVisionMetadata(headerOnly, '核心名称 / 标签：', { filename: '08_晚安撒娇.png' });
  assert.equal(headerOnlyRes.tagStatus, 'pending');
  assert.equal(headerOnlyRes.label, '晚安撒娇');
  assert.ok(!headerOnlyRes.label.includes('核心名称'));

  const refusedFiveField = '核心名称 / 标签：\n抱歉，无法描述敏感内容\n适用语境：\n违规不便展示';
  const refusedRes = parseStickerVisionMetadata(refusedFiveField, 'w8', { filename: '09_微醺红脸.webp' });
  assert.equal(refusedRes.tagStatus, 'pending');
  assert.equal(refusedRes.refused, true);
  assert.equal(refusedRes.label, '微醺红脸');
  assert.equal(stripStickerHeaderPrefix('核心名称 / 标签：开心'), '开心');
  assert.equal(stripStickerHeaderPrefix('关键词（逗号分隔）：'), '');

  // 8B. Tiered follow-up catalog: normal complete 5-field sticker stays ultra-slim (omits verbose description/background)
  const normalSticker = {
    id: 'w_ok',
    label: '晚安撒娇',
    tags: ['晚安', '撒娇', '睡衣', '困倦'],
    details: '超长冗长画面描写占位段落：少女抱着毛绒抱枕蜷缩在柔软的被窝里，眼皮微垂露出困倦却温柔的笑容，床头暖黄夜灯洒在脸颊与蕾丝袖口上',
    description: '超长冗长画面描写占位段落：绝不应出现在正常完整表情包的精简追发目录里',
    background: '暖黄灯光卧室床边',
    usage: '互道晚安或准备睡觉撒娇时',
    analyzed: true
  };
  const normalLine = formatStickerCatalogLine(normalSticker);
  assert.ok(normalLine.includes('w_ok') && normalLine.includes('晚安撒娇') && normalLine.includes('互道晚安或准备睡觉撒娇时') && normalLine.includes('晚安/撒娇'));
  assert.ok(!normalLine.includes('超长冗长画面描写'), 'normal 5-field sticker omits verbose details/description');
  assert.ok(!normalLine.includes('暖黄灯光卧室床边'), 'normal 5-field sticker omits background');

  // 8C. Legacy misaligned / empty-usage sticker: strips header literals & falls back to cleaned 80-100 chars of details/description
  const legacyMisaligned = {
    id: 'w_legacy',
    label: '核心名称 / 标签：',
    name: 'IMG_20261215_999.png',
    tags: ['关键词（逗号分隔）：'],
    description: [
      '核心名称 / 标签：',
      '黑丝蕾丝撩拨',
      '关键词（逗号分隔）：',
      '蕾丝、黑丝、害羞、撩拨',
      '画面内容与细节：',
      '银发少女身穿黑色蕾丝花边睡衣侧坐在床边微微歪头微笑，眼神含羞带俏望向对方，非常契合晚上亲密撒娇或对方主动说想看蕾丝睡衣时触发发送的专属旧图，后面这段超过一百字的冗余尾缀应当被安全截断不浪费额度'
    ].join('\n'),
    background: '',
    usage: ''
  };
  const legacyLine = formatStickerCatalogLine(legacyMisaligned);
  assert.ok(legacyLine.startsWith('w_legacy|细节:'), `legacy header-literal sticker omits bare headers and falls back to details: ${legacyLine}`);
  assert.ok(!legacyLine.includes('核心名称 / 标签') && !legacyLine.includes('关键词（逗号分隔）') && !legacyLine.includes('画面内容与细节'), 'strips all residual Chinese header literals');
  assert.ok(legacyLine.includes('黑丝蕾丝撩拨') && legacyLine.includes('蕾丝、黑丝、害羞、撩拨') && legacyLine.includes('黑色蕾丝花边睡衣') && legacyLine.includes('晚上亲密撒娇'), 'retains real keywords and scene clues from cleaned details');
  assert.ok(!legacyLine.includes('冗余尾缀应当被安全截断'), 'caps legacy details fallback within 80-100 chars');
  const detailPart = legacyLine.split('细节:')[1] || '';
  assert.ok(detailPart.length >= 80 && detailPart.length <= 100 && LEGACY_DETAILS_FALLBACK_MAX_CHARS >= 80 && LEGACY_DETAILS_FALLBACK_MAX_CHARS <= 100, `legacy fallback length stays in [80, 100] (got ${detailPart.length})`);

  // Also test missing-usage legacy sticker with plain details (no embedded headers)
  const legacyPlain = {
    id: 'w_legacy_plain',
    label: '日常图',
    tags: [],
    details: '少女在雨夜窗边捧着一杯冒热气的大吉岭红茶轻轻吹气，眼神温柔带着一丝想念，暖黄的台灯光晕洒在针织毛衣肩头与桌面书页之间，非常适合下雨天、晚上聊天、或者对方工作疲惫求安慰时用来表达温暖陪伴与关切心情的氛围感表情图，此处超过一百字的尾部说明应被截断掉',
    background: '',
    usage: ''
  };
  const legacyPlainLine = formatStickerCatalogLine(legacyPlain);
  assert.ok(legacyPlainLine.includes('w_legacy_plain') && legacyPlainLine.includes('日常图') && legacyPlainLine.includes('大吉岭红茶') && legacyPlainLine.includes('工作疲惫求安慰'));
  assert.ok(!legacyPlainLine.includes('此处超过一百字的尾部说明'));
  const plainDetailLen = (legacyPlainLine.split('细节:')[1] || '').length;
  assert.ok(plainDetailLen >= 80 && plainDetailLen <= 100, `plain legacy details fallback stays in [80, 100] (got ${plainDetailLen})`);

  // 8D. Deterministic catalog order + byte-identical messages[0] across different queries + <state> stripped + 1-2 turn compact context + token budget
  const mixedPack = [normalSticker, legacyMisaligned, legacyPlain];
  const turnA = buildSlimStickerDecisionMessages({
    character: emilia,
    stickers: mixedPack,
    recentMessages: [
      { role: 'user', text: '很早以前的无关消息1' },
      { role: 'assistant', text: '很早以前的无关回复1' },
      { role: 'user', text: '上一轮用户问候' },
      { role: 'assistant', text: '上一轮温柔回复\n<state>\n心境：开心\n</state>' },
      { role: 'user', text: '想看蕾丝' },
      { role: 'assistant', text: '给你看一眼啦～\n<state>\n穿着：蕾丝睡衣\n</state>' }
    ],
    userText: '想看蕾丝',
    assistantText: '给你看一眼啦～\n<state>\n穿着：蕾丝睡衣\n</state>'
  });
  const turnB = buildSlimStickerDecisionMessages({
    character: emilia,
    stickers: mixedPack,
    recentMessages: [{ role: 'user', text: '下雨好冷呀' }],
    userText: '下雨好冷想喝红茶',
    assistantText: '快进来暖和一下吧～'
  });
  assert.equal(turnA[0].content, turnB[0].content, 'messages[0] (rules + persona + deterministic catalog) is 100% byte-identical across turns for Flash prefix cache');
  assert.ok(turnA[0].content.indexOf('w_ok|') < turnA[0].content.indexOf('w_legacy|') && turnA[0].content.indexOf('w_legacy|') < turnA[0].content.indexOf('w_legacy_plain|'), 'catalog preserves strict deterministic order');
  assert.ok(!turnA[1].content.includes('<state>') && !turnA[1].content.includes('穿着：蕾丝睡衣'), 'strips <state> internal blocks from follow-up context');
  assert.ok(!turnA[1].content.includes('很早以前的无关消息1'), 'keeps only compact 1-2 turn recent context');
  assert.ok(turnA[1].content.includes('上一轮用户问候') && turnA[1].content.includes('想看蕾丝'));

  // 80-sticker normal pack total prompt stays within ~1K-1.8K tok budget
  const pack80 = Array.from({ length: 80 }, (_, i) => ({
    id: `w${i + 1}`,
    label: `情绪${i + 1}`,
    tags: ['开心', '害羞', '撒娇', '温柔'],
    details: '这是一段很长的画面细节描述文字，正常完整表情包在二段追发目录中应当完全省略这段冗长内容以节省费用和上下文窗口。',
    background: '暖光卧室背景氛围描述',
    usage: `场景${i + 1}开心撒娇或温柔聊天时`,
    analyzed: true
  }));
  const msgs80 = buildSlimStickerDecisionMessages({ character: emilia, stickers: pack80, userText: '今晚聊得好开心', assistantText: '我也是呀，晚安～' });
  const totalChars80 = msgs80[0].content.length + msgs80[1].content.length;
  const estTok80 = Math.round(totalChars80 * 0.65);
  assert.ok(!msgs80[0].content.includes('这是一段很长的画面细节'), '80-sticker normal pack omits all verbose details');
  assert.ok(estTok80 >= 900 && estTok80 <= 1900, `80-sticker slim decision prompt stays around 1K-1.8K tok (chars=${totalChars80}, estTok=${estTok80})`);

  // 8E. Step-1 buildStickerCapabilityPrompt cleans legacy misaligned headers & falls back to filename / cleaned details first segment (or skips empty)
  {
    const legacyCapStore = {
      'qiban:uuid-emilia': {
        enabled: true,
        stickers: [
          {
            id: 'cap_ok',
            label: '晚安撒娇',
            name: '01_晚安.png',
            dataUrl: 'data:image/png;base64,AA==',
            tags: ['晚安', '撒娇', '睡衣'],
            details: '抱着抱枕说晚安',
            usage: '互道晚安时',
            analyzed: true
          },
          {
            id: 'cap_legacy_details',
            label: '核心名称 / 标签：',
            name: 'IMG_20261215_999.png',
            dataUrl: 'data:image/png;base64,BB==',
            tags: ['关键词（逗号分隔）：'],
            description: legacyMisaligned.description,
            usage: ''
          },
          {
            id: 'cap_legacy_filename',
            label: '核心名称 / 标签：',
            name: '08_微醺红脸.png',
            dataUrl: 'data:image/png;base64,CC==',
            tags: ['关键词（逗号分隔）：'],
            details: '画面内容与细节：\n无',
            usage: '适用语境：'
          },
          {
            id: 'cap_legacy_empty',
            label: '核心名称 / 标签：',
            name: 'IMG_20261215_001.png',
            dataUrl: 'data:image/png;base64,DD==',
            tags: ['关键词（逗号分隔）：', '背景氛围：'],
            details: '画面内容与细节：\n无\n适用语境：\n暂无',
            usage: ''
          }
        ]
      }
    };
    const capCleaned = buildStickerCapabilityPrompt(emilia, legacyCapStore, []);
    assert.ok(!capCleaned.includes('核心名称 / 标签'), `Step-1 capability prompt must strip label header literal: ${capCleaned}`);
    assert.ok(!capCleaned.includes('关键词（逗号分隔）'), `Step-1 capability prompt must strip tags header literal: ${capCleaned}`);
    assert.ok(!capCleaned.includes('画面内容与细节') && !capCleaned.includes('背景氛围') && !capCleaned.includes('适用语境'), 'Step-1 capability prompt strips all residual header literals');
    assert.ok(capCleaned.includes('晚安撒娇(晚安/撒娇/睡衣)'), 'normal sticker keeps label + tags in Step-1 capability prompt');
    assert.ok(capCleaned.includes('黑丝蕾丝撩拨'), 'legacy misaligned sticker falls back to first cleaned detail segment');
    assert.ok(capCleaned.includes('微醺红脸'), 'legacy misaligned sticker falls back to meaningful filename when details empty');
    assert.ok(!capCleaned.includes('、、') && !capCleaned.includes('涵盖：、'), 'skipped empty legacy stickers leave no broken punctuation');

    // Pack where all stickers are completely dirty header-only entries still emits clean awareness without broken "涵盖："
    const allDirtyStore = {
      'qiban:uuid-emilia': {
        enabled: true,
        stickers: [legacyCapStore['qiban:uuid-emilia'].stickers[3]]
      }
    };
    const allDirtyCap = buildStickerCapabilityPrompt(emilia, allDirtyStore, []);
    assert.ok(allDirtyCap.includes('专属表情包／配图库（共 1 张）'), `all-dirty pack falls back cleanly without empty preview: ${allDirtyCap}`);
    assert.ok(!allDirtyCap.includes('核心名称') && !allDirtyCap.includes('关键词') && !allDirtyCap.includes('涵盖：'));
  }

  // End-to-end dispatchFollowUpSticker sends slim catalog + legacy fallback to Flash with __qibanBackground: true
  const st8i = (() => {
    const m = new Map();
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
  })();
  const ch8i = { id: 'c_8i', qibanId: 'qb_8i', name: '恩雅', prompt: '温柔细腻的伙伴' };
  const conv8i = { id: 'private:c_8i', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['c_8i'] };
  saveWebPackForCharacter(ch8i, {
    enabled: true,
    stickers: [
      { ...normalSticker, dataUrl: 'data:image/png;base64,AA==' },
      { ...legacyMisaligned, details: legacyMisaligned.description, dataUrl: 'data:image/png;base64,BB==' }
    ]
  }, st8i);
  const proSet8i = saveSettings({
    chatProviders: [{ id: 'qiban-app', protocol: 'qiban-app', baseUrl: 'https://qiban.app/v1', apiKey: 'qiban-app-managed', model: 'deepseek-v4-pro' }],
    defaultChatProviderId: 'qiban-app',
    stream: false
  }, st8i);
  const store8i = { version: 1, characters: [ch8i], conversations: [conv8i], messages: { [conv8i.id]: [] }, activeConversationId: conv8i.id };
  const sentBodies8i = [];
  const chosen8i = await dispatchFollowUpSticker({
    store: store8i, conversation: conv8i, character: ch8i,
    userText: '想看蕾丝睡衣', assistantText: '真拿你没办法～\n<state>\n心境：害羞\n</state>',
    chatSettings: proSet8i, delayMs: 0, storage: st8i,
    fetchImpl: async (_u, init) => {
      sentBodies8i.push(JSON.parse(init.body));
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ model: 'deepseek-v4-flash', choices: [{ message: { content: '{"send":true,"stickerId":"w_legacy"}' } }] }) };
    }
  });
  assert.equal(chosen8i?.id, 'w_legacy');
  assert.equal(sentBodies8i[0].model, 'deepseek-v4-flash');
  assert.ok(!sentBodies8i[0].messages[0].content.includes('超长冗长画面描写'));
  assert.ok(!sentBodies8i[0].messages[0].content.includes('核心名称 / 标签'));
  assert.ok(sentBodies8i[0].messages[0].content.includes('黑色蕾丝花边睡衣'));
  assert.ok(!sentBodies8i[0].messages[1].content.includes('<state>'));
}

console.log('Per-character AI sticker pack, 1GB streaming ZIP, vision metadata, custom prompt/provider routing, Phase 8I parser/slim fallback & backup checks passed.');
