/* Zero-DOM service for Smart Structured KB & Long-Term Memory (reuses adapter/kb-memory-core.js). */

import {
  KB_CATEGORIES,
  KB_STORAGE_KEY,
  MEM_CATEGORIES,
  MEM_STORAGE_KEY,
  buildAiExtractMemoryPrompt,
  buildAiOrganizePrompt,
  buildStructuredPromptBlock,
  categoryMeta,
  extractTextsFromZipBuffer,
  loadStructuredItems,
  mergeOrganizedItems,
  normalizeItem,
  organizeTextLocally,
  parseAiOrganizedItems,
  saveStructuredItems,
  splitTextChunks
} from '../adapter/kb-memory-core.js';
import { upsertUnifiedMemoryItems } from '../adapter/kv-cache.js';
import { requestLlmCompletion } from './llm_request.js';
import { getSettings } from './settings.js';
import { loadAppStore, saveAppStore } from './storage.js';
import { isParallelThread, personaIdOf, recordMemoryTombstone } from './soul_store.js';

export {
  KB_CATEGORIES,
  KB_STORAGE_KEY,
  MEM_CATEGORIES,
  MEM_STORAGE_KEY,
  buildStructuredPromptBlock,
  categoryMeta,
  loadStructuredItems,
  saveStructuredItems
};

const LEGACY_GRAPH_MEM_KEY = 'fritia_long_term_memory';

export const isLockedMemory = item => Boolean(item && (item.source === 'manual' || item.source === 'user-edit'));

export function persistStructuredItems(items, kind = 'kb', storage = globalThis.localStorage) {
  const saved = saveStructuredItems(items, kind, storage);
  if (kind === 'memory' && storage === globalThis.localStorage) void upsertUnifiedMemoryItems(saved);
  return saved;
}

export function listStructuredItems(kind = 'kb', { character = null, scopeFilter = 'current', category = 'all', query = '', storage = globalThis.localStorage } = {}) {
  const all = loadStructuredItems(kind, storage);
  const q = String(query || '').trim().toLowerCase();
  return all.filter(item => {
    if (category && category !== 'all' && item.category !== category) return false;
    if (scopeFilter === 'current' && character) {
      if (item.scope !== 'global' && item.scope !== character.id && item.scope !== character.qibanId) return false;
    }
    if (q) {
      const hay = `${item.title} ${item.content} ${(item.keywords || []).join(' ')} ${item.promptMapping}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => b.weight - a.weight || b.updatedAt - a.updatedAt);
}

export function upsertStructuredItem(kind = 'kb', raw = {}, storage = globalThis.localStorage, { byUser = false } = {}) {
  const existing = loadStructuredItems(kind, storage);
  const prev = raw?.id ? existing.find(x => x.id === raw.id) : null;
  const merged = prev ? { ...prev, ...raw } : { ...raw };
  if (byUser) merged.source = 'user-edit';
  const norm = normalizeItem(merged, kind);
  if (!norm) throw new Error('条目正文不能为空。');
  const next = prev ? existing.map(x => (x.id === norm.id ? { ...norm, createdAt: x.createdAt, updatedAt: Date.now() } : x)) : [norm, ...existing];
  return persistStructuredItems(next, kind, storage);
}

export function toggleStructuredItem(kind = 'kb', id = '', storage = globalThis.localStorage) {
  const next = loadStructuredItems(kind, storage).map(x => (x.id === id ? { ...x, enabled: !x.enabled, updatedAt: Date.now() } : x));
  return persistStructuredItems(next, kind, storage);
}

export function deleteStructuredItem(kind = 'kb', id = '', storage = globalThis.localStorage, { byUser = false, character = null } = {}) {
  const existing = loadStructuredItems(kind, storage);
  const target = existing.find(x => x.id === id);
  const next = existing.filter(x => x.id !== id);
  const saved = persistStructuredItems(next, kind, storage);
  if (kind === 'memory' && byUser && target) {
    const pid = target.scope && target.scope !== 'global' && target.scope !== 'all' ? target.scope : (personaIdOf(character) || 'global');
    recordMemoryTombstone(pid, target, storage);
  }
  return saved;
}

export async function readImportFileDocs(files = []) {
  const groups = await Promise.all(Array.from(files || []).map(async file => {
    if (/\.zip$/i.test(file.name || '')) return extractTextsFromZipBuffer(await file.arrayBuffer());
    const text = await file.text();
    return text.trim() ? [{ name: file.name || 'import.txt', text }] : [];
  }));
  return groups.flat();
}

export async function importStructuredDocs({
  docs = [], kind = 'kb', scope = 'global', characterName = '', useAi = false,
  settings = null, onProgress = null, fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  if (!Array.isArray(docs) || !docs.length) throw new Error('所选文件中没有可解析的文本（支持 .txt / .md / .json / .zip）。');
  if (!useAi) {
    const collected = [];
    for (const doc of docs) collected.push(...organizeTextLocally(doc.text, { kind, fileName: doc.name, characterName, scope, source: 'local-import' }));
    const merged = mergeOrganizedItems(loadStructuredItems(kind, storage), collected, kind);
    persistStructuredItems(merged.items, kind, storage);
    return { ...merged, docCount: docs.length, aiSucceeded: 0, fallbackCount: 0, lastError: '' };
  }

  const tasks = [];
  for (const doc of docs) for (const chunk of splitTextChunks(doc.text, 6000)) tasks.push({ name: doc.name, text: chunk });
  const maxBatches = Math.min(tasks.length, 24);
  const activeSettings = settings || getSettings(storage);
  const collected = [];
  let done = 0, cursor = 0, aiSucceeded = 0, fallbackCount = 0, lastError = '';

  const worker = async () => {
    while (cursor < maxBatches) {
      const task = tasks[cursor++];
      onProgress?.(`AI 正在整理「${task.name}」（${done}/${maxBatches}）…`);
      let parsed = [];
      try {
        const prompt = buildAiOrganizePrompt({ kind, fileName: task.name, characterName, chunkText: task.text });
        const raw = await requestLlmCompletion({ settings: activeSettings, messages: prompt, reasoningEffort: 'disabled', body: { temperature: 0.2, max_tokens: 2400, stream: false }, fetchImpl });
        parsed = parseAiOrganizedItems(raw, { kind, scope, source: 'ai-import' });
        if (parsed.length) aiSucceeded++; else lastError = '模型未返回标准 JSON 条目';
      } catch (err) {
        lastError = err?.message || String(err);
      }
      if (!parsed.length) {
        parsed = organizeTextLocally(task.text, { kind, fileName: task.name, characterName, scope, source: 'local-fallback' });
        fallbackCount++;
      }
      collected.push(...parsed);
      done++;
      onProgress?.(`AI 正在整理（${done}/${maxBatches}）…`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(2, maxBatches) }, worker));

  const merged = mergeOrganizedItems(loadStructuredItems(kind, storage), collected, kind);
  persistStructuredItems(merged.items, kind, storage);
  return { ...merged, docCount: docs.length, aiSucceeded, fallbackCount, lastError };
}

export async function extractChatMemoryWithAi({
  character, messages = [], userName = '你', settings = null, conversation = null, fetchImpl = globalThis.fetch, storage = globalThis.localStorage
} = {}) {
  if (conversation?.mode === 'assistant') throw new Error('办公模式不提炼伴侣长期记忆。');
  const valid = (messages || []).filter(m => m && ['user', 'assistant'].includes(m.role) && m.text);
  if (!character || !valid.length) throw new Error('当前对话暂无可提炼的聊天记录。');
  const prompt = buildAiExtractMemoryPrompt({ characterName: character.name || '角色', userName, messages: valid });
  const raw = await requestLlmCompletion({
    settings: settings || getSettings(storage),
    messages: prompt,
    reasoningEffort: 'disabled',
    body: { temperature: 0.2, max_tokens: 1800, stream: false, __qibanDepth0: false },
    fetchImpl
  });
  const scope = character.qibanId || character.id || 'global';
  const parsed = parseAiOrganizedItems(raw, { kind: 'memory', scope, source: 'ai-chat' });
  if (isParallelThread(conversation)) {
    const prevNotes = Array.isArray(conversation.qibanThreadNotes) ? conversation.qibanThreadNotes : [];
    const seen = new Set(prevNotes);
    const addedNotes = [];
    for (const item of parsed) {
      const line = (item.title && !item.content.startsWith(item.title) ? `${item.title}：${item.content}` : item.content).trim().slice(0, 160);
      if (line && !seen.has(line)) { seen.add(line); addedNotes.push(line); }
    }
    const threadNotes = [...prevNotes, ...addedNotes].slice(-12);
    if (!Object.isFrozen(conversation)) conversation.qibanThreadNotes = threadNotes;
    const store = loadAppStore(storage);
    if (conversation.id && (store.conversations || []).some(c => c.id === conversation.id)) {
      saveAppStore({ ...store, conversations: store.conversations.map(c => (c.id === conversation.id ? { ...c, qibanThreadNotes: threadNotes } : c)) }, storage);
    }
    return { items: [], added: addedNotes.length, updated: 0, isolated: true, threadNotes };
  }
  if (!parsed.length) return { items: loadStructuredItems('memory', storage), added: 0, updated: 0 };
  const stamped = conversation?.id ? parsed.map(x => ({ ...x, originConvId: conversation.id })) : parsed;
  const merged = mergeOrganizedItems(loadStructuredItems('memory', storage), stamped, 'memory');
  persistStructuredItems(merged.items, 'memory', storage);
  return merged;
}

/* One-time manual migration import from legacy graph memory key into structured memory (read-only; never auto-injected). */
export function migrateLegacyGraphMemories({ character = null, storage = globalThis.localStorage } = {}) {
  const raw = JSON.parse(storage?.getItem?.(LEGACY_GRAPH_MEM_KEY) || 'null');
  const list = Array.isArray(raw?.memories) ? raw.memories : [];
  if (!list.length) return { added: 0, updated: 0, totalLegacy: 0 };
  const fallbackScope = character?.qibanId || character?.id || 'global';
  const resolveScope = m => {
    const s = String(m?.scope || '').trim();
    if (s === 'public' || s === 'global') return 'global';
    if (s.startsWith('private:')) return s.slice('private:'.length) || fallbackScope;
    if (m?.characterId) return String(m.characterId);
    return fallbackScope;
  };
  const incoming = list.map(m => ({
    title: String(m?.text || '').trim().slice(0, 20) || '旧版记忆',
    category: 'experience',
    content: String(m?.text || '').trim(),
    keywords: Array.isArray(m?.keywords) ? m.keywords : [],
    weight: 65,
    activation: 'keyword',
    scope: resolveScope(m),
    source: 'migrated'
  })).filter(m => m.content);
  const merged = mergeOrganizedItems(loadStructuredItems('memory', storage), incoming, 'memory');
  persistStructuredItems(merged.items, 'memory', storage);
  return { added: merged.added, updated: merged.updated, totalLegacy: list.length };
}
