// Safe maths expression parser and evaluator (no eval, no Function()).
//   evaluate("2(3+4)^2 / 7", { angle: "deg", vars: { ans: 1 } })  → 14
//   const f = compile("sin(x)^2 + x/3"); f({ x: 1 })
// Supports + - * / ^ (right assoc), unary minus (-2^2 = -4), postfix ! and %,
// implicit multiplication (2x, 2(3), (1)(2), 3pi, 2sin(x)), unicode × ÷ − π √,
// functions, constants, variables and "mod".

export const FUNCS = {
  sin: (x, a) => Math.sin(toRad(x, a)), cos: (x, a) => Math.cos(toRad(x, a)), tan: (x, a) => Math.tan(toRad(x, a)),
  asin: (x, a) => fromRad(Math.asin(x), a), acos: (x, a) => fromRad(Math.acos(x), a), atan: (x, a) => fromRad(Math.atan(x), a),
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp,
  ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, trunc: Math.trunc, sign: Math.sign,
  fact: (x) => factorial(x),
};
// Multi-argument functions (receive an array).
export const FUNCS_N = {
  min: (a) => Math.min(...a), max: (a) => Math.max(...a), hypot: (a) => Math.hypot(...a),
  pow: (a) => Math.pow(a[0], a[1]), mod: (a) => mod(a[0], a[1]), root: (a) => nthRoot(a[0], a[1]),
  nCr: (a) => nCr(a[0], a[1]), nPr: (a) => nPr(a[0], a[1]), atan2: (a, ang) => fromRad(Math.atan2(a[0], a[1]), ang),
  avg: (a) => a.reduce((s, x) => s + x, 0) / a.length, sum: (a) => a.reduce((s, x) => s + x, 0),
  gcd: (a) => a.reduce(gcd), lcm: (a) => a.reduce((x, y) => Math.abs(x * y) / gcd(x, y)),
  logb: (a) => Math.log(a[0]) / Math.log(a[1]),
};
export const CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2, inf: Infinity };

function toRad(x, a) { return a === "deg" ? (x * Math.PI) / 180 : a === "grad" ? (x * Math.PI) / 200 : x; }
function fromRad(x, a) { return a === "deg" ? (x * 180) / Math.PI : a === "grad" ? (x * 200) / Math.PI : x; }
function mod(a, b) { return ((a % b) + b) % b; }
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }
function nthRoot(x, n) { return x < 0 && n % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n); }
export function factorial(n) {
  if (n < 0 || !Number.isFinite(n)) return NaN;
  if (Number.isInteger(n)) { if (n > 170) return Infinity; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
  return gamma(n + 1);
}
// Lanczos approximation, for non-integer factorials.
function gamma(z) {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}
// Both stop as soon as the result overflows, so nCr(1e15, 5e14) doesn't freeze.
function nCr(n, r) { if (!Number.isFinite(n) || !Number.isFinite(r)) return NaN; if (r < 0 || r > n) return 0; r = Math.min(r, n - r); let x = 1; for (let i = 1; i <= r; i++) { x = (x * (n - r + i)) / i; if (x === Infinity) return Infinity; } return Math.round(x); }
function nPr(n, r) { if (!Number.isFinite(n) || !Number.isFinite(r)) return NaN; if (r < 0 || r > n) return 0; let x = 1; for (let i = 0; i < r; i++) { x *= n - i; if (x === Infinity || x === 0) return x; } return x; }

export class ExprError extends Error {}

/* -------------------------------------------------------------- tokenizer */
export function tokenize(src) {
  const s = String(src).replace(/[×✕]/g, "*").replace(/[÷]/g, "/").replace(/[−–]/g, "-").replace(/π/g, "pi").replace(/√/g, " sqrt ").replace(/τ/g, "tau").replace(/\*\*/g, "^");
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(?:\d[\d_]*\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m || m[0] === ".") throw new ExprError("Unexpected '.'");
      out.push({ t: "num", v: parseFloat(m[0].replace(/_/g, "")) });
      i += m[0].length; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(s.slice(i));
      out.push({ t: "id", v: m[0] });
      i += m[0].length; continue;
    }
    if ("+-*/^%!(),".includes(c)) { out.push({ t: c }); i++; continue; }
    throw new ExprError(`Unexpected '${c}'`);
  }
  return out;
}

/* ----------------------------------------------------------------- parser */
// Grammar (lowest to highest):
//   expr   := term (("+"|"-") term)*
//   term   := unary (("*"|"/"|"mod") unary | implicit unary)*
//   unary  := ("-"|"+") unary | power
//   power  := postfix ("^" unary)?
//   postfix:= primary ("!"|"%")*
//   primary:= num | id | id "(" args ")" | "(" expr ")"
export function parse(src) {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const eat = (t) => { const k = toks[p]; if (!k || k.t !== t) throw new ExprError(k ? `Expected '${t}'` : "Unexpected end"); p++; return k; };
  const startsPrimary = (k) => k && (k.t === "num" || k.t === "(" || (k.t === "id" && k.v !== "mod"));

  function expr() {
    let n = term();
    while (peek() && (peek().t === "+" || peek().t === "-")) { const op = toks[p++].t; n = { op, a: n, b: term() }; }
    return n;
  }
  function term() {
    let n = unary();
    for (;;) {
      const k = peek();
      if (k && (k.t === "*" || k.t === "/")) { p++; n = { op: k.t, a: n, b: unary() }; }
      else if (k && k.t === "id" && k.v === "mod") { p++; n = { op: "mod", a: n, b: unary() }; }
      else if (startsPrimary(k)) n = { op: "*", a: n, b: power() }; // implicit multiplication
      else return n;
    }
  }
  function unary() {
    const k = peek();
    if (k && k.t === "-") { p++; return { op: "neg", a: unary() }; }
    if (k && k.t === "+") { p++; return unary(); }
    return power();
  }
  function power() {
    const base = postfix();
    if (peek() && peek().t === "^") { p++; return { op: "^", a: base, b: unary() }; }
    return base;
  }
  function postfix() {
    let n = primary();
    while (peek() && (peek().t === "!" || peek().t === "%")) { const op = toks[p++].t; n = { op, a: n }; }
    return n;
  }
  function primary() {
    const k = toks[p++];
    if (!k) throw new ExprError("Unexpected end");
    if (k.t === "num") return { num: k.v };
    if (k.t === "(") { const n = expr(); if (peek() && peek().t === ")") p++; return n; } // forgive a missing ")" at the end
    if (k.t === "id") {
      const name = k.v;
      if (peek() && peek().t === "(" && (FUNCS[name] || FUNCS_N[name])) {
        p++;
        const args = [];
        if (peek() && peek().t !== ")") { args.push(expr()); while (peek() && peek().t === ",") { p++; args.push(expr()); } }
        if (peek() && peek().t === ")") p++;
        return { fn: name, args };
      }
      // "sin x", "sqrt 2" without parentheses: applies to the next power term.
      if (FUNCS[name] && startsPrimary(peek())) return { fn: name, args: [power()] };
      if (FUNCS[name] || FUNCS_N[name]) throw new ExprError(`${name}() needs a value`);
      return { id: name };
    }
    throw new ExprError(`Unexpected '${k.t}'`);
  }
  if (!toks.length) throw new ExprError("Empty");
  const tree = expr();
  if (p < toks.length) throw new ExprError(`Unexpected '${toks[p].v ?? toks[p].t}'`);
  return tree;
}

/* -------------------------------------------------------------- evaluator */
export function evalTree(n, env = {}) {
  const angle = env.angle || "rad";
  const vars = env.vars || {};
  const ev = (n) => {
    if ("num" in n) return n.num;
    if ("id" in n) {
      if (n.id in vars) return Number(vars[n.id]);
      if (n.id in CONSTS) return CONSTS[n.id];
      throw new ExprError(`Unknown name '${n.id}'`);
    }
    if (n.fn) {
      const args = n.args.map(ev);
      if (FUNCS[n.fn]) { if (args.length !== 1) throw new ExprError(`${n.fn}() takes one value`); return FUNCS[n.fn](args[0], angle); }
      if (!args.length) throw new ExprError(`${n.fn}() needs values`);
      return FUNCS_N[n.fn](args, angle);
    }
    const a = ev(n.a);
    switch (n.op) {
      case "neg": return -a;
      case "!": return factorial(a);
      case "%": return a / 100;
      // Phone-calculator percentages: 200 + 10% = 220, 50 - 20% = 40.
      case "+": return n.b.op === "%" ? a + a * ev(n.b) : a + ev(n.b);
      case "-": return n.b.op === "%" ? a - a * ev(n.b) : a - ev(n.b);
      case "*": return a * ev(n.b);
      case "/": return a / ev(n.b);
      case "mod": return mod(a, ev(n.b));
      case "^": return Math.pow(a, ev(n.b));
    }
    throw new ExprError("Bad expression");
  };
  return ev(n);
}

export function evaluate(src, env) { return evalTree(parse(src), env); }
export function compile(src, env = {}) {
  const tree = parse(src);
  return (vars) => evalTree(tree, { ...env, vars: { ...(env.vars || {}), ...vars } });
}
// Names used by an expression that aren't functions/constants (e.g. ["x"]).
export function freeVars(src) {
  const seen = new Set();
  const walk = (n) => { if (!n) return; if ("id" in n && !(n.id in CONSTS)) seen.add(n.id); if (n.args) n.args.forEach(walk); walk(n.a); walk(n.b); };
  walk(parse(src));
  return [...seen];
}

// Calculator-style number display: up to `digits` significant digits, no float noise.
export function formatNumber(x, digits = 12) {
  if (typeof x !== "number") return String(x);
  if (Number.isNaN(x)) return "Not a number";
  if (!Number.isFinite(x)) return x > 0 ? "∞" : "-∞";
  if (x === 0) return "0";
  const ax = Math.abs(x);
  if (ax >= 1e15 || ax < 1e-9) return x.toExponential(Math.min(digits - 1, 10)).replace(/\.?0+e/, "e").replace("e+", "e");
  return String(parseFloat(x.toPrecision(digits)));
}
