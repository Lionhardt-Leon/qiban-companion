# `chat-shell/` 工程铁律与防膨胀规约（Permanent Guardrails）

本目录为栖伴（Qiban Companion）100% 自研极简通讯前端。凡新增或修改本目录任何代码，必须严格遵守以下不可妥协的工程铁律，并通过 `node tools/check-chat-shell-hygiene.mjs` 机械门禁检查：

## 1. 零框架、零构建、纯原生 ESM
- 仅使用浏览器与 WebView 原生支持的 ES Modules（`<script type="module">`）、原生 DOM API 与原生 CSS Variables。
- **严禁**引入任何前端框架（React / Vue / Svelte 等）、打包器（Vite / Webpack / esbuild 产物）、外部 CDN 链接（`https://cdn*`、`unpkg`、`jsdelivr` 等）或新增任何 `npm` 第三方依赖。

## 2. 单文件行数红线（严防巨型文件）
- **软警戒线**：单个 `.js` 或 `.css` 文件 **300 行**（301–350 行触发黄色警告，应尽快规划拆分）。
- **硬上限**：单个 `.js` 或 `.css` 文件 **350 行**（超过 350 行门禁直接报错失败，**必须**按职责拆分模块，严禁再出现巨型 `ui.js` 或巨型样式表）。

## 3. 严格的读写与渲染隔离
- **非 UI 逻辑层**（如 `storage.js`、`settings.js`、`media_store.js`、`llm_request.js`、`chat_engine.js`、`markdown.js`、`native_sync.js` 等所有非 `ui*.js` 模块）：
  - **严禁**直接访问 `document.` 或操作 `.innerHTML`（事件通知应通过纯回调或独立事件总线，保持纯逻辑可在 Node.js 零 DOM 单测）。
- **UI 渲染层**（所有 `ui*.js` 模块）：
  - **严禁**直接调用 `fetch(` 或裸读写 `localStorage.` / `indexedDB.`，所有网络请求与持久化必须经由数据层与引擎层模块完成。

## 4. 扁平函数式与表驱动设计
- **禁止**面向对象过度封装（严禁 `Factory` / `AbstractManager` / 多层 `class extends` 继承体系）。
- 一律使用**纯函数 + 表驱动配置**（如多协议路由表、主题配置表），保持调用链路短而扁平。

## 5. 沙箱 CSP 与低债红线
- **严禁**使用 `MutationObserver`（所有入口均由新壳原生布局承载，绝不寄生探测 DOM）。
- **严禁**使用 `eval(`、`new Function(`、HTML 内联 `<script>` 与 HTML 内联事件属性（严格满足双端 `script-src 'self' 'wasm-unsafe-eval'` CSP）。
- CSS 中**严禁滥用 `!important`**（如确有极少数移动端 WebView 兜底场景，必须同行或上一行写明原因注释且全目录总数 **≤ 2**）。

## 6. 双端启动注入契约
- `chat-shell/index.html` **必须**保留字面量 `<head>` 标签（无属性、严格匹配 `<head>`），确保 Android `LocalOrigin.java` 可自动注入 `/android-bridge.js`。

## 机械门禁执行方式
```bash
node tools/check-chat-shell-hygiene.mjs
```
任何门禁报错必须修复后方可合并。
