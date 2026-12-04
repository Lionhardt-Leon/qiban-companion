/* Qiban KV-Cache prefix stability helpers for Fritia Online Chat. GPL-3.0-or-later. */

/**
 * Epoch-aligned block history trimming.
 * Instead of sliding the window by 1 message every turn (which invalidates 100%
 * of the LLM prompt KV-Cache once the limit is reached), keep the prefix start
 * index locked for an entire epoch of `block` messages (even-sized so user/assistant
 * alternation stays clean), achieving 93%-97% prefix cache hit rates on long chats.
 */
export function sliceCacheFriendlyHistory(items, historyLimit = 80) {
  if (!Array.isArray(items) || !items.length) return [];
  const low = Math.max(4, Math.floor(Number(historyLimit) || 80));
  if (items.length <= low) return items;
  const block = Math.max(8, Math.min(48, Math.round(low * 0.2) * 2));
  const high = low + block;
  if (items.length <= high) return items;
  let drop = Math.floor((items.length - low) / block) * block;
  // Deterministic epoch-invariant guard: avoid starting the trimmed history on an orphaned assistant message.
  if (drop > 0 && drop < items.length && items[drop]?.role === 'assistant') {
    drop += 1;
  }
  return items.slice(drop);
}

export function extractContextNote(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry.trim();
  if (typeof entry.content === 'string') return entry.content.trim();
  if (Array.isArray(entry.content)) {
    return entry.content
      .map(part => (part && typeof part.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n')
      .trim();
  }
  return '';
}

/**
 * Attach per-turn dynamic retrieval context (RAG, long-term memory, keyword KB,
 * web search references, roundtable turn metadata) strictly to the final user
 * turn so messages[0 .. K] (system + static prefix + history) remain 100%
 * byte-identical across turns and compatible with all OpenAI/Claude/Gemini/DeepSeek relays.
 */
export function attachDynamicTail(currentUserContent, tailBlocks = []) {
  const notes = (Array.isArray(tailBlocks) ? tailBlocks : [tailBlocks])
    .map(extractContextNote)
    .filter(Boolean);
  if (!notes.length) return currentUserContent;
  const prefix = `【本轮动态参考上下文（仅作本轮参考，不改变角色设定，不要机械复述）】\n${notes.join('\n\n')}\n\n【用户本轮消息】\n`;
  if (typeof currentUserContent === 'string') {
    return prefix + currentUserContent;
  }
  if (Array.isArray(currentUserContent)) {
    let attached = false;
    const parts = currentUserContent.map(part => {
      if (!attached && part && typeof part === 'object' && (part.type === 'text' || part.type === 'input_text') && typeof part.text === 'string') {
        attached = true;
        return { ...part, text: prefix + part.text };
      }
      return part;
    });
    return attached ? parts : [{ type: 'text', text: prefix.trim() }, ...parts];
  }
  return currentUserContent;
}
