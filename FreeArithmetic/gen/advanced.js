// FreeArithmetic: Precalculus & trigonometry (grade 12, "pc.") and Calculus (college, "c.").
// Pure procedural generators (no DOM). See engine/contract.js for the module format.
import { gcd, frac, fAdd, fSub, fMul, fDiv, fNeg, fAbs, fEq, fVal, fStr, fTex, fmt, roundTo, polyTex, polyExpr, linTex, factorial } from "../engine/num.js";

/* =============================================================== helpers */

const F = (n, d = 1) => frac(n, d);
const isInt = (q) => frac(q).d === 1;
const tidy = (s) => s.replace(/\+\s*-/g, "- ").replace(/-\s*-/g, "+ ").replace(/\s+/g, " ").trim();
// Wrap TeX in brackets when it is a sum/difference (after its first character).
const par = (t) => (/[+-]/.test(String(t).slice(1)) ? `\\left(${t}\\right)` : String(t));
const pe = (e) => `(${e})`;

function fracAns(q, extra = {}) {
  q = frac(q);
  return q.d === 1 ? { kind: "num", value: q.n, ...extra } : { kind: "frac", n: q.n, d: q.d, ...extra };
}
function numAns(v, dp = 1, extra = {}) {
  return { kind: "num", value: roundTo(v, dp), tol: 0.5 * 10 ** -dp + 1e-9, ...extra };
}
function exAns(e, t) {
  return { kind: "expr", value: e, vars: [], exact: true, noVars: true, display: `$${t}$` };
}
function fxAns(e, t, vars = ["x"], extra = {}) {
  const a = { kind: "expr", value: e, vars, ...extra };
  if (t) a.display = `$${t}$`;
  return a;
}
const intAns = (n) => ({ kind: "num", value: n });

// Multiple choice from [{key, t}] (unique keys); correct key given.
function mc(r, items, key) {
  const seen = new Set();
  const list = items.filter((it) => (seen.has(it.key) || seen.has(it.t) ? false : (seen.add(it.key), seen.add(it.t), true)));
  r.shuffle(list);
  return { choices: list.map((it) => it.t), a: { kind: "choice", index: list.findIndex((it) => it.key === key) }, keys: list.map((it) => it.key) };
}
const prob = (q, a, hints, steps, data, extra = {}) => ({ q, a, hints, steps, data, ...extra });

/* ---------------------------------------------------- angles & exact trig */

const SPECIAL = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
const NONQUAD = SPECIAL.filter((d) => d % 90 !== 0);
const mod360 = (d) => ((d % 360) + 360) % 360;
function refAng(d) { d = mod360(d); if (d <= 90) return d; if (d <= 180) return 180 - d; if (d <= 270) return d - 180; return 360 - d; }
const quadOf = (d) => { d = mod360(d); return d < 90 ? 1 : d < 180 ? 2 : d < 270 ? 3 : 4; };
const ROMAN = ["", "I", "II", "III", "IV"];

function piTex(q) {
  q = frac(q);
  if (q.n === 0) return "0";
  const s = q.n < 0 ? "-" : "", n = Math.abs(q.n);
  const num = n === 1 ? "\\pi" : `${n}\\pi`;
  return q.d === 1 ? s + num : `${s}\\frac{${num}}{${q.d}}`;
}
function piExpr(q) {
  q = frac(q);
  if (q.n === 0) return "0";
  const num = q.n === 1 ? "pi" : q.n === -1 ? "-pi" : `${q.n}*pi`;
  return q.d === 1 ? num : `${num}/${q.d}`;
}
const degPi = (deg) => frac(deg, 180);
const degTex = (deg) => `${fmt(deg)}^{\\circ}`;
const angTex = (deg, unit) => (unit === "rad" ? piTex(degPi(deg)) : degTex(deg));
const fnAt = (fn, deg, unit) => (unit === "rad" ? `\\${fn}\\left(${piTex(degPi(deg))}\\right)` : `\\${fn} ${degTex(deg)}`);

const EV = {
  "0": { e: "0", t: "0" }, "1/2": { e: "1/2", t: "\\frac{1}{2}" }, "r2/2": { e: "sqrt(2)/2", t: "\\frac{\\sqrt{2}}{2}" },
  "r3/2": { e: "sqrt(3)/2", t: "\\frac{\\sqrt{3}}{2}" }, "1": { e: "1", t: "1" }, "r3/3": { e: "sqrt(3)/3", t: "\\frac{\\sqrt{3}}{3}" },
  "r3": { e: "sqrt(3)", t: "\\sqrt{3}" }, "2": { e: "2", t: "2" }, "2r3/3": { e: "2*sqrt(3)/3", t: "\\frac{2\\sqrt{3}}{3}" },
  "r2": { e: "sqrt(2)", t: "\\sqrt{2}" },
};
const EVNUM = { "0": 0, "1/2": 0.5, "r2/2": Math.SQRT2 / 2, "r3/2": Math.sqrt(3) / 2, "1": 1, "r3/3": Math.sqrt(3) / 3, "r3": Math.sqrt(3), "2": 2, "2r3/3": 2 / Math.sqrt(3), "r2": Math.SQRT2 };
const MAG = {
  sin: { 0: "0", 30: "1/2", 45: "r2/2", 60: "r3/2", 90: "1" },
  cos: { 0: "1", 30: "r3/2", 45: "r2/2", 60: "1/2", 90: "0" },
  tan: { 0: "0", 30: "r3/3", 45: "1", 60: "r3", 90: null },
  cot: { 0: null, 30: "r3", 45: "1", 60: "r3/3", 90: "0" },
  sec: { 0: "1", 30: "2r3/3", 45: "r2", 60: "2", 90: null },
  csc: { 0: null, 30: "2", 45: "r2", 60: "2r3/3", 90: "1" },
};
const JSF = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => Math.cos(x) / Math.sin(x) };
const RECIP = { sec: "cos", csc: "sin", cot: "tan" };
// Exact value of a trig function at a special angle (degrees). null when undefined.
function exactTrig(fn, deg) {
  const ref = refAng(deg);
  const code = MAG[fn][ref];
  if (code == null) return null;
  const val = JSF[fn]((deg * Math.PI) / 180);
  const neg = code !== "0" && val < 0;
  const b = EV[code];
  return { e: neg ? `-${b.e}` : b.e, t: neg ? `-${b.t}` : b.t, v: neg ? -EVNUM[code] : EVNUM[code], code, neg };
}
const SIGNS = { 1: { sin: 1, cos: 1, tan: 1 }, 2: { sin: 1, cos: -1, tan: -1 }, 3: { sin: -1, cos: -1, tan: 1 }, 4: { sin: -1, cos: 1, tan: -1 } };
const signIn = (fn, q) => SIGNS[q][RECIP[fn] || fn];

/* ----------------------------------------------------------- surds */

// sqrt(n) = k*sqrt(m)
function surd(n) {
  let k = 1, m = n;
  for (let f = 2; f * f <= m; f++) while (m % (f * f) === 0) { m /= f * f; k *= f; }
  return { k, m };
}
// coefficient (frac) times sqrt(s): TeX and expr
function surdT(c, s) {
  c = frac(c);
  if (s === 1 || c.n === 0) return fTex(c);
  const neg = c.n < 0, n = Math.abs(c.n);
  const top = (n === 1 ? "" : n) + `\\sqrt{${s}}`;
  return (neg ? "-" : "") + (c.d === 1 ? top : `\\frac{${top}}{${c.d}}`);
}
function surdE(c, s) {
  c = frac(c);
  if (s === 1 || c.n === 0) return fStr(c);
  return `(${fStr(c)})*sqrt(${s})`;
}
// Answer for c*sqrt(s): plain number/fraction when rational.
const surdAns = (c, s) => (s === 1 || frac(c).n === 0 ? fracAns(c) : exAns(surdE(c, s), surdT(c, s)));
const sqrtAns = (n) => { const { k, m } = surd(n); return surdAns(F(k), m); };
const sqrtTex = (n) => { const { k, m } = surd(n); return surdT(F(k), m); };

/* ------------------------------------------------------ polynomials */
// Arrays of fractions, index = power (low -> high).

const pN = (arr) => arr.map((c) => frac(c));
function pTrim(p) { p = p.slice(); while (p.length > 1 && p[p.length - 1].n === 0) p.pop(); return p; }
function pAdd(a, b) { const n = Math.max(a.length, b.length), o = []; for (let i = 0; i < n; i++) o.push(fAdd(a[i] || F(0), b[i] || F(0))); return pTrim(o); }
const pScale = (a, k) => pTrim(a.map((c) => fMul(c, frac(k))));
const pSub = (a, b) => pAdd(a, pScale(b, -1));
function pMul(a, b) { const o = Array.from({ length: a.length + b.length - 1 }, () => F(0)); a.forEach((x, i) => b.forEach((y, j) => { o[i + j] = fAdd(o[i + j], fMul(x, y)); })); return pTrim(o); }
const pDer = (a) => (a.length <= 1 ? [F(0)] : pTrim(a.slice(1).map((c, i) => fMul(c, F(i + 1)))));
const pInt = (a) => pTrim([F(0), ...a.map((c, i) => fDiv(c, F(i + 1)))]);
function pEval(a, x) { x = frac(x); let s = F(0); for (let i = a.length - 1; i >= 0; i--) s = fAdd(fMul(s, x), a[i]); return s; }
const pZ = (a) => a.slice().reverse().map((c) => (c.n === 0 ? 0 : c));
const pTex = (a, v = "x") => polyTex(pZ(a), v);
const pExpr = (a, v = "x") => polyExpr(pZ(a), v);
const pDeg = (a) => pTrim(a).length - 1;
const pTerms = (a) => a.filter((c) => c.n !== 0).length;
// (x - r1)(x - r2)... times k
const pRoots = (roots, k = 1) => roots.reduce((p, rt) => pMul(p, [fNeg(frac(rt)), F(1)]), [frac(k)]);
const pLin = (a, b) => pN([b, a]); // a x + b
const pInts = (a) => a.every((c) => c.d === 1);
// (x - h) TeX for squares: "(x - 3)^{2}", "x^{2}"
const shiftTex = (v, h) => (h === 0 ? v : `(${v} ${h > 0 ? "-" : "+"} ${Math.abs(h)})`);
const shiftExpr = (v, h) => (h === 0 ? v : `(${v}-(${h}))`);
const sqTex = (v, h) => (h === 0 ? `${v}^{2}` : `${shiftTex(v, h)}^{2}`);

/* ======================================================= PRECALC & TRIG */

const PC = {};

PC["pc.degRad"] = {
  lesson: (p) => p.dir === "r2d"
    ? "A full turn is $360^{\\circ}$ and also $2\\pi$ radians, so $\\pi$ radians $= 180^{\\circ}$.\n\nTo turn radians into degrees, multiply by $\\dfrac{180^{\\circ}}{\\pi}$. The $\\pi$ cancels and you are left with a number of degrees.\n\nExample: $\\dfrac{3\\pi}{4}\\cdot\\dfrac{180^{\\circ}}{\\pi} = 3\\cdot 45^{\\circ} = 135^{\\circ}$. A handy shortcut: replace $\\pi$ by $180^{\\circ}$ and simplify."
    : "Radians measure an angle by the arc it cuts on a circle of radius 1. Half a turn is an arc of length $\\pi$, so $180^{\\circ} = \\pi$ radians.\n\nTo turn degrees into radians, multiply by $\\dfrac{\\pi}{180^{\\circ}}$ and simplify the fraction in front of $\\pi$.\n\nExample: $210^{\\circ}\\cdot\\dfrac{\\pi}{180^{\\circ}} = \\dfrac{210}{180}\\pi = \\dfrac{7\\pi}{6}$. Leave the answer as an exact multiple of $\\pi$.",
  gen(r, level, p) {
    let deg = 0;
    for (let i = 0; i < 40 && deg === 0; i++) {
      if (level === 1) deg = r.pick([30, 45, 60, 90, 120, 135, 150, 180]);
      else if (level === 2) deg = r.pick([...SPECIAL.slice(1), 360]);
      else if (level === 3) deg = 15 * r.int(1, 24);
      else if (level === 4) deg = 15 * r.nz(-24, 48);
      else deg = 5 * r.nz(-144, 144);
      if (level === 5 && deg % 15 === 0 && r.chance(0.7)) deg = 0;
    }
    const q = degPi(deg);
    const g = gcd(Math.abs(deg), 180);
    if (p.dir === "r2d") {
      return prob(`Convert $${piTex(q)}$ radians to degrees.`, { kind: "num", value: deg, unit: "°" },
        ["$\\pi$ radians is the same angle as $180^{\\circ}$.", `Multiply by $\\frac{180^{\\circ}}{\\pi}$: $${piTex(q)}\\cdot\\frac{180^{\\circ}}{\\pi}$.`],
        [`Multiply by $\\frac{180^{\\circ}}{\\pi}$ so the $\\pi$ cancels: $${piTex(q)}\\cdot\\frac{180^{\\circ}}{\\pi} = ${fTex(q)}\\cdot 180^{\\circ}$.`, `$${fTex(q)}\\times 180 = ${deg}$, so the angle is $${degTex(deg)}$.`],
        { deg, dir: "r2d" }, { unit: "°" });
    }
    return prob(`Convert $${degTex(deg)}$ to radians. Give an exact answer in terms of $\\pi$.`, exAns(piExpr(q), piTex(q)),
      ["Multiply the degree measure by $\\frac{\\pi}{180^{\\circ}}$.", `Simplify $\\frac{${deg}}{180}$ by dividing top and bottom by ${g}.`],
      [`$${degTex(deg)}\\times\\frac{\\pi}{180^{\\circ}} = \\frac{${deg}}{180}\\pi$.`, `Divide top and bottom by ${g}: $\\frac{${deg}}{180} = ${fTex(q)}$.`, `So $${degTex(deg)} = ${piTex(q)}$ radians.`],
      { deg, dir: "d2r" });
  },
};

PC["pc.coterminal"] = {
  lesson: "Angles are **coterminal** when they end in the same place after turning from the positive $x$-axis. Adding or subtracting a full turn ($360^{\\circ}$, or $2\\pi$ radians) gives a coterminal angle.\n\nTo find the coterminal angle in $[0^{\\circ}, 360^{\\circ})$, add or subtract $360^{\\circ}$ as many times as needed until the angle lands in that range.\n\nExample: $-500^{\\circ} + 2(360^{\\circ}) = 220^{\\circ}$. In radians the same idea uses $2\\pi$: $\\frac{17\\pi}{6} - 2\\pi = \\frac{5\\pi}{6}$.",
  gen(r, level) {
    const unit = level >= 4 ? "rad" : "deg";
    let deg = 0;
    for (let i = 0; i < 50; i++) {
      if (level === 1) deg = 10 * r.int(1, 35) + (r.chance() ? 360 : -360);
      else if (level === 2) deg = r.int(1, 359) + r.pick([360, -360]);
      else if (level === 3) deg = r.int(1, 359) + 360 * r.pick([-3, -2, 2, 3]);
      else if (level === 4) deg = r.pick([30, 45, 60, 90, 120, 135, 150, 210, 225, 240, 270, 300, 315, 330]) + 360 * r.pick([-1, 1, 2]);
      else deg = 15 * r.int(1, 23) + 360 * r.pick([-4, -3, -2, 2, 3, 4]);
      if (deg < 0 || deg >= 360) break;
    }
    const ans = mod360(deg);
    const k = (ans - deg) / 360;
    const turn = unit === "rad" ? "2\\pi" : "360^{\\circ}";
    const op = k > 0 ? `add $${turn}$ ${k === 1 ? "once" : `${k} times`}` : `subtract $${turn}$ ${-k === 1 ? "once" : `${-k} times`}`;
    const range = unit === "rad" ? "$[0, 2\\pi)$" : "$[0^{\\circ}, 360^{\\circ})$";
    const a = unit === "rad" ? exAns(piExpr(degPi(ans)), piTex(degPi(ans))) : { kind: "num", value: ans, unit: "°" };
    return prob(`Find the angle in ${range} that is coterminal with $${angTex(deg, unit)}$.${unit === "rad" ? " Give an exact answer." : ""}`, a,
      [`Coterminal angles differ by whole turns of $${turn}$.`, `The angle is ${deg < 0 ? "negative" : "too large"}, so ${op}.`],
      [`$${angTex(deg, unit)}$ is not in ${range}, so ${op}.`, `$${angTex(deg, unit)} ${k > 0 ? "+" : "-"} ${Math.abs(k) === 1 ? "" : Math.abs(k) + "("}${turn}${Math.abs(k) === 1 ? "" : ")"} = ${angTex(ans, unit)}$.`, `The coterminal angle is $${angTex(ans, unit)}$.`],
      { deg, unit }, unit === "deg" ? { unit: "°" } : {});
  },
};

PC["pc.refAngle"] = {
  lesson: "The **reference angle** of $\\theta$ is the acute angle between the terminal side of $\\theta$ and the $x$-axis. It is always between $0^{\\circ}$ and $90^{\\circ}$.\n\nFirst find a coterminal angle in $[0^{\\circ}, 360^{\\circ})$. Then use the quadrant: in quadrant I it is $\\theta$ itself; in II it is $180^{\\circ} - \\theta$; in III it is $\\theta - 180^{\\circ}$; in IV it is $360^{\\circ} - \\theta$.\n\nIn radians replace $180^{\\circ}$ by $\\pi$ and $360^{\\circ}$ by $2\\pi$. Reference angles let you find trig values anywhere on the circle from the first-quadrant values.",
  gen(r, level) {
    const unit = level >= 4 ? "rad" : "deg";
    let deg;
    for (let i = 0; i < 50; i++) {
      if (level === 1) deg = 5 * r.int(19, 71);
      else if (level === 2) deg = r.int(1, 359);
      else if (level === 3) deg = r.int(1, 359) + 360 * r.pick([-2, -1, 1]);
      else if (level === 4) deg = r.pick(NONQUAD);
      else deg = r.pick([...NONQUAD, 15, 75, 105, 165, 195, 255, 285, 345]) + 360 * r.pick([-2, -1, 1, 2]);
      if (deg % 90 !== 0) break;
    }
    const m = mod360(deg), q = quadOf(m), ref = refAng(m);
    const T = (d) => angTex(d, unit);
    const full = unit === "rad" ? "2\\pi" : "360^{\\circ}", half = unit === "rad" ? "\\pi" : "180^{\\circ}";
    const rule = q === 1 ? `${T(m)}` : q === 2 ? `${half} - ${T(m)}` : q === 3 ? `${T(m)} - ${half}` : `${full} - ${T(m)}`;
    const steps = [];
    if (m !== deg) steps.push(`First find a coterminal angle: $${T(deg)}$ is coterminal with $${T(m)}$.`);
    steps.push(`$${T(m)}$ lies in quadrant ${ROMAN[q]}.`, `Reference angle $= ${rule} = ${T(ref)}$.`);
    const a = unit === "rad" ? exAns(piExpr(degPi(ref)), piTex(degPi(ref))) : { kind: "num", value: ref, unit: "°" };
    return prob(`Find the reference angle of $${T(deg)}$.${unit === "rad" ? " Give an exact answer in radians." : ""}`, a,
      [m !== deg ? `Start by adding or subtracting $${full}$ to get an angle between $0$ and $${full}$.` : "Decide which quadrant the angle is in.", `Measure the acute angle back to the nearest part of the $x$-axis.`],
      steps, { deg, unit }, { visual: { type: "unitcircle", angle: m, show: "point" }, ...(unit === "deg" ? { unit: "°" } : {}) });
  },
};

PC["pc.unitCircle"] = {
  lesson: (p) => (p.recip
    ? "The reciprocal functions are $\\sec\\theta = \\dfrac{1}{\\cos\\theta}$, $\\csc\\theta = \\dfrac{1}{\\sin\\theta}$ and $\\cot\\theta = \\dfrac{\\cos\\theta}{\\sin\\theta}$.\n\nFind the sine or cosine first, then flip it. Rationalise: $\\dfrac{1}{\\frac{\\sqrt{3}}{2}} = \\dfrac{2}{\\sqrt{3}} = \\dfrac{2\\sqrt{3}}{3}$.\n\nWhen the value being flipped is $0$ the reciprocal does not exist (for example $\\sec 90^{\\circ}$)."
    : "On the unit circle the point at angle $\\theta$ is $(\\cos\\theta, \\sin\\theta)$, and $\\tan\\theta = \\dfrac{\\sin\\theta}{\\cos\\theta}$.\n\nMemorise the first quadrant: $30^{\\circ}$ gives $\\left(\\frac{\\sqrt{3}}{2}, \\frac{1}{2}\\right)$, $45^{\\circ}$ gives $\\left(\\frac{\\sqrt{2}}{2}, \\frac{\\sqrt{2}}{2}\\right)$, $60^{\\circ}$ gives $\\left(\\frac{1}{2}, \\frac{\\sqrt{3}}{2}\\right)$.\n\nFor any other angle, use its reference angle for the size of the value and its quadrant for the sign: sine is positive in I and II, cosine in I and IV, tangent in I and III.")
    + (p.unit === "rad" ? "\n\nIn radians: $\\frac{\\pi}{6} = 30^{\\circ}$, $\\frac{\\pi}{4} = 45^{\\circ}$, $\\frac{\\pi}{3} = 60^{\\circ}$, $\\frac{\\pi}{2} = 90^{\\circ}$." : ""),
  gen(r, level, p) {
    const unit = p.unit || "deg";
    const fns = p.recip ? ["sec", "csc", "cot"] : level <= 2 ? ["sin", "cos"] : ["sin", "cos", "tan"];
    let deg = 30, fn = "sin", v = null;
    for (let i = 0; i < 60 && !v; i++) {
      fn = r.pick(fns);
      if (level === 1) deg = r.pick([0, 30, 45, 60, 90].filter((d) => !p.recip || (d !== 0 && d !== 90) || r.chance(0.2)));
      else if (level === 2) deg = r.pick(SPECIAL);
      else if (level === 3) deg = r.pick([...NONQUAD, ...NONQUAD, 90, 180, 270, 360]);
      else if (level === 4) deg = r.pick(NONQUAD) + 360 * r.pick([-1, 1]);
      else deg = r.pick(NONQUAD) * r.sign() + 360 * r.pick([-1, 0, 1]);
      if (unit === "rad" && level === 1 && deg === 0) continue;
      v = exactTrig(fn, deg);
    }
    const m = mod360(deg), ref = refAng(m), q = quadOf(m);
    const base = RECIP[fn] || fn;
    const steps = [];
    if (m !== deg) steps.push(`$${angTex(deg, unit)}$ is coterminal with $${angTex(m, unit)}$ (add or subtract full turns).`);
    if (m % 90 === 0) steps.push(`$${angTex(m, unit)}$ is on an axis: the unit-circle point is $(${Math.round(Math.cos((m * Math.PI) / 180))}, ${Math.round(Math.sin((m * Math.PI) / 180))})$.`);
    else steps.push(`$${angTex(m, unit)}$ is in quadrant ${ROMAN[q]} with reference angle $${angTex(ref, unit)}$, where $${base === "tan" ? "\\tan" : "\\" + base}$ is ${signIn(base, q) > 0 ? "positive" : "negative"}.`);
    if (p.recip) {
      const A = angTex(m, unit);
      if (fn === "cot") steps.push(`$\\cos ${A} = ${exactTrig("cos", m).t}$ and $\\sin ${A} = ${exactTrig("sin", m).t}$, so $\\cot ${A} = \\frac{\\cos ${A}}{\\sin ${A}}$.`);
      else steps.push(`$\\${base} ${A} = ${exactTrig(base, m).t}$, so $\\${fn} ${A} = \\frac{1}{\\${base} ${A}}$.`);
    }
    steps.push(`$${fnAt(fn, deg, unit)} = ${v.t}$.`);
    return prob(`Find the exact value of $${fnAt(fn, deg, unit)}$.`, exAns(v.e, v.t),
      [m !== deg ? "First find a coterminal angle between $0$ and one full turn." : `Locate the angle on the unit circle and find its reference angle.`,
        p.recip ? `Find $\\${base}$ of the angle first, then take the reciprocal.` : `Use the first-quadrant value for the reference angle, then attach the sign for quadrant ${ROMAN[q]}.`],
      steps, { fn, deg, unit }, { visual: { type: "unitcircle", angle: m, show: "point" } });
  },
};

PC["pc.quadrantSigns"] = {
  lesson: "The signs of the trig functions depend only on the quadrant, because $\\cos\\theta$ is the $x$-coordinate and $\\sin\\theta$ the $y$-coordinate of the point on the unit circle.\n\nQuadrant I: all positive. Quadrant II: only sine (and cosecant) positive. Quadrant III: only tangent (and cotangent) positive. Quadrant IV: only cosine (and secant) positive.\n\nA reciprocal always has the same sign as the function it flips, and tangent is positive exactly when sine and cosine have the same sign.",
  gen(r, level) {
    const T = (fn) => `\\${fn}\\theta`;
    if (level <= 2) {
      const quad = r.int(1, 4);
      let conds;
      if (level === 1) conds = ["sin", "cos"];
      else conds = r.shuffle(["tan", r.pick(["sin", "cos"])]);
      const cs = conds.map((fn) => ({ fn, sign: signIn(fn, quad) }));
      const text = cs.map((c) => `$${T(c.fn)} ${c.sign > 0 ? ">" : "<"} 0$`).join(" and ");
      const m = mc(r, [1, 2, 3, 4].map((k) => ({ key: k, t: `Quadrant ${ROMAN[k]}` })), quad);
      return prob(`${text}. In which quadrant does the terminal side of $\\theta$ lie?`, m.a,
        ["Sine is the $y$-coordinate and cosine the $x$-coordinate on the unit circle.", "Tangent is positive when sine and cosine have the same sign."],
        [...cs.map((c) => `$${T(c.fn)} ${c.sign > 0 ? ">" : "<"} 0$ in quadrants ${[1, 2, 3, 4].filter((k) => signIn(c.fn, k) === c.sign).map((k) => ROMAN[k]).join(" and ")}.`), `Both conditions hold only in quadrant ${ROMAN[quad]}.`],
        { form: "quad", quad, conds: cs, options: m.keys }, { choices: m.choices });
    }
    const quad = r.int(2, 4);
    const pos = { 2: ["sin", "csc"], 3: ["tan", "cot"], 4: ["cos", "sec"] }[quad];
    const neg = ["sin", "cos", "tan", "csc", "sec", "cot"].filter((f) => !pos.includes(f));
    const right = level === 3 ? pos[0] : r.pick(pos);
    const wrong = level === 3 ? r.sample(neg.filter((f) => ["sin", "cos", "tan", "sec", "csc"].includes(f)), 3) : r.sample(neg, 3);
    let where = `$\\theta$ lies in quadrant ${ROMAN[quad]}`, angle = null, angStep = "";
    if (level === 5) {
      angle = r.pick(NONQUAD.filter((d) => quadOf(d) === quad));
      if (r.chance()) angle -= 360;
      const A = r.chance() ? (d) => degTex(d) : (d) => piTex(degPi(d));
      where = `$\\theta = ${A(angle)}$`;
      const span = `$${A(90 * (quad - 1))}$ and $${A(90 * quad)}$`;
      angStep = angle < 0
        ? `$${A(angle)}$ is coterminal with $${A(angle + 360)}$ (add one full turn), which lies between ${span}, so $\\theta$ is in quadrant ${ROMAN[quad]}.`
        : `$${A(angle)}$ lies between ${span}, so $\\theta$ is in quadrant ${ROMAN[quad]}.`;
    }
    const m = mc(r, [right, ...wrong].map((f) => ({ key: f, t: `$${T(f)}$` })), right);
    return prob(`${where}. Which of these is **positive**?`, m.a,
      [angle != null ? `Find the quadrant of $\\theta$ first (add $360^{\\circ}$ if it is negative).` : "Think about the signs of $x$ and $y$ in that quadrant.", "Reciprocal functions share the sign of the function they flip."],
      [angle != null ? angStep : `In quadrant ${ROMAN[quad]}, $x ${quad === 4 ? ">" : "<"} 0$ and $y ${quad === 2 ? ">" : "<"} 0$.`, `So the positive functions there are $${T(pos[0])}$ and $${T(pos[1])}$; the rest are negative.`, `The answer is $${T(right)}$.`],
      { form: "pos", quad, angle, options: m.keys }, { choices: m.choices });
  },
};

PC["pc.trigGraph"] = {
  lesson: (p) => "For $y = A\\sin(B(x - C)) + D$ or $y = A\\cos(B(x - C)) + D$ with $B > 0$:\n\n**Amplitude** $= |A|$, half the distance from the lowest to the highest point. **Period** $= \\dfrac{2\\pi}{B}$, the length of one full cycle.\n\n**Phase shift** $= C$: the graph moves $C$ units right (left if $C$ is negative). **Midline** $y = D$: the horizontal line halfway between the maximum and the minimum.\n\n" + (p.ask === "phaseMid" ? "If the inside is written as $Bx - c$, factor out $B$ first: $Bx - c = B\\left(x - \\frac{c}{B}\\right)$, so the phase shift is $\\frac{c}{B}$, not $c$." : "A negative $A$ flips the graph upside down but does not change the amplitude; only the size of $A$ matters."),
  gen(r, level, p) {
    const ask = p.ask === "phaseMid" ? (level === 1 ? "mid" : r.chance(0.65) ? "phase" : "mid") : r.chance() ? "amp" : "period";
    const fn = r.pick(["sin", "cos"]);
    let A = r.int(1, 5) * (level >= 2 ? r.sign() : 1);
    if (A === 1 && level >= 2) A = r.pick([2, -3, 4]);
    let Bq = F(r.int(1, 4)), Bpi = false;
    if (level >= 2 && r.chance(0.4)) Bq = r.pick([F(1, 2), F(1, 3), F(2, 3), F(3, 2)]);
    if (level >= 4 && r.chance(0.4)) { Bpi = true; Bq = r.pick([F(1), F(2), F(1, 2), F(1, 3), F(1, 4)]); }
    let D = level >= 2 || ask === "mid" ? r.nz(-5, 5) : 0;
    let Cq = F(0);
    const wantPhase = p.ask === "phaseMid" ? level >= 2 : level >= 3;
    if (wantPhase) Cq = Bpi ? r.pick([F(1), F(-1), F(1, 2), F(-1, 2), F(2), F(1, 3), F(-3, 2)]) : r.pick([F(1, 4), F(-1, 4), F(1, 2), F(-1, 3), F(1, 6), F(-1, 6), F(1, 3), F(-1, 2), F(2, 3)]);
    if (p.ask === "phaseMid" && level === 2) Bq = F(1), Bpi = false, Cq = r.pick([F(1, 4), F(-1, 4), F(1, 3), F(-1, 6), F(1, 2), F(-1, 2)]);
    const expanded = (p.ask === "phaseMid" && level >= 4) || (p.ask !== "phaseMid" && level === 5);
    // TeX pieces
    const BT = Bpi ? (Bq.n === 1 && Bq.d === 1 ? "\\pi" : Bq.d === 1 ? `${Bq.n}\\pi` : `\\frac{${Bq.n === 1 ? "" : Bq.n}\\pi}{${Bq.d}}`) : (Bq.d === 1 ? (Bq.n === 1 ? "" : String(Bq.n)) : fTex(Bq));
    const CT = Bpi ? fTex(fAbs(Cq)) : piTex(fAbs(Cq));
    let arg;
    const BTx = /[a-z]$/i.test(BT) ? `${BT} x` : `${BT}x`; // "2\\pi x", never the unknown command "2\\pix"
    if (Cq.n === 0) arg = BTx;
    else if (expanded) { const BC = fMul(Bq, Cq); arg = `${BTx} ${BC.n > 0 ? "-" : "+"} ${piTex(fAbs(BC))}`; }
    else if (Bq.n === 1 && Bq.d === 1 && !Bpi) arg = `x ${Cq.n > 0 ? "-" : "+"} ${CT}`;
    else arg = `${BT}\\left(x ${Cq.n > 0 ? "-" : "+"} ${CT}\\right)`;
    const Atex = A === 1 ? "" : A === -1 ? "-" : String(A);
    const eqT = `y = ${Atex}\\${fn}\\left(${arg}\\right)${D ? (D > 0 ? ` + ${D}` : ` - ${-D}`) : ""}`;
    const Be = Bpi ? `(${fStr(Bq)})*pi` : `(${fStr(Bq)})`, Ce = Bpi ? `(${fStr(Cq)})` : `(${fStr(Cq)})*pi`;
    const f = `${A}*${fn}(${Be}*(x-${Ce}))+(${D})`;
    const periodQ = fDiv(F(2), Bq); // times pi unless Bpi
    let a, q, hints, steps;
    const Bshow = Bpi ? BT || "\\pi" : BT || "1";
    if (ask === "amp") {
      q = `Find the amplitude of $${eqT}$.`; a = intAns(Math.abs(A));
      hints = ["The amplitude is the size of the number multiplying the sine or cosine.", "Ignore its sign."];
      steps = [`Here $A = ${A}$.`, `Amplitude $= |A| = ${Math.abs(A)}$.`];
    } else if (ask === "period") {
      q = `Find the period of $${eqT}$.${Bpi ? "" : " Give an exact answer."}`;
      a = Bpi ? fracAns(periodQ) : exAns(piExpr(periodQ), piTex(periodQ));
      const pt = Bpi ? fTex(periodQ) : piTex(periodQ);
      hints = ["Period $= \\frac{2\\pi}{B}$, where $B$ multiplies $x$.", expanded || Cq.n ? "Shifts and the outside numbers do not affect the period." : `Here $B = ${Bshow}$.`];
      steps = [`The coefficient of $x$ is $B = ${Bshow}$.`, `Period $= \\frac{2\\pi}{${Bshow}} = ${pt}$.`];
    } else if (ask === "phase") {
      q = `Find the phase shift of $${eqT}$. Give a signed exact value (positive means a shift to the right).`;
      a = Bpi ? fracAns(Cq) : exAns(piExpr(Cq), piTex(Cq));
      const ct = Bpi ? fTex(Cq) : piTex(Cq);
      hints = [expanded ? "Factor the coefficient of $x$ out of the inside of the bracket." : "Write the inside as $B(x - C)$ and read off $C$.", "$x - C$ means a shift right by $C$; $x + C$ means a shift left."];
      steps = expanded ? [`Factor out $B = ${Bshow}$: $${arg} = ${BT || ""}\\left(x ${Cq.n > 0 ? "-" : "+"} ${CT}\\right)$.`, `So $C = ${ct}$: the phase shift is $${ct}$ (${Cq.n > 0 ? "right" : "left"}).`]
        : [`The inside is $${arg}$, which has the form $B(x - C)$ with $C = ${ct}$.`, `Phase shift $= ${ct}$ (${Cq.n > 0 ? "right" : "left"}).`];
    } else {
      q = `Find the equation of the midline of $${eqT}$.`; a = { kind: "eq", value: `y=${D}`, vars: ["x", "y"], display: `$y = ${D}$` };
      hints = ["The midline is halfway between the maximum and minimum values.", "It is $y = D$, the number added on the outside."];
      steps = [`Maximum $= ${D} + ${Math.abs(A)} = ${D + Math.abs(A)}$, minimum $= ${D} - ${Math.abs(A)} = ${D - Math.abs(A)}$.`, `Midline: $y = \\frac{${D + Math.abs(A)} + (${D - Math.abs(A)})}{2} = ${D}$, so $y = ${D}$.`];
    }
    const extra = {};
    if (level <= 2) {
      const span = Bpi ? 2 * fVal(periodQ) : 2 * Math.PI * fVal(periodQ);
      extra.visual = { type: "plane", xmin: -Math.ceil(span), xmax: Math.ceil(span), ymin: D - Math.abs(A) - 1, ymax: D + Math.abs(A) + 1, grid: true, fns: [f] };
    }
    return prob(q, a, hints, steps, { fn, A, B: fVal(Bq), Bpi, C: fVal(Cq), D, ask, f }, extra);
  },
};

const INV = {
  asin: { fn: "sin", name: "\\arcsin", alt: "\\sin^{-1}", ref: { "0": 0, "1/2": 30, "r2/2": 45, "r3/2": 60, "1": 90 }, range: "[-\\frac{\\pi}{2}, \\frac{\\pi}{2}]" },
  acos: { fn: "cos", name: "\\arccos", alt: "\\cos^{-1}", ref: { "1": 0, "r3/2": 30, "r2/2": 45, "1/2": 60, "0": 90 }, range: "[0, \\pi]" },
  atan: { fn: "tan", name: "\\arctan", alt: "\\tan^{-1}", ref: { "0": 0, "r3/3": 30, "1": 45, "r3": 60 }, range: "(-\\frac{\\pi}{2}, \\frac{\\pi}{2})" },
};
function invDeg(inv, code, neg) {
  const ref = INV[inv].ref[code];
  if (!neg) return ref;
  return inv === "acos" ? 180 - ref : -ref;
}

PC["pc.inverseTrig"] = {
  lesson: "An inverse trig function returns an **angle**. To make the answer unique each one has a restricted output range (its principal values).\n\n$\\arcsin x$ gives an angle in $\\left[-\\frac{\\pi}{2}, \\frac{\\pi}{2}\\right]$, $\\arccos x$ gives an angle in $[0, \\pi]$, and $\\arctan x$ gives an angle in $\\left(-\\frac{\\pi}{2}, \\frac{\\pi}{2}\\right)$.\n\nSo $\\arcsin\\left(-\\frac{1}{2}\\right) = -\\frac{\\pi}{6}$ (not $\\frac{7\\pi}{6}$), while $\\arccos\\left(-\\frac{1}{2}\\right) = \\frac{2\\pi}{3}$.\n\nCareful with compositions: $\\arcsin(\\sin\\theta) = \\theta$ only when $\\theta$ is already in the range of arcsin.",
  gen(r, level) {
    let inv, code, neg = false, theta = null;
    const pos = ["1/2", "r2/2", "r3/2"];
    if (level <= 4) {
      inv = level === 1 ? r.pick(["asin", "acos"]) : r.pick(["asin", "acos", "atan"]);
      const codes = inv === "atan" ? (level === 2 ? ["1", "r3", "r3/3", "0"] : ["1", "r3", "r3/3"]) : level === 1 ? pos : level === 2 ? [...pos, "0", "1"] : [...pos, "1"];
      code = r.pick(codes);
      neg = level >= 3 && code !== "0" && r.chance(0.6);
    } else {
      inv = r.pick(["asin", "acos", "atan"]);
      const ok = (d) => { const res = exactTrig(INV[inv].fn, d); if (!res || res.code === "0") return false; const out = invDeg(inv, res.code, res.neg); return mod360(out) !== mod360(d) || d >= 360 || d < -180; };
      const cands = [...NONQUAD, ...NONQUAD.map((d) => d - 360)].filter(ok);
      theta = r.pick(cands);
      const res = exactTrig(INV[inv].fn, theta);
      code = res.code; neg = res.neg;
    }
    const outDeg = invDeg(inv, code, neg);
    const I = INV[inv];
    const name = level >= 4 && r.chance() ? I.alt : I.name;
    const valT = (neg ? "-" : "") + EV[code].t;
    const x = (neg ? -1 : 1) * EVNUM[code];
    const ansT = piTex(degPi(outDeg));
    let q, steps;
    if (theta == null) {
      q = `Find the exact value of $${name}\\left(${valT}\\right)$ in radians.`;
      steps = [`We need the angle in $${I.range}$ whose ${I.fn === "sin" ? "sine" : I.fn === "cos" ? "cosine" : "tangent"} is $${valT}$.`, `The first-quadrant angle with value $${EV[code].t}$ is $${piTex(degPi(I.ref[code]))}$.`];
      if (neg) steps.push(inv === "acos" ? `For a negative input arccos lands in quadrant II: $\\pi - ${piTex(degPi(I.ref[code]))} = ${ansT}$.` : `For a negative input the angle is in quadrant IV, taken as a negative angle: $${ansT}$.`);
      steps.push(`$${name}\\left(${valT}\\right) = ${ansT}$.`);
    } else {
      const tT = piTex(degPi(theta));
      q = `Find the exact value of $${name}\\left(\\${I.fn}\\left(${tT}\\right)\\right)$.`;
      steps = [`First evaluate the inside: $\\${I.fn}\\left(${tT}\\right) = ${valT}$.`, `$${tT}$ is not in the range $${I.range}$, so the answer is not simply $${tT}$.`, `The angle in $${I.range}$ with ${I.fn} equal to $${valT}$ is $${ansT}$.`];
    }
    return prob(q, exAns(piExpr(degPi(outDeg)), ansT),
      [`Remember the output range of ${I.name}: $${I.range}$.`, theta == null ? `Which special angle has ${I.fn} equal to $${EV[code].t}$?` : "Work from the inside out."],
      steps, { inv, x, theta });
  },
};

const SIDE_NAME = { opp: "the side opposite $\\theta$", adj: "the side adjacent to $\\theta$", hyp: "the hypotenuse" };
PC["pc.rightTri"] = {
  lesson: "In a right triangle with acute angle $\\theta$: $\\sin\\theta = \\dfrac{\\text{opposite}}{\\text{hypotenuse}}$, $\\cos\\theta = \\dfrac{\\text{adjacent}}{\\text{hypotenuse}}$, $\\tan\\theta = \\dfrac{\\text{opposite}}{\\text{adjacent}}$.\n\nTo find a side, pick the ratio that links the side you know with the side you want, write the equation, and solve. If the unknown ends up in the denominator, multiply both sides by it and then divide.\n\nTo find an angle from two sides, form the ratio and use an inverse function: $\\theta = \\tan^{-1}\\left(\\frac{\\text{opp}}{\\text{adj}}\\right)$, and so on. Make sure your calculator is in degree mode.",
  gen(r, level) {
    const dec = level === 5 && r.chance(0.6);
    const val = (lo, hi) => (dec ? roundTo(r.float(lo, hi), 1) : r.int(lo, hi));
    const ratio = { "opp/hyp": "sin", "adj/hyp": "cos", "opp/adj": "tan" };
    if (level === 4 || (level === 5 && r.chance(0.35))) {
      const pair = r.pick([["opp", "hyp"], ["adj", "hyp"], ["opp", "adj"]]);
      const s = {};
      if (pair[1] === "hyp") { s.hyp = val(8, 30); s[pair[0]] = dec ? roundTo(r.float(2, s.hyp - 1), 1) : r.int(2, s.hyp - 1); }
      else { s.opp = val(3, 25); s.adj = val(3, 25); }
      const fn = ratio[pair.join("/")];
      const ang = (Math[`a${fn}`](s[pair[0]] / s[pair[1]]) * 180) / Math.PI;
      const vis = { type: "righttri", a: s.opp != null ? fmt(s.opp) : "", b: s.adj != null ? fmt(s.adj) : "", c: s.hyp != null ? fmt(s.hyp) : "", angle: { at: "A", label: "θ" } };
      return prob(`In a right triangle, ${SIDE_NAME[pair[0]]} is ${fmt(s[pair[0]])} and ${SIDE_NAME[pair[1]]} is ${fmt(s[pair[1]])}. Find $\\theta$ in degrees, rounded to the nearest tenth.`, numAns(ang, 1, { unit: "°" }),
        [`Which ratio uses the ${pair[0] === "opp" ? "opposite" : "adjacent"} side and the ${pair[1] === "hyp" ? "hypotenuse" : "adjacent side"}?`, `Use the inverse: $\\theta = \\${fn}^{-1}\\left(\\frac{${fmt(s[pair[0]])}}{${fmt(s[pair[1]])}}\\right)$.`],
        [`$\\${fn}\\theta = \\frac{${fmt(s[pair[0]])}}{${fmt(s[pair[1]])}}$.`, `$\\theta = \\${fn}^{-1}\\left(\\frac{${fmt(s[pair[0]])}}{${fmt(s[pair[1]])}}\\right) \\approx ${fmt(ang, 3)}^{\\circ}$.`, `Rounded: $\\theta \\approx ${fmt(roundTo(ang, 1))}^{\\circ}$.`],
        { kind: "angle", sides: s, pair }, { visual: vis, unit: "°" });
    }
    const theta = r.int(level === 1 ? 20 : 12, level === 1 ? 70 : 78);
    let known, find;
    if (level === 1) { known = "hyp"; find = r.pick(["opp", "adj"]); }
    else if (level === 2) { [known, find] = r.pick([["hyp", "opp"], ["hyp", "adj"], ["adj", "opp"]]); }
    else { [known, find] = r.pick([["opp", "hyp"], ["adj", "hyp"], ["opp", "adj"], ["adj", "opp"], ["hyp", "adj"]]); }
    const kv = val(5, 40);
    const th = (theta * Math.PI) / 180;
    // Build all sides from the known one
    let opp, adj, hyp;
    if (known === "hyp") { hyp = kv; opp = hyp * Math.sin(th); adj = hyp * Math.cos(th); }
    else if (known === "opp") { opp = kv; hyp = opp / Math.sin(th); adj = opp / Math.tan(th); }
    else { adj = kv; hyp = adj / Math.cos(th); opp = adj * Math.tan(th); }
    const sides = { opp, adj, hyp };
    const key = [find, known].sort().join("/");
    const pairKey = { "hyp/opp": "opp/hyp", "adj/hyp": "adj/hyp", "adj/opp": "opp/adj" }[key];
    const fn = ratio[pairKey];
    const [top, bot] = pairKey.split("/");
    const ans = sides[find];
    const eq = `\\${fn} ${theta}^{\\circ} = \\frac{${top === find ? "x" : fmt(kv)}}{${bot === find ? "x" : fmt(kv)}}`;
    const solve = top === find ? `x = ${fmt(kv)}\\${fn} ${theta}^{\\circ}` : `x = \\frac{${fmt(kv)}}{\\${fn} ${theta}^{\\circ}}`;
    const lab = (s) => (s === known ? fmt(kv) : s === find ? "x" : "");
    return prob(`A right triangle has an acute angle $\\theta = ${theta}^{\\circ}$. ${SIDE_NAME[known].replace(/^t/, "T")} is ${fmt(kv)}. Find ${SIDE_NAME[find]}, rounded to the nearest tenth.`, numAns(ans, 1),
      [`Label the sides relative to $\\theta$: you know the ${known === "hyp" ? "hypotenuse" : known === "opp" ? "opposite side" : "adjacent side"} and want the ${find === "hyp" ? "hypotenuse" : find === "opp" ? "opposite side" : "adjacent side"}.`, `Use $\\${fn}$, which links those two sides.`],
      [`$${eq}$.`, `$${solve} \\approx ${fmt(ans, 4)}$.`, `Rounded to the nearest tenth: $x \\approx ${fmt(roundTo(ans, 1))}$.`],
      { kind: "side", theta, known, kv, find }, { visual: { type: "righttri", a: lab("opp"), b: lab("adj"), c: lab("hyp"), angle: { at: "A", label: "θ" } } });
  },
};

const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (x) => (x * 180) / Math.PI;
function triPts(A, B, C) { // vertices for a triangle with angles A,B,C (degrees), unit-ish size for drawing
  const c = 6, b = (c * Math.sin(toRad(B))) / Math.sin(toRad(C));
  return [[0, 0], [c, 0], [b * Math.cos(toRad(A)), b * Math.sin(toRad(A))]];
}

PC["pc.lawSines"] = {
  lesson: "In any triangle $ABC$ (side $a$ opposite angle $A$, and so on) the **law of sines** says\n$\\dfrac{a}{\\sin A} = \\dfrac{b}{\\sin B} = \\dfrac{c}{\\sin C}$.\n\nUse it when you know an angle and the side opposite it, plus one more piece. If you know two angles, the third is $180^{\\circ}$ minus their sum.\n\nTo find an angle, flip the ratios: $\\sin B = \\dfrac{b\\sin A}{a}$. When the side opposite the known angle is the longer of the two given sides, the angle you find is acute and the triangle is unique.",
  gen(r, level) {
    const dec = level === 5;
    if (level === 4 || (level === 5 && r.chance(0.4))) {
      const A = r.int(35, 110);
      const a = dec ? roundTo(r.float(10, 30), 1) : r.int(10, 30);
      const b = dec ? roundTo(r.float(4, a - 1), 1) : r.int(4, a - 2);
      const Bd = toDeg(Math.asin((b * Math.sin(toRad(A))) / a));
      return prob(`In triangle $ABC$, $A = ${A}^{\\circ}$, $a = ${fmt(a)}$ and $b = ${fmt(b)}$. Find angle $B$ in degrees, rounded to the nearest tenth.`, numAns(Bd, 1, { unit: "°" }),
        ["Set up $\\frac{\\sin B}{b} = \\frac{\\sin A}{a}$.", "Since $b < a$, angle $B$ is smaller than $A$ and must be acute."],
        [`$\\sin B = \\frac{b\\sin A}{a} = \\frac{${fmt(b)}\\sin ${A}^{\\circ}}{${fmt(a)}} \\approx ${fmt(Math.sin(toRad(Bd)), 4)}$.`, `$B = \\sin^{-1}(${fmt(Math.sin(toRad(Bd)), 4)}) \\approx ${fmt(Bd, 3)}^{\\circ}$ (acute, because $b < a$).`, `$B \\approx ${fmt(roundTo(Bd, 1))}^{\\circ}$.`],
        { kind: "ssa", A, a, b }, { unit: "°" });
    }
    let A, B, C;
    for (let i = 0; i < 50; i++) { A = r.int(25, 110); B = r.int(20, 100); C = 180 - A - B; if (C >= 15) break; }
    if (C < 15) { A = 50; B = 60; C = 70; }
    const a = dec ? roundTo(r.float(5, 40), 1) : r.int(5, 40);
    let givenAngles, find;
    if (level === 1) { givenAngles = ["A", "B"]; find = "b"; }
    else if (level === 2) { givenAngles = ["A", "C"]; find = "c"; }
    else { givenAngles = r.pick([["A", "B"], ["A", "C"]]); find = givenAngles[1] === "B" ? "c" : "b"; }
    const ang = { A, B, C };
    const target = find.toUpperCase();
    const val = (a * Math.sin(toRad(ang[target]))) / Math.sin(toRad(A));
    const steps = [];
    if (!givenAngles.includes(target)) steps.push(`First the missing angle: $${target} = 180^{\\circ} - ${ang[givenAngles[0]]}^{\\circ} - ${ang[givenAngles[1]]}^{\\circ} = ${ang[target]}^{\\circ}$.`);
    steps.push(`$\\frac{${find}}{\\sin ${target}} = \\frac{a}{\\sin A}$, so $${find} = \\frac{${fmt(a)}\\sin ${ang[target]}^{\\circ}}{\\sin ${A}^{\\circ}}$.`, `$${find} \\approx ${fmt(val, 4)} \\approx ${fmt(roundTo(val, 1))}$.`);
    return prob(`In triangle $ABC$, $${givenAngles[0]} = ${ang[givenAngles[0]]}^{\\circ}$, $${givenAngles[1]} = ${ang[givenAngles[1]]}^{\\circ}$ and $a = ${fmt(a)}$. Find $${find}$, rounded to the nearest tenth.`, numAns(val, 1),
      [givenAngles.includes(target) ? "You know angle $A$ and the side opposite it, so the law of sines applies." : `You need angle $${target}$ first: angles in a triangle add to $180^{\\circ}$.`, `$\\frac{${find}}{\\sin ${target}} = \\frac{a}{\\sin A}$.`],
      steps, { kind: "aas", A, B, C, a, given: givenAngles, find },
      { visual: { type: "polygon", points: triPts(A, B, C), vertices: ["A", "B", "C"], angles: [givenAngles.includes("A") ? `${A}°` : "", givenAngles.includes("B") ? `${B}°` : "", givenAngles.includes("C") ? `${C}°` : ""] } });
  },
};

function heron(a, b, c) { const s = (a + b + c) / 2; return Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c))); }
function triSides(r, lo, hi) {
  for (let i = 0; i < 100; i++) {
    const s = [r.int(lo, hi), r.int(lo, hi), r.int(lo, hi)].sort((x, y) => x - y);
    if (s[0] + s[1] > s[2] + 1 && !(s[0] === s[1] && s[1] === s[2])) return r.shuffle(s);
  }
  return [5, 7, 9];
}
PC["pc.lawCosines"] = {
  lesson: "The **law of cosines** works for any triangle: $c^2 = a^2 + b^2 - 2ab\\cos C$, where $C$ is the angle between sides $a$ and $b$.\n\nUse it for **SAS** (two sides and the angle between them) to find the third side, and for **SSS** (three sides) to find an angle:\n$\\cos C = \\dfrac{a^2 + b^2 - c^2}{2ab}$.\n\nIf $C = 90^{\\circ}$ the formula becomes Pythagoras. A negative cosine means the angle is obtuse; the inverse cosine handles this automatically.",
  gen(r, level) {
    const dec = level === 5;
    if (level === 3 || level === 4 || (level === 5 && r.chance(0.4))) {
      const [a, b, c] = triSides(r, 4, dec ? 30 : 20);
      const S = { a, b, c };
      const sorted = Object.keys(S).sort((x, y) => S[x] - S[y]);
      const side = level === 3 ? sorted[2] : level === 4 ? sorted[0] : r.pick(["a", "b", "c"]);
      const others = ["a", "b", "c"].filter((x) => x !== side);
      const [p, q] = others.map((x) => S[x]);
      const cosv = (p * p + q * q - S[side] ** 2) / (2 * p * q);
      const ang = toDeg(Math.acos(cosv));
      const A = side.toUpperCase();
      return prob(`A triangle has sides $a = ${a}$, $b = ${b}$ and $c = ${c}$. Find angle $${A}$ (opposite side $${side}$) in degrees, rounded to the nearest tenth.`, numAns(ang, 1, { unit: "°" }),
        [`Use $\\cos ${A} = \\frac{${others[0]}^2 + ${others[1]}^2 - ${side}^2}{2${others[0]}${others[1]}}$.`, "Then take the inverse cosine."],
        [`$\\cos ${A} = \\frac{${p}^2 + ${q}^2 - ${S[side]}^2}{2(${p})(${q})} = \\frac{${p * p + q * q - S[side] ** 2}}{${2 * p * q}}$.`, `$${A} = \\cos^{-1}\\left(\\frac{${p * p + q * q - S[side] ** 2}}{${2 * p * q}}\\right) \\approx ${fmt(ang, 3)}^{\\circ}$.`, `$${A} \\approx ${fmt(roundTo(ang, 1))}^{\\circ}$.`],
        { kind: "sss", a, b, c, side }, { unit: "°" });
    }
    const C = level === 1 ? r.int(30, 85) : level === 2 ? r.int(95, 150) : r.int(20, 150);
    const a = dec ? roundTo(r.float(5, 60), 1) : r.int(4, 25), b = dec ? roundTo(r.float(5, 60), 1) : r.int(4, 25);
    const c2 = a * a + b * b - 2 * a * b * Math.cos(toRad(C));
    const c = Math.sqrt(c2);
    const story = dec && r.chance(0.6);
    const q = story
      ? `Two hikers leave the same camp along straight paths that make an angle of $${C}^{\\circ}$. One walks ${fmt(a)} km and the other ${fmt(b)} km. How far apart are they? Round to the nearest tenth of a km.`
      : `In triangle $ABC$, $a = ${fmt(a)}$, $b = ${fmt(b)}$ and $C = ${C}^{\\circ}$. Find $c$, rounded to the nearest tenth.`;
    return prob(q, numAns(c, 1, story ? { unit: "km" } : {}),
      ["Two sides and the included angle: use the law of cosines.", `$c^2 = a^2 + b^2 - 2ab\\cos C$.`],
      [`$c^2 = ${fmt(a)}^2 + ${fmt(b)}^2 - 2(${fmt(a)})(${fmt(b)})\\cos ${C}^{\\circ} \\approx ${fmt(c2, 3)}$.`, `$c = \\sqrt{${fmt(c2, 3)}} \\approx ${fmt(c, 4)}$.`, `Rounded: $c \\approx ${fmt(roundTo(c, 1))}$.`],
      { kind: "sas", a, b, C }, story ? { unit: "km" } : {});
  },
};

PC["pc.triArea"] = {
  lesson: "If you know two sides of a triangle and the angle **between** them, the area is\n$K = \\dfrac{1}{2}ab\\sin C$.\n\nThe height of the triangle is $b\\sin C$, so this is just $\\frac{1}{2}\\times\\text{base}\\times\\text{height}$ in disguise. A parallelogram with sides $a$, $b$ and angle $\\theta$ is two such triangles, so its area is $ab\\sin\\theta$.\n\nWith three sides you can find an angle with the law of cosines first, or use Heron's formula $K = \\sqrt{s(s-a)(s-b)(s-c)}$ with $s = \\frac{a+b+c}{2}$.",
  gen(r, level) {
    if (level === 5 && r.chance(0.6)) {
      const [a, b, c] = triSides(r, 4, 25);
      const K = heron(a, b, c);
      const s = (a + b + c) / 2;
      return prob(`A triangle has sides ${a}, ${b} and ${c}. Find its area, rounded to the nearest tenth.`, numAns(K, 1),
        ["With three sides, use Heron's formula (or find an angle with the law of cosines first).", `$s = \\frac{${a} + ${b} + ${c}}{2} = ${fmt(s)}$.`],
        [`$s = ${fmt(s)}$.`, `$K = \\sqrt{${fmt(s)}(${fmt(s - a)})(${fmt(s - b)})(${fmt(s - c)})} = \\sqrt{${fmt(s * (s - a) * (s - b) * (s - c))}} \\approx ${fmt(K, 4)}$.`, `Area $\\approx ${fmt(roundTo(K, 1))}$.`],
        { kind: "sss", a, b, c });
    }
    const C = level === 1 ? r.pick([30, 45, 60, 90, r.int(20, 80)]) : r.int(15, 165);
    const a = r.int(3, 20 + 5 * level), b = r.int(3, 20 + 5 * level);
    const K = 0.5 * a * b * Math.sin(toRad(C));
    if (level === 4) {
      const Kg = r.int(20, 150);
      const bb = (2 * Kg) / (a * Math.sin(toRad(C)));
      return prob(`A triangle has area ${Kg} square units. Two of its sides are $a = ${a}$ and $b$, and the angle between them is $${C}^{\\circ}$. Find $b$, rounded to the nearest tenth.`, numAns(bb, 1),
        ["Start from $K = \\frac{1}{2}ab\\sin C$.", "Solve for $b$: $b = \\frac{2K}{a\\sin C}$."],
        [`$${Kg} = \\frac{1}{2}(${a})\\,b\\sin ${C}^{\\circ}$.`, `$b = \\frac{2(${Kg})}{${a}\\sin ${C}^{\\circ}} \\approx ${fmt(bb, 4)}$.`, `$b \\approx ${fmt(roundTo(bb, 1))}$.`],
        { kind: "findSide", K: Kg, a, C });
    }
    const para = level === 3 && r.chance(0.6);
    const val = para ? 2 * K : K;
    return prob(para ? `A parallelogram has sides ${a} cm and ${b} cm with an angle of $${C}^{\\circ}$ between them. Find its area in cm², rounded to the nearest tenth.`
      : `Two sides of a triangle are ${a} and ${b}, and the angle between them is $${C}^{\\circ}$. Find the area, rounded to the nearest tenth.`, numAns(val, 1, para ? { unit: "cm²" } : {}),
      [para ? "A diagonal splits the parallelogram into two equal triangles." : "Use $K = \\frac{1}{2}ab\\sin C$.", "Make sure the angle is the one between the two given sides."],
      [para ? `Area $= ab\\sin\\theta = ${a}\\cdot ${b}\\sin ${C}^{\\circ}$.` : `$K = \\frac{1}{2}(${a})(${b})\\sin ${C}^{\\circ}$.`, `$\\approx ${fmt(val, 4)}$, so the area is about $${fmt(roundTo(val, 1))}$.`],
      { kind: para ? "para" : "sas", a, b, C }, { visual: { type: "polygon", points: [[0, 0], [a, 0], [b * Math.cos(toRad(C)), b * Math.sin(toRad(C))]], sides: [String(a), "", String(b)], angles: [`${C}°`, "", ""] }, ...(para ? { unit: "cm²" } : {}) });
  },
};

const S = Math.sin, Co = Math.cos, Ta = Math.tan;
const IDP = {
  one: { t: "1", e: "1", f: () => 1 }, zero: { t: "0", e: "0", f: () => 0 }, two: { t: "2", e: "2", f: () => 2 }, negOne: { t: "-1", e: "-1", f: () => -1 },
  sin: { t: "\\sin x", e: "sin(x)", f: S }, cos: { t: "\\cos x", e: "cos(x)", f: Co }, tan: { t: "\\tan x", e: "tan(x)", f: Ta },
  sec: { t: "\\sec x", e: "sec(x)", f: (x) => 1 / Co(x) }, csc: { t: "\\csc x", e: "csc(x)", f: (x) => 1 / S(x) }, cot: { t: "\\cot x", e: "cot(x)", f: (x) => Co(x) / S(x) },
  sin2: { t: "\\sin^{2} x", e: "sin(x)^2", f: (x) => S(x) ** 2 }, cos2: { t: "\\cos^{2} x", e: "cos(x)^2", f: (x) => Co(x) ** 2 },
  tan2: { t: "\\tan^{2} x", e: "tan(x)^2", f: (x) => Ta(x) ** 2 }, cot2: { t: "\\cot^{2} x", e: "cot(x)^2", f: (x) => (Co(x) / S(x)) ** 2 },
  sec2: { t: "\\sec^{2} x", e: "sec(x)^2", f: (x) => 1 / Co(x) ** 2 }, csc2: { t: "\\csc^{2} x", e: "csc(x)^2", f: (x) => 1 / S(x) ** 2 },
  secCsc: { t: "\\sec x\\csc x", e: "sec(x)*csc(x)", f: (x) => 1 / (S(x) * Co(x)) }, cos2x: { t: "\\cos 2x", e: "cos(2*x)", f: (x) => Co(2 * x) },
  sin2x: { t: "\\sin 2x", e: "sin(2*x)", f: (x) => S(2 * x) }, cosCot: { t: "\\cos x\\cot x", e: "cos(x)*cot(x)", f: (x) => Co(x) ** 2 / S(x) },
  sinTan: { t: "\\sin x\\tan x", e: "sin(x)*tan(x)", f: (x) => S(x) * Ta(x) },
};
const IDT = [
  [1, "1 - \\sin^{2} x", "1-sin(x)^2", "cos2", ["Pythagorean identity: $\\sin^{2} x + \\cos^{2} x = 1$.", "Subtract $\\sin^{2} x$ from both sides: $1 - \\sin^{2} x = \\cos^{2} x$."]],
  [1, "1 - \\cos^{2} x", "1-cos(x)^2", "sin2", ["Start from $\\sin^{2} x + \\cos^{2} x = 1$.", "So $1 - \\cos^{2} x = \\sin^{2} x$."]],
  [1, "\\sec^{2} x - 1", "sec(x)^2-1", "tan2", ["Divide $\\sin^{2} x + \\cos^{2} x = 1$ by $\\cos^{2} x$: $\\tan^{2} x + 1 = \\sec^{2} x$.", "So $\\sec^{2} x - 1 = \\tan^{2} x$."]],
  [1, "\\frac{\\sin x}{\\cos x}", "sin(x)/cos(x)", "tan", ["By definition $\\tan x = \\frac{\\sin x}{\\cos x}$."]],
  [2, "\\tan x\\cos x", "tan(x)*cos(x)", "sin", ["Write $\\tan x = \\frac{\\sin x}{\\cos x}$.", "$\\frac{\\sin x}{\\cos x}\\cdot\\cos x = \\sin x$."]],
  [2, "\\cot x\\sin x", "cot(x)*sin(x)", "cos", ["Write $\\cot x = \\frac{\\cos x}{\\sin x}$.", "$\\frac{\\cos x}{\\sin x}\\cdot\\sin x = \\cos x$."]],
  [2, "\\csc^{2} x - 1", "csc(x)^2-1", "cot2", ["Divide $\\sin^{2} x + \\cos^{2} x = 1$ by $\\sin^{2} x$: $1 + \\cot^{2} x = \\csc^{2} x$.", "So $\\csc^{2} x - 1 = \\cot^{2} x$."]],
  [2, "\\frac{1 - \\cos^{2} x}{\\sin x}", "(1-cos(x)^2)/sin(x)", "sin", ["$1 - \\cos^{2} x = \\sin^{2} x$.", "$\\frac{\\sin^{2} x}{\\sin x} = \\sin x$."]],
  [3, "\\sin x\\sec x", "sin(x)*sec(x)", "tan", ["$\\sec x = \\frac{1}{\\cos x}$.", "$\\sin x\\cdot\\frac{1}{\\cos x} = \\tan x$."]],
  [3, "\\sec^{2} x - \\tan^{2} x", "sec(x)^2-tan(x)^2", "one", ["$\\sec^{2} x = 1 + \\tan^{2} x$.", "$(1 + \\tan^{2} x) - \\tan^{2} x = 1$."]],
  [3, "\\cos x(\\sec x - \\cos x)", "cos(x)*(sec(x)-cos(x))", "sin2", ["Distribute: $\\cos x\\sec x - \\cos^{2} x$.", "$\\cos x\\sec x = 1$, so this is $1 - \\cos^{2} x = \\sin^{2} x$."]],
  [3, "\\sin^{2} x\\cot^{2} x", "sin(x)^2*cot(x)^2", "cos2", ["$\\cot^{2} x = \\frac{\\cos^{2} x}{\\sin^{2} x}$.", "The $\\sin^{2} x$ cancels, leaving $\\cos^{2} x$."]],
  [4, "(1 + \\tan^{2} x)\\cos^{2} x", "(1+tan(x)^2)*cos(x)^2", "one", ["$1 + \\tan^{2} x = \\sec^{2} x = \\frac{1}{\\cos^{2} x}$.", "$\\frac{1}{\\cos^{2} x}\\cdot\\cos^{2} x = 1$."]],
  [4, "\\cos^{4} x - \\sin^{4} x", "cos(x)^4-sin(x)^4", "cos2x", ["Difference of squares: $(\\cos^{2} x - \\sin^{2} x)(\\cos^{2} x + \\sin^{2} x)$.", "The second factor is $1$ and the first is the double-angle form $\\cos 2x$."]],
  [4, "(\\sin x + \\cos x)^{2} - 1", "(sin(x)+cos(x))^2-1", "sin2x", ["Expand: $\\sin^{2} x + 2\\sin x\\cos x + \\cos^{2} x - 1$.", "$\\sin^{2} x + \\cos^{2} x = 1$ cancels the $-1$, leaving $2\\sin x\\cos x = \\sin 2x$."]],
  [4, "\\frac{\\tan x}{\\sec x}", "tan(x)/sec(x)", "sin", ["$\\frac{\\tan x}{\\sec x} = \\frac{\\sin x}{\\cos x}\\cdot\\cos x$.", "This simplifies to $\\sin x$."]],
  [5, "\\tan x + \\cot x", "tan(x)+cot(x)", "secCsc", ["Common denominator: $\\frac{\\sin^{2} x + \\cos^{2} x}{\\sin x\\cos x}$.", "The numerator is $1$, so this is $\\frac{1}{\\sin x\\cos x} = \\sec x\\csc x$."]],
  [5, "\\csc x - \\sin x", "csc(x)-sin(x)", "cosCot", ["$\\frac{1}{\\sin x} - \\sin x = \\frac{1 - \\sin^{2} x}{\\sin x} = \\frac{\\cos^{2} x}{\\sin x}$.", "Split: $\\cos x\\cdot\\frac{\\cos x}{\\sin x} = \\cos x\\cot x$."]],
  [5, "\\sec x - \\cos x", "sec(x)-cos(x)", "sinTan", ["$\\frac{1}{\\cos x} - \\cos x = \\frac{1 - \\cos^{2} x}{\\cos x} = \\frac{\\sin^{2} x}{\\cos x}$.", "Split: $\\sin x\\cdot\\frac{\\sin x}{\\cos x} = \\sin x\\tan x$."]],
  [5, "\\frac{\\sin 2x}{1 + \\cos 2x}", "sin(2*x)/(1+cos(2*x))", "tan", ["$\\sin 2x = 2\\sin x\\cos x$ and $1 + \\cos 2x = 2\\cos^{2} x$.", "$\\frac{2\\sin x\\cos x}{2\\cos^{2} x} = \\frac{\\sin x}{\\cos x} = \\tan x$."]],
];
const IDX = [0.31, 0.77, 1.13, 2.03, 2.71];
PC["pc.identity"] = {
  lesson: "Trig identities are equations true for every allowed $x$. The core ones:\n\n**Pythagorean:** $\\sin^2 x + \\cos^2 x = 1$, $\;1 + \\tan^2 x = \\sec^2 x$, $\;1 + \\cot^2 x = \\csc^2 x$.\n**Quotient and reciprocal:** $\\tan x = \\frac{\\sin x}{\\cos x}$, $\\sec x = \\frac{1}{\\cos x}$, $\\csc x = \\frac{1}{\\sin x}$.\n**Double angle:** $\\sin 2x = 2\\sin x\\cos x$, $\\cos 2x = \\cos^2 x - \\sin^2 x$.\n\nTo simplify, a reliable plan is: rewrite everything in sines and cosines, combine fractions, then look for a Pythagorean identity.",
  gen(r, level) {
    const pool = IDT.filter((t) => t[0] === level || (t[0] === level - 1 && r.chance(0.3)));
    const [, t, e, ansKey, why] = r.pick(pool.length ? pool : IDT.filter((x) => x[0] === level));
    const ans = IDP[ansKey];
    const differs = (k) => IDX.some((x) => Math.abs(IDP[k].f(x) - ans.f(x)) > 1e-6);
    const near = { cos2: ["sin2", "one", "tan2", "cos"], sin2: ["cos2", "one", "sin", "tan2"], tan2: ["sec2", "cot2", "one", "tan"], tan: ["cot", "sec", "sin", "one"], sin: ["cos", "tan", "one", "sin2"], cos: ["sin", "cot", "sec", "one"], cot2: ["tan2", "csc2", "one", "cot"], one: ["zero", "two", "negOne", "sec2"], cos2x: ["sin2x", "one", "cos2", "zero"], sin2x: ["cos2x", "one", "sin2", "two"], secCsc: ["one", "sec", "csc", "tan"], cosCot: ["sinTan", "cos", "cot", "cos2"], sinTan: ["cosCot", "sin", "tan", "sin2"] }[ansKey];
    const wrong = r.shuffle(near.filter(differs)).slice(0, 3);
    const m = mc(r, [{ key: ansKey, t: `$${ans.t}$` }, ...wrong.map((k) => ({ key: k, t: `$${IDP[k].t}$` }))], ansKey);
    return prob(`Simplify $${t}$.`, m.a,
      ["Rewrite in terms of $\\sin x$ and $\\cos x$, or look for a Pythagorean identity.", "Combine or cancel until a single simple expression remains."],
      [...why, `So $${t} = ${ans.t}$.`],
      { start: e, options: m.keys.map((k) => IDP[k].e) }, { choices: m.choices });
  },
};

const UVALS = { "-1": "-1", "-1/2": "-\\frac{1}{2}", "0": "0", "1/2": "\\frac{1}{2}", "1": "1" };
// candidate solutions on [0, 360) in steps of 2.5 degrees
function trigSolutions(fnJs) {
  const out = [];
  for (let i = 0; i < 144; i++) { const d = i * 2.5; const v = fnJs((d * Math.PI) / 180); if (Number.isFinite(v) && Math.abs(v) < 1e-9) out.push(d); }
  return out;
}
const termU = (c, u, pow = 1) => { const p = pow > 1 ? `^{${pow}}` : ""; const ab = Math.abs(c); return `${c < 0 ? "-" : "+"} ${ab === 1 ? "" : ab}\\${u}${p} x`; };
PC["pc.trigEq"] = {
  lesson: "To solve a trig equation on $[0, 2\\pi)$:\n\n1. Isolate the trig function, e.g. $2\\sin x - 1 = 0 \\Rightarrow \\sin x = \\frac{1}{2}$.\n2. Find the reference angle from the special values.\n3. Use the sign to pick the quadrants, and list **every** angle in $[0, 2\\pi)$.\n\nFor $\\sin^2 x = \\frac{1}{4}$ remember both $\\sin x = \\frac{1}{2}$ and $\\sin x = -\\frac{1}{2}$. Equations quadratic in $\\sin x$ or $\\cos x$ can be factored like $2u^2 - u - 1 = (2u + 1)(u - 1)$; a factor like $\\sin x = 2$ gives no solutions.\n\nFor $\\sin 2x = c$, solve for $2x$ on $[0, 4\\pi)$ first, then halve.",
  gen(r, level) {
    let fn, eqT, f, jsf, k = 1, steps = [];
    const SV = { "1/2": [1, 2, "1"], "r2/2": [Math.SQRT2, 2, "\\sqrt{2}"], "r3/2": [Math.sqrt(3), 2, "\\sqrt{3}"] };
    if (level === 1 || (level === 5 && r.chance(0.4))) {
      fn = r.pick(["sin", "cos"]);
      const code = r.pick(["1/2", "r2/2", "r3/2"]);
      const sg = r.sign();
      const [num, , numT] = SV[code];
      if (level === 5) k = 2;
      const arg = k === 1 ? "x" : "2x";
      const numE = code === "1/2" ? "1" : code === "r2/2" ? "sqrt(2)" : "sqrt(3)";
      eqT = `2\\${fn} ${arg} ${sg > 0 ? "-" : "+"} ${numT} = 0`;
      f = `2*${fn}(${k}*x)${sg > 0 ? "-" : "+"}${numE}`;
      jsf = (x) => 2 * Math[fn](k * x) - sg * num;
      steps.push(`Isolate: $\\${fn} ${arg} = ${sg < 0 ? "-" : ""}${EV[code].t}$.`);
      if (k === 2) steps.push(`Let $u = 2x$. Since $0 \\le x < 2\\pi$, we need $0 \\le u < 4\\pi$: find the solutions in one turn and add $2\\pi$ to each.`);
    } else if (level === 2) {
      if (r.chance(0.6)) {
        fn = "tan";
        const opt = r.pick([["\\tan x - 1 = 0", "tan(x)-1", (x) => Ta(x) - 1, "\\tan x = 1"], ["\\tan x + 1 = 0", "tan(x)+1", (x) => Ta(x) + 1, "\\tan x = -1"], ["\\tan x - \\sqrt{3} = 0", "tan(x)-sqrt(3)", (x) => Ta(x) - Math.sqrt(3), "\\tan x = \\sqrt{3}"], ["\\tan x + \\sqrt{3} = 0", "tan(x)+sqrt(3)", (x) => Ta(x) + Math.sqrt(3), "\\tan x = -\\sqrt{3}"], ["\\sqrt{3}\\tan x - 1 = 0", "sqrt(3)*tan(x)-1", (x) => Math.sqrt(3) * Ta(x) - 1, "\\tan x = \\frac{\\sqrt{3}}{3}"], ["\\sqrt{3}\\tan x + 1 = 0", "sqrt(3)*tan(x)+1", (x) => Math.sqrt(3) * Ta(x) + 1, "\\tan x = -\\frac{\\sqrt{3}}{3}"]]);
        [eqT, f, jsf] = opt;
        steps.push(`Isolate: $${opt[3]}$. Tangent repeats every $\\pi$, so there is one solution in $[0, \\pi)$ and another $\\pi$ later.`);
      } else {
        fn = r.pick(["sin", "cos"]);
        const c = r.pick([1, -1, 0]);
        const m = r.int(2, 4);
        eqT = c === 0 ? `${m}\\${fn} x = 0` : `${m}\\${fn} x ${c > 0 ? "-" : "+"} ${m} = 0`;
        f = `${m}*${fn}(x)-(${m * c})`;
        jsf = (x) => m * Math[fn](x) - m * c;
        steps.push(`Isolate: $\\${fn} x = ${c}$. This happens only on the axes of the unit circle.`);
      }
    } else if (level === 3) {
      const opt = r.pick([["sin", 4, 3, "\\frac{\\sqrt{3}}{2}"], ["cos", 4, 3, "\\frac{\\sqrt{3}}{2}"], ["sin", 2, 1, "\\frac{\\sqrt{2}}{2}"], ["cos", 2, 1, "\\frac{\\sqrt{2}}{2}"], ["sin", 4, 1, "\\frac{1}{2}"], ["cos", 4, 1, "\\frac{1}{2}"], ["tan", 3, 1, "\\frac{\\sqrt{3}}{3}"], ["tan", 1, 3, "\\sqrt{3}"], ["tan", 1, 1, "1"]]);
      const [g, a2, b2, rootT] = opt;
      fn = g;
      eqT = `${a2 === 1 ? "" : a2}\\${g}^{2} x - ${b2} = 0`;
      f = `${a2}*${g}(x)^2-${b2}`;
      jsf = (x) => a2 * Math[g](x) ** 2 - b2;
      steps.push(`$\\${g}^{2} x = \\frac{${b2}}{${a2}}$, so $\\${g} x = \\pm ${rootT}$.`, `Both signs give solutions, so look in all four quadrants.`);
    } else {
      fn = r.pick(["sin", "cos"]);
      let roots;
      for (let i = 0; i < 30; i++) {
        roots = r.sample(["-1", "-1/2", "0", "1/2", "1"], 2);
        if (level === 5 && r.chance(0.5)) roots[1] = r.pick(["2", "-2", "3/2", "-3/2"]);
        if (!(roots.includes("0") && level === 4 && r.chance(0.5))) break;
      }
      const q1 = frac(roots[0] === "-1/2" ? -0.5 : roots[0] === "1/2" ? 0.5 : Number(roots[0] === "3/2" ? 1.5 : roots[0] === "-3/2" ? -1.5 : roots[0]));
      const q2 = frac(roots[1] === "-1/2" ? -0.5 : roots[1] === "1/2" ? 0.5 : Number(roots[1] === "3/2" ? 1.5 : roots[1] === "-3/2" ? -1.5 : roots[1]));
      let poly = pMul([fNeg(fMul(q1, F(q1.d))), F(q1.d)], [fNeg(fMul(q2, F(q2.d))), F(q2.d)]); // (d1 u - n1)(d2 u - n2)
      const g = Math.abs(poly.reduce((acc, c) => gcd(acc, c.n), 0)) || 1;
      poly = pScale(poly, F(1, g));
      const [c0, c1, c2] = [poly[0] || F(0), poly[1] || F(0), poly[2]].map((c) => c.n);
      const U = `\\${fn}`;
      eqT = tidy(`${c2 === 1 ? "" : c2 === -1 ? "-" : c2}${U}^{2} x ${c1 ? termU(c1, fn) : ""} ${c0 ? (c0 > 0 ? "+ " + c0 : "- " + -c0) : ""} = 0`);
      f = `${c2}*${fn}(x)^2+(${c1})*${fn}(x)+(${c0})`;
      jsf = (x) => c2 * Math[fn](x) ** 2 + c1 * Math[fn](x) + c0;
      const fac = (q) => (q.d === 1 ? (q.n === 0 ? `${U} x` : `(${U} x ${q.n > 0 ? "-" : "+"} ${Math.abs(q.n)})`) : `(${q.d}${U} x ${q.n > 0 ? "-" : "+"} ${Math.abs(q.n)})`);
      steps.push(`Treat it as a quadratic in $u = ${U} x$ and factor: ${g !== 1 ? `$${g}$ is a common factor, and ` : ""}$${fac(q1)}${fac(q2)} = 0$.`, `So $${U} x = ${fTex(q1)}$ or $${U} x = ${fTex(q2)}$.`);
      const bad = [q1, q2].filter((q) => Math.abs(fVal(q)) > 1);
      if (bad.length) steps.push(`$${U} x = ${fTex(bad[0])}$ is impossible, since $-1 \\le ${U} x \\le 1$.`);
    }
    const sols = trigSolutions(jsf);
    const items = sols.map((d) => exAns(piExpr(degPi(d)), piTex(degPi(d))));
    steps.push(`Solutions in $[0, 2\\pi)$: $${sols.map((d) => piTex(degPi(d))).join(", ")}$.`);
    return prob(`Solve $${eqT}$ for $0 \\le x < 2\\pi$. Give all solutions as exact values, separated by commas.`, { kind: "set", items, display: `$${sols.map((d) => piTex(degPi(d))).join(", ")}$` },
      ["Isolate the trig function (or factor first if it is squared).", "Use the reference angle and the sign to find every solution in one turn."],
      steps, { f, k, n: sols.length }, { prompt: "x =" });
  },
};

const SD = { // magnitude for ref 15 / 75
  sin: { 15: ["(sqrt(6)-sqrt(2))/4", "\\frac{\\sqrt{6} - \\sqrt{2}}{4}"], 75: ["(sqrt(6)+sqrt(2))/4", "\\frac{\\sqrt{6} + \\sqrt{2}}{4}"] },
  cos: { 15: ["(sqrt(6)+sqrt(2))/4", "\\frac{\\sqrt{6} + \\sqrt{2}}{4}"], 75: ["(sqrt(6)-sqrt(2))/4", "\\frac{\\sqrt{6} - \\sqrt{2}}{4}"] },
  tan: { 15: ["2-sqrt(3)", "2 - \\sqrt{3}"], 75: ["2+sqrt(3)", "2 + \\sqrt{3}"] },
};
const SDNEG = { "2-sqrt(3)": ["sqrt(3)-2", "\\sqrt{3} - 2"], "2+sqrt(3)": ["-2-sqrt(3)", "-2 - \\sqrt{3}"] };
PC["pc.sumDiff"] = {
  lesson: "The sum and difference formulas:\n$\\sin(A \\pm B) = \\sin A\\cos B \\pm \\cos A\\sin B$\n$\\cos(A \\pm B) = \\cos A\\cos B \\mp \\sin A\\sin B$\n$\\tan(A \\pm B) = \\dfrac{\\tan A \\pm \\tan B}{1 \\mp \\tan A\\tan B}$\n\nThey turn an angle like $75^{\\circ} = 45^{\\circ} + 30^{\\circ}$ into special angles you already know.\n\nWatch the signs: in the cosine formula the sign in the middle is the **opposite** of the sign between the angles.",
  gen(r, level) {
    const fns = level === 1 ? ["sin"] : level === 2 ? ["cos", "sin"] : level === 3 ? ["sin", "cos"] : ["sin", "cos", "tan"];
    const fn = r.pick(level === 4 ? ["tan", "tan", "sin", "cos"] : fns);
    const angs = level === 1 ? [15, 75, 105, 165] : level === 2 ? [15, 75, 105, 165, 195, 255] : [15, 75, 105, 165, 195, 255, 285, 345];
    let deg = r.pick(angs);
    if (level === 5 && r.chance(0.4)) deg -= 360;
    const unit = level === 5 ? "rad" : "deg";
    const t = mod360(deg);
    const LIST = [45, 30, 60, 135, 120, 150, 180, 210, 225, 240, 300, 315, 330, 90, 270];
    let A = 45, B = 30, op = "-";
    outer: for (const a of LIST) for (const b of [30, 45, 60]) {
      if (fn === "tan" && (a === 90 || a === 270)) continue;
      if (mod360(a + b) === t) { A = a; B = b; op = "+"; break outer; }
      if (mod360(a - b) === t) { A = a; B = b; op = "-"; break outer; }
    }
    const ref = refAng(t);
    const [me, mt] = SD[fn][ref];
    const neg = JSF[fn](toRad(deg)) < 0;
    let e = me, tx = mt;
    if (neg) { if (SDNEG[me]) [e, tx] = SDNEG[me]; else { e = `-(${me})`; tx = `-${mt}`; } }
    const V = (g, d) => exactTrig(g, d).t;
    const AT = angTex(A, unit), BT = angTex(B, unit);
    let formula;
    if (fn === "sin") formula = `\\sin ${par(AT)}\\cos ${par(BT)} ${op} \\cos ${par(AT)}\\sin ${par(BT)} = ${par(V("sin", A))}\\cdot${par(V("cos", B))} ${op} ${par(V("cos", A))}\\cdot${par(V("sin", B))}`;
    else if (fn === "cos") formula = `\\cos ${par(AT)}\\cos ${par(BT)} ${op === "+" ? "-" : "+"} \\sin ${par(AT)}\\sin ${par(BT)} = ${par(V("cos", A))}\\cdot${par(V("cos", B))} ${op === "+" ? "-" : "+"} ${par(V("sin", A))}\\cdot${par(V("sin", B))}`;
    else formula = `\\frac{\\tan ${par(AT)} ${op} \\tan ${par(BT)}}{1 ${op === "+" ? "-" : "+"} \\tan ${par(AT)}\\tan ${par(BT)}} = \\frac{${V("tan", A)} ${op} ${V("tan", B)}}{1 ${op === "+" ? "-" : "+"} (${V("tan", A)})(${V("tan", B)})}`;
    const steps = [];
    if (t !== deg) steps.push(`$${angTex(deg, unit)}$ is coterminal with $${angTex(t, unit)}$.`);
    steps.push(`Write $${angTex(t, unit)} = ${AT} ${op} ${BT}$.`, `$\\${fn}\\left(${AT} ${op} ${BT}\\right) = ${formula}$.`, `Simplifying gives $${fnAt(fn, deg, unit)} = ${tx}$.`);
    return prob(`Use a sum or difference formula to find the exact value of $${fnAt(fn, deg, unit)}$.`, exAns(e, tx),
      [`Write the angle as a sum or difference of two special angles (for example $${AT} ${op} ${BT}$).`, `Apply the $\\${fn}(A ${op} B)$ formula and substitute the special values.`],
      steps, { fn, deg, unit });
  },
};

const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29]];
const QRANGE = { 1: "0 < \\theta < \\frac{\\pi}{2}", 2: "\\frac{\\pi}{2} < \\theta < \\pi", 3: "\\pi < \\theta < \\frac{3\\pi}{2}", 4: "\\frac{3\\pi}{2} < \\theta < 2\\pi" };
PC["pc.doubleAngle"] = {
  lesson: "Double-angle formulas:\n$\\sin 2\\theta = 2\\sin\\theta\\cos\\theta$\n$\\cos 2\\theta = \\cos^2\\theta - \\sin^2\\theta = 1 - 2\\sin^2\\theta = 2\\cos^2\\theta - 1$\n$\\tan 2\\theta = \\dfrac{2\\tan\\theta}{1 - \\tan^2\\theta}$\n\nIf you are given only one function value, find the others first. Draw a reference triangle (or use $\\sin^2\\theta + \\cos^2\\theta = 1$) for the sizes, and use the quadrant for the signs.\n\nExample: $\\sin\\theta = \\frac{3}{5}$ in quadrant II gives $\\cos\\theta = -\\frac{4}{5}$, so $\\sin 2\\theta = 2\\cdot\\frac{3}{5}\\cdot\\left(-\\frac{4}{5}\\right) = -\\frac{24}{25}$.",
  gen(r, level) {
    const [p0, q0, h] = r.pick(level <= 2 ? TRIPLES.slice(0, 3) : TRIPLES);
    const [opp, adj] = r.chance() ? [p0, q0] : [q0, p0];
    const quad = level <= 2 ? 1 : r.int(level === 5 ? 1 : 2, 4);
    const sv = F(SIGNS[quad].sin * opp, h), cv = F(SIGNS[quad].cos * adj, h), tv = fDiv(sv, cv);
    const given = level === 5 ? r.pick(["tan", "cos"]) : level >= 3 ? r.pick(["sin", "cos"]) : "sin";
    const ask = level === 1 ? "sin" : level === 2 ? "cos" : level === 3 ? r.pick(["sin", "cos"]) : r.pick(["tan", "cos", "sin", "tan"]);
    const gv = { sin: sv, cos: cv, tan: tv }[given];
    const ans = ask === "sin" ? fMul(F(2), fMul(sv, cv)) : ask === "cos" ? fSub(fMul(cv, cv), fMul(sv, sv)) : fDiv(fMul(F(2), tv), fSub(F(1), fMul(tv, tv)));
    const steps = [];
    const known = [];
    if (given !== "sin") known.push(`$\\sin\\theta = ${fTex(sv)}$`);
    if (given !== "cos") known.push(`$\\cos\\theta = ${fTex(cv)}$`);
    steps.push(`Reference triangle: opposite ${opp}, adjacent ${adj}, hypotenuse ${h}. In quadrant ${ROMAN[quad]}, ${known.join(" and ")}${ask === "tan" && given !== "tan" ? `, so $\\tan\\theta = ${fTex(tv)}$` : ""}.`);
    if (ask === "sin") steps.push(`$\\sin 2\\theta = 2\\sin\\theta\\cos\\theta = 2\\left(${fTex(sv)}\\right)\\left(${fTex(cv)}\\right) = ${fTex(ans)}$.`);
    else if (ask === "cos") steps.push(`$\\cos 2\\theta = \\cos^2\\theta - \\sin^2\\theta = ${fTex(fMul(cv, cv))} - ${fTex(fMul(sv, sv))} = ${fTex(ans)}$.`);
    else steps.push(`$\\tan 2\\theta = \\frac{2\\tan\\theta}{1 - \\tan^2\\theta} = \\frac{2\\left(${fTex(tv)}\\right)}{1 - ${fTex(fMul(tv, tv))}} = ${fTex(ans)}$.`);
    return prob(`Given $\\${given}\\theta = ${fTex(gv)}$ and $${QRANGE[quad]}$, find the exact value of $\\${ask} 2\\theta$.`, fracAns(ans),
      ["Sketch a right triangle with the given ratio and find the third side with Pythagoras.", `Use the quadrant to fix the signs, then apply the formula for $\\${ask} 2\\theta$.`],
      steps, { given, gv: fVal(gv), quad, ask });
  },
};

/* ---------------------------------------------------------- vectors */
const vT = (v) => `\\langle ${v.join(", ")} \\rangle`;
const QUADS3 = [[1, 2, 2, 3], [2, 3, 6, 7], [1, 4, 8, 9], [2, 6, 9, 11], [4, 4, 7, 9]];
const signed3 = (r, q) => q.slice(0, 3).map((x) => x * r.sign());
const dot = (u, v) => u.reduce((s, x, i) => s + x * v[i], 0);
const mag2 = (u) => dot(u, u);
function randVec(r, dim, lo, hi) { let v; for (let i = 0; i < 30; i++) { v = Array.from({ length: dim }, () => r.int(lo, hi)); if (v.some((x) => x !== 0)) break; } return v; }

PC["pc.vecMag"] = {
  lesson: "The **magnitude** (length) of $\\vec{v} = \\langle a, b \\rangle$ is $|\\vec{v}| = \\sqrt{a^2 + b^2}$, straight from Pythagoras. In three dimensions add the third square: $\\sqrt{a^2 + b^2 + c^2}$.\n\nThe vector from $P(x_1, y_1)$ to $Q(x_2, y_2)$ is $\\langle x_2 - x_1, y_2 - y_1 \\rangle$ (end minus start).\n\nGive exact answers in simplest radical form: $\\sqrt{50} = 5\\sqrt{2}$.",
  gen(r, level) {
    let v, q, pre = [];
    if (level === 1) { const [a, b] = r.pick(TRIPLES); v = r.shuffle([a * r.sign(), b * r.sign()]); q = `Find the magnitude of $\\vec{v} = ${vT(v)}$.`; }
    else if (level === 2) { v = randVec(r, 2, -9, 9); q = `Find the magnitude of $\\vec{v} = ${vT(v)}$. Give an exact answer.`; }
    else if (level === 3) {
      const P = [r.int(-8, 8), r.int(-8, 8)], d = randVec(r, 2, -9, 9), Q = [P[0] + d[0], P[1] + d[1]]; v = d;
      q = `Find the length of the vector from $P(${P.join(", ")})$ to $Q(${Q.join(", ")})$. Give an exact answer.`;
      pre = [`$\\overrightarrow{PQ} = \\langle ${Q[0]} - ${P[0] < 0 ? `(${P[0]})` : P[0]}, ${Q[1]} - ${P[1] < 0 ? `(${P[1]})` : P[1]} \\rangle = ${vT(v)}$.`];
    } else if (level === 4) {
      const u = randVec(r, 2, -6, 6), w = randVec(r, 2, -6, 6), k = r.int(2, 3);
      v = [k * u[0] - w[0], k * u[1] - w[1]];
      if (v[0] === 0 && v[1] === 0) v = [k * u[0] - w[0] + 1, 1];
      q = `Let $\\vec{u} = ${vT(u)}$ and $\\vec{w} = ${vT(w)}$. Find $|${k}\\vec{u} - \\vec{w}|$. Give an exact answer.`;
      pre = [`$${k}\\vec{u} - \\vec{w} = ${vT(v)}$.`];
    } else { v = r.chance() ? signed3(r, r.pick(QUADS3)) : randVec(r, 3, -7, 7); q = `Find the magnitude of $\\vec{v} = ${vT(v)}$. Give an exact answer.`; }
    const n = mag2(v);
    return prob(q, sqrtAns(n),
      [pre.length ? "First find the components of the vector." : "Square each component and add.", "Take the square root and simplify."],
      [...pre, `$|\\vec{v}| = \\sqrt{${v.map((x) => (x < 0 ? `(${x})` : x) + "^2").join(" + ")}} = \\sqrt{${n}}${surd(n).k > 1 ? ` = ${sqrtTex(n)}` : ""}$.`],
      { v }, v.length === 2 && level <= 2 ? { visual: { type: "vectors", items: [[v[0], v[1], "v"]] } } : {});
  },
};

PC["pc.vecDir"] = {
  lesson: "The **direction angle** $\\theta$ of $\\vec{v} = \\langle a, b \\rangle$ is measured counterclockwise from the positive $x$-axis, with $0^{\\circ} \\le \\theta < 360^{\\circ}$.\n\n$\\tan\\theta = \\dfrac{b}{a}$, but a calculator's $\\tan^{-1}$ only returns angles between $-90^{\\circ}$ and $90^{\\circ}$. Find the reference angle $\\tan^{-1}\\left|\\frac{b}{a}\\right|$, then place it in the quadrant where the vector points.\n\nGoing the other way, a vector with magnitude $r$ and direction $\\theta$ has components $\\langle r\\cos\\theta, r\\sin\\theta \\rangle$.",
  gen(r, level) {
    if (level === 5) {
      const m = r.int(3, 25), th = r.int(1, 359);
      const comps = [m * Math.cos(toRad(th)), m * Math.sin(toRad(th))];
      return prob(`A vector has magnitude ${m} and direction angle $${th}^{\\circ}$. Find its components, each rounded to the nearest tenth.`, { kind: "tuple", items: comps.map((c) => numAns(c, 1)) },
        ["$x = r\\cos\\theta$ and $y = r\\sin\\theta$.", "The signs come out automatically from the cosine and sine."],
        [`$x = ${m}\\cos ${th}^{\\circ} \\approx ${fmt(comps[0], 3)}$, $y = ${m}\\sin ${th}^{\\circ} \\approx ${fmt(comps[1], 3)}$.`, `$\\vec{v} \\approx \\langle ${fmt(roundTo(comps[0], 1))}, ${fmt(roundTo(comps[1], 1))} \\rangle$.`],
        { kind: "comps", m, th });
    }
    const quad = level === 1 ? 1 : level === 2 ? 2 : r.int(1, 4);
    const sx = quad === 1 || quad === 4 ? 1 : -1, sy = quad <= 2 ? 1 : -1;
    const a = sx * r.int(1, 12), b = sy * r.int(1, 12);
    let q = `Find the direction angle of $\\vec{v} = ${vT([a, b])}$, in degrees from $0^{\\circ}$ to $360^{\\circ}$, rounded to the nearest tenth.`, pre = [];
    if (level === 4) {
      const P = [r.int(-6, 6), r.int(-6, 6)];
      q = `Find the direction angle of the vector from $P(${P.join(", ")})$ to $Q(${P[0] + a}, ${P[1] + b})$, in degrees from $0^{\\circ}$ to $360^{\\circ}$, rounded to the nearest tenth.`;
      pre = [`Components: $\\langle ${a}, ${b} \\rangle$.`];
    }
    const ref = toDeg(Math.atan(Math.abs(b / a)));
    const th = quad === 1 ? ref : quad === 2 ? 180 - ref : quad === 3 ? 180 + ref : 360 - ref;
    const rule = quad === 1 ? `\\theta = ${fmt(ref, 2)}^{\\circ}` : quad === 2 ? `\\theta = 180^{\\circ} - ${fmt(ref, 2)}^{\\circ}` : quad === 3 ? `\\theta = 180^{\\circ} + ${fmt(ref, 2)}^{\\circ}` : `\\theta = 360^{\\circ} - ${fmt(ref, 2)}^{\\circ}`;
    return prob(q, numAns(th, 1, { unit: "°" }),
      ["Find the reference angle with $\\tan^{-1}\\left|\\frac{b}{a}\\right|$.", "Decide which quadrant the vector points into and adjust."],
      [...pre, `Reference angle: $\\tan^{-1}\\left(\\frac{${Math.abs(b)}}{${Math.abs(a)}}\\right) \\approx ${fmt(ref, 3)}^{\\circ}$.`, `The vector points into quadrant ${ROMAN[quad]}, so $${rule} \\approx ${fmt(th, 3)}^{\\circ}$.`, `$\\theta \\approx ${fmt(roundTo(th, 1))}^{\\circ}$.`],
      { kind: "angle", v: [a, b] }, { visual: { type: "vectors", items: [[a, b, "v"]] }, unit: "°" });
  },
};

PC["pc.vecOps"] = {
  lesson: "Vectors are added component by component: $\\langle a, b \\rangle + \\langle c, d \\rangle = \\langle a + c, b + d \\rangle$. Subtraction works the same way.\n\nA **scalar multiple** stretches every component: $k\\langle a, b \\rangle = \\langle ka, kb \\rangle$. A negative $k$ also reverses the direction.\n\nFor a combination like $2\\vec{u} - 3\\vec{v}$, scale each vector first, then add the matching components.",
  gen(r, level) {
    const dim = level === 5 ? 3 : 2;
    const u = randVec(r, dim, -9, 9), v = randVec(r, dim, -9, 9);
    const [k, m] = level === 1 ? [1, 1] : level === 2 ? [1, -1] : level === 3 ? r.pick([[r.int(2, 5), 0], [r.int(-4, -2), 0], [1, r.int(2, 3)]]) : [r.nz(-4, 4), r.nz(-4, 4)];
    const res = u.map((x, i) => k * x + m * v[i]);
    const term = (c, name, first) => (c === 0 ? "" : `${c < 0 ? (first ? "-" : " - ") : first ? "" : " + "}${Math.abs(c) === 1 ? "" : Math.abs(c)}\\vec{${name}}`);
    const exprT = (term(k, "u", true) + term(m, "v", k === 0)).trim();
    const steps = [];
    if (Math.abs(k) !== 1 && k !== 0) steps.push(`$${k}\\vec{u} = ${vT(u.map((x) => k * x))}$.`);
    if (Math.abs(m) !== 1 && m !== 0) steps.push(`$${m}\\vec{v} = ${vT(v.map((x) => m * x))}$.`);
    steps.push(`Add matching components: $${exprT} = ${vT(res)}$.`);
    return prob(`Let $\\vec{u} = ${vT(u)}$ and $\\vec{v} = ${vT(v)}$. Find $${exprT}$.`, { kind: "tuple", items: res.map(intAns), display: `$${vT(res)}$` },
      ["Scale each vector by its number first.", "Then combine the $x$-components, the $y$-components" + (dim === 3 ? " and the $z$-components." : ".")],
      steps, { u, v, k, m }, dim === 2 && level <= 2 ? { visual: { type: "vectors", items: [[u[0], u[1], "u"], [v[0], v[1], "v"]] }, keypad: "point" } : { keypad: "point" });
  },
};

PC["pc.dot"] = {
  lesson: "The **dot product** of two vectors is a number: $\\langle a, b \\rangle\\cdot\\langle c, d \\rangle = ac + bd$ (add a third product in 3-D).\n\nGeometrically, $\\vec{u}\\cdot\\vec{v} = |\\vec{u}||\\vec{v}|\\cos\\theta$, where $\\theta$ is the angle between them.\n\nSo two non-zero vectors are **perpendicular** exactly when their dot product is $0$. A positive dot product means an acute angle; a negative one means obtuse.",
  gen(r, level) {
    if (level === 4) {
      const mu = r.int(2, 9), mv = r.int(2, 9), th = r.pick([0, 60, 90, 120, 180, 45, 135, 30, 150]);
      const c = exactTrig("cos", th);
      const [cq, cs] = CODEQS[c.code];
      const co = fMul(F(mu * mv * (c.neg ? -1 : 1)), cq);
      const val = surdAns(co, cs), show = surdT(co, cs);
      return prob(`$|\\vec{u}| = ${mu}$, $|\\vec{v}| = ${mv}$ and the angle between them is $${th}^{\\circ}$. Find $\\vec{u}\\cdot\\vec{v}$ exactly.`, val,
        ["Use $\\vec{u}\\cdot\\vec{v} = |\\vec{u}||\\vec{v}|\\cos\\theta$.", `$\\cos ${th}^{\\circ} = ${c.t}$.`],
        [`$\\vec{u}\\cdot\\vec{v} = ${mu}\\cdot ${mv}\\cdot\\cos ${th}^{\\circ} = ${mu * mv}\\cdot ${par(c.t)} = ${show}$.`], { kind: "angle", mu, mv, th });
    }
    if (level === 5) {
      const u = randVec(r, 2, -9, 9).map((x) => x || 1);
      const b = r.nz(-9, 9);
      // u . <k, b> = 0  ->  k = -u1 b / u0
      const k = F(-u[1] * b, u[0]);
      return prob(`Find $k$ so that $\\vec{u} = ${vT(u)}$ and $\\vec{v} = \\langle k, ${b} \\rangle$ are perpendicular.`, fracAns(k),
        ["Perpendicular vectors have dot product $0$.", `$${u[0]}k + (${u[1]})(${b}) = 0$.`],
        [`$\\vec{u}\\cdot\\vec{v} = ${u[0]}k + ${u[1] * b} = 0$.`, `$k = ${fTex(k)}$.`], { kind: "perp", u, b }, { prompt: "k =" });
    }
    const dim = level === 3 ? 3 : 2;
    const u = randVec(r, dim, level === 1 ? 0 : -9, 9), v = randVec(r, dim, level === 1 ? 0 : -9, 9);
    const d = dot(u, v);
    return prob(`Find $\\vec{u}\\cdot\\vec{v}$ for $\\vec{u} = ${vT(u)}$ and $\\vec{v} = ${vT(v)}$.`, intAns(d),
      ["Multiply matching components.", "Add the products."],
      [`$${u.map((x, i) => `(${x})(${v[i]})`).join(" + ")} = ${u.map((x, i) => x * v[i]).join(" + ").replace(/\+ -/g, "- ")} = ${d}$.`], { kind: "comp", u, v });
  },
};

PC["pc.vecAngle"] = {
  lesson: "Rearranging $\\vec{u}\\cdot\\vec{v} = |\\vec{u}||\\vec{v}|\\cos\\theta$ gives the angle between two vectors:\n$\\cos\\theta = \\dfrac{\\vec{u}\\cdot\\vec{v}}{|\\vec{u}||\\vec{v}|}$, with $0^{\\circ} \\le \\theta \\le 180^{\\circ}$.\n\nCompute the dot product and the two magnitudes, divide, then take $\\cos^{-1}$.\n\nIf the dot product is $0$ the vectors are perpendicular ($90^{\\circ}$). If one is a positive multiple of the other the angle is $0^{\\circ}$; a negative multiple gives $180^{\\circ}$.",
  gen(r, level) {
    const dim = level >= 4 ? 3 : 2;
    let u, v;
    for (let i = 0; i < 50; i++) {
      u = randVec(r, dim, level === 1 ? 0 : -8, 8); v = randVec(r, dim, level === 1 ? 0 : -8, 8);
      const d = dot(u, v);
      if (level === 5 && d >= 0) continue;
      if (Math.abs(d) < Math.sqrt(mag2(u) * mag2(v)) - 1e-9) break;
    }
    if (level === 3 && dim === 2 && r.chance(0.3)) { const k = r.nz(1, 2); v = [-u[1] * k, u[0] * k]; }
    const d = dot(u, v), mu = mag2(u), mv = mag2(v);
    const c = d / Math.sqrt(mu * mv);
    const th = toDeg(Math.acos(Math.max(-1, Math.min(1, c))));
    return prob(`Find the angle between $\\vec{u} = ${vT(u)}$ and $\\vec{v} = ${vT(v)}$, in degrees rounded to the nearest tenth.`, numAns(th, 1, { unit: "°" }),
      ["Compute $\\vec{u}\\cdot\\vec{v}$, $|\\vec{u}|$ and $|\\vec{v}|$.", "$\\theta = \\cos^{-1}\\left(\\frac{\\vec{u}\\cdot\\vec{v}}{|\\vec{u}||\\vec{v}|}\\right)$."],
      [`$\\vec{u}\\cdot\\vec{v} = ${d}$, $|\\vec{u}| = ${sqrtTex(mu)}$, $|\\vec{v}| = ${sqrtTex(mv)}$.`, `$\\cos\\theta = \\frac{${d}}{${sqrtTex(mu)}\\cdot ${sqrtTex(mv)}} \\approx ${fmt(c, 4)}$.`, `$\\theta \\approx ${fmt(th, 3)}^{\\circ} \\approx ${fmt(roundTo(th, 1))}^{\\circ}$.`],
      { u, v }, { unit: "°" });
  },
};

PC["pc.unitVec"] = {
  lesson: "A **unit vector** has length $1$. To get the unit vector in the direction of $\\vec{v}$, divide by its magnitude:\n$\\hat{v} = \\dfrac{\\vec{v}}{|\\vec{v}|}$.\n\nExample: $\\vec{v} = \\langle 6, -8 \\rangle$ has $|\\vec{v}| = 10$, so $\\hat{v} = \\left\\langle \\frac{3}{5}, -\\frac{4}{5} \\right\\rangle$.\n\nWhen the magnitude is a square root, rationalise each component: $\\frac{2}{\\sqrt{5}} = \\frac{2\\sqrt{5}}{5}$.",
  gen(r, level) {
    let v, pre = [];
    if (level === 1) { const [a, b] = r.pick(TRIPLES.slice(0, 3)); v = r.shuffle([a, b]); }
    else if (level === 2) { const [a, b] = r.pick(TRIPLES); const k = r.int(1, 3); v = r.shuffle([a * k * r.sign(), b * k * r.sign()]); }
    else if (level === 3) { for (let i = 0; i < 30; i++) { v = randVec(r, 2, -6, 6); if (surd(mag2(v)).m !== 1 && v.every((x) => x !== 0)) break; } }
    else if (level === 4) {
      for (let i = 0; i < 30; i++) { v = randVec(r, 2, -7, 7); if (v.every((x) => x !== 0)) break; }
      const P = [r.int(-5, 5), r.int(-5, 5)];
      pre = [`$\\overrightarrow{PQ} = ${vT(v)}$.`];
      v._pq = [P, [P[0] + v[0], P[1] + v[1]]];
    } else v = signed3(r, r.pick(QUADS3));
    const n = mag2(v), { k, m } = surd(n);
    const comps = v.map((x) => F(x, k * m)); // x/(k sqrt m) = x sqrt(m)/(k m)
    const items = comps.map((c) => surdAns(c, m));
    const show = comps.map((c) => surdT(c, m));
    const q = v._pq ? `Find the unit vector in the direction from $P(${v._pq[0].join(", ")})$ to $Q(${v._pq[1].join(", ")})$. Give exact components.` : `Find the unit vector in the direction of $\\vec{v} = ${vT(v)}$. Give exact components.`;
    const vv = v.slice();
    return prob(q, { kind: "tuple", items, display: `$\\left\\langle ${show.join(", ")} \\right\\rangle$` },
      ["Find $|\\vec{v}|$ first.", "Divide every component by $|\\vec{v}|$" + (m !== 1 ? " and rationalise." : ".")],
      [...pre, `$|\\vec{v}| = \\sqrt{${n}}${k > 1 || m === 1 ? ` = ${sqrtTex(n)}` : ""}$.`, `$\\hat{v} = \\frac{1}{${sqrtTex(n)}}${vT(vv)} = \\left\\langle ${show.join(", ")} \\right\\rangle$.`],
      { v: vv }, { keypad: "point" });
  },
};

/* ------------------------------------------------------------ polar */
const CODEQS = { "0": [F(0), 1], "1/2": [F(1, 2), 1], "r2/2": [F(1, 2), 2], "r3/2": [F(1, 2), 3], "1": [F(1), 1] };
function rTimes(rr, fn, deg) { // r * cos/sin(deg) exactly -> {c, s}
  const v = exactTrig(fn, deg);
  const [q, s] = CODEQS[v.code];
  return { c: fMul(F(rr * (v.neg ? -1 : 1)), q), s };
}
PC["pc.polar"] = {
  lesson: (p) => "A point in **polar coordinates** $(r, \\theta)$ is $r$ units from the origin in the direction $\\theta$.\n\n" + (p.dir === "r2p"
    ? "From rectangular $(x, y)$: $r = \\sqrt{x^2 + y^2}$ and $\\tan\\theta = \\frac{y}{x}$. Choose $\\theta$ in the quadrant of the point, not just the calculator's $\\tan^{-1}$ value.\n\nEvery point has many polar names; here use $r > 0$ and $0 \\le \\theta < 2\\pi$."
    : "To convert to rectangular: $x = r\\cos\\theta$ and $y = r\\sin\\theta$.\n\nIf $r$ is negative, the point is in the opposite direction from $\\theta$; the formulas take care of this automatically."),
  gen(r, level, p) {
    if (p.dir === "r2p") {
      if (level === 5 && r.chance(0.5)) {
        const [a, b, h] = r.pick(TRIPLES.slice(0, 3));
        const x = a * r.sign(), y = b * r.sign();
        let th = Math.atan2(y, x); if (th < 0) th += 2 * Math.PI;
        return prob(`Convert $(${x}, ${y})$ to polar coordinates $(r, \\theta)$ with $r > 0$ and $0 \\le \\theta < 2\\pi$. Give $\\theta$ in radians rounded to the nearest hundredth.`, { kind: "tuple", items: [intAns(h), numAns(th, 2)] },
          ["$r = \\sqrt{x^2 + y^2}$.", "Find the reference angle with $\\tan^{-1}\\left|\\frac{y}{x}\\right|$ and place it in the right quadrant."],
          [`$r = \\sqrt{${x * x} + ${y * y}} = ${h}$.`, `The point is in quadrant ${ROMAN[quadOf(toDeg(th))]}, so $\\theta \\approx ${fmt(th, 4)}$.`, `$(r, \\theta) \\approx (${h}, ${fmt(roundTo(th, 2))})$.`],
          { x, y }, { keypad: "point" });
      }
      let deg;
      const k = r.int(1, 5);
      if (level === 1) deg = r.pick([45, 90, 0]);
      else if (level === 2) deg = r.pick([30, 60, 45]);
      else if (level === 3) deg = r.pick(NONQUAD.filter((d) => d > 90));
      else deg = r.pick(SPECIAL);
      const ref = refAng(deg);
      const rr = ref === 45 ? null : 2 * k; // 45-type: x=±k, y=±k, r = k sqrt2
      let X, Y, rAns, rT;
      if (ref === 45) { X = { c: F(k * Math.sign(Math.cos(toRad(deg)))), s: 1 }; Y = { c: F(k * Math.sign(Math.sin(toRad(deg)))), s: 1 }; rAns = surdAns(F(k), 2); rT = surdT(F(k), 2); }
      else { X = rTimes(rr, "cos", deg); Y = rTimes(rr, "sin", deg); rAns = intAns(rr); rT = String(rr); }
      const xT = surdT(X.c, X.s), yT = surdT(Y.c, Y.s);
      const thT = piTex(degPi(deg));
      const xv = fVal(X.c) * Math.sqrt(X.s), yv = fVal(Y.c) * Math.sqrt(Y.s);
      return prob(`Convert the point $\\left(${xT}, ${yT}\\right)$ to polar coordinates $(r, \\theta)$ with $r > 0$ and $0 \\le \\theta < 2\\pi$. Give exact values.`,
        { kind: "tuple", items: [rAns, exAns(piExpr(degPi(deg)), thT)], display: `$\\left(${rT}, ${thT}\\right)$` },
        ["$r = \\sqrt{x^2 + y^2}$.", "Use the signs of $x$ and $y$ to choose the quadrant of $\\theta$."],
        [`$r = \\sqrt{\\left(${xT}\\right)^2 + \\left(${yT}\\right)^2} = ${rT}$.`, deg % 90 === 0 ? `The point is on an axis, so $\\theta = ${thT}$.` : `$\\tan\\theta = \\frac{y}{x}$ gives reference angle $${piTex(degPi(ref))}$; the point is in quadrant ${ROMAN[quadOf(deg)]}, so $\\theta = ${thT}$.`, `$(r, \\theta) = \\left(${rT}, ${thT}\\right)$.`],
        { x: xv, y: yv }, { keypad: "point" });
    }
    let deg, rr = r.int(2, 8);
    const unit = level === 1 ? "deg" : "rad";
    if (level <= 2) deg = r.pick([30, 45, 60, 90]);
    else deg = r.pick(SPECIAL.filter((d) => d > 0));
    if (level >= 4) rr *= r.chance(level === 4 ? 0.7 : 0.4) ? -1 : 1;
    if (level === 5 && r.chance(0.6)) deg = -r.pick(NONQUAD);
    const X = rTimes(rr, "cos", deg), Y = rTimes(rr, "sin", deg);
    const xT = surdT(X.c, X.s), yT = surdT(Y.c, Y.s);
    const aT = angTex(deg, unit);
    return prob(`Convert the polar point $\\left(${rr}, ${aT}\\right)$ to rectangular coordinates. Give exact values.`,
      { kind: "tuple", items: [surdAns(X.c, X.s), surdAns(Y.c, Y.s)], display: `$\\left(${xT}, ${yT}\\right)$` },
      ["$x = r\\cos\\theta$, $y = r\\sin\\theta$.", `$\\cos ${par(aT)} = ${exactTrig("cos", deg).t}$ and $\\sin ${par(aT)} = ${exactTrig("sin", deg).t}$.`],
      [`$x = ${rr}\\cos ${par(aT)} = ${rr}\\cdot ${par(exactTrig("cos", deg).t)} = ${xT}$.`, `$y = ${rr}\\sin ${par(aT)} = ${rr}\\cdot ${par(exactTrig("sin", deg).t)} = ${yT}$.`, `The point is $\\left(${xT}, ${yT}\\right)$.`],
      { r: rr, deg }, { keypad: "point" });
  },
};

PC["pc.deMoivre"] = {
  lesson: "A complex number $a + bi$ can be written in polar form $r(\\cos\\theta + i\\sin\\theta)$, where $r = \\sqrt{a^2 + b^2}$ and $\\theta$ is its angle from the positive real axis.\n\n**De Moivre's theorem:** $\\left[r(\\cos\\theta + i\\sin\\theta)\\right]^n = r^n(\\cos n\\theta + i\\sin n\\theta)$. Raise the modulus to the power and multiply the angle.\n\nExample: $1 + i = \\sqrt{2}(\\cos 45^{\\circ} + i\\sin 45^{\\circ})$, so $(1 + i)^4 = 4(\\cos 180^{\\circ} + i\\sin 180^{\\circ}) = -4$.",
  gen(r, level) {
    let re0, im0, n, zT, modT, mod, deg, rn;
    if (level <= 3) {
      const sx = level === 1 ? 1 : r.sign(), sy = r.sign();
      re0 = sx; im0 = sy; n = level === 1 ? r.int(2, 5) : level === 2 ? r.int(3, 6) : r.int(5, 8);
      zT = `${sx < 0 ? "-" : ""}1 ${sy < 0 ? "-" : "+"} i`; modT = "\\sqrt{2}"; mod = Math.SQRT2;
      deg = mod360(Math.round(toDeg(Math.atan2(sy, sx))));
    } else if (level === 4) {
      const t = r.pick([[Math.sqrt(3), 1, "\\sqrt{3} + i", 30], [1, Math.sqrt(3), "1 + \\sqrt{3}i", 60], [-Math.sqrt(3), 1, "-\\sqrt{3} + i", 150], [1, -Math.sqrt(3), "1 - \\sqrt{3}i", 300]]);
      [re0, im0, zT, deg] = t; n = r.pick([3, 6, 3]); modT = "2"; mod = 2;
    } else {
      const rr = r.int(1, 3); deg = r.pick(NONQUAD.concat([90, 180]));
      const opts = []; for (let k = 2; k <= 8; k++) if ((k * deg) % 90 === 0) opts.push(k);
      n = r.pick(opts.length ? opts : [4]);
      re0 = rr * Math.cos(toRad(deg)); im0 = rr * Math.sin(toRad(deg)); mod = rr; modT = String(rr);
      zT = null;
      const aT = piTex(degPi(deg));
      zT = `${rr === 1 ? "" : rr}\\left(\\cos ${aT} + i\\sin ${aT}\\right)`;
    }
    const big = mod ** n;
    const nd = mod360(n * deg);
    const re = Math.round(big * Math.cos(toRad(nd))), im = Math.round(big * Math.sin(toRad(nd)));
    const rnT = mod === Math.SQRT2 ? (n % 2 === 0 ? String(2 ** (n / 2)) : `${2 ** ((n - 1) / 2) === 1 ? "" : 2 ** ((n - 1) / 2)}\\sqrt{2}`) : String(Math.round(big));
    rn = rnT;
    const cT = exactTrig("cos", nd).t, sT = exactTrig("sin", nd).t;
    const resT = re === 0 && im === 0 ? "0" : tidy(`${re !== 0 ? re : ""}${im !== 0 ? `${re !== 0 ? (im > 0 ? " + " : " - ") : im < 0 ? "-" : ""}${Math.abs(im) === 1 ? "" : Math.abs(im)}i` : ""}`);
    return prob(`Use De Moivre's theorem to write $\\left(${zT}\\right)^{${n}}$ in the form $a + bi$.`, { kind: "complex", re, im },
      [level <= 4 ? `Write $${zT}$ in polar form: find its modulus and angle.` : "The number is already in polar form.", `Raise the modulus to the power ${n} and multiply the angle by ${n}.`],
      [`Polar form: modulus $${modT}$, angle $${degTex(deg)}$.`, `$\\left(${zT}\\right)^{${n}} = \\left(${modT}\\right)^{${n}}\\left(\\cos ${n * deg}^{\\circ} + i\\sin ${n * deg}^{\\circ}\\right)$.`, `$${n * deg}^{\\circ}$ is coterminal with $${nd}^{\\circ}$: $\\cos = ${cT}$, $\\sin = ${sT}$, and $\\left(${modT}\\right)^{${n}} = ${rn}$.`, `Result: $${resT}$.`],
      { re0, im0, n });
  },
};

/* ----------------------------------------------------------- conics */
// a list of [coef, varTeX] -> "3x^{2} - y + 4"
function linTerms(terms) {
  let out = "";
  for (const [c0, v] of terms) {
    const c = frac(c0);
    if (c.n === 0) continue;
    const ab = fAbs(c), one = ab.n === 1 && ab.d === 1 && v;
    const body = (one ? "" : fTex(ab)) + v;
    out += out ? (c.n < 0 ? " - " : " + ") + body : (c.n < 0 ? "-" : "") + body;
  }
  return out || "0";
}
const CV = ["x^{2}", "y^{2}", "x", "y", ""];
function conicCo(type, h, k, X, Y, extra) { // general-form [A, C, D, E, F]
  if (type === "circle") return [1, 1, -2 * h, -2 * k, h * h + k * k - X].map((v) => F(v));
  if (type === "parabolaX") return [F(1), F(0), F(-2 * h), F(-X), F(h * h + X * k)]; // (x-h)^2 = X (y-k)
  if (type === "parabolaY") return [F(0), F(1), F(-X), F(-2 * k), F(k * k + X * h)]; // (y-k)^2 = X (x-h)
  const [sx, sy] = extra; // sx*Y*(x-h)^2 + sy*X*(y-k)^2 - X*Y
  return [sx * Y, sy * X, -2 * sx * Y * h, -2 * sy * X * k, sx * Y * h * h + sy * X * k * k - X * Y].map((v) => F(v));
}
const coExpr = (co) => `(${fStr(co[0])})*x^2+(${fStr(co[1])})*y^2+(${fStr(co[2])})*x+(${fStr(co[3])})*y+(${fStr(co[4])})`;
function generalTex(r, co, mult = 1, mix = false, move = false) {
  let terms = co.map((c, i) => [fMul(c, F(mult)), CV[i]]).filter((t) => t[0].n !== 0);
  if (mix) { const sq = terms.filter((t) => /\^/.test(t[1])), rest = terms.filter((t) => !/\^/.test(t[1])); terms = [...r.shuffle(sq), ...r.shuffle(rest)]; if (r.chance()) terms = r.shuffle(terms); }
  let lhs = terms, rhs = [];
  if (move) { lhs = []; terms.forEach((t, i) => ((i > 0 && r.chance(0.4)) || (i === terms.length - 1 && !rhs.length) ? rhs.push([fNeg(t[0]), t[1]]) : lhs.push(t))); if (!lhs.length) { lhs = [rhs.shift()]; lhs[0] = [fNeg(lhs[0][0]), lhs[0][1]]; } }
  return `${linTerms(lhs)} = ${rhs.length ? linTerms(rhs) : "0"}`;
}
const stdTex = {
  circle: (h, k, X) => `${sqTex("x", h)} + ${sqTex("y", k)} = ${X}`,
  conic: (h, k, X, Y, sx, sy) => { const xt = `\\frac{${sqTex("x", h)}}{${X}}`, yt = `\\frac{${sqTex("y", k)}}{${Y}}`; return sx > 0 ? `${xt} ${sy > 0 ? "+" : "-"} ${yt} = 1` : `${yt} - ${xt} = 1`; },
  parabolaX: (h, k, c) => `${sqTex("x", h)} = ${c === 1 ? "" : c === -1 ? "-" : c}${k === 0 ? "y" : shiftTex("y", k)}`,
  parabolaY: (h, k, c) => `${sqTex("y", k)} = ${c === 1 ? "" : c === -1 ? "-" : c}${h === 0 ? "x" : shiftTex("x", h)}`,
};
const CONIC_NAMES = { circle: "Circle", ellipse: "Ellipse", parabola: "Parabola", hyperbola: "Hyperbola" };

PC["pc.conicType"] = {
  lesson: "The graph of $Ax^2 + Cy^2 + Dx + Ey + F = 0$ (no $xy$ term) is a conic section. Look only at the squared terms once everything is on one side:\n\n**Circle:** $A = C$. **Ellipse:** $A$ and $C$ have the same sign but $A \\ne C$. **Hyperbola:** $A$ and $C$ have opposite signs. **Parabola:** only one variable is squared ($A = 0$ or $C = 0$).\n\nIn standard form the clues are the same: a plus between two squared fractions means ellipse (circle if the denominators match), a minus means hyperbola, and a single squared variable means parabola.\n\nIf terms are split across the equals sign, move them all to one side first: signs change when a term crosses over.",
  gen(r, level) {
    const kind = r.pick(["circle", "ellipse", "parabola", "hyperbola"]);
    const h = r.int(-5, 5), k = r.int(-5, 5);
    let co, std;
    if (kind === "circle") { const R = r.int(1, 7); co = conicCo("circle", h, k, R * R); std = stdTex.circle(h, k, R * R); }
    else if (kind === "parabola") { const c = r.nz(-12, 12), t = r.pick(["parabolaX", "parabolaY"]); co = conicCo(t, h, k, c); std = stdTex[t](h, k, c); }
    else {
      let X = r.int(2, 9) ** 1, Y = r.int(2, 9);
      if (X === Y) Y = X + 1;
      X = r.pick([4, 9, 16, 25, 2, 3, 5, 36]); Y = r.pick([4, 9, 16, 25, 7, 8, 49, 1].filter((v) => v !== X));
      const [sx, sy] = kind === "ellipse" ? [1, 1] : r.pick([[1, -1], [-1, 1]]);
      co = conicCo(kind, h, k, X, Y, [sx, sy]); std = stdTex.conic(h, k, X, Y, sx, sy);
    }
    let eqT;
    if (level <= 2) eqT = std;
    else { const g = co.reduce((a, c) => gcd(a, c.n), 0) || 1; co = co.map((c) => fDiv(c, F(g))); eqT = generalTex(r, co, level >= 4 ? r.pick([1, 2, -1, 3]) : 1, level >= 4, level === 5); }
    const m = mc(r, Object.keys(CONIC_NAMES).map((key) => ({ key, t: CONIC_NAMES[key] })), kind);
    const A = co[0].n * co[1].d, C = co[1].n * co[0].d;
    return prob(`What type of conic section is the graph of $${eqT}$?`, m.a,
      [level >= 3 ? "Collect every term on one side, then look only at the $x^2$ and $y^2$ coefficients." : "Look at how the squared terms are combined.", "Same coefficient: circle. Same sign: ellipse. Opposite signs: hyperbola. Only one squared variable: parabola."],
      level <= 2 ? [kind === "parabola" ? "Only one variable is squared, so it is a parabola." : kind === "circle" ? "Both squares are added with equal denominators (radius squared on the right), so it is a circle." : kind === "ellipse" ? "Two squared terms are added with different denominators, so it is an ellipse." : "The squared terms are subtracted, so it is a hyperbola.", `Answer: ${CONIC_NAMES[kind]}.`]
        : [`With everything on one side, the $x^2$ coefficient is proportional to ${A} and the $y^2$ coefficient to ${C}.`, kind === "parabola" ? "One of them is zero, so it is a parabola." : kind === "circle" ? "They are equal, so it is a circle." : kind === "ellipse" ? "They have the same sign but are different, so it is an ellipse." : "They have opposite signs, so it is a hyperbola.", `Answer: ${CONIC_NAMES[kind]}.`],
      { eq: coExpr(co), options: m.keys }, { choices: m.choices });
  },
};

PC["pc.circle"] = {
  lesson: "A circle with centre $(h, k)$ and radius $r$ has equation $(x - h)^2 + (y - k)^2 = r^2$.\n\nIf the equation is expanded, like $x^2 + y^2 - 6x + 4y - 12 = 0$, **complete the square** in $x$ and in $y$: group the $x$ terms and the $y$ terms, move the constant across, and add $\\left(\\frac{b}{2}\\right)^2$ for each group to both sides.\n\n$x^2 - 6x + 9 + y^2 + 4y + 4 = 12 + 9 + 4$ gives $(x - 3)^2 + (y + 2)^2 = 25$: centre $(3, -2)$, radius $5$.\n\nIf $x^2$ and $y^2$ have a coefficient other than $1$, divide the whole equation by it first. Watch the signs: $(x + 2)^2$ means $h = -2$.",
  gen(r, level) {
    const h = level <= 2 ? r.int(-6, 6) : r.int(-9, 9), k = level <= 2 ? r.int(-6, 6) : r.int(-9, 9);
    let R2, R;
    if (level === 5) { for (let i = 0; i < 20; i++) { R2 = r.int(2, 50); if (surd(R2).m !== 1) break; } }
    else { R = r.int(1, 9); R2 = R * R; }
    const co = conicCo("circle", h, k, R2);
    const mult = level === 4 || (level === 5 && r.chance()) ? r.pick([2, 3, 4]) : 1;
    const eqT = level === 1 ? stdTex.circle(h, k, R2) : generalTex(r, co, mult, false, level === 5 && r.chance(0.4));
    const ask = r.chance() ? "centre" : "radius";
    const a = ask === "centre" ? { kind: "tuple", items: [intAns(h), intAns(k)], display: `$(${h}, ${k})$` } : sqrtAns(R2);
    const D = -2 * h, E = -2 * k, Fc = h * h + k * k - R2;
    const steps = [];
    if (level > 1) {
      if (mult !== 1) steps.push(`Divide everything by ${mult} so $x^2$ and $y^2$ have coefficient $1$.`);
      steps.push(`Group and move the constant: $(x^2 ${D ? (D > 0 ? "+" : "-") + " " + Math.abs(D) + "x" : ""}) + (y^2 ${E ? (E > 0 ? "+" : "-") + " " + Math.abs(E) + "y" : ""}) = ${-Fc}$.`);
      steps.push(`Complete the squares by adding $${h * h}$ and $${k * k}$ to both sides: $${sqTex("x", h)} + ${sqTex("y", k)} = ${R2}$.`);
    }
    steps.push(`Centre $(${h}, ${k})$, radius $\\sqrt{${R2}}${surd(R2).m === 1 ? ` = ${Math.sqrt(R2)}` : surd(R2).k > 1 ? ` = ${sqrtTex(R2)}` : ""}$.`);
    steps.push(ask === "centre" ? `The centre is $(${h}, ${k})$.` : `The radius is $${sqrtTex(R2)}$.`);
    return prob(`Find the ${ask === "centre" ? "centre" : "radius"} of the circle $${eqT}$.${ask === "radius" ? " Give an exact answer." : ""}`, a,
      [level === 1 ? "Compare with $(x - h)^2 + (y - k)^2 = r^2$." : "Complete the square in $x$ and in $y$.", ask === "centre" ? "The centre is $(h, k)$; mind the signs inside the brackets." : "The right side is $r^2$; take its square root."],
      steps, { eq: coExpr(co), ask }, ask === "centre" ? { keypad: "point" } : {});
  },
};

PC["pc.parabola"] = {
  lesson: "A parabola is the set of points equally distant from a point (the **focus**) and a line (the **directrix**).\n\n$(x - h)^2 = 4p(y - k)$ opens up ($p > 0$) or down ($p < 0$): vertex $(h, k)$, focus $(h, k + p)$, directrix $y = k - p$.\n$(y - k)^2 = 4p(x - h)$ opens right or left: vertex $(h, k)$, focus $(h + p, k)$, directrix $x = h - p$.\n\nThe number in front of the bracket is $4p$, so divide it by $4$ to get $p$. For $y = a(x - h)^2 + k$, rewrite as $(x - h)^2 = \\frac{1}{a}(y - k)$, so $4p = \\frac{1}{a}$. If the equation is expanded, complete the square first.",
  gen(r, level) {
    const orient = r.pick(["X", "Y"]); // X: (x-h)^2 = c(y-k)
    let h = 0, k = 0, c, aForm = null;
    if (level >= 2) { h = r.int(-6, 6); k = r.int(-6, 6); }
    if (level <= 2) c = 4 * r.nz(-4, 4);
    else if (level === 3) { do c = r.nz(-14, 14); while (c % 4 === 0); }
    else c = r.nz(-12, 12);
    let cq = F(c);
    let eqT, co;
    if (level === 4) {
      aForm = r.pick([F(1, 4), F(-1, 4), F(1, 8), F(-1, 8), F(1, 2), F(-1, 2), F(1), F(-1), F(2), F(1, 12)]);
      cq = fDiv(F(1), aForm);
      const v = orient === "X" ? ["y", "x", h, k] : ["x", "y", k, h];
      eqT = `${v[0]} = ${fEq(aForm, F(1)) ? "" : fEq(aForm, F(-1)) ? "-" : fTex(aForm)}${sqTex(v[1], v[2])}${v[3] ? (v[3] > 0 ? ` + ${v[3]}` : ` - ${-v[3]}`) : ""}`;
      co = orient === "X" ? [aForm, F(0), fMul(aForm, F(-2 * h)), F(-1), fAdd(fMul(aForm, F(h * h)), F(k))] : [F(0), aForm, F(-1), fMul(aForm, F(-2 * k)), fAdd(fMul(aForm, F(k * k)), F(h))];
    } else {
      co = conicCo(orient === "X" ? "parabolaX" : "parabolaY", h, k, c);
      eqT = level === 5 ? generalTex(r, co, 1, true, false) : stdTex[orient === "X" ? "parabolaX" : "parabolaY"](h, k, c);
    }
    const p = fDiv(cq, F(4));
    const ask = level === 1 ? r.pick(["focus", "directrix"]) : r.pick(["vertex", "focus", "directrix", "focus"]);
    const focus = orient === "X" ? [F(h), fAdd(F(k), p)] : [fAdd(F(h), p), F(k)];
    const dirV = orient === "X" ? fSub(F(k), p) : fSub(F(h), p);
    const dv = orient === "X" ? "y" : "x";
    let a;
    if (ask === "vertex") a = { kind: "tuple", items: [intAns(h), intAns(k)], display: `$(${h}, ${k})$` };
    else if (ask === "focus") a = { kind: "tuple", items: focus.map((q) => fracAns(q)), display: `$\\left(${focus.map(fTex).join(", ")}\\right)$` };
    else a = { kind: "eq", value: `${dv}=${fStr(dirV)}`, vars: ["x", "y"], display: `$${dv} = ${fTex(dirV)}$` };
    const sq = orient === "X" ? "x" : "y", lin = orient === "X" ? "y" : "x";
    const steps = [];
    if (level === 5) steps.push(`Complete the square in $${sq}$: $${sqTex(sq, orient === "X" ? h : k)} = ${c === 1 ? "" : c === -1 ? "-" : c}${shiftTex(lin, orient === "X" ? k : h)}$.`);
    if (level === 4) steps.push(`Rewrite as $${sqTex(sq, orient === "X" ? h : k)} = ${fTex(cq)}${shiftTex(lin, orient === "X" ? k : h)}$.`);
    steps.push(`Vertex $(${h}, ${k})$ and $4p = ${fTex(cq)}$, so $p = ${fTex(p)}$ (opens ${orient === "X" ? (p.n > 0 ? "up" : "down") : p.n > 0 ? "right" : "left"}).`);
    steps.push(ask === "vertex" ? `The vertex is $(${h}, ${k})$.` : ask === "focus" ? `Focus: move $p$ from the vertex along the axis: $\\left(${focus.map(fTex).join(", ")}\\right)$.` : `Directrix: $p$ on the other side of the vertex: $${dv} = ${fTex(dirV)}$.`);
    return prob(`Find the ${ask} of the parabola $${eqT}$.`, a,
      [level === 5 ? `Complete the square in $${sq}$ to reach $(${sq} - \\_)^2 = 4p(${lin} - \\_)$.` : level === 4 ? "Rewrite it in the form $(x - h)^2 = 4p(y - k)$ (or with $x$ and $y$ swapped)." : "Read off the vertex and the value of $4p$.", ask === "directrix" ? "The directrix is $|p|$ units from the vertex, on the side away from the focus." : ask === "focus" ? "The focus is $p$ units from the vertex, inside the curve." : "The vertex is $(h, k)$."],
      steps, { eq: coExpr(co), orient, ask }, ask !== "directrix" ? { keypad: "point" } : {});
  },
};

function plusSurd(h, c, s) { // h + c*sqrt(s) as answer + tex
  c = frac(c);
  if (s === 1) return { a: fracAns(fAdd(F(h), c)), t: fTex(fAdd(F(h), c)) };
  const t = h === 0 ? surdT(c, s) : `${h} ${c.n < 0 ? "-" : "+"} ${surdT(fAbs(c), s)}`;
  const e = h === 0 ? surdE(c, s) : `${h}+${surdE(c, s)}`;
  return { a: exAns(e, t), t };
}
PC["pc.ellipseHyp"] = {
  lesson: (p) => (p.type === "hyperbola"
    ? "A hyperbola centred at $(h, k)$ opening left and right is $\\dfrac{(x - h)^2}{a^2} - \\dfrac{(y - k)^2}{b^2} = 1$; if the $y$ term comes first it opens up and down.\n\n$a^2$ is always under the **positive** term (it need not be the larger number). The vertices are $a$ units from the centre along that axis.\n\nThe foci are $c$ units from the centre, where $c^2 = a^2 + b^2$ (note the plus sign)."
    : "An ellipse centred at $(h, k)$ is $\\dfrac{(x - h)^2}{\\square} + \\dfrac{(y - k)^2}{\\square} = 1$. The **larger** denominator is $a^2$, where $a$ is the semi-major axis; the smaller is $b^2$.\n\nThe major axis runs in the direction of the variable with the larger denominator. The vertices are $a$ units from the centre along it.\n\nThe foci lie on the major axis, $c$ units from the centre, where $c^2 = a^2 - b^2$.")
    + "\n\nIf the equation is expanded, complete the square in $x$ and $y$ and divide so the right side is $1$.",
  gen(r, level, p) {
    const hyp = p.type === "hyperbola";
    const h = level === 1 ? 0 : r.int(-6, 6), k = level === 1 ? 0 : r.int(-6, 6);
    let a, b, c2;
    const trip = hyp ? [[3, 4], [4, 3], [5, 12], [6, 8], [8, 6], [12, 5]] : [[5, 4], [5, 3], [13, 12], [10, 8], [10, 6], [13, 5]];
    if (level <= 2) [a, b] = r.pick(trip);
    else { for (let i = 0; i < 30; i++) { a = r.int(2, 9); b = r.int(1, 8); if (hyp || a > b) break; } if (!hyp && a <= b) [a, b] = [5, 2]; }
    c2 = hyp ? a * a + b * b : a * a - b * b;
    const horiz = level <= 2 ? true : r.chance();
    const X = horiz ? a * a : b * b, Y = horiz ? b * b : a * a; // denominators under x and y
    const sx = hyp ? (horiz ? 1 : -1) : 1, sy = hyp ? (horiz ? -1 : 1) : 1;
    let co = conicCo("conic", h, k, X, Y, [sx, sy]);
    const general = level >= 4;
    let eqT;
    if (general) { const g = co.reduce((acc, q) => gcd(acc, q.n), 0) || 1; co = co.map((q) => fDiv(q, F(g))); eqT = generalTex(r, co, 1, false, false); }
    else eqT = stdTex.conic(h, k, X, Y, sx, sy);
    const asks = level === 1 ? ["a", "b", "c"] : level === 2 ? ["centre", "focus"] : level === 3 ? ["c", "focus"] : level === 4 ? ["centre", "a", "b"] : ["focus", "c"];
    const ask = r.pick(asks);
    const cs = surd(c2);
    const foc = plusSurd(horiz ? h : k, F(cs.k), cs.m);
    let a1, what;
    if (ask === "centre") { a1 = { kind: "tuple", items: [intAns(h), intAns(k)], display: `$(${h}, ${k})$` }; what = "the centre"; }
    else if (ask === "a") { a1 = intAns(a); what = hyp ? "$a$ (the distance from the centre to a vertex)" : "$a$, the length of the semi-major axis"; }
    else if (ask === "b") { a1 = intAns(b); what = hyp ? "$b$" : "$b$, the length of the semi-minor axis"; }
    else if (ask === "c") { a1 = sqrtAns(c2); what = "$c$, the distance from the centre to each focus (exact)"; }
    else {
      const items = horiz ? [foc.a, intAns(k)] : [intAns(h), foc.a];
      a1 = { kind: "tuple", items, display: horiz ? `$\\left(${foc.t}, ${k}\\right)$` : `$\\left(${h}, ${foc.t}\\right)$` };
      what = `the focus with the larger ${horiz ? "$x$" : "$y$"}-coordinate (exact)`;
    }
    const steps = [];
    if (general) steps.push(`Complete the squares and divide to get $${stdTex.conic(h, k, X, Y, sx, sy)}$.`);
    steps.push(`Centre $(${h}, ${k})$. ${hyp ? `The positive term has denominator $a^2 = ${a * a}$, so $a = ${a}$, and $b^2 = ${b * b}$, so $b = ${b}$.` : `The larger denominator is $a^2 = ${a * a}$ (under $${horiz ? "x" : "y"}$), so $a = ${a}$; $b^2 = ${b * b}$, so $b = ${b}$.`} The ${hyp ? "transverse" : "major"} axis is ${horiz ? "horizontal" : "vertical"}.`);
    if (ask === "c" || ask === "focus") steps.push(`$c^2 = a^2 ${hyp ? "+" : "-"} b^2 = ${a * a} ${hyp ? "+" : "-"} ${b * b} = ${c2}$, so $c = ${sqrtTex(c2)}$.`);
    if (ask === "focus") steps.push(`The foci are $c$ units from the centre along the ${horiz ? "horizontal" : "vertical"} axis; the one with the larger coordinate is $${horiz ? `\\left(${foc.t}, ${k}\\right)` : `\\left(${h}, ${foc.t}\\right)`}$.`);
    else steps.push(`Answer: ${ask === "centre" ? `$(${h}, ${k})$` : ask === "a" ? `$a = ${a}$` : ask === "b" ? `$b = ${b}$` : `$c = ${sqrtTex(c2)}$`}.`);
    return prob(`For the ${hyp ? "hyperbola" : "ellipse"} $${eqT}$, find ${what}.`, a1,
      [general ? "Complete the square in $x$ and $y$, then divide so the right side equals $1$." : `Identify the centre and the two denominators.`, hyp ? "For a hyperbola $c^2 = a^2 + b^2$, and $a^2$ sits under the positive term." : "For an ellipse $a^2$ is the larger denominator and $c^2 = a^2 - b^2$."],
      steps, { eq: coExpr(co), type: hyp ? "hyperbola" : "ellipse", ask }, ask === "centre" || ask === "focus" ? { keypad: "point" } : {});
  },
};

PC["pc.parametric"] = {
  lesson: "Parametric equations give $x$ and $y$ separately in terms of a parameter $t$. To find an ordinary equation in $x$ and $y$, **eliminate** $t$.\n\nIf one equation is easy to solve for $t$ (like $x = t + 2$, so $t = x - 2$), substitute into the other.\n\nFor sines and cosines, isolate them and use $\\cos^2 t + \\sin^2 t = 1$: from $x = 3\\cos t$ and $y = 3\\sin t$ we get $\\left(\\frac{x}{3}\\right)^2 + \\left(\\frac{y}{3}\\right)^2 = 1$, i.e. $x^2 + y^2 = 9$.",
  gen(r, level) {
    let xt, yt, xT, yT, eq, eqT, steps;
    if (level === 1) {
      const h = r.nz(-6, 6), m = r.nz(-5, 5), b = r.int(-6, 6);
      xT = `t ${h > 0 ? "+" : "-"} ${Math.abs(h)}`; yT = linTex(m, b, "t"); xt = `t+(${h})`; yt = `${m}*t+(${b})`;
      const B = b - m * h;
      eq = `y=${m}*x+(${B})`; eqT = `y = ${linTex(m, B)}`;
      steps = [`From $x = ${xT}$: $t = ${linTex(1, -h)}$.`, `Substitute: $y = ${m === 1 ? "" : m === -1 ? "-" : m}(${linTex(1, -h)})${b ? (b > 0 ? " + " + b : " - " + -b) : ""} = ${linTex(m, B)}$.`];
    } else if (level === 2) {
      const a = r.pick([2, 3, -2, 4]), h = r.int(-5, 5), c = r.nz(-6, 6), d = r.int(-6, 6);
      xT = linTex(a, h, "t"); yT = linTex(c, d, "t"); xt = `${a}*t+(${h})`; yt = `${c}*t+(${d})`;
      const m = F(c, a), B = fSub(F(d), fMul(m, F(h)));
      eq = `y=(${fStr(m)})*x+(${fStr(B)})`; eqT = `y = ${polyTex([m, B])}`;
      steps = [`From $x = ${xT}$: $t = \\frac{x ${h > 0 ? "-" : "+"} ${Math.abs(h)}}{${a}}$.`.replace(" + 0", "").replace(" - 0", ""), `Substitute into $y$ and simplify: $y = ${polyTex([m, B])}$.`];
    } else if (level === 3) {
      const h = r.nz(-5, 5), k = r.int(-6, 6);
      xT = `t ${h > 0 ? "+" : "-"} ${Math.abs(h)}`; yT = `t^{2}${k ? (k > 0 ? " + " + k : " - " + -k) : ""}`; xt = `t+(${h})`; yt = `t^2+(${k})`;
      eq = `y=(x-(${h}))^2+(${k})`; eqT = `y = ${sqTex("x", h)}${k ? (k > 0 ? " + " + k : " - " + -k) : ""}`;
      steps = [`From $x = ${xT}$: $t = ${linTex(1, -h)}$.`, `Substitute: $${eqT}$.`];
    } else if (level === 4) {
      const R = r.int(2, 7), h = r.int(-5, 5), k = r.int(-5, 5);
      xT = `${R}\\cos t${h ? (h > 0 ? " + " + h : " - " + -h) : ""}`; yT = `${R}\\sin t${k ? (k > 0 ? " + " + k : " - " + -k) : ""}`;
      xt = `${R}*cos(t)+(${h})`; yt = `${R}*sin(t)+(${k})`;
      eq = `(x-(${h}))^2+(y-(${k}))^2=${R * R}`; eqT = stdTex.circle(h, k, R * R);
      steps = [`$\\cos t = \\frac{${shiftTex("x", h)}}{${R}}$ and $\\sin t = \\frac{${shiftTex("y", k)}}{${R}}$.`, `Use $\\cos^2 t + \\sin^2 t = 1$ and multiply by $${R * R}$: $${eqT}$.`];
    } else {
      if (r.chance(0.6)) {
        let a = r.int(2, 6), b = r.int(2, 6); if (a === b) b = a + 1;
        xT = `${a}\\cos t`; yT = `${b}\\sin t`; xt = `${a}*cos(t)`; yt = `${b}*sin(t)`;
        eq = `x^2/${a * a}+y^2/${b * b}=1`; eqT = `\\frac{x^{2}}{${a * a}} + \\frac{y^{2}}{${b * b}} = 1`;
        steps = [`$\\cos t = \\frac{x}{${a}}$ and $\\sin t = \\frac{y}{${b}}$.`, `$\\cos^2 t + \\sin^2 t = 1$ gives $${eqT}$.`];
      } else {
        const a = r.int(1, 4);
        xT = `${a === 1 ? "" : a}\\sec t`; yT = `${a === 1 ? "" : a}\\tan t`; xt = `${a}/cos(t)`; yt = `${a}*tan(t)`;
        eq = `x^2-y^2=${a * a}`; eqT = `x^{2} - y^{2} = ${a * a}`;
        steps = [`$\\sec t = \\frac{x}{${a}}$ and $\\tan t = \\frac{y}{${a}}$.`, `Use $\\sec^2 t - \\tan^2 t = 1$: $\\frac{x^2}{${a * a}} - \\frac{y^2}{${a * a}} = 1$, i.e. $${eqT}$.`];
      }
    }
    steps.push(`The rectangular equation is $${eqT}$.`);
    return prob(`Eliminate the parameter: $x = ${xT}$, $y = ${yT}$. Write an equation in $x$ and $y$.`, { kind: "eq", value: eq, vars: ["x", "y"], display: `$${eqT}$` },
      [level >= 4 ? "Isolate the trig functions." : "Solve the $x$ equation for $t$.", level >= 4 ? "Use a Pythagorean identity to remove $t$." : "Substitute that expression for $t$ into the $y$ equation."],
      steps, { xt, yt });
  },
};

PC["pc.limitIntro"] = {
  lesson: "$\\displaystyle\\lim_{x \\to a} f(x) = L$ means $f(x)$ gets as close as we like to $L$ when $x$ is close to (but not equal to) $a$. The value $f(a)$ itself does not matter, and may not even exist.\n\nA table of values on both sides of $a$ suggests the limit. For polynomials (and other continuous functions) you can simply substitute $x = a$.\n\nIf substitution gives $\\frac{0}{0}$, the limit may still exist: factor, cancel the common factor, then substitute. For example $\\frac{x^2 - 9}{x - 3} = x + 3$ when $x \\ne 3$, so the limit at $3$ is $6$.",
  gen(r, level) {
    const a = r.int(-5, 6);
    let f, fT, L, steps, extra = {};
    if (level === 1) {
      const b = r.nz(-5, 5);
      // (x - a)(x + b)/(x - a)
      const num = pRoots([a, -b]);
      f = `(${pExpr(num)})/(x-(${a}))`; fT = `\\frac{${pTex(num)}}{${linTex(1, -a)}}`; L = F(a + b);
      const xs = [a - 0.1, a - 0.01, a - 0.001, a + 0.001, a + 0.01, a + 0.1];
      extra.visual = { type: "table", head: ["$x$", "$f(x)$"], rows: xs.map((x) => [fmt(roundTo(x, 3)), fmt(roundTo(x + b, 4))]) };
      steps = [`As $x$ approaches ${a} from both sides, the values approach ${a + b}.`, `(Indeed $f(x) = ${linTex(1, b)}$ for $x \\ne ${a}$.) The limit is $${a + b}$.`];
      return prob(`The table shows values of $f(x) = ${fT}$ near $x = ${a}$. What is $\\displaystyle\\lim_{x \\to ${a}} f(x)$?`, fracAns(L),
        ["Look at the $f(x)$ column as $x$ gets closer to the target from each side.", "Both sides should head towards the same number."], steps, { f, a }, extra);
    }
    if (level === 2) {
      const p = pN([r.int(-6, 6), r.int(-5, 5), r.nz(-3, 3)]);
      f = pExpr(p); fT = pTex(p); L = pEval(p, a);
      steps = [`A polynomial is continuous, so substitute $x = ${a}$.`, `$${pTex(p, `(${a})`)} = ${fTex(L)}$.`];
    } else if (level === 3) {
      const num = pRoots([a, -a]);
      f = `(${pExpr(num)})/(x-(${a}))`; fT = `\\frac{${pTex(num)}}{${linTex(1, -a)}}`; L = F(2 * a);
      steps = [`Substituting gives $\\frac{0}{0}$, so factor: $${pTex(num)} = (${linTex(1, -a)})(${linTex(1, a)})$.`, `Cancel $(${linTex(1, -a)})$: the limit is $${a} + ${a < 0 ? `(${a})` : a} = ${2 * a}$.`];
    } else if (level === 4) {
      const b = r.nz(-6, 6), m = r.pick([1, 1, 2, 3]);
      const num = pMul([F(-a), F(1)], [F(b), F(m)]);
      f = `(${pExpr(num)})/(x-(${a}))`; fT = `\\frac{${pTex(num)}}{${linTex(1, -a)}}`; L = F(m * a + b);
      steps = [`Substituting gives $\\frac{0}{0}$. Factor the top: $(${linTex(1, -a)})(${linTex(m, b)})$.`, `Cancel and substitute: $${m === 1 ? "" : m}(${a}) ${b > 0 ? "+" : "-"} ${Math.abs(b)} = ${m * a + b}$.`];
    } else {
      let b; do b = r.nz(-6, 6); while (b === a || b === -a);
      const c = r.nz(-5, 5);
      const num = pRoots([a, -c]), den = pRoots([a, b]);
      f = `(${pExpr(num)})/(${pExpr(den)})`; fT = `\\frac{${pTex(num)}}{${pTex(den)}}`; L = F(a + c, a - b);
      steps = [`Substituting gives $\\frac{0}{0}$. Factor both: $\\frac{(${linTex(1, -a)})(${linTex(1, c)})}{(${linTex(1, -a)})(${linTex(1, -b)})}$.`, `Cancel and substitute: $\\frac{${a} ${c > 0 ? "+" : "-"} ${Math.abs(c)}}{${a} ${b > 0 ? "-" : "+"} ${Math.abs(b)}} = ${fTex(L)}$.`];
    }
    steps.push(`$\\displaystyle\\lim_{x \\to ${a}} ${fT} = ${fTex(L)}$.`);
    return prob(`Find $\\displaystyle\\lim_{x \\to ${a}} ${fT}$.`, fracAns(L),
      ["Try substituting first.", level >= 3 ? "If you get $\\frac{0}{0}$, factor and cancel the common factor." : "Polynomials can be evaluated directly."],
      steps, { f, a });
  },
};

const ineqT = { ">=": "\\ge", "<=": "\\le", ">": ">", "<": "<" };
PC["pc.domain"] = {
  lesson: "The **domain** is every input for which the formula makes sense. Three things can go wrong with real numbers:\n\n1. **Division by zero:** exclude the $x$-values that make a denominator $0$.\n2. **Even roots of negatives:** the inside of $\\sqrt{\;}$ must be $\\ge 0$ (and $> 0$ if the root is in a denominator).\n3. **Logarithms:** the inside of $\\ln$ or $\\log$ must be $> 0$.\n\nSet up the inequality and solve it like an equation, flipping the sign if you divide by a negative number.",
  gen(r, level) {
    if (level === 1 || level === 2 || level === 5) {
      let f, fT, op, val, steps;
      if (level === 1) {
        const a = r.nz(-9, 9);
        f = `sqrt(x-(${a}))`; fT = `\\sqrt{${linTex(1, -a)}}`; op = ">="; val = F(a);
        steps = [`Need $${linTex(1, -a)} \\ge 0$.`, `So $x \\ge ${a}$.`];
      } else if (level === 2) {
        const k = r.nz(-5, 5), b = r.nz(-12, 12);
        f = `sqrt(${k}*x+(${b}))`; fT = `\\sqrt{${linTex(k, b)}}`; val = F(-b, k); op = k > 0 ? ">=" : "<=";
        steps = [`Need $${linTex(k, b)} \\ge 0$, so $${k}x \\ge ${-b}$.`, `Divide by $${k}$${k < 0 ? " (negative, so flip the sign)" : ""}: $x ${ineqT[op]} ${fTex(val)}$.`];
      } else if (r.chance()) {
        const k = r.nz(-4, 4), b = r.nz(-10, 10);
        f = `ln(${k}*x+(${b}))`; fT = `\\ln(${linTex(k, b)})`; val = F(-b, k); op = k > 0 ? ">" : "<";
        steps = [`The input of a logarithm must be positive: $${linTex(k, b)} > 0$.`, `Solve${k < 0 ? " (dividing by a negative flips the sign)" : ""}: $x ${ineqT[op]} ${fTex(val)}$.`];
      } else {
        const a = r.nz(-9, 9), c = r.int(1, 9);
        f = `${c}/sqrt(x-(${a}))`; fT = `\\frac{${c}}{\\sqrt{${linTex(1, -a)}}}`; val = F(a); op = ">";
        steps = [`The root needs $${linTex(1, -a)} \\ge 0$, but it is in the denominator, so it cannot be $0$ either.`, `So $x - ${a < 0 ? `(${a})` : a} > 0$, i.e. $x > ${a}$.`];
      }
      return prob(`Find the domain of $f(x) = ${fT}$. Write it as an inequality in $x$.`, { kind: "ineq", v: "x", op, value: val.d === 1 ? val.n : { n: val.n, d: val.d }, display: `$x ${ineqT[op]} ${fTex(val)}$` },
        ["What must be true about the inside of the root or logarithm?", "Solve that inequality for $x$."], steps, { f, kind: "ineq" });
    }
    let p, q;
    do { p = r.int(-8, 8); q = r.int(-8, 8); } while (p === q);
    const c = r.int(-9, 9);
    const den = pRoots([p, q]);
    let numP = [F(c), F(1)];
    if (numP.length && (fEq(pEval(numP, p), F(0)) || fEq(pEval(numP, q), F(0)))) numP = [F(c + 20), F(1)];
    const numT = pTex(numP);
    let fT, steps;
    if (level === 3) {
      fT = `\\frac{${numT}}{(${linTex(1, -p)})(${linTex(1, -q)})}`;
      steps = [`The denominator is zero when $x = ${p}$ or $x = ${q}$.`];
    } else {
      const k = r.pick([1, 1, 2, -1]);
      const dk = pScale(den, k);
      fT = `\\frac{${numT}}{${pTex(dk)}}`;
      steps = [`Set the denominator to zero: $${pTex(dk)} = 0$.`, `Factor: $${k === 1 ? "" : k === -1 ? "-" : k}(${linTex(1, -p)})(${linTex(1, -q)}) = 0$, so $x = ${p}$ or $x = ${q}$.`];
    }
    steps.push(`Exclude $x = ${p}$ and $x = ${q}$.`);
    return prob(`Which $x$-values are excluded from the domain of $f(x) = ${fT}$? List them separated by commas.`, { kind: "set", items: [intAns(p), intAns(q)], display: `$${p}, ${q}$` },
      ["A fraction is not defined where its denominator is zero.", level === 3 ? "Set each factor of the denominator equal to zero." : "Factor the denominator."],
      steps, { f: `(${pExpr(numP)})/(${pExpr(den)})`, kind: "set" }, { prompt: "x =" });
  },
};

PC["pc.asymptotes"] = {
  lesson: (p) => (p.ask === "horizontal"
    ? "A **horizontal asymptote** $y = L$ describes what $f(x)$ approaches as $x \\to \\pm\\infty$. For a rational function compare the degrees of the top and bottom:\n\n- top degree smaller: $y = 0$;\n- degrees equal: $y = \\dfrac{\\text{leading coefficient of top}}{\\text{leading coefficient of bottom}}$;\n- top degree bigger: no horizontal asymptote.\n\nThe leading coefficient belongs to the highest power, wherever it is written, so rearrange or expand first if needed."
    : "A **vertical asymptote** $x = a$ occurs where the denominator is zero but the numerator is not: the function shoots off to $\\pm\\infty$ there.\n\nFactor top and bottom first. If a factor cancels, its zero gives a **hole** (a single missing point), not an asymptote.\n\nExample: $\\frac{(x - 1)(x + 2)}{(x - 1)(x - 4)}$ has a hole at $x = 1$ and a vertical asymptote at $x = 4$."),
  gen(r, level, p) {
    if (p.ask === "horizontal") {
      let num, den, L, numT, denT, why;
      const a = r.nz(-6, 6), c = r.nz(-5, 5);
      if (level === 1) {
        num = [F(r.nz(-9, 9)), F(r.int(0, 4))]; den = pN([r.int(-9, 9), r.int(-4, 4), r.int(1, 3)]);
        L = F(0); why = "The top has lower degree than the bottom, so $f(x) \\to 0$.";
      } else if (level === 2) {
        num = pN([r.int(-9, 9), a]); den = pN([r.nz(-9, 9), c]);
        L = F(a, c); why = `Equal degrees: $y = \\frac{${a}}{${c}}$.`;
      } else if (level === 3) {
        num = pN([r.int(-9, 9), r.int(-9, 9), a]); den = pN([r.int(-9, 9), r.int(-9, 9), c]);
        L = F(a, c); why = `Both have degree 2; the ratio of the $x^2$ coefficients is $\\frac{${a}}{${c}}$.`;
      } else if (level === 4) {
        num = pN([r.nz(-9, 9), r.int(-5, 5), a]); den = pN([r.int(-9, 9), r.nz(-9, 9), c]);
        L = F(a, c); why = `The highest power is $x^2$ on top and bottom; its coefficients are ${a} and ${c}, so $y = ${fTex(L)}$.`;
      } else {
        const p1 = r.nz(-4, 4), p2 = r.nz(-4, 4), q1 = r.nz(-4, 4), q2 = r.nz(-4, 4), m1 = r.pick([1, 2, 3, -1]), m2 = r.pick([1, 2, 3, -2]);
        num = pMul(pN([p1, m1]), pN([p2, 1])); den = pMul(pN([q1, m2]), pN([q2, 1]));
        L = F(m1, m2); why = `Multiplying out, the top starts with $${m1 === 1 ? "" : m1 === -1 ? "-" : m1}x^2$ and the bottom with $${m2 === 1 ? "" : m2 === -1 ? "-" : m2}x^2$, so $y = ${fTex(L)}$.`;
        numT = `(${linTex(m1, p1)})(${linTex(1, p2)})`; denT = `(${linTex(m2, q1)})(${linTex(1, q2)})`;
      }
      const rev = (poly) => { const terms = poly.map((c0, i) => [c0, i === 0 ? "" : i === 1 ? "x" : `x^{${i}}`]).filter((t) => t[0].n !== 0); return linTerms(r.shuffle(terms)); };
      if (!numT) { numT = level === 4 ? rev(num) : pTex(num); denT = level === 4 ? rev(den) : pTex(den); }
      return prob(`Find the horizontal asymptote of $f(x) = \\dfrac{${numT}}{${denT}}$.`, { kind: "eq", value: `y=${fStr(L)}`, vars: ["x", "y"], display: `$y = ${fTex(L)}$` },
        ["Compare the highest power of $x$ in the numerator and the denominator.", "Equal degrees: divide the leading coefficients. Smaller top degree: $y = 0$."],
        [why, `The horizontal asymptote is $y = ${fTex(L)}$.`], { f: `(${pExpr(num)})/(${pExpr(den)})` });
    }
    let poles, hole = null, num, den, fT;
    const pickDistinct = (n, avoid = []) => { const out = []; for (let i = 0; i < 100 && out.length < n; i++) { const v = r.int(-7, 7); if (!out.includes(v) && !avoid.includes(v)) out.push(v); } return out; };
    if (level === 1) {
      poles = pickDistinct(1); const [z] = pickDistinct(1, poles); const m = r.nz(-4, 4);
      num = pN([-m * z, m]); den = pRoots(poles); fT = `\\frac{${pTex(num)}}{${pTex(den)}}`;
    } else if (level === 2 || level === 3) {
      poles = pickDistinct(2); const [z] = pickDistinct(1, poles);
      num = pRoots([z]); den = pRoots(poles);
      fT = level === 2 ? `\\frac{${pTex(num)}}{(${linTex(1, -poles[0])})(${linTex(1, -poles[1])})}` : `\\frac{${pTex(num)}}{${pTex(den)}}`;
    } else if (level === 4) {
      const [hh, pp, z] = pickDistinct(3); hole = hh; poles = [pp];
      num = pRoots([hh, z]); den = pRoots([hh, pp]); fT = `\\frac{${pTex(num)}}{${pTex(den)}}`;
    } else {
      const pp = r.int(1, 7); poles = [pp, -pp];
      const [z1, z2] = pickDistinct(2, poles); const m = r.pick([1, 2, 3]);
      num = pRoots([z1, z2], m); den = pRoots(poles); fT = `\\frac{${pTex(num)}}{${pTex(den)}}`;
    }
    const steps = [];
    steps.push(`The denominator is zero at $x = ${(hole != null ? [hole, ...poles] : poles).join("$, $x = ")}$.`);
    if (hole != null) steps.push(`$x = ${hole}$ also makes the numerator zero; the factor $(${linTex(1, -hole)})$ cancels, so there is a hole there, not an asymptote.`);
    steps.push(`Vertical asymptote${poles.length > 1 ? "s" : ""}: $x = ${poles.join("$ and $x = ")}$.`);
    return prob(`Find all vertical asymptotes of $f(x) = ${fT}$. Give the $x$-values, separated by commas.`, { kind: "set", items: poles.map(intAns), display: `$x = ${poles.join(", ")}$` },
      ["Factor the numerator and the denominator.", "Zeros of the denominator give asymptotes unless the same factor cancels with the numerator."],
      steps, { f: `(${pExpr(num)})/(${pExpr(den)})`, hole }, { prompt: "x =" });
  },
};

const EB = { uu: ["\\infty", "\\infty"], ud: ["\\infty", "-\\infty"], du: ["-\\infty", "\\infty"], dd: ["-\\infty", "-\\infty"] };
const ebText = (k) => `As $x \\to -\\infty$, $f(x) \\to ${EB[k][0]}$; as $x \\to \\infty$, $f(x) \\to ${EB[k][1]}$.`;
PC["pc.endBehavior"] = {
  lesson: "For large $|x|$ a polynomial behaves like its **leading term** $ax^n$, the term with the highest power.\n\n- $n$ even, $a > 0$: up on both ends. $n$ even, $a < 0$: down on both ends.\n- $n$ odd, $a > 0$: down on the left, up on the right. $n$ odd, $a < 0$: up on the left, down on the right.\n\nIn factored form you do not need to expand everything: multiply the leading terms of the factors (remember powers like $(x - 1)^3$ contribute $x^3$, and a factor like $(2 - x)$ contributes $-x$).",
  gen(r, level) {
    let lead, deg, fT, f;
    if (level <= 3) {
      deg = r.int(2, level === 1 ? 5 : 7); lead = r.nz(-6, 6);
      const p = Array.from({ length: deg + 1 }, (_, i) => F(i === deg ? lead : level === 1 ? 0 : r.int(-9, 9)));
      if (level === 3) { const terms = p.map((c, i) => [c, i === 0 ? "" : i === 1 ? "x" : `x^{${i}}`]).filter((t) => t[0].n !== 0); let sh = r.shuffle(terms.slice()); if (sh[0][1] === `x^{${deg}}`) sh.push(sh.shift()); fT = linTerms(sh); }
      else fT = pTex(p);
      f = pExpr(p);
    } else {
      const nf = r.int(2, 3);
      const facs = [];
      let polyP = [F(r.nz(-3, 3))];
      const k0 = polyP[0].n;
      fT = k0 === 1 ? "" : k0 === -1 ? "-" : String(k0);
      for (let i = 0; i < nf; i++) {
        const z = r.nz(-6, 6), pw = r.int(1, 3);
        const flip = level === 5 && r.chance(0.5);
        const base = flip ? [F(z), F(-1)] : [F(-z), F(1)];
        facs.push(pw);
        for (let j = 0; j < pw; j++) polyP = pMul(polyP, base);
        fT += `(${flip ? `${z} - x` : linTex(1, -z)})${pw > 1 ? `^{${pw}}` : ""}`;
      }
      deg = pDeg(polyP); lead = polyP[deg].n;
      f = pExpr(polyP);
    }
    const key = (deg % 2 === 0 ? (lead > 0 ? "uu" : "dd") : lead > 0 ? "du" : "ud");
    const m = mc(r, Object.keys(EB).map((k) => ({ key: k, t: ebText(k) })), key);
    return prob(`Describe the end behaviour of $f(x) = ${fT}$.`, m.a,
      [level >= 4 ? "Multiply the leading terms of all the factors to find the leading term." : "Find the term with the highest power of $x$.", "Use the degree (even/odd) and the sign of the leading coefficient."],
      [`The leading term is $${lead === 1 ? "" : lead === -1 ? "-" : lead}x^{${deg}}$: degree ${deg} (${deg % 2 === 0 ? "even" : "odd"}), coefficient ${lead > 0 ? "positive" : "negative"}.`, ebText(key)],
      { f, options: m.keys }, { choices: m.choices });
  },
};

PC["pc.series"] = {
  lesson: "$\\displaystyle\\sum_{k=1}^{n} a_k$ means add the terms $a_1 + a_2 + \\cdots + a_n$.\n\n**Arithmetic:** terms change by a constant amount. Sum $= \\dfrac{n(\\text{first} + \\text{last})}{2}$.\n**Geometric:** terms are multiplied by a constant ratio $r$. Sum of $n$ terms $= a_1\\dfrac{1 - r^n}{1 - r}$.\n**Infinite geometric** with $|r| < 1$: $S = \\dfrac{a_1}{1 - r}$ (first term over one minus the ratio).\n\nAlways check where the index starts: the first term is the value at the lower limit. Also useful: $\\sum_{k=1}^{n} k^2 = \\frac{n(n+1)(2n+1)}{6}$.",
  gen(r, level) {
    let q, a, steps, term, from, to;
    if (level <= 2) {
      const A = r.nz(-6, 6), B = r.int(-9, 9);
      from = level === 1 ? 1 : r.pick([0, 1, 2, 3]); to = level === 1 ? r.int(5, 10) : r.int(12, 30);
      const n = to - from + 1, first = A * from + B, last = A * to + B, S = (n * (first + last)) / 2;
      term = `${A}*k+(${B})`;
      q = `Evaluate $\\displaystyle\\sum_{k=${from}}^{${to}} (${linTex(A, B, "k")})$.`; a = intAns(S);
      steps = [`This is arithmetic with ${n} terms. First term ($k = ${from}$): $${first}$. Last term ($k = ${to}$): $${last}$.`, `Sum $= \\frac{${n}(${first} + ${last < 0 ? `(${last})` : last})}{2} = ${S}$.`];
    } else if (level === 3) {
      const c = r.nz(-5, 5), rr = r.pick([2, 3, -2, -3]), n = r.int(4, rr === 3 || rr === -3 ? 6 : 8);
      from = 1; to = n; term = `${c}*(${rr})^(k-1)`;
      const S = (c * (1 - rr ** n)) / (1 - rr);
      q = `Evaluate $\\displaystyle\\sum_{k=1}^{${n}} ${c === 1 ? "" : c === -1 ? "-" : c}${rr < 0 ? `(${rr})` : rr}^{k-1}$.`; a = intAns(S);
      steps = [`Geometric: first term $${c}$, ratio $${rr}$, ${n} terms.`, `$S = ${c}\\cdot\\frac{1 - (${rr})^{${n}}}{1 - (${rr})} = ${S}$.`];
    } else if (level === 4) {
      const c = r.nz(-9, 9), d = r.int(2, 6), n0 = r.nz(-(d - 1), d - 1);
      const rq = F(n0, d), S = fDiv(F(c), fSub(F(1), rq));
      from = 0; to = Infinity; term = `${c}*(${fStr(rq)})^k`;
      q = `Find the sum $\\displaystyle\\sum_{k=0}^{\\infty} ${c === 1 ? "" : c === -1 ? "-" : c}\\left(${fTex(rq)}\\right)^{k}$.`; a = fracAns(S);
      steps = [`Infinite geometric with first term $${c}$ (at $k = 0$) and ratio $${fTex(rq)}$; $|r| < 1$, so it converges.`, `$S = \\frac{${c}}{1 - \\left(${fTex(rq)}\\right)} = ${fTex(S)}$.`];
    } else if (r.chance()) {
      const n = r.int(5, 15); from = 1; to = n; term = "k^2";
      const S = (n * (n + 1) * (2 * n + 1)) / 6;
      q = `Evaluate $\\displaystyle\\sum_{k=1}^{${n}} k^{2}$.`; a = intAns(S);
      steps = [`Use $\\sum_{k=1}^{n} k^2 = \\frac{n(n+1)(2n+1)}{6}$ with $n = ${n}$.`, `$\\frac{${n}\\cdot ${n + 1}\\cdot ${2 * n + 1}}{6} = ${S}$.`];
    } else {
      const c = r.nz(-9, 9), d = r.int(2, 5), n0 = -r.int(1, d - 1), st = r.int(1, 2);
      const rq = F(n0, d), first = fMul(F(c), fPow2(rq, st)), S = fDiv(first, fSub(F(1), rq));
      from = st; to = Infinity; term = `${c}*(${fStr(rq)})^k`;
      q = `Find the sum $\\displaystyle\\sum_{k=${st}}^{\\infty} ${c === 1 ? "" : c === -1 ? "-" : c}\\left(${fTex(rq)}\\right)^{k}$.`; a = fracAns(S);
      steps = [`The first term is at $k = ${st}$: $${c}\\left(${fTex(rq)}\\right)^{${st}} = ${fTex(first)}$. Ratio $${fTex(rq)}$.`, `$S = \\frac{${fTex(first)}}{1 - \\left(${fTex(rq)}\\right)} = ${fTex(S)}$.`];
    }
    return prob(q, a, ["Decide whether the terms are arithmetic, geometric or a known power sum.", "Find the first term (at the lower limit), the number of terms or the ratio, and use the matching formula."],
      steps, { term, from, to: to === Infinity ? "inf" : to });
  },
};
function fPow2(q, k) { let o = F(1); for (let i = 0; i < k; i++) o = fMul(o, q); return o; }

PC["pc.logs"] = {
  lesson: "$\\log_b x = y$ means $b^y = x$: the logarithm is the **exponent**.\n\nTo evaluate $\\log_b x$, write $x$ as a power of $b$ (or both as powers of a common base): $\\log_8 4 = \\frac{2}{3}$ because $8^{2/3} = 4$.\n\nTo solve $\\log_b(\\ldots) = k$, rewrite in exponential form $\\ldots = b^k$. When two logs with the same base are added, combine them first: $\\log_b M + \\log_b N = \\log_b(MN)$.\n\nAlways check solutions: the input of every logarithm must be positive, so some algebraic solutions must be rejected.",
  gen(r, level) {
    const bases = [[2, [2, 1]], [3, [3, 1]], [4, [2, 2]], [5, [5, 1]], [8, [2, 3]], [9, [3, 2]], [10, [10, 1]], [16, [2, 4]], [27, [3, 3]], [25, [5, 2]]];
    if (level <= 2) {
      const [b, [g, m]] = r.pick(level === 1 ? bases.filter((x) => [2, 3, 5, 10].includes(x[0])) : bases);
      let n = level === 1 ? r.int(1, 6) : r.nz(-4, 4);
      if (g ** Math.abs(n) > 1e6) n = Math.sign(n) * 2;
      if (level === 2 && n > 0 && m === 1 && r.chance()) n = -n;
      const val = F(n, m);
      const xT = n >= 0 ? String(g ** n) : `\\frac{1}{${g ** -n}}`;
      const xv = g ** n;
      return prob(`Evaluate $\\log_{${b}} ${xT}$.`, fracAns(val),
        [`Ask: ${b} to what power gives $${xT}$?`, m > 1 ? `Write both as powers of ${g}: $${b} = ${g}^{${m}}$.` : `Write $${xT}$ as a power of ${b}.`],
        [m > 1 ? `$${b} = ${g}^{${m}}$ and $${xT} = ${g}^{${n}}$.` : `$${xT} = ${b}^{${n}}$.`, m > 1 ? `$(${g}^{${m}})^{y} = ${g}^{${n}}$ gives $${m}y = ${n}$, so $y = ${fTex(val)}$.` : `So $\\log_{${b}} ${xT} = ${n}$.`],
        { eq: `log(${b},x)`, x: xv, kind: "eval" });
    }
    if (level === 3) {
      const b = r.pick([2, 3, 4, 5, 10]), k = r.int(-2, b === 10 ? 3 : 5), val = fPow2(F(b), Math.abs(k));
      const ans = k >= 0 ? val : fDiv(F(1), val);
      return prob(`Solve $\\log_{${b}} x = ${k}$.`, fracAns(ans),
        ["Rewrite in exponential form.", `$x = ${b}^{${k}}$.`], [`$\\log_{${b}} x = ${k}$ means $x = ${b}^{${k}}$.`, `$x = ${fTex(ans)}$.`],
        { eq: `log(${b},x)-(${k})`, kind: "solve" }, { prompt: "x =" });
    }
    if (level === 4) {
      const b = r.pick([2, 3, 5]), k = r.int(1, b === 2 ? 5 : 3), A = r.nz(-5, 5), C = r.int(-9, 9);
      const x = F(b ** k - C, A);
      return prob(`Solve $\\log_{${b}}(${linTex(A, C)}) = ${k}$.`, fracAns(x),
        ["Rewrite in exponential form.", `$${linTex(A, C)} = ${b}^{${k}} = ${b ** k}$.`],
        [`$${linTex(A, C)} = ${b}^{${k}} = ${b ** k}$.`, `$${A}x = ${b ** k - C}$, so $x = ${fTex(x)}$.`, `Check: $${linTex(A, C)} = ${b ** k} > 0$, so it is valid.`],
        { eq: `log(${b},${A}*x+(${C}))-(${k})`, kind: "solve" }, { prompt: "x =" });
    }
    const b = r.pick([2, 3, 2, 6, 10]), k = b === 2 ? r.int(3, 6) : 2, N = b ** k;
    const pairs = [];
    for (let m = 1; m * m < N; m++) if (N % m === 0) pairs.push([m, N / m]);
    const [mm, pp] = r.pick(pairs);
    const d = pp - mm;
    return prob(`Solve $\\log_{${b}} x + \\log_{${b}}(x - ${d}) = ${k}$.`, intAns(pp),
      ["Combine: $\\log_b M + \\log_b N = \\log_b(MN)$.", "Solve the quadratic and reject any solution that makes a log input negative."],
      [`$\\log_{${b}}[x(x - ${d})] = ${k}$, so $x(x - ${d}) = ${N}$.`, `$x^2 - ${d}x - ${N} = 0$ factors as $(x - ${pp})(x + ${mm}) = 0$.`, `$x = -${mm}$ is rejected ($\\log$ of a negative). So $x = ${pp}$.`],
      { eq: `log(${b},x)+log(${b},x-${d})-(${k})`, kind: "solve" }, { prompt: "x =" });
  },
};

/* ============================================================== CALCULUS */

const C = {};
const limT = (a, body, side = "") => `\\lim_{x \\to ${a}${side}} ${body}`;
const rat = (num, den) => `\\frac{${num}}{${den}}`;

C["c.limSub"] = {
  lesson: "If $f$ is **continuous** at $a$, then $\\displaystyle\\lim_{x \\to a} f(x) = f(a)$: just substitute.\n\nPolynomials, roots (where defined), exponentials, sines and cosines are continuous everywhere on their domains, and so are sums, products and compositions of them. A quotient is continuous wherever its denominator is not zero.\n\nSo the first move for any limit is to substitute. Only if that fails (for example $\\frac{0}{0}$) do you need algebra.",
  gen(r, level) {
    const a = r.int(-4, 5);
    let f, fT, L, steps;
    if (level === 1) { const m = r.nz(-9, 9), b = r.int(-9, 9); f = `${m}*x+(${b})`; fT = linTex(m, b); L = F(m * a + b); steps = [`Linear functions are continuous: substitute $x = ${a}$.`, `$${m}(${a}) ${b < 0 ? "-" : "+"} ${Math.abs(b)} = ${m * a + b}$.`]; }
    else if (level === 2) { const p = pN([r.int(-9, 9), r.int(-6, 6), r.nz(-4, 4)]); f = pExpr(p); fT = pTex(p); L = pEval(p, a); steps = [`Polynomials are continuous: substitute $x = ${a}$.`, `$${pTex(p, `(${a})`)} = ${fTex(L)}$.`]; }
    else if (level === 3) {
      const p = pN([r.int(-9, 9), r.nz(-5, 5), r.int(-3, 3)]); let d; do d = r.int(-6, 6); while (d === -a);
      f = `(${pExpr(p)})/(x+(${d}))`; fT = rat(pTex(p), linTex(1, d)); L = fDiv(pEval(p, a), F(a + d));
      steps = [`The denominator at $x = ${a}$ is $${a + d} \\ne 0$, so substitute.`, `$\\frac{${fTex(pEval(p, a))}}{${a + d}} = ${fTex(L)}$.`];
    } else if (level === 4) {
      const m = r.int(1, 6), sq = r.int(1, 7), c = sq * sq - m * a, k = r.nz(-4, 4), b = r.int(-9, 9);
      f = `${k}*sqrt(${m}*x+(${c}))+(${b})`; fT = `${k === 1 ? "" : k === -1 ? "-" : k}\\sqrt{${linTex(m, c)}} ${b ? (b > 0 ? "+ " + b : "- " + -b) : ""}`.trim();
      L = F(k * sq + b); steps = [`The root is continuous where its inside is positive; at $x = ${a}$ the inside is $${sq * sq}$.`, `$${k}\\sqrt{${sq * sq}} ${b < 0 ? "-" : "+"} ${Math.abs(b)} = ${k * sq + b}$.`];
    } else {
      const opt = r.int(0, 2), k = r.nz(-5, 5);
      if (opt === 0) { const aa = r.pick([0, 1, 2, 3, 6]); const v = Math.round(Math.cos((Math.PI * aa) / 3) * 2) / 2; f = `${k}*cos(pi*x/3)+x^2`; fT = `${k}\\cos\\left(\\frac{\\pi x}{3}\\right) + x^{2}`; L = fAdd(fMul(F(k), frac(v)), F(aa * aa)); steps = [`Cosine and polynomials are continuous: substitute $x = ${aa}$.`, `$${k}\\cos\\left(\\frac{${aa}\\pi}{3}\\right) + ${aa * aa} = ${k}\\cdot ${fTex(frac(v))} + ${aa * aa} = ${fTex(L)}$.`]; return prob(`Find $\\displaystyle${limT(aa, `\\left(${fT}\\right)`)}$.`, fracAns(L), ["Check that the function is continuous at the point.", "Then substitute."], steps, { f, a: aa }); }
      if (opt === 1) { const p = pN([r.int(-5, 5), r.nz(-4, 4)]); f = `(${pExpr(p)})*exp(x-(${a}))`; fT = `(${pTex(p)})e^{${linTex(1, -a)}}`; L = pEval(p, a); steps = [`Everything here is continuous: substitute $x = ${a}$.`, `$e^{0} = 1$, so the value is $${fTex(L)}$.`]; }
      else { const b = r.int(2, 5); f = `${k}*ln(x-(${a - 1}))+x^${b}`; fT = `${k}\\ln(${linTex(1, -(a - 1))}) + x^{${b}}`; L = F(a ** b); steps = [`At $x = ${a}$ the log input is $1 > 0$, so the function is continuous there.`, `$${k}\\ln 1 + (${a})^{${b}} = 0 + ${a ** b} = ${a ** b}$.`]; }
    }
    return prob(`Find $\\displaystyle${limT(a, level === 1 || level === 2 ? `(${fT})` : level === 3 ? fT : `\\left(${fT}\\right)`)}$.`, fracAns(L),
      ["Check that the function is continuous at the point.", "Then substitute the value of $x$."], steps, { f, a });
  },
};

C["c.limFactor"] = {
  lesson: "When substitution gives $\\frac{0}{0}$, the numerator and denominator share a factor $(x - a)$. Factor both, cancel it, then substitute.\n\nThis is legal because the limit only cares about $x$ **near** $a$, not at $a$, and for $x \\ne a$ the cancelled expression is identical to the original.\n\nUseful patterns: $x^2 - a^2 = (x - a)(x + a)$, trinomials $x^2 + bx + c$, and $x^3 - a^3 = (x - a)(x^2 + ax + a^2)$.",
  gen(r, level) {
    const a = r.nz(-5, 5);
    let num, den, L, numT, denT, fac;
    const X = `(${linTex(1, -a)})`;
    if (level === 1) { num = pRoots([a, -a]); den = pRoots([a]); L = F(2 * a); fac = rat(`${X}(${linTex(1, a)})`, X); }
    else if (level === 2) { const b = r.nz(-6, 6); num = pRoots([a, b]); den = pRoots([a]); L = F(a - b); fac = rat(`${X}(${linTex(1, -b)})`, X); }
    else if (level === 3) { let b, c; do { b = r.nz(-6, 6); c = r.nz(-6, 6); } while (b === c || b === a || c === a); num = pRoots([a, b]); den = pRoots([a, c]); L = F(a - b, a - c); fac = rat(`${X}(${linTex(1, -b)})`, `${X}(${linTex(1, -c)})`); }
    else if (level === 4) { const m = r.pick([2, 3, -2]), b = r.nz(-7, 7), k = r.pick([1, 1, 2, 3]); num = pMul(pRoots([a]), pN([b, m])); den = pScale(pRoots([a]), k); L = fDiv(pEval(pN([b, m]), a), F(k)); fac = rat(`${X}(${linTex(m, b)})`, `${k === 1 ? "" : k}${X}`); }
    else { const two = r.chance(); num = pN([-(a ** 3), 0, 0, 1]); den = two ? pRoots([a, -a]) : pRoots([a]); L = fDiv(F(3 * a * a), two ? F(2 * a) : F(1)); fac = rat(`${X}(x^{2} ${a > 0 ? "+" : "-"} ${Math.abs(a) === 1 ? "" : Math.abs(a)}x + ${a * a})`, two ? `${X}(${linTex(1, a)})` : X); }
    numT = pTex(num); denT = pTex(den);
    return prob(`Find $\displaystyle${limT(a, rat(numT, denT))}$.`, fracAns(L),
      [`Substituting $x = ${a}$ gives $\frac{0}{0}$, so look for a common factor $${X}$.`, "Factor, cancel, then substitute."],
      [`Substitution gives $\frac{0}{0}$.`, `Factor: $${fac}$.`, `Cancel $${X}$ and substitute $x = ${a}$: the limit is $${fTex(L)}$.`],
      { f: `(${pExpr(num)})/(${pExpr(den)})`, a });
  },
};

C["c.limRational"] = {
  lesson: "Limits with a square root that give $\\frac{0}{0}$ are usually fixed by multiplying top and bottom by the **conjugate**.\n\n$(\\sqrt{u} - m)(\\sqrt{u} + m) = u - m^2$, which removes the root and usually exposes the common factor $(x - a)$.\n\nExample: $\\displaystyle\\lim_{x \\to 5}\\frac{\\sqrt{x + 4} - 3}{x - 5} = \\lim_{x \\to 5}\\frac{(x + 4) - 9}{(x - 5)(\\sqrt{x + 4} + 3)} = \\lim_{x \\to 5}\\frac{1}{\\sqrt{x + 4} + 3} = \\frac{1}{6}$.",
  gen(r, level) {
    const m = r.int(1, 6);
    let a = r.nz(-5, 8);
    const b = level >= 3 ? r.pick([2, 3, 4, 5]) : 1;
    const c = m * m - b * a;
    const inner = linTex(b, c), innerE = `${b}*x+(${c})`;
    const top = `\\sqrt{${inner}} - ${m}`, topE = `sqrt(${innerE})-${m}`;
    let f, fT, L, steps;
    if (level <= 3) {
      f = `(${topE})/(x-(${a}))`; fT = rat(top, linTex(1, -a)); L = F(b, 2 * m);
      steps = [`Multiply by the conjugate $\\sqrt{${inner}} + ${m}$: the numerator becomes $(${inner}) - ${m * m} = ${linTex(b, -b * a)}${b === 1 ? "" : ` = ${b}(${linTex(1, -a)})`}$.`, `Cancel $(${linTex(1, -a)})$: $\\frac{${b}}{\\sqrt{${inner}} + ${m}}$.`, `Substitute $x = ${a}$: $\\frac{${b}}{${m} + ${m}} = ${fTex(L)}$.`];
    } else if (level === 4) {
      f = `(x-(${a}))/(${topE})`; fT = rat(linTex(1, -a), top); L = F(2 * m, b);
      steps = [`Multiply top and bottom by $\\sqrt{${inner}} + ${m}$: the denominator becomes $${b === 1 ? "" : b}(${linTex(1, -a)})$.`, `Cancel: $\\frac{\\sqrt{${inner}} + ${m}}{${b}}$.`, `Substitute: $\\frac{${2 * m}}{${b}} = ${fTex(L)}$.`];
    } else {
      f = `(${topE})/(x^2-${a * a})`; fT = rat(top, `x^{2} - ${a * a}`); L = F(b, 2 * m * 2 * a);
      steps = [`Conjugate: numerator becomes $${b}(${linTex(1, -a)})$; the denominator is $(${linTex(1, -a)})(${linTex(1, a)})$.`, `Cancel: $\\frac{${b}}{(${linTex(1, a)})(\\sqrt{${inner}} + ${m})}$.`, `Substitute: $\\frac{${b}}{(${2 * a})(${2 * m})} = ${fTex(L)}$.`];
    }
    return prob(`Find $\\displaystyle${limT(a, fT)}$.`, fracAns(L),
      ["Substitution gives $\\frac{0}{0}$.", `Multiply top and bottom by the conjugate $\\sqrt{${inner}} + ${m}$.`], steps, { f, a });
  },
};

C["c.limInfinity"] = {
  lesson: "As $x \\to \\pm\\infty$ only the highest powers matter. Divide the top and bottom by the highest power of $x$ in the **denominator**; every term like $\\frac{5}{x}$ or $\\frac{3}{x^2}$ goes to $0$.\n\n- top degree < bottom degree: the limit is $0$;\n- equal degrees: the limit is the ratio of leading coefficients;\n- top degree bigger: the function grows without bound.\n\nWith square roots, $\\sqrt{x^2} = |x|$, which is $-x$ when $x$ is negative, so a limit at $-\\infty$ can come out with the opposite sign.",
  gen(r, level) {
    let num, den, L, dir = 1, fT, f, steps;
    const a = r.nz(-9, 9), c = r.nz(-9, 9);
    if (level === 5 && r.chance(0.6)) {
      const A = r.int(1, 6), b = r.int(-9, 9), q = r.nz(-7, 7), d = r.int(-9, 9);
      dir = r.chance() ? 1 : -1;
      L = F(dir * A, q);
      fT = rat(`\\sqrt{${linTerms([[A * A, "x^{2}"], [b, "x"], [r.int(1, 9), ""]].slice(0, 2))}}`, linTex(q, d));
      f = `sqrt(${A * A}*x^2+(${b})*x)/(${q}*x+(${d}))`;
      steps = [`For large $|x|$, $\\sqrt{${A * A}x^2 + \\ldots} \\approx ${A}|x|$.`, dir > 0 ? `As $x \\to \\infty$, $|x| = x$, so the ratio approaches $\\frac{${A}}{${q}}$.` : `As $x \\to -\\infty$, $|x| = -x$, so the ratio approaches $\\frac{-${A}}{${q}}$.`, `The limit is $${fTex(L)}$.`];
      return prob(`Find $\\displaystyle\\lim_{x \\to ${dir > 0 ? "" : "-"}\\infty} ${fT}$.`, fracAns(L), ["Factor $x^2$ out of the root: $\\sqrt{x^2} = |x|$.", "Decide whether $|x|$ is $x$ or $-x$ in this direction."], steps, { f, dir, inf: true });
    }
    if (level === 1) { num = pN([r.int(-9, 9), a]); den = pN([r.int(-9, 9), c]); L = F(a, c); }
    else if (level === 2) { num = pN([r.int(-9, 9), r.int(-9, 9)]); den = pN([r.int(-9, 9), r.int(-5, 5), c]); L = F(0); }
    else if (level === 3) { num = pN([r.int(-9, 9), r.int(-9, 9), a]); den = pN([r.int(-9, 9), r.int(-9, 9), c]); L = F(a, c); }
    else { num = pN([r.int(-9, 9), r.int(-9, 9), r.int(-9, 9), a]); den = pN([r.int(-9, 9), r.nz(-9, 9), 0, c]); L = F(a, c); dir = r.sign(); if (r.chance(0.3)) { num = pN([r.int(-9, 9), r.int(-9, 9), a]); L = F(0); } }
    const n = pDeg(num), dg = pDeg(den);
    const rev = (p) => linTerms(r.shuffle(p.map((c0, i) => [c0, i === 0 ? "" : i === 1 ? "x" : `x^{${i}}`]).filter((t) => t[0].n !== 0)));
    fT = rat(level >= 4 ? rev(num) : pTex(num), level >= 4 ? rev(den) : pTex(den));
    f = `(${pExpr(num)})/(${pExpr(den)})`;
    steps = [`Divide top and bottom by $x${dg > 1 ? `^{${dg}}` : ""}$, the highest power in the denominator.`, n < dg ? `Every term in the numerator now goes to $0$ while the denominator goes to $${fTex(den[dg])}$.` : `All terms go to $0$ except the leading ones: $\\frac{${fTex(num[n])}}{${fTex(den[dg])}}$.`, `The limit is $${fTex(L)}$.`];
    return prob(`Find $\\displaystyle\\lim_{x \\to ${dir > 0 ? "" : "-"}\\infty} ${fT}$.`, fracAns(L),
      ["Compare the highest powers on top and bottom.", "Divide every term by the highest power of $x$ in the denominator."], steps, { f, dir, inf: true });
  },
};

const piecesT = (pieces) => pieces.map((p) => `$${p.t}$ for $${p.cond}$`).join(";\n");
C["c.limOneSided"] = {
  lesson: "A **one-sided limit** looks at only one side: $\\displaystyle\\lim_{x \\to a^-}$ uses $x$ slightly **less** than $a$, and $\\displaystyle\\lim_{x \\to a^+}$ uses $x$ slightly **greater** than $a$.\n\nFor a piecewise function, use the piece whose condition describes those $x$-values, then substitute $x = a$ into that piece (if it is continuous).\n\nThe two-sided limit exists only when both one-sided limits exist and agree. The value $f(a)$ itself is a separate question: it comes from whichever piece includes $x = a$.\n\nFor $\\frac{|x - a|}{x - a}$: it equals $1$ when $x > a$ and $-1$ when $x < a$.",
  gen(r, level) {
    const a = r.int(-4, 4);
    const side = r.pick(["-", "+"]);
    if (level === 5 && r.chance(0.6)) {
      const k = r.nz(-6, 6), c = r.int(-9, 9);
      const L = side === "-" ? -k + c : k + c;
      const fT = `${k === 1 ? "" : k === -1 ? "-" : k}\\frac{|${linTex(1, -a)}|}{${linTex(1, -a)}}${c ? (c > 0 ? " + " + c : " - " + -c) : ""}`;
      return prob(`Find $\\displaystyle${limT(a, `\\left(${fT}\\right)`, `^{${side}}`)}$.`, intAns(L),
        [`For $x ${side === "-" ? "<" : ">"} ${a}$, is $${linTex(1, -a)}$ positive or negative?`, `$\\frac{|u|}{u}$ is $1$ for $u > 0$ and $-1$ for $u < 0$.`],
        [`For $x ${side === "-" ? "<" : ">"} ${a}$: $\\frac{|${linTex(1, -a)}|}{${linTex(1, -a)}} = ${side === "-" ? -1 : 1}$.`, `So the expression equals $${k}(${side === "-" ? -1 : 1}) ${c < 0 ? "-" : "+"} ${Math.abs(c)} = ${L}$ near $x = ${a}$ on that side.`],
        { left: `${k}*abs(x-(${a}))/(x-(${a}))+(${c})`, right: `${k}*abs(x-(${a}))/(x-(${a}))+(${c})`, a, side, ask: "lim", at: null });
    }
    const mk = (deg) => { const p = pN(Array.from({ length: deg + 1 }, (_, i) => (i === deg ? r.nz(-3, 3) : r.int(-8, 8)))); return p; };
    const P1 = mk(level === 1 ? 1 : r.int(1, 2)), P2 = mk(level === 1 ? 1 : r.int(1, 2));
    let pieces = [{ p: P1, t: pTex(P1), cond: `x < ${a}`, lo: -Infinity, hi: a }, { p: P2, t: pTex(P2), cond: `x \\ge ${a}`, lo: a, hi: Infinity }];
    let atVal = pEval(P2, a), ask = "lim";
    if (level === 3) { const P3 = mk(1); pieces = [{ p: P1, t: pTex(P1), cond: `x < ${a}` }, { p: P3, t: pTex(P3), cond: `${a} \\le x < ${a + 3}` }, { p: P2, t: pTex(P2), cond: `x \\ge ${a + 3}` }]; atVal = pEval(P3, a); }
    let middle = null;
    if (level === 4) { const v = r.int(-9, 9); middle = v; pieces = [{ p: P1, t: pTex(P1), cond: `x < ${a}` }, { p: [F(v)], t: String(v), cond: `x = ${a}` }, { p: P2, t: pTex(P2), cond: `x > ${a}` }]; atVal = F(v); ask = r.chance(0.4) ? "value" : "lim"; }
    const usePiece = side === "-" ? pieces[0] : pieces[1].cond.startsWith("x =") ? pieces[2] : pieces[1];
    const L = ask === "value" ? atVal : pEval(usePiece.p, a);
    const leftE = pExpr(pieces[0].p), rightE = pExpr(usePiece === pieces[0] ? (pieces[1].cond.startsWith("x =") ? pieces[2].p : pieces[1].p) : usePiece.p);
    const q = `Let $f$ be defined by\n${piecesT(pieces)}.\n\nFind ${ask === "value" ? `$f(${a})$` : `$\\displaystyle${limT(a, "f(x)", `^{${side}}`)}$`}.`;
    return prob(q, fracAns(L),
      [ask === "value" ? `Which piece includes exactly $x = ${a}$?` : `Which piece applies when $x$ is just ${side === "-" ? "below" : "above"} ${a}?`, "Substitute $x = " + a + "$ into that piece."],
      ask === "value" ? [`The piece for $x = ${a}$ gives $f(${a}) = ${fTex(atVal)}$.`, "(The limits from either side are a different question.)"]
        : [`For $x ${side === "-" ? "<" : ">"} ${a}$ use $${usePiece.t}$.`, `Substitute $x = ${a}$: $${pTex(usePiece.p, `(${a})`)} = ${fTex(L)}$.`],
      { left: leftE, right: rightE, a, side, ask, at: fVal(atVal) });
  },
};

C["c.limTrig"] = {
  lesson: "The key trig limit is $\\displaystyle\\lim_{x \\to 0}\\frac{\\sin x}{x} = 1$ (with $x$ in radians). It follows that $\\displaystyle\\lim_{x \\to 0}\\frac{\\sin(ax)}{ax} = 1$ for any $a \\ne 0$.\n\nTo use it, make the argument of sine match the denominator: $\\frac{\\sin 5x}{3x} = \\frac{5}{3}\\cdot\\frac{\\sin 5x}{5x} \\to \\frac{5}{3}$.\n\nSimilarly $\\frac{\\tan x}{x} \\to 1$, and $\\frac{1 - \\cos x}{x} \\to 0$ while $\\frac{1 - \\cos x}{x^2} \\to \\frac{1}{2}$.",
  gen(r, level) {
    const a = r.int(2, 9), b = r.int(2, 9);
    let fT, f, L, steps;
    if (level === 1) { fT = rat(`\\sin(${a}x)`, `${b}x`); f = `sin(${a}*x)/(${b}*x)`; L = F(a, b); steps = [`Rewrite: $\\frac{${a}}{${b}}\\cdot\\frac{\\sin(${a}x)}{${a}x}$.`, `$\\frac{\\sin(${a}x)}{${a}x} \\to 1$, so the limit is $${fTex(L)}$.`]; }
    else if (level === 2) { fT = rat(`\\sin(${a}x)`, `\\sin(${b}x)`); f = `sin(${a}*x)/sin(${b}*x)`; L = F(a, b); steps = [`Write it as $\\frac{\\sin(${a}x)}{${a}x}\\cdot\\frac{${b}x}{\\sin(${b}x)}\\cdot\\frac{${a}x}{${b}x}$.`, `The first two factors go to $1$, leaving $\\frac{${a}}{${b}} = ${fTex(L)}$.`]; }
    else if (level === 3) { const k = r.nz(-4, 4); fT = rat(`${k === 1 ? "" : k === -1 ? "-" : k}\\tan(${a}x)`, `${b}x`); f = `${k}*tan(${a}*x)/(${b}*x)`; L = F(k * a, b); steps = [`$\\tan(${a}x) = \\frac{\\sin(${a}x)}{\\cos(${a}x)}$ and $\\cos(${a}x) \\to 1$.`, `So the limit is $\\frac{${k * a}}{${b}} = ${fTex(L)}$.`]; }
    else if (level === 4) {
      if (r.chance()) { fT = rat(`1 - \\cos(${a}x)`, `x^{2}`); f = `(1-cos(${a}*x))/x^2`; L = F(a * a, 2); steps = [`Multiply by $\\frac{1 + \\cos(${a}x)}{1 + \\cos(${a}x)}$: $\\frac{\\sin^2(${a}x)}{x^2(1 + \\cos(${a}x))}$.`, `$\\left(\\frac{\\sin(${a}x)}{x}\\right)^2 \\to ${a * a}$ and $1 + \\cos(${a}x) \\to 2$, so the limit is $${fTex(L)}$.`]; }
      else { fT = rat(`1 - \\cos(${a}x)`, `${b}x`); f = `(1-cos(${a}*x))/(${b}*x)`; L = F(0); steps = [`$\\frac{1 - \\cos u}{u} \\to 0$ as $u \\to 0$.`, `So the whole limit is $0$.`]; }
    } else {
      if (r.chance()) { fT = rat(`\\sin(${a}x)\\sin(${b}x)`, `x^{2}`); f = `sin(${a}*x)*sin(${b}*x)/x^2`; L = F(a * b); steps = [`Split: $\\frac{\\sin(${a}x)}{x}\\cdot\\frac{\\sin(${b}x)}{x}$.`, `These go to ${a} and ${b}, so the limit is $${a * b}$.`]; }
      else { fT = rat(`x^{2}`, `\\sin^{2}(${a}x)`); f = `x^2/sin(${a}*x)^2`; L = F(1, a * a); steps = [`This is $\\left(\\frac{x}{\\sin(${a}x)}\\right)^2$ and $\\frac{x}{\\sin(${a}x)} \\to \\frac{1}{${a}}$.`, `So the limit is $${fTex(L)}$.`]; }
    }
    return prob(`Find $\\displaystyle${limT(0, fT)}$.`, fracAns(L),
      ["Use $\\lim_{u \\to 0}\\frac{\\sin u}{u} = 1$.", "Multiply and divide by constants so the argument of sine matches the denominator."], steps, { f, a: 0 });
  },
};

C["c.continuity"] = {
  lesson: "A function is **continuous** at $x = a$ when $f(a)$ exists and $\\displaystyle\\lim_{x \\to a} f(x) = f(a)$: no holes, jumps or breaks.\n\nFor a piecewise function the danger point is where the pieces meet. Make the two pieces agree there: substitute $x = a$ into each piece and set the results equal.\n\nThat gives an equation for the unknown constant. If a piece is a fraction that gives $\\frac{0}{0}$ at $a$, find its limit (by factoring) and set the constant equal to that.",
  gen(r, level) {
    const a = r.nz(-4, 4);
    let left, right, at = null, eqT, k, q, steps;
    if (level === 1) {
      const b = r.int(-9, 9), v = r.int(-9, 9);
      left = `k*x+(${b})`; right = `${v}`; k = F(v - b, a);
      q = `$f(x) = kx ${b < 0 ? "-" : "+"} ${Math.abs(b)}$ for $x < ${a}$, and $f(x) = ${v}$ for $x \\ge ${a}$.`;
      steps = [`Match the pieces at $x = ${a}$: $k(${a}) ${b < 0 ? "-" : "+"} ${Math.abs(b)} = ${v}$.`, `$${a}k = ${v - b}$, so $k = ${fTex(k)}$.`];
    } else if (level === 2) {
      const b = r.int(-9, 9), c = r.int(-9, 9);
      left = `k*x+(${b})`; right = `x^2+(${c})`; k = F(a * a + c - b, a);
      q = `$f(x) = kx ${b < 0 ? "-" : "+"} ${Math.abs(b)}$ for $x < ${a}$, and $f(x) = x^{2} ${c < 0 ? "-" : "+"} ${Math.abs(c)}$ for $x \\ge ${a}$.`;
      steps = [`Match at $x = ${a}$: $${a}k ${b < 0 ? "-" : "+"} ${Math.abs(b)} = ${a * a} ${c < 0 ? "-" : "+"} ${Math.abs(c)}$.`, `$${a}k = ${a * a + c - b}$, so $k = ${fTex(k)}$.`];
    } else if (level === 3) {
      const m = r.nz(-5, 5), b = r.int(-9, 9), c = r.int(-9, 9);
      left = `${m}*x+(${b})`; right = `k*x^2+(${c})`; k = F(m * a + b - c, a * a);
      q = `$f(x) = ${linTex(m, b)}$ for $x < ${a}$, and $f(x) = kx^{2} ${c < 0 ? "-" : "+"} ${Math.abs(c)}$ for $x \\ge ${a}$.`;
      steps = [`Match at $x = ${a}$: $${m * a + b} = ${a * a}k ${c < 0 ? "-" : "+"} ${Math.abs(c)}$.`, `$${a * a}k = ${m * a + b - c}$, so $k = ${fTex(k)}$.`];
    } else if (level === 4) {
      let aa = a; if (aa === 1) aa = 2;
      const b = r.int(-9, 9), c = r.int(-9, 9);
      left = `k*x+(${b})`; right = `k*x^2+(${c})`; k = F(b - c, aa * aa - aa);
      q = `$f(x) = kx ${b < 0 ? "-" : "+"} ${Math.abs(b)}$ for $x < ${aa}$, and $f(x) = kx^{2} ${c < 0 ? "-" : "+"} ${Math.abs(c)}$ for $x \\ge ${aa}$.`;
      steps = [`Match at $x = ${aa}$: $${aa}k ${b < 0 ? "-" : "+"} ${Math.abs(b)} = ${aa * aa}k ${c < 0 ? "-" : "+"} ${Math.abs(c)}$.`, `$${b - c} = ${aa * aa - aa}k$, so $k = ${fTex(k)}$.`];
      return prob(`Find the value of $k$ that makes $f$ continuous everywhere, where\n${q}`, fracAns(k), ["Continuity at the break point means both pieces give the same value there.", "Substitute the break point into both pieces and solve for $k$."], steps, { left, right, a: aa, at }, { prompt: "k =" });
    } else {
      const b = r.nz(-7, 7);
      const num = pRoots([a, b]);
      left = `(${pExpr(num)})/(x-(${a}))`; right = left; at = "k"; k = F(a - b);
      q = `$f(x) = \\frac{${pTex(num)}}{${linTex(1, -a)}}$ for $x \\ne ${a}$, and $f(${a}) = k$.`;
      steps = [`For $x \\ne ${a}$: $\\frac{(${linTex(1, -a)})(${linTex(1, -b)})}{${linTex(1, -a)}} = ${linTex(1, -b)}$.`, `The limit at $x = ${a}$ is $${a - b}$, so $k = ${a - b}$ fills the hole.`];
    }
    return prob(`Find the value of $k$ that makes $f$ continuous everywhere, where\n${q}`, fracAns(k),
      ["Continuity at the break point means both pieces give the same value there.", level === 5 ? "Factor and cancel to find the limit at the hole." : "Substitute the break point into both pieces and solve for $k$."],
      steps, { left, right, a, at }, { prompt: "k =" });
  },
};

const DISC = { rem: "Removable discontinuity", jump: "Jump discontinuity", inf: "Infinite discontinuity", cont: "Continuous" };
C["c.discType"] = {
  lesson: "At $x = a$ a function can fail to be continuous in three classic ways:\n\n- **Removable:** the limit exists but $f(a)$ is missing or different (a hole). Redefining one point fixes it.\n- **Jump:** the left and right limits exist but are different.\n- **Infinite:** the function grows without bound near $a$ (a vertical asymptote).\n\nCheck in order: compute the left and right limits, compare them, then compare with $f(a)$.",
  gen(r, level) {
    const a = r.int(-4, 4);
    const kind = r.pick(["rem", "jump", "inf", "cont"]);
    let left, right, at, fT;
    const mode = level <= 1 ? "rational" : level === 2 ? "piece" : r.pick(["rational", "piece"]);
    if (kind === "inf" || (mode === "rational" && kind !== "jump" && kind !== "cont")) {
      if (kind === "inf") {
        if (level >= 4) { let b; do b = r.int(-5, 5); while (b === a); const num = pRoots([b, r.int(-5, 5) === a ? a + 7 : r.int(-5, 5)].map((z) => (z === a ? a + 6 : z))); const den = pRoots([a, b]); fT = `f(x) = \\frac{${pTex(num)}}{${pTex(den)}}`; left = right = `(${pExpr(num)})/(${pExpr(den)})`; }
        else { const c = r.int(1, 9), p = r.pick([1, 2]); fT = `f(x) = \\frac{${c}}{${p === 1 ? linTex(1, -a) : `(${linTex(1, -a)})^{2}`}}`; left = right = `${c}/(x-(${a}))^${p}`; }
        at = null;
      } else {
        const b = r.nz(-6, 6); const num = level >= 4 ? pRoots([a, b]) : pRoots([a, -a === a ? a + 3 : -a]); const den = level >= 4 ? pRoots([a, a + 7]) : pRoots([a]);
        fT = `f(x) = \\frac{${pTex(num)}}{${pTex(den)}}`; left = right = `(${pExpr(num)})/(${pExpr(den)})`; at = null;
      }
    } else {
      const P1 = pN([r.int(-6, 6), r.nz(-3, 3)]);
      let P2 = pN([r.int(-6, 6), r.nz(-3, 3)]);
      const v1 = pEval(P1, a);
      if (kind === "jump") { if (fEq(pEval(P2, a), v1)) P2 = pAdd(P2, [F(r.nz(-4, 4))]); }
      else P2 = pAdd(P2, [fSub(v1, pEval(P2, a))]);
      if (kind === "rem") {
        const w = fAdd(v1, F(r.nz(-5, 5)));
        fT = `f(x) = ${pTex(P1)}$ for $x < ${a}$; $f(${a}) = ${fTex(w)}$; $f(x) = ${pTex(P2)}$ for $x > ${a}`;
        at = fVal(w);
      } else { fT = `f(x) = ${pTex(P1)}$ for $x < ${a}$ and $f(x) = ${pTex(P2)}$ for $x \\ge ${a}`; at = fVal(pEval(P2, a)); }
      left = pExpr(P1); right = pExpr(P2);
    }
    const m = mc(r, Object.keys(DISC).map((key) => ({ key, t: DISC[key] })), kind);
    const why = { rem: "Both one-sided limits agree, but the function value at the point is missing or different: a hole.", jump: "The left and right limits are finite but different: a jump.", inf: "The function grows without bound near the point: a vertical asymptote.", cont: "The left and right limits agree and equal the function value." }[kind];
    return prob(`Classify the behaviour of $${fT}$ at $x = ${a}$.`, m.a,
      ["Find the limit from the left and from the right.", `Compare them with each other and with $f(${a})$ (if it exists).`],
      [why, `Answer: ${DISC[kind]}.`], { left, right, a, at, options: m.keys }, { choices: m.choices });
  },
};

C["c.defDerivative"] = {
  lesson: "The derivative at $x = a$ is the limit of slopes of secant lines:\n$f'(a) = \\displaystyle\\lim_{h \\to 0}\\frac{f(a + h) - f(a)}{h}$.\n\nWork it in steps: compute $f(a + h)$, subtract $f(a)$ (everything without an $h$ should cancel), divide by $h$, then let $h \\to 0$.\n\nFor $f(x) = \\frac{1}{x}$ combine the fractions; for $\\sqrt{x}$ multiply by the conjugate.",
  gen(r, level) {
    const a = level === 5 ? r.int(1, 6) : r.int(-4, 4);
    let f, fT, d, steps;
    if (level <= 4) {
      let p;
      if (level === 1) p = pN([0, 0, r.nz(-5, 5)]);
      else if (level === 2) p = pN([0, r.nz(-9, 9), r.nz(-5, 5)]);
      else if (level === 3) p = pN([r.nz(-9, 9), r.int(-9, 9), r.nz(-5, 5)]);
      else p = pN([r.int(-9, 9), r.int(-9, 9), 0, r.nz(-3, 3)]);
      f = pExpr(p); fT = pTex(p); d = pEval(pDer(p), a);
      const A2 = p[2] ? p[2].n : 0, B = p[1].n, A3 = p[3] ? p[3].n : 0;
      // f(a+h) - f(a) = c1 h + c2 h^2 + c3 h^3
      const c1 = d.n, c2 = A2 + 3 * A3 * a, c3 = A3;
      const diff = linTerms([[c1, "h"], [c2, "h^{2}"], [c3, "h^{3}"]]);
      const quot = linTerms([[c1, ""], [c2, "h"], [c3, "h^{2}"]]);
      steps = [`$f(${a} + h) - f(${a}) = ${diff}$ (the constant terms cancel).`, `Divide by $h$: $${quot}$.`, `Let $h \\to 0$: $f'(${a}) = ${c1}$.`];
      void B;
    } else {
      const k = r.nz(-6, 6);
      if (r.chance()) { f = `${k}/x`; fT = `\\frac{${k}}{x}`; d = F(-k, a * a); steps = [`$\\frac{${k}}{${a} + h} - \\frac{${k}}{${a}} = \\frac{-${k}h}{${a}(${a} + h)}$.`.replace("--", ""), `Divide by $h$: $\\frac{${-k}}{${a}(${a} + h)}$.`, `Let $h \\to 0$: $f'(${a}) = ${fTex(d)}$.`]; }
      else { const s = r.int(1, 4), aa = s * s; f = `${k}*sqrt(x)`; fT = `${k === 1 ? "" : k === -1 ? "-" : k}\\sqrt{x}`; d = F(k, 2 * s); steps = [`$\\frac{${k}(\\sqrt{${aa} + h} - ${s})}{h}$; multiply by the conjugate $\\sqrt{${aa} + h} + ${s}$.`, `This becomes $\\frac{${k}}{\\sqrt{${aa} + h} + ${s}}$.`, `Let $h \\to 0$: $f'(${aa}) = \\frac{${k}}{${2 * s}} = ${fTex(d)}$.`]; return prob(`Use the definition $f'(a) = \\lim_{h \\to 0}\\frac{f(a + h) - f(a)}{h}$ to find $f'(${aa})$ for $f(x) = ${fT}$.`, fracAns(d), ["Write the difference quotient with $a = " + aa + "$.", "Multiply top and bottom by the conjugate, then let $h \\to 0$."], steps, { f, a: aa }); }
    }
    return prob(`Use the definition $f'(a) = \\lim_{h \\to 0}\\frac{f(a + h) - f(a)}{h}$ to find $f'(${a})$ for $f(x) = ${fT}$.`, fracAns(d),
      [`Expand $f(${a} + h)$ carefully.`, "Subtract $f(a)$, divide by $h$, and let $h \\to 0$."], steps, { f, a });
  },
};

/* ------------------------------------------------ function objects */
// { t: TeX of f, e: expr of f, dt: TeX of f', de: expr of f', dc, db }
function coefJoin(c, body) {
  c = frac(c);
  if (!body) return fTex(c);
  if (c.n === 0) return "0";
  if (c.n === c.d) return body;
  if (c.n === -c.d) return "-" + body;
  return fTex(c) + (/^\\frac/.test(body) ? "\\cdot " : "") + body;
}
const mkF = (t, e, dc, db, de, extra = {}) => ({ t, e, dc: frac(dc), db, dt: coefJoin(dc, db), de, ...extra });
const kx = (k) => (k === 1 ? "x" : `${k}x`);
const FN = {
  sin: (k = 1) => mkF(k === 1 ? "\\sin x" : `\\sin(${k}x)`, `sin(${k}*x)`, k, k === 1 ? "\\cos x" : `\\cos(${k}x)`, `${k}*cos(${k}*x)`, { pw: (n) => `\\sin^{${n}}${k === 1 ? " x" : `(${k}x)`}` }),
  cos: (k = 1) => mkF(k === 1 ? "\\cos x" : `\\cos(${k}x)`, `cos(${k}*x)`, -k, k === 1 ? "\\sin x" : `\\sin(${k}x)`, `-${k}*sin(${k}*x)`, { pw: (n) => `\\cos^{${n}}${k === 1 ? " x" : `(${k}x)`}` }),
  exp: (k = 1) => mkF(`e^{${kx(k)}}`, `exp(${k}*x)`, k, `e^{${kx(k)}}`, `${k}*exp(${k}*x)`),
  ln: (k = 1) => mkF(k === 1 ? "\\ln x" : `\\ln(${k}x)`, `ln(${k}*x)`, 1, "\\frac{1}{x}", "1/x"),
  sqrt: () => mkF("\\sqrt{x}", "sqrt(x)", 1, "\\frac{1}{2\\sqrt{x}}", "1/(2*sqrt(x))"),
  tan: () => mkF("\\tan x", "tan(x)", 1, "\\sec^{2} x", "1/cos(x)^2", { pw: (n) => `\\tan^{${n}} x` }),
  sec: () => mkF("\\sec x", "sec(x)", 1, "\\sec x\\tan x", "sec(x)*tan(x)"),
  csc: () => mkF("\\csc x", "csc(x)", -1, "\\csc x\\cot x", "-csc(x)*cot(x)"),
  cot: () => mkF("\\cot x", "cot(x)", -1, "\\csc^{2} x", "-csc(x)^2"),
  bpow: (b) => mkF(`${b}^{x}`, `${b}^x`, 1, `${b}^{x}\\ln ${b}`, `${b}^x*ln(${b})`),
  logb: (b) => mkF(`\\log_{${b}} x`, `log(${b},x)`, 1, `\\frac{1}{x\\ln ${b}}`, `1/(x*ln(${b}))`),
  xpow: (n) => mkF(n === 1 ? "x" : `x^{${n}}`, `x^${n}`, n, n === 2 ? "x" : n === 1 ? "" : `x^{${n - 1}}`, `${n}*x^${n - 1}`),
  poly: (p) => ({ t: pTex(p), e: pExpr(p), dt: pTex(pDer(p)), de: pExpr(pDer(p)), poly: true }),
};
function scaleF(c, f) { return { t: coefJoin(c, f.t), e: `${fStr(frac(c))}*(${f.e})`, dt: coefJoin(fMul(frac(c), f.dc), f.db), de: `${fStr(frac(c))}*(${f.de})` }; }
function sumF(fs) { return { t: tidy(fs.map((f) => f.t).join(" + ")), e: fs.map((f) => `(${f.e})`).join("+"), dt: tidy(fs.map((f) => f.dt).join(" + ")), de: fs.map((f) => `(${f.de})`).join("+") }; }
function prodF(u, v) {
  return { t: `${par(u.t)}${u.poly ? "" : " "}${par(v.t)}`, e: `(${u.e})*(${v.e})`, de: `(${u.de})*(${v.e})+(${u.e})*(${v.de})`, dt: tidy(`${par(u.dt)}\\cdot ${par(v.t)} + ${par(u.t)}\\cdot ${par(v.dt)}`) };
}
function quotF(u, v) {
  return { t: `\\frac{${u.t}}{${v.t}}`, e: `(${u.e})/(${v.e})`, de: `((${u.de})*(${v.e})-(${u.e})*(${v.de}))/((${v.e})^2)`, dt: `\\frac{${par(u.dt)}\\cdot ${par(v.t)} - ${par(u.t)}\\cdot ${par(v.dt)}}{${par(v.t)}^{2}}` };
}
function derivProblem(fo, hints, steps, data) {
  return prob(`Find $f'(x)$ for $f(x) = ${fo.t}$.`, fxAns(fo.de, fo.dt), hints, [...steps, `$f'(x) = ${fo.dt}$.`], { f: fo.e, ...data }, { prompt: "f'(x) =" });
}

C["c.powerRule"] = {
  lesson: "**Power rule:** $\\dfrac{d}{dx}x^n = nx^{n-1}$ for any real exponent $n$. Bring the exponent down and lower it by one. Constants multiply through, and the derivative of a constant is $0$.\n\nBefore differentiating, rewrite roots and fractions as powers: $\\sqrt{x} = x^{1/2}$, $\\sqrt[3]{x^2} = x^{2/3}$, $\\frac{5}{x^3} = 5x^{-3}$.\n\nExample: $\\frac{d}{dx}\\left(4x^{-2}\\right) = -8x^{-3}$, and $\\frac{d}{dx}\\sqrt{x} = \\frac{1}{2}x^{-1/2} = \\frac{1}{2\\sqrt{x}}$.",
  gen(r, level) {
    const terms = []; // {a: frac, n: frac, style}
    let quot = null;
    if (level === 1) terms.push({ a: F(r.nz(-9, 9)), n: F(r.int(2, 9)) });
    else if (level === 2) { const ns = r.sample([1, 2, 3, 4, 5, 6], r.int(2, 3)).sort((x, y) => y - x); ns.forEach((n) => terms.push({ a: F(r.nz(-9, 9)), n: F(n) })); terms.push({ a: F(r.nz(-9, 9)), n: F(0) }); }
    else if (level === 3) { terms.push({ a: F(r.nz(-9, 9)), n: F(-r.int(1, 4)), style: "frac" }); terms.push({ a: F(r.nz(-6, 6)), n: F(r.int(1, 3)) }); }
    else if (level === 4) { const opt = r.pick([[1, 2], [1, 3], [2, 3], [3, 2], [5, 2], [3, 4]]); terms.push({ a: F(r.nz(-8, 8)), n: F(opt[0], opt[1]), style: opt[0] === 1 || (opt[0] === 2 && opt[1] === 3) ? "root" : "pow" }); terms.push({ a: F(r.nz(-6, 6)), n: F(-1, 2), style: r.chance() ? "rootden" : "pow" }); }
    else { const b = r.nz(-6, 6), c = r.nz(-9, 9), k = r.int(1, 2); terms.push({ a: F(b), n: F(3 - k) }, { a: F(c), n: F(-k) }); quot = { b, c, k }; }
    const powT = (n) => (n.n === 0 ? "" : n.n === 1 && n.d === 1 ? "x" : `x^{${fTex(n)}}`);
    const termT = (t) => {
      const n = t.n;
      if (n.n === 0) return fTex(t.a);
      if (t.style === "frac") return `\\frac{${fTex(t.a)}}{x^{${-n.n}}}`;
      if (t.style === "root") { const inner = n.n === 1 ? "x" : `x^{${n.n}}`; return coefJoin(t.a, n.d === 2 ? `\\sqrt{${inner}}` : `\\sqrt[${n.d}]{${inner}}`); }
      if (t.style === "rootden") return `\\frac{${fTex(t.a)}}{\\sqrt{x}}`;
      return coefJoin(t.a, powT(n));
    };
    const fT = quot ? `\\frac{${linTerms([[quot.b, "x^{3}"], [quot.c, ""]])}}{${quot.k === 1 ? "x" : "x^{2}"}}` : tidy(terms.map(termT).join(" + "));
    const e = terms.map((t) => `(${fStr(t.a)})*x^(${fStr(t.n)})`).join("+");
    const dTerms = terms.filter((t) => t.n.n !== 0).map((t) => ({ a: fMul(t.a, t.n), n: fSub(t.n, F(1)) }));
    const de = dTerms.map((t) => `(${fStr(t.a)})*x^(${fStr(t.n)})`).join("+") || "0";
    const dT = tidy(dTerms.map((t) => coefJoin(t.a, powT(t.n))).join(" + ")) || "0";
    const rewrite = tidy(terms.map((t) => coefJoin(t.a, powT(t.n))).join(" + "));
    const steps = [];
    if (level >= 3) steps.push(quot ? `Divide each term by the denominator: $f(x) = ${rewrite}$.` : `Rewrite with exponents: $f(x) = ${rewrite}$.`);
    steps.push(`Apply $\\frac{d}{dx}x^n = nx^{n-1}$ to each term${level === 2 ? " (the constant disappears)" : ""}.`);
    return prob(`Find $f'(x)$ for $f(x) = ${fT}$.`, fxAns(de, dT), [level >= 3 ? "Rewrite every term as a power of $x$ first." : "Bring each exponent down in front and subtract one from it.", "Differentiate term by term."],
      [...steps, `$f'(x) = ${dT}$.`], { f: e, nterms: terms.length }, { prompt: "f'(x) =" });
  },
};

C["c.polyDeriv"] = {
  lesson: "The **sum rule** says the derivative of a sum is the sum of the derivatives, and the **constant multiple rule** says constants come along for the ride: $(cf)' = cf'$.\n\nTogether with the power rule this differentiates any polynomial term by term: $\\frac{d}{dx}(3x^4 - 5x^2 + 7x - 2) = 12x^3 - 10x + 7$.\n\nTo find the slope at a point, differentiate first, then substitute. If the polynomial is given as a product, expand it before using these rules.",
  gen(r, level) {
    let p, fT;
    if (level === 1) p = pN([r.int(-9, 9), r.int(-9, 9), r.nz(-9, 9)]);
    else if (level === 2 || level === 4) p = pN([r.int(-9, 9), r.int(-9, 9), r.int(-9, 9), r.nz(-6, 6)]);
    else if (level === 3) p = [F(r.int(-9, 9)), F(r.int(-9, 9)), frac(r.nz(-5, 5), r.pick([2, 3])), F(0), frac(r.nz(-3, 3), r.pick([2, 4]))];
    else { const a = pN([r.int(-6, 6), r.nz(-3, 3)]), b = pN([r.int(-6, 6), r.int(-4, 4), 1]); p = pMul(a, b); fT = `(${pTex(a)})(${pTex(b)})`; }
    p = pTrim(p);
    if (!fT) fT = pTex(p);
    const d = pDer(p);
    if (level === 4 || (level === 5 && r.chance())) {
      const x0 = r.int(-3, 3);
      const v = pEval(d, x0);
      return prob(`Let $f(x) = ${fT}$. Find $f'(${x0})$.`, fracAns(v), [level === 5 ? "Expand the product first." : "Differentiate term by term.", `Then substitute $x = ${x0}$ into $f'(x)$.`],
        [...(level === 5 ? [`Expand: $f(x) = ${pTex(p)}$.`] : []), `$f'(x) = ${pTex(d)}$.`, `$f'(${x0}) = ${pTex(d, `(${x0})`)} = ${fTex(v)}$.`], { f: pExpr(p), x0 });
    }
    return prob(`Find $f'(x)$ for $f(x) = ${fT}$.`, fxAns(pExpr(d), pTex(d)), [level === 5 ? "Expand the product first." : "Use the power rule on each term.", "Constants multiply through; a constant term has derivative $0$."],
      [...(level === 5 ? [`Expand: $f(x) = ${pTex(p)}$.`] : []), `Differentiate each term: $f'(x) = ${pTex(d)}$.`], { f: pExpr(p) }, { prompt: "f'(x) =" });
  },
};

const pickTrigExp = (r, ks = [1]) => { const k = r.pick(ks); return r.pick([FN.sin(k), FN.cos(k), FN.exp(k)]); };
C["c.productRule"] = {
  lesson: "**Product rule:** $(uv)' = u'v + uv'$. Differentiate one factor at a time, keeping the other unchanged, and add.\n\nIt is **not** $u'v'$: for $x^2\\sin x$ the derivative is $2x\\sin x + x^2\\cos x$.\n\nFor three factors the pattern continues: $(uvw)' = u'vw + uv'w + uvw'$. Simplifying afterwards is optional here; any correct equivalent form is accepted.",
  gen(r, level) {
    let u, v, w = null;
    if (level === 1) { u = FN.poly(pN([r.int(-9, 9), r.nz(-5, 5)])); v = FN.poly(pN([r.int(-9, 9), r.nz(-5, 5)])); }
    else if (level === 2) { u = FN.xpow(r.int(2, 4)); v = pickTrigExp(r); }
    else if (level === 3) { u = FN.poly(pN([r.int(-6, 6), r.nz(-5, 5), r.int(-3, 3)])); v = pickTrigExp(r, [1, 2, 3]); }
    else if (level === 4) { const opt = r.int(0, 2); if (opt === 0) { u = FN.exp(r.int(1, 3)); v = r.pick([FN.sin(r.int(1, 3)), FN.cos(r.int(1, 3))]); } else if (opt === 1) { u = FN.xpow(r.int(2, 4)); v = FN.ln(); } else { u = FN.sqrt(); v = FN.poly(pN([r.int(-6, 6), r.nz(-5, 5)])); } }
    else { u = FN.xpow(r.int(1, 3)); v = FN.exp(1); w = r.pick([FN.sin(), FN.cos(), FN.ln()]); }
    if (w) {
      const fo = { t: `${u.t}e^{x} ${w.t}`, e: `(${u.e})*(${v.e})*(${w.e})`, de: `(${u.de})*(${v.e})*(${w.e})+(${u.e})*(${v.de})*(${w.e})+(${u.e})*(${v.e})*(${w.de})` };
      fo.dt = tidy(`${par(u.dt)}e^{x} ${w.t} + ${u.t}e^{x} ${w.t} + ${u.t}e^{x}\\cdot ${par(w.dt)}`);
      return derivProblem(fo, ["Three factors: differentiate one at a time while keeping the other two.", "$(uvw)' = u'vw + uv'w + uvw'$."],
        [`$u = ${u.t}$, $v = e^{x}$, $w = ${w.t}$; $u' = ${u.dt}$, $v' = e^{x}$, $w' = ${w.dt}$.`], { three: true });
    }
    const fo = prodF(u, v);
    return derivProblem(fo, ["Use $(uv)' = u'v + uv'$.", `Let $u = ${u.t}$ and $v = ${v.t}$. Find $u'$ and $v'$ first.`],
      [`$u = ${u.t}$, $u' = ${u.dt}$; $v = ${v.t}$, $v' = ${v.dt}$.`, `$f'(x) = u'v + uv'$.`], {});
  },
};

C["c.quotientRule"] = {
  lesson: "**Quotient rule:** $\\left(\\dfrac{u}{v}\\right)' = \\dfrac{u'v - uv'}{v^2}$.\n\nThe order in the numerator matters because of the minus sign. A memory aid: \"low d-high minus high d-low, over low squared\".\n\nExample: $\\left(\\frac{x}{x + 1}\\right)' = \\frac{1\\cdot(x + 1) - x\\cdot 1}{(x + 1)^2} = \\frac{1}{(x + 1)^2}$. Sometimes it is simpler to rewrite first, e.g. $\\frac{5}{x^2} = 5x^{-2}$.",
  gen(r, level) {
    let u, v;
    if (level === 1) {
      let a, b, c, d; do { a = r.nz(-6, 6); b = r.int(-9, 9); c = r.nz(-4, 4); d = r.int(1, 9); } while (a * d === b * c);
      u = FN.poly(pN([b, a])); v = FN.poly(pN([d, c]));
      const fo = quotF(u, v); const num = a * d - b * c; fo.dt = `\\frac{${num}}{(${linTex(c, d)})^{2}}`;
      return derivProblem(fo, ["Use $\\left(\\frac{u}{v}\\right)' = \\frac{u'v - uv'}{v^2}$.", `$u' = ${a}$ and $v' = ${c}$.`], [`$\\frac{${a}(${linTex(c, d)}) - (${linTex(a, b)})(${c})}{(${linTex(c, d)})^{2}}$; the $x$ terms cancel in the numerator.`], {});
    }
    if (level === 2) { u = r.chance() ? FN.poly(pN([r.int(-6, 6), r.int(-5, 5), r.nz(-3, 3)])) : FN.poly(pN([0, r.nz(-5, 5)])); v = r.chance() ? FN.poly(pN([r.int(1, 9), 0, 1])) : FN.poly(pN([r.int(1, 9), 1])); }
    else if (level === 3) { const opt = r.int(0, 2); if (opt === 0) { u = FN.sin(); v = FN.xpow(1); } else if (opt === 1) { u = FN.exp(1); v = FN.xpow(r.int(1, 2)); } else { u = FN.cos(); v = FN.poly(pN([r.int(1, 5), 1])); } }
    else if (level === 4) { const opt = r.int(0, 2); if (opt === 0) { u = FN.exp(r.int(1, 2)); v = FN.poly(pN([r.int(1, 6), 0, 1])); } else if (opt === 1) { u = FN.ln(); v = FN.xpow(1); } else { u = FN.sin(); v = FN.poly(pN([r.int(2, 5), 0, 1])); } }
    else { const opt = r.int(0, 2); if (opt === 0) { u = FN.ln(); v = FN.xpow(r.int(2, 3)); } else if (opt === 1) { u = FN.poly(pN([r.int(-5, 5), 0, 1])); v = FN.exp(1); } else { u = FN.sin(); v = { t: "1 + \\cos x", e: "1+cos(x)", dt: "-\\sin x", de: "-sin(x)" }; } }
    const fo = quotF(u, v);
    return derivProblem(fo, ["Use $\\left(\\frac{u}{v}\\right)' = \\frac{u'v - uv'}{v^2}$.", `Let $u = ${u.t}$ and $v = ${v.t}$; find $u'$ and $v'$.`],
      [`$u = ${u.t}$, $u' = ${u.dt}$; $v = ${v.t}$, $v' = ${v.dt}$.`], {});
  },
};

function chainOuter(kind, g, n) {
  if (kind === "pow") {
    const t = g.pw ? g.pw(n) : `\\left(${g.t}\\right)^{${n}}`;
    const low = g.pw ? (n - 1 === 1 ? g.t : g.pw(n - 1)) : n - 1 === 1 ? `\\left(${g.t}\\right)` : `\\left(${g.t}\\right)^{${n - 1}}`;
    return { t, e: `(${g.e})^${n}`, de: `${n}*(${g.e})^${n - 1}*(${g.de})`, dt: `${n}${low}\\cdot ${par(g.dt)}`, outer: `u^{${n}}`, od: `${n}u^{${n - 1}}` };
  }
  if (kind === "sqrt") return { t: `\\sqrt{${g.t}}`, e: `sqrt(${g.e})`, de: `(${g.de})/(2*sqrt(${g.e}))`, dt: `\\frac{${g.dt}}{2\\sqrt{${g.t}}}`, outer: "\\sqrt{u}", od: "\\frac{1}{2\\sqrt{u}}" };
  if (kind === "sin") return { t: `\\sin\\left(${g.t}\\right)`, e: `sin(${g.e})`, de: `cos(${g.e})*(${g.de})`, dt: `\\cos\\left(${g.t}\\right)\\cdot ${par(g.dt)}`, outer: "\\sin u", od: "\\cos u" };
  if (kind === "cos") return { t: `\\cos\\left(${g.t}\\right)`, e: `cos(${g.e})`, de: `-sin(${g.e})*(${g.de})`, dt: `-\\sin\\left(${g.t}\\right)\\cdot ${par(g.dt)}`, outer: "\\cos u", od: "-\\sin u" };
  if (kind === "exp") return { t: `e^{${g.t}}`, e: `exp(${g.e})`, de: `exp(${g.e})*(${g.de})`, dt: `e^{${g.t}}\\cdot ${par(g.dt)}`, outer: "e^{u}", od: "e^{u}" };
  return { t: `\\ln\\left(${g.t}\\right)`, e: `ln(${g.e})`, de: `(${g.de})/(${g.e})`, dt: `\\frac{${g.dt}}{${g.t}}`, outer: "\\ln u", od: "\\frac{1}{u}" };
}
C["c.chainRule"] = {
  lesson: "**Chain rule:** for a composition $f(g(x))$, $\\;\\dfrac{d}{dx}f(g(x)) = f'(g(x))\\cdot g'(x)$.\n\nDifferentiate the **outer** function, leaving the inside alone, then multiply by the derivative of the **inside**.\n\nExamples: $\\frac{d}{dx}(3x^2 + 1)^5 = 5(3x^2 + 1)^4\\cdot 6x$; $\\;\\frac{d}{dx}e^{\\sin x} = e^{\\sin x}\\cos x$; $\\;\\frac{d}{dx}\\ln(x^2 + 4) = \\frac{2x}{x^2 + 4}$.\n\nFor layers within layers, apply the rule repeatedly from the outside in.",
  gen(r, level) {
    let kind, g, n = r.int(2, 6);
    if (level === 1) { kind = "pow"; g = FN.poly(pN([r.nz(-9, 9), r.nz(-6, 6)])); }
    else if (level === 2) { kind = "pow"; g = FN.poly(pN([r.int(-9, 9), r.int(-6, 6), r.nz(-4, 4)])); }
    else if (level === 3) { kind = r.pick(["sin", "cos", "exp"]); g = FN.poly(r.chance() ? pN([r.int(-5, 5), r.nz(-6, 6)]) : pN([r.int(-5, 5), r.int(-4, 4), r.nz(-3, 3)])); }
    else if (level === 4) { kind = r.pick(["sqrt", "ln"]); g = FN.poly(r.chance() ? pN([r.int(1, 9), r.int(1, 6)]) : pN([r.int(1, 9), r.int(0, 4), r.int(1, 4)])); }
    else {
      const opt = r.int(0, 3);
      if (opt === 0) { kind = "pow"; n = r.int(2, 5); g = r.pick([FN.sin(r.int(1, 4)), FN.cos(r.int(1, 4)), FN.tan()]); }
      else if (opt === 1) { kind = "exp"; g = r.pick([FN.sin(), FN.cos(), FN.tan()]); }
      else if (opt === 2) { kind = "ln"; g = r.pick([FN.cos(), { t: "e^{x} + 1", e: "exp(x)+1", dt: "e^{x}", de: "exp(x)" }]); }
      else { kind = "sqrt"; g = { t: "1 + \\sin^{2} x", e: "1+sin(x)^2", dt: "2\\sin x\\cos x", de: "2*sin(x)*cos(x)" }; }
    }
    const fo = chainOuter(kind, g, n);
    return derivProblem(fo, ["Identify the outer function and the inner function $u$.", "Differentiate the outer function at $u$, then multiply by $u'$."],
      [`Outer: $${fo.outer}$ with $u = ${g.t}$. Inner derivative: $u' = ${g.dt}$.`, `Outer derivative: $${fo.od}$, evaluated at $u = ${g.t}$, times $u'$.`], { kind });
  },
};

C["c.trigDeriv"] = {
  lesson: "The six trig derivatives (with $x$ in radians):\n$(\\sin x)' = \\cos x$, $\\;(\\cos x)' = -\\sin x$, $\\;(\\tan x)' = \\sec^2 x$,\n$(\\sec x)' = \\sec x\\tan x$, $\\;(\\csc x)' = -\\csc x\\cot x$, $\\;(\\cot x)' = -\\csc^2 x$.\n\nA pattern: the \"co-\" functions get a minus sign. With an inside like $\\sin(3x)$, the chain rule brings out the $3$: $(\\sin 3x)' = 3\\cos 3x$.\n\nProducts like $x\\sin x$ need the product rule as well.",
  gen(r, level) {
    let fo;
    const c1 = r.nz(-7, 7), c2 = r.nz(-7, 7);
    if (level === 1) fo = sumF([scaleF(c1, FN.sin()), scaleF(c2, FN.cos())]);
    else if (level === 2) fo = sumF([scaleF(c1, FN.tan()), scaleF(c2, FN.sec())]);
    else if (level === 3) fo = sumF([scaleF(c1, FN.csc()), scaleF(c2, FN.cot()), ...(r.chance() ? [scaleF(r.nz(-5, 5), FN.sin())] : [])]);
    else if (level === 4) fo = sumF([scaleF(c1, FN.sin(r.int(2, 6))), scaleF(c2, FN.cos(r.int(2, 6)))]);
    else { const opt = r.int(0, 2); fo = opt === 0 ? prodF(FN.xpow(r.int(1, 3)), r.pick([FN.sin(), FN.cos()])) : opt === 1 ? prodF(FN.sin(), FN.cos()) : prodF(FN.xpow(r.int(1, 2)), FN.tan()); }
    return derivProblem(fo, ["Recall the derivative of each trig function.", level === 5 ? "This is a product: use $(uv)' = u'v + uv'$." : level === 4 ? "The chain rule multiplies by the coefficient of $x$ inside." : "Constants multiply through; differentiate term by term."],
      [level === 5 ? "Apply the product rule with the trig derivatives." : "Differentiate each term using the trig derivative table."], {});
  },
};

C["c.expLogDeriv"] = {
  lesson: "Exponential and log derivatives:\n$(e^x)' = e^x$, $\\;(e^{kx})' = ke^{kx}$, $\\;(\\ln x)' = \\dfrac{1}{x}$.\n\nOther bases bring in a natural log: $(b^x)' = b^x\\ln b$ and $(\\log_b x)' = \\dfrac{1}{x\\ln b}$.\n\nNote $\\ln(kx) = \\ln k + \\ln x$, so its derivative is also $\\frac{1}{x}$. With the chain rule, $(\\ln u)' = \\frac{u'}{u}$ and $(e^{u})' = e^{u}u'$.",
  gen(r, level) {
    let fo;
    const c1 = r.nz(-7, 7), c2 = r.nz(-7, 7);
    if (level === 1) fo = sumF([scaleF(c1, FN.exp(1)), scaleF(c2, FN.ln())]);
    else if (level === 2) fo = sumF([scaleF(c1, FN.exp(r.int(2, 5))), scaleF(c2, FN.ln(r.int(2, 7)))]);
    else if (level === 3) fo = sumF([scaleF(c1, FN.bpow(r.pick([2, 3, 5, 10]))), scaleF(c2, FN.logb(r.pick([2, 3, 10])))]);
    else if (level === 4) fo = chainOuter(r.pick(["ln", "exp"]), FN.poly(pN([r.int(1, 9), r.int(-4, 4), r.int(1, 3)])), 2);
    else { const opt = r.int(0, 3); fo = opt === 0 ? prodF(FN.xpow(r.int(1, 3)), FN.exp(1)) : opt === 1 ? prodF(FN.exp(1), FN.ln()) : opt === 2 ? quotF(FN.ln(), FN.xpow(r.int(1, 2))) : prodF(FN.xpow(2), FN.exp(r.int(2, 3))); }
    return derivProblem(fo, ["Use $(e^{kx})' = ke^{kx}$, $(\\ln x)' = \\frac{1}{x}$, $(b^x)' = b^x\\ln b$.", level >= 4 ? "You will also need the chain, product or quotient rule." : "Differentiate term by term."],
      [level >= 4 ? "Combine the exponential/log derivatives with the appropriate rule." : "Differentiate each term with the rules above."], {});
  },
};

// implicit: monomials {c, i, j} = c x^i y^j
const monoT = (m) => coefJoin(F(m.c), `${m.i ? (m.i === 1 ? "x" : `x^{${m.i}}`) : ""}${m.j ? (m.j === 1 ? "y" : `y^{${m.j}}`) : ""}`);
C["c.implicit"] = {
  lesson: "When $y$ is mixed in with $x$ and is hard to isolate, differentiate both sides with respect to $x$, treating $y$ as a function of $x$.\n\nEvery time you differentiate something containing $y$, the chain rule attaches a factor $\\frac{dy}{dx}$: $\\frac{d}{dx}y^3 = 3y^2\\frac{dy}{dx}$. Products like $xy$ need the product rule: $\\frac{d}{dx}(xy) = y + x\\frac{dy}{dx}$.\n\nThen collect the $\\frac{dy}{dx}$ terms on one side and solve. To get a slope, substitute the point's $x$ and $y$.",
  gen(r, level) {
    let monos, x0, y0;
    const parts = () => {
      const Fx = monos.reduce((s, m) => s + (m.i ? m.c * m.i * x0 ** (m.i - 1) * y0 ** m.j : 0), 0);
      const Fy = monos.reduce((s, m) => s + (m.j ? m.c * m.j * x0 ** m.i * y0 ** (m.j - 1) : 0), 0);
      return [Fx, Fy];
    };
    for (let tries = 0; tries < 60; tries++) {
      if (level === 1) { const [a, b] = r.pick(TRIPLES.slice(0, 3)); [x0, y0] = r.chance() ? [a, b] : [b, a]; x0 *= r.sign(); y0 *= r.sign(); }
      else { x0 = r.nz(-3, 3); y0 = r.nz(-3, 3); }
      if (level === 1) monos = [{ c: 1, i: 2, j: 0 }, { c: 1, i: 0, j: 2 }];
      else if (level === 2) monos = [{ c: r.int(1, 4), i: 2, j: 0 }, { c: r.int(1, 4), i: 0, j: 2 }];
      else if (level === 3) monos = [{ c: 1, i: 2, j: 0 }, { c: r.nz(-4, 4), i: 1, j: 1 }, { c: r.int(1, 3), i: 0, j: 2 }];
      else if (level === 4) monos = r.pick([[{ c: 1, i: 3, j: 0 }, { c: 1, i: 0, j: 3 }, { c: r.nz(-4, 4), i: 1, j: 1 }], [{ c: 1, i: 2, j: 1 }, { c: r.nz(-3, 3), i: 0, j: 3 }], [{ c: r.nz(-3, 3), i: 1, j: 2 }, { c: 1, i: 3, j: 0 }]]);
      else monos = [{ c: r.nz(-3, 3), i: 2, j: 1 }, { c: r.nz(-3, 3), i: 1, j: 2 }, { c: r.nz(-5, 5), i: 1, j: 0 }, { c: r.nz(-2, 2), i: 0, j: 3 }];
      const [Fx, Fy] = parts();
      if (Fy !== 0 && (Fx !== 0 || tries > 40)) break;
    }
    const K = monos.reduce((s, m) => s + m.c * x0 ** m.i * y0 ** m.j, 0);
    const [Fx, Fy] = parts();
    const slope = F(-Fx, Fy);
    const lhs = tidy(monos.map(monoT).join(" + "));
    const Pm = [], Qm = [];
    monos.forEach((m) => { if (m.i) Pm.push({ c: m.c * m.i, i: m.i - 1, j: m.j }); if (m.j) Qm.push({ c: m.c * m.j, i: m.i, j: m.j - 1 }); });
    const PT = tidy(Pm.map(monoT).join(" + ")), QT = tidy(Qm.map(monoT).join(" + "));
    return prob(`Find $\\frac{dy}{dx}$ at the point $(${x0}, ${y0})$ on the curve $${lhs} = ${K}$.`, fracAns(slope),
      ["Differentiate both sides with respect to $x$; each $y$-term gets a factor $\\frac{dy}{dx}$.", "Collect the $\\frac{dy}{dx}$ terms, solve, then substitute the point."],
      [`Differentiate: $${PT} + \\left(${QT}\\right)\\frac{dy}{dx} = 0$.`, `So $\\frac{dy}{dx} = -\\frac{${PT}}{${QT}}$.`, `At $(${x0}, ${y0})$: $\\frac{dy}{dx} = -\\frac{${Fx}}{${Fy}} = ${fTex(slope)}$.`],
      { F: monos.map((m) => `(${m.c})*x^${m.i}*y^${m.j}`).join("+"), K, x0, y0 }, { prompt: "dy/dx =" });
  },
};

C["c.higherOrder"] = {
  lesson: "The **second derivative** $f''(x)$ is the derivative of $f'(x)$; the third derivative $f'''(x)$ is the derivative of that, and so on.\n\nJust differentiate repeatedly, simplifying between steps. Each power-rule step lowers the degree of a polynomial by one, so the $(n+1)$th derivative of a degree-$n$ polynomial is $0$.\n\nPatterns are worth spotting: $(e^{kx})'' = k^2e^{kx}$ and $(\\sin kx)'' = -k^2\\sin kx$. In motion problems $s''(t)$ is the acceleration.",
  gen(r, level) {
    if (level <= 3) {
      const p = pTrim(pN([r.int(-9, 9), r.int(-9, 9), r.int(-9, 9), r.int(-6, 6), r.nz(-4, 4)].slice(0, level === 1 ? 4 : 5)));
      if (level === 1) p[3] = F(r.nz(-4, 4));
      const d1 = pDer(p), d2 = pDer(d1), d3 = pDer(d2);
      if (level === 2) {
        const x0 = r.int(-3, 3), v = pEval(d2, x0);
        return prob(`Let $f(x) = ${pTex(p)}$. Find $f''(${x0})$.`, fracAns(v), ["Differentiate twice.", `Substitute $x = ${x0}$ into $f''(x)$.`],
          [`$f'(x) = ${pTex(d1)}$.`, `$f''(x) = ${pTex(d2)}$.`, `$f''(${x0}) = ${fTex(v)}$.`], { f: pExpr(p), order: 2, x0 });
      }
      const ord = level === 1 ? 2 : 3, ans = ord === 2 ? d2 : d3;
      return prob(`Find $f${ord === 2 ? "''" : "'''"}(x)$ for $f(x) = ${pTex(p)}$.`, fxAns(pExpr(ans), pTex(ans)), ["Differentiate once with the power rule.", "Repeat on the result" + (ord === 3 ? " (twice more)." : ".")],
        [`$f'(x) = ${pTex(d1)}$.`, `$f''(x) = ${pTex(d2)}$.`, ...(ord === 3 ? [`$f'''(x) = ${pTex(d3)}$.`] : [])], { f: pExpr(p), order: ord }, { prompt: ord === 2 ? "f''(x) =" : "f'''(x) =" });
    }
    let fT, f, d2T, d2E, d1T;
    if (level === 4) {
      const k = r.int(2, 5), a = r.nz(-6, 6), b = r.nz(-6, 6), opt = r.int(0, 1);
      if (opt === 0) { fT = tidy(`${coefJoin(a, `\\sin(${k}x)`)} + ${coefJoin(b, `\\cos(${k}x)`)}`); f = `${a}*sin(${k}*x)+(${b})*cos(${k}*x)`; d1T = tidy(`${coefJoin(a * k, `\\cos(${k}x)`)} + ${coefJoin(-b * k, `\\sin(${k}x)`)}`); d2T = tidy(`${coefJoin(-a * k * k, `\\sin(${k}x)`)} + ${coefJoin(-b * k * k, `\\cos(${k}x)`)}`); d2E = `${-a * k * k}*sin(${k}*x)+(${-b * k * k})*cos(${k}*x)`; }
      else { fT = tidy(`${coefJoin(a, `e^{${k}x}`)} + ${coefJoin(b, "x^{3}")}`); f = `${a}*exp(${k}*x)+(${b})*x^3`; d1T = tidy(`${coefJoin(a * k, `e^{${k}x}`)} + ${coefJoin(3 * b, "x^{2}")}`); d2T = tidy(`${coefJoin(a * k * k, `e^{${k}x}`)} + ${coefJoin(6 * b, "x")}`); d2E = `${a * k * k}*exp(${k}*x)+(${6 * b})*x`; }
    } else {
      const opt = r.int(0, 3), k = r.int(1, 3);
      if (opt === 0) { fT = `xe^{${kx(k)}}`; f = `x*exp(${k}*x)`; d1T = `e^{${kx(k)}}(1 + ${kx(k)})`; d2T = `e^{${kx(k)}}(${2 * k} + ${k * k === 1 ? "" : k * k}x)`; d2E = `exp(${k}*x)*(${2 * k}+${k * k}*x)`; }
      else if (opt === 1) { fT = "x\\ln x"; f = "x*ln(x)"; d1T = "\\ln x + 1"; d2T = "\\frac{1}{x}"; d2E = "1/x"; }
      else if (opt === 2) { fT = "x^{2}\\ln x"; f = "x^2*ln(x)"; d1T = "2x\\ln x + x"; d2T = "2\\ln x + 3"; d2E = "2*ln(x)+3"; }
      else { fT = "x\\sin x"; f = "x*sin(x)"; d1T = "\\sin x + x\\cos x"; d2T = "2\\cos x - x\\sin x"; d2E = "2*cos(x)-x*sin(x)"; }
    }
    return prob(`Find $f''(x)$ for $f(x) = ${fT}$.`, fxAns(d2E, d2T), ["Find $f'(x)$ first (you may need the product or chain rule).", "Differentiate again and simplify."],
      [`$f'(x) = ${d1T}$.`, `$f''(x) = ${d2T}$.`], { f, order: 2 }, { prompt: "f''(x) =" });
  },
};

// tangent / normal line. Point a = rat + pi*pi.
function lineEq(m, a, fa) {
  const bRat = fSub(fa, fMul(m, a.rat)), bPi = fNeg(fMul(m, a.pi));
  const parts = [];
  if (m.n !== 0) parts.push(coefJoin(m, "x"));
  if (bPi.n !== 0) parts.push(coefJoin(bPi, "\\pi"));
  if (bRat.n !== 0 || !parts.length) parts.push(fTex(bRat));
  return { tex: `y = ${tidy(parts.join(" + "))}`, value: `y=(${fStr(m)})*x+(${fStr(bRat)})+(${fStr(bPi)})*pi` };
}
C["c.tangentLine"] = {
  lesson: (p) => (p.normal
    ? "The **normal line** at a point on a curve is perpendicular to the tangent line there.\n\nIf the tangent slope is $m = f'(a)$ (not zero), the normal slope is the negative reciprocal $-\\dfrac{1}{m}$.\n\nThen use point-slope form through $(a, f(a))$: $y - f(a) = -\\dfrac{1}{f'(a)}(x - a)$."
    : "The **tangent line** to $y = f(x)$ at $x = a$ touches the curve there with the same slope as the curve.\n\n1. The point: $(a, f(a))$.\n2. The slope: $m = f'(a)$.\n3. Point-slope form: $y - f(a) = f'(a)(x - a)$, then tidy into $y = mx + b$ if you like.")
    + "\n\nAny correct form of the line's equation is accepted.",
  gen(r, level, p) {
    let fT, f, a, fa, m, aT, dT;
    const A = (rat, pi = F(0)) => ({ rat: frac(rat), pi: frac(pi) });
    for (let tries = 0; tries < 30; tries++) {
      if (level <= 2) {
        const P = level === 1 ? pN([r.int(-9, 9), r.int(-6, 6), r.nz(-3, 3)]) : pN([r.int(-9, 9), r.int(-6, 6), r.int(-3, 3), r.nz(-2, 2)]);
        const x0 = r.int(-3, 3); fT = pTex(P); f = pExpr(P); a = A(x0); fa = pEval(P, x0); m = pEval(pDer(P), x0); dT = pTex(pDer(P)); aT = String(x0);
      } else if (level === 3) {
        const k = r.nz(-6, 6);
        if (r.chance()) { const x0 = r.nz(-4, 4); fT = `\\frac{${k}}{x}`; f = `${k}/x`; a = A(x0); fa = F(k, x0); m = F(-k, x0 * x0); dT = `-\\frac{${k}}{x^{2}}`; aT = String(x0); }
        else { const s = r.int(1, 4); fT = coefJoin(k, "\\sqrt{x}"); f = `${k}*sqrt(x)`; a = A(s * s); fa = F(k * s); m = F(k, 2 * s); dT = `\\frac{${k}}{2\\sqrt{x}}`; aT = String(s * s); }
      } else if (level === 4) {
        const opt = r.int(0, 3), k = r.int(1, 4), c = r.nz(-5, 5);
        if (opt === 0) { fT = coefJoin(c, `e^{${kx(k)}}`); f = `${c}*exp(${k}*x)`; a = A(0); fa = F(c); m = F(c * k); dT = coefJoin(c * k, `e^{${kx(k)}}`); aT = "0"; }
        else if (opt === 1) { fT = coefJoin(c, "\\ln x"); f = `${c}*ln(x)`; a = A(1); fa = F(0); m = F(c); dT = `\\frac{${c}}{x}`; aT = "1"; }
        else if (opt === 2) { fT = coefJoin(c, "\\sin x"); f = `${c}*sin(x)`; const atPi = r.chance(); a = atPi ? A(0, 1) : A(0); fa = F(0); m = F(atPi ? -c : c); dT = coefJoin(c, "\\cos x"); aT = atPi ? "\\pi" : "0"; }
        else { fT = coefJoin(c, "\\cos x"); f = `${c}*cos(x)`; a = A(0, F(1, 2)); fa = F(0); m = F(-c); dT = coefJoin(-c, "\\sin x"); aT = "\\frac{\\pi}{2}"; }
      } else {
        const opt = r.int(0, 3);
        if (opt === 0) { fT = "xe^{x}"; f = "x*exp(x)"; a = A(0); fa = F(0); m = F(1); dT = "e^{x} + xe^{x}"; aT = "0"; }
        else if (opt === 1) { const n = r.int(1, 3); fT = n === 1 ? "x\\ln x" : `x^{${n}}\\ln x`; f = `x^${n}*ln(x)`; a = A(1); fa = F(0); m = F(1); dT = n === 1 ? "\\ln x + 1" : `${n}x${n - 1 === 1 ? "" : `^{${n - 1}}`}\\ln x + x${n - 1 === 1 ? "" : `^{${n - 1}}`}`; aT = "1"; }
        else if (opt === 2) { const c = r.int(1, 4), x0 = r.int(0, 3); fT = `\\frac{x}{x + ${c}}`; f = `x/(x+${c})`; a = A(x0); fa = F(x0, x0 + c); m = F(c, (x0 + c) ** 2); dT = `\\frac{${c}}{(x + ${c})^{2}}`; aT = String(x0); }
        else { const P = pN([r.int(-6, 6), r.int(-6, 6), r.nz(-4, 4)]); const x0 = frac(r.nz(-5, 5), 2); fT = pTex(P); f = pExpr(P); a = A(x0); fa = pEval(P, x0); m = pEval(pDer(P), x0); dT = pTex(pDer(P)); aT = fTex(x0); }
      }
      if (!p.normal || m.n !== 0) break;
    }
    const slope = p.normal ? fDiv(F(-1), m) : m;
    const L = lineEq(slope, a, fa);
    const word = p.normal ? "normal" : "tangent";
    const steps = [`Point: $f(${aT}) = ${fTex(fa)}$, so the line passes through $\\left(${aT}, ${fTex(fa)}\\right)$.`, `$f'(x) = ${dT}$, so $f'(${aT}) = ${fTex(m)}$.`];
    if (p.normal) steps.push(`Normal slope $= -\\frac{1}{${fTex(m)}} = ${fTex(slope)}$.`);
    steps.push(`$y - ${par(fTex(fa))} = ${fTex(slope)}\\left(x - ${par(aT)}\\right)$, i.e. $${L.tex}$.`);
    return prob(`Find the equation of the ${word} line to $f(x) = ${fT}$ at $x = ${aT}$.`, { kind: "eq", value: L.value, vars: ["x", "y"], display: `$${L.tex}$` },
      [`Find the point $\\left(${aT}, f(${aT})\\right)$ and the slope $f'(${aT})$.`, p.normal ? "The normal slope is the negative reciprocal of the tangent slope." : "Use point-slope form $y - y_1 = m(x - x_1)$."],
      steps, { f, a: fVal(a.rat) + fVal(a.pi) * Math.PI, normal: !!p.normal });
  },
};

C["c.rateOfChange"] = {
  lesson: "The derivative is the **instantaneous rate of change**. If $s(t)$ is position, then $v(t) = s'(t)$ is velocity and $a(t) = v'(t) = s''(t)$ is acceleration.\n\nTo find a rate at a particular moment, differentiate first and then substitute that time. An object is momentarily at rest when $v(t) = 0$.\n\nIn economics, the derivative of a cost function $C'(x)$ is the **marginal cost**: approximately the cost of producing one more unit.",
  gen(r, level) {
    if (level === 5) {
      const a = r.pick([0.01, 0.02, 0.05, 0.1]), b = r.int(2, 30), c = r.int(100, 900), x0 = r.pick([50, 100, 150, 200]);
      const v = roundTo(2 * a * x0 + b, 6);
      return prob(`The cost of producing $x$ items is $C(x) = ${fmt(a)}x^{2} + ${b}x + ${c}$ dollars. Find the marginal cost $C'(${x0})$ in dollars per item.`, { kind: "num", value: v },
        ["Marginal cost is the derivative $C'(x)$.", `$C'(x) = ${fmt(2 * a)}x + ${b}$.`], [`$C'(x) = ${fmt(2 * a)}x + ${b}$.`, `$C'(${x0}) = ${fmt(2 * a)}(${x0}) + ${b} = ${fmt(v)}$.`],
        { f: `${a}*x^2+${b}*x+${c}`, v: "x", t0: x0, order: 1 });
    }
    if (level === 4) {
      let p, q; do { p = r.int(1, 6); q = r.int(1, 8); } while (p === q || (p + q) % 2);
      const P = pN([r.int(0, 9), 3 * p * q, (-3 * (p + q)) / 2, 1]);
      return prob(`A particle moves along a line with position $s(t) = ${pTex(P, "t")}$ (metres, $t \\ge 0$ in seconds). At what times is it momentarily at rest? List them separated by commas.`, { kind: "set", items: [intAns(Math.min(p, q)), intAns(Math.max(p, q))], display: `$t = ${Math.min(p, q)}, ${Math.max(p, q)}$` },
        ["At rest means velocity $v(t) = s'(t) = 0$.", "Factor the quadratic $v(t)$."],
        [`$v(t) = ${pTex(pDer(P), "t")} = 3(t - ${p})(t - ${q})$.`, `$v(t) = 0$ at $t = ${Math.min(p, q)}$ and $t = ${Math.max(p, q)}$.`], { f: pExpr(P, "t"), v: "t", kind: "rest" }, { prompt: "t =" });
    }
    const P = level === 1 ? pN([r.int(0, 20), r.int(-9, 9), r.nz(-6, 6)]) : pN([r.int(0, 20), r.int(-9, 9), r.int(-6, 6), r.nz(-3, 3)]);
    const t0 = r.int(1, 5);
    const order = level === 3 ? 2 : 1;
    const d = order === 2 ? pDer(pDer(P)) : pDer(P);
    const v = pEval(d, t0);
    const u = order === 2 ? "m/s²" : "m/s";
    return prob(`A particle's position is $s(t) = ${pTex(P, "t")}$ metres after $t$ seconds. Find its ${order === 2 ? "acceleration" : "velocity"} at $t = ${t0}$.`, fracAns(v, { unit: u }),
      [order === 2 ? "Acceleration is the second derivative $s''(t)$." : "Velocity is the derivative $s'(t)$.", `Differentiate, then substitute $t = ${t0}$.`],
      [`$s'(t) = ${pTex(pDer(P), "t")}$.`, ...(order === 2 ? [`$s''(t) = ${pTex(d, "t")}$.`] : []), `At $t = ${t0}$ the ${order === 2 ? "acceleration" : "velocity"} is $${fTex(v)}$ ${u}.`],
      { f: pExpr(P, "t"), v: "t", t0, order }, { unit: u });
  },
};

const piAns = (q) => { q = frac(q); return exAns(q.d === 1 ? `${q.n}*pi` : `${q.n}*pi/${q.d}`, q.n === 0 ? "0" : `${q.d === 1 ? (q.n === 1 ? "" : q.n === -1 ? "-" : q.n) : fTex(q)}\\pi`); };
const perPiAns = (q) => { q = frac(q); return exAns(`(${fStr(q)})/pi`, `\\frac{${q.n}}{${q.d === 1 ? "" : q.d}\\pi}`); };
C["c.relatedRates"] = {
  lesson: "In a **related rates** problem several quantities change with time and are linked by an equation. Differentiate the equation with respect to $t$ (every variable gets its own $\\frac{d}{dt}$ by the chain rule), then substitute the values at the moment of interest.\n\nRecipe: draw and label; write the equation linking the variables; differentiate implicitly in $t$; substitute the known values **after** differentiating; solve for the unknown rate.\n\nExample: for a circle $A = \\pi r^2$, so $\\frac{dA}{dt} = 2\\pi r\\frac{dr}{dt}$.",
  gen(r, level) {
    if (level === 1) {
      const s = r.int(2, 15), u = r.int(1, 6);
      if (r.chance()) return prob(`The side of a square grows at ${u} cm/s. How fast is its area increasing when the side is ${s} cm?`, intAns(2 * s * u, { unit: "cm²/s" }),
        ["$A = s^2$. Differentiate with respect to $t$.", "$\\frac{dA}{dt} = 2s\\frac{ds}{dt}$."], [`$A = s^2 \\Rightarrow \\frac{dA}{dt} = 2s\\frac{ds}{dt}$.`, `$\\frac{dA}{dt} = 2(${s})(${u}) = ${2 * s * u}$ cm²/s.`], { kind: "square", s, u }, { unit: "cm²/s" });
      return prob(`The edge of a cube grows at ${u} cm/s. How fast is its volume increasing when the edge is ${s} cm?`, intAns(3 * s * s * u, { unit: "cm³/s" }),
        ["$V = s^3$. Differentiate with respect to $t$.", "$\\frac{dV}{dt} = 3s^2\\frac{ds}{dt}$."], [`$V = s^3 \\Rightarrow \\frac{dV}{dt} = 3s^2\\frac{ds}{dt}$.`, `$\\frac{dV}{dt} = 3(${s})^2(${u}) = ${3 * s * s * u}$ cm³/s.`], { kind: "cube", s, u }, { unit: "cm³/s" });
    }
    if (level === 2) {
      const R = r.int(2, 20), u = r.int(1, 5);
      if (r.chance()) return prob(`A ripple spreads in a pond so that its radius grows at ${u} m/s. How fast is the enclosed area growing when the radius is ${R} m? Give an exact answer.`, piAns(F(2 * R * u)),
        ["$A = \\pi r^2$.", "$\\frac{dA}{dt} = 2\\pi r\\frac{dr}{dt}$."], [`$\\frac{dA}{dt} = 2\\pi r\\frac{dr}{dt} = 2\\pi(${R})(${u}) = ${2 * R * u}\\pi$ m²/s.`], { kind: "circleA", R, u }, { unit: "m²/s" });
      const q = r.int(2, 30);
      return prob(`Oil spreads in a circle whose area grows at ${q}$\\pi$ m²/min. How fast is the radius growing when the radius is ${R} m?`, fracAns(F(q, 2 * R), { unit: "m/min" }),
        ["$A = \\pi r^2$, so $\\frac{dA}{dt} = 2\\pi r\\frac{dr}{dt}$.", "Substitute and solve for $\\frac{dr}{dt}$."], [`$${q}\\pi = 2\\pi(${R})\\frac{dr}{dt}$.`, `$\\frac{dr}{dt} = \\frac{${q}}{${2 * R}} = ${fTex(F(q, 2 * R))}$ m/min.`], { kind: "circleR", R, q }, { unit: "m/min" });
    }
    if (level === 3) {
      const R = r.int(1, 10), q = r.int(2, 100);
      if (r.chance()) return prob(`Air is pumped into a spherical balloon at ${q} cm³/s. How fast is the radius increasing when the radius is ${R} cm? Give an exact answer.`, perPiAns(F(q, 4 * R * R)),
        ["$V = \\frac{4}{3}\\pi r^3$, so $\\frac{dV}{dt} = 4\\pi r^2\\frac{dr}{dt}$.", "Solve for $\\frac{dr}{dt}$."], [`$${q} = 4\\pi(${R})^2\\frac{dr}{dt}$.`, `$\\frac{dr}{dt} = \\frac{${q}}{${4 * R * R}\\pi} = ${perPiAns(F(q, 4 * R * R)).display.slice(1, -1)}$ cm/s.`], { kind: "sphereR", R, q }, { unit: "cm/s" });
      const u = r.int(1, 4);
      return prob(`The radius of a sphere grows at ${u} cm/s. How fast is the volume increasing when the radius is ${R} cm? Give an exact answer.`, piAns(F(4 * R * R * u)),
        ["$V = \\frac{4}{3}\\pi r^3$.", "$\\frac{dV}{dt} = 4\\pi r^2\\frac{dr}{dt}$."], [`$\\frac{dV}{dt} = 4\\pi(${R})^2(${u}) = ${4 * R * R * u}\\pi$ cm³/s.`], { kind: "sphereV", R, u }, { unit: "cm³/s" });
    }
    if (level === 4) {
      const [p0, q0, L] = r.pick(TRIPLES.slice(0, 4)); const k = r.int(1, 2);
      const [x, y] = r.chance() ? [p0 * k, q0 * k] : [q0 * k, p0 * k];
      const u = r.int(1, 5);
      const ans = F(x * u, y);
      return prob(`A ${L * k} ft ladder leans against a wall. Its foot slides away from the wall at ${u} ft/s. How fast is the top sliding down the wall when the foot is ${x} ft from the wall?`, fracAns(ans, { unit: "ft/s" }),
        ["$x^2 + y^2 = L^2$, where $x$ is the foot's distance and $y$ the top's height.", "Differentiate: $2x\\frac{dx}{dt} + 2y\\frac{dy}{dt} = 0$. Find $y$ first."],
        [`When $x = ${x}$: $y = \\sqrt{${L * k}^2 - ${x}^2} = ${y}$.`, `$2x\\frac{dx}{dt} + 2y\\frac{dy}{dt} = 0 \\Rightarrow \\frac{dy}{dt} = -\\frac{x}{y}\\frac{dx}{dt} = -\\frac{${x}}{${y}}(${u}) = ${fTex(fNeg(ans))}$.`, `The top slides down at $${fTex(ans)}$ ft/s.`],
        { kind: "ladder", L: L * k, x, u }, { unit: "ft/s" });
    }
    const [R, H] = r.pick([[2, 4], [3, 6], [1, 2], [3, 9], [2, 6], [4, 8], [5, 10]]), h = r.int(2, 8), q = r.int(1, 12);
    const ans = F(q * H * H, R * R * h * h);
    return prob(`Water flows at ${q} m³/min into a tank shaped like an upside-down cone with top radius ${R} m and height ${H} m. How fast is the water level rising when the water is ${h} m deep? Give an exact answer.`, perPiAns(ans),
      [`By similar triangles the water's radius is $r = \\frac{${R}}{${H}}h$, so $V = \\frac{1}{3}\\pi\\left(\\frac{${R}}{${H}}h\\right)^2 h$.`, "Differentiate in $t$, then substitute the depth and solve for $\\frac{dh}{dt}$."],
      [`$V = \\frac{\\pi}{3}\\cdot${fTex(F(R * R, H * H))}h^3$, so $\\frac{dV}{dt} = \\pi\\cdot${fTex(F(R * R, H * H))}h^2\\frac{dh}{dt}$.`, `$${q} = \\pi\\cdot${fTex(F(R * R, H * H))}\\cdot ${h * h}\\cdot\\frac{dh}{dt}$.`, `$\\frac{dh}{dt} = ${perPiAns(ans).display.slice(1, -1)}$ m/min.`],
      { kind: "cone", R, H, h, q }, { unit: "m/min" });
  },
};

C["c.optimization"] = {
  lesson: "To **optimise** a quantity: write it as a function of one variable (use any constraint to eliminate the others), find where its derivative is zero, and check that this gives the maximum or minimum you want (with the second derivative or by checking the endpoints of the allowed interval).\n\nClassic results worth knowing: a rectangle with fixed perimeter has the greatest area when it is a square; two numbers with a fixed sum have the greatest product when they are equal.\n\nAlways answer the question that was asked: the variable, the dimensions, or the optimal value.",
  gen(r, level) {
    if (level === 1) {
      const S = 2 * r.int(5, 60);
      return prob(`Two positive numbers add up to ${S}. What is the largest possible value of their product?`, intAns((S / 2) ** 2),
        [`Let the numbers be $x$ and ${S} - x$; maximise $P(x) = x(${S} - x)$.`.replace("and ", "and $"), "Set $P'(x) = 0$."],
        [`$P(x) = ${S}x - x^2$, $P'(x) = ${S} - 2x = 0 \\Rightarrow x = ${S / 2}$.`, `$P''(x) = -2 < 0$, so this is a maximum: $P = ${S / 2}\\cdot ${S / 2} = ${(S / 2) ** 2}$.`], { kind: "sumProduct", S });
    }
    if (level === 2) {
      const P = 4 * r.int(5, 50);
      return prob(`A rectangle has perimeter ${P} m. What is the largest area it can have, in m²?`, intAns((P / 4) ** 2, { unit: "m²" }),
        ["Let the width be $x$; then the length is $\\frac{P}{2} - x$.", "Maximise $A(x) = x\\left(\\frac{P}{2} - x\\right)$."],
        [`$A(x) = x(${P / 2} - x)$, $A'(x) = ${P / 2} - 2x = 0 \\Rightarrow x = ${P / 4}$.`, `The best rectangle is a ${P / 4} m square with area $${(P / 4) ** 2}$ m².`], { kind: "rectangle", P }, { unit: "m²" });
    }
    if (level === 3) {
      const P = 4 * r.int(10, 100);
      return prob(`A farmer has ${P} m of fencing to enclose a rectangular field along a straight river. No fence is needed along the river. What is the largest area she can enclose, in m²?`, intAns((P * P) / 8, { unit: "m²" }),
        ["Let $x$ be each side perpendicular to the river; the side parallel to it is $" + P + " - 2x$.", "Maximise $A(x) = x(" + P + " - 2x)$."],
        [`$A(x) = ${P}x - 2x^2$, $A'(x) = ${P} - 4x = 0 \\Rightarrow x = ${P / 4}$.`, `The parallel side is $${P / 2}$ m, so the area is $${P / 4}\\cdot ${P / 2} = ${(P * P) / 8}$ m².`], { kind: "river", P }, { unit: "m²" });
    }
    if (level === 4) {
      const m = r.int(1, 6), L = 6 * m;
      const ask = r.chance() ? "cut" : "vol";
      return prob(`Equal squares are cut from the corners of a ${L} cm by ${L} cm sheet of card, and the sides are folded up to make an open box. ${ask === "cut" ? "What side length of square, in cm, gives the largest volume?" : "What is the largest possible volume, in cm³?"}`, intAns(ask === "cut" ? m : 16 * m ** 3, { unit: ask === "cut" ? "cm" : "cm³" }),
        [`If the squares have side $x$, the box is $x$ tall with a base $${L} - 2x$ on each side.`, `Maximise $V(x) = x(${L} - 2x)^2$ for $0 < x < ${L / 2}$.`],
        [`$V'(x) = (${L} - 2x)^2 - 4x(${L} - 2x) = (${L} - 2x)(${L} - 6x)$.`, `In $0 < x < ${L / 2}$ the only zero is $x = ${m}$; $V$ is $0$ at both ends, so this is the maximum.`, ask === "cut" ? `Cut squares of side $${m}$ cm.` : `$V(${m}) = ${m}\\cdot ${4 * m}^2 = ${16 * m ** 3}$ cm³.`],
        { kind: "box", L, ask }, { unit: ask === "cut" ? "cm" : "cm³" });
    }
    const k = r.int(2, 30), A = 2 * k * k;
    return prob(`A rectangular pen of area ${A} m² is built against a long wall, so fencing is needed on only three sides. What is the least amount of fencing needed, in m?`, intAns(4 * k, { unit: "m" }),
      ["Let $x$ be each side perpendicular to the wall, so the parallel side is $\\frac{" + A + "}{x}$.", "Minimise $L(x) = 2x + \\frac{" + A + "}{x}$."],
      [`$L'(x) = 2 - \\frac{${A}}{x^2} = 0 \\Rightarrow x^2 = ${k * k} \\Rightarrow x = ${k}$.`, `$L''(x) = \\frac{${2 * A}}{x^3} > 0$, so it is a minimum: $L = 2(${k}) + \\frac{${A}}{${k}} = ${4 * k}$ m.`], { kind: "wallPen", A }, { unit: "m" });
  },
};

// cubic with f'(x) = k (x - p)(x - q), k a multiple of 6 -> integer coefficients
function cubicCrit(r, sign = 1) {
  let p, q; do { p = r.int(-5, 5); q = r.int(-5, 5); } while (p >= q);
  const k = 6 * sign;
  const P = pN([r.int(-9, 9), k * p * q, (-k * (p + q)) / 2, k / 3]);
  return { P, p, q, k };
}
function quarticCrit(r) {
  let p, q; do { p = r.nz(-4, 4); q = r.nz(-4, 4); } while (p >= q);
  const P = pN([r.int(-9, 9), 0, 6 * p * q, -4 * (p + q), 3]); // f' = 12 x (x - p)(x - q)
  return { P, crit: [0, p, q].sort((a, b) => a - b), p, q };
}
C["c.criticalPoints"] = {
  lesson: "A **critical point** of $f$ is an $x$ in the domain where $f'(x) = 0$ or $f'(x)$ does not exist. Local maxima and minima can only happen at critical points (or endpoints).\n\nTo find them: differentiate, set $f'(x) = 0$, and solve. For polynomials, factor $f'(x)$: for example $f'(x) = 6x^2 - 18x + 12 = 6(x - 1)(x - 2)$ gives $x = 1$ and $x = 2$.\n\nAlso check for points where $f'$ is not defined but $f$ is defined; for $f(x) = x + \\frac{4}{x}$ the point $x = 0$ is not in the domain, so it is not a critical point.",
  gen(r, level) {
    let fT, f, crit, steps;
    if (level === 1) { const h = r.int(-6, 6), a = r.nz(-4, 4), c = r.int(-9, 9); const P = pN([c, -2 * a * h, a]); fT = pTex(P); f = pExpr(P); crit = [h]; steps = [`$f'(x) = ${pTex(pDer(P))}$.`, `$f'(x) = 0 \\Rightarrow x = ${h}$.`]; }
    else if (level <= 3) { const { P, p, q, k } = cubicCrit(r, level === 3 ? r.sign() : 1); fT = pTex(P); f = pExpr(P); crit = [p, q]; steps = [`$f'(x) = ${pTex(pDer(P))} = ${k}(${linTex(1, -p)})(${linTex(1, -q)})$.`, `So $x = ${p}$ or $x = ${q}$.`]; }
    else if (level === 4) { const Q = quarticCrit(r); fT = pTex(Q.P); f = pExpr(Q.P); crit = Q.crit; steps = [`$f'(x) = ${pTex(pDer(Q.P))} = 12x(${linTex(1, -Q.p)})(${linTex(1, -Q.q)})$.`, `So $x = ${crit.join(", ")}$.`]; }
    else if (r.chance()) { const k = r.int(1, 6); fT = `x + \\frac{${k * k}}{x}`; f = `x+${k * k}/x`; crit = [-k, k]; steps = [`$f'(x) = 1 - \\frac{${k * k}}{x^2}$, which is not defined at $x = 0$, but $0$ is not in the domain.`, `$1 - \\frac{${k * k}}{x^2} = 0 \\Rightarrow x^2 = ${k * k} \\Rightarrow x = \\pm ${k}$.`]; }
    else { const k = r.int(1, 5); fT = `x^{2} - ${2 * k * k}\\ln x`; f = `x^2-${2 * k * k}*ln(x)`; crit = [k]; steps = [`The domain is $x > 0$. $f'(x) = 2x - \\frac{${2 * k * k}}{x}$.`, `$2x = \\frac{${2 * k * k}}{x} \\Rightarrow x^2 = ${k * k}$; only $x = ${k}$ is in the domain.`]; }
    steps.push(`Critical point${crit.length > 1 ? "s" : ""}: $x = ${crit.join(", ")}$.`);
    return prob(`Find all critical points of $f(x) = ${fT}$. List the $x$-values separated by commas.`, { kind: "set", items: crit.map(intAns), display: `$x = ${crit.join(", ")}$` },
      ["Differentiate and set $f'(x) = 0$.", "Factor $f'(x)$ (and remember the domain)."], steps, { f }, { prompt: "x =" });
  },
};

const ivT = (lo, hi) => `(${lo == null ? "-\\infty" : lo}, ${hi == null ? "\\infty" : hi})`;
const ivsT = (ivs) => `$${ivs.map(([lo, hi]) => ivT(lo, hi)).join(" \\cup ")}$`;
C["c.monotonic"] = {
  lesson: "$f$ is **increasing** where $f'(x) > 0$ and **decreasing** where $f'(x) < 0$.\n\nFind the critical points, which split the number line into intervals. Pick a test value in each interval and check the sign of $f'$ there (or use the factored form of $f'$).\n\nExample: $f'(x) = 3(x - 1)(x - 4)$ is positive for $x < 1$, negative between $1$ and $4$, positive for $x > 4$. So $f$ increases on $(-\\infty, 1) \\cup (4, \\infty)$ and decreases on $(1, 4)$.",
  gen(r, level) {
    const ask = level === 2 ? "increasing" : level === 3 ? "decreasing" : r.pick(["increasing", "decreasing"]);
    let f, fT, cps, signs, dfT;
    if (level === 1) { const h = r.int(-6, 6), a = r.nz(-3, 3); const P = pN([r.int(-9, 9), -2 * a * h, a]); f = pExpr(P); fT = pTex(P); cps = [h]; signs = a > 0 ? [-1, 1] : [1, -1]; dfT = `${pTex(pDer(P))}`; }
    else if (level <= 4) { const { P, p, q, k } = cubicCrit(r, level === 4 ? -1 : 1); f = pExpr(P); fT = pTex(P); cps = [p, q]; signs = k > 0 ? [1, -1, 1] : [-1, 1, -1]; dfT = `${k}(${linTex(1, -p)})(${linTex(1, -q)})`; }
    else { const Q = quarticCrit(r); f = pExpr(Q.P); fT = pTex(Q.P); cps = Q.crit; signs = [-1, 1, -1, 1]; dfT = `12x(${linTex(1, -Q.p)})(${linTex(1, -Q.q)})`; }
    const bounds = [null, ...cps, null];
    const parts = signs.map((s, i) => [bounds[i], bounds[i + 1], s]);
    const want = ask === "increasing" ? 1 : -1;
    const correct = parts.filter((p) => p[2] === want).map((p) => [p[0], p[1]]);
    const opposite = parts.filter((p) => p[2] !== want).map((p) => [p[0], p[1]]);
    const cands = [correct, opposite];
    if (cps.length >= 2) { cands.push([[null, cps[1]]], [[cps[0], null]]); }
    else { cands.push([[null, null]]); }
    if (cps.length === 3) cands.push([[cps[0], cps[2]]]);
    const items = cands.map((ivs, i) => ({ key: i === 0 ? "ok" : `w${i}`, t: ivsT(ivs), ivs }));
    const m = mc(r, items, "ok");
    const opts = m.keys.map((k) => items.find((it) => it.key === k).ivs);
    return prob(`On which interval(s) is $f(x) = ${fT}$ ${ask}? Choose the option that gives **all** of them.`, m.a,
      ["Find $f'(x)$ and its zeros.", `Check the sign of $f'$ on each interval; ${ask} means $f' ${want > 0 ? ">" : "<"} 0$.`],
      [`$f'(x) = ${dfT}$, which is zero at $x = ${cps.join(", ")}$.`, `Sign of $f'$ on the intervals: ${parts.map((p) => `$${ivT(p[0], p[1])}$: ${p[2] > 0 ? "+" : "−"}`).join(", ")}.`, `So $f$ is ${ask} on ${ivsT(correct)}.`],
      { f, ask, options: opts }, { choices: m.choices });
  },
};

C["c.extrema"] = {
  lesson: "At a critical point $c$ (where $f'(c) = 0$):\n\n- **First derivative test:** if $f'$ changes from $+$ to $-$ at $c$ it is a local maximum; from $-$ to $+$, a local minimum; no change, neither.\n- **Second derivative test:** $f''(c) < 0$ means local maximum, $f''(c) > 0$ means local minimum (if $f''(c) = 0$ the test says nothing).\n\nThe local maximum **value** is $f(c)$, the height of the graph there, not $c$ itself.",
  gen(r, level) {
    let P, cps, kind, ask;
    if (level <= 4) {
      const c = cubicCrit(r, level === 4 ? -1 : 1); P = c.P; cps = [c.p, c.q];
      // k>0: max at p (smaller), min at q
      kind = level === 1 ? "max" : level === 2 ? "min" : r.pick(["max", "min"]);
      ask = level <= 2 ? "x" : "value";
      const xAt = c.k > 0 ? (kind === "max" ? c.p : c.q) : kind === "max" ? c.q : c.p;
      const val = ask === "x" ? F(xAt) : pEval(P, xAt);
      const d2 = pDer(pDer(P));
      return prob(`Find the ${ask === "x" ? "$x$-coordinate of the" : ""} local ${kind === "max" ? "maximum" : "minimum"}${ask === "value" ? " value" : ""} of $f(x) = ${pTex(P)}$.`, fracAns(val),
        ["Find the critical points from $f'(x) = 0$.", "Use the sign of $f''$ (or of $f'$ around each point) to tell the maximum from the minimum."],
        [`$f'(x) = ${pTex(pDer(P))} = ${c.k}(${linTex(1, -c.p)})(${linTex(1, -c.q)})$: critical points $x = ${c.p}, ${c.q}$.`, `$f''(x) = ${pTex(d2)}$: $f''(${c.p}) = ${fTex(pEval(d2, c.p))}$, $f''(${c.q}) = ${fTex(pEval(d2, c.q))}$.`, `The local ${kind === "max" ? "maximum" : "minimum"} is at $x = ${xAt}$${ask === "value" ? `, with value $f(${xAt}) = ${fTex(val)}$` : ""}.`],
        { f: pExpr(P), kind, ask });
    }
    const Q = quarticCrit(r); P = Q.P;
    const xm = Q.crit[1]; // middle critical point is the local max (leading coeff > 0)
    const val = pEval(P, xm);
    return prob(`$f(x) = ${pTex(P)}$ has exactly one local maximum. Find the local maximum value.`, fracAns(val),
      ["Factor $f'(x)$ to get three critical points.", "With a positive leading coefficient the middle one is the local maximum."],
      [`$f'(x) = 12x(${linTex(1, -Q.p)})(${linTex(1, -Q.q)})$: critical points $${Q.crit.join(", ")}$.`, `$f'$ goes $-, +, -, +$, so $x = ${xm}$ is the local maximum.`, `$f(${xm}) = ${fTex(val)}$.`],
      { f: pExpr(P), kind: "max", ask: "value" });
  },
};

C["c.concavity"] = {
  lesson: "$f$ is **concave up** (shaped like a cup) where $f''(x) > 0$ and **concave down** where $f''(x) < 0$.\n\nAn **inflection point** is where the concavity changes. Find candidates by solving $f''(x) = 0$ (or where $f''$ is not defined), then check that $f''$ really changes sign there.\n\nFor a cubic $ax^3 + bx^2 + cx + d$ there is always exactly one inflection point, at $x = -\\frac{b}{3a}$. To give the point itself, also compute $f$ there.",
  gen(r, level) {
    let f, fT, xs, steps, P;
    if (level <= 2 || level === 4) {
      const a = r.nz(-3, 3), b = level === 1 ? 3 * a * r.int(-3, 3) : r.int(-9, 9);
      P = pN([r.int(-9, 9), r.int(-9, 9), b, a]); f = pExpr(P); fT = pTex(P);
      const x0 = F(-b, 3 * a); xs = [x0];
      steps = [`$f''(x) = ${pTex(pDer(pDer(P)))}$.`, `$f''(x) = 0$ at $x = ${fTex(x0)}$, and $f''$ is linear so it changes sign there.`];
      if (level === 4) {
        const y0 = pEval(P, x0);
        steps.push(`$f\\left(${fTex(x0)}\\right) = ${fTex(y0)}$, so the inflection point is $\\left(${fTex(x0)}, ${fTex(y0)}\\right)$.`);
        return prob(`Find the inflection point of $f(x) = ${fT}$. Give it as $(x, y)$.`, { kind: "tuple", items: [fracAns(x0), fracAns(y0)], display: `$\\left(${fTex(x0)}, ${fTex(y0)}\\right)$` },
          ["Find where $f''(x) = 0$.", "Then substitute that $x$ into $f$ (not $f''$) for the $y$-coordinate."], steps, { f, kind: "point" }, { keypad: "point" });
      }
    } else if (level === 3) {
      let p, q; do { p = r.int(-4, 4); q = r.int(-4, 4); } while (p >= q);
      P = pN([r.int(-9, 9), r.int(-9, 9), 6 * p * q, -2 * (p + q), 1]); f = pExpr(P); fT = pTex(P); xs = [F(p), F(q)];
      steps = [`$f''(x) = ${pTex(pDer(pDer(P)))} = 12(${linTex(1, -p)})(${linTex(1, -q)})$.`, `It changes sign at $x = ${p}$ and $x = ${q}$.`];
    } else if (r.chance()) {
      const k = r.int(1, 4); f = `x*exp(${k}*x)`; fT = `xe^{${kx(k)}}`; xs = [F(-2, k)];
      steps = [`$f'(x) = e^{${kx(k)}}(1 + ${kx(k)})$, $f''(x) = e^{${kx(k)}}(${2 * k} + ${k * k === 1 ? "" : k * k}x)$.`, `$e^{${kx(k)}} > 0$, so $f''$ changes sign only where $${2 * k} + ${k * k === 1 ? "" : k * k}x = 0$: $x = ${fTex(xs[0])}$.`];
    } else {
      const k = r.int(1, 5); f = `ln(x^2+${k * k})`; fT = `\\ln(x^{2} + ${k * k})`; xs = [F(-k), F(k)];
      steps = [`$f'(x) = \\frac{2x}{x^2 + ${k * k}}$, $f''(x) = \\frac{2(${k * k} - x^2)}{(x^2 + ${k * k})^2}$.`, `$f''$ changes sign at $x = \\pm ${k}$.`];
    }
    steps.push(`Inflection point${xs.length > 1 ? "s" : ""} at $x = ${xs.map(fTex).join(", ")}$.`);
    return prob(`Find the $x$-coordinate${xs.length > 1 || level === 3 || level === 5 ? "s" : ""} of all inflection points of $f(x) = ${fT}$.${xs.length > 1 || level >= 3 ? " Separate them with commas." : ""}`, { kind: "set", items: xs.map((x) => fracAns(x)), display: `$x = ${xs.map(fTex).join(", ")}$` },
      ["Find $f''(x)$.", "Solve $f''(x) = 0$ and check that the sign of $f''$ changes."], steps, { f, kind: "x" }, { prompt: "x =" });
  },
};

C["c.mvt"] = {
  lesson: "**Mean Value Theorem:** if $f$ is continuous on $[a, b]$ and differentiable on $(a, b)$, there is at least one $c$ in $(a, b)$ with\n$f'(c) = \\dfrac{f(b) - f(a)}{b - a}$.\n\nIn words: somewhere the instantaneous slope equals the average slope over the interval.\n\nTo find $c$: compute the average slope, set $f'(c)$ equal to it, solve, and keep only solutions strictly between $a$ and $b$.",
  gen(r, level) {
    let f, fT, a, b, c, steps, cE, cT;
    if (level <= 2) {
      const A = r.nz(-4, 4), B = r.int(-9, 9), Cc = r.int(-9, 9);
      a = r.int(level === 1 ? 0 : -6, 4); b = a + r.int(1, level === 1 ? 4 : 7);
      const P = pN([Cc, B, A]); f = pExpr(P); fT = pTex(P);
      const slope = fDiv(fSub(pEval(P, b), pEval(P, a)), F(b - a));
      c = F(a + b, 2);
      steps = [`Average slope: $\\frac{f(${b}) - f(${a})}{${b} - ${par(String(a))}} = ${fTex(slope)}$.`, `$f'(c) = ${2 * A}c ${B < 0 ? "-" : "+"} ${Math.abs(B)} = ${fTex(slope)} \\Rightarrow c = ${fTex(c)}$.`];
      return prob(`Find the value $c$ guaranteed by the Mean Value Theorem for $f(x) = ${fT}$ on $[${a}, ${b}]$.`, fracAns(c), ["Compute $\\frac{f(b) - f(a)}{b - a}$.", "Set $f'(c)$ equal to it and solve."], steps, { f, a, b }, { prompt: "c =" });
    }
    if (level === 3) {
      const bb = r.int(1, 6), k = r.int(0, 5);
      a = 0; b = bb; f = `x^3+${k}*x`; fT = k ? `x^{3} + ${k}x` : "x^{3}";
      // (b^3 + k b)/b = b^2 + k = 3c^2 + k -> c = b/sqrt(3)
      c = null; cE = surdE(F(bb, 3), 3); cT = surdT(F(bb, 3), 3);
      steps = [`Average slope: $\\frac{f(${bb}) - f(0)}{${bb}} = ${bb * bb + k}$.`, `$f'(c) = 3c^2${k ? ` + ${k}` : ""} = ${bb * bb + k} \\Rightarrow c^2 = ${fTex(F(bb * bb, 3))}$.`, `Only the positive root lies in $(0, ${bb})$: $c = ${cT}$.`];
    } else if (level === 4) {
      const [p, q] = r.pick([[1, 4], [1, 9], [2, 8], [4, 9], [3, 12], [2, 18], [1, 16], [4, 25]]); const k = r.int(1, 6);
      a = p; b = q; f = `${k}/x`; fT = `\\frac{${k}}{x}`; const cc = Math.round(Math.sqrt(p * q)); cE = String(cc); cT = String(cc);
      steps = [`Average slope: $\\frac{\\frac{${k}}{${q}} - \\frac{${k}}{${p}}}{${q} - ${p}} = ${fTex(F(-k, p * q))}$.`, `$f'(c) = -\\frac{${k}}{c^2} = ${fTex(F(-k, p * q))} \\Rightarrow c^2 = ${p * q}$, so $c = ${cc}$.`];
    } else {
      const s = r.int(0, 4), t = s + r.int(1, 4); a = s * s; b = t * t; f = "sqrt(x)"; fT = "\\sqrt{x}";
      const cq = F((s + t) * (s + t), 4); cE = fStr(cq); cT = fTex(cq);
      steps = [`Average slope: $\\frac{${t} - ${s}}{${b} - ${a}} = \\frac{1}{${s + t}}$.`, `$f'(c) = \\frac{1}{2\\sqrt{c}} = \\frac{1}{${s + t}} \\Rightarrow \\sqrt{c} = ${fTex(F(s + t, 2))}$, so $c = ${cT}$.`];
    }
    return prob(`Find the value $c$ guaranteed by the Mean Value Theorem for $f(x) = ${fT}$ on $[${a}, ${b}]$. Give an exact answer.`, exAns(cE, cT),
      ["Compute the average slope $\\frac{f(b) - f(a)}{b - a}$.", "Solve $f'(c) = $ that slope and keep the solution inside $(a, b)$."], steps, { f, a, b }, { prompt: "c =" });
  },
};

C["c.lhopital"] = {
  lesson: "**L'Hôpital's rule:** if $\\displaystyle\\lim\\frac{f(x)}{g(x)}$ has the form $\\frac{0}{0}$ or $\\frac{\\infty}{\\infty}$, then it equals $\\displaystyle\\lim\\frac{f'(x)}{g'(x)}$ (when that limit exists).\n\nDifferentiate the top and bottom **separately**; this is not the quotient rule. If the result is still $\\frac{0}{0}$, apply the rule again.\n\nAlways check the form first: using the rule on a limit that is not indeterminate gives wrong answers.",
  gen(r, level) {
    const a = r.int(2, 6), b = r.int(1, 5);
    let fT, f, L, at = "0", steps, inf = false;
    const opt = r.int(0, 1);
    if (level === 1) {
      if (opt) { fT = rat(`e^{${a}x} - 1`, `${b}x`); f = `(exp(${a}*x)-1)/(${b}*x)`; L = F(a, b); steps = [`Form $\\frac{0}{0}$. Differentiate: $\\frac{${a}e^{${a}x}}{${b}}$.`, `At $x = 0$: $\\frac{${a}}{${b}}$.`]; }
      else { fT = rat(`\\sin(${a}x)`, `${b}x`); f = `sin(${a}*x)/(${b}*x)`; L = F(a, b); steps = [`Form $\\frac{0}{0}$. Differentiate: $\\frac{${a}\\cos(${a}x)}{${b}}$.`, `At $x = 0$: $\\frac{${a}}{${b}}$.`]; }
    } else if (level === 2) {
      if (opt) { fT = rat(`\\ln(1 + ${a}x)`, `${b}x`); f = `ln(1+${a}*x)/(${b}*x)`; L = F(a, b); steps = [`Form $\\frac{0}{0}$. Differentiate: $\\frac{\\frac{${a}}{1 + ${a}x}}{${b}}$.`, `At $x = 0$: $\\frac{${a}}{${b}}$.`]; }
      else { const n = r.int(3, 9); at = "1"; fT = rat(`x^{${n}} - 1`, "x - 1"); f = `(x^${n}-1)/(x-1)`; L = F(n); steps = [`Form $\\frac{0}{0}$ at $x = 1$. Differentiate: $\\frac{${n}x^{${n - 1}}}{1}$.`, `At $x = 1$: $${n}$.`]; }
    } else if (level === 3) {
      if (opt) { const c = r.int(1, 6); let d = r.int(1, 6); if (d === c) d++; fT = rat(`e^{${c}x} - e^{${d}x}`, "x"); f = `(exp(${c}*x)-exp(${d}*x))/x`; L = F(c - d); steps = [`Form $\\frac{0}{0}$. Differentiate: $${c}e^{${c}x} - ${d}e^{${d}x}$.`, `At $x = 0$: $${c} - ${d} = ${c - d}$.`]; }
      else { at = "1"; const k = r.int(1, 5); fT = rat(`${k === 1 ? "" : k}\\ln x`, "x - 1"); f = `${k}*ln(x)/(x-1)`; L = F(k); steps = [`Form $\\frac{0}{0}$ at $x = 1$. Differentiate: $\\frac{${k}/x}{1}$.`, `At $x = 1$: $${k}$.`]; }
    } else if (level === 4) {
      const o = r.int(0, 2);
      if (o === 0) { fT = rat(`1 - \\cos(${a}x)`, "x^{2}"); f = `(1-cos(${a}*x))/x^2`; L = F(a * a, 2); steps = [`$\\frac{0}{0}$: differentiate to get $\\frac{${a}\\sin(${a}x)}{2x}$, still $\\frac{0}{0}$.`, `Again: $\\frac{${a * a}\\cos(${a}x)}{2} \\to ${fTex(L)}$.`]; }
      else if (o === 1) { fT = rat("e^{x} - 1 - x", "x^{2}"); f = "(exp(x)-1-x)/x^2"; L = F(1, 2); steps = ["$\\frac{0}{0}$: differentiate to get $\\frac{e^{x} - 1}{2x}$, still $\\frac{0}{0}$.", "Again: $\\frac{e^{x}}{2} \\to \\frac{1}{2}$."]; }
      else { fT = rat("x - \\sin x", "x^{3}"); f = "(x-sin(x))/x^3"; L = F(1, 6); steps = ["$\\frac{0}{0}$ three times in a row: $\\frac{1 - \\cos x}{3x^2}$, then $\\frac{\\sin x}{6x}$, then $\\frac{\\cos x}{6}$.", "So the limit is $\\frac{1}{6}$."]; }
    } else {
      inf = true; at = "\\infty";
      const o = r.int(0, 2), c = r.int(2, 9);
      if (o === 0) { fT = rat(`${a}x + \\ln x`, `${b}x + ${c}`); f = `(${a}*x+ln(x))/(${b}*x+${c})`; L = F(a, b); steps = [`Form $\\frac{\\infty}{\\infty}$. Differentiate: $\\frac{${a} + \\frac{1}{x}}{${b}}$.`, `As $x \\to \\infty$, $\\frac{1}{x} \\to 0$: the limit is $${fTex(L)}$.`]; }
      else if (o === 1) { fT = rat(`e^{x} + ${c}x`, `${b}e^{x}`); f = `(exp(x)+${c}*x)/(${b}*exp(x))`; L = F(1, b); steps = [`Form $\\frac{\\infty}{\\infty}$. Differentiate: $\\frac{e^{x} + ${c}}{${b}e^{x}}$, still $\\frac{\\infty}{\\infty}$.`, `Again: $\\frac{e^{x}}{${b}e^{x}} = \\frac{1}{${b}}$.`]; }
      else { fT = rat(`\\ln(1 + e^{${a}x})`, "x"); f = `ln(1+exp(${a}*x))/x`; L = F(a); steps = [`Form $\\frac{\\infty}{\\infty}$. Differentiate: $\\frac{${a}e^{${a}x}}{1 + e^{${a}x}}$.`, `Divide top and bottom by $e^{${a}x}$: $\\frac{${a}}{e^{-${a}x} + 1} \\to ${a}$.`]; }
    }
    return prob(`Use L'Hôpital's rule to find $\\displaystyle\\lim_{x \\to ${at}} ${fT}$.`, fracAns(L),
      ["Check the form: is it $\\frac{0}{0}$ or $\\frac{\\infty}{\\infty}$?", "Differentiate the numerator and denominator separately; repeat if still indeterminate."],
      [...steps, `The limit is $${fTex(L)}$.`], { f, a: inf ? null : Number(at), inf });
  },
};

/* ---------------------------------------------------------- integrals */
const OMIT = " Omit $+ C$.";
const antiAns = (e, t) => fxAns(e, t, ["x"], { upToConstant: true });
function antiProblem(fT, fE, aE, aT, hints, steps, data = {}) {
  return prob(`Find $\\displaystyle\\int ${fT}\\,dx$.${OMIT}`, antiAns(aE, aT), hints, [...steps, `$\\displaystyle\\int ${fT}\\,dx = ${aT} + C$.`], { f: fE, ...data });
}
const powTex = (n) => (n.n === 1 && n.d === 1 ? "x" : `x^{${fTex(n)}}`);

C["c.antiderivPower"] = {
  lesson: "An **antiderivative** of $f$ is a function $F$ with $F' = f$. The indefinite integral $\\int f(x)\\,dx = F(x) + C$ lists all of them; they differ only by a constant.\n\n**Power rule for integrals:** $\\displaystyle\\int x^n\\,dx = \\frac{x^{n+1}}{n+1} + C$ for $n \\ne -1$: raise the power by one and divide by the new power. The exception is $\\displaystyle\\int \\frac{1}{x}\\,dx = \\ln|x| + C$.\n\nRewrite roots and fractions as powers first ($\\sqrt{x} = x^{1/2}$, $\\frac{1}{x^3} = x^{-3}$), and integrate term by term. You can check any answer by differentiating it.",
  gen(r, level) {
    const terms = [];
    if (level === 1) terms.push({ a: F(r.nz(-9, 9)), n: F(r.int(0, 6)) });
    else if (level === 2) r.sample([0, 1, 2, 3, 4], r.int(2, 3)).sort((x, y) => y - x).forEach((n) => terms.push({ a: F(r.nz(-9, 9)), n: F(n) }));
    else if (level === 3) { terms.push({ a: F(r.nz(-9, 9)), n: F(-r.int(2, 4)), style: "frac" }); terms.push({ a: F(r.nz(-6, 6)), n: F(r.int(0, 2)) }); }
    else if (level === 4) { const o = r.pick([[1, 2], [1, 3], [3, 2], [2, 3]]); terms.push({ a: F(r.nz(-6, 6)), n: F(o[0], o[1]), style: "root" }); terms.push({ a: F(r.nz(-6, 6)), n: F(-1, 2), style: "rootden" }); }
    else { terms.push({ a: F(r.nz(-9, 9)), n: F(-1), style: "frac" }); terms.push({ a: F(r.nz(-6, 6)), n: F(r.int(1, 3)) }); if (r.chance()) terms.push({ a: F(r.nz(-6, 6)), n: F(-2), style: "frac" }); }
    const termT = (t) => {
      if (t.style === "frac") return `\\frac{${fTex(t.a)}}{${t.n.n === -1 ? "x" : `x^{${-t.n.n}}`}}`;
      if (t.style === "root") { const inner = t.n.n === 1 ? "x" : `x^{${t.n.n}}`; return coefJoin(t.a, t.n.d === 2 ? `\\sqrt{${inner}}` : `\\sqrt[${t.n.d}]{${inner}}`); }
      if (t.style === "rootden") return `\\frac{${fTex(t.a)}}{\\sqrt{x}}`;
      return coefJoin(t.a, t.n.n === 0 ? "" : powTex(t.n));
    };
    const fT = tidy(terms.map(termT).join(" + "));
    const fE = terms.map((t) => `(${fStr(t.a)})*x^(${fStr(t.n)})`).join("+");
    const anti = terms.map((t) => (t.n.n === -1 && t.n.d === 1 ? { a: t.a, ln: true } : { a: fDiv(t.a, fAdd(t.n, F(1))), n: fAdd(t.n, F(1)) }));
    const aE = anti.map((t) => (t.ln ? `(${fStr(t.a)})*ln(abs(x))` : `(${fStr(t.a)})*x^(${fStr(t.n)})`)).join("+");
    const aT = tidy(anti.map((t) => (t.ln ? coefJoin(t.a, "\\ln|x|") : coefJoin(t.a, powTex(t.n)))).join(" + "));
    const steps = [];
    if (level >= 3) steps.push(`Rewrite as powers: $${tidy(terms.map((t) => coefJoin(t.a, t.n.n === 0 ? "" : powTex(t.n))).join(" + "))}$.`);
    steps.push(level === 5 ? "Use $\\int x^n\\,dx = \\frac{x^{n+1}}{n+1}$ on each power, and $\\int \\frac{1}{x}\\,dx = \\ln|x|$." : "Raise each power by one and divide by the new power.");
    return antiProblem(fT, fE, aE, aT, ["Write every term as a constant times a power of $x$.", "Use $\\int x^n\\,dx = \\frac{x^{n+1}}{n+1}$ ($n \\ne -1$) and $\\int\\frac{1}{x}dx = \\ln|x|$."], steps);
  },
};

C["c.antiderivTrigExp"] = {
  lesson: "Reverse the derivative table:\n$\\int\\cos x\\,dx = \\sin x$, $\\;\\int\\sin x\\,dx = -\\cos x$, $\\;\\int\\sec^2 x\\,dx = \\tan x$, $\\;\\int\\csc^2 x\\,dx = -\\cot x$,\n$\\int\\sec x\\tan x\\,dx = \\sec x$, $\\;\\int e^{kx}dx = \\frac{1}{k}e^{kx}$, $\\;\\int b^x dx = \\frac{b^x}{\\ln b}$,\n$\\int\\frac{1}{1 + x^2}dx = \\arctan x$, $\\;\\int\\frac{1}{\\sqrt{1 - x^2}}dx = \\arcsin x$ (each $+ C$).\n\nWith a constant inside, like $\\cos(3x)$, divide by that constant: $\\int\\cos 3x\\,dx = \\frac{1}{3}\\sin 3x + C$.",
  gen(r, level) {
    const a = r.nz(-6, 6), b = r.nz(-6, 6);
    let fT, fE, aT, aE, dom = null;
    if (level === 1) { fT = tidy(`${coefJoin(a, "\\sin x")} + ${coefJoin(b, "\\cos x")}`); fE = `${a}*sin(x)+(${b})*cos(x)`; aT = tidy(`${coefJoin(-a, "\\cos x")} + ${coefJoin(b, "\\sin x")}`); aE = `${-a}*cos(x)+(${b})*sin(x)`; }
    else if (level === 2) { const k = r.int(1, 4); fT = tidy(`${coefJoin(a, `e^{${kx(k)}}`)} + ${b}`); fE = `${a}*exp(${k}*x)+(${b})`; aT = tidy(`${coefJoin(F(a, k), `e^{${kx(k)}}`)} + ${coefJoin(b, "x")}`); aE = `(${fStr(F(a, k))})*exp(${k}*x)+(${b})*x`; }
    else if (level === 3) { const o = r.int(0, 2); if (o === 0) { fT = coefJoin(a, "\\sec^{2} x"); fE = `${a}/cos(x)^2`; aT = coefJoin(a, "\\tan x"); aE = `${a}*tan(x)`; } else if (o === 1) { fT = coefJoin(a, "\\csc^{2} x"); fE = `${a}/sin(x)^2`; aT = coefJoin(-a, "\\cot x"); aE = `${-a}*cot(x)`; } else { fT = coefJoin(a, "\\sec x\\tan x"); fE = `${a}*sec(x)*tan(x)`; aT = coefJoin(a, "\\sec x"); aE = `${a}*sec(x)`; } }
    else if (level === 4) { const k = r.int(2, 6), m = r.int(2, 5); fT = tidy(`${coefJoin(a, `\\cos(${k}x)`)} + ${coefJoin(b, `\\sin(${m}x)`)}`); fE = `${a}*cos(${k}*x)+(${b})*sin(${m}*x)`; aT = tidy(`${coefJoin(F(a, k), `\\sin(${k}x)`)} + ${coefJoin(F(-b, m), `\\cos(${m}x)`)}`); aE = `(${fStr(F(a, k))})*sin(${k}*x)+(${fStr(F(-b, m))})*cos(${m}*x)`; }
    else {
      const o = r.int(0, 2);
      if (o === 0) { const B = r.pick([2, 3, 10]); fT = `${a === 1 ? "" : a === -1 ? "-" : a}\\cdot ${B}^{x}`; fE = `${a}*${B}^x`; aT = `\\frac{${a}\\cdot ${B}^{x}}{\\ln ${B}}`; aE = `${a}*${B}^x/ln(${B})`; }
      else if (o === 1) { fT = `\\frac{${a}}{1 + x^{2}}`; fE = `${a}/(1+x^2)`; aT = coefJoin(a, "\\arctan x"); aE = `${a}*atan(x)`; }
      else { fT = `\\frac{${a}}{\\sqrt{1 - x^{2}}}`; fE = `${a}/sqrt(1-x^2)`; aT = coefJoin(a, "\\arcsin x"); aE = `${a}*asin(x)`; dom = [-0.9, 0.9]; }
    }
    return antiProblem(fT, fE, aE, aT, ["Match each term with a derivative you know.", "Adjust constants: with $kx$ inside, divide by $k$."], ["Reverse the derivative rules term by term."], dom ? { dom } : {});
  },
};

C["c.uSub"] = {
  lesson: "**Substitution** reverses the chain rule. Look for an inside function $u = g(x)$ whose derivative $g'(x)$ also appears (up to a constant factor).\n\n1. Let $u = g(x)$, so $du = g'(x)\\,dx$.\n2. Rewrite the whole integral in $u$ (adjusting constants).\n3. Integrate in $u$, then substitute back.\n\nExample: $\\int 2x(x^2 + 1)^3dx$: with $u = x^2 + 1$, $du = 2x\\,dx$, so it becomes $\\int u^3du = \\frac{u^4}{4} = \\frac{(x^2 + 1)^4}{4} + C$.",
  gen(r, level) {
    let fT, fE, aT, aE, u, steps;
    if (level === 1) {
      const a = r.int(2, 5) * r.sign(), b = r.nz(-9, 9), n = r.int(2, 6);
      u = linTex(a, b); fT = `(${u})^{${n}}`; fE = `(${a}*x+(${b}))^${n}`;
      const c = F(1, a * (n + 1)); aT = `${fTex(c)}(${u})^{${n + 1}}`; aE = `(${fStr(c)})*(${a}*x+(${b}))^${n + 1}`;
      steps = [`Let $u = ${u}$, $du = ${a}\\,dx$, so $dx = \\frac{du}{${a}}$.`, `$\\frac{1}{${a}}\\int u^{${n}}du = \\frac{u^{${n + 1}}}{${a * (n + 1)}}$.`];
    } else if (level === 2) {
      const k = 2 * r.nz(-4, 4), c0 = r.nz(-9, 9), n = r.int(2, 5);
      u = `x^{2} ${c0 > 0 ? "+" : "-"} ${Math.abs(c0)}`; fT = `${k}x(${u})^{${n}}`; fE = `${k}*x*(x^2+(${c0}))^${n}`;
      const c = F(k, 2 * (n + 1)); aT = `${coefJoin(c, `(${u})^{${n + 1}}`)}`; aE = `(${fStr(c)})*(x^2+(${c0}))^${n + 1}`;
      steps = [`Let $u = ${u}$, $du = 2x\\,dx$, so $${k}x\\,dx = ${k / 2}\\,du$.`, `$${k / 2}\\int u^{${n}}du = ${fTex(c)}u^{${n + 1}}$.`];
    } else if (level === 3) {
      const o = r.int(0, 2), a = r.int(2, 6), b = r.int(-6, 6);
      if (o === 0) { u = linTex(a, b); fT = `\\cos(${u})`; fE = `cos(${a}*x+(${b}))`; aT = `\\frac{1}{${a}}\\sin(${u})`; aE = `sin(${a}*x+(${b}))/${a}`; steps = [`Let $u = ${u}$, $du = ${a}\\,dx$.`, `$\\frac{1}{${a}}\\int\\cos u\\,du = \\frac{1}{${a}}\\sin u$.`]; }
      else if (o === 1) { u = linTex(a, b); fT = `e^{${u}}`; fE = `exp(${a}*x+(${b}))`; aT = `\\frac{1}{${a}}e^{${u}}`; aE = `exp(${a}*x+(${b}))/${a}`; steps = [`Let $u = ${u}$, $du = ${a}\\,dx$.`, `$\\frac{1}{${a}}\\int e^{u}du = \\frac{1}{${a}}e^{u}$.`]; }
      else { u = "x^{2}"; fT = `${a}xe^{x^{2}}`; fE = `${a}*x*exp(x^2)`; aT = `${coefJoin(F(a, 2), "e^{x^{2}}")}`; aE = `(${fStr(F(a, 2))})*exp(x^2)`; steps = ["Let $u = x^2$, $du = 2x\\,dx$.", `$${fTex(F(a, 2))}\\int e^{u}du = ${fTex(F(a, 2))}e^{u}$.`]; }
    } else if (level === 4) {
      if (r.chance()) { const b = r.int(1, 6), c0 = b * b + r.int(1, 9); u = `x^{2} + ${b}x + ${c0}`; fT = `\\frac{2x + ${b}}{${u}}`; fE = `(2*x+${b})/(x^2+${b}*x+${c0})`; aT = `\\ln(${u})`; aE = `ln(x^2+${b}*x+${c0})`; steps = [`Let $u = ${u}$; then $du = (2x + ${b})\\,dx$ is exactly the numerator.`, "$\\int\\frac{du}{u} = \\ln|u|$, and $u > 0$ here."]; }
      else { const n = r.int(2, 5); u = "\\cos x"; fT = `\\sin x\\cos^{${n}} x`; fE = `sin(x)*cos(x)^${n}`; aT = `-\\frac{\\cos^{${n + 1}} x}{${n + 1}}`; aE = `-cos(x)^${n + 1}/${n + 1}`; steps = ["Let $u = \\cos x$, $du = -\\sin x\\,dx$.", `$-\\int u^{${n}}du = -\\frac{u^{${n + 1}}}{${n + 1}}$.`]; }
    } else {
      const o = r.int(0, 2), n = r.int(2, 4);
      if (o === 0) { u = "\\ln x"; fT = `\\frac{(\\ln x)^{${n}}}{x}`; fE = `ln(x)^${n}/x`; aT = `\\frac{(\\ln x)^{${n + 1}}}{${n + 1}}`; aE = `ln(x)^${n + 1}/${n + 1}`; steps = ["Let $u = \\ln x$, $du = \\frac{1}{x}dx$.", `$\\int u^{${n}}du = \\frac{u^{${n + 1}}}{${n + 1}}$.`]; }
      else if (o === 1) { const c0 = r.int(1, 9); u = `x^{3} + ${c0}`; fT = `\\frac{x^{2}}{${u}}`; fE = `x^2/(x^3+${c0})`; aT = `\\frac{1}{3}\\ln(${u})`; aE = `ln(x^3+${c0})/3`; steps = [`Let $u = ${u}$, $du = 3x^2dx$.`, "$\\frac{1}{3}\\int\\frac{du}{u} = \\frac{1}{3}\\ln|u|$ (positive for $x > 0$)."]; }
      else { u = "\\tan x"; fT = `\\sec^{2} x\\tan^{${n}} x`; fE = `tan(x)^${n}/cos(x)^2`; aT = `\\frac{\\tan^{${n + 1}} x}{${n + 1}}`; aE = `tan(x)^${n + 1}/${n + 1}`; steps = ["Let $u = \\tan x$, $du = \\sec^2 x\\,dx$.", `$\\int u^{${n}}du = \\frac{u^{${n + 1}}}{${n + 1}}$.`]; }
    }
    return antiProblem(fT, fE, aE, aT, ["Find an inner expression $u$ whose derivative also appears.", `Try $u = ${u}$.`], steps);
  },
};

const BND = (v) => ({ t: fTex(v), v: fVal(v) });
C["c.definite"] = {
  lesson: "**Fundamental Theorem of Calculus:** if $F' = f$, then $\\displaystyle\\int_a^b f(x)\\,dx = F(b) - F(a)$.\n\nFind any antiderivative (no $+ C$ needed, it cancels), evaluate it at the top limit, then subtract its value at the bottom limit.\n\nThe result is the **signed** area between the graph and the $x$-axis: regions below the axis count as negative. Be careful with negative lower limits: subtract the whole value $F(a)$, brackets and all.",
  gen(r, level) {
    let fT, fE, a, b, val, aT, steps;
    if (level <= 3) {
      const P = level === 1 ? pN([r.int(-9, 9), r.nz(-6, 6)]) : level === 2 ? pN([r.int(-9, 9), r.int(-6, 6), r.nz(-4, 4)]) : pN([r.int(-6, 6), r.int(-6, 6), r.int(-4, 4), r.nz(-3, 3)]);
      const lo = level === 3 ? r.int(-3, 1) : r.int(0, 2), hi = lo + r.int(1, 3);
      const Fp = pInt(P);
      val = fSub(pEval(Fp, hi), pEval(Fp, lo)); fT = `(${pTex(P)})`; fE = pExpr(P); a = BND(F(lo)); b = BND(F(hi));
      steps = [`Antiderivative: $F(x) = ${pTex(Fp)}$.`, `$F(${hi}) - F(${lo}) = ${fTex(pEval(Fp, hi))} - ${par(fTex(pEval(Fp, lo)))} = ${fTex(val)}$.`];
    } else if (level === 4) {
      if (r.chance()) { const k = r.nz(-6, 6), lo = r.int(1, 3), hi = lo + r.int(1, 4); fT = `\\frac{${k}}{x^{2}}`; fE = `${k}/x^2`; a = BND(F(lo)); b = BND(F(hi)); val = fSub(F(-k, hi), F(-k, lo)); aT = `-\\frac{${k}}{x}`; steps = [`Antiderivative: $F(x) = -\\frac{${k}}{x}$.`, `$F(${hi}) - F(${lo}) = ${fTex(F(-k, hi))} - ${par(fTex(F(-k, lo)))} = ${fTex(val)}$.`]; }
      else { const s = r.int(0, 2), t = s + r.int(1, 3), k = r.nz(-6, 6); fT = coefJoin(k, "\\sqrt{x}"); fE = `${k}*sqrt(x)`; a = BND(F(s * s)); b = BND(F(t * t)); val = F(2 * k * (t ** 3 - s ** 3), 3); steps = [`Antiderivative: $F(x) = ${fTex(F(2 * k, 3))}x^{3/2}$.`, `$F(${t * t}) - F(${s * s}) = ${fTex(F(2 * k, 3))}(${t ** 3} - ${s ** 3}) = ${fTex(val)}$.`]; }
    } else {
      const o = r.int(0, 2), k = r.nz(-6, 6);
      if (o === 0) { const m = r.pick([1, 3, 5]); fT = coefJoin(k, m === 1 ? "\\sin x" : `\\sin(${m}x)`); fE = `${k}*sin(${m}*x)`; a = { t: "0", v: 0 }; b = { t: "\\pi", v: Math.PI }; val = F(2 * k, m); steps = [`Antiderivative: $${coefJoin(F(-k, m), m === 1 ? "\\cos x" : `\\cos(${m}x)`)}$.`, `$\\cos(${m}\\pi) = -1$ and $\\cos 0 = 1$, so the value is $${fTex(F(-k, m))}(-1 - 1) = ${fTex(val)}$.`]; }
      else if (o === 1) { fT = coefJoin(k, "\\cos x"); fE = `${k}*cos(x)`; a = { t: "0", v: 0 }; b = { t: "\\frac{\\pi}{2}", v: Math.PI / 2 }; val = F(k); steps = [`Antiderivative: $${coefJoin(k, "\\sin x")}$.`, `$${k}(\\sin\\frac{\\pi}{2} - \\sin 0) = ${k}$.`]; }
      else { const n = r.int(2, 9); fT = coefJoin(k, "e^{x}"); fE = `${k}*exp(x)`; a = { t: "0", v: 0 }; b = { t: `\\ln ${n}`, v: Math.log(n) }; val = F(k * (n - 1)); steps = [`Antiderivative: $${coefJoin(k, "e^{x}")}$.`, `$${k}(e^{\\ln ${n}} - e^{0}) = ${k}(${n} - 1) = ${k * (n - 1)}$.`]; }
    }
    return prob(`Evaluate $\\displaystyle\\int_{${a.t}}^{${b.t}} ${fT}\\,dx$.`, fracAns(val),
      ["Find an antiderivative $F(x)$.", "Compute $F(\\text{top}) - F(\\text{bottom})$."], [...steps, `The integral equals $${fTex(val)}$.`], { f: fE, a: a.v, b: b.v });
  },
};

C["c.areaBetween"] = {
  lesson: "The area between two curves from $x = a$ to $x = b$ is $\\displaystyle\\int_a^b \\left(\\text{top} - \\text{bottom}\\right)dx$.\n\nIf the limits are not given, they are where the curves meet: solve $f(x) = g(x)$. To see which curve is on top, test a point between the intersections.\n\nIf the curves cross inside the interval, split the integral at the crossing and use top minus bottom on each piece (equivalently, integrate $|f - g|$). Area is always positive.",
  gen(r, level) {
    let f, g, fT, gT, a, b, diff, roots, given = false;
    if (level === 1) { const c = r.int(1, 5); f = pN([c * c]); g = pN([0, 0, 1]); a = -c; b = c; roots = [-c, c]; }
    else if (level === 2 || level === 3) {
      let p, q; do { p = r.int(-4, 3); q = r.int(-3, 5); } while (p >= q);
      const k = level === 2 ? 1 : 2;
      const line = pN([r.int(-6, 6), r.int(-4, 4)]);
      const D = pRoots([p, q], k); // g - line... parabola below? use g = line + D (opens up), f = line
      if (level === 2) { f = line; g = pAdd(line, D); }
      else { const other = pN([r.int(-5, 5), r.int(-4, 4), -1]); f = other; g = pAdd(other, D); }
      a = p; b = q; roots = [p, q];
    } else if (level === 4) { const k = r.int(1, 4), m = r.pick([1, 1, 2, 3]); f = pN([0, m * k * k]); g = pN([0, 0, 0, m]); a = -k; b = k; roots = [-k, 0, k]; }
    else {
      let p, q; do { p = r.int(-3, 3); q = r.int(-3, 4); } while (p >= q);
      const line = pN([r.int(-6, 6), r.int(-4, 4)]);
      f = line; g = pAdd(line, pRoots([p, q]));
      a = p - r.int(0, 2); b = q + r.int(1, 2); roots = [p, q]; given = true;
    }
    diff = pSub(f, g);
    const pts = [a, ...roots.filter((x) => x > a && x < b), b];
    let area = F(0);
    const I = pInt(diff);
    const pieces = [];
    for (let i = 0; i < pts.length - 1; i++) { const v = fSub(pEval(I, pts[i + 1]), pEval(I, pts[i])); pieces.push(fAbs(v)); area = fAdd(area, fAbs(v)); }
    fT = pTex(f); gT = pTex(g);
    const q = given ? `Find the total area between $y = ${fT}$ and $y = ${gT}$ from $x = ${a}$ to $x = ${b}$.` : `Find the area of the region enclosed by $y = ${fT}$ and $y = ${gT}$.`;
    return prob(q, fracAns(area),
      [given ? "Find where the curves cross inside the interval and split there." : "Find the intersection points by setting the two expressions equal.", "Integrate (top − bottom) on each piece; every piece counts as positive area."],
      [`The difference is $f - g = ${pTex(diff)}$, which is zero at $x = ${roots.join(", ")}$.`, `Integrate $|f - g|$ over ${pts.slice(0, -1).map((x, i) => `$[${x}, ${pts[i + 1]}]$`).join(", ")}: the pieces are ${pieces.map((v) => `$${fTex(v)}$`).join(", ")}.`, `Total area $= ${fTex(area)}$.`],
      { f: pExpr(f), g: pExpr(g), a, b }, { visual: { type: "plane", xmin: a - 2, xmax: b + 2, ymin: -10, ymax: 10, grid: true, fns: [pExpr(f), pExpr(g)] } });
  },
};

C["c.averageValue"] = {
  lesson: "The **average value** of $f$ on $[a, b]$ is\n$f_{\\text{avg}} = \\dfrac{1}{b - a}\\displaystyle\\int_a^b f(x)\\,dx$.\n\nThink of it as the height of the rectangle on $[a, b]$ with the same area as the region under the curve.\n\nCompute the definite integral with the Fundamental Theorem, then divide by the length of the interval.",
  gen(r, level) {
    if (level === 5) {
      const A = r.int(1, 9), k = r.int(1, 4);
      return prob(`Find the average value of $f(x) = ${coefJoin(A, k === 1 ? "\\sin x" : `\\sin(${k}x)`)}$ on $\\left[0, ${piTex(F(1, k))}\\right]$. Give an exact answer.`, exAns(`${2 * A}/pi`, `\\frac{${2 * A}}{\\pi}`),
        ["$f_{avg} = \\frac{1}{b - a}\\int_a^b f(x)\\,dx$.", `$\\int_0^{\\pi/${k}} \\sin(${k}x)\\,dx = \\frac{2}{${k}}$.`.replace("\\pi/1", "\\pi").replace("\\frac{2}{1}", "2")],
        [`$\\int_0^{${piTex(F(1, k))}} ${A}\\sin(${k}x)\\,dx = ${A}\\cdot\\frac{2}{${k}}$.`, `Divide by the length $${piTex(F(1, k))}$: $\\frac{${2 * A}/${k}}{\\pi/${k}} = \\frac{${2 * A}}{\\pi}$.`], { f: `${A}*sin(${k}*x)`, a: 0, b: Math.PI / k });
    }
    const P = level === 1 ? pN([r.int(-9, 9), r.nz(-6, 6)]) : level <= 3 ? pN([r.int(-9, 9), r.int(-6, 6), r.nz(-4, 4)]) : pN([r.int(-6, 6), r.int(-6, 6), r.int(-4, 4), r.nz(-3, 3)]);
    const lo = level >= 3 ? r.int(-3, 1) : 0, hi = lo + r.int(1, 4);
    const I = pInt(P), tot = fSub(pEval(I, hi), pEval(I, lo)), avg = fDiv(tot, F(hi - lo));
    return prob(`Find the average value of $f(x) = ${pTex(P)}$ on $[${lo}, ${hi}]$.`, fracAns(avg),
      ["$f_{avg} = \\frac{1}{b - a}\\int_a^b f(x)\\,dx$.", "Integrate first, then divide by the interval length."],
      [`$\\int_{${lo}}^{${hi}} f(x)\\,dx = ${fTex(tot)}$ (antiderivative $${pTex(I)}$).`, `Divide by $${hi} - ${par(String(lo))} = ${hi - lo}$: $f_{avg} = ${fTex(avg)}$.`], { f: pExpr(P), a: lo, b: hi });
  },
};

const RNAME = { left: "left-endpoint", right: "right-endpoint", mid: "midpoint" };
C["c.riemann"] = {
  lesson: "A **Riemann sum** estimates $\\displaystyle\\int_a^b f(x)\\,dx$ with rectangles. Split $[a, b]$ into $n$ equal strips of width $\\Delta x = \\frac{b - a}{n}$.\n\nEach rectangle's height is $f$ at a sample point of its strip: the **left** endpoint, the **right** endpoint, or the **midpoint**. Then\nsum $= \\Delta x\\,[f(x_1^*) + f(x_2^*) + \\cdots + f(x_n^*)]$.\n\nList the sample points carefully first; for midpoints they are halfway between consecutive grid points.",
  gen(r, level) {
    const method = level <= 2 ? r.pick(["left", "right"]) : level === 3 ? "mid" : r.pick(["left", "right", "mid"]);
    const P = level === 1 ? pN([r.int(0, 9), r.nz(-4, 4)]) : pN([r.int(-6, 9), r.int(-5, 5), r.nz(-3, 3)]);
    const n = level <= 3 ? 4 : r.pick([3, 5, 6]);
    const a = r.int(level >= 4 ? -3 : 0, 2);
    const dx = level >= 4 ? r.pick([F(1, 2), F(1), F(2)]) : F(r.int(1, 2));
    const b = fAdd(F(a), fMul(dx, F(n)));
    const xs = [], ys = [];
    for (let i = 0; i < n; i++) {
      const off = method === "left" ? F(i) : method === "right" ? F(i + 1) : F(2 * i + 1, 2);
      const x = fAdd(F(a), fMul(dx, off));
      xs.push(x); ys.push(pEval(P, x));
    }
    const S = fMul(dx, ys.reduce((s, y) => fAdd(s, y), F(0)));
    const table = level === 5;
    const extra = table ? { visual: { type: "table", head: ["$x$", ...Array.from({ length: 2 * n + 1 }, (_, i) => `$${fTex(fAdd(F(a), fMul(dx, F(i, 2))))}$`)], rows: [["$f(x)$", ...Array.from({ length: 2 * n + 1 }, (_, i) => `$${fTex(pEval(P, fAdd(F(a), fMul(dx, F(i, 2)))))}$`)]] } } : {};
    const q = table ? `The table gives values of a function $f$. Use a ${RNAME[method]} Riemann sum with ${n} equal subintervals to estimate $\\displaystyle\\int_{${a}}^{${fTex(b)}} f(x)\\,dx$.`
      : `Use a ${RNAME[method]} Riemann sum with $n = ${n}$ equal subintervals to estimate $\\displaystyle\\int_{${a}}^{${fTex(b)}} (${pTex(P)})\\,dx$.`;
    return prob(q, fracAns(S),
      [`$\\Delta x = \\frac{${fTex(b)} - ${par(String(a))}}{${n}} = ${fTex(dx)}$.`, `Use the ${method === "mid" ? "midpoints" : method + " endpoints"} of the strips as sample points.`],
      [`$\\Delta x = ${fTex(dx)}$; sample points $${xs.map(fTex).join(", ")}$.`, `Heights: $${ys.map(fTex).join(", ")}$.`, `Sum $= ${fTex(dx)}\\times(${ys.map(fTex).join(" + ").replace(/\+ -/g, "- ")}) = ${fTex(S)}$.`],
      { f: pExpr(P), a, b: fVal(b), n, method }, extra);
  },
};

C["c.byParts"] = {
  lesson: "**Integration by parts** reverses the product rule: $\\displaystyle\\int u\\,dv = uv - \\int v\\,du$.\n\nChoose $u$ to be something that gets simpler when differentiated (a power of $x$, or $\\ln x$), and $dv$ to be something you can integrate ($e^{x}$, $\\sin x$, $\\cos x$, or $dx$ itself).\n\nExample: $\\int xe^{x}dx$ with $u = x$, $dv = e^{x}dx$ gives $xe^{x} - \\int e^{x}dx = (x - 1)e^{x} + C$. Sometimes you must apply the rule twice.",
  gen(r, level) {
    let fT, fE, aT, aE, steps;
    const k = level === 1 ? r.int(1, 5) : r.int(1, 3);
    if (level === 1) { fT = `xe^{${kx(k)}}`; fE = `x*exp(${k}*x)`; aT = k === 1 ? "(x - 1)e^{x}" : `e^{${k}x}\\left(\\frac{x}{${k}} - \\frac{1}{${k * k}}\\right)`; aE = `exp(${k}*x)*(x/${k}-1/${k * k})`; steps = [`$u = x$, $dv = e^{${kx(k)}}dx$: $du = dx$, $v = ${coefJoin(F(1, k), `e^{${kx(k)}}`)}$.`, `$${coefJoin(F(1, k), `xe^{${kx(k)}}`)} - \\int ${coefJoin(F(1, k), `e^{${kx(k)}}`)}dx$.`]; }
    else if (level === 2) {
      if (r.chance()) { fT = `x\\cos(${kx(k)})`.replace("(x)", " x"); fE = `x*cos(${k}*x)`; aT = `${coefJoin(F(1, k), `x\\sin(${kx(k)})`)} + ${coefJoin(F(1, k * k), `\\cos(${kx(k)})`)}`; aE = `x*sin(${k}*x)/${k}+cos(${k}*x)/${k * k}`; steps = [`$u = x$, $dv = \\cos(${kx(k)})dx$: $v = ${coefJoin(F(1, k), `\\sin(${kx(k)})`)}$.`, `$${coefJoin(F(1, k), `x\\sin(${kx(k)})`)} - \\int ${coefJoin(F(1, k), `\\sin(${kx(k)})`)}dx$.`]; }
      else { fT = `x\\sin(${kx(k)})`; fE = `x*sin(${k}*x)`; aT = tidy(`${coefJoin(F(-1, k), `x\\cos(${kx(k)})`)} + ${coefJoin(F(1, k * k), `\\sin(${kx(k)})`)}`); aE = `-x*cos(${k}*x)/${k}+sin(${k}*x)/${k * k}`; steps = [`$u = x$, $dv = \\sin(${kx(k)})dx$: $v = ${coefJoin(F(-1, k), `\\cos(${kx(k)})`)}$.`, `$${coefJoin(F(-1, k), `x\\cos(${kx(k)})`)} + \\int ${coefJoin(F(1, k), `\\cos(${kx(k)})`)}dx$.`]; }
    } else if (level === 3) {
      if (r.chance()) { fT = "\\ln x"; fE = "ln(x)"; aT = "x\\ln x - x"; aE = "x*ln(x)-x"; steps = ["$u = \\ln x$, $dv = dx$: $du = \\frac{1}{x}dx$, $v = x$.", "$x\\ln x - \\int x\\cdot\\frac{1}{x}dx = x\\ln x - \\int 1\\,dx$."]; }
      else { fT = "x\\ln x"; fE = "x*ln(x)"; aT = "\\frac{x^{2}}{2}\\ln x - \\frac{x^{2}}{4}"; aE = "x^2*ln(x)/2-x^2/4"; steps = ["$u = \\ln x$, $dv = x\\,dx$: $du = \\frac{1}{x}dx$, $v = \\frac{x^2}{2}$.", "$\\frac{x^2}{2}\\ln x - \\int\\frac{x}{2}dx$."]; }    } else if (level === 4) {
      const n = r.int(2, 4), a = r.nz(-5, 5);
      if (r.chance()) { fT = `x^{${n}}\\ln x`; fE = `x^${n}*ln(x)`; aT = `\\frac{x^{${n + 1}}}{${n + 1}}\\ln x - \\frac{x^{${n + 1}}}{${(n + 1) ** 2}}`; aE = `x^${n + 1}*ln(x)/${n + 1}-x^${n + 1}/${(n + 1) ** 2}`; steps = [`$u = \\ln x$, $dv = x^{${n}}dx$: $v = \\frac{x^{${n + 1}}}{${n + 1}}$.`, `$\\frac{x^{${n + 1}}}{${n + 1}}\\ln x - \\int\\frac{x^{${n}}}{${n + 1}}dx$.`]; }
      else { fT = `${a}xe^{${kx(k)}}`; fE = `${a}*x*exp(${k}*x)`; aT = `${a}e^{${kx(k)}}\\left(\\frac{x}{${k}} - \\frac{1}{${k * k}}\\right)`; aE = `${a}*exp(${k}*x)*(x/${k}-1/${k * k})`; steps = [`Factor out $${a}$; $u = x$, $dv = e^{${kx(k)}}dx$, $v = \\frac{1}{${k}}e^{${kx(k)}}$.`, `$\\int xe^{${kx(k)}}dx = \\frac{x}{${k}}e^{${kx(k)}} - \\frac{1}{${k * k}}e^{${kx(k)}}$.`]; }
    } else {
      const o = r.int(0, 2);
      if (o === 0) { fT = "x^{2}e^{x}"; fE = "x^2*exp(x)"; aT = "(x^{2} - 2x + 2)e^{x}"; aE = "(x^2-2*x+2)*exp(x)"; steps = ["$u = x^2$, $dv = e^{x}dx$: $x^2e^{x} - \\int 2xe^{x}dx$.", "Parts again on $\\int 2xe^{x}dx = 2(x - 1)e^{x}$."]; }
      else if (o === 1) { fT = "x^{2}\\cos x"; fE = "x^2*cos(x)"; aT = "x^{2}\\sin x + 2x\\cos x - 2\\sin x"; aE = "x^2*sin(x)+2*x*cos(x)-2*sin(x)"; steps = ["$u = x^2$, $dv = \\cos x\\,dx$: $x^2\\sin x - \\int 2x\\sin x\\,dx$.", "Parts again: $\\int 2x\\sin x\\,dx = -2x\\cos x + 2\\sin x$."]; }
      else { fT = "e^{x}\\sin x"; fE = "exp(x)*sin(x)"; aT = "\\frac{e^{x}(\\sin x - \\cos x)}{2}"; aE = "exp(x)*(sin(x)-cos(x))/2"; steps = ["Parts twice returns the original integral $I$: $I = e^{x}\\sin x - e^{x}\\cos x - I$.", "So $2I = e^{x}(\\sin x - \\cos x)$."]; }
    }
    if (level === 3 || level === 5) { // a constant multiple widens the pool of fixed integrands
      const c = r.int(1, 6);
      if (c > 1) { fT = `${c}${fT}`; fE = `${c}*${fE}`; aT = `${c}\\left(${aT}\\right)`; aE = `${c}*(${aE})`; steps.unshift(`Move the constant $${c}$ outside the integral and work with what is left.`); }
    }
    return antiProblem(fT, fE, aE, aT, ["Use $\\int u\\,dv = uv - \\int v\\,du$.", "Let $u$ be the power of $x$ or the logarithm."], steps);
  },
};

/* ------------------------------------------------------------ series */
C["c.geomSeries"] = {
  lesson: "A **geometric series** $a + ar + ar^2 + \\cdots$ converges exactly when $|r| < 1$, and then its sum is\n$S = \\dfrac{\\text{first term}}{1 - r}$.\n\nThe first term is whatever the series starts with: for $\\sum_{n=2}^{\\infty} 5\\left(\\frac{1}{3}\\right)^n$ it is $5\\left(\\frac{1}{3}\\right)^2 = \\frac{5}{9}$.\n\nRepeating decimals are geometric series: $0.\\overline{27} = \\frac{27}{100} + \\frac{27}{100^2} + \\cdots = \\frac{27/100}{1 - 1/100} = \\frac{27}{99} = \\frac{3}{11}$.",
  gen(r, level) {
    if (level === 5 && r.chance(0.6)) {
      const digits = r.int(1, 2), rep = digits === 1 ? r.int(1, 8) : r.int(10, 98);
      const val = F(rep, digits === 1 ? 9 : 99);
      const repT = digits === 1 ? String(rep) : String(rep).padStart(2, "0");
      return prob(`Write the repeating decimal $0.\\overline{${repT}}$ as a fraction in lowest terms by treating it as a geometric series.`, fracAns(val),
        [`$0.\\overline{${repT}} = \\frac{${rep}}{${10 ** digits}} + \\frac{${rep}}{${10 ** (2 * digits)}} + \\cdots$`, `First term $\\frac{${rep}}{${10 ** digits}}$, ratio $\\frac{1}{${10 ** digits}}$.`],
        [`$S = \\frac{${rep}/${10 ** digits}}{1 - 1/${10 ** digits}} = \\frac{${rep}}{${10 ** digits - 1}} = ${fTex(val)}$.`], { kind: "decimal", rep, digits });
    }
    const c = r.nz(-9, 9);
    let rq;
    if (level === 1) rq = F(1, r.int(2, 5));
    else if (level === 2 || level === 3) rq = F(r.int(1, 4), r.int(5, 7));
    else rq = F(-r.int(1, 4), r.int(5, 7));
    const st = level >= 3 ? r.int(1, 2) : 0;
    const first = fMul(F(c), fPow2(rq, st));
    const S = fDiv(first, fSub(F(1), rq));
    return prob(`Find the sum $\\displaystyle\\sum_{n=${st}}^{\\infty} ${c === 1 ? "" : c === -1 ? "-" : c}\\left(${fTex(rq)}\\right)^{n}$.`, fracAns(S),
      ["Identify the ratio $r$ and check $|r| < 1$.", `The first term is the term with $n = ${st}$.`],
      [`$r = ${fTex(rq)}$, so the series converges. First term: $${c}\\left(${fTex(rq)}\\right)^{${st}} = ${fTex(first)}$.`, `$S = \\frac{${fTex(first)}}{1 - \\left(${fTex(rq)}\\right)} = ${fTex(S)}$.`], { kind: "series", c, r: fVal(rq), st });
  },
};

const CONV = { abs: "Converges absolutely", cond: "Converges conditionally", div: "Diverges" };
C["c.seriesTests"] = {
  lesson: "Common convergence tests:\n\n- **$n$th-term test:** if $a_n \\not\\to 0$, the series diverges.\n- **Geometric:** $\\sum r^n$ converges iff $|r| < 1$.\n- **$p$-series:** $\\sum\\frac{1}{n^p}$ converges iff $p > 1$.\n- **Alternating series:** $\\sum(-1)^n b_n$ with $b_n$ decreasing to $0$ converges.\n- **Ratio test:** if $\\left|\\frac{a_{n+1}}{a_n}\\right| \\to L < 1$ it converges absolutely; $L > 1$ diverges.\n\n**Absolute** convergence means $\\sum|a_n|$ converges. **Conditional** means $\\sum a_n$ converges but $\\sum|a_n|$ does not, like $\\sum\\frac{(-1)^n}{n}$.",
  gen(r, level) {
    const T = [];
    if (level >= 1) T.push("geom", "nth");
    if (level >= 2) T.push("p", "p");
    if (level >= 3) T.push("alt", "alt");
    if (level >= 4) T.push("ratio", "ratio");
    if (level >= 5) T.push("comp", "comp");
    const type = level === 1 ? r.pick(["geom", "nth"]) : r.pick(T.slice(level === 2 ? 2 : level === 3 ? 4 : level === 4 ? 6 : 6));
    let sT, key, why, data;
    const pOpts = [[F(1, 2), "\\sqrt{n}"], [F(1), "n"], [F(3, 2), "n\\sqrt{n}"], [F(2), "n^{2}"], [F(3), "n^{3}"], [F(1, 3), "\\sqrt[3]{n}"], [F(4, 3), "n^{4/3}"]];
    if (type === "geom") { const rq = r.pick([F(1, 2), F(2, 3), F(-3, 4), F(3, 2), F(-5, 4), F(4, 5), F(5, 3), F(-1, 3)]); sT = `\\sum_{n=0}^{\\infty} \\left(${fTex(rq)}\\right)^{n}`; key = Math.abs(fVal(rq)) < 1 ? "abs" : "div"; why = `Geometric with $|r| = ${fTex(fAbs(rq))}$ ${key === "abs" ? "< 1" : "\\ge 1"}.`; data = { type, r: fVal(rq) }; }
    else if (type === "nth") { const a = r.int(1, 6), b = r.int(1, 9); sT = `\\sum_{n=1}^{\\infty} \\frac{${a === 1 ? "" : a}n}{n + ${b}}`; key = "div"; why = `The terms approach $${a}$, not $0$, so the $n$th-term test shows divergence.`; data = { type, a, b }; }
    else if (type === "p") { const [p, d] = r.pick(pOpts); sT = `\\sum_{n=1}^{\\infty} \\frac{1}{${d}}`; key = fVal(p) > 1 ? "abs" : "div"; why = `A $p$-series with $p = ${fTex(p)}$, which is ${key === "abs" ? "greater than" : "at most"} $1$.`; data = { type, p: fVal(p) }; }
    else if (type === "alt") { const [p, d] = r.pick(pOpts); sT = `\\sum_{n=1}^{\\infty} \\frac{(-1)^{n}}{${d}}`; key = fVal(p) > 1 ? "abs" : "cond"; why = key === "abs" ? `$\\sum\\frac{1}{${d}}$ converges ($p = ${fTex(p)} > 1$), so the series converges absolutely.` : `The terms decrease to $0$, so it converges by the alternating series test, but $\\sum\\frac{1}{${d}}$ diverges ($p = ${fTex(p)} \\le 1$): conditional.`; data = { type, p: fVal(p) }; }
    else if (type === "ratio") {
      const o = r.int(0, 2), c = r.int(2, 5), k = r.int(1, 4);
      if (o === 0) { sT = `\\sum_{n=1}^{\\infty} \\frac{n^{${k}}}{${c}^{n}}`; key = "abs"; why = `Ratio test: $\\frac{a_{n+1}}{a_n} \\to \\frac{1}{${c}} < 1$.`; }
      else if (o === 1) { sT = `\\sum_{n=1}^{\\infty} \\frac{${c}^{n}}{n!}`; key = "abs"; why = `Ratio test: $\\frac{a_{n+1}}{a_n} = \\frac{${c}}{n + 1} \\to 0 < 1$.`; }
      else { sT = `\\sum_{n=1}^{\\infty} \\frac{n!}{${c}^{n}}`; key = "div"; why = `Ratio test: $\\frac{a_{n+1}}{a_n} = \\frac{n + 1}{${c}} \\to \\infty > 1$.`; }
      data = { type, o, c, k };
    } else {
      const o = r.int(0, 3), k = r.int(1, 9);
      if (o === 0) { sT = `\\sum_{n=1}^{\\infty} \\frac{1}{n^{2} + ${k}}`; key = "abs"; why = `Compare with $\\sum\\frac{1}{n^2}$, which converges.`; }
      else if (o === 1) { sT = `\\sum_{n=1}^{\\infty} \\frac{1}{n + ${k}}`; key = "div"; why = "Limit comparison with the harmonic series $\\sum\\frac{1}{n}$, which diverges."; }
      else if (o === 2) { sT = `\\sum_{n=1}^{\\infty} \\frac{(-1)^{n} n}{n + ${k}}`; key = "div"; why = "The terms do not approach $0$ (their size approaches $1$): divergent by the $n$th-term test."; }
      else { sT = `\\sum_{n=1}^{\\infty} \\frac{(-1)^{n}}{n + ${k}}`; key = "cond"; why = "Converges by the alternating series test, but the absolute values behave like the harmonic series: conditional."; }
      data = { type, o, k };
    }
    const m = mc(r, Object.keys(CONV).map((kk) => ({ key: kk, t: CONV[kk] })), key);
    return prob(`Determine whether $\\displaystyle${sT}$ converges absolutely, converges conditionally, or diverges.`, m.a,
      ["First check whether the terms go to $0$.", "Then recognise the type (geometric, $p$-series, alternating, factorials/exponentials for the ratio test)."],
      [why, `Answer: ${CONV[key]}.`], { ...data, options: m.keys }, { choices: m.choices });
  },
};

C["c.taylor"] = {
  lesson: "The **Maclaurin series** of $f$ is $\\displaystyle\\sum_{n=0}^{\\infty}\\frac{f^{(n)}(0)}{n!}x^n$. Know these by heart:\n\n$e^x = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + \\cdots$\n$\\sin x = x - \\frac{x^3}{3!} + \\frac{x^5}{5!} - \\cdots$, $\\;\\cos x = 1 - \\frac{x^2}{2!} + \\frac{x^4}{4!} - \\cdots$\n$\\frac{1}{1 - x} = 1 + x + x^2 + \\cdots$, $\\;\\ln(1 + x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} - \\cdots$\n\nNew series come from substitution ($e^{3x}$: replace $x$ by $3x$, so the $x^n$ coefficient is $\\frac{3^n}{n!}$) and from multiplying by powers of $x$ (which shifts the coefficients).",
  gen(r, level) {
    const a = level === 1 ? 1 : r.nz(-3, 3);
    let type, n, coef, fT, why;
    if (level === 1) { type = "exp"; n = r.int(2, 6); }
    else if (level === 2) { type = r.pick(["exp", "geo"]); n = r.int(2, 5); }
    else if (level === 3) { type = r.pick(["sin", "cos"]); n = type === "sin" ? r.pick([1, 3, 5, 7]) : r.pick([2, 4, 6]); }
    else if (level === 4) { type = r.pick(["ln", "xexp"]); n = r.int(2, 5); }
    else { type = r.pick(["x2cos", "xsin", "expsq"]); n = type === "x2cos" ? r.pick([2, 4, 6]) : type === "xsin" ? r.pick([2, 4, 6]) : r.pick([2, 4, 6]); }
    const aP = (k) => fPow2(F(a), k);
    const A = a === 1 ? "" : a === -1 ? "-" : a;
    if (type === "exp") { coef = fDiv(aP(n), F(factorial(n))); fT = `e^{${A}x}`; why = `Replace $x$ by $${a}x$ in $e^{x}$: the $x^{${n}}$ term is $\\frac{(${a}x)^{${n}}}{${n}!}$.`; }
    else if (type === "geo") { coef = aP(n); fT = `\\frac{1}{1 ${a < 0 ? "+" : "-"} ${Math.abs(a) === 1 ? "" : Math.abs(a)}x}`; why = `Geometric series with ratio $${a}x$: the $x^{${n}}$ term is $(${a}x)^{${n}}$.`; }
    else if (type === "sin") { coef = fDiv(fMul(F((n - 1) / 2 % 2 === 0 ? 1 : -1), aP(n)), F(factorial(n))); fT = `\\sin(${A}x)`; why = `$\\sin u = u - \\frac{u^3}{3!} + \\frac{u^5}{5!} - \\cdots$ with $u = ${a}x$; the $x^{${n}}$ term has sign $${(n - 1) / 2 % 2 === 0 ? "+" : "-"}$ and size $\\frac{|${a}|^{${n}}}{${n}!}$.`; }
    else if (type === "cos") { coef = fDiv(fMul(F((n / 2) % 2 === 0 ? 1 : -1), aP(n)), F(factorial(n))); fT = `\\cos(${A}x)`; why = `$\\cos u = 1 - \\frac{u^2}{2!} + \\frac{u^4}{4!} - \\cdots$ with $u = ${a}x$.`; }
    else if (type === "ln") { coef = fDiv(fMul(F(n % 2 === 1 ? 1 : -1), aP(n)), F(n)); fT = `\\ln(1 ${a < 0 ? "-" : "+"} ${Math.abs(a) === 1 ? "" : Math.abs(a)}x)`; why = `$\\ln(1 + u) = u - \\frac{u^2}{2} + \\frac{u^3}{3} - \\cdots$ with $u = ${a}x$; the $x^{${n}}$ term is $\\frac{(-1)^{${n + 1}}(${a}x)^{${n}}}{${n}}$.`; }
    else if (type === "xexp") { coef = fDiv(aP(n - 1), F(factorial(n - 1))); fT = `xe^{${A}x}`; why = `Multiplying $e^{${a}x}$ by $x$ shifts powers up by one, so the $x^{${n}}$ coefficient is the $x^{${n - 1}}$ coefficient of $e^{${a}x}$: $\\frac{(${a})^{${n - 1}}}{${n - 1}!}$.`; }
    else if (type === "x2cos") { const m = n - 2; coef = fDiv(fMul(F((m / 2) % 2 === 0 ? 1 : -1), aP(m)), F(factorial(m))); fT = `x^{2}\\cos(${A}x)`; why = `The $x^{${n}}$ coefficient of $x^2\\cos(${a}x)$ is the $x^{${m}}$ coefficient of $\\cos(${a}x)$.`; }
    else if (type === "xsin") { const m = n - 1; coef = fDiv(fMul(F((m - 1) / 2 % 2 === 0 ? 1 : -1), aP(m)), F(factorial(m))); fT = `x\\sin(${A}x)`; why = `The $x^{${n}}$ coefficient of $x\\sin(${a}x)$ is the $x^{${m}}$ coefficient of $\\sin(${a}x)$.`; }
    else { const m = n / 2; coef = fDiv(F(m % 2 === 0 ? 1 : -1), F(factorial(m))); fT = "e^{-x^{2}}"; why = `Replace $x$ by $-x^2$ in $e^{x}$: the term $\\frac{(-x^2)^{${m}}}{${m}!}$ gives $x^{${n}}$.`; }
    return prob(`Find the coefficient of $x^{${n}}$ in the Maclaurin series of $f(x) = ${fT}$.`, fracAns(coef),
      ["Start from a known Maclaurin series.", "Substitute or multiply as needed, and pick out the $x^{" + n + "}$ term."],
      [why, `The coefficient is $${fTex(coef)}$.`], { type, a, n });
  },
};

/* ---------------------------------------------------- differential eqs */
C["c.diffEq"] = {
  lesson: "A **differential equation** relates a function to its derivatives. A **separable** one can be written $\\frac{dy}{dx} = g(x)h(y)$: move all $y$'s to one side and all $x$'s to the other, then integrate both sides.\n\nThe most important example is exponential growth or decay: $\\frac{dy}{dt} = ky$ has solution $y = y_0e^{kt}$, where $y_0 = y(0)$. If a quantity doubles every $T$ units of time, $k = \\frac{\\ln 2}{T}$; a half-life $T$ means the amount halves every $T$.\n\nUse the initial condition to find the constant of integration.",
  gen(r, level) {
    if (level === 1) {
      const y0 = r.int(2, 500), k = r.pick([0.1, 0.2, 0.3, 0.5, -0.1, -0.2, 2, -3, 0.05, 1.5]);
      return prob(`Solve $\\frac{dy}{dt} = ${fmt(k)}y$ with $y(0) = ${y0}$. Give $y$ as a function of $t$.`, fxAns(`${y0}*exp(${k}*t)`, `y = ${y0}e^{${fmt(k)}t}`, ["t"]),
        ["Equations of the form $y' = ky$ have solutions $y = Ce^{kt}$.", "Use $y(0)$ to find $C$."],
        [`Separate: $\\frac{dy}{y} = ${fmt(k)}\\,dt$, so $\\ln|y| = ${fmt(k)}t + c$ and $y = Ce^{${fmt(k)}t}$.`, `$y(0) = C = ${y0}$, so $y = ${y0}e^{${fmt(k)}t}$.`], { kind: "exp", k, y0, rhs: `${k}*y`, v: "t" }, { prompt: "y =" });
    }
    if (level === 2) {
      const T = r.int(2, 30), m = r.int(1, 5), A0 = r.int(1, 30) * 2 ** m;
      const amt = A0 / 2 ** m;
      return prob(`A radioactive sample has a half-life of ${T} years. If there are ${A0} g now, how many grams remain after ${m * T} years?`, intAns(amt, { unit: "g" }),
        ["Each half-life halves the amount.", `${m * T} years is ${m} half-lives.`], [`$${m * T} \\div ${T} = ${m}$ half-lives.`, `$${A0}\\cdot\\left(\\frac{1}{2}\\right)^{${m}} = ${amt}$ g.`], { kind: "half", T, A0, t: m * T }, { unit: "g" });
    }
    if (level === 3) {
      const T = r.int(2, 24), mult = r.pick([2, 3]);
      return prob(`A population grows according to $\\frac{dP}{dt} = kP$ and ${mult === 2 ? "doubles" : "triples"} every ${T} hours. Find $k$ exactly (per hour).`, exAns(`ln(${mult})/${T}`, `\\frac{\\ln ${mult}}{${T}}`),
        ["The solution is $P = P_0e^{kt}$.", `Set $e^{${T}k} = ${mult}$ and solve.`], [`$P_0e^{${T}k} = ${mult}P_0 \\Rightarrow e^{${T}k} = ${mult}$.`, `$k = \\frac{\\ln ${mult}}{${T}}$.`], { kind: "k", T, mult });
    }
    if (level === 4) {
      const k = r.nz(-3, 3), y0 = r.int(1, 9);
      const half = F(k, 2);
      return prob(`Solve $\\frac{dy}{dx} = ${k === 1 ? "" : k === -1 ? "-" : k}xy$ with $y(0) = ${y0}$.`, fxAns(`${y0}*exp((${fStr(half)})*x^2)`, `y = ${y0}e^{${fTex(half)}x^{2}}`),
        ["Separate: $\\frac{dy}{y} = " + k + "x\\,dx$.", "Integrate both sides, exponentiate, and use $y(0)$."],
        [`$\\ln|y| = ${fTex(half)}x^2 + c$, so $y = Ce^{${fTex(half)}x^2}$.`, `$y(0) = C = ${y0}$: $y = ${y0}e^{${fTex(half)}x^{2}}$.`], { kind: "sep", rhs: `${k}*x*y`, x0: 0, y0, v: "x" }, { prompt: "y =" });
    }
    const k = r.int(1, 4), y0 = r.int(1, 6);
    return prob(`Solve $\\frac{dy}{dx} = \\frac{${k === 1 ? "" : k}x}{y}$ with $y(0) = ${y0}$ (take $y > 0$).`, fxAns(`sqrt(${k}*x^2+${y0 * y0})`, `y = \\sqrt{${k === 1 ? "" : k}x^{2} + ${y0 * y0}}`),
      ["Separate: $y\\,dy = " + (k === 1 ? "" : k) + "x\\,dx$.", "Integrate, use $y(0)$, then solve for $y$."],
      [`Separate the variables: $y\\,dy = ${k === 1 ? "" : k}x\\,dx$.`, `Integrate both sides: $\\int y\\,dy = \\int ${k === 1 ? "" : k}x\\,dx$ gives $\\frac{y^2}{2} = \\frac{${k}x^2}{2} + c$, so $y^2 = ${k === 1 ? "" : k}x^2 + C$.`, `$y(0) = ${y0}$ gives $C = ${y0 * y0}$; with $y > 0$, $y = \\sqrt{${k === 1 ? "" : k}x^{2} + ${y0 * y0}}$.`], { kind: "sep", rhs: `${k}*x/y`, x0: 0, y0, v: "x" }, { prompt: "y =" });
  },
};

C["c.inverseDeriv"] = {
  lesson: "If $g = f^{-1}$ and $f(a) = b$, then $g(b) = a$ and\n$g'(b) = \\dfrac{1}{f'(a)}$.\n\nThe slopes of a function and its inverse at matching points are reciprocals, because the graphs are reflections in the line $y = x$.\n\nThe trick is to find $a$: the input to $f$ that gives the output $b$. Usually you spot it by trying small values. Then compute $f'(a)$ and flip it.",
  gen(r, level) {
    let fT, f, a, b, d, steps;
    if (level <= 3) {
      const k = r.int(1, 6), c = level === 3 ? r.int(-9, 9) : 0;
      const P = level === 1 ? pN([c, k, 0, 1]) : pN([c, k, 0, 1, 0, 1]);
      a = level === 3 ? r.nz(-2, 2) : r.int(1, 2);
      b = pEval(P, a); d = pEval(pDer(P), a); fT = pTex(P); f = pExpr(P);
      steps = [`Find $a$ with $f(a) = ${fTex(b)}$: $f(${a}) = ${fTex(b)}$, so $a = ${a}$.`, `$f'(x) = ${pTex(pDer(P))}$, so $f'(${a}) = ${fTex(d)}$.`];
    } else if (level === 4) {
      const k = r.int(2, 5);
      if (r.chance()) { fT = `${k}x + \\sin x`; f = `${k}*x+sin(x)`; a = 0; b = F(0); d = F(k + 1); steps = [`$f(0) = 0$, so $a = 0$.`, `$f'(x) = ${k} + \\cos x$, so $f'(0) = ${k + 1}$.`]; }
      else { fT = `${k}x + \\cos x`; f = `${k}*x+cos(x)`; a = 0; b = F(1); d = F(k); steps = [`$f(0) = 1$, so $a = 0$.`, `$f'(x) = ${k} - \\sin x$, so $f'(0) = ${k}$.`]; }
    } else {
      const o = r.int(0, 2), k = r.int(1, 5);
      if (o === 0) { fT = `e^{x} + ${k === 1 ? "" : k}x`; f = `exp(x)+${k}*x`; a = 0; b = F(1); d = F(1 + k); steps = ["$f(0) = 1$, so $a = 0$.", `$f'(x) = e^{x} + ${k}$, so $f'(0) = ${1 + k}$.`]; }
      else if (o === 1) { fT = `${k === 1 ? "" : k}x + \\ln x`; f = `${k}*x+ln(x)`; a = 1; b = F(k); d = F(k + 1); steps = [`$f(1) = ${k}$, so $a = 1$.`, `$f'(x) = ${k} + \\frac{1}{x}$, so $f'(1) = ${k + 1}$.`]; }
      else { fT = `x^{3} + ${k === 1 ? "" : k}e^{x}`; f = `x^3+${k}*exp(x)`; a = 0; b = F(k); d = F(k); steps = [`$f(0) = ${k}$, so $a = 0$.`, `$f'(x) = 3x^2 + ${k}e^{x}$, so $f'(0) = ${k}$.`]; }
    }
    const ans = fDiv(F(1), d);
    return prob(`Let $f(x) = ${fT}$, which is increasing and has an inverse $g$. Find $g'(${fTex(b)})$.`, fracAns(ans),
      [`Find the $a$ with $f(a) = ${fTex(b)}$ (try small values).`, "Then $g'(b) = \\frac{1}{f'(a)}$."], [...steps, `$g'(${fTex(b)}) = \\frac{1}{${fTex(d)}} = ${fTex(ans)}$.`], { f, a, b: fVal(b) });
  },
};

/* ================================================================ export */

export const GENERATORS = { ...PC, ...C };

const s12 = (id, name, topic, std, gen, params, keywords = []) => ({ id, name, grade: "12", subject: "trig", topic, std, gen, ...(params ? { params } : {}), keywords });
const sc = (id, name, topic, std, gen, params, keywords = []) => ({ id, name, grade: "college", subject: "calculus", topic, std, gen, ...(params ? { params } : {}), keywords });

export const SKILLS = [
  s12("pc-deg-to-rad", "Degrees to radians", "Angles", "HSF.TF.A.1", "pc.degRad", { dir: "d2r" }, ["radian measure", "convert angles"]),
  s12("pc-rad-to-deg", "Radians to degrees", "Angles", "HSF.TF.A.1", "pc.degRad", { dir: "r2d" }, ["radian measure", "convert angles"]),
  s12("pc-coterminal", "Coterminal angles", "Angles", "HSF.TF.A.2", "pc.coterminal", null, ["full turn"]),
  s12("pc-reference-angle", "Reference angles", "Angles", "HSF.TF.A.2", "pc.refAngle", null, ["quadrant"]),
  s12("pc-unit-circle-deg", "Unit circle values (degrees)", "Unit circle", "HSF.TF.A.3", "pc.unitCircle", { unit: "deg" }, ["exact values", "special angles"]),
  s12("pc-unit-circle-rad", "Unit circle values (radians)", "Unit circle", "HSF.TF.A.3", "pc.unitCircle", { unit: "rad" }, ["exact values", "special angles"]),
  s12("pc-reciprocal-trig", "Secant, cosecant and cotangent values", "Unit circle", "HSF.TF.A.3", "pc.unitCircle", { unit: "deg", recip: true }, ["sec", "csc", "cot"]),
  s12("pc-quadrant-signs", "Signs of trig functions by quadrant", "Unit circle", "HSF.TF.A.2", "pc.quadrantSigns", null, ["ASTC", "quadrants"]),
  s12("pc-graph-amp-period", "Amplitude and period of sinusoids", "Trig graphs", "HSF.TF.B.5", "pc.trigGraph", { ask: "ampPeriod" }, ["sine graph", "cosine graph"]),
  s12("pc-graph-phase-midline", "Phase shift and midline", "Trig graphs", "HSF.BF.B.3", "pc.trigGraph", { ask: "phaseMid" }, ["horizontal shift", "vertical shift"]),
  s12("pc-inverse-trig", "Inverse trig functions", "Inverse trig", "HSF.TF.B.7", "pc.inverseTrig", null, ["arcsin", "arccos", "arctan", "principal value"]),
  s12("pc-right-triangle", "Solve right triangles", "Triangle trig", "HSG.SRT.C.8", "pc.rightTri", null, ["SOHCAHTOA"]),
  s12("pc-law-of-sines", "Law of sines", "Triangle trig", "HSG.SRT.D.11", "pc.lawSines", null, ["oblique triangles"]),
  s12("pc-law-of-cosines", "Law of cosines", "Triangle trig", "HSG.SRT.D.11", "pc.lawCosines", null, ["oblique triangles", "SAS", "SSS"]),
  s12("pc-triangle-area", "Area of a triangle with sine", "Triangle trig", "HSG.SRT.D.9", "pc.triArea", null, ["1/2 ab sin C", "Heron"]),
  s12("pc-trig-identities", "Simplify with trig identities", "Identities", "HSF.TF.C.8", "pc.identity", null, ["Pythagorean identity", "simplify"]),
  s12("pc-trig-equations", "Solve trig equations", "Identities", "HSF.TF.B.7", "pc.trigEq", null, ["solve on [0, 2pi)"]),
  s12("pc-sum-difference", "Sum and difference formulas", "Identities", "HSF.TF.C.9", "pc.sumDiff", null, ["exact values", "sin(a+b)"]),
  s12("pc-double-angle", "Double-angle formulas", "Identities", "HSF.TF.C.9", "pc.doubleAngle", null, ["sin 2x", "cos 2x"]),
  s12("pc-vector-magnitude", "Magnitude of a vector", "Vectors", "HN.VM.A.3", "pc.vecMag", null, ["length", "norm"]),
  s12("pc-vector-direction", "Direction angle of a vector", "Vectors", "HN.VM.A.1", "pc.vecDir", null, ["components", "bearing"]),
  s12("pc-vector-operations", "Add and scale vectors", "Vectors", "HN.VM.B.4", "pc.vecOps", null, ["vector addition", "scalar multiple"]),
  s12("pc-dot-product", "Dot product", "Vectors", "HN.VM.B.4", "pc.dot", null, ["perpendicular", "scalar product"]),
  s12("pc-angle-between-vectors", "Angle between vectors", "Vectors", "HN.VM.B.4", "pc.vecAngle", null, ["dot product"]),
  s12("pc-unit-vector", "Unit vectors", "Vectors", "HN.VM.B.5", "pc.unitVec", null, ["normalise"]),
  s12("pc-polar-to-rect", "Polar to rectangular", "Polar & complex", "HN.CN.B.4", "pc.polar", { dir: "p2r" }, ["polar coordinates"]),
  s12("pc-rect-to-polar", "Rectangular to polar", "Polar & complex", "HN.CN.B.4", "pc.polar", { dir: "r2p" }, ["polar coordinates"]),
  s12("pc-de-moivre", "De Moivre's theorem", "Polar & complex", "HN.CN.B.5", "pc.deMoivre", null, ["complex powers", "polar form"]),
  s12("pc-conic-type", "Identify conic sections", "Conics", "HSG.GPE.A.3", "pc.conicType", null, ["circle", "ellipse", "parabola", "hyperbola"]),
  s12("pc-circle-equation", "Circle centre and radius", "Conics", "HSG.GPE.A.1", "pc.circle", null, ["complete the square"]),
  s12("pc-parabola-focus", "Parabola vertex, focus and directrix", "Conics", "HSG.GPE.A.2", "pc.parabola", null, ["focus", "directrix"]),
  s12("pc-ellipse", "Ellipses: axes and foci", "Conics", "HSG.GPE.A.3", "pc.ellipseHyp", { type: "ellipse" }, ["foci", "major axis"]),
  s12("pc-hyperbola", "Hyperbolas: axes and foci", "Conics", "HSG.GPE.A.3", "pc.ellipseHyp", { type: "hyperbola" }, ["foci", "transverse axis"]),
  s12("pc-parametric", "Eliminate the parameter", "Parametric", "HSF.IF.C.7", "pc.parametric", null, ["parametric equations"]),
  s12("pc-limits-intro", "Introduction to limits", "Limits preview", "HSF.IF.C.7", "pc.limitIntro", null, ["table of values", "factor and cancel"]),
  s12("pc-domain", "Domain of functions", "Function analysis", "HSF.IF.B.5", "pc.domain", null, ["rational", "radical", "logarithm"]),
  s12("pc-vertical-asymptotes", "Vertical asymptotes and holes", "Function analysis", "HSF.IF.C.7d", "pc.asymptotes", { ask: "vertical" }, ["rational functions"]),
  s12("pc-horizontal-asymptotes", "Horizontal asymptotes", "Function analysis", "HSF.IF.C.7d", "pc.asymptotes", { ask: "horizontal" }, ["rational functions", "end behaviour"]),
  s12("pc-end-behavior", "End behaviour of polynomials", "Function analysis", "HSF.IF.C.7c", "pc.endBehavior", null, ["leading term"]),
  s12("pc-series-sums", "Sigma notation and series sums", "Sequences & series", "HSA.SSE.B.4", "pc.series", null, ["arithmetic series", "geometric series"]),
  s12("pc-logarithms", "Logarithm review", "Exponentials & logs", "HSF.LE.A.4", "pc.logs", null, ["log equations", "evaluate logs"]),

  sc("calc-limit-substitution", "Limits by direct substitution", "Limits", "AP.CALC.LIM-1", "c.limSub", null, ["continuity"]),
  sc("calc-limit-factor", "Limits by factoring", "Limits", "AP.CALC.LIM-1.E", "c.limFactor", null, ["0/0", "cancel"]),
  sc("calc-limit-conjugate", "Limits by rationalising", "Limits", "AP.CALC.LIM-1.E", "c.limRational", null, ["conjugate", "square root"]),
  sc("calc-limit-infinity", "Limits at infinity", "Limits", "AP.CALC.LIM-2.D", "c.limInfinity", null, ["horizontal asymptote"]),
  sc("calc-limit-one-sided", "One-sided limits", "Limits", "AP.CALC.LIM-1.C", "c.limOneSided", null, ["piecewise", "left-hand limit"]),
  sc("calc-limit-trig", "Special trig limits", "Limits", "AP.CALC.LIM-1.E", "c.limTrig", null, ["sin x / x"]),
  sc("calc-continuity-k", "Make a function continuous", "Continuity", "AP.CALC.LIM-2.A", "c.continuity", null, ["piecewise", "find k"]),
  sc("calc-discontinuity-type", "Types of discontinuity", "Continuity", "AP.CALC.LIM-2.B", "c.discType", null, ["removable", "jump", "infinite"]),
  sc("calc-derivative-definition", "Derivative from the definition", "Derivatives", "AP.CALC.CHA-2.B", "c.defDerivative", null, ["difference quotient", "limit definition"]),
  sc("calc-power-rule", "Power rule", "Derivatives", "AP.CALC.FUN-3.A", "c.powerRule", null, ["negative and fractional exponents"]),
  sc("calc-polynomial-derivative", "Sum and constant-multiple rules", "Derivatives", "AP.CALC.FUN-3.A", "c.polyDeriv", null, ["polynomials"]),
  sc("calc-product-rule", "Product rule", "Derivatives", "AP.CALC.FUN-3.B", "c.productRule", null, ["uv"]),
  sc("calc-quotient-rule", "Quotient rule", "Derivatives", "AP.CALC.FUN-3.B", "c.quotientRule", null, ["u/v"]),
  sc("calc-chain-rule", "Chain rule", "Derivatives", "AP.CALC.FUN-3.C", "c.chainRule", null, ["composite functions"]),
  sc("calc-trig-derivatives", "Derivatives of trig functions", "Derivatives", "AP.CALC.FUN-3.A", "c.trigDeriv", null, ["sin", "cos", "tan", "sec"]),
  sc("calc-exp-log-derivatives", "Derivatives of exponentials and logs", "Derivatives", "AP.CALC.FUN-3.A", "c.expLogDeriv", null, ["e^x", "ln x"]),
  sc("calc-implicit", "Implicit differentiation", "Derivatives", "AP.CALC.FUN-3.D", "c.implicit", null, ["dy/dx at a point"]),
  sc("calc-higher-order", "Higher-order derivatives", "Derivatives", "AP.CALC.FUN-3.F", "c.higherOrder", null, ["second derivative"]),
  sc("calc-tangent-line", "Tangent line equations", "Applications of derivatives", "AP.CALC.CHA-3.F", "c.tangentLine", { normal: false }, ["linearisation"]),
  sc("calc-normal-line", "Normal line equations", "Applications of derivatives", "AP.CALC.CHA-3.F", "c.tangentLine", { normal: true }, ["perpendicular"]),
  sc("calc-rate-of-change", "Instantaneous rate of change", "Applications of derivatives", "AP.CALC.CHA-3.A", "c.rateOfChange", null, ["velocity", "acceleration", "marginal cost"]),
  sc("calc-related-rates", "Related rates", "Applications of derivatives", "AP.CALC.CHA-3.E", "c.relatedRates", null, ["ladder", "balloon", "cone"]),
  sc("calc-optimization", "Optimisation", "Applications of derivatives", "AP.CALC.FUN-4.C", "c.optimization", null, ["maximum area", "box volume"]),
  sc("calc-critical-points", "Critical points", "Analysing functions", "AP.CALC.FUN-4.A", "c.criticalPoints", null, ["f'(x) = 0"]),
  sc("calc-increasing-decreasing", "Increasing and decreasing intervals", "Analysing functions", "AP.CALC.FUN-4.A", "c.monotonic", null, ["first derivative test"]),
  sc("calc-local-extrema", "Local maxima and minima", "Analysing functions", "AP.CALC.FUN-4.A", "c.extrema", null, ["second derivative test"]),
  sc("calc-concavity", "Concavity and inflection points", "Analysing functions", "AP.CALC.FUN-4.A", "c.concavity", null, ["second derivative"]),
  sc("calc-mean-value-theorem", "Mean Value Theorem", "Analysing functions", "AP.CALC.FUN-1.B", "c.mvt", null, ["MVT"]),
  sc("calc-lhopital", "L'Hôpital's rule", "Limits", "AP.CALC.LIM-4.A", "c.lhopital", null, ["indeterminate forms"]),
  sc("calc-antiderivative-power", "Antiderivatives: power rule", "Integrals", "AP.CALC.FUN-6.C", "c.antiderivPower", null, ["indefinite integral"]),
  sc("calc-antiderivative-trig-exp", "Antiderivatives: trig and exponential", "Integrals", "AP.CALC.FUN-6.C", "c.antiderivTrigExp", null, ["indefinite integral"]),
  sc("calc-u-substitution", "Integration by substitution", "Integrals", "AP.CALC.FUN-6.D", "c.uSub", null, ["u-sub"]),
  sc("calc-definite-integral", "Definite integrals (FTC)", "Integrals", "AP.CALC.FUN-6.B", "c.definite", null, ["fundamental theorem"]),
  sc("calc-area-between-curves", "Area between curves", "Applications of integrals", "AP.CALC.CHA-5.A", "c.areaBetween", null, ["region"]),
  sc("calc-average-value", "Average value of a function", "Applications of integrals", "AP.CALC.CHA-4.B", "c.averageValue", null, ["mean value"]),
  sc("calc-riemann-sums", "Riemann sums", "Integrals", "AP.CALC.LIM-5.A", "c.riemann", null, ["left", "right", "midpoint"]),
  sc("calc-integration-by-parts", "Integration by parts", "Integrals", "AP.CALC.LIM-6.A", "c.byParts", null, ["u dv"]),
  sc("calc-geometric-series", "Geometric series sums", "Series", "AP.CALC.LIM-7.A", "c.geomSeries", null, ["repeating decimals"]),
  sc("calc-series-tests", "Convergence tests", "Series", "AP.CALC.LIM-7.A", "c.seriesTests", null, ["p-series", "ratio test", "alternating"]),
  sc("calc-taylor-coefficients", "Maclaurin series coefficients", "Series", "AP.CALC.LIM-8.B", "c.taylor", null, ["Taylor", "power series"]),
  sc("calc-differential-equations", "Separable differential equations", "Differential equations", "AP.CALC.FUN-7.D", "c.diffEq", null, ["exponential growth", "half-life"]),
  sc("calc-inverse-derivative", "Derivatives of inverse functions", "Derivatives", "AP.CALC.FUN-3.E", "c.inverseDeriv", null, ["inverse function"]),
];
