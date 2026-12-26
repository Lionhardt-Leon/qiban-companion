import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EMOTION_PAUSE_MS,
  TTS_EMOTIONS,
  TTS_TONE_OPTIONS,
  buildSpeakPayload,
  detectEmotionFromCue,
  detectLanguage,
  directSpeech,
  isShortInterjection,
  normalizeEmotion
} from '../chat-adapter/tts-director.js';
import { directSpeech as shellDirectSpeech, buildSpeakPayload as shellBuildSpeakPayload } from '../chat-shell/adapter/tts-director.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let checks = 0;
function check(fn) { fn(); checks++; }

// 1. Unified 8-emotion enum, aliases & pauseMs table
check(() => assert.deepEqual(TTS_EMOTIONS, ['neutral', 'soft', 'shy', 'intimate', 'tease', 'happy', 'angry', 'sad']));
check(() => assert.deepEqual(EMOTION_PAUSE_MS, {
  neutral: 120, soft: 180, shy: 220, intimate: 260, tease: 110, happy: 110, angry: 140, sad: 240
}));
check(() => assert.equal(normalizeEmotion('teasing'), 'tease'));
check(() => assert.equal(normalizeEmotion('whisper'), 'soft'));
check(() => assert.equal(normalizeEmotion('breathy'), 'intimate'));
check(() => assert.equal(normalizeEmotion('UNKNOWN'), 'neutral'));
check(() => assert.deepEqual(TTS_TONE_OPTIONS.map(o => o.id), ['auto', 'soft', 'shy', 'intimate', 'tease', 'angry', 'sad']));
check(() => assert.equal(shellDirectSpeech, directSpeech, 'chat-shell/adapter/tts-director.js re-exports directSpeech'));
check(() => assert.equal(shellBuildSpeakPayload, buildSpeakPayload, 'chat-shell/adapter/tts-director.js re-exports buildSpeakPayload'));

// 2. Bilingual (ZH/JA) bracket stage-direction 8-emotion recognition
const zhCases = [
  ['“今天按计划推进吧。”', 'neutral', 120],
  ['（轻声耳语）“别怕，我一直都在。”', 'soft', 180],
  ['（脸红着支吾道）“才、才没有想你呢。”', 'shy', 220],
  ['（轻喘，嗓音发颤）“慢一点，呼吸乱了……”', 'intimate', 260],
  ['（勾唇轻笑，逗弄地看你）“这么快就认输啦？”', 'tease', 110],
  ['（开心得笑逐颜开）“太好了，我们出发吧！”', 'happy', 110],
  ['（冷哼一声，带着嗔怒）“不许再这么胡闹了。”', 'angry', 140],
  ['（委屈地哽咽，轻声叹气）“你刚刚都不理我。”', 'sad', 240]
];
for (const [input, expectedEmo, expectedPause] of zhCases) {
  const res = directSpeech(input);
  check(() => assert.equal(res.emotion, expectedEmo, `ZH cue -> ${expectedEmo}: ${input}`));
  check(() => assert.equal(res.segments.length, 1, `single segment for: ${input}`));
  check(() => assert.equal(res.segments[0].emotion, expectedEmo));
  check(() => assert.equal(res.segments[0].pauseMs, expectedPause));
  check(() => assert.equal(res.segments[0].lang, 'zh'));
  check(() => assert.ok(!/[（）()]/.test(res.segments[0].text), `stage brackets stripped: ${res.segments[0].text}`));
}

const jaCases = [
  ['（ささやく）「大丈夫、そばにいるよ。」', 'soft', 180],
  ['（息遣いが荒く、震えながら）「んっ……だめだよ。」', 'intimate', 260],
  ['（恥ずかしそうに照れながら）「べ、別に待ってないもん。」', 'shy', 220],
  ['（ふふっとからかうように）「もう降参なの？」', 'tease', 110],
  ['（厳しい声で怒る）「いい加減にして。」', 'angry', 140],
  ['（涙をこらえて悲しい声で）「置いていかないで……」', 'sad', 240],
  ['（嬉しい笑顔で）「おかえりなさい！」', 'happy', 110]
];
for (const [input, expectedEmo, expectedPause] of jaCases) {
  const res = directSpeech(input, { language: 'ja' });
  check(() => assert.equal(res.emotion, expectedEmo, `JA cue -> ${expectedEmo}: ${input}`));
  check(() => assert.equal(res.segments[0].emotion, expectedEmo));
  check(() => assert.equal(res.segments[0].pauseMs, expectedPause));
  check(() => assert.equal(res.segments[0].lang, 'ja'));
}

// Multi-segment emotion transition & trailing cue & mismatched brackets & *asterisk* stages
check(() => {
  const res = directSpeech('（轻声）“先喝口热茶吧。”（勾唇轻笑）“烫到了可别怪我。”');
  assert.equal(res.segments.length, 2);
  assert.equal(res.segments[0].emotion, 'soft');
  assert.equal(res.segments[1].emotion, 'tease');
});
check(() => {
  const res = directSpeech('“我没事啦。”（委屈地叹气）');
  assert.equal(res.segments.length, 1);
  assert.equal(res.segments[0].emotion, 'sad');
});
check(() => {
  const res = directSpeech('（耳语) *湿热的吐息* “别出声……”');
  assert.equal(res.segments.length, 1);
  assert.equal(res.segments[0].emotion, 'intimate');
  assert.equal(res.segments[0].text, '别出声……');
});
check(() => {
  const res = directSpeech('[emo:shy] 那个……我先走了。');
  assert.equal(res.emotion, 'shy');
  assert.equal(res.segments[0].text, '那个……我先走了。');
});

// 3. Short interjection anti-shattering & breath punctuation protection
check(() => assert.equal(isShortInterjection('嗯……'), true));
check(() => assert.equal(isShortInterjection('啊！'), true));
check(() => assert.equal(isShortInterjection('んっ……'), true));
check(() => assert.equal(isShortInterjection('ふぅ'), true));
check(() => assert.equal(isShortInterjection('天儿别急'), false));

check(() => {
  const res = directSpeech('（轻喘）“嗯……天儿，别急”');
  assert.equal(res.segments.length, 1, '“嗯……天儿，别急” must never be shattered');
  assert.equal(res.segments[0].text, '嗯……天儿，别急');
  assert.equal(res.segments[0].emotion, 'intimate');
  assert.ok(res.segments[0].text.includes('……'), 'ellipsis breath marker preserved, never replaced with 。');
});

check(() => {
  const res = directSpeech('（喘ぎ）「んっ……だめ」', { language: 'ja' });
  assert.equal(res.segments.length, 1, '「んっ……だめ」 must never be shattered');
  assert.equal(res.segments[0].text, 'んっ……だめ');
  assert.equal(res.segments[0].lang, 'ja');
  assert.equal(res.segments[0].emotion, 'intimate');
});

check(() => {
  const res = directSpeech('（轻喘）“嗯……”（贴近耳边）“天儿，别急。”');
  assert.equal(res.segments.length, 1, 'adjacent short interjection merges forward with next dialogue');
  assert.equal(res.segments[0].text, '嗯……天儿，别急。');
  assert.equal(res.segments[0].emotion, 'intimate');
});

check(() => {
  const res = directSpeech('「あっ！」「待ってよ！」', { language: 'ja' });
  assert.equal(res.segments.length, 1, 'Japanese short interjection merges forward');
  assert.equal(res.segments[0].text, 'あっ！待ってよ！');
});

check(() => {
  const res = directSpeech('“别乱动。”（轻喘）“嗯……”');
  assert.equal(res.segments.length, 1, 'trailing short interjection merges backward into previous segment');
  assert.equal(res.segments[0].text, '别乱动。嗯……');
});

check(() => {
  const res = directSpeech('“嗯……”');
  assert.equal(res.segments.length, 1, 'solo interjection is preserved');
  assert.equal(res.segments[0].text, '嗯……');
});

check(() => {
  const res = directSpeech('“嗯～慢点走——那边还有台阶...别摔着了”');
  assert.equal(res.segments.length, 1);
  assert.ok(res.segments[0].text.includes('～') && res.segments[0].text.includes('——') && res.segments[0].text.includes('...'));
});

check(() => {
  const longText = '嗯，今天晚上的风稍微有点凉，我们沿着河边慢慢走回去吧，顺便在路口买两杯热可可，喝完再回家好好休息。';
  const res = directSpeech(longText);
  assert.ok(res.segments.length >= 2, 'long sentence naturally splits on comma/semicolon');
  for (const seg of res.segments) {
    assert.ok(!isShortInterjection(seg.text), `no shattered interjection segment: ${seg.text}`);
    assert.ok(seg.text.length <= 52, `segment stays within natural breath bound: ${seg.text.length}`);
  }
});

// 4. Strict filtering of code blocks, <think>, <state>, [状态], [act:...], and URLs
check(() => {
  const messy = [
    '<think>内部推理不应被朗读</think>',
    '（轻声）“给你写好啦，快来看看吧。”',
    '```js\nconsole.log("never read code");\n```',
    'https://example.com/docs?a=1',
    '<state>{"mood":"calm","location":"书房"}</state>',
    '[状态]好感度+1[/状态]',
    '[act:remind|喝水|20:00]'
  ].join('\n');
  const res = directSpeech(messy);
  assert.equal(res.segments.length, 1);
  assert.equal(res.segments[0].text, '给你写好啦，快来看看吧。');
  assert.equal(res.segments[0].emotion, 'soft');
  assert.ok(!res.text.includes('console') && !res.text.includes('mood') && !res.text.includes('https') && !res.text.includes('推理'));
});

// 5. spokenChinese boundary fix & backward compatibility in buildSpeakPayload
check(() => {
  const msg = { id: 'm1', role: 'assistant', text: '（脸红）“天儿，别盯着我看啦……”', meta: {} };
  const payload = buildSpeakPayload(msg, { cleanedText: msg.text, automatic: true, voiceID: 'hq:enya_zh' });
  assert.ok(payload, 'payload generated');
  assert.equal('spokenChinese' in payload, false, 'spokenChinese must NOT be polluted by bracketed cleaned text');
  assert.equal(payload.text, msg.text, 'original text field preserved for backward compatibility');
  assert.equal(payload.emotion, 'shy');
  assert.equal(payload.voiceID, 'hq:enya_zh');
  assert.equal(payload.segments.length, 1);
  assert.equal(payload.segments[0].text, '天儿，别盯着我看啦……');
  assert.equal(payload.segments[0].emotion, 'shy');
});

check(() => {
  const msg = { id: 'm2', role: 'assistant', text: '（轻声）“别怕。”', meta: { qibanSpokenChinese: '别怕。', qibanSpokenJapanese: '怖がらないで。' } };
  const payload = buildSpeakPayload(msg, { cleanedText: msg.text, automatic: false });
  assert.equal(payload.spokenChinese, '别怕。', 'explicit qibanSpokenChinese is preserved when genuinely present');
  assert.equal(payload.spokenJapanese, '怖がらないで。');
  assert.equal(payload.emotion, 'soft', 'bracket cue from cleanedText still informs emotion');
});

check(() => {
  const msg = { id: 'm3', role: 'assistant', text: '（轻笑）“过来吧。”', meta: {} };
  const forced = buildSpeakPayload(msg, { cleanedText: msg.text, emotionOverride: 'intimate', automatic: false });
  assert.equal(forced.emotion, 'intimate');
  assert.equal(forced.segments[0].emotion, 'intimate');
  assert.equal(forced.segments[0].pauseMs, 260);
  const auto = buildSpeakPayload(msg, { cleanedText: msg.text, emotionOverride: 'auto', automatic: false });
  assert.equal(auto.emotion, 'tease');
});

check(() => {
  const pureState = { id: 'm4', role: 'assistant', text: '（她只是静静看着窗外）\n<state>{"mood":"quiet"}</state>', meta: {} };
  assert.equal(buildSpeakPayload(pureState, { cleanedText: pureState.text }), null, 'pure narration + state produces no speak payload');
});

check(() => {
  assert.equal(detectEmotionFromCue('柔声呢喃'), 'soft');
  assert.equal(detectLanguage('んっ……だめ', 'zh'), 'ja');
  assert.equal(detectLanguage('天儿别急', 'zh'), 'zh');
});

// 6. Cross-platform & chat-shell hygiene / boundary contract checks
const directorSrc = await readFile(join(ROOT, 'chat-adapter/tts-director.js'), 'utf-8');
const directorLines = directorSrc.trimEnd().split(/\r?\n/).length;
check(() => assert.ok(directorLines <= 260, `chat-adapter/tts-director.js must stay <= 260 lines (got ${directorLines})`));
check(() => assert.ok(!/\bdocument\.|\.innerHTML\b|\.\.\/\.\.\//.test(directorSrc), 'tts-director.js must have zero DOM access and zero ../../ imports'));

const nativeSyncSrc = await readFile(join(ROOT, 'chat-shell/js/native_sync.js'), 'utf-8');
const uiGalSrc = await readFile(join(ROOT, 'chat-shell/js/ui_gal.js'), 'utf-8');
const uiMsgRowSrc = await readFile(join(ROOT, 'chat-shell/js/ui_message_row.js'), 'utf-8');
const uiMsgActSrc = await readFile(join(ROOT, 'chat-shell/js/ui_message_actions.js'), 'utf-8');
check(() => assert.ok(nativeSyncSrc.trimEnd().split(/\r?\n/).length <= 295, 'native_sync.js stays <= 295 lines'));
check(() => assert.ok(uiGalSrc.trimEnd().split(/\r?\n/).length <= 295, 'ui_gal.js stays <= 295 lines'));
check(() => assert.ok(!nativeSyncSrc.includes('spokenChinese: m.meta?.qibanSpokenChinese ?? spoken'), 'native_sync.js no longer pollutes spokenChinese'));
check(() => assert.ok(!uiGalSrc.includes('spokenChinese: msg.meta?.qibanSpokenChinese ?? cleaned'), 'ui_gal.js no longer pollutes spokenChinese'));
check(() => assert.ok(!uiMsgActSrc.includes('spokenChinese: cleaned'), 'ui_message_actions.js no longer pollutes spokenChinese'));
check(() => assert.ok(uiMsgRowSrc.includes('TTS_TONE_OPTIONS') && uiMsgRowSrc.includes('msg-tone-picker'), 'ui_message_row.js renders tone re-read menu'));
check(() => assert.ok(uiMsgActSrc.includes("action.startsWith('speak:')"), 'ui_message_actions.js dispatches emotionOverride tone re-read'));

// Native iOS & Android contract verification
const iosSpoken = await readFile(join(ROOT, 'ios/Sources/SpokenDialogue.swift'), 'utf-8');
const iosPrefs = await readFile(join(ROOT, 'ios/Sources/SpeechPreferences.swift'), 'utf-8');
const iosEngine = await readFile(join(ROOT, 'ios/Sources/OfflineVoiceEngine.swift'), 'utf-8');
const iosSpeech = await readFile(join(ROOT, 'ios/Sources/CompanionSpeech.swift'), 'utf-8');
const iosWorkerRender = await readFile(join(ROOT, 'ios/Sources/SpeechEngineWorker+Render.swift'), 'utf-8');
const iosCtrl = await readFile(join(ROOT, 'ios/Sources/ChatModuleController.swift'), 'utf-8');
check(() => assert.ok(iosSpoken.includes('soft, intimate') && iosSpoken.includes('SpeechActingIntensity') && iosSpoken.includes('SpeechProsodyProfile')));
check(() => assert.ok(iosPrefs.includes('var actingIntensity:String? = nil') && iosPrefs.includes('mergeShortInterjections')));
check(() => assert.ok(iosEngine.includes('prosody.speedMultiplier') && iosEngine.includes('cumulative >= topP')));
check(() => assert.ok((iosSpeech + '\n' + iosWorkerRender).includes('renderSegments(') && iosSpeech.includes('renderSegmentsBuffer(') && iosSpeech.includes('trailSilenceMs')));
check(() => assert.ok(iosCtrl.includes('parseSegments(') && iosCtrl.includes('actingIntensity')));

const andArchive = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/ArchiveStore.java'), 'utf-8');
const andSpoken = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/SpokenDialogue.java'), 'utf-8');
const andVoice = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/NeuralVoice.java'), 'utf-8');
const andPlayer = await readFile(join(ROOT, 'android/app/src/main/java/com/qiban/companion/SpeechPlayer.java'), 'utf-8');
check(() => assert.ok(andArchive.includes('"actingIntensity"') && andArchive.includes('"delicate"')));
check(() => assert.ok(andSpoken.includes('extractEmotion(') && andSpoken.includes('mergeShortInterjections(') && andSpoken.includes('prosodyFor(')));
check(() => assert.ok(andVoice.includes('prosody.speedMultiplier()') && andVoice.includes('cum>=topP')));
check(() => assert.ok(andPlayer.includes('parseSegments(') && andPlayer.includes('actingIntensity')));

console.log(JSON.stringify({ ttsDirectorChecks: checks, passed: true, directorLines }));
