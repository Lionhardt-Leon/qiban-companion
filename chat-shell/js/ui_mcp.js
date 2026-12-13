/* Clean UI sheet for Remote HTTP/SSE MCP server management & tool discovery (zero fetch/localStorage). */

import {
  deleteMcpServer,
  loadMcpConfig,
  refreshMcpServerTools,
  saveMcpConfig,
  upsertMcpServer
} from './mcp_client.js';
import { escapeHtml } from './markdown.js';

function headersToText(headers = {}) {
  return Object.entries(headers || {}).map(([k, v]) => `${k}: ${v}`).join('\n');
}

function parseHeadersText(text = '') {
  const out = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

export function getMcpSummaryLabel() {
  const cfg = loadMcpConfig();
  if (!cfg.enabled) return '默认关闭';
  const active = cfg.servers.filter(s => s.enabled);
  const toolCount = active.reduce((sum, s) => sum + (s.cachedTools?.length || 0), 0);
  return `已启用 · ${active.length} 服务 / ${toolCount} 工具`;
}

export function openMcpModal(container, { onUpdated, showToast } = {}) {
  if (!container) return;
  let editingId = '';
  let testingId = '';

  const render = () => {
    const cfg = loadMcpConfig();
    const editing = cfg.servers.find(s => s.id === editingId) || null;

    const listHtml = cfg.servers.length ? cfg.servers.map(srv => {
      const sid = escapeHtml(srv.id);
      const count = srv.cachedTools?.length || 0;
      const busy = testingId === srv.id;
      const toolsPreview = count
        ? `<details class="mcp-tools-fold"><summary>查看已发现的 ${count} 个工具</summary><div class="mcp-tools-list">${srv.cachedTools.map(t => `<div class="mcp-tool-row"><code>${escapeHtml(t.name)}</code><span>${escapeHtml(t.description || '无描述')}</span></div>`).join('')}</div></details>`
        : '';
      return `<div class="rule-item ${srv.enabled ? 'is-enabled' : ''}">
        <div class="rule-head">
          <div style="min-width:0;flex:1">
            <strong style="font-size:13.5px">${escapeHtml(srv.name)}</strong>
            <span class="chan-badge">${escapeHtml(srv.transport)}</span>
            <span class="conv-item-badge">${count} 工具</span>
          </div>
          <div class="row-inline">
            <button type="button" class="btn" data-mcp-toggle="${sid}">${srv.enabled ? '已启用' : '已停用'}</button>
            <button type="button" class="btn" data-mcp-sync="${sid}" ${busy ? 'disabled' : ''}>${busy ? '探测中…' : '测试 / 刷新工具'}</button>
            <button type="button" class="btn" data-mcp-edit="${sid}">编辑</button>
            <button type="button" class="btn btn-danger" data-mcp-del="${sid}">删除</button>
          </div>
        </div>
        <div class="hint-text" style="word-break:break-all">${escapeHtml(srv.url)}</div>
        ${srv.lastError ? `<div class="hint-text" style="color:var(--danger)">最近错误：${escapeHtml(srv.lastError)}</div>` : ''}
        ${toolsPreview}
      </div>`;
    }).join('') : '<p class="hint-text">尚未添加远程 MCP 服务。添加后点击「测试 / 刷新工具」即可发现远程工具。</p>';

    container.innerHTML = `<div class="sheet-panel sheet-wide" role="dialog" aria-label="远程 MCP 工具管理">
      <div class="sheet-head"><h2>远程 HTTP / SSE MCP 工具</h2><button type="button" class="btn" data-close-mcp>完成</button></div>
      <div class="sheet-body">
        <section class="card-section"><h3>全局开关与安全上限</h3>
          <label class="row-inline" style="font-size:13.5px"><input id="mcp-global-on" type="checkbox" ${cfg.enabled ? 'checked' : ''}> 启用远程 MCP 工具调用（默认关闭）</label>
          <label class="row-inline" style="font-size:13px"><input id="mcp-office-auto" type="checkbox" ${cfg.autoInOffice ? 'checked' : ''}> 办公模式默认启用（伴侣模式仍默认关闭，可按会话手动切换）</label>
          <label class="field-label">单轮最大工具迭代步数（1–10，推荐 6）<input id="mcp-max-steps" type="number" min="1" max="10" value="${cfg.maxSteps}"></label>
          <p class="hint-text">配置统一保存在 <code>fritia_mcp_tool_config</code>，所有 API Key 与认证 Header 自动经设备硬件钥匙串加密保护。移动端仅支持远程 HTTP / Streamable HTTP / SSE，不支持本机 stdio/npx。</p>
        </section>
        <section class="card-section"><h3>已配置服务（${cfg.servers.length}）</h3>
          <div class="kb-list-box">${listHtml}</div>
        </section>
        <section class="card-section"><h3>${editing ? `编辑服务：${escapeHtml(editing.name)}` : '新增远程 MCP 服务'}</h3>
          <form id="mcp-server-form" style="display:flex;flex-direction:column;gap:9px">
            <label class="field-label">服务名称<input id="mcp-name" type="text" maxlength="80" required placeholder="如：公司文档检索 / GitHub MCP" value="${escapeHtml(editing?.name || '')}"></label>
            <label class="field-label">远程端点 URL（https:// 或局域网 http://）<input id="mcp-url" type="url" required placeholder="https://mcp.example.com/mcp" value="${escapeHtml(editing?.url || '')}"></label>
            <label class="field-label">传输协议<select id="mcp-transport">
              <option value="auto" ${(editing?.transport || 'auto') === 'auto' ? 'selected' : ''}>自动探测（优先 Streamable HTTP，自动回退 SSE）</option>
              <option value="streamable-http" ${editing?.transport === 'streamable-http' ? 'selected' : ''}>Streamable HTTP（JSON-RPC POST）</option>
              <option value="sse" ${editing?.transport === 'sse' ? 'selected' : ''}>Legacy SSE（GET 事件流 + endpoint）</option>
            </select></label>
            <label class="field-label">Bearer Token / API Key（可选，自动经钥匙串加密）<input id="mcp-apikey" type="password" autocomplete="off" placeholder="留空表示无鉴权或改用下方 Header" value="${escapeHtml(editing?.apiKey || '')}"></label>
            <label class="field-label">自定义认证 Headers（每行一条，格式 Key: Value，自动加密）<textarea id="mcp-headers" rows="3" placeholder="X-API-Key: your-token"></textarea></label>
            <div class="row-inline">
              <button type="submit" class="btn btn-primary">${editing ? '更新服务' : '保存并添加'}</button>
              ${editing ? '<button type="button" class="btn" id="mcp-cancel-edit">取消编辑</button>' : ''}
            </div>
          </form>
        </section>
      </div></div>`;

    const q = sel => container.querySelector(sel);
    q('#mcp-headers').value = headersToText(editing?.headers);
    q('[data-close-mcp]').onclick = () => { container.hidden = true; onUpdated?.(); };
    q('#mcp-global-on').onchange = e => { saveMcpConfig({ enabled: e.target.checked }); onUpdated?.(); render(); };
    q('#mcp-office-auto').onchange = e => { saveMcpConfig({ autoInOffice: e.target.checked }); onUpdated?.(); };
    q('#mcp-max-steps').onchange = e => { saveMcpConfig({ maxSteps: Number(e.target.value) }); };

    container.querySelectorAll('[data-mcp-toggle]').forEach(btn => {
      btn.onclick = () => {
        const cur = loadMcpConfig();
        saveMcpConfig({ servers: cur.servers.map(s => (s.id === btn.dataset.mcpToggle ? { ...s, enabled: !s.enabled } : s)) });
        render(); onUpdated?.();
      };
    });
    container.querySelectorAll('[data-mcp-edit]').forEach(btn => {
      btn.onclick = () => { editingId = btn.dataset.mcpEdit; render(); };
    });
    container.querySelectorAll('[data-mcp-del]').forEach(btn => {
      btn.onclick = () => {
        if (!confirm('确定删除该远程 MCP 服务？')) return;
        deleteMcpServer(btn.dataset.mcpDel);
        if (editingId === btn.dataset.mcpDel) editingId = '';
        render(); onUpdated?.(); showToast?.('已删除 MCP 服务');
      };
    });
    container.querySelectorAll('[data-mcp-sync]').forEach(btn => {
      btn.onclick = async () => {
        const sid = btn.dataset.mcpSync;
        testingId = sid; render();
        try {
          const res = await refreshMcpServerTools(sid);
          showToast?.(`连接成功，共发现 ${res.tools.length} 个远程工具`);
        } catch (err) {
          showToast?.(`MCP 探测失败：${err?.message || err}`);
        } finally {
          testingId = ''; render(); onUpdated?.();
        }
      };
    });
    if (q('#mcp-cancel-edit')) q('#mcp-cancel-edit').onclick = () => { editingId = ''; render(); };
    q('#mcp-server-form').onsubmit = e => {
      e.preventDefault();
      try {
        upsertMcpServer({
          ...(editing || {}),
          name: q('#mcp-name').value.trim(),
          url: q('#mcp-url').value.trim(),
          transport: q('#mcp-transport').value,
          apiKey: q('#mcp-apikey').value.trim(),
          headers: parseHeadersText(q('#mcp-headers').value)
        });
        editingId = '';
        showToast?.('MCP 服务配置已保存（凭据已受钥匙串保护）');
        render(); onUpdated?.();
      } catch (err) {
        showToast?.(err?.message || '保存失败');
      }
    };
  };

  container.onclick = e => { if (e.target === container) { container.hidden = true; onUpdated?.(); } };
  container.hidden = false;
  render();
}
