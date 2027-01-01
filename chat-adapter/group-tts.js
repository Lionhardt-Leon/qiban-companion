/* Qiban Multi-Speaker Concurrent TTS & Spatial WebAudio Mixer. Copyright (c) Qiban Companion. */

export const GROUP_TTS_STORAGE_KEY = 'fritia_qiban_group_tts_v1';

export const DEFAULT_GROUP_TTS_CONFIG = Object.freeze({
  playbackMode: 'pipeline',       // 'pipeline' (并发预合成·无缝轮播) | 'simultaneous' (真·多轨同时发声)
  audioOutputMode: 'bluetooth-only', // 'bluetooth-only' (仅蓝牙/耳机防社恐) | 'speaker' (允许扬声器外放)
  maxConcurrentSynth: 3,          // 1..4 concurrent TTS synthesis workers
  overlapMs: 160,                 // Natural overlap in pipeline mode (0..500ms)
  spatialStereo: true,            // Stereo panning per speaker (-0.45..+0.45)
  speed: 1.0,
  volume: 1.0,
  extraTtsEndpointsText: '',      // Optional lines: "https://.../audio/speech | sk-key | tts-1 | nova | openai"
  characterVoices: {}             // { [charId]: { source: 'auto'|'native'|'mimo'|'cloud'|'webspeech', voiceId: '', pitch: 1, rate: 1 } }
});

const DEFAULT_OPENAI_VOICES = ['nova', 'shimmer', 'coral', 'alloy', 'sage', 'echo', 'fable'];
const DEFAULT_PITCHES = [1.08, 0.94, 1.18, 0.88, 1.24, 1.0];
const DEFAULT_RATES = [1.02, 0.96, 1.08, 1.0, 1.05, 0.98];
const VOICE_NAME_ALIASES = [
  ['恩雅', 'enya'],
  ['芬妮', 'fenny'],
  ['芙提雅', 'fritia'],
  ['琴诺', 'cherno'],
  ['里芙', 'lyfe'],
  ['凯茜娅', '凯西娅', '克罗瑞娜', 'katya'],
  ['苔丝', 'tess'],
  ['辰星', 'chenxing'],
  ['安卡希雅', 'acacia'],
  ['肴', 'yao'],
  ['晴', 'haru'],
  ['伊切尔', 'eatchel'],
  ['瑟瑞斯', 'sirius', 'siris'],
  ['奈莉德', 'nerida'],
  ['卜卜', 'bubu'],
  ['猫汐尔', 'mauxir'],
  ['妮塔', 'nita'],
  ['薇蒂雅', 'vidya'],
  ['玛丽安', 'marian'],
  ['茉莉安', 'marian']
];

export function matchLocalVoiceForCharacter(character = null, localVoices = [], speakerIndex = 0, allowIndexFallback = true) {
  if (!Array.isArray(localVoices) || !localVoices.length) return null;
  const charName = String(character?.name || '').trim().toLowerCase();
  const charId = String(character?.id || '').trim().toLowerCase();
  if (charName || charId) {
    const tokens = new Set();
    if (charName) tokens.add(charName);
    if (charId) tokens.add(charId);
    for (const group of VOICE_NAME_ALIASES) {
      if (group.some(alias => charName.includes(alias) || charId.includes(alias))) {
        for (const alias of group) tokens.add(alias);
      }
    }
    const matched = localVoices.find(v => {
      const hay = `${v.title || ''} ${v.id || ''}`.toLowerCase();
      for (const tok of tokens) {
        if (tok && tok.length >= 1 && hay.includes(tok)) return true;
      }
      return false;
    });
    if (matched) return matched;
  }
  if (!allowIndexFallback) return null;
  return localVoices[Math.abs(Number(speakerIndex) || 0) % localVoices.length];
}

export function normalizeGroupTtsConfig(raw = {}) {
  const playbackMode = ['pipeline', 'simultaneous'].includes(raw?.playbackMode)
    ? raw.playbackMode
    : DEFAULT_GROUP_TTS_CONFIG.playbackMode;
  const audioOutputMode = ['bluetooth-only', 'speaker'].includes(raw?.audioOutputMode)
    ? raw.audioOutputMode
    : DEFAULT_GROUP_TTS_CONFIG.audioOutputMode;
  const maxConcurrentSynth = Math.max(1, Math.min(4, Math.round(Number(raw?.maxConcurrentSynth) || DEFAULT_GROUP_TTS_CONFIG.maxConcurrentSynth)));
  const overlapMs = Math.max(0, Math.min(500, Math.round(Number(raw?.overlapMs ?? DEFAULT_GROUP_TTS_CONFIG.overlapMs) || 0)));
  const spatialStereo = raw?.spatialStereo !== false;
  const speed = Math.max(0.6, Math.min(1.8, Number(raw?.speed) || 1.0));
  const volume = Math.max(0.1, Math.min(1.0, Number(raw?.volume) || 1.0));
  const extraTtsEndpointsText = typeof raw?.extraTtsEndpointsText === 'string' ? raw.extraTtsEndpointsText.slice(0, 16000) : '';
  const characterVoices = Object.create(null);
  if (raw?.characterVoices && typeof raw.characterVoices === 'object') {
    for (const [k, v] of Object.entries(raw.characterVoices)) {
      if (!k || !v || typeof v !== 'object') continue;
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      characterVoices[String(k)] = {
        source: ['auto', 'native', 'mimo', 'cloud', 'webspeech'].includes(v.source) ? v.source : 'auto',
        voiceId: String(v.voiceId || '').trim().slice(0, 160),
        name: String(v.name || '').trim().slice(0, 80),
        pitch: Math.max(0.6, Math.min(1.6, Number(v.pitch) || 1.0)),
        rate: Math.max(0.6, Math.min(1.6, Number(v.rate) || 1.0))
      };
    }
  }
  return {
    playbackMode,
    audioOutputMode,
    maxConcurrentSynth,
    overlapMs,
    spatialStereo,
    speed,
    volume,
    extraTtsEndpointsText,
    characterVoices
  };
}

export function findCharacterVoiceBinding(character = null, config = loadGroupTtsConfig()) {
  const map = config?.characterVoices;
  if (!map || typeof map !== 'object') return null;
  const charId = String(character?.id || '').trim();
  if (charId && map[charId]) return map[charId];
  const charName = String(character?.name || '').trim();
  if (charName) {
    for (const entry of Object.values(map)) {
      if (entry && entry.name && String(entry.name).trim() === charName) return entry;
    }
  }
  return null;
}

function normalizeLocalVoiceId(rawId, nativeInfo) {
  const s = String(rawId || '').trim();
  if (!s || /^(?:hq|fast|qwen3|system\.|cloud:|remote:)/i.test(s)) return s;
  const match = (list, prefix) => (list || []).find(v => v && (v.id === s || v.id === `${prefix}${s}`));
  if (match(nativeInfo?.voices, 'hq:')) return `hq:${s}`;
  if (match(nativeInfo?.fastVoices, 'fast:')) return `fast:${s}`;
  return s;
}

export function resolveChatVoiceForCharacter(character = null, nativeInfo = null, { speakerIndex = 0, isGroup = false, config = loadGroupTtsConfig() } = {}) {
  const bound = findCharacterVoiceBinding(character, config);
  const info = nativeInfo || { fastVoices: [], voices: [], language: 'zh' };
  const preferredLang = String(info.language || 'zh').toLowerCase();
  const hqLangVoices = (info.voices || []).filter(v => String(v.language || '').toLowerCase() === preferredLang);
  const hqPool = hqLangVoices.length ? hqLangVoices : (info.voices || []);
  const fastPool = info.fastVoices || [];
  const withPrefix = (id, prefix) => {
    const s = String(id || '').trim();
    if (!s) return '';
    return (s.startsWith('hq:') || s.startsWith('qwen3:') || s.startsWith('fast:')) ? s : `${prefix}${s}`;
  };

  // 1) Explicit user-assigned voice binding ALWAYS wins in BOTH group chat and private chat!
  if (bound && bound.voiceId && (bound.source === 'native' || bound.source === 'auto')) {
    return normalizeLocalVoiceId(bound.voiceId, info);
  }

  // 2) Auto-match by character name when in group chat OR explicitly set to native/auto-match
  if (!isGroup && bound?.source !== 'native') return '';

  const hqExact = matchLocalVoiceForCharacter(character, hqPool, speakerIndex, false);
  if (hqExact) return withPrefix(hqExact.id, 'hq:');
  const fastExact = matchLocalVoiceForCharacter(character, fastPool, speakerIndex, false);
  if (fastExact) return withPrefix(fastExact.id, 'fast:');

  if (isGroup) {
    if (hqPool.length) {
      const fb = matchLocalVoiceForCharacter(character, hqPool, speakerIndex, true);
      if (fb) return withPrefix(fb.id, 'hq:');
    }
    if (fastPool.length) {
      const fb = matchLocalVoiceForCharacter(character, fastPool, speakerIndex, true);
      if (fb) return withPrefix(fb.id, 'fast:');
    }
  }
  return '';
}

export function loadGroupTtsConfig(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(GROUP_TTS_STORAGE_KEY);
    if (!raw) return normalizeGroupTtsConfig();
    return normalizeGroupTtsConfig(JSON.parse(raw));
  } catch {
    return normalizeGroupTtsConfig();
  }
}

export function saveGroupTtsConfig(next, storage = globalThis.localStorage) {
  const normalized = normalizeGroupTtsConfig(next);
  try {
    storage?.setItem(GROUP_TTS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  return normalized;
}

export function parseExtraTtsEndpoints(text = '') {
  const out = [];
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const parts = line.split(/\s*[|｜]\s*/).map(s => s.trim());
    if (parts.length < 2) continue;
    const url = parts[0].replace(/\/+$/, '');
    const apiKey = parts[1];
    if (!/^https?:\/\//i.test(url) || !apiKey) continue;
    out.push({
      id: `cloud-tts-${out.length + 1}`,
      url,
      apiKey,
      model: parts[2] || 'tts-1',
      voice: parts[3] || DEFAULT_OPENAI_VOICES[out.length % DEFAULT_OPENAI_VOICES.length],
      protocol: (parts[4] || (url.includes('/tools/tts') ? 'deepseek' : 'openai')).toLowerCase()
    });
  }
  return out;
}

export function cleanSpokenCallLine(text = '') {
  return String(text || '')
    .replace(/^@\s*[^\s，。！？、：:]+[\s，。！？、：:]*/, '')
    .replace(/\[(?:sticker|expr|expression):[^\]]*\]/gi, '')
    .replace(/（[^）]{1,80}）|\([^)]{1,80}\)|\*[^*]{1,80}\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);
}

export function computeSpatialPan(speakerIndex = 0, totalSpeakers = 1) {
  if (totalSpeakers <= 1) return 0;
  const clamped = Math.max(0, Math.min(totalSpeakers - 1, speakerIndex));
  const ratio = clamped / (totalSpeakers - 1); // 0..1
  return Number(((ratio * 2 - 1) * 0.45).toFixed(2));
}

function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function dataUrlToArrayBuffer(dataUrl) {
  const comma = String(dataUrl || '').indexOf(',');
  if (comma < 0) throw new Error('Invalid audio data URL');
  return base64ToArrayBuffer(dataUrl.slice(comma + 1));
}

/**
 * Bounded async semaphore to allow true multi-TTS concurrent generation
 * while protecting mobile memory/CPU from unbounded simultaneous ONNX/network jobs.
 */
class AsyncSemaphore {
  constructor(limit = 3) {
    this.limit = Math.max(1, limit);
    this.active = 0;
    this.queue = [];
  }
  setLimit(limit) {
    this.limit = Math.max(1, limit);
    this._drain();
  }
  acquire() {
    if (this.active < this.limit) {
      this.active += 1;
      return Promise.resolve(() => this._release());
    }
    return new Promise(resolve => {
      this.queue.push(() => {
        this.active += 1;
        resolve(() => this._release());
      });
    });
  }
  _release() {
    this.active = Math.max(0, this.active - 1);
    this._drain();
  }
  _drain() {
    while (this.active < this.limit && this.queue.length) {
      const next = this.queue.shift();
      next();
    }
  }
}

export class GroupTtsEngine {
  constructor({ synthesizeMimo = null, getTtsProvider = null, streamDelegate = null } = {}) {
    this.synthesizeMimo = synthesizeMimo;
    this.getTtsProvider = getTtsProvider;
    this.streamDelegate = streamDelegate;
    this._lastChainKind = 'none';
    this.audioCtx = null;
    this.nativeVoices = null;
    this.generation = 0;
    this.activeTracks = new Map(); // id -> { source, gain, analyser, stop }
    this.playbackChain = Promise.resolve();
    this.pendingItems = new Set();
    this.semaphore = new AsyncSemaphore(3);
    this.meterRaf = 0;
    this.onStats = null;
    this.outputBlocked = false;
    this.stats = { synthesizing: 0, playing: 0, totalSynthesized: 0, maxConcurrentObserved: 0 };
  }

  setStreamDelegate(delegate) {
    this.streamDelegate = delegate || null;
  }

  setOutputBlocked(blocked, { fromStreamEvent = false } = {}) {
    const next = Boolean(blocked);
    const changed = next !== this.outputBlocked;
    this.outputBlocked = next;
    if (this.outputBlocked) {
      if (changed && !fromStreamEvent) {
        this.streamDelegate?.onOutputBlocked?.();
      }
      // Immediately mute/stop active audio so disconnecting headphones never blasts out of speaker!
      for (const track of [...this.activeTracks.values()]) {
        track.stop?.();
      }
      this.activeTracks.clear();
      this.stats.playing = 0;
      this._emitStats();
    }
  }

  ensureAudioContext() {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!this.audioCtx) this.audioCtx = new Ctx();
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  suspendAudio() {
    if (this.audioCtx && this.audioCtx.state === 'running') {
      this.audioCtx.suspend().catch(() => {});
    }
  }

  async refreshNativeVoices() {
    if (!window.QibanNative?.available) {
      this.nativeVoices = { remoteEnabled: false, fastVoices: [], voices: [], language: 'zh' };
      return this.nativeVoices;
    }
    try {
      this.nativeVoices = await window.QibanNative.call('listVoices');
      if (this.nativeVoices) window.QibanNative.cachedVoices = this.nativeVoices;
    } catch {
      this.nativeVoices = { remoteEnabled: false, fastVoices: [], voices: [], language: 'zh' };
    }
    return this.nativeVoices;
  }

  resolveSpeakerVoice(character, speakerIndex, config = loadGroupTtsConfig()) {
    const bound = findCharacterVoiceBinding(character, config) || { source: 'auto', voiceId: '', pitch: 1, rate: 1 };
    const extraEndpoints = parseExtraTtsEndpoints(config.extraTtsEndpointsText);
    const nativeInfo = this.nativeVoices || window.QibanNative?.cachedVoices || { remoteEnabled: false, fastVoices: [], voices: [], language: 'zh' };
    const preferredLang = String(nativeInfo.language || 'zh').toLowerCase();
    const hqLangVoices = (nativeInfo.voices || []).filter(v => String(v.language || '').toLowerCase() === preferredLang);
    const hqPool = hqLangVoices.length ? hqLangVoices : (nativeInfo.voices || []);
    const fastPool = nativeInfo.fastVoices || [];
    const withPrefix = (id, prefix) => {
      const s = String(id || '').trim();
      if (!s) return '';
      return s.startsWith(prefix) ? s : `${prefix}${s}`;
    };
    const pickBestNative = () => {
      // 1) Exact character match in fine-tuned 32kHz GPT-SoVITS (fastest + studio fidelity + concurrent 3-way!)
      const hqExact = matchLocalVoiceForCharacter(character, hqPool, speakerIndex, false);
      if (hqExact) return { id: withPrefix(hqExact.id, 'hq:'), title: hqExact.title || '' };
      // 2) Exact character match in FastLite VITS
      const fastExact = matchLocalVoiceForCharacter(character, fastPool, speakerIndex, false);
      if (fastExact) return { id: withPrefix(fastExact.id, 'fast:'), title: fastExact.title || '' };
      // 3) Index fallback across available local pools
      if (hqPool.length) {
        const fb = matchLocalVoiceForCharacter(character, hqPool, speakerIndex, true);
        if (fb) return { id: withPrefix(fb.id, 'hq:'), title: fb.title || '' };
      }
      if (fastPool.length) {
        const fb = matchLocalVoiceForCharacter(character, fastPool, speakerIndex, true);
        if (fb) return { id: withPrefix(fb.id, 'fast:'), title: fb.title || '' };
      }
      return null;
    };
    const allNativeLocal = [...hqPool, ...fastPool];
    const mimoProvider = this.getTtsProvider?.();
    const hasMimo = Boolean(mimoProvider?.apiKey && mimoProvider?.baseUrl && character?.voiceSample);

    if (bound.source === 'webspeech') {
      return {
        kind: 'webspeech',
        pitch: bound.pitch || DEFAULT_PITCHES[speakerIndex % DEFAULT_PITCHES.length],
        rate: bound.rate || DEFAULT_RATES[speakerIndex % DEFAULT_RATES.length]
      };
    }
    if (bound.source === 'mimo' && hasMimo) {
      return { kind: 'mimo', voiceSample: character.voiceSample };
    }
    if (bound.source === 'cloud' && extraEndpoints.length) {
      const ep = extraEndpoints[speakerIndex % extraEndpoints.length];
      return { kind: 'cloud', endpoint: ep, voiceId: bound.voiceId || ep.voice };
    }
    const normalizedBoundId = normalizeLocalVoiceId(bound.voiceId, nativeInfo);
    if (bound.source === 'native' && window.QibanNative?.available) {
      const matched = pickBestNative();
      return { kind: 'native', voiceId: normalizedBoundId || matched?.id || '', voiceTitle: matched?.title || '' };
    }

    // Auto priority:
    // 1) Custom cloud TTS pool (if explicitly entered by user)
    // 2) Local installed offline multi-voice pack (.qvoice / FastLite — TRUE concurrent on-device multi-voice!)
    // 3) MiMO character clone sample
    // 4) Native remote cloud TTS (if enabled in App)
    // 5) WebSpeech distinct pitch fallback
    if (extraEndpoints.length) {
      const ep = extraEndpoints[speakerIndex % extraEndpoints.length];
      return {
        kind: 'cloud',
        endpoint: ep,
        voiceId: bound.voiceId || (extraEndpoints.length === 1 ? DEFAULT_OPENAI_VOICES[speakerIndex % DEFAULT_OPENAI_VOICES.length] : ep.voice)
      };
    }
    if (window.QibanNative?.available && allNativeLocal.length) {
      const matched = pickBestNative();
      return {
        kind: 'native',
        voiceId: normalizedBoundId || matched?.id || '',
        voiceTitle: matched?.title || ''
      };
    }
    if (hasMimo) {
      return { kind: 'mimo', voiceSample: character.voiceSample };
    }
    if (window.QibanNative?.available && nativeInfo.remoteEnabled) {
      return {
        kind: 'native',
        voiceId: bound.voiceId || DEFAULT_OPENAI_VOICES[speakerIndex % DEFAULT_OPENAI_VOICES.length]
      };
    }
    return {
      kind: 'webspeech',
      pitch: DEFAULT_PITCHES[speakerIndex % DEFAULT_PITCHES.length],
      rate: DEFAULT_RATES[speakerIndex % DEFAULT_RATES.length]
    };
  }

  async synthesizeClip({ character, speakerIndex = 0, text = '', config = loadGroupTtsConfig(), signal = null }) {
    const clean = cleanSpokenCallLine(text);
    if (!clean) return { skipped: true };
    const voice = this.resolveSpeakerVoice(character, speakerIndex, config);
    if (voice.kind === 'webspeech') {
      return { kind: 'webspeech', text: clean, pitch: voice.pitch, rate: voice.rate * config.speed };
    }

    this.semaphore.setLimit(config.maxConcurrentSynth);
    const release = await this.semaphore.acquire();
    this.stats.synthesizing += 1;
    if (this.stats.synthesizing > this.stats.maxConcurrentObserved) {
      this.stats.maxConcurrentObserved = this.stats.synthesizing;
    }
    this._emitStats();

    try {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (voice.kind === 'cloud') {
        const ep = voice.endpoint;
        const isDeep = ep.protocol === 'deepseek' || ep.url.includes('/tools/tts');
        const payload = isDeep
          ? { text: clean, voice_id: voice.voiceId || ep.voice, format: 'wav', filter_markdown: true }
          : { model: ep.model || 'tts-1', input: clean, voice: voice.voiceId || ep.voice, response_format: 'wav', speed: config.speed };
        const resp = await fetch(ep.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ep.apiKey}`
          },
          body: JSON.stringify(payload),
          signal
        });
        if (!resp.ok) throw new Error(`云端 TTS HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        this.stats.totalSynthesized += 1;
        return { kind: 'buffer', arrayBuffer: buf, source: 'cloud' };
      }

      const raceAbort = promise => {
        if (!signal) return promise;
        if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
        return new Promise((resolve, reject) => {
          const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
          signal.addEventListener('abort', onAbort, { once: true });
          promise.then(
            val => { signal.removeEventListener('abort', onAbort); resolve(val); },
            err => { signal.removeEventListener('abort', onAbort); reject(err); }
          );
        });
      };

      if (voice.kind === 'mimo' && this.synthesizeMimo) {
        const result = await raceAbort(this.synthesizeMimo({ text: clean, voiceSample: voice.voiceSample }));
        this.stats.totalSynthesized += 1;
        return { kind: 'buffer', arrayBuffer: dataUrlToArrayBuffer(result.dataUrl), source: 'mimo' };
      }

      if (voice.kind === 'native' && window.QibanNative?.available) {
        const res = await raceAbort(window.QibanNative.call('synthesizeVoice', {
          text: clean,
          voiceID: voice.voiceId || '',
          speed: config.speed,
          language: this.nativeVoices?.language || 'zh'
        }));
        if (res?.skipped || !res?.audioBase64) return { skipped: true };
        this.stats.totalSynthesized += 1;
        return { kind: 'buffer', arrayBuffer: base64ToArrayBuffer(res.audioBase64), source: res.source || 'native' };
      }

      return { kind: 'webspeech', text: clean, pitch: DEFAULT_PITCHES[speakerIndex % DEFAULT_PITCHES.length], rate: config.speed };
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      // Graceful fallback to distinct WebSpeech so the call never goes silent!
      return {
        kind: 'webspeech',
        text: clean,
        pitch: DEFAULT_PITCHES[speakerIndex % DEFAULT_PITCHES.length],
        rate: DEFAULT_RATES[speakerIndex % DEFAULT_RATES.length] * config.speed,
        fallbackReason: err?.message || 'TTS fallback'
      };
    } finally {
      this.stats.synthesizing = Math.max(0, this.stats.synthesizing - 1);
      this._emitStats();
      release();
    }
  }

  /**
   * Immediately start synthesizing audio in parallel AND schedule playback
   * according to playbackMode ('pipeline' or 'simultaneous').
   */
  enqueueSpeech(opts) {
    const {
      id, character, speakerIndex = 0, totalSpeakers = 1, text = '',
      onSynthStart = null, onPlayStart = null, onLevel = null, onPlayEnd = null,
      _skipStreamDelegate = false, _bypassPrevChain = false
    } = opts || {};
    const ticket = this.generation;
    const config = loadGroupTtsConfig();
    const cleanText = cleanSpokenCallLine(text);
    const resolved = !_skipStreamDelegate && cleanText ? this.resolveSpeakerVoice(character, speakerIndex, config) : null;
    if (resolved && this.streamDelegate?.canHandle?.({ voice: resolved, nativeVoices: this.nativeVoices, config })) {
      const prevChain = this.playbackChain;
      const prevKind = this._lastChainKind;
      let releaseNext = null;
      this.playbackChain = new Promise(resolve => { releaseNext = resolve; });
      this._lastChainKind = 'native';
      return this.streamDelegate.enqueueTurn({
        id, character, speakerIndex, totalSpeakers, text: cleanText, rawText: text, voice: resolved,
        config, nativeVoices: this.nativeVoices, ticket, prevChain, prevKind,
        isCurrent: () => ticket === this.generation && !this.outputBlocked,
        releaseNext: () => releaseNext?.(),
        fallback: () => this.enqueueSpeech({ ...opts, _skipStreamDelegate: true, _bypassPrevChain: true }),
        onSynthStart, onPlayStart, onLevel, onPlayEnd
      });
    }
    const controller = new AbortController();
    const entry = { id, ticket, controller, cancelled: false };
    this.pendingItems.add(entry);

    onSynthStart?.();
    const synthPromise = this.synthesizeClip({
      character,
      speakerIndex,
      text,
      config,
      signal: controller.signal
    });

    const playTask = async () => {
      try {
        let clip;
        try {
          clip = await synthPromise;
        } catch {
          onPlayEnd?.(false);
          return;
        }
        if (entry.cancelled || ticket !== this.generation || !clip || clip.skipped) {
          onPlayEnd?.(false);
          return;
        }
        await this._playClip({
          id,
          clip,
          ticket,
          pan: config.spatialStereo ? computeSpatialPan(speakerIndex, totalSpeakers) : 0,
          volume: config.volume,
          onPlayStart,
          onLevel,
          onPlayEnd
        });
      } finally {
        this.pendingItems.delete(entry);
      }
    };

    if (config.playbackMode === 'simultaneous') {
      // True multi-track simultaneous playback!
      const p = playTask();
      return { synthPromise, playPromise: p, cancel: () => { entry.cancelled = true; controller.abort(); this.pendingItems.delete(entry); } };
    }

    // Parallel pre-synthesis + seamless pipelined playback (with optional natural overlap)
    const prevChain = _bypassPrevChain ? Promise.resolve() : this.playbackChain;
    let releaseNext = null;
    const nextReady = new Promise(resolve => { releaseNext = resolve; });
    if (!_bypassPrevChain) {
      this.playbackChain = nextReady;
      this._lastChainKind = 'web';
    }

    const p = (async () => {
      let overlapTimer = 0;
      try {
        // Wait for previous track AND wait for our OWN pre-synthesis (which already ran in parallel!)
        const [clip] = await Promise.all([
          synthPromise.catch(() => ({ skipped: true })),
          prevChain.catch(() => {})
        ]);
        if (entry.cancelled || ticket !== this.generation || !clip || clip.skipped) {
          onPlayEnd?.(false);
          return;
        }
        await this._playClip({
          id,
          clip,
          ticket,
          pan: config.spatialStereo ? computeSpatialPan(speakerIndex, totalSpeakers) : 0,
          volume: config.volume,
          onPlayStart: durationSec => {
            onPlayStart?.(durationSec);
            if (config.overlapMs > 0 && durationSec > 0.6) {
              const cueMs = Math.max(250, Math.round(durationSec * 1000) - config.overlapMs);
              overlapTimer = setTimeout(() => releaseNext?.(), cueMs);
            }
          },
          onLevel,
          onPlayEnd: ok => {
            clearTimeout(overlapTimer);
            releaseNext?.();
            onPlayEnd?.(ok);
          }
        });
      } finally {
        clearTimeout(overlapTimer);
        releaseNext?.();
        this.pendingItems.delete(entry);
      }
    })();

    return { synthPromise, playPromise: p, cancel: () => { entry.cancelled = true; controller.abort(); releaseNext?.(); this.pendingItems.delete(entry); } };
  }

  async _playClip({ id, clip, ticket, pan, volume, onPlayStart, onLevel, onPlayEnd }) {
    if (this.outputBlocked || ticket !== this.generation) {
      onPlayEnd?.(false);
      return;
    }
    if (clip.kind === 'buffer') {
      const ctx = this.ensureAudioContext();
      if (ctx) {
        try {
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          const decoded = await ctx.decodeAudioData(clip.arrayBuffer.slice(0));
          // Re-check outputBlocked AFTER async decode so headphone disconnect never blasts out of speaker!
          if (this.outputBlocked || ticket !== this.generation) { onPlayEnd?.(false); return; }
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          if (this.outputBlocked || ticket !== this.generation) { onPlayEnd?.(false); return; }
          const source = ctx.createBufferSource();
          source.buffer = decoded;
          const gain = ctx.createGain();
          gain.gain.value = volume;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          let panner = null;
          source.connect(analyser);
          if (typeof ctx.createStereoPanner === 'function') {
            panner = ctx.createStereoPanner();
            panner.pan.value = pan;
            analyser.connect(panner);
            panner.connect(gain);
          } else {
            analyser.connect(gain);
          }
          gain.connect(ctx.destination);

          return await new Promise(resolve => {
            let finished = false;
            const safetyMs = Math.max(4000, Math.ceil((decoded.duration + 6) * 1000));
            const safetyTimer = setTimeout(() => cleanup(false), safetyMs);
            const cleanup = ok => {
              if (finished) return;
              finished = true;
              clearTimeout(safetyTimer);
              try { source.disconnect(); } catch {}
              try { analyser.disconnect(); } catch {}
              try { panner?.disconnect(); } catch {}
              try { gain.disconnect(); } catch {}
              this.activeTracks.delete(id);
              this.stats.playing = this.activeTracks.size;
              this._emitStats();
              onLevel?.(0);
              onPlayEnd?.(ok);
              resolve();
            };
            const stop = () => {
              try { source.stop(); } catch {}
              cleanup(false);
            };
            this.activeTracks.get(id)?.stop?.();
            source.onended = () => cleanup(true);
            this.activeTracks.set(id, { source, analyser, stop, onLevel, bins: new Uint8Array(analyser.frequencyBinCount) });
            this.stats.playing = this.activeTracks.size;
            this._emitStats();
            this._startMeterLoop();
            onPlayStart?.(decoded.duration);
            source.start(0);
          });
        } catch {
          if (this.outputBlocked || ticket !== this.generation) { onPlayEnd?.(false); return; }
          // Fall through to HTMLAudioElement if decodeAudioData fails on a codec
        }
      }
      if (this.outputBlocked || ticket !== this.generation) { onPlayEnd?.(false); return; }
      // HTMLAudioElement fallback
      const blob = new Blob([clip.arrayBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.volume = volume;
      return await new Promise(resolve => {
        let finished = false;
        const safety = setTimeout(() => cleanup(false), 60_000);
        const cleanup = ok => {
          if (finished) return;
          finished = true;
          clearTimeout(safety);
          URL.revokeObjectURL(url);
          this.activeTracks.delete(id);
          this.stats.playing = this.activeTracks.size;
          this._emitStats();
          onLevel?.(0);
          onPlayEnd?.(ok);
          resolve();
        };
        const stop = () => { audio.pause(); cleanup(false); };
        this.activeTracks.get(id)?.stop?.();
        audio.onended = () => cleanup(true);
        audio.onerror = () => cleanup(false);
        this.activeTracks.set(id, { stop, onLevel, fakeMeter: true });
        this.stats.playing = this.activeTracks.size;
        this._emitStats();
        this._startMeterLoop();
        audio.play().then(() => {
          if (this.outputBlocked || ticket !== this.generation) { audio.pause(); cleanup(false); return; }
          onPlayStart?.(audio.duration || 2.0);
        }).catch(() => cleanup(false));
      });
    }

    // WebSpeech API fallback (distinct pitch/rate per character)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (this.outputBlocked || ticket !== this.generation) { onPlayEnd?.(false); return; }
      return await new Promise(resolve => {
        let finished = false;
        const utter = new SpeechSynthesisUtterance(clip.text);
        utter.lang = 'zh-CN';
        utter.pitch = clip.pitch || 1.0;
        utter.rate = clip.rate || 1.0;
        utter.volume = volume;
        const estSec = Math.max(1.0, clip.text.length / 5.2);
        const safety = setTimeout(() => cleanup(true), Math.round((estSec + 8) * 1000));
        const cleanup = ok => {
          if (finished) return;
          finished = true;
          clearTimeout(safety);
          this.activeTracks.delete(id);
          this.stats.playing = this.activeTracks.size;
          this._emitStats();
          onLevel?.(0);
          onPlayEnd?.(ok);
          resolve();
        };
        const stop = () => {
          try { window.speechSynthesis.cancel(); } catch {}
          cleanup(false);
        };
        this.activeTracks.get(id)?.stop?.();
        utter.onstart = () => onPlayStart?.(estSec);
        utter.onend = () => cleanup(true);
        utter.onerror = () => cleanup(false);
        this.activeTracks.set(id, { stop, onLevel, fakeMeter: true });
        this.stats.playing = this.activeTracks.size;
        this._emitStats();
        this._startMeterLoop();
        try {
          if (this.outputBlocked || ticket !== this.generation) { cleanup(false); return; }
          window.speechSynthesis.speak(utter);
        } catch {
          cleanup(false);
        }
      });
    }

    // Headless / test environment fallback
    onPlayStart?.(0.3);
    onLevel?.(0.45);
    await new Promise(r => setTimeout(r, 120));
    onLevel?.(0);
    onPlayEnd?.(true);
  }

  _startMeterLoop() {
    if (this.meterRaf || typeof requestAnimationFrame !== 'function') return;
    const tick = () => {
      if (!this.activeTracks.size) {
        this.meterRaf = 0;
        return;
      }
      const t = performance.now() / 120;
      for (const track of this.activeTracks.values()) {
        if (track.analyser && track.bins) {
          track.analyser.getByteTimeDomainData(track.bins);
          let sum = 0;
          for (let i = 0; i < track.bins.length; i += 1) {
            const v = (track.bins[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.min(1, Math.sqrt(sum / track.bins.length) * 4.2);
          track.onLevel?.(rms);
        } else if (track.fakeMeter) {
          track.onLevel?.(0.25 + 0.35 * Math.abs(Math.sin(t)));
        }
      }
      this.meterRaf = requestAnimationFrame(tick);
    };
    this.meterRaf = requestAnimationFrame(tick);
  }

  stopAll() {
    this.generation += 1;
    this.streamDelegate?.stopAll?.();
    this._lastChainKind = 'none';
    for (const item of [...this.pendingItems]) {
      item.cancelled = true;
      try { item.controller.abort(); } catch {}
    }
    this.pendingItems.clear();
    for (const track of [...this.activeTracks.values()]) {
      track.stop?.();
    }
    this.activeTracks.clear();
    this.playbackChain = Promise.resolve();
    this.stats.playing = 0;
    this._emitStats();
    if (this.meterRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.meterRaf);
      this.meterRaf = 0;
    }
  }

  _emitStats() {
    this.onStats?.({ ...this.stats });
  }
}
