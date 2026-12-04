// FreeArithmetic — Geometry (grade "10") generators.
// Pure ES module, no DOM. See engine/contract.js for the module/problem format.
// problem.data always carries the raw measurements so tests can recompute answers.
import { gcd, frac, fAdd, fSub, fMul, fDiv, fTex, fStr, fVal, fmt, roundTo, linTex, sgnTerm, lead, paren } from "../engine/num.js";

/* ============================================================== helpers */

const T = String.raw;
const M = (s) => `$${s}$`;
const lv = (level, ...o) => o[Math.min(Math.max(level | 0, 1), o.length) - 1];
const N = (value, extra = {}) => ({ kind: "num", value, ...extra });
const F = (f) => { f = frac(f); return f.d === 1 ? N(f.n) : { kind: "frac", n: f.n, d: f.d }; };
const X = (value, display) => ({ kind: "expr", value, vars: [], exact: true, noVars: true, ...(display ? { display } : {}) });
const TU = (...items) => ({ kind: "tuple", items });
const fS = (f) => { f = frac(f); return f.d === 1 ? `(${f.n})` : `(${f.n}/${f.d})`; };
const mk = (q, a, hints, steps, data, extra = {}) => ({ q, a, hints, steps, data, ...extra });
const deg = (v) => `${v}^{\\circ}`;
const pt = (x, y) => `(${fTex(frac(x))}, ${fTex(frac(y))})`;
const angExpr = (a, b) => (a === 0 ? String(b) : linTex(a, b));

function MC(r, correct, wrongs) {
  const opts = [correct];
  for (const w of wrongs) if (w != null && w !== "" && !opts.includes(w) && opts.length < 5) opts.push(w);
  r.shuffle(opts);
  return { choices: opts, a: { kind: "choice", index: opts.indexOf(correct) } };
}

function simpRad(n) { let k = 1, m = n; for (let f = 2; f * f <= m; f++) while (m % (f * f) === 0) { m /= f * f; k *= f; } return [k, m]; }
const radTex = (k, m) => (m === 1 ? String(k) : `${k === 1 ? "" : k}\\sqrt{${m}}`);
// exact k*sqrt(m) answer (number when m == 1)
const radAns = (k, m) => (m === 1 ? N(k) : X(`${k}*sqrt(${m})`, M(radTex(k, m))));
const sqrtAns = (n) => { const [k, m] = simpRad(n); return { ans: radAns(k, m), tex: radTex(k, m), k, m }; };
// exact multiple of pi
const piTex = (f) => { f = frac(f); const n = Math.abs(f.n), sg = f.n < 0 ? "-" : ""; return f.d === 1 ? `${sg}${n === 1 ? "" : n}\\pi` : `${sg}\\frac{${n}}{${f.d}}\\pi`; };
const piAns = (f) => X(`${fS(f)}*pi`, M(piTex(f)));

/* ================================================================ GEOMETRY */

const G = {};

/* ------------------------------------------------- angle relationships */

G["g.angPair"] = {
  lesson: T`When two lines cross they make two pairs of **vertical angles** (opposite each other). Vertical angles are always **equal**.

Two angles side by side on a straight line form a **linear pair**; they add up to $180^{\circ}$ (they are *supplementary*). Two angles that together make a right angle are **complementary**; they add up to $90^{\circ}$.

To find an unknown, write an equation from the relationship — "equal", "sum to 180" or "sum to 90" — solve for $x$, then substitute back to get the angle.`,
  gen(r, level, params = {}) {
    const kind = params.kind || "vertical";
    const total = kind === "comp" ? 90 : 180;
    let x, a, b, c, d, th1, th2;
    for (let t = 0; t < 400; t++) {
      x = r.int(2, lv(level, 12, 15, 20, 25, 30));
      th1 = kind === "comp" ? r.int(15, 75) : r.int(25, 155);
      th2 = kind === "vertical" ? th1 : total - th1;
      a = r.int(1, lv(level, 3, 4, 6, 9, 12));
      c = r.int(1, lv(level, 2, 3, 6, 9, 12));
      if (kind === "vertical" && a === c) continue;
      b = th1 - a * x; d = th2 - c * x;
      if (level <= 2 && t < 399 && (Math.abs(b) > (kind === "linear" ? 70 : lv(level, 30, 50)) || Math.abs(d) > (kind === "linear" ? 70 : lv(level, 30, 50)))) continue;
      break;
    }
    const askAngle = level >= 3 && r.chance(0.5);
    const rel = kind === "vertical" ? "are vertical angles" : kind === "linear" ? "form a linear pair" : "are complementary";
    const e1 = angExpr(a, b), e2 = angExpr(c, d);
    const eqT = kind === "vertical" ? `${e1} = ${e2}` : `(${e1}) + (${e2}) = ${total}`;
    const q = T`$\angle 1$ and $\angle 2$ ${rel}. $m\angle 1 = (${e1})^{\circ}$ and $m\angle 2 = (${e2})^{\circ}$. ${askAngle ? T`Find $m\angle 1$ in degrees.` : T`Find $x$.`}`;
    const steps = [kind === "vertical" ? "Vertical angles are equal: " + M(eqT) + "." : `The angles add to ${total}°: ${M(eqT)}.`,
      T`Solve: $x = ${x}$.`];
    if (askAngle) steps.push(T`$m\angle 1 = ${a}(${x})${sgnTerm(b)} = ${th1}^{\circ}$.`);
    return mk(q, N(askAngle ? th1 : x),
      [kind === "vertical" ? "Vertical angles have equal measures." : `The two angles add up to ${total}°.`, "Write an equation and solve for x.", askAngle ? "Substitute x back into the expression for angle 1." : ""].filter(Boolean),
      steps, { kind, a, b, c, d, askAngle }, {
        prompt: askAngle ? T`m\angle 1 =` : "x =", unit: askAngle ? "°" : undefined,
        visual: kind === "comp" ? undefined : { type: "lines", kind: kind === "vertical" ? "vertical" : "linear-pair", angles: { a: `(${e1})°`, b: `(${e2})°` } },
      });
  },
};

const PAIRS = {
  corr: { name: "corresponding angles", eq: true },
  altInt: { name: "alternate interior angles", eq: true },
  altExt: { name: "alternate exterior angles", eq: true },
  ssInt: { name: "same-side interior angles", eq: false },
};

G["g.angParallel"] = {
  lesson: T`When a **transversal** crosses two **parallel** lines, it makes eight angles, and many of them are related:

- **Corresponding** angles (same position at each crossing) are equal.
- **Alternate interior** angles (between the parallel lines, on opposite sides of the transversal) are equal.
- **Alternate exterior** angles (outside the parallel lines, on opposite sides) are equal.
- **Same-side interior** angles (between the lines, same side of the transversal) are supplementary: they add to $180^{\circ}$.

Set up "equal" or "sum to 180" accordingly, then solve.`,
  gen(r, level) {
    const key = r.pick(level === 1 ? ["corr", "altInt"] : ["corr", "altInt", "altExt", "ssInt"]);
    const P = PAIRS[key];
    let x, a, b, c, d, th1, th2;
    for (let t = 0; t < 400; t++) {
      x = r.int(3, lv(level, 12, 15, 20, 25, 30));
      th1 = r.int(30, 150); th2 = P.eq ? th1 : 180 - th1;
      a = r.int(1, lv(level, 4, 5, 6, 7, 9)); c = r.int(1, lv(level, 2, 3, 5, 6, 8));
      if (P.eq && a === c) continue;
      b = th1 - a * x; d = th2 - c * x;
      if (level <= 2 && t < 399 && (Math.abs(b) > lv(level, 30, 50) || Math.abs(d) > lv(level, 30, 50))) continue;
      break;
    }
    const askAngle = level >= 3 && r.chance(0.5);
    const e1 = angExpr(a, b), e2 = angExpr(c, d);
    return mk(T`Two parallel lines are cut by a transversal. A pair of **${P.name}** measure $(${e1})^{\circ}$ and $(${e2})^{\circ}$. ${askAngle ? "Find the measure of the first angle." : T`Find $x$.`}`,
      N(askAngle ? th1 : x),
      [P.eq ? `${P.name[0].toUpperCase() + P.name.slice(1)} are equal when the lines are parallel.` : "Same-side interior angles add up to 180°.", "Write the equation and solve for x."],
      [P.eq ? T`$${e1} = ${e2}$` : T`$(${e1}) + (${e2}) = 180$`, T`$x = ${x}$`, ...(askAngle ? [T`First angle: $${a}(${x})${sgnTerm(b)} = ${th1}^{\circ}$.`] : [])],
      { key, eq: P.eq, a, b, c, d, askAngle },
      { prompt: askAngle ? "angle =" : "x =", unit: askAngle ? "°" : undefined, visual: { type: "lines", kind: "parallel-transversal", angles: { a: `(${e1})°`, b: `(${e2})°` } } });
  },
};

const PAIR_DESC = [
  { key: "corr", side: "the same side", where: "one lies between the parallel lines and the other lies outside them", name: "Corresponding angles", eq: true },
  { key: "altInt", side: "opposite sides", where: "both lie between the parallel lines", name: "Alternate interior angles", eq: true },
  { key: "altExt", side: "opposite sides", where: "both lie outside the parallel lines", name: "Alternate exterior angles", eq: true },
  { key: "ssInt", side: "the same side", where: "both lie between the parallel lines", name: "Same-side interior angles", eq: false },
  { key: "ssExt", side: "the same side", where: "both lie outside the parallel lines", name: "Same-side exterior angles", eq: false },
];

G["g.angPairName"] = {
  lesson: T`Angle pairs formed by a transversal are named by *where* they sit:

- **Interior** means between the two lines; **exterior** means outside them.
- **Alternate** means on opposite sides of the transversal; **same-side** means on the same side.
- **Corresponding** angles sit in the same position at each crossing: same side of the transversal, one inside and one outside.

When the two lines are parallel, corresponding, alternate interior and alternate exterior angles are **congruent**, while same-side interior (and same-side exterior) angles are **supplementary**.`,
  gen(r, level) {
    const P = r.pick(level <= 2 ? PAIR_DESC.slice(0, 4) : PAIR_DESC);
    const askRel = level >= 3 && r.chance(0.5);
    const q = `Two parallel lines are cut by a transversal. Angle P is at one crossing and angle Q is at the other. They are on ${P.side} of the transversal, and ${P.where}. ${askRel ? "How are their measures related?" : "What kind of angle pair are they?"}`;
    const steps = [`${P.side === "the same side" ? "Same side" : "Opposite sides"} of the transversal; ${P.where.replace("both lie", "both")}.`, `So they are ${P.name.toLowerCase()}${P.eq ? ", which are congruent when the lines are parallel" : ", which are supplementary when the lines are parallel"}.`];
    const hints = ["Between the lines = interior; outside = exterior.", "Opposite sides of the transversal = alternate."];
    if (level >= 4 && r.chance(0.5)) {
      const mP = r.int(lv(level, 1, 1, 1, 35, 21), lv(level, 1, 1, 1, 145, 159));
      const mQ = P.eq ? mP : 180 - mP;
      return mk(q.replace(/(How are their measures related\?|What kind of angle pair are they\?)$/, T`If $mngle P = ${mP}^{\circ}$, find $mngle Q$.`), N(mQ),
        [...hints, P.eq ? "This pair is congruent." : "This pair is supplementary."],
        [...steps, P.eq ? T`$mngle Q = ${mP}^{\circ}$` : T`$mngle Q = 180 - ${mP} = ${mQ}^{\circ}$`], { key: P.key, askRel: false, mP }, { unit: "°", prompt: T`mngle Q =` });
    }
    if (askRel) {
      const correct = P.eq ? "They are congruent (equal)" : "They are supplementary (add to 180°)";
      return mk(q, null, hints, steps, { key: P.key, askRel }, MC(r, correct, ["They are congruent (equal)", "They are supplementary (add to 180°)", "They are complementary (add to 90°)", "There is no fixed relationship"]));
    }
    return mk(q, null, hints, steps, { key: P.key, askRel }, MC(r, P.name, PAIR_DESC.map((p) => p.name).concat(["Vertical angles"])));
  },
};

G["g.angBisector"] = {
  lesson: T`An **angle bisector** is a ray that splits an angle into two **equal** angles. If $\overrightarrow{BD}$ bisects $\angle ABC$, then $m\angle ABD = m\angle DBC$ and each is half of $m\angle ABC$.

So either set the two halves equal, or set the whole angle equal to twice one half. Solve for $x$ and substitute to find the measures asked for.`,
  gen(r, level) {
    let x, a, b, c, d, half;
    const wholeForm = level >= 4;
    for (let t = 0; t < 100; t++) {
      x = r.int(2, lv(level, 10, 14, 18, 22, 25)); half = r.int(10, 80);
      a = r.int(1, lv(level, 4, 5, 6, 6, 7)); c = r.int(1, lv(level, 3, 5, 6, 9, 12));
      if (!wholeForm && a === c) continue;
      if (wholeForm && c === 2 * a) continue;
      b = half - a * x; d = (wholeForm ? 2 * half : half) - c * x;
      break;
    }
    const ask = level >= 3 ? "whole" : "x";
    const e1 = angExpr(a, b), e2 = angExpr(c, d);
    const q = wholeForm
      ? T`$\overrightarrow{BD}$ bisects $\angle ABC$. If $m\angle ABD = (${e1})^{\circ}$ and $m\angle ABC = (${e2})^{\circ}$, find ${ask === "x" ? "$x$" : T`$m\angle ABC$`}.`
      : T`$\overrightarrow{BD}$ bisects $\angle ABC$. If $m\angle ABD = (${e1})^{\circ}$ and $m\angle DBC = (${e2})^{\circ}$, find ${ask === "x" ? "$x$" : T`$m\angle ABC$`}.`;
    const steps = [wholeForm ? T`The whole angle is twice one half: $2(${e1}) = ${e2}$.` : T`The two halves are equal: $${e1} = ${e2}$.`, T`Solve: $x = ${x}$.`];
    if (ask === "whole") steps.push(T`$m\angle ABD = ${half}^{\circ}$, so $m\angle ABC = ${2 * half}^{\circ}$.`);
    return mk(q, N(ask === "x" ? x : 2 * half), ["A bisector makes two equal angles.", wholeForm ? "The whole angle is twice either half." : "Set the two expressions equal.", ask === "whole" ? "Find x, then double the half-angle." : ""].filter(Boolean),
      steps, { a, b, c, d, wholeForm, ask }, { prompt: ask === "x" ? "x =" : T`m\angle ABC =`, unit: ask === "x" ? undefined : "°" });
  },
};

/* ------------------------------------------------------------ triangles */

G["g.triSum"] = {
  lesson: T`The three interior angles of any triangle add up to $180^{\circ}$.

If you know two angles, subtract their sum from 180 to find the third. If the angles are given as expressions in $x$, add the expressions, set the total equal to 180, solve for $x$, and then substitute to get each angle.`,
  gen(r, level) {
    let terms, x;
    if (level === 1) {
      const A = r.int(20, 100), B = r.int(20, 160 - A - 5);
      terms = [[0, A], [0, B]]; x = 180 - A - B;
      return mk(T`Two angles of a triangle measure $${A}^{\circ}$ and $${B}^{\circ}$. Find the third angle.`, N(x),
        ["The angles of a triangle add to 180°.", T`Subtract: $180 - ${A} - ${B}$.`], [T`$180 - ${A} - ${B} = ${x}$`, T`The third angle is $${x}^{\circ}$.`],
        { terms, ask: "third" }, { unit: "°", visual: { type: "polygon", points: [[0, 0], [6, 0], [2, 3.5]], angles: [`${A}°`, `${B}°`, "?"] } });
    }
    let ths;
    for (let t = 0; t < 200; t++) {
      if (level === 2) {
        const ks = [r.int(1, 4), r.int(1, 5), r.int(2, 7)], s = ks[0] + ks[1] + ks[2];
        if (180 % s) continue;
        x = 180 / s; terms = ks.map((k) => [k, 0]); ths = ks.map((k) => k * x); break;
      }
      x = r.int(3, lv(level, 1, 1, 15, 20, 25));
      ths = [r.int(20, 100)]; ths.push(r.int(20, 160 - ths[0] - 5)); ths.push(180 - ths[0] - ths[1]);
      terms = ths.map((th) => { const a = r.int(1, lv(level, 1, 1, 4, 6, 8)); return [a, th - a * x]; });
      break;
    }
    const ask = level >= 4 ? "largest" : "x";
    const big = Math.max(...ths);
    const exprs = terms.map(([a, b]) => angExpr(a, b));
    const sumA = terms.reduce((s, t) => s + t[0], 0), sumB = terms.reduce((s, t) => s + t[1], 0);
    return mk(T`The angles of a triangle measure $(${exprs[0]})^{\circ}$, $(${exprs[1]})^{\circ}$ and $(${exprs[2]})^{\circ}$. ${ask === "x" ? T`Find $x$.` : "Find the measure of the largest angle."}`, N(ask === "x" ? x : big),
      ["Add the three expressions and set the sum equal to 180.", T`Combine like terms: $${linTex(sumA, sumB)} = 180$.`, ask === "largest" ? "Substitute x into each expression and compare." : ""].filter(Boolean),
      [T`$${linTex(sumA, sumB)} = 180$, so $x = ${x}$.`, T`The angles are $${ths.join("^{\\circ}, ")}^{\circ}$.`, ...(ask === "largest" ? [T`Largest: $${big}^{\circ}$.`] : [])],
      { terms, ask }, { prompt: ask === "x" ? "x =" : "", unit: ask === "x" ? undefined : "°" });
  },
};

G["g.triExt"] = {
  lesson: T`An **exterior angle** of a triangle is formed by extending one side. It forms a linear pair with the interior angle next to it.

The **Exterior Angle Theorem**: an exterior angle equals the **sum of the two remote interior angles** (the two angles not next to it). So if the remote angles are $A$ and $B$, the exterior angle at $C$ is $A + B$.`,
  gen(r, level) {
    let x, A, B, terms;
    for (let t = 0; t < 100; t++) {
      x = r.int(2, lv(level, 1, 12, 15, 20, 25));
      A = r.int(20, 80); B = r.int(20, 150 - A);
      if (level === 1) { terms = [[0, A], [0, B], [1, 0]]; x = A + B; break; }
      const a = r.int(1, lv(level, 1, 2, 4, 5, 6)), c = r.int(0, lv(level, 1, 2, 3, 5, 6)), e = r.int(1, lv(level, 1, 3, 6, 9, 12));
      if (a + c === e) continue;
      terms = [[a, A - a * x], [c, B - c * x], [e, A + B - e * x]];
      break;
    }
    const ex = terms.map(([a, b]) => angExpr(a, b));
    const ask = level >= 4 ? "ext" : "x";
    const q = level === 1
      ? T`In a triangle, the two remote interior angles measure $${A}^{\circ}$ and $${B}^{\circ}$. Find the exterior angle $x$.`
      : T`An exterior angle of a triangle measures $(${ex[2]})^{\circ}$. The two remote interior angles measure $(${ex[0]})^{\circ}$ and $(${ex[1]})^{\circ}$. ${ask === "x" ? T`Find $x$.` : "Find the measure of the exterior angle."}`;
    return mk(q, N(ask === "ext" ? A + B : x),
      ["The exterior angle equals the sum of the two remote interior angles.", level === 1 ? "Add the two angles." : "Write: (first) + (second) = exterior, then solve."],
      level === 1 ? [T`$x = ${A} + ${B} = ${A + B}^{\circ}$`] : [T`$(${ex[0]}) + (${ex[1]}) = ${ex[2]}$`, T`$x = ${x}$`, ...(ask === "ext" ? [T`Exterior angle: $${A} + ${B} = ${A + B}^{\circ}$.`] : [])],
      { terms, ask, A, B }, { visual: { type: "lines", kind: "triangle-ext", angles: { a: `(${ex[0]})°`, b: `(${ex[1]})°`, c: level === 1 ? "x" : `(${ex[2]})°` } } });
  },
};

G["g.triIneq"] = {
  lesson: T`The **Triangle Inequality Theorem**: the sum of any two side lengths of a triangle must be **greater** than the third side.

A quick test: add the two shorter sides. If that sum is greater than the longest side, the three lengths make a triangle. If it is equal or smaller, they do not — the short sides cannot reach.

If two sides are $a$ and $b$, the third side $c$ must satisfy $|a - b| < c < a + b$.`,
  gen(r, level, params = {}) {
    const mode = params.mode || "can";
    if (mode === "can") {
      const ok = r.chance(0.5);
      let s;
      const R = lv(level, 10, 15, 20, 30, 50);
      for (let t = 0; t < 100; t++) {
        const a = r.int(2, R), b = r.int(2, R);
        let c;
        if (ok) c = r.int(Math.abs(a - b) + 1, a + b - 1);
        else c = level >= 3 && r.chance(0.4) ? a + b : a + b + r.int(1, lv(level, 6, 5, 4, 3, 2));
        s = r.shuffle([a, b, c]);
        if (Math.max(...s) > 0) break;
      }
      const yes = "Yes — they can form a triangle", no = "No — they cannot form a triangle";
      const sorted = s.slice().sort((x, y) => x - y);
      return mk(T`Can the lengths ${s.join(", ")} be the side lengths of a triangle?`, null,
        ["Add the two shorter sides.", "Compare that sum with the longest side: it must be strictly greater."],
        [T`Shorter sides: $${sorted[0]} + ${sorted[1]} = ${sorted[0] + sorted[1]}$; longest: ${sorted[2]}.`, sorted[0] + sorted[1] > sorted[2] ? `${sorted[0] + sorted[1]} > ${sorted[2]}, so yes.` : `${sorted[0] + sorted[1]} is not greater than ${sorted[2]}, so no.`],
        { sides: s, mode }, MC(r, sorted[0] + sorted[1] > sorted[2] ? yes : no, [yes, no, "Only if all three sides are equal"]));
    }
    const a = r.int(3, lv(level, 10, 14, 20, 30, 45)), b = r.int(3, lv(level, 10, 14, 20, 30, 45));
    const lo = Math.abs(a - b), hi = a + b;
    const good = r.int(lo + 1, hi - 1);
    const bads = [lo, hi, hi + r.int(1, 5), lo > 2 ? r.int(1, lo - 1) : hi + 7, hi + r.int(6, 12)].filter((v) => v > 0 && v !== good);
    const mc = MC(r, String(good), bads.map(String));
    return mk(T`Two sides of a triangle measure ${a} and ${b}. Which of these could be the length of the third side?`, null,
      [T`The third side must be greater than $|${a} - ${b}| = ${lo}$.`, T`It must also be less than $${a} + ${b} = ${hi}$.`],
      [T`$${lo} < c < ${hi}$.`, `Only ${good} is in that range.`], { a, b, mode, opts: mc.choices.map(Number) }, mc);
  },
};

/* ----------------------------------------------- congruence and similarity */

const CRITS = ["SSS", "SAS", "ASA", "AAS", "HL"];
const LETTERS = [["A", "B", "C", "D", "E", "F"], ["P", "Q", "R", "X", "Y", "Z"], ["J", "K", "L", "M", "N", "O"], ["R", "S", "T", "U", "V", "W"]];

G["g.congruence"] = {
  lesson: T`Two triangles are **congruent** if one can be moved exactly onto the other. You do not need all six pairs of parts to match — these shortcuts are enough:

- **SSS**: three pairs of sides.
- **SAS**: two sides and the angle **between** them (the included angle).
- **ASA**: two angles and the side **between** them.
- **AAS**: two angles and a side that is **not** between them.
- **HL** (right triangles only): the hypotenuse and one leg.

**SSA** (two sides and a non-included angle) and **AAA** do *not* guarantee congruence.`,
  gen(r, level) {
    const crit = r.pick(level <= 2 ? ["SSS", "SAS", "ASA", "AAS"] : CRITS.concat(["none"]));
    const L = r.pick(LETTERS);
    const [A, B, C, D, E, Fv] = L;
    const map = { [A]: D, [B]: E, [C]: Fv };
    const v = r.shuffle([A, B, C]); // v[0], v[1], v[2] random roles
    const side = (p, q) => ({ t: "S", v: [p, q] });
    const ang = (p) => ({ t: "A", v: [p] });
    let parts, right = null;
    if (crit === "SSS") parts = [side(A, B), side(B, C), side(C, A)];
    else if (crit === "SAS") parts = [side(v[0], v[1]), ang(v[1]), side(v[1], v[2])];
    else if (crit === "ASA") parts = [ang(v[0]), side(v[0], v[1]), ang(v[1])];
    else if (crit === "AAS") parts = [ang(v[0]), ang(v[1]), side(v[1], v[2])];
    else if (crit === "HL") { right = v[2]; parts = [side(v[0], v[1]), side(v[0], v[2])]; }
    else {
      if (r.chance(0.6)) { parts = [side(v[0], v[1]), side(v[1], v[2]), ang(v[0])]; if (level >= 4 && r.chance(0.5)) right = null; }
      else parts = [ang(A), ang(B), ang(C)];
    }
    r.shuffle(parts);
    const seg = (p) => `\\overline{${p.v[0]}${p.v[1]}} \\cong \\overline{${map[p.v[0]]}${map[p.v[1]]}}`;
    const an = (p) => `\\angle ${p.v[0]} \\cong \\angle ${map[p.v[0]]}`;
    const facts = parts.map((p) => M(p.t === "S" ? seg(p) : an(p)));
    const rightTxt = right ? T` Both triangles are right triangles, with right angles at $${right}$ and $${map[right]}$.` : "";
    const none = "Not enough information";
    const correct = crit === "none" ? none : crit;
    const others = CRITS.filter((c) => c !== correct).concat(crit === "none" ? [] : [none]);
    const why = {
      SSS: "All three pairs of sides are congruent.", SAS: `The congruent angle at ${v[1]} is between the two congruent sides.`,
      ASA: `The congruent side ${v[0]}${v[1]} is between the two congruent angles.`, AAS: `Two angles match, and the side ${v[1]}${v[2]} is not between them.`,
      HL: `They are right triangles with congruent hypotenuses (${v[0]}${v[1]}) and a pair of congruent legs.`,
      none: parts.every((p) => p.t === "A") ? "Three angles (AAA) only fix the shape, not the size." : "Two sides and a non-included angle (SSA) do not guarantee congruence.",
    };
    return mk(T`In $\triangle ${A}${B}${C}$ and $\triangle ${D}${E}${Fv}$ you know: ${facts.join(", ")}.${rightTxt} Which shortcut proves $\triangle ${A}${B}${C} \cong \triangle ${D}${E}${Fv}$?`, null,
      ["Count how many sides (S) and angles (A) are given.", "Check whether the angle is between the sides (or the side between the angles).", "Right triangles allow the HL shortcut."],
      [why[crit], `Answer: ${correct}.`], { parts, right, crit }, MC(r, correct, r.shuffle(others)));
  },
};

G["g.simScale"] = {
  lesson: T`**Similar** figures have the same shape but possibly different sizes. Corresponding angles are equal and corresponding sides are **in proportion**.

The **scale factor** $k$ is the ratio of a side in the new figure to the matching side in the original. Multiply any original side by $k$ to get the matching new side, or divide a new side by $k$ to go back.

Always pair sides by their position (the order of the letters in $\triangle ABC \sim \triangle DEF$ tells you $A \leftrightarrow D$, $B \leftrightarrow E$, $C \leftrightarrow F$).`,
  gen(r, level) {
    const k = lv(level, frac(r.int(2, 3)), frac(r.int(2, 5)), frac(r.pick([3, 5, 7]), 2), frac(r.pick([4, 5, 2]), 3), frac(r.pick([3, 5, 7, 9]), r.pick([4, 2])));
    let s;
    for (let t = 0; t < 50; t++) {
      s = [r.int(3, 12), r.int(3, 12), r.int(3, 12)];
      const so = s.slice().sort((a, b) => a - b);
      if (so[0] + so[1] > so[2]) break;
    }
    if (k.d > 1) s = s.map((v) => v * k.d);
    const big = s.map((v) => fMul(frac(v), k));
    const gi = r.int(0, 2); let ai = r.int(0, 2); if (ai === gi) ai = (gi + 1) % 3;
    const toSmall = level >= 3 && r.chance(0.5);
    const names = [["AB", "DE"], ["BC", "EF"], ["CA", "FD"]];
    const known = toSmall ? `$${names[0][1]} = ${fTex(big[0])}$, $${names[1][1]} = ${fTex(big[1])}$, $${names[2][1]} = ${fTex(big[2])}$` : `$${names[0][0]} = ${s[0]}$, $${names[1][0]} = ${s[1]}$, $${names[2][0]} = ${s[2]}$`;
    const given = toSmall ? `$${names[gi][0]} = ${s[gi]}$` : `$${names[gi][1]} = ${fTex(big[gi])}$`;
    const askName = toSmall ? names[ai][0] : names[ai][1];
    const ans = toSmall ? frac(s[ai]) : big[ai];
    return mk(T`$\triangle ABC \sim \triangle DEF$. You know ${known}, and ${given}. Find $${askName}$.`, F(ans),
      ["Match corresponding sides using the letter order.", toSmall ? T`Find the scale factor from $\triangle ABC$ to $\triangle DEF$, then divide.` : T`Scale factor $k = \dfrac{${names[gi][1]}}{${names[gi][0]}}$.`],
      [T`Scale factor: $k = \dfrac{${fTex(big[gi])}}{${s[gi]}} = ${fTex(k)}$.`, toSmall ? T`$${askName} = ${fTex(big[ai])} \div ${fTex(k)} = ${fTex(ans)}$.` : T`$${askName} = ${s[ai]}\cdot ${fTex(k)} = ${fTex(ans)}$.`],
      { s, k: fStr(k), gi, ai, toSmall }, { prompt: `${askName} =` });
  },
};

G["g.simAA"] = {
  lesson: T`**AA similarity**: if two angles of one triangle are congruent to two angles of another, the triangles are similar. (The third angles then match automatically, because each triangle's angles add to $180^{\circ}$.)

To check, find the missing third angle in each triangle and compare the full sets of angles. If they are the same three numbers (in any order), the triangles are similar.`,
  gen(r, level) {
    const A = r.int(25, 80), B = r.int(25, 150 - A), Cc = 180 - A - B;
    const sim = r.chance(0.5);
    const tri1 = [A, B];
    let tri2;
    const all = [A, B, Cc];
    if (sim) { tri2 = r.sample(all, 2); if (level >= 3) tri2 = level >= 4 ? [all[2], all[r.int(0, 1)]] : tri2; }
    else {
      let p, q2;
      for (let t = 0; t < 100; t++) { p = r.pick(all); q2 = r.int(20, 160 - p - 5); const rest = 180 - p - q2; const s2 = [p, q2, rest].sort((x, y) => x - y), s1 = all.slice().sort((x, y) => x - y); if (s2.join() !== s1.join()) break; }
      tri2 = [p, q2];
    }
    const third = (t) => 180 - t[0] - t[1];
    const set1 = [...tri1, third(tri1)].sort((x, y) => x - y), set2 = [...tri2, third(tri2)].sort((x, y) => x - y);
    const isSim = set1.join() === set2.join();
    const yes = "Yes, by AA similarity", no = "No, they are not similar";
    return mk(T`$\triangle PQR$ has angles of $${deg(tri1[0])}$ and $${deg(tri1[1])}$. $\triangle STU$ has angles of $${deg(tri2[0])}$ and $${deg(tri2[1])}$. Are the triangles similar?`, null,
      ["Find the third angle of each triangle (angles add to 180°).", "Compare all three angles."],
      [T`Third angles: $180 - ${tri1[0]} - ${tri1[1]} = ${third(tri1)}$ and $180 - ${tri2[0]} - ${tri2[1]} = ${third(tri2)}$.`, T`Angle sets: $\{${set1.join(", ")}\}$ and $\{${set2.join(", ")}\}$.`, isSim ? "They match, so the triangles are similar (AA)." : "They do not match, so the triangles are not similar."],
      { tri1, tri2 }, MC(r, isSim ? yes : no, [yes, no, "Yes, but only if they are also congruent", "It cannot be decided from angles alone"]));
  },
};

G["g.simProp"] = {
  lesson: T`**Triangle Proportionality (side-splitter) Theorem**: if a line parallel to one side of a triangle crosses the other two sides, it divides them **proportionally**.

In $\triangle ABC$ with $D$ on $\overline{AB}$, $E$ on $\overline{AC}$ and $\overline{DE} \parallel \overline{BC}$: $\dfrac{AD}{DB} = \dfrac{AE}{EC}$.

Also, $\triangle ADE \sim \triangle ABC$, so $\dfrac{DE}{BC} = \dfrac{AD}{AB}$. Cross-multiply to solve.`,
  gen(r, level) {
    const mode = level >= 3 && r.chance(0.5) ? "parallel" : "split";
    const p = r.int(2, lv(level, 6, 8, 9, 10, 12)), qd = r.int(2, lv(level, 6, 8, 9, 10, 12));
    const t = level <= 2 ? frac(r.int(1, 4)) : frac(r.int(1, 7), r.pick([1, 2, 3]));
    if (mode === "split") {
      const AE = fMul(frac(p), t), EC = fMul(frac(qd), t);
      return mk(T`In $\triangle ABC$, $D$ is on $\overline{AB}$ and $E$ is on $\overline{AC}$ with $\overline{DE} \parallel \overline{BC}$. If $AD = ${p}$, $DB = ${qd}$ and $AE = ${fTex(AE)}$, find $EC$.`, F(EC),
        [T`Use $\dfrac{AD}{DB} = \dfrac{AE}{EC}$.`, "Cross-multiply and solve."],
        [T`$\dfrac{${p}}{${qd}} = \dfrac{${fTex(AE)}}{EC}$`, T`$EC = \dfrac{${qd}\cdot ${fTex(AE)}}{${p}} = ${fTex(EC)}$`], { mode, AD: p, DB: qd, AE: fStr(AE) }, { prompt: "EC =" });
    }
    const BC = fMul(frac(p + qd), t), DE = fMul(frac(p), t);
    return mk(T`In $\triangle ABC$, $D$ is on $\overline{AB}$ and $E$ is on $\overline{AC}$ with $\overline{DE} \parallel \overline{BC}$. If $AD = ${p}$, $DB = ${qd}$ and $BC = ${fTex(BC)}$, find $DE$.`, F(DE),
      [T`$\triangle ADE \sim \triangle ABC$, so $\dfrac{DE}{BC} = \dfrac{AD}{AB}$.`, T`$AB = AD + DB = ${p + qd}$.`],
      [T`$\dfrac{DE}{${fTex(BC)}} = \dfrac{${p}}{${p + qd}}$`, T`$DE = ${fTex(DE)}$`], { mode, AD: p, DB: qd, BC: fStr(BC) }, { prompt: "DE =" });
  },
};

const REASONS = {
  vert: "Vertical angles are congruent", mid: "Definition of midpoint", bis: "Definition of angle bisector", refl: "Reflexive property of congruence",
  trans: "Transitive property", altInt: "Alternate Interior Angles Theorem", corr: "Corresponding Angles Postulate", lin: "Linear Pair Postulate",
  cpctc: "Corresponding parts of congruent triangles are congruent (CPCTC)", subst: "Substitution property", add: "Addition property of equality",
  segAdd: "Segment Addition Postulate", angAdd: "Angle Addition Postulate", perp: "Definition of perpendicular lines", triSum: "Triangle Angle Sum Theorem",
  sym: "Symmetric property", div: "Division property of equality", given: "Given",
};

function proofItems(r) {
  const [P, Q, R2, S2] = r.sample(["A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "M", "P", "Q", "R", "S", "T"], 4);
  const n1 = r.int(1, 4), n2 = n1 + r.int(1, 4), deg1 = r.int(20, 70), k = r.int(2, 9), v = r.int(2, 9);
  return [
    { id: "vert", lv: 1, stmt: T`$\angle ${n1}$ and $\angle ${n2}$ are vertical angles, so $\angle ${n1} \cong \angle ${n2}$.` },
    { id: "mid", lv: 1, stmt: T`$M$ is the midpoint of $\overline{${P}${Q}}$, so $\overline{${P}M} \cong \overline{M${Q}}$.` },
    { id: "bis", lv: 1, stmt: T`$\overrightarrow{${Q}${S2}}$ bisects $\angle ${P}${Q}${R2}$, so $\angle ${P}${Q}${S2} \cong \angle ${S2}${Q}${R2}$.` },
    { id: "refl", lv: 2, stmt: T`$\overline{${P}${Q}} \cong \overline{${P}${Q}}$ (a side shared by two triangles).` },
    { id: "trans", lv: 2, stmt: T`$\angle 1 \cong \angle 2$ and $\angle 2 \cong \angle 3$, so $\angle 1 \cong \angle 3$.` },
    { id: "altInt", lv: 2, stmt: T`Line $\ell \parallel m$, and $\angle ${n1}$, $\angle ${n2}$ are alternate interior angles, so $\angle ${n1} \cong \angle ${n2}$.` },
    { id: "corr", lv: 2, stmt: T`Line $\ell \parallel m$, and $\angle ${n1}$, $\angle ${n2}$ are corresponding angles, so $\angle ${n1} \cong \angle ${n2}$.` },
    { id: "lin", lv: 3, stmt: T`$\angle ${n1}$ and $\angle ${n2}$ form a linear pair, so $m\angle ${n1} + m\angle ${n2} = 180^{\circ}$.` },
    { id: "cpctc", lv: 3, stmt: T`$\triangle ${P}${Q}${R2} \cong \triangle DEF$, so $\overline{${P}${Q}} \cong \overline{DE}$.`.replace(/\\triangle (\w)(\w)(\w) \\cong \\triangle DEF/, (m0) => m0) },
    { id: "subst", lv: 3, stmt: T`$m\angle 1 = ${deg1}^{\circ}$ and $m\angle 1 + m\angle 2 = 90^{\circ}$, so $${deg1}^{\circ} + m\angle 2 = 90^{\circ}$.` },
    { id: "add", lv: 4, stmt: T`$${P}${Q} = ${R2}${S2}$, so $${P}${Q} + ${k} = ${R2}${S2} + ${k}$.` },
    { id: "segAdd", lv: 4, stmt: T`$${Q}$ lies between $${P}$ and $${R2}$ on a line, so $${P}${Q} + ${Q}${R2} = ${P}${R2}$.` },
    { id: "angAdd", lv: 4, stmt: T`$${S2}$ is in the interior of $\angle ${P}${Q}${R2}$, so $m\angle ${P}${Q}${S2} + m\angle ${S2}${Q}${R2} = m\angle ${P}${Q}${R2}$.` },
    { id: "perp", lv: 4, stmt: T`$\overline{${P}${Q}} \perp \overline{${Q}${R2}}$, so $\angle ${P}${Q}${R2}$ is a right angle.` },
    { id: "triSum", lv: 5, stmt: T`In $\triangle ${P}${Q}${R2}$, $m\angle ${P} + m\angle ${Q} + m\angle ${R2} = 180^{\circ}$.` },
    { id: "sym", lv: 5, stmt: T`$${P}${Q} = ${R2}${S2}$, so $${R2}${S2} = ${P}${Q}$.` },
    { id: "div", lv: 5, stmt: T`$${v}x = ${v * k}$, so $x = ${k}$.` },
  ];
}
// reasons that could also justify a statement (never offered as distractors for it)
const ALSO_OK = { trans: ["subst"], subst: ["trans"], corr: [], altInt: [] };

G["g.proofReason"] = {
  lesson: T`In a two-column proof, every statement needs a **reason**: a definition, postulate, theorem or property of equality that makes the step valid.

Ask what the step actually *uses*. A midpoint creates two congruent segments (definition of midpoint). Two crossing lines give vertical angles (vertical angles are congruent). Doing the same thing to both sides of an equation is a property of equality. A side shared by two triangles is congruent to itself (reflexive property).

Learn the exact name of each reason — proofs are about precise justification.`,
  gen(r, level) {
    const items = proofItems(r);
    const pool = items.filter((it) => it.lv <= level && it.lv >= level - 2);
    const it = r.pick(pool);
    const correct = REASONS[it.id];
    const banned = new Set([it.id, ...(ALSO_OK[it.id] || [])]);
    const near = { vert: ["lin", "corr", "altInt"], mid: ["bis", "segAdd"], bis: ["mid", "angAdd"], refl: ["sym", "trans"], trans: ["sym", "refl"], altInt: ["corr", "vert"], corr: ["altInt", "vert"], lin: ["angAdd", "vert", "triSum"], cpctc: ["refl", "trans"], subst: ["add", "sym"], add: ["subst", "segAdd"], segAdd: ["angAdd", "mid"], angAdd: ["segAdd", "bis"], perp: ["lin", "vert"], triSum: ["angAdd", "lin"], sym: ["refl", "trans"], div: ["add", "subst"] }[it.id] || [];
    const others = r.shuffle(Object.keys(REASONS).filter((k) => !banned.has(k) && !near.includes(k) && k !== "given"));
    const wrongs = [...near.filter((k) => !banned.has(k)), ...others].slice(0, 4).map((k) => REASONS[k]);
    return mk(`Choose the best reason for this step of a proof:\n${it.stmt}`, null,
      ["What fact or definition does this step rely on?", "Look for key words: midpoint, bisects, vertical, parallel, between, linear pair..."],
      [`This step uses: ${correct}.`], { id: it.id }, MC(r, correct, wrongs));
  },
};

/* ------------------------------------------------ coordinate geometry */

G["g.midpoint"] = {
  lesson: T`The **midpoint** of the segment from $(x_1, y_1)$ to $(x_2, y_2)$ is the average of the coordinates:
$M = \left(\dfrac{x_1 + x_2}{2}, \dfrac{y_1 + y_2}{2}\right)$.

If you know the midpoint $M$ and one endpoint $A$, the other endpoint is just as far beyond $M$: $B = (2M_x - A_x,\ 2M_y - A_y)$.`,
  gen(r, level, params = {}) {
    const mode = params.mode || "mid";
    const R = lv(level, 8, 10, 12, 15, 20);
    let x1 = r.int(level === 1 ? 0 : -R, R), y1 = r.int(level === 1 ? 0 : -R, R), x2 = r.int(level === 1 ? 0 : -R, R), y2 = r.int(level === 1 ? 0 : -R, R);
    if (level <= 2) { if ((x1 + x2) % 2) x2 += 1; if ((y1 + y2) % 2) y2 += 1; }
    if (x1 === x2 && y1 === y2) x2 += 2;
    const mx = frac(x1 + x2, 2), my = frac(y1 + y2, 2);
    if (mode === "mid") {
      return mk(T`Find the midpoint of the segment with endpoints $(${x1}, ${y1})$ and $(${x2}, ${y2})$.`, TU(F(mx), F(my)),
        ["Average the x-coordinates.", "Average the y-coordinates."],
        [T`$x = \dfrac{${x1} + ${paren(x2)}}{2} = ${fTex(mx)}$, $y = \dfrac{${y1} + ${paren(y2)}}{2} = ${fTex(my)}$`, T`Midpoint: $${pt(mx, my)}$.`],
        { mode, x1, y1, x2, y2 }, { visual: level <= 2 ? { type: "plane", xmin: -R - 1, xmax: R + 1, ymin: -R - 1, ymax: R + 1, grid: true, points: [{ x: x1, y: y1 }, { x: x2, y: y2 }], segments: [[x1, y1, x2, y2]] } : undefined });
    }
    // endpoint: give M (integers) and A
    const Mx = r.int(-R, R), My = r.int(-R, R);
    const bx = 2 * Mx - x1, by = 2 * My - y1;
    return mk(T`$M(${Mx}, ${My})$ is the midpoint of $\overline{AB}$, and $A = (${x1}, ${y1})$. Find the coordinates of $B$.`, TU(N(bx), N(by)),
      ["The midpoint is the average, so B is as far past M as A is before it.", T`$B = (2M_x - A_x,\ 2M_y - A_y)$.`],
      [T`$B_x = 2(${Mx}) - ${paren(x1)} = ${bx}$, $B_y = 2(${My}) - ${paren(y1)} = ${by}$`, T`$B = (${bx}, ${by})$`], { mode, x1, y1, Mx, My });
  },
};

G["g.distance"] = {
  lesson: T`The **distance** between $(x_1, y_1)$ and $(x_2, y_2)$ comes from the Pythagorean theorem — the horizontal and vertical changes are the legs of a right triangle:

$d = \sqrt{(x_2 - x_1)^{2} + (y_2 - y_1)^{2}}$.

Simplify the square root when you can, and leave the answer exact (for example $3\sqrt{5}$) unless asked to round.`,
  gen(r, level) {
    const R = lv(level, 6, 8, 10, 12, 15);
    let dx, dy;
    if (level === 1) { [dx, dy] = r.pick([[3, 4], [4, 3], [6, 8], [5, 12], [8, 6], [0, 5]]).map((v) => v * r.sign()); }
    else if (level === 2) { [dx, dy] = r.pick([[3, 4], [5, 12], [8, 15], [7, 24], [6, 8], [9, 12], [12, 16]]).map((v) => v * r.sign()); if (r.chance(0.5)) [dx, dy] = [dy, dx]; }
    else { dx = r.nz(-R, R); dy = r.nz(-R, R); }
    const x1 = r.int(-R, R), y1 = r.int(-R, R), x2 = x1 + dx, y2 = y1 + dy;
    const s = sqrtAns(dx * dx + dy * dy);
    return mk(T`Find the distance between $(${x1}, ${y1})$ and $(${x2}, ${y2})$. Give an exact answer.`, s.ans,
      [T`Horizontal change: $${x2} - ${paren(x1)} = ${dx}$. Vertical change: $${y2} - ${paren(y1)} = ${dy}$.`, T`$d = \sqrt{(\Delta x)^{2} + (\Delta y)^{2}}$`],
      [T`$d = \sqrt{${dx}^{2} + ${paren(dy)}^{2}} = \sqrt{${dx * dx + dy * dy}}$`, T`$d = ${s.tex}$`], { x1, y1, x2, y2 }, { keypad: "expr" });
  },
};

G["g.slopeClassify"] = {
  lesson: T`Slopes tell you how two lines are related:

- **Parallel** lines have **equal** slopes (and are different lines).
- **Perpendicular** lines have slopes whose product is $-1$: each is the negative reciprocal of the other.
- Otherwise the lines are **neither**.

Compute each slope with $m = \dfrac{y_2 - y_1}{x_2 - x_1}$, then compare.`,
  gen(r, level) {
    const kind = r.pick(["par", "perp", "neither"]);
    let m = frac(r.nz(-4, 4), level <= 2 ? 1 : r.int(1, 4));
    if (m.n === 0) m = frac(1);
    const m2 = kind === "par" ? m : kind === "perp" ? fDiv(frac(-1), m) : (() => { let c; do { c = frac(r.nz(-5, 5), r.int(1, 3)); } while (fVal(c) === fVal(m) || Math.abs(fVal(c) * fVal(m) + 1) < 1e-12); return c; })();
    const R = lv(level, 4, 5, 6, 6, 7);
    const line = (mm) => { const x = r.int(-R, R), y = r.int(-R, R), k = r.nz(-2, 2); return [[x, y], [x + mm.d * k, y + mm.n * k]]; };
    const L1 = line(m);
    let L2 = line(m2);
    // parallel lines must be distinct lines
    if (kind === "par") for (let t = 0; t < 20 && (L2[0][1] - L1[0][1]) * m.d === m.n * (L2[0][0] - L1[0][0]); t++) L2 = line(m2);
    if (kind === "par" && (L2[0][1] - L1[0][1]) * m.d === m.n * (L2[0][0] - L1[0][0])) { L2 = [[L2[0][0], L2[0][1] + 1], [L2[1][0], L2[1][1] + 1]]; }
    const lab = { par: "Parallel", perp: "Perpendicular", neither: "Neither" };
    const s1 = frac(L1[1][1] - L1[0][1], L1[1][0] - L1[0][0]), s2 = frac(L2[1][1] - L2[0][1], L2[1][0] - L2[0][0]);
    return mk(T`Line 1 passes through $(${L1[0].join(", ")})$ and $(${L1[1].join(", ")})$. Line 2 passes through $(${L2[0].join(", ")})$ and $(${L2[1].join(", ")})$. Are the lines parallel, perpendicular, or neither?`, null,
      ["Find the slope of each line.", "Equal slopes → parallel; product −1 → perpendicular."],
      [T`Slope of line 1: $${fTex(s1)}$. Slope of line 2: $${fTex(s2)}$.`, kind === "par" ? "The slopes are equal: parallel." : kind === "perp" ? T`Product $= ${fTex(fMul(s1, s2))}$: perpendicular.` : "Not equal and the product is not −1: neither.", `${lab[kind]}.`],
      { L1, L2 }, MC(r, lab[kind], [lab.par, lab.perp, lab.neither]));
  },
};

G["g.partition"] = {
  lesson: T`To find the point $P$ that divides $\overline{AB}$ in the ratio $m:n$ (so $AP:PB = m:n$), move from $A$ toward $B$ a fraction $\dfrac{m}{m + n}$ of the way:

$P = \left(x_A + \dfrac{m}{m+n}(x_B - x_A),\ y_A + \dfrac{m}{m+n}(y_B - y_A)\right)$.

Check: the point should be closer to $A$ when $m < n$, and closer to $B$ when $m > n$.`,
  gen(r, level) {
    const pairs = lv(level, [[1, 1], [1, 2], [2, 1]], [[1, 2], [2, 1], [1, 3], [3, 1]], [[2, 3], [3, 2], [1, 4], [3, 1]], [[2, 3], [3, 4], [1, 5], [4, 1]], [[3, 5], [2, 5], [5, 3], [4, 3]]);
    const [m, n] = r.pick(pairs), s = m + n;
    const xA = r.int(-8, 8), yA = r.int(-8, 8);
    const dx = s * r.nz(-lv(level, 3, 3, 3, 4, 4), lv(level, 3, 3, 3, 4, 4)), dy = s * r.int(-3, 3);
    const xB = xA + dx, yB = yA + dy;
    const Px = xA + (m * dx) / s, Py = yA + (m * dy) / s;
    return mk(T`Find the point $P$ on $\overline{AB}$ with $A(${xA}, ${yA})$ and $B(${xB}, ${yB})$ such that $AP : PB = ${m} : ${n}$.`, TU(N(Px), N(Py)),
      [T`$P$ is $\dfrac{${m}}{${s}}$ of the way from $A$ to $B$.`, T`Change in x: $${dx}$; change in y: $${dy}$.`],
      [T`$\dfrac{${m}}{${s}}\cdot ${paren(dx)} = ${(m * dx) / s}$ and $\dfrac{${m}}{${s}}\cdot ${paren(dy)} = ${(m * dy) / s}$.`, T`$P = (${xA} + ${paren((m * dx) / s)},\ ${yA} + ${paren((m * dy) / s)}) = (${Px}, ${Py})$`],
      { xA, yA, xB, yB, m, n });
  },
};

/* -------------------------------------------------------------- polygons */

G["g.polyAngles"] = {
  lesson: T`A polygon with $n$ sides can be cut into $n - 2$ triangles from one vertex, so its **interior angles add to** $(n - 2)\cdot 180^{\circ}$.

The **exterior angles** (one at each vertex) always add to $360^{\circ}$, whatever the number of sides.

In a **regular** polygon all angles are equal: each exterior angle is $\dfrac{360^{\circ}}{n}$ and each interior angle is $180^{\circ}$ minus that. Working backwards, $n = \dfrac{360}{\text{exterior angle}}$.`,
  gen(r, level, params = {}) {
    const mode = params.mode || "sum";
    const regular = [3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36];
    const name = { 3: "triangle", 4: "quadrilateral", 5: "pentagon", 6: "hexagon", 7: "heptagon", 8: "octagon", 9: "nonagon", 10: "decagon", 12: "dodecagon" };
    const nm = (n) => (name[n] ? `${name[n]} (${n} sides)` : `${n}-gon`);
    if (mode === "sum") {
      const n = r.int(lv(level, 4, 5, 7, 9, 12), lv(level, 6, 8, 12, 16, 24));
      const askMissing = level >= 3 && n <= 9 && r.chance(0.5);
      const total = (n - 2) * 180;
      if (askMissing) {
        const angs = []; let rem = total;
        for (let i = 0; i < n - 1; i++) { const avg = rem / (n - i); const a = Math.round(avg + r.int(-15, 15)); angs.push(a); rem -= a; }
        if (rem <= 0 || rem >= 360) return G["g.polyAngles"].gen(r.fork("again"), level, params);
        return mk(T`A polygon with ${n} sides has ${n - 1} interior angles measuring ${angs.map((a) => deg(a)).map(M).join(", ")}. Find the last interior angle.`, N(rem),
          [T`Interior angles of an ${n}-sided polygon add to $(${n} - 2)\cdot 180^{\circ}$.`, "Subtract the known angles from the total."],
          [T`Total: $${n - 2}\cdot 180 = ${total}^{\circ}$.`, T`Known angles add to $${total - rem}^{\circ}$, so the last is $${total} - ${total - rem} = ${rem}^{\circ}$.`],
          { mode, n, known: angs }, { unit: "°" });
      }
      return mk(T`Find the sum of the interior angles of a ${nm(n)}.`, N(total),
        [T`Use $(n - 2)\cdot 180^{\circ}$.`, T`Here $n = ${n}$.`], [T`$(${n} - 2)\cdot 180 = ${total}^{\circ}$`], { mode, n }, { unit: "°" });
    }
    const n = r.pick(regular.filter((v) => v >= lv(level, 4, 5, 6, 8, 10) && v <= lv(level, 8, 12, 20, 30, 36)));
    const ext = 360 / n, intA = 180 - ext;
    if (mode === "each") {
      const askExt = r.chance(0.4);
      return mk(T`Find the measure of each ${askExt ? "exterior" : "interior"} angle of a regular ${nm(n)}.`, N(askExt ? ext : intA),
        [T`Each exterior angle of a regular polygon is $\dfrac{360^{\circ}}{n}$.`, askExt ? "That is the answer." : "Each interior angle is 180° minus the exterior angle."],
        [T`Exterior: $360 \div ${n} = ${ext}^{\circ}$.`, ...(askExt ? [] : [T`Interior: $180 - ${ext} = ${intA}^{\circ}$.`])], { mode, n, askExt }, { unit: "°" });
    }
    const givenInt = level >= 3 && r.chance(0.6);
    return mk(T`Each ${givenInt ? "interior" : "exterior"} angle of a regular polygon measures $${deg(givenInt ? intA : ext)}$. How many sides does it have?`, N(n),
      [givenInt ? T`First find each exterior angle: $180^{\circ} - ${intA}^{\circ}$.` : "The exterior angles add to 360°.", T`$n = \dfrac{360}{\text{exterior angle}}$.`],
      [...(givenInt ? [T`Exterior angle: $180 - ${intA} = ${ext}^{\circ}$.`] : []), T`$n = 360 \div ${ext} = ${n}$`], { mode, n, givenInt }, { prompt: "n =" });
  },
};

G["g.areaPoly"] = {
  lesson: T`Area formulas for common polygons (where $h$ is always the **perpendicular** height):

- Triangle: $A = \frac{1}{2}bh$
- Parallelogram: $A = bh$
- Trapezoid: $A = \frac{1}{2}(b_1 + b_2)h$, the average of the parallel sides times the height
- Rhombus or kite: $A = \frac{1}{2}d_1 d_2$, half the product of the diagonals

Do not use a slanted side as the height.`,
  gen(r, level) {
    const shape = r.pick(lv(level, ["triangle", "parallelogram"], ["triangle", "parallelogram", "trapezoid"], ["trapezoid", "parallelogram", "triangle"], ["trapezoid", "rhombus", "kite"], ["trapezoid", "rhombus", "triangle", "kite"]));
    const U = lv(level, 10, 14, 18, 24, 30);
    const half = level === 5 && r.chance(0.5) ? 0.5 : 0;
    const b = r.int(3, U) + half, h = r.int(2, U), b2 = r.int(2, U);
    let A, q, steps, visual, dims;
    if (shape === "triangle") {
      A = (b * h) / 2; dims = { b, h };
      q = `A triangle has a base of ${fmt(b)} cm and a height of ${h} cm. Find its area.`;
      steps = [T`$A = \frac{1}{2}\cdot ${fmt(b)}\cdot ${h} = ${fmt(A)}$`];
      visual = { type: "polygon", points: [[0, 0], [b, 0], [b * 0.35, h]], sides: [`${fmt(b)} cm`, "", ""] };
    } else if (shape === "parallelogram") {
      A = b * h; dims = { b, h };
      q = `A parallelogram has a base of ${fmt(b)} cm and a perpendicular height of ${h} cm. Find its area.`;
      steps = [T`$A = bh = ${fmt(b)}\cdot ${h} = ${fmt(A)}$`];
      visual = { type: "polygon", points: [[0, 0], [b, 0], [b + h * 0.4, h], [h * 0.4, h]], sides: [`${fmt(b)} cm`, "", "", ""] };
    } else if (shape === "trapezoid") {
      A = ((b + b2) * h) / 2; dims = { b, b2, h };
      q = `A trapezoid has parallel sides of ${fmt(b)} cm and ${b2} cm, and a height of ${h} cm. Find its area.`;
      steps = [T`$A = \frac{1}{2}(${fmt(b)} + ${b2})\cdot ${h} = \frac{1}{2}\cdot ${fmt(b + b2)}\cdot ${h} = ${fmt(A)}$`];
      const off = Math.max(0, (b - b2) / 2);
      visual = { type: "polygon", points: [[0, 0], [b, 0], [off + b2, h], [off, h]], sides: [`${fmt(b)} cm`, "", `${b2} cm`, ""] };
    } else {
      const d1 = b, d2 = b2 + 1;
      A = (d1 * d2) / 2; dims = { d1, d2 };
      q = `A ${shape} has diagonals of ${fmt(d1)} cm and ${d2} cm. Find its area.`;
      steps = [T`$A = \frac{1}{2}d_1 d_2 = \frac{1}{2}\cdot ${fmt(d1)}\cdot ${d2} = ${fmt(A)}$`];
      visual = shape === "rhombus" ? { type: "polygon", points: [[0, 0], [d1 / 2, d2 / 2], [d1, 0], [d1 / 2, -d2 / 2]] } : { type: "polygon", points: [[0, 0], [d1 * 0.3, d2 / 2], [d1, 0], [d1 * 0.3, -d2 / 2]] };
    }
    return mk(q, N(A), [`Use the area formula for a ${shape}.`, shape === "trapezoid" ? "Add the parallel sides, halve, then multiply by the height." : shape === "rhombus" || shape === "kite" ? "Multiply the diagonals and halve." : "Multiply base by height" + (shape === "triangle" ? ", then halve." : ".")],
      [...steps, T`Area $= ${fmt(A)}\text{ cm}^{2}$.`], { shape, ...dims }, { unit: "cm²", visual });
  },
};

G["g.areaComposite"] = {
  lesson: T`A **composite figure** is made of simpler shapes. Find its area by splitting it into rectangles, triangles, semicircles... and **adding** their areas — or by taking a big simple shape and **subtracting** the missing piece.

Label every length you need first; a missing side can often be found by adding or subtracting other sides.`,
  gen(r, level) {
    const kind = r.pick(lv(level, ["L"], ["L", "house"], ["L", "house"], ["house", "semi", "L"], ["semi", "house", "L"]));
    const U = lv(level, 10, 14, 18, 22, 26);
    if (kind === "L") {
      const W = r.int(5, U), H = r.int(5, U), w = r.int(1, W - 2), h = r.int(1, H - 2);
      const A = W * H - w * h;
      const pts = [[0, 0], [W, 0], [W, H - h], [W - w, H - h], [W - w, H], [0, H]];
      return mk(`An L-shaped floor is a ${W} m by ${H} m rectangle with a ${w} m by ${h} m rectangle cut out of one corner. Find its area.`, N(A),
        ["Find the area of the full rectangle.", "Subtract the area of the cut-out corner."],
        [T`Full rectangle: $${W}\cdot ${H} = ${W * H}$.`, T`Cut-out: $${w}\cdot ${h} = ${w * h}$.`, T`Area $= ${W * H} - ${w * h} = ${A}\text{ m}^{2}$.`],
        { kind, W, H, w, h }, { unit: "m²", visual: { type: "polygon", points: pts, sides: [`${W} m`, `${H - h} m`, `${w} m`, `${h} m`, `${W - w} m`, `${H} m`] } });
    }
    if (kind === "house") {
      const W = 2 * r.int(2, Math.floor(U / 2)), H = r.int(3, U), t = r.int(2, U);
      const A = W * H + (W * t) / 2;
      return mk(`A shape is made of a ${W} cm by ${H} cm rectangle with a triangle on top. The triangle's base is the ${W} cm top edge and its height is ${t} cm. Find the total area.`, N(A),
        ["Split the shape into a rectangle and a triangle.", T`Triangle area $= \frac{1}{2}bh$.`],
        [T`Rectangle: $${W}\cdot ${H} = ${W * H}$.`, T`Triangle: $\frac{1}{2}\cdot ${W}\cdot ${t} = ${(W * t) / 2}$.`, T`Total: $${A}\text{ cm}^{2}$.`],
        { kind, W, H, t }, { unit: "cm²", visual: { type: "polygon", points: [[0, 0], [W, 0], [W, H], [W / 2, H + t], [0, H]], sides: [`${W} cm`, `${H} cm`, "", "", `${H} cm`] } });
    }
    const W = 2 * r.int(2, Math.floor(U / 2)), H = r.int(3, U);
    const rect = W * H, semi = frac(W * W, 8);
    return mk(`A window is a ${W} cm wide, ${H} cm tall rectangle with a semicircle on top whose diameter is the ${W} cm top edge. Find the exact area, in terms of $\\pi$.`, X(`${rect}+${fS(semi)}*pi`, M(`${rect} + ${piTex(semi)}`)),
      ["Area of the rectangle plus area of the semicircle.", T`The semicircle has radius $${W / 2}$; its area is $\frac{1}{2}\pi r^{2}$.`],
      [T`Rectangle: $${W}\cdot ${H} = ${rect}$.`, T`Semicircle: $\frac{1}{2}\pi(${W / 2})^{2} = ${piTex(semi)}$.`, T`Total: $${rect} + ${piTex(semi)}\text{ cm}^{2}$.`],
      { kind, W, H }, { unit: "cm²", keypad: "expr" });
  },
};

G["g.areaCoord"] = {
  lesson: T`To find the area of a polygon drawn on a coordinate grid you can:

- use a **base and height** that run along grid lines, when there is one;
- **box it in**: draw the smallest rectangle around the shape and subtract the right triangles in the corners;
- or use the **shoelace formula**: $A = \frac{1}{2}\left|\sum (x_i y_{i+1} - x_{i+1} y_i)\right|$, going around the vertices in order.`,
  gen(r, level) {
    const R = lv(level, 5, 6, 7, 8, 9);
    let pts;
    for (let t = 0; t < 100; t++) {
      if (level <= 3) pts = [[r.int(-R, R), r.int(-R, R)], [r.int(-R, R), r.int(-R, R)], [r.int(-R, R), r.int(-R, R)]];
      else pts = [[r.int(1, R), r.int(1, R)], [-r.int(1, R), r.int(1, R)], [-r.int(1, R), -r.int(1, R)], [r.int(1, R), -r.int(1, R)]];
      if (level === 1) { const [x0, y0] = pts[0]; pts[1] = [x0 + r.int(2, R), y0]; }
      let s = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; s += x1 * y2 - x2 * y1; }
      if (Math.abs(s) >= 4) break;
    }
    let s = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; s += x1 * y2 - x2 * y1; }
    const A = frac(Math.abs(s), 2);
    const names = ["A", "B", "C", "D"];
    return mk(T`Find the area of the polygon with vertices ${pts.map((p, i) => M(`${names[i]}(${p[0]}, ${p[1]})`)).join(", ")}.`, F(A),
      [pts.length === 3 && level === 1 ? "Side AB is horizontal: use it as the base, and the vertical distance to C as the height." : "Box the shape in a rectangle and subtract the corner triangles, or use the shoelace formula.", T`Shoelace: $\frac{1}{2}|x_1y_2 - x_2y_1 + x_2y_3 - x_3y_2 + \cdots|$.`],
      [T`Shoelace sum: $${s}$.`, T`Area $= \frac{1}{2}|${s}| = ${fTex(A)}$ square units.`], { pts }, { visual: { type: "plane", xmin: -R - 1, xmax: R + 1, ymin: -R - 1, ymax: R + 1, grid: true, polygons: [pts] }, unit: "units²" });
  },
};

/* --------------------------------------------------------------- circles */

G["g.circleMeasure"] = {
  lesson: T`For a circle of radius $r$ (diameter $d = 2r$):

- **Circumference** (distance around): $C = 2\pi r = \pi d$
- **Area**: $A = \pi r^{2}$

Leave answers **in terms of** $\pi$ for an exact value (e.g. $10\pi$). To go backwards, divide by $\pi$: if $C = 18\pi$ then $d = 18$ and $r = 9$; if $A = 49\pi$ then $r^{2} = 49$, so $r = 7$.`,
  gen(r, level, params = {}) {
    const what = params.what || "circ";
    const rad = r.int(1, lv(level, 10, 12, 15, 20, 25));
    const giveD = level >= 2 && r.chance(0.5);
    if (level >= 4 && r.chance(0.6)) {
      // backwards: given the other measure
      if (what === "circ") {
        return mk(T`A circle has an area of $${piTex(frac(rad * rad))}$ square units. Find its circumference, in terms of $\pi$.`, piAns(frac(2 * rad)),
          [T`From $\pi r^{2} = ${rad * rad}\pi$, find $r$.`, T`Then $C = 2\pi r$.`], [T`$r^{2} = ${rad * rad}$, so $r = ${rad}$.`, T`$C = 2\pi\cdot ${rad} = ${piTex(frac(2 * rad))}$`],
          { what, back: true, rad }, { keypad: "expr" });
      }
      return mk(T`A circle has a circumference of $${piTex(frac(2 * rad))}$ units. Find its area, in terms of $\pi$.`, piAns(frac(rad * rad)),
        [T`From $2\pi r = ${2 * rad}\pi$, find $r$.`, T`Then $A = \pi r^{2}$.`], [T`$r = ${rad}$.`, T`$A = \pi\cdot ${rad}^{2} = ${piTex(frac(rad * rad))}$`],
        { what, back: true, rad }, { keypad: "expr" });
    }
    const given = giveD ? `diameter ${2 * rad}` : `radius ${rad}`;
    const val = what === "circ" ? frac(2 * rad) : frac(rad * rad);
    return mk(T`A circle has a ${given} units. Find its ${what === "circ" ? "circumference" : "area"}, in terms of $\pi$.`, piAns(val),
      [giveD ? T`The radius is half the diameter: $r = ${rad}$.` : T`$r = ${rad}$.`, what === "circ" ? T`$C = 2\pi r$` : T`$A = \pi r^{2}$`],
      [what === "circ" ? T`$C = 2\pi\cdot ${rad} = ${piTex(val)}$` : T`$A = \pi\cdot ${rad}^{2} = ${piTex(val)}$`], { what, back: false, rad }, { keypad: "expr", visual: { type: "circle", r: rad, show: giveD ? "diameter" : "radius", label: giveD ? `${2 * rad}` : `${rad}` } });
  },
};

G["g.arcSector"] = {
  lesson: T`An **arc** is a piece of the circumference and a **sector** is a "pizza slice" of the area. Both are the fraction $\dfrac{\theta}{360}$ of the whole, where $\theta$ is the central angle in degrees:

- Arc length $= \dfrac{\theta}{360}\cdot 2\pi r$
- Sector area $= \dfrac{\theta}{360}\cdot \pi r^{2}$

Simplify the fraction $\frac{\theta}{360}$ first — it keeps the numbers small.`,
  gen(r, level, params = {}) {
    const what = params.what || "arc";
    const th = r.pick(lv(level, [90, 180, 60, 120], [30, 45, 60, 90, 120, 150], [40, 72, 100, 135, 210, 240], [20, 50, 80, 110, 225, 300], [35, 75, 105, 160, 252, 324]));
    const rad = r.int(2, lv(level, 8, 10, 12, 15, 18));
    const part = frac(th, 360);
    const val = what === "arc" ? fMul(part, frac(2 * rad)) : fMul(part, frac(rad * rad));
    return mk(T`A circle has radius ${rad} cm. Find the ${what === "arc" ? "length of the arc" : "area of the sector"} with a central angle of $${deg(th)}$. Give an exact answer in terms of $\pi$.`, piAns(val),
      [T`The fraction of the circle is $\dfrac{${th}}{360} = ${fTex(part)}$.`, what === "arc" ? T`Multiply by the circumference $2\pi r = ${2 * rad}\pi$.` : T`Multiply by the area $\pi r^{2} = ${rad * rad}\pi$.`],
      [T`$\dfrac{${th}}{360} = ${fTex(part)}$`, what === "arc" ? T`$${fTex(part)}\cdot ${2 * rad}\pi = ${piTex(val)}$` : T`$${fTex(part)}\cdot ${rad * rad}\pi = ${piTex(val)}$`],
      { what, th, rad }, { keypad: "expr", unit: what === "arc" ? "cm" : "cm²", visual: { type: "circle", r: rad, show: "radius", label: `${rad} cm`, sector: th } });
  },
};

G["g.inscribed"] = {
  lesson: T`An **inscribed angle** has its vertex on the circle. Its measure is **half** the arc it intercepts: $m\angle = \frac{1}{2}(\text{arc})$. A **central angle** (vertex at the centre) equals its arc.

Useful consequences:
- Inscribed angles that intercept the same arc are equal.
- An angle inscribed in a semicircle is a right angle ($90^{\circ}$).
- Opposite angles of a quadrilateral inscribed in a circle are supplementary.`,
  gen(r, level) {
    const mode = lv(level, "half", r.pick(["half", "double"]), r.pick(["double", "semi"]), r.pick(["quad", "semi"]), r.pick(["quad", "same"]));
    if (mode === "half" || mode === "double") {
      const ang = r.int(lv(level, 10, 10, 10, 10, 10), lv(level, 80, 85, 89, 89, 89));
      const arc = 2 * ang;
      return mode === "half"
        ? mk(T`An inscribed angle intercepts an arc of $${deg(arc)}$. Find the measure of the inscribed angle.`, N(ang), ["An inscribed angle is half its intercepted arc."], [T`$\frac{1}{2}\cdot ${arc} = ${ang}^{\circ}$`], { mode, arc }, { unit: "°" })
        : mk(T`An inscribed angle measures $${deg(ang)}$. Find the measure of the arc it intercepts.`, N(arc), ["The intercepted arc is twice the inscribed angle."], [T`$2\cdot ${ang} = ${arc}^{\circ}$`], { mode, ang }, { unit: "°" });
    }
    if (mode === "semi") {
      const a = r.int(15, 75);
      return mk(T`Triangle $ABC$ is inscribed in a circle, and $\overline{AB}$ is a diameter. If $m\angle A = ${deg(a)}$, find $m\angle B$.`, N(90 - a),
        ["An angle inscribed in a semicircle is a right angle, so angle C = 90°.", "The angles of the triangle add to 180°."],
        [T`$m\angle C = 90^{\circ}$ (it intercepts a semicircle).`, T`$m\angle B = 180 - 90 - ${a} = ${90 - a}^{\circ}$`], { mode, a }, { unit: "°" });
    }
    if (mode === "quad") {
      let x, a, b, c, d, A;
      for (let t = 0; t < 100; t++) { x = r.int(3, 20); A = r.int(40, 140); a = r.int(1, 5); c = r.int(1, 5); b = A - a * x; d = 180 - A - c * x; if (a + c > 0) break; }
      return mk(T`Quadrilateral $ABCD$ is inscribed in a circle. $m\angle A = (${angExpr(a, b)})^{\circ}$ and $m\angle C = (${angExpr(c, d)})^{\circ}$. Find $m\angle A$.`, N(A),
        ["Opposite angles of an inscribed quadrilateral are supplementary.", T`Solve $(${angExpr(a, b)}) + (${angExpr(c, d)}) = 180$.`],
        [T`$${linTex(a + c, b + d)} = 180$, so $x = ${x}$.`, T`$m\angle A = ${a}(${x})${sgnTerm(b)} = ${A}^{\circ}$`], { mode, a, b, c, d }, { unit: "°" });
    }
    let x, a, b, c, d, A;
    for (let t = 0; t < 100; t++) { x = r.int(3, 20); A = r.int(15, 85); a = r.int(1, 6); c = r.int(1, 6); if (a === c) continue; b = A - a * x; d = A - c * x; break; }
    return mk(T`Inscribed angles $\angle ADB$ and $\angle ACB$ intercept the same arc $\overset{\frown}{AB}$. $m\angle ADB = (${angExpr(a, b)})^{\circ}$ and $m\angle ACB = (${angExpr(c, d)})^{\circ}$. Find $m\angle ADB$.`.replace("\\overset{\\frown}{AB}", "AB"), N(A),
      ["Inscribed angles that intercept the same arc are equal.", "Set the expressions equal and solve for x."],
      [T`$${angExpr(a, b)} = ${angExpr(c, d)}$, so $x = ${x}$.`, T`$m\angle ADB = ${A}^{\circ}$`], { mode, a, b, c, d }, { unit: "°" });
  },
};

G["g.circleAngles"] = {
  lesson: T`Angles formed by chords, secants and tangents are found from the arcs they intercept:

- **Vertex on the circle** (chord and tangent, or two chords): angle $= \frac{1}{2}$(intercepted arc).
- **Vertex inside** (two chords crossing): angle $= \frac{1}{2}$(sum of the two intercepted arcs).
- **Vertex outside** (two secants, two tangents, or one of each): angle $= \frac{1}{2}$(far arc $-$ near arc).`,
  gen(r, level) {
    const kind = r.pick(lv(level, ["tan"], ["tan", "inside"], ["inside", "outside"], ["inside", "outside"], ["outside", "inside", "tan"]));
    const back = level >= 4 && r.chance(0.5);
    if (kind === "tan") {
      const arc = 2 * r.int(20, 170);
      if (back) return mk(T`A tangent and a chord meet at a point on a circle and form an angle of $${deg(arc / 2)}$. Find the intercepted arc.`, N(arc), ["The angle is half the intercepted arc."], [T`Arc $= 2\cdot ${arc / 2} = ${arc}^{\circ}$`], { kind, back, ang: arc / 2 }, { unit: "°" });
      return mk(T`A tangent and a chord meet at a point on a circle. The arc between them measures $${deg(arc)}$. Find the angle between the tangent and the chord.`, N(arc / 2), ["The vertex is on the circle: the angle is half the arc."], [T`$\frac{1}{2}\cdot ${arc} = ${arc / 2}^{\circ}$`], { kind, back, arc }, { unit: "°" });
    }
    if (kind === "inside") {
      let a1, a2;
      do { a1 = r.int(20, 200); a2 = r.int(20, 300 - a1); } while ((a1 + a2) % 2);
      const ang = (a1 + a2) / 2;
      if (back) return mk(T`Two chords intersect inside a circle, forming an angle of $${deg(ang)}$. One of the arcs intercepted by this angle and its vertical angle measures $${deg(a1)}$. Find the other intercepted arc.`, N(a2),
        [T`Angle $= \frac{1}{2}(\text{arc}_1 + \text{arc}_2)$.`, T`So $\text{arc}_2 = 2\cdot\text{angle} - \text{arc}_1$.`], [T`$${ang} = \frac{1}{2}(${a1} + x)$`, T`$x = 2\cdot ${ang} - ${a1} = ${a2}^{\circ}$`], { kind, back, ang, a1 }, { unit: "°" });
      return mk(T`Two chords intersect inside a circle. The angle formed and its vertical angle intercept arcs of $${deg(a1)}$ and $${deg(a2)}$. Find the angle.`, N(ang),
        ["The vertex is inside the circle.", "Angle = half the sum of the intercepted arcs."], [T`$\frac{1}{2}(${a1} + ${a2}) = ${ang}^{\circ}$`], { kind, back, a1, a2 }, { unit: "°" });
    }
    let far, near;
    do { near = r.int(10, 120); far = r.int(near + 10, 340 - near); } while ((far - near) % 2);
    const ang = (far - near) / 2;
    if (back) return mk(T`Two secants meet outside a circle at an angle of $${deg(ang)}$. The near intercepted arc measures $${deg(near)}$. Find the far intercepted arc.`, N(far),
      [T`Angle $= \frac{1}{2}(\text{far} - \text{near})$.`, "So far = 2·angle + near."], [T`$${ang} = \frac{1}{2}(x - ${near})$`, T`$x = 2\cdot ${ang} + ${near} = ${far}^{\circ}$`], { kind, back, ang, near }, { unit: "°" });
    return mk(T`Two secants meet at a point outside a circle. They intercept a far arc of $${deg(far)}$ and a near arc of $${deg(near)}$. Find the angle between the secants.`, N(ang),
      ["The vertex is outside the circle.", "Angle = half the difference of the intercepted arcs."], [T`$\frac{1}{2}(${far} - ${near}) = ${ang}^{\circ}$`], { kind, back, far, near }, { unit: "°" });
  },
};

G["g.circleSegments"] = {
  lesson: T`Segments of chords, secants and tangents satisfy product rules:

- **Two chords crossing** inside: the products of their pieces are equal, $a\cdot b = c\cdot d$.
- **Two secants** from an outside point: (outside part)·(whole secant) is the same for both, $a(a + b) = c(c + d)$.
- **Tangent and secant** from an outside point: (tangent)$^{2}$ = (outside part)·(whole secant), $t^{2} = a(a + b)$.`,
  gen(r, level) {
    const kind = r.pick(lv(level, ["chords"], ["chords", "tangent"], ["chords", "secants", "tangent"], ["secants", "tangent"], ["secants", "tangent", "chords"]));
    if (kind === "chords") {
      let a, b, c, x;
      for (let t = 0; t < 200; t++) { a = r.int(2, lv(level, 8, 10, 12, 14, 16)); b = r.int(2, lv(level, 8, 10, 12, 14, 16)); c = r.int(2, 12); if ((a * b) % c === 0 && c !== a && c !== b) { x = (a * b) / c; break; } }
      if (!x) { a = 4; b = 6; c = 3; x = 8; }
      return mk(T`Two chords intersect inside a circle. One chord is split into pieces of ${a} and ${b}. The other is split into pieces of ${c} and $x$. Find $x$.`, N(x),
        [T`Use $a\cdot b = c\cdot x$.`], [T`$${a}\cdot ${b} = ${c}x$`, T`$x = \dfrac{${a * b}}{${c}} = ${x}$`], { kind, a, b, c }, { prompt: "x =" });
    }
    if (kind === "secants") {
      let a, b, c, x;
      for (let t = 0; t < 300; t++) {
        a = r.int(2, 10); b = r.int(2, 14); c = r.int(2, 12);
        const P = a * (a + b);
        if (P % c === 0 && P / c - c > 0 && c !== a) { x = P / c - c; break; }
      }
      if (!x) { a = 4; b = 5; c = 3; x = 9; }
      return mk(T`From a point outside a circle, two secants are drawn. The first has an outside part of ${a} and an inside part (chord) of ${b}. The second has an outside part of ${c} and an inside part of $x$. Find $x$.`, N(x),
        [T`(outside)·(whole) is equal for both: $${a}(${a} + ${b}) = ${c}(${c} + x)$.`, "Divide, then subtract."],
        [T`$${a}\cdot ${a + b} = ${c}(${c} + x)$`, T`$${a * (a + b)} = ${c * c} + ${c}x$, so $x = ${x}$.`], { kind, a, b, c }, { prompt: "x =" });
    }
    // tangent: t^2 = a(a+b)
    let a, b;
    const perfect = level <= 3;
    for (let t = 0; t < 300; t++) { a = r.int(1, 12); b = r.int(1, 20); const P = a * (a + b); if (perfect === Number.isInteger(Math.sqrt(P))) break; }
    const P = a * (a + b), s = sqrtAns(P);
    return mk(T`From a point outside a circle, a tangent segment of length $t$ and a secant are drawn. The secant's outside part is ${a} and its inside part is ${b}. Find $t$.${perfect ? "" : " Give an exact answer."}`, s.ans,
      [T`$t^{2} = (\text{outside})(\text{whole}) = ${a}\cdot ${a + b}$.`, "Take the square root."],
      [T`$t^{2} = ${a}\cdot ${a + b} = ${P}$`, T`$t = \sqrt{${P}} = ${s.tex}$`], { kind, a, b }, { prompt: "t =", keypad: perfect ? undefined : "expr" });
  },
};

const circStr = (h, k, r2) => `(x-(${h}))^2+(y-(${k}))^2=${r2}`;
const circTex = (h, k, r2) => `${h ? `(${linTex(1, -h)})^{2}` : "x^{2}"} + ${k ? `(${linTex(1, -k, "y")})^{2}` : "y^{2}"} = ${r2}`;

G["g.circleEq"] = {
  lesson: T`The circle with centre $(h, k)$ and radius $r$ has equation $(x - h)^{2} + (y - k)^{2} = r^{2}$ — it says "the distance from $(x, y)$ to the centre is $r$".

If you are given the endpoints of a **diameter**, the centre is their midpoint and the radius is half their distance.

To test a point, substitute it into the left side: less than $r^{2}$ means **inside**, equal means **on** the circle, greater means **outside**.`,
  gen(r, level, params = {}) {
    const mode = params.mode || "write";
    const R = lv(level, 5, 6, 7, 8, 9);
    const h = r.int(-R, R), k = r.int(-R, R);
    if (mode === "write") {
      if (level >= 3) {
        const D = lv(level, 4, 4, 5, 6, 8), dx = 2 * r.nz(-D, D), dy = 2 * r.nz(-D, D);
        const x1 = h - dx / 2, y1 = k - dy / 2, x2 = h + dx / 2, y2 = k + dy / 2, r2 = (dx * dx + dy * dy) / 4;
        return mk(T`Write the equation of the circle that has a diameter with endpoints $(${x1}, ${y1})$ and $(${x2}, ${y2})$.`, { kind: "eq", value: circStr(h, k, r2), vars: ["x", "y"], display: M(circTex(h, k, r2)) },
          ["The centre is the midpoint of the diameter.", T`$r^{2}$ is the squared distance from the centre to an endpoint.`],
          [T`Centre: $(${h}, ${k})$.`, T`$r^{2} = (${x2} - ${paren(h)})^{2} + (${y2} - ${paren(k)})^{2} = ${r2}$.`, T`$${circTex(h, k, r2)}$`], { mode, h, k, r2 });
      }
      const rad = r.int(1, lv(level, 6, 10));
      return mk(T`Write the equation of the circle with centre $(${h}, ${k})$ and radius ${rad}.`, { kind: "eq", value: circStr(h, k, rad * rad), vars: ["x", "y"], display: M(circTex(h, k, rad * rad)) },
        [T`Use $(x - h)^{2} + (y - k)^{2} = r^{2}$.`, "Square the radius; be careful with signs."], [T`$${circTex(h, k, rad * rad)}$`], { mode, h, k, r2: rad * rad });
    }
    const rad = r.int(2, 10), r2 = rad * rad;
    const where = r.pick(["inside", "on", "outside"]);
    let px, py;
    const legs = { on: [[rad, 0], [0, rad], ...(rad === 5 ? [[3, 4], [4, 3]] : []), ...(rad === 10 ? [[6, 8], [8, 6]] : [])] };
    if (where === "on") { const [a, b] = r.pick(legs.on); px = h + a * r.sign(); py = k + b * r.sign(); }
    else { for (let t = 0; t < 200; t++) { px = h + r.int(-rad - 3, rad + 3); py = k + r.int(-rad - 3, rad + 3); const d = (px - h) ** 2 + (py - k) ** 2; if ((where === "inside" && d < r2) || (where === "outside" && d > r2)) break; } }
    const dd = (px - h) ** 2 + (py - k) ** 2;
    const actual = dd < r2 ? "inside" : dd === r2 ? "on" : "outside";
    const lab = { inside: "Inside the circle", on: "On the circle", outside: "Outside the circle" };
    return mk(T`Is the point $(${px}, ${py})$ inside, on, or outside the circle $${circTex(h, k, r2)}$?`, null,
      ["Substitute the point into the left-hand side.", T`Compare the result with $r^{2} = ${r2}$.`],
      [T`$(${px} - ${paren(h)})^{2} + (${py} - ${paren(k)})^{2} = ${(px - h) ** 2} + ${(py - k) ** 2} = ${dd}$.`, `${dd} ${dd < r2 ? "<" : dd === r2 ? "=" : ">"} ${r2}, so the point is ${actual === "on" ? "on" : actual} the circle.`],
      { mode, h, k, r2, px, py }, MC(r, lab[actual], [lab.inside, lab.on, lab.outside]));
  },
};

/* --------------------------------------------------------- right triangles */

const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41]];

G["g.pythag"] = {
  lesson: T`In a right triangle with legs $a$ and $b$ and hypotenuse $c$ (the longest side, opposite the right angle):

$$a^{2} + b^{2} = c^{2}$$

To find the hypotenuse, add the squares of the legs and take the square root. To find a leg, **subtract**: $a = \sqrt{c^{2} - b^{2}}$. Leave irrational answers as simplified square roots.`.replace("$$a^{2} + b^{2} = c^{2}$$", "$a^{2} + b^{2} = c^{2}$"),
  gen(r, level) {
    const findHyp = r.chance(0.5);
    let a, b, c2;
    if (level <= 2) { const [p, q, s] = r.pick(TRIPLES.slice(0, level === 1 ? 1 : 6)); const k = level === 1 ? r.int(1, 2) : r.int(1, 4); [a, b] = r.chance(0.5) ? [p * k, q * k] : [q * k, p * k]; c2 = (s * k) ** 2; }
    else { a = r.int(2, lv(level, 1, 1, 12, 16, 20)); b = r.int(2, lv(level, 1, 1, 12, 16, 20)); c2 = a * a + b * b; }
    if (findHyp) {
      const s = sqrtAns(c2);
      return mk(T`A right triangle has legs of length ${a} and ${b}. Find the length of the hypotenuse.${level >= 3 ? " Give an exact answer." : ""}`, s.ans,
        [T`$c^{2} = a^{2} + b^{2}$`, T`$c^{2} = ${a * a} + ${b * b}$`], [T`$c^{2} = ${a}^{2} + ${b}^{2} = ${c2}$`, T`$c = \sqrt{${c2}} = ${s.tex}$`],
        { find: "hyp", a, b }, { keypad: level >= 3 ? "expr" : undefined, visual: { type: "righttri", a: String(a), b: String(b), c: "?" } });
    }
    // find leg a given b and c (c possibly irrational at higher levels: give c as sqrt)
    const cS = sqrtAns(c2);
    const s = sqrtAns(c2 - b * b);
    return mk(T`A right triangle has a hypotenuse of length $${cS.tex}$ and one leg of length ${b}. Find the length of the other leg.${level >= 3 ? " Give an exact answer." : ""}`, s.ans,
      [T`$a^{2} = c^{2} - b^{2}$`, T`$a^{2} = ${c2} - ${b * b}$`], [T`$a^{2} = ${c2} - ${b * b} = ${c2 - b * b}$`, T`$a = ${s.tex}$`],
      { find: "leg", b, c2 }, { keypad: level >= 3 ? "expr" : undefined, visual: { type: "righttri", a: "?", b: String(b), c: cS.m === 1 ? String(cS.k) : `√${c2}` } });
  },
};

G["g.special"] = {
  lesson: T`Two right triangles have side ratios worth memorising:

- **45°-45°-90°** (isosceles right triangle): legs $s$ and $s$, hypotenuse $s\sqrt{2}$. So leg $=$ hypotenuse $\div \sqrt{2}$.
- **30°-60°-90°**: short leg $s$ (opposite 30°), long leg $s\sqrt{3}$ (opposite 60°), hypotenuse $2s$.

Find the "unit" $s$ from the side you know, then scale. Rationalise if a $\sqrt{2}$ or $\sqrt{3}$ ends up in a denominator: $\frac{8}{\sqrt{2}} = 4\sqrt{2}$.`,
  gen(r, level, params = {}) {
    const kind = params.kind || "45";
    const k = r.int(1, lv(level, 6, 8, 10, 12, 15));
    // a side is coef*sqrt(rad); q chooses whether the base unit carries a radical
    if (kind === "45") {
      const q = level <= 2 ? 1 : r.pick([1, 2]);
      const leg = [k, q], hyp = q === 2 ? [2 * k, 1] : [k, 2];
      const giveLeg = level <= 2 ? true : r.chance(0.5);
      const [g, w] = giveLeg ? [leg, hyp] : [hyp, leg];
      return mk(T`In a 45°-45°-90° triangle, the ${giveLeg ? "length of each leg" : "hypotenuse"} is $${radTex(g[0], g[1])}$. Find the ${giveLeg ? "hypotenuse" : "length of a leg"}. Give an exact answer.`, radAns(w[0], w[1]),
        [T`Hypotenuse $=$ leg $\cdot\sqrt{2}$.`, giveLeg ? T`Multiply by $\sqrt{2}$.` : T`Divide by $\sqrt{2}$ and rationalise.`],
        [giveLeg ? T`$${radTex(g[0], g[1])}\cdot\sqrt{2} = ${radTex(w[0], w[1])}$` : T`$\dfrac{${radTex(g[0], g[1])}}{\sqrt{2}} = ${radTex(w[0], w[1])}$`],
        { kind, given: giveLeg ? "leg" : "hyp", g, w }, { keypad: "expr", visual: { type: "righttri", a: giveLeg ? radTex(g[0], g[1]).replace("\\sqrt", "√").replace(/[{}]/g, "") : "", b: giveLeg ? radTex(g[0], g[1]).replace("\\sqrt", "√").replace(/[{}]/g, "") : "", c: giveLeg ? "?" : radTex(g[0], g[1]).replace("\\sqrt", "√").replace(/[{}]/g, ""), angle: { at: "A", label: "45°" } } });
    }
    const q = level <= 2 ? 1 : r.pick([1, 3]);
    const short = [k, q], long = q === 3 ? [3 * k, 1] : [k, 3], hyp = [2 * k, q];
    const roles = { short: ["short leg (opposite 30°)", short], long: ["long leg (opposite 60°)", long], hyp: ["hypotenuse", hyp] };
    const giveKey = lv(level, "short", r.pick(["short", "hyp"]), r.pick(["short", "hyp", "long"]), r.pick(["hyp", "long"]), r.pick(["long", "hyp"]));
    const askKey = r.pick(["short", "long", "hyp"].filter((x) => x !== giveKey));
    const [gName, g] = roles[giveKey], [aName, w] = roles[askKey];
    return mk(T`In a 30°-60°-90° triangle, the ${gName} is $${radTex(g[0], g[1])}$. Find the ${aName}. Give an exact answer.`, radAns(w[0], w[1]),
      [T`Sides are in the ratio $s : s\sqrt{3} : 2s$ (short : long : hypotenuse).`, T`First find the short leg $s$.`],
      [T`Short leg $s = ${radTex(short[0], short[1])}$.`, T`So the ${aName.split(" (")[0]} is $${radTex(w[0], w[1])}$.`],
      { kind, give: giveKey, ask: askKey, g, w }, { keypad: "expr" });
  },
};

const TRIG = { sin: ["opposite", "hypotenuse"], cos: ["adjacent", "hypotenuse"], tan: ["opposite", "adjacent"] };

G["g.trigRatio"] = {
  lesson: T`For an acute angle $\theta$ in a right triangle, name the sides relative to $\theta$: **opposite** (across from it), **adjacent** (next to it, not the hypotenuse) and the **hypotenuse**.

$\sin\theta = \dfrac{\text{opposite}}{\text{hypotenuse}}$, $\cos\theta = \dfrac{\text{adjacent}}{\text{hypotenuse}}$, $\tan\theta = \dfrac{\text{opposite}}{\text{adjacent}}$ (remembered as SOH-CAH-TOA).

The opposite and adjacent sides swap when you switch to the other acute angle.`,
  gen(r, level) {
    const [p, q, s] = r.pick(TRIPLES.slice(0, lv(level, 1, 2, 3, 5, 6)));
    const k = r.int(1, lv(level, 2, 3, 3, 4, 4));
    const [a, b] = r.chance(0.5) ? [p * k, q * k] : [q * k, p * k];
    const c = s * k;
    const fn = r.pick(["sin", "cos", "tan"]);
    const at = r.pick(["A", "B"]);
    // angle A is opposite leg a; angle B is opposite leg b; C is the right angle
    const opp = at === "A" ? a : b, adj = at === "A" ? b : a;
    const val = fn === "sin" ? frac(opp, c) : fn === "cos" ? frac(adj, c) : frac(opp, adj);
    const sides = { opposite: opp, adjacent: adj, hypotenuse: c };
    const fnT = "\\" + fn;
    return mk(T`In right triangle $ABC$, $\angle C = 90^{\circ}$, $BC = ${a}$, $AC = ${b}$ and $AB = ${c}$. Find $${fnT} ${at}$ as a fraction in simplest form.`, F(val),
      [T`Side $BC$ is opposite $\angle A$; side $AC$ is opposite $\angle B$; $AB$ is the hypotenuse.`, T`$${fnT} = \dfrac{\text{${TRIG[fn][0]}}}{\text{${TRIG[fn][1]}}}$`],
      [T`Relative to $\angle ${at}$: opposite $= ${opp}$, adjacent $= ${adj}$, hypotenuse $= ${c}$.`, T`$${fnT} ${at} = \dfrac{${sides[TRIG[fn][0]]}}{${sides[TRIG[fn][1]]}} = ${fTex(val)}$`],
      { a, b, c, fn, at }, { visual: { type: "righttri", a: String(a), b: String(b), c: String(c), angle: { at, label: at } } });
  },
};

const sinD = (d) => Math.sin((d * Math.PI) / 180), cosD = (d) => Math.cos((d * Math.PI) / 180), tanD = (d) => Math.tan((d * Math.PI) / 180);

G["g.trigSide"] = {
  lesson: T`To find a missing side using trigonometry:

1. Label the sides relative to the known angle: opposite, adjacent, hypotenuse.
2. Pick the ratio that links the side you **know** with the side you **want** (SOH-CAH-TOA).
3. Write the equation and solve. If the unknown is on top, multiply; if it is on the bottom, divide.

Make sure your calculator is in **degree** mode, and round only at the end.`,
  gen(r, level) {
    const th = r.int(lv(level, 20, 15, 10, 10, 5), lv(level, 70, 75, 80, 80, 85));
    const L = r.int(lv(level, 5, 5, 8, 10, 12), lv(level, 20, 30, 40, 60, 90)) + (level === 5 ? r.pick([0, 0.5]) : 0);
    const combos = [["hyp", "opp"], ["hyp", "adj"], ["adj", "opp"], ["opp", "adj"], ["opp", "hyp"], ["adj", "hyp"]];
    const [given, want] = r.pick(combos.slice(0, lv(level, 3, 4, 6, 6, 6)));
    const side = { hyp: (h) => h, opp: (h) => h * sinD(th), adj: (h) => h * cosD(th) };
    const hyp = given === "hyp" ? L : given === "opp" ? L / sinD(th) : L / cosD(th);
    const val = side[want](hyp);
    const ans = roundTo(val, 1);
    const fnName = (given === "hyp" || want === "hyp") ? ((given === "opp" || want === "opp") ? "sin" : "cos") : "tan";
    const fnT = "\\" + fnName;
    const nm = { hyp: "hypotenuse", opp: "side opposite the angle", adj: "side adjacent to the angle" };
    const eq = fnName === "sin" ? (want === "opp" ? T`x = ${fmt(L)}\sin ${th}^{\circ}` : T`x = \dfrac{${fmt(L)}}{\sin ${th}^{\circ}}`)
      : fnName === "cos" ? (want === "adj" ? T`x = ${fmt(L)}\cos ${th}^{\circ}` : T`x = \dfrac{${fmt(L)}}{\cos ${th}^{\circ}}`)
        : (want === "opp" ? T`x = ${fmt(L)}\tan ${th}^{\circ}` : T`x = \dfrac{${fmt(L)}}{\tan ${th}^{\circ}}`);
    return mk(T`In a right triangle, one acute angle is $${deg(th)}$. The ${nm[given]} is ${fmt(L)} cm. Find the ${nm[want]}, $x$. Round to the nearest tenth.`, N(ans, { tol: 0.051 }),
      [`Which ratio uses the ${nm[given].split(" ")[0]} and the ${nm[want].split(" ")[0]}?`, T`Use $${fnT}$.`, "Solve for x and round at the end."],
      [T`$${fnT} ${th}^{\circ}$ links the two sides.`, T`$${eq} \approx ${fmt(ans)}$`], { th, L, given, want }, { prompt: "x ≈", unit: "cm" });
  },
};

G["g.trigAngle"] = {
  lesson: T`To find an **angle** when you know two sides, use an **inverse** trig function:

- know opposite and hypotenuse: $\theta = \sin^{-1}\left(\dfrac{\text{opp}}{\text{hyp}}\right)$
- know adjacent and hypotenuse: $\theta = \cos^{-1}\left(\dfrac{\text{adj}}{\text{hyp}}\right)$
- know opposite and adjacent: $\theta = \tan^{-1}\left(\dfrac{\text{opp}}{\text{adj}}\right)$

Your calculator must be in degree mode.`,
  gen(r, level) {
    const fn = r.pick(level === 1 ? ["tan"] : ["sin", "cos", "tan"]);
    const R = lv(level, 12, 15, 20, 30, 50);
    let p, q;
    for (let t = 0; t < 100; t++) { p = r.int(2, R); q = r.int(2, R); if (fn === "tan" || p < q) break; }
    if (fn !== "tan" && p >= q) [p, q] = [Math.min(p, q - 1) || 1, Math.max(q, p + 1)];
    const theta = fn === "sin" ? Math.asin(p / q) : fn === "cos" ? Math.acos(p / q) : Math.atan(p / q);
    const thd = (theta * 180) / Math.PI, ans = roundTo(thd, 1);
    const words = { sin: ["opposite the angle", "hypotenuse"], cos: ["adjacent to the angle", "hypotenuse"], tan: ["opposite the angle", "adjacent to the angle"] }[fn];
    const inv = { sin: "\\sin^{-1}", cos: "\\cos^{-1}", tan: "\\tan^{-1}" }[fn];
    return mk(T`In a right triangle, the side ${words[0]} is ${p} and the ${words[1] === "hypotenuse" ? "hypotenuse" : `side ${words[1]}`} is ${q}. Find the angle $\theta$ in degrees, rounded to the nearest tenth.`, N(ans, { tol: 0.051 }),
      [`Which ratio uses these two sides?`, T`Use the inverse: $\theta = ${inv}\left(\dfrac{${p}}{${q}}\right)$.`],
      [T`$\theta = ${inv}\left(\dfrac{${p}}{${q}}\right) \approx ${fmt(ans)}^{\circ}$`], { fn, p, q }, { prompt: T`\theta \approx`, unit: "°" });
  },
};

/* --------------------------------------------------------- solids */

G["g.volume"] = {
  lesson: T`**Volume** measures the space inside a solid, in cubic units.

- Prism or cylinder: $V = Bh$ (area of the base times the height). Box: $V = lwh$; cylinder: $V = \pi r^{2}h$.
- Pyramid or cone: one third of the matching prism or cylinder: $V = \frac{1}{3}Bh$, so a cone is $\frac{1}{3}\pi r^{2}h$.
- Sphere: $V = \frac{4}{3}\pi r^{3}$.

Use the perpendicular height, and leave answers with $\pi$ exact unless told to round.`,
  gen(r, level, params = {}) {
    const solid = r.pick(params.solids || ["prism"]);
    const U = lv(level, 6, 9, 12, 15, 20);
    let V, q, steps, dims, visual, ans;
    if (solid === "prism") {
      const l = r.int(2, U), w = r.int(2, U), h = r.int(2, U);
      if (level >= 3 && r.chance(0.5)) {
        const b = r.int(2, U), th = r.int(2, U), L2 = r.int(2, U);
        V = frac(b * th * L2, 2); dims = { tri: true, b, th, L: L2 };
        q = `A triangular prism has a triangular base with base ${b} cm and height ${th} cm. The prism is ${L2} cm long. Find its volume.`;
        steps = [T`Base area $B = \frac{1}{2}\cdot ${b}\cdot ${th} = ${fmt((b * th) / 2)}$.`, T`$V = B\cdot ${L2} = ${fTex(V)}$`];
      } else {
        V = frac(l * w * h); dims = { l, w, h };
        q = `A rectangular prism measures ${l} cm by ${w} cm by ${h} cm. Find its volume.`;
        steps = [T`$V = lwh = ${l}\cdot ${w}\cdot ${h} = ${l * w * h}$`];
        visual = { type: "solid", name: "prism", dims: { l, w, h }, labels: { l: `${l}`, w: `${w}`, h: `${h}` } };
      }
      ans = F(V);
    } else if (solid === "pyramid") {
      const l = r.int(2, U), w = r.int(2, U), h = 3 * r.int(1, Math.ceil(U / 3));
      V = frac(l * w * h, 3); dims = { l, w, h };
      q = `A pyramid has a rectangular base ${l} cm by ${w} cm and a height of ${h} cm. Find its volume.`;
      steps = [T`$V = \frac{1}{3}Bh = \frac{1}{3}\cdot ${l * w}\cdot ${h} = ${fTex(V)}$`];
      visual = { type: "solid", name: "pyramid", dims: { l, w, h } }; ans = F(V);
    } else if (solid === "cylinder") {
      const rad = r.int(1, U), h = r.int(2, U);
      V = frac(rad * rad * h); dims = { r: rad, h };
      q = `A cylinder has radius ${rad} cm and height ${h} cm. Find its exact volume in terms of $\\pi$.`;
      steps = [T`$V = \pi r^{2}h = \pi\cdot ${rad}^{2}\cdot ${h} = ${piTex(V)}$`];
      visual = { type: "solid", name: "cylinder", dims: { r: rad, h }, labels: { r: `${rad}`, h: `${h}` } }; ans = piAns(V);
    } else if (solid === "cone") {
      const rad = r.int(1, U), h = r.int(2, U);
      V = frac(rad * rad * h, 3); dims = { r: rad, h };
      q = `A cone has radius ${rad} cm and height ${h} cm. Find its exact volume in terms of $\\pi$.`;
      steps = [T`$V = \frac{1}{3}\pi r^{2}h = \frac{1}{3}\pi\cdot ${rad * rad}\cdot ${h} = ${piTex(V)}$`];
      visual = { type: "solid", name: "cone", dims: { r: rad, h }, labels: { r: `${rad}`, h: `${h}` } }; ans = piAns(V);
    } else {
      const rad = r.int(1, lv(level, 6, 8, 10, 12, 15));
      const hemi = level >= 4 && r.chance(0.4);
      V = frac((hemi ? 2 : 4) * rad ** 3, 3); dims = { r: rad, hemi };
      q = `Find the exact volume of a ${hemi ? "hemisphere" : "sphere"} with radius ${rad} cm, in terms of $\\pi$.`;
      steps = [hemi ? T`$V = \frac{1}{2}\cdot\frac{4}{3}\pi r^{3} = \frac{2}{3}\pi\cdot ${rad ** 3} = ${piTex(V)}$` : T`$V = \frac{4}{3}\pi r^{3} = \frac{4}{3}\pi\cdot ${rad ** 3} = ${piTex(V)}$`];
      visual = hemi ? undefined : { type: "solid", name: "sphere", dims: { r: rad }, labels: { r: `${rad}` } }; ans = piAns(V);
    }
    return mk(q, ans, [`Use the volume formula for a ${solid}.`, solid === "pyramid" || solid === "cone" ? "Remember the factor of one third." : "Multiply the base area by the height."].concat(solid === "sphere" ? [T`$V = \frac{4}{3}\pi r^{3}$`] : []),
      [...steps, "Volume in cm³."], { solid, ...dims }, { unit: "cm³", visual, keypad: ans.kind === "expr" ? "expr" : undefined });
  },
};

G["g.surface"] = {
  lesson: T`**Surface area** is the total area of all the faces (or curved surfaces) of a solid — the amount of wrapping paper needed.

- Box: $SA = 2(lw + lh + wh)$.
- Cylinder: two circles plus the rolled-up side: $SA = 2\pi r^{2} + 2\pi rh$.
- Cone: base plus curved surface: $SA = \pi r^{2} + \pi r\ell$, where $\ell$ is the slant height.
- Square pyramid: base plus four triangles: $SA = s^{2} + 2s\ell$.
- Sphere: $SA = 4\pi r^{2}$.`,
  gen(r, level, params = {}) {
    const solid = r.pick(params.solids || ["prism"]);
    const U = lv(level, 6, 9, 12, 15, 20);
    let ans, q, steps, dims, visual;
    if (solid === "prism") {
      const l = r.int(2, U), w = r.int(2, U), h = r.int(2, U), SA = 2 * (l * w + l * h + w * h);
      ans = N(SA); dims = { l, w, h };
      q = `Find the surface area of a rectangular prism measuring ${l} cm by ${w} cm by ${h} cm.`;
      steps = [T`$SA = 2(${l}\cdot ${w} + ${l}\cdot ${h} + ${w}\cdot ${h}) = 2(${l * w + l * h + w * h}) = ${SA}$`];
      visual = { type: "solid", name: "prism", dims: { l, w, h }, labels: { l: `${l}`, w: `${w}`, h: `${h}` } };
    } else if (solid === "cylinder") {
      const rad = r.int(1, U), h = r.int(2, U), c = 2 * rad * rad + 2 * rad * h;
      ans = piAns(frac(c)); dims = { r: rad, h };
      q = `Find the exact surface area of a cylinder with radius ${rad} cm and height ${h} cm, in terms of $\\pi$.`;
      steps = [T`$SA = 2\pi r^{2} + 2\pi rh = ${2 * rad * rad}\pi + ${2 * rad * h}\pi = ${piTex(frac(c))}$`];
      visual = { type: "solid", name: "cylinder", dims: { r: rad, h }, labels: { r: `${rad}`, h: `${h}` } };
    } else if (solid === "cone") {
      const [p, s0, hyp] = r.pick(TRIPLES.slice(0, 3)), k = r.int(1, lv(level, 1, 2, 2, 3, 3));
      const rad = p * k, h = s0 * k, l = hyp * k, c = rad * rad + rad * l;
      ans = piAns(frac(c)); dims = { r: rad, h, l };
      q = `A cone has radius ${rad} cm, height ${h} cm and slant height ${l} cm. Find its exact surface area in terms of $\\pi$.`;
      steps = [T`$SA = \pi r^{2} + \pi r\ell = ${rad * rad}\pi + ${rad * l}\pi = ${piTex(frac(c))}$ (the height is not needed)`];
      visual = { type: "solid", name: "cone", dims: { r: rad, h }, labels: { r: `${rad}`, h: `${h}` } };
    } else if (solid === "pyramid") {
      const s = r.int(2, U), l = r.int(2, U) + 1, SA = s * s + 2 * s * l;
      ans = N(SA); dims = { s, l };
      q = `A square pyramid has base edges of ${s} cm and a slant height of ${l} cm. Find its surface area.`;
      steps = [T`Base: $${s}^{2} = ${s * s}$. Four triangles: $4\cdot\frac{1}{2}\cdot ${s}\cdot ${l} = ${2 * s * l}$.`, T`$SA = ${SA}$`];
      visual = { type: "solid", name: "pyramid", dims: { l: s, w: s, h: l } };
    } else {
      const rad = r.int(1, lv(level, 6, 8, 10, 14, 18));
      ans = piAns(frac(4 * rad * rad)); dims = { r: rad };
      q = `Find the exact surface area of a sphere with radius ${rad} cm, in terms of $\\pi$.`;
      steps = [T`$SA = 4\pi r^{2} = 4\pi\cdot ${rad * rad} = ${piTex(frac(4 * rad * rad))}$`];
      visual = { type: "solid", name: "sphere", dims: { r: rad }, labels: { r: `${rad}` } };
    }
    return mk(q, ans, [`List every face or surface of the ${solid}.`, "Find each area and add them."], [...steps, "Surface area in cm²."], { solid, ...dims }, { unit: "cm²", visual, keypad: ans.kind === "expr" ? "expr" : undefined });
  },
};

G["g.similarSolids"] = {
  lesson: T`If two solids are **similar** with scale factor $k$ (every length multiplied by $k$), then:

- corresponding **areas** (including surface area) are multiplied by $k^{2}$;
- corresponding **volumes** are multiplied by $k^{3}$.

Example: doubling every length makes the surface area $4$ times as large and the volume $8$ times as large.`,
  gen(r, level) {
    const kk = lv(level, frac(r.int(2, 3)), frac(r.int(2, 4)), frac(r.pick([3, 5]), 2), frac(r.pick([2, 4, 5]), 3), frac(r.pick([3, 5, 7]), r.pick([2, 4])));
    const what = r.pick(level <= 2 ? ["area", "volume"] : ["area", "volume", "backLen"]);
    if (what === "backLen") {
      const cube = fMul(fMul(kk, kk), kk);
      return mk(T`Two similar solids have volumes in the ratio $${cube.n} : ${cube.d}$. What is the ratio of their corresponding lengths? Give it as a single fraction (larger to smaller, or as given).`, F(kk),
        ["Volumes scale by k³.", T`Take the cube root of the volume ratio: $\sqrt[3]{\dfrac{${cube.n}}{${cube.d}}}$.`],
        [T`$k^{3} = \dfrac{${cube.n}}{${cube.d}}$`, T`$k = ${fTex(kk)}$`], { what, k: fStr(kk) });
    }
    const base = r.int(2, lv(level, 20, 30, 40, 60, 80)) * kk.d ** (what === "volume" ? 3 : 2);
    const mult = what === "area" ? fMul(kk, kk) : fMul(fMul(kk, kk), kk);
    const res = fMul(frac(base), mult);
    return mk(T`Two solids are similar, and the larger is a scale-up of the smaller by a factor of $${fTex(kk)}$. The smaller solid has a ${what === "area" ? "surface area" : "volume"} of ${base} ${what === "area" ? "cm²" : "cm³"}. Find the ${what === "area" ? "surface area" : "volume"} of the larger solid.`, F(res),
      [what === "area" ? T`Areas scale by $k^{2}$.` : T`Volumes scale by $k^{3}$.`, T`$k = ${fTex(kk)}$, so multiply by $${fTex(mult)}$.`],
      [T`Multiplier: $\left(${fTex(kk)}\right)^{${what === "area" ? 2 : 3}} = ${fTex(mult)}$.`, T`$${base}\cdot ${fTex(mult)} = ${fTex(res)}$`], { what, k: fStr(kk), base }, { unit: what === "area" ? "cm²" : "cm³" });
  },
};

/* --------------------------------------------------------- transformations */

const OPS = {
  T: (p, o) => [p[0] + o.dx, p[1] + o.dy],
  R90: (p) => [-p[1], p[0]], R180: (p) => [-p[0], -p[1]], R270: (p) => [p[1], -p[0]],
  Fx: (p) => [p[0], -p[1]], Fy: (p) => [-p[0], p[1]], Fyx: (p) => [p[1], p[0]], Fynx: (p) => [-p[1], -p[0]],
  Fv: (p, o) => [2 * o.h - p[0], p[1]], Fh: (p, o) => [p[0], 2 * o.k - p[1]],
  D: (p, o) => [o.cx + o.k * (p[0] - o.cx), o.cy + o.k * (p[1] - o.cy)],
};
const opText = (o) => ({
  T: () => `a translation by $(x, y) \\to (x ${o.dx < 0 ? "-" : "+"} ${Math.abs(o.dx)}, y ${o.dy < 0 ? "-" : "+"} ${Math.abs(o.dy)})$`,
  R90: () => "a rotation of 90° counterclockwise about the origin", R180: () => "a rotation of 180° about the origin", R270: () => "a rotation of 90° clockwise about the origin",
  Fx: () => "a reflection over the x-axis", Fy: () => "a reflection over the y-axis", Fyx: () => "a reflection over the line $y = x$", Fynx: () => "a reflection over the line $y = -x$",
  Fv: () => `a reflection over the line $x = ${o.h}$`, Fh: () => `a reflection over the line $y = ${o.k}$`,
  D: () => o.cx === 0 && o.cy === 0 ? `a dilation by a scale factor of $${fTex(frac(o.k))}$ centred at the origin` : `a dilation by a scale factor of $${fTex(frac(o.k))}$ centred at $(${o.cx}, ${o.cy})$`,
}[o.t])();
const opRule = { R90: T`$(x, y) \to (-y, x)$`, R180: T`$(x, y) \to (-x, -y)$`, R270: T`$(x, y) \to (y, -x)$`, Fx: T`$(x, y) \to (x, -y)$`, Fy: T`$(x, y) \to (-x, y)$`, Fyx: T`$(x, y) \to (y, x)$`, Fynx: T`$(x, y) \to (-y, -x)$` };

function randOp(r, kind, level) {
  if (kind === "translate") return { t: "T", dx: r.nz(-8, 8), dy: r.int(-8, 8) };
  if (kind === "rotate") return { t: r.pick(["R90", "R180", "R270"]) };
  if (kind === "reflect") return r.pick(lv(level, [{ t: "Fx" }, { t: "Fy" }], [{ t: "Fx" }, { t: "Fy" }, { t: "Fyx" }], [{ t: "Fyx" }, { t: "Fynx" }, { t: "Fx" }], [{ t: "Fv", h: r.nz(-4, 4) }, { t: "Fh", k: r.nz(-4, 4) }, { t: "Fynx" }], [{ t: "Fv", h: r.nz(-5, 5) }, { t: "Fh", k: r.nz(-5, 5) }]));
  const k = lv(level, r.pick([2, 3]), r.pick([2, 3, 0.5]), r.pick([0.5, 1.5, 3, 2.5]), r.pick([0.5, 1.5, 0.25, 3]), r.pick([2, 0.5, 3, 1.5]));
  return level === 5 ? { t: "D", k, cx: r.int(-3, 3), cy: r.int(-3, 3) } : { t: "D", k, cx: 0, cy: 0 };
}

G["g.transform"] = {
  lesson: T`**Transformations** move every point of a figure by the same rule:

- **Translation** (slide): add the same amounts to $x$ and $y$.
- **Reflection** (flip): over the $x$-axis $(x, y) \to (x, -y)$; over the $y$-axis $(x, y) \to (-x, y)$; over $y = x$, swap: $(y, x)$; over $y = -x$: $(-y, -x)$.
- **Rotation** about the origin: $90^{\circ}$ counterclockwise $(x, y) \to (-y, x)$; $180^{\circ}$ $(x, y) \to (-x, -y)$; $90^{\circ}$ clockwise $(x, y) \to (y, -x)$.
- **Dilation** with scale factor $k$ centred at the origin: $(x, y) \to (kx, ky)$.

For a **composition**, apply the transformations in the order given — the image of the first becomes the input to the second.`,
  gen(r, level, params = {}) {
    const kind = params.kind || "translate";
    const R = lv(level, 5, 6, 7, 8, 8);
    let ops;
    if (kind === "compose") {
      const kinds = r.sample(["translate", "rotate", "reflect", ...(level >= 4 ? ["dilate"] : [])], 2);
      ops = kinds.map((k) => randOp(r, k, Math.min(level, 4)));
      if (level === 5) ops.push(randOp(r, r.pick(["translate", "reflect", "rotate"]), 3));
    } else ops = [randOp(r, kind, level)];
    // triangle ABC; dilation-friendly coordinates
    const even = ops.some((o) => o.t === "D" && !Number.isInteger(o.k));
    const quarter = ops.some((o) => o.t === "D" && o.k === 0.25);
    const mul = quarter ? 4 : even ? 2 : 1;
    const Dop = ops.find((o) => o.t === "D");
    const lim = Math.max(1, Math.floor(R / mul));
    let shape;
    for (let t = 0; t < 200; t++) {
      shape = [0, 1, 2].map(() => [mul * r.int(-lim, lim), mul * r.int(-lim, lim)]);
      // dilation about a non-origin centre: offset from the centre so images stay on the lattice
      if (Dop && (Dop.cx || Dop.cy)) shape = shape.map((q) => [Dop.cx + q[0], Dop.cy + q[1]]);
      const [p0, p1, p2] = shape;
      if ((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]) !== 0) break;
    }
    const vi = r.int(0, 2), vname = ["A", "B", "C"][vi];
    let P = shape[vi].slice();
    const trail = [];
    for (const o of ops) { P = OPS[o.t](P, o).map((v) => v + 0); trail.push(P.slice()); }
    const desc = ops.map(opText);
    const q = ops.length === 1
      ? T`Triangle $ABC$ has vertices $A(${shape[0].join(", ")})$, $B(${shape[1].join(", ")})$ and $C(${shape[2].join(", ")})$. It is transformed by ${desc[0]}. What are the coordinates of $${vname}'$?`
      : T`Triangle $ABC$ has vertices $A(${shape[0].join(", ")})$, $B(${shape[1].join(", ")})$ and $C(${shape[2].join(", ")})$. It is transformed by ${desc.slice(0, -1).join(", then ")}, and then by ${desc[desc.length - 1]}. What are the coordinates of the final image of $${vname}$?`;
    const steps = ops.map((o, i) => T`${i === 0 ? "Apply" : "Then apply"} ${desc[i]}${opRule[o.t] ? ` (${opRule[o.t]})` : ""}: $${vname}${"'".repeat(i + 1)} = (${trail[i].map((v) => fmt(v)).join(", ")})$.`);
    return mk(q, TU(...P.map((v) => F(frac(v)))),
      [ops.length > 1 ? "Apply the transformations one at a time, in order." : "Use the rule for this transformation.", opRule[ops[0].t] ? `Rule: ${opRule[ops[0].t]}` : ops[0].t === "T" ? "Add the shifts to the coordinates." : ops[0].t === "D" ? "Multiply the distances from the centre by the scale factor." : "The image is the same distance from the mirror line, on the other side."],
      steps, { shape, ops, vi }, { visual: { type: "transform", shape }, prompt: `${vname}' =` });
  },
};

G["g.quadClassify"] = {
  lesson: T`Coordinates let you **prove** what kind of quadrilateral you have:

- Use **slopes** to test for parallel sides (equal slopes) and right angles (slopes multiply to $-1$).
- Use the **distance formula** to compare side lengths.

Then: two pairs of parallel sides make a **parallelogram**; add a right angle for a **rectangle**; add four equal sides for a **rhombus**; both for a **square**. Exactly one pair of parallel sides is a **trapezoid**. Two pairs of equal *adjacent* sides and no parallel sides make a **kite**.`,
  gen(r, level) {
    const kind = r.pick(lv(level, ["Square", "Rectangle", "Parallelogram"], ["Square", "Rectangle", "Rhombus", "Parallelogram"], ["Square", "Rectangle", "Rhombus", "Parallelogram", "Trapezoid"], ["Rhombus", "Parallelogram", "Trapezoid", "Kite", "Rectangle"], ["Square", "Rhombus", "Trapezoid", "Kite", "Rectangle", "Parallelogram"]));
    const ox = r.int(-5, 3), oy = r.int(-5, 3);
    let pts;
    const add = (p, v, k = 1) => [p[0] + k * v[0], p[1] + k * v[1]];
    for (let t = 0; t < 100; t++) {
      const u = [r.nz(-4, 4), r.int(-4, 4)];
      const P0 = [ox, oy];
      if (kind === "Square") { const v = [-u[1], u[0]]; pts = [P0, add(P0, u), add(add(P0, u), v), add(P0, v)]; }
      else if (kind === "Rectangle") { const m = r.int(2, 3); const v = [-u[1] * m, u[0] * m]; if (r.chance(0.5)) { pts = [P0, add(P0, v), add(add(P0, v), u), add(P0, u)]; } else pts = [P0, add(P0, u), add(add(P0, u), v), add(P0, v)]; }
      else if (kind === "Rhombus") { const opts = [[[3, 4], [5, 0]], [[4, 3], [0, 5]], [[1, 2], [2, 1]], [[1, 3], [3, 1]], [[2, 3], [3, 2]], [[1, 4], [4, 1]]]; const [a, b] = r.pick(opts).map((v) => [v[0] * r.sign(), v[1]]); if (a[0] * b[0] + a[1] * b[1] === 0) continue; pts = [P0, add(P0, a), add(add(P0, a), b), add(P0, b)]; }
      else if (kind === "Parallelogram") { const v = [r.int(-4, 4), r.nz(-4, 4)]; if (u[0] * v[1] - u[1] * v[0] === 0) continue; pts = [P0, add(P0, u), add(add(P0, u), v), add(P0, v)]; }
      else if (kind === "Trapezoid") { const v = [r.int(-3, 3), r.nz(-4, 4)]; const k = r.pick([2, 3]); if (u[0] * v[1] - u[1] * v[0] === 0) continue; pts = [P0, add(P0, u, k), add(add(P0, v), u), add(P0, v)]; }
      else { const a = r.int(1, 4), c = r.int(1, 6), w = r.int(1, 4); if (a === c) continue; pts = [[ox, oy + a], [ox + w, oy], [ox, oy - c], [ox - w, oy]]; }
      if (pts && classifyQuad(pts) === kind) break;
    }
    const names = ["A", "B", "C", "D"];
    const all = ["Square", "Rectangle", "Rhombus", "Parallelogram", "Trapezoid", "Kite"];
    const actual = classifyQuad(pts);
    const wrongs = r.shuffle(all.filter((k) => k !== actual)).slice(0, 4);
    return mk(T`Quadrilateral $ABCD$ has vertices ${pts.map((p, i) => M(`${names[i]}(${p[0]}, ${p[1]})`)).join(", ")}. What is the most specific name for it?`, null,
      ["Find the slope of each side to look for parallel sides and right angles.", "Use the distance formula to compare side lengths."],
      [`Slopes: ${quadSlopes(pts).join(", ")}; squared side lengths: ${quadLens(pts).join(", ")}.`, `So $ABCD$ is a ${actual.toLowerCase()}.`],
      { pts }, { ...MC(r, actual, wrongs), visual: { type: "plane", xmin: -10, xmax: 10, ymin: -10, ymax: 10, grid: true, polygons: [pts] } });
  },
};
function quadSides(p) { return [0, 1, 2, 3].map((i) => [p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1]]); }
function quadLens(p) { return quadSides(p).map(([x, y]) => x * x + y * y); }
function quadSlopes(p) { return quadSides(p).map(([x, y]) => (x === 0 ? "undefined" : fTex(frac(y, x))).replace(/^(.*)$/, (m0) => (m0 === "undefined" ? "vertical" : M(m0)))); }
function classifyQuad(p) {
  const s = quadSides(p), L = quadLens(p);
  const par = (a, b) => a[0] * b[1] - a[1] * b[0] === 0;
  const p1 = par(s[0], s[2]), p2 = par(s[1], s[3]);
  const perp = s[0][0] * s[1][0] + s[0][1] * s[1][1] === 0;
  const eq4 = L[0] === L[1] && L[1] === L[2] && L[2] === L[3];
  if (p1 && p2) return perp && eq4 ? "Square" : perp ? "Rectangle" : eq4 ? "Rhombus" : "Parallelogram";
  if (p1 || p2) return "Trapezoid";
  if ((L[0] === L[1] && L[2] === L[3]) || (L[1] === L[2] && L[3] === L[0])) return "Kite";
  return "Quadrilateral";
}

G["g.geoProb"] = {
  lesson: T`**Geometric probability** compares sizes instead of counting outcomes. If a point is chosen at random:

- on a segment: $P = \dfrac{\text{length of the favourable part}}{\text{total length}}$;
- in a region: $P = \dfrac{\text{favourable area}}{\text{total area}}$.

Simplify the fraction. When a circle is involved, the answer may contain $\pi$.`,
  gen(r, level) {
    const kind = lv(level, "seg", r.pick(["seg", "rect"]), r.pick(["rect", "tri"]), r.pick(["tri", "rect", "circ"]), r.pick(["circ", "tri"]));
    if (kind === "seg") {
      const Lt = r.int(6, lv(level, 20, 30)), a = r.int(0, Lt - 2), b = r.int(a + 1, Lt);
      const P = frac(b - a, Lt);
      return mk(T`A point is chosen at random on a number line segment from 0 to ${Lt}. What is the probability that it lies between ${a} and ${b}?`, F(P),
        ["Favourable length over total length."], [T`$\dfrac{${b} - ${a}}{${Lt}} = ${fTex(P)}$`], { kind, Lt, a, b });
    }
    if (kind === "rect" || kind === "tri") {
      const W = r.int(4, lv(level, 1, 12, 16, 20, 24)), H = r.int(4, lv(level, 1, 12, 16, 20, 24));
      const w = r.int(1, W - 1), h = r.int(1, H - 1);
      const fav = kind === "rect" ? w * h : (w * h) / 2;
      const P = frac(kind === "rect" ? w * h : w * h, kind === "rect" ? W * H : 2 * W * H);
      return mk(`A dart lands at a random point on a ${W} by ${H} rectangular board. A target ${kind === "rect" ? `rectangle measuring ${w} by ${h}` : `right triangle with legs ${w} and ${h}`} is drawn on the board. What is the probability that the dart lands in the target?`, F(P),
        ["Probability = target area ÷ board area.", kind === "tri" ? T`Triangle area $= \frac{1}{2}\cdot ${w}\cdot ${h}$.` : T`Target area $= ${w}\cdot ${h}$.`],
        [T`Target: $${fmt(fav)}$. Board: $${W * H}$.`, T`$P = \dfrac{${fmt(fav)}}{${W * H}} = ${fTex(P)}$`], { kind, W, H, w, h });
    }
    const rad = r.int(1, 6), side = 2 * rad * r.int(1, 3);
    const P = frac(rad * rad, side * side);
    return mk(T`A point is chosen at random inside a square with side ${side}. A circle of radius ${rad} lies entirely inside the square. What is the probability that the point is inside the circle? Give an exact answer.`, X(`${fS(P)}*pi`, M(piTex(P))),
      [T`Circle area $= \pi r^{2} = ${rad * rad}\pi$.`, T`Square area $= ${side * side}$.`],
      [T`$P = \dfrac{${rad * rad}\pi}{${side * side}} = ${piTex(P)}$`], { kind, rad, side }, { keypad: "expr" });
  },
};

/* ================================================================ export */

export const GENERATORS = G;

const S = (id, name, topic, std, gen, params, subject = "geometry", keywords) => ({ id: "geo-" + id, name, grade: "10", subject, topic, std, gen, ...(params ? { params } : {}), ...(keywords ? { keywords } : {}) });

export const SKILLS = [
  S("vertical-angles", "Vertical angles", "Angle relationships", "HSG.CO.C.9", "g.angPair", { kind: "vertical" }),
  S("linear-pairs", "Linear pairs", "Angle relationships", "HSG.CO.C.9", "g.angPair", { kind: "linear" }, "geometry", ["supplementary"]),
  S("complementary-angles", "Complementary angles", "Angle relationships", "7.G.B.5", "g.angPair", { kind: "comp" }),
  S("parallel-transversal", "Parallel lines and transversals", "Angle relationships", "HSG.CO.C.9", "g.angParallel"),
  S("angle-pair-names", "Name angle pairs", "Angle relationships", "HSG.CO.C.9", "g.angPairName"),
  S("angle-bisector", "Angle bisectors", "Angle relationships", "HSG.CO.A.1", "g.angBisector"),
  S("triangle-angle-sum", "Triangle angle sum", "Triangles", "HSG.CO.C.10", "g.triSum"),
  S("exterior-angle", "Exterior angle theorem", "Triangles", "HSG.CO.C.10", "g.triExt"),
  S("triangle-inequality", "Triangle inequality: can it be a triangle?", "Triangles", "HSG.CO.C.10", "g.triIneq", { mode: "can" }),
  S("triangle-third-side", "Triangle inequality: possible third side", "Triangles", "HSG.CO.C.10", "g.triIneq", { mode: "range" }),
  S("congruence-criteria", "Triangle congruence shortcuts", "Congruence", "HSG.CO.B.8", "g.congruence", null, "geometry", ["SSS", "SAS", "ASA", "AAS", "HL"]),
  S("proof-reasons", "Reasons in proofs", "Congruence", "HSG.CO.C.9", "g.proofReason", null, "geometry", ["two-column proof"]),
  S("similar-scale", "Similar triangles: missing sides", "Similarity", "HSG.SRT.B.5", "g.simScale"),
  S("similar-aa", "AA similarity", "Similarity", "HSG.SRT.A.3", "g.simAA"),
  S("side-splitter", "Triangle proportionality", "Similarity", "HSG.SRT.B.4", "g.simProp"),
  S("midpoint", "Midpoint formula", "Coordinate geometry", "HSG.GPE.B.6", "g.midpoint", { mode: "mid" }),
  S("missing-endpoint", "Find an endpoint from the midpoint", "Coordinate geometry", "HSG.GPE.B.6", "g.midpoint", { mode: "end" }),
  S("distance", "Distance formula", "Coordinate geometry", "HSG.GPE.B.7", "g.distance"),
  S("slope-parallel-perp", "Parallel and perpendicular by slope", "Coordinate geometry", "HSG.GPE.B.5", "g.slopeClassify"),
  S("partition-segment", "Partition a segment", "Coordinate geometry", "HSG.GPE.B.6", "g.partition"),
  S("quad-classify-coords", "Classify quadrilaterals by coordinates", "Coordinate geometry", "HSG.GPE.B.4", "g.quadClassify"),
  S("area-coordinates", "Area on the coordinate plane", "Coordinate geometry", "HSG.GPE.B.7", "g.areaCoord"),
  S("polygon-angle-sum", "Polygon interior angle sum", "Polygons", "HSG.CO.C.11", "g.polyAngles", { mode: "sum" }),
  S("regular-polygon-angles", "Angles of regular polygons", "Polygons", "HSG.CO.C.11", "g.polyAngles", { mode: "each" }),
  S("polygon-sides", "Number of sides from an angle", "Polygons", "HSG.CO.C.11", "g.polyAngles", { mode: "sides" }),
  S("area-polygons", "Area of polygons", "Area", "6.G.A.1", "g.areaPoly"),
  S("area-composite", "Area of composite figures", "Area", "7.G.B.6", "g.areaComposite"),
  S("circle-circumference", "Circumference", "Circles", "7.G.B.4", "g.circleMeasure", { what: "circ" }),
  S("circle-area", "Area of a circle", "Circles", "7.G.B.4", "g.circleMeasure", { what: "area" }),
  S("arc-length", "Arc length", "Circles", "HSG.C.B.5", "g.arcSector", { what: "arc" }),
  S("sector-area", "Sector area", "Circles", "HSG.C.B.5", "g.arcSector", { what: "sector" }),
  S("inscribed-angles", "Inscribed angles", "Circles", "HSG.C.A.2", "g.inscribed"),
  S("chord-secant-angles", "Angles of chords, secants and tangents", "Circles", "HSG.C.A.2", "g.circleAngles"),
  S("segment-lengths", "Segment lengths in circles", "Circles", "HSG.C.A.2", "g.circleSegments"),
  S("circle-equation", "Equation of a circle", "Circles", "HSG.GPE.A.1", "g.circleEq", { mode: "write" }),
  S("point-and-circle", "Is the point inside the circle?", "Circles", "HSG.GPE.A.1", "g.circleEq", { mode: "point" }),
  S("pythagorean", "Pythagorean theorem", "Right triangles", "8.G.B.7", "g.pythag"),
  S("special-45", "45°-45°-90° triangles", "Right triangles", "HSG.SRT.C.6", "g.special", { kind: "45" }),
  S("special-30-60", "30°-60°-90° triangles", "Right triangles", "HSG.SRT.C.6", "g.special", { kind: "30" }),
  S("trig-ratios", "Sine, cosine and tangent ratios", "Right triangle trigonometry", "HSG.SRT.C.6", "g.trigRatio", null, "trig", ["SOH CAH TOA"]),
  S("trig-missing-side", "Find a side with trigonometry", "Right triangle trigonometry", "HSG.SRT.C.8", "g.trigSide", null, "trig"),
  S("trig-missing-angle", "Find an angle with inverse trig", "Right triangle trigonometry", "HSG.SRT.C.8", "g.trigAngle", null, "trig"),
  S("volume-prisms-pyramids", "Volume of prisms and pyramids", "Solids", "HSG.GMD.A.3", "g.volume", { solids: ["prism", "pyramid"] }),
  S("volume-cylinders-cones", "Volume of cylinders and cones", "Solids", "HSG.GMD.A.3", "g.volume", { solids: ["cylinder", "cone"] }),
  S("volume-spheres", "Volume of spheres", "Solids", "HSG.GMD.A.3", "g.volume", { solids: ["sphere"] }),
  S("surface-prisms-pyramids", "Surface area of prisms and pyramids", "Solids", "7.G.B.6", "g.surface", { solids: ["prism", "pyramid"] }),
  S("surface-round-solids", "Surface area of cylinders, cones and spheres", "Solids", "HSG.GMD.A.3", "g.surface", { solids: ["cylinder", "cone", "sphere"] }),
  S("similar-solids", "Similar solids: area and volume", "Solids", "HSG.MG.A.1", "g.similarSolids"),
  S("translations", "Translations", "Transformations", "HSG.CO.A.5", "g.transform", { kind: "translate" }),
  S("reflections", "Reflections", "Transformations", "HSG.CO.A.5", "g.transform", { kind: "reflect" }),
  S("rotations", "Rotations about the origin", "Transformations", "HSG.CO.A.5", "g.transform", { kind: "rotate" }),
  S("dilations", "Dilations", "Transformations", "HSG.SRT.A.1", "g.transform", { kind: "dilate" }),
  S("compositions", "Compositions of transformations", "Transformations", "HSG.CO.A.5", "g.transform", { kind: "compose" }),
  S("geometric-probability", "Geometric probability", "Probability", "HSS.CP.A.1", "g.geoProb", null, "data"),
];
