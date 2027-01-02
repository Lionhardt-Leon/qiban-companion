/* Wave 4C Folder KB File Reader, Markdown Editor & Wave 3 Direct Streaming Audiobook UI (zero fetch/storage). */

import { escapeHtml } from './markdown.js';
import { readKbFileRange, writeKbFile } from './assistant_kb_client.js';
import { filterTextForStreamingTts } from './tts_stream_filter.js';
import { interruptStreamingTts, speakMessageStreamingOrFallback } from './tts_stream_service.js';
import { stopSpeechPreservingSession } from './kb_audiobook_waiter.js';
import { attachStreamingTtsHooks, ensureStreamingNativeVoices, markNativeTurnActive, resolveOfflineStreamingVoice } from './tts_stream_voice.js';

const PAGE_LIMIT = 8000;
const SENTENCE_RE = /[^。！？!?；;…\n]+[。！？!?；;…]*/g;
const CLAUSE_RE = /[^，,、：:\n]+[，,、：:]*/g;
const AUDIO_HINTS = Object.freeze({ fallback: '正在朗读本章…', finished: '本章朗读完成', stopped: '已停止朗读' });

let audioSeq = 0;
let activeAudio = null;

function cleanMarkdownForSpeech(raw = '') {
  return filterTextForStreamingTts(String(raw || ''), { isAssistant: true })
    .replace(/\r\n?/g, '\n')
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+)/gm, '')
    .replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function splitChapterTextForTts(text, maxChunkChars = 240) {
  const limit = Math.max(40, Math.min(800, Number(maxChunkChars) || 240));
  const cleaned = cleanMarkdownForSpeech(text);
  if (!cleaned) return [];
  const chunks = [];
  let buf = '';
  const flush = () => {
    if (!buf) return;
    chunks.push(buf);
    buf = '';
  };
  const pushPiece = (piece, sep) => {
    const t = piece.trim();
    if (!t) return;
    if (t.length > limit) {
      flush();
      for (let i = 0; i < t.length; i += limit) {
        const seg = t.slice(i, i + limit).trim();
        if (seg) chunks.push(seg);
      }
      return;
    }
    const next = buf ? `${buf}${sep}${t}` : t;
    if (next.length > limit) flush();
    buf = buf ? `${buf}${sep}${t}` : t;
  };

  for (const rawPara of cleaned.split(/\n+/)) {
    const para = rawPara.trim();
    if (!para) continue;
    if (para.length <= limit) {
      pushPiece(para, '\n');
      continue;
    }
    flush();
    for (const rawSent of (para.match(SENTENCE_RE) || [para])) {
      const sent = rawSent.trim();
      if (!sent) continue;
      if (sent.length <= limit) pushPiece(sent, '');
      else {
        flush();
        for (const cl of (sent.match(CLAUSE_RE) || [sent])) pushPiece(cl, '');
        flush();
      }
    }
    flush();
  }
  flush();
  return chunks;
}

export async function stopKbChapterAudio(api = globalThis.window?.QibanNative, deps = {}) {
  const interruptTts = deps.interruptStreamingTts || interruptStreamingTts;
  const keepSession = deps.keepAudiobookSession === true;
  const prev = activeAudio;
  const targetApi = prev?.api || api;
  if (prev) {
    prev.cancelled = true;
    activeAudio = null;
    prev.onState?.({ playing: false, status: 'stopped', chunkIndex: 0, totalChunks: 0 });
  }
  const reason = keepSession ? 'audiobook_pause' : 'user_barge_in';
  const bargeIn = await Promise.resolve(interruptTts(reason, targetApi)).catch(() => ({ ok: false }));
  await stopSpeechPreservingSession(targetApi, keepSession);
  return { ok: true, stopped: true, bargeIn };
}

export async function startKbChapterAudio({
  text, title = '', conversation = null, character = null,
  api = globalThis.window?.QibanNative, onState, deps = {}
} = {}) {
  if (activeAudio) await stopKbChapterAudio(api, deps);
  const chunks = splitChapterTextForTts(text);
  if (!chunks.length) {
    onState?.({ playing: false, status: 'empty', chunkIndex: 0, totalChunks: 0, title });
    return { ok: false, empty: true };
  }
  const hooks = {
    attachStreamingTtsHooks, ensureStreamingNativeVoices,
    resolveOfflineStreamingVoice, markNativeTurnActive,
    speakMessageStreamingOrFallback, ...deps
  };
  const session = { id: ++audioSeq, turnId: `kb_audio_${Date.now()}_${audioSeq}`, cancelled: false, api, onState };
  const aborted = () => session.cancelled || activeAudio !== session;
  activeAudio = session;
  onState?.({ playing: true, status: 'starting', chunkIndex: 0, totalChunks: chunks.length, title });

  const nativeVoices = await hooks.ensureStreamingNativeVoices(api);
  if (aborted()) return { ok: false, cancelled: true };
  const gate = hooks.resolveOfflineStreamingVoice({ character, conversation, automatic: false, nativeVoices, api });

  if (gate?.eligible && typeof api?.streamStart === 'function') {
    hooks.attachStreamingTtsHooks(api);
    const startRes = await api.streamStart({
      turnId: session.turnId, speakerId: gate.speakerId, priority: 'userReply',
      language: gate.language, bluetoothOnly: gate.bluetoothOnly, interruptExisting: true
    });
    if (aborted()) return { ok: false, cancelled: true };
    if (startRes?.ok) {
      hooks.markNativeTurnActive(session.turnId);
      for (let i = 0; i < chunks.length; i++) {
        if (aborted()) return { ok: false, cancelled: true };
        onState?.({ playing: true, status: 'streaming', chunkIndex: i + 1, totalChunks: chunks.length, title });
        await api.streamAppend(session.turnId, chunks[i]);
        if (aborted()) return { ok: false, cancelled: true };
      }
      await api.streamFinish(session.turnId);
      if (activeAudio === session) activeAudio = null;
      onState?.({ playing: false, status: 'finished', chunkIndex: chunks.length, totalChunks: chunks.length, title });
      return { ok: true, streaming: true, turnId: session.turnId, chunks: chunks.length };
    }
  }

  if (aborted()) return { ok: false, cancelled: true };
  onState?.({ playing: true, status: 'fallback', chunkIndex: 1, totalChunks: chunks.length, title });
  const fullText = chunks.join('\n');
  const fallbackRes = await hooks.speakMessageStreamingOrFallback({
    msg: { id: session.turnId, text: fullText }, conv: conversation, character, cleanedText: fullText, api
  });
  if (activeAudio === session) activeAudio = null;
  const explicitFail = !fallbackRes || fallbackRes.ok === false || fallbackRes.failed === true || Boolean(fallbackRes.error || fallbackRes.unavailable || fallbackRes.skipped || fallbackRes.empty);
  const ok = !explicitFail && Boolean(fallbackRes.ok === true || fallbackRes.started === true);
  onState?.({ playing: false, status: ok ? 'finished' : 'unavailable', chunkIndex: chunks.length, totalChunks: chunks.length, title });
  if (ok && fallbackRes.streaming && fallbackRes.turnId) return { ok: true, streaming: true, fallback: true, turnId: fallbackRes.turnId, result: fallbackRes };
  return { ok, fallback: true, turnId: session.turnId, started: Boolean(fallbackRes?.started), empty: Boolean(fallbackRes?.empty), unavailable: Boolean(fallbackRes?.unavailable), skipped: Boolean(fallbackRes?.skipped), error: fallbackRes?.error || '', result: fallbackRes };
}

export function openKbFilePreview(modal, {
  folder, entry, conversation = null, character = null, onSaved, onBack, showToast, deps = {}
} = {}) {
  if (!modal || !folder || !entry) return;
  const readRange = deps.readKbFileRange || readKbFileRange;
  const writeFile = deps.writeKbFile || writeKbFile;
  const api = deps.api !== undefined ? deps.api : globalThis.window?.QibanNative;
  const path = String(entry.path || '');
  const title = String(entry.title || entry.name || path || '文档预览');
  const isOriginal = path.startsWith('原著分章/') || entry.group === 'chapters';
  const isEditable = !isOriginal && (path.startsWith('索引/') || path.startsWith('档案/')) && /\.md$/i.test(path);
  const st = {
    content: '', totalChars: Number(entry.charCount) || 0, nextOffset: 0, hasMore: false,
    loading: true, loadingMore: false, saving: false, editing: false, draft: '',
    error: '', audioPlaying: false, audioHint: '', closed: false
  };

  const render = () => {
    if (st.closed) return;
    const roleTag = isOriginal ? '只读原文' : (isEditable ? '可编辑档案' : '只读文件');
    const remain = Math.max(0, st.totalChars - st.content.length);
    const bodyHtml = st.loading
      ? '<div class="kb-empty">正在读取内容…</div>'
      : (st.editing
        ? `<textarea id="kb-preview-editor" class="kb-editor" rows="16">${escapeHtml(st.draft)}</textarea><div class="kb-edit-actions"><button type="button" class="btn btn-primary" data-kb-edit-save ${st.saving ? 'disabled' : ''}>${st.saving ? '保存中…' : '保存修改'}</button><button type="button" class="btn" data-kb-edit-cancel ${st.saving ? 'disabled' : ''}>取消</button></div>`
        : `<pre class="kb-reader-text">${escapeHtml(st.content || '（空文件）')}</pre>${st.hasMore ? `<button type="button" class="btn kb-load-more-btn" data-kb-load-more ${st.loadingMore ? 'disabled' : ''}>${st.loadingMore ? '加载中…' : `加载后续内容（剩余约 ${remain} 字）`}</button>` : ''}`);
    modal.innerHTML = `<div class="sheet-panel kb-sheet kb-preview-sheet" role="dialog" aria-label="${escapeHtml(title)}">
      <div class="sheet-head">
        <div class="kb-head-title"><strong>${escapeHtml(title)}</strong><span class="kb-badge">${escapeHtml(roleTag)} · ${escapeHtml(path)}</span></div>
        <div class="kb-head-actions">
          <button type="button" class="btn kb-mini-btn" data-kb-preview-back>返回目录</button>
          <button type="button" class="btn kb-mini-btn kb-audio-btn ${st.audioPlaying ? 'is-playing' : ''}" data-kb-audio-toggle ${st.loading ? 'disabled' : ''}>${st.audioPlaying ? '停止朗读' : '流式朗读本章'}</button>
          ${isEditable && !st.editing ? `<button type="button" class="btn kb-mini-btn" data-kb-edit-open ${st.loading ? 'disabled' : ''}>编辑</button>` : ''}
          <button type="button" class="btn kb-mini-btn" data-kb-preview-close>关闭</button>
        </div>
      </div>
      <div class="sheet-body kb-body">
        <div class="kb-preview-meta"><span class="kb-meta-text">已加载 ${st.content.length} / ${Math.max(st.totalChars, st.content.length)} 字</span>${st.audioHint ? `<span class="kb-audio-hint">${escapeHtml(st.audioHint)}</span>` : ''}</div>
        ${st.error ? `<div class="kb-status-banner is-error">${escapeHtml(st.error)}</div>` : ''}${bodyHtml}
      </div></div>`;
    const editorEl = modal.querySelector('#kb-preview-editor');
    if (editorEl) editorEl.oninput = e => { st.draft = e.target.value; };
  };

  const loadRange = async (offset, append) => {
    st[append ? 'loadingMore' : 'loading'] = true;
    st.error = '';
    render();
    try {
      const res = await readRange({ folderId: folder.folderId, path, chapterIndex: entry.chapterIndex, offset, limit: PAGE_LIMIT });
      if (!res?.ok) st.error = res?.error || '读取文档失败';
      else {
        const piece = String(res.content || '');
        const nextContent = append ? `${st.content}${piece}` : piece;
        Object.assign(st, {
          content: nextContent,
          totalChars: Number(res.totalChars) || nextContent.length,
          hasMore: Boolean(res.hasMore),
          nextOffset: Number(res.nextOffset) || nextContent.length
        });
      }
    } catch (err) {
      st.error = String(err?.message || err || '读取文档异常');
    } finally {
      Object.assign(st, { loading: false, loadingMore: false });
      render();
    }
  };

  const toggleAudio = async () => {
    if (st.audioPlaying) {
      await stopKbChapterAudio(api, deps);
      Object.assign(st, { audioPlaying: false, audioHint: AUDIO_HINTS.stopped });
      return render();
    }
    const res = await startKbChapterAudio({
      text: st.editing ? st.draft : st.content, title, conversation, character, api, deps,
      onState: ev => {
        st.audioPlaying = Boolean(ev?.playing);
        st.audioHint = ev?.status === 'streaming' ? `流式朗读中 ${ev.chunkIndex}/${ev.totalChunks}` : (AUDIO_HINTS[ev?.status] || st.audioHint);
        render();
      }
    });
    if (!res?.ok && !res?.cancelled) showToast?.(res?.empty ? '当前文档无可朗读文本' : (res?.error || '暂无可用语音：请先导入离线 .qvoice 语音包或配置云端 TTS'));
  };

  const saveDraft = async () => {
    const nextText = modal.querySelector('#kb-preview-editor')?.value ?? st.draft;
    Object.assign(st, { saving: true, error: '' });
    render();
    try {
      const res = await writeFile({ folderId: folder.folderId, path, content: nextText });
      if (!res?.ok) {
        st.error = res?.error || '保存失败';
        showToast?.(st.error);
      } else {
        Object.assign(st, { content: nextText, draft: nextText, totalChars: Number(res.charCount) || nextText.length, hasMore: false, editing: false });
        showToast?.('已保存修改');
        onSaved?.(res);
      }
    } catch (err) {
      st.error = String(err?.message || err || '保存异常');
      showToast?.(st.error);
    } finally {
      st.saving = false;
      render();
    }
  };

  const leave = goBack => {
    st.closed = true;
    void stopKbChapterAudio(api, deps);
    if (goBack && typeof onBack === 'function') onBack();
    else modal.hidden = true;
  };

  modal.onclick = async e => {
    if (e.target === modal || e.target.closest?.('[data-kb-preview-close]')) return leave(false);
    if (e.target.closest?.('[data-kb-preview-back]')) return leave(true);
    if (e.target.closest?.('[data-kb-load-more]') && !st.loadingMore && st.hasMore) return loadRange(st.nextOffset, true);
    if (e.target.closest?.('[data-kb-audio-toggle]')) return toggleAudio();
    if (e.target.closest?.('[data-kb-edit-open]') && isEditable) {
      while (st.hasMore && !st.closed && !st.error) await loadRange(st.nextOffset, true);
      Object.assign(st, { draft: st.content, editing: true });
      return render();
    }
    if (e.target.closest?.('[data-kb-edit-cancel]')) {
      st.editing = false;
      return render();
    }
    if (e.target.closest?.('[data-kb-edit-save]') && isEditable && !st.saving) return saveDraft();
  };

  modal.hidden = false;
  void loadRange(0, false);
}
