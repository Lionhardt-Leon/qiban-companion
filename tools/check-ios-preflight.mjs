#!/usr/bin/env node
/**
 * Fast local & CI preflight check for iOS Swift sources and project.yml resources.
 * Pure Node ESM (zero external dependencies). Catches common blind-edit compile errors
 * on Windows before pushing to macOS GitHub Actions runners.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const startedAt = Date.now();
const errors = [];

const FRAMEWORK_RULES = [
  { framework: 'WebKit', symbols: /\b(?:WKWebView|WKUserContentController|WKURLSchemeHandler)\b/ },
  { framework: 'Network', symbols: /\b(?:NWListener|NWConnection|NWEndpoint|NWParameters)\b/ },
  { framework: 'JavaScriptCore', symbols: /\b(?:JSContext|JSValue)\b/ },
  { framework: 'Vision', symbols: /\b(?:VNRecognizeTextRequest|VNImageRequestHandler)\b/ },
  { framework: 'PDFKit', symbols: /\b(?:PDFDocument|PDFView)\b/ },
  { framework: 'Security', symbols: /\b(?:SecItemCopyMatching|SecItemAdd|SecItemDelete)\b/ },
  { framework: 'AVFoundation', symbols: /\b(?:AVAudioEngine|AVAudioPlayer|AVAudioSession|AVAudioPCMBuffer|AVCaptureSession)\b/ },
  { framework: 'EventKit', symbols: /\bEKEventStore\b/ },
  { framework: 'CoreLocation', symbols: /\bCLLocationManager\b/ },
];

const DECL_RE = /^\s*((?:(?:public|internal|private|fileprivate|open|final|indirect|nonisolated|@MainActor|@\w+(?:\([^)]*\))?)\s+)*)(struct|class|enum|actor|protocol)\s+([A-Za-z_]\w*)\b/;
const IMPORT_RE = /^\s*(?:@[A-Za-z_]\w*\s+)*import\s+(?:(?:typealias|struct|class|enum|protocol|let|var|func)\s+)?([A-Za-z_]\w*)/gm;
const RESULT_STRING_RE = /\bResult\s*<[^>\n]+,\s*String\s*>/g;
const relPath = (filePath) => path.relative(root, filePath).replaceAll('\\', '/');
const lineAt = (text, index) => text.slice(0, index).split('\n').length;
function collectSwiftFiles(dirPath) {
  if (!fs.existsSync(dirPath)) {
    return [];
  }
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSwiftFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.swift')) {
      results.push(full);
    }
  }
  return results.sort();
}
function countRun(text, start, ch) {
  let n = 0;
  while (text[start + n] === ch) {
    n += 1;
  }
  return n;
}

function scanSwiftFile(rawText, fileLabel) {
  const text = rawText.replace(/\r\n?/g, '\n');
  const stack = [];
  const stripped = [];
  const fileErrors = [];
  let line = 1;
  let i = 0;
  let str = null;

  const emit = (count, value = ' '.repeat(count)) => {
    stripped.push(value);
    i += count;
  };
  const emitNewline = () => {
    stripped.push('\n');
    line += 1;
    i += 1;
  };

  while (i < text.length) {
    const ch = text[i];
    if (str) {
      if (ch === '\n') {
        if (!str.multiline) {
          fileErrors.push(`${fileLabel}:${str.startLine}: unterminated string literal`);
          str = null;
        }
        emitNewline();
        continue;
      }
      const close = str.multiline ? '"""' : '"';
      if (text.startsWith(close, i) && countRun(text, i + close.length, '#') >= str.hashes) {
        emit(close.length + str.hashes);
        str = null;
        continue;
      }
      if (ch === '\\' && countRun(text, i + 1, '#') === str.hashes) {
        const after = i + 1 + str.hashes;
        if (text[after] === '(') {
          stack.push({ type: 'interp', ...str, line });
          emit(str.hashes + 2, ' '.repeat(str.hashes + 1) + '(');
          str = null;
          continue;
        }
        if (after < text.length) {
          if (text[after] === '\n') {
            emit(str.hashes + 1);
            emitNewline();
          } else {
            emit(str.hashes + 2);
          }
          continue;
        }
      }
      emit(1, ' ');
      continue;
    }

    if (ch === '\n') {
      emitNewline();
      continue;
    }
    if (text.startsWith('//', i)) {
      while (i < text.length && text[i] !== '\n') {
        emit(1, ' ');
      }
      continue;
    }
    if (text.startsWith('/*', i)) {
      const startLine = line;
      let depth = 1;
      emit(2);
      while (i < text.length && depth > 0) {
        if (text.startsWith('/*', i)) {
          depth += 1;
          emit(2);
        } else if (text.startsWith('*/', i)) {
          depth -= 1;
          emit(2);
        } else if (text[i] === '\n') {
          emitNewline();
        } else {
          emit(1, ' ');
        }
      }
      if (depth > 0) {
        fileErrors.push(`${fileLabel}:${startLine}: unterminated block comment`);
      }
      continue;
    }
    if (ch === '#' || ch === '"') {
      const hashes = ch === '#' ? countRun(text, i, '#') : 0;
      const after = i + hashes;
      if (text.startsWith('"""', after) || text[after] === '"') {
        const multiline = text.startsWith('"""', after);
        str = { hashes, multiline, startLine: line };
        emit(hashes + (multiline ? 3 : 1));
        continue;
      }
    }

    emit(1, ch);
    if (ch === '{' || ch === '[' || ch === '(') {
      stack.push({ type: ch, line });
    } else if (ch === '}' || ch === ']' || ch === ')') {
      const expected = ch === '}' ? '{' : ch === ']' ? '[' : '(';
      const top = stack[stack.length - 1];
      if (ch === ')' && top && top.type === 'interp') {
        stack.pop();
        str = { hashes: top.hashes, multiline: top.multiline, startLine: top.startLine };
      } else if (top && top.type === expected) {
        stack.pop();
      } else {
        fileErrors.push(`${fileLabel}:${line}: unmatched closing '${ch}'`);
      }
    }
  }

  if (str) {
    fileErrors.push(`${fileLabel}:${str.startLine}: unterminated string literal`);
  }
  for (const unclosed of stack) {
    fileErrors.push(`${fileLabel}:${unclosed.line}: unclosed '${unclosed.type === 'interp' ? '\\(' : unclosed.type}'`);
  }
  return { stripped: stripped.join(''), errors: fileErrors };
}

function checkTopLevelDeclarations(stripped, fileLabel, seenTypes) {
  let depth = 0;
  let nextCondId = 0;
  const condStack = [];
  const lines = stripped.split('\n');

  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('#if ')) {
      condStack.push({ groupId: (nextCondId += 1), branch: 0 });
    } else if (trimmed.startsWith('#elseif ') || trimmed === '#else') {
      if (condStack.length > 0) {
        condStack[condStack.length - 1].branch += 1;
      }
    } else if (trimmed === '#endif') {
      condStack.pop();
    } else if (depth === 0) {
      const match = rawLine.match(DECL_RE);
      if (match && !/\b(?:private|fileprivate)\b/.test(match[1] || '')) {
        const typeName = match[3];
        const branchKey = condStack.map((c) => `${c.groupId}:${c.branch}`).join(',');
        const priorList = seenTypes.get(typeName) || [];
        const dup = priorList.find((p) => p.fileLabel !== fileLabel || p.branchKey === branchKey);
        if (dup) {
          errors.push(`${fileLabel}:${idx + 1}: duplicate top-level type '${typeName}' (already declared at ${dup.fileLabel}:${dup.line})`);
        }
        priorList.push({ fileLabel, line: idx + 1, branchKey });
        seenTypes.set(typeName, priorList);
      }
    }
    for (const ch of rawLine) {
      if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth = Math.max(0, depth - 1);
      }
    }
  }
}

function checkAsyncMainThread(stripped, fileLabel) {
  if (!/\bThread\.isMainThread\b/.test(stripped)) {
    return;
  }
  let depth = 0;
  let pendingFuncAsync = null;
  const funcStack = [];
  const lines = stripped.split('\n');

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineText = lines[idx];
    if (/\bfunc\s+[A-Za-z_`]\w*/.test(lineText)) {
      pendingFuncAsync = /\basync\b/.test(lineText);
    } else if (pendingFuncAsync === false && /\basync\b/.test(lineText) && !lineText.includes('{')) {
      pendingFuncAsync = true;
    }
    const tokenRe = /Thread\.isMainThread\b|[{}]/g;
    let tok;
    while ((tok = tokenRe.exec(lineText)) !== null) {
      if (tok[0] === '{') {
        depth += 1;
        if (pendingFuncAsync !== null) {
          funcStack.push({ depth, isAsync: pendingFuncAsync });
          pendingFuncAsync = null;
        }
      } else if (tok[0] === '}') {
        if (funcStack.length > 0 && funcStack[funcStack.length - 1].depth === depth) {
          funcStack.pop();
        }
        depth = Math.max(0, depth - 1);
      } else if (funcStack.length > 0 && funcStack[funcStack.length - 1].isAsync) {
        errors.push(`${fileLabel}:${idx + 1}: Thread.isMainThread used directly inside async function (use a synchronous helper instead)`);
      }
    }
    if (lineText.includes(';')) {
      pendingFuncAsync = null;
    }
  }
}

function checkImports(stripped, fileLabel) {
  const imports = new Set();
  for (const match of stripped.matchAll(IMPORT_RE)) {
    imports.add(match[1]);
  }
  for (const rule of FRAMEWORK_RULES) {
    if (!imports.has(rule.framework)) {
      const hit = rule.symbols.exec(stripped);
      if (hit) {
        errors.push(`${fileLabel}:${lineAt(stripped, hit.index)}: uses '${hit[0]}' without 'import ${rule.framework}'`);
      }
    }
  }
}
function checkProjectResources() {
  const projectYml = path.join(root, 'ios/project.yml');
  if (!fs.existsSync(projectYml)) {
    errors.push('ios/project.yml: missing required XcodeGen spec');
    return;
  }
  for (const rel of ['ios/WebAssets', 'games/tycoon', 'chat-shell']) {
    const full = path.join(root, rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) {
      errors.push(`ios/project.yml: missing referenced resource directory '${rel}'`);
    }
  }
  const content = fs.readFileSync(projectYml, 'utf8');
  for (const loopMatch of content.matchAll(/for\s+f\s+in\s+([^;]+);\s*do\s+([\s\S]*?)\bdone\b/g)) {
    const targetMatch = loopMatch[2].match(/cp\s+-L\s+"\$\{SRCROOT\}\/\.\.\/([^"$]+)\/\$f"/);
    if (!targetMatch) {
      continue;
    }
    for (const fileName of loopMatch[1].trim().split(/\s+/).filter(Boolean)) {
      if (!fs.existsSync(path.join(root, targetMatch[1], fileName))) {
        errors.push(`ios/project.yml: postBuildScript references missing file '${targetMatch[1]}/${fileName}'`);
      }
    }
  }
}

function main() {
  const sourceFiles = collectSwiftFiles(path.join(root, 'ios/Sources'));
  const testFiles = collectSwiftFiles(path.join(root, 'ios/Tests'));
  const uiTestFiles = collectSwiftFiles(path.join(root, 'ios/UITests'));
  const allFiles = [...sourceFiles, ...testFiles, ...uiTestFiles];
  const sourceSet = new Set(sourceFiles);
  if (sourceFiles.length === 0) {
    errors.push('ios/Sources: no Swift source files found');
  }
  const scanned = [];
  let hasStringError = false;
  for (const filePath of allFiles) {
    const label = relPath(filePath);
    const result = scanSwiftFile(fs.readFileSync(filePath, 'utf8'), label);
    errors.push(...result.errors);
    if (sourceSet.has(filePath) && /\bextension\s+String\s*:\s*(?:Swift\.)?Error\b/.test(result.stripped)) {
      hasStringError = true;
    }
    scanned.push({ filePath, label, stripped: result.stripped });
  }
  const seenTypes = new Map();
  for (const item of scanned) {
    if (!hasStringError) {
      RESULT_STRING_RE.lastIndex = 0;
      let match;
      while ((match = RESULT_STRING_RE.exec(item.stripped)) !== null) {
        errors.push(`${item.label}:${lineAt(item.stripped, match.index)}: '${match[0]}' invalid because String does not conform to Error`);
      }
    }
    if (sourceSet.has(item.filePath)) {
      checkTopLevelDeclarations(item.stripped, item.label, seenTypes);
      checkImports(item.stripped, item.label);
      checkAsyncMainThread(item.stripped, item.label);
    }
  }
  checkProjectResources();
  for (const error of errors) {
    console.error(`ERROR: ${error}`);
  }
  console.log(JSON.stringify({ filesChecked: allFiles.length, sourceFiles: sourceFiles.length, testFiles: testFiles.length, uiTestFiles: uiTestFiles.length, errors: errors.length, warnings: 0, elapsedMs: Date.now() - startedAt }));
  process.exitCode = errors.length > 0 ? 1 : 0;
}
main();
