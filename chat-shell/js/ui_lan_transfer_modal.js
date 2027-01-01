/* Wave 5B-2 Secure LAN Web Transfer Modal (zero fetch/localStorage/indexedDB; all buttons wired in-file). */

import { escapeHtml } from './markdown.js';
import {
  clearLanTransferInbox, deleteLanTransferItem, formatLanBytes, formatLanCountdown,
  formatLanTime, formatPinDisplay, getLanTransferStatus, importLanTransferItem,
  rotateLanTransferPin, startLanTransfer, stopLanTransfer
} from './lan_transfer_client.js';

export function openLanTransferModal(modal, {
  initialHint = '', showToast, onKbReceived, onUpdated, onClosed, deps = {}
} = {}) {
  if (!modal) return;
  const api = {
    startLanTransfer, getLanTransferStatus, stopLanTransfer, rotateLanTransferPin,
    importLanTransferItem, deleteLanTransferItem, clearLanTransferInbox, ...deps
  };
  const native = deps.native !== undefined ? deps.native : globalThis.window?.QibanNative;
  const callOpts = deps.native !== undefined ? { native: deps.native } : {};
  const st = {
    running: false, port: 0, url: '', urls: [], pin: '', expiresAtMs: 0,
    remainingSeconds: 0, lockedRemainingSeconds: 0, lanUnavailable: false, lanWarning: '',
    kbRecords: [], inboxItems: [], busy: false, importingId: '', banner: '', isErr: false
  };
  const seenKbIds = new Set();
  let pollTimer = 0;
  let tickTimer = 0;
  let closed = false;

  const stopTimers = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = 0;
    }
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = 0;
    }
  };

  const applySnapshot = (snap, { notifyKb = true } = {}) => {
    if (!snap || typeof snap !== 'object') return;
    st.running = Boolean(snap.running);
    st.port = Number(snap.port) || 0;
    st.urls = Array.isArray(snap.urls) ? snap.urls.map(String).filter(Boolean) : [];
    st.url = String(snap.url || st.urls[0] || '');
    st.pin = String(snap.pin || '');
    st.expiresAtMs = Number(snap.expiresAtMs) || 0;
    st.remainingSeconds = Math.max(0, Math.floor(Number(snap.remainingSeconds) || 0));
    st.lockedRemainingSeconds = Math.max(0, Math.floor(Number(snap.lockedRemainingSeconds) || 0));
    st.lanUnavailable = Boolean(snap.lanUnavailable);
    st.lanWarning = String(snap.lanWarning || '');
    st.inboxItems = Array.isArray(snap.inboxItems) ? snap.inboxItems : [];
    st.kbRecords = Array.isArray(snap.kbRecords) ? snap.kbRecords : [];
    let hasNewKb = false;
    for (const rec of st.kbRecords) {
      if (rec?.id && !seenKbIds.has(rec.id)) {
        seenKbIds.add(rec.id);
        hasNewKb = true;
      }
    }
    if (notifyKb && hasNewKb) {
      onKbReceived?.(st.kbRecords);
      onUpdated?.({ lanKbImported: true });
    }
  };

  const copyUrl = async () => {
    if (!st.url) return;
    try {
      if (typeof deps.copyText === 'function') await deps.copyText(st.url);
      else if (native?.available && typeof native.call === 'function') await native.call('copyText', { text: st.url });
      else if (globalThis.navigator?.clipboard?.writeText) await globalThis.navigator.clipboard.writeText(st.url);
      showToast?.(`已复制地址：${st.url}`);
    } catch {
      showToast?.('复制失败，请手动输入屏幕上的地址');
    }
  };

  const render = () => {
    const statusLabel = st.running ? '运行中' : (st.lanUnavailable ? '未连 Wi-Fi' : '已关闭');
    const statusCls = st.running ? 'is-live' : (st.lanUnavailable ? 'is-warn' : '');
    const hintText = initialHint === 'kb'
      ? '在电脑浏览器打开下方地址，输入 6 位 PIN 即可拖拽 .txt / .md / .docx / .zip / .pdf 直接入库。'
      : '独立临时端口 + 6 位 PIN + 15 分钟空闲自动关停；收件箱离线包需您在手机端手动点击导入。';
    const kbHtml = st.kbRecords.length
      ? st.kbRecords.map(r => `<div class="lan-row-card"><div class="lan-row-main"><strong>《${escapeHtml(r.folderName || r.filename || '未命名')}》</strong><span class="lan-meta">${Number(r.chapterCount) || 0} 章 · ${Number(r.totalChars) || 0} 字${r.receivedAtMs ? ` · ${escapeHtml(formatLanTime(r.receivedAtMs))}` : ''}</span></div><span class="lan-tag is-ok">已入库</span></div>`).join('')
      : '<div class="lan-empty">本次会话尚未收到电脑直传的知识库文档。</div>';
    const inboxHtml = st.inboxItems.length
      ? st.inboxItems.map(it => {
        const busyThis = st.importingId === it.id;
        return `<div class="lan-row-card"><div class="lan-row-main"><strong>${escapeHtml(it.filename || it.id)}</strong><div class="lan-meta-line"><span class="lan-tag">${escapeHtml(it.kindLabel || it.ext || '文件')}</span><span class="lan-meta">${escapeHtml(formatLanBytes(it.sizeBytes))}${it.receivedAtMs ? ` · ${escapeHtml(formatLanTime(it.receivedAtMs))}` : ''}</span></div></div><div class="lan-row-actions"><button type="button" class="btn btn-primary" data-lan-import="${escapeHtml(it.id)}" ${st.busy ? 'disabled' : ''}>${busyThis ? '处理中…' : (it.ext === 'qbackup' ? '恢复' : '导入')}</button><button type="button" class="btn btn-danger" data-lan-del="${escapeHtml(it.id)}" ${st.busy ? 'disabled' : ''}>删除</button></div></div>`;
      }).join('')
      : '<div class="lan-empty">收件箱为空。电脑上传的 .qbackup / .qvoice / .snowbreak / .qstage / .qmotion / .qcards 将列于此处等待您手动确认。</div>';

    modal.innerHTML = `<div class="sheet-panel lan-sheet" role="dialog" aria-label="局域网网页快传">
      <div class="sheet-head"><div class="lan-head-title"><strong>局域网网页快传</strong><span class="lan-pill ${statusCls}">${statusLabel}</span></div><button type="button" class="btn" data-lan-close ${st.busy ? 'disabled' : ''}>完成</button></div>
      <div class="sheet-body lan-body">
        <p class="hint-text">${escapeHtml(hintText)}</p>
        <section class="card-section lan-ctrl-card">
          <div class="lan-ctrl-top">
            <div><strong>临时局域网传输服务</strong><div class="lan-meta" data-lan-countdown>${st.running ? `剩余 ${formatLanCountdown(st.remainingSeconds)} 空闲自动关闭` : '退后台或满 15 分钟空闲将自动释放端口'}</div></div>
            <button type="button" class="btn ${st.running ? 'btn-danger' : 'btn-primary'}" data-lan-toggle ${st.busy ? 'disabled' : ''}>${st.running ? '停止服务' : '开启快传'}</button>
          </div>
          ${st.lanUnavailable ? `<div class="lan-alert is-warn">${escapeHtml(st.lanWarning || '请连接与电脑相同的 Wi-Fi 后重试。')}</div>` : ''}
          ${st.running ? `<div class="lan-access-box">
            <div class="lan-field-head"><span>电脑浏览器访问地址</span><button type="button" class="btn" data-lan-copy-url>复制地址</button></div>
            <div class="lan-url-mono">${escapeHtml(st.url)}</div>
            <div class="lan-pin-row"><div><span class="lan-meta">6 位临时 PIN 码</span><div class="lan-pin-code">${escapeHtml(formatPinDisplay(st.pin))}</div></div><button type="button" class="btn" data-lan-rotate-pin ${st.busy ? 'disabled' : ''}>换一个 PIN</button></div>
            ${st.lockedRemainingSeconds > 0 ? `<div class="lan-alert is-err">连续输错 5 次 PIN，已临时锁定 ${st.lockedRemainingSeconds} 秒（点击「换一个 PIN」可立即重置）。</div>` : ''}
          </div>` : ''}
          ${st.banner ? `<div class="lan-alert ${st.isErr ? 'is-err' : 'is-ok'}">${escapeHtml(st.banner)}</div>` : ''}
        </section>
        <section class="card-section"><div class="lan-sec-head"><h3>已自动入库知识库（${st.kbRecords.length}）</h3></div><div class="lan-list">${kbHtml}</div></section>
        <section class="card-section">
          <div class="lan-sec-head"><h3>手机待导入收件箱（${st.inboxItems.length}）</h3><button type="button" class="btn" data-lan-clear-inbox ${st.busy || !st.inboxItems.length ? 'disabled' : ''}>清空收件箱</button></div>
          <p class="hint-text">安全隔离：收件箱独立存放于缓存目录且不进入 .qbackup，必须由您手动点击「导入 / 恢复」才生效。</p>
          <div class="lan-list">${inboxHtml}</div>
        </section>
      </div>
    </div>`;
  };

  const syncStatus = async (notifyKb = true) => {
    if (closed) return;
    try {
      const snap = await api.getLanTransferStatus(callOpts);
      if (closed) return;
      applySnapshot(snap, { notifyKb });
      render();
    } catch {}
  };

  const ensureTimers = () => {
    stopTimers();
    if (closed) return;
    tickTimer = setInterval(() => {
      if (closed) {
        stopTimers();
        return;
      }
      if (st.running && st.remainingSeconds > 0) {
        st.remainingSeconds = Math.max(0, st.remainingSeconds - 1);
        const el = modal.querySelector('[data-lan-countdown]');
        if (el) el.textContent = `剩余 ${formatLanCountdown(st.remainingSeconds)} 空闲自动关闭`;
      }
      if (st.lockedRemainingSeconds > 0) {
        st.lockedRemainingSeconds = Math.max(0, st.lockedRemainingSeconds - 1);
      }
    }, 1000);
    pollTimer = setInterval(() => {
      if (!st.busy && st.running) void syncStatus(true);
    }, 2500);
  };

  const runAction = async (fn, successMsg = '') => {
    if (st.busy) return;
    st.busy = true;
    st.isErr = false;
    render();
    try {
      const res = await fn();
      applySnapshot(res, { notifyKb: true });
      if (res?.ok === false && res?.error) {
        st.banner = String(res.error);
        st.isErr = true;
        showToast?.(st.banner);
      } else if (res?.message || successMsg) {
        st.banner = String(res?.message || successMsg);
        st.isErr = false;
        showToast?.(st.banner);
      } else {
        st.banner = '';
      }
      if (res?.restoredBackup) {
        void native?.onBackupRestored?.();
        onUpdated?.({ restoredBackup: true });
      }
    } catch (err) {
      st.banner = String(err?.message || err || '操作失败');
      st.isErr = true;
      showToast?.(st.banner);
    } finally {
      st.busy = false;
      st.importingId = '';
      render();
    }
  };

  const closeModal = () => {
    if (st.busy) return;
    closed = true;
    stopTimers();
    modal.hidden = true;
    onClosed?.();
  };

  modal.onclick = e => {
    if (e.target === modal || e.target.closest?.('[data-lan-close]')) {
      closeModal();
      return;
    }
    if (e.target.closest?.('[data-lan-toggle]')) {
      void runAction(
        () => (st.running ? api.stopLanTransfer(callOpts) : api.startLanTransfer(callOpts)),
        st.running ? '已停止局域网快传服务' : ''
      );
      return;
    }
    if (e.target.closest?.('[data-lan-copy-url]')) {
      void copyUrl();
      return;
    }
    if (e.target.closest?.('[data-lan-rotate-pin]')) {
      void runAction(() => api.rotateLanTransferPin(callOpts), '已生成新 6 位 PIN 码并重置锁定状态');
      return;
    }
    if (e.target.closest?.('[data-lan-clear-inbox]')) {
      void runAction(() => api.clearLanTransferInbox(callOpts), '已清空收件箱');
      return;
    }
    const impBtn = e.target.closest?.('[data-lan-import]');
    if (impBtn) {
      const id = impBtn.dataset.lanImport || '';
      st.importingId = id;
      void runAction(() => api.importLanTransferItem(id, callOpts));
      return;
    }
    const delBtn = e.target.closest?.('[data-lan-del]');
    if (delBtn) {
      const id = delBtn.dataset.lanDel || '';
      void runAction(() => api.deleteLanTransferItem(id, callOpts), '已删除收件箱条目');
    }
  };

  modal._qibanOnDismiss = () => {
    closed = true;
    stopTimers();
  };
  modal.hidden = false;
  render();
  ensureTimers();
  void syncStatus(false);
  return { close: closeModal, refresh: () => syncStatus(true) };
}
