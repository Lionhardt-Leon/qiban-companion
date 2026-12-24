/* Pure zero-DOM diagnostics benchmark runner: storage, native bridge, local TTS, mobile camera & API cache probes. */

import { resolveChatVoiceForCharacter } from '../adapter/group-tts.js';
import { resetLocalMemoryCircuitBreaker } from '../adapter/kv-cache.js';
import { STORAGE_KEY, loadAppStore } from './storage.js';
import { getDefaultChatProvider, getSettings, inferProtocol } from './settings.js';
import { countMediaItems } from './media_store.js';
import { normalizeEffortForProvider, requestLlmCompletion } from './llm_request.js';
import { acquireMobileCameraStream, registerMediaStream } from './call_camera.js';
import { getGroupCallState, loadGroupTtsConfig, stopAllMediaTracks } from './group_call_service.js';
import { recordDiagEvent, redactDiagText, redactDiagValue } from './diag_logger.js';
import { base64ToBytes, collectDiagEnv, collectSettingsSummary, copyDiagnosticsText, exportDiagnosticsFile, formatDiagFilename } from './diag_export.js';

export { collectDiagEnv, collectSettingsSummary, copyDiagnosticsText, exportDiagnosticsFile, formatDiagFilename };

export const VAULT_PROTECTED_KEYS = new Set([
  'fritia-settings', 'fritia_archive_sync', 'fritia_mcp_tool_config',
  'fritia_settings', 'fritia_archive_config', 'fritia_mcp_config', 'fritia_tool_config',
  'fritia_qiban_group_tts_v1', 'fritia_qiban_group_pool_v1'
]);
export const BACKUP_EXCLUDED_KEYS = new Set(['fritia_qiban_group_pool_v1', 'fritia_qiban_group_tts_v1']);
const KNOWN_FRITIA_KEYS = [
  STORAGE_KEY, 'fritia_settings', 'fritia_advanced_settings', 'fritia_qiban_theme_v1',
  'fritia_qiban_pro_override_v1', 'fritia_qiban_depth0_v1', 'fritia_qiban_regex_v1',
  'fritia_qiban_structured_kb_v1', 'fritia_qiban_structured_memory_v1', 'fritia_qiban_char_stickers',
  'fritia_qiban_gal_world_v1', 'fritia_qiban_group_pool_v1', 'fritia_qiban_group_tts_v1',
  'fritia_mcp_tool_config', 'fritia_archive_sync', 'fritia_qiban_use_app_tts'
];
const BENCH_SYSTEM_PREFIX = [
  '【栖伴诊断探针固定前缀（KV-Cache 稳定前缀测试块）】',
  '你正在响应内置只读诊断延迟与前缀缓存测试探针，本请求不会写入聊天记录、不触发语音合成或自动摘要。',
  '请严格保持极简回复：仅输出简短确认词与当前轮次编号，不要展开解释，不要附带代码块或多余标点。',
  '参考基准参数说明：静态系统前缀保持逐字节一致以验证上游 Prompt Prefix Cache 命中率与首字延迟（TTFT）及解码速率（tok/s）。'
].join('\n');

const perfNow = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const round1 = n => Math.round(Number(n) * 10) / 10;
const utf8Bytes = s => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(String(s || '')).length : String(s || '').length);
const fmtKb = b => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);

function estimateWavDurationSec(bytes, fallbackChars = 12) {
  if (bytes && bytes.length >= 44 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    const byteRate = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(28, true);
    if (byteRate > 0) return round1(Math.max(0.1, (bytes.length - 44) / byteRate));
  }
  return round1(Math.max(0.5, fallbackChars / 4.8));
}

function listStorageKeys(storage) {
  if (!storage) return [];
  const keys = new Set();
  if (typeof storage.length === 'number' && typeof storage.key === 'function') {
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k) keys.add(String(k)); }
  } else if (typeof storage.keys === 'function') {
    for (const k of storage.keys()) if (k) keys.add(String(k));
  } else {
    for (const k of KNOWN_FRITIA_KEYS) if (storage.getItem?.(k) !== null && storage.getItem?.(k) !== undefined) keys.add(k);
  }
  return [...keys];
}

export async function runStorageAudit({ storage = globalThis.localStorage, countMedia = countMediaItems } = {}) {
  const t0 = perfNow();
  const storeBytes = utf8Bytes(storage?.getItem?.(STORAGE_KEY) || '');
  const tLoad0 = perfNow(), store = loadAppStore(storage), loadMs = round1(perfNow() - tLoad0);
  const tSer0 = perfNow(), serializedBytes = utf8Bytes(JSON.stringify(store)), stringifyMs = round1(perfNow() - tSer0);
  const conversations = store.conversations || [];
  const privateCount = conversations.filter(c => c.type !== 'group').length;
  const groupCount = conversations.length - privateCount;
  const messageCount = Object.values(store.messages || {}).reduce((acc, list) => acc + (Array.isArray(list) ? list.length : 0), 0);
  const characterCount = (store.characters || []).length;
  const media = await Promise.resolve(countMedia ? countMedia() : { available: false, count: null, error: '' });
  const fritiaKeys = listStorageKeys(storage)
    .filter(k => k.startsWith('fritia_') || k.startsWith('fritia-'))
    .map(key => ({ key, bytes: utf8Bytes(storage?.getItem?.(key) || ''), vaultProtected: VAULT_PROTECTED_KEYS.has(key), backupExcluded: BACKUP_EXCLUDED_KEYS.has(key) }))
    .sort((a, b) => b.bytes - a.bytes);
  const topKeys = fritiaKeys.slice(0, 8), totalFritiaBytes = fritiaKeys.reduce((sum, x) => sum + x.bytes, 0);
  const totalMs = round1(perfNow() - t0);
  const status = storeBytes > 5 * 1024 * 1024 || loadMs > 150 ? 'warn' : 'pass';
  const summary = `主存档 ${fmtKb(storeBytes)}（读 ${loadMs}ms / 序列化 ${stringifyMs}ms）· ${conversations.length} 会话(${privateCount}私/${groupCount}群) · ${messageCount} 消息 · ${characterCount} 角色 · IDB媒体 ${media.available ? `${media.count}项` : '不可用'} · fritia键 ${fritiaKeys.length}个(${fmtKb(totalFritiaBytes)})`;
  recordDiagEvent({ kind: 'storage', ok: true, totalMs, reqBytes: storeBytes, detail: summary });
  return { id: 'storage', title: '本地存储与大存档体检', status, totalMs, storeBytes, serializedBytes, loadMs, stringifyMs, characterCount, conversationCount: conversations.length, privateCount, groupCount, messageCount, media, fritiaKeyCount: fritiaKeys.length, totalFritiaBytes, topKeys, summary };
}

export async function runBridgeAudit({
  native = globalThis.window?.QibanNative, profile = globalThis.window?.QibanProfile,
  fetchImpl = globalThis.fetch, locationObj = globalThis.location, storage = globalThis.localStorage,
  conversation = null
} = {}) {
  const t0 = perfNow();
  const caps = {
    available: Boolean(native?.available), call: typeof native?.call === 'function', flush: typeof native?.flush === 'function',
    flushStorage: typeof native?.flushStorage === 'function', saveBlob: typeof native?.saveBlob === 'function',
    speak: typeof native?.speak === 'function', stopAllSpeech: typeof native?.stopAllSpeech === 'function',
    ttsEnabled: Boolean(native?.ttsEnabled?.()), appSpeechEnabled: Boolean(native?.appSpeechEnabled?.()),
    startCall: typeof native?.startCall === 'function', playGalExpression: typeof native?.playGalExpression === 'function'
  };
  let flushMs = null, flushOk = true, flushError = '';
  if (caps.flush) {
    const tf = perfNow();
    try { await native.flush(); flushMs = round1(perfNow() - tf); }
    catch (err) { flushOk = false; flushMs = round1(perfNow() - tf); flushError = redactDiagText(err?.message || String(err)); }
  }
  const activeConv = conversation || native?.currentConversation?.() || null;
  const rpgCid = activeConv?.mode === 'rpg' ? String(activeConv.qibanRpgCampaignId || '').trim() : '';
  const probeScope = rpgCid ? `rpg:${rpgCid}` : 'private';
  let memoryProbe = { state: 'degraded', status: null, rttMs: null, scope: probeScope, label: '非 HTTP 源跳过回环探测（平台优雅降级）' };
  if (typeof fetchImpl === 'function' && (!locationObj || /^https?:$/.test(locationObj.protocol || ''))) {
    const probeOnce = async () => {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 1500) : 0;
      try {
        return await fetchImpl('api/memory/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: 'ping', persona_id: '', scope: probeScope, limit: 1 }), signal: ctrl?.signal });
      } finally { if (timer) clearTimeout(timer); }
    };
    const tm = perfNow();
    try {
      let resp;
      try { resp = await probeOnce(); }
      catch (firstErr) {
        if (caps.available && caps.call && !globalThis.window?.QibanAndroid) {
          const revived = await native.call('ensureLoopback').catch(() => null);
          if (revived?.listening) resp = await probeOnce(); else throw firstErr;
        } else throw firstErr;
      }
      const rttMs = round1(perfNow() - tm);
      if (resp.ok) {
        resetLocalMemoryCircuitBreaker();
        memoryProbe = { state: 'ok', status: resp.status, rttMs, scope: probeScope, label: `回环统一记忆正常${rpgCid ? ` [${probeScope}]` : ''} (${rttMs}ms)` };
      } else {
        memoryProbe = resp.status === 404
          ? { state: 'degraded', status: 404, rttMs, scope: probeScope, label: `平台优雅降级（HTTP 404，${rttMs}ms）` }
          : { state: 'degraded', status: resp.status, rttMs, scope: probeScope, label: `回环响应 HTTP ${resp.status}（${rttMs}ms，优雅降级）` };
      }
    } catch { memoryProbe = { state: 'degraded', status: null, rttMs: round1(perfNow() - tm), scope: probeScope, label: '回环接口不可达（平台优雅降级）' }; }
  }
  const ttsCfg = loadGroupTtsConfig(storage), callState = getGroupCallState();
  const audioStatus = { outputMode: ttsCfg.audioOutputMode, ...callState.audioRoute, ttsEnabled: caps.ttsEnabled, appSpeechEnabled: caps.appSpeechEnabled };
  const assetMeta = { origin: redactDiagText(locationObj?.origin || 'node'), protocol: locationObj?.protocol || 'node:', hasProfile: Boolean(profile), contactsCount: Array.isArray(profile?.contacts) ? profile.contacts.length : 0, bundledShell: 'chat-shell' };
  const totalMs = round1(perfNow() - t0), status = !flushOk ? 'fail' : (caps.available ? 'pass' : 'warn');
  const summary = `原生桥 ${caps.available ? '已连接' : 'Web降级'} · flush ${flushMs != null ? `${flushMs}ms` : '跳过'} · ${memoryProbe.label} · 音频 ${audioStatus.outputMode}(${audioStatus.blocked ? '已防外放静音' : '就绪'})`;
  recordDiagEvent({ kind: 'bridge', ok: flushOk, status: memoryProbe.status, totalMs, detail: summary, error: flushError });
  return { id: 'bridge', title: '原生桥接与回环体检', status, totalMs, caps, flushMs, flushOk, flushError, memoryProbe, audioStatus, assetMeta, summary };
}

export async function runTtsBench(sampleText = '测试一下本地语音合成的首句响应速度。', {
  character = null, native = globalThis.window?.QibanNative, storage = globalThis.localStorage, playAudio = false, onPlayBuffer = null
} = {}) {
  const cleanText = String(sampleText || '测试一下本地语音合成的首句响应速度。').trim().slice(0, 260);
  if (!native?.available || typeof native?.call !== 'function') {
    const reason = '当前非移动端原生容器，无本地离线语音引擎（优雅降级）。';
    recordDiagEvent({ kind: 'tts', ok: true, totalMs: 0, detail: reason });
    return { id: 'tts', title: '本地离线语音 TTS 实测', status: 'warn', degraded: true, voiceID: '', source: 'none', totalMs: 0, audioBytes: 0, estDurationSec: 0, reason, summary: reason };
  }
  const t0 = perfNow();
  try {
    const info = await native.call('listVoices');
    const hq = Array.isArray(info?.voices) ? info.voices : [], fast = Array.isArray(info?.fastVoices) ? info.fastVoices : [];
    let voiceID = character ? resolveChatVoiceForCharacter(character, info, { isGroup: false, config: loadGroupTtsConfig(storage) }) : '';
    if (!voiceID && hq.length) voiceID = String(hq[0].id || '').startsWith('hq:') ? hq[0].id : `hq:${hq[0].id}`;
    if (!voiceID && fast.length) voiceID = String(fast[0].id || '').startsWith('fast:') ? fast[0].id : `fast:${fast[0].id}`;
    if (!voiceID) {
      const reason = '未检测到已安装的本地离线语音包（.qvoice / FastLite），已优雅降级跳过合成。';
      recordDiagEvent({ kind: 'tts', ok: true, totalMs: round1(perfNow() - t0), detail: reason });
      return { id: 'tts', title: '本地离线语音 TTS 实测', status: 'warn', degraded: true, voiceID: '', source: 'none', totalMs: round1(perfNow() - t0), audioBytes: 0, estDurationSec: 0, reason, summary: reason };
    }
    const tSynth = perfNow();
    const res = await native.call('synthesizeVoice', { text: cleanText, voiceID, speed: 1.0, language: info?.language || 'zh' });
    const totalMs = round1(perfNow() - tSynth);
    if (res?.skipped || !res?.audioBase64) {
      const reason = '本地语音合成被跳过或未返回音频数据。';
      recordDiagEvent({ kind: 'tts', ok: false, totalMs, detail: voiceID, error: reason });
      return { id: 'tts', title: '本地离线语音 TTS 实测', status: 'warn', degraded: true, voiceID, source: res?.source || 'offline', totalMs, audioBytes: 0, estDurationSec: 0, reason, summary: reason };
    }
    const buf = base64ToBytes(res.audioBase64), audioBytes = buf.byteLength, estDurationSec = estimateWavDurationSec(buf, cleanText.length);
    if (playAudio && typeof onPlayBuffer === 'function') { try { await onPlayBuffer(buf); } catch {} }
    const summary = `音色 ${voiceID} (${res.source || 'offline'}) · 合成 ${totalMs}ms · 音频 ${fmtKb(audioBytes)} · 估算 ${estDurationSec}s`;
    recordDiagEvent({ kind: 'tts', ok: true, totalMs, reqBytes: audioBytes, detail: summary });
    return { id: 'tts', title: '本地离线语音 TTS 实测', status: 'pass', degraded: false, voiceID, source: res.source || 'offline', totalMs, audioBytes, estDurationSec, summary };
  } catch (err) {
    const totalMs = round1(perfNow() - t0), reason = redactDiagText(err?.message || String(err));
    recordDiagEvent({ kind: 'tts', ok: false, totalMs, error: reason });
    return { id: 'tts', title: '本地离线语音 TTS 实测', status: 'fail', degraded: false, voiceID: '', source: 'offline', totalMs, audioBytes: 0, estDurationSec: 0, error: reason, summary: `合成失败：${reason}` };
  }
}

export async function runCameraBench(videoElFactory, { facing = 'user', mediaDevices = globalThis.navigator?.mediaDevices, timeoutMs = 8000 } = {}) {
  if (!mediaDevices?.getUserMedia || typeof videoElFactory !== 'function') {
    const reason = '当前环境不支持摄像头抓帧或未提供视频宿主（优雅降级）。';
    recordDiagEvent({ kind: 'camera', ok: true, totalMs: 0, detail: reason });
    return { id: 'camera', title: '真机摄像头冷启动与抓帧实测', status: 'warn', degraded: true, permMs: 0, firstFrameMs: 0, jpegBytes: 0, base64Bytes: 0, totalMs: 0, reason, summary: reason };
  }
  const t0 = perfNow();
  let stream = null, video = null, canvas = null, cleanup = null;
  try {
    stream = await acquireMobileCameraStream({ facing, mediaDevices });
    if (!stream) throw new Error('未能获取摄像头视频流。');
    registerMediaStream(stream);
    const permMs = round1(perfNow() - t0), host = videoElFactory() || {};
    video = host.video || host; canvas = host.canvas || null; cleanup = typeof host.cleanup === 'function' ? host.cleanup : null;
    video.muted = true; video.playsInline = true; video.srcObject = stream;
    try { await video.play?.(); } catch {}
    await new Promise((resolve, reject) => {
      if ((video.readyState || 0) >= 2) { resolve(); return; }
      let done = false;
      const finish = err => { if (done) return; done = true; clearTimeout(timer); clearInterval(poll); video.removeEventListener?.('loadeddata', onReady); video.removeEventListener?.('canplay', onReady); err ? reject(err) : resolve(); };
      const onReady = () => { if ((video.readyState || 0) >= 2) finish(); };
      const timer = setTimeout(() => finish(new Error('等待摄像头首帧超时')), timeoutMs);
      const poll = setInterval(onReady, 40);
      video.addEventListener?.('loadeddata', onReady); video.addEventListener?.('canplay', onReady);
    });
    const firstFrameMs = round1(perfNow() - t0), w = Math.max(1, Number(video.videoWidth) || 480), h = Math.max(1, Number(video.videoHeight) || 640);
    let jpegBytes = 0, base64Bytes = 0;
    if (canvas) {
      canvas.width = w; canvas.height = h;
      canvas.getContext?.('2d')?.drawImage?.(video, 0, 0, w, h);
      const dataUrl = typeof canvas.toDataURL === 'function' ? String(canvas.toDataURL('image/jpeg', 0.65) || '') : '';
      if (dataUrl) { base64Bytes = dataUrl.length; const idx = dataUrl.indexOf(','); jpegBytes = idx >= 0 ? Math.floor((dataUrl.length - idx - 1) * 3 / 4) : dataUrl.length; }
      canvas.width = 0; canvas.height = 0;
    }
    const totalMs = round1(perfNow() - t0);
    const summary = `权限 ${permMs}ms · 首帧 ${firstFrameMs}ms · ${w}×${h} JPEG(q=0.65) ${fmtKb(jpegBytes)} (Base64 ${fmtKb(base64Bytes)}) · 已灭灯释放`;
    recordDiagEvent({ kind: 'camera', ok: true, totalMs: firstFrameMs, reqBytes: jpegBytes, detail: summary });
    return { id: 'camera', title: '真机摄像头冷启动与抓帧实测', status: 'pass', degraded: false, permMs, firstFrameMs, width: w, height: h, jpegBytes, base64Bytes, totalMs, summary };
  } catch (err) {
    const totalMs = round1(perfNow() - t0), reason = redactDiagText(err?.message || String(err));
    recordDiagEvent({ kind: 'camera', ok: false, totalMs, error: reason });
    return { id: 'camera', title: '真机摄像头冷启动与抓帧实测', status: 'fail', degraded: false, permMs: 0, firstFrameMs: totalMs, jpegBytes: 0, base64Bytes: 0, totalMs, error: reason, summary: `摄像头实测失败：${reason}` };
  } finally {
    try { stopAllMediaTracks(); } catch {}
    for (const t of stream?.getTracks?.() || []) { try { t.stop(); } catch {} }
    if (video) { try { video.pause?.(); video.srcObject = null; } catch {} }
    try { cleanup?.(); } catch {}
  }
}

export async function runApiBench({
  rounds = 3, model = '', thinking = 'disabled', maxTokens = 24, mutateLast = false,
  settings = null, provider = null, fetchImpl = globalThis.fetch, signal = null, onProgress = null, storage = globalThis.localStorage
} = {}) {
  const n = Math.max(1, Math.min(6, Math.round(Number(rounds) || 3))), maxTok = Math.max(8, Math.min(128, Math.round(Number(maxTokens) || 24)));
  const baseSet = settings || getSettings(storage), baseProv = provider || getDefaultChatProvider(baseSet);
  if (!baseProv || !baseProv.baseUrl) throw new Error('尚未配置可用对话通道，请先在设置中填写接口与模型。');
  const activeProv = model ? { ...baseProv, model: String(model).trim() } : baseProv;
  const protocol = inferProtocol(activeProv), effort = normalizeEffortForProvider(activeProv, thinking || 'disabled');
  const rows = [], tAll = perfNow();
  for (let i = 0; i < n; i++) {
    onProgress?.(`正在执行第 ${i + 1}/${n} 轮 API 探针…`);
    const sys = mutateLast && i === n - 1 ? `${BENCH_SYSTEM_PREFIX}\n[cache-bust-${Date.now().toString(36)}-${i}]` : BENCH_SYSTEM_PREFIX;
    let m = null;
    try {
      const text = await requestLlmCompletion({
        settings: baseSet, provider: activeProv, reasoningEffort: effort, signal, fetchImpl,
        messages: [{ role: 'system', content: sys }, { role: 'user', content: `探针轮次 #${i + 1}：请只回复 OK-${i + 1}` }],
        body: { stream: baseSet.stream !== false, temperature: 0.1, max_tokens: maxTok, __qibanDepth0: false, __qibanDiagKind: 'probe' },
        onCompletion: (_msg, _p, metrics) => { m = metrics; }
      });
      const u = m?.usage || null;
      rows.push({ round: i + 1, mutated: Boolean(mutateLast && i === n - 1), ok: true, status: m?.httpStatus ?? 200, ttftMs: m?.ttftMs ?? null, totalMs: m?.totalMs ?? null, tokPerSec: m?.tokPerSec ?? null, promptTokens: u?.prompt_tokens ?? null, cacheHitTokens: u?.prompt_cache_hit_tokens ?? null, cacheRate: u?.cache_hit_rate ?? null, completionTokens: u?.completion_tokens ?? null, preview: redactDiagText(String(text || '').trim().slice(0, 60)), error: '' });
    } catch (err) {
      rows.push({ round: i + 1, mutated: Boolean(mutateLast && i === n - 1), ok: false, status: err?.status ?? null, ttftMs: null, totalMs: null, tokPerSec: null, promptTokens: null, cacheHitTokens: null, cacheRate: null, completionTokens: null, preview: '', error: redactDiagText(err?.message || String(err)) });
      if (err?.name === 'AbortError') break;
    }
  }
  const okRows = rows.filter(r => r.ok);
  const avg = key => { const vals = okRows.map(r => r[key]).filter(v => v != null); return vals.length ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : null; };
  const avgTtftMs = avg('ttftMs'), avgTotalMs = avg('totalMs'), avgTokPerSec = avg('tokPerSec');
  const rates = okRows.map(r => r.cacheRate).filter(v => v != null), maxCacheRate = rates.length ? Math.max(...rates) : null;
  const totalMs = round1(perfNow() - tAll), status = okRows.length === n ? 'pass' : (okRows.length > 0 ? 'warn' : 'fail');
  const summary = `成功 ${okRows.length}/${n} 轮 · ${activeProv.model} (${protocol}) · 均TTFT ${avgTtftMs ?? '—'}ms · 均总耗时 ${avgTotalMs ?? '—'}ms · 均速 ${avgTokPerSec ?? '—'} tok/s · 最高缓存命中 ${maxCacheRate != null ? `${maxCacheRate}%` : '—'}`;
  return { id: 'api', title: `API 速率与缓存 ${n} 轮连测`, status, model: activeProv.model, protocol, totalMs, avgTtftMs, avgTotalMs, avgTokPerSec, maxCacheRate, rounds: rows, summary };
}

export async function runCoreDiagnosticsAudit({ native = globalThis.window?.QibanNative, includeMarkdown = true } = {}) {
  if (!native?.available || typeof native?.call !== 'function') {
    const reason = '当前非移动端原生容器，无法采集核心本体快照（优雅降级）。';
    recordDiagEvent({ kind: 'core', ok: true, totalMs: 0, detail: reason });
    return { id: 'core', title: '核心本体原生自检（qiban-core-diag/1）', status: 'warn', degraded: true, totalMs: 0, snapshot: null, markdown: '', reason, summary: reason };
  }
  const t0 = perfNow();
  try {
    const raw = await native.call('getCoreDiagnostics', { includeMarkdown: Boolean(includeMarkdown) });
    const safe = redactDiagValue(raw || {}), totalMs = round1(perfNow() - t0);
    const mem = safe.memory || {}, mt = safe.mainThread || {}, th = safe.thermalBudget || {}, hyg = safe.hygiene || {};
    const memStr = mem.physFootprintMB != null ? `物理 ${mem.physFootprintMB}MB(余${mem.availableMemoryMB ?? '—'}MB)` : `Native ${mem.nativeHeapAllocatedMB ?? '—'}MB / JVM ${mem.jvmUsedMB ?? '—'}MB`;
    const status = hyg.status === 'fail' ? 'fail' : (hyg.status === 'warn' ? 'warn' : 'pass');
    const summary = `${safe.platform || 'native'} · ${memStr} · 卡顿 ${mt.hitchOver50Ms ?? 0}/${mt.hitchOver200Ms ?? 0} · 热态 ${th.thermalState || 'nominal'} · Vault ${String(hyg.status || 'ok').toUpperCase()}`;
    recordDiagEvent({ kind: 'core', ok: status !== 'fail', totalMs, detail: summary });
    return { id: 'core', title: '核心本体原生自检（qiban-core-diag/1）', status, degraded: false, totalMs, snapshot: safe, markdown: redactDiagText(String(safe.markdown || '')), summary };
  } catch (err) {
    const totalMs = round1(perfNow() - t0), reason = redactDiagText(err?.message || String(err));
    recordDiagEvent({ kind: 'core', ok: false, totalMs, error: reason });
    return { id: 'core', title: '核心本体原生自检（qiban-core-diag/1）', status: 'fail', degraded: false, totalMs, snapshot: null, markdown: '', error: reason, summary: `采集失败：${reason}` };
  }
}
