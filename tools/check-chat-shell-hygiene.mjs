import { access, readFile, readdir } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHELL_DIR = join(ROOT, 'chat-shell');
const ADAPTER_DIR = join(ROOT, 'chat-adapter');
const STAGE2D_DIR = join(ROOT, 'web', 'stage2d');
const Y = '\x1b[33m', R = '\x1b[31m', G = '\x1b[32m', N = '\x1b[0m';
const errors = [], warnings = [];

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else if (e.isFile()) out.push(full);
  }
  return out.sort();
}

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

const CDN_RE = /https?:\/\/(?:cdn[.\w-]*|[^/\s"'`]*\b(?:unpkg\.com|jsdelivr\.net)\b)/i;
const INLINE_SCRIPT_RE = /<script(?![^>]*\bsrc=)[^>]*>/i;
const FORBIDDEN_JS = [['eval(', /\beval\s*\(/], ['new Function(', /\bnew\s+Function\s*\(/], ['MutationObserver', /\bMutationObserver\b/]];
const PLACEHOLDER_RE = /即将上线|敬请期待|将于\s*Phase|\bTODO\b|\bFIXME\b/;
const EMPTY_CLICK_RE = /onclick\s*=\s*\(\s*\)\s*=>\s*\{\s*\}|addEventListener\s*\(\s*['"]click['"]\s*,\s*\(\s*\)\s*=>\s*\{\s*\}\s*\)/;
const GPL_RE = /GPL-3\.0|GPLv3|Fritia_Online_CHAT/i;
const IMPORT_RE = /(?:import|export)\s+(?:[^'"`]*?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

const allShellFiles = await walk(SHELL_DIR);
const files = allShellFiles.filter(f => ['.html', '.js', '.css'].includes(extname(f)));
let totalImportant = 0;
let allJsText = '';
let htmlButtonIds = [];

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const ext = extname(file), name = basename(file);
  const text = await readFile(file, 'utf-8');
  const lines = text.split(/\r?\n/);
  if (lines.length && lines.at(-1) === '') lines.pop();

  if (CDN_RE.test(text)) errors.push(`${rel}: contains forbidden external CDN URL`);
  if (GPL_RE.test(text)) errors.push(`${rel}: contains forbidden GPL/upstream reference`);
  if (PLACEHOLDER_RE.test(text)) errors.push(`${rel}: contains placeholder/TODO marker`);
  if (ext === '.js' || ext === '.css') {
    if (lines.length > 350) errors.push(`${rel}: ${lines.length} lines exceeds hard limit (350)`);
    else if (lines.length > 300) warnings.push(`${rel}: ${lines.length} lines exceeds soft limit (300)`);
  }
  if (ext === '.html') {
    if (name === 'index.html') {
      if (!text.includes('<head>')) errors.push(`${rel}: missing literal <head> tag`);
      htmlButtonIds = [...text.matchAll(/<button[^>]*\bid="([^"]+)"/g)].map(m => m[1]);
    }
    if (INLINE_SCRIPT_RE.test(text)) errors.push(`${rel}: contains inline <script> without src=`);
  }
  if (ext === '.js') {
    if (rel.startsWith('chat-shell/js/')) allJsText += '\n' + text;
    if (EMPTY_CLICK_RE.test(text)) errors.push(`${rel}: contains empty click handler callback`);
    for (const [label, re] of FORBIDDEN_JS) if (re.test(text)) errors.push(`${rel}: contains forbidden ${label}`);
    if (/^ui.*\.js$/i.test(name)) {
      if (/\bfetch\s*\(/.test(text)) errors.push(`${rel}: UI module calls fetch( directly`);
      if (/\blocalStorage\./.test(text)) errors.push(`${rel}: UI module touches localStorage directly`);
      if (/\bindexedDB\./.test(text)) errors.push(`${rel}: UI module touches indexedDB directly`);
      for (const m of text.matchAll(/<button[^>]*\bid="([^"]+)"/g)) {
        if (text.split(m[1]).length - 1 < 2) errors.push(`${rel}: possibly unwired modal button #${m[1]}`);
      }
      const dataBtns = new Set([...text.matchAll(/<button[^>]*\b(data-[a-z0-9-]+)(?:=|\s|>)/g)].map(m => m[1]));
      for (const attr of dataBtns) {
        const camel = attr.slice(5).replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
        const wired = text.split(attr).length - 1 >= 2 || text.includes(`dataset.${camel}`) || text.includes(`dataset['${camel}']`);
        if (!wired) errors.push(`${rel}: possibly unwired data button [${attr}]`);
      }
    } else {
      if (/\bdocument\./.test(text)) errors.push(`${rel}: non-UI logic module accesses document.`);
      if (/\.innerHTML\b/.test(text)) errors.push(`${rel}: non-UI logic module accesses .innerHTML`);
    }
  }
  if (ext === '.css') {
    lines.forEach((line, idx) => {
      if (!line.includes('!important')) return;
      totalImportant++;
      if (!/\/\*.*\*\//.test(line) && !/\/\*.*\*\//.test(lines[idx - 1] || '')) {
        errors.push(`${rel}:${idx + 1}: !important without explanatory comment`);
      }
    });
  }
}

for (const id of htmlButtonIds) {
  if (!allJsText.includes(id)) errors.push(`chat-shell/index.html: button #${id} is not wired in chat-shell/js/`);
}

// Static ESM import graph cycle detection (resolving adapter/* & stage2d/* to real bundled sources)
const moduleFiles = allShellFiles.filter(f => /\.(js|mjs)$/.test(f));
const graph = new Map();
for (const file of moduleFiles) {
  const rel = relative(SHELL_DIR, file).replace(/\\/g, '/');
  const realPath = rel.startsWith('adapter/') ? join(ADAPTER_DIR, basename(file))
    : rel.startsWith('stage2d/') ? join(STAGE2D_DIR, basename(file))
    : file;
  const src = await readFile(realPath, 'utf-8');
  const deps = [];
  for (const m of src.matchAll(IMPORT_RE)) {
    const spec = m[1] || m[2];
    if (!spec || !spec.startsWith('.')) continue;
    deps.push(relative(SHELL_DIR, resolve(dirname(file), spec)).replace(/\\/g, '/'));
  }
  graph.set(rel, deps);
}
const visitState = new Map();
const cycles = [];
function dfs(node, stack) {
  visitState.set(node, 1);
  for (const dep of graph.get(node) || []) {
    if (!graph.has(dep)) {
      errors.push(`chat-shell/${node}: missing imported module chat-shell/${dep}`);
      continue;
    }
    const st = visitState.get(dep) || 0;
    if (st === 1) cycles.push([...stack.slice(stack.indexOf(dep)), dep]);
    else if (st === 0) dfs(dep, [...stack, dep]);
  }
  visitState.set(node, 2);
}
for (const node of graph.keys()) if (!visitState.get(node)) dfs(node, [node]);
for (const cyc of cycles) errors.push(`circular ESM dependency: ${cyc.join(' -> ')}`);

// Verify retired GPL / legacy build artifacts stay deleted and chat-adapter has zero GPL headers
if (await exists(join(ROOT, 'tools', 'build-chat-module.py'))) errors.push('tools/build-chat-module.py must remain retired');
if (await exists(join(ADAPTER_DIR, 'LICENSE.GPL3.txt'))) errors.push('chat-adapter/LICENSE.GPL3.txt must remain removed');
for (const file of await walk(ADAPTER_DIR)) {
  const text = await readFile(file, 'utf-8');
  if (GPL_RE.test(text)) errors.push(`${relative(ROOT, file).replace(/\\/g, '/')}: contains forbidden GPL/upstream notice`);
}

// Compute real bundled footprint (excluding RULES.md, using real adapter/* & stage2d/* copies)
const bundledFiles = allShellFiles.filter(f => basename(f) !== 'RULES.md');
let bundledBytes = 0, bundledLines = 0;
for (const file of bundledFiles) {
  const rel = relative(SHELL_DIR, file).replace(/\\/g, '/');
  const realPath = rel.startsWith('adapter/') ? join(ADAPTER_DIR, basename(file))
    : rel.startsWith('stage2d/') ? join(STAGE2D_DIR, basename(file))
    : file;
  const buf = await readFile(realPath);
  bundledBytes += buf.byteLength;
  const ls = buf.toString('utf-8').split(/\r?\n/);
  if (ls.length && ls.at(-1) === '') ls.pop();
  bundledLines += ls.length;
}

if (totalImportant > 2) errors.push(`chat-shell CSS: !important count (${totalImportant}) exceeds max allowed (2)`);
for (const w of warnings) console.log(`${Y}[WARN] ${w}${N}`);
for (const e of errors) console.error(`${R}[FAIL] ${e}${N}`);
if (errors.length) {
  console.error(`${R}Hygiene check failed: ${errors.length} error(s), ${warnings.length} warning(s) across ${files.length} files.${N}`);
  process.exit(1);
}
console.log(`${G}Hygiene check passed: 0 errors, ${warnings.length} warning(s) across ${files.length} files | ${graph.size} ESM modules, 0 cycles | ${htmlButtonIds.length} HTML buttons wired | bundle: ${bundledFiles.length} files, ${bundledLines} lines, ${bundledBytes} bytes (${(bundledBytes / 1024).toFixed(2)} KB / ${(bundledBytes / 1024 / 1024).toFixed(3)} MB).${N}`);
