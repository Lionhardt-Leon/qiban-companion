#!/usr/bin/env node
/* Phase 9 Wave 0 verification: P0 secret leaks, bootstrap.userDescription, stage telemetry, chat tags & qiban-core-diag/1. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  WEBDAV_ALLOWED_KEYS, WEBDAV_FORBIDDEN_KEYS, assertSnapshotSafe, buildWebDavSnapshot
} from '../chat-shell/js/webdav_sync.js';
import { readGlobalUserPersona } from '../chat-shell/js/rpg_schema.js';
import {
  BACKUP_EXCLUDED_KEYS, VAULT_PROTECTED_KEYS, runCoreDiagnosticsAudit
} from '../chat-shell/js/diag_runner.js';
import { DIAG_COMMAND_TEMPLATES, executeDiagCommand } from '../chat-shell/js/diag_commands.js';
import { clearDiagLogs, getDiagLogs, redactDiagText, redactDiagValue } from '../chat-shell/js/diag_logger.js';
import { buildPrivateMessages, completePrivateMessageReply } from '../chat-shell/js/chat_engine.js';
import { PortraitPlayer } from '../web/stage2d/player.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;

function check(label, fn) {
  try {
    const out = fn();
    if (out && typeof out.then === 'function') {
      return out.then(() => { passed++; console.log(`  [PASS] ${label}`); });
    }
    passed++;
    console.log(`  [PASS] ${label}`);
  } catch (err) {
    console.error(`  [FAIL] ${label}: ${err?.stack || err}`);
    process.exitCode = 1;
    throw err;
  }
}

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    keys() { return map.keys(); }
  };
}

console.log('=== Phase 9 Wave 0 Core Diagnostics & P0 Bleed Checks ===');

// 1. P0 Bleed #1: group_tts & group_pool zero plaintext in WebDAV + Vault lists + ghost key fix
check('WebDAV excludes fritia_qiban_group_tts_v1 and fritia_qiban_group_pool_v1 with zero plaintext leak', () => {
  assert.ok(!WEBDAV_ALLOWED_KEYS.includes('fritia_qiban_group_tts_v1'));
  assert.ok(!WEBDAV_ALLOWED_KEYS.includes('fritia_qiban_group_pool_v1'));
  assert.ok(WEBDAV_FORBIDDEN_KEYS.includes('fritia_qiban_group_tts_v1'));
  assert.ok(WEBDAV_FORBIDDEN_KEYS.includes('fritia_qiban_group_pool_v1'));

  const ttsSecret = 'sk-webdav-tts-secret-12345';
  const poolSecret = 'sk-webdav-pool-secret-67890';
  const storage = makeStorage({
    fritia_next_chat_store: JSON.stringify({ version: 1, conversations: [], messages: {} }),
    fritia_qiban_group_tts_v1: JSON.stringify({
      enabled: true,
      extraTtsEndpointsText: `https://tts.example.invalid/v1/speech | ${ttsSecret} | tts-1 | alloy`
    }),
    fritia_qiban_group_pool_v1: JSON.stringify({
      coordinationMode: 'parallel',
      extraKeysText: `${poolSecret}\nsk-second-key | https://api.example.invalid/v1 | gpt-4o`
    })
  });

  const snap = buildWebDavSnapshot(storage);
  const raw = JSON.stringify(snap);
  assert.ok(snap.data.fritia_next_chat_store, 'allowed key should be present');
  assert.ok(!snap.data.fritia_qiban_group_tts_v1);
  assert.ok(!snap.data.fritia_qiban_group_pool_v1);
  assert.ok(!raw.includes(ttsSecret));
  assert.ok(!raw.includes(poolSecret));
  assert.ok(!raw.includes('qiban-vault:'));
  assertSnapshotSafe(snap);

  // Poisoned snapshot containing extraTtsEndpointsText / extraKeysText / sk- / qiban-vault: must throw!
  assert.throws(() => assertSnapshotSafe({ data: { fritia_qiban_group_tts_v1: '{}' } }), /敏感/);
  assert.throws(() => assertSnapshotSafe({ data: { fritia_qiban_group_pool_v1: '{}' } }), /敏感/);
  assert.throws(() => assertSnapshotSafe({ data: { fritia_next_chat_store: { extraTtsEndpointsText: 'https://x | sk-12345678' } } }), /密钥/);
  assert.throws(() => assertSnapshotSafe({ data: { fritia_next_chat_store: '{"extraTtsEndpointsText":"https://x | sk-12345678"}' } }), /密钥/);
  assert.throws(() => assertSnapshotSafe({ data: { fritia_next_chat_store: '{"extraKeysText":"sk-12345678"}' } }), /密钥/);
  assert.throws(() => assertSnapshotSafe({ data: { fritia_next_chat_store: { memo: 'sk-plain-leaked-123456' } } }), /密钥/);
  assert.throws(() => assertSnapshotSafe({ data: { fritia_next_chat_store: `{"ref":"qiban-vault:${'a'.repeat(64)}"}` } }), /令牌|密钥/);
});

check('diag_runner Vault lists include group_tts & group_pool and fix ghost key fritia_qiban_char_stickers', () => {
  assert.ok(VAULT_PROTECTED_KEYS.has('fritia_qiban_group_tts_v1'));
  assert.ok(VAULT_PROTECTED_KEYS.has('fritia_qiban_group_pool_v1'));
  assert.ok(BACKUP_EXCLUDED_KEYS.has('fritia_qiban_group_tts_v1'));
  assert.ok(BACKUP_EXCLUDED_KEYS.has('fritia_qiban_group_pool_v1'));
  const runnerSrc = fs.readFileSync(path.join(ROOT, 'chat-shell/js/diag_runner.js'), 'utf8');
  assert.ok(!runnerSrc.includes('fritia_qiban_stickers_v1'), 'ghost key fritia_qiban_stickers_v1 must be removed');
  assert.ok(runnerSrc.includes('fritia_qiban_char_stickers'), 'real sticker key fritia_qiban_char_stickers must be present');
});

// 2. P0 Bleed #2: bootstrap.userDescription eliminates sync JSON.parse(nativeArchive)
check('rpg_schema readGlobalUserPersona uses bootstrap.userDescription and never parses nativeArchive when present', () => {
  const origParse = JSON.parse;
  let parseCalls = 0;
  JSON.parse = (...args) => { parseCalls++; return origParse(...args); };
  try {
    const res1 = readGlobalUserPersona({
      userName: '旅人',
      userDescription: '从顶层直出的用户简介',
      nativeArchive: '{BROKEN_JSON_THAT_WOULD_THROW_IF_PARSED'
    });
    assert.equal(res1.name, '旅人');
    assert.equal(res1.identity, '从顶层直出的用户简介');
    assert.equal(parseCalls, 0, 'JSON.parse must not be called when userDescription is present');

    const resEmpty = readGlobalUserPersona({
      userName: '旅人',
      userDescription: '',
      nativeArchive: '{BROKEN_JSON_THAT_WOULD_THROW_IF_PARSED'
    });
    assert.equal(resEmpty.identity, '');
    assert.equal(parseCalls, 0, 'JSON.parse must not be called even when userDescription is explicit empty string');

    // Backwards-compatible fallback when userDescription/userBio is omitted (old native container).
    const resLegacy = readGlobalUserPersona({
      userName: '旧容器',
      nativeArchive: JSON.stringify({ settings: { personas: { userDescription: '旧版归档简介' } } })
    });
    assert.equal(resLegacy.identity, '旧版归档简介');
    assert.equal(parseCalls, 1, 'legacy container without userDescription still falls back cleanly');
  } finally {
    JSON.parse = origParse;
  }

  // Verify native iOS & Android bootstrap emit userDescription and omit nativeArchive.
  const iosSharing = fs.readFileSync(path.join(ROOT, 'ios/Sources/ChatSharing.swift'), 'utf8');
  assert.ok(iosSharing.includes('"userDescription":library.userDescription'), 'iOS chatBootstrap must emit userDescription');
  assert.ok(!iosSharing.includes('"nativeArchive":'), 'iOS chatBootstrap must stop sending nativeArchive');

  const androidArchive = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/com/qiban/companion/ArchiveStore.java'), 'utf8');
  assert.ok(androidArchive.includes('.put("userDescription",lib.optString("userDescription"))'), 'Android profile() must emit userDescription');
  assert.ok(!androidArchive.includes('.put("nativeArchive",a.toString())'), 'Android profile() must stop sending nativeArchive');
});

// 3. Chat engine compact telemetry tag in diag_logger detail
await check('chat_engine emits compact tail/base/cd/len telemetry tags in diag_logger detail', async () => {
  clearDiagLogs();
  const storage = makeStorage();
  let capturedTelem = null;
  const conv = { id: 'conv_telem', type: 'private', mode: 'companion', title: '恩雅', memberIds: ['char_enya'] };
  const char = { id: 'char_enya', name: '恩雅', persona: '温柔体贴' };
  const userMsg = { id: 'msg_u1', role: 'user', text: '晚上好呀', attachments: [], createdAt: Date.now() };
  await buildPrivateMessages({
    conversation: conv, character: char, history: [], userText: '晚上好呀', userMessage: userMsg,
    storage, searchMemory: async () => '', kbBuilder: () => '', onTelemetry: t => { capturedTelem = t; }
  });
  assert.ok(capturedTelem && typeof capturedTelem.tailChars === 'number');
  assert.equal(capturedTelem.baseReason, 'first-turn');
  assert.equal(capturedTelem.cdKb, 0);
  assert.equal(capturedTelem.cdFts, 0);
  assert.ok(capturedTelem.lenId);

  const store = {
    version: 1,
    characters: [char],
    conversations: [conv],
    messages: { [conv.id]: [userMsg] },
    activeConversationId: conv.id
  };
  const chatSettings = {
    defaultChatProviderId: 'p1',
    stream: false,
    temperature: 0.7,
    chatProviders: [{ id: 'p1', name: 'Mock', type: 'openai', baseUrl: 'https://mock.invalid/v1', apiKey: 'sk-mock', model: 'mock-1' }]
  };
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => ({ choices: [{ message: { content: '晚上好，今天过得怎么样？' } }], usage: { prompt_tokens: 120, completion_tokens: 18 } }),
    text: async () => JSON.stringify({ choices: [{ message: { content: '晚上好，今天过得怎么样？' } }], usage: { prompt_tokens: 120, completion_tokens: 18 } })
  });
  await completePrivateMessageReply({
    store, conversation: conv, character: char, userMessage: userMsg, text: '晚上好呀',
    chatSettings, fetchImpl: mockFetch, storage
  });
  const chatLogs = getDiagLogs({ kind: 'chat' });
  const lastChat = chatLogs.find(e => String(e.detail || '').includes('tail:'));
  assert.ok(lastChat, 'chat diag log must include compact telemetry tags');
  assert.match(lastChat.detail, /tail:\d+ · base:[\w-]+ · cd:-\d+kb\/-\d+fts · len:[\w-]+/);
});

// 4. Web stage probes: SnowbreakHost.textureBudgetState, renderer frames, PortraitPlayer.performance()
check('2D PortraitPlayer.performance() and 3D SnowbreakHost probes expose all required fields', () => {
  const prevRO = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  try {
    const fakeCanvas = { addEventListener() {}, removeEventListener() {}, clientWidth: 400, clientHeight: 600, width: 400, height: 600 };
    const player = new PortraitPlayer(fakeCanvas);
    const p0 = player.performance();
    assert.deepEqual(Object.keys(p0).sort(), [
      'drawCalls', 'drawingBufferHeight', 'drawingBufferWidth', 'fps', 'frameDelta',
      'frames', 'isContextLost', 'lastTriangles', 'paused', 'pixelRatio', 'renderer', 'textures'
    ]);
    assert.equal(p0.fps, 0);
    assert.equal(p0.frames, 0);
    assert.equal(p0.frameDelta, 0);
    assert.equal(p0.lastTriangles, 0);
    assert.equal(p0.drawCalls, 0);
    assert.equal(p0.textures, 0);
    assert.equal(typeof p0.pixelRatio, 'number');
    assert.ok(Number.isFinite(p0.pixelRatio) && p0.pixelRatio > 0 && p0.pixelRatio <= 2.0);
    assert.equal(p0.drawingBufferWidth, 400);
    assert.equal(p0.drawingBufferHeight, 600);
    assert.equal(p0.renderer, 'none');
    assert.equal(p0.isContextLost, false);
    assert.equal(p0.paused, false);
    player.pause(true);
    assert.equal(player.performance().paused, true);
    assert.equal(player.performance().fps, 0);
    assert.equal(player.performance().frameDelta, 0);
  } finally {
    globalThis.ResizeObserver = prevRO;
  }

  const host2d = fs.readFileSync(path.join(ROOT, 'web/stage2d/host.mjs'), 'utf8');
  assert.ok(host2d.includes('performance:()=>player.performance()'));
  const host3d = fs.readFileSync(path.join(ROOT, 'web/host.js'), 'utf8');
  assert.ok(host3d.includes('textureBudgetState:()=>display?.textureBudgetState?.()||null'));
  const renderer3d = fs.readFileSync(path.join(ROOT, 'web/source/snowbreak/renderer.js'), 'utf8');
  assert.ok(renderer3d.includes('frames:totalFrames'));
  assert.ok(renderer3d.includes('totalFrames++'));
  // Ensure built bundle in ios/WebAssets also picked up textureBudgetState and QibanPortrait.performance!
  const builtHost3d = fs.readFileSync(path.join(ROOT, 'ios/WebAssets/host.js'), 'utf8');
  assert.ok(builtHost3d.includes('textureBudgetState'), 'ios/WebAssets/host.js must be rebuilt with textureBudgetState');
  const builtHost2d = fs.readFileSync(path.join(ROOT, 'ios/WebAssets/stage2d/host.js'), 'utf8');
  assert.ok(builtHost2d.includes('performance'), 'ios/WebAssets/stage2d/host.js must be rebuilt with performance()');
});

// 5. Bridge entrypoint getCoreDiagnostics via diag_runner & /core command with zero-secret redaction
await check('runCoreDiagnosticsAudit and /core command pull getCoreDiagnostics and enforce zero-secret redaction', async () => {
  assert.ok(DIAG_COMMAND_TEMPLATES.some(t => t.cmd === '/core'), '/core template must be registered');

  // Web graceful degradation
  const webRes = await runCoreDiagnosticsAudit({ native: null });
  assert.equal(webRes.status, 'warn');
  assert.equal(webRes.degraded, true);

  // Native bridge response with injected secrets must be completely scrubbed
  const secretKey = 'sk-bridge-leak-should-scrub-999';
  const vaultTok = `qiban-vault:${'f'.repeat(64)}`;
  const fakeNative = {
    available: true,
    async call(cmd) {
      assert.equal(cmd, 'getCoreDiagnostics');
      return {
        schema: 'qiban-core-diag/1',
        platform: 'ios',
        memory: { physFootprintMB: 188.4, availableMemoryMB: 1420.0 },
        mainThread: { hitchOver50Ms: 2, hitchOver200Ms: 0 },
        thermalBudget: { thermalState: 'nominal', lowPowerMode: false, renderMode: 'balanced' },
        hygiene: { status: 'pass', groupTtsProtected: true, groupPoolProtected: true, plaintextLeakDetected: false },
        extraKeysText: secretKey,
        markdown: `# 报告\n- Schema: qiban-core-diag/1\n- leak: ${secretKey} ${vaultTok}`
      };
    }
  };
  const nativeRes = await runCoreDiagnosticsAudit({ native: fakeNative, includeMarkdown: true });
  assert.equal(nativeRes.status, 'pass');
  assert.equal(nativeRes.degraded, false);
  assert.ok(!nativeRes.markdown.includes(secretKey));
  assert.ok(!nativeRes.markdown.includes(vaultTok));
  assert.ok(!JSON.stringify(nativeRes.snapshot).includes(secretKey));
  assert.ok(!JSON.stringify(nativeRes.snapshot).includes(vaultTok));

  const cmdRes = await executeDiagCommand('/core', { native: fakeNative, storage: makeStorage() });
  assert.equal(cmdRes.ok, true);
  assert.ok(cmdRes.output.includes('qiban-core-diag/1'));
  assert.ok(!cmdRes.output.includes(secretKey));
  assert.ok(!cmdRes.output.includes(vaultTok));

  // Verify diag_logger scrubs extraKeysText & extraTtsEndpointsText directly too.
  assert.ok(!redactDiagText(`{"extraKeysText":"${secretKey}"}`).includes(secretKey));
  assert.ok(!JSON.stringify(redactDiagValue({ extraTtsEndpointsText: `https://x | ${secretKey}` })).includes(secretKey));
});

// 6. Contract check for dual-platform CoreDiagnostics modules & thin host wiring
check('iOS CoreDiagnostics.swift and Android CoreDiagnostics.java cover all 8 probes and thin host wiring', () => {
  const iosCore = fs.readFileSync(path.join(ROOT, 'ios/Sources/CoreDiagnostics.swift'), 'utf8');
  const androidCore = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/com/qiban/companion/CoreDiagnostics.java'), 'utf8');
  const requiredProbes = ['qiban-core-diag/1', 'memory', 'stage', 'mainThread', 'storage', 'ttsOnnx', 'webviews', 'thermalBudget', 'hygiene', 'rafSleepCheck', 'fritia_qiban_group_tts_v1', 'fritia_qiban_group_pool_v1'];
  for (const token of requiredProbes) {
    assert.ok(iosCore.includes(token), `CoreDiagnostics.swift must include ${token}`);
    assert.ok(androidCore.includes(token), `CoreDiagnostics.java must include ${token}`);
  }
  const iosCtrl = fs.readFileSync(path.join(ROOT, 'ios/Sources/ChatModuleController.swift'), 'utf8');
  assert.ok(iosCtrl.includes('case "getCoreDiagnostics":'));
  const iosHome = fs.readFileSync(path.join(ROOT, 'ios/Sources/CompanionHome.swift'), 'utf8');
  assert.ok(iosHome.includes('CoreDiagnosticsSettingsSection'));
  const androidMain = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/com/qiban/companion/MainActivity.java'), 'utf8');
  assert.ok(androidMain.includes('"getCoreDiagnostics"'));
  assert.ok(androidMain.includes('CoreDiagnostics.collect'));
  const androidHomeJs = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/mobile/home.js'), 'utf8');
  assert.ok(androidHomeJs.includes('exportCoreDiagnostics'));
  assert.ok(androidHomeJs.includes('probeStageSnapshot'));
  assert.ok(androidHomeJs.includes('sleepCheckTicket'));
  assert.ok(androidHomeJs.includes('stageSuspended'));

  // Verify iOS delegate, Swift concurrency guard, os_proc_available_memory guard & surface sync.
  const iosCard = fs.readFileSync(path.join(ROOT, 'ios/Sources/CardGameView.swift'), 'utf8');
  assert.ok(iosCard.includes('WKNavigationDelegate') && iosCard.includes('navigationDelegate=self'));
  assert.ok(iosCore.includes('@unchecked Sendable') && iosCore.includes('#if os(iOS)') && iosCore.includes('os_proc_available_memory()'));
  assert.ok(iosHome.includes('.onChange(of: chatVisible)') && iosHome.includes('syncCoreDiagSurfaces()'));

  // Verify Android FrameMetrics replaces Looper.setMessageLogging cleanly.
  assert.ok(!androidCore.includes('setMessageLogging'), 'Looper.setMessageLogging must be removed');
  assert.ok(androidCore.includes('addOnFrameMetricsAvailableListener') && androidCore.includes('FrameMetrics.TOTAL_DURATION') && androidCore.includes('HandlerThread'));
  assert.ok(androidMain.includes('installMainThreadMonitor(this)') && androidMain.includes('uninstallMainThreadMonitor(this)'));
});

// 7. Android home.js 500ms rAF sleepCheckTicket race guard behavioral check
await check('Android home.js sleepCheckTicket cancels stale suspend rAF report on fast resume', async () => {
  const source = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/mobile/home.js'), 'utf8');
  const timers = [];
  const calls = [];
  const elements = new Map();
  let fakeFrames = 100;
  const frame = {
    postMessage() {},
    SnowbreakHost: {
      performance: () => ({ fps: 60, frames: fakeFrames, drawCalls: 10, triangles: 2000 }),
      textureBudgetState: () => ({ estimatedMiB: 32, budgetMiB: 128 })
    }
  };
  const body = {};
  const element = key => {
    if (!elements.has(key)) elements.set(key, {
      parentElement: body, contentWindow: frame, close() {}, addEventListener() {},
      showModal() { this.open = true; }, dataset: {}, value: '', style: {}
    });
    return elements.get(key);
  };
  const snapshot = {
    models: [{ id: 'Enya', file: 'Enya.snowbreak' }],
    selectedModel: 'Enya',
    touchAI: true,
    preferences: {},
    archive: { messages: [], settings: { endpoint: '', speech: {}, personas: { cards: [{}] } } },
    portraits: { models: [] }
  };
  const win = {
    QibanUI: { icon: () => '', hydrate() {} },
    QibanAndroid: {
      async call(msg) {
        calls.push(msg);
        return structuredClone(snapshot);
      }
    },
    addEventListener() {}
  };
  vm.runInNewContext(source, {
    window: win,
    document: { body, querySelector: element, addEventListener() {}, documentElement: { dataset: {}, style: {} } },
    location: { origin: 'https://home.qiban.local', href: 'https://home.qiban.local/index.html' },
    URL,
    crypto,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout() {}
  });
  await new Promise(r => setImmediate(r));

  // Case A: suspend -> resume before 500ms fires -> frame counter increases -> MUST NOT report asleep:false!
  win.QibanHome.suspend();
  const raceTimer = timers.find(t => t.ms === 500);
  assert.ok(raceTimer, 'suspend() must schedule 500ms sleep probe');
  await win.QibanHome.resume();
  fakeFrames += 15;
  raceTimer.fn();
  await new Promise(r => setImmediate(r));
  assert.equal(calls.filter(c => c.command === 'reportStagePerf').length, 0, 'resumed ticket must not report stale perf');

  // Case B: suspend -> remain suspended -> 500ms fires with 0 frame delta -> reports asleep:true!
  timers.length = 0;
  win.QibanHome.suspend();
  const validTimer = timers.find(t => t.ms === 500);
  assert.ok(validTimer, 'second suspend() must schedule 500ms sleep probe');
  validTimer.fn();
  await new Promise(r => setImmediate(r));
  const reports = calls.filter(c => c.command === 'reportStagePerf');
  assert.equal(reports.length, 1, 'uninterrupted suspend must report once');
  assert.equal(reports[0].stage.rafSleepCheck.asleep, true);
  assert.equal(reports[0].stage.rafSleepCheck.frameDelta, 0);
});

console.log(`\nALL ${passed} Phase 9 Wave 0 checks passed!`);
