/* Zero-eval safe recursive-descent math expression evaluator with AST cache (zero DOM). */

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

const BIN_OPS = Object.freeze({
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '>': (a, b) => (a > b ? 1 : 0),
  '<': (a, b) => (a < b ? 1 : 0),
  '>=': (a, b) => (a >= b ? 1 : 0),
  '<=': (a, b) => (a <= b ? 1 : 0),
  '==': (a, b) => (Math.abs(a - b) < 1e-12 ? 1 : 0),
  '!=': (a, b) => (Math.abs(a - b) >= 1e-12 ? 1 : 0)
});

const TOK_RE = /\s*(?:((?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(===|!==|>=|<=|==|!=|&&|\|\|)|([+\-*/%><!?:(),]))/y;
const astCache = new Map();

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
      const id = m[2];
      const isBool = id === 'true' || id === 'false';
      tokens.push(isBool ? { type: 'num', value: id === 'true' ? 1 : 0 } : { type: 'id', value: id });
    } else {
      const rawOp = m[3] || m[4];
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
  if (Number.isFinite(val)) return val;
  warnings.push(msg);
  return 0;
}

function evalNode(node, vars, warnings) {
  if (!node) return 0;
  if (node.kind === 'num') return node.value;
  if (node.kind === 'var') {
    if (!vars || !Object.prototype.hasOwnProperty.call(vars, node.name)) {
      warnings.push(`未知变量 "${node.name}"，已回退为 0`);
      return 0;
    }
    const raw = vars[node.name];
    const num = typeof raw === 'boolean' ? (raw ? 1 : 0) : Number(raw);
    return finiteOrWarn(num, `变量 "${node.name}" 数值无效，已回退为 0`, warnings);
  }
  if (node.kind === 'unary') {
    const v = evalNode(node.arg, vars, warnings);
    return node.op === '-' ? -v : (node.op === '!' ? (v === 0 ? 1 : 0) : v);
  }
  if (node.kind === 'ternary') {
    return evalNode(node.cond, vars, warnings) !== 0
      ? evalNode(node.whenTrue, vars, warnings)
      : evalNode(node.whenFalse, vars, warnings);
  }
  if (node.kind === 'call') {
    const fn = SAFE_FUNCS.get(node.name);
    if (!fn) {
      warnings.push(`不支持的函数 "${node.name}"，已回退为 0`);
      return 0;
    }
    return finiteOrWarn(fn(node.args.map(a => evalNode(a, vars, warnings))), `函数 ${node.name} 结果非有限数，已回退为 0`, warnings);
  }
  if (node.op === '&&') return evalNode(node.left, vars, warnings) === 0 ? 0 : (evalNode(node.right, vars, warnings) !== 0 ? 1 : 0);
  if (node.op === '||') return evalNode(node.left, vars, warnings) !== 0 ? 1 : (evalNode(node.right, vars, warnings) !== 0 ? 1 : 0);
  const l = evalNode(node.left, vars, warnings);
  const r = evalNode(node.right, vars, warnings);
  if (node.op === '/' || node.op === '%') {
    if (r === 0) {
      warnings.push(`${node.op === '/' ? '除法' : '取模'}遇到除零，已回退为 0`);
      return 0;
    }
    return finiteOrWarn(node.op === '/' ? l / r : l % r, '除法结果溢出，已回退为 0', warnings);
  }
  const out = BIN_OPS[node.op] ? BIN_OPS[node.op](l, r) : 0;
  return finiteOrWarn(out, `运算 "${node.op}" 结果溢出，已回退为 0`, warnings);
}

export function evalChartExpr(exprOrCompiled, vars = {}) {
  const compiled = exprOrCompiled && typeof exprOrCompiled === 'object' && 'ok' in exprOrCompiled
    ? exprOrCompiled
    : compileChartExpr(exprOrCompiled);
  if (!compiled.ok) return { value: 0, ok: false, warnings: [compiled.error || '表达式解析失败'] };
  const warnings = [];
  const raw = finiteOrWarn(evalNode(compiled.ast, vars, warnings), '计算结果非有限数，已回退为 0', warnings);
  const ok = warnings.length === 0;
  return { value: ok ? raw : 0, ok, warnings };
}

export const evalChartExprValue = (exprOrCompiled, vars = {}) => evalChartExpr(exprOrCompiled, vars).value;
export const clearChartExprCache = () => astCache.clear();
