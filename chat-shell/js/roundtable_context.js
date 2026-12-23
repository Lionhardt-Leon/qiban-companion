/* Zero-DOM Roundtable context builder & pooled LLM executor: strict group memory isolation & KV-Cache prefix stability. */

import {
  buildCoordinationDirective, buildGroupChannelPool, buildSettingsForChannel,
  isFailoverError, loadGroupPoolConfig, markChannelRateLimited, markChannelSuccess,
  selectChannelForSpeaker, trackChannelEnd, trackChannelStart
} from '../adapter/roundtable-pool.js';
import { attachDynamicTail, searchUnifiedMemory, sliceCacheFriendlyHistory } from '../adapter/kv-cache.js';
import { buildStructuredPromptBlock, loadStructuredItems } from '../adapter/kb-memory-core.js';
import { requestLlmCompletion } from './llm_request.js';
import { formatUserContentForModel } from './chat_engine.js';
import { PLAYER_ID, stripLifeLogsSection } from './roundtable_parser.js';
import { resolveReplyLengthConfig } from './composer_guardrails.js';

const JSON_CONTRACT = [
  '【群聊圆桌输出协议】请仅输出一个合法 JSON 对象（不要输出额外说明）：',
  '{"text":"你的自然口语回复（不加角色名前缀）","targetId":"player 或 all 或其他成员id","intent":"answer|react|tease|ask|shift_topic|handoff_to_player","emotion":"neutral|happy|shy|jealous|teasing|serious","wantsFollowUp":false,"suggestedFollowUpTargetId":""}'
].join('\n');

export const getGroupPlayerName = () => globalThis.window?.QibanProfile?.userName || '分析员';

export function formatGroupMemoryScope(convOrId = '') {
  const raw = typeof convOrId === 'string' ? convOrId : String(convOrId?.id || convOrId?.unique_id || '');
  const clean = raw.trim();
  if (!clean) return 'global';
  return clean.startsWith('group:') ? clean : `group:${clean}`;
}

function buildGroupKbBlock({ groupScope, query = '', history = [], mode = 'static', kbBuilder = buildStructuredPromptBlock, storage = globalThis.localStorage }) {
  if (!kbBuilder) return '';
  const allowed = new Set(['global', groupScope]);
  const kbItems = loadStructuredItems('kb', storage).filter(x => allowed.has(x.scope || 'global'));
  const memItems = loadStructuredItems('memory', storage).filter(x => allowed.has(x.scope || 'global'));
  if (!kbItems.length && !memItems.length) return '';
  return kbBuilder({ character: { id: groupScope, qibanId: '' }, query, history, kbItems, memItems, storage, mode });
}

export function buildGroupSystemPrompt({ speaker, conversation, participants = [], groupScope, kbBuilder = buildStructuredPromptBlock, storage = globalThis.localStorage }) {
  const userName = getGroupPlayerName();
  const native = globalThis.window?.QibanNative;
  const persona = native?.available && native?.characterPrompt
    ? native.characterPrompt(speaker)
    : [
      speaker?.prompt || `你是${speaker?.name || '成员'}，请自然真诚地参与群聊。`,
      speaker?.scenario ? `【背景】\n${speaker.scenario}` : '',
      speaker?.examples ? `【示例】\n${speaker.examples}` : ''
    ].filter(Boolean).join('\n\n');
  const roster = participants.map(p => `${p.name}(id:${p.id})`).join('、');
  const staticKb = buildGroupKbBlock({ groupScope, mode: 'static', kbBuilder, storage });
  return [
    persona,
    `【当前群聊】群名：${conversation?.title || '圆桌群聊'}；在场成员：${roster}；用户：${userName}(id:${PLAYER_ID})。保持各自鲜明性格，回应简洁自然。`,
    staticKb,
    JSON_CONTRACT
  ].filter(Boolean).join('\n\n');
}

export async function buildGroupMessages({
  conversation, speaker, participants = [], history = [], event = {}, waveCompleted = [],
  callContext = null, historyLimit = 80, searchMemory = searchUnifiedMemory,
  kbBuilder = buildStructuredPromptBlock, storage = globalThis.localStorage
} = {}) {
  const userName = getGroupPlayerName();
  const groupScope = formatGroupMemoryScope(conversation);
  const system = buildGroupSystemPrompt({ speaker, conversation, participants, groupScope, kbBuilder, storage });
  const prior = (history || []).filter(m => m && m.id !== event.triggerMessageId && ['user', 'assistant'].includes(m.role) && m.status !== 'typing' && m.status !== 'error');
  const recent = [];
  for (const item of sliceCacheFriendlyHistory(prior, historyLimit)) {
    const label = item.role === 'user' ? (item.speakerName || userName) : (item.speakerName || '成员');
    const body = item.role === 'user'
      ? await formatUserContentForModel(item.text || '', item.attachments || [], { includeImages: false })
      : String(item.text || '').trim();
    const text = typeof body === 'string' ? body.trim() : '';
    if (text) recent.push({ role: item.role, content: item.role === 'assistant' && item.speakerId === speaker.id ? text : `${label}：${text}` });
  }

  const triggerText = String(event.triggerText || event.sourceText || '').trim();
  const isPlayerTurn = event.eventType === 'player' || event.eventType === 'mention';
  const rawUserPrompt = isPlayerTurn
    ? `${userName}：${triggerText || '（发送了附件）'}`
    : (event.eventType === 'idle'
      ? '（群内暂时安静，请自然开启一个轻松话题或轻声呼唤用户）'
      : `（承接 ${event.targetName || '成员'} 刚刚说的话：「${triggerText.slice(0, 260)}」，请自然接话回应${event.forceHandoff ? '，并把话题交回给用户' : ''}）`);
  const baseUserContent = isPlayerTurn && (event.triggerAttachments || []).length
    ? await formatUserContentForModel(rawUserPrompt, event.triggerAttachments, { includeImages: true })
    : rawUserPrompt;

  // Strict scope isolation: ONLY query global + group:<id>; zero private memories and zero life_logs!
  const [rawUnified, dynamicKb] = await Promise.all([
    searchMemory && triggerText ? searchMemory({ query: triggerText, personaId: '', scope: groupScope, limit: 5 }) : '',
    Promise.resolve(buildGroupKbBlock({ groupScope, query: triggerText, history: prior, mode: 'dynamic', kbBuilder, storage }))
  ]);
  const unifiedGroupMem = stripLifeLogsSection(rawUnified);
  const hasVideoFrame = Boolean(isPlayerTurn && callContext?.inCall && callContext?.mode === 'video' && (event.triggerAttachments || []).some(a => a?.type === 'image'));
  const callNote = callContext?.inCall
    ? `【实时群组${callContext.mode === 'video' ? '视频' : '语音'}通话中】你能直接听见其他成员的发言，请用自然简短口语回应，不要写旁白或长段落。${hasVideoFrame ? '本轮附带了用户此刻的实时摄像头静态画面帧，请结合画面自然回应，不编造画面外内容。' : ''}`
    : '';
  const coordNote = buildCoordinationDirective({
    speaker, waveSpeakers: event.waveSpeakers || [], waveIndex: Number(event.waveIndex) || 0, alreadyRepliedInWave: waveCompleted
  });
  const lengthCfg = resolveReplyLengthConfig(conversation, { storage });
  const finalUser = attachDynamicTail(baseUserContent, [unifiedGroupMem, dynamicKb, callNote, coordNote, lengthCfg.tailInstruction]);
  return [{ role: 'system', content: system }, ...recent, { role: 'user', content: finalUser }];
}

export async function requestPooledCompletion({
  settings, provider, proApplied, messages, body, reasoningEffort, depth0Config,
  speakerId, speakerIndex, signal, onDelta, fetchImpl, storage
}) {
  const poolCfg = loadGroupPoolConfig(storage);
  const pool = proApplied ? [] : buildGroupChannelPool(settings, poolCfg);
  if (proApplied || pool.length <= 1) {
    let meta = { model: '', reasoning: '' };
    const text = await requestLlmCompletion({
      settings, provider, messages, body, reasoningEffort, depth0Config, signal, onDelta, fetchImpl,
      onCompletion: (msg, used) => { meta = { model: String(msg?.model || used?.model || ''), reasoning: String(msg?.reasoning_content || '') }; }
    });
    return { text, ...meta };
  }
  const excludedIds = new Set();
  const maxAttempts = Math.min(pool.length, 4);
  let lastError = null;
  for (let i = 0; i < maxAttempts; i++) {
    const ch = selectChannelForSpeaker({ pool, speakerId, speakerIndex, config: poolCfg, excludedIds });
    if (!ch) break;
    excludedIds.add(ch.id);
    const chSettings = buildSettingsForChannel(settings, ch);
    let meta = { model: ch.model || '', reasoning: '' };
    trackChannelStart(ch.id);
    try {
      const text = await requestLlmCompletion({
        settings: chSettings, messages, body: { ...body, model: ch.model || body.model },
        reasoningEffort, depth0Config, signal, onDelta, fetchImpl,
        onCompletion: (msg, used) => { meta = { model: String(msg?.model || used?.model || ch.model || ''), reasoning: String(msg?.reasoning_content || '') }; }
      });
      markChannelSuccess(ch.id);
      return { text, ...meta };
    } catch (err) {
      lastError = err;
      if (isFailoverError(err) && i + 1 < maxAttempts) {
        markChannelRateLimited(ch.id, Number(err?.status) === 429 ? 30000 : 15000);
        continue;
      }
      throw err;
    } finally {
      trackChannelEnd(ch.id);
    }
  }
  throw lastError || new Error('所有并发通道均不可用');
}
