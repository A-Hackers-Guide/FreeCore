// Tests for subjects/cs (Computer science). Run from the app folder:  node --test tests/cs.test.mjs
// Every answer is recomputed independently from problem.data: programs are re-run by a separate
// AST -> JavaScript translation, grid puzzles by a separate simulator / BFS, graph distances by
// Floyd-Warshall, conversions with parseInt/toString, ciphers decoded back, and so on.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS, SKILLS, VISUALS } from "../subjects/cs/index.js";
import { BANKS } from "../subjects/cs/banks.js";
import { SKILLS as MORE, GENERATORS as MORE_GENS } from "../subjects/cs/more.js";
// Skills from more.js are checked by tests/cs-more.test.mjs; this file covers the original set.
const MORE_IDS = new Set(MORE.map((s) => s.id));
const OWN = SKILLS.filter((s) => !MORE_IDS.has(s.id));
import { BANK_ROUTINES } from "../subjects/cs/grid.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const CORE_VISUALS = new Set(["pattern", "scatter", "table", "graph", "tree"]);
const ANSWER_KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);

/* ======================================================= independent solvers */
// --- program AST -> JavaScript source (second interpreter) ---
let uid = 0;
function jsExpr(e) {
  switch (e.k) {
    case "n": return `(${e.v})`;
    case "s": return JSON.stringify(e.v);
    case "b": return e.v ? "true" : "false";
    case "v": return `E[${JSON.stringify(e.n)}]`;
    case "list": return `[${e.items.map(jsExpr).join(",")}]`;
    case "not": return `(!${jsExpr(e.a)})`;
    case "len": return `(${jsExpr(e.a)}).length`;
    case "up": return `String(${jsExpr(e.a)}).toUpperCase()`;
    case "idx": return `IDX(${jsExpr(e.a)}, ${jsExpr(e.i)})`;
    case "slice": return `(${jsExpr(e.a)}).slice(${jsExpr(e.i)}, ${jsExpr(e.j)})`;
    case "call": return `F_${e.f}(${e.args.map(jsExpr).join(",")})`;
    case "op": {
      const a = jsExpr(e.a), b = jsExpr(e.b);
      const m = { "+": "+", "-": "-", "*": "*", "==": "===", "!=": "!==", "<": "<", ">": ">", "<=": "<=", ">=": ">=", and: "&&", or: "||" };
      if (e.o === "//") return `Math.floor(${a} / ${b})`;
      if (e.o === "%") return `MOD(${a}, ${b})`;
      return `(${a} ${m[e.o]} ${b})`;
    }
  }
  throw new Error("expr " + e.k);
}
function jsStmts(list) {
  return list.map((s) => {
    switch (s.k) {
      case "set": return `E[${JSON.stringify(s.n)}] = ${jsExpr(s.e)};`;
      case "print": return `OUT.push(${jsExpr(s.e)});`;
      case "push": return `E[${JSON.stringify(s.n)}].push(${jsExpr(s.e)});`;
      case "seti": return `{ const A = E[${JSON.stringify(s.n)}]; let i = ${jsExpr(s.i)}; if (i < 0) i += A.length; A[i] = ${jsExpr(s.e)}; }`;
      case "if": return `if (${jsExpr(s.c)}) { ${jsStmts(s.t)} } ${s.f ? `else { ${jsStmts(s.f)} }` : ""}`;
      case "for": { const u = uid++, st = s.s || 1, a = typeof s.a === "number" ? String(s.a) : jsExpr(s.a), b = typeof s.b === "number" ? String(s.b) : jsExpr(s.b); return `{ const B${u} = ${b}; for (let I${u} = ${a}; ${st > 0 ? `I${u} < B${u}` : `I${u} > B${u}`}; I${u} += ${st}) { E[${JSON.stringify(s.n)}] = I${u}; ${jsStmts(s.body)} } }`; }
      case "forin": { const u = uid++; return `for (const X${u} of [...${jsExpr(s.e)}]) { E[${JSON.stringify(s.n)}] = X${u}; ${jsStmts(s.body)} }`; }
      case "while": return `while (${jsExpr(s.c)}) { if (++GUARD > 100000) throw new Error("loop"); ${jsStmts(s.body)} }`;
      case "def": return `function F_${s.f}(${s.ps.join(",")}) { const E = { ${s.ps.map((p) => `${JSON.stringify(p)}: ${p}`).join(", ")} }; ${jsStmts(s.body)} }`;
      case "ret": return `return ${jsExpr(s.e)};`;
    }
    throw new Error("stmt " + s.k);
  }).join("\n");
}
function runJS(prog) {
  const src = `const E = {}; const OUT = []; let GUARD = 0;\nconst IDX = (a, i) => { if (i < 0) i += a.length; if (i < 0 || i >= a.length) throw new Error("index"); return a[i]; };\nconst MOD = (a, b) => ((a % b) + b) % b;\n${jsStmts(prog)}\nreturn OUT;`;
  return new Function(src)();
}

// --- robot grid ---
const MV = { U: [0, 1], D: [0, -1], L: [-1, 0], R: [1, 0] };
const flat = (prog) => prog.flatMap((t) => (typeof t === "string" ? [t] : Array.from({ length: t.rep }, () => flat(t.body)).flat()));
function walk(d, moves) {
  const wall = new Set(d.walls.map((w) => w.join(",")));
  let [x, y] = d.start;
  for (const m of moves) { x += MV[m][0]; y += MV[m][1]; if (x < 1 || y < 1 || x > d.w || y > d.h || wall.has(x + "," + y)) return null; }
  return [x, y];
}
function gridDist(d, from, to) {
  const wall = new Set(d.walls.map((w) => w.join(",")));
  const dist = { [from.join(",")]: 0 }; let frontier = [from];
  for (let k = 1; frontier.length; k++) {
    const next = [];
    for (const [x, y] of frontier) for (const [dx, dy] of Object.values(MV)) {
      const nx = x + dx, ny = y + dy, key = nx + "," + ny;
      if (nx < 1 || ny < 1 || nx > d.w || ny > d.h || wall.has(key) || key in dist) continue;
      dist[key] = k; next.push([nx, ny]);
    }
    frontier = next;
  }
  return dist[to.join(",")];
}
function turtleRun(d) {
  const wall = new Set(d.walls.map((w) => w.join(",")));
  const H = ["N", "E", "S", "W"], step = { N: [0, 1], E: [1, 0], S: [0, -1], W: [-1, 0] };
  let h = H.indexOf(d.dir), [x, y] = d.start;
  for (const m of d.moves) {
    if (m === "R") h = (h + 1) % 4; else if (m === "L") h = (h + 3) % 4;
    else { x += step[H[h]][0]; y += step[H[h]][1]; assert.ok(x >= 1 && y >= 1 && x <= d.w && y <= d.h && !wall.has(x + "," + y), "turtle path is legal"); }
  }
  return [x, y];
}
const countAct = (prog, a) => prog.reduce((s, t) => s + (typeof t === "string" ? +(t === a) : t.rep * countAct(t.body, a)), 0);

// --- graphs ---
function adjacency(g) { const adj = Object.fromEntries(g.nodes.map((x) => [x, []])); for (const [a, b] of g.edges) { adj[a].push(b); adj[b].push(a); } for (const x in adj) adj[x].sort(); return adj; }
function bfs2(g, s) { const adj = adjacency(g), out = [s], seen = new Set([s]); for (let i = 0; i < out.length; i++) for (const y of adj[out[i]]) if (!seen.has(y)) { seen.add(y); out.push(y); } return out; }
function dfs2(g, s) { const adj = adjacency(g), out = [], seen = new Set(), st = [s]; while (st.length) { const x = st.pop(); if (seen.has(x)) continue; seen.add(x); out.push(x); for (const y of adj[x].slice().reverse()) if (!seen.has(y)) st.push(y); } return out; }
function floyd(g, weighted) { const D = {}; for (const a of g.nodes) { D[a] = {}; for (const b of g.nodes) D[a][b] = a === b ? 0 : Infinity; } for (const [a, b, w] of g.edges) { const c = weighted ? w : 1; D[a][b] = Math.min(D[a][b], c); D[b][a] = Math.min(D[b][a], c); } for (const k of g.nodes) for (const i of g.nodes) for (const j of g.nodes) if (D[i][k] + D[k][j] < D[i][j]) D[i][j] = D[i][k] + D[k][j]; return D; }

// --- trees ---
function bst(vals) { const L = {}, R = {}; const root = vals[0]; for (const x of vals.slice(1)) { let c = root; for (;;) { const side = x < c ? L : R; if (side[c] === undefined) { side[c] = x; break; } c = side[c]; } } return { root, L, R }; }
const preN = (t, n) => (n === undefined ? [] : [n, ...preN(t, t.L[n]), ...preN(t, t.R[n])]);
const inN = (t, n) => (n === undefined ? [] : [...inN(t, t.L[n]), n, ...inN(t, t.R[n])]);
const postN = (t, n) => (n === undefined ? [] : [...postN(t, t.L[n]), ...postN(t, t.R[n]), n]);
const levN = (t, n) => (n === undefined ? 0 : 1 + Math.max(levN(t, t.L[n]), levN(t, t.R[n])));
const preT = (t) => preN(t, t.root), inT = (t) => inN(t, t.root), postT = (t) => postN(t, t.root), levels = (t) => levN(t, t.root);

// --- logic ---
const gate = (nd, inp) => { if (nd.v) return inp[nd.v]; const [a, b] = nd.in.map((c) => gate(c, inp)); return { NOT: +!a, AND: +(a && b), OR: +(a || b), XOR: +(a !== b), NAND: +!(a && b), NOR: +!(a || b) }[nd.g]; };
const leafVars = (nd) => (nd.v ? [nd.v] : nd.in.flatMap(leafVars));
const bval = (e, env) => (e.k === "var" ? env[e.n] : e.k === "const" ? e.v : e.k === "not" ? !bval(e.a, env) : e.k === "and" ? bval(e.a, env) && bval(e.b, env) : bval(e.a, env) || bval(e.b, env));
const bvars = (e) => (e.k === "var" ? [e.n] : e.k === "const" ? [] : [...bvars(e.a), ...(e.b ? bvars(e.b) : [])]);
function rows(vs) { const out = []; for (let m = 0; m < 1 << vs.length; m++) out.push(Object.fromEntries(vs.map((x, i) => [x, !!((m >> (vs.length - 1 - i)) & 1)]))); return out; }
const equiv = (e1, e2) => rows(["A", "B", "C"]).every((env) => !!bval(e1, env) === !!bval(e2, env));

// --- misc ---
const shift = (s, k) => s.split("").map((c) => (c >= "A" && c <= "Z" ? String.fromCharCode(65 + (((c.charCodeAt(0) - 65 + k) % 26) + 26) % 26) : c)).join("");
function vig(s, key, sign) { let j = 0; return s.split("").map((c) => { if (c < "A" || c > "Z") return c; const k = key.charCodeAt(j++ % key.length) - 65; return String.fromCharCode(65 + (((c.charCodeAt(0) - 65 + sign * k) % 26) + 26) % 26); }).join(""); }
const rle = (s) => s.match(/(.)\1*/g).map((m) => m.length + m[0]).join("");
const ones = (s) => s.split("").filter((c) => c === "1").length;
function setSize(s) { if (/[!?#%&@]/.test(s)) return 94; const d = /[0-9]/.test(s), lo = /[a-z]/.test(s), up = /[A-Z]/.test(s); if (d && (lo || up)) return 62; if (lo && up) return 52; if (lo) return 26; return 10; }
function bubble(a, k) { a = a.slice(); let sw = 0; for (let p = 0; p < k; p++) for (let i = 0; i + 1 < a.length - p; i++) if (a[i] > a[i + 1]) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; sw++; } return { a, sw }; }
function selection(a, k) { a = a.slice(); let sw = 0; for (let p = 0; p < k; p++) { const rest = a.slice(p); const mi = p + rest.indexOf(Math.min(...rest)); if (mi !== p) { [a[p], a[mi]] = [a[mi], a[p]]; sw++; } } return { a, sw }; }
function insertion(a, k) { a = a.slice(); let sw = 0; for (let p = 1; p <= k; p++) { const x = a.splice(p, 1)[0]; let j = p; while (j > 0 && a[j - 1] > x) { j--; sw++; } a.splice(j, 0, x); } return { a, sw }; }
function bsearchCount(arr, t) { let lo = 0, hi = arr.length - 1, c = 0; while (lo <= hi) { const m = (lo + hi) >> 1; c++; if (arr[m] === t) break; if (arr[m] < t) lo = m + 1; else hi = m - 1; } return c; }
const RGBNAME = { "100": "red", "010": "green", "001": "blue", "110": "yellow", "011": "cyan", "101": "magenta", "000": "black", "111": "white" };

const NUM = (v) => ({ kind: "num", expect: v });
const CH = (v) => ({ kind: "choice", expect: v });
const TXT = (v) => ({ kind: "text", expect: v });
const LIST = (v) => ({ kind: "list", expect: v });
const TUP = (v) => ({ kind: "tuple", expect: v });
const MULTI = (v) => ({ kind: "multi", expect: v });
const ORDER = (v) => ({ kind: "order", expect: v });
const fromOut = (out, lang) => {
  if (out.length > 1) return LIST(out);
  const o = out[0];
  if (typeof o === "number") return NUM(o);
  if (typeof o === "boolean") return TXT(lang === "py" ? (o ? "True" : "False") : String(o));
  return TXT(o);
};

const SOLVE = {
  "cs.sequence": (p, d) => { const all = BANK_ROUTINES[d.bank][d.ri][1]; assert.deepEqual(d.keep, d.keep.slice().sort((a, b) => a - b)); return ORDER(d.keep.map((i) => all[i])); },
  "cs.pattern": (p, d) => { p.visual.items.forEach((t, i) => assert.equal(t, i === d.miss ? "?" : d.unit[i % d.unit.length])); return CH(d.unit[d.miss % d.unit.length]); },
  "cs.grid": (p, d) => {
    switch (d.mode) {
      case "count": assert.ok(d.start[0] === d.goal[0] || d.start[1] === d.goal[1]); return NUM(Math.abs(d.start[0] - d.goal[0]) + Math.abs(d.start[1] - d.goal[1]));
      case "arrow": { const dx = Math.sign(d.goal[0] - d.start[0]), dy = Math.sign(d.goal[1] - d.start[1]); assert.ok(!dx || !dy); return CH(dx > 0 ? "R" : dx < 0 ? "L" : dy > 0 ? "U" : "D"); }
      case "final": { const end = walk(d, flat(d.prog)); assert.ok(end, "program is legal"); return TUP(end); }
      case "pick": {
        const hits = d.opts.filter((m) => { const e = walk(d, m); return e && e[0] === d.goal[0] && e[1] === d.goal[1]; });
        assert.equal(hits.length, 1, "exactly one program reaches the star");
        return CH(hits[0]);
      }
      case "shortest": return NUM(gridDist(d, d.start, d.goal));
      case "debug": {
        const okP = (m) => { const e = walk(d, m); return e && e[0] === d.goal[0] && e[1] === d.goal[1]; };
        assert.ok(!okP(d.bad), "buggy program fails");
        const fix = []; d.bad.forEach((_, j) => { if ("UDLR".split("").some((m) => okP(d.bad.map((x, k) => (k === j ? m : x))))) fix.push(j + 1); });
        assert.equal(fix.length, 1, "exactly one step can be fixed");
        return NUM(fix[0]);
      }
      case "turtle": return TUP(turtleRun(d));
    }
    throw new Error("mode " + d.mode);
  },
  "cs.loopCount": (p, d) => NUM(countAct(d.prog, d.target)),
  "cs.events": (p, d) => { let s = d.start; for (const i of d.seq) { const [o, k] = d.ops[i]; s = o === "add" ? s + k : o === "sub" ? s - k : o === "dbl" ? 2 * s : 0; assert.ok(s >= 0); } return NUM(s); },
  "cs.ruleIf": (p, d) => CH(d.type === "weather" ? (d.raining ? d.yes : d.no) : d.type === "number" ? (d.n > d.T ? "big" : "small") : d.type === "three" ? (d.n < d.A ? "cold" : d.n < d.B ? "warm" : "hot") : (d.green && d.clear ? "cross" : "wait")),
  "cs.program": (p, d) => { const out = runJS(d.prog); assert.deepEqual(out, d.out); return fromOut(out, d.lang); },
  "cs.debugCode": (p, d) => {
    assert.deepEqual(runJS(d.good), d.expect, "fixed program meets the goal");
    assert.notDeepEqual(runJS(d.bad), d.expect, "buggy program does not");
    const diff = d.lines.map((l, i) => (l !== d.goodLines[i] ? i + 1 : 0)).filter(Boolean);
    assert.equal(diff.length, 1); assert.equal(d.lines.length, d.goodLines.length);
    return CH(diff[0]);
  },
  "cs.dataType": (p, d) => { const s = d.lit; return CH(/^".*"$/.test(s) ? "str" : /^\[.*\]$/.test(s) ? "list" : s === "True" || s === "False" ? "bool" : /^-?\d+\.\d+$/.test(s) ? "float" : /^-?\d+$/.test(s) ? "int" : "?"); },
  "cs.bigO": (p, d) => CH({ const: "1", single: "n", twoSeq: "n", innerConst: "n", nested: "n^2", triangle: "n^2", halve: "\\log n", double: "\\log n", nlogn: "n \\log n", triple: "n^3", fib: "2^n" }[d.k]),
  "cs.base": (p, d) => {
    switch (d.kind) {
      case "cards": assert.equal(parseInt(d.b, 2), d.x); return NUM(parseInt(d.b, 2));
      case "bin2dec": return NUM(parseInt(d.b, 2));
      case "dec2bin": return TXT(d.x.toString(2));
      case "hex2dec": return NUM(parseInt(d.h, 16));
      case "dec2hex": return TXT(d.x.toString(16));
      case "bin2hex": return TXT(parseInt(d.b, 2).toString(16));
      case "hex2bin": return TXT(parseInt(d.h, 16).toString(2));
      case "add": return TXT((d.x + d.y).toString(2));
      case "bitsNeeded": return NUM(d.form === "patterns" ? Math.pow(2, d.k) : d.form === "max" ? Math.pow(2, d.k) - 1 : (d.N - 1).toString(2).length);
    }
    throw new Error(d.kind);
  },
  "cs.twos": (p, d) => {
    if (d.kind === "toDec") return NUM(parseInt(d.b, 2) - (d.b[0] === "1" ? 256 : 0));
    if (d.kind === "toBin") { const s = (256 + d.x).toString(2).padStart(8, "0"); assert.equal(parseInt(s, 2) - 256, d.x); return TXT(s); }
    return CH(d.a + d.b > 127 || d.a + d.b < -128 ? "yes" : "no");
  },
  "cs.bytes": (p, d) => {
    if (d.kind === "units") return NUM({ b2B: () => d.bits / 8, B2b: () => d.B * 8, KB: () => d.k * 1000, MB: () => Math.floor((d.g * 1000) / d.m), 1024: () => d.k * 1024 }[d.form]());
    if (d.kind === "image") return NUM((d.w * d.h * d.bpp) / (d.askBytes ? 8 : 1));
    return NUM((d.mb * 8) / d.speed);
  },
  "cs.ascii": (p, d) => {
    if (d.kind === "c2n") return NUM(d.ch.charCodeAt(0));
    if (d.kind === "n2c") return TXT(String.fromCharCode(d.c));
    if (d.kind === "case") return NUM(d.U.charCodeAt(0) + (d.toLower ? 32 : 0));
    if (d.kind === "word") { const codes = p.q.match(/\*\*([\d ]+)\*\*/)[1].trim().split(" ").map(Number); assert.equal(String.fromCharCode(...codes), d.w); return TXT(d.w); }
    return TXT(String.fromCharCode(parseInt(d.b, 2)));
  },
  "cs.pixels": (p, d) => {
    if (d.kind === "count") { assert.deepEqual(p.visual.rows, d.rows); return NUM(ones(d.rows.join(""))); }
    if (d.kind === "decode") return NUM(ones(d.rows[d.k - 1]));
    if (d.kind === "runs") return NUM(d.runs.reduce((s, x, i) => s + (i % 2 ? x : 0), 0));
    if (d.kind === "rgb") return CH(RGBNAME[d.k.split(",").map((x) => (x === "255" ? 1 : 0)).join("")]);
    if (d.kind === "hexcol") return NUM(parseInt(d.s.slice(1 + 2 * d.ch, 3 + 2 * d.ch), 16));
    return NUM(Math.pow(2, d.bits));
  },
  "cs.rle": (p, d) => {
    if (d.kind === "encode") return TXT(rle(d.s));
    if (d.kind === "decode") { const dec = d.enc.replace(/(\d+)(\D)/g, (_, n, c) => c.repeat(+n)); assert.equal(rle(dec), d.enc); return TXT(dec); }
    return NUM(d.s.length - rle(d.s).length);
  },
  "cs.cipher": (p, d) => {
    if (d.kind === "caesarEnc") { const ct = shift(d.plain, d.k); assert.equal(shift(ct, -d.k), d.plain); return TXT(ct); }
    if (d.kind === "caesarDec") return TXT(shift(d.ct, -d.k));
    if (d.kind === "caesarShift") { const k = (d.ct.charCodeAt(0) - d.plain.charCodeAt(0) + 26) % 26; assert.equal(shift(d.plain, k), d.ct, "one shift explains every letter"); return NUM(k); }
    if (d.kind === "vigEnc") { const ct = vig(d.msg, d.key, 1); assert.equal(vig(ct, d.key, -1), d.msg); return TXT(ct); }
    return TXT(vig(d.ct, d.key, -1));
  },
  "cs.netmath": (p, d) => {
    if (d.kind === "packets") return NUM(Math.ceil(d.size / d.per));
    if (d.kind === "hosts") return NUM(Math.pow(2, 32 - d.pre) - 2);
    const ok = (s) => { const ps = s.split("."); return ps.length === 4 && ps.every((x) => x !== "" && String(Number(x)) === x && Number(x) <= 255); };
    return MULTI(d.opts.map((o, i) => (ok(o) ? i : -1)).filter((i) => i >= 0));
  },
  "cs.password": (p, d) => {
    if (d.kind === "combos") return NUM(Math.pow(d.size, d.len));
    if (d.kind === "guessTime") return NUM(Math.pow(10, d.len) / d.rate);
    const sc = d.cands.map((c) => c.length * Math.log2(setSize(c))), best = Math.max(...sc);
    assert.equal(sc.filter((s) => s > best - 6).length, 1, "clear winner");
    return CH(d.cands[sc.indexOf(best)]);
  },
  "cs.search": (p, d) => {
    if (d.kind === "worst") return NUM(d.askLinear ? d.n : d.n.toString(2).length);
    if (d.kind === "linear") { const i = d.arr.indexOf(d.target); return NUM(i < 0 ? d.arr.length : i + 1); }
    for (let i = 1; i < d.arr.length; i++) assert.ok(d.arr[i - 1] < d.arr[i], "sorted");
    return NUM(bsearchCount(d.arr, d.target));
  },
  "cs.sort": (p, d) => { const res = { bubble, selection, insertion }[d.alg](d.arr, d.passes); return d.askSwaps ? NUM(res.sw) : LIST(res.a); },
  "cs.stackQueue": (p, d) => {
    const s = [], popped = [];
    for (const [o, x] of d.ops) { if (o === "push") s.push(x); else popped.push(d.kind === "stack" ? s.splice(s.length - 1, 1)[0] : s.splice(0, 1)[0]); }
    if (d.ask === "top") return NUM(d.kind === "stack" ? s.at(-1) : s[0]);
    if (d.ask === "lastPopped") return NUM(popped.at(-1));
    return LIST(s);
  },
  "cs.graph": (p, d) => {
    if (d.kind === "bfs") return ORDER(bfs2(d.g, d.s));
    if (d.kind === "dfs") return ORDER(dfs2(d.g, d.s));
    return NUM(floyd(d.g, d.kind === "weighted")[d.s][d.t]);
  },
  "cs.tree": (p, d) => {
    const t = bst(d.vals);
    if (d.kind === "traverse") return ORDER((d.way === "preorder" ? preT(t) : d.way === "inorder" ? inT(t) : postT(t)).map(String));
    if (d.ask === "height") return NUM(levels(t));
    let c = t.root, k = 1; while (c !== d.target) { c = d.target < c ? t.L[c] : t.R[c]; k++; } return NUM(k);
  },
  "cs.hash": (p, d) => { const slots = new Array(d.m).fill(null); let last; for (const k of d.keys) { let i = k % d.m; while (slots[i] !== null) i = (i + 1) % d.m; slots[i] = k; last = i; } return NUM(last); },
  "cs.gates": (p, d) => {
    if (d.ask === "count") { const vs = [...new Set(leafVars(d.c))].sort(); return NUM(rows(vs).filter((env) => gate(d.c, Object.fromEntries(vs.map((x) => [x, +env[x]])))).length); }
    return NUM(gate(d.c, d.inp));
  },
  "cs.boolean": (p, d) => {
    if (d.kind === "simplify") {
      assert.ok(equiv(d.ex, d.simp));
      const eq = d.opts.filter((o) => equiv(o, d.ex));
      assert.equal(eq.length, 1, "exactly one equivalent choice");
      return CH(eq[0]);
    }
    if (d.kind === "count") { const vs = [...new Set(bvars(d.e))].sort(); return NUM(rows(vs).filter((env) => bval(d.e, env)).length); }
    return CH(!!bval(d.e, d.env));
  },
  "cs.automaton": (p, d) => {
    const run = (s) => s.split("").reduce((q, c) => d.d.delta[q][c], d.d.start);
    if (d.ask === "multi") return MULTI(d.strs.map((s, i) => (d.d.accept.includes(run(s)) ? i : -1)).filter((i) => i >= 0));
    if (d.ask === "state") return CH(run(d.s));
    return CH(d.d.accept.includes(run(d.s)));
  },
  "cs.regex": (p, d) => { const re = new RegExp(`^(?:${d.pat})$`); return MULTI(d.opts.map((s, i) => (re.test(s) ? i : -1)).filter((i) => i >= 0)); },
  "cs.ai": (p, d) => {
    if (d.kind === "knn") { const ds = d.pts.map(([x, y]) => Math.hypot(x - d.q[0], y - d.q[1])); const m = Math.min(...ds); assert.equal(ds.filter((v) => v === m).length, 1); return CH(d.pts[ds.indexOf(m)][2]); }
    if (d.form === "acc") return NUM((100 * d.right) / d.total);
    return NUM((100 * d.tp) / (d.tp + (d.form === "precision" ? d.fp : d.fn)));
  },
  "cs.concept": (p, d) => { const item = BANKS[d.bank][d.i]; assert.equal(item[2].length >= 3, true); return CH(item[1]); },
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
const codeLines = (s) => [...s.matchAll(/```\n([\s\S]*?)\n```/g)].flatMap((m) => m[1].split("\n"));
const norm = (s) => String(s).trim().toLowerCase();

let check = null, answerToInput = null;
try {
  const mod = await import("../engine/check.js");
  if (typeof mod.check === "function" && typeof mod.answerToInput === "function") { check = mod.check; answerToInput = mod.answerToInput; }
} catch { /* checker not written yet */ }

/* ------------------------------------------------------------------ tests */
test("subject and skill table are well formed", () => {
  assert.equal(SUBJECT.id, "cs");
  const cats = new Set(SUBJECT.categories.map((c) => c.id));
  assert.deepEqual([...cats], ["thinking", "algorithms", "coding", "data", "systems", "citizenship", "theory"]);
  const ids = new Set(), grades = new Set(GRADES.map((g) => g.id));
  for (const s of OWN) {
    assert.ok(!ids.has(s.id), `duplicate skill id ${s.id}`); ids.add(s.id);
    assert.match(s.id, /^cs-/);
    assert.match(s.gen, /^cs\./);
    assert.ok(grades.has(s.grade), `${s.id} grade ${s.grade}`);
    assert.ok(cats.has(s.category), `${s.id} category ${s.category}`);
    assert.ok(s.name && s.topic, `${s.id} name/topic`);
    assert.ok(GENERATORS[s.gen], `${s.id} generator ${s.gen} exists`);
    assert.ok(SOLVE[s.gen], `${s.id} has an independent solver`);
    const lesson = typeof GENERATORS[s.gen].lesson === "function" ? GENERATORS[s.gen].lesson(s.params || {}) : GENERATORS[s.gen].lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 80, `${s.id} lesson`);
    assert.ok(!BAD.test(lesson) && dollarsBalanced(lesson) && fencesOk(lesson), `${s.id} lesson text`);
  }
  for (const g of GRADES) assert.ok(SKILLS.filter((s) => s.grade === g.id).length >= 6, `grade ${g.id} has >= 6 skills`);
  for (const c of cats) assert.ok(SKILLS.some((s) => s.category === c), `category ${c} used`);
  for (const id of Object.keys(GENERATORS).filter((g) => !MORE_GENS[g])) assert.ok(SKILLS.some((s) => s.gen === id), `generator ${id} is used`);
  for (const [k, bank] of Object.entries(BANKS)) {
    assert.ok(bank.length >= 8, `bank ${k} size`);
    for (const [q, c, w, why] of bank) { assert.ok(q && c && why && w.length >= 3, `bank ${k} item`); assert.ok(!w.includes(c), `bank ${k}: correct not among wrongs`); assert.equal(new Set(w).size, w.length); }
  }
});

let maxCodeLine = 0;
for (const s of OWN) {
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
        assert.ok(p.a && ANSWER_KINDS.has(p.a.kind), `${where}: answer kind`);
        for (const [k, v] of Object.entries(p)) assert.notEqual(v, undefined, `${where}: undefined key ${k}`);
        for (const [k, t] of textsOf(p)) {
          assert.ok(!BAD.test(t), `${where}: bad text in ${k}: ${t}`);
          assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in ${k}: ${t}`);
          assert.ok(fencesOk(t), `${where}: code fences in ${k}`);
        }
        for (const l of codeLines(p.q)) maxCodeLine = Math.max(maxCodeLine, l.length);
        if (p.visual) {
          const t = p.visual.type;
          assert.ok(CORE_VISUALS.has(t) || (t.startsWith("cs-") && VISUALS[t]), `${where}: visual type ${t}`);
          assert.ok(!/NaN|null|undefined/.test(JSON.stringify(p.visual)), `${where}: visual values`);
          if (VISUALS[t]) { const svg = VISUALS[t](p.visual); assert.ok(typeof svg === "string" && svg.startsWith("<svg") && !BAD.test(svg), `${where}: svg`); }
        }
        if (p.choices) {
          assert.ok(p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
          assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate labels ${p.choices}`);
          if (s.grade === "prek" || s.grade === "k") assert.ok(p.choices.length <= 4, `${where}: few choices for young learners`);
        }
        const sol = solve(p, p.data, s);
        if (sol.kind === "choice") {
          assert.equal(p.a.kind, "choice", `${where}: choice kind`);
          assert.equal(p.choices.length, p.data.opts.length);
          const keys = p.data.opts.map((o) => JSON.stringify(o)), want = JSON.stringify(sol.expect);
          assert.equal(new Set(keys).size, keys.length, `${where}: duplicate options`);
          assert.equal(keys.filter((k) => k === want).length, 1, `${where}: correct option exactly once (${want})`);
          assert.equal(keys[p.a.index], want, `${where}: index points to the correct option`);
        } else if (sol.kind === "num") {
          assert.equal(p.a.kind, "num", `${where}: num kind`);
          assert.ok(Number.isFinite(p.a.value), `${where}: finite`);
          assert.ok(Math.abs(p.a.value - sol.expect) <= (p.a.tol || 1e-9), `${where}: value ${p.a.value} vs ${sol.expect}`);
        } else if (sol.kind === "text") {
          assert.equal(p.a.kind, "text", `${where}: text kind`);
          assert.ok(p.a.accept.some((x) => norm(x) === norm(sol.expect)), `${where}: text ${JSON.stringify(p.a.accept)} vs ${sol.expect}`);
          assert.ok(p.a.accept.every((x) => x.length > 0 && !x.includes("$")), `${where}: accept strings`);
        } else if (sol.kind === "list" || sol.kind === "tuple") {
          assert.equal(p.a.kind, sol.kind, `${where}: ${sol.kind} kind`);
          assert.deepEqual(p.a.items.map((x) => x.value), sol.expect, `${where}: ${sol.kind}`);
        } else if (sol.kind === "multi") {
          assert.equal(p.a.kind, "multi");
          assert.deepEqual(p.a.indices.slice().sort((a, b) => a - b), sol.expect, `${where}: multi`);
          assert.ok(sol.expect.length >= 1 && sol.expect.length < p.choices.length, `${where}: some but not all`);
          assert.ok(p.a.indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length));
        } else if (sol.kind === "order") {
          assert.equal(p.a.kind, "order");
          const o = p.a.order;
          assert.equal(o.length, p.choices.length); assert.equal(new Set(o).size, o.length);
          assert.ok(o.every((i) => Number.isInteger(i) && i >= 0 && i < p.choices.length), `${where}: order indices`);
          assert.deepEqual(o.map((i) => p.choices[i]), sol.expect.map(String), `${where}: order`);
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
  assert.ok(maxCodeLine <= 40, `longest code line is ${maxCodeLine} characters`);
});

test("generators are deterministic for a seed", () => {
  for (const s of OWN) for (const level of [1, 3, 5]) {
    const a = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    const b = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    assert.deepEqual(a, b, `${s.id} L${level}`);
  }
});

test("visuals render to SVG strings", () => {
  const samples = {
    "cs-grid": { w: 4, h: 3, walls: [[2, 2]], robot: [1, 1], goal: [4, 3], dir: "E" },
    "cs-gates": { circuit: { g: "AND", in: [{ v: "A" }, { g: "NOT", in: [{ v: "B" }] }] }, inputs: { A: 1, B: 0 } },
    "cs-tree": { nodes: [{ id: "5", label: "5", x: 1, depth: 0 }, { id: "3", label: "3", x: 0, depth: 1 }], edges: [["5", "3"]] },
    "cs-graph": { nodes: ["A", "B", "C"], edges: [["A", "B", 3], ["B", "C"]] },
    "cs-pixels": { rows: ["0110", "1001"] },
    "cs-automaton": { states: ["q0", "q1", "q2"], start: "q0", accept: ["q2"], delta: { q0: { a: "q1", b: "q0" }, q1: { a: "q2", b: "q0" }, q2: { a: "q2", b: "q2" } } },
  };
  for (const [t, v] of Object.entries(samples)) {
    assert.ok(VISUALS[t], `visual ${t} exists`);
    const out = VISUALS[t](v);
    assert.ok(typeof out === "string" && (out.startsWith("<svg") || out.startsWith("<div")) && !BAD.test(out), t);
  }
  for (const t of Object.keys(VISUALS)) assert.ok(t.startsWith("cs-"), `visual ${t} prefixed`);
});
