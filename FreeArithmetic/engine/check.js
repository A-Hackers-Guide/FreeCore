// Answer checking for every answer kind in engine/contract.js. Pure (no DOM).
//   check(input, answer, problem?) -> { ok, equivalent?, msg? }
//      ok          the answer is right
//      equivalent  right value but not in the requested form (e.g. 6/8 when simplest form is required)
//      msg         a short friendly note shown to the learner
//   answerToInput(answer)        -> a string (or array for choice kinds) the checker accepts
//   formatAnswer(answer, problem) -> markup showing the correct answer
//   exprToTex(str)               -> TeX for an expression string
// Choice-style kinds take the UI's selection: choice -> index, multi -> [indices], order -> [indices]
// (strings like "2" / "0,2" are accepted too).
import { parse, evaluate, evaluateC, varsOf, hasI, normalize, ExprError } from "./expr.js";
import { frac, fTex, fMixedTex, fmt, gcd } from "./num.js";

const OK = { ok: true };
const NO = (msg) => (msg ? { ok: false, msg } : { ok: false });
const EQUIV = (msg) => ({ ok: false, equivalent: true, msg });

/* ------------------------------------------------------------- numbers */

function cleanNumText(s) {
  return normalize(String(s)).trim()
    .replace(/^\+/, "")
    .replace(/\s+/g, " ");
}
// Remove a trailing unit / words ("12 cm", "45°", "3 apples", "25%") when what's left is numeric.
function stripUnit(s, unit) {
  let t = s.trim();
  if (unit) {
    const u = String(unit).trim().toLowerCase();
    if (u && t.toLowerCase().endsWith(u)) t = t.slice(0, t.length - u.length).trim();
  }
  t = t.replace(/\s*(°|degrees?|%|percent)$/i, "").trim();
  // trailing words/units (letters, ², ³, /, spaces) after a number
  // (One flat character class for the tail: the old nested "(a*b*)*" form took
  // exponential time on a long run of letters that didn't match.)
  const m = /^(.*?\d)\s*[a-zA-Zµ°²³'"]+[\s/·*^a-zA-Zµ°²³'"0-9]*\.?$/.exec(t);
  if (m && /^[-+]?[\d.,\s/]+$/.test(m[1])) t = m[1];
  return t;
}
// Exact rational from text: "3", "-2.5", ".75", "1,200", "3/4", "-1 1/2", "2 3/4". Returns {n,d,form} or null.
// form: "int" | "dec" | "frac" | "mixed"
export function parseRational(raw) {
  let s = cleanNumText(raw);
  if (!s) return null;
  // thousands separators: 1,234,567
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  s = s.replace(/\s*\/\s*/g, "/");
  let m;
  if ((m = /^(-?)(\d+)\s+(\d+)\/(\d+)$/.exec(s)) || (m = /^(-?)(\d+)-(\d+)\/(\d+)$/.exec(s))) {
    const w = +m[2], n = +m[3], d = +m[4];
    if (!d || n >= d) return m[3] && d && n >= d ? null : null;
    const f = frac(w * d + n, d);
    return { n: m[1] ? -f.n : f.n, d: f.d, form: "mixed", rawN: w * d + n, rawD: d };
  }
  if ((m = /^(-?)\(?(-?\d+)\)?\/\(?(-?\d+)\)?$/.exec(s))) {
    const n = +m[2] * (m[1] ? -1 : 1), d = +m[3];
    if (!d) return null;
    const f = frac(n, d);
    return { n: f.n, d: f.d, form: "frac", rawN: Math.abs(n), rawD: Math.abs(d) };
  }
  if ((m = /^-?(\d+\.?\d*|\.\d+)$/.exec(s))) {
    const neg = s.startsWith("-");
    const body = m[1];
    const [ip, fp = ""] = body.split(".");
    const d = 10 ** fp.length;
    const n = (+(ip || "0")) * d + (+(fp || "0"));
    if (!Number.isSafeInteger(n)) {
      const v = parseFloat(s);
      return { n: v, d: 1, form: "dec", approx: true };
    }
    const f = frac(neg ? -n : n, d);
    return { n: f.n, d: f.d, form: fp.length ? "dec" : "int" };
  }
  return null;
}
const ratVal = (r) => r.n / r.d;
const near = (a, b, tol = 0) => {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return a === b;
  return Math.abs(a - b) <= Math.max(tol, 1e-9, 1e-9 * Math.abs(b));
};

function checkNum(input, a) {
  let s = stripUnit(String(input), a.unit);
  s = s.replace(/^[a-zA-Z]\s*=\s*/, "").replace(/^\$\s*/, "");
  const r = parseRational(s);
  if (!r) {
    // allow a simple numeric expression only when it's a plain power/root like 2^3? No: digits only.
    if (/[a-z]/i.test(s)) return NO("Type a number.");
    return NO("That isn't a number I can read.");
  }
  if (a.frac === false && (r.form === "frac" || r.form === "mixed")) {
    return near(ratVal(r), a.value, a.tol) ? EQUIV("Write it as a decimal.") : NO();
  }
  return near(ratVal(r), a.value, a.tol) ? OK : NO();
}

function checkFrac(input, a) {
  const want = frac(a.n, a.d);
  let s = stripUnit(String(input), a.unit).replace(/^[a-zA-Z]\s*=\s*/, "");
  const r = parseRational(s);
  if (!r) return NO(/[a-z]/i.test(s) ? "Type a fraction like 3/4." : "That isn't a fraction I can read.");
  if (r.approx || r.n * want.d !== want.n * r.d) {
    // repeating decimals typed to a few places: close but not exact
    if (r.form === "dec" && Math.abs(ratVal(r) - want.n / want.d) < 0.006 && want.d !== 1) return NO("Close! Give the exact fraction instead of a rounded decimal.");
    return NO();
  }
  if (r.form === "dec" && a.decimal === false) return EQUIV("Right value - now write it as a fraction.");
  const simplest = a.simplest !== false;
  if (simplest && (r.form === "frac" || r.form === "mixed")) {
    const rn = r.form === "mixed" ? r.rawN % r.rawD : r.rawN, rd = r.rawD;
    if (gcd(rn, rd) > 1 && rn !== 0) return EQUIV("That's equivalent, but not in simplest form.");
    if (r.form === "frac" && rd === 1 && want.d === 1) return EQUIV("Write it as a whole number.");
  }
  const improper = Math.abs(want.n) > want.d && want.d !== 1;
  if (a.mixedOnly && improper && r.form === "frac") return EQUIV("Right value - now write it as a mixed number.");
  return OK;
}

function checkMoney(input, a) {
  let s = cleanNumText(input).toLowerCase();
  let cents = false;
  if (/(¢|c|cents?)$/.test(s) && !/\$/.test(s)) { cents = true; s = s.replace(/\s*(¢|cents?|c)$/, ""); }
  s = s.replace(/\$/g, "").replace(/\s*(dollars?|usd|bucks)$/, "").trim();
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  const r = parseRational(s);
  if (!r || r.form === "frac" || r.form === "mixed") return NO("Type an amount like 2.50.");
  let v = ratVal(r);
  if (cents) v /= 100;
  return near(v, a.value, a.tol != null ? a.tol : 0.005) ? OK : NO();
}

/* ---------------------------------------------------------- expressions */

const PTS = [0.731, -1.284, 1.917, -0.453, 2.618, 0.271, -2.137, 1.414, 3.302, -0.877, 0.517, 1.141];
function samplePoints(vars, k, positive = false) {
  const out = [];
  for (let i = 0; i < k; i++) {
    const sc = {};
    vars.forEach((v, j) => {
      let x = PTS[(i * 5 + j * 7) % PTS.length] + j * 0.193 + i * 0.011;
      if (positive === "int") x = 1 + ((i * 3 + j * 5) % 11);
      else if (positive) x = Math.abs(x) + 0.35;
      sc[v] = x;
    });
    out.push(sc);
  }
  return out;
}
function safeEval(ast, sc, complex) {
  try {
    if (complex) return evaluateC(ast, sc);
    return evaluate(ast, sc);
  } catch { return NaN; }
}
const cNear = (a, b) => near(a.re, b.re, 1e-7 * Math.max(1, Math.abs(b.re))) && near(a.im, b.im, 1e-7 * Math.max(1, Math.abs(b.im)));
const isProductOfSum = (n) => {
  let found = false;
  const sumWithVar = (x) => x && (x.t === "bin" && (x.op === "+" || x.op === "-")) && varsOf(x).length > 0;
  const walk = (x, parentMul) => {
    if (!x || found) return;
    if (x.t === "bin" && (x.op === "*" || x.op === "/")) {
      if (sumWithVar(x.a) || (x.op === "*" && sumWithVar(x.b))) { found = true; return; }
    }
    if (x.t === "bin" && x.op === "^" && sumWithVar(x.a)) { found = true; return; }
    if (x.t === "neg" && sumWithVar(x.a)) { found = true; return; }
    walk(x.a); walk(x.b); (x.args || []).forEach((y) => walk(y));
  };
  walk(n);
  return found;
};
function isFactored(n) {
  while (n.t === "neg") n = n.a;
  if (n.t === "bin" && n.op === "^") return varsOf(n.a).length > 0;
  if (n.t === "bin" && n.op === "*") {
    // at least one factor must be a non-monomial (contain a sum) OR it's a monomial times something
    const factors = [];
    const collect = (x) => { if (x.t === "bin" && x.op === "*") { collect(x.a); collect(x.b); } else factors.push(x); };
    collect(n);
    return factors.filter((f) => varsOf(f).length > 0).length >= 1 && factors.length >= 2;
  }
  return false;
}

function exprCompare(inAst, wantAst, vars, { upToConstant = false } = {}) {
  const complex = hasI(wantAst) || hasI(inAst);
  for (const positive of [false, true, "int"]) {
    const pts = samplePoints(vars.length ? vars : ["_"], 10, positive);
    let good = 0, constDiff = null, bad = false;
    for (const sc of pts) {
      const w = safeEval(wantAst, sc, complex), g = safeEval(inAst, sc, complex);
      if (complex) {
        if (!Number.isFinite(w.re) || !Number.isFinite(w.im)) continue;
        if (!g || !Number.isFinite(g.re) || !Number.isFinite(g.im)) { bad = true; break; }
        if (!cNear(g, w)) { bad = true; break; }
        good++;
        continue;
      }
      if (!Number.isFinite(w) || Math.abs(w) > 1e12) continue;
      if (!Number.isFinite(g)) { bad = true; break; }
      if (upToConstant) {
        const d = g - w;
        if (constDiff == null) constDiff = d;
        else if (!near(d, constDiff, 1e-6 * Math.max(1, Math.abs(w)))) { bad = true; break; }
      } else if (!near(g, w, 1e-7 * Math.max(1, Math.abs(w)))) { bad = true; break; }
      good++;
    }
    if (bad) return false;
    if (good >= 3 || (!vars.length && good >= 1)) return true;
  }
  return false;
}

// Remove "y =", "f(x) =", "x =" prefixes from an expression answer.
function stripLhs(s) {
  if ((s.match(/=/g) || []).length !== 1) return s;
  const m = /^\s*([a-zA-Z](\s*\(\s*[a-zA-Z]\s*\))?|[a-zA-Z]'(\s*\(\s*[a-zA-Z]\s*\))?|dy\/dx)\s*=\s*(.+)$/.exec(s);
  return m ? m[4] : s;
}

function checkExpr(input, a) {
  let s = stripLhs(String(input).trim());
  let inAst, wantAst;
  try { wantAst = parse(a.value); } catch (e) { return NO("(answer key error)"); }
  try { inAst = parse(s); } catch (e) { return NO(e instanceof ExprError ? "I couldn't read that: " + e.message.toLowerCase() + "." : "I couldn't read that."); }
  const wantVars = a.vars || varsOf(wantAst);
  const inVars = varsOf(inAst);
  const extra = inVars.filter((v) => !wantVars.includes(v));
  if (extra.length) {
    if (a.noVars) return NO("The answer is a number - no letters needed.");
    return NO(`Your answer uses "${extra[0]}", which isn't in this problem.`);
  }
  const vars = [...new Set([...wantVars, ...inVars])];
  const same = exprCompare(inAst, wantAst, vars, { upToConstant: !!a.upToConstant });
  if (!same) {
    if (!vars.length && /\d\.\d/.test(s)) {
      const vIn = safeEval(inAst, {}, false), vW = safeEval(wantAst, {}, false);
      if (Number.isFinite(vIn) && Math.abs(vIn - vW) <= 0.005 * Math.max(1, Math.abs(vW))) {
        return a.exact ? EQUIV("Close! Give the exact answer (keep √ or π), not a rounded decimal.") : NO("Close - but give a more precise or exact answer.");
      }
    }
    return NO();
  }
  if (a.exact && /\d\.\d/.test(s)) {
    // decimals are fine only if they are exactly the value (e.g. 0.5)
    const vIn = safeEval(inAst, {}, false), vW = safeEval(wantAst, {}, false);
    if (!(Number.isFinite(vIn) && Math.abs(vIn - vW) < 1e-12)) return EQUIV("Give the exact answer (keep √ or π), not a rounded decimal.");
  }
  if (a.form === "factored" && !isFactored(inAst)) return EQUIV("That's equal, but it isn't factored. Write it as a product.");
  if (a.form === "expanded" && isProductOfSum(inAst)) return EQUIV("That's equal, but multiply it out (no brackets).");
  return OK;
}

function splitEq(s) {
  const t = normalize(s);
  const parts = t.split("=");
  if (parts.length !== 2) return null;
  return parts;
}
function checkEq(input, a) {
  let s = String(input).trim();
  const want = splitEq(a.value);
  if (!want) return NO("(answer key error)");
  if (!s.includes("=")) {
    const lhs = want[0].trim();
    if (/^[a-zA-Z]$/.test(lhs)) s = lhs + "=" + s;
    else return NO("Write an equation with an = sign.");
  }
  const got = splitEq(s);
  if (!got) return NO("Use exactly one = sign.");
  let wL, wR, gL, gR;
  try { wL = parse(want[0]); wR = parse(want[1]); } catch { return NO("(answer key error)"); }
  try { gL = parse(got[0]); gR = parse(got[1]); } catch (e) { return NO("I couldn't read that equation."); }
  const vars = a.vars || [...new Set([...varsOf(wL), ...varsOf(wR)])];
  const gv = [...new Set([...varsOf(gL), ...varsOf(gR)])];
  const extra = gv.filter((v) => !vars.includes(v));
  if (extra.length) return NO(`Your equation uses "${extra[0]}", which isn't in this problem.`);
  let ratio = null, good = 0;
  for (const positive of [false, true]) {
    ratio = null; good = 0;
    let bad = false;
    for (const sc of samplePoints(vars, 12, positive)) {
      const w = safeEval(wL, sc) - safeEval(wR, sc);
      const g = safeEval(gL, sc) - safeEval(gR, sc);
      if (!Number.isFinite(w)) continue;
      if (!Number.isFinite(g)) { bad = true; break; }
      if (Math.abs(w) < 1e-9) { if (Math.abs(g) > 1e-6) { bad = true; break; } continue; }
      const k = g / w;
      if (Math.abs(k) < 1e-12) { bad = true; break; }
      if (ratio == null) ratio = k;
      else if (!near(k, ratio, 1e-6 * Math.max(1, Math.abs(ratio)))) { bad = true; break; }
      good++;
    }
    if (bad) return NO();
    if (good >= 3) return OK;
  }
  return NO();
}

/* --------------------------------------------------------------- lists */

// Split "a, b, c" respecting brackets. Also strips "x =" prefixes and outer braces.
export function splitItems(raw) {
  let s = String(raw).trim().replace(/^\{(.*)\}$/s, "$1");
  const out = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if ("([<⟨".includes(ch)) depth++;
    if (")]>⟩".includes(ch)) depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === ";") && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  let items = out.map((x) => x.trim()).filter((x) => x !== "");
  // "x = 2 or x = -3" / "2 and 3"
  if (items.length === 1) items = items[0].split(/\s+(?:or|and)\s+/i).map((x) => x.trim()).filter(Boolean);
  items = items.map((x) => x.replace(/^[a-zA-Z]\s*=\s*/, ""));
  // ±3 -> 3, -3
  const exp = [];
  for (const it of items) {
    const m = /^±\s*(.+)$/.exec(it) || /^\+-\s*(.+)$/.exec(it) || /^-\+\s*(.+)$/.exec(it);
    if (m) { exp.push(m[1], "-" + (/^[\d.]+$/.test(m[1]) ? m[1] : "(" + m[1] + ")")); }
    else exp.push(it);
  }
  return exp;
}
function rejoinThousands(items) {
  const out = [];
  for (const it of items) {
    if (/^\d{3}(\.\d+)?$/.test(it) && out.length && /^-?\d{1,3}(,\d{3})*$/.test(out[out.length - 1])) out[out.length - 1] += "," + it;
    else out.push(it);
  }
  return out;
}

function checkSet(input, a) {
  let items = Array.isArray(input) ? input.map(String) : splitItems(input);
  if (items.length !== a.items.length) {
    const alt = rejoinThousands(items);
    if (alt.length === a.items.length) items = alt;
  }
  if (!items.length) return NO();
  if (items.length < a.items.length) return NO(`There ${a.items.length === 1 ? "is" : "are"} ${a.items.length} answer${a.items.length === 1 ? "" : "s"}; you gave ${items.length}.`);
  if (items.length > a.items.length) return NO(`There ${a.items.length === 1 ? "is only 1 answer" : "are only " + a.items.length + " answers"}.`);
  const used = new Set();
  let equiv = null;
  for (const it of items) {
    let found = -1;
    for (let j = 0; j < a.items.length; j++) {
      if (used.has(j)) continue;
      const r = check(it, a.items[j]);
      if (r.ok) { found = j; break; }
      if (r.equivalent && found < 0) { equiv = r; }
    }
    if (found < 0) return equiv || NO();
    used.add(found);
  }
  return OK;
}
function checkList(input, a) {
  let items = Array.isArray(input) ? input.map(String) : splitItems(input);
  if (items.length !== a.items.length) {
    const alt = rejoinThousands(items);
    if (alt.length === a.items.length) items = alt;
    else if (!Array.isArray(input)) {
      const sp = String(input).trim().split(/\s+/);
      if (sp.length === a.items.length) items = sp;
    }
  }
  if (items.length !== a.items.length) return NO(`Give ${a.items.length} answers, in order, separated by commas.`);
  for (let i = 0; i < items.length; i++) {
    const r = check(items[i], a.items[i]);
    if (!r.ok) return r.equivalent ? r : NO();
  }
  return OK;
}
function checkTuple(input, a) {
  let s = Array.isArray(input) ? input.join(",") : String(input).trim();
  s = s.replace(/^[A-Za-z]'?\s*(?==\s*\()/, "").replace(/^=\s*/, "");
  s = s.replace(/^[(<⟨[]\s*/, "").replace(/\s*[)>⟩\]]$/, "");
  return checkList(s, { items: a.items });
}

/* ---------------------------------------------------------------- text */

export function normText(s) {
  return String(s).toLowerCase().normalize("NFC")
    .replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, " ").trim().replace(/[.!?。！？]+$/, "").trim();
}
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
  }
  return dp[a.length][b.length];
}
function checkText(input, a) {
  const got = normText(input);
  if (!got) return NO();
  const acc = (a.accept || []).map(normText);
  if (acc.includes(got)) return OK;
  // ignore a leading article / trailing punctuation differences in multi-word answers
  const strip = (x) => x.replace(/^(the|a|an) /, "").replace(/[,;:]/g, "");
  if (acc.some((x) => strip(x) === strip(got))) return OK;
  if (!a.spell) {
    for (const x of acc) if (x.length >= 6 && lev(x, got) <= 1) return { ok: true, msg: `Check the spelling: "${a.accept[acc.indexOf(x)]}".` };
  }
  return NO();
}
function checkCompare(input, a) {
  const t = normText(input);
  const map = { "<": "<", "less": "<", "less than": "<", "lt": "<", ">": ">", "greater": ">", "greater than": ">", "more": ">", "gt": ">", "=": "=", "equal": "=", "equals": "=", "equal to": "=", "==": "=" };
  const v = map[t];
  if (!v) return NO("Choose <, > or =.");
  return v === a.value ? OK : NO();
}

const OPS = [["<=", "<="], [">=", ">="], ["=<", "<="], ["=>", ">="], ["≤", "<="], ["≥", ">="], ["!=", "!="], ["≠", "!="], ["<", "<"], [">", ">"], ["=", "="]];
const FLIP = { "<": ">", ">": "<", "<=": ">=", ">=": "<=", "!=": "!=", "=": "=" };
function checkIneq(input, a) {
  const s = String(input).replace(/\s+/g, "");
  let op = null, idx = -1, len = 0;
  for (const [tok, o] of OPS) { const i = s.indexOf(tok); if (i > 0) { op = o; idx = i; len = tok.length; break; } }
  if (!op) return NO(`Write an inequality like ${a.v} > 3.`);
  let left = s.slice(0, idx), right = s.slice(idx + len);
  const v = a.v || "x";
  let valTxt;
  if (left.toLowerCase() === v.toLowerCase()) valTxt = right;
  else if (right.toLowerCase() === v.toLowerCase()) { valTxt = left; op = FLIP[op]; }
  else return NO(`Put ${v} on one side by itself.`);
  const want = typeof a.value === "object" ? a.value.n / a.value.d : a.value;
  let got = NaN;
  const r = parseRational(valTxt);
  if (r) got = ratVal(r);
  else { try { got = evaluate(parse(valTxt), {}); } catch {} }
  if (!Number.isFinite(got)) return NO("I couldn't read the number.");
  if (!near(got, want, a.tol)) return NO();
  if (op !== a.op) return NO(op.replace("=", "") === a.op.replace("=", "") ? "Check whether the endpoint is included (< vs ≤)." : "Check the direction of the inequality sign.");
  return OK;
}

function checkTime(input, a) {
  let s = normText(input).replace(/\s*(a\.?m\.?|p\.?m\.?)$/, "");
  let h, m;
  let mm;
  if ((mm = /^(\d{1,2})\s*[:.h]\s*(\d{2})$/.exec(s))) { h = +mm[1]; m = +mm[2]; }
  else if ((mm = /^(\d{1,2})\s*(o'?clock)?$/.exec(s))) { h = +mm[1]; m = 0; }
  else if ((mm = /^(\d{1,2})(\d{2})$/.exec(s))) { h = +mm[1]; m = +mm[2]; }
  else return NO("Type a time like 3:05.");
  if (m > 59) return NO("Minutes go up to 59.");
  const norm = (x) => ((x % 12) + 12) % 12;
  return norm(h) === norm(a.h) && m === a.m ? OK : NO();
}

function checkComplex(input, a) {
  let s = String(input).trim().replace(/\s+/g, "");
  if (!s) return NO();
  let z;
  try {
    const ast = parse(s);
    if (varsOf(ast).length) return NO("Write it as a + bi.");
    z = evaluateC(ast, {});
  } catch { return NO("Write it as a + bi."); }
  const tol = a.tol != null ? a.tol : 1e-9;
  return near(z.re, a.re, tol) && near(z.im, a.im, tol) ? OK : NO();
}

function parseMatrix(s) {
  s = String(s).trim();
  let rows;
  if (/^\[\s*\[/.test(s)) {
    rows = s.replace(/^\[\s*\[/, "").replace(/\]\s*\]$/, "").split(/\]\s*,?\s*\[/);
  } else rows = s.replace(/^\[|\]$/g, "").split(/;|\n/);
  return rows.map((r) => r.trim().split(/[,\s]+/).filter(Boolean));
}
function checkMatrix(input, a) {
  const rows = parseMatrix(input);
  if (rows.length !== a.rows.length) return NO(`The answer has ${a.rows.length} rows.`);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].length !== a.rows[i].length) return NO(`Each row has ${a.rows[i].length} entries.`);
    for (let j = 0; j < rows[i].length; j++) {
      const r = parseRational(rows[i][j]);
      if (!r || !near(ratVal(r), a.rows[i][j], a.tol)) return NO();
    }
  }
  return OK;
}

const toIdxList = (input) => (Array.isArray(input) ? input : String(input).split(/[,\s]+/).filter(Boolean)).map(Number);

/* ------------------------------------------------------------------ main */

// No real answer is this long; longer input is refused before any parsing.
export const MAX_ANSWER_LENGTH = 1000;
const answerLength = (v) => (Array.isArray(v) ? v.reduce((s, x) => s + answerLength(x) + 1, 0) : String(v ?? "").length);
export function check(input, a, problem) {
  if (!a) return NO();
  if (input == null || (typeof input === "string" && !input.trim()) || (Array.isArray(input) && !input.length)) return { ok: false, blank: true, msg: "Type an answer first." };
  if (answerLength(input) > MAX_ANSWER_LENGTH) return NO("That answer is too long.");
  try {
    switch (a.kind) {
      case "num": return checkNum(input, a);
      case "frac": return checkFrac(input, a);
      case "money": return checkMoney(input, a);
      case "expr": return checkExpr(input, a);
      case "eq": return checkEq(input, a);
      case "set": return checkSet(input, a);
      case "list": return checkList(input, a);
      case "tuple": return checkTuple(input, a);
      case "choice": return Number(input) === a.index ? OK : NO();
      case "multi": {
        const got = [...new Set(toIdxList(input))].sort((x, y) => x - y), want = [...a.indices].sort((x, y) => x - y);
        if (got.length === want.length && got.every((x, i) => x === want[i])) return OK;
        const missing = want.filter((x) => !got.includes(x)).length, wrong = got.filter((x) => !want.includes(x)).length;
        return NO(wrong ? "At least one of your picks doesn't belong." : missing ? `Almost - you missed ${missing}.` : undefined);
      }
      case "order": {
        const got = toIdxList(input);
        if (got.length === a.order.length && got.every((x, i) => x === a.order[i])) return OK;
        // Equivalent orders: identical tiles (two "the" tiles) may swap, and a.alts lists other
        // accepted sequences, either as index arrays or as arrays of tile texts.
        const ch = problem && Array.isArray(problem.choices) ? problem.choices : null;
        if (got.length !== a.order.length || new Set(got).size !== got.length) return NO();
        const tx = (i) => (ch ? normText(ch[i]) : String(i));
        const gotSeq = got.map(tx).join("\u0001");
        const seqs = [a.order, ...(a.alts || [])].map((s) => s.map((x) => (typeof x === "number" ? tx(x) : normText(x))).join("\u0001"));
        return seqs.includes(gotSeq) ? OK : NO();
      }
      case "text": return checkText(input, a);
      case "compare": return checkCompare(input, a);
      case "ineq": return checkIneq(input, a);
      case "time": return checkTime(input, a);
      case "complex": return checkComplex(input, a);
      case "matrix": return checkMatrix(input, a);
    }
  } catch (e) {
    return NO("I couldn't read that.");
  }
  return NO("(unknown answer type)");
}

/* ---------------------------------------------------- canonical answers */

const cplx = (re, im) => {
  const r = fmt(re), i = fmt(Math.abs(im));
  if (im === 0) return r;
  const ip = i === "1" ? "i" : i + "i";
  if (re === 0) return (im < 0 ? "-" : "") + ip;
  return r + (im < 0 ? "-" : "+") + ip;
};

export function answerToInput(a) {
  switch (a.kind) {
    case "num": return fmt(a.value);
    case "frac": {
      const f = frac(a.n, a.d);
      if (f.d === 1) return String(f.n);
      if (a.mixedOnly && Math.abs(f.n) > f.d) { const w = Math.trunc(f.n / f.d); return `${w} ${Math.abs(f.n % f.d)}/${f.d}`; }
      return `${f.n}/${f.d}`;
    }
    case "money": return Number(a.value).toFixed(2);
    case "expr": return a.value;
    case "eq": return a.value;
    case "set": case "list": return a.items.map((x) => { const s = answerToInput(x); return Array.isArray(s) ? s.join(" ") : s; }).join(", ");
    case "tuple": return "(" + a.items.map(answerToInput).join(", ") + ")";
    case "choice": return String(a.index);
    case "multi": return a.indices.slice();
    case "order": return a.order.slice();
    case "text": return a.accept[0];
    case "compare": return a.value;
    case "ineq": { const v = typeof a.value === "object" ? `${a.value.n}/${a.value.d}` : fmt(a.value); return `${a.v || "x"}${a.op}${v}`; }
    case "time": return `${a.h}:${String(a.m).padStart(2, "0")}`;
    case "complex": return cplx(a.re, a.im);
    case "matrix": return "[" + a.rows.map((r) => "[" + r.map((x) => fmt(x)).join(",") + "]").join(",") + "]";
  }
  return "";
}

/* -------------------------------------------------------- TeX display */

export function exprToTex(str) {
  let ast;
  try { ast = parse(str); } catch { return String(str); }
  return astTex(ast);
}
const FN_TEX = { sin: "\\sin", cos: "\\cos", tan: "\\tan", sec: "\\sec", csc: "\\csc", cot: "\\cot", ln: "\\ln", log: "\\log", exp: "\\exp", asin: "\\arcsin", acos: "\\arccos", atan: "\\arctan", sinh: "\\sinh", cosh: "\\cosh", tanh: "\\tanh" };
const isNumLike = (n) => n.t === "num" || (n.t === "var" && n.n === "pi");
function astTex(n, parentPrec = 0) {
  const P = { "+": 1, "-": 1, "*": 2, "/": 2, neg: 2, "^": 4 };
  const wrap = (s, prec) => (prec < parentPrec ? `\\left(${s}\\right)` : s);
  switch (n.t) {
    case "num": return fmt(n.v);
    case "var": return { pi: "\\pi", theta: "\\theta", inf: "\\infty", alpha: "\\alpha", beta: "\\beta", lambda: "\\lambda", phi: "\\phi", mu: "\\mu", sigma: "\\sigma", omega: "\\omega", delta: "\\delta", gamma: "\\gamma", rho: "\\rho", tau: "\\tau" }[n.n] || n.n;
    case "neg": return wrap("-" + astTex(n.a, 3), 2);
    case "fact": return astTex(n.a, 5) + "!";
    case "fn": {
      const a = n.args;
      if (n.n === "sqrt") return `\\sqrt{${astTex(a[0])}}`;
      if (n.n === "cbrt") return `\\sqrt[3]{${astTex(a[0])}}`;
      if (n.n === "root") return `\\sqrt[${astTex(a[0])}]{${astTex(a[1])}}`;
      if (n.n === "abs") return `\\left|${astTex(a[0])}\\right|`;
      if (n.n === "logb") return `\\log_{${astTex(a[0])}}\\left(${astTex(a[1])}\\right)`;
      if (n.n === "log2") return `\\log_{2}\\left(${astTex(a[0])}\\right)`;
      if (n.n === "log10") return `\\log\\left(${astTex(a[0])}\\right)`;
      const name = FN_TEX[n.n] || `\\text{${n.n}}`;
      return `${name}\\left(${a.map((x) => astTex(x)).join(", ")}\\right)`;
    }
    case "bin": {
      const { op } = n;
      if (op === "+") return wrap(astTex(n.a, 1) + " + " + astTex(n.b, 1), 1);
      if (op === "-") return wrap(astTex(n.a, 1) + " - " + astTex(n.b, 2), 1);
      if (op === "/") return wrap(`\\frac{${astTex(n.a)}}{${astTex(n.b)}}`, 3);
      if (op === "^") {
        // e^x stays; x^(1/2) shown as power
        return wrap(astTex(n.a, 5) + "^{" + astTex(n.b) + "}", 4);
      }
      if (op === "*") {
        const L = astTex(n.a, 2), R = astTex(n.b, 2);
        // 3*x -> 3x ; 3*4 -> 3 \cdot 4 ; x*sqrt -> x\sqrt
        const needDot = (isNumLike(n.b) && n.b.t === "num") || /^[\d-]/.test(R) || (n.a.t === "num" && n.b.t === "bin" && n.b.op === "^" && n.b.a.t === "num");
        // (-1)*x -> -x
        if (n.a.t === "num" && n.a.v === 1) return R;
        if (n.a.t === "num" && n.a.v === -1) return wrap("-" + R, 2);
        return wrap(L + (needDot ? " \\cdot " : " ") + R, 2);
      }
    }
  }
  return "";
}

const opTex = { "<": "<", ">": ">", "<=": "\\le", ">=": "\\ge", "!=": "\\ne", "=": "=" };
export function formatAnswer(a, problem) {
  if (a.display) return a.display;
  const m = (x) => `$${x}$`;
  switch (a.kind) {
    case "num": return m(numTex(a.value)) + (a.unit ? " " + a.unit : problem && problem.unit ? " " + problem.unit : "");
    case "frac": return m(a.mixed || a.mixedOnly ? fMixedTex(frac(a.n, a.d)) : fTex(frac(a.n, a.d))) + (problem && problem.unit ? " " + problem.unit : "");
    case "money": { const v = Number(a.value); return (v < 0 ? "−" : "") + "\\$" + Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
    case "expr": return m(exprToTex(a.value)) + (a.upToConstant ? " $+ C$" : "");
    case "eq": { const [l, r] = a.value.split("="); return m(exprToTex(l) + " = " + exprToTex(r)); }
    case "set": return a.items.map((x) => formatAnswer(x)).join(", ");
    case "list": return a.items.map((x) => formatAnswer(x)).join(", ");
    case "tuple": return "(" + a.items.map((x) => formatAnswer(x)).join(", ") + ")";
    case "choice": return problem && problem.choices ? problem.choices[a.index] : `option ${a.index + 1}`;
    case "multi": return problem && problem.choices ? a.indices.map((i) => problem.choices[i]).join("; ") : a.indices.join(", ");
    case "order": return problem && problem.choices ? a.order.map((i) => problem.choices[i]).join(" → ") : a.order.join(", ");
    case "text": return a.accept[0];
    case "compare": return m(a.value);
    case "ineq": return m(`${a.v || "x"} ${opTex[a.op] || a.op} ${typeof a.value === "object" ? fTex(a.value) : numTex(a.value)}`);
    case "time": return `${a.h}:${String(a.m).padStart(2, "0")}`;
    case "complex": return m(cplx(a.re, a.im));
    case "matrix": return m(`\\mat{${a.rows.map((r) => r.map((x) => numTex(x)).join(",")).join(";")}}`);
  }
  return "";
}
const numTex = (v) => {
  const s = fmt(v);
  if (/e/.test(s)) return s;
  const [i, f] = s.split(".");
  const ii = i.replace(/\B(?=(\d{3})+(?!\d))/g, "{,}");
  return f ? ii + "." + f : ii;
};
// Plain text for read-aloud / copy (a light version).
export function answerPlain(a, problem) {
  return formatAnswer(a, problem);
}
