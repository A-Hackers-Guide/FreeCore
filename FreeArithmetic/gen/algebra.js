// FreeArithmetic — Algebra 1 (grade "9") and Algebra 2 (grade "11") generators.
// Pure ES module, no DOM. See engine/contract.js for the module/problem format.
// Every problem is built backwards from a clean answer, and problem.data carries
// the raw parameters (often the equation itself as expression strings) so the
// tests can re-check the answer independently.
import {
  gcd, lcm, frac, fAdd, fSub, fMul, fDiv, fNeg, fAbs, fTex, fStr, fVal, fPow,
  fmt, roundTo, polyTex, polyExpr, sgnTerm, lead, linTex, nCr, paren, ordinal,
} from "../engine/num.js";

/* ============================================================== helpers */

const T = String.raw;
const M = (s) => `$${s}$`;
const lv = (level, ...o) => o[Math.min(Math.max(level | 0, 1), o.length) - 1];
const N = (value, extra = {}) => ({ kind: "num", value, ...extra });
const F = (f) => { f = frac(f); return f.d === 1 ? N(f.n) : { kind: "frac", n: f.n, d: f.d }; };
const E = (value, vars = ["x"], extra = {}) => ({ kind: "expr", value, vars, ...extra });
const X = (value, display) => ({ kind: "expr", value, vars: [], exact: true, noVars: true, ...(display ? { display } : {}) });
const S = (items) => ({ kind: "set", items });
const TU = (...items) => ({ kind: "tuple", items });
const fS = (f) => { f = frac(f); return f.d === 1 ? `(${f.n})` : `(${f.n}/${f.d})`; };
const cf = (a) => (a === 1 ? "" : a === -1 ? "-" : String(a));
const opTex = { "<": "<", ">": ">", "<=": T`\le`, ">=": T`\ge` };
const flipOp = { "<": ">", ">": "<", "<=": ">=", ">=": "<=" };
const L = (a, b, v = "x") => `${a}*${v}+(${b})`;
const pt = (x, y) => `(${fTex(x)}, ${fTex(y)})`;
const mk = (q, a, hints, steps, data, extra = {}) => ({ q, a, hints, steps, data, ...extra });
const money = (x) => "\\$" + (Number.isInteger(x) ? String(x) : x.toFixed(2));

// Multiple choice: correct first, then distinct wrong options (max 5 total), shuffled.
function MC(r, correct, wrongs) {
  const opts = [correct];
  for (const w of wrongs) if (w != null && w !== "" && !opts.includes(w) && opts.length < 5) opts.push(w);
  r.shuffle(opts);
  return { choices: opts, a: { kind: "choice", index: opts.indexOf(correct) } };
}

// Polynomial helpers (coefficient arrays high -> low).
const pMul = (a, b) => { const o = Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { o[i + j] += x * y; })); return o; };
const pAdd = (a, b) => { const n = Math.max(a.length, b.length); const A = Array(n - a.length).fill(0).concat(a), B = Array(n - b.length).fill(0).concat(b); return A.map((x, i) => x + B[i]); };
const pScale = (a, k) => a.map((x) => x * k);
const pTrim = (a) => { let i = 0; while (i < a.length - 1 && a[i] === 0) i++; return a.slice(i); };
const pEval = (a, x) => a.reduce((s, c) => s * x + c, 0);
const PE = (c, v = "x") => polyExpr(c, v);
const PT = (c, v = "x") => polyTex(c, v);
const linF = (a, b, v = "x") => `(${linTex(a, b, v)})`;
const linS = (a, b, v = "x") => `(${a}*${v}+(${b}))`;

// Largest k with n = k^2 * m (m square-free). Returns [k, m].
function simpRad(n, idx = 2) {
  let k = 1, m = n;
  for (let f = 2; f ** idx <= m; f++) while (m % f ** idx === 0) { m /= f ** idx; k *= f; }
  return [k, m];
}
const radTex = (k, m) => (m === 1 ? String(k) : `${k === 1 ? "" : k === -1 ? "-" : k}\\sqrt{${m}}`);
const radStr = (k, m) => (m === 1 ? String(k) : `${k}*sqrt(${m})`);

// Exact roots of a x^2 + b x + c (D >= 0) as answers, with display.
function quadRootAnswers(a, b, c) {
  const D = b * b - 4 * a * c;
  const s = Math.round(Math.sqrt(D));
  if (s * s === D) {
    const r1 = frac(-b + s, 2 * a), r2 = frac(-b - s, 2 * a);
    const items = [F(r1)];
    if (D !== 0) items.push(F(r2));
    return { items, tex: D === 0 ? fTex(r1) : `${fTex(r1)}, ${fTex(r2)}`, rational: true };
  }
  const [k, m] = simpRad(D);
  let p = -b, q = k, d = 2 * a;
  const g = gcd(gcd(p, q), d);
  p /= g; q /= g; d /= g;
  if (d < 0) { p = -p; d = -d; }
  const items = [1, -1].map((sg) => {
    const num = `${p}${sg > 0 ? "+" : "-"}${q}*sqrt(${m})`;
    const str = d === 1 ? num : `(${num})/${d}`;
    const numT = `${p === 0 ? "" : p}${sg > 0 ? (p === 0 ? "" : " + ") : " - "}${radTex(q, m)}`;
    return X(str, M(d === 1 ? numT : `\\dfrac{${numT}}{${d}}`));
  });
  const pm = `${p === 0 ? "" : p + " "}\\pm ${radTex(q, m)}`;
  return { items, tex: d === 1 ? pm : `\\dfrac{${pm}}{${d}}`, rational: false, p, q, m, d };
}

// Steps for solving A x + B = C x + D (integers). Returns { st, sol }.
function linSolve(A, B, C, D, v = "x") {
  const st = [];
  let a = A, b = B, d = D;
  if (C !== 0) {
    st.push(`${C > 0 ? "Subtract" : "Add"} ${M(lead(Math.abs(C), v))} ${C > 0 ? "from" : "to"} both sides: ${M(`${linTex(a - C, b, v)} = ${d}`)}.`);
    a -= C;
  }
  if (b !== 0) {
    st.push(`${b > 0 ? "Subtract" : "Add"} ${Math.abs(b)} ${b > 0 ? "from" : "to"} both sides: ${M(`${lead(a, v)} = ${d - b}`)}.`);
    d -= b;
  }
  const sol = frac(d, a);
  if (a !== 1) st.push(`Divide both sides by ${paren(a)}: ${M(`${v} = ${fTex(sol)}`)}.`);
  return { st, sol };
}

const lineEqStr = (m, b) => `y=${fS(m)}*x+${fS(b)}`;
const lineTex = (m, b) => `y = ${polyTex([frac(m), frac(b)])}`.replace(/= $/, "= 0");
const lineAns = (m, b) => ({ kind: "eq", value: lineEqStr(m, b), vars: ["x", "y"], display: M(lineTex(m, b)) });

/* ======================================================= ALGEBRA 1 (9) */

const G = {};

/* ---------------------------------------------------- linear equations */

G["a.linEq"] = {
  lesson: T`To **solve** an equation, find the value of the variable that makes both sides equal. Whatever you do to one side you must do to the other, so the balance is never broken.

Work in a sensible order: clear brackets by distributing, combine like terms on each side, gather the $x$-terms on one side and the plain numbers on the other, and finally divide by the number multiplying $x$.

When fractions appear, multiplying every term by a common denominator turns the equation into one with whole numbers.

Always check by substituting your answer into the **original** equation — both sides should come out equal.`,
  gen(r, level, params = {}) {
    const type = params.type || "two";
    const big = lv(level, 6, 10, 12, 15, 20);
    const s = level === 1 ? r.int(1, 10) : r.int(-big, big);
    let q, A, B, C, D, eq, pre = [];
    if (type === "two") {
      const a = r.int(2, lv(level, 5, 8, 9, 12, 15)) * (level >= 3 ? r.sign() : 1);
      const b = level === 1 ? r.int(1, 12) : r.nz(-big, big);
      let c = a * s + b;
      if (level === 5 && r.chance(0.5)) c += r.int(1, Math.abs(a) - 1);
      [A, B, C, D] = [a, b, 0, c];
      q = T`Solve for $x$: $${linTex(a, b)} = ${c}$`;
      eq = [L(a, b), `${c}`];
    } else if (type === "multi") {
      const a = r.int(2, lv(level, 4, 6, 7, 8, 9)) * (level >= 3 ? r.sign() : 1);
      const b = r.nz(-lv(level, 5, 8, 9, 10, 12), lv(level, 5, 8, 9, 10, 12));
      if (level <= 2) {
        let c = r.int(1, 5) * (level === 2 ? r.sign() : 1);
        if (a + c === 0) c += 1;
        const d = a * (s + b) + c * s;
        [A, B, C, D] = [a + c, a * b, 0, d];
        q = T`Solve for $x$: $${cf(a)}(x ${sgnTerm(b).trim()})${sgnTerm(c, "x")} = ${d}$`;
        pre = [T`Distribute: $${linTex(a, a * b)}${sgnTerm(c, "x")} = ${d}$.`, T`Combine like terms: $${linTex(a + c, a * b)} = ${d}$.`];
        eq = [`${a}*(x+(${b}))+${c}*x`, `${d}`];
      } else {
        let c = r.nz(-6, 6);
        while (c === a || c === 0) c = c >= 6 ? -6 : c + 1;
        const e = r.nz(-9, 9);
        let d = a * (s + b) - c * (s + e);
        if (level === 5 && r.chance(0.5)) d += r.int(1, 3);
        [A, B, C, D] = [a, a * b, c, c * e + d];
        q = T`Solve for $x$: $${cf(a)}(x ${sgnTerm(b).trim()}) = ${cf(c)}(x ${sgnTerm(e).trim()})${sgnTerm(d)}$`;
        pre = [T`Distribute on both sides and combine: $${linTex(a, a * b)} = ${linTex(c, c * e + d)}$.`];
        eq = [`${a}*(x+(${b}))`, `${c}*(x+(${e}))+(${d})`];
      }
    } else if (type === "both") {
      let a = r.nz(-lv(level, 9, 9, 12, 15, 18), lv(level, 9, 9, 12, 15, 18)), c = r.nz(-9, 9);
      if (level === 1) { a = r.int(3, 9); c = r.int(1, a - 1); }
      while (a === c || c === 0) c = c >= 9 ? -9 : c + 1;
      const b = r.nz(-big, big);
      let d = a * s + b - c * s;
      if (level === 5 && r.chance(0.5)) d += r.int(1, 3);
      [A, B, C, D] = [a, b, c, d];
      q = T`Solve for $x$: $${linTex(a, b)} = ${linTex(c, d)}$`;
      eq = [L(a, b), L(c, d)];
    } else {
      // fractions
      if (level <= 2) {
        const qd = r.int(2, lv(level, 5, 6)), pn = level === 1 ? 1 : r.int(2, 5);
        const g = gcd(pn, qd), p = pn / g, dd = qd / g;
        const s2 = dd * r.int(level === 1 ? 1 : -6, 6);
        const b = r.nz(-9, 9), c = (p * s2) / dd + b;
        const coefT = p === 1 ? `\\frac{x}{${dd}}` : `\\frac{${p}}{${dd}}x`;
        q = T`Solve for $x$: $${coefT}${sgnTerm(b)} = ${c}$`;
        eq = [`${p}*x/${dd}+(${b})`, `${c}`];
        const steps = [
          T`${b > 0 ? "Subtract" : "Add"} ${Math.abs(b)} ${b > 0 ? "from" : "to"} both sides: $${coefT} = ${c - b}$.`,
          T`Multiply both sides by ${p === 1 ? dd : `$\\frac{${dd}}{${p}}$`}: $x = ${s2}$.`,
        ];
        return mk(q, N(s2), [
          "First move the constant term to the other side.",
          T`To undo dividing by ${dd}, multiply by ${dd}${p === 1 ? "" : ` (and divide by ${p})`}.`,
        ], steps, { type, eq, A: p / dd, B: b, C: 0, D: c }, { prompt: "x =" });
      }
      const m = r.int(2, lv(level, 3, 3, 5, 7, 9));
      let n = r.int(2, lv(level, 3, 3, 6, 8, 9));
      if (n === m) n = m + 1;
      const k = r.nz(-6, 6), s2 = r.int(-12, 12);
      const b = m * k - s2, c = n * k - s2;
      q = T`Solve for $x$: $\dfrac{${linTex(1, b)}}{${m}} = \dfrac{${linTex(1, c)}}{${n}}$`;
      eq = [`(x+(${b}))/${m}`, `(x+(${c}))/${n}`];
      [A, B, C, D] = [n, n * b, m, m * c];
      pre = [T`Multiply both sides by $${m * n}$ (cross-multiply): $${n}(${linTex(1, b)}) = ${m}(${linTex(1, c)})$.`, T`Distribute: $${linTex(n, n * b)} = ${linTex(m, m * c)}$.`];
    }
    const { st, sol } = linSolve(A, B, C, D);
    const steps = [...pre, ...st, T`Check by substituting $x = ${fTex(sol)}$ into the original equation. So $x = ${fTex(sol)}$.`];
    const hints = {
      two: ["Undo the addition or subtraction first.", T`Then divide both sides by the coefficient of $x$.`],
      multi: ["Distribute to remove the brackets, then combine like terms.", T`Gather the $x$-terms on one side and the numbers on the other.`, T`Finally divide by the coefficient of $x$.`],
      both: [T`Move all the $x$-terms to one side by adding or subtracting.`, "Then move the constant terms to the other side.", T`Divide by the coefficient of $x$.`],
      frac: ["Multiply both sides by both denominators to clear the fractions.", "Distribute, then gather like terms."],
    }[type];
    return mk(q, F(sol), hints, steps, { type, eq, A, B, C, D }, { prompt: "x =" });
  },
};

const LITERAL = [
  { id: "rect", lv: 1, tex: "A = lw", v: "w", ans: "A/l", vars: ["A", "l"], at: T`w = \dfrac{A}{l}`, st: [T`$w$ is multiplied by $l$, so divide both sides by $l$.`] },
  { id: "drt", lv: 1, tex: "d = rt", v: "t", ans: "d/r", vars: ["d", "r"], at: T`t = \dfrac{d}{r}`, st: [T`$t$ is multiplied by $r$, so divide both sides by $r$.`] },
  { id: "perim", lv: 2, tex: "P = 2l + 2w", v: "w", ans: "(P-2*l)/2", vars: ["P", "l"], at: T`w = \dfrac{P - 2l}{2}`, st: [T`Subtract $2l$: $P - 2l = 2w$.`, T`Divide by 2.`] },
  { id: "slope", lv: 2, tex: "y = mx + b", v: "x", ans: "(y-b)/m", vars: ["y", "b", "m"], at: T`x = \dfrac{y - b}{m}`, st: [T`Subtract $b$: $y - b = mx$.`, T`Divide by $m$.`] },
  { id: "kin", lv: 2, tex: "v = u + at", v: "t", ans: "(v-u)/a", vars: ["v", "u", "a"], at: T`t = \dfrac{v - u}{a}`, st: [T`Subtract $u$: $v - u = at$.`, T`Divide by $a$.`] },
  { id: "tri", lv: 3, tex: T`A = \frac{1}{2}bh`, v: "h", ans: "2*A/b", vars: ["A", "b"], at: T`h = \dfrac{2A}{b}`, st: [T`Multiply both sides by 2: $2A = bh$.`, T`Divide by $b$.`] },
  { id: "std", lv: 3, tex: "ax + by = c", v: "y", ans: "(c-a*x)/b", vars: ["a", "b", "c", "x"], at: T`y = \dfrac{c - ax}{b}`, st: [T`Subtract $ax$: $by = c - ax$.`, T`Divide by $b$.`] },
  { id: "interest", lv: 3, tex: "S = Prt", v: "r", ans: "S/(P*t)", vars: ["S", "P", "t"], at: T`r = \dfrac{S}{Pt}`, st: [T`$r$ is multiplied by $Pt$, so divide both sides by $Pt$.`] },
  { id: "cyl", lv: 4, tex: T`V = \pi r^{2}h`, v: "h", ans: "V/(pi*r^2)", vars: ["V", "r"], at: T`h = \dfrac{V}{\pi r^{2}}`, st: [T`$h$ is multiplied by $\pi r^{2}$, so divide both sides by $\pi r^{2}$.`] },
  { id: "temp", lv: 4, tex: T`C = \frac{5}{9}(F - 32)`, v: "F", ans: "9*C/5+32", vars: ["C"], at: T`F = \dfrac{9}{5}C + 32`, st: [T`Multiply both sides by $\frac{9}{5}$: $\frac{9}{5}C = F - 32$.`, T`Add 32.`] },
  { id: "ptslope", lv: 4, tex: "y - k = m(x - h)", v: "x", ans: "(y-k)/m+h", vars: ["y", "k", "m", "h"], at: T`x = \dfrac{y - k}{m} + h`, st: [T`Divide by $m$: $\frac{y-k}{m} = x - h$.`, T`Add $h$.`] },
  { id: "temp2", lv: 4, tex: T`F = \frac{9}{5}C + 32`, v: "C", ans: "5*(F-32)/9", vars: ["F"], at: T`C = \dfrac{5}{9}(F - 32)`, st: [T`Subtract 32: $F - 32 = \frac{9}{5}C$.`, T`Multiply by $\frac{5}{9}$.`] },
  { id: "trap", lv: 5, tex: T`A = \frac{1}{2}h(a + b)`, v: "h", ans: "2*A/(a+b)", vars: ["A", "a", "b"], at: T`h = \dfrac{2A}{a + b}`, st: [T`Multiply by 2: $2A = h(a + b)$.`, T`Divide by $(a + b)$.`] },
  { id: "cylsa", lv: 5, tex: T`S = 2\pi r^{2} + 2\pi rh`, v: "h", ans: "(S-2*pi*r^2)/(2*pi*r)", vars: ["S", "r"], at: T`h = \dfrac{S - 2\pi r^{2}}{2\pi r}`, st: [T`Subtract $2\pi r^{2}$: $S - 2\pi r^{2} = 2\pi rh$.`, T`Divide by $2\pi r$.`] },
  { id: "avg", lv: 5, tex: T`m = \frac{a + b + c}{3}`, v: "c", ans: "3*m-a-b", vars: ["m", "a", "b"], at: "c = 3m - a - b", st: [T`Multiply by 3: $3m = a + b + c$.`, T`Subtract $a$ and $b$.`] },
  { id: "lens", lv: 5, tex: T`P = \frac{k}{V}`, v: "V", ans: "k/P", vars: ["k", "P"], at: T`V = \dfrac{k}{P}`, st: [T`Multiply both sides by $V$: $PV = k$.`, T`Divide by $P$.`] },
];

G["a.literal"] = {
  lesson: T`A **literal equation** (a formula) has several letters. Solving it *for* one letter means getting that letter alone on one side, with everything else on the other side.

Use exactly the same moves as with numbers: undo addition and subtraction first, then undo multiplication and division. Treat every other letter as if it were a number you cannot simplify.

This is useful whenever you know all the quantities in a formula except one — rearrange first, then substitute.`,
  gen(r, level) {
    const pool = LITERAL.filter((f) => f.lv === level || f.lv === level - 1 || (level >= 5 && f.lv >= 4));
    const f = r.pick(pool);
    const vars = Array.from(new Set([...f.vars])).sort();
    return mk(T`Solve the formula $${f.tex}$ for $${f.v}$.`, E(f.ans, vars, { display: M(f.at) }),
      [T`Which operations are being done to $${f.v}$? Undo them in reverse order.`, "Treat the other letters like numbers."],
      [...f.st, T`So $${f.at}$.`], { id: f.id, v: f.v, lv: f.lv, nVars: f.vars.length }, { prompt: T`${f.v} =` });
  },
};

/* --------------------------------------------------------- inequalities */

G["a.ineq"] = {
  lesson: T`An **inequality** is solved almost exactly like an equation: add, subtract, multiply or divide both sides by the same number.

There is one extra rule. When you **multiply or divide both sides by a negative number, flip the inequality sign** ($<$ becomes $>$, $\le$ becomes $\ge$). For example $-2x < 6$ becomes $x > -3$.

The answer is a whole range of numbers. Test one value from your range in the original inequality to make sure the sign points the right way.`,
  gen(r, level, params = {}) {
    const type = params.type || "two";
    const op = r.pick(["<", ">", "<=", ">="]);
    const big = lv(level, 8, 10, 12, 15, 20);
    const s = r.int(-big, big);
    let a = r.int(2, lv(level, 6, 8, 9, 12, 12)), c = 0;
    if (level >= 2 && r.chance(0.5)) a = -a;
    if (type === "both") { c = r.nz(-9, 9); if (c === a) c = a + 1; if (c === 0) c = 1; }
    const k = a - c;
    const b = r.nz(-big, big);
    let d = k * s + b;
    if (level === 5 && r.chance(0.5) && Math.abs(k) > 1) d += r.int(1, Math.abs(k) - 1);
    const sol = frac(d - b, k);
    const finalOp = k < 0 ? flipOp[op] : op;
    const lhsT = linTex(a, b), rhsT = c ? linTex(c, d) : String(d);
    const steps = [];
    if (c) steps.push(T`${c > 0 ? "Subtract" : "Add"} $${lead(Math.abs(c), "x")}$ on both sides: $${linTex(k, b)} ${opTex[op]} ${d}$.`);
    steps.push(T`${b > 0 ? "Subtract" : "Add"} ${Math.abs(b)} on both sides: $${lead(k, "x")} ${opTex[op]} ${d - b}$.`);
    steps.push(k < 0 ? T`Divide by $${k}$. Because it is negative, **flip** the sign: $x ${opTex[finalOp]} ${fTex(sol)}$.` : T`Divide by $${k}$: $x ${opTex[finalOp]} ${fTex(sol)}$.`);
    return mk(T`Solve the inequality: $${lhsT} ${opTex[op]} ${rhsT}$`,
      { kind: "ineq", v: "x", op: finalOp, value: sol.d === 1 ? sol.n : { n: sol.n, d: sol.d } },
      ["Solve it as if it were an equation.", "If you divide or multiply by a negative number, reverse the inequality sign."],
      steps, { lhs: L(a, b), rhs: c ? L(c, d) : `${d}`, op }, { prompt: "" });
  },
};

// Compound and absolute value inequalities (multiple choice of solution sets).
const andTex = (lo, s1, s2, hi) => M(`${lo} ${s1 ? "<" : "\\le"} x ${s2 ? "<" : "\\le"} ${hi}`);
const orTex = (lo, s1, s2, hi) => M(`x ${s1 ? "<" : "\\le"} ${lo} \\text{ or } x ${s2 ? ">" : "\\ge"} ${hi}`);

G["a.compound"] = {
  lesson: T`A **compound inequality** joins two inequalities. With **and**, a number must satisfy both, so the solutions lie *between* two values: $-1 < x \le 4$. With **or**, a number may satisfy either, so the solutions point *outward*: $x < -1$ or $x > 4$.

To solve $c_1 < ax + b < c_2$, do the same thing to all three parts at once. Dividing by a negative flips both signs.

For absolute value, $|u|$ is the distance of $u$ from 0. So $|u| < c$ means $-c < u < c$ (a "between" answer), and $|u| > c$ means $u < -c$ or $u > c$ (an "outward" answer).`,
  gen(r, level, params = {}) {
    const kind = params.kind || "and";
    const span = lv(level, 6, 8, 10, 12, 14);
    const lo = r.int(-span, span - 2), hi = lo + r.int(2, span);
    let s1 = r.chance(0.5), s2 = r.chance(0.5);
    let a = r.int(lv(level, 1, 2, 2, 2, 3), lv(level, 3, 5, 6, 7, 8));
    if ((kind === "and" || kind === "or") && level >= 3 && r.chance(0.5)) a = -a;
    let q, correct, wrongs, data, steps, hints;
    if (kind === "and") {
      const b = r.nz(-9, 9);
      // build c1 op1 ax+b op2 c2 whose solution is lo s1 x s2 hi
      let c1, c2, o1, o2;
      if (a > 0) { c1 = a * lo + b; c2 = a * hi + b; o1 = s1; o2 = s2; } else { c1 = a * hi + b; c2 = a * lo + b; o1 = s2; o2 = s1; }
      q = T`Solve: $${c1} ${o1 ? "<" : "\\le"} ${linTex(a, b)} ${o2 ? "<" : "\\le"} ${c2}$`;
      correct = andTex(lo, s1, s2, hi);
      wrongs = [andTex(lo, !s1, s2, hi), andTex(lo, s1, !s2, hi), orTex(lo, s1, s2, hi), andTex(lo - 1, s1, s2, hi + 1), andTex(lo + 1, s1, s2, hi - 1), andTex(lo, !s1, !s2, hi)];
      data = { kind, a, b, c1, c2, strict1: o1, strict2: o2 };
      steps = [T`${b > 0 ? "Subtract" : "Add"} ${Math.abs(b)} in all three parts: $${c1 - b} ${o1 ? "<" : "\\le"} ${lead(a, "x")} ${o2 ? "<" : "\\le"} ${c2 - b}$.`,
        a > 0 ? T`Divide all three parts by ${a}: ${correct}.` : T`Divide all three parts by $${a}$ and flip both signs, then rewrite from smallest to largest: ${correct}.`];
      hints = ["Whatever you do to the middle, do to both outer parts as well.", "Dividing by a negative number flips both inequality signs."];
    } else if (kind === "or") {
      // part 1 gives x (s1) lo ; part 2 gives x (s2) hi
      const parts = [];
      for (const [dir, bound, strict] of [["<", lo, s1], [">", hi, s2]]) {
        let aa = r.int(1, lv(level, 3, 4, 5, 6, 7));
        if (level >= 3 && r.chance(0.5)) aa = -aa;
        const bb = r.nz(-9, 9);
        const xop = dir === "<" ? (strict ? "<" : "<=") : (strict ? ">" : ">=");
        const op = aa < 0 ? flipOp[xop] : xop;
        parts.push({ a: aa, b: bb, op, c: aa * bound + bb });
      }
      q = T`Solve: $${linTex(parts[0].a, parts[0].b)} ${opTex[parts[0].op]} ${parts[0].c}$ **or** $${linTex(parts[1].a, parts[1].b)} ${opTex[parts[1].op]} ${parts[1].c}$`;
      correct = orTex(lo, s1, s2, hi);
      wrongs = [andTex(lo, s1, s2, hi), orTex(lo, !s1, s2, hi), orTex(lo, s1, !s2, hi), orTex(lo - 1, s1, s2, hi + 1), orTex(lo + 1, s1, s2, hi - 1)];
      data = { kind, parts };
      steps = parts.map((p, i) => T`Part ${i + 1}: $${linTex(p.a, p.b)} ${opTex[p.op]} ${p.c}$ gives $${lead(p.a, "x")} ${opTex[p.op]} ${p.c - p.b}$, so $x ${opTex[p.a < 0 ? flipOp[p.op] : p.op]} ${(p.c - p.b) / p.a}$${p.a < 0 ? " (sign flipped)" : ""}.`);
      steps.push(T`Join with "or": ${correct}.`);
      hints = ["Solve each inequality separately.", "Remember to flip the sign when dividing by a negative.", "\"Or\" keeps every number that works for either part."];
    } else {
      // absolute value: |a x + b| op c
      const less = kind === "absLess";
      if ((a * (hi - lo)) % 2 !== 0) a *= 2;
      const c = (a * (hi - lo)) / 2, b = (-a * (lo + hi)) / 2;
      const strict = r.chance(0.5);
      s1 = strict; s2 = strict;
      const op = less ? (strict ? "<" : "<=") : (strict ? ">" : ">=");
      q = T`Solve: $|${linTex(a, b)}| ${opTex[op]} ${c}$`;
      correct = less ? andTex(lo, strict, strict, hi) : orTex(lo, strict, strict, hi);
      wrongs = less
        ? [orTex(lo, strict, strict, hi), andTex(lo, !strict, !strict, hi), andTex(-hi, strict, strict, hi), andTex(lo - 1, strict, strict, hi + 1), andTex(-c, strict, strict, c)]
        : [andTex(lo, strict, strict, hi), orTex(lo, !strict, !strict, hi), orTex(-hi, strict, strict, hi), orTex(lo - 1, strict, strict, hi + 1), orTex(-c, strict, strict, c)];
      data = { kind, a, b, c, op };
      const mid = less ? T`$-${c} ${opTex[op]} ${linTex(a, b)} ${opTex[op]} ${c}$` : T`$${linTex(a, b)} ${opTex[flipOp[op]]} -${c}$ or $${linTex(a, b)} ${opTex[op]} ${c}$`;
      steps = [less ? T`$|u| ${opTex[op]} ${c}$ means $u$ is within ${c} of zero: ${mid}.` : T`$|u| ${opTex[op]} ${c}$ means $u$ is more than ${c} away from zero: ${mid}.`,
        b === 0 ? T`Divide by ${a}: ${correct}.` : T`${b > 0 ? "Subtract" : "Add"} ${Math.abs(b)}, then divide by ${a}: ${correct}.`];
      hints = [less ? T`$|u| < c$ becomes the "between" inequality $-c < u < c$.` : T`$|u| > c$ becomes two pieces: $u < -c$ or $u > c$.`, "Then solve for x in each part."];
    }
    return mk(q, null, hints, steps, data, MC(r, correct, wrongs));
  },
};

G["a.absEq"] = {
  lesson: T`The **absolute value** $|u|$ is the distance of $u$ from zero, so it is never negative. If $|u| = 5$, then $u$ could be $5$ **or** $-5$.

To solve, first get the absolute value alone on one side. Then split into two equations, $u = c$ and $u = -c$, and solve each one.

If the isolated absolute value equals a negative number there is no solution, because a distance cannot be negative.`,
  gen(r, level) {
    let a = level === 1 ? 1 : r.int(1, lv(level, 1, 3, 5, 6, 7)) * (level >= 3 ? r.sign() : 1);
    const b = r.nz(-lv(level, 6, 8, 10, 12, 14), lv(level, 6, 8, 10, 12, 14));
    const c = r.int(1, lv(level, 8, 10, 12, 15, 20));
    let k = 1, m = 0;
    if (level >= 4) { k = r.int(2, 4) * (level === 5 ? r.sign() : 1); m = r.nz(-9, 9); }
    const n = k * c + m;
    const r1 = frac(c - b, a), r2 = frac(-c - b, a);
    const inner = linTex(a, b);
    const lhsT = `${cf(k)}|${inner}|${sgnTerm(m)}`;
    const steps = [];
    if (k !== 1 || m !== 0) steps.push(T`Isolate the absolute value: ${m ? `${m > 0 ? "subtract" : "add"} ${Math.abs(m)}` : ""}${m && k !== 1 ? ", then " : ""}${k !== 1 ? `divide by ${paren(k)}` : ""} to get $|${inner}| = ${c}$.`);
    steps.push(T`Split into two equations: $${inner} = ${c}$ or $${inner} = -${c}$.`);
    steps.push(T`Solve each: $x = ${fTex(r1)}$ or $x = ${fTex(r2)}$.`);
    return mk(T`Solve: $${lhsT} = ${n}$. Give all solutions.`, S([F(r1), F(r2)]),
      ["Get the absolute value by itself first.", T`The expression inside can equal $${c}$ or $-${c}$.`],
      steps, { lhs: `${k}*abs(${L(a, b)})+(${m})`, rhs: `${n}`, a, b, c, k, m });
  },
};

/* --------------------------------------------------------------- lines */

G["a.slope2"] = {
  lesson: T`The **slope** of a line measures its steepness: how much $y$ changes for each step of 1 in $x$.

For two points $(x_1, y_1)$ and $(x_2, y_2)$: $m = \dfrac{y_2 - y_1}{x_2 - x_1}$ ("rise over run").

A positive slope rises to the right, a negative slope falls, a slope of 0 is horizontal. Subtract in the same order on top and bottom.`,
  gen(r, level) {
    const R = lv(level, 6, 8, 10, 12, 15);
    let x1, y1, x2, y2;
    for (let t = 0; t < 50; t++) {
      x1 = r.int(level === 1 ? 0 : -R, R); y1 = r.int(level === 1 ? 0 : -R, R);
      x2 = r.int(level === 1 ? 0 : -R, R); y2 = r.int(level === 1 ? 0 : -R, R);
      if (x1 === x2) continue;
      const m = frac(y2 - y1, x2 - x1);
      if (level === 1 && (m.d !== 1 || m.n <= 0)) continue;
      if (level === 2 && m.d !== 1) continue;
      break;
    }
    if (x1 === x2) x2 = x1 + 1;
    const m = frac(y2 - y1, x2 - x1);
    return mk(T`Find the slope of the line through $${pt(x1, y1)}$ and $${pt(x2, y2)}$.`, F(m),
      [T`Use $m = \dfrac{y_2 - y_1}{x_2 - x_1}$.`, T`Rise: $${y2} - ${paren(y1)} = ${y2 - y1}$. Run: $${x2} - ${paren(x1)} = ${x2 - x1}$.`],
      [T`$m = \dfrac{${y2} - ${paren(y1)}}{${x2} - ${paren(x1)}} = \dfrac{${y2 - y1}}{${x2 - x1}}$`, T`Simplify: $m = ${fTex(m)}$.`],
      { x1, y1, x2, y2 }, {
        prompt: "m =",
        visual: level <= 3 ? { type: "plane", xmin: -R - 1, xmax: R + 1, ymin: -R - 1, ymax: R + 1, grid: true, points: [{ x: x1, y: y1 }, { x: x2, y: y2 }], segments: [[x1, y1, x2, y2]] } : undefined,
      });
  },
};

G["a.lineStd"] = {
  lesson: T`A line in **standard form** looks like $Ax + By = C$. To read its slope, solve for $y$: $y = -\dfrac{A}{B}x + \dfrac{C}{B}$. The slope is $-\dfrac{A}{B}$ and the $y$-intercept is $\dfrac{C}{B}$.

The **intercepts** are where the line crosses the axes. For the $x$-intercept set $y = 0$; for the $y$-intercept set $x = 0$. Intercepts are points, written $(x, 0)$ and $(0, y)$.`,
  gen(r, level, params = {}) {
    const what = params.what || "slope";
    const R = lv(level, 5, 7, 9, 10, 12);
    let A, B, C;
    for (let t = 0; t < 60; t++) {
      A = r.nz(-R, R); B = level === 1 ? r.pick([1, -1, 2]) : r.nz(-R, R); C = r.int(-R * 3, R * 3);
      if (gcd(gcd(A, B), C) !== 1 && C !== 0) continue;
      if (what !== "slope" && level <= 3 && (C % A !== 0 || C % B !== 0)) continue;
      break;
    }
    const eqT = `${linTex(A, 0)}${sgnTerm(B, "y")} = ${C}`;
    if (what === "slope") {
      const m = frac(-A, B);
      return mk(T`What is the slope of the line $${eqT}$?`, F(m),
        [T`Solve for $y$ to get the form $y = mx + b$.`, T`Subtract $${lead(A, "x")}$ from both sides, then divide by ${paren(B)}.`],
        [T`$${lead(B, "y")} = ${linTex(-A, C)}$`, T`$y = ${polyTex([m, frac(C, B)])}$`, T`The slope is $${fTex(m)}$.`],
        { what, A, B, C }, { prompt: "m =" });
    }
    const isX = what === "xint" || (what === "intercept" && r.chance(0.5));
    const v = isX ? frac(C, A) : frac(C, B);
    const ans = isX ? TU(F(v), N(0)) : TU(N(0), F(v));
    return mk(T`Find the **${isX ? "x" : "y"}-intercept** of $${eqT}$. Write it as a point.`, ans,
      [isX ? T`On the $x$-axis, $y = 0$.` : T`On the $y$-axis, $x = 0$.`, isX ? T`Solve $${lead(A, "x")} = ${C}$.` : T`Solve $${lead(B, "y")} = ${C}$.`],
      [isX ? T`Set $y = 0$: $${lead(A, "x")} = ${C}$, so $x = ${fTex(v)}$.` : T`Set $x = 0$: $${lead(B, "y")} = ${C}$, so $y = ${fTex(v)}$.`, T`The intercept is $${isX ? pt(v, 0) : pt(0, v)}$.`],
      { what: isX ? "xint" : "yint", A, B, C });
  },
};

function pickSlope(r, level) {
  if (level === 1) return frac(r.int(1, 3));
  if (level === 2) return frac(r.nz(-4, 4));
  const d = r.int(2, lv(level, 2, 2, 3, 4, 5));
  let n = r.nz(-5, 5);
  if (gcd(n, d) !== 1) n = n > 0 ? 1 : -1;
  return frac(n, d);
}

G["a.line2pts"] = {
  lesson: T`To write the equation of a line through two points:

1. Find the slope $m = \dfrac{y_2 - y_1}{x_2 - x_1}$.
2. Substitute one point into $y = mx + b$ and solve for the $y$-intercept $b$.
3. Write $y = mx + b$ with your numbers.

On a graph, read the $y$-intercept where the line crosses the $y$-axis, and count rise over run between two grid points to get the slope.`,
  gen(r, level, params = {}) {
    const graph = !!params.graph;
    const m = pickSlope(r, level);
    const b = r.int(-lv(level, 4, 5, 6, 6, 6), lv(level, 4, 5, 6, 6, 6));
    const j = r.int(-2, 1), k = r.int(1, 2) * (r.chance(0.5) ? 1 : 1);
    const x1 = m.d * j, y1 = m.n * j + b, x2 = x1 + m.d * k, y2 = y1 + m.n * k;
    const R = Math.max(10, Math.abs(x1), Math.abs(x2), Math.abs(y1), Math.abs(y2)) + 1;
    const q = graph ? T`Write the equation of the line shown in slope-intercept form, $y = mx + b$.`
      : T`Write the equation of the line through $${pt(x1, y1)}$ and $${pt(x2, y2)}$ in slope-intercept form.`;
    const hints = graph ? [T`Where does the line cross the $y$-axis? That is $b$.`, "Count the rise and run between two grid points the line passes through."]
      : [T`Find the slope first: $m = \dfrac{${y2} - ${paren(y1)}}{${x2} - ${paren(x1)}}$.`, T`Substitute one point into $y = mx + b$ to find $b$.`];
    const steps = [T`Slope: $m = \dfrac{${y2 - y1}}{${x2 - x1}} = ${fTex(m)}$.`,
      graph ? T`The line crosses the $y$-axis at $(0, ${b})$, so $b = ${b}$.` : T`Substitute $${pt(x1, y1)}$: $${y1} = ${fTex(m)}\cdot ${paren(x1)} + b$, so $b = ${b}$.`,
      T`Equation: $${lineTex(m, b)}$.`];
    return mk(q, lineAns(m, b), hints, steps, { m: fVal(m), b, x1, y1, x2, y2 }, {
      visual: graph ? { type: "plane", xmin: -R, xmax: R, ymin: -R, ymax: R, grid: true, lines: [{ m: fVal(m), b }], points: [{ x: x1, y: y1 }, { x: x2, y: y2 }] } : undefined,
    });
  },
};

G["a.linePS"] = {
  lesson: T`If you know one point $(x_1, y_1)$ on a line and its slope $m$, use **point-slope form**: $y - y_1 = m(x - x_1)$.

You can leave the answer in point-slope form, or distribute and add $y_1$ to both sides to reach slope-intercept form $y = mx + b$. Both describe the same line.`,
  gen(r, level) {
    const m = pickSlope(r, level);
    const x1 = m.d * r.int(-3, 3), y1 = r.int(-lv(level, 5, 8, 9, 10, 12), lv(level, 5, 8, 9, 10, 12));
    const b = fSub(frac(y1), fMul(m, frac(x1)));
    return mk(T`Write an equation of the line with slope $${fTex(m)}$ that passes through $${pt(x1, y1)}$.`, lineAns(m, b),
      [T`Start from point-slope form $y - y_1 = m(x - x_1)$.`, T`Substitute: $y - ${paren(y1)} = ${fTex(m)}(x - ${paren(x1)})$, then simplify.`],
      [T`Point-slope form: $y - ${paren(y1)} = ${fTex(m)}(x - ${paren(x1)})$.`, T`Distribute: $y - ${paren(y1)} = ${polyTex([m, fNeg(fMul(m, frac(x1)))])}$.`, T`Add ${paren(y1)} to both sides: $${lineTex(m, b)}$.`],
      { m: fVal(m), x1, y1 });
  },
};

G["a.lineParPerp"] = {
  lesson: T`**Parallel** lines never meet; they have the **same slope**. **Perpendicular** lines meet at a right angle; their slopes are **negative reciprocals** (multiply to $-1$). For slope $\frac{2}{3}$ the perpendicular slope is $-\frac{3}{2}$.

To write such a line: find the slope of the given line (rearrange to $y = mx + b$ if needed), change it if the new line is perpendicular, then use the given point to find $b$.`,
  gen(r, level, params = {}) {
    const rel = params.rel || (r.chance(0.5) ? "parallel" : "perpendicular");
    let m0 = pickSlope(r, Math.max(level, 2));
    if (m0.n === 0) m0 = frac(1);
    const mNew = rel === "parallel" ? m0 : fDiv(frac(-1), m0);
    const x1 = mNew.d * r.int(-3, 3), y1 = r.int(-8, 8);
    const b = fSub(frac(y1), fMul(mNew, frac(x1)));
    const k = r.int(-6, 6);
    let lineT, given;
    if (level >= 3) {
      // standard form A x + B y = C with slope m0 = -A/B
      const A = -m0.n, B = m0.d, C = A * r.int(-3, 3) + B * k;
      const sg = A < 0 ? -1 : 1;
      lineT = `${linTex(sg * A, 0)}${sgnTerm(sg * B, "y")} = ${sg * C}`;
      given = { A: sg * A, B: sg * B, C: sg * C };
    } else {
      lineT = lineTex(m0, k);
      given = { m: fVal(m0), k };
    }
    const steps = [T`The given line has slope $${fTex(m0)}$.`,
      rel === "parallel" ? T`A parallel line has the same slope: $m = ${fTex(mNew)}$.` : T`A perpendicular line has the negative reciprocal slope: $m = ${fTex(mNew)}$.`,
      T`Use $${pt(x1, y1)}$: $${y1} = ${fTex(mNew)}\cdot ${paren(x1)} + b$, so $b = ${fTex(b)}$.`,
      T`Equation: $${lineTex(mNew, b)}$.`];
    return mk(T`Write the equation of the line through $${pt(x1, y1)}$ that is **${rel}** to $${lineT}$.`, lineAns(mNew, b),
      [level >= 3 ? T`Rearrange the given line into $y = mx + b$ to read its slope.` : "Read the slope of the given line.",
        rel === "parallel" ? "Parallel lines have equal slopes." : "Flip the slope and change its sign.", T`Substitute the point to find $b$.`],
      steps, { rel, x1, y1, ...given });
  },
};

/* ----------------------------------------------------------- functions */

G["a.fnEval"] = {
  lesson: T`**Function notation** $f(x)$ names a rule. $f(3)$ means "the output of $f$ when the input is 3".

To evaluate, replace **every** $x$ in the rule with the input, using brackets around it — especially when the input is negative. Then follow the order of operations: powers first, then multiplication, then addition and subtraction.

For example, if $f(x) = x^{2} - 2x$, then $f(-3) = (-3)^{2} - 2(-3) = 9 + 6 = 15$.`,
  gen(r, level) {
    const deg = lv(level, 1, 1, 2, 2, 3);
    const R = lv(level, 6, 9, 5, 7, 4);
    const co = [];
    for (let i = 0; i <= deg; i++) co.push(i === 0 ? r.nz(-R, R) : r.int(-R * 2, R * 2));
    if (level === 1) co[0] = Math.abs(co[0]);
    const k = level === 1 ? r.int(0, 6) : r.nz(-lv(level, 6, 6, 4, 5, 3), lv(level, 6, 6, 4, 5, 3));
    const name = r.pick(["f", "g", "h"]);
    const val = pEval(co, k);
    const sub = co.map((c, i) => { const p = deg - i; if (!c) return null; return `${c}${p ? `\\cdot ${paren(k)}${p > 1 ? `^{${p}}` : ""}` : ""}`; }).filter(Boolean).join(" + ").replace(/\+ -/g, "- ");
    return mk(T`If $${name}(x) = ${PT(co)}$, find $${name}(${k})$.`, N(val),
      [T`Replace every $x$ with $(${k})$.`, "Work out powers first, then multiply, then add."],
      [T`$${name}(${k}) = ${sub}$`, T`$= ${val}$`], { co, k }, { prompt: T`${name}(${k}) =` });
  },
};

G["a.isFn"] = {
  lesson: T`A **relation** pairs inputs ($x$) with outputs ($y$). It is a **function** when every input has **exactly one** output.

Look for a repeated $x$-value. If the same $x$ appears with two *different* $y$-values, the relation is not a function. Repeated $y$-values are fine: two inputs may share an output.

On a graph this is the vertical line test: no vertical line may cross the graph twice.`,
  gen(r, level) {
    const n = lv(level, 4, 4, 5, 6, 6);
    const isF = r.chance(0.5);
    const xs = r.sample([-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8], n);
    const pairs = xs.map((x) => [x, r.int(-9, 9)]);
    if (level >= 3) { const i = r.int(1, n - 1); pairs[i][1] = pairs[0][1]; } // a repeated output (still fine)
    if (!isF) { const i = r.int(1, n - 1); pairs[i][0] = pairs[0][0]; if (pairs[i][1] === pairs[0][1]) pairs[i][1] += 1; }
    r.shuffle(pairs);
    const yes = "Yes — each input has exactly one output";
    const noIn = "No — an input is paired with two different outputs";
    const noOut = "No — two different inputs have the same output";
    const show = level >= 2 && r.chance(0.5);
    const q = show ? "Is the relation in the table a function?" : T`Is the relation $\{${pairs.map((p) => `(${p[0]}, ${p[1]})`).join(", ")}\}$ a function?`;
    const dup = pairs.find((p, i) => pairs.findIndex((o) => o[0] === p[0]) !== i);
    return mk(q, null, [T`Look at the $x$-values (inputs). Does any of them repeat?`, "If an input repeats, check whether its outputs are different."],
      [isF ? T`No $x$-value is repeated, so every input has exactly one output.` : T`The input $x = ${dup[0]}$ appears with two different outputs.`, isF ? "It **is** a function." : "It is **not** a function."],
      { pairs, isF }, { ...MC(r, isF ? yes : noIn, [isF ? noIn : yes, noOut]), visual: show ? { type: "table", head: ["x", "y"], rows: pairs } : undefined });
  },
};

G["a.domRange"] = {
  lesson: T`The **domain** of a relation is the set of all its inputs ($x$-values). The **range** is the set of all its outputs ($y$-values).

List each value once, even if it appears several times, usually from least to greatest.`,
  gen(r, level, params = {}) {
    const what = params.what || (r.chance(0.5) ? "domain" : "range");
    const n = lv(level, 3, 4, 5, 6, 7);
    const R = lv(level, 5, 7, 9, 12, 15);
    const pairs = [];
    for (let i = 0; i < n; i++) pairs.push([r.int(-R, R), r.int(-R, R)]);
    if (level >= 2) pairs.push([pairs[0][0] + (what === "range" ? 1 : 0), what === "range" ? pairs[0][1] : pairs[0][1] + 1]);
    const vals = Array.from(new Set(pairs.map((p) => (what === "domain" ? p[0] : p[1])))).sort((a, b) => a - b);
    return mk(T`Find the **${what}** of the relation $\{${pairs.map((p) => `(${p[0]}, ${p[1]})`).join(", ")}\}$.`, S(vals.map((v) => N(v))),
      [what === "domain" ? T`The domain is made of the first numbers ($x$-values).` : T`The range is made of the second numbers ($y$-values).`, "List each value only once."],
      [T`The ${what === "domain" ? "x" : "y"}-values are ${pairs.map((p) => (what === "domain" ? p[0] : p[1])).join(", ")}.`, T`Without repeats: $\{${vals.join(", ")}\}$.`],
      { pairs, what });
  },
};

/* ------------------------------------------------------------- systems */

function sysTex(e) { return `${linTex(e[0], 0)}${sgnTerm(e[1], "y")} = ${e[2]}`.replace(/^0/, "").trim(); }

G["a.sysSub"] = {
  lesson: T`A **system** of two linear equations asks for the point $(x, y)$ that makes both equations true — where the two lines cross.

**Substitution:** solve one equation for one variable (often it is already done, like $y = 2x - 1$). Replace that variable in the *other* equation, so only one variable remains. Solve, then put the value back to find the second variable.`,
  gen(r, level) {
    const R = lv(level, 5, 6, 8, 9, 10);
    const s = r.int(-R, R), t = r.int(-R, R);
    let m = r.nz(-4, 4), a = r.nz(-5, 5), c = r.nz(-5, 5);
    if (level === 1) { a = 1; c = 1; m = r.int(1, 3); }
    if (a + c * m === 0) c = c + (c > 0 ? 1 : -1);
    const b = t - m * s, d = a * s + c * t;
    let e1T, steps, data;
    if (level <= 3) {
      e1T = `y = ${linTex(m, b)}`;
      data = { eqs: [[`y`, L(m, b)], [`${a}*x+${c}*y`, `${d}`]] };
      steps = [];
    } else {
      // -m x + y = b, to be isolated
      e1T = sysTex([-m, 1, b]);
      data = { eqs: [[`${-m}*x+y`, `${b}`], [`${a}*x+${c}*y`, `${d}`]] };
      steps = [T`Solve the first equation for $y$: $y = ${linTex(m, b)}$.`];
    }
    const e2T = sysTex([a, c, d]);
    steps.push(T`Substitute into $${e2T}$: $${linTex(a, 0)} ${c < 0 ? "-" : "+"} ${Math.abs(c) === 1 ? "" : Math.abs(c)}(${linTex(m, b)}) = ${d}$.`);
    steps.push(T`Simplify: $${linTex(a + c * m, c * b)} = ${d}$, so $x = ${s}$.`);
    steps.push(T`Back-substitute: $y = ${m}\cdot ${paren(s)} ${b < 0 ? "-" : "+"} ${Math.abs(b)} = ${t}$.`);
    steps.push(T`Solution: $(${s}, ${t})$.`);
    return mk(T`Solve the system by substitution:\n$${e1T}$\n$${e2T}$`, TU(N(s), N(t)),
      [level > 3 ? T`Rearrange the first equation to get $y$ by itself.` : T`The first equation already tells you what $y$ equals.`, T`Replace $y$ in the second equation with that expression and solve for $x$.`, T`Then find $y$.`],
      steps, data);
  },
};

G["a.sysElim"] = {
  lesson: T`**Elimination** adds or subtracts the two equations so that one variable disappears.

If the $y$-coefficients are already opposites (like $+3y$ and $-3y$), just add the equations. Otherwise multiply one or both equations by numbers that make a pair of coefficients match, then add or subtract.

Solve the one-variable equation that is left, then substitute back to get the other variable.`,
  gen(r, level) {
    const R = lv(level, 5, 6, 7, 8, 10);
    const s = r.int(-R, R), t = r.int(-R, R);
    let a1, b1, a2, b2;
    for (let i = 0; i < 50; i++) {
      a1 = r.nz(-lv(level, 4, 5, 6, 7, 9), lv(level, 4, 5, 6, 7, 9)); b1 = r.nz(-6, 6);
      if (level === 1) { a2 = r.nz(-5, 5); b2 = -b1; }
      else if (level === 2) { const k = r.pick([2, 3, -2, -3]); b2 = b1 * k; a2 = r.nz(-6, 6); }
      else { a2 = r.nz(-lv(level, 4, 5, 6, 7, 9), lv(level, 4, 5, 6, 7, 9)); b2 = r.nz(-7, 7); }
      if (a1 * b2 - a2 * b1 !== 0 && Math.abs(b1) !== 1 || (level <= 2 && a1 * b2 - a2 * b1 !== 0)) break;
    }
    if (a1 * b2 - a2 * b1 === 0) a2 += 1;
    if (a1 * b2 - a2 * b1 === 0) a2 += 1;
    const c1 = a1 * s + b1 * t, c2 = a2 * s + b2 * t;
    const l = lcm(Math.abs(b1), Math.abs(b2)), k1 = l / b1, k2 = l / b2;
    const steps = [];
    if (Math.abs(k1) !== 1 || Math.abs(k2) !== 1) steps.push(T`Multiply the first equation by ${paren(k1)} and the second by ${paren(k2)} so both $y$-terms become $${l}y$.`);
    else steps.push(T`The $y$-coefficients are ${b1 === -b2 ? "opposites" : "equal"}.`);
    steps.push(T`Subtract to eliminate $y$: $${lead(k1 * a1 - k2 * a2, "x")} = ${k1 * c1 - k2 * c2}$, so $x = ${s}$.`);
    steps.push(T`Substitute into the first equation: $${a1}\cdot ${paren(s)} ${b1 < 0 ? "-" : "+"} ${Math.abs(b1)}y = ${c1}$, so $y = ${t}$.`);
    steps.push(T`Solution: $(${s}, ${t})$.`);
    return mk(T`Solve the system by elimination:\n$${sysTex([a1, b1, c1])}$\n$${sysTex([a2, b2, c2])}$`, TU(N(s), N(t)),
      ["Look for a variable whose coefficients are opposites or can be made opposites.", "Multiply equations if needed, then add or subtract them.", "Solve for one variable, then substitute back."],
      steps, { eqs: [[`${a1}*x+${b1}*y`, `${c1}`], [`${a2}*x+${b2}*y`, `${c2}`]] });
  },
};

G["a.sysWord"] = {
  lesson: T`Many real situations involve two unknowns and two facts, which gives a system of equations.

1. Choose a letter for each unknown and say what it means.
2. Write one equation for each fact (often one counts *how many*, the other counts *how much*).
3. Solve the system, then answer the question that was actually asked, with units.`,
  gen(r, level) {
    const kind = r.pick(["tickets", "numbers", "animals", "coins"]);
    const mul = lv(level, 1, 2, 3, 4, 5);
    let q, coef, rhs, ask, x, y, labels, unitWord;
    if (kind === "tickets") {
      const pa = r.int(6, 12) + mul, pc = r.int(2, pa - 2); x = r.int(5, 15 * mul); y = r.int(5, 15 * mul);
      coef = [[1, 1], [pa, pc]]; rhs = [x + y, pa * x + pc * y]; ask = r.int(0, 1); labels = ["adult", "child"];
      q = `A school play sold ${rhs[0]} tickets and collected ${money(rhs[1])}. Adult tickets cost ${money(pa)} and child tickets cost ${money(pc)}. How many **${labels[ask]}** tickets were sold?`;
      unitWord = "tickets";
    } else if (kind === "numbers") {
      x = r.int(10, 30 * mul); y = r.int(1, x - 1); coef = [[1, 1], [1, -1]]; rhs = [x + y, x - y]; ask = r.int(0, 1); labels = ["larger", "smaller"];
      q = `The sum of two numbers is ${rhs[0]} and their difference is ${rhs[1]}. What is the **${labels[ask]}** number?`;
      unitWord = "";
    } else if (kind === "animals") {
      x = r.int(3, 12 * mul); y = r.int(3, 12 * mul); coef = [[1, 1], [2, 4]]; rhs = [x + y, 2 * x + 4 * y]; ask = 1; labels = ["chickens", "goats"];
      q = `A farm has only chickens and goats. Together they have ${rhs[0]} heads and ${rhs[1]} legs. How many **goats** are there?`;
      unitWord = "goats";
    } else {
      x = r.int(3, 10 * mul); y = r.int(3, 10 * mul); coef = [[1, 1], [10, 25]]; rhs = [x + y, 10 * x + 25 * y]; ask = r.int(0, 1); labels = ["dimes", "quarters"];
      q = `A jar holds ${rhs[0]} coins, all dimes (10¢) and quarters (25¢), worth ${rhs[1]}¢ in total. How many **${labels[ask]}** are in the jar?`;
      unitWord = labels[ask];
    }
    const ansV = ask === 0 ? x : y;
    const steps = [T`Let $x$ = number of ${labels[0]} and $y$ = number of ${labels[1]}.`,
      T`Equations: $${sysTex([coef[0][0], coef[0][1], rhs[0]])}$ and $${sysTex([coef[1][0], coef[1][1], rhs[1]])}$.`,
      T`From the first, $y = ${rhs[0]} - x$${kind === "numbers" ? " (or add the equations)" : ""}. Substituting and solving gives $x = ${x}$, $y = ${y}$.`,
      T`So there are ${ansV} ${unitWord || ""}`.trim() + "."];
    if (kind === "numbers") steps[3] = T`The ${labels[ask]} number is ${ansV}.`;
    return mk(q, N(ansV), ["Pick a variable for each unknown quantity.", "Write one equation for the total count and one for the total value (or the second fact).", "Solve the system and answer the question asked."],
      steps, { kind, coef, rhs, ask });
  },
};

G["a.sysCount"] = {
  lesson: T`Two lines in a plane can meet in three ways:

- **One solution** — the slopes are different, so the lines cross once.
- **No solution** — same slope, different intercepts: parallel lines never meet.
- **Infinitely many solutions** — the equations describe the same line.

Rewrite both equations as $y = mx + b$ and compare slopes and intercepts. If both variables cancel when you eliminate, you get either a false statement like $0 = 5$ (no solution) or a true one like $0 = 0$ (infinitely many).`,
  gen(r, level) {
    const type = r.pick(["one", "none", "many"]);
    const R = lv(level, 4, 5, 6, 8, 9);
    let a1 = r.nz(-R, R), b1 = r.nz(-R, R), c1 = r.int(-12, 12);
    let a2, b2, c2;
    const k = r.pick(lv(level, [1], [2, -1], [2, 3, -2], [2, 3, -3, 4], [-2, 3, -4, 5]));
    if (type === "one") { a2 = r.nz(-R, R); b2 = r.nz(-R, R); while (a1 * b2 === a2 * b1 || b2 === 0) b2 += 1; c2 = r.int(-12, 12); }
    else { a2 = a1 * k; b2 = b1 * k; c2 = type === "many" ? c1 * k : c1 * k + r.nz(-5, 5); }
    let t1 = sysTex([a1, b1, c1]), t2 = sysTex([a2, b2, c2]);
    if (level <= 2 && r.chance(0.6)) {
      const m1 = frac(-a1, b1), i1 = frac(c1, b1), m2 = frac(-a2, b2), i2 = frac(c2, b2);
      t1 = lineTex(m1, i1); t2 = lineTex(m2, i2);
    }
    const lab = { one: "Exactly one solution", none: "No solution", many: "Infinitely many solutions" };
    const m1 = frac(-a1, b1), m2 = frac(-a2, b2), i1 = frac(c1, b1), i2 = frac(c2, b2);
    const steps = [T`Slopes: $${fTex(m1)}$ and $${fTex(m2)}$. Intercepts: $${fTex(i1)}$ and $${fTex(i2)}$.`,
      type === "one" ? "The slopes are different, so the lines cross exactly once." : type === "none" ? "Same slope, different intercepts: the lines are parallel." : "Same slope and same intercept: it is the same line.",
      `${lab[type]}.`];
    return mk(T`How many solutions does this system have?\n$${t1}$\n$${t2}$`, null,
      [T`Write each equation in the form $y = mx + b$.`, "Compare the slopes first, then the intercepts."],
      steps, { a1, b1, c1, a2, b2, c2 }, MC(r, lab[type], [lab.one, lab.none, lab.many, "Exactly two solutions"]));
  },
};

G["a.sysIneqPt"] = {
  lesson: T`A **system of inequalities** has as its solutions every point that satisfies *all* of the inequalities at once — the region where the shaded areas overlap.

To test a point, substitute its $x$ and $y$ into each inequality. If every inequality is true, the point is a solution. If even one is false, it is not.

Remember that points exactly on a dashed boundary ($<$ or $>$) are not included, while points on a solid boundary ($\le$ or $\ge$) are.`,
  gen(r, level) {
    const R = lv(level, 5, 6, 7, 8, 9);
    const o1 = r.pick([">", ">=", "<", "<="]), o2 = r.pick([">", ">=", "<", "<="]);
    // pick the solution point first, then lines that put it inside both regions
    const sx = r.int(-lv(level, 2, 3, 4, 5, 6), lv(level, 2, 3, 4, 5, 6)), sy = r.int(-lv(level, 3, 4, 5, 6, 7), lv(level, 3, 4, 5, 6, 7));
    const m1 = r.nz(-3, 3), m2 = r.nz(-3, 3);
    const off = (o) => { const k = level >= 4 && o.length === 2 && r.chance(0.3) ? 0 : r.int(1, 3); return o[0] === ">" ? -k : k; };
    const b1 = sy - m1 * sx + off(o1), b2 = sy - m2 * sx + off(o2);
    const test = (o, lhs, rhs) => (o === ">" ? lhs > rhs : o === ">=" ? lhs >= rhs : o === "<" ? lhs < rhs : lhs <= rhs);
    const ok = (x, y) => test(o1, y, m1 * x + b1) && test(o2, y, m2 * x + b2);
    let good = `(${sx}, ${sy})`; const bad = [];
    for (let i = 0; i < 400 && (!good || bad.length < 3); i++) {
      const x = r.int(-R, R), y = r.int(-R, R);
      const key = `(${x}, ${y})`;
      if (ok(x, y)) { if (!good) good = key; } else if (bad.length < 3 && !bad.includes(key)) {
        // at higher levels prefer near-misses (satisfy one of the two)
        if (level >= 3 && !(test(o1, y, m1 * x + b1) || test(o2, y, m2 * x + b2)) && i < 300) continue;
        bad.push(key);
      }
    }
    if (!good) { good = "(0, 0)"; }
    const parse = (s) => s.slice(1, -1).split(", ").map(Number);
    const [gx, gy] = parse(good);
    const i1T = T`y ${opTex[o1]} ${linTex(m1, b1)}`, i2T = T`y ${opTex[o2]} ${linTex(m2, b2)}`;
    return mk(T`Which point is a solution of the system?\n$${i1T}$\n$${i2T}$`, null,
      ["Substitute each point into both inequalities.", "A solution must make both inequalities true."],
      [T`Test $${good}$: $${gy} ${opTex[o1]} ${m1 * gx + b1}$ ✓ and $${gy} ${opTex[o2]} ${m2 * gx + b2}$ ✓.`, T`Each other point fails at least one inequality, so the answer is $${good}$.`],
      { m1, b1, o1, m2, b2, o2 }, { ...MC(r, M(good), bad.map(M)), visual: { type: "plane", xmin: -10, xmax: 10, ymin: -10, ymax: 10, grid: true, lines: [{ m: m1, b: b1 }, { m: m2, b: b2 }] } });
  },
};

/* ----------------------------------------------------------- exponents */

// monomial c * x^ex * y^ey with c a fraction
const mono = (c, ex, ey = 0) => ({ c: frac(c), ex, ey });
const mMul = (a, b) => mono(fMul(a.c, b.c), a.ex + b.ex, a.ey + b.ey);
const mDiv = (a, b) => mono(fDiv(a.c, b.c), a.ex - b.ex, a.ey - b.ey);
const mPow = (a, n) => mono(fPow(a.c, n), a.ex * n, a.ey * n);
const varPow = (v, e) => (e === 0 ? "" : e === 1 ? v : `${v}^{${e}}`);
function monoTex(m) { // may show negative exponents
  const vars = varPow("x", m.ex) + varPow("y", m.ey);
  const c = m.c;
  if (!vars) return fTex(c);
  if (c.n === 1 && c.d === 1) return vars;
  if (c.n === -1 && c.d === 1) return "-" + vars;
  return fTex(c) + vars;
}
function monoPosTex(m) { // positive exponents only
  let num = m.c.n, den = m.c.d;
  const top = varPow("x", Math.max(m.ex, 0)) + varPow("y", Math.max(m.ey, 0));
  const bot = varPow("x", Math.max(-m.ex, 0)) + varPow("y", Math.max(-m.ey, 0));
  const sign = num < 0 ? "-" : ""; num = Math.abs(num);
  const topT = (num === 1 && top ? "" : String(num)) + top;
  const botT = (den === 1 && bot ? "" : den === 1 ? "" : String(den)) + bot;
  return botT ? `${sign}\\dfrac{${topT}}{${botT}}` : sign + topT;
}
const monoStr = (m) => `${fS(m.c)}` + (m.ex ? `*x^(${m.ex})` : "") + (m.ey ? `*y^(${m.ey})` : "");

G["a.expRules"] = {
  lesson: T`Exponent rules let you simplify powers with the same base:

- **Product:** $x^{a}\cdot x^{b} = x^{a+b}$ (add exponents).
- **Quotient:** $\dfrac{x^{a}}{x^{b}} = x^{a-b}$ (subtract exponents).
- **Power of a power:** $(x^{a})^{b} = x^{ab}$, and $(cx^{a})^{n} = c^{n}x^{an}$.
- **Zero and negative:** $x^{0} = 1$ and $x^{-n} = \dfrac{1}{x^{n}}$.

Deal with the numbers (coefficients) separately from the variables. Write the final answer with positive exponents only.`,
  gen(r, level) {
    let qT, res, orig, how;
    const vars = level >= 4 ? ["x", "y"] : ["x"];
    if (level === 1) {
      const a = r.int(2, 8), b = r.int(2, 8);
      if (r.chance(0.5)) { qT = `x^{${a}}\\cdot x^{${b}}`; res = mono(1, a + b); orig = `x^${a}*x^${b}`; how = `Add exponents: $${a} + ${b} = ${a + b}$.`; }
      else { const c = a + b; qT = `\\dfrac{x^{${c}}}{x^{${b}}}`; res = mono(1, a); orig = `x^${c}/x^${b}`; how = `Subtract exponents: $${c} - ${b} = ${a}$.`; }
    } else if (level === 2) {
      if (r.chance(0.5)) { const A = mono(r.int(2, 6), r.int(1, 6)), B = mono(r.nz(-6, 6), r.int(1, 6)); res = mMul(A, B); qT = `(${monoTex(A)})(${monoTex(B)})`; orig = `(${monoStr(A)})*(${monoStr(B)})`; how = "Multiply the coefficients and add the exponents."; }
      else { const a = r.int(2, 6), n = r.int(2, 4); res = mono(1, a * n); qT = `(x^{${a}})^{${n}}`; orig = `(x^${a})^${n}`; how = `Multiply exponents: $${a}\\cdot ${n} = ${a * n}$.`; }
    } else if (level === 3) {
      if (r.chance(0.5)) { const A = mono(r.pick([2, 3, -2, -3]), r.int(1, 4)), n = r.int(2, 3); res = mPow(A, n); qT = `(${monoTex(A)})^{${n}}`; orig = `(${monoStr(A)})^${n}`; how = "Raise the coefficient to the power and multiply the exponents."; }
      else { const B = mono(r.int(2, 5), r.int(2, 7)), Q = mono(r.nz(-6, 6), r.int(-4, 4)); const A = mMul(B, Q); res = Q; qT = `\\dfrac{${monoTex(A)}}{${monoTex(B)}}`; orig = `(${monoStr(A)})/(${monoStr(B)})`; how = "Divide the coefficients and subtract the exponents."; }
    } else {
      const A = mono(r.pick([2, 3, -2]), r.int(1, 3), r.int(level === 5 ? -2 : 1, 3)), n = r.int(2, 3);
      const B = mono(r.int(level === 5 ? 2 : 1, 6), r.int(level === 5 ? -3 : 1, 5), r.int(-2, 4));
      const P1 = mPow(A, n);
      if (level === 4) { res = mMul(P1, B); qT = `(${monoTex(A)})^{${n}}\\cdot ${monoTex(B)}`; orig = `(${monoStr(A)})^${n}*(${monoStr(B)})`; how = "Expand the power first, then multiply coefficients and add exponents of matching variables."; }
      else { res = mDiv(P1, B); qT = `\\dfrac{(${monoTex(A)})^{${n}}}{${monoTex(B)}}`; orig = `(${monoStr(A)})^${n}/(${monoStr(B)})`; how = "Expand the power, then divide coefficients and subtract exponents. Move negative exponents to the other side of the fraction."; }
    }
    if (res.ex === 0 && res.ey === 0 && level < 3) res = mono(res.c, 0, 0);
    const ansT = monoPosTex(res);
    return mk(T`Simplify. Write your answer using only positive exponents.\n$${qT}$`, E(monoStr(res), vars, { display: M(ansT) }),
      ["Handle the numbers and each variable separately.", "Add exponents when multiplying, subtract when dividing, multiply for a power of a power.", T`A negative exponent means the factor belongs in the denominator: $x^{-n} = \frac{1}{x^{n}}$.`],
      [how, T`$${qT} = ${ansT}$`], { orig, vars }, { keypad: "expr" });
  },
};

G["a.ratExp"] = {
  lesson: T`A **rational exponent** combines a root and a power: $b^{\frac{m}{n}} = \left(\sqrt[n]{b}\right)^{m}$. The denominator is the root, the numerator is the power.

It is usually easiest to take the root first, so the numbers stay small: $8^{\frac{2}{3}} = (\sqrt[3]{8})^{2} = 2^{2} = 4$.

A negative exponent means "one over": $16^{-\frac{1}{2}} = \dfrac{1}{\sqrt{16}} = \dfrac{1}{4}$.`,
  gen(r, level) {
    const n = r.pick(lv(level, [2, 3], [2, 3], [2, 3, 4], [2, 3, 4], [2, 3]));
    const root = level === 5 ? frac(r.pick([2, 3, 4, 5]), r.pick([3, 5, 7])) : frac(r.int(2, n === 2 ? 9 : n === 3 ? 5 : 3));
    let m = level === 1 ? 1 : r.int(1, n === 2 ? 3 : 2) + (level >= 2 && level !== 3 ? 1 : 0);
    if (gcd(m, n) !== 1) m = 1;
    if (level === 3 || level >= 4) m = -m;
    const base = fPow(root, n), val = fPow(root, m);
    const expT = `${m < 0 ? "-" : ""}\\frac{${Math.abs(m)}}{${n}}`;
    const baseT = base.d === 1 ? fTex(base) : `\\left(${fTex(base)}\\right)`;
    const rootSym = n === 2 ? `\\sqrt{${fTex(base)}}` : `\\sqrt[${n}]{${fTex(base)}}`;
    return mk(T`Evaluate $${baseT}^{${expT}}$.`, F(val),
      [T`The denominator ${n} means take the ${n === 2 ? "square" : n === 3 ? "cube" : ordinal(n)} root: $${rootSym} = ${fTex(root)}$.`, Math.abs(m) !== 1 ? T`Then raise to the power ${Math.abs(m)}.` : "That root is the main step.", m < 0 ? "The negative sign means take the reciprocal." : "Check by raising your answer back up."].filter(Boolean),
      [T`$${rootSym} = ${fTex(root)}$`, T`$${fTex(root)}^{${Math.abs(m)}} = ${fTex(fPow(root, Math.abs(m)))}$`, m < 0 ? T`Reciprocal: $${fTex(val)}$` : T`So the value is $${fTex(val)}$.`],
      { base: fStr(base), m, n });
  },
};

G["a.zeroNeg"] = {
  lesson: T`Any non-zero number to the power **zero** is 1: $7^{0} = 1$.

A **negative exponent** means a reciprocal: $a^{-n} = \dfrac{1}{a^{n}}$. So $2^{-3} = \dfrac{1}{8}$. For a fraction, flip it and make the exponent positive: $\left(\dfrac{2}{3}\right)^{-2} = \left(\dfrac{3}{2}\right)^{2} = \dfrac{9}{4}$.`,
  gen(r, level) {
    let factors;
    if (level === 1) factors = [[frac(r.int(2, 12)), r.pick([0, -1])]];
    else if (level === 2) factors = [[frac(r.int(2, 5)), -r.int(2, 3)]];
    else if (level === 3) { const d = r.int(2, 5); let n = r.int(1, 6); if (gcd(n, d) !== 1) n = 1; factors = [[frac(n, d), -r.int(1, 3)]]; }
    else if (level === 4) factors = [[frac(r.int(2, 5)), -r.int(1, 3)], [frac(r.int(2, 9)), r.int(0, 2)]];
    else { const b = r.int(2, 4); factors = [[frac(b), r.int(3, 6)], [frac(b), -r.int(4, 8)], [frac(r.int(2, 3), r.int(4, 5)), r.pick([0, -1])]]; }
    let val = frac(1);
    for (const [b, e] of factors) val = fMul(val, fPow(b, e));
    const facT = factors.map(([b, e]) => `${b.d === 1 ? fTex(b) : `\\left(${fTex(b)}\\right)`}^{${e}}`).join("\\cdot ");
    return mk(T`Evaluate. Give an exact answer: $${facT}$`, F(val),
      [T`Anything (non-zero) to the power 0 is 1.`, T`$a^{-n} = \frac{1}{a^{n}}$: flip the base and make the exponent positive.`, factors.length > 1 && fEq0(factors) ? "With the same base you can add the exponents first." : "Multiply the pieces together."],
      [...factors.map(([b, e]) => T`$${b.d === 1 ? fTex(b) : `\\left(${fTex(b)}\\right)`}^{${e}} = ${fTex(fPow(b, e))}$`), T`Product: $${fTex(val)}$`],
      { factors: factors.map(([b, e]) => [fStr(b), e]) });
  },
};
function fEq0(factors) { return factors.length > 1 && factors[0][0].n === factors[1][0].n && factors[0][0].d === factors[1][0].d; }

/* --------------------------------------------------------- polynomials */

const DEG_NAME = ["constant", "linear", "quadratic", "cubic", "quartic", "quintic"];
const TERM_NAME = ["", "monomial", "binomial", "trinomial", "polynomial with four terms"];

G["a.polyClassify"] = {
  lesson: T`A **polynomial** is a sum of terms like $3x^{2}$, $-5x$ and $7$. It is classified two ways:

- By its **degree**, the highest power of $x$ with a non-zero coefficient: degree 0 is *constant*, 1 *linear*, 2 *quadratic*, 3 *cubic*, 4 *quartic*, 5 *quintic*.
- By its **number of terms** (after combining like terms): 1 is a *monomial*, 2 a *binomial*, 3 a *trinomial*.

The terms might not be written in order, so look at every exponent before deciding the degree.`,
  gen(r, level) {
    const deg = r.int(lv(level, 1, 1, 2, 2, 3), lv(level, 3, 4, 4, 5, 5));
    const nT = Math.min(deg + 1, r.int(1, level >= 3 ? 4 : 3));
    const powers = [deg, ...r.sample(Array.from({ length: deg }, (_, i) => i), nT - 1)];
    const terms = powers.map((p) => [p, r.nz(-9, 9)]);
    if (level >= 3) r.shuffle(terms);
    const tex = terms.map(([p, c], i) => (i === 0 ? lead(c, varPow("x", p)) || String(c) : sgnTerm(c, varPow("x", p)))).join("");
    const name = (d, t) => `${DEG_NAME[d][0].toUpperCase() + DEG_NAME[d].slice(1)} ${TERM_NAME[t]}`;
    const correct = name(deg, nT);
    const wrongs = [name(Math.max(0, deg - 1), nT), name(Math.min(5, deg + 1), nT), name(deg, nT === 1 ? 2 : nT - 1), name(deg, Math.min(4, nT + 1)), name(Math.min(5, nT), deg <= 4 && deg > 0 ? deg : 1)];
    const t2 = tex.replace(/(\d)x/g, "$1x");
    return mk(T`Classify the polynomial $${t2}$ by degree and number of terms.`, null,
      ["Find the largest exponent of x — that is the degree.", "Count the terms separated by + or − signs."],
      [T`The highest power of $x$ is ${deg}, so it is ${DEG_NAME[deg]}.`, T`It has ${nT} term${nT > 1 ? "s" : ""}, so it is a ${TERM_NAME[nT]}.`, `Answer: ${correct}.`],
      { terms }, MC(r, correct, wrongs));
  },
};

G["a.polyAddSub"] = {
  lesson: T`To **add** polynomials, combine like terms — terms with the same variable and the same power: $3x^{2} + 5x^{2} = 8x^{2}$.

To **subtract**, change the sign of *every* term in the polynomial being subtracted, then add. A common mistake is to change only the first term.

Write the answer in standard form: highest power first.`,
  gen(r, level) {
    const deg = lv(level, 1, 2, 2, 3, 3);
    const R = lv(level, 6, 8, 9, 10, 12);
    const p = Array.from({ length: deg + 1 }, () => r.int(-R, R)); p[0] = r.nz(-R, R);
    const q = Array.from({ length: deg + 1 }, () => r.int(-R, R)); if (level >= 3) q[0] = r.nz(-R, R);
    const sub = level >= 2 && r.chance(level >= 3 ? 0.7 : 0.5);
    const res = pTrim(sub ? pAdd(p, pScale(q, -1)) : pAdd(p, q));
    const qT = `(${PT(p)}) ${sub ? "-" : "+"} (${PT(q)})`;
    return mk(T`Simplify: $${qT}$`, E(PE(res), ["x"], { form: "expanded", display: M(PT(res)) }),
      [sub ? "Distribute the minus sign: change the sign of every term in the second polynomial." : "Remove the brackets.", "Group terms with the same power of x and combine their coefficients."],
      [sub ? T`$= ${PT(p)} + (${PT(pScale(q, -1))})$` : T`$= ${PT(p)} + ${PT(q)}$`.replace("+ -", "- "), T`Combine like terms: $${PT(res)}$`],
      { p, q, sub }, { keypad: "expr" });
  },
};

G["a.polyMul"] = {
  lesson: T`To multiply polynomials, multiply **every term** of the first by **every term** of the second, then combine like terms.

For two binomials this is often remembered as **FOIL**: First, Outer, Inner, Last. $(x + 3)(2x - 5) = 2x^{2} - 5x + 6x - 15 = 2x^{2} + x - 15$.

For longer polynomials, a grid (area model) keeps track of all the products.`,
  gen(r, level) {
    const R = lv(level, 6, 7, 8, 9, 9);
    let A, B;
    if (level === 1) { A = [1, r.nz(-R, R)]; B = [1, r.nz(-R, R)]; }
    else if (level <= 3) { A = [r.int(1, lv(level, 1, 3, 5)), r.nz(-R, R)]; B = [r.nz(-lv(level, 1, 3, 5), lv(level, 1, 3, 5)), r.nz(-R, R)]; if (B[0] === 0) B[0] = 1; }
    else if (level === 4) { A = [r.nz(-3, 3), r.nz(-6, 6)]; B = [r.nz(-3, 3), r.int(-6, 6), r.nz(-6, 6)]; }
    else { A = [r.nz(-3, 3), r.int(-5, 5), r.nz(-5, 5)]; B = [r.nz(-4, 4), r.nz(-6, 6)]; if (r.chance(0.5)) B = [r.nz(-2, 2), r.int(-4, 4), r.nz(-4, 4)]; }
    const res = pMul(A, B);
    return mk(T`Multiply and simplify: $(${PT(A)})(${PT(B)})$`, E(PE(res), ["x"], { form: "expanded", display: M(PT(res)) }),
      [A.length === 2 && B.length === 2 ? "Use FOIL: First, Outer, Inner, Last." : "Multiply each term of the first bracket by every term of the second.", "Combine like terms."],
      [T`Multiply term by term: ${A.map((a, i) => M(`${PT([a].concat(Array(A.length - 1 - i).fill(0)))}\\cdot (${PT(B)})`)).join(", ")}.`, T`Combine like terms: $${PT(res)}$`],
      { A, B }, { keypad: "expr" });
  },
};

G["a.polySpecial"] = {
  lesson: T`Some products appear so often that it pays to know their patterns:

- **Square of a sum:** $(a + b)^{2} = a^{2} + 2ab + b^{2}$
- **Square of a difference:** $(a - b)^{2} = a^{2} - 2ab + b^{2}$
- **Sum times difference:** $(a + b)(a - b) = a^{2} - b^{2}$

The middle term $2ab$ is the one most often forgotten: $(x + 5)^{2}$ is **not** $x^{2} + 25$.`,
  gen(r, level) {
    const a = level <= 2 ? 1 : r.int(2, lv(level, 1, 1, 4, 5, 6));
    const b = r.int(1, lv(level, 6, 9, 9, 10, 12));
    const kind = r.pick(["sq+", "sq-", "diff"]);
    const two = level === 5;
    const vars = two ? ["x", "y"] : ["x"];
    const yv = two ? "y" : "";
    const sB = (n) => (two ? `${n === 1 ? "" : n}y` : String(n));
    let qT, res, resT, A2 = a * a, B2 = b * b, AB = 2 * a * b;
    const aT = `${a === 1 ? "" : a}x`;
    if (kind === "diff") { qT = `(${aT} + ${sB(b)})(${aT} - ${sB(b)})`; res = two ? `${A2}*x^2-${B2}*y^2` : `${A2}*x^2-${B2}`; resT = `${A2 === 1 ? "" : A2}x^{2} - ${two ? `${B2 === 1 ? "" : B2}y^{2}` : B2}`; }
    else {
      const s = kind === "sq+" ? "+" : "-";
      qT = `(${aT} ${s} ${sB(b)})^{2}`;
      res = two ? `${A2}*x^2${s}${AB}*x*y+${B2}*y^2` : `${A2}*x^2${s}${AB}*x+${B2}`;
      resT = `${A2 === 1 ? "" : A2}x^{2} ${s} ${AB}x${yv} + ${two ? `${B2 === 1 ? "" : B2}y^{2}` : B2}`;
    }
    const pat = kind === "diff" ? T`$(a + b)(a - b) = a^{2} - b^{2}$` : kind === "sq+" ? T`$(a + b)^{2} = a^{2} + 2ab + b^{2}$` : T`$(a - b)^{2} = a^{2} - 2ab + b^{2}$`;
    return mk(T`Expand: $${qT}$`, E(res, vars, { form: "expanded", display: M(resT) }),
      [`Use the pattern ${pat}.`, T`Here $a = ${aT}$ and $b = ${sB(b)}$.`],
      [T`Pattern: ${pat} with $a = ${aT}$, $b = ${sB(b)}$.`, T`$= ${resT}$`], { a, b, kind, two }, { keypad: "expr" });
  },
};

G["a.polyDivMono"] = {
  lesson: T`To divide a polynomial by a monomial, divide **each term** separately: $\dfrac{6x^{3} + 9x^{2}}{3x} = \dfrac{6x^{3}}{3x} + \dfrac{9x^{2}}{3x} = 2x^{2} + 3x$.

For each term, divide the coefficients and subtract the exponents.`,
  gen(r, level) {
    const k = r.nz(-lv(level, 3, 4, 5, 6, 8), lv(level, 3, 4, 5, 6, 8)) || 2;
    const kk = level === 1 ? Math.abs(k) || 2 : k;
    const m = r.int(1, lv(level, 1, 2, 2, 3, 3));
    const nT = lv(level, 2, 2, 3, 3, 4);
    const qd = r.int(nT - 1, nT + 1);
    const Q = Array(qd + 1).fill(0);
    const ps = r.sample(Array.from({ length: qd + 1 }, (_, i) => i), nT);
    if (!ps.includes(0)) ps[0] = 0;
    for (const i of ps) Q[i] = r.nz(-7, 7);
    const P = Q.map((c) => c * kk).concat(Array(m).fill(0));
    const divT = `${lead(kk, "")}${varPow("x", m)}`.replace(/^1x/, "x").replace(/^-1x/, "-x");
    return mk(T`Divide: $\dfrac{${PT(P)}}{${divT}}$`, E(PE(Q), ["x"], { form: "expanded", display: M(PT(Q)) }),
      ["Split the fraction: divide each term by the monomial.", "Divide coefficients; subtract exponents."],
      [T`Each term divided by $${divT}$ gives $${PT(Q)}$.`], { P, k: kk, m }, { keypad: "expr" });
  },
};

/* ----------------------------------------------------------- factoring */

const factStr = (fs) => fs.join("*");

G["a.factGCF"] = {
  lesson: T`Factoring reverses multiplication. The first step is always to look for a **greatest common factor (GCF)** of all the terms — the largest number and highest power of each variable that divides every term.

Write the GCF outside a bracket and what is left inside: $6x^{3} - 9x^{2} = 3x^{2}(2x - 3)$.

Check by distributing back. The terms inside the bracket should have no common factor left.`,
  gen(r, level) {
    const g = r.int(2, lv(level, 5, 6, 8, 9, 12)) * (level === 5 && r.chance(0.3) ? -1 : 1);
    const m = level === 1 ? 0 : r.int(1, lv(level, 1, 2, 3, 3, 4));
    const nT = lv(level, 2, 2, 3, 3, 3);
    let inner;
    for (let t = 0; t < 50; t++) {
      const d = r.int(nT - 1, nT);
      inner = Array(d + 1).fill(0);
      const ps = r.sample(Array.from({ length: d }, (_, i) => i), nT - 2); // middle/lead powers
      inner[0] = r.int(1, 7); inner[d] = r.nz(-9, 9);
      for (const i of ps) inner[i] = r.nz(-9, 9);
      if (gcd(inner.reduce((a, b) => gcd(a, b), 0), 1) === 1 && inner.reduce((a, b) => gcd(a, b), 0) === 1) break;
    }
    const P = inner.map((c) => c * g).concat(Array(m).fill(0));
    const gT = `${g === -1 ? "-" : g}${varPow("x", m)}`;
    const ans = `${g}*x^${m}*(${PE(inner)})`;
    return mk(T`Factor out the greatest common factor: $${PT(P)}$`, E(ans, ["x"], { form: "factored", display: M(`${gT}(${PT(inner)})`) }),
      [T`What is the largest number that divides ${P.filter((c) => c).map(Math.abs).join(", ")}?`, m ? T`What is the lowest power of $x$ that appears in every term?` : "Every term must keep a whole-number coefficient."],
      [T`GCF: $${gT}$.`, T`Divide each term by it: $${PT(P)} = ${gT}(${PT(inner)})$.`], { P, g, m, inner }, { keypad: "expr" });
  },
};

G["a.factTri1"] = {
  lesson: T`To factor $x^{2} + bx + c$, look for two numbers that **multiply to $c$** and **add to $b$**. If they are $p$ and $q$, then $x^{2} + bx + c = (x + p)(x + q)$.

Sign hints: if $c$ is positive both numbers have the same sign as $b$; if $c$ is negative the numbers have opposite signs.

Example: $x^{2} - 2x - 15$. Numbers multiplying to $-15$ and adding to $-2$: $-5$ and $3$. So $(x - 5)(x + 3)$.`,
  gen(r, level) {
    const R = lv(level, 6, 8, 10, 12, 15);
    let p = level === 1 ? r.int(1, R) : r.nz(-R, R), q = level === 1 ? r.int(1, R) : r.nz(-R, R);
    if (p === -q) q += 1;
    const b = p + q, c = p * q;
    const P = [1, b, c];
    let g = 1;
    if (level === 5 && r.chance(0.5)) g = r.pick([2, 3, -1, 5]);
    const PP = pScale(P, g);
    const ans = `${g}*(x+(${p}))*(x+(${q}))`;
    const disp = `${g === 1 ? "" : g === -1 ? "-" : g}${linF(1, p)}${linF(1, q)}`;
    return mk(T`Factor completely: $${PT(PP)}$`, E(ans, ["x"], { form: "factored", display: M(disp) }),
      [g !== 1 ? T`First take out the common factor ${g}.` : T`Find two numbers that multiply to $${c}$ and add to $${b}$.`, T`The numbers are $${p}$ and $${q}$.`],
      [...(g !== 1 ? [T`Factor out ${g}: $${g}(${PT(P)})$.`] : []), T`$${p}\times ${paren(q)} = ${c}$ and $${p} + ${paren(q)} = ${b}$.`, T`So $${PT(PP)} = ${disp}$.`],
      { P: PP, p, q, g }, { keypad: "expr" });
  },
};

G["a.factTriA"] = {
  lesson: T`To factor $ax^{2} + bx + c$ when $a \ne 1$, one reliable method is **grouping (the "ac" method)**:

1. Multiply $a \cdot c$.
2. Find two numbers that multiply to $ac$ and add to $b$.
3. Split the middle term using those numbers, then factor the four terms in pairs.

Example: $2x^{2} + 7x + 3$. $ac = 6$; $6$ and $1$ add to 7. $2x^{2} + 6x + x + 3 = 2x(x + 3) + 1(x + 3) = (2x + 1)(x + 3)$.`,
  gen(r, level) {
    let a, b, c, d;
    for (let t = 0; t < 80; t++) {
      a = r.int(1, lv(level, 3, 4, 5, 6, 6)); c = r.int(1, lv(level, 2, 3, 4, 5, 6));
      b = level === 1 ? r.int(1, 7) : r.nz(-9, 9); d = level === 1 ? r.int(1, 7) : r.nz(-9, 9);
      if (a * c > 1 && gcd(a, b) === 1 && gcd(c, d) === 1 && !(a === c && b === d)) break;
    }
    if (a * c === 1) a = 2;
    let g = 1;
    if (level === 5 && r.chance(0.4)) g = r.pick([2, 3]);
    const P = pScale(pMul([a, b], [c, d]), g);
    const ans = `${g}*(${a}*x+(${b}))*(${c}*x+(${d}))`;
    const disp = `${g === 1 ? "" : g}${linF(a, b)}${linF(c, d)}`;
    const base = pMul([a, b], [c, d]);
    const ac = base[0] * base[2];
    return mk(T`Factor completely: $${PT(P)}$`, E(ans, ["x"], { form: "factored", display: M(disp) }),
      [g !== 1 ? `First take out the common factor ${g}.` : T`Compute $ac = ${base[0]}\cdot ${paren(base[2])} = ${ac}$.`, T`Find two numbers that multiply to $${ac}$ and add to $${base[1]}$, then split the middle term.`],
      [...(g !== 1 ? [T`Factor out ${g}: $${g}(${PT(base)})$.`] : []), T`$ac = ${ac}$; the numbers ${a * d} and ${b * c} multiply to ${ac} and add to ${base[1]}.`, T`Split and group: $${PT(base)} = ${linF(a, b)}${linF(c, d)}$.`, T`Answer: $${disp}$.`],
      { P, a, b, c, d, g }, { keypad: "expr" });
  },
};

G["a.factDOS"] = {
  lesson: T`A **difference of two squares** factors as $a^{2} - b^{2} = (a + b)(a - b)$.

Recognise it: two terms, a minus sign between them, and both terms are perfect squares (like $9x^{2} = (3x)^{2}$ and $25 = 5^{2}$).

A *sum* of squares such as $x^{2} + 9$ does not factor this way. Always take out a common factor first, and check whether a factor can be factored again.`,
  gen(r, level) {
    const a = level <= 2 ? lv(level, 1, r.int(2, 5)) : r.int(1, 6);
    let b = r.int(1, lv(level, 10, 9, 9, 9, 3));
    while (gcd(a, b) !== 1) b += 1;
    let g = 1, ans, disp, P;
    if (level === 5 && r.chance(0.5)) {
      // x^4 - b^4 = (x^2+b^2)(x+b)(x-b)
      P = [1, 0, 0, 0, -(b ** 4)];
      ans = `(x^2+${b * b})*(x+${b})*(x-${b})`;
      disp = `(x^{2} + ${b * b})(x + ${b})(x - ${b})`;
    } else {
      if (level >= 4) g = r.pick([2, 3, 5]);
      P = [g * a * a, 0, -g * b * b];
      ans = `${g}*(${a}*x+${b})*(${a}*x-${b})`;
      const aT = `${a === 1 ? "" : a}x`;
      disp = `${g === 1 ? "" : g}(${aT} + ${b})(${aT} - ${b})`;
    }
    return mk(T`Factor completely: $${PT(P)}$`, E(ans, ["x"], { form: "factored", display: M(disp) }),
      [g !== 1 ? `Take out the common factor ${g} first.` : "Write each term as a perfect square.", T`Use $a^{2} - b^{2} = (a + b)(a - b)$.`, P.length === 5 ? "One of the factors is itself a difference of squares." : "Check the answer by multiplying out."],
      [T`$${PT(P)} = ${disp}$`], { P, g, a, b }, { keypad: "expr" });
  },
};

G["a.factPST"] = {
  lesson: T`A **perfect square trinomial** comes from squaring a binomial: $a^{2} + 2ab + b^{2} = (a + b)^{2}$ and $a^{2} - 2ab + b^{2} = (a - b)^{2}$.

Check three things: the first and last terms are perfect squares, the last term is positive, and the middle term is twice the product of the square roots. For example $4x^{2} - 12x + 9$: $\sqrt{4x^{2}} = 2x$, $\sqrt{9} = 3$, and $2(2x)(3) = 12x$. So it is $(2x - 3)^{2}$.`,
  gen(r, level) {
    const a = level <= 2 ? 1 : r.int(2, lv(level, 1, 1, 4, 5, 7));
    let b = r.nz(-lv(level, 7, 10, 9, 9, 11), lv(level, 7, 10, 9, 9, 11));
    while (gcd(a, b) !== 1) b += b > 0 ? 1 : -1;
    let g = 1;
    if (level === 5 && r.chance(0.4)) g = r.pick([2, 3]);
    const P = pScale([a * a, 2 * a * b, b * b], g);
    const ans = `${g}*(${a}*x+(${b}))^2`;
    const disp = `${g === 1 ? "" : g}${linF(a, b)}^{2}`;
    return mk(T`Factor completely: $${PT(P)}$`, E(ans, ["x"], { form: "factored", display: M(disp) }),
      [g !== 1 ? `Take out the common factor ${g} first.` : T`Take the square roots of the first and last terms.`, T`Is the middle term twice their product? Then it is $(a \pm b)^{2}$.`],
      [T`$\sqrt{${a * a === 1 ? "" : a * a}x^{2}} = ${a === 1 ? "" : a}x$ and $\sqrt{${b * b}} = ${Math.abs(b)}$; $2\cdot ${a === 1 ? "" : a}x\cdot ${Math.abs(b)} = ${Math.abs(2 * a * b)}x$ matches.`, T`So $${PT(P)} = ${disp}$.`],
      { P, a, b, g }, { keypad: "expr" });
  },
};

G["a.factGroup"] = {
  lesson: T`**Factoring by grouping** works on many four-term polynomials. Split the terms into two pairs, take out the GCF of each pair, and look for a common bracket.

$x^{3} + 3x^{2} + 2x + 6 = x^{2}(x + 3) + 2(x + 3) = (x^{2} + 2)(x + 3)$.

If the brackets do not match, try taking out a negative factor from the second pair, or regroup the terms.`,
  gen(r, level) {
    const a = r.int(1, lv(level, 1, 2, 3, 3, 4)), b = level === 1 ? r.int(1, 6) : r.nz(-7, 7);
    const c = r.int(1, lv(level, 1, 2, 2, 3, 4));
    let d = level <= 2 ? r.int(1, 7) : r.nz(-8, 8);
    while (gcd(c, d) !== 1) d += d > 0 ? 1 : -1;
    const ga = gcd(a, b);
    const A = a / ga, B = b / ga, C = c, D = d;
    const P = pMul([A, B], [C, 0, D]);
    const ans = `(${C}*x^2+(${D}))*(${A}*x+(${B}))`;
    const disp = `(${PT([C, 0, D])})${linF(A, B)}`;
    return mk(T`Factor by grouping: $${PT(P)}$`, E(ans, ["x"], { form: "factored", display: M(disp) }),
      ["Group the first two terms and the last two terms.", "Take out the GCF of each pair; the brackets left over should match."],
      [T`Group: $(${PT([P[0], P[1], 0, 0])}) + (${PT([P[2], P[3]])})$`,
        T`$=${PT([C, 0, 0])}${linF(A, B)} ${D < 0 ? "-" : "+"} ${Math.abs(D)}${linF(A, B)}$`, T`$= ${disp}$`],
      { P, A, B, C, D }, { keypad: "expr" });
  },
};

/* ---------------------------------------------------------- quadratics */

G["a.quadFactor"] = {
  lesson: T`To solve a quadratic equation by factoring:

1. Move everything to one side so the equation reads $ax^{2} + bx + c = 0$.
2. Factor the left side.
3. Use the **zero product property**: if a product is 0, one of the factors must be 0. Set each factor equal to zero and solve.

Example: $x^{2} + x = 12 \Rightarrow x^{2} + x - 12 = 0 \Rightarrow (x + 4)(x - 3) = 0$, so $x = -4$ or $x = 3$.`,
  gen(r, level) {
    let a = 1, p, q, s, u;
    // roots: -q/p and -u/s from factors (p x + q)(s x + u)
    const R = lv(level, 7, 9, 10, 10, 9);
    p = 1; s = 1; q = r.nz(-R, R); u = r.nz(-R, R);
    if (level === 1 && r.chance(0.4)) u = 0;
    if (level >= 4) { p = r.int(1, 3); s = r.int(2, lv(level, 1, 1, 1, 3, 5)); if (gcd(p, q) !== 1) q = q > 0 ? q + 1 : q - 1; if (gcd(s, u) !== 1) u = 1; }
    if (q * s === u * p) u += 1;
    let co = pMul([p, q], [s, u]);
    a = co[0];
    let lhs = co.slice(), rhs = [0, 0, 0];
    if (level >= 3) { // move some terms to the right side
      const k = r.int(-9, 9), j = level >= 4 ? r.int(-3, 3) : 0;
      rhs = [0, j, k]; lhs = pAdd(co, rhs);
    }
    const r1 = frac(-q, p), r2 = frac(-u, s);
    const eqT = `${PT(lhs)} = ${PT(rhs)}`;
    const steps = [];
    if (level >= 3) steps.push(T`Move every term to the left: $${PT(co)} = 0$.`);
    steps.push(T`Factor: $${linF(p, q)}${linF(s, u)} = 0$.`.replace("(x + 0)", "x").replace("(x)", "x"));
    steps.push(T`Set each factor to zero: $x = ${fTex(r1)}$ or $x = ${fTex(r2)}$.`);
    void a;
    return mk(T`Solve by factoring: $${eqT}$`, S([F(r1), F(r2)]),
      [level >= 3 ? "First rearrange so one side is 0." : "Factor the quadratic.", T`Set each factor equal to 0.`],
      steps, { lhs: PE(lhs), rhs: PE(rhs) });
  },
};

G["a.quadSqrt"] = {
  lesson: T`When a quadratic has no $x$-term, solve by **taking square roots**. Isolate the squared part, then take the square root of both sides — remembering there are **two** roots, positive and negative.

$x^{2} = 49 \Rightarrow x = \pm 7$.  $(x - 3)^{2} = 5 \Rightarrow x - 3 = \pm\sqrt{5} \Rightarrow x = 3 \pm \sqrt{5}$.

Simplify any square root, and leave irrational answers exact.`,
  gen(r, level) {
    const a = level === 2 || level === 5 ? r.int(2, 5) : 1;
    const h = level >= 3 ? r.nz(-9, 9) : 0;
    let K; // (x-h)^2 = K
    if (level <= 3) K = r.int(1, 12) ** 2;
    else { do { K = r.int(2, 75); } while (Math.sqrt(K) % 1 === 0); }
    const k = level === 2 || level === 5 ? r.int(-20, 20) : 0;
    const m = a * K + k;
    const inner = h ? linF(1, -h) : "x";
    const lhsT = `${a === 1 ? "" : a}${inner}^{2}${sgnTerm(k)}`;
    const [ko, mi] = simpRad(K);
    let items, ansT;
    if (mi === 1) { items = [N(h + ko), N(h - ko)]; ansT = `${h + ko}, ${h - ko}`; }
    else {
      items = [1, -1].map((sg) => X(`${h}${sg > 0 ? "+" : "-"}${radStr(ko, mi)}`, M(`${h === 0 ? (sg > 0 ? "" : "-") : `${h} ${sg > 0 ? "+" : "-"} `}${radTex(ko, mi)}`)));
      ansT = `${h === 0 ? "" : h + " "}\\pm ${radTex(ko, mi)}`;
    }
    const steps = [];
    if (k || a !== 1) steps.push(T`Isolate the square: $${inner}^{2} = ${K}$.`);
    steps.push(T`Take square roots: $${h ? linTex(1, -h) : "x"} = \pm\sqrt{${K}}${mi === 1 || ko === 1 ? "" : ` = \\pm ${radTex(ko, mi)}`}$.`);
    steps.push(T`So $x = ${mi === 1 ? `${ansT.replace(", ", " \\text{ or } x = ")}` : ansT}$.`);
    return mk(T`Solve: $${lhsT} = ${m}$. Give exact answers.`, S(items),
      [k || a !== 1 ? "Get the squared expression alone on one side." : "Take the square root of both sides.", "Don't forget the negative square root as well as the positive one."],
      steps, { lhs: `${a}*(x-(${h}))^2+(${k})`, rhs: `${m}` });
  },
};

G["a.quadComplete"] = {
  lesson: T`**Completing the square** turns $x^{2} + bx$ into a perfect square by adding $\left(\dfrac{b}{2}\right)^{2}$:  $x^{2} + bx + \left(\dfrac{b}{2}\right)^{2} = \left(x + \dfrac{b}{2}\right)^{2}$.

To solve $x^{2} + bx + c = 0$: move $c$ to the right, add $\left(\frac{b}{2}\right)^{2}$ to **both** sides, write the left side as a square, then take square roots.

If the $x^{2}$ coefficient is not 1, divide every term by it first.`,
  gen(r, level) {
    let co;
    if (level <= 3) {
      const h = r.nz(-8, 8);
      let K = level === 1 ? r.int(1, 9) ** 2 : r.int(2, 40);
      if (level === 3 && Math.sqrt(K) % 1 === 0) K += 1;
      co = [1, 2 * h, h * h - K];
    } else if (level === 4) {
      let b = 2 * r.int(-6, 5) + 1, c = r.int(-15, 10);
      if (b * b - 4 * c <= 0) c = -c - 1;
      co = [1, b, c];
    } else {
      const a = r.pick([2, 3]), h = r.nz(-6, 6), K = r.int(2, 30);
      co = [a, 2 * a * h, a * (h * h - K)];
    }
    if (co[1] ** 2 - 4 * co[0] * co[2] <= 0) co = [1, 2, -2];
    const ans = quadRootAnswers(co[0], co[1], co[2]);
    const B = frac(co[1], co[0]), C = frac(co[2], co[0]);
    const half = fDiv(B, frac(2)), half2 = fMul(half, half), rhs = fSub(half2, C);
    const steps = [];
    if (co[0] !== 1) steps.push(T`Divide every term by ${co[0]}: $${polyTex([frac(1), B, C])} = 0$.`);
    steps.push(T`Move the constant: $${polyTex([frac(1), B, frac(0)])} = ${fTex(fNeg(C))}$.`);
    steps.push(T`Add $\left(${fTex(half)}\right)^{2} = ${fTex(half2)}$ to both sides: $\left(x ${half.n < 0 ? "-" : "+"} ${fTex(fAbs(half))}\right)^{2} = ${fTex(rhs)}$.`);
    steps.push(T`Take square roots ($\pm$) and solve: $x = ${ans.tex}$.`);
    return mk(T`Solve by completing the square: $${PT(co)} = 0$. Give exact answers.`, S(ans.items),
      [co[0] !== 1 ? `Divide every term by ${co[0]} first.` : "Move the constant term to the right side.", T`Add $\left(\frac{b}{2}\right)^{2}$ to both sides, where $b$ is the coefficient of $x$.`, T`Write the left side as $(x + \frac{b}{2})^{2}$ and take square roots (±).`],
      steps, { co });
  },
};

G["a.quadFormula"] = {
  lesson: T`The **quadratic formula** solves any equation $ax^{2} + bx + c = 0$:

$x = \dfrac{-b \pm \sqrt{b^{2} - 4ac}}{2a}$

Identify $a$, $b$ and $c$ carefully (including their signs), compute the **discriminant** $b^{2} - 4ac$ first, then substitute. Simplify the square root and reduce the fraction if every term shares a factor.`,
  gen(r, level) {
    let a, b, c, D;
    for (let t = 0; t < 100; t++) {
      a = level <= 2 ? 1 : r.nz(-lv(level, 1, 1, 3, 5, 7), lv(level, 1, 1, 3, 5, 7));
      if (level === 3) a = Math.abs(a);
      b = r.int(-lv(level, 8, 10, 10, 12, 14), lv(level, 8, 10, 10, 12, 14));
      c = r.nz(-12, 12);
      D = b * b - 4 * a * c;
      if (D <= 0) continue;
      const sq = Math.sqrt(D) % 1 === 0;
      if (level === 1 ? sq : !sq) break;
    }
    if (D <= 0) { a = 1; b = 2; c = -2; D = 12; }
    const ans = quadRootAnswers(a, b, c);
    return mk(T`Use the quadratic formula to solve $${PT([a, b, c])} = 0$. Give exact answers.`, S(ans.items),
      [T`Here $a = ${a}$, $b = ${b}$, $c = ${c}$.`, T`Compute the discriminant $b^{2} - 4ac = ${D}$ first.`, T`Then $x = \dfrac{-b \pm \sqrt{${D}}}{${2 * a}}$; simplify.`],
      [T`$a = ${a}$, $b = ${b}$, $c = ${c}$.`, T`$b^{2} - 4ac = ${b * b} - ${paren(4 * a * c)} = ${D}$.`, T`$x = \dfrac{${-b} \pm \sqrt{${D}}}{${2 * a}}$`, T`Simplify: $x = ${ans.tex}$.`],
      { a, b, c }, {});
  },
};

G["a.quadDisc"] = {
  lesson: T`The **discriminant** of $ax^{2} + bx + c = 0$ is $D = b^{2} - 4ac$, the part under the square root in the quadratic formula. It tells you how many real solutions there are, without solving:

- $D > 0$: two different real solutions (the parabola crosses the $x$-axis twice).
- $D = 0$: exactly one real solution (the vertex touches the axis).
- $D < 0$: no real solutions (the parabola misses the axis).`,
  gen(r, level) {
    const want = r.pick(["pos", "zero", "neg"]);
    let a, b, c;
    const R = lv(level, 5, 7, 9, 11, 13);
    if (want === "zero") { const p = r.int(1, lv(level, 1, 2, 3, 4, 5)), q = r.nz(-R, R); a = p * p; b = 2 * p * q; c = q * q; if (level >= 3 && r.chance(0.5)) { a = -a; b = -b; c = -c; } }
    else {
      for (let t = 0; t < 100; t++) {
        a = r.nz(-lv(level, 3, 4, 6, 8, 9), lv(level, 3, 4, 6, 8, 9)); b = r.int(-R, R); c = r.nz(-R, R);
        const D = b * b - 4 * a * c;
        if ((want === "pos" && D > 0) || (want === "neg" && D < 0)) break;
      }
    }
    const D = b * b - 4 * a * c;
    const lab = { pos: "Two real solutions", zero: "One real solution", neg: "No real solutions" };
    const k = D > 0 ? "pos" : D === 0 ? "zero" : "neg";
    return mk(T`Use the discriminant to decide how many real solutions $${PT([a, b, c])} = 0$ has.`, null,
      [T`Identify $a$, $b$, $c$ and compute $b^{2} - 4ac$.`, "Positive → two, zero → one, negative → none."],
      [T`$D = ${paren(b)}^{2} - 4\cdot ${paren(a)}\cdot ${paren(c)} = ${b * b} - ${paren(4 * a * c)} = ${D}$.`, T`$D ${D > 0 ? ">" : D === 0 ? "=" : "<"} 0$, so: ${lab[k]}.`],
      { a, b, c }, MC(r, lab[k], [lab.pos, lab.zero, lab.neg, "Infinitely many solutions"]));
  },
};

G["a.quadVertex"] = {
  lesson: T`The graph of $y = ax^{2} + bx + c$ is a parabola. Its turning point, the **vertex**, lies on the **axis of symmetry** $x = -\dfrac{b}{2a}$.

To find the vertex, compute $h = -\dfrac{b}{2a}$, then substitute $h$ back into the equation to get $k$. The vertex is $(h, k)$.

If $a > 0$ the parabola opens up and the vertex is a minimum; if $a < 0$ it opens down and the vertex is a maximum. In **vertex form** $y = a(x - h)^{2} + k$, the vertex can be read directly.`,
  gen(r, level, params = {}) {
    const what = params.what || "vertex";
    const a = level === 1 ? 1 : r.nz(-lv(level, 1, 2, 3, 4, 5), lv(level, 1, 2, 3, 4, 5));
    const h = r.int(-lv(level, 5, 6, 7, 8, 9), lv(level, 5, 6, 7, 8, 9)), k = r.int(-12, 12);
    const co = [a, -2 * a * h, a * h * h + k];
    const name = "y";
    const steps = [T`$h = -\dfrac{b}{2a} = -\dfrac{${co[1]}}{2\cdot ${paren(a)}} = ${h}$.`];
    if (what === "axis") {
      steps.push(T`The axis of symmetry is $x = ${h}$.`);
      return mk(T`Find the axis of symmetry of $${name} = ${PT(co)}$.`, N(h),
        [T`Use $x = -\dfrac{b}{2a}$.`, T`Here $a = ${a}$ and $b = ${co[1]}$.`], steps, { co }, { prompt: "x =" });
    }
    steps.push(T`$k = ${a}(${h})^{2} ${co[1] < 0 ? "-" : "+"} ${Math.abs(co[1])}(${h}) ${co[2] < 0 ? "-" : "+"} ${Math.abs(co[2])} = ${k}$.`);
    steps.push(T`Vertex: $(${h}, ${k})$ — a ${a > 0 ? "minimum" : "maximum"}.`);
    return mk(T`Find the vertex of the parabola $${name} = ${PT(co)}$.`, TU(N(h), N(k)),
      [T`The $x$-coordinate is $-\dfrac{b}{2a}$.`, "Substitute that x-value into the equation to get the y-coordinate."], steps, { co });
  },
};

G["a.quadZeros"] = {
  lesson: T`The **zeros** (roots, $x$-intercepts) of a function are the inputs that make the output 0. On a graph they are where the curve crosses the $x$-axis.

If a quadratic is written in **factored form** $f(x) = a(x - p)(x - q)$, the zeros are simply $p$ and $q$. If it is in standard form, factor it (or use the formula) first.`,
  gen(r, level) {
    const a = level <= 2 ? 1 : r.nz(-3, 3);
    const R = lv(level, 5, 6, 8, 9, 10);
    let p = r.int(-R, R), q = r.int(-R, R); if (p === q) q = p + r.int(1, 4);
    const co = pMul([a], pMul([1, -p], [1, -q]));
    const show = level === 1 || level === 3 ? "factored" : "standard";
    const fT = show === "factored" ? `${cf(a)}${linF(1, -p)}${linF(1, -q)}`.replace("(x)", "x") : PT(co);
    const lo = Math.min(p, q) - 2, hi = Math.max(p, q) + 2;
    return mk(T`Find the zeros of $f(x) = ${fT}$.`, S([N(p), N(q)]),
      [show === "factored" ? "Each factor is zero at one x-value." : "Factor the quadratic first.", T`Set each factor equal to 0.`],
      [...(show === "standard" ? [T`Factor: $f(x) = ${cf(a)}${linF(1, -p)}${linF(1, -q)}$.`.replace("(x)", "x")] : []), T`$f(x) = 0$ when $x = ${p}$ or $x = ${q}$.`],
      { co }, { visual: level <= 2 ? { type: "plane", xmin: Math.min(lo, -2), xmax: Math.max(hi, 2), ymin: -12, ymax: 12, grid: true, fns: [PE(co)] } : undefined });
  },
};

/* ------------------------------------------------------------ radicals */

G["a.radSimplify"] = {
  lesson: T`A square root is **simplified** when the number under the root has no perfect-square factor other than 1.

Find the largest perfect square that divides the number and split it off: $\sqrt{72} = \sqrt{36 \cdot 2} = \sqrt{36}\cdot\sqrt{2} = 6\sqrt{2}$.

The same idea works for cube roots with perfect cubes: $\sqrt[3]{54} = \sqrt[3]{27\cdot 2} = 3\sqrt[3]{2}$.`,
  gen(r, level) {
    const idx = level === 5 && r.chance(0.6) ? 3 : 2;
    const mOpts = idx === 2 ? [2, 3, 5, 6, 7, 10, 11, 13, 14, 15] : [2, 3, 4, 5, 6, 7, 9, 10];
    const m = r.pick(mOpts), k = r.int(2, lv(level, 4, 6, 8, 10, 6));
    const c = level === 4 ? r.int(2, 5) : 1;
    const n = k ** idx * m;
    const out = c * k;
    const rt = idx === 2 ? `\\sqrt{${n}}` : `\\sqrt[3]{${n}}`;
    const ansT = idx === 2 ? `${out}\\sqrt{${m}}` : `${out}\\sqrt[3]{${m}}`;
    const ans = idx === 2 ? `${out}*sqrt(${m})` : `${out}*cbrt(${m})`;
    return mk(T`Simplify: $${c === 1 ? "" : c}${rt}$`, X(ans, M(ansT)),
      [T`Find the largest perfect ${idx === 2 ? "square" : "cube"} that divides ${n}.`, T`$${n} = ${k ** idx}\cdot ${m}$`],
      [T`$${rt} = ${idx === 2 ? `\\sqrt{${k * k}}\\cdot\\sqrt{${m}}` : `\\sqrt[3]{${k ** 3}}\\cdot\\sqrt[3]{${m}}`} = ${k}${idx === 2 ? `\\sqrt{${m}}` : `\\sqrt[3]{${m}}`}$`, ...(c !== 1 ? [T`Multiply by ${c}: $${ansT}$.`] : [])],
      { n, c, idx }, { keypad: "expr" });
  },
};

G["a.radOps"] = {
  lesson: T`**Like radicals** have the same number under the root, and they combine just like like terms: $3\sqrt{5} + 4\sqrt{5} = 7\sqrt{5}$. Simplify each radical first — $\sqrt{8}$ and $\sqrt{2}$ are like radicals because $\sqrt{8} = 2\sqrt{2}$.

To **multiply**, multiply the numbers outside together and the numbers inside together: $2\sqrt{3}\cdot 5\sqrt{6} = 10\sqrt{18} = 30\sqrt{2}$.

The product $(a + \sqrt{b})(a - \sqrt{b}) = a^{2} - b$ has no radical left.`,
  gen(r, level) {
    const m = r.pick(level === 1 ? [2, 3, 5] : [2, 3, 5, 6, 7]);
    let qT, ans, ansT, orig, steps;
    if (level <= 2) {
      const p = level === 1 ? 1 : r.int(1, 3), q = r.int(2, level === 1 ? 3 : 4), a = r.int(1, level === 1 ? 4 : 6), b = level === 1 ? r.int(1, 5) : r.nz(-6, 6);
      const tot = a * p + b * q;
      qT = `${a === 1 ? "" : a}\\sqrt{${p * p * m}} ${b < 0 ? "-" : "+"} ${Math.abs(b) === 1 ? "" : Math.abs(b)}\\sqrt{${q * q * m}}`;
      orig = `${a}*sqrt(${p * p * m})+(${b})*sqrt(${q * q * m})`;
      ans = `${tot}*sqrt(${m})`; ansT = tot === 0 ? "0" : radTex(tot, m);
      steps = [T`Simplify: $\sqrt{${q * q * m}} = ${q}\sqrt{${m}}$${p > 1 ? T` and $\sqrt{${p * p * m}} = ${p}\sqrt{${m}}$` : ""}.`, T`Combine: $${a * p}\sqrt{${m}} ${b < 0 ? "-" : "+"} ${Math.abs(b * q)}\sqrt{${m}} = ${ansT}$.`];
    } else if (level <= 4) {
      const a = r.int(1, 5), b = r.int(2, 5);
      let u = r.pick([2, 3, 5, 6, 10]), v = r.pick([2, 3, 6, 8, 10, 12, 15]);
      if (u === v) v = u * 4;
      const [k, mm] = simpRad(u * v);
      const tot = a * b * k;
      qT = `${a === 1 ? "" : a}\\sqrt{${u}}\\cdot ${b}\\sqrt{${v}}`;
      orig = `${a}*sqrt(${u})*${b}*sqrt(${v})`;
      ans = radStr(tot, mm); ansT = radTex(tot, mm);
      steps = [T`Multiply outside and inside: $${a * b}\sqrt{${u * v}}$.`, T`Simplify: $\sqrt{${u * v}} = ${radTex(k, mm)}$, so the product is $${ansT}$.`];
    } else {
      const p1 = r.int(3, 12), q1 = r.nz(-6, 6), p2 = r.int(3, 12), q2 = r.nz(-6, 6);
      const re = p1 * p2 + q1 * q2 * m, ir = p1 * q2 + q1 * p2;
      const term = (c) => `${c < 0 ? "-" : "+"} ${radTex(Math.abs(c), m)}`;
      qT = `(${p1} ${term(q1)})(${p2} ${term(q2)})`;
      orig = `(${p1}+(${q1})*sqrt(${m}))*(${p2}+(${q2})*sqrt(${m}))`;
      ans = `${re}+(${ir})*sqrt(${m})`; ansT = ir === 0 ? String(re) : `${re} ${term(ir)}`;
      steps = [T`FOIL: $${p1 * p2} ${term(p1 * q2)} ${term(q1 * p2)} ${q1 * q2 < 0 ? "-" : "+"} ${Math.abs(q1 * q2)}\cdot ${m}$.`, T`Combine: $${ansT}$.`];
    }
    return mk(T`Simplify: $${qT}$`, X(ans, M(ansT)),
      [level <= 2 ? "Simplify each radical so they have the same number under the root." : level <= 4 ? "Multiply the outside numbers and the inside numbers separately." : "Multiply every term by every term (FOIL); remember that √m · √m = m.", "Then simplify the final radical."],
      steps, { orig }, { keypad: "expr" });
  },
};

G["a.radRational"] = {
  lesson: T`It is customary not to leave a square root in a denominator. **Rationalising** removes it without changing the value, by multiplying top and bottom by the same thing.

For $\dfrac{a}{\sqrt{b}}$ multiply by $\dfrac{\sqrt{b}}{\sqrt{b}}$: $\dfrac{6}{\sqrt{3}} = \dfrac{6\sqrt{3}}{3} = 2\sqrt{3}$.

For a denominator like $c + \sqrt{b}$, multiply by the **conjugate** $c - \sqrt{b}$, because $(c + \sqrt{b})(c - \sqrt{b}) = c^{2} - b$.`,
  gen(r, level) {
    let qT, ans, ansT, orig, steps;
    if (level <= 3) {
      const b = r.pick(level === 1 ? [2, 3, 5] : [2, 3, 5, 6, 7, 10, 11]);
      const a = level === 1 ? b * r.int(1, 3) : r.int(1, 12) * (level === 3 ? r.int(1, 3) : 1);
      const g = gcd(a, b), n = a / g, d = b / g;
      qT = `\\dfrac{${a}}{\\sqrt{${b}}}`; orig = `${a}/sqrt(${b})`;
      ans = d === 1 ? `${n}*sqrt(${b})` : `${n}*sqrt(${b})/${d}`;
      ansT = d === 1 ? radTex(n, b) : `\\dfrac{${radTex(n, b)}}{${d}}`;
      steps = [T`Multiply by $\dfrac{\sqrt{${b}}}{\sqrt{${b}}}$: $\dfrac{${a}\sqrt{${b}}}{${b}}$.`, T`Simplify: $${ansT}$.`];
    } else {
      const b = r.pick(level === 5 ? [5, 6, 7, 10, 11] : [2, 3, 5]); let c = r.int(level === 5 ? 3 : 1, level === 5 ? 9 : 5); if (c * c === b) c++;
      const den = c * c - b; const a = r.int(level === 5 ? 4 : 2, level === 5 ? 15 : 9) * (level === 5 ? 1 : Math.abs(den));
      const sg = r.chance(0.5) ? 1 : -1; // c + sg*sqrt(b)
      qT = `\\dfrac{${a}}{${c} ${sg > 0 ? "+" : "-"} \\sqrt{${b}}}`; orig = `${a}/(${c}${sg > 0 ? "+" : "-"}sqrt(${b}))`;
      // a(c - sg sqrt b)/den
      let g = gcd(gcd(a * c, a), den); if (den < 0) g = -g;
      const p = (a * c) / g, q = (-sg * a) / g, d = den / g;
      const numT = `${p} ${q < 0 ? "-" : "+"} ${radTex(Math.abs(q), b)}`;
      ans = d === 1 ? `${p}+(${q})*sqrt(${b})` : `(${p}+(${q})*sqrt(${b}))/${d}`;
      ansT = d === 1 ? numT : `\\dfrac{${numT}}{${d}}`;
      steps = [T`Multiply top and bottom by the conjugate $${c} ${sg > 0 ? "-" : "+"} \sqrt{${b}}$.`, T`Denominator: $${c}^{2} - ${b} = ${den}$. Numerator: $${a}(${c} ${sg > 0 ? "-" : "+"} \sqrt{${b}})$.`, T`Simplify: $${ansT}$.`];
    }
    return mk(T`Rationalise the denominator and simplify: $${qT}$`, X(ans, M(ansT)),
      [level <= 3 ? T`Multiply the top and bottom by the square root in the denominator.` : "Multiply the top and bottom by the conjugate of the denominator.", "Simplify the fraction at the end."],
      steps, { orig }, { keypad: "expr" });
  },
};

/* --------------------------------------------------------- exponential */

G["a.expoModel"] = {
  lesson: T`A quantity that grows by the same **percentage** each period follows an **exponential model**: $A = P(1 + r)^{t}$, where $P$ is the starting amount, $r$ the rate as a decimal, and $t$ the number of periods.

For **decay** (shrinking by a percentage) use $A = P(1 - r)^{t}$. Doubling uses a factor of 2 and halving a factor of $\frac{1}{2}$.

The number in brackets, $1 + r$ or $1 - r$, is the **growth factor**. Raise it to the power $t$ before multiplying by $P$.`,
  gen(r, level) {
    let P, factor, t, ctx, exact, rate = 0, grow;
    if (level <= 2) {
      grow = r.chance(0.5);
      t = r.int(2, lv(level, 4, 6));
      P = grow ? r.int(2, 30) * 10 : 2 ** t * r.int(1, 12) * 10;
      factor = grow ? 2 : 0.5;
      ctx = grow ? `A colony of ${P} bacteria doubles every hour. How many bacteria are there after ${t} hours?` : `A ${P} mg dose of a medicine halves in the body every 6 hours. How many milligrams remain after ${6 * t} hours?`;
      exact = true;
    } else {
      grow = r.chance(0.5);
      rate = r.pick(lv(level, [5, 10, 20], [5, 10, 20], [3, 4, 5, 6, 8, 10, 12], [2.5, 3, 4.5, 6, 7, 15], [1.5, 2.5, 3.5, 4.5, 8.5]));
      t = r.int(3, lv(level, 4, 4, 8, 12, 20));
      P = r.int(5, 80) * (level >= 4 ? 100 : 10);
      factor = grow ? 1 + rate / 100 : 1 - rate / 100;
      ctx = grow ? `A town of ${P} people grows by ${rate}% per year. Predict its population after ${t} years. Round to the nearest whole number.`
        : `A car bought for ${money(P)} loses ${rate}% of its value each year. What is it worth after ${t} years? Round to the nearest dollar.`;
      exact = false;
    }
    const val = P * factor ** t;
    const ansV = exact ? roundTo(val, 6) : Math.round(val);
    return mk(ctx, N(ansV, exact ? {} : { tol: 0.5000001 }),
      [T`Use $A = P\cdot (\text{factor})^{t}$ with $P = ${P}$.`, T`The growth factor is $${fmt(factor)}$ and $t = ${t}$.`, exact ? "" : "Raise the factor to the power first, then multiply, then round."].filter(Boolean),
      [T`$A = ${P}\cdot ${fmt(factor)}^{${t}}$`, T`$= ${exact ? fmt(val) : fmt(val, 3)}$`, exact ? T`So the answer is ${fmt(ansV)}.` : T`Rounded: ${ansV}.`],
      { P, factor, t, exact }, { unit: level <= 2 ? (grow ? "bacteria" : "mg") : (grow ? "people" : "") });
  },
};

G["a.expoIdentify"] = {
  lesson: T`In $y = a\cdot b^{x}$ (with $a > 0$), the base $b$ decides the behaviour:

- $b > 1$: **exponential growth**. The rate of growth is $b - 1$ (as a percent). $b = 1.08$ means growth of 8% per step.
- $0 < b < 1$: **exponential decay**. The rate of decay is $1 - b$. $b = 0.75$ means decay of 25% per step.

The number $a$ is the starting value (when $x = 0$).`,
  gen(r, level) {
    const grow = r.chance(0.5);
    const pct = r.pick(lv(level, [10, 20, 50], [5, 10, 25, 30, 40], [2, 4, 6, 15, 35, 45], [1.5, 3, 7, 12, 18, 65], [0.5, 2.5, 4.5, 8.5, 12.5]));
    const b = grow ? 1 + pct / 100 : 1 - pct / 100;
    const a = r.int(2, 50) * (level >= 3 ? 10 : 1);
    const lab = (g, p) => `${g ? "Growth" : "Decay"} of ${fmt(p)}% per step`;
    const correct = lab(grow, pct);
    const bt = fmt(b);
    const wrongs = [lab(!grow, pct), lab(grow, roundTo(b * 100, 6)), lab(!grow, roundTo(b * 100, 6)), lab(grow, roundTo(100 - pct, 6)), lab(grow, pct * 2), lab(!grow, pct * 2), lab(grow, pct / 10)];
    return mk(T`Does $y = ${a}(${bt})^{x}$ show exponential growth or decay, and at what rate?`, null,
      [T`Compare the base $${bt}$ with 1.`, grow ? T`The rate is $b - 1$, written as a percent.` : T`The rate is $1 - b$, written as a percent.`],
      [T`$b = ${bt}$ is ${grow ? "greater" : "less"} than 1, so it is ${grow ? "growth" : "decay"}.`, T`Rate: $${grow ? `${bt} - 1` : `1 - ${bt}`} = ${fmt(pct / 100)} = ${fmt(pct)}\%$.`, `${correct}.`],
      { a, b, grow, pct }, MC(r, correct, wrongs));
  },
};

/* ----------------------------------------------------------- sequences */

G["a.seqArith"] = {
  lesson: T`An **arithmetic sequence** adds the same number, the **common difference** $d$, each time: $5, 8, 11, 14, \ldots$ has $d = 3$.

The $n$th term is $a_{n} = a_{1} + (n - 1)d$. You start at $a_{1}$ and add $d$ exactly $n - 1$ times to reach the $n$th term.`,
  gen(r, level) {
    const a1 = r.int(-lv(level, 0, 10, 20, 30, 50), lv(level, 15, 20, 30, 40, 60));
    const d = level === 1 ? r.int(2, 9) : level === 5 && r.chance(0.5) ? frac(r.nz(-9, 9), 2) : r.nz(-lv(level, 9, 9, 12, 15, 20), lv(level, 9, 9, 12, 15, 20));
    const dd = frac(d);
    const n = r.int(lv(level, 6, 10, 15, 25, 40), lv(level, 10, 20, 40, 60, 100));
    const term = (k) => fAdd(frac(a1), fMul(frac(k - 1), dd));
    const shown = [1, 2, 3, 4].map((k) => fTex(term(k))).join(", ");
    const ans = term(n);
    return mk(T`Find the ${ordinal(n)} term of the arithmetic sequence $${shown}, \ldots$`, F(ans),
      ["Find the common difference by subtracting consecutive terms.", T`Use $a_{n} = a_{1} + (n - 1)d$.`],
      [T`$d = ${fTex(dd)}$, $a_{1} = ${a1}$.`, T`$a_{${n}} = ${a1} + (${n} - 1)\cdot ${dd.n < 0 ? `(${fTex(dd)})` : fTex(dd)} = ${fTex(ans)}$.`],
      { a1, d: fStr(dd), n }, { prompt: T`a_{${n}} =` });
  },
};

G["a.seqGeom"] = {
  lesson: T`A **geometric sequence** multiplies by the same number, the **common ratio** $r$, each time: $3, 6, 12, 24, \ldots$ has $r = 2$.

The $n$th term is $a_{n} = a_{1}\cdot r^{\,n - 1}$. Find $r$ by dividing any term by the one before it. The ratio may be negative (signs alternate) or a fraction (terms shrink).`,
  gen(r, level) {
    const ratio = lv(level, frac(r.int(2, 3)), frac(r.pick([2, 3, -2])), frac(r.pick([-2, -3, 4, 5])), frac(1, r.pick([2, 3, -2])), frac(r.pick([-3, 3, -2]), r.pick([2, 1])));
    const n = r.int(lv(level, 4, 5, 5, 5, 6), lv(level, 6, 7, 7, 7, 8));
    let a1 = r.nz(-lv(level, 0, 5, 6, 3, 3), lv(level, 5, 5, 6, 3, 3)) || 1;
    if (level === 1) a1 = Math.abs(a1);
    if (ratio.d !== 1) a1 *= ratio.d ** (n - 1);
    const term = (k) => fMul(frac(a1), fPow(ratio, k - 1));
    const shown = [1, 2, 3].map((k) => fTex(term(k))).join(", ");
    const ans = term(n);
    return mk(T`Find the ${ordinal(n)} term of the geometric sequence $${shown}, \ldots$`, F(ans),
      ["Divide a term by the one before it to find the common ratio.", T`Use $a_{n} = a_{1}\cdot r^{\,n-1}$.`],
      [T`$r = ${fTex(ratio)}$, $a_{1} = ${a1}$.`, T`$a_{${n}} = ${a1}\cdot \left(${fTex(ratio)}\right)^{${n - 1}} = ${fTex(ans)}$.`],
      { a1, r: fStr(ratio), n }, { prompt: T`a_{${n}} =` });
  },
};

G["a.seqFormula"] = {
  lesson: T`An **explicit formula** gives any term directly from its position $n$.

- Arithmetic: $a_{n} = a_{1} + (n - 1)d$, which simplifies to a linear expression such as $3n + 2$.
- Geometric: $a_{n} = a_{1}\cdot r^{\,n-1}$.

A **recursive formula** instead tells you how to get each term from the one before, e.g. $a_{n} = a_{n-1} + 3$ with $a_{1} = 5$. Check any formula by substituting $n = 1, 2, 3$.`,
  gen(r, level) {
    const geo = level >= 4 && r.chance(0.6);
    if (geo) {
      const a1 = r.nz(-5, 5), rr = r.pick([2, 3, -2, 4]);
      const terms = [0, 1, 2, 3].map((k) => a1 * rr ** k);
      return mk(T`Write an explicit formula for the $n$th term of the sequence $${terms.join(", ")}, \ldots$`, E(`${a1}*(${rr})^(n-1)`, ["n"], { display: M(`a_{n} = ${a1}\\cdot (${rr})^{n-1}`) }),
        ["Is there a common difference or a common ratio?", T`Geometric: $a_{n} = a_{1}\cdot r^{\,n-1}$.`],
        [T`Each term is ${rr} times the previous one, so $r = ${rr}$, $a_{1} = ${a1}$.`, T`$a_{n} = ${a1}\cdot (${rr})^{n-1}$`],
        { geo, a1, r: rr }, { prompt: T`a_{n} =`, keypad: "expr" });
    }
    const a1 = r.int(-lv(level, 0, 8, 12, 15, 20), lv(level, 10, 12, 15, 20, 25)), d = level === 1 ? r.int(2, 9) : r.nz(-9, 9);
    const terms = [0, 1, 2, 3].map((k) => a1 + k * d);
    const c = a1 - d;
    return mk(T`Write an explicit formula for the $n$th term of the sequence $${terms.join(", ")}, \ldots$`, E(`${d}*n+(${c})`, ["n"], { display: M(`a_{n} = ${linTex(d, c, "n")}`) }),
      ["Find the common difference d.", T`Use $a_{n} = a_{1} + (n - 1)d$ and simplify.`],
      [T`$d = ${d}$, $a_{1} = ${a1}$.`, T`$a_{n} = ${a1} + (n - 1)\cdot ${paren(d)} = ${linTex(d, c, "n")}$`], { geo: false, a1, d }, { prompt: T`a_{n} =`, keypad: "expr" });
  },
};

G["a.seqRecursive"] = {
  lesson: T`A **recursive** rule describes each term using the term before it. For $a_{1} = 4$ and $a_{n} = 2a_{n-1} - 1$: $a_{2} = 2(4) - 1 = 7$, $a_{3} = 2(7) - 1 = 13$, and so on.

Work one term at a time, writing each one down; every term depends on the previous one.`,
  gen(r, level) {
    const m = lv(level, 1, r.pick([1, 2]), r.pick([2, 3]), r.pick([2, -2, 3]), r.pick([-2, 3, -3]));
    const c = r.nz(-lv(level, 9, 9, 6, 6, 8), lv(level, 9, 9, 6, 6, 8));
    const a1 = r.int(-5, 9);
    const n = lv(level, 5, 5, 5, 6, 6);
    const seq = [a1];
    for (let k = 1; k < n; k++) seq.push(m * seq[k - 1] + c);
    const rule = `${m === 1 ? "" : m === -1 ? "-" : m}a_{n-1}${sgnTerm(c)}`;
    return mk(T`A sequence is defined by $a_{1} = ${a1}$ and $a_{n} = ${rule}$. Find $a_{${n}}$.`, N(seq[n - 1]),
      ["Use the rule to find a₂ from a₁, then a₃ from a₂, and so on.", T`$a_{2} = ${m === 1 ? "" : `${m}\\cdot `}${paren(a1)}${sgnTerm(c)} = ${seq[1]}$`],
      [T`Terms: $${seq.map((v, i) => `a_{${i + 1}} = ${v}`).join(",\\ ")}$.`, T`So $a_{${n}} = ${seq[n - 1]}$.`], { a1, m, c, n }, { prompt: T`a_{${n}} =` });
  },
};

/* ------------------------------------------------- two-variable data */

function pearson(pts) {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

G["a.correlation"] = {
  lesson: T`A **scatter plot** shows pairs of data as points. The pattern of the points describes the **correlation**:

- **Positive:** as $x$ increases, $y$ tends to increase (points rise to the right).
- **Negative:** as $x$ increases, $y$ tends to decrease (points fall to the right).
- **No correlation:** no clear upward or downward trend.

Points that hug a line closely show a *strong* correlation; widely scattered points show a *weak* one. Correlation alone does not prove that one variable causes the other.`,
  gen(r, level) {
    const kind = r.pick(["pos", "neg", "none"]);
    const noise = lv(level, 1, 1.5, 2, 2.5, 3);
    let pts = [];
    for (let t = 0; t < 60; t++) {
      pts = [];
      const n = lv(level, 10, 12, 12, 14, 15);
      const slope = kind === "pos" ? r.float(0.5, 1.2) : kind === "neg" ? -r.float(0.5, 1.2) : 0;
      for (let i = 0; i < n; i++) { const x = r.int(1, 15); const y = Math.round(8 + slope * (x - 8) + r.float(-noise, noise) * (kind === "none" ? 3 : 1.5)); pts.push([x, y]); }
      const rr = pearson(pts);
      if ((kind === "pos" && rr > 0.75) || (kind === "neg" && rr < -0.75) || (kind === "none" && Math.abs(rr) < 0.15)) break;
    }
    const rr = pearson(pts);
    const actual = rr > 0.75 ? "pos" : rr < -0.75 ? "neg" : Math.abs(rr) < 0.15 ? "none" : null;
    const kk = actual || kind;
    const lab = { pos: "Positive correlation", neg: "Negative correlation", none: "No correlation" };
    return mk("What kind of correlation does the scatter plot show?", null,
      ["Read the points from left to right.", "Do they tend to rise, fall, or show no pattern?"],
      [kk === "pos" ? "As x increases, y tends to increase." : kk === "neg" ? "As x increases, y tends to decrease." : "The points show no upward or downward trend.", `${lab[kk]}.`],
      { pts }, { ...MC(r, lab[kk], [lab.pos, lab.neg, lab.none]), visual: { type: "scatter", points: pts } });
  },
};

G["a.lineFit"] = {
  lesson: T`A **line of best fit** (trend line) summarises the pattern in a scatter plot. Its equation $y = mx + b$ can be used to **predict** values.

To predict $y$ for a given $x$, substitute $x$ into the equation. The slope $m$ tells you how much $y$ changes on average for each increase of 1 in $x$. Predictions far outside the data range are less reliable.`,
  gen(r, level) {
    const ctxs = [
      ["hours studied", "test score", (m, b) => [roundTo(m, 1), b]],
      ["temperature (°C)", "drinks sold", (m, b) => [m, b]],
      ["age of a tree (years)", "height (m)", (m, b) => [m, b]],
    ];
    const ci = r.int(0, ctxs.length - 1);
    const [xn, yn] = ctxs[ci];
    const m = level <= 2 ? r.int(2, 4 * level + 1) : roundTo(r.int(5, 40 * level) / 10, 1);
    const b = level <= 2 ? r.int(5, 20 * level) : roundTo(r.int(10, 150 * level) / 10, 1);
    const x = r.int(2, 6 * level) + (level >= 4 ? 0.5 : 0);
    const y = roundTo(m * x + b, 6);
    const dp = level >= 3 ? 1 : 0;
    return mk(T`A line of best fit for ${xn} ($x$) and ${yn} ($y$) is $y = ${fmt(m)}x + ${fmt(b)}$. Predict $y$ when $x = ${fmt(x)}$.${dp ? " Round to one decimal place if needed." : ""}`, N(roundTo(y, 2), { tol: dp ? 0.05 : 1e-9 }),
      [T`Substitute $x = ${fmt(x)}$ into the equation.`, "Multiply first, then add."],
      [T`$y = ${fmt(m)}\cdot ${fmt(x)} + ${fmt(b)} = ${fmt(roundTo(m * x, 4))} + ${fmt(b)} = ${fmt(y)}$`], { m, b, x }, { visual: undefined });
  },
};

/* ======================================================= ALGEBRA 2 (11) */

/* ------------------------------------------------------ complex numbers */

const imT = (im) => (im === 1 ? "i" : im === -1 ? "-i" : `${im}i`);
const cTex = (re, im) => (im === 0 ? String(re) : re === 0 ? imT(im) : `${re} ${im < 0 ? "-" : "+"} ${Math.abs(im) === 1 ? "" : Math.abs(im)}i`);
const CX = (re, im) => ({ kind: "complex", re: re + 0, im: im + 0, display: M(cTex(re + 0, im + 0)) });
const cMul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];

G["a.cxArith"] = {
  lesson: T`A **complex number** has the form $a + bi$, where $a$ is the real part, $b$ is the imaginary part, and $i = \sqrt{-1}$, so $i^{2} = -1$.

- **Add/subtract:** combine real parts and imaginary parts separately.
- **Multiply:** distribute like binomials, then replace $i^{2}$ with $-1$.
- **Divide:** multiply top and bottom by the **conjugate** of the denominator ($c + di \to c - di$). The denominator becomes the real number $c^{2} + d^{2}$.

Always write the answer in the form $a + bi$.`,
  gen(r, level, params = {}) {
    const op = params.op || "addsub";
    const R = lv(level, 6, 8, 9, 10, 12);
    const z = () => [r.int(-R, R), r.nz(-R, R)];
    let z1, z2, res, qT, steps, hints;
    if (op === "addsub") {
      z1 = z(); z2 = z();
      const sub = level >= 2 && r.chance(0.6);
      let k = 1;
      if (level >= 4) k = r.pick([2, 3, -2]);
      res = sub ? [z1[0] - k * z2[0], z1[1] - k * z2[1]] : [z1[0] + k * z2[0], z1[1] + k * z2[1]];
      qT = `(${cTex(...z1)}) ${sub ? "-" : "+"} ${k === 1 ? "" : k < 0 ? `(${k})` : k}(${cTex(...z2)})`;
      steps = [k !== 1 ? T`Distribute ${k}: $${cTex(k * z2[0], k * z2[1])}$.` : "Group real parts and imaginary parts.", T`Real: $${z1[0]} ${sub ? "-" : "+"} ${paren(k * z2[0])} = ${res[0]}$. Imaginary: $${z1[1]} ${sub ? "-" : "+"} ${paren(k * z2[1])} = ${res[1]}$.`, T`Answer: $${cTex(...res)}$.`];
      hints = ["Combine the real parts together and the imaginary parts together.", sub ? "Subtracting changes the sign of both parts of the second number." : "Keep the i on the imaginary part."];
      return mk(T`Simplify: $${qT}$`, CX(...res), hints, steps, { z1, z2, op, sub, k }, { keypad: "expr" });
    }
    if (op === "mult") {
      z1 = level === 1 ? [r.nz(-6, 6), 0] : level === 2 ? [0, r.nz(-6, 6)] : z();
      z2 = z();
      const sq = level === 5 && r.chance(0.4);
      if (sq) z2 = z1.slice();
      res = cMul(z1, z2);
      qT = sq ? `(${cTex(...z1)})^{2}` : `${z1[1] === 0 ? z1[0] : z1[0] === 0 ? imT(z1[1]) : `(${cTex(...z1)})`}(${cTex(...z2)})`;
      const mid = z1[0] * z2[1] + z1[1] * z2[0], last = z1[1] * z2[1];
      steps = [T`Distribute: $${z1[0] * z2[0]} ${mid < 0 ? "-" : "+"} ${Math.abs(mid)}i ${last < 0 ? "-" : "+"} ${Math.abs(last)}i^{2}$.`, T`Replace $i^{2}$ with $-1$: $${cTex(...res)}$.`];
      hints = ["Multiply every term by every term (like FOIL).", T`Remember $i^{2} = -1$.`];
      return mk(T`Multiply and write in the form $a + bi$: $${qT}$`, CX(...res), hints, steps, { z1, z2, op }, { keypad: "expr" });
    }
    // division: choose the quotient first
    const qz = [r.int(-7, 7), r.nz(-7, 7)];
    z2 = level === 1 ? [r.int(2, 6), 0] : level === 2 ? [0, r.nz(-4, 4)] : [r.nz(-lv(level, 1, 1, 4, 5, 6), lv(level, 1, 1, 4, 5, 6)), r.nz(-5, 5)];
    z1 = cMul(qz, z2);
    res = qz;
    const conj = [z2[0], -z2[1]], den = z2[0] ** 2 + z2[1] ** 2, numr = cMul(z1, conj);
    steps = z2[1] === 0 ? [T`Divide each part by ${z2[0]}: $${cTex(...res)}$.`]
      : [T`Multiply top and bottom by the conjugate $${cTex(...conj)}$.`, T`Numerator: $${cTex(...numr)}$. Denominator: $${z2[0] ** 2} + ${z2[1] ** 2} = ${den}$.`, T`Divide: $${cTex(...res)}$.`];
    return mk(T`Divide and write in the form $a + bi$: $\dfrac{${cTex(...z1)}}{${cTex(...z2)}}$`, CX(...res),
      [z2[1] === 0 ? "Divide the real and imaginary parts by the real denominator." : "Multiply numerator and denominator by the conjugate of the denominator.", T`$(c + di)(c - di) = c^{2} + d^{2}$.`],
      steps, { z1, z2, op }, { keypad: "expr" });
  },
};

G["a.cxPow"] = {
  lesson: T`Powers of $i$ repeat in a cycle of four: $i^{1} = i$, $i^{2} = -1$, $i^{3} = -i$, $i^{4} = 1$, then $i^{5} = i$ again.

To simplify $i^{n}$, divide $n$ by 4 and use the **remainder**: remainder 0 gives 1, 1 gives $i$, 2 gives $-1$, 3 gives $-i$.

For something like $(2i)^{3}$, raise the number and the $i$ separately: $2^{3}\cdot i^{3} = 8(-i) = -8i$.`,
  gen(r, level) {
    const cyc = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    if (level >= 4 && r.chance(0.5)) {
      const c = r.pick([2, 3, -2]), m = r.int(2, 5);
      const res = cyc[m % 4].map((v) => v * c ** m + 0);
      return mk(T`Simplify: $(${c}i)^{${m}}$`, CX(res[0], res[1]),
        ["Raise the number and the i separately.", T`Use the cycle $i, -1, -i, 1$.`],
        [T`$${paren(c)}^{${m}} = ${c ** m}$ and $i^{${m}} = ${cTex(...cyc[m % 4])}$.`, T`Product: $${cTex(res[0], res[1])}$.`],
        { c, n: m }, { keypad: "expr" });
    }
    const n = r.int(lv(level, 2, 5, 10, 20, 30), lv(level, 8, 30, 100, 200, 999));
    const res = cyc[n % 4];
    return mk(T`Simplify: $i^{${n}}$`, CX(...res),
      [T`Divide ${n} by 4 and look at the remainder.`, T`Remainders 0, 1, 2, 3 give $1, i, -1, -i$.`],
      [T`$${n} = 4\cdot ${Math.floor(n / 4)} + ${n % 4}$.`, T`So $i^{${n}} = i^{${n % 4}} = ${cTex(...res)}$.`], { c: 1, n }, { keypad: "expr" });
  },
};

G["a.cxQuad"] = {
  lesson: T`When the discriminant $b^{2} - 4ac$ is negative, a quadratic has no real solutions, but it does have two **complex** solutions. Use $\sqrt{-k} = i\sqrt{k}$.

$x^{2} - 4x + 13 = 0$: $x = \dfrac{4 \pm \sqrt{16 - 52}}{2} = \dfrac{4 \pm \sqrt{-36}}{2} = \dfrac{4 \pm 6i}{2} = 2 \pm 3i$.

Complex solutions of a real quadratic always come in **conjugate pairs** $p \pm qi$.`,
  gen(r, level) {
    const p = level === 1 ? 0 : r.nz(-lv(level, 1, 5, 6, 6, 7), lv(level, 1, 5, 6, 6, 7));
    const q = r.int(1, lv(level, 6, 6, 7, 8, 9));
    const a = level >= 4 ? r.int(2, lv(level, 1, 1, 1, 3, 4)) : 1;
    const co = [a, -2 * p * a, a * (p * p + q * q)];
    const D = co[1] ** 2 - 4 * co[0] * co[2];
    const steps = level === 1
      ? [T`$x^{2} = -${q * q}$`, T`$x = \pm\sqrt{-${q * q}} = \pm ${imT(q)}$.`]
      : [T`$a = ${co[0]}$, $b = ${co[1]}$, $c = ${co[2]}$; discriminant $= ${D}$.`, T`$\sqrt{${D}} = ${2 * a * q}i$.`, T`$x = \dfrac{${-co[1]} \pm ${2 * a * q}i}{${2 * a}} = ${p} \pm ${imT(q)}$.`];
    return mk(T`Solve over the complex numbers: $${PT(co)} = 0$`, S([CX(p, q), CX(p, -q)]),
      [level === 1 ? T`Isolate $x^{2}$, then take square roots, using $\sqrt{-1} = i$.` : "Use the quadratic formula.", T`The discriminant is negative, so the roots are complex: $\sqrt{-k} = i\sqrt{k}$.`],
      steps, { co }, { keypad: "expr" });
  },
};

/* --------------------------------------------- polynomial division etc. */

G["a.polyDiv"] = {
  lesson: T`Dividing polynomials works like long division of numbers. Divide the leading term of the dividend by the leading term of the divisor, multiply back, subtract, bring down the next term, and repeat.

When dividing by $x - c$, **synthetic division** is a shortcut: write $c$ and the coefficients (use 0 for missing powers), bring down the first coefficient, multiply by $c$, add to the next coefficient, and repeat. The last number is the remainder; the others are the quotient's coefficients.

Write the result as $\text{quotient} + \dfrac{\text{remainder}}{\text{divisor}}$.`,
  gen(r, level, params = {}) {
    const method = params.method || "synth";
    const qd = lv(level, 1, 2, 2, 3, 3);
    const Q = Array.from({ length: qd + 1 }, (_, i) => (i === 0 ? r.int(1, lv(level, 3, 4, 5, 5, 6)) * (level >= 4 ? r.sign() : 1) : r.int(-7, 7)));
    let Dv;
    if (method === "long" && level >= 4) Dv = [1, r.int(-3, 3), r.nz(-4, 4)];
    else Dv = [1, -r.nz(-lv(level, 4, 5, 5, 6, 6), lv(level, 4, 5, 5, 6, 6))];
    let Rm = level <= 2 ? 0 : r.int(-9, 9);
    if (level >= 4 && Rm === 0) Rm = 3;
    const P = pAdd(pMul(Q, Dv), [Rm]);
    const dT = PT(Dv);
    const ansStr = Rm ? `${PE(Q)}+(${Rm})/(${PE(Dv)})` : PE(Q);
    const ansT = Rm ? `${PT(Q)} ${Rm < 0 ? "-" : "+"} \\dfrac{${Math.abs(Rm)}}{${dT}}` : PT(Q);
    const steps = [];
    if (Dv.length === 2) {
      const c = -Dv[1];
      const row = []; let acc = 0;
      for (const co of P) { acc = acc * c + co; row.push(acc); }
      steps.push(T`${method === "synth" ? "Synthetic division" : "Divide"} by $${dT}$ using $c = ${c}$ and coefficients $${P.join(",\\ ")}$.`);
      steps.push(T`Bottom row: $${row.join(",\\ ")}$.`);
    } else steps.push(T`Long division: divide leading terms, multiply $${dT}$ back, subtract and repeat.`);
    steps.push(T`Quotient $${PT(Q)}$, remainder $${Rm}$.`);
    steps.push(T`Result: $${ansT}$.`);
    return mk(T`Divide${method === "synth" ? " using synthetic division" : ""}: $(${PT(P)}) \div (${dT})$`, E(ansStr, ["x"], { display: M(ansT) }),
      [method === "synth" ? T`Use the number $c$ from $x - c$, and list every coefficient (0 for missing powers).` : "Divide the leading term of the dividend by the leading term of the divisor.", "Repeat: multiply, subtract (or add in synthetic division), bring down.", "Write any remainder over the divisor."],
      steps, { P, Dv, Q, Rm }, { keypad: "expr" });
  },
};

G["a.remThm"] = {
  lesson: T`The **Remainder Theorem**: when a polynomial $f(x)$ is divided by $x - c$, the remainder is $f(c)$.

So instead of dividing, you can just evaluate. For $f(x) = x^{3} - 2x + 5$ divided by $x + 1$, the remainder is $f(-1) = -1 + 2 + 5 = 6$.

Be careful with the sign: dividing by $x + 1$ means $c = -1$.`,
  gen(r, level) {
    const deg = lv(level, 2, 3, 3, 4, 4);
    const co = Array.from({ length: deg + 1 }, (_, i) => (i === 0 ? r.int(1, 3) : r.int(-lv(level, 5, 6, 7, 8, 9), lv(level, 5, 6, 7, 8, 9))));
    const c = r.nz(-lv(level, 3, 3, 4, 4, 5), lv(level, 3, 3, 4, 4, 5));
    const v = pEval(co, c);
    return mk(T`Find the remainder when $${PT(co)}$ is divided by $${linTex(1, -c)}$.`, N(v),
      [T`By the Remainder Theorem the remainder is $f(${c})$.`, T`Substitute $x = ${c}$.`],
      [T`$c = ${c}$.`, T`$f(${c}) = ${v}$, so the remainder is $${v}$.`], { co, c });
  },
};

G["a.factorThm"] = {
  lesson: T`The **Factor Theorem**: $x - c$ is a factor of $f(x)$ exactly when $f(c) = 0$.

This lets you find an unknown coefficient. If $x - 2$ is a factor of $x^{3} + kx - 4$, then $f(2) = 0$: $8 + 2k - 4 = 0$, so $k = -2$.`,
  gen(r, level) {
    const a = r.int(-6, 6), k = r.int(-lv(level, 8, 10, 12, 15, 20), lv(level, 8, 10, 12, 15, 20));
    const c = r.nz(-lv(level, 3, 3, 4, 4, 5), lv(level, 3, 3, 4, 4, 5));
    const lead3 = level >= 4 ? r.int(2, 3) : 1;
    const d = -(lead3 * c ** 3 + a * c * c + k * c);
    const fT = `${lead3 === 1 ? "" : lead3}x^{3}${sgnTerm(a, "x^{2}")} + kx${sgnTerm(d)}`;
    const known = lead3 * c ** 3 + a * c * c + d;
    return mk(T`Find $k$ so that $${linTex(1, -c)}$ is a factor of $f(x) = ${fT}$.`, N(k),
      [T`If $${linTex(1, -c)}$ is a factor, then $f(${c}) = 0$.`, T`Substitute $x = ${c}$ and solve the linear equation for $k$.`],
      [T`$f(${c}) = ${lead3 * c ** 3} ${a * c * c < 0 ? "-" : "+"} ${Math.abs(a * c * c)} ${c < 0 ? "-" : "+"} ${Math.abs(c)}k ${d < 0 ? "-" : "+"} ${Math.abs(d)} = 0$`, T`$${lead(c, "k")} = ${-known}$, so $k = ${k}$.`],
      { lead3, a, c, d }, { prompt: "k =" });
  },
};

G["a.polyZeros"] = {
  lesson: T`If you know one zero $c$ of a polynomial, divide by $x - c$ (synthetic division is quickest). The quotient has degree one less, and its zeros are the remaining zeros.

For a cubic, the quotient is a quadratic: factor it, or use the quadratic formula if it does not factor nicely.`,
  gen(r, level) {
    const c = r.nz(-lv(level, 3, 4, 5, 6, 7), lv(level, 3, 4, 5, 6, 7));
    let quad, items;
    if (level <= 3) {
      let p = r.int(-lv(level, 5, 6, 7), lv(level, 5, 6, 7));
      if (p === c) p += 1;
      let q = r.int(-6, 6);
      while (q === c || q === p) q += 1;
      const a0 = level === 3 ? r.int(1, 2) : 1;
      quad = pMul([a0], pMul([1, -p], [1, -q]));
      items = [N(c), N(p), N(q)];
    } else {
      let b = 2, cc = -1;
      for (let t = 0; t < 50; t++) { const bb = r.int(-lv(level, 6, 6, 6, 6, 10), lv(level, 6, 6, 6, 6, 10)), c2 = r.nz(-lv(level, 9, 9, 9, 9, 20), lv(level, 9, 9, 9, 9, 20)); const D = bb * bb - 4 * c2; if (D > 0 && Math.sqrt(D) % 1 !== 0) { b = bb; cc = c2; break; } }
      quad = [1, b, cc];
      items = [N(c), ...quadRootAnswers(1, b, cc).items];
    }
    const P = pMul([1, -c], quad);
    const qa = quadRootAnswers(quad[0], quad[1], quad[2]);
    return mk(T`Given that $x = ${c}$ is a zero of $f(x) = ${PT(P)}$, find **all** the zeros.${level >= 4 ? " Give exact answers." : ""}`, S(items),
      [T`Divide $f(x)$ by $${linTex(1, -c)}$ (synthetic division with ${c}).`, "Find the zeros of the quadratic quotient."],
      [T`Dividing by $${linTex(1, -c)}$ gives $${PT(quad)}$.`, T`Its zeros: $${qa.tex}$.`, T`All zeros: $${c}, ${qa.tex}$.`],
      { P }, { keypad: "expr" });
  },
};

G["a.endBehavior"] = {
  lesson: T`The **end behaviour** of a polynomial — what happens to $f(x)$ as $x \to \infty$ and $x \to -\infty$ — depends only on its **leading term** $ax^{n}$.

- Even degree: both ends point the same way (up if $a > 0$, down if $a < 0$).
- Odd degree: the ends point opposite ways ($a > 0$: down on the left, up on the right; $a < 0$: the reverse).

The other terms matter in the middle of the graph but not at the far ends.`,
  gen(r, level) {
    const n = r.int(lv(level, 2, 2, 3, 3, 4), lv(level, 3, 4, 5, 6, 7));
    const a = r.nz(-5, 5);
    const co = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? a : r.int(-9, 9)));
    let fT = PT(co);
    if (level >= 3) {
      const terms = co.map((c, i) => [c, n - i]).filter((t) => t[0]);
      r.shuffle(terms);
      fT = terms.map(([c, p], i) => (i === 0 ? lead(c, varPow("x", p)) || String(c) : sgnTerm(c, varPow("x", p)))).join("");
    }
    const lab = (Lf, Rt) => T`As $x \to -\infty$, $f(x) \to ${Lf}\infty$; as $x \to \infty$, $f(x) \to ${Rt}\infty$`;
    const left = n % 2 === 0 ? (a > 0 ? "" : "-") : (a > 0 ? "-" : "");
    const right = a > 0 ? "" : "-";
    const correct = lab(left, right);
    return mk(T`Describe the end behaviour of $f(x) = ${fT}$.`, null,
      ["Find the leading term (the term with the highest power).", "Is the degree even or odd? Is the leading coefficient positive or negative?"],
      [T`Leading term: $${lead(a, varPow("x", n))}$ — degree ${n} (${n % 2 ? "odd" : "even"}), coefficient ${a > 0 ? "positive" : "negative"}.`, `${correct}.`],
      { a, n }, MC(r, correct, [lab("", ""), lab("-", "-"), lab("-", ""), lab("", "-")]));
  },
};

G["a.multiplicity"] = {
  lesson: T`If $(x - c)^{k}$ is a factor of a polynomial, $c$ is a zero of **multiplicity** $k$.

- Odd multiplicity (1, 3, ...): the graph **crosses** the $x$-axis at $c$.
- Even multiplicity (2, 4, ...): the graph **touches** the axis and turns back (bounces).

Higher multiplicities also flatten the graph near the zero.`,
  gen(r, level) {
    const zs = r.sample([-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], 3);
    const evenIdx = r.int(0, 2);
    const mults = zs.map((_, i) => (i === evenIdx ? r.pick(lv(level, [2], [2], [2, 4], [2, 4], [2, 4])) : r.pick(lv(level, [1], [1, 3], [1, 3], [1, 3, 5], [1, 3, 5]))));
    const a = level >= 4 ? r.pick([2, -1, -3]) : 1;
    const fT = `${cf(a)}${zs.map((z, i) => (z === 0 ? `x^{${mults[i]}}` : `${linF(1, -z)}${mults[i] > 1 ? `^{${mults[i]}}` : ""}`)).join("")}`.replace(/x\^\{1\}/g, "x");
    return mk(T`For $f(x) = ${fT}$, at which zero does the graph **touch** the $x$-axis and turn around (without crossing)?`, N(zs[evenIdx]),
      ["Find the exponent (multiplicity) on each factor.", "An even multiplicity means the graph bounces off the axis."],
      [zs.map((z, i) => T`$x = ${z}$ has multiplicity ${mults[i]}`).join("; ") + ".", T`Only $x = ${zs[evenIdx]}$ has even multiplicity, so the graph touches there.`],
      { zs, mults, a }, { prompt: "x =" });
  },
};

G["a.fromZeros"] = {
  lesson: T`If a polynomial has zeros $r_1, r_2, \ldots$ then it has factors $(x - r_1)(x - r_2)\cdots$. Multiply the factors out to get standard form.

Irrational and complex zeros come in pairs. The pair $\pm\sqrt{k}$ gives $(x - \sqrt{k})(x + \sqrt{k}) = x^{2} - k$, and the pair $\pm bi$ gives $(x - bi)(x + bi) = x^{2} + b^{2}$.`,
  gen(r, level) {
    const factors = [], zT = [];
    let P = [1];
    const nz = lv(level, 2, 2, 3, 2, 3);
    const used = new Set();
    for (let i = 0; i < nz; i++) { let z; do { z = r.int(-6, 6); } while (used.has(z)); used.add(z); factors.push([1, -z]); zT.push(String(z)); }
    if (level >= 4) {
      if (r.chance(0.5)) { const k = r.pick([2, 3, 5, 7]); factors.push([1, 0, -k]); zT.push(T`\pm\sqrt{${k}}`); }
      else { const b = r.int(1, 4); factors.push([1, 0, b * b]); zT.push(T`\pm ${imT(b)}`); }
    }
    for (const f of factors) P = pMul(P, f);
    return mk(T`Write a polynomial in standard form with leading coefficient 1 whose zeros are exactly $${zT.join(",\\ ")}$.`, E(PE(P), ["x"], { form: "expanded", display: M(PT(P)) }),
      [T`Each zero $r$ gives a factor $(x - r)$.`, level >= 4 ? "Multiply each ± pair together first: it gives a quadratic with no radicals or i." : "Multiply the factors together."],
      [T`Factors: $${factors.map((f) => `(${PT(f)})`).join("")}$.`, T`Expand: $${PT(P)}$.`], { factors }, { keypad: "expr" });
  },
};

/* ------------------------------------------------ rational expressions */

G["a.ratSimplify"] = {
  lesson: T`A **rational expression** is a fraction of polynomials. To simplify, **factor** the numerator and denominator completely, then cancel common *factors* (never cancel individual terms).

$\dfrac{x^{2} - 9}{x^{2} + 5x + 6} = \dfrac{(x - 3)(x + 3)}{(x + 2)(x + 3)} = \dfrac{x - 3}{x + 2}$, for $x \ne -3, -2$.

Values that make the original denominator 0 stay excluded, even after cancelling.`,
  gen(r, level) {
    const R = lv(level, 5, 6, 7, 8, 9);
    const p = r.nz(-R, R), q = r.nz(-R, R);
    let s = r.nz(-R, R);
    const a = level >= 4 ? r.int(2, 3) : 1;
    if (q === s) s = q + 1;
    if (s === 0) s = q + 2;
    const g = level === 5 ? r.pick([2, 3]) : 1;
    const num = pScale(pMul([1, p], [a, q]), g), den = pMul([1, p], [a, s]);
    const ans = `${g}*(${a}*x+(${q}))/(${a}*x+(${s}))`;
    const ansT = `\\dfrac{${g === 1 ? linTex(a, q) : `${g}${linF(a, q)}`}}{${linTex(a, s)}}`;
    return mk(T`Simplify: $\dfrac{${PT(num)}}{${PT(den)}}$`, E(ans, ["x"], { display: M(ansT) }),
      ["Factor the numerator and the denominator.", "Cancel the factor they share."],
      [T`$\dfrac{${g === 1 ? "" : g}${linF(1, p)}${linF(a, q)}}{${linF(1, p)}${linF(a, s)}}$`, T`Cancel $${linF(1, p)}$: $${ansT}$.`],
      { num, den }, { keypad: "expr" });
  },
};

G["a.ratExcluded"] = {
  lesson: T`A rational expression is undefined wherever its **denominator equals zero**. These are the **excluded values**.

To find them, set the denominator equal to 0 and solve — usually by factoring. Use the *original* denominator: a value is still excluded even if its factor cancels later.`,
  gen(r, level) {
    let den, zs;
    if (level === 1) { const p = r.nz(-9, 9); den = [1, -p]; zs = [frac(p)]; }
    else if (level === 2 || (level === 3 && r.chance(0.5))) { const p = r.int(-8, 8); let q = r.int(-8, 8); if (q === p) q = p + 1; den = pMul([1, -p], [1, -q]); zs = [frac(p), frac(q)]; }
    else if (level === 3) { const p = r.int(1, 9); den = [1, 0, -p * p]; zs = [frac(p), frac(-p)]; }
    else { const a = r.int(2, lv(level, 1, 1, 1, 3, 5)); let b = r.nz(-7, 7); if (gcd(a, b) !== 1) b = b > 0 ? 1 : -1; const q = r.int(-6, 6); den = pMul([a, b], [1, -q]); zs = [frac(-b, a), frac(q)]; }
    const num = level >= 4 ? [1, -fVal(zs[1])] : [1, r.int(-9, 9)];
    const uniq = []; for (const z of zs) if (!uniq.some((u) => u.n === z.n && u.d === z.d)) uniq.push(z);
    return mk(T`Find all excluded values of $\dfrac{${PT(num)}}{${PT(den)}}$.`, S(uniq.map(F)),
      ["Set the denominator equal to 0.", level >= 4 ? "Factor and solve. A factor that cancels with the numerator still gives an excluded value." : "Factor and solve."],
      [T`$${PT(den)} = 0$`, T`Solutions: $${uniq.map(fTex).join(",\\ ")}$. These are excluded.`], { den, num }, {});
  },
};

G["a.ratMulDiv"] = {
  lesson: T`To **multiply** rational expressions, factor everything, cancel common factors from any numerator against any denominator, then multiply what is left.

To **divide**, multiply by the reciprocal of the second expression (flip it), then proceed as for multiplication.`,
  gen(r, level) {
    const pool = r.sample([-8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8], 4);
    const [p, q, s, t] = pool;
    const div = level >= 3 && r.chance(0.6);
    const k = level >= 4 ? r.int(2, 4) : 1;
    const An = pMul([1, p], [1, q]), Ad = pMul([1, s], [1, t]);
    const Bn = pScale([1, s], k), Bd = [1, q];
    const ans = `${k}*(x+(${p}))/(x+(${t}))`;
    const ansT = `\\dfrac{${k === 1 ? linTex(1, p) : `${k}${linF(1, p)}`}}{${linTex(1, t)}}`;
    const BT = div ? `\\dfrac{${PT(Bd)}}{${PT(Bn)}}` : `\\dfrac{${PT(Bn)}}{${PT(Bd)}}`;
    return mk(T`Simplify: $\dfrac{${PT(An)}}{${PT(Ad)}} ${div ? "\\div" : "\\cdot"} ${BT}$`, E(ans, ["x"], { display: M(ansT) }),
      [div ? "Flip the second fraction and multiply." : "Factor every numerator and denominator.", "Cancel factors that appear in both a numerator and a denominator."],
      [...(div ? [T`Multiply by the reciprocal: $\dfrac{${PT(An)}}{${PT(Ad)}}\cdot\dfrac{${PT(Bn)}}{${PT(Bd)}}$.`] : []),
        T`Factor: $\dfrac{${linF(1, p)}${linF(1, q)}}{${linF(1, s)}${linF(1, t)}}\cdot\dfrac{${k === 1 ? "" : k}${linF(1, s)}}{${linF(1, q)}}$`, T`Cancel: $${ansT}$.`],
      { An, Ad, Bn, Bd, div }, { keypad: "expr" });
  },
};

G["a.ratAddSub"] = {
  lesson: T`To add or subtract rational expressions you need a **common denominator**, just as with number fractions.

1. Factor the denominators and find the least common denominator (LCD).
2. Rewrite each fraction over the LCD by multiplying top and bottom by the missing factors.
3. Add or subtract the numerators (bracket the second numerator when subtracting), then simplify.`,
  gen(r, level) {
    const sub = r.chance(0.5);
    const a = r.nz(-6, 6), b = r.nz(-6, 6);
    let p = r.nz(-7, 7), q = r.nz(-7, 7);
    if (p === q) q = p > 0 ? p - 8 : p + 8;
    let qT, num, den, steps, orig, denT;
    if (level === 1) {
      const c = r.int(-9, 9);
      num = [1, sub ? c - b : c + b]; den = [1, p];
      qT = `\\dfrac{${linTex(1, c)}}{${linTex(1, p)}} ${sub ? "-" : "+"} \\dfrac{${b}}{${linTex(1, p)}}`;
      orig = `(x+(${c}))/(x+(${p}))${sub ? "-" : "+"}(${b})/(x+(${p}))`;
      steps = [T`Same denominator, so combine the numerators: $\dfrac{${PT(num)}}{${linTex(1, p)}}$.`];
      return mk(T`Simplify: $${qT}$`, E(`(${PE(num)})/(${PE(den)})`, ["x"], { display: M(`\\dfrac{${PT(num)}}{${linTex(1, p)}}`) }),
        ["The denominators are already the same.", "Combine the numerators."], steps, { orig }, { keypad: "expr" });
    }
    if (level <= 3) {
      num = pAdd(pScale([1, q], a), pScale([1, p], sub ? -b : b)); den = pMul([1, p], [1, q]);
      qT = `\\dfrac{${a}}{${linTex(1, p)}} ${sub ? "-" : "+"} \\dfrac{${b}}{${linTex(1, q)}}`;
      orig = `(${a})/(x+(${p}))${sub ? "-" : "+"}(${b})/(x+(${q}))`;
      denT = `${linF(1, p)}${linF(1, q)}`;
      steps = [T`LCD: $${denT}$.`, T`Numerator: $${a}${linF(1, q)} ${sub ? "-" : "+"} ${paren(b)}${linF(1, p)} = ${PT(num)}$.`];
    } else {
      const pp = Math.abs(p);
      num = pAdd([a], pScale([1, -pp], sub ? -b : b)); den = [1, 0, -pp * pp];
      qT = `\\dfrac{${a}}{x^{2} - ${pp * pp}} ${sub ? "-" : "+"} \\dfrac{${b}}{x + ${pp}}`;
      orig = `(${a})/(x^2-${pp * pp})${sub ? "-" : "+"}(${b})/(x+${pp})`;
      denT = `(x - ${pp})(x + ${pp})`;
      steps = [T`Factor: $x^{2} - ${pp * pp} = ${denT}$, which is the LCD.`, T`Numerator: $${a} ${sub ? "-" : "+"} ${paren(b)}(x - ${pp}) = ${PT(num)}$.`];
    }
    steps.push(T`Result: $\dfrac{${PT(num)}}{${denT}}$.`);
    return mk(T`Simplify: $${qT}$`, E(`(${PE(num)})/(${PE(den)})`, ["x"], { display: M(`\\dfrac{${PT(num)}}{${denT}}`) }),
      ["Find the least common denominator.", "Rewrite each fraction with that denominator, then combine the numerators.", sub ? "Distribute the minus sign over the whole second numerator." : "Simplify the numerator."],
      steps, { orig }, { keypad: "expr" });
  },
};

G["a.ratSolve"] = {
  lesson: T`To solve an equation with fractions that contain $x$, multiply **every term** by the least common denominator. This clears the fractions and leaves a polynomial equation.

Solve that equation, then **check each answer in the original**. An answer that makes any denominator zero is **extraneous** and must be rejected.`,
  gen(r, level) {
    let q, lhs, rhs, sols, steps, data;
    if (level <= 2) {
      const p = r.nz(-6, 6), k = r.pick([2, 3, -1, -2, 4]);
      let x = r.int(-9, 9); if (x === p) x = p + 1;
      const a = k * (x - p) - x;
      q = T`Solve: $\dfrac{${linTex(1, a)}}{${linTex(1, -p)}} = ${k}$`;
      lhs = `(x+(${a}))/(x-(${p}))`; rhs = `${k}`; sols = [x];
      steps = [T`Multiply both sides by $${linTex(1, -p)}$: $${linTex(1, a)} = ${k}${linF(1, -p)}$.`, T`Solve: $x = ${x}$. It does not make the denominator 0, so it is valid.`];
      data = { form: "A", a, p, k };
    } else if (level <= 4) {
      let r1 = 1, r2 = 2, a = 0, d = -3, b = 1, c = -2;
      for (let t = 0; t < 200; t++) {
        const R1 = r.int(-8, 8), R2 = r.int(-8, 8); if (R1 === R2) continue;
        const A = r.int(-6, 6), D = -(R1 + R2) - A, BC = A * D - R1 * R2;
        if (BC === 0 || R1 === -D || R2 === -D) continue;
        const B = r.pick([1, 2, 3, -1, -2].filter((v) => BC % v === 0)), C = BC / B;
        if (Math.abs(C) > 60) continue;
        [r1, r2, a, d, b, c] = [R1, R2, A, D, B, C]; break;
      }
      q = T`Solve: $\dfrac{${linTex(1, a)}}{${b}} = \dfrac{${c}}{${linTex(1, d)}}$`;
      lhs = `(x+(${a}))/(${b})`; rhs = `(${c})/(x+(${d}))`; sols = [r1, r2];
      steps = [T`Cross-multiply: $${linF(1, a)}${linF(1, d)} = ${b * c}$.`, T`Expand and rearrange: $${PT([1, a + d, a * d - b * c])} = 0$.`, T`Factor: $${linF(1, -r1)}${linF(1, -r2)} = 0$, so $x = ${r1}$ or $x = ${r2}$; neither makes a denominator 0.`];
      data = { form: "B", a, b, c, d };
    } else {
      const p = r.nz(-6, 6);
      let s = r.nz(-8, 8);
      while (s === p || s === 0 || s === -p) s = s >= 8 ? -7 : s + 1;
      const m = -(p + s);
      q = T`Solve: $\dfrac{x}{${linTex(1, -p)}} ${m < 0 ? "-" : "+"} \dfrac{${Math.abs(m)}}{x} = \dfrac{${p * p}}{x${linF(1, -p)}}$`;
      lhs = `x/(x-(${p}))+(${m})/x`; rhs = `(${p * p})/(x*(x-(${p})))`; sols = [s];
      steps = [T`Multiply every term by $x${linF(1, -p)}$: $x^{2} ${m < 0 ? "-" : "+"} ${Math.abs(m)}${linF(1, -p)} = ${p * p}$.`, T`Rearrange: $${PT([1, m, -m * p - p * p])} = 0$, so $${linF(1, -p)}${linF(1, -s)} = 0$.`, T`$x = ${p}$ makes a denominator zero, so it is **extraneous**. The only solution is $x = ${s}$.`];
      data = { form: "C", p, m, s };
    }
    return mk(q, S(sols.map((v) => N(v))), ["Multiply every term by the least common denominator.", "Solve the resulting equation.", "Reject any value that makes an original denominator zero."], steps, { lhs, rhs, ...data });
  },
};

G["a.radEq"] = {
  lesson: T`To solve an equation with a square root, **isolate the radical** on one side, then **square both sides** to remove it.

Squaring can create **extraneous** solutions — numbers that solve the squared equation but not the original. So always substitute each answer back into the *original* equation. Remember that $\sqrt{\ }$ means the non-negative root, so $\sqrt{u} = -3$ has no solution.`,
  gen(r, level) {
    let q, lhs, rhs, sols, steps, data;
    if (level <= 2) {
      const a = r.int(1, lv(level, 3, 5)), c = r.int(1, 9), x = r.int(-6, 15);
      const b = c * c - a * x;
      const k = level === 2 ? r.nz(-5, 5) : 0;
      q = T`Solve: $\sqrt{${linTex(a, b)}}${sgnTerm(k)} = ${c + k}$`;
      lhs = `sqrt(${L(a, b)})+(${k})`; rhs = `${c + k}`; sols = [x];
      steps = [...(k ? [T`Isolate the radical: $\sqrt{${linTex(a, b)}} = ${c}$.`] : []), T`Square both sides: $${linTex(a, b)} = ${c * c}$.`, T`Solve: $x = ${x}$. Check: $\sqrt{${a * x + b}} = ${c}$ ✓.`];
      data = { form: "A" };
    } else if (level === 3) {
      const a = r.int(1, 6);
      let c = r.int(1, 6); if (a === c) c = a + 1;
      const x = r.int(0, 10), b = r.int(0, 15), d = a * x + b - c * x;
      q = T`Solve: $\sqrt{${linTex(a, b)}} = \sqrt{${linTex(c, d)}}$`;
      lhs = `sqrt(${L(a, b)})`; rhs = `sqrt(${L(c, d)})`; sols = [x];
      steps = [T`Square both sides: $${linTex(a, b)} = ${linTex(c, d)}$.`, T`Solve: $x = ${x}$. Both radicands equal $${a * x + b} \ge 0$ ✓.`];
      data = { form: "B" };
    } else {
      let s = 3, b = 0, a = 6, t = -2;
      for (let i = 0; i < 100; i++) {
        const S1 = r.int(-4, lv(level, 1, 1, 1, 8, 12)), B1 = r.int(-6, 4);
        if (S1 + B1 < 0) continue;
        const A1 = (S1 + B1) ** 2 - S1, T1 = 1 - 2 * B1 - S1;
        if (T1 === S1) continue;
        [s, b, a, t] = [S1, B1, A1, T1]; break;
      }
      sols = [s]; if (t + b >= 0) sols.push(t);
      q = T`Solve: $\sqrt{${linTex(1, a)}} = ${linTex(1, b)}$`;
      lhs = `sqrt(x+(${a}))`; rhs = `x+(${b})`;
      steps = [T`Square both sides: $${linTex(1, a)} = ${PT([1, 2 * b, b * b])}$.`, T`Rearrange: $${PT([1, 2 * b - 1, b * b - a])} = 0$, so $x = ${s}$ or $x = ${t}$.`,
        sols.length === 2 ? T`Both check in the original equation, so $x = ${s}$ or $x = ${t}$.` : T`Check: $x = ${t}$ gives $\sqrt{${t + a}} = ${Math.sqrt(Math.max(0, t + a))}$ but the right side is $${t + b}$ — **extraneous**. Only $x = ${s}$ works.`];
      data = { form: "C", a, b };
    }
    return mk(q, S(sols.map((v) => N(v))), ["Isolate the square root.", "Square both sides and solve.", "Check every answer in the original equation."], steps, { lhs, rhs, ...data });
  },
};

G["a.ratExpEq"] = {
  lesson: T`To solve $x^{\frac{m}{n}} = k$, raise both sides to the **reciprocal power** $\frac{n}{m}$, because $\left(x^{\frac{m}{n}}\right)^{\frac{n}{m}} = x$.

$x^{\frac{3}{2}} = 27 \Rightarrow x = 27^{\frac{2}{3}} = (\sqrt[3]{27})^{2} = 9$.

First isolate the power if there are other terms, and check the answer.`,
  gen(r, level) {
    const n = r.pick(lv(level, [2, 3], [2, 3], [2, 3, 4], [2, 3, 4], [2, 3]));
    let m = level === 1 ? 1 : r.pick([1, 3, 5].filter((v) => gcd(v, n) === 1 && v !== n));
    if (level >= 2 && m === 1) m = n === 3 ? 5 : 3;
    let t = r.int(2, n === 2 ? 5 : 3);
    if (m === 5) t = 2;
    if (n % 2 === 1 && level >= 3 && r.chance(0.4)) t = -t;
    const x = t ** n, k = t ** m;
    let A = 1, B = 0;
    if (level >= 4) { A = r.int(2, 3); B = r.int(-9, 9); }
    const rhs = A * k + B;
    const expT = `\\frac{${m}}{${n}}`;
    return mk(T`Solve for $x$: $${A === 1 ? "" : A}x^{${expT}}${sgnTerm(B)} = ${rhs}$`, N(x),
      [A !== 1 || B ? T`First isolate $x^{${expT}}$.` : T`Raise both sides to the power $\frac{${n}}{${m}}$.`, m === 1 ? T`Raise to the ${ordinal(n)} power.` : T`Take the ${ordinal(m)} root first, then raise to the ${ordinal(n)} power.`],
      [...(A !== 1 || B ? [T`Isolate: $x^{${expT}} = ${k}$.`] : []), T`Raise to the power $\frac{${n}}{${m}}$: $x = ${paren(k)}^{\frac{${n}}{${m}}} = ${x}$.`],
      { m, n, A, B, rhs }, { prompt: "x =" });
  },
};

/* ---------------------------------------------------------- functions */

G["a.fnCompose"] = {
  lesson: T`The **composition** $f(g(x))$, also written $(f \circ g)(x)$, means: apply $g$ first, then feed the result into $f$.

To evaluate $f(g(2))$, work from the inside out: find $g(2)$, then put that number into $f$.

To find the formula $f(g(x))$, replace every $x$ in $f$ with the whole expression $g(x)$ (in brackets) and simplify. Order matters: $f(g(x))$ and $g(f(x))$ are usually different.`,
  gen(r, level) {
    const f = level >= 3 && r.chance(0.5) ? [r.nz(-2, 2), r.int(-4, 4), r.int(-6, 6)] : [r.nz(-5, 5), r.int(-9, 9)];
    const g = level >= 5 ? [r.nz(-2, 2), r.int(-3, 3), r.int(-5, 5)] : [r.nz(-4, 4), r.int(-8, 8)];
    const order = r.chance(0.5) ? "fg" : "gf";
    const outer = order === "fg" ? f : g, inner = order === "fg" ? g : f;
    const [on, inn] = order === "fg" ? ["f", "g"] : ["g", "f"];
    const def = T`$f(x) = ${PT(f)}$ and $g(x) = ${PT(g)}$`;
    if (level <= 2) {
      const k = r.int(-5, 5);
      const mid = pEval(inner, k), val = pEval(outer, mid);
      return mk(T`Let ${def}. Find $${on}(${inn}(${k}))$.`, N(val),
        [T`Work from the inside: find $${inn}(${k})$ first.`, T`Then substitute that result into $${on}$.`],
        [T`$${inn}(${k}) = ${mid}$`, T`$${on}(${mid}) = ${val}$`], { f, g, order, k }, {});
    }
    let comp = [0];
    for (let i = 0; i < outer.length; i++) comp = pAdd(pMul(comp, inner), [outer[i]]);
    comp = pTrim(comp);
    return mk(T`Let ${def}. Find $(${on} \circ ${inn})(x)$ and simplify.`, E(PE(comp), ["x"], { display: M(PT(comp)) }),
      [T`$(${on} \circ ${inn})(x) = ${on}(${inn}(x))$: put $${inn}(x)$ into $${on}$.`, T`Replace each $x$ in $${on}$ with $(${PT(inner)})$, then expand.`],
      [T`$${on}(${inn}(x)) = ${on}(${PT(inner)})$`, T`Expand and combine: $${PT(comp)}$.`], { f, g, order }, { keypad: "expr" });
  },
};

G["a.fnInverse"] = {
  lesson: T`The **inverse function** $f^{-1}$ undoes $f$: if $f(a) = b$ then $f^{-1}(b) = a$.

To find it: write $y = f(x)$, **swap** $x$ and $y$, then solve for $y$. The result is $f^{-1}(x)$.

Check: $f(f^{-1}(x)) = x$. Graphically, $f$ and $f^{-1}$ are reflections of each other in the line $y = x$.`,
  gen(r, level) {
    let fT, ans, ansT, data, steps;
    if (level <= 2) {
      const a = level === 1 ? r.int(2, 6) : r.pick([-7, -5, -4, -3, -2, 2, 3, 4, 5, 7]), b = r.nz(-9, 9);
      fT = linTex(a, b);
      ans = `(x-(${b}))/(${a})`; ansT = `\\dfrac{${linTex(1, -b)}}{${a}}`;
      steps = [T`Swap: $x = ${linTex(a, b, "y")}$.`, T`Solve: $${lead(a, "y")} = ${linTex(1, -b)}$, so $y = ${ansT}$.`];
      data = { type: "lin", a, b };
    } else if (level === 3) {
      const a = r.pick([-5, -3, -2, 2, 3, 4, 5]), b = r.nz(-9, 9), c = r.int(2, 5);
      fT = `\\dfrac{${linTex(a, b)}}{${c}}`;
      ans = `(${c}*x-(${b}))/(${a})`; ansT = `\\dfrac{${linTex(c, -b)}}{${a}}`;
      steps = [T`Swap: $x = \dfrac{${linTex(a, b, "y")}}{${c}}$.`, T`Multiply by ${c}: $${c}x = ${linTex(a, b, "y")}$.`, T`Solve: $y = ${ansT}$.`];
      data = { type: "linc", a, b, c };
    } else if (level === 4) {
      const a = r.pick([1, 2, -1]), b = r.nz(-9, 9);
      fT = `${cf(a)}x^{3}${sgnTerm(b)}`;
      ans = `cbrt((x-(${b}))/(${a}))`; ansT = a === 1 ? `\\sqrt[3]{${linTex(1, -b)}}` : `\\sqrt[3]{\\dfrac{${linTex(1, -b)}}{${a}}}`;
      steps = [T`Swap: $x = ${cf(a)}y^{3}${sgnTerm(b)}$.`, T`Isolate $y^{3}$: $y^{3} = ${a === 1 ? linTex(1, -b) : `\\dfrac{${linTex(1, -b)}}{${a}}`}$.`, T`Cube root: $y = ${ansT}$.`];
      data = { type: "cube", a, b };
    } else {
      const a = r.nz(-5, 5), b = r.nz(-6, 6), c = r.int(1, 3);
      let d = r.nz(-6, 6);
      if (a * d - b * c === 0) d = d === 6 ? 5 : d + 1;
      if (d === 0) d = 7;
      fT = `\\dfrac{${linTex(a, b)}}{${linTex(c, d)}}`;
      ans = `(${-d}*x+(${b}))/(${c}*x-(${a}))`; ansT = `\\dfrac{${linTex(-d, b)}}{${linTex(c, -a)}}`;
      steps = [T`Swap: $x = \dfrac{${linTex(a, b, "y")}}{${linTex(c, d, "y")}}$.`, T`Multiply: $x(${linTex(c, d, "y")}) = ${linTex(a, b, "y")}$.`, T`Collect $y$-terms: $y(${linTex(c, -a)}) = ${linTex(-d, b)}$.`, T`So $y = ${ansT}$.`];
      data = { type: "frac", a, b, c, d };
    }
    return mk(T`Find the inverse of $f(x) = ${fT}$.`, E(ans, ["x"], { display: M(`f^{-1}(x) = ${ansT}`) }),
      [T`Write $y = f(x)$ and swap $x$ and $y$.`, T`Solve the new equation for $y$.`], [...steps, T`$f^{-1}(x) = ${ansT}$`], data, { prompt: T`f^{-1}(x) =`, keypad: "expr" });
  },
};

const PARENTS = { sq: "f(x) = x^{2}", abs: "f(x) = |x|", cube: "f(x) = x^{3}" };

G["a.fnTransform"] = {
  lesson: T`Starting from a **parent function** $f(x)$, the function $g(x) = a\,f(x - h) + k$ is a transformed copy:

- $h$ shifts the graph **horizontally**: $x - 3$ moves it 3 units **right**, $x + 3$ moves it 3 units **left**.
- $k$ shifts it **vertically**: up if $k > 0$, down if $k < 0$.
- $a$ stretches it vertically when $|a| > 1$, compresses it when $|a| < 1$, and **reflects** it in the $x$-axis when $a < 0$.

Notice the horizontal shift goes the "opposite" way to the sign you see inside the brackets.`,
  gen(r, level) {
    const pk = r.pick(level <= 2 ? ["sq", "abs"] : ["sq", "abs", "cube"]);
    let h = 0, k = 0, a = 1;
    if (level === 1) { if (r.chance(0.5)) h = r.nz(-6, 6); else k = r.nz(-6, 6); }
    else { h = r.nz(-6, 6); k = r.nz(-6, 6); }
    if (level >= 3 && r.chance(0.6)) a = -1;
    if (level >= 4) a = (a < 0 ? -1 : 1) * r.pick([2, 3, 4]);
    if (level === 5 && r.chance(0.4)) a = (a < 0 ? -1 : 1) * 0.5;
    const desc = [];
    if (a < 0) desc.push("reflected in the x-axis");
    if (Math.abs(a) !== 1) desc.push(Math.abs(a) > 1 ? `stretched vertically by a factor of ${Math.abs(a)}` : `compressed vertically by a factor of ${fmt(Math.abs(a))}`);
    if (h) desc.push(`shifted ${Math.abs(h)} unit${Math.abs(h) > 1 ? "s" : ""} ${h > 0 ? "right" : "left"}`);
    if (k) desc.push(`shifted ${Math.abs(k)} unit${Math.abs(k) > 1 ? "s" : ""} ${k > 0 ? "up" : "down"}`);
    const inner = h ? linF(1, -h) : "x";
    const body = pk === "sq" ? `${inner}^{2}` : pk === "abs" ? `|${h ? linTex(1, -h) : "x"}|` : `${inner}^{3}`;
    const aT = a === 1 ? "" : a === -1 ? "-" : a === 0.5 ? "\\frac{1}{2}" : a === -0.5 ? "-\\frac{1}{2}" : String(a);
    const gT = `${aT}${body}${sgnTerm(k)}`;
    const innerS = `(x-(${h}))`;
    const bodyS = pk === "sq" ? `${innerS}^2` : pk === "abs" ? `abs${innerS}` : `${innerS}^3`;
    const list = desc.length > 1 ? desc.slice(0, -1).join(", ") + ", and then " + desc[desc.length - 1] : desc[0];
    return mk(T`The graph of $${PARENTS[pk]}$ is ${list}. Write the equation of the new function $g(x)$.`, E(`${a}*${bodyS}+(${k})`, ["x"], { display: M(`g(x) = ${gT}`) }),
      [T`Use the form $g(x) = a\,f(x - h) + k$.`, T`A shift right by $c$ replaces $x$ with $x - c$; a shift left uses $x + c$.`, "Reflections and stretches multiply the whole function by a."],
      [T`$a = ${fmt(a)}$, $h = ${h}$, $k = ${k}$.`, T`$g(x) = ${gT}$`], { pk, a, h, k }, { prompt: "g(x) =", keypad: "expr" });
  },
};

G["a.fnEvenOdd"] = {
  lesson: T`A function is **even** if $f(-x) = f(x)$ for every $x$: its graph is symmetric about the $y$-axis (like $x^{2}$ or $|x|$).

It is **odd** if $f(-x) = -f(x)$: its graph has rotational symmetry about the origin (like $x^{3}$ or $x$).

Test by substituting $-x$ and simplifying. For polynomials there is a shortcut: only even powers (a constant counts as $x^{0}$) means even; only odd powers means odd; a mix means neither.`,
  gen(r, level) {
    const kind = r.pick(["even", "odd", "neither"]);
    const maxP = lv(level, 3, 4, 5, 6, 7);
    const evens = [0, 2, 4, 6].filter((p) => p <= maxP), odds = [1, 3, 5, 7].filter((p) => p <= maxP);
    let powers;
    if (kind === "even") powers = [r.pick(evens.filter((p) => p > 0)), ...r.sample(evens, r.int(1, 2))];
    else if (kind === "odd") powers = r.sample(odds, Math.min(odds.length, r.int(1, 3)));
    else powers = [r.pick(evens), r.pick(odds)].concat(r.chance(0.5) ? [r.pick(evens.concat(odds))] : []);
    powers = Array.from(new Set(powers)).sort((x, y) => y - x);
    const terms = powers.map((p) => [r.nz(-7, 7), p]);
    const fT = terms.map(([c, p], i) => (i === 0 ? lead(c, varPow("x", p)) || String(c) : sgnTerm(c, varPow("x", p)))).join("");
    const lab = { even: "Even", odd: "Odd", neither: "Neither even nor odd" };
    return mk(T`Is $f(x) = ${fT}$ even, odd, or neither?`, null,
      [T`Work out $f(-x)$.`, "Compare it with f(x) and with −f(x)."],
      [T`Powers of $x$: ${powers.join(", ")}.`, kind === "even" ? T`All powers are even, so $f(-x) = f(x)$.` : kind === "odd" ? T`All powers are odd, so $f(-x) = -f(x)$.` : "There is a mix of even and odd powers, so neither rule holds.", `${lab[kind]}.`],
      { terms }, MC(r, lab[kind], [lab.even, lab.odd, lab.neither, "Both even and odd"]));
  },
};

/* ------------------------------------------- exponentials & logarithms */

const logT = (b, x) => (b === 10 ? `\\log ${x}` : `\\log_{${b}} ${x}`);

G["a.logConvert"] = {
  lesson: T`A **logarithm** answers the question "what power?". $\log_{b} x = y$ means exactly the same as $b^{y} = x$.

Read it as: "the log base $b$ of $x$ is the exponent you put on $b$ to get $x$". So $\log_{2} 32 = 5$ because $2^{5} = 32$.

The base of the log is the base of the power, and the log itself **is** the exponent. $\log x$ (no base) means base 10 and $\ln x$ means base $e$.`,
  gen(r, level) {
    const b = r.pick(lv(level, [2, 3], [2, 3, 4, 5, 10], [2, 3, 5, 6, 7], [4, 8, 9, 25], [6, 7, 8, 9, 11, 12]));
    let e = r.int(lv(level, 2, 1, 2, -3, -4), lv(level, 4, 4, 4, 3, 4));
    if (e === 0 || e === 1) e = 2;
    const val = fPow(frac(b), e);
    const vT = fTex(val);
    const toLog = r.chance(0.5);
    const expForm = `${b}^{${e}} = ${vT}`;
    const logForm = `${logT(b, vT)} = ${e}`;
    const vB = val.d === 1 ? vT : `\\left(${vT}\\right)`;
    const wrongs = toLog
      ? [M(`${logT(b, String(e))} = ${vT}`), M(`\\log_{${e}} ${vT} = ${b}`), M(`\\log_{${vT}} ${b} = ${e}`), M(`${logT(b, vT)} = ${-e}`)]
      : [M(`${e}^{${b}} = ${vT}`), M(`${vB}^{${e}} = ${b}`), M(`${b}^{${vT}} = ${e}`), M(`${b}^{${-e}} = ${vT}`)];
    const correct = M(toLog ? logForm : expForm);
    return mk(toLog ? T`Which logarithmic equation is equivalent to $${expForm}$?` : T`Which exponential equation is equivalent to $${logForm}$?`, null,
      [T`$\log_{b} x = y$ is the same as $b^{y} = x$.`, "The base stays the base; the logarithm is the exponent."],
      [T`Base ${b}, exponent ${e}, result $${vT}$.`, T`So $${expForm}$ is the same statement as $${logForm}$.`], { b, e, toLog }, MC(r, correct, wrongs));
  },
};

G["a.logEval"] = {
  lesson: T`To evaluate $\log_{b} x$ without a calculator, write $x$ as a power of $b$. Then the logarithm is that exponent.

$\log_{3} 81 = 4$ because $81 = 3^{4}$.  $\log_{2}\frac{1}{8} = -3$ because $\frac{1}{8} = 2^{-3}$.  $\log_{8} 4 = \frac{2}{3}$ because $4 = 8^{\frac{2}{3}}$ (both are powers of 2).

Two values worth remembering: $\log_{b} 1 = 0$ and $\log_{b} b = 1$.`,
  gen(r, level) {
    const t = r.pick(lv(level, [2, 3], [2, 3, 4, 5, 10], [2, 3], [2, 3], [2, 3, 5]));
    const p = level <= 2 ? 1 : r.int(2, 3);
    let q = lv(level, r.int(0, 4), -r.int(1, 4), 1, r.int(2, 5), r.nz(-5, 5));
    if (t === 10 || t === 5) q = Math.sign(q) * Math.min(Math.abs(q), 3);
    if (level >= 4 && q % p === 0) q += 1;
    const b = t ** p;
    const x = fPow(frac(t), q);
    const ans = frac(q, p);
    const xT = fTex(x);
    return mk(T`Evaluate $\log_{${b}} ${xT}$.`, F(ans),
      [T`Write both ${b} and $${xT}$ as powers of ${t}.`, T`If $${b} = ${t}^{${p}}$ and $${xT} = ${t}^{${q}}$, the answer is $\frac{${q}}{${p}}$.`],
      [T`$${xT} = ${t}^{${q}}$${p > 1 ? T` and $${b} = ${t}^{${p}}$` : ""}.`, T`$\log_{${b}} ${xT} = ${fTex(ans)}$ because $${b}^{${fTex(ans)}} = ${xT}$.`],
      { b, x: fStr(x) });
  },
};

G["a.logProps"] = {
  lesson: T`The **properties of logarithms** mirror the exponent rules:

- **Product:** $\log_{b}(MN) = \log_{b} M + \log_{b} N$
- **Quotient:** $\log_{b}\dfrac{M}{N} = \log_{b} M - \log_{b} N$
- **Power:** $\log_{b}(M^{k}) = k\log_{b} M$

**Expanding** uses them left to right; **condensing** uses them right to left to write a single logarithm. Be careful: $\log(M + N)$ cannot be split.`,
  gen(r, level, params = {}) {
    const mode = params.mode || "expand";
    const b = r.pick([2, 3, 5, 10]);
    const m = r.int(lv(level, 1, 2, 2, 2, 3), lv(level, 3, 4, 5, 5, 6)), n = r.int(1, lv(level, 1, 3, 4, 5, 5)), k = level >= 3 ? r.int(1, 4) : 0;
    const lg = (arg) => (b === 10 ? `\\log ${arg}` : `\\log_{${b}} ${arg}`);
    const lgS = (arg) => `log(${b},${arg})`;
    const term = (c, v) => `${c === 1 ? "" : c}${lg(v)}`;
    const termS = (c, v) => `${c}*${lgS(v)}`;
    const pw = (v, e) => (e === 1 ? v : `${v}^{${e}}`);
    const single = k ? `\\dfrac{${pw("x", m)}${pw("y", n)}}{${pw("z", k)}}` : `${pw("x", m)}${pw("y", n)}`;
    const singleS = k ? `(x^${m}*y^${n})/(z^${k})` : `x^${m}*y^${n}`;
    const exp = (c1, s2, c2, s3, c3) => ({
      tex: M(`${term(c1, "x")} ${s2} ${term(c2, "y")}${k ? ` ${s3} ${term(c3, "z")}` : ""}`),
      str: `${termS(c1, "x")}${s2}${termS(c2, "y")}${k ? `${s3}${termS(c3, "z")}` : ""}`,
    });
    const opts = [];
    let correct;
    if (mode === "expand") {
      correct = exp(m, "+", n, "-", k);
      opts.push(exp(m, "-", n, "+", k), exp(m, "+", n, "+", k), exp(n, "+", m, "-", k));
      if (m === n) opts.push(exp(m, "-", n, "-", k));
      opts.push({ tex: M(`${m * n}${lg("x")}\\cdot ${lg("y")}${k ? ` - ${term(k, "z")}` : ""}`), str: `${m * n}*${lgS("x")}*${lgS("y")}${k ? `-${termS(k, "z")}` : ""}` });
    } else {
      correct = { tex: M(lg(single)), str: lgS(singleS) };
      const alt = (t1, s1) => ({ tex: M(lg(t1)), str: lgS(s1) });
      opts.push(k ? alt(`\\dfrac{${pw("x", m)}${pw("z", k)}}{${pw("y", n)}}`, `(x^${m}*z^${k})/(y^${n})`) : alt(`\\dfrac{${pw("x", m)}}{${pw("y", n)}}`, `x^${m}/y^${n}`));
      opts.push(alt(`(${m}x + ${n}y${k ? ` - ${k}z` : ""})`, `${m}*x+${n}*y${k ? `-${k}*z` : ""}`));
      opts.push(alt(`(${m + n}xy${k ? `z^{${k}}` : ""})`, `${m + n}*x*y${k ? `*z^${k}` : ""}`));
      opts.push(k ? alt(`${pw("x", m)}${pw("y", n)}${pw("z", k)}`, `x^${m}*y^${n}*z^${k}`) : alt(`(${pw("x", m)}${pw("y", n)})^{2}`, `(x^${m}*y^${n})^2`));
    }
    // drop any distractor that happens to be numerically identical to the correct option
    const expanded = `${term(m, "x")} + ${term(n, "y")}${k ? ` - ${term(k, "z")}` : ""}`;
    const mc = MC(r, correct.tex, opts.filter((o) => o.str !== correct.str).map((o) => o.tex));
    const strOf = {}; for (const o of [correct, ...opts]) if (!(o.tex in strOf)) strOf[o.tex] = o.str;
    return mk(mode === "expand" ? T`Expand completely: $${lg(single)}$` : T`Write as a single logarithm: $${expanded}$`, null,
      [mode === "expand" ? "Split products into sums and quotients into differences." : "Coefficients become exponents (power rule).", mode === "expand" ? "Bring each exponent down in front as a coefficient." : "Sums become products; differences become quotients."],
      mode === "expand" ? [T`Product and quotient rules: $${lg(pw("x", m))} + ${lg(pw("y", n))}${k ? ` - ${lg(pw("z", k))}` : ""}$.`, T`Power rule: $${expanded}$.`]
        : [T`Power rule: $${lg(pw("x", m))} + ${lg(pw("y", n))}${k ? ` - ${lg(pw("z", k))}` : ""}$.`, T`Product and quotient rules: $${lg(single)}$.`],
      { mode, b, m, n, k, orig: mode === "expand" ? lgS(singleS) : exp(m, "+", n, "-", k).str, optStr: mc.choices.map((c) => strOf[c]) }, mc);
  },
};

G["a.expSolve"] = {
  lesson: T`To solve an **exponential equation** (the variable is in the exponent):

- If both sides can be written as powers of the **same base**, set the exponents equal: $2^{x+1} = 8 = 2^{3}$ gives $x + 1 = 3$.
- Otherwise, **take logarithms** of both sides and use the power rule: $3^{x} = 20 \Rightarrow x\ln 3 = \ln 20 \Rightarrow x = \dfrac{\ln 20}{\ln 3} \approx 2.727$.

Isolate the power first if it is multiplied by a number or has something added to it.`,
  gen(r, level) {
    const t = r.pick([2, 3, 5]);
    if (level === 1) {
      const x = r.int(1, t === 5 ? 4 : 6);
      return mk(T`Solve: $${t}^{x} = ${t ** x}$`, N(x), [T`Write ${t ** x} as a power of ${t}.`, "Set the exponents equal."], [T`$${t ** x} = ${t}^{${x}}$, so $x = ${x}$.`], { lhs: `${t}^x`, rhs: `${t ** x}` }, { prompt: "x =" });
    }
    if (level === 2) {
      const a = r.int(1, 3), c = r.int(-4, 4), e = r.int(-1, t === 5 ? 3 : 4), xF = frac(e - c, a);
      const rT = e < 0 ? `\\frac{1}{${t ** -e}}` : String(t ** e);
      return mk(T`Solve: $${t}^{${linTex(a, c)}} = ${rT}$`, F(xF), [T`Write $${rT}$ as a power of ${t}.`, "Set the exponents equal and solve."],
        [T`$${rT} = ${t}^{${e}}$.`, T`$${linTex(a, c)} = ${e}$, so $x = ${fTex(xF)}$.`], { lhs: `${t}^(${L(a, c)})`, rhs: e < 0 ? `1/${t ** -e}` : `${t ** e}` }, { prompt: "x =" });
    }
    if (level === 3) {
      const p = r.int(2, 3), q = r.nz(-4, 5), base = t ** p, xF = frac(q, p);
      const rT = q < 0 ? `\\frac{1}{${t ** -q}}` : String(t ** q);
      return mk(T`Solve: $${base}^{x} = ${rT}$`, F(xF), [T`Write both sides as powers of ${t}.`, T`$${base} = ${t}^{${p}}$, so the left side is $${t}^{${p}x}$.`],
        [T`$${t}^{${p}x} = ${t}^{${q}}$`, T`$${p}x = ${q}$, so $x = ${fTex(xF)}$.`], { lhs: `${base}^x`, rhs: q < 0 ? `1/${t ** -q}` : `${t ** q}` }, { prompt: "x =" });
    }
    const b = r.pick([2, 3, 5, 7, 1.5]);
    let v = 10;
    for (let i = 0; i < 50; i++) { v = r.int(3, 200); const lg = Math.log(v) / Math.log(b); if (Math.abs(lg - Math.round(lg)) > 1e-6) break; }
    let A = 1, B = 0;
    if (level === 5) { A = r.int(2, 6); B = r.int(-20, 20); }
    const rhs = A * v + B;
    const xr = roundTo(Math.log(v) / Math.log(b), 3);
    return mk(T`Solve: $${A === 1 ? "" : A + "\\cdot "}${fmt(b)}^{x}${sgnTerm(B)} = ${rhs}$. Round to three decimal places.`, N(xr, { tol: 0.0011 }),
      [A !== 1 || B ? T`Isolate the power: $${fmt(b)}^{x} = ${v}$.` : T`Take the natural log of both sides.`, T`Use the power rule: $x\ln ${fmt(b)} = \ln ${v}$.`],
      [...(A !== 1 || B ? [T`Isolate: $${fmt(b)}^{x} = ${v}$.`] : []), T`$x = \dfrac{\ln ${v}}{\ln ${fmt(b)}} \approx ${fmt(xr)}$`], { lhs: `${A}*${b}^x+(${B})`, rhs: `${rhs}` }, { prompt: "x ≈" });
  },
};

G["a.logSolve"] = {
  lesson: T`To solve a **logarithmic equation**:

- If it reads $\log_{b}(\text{expression}) = k$, rewrite in exponential form: $\text{expression} = b^{k}$.
- If several logs appear, first **condense** them into one logarithm with the log properties.

Logarithms are only defined for **positive** arguments, so check every answer: any value that makes an argument zero or negative is extraneous.`,
  gen(r, level) {
    const b = r.pick(lv(level, [2, 3, 10], [2, 3, 5], [2, 3, 4], [2, 3, 10], [2, 4, 5, 6]));
    const lg = (arg) => (b === 10 ? `\\log ${arg}` : `\\log_{${b}} ${arg}`);
    if (level <= 3) {
      const k = r.int(level === 3 ? 0 : 1, b === 10 ? 2 : 3);
      const pk = b ** k;
      const a = level === 1 ? 1 : r.int(1, 5);
      const x = r.int(level === 1 ? 1 : -6, 12);
      const c = level === 1 ? 0 : pk - a * x;
      const xx = level === 1 ? pk : x;
      const k2 = level === 3 ? r.int(2, 3) : 1, m = level === 3 ? r.nz(-5, 5) : 0;
      const arg = level === 1 ? "x" : `(${linTex(a, c)})`;
      const lhsT = `${k2 === 1 ? "" : k2}${lg(arg)}${sgnTerm(m)}`;
      return mk(T`Solve: $${lhsT} = ${k2 * k + m}$`, S([N(xx)]),
        [level === 3 ? "First isolate the logarithm." : "Rewrite in exponential form.", T`$\log_{b} u = k$ means $u = b^{k}$.`],
        [...(level === 3 ? [T`Isolate: $${lg(arg)} = ${k}$.`] : []), T`Exponential form: $${level === 1 ? "x" : linTex(a, c)} = ${b}^{${k}} = ${pk}$.`, T`$x = ${xx}$, and the argument is positive ✓.`],
        { lhs: `${k2}*log(${b},${level === 1 ? "x" : L(a, c)})+(${m})`, rhs: `${k2 * k + m}`, form: "A" });
    }
    const s = r.int(1, lv(level, 1, 1, 1, 8, 12)), m = r.int(1, 9);
    const n = s * (s + m);
    const kk = Math.round(Math.log(n) / Math.log(b));
    const useK = b ** kk === n;
    const rhsT = useK ? String(kk) : lg(n);
    return mk(T`Solve: $${lg("x")} + ${lg(`(x + ${m})`)} = ${rhsT}$`, S([N(s)]),
      ["Condense the left side into a single logarithm (product rule).", "Set the arguments equal (or rewrite in exponential form) and solve the quadratic.", "Reject any solution that makes an argument non-positive."],
      [T`$${lg(`(x(x + ${m}))`)} = ${rhsT}$, so $x^{2} + ${m}x = ${n}$.`, T`$x^{2} + ${m}x - ${n} = 0$ gives $(x - ${s})(x + ${s + m}) = 0$.`, T`$x = -${s + m}$ makes $${lg("x")}$ meaningless (log of a negative) — extraneous. So $x = ${s}$.`],
      { lhs: `log(${b},x)+log(${b},x+${m})`, rhs: `log(${b},${n})`, form: "B", m, n });
  },
};

G["a.interest"] = {
  lesson: T`**Compound interest** adds interest to the balance several times a year, and later interest is earned on earlier interest:

$A = P\left(1 + \dfrac{r}{n}\right)^{nt}$, where $P$ is the principal, $r$ the annual rate as a decimal, $n$ the number of compounding periods per year and $t$ the number of years.

When interest is compounded **continuously**, use $A = Pe^{rt}$, where $e \approx 2.71828$. Round money to the nearest cent at the very end, not during the calculation.`,
  gen(r, level, params = {}) {
    const cont = !!params.cont;
    const P = r.int(lv(level, 5, 5, 10, 10, 20), lv(level, 20, 50, 80, 100, 150)) * 100;
    const rate = r.pick(lv(level, [2, 3, 4, 5], [2.5, 3, 4.5, 6], [1.8, 3.25, 4.75, 5.5], [2.15, 3.6, 4.2, 6.8], [1.25, 2.95, 3.85, 7.4]));
    const t = r.int(lv(level, 2, 3, 4, 5, 8), lv(level, 5, 8, 12, 20, 30));
    const nOpt = [[1, "annually"], [2, "semiannually"], [4, "quarterly"], [12, "monthly"], [365, "daily"]];
    const [n, nName] = cont ? [0, "continuously"] : r.pick(nOpt.slice(0, lv(level, 2, 3, 4, 5, 5)));
    const A = cont ? P * Math.exp((rate / 100) * t) : P * (1 + rate / 100 / n) ** (n * t);
    const Ar = roundTo(A, 2);
    const fT = cont ? T`A = ${P}e^{${fmt(rate / 100)}\cdot ${t}}` : T`A = ${P}\left(1 + \frac{${fmt(rate / 100)}}{${n}}\right)^{${n}\cdot ${t}}`;
    return mk(`${money(P)} is invested at ${rate}% annual interest compounded ${nName}. How much is in the account after ${t} years? Round to the nearest cent.`,
      N(Ar, { tol: 0.0051 }),
      [cont ? T`Use $A = Pe^{rt}$.` : T`Use $A = P\left(1 + \frac{r}{n}\right)^{nt}$ with $n = ${n}$.`, T`Write the rate as a decimal: $r = ${fmt(rate / 100)}$.`, "Do the whole calculation before rounding."],
      [T`$${fT}$`, T`$A \approx ${fmt(Ar)}$, so about ${money(Ar)}.`], { P, rate, t, n, cont }, { unit: "dollars" });
  },
};

/* ---------------------------------------------------- series and sums */

G["a.seriesArith"] = {
  lesson: T`A **series** is the sum of the terms of a sequence. For an arithmetic sequence the sum of the first $n$ terms is $S_{n} = \dfrac{n}{2}(a_{1} + a_{n})$, or equivalently $S_{n} = \dfrac{n}{2}\big(2a_{1} + (n - 1)d\big)$.

The idea: pair the first and last terms, the second and second-to-last, and so on — every pair has the same total.`,
  gen(r, level) {
    const a1 = r.int(-lv(level, 0, 10, 20, 30, 50), lv(level, 10, 20, 30, 40, 60));
    const d = level === 1 ? r.int(1, 5) : r.nz(-lv(level, 5, 6, 8, 10, 12), lv(level, 5, 6, 8, 10, 12));
    const n = r.int(lv(level, 5, 10, 15, 20, 30), lv(level, 10, 20, 30, 50, 80));
    const an = a1 + (n - 1) * d, Sn = (n * (a1 + an)) / 2;
    return mk(T`Find the sum of the first ${n} terms of the arithmetic series $${a1} + ${paren(a1 + d)} + ${paren(a1 + 2 * d)} + \cdots$`, N(Sn),
      [T`Find $d$ and the ${ordinal(n)} term $a_{${n}} = a_{1} + (n - 1)d$.`, T`Then $S_{n} = \frac{n}{2}(a_{1} + a_{n})$.`],
      [T`$d = ${d}$, $a_{${n}} = ${a1} + ${n - 1}\cdot ${paren(d)} = ${an}$.`, T`$S_{${n}} = \frac{${n}}{2}(${a1} + ${paren(an)}) = ${Sn}$.`], { a1, d, n }, {});
  },
};

G["a.seriesGeom"] = {
  lesson: T`The sum of the first $n$ terms of a geometric sequence with first term $a_{1}$ and ratio $r \ne 1$ is $S_{n} = a_{1}\cdot\dfrac{1 - r^{n}}{1 - r}$.

For a handful of terms you can also just add them, but the formula is far quicker for long sums.`,
  gen(r, level) {
    const rr = r.pick(lv(level, [2, 3], [2, 3, -2], [2, 3, -2, -3, 4], [-2, 3, 4, 5, -3], [-2, -3, 3, 5]));
    let a1 = r.nz(-lv(level, 1, 5, 6, 8, 9), lv(level, 5, 5, 6, 8, 9));
    if (level === 1) a1 = Math.abs(a1);
    const n = r.int(lv(level, 4, 5, 5, 6, 6), lv(level, 5, 6, 7, 8, 9));
    const Sn = (a1 * (1 - rr ** n)) / (1 - rr);
    return mk(T`Find the sum of the first ${n} terms of the geometric series $${a1} + ${paren(a1 * rr)} + ${paren(a1 * rr * rr)} + \cdots$`, N(Sn),
      ["Find the common ratio r.", T`Use $S_{n} = a_{1}\cdot\frac{1 - r^{n}}{1 - r}$.`],
      [T`$a_{1} = ${a1}$, $r = ${rr}$, $n = ${n}$.`, T`$S_{${n}} = ${a1}\cdot\dfrac{1 - ${paren(rr)}^{${n}}}{1 - ${paren(rr)}} = ${Sn}$.`], { a1, r: rr, n }, {});
  },
};

G["a.sigma"] = {
  lesson: T`**Sigma notation** is shorthand for a sum. $\sum_{k=1}^{n} f(k)$ means: substitute $k = 1, 2, \ldots, n$ into $f(k)$ and add the results.

For example $\sum_{k=1}^{4} (2k + 1) = 3 + 5 + 7 + 9 = 24$.

If the expression is linear in $k$ the terms form an arithmetic series; if it is like $c\cdot r^{k}$ they form a geometric series — so the series formulas apply.`,
  gen(r, level) {
    let tex, data;
    const lo = level >= 4 ? r.int(0, 2) : 1;
    const hi = lo + r.int(lv(level, 3, 5, 8, 4, 5), lv(level, 5, 8, 15, 6, 8));
    const terms = [];
    if (level <= 3 || r.chance(0.3)) {
      const a = r.nz(-6, 6), b = r.int(-9, 9);
      tex = `\\sum_{k=${lo}}^{${hi}} (${linTex(a, b, "k")})`;
      for (let k = lo; k <= hi; k++) terms.push(a * k + b);
      data = { type: "lin", a, b, lo, hi };
    } else {
      const c = r.nz(-4, 4), rr = r.pick([2, 3, -2]);
      tex = `\\sum_{k=${lo}}^{${hi}} ${c === 1 ? "" : c === -1 ? "-" : `${c}\\cdot `}${paren(rr)}^{k}`;
      for (let k = lo; k <= hi; k++) terms.push(c * rr ** k);
      data = { type: "geo", c, r: rr, lo, hi };
    }
    const sum = terms.reduce((s, v) => s + v, 0);
    return mk(T`Evaluate: $${tex}$`, N(sum),
      [T`Substitute $k = ${lo}, ${lo + 1}, \ldots, ${hi}$.`, data.type === "lin" ? "The terms form an arithmetic series." : "The terms form a geometric series."],
      [T`Terms: $${terms.length <= 8 ? terms.join(", ") : `${terms.slice(0, 3).join(", ")}, \\ldots, ${terms[terms.length - 1]}`}$ (${terms.length} terms).`, T`Sum: $${sum}$.`], data, {});
  },
};

G["a.seriesInf"] = {
  lesson: T`An **infinite geometric series** $a_{1} + a_{1}r + a_{1}r^{2} + \cdots$ adds up to a finite number only when $|r| < 1$, because the terms then shrink towards zero. Its sum is $S = \dfrac{a_{1}}{1 - r}$.

If $|r| \ge 1$ the terms do not shrink and the series has no finite sum (it diverges).`,
  gen(r, level) {
    const d = r.int(2, lv(level, 2, 3, 4, 5, 6));
    let n = r.nz(-(d - 1), d - 1);
    if (level <= 2) n = Math.abs(n);
    if (gcd(n, d) !== 1) n = n > 0 ? 1 : -1;
    const rr = frac(n, d);
    let a1 = r.nz(-lv(level, 1, 10, 12, 20, 30), lv(level, 12, 10, 12, 20, 30)) * d * d;
    if (level === 1) a1 = Math.abs(a1);
    const S1 = fDiv(frac(a1), fSub(frac(1), rr));
    const t2 = fMul(frac(a1), rr), t3 = fMul(t2, rr);
    return mk(T`Find the sum of the infinite geometric series $${a1} + ${t2.n < 0 ? `(${fTex(t2)})` : fTex(t2)} + ${t3.n < 0 ? `(${fTex(t3)})` : fTex(t3)} + \cdots$`, F(S1),
      ["Find the ratio by dividing the second term by the first.", T`Check $|r| < 1$, then use $S = \frac{a_{1}}{1 - r}$.`],
      [T`$r = ${fTex(rr)}$, and $|r| < 1$.`, T`$S = \dfrac{${a1}}{1 - ${rr.n < 0 ? `(${fTex(rr)})` : fTex(rr)}} = ${fTex(S1)}$.`], { a1, r: fStr(rr) }, {});
  },
};

/* ------------------------------------------------------------ matrices */

const matTex = (A) => `\\mat{${A.map((row) => row.join(",")).join(";")}}`;
const MX = (rows) => ({ kind: "matrix", rows, display: M(matTex(rows)) });
const matMul = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
const randMat = (r, m, n, R) => Array.from({ length: m }, () => Array.from({ length: n }, () => r.int(-R, R)));

G["a.matArith"] = {
  lesson: T`A **matrix** is a rectangular array of numbers. Matrices of the **same size** are added or subtracted entry by entry.

**Scalar multiplication** multiplies every entry by the number: $3\mat{1,-2;0,4} = \mat{3,-6;0,12}$.

For an expression like $2A - B$, scale first, then subtract matching entries.`,
  gen(r, level) {
    const m = lv(level, 2, 2, 2, 3, 3), n = lv(level, 2, 2, 3, 2, 3);
    const R = lv(level, 9, 9, 9, 10, 12);
    const A = randMat(r, m, n, R), B = randMat(r, m, n, R);
    const ka = level <= 1 ? 1 : r.pick(lv(level, [1], [1, 2, 3], [2, 3, -1], [2, -2, 3], [-3, 2, 4]));
    const kb = level === 1 ? r.pick([1, -1]) : r.pick([1, -1, 2, -2, 3]);
    const res = A.map((row, i) => row.map((v, j) => ka * v + kb * B[i][j]));
    const exprT = `${ka === 1 ? "" : ka === -1 ? "-" : ka}A ${kb < 0 ? "-" : "+"} ${Math.abs(kb) === 1 ? "" : Math.abs(kb)}B`;
    return mk(T`Let $A = ${matTex(A)}$ and $B = ${matTex(B)}$. Find $${exprT}$.`, MX(res),
      ["Multiply every entry of each matrix by its scalar.", "Then combine the entries in matching positions."],
      [T`Top-left entry: $${ka}\cdot ${paren(A[0][0])} + ${paren(kb)}\cdot ${paren(B[0][0])} = ${res[0][0]}$, and likewise for each entry.`, T`$${exprT} = ${matTex(res)}$`], { A, B, ka, kb }, {});
  },
};

G["a.matMul"] = {
  lesson: T`To **multiply matrices** $AB$, the number of columns of $A$ must equal the number of rows of $B$. The entry in row $i$, column $j$ of the product is the **dot product** of row $i$ of $A$ with column $j$ of $B$: multiply matching entries and add.

$\mat{1,2;3,4}\mat{5;6} = \mat{17;39}$, because $1\cdot 5 + 2\cdot 6 = 17$ and $3\cdot 5 + 4\cdot 6 = 39$.

Matrix multiplication is **not** commutative: $AB$ and $BA$ are usually different.`,
  gen(r, level) {
    const R = lv(level, 4, 5, 6, 6, 7);
    let A, B;
    if (level === 1) { A = randMat(r, 2, 2, R); B = randMat(r, 2, 1, R); }
    else if (level <= 3) { A = randMat(r, 2, 2, R); B = randMat(r, 2, 2, R); }
    else if (level === 4) { A = randMat(r, 2, 3, R); B = randMat(r, 3, 2, R); }
    else { A = randMat(r, 3, 3, 5); B = randMat(r, 3, 2, 6); }
    const P = matMul(A, B);
    const e11 = A[0].map((v, k) => `${paren(v)}\\cdot ${paren(B[k][0])}`).join(" + ");
    return mk(T`Find the product $AB$ for $A = ${matTex(A)}$ and $B = ${matTex(B)}$.`, MX(P),
      ["Each entry is (row of A) · (column of B).", T`Row 1, column 1: $${e11}$.`],
      [T`Row 1, column 1: $${e11} = ${P[0][0]}$; the other entries the same way.`, T`$AB = ${matTex(P)}$`], { A, B }, {});
  },
};

const det2 = (A) => A[0][0] * A[1][1] - A[0][1] * A[1][0];
const det3 = (A) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);

G["a.matDet"] = {
  lesson: T`The **determinant** of a $2\times 2$ matrix is $\vmat{a,b;c,d} = ad - bc$.

For a $3\times 3$ matrix, expand along the first row, alternating signs $+, -, +$: each first-row entry multiplies the $2\times 2$ determinant left over when its row and column are crossed out.

A matrix has an inverse exactly when its determinant is not zero.`,
  gen(r, level, params = {}) {
    const size = params.size || 2;
    if (size === 2) {
      const A = randMat(r, 2, 2, lv(level, 5, 7, 9, 10, 12));
      if (level === 1) A.forEach((row) => row.forEach((v, j) => { row[j] = Math.abs(v); }));
      const d = det2(A);
      return mk(T`Find the determinant: $\vmat{${A.map((row) => row.join(",")).join(";")}}$`, N(d),
        [T`Use $ad - bc$.`, T`$a = ${A[0][0]}$, $b = ${A[0][1]}$, $c = ${A[1][0]}$, $d = ${A[1][1]}$.`],
        [T`$${paren(A[0][0])}\cdot ${paren(A[1][1])} - ${paren(A[0][1])}\cdot ${paren(A[1][0])} = ${A[0][0] * A[1][1]} - ${paren(A[0][1] * A[1][0])} = ${d}$`], { A }, {});
    }
    const A = randMat(r, 3, 3, lv(level, 3, 4, 5, 6, 7));
    if (level === 1) A.forEach((row) => row.forEach((v, j) => { row[j] = Math.abs(v); }));
    const d = det3(A);
    const m1 = A[1][1] * A[2][2] - A[1][2] * A[2][1], m2 = A[1][0] * A[2][2] - A[1][2] * A[2][0], m3 = A[1][0] * A[2][1] - A[1][1] * A[2][0];
    return mk(T`Find the determinant: $\vmat{${A.map((row) => row.join(",")).join(";")}}$`, N(d),
      ["Expand along the first row with signs +, −, +.", "Each first-row entry multiplies the 2×2 determinant left when you cross out its row and column."],
      [T`$${paren(A[0][0])}(${m1}) - ${paren(A[0][1])}(${m2}) + ${paren(A[0][2])}(${m3})$`, T`$= ${A[0][0] * m1} - ${paren(A[0][1] * m2)} + ${paren(A[0][2] * m3)} = ${d}$`], { A }, {});
  },
};

G["a.matInv"] = {
  lesson: T`The inverse of $A = \mat{a,b;c,d}$ (when $ad - bc \ne 0$) is $A^{-1} = \dfrac{1}{ad - bc}\mat{d,-b;-c,a}$.

Swap the main-diagonal entries, change the signs of the other two, and divide every entry by the determinant. Check: $AA^{-1} = I = \mat{1,0;0,1}$.`,
  gen(r, level) {
    // determinant ±1 (built from elementary matrices) so the inverse has whole-number entries
    const R = lv(level, 2, 3, 4, 5, 6);
    let A = [[2, 1], [1, 1]];
    for (let t = 0; t < 100; t++) {
      const p = r.int(-R, R), q = r.int(-R, R);
      let B = matMul([[1, p], [0, 1]], [[1, 0], [q, 1]]);
      if (r.chance(0.5)) B = matMul(B, [[1, r.int(-2, 2)], [0, 1]]);
      if (level >= 3 && r.chance(0.5)) B = matMul(B, [[0, 1], [1, 0]]);
      if (B.flat().filter((v) => v !== 0).length >= 3 && Math.max(...B.flat().map(Math.abs)) <= R * 4) { A = B; break; }
    }
    const d = det2(A);
    const adj = [[A[1][1], -A[0][1]], [-A[1][0], A[0][0]]].map((row) => row.map((v) => v + 0));
    const inv = adj.map((row) => row.map((v) => v / d + 0));
    return mk(T`Find the inverse of $A = ${matTex(A)}$.`, MX(inv),
      [T`Compute the determinant $ad - bc$.`, T`Swap $a$ and $d$, negate $b$ and $c$, then divide by the determinant.`],
      [T`$\det A = ${A[0][0]}\cdot ${paren(A[1][1])} - ${paren(A[0][1])}\cdot ${paren(A[1][0])} = ${d}$.`, T`$A^{-1} = \dfrac{1}{${d}}${matTex(adj)} = ${matTex(inv)}$.`],
      { A }, {});
  },
};

G["a.matSystem"] = {
  lesson: T`A system like $ax + by = e$, $cx + dy = f$ can be written as a matrix equation $AX = B$ with $A = \mat{a,b;c,d}$, $X = \mat{x;y}$ and $B = \mat{e;f}$.

If $\det A \ne 0$, multiply both sides by $A^{-1}$: $X = A^{-1}B$. In practice you can also use **Cramer's rule**: $x = \dfrac{\vmat{e,b;f,d}}{\det A}$ and $y = \dfrac{\vmat{a,e;c,f}}{\det A}$.`,
  gen(r, level) {
    const R = lv(level, 4, 5, 6, 8, 9);
    let A = [[2, 1], [1, 3]];
    for (let t = 0; t < 100; t++) { const C = randMat(r, 2, 2, R); if (det2(C) !== 0 && !C.flat().includes(0)) { A = C; break; } }
    const s = r.int(-8, 8), t = r.int(-8, 8);
    const B = [A[0][0] * s + A[0][1] * t, A[1][0] * s + A[1][1] * t];
    const D = det2(A), Dx = B[0] * A[1][1] - A[0][1] * B[1], Dy = A[0][0] * B[1] - B[0] * A[1][0];
    return mk(T`Solve using matrices: $${matTex(A)}\mat{x;y} = ${matTex([[B[0]], [B[1]]])}$`, TU(N(s), N(t)),
      [T`Compute $\det A$.`, "Use X = A⁻¹B, or Cramer's rule."],
      [T`$\det A = ${D}$.`, T`$x = \dfrac{${Dx}}{${D}} = ${s}$, $y = \dfrac{${Dy}}{${D}} = ${t}$.`, T`Solution: $(${s}, ${t})$.`], { A, B }, {});
  },
};

/* ----------------------------------------------------------- circles */

const circStr = (h, k, r2) => `(x-(${h}))^2+(y-(${k}))^2=${r2}`;
const circTex = (h, k, r2) => `${h ? `(${linTex(1, -h)})^{2}` : "x^{2}"} + ${k ? `(${linTex(1, -k, "y")})^{2}` : "y^{2}"} = ${r2}`;
const circAns = (h, k, r2) => ({ kind: "eq", value: circStr(h, k, r2), vars: ["x", "y"], display: M(circTex(h, k, r2)) });

G["a.circleEq"] = {
  lesson: T`A **circle** is every point at distance $r$ from its centre $(h, k)$. By the distance formula its equation is $(x - h)^{2} + (y - k)^{2} = r^{2}$.

Watch the signs: $(x + 3)^{2}$ means $h = -3$. If the equation is expanded, like $x^{2} + y^{2} - 6x + 4y - 12 = 0$, **complete the square** in $x$ and in $y$ to get back to centre-radius form: $(x - 3)^{2} + (y + 2)^{2} = 25$.`,
  gen(r, level, params = {}) {
    const mode = params.mode || "write";
    const R = lv(level, 5, 7, 8, 9, 10);
    const h = r.int(-R, R), k = r.int(-R, R);
    const rad = r.int(1, lv(level, 6, 8, 9, 10, 12));
    if (mode === "write") {
      if (level >= 4) {
        const [dx, dy] = r.pick([[3, 4], [4, 3], [5, 12], [6, 8], [1, 2], [2, 3], [1, 1], [0, 5]]).map((v) => v * r.sign());
        const px = h + dx, py = k + dy, r2 = dx * dx + dy * dy;
        return mk(T`Write the equation of the circle with centre $(${h}, ${k})$ that passes through $(${px}, ${py})$.`, circAns(h, k, r2),
          [T`$r^{2}$ is the squared distance from the centre to the point.`, T`$r^{2} = (${px} - ${paren(h)})^{2} + (${py} - ${paren(k)})^{2}$.`],
          [T`$r^{2} = ${dx * dx} + ${dy * dy} = ${r2}$.`, T`$${circTex(h, k, r2)}$`], { mode, h, k, r2 });
      }
      return mk(T`Write the equation of the circle with centre $(${h}, ${k})$ and radius ${rad}.`, circAns(h, k, rad * rad),
        [T`Use $(x - h)^{2} + (y - k)^{2} = r^{2}$.`, "Square the radius, and watch the signs inside the brackets."],
        [T`$h = ${h}$, $k = ${k}$, $r^{2} = ${rad * rad}$.`, T`$${circTex(h, k, rad * rad)}$`], { mode, h, k, r2: rad * rad });
    }
    const D = -2 * h, Ee = -2 * k, Fc = h * h + k * k - rad * rad;
    const genT = `x^{2} + y^{2}${sgnTerm(D, "x")}${sgnTerm(Ee, "y")}${sgnTerm(Fc)} = 0`;
    const steps = [T`Group and complete the square: $(x^{2}${sgnTerm(D, "x")} + ${h * h}) + (y^{2}${sgnTerm(Ee, "y")} + ${k * k}) = ${-Fc} + ${h * h} + ${k * k}$.`, T`$${circTex(h, k, rad * rad)}$`];
    if (mode === "center") {
      steps.push(T`Centre: $(${h}, ${k})$.`);
      return mk(T`Find the centre of the circle $${genT}$.`, TU(N(h), N(k)), ["Complete the square for the x-terms and for the y-terms.", T`The centre is $(h, k)$ from $(x - h)^{2} + (y - k)^{2} = r^{2}$.`], steps, { mode, D, E: Ee, F: Fc });
    }
    steps.push(T`Radius: $\sqrt{${rad * rad}} = ${rad}$.`);
    return mk(T`Find the radius of the circle $${genT}$.`, N(rad), ["Complete the square for x and for y.", T`The right-hand side is $r^{2}$.`], steps, { mode, D, E: Ee, F: Fc }, { prompt: "r =" });
  },
};

/* ----------------------------------------------- piecewise & absolute */

G["a.piecewise"] = {
  lesson: T`A **piecewise function** uses different rules on different parts of its domain. To evaluate it, first decide **which piece** the input belongs to by checking the conditions, then use only that rule.

Pay attention to the boundary: if one piece says $x < 2$ and the next says $x \ge 2$, the input $2$ belongs to the second piece.`,
  gen(r, level) {
    const nP = level >= 4 ? 3 : 2;
    const cuts = r.sample([-4, -3, -2, -1, 0, 1, 2, 3, 4], nP - 1).sort((a, b) => a - b);
    const pieces = [];
    for (let i = 0; i < nP; i++) {
      const co = level >= 3 && r.chance(0.4) ? [r.nz(-2, 2), r.int(-4, 4), r.int(-5, 5)] : [r.nz(-5, 5), r.int(-9, 9)];
      pieces.push({ co, lo: i === 0 ? null : cuts[i - 1], hi: i === nP - 1 ? null : cuts[i] });
    }
    const k = level >= 2 && r.chance(0.5) ? r.pick(cuts) : r.int(-7, 7);
    const pi = pieces.findIndex((p) => (p.lo === null || k >= p.lo) && (p.hi === null || k < p.hi));
    const val = pEval(pieces[pi].co, k);
    const cond = (p) => (p.lo === null ? `x < ${p.hi}` : p.hi === null ? `x \\ge ${p.lo}` : `${p.lo} \\le x < ${p.hi}`);
    const rows = pieces.map((p) => T`$${PT(p.co)}$ if $${cond(p)}$`).join("\n");
    return mk(T`Let $f(x)$ be defined by:\n${rows}\nFind $f(${k})$.`, N(val),
      [T`Which condition does $x = ${k}$ satisfy?`, "Use only that piece's rule."],
      [T`$x = ${k}$ satisfies $${cond(pieces[pi])}$.`, T`$f(${k}) = ${val}$`], { pieces, k }, { prompt: T`f(${k}) =` });
  },
};

G["a.absFn"] = {
  lesson: T`The graph of $y = a|x - h| + k$ is a V shape with its **vertex** (corner) at $(h, k)$. It opens up if $a > 0$ and down if $a < 0$, and $|a|$ controls how steep the sides are.

If the inside is $|bx - c|$, the vertex's $x$-coordinate is $\frac{c}{b}$, the value that makes the inside zero.`,
  gen(r, level) {
    const a = level === 1 ? 1 : r.nz(-4, 4);
    const k = r.int(-9, 9);
    let bq = 1, h;
    if (level >= 3) { bq = r.int(2, 4); h = frac(r.int(-12, 12), level >= 4 ? r.pick([1, bq]) : 1); }
    else h = frac(r.int(-8, 8));
    const c = fMul(h, frac(bq));
    const insideT = bq === 1 ? linTex(1, -fVal(h)) : `${bq}x${c.n === 0 ? "" : c.n > 0 ? ` - ${fTex(c)}` : ` + ${fTex(fAbs(c))}`}`;
    return mk(T`Find the vertex of the graph of $y = ${cf(a)}|${insideT}|${sgnTerm(k)}$.`, TU(F(h), N(k)),
      ["The vertex is where the expression inside the absolute value is 0.", "The y-coordinate is the value of y there."],
      [T`Set $${insideT} = 0$: $x = ${fTex(h)}$.`, T`Then $y = ${k}$. Vertex: $${pt(h, k)}$.`], { a, b: bq, c: fStr(c), k }, {});
  },
};

/* ------------------------------------------- binomial theorem & counting */

G["a.binomCoef"] = {
  lesson: T`The **Binomial Theorem** expands $(a + b)^{n}$ without multiplying repeatedly: the term containing $a^{n-k}b^{k}$ has coefficient $\binom{n}{k} = \dfrac{n!}{k!(n-k)!}$.

These numbers are the entries of Pascal's triangle. To find one particular term, pick the right $k$, and remember to raise **the whole** coefficient (sign included) to its power: in $(2x - 3)^{5}$ the $x^{2}$ term is $\binom{5}{3}(2x)^{2}(-3)^{3}$.`,
  gen(r, level) {
    const n = r.int(lv(level, 3, 4, 5, 6, 7), lv(level, 5, 6, 7, 8, 10));
    const a = level <= 1 ? 1 : r.pick(lv(level, [1], [1, 2], [2, 3, -1], [2, -2, 3], [-2, 3, -3]));
    const b = level <= 2 ? r.int(1, 3) : r.nz(-4, 4);
    const p = r.int(1, n - 1);
    const coef = nCr(n, p) * a ** p * b ** (n - p);
    const aT = a === 1 ? "x" : a === -1 ? "-x" : `${a}x`;
    return mk(T`Find the coefficient of $x^{${p}}$ in the expansion of $(${aT} ${b < 0 ? "-" : "+"} ${Math.abs(b)})^{${n}}$.`, N(coef),
      [T`The term with $x^{${p}}$ is $\binom{${n}}{${p}}(${aT})^{${p}}(${b})^{${n - p}}$.`, T`$\binom{${n}}{${p}} = ${nCr(n, p)}$.`],
      [T`$\binom{${n}}{${p}}\cdot ${paren(a)}^{${p}}\cdot ${paren(b)}^{${n - p}} = ${nCr(n, p)}\cdot ${paren(a ** p)}\cdot ${paren(b ** (n - p))} = ${coef}$`], { n, a, b, p }, {});
  },
};

G["a.probComb"] = {
  lesson: T`When every selection is equally likely, $P(\text{event}) = \dfrac{\text{number of favourable selections}}{\text{total number of selections}}$.

When order does not matter, count selections with **combinations**: $\binom{n}{k} = \dfrac{n!}{k!(n-k)!}$ ways to choose $k$ items from $n$.

For "exactly $j$ of one kind", multiply the ways to choose from each group: $\binom{m}{j}\binom{n-m}{k-j}$.`,
  gen(r, level) {
    const n = r.int(lv(level, 6, 8, 10, 12, 15), lv(level, 8, 10, 14, 18, 24));
    const m = r.int(3, n - 2);
    const k = r.int(2, Math.min(lv(level, 2, 3, 3, 4, 5), m));
    const exact = level >= 3;
    const j = exact ? r.int(Math.max(1, k - (n - m)), Math.min(k - 1, m)) : k;
    const fav = nCr(m, j) * nCr(n - m, k - j), tot = nCr(n, k);
    const ctx = r.pick([["red marbles", "blue marbles", "marbles", "a red marble"], ["girls", "boys", "students", "a girl"], ["defective bulbs", "working bulbs", "bulbs", "a defective bulb"]]);
    const q = exact
      ? `A box has ${m} ${ctx[0]} and ${n - m} ${ctx[1]}. If ${k} ${ctx[2]} are chosen at random, what is the probability that exactly ${j} of them ${j === 1 ? `is ${ctx[3]}` : `are ${ctx[0]}`}? Give a fraction in simplest form.`
      : `A box has ${m} ${ctx[0]} and ${n - m} ${ctx[1]}. If ${k} ${ctx[2]} are chosen at random, what is the probability that all of them are ${ctx[0]}? Give a fraction in simplest form.`;
    return mk(q, F(frac(fav, tot)),
      [T`Total selections: $\binom{${n}}{${k}}$.`, exact ? T`Favourable: $\binom{${m}}{${j}}\binom{${n - m}}{${k - j}}$.` : T`Favourable: $\binom{${m}}{${k}}$.`],
      [T`Total: $\binom{${n}}{${k}} = ${tot}$.`, exact ? T`Favourable: $\binom{${m}}{${j}}\cdot\binom{${n - m}}{${k - j}} = ${nCr(m, j)}\cdot ${nCr(n - m, k - j)} = ${fav}$.` : T`Favourable: $\binom{${m}}{${k}} = ${fav}$.`, T`$P = \dfrac{${fav}}{${tot}} = ${fTex(frac(fav, tot))}$`],
      { n, m, k, j }, {});
  },
};

/* ================================================================ export */

export const GENERATORS = G;

const sk = (id, name, grade, subject, topic, std, gen, params, keywords) => ({ id, name, grade, subject, topic, std, gen, ...(params ? { params } : {}), ...(keywords ? { keywords } : {}) });
const A1 = (id, name, topic, std, gen, params, kw, subject = "algebra") => sk("a1-" + id, name, "9", subject, topic, std, gen, params, kw);
const A2 = (id, name, topic, std, gen, params, kw, subject = "algebra") => sk("a2-" + id, name, "11", subject, topic, std, gen, params, kw);

export const SKILLS = [
  // ---------------- Algebra 1
  A1("solve-two-step", "Solve two-step equations", "Linear equations", "HSA.REI.B.3", "a.linEq", { type: "two" }, ["solve for x"]),
  A1("solve-multi-step", "Solve multi-step equations", "Linear equations", "HSA.REI.B.3", "a.linEq", { type: "multi" }, ["distribute"]),
  A1("solve-vars-both", "Variables on both sides", "Linear equations", "HSA.REI.B.3", "a.linEq", { type: "both" }),
  A1("solve-fractions", "Equations with fractions", "Linear equations", "HSA.REI.B.3", "a.linEq", { type: "frac" }),
  A1("literal-equations", "Rearrange formulas", "Linear equations", "HSA.CED.A.4", "a.literal", null, ["literal equation", "solve for a variable"]),
  A1("ineq-solve", "Solve linear inequalities", "Inequalities", "HSA.REI.B.3", "a.ineq", { type: "two" }),
  A1("ineq-multistep", "Inequalities with variables on both sides", "Inequalities", "HSA.REI.B.3", "a.ineq", { type: "both" }),
  A1("ineq-compound-and", "Compound inequalities (and)", "Inequalities", "HSA.REI.B.3", "a.compound", { kind: "and" }),
  A1("ineq-compound-or", "Compound inequalities (or)", "Inequalities", "HSA.REI.B.3", "a.compound", { kind: "or" }),
  A1("abs-equations", "Absolute value equations", "Absolute value", "HSA.REI.B.3", "a.absEq"),
  A1("abs-ineq-less", "Absolute value inequalities (less than)", "Absolute value", "HSA.REI.B.3", "a.compound", { kind: "absLess" }),
  A1("abs-ineq-greater", "Absolute value inequalities (greater than)", "Absolute value", "HSA.REI.B.3", "a.compound", { kind: "absGreater" }),
  A1("slope-two-points", "Slope from two points", "Linear functions", "HSF.IF.B.6", "a.slope2"),
  A1("slope-standard-form", "Slope from standard form", "Linear functions", "HSA.CED.A.2", "a.lineStd", { what: "slope" }),
  A1("intercepts", "x- and y-intercepts", "Linear functions", "HSF.IF.C.7.A", "a.lineStd", { what: "intercept" }),
  A1("line-two-points", "Equation of a line through two points", "Linear functions", "HSA.CED.A.2", "a.line2pts"),
  A1("line-from-graph", "Equation of a line from its graph", "Linear functions", "HSF.LE.A.2", "a.line2pts", { graph: true }),
  A1("line-point-slope", "Point-slope form", "Linear functions", "HSA.CED.A.2", "a.linePS"),
  A1("line-parallel", "Parallel lines", "Linear functions", "HSG.GPE.B.5", "a.lineParPerp", { rel: "parallel" }),
  A1("line-perpendicular", "Perpendicular lines", "Linear functions", "HSG.GPE.B.5", "a.lineParPerp", { rel: "perpendicular" }),
  A1("function-evaluate", "Evaluate functions", "Functions", "HSF.IF.A.2", "a.fnEval", null, ["f(x)", "function notation"]),
  A1("is-function", "Is the relation a function?", "Functions", "HSF.IF.A.1", "a.isFn"),
  A1("domain-range", "Domain and range of a relation", "Functions", "HSF.IF.A.1", "a.domRange"),
  A1("system-substitution", "Systems: substitution", "Systems of equations", "HSA.REI.C.6", "a.sysSub"),
  A1("system-elimination", "Systems: elimination", "Systems of equations", "HSA.REI.C.5", "a.sysElim"),
  A1("system-word", "Systems word problems", "Systems of equations", "HSA.CED.A.3", "a.sysWord"),
  A1("system-count", "Number of solutions of a system", "Systems of equations", "HSA.REI.C.6", "a.sysCount"),
  A1("system-inequalities", "Solutions of systems of inequalities", "Systems of equations", "HSA.REI.D.12", "a.sysIneqPt"),
  A1("exponent-rules", "Exponent rules", "Exponents", "HSN.RN.A.2", "a.expRules", null, ["laws of exponents"]),
  A1("zero-negative-exponents", "Zero and negative exponents", "Exponents", "8.EE.A.1", "a.zeroNeg"),
  A1("rational-exponents", "Rational exponents", "Exponents", "HSN.RN.A.1", "a.ratExp"),
  A1("poly-classify", "Classify polynomials", "Polynomials", "HSA.SSE.A.1", "a.polyClassify"),
  A1("poly-add-subtract", "Add and subtract polynomials", "Polynomials", "HSA.APR.A.1", "a.polyAddSub"),
  A1("poly-multiply", "Multiply polynomials", "Polynomials", "HSA.APR.A.1", "a.polyMul", null, ["FOIL"]),
  A1("poly-special-products", "Special products", "Polynomials", "HSA.APR.A.1", "a.polySpecial"),
  A1("poly-divide-monomial", "Divide a polynomial by a monomial", "Polynomials", "HSA.APR.A.1", "a.polyDivMono"),
  A1("factor-gcf", "Factor out the GCF", "Factoring", "HSA.SSE.A.2", "a.factGCF"),
  A1("factor-trinomial", "Factor x² + bx + c", "Factoring", "HSA.SSE.A.2", "a.factTri1"),
  A1("factor-trinomial-a", "Factor ax² + bx + c", "Factoring", "HSA.SSE.A.2", "a.factTriA"),
  A1("factor-difference-squares", "Difference of squares", "Factoring", "HSA.SSE.A.2", "a.factDOS"),
  A1("factor-perfect-square", "Perfect square trinomials", "Factoring", "HSA.SSE.A.2", "a.factPST"),
  A1("factor-grouping", "Factor by grouping", "Factoring", "HSA.SSE.A.2", "a.factGroup"),
  A1("quad-solve-factoring", "Solve quadratics by factoring", "Quadratics", "HSA.REI.B.4.B", "a.quadFactor"),
  A1("quad-square-roots", "Solve quadratics with square roots", "Quadratics", "HSA.REI.B.4.B", "a.quadSqrt"),
  A1("quad-complete-square", "Complete the square", "Quadratics", "HSA.REI.B.4.A", "a.quadComplete"),
  A1("quad-formula", "The quadratic formula", "Quadratics", "HSA.REI.B.4.B", "a.quadFormula"),
  A1("quad-discriminant", "The discriminant", "Quadratics", "HSA.REI.B.4.B", "a.quadDisc"),
  A1("quad-vertex", "Vertex of a parabola", "Quadratics", "HSF.IF.C.8.A", "a.quadVertex", { what: "vertex" }),
  A1("quad-axis", "Axis of symmetry", "Quadratics", "HSF.IF.C.8.A", "a.quadVertex", { what: "axis" }),
  A1("quad-zeros", "Zeros of a quadratic function", "Quadratics", "HSA.APR.B.3", "a.quadZeros"),
  A1("radical-simplify", "Simplify radicals", "Radicals", "HSN.RN.A.2", "a.radSimplify"),
  A1("radical-operations", "Add and multiply radicals", "Radicals", "HSN.RN.A.2", "a.radOps"),
  A1("radical-rationalize", "Rationalise the denominator", "Radicals", "HSN.RN.A.2", "a.radRational"),
  A1("exponential-models", "Exponential growth and decay", "Exponential functions", "HSF.LE.A.2", "a.expoModel"),
  A1("exponential-identify", "Growth or decay?", "Exponential functions", "HSF.IF.C.8.B", "a.expoIdentify"),
  A1("seq-arithmetic", "Arithmetic sequences", "Sequences", "HSF.BF.A.2", "a.seqArith"),
  A1("seq-geometric", "Geometric sequences", "Sequences", "HSF.BF.A.2", "a.seqGeom"),
  A1("seq-explicit", "Explicit formulas for sequences", "Sequences", "HSF.BF.A.2", "a.seqFormula"),
  A1("seq-recursive", "Recursive sequences", "Sequences", "HSF.IF.A.3", "a.seqRecursive"),
  A1("data-correlation", "Correlation in scatter plots", "Two-variable data", "HSS.ID.C.8", "a.correlation", null, null, "data"),
  A1("data-line-of-fit", "Predict with a line of fit", "Two-variable data", "HSS.ID.B.6.A", "a.lineFit", null, null, "data"),
  // ---------------- Algebra 2
  A2("complex-add-subtract", "Add and subtract complex numbers", "Complex numbers", "HSN.CN.A.2", "a.cxArith", { op: "addsub" }),
  A2("complex-multiply", "Multiply complex numbers", "Complex numbers", "HSN.CN.A.2", "a.cxArith", { op: "mult" }),
  A2("complex-divide", "Divide complex numbers", "Complex numbers", "HSN.CN.A.3", "a.cxArith", { op: "div" }),
  A2("powers-of-i", "Powers of i", "Complex numbers", "HSN.CN.A.1", "a.cxPow"),
  A2("complex-quadratics", "Quadratics with complex roots", "Complex numbers", "HSN.CN.C.7", "a.cxQuad"),
  A2("poly-synthetic-division", "Synthetic division", "Polynomial functions", "HSA.APR.D.6", "a.polyDiv", { method: "synth" }),
  A2("poly-long-division", "Polynomial long division", "Polynomial functions", "HSA.APR.D.6", "a.polyDiv", { method: "long" }),
  A2("remainder-theorem", "Remainder theorem", "Polynomial functions", "HSA.APR.B.2", "a.remThm"),
  A2("factor-theorem", "Factor theorem", "Polynomial functions", "HSA.APR.B.2", "a.factorThm"),
  A2("poly-all-zeros", "Find all zeros of a cubic", "Polynomial functions", "HSA.APR.B.3", "a.polyZeros"),
  A2("poly-end-behavior", "End behaviour", "Polynomial functions", "HSF.IF.C.7.C", "a.endBehavior"),
  A2("poly-multiplicity", "Multiplicity of zeros", "Polynomial functions", "HSA.APR.B.3", "a.multiplicity"),
  A2("poly-from-zeros", "Write a polynomial from its zeros", "Polynomial functions", "HSA.APR.B.3", "a.fromZeros"),
  A2("binomial-theorem", "Binomial theorem coefficients", "Polynomial functions", "HSA.APR.C.5", "a.binomCoef"),
  A2("rational-simplify", "Simplify rational expressions", "Rational expressions", "HSA.APR.D.6", "a.ratSimplify"),
  A2("rational-excluded", "Excluded values", "Rational expressions", "HSA.APR.D.6", "a.ratExcluded"),
  A2("rational-multiply-divide", "Multiply and divide rational expressions", "Rational expressions", "HSA.APR.D.7", "a.ratMulDiv"),
  A2("rational-add-subtract", "Add and subtract rational expressions", "Rational expressions", "HSA.APR.D.7", "a.ratAddSub"),
  A2("rational-equations", "Solve rational equations", "Rational expressions", "HSA.REI.A.2", "a.ratSolve"),
  A2("radical-equations", "Solve radical equations", "Radicals and exponents", "HSA.REI.A.2", "a.radEq"),
  A2("rational-exponent-equations", "Equations with rational exponents", "Radicals and exponents", "HSN.RN.A.2", "a.ratExpEq"),
  A2("function-composition", "Composition of functions", "Functions", "HSF.BF.A.1.C", "a.fnCompose"),
  A2("inverse-functions", "Inverse functions", "Functions", "HSF.BF.B.4.A", "a.fnInverse"),
  A2("function-transformations", "Transformations of functions", "Functions", "HSF.BF.B.3", "a.fnTransform"),
  A2("even-odd-functions", "Even and odd functions", "Functions", "HSF.BF.B.3", "a.fnEvenOdd"),
  A2("piecewise-evaluate", "Evaluate piecewise functions", "Functions", "HSF.IF.C.7.B", "a.piecewise"),
  A2("absolute-value-vertex", "Vertex of an absolute value graph", "Functions", "HSF.IF.C.7.B", "a.absFn"),
  A2("log-exponential-form", "Logarithmic and exponential form", "Exponentials and logarithms", "HSF.LE.A.4", "a.logConvert"),
  A2("log-evaluate", "Evaluate logarithms", "Exponentials and logarithms", "HSF.LE.A.4", "a.logEval"),
  A2("log-expand", "Expand logarithms", "Exponentials and logarithms", "HSF.LE.A.4", "a.logProps", { mode: "expand" }),
  A2("log-condense", "Condense logarithms", "Exponentials and logarithms", "HSF.LE.A.4", "a.logProps", { mode: "condense" }),
  A2("exponential-equations", "Solve exponential equations", "Exponentials and logarithms", "HSF.LE.A.4", "a.expSolve"),
  A2("log-equations", "Solve logarithmic equations", "Exponentials and logarithms", "HSF.LE.A.4", "a.logSolve"),
  A2("compound-interest", "Compound interest", "Exponentials and logarithms", "HSF.LE.A.2", "a.interest", { cont: false }, ["finance"]),
  A2("continuous-interest", "Continuous compounding and e", "Exponentials and logarithms", "HSF.LE.A.2", "a.interest", { cont: true }, ["finance", "e"]),
  A2("series-arithmetic", "Arithmetic series", "Sequences and series", "HSA.SSE.B.4", "a.seriesArith"),
  A2("series-geometric", "Geometric series", "Sequences and series", "HSA.SSE.B.4", "a.seriesGeom"),
  A2("sigma-notation", "Sigma notation", "Sequences and series", "HSA.SSE.B.4", "a.sigma"),
  A2("series-infinite", "Infinite geometric series", "Sequences and series", "HSA.SSE.B.4", "a.seriesInf"),
  A2("matrix-add-scalar", "Matrix addition and scalar multiples", "Matrices", "HSN.VM.C.8", "a.matArith"),
  A2("matrix-multiply", "Multiply matrices", "Matrices", "HSN.VM.C.8", "a.matMul"),
  A2("matrix-det-2x2", "Determinant of a 2×2 matrix", "Matrices", "HSN.VM.C.10", "a.matDet", { size: 2 }),
  A2("matrix-det-3x3", "Determinant of a 3×3 matrix", "Matrices", "HSN.VM.C.10", "a.matDet", { size: 3 }),
  A2("matrix-inverse", "Inverse of a 2×2 matrix", "Matrices", "HSN.VM.C.10", "a.matInv"),
  A2("matrix-systems", "Solve systems with matrices", "Matrices", "HSA.REI.C.9", "a.matSystem"),
  A2("circle-equation", "Write the equation of a circle", "Conic sections", "HSG.GPE.A.1", "a.circleEq", { mode: "write" }),
  A2("circle-center", "Centre of a circle from its equation", "Conic sections", "HSG.GPE.A.1", "a.circleEq", { mode: "center" }),
  A2("circle-radius", "Radius of a circle from its equation", "Conic sections", "HSG.GPE.A.1", "a.circleEq", { mode: "radius" }),
  A2("probability-combinations", "Probability with combinations", "Probability", "HSS.CP.B.9", "a.probComb", null, null, "data"),
];
