// FreeArithmetic CS: shared helpers + a tiny program AST with an interpreter and
// three renderers (pseudocode "blocks", Python-like "py", JavaScript-like "js").
// Pure ES module, no DOM. Generators build ASTs; answers come from run(), never eval.

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const L = (level, arr) => arr[clamp(level | 0, 1, arr.length) - 1];
export const sum = (a) => a.reduce((s, x) => s + x, 0);
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const num = (value, extra) => ({ kind: "num", value, ...(extra || {}) });
export const txt = (accept, extra) => ({ kind: "text", accept: Array.isArray(accept) ? accept : [accept], spell: true, ...(extra || {}) });
export const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];
export const code = (lines) => "```\n" + (Array.isArray(lines) ? lines.join("\n") : lines) + "\n```";
export const listAns = (arr) => ({ kind: "list", items: arr.map((v) => ({ kind: "num", value: v })) });

export function choice(r, correct, wrongs, n) {
  const key = (v) => JSON.stringify(v);
  const seen = new Set([key(correct)]), pool = [];
  for (const w of wrongs) { const k = key(w); if (!seen.has(k)) { seen.add(k); pool.push(w); } }
  const opts = [correct, ...r.shuffle(pool).slice(0, Math.max(1, n - 1))];
  r.shuffle(opts);
  return { opts, index: opts.findIndex((o) => key(o) === key(correct)) };
}
export function mc(r, { q, correct, wrongs, n = 4, label = (v) => String(v), hints, steps, data, ...extra }) {
  const { opts, index } = choice(r, correct, wrongs, n);
  return { q, a: { kind: "choice", index }, choices: opts.map(label), hints, steps, data: { ...data, correct, opts }, keypad: "choice", ...extra };
}
// Put items in order: choices are the shuffled items, answer order = indices in the right sequence.
export function orderQ(r, { q, items, hints, steps, data, ...extra }) {
  let perm = r.shuffle(items.map((_, i) => i));
  for (let k = 0; k < 5 && perm.every((v, i) => v === i) && items.length > 1; k++) perm = r.shuffle(perm);
  const opts = perm.map((i) => items[i]);
  const order = items.map((_, i) => perm.indexOf(i));
  return { q, a: { kind: "order", order }, choices: opts.map(String), hints, steps, data: { ...data, items, opts }, keypad: "choice", ...extra };
}
// Window through a list ordered easy -> hard.
export function pickWindow(r, level, arr) {
  const n = arr.length, w = Math.min(n, Math.max(3, Math.ceil(n * 0.55)));
  const start = Math.round((n - w) * (clamp(level, 1, 5) - 1) / 4);
  return start + r.int(0, w - 1);
}

/* ======================================================= program AST
   Expressions: {k:"n",v} {k:"s",v} {k:"b",v} {k:"v",n} {k:"op",o,a,b} {k:"not",a}
                {k:"len",a} {k:"idx",a,i} {k:"slice",a,i,j} {k:"up",a} {k:"call",f,args:[...]} {k:"list",items}
   Statements:  {k:"set",n,e} {k:"print",e} {k:"if",c,t:[..],f:[..]|null} {k:"for",n,a,b,s,body}
                {k:"forin",n,e,body} {k:"while",c,body} {k:"def",f,ps:[..],body} {k:"ret",e} {k:"push",n,e}
                {k:"seti",n,i,e}   (list item assignment)
   Integer maths only; "//" is floor division, "%" is used only with non-negative values.        */
export const E = {
  n: (v) => ({ k: "n", v }), s: (v) => ({ k: "s", v }), b: (v) => ({ k: "b", v }), v: (n) => ({ k: "v", n }),
  op: (o, a, b) => ({ k: "op", o, a, b }), not: (a) => ({ k: "not", a }), len: (a) => ({ k: "len", a }),
  idx: (a, i) => ({ k: "idx", a, i }), slice: (a, i, j) => ({ k: "slice", a, i, j }), up: (a) => ({ k: "up", a }),
  call: (f, ...args) => ({ k: "call", f, args }), list: (items) => ({ k: "list", items }),
};
export const S = {
  set: (n, e) => ({ k: "set", n, e }), print: (e) => ({ k: "print", e }), if: (c, t, f = null) => ({ k: "if", c, t, f }),
  for: (n, a, b, s, body) => ({ k: "for", n, a, b, s, body }), forin: (n, e, body) => ({ k: "forin", n, e, body }),
  while: (c, body) => ({ k: "while", c, body }), def: (f, ps, body) => ({ k: "def", f, ps, body }), ret: (e) => ({ k: "ret", e }),
  push: (n, e) => ({ k: "push", n, e }), seti: (n, i, e) => ({ k: "seti", n, i, e }),
};
const lit = (x) => typeof x === "number" ? E.n(x) : x;
export const inc = (n, by = 1) => S.set(n, E.op("+", E.v(n), lit(by)));

const fmtV = (v) => typeof v === "string" ? `"${v}"` : Array.isArray(v) ? "[" + v.map(fmtV).join(", ") + "]" : String(v);
class Ret { constructor(v) { this.v = v; } }
export function run(prog, limit = 5000, trace = null) {
  const out = [], funcs = {};
  const tr = (t) => { if (trace && trace.length < 400) trace.push(t); };
  let steps = 0;
  const tick = () => { if (++steps > limit) throw new Error("program too long"); };
  function ev(e, env) {
    switch (e.k) {
      case "n": case "s": case "b": return e.v;
      case "v": if (!(e.n in env)) throw new Error("unknown var " + e.n); return env[e.n];
      case "list": return e.items.map((x) => ev(x, env));
      case "not": return !ev(e.a, env);
      case "len": return ev(e.a, env).length;
      case "up": return String(ev(e.a, env)).toUpperCase();
      case "idx": { const a = ev(e.a, env); let i = ev(e.i, env); if (i < 0) i += a.length; if (i < 0 || i >= a.length) throw new Error("index"); return a[i]; }
      case "slice": return ev(e.a, env).slice(ev(e.i, env), ev(e.j, env));
      case "call": {
        const f = funcs[e.f]; if (!f) throw new Error("no func " + e.f);
        const local = {}; f.ps.forEach((p, i) => { local[p] = ev(e.args[i], env); });
        const sig = `${e.f}(${f.ps.map((p) => fmtV(local[p])).join(", ")})`;
        tr(`call ${sig}`);
        tick();
        try { exec(f.body, local); } catch (x) { if (x instanceof Ret) { tr(`${sig} returns ${fmtV(x.v)}`); return x.v; } throw x; }
        return null;
      }
      case "op": {
        const o = e.o;
        if (o === "and") return ev(e.a, env) && ev(e.b, env);
        if (o === "or") return ev(e.a, env) || ev(e.b, env);
        const a = ev(e.a, env), b = ev(e.b, env);
        switch (o) {
          case "+": return a + b; case "-": return a - b; case "*": return a * b;
          case "//": if (b === 0) throw new Error("div0"); return Math.floor(a / b);
          case "%": if (b === 0) throw new Error("div0"); return ((a % b) + b) % b;
          case "==": return a === b; case "!=": return a !== b; case "<": return a < b; case ">": return a > b;
          case "<=": return a <= b; case ">=": return a >= b;
        }
        throw new Error("op " + o);
      }
    }
    throw new Error("expr " + e.k);
  }
  function exec(list, env) {
    for (const s of list) {
      tick();
      switch (s.k) {
        case "set": env[s.n] = ev(s.e, env); tr(`${s.n} = ${fmtV(env[s.n])}`); break;
        case "print": out.push(ev(s.e, env)); tr(`print ${fmtV(out[out.length - 1])}`); break;
        case "push": env[s.n].push(ev(s.e, env)); tr(`${s.n} = ${fmtV(env[s.n])}`); break;
        case "seti": { const a = env[s.n]; let i = ev(s.i, env); if (i < 0) i += a.length; if (i < 0 || i >= a.length) throw new Error("index"); a[i] = ev(s.e, env); tr(`${s.n} = ${fmtV(a)}`); break; }
        case "if": if (ev(s.c, env)) exec(s.t, env); else if (s.f) exec(s.f, env); break;
        case "for": { const a = ev(lit(s.a), env), b = ev(lit(s.b), env), st = s.s || 1; for (let i = a; st > 0 ? i < b : i > b; i += st) { env[s.n] = i; tr(`${s.n} = ${i}`); exec(s.body, env); tick(); } break; }
        case "forin": { const arr = ev(s.e, env); for (const x of [...arr]) { env[s.n] = x; tr(`${s.n} = ${fmtV(x)}`); exec(s.body, env); } break; }
        case "while": { let g = 0; while (ev(s.c, env)) { if (++g > 200) throw new Error("loop"); exec(s.body, env); } break; }
        case "def": funcs[s.f] = s; break;
        case "ret": throw new Ret(ev(s.e, env));
        default: throw new Error("stmt " + s.k);
      }
    }
  }
  const env = {};
  exec(prog, env);
  return { out, env, steps };
}

/* ------------------------------------------------------------- renderers */
const PREC = { or: 1, and: 2, "==": 3, "!=": 3, "<": 3, ">": 3, "<=": 3, ">=": 3, "+": 4, "-": 4, "*": 5, "//": 5, "%": 5 };
function rx(e, L, parent = 0, right = false) {
  const q = (s) => `"${s}"`;
  switch (e.k) {
    case "n": return String(e.v);
    case "s": return q(e.v);
    case "b": return L === "py" ? (e.v ? "True" : "False") : (e.v ? "true" : "false");
    case "v": return e.n;
    case "list": return "[" + e.items.map((x) => rx(x, L)).join(", ") + "]";
    case "not": return L === "py" ? `not ${rx(e.a, L, 6)}` : L === "js" ? `!${wrapAtom(rx(e.a, L, 6), e.a)}` : `not ${rx(e.a, L, 6)}`;
    case "len": return L === "py" ? `len(${rx(e.a, L)})` : L === "js" ? `${rx(e.a, L, 9)}.length` : `length of ${rx(e.a, L, 9)}`;
    case "up": return L === "py" ? `${rx(e.a, L, 9)}.upper()` : `${rx(e.a, L, 9)}.toUpperCase()`;
    case "idx": return `${rx(e.a, L, 9)}[${rx(e.i, L)}]`;
    case "slice": return L === "py" ? `${rx(e.a, L, 9)}[${rx(e.i, L)}:${rx(e.j, L)}]` : `${rx(e.a, L, 9)}.slice(${rx(e.i, L)}, ${rx(e.j, L)})`;
    case "call": return `${e.f}(${e.args.map((x) => rx(x, L)).join(", ")})`;
    case "op": {
      const p = PREC[e.o];
      let o = e.o;
      if (L === "js") o = { and: "&&", or: "||", "==": "===", "!=": "!==" }[o] || o;
      if (L === "blocks") o = { "==": "=", "!=": "≠", "<=": "≤", ">=": "≥", "//": "div", "%": "mod" }[o] || o;
      let s;
      if (L === "js" && e.o === "//") s = `Math.floor(${rx(e.a, L)} / ${rx(e.b, L)})`;
      else s = `${rx(e.a, L, p)} ${o} ${rx(e.b, L, p, true)}`;
      if (L === "js" && e.o === "//") return s;
      return p < parent || (p === parent && right) ? `(${s})` : s;
    }
  }
  return "?";
}
const wrapAtom = (s, e) => (e.k === "op" ? `(${s})` : s);
export const renderExpr = (e, L) => rx(e, L);

export function render(prog, L) {
  const lines = [];
  const pad = (d) => " ".repeat(d * (L === "js" ? 2 : 4));
  const semi = L === "js" ? ";" : "";
  function blk(list, d) {
    for (const s of list) {
      const P = pad(d);
      switch (s.k) {
        case "set": {
          const isInc = s.e.k === "op" && s.e.a.k === "v" && s.e.a.n === s.n && (s.e.o === "+" || s.e.o === "-");
          if (L === "blocks") lines.push(P + (isInc && s.e.b.k === "n" ? `change ${s.n} by ${s.e.o === "-" ? -s.e.b.v : s.e.b.v}` : `set ${s.n} to ${rx(s.e, L)}`));
          else if (L === "js") lines.push(P + `${declared.has(s.n) ? "" : "let "}${s.n} = ${rx(s.e, L)};`);
          else lines.push(P + `${s.n} = ${rx(s.e, L)}`);
          declared.add(s.n);
          break;
        }
        case "print": lines.push(P + (L === "py" ? `print(${rx(s.e, L)})` : L === "js" ? `console.log(${rx(s.e, L)});` : `say ${rx(s.e, L)}`)); break;
        case "push": lines.push(P + (L === "py" ? `${s.n}.append(${rx(s.e, L)})` : L === "js" ? `${s.n}.push(${rx(s.e, L)});` : `add ${rx(s.e, L)} to ${s.n}`)); break;
        case "seti": lines.push(P + `${s.n}[${rx(s.i, L)}] = ${rx(s.e, L)}${semi}`); break;
        case "if": {
          if (L === "py") {
            lines.push(P + `if ${rx(s.c, L)}:`); blk(s.t, d + 1);
            let f = s.f;
            while (f && f.length === 1 && f[0].k === "if") { lines.push(P + `elif ${rx(f[0].c, L)}:`); blk(f[0].t, d + 1); f = f[0].f; }
            if (f) { lines.push(P + "else:"); blk(f, d + 1); }
          } else if (L === "js") {
            lines.push(P + `if (${rx(s.c, L)}) {`); blk(s.t, d + 1);
            let f = s.f;
            while (f && f.length === 1 && f[0].k === "if") { lines.push(P + `} else if (${rx(f[0].c, L)}) {`); blk(f[0].t, d + 1); f = f[0].f; }
            if (f) { lines.push(P + "} else {"); blk(f, d + 1); }
            lines.push(P + "}");
          } else {
            lines.push(P + `if ${rx(s.c, L)} then`); blk(s.t, d + 1);
            let f = s.f;
            while (f && f.length === 1 && f[0].k === "if") { lines.push(P + `else if ${rx(f[0].c, L)} then`); blk(f[0].t, d + 1); f = f[0].f; }
            if (f) { lines.push(P + "else"); blk(f, d + 1); }
            lines.push(P + "end if");
          }
          break;
        }
        case "for": {
          const st = s.s || 1, a = rx(lit(s.a), L), b = rx(lit(s.b), L);
          if (L === "py") lines.push(P + `for ${s.n} in range(${st === 1 && a === "0" ? b : `${a}, ${b}${st !== 1 ? `, ${st}` : ""}`}):`);
          else if (L === "js") lines.push(P + `for (let ${s.n} = ${a}; ${s.n} ${st > 0 ? "<" : ">"} ${b}; ${st === 1 ? `${s.n}++` : st === -1 ? `${s.n}--` : st > 0 ? `${s.n} += ${st}` : `${s.n} -= ${-st}`}) {`);
          else {
            const last = typeof s.b === "number" ? String(s.b - (st > 0 ? 1 : -1)) : `${b} - 1`;
            lines.push(P + `for ${s.n} from ${a} to ${last}${st !== 1 ? ` step ${st}` : ""}`);
          }
          declared.add(s.n);
          blk(s.body, d + 1);
          lines.push(...(L === "js" ? [P + "}"] : L === "blocks" ? [P + "end for"] : []));
          break;
        }
        case "forin":
          lines.push(P + (L === "py" ? `for ${s.n} in ${rx(s.e, L)}:` : L === "js" ? `for (const ${s.n} of ${rx(s.e, L)}) {` : `for each ${s.n} in ${rx(s.e, L)}`));
          blk(s.body, d + 1);
          if (L === "js") lines.push(P + "}"); else if (L === "blocks") lines.push(P + "end for");
          break;
        case "while":
          lines.push(P + (L === "py" ? `while ${rx(s.c, L)}:` : L === "js" ? `while (${rx(s.c, L)}) {` : `repeat while ${rx(s.c, L)}`));
          blk(s.body, d + 1);
          if (L === "js") lines.push(P + "}"); else if (L === "blocks") lines.push(P + "end repeat");
          break;
        case "def":
          lines.push(P + (L === "py" ? `def ${s.f}(${s.ps.join(", ")}):` : L === "js" ? `function ${s.f}(${s.ps.join(", ")}) {` : `function ${s.f}(${s.ps.join(", ")})`));
          blk(s.body, d + 1);
          if (L === "js") lines.push(P + "}"); else if (L === "blocks") lines.push(P + "end function");
          break;
        case "ret": lines.push(P + `return ${rx(s.e, L)}${semi}`); break;
      }
    }
  }
  const declared = new Set();
  blk(prog, 0);
  return lines;
}
export const LANG_NAME = { py: "Python-style", js: "JavaScript-style", blocks: "pseudocode" };
export const showVal = (v, L) => typeof v === "boolean" ? (L === "py" ? (v ? "True" : "False") : (v ? "true" : "false"))
  : Array.isArray(v) ? "[" + v.map((x) => showVal(x, L)).join(", ") + "]" : String(v);
