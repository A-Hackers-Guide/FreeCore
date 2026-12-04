// Tests for the extra Computer science skills in subjects/cs/more.js (and more-*.js, glossary.js).
// Run from the app folder:  node --test tests/cs-more.test.mjs
// Every answer is recomputed independently from problem.data: programs are re-run by a separate
// interpreter, regexes with the JavaScript RegExp engine, spanning trees with Prim's algorithm,
// schedules / caches / page tables by fresh simulations, ciphers with BigInt-free bit maths, etc.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, SKILLS as ALL_SKILLS, GENERATORS as ALL_GENS, VISUALS } from "../subjects/cs/index.js";
import { SKILLS, GENERATORS } from "../subjects/cs/more.js";
import { SIZE_THEMES, ROUTINES_YOUNG, SILLY, GROUPS } from "../subjects/cs/more-young.js";
import { TMS } from "../subjects/cs/more-adv.js";
import { BANKS2, BANK2_INFO } from "../subjects/cs/more-banks.js";
import { GLOSSARY } from "../subjects/cs/glossary.js";
import { glossaryProblems } from "../engine/vocab.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const CORE_VISUALS = new Set(["shapes", "numberline", "bars", "table", "objects", "pattern", "graph", "tree"]);

/* ------------------------------------------------------------ answer shapes */
const NUM = (v, tol = 1e-9) => ({ kind: "num", expect: v, tol });
const TXT = (v) => ({ kind: "text", expect: String(v) });
const CH = (v) => ({ kind: "choice", expect: v });            // raw option (data.opts)
const IDX = (i) => ({ kind: "index", expect: i });           // choice index (no data.opts)
const LIST = (a) => ({ kind: "list", expect: a });
const TUP = (a) => ({ kind: "tuple", expect: a });
const ORD = (a) => ({ kind: "order", expect: a });
const r2 = (x) => Math.round(x * 100) / 100;
const pad = (x, w) => x.toString(2).padStart(w, "0");
const BIN = (x, w) => TXT(pad(x, w));

/* --------------------------------------------- second program interpreter */
function ev(e, env) {
  switch (e.k) {
    case "n": return e.v;
    case "s": return e.v;
    case "b": return e.v;
    case "v": assert.ok(e.n in env, `variable ${e.n} defined`); return env[e.n];
    case "op": {
      const a = ev(e.a, env), b = ev(e.b, env);
      switch (e.o) {
        case "+": return a + b; case "-": return a - b; case "*": return a * b;
        case "//": return Math.floor(a / b); case "%": return ((a % b) + b) % b;
        case "<": return a < b; case ">": return a > b; case "<=": return a <= b; case ">=": return a >= b;
        case "==": return a === b; case "!=": return a !== b;
        case "and": return a && b; case "or": return a || b;
      }
      throw new Error("op " + e.o);
    }
    case "not": return !ev(e.a, env);
  }
  throw new Error("expr " + e.k);
}
function exec(prog, env = {}, out = []) {
  for (const s of prog) {
    if (s.k === "set") env[s.n] = ev(s.e, env);
    else if (s.k === "print") out.push(ev(s.e, env));
    else if (s.k === "for") { for (let i = s.a; s.s > 0 ? i < s.b : i > s.b; i += s.s) { env[s.n] = i; exec(s.body, env, out); } }
    else if (s.k === "repeat") { for (let i = 0; i < s.n; i++) exec(s.body, env, out); }
    else if (s.k === "while") { let g = 0; while (ev(s.c, env)) { exec(s.body, env, out); assert.ok(++g < 1000, "loop ends"); } }
    else if (s.k === "if") { if (ev(s.c, env)) exec(s.then || s.body || [], env, out); else exec(s.else || [], env, out); }
    else throw new Error("stmt " + s.k);
  }
  return { env, out };
}

/* ------------------------------------------------------------ helpers */
const minPeriod = (seq) => { for (let p = 1; p <= seq.length; p++) if (seq.every((x, i) => i < p || x === seq[i - p])) return p; return seq.length; };
const expand = (prog) => prog.flatMap((t) => (typeof t === "string" ? [t] : Array.from({ length: t.rep }, () => expand(t.body)).flat()));
const shiftL = (c, k) => String.fromCharCode(65 + ((((c.charCodeAt(0) - 65 + k) % 26) + 26) % 26));
const ones = (s) => [...s].filter((c) => c === "1").length;
function sqlOk(row, w) {
  if (!w) return true;
  if (w.and) return w.and.every((x) => sqlOk(row, x));
  if (w.or) return w.or.some((x) => sqlOk(row, x));
  if (w.not) return !sqlOk(row, w.not);
  const v = row[w.col];
  return { "=": v === w.val, "!=": v !== w.val, "<": v < w.val, ">": v > w.val, "<=": v <= w.val, ">=": v >= w.val }[w.op];
}
const euclid = (a, b) => { let n = 0; while (b) { [a, b] = [b, a % b]; n++; } return { g: a, n }; };
function bsChecks(arr, t) { const c = []; let lo = 0, hi = arr.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; c.push(m); if (arr[m] === t) break; if (arr[m] < t) lo = m + 1; else hi = m - 1; } return c; }
function brackets(s) {
  const open = { ")": "(", "]": "[", "}": "{" }, st = []; let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if ("([{".includes(s[i])) { st.push(s[i]); depth = Math.max(depth, st.length); }
    else if (st.pop() !== open[s[i]]) return { ok: false, err: i + 1, depth };
  }
  return { ok: !st.length, err: st.length ? s.length + 1 : 0, depth };
}
const recFns = {
  sumDigits: (n) => [...String(n)].reduce((s, d) => s + +d, 0),
  countDown: (n) => (n <= 0 ? 0 : Math.ceil(n / 2)),
  power: (n) => 2 ** n,
  halve: (n) => { let c = 0; while (n > 1) { n = Math.floor(n / 2); c++; } return c; },
  fib: (n) => { let a = 0, b = 1; for (let i = 0; i < n; i++) [a, b] = [b, a + b]; return a; },
  tri: (n) => (n * (n + 1)) / 2,
  digits: (n) => n.toString(2),
};
const recCalls = {
  sumDigits: (n) => String(n).length,
  countDown: (n) => (n <= 0 ? 1 : Math.ceil(n / 2) + 1),
  power: (n) => n + 1,
  halve: (n) => recFns.halve(n) + 1,
  fib: (n) => 2 * recFns.fib(n + 1) - 1,
  tri: (n) => n,
  digits: (n) => n.toString(2).length,
};
function mergeTwo(a, b) { const out = []; let i = 0, j = 0, c = 0; while (i < a.length && j < b.length) { c++; out.push(a[i] <= b[j] ? a[i++] : b[j++]); } return { out: out.concat(a.slice(i), b.slice(j)), c, prefix: out }; }
function llOrder(nodes, head) { const m = new Map(nodes.map((x) => [x.addr, x])); const out = []; let c = head; while (c !== null) { const x = m.get(c); assert.ok(x, "address exists"); out.push(x); c = x.next; assert.ok(out.length <= nodes.length, "no cycle"); } return out; }
function lomutoMine(a0) { const a = a0.slice(), hi = a.length - 1, p = a[hi]; let i = -1; for (let j = 0; j < hi; j++) if (a[j] < p) { i++; [a[i], a[j]] = [a[j], a[i]]; } [a[i + 1], a[hi]] = [a[hi], a[i + 1]]; return { a, pos: i + 1 }; }
// BST as a sorted-structure: build with explicit nodes
function bst(vals) { let root = null; const ins = (t, v) => (t ? (v < t.v ? { ...t, l: ins(t.l, v) } : { ...t, r: ins(t.r, v) }) : { v, l: null, r: null }); for (const v of vals) root = ins(root, v); return root; }
function bstDel(t, v) { if (!t) return t; if (v < t.v) return { ...t, l: bstDel(t.l, v) }; if (v > t.v) return { ...t, r: bstDel(t.r, v) }; if (!t.l) return t.r; if (!t.r) return t.l; let s = t.r; while (s.l) s = s.l; return { v: s.v, l: t.l, r: bstDel(t.r, s.v) }; }
const pre = (t) => (t ? [t.v, ...pre(t.l), ...pre(t.r)] : []);
function evalB(e, env) { switch (e.k) { case "var": return !!env[e.n]; case "not": return !evalB(e.a, env); case "and": return evalB(e.a, env) && evalB(e.b, env); case "or": return evalB(e.a, env) || evalB(e.b, env); case "xor": return evalB(e.a, env) !== evalB(e.b, env); case "const": return !!e.v; } throw new Error("bool " + e.k); }
const equiv = (x, y, vs) => { for (let m = 0; m < 1 << vs.length; m++) { const env = Object.fromEntries(vs.map((v, i) => [v, (m >> i) & 1])); if (evalB(x, env) !== evalB(y, env)) return false; } return true; };
const ipN = (s) => s.split(".").reduce((a, o) => a * 256 + +o, 0);
const nIp = (n) => [3, 2, 1, 0].map((i) => Math.floor(n / 256 ** i) % 256).join(".");
function minHeap(vals, pops) {
  const h = [];
  for (const v of vals) { h.push(v); let i = h.length - 1; while (i && h[(i - 1) >> 1] > h[i]) { const p = (i - 1) >> 1; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
  for (let k = 0; k < pops; k++) { const last = h.pop(); if (!h.length) break; h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l] < h[m]) m = l; if (r < h.length && h[r] < h[m]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } }
  return h;
}
function huff(fr) { const q = fr.slice(); let tot = 0; while (q.length > 1) { q.sort((a, b) => b - a); const s = q.pop() + q.pop(); tot += s; q.push(s); } return tot; }
function prim(g) {
  const inT = new Set([g.nodes[0]]); let tot = 0;
  while (inT.size < g.nodes.length) {
    let best = null;
    for (const [a, b, w] of g.edges) if (inT.has(a) !== inT.has(b) && (!best || w < best[2])) best = [a, b, w];
    assert.ok(best, "graph connected"); tot += best[2]; inT.add(best[0]); inT.add(best[1]);
  }
  return tot;
}
function kruskalOrder(g) { const comp = Object.fromEntries(g.nodes.map((n) => [n, n])); const find = (x) => (comp[x] === x ? x : find(comp[x])); const out = []; for (const e of g.edges.slice().sort((a, b) => a[2] - b[2])) { const A = find(e[0]), B = find(e[1]); if (A !== B) { comp[A] = B; out.push(e); } } return out; }
function sched(procs, alg, q) {
  const n = procs.length, left = procs.map((p) => p.burst), fin = Array(n).fill(null);
  let t = 0;
  if (alg === "rr") {
    assert.ok(procs.every((p) => p.arr === 0), "RR: all arrive at 0");
    const Q = [...procs.keys()];
    while (Q.length) { const i = Q.shift(); const d = Math.min(q, left[i]); t += d; left[i] -= d; if (left[i]) Q.push(i); else fin[i] = t; }
  } else {
    while (fin.some((f) => f === null)) {
      const ready = [...procs.keys()].filter((i) => fin[i] === null && procs[i].arr <= t);
      if (!ready.length) { t = Math.min(...[...procs.keys()].filter((i) => fin[i] === null).map((i) => procs[i].arr)); continue; }
      const key = alg === "sjf" ? (i) => [procs[i].burst, i] : (i) => [procs[i].arr, i];
      ready.sort((a, b) => key(a)[0] - key(b)[0] || key(a)[1] - key(b)[1]);
      const i = ready[0]; t += procs[i].burst; fin[i] = t;
    }
  }
  return procs.reduce((s, p, i) => s + fin[i] - p.arr - p.burst, 0) / n;
}
function faults(refs, k, alg) { const mem = []; let f = 0; for (const p of refs) { const i = mem.indexOf(p); if (i >= 0) { if (alg === "lru") mem.push(...mem.splice(i, 1)); continue; } f++; if (mem.length === k) mem.shift(); mem.push(p); } return f; }
function tm(key, input) {
  const M = TMS[key], tape = new Map([...input].map((c, i) => [i, c])); let pos = 0, st = M.start, steps = 0;
  while (st !== "H") { const c = tape.get(pos) ?? "_"; const rule = M.rules[st][c]; assert.ok(rule, `rule for ${st}/${c}`); tape.set(pos, rule[0]); pos += rule[1] === "R" ? 1 : -1; st = rule[2]; assert.ok(++steps < 500); }
  const keys = [...tape.keys()].filter((k) => tape.get(k) !== "_").sort((a, b) => a - b);
  let out = ""; if (keys.length) for (let i = keys[0]; i <= keys[keys.length - 1]; i++) out += tape.get(i) ?? "_";
  return { out, steps };
}
function regexCount(pat, n) { const re = new RegExp(`^(?:${pat})$`); let c = 0; for (let m = 0; m < 1 << n; m++) { let s = ""; for (let i = 0; i < n; i++) s += (m >> i) & 1 ? "b" : "a"; if (re.test(s)) c++; } return c; }
const utf8 = (cp) => new TextEncoder().encode(String.fromCodePoint(cp)).length;

/* --------------------------------------------------------- independent solvers */
const SOLVE = {
  "cs.sizeOrder": (p, d) => { const list = SIZE_THEMES.find(([t]) => t === d.theme)[1]; const s = d.opts.slice().sort((a, b) => list.indexOf(a) - list.indexOf(b)); assert.ok(d.opts.every((o) => list.includes(o))); return ORD(d.big ? s.reverse() : s); },
  "cs.oddOne": (p, d) => {
    const cand = [];
    for (const attr of ["color", "shape"]) {
      const vals = d.items.map((x) => x[attr]);
      d.items.forEach((x, i) => { const rest = vals.filter((_, j) => j !== i); if (rest.every((v) => v === rest[0]) && x[attr] !== rest[0]) cand.push(i); });
    }
    assert.equal(new Set(cand).size, 1, `exactly one odd item ${JSON.stringify(d.items)}`);
    return IDX(cand[0]);
  },
  "cs.repeatDraw": (p, d) => NUM(d.pre + d.rep * (d.body + (d.inner ? d.inner.rep * d.inner.n : 0))),
  "cs.hopTrack": (p, d) => { let x = d.start; for (const m of d.moves) for (let i = 0; i < m.rep; i++) { x += m.d; assert.ok(x >= 0 && x <= d.max, "stays on track"); } return NUM(x); },
  "cs.wrongStep": (p, d) => {
    const steps = ROUTINES_YOUNG.find(([j]) => j === d.job)[1];
    if (d.mode === "extra") { const bad = d.shown.map((s, i) => (steps.includes(s) ? -1 : i)).filter((i) => i >= 0); assert.equal(bad.length, 1); assert.ok(SILLY.includes(d.shown[bad[0]])); assert.deepEqual(d.shown.filter((s) => steps.includes(s)), steps); return IDX(bad[0]); }
    assert.ok(d.opts.filter((o) => steps.includes(o)).length === 1, "only the missing step is from the routine");
    return CH(steps[d.miss]);
  },
  "cs.sortGroup": (p, d) => {
    if (d.item) { const gs = d.opts.filter((g) => GROUPS[g].includes(d.item)); assert.equal(gs.length, 1); return CH(gs[0]); }
    const its = d.opts.filter((o) => GROUPS[d.g].includes(o)); assert.equal(its.length, 1); return CH(its[0]);
  },
  "cs.lights": (p, d) => {
    if (d.bulbs) return NUM(d.bulbs.filter((b) => b === (d.askOn ? 1 : 0)).length);
    const per = minPeriod(d.seq); assert.ok(per <= d.seq.length / 2, "pattern repeats at least twice");
    return CH(d.seq[d.seq.length - per] ? "On" : "Off");
  },
  "cs.findLoop": (p, d) => { const per = minPeriod(d.seq); assert.equal(d.seq.length % per, 0); if (d.mode === "count") return NUM(d.seq.length / per); return CH({ rep: d.seq.length / per, unit: d.seq.slice(0, per) }); },
  "cs.compressLoop": (p, d) => { const hits = d.opts.filter((o) => JSON.stringify(expand(o)) === JSON.stringify(d.seq)); assert.equal(hits.length, 1, "exactly one option expands to the path"); return CH(hits[0]); },
  "cs.sortCards": (p, d) => ORD(d.opts.slice().sort((a, b) => (d.words ? (a < b ? -1 : 1) : (+a - +b) * (/biggest to/.test(d.rule) ? -1 : 1)))),
  "cs.dataChart": (p, d) => {
    const v = d.values, tot = v.reduce((a, b) => a + b, 0);
    if (d.kind === "most") { const x = d.most ? Math.max(...v) : Math.min(...v); assert.equal(v.filter((y) => y === x).length, 1); return CH(d.labels[v.indexOf(x)]); }
    if (d.kind === "read") { const ls = d.labels.filter((l) => p.q.includes(`**${l}**`)); assert.equal(ls.length, 1, p.q); return NUM(v[d.labels.indexOf(ls[0])]); }
    if (d.kind === "total") return NUM(tot);
    if (d.kind === "not") return NUM(tot - v[d.labels.findIndex((l) => p.q.includes(`choose ${l}?`))]);
    if (d.kind === "diff") { const ls = d.labels.filter((l) => p.q.includes(` ${l} `) || p.q.includes(` ${l}?`)); assert.equal(ls.length, 2, p.q); return NUM(Math.abs(v[d.labels.indexOf(ls[0])] - v[d.labels.indexOf(ls[1])])); }
    const ls = d.labels.filter((l) => p.q.includes(`chose ${l} `) || p.q.includes(` ${l}**`) || p.q.includes(`** ${l} `)); assert.equal(ls.length, 2, p.q);
    return NUM(v[d.labels.indexOf(ls[0])] + v[d.labels.indexOf(ls[1])]);
  },
  "cs.binaryCount": (p, d) => { const top = 2 ** d.w - 1; const v = { next: d.x + 1, gap: d.x + 1, before: d.x - 1, plus: d.x + (d.k || 0) }[d.kind]; assert.ok(v >= 0 && v <= top, "fits in w bits"); return BIN(v, d.w); },
  "cs.tableQuery": (p, d) => {
    const ok = (row, c) => (c.col === "age" ? (c.op === ">" ? row.age > c.val : row.age < c.val) : row[c.col] === c.val);
    return NUM(d.rows.filter((row) => (d.join === "or" ? d.conds.some((c) => ok(row, c)) : d.conds.every((c) => ok(row, c)))).length);
  },
  "cs.caesarLetter": (p, d) => (d.word ? TXT([...d.word].map((c) => shiftL(c, d.k)).join("")) : TXT(shiftL(d.ch, d.k * d.dir))),
  "cs.swapTrace": (p, d) => NUM(exec(d.prog).env[d.ask]),
  "cs.flowchart": (p, d) => {
    const cond = (x) => (d.cond.op === "even" ? x % 2 === 0 : d.cond.op === ">" ? x > d.cond.t : x < d.cond.t);
    const app = (o, x) => ({ "+": x + o.k, "-": x - o.k, "*": x * o.k, "//": Math.floor(x / o.k) }[o.op]);
    let x = d.start, passes = 0;
    if (d.mode === "times") { for (let i = 0; i < d.R; i++) x = app(cond(x) ? d.yes : d.no, x); return NUM(x); }
    while (x <= d.goal) { x = app(cond(x) ? d.yes : d.no, x); passes++; assert.ok(passes < 100); }
    return NUM(d.askPasses ? passes : x);
  },
  "cs.imgPixels": (p, d) => { const px = d.w * d.h; if (d.ask === "pixels") return NUM(px); const bpp = d.bpp || Math.ceil(Math.log2(d.cols)); return NUM(d.ask === "bytes" ? (px * bpp) / 8 : px * bpp); },
  "cs.parity": (p, d) => {
    if (d.b !== undefined) return NUM((ones(d.b) + (d.odd ? 1 : 0)) % 2);
    if (d.kind === "bytes") { const bad = d.opts.filter((o) => ones(o) % 2 === 1); assert.equal(bad.length, 1); return CH(bad[0]); }
    const rows = d.grid.map((r, i) => (r.reduce((a, b) => a + b, 0) + d.rowP[i]) % 2).map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
    const cols = d.grid[0].map((_, j) => (d.grid.reduce((a, r) => a + r[j], 0) + d.colP[j]) % 2).map((x, j) => (x ? j : -1)).filter((j) => j >= 0);
    assert.equal(rows.length, 1); assert.equal(cols.length, 1);
    return TUP([rows[0] + 1, cols[0] + 1]);
  },
  "cs.decisionTree": (p, d) => { let t = d.tree; while (t.q) t = (t.q.f === "fragile" ? d.item.fragile : d.item[t.q.f] > t.q.t) ? t.yes : t.no; return CH(t.leaf); },
  "cs.loopRuns": (p, d) => NUM(exec(d.prog).out.length),
  "cs.listIndex": (p, d) => {
    const a = d.list.slice();
    for (const o of d.ops) { if (o.op === "add") a.push(o.x); else if (o.op === "remove") a.splice(o.i, 1); else a.splice(o.i, 0, o.x); }
    const k = d.ask.k; if (k === "len") return NUM(a.length);
    if (k === "last") return NUM(a.length - 1 + d.base);
    return TXT(k === "item" ? a[d.ask.i] : a.at(d.ask.i));
  },
  "cs.checkDigit": (p, d) => {
    const wsum = (ds) => ds.reduce((s, x, i) => s + x * (i % 2 ? 3 : 1), 0);
    if (d.rule === "sum") return NUM(d.ds.reduce((a, b) => a + b, 0) % 10);
    if (d.rule === "weighted") return NUM((10 - (wsum(d.ds) % 10)) % 10);
    const good = d.opts.filter((o) => { const ds = [...o].map(Number); return (wsum(ds.slice(0, -1)) + ds.at(-1)) % 10 === 0; });
    assert.equal(good.length, 1); return CH(good[0]);
  },
  "cs.strTrace": (p, d) => { let s = d.w; for (const o of d.ops) s = o.op === "slice" ? s.slice(o.i, o.j) : o.op === "add" ? s + o.x : o.op === "mul" ? s.repeat(o.k) : [...s].reverse().join(""); return d.askLen ? NUM(s.length) : TXT(s); },
  "cs.strOrder": (p, d) => { const s = d.items.slice().sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); return p.a.kind === "order" ? ORD(s) : CH(s[0]); },
  "cs.hamming": (p, d) => { const h = (a, b) => [...a].filter((c, i) => c !== b[i]).length; if (d.codes) { let m = 99; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) m = Math.min(m, h(d.codes[i], d.codes[j])); return NUM(m); } return NUM(h(d.a, d.b)); },
  "cs.listOps": (p, d) => {
    const a = d.a0.slice();
    for (const o of d.ops) { if (o.op === "append") a.push(o.x); else if (o.op === "insert") a.splice(o.i, 0, o.x); else if (o.op === "remove") { const i = a.indexOf(o.x); assert.ok(i >= 0); a.splice(i, 1); } else if (o.op === "pop") a.splice(o.i ?? a.length - 1, 1); else if (o.op === "sort") a.sort((x, y) => x - y); else if (o.op === "reverse") a.reverse(); else throw new Error(o.op); }
    return d.askIdx === null ? LIST(a) : NUM(a.at(d.askIdx));
  },
  "cs.sql": (p, d) => {
    const Q = d.query, kept = d.rows.filter((r) => sqlOk(r, Q.where)), sum = kept.reduce((s, r) => s + r.score, 0);
    const teams = [...new Set(kept.map((r) => r.team))];
    switch (Q.sel) {
      case "count": return NUM(kept.length);
      case "sum": return NUM(sum);
      case "max": return NUM(Math.max(...kept.map((r) => r.score)));
      case "min": return NUM(Math.min(...kept.map((r) => r.score)));
      case "avg": return NUM(sum / kept.length);
      case "name": { const s = kept.slice().sort((a, b) => (Q.order === "DESC" ? b.score - a.score : a.score - b.score)); return TXT(s[Q.offset].name); }
      case "groupRows": return NUM(teams.length);
      case "groupCount": return NUM(kept.filter((r) => r.team === Q.team).length);
      case "groupSum": return NUM(kept.filter((r) => r.team === Q.team).reduce((s, r) => s + r.score, 0));
      case "having": return NUM(teams.filter((t) => kept.filter((r) => r.team === t).length >= Q.k).length);
    }
    throw new Error(Q.sel);
  },
  "cs.soundSize": (p, d) => { const bits = d.rate * d.depth * d.ch * d.secs; const v = { bits, bytes: bits / 8, kB: bits / 8000, MB: bits / 8e6 }[d.unit]; return NUM(r2(v), 0.006); },
  "cs.gcdTrace": (p, d) => {
    const { g, n } = euclid(d.a, d.b);
    if (d.kind === "gcd") return NUM(g); if (d.kind === "passes") return NUM(n); if (d.kind === "lcm") return NUM((d.a * d.b) / g);
    const bs = []; let a = d.a, b = d.b; while (b) { [a, b] = [b, a % b]; bs.push(b); } return LIST(bs);
  },
  "cs.bsearchMid": (p, d) => { const c = bsChecks(d.arr, d.target); return { first: NUM(c[0]), firstVal: NUM(d.arr[c[0]]), second: NUM(c[1]), list: LIST(c), absent: NUM(c.length) }[d.kind]; },
  "cs.brackets": (p, d) => { const b = brackets(d.s); if (d.ask === "ok") return CH(b.ok ? "Yes, balanced" : "No, not balanced"); if (d.ask === "depth") return NUM(b.depth); assert.ok(!b.ok); return NUM(b.err); },
  "cs.bitwise": (p, d) => {
    if (d.kind === "shift") return NUM(d.dir === "<<" ? d.x * 2 ** d.k : Math.floor(d.x / 2 ** d.k));
    if (d.kind === "shift2") return NUM(Math.floor((d.x * 2 ** d.k) / 2 ** d.k2));
    const m = 2 ** d.w - 1, f = { AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b, NOT: (a) => m - a }[d.op];
    let v = f(d.a, d.b); if (d.c !== undefined) v ^= d.c; return BIN(v, d.w);
  },
  "cs.recTrace": (p, d) => (d.calls ? NUM(recCalls[d.fn](d.arg)) : d.fn === "digits" ? TXT(recFns.digits(d.arg)) : NUM(recFns[d.fn](d.arg))),
  "cs.merge": (p, d) => {
    if (d.kind === "rounds") return NUM(Math.round(Math.log2(d.m)));
    if (d.kind === "round") { let cur = d.arr.slice(); for (let r = 0, s = 1; r < d.rounds; r++, s *= 2) { const nx = []; for (let i = 0; i < cur.length; i += 2 * s) nx.push(...cur.slice(i, i + 2 * s).sort((x, y) => x - y)); cur = nx; } return LIST(cur); }
    const m = mergeTwo(d.a, d.b);
    if (d.kind === "merge") { assert.deepEqual(m.out, [...d.a, ...d.b].sort((x, y) => x - y)); return LIST(m.out); }
    if (d.kind === "comps") return NUM(m.c);
    assert.ok(d.k <= m.c); return LIST(m.prefix.slice(0, d.k));
  },
  "cs.baseAny": (p, d) => (d.to === 10 ? NUM(d.x) : TXT(d.x.toString(d.to).toUpperCase())),
  "cs.growth": (p, d) => {
    if (d.kind === "ratioLog") return NUM(d.k + 1);
    if (d.kind === "ratio") return NUM(5 * { n: 2, n2: 4, n3: 8 }[d.f]);
    const n = d.nn, lg = Math.log2(n);
    return NUM({ n, log: lg, n2: n * n, nlog: n * lg, n3: n ** 3, exp: 2 ** n }[d.kind]);
  },
  "cs.linkedList": (p, d) => {
    const L = llOrder(d.nodes, d.head), vals = L.map((x) => x.val);
    if (d.kind === "len") return NUM(L.length);
    if (d.kind === "all") return LIST(vals);
    if (d.kind === "kth") return NUM(vals[d.k - 1]);
    if (d.kind === "delete") return d.ask === "list" ? LIST(vals.filter((_, i) => i !== d.di)) : L[d.di].next === null ? TXT("null") : NUM(L[d.di].next);
    return LIST([...vals.slice(0, d.ai + 1), d.newVal, ...vals.slice(d.ai + 1)]);
  },
  "cs.entropy": (p, d) => { if (d.kind === "pin") return NUM(Math.round(d.L * Math.log2(10) * 10) / 10, 0.06); if (d.kind === "guesses") return NUM(2 ** d.bits); return NUM(d.L * Math.log2(d.N)); },
  "cs.xorCipher": (p, d) => {
    if (d.kind === "enc") return BIN(d.p ^ d.k, d.w); if (d.kind === "dec") return BIN(d.c ^ d.k, d.w);
    if (d.kind === "key") return BIN(d.p ^ d.c, 8);
    return NUM(d.ch.charCodeAt(0) ^ d.k);
  },
  "cs.partition": (p, d) => { const r = lomutoMine(d.a); assert.ok(r.a.slice(0, r.pos).every((x) => x < r.a[r.pos]) && r.a.slice(r.pos + 1).every((x) => x >= r.a[r.pos])); return d.ask === "pos" ? NUM(r.pos) : LIST(r.a); },
  "cs.utf8": (p, d) => NUM(d.cps.reduce((s, c) => s + utf8(c), 0)),
  "cs.perceptron": (p, d) => {
    const tot = d.w.reduce((s, w, i) => s + w * d.x[i], 0) + d.b, out = tot > 0 ? 1 : 0;
    if (d.ask === "total") return NUM(tot); if (d.ask === "out") return NUM(out);
    assert.notEqual(out, d.target, "example is misclassified"); return NUM(d.w[0] + (d.target - out) * d.x[0]);
  },
  "cs.bstMore": (p, d) => {
    const t = bst(d.vals), s = d.vals.slice().sort((a, b) => a - b);
    switch (d.ask) {
      case "max": return NUM(s.at(-1)); case "min": return NUM(s[0]);
      case "leaves": { const c = (x) => (!x ? 0 : !x.l && !x.r ? 1 : c(x.l) + c(x.r)); return NUM(c(t)); }
      case "depth": { let x = t, k = 0; while (x.v !== d.v) { x = d.v < x.v ? x.l : x.r; k++; } return NUM(k); }
      case "succ": return NUM(s[s.indexOf(d.v) + 1]);
      case "delete": return LIST(pre(bstDel(t, d.v)));
    }
    throw new Error(d.ask);
  },
  "cs.equivExpr": (p, d) => { const ok = Object.entries(d.exprs).filter(([, e]) => equiv(e, d.target, d.vs)).map(([k]) => k); assert.equal(ok.length, 1, "exactly one equivalent option"); return CH(ok[0]); },
  "cs.subnet": (p, d) => {
    const size = 2 ** (32 - d.p), net = Math.floor(ipN(d.ip) / size) * size;
    if (d.kind === "net") return TXT(nIp(net)); if (d.kind === "bcast") return TXT(nIp(net + size - 1));
    return CH(Math.floor(ipN(d.other) / size) * size === net ? "Yes" : "No");
  },
  "cs.clock": (p, d) => {
    switch (d.kind) {
      case "cycle": return NUM(1 / d.f); case "cycles": return NUM(d.f * 1000 * d.us);
      case "time": return NUM(r2((d.ni * d.cpi) / d.f), 0.006);
      case "cpi": return NUM(d.ps.reduce((s, x, i) => s + (x / 100) * d.cs[i], 0), 1e-6);
      case "speedup": { const a = d.cA / d.fA, b = d.cB / d.fB; return NUM(r2(Math.max(a, b) / Math.min(a, b)), 0.006); }
    }
    throw new Error(d.kind);
  },
  "cs.heap": (p, d) => LIST(minHeap(d.vals, d.pops)),
  "cs.huffman": (p, d) => {
    const tot = huff(d.fr), count = d.fr.reduce((a, b) => a + b, 0);
    if (d.ask === "total") return NUM(tot); if (d.ask === "avg") return NUM(r2(tot / count), 0.006);
    return NUM(Math.ceil(Math.log2(d.fr.length)) * count - tot);
  },
  "cs.mst": (p, d) => { assert.equal(new Set(d.g.edges.map((e) => e[2])).size, d.g.edges.length, "distinct weights"); return d.ask === "total" ? NUM(prim(d.g)) : NUM(kruskalOrder(d.g)[2][2]); },
  "cs.topo": (p, d) => { const ok = d.opts.filter((o) => d.edges.every(([a, b]) => o.indexOf(a) < o.indexOf(b)) && new Set(o).size === o.length); assert.equal(ok.length, 1); return CH(ok[0]); },
  "cs.hashChain": (p, d) => {
    const T = Array.from({ length: d.m }, () => []); for (const k of d.keys) T[k % d.m].push(k);
    switch (d.kind) {
      case "bucket": return NUM(d.k % d.m); case "count": return NUM(T[d.b].length);
      case "longest": return NUM(Math.max(...T.map((c) => c.length))); case "empty": return NUM(T.filter((c) => !c.length).length);
      case "search": return NUM(T[d.k % d.m].indexOf(d.k) + 1);
    }
    throw new Error(d.kind);
  },
  "cs.modCrypto": (p, d) => {
    const pw = (b, e, m) => { let x = 1; for (let i = 0; i < e; i++) x = (x * b) % m; return x; };
    const inv = (a, m) => { for (let x = 1; x < m; x++) if ((a * x) % m === 1) return x; throw new Error("no inverse"); };
    switch (d.kind) {
      case "pow": return NUM(pw(d.b, d.e, d.m)); case "inv": return NUM(inv(d.e, d.phi));
      case "phi": return NUM((d.P - 1) * (d.Q - 1)); case "d": return NUM(inv(d.e, d.phi ?? (d.P - 1) * (d.Q - 1)));
      case "enc": return NUM(pw(d.m, d.e, d.n));
      case "dhA": return NUM(pw(d.g, d.a, d.P)); case "dhS": { const B = pw(d.g, d.b, d.P); const s = pw(B, d.a, d.P); assert.equal(s, pw(pw(d.g, d.a, d.P), d.b, d.P)); return NUM(s); }
    }
    throw new Error(d.kind);
  },
  "cs.kmeans": (p, d) => {
    const near = (P) => { const ds = d.cents.map((c) => (c[0] - P[0]) ** 2 + (c[1] - P[1]) ** 2); const m = Math.min(...ds); assert.equal(ds.filter((x) => x === m).length, 1, "no ties"); return ds.indexOf(m); };
    if (d.ask === "assign") return CH(`C${near(d.pts[0]) + 1}`);
    const mem = d.pts.filter((P) => near(P) === d.ci);
    if (d.ask === "count") return NUM(mem.length);
    return TUP([mem.reduce((s, P) => s + P[0], 0) / mem.length, mem.reduce((s, P) => s + P[1], 0) / mem.length]);
  },
  "cs.sched": (p, d) => NUM(r2(sched(d.procs, d.alg, d.q)), 0.006),
  "cs.cache": (p, d) => {
    if (d.kind === "amat") return NUM(r2(d.h + d.mr * d.pen), 1e-6);
    if (d.kind === "two") return NUM(r2(d.h1 + d.m1 * (d.h2 + d.m2 * d.mem)), 1e-6);
    return NUM(r2(((d.target - d.h) / d.pen) * 100), 1e-6);
  },
  "cs.paging": (p, d) => NUM(faults(d.refs, d.frames, d.alg)),
  "cs.pipeline": (p, d) => {
    const c = d.k + d.n - 1;
    switch (d.kind) { case "cycles": return NUM(c); case "diff": return NUM(d.k * d.n - c); case "speedup": return NUM(r2((d.k * d.n) / c), 0.006); case "ns": return NUM(c * d.ns, 1e-6); case "stall": return NUM(c + d.st); }
    throw new Error(d.kind);
  },
  "cs.regexCount": (p, d) => NUM(regexCount(d.pat, d.n)),
  "cs.turing": (p, d) => { const r = tm(d.key, d.input); return d.askSteps ? NUM(r.steps) : TXT(r.out); },
  "cs.concept2": (p, d) => { const it = BANKS2[d.bank][d.i]; return CH(it[1]); },
  "cs.vocab": (p, d) => { const t = GLOSSARY.find((g) => g.term === d.term); assert.ok(t, "term exists"); return null; },
};

/* ------------------------------------------------------------------ utils */
const stripCode = (s) => s.replace(/```[\s\S]*?```/g, "");
function textsOf(p) {
  const out = [["q", p.q], ...p.hints.map((h, i) => [`hint${i}`, h]), ...p.steps.map((s, i) => [`step${i}`, s])];
  if (p.choices) p.choices.forEach((c, i) => out.push([`choice${i}`, c]));
  if (p.a.display) out.push(["display", p.a.display]);
  if (p.unit) out.push(["unit", p.unit]);
  return out;
}
const BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => (stripCode(s).replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0;
const fencesOk = (s) => (s.match(/^```/gm) || []).length % 2 === 0 && !/```[\s\S]*?\$[\s\S]*?```/.test(s);
// A lone * outside code (not part of **bold**) would be read as italics markup.
const strayStar = (s) => /(^|[^*])\*(?!\*)/.test(stripCode(s).replace(/\*\*[^*]+?\*\*/g, "").replace(/\*[^*\s][^*]*?[^*\s]\*|\*[^*\s]\*/g, ""));
const codeLines = (s) => [...s.matchAll(/```\n([\s\S]*?)\n```/g)].flatMap((m) => m[1].split("\n"));
const norm = (s) => String(s).trim().toLowerCase();

let check = null, answerToInput = null;
try {
  const mod = await import("../engine/check.js");
  if (typeof mod.check === "function" && typeof mod.answerToInput === "function") { check = mod.check; answerToInput = mod.answerToInput; }
} catch { /* checker not available */ }

/* ------------------------------------------------------------------ tests */
const NEW_GENS = new Set(Object.keys(GENERATORS));

test("new skills are merged into the subject and well formed", () => {
  const cats = new Set(SUBJECT.categories.map((c) => c.id)), grades = new Set(GRADES.map((g) => g.id));
  const allIds = new Set(ALL_SKILLS.map((s) => s.id));
  assert.equal(allIds.size, ALL_SKILLS.length, "skill ids are unique across the subject");
  for (const s of SKILLS) {
    assert.ok(allIds.has(s.id), `${s.id} is merged into index.js`);
    assert.match(s.id, /^cs-/); assert.match(s.gen, /^cs\./);
    assert.ok(grades.has(s.grade), `${s.id} grade`); assert.ok(cats.has(s.category), `${s.id} category`);
    assert.ok(s.name && s.topic, `${s.id} name/topic`);
    assert.equal(ALL_GENS[s.gen], GENERATORS[s.gen], `${s.gen} is not shadowed by another generator`);
    assert.ok(s.gen in SOLVE, `${s.id} has an independent solver`);
    const G = GENERATORS[s.gen];
    const lesson = typeof G.lesson === "function" ? G.lesson(s.params || {}) : G.lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 80, `${s.id} lesson`);
    assert.ok(!BAD.test(lesson) && dollarsBalanced(lesson) && fencesOk(lesson), `${s.id} lesson text`);
    assert.ok(!strayStar(lesson), `${s.id} lesson has a stray * outside code`);
    const paras = lesson.split(/\n\n+/).filter((x) => !x.startsWith("```"));
    assert.ok(paras.length >= 2 && paras.length <= 7, `${s.id} lesson has 2-6 short paragraphs (${paras.length})`);
  }
  for (const id of NEW_GENS) assert.ok(SKILLS.some((s) => s.gen === id), `generator ${id} is used`);
  for (const g of GRADES) {
    const n = SKILLS.filter((s) => s.grade === g.id).length;
    assert.ok(n >= 8, `grade ${g.id} has >= 8 new skills (${n})`);
    assert.ok(ALL_SKILLS.filter((s) => s.grade === g.id).length >= 15, `grade ${g.id} has >= 15 skills`);
    assert.ok(SKILLS.filter((s) => s.grade === g.id && s.gen === "cs.vocab").length <= 1, `grade ${g.id}: at most one vocab skill`);
  }
  assert.ok(VISUALS["cs-lights"], "cs-lights visual merged");
  for (const t of Object.keys(VISUALS)) assert.ok(t.startsWith("cs-"), `visual ${t} prefixed`);
  const svg = VISUALS["cs-lights"]({ type: "cs-lights", bulbs: [1, 0, -1] });
  assert.ok(svg.startsWith("<svg") && !BAD.test(svg));
});

test("concept banks: big enough, one correct answer, clear distractors, a why", () => {
  for (const [k, bank] of Object.entries(BANKS2)) {
    assert.ok(bank.length >= 10, `bank ${k} has >= 10 items`);
    assert.ok(typeof BANK2_INFO[k] === "string" && BANK2_INFO[k].length > 80, `bank ${k} lesson`);
    const qs = new Set();
    for (const [q, c, w, why] of bank) {
      assert.ok(q && c && why && w.length >= 3, `bank ${k} item ${q}`);
      assert.ok(!qs.has(q), `bank ${k}: duplicate question ${q}`); qs.add(q);
      assert.ok(!w.includes(c), `bank ${k}: correct not among wrongs (${q})`);
      assert.equal(new Set(w).size, w.length, `bank ${k}: distinct wrongs (${q})`);
      for (const t of [q, c, why, ...w]) assert.ok(!BAD.test(t) && dollarsBalanced(t) && !strayStar(t), `bank ${k} text: ${t}`);
    }
  }
});

test("glossary: >= 120 original terms that pass the vocab checks", () => {
  assert.ok(GLOSSARY.length >= 120, `glossary size ${GLOSSARY.length}`);
  const cats = SUBJECT.categories.map((c) => c.id);
  assert.deepEqual(glossaryProblems(GLOSSARY, cats), []);
  const grades = new Set(GRADES.map((g) => g.id));
  for (const t of GLOSSARY) assert.ok(grades.has(t.grade) && cats.includes(t.cat), `${t.term} grade/cat`);
  for (const g of GRADES) assert.ok(GLOSSARY.filter((t) => t.grade === g.id).length >= 4, `glossary terms for grade ${g.id}`);
});

let maxCodeLine = 0, maxWhere = "";
for (const s of SKILLS) {
  test(`${s.id}: answers, shape and difficulty`, () => {
    const G = GENERATORS[s.gen], solve = SOLVE[s.gen], sigs = {};
    for (const level of LEVELS) {
      sigs[level] = new Set();
      const distinctQ = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = G.gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params || {});
        const where = `${s.id} L${level} seed ${seed}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), `${where}: q`);
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), `${where}: hints`);
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), `${where}: steps`);
        assert.ok(p.data && typeof p.data === "object", `${where}: data`);
        for (const [k, v] of Object.entries(p)) assert.notEqual(v, undefined, `${where}: undefined key ${k}`);
        for (const [k, t] of textsOf(p)) {
          assert.ok(!BAD.test(t), `${where}: bad text in ${k}: ${t}`);
          assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in ${k}: ${t}`);
          assert.ok(fencesOk(t), `${where}: code fences in ${k}`);
          assert.ok(!strayStar(t), `${where}: stray * outside code in ${k}: ${t}`);
          assert.ok(!t.includes("`") || /```/.test(t), `${where}: stray backtick in ${k}`);
        }
        for (const l of codeLines(p.q)) if (l.length > maxCodeLine) { maxCodeLine = l.length; maxWhere = `${where}: ${l}`; }
        if (p.visual) {
          const t = p.visual.type;
          assert.ok(CORE_VISUALS.has(t) || (t.startsWith("cs-") && VISUALS[t]), `${where}: visual type ${t}`);
          assert.ok(!/NaN|undefined/.test(JSON.stringify(p.visual)), `${where}: visual values`);
          if (VISUALS[t]) { const svg = VISUALS[t](p.visual); assert.ok(typeof svg === "string" && (svg.startsWith("<svg") || svg.startsWith("<div")) && !BAD.test(svg), `${where}: svg`); }
        }
        if (p.choices) {
          assert.ok(p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
          assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate labels ${p.choices}`);
          if ((s.grade === "prek" || s.grade === "k") && s.gen !== "cs.vocab") assert.ok(p.choices.length <= 4, `${where}: few choices for young learners`);
        }
        const sol = solve(p, p.data, s);
        if (sol === null) {
          // vocab: one correct choice, unique labels (checked above)
          assert.equal(p.a.kind, "choice"); assert.ok(p.a.index >= 0 && p.a.index < p.choices.length);
        } else if (sol.kind === "choice") {
          assert.equal(p.a.kind, "choice", `${where}: choice kind`);
          assert.equal(p.choices.length, p.data.opts.length);
          const keys = p.data.opts.map((o) => JSON.stringify(o)), want = JSON.stringify(sol.expect);
          assert.equal(new Set(keys).size, keys.length, `${where}: duplicate options`);
          assert.equal(keys.filter((k) => k === want).length, 1, `${where}: correct option exactly once (${want})`);
          assert.equal(keys[p.a.index], want, `${where}: index points to the correct option`);
        } else if (sol.kind === "index") {
          assert.equal(p.a.kind, "choice", `${where}: choice kind`);
          assert.equal(p.a.index, sol.expect, `${where}: index ${p.a.index} vs ${sol.expect}`);
        } else if (sol.kind === "num") {
          assert.equal(p.a.kind, "num", `${where}: num kind`);
          assert.ok(Number.isFinite(p.a.value), `${where}: finite`);
          assert.ok(Math.abs(p.a.value - sol.expect) <= sol.tol + 1e-9, `${where}: value ${p.a.value} vs ${sol.expect}`);
        } else if (sol.kind === "text") {
          assert.equal(p.a.kind, "text", `${where}: text kind`);
          assert.ok(p.a.accept.some((x) => norm(x) === norm(sol.expect)), `${where}: text ${JSON.stringify(p.a.accept)} vs ${sol.expect}`);
          assert.ok(p.a.accept.every((x) => x.length > 0 && !x.includes("$")), `${where}: accept strings`);
        } else if (sol.kind === "list" || sol.kind === "tuple") {
          assert.equal(p.a.kind, sol.kind, `${where}: ${sol.kind} kind`);
          assert.deepEqual(p.a.items.map((x) => x.value), sol.expect, `${where}: ${sol.kind}`);
        } else if (sol.kind === "order") {
          assert.equal(p.a.kind, "order");
          const o = p.a.order;
          assert.equal(o.length, p.choices.length); assert.equal(new Set(o).size, o.length);
          assert.deepEqual(o.map((i) => p.data.opts[i]), sol.expect, `${where}: order`);
        } else throw new Error("unknown solver kind " + sol.kind);
        if (check && seed <= 10) {
          const res = check(answerToInput(p.a), p.a);
          assert.ok(res && res.ok, `${where}: checker accepts canonical answer ${JSON.stringify(p.a)}`);
        }
        sigs[level].add(JSON.stringify(p.data));
        distinctQ.add(p.q + "|" + (p.choices || []).join("|") + "|" + JSON.stringify(p.visual || null));
      }
      assert.ok(distinctQ.size >= 3, `${s.id} L${level}: at least 3 distinct problems (${distinctQ.size})`);
    }
    assert.ok([...sigs[5]].some((x) => !sigs[1].has(x)), `${s.id}: level 5 problems differ from level 1`);
  });
}

test("code lines stay phone-sized", () => {
  assert.ok(maxCodeLine <= 40, `longest code line is ${maxCodeLine} characters (${maxWhere})`);
});

test("generators are deterministic for a seed", () => {
  for (const s of SKILLS) for (const level of [1, 3, 5]) {
    const a = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    const b = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    assert.deepEqual(a, b, `${s.id} L${level}`);
  }
});
