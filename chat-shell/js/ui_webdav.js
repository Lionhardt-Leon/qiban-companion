/* Clean UI sheet for WebDAV cloud snapshot sync (zero fetch/localStorage; explicit double-confirmation on restore). */

import {
  applyWebDavSnapshot,
  downloadWebDavSnapshot,
  loadWebDavConfig,
  saveWebDavConfig,
  summarizeWebDavSnapshot,
  testWebDavConnection,
  uploadWebDavSnapshot
} from './webdav_sync.js';
import { escapeHtml } from './markdown.js';

function formatTime(ts) {
  if (!ts) return '尚未同步';
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  catch { return ''; }
}

export function getWebDavSummaryLabel() {
  const cfg = loadWebDavConfig();
  if (!cfg.url) return '未配置';
  return cfg.lastStatus || '已配置';
}

export function openWebDavModal(container, { onRestored, onUpdated, showToast } = {}) {
  if (!container) return;
  let busy = false;
  let statusLine = '';

  const render = () => {
    const cfg = loadWebDavConfig();
    container.innerHTML = `<div class="sheet-panel" role="dialog" aria-label="WebDAV 备份同步">
      <div class="sheet-head"><h2>WebDAV 云端备份同步</h2><button type="button" class="btn" data-close-dav ${busy ? 'disabled' : ''}>完成</button></div>
      <div class="sheet-body">
        <section class="card-section"><h3>服务器与凭据（硬件钥匙串保护）</h3>
          <form id="dav-form" style="display:flex;flex-direction:column;gap:9px">
            <label class="field-label">WebDAV 目录地址<input id="dav-url" type="url" required placeholder="https://dav.jianguoyun.com/dav/QibanBackup" value="${escapeHtml(cfg.url)}"></label>
            <label class="field-label">快照文件名<input id="dav-file" type="text" maxlength="120" value="${escapeHtml(cfg.remoteFile)}"></label>
            <label class="field-label">用户名 / 账号<input id="dav-user" type="text" autocomplete="username" value="${escapeHtml(cfg.username)}"></label>
            <label class="field-label">应用密码（写入 fritia_archive_sync 自动加密）<input id="dav-pass" type="password" autocomplete="current-password" value="${escapeHtml(cfg.password)}" placeholder="填写 WebDAV 应用专用密码"></label>
            <div class="row-inline">
              <button type="submit" class="btn btn-primary" ${busy ? 'disabled' : ''}>保存配置</button>
              <button type="button" class="btn" id="dav-test" ${busy ? 'disabled' : ''}>测试连接</button>
            </div>
          </form>
        </section>
        <section class="card-section"><h3>快照同步操作</h3>
          <div class="stat-grid">
            <div class="stat-card"><span class="hint-text">最近上传</span><strong style="font-size:13px">${escapeHtml(formatTime(cfg.lastUploadAt))}</strong></div>
            <div class="stat-card"><span class="hint-text">最近拉取</span><strong style="font-size:13px">${escapeHtml(formatTime(cfg.lastDownloadAt))}</strong></div>
          </div>
          ${statusLine ? `<div class="status-banner">${escapeHtml(statusLine)}</div>` : (cfg.lastStatus ? `<p class="hint-text">上次状态：${escapeHtml(cfg.lastStatus)}</p>` : '')}
          <div class="row-inline">
            <button type="button" class="btn btn-primary" id="dav-upload" ${busy ? 'disabled' : ''}>${busy ? '同步中…' : '一键上传快照'}</button>
            <button type="button" class="btn" id="dav-merge" ${busy ? 'disabled' : ''}>拉取并合并恢复</button>
            <button type="button" class="btn btn-danger" id="dav-overwrite" ${busy ? 'disabled' : ''}>拉取并覆盖恢复</button>
          </div>
          <p class="hint-text">安全铁律：仅同步聊天记录、角色、智能知识库/记忆、正则与主题等业务数据；绝不上传 <code>fritia_settings</code>、API Key、MCP 凭据或任何 <code>qiban-vault:</code> 令牌。</p>
        </section>
      </div></div>`;

    const q = sel => container.querySelector(sel);
    const readDraft = () => ({
      url: q('#dav-url').value.trim(),
      remoteFile: q('#dav-file').value.trim(),
      username: q('#dav-user').value.trim(),
      password: q('#dav-pass').value
    });

    q('[data-close-dav]').onclick = () => { if (!busy) { container.hidden = true; onUpdated?.(); } };
    q('#dav-form').onsubmit = e => {
      e.preventDefault();
      try {
        saveWebDavConfig(readDraft());
        statusLine = 'WebDAV 配置已保存（凭据已受设备钥匙串保护）。';
        showToast?.('WebDAV 配置已保存');
        render(); onUpdated?.();
      } catch (err) { showToast?.(err?.message || '配置无效'); }
    };

    q('#dav-test').onclick = async () => {
      busy = true; statusLine = '正在测试 WebDAV 连接…'; render();
      try {
        const saved = saveWebDavConfig(readDraft());
        const res = await testWebDavConnection(saved);
        statusLine = res.message;
        showToast?.(res.message);
      } catch (err) {
        statusLine = `测试失败：${err?.message || err}`;
        showToast?.(statusLine);
      } finally { busy = false; render(); }
    };

    q('#dav-upload').onclick = async () => {
      busy = true; statusLine = '正在打包业务数据并上传（已自动剥离密钥）…'; render();
      try {
        const saved = saveWebDavConfig(readDraft());
        const res = await uploadWebDavSnapshot(saved);
        statusLine = `上传成功：${res.summary.conversations} 个会话、${res.summary.messages} 条消息、${res.summary.kbCount} 条知识库（${(res.bytes / 1024).toFixed(1)} KB）。`;
        showToast?.('WebDAV 快照上传成功');
        onUpdated?.();
      } catch (err) {
        statusLine = `上传失败：${err?.message || err}`;
        showToast?.(statusLine);
      } finally { busy = false; render(); }
    };

    const handleRestore = async mode => {
      const label = mode === 'overwrite' ? '覆盖恢复' : '合并恢复';
      busy = true; statusLine = '正在拉取云端快照并校验格式…'; render();
      try {
        const saved = saveWebDavConfig(readDraft());
        const snap = await downloadWebDavSnapshot(saved);
        const sum = summarizeWebDavSnapshot(snap);
        const ts = formatTime(sum.exportedAt);
        const promptText = mode === 'overwrite'
          ? `检测到云端快照（导出于 ${ts}）：${sum.characters} 个角色、${sum.conversations} 个会话、${sum.messages} 条消息、${sum.kbCount} 条知识库。\n\n确认执行【覆盖恢复】？本地现有聊天与知识库将被云端快照替换（本机 API Key 与模型设置不受影响）。`
          : `检测到云端快照（导出于 ${ts}）：${sum.characters} 个角色、${sum.conversations} 个会话、${sum.messages} 条消息、${sum.kbCount} 条知识库。\n\n确认执行【合并恢复】？云端记录将与本地去重合并（本机 API Key 与模型设置不受影响）。`;
        if (!confirm(promptText)) {
          statusLine = `已取消${label}。`;
          return;
        }
        const applied = applyWebDavSnapshot(snap, { mode });
        statusLine = `${label}完成：已恢复 ${applied.restoredKeys.length} 项业务数据。`;
        showToast?.(`WebDAV ${label}完成`);
        onRestored?.(); onUpdated?.();
      } catch (err) {
        statusLine = `${label}失败：${err?.message || err}`;
        showToast?.(statusLine);
      } finally { busy = false; render(); }
    };

    q('#dav-merge').onclick = () => void handleRestore('merge');
    q('#dav-overwrite').onclick = () => void handleRestore('overwrite');
  };

  container.onclick = e => { if (e.target === container && !busy) { container.hidden = true; onUpdated?.(); } };
  container.hidden = false;
  render();
}
