// Expression parser + evaluator used by the answer checker, graphing, visuals and tools.
// Pure (no DOM).
//   parse(str)            -> AST (throws ExprError on bad input)
//   evaluate(ast, scope)  -> number (real)
//   evaluateC(ast, scope) -> { re, im } (complex arithmetic, used when "i" appears)
//   compile(str)          -> (scope) => number
//   evalStr(str, scope)   -> number
//   varsOf(ast)           -> ["x", "y"]  (free variables, constants excluded)
// AST nodes: { t:"num", v } { t:"var", n } { t:"bin", op:"+-*/^", a, b } { t:"neg", a }
//            { t:"fn", n, args:[...] } { t:"fact", a }
// Input is forgiving: implicit multiplication (2x, 3(x+1), (x+1)(x-2), xy, 2pi), unicode
// (× ÷ − · ² ³ √ π θ ≤), "sin x", "sin^2 x", "log(2, 8)", "e^x", "|x|", "5!".

export class ExprError extends Error {}

const FNS = new Set(["sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan", "arcsin", "arccos", "arctan",
  "sinh", "cosh", "tanh", "ln", "log", "exp", "sqrt", "cbrt", "root", "abs", "floor", "ceil", "round", "sign", "lg", "log10", "log2"]);
const CONSTS = new Set(["pi", "e", "i", "inf", "infinity", "tau"]);
// Multi-letter variable names kept whole (otherwise "xy" means x*y).
const NAMES = new Set(["theta", "alpha", "beta", "gamma", "lambda", "phi", "mu", "sigma", "omega", "delta", "rho", "tau"]);

const SUPER = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+" };
export function normalize(s) {
  s = String(s)
    .replace(/[−–—]/g, "-").replace(/[×✕✖·⋅∙]/g, "*").replace(/÷/g, "/").replace(/∕/g, "/")
    .replace(/π/g, "pi").replace(/θ/g, "theta").replace(/∞/g, "inf").replace(/√/g, "sqrt").replace(/∛/g, "cbrt")
    .replace(/[   ]/g, " ").replace(/\*\*/g, "^").replace(/[{]/g, "(").replace(/[}]/g, ")")
    .replace(/\[/g, "(").replace(/\]/g, ")");
  // superscripts -> ^(...)
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => "^(" + [...m].map((c) => SUPER[c]).join("") + ")");
  // half-width fraction characters
  s = s.replace(/½/g, "(1/2)").replace(/¼/g, "(1/4)").replace(/¾/g, "(3/4)").replace(/⅓/g, "(1/3)").replace(/⅔/g, "(2/3)");
  return s;
}

function tokenize(src) {
  const s = normalize(src);
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m || m[0] === ".") throw new ExprError("Unexpected '.'");
      // don't eat "e" as exponent when it's followed by a letter-ish context like "2e" (=2·e)
      let txt = m[0];
      if (m[2] && /^e[+-]?\d+$/i.test(m[2]) === false) txt = m[1];
      out.push({ k: "num", v: parseFloat(txt) });
      i += txt.length;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      const m = /^[a-zA-Z_]+/.exec(s.slice(i))[0];
      i += m.length;
      splitIdent(m.toLowerCase() === m ? m : m, out);
      continue;
    }
    if ("+-*/^(),|!".includes(c)) { out.push({ k: c }); i++; continue; }
    if (c === "=" || c === "<" || c === ">") throw new ExprError("Unexpected '" + c + "'");
    throw new ExprError("Unexpected '" + c + "'");
  }
  return out;
}
// "xsin" -> x, sin ; "pix" -> pi, x ; "ab" -> a, b ; "theta" kept
function splitIdent(word, out) {
  let w = word;
  while (w.length) {
    const lw = w.toLowerCase();
    let hit = null;
    for (const set of [FNS, CONSTS, NAMES]) for (const name of set) if (lw.startsWith(name) && (!hit || name.length > hit.length)) hit = name;
    // prefer longer function names: "arcsin" over "a" handled above; single letters otherwise
    if (hit && !(hit === "e" && lw.length > 1 && lw.startsWith("exp"))) {
      if (FNS.has(hit)) out.push({ k: "fn", v: hit });
      else if (CONSTS.has(hit)) out.push({ k: "const", v: hit });
      else out.push({ k: "var", v: hit });
      w = w.slice(hit.length);
    } else {
      out.push({ k: "var", v: w[0] });
      w = w.slice(1);
    }
  }
}

// Typed answers and calculator input are short: longer input and deeper
// nesting are refused (they used to take seconds or overflow the stack).
export const MAX_EXPR_LENGTH = 1000, MAX_EXPR_DEPTH = 200;
export function parse(str) {
  if (str == null || !String(str).trim()) throw new ExprError("Empty expression");
  if (String(str).length > MAX_EXPR_LENGTH) throw new ExprError("That's too long");
  const toks = tokenize(str);
  let p = 0, depth = 0;
  const guard = (f) => () => {
    if (++depth > MAX_EXPR_DEPTH) throw new ExprError("Too many brackets or signs in a row");
    try { return f(); } finally { depth--; }
  };
  const peek = () => toks[p];
  const eat = (k) => { const t = toks[p]; if (!t || t.k !== k) throw new ExprError(`Expected '${k}'`); p++; return t; };
  let absDepth = 0;

  const expr = guard(() => {
    let a = term();
    while (peek() && (peek().k === "+" || peek().k === "-")) {
      const op = toks[p++].k;
      a = { t: "bin", op, a, b: term() };
    }
    return a;
  });
  // Can the token start an implicit-multiplication factor?
  const startsFactor = (t) => t && (t.k === "num" || t.k === "var" || t.k === "const" || t.k === "fn" || t.k === "(" || (t.k === "|" && absDepth === 0));
  function term() {
    let a = unary();
    for (;;) {
      const t = peek();
      if (t && (t.k === "*" || t.k === "/")) { p++; a = { t: "bin", op: t.k, a, b: unary() }; }
      else if (startsFactor(t)) a = { t: "bin", op: "*", a, b: power() };
      else break;
    }
    return a;
  }
  const unary = guard(() => {
    const t = peek();
    if (t && t.k === "-") { p++; return { t: "neg", a: unary() }; }
    if (t && t.k === "+") { p++; return unary(); }
    return power();
  });
  const power = guard(() => {
    let base = postfix();
    if (peek() && peek().k === "^") {
      p++;
      const ex = unaryPow();
      return { t: "bin", op: "^", a: base, b: ex };
    }
    return base;
  });
  const unaryPow = guard(() => {
    const t = peek();
    if (t && t.k === "-") { p++; return { t: "neg", a: unaryPow() }; }
    if (t && t.k === "+") { p++; return unaryPow(); }
    return power();
  });
  function postfix() {
    let a = atom();
    while (peek() && peek().k === "!") { p++; a = { t: "fact", a }; }
    return a;
  }
  function atom() {
    const t = toks[p++];
    if (!t) throw new ExprError("Unexpected end");
    if (t.k === "num") return { t: "num", v: t.v };
    if (t.k === "var") return { t: "var", n: t.v };
    if (t.k === "const") return { t: "var", n: t.v === "infinity" ? "inf" : t.v };
    if (t.k === "(") { const e = expr(); eat(")"); return e; }
    if (t.k === "|") { absDepth++; const e = expr(); eat("|"); absDepth--; return { t: "fn", n: "abs", args: [e] }; }
    if (t.k === "fn") {
      let name = t.v;
      name = { arcsin: "asin", arccos: "acos", arctan: "atan", lg: "log10" }[name] || name;
      // sin^2(x) / sin^-1(x)
      let powEx = null;
      if (peek() && peek().k === "^") { p++; powEx = unaryPow(); }
      let args;
      if (peek() && peek().k === "(") {
        p++;
        args = [expr()];
        while (peek() && peek().k === ",") { p++; args.push(expr()); }
        eat(")");
      } else {
        // "sin x", "sin 2x", "ln x^2": argument is the following implicit product of non-function atoms
        let a = power();
        while (peek() && (peek().k === "num" || peek().k === "var" || peek().k === "const")) a = { t: "bin", op: "*", a, b: power() };
        args = [a];
      }
      if (name === "log" && args.length === 2) { name = "logb"; }
      if (name === "root" && args.length !== 2) throw new ExprError("root(n, x) needs two parts");
      let node = { t: "fn", n: name, args };
      if (powEx) {
        // sin^-1 x means arcsin
        if (powEx.t === "neg" && powEx.a.t === "num" && powEx.a.v === 1 && ["sin", "cos", "tan"].includes(name)) node = { t: "fn", n: "a" + name, args };
        else node = { t: "bin", op: "^", a: node, b: powEx };
      }
      return node;
    }
    throw new ExprError("Unexpected '" + t.k + "'");
  }
  const tree = expr();
  if (p < toks.length) throw new ExprError("Unexpected '" + (toks[p].k === "num" ? toks[p].v : toks[p].v || toks[p].k) + "'");
  return tree;
}

/* ------------------------------------------------------------ evaluation */

const fact = (n) => {
  if (n < 0 || !Number.isInteger(n)) return gamma(n + 1);
  if (n > 170) return Infinity; // 171! is past the largest number (and "1e20!" used to loop for ever)
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
};
function gamma(z) {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1;
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}
const RF = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, exp: Math.exp, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
};
// Odd roots of negatives are real: (-8)^(1/3) = -2.
function rpow(a, b) {
  if (a < 0 && !Number.isInteger(b)) {
    // b = p/q with q odd?
    for (let q = 3; q <= 15; q += 2) {
      const pnum = b * q;
      if (Math.abs(pnum - Math.round(pnum)) < 1e-9) {
        const r = Math.pow(-a, b);
        return Math.round(pnum) % 2 === 0 ? r : -r;
      }
    }
  }
  return Math.pow(a, b);
}

export function evaluate(n, scope = {}, opts = {}) {
  const deg = opts.deg;
  const toRad = (x) => (deg ? (x * Math.PI) / 180 : x);
  const fromRad = (x) => (deg ? (x * 180) / Math.PI : x);
  const ev = (n) => {
    switch (n.t) {
      case "num": return n.v;
      case "var": {
        if (n.n in scope) return Number(scope[n.n]);
        if (n.n === "pi") return Math.PI;
        if (n.n === "tau") return 2 * Math.PI;
        if (n.n === "e") return Math.E;
        if (n.n === "inf") return Infinity;
        if (n.n === "i") return NaN; // real evaluation of i is undefined
        throw new ExprError(`Unknown letter "${n.n}"`);
      }
      case "neg": return -ev(n.a);
      case "fact": return fact(ev(n.a));
      case "bin": {
        const a = ev(n.a), b = ev(n.b);
        switch (n.op) { case "+": return a + b; case "-": return a - b; case "*": return a * b; case "/": return a / b; case "^": return rpow(a, b); }
        break;
      }
      case "fn": {
        const args = n.args.map(ev);
        if (n.n === "logb") return Math.log(args[1]) / Math.log(args[0]);
        if (n.n === "root") return rpow(args[1], 1 / args[0]);
        if (n.n === "log" && args.length === 2) return Math.log(args[1]) / Math.log(args[0]);
        if (["sin", "cos", "tan", "sec", "csc", "cot"].includes(n.n)) return RF[n.n](toRad(args[0]));
        if (["asin", "acos", "atan"].includes(n.n)) return fromRad(RF[n.n](args[0]));
        const f = RF[n.n];
        if (!f) throw new ExprError("Unknown function " + n.n);
        return f(args[0]);
      }
    }
    throw new ExprError("Bad expression");
  };
  return ev(n);
}

/* complex evaluation (enough for answers like 3+4i, (1-2i)/(3+i), sqrt(-4)) */
const C = (re, im = 0) => ({ re, im });
const cadd = (a, b) => C(a.re + b.re, a.im + b.im);
const csub = (a, b) => C(a.re - b.re, a.im - b.im);
const cmul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const cexp = (a) => C(Math.exp(a.re) * Math.cos(a.im), Math.exp(a.re) * Math.sin(a.im));
const clog = (a) => C(Math.log(Math.hypot(a.re, a.im)), Math.atan2(a.im + 0, a.re));
function cpow(a, b) {
  if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
    let r = C(1), base = a, k = Math.abs(b.re);
    for (let i = 0; i < k; i++) r = cmul(r, base);
    return b.re < 0 ? cdiv(C(1), r) : r;
  }
  if (a.im === 0 && b.im === 0 && (a.re >= 0 || Number.isInteger(b.re))) return C(rpow(a.re, b.re));
  if (a.re === 0 && a.im === 0) return C(0);
  return cexp(cmul(b, clog(a)));
}
export function evaluateC(n, scope = {}) {
  const ev = (n) => {
    switch (n.t) {
      case "num": return C(n.v);
      case "var": {
        if (n.n in scope) { const v = scope[n.n]; return typeof v === "object" ? v : C(Number(v)); }
        if (n.n === "i") return C(0, 1);
        if (n.n === "pi") return C(Math.PI);
        if (n.n === "tau") return C(2 * Math.PI);
        if (n.n === "e") return C(Math.E);
        if (n.n === "inf") return C(Infinity);
        throw new ExprError(`Unknown letter "${n.n}"`);
      }
      case "neg": { const a = ev(n.a); return C(-a.re || 0, -a.im || 0); }
      case "fact": { const a = ev(n.a); return C(fact(a.re)); }
      case "bin": {
        const a = ev(n.a), b = ev(n.b);
        switch (n.op) { case "+": return cadd(a, b); case "-": return csub(a, b); case "*": return cmul(a, b); case "/": return cdiv(a, b); case "^": return cpow(a, b); }
        break;
      }
      case "fn": {
        const args = n.args.map(ev);
        const a = args[0];
        if (n.n === "sqrt") return a.im === 0 && a.re >= 0 ? C(Math.sqrt(a.re)) : cpow(a, C(0.5));
        if (n.n === "abs") return C(Math.hypot(a.re, a.im));
        if (n.n === "exp") return cexp(a);
        if (n.n === "ln" && (a.im !== 0 || a.re < 0)) return clog(a);
        if (args.every((z) => z.im === 0)) return C(evaluate({ t: "fn", n: n.n, args: args.map((z) => ({ t: "num", v: z.re })) }));
        throw new ExprError("Function " + n.n + " of a complex number");
      }
    }
    throw new ExprError("Bad expression");
  };
  return ev(n);
}

export function varsOf(ast) {
  const out = new Set();
  const walk = (n) => {
    if (!n) return;
    if (n.t === "var" && !CONSTS.has(n.n)) out.add(n.n);
    if (n.a) walk(n.a);
    if (n.b) walk(n.b);
    if (n.args) n.args.forEach(walk);
  };
  walk(ast);
  return [...out];
}
export const hasI = (ast) => {
  let f = false;
  const walk = (n) => { if (!n || f) return; if (n.t === "var" && n.n === "i") f = true; walk(n.a); walk(n.b); (n.args || []).forEach(walk); };
  walk(ast);
  return f;
};

export function compile(str, opts) {
  const ast = parse(str);
  return (scope = {}) => evaluate(ast, scope, opts);
}
export const evalStr = (str, scope = {}, opts) => evaluate(parse(str), scope, opts);

// Plain text of an AST (debugging / fallback display).
export function toText(n) {
  const prec = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };
  const go = (n, parent = 0) => {
    switch (n.t) {
      case "num": return String(n.v);
      case "var": return n.n;
      case "neg": return "-" + go(n.a, 3);
      case "fact": return go(n.a, 4) + "!";
      case "fn": return n.n + "(" + n.args.map((a) => go(a)).join(", ") + ")";
      case "bin": { const s = go(n.a, prec[n.op]) + (n.op === "*" ? "*" : n.op) + go(n.b, prec[n.op] + (n.op === "^" ? 0 : 1)); return prec[n.op] < parent ? "(" + s + ")" : s; }
    }
    return "?";
  };
  return go(n);
}
