/* Static system prompt builder & multimodal user content formatter (KV-Cache prefix safe). */

import { buildStructuredPromptBlock } from '../adapter/kb-memory-core.js';
import { getMediaDataUrl, isMediaRef } from './media_store.js';
import { buildCharacterStickerPrompt } from './sticker_service.js';
import { getGalSystemContext } from './gal_service.js';
import { isSoulConversation, loadSoulPrefs } from './soul_store.js';
import { buildStateProtocol, isStateCardEnabled } from './state_card.js';
import { getEpochPromptText } from './memory_epoch.js';
import { RECALL_RULE } from './memory_recall.js';
import { buildRpgSystemPrompt } from './rpg_prompt.js';
import { getCompanionGlobalPrompt, getSettings } from './settings.js';
import {
  ASSISTANT_CORE_STATIC_PROTOCOL,
  RICH_TOOLS_STATIC_PROTOCOL,
  shouldEnableAssistantCoreTools,
  shouldEnableRichTools
} from './tool_fanout_orchestrator.js';
import { resolveAssistantSystemPrompt } from './assistant_office_prompt.js';
import { getFrozenAssistantMemoryPrompt } from './assistant_memory_client.js';
import { getFrozenAssistantKbPrompt } from './assistant_kb_client.js';

const ASSISTANT_TAG_RULE = '【轻量现实助手能力】仅当用户明确要求设提醒、记日程或记录作息/饮水/运动/情绪打卡时，在回复末尾附简洁隐藏标签：[act:remind|事项|YYYY-MM-DD HH:mm]、[act:event|事项|YYYY-MM-DD HH:mm|分钟] 或 [act:log|分类|简短记录]；否则不要输出任何 [act:...] 标签。';

const replaceMacros = (text, charName, userName) =>
  String(text || '').replace(/\{\{\s*(char|user)\s*\}\}/gi, (_, k) => (k.toLowerCase() === 'char' ? charName : userName));

async function resolveAttUrl(att) {
  if (!att) return '';
  return isMediaRef(att.dataRef) ? await getMediaDataUrl(att.dataRef) : (att.dataUrl || att.url || '');
}

export async function formatUserContentForModel(text = '', attachments = [], { includeImages = true } = {}) {
  const parts = [], textBlocks = [];
  if (String(text || '').trim()) textBlocks.push(String(text));
  for (const att of attachments || []) {
    if (!att || att.source === 'tts-reply') continue;
    if (att.type === 'image') {
      if (includeImages) {
        const url = await resolveAttUrl(att);
        if (url) parts.push({ type: 'image_url', image_url: { url } });
      } else {
        textBlocks.push(`[历史图片：${att.name || '图片'}]`);
      }
    } else if (typeof att.textContent === 'string' && att.textContent.trim()) {
      textBlocks.push(`[附件：${att.name || '文档'}]\n\`\`\`\n${att.textContent.slice(0, 120_000)}\n\`\`\``);
    } else if (att.name) {
      textBlocks.push(`[附件：${att.name}]`);
    }
  }
  const combined = textBlocks.join('\n\n').trim() || (parts.length ? '请查看这张图片。' : '');
  return parts.length ? [{ type: 'text', text: combined }, ...parts] : combined;
}

export function buildSystemPrompt({
  character, conversation,
  kbBuilder = buildStructuredPromptBlock,
  stickerPromptBuilder = buildCharacterStickerPrompt,
  galContextBuilder = getGalSystemContext,
  stateProtocolBuilder = buildStateProtocol,
  soulPrefs = null,
  richToolsNative = null,
  storage = globalThis.localStorage
} = {}) {
  const richProto = shouldEnableRichTools({ conversation, storage, nativeAvailable: richToolsNative })
    ? RICH_TOOLS_STATIC_PROTOCOL
    : '';
  if (conversation?.mode === 'assistant') {
    const userName = globalThis.window?.QibanProfile?.userName || '你';
    const charName = character?.name || conversation?.title || '办公助手';
    const settings = getSettings(storage);
    const officeBase = replaceMacros(resolveAssistantSystemPrompt(settings), charName, userName);
    const charRoleRaw = String(character?.officePrompt || '').trim()
      || (character?.mode === 'assistant' ? String(character?.prompt || '').trim() : '');
    const charRoleBlock = charRoleRaw
      ? `【当前办公助手角色补充设定】\n${replaceMacros(charRoleRaw, charName, userName)}`
      : '';
    const coreMem = getFrozenAssistantMemoryPrompt(conversation?.id, storage);
    const mountedKb = getFrozenAssistantKbPrompt(conversation?.id, storage);
    const coreProto = shouldEnableAssistantCoreTools({ conversation, nativeAvailable: richToolsNative })
      ? ASSISTANT_CORE_STATIC_PROTOCOL
      : '';
    return [officeBase, charRoleBlock, coreMem, mountedKb, coreProto, richProto].filter(Boolean).join('\n\n');
  }
  if (conversation?.mode === 'rpg') return buildRpgSystemPrompt({ conversation, storage });
  const userName = globalThis.window?.QibanProfile?.userName || '你';
  const charName = character?.name || conversation?.title || '伙伴';
  const native = globalThis.window?.QibanNative;
  const usesNativePrompt = Boolean(native?.available && native?.characterPrompt);
  const webGlobal = !usesNativePrompt ? getCompanionGlobalPrompt(storage).trim() : '';
  const globalHead = webGlobal ? `【全局系统规则】\n${replaceMacros(webGlobal, charName, userName)}` : '';
  const base = usesNativePrompt
    ? native.characterPrompt(character)
    : (character?.prompt || `你是${charName}，请用自然细腻的口吻与用户交流。`);
  const scenario = character?.scenario?.trim()
    ? `【对话背景与开场引子】\n${replaceMacros(character.scenario.trim(), charName, userName)}\n（请沿着上述情景自然展开对话，不要机械复述设定。）`
    : '';
  const examples = character?.examples?.trim()
    ? `【示例对话】\n${replaceMacros(character.examples.trim(), charName, userName)}`
    : '';
  const galCtx = usesNativePrompt
    ? ''
    : (galContextBuilder ? galContextBuilder(character, { isAssistant: false, conversationId: conversation?.id || '' }) : '');
  const stickerCtx = stickerPromptBuilder ? stickerPromptBuilder(character, { isAssistant: false }) : '';
  const isSoul = isSoulConversation(conversation);
  const prefs = isSoul ? (soulPrefs || loadSoulPrefs(storage)) : null;
  const epochText = isSoul ? getEpochPromptText(conversation) : '';
  const kbStatic = kbBuilder
    ? kbBuilder({ character, mode: 'static', ...(isSoul ? { memItems: [] } : {}), storage })
    : '';
  const stateProto = prefs && isStateCardEnabled(conversation, prefs) && stateProtocolBuilder
    ? stateProtocolBuilder({ ...prefs, stateCard: true })
    : '';
  const recallRule = isSoul && prefs?.recallTool === true ? RECALL_RULE : '';
  return [
    native?.nativeMemory?.(character, 'private') || '',
    globalHead, base, galCtx, scenario, examples,
    kbStatic, epochText,
    stickerCtx, stateProto, recallRule, richProto, ASSISTANT_TAG_RULE
  ].map(s => String(s || '').trim()).filter(Boolean).join('\n\n');
}
