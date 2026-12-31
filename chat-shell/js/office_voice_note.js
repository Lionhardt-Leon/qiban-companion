/* Zero-DOM Wave 5D-1 Office Voice Quick-Note wrapper reusing existing SpeechRecognition ASR link. */

export const VOICE_NOTE_ACTIONS = Object.freeze([
  Object.freeze({ id: 'todo', label: '转成待办提醒' }),
  Object.freeze({ id: 'doc', label: '整理成 Word/TXT 归档' })
]);

export function getSpeechRecognitionCtor(win = globalThis.window) {
  if (!win) return null;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isVoiceNoteSupported(win = globalThis.window) {
  return typeof getSpeechRecognitionCtor(win) === 'function';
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
  let listening = false;
  let finalBuf = '';
  let latestText = '';

  const setListening = next => {
    listening = Boolean(next);
    onState?.({ listening, text: latestText });
  };

  const stop = () => {
    if (activeRec) {
      const rec = activeRec;
      activeRec = null;
      try { rec.stop(); } catch {}
    }
    if (listening) setListening(false);
    return latestText;
  };

  const start = () => {
    if (listening) return true;
    const Rec = getSpeechRecognitionCtor(win);
    if (!Rec) {
      onError?.('当前运行环境暂不支持浏览器语音识别，请直接输入或使用系统键盘听写。');
      return false;
    }
    finalBuf = '';
    latestText = '';
    const rec = new Rec();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    activeRec = rec;
    setListening(true);

    rec.onresult = ev => {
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
      activeRec = null;
      setListening(false);
      const code = String(err?.error || '');
      if (code && code !== 'no-speech' && code !== 'aborted') {
        onError?.(`语音速记中断（${code}），请重试或检查麦克风权限。`);
      }
    };

    rec.onend = () => {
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
    toggle: () => (listening ? (stop(), false) : start()),
    isListening: () => listening,
    getTranscript: () => latestText
  };
}
