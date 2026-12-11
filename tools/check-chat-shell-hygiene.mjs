import { readFile, readdir } from 'node:fs/promises';
import { basename, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHELL_DIR = join(ROOT, 'chat-shell');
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

const CDN_RE = /https?:\/\/(?:cdn[.\w-]*|[^/\s"'`]*\b(?:unpkg\.com|jsdelivr\.net)\b)/i;
const INLINE_SCRIPT_RE = /<script(?![^>]*\bsrc=)[^>]*>/i;
const FORBIDDEN_JS = [['eval(', /\beval\s*\(/], ['new Function(', /\bnew\s+Function\s*\(/], ['MutationObserver', /\bMutationObserver\b/]];
const files = (await walk(SHELL_DIR)).filter(f => ['.html', '.js', '.css'].includes(extname(f)));
let totalImportant = 0;

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const ext = extname(file), name = basename(file);
  const text = await readFile(file, 'utf-8');
  const lines = text.split(/\r?\n/);
  if (lines.length && lines.at(-1) === '') lines.pop();

  if (CDN_RE.test(text)) errors.push(`${rel}: contains forbidden external CDN URL`);
  if (ext === '.js' || ext === '.css') {
    if (lines.length > 350) errors.push(`${rel}: ${lines.length} lines exceeds hard limit (350)`);
    else if (lines.length > 300) warnings.push(`${rel}: ${lines.length} lines exceeds soft limit (300)`);
  }
  if (ext === '.html') {
    if (name === 'index.html' && !text.includes('<head>')) errors.push(`${rel}: missing literal <head> tag`);
    if (INLINE_SCRIPT_RE.test(text)) errors.push(`${rel}: contains inline <script> without src=`);
  }
  if (ext === '.js') {
    for (const [label, re] of FORBIDDEN_JS) if (re.test(text)) errors.push(`${rel}: contains forbidden ${label}`);
    if (/^ui.*\.js$/i.test(name)) {
      if (/\bfetch\s*\(/.test(text)) errors.push(`${rel}: UI module calls fetch( directly`);
      if (/\blocalStorage\./.test(text)) errors.push(`${rel}: UI module touches localStorage directly`);
      if (/\bindexedDB\./.test(text)) errors.push(`${rel}: UI module touches indexedDB directly`);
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

if (totalImportant > 2) errors.push(`chat-shell CSS: !important count (${totalImportant}) exceeds max allowed (2)`);
for (const w of warnings) console.log(`${Y}[WARN] ${w}${N}`);
for (const e of errors) console.error(`${R}[FAIL] ${e}${N}`);
if (errors.length) {
  console.error(`${R}Hygiene check failed: ${errors.length} error(s), ${warnings.length} warning(s) across ${files.length} files.${N}`);
  process.exit(1);
}
console.log(`${G}Hygiene check passed: 0 errors, ${warnings.length} warning(s) across ${files.length} files.${N}`);
