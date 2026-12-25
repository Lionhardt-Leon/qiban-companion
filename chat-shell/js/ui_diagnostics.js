/* Diagnostics Lab 3-tab modal UI (zero direct fetch / localStorage / indexedDB). */

import { escapeHtml } from './markdown.js';
import { buildDiagnosticsMarkdown, clearDiagLogs, getDiagLogs, onDiagLogsUpdated } from './diag_logger.js';
import {
  collectDiagEnv, collectSettingsSummary, copyDiagnosticsText, exportDiagnosticsFile,
  runApiBench, runBridgeAudit, runCameraBench, runCoreDiagnosticsAudit, runStorageAudit, runTtsBench
} from './diag_runner.js';
import { DIAG_COMMAND_TEMPLATES, executeDiagCommand } from './diag_commands.js';

const LOG_FILTERS = [
  { id: 'all', label: '全部' }, { id: 'chat', label: '对话' }, { id: 'roundtable', label: '群聊' },
  { id: 'media', label: '语音与相机' }, { id: 'tools', label: '工具与压缩' }, { id: 'error', label: '异常' }
];
const BENCH_ACTIONS = [
  { id: 'local', label: '本地存储与桥接体检（免费）' },
  { id: 'core', label: '原生本体自检 qiban-core-diag/1（免费）' },
  { id: 'hardware', label: '本地语音 TTS 与摄像头实测（免费）' },
  { id: 'api', label: 'API 速率与缓存 3 轮连测（约 ¥0.002）' },
  { id: 'all-free', label: '全部本地零费用联检' }
];

const labState = { tab: 'logs', filter: 'all', busy: false, progress: '', feedback: '', suiteResults: [], commandHistory: [], cmdDraft: '' };

function formatTs(ts) {
  try {
    const d = new Date(ts), pad = n => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch { return '—'; }
}

function downloadBlobInBrowser({ name, blob }) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function createCameraBenchHost() {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.setAttribute('playsinline', '');
  video.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:480px;height:640px;opacity:0;pointer-events:none';
  const canvas = document.createElement('canvas');
  document.body.appendChild(video);
  return { video, canvas, cleanup: () => { try { video.remove(); } catch {} } };
}

async function playWavBytes(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  const audio = new Audio(url);
  audio.onended = audio.onerror = () => URL.revokeObjectURL(url);
  await audio.play();
}

function renderLogsTab() {
  const entries = getDiagLogs({ kind: labState.filter }).reverse();
  const filterHtml = LOG_FILTERS.map(f => `<button type="button" class="tool-pill ${labState.filter === f.id ? 'is-active' : ''}" data-diag-filter="${f.id}">${f.label}</button>`).join('');
  if (!entries.length) {
    return `<div class="diag-filter-row">${filterHtml}</div><p class="hint-text">当前筛选下暂无内存遥测记录（仅驻留内存，最多保留 100 条，不写 localStorage）。</p>`;
  }
  const cards = entries.map(e => {
    const badge = e.ok ? '<span class="diag-pill is-pass">OK</span>' : '<span class="diag-pill is-fail">ERR</span>';
    const pills = [
      e.status != null ? `HTTP ${e.status}` : '',
      e.ttftMs != null ? `TTFT ${e.ttftMs}ms` : '',
      e.totalMs != null ? `总 ${e.totalMs}ms` : '',
      e.tokPerSec != null ? `${e.tokPerSec} tok/s` : '',
      e.cacheRate != null ? `缓存 ${e.cacheRate}%` : '',
      e.reqBytes != null ? `${(e.reqBytes / 1024).toFixed(1)}KB` : ''
    ].filter(Boolean).map(p => `<span class="conv-item-badge">${escapeHtml(p)}</span>`).join('');
    return `<div class="diag-card">
      <div class="diag-card-head">${badge}<span class="chan-badge">${escapeHtml(e.kind)}</span>${e.model ? `<strong class="diag-model">${escapeHtml(e.model)}</strong>` : ''}<span class="diag-time">${formatTs(e.ts)}</span></div>
      ${pills ? `<div class="row-inline">${pills}</div>` : ''}
      ${e.detail ? `<div class="diag-detail">${escapeHtml(e.detail)}</div>` : ''}
      ${e.error ? `<div class="diag-err">${escapeHtml(e.error)}</div>` : ''}
    </div>`;
  }).join('');
  return `<div class="diag-filter-row">${filterHtml}</div><div class="diag-list">${cards}</div>`;
}

function renderSuiteExtra(r) {
  if (r.id === 'storage' && Array.isArray(r.topKeys) && r.topKeys.length) {
    const rows = r.topKeys.map(k => `<div class="diag-kv-row"><code>${escapeHtml(k.key)}</code><span>${(k.bytes / 1024).toFixed(1)} KB · ${k.vaultProtected ? 'Vault保护' : (k.backupExcluded ? '导出剥离' : '普通')}</span></div>`).join('');
    return `<div class="diag-subbox">${rows}</div>`;
  }
  if (r.id === 'api' && Array.isArray(r.rounds) && r.rounds.length) {
    const rows = r.rounds.map(x => `<div class="diag-kv-row"><span>#${x.round}${x.mutated ? ' [击穿]' : ''}</span><span>${x.ok ? `HTTP ${x.status} · TTFT ${x.ttftMs ?? '—'}ms · 总 ${x.totalMs ?? '—'}ms · ${x.tokPerSec ?? '—'} tok/s · 缓存 ${x.cacheRate != null ? `${x.cacheRate}%` : '—'}` : `ERR ${escapeHtml(x.error)}`}</span></div>`).join('');
    return `<div class="diag-subbox">${rows}</div>`;
  }
  return '';
}

function renderBenchTab() {
  const btns = BENCH_ACTIONS.map(a => `<button type="button" class="btn ${a.id === 'all-free' ? 'btn-primary' : ''}" data-diag-run="${a.id}" ${labState.busy ? 'disabled' : ''}>${a.label}</button>`).join('');
  const cards = labState.suiteResults.length
    ? labState.suiteResults.map(r => {
      const cls = r.status === 'pass' ? 'is-pass' : (r.status === 'warn' ? 'is-warn' : 'is-fail');
      const txt = r.status === 'pass' ? '通过' : (r.status === 'warn' ? '降级/注意' : '失败');
      return `<div class="diag-card">
        <div class="diag-card-head"><span class="diag-pill ${cls}">${txt}</span><strong>${escapeHtml(r.title || r.id)}</strong><span class="diag-time">${r.totalMs != null ? `${r.totalMs}ms` : ''}</span></div>
        <div class="diag-detail">${escapeHtml(r.summary || r.reason || r.error || '')}</div>
        ${renderSuiteExtra(r)}
      </div>`;
    }).join('')
    : '<p class="hint-text">点击上方任一体检按钮即可在手机真机上实测存档、原生桥接、离线语音、摄像头或 API 延迟与缓存命中率。</p>';
  return `<div class="diag-bench-grid">${btns}</div>${labState.progress ? `<div class="status-banner">${escapeHtml(labState.progress)}</div>` : ''}<div class="diag-list">${cards}</div>`;
}

function renderCmdTab() {
  const tpls = DIAG_COMMAND_TEMPLATES.map(t => `<button type="button" class="tool-pill" data-diag-tpl="${escapeHtml(t.sample)}">${escapeHtml(t.label)}</button>`).join('');
  const hist = labState.commandHistory.length
    ? [...labState.commandHistory].reverse().map((item, revIdx) => {
      const idx = labState.commandHistory.length - 1 - revIdx;
      return `<div class="diag-term-item">
        <div class="diag-term-head"><code>$ ${escapeHtml(item.input)}</code><div class="row-inline"><span class="diag-pill ${item.ok ? 'is-pass' : 'is-fail'}">${item.totalMs}ms</span><button type="button" class="btn diag-mini-btn" data-diag-copy-cmd="${idx}">复制</button></div></div>
        <pre class="diag-term-pre">${escapeHtml(item.output)}</pre>
      </div>`;
    }).join('')
    : '<div class="diag-term-empty">输入白名单命令（如 /help、/storage、/kb、/regex、/probe）或点上方胶囊一键填充；严禁 eval，100% 满足沙箱 CSP。</div>';
  return `<div class="diag-tpl-row">${tpls}</div>
    <div class="diag-cmd-row">
      <textarea id="diag-cmd-input" class="diag-cmd-input" rows="2" placeholder="输入斜杠命令，例如 /probe thinking=disabled max_tokens=48" spellcheck="false">${escapeHtml(labState.cmdDraft)}</textarea>
      <button type="button" class="btn btn-primary" id="diag-cmd-run" ${labState.busy ? 'disabled' : ''}>执行</button>
    </div>
    <div class="diag-term">${hist}</div>`;
}

export function openDiagnosticsModal(modal, { getStore, getActiveConv, getCharacter, showToast } = {}) {
  if (!modal) return;
  let unsub = null;

  const buildPayload = () => ({
    env: collectDiagEnv(),
    settingsSummary: collectSettingsSummary(),
    suiteResults: labState.suiteResults,
    commandHistory: labState.commandHistory,
    logs: getDiagLogs()
  });

  const upsertSuite = res => {
    const idx = labState.suiteResults.findIndex(x => x.id === res.id);
    if (idx >= 0) labState.suiteResults[idx] = res; else labState.suiteResults.push(res);
  };

  const setFeedback = msg => { labState.feedback = String(msg || ''); if (msg) showToast?.(msg); };

  const runBenchGroup = async group => {
    if (labState.busy) return;
    labState.busy = true; labState.progress = '正在执行专项体检…'; render();
    const ch = getCharacter?.() || null;
    try {
      if (group === 'local' || group === 'all-free') {
        labState.progress = '正在体检本地存储与大存档读写耗时…'; render();
        upsertSuite(await runStorageAudit());
        labState.progress = '正在探测原生桥接与回环接口…'; render();
        upsertSuite(await runBridgeAudit({ conversation: getActiveConv?.() || null }));
      }
      if (group === 'core' || group === 'all-free') {
        labState.progress = '正在拉取核心本体原生自检快照（qiban-core-diag/1）…'; render();
        upsertSuite(await runCoreDiagnosticsAudit());
      }
      if (group === 'hardware' || group === 'all-free') {
        labState.progress = '正在实测本地离线语音 TTS 合成速度…'; render();
        upsertSuite(await runTtsBench(undefined, { character: ch }));
        labState.progress = '正在拉起摄像头抓帧实测（测完立即灭灯释放）…'; render();
        upsertSuite(await runCameraBench(createCameraBenchHost));
      }
      if (group === 'api') {
        const res = await runApiBench({ rounds: 3, onProgress: p => { labState.progress = p; render(); } });
        upsertSuite(res);
      }
      setFeedback('自检完成，可点击顶部「导出 .md / .json」分享分析');
    } catch (err) {
      setFeedback(`自检中断：${err?.message || err}`);
    } finally {
      labState.busy = false; labState.progress = ''; render();
    }
  };

  const runCommandNow = async () => {
    const inputEl = modal.querySelector('#diag-cmd-input');
    const raw = (inputEl ? inputEl.value : labState.cmdDraft).trim();
    if (!raw || labState.busy) return;
    labState.cmdDraft = raw; labState.busy = true; render();
    try {
      const store = getStore?.() || null, conv = getActiveConv?.() || null, ch = getCharacter?.() || null;
      const history = conv && store?.messages?.[conv.id] ? store.messages[conv.id] : [];
      const res = await executeDiagCommand(raw, {
        character: ch, history, isAssistant: conv?.mode === 'assistant', onPlayBuffer: playWavBytes
      });
      labState.commandHistory = [...labState.commandHistory, res].slice(-30);
    } finally {
      labState.busy = false; render();
    }
  };

  const closeModal = () => { unsub?.(); unsub = null; modal.hidden = true; };

  const render = () => {
    const bodyHtml = labState.tab === 'logs' ? renderLogsTab() : (labState.tab === 'bench' ? renderBenchTab() : renderCmdTab());
    modal.innerHTML = `<div class="sheet-panel sheet-wide diag-panel" role="dialog" aria-label="自检日志与测试台">
      <div class="sheet-head">
        <h2>自检日志与测试台</h2>
        <button type="button" class="btn" data-diag-close>关闭</button>
      </div>
      <div class="diag-toolbar">
        <button type="button" class="btn btn-primary" data-diag-export="md">导出 .md</button>
        <button type="button" class="btn" data-diag-export="json">导出 .json</button>
        <button type="button" class="btn" data-diag-copy>一键复制</button>
        <button type="button" class="btn btn-danger" data-diag-clear>清空日志</button>
      </div>
      ${labState.feedback ? `<div class="diag-feedback">${escapeHtml(labState.feedback)}</div>` : ''}
      <div class="diag-tabs" role="tablist">
        <button type="button" class="seg-tab ${labState.tab === 'logs' ? 'is-active' : ''}" data-diag-tab="logs">运行日志 (${getDiagLogs().length})</button>
        <button type="button" class="seg-tab ${labState.tab === 'bench' ? 'is-active' : ''}" data-diag-tab="bench">一键自检</button>
        <button type="button" class="seg-tab ${labState.tab === 'cmd' ? 'is-active' : ''}" data-diag-tab="cmd">自定义命令</button>
      </div>
      <div class="sheet-body diag-body">${bodyHtml}</div>
    </div>`;

    const cmdInput = modal.querySelector('#diag-cmd-input');
    if (cmdInput) {
      cmdInput.oninput = e => { labState.cmdDraft = e.target.value; };
      cmdInput.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void runCommandNow(); } };
    }
    const runBtn = modal.querySelector('#diag-cmd-run');
    if (runBtn) runBtn.onclick = () => void runCommandNow();
  };

  modal.onclick = async e => {
    if (e.target === modal || e.target.closest?.('[data-diag-close]')) { closeModal(); return; }
    const tabBtn = e.target.closest?.('[data-diag-tab]');
    if (tabBtn) { labState.tab = tabBtn.dataset.diagTab; render(); return; }
    const filterBtn = e.target.closest?.('[data-diag-filter]');
    if (filterBtn) { labState.filter = filterBtn.dataset.diagFilter; render(); return; }
    const runBtn = e.target.closest?.('[data-diag-run]');
    if (runBtn) { void runBenchGroup(runBtn.dataset.diagRun); return; }
    const tplBtn = e.target.closest?.('[data-diag-tpl]');
    if (tplBtn) { labState.cmdDraft = tplBtn.dataset.diagTpl || ''; render(); modal.querySelector('#diag-cmd-input')?.focus(); return; }
    const copyCmdBtn = e.target.closest?.('[data-diag-copy-cmd]');
    if (copyCmdBtn) {
      const item = labState.commandHistory[Number(copyCmdBtn.dataset.diagCopyCmd)];
      if (item) { const r = await copyDiagnosticsText(`$ ${item.input}\n${item.output}`); setFeedback(r.message); render(); }
      return;
    }
    const expBtn = e.target.closest?.('[data-diag-export]');
    if (expBtn) {
      const fmt = expBtn.dataset.diagExport;
      try {
        const res = await exportDiagnosticsFile(fmt, buildPayload(), { downloadBlob: downloadBlobInBrowser });
        setFeedback(`已导出脱敏报告：${res.name} (${(res.bytes / 1024).toFixed(1)} KB)`);
      } catch (err) {
        setFeedback(`导出失败：${err?.message || err}`);
      }
      render(); return;
    }
    if (e.target.closest?.('[data-diag-copy]')) {
      const r = await copyDiagnosticsText(buildDiagnosticsMarkdown(buildPayload()));
      setFeedback(r.message); render(); return;
    }
    if (e.target.closest?.('[data-diag-clear]')) {
      clearDiagLogs(); labState.suiteResults = []; labState.commandHistory = [];
      setFeedback('已清空内存运行日志与测试结果'); render();
    }
  };

  unsub = onDiagLogsUpdated(() => { if (!modal.hidden && labState.tab === 'logs') render(); });
  modal.hidden = false;
  render();
}
