// FreeTools round 3 (calc3): pure maths helpers for significant figures,
// ratios, triangles, shapes, combinatorics, the normal distribution,
// regression, symbolic derivatives / numeric calculus, complex numbers,
// bitwise & IEEE 754, sequences, modular arithmetic and simple charts.
// No DOM here; tested in tests/calc3.test.mjs.
import { parse, evalTree, ExprError } from "./expr.js";

const DEG = Math.PI / 180;
const clean = (x, d = 12) => (Number.isFinite(x) ? parseFloat(x.toPrecision(d)) : x);

/* ========================================================= significant figures */
// Count significant figures in a typed number string. Trailing zeros of a whole
// number without a decimal point are ambiguous ("1200" → 2 to 4).
export function countSigFigs(input) {
  let s = String(input).trim().replace(/[\s_,]/g, "").replace(/^[+-]/, "");
  s = s.replace(/[eE×x].*$/, "").replace(/\*10\^.*$/, "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const hasPoint = s.includes(".");
  const digits = s.replace(".", "");
  const lead = digits.replace(/^0+/, "");
  if (!lead) return { count: hasPoint ? Math.max(1, (s.split(".")[1] || "").length) : 1, ambiguous: false, zero: true };
  if (hasPoint) return { count: lead.length, ambiguous: false };
  const core = lead.replace(/0+$/, "");
  return { count: core.length, max: lead.length, ambiguous: core.length !== lead.length };
}
// Turn "1.23e-5" / "4.5e+7" into plain decimal digits.
export function plainNumber(str) {
  const m = /^(-?)(\d+)(?:\.(\d+))?e([+-]?\d+)$/i.exec(String(str));
  if (!m) return String(str);
  const [, sign, ip, fp = "", es] = m;
  const e = +es;
  let digits = ip + fp, point = ip.length + e;
  if (point <= 0) return sign + "0." + "0".repeat(-point) + digits;
  if (point >= digits.length) return sign + digits + "0".repeat(point - digits.length);
  return sign + digits.slice(0, point) + "." + digits.slice(point);
}
// Round to n significant figures, as a plain-notation string ("0.0046", "123000").
export function roundSig(x, n) {
  if (!Number.isFinite(x)) return String(x);
  n = Math.max(1, Math.min(100, Math.round(n)));
  if (x === 0) return n > 1 ? "0." + "0".repeat(n - 1) : "0";
  return plainNumber(x.toPrecision(n).replace(/^(-?\d+(?:\.\d+)?)e\+?/, "$1e"));
}
// Round to d decimal places (half away from zero), as a string.
export function roundDecimals(x, d) {
  if (!Number.isFinite(x)) return String(x);
  d = Math.max(0, Math.min(100, Math.round(d)));
  // Doubles have no digits after the point at this size: just pad.
  if (Math.abs(x) >= 2 ** 53) return plainNumber(String(x).replace("e+", "e")).replace(/\..*$/, "") + (d ? "." + "0".repeat(d) : "");
  // Shift the decimal point in the string form ("1.005e2"), which avoids 1.005 * 100 = 100.49999;
  // using the exponent of String(x) keeps tiny values like 1e-7 working.
  const [m, e = "0"] = String(Math.abs(x)).split("e");
  const R = Math.round(Number(m + "e" + (+e + d)));
  const r = Math.sign(x) * Number(R + "e-" + d);
  return plainNumber(r.toFixed(d));
}
// Scientific / engineering notation: { mantissa: "4.56", exp: -3 }.
export function sciParts(x, sig = 6, eng = false) {
  if (!Number.isFinite(x) || x === 0) return { mantissa: x === 0 ? "0" : String(x), exp: 0 };
  let [m, e] = x.toExponential(Math.max(0, sig - 1)).split("e");
  let exp = +e;
  if (eng) {
    const shift = ((exp % 3) + 3) % 3;
    exp -= shift;
    const mv = parseFloat(m) * 10 ** shift;
    const intDigits = String(Math.trunc(Math.abs(mv))).length;
    m = mv.toFixed(Math.max(0, sig - intDigits));
  }
  return { mantissa: m, exp };
}

/* ======================================================================= ratios */
const decimals = (x) => { const s = plainNumber(String(x)); const i = s.indexOf("."); return i < 0 ? 0 : s.length - i - 1; };
function gcdN(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }
// Simplify a ratio of any length; decimals are scaled to whole numbers first.
export function simplifyRatio(parts) {
  if (!parts.length || parts.some((p) => !Number.isFinite(p))) return null;
  const k = 10 ** Math.min(9, Math.max(...parts.map(decimals)));
  const ints = parts.map((p) => Math.round(p * k));
  const g = ints.reduce(gcdN, 0) || 1;
  return ints.map((p) => p / g);
}
// a : b = c : d with exactly one unknown (null/NaN).
export function solveProportion(a, b, c, d) {
  const v = [a, b, c, d].map((x) => (x === null || x === undefined || Number.isNaN(x) ? null : x));
  const miss = v.findIndex((x) => x === null);
  if (miss < 0 || v.filter((x) => x === null).length > 1) return null;
  [a, b, c, d] = v;
  if (miss === 0) return (b * c) / d;
  if (miss === 1) return (a * d) / c;
  if (miss === 2) return (a * d) / b;
  return (b * c) / a;
}
export function aspectResize(w, h, { width, height }) {
  if (width != null && Number.isFinite(width)) return { width, height: (width * h) / w };
  if (height != null && Number.isFinite(height)) return { width: (height * w) / h, height };
  return null;
}
// Closest "nice" name for an aspect ratio (16:9, 4:3...).
export function aspectName(w, h) {
  const known = [[16, 9], [4, 3], [3, 2], [1, 1], [21, 9], [16, 10], [5, 4], [9, 16], [3, 4], [2, 3], [4, 5], [2, 1], [32, 9]];
  const r = w / h;
  for (const [a, b] of known) if (Math.abs(r - a / b) < 0.01) return `${a}:${b}`;
  return null;
}

/* ===================================================================== triangle */
// Solve a triangle from any three of a, b, c (sides) and A, B, C (degrees),
// with at least one side. Returns an array of solutions (0, 1 or 2).
export function solveTriangle(given) {
  const g = {};
  for (const k of ["a", "b", "c", "A", "B", "C"]) { const v = given[k]; if (v !== null && v !== undefined && v !== "" && Number.isFinite(+v)) g[k] = +v; }
  const sides = ["a", "b", "c"].filter((k) => k in g), angles = ["A", "B", "C"].filter((k) => k in g);
  if (sides.length + angles.length !== 3) throw new Error("Enter exactly three values.");
  if (!sides.length) throw new Error("Enter at least one side: angles alone fix the shape but not the size.");
  if (sides.some((k) => g[k] <= 0)) throw new Error("Sides must be greater than 0.");
  if (angles.some((k) => g[k] <= 0 || g[k] >= 180)) throw new Error("Angles must be between 0° and 180°.");
  const opp = { a: "A", b: "B", c: "C", A: "a", B: "b", C: "c" };
  const finish = (t) => {
    const s = (t.a + t.b + t.c) / 2;
    const area = 0.5 * t.a * t.b * Math.sin(t.C * DEG);
    return { ...t, area, perimeter: 2 * s, ha: (2 * area) / t.a, hb: (2 * area) / t.b, hc: (2 * area) / t.c, inradius: area / s, circumradius: t.a / (2 * Math.sin(t.A * DEG)) };
  };
  const lawCosAngle = (x, y, z) => Math.acos(Math.max(-1, Math.min(1, (y * y + z * z - x * x) / (2 * y * z)))) / DEG;
  if (sides.length === 3) {
    const { a, b, c } = g;
    if (a + b <= c || a + c <= b || b + c <= a) throw new Error("These sides can't make a triangle: each side must be shorter than the other two together.");
    const A = lawCosAngle(a, b, c), B = lawCosAngle(b, a, c);
    return [finish({ a, b, c, A, B, C: 180 - A - B })];
  }
  if (angles.length === 2) {
    const third = ["A", "B", "C"].find((k) => !(k in g));
    const T = { ...g, [third]: 180 - g[angles[0]] - g[angles[1]] };
    if (T[third] <= 0) throw new Error("The angles add up to 180° or more.");
    const s = sides[0], k = g[s] / Math.sin(T[opp[s]] * DEG);
    for (const x of ["a", "b", "c"]) if (!(x in T)) T[x] = k * Math.sin(T[opp[x]] * DEG);
    return [finish(T)];
  }
  // Two sides and one angle.
  const ang = angles[0], angSide = opp[ang];
  if (!(angSide in g)) {
    // SAS: the angle is between the two sides.
    const [x, y] = sides;
    const z = Math.sqrt(g[x] ** 2 + g[y] ** 2 - 2 * g[x] * g[y] * Math.cos(g[ang] * DEG));
    const T = { ...g, [angSide]: z };
    T[opp[x]] = lawCosAngle(T[x], T[y], z);
    T[opp[y]] = 180 - g[ang] - T[opp[x]];
    return [finish(T)];
  }
  // SSA (ambiguous case).
  const other = sides.find((s) => s !== angSide);
  const sinO = (g[other] * Math.sin(g[ang] * DEG)) / g[angSide];
  if (sinO > 1 + 1e-12) throw new Error("No triangle fits these values (the side opposite the angle is too short).");
  const o1 = Math.asin(Math.min(1, sinO)) / DEG;
  const cands = [o1];
  if (Math.abs(o1 - 90) > 1e-6) cands.push(180 - o1); // sin = 1 (to rounding): one right triangle, not two
  const out = [];
  const third = ["a", "b", "c"].find((s) => s !== angSide && s !== other);
  for (const o of cands) {
    const rest = 180 - g[ang] - o;
    if (rest <= 1e-9) continue;
    const T = { ...g, [opp[other]]: o, [opp[third]]: rest };
    T[third] = (g[angSide] / Math.sin(g[ang] * DEG)) * Math.sin(rest * DEG);
    out.push(finish(T));
  }
  if (!out.length) throw new Error("No triangle fits these values.");
  return out;
}

/* ===================================================================== shapes */
const PI = Math.PI;
export const SHAPES = {
  circle: { name: "Circle", d: [["r", "Radius"]], f: ({ r }) => ({ area: PI * r * r, perimeter: 2 * PI * r, diameter: 2 * r }), formula: "A = πr², C = 2πr" },
  rectangle: { name: "Rectangle", d: [["l", "Length"], ["w", "Width"]], f: ({ l, w }) => ({ area: l * w, perimeter: 2 * (l + w), diagonal: Math.hypot(l, w) }), formula: "A = l·w, P = 2(l + w)" },
  square: { name: "Square", d: [["s", "Side"]], f: ({ s }) => ({ area: s * s, perimeter: 4 * s, diagonal: s * Math.SQRT2 }), formula: "A = s², P = 4s" },
  triangle: { name: "Triangle (base & height)", d: [["b", "Base"], ["h", "Height"]], f: ({ b, h }) => ({ area: 0.5 * b * h }), formula: "A = ½·b·h" },
  trapezoid: { name: "Trapezoid", d: [["a", "Side a (top)"], ["b", "Side b (bottom)"], ["h", "Height"]], f: ({ a, b, h }) => ({ area: ((a + b) / 2) * h }), formula: "A = ½(a + b)·h" },
  parallelogram: { name: "Parallelogram", d: [["b", "Base"], ["h", "Height"], ["s", "Side"]], f: ({ b, h, s }) => ({ area: b * h, perimeter: s ? 2 * (b + s) : NaN }), formula: "A = b·h, P = 2(b + s)" },
  ellipse: { name: "Ellipse", d: [["a", "Semi-axis a"], ["b", "Semi-axis b"]], f: ({ a, b }) => ({ area: PI * a * b, perimeter: PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) }), formula: "A = πab, P ≈ π[3(a+b) − √((3a+b)(a+3b))] (Ramanujan)" },
  sector: { name: "Circle sector", d: [["r", "Radius"], ["deg", "Angle (°)"]], f: ({ r, deg }) => ({ area: (PI * r * r * deg) / 360, arc: (2 * PI * r * deg) / 360, perimeter: 2 * r + (2 * PI * r * deg) / 360 }), formula: "A = πr²·θ/360" },
  polygon: { name: "Regular polygon", d: [["n", "Number of sides"], ["s", "Side"]], f: ({ n, s }) => ({ area: (n * s * s) / (4 * Math.tan(PI / n)), perimeter: n * s }), formula: "A = n·s² / (4·tan(π/n))" },
  cube: { name: "Cube", d: [["s", "Side"]], f: ({ s }) => ({ volume: s ** 3, surface: 6 * s * s, diagonal: s * Math.sqrt(3) }), formula: "V = s³, S = 6s²" },
  box: { name: "Box (cuboid)", d: [["l", "Length"], ["w", "Width"], ["h", "Height"]], f: ({ l, w, h }) => ({ volume: l * w * h, surface: 2 * (l * w + l * h + w * h), diagonal: Math.sqrt(l * l + w * w + h * h) }), formula: "V = l·w·h, S = 2(lw + lh + wh)" },
  sphere: { name: "Sphere", d: [["r", "Radius"]], f: ({ r }) => ({ volume: (4 / 3) * PI * r ** 3, surface: 4 * PI * r * r }), formula: "V = 4/3·πr³, S = 4πr²" },
  hemisphere: { name: "Hemisphere", d: [["r", "Radius"]], f: ({ r }) => ({ volume: (2 / 3) * PI * r ** 3, surface: 3 * PI * r * r }), formula: "V = 2/3·πr³, S = 3πr²" },
  cylinder: { name: "Cylinder", d: [["r", "Radius"], ["h", "Height"]], f: ({ r, h }) => ({ volume: PI * r * r * h, surface: 2 * PI * r * (r + h), lateral: 2 * PI * r * h }), formula: "V = πr²h, S = 2πr(r + h)" },
  cone: { name: "Cone", d: [["r", "Radius"], ["h", "Height"]], f: ({ r, h }) => { const sl = Math.hypot(r, h); return { volume: (PI * r * r * h) / 3, surface: PI * r * (r + sl), slant: sl }; }, formula: "V = πr²h/3, S = πr(r + √(r²+h²))" },
  pyramid: { name: "Square pyramid", d: [["s", "Base side"], ["h", "Height"]], f: ({ s, h }) => { const sl = Math.hypot(s / 2, h); return { volume: (s * s * h) / 3, surface: s * s + 2 * s * sl, slant: sl }; }, formula: "V = s²h/3, S = s² + 2s·√((s/2)²+h²)" },
  torus: { name: "Torus", d: [["R", "Major radius"], ["r", "Tube radius"]], f: ({ R, r }) => ({ volume: 2 * PI * PI * R * r * r, surface: 4 * PI * PI * R * r }), formula: "V = 2π²Rr², S = 4π²Rr" },
};
export function shapeCalc(id, dims) {
  const s = SHAPES[id];
  if (!s) return null;
  const v = {};
  for (const [k] of s.d) { v[k] = +dims[k]; }
  const need = s.d.filter(([k]) => !(id === "parallelogram" && k === "s"));
  if (need.some(([k]) => !(v[k] > 0))) return null;
  if (id === "polygon" && !(v.n >= 3 && Number.isInteger(v.n))) return null;
  return s.f(v);
}

/* ============================================================== combinatorics */
const big = (n) => BigInt(n);
export function factBig(n) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 0) throw new Error("Factorial needs a whole number ≥ 0.");
  if (n > 20000) throw new Error("That factorial is too big to show (limit 20000).");
  let r = 1n;
  for (let i = 2n; i <= big(n); i++) r *= i;
  return r;
}
export function nCrBig(n, r) {
  n = big(n); r = big(r);
  if (r < 0n || r > n) return 0n;
  if (r > n - r) r = n - r;
  let x = 1n;
  for (let i = 1n; i <= r; i++) x = (x * (n - r + i)) / i;
  return x;
}
export function nPrBig(n, r) {
  n = big(n); r = big(r);
  if (r < 0n || r > n) return 0n;
  let x = 1n;
  for (let i = 0n; i < r; i++) x *= n - i;
  return x;
}
export const comboRep = (n, r) => nCrBig(big(n) + big(r) - 1n, r);
export const permRep = (n, r) => big(n) ** big(r);
// log Γ(x) (Lanczos), for big binomials.
export function lgamma(x) {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(PI / Math.abs(Math.sin(PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
export function binomPmf(n, k, p) {
  if (k < 0 || k > n || !Number.isInteger(k)) return 0;
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  return Math.exp(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}
// { exactly, atMost, atLeast, less, more, mean, sd }
export function binomial(n, k, p) {
  let le = 0;
  for (let i = 0; i <= Math.min(k, n); i++) le += binomPmf(n, i, p);
  const ex = binomPmf(n, k, p);
  le = Math.min(1, le);
  return { exactly: ex, atMost: le, less: Math.max(0, le - ex), atLeast: Math.min(1, Math.max(0, 1 - le + ex)), more: Math.max(0, 1 - le), mean: n * p, sd: Math.sqrt(n * p * (1 - p)) };
}
// Probability → odds "a : b" (in favour), simplified with small integers when close.
export function oddsFromP(p) {
  if (!(p > 0 && p < 1)) return null;
  const f = p / (1 - p);
  for (let b = 1; b <= 1000; b++) { const a = f * b; if (Math.abs(a - Math.round(a)) < 1e-9 * Math.max(1, a)) return { for: `${Math.round(a)} : ${b}`, against: `${b} : ${Math.round(a)}`, decimal: 1 / p }; }
  return { for: `${clean(f, 6)} : 1`, against: `1 : ${clean(f, 6)}`, decimal: 1 / p };
}

/* ======================================================== normal distribution */
export const normPdf = (x, mu = 0, sd = 1) => Math.exp(-0.5 * ((x - mu) / sd) ** 2) / (sd * Math.sqrt(2 * PI));
// Standard normal CDF: Marsaglia's series in the middle, continued fraction in the tails.
export function phi(z) {
  if (Number.isNaN(z)) return NaN;
  if (z === Infinity) return 1;
  if (z === -Infinity) return 0;
  const az = Math.abs(z);
  if (az < 3) {
    let s = z, t = z, b = z * z;
    for (let i = 3; i < 400; i += 2) { t *= b / i; const ns = s + t; if (ns === s) break; s = ns; }
    return 0.5 + s * Math.exp(-0.5 * b - 0.91893853320467274178);
  }
  // Upper tail Q(az) = φ(az) / (az + 1/(az + 2/(az + 3/(az + ...)))) via Lentz.
  const tiny = 1e-300;
  let f = az, C = az, D = 0;
  for (let i = 1; i < 500; i++) {
    D = az + i * D; D = Math.abs(D) < tiny ? tiny : D; D = 1 / D;
    C = az + i / C; C = Math.abs(C) < tiny ? tiny : C;
    const del = C * D; f *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  const q = normPdf(az) / f;
  return z > 0 ? 1 - q : q;
}
export const normCdf = (x, mu = 0, sd = 1) => phi((x - mu) / sd);
// Inverse standard normal (Acklam) + one Halley step → ~1e-15.
export function ppf(p) {
  if (!(p > 0 && p < 1)) return p === 0 ? -Infinity : p === 1 ? Infinity : NaN;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let x;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else if (p <= 1 - pl) { const q = p - 0.5, r = q * q; x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  else { const q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  for (let i = 0; i < 2; i++) {
    const e = phi(x) - p, u = e * Math.sqrt(2 * PI) * Math.exp((x * x) / 2);
    x = x - u / (1 + (x * u) / 2);
  }
  return x;
}

/* ================================================================= regression */
export function parsePairs(text) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const nums = line.trim().split(/[\s,;\t]+/).filter(Boolean).map(Number);
    if (nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) out.push([nums[0], nums[1]]);
  }
  return out;
}
function linFit(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r: sxy / Math.sqrt(sxx * syy) };
}
function solve3(M, v) {
  const A = M.map((r, i) => [...r, v[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-300) return null;
    for (let r = 0; r < 3; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r, i) => r[3] / r[i]);
}
// model: linear | exp | power | quad | log. Returns { model, params, predict, r2, r?, equation }.
export function regress(pairs, model = "linear") {
  if (pairs.length < 2) throw new Error("Enter at least two x,y pairs.");
  const xs = pairs.map((p) => p[0]), ys = pairs.map((p) => p[1]);
  let fit;
  if (model === "linear") {
    if (new Set(xs).size < 2) throw new Error("The x values must not all be the same.");
    const l = linFit(xs, ys);
    fit = { params: { a: l.slope, b: l.intercept }, r: l.r, predict: (x) => l.slope * x + l.intercept };
  } else if (model === "exp") {
    if (ys.some((y) => y <= 0)) throw new Error("An exponential fit needs every y above 0.");
    const l = linFit(xs, ys.map(Math.log));
    const a = Math.exp(l.intercept), b = l.slope;
    fit = { params: { a, b }, predict: (x) => a * Math.exp(b * x) };
  } else if (model === "power") {
    if (ys.some((y) => y <= 0) || xs.some((x) => x <= 0)) throw new Error("A power fit needs every x and y above 0.");
    const l = linFit(xs.map(Math.log), ys.map(Math.log));
    const a = Math.exp(l.intercept), b = l.slope;
    fit = { params: { a, b }, predict: (x) => a * x ** b };
  } else if (model === "log") {
    if (xs.some((x) => x <= 0)) throw new Error("A logarithmic fit needs every x above 0.");
    const l = linFit(xs.map(Math.log), ys);
    fit = { params: { a: l.slope, b: l.intercept }, predict: (x) => l.slope * Math.log(x) + l.intercept };
  } else if (model === "quad") {
    if (pairs.length < 3) throw new Error("A quadratic fit needs at least three points.");
    const S = (k) => xs.reduce((s, x) => s + x ** k, 0), T = (k) => xs.reduce((s, x, i) => s + x ** k * ys[i], 0);
    const sol = solve3([[S(4), S(3), S(2)], [S(3), S(2), S(1)], [S(2), S(1), pairs.length]], [T(2), T(1), T(0)]);
    if (!sol) throw new Error("Can't fit a curve to these points.");
    const [a, b, c] = sol;
    fit = { params: { a, b, c }, predict: (x) => a * x * x + b * x + c };
  } else throw new Error("Unknown model");
  const my = ys.reduce((s, y) => s + y, 0) / ys.length;
  let ssr = 0, sst = 0;
  ys.forEach((y, i) => { ssr += (y - fit.predict(xs[i])) ** 2; sst += (y - my) ** 2; });
  fit.r2 = sst ? 1 - ssr / sst : 1;
  fit.model = model;
  const n = (x) => String(clean(x, 6));
  const sgn = (x) => (x < 0 ? ` − ${n(-x)}` : ` + ${n(x)}`);
  const p = fit.params;
  fit.equation = model === "linear" ? `y = ${n(p.a)}x${sgn(p.b)}` : model === "exp" ? `y = ${n(p.a)}·e^(${n(p.b)}x)` : model === "power" ? `y = ${n(p.a)}·x^${n(p.b)}`
    : model === "log" ? `y = ${n(p.a)}·ln(x)${sgn(p.b)}` : `y = ${n(p.a)}x²${sgn(p.b)}x${sgn(p.c)}`;
  return fit;
}

/* ============================================================ symbolic calculus */
const num = (v) => ({ num: v });
const isNum = (n, v) => n && "num" in n && (v === undefined || n.num === v);
const op = (o, a, b) => ({ op: o, a, b });
const fn = (f, a) => ({ fn: f, args: [a] });
const neg = (a) => ({ op: "neg", a });
// Simplify: fold constants, drop identities, tidy signs.
export function simplify(n) {
  if (!n || "num" in n || "id" in n) return n;
  if (n.fn) {
    const args = n.args.map(simplify);
    const r = { fn: n.fn, args };
    if (n.fn === "ln" && args[0].id === "e") return num(1);
    if (args.every((a) => "num" in a) && ["sqrt", "exp", "ln", "sin", "cos", "abs"].includes(n.fn)) {
      const v = evalTree(r);
      if (Number.isInteger(v)) return num(v);
    }
    return r;
  }
  const a = simplify(n.a), b = n.b ? simplify(n.b) : undefined;
  if (n.op === "neg") {
    if ("num" in a) return num(-a.num);
    if (a.op === "neg") return a.a;
    return neg(a);
  }
  if (a && b && "num" in a && "num" in b && ["+", "-", "*", "/", "^"].includes(n.op)) {
    const v = evalTree(op(n.op, a, b));
    if (Number.isFinite(v) && (Number.isInteger(v) || n.op !== "/")) return num(clean(v, 15));
  }
  switch (n.op) {
    case "+":
      if (isNum(a, 0)) return b;
      if (isNum(b, 0)) return a;
      if (b.op === "neg") return simplify(op("-", a, b.a));
      if ("num" in b && b.num < 0) return op("-", a, num(-b.num));
      if (same(a, b)) return simplify(op("*", num(2), a));
      return op("+", a, b);
    case "-":
      if (isNum(b, 0)) return a;
      if (isNum(a, 0)) return simplify(neg(b));
      if (same(a, b)) return num(0);
      if (b.op === "neg") return simplify(op("+", a, b.a));
      return op("-", a, b);
    case "*":
      if (isNum(a, 0) || isNum(b, 0)) return num(0);
      if (isNum(a, 1)) return b;
      if (isNum(b, 1)) return a;
      if (isNum(a, -1)) return simplify(neg(b));
      if (isNum(b, -1)) return simplify(neg(a));
      if ("num" in b && !("num" in a)) return simplify(op("*", b, a));
      if (a.op === "neg") return simplify(neg(op("*", a.a, b)));
      if (b.op === "neg") return simplify(neg(op("*", a, b.a)));
      if ("num" in a && b.op === "*" && "num" in b.a) return simplify(op("*", num(a.num * b.a.num), b.b));
      if ("num" in a && b.op === "/" && "num" in b.a) return simplify(op("/", num(a.num * b.a.num), b.b));
      if (a.op === "/") return simplify(op("/", op("*", a.a, b), a.b));
      if (b.op === "/") return simplify(op("/", op("*", a, b.a), b.b));
      if (same(a, b)) return op("^", a, num(2));
      if (a.op === "^" && same(a.a, b) && "num" in a.b) return op("^", b, num(a.b.num + 1));
      if (b.op === "^" && same(b.a, a) && "num" in b.b) return op("^", a, num(b.b.num + 1));
      return op("*", a, b);
    case "/":
      if (isNum(a, 0)) return num(0);
      if ("num" in a && a.num < 0) return simplify(neg(op("/", num(-a.num), b)));
      if (a.op === "/") return simplify(op("/", a.a, op("*", a.b, b)));
      if (isNum(b, 1)) return a;
      if (same(a, b)) return num(1);
      if (a.op === "neg") return simplify(neg(op("/", a.a, b)));
      return op("/", a, b);
    case "^":
      if (isNum(b, 0)) return num(1);
      if (isNum(b, 1)) return a;
      if (isNum(a, 1)) return num(1);
      if (a.op === "^" && "num" in a.b && "num" in b) return op("^", a.a, num(a.b.num * b.num));
      return op("^", a, b);
  }
  return b ? { op: n.op, a, b } : { op: n.op, a };
}
function same(x, y) { return JSON.stringify(x) === JSON.stringify(y); }
const hasVar = (n, v) => !!n && (("id" in n && n.id === v) || (n.args && n.args.some((a) => hasVar(a, v))) || hasVar(n.a, v) || hasVar(n.b, v));
// d/dv of an expression tree (radians).
export function diff(n, v = "x") {
  if (!hasVar(n, v)) return num(0);
  if ("id" in n) return num(1);
  if (n.fn) {
    if (n.args.length !== 1) throw new ExprError(`Can't differentiate ${n.fn}() with several values`);
    const u = n.args[0], du = diff(u, v);
    const outer = {
      sin: () => fn("cos", u), cos: () => neg(fn("sin", u)), tan: () => op("/", num(1), op("^", fn("cos", u), num(2))),
      asin: () => op("/", num(1), fn("sqrt", op("-", num(1), op("^", u, num(2))))),
      acos: () => neg(op("/", num(1), fn("sqrt", op("-", num(1), op("^", u, num(2)))))),
      atan: () => op("/", num(1), op("+", num(1), op("^", u, num(2)))),
      sinh: () => fn("cosh", u), cosh: () => fn("sinh", u), tanh: () => op("/", num(1), op("^", fn("cosh", u), num(2))),
      asinh: () => op("/", num(1), fn("sqrt", op("+", op("^", u, num(2)), num(1)))),
      acosh: () => op("/", num(1), fn("sqrt", op("-", op("^", u, num(2)), num(1)))),
      atanh: () => op("/", num(1), op("-", num(1), op("^", u, num(2)))),
      sqrt: () => op("/", num(1), op("*", num(2), fn("sqrt", u))),
      cbrt: () => op("/", num(1), op("*", num(3), op("^", fn("cbrt", u), num(2)))),
      exp: () => fn("exp", u), ln: () => op("/", num(1), u),
      log: () => op("/", num(1), op("*", u, fn("ln", num(10)))), log10: () => op("/", num(1), op("*", u, fn("ln", num(10)))),
      log2: () => op("/", num(1), op("*", u, fn("ln", num(2)))),
      abs: () => fn("sign", u),
    }[n.fn];
    if (!outer) throw new ExprError(`Can't differentiate ${n.fn}()`);
    return op("*", outer(), du);
  }
  const a = n.a, b = n.b;
  switch (n.op) {
    case "neg": return neg(diff(a, v));
    case "+": return op("+", diff(a, v), diff(b, v));
    case "-": return op("-", diff(a, v), diff(b, v));
    case "*": return op("+", op("*", diff(a, v), b), op("*", a, diff(b, v)));
    case "/": return op("/", op("-", op("*", diff(a, v), b), op("*", a, diff(b, v))), op("^", b, num(2)));
    case "^":
      if (!hasVar(b, v)) return op("*", op("*", b, op("^", a, simplify(op("-", b, num(1))))), diff(a, v));
      if (!hasVar(a, v)) return a.id === "e" ? op("*", n, diff(b, v)) : op("*", op("*", n, fn("ln", a)), diff(b, v));
      return op("*", n, op("+", op("*", diff(b, v), fn("ln", a)), op("/", op("*", b, diff(a, v)), a)));
  }
  throw new ExprError(`Can't differentiate '${n.op}'`);
}
const PREC = { "+": 1, "-": 1, "*": 2, "/": 2, mod: 2, neg: 3, "^": 4 };
// Tree → readable string with minimal brackets.
export function treeToString(n) {
  const s = (n, parentPrec = 0, rightOf = null) => {
    if ("num" in n) { const t = String(clean(n.num, 12)); return n.num < 0 && (rightOf || parentPrec >= 3) ? `(${t})` : t; }
    if ("id" in n) return n.id;
    if (n.fn) return `${n.fn}(${n.args.map((a) => s(a)).join(", ")})`;
    if (n.op === "!" || n.op === "%") return s(n.a, 5) + n.op;
    const p = PREC[n.op];
    let out;
    if (n.op === "neg") out = "-" + s(n.a, 2);
    else if (n.op === "^") out = `${s(n.a, p + 0.5)}^${s(n.b, p, "^")}`;
    else if (n.op === "*") {
      const L = s(n.a, p), R = s(n.b, p, "*");
      out = "num" in n.a && n.a.num >= 0 && !("num" in n.b) && /^[a-z(]/i.test(R) ? L + R : `${L}*${R}`;
    } else out = `${s(n.a, p)} ${n.op} ${s(n.b, p, n.op)}`;
    const need = p < parentPrec || (rightOf && p === parentPrec && (rightOf === "-" || rightOf === "/" || rightOf === "mod"));
    return need ? `(${out})` : out;
  };
  return s(n);
}
// Combine like terms of a sum: 2x*cos(x) + 2x*cos(x) → 4x*cos(x).
function collect(n) {
  if (!n || "num" in n || "id" in n) return n;
  if (n.fn) return { fn: n.fn, args: n.args.map(collect) };
  if (n.op !== "+" && n.op !== "-") return n.b ? { op: n.op, a: collect(n.a), b: collect(n.b) } : { op: n.op, a: collect(n.a) };
  const terms = [];
  const walk = (t, sign) => {
    if (t.op === "+") { walk(t.a, sign); walk(t.b, sign); return; }
    if (t.op === "-") { walk(t.a, sign); walk(t.b, -sign); return; }
    if (t.op === "neg") { walk(t.a, -sign); return; }
    t = collect(t);
    let c = sign, body = t;
    if ("num" in t) { c *= t.num; body = null; }
    else if (t.op === "*" && "num" in t.a) { c *= t.a.num; body = t.b; }
    else if (t.op === "*" && t.a.op === "*" && "num" in t.a.a) { c *= t.a.a.num; body = op("*", t.a.b, t.b); }
    const key = body ? JSON.stringify(body) : "#";
    const hit = terms.find((x) => x.key === key);
    if (hit) hit.c += c; else terms.push({ key, c, body });
  };
  walk(n, 1);
  let out = null;
  for (const { c, body } of terms) {
    if (Math.abs(c) < 1e-15) continue;
    const mag = Math.abs(c);
    const term = body ? (mag === 1 ? body : op("*", num(mag), body)) : num(mag);
    out = out === null ? (c < 0 ? neg(term) : term) : op(c < 0 ? "-" : "+", out, term);
  }
  return out === null ? num(0) : simplify(out);
}
export function derivative(src, v = "x") {
  const t = parse(src);
  let d = simplify(diff(t, v));
  d = collect(simplify(d));
  return { tree: d, text: treeToString(d) };
}
// Adaptive Simpson on [a, b].
export function integrate(f0, a, b, eps = 1e-10) {
  if (a === b) return 0;
  if (a > b) return -integrate(f0, b, a, eps);
  // An endpoint where f blows up (1/sqrt(x) at 0) is sampled a hair inside instead,
  // so integrable singularities at the ends still give a number.
  const nudge = (b - a) * 1e-12;
  const f = (x) => { const y = f0(x); if (Number.isFinite(y)) return y; if (x === a) return f0(a + nudge); if (x === b) return f0(b - nudge); return y; };
  const simpson = (fa, fm, fb, a, b) => ((b - a) / 6) * (fa + 4 * fm + fb);
  let evals = 0;
  const rec = (a, b, fa, fm, fb, whole, eps, depth) => {
    const m = (a + b) / 2, lm = (a + m) / 2, rm = (m + b) / 2;
    const flm = f(lm), frm = f(rm); evals += 2;
    const left = simpson(fa, flm, fm, a, m), right = simpson(fm, frm, fb, m, b);
    const delta = left + right - whole;
    if (depth <= 0 || evals > 4e5 || Math.abs(delta) <= 15 * eps) return left + right + delta / 15;
    return rec(a, m, fa, flm, fm, left, eps / 2, depth - 1) + rec(m, b, fm, frm, fb, right, eps / 2, depth - 1);
  };
  // Split into pieces so narrow features aren't missed.
  const N = 16, h = (b - a) / N;
  let total = 0;
  for (let i = 0; i < N; i++) {
    const x0 = a + i * h, x1 = x0 + h, xm = (x0 + x1) / 2;
    const f0 = f(x0), f1 = f(x1), fm = f(xm);
    total += rec(x0, x1, f0, fm, f1, simpson(f0, fm, f1, x0, x1), eps / N, 40);
  }
  return total;
}
export function numDerivative(f, x, h = 1e-4) {
  // 5-point stencil.
  return (-f(x + 2 * h) + 8 * f(x + h) - 8 * f(x - h) + f(x - 2 * h)) / (12 * h);
}
// Numeric limit as x → a (a may be ±Infinity). { left, right, value }.
export function limit(f, a) {
  const est = (side) => {
    let last = NaN, prev = NaN;
    for (let k = 2; k <= 9; k++) {
      const x = Number.isFinite(a) ? a + side * 10 ** -k : side * 10 ** (k + 1);
      const y = f(x);
      if (!Number.isFinite(y)) { if (Math.abs(y) === Infinity) last = y; continue; }
      prev = last; last = y;
    }
    if (Number.isFinite(last) && Number.isFinite(prev) && Math.abs(last - prev) > 1e-3 * Math.max(1, Math.abs(last))) return Math.abs(last) > 1e6 ? Math.sign(last) * Infinity : last;
    return Number.isFinite(last) ? clean(last, 8) : last;
  };
  const left = Number.isFinite(a) || a === Infinity ? est(Number.isFinite(a) ? -1 : 1) : NaN;
  const right = Number.isFinite(a) ? est(1) : a === -Infinity ? est(-1) : left;
  const lv = a === Infinity ? left : a === -Infinity ? right : left;
  const rv = a === Infinity ? left : right;
  const agree = lv === rv || (Number.isFinite(lv) && Number.isFinite(rv) && Math.abs(lv - rv) < 1e-6 * Math.max(1, Math.abs(lv)));
  return { left: lv, right: rv, value: agree ? lv : NaN };
}
export function sumSeries(f, from, to) {
  if (!Number.isInteger(from) || !Number.isInteger(to)) throw new Error("Sum limits must be whole numbers.");
  if (to - from > 1e6) throw new Error("Up to a million terms, please.");
  let s = 0, c = 0;
  for (let n = from; n <= to; n++) { const y = f(n) - c, t = s + y; c = t - s - y; s = t; } // Kahan
  return s;
}

/* ============================================================ complex numbers */
export const C = (re, im = 0) => ({ re, im });
const cAdd = (a, b) => C(a.re + b.re, a.im + b.im), cSub = (a, b) => C(a.re - b.re, a.im - b.im);
const cMul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
function cDiv(a, b) { const d = b.re * b.re + b.im * b.im; if (d === 0) throw new ExprError("Division by zero"); return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); }
const cAbs = (a) => Math.hypot(a.re, a.im), cArg = (a) => Math.atan2(a.im, a.re);
const cExp = (a) => { const e = Math.exp(a.re); return C(e * Math.cos(a.im), e * Math.sin(a.im)); };
const cLn = (a) => { if (a.re === 0 && a.im === 0) throw new ExprError("ln(0) is undefined"); return C(Math.log(cAbs(a)), cArg(a)); };
function cPow(a, b) {
  if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
    let r = C(1), base = a, e = Math.abs(b.re);
    while (e) { if (e & 1) r = cMul(r, base); base = cMul(base, base); e >>= 1; }
    return b.re < 0 ? cDiv(C(1), r) : r;
  }
  if (a.re === 0 && a.im === 0) return C(0);
  return cExp(cMul(b, cLn(a)));
}
const cSqrt = (a) => { const r = cAbs(a); const re = Math.sqrt((r + a.re) / 2), im = Math.sign(a.im || 1) * Math.sqrt(Math.max(0, (r - a.re) / 2)); return C(re, a.im === 0 && a.re >= 0 ? 0 : im); };
const I = C(0, 1);
const cSin = (a) => C(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im));
const cCos = (a) => C(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im));
const CFN = {
  sqrt: cSqrt, exp: cExp, ln: cLn, log: (a) => cDiv(cLn(a), C(Math.LN10)), log10: (a) => cDiv(cLn(a), C(Math.LN10)), log2: (a) => cDiv(cLn(a), C(Math.LN2)),
  sin: cSin, cos: cCos, tan: (a) => cDiv(cSin(a), cCos(a)),
  sinh: (a) => C(Math.sinh(a.re) * Math.cos(a.im), Math.cosh(a.re) * Math.sin(a.im)), cosh: (a) => C(Math.cosh(a.re) * Math.cos(a.im), Math.sinh(a.re) * Math.sin(a.im)),
  tanh: (a) => cDiv(CFN.sinh(a), CFN.cosh(a)), abs: (a) => C(cAbs(a)), cbrt: (a) => cPow(a, C(1 / 3)),
};
const CFN_EXTRA = { conj: (a) => C(a.re, -a.im), re: (a) => C(a.re), im: (a) => C(a.im), arg: (a) => C(cArg(a)) };
export function evalComplex(src) {
  // conj/re/im/arg aren't expr.js functions, so "conj(z)" parses as conj × (z): rewrite those products.
  const fix = (n) => {
    if (!n || "num" in n || "id" in n) return n;
    if (n.fn) return { fn: n.fn, args: n.args.map(fix) };
    const a = fix(n.a), b = n.b ? fix(n.b) : undefined;
    if (n.op === "*") {
      if (a.id in CFN_EXTRA) return { cfn: a.id, arg: b };
      if (a.op === "*" && a.b && a.b.id in CFN_EXTRA) return { op: "*", a: a.a, b: { cfn: a.b.id, arg: b } };
    }
    return b ? { op: n.op, a, b } : { op: n.op, a };
  };
  const tree = fix(parse(src));
  const ev = (n) => {
    if ("num" in n) return C(n.num);
    if (n.cfn) return CFN_EXTRA[n.cfn](ev(n.arg));
    if ("id" in n) {
      if (n.id === "i" || n.id === "j") return I;
      if (n.id === "pi") return C(PI);
      if (n.id === "e") return C(Math.E);
      if (n.id === "tau") return C(2 * PI);
      if (n.id in CFN_EXTRA) throw new ExprError(`${n.id}() needs a value`);
      throw new ExprError(`Unknown name '${n.id}'`);
    }
    if (n.fn) {
      const f = CFN[n.fn];
      if (!f || n.args.length !== 1) throw new ExprError(`${n.fn}() isn't available for complex numbers`);
      return f(ev(n.args[0]));
    }
    const a = ev(n.a);
    switch (n.op) {
      case "neg": return C(-a.re, -a.im);
      case "+": return cAdd(a, ev(n.b));
      case "-": return cSub(a, ev(n.b));
      case "*": return cMul(a, ev(n.b));
      case "/": return cDiv(a, ev(n.b));
      case "^": return cPow(a, ev(n.b));
    }
    throw new ExprError(`'${n.op}' isn't available for complex numbers`);
  };
  return ev(tree);
}
export function cRoots(z, n) {
  n = Math.round(n);
  if (!(n >= 1 && n <= 360)) throw new Error("n must be 1-360");
  const r = cAbs(z) ** (1 / n), t = cArg(z);
  return Array.from({ length: n }, (_, k) => C(r * Math.cos((t + 2 * PI * k) / n), r * Math.sin((t + 2 * PI * k) / n)));
}
export const polar = (z) => ({ r: cAbs(z), theta: cArg(z) });
export function fmtComplex(z, d = 10) {
  const scale = Math.max(1e-300, Math.abs(z.re), Math.abs(z.im));
  let re = Math.abs(z.re) < 1e-12 * scale || Math.abs(z.re) < 1e-15 ? 0 : clean(z.re, d);
  let im = Math.abs(z.im) < 1e-12 * scale || Math.abs(z.im) < 1e-15 ? 0 : clean(z.im, d);
  if (!Number.isFinite(re) || !Number.isFinite(im)) return "—";
  if (im === 0) return String(re);
  const ims = (Math.abs(im) === 1 ? "" : String(Math.abs(im))) + "i";
  if (re === 0) return (im < 0 ? "-" : "") + ims;
  return `${re} ${im < 0 ? "−" : "+"} ${ims}`;
}

/* ========================================================= bitwise & IEEE 754 */
export function parseIntBig(s) {
  s = String(s).trim().replace(/[_\s]/g, "").toLowerCase();
  if (!s) return null;
  const negv = s.startsWith("-");
  if (negv) s = s.slice(1);
  let v;
  try {
    if (/^0x[0-9a-f]+$/.test(s)) v = BigInt(s);
    else if (/^0b[01]+$/.test(s)) v = BigInt(s);
    else if (/^0o[0-7]+$/.test(s)) v = BigInt(s);
    else if (/^\d+$/.test(s)) v = BigInt(s);
    else return null;
  } catch { return null; }
  return negv ? -v : v;
}
const maskOf = (w) => (1n << BigInt(w)) - 1n;
export const toUnsigned = (v, w) => BigInt.asUintN(w, v);
export const toSigned = (v, w) => BigInt.asIntN(w, v);
export function bitOps(a, b, w = 32, shift = 1) {
  const m = maskOf(w), u = (x) => x & m;
  a = toUnsigned(a, w); b = toUnsigned(b, w);
  const s = BigInt(Math.max(0, Math.min(w, shift)));
  return {
    and: u(a & b), or: u(a | b), xor: u(a ^ b), nand: u(~(a & b)), nor: u(~(a | b)), notA: u(~a), notB: u(~b),
    shl: u(a << s), shr: toUnsigned(toSigned(a, w) >> s, w), ushr: u(a >> s),
    rotl: u((a << s) | (a >> (BigInt(w) - s))), popA: a.toString(2).split("").filter((c) => c === "1").length,
  };
}
export const toBin = (v, w) => toUnsigned(v, w).toString(2).padStart(w, "0");
export const toHexW = (v, w) => toUnsigned(v, w).toString(16).toUpperCase().padStart(Math.ceil(w / 4), "0");
export function floatBits(x, width = 32) {
  const buf = new ArrayBuffer(8), dv = new DataView(buf);
  let bits;
  if (width === 32) { dv.setFloat32(0, x); bits = BigInt(dv.getUint32(0)); }
  else { dv.setFloat64(0, x); bits = dv.getBigUint64(0); }
  const eb = width === 32 ? 8 : 11, mb = width === 32 ? 23 : 52, bias = width === 32 ? 127 : 1023;
  const bin = bits.toString(2).padStart(width, "0");
  const sign = +bin[0], expRaw = parseInt(bin.slice(1, 1 + eb), 2), mant = bin.slice(1 + eb);
  const stored = width === 32 ? (dv.setUint32(0, Number(bits)), dv.getFloat32(0)) : x;
  let kind = "normal";
  if (expRaw === 0) kind = /1/.test(mant) ? "subnormal" : "zero";
  else if (expRaw === (1 << eb) - 1) kind = /1/.test(mant) ? "NaN" : "infinity";
  return { bits: bin, hex: bits.toString(16).toUpperCase().padStart(width / 4, "0"), sign, exponentBits: bin.slice(1, 1 + eb), mantissaBits: mant,
    exponent: kind === "normal" ? expRaw - bias : kind === "subnormal" ? 1 - bias : null, expRaw, bias, kind, stored, error: stored - x, mb };
}
export function bitsToFloat(hex, width = 32) {
  const v = BigInt("0x" + String(hex).replace(/^0x/i, "").replace(/\s/g, ""));
  const dv = new DataView(new ArrayBuffer(8));
  if (width === 32) { dv.setUint32(0, Number(v & 0xffffffffn)); return dv.getFloat32(0); }
  dv.setBigUint64(0, v & 0xffffffffffffffffn); return dv.getFloat64(0);
}

/* ================================================================== sequences */
export function arithmetic(a1, d, n) {
  return { term: a1 + (n - 1) * d, sum: (n / 2) * (2 * a1 + (n - 1) * d), terms: Array.from({ length: Math.min(n, 12) }, (_, i) => a1 + i * d) };
}
export function geometric(a1, r, n) {
  const term = a1 * r ** (n - 1);
  const sum = r === 1 ? a1 * n : (a1 * (1 - r ** n)) / (1 - r);
  return { term, sum, infinite: Math.abs(r) < 1 ? a1 / (1 - r) : null, terms: Array.from({ length: Math.min(n, 12) }, (_, i) => a1 * r ** i) };
}
export function fibonacci(n) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 0 || n > 100000) throw new Error("n must be a whole number 0-100000");
  let a = 0n, b = 1n;
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
// Guess the rule behind a list of numbers. { rule, next: [..] } or null.
export function detectSequence(xs, count = 5) {
  if (xs.length < 3) return null;
  const n = xs.length;
  const fmt = (v) => String(clean(v, 10));
  // arithmetic
  const d = xs[1] - xs[0];
  if (xs.every((x, i) => !i || near(x - xs[i - 1], d))) return { rule: `Arithmetic: add ${fmt(d)} each time (aₙ = ${fmt(xs[0])} + (n−1)·${fmt(d)})`, next: Array.from({ length: count }, (_, k) => clean(xs[n - 1] + (k + 1) * d)) };
  // geometric
  if (xs.every((x) => x !== 0)) {
    const r = xs[1] / xs[0];
    if (xs.every((x, i) => !i || near(x / xs[i - 1], r))) return { rule: `Geometric: multiply by ${fmt(r)} each time (aₙ = ${fmt(xs[0])}·${fmt(r)}ⁿ⁻¹)`, next: Array.from({ length: count }, (_, k) => clean(xs[n - 1] * r ** (k + 1))) };
  }
  // Fibonacci-like
  if (n >= 4 && xs.every((x, i) => i < 2 || near(x, xs[i - 1] + xs[i - 2]))) {
    const out = [xs[n - 2], xs[n - 1]];
    for (let k = 0; k < count; k++) out.push(out[out.length - 1] + out[out.length - 2]);
    return { rule: "Each number is the sum of the two before it (Fibonacci-like)", next: out.slice(2) };
  }
  // polynomial via finite differences
  const table = [xs.slice()];
  for (let deg = 1; deg <= Math.min(5, n - 2); deg++) {
    const prev = table[deg - 1], row = prev.slice(1).map((x, i) => x - prev[i]);
    table.push(row);
    if (row.length >= 2 && row.every((x) => near(x, row[0]))) {
      const t = table.map((r) => r.slice());
      const next = [];
      for (let k = 0; k < count; k++) {
        t[deg].push(t[deg][0]);
        for (let j = deg - 1; j >= 0; j--) t[j].push(t[j][t[j].length - 1] + t[j + 1][t[j + 1].length - 1]);
        next.push(clean(t[0][t[0].length - 1]));
      }
      const names = { 2: "Quadratic (squares, triangular numbers…)", 3: "Cubic", 4: "Degree-4 polynomial", 5: "Degree-5 polynomial" };
      return { rule: `${names[deg]}: the ${deg === 2 ? "second" : deg === 3 ? "third" : deg + "th"} differences are constant (${fmt(row[0])})`, next };
    }
  }
  // alternating sign arithmetic / ratio of -1 handled above; differences geometric?
  const diffs = xs.slice(1).map((x, i) => x - xs[i]);
  if (diffs.every((x) => x !== 0)) {
    const r = diffs[1] / diffs[0];
    if (diffs.length >= 3 && diffs.every((x, i) => !i || near(x / diffs[i - 1], r))) {
      const out = []; let last = xs[n - 1], dd = diffs[diffs.length - 1];
      for (let k = 0; k < count; k++) { dd *= r; last += dd; out.push(clean(last)); }
      return { rule: `The differences multiply by ${fmt(r)} each time`, next: out };
    }
  }
  return null;
}

/* ======================================================== modular arithmetic */
const bmod = (a, m) => ((a % m) + m) % m;
export const modN = bmod;
export function modPow(b, e, m) {
  if (m === 1n) return 0n;
  if (e < 0n) { const inv = modInverse(b, m); if (inv === null) return null; b = inv; e = -e; }
  let r = 1n; b = bmod(b, m);
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
}
export function egcd(a, b) {
  let [or, r] = [a, b], [os, s] = [1n, 0n], [ot, t] = [0n, 1n];
  while (r !== 0n) { const q = or / r; [or, r] = [r, or - q * r]; [os, s] = [s, os - q * s]; [ot, t] = [t, ot - q * t]; }
  return { g: or < 0n ? -or : or, x: or < 0n ? -os : os, y: or < 0n ? -ot : ot };
}
export function modInverse(a, m) {
  const { g, x } = egcd(bmod(a, m), m);
  return g === 1n ? bmod(x, m) : null;
}
// Chinese remainder theorem for [[a, m], ...] (moduli need not be coprime). { x, m } or null.
export function crt(list) {
  let x = 0n, M = 1n;
  for (const [a0, m] of list) {
    if (m <= 0n) throw new Error("Moduli must be positive.");
    const a = bmod(a0, m);
    const { g, x: p } = egcd(M, m);
    if ((a - x) % g !== 0n) return null;
    const l = (M / g) * m;
    x = bmod(x + M * bmod(((a - x) / g) * p, m / g), l);
    M = l;
  }
  return { x, m: M };
}

/* ====================================================================== charts */
const numOf = (s) => {
  const t = String(s).trim().replace(/[\s$€£¥%]/g, "");
  if (!t) return NaN;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ""));
  return Number(t);
};
// Parse "label, value" lines or a table with a header row and several series.
export function parseChartData(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  const anyTab = lines.some((l) => l.includes("\t"));
  const split = (l) => {
    if (anyTab) return l.split("\t");
    if (l.includes(";")) return l.split(";");
    if (l.includes(",")) return l.split(/,(?!\d{3}(?:\D|$))/);
    if (l.includes(":")) return l.split(":");
    const m = /^(.*?)\s+(-?[\d.]+%?)$/.exec(l);
    return m ? [m[1], m[2]] : [l];
  };
  let rows = lines.map((l) => split(l).map((c) => c.trim()));
  if (rows.every((r) => r.length === 1)) rows = rows.map((r, i) => [String(i + 1), r[0]]);
  const width = Math.max(...rows.map((r) => r.length));
  let names = Array.from({ length: width - 1 }, (_, i) => (width > 2 ? `Series ${i + 1}` : "Value"));
  const first = rows[0];
  if (first.slice(1).some((c) => c && !Number.isFinite(numOf(c)))) { names = first.slice(1).map((c, i) => c || `Series ${i + 1}`); rows = rows.slice(1); }
  rows = rows.filter((r) => r.slice(1).some((c) => Number.isFinite(numOf(c))));
  if (!rows.length) return null;
  return { labels: rows.map((r) => r[0]), series: names.map((name, i) => ({ name, values: rows.map((r) => { const v = numOf(r[i + 1]); return Number.isFinite(v) ? v : 0; }) })) };
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Nice axis ticks.
export function niceTicks(min, max, count = 5) {
  if (min === max) { max = min + 1; min = min - (min ? 0 : 0); }
  const span = max - min, step0 = span / count, mag = 10 ** Math.floor(Math.log10(step0)), r = step0 / mag;
  const step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(clean(v, 10));
  return out;
}
export const PALETTE = ["#3d6fd8", "#e8590c", "#2f9e44", "#ae3ec9", "#f59f00", "#0c8599", "#e03131", "#5c7cfa", "#94d82d", "#868e96"];
const shortNum = (v) => { const a = Math.abs(v); return a >= 1e9 ? clean(v / 1e9, 3) + "B" : a >= 1e6 ? clean(v / 1e6, 3) + "M" : a >= 1e4 ? clean(v / 1e3, 3) + "k" : String(clean(v, 6)); };
// SVG string for a bar / line / pie / donut chart. colors: { text, grid, bg, series[] }.
export function chartSVG(data, { type = "bar", title = "", w = 800, h = 500, colors = {}, stacked = false } = {}) {
  const text = colors.text || "#222", grid = colors.grid || "#ccc", bg = colors.bg || "transparent", pal = colors.series || PALETTE;
  const font = `font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif"`;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ${font}>`;
  if (bg !== "transparent") out += `<rect width="${w}" height="${h}" fill="${bg}"/>`;
  let top = 20;
  if (title) { out += `<text x="${w / 2}" y="34" text-anchor="middle" font-size="24" font-weight="700" fill="${text}">${esc(title)}</text>`; top = 56; }
  const { labels, series } = data;
  const multi = series.length > 1;
  if (type === "pie" || type === "donut") {
    const vals = series[0].values.map((v) => Math.max(0, v)), total = vals.reduce((a, b) => a + b, 0) || 1;
    const legendW = Math.min(300, w * 0.38);
    const cx = (w - legendW) / 2, cy = top + (h - top) / 2, R = Math.min(cx - 20, (h - top) / 2 - 16), r0 = type === "donut" ? R * 0.58 : 0;
    let a = -PI / 2;
    vals.forEach((v, i) => {
      const da = (v / total) * 2 * PI, col = pal[i % pal.length];
      if (v <= 0) return;
      if (da >= 2 * PI - 1e-9) {
        out += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${col}"/>`;
      } else {
        const p = (ang, rad) => `${(cx + rad * Math.cos(ang)).toFixed(2)} ${(cy + rad * Math.sin(ang)).toFixed(2)}`;
        const large = da > PI ? 1 : 0;
        out += `<path d="M ${p(a, R)} A ${R} ${R} 0 ${large} 1 ${p(a + da, R)} ${r0 ? `L ${p(a + da, r0)} A ${r0} ${r0} 0 ${large} 0 ${p(a, r0)}` : `L ${cx} ${cy}`} Z" fill="${col}" stroke="${bg === "transparent" ? "#fff" : bg}" stroke-width="2"/>`;
      }
      if (da > 0.25) { const m = a + da / 2, rr = r0 ? (R + r0) / 2 : R * 0.65; out += `<text x="${(cx + rr * Math.cos(m)).toFixed(1)}" y="${(cy + rr * Math.sin(m) + 6).toFixed(1)}" text-anchor="middle" font-size="17" font-weight="700" fill="#fff">${Math.round((v / total) * 100)}%</text>`; }
      a += da;
    });
    if (r0) out += `<text x="${cx}" y="${cy + 8}" text-anchor="middle" font-size="22" font-weight="700" fill="${text}">${esc(shortNum(total))}</text>`;
    const lx = w - legendW + 10, rowH = Math.min(30, (h - top - 10) / Math.max(1, labels.length));
    labels.forEach((l, i) => {
      const y = top + 10 + i * rowH;
      out += `<rect x="${lx}" y="${y}" width="16" height="16" rx="3" fill="${pal[i % pal.length]}"/><text x="${lx + 24}" y="${y + 13}" font-size="${Math.min(16, rowH - 4)}" fill="${text}">${esc(l)} (${esc(shortNum(vals[i]))})</text>`;
    });
    return out + "</svg>";
  }
  const legendH = multi ? 30 : 0;
  const left = 70, right = 20, bottom = 60 + legendH, pw = w - left - right, ph = h - top - bottom;
  const all = stacked && type === "bar" ? labels.map((_, i) => series.reduce((s, se) => s + se.values[i], 0)) : series.flatMap((s) => s.values);
  const ticks = niceTicks(all.reduce((m, v) => Math.min(m, v), 0), all.reduce((m, v) => Math.max(m, v), 0), 5);
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const Y = (v) => top + ph - ((v - y0) / (y1 - y0 || 1)) * ph;
  for (const t of ticks) out += `<line x1="${left}" x2="${w - right}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="${grid}" stroke-width="1"/><text x="${left - 8}" y="${(Y(t) + 5).toFixed(1)}" text-anchor="end" font-size="14" fill="${text}">${esc(shortNum(t))}</text>`;
  const n = labels.length, slot = pw / Math.max(1, n);
  const every = Math.ceil(n / Math.max(1, Math.floor(pw / 60)));
  labels.forEach((l, i) => {
    if (i % every) return;
    const x = left + slot * (i + 0.5), lab = String(l).length > 14 ? String(l).slice(0, 13) + "…" : l;
    out += `<text x="${x.toFixed(1)}" y="${top + ph + 22}" text-anchor="middle" font-size="14" fill="${text}">${esc(lab)}</text>`;
  });
  if (type === "bar") {
    const gw = slot * 0.75, bw = stacked ? gw : gw / series.length;
    labels.forEach((_, i) => {
      let acc = 0;
      series.forEach((s, j) => {
        const v = s.values[i];
        const x = left + slot * i + (slot - gw) / 2 + (stacked ? 0 : j * bw);
        const ya = stacked ? Y(acc + v) : Y(Math.max(0, v)), yb = stacked ? Y(acc) : Y(Math.min(0, v));
        out += `<rect x="${x.toFixed(1)}" y="${Math.min(ya, yb).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${Math.abs(yb - ya).toFixed(1)}" rx="3" fill="${pal[j % pal.length]}"/>`;
        if (stacked) acc += v;
      });
    });
  } else {
    series.forEach((s, j) => {
      const col = pal[j % pal.length];
      const pts = s.values.map((v, i) => `${(left + slot * (i + 0.5)).toFixed(1)},${Y(v).toFixed(1)}`);
      if (type === "area") out += `<polygon points="${(left + slot / 2).toFixed(1)},${Y(Math.max(y0, 0)).toFixed(1)} ${pts.join(" ")} ${(left + slot * (n - 0.5)).toFixed(1)},${Y(Math.max(y0, 0)).toFixed(1)}" fill="${col}" opacity="0.25"/>`;
      out += `<polyline points="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>`;
      if (n <= 40) for (const p of pts) { const [x, y] = p.split(","); out += `<circle cx="${x}" cy="${y}" r="4" fill="${col}"/>`; }
    });
  }
  out += `<line x1="${left}" x2="${w - right}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="${text}" stroke-width="1.5"/>`;
  if (multi) {
    let x = left;
    series.forEach((s, j) => { out += `<rect x="${x}" y="${h - 24}" width="14" height="14" rx="3" fill="${pal[j % pal.length]}"/><text x="${x + 20}" y="${h - 12}" font-size="14" fill="${text}">${esc(s.name)}</text>`; x += 34 + String(s.name).length * 8; });
  }
  return out + "</svg>";
}

/* ========================================================= generic function plot */
// curves: [{ f, color, width }], fills: [{ f, from, to, color }], points: [[x,y]], marks: [x...]
export function plotSVG({ xmin, xmax, ymin, ymax, curves = [], fills = [], points = [], w = 600, h = 320, colors = {}, samples = 300 }) {
  const text = colors.text || "currentColor", grid = colors.grid || "rgba(128,128,128,.25)", axis = colors.axis || "rgba(128,128,128,.8)";
  const X = (x) => ((x - xmin) / (xmax - xmin)) * w, Y = (y) => h - ((y - ymin) / (ymax - ymin)) * h;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="c3-plot-svg">`;
  for (const t of niceTicks(xmin, xmax, 8)) if (t > xmin && t < xmax) out += `<line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="0" y2="${h}" stroke="${grid}"/><text x="${(X(t) + 3).toFixed(1)}" y="${h - 4}" font-size="11" fill="${text}" opacity=".7">${shortNum(t)}</text>`;
  for (const t of niceTicks(ymin, ymax, 5)) if (t > ymin && t < ymax) out += `<line x1="0" x2="${w}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="${grid}"/><text x="3" y="${(Y(t) - 3).toFixed(1)}" font-size="11" fill="${text}" opacity=".7">${shortNum(t)}</text>`;
  if (ymin < 0 && ymax > 0) out += `<line x1="0" x2="${w}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="${axis}"/>`;
  if (xmin < 0 && xmax > 0) out += `<line x1="${X(0).toFixed(1)}" x2="${X(0).toFixed(1)}" y1="0" y2="${h}" stroke="${axis}"/>`;
  const clampY = (y) => Math.max(-h, Math.min(2 * h, Y(y)));
  for (const fl of fills) {
    const a = Math.max(xmin, fl.from), b = Math.min(xmax, fl.to);
    if (!(b > a)) continue;
    const pts = [];
    for (let i = 0; i <= 120; i++) { const x = a + ((b - a) * i) / 120, y = fl.f(x); if (Number.isFinite(y)) pts.push(`${X(x).toFixed(1)},${clampY(y).toFixed(1)}`); }
    const base = clampY(Math.max(ymin, Math.min(ymax, 0)));
    out += `<polygon points="${X(a).toFixed(1)},${base.toFixed(1)} ${pts.join(" ")} ${X(b).toFixed(1)},${base.toFixed(1)}" fill="${fl.color || "var(--accent)"}" opacity="0.3"/>`;
  }
  for (const c of curves) {
    let d = "", pen = false;
    for (let i = 0; i <= samples; i++) {
      const x = xmin + ((xmax - xmin) * i) / samples, y = c.f(x);
      if (!Number.isFinite(y) || Y(y) < -h * 2 || Y(y) > h * 3) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${X(x).toFixed(1)} ${clampY(y).toFixed(1)}`;
      pen = true;
    }
    out += `<path d="${d}" fill="none" stroke="${c.color || "var(--accent)"}" stroke-width="${c.width || 2.5}" vector-effect="non-scaling-stroke"${c.dash ? ' stroke-dasharray="6 5"' : ""}/>`;
  }
  for (const [x, y] of points) out += `<circle cx="${X(x).toFixed(1)}" cy="${Y(y).toFixed(1)}" r="4" fill="${colors.point || "var(--accent)"}" opacity=".85"/>`;
  return out + "</svg>";
}
