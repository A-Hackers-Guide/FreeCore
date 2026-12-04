// Equation solvers: linear, quadratic, cubic, linear systems and numeric roots.
import { solve as solveMatrix } from "./matrix.js";

const clean = (x) => (Math.abs(x) < 1e-12 ? 0 : Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x);
const n6 = (x) => String(+clean(x).toPrecision(10));

// a x + b = c
export function linear(a, b, c = 0) {
  if (a === 0) return b === c ? { kind: "all", steps: [`${n6(b)} = ${n6(c)} is always true: every x works.`] } : { kind: "none", steps: [`${n6(b)} = ${n6(c)} is never true: no solution.`] };
  const x = (c - b) / a;
  return { kind: "one", x: clean(x), steps: [`${n6(a)}x + ${n6(b)} = ${n6(c)}`, `${n6(a)}x = ${n6(c)} − ${n6(b)} = ${n6(c - b)}`, `x = ${n6(c - b)} ÷ ${n6(a)} = ${n6(x)}`] };
}

// a x² + b x + c = 0 → { roots: [{re, im}], disc, vertex, steps }
export function quadratic(a, b, c) {
  if (a === 0) { const l = linear(b, c, 0); return { linear: true, roots: l.kind === "one" ? [{ re: l.x, im: 0 }] : [], kind: l.kind, steps: ["a = 0, so this is linear.", ...l.steps] }; }
  const disc = b * b - 4 * a * c;
  const vx = -b / (2 * a), vy = c - (b * b) / (4 * a);
  const steps = [`Discriminant Δ = b² − 4ac = ${b < 0 ? "(" + n6(b) + ")" : n6(b)}² − 4·${a < 0 ? "(" + n6(a) + ")" : n6(a)}·${c < 0 ? "(" + n6(c) + ")" : n6(c)} = ${n6(disc)}`];
  let roots;
  if (disc > 0) {
    const s = Math.sqrt(disc);
    // Numerically stable form.
    const q = -0.5 * (b + Math.sign(b || 1) * s);
    const r1 = q / a, r2 = c / q;
    roots = [r1, r2].sort((x, y) => x - y).map((re) => ({ re: clean(re), im: 0 }));
    steps.push("Δ > 0: two real roots.", `x = (−b ± √Δ) / 2a = (${n6(-b)} ± ${n6(s)}) / ${n6(2 * a)}`);
  } else if (disc === 0 || Math.abs(disc) < 1e-14 * (b * b + Math.abs(4 * a * c))) {
    roots = [{ re: clean(vx), im: 0 }];
    steps.push("Δ = 0: one repeated real root.", `x = −b / 2a = ${n6(vx)}`);
  } else {
    const s = Math.sqrt(-disc) / (2 * Math.abs(a));
    roots = [{ re: clean(vx), im: clean(s) }, { re: clean(vx), im: clean(-s) }];
    steps.push("Δ < 0: two complex roots.", `x = ${n6(vx)} ± ${n6(s)}i`);
  }
  steps.push(`Vertex at (${n6(vx)}, ${n6(vy)})`);
  return { roots, disc: clean(disc), vertex: [clean(vx), clean(vy)], steps };
}

// a x³ + b x² + c x + d = 0 → all three roots.
export function cubic(a, b, c, d) {
  if (a === 0) return quadratic(b, c, d).roots;
  const B = b / a, C = c / a, D = d / a;
  const p = C - (B * B) / 3, q = (2 * B ** 3) / 27 - (B * C) / 3 + D, shift = -B / 3;
  const disc = (q * q) / 4 + (p ** 3) / 27;
  let roots;
  if (Math.abs(p) < 1e-14 && Math.abs(q) < 1e-14) roots = [{ re: shift, im: 0 }, { re: shift, im: 0 }, { re: shift, im: 0 }];
  else if (disc > 1e-14) {
    const s = Math.sqrt(disc), u = Math.cbrt(-q / 2 + s), v = Math.cbrt(-q / 2 - s);
    roots = [{ re: u + v + shift, im: 0 }, { re: -(u + v) / 2 + shift, im: (Math.sqrt(3) / 2) * (u - v) }, { re: -(u + v) / 2 + shift, im: -(Math.sqrt(3) / 2) * (u - v) }];
  } else if (disc < -1e-14) {
    const r = 2 * Math.sqrt(-p / 3), phi = Math.acos(Math.max(-1, Math.min(1, (3 * q) / (p * r))));
    roots = [0, 1, 2].map((k) => ({ re: r * Math.cos(phi / 3 - (2 * Math.PI * k) / 3) + shift, im: 0 }));
  } else {
    const u = Math.cbrt(-q / 2);
    roots = [{ re: 2 * u + shift, im: 0 }, { re: -u + shift, im: 0 }, { re: -u + shift, im: 0 }];
  }
  // Polish real roots with a Newton step or two.
  const f = (x) => ((a * x + b) * x + c) * x + d, df = (x) => (3 * a * x + 2 * b) * x + c;
  for (const r of roots) if (r.im === 0) for (let i = 0; i < 3; i++) { const g = df(r.re); if (g) r.re -= f(r.re) / g; }
  return roots.map((r) => ({ re: clean(r.re), im: clean(r.im) })).sort((x, y) => (x.im === 0 ? 0 : 1) - (y.im === 0 ? 0 : 1) || x.re - y.re || y.im - x.im);
}

// Square system: rows [a1..an, b]. Returns { kind, x }.
export function system(rows) {
  const n = rows.length;
  return solveMatrix(rows.map((r) => r.slice(0, n)), rows.map((r) => r[n]));
}

// Numeric roots of f(x) = 0 in [lo, hi]: scan for sign changes and near-zeros, refine by bisection.
export function numericRoots(f, lo, hi, { samples = 2000, max = 50 } = {}) {
  if (!(hi > lo)) throw new Error("The range end must be bigger than its start.");
  const out = [];
  const val = (x) => { const y = f(x); return Number.isFinite(y) ? y : NaN; };
  const step = (hi - lo) / samples;
  let px = lo, py = val(lo);
  const push = (x) => { if (!Number.isFinite(val(x))) return; if (!out.some((r) => Math.abs(r - x) < Math.max(1e-7 * Math.max(1, Math.abs(x)), step / 2))) out.push(clean(+x.toPrecision(12))); };
  for (let i = 1; i <= samples && out.length < max; i++) {
    const x = lo + i * step, y = val(x);
    if (Number.isFinite(py) && Number.isFinite(y)) {
      if (py === 0) push(px);
      else if (Math.sign(py) !== Math.sign(y)) {
        let a = px, b = x, fa = py;
        for (let k = 0; k < 100; k++) { const m = (a + b) / 2, fm = val(m); if (!Number.isFinite(fm)) break; if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m; if (b - a < 1e-14 * Math.max(1, Math.abs(a))) break; }
        const r = (a + b) / 2;
        // A sign change across a pole isn't a root.
        if (Math.abs(val(r)) < 1e-6 * Math.max(1, Math.abs(py), Math.abs(y))) push(r);
      } else if (i > 1) {
        // Touching zero (double root): local minimum of |f| close to 0.
        const y0 = val(px - step);
        if (Number.isFinite(y0) && Math.abs(py) < Math.abs(y0) && Math.abs(py) < Math.abs(y) && Math.abs(py) < 1e-3 * Math.max(1, Math.abs(y))) {
          let a = px - step, b = x;
          for (let k = 0; k < 100; k++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (Math.abs(val(m1)) < Math.abs(val(m2))) b = m2; else a = m1; }
          const r = (a + b) / 2; if (Math.abs(val(r)) < 1e-8) push(r);
        }
      }
    }
    px = x; py = y;
  }
  if (py === 0) push(px);
  return out.sort((a, b) => a - b);
}
