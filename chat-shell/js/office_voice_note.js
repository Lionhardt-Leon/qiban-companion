/* Zero-DOM Wave 5D-1 Office Voice Quick-Note wrapper reusing Web SpeechRecognition with QibanNative bridge fallback. */

export const VOICE_NOTE_ACTIONS = Object.freeze([
  Object.freeze({ id: 'todo', label: '转成待办提醒' }),
  Object.freeze({ id: 'doc', label: '整理成 Word/TXT 归档' })
]);

export const NATIVE_VOICE_NOTE_EVENT = 'qiban:office-voice-note';

export function getSpeechRecognitionCtor(win = globalThis.window) {
  if (!win) return null;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isNativeVoiceNoteBridgeAvailable(win = globalThis.window) {
  return Boolean(win?.QibanNative?.available && typeof win.QibanNative.call === 'function');
}

export function isVoiceNoteSupported(win = globalThis.window) {
  return typeof getSpeechRecognitionCtor(win) === 'function' || isNativeVoiceNoteBridgeAvailable(win);
}

export function buildVoiceNotePrompt(actionId = 'todo', rawTranscript = '') {
  const transcript = String(rawTranscript || '').trim();
  if (!transcript) return '';
  if (actionId === 'doc') {
    return [
      '请将下面这段语音速记口述稿整理为结构清晰的正式文档（补全标点、提炼标题与分点要点、保留全部关键事实与数字），',
      '并调用 `qiban_generate_document`（优先生成 `.docx` 或 `.txt`）使其自动归档到「办公文件目录」：',
      '',
      '【语音速记原文】',
      transcript
    ].join('\n');
  }
  return [
    '请从下面这段语音速记口述内容中提取所有待办事项、负责人与时间节点，',
    '逐条调用日程提醒工具（`qiban_task_create`）创建提醒并汇报已落盘清单：',
    '',
    '【语音速记原文】',
    transcript
  ].join('\n');
}

export function createVoiceNoteController({
  win = globalThis.window,
  lang = 'zh-CN',
  onInterim = null,
  onFinal = null,
  onError = null,
  onState = null
} = {}) {
  let activeRec = null;
  let nativeListener = null;
  let usingNative = false;
  let sessionId = 0;
  let listening = false;
  let finalBuf = '';
  let latestText = '';
  let lastFinalEmitted = '';

  const setListening = next => {
    listening = Boolean(next);
    onState?.({ listening, text: latestText });
  };

  const detachNativeListener = () => {
    if (nativeListener && typeof win?.removeEventListener === 'function') {
      try { win.removeEventListener(NATIVE_VOICE_NOTE_EVENT, nativeListener); } catch {}
    }
    nativeListener = null;
  };

  const stop = () => {
    sessionId++;
    if (activeRec) {
      const rec = activeRec;
      activeRec = null;
      try { rec.stop(); } catch {}
    }
    const wasNative = usingNative;
    usingNative = false;
    detachNativeListener();
    if (wasNative && isNativeVoiceNoteBridgeAvailable(win)) {
      void Promise.resolve(win.QibanNative.call('officeVoiceNoteStop', {})).catch(() => {});
    }
    if (listening) setListening(false);
    return latestText;
  };

  const startNativeBridge = () => {
    const mySession = ++sessionId;
    usingNative = true;
    finalBuf = '';
    latestText = '';
    lastFinalEmitted = '';

    const handleNativeEvent = ev => {
      if (mySession !== sessionId) return;
      const d = ev?.detail && typeof ev.detail === 'object' ? ev.detail : {};
      const type = String(d.type || '');
      if (type === 'partial') {
        latestText = String(d.text ?? '').trim();
        onInterim?.(latestText);
      } else if (type === 'final') {
        latestText = String(d.text ?? latestText).trim();
        finalBuf = latestText;
        onInterim?.(latestText);
        if (latestText && latestText !== lastFinalEmitted) {
          lastFinalEmitted = latestText;
          onFinal?.(latestText);
        }
      } else if (type === 'error') {
        usingNative = false;
        detachNativeListener();
        setListening(false);
        const code = String(d.code || '');
        const msg = String(d.error || '').trim();
        if (code !== 'no-speech' && code !== 'aborted') {
          onError?.(msg || (code ? `语音速记中断（${code}），请重试或检查麦克风权限。` : '语音速记中断，请重试。'));
        }
      } else if (type === 'end') {
        const finished = String(d.text || latestText).trim();
        if (finished) latestText = finished;
        usingNative = false;
        detachNativeListener();
        setListening(false);
        if (finished && finished !== lastFinalEmitted) {
          lastFinalEmitted = finished;
          onFinal?.(finished);
        }
      }
    };

    nativeListener = handleNativeEvent;
    if (typeof win?.addEventListener === 'function') {
      win.addEventListener(NATIVE_VOICE_NOTE_EVENT, handleNativeEvent);
    }
    setListening(true);

    Promise.resolve()
      .then(() => win.QibanNative.call('officeVoiceNoteStart', { lang }))
      .then(res => {
        if (mySession !== sessionId) return;
        if (!res || res.ok === false) {
          usingNative = false;
          detachNativeListener();
          setListening(false);
          const msg = res?.unsupported
            ? String(res.error || '当前运行环境暂不支持语音识别，请直接输入或使用系统键盘听写。')
            : String(res?.error || '无法启动原生语音速记，请检查麦克风与语音识别权限。');
          onError?.(msg);
        }
      })
      .catch(err => {
        if (mySession !== sessionId) return;
        usingNative = false;
        detachNativeListener();
        setListening(false);
        onError?.(String(err?.message || '无法启动原生语音速记，请检查麦克风权限。'));
      });
    return true;
  };

  const start = () => {
    if (listening) return true;
    const Rec = getSpeechRecognitionCtor(win);
    if (!Rec) {
      if (isNativeVoiceNoteBridgeAvailable(win)) {
        return startNativeBridge();
      }
      onError?.('当前运行环境暂不支持浏览器语音识别，请直接输入或使用系统键盘听写。');
      return false;
    }
    const mySession = ++sessionId;
    finalBuf = '';
    latestText = '';
    lastFinalEmitted = '';
    const rec = new Rec();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    activeRec = rec;
    setListening(true);

    rec.onresult = ev => {
      if (mySession !== sessionId) return;
      let interim = '';
      for (let i = ev.resultIndex || 0; i < (ev.results?.length || 0); i++) {
        const chunk = ev.results[i]?.[0]?.transcript || '';
        if (ev.results[i]?.isFinal) finalBuf += chunk;
        else interim += chunk;
      }
      latestText = `${finalBuf}${interim}`.trim();
      onInterim?.(latestText);
    };

    rec.onerror = err => {
      if (mySession !== sessionId) return;
      activeRec = null;
      setListening(false);
      const code = String(err?.error || '');
      if (code && code !== 'no-speech' && code !== 'aborted') {
        onError?.(`语音速记中断（${code}），请重试或检查麦克风权限。`);
      }
    };

    rec.onend = () => {
      if (mySession !== sessionId) return;
      const finished = latestText.trim();
      activeRec = null;
      setListening(false);
      if (finished) onFinal?.(finished);
    };

    try {
      rec.start();
      return true;
    } catch {
      activeRec = null;
      setListening(false);
      onError?.('无法启动麦克风语音速记，请检查麦克风权限。');
      return false;
    }
  };

  return {
    start,
    stop,
    destroy: stop,
    toggle: () => (listening ? (stop(), false) : start()),
    isListening: () => listening,
    getTranscript: () => latestText
  };
}
