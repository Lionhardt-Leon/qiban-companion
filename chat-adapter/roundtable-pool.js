/* Qiban Group Chat Multi-API Pool & Coordination Core. Copyright (c) Qiban Companion.
 * Zero DOM dependencies so it can be unit-tested directly in Node.js. */

export const GROUP_POOL_STORAGE_KEY = 'fritia_qiban_group_pool_v1';

export const DEFAULT_GROUP_POOL_CONFIG = Object.freeze({
  coordinationMode: 'hybrid',      // 'hybrid' (协同接力加速) | 'parallel' (极速全并发) | 'serial' (严格串行)
  strategy: 'per-character',       // 'per-character' (按角色固定绑定独立通道) | 'round-robin' (负载均衡轮询)
  maxConcurrency: 3,               // 1..6
  autoParallelCount: 2,            // In 'parallel' mode, how many characters reply in parallel on unmentioned messages (2..4)
  includeAllProviders: true,       // Auto-include other configured chatProviders (excluding vision-only)
  extraKeysText: '',               // One per line: "sk-xxx" or "sk-xxx | https://base/v1 | model-name"
  characterBindings: {}            // { [characterId]: channelId }
});

const cooldowns = new Map();
const inFlightCounts = new Map();
let rrCursor = 0;

export function normalizeGroupPoolConfig(raw = {}) {
  const coordinationMode = ['hybrid', 'parallel', 'serial'].includes(raw?.coordinationMode)
    ? raw.coordinationMode
    : DEFAULT_GROUP_POOL_CONFIG.coordinationMode;
  const strategy = ['per-character', 'round-robin'].includes(raw?.strategy)
    ? raw.strategy
    : DEFAULT_GROUP_POOL_CONFIG.strategy;
  const maxConcurrency = Math.max(1, Math.min(6, Math.round(Number(raw?.maxConcurrency) || DEFAULT_GROUP_POOL_CONFIG.maxConcurrency)));
  const autoParallelCount = Math.max(2, Math.min(4, Math.round(Number(raw?.autoParallelCount) || DEFAULT_GROUP_POOL_CONFIG.autoParallelCount)));
  const includeAllProviders = raw?.includeAllProviders !== false;
  const extraKeysText = typeof raw?.extraKeysText === 'string' ? raw.extraKeysText.slice(0, 20000) : '';
  const characterBindings = Object.create(null);
  if (raw?.characterBindings && typeof raw.characterBindings === 'object') {
    for (const [k, v] of Object.entries(raw.characterBindings)) {
      if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (typeof v === 'string' && v.trim()) characterBindings[String(k)] = v.trim();
    }
  }
  return {
    coordinationMode,
    strategy,
    maxConcurrency,
    autoParallelCount,
    includeAllProviders,
    extraKeysText,
    characterBindings
  };
}

export function loadGroupPoolConfig(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(GROUP_POOL_STORAGE_KEY);
    if (!raw) return normalizeGroupPoolConfig();
    return normalizeGroupPoolConfig(JSON.parse(raw));
  } catch {
    return normalizeGroupPoolConfig();
  }
}

export function saveGroupPoolConfig(next, storage = globalThis.localStorage) {
  const normalized = normalizeGroupPoolConfig(next);
  try {
    storage?.setItem(GROUP_POOL_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  return normalized;
}

export function maskApiKey(key = '') {
  const clean = String(key || '').trim();
  if (!clean || clean === 'qiban-app-managed') return 'App 主通道';
  if (clean.length <= 10) return clean.slice(0, 3) + '***';
  return `${clean.slice(0, 6)}…${clean.slice(-4)}`;
}

export function parseExtraKeyLines(text = '', baseProvider = {}) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  const defaultBaseUrl = String(baseProvider?.baseUrl || '').trim().replace(/\/+$/, '');
  const defaultModel = String(baseProvider?.model || '').trim();
  const defaultId = String(baseProvider?.id || 'openai').trim();
  let idx = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const parts = line.split(/\s*[|｜,，]\s*/).map(s => s.trim());
    const apiKey = parts[0] || '';
    if (!apiKey || apiKey.length < 4) continue;
    const rawUrl = (parts[1] || '').replace(/\/+$/, '');
    const customUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    const customModel = (customUrl ? parts[2] : (parts[2] || (!rawUrl ? '' : rawUrl))) || '';
    idx += 1;
    const usesManagedEndpoint = !customUrl && defaultId === 'qiban-app';
    out.push({
      id: `pool-key-${idx}`,
      label: customModel
        ? `扩展 Key #${idx} (${customModel})`
        : `扩展 Key #${idx} (${maskApiKey(apiKey)})`,
      apiKey,
      baseUrl: customUrl || defaultBaseUrl,
      model: customModel || defaultModel,
      providerId: usesManagedEndpoint ? 'qiban-app' : `pool-key-${idx}`,
      isPoolOverride: usesManagedEndpoint
    });
  }
  return out;
}

function isUnconfiguredManagedProvider(provider) {
  if (!provider) return false;
  const id = String(provider.id || '').trim();
  const base = String(provider.baseUrl || '').trim().toLowerCase();
  const isManaged = id === 'qiban-app' || provider.protocol === 'qiban-app' || base.includes('://qiban.app');
  if (!isManaged) return false;
  if (id === 'qiban-app-vision') return true;
  const profile = globalThis.window?.QibanProfile;
  if (profile && typeof profile.configured === 'boolean') return !profile.configured;
  const apiKey = String(provider.apiKey || '').trim();
  const model = String(provider.model || '').trim();
  return (!apiKey || apiKey === 'qiban-app-managed') && (!model || model === 'qiban-chat');
}

export function buildGroupChannelPool(settings = {}, config = loadGroupPoolConfig()) {
  const providers = Array.isArray(settings?.chatProviders) ? settings.chatProviders : [];
  const primary = providers.find(p => p.id === settings?.defaultChatProviderId)
    || providers[0]
    || {
      id: settings?.defaultChatProviderId || 'primary',
      apiKey: settings?.apiKey || '',
      baseUrl: settings?.baseUrl || '',
      model: settings?.model || ''
    };

  const channels = [];
  const seen = new Set();
  const pushChannel = ch => {
    const baseUrl = String(ch.baseUrl || '').trim().replace(/\/+$/, '');
    const model = String(ch.model || '').trim();
    const apiKey = String(ch.apiKey || '').trim();
    if (!baseUrl || (!apiKey && !/localhost|127\.0\.0\.1|\[::1\]/i.test(baseUrl))) return;
    const dedupKey = `${baseUrl}|${model}|${apiKey}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    channels.push({
      id: ch.id,
      label: ch.label || ch.id,
      apiKey,
      baseUrl,
      model,
      providerId: ch.providerId || ch.id,
      isPoolOverride: Boolean(ch.isPoolOverride),
      dedupKey
    });
  };

  const usableExtras = providers.filter(p => (
    p && p.id !== primary.id && p.id !== 'qiban-app-vision'
    && p.id !== settings?.defaultImageCaptionProviderId
    && !isUnconfiguredManagedProvider(p)
    && (p.apiKey || /localhost|127\.0\.0\.1|\[::1\]/i.test(String(p.baseUrl || '')))
  ));
  const primaryUsable = !isUnconfiguredManagedProvider(primary);
  if (primaryUsable) {
    pushChannel({
      id: primary.id || 'primary',
      label: `主通道 · ${primary.model || primary.id || '默认'}`,
      apiKey: primary.apiKey,
      baseUrl: primary.baseUrl,
      model: primary.model,
      providerId: primary.id || 'primary',
      isPoolOverride: false
    });
  }

  const extraBaseProvider = primaryUsable ? primary : (usableExtras[0] || {});
  for (const extra of parseExtraKeyLines(config.extraKeysText, extraBaseProvider)) {
    pushChannel(extra);
  }

  if (config.includeAllProviders) {
    for (const p of usableExtras) {
      pushChannel({
        id: p.id,
        label: `通道 · ${p.id} (${p.model || maskApiKey(p.apiKey)})`,
        apiKey: p.apiKey,
        baseUrl: p.baseUrl,
        model: p.model,
        providerId: p.id,
        isPoolOverride: false
      });
    }
  }

  return channels;
}

function stableHash(str = '') {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function isChannelCoolingDown(channelId, nowMs = Date.now()) {
  const until = cooldowns.get(channelId) || 0;
  if (until && until <= nowMs) {
    cooldowns.delete(channelId);
    return false;
  }
  return until > nowMs;
}

export function markChannelRateLimited(channelId, durationMs = 30000, nowMs = Date.now()) {
  if (!channelId) return;
  cooldowns.set(channelId, nowMs + Math.max(5000, durationMs));
}

export function markChannelSuccess(channelId) {
  if (!channelId) return;
  cooldowns.delete(channelId);
}

export function resetChannelHealth() {
  cooldowns.clear();
  inFlightCounts.clear();
  rrCursor = 0;
}

export function trackChannelStart(channelId) {
  if (!channelId) return;
  inFlightCounts.set(channelId, (inFlightCounts.get(channelId) || 0) + 1);
}

export function trackChannelEnd(channelId) {
  if (!channelId) return;
  const next = Math.max(0, (inFlightCounts.get(channelId) || 1) - 1);
  if (next === 0) inFlightCounts.delete(channelId);
  else inFlightCounts.set(channelId, next);
}

/**
 * Select the best channel for a speaker, honoring explicit bindings, per-character
 * affinity (for parallel speed + server-side KV-cache stickiness), or round-robin,
 * while skipping rate-limited or already-attempted channels.
 */
export function selectChannelForSpeaker({
  pool = [],
  speakerId = '',
  speakerIndex = -1,
  config = loadGroupPoolConfig(),
  excludedIds = new Set(),
  nowMs = Date.now()
} = {}) {
  if (!pool.length) return null;
  const candidates = pool.filter(ch => !excludedIds.has(ch.id));
  if (!candidates.length) return null;
  const healthy = candidates.filter(ch => !isChannelCoolingDown(ch.id, nowMs));
  const list = healthy.length ? healthy : [...candidates].sort((a, b) => (cooldowns.get(a.id) || 0) - (cooldowns.get(b.id) || 0));

  // 1. Explicit manual binding for this character
  const boundId = config?.characterBindings?.[speakerId];
  if (boundId) {
    const exact = list.find(ch => ch.id === boundId);
    if (exact) return exact;
  }

  // 2. Per-character deterministic affinity (keeps each AI on its own key + hot KV-cache!)
  if (config?.strategy !== 'round-robin' && list.length > 1) {
    const slot = speakerIndex >= 0 ? speakerIndex : stableHash(speakerId);
    // Pick from the full pool slot first if it's healthy, else fall back to least-busy healthy
    const preferred = pool[slot % pool.length];
    if (preferred && list.some(ch => ch.id === preferred.id)) {
      return preferred;
    }
  }

  // 3. Round-robin / least-busy load balancing
  let best = list[rrCursor % list.length];
  let bestLoad = inFlightCounts.get(best.id) || 0;
  for (let i = 0; i < list.length; i += 1) {
    const ch = list[(rrCursor + i) % list.length];
    const load = inFlightCounts.get(ch.id) || 0;
    if (load < bestLoad) {
      best = ch;
      bestLoad = load;
    }
  }
  rrCursor = (rrCursor + 1) % Math.max(1, pool.length);
  return best;
}

export function buildSettingsForChannel(baseSettings = {}, channel = null) {
  if (!channel) return baseSettings;
  const virtualProvider = {
    id: channel.providerId || channel.id,
    apiKey: channel.apiKey,
    baseUrl: channel.baseUrl,
    model: channel.model,
    qibanPoolOverride: Boolean(channel.isPoolOverride)
  };
  const existing = Array.isArray(baseSettings.chatProviders) ? baseSettings.chatProviders : [];
  const filtered = existing.filter(p => p && p.id !== virtualProvider.id);
  return {
    ...baseSettings,
    apiKey: virtualProvider.apiKey,
    baseUrl: virtualProvider.baseUrl,
    model: virtualProvider.model,
    defaultChatProviderId: virtualProvider.id,
    chatProviders: [virtualProvider, ...filtered]
  };
}

export function isFailoverError(err) {
  if (!err) return false;
  const status = Number(err.status || 0);
  if ([429, 502, 503, 504, 529].includes(status)) return true;
  const msg = String(err.message || '');
  return /\b(?:429|502|503|504|529)\b|rate[\s_-]*limit|too many requests|overloaded|quota|temporarily unavailable/i.test(msg);
}

/**
 * Incrementally extract the "text" field value from an in-progress JSON stream,
 * so group chat bubbles can stream live characters while the JSON is still arriving.
 */
export function extractStreamingJsonText(raw = '') {
  const s = String(raw || '');
  const match = s.match(/"text"\s*:\s*"/);
  if (!match) return '';
  let i = match.index + match[0].length;
  let out = '';
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\') {
      if (i + 1 >= s.length) break;
      const next = s[i + 1];
      if (next === 'n') { out += '\n'; i += 2; continue; }
      if (next === 'r') { i += 2; continue; }
      if (next === 't') { out += ' '; i += 2; continue; }
      if (next === '"' || next === '\\' || next === '/') { out += next; i += 2; continue; }
      if (next === 'u') {
        if (i + 5 >= s.length) break;
        const hex = s.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
          continue;
        }
      }
      i += 2;
      continue;
    }
    if (ch === '"') break;
    out += ch;
    i += 1;
  }
  return out;
}

/**
 * Build a crisp coordination directive for multi-AI parallel/pipelined waves so
 * concurrent characters divide perspectives cleanly and never repeat each other.
 */
export function buildCoordinationDirective({
  speaker = null,
  waveSpeakers = [],
  waveIndex = 0,
  alreadyRepliedInWave = []
} = {}) {
  const lines = [];
  if (waveSpeakers.length > 1) {
    const others = waveSpeakers.filter(s => s && s.id !== speaker?.id).map(s => s.name);
    const roleHints = [
      '你是本轮首位切入的角色：直接正面回应核心话题，定下自然轻松的开场基调。',
      '你是本轮第二位协同回应的角色：请从你独有的性格、关系视角补充观点、轻俏调侃或给出不同侧重点，绝对不要重复前面同类的客套话。',
      '你是本轮第三位协同回应的角色：承接氛围并把话题巧妙引回分析员，给分析员留出有趣的互动选择或轻松收尾。'
    ];
    const hint = roleHints[Math.min(waveIndex, roleHints.length - 1)];
    lines.push(`【多角色并发协同分工】本轮还有 ${others.join('、')} 同期发言。${hint}`);
  }
  if (alreadyRepliedInWave.length) {
    const summary = alreadyRepliedInWave
      .map(item => `${item.speakerName}刚刚说了：「${String(item.text || '').slice(0, 140)}」`)
      .join('；');
    lines.push(`【同轮前序发言参考（务必自然承接、避免重复）】${summary}`);
  }
  return lines.join('\n');
}

/**
 * Pick diverse speakers for auto-parallel wave when the player sends an unmentioned message.
 */
export function selectParallelWaveSpeakers(participants = [], primarySpeaker = null, count = 2, lastSpeakerId = '') {
  if (!Array.isArray(participants) || !participants.length) return [];
  const chosen = [];
  if (primarySpeaker) chosen.push(primarySpeaker);
  const targetCount = Math.min(participants.length, Math.max(1, count));
  const remaining = participants
    .filter(p => p && !chosen.some(c => c.id === p.id))
    .map(p => ({
      p,
      score: Math.random() + (p.id === lastSpeakerId ? -0.4 : 0)
    }))
    .sort((a, b) => b.score - a.score);
  for (const item of remaining) {
    if (chosen.length >= targetCount) break;
    chosen.push(item.p);
  }
  return chosen;
}
