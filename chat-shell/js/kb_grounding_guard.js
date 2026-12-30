/* Pure zero-DOM Knowledge Base 0-call "false verification" grounding guard. */

import { getMountedKbFolder } from './assistant_kb_client.js';

export const KB_GROUNDING_WARNING_TEXT = '提示：本轮未实际调用知识库检索，以上内容可能基于记忆推断';
export const KB_GROUNDING_ACTION_LABEL = '强制检索核对';

const KB_CLAIM_PATTERNS = Object.freeze([
  /我(?:已|已经|刚|刚刚|刚才)?(?:检索|查证|查阅|核对|核查|核实|翻阅|调阅|精读)了/,
  /本轮(?:已|已经)?(?:检索|查证|查阅|核对|核实|调阅)/,
  /(?:已|已经|经|经过)(?:核对原文|核实原文|查阅原文|查证原文|逐章核准|逐章核对|逐章核查|逐条核实|原文核实|原文核对|核实无误|查证确认)/,
  /原文(?:明确)?(?:写明|写道|记载|明确指出|中写明|中明确)/,
  /(?:^|[\s，。；：、（）()【】\[\]「」"'`])已核实(?:$|[\s，。；：、（）()【】\[\]「」"'`])/,
  /"badge"\s*:\s*"[^"]*已核实[^"]*"/,
  /(?:已检索知识库|已调阅原著|已查原著|逐章核准)/
]);

export function isKbToolCallEntry(entry = null) {
  if (!entry || typeof entry !== 'object') return false;
  const toolName = String(entry.toolName || entry.name || entry.function?.name || '').trim().toLowerCase();
  return toolName.startsWith('qiban_kb_');
}

export function countKbToolCalls(toolCalls = []) {
  if (!Array.isArray(toolCalls) || !toolCalls.length) return 0;
  let count = 0;
  for (const tc of toolCalls) {
    if (isKbToolCallEntry(tc)) count++;
  }
  return count;
}

export function findUnverifiedKbClaim(text = '') {
  const src = String(text || '');
  if (!src.trim()) return '';
  for (const re of KB_CLAIM_PATTERNS) {
    const m = re.exec(src);
    if (m) return m[0];
  }
  return '';
}

export function evaluateKbGroundingGuard({
  conversation = null,
  mountedKb = undefined,
  toolCalls = [],
  text = '',
  storage = globalThis.localStorage
} = {}) {
  if (conversation?.mode !== 'assistant') {
    return { triggered: false, reason: 'not-assistant', kbCallCount: 0, matchedPhrase: '', folderName: '', warningText: '' };
  }
  const kb = mountedKb !== undefined ? mountedKb : getMountedKbFolder(conversation?.id, storage);
  if (!kb || !kb.folderId) {
    return { triggered: false, reason: 'no-mounted-kb', kbCallCount: 0, matchedPhrase: '', folderName: '', warningText: '' };
  }
  const kbCallCount = countKbToolCalls(toolCalls);
  if (kbCallCount > 0) {
    return {
      triggered: false,
      reason: 'kb-called',
      kbCallCount,
      matchedPhrase: '',
      folderName: String(kb.name || kb.folderId),
      warningText: ''
    };
  }
  const matchedPhrase = findUnverifiedKbClaim(text);
  if (!matchedPhrase) {
    return {
      triggered: false,
      reason: 'no-claim',
      kbCallCount: 0,
      matchedPhrase: '',
      folderName: String(kb.name || kb.folderId),
      warningText: ''
    };
  }
  return {
    triggered: true,
    reason: 'unverified-kb-claim',
    kbCallCount: 0,
    matchedPhrase,
    folderName: String(kb.name || kb.folderId),
    warningText: KB_GROUNDING_WARNING_TEXT
  };
}

export function buildForceKbVerifyPrompt({ folderName = '' } = {}) {
  const scope = folderName ? `（知识库：《${folderName}》）` : '';
  return `请立即调用知识库检索工具（qiban_kb_search / qiban_kb_read_range）实际核对上一轮回复中的核心结论与数据${scope}，逐条给出原文出处章回与依据；原文未提及的内容请如实标注「原文未提及」。`;
}
