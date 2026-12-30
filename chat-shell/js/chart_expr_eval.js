/* Zero-eval safe recursive-descent math/string-eq expression evaluator with AST cache (zero DOM). */

const MAX_EXPR_LEN = 1024;
const MAX_TOKENS = 256;
const MAX_DEPTH = 32;
const MAX_CACHE = 512;

const SAFE_FUNCS = new Map([
  ['clamp', ([x = 0, a = 0, b = 1]) => Math.min(Math.max(x, Math.min(a, b)), Math.max(a, b))],
  ['min', args => (args.length ? Math.min(...args) : 0)],
  ['max', args => (args.length ? Math.max(...args) : 0)],
  ['round', ([x = 0, d = 0]) => {
    const f = 10 ** Math.max(0, Math.min(8, Math.trunc(d || 0)));
    return Math.round(x * f) / f;
  }],
  ['floor', ([x = 0]) => Math.floor(x)],
  ['ceil', ([x = 0]) => Math.ceil(x)],
  ['abs', ([x = 0]) => Math.abs(x)],
  ['pow', ([a = 0, b = 0]) => Math.pow(a, b)],
  ['lerp', ([a = 0, b = 0, t = 0]) => a + (b - a) * t]
]);

export const ALLOWED_CHART_FUNCS = Object.freeze([...SAFE_FUNCS.keys()]);

const PREC = Object.freeze({
  '||': 1, '&&': 2, '==': 3, '!=': 3,
  '>': 4, '<': 4, '>=': 4, '<=': 4,
  '+': 5, '-': 5, '*': 6, '/': 6, '%': 6
});

const NUM_BIN_OPS = Object.freeze({
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '>': (a, b) => (a > b ? 1 : 0),
  '<': (a, b) => (a < b ? 1 : 0),
  '>=': (a, b) => (a >= b ? 1 : 0),
  '<=': (a, b) => (a <= b ? 1 : 0)
});

const TOK_RE = /\s*(?:((?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)|("(?:\\.|[^"\\\r\n]){0,80}"|'(?:\\.|[^'\\\r\n]){0,80}')|([\p{L}_][\p{L}\p{N}_]*)|(===|!==|>=|<=|==|!=|&&|\|\|)|([+\-*/%><!?:(),]))/yu;
const astCache = new Map();

function unescapeStrLiteral(raw) {
  return raw.slice(1, -1).replace(/\\(["'\\])/g, '$1');
}

function tokenize(source) {
  const tokens = [];
  TOK_RE.lastIndex = 0;
  while (TOK_RE.lastIndex < source.length) {
    const start = TOK_RE.lastIndex;
    if (/^\s+$/.test(source.slice(start))) break;
    if (tokens.length >= MAX_TOKENS) return { ok: false, error: '表达式词元数量超出安全上限' };
    const m = TOK_RE.exec(source);
    if (!m) {
      const bad = source.slice(start).trimStart()[0] || '?';
      return { ok: false, error: `不允许的字符 "${bad}"（位置 ${start}）` };
    }
    if (m[1] !== undefined) {
      const val = Number(m[1]);
      if (!Number.isFinite(val)) return { ok: false, error: `无效数值字面量：${m[1]}` };
      tokens.push({ type: 'num', value: val });
    } else if (m[2] !== undefined) {
      tokens.push({ type: 'str', value: unescapeStrLiteral(m[2]) });
    } else if (m[3] !== undefined) {
      const id = m[3];
      const isBool = id === 'true' || id === 'false';
      tokens.push(isBool ? { type: 'num', value: id === 'true' ? 1 : 0 } : { type: 'id', value: id });
    } else {
      const rawOp = m[4] || m[5];
      const op = rawOp === '===' || rawOp === '!==' ? rawOp.slice(0, 2) : rawOp;
      tokens.push({ type: 'op', value: op });
    }
  }
  tokens.push({ type: 'eof', value: '' });
  return { ok: true, tokens };
}

function parseTokens(tokens) {
  let pos = 0;
  let depth = 0;
  const peek = () => tokens[pos] || { type: 'eof', value: '' };
  const matchOp = op => {
    if (peek().type !== 'op' || peek().value !== op) return false;
    pos++;
    return true;
  };
  const guard = fn => {
    depth++;
    if (depth > MAX_DEPTH) throw new Error('表达式嵌套层数过深');
    try {
      return fn();
    } finally {
      depth--;
    }
  };

  const parseExpr = () => guard(() => {
    const cond = parseBinary(1);
    if (!matchOp('?')) return cond;
    const whenTrue = parseExpr();
    if (!matchOp(':')) throw new Error('三元表达式缺少 ":"');
    return { kind: 'ternary', cond, whenTrue, whenFalse: parseExpr() };
  });

  const parseBinary = minPrec => {
    let left = parseUnary();
    while (peek().type === 'op' && (PREC[peek().value] || 0) >= minPrec) {
      const op = tokens[pos++].value;
      left = { kind: 'bin', op, left, right: parseBinary(PREC[op] + 1) };
    }
    return left;
  };

  const parseUnary = () => guard(() => {
    const t = peek();
    if (t.type === 'op' && (t.value === '+' || t.value === '-' || t.value === '!')) {
      pos++;
      return { kind: 'unary', op: t.value, arg: parseUnary() };
    }
    return parsePrimary();
  });

  const parsePrimary = () => guard(() => {
    const t = peek();
    if (t.type === 'num') {
      pos++;
      return { kind: 'num', value: t.value };
    }
    if (t.type === 'str') {
      pos++;
      return { kind: 'str', value: t.value };
    }
    if (t.type === 'id') {
      pos++;
      if (!matchOp('(')) return { kind: 'var', name: t.value };
      const args = [];
      if (!matchOp(')')) {
        do {
          args.push(parseExpr());
        } while (matchOp(','));
        if (!matchOp(')')) throw new Error(`函数 ${t.value} 缺少右括号 ")"`);
      }
      return { kind: 'call', name: t.value, args };
    }
    if (matchOp('(')) {
      const inner = parseExpr();
      if (!matchOp(')')) throw new Error('括号未闭合，缺少 ")"');
      return inner;
    }
    throw new Error(`意外的词元 "${t.value || 'EOF'}"`);
  });

  try {
    const ast = parseExpr();
    if (peek().type !== 'eof') return { ok: false, error: `尾部存在多余词元 "${peek().value}"` };
    return { ok: true, ast };
  } catch (err) {
    return { ok: false, error: err?.message || '表达式语法错误' };
  }
}

export function compileChartExpr(rawExpr) {
  if (typeof rawExpr === 'number') {
    const safe = Number.isFinite(rawExpr) ? rawExpr : 0;
    return { ok: true, ast: { kind: 'num', value: safe }, error: '', expr: String(safe) };
  }
  const expr = String(rawExpr ?? '').trim();
  if (!expr) return { ok: false, ast: null, error: '空表达式', expr: '' };
  if (expr.length > MAX_EXPR_LEN) return { ok: false, ast: null, error: '表达式长度超出限制', expr: expr.slice(0, 64) };
  if (astCache.has(expr)) return astCache.get(expr);
  const tokRes = tokenize(expr);
  const p = tokRes.ok ? parseTokens(tokRes.tokens) : { ok: false, error: tokRes.error };
  const compiled = p.ok ? { ok: true, ast: p.ast, error: '', expr } : { ok: false, ast: null, error: p.error, expr };
  if (astCache.size >= MAX_CACHE) astCache.delete(astCache.keys().next().value);
  astCache.set(expr, compiled);
  return compiled;
}

function finiteOrWarn(val, msg, warnings) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const num = typeof val === 'boolean' ? (val ? 1 : 0) : (typeof val === 'string' && val.trim() !== '' ? Number(val) : NaN);
  if (Number.isFinite(num)) return num;
  warnings.push(msg);
  return 0;
}

function isTruthyVal(val) {
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return Boolean(s && s !== '0' && s !== 'false' && s !== 'off' && s !== 'no');
  }
  return Boolean(val);
}

function valuesEqual(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-12;
  const sa = String(a ?? '').trim();
  const sb = String(b ?? '').trim();
  if (sa.toLowerCase() === sb.toLowerCase()) return true;
  if (sa !== '' && sb !== '') {
    const na = Number(sa);
    const nb = Number(sb);
    if (Number.isFinite(na) && Number.isFinite(nb)) return Math.abs(na - nb) < 1e-12;
  }
  return false;
}

function compareWithAliases(leftNode, rightNode, lVal, rVal, varAliases) {
  if (valuesEqual(lVal, rVal)) return true;
  if (varAliases && leftNode?.kind === 'var') {
    const list = varAliases.get(leftNode.name);
    if (list && list.some(cand => valuesEqual(cand, rVal))) return true;
  }
  if (varAliases && rightNode?.kind === 'var') {
    const list = varAliases.get(rightNode.name);
    if (list && list.some(cand => valuesEqual(cand, lVal))) return true;
  }
  return false;
}

function evalNode(node, vars, warnings, varAliases) {
  if (!node) return 0;
  if (node.kind === 'num' || node.kind === 'str') return node.value;
  if (node.kind === 'var') {
    if (!vars || !Object.prototype.hasOwnProperty.call(vars, node.name)) {
      warnings.push(`未知变量 "${node.name}"，已回退为 0`);
      return 0;
    }
    const raw = vars[node.name];
    if (typeof raw === 'boolean') return raw ? 1 : 0;
    if (typeof raw === 'number') return finiteOrWarn(raw, `变量 "${node.name}" 数值无效，已回退为 0`, warnings);
    if (typeof raw === 'string') return raw;
    return finiteOrWarn(Number(raw), `变量 "${node.name}" 数值无效，已回退为 0`, warnings);
  }
  if (node.kind === 'unary') {
    const v = evalNode(node.arg, vars, warnings, varAliases);
    if (node.op === '!') return isTruthyVal(v) ? 0 : 1;
    const n = finiteOrWarn(v, `一元运算 "${node.op}" 遇到非数值，已回退为 0`, warnings);
    return node.op === '-' ? -n : n;
  }
  if (node.kind === 'ternary') {
    return isTruthyVal(evalNode(node.cond, vars, warnings, varAliases))
      ? evalNode(node.whenTrue, vars, warnings, varAliases)
      : evalNode(node.whenFalse, vars, warnings, varAliases);
  }
  if (node.kind === 'call') {
    const fn = SAFE_FUNCS.get(node.name);
    if (!fn) {
      warnings.push(`不支持的函数 "${node.name}"，已回退为 0`);
      return 0;
    }
    const args = node.args.map(a => finiteOrWarn(evalNode(a, vars, warnings, varAliases), `函数 ${node.name} 参数无效，已回退为 0`, warnings));
    return finiteOrWarn(fn(args), `函数 ${node.name} 结果非有限数，已回退为 0`, warnings);
  }
  if (node.op === '&&') return !isTruthyVal(evalNode(node.left, vars, warnings, varAliases)) ? 0 : (isTruthyVal(evalNode(node.right, vars, warnings, varAliases)) ? 1 : 0);
  if (node.op === '||') return isTruthyVal(evalNode(node.left, vars, warnings, varAliases)) ? 1 : (isTruthyVal(evalNode(node.right, vars, warnings, varAliases)) ? 1 : 0);
  const lRaw = evalNode(node.left, vars, warnings, varAliases);
  const rRaw = evalNode(node.right, vars, warnings, varAliases);
  if (node.op === '==' || node.op === '!=') {
    const eq = compareWithAliases(node.left, node.right, lRaw, rRaw, varAliases);
    return (node.op === '==' ? eq : !eq) ? 1 : 0;
  }
  const l = finiteOrWarn(lRaw, `运算 "${node.op}" 左操作数无效，已回退为 0`, warnings);
  const r = finiteOrWarn(rRaw, `运算 "${node.op}" 右操作数无效，已回退为 0`, warnings);
  if (node.op === '/' || node.op === '%') {
    if (r === 0) {
      warnings.push(`${node.op === '/' ? '除法' : '取模'}遇到除零，已回退为 0`);
      return 0;
    }
    return finiteOrWarn(node.op === '/' ? l / r : l % r, '除法结果溢出，已回退为 0', warnings);
  }
  const out = NUM_BIN_OPS[node.op] ? NUM_BIN_OPS[node.op](l, r) : 0;
  return finiteOrWarn(out, `运算 "${node.op}" 结果溢出，已回退为 0`, warnings);
}

export function evalChartExpr(exprOrCompiled, vars = {}, opts = {}) {
  const compiled = exprOrCompiled && typeof exprOrCompiled === 'object' && 'ok' in exprOrCompiled
    ? exprOrCompiled
    : compileChartExpr(exprOrCompiled);
  if (!compiled.ok) return { value: 0, ok: false, warnings: [compiled.error || '表达式解析失败'] };
  const warnings = [];
  const raw = finiteOrWarn(evalNode(compiled.ast, vars, warnings, opts?.varAliases || null), '计算结果非有限数，已回退为 0', warnings);
  const ok = warnings.length === 0;
  return { value: ok ? raw : 0, ok, warnings };
}

export const evalChartExprValue = (exprOrCompiled, vars = {}, opts = {}) => evalChartExpr(exprOrCompiled, vars, opts).value;
export const clearChartExprCache = () => astCache.clear();
