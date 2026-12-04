import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../lib/calc3.js";
import { compile, evaluate } from "../lib/expr.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("significant figures", () => {
  assert.deepEqual(M.countSigFigs("0.004560"), { count: 4, ambiguous: false });
  assert.equal(M.countSigFigs("1200").count, 2);
  assert.equal(M.countSigFigs("1200").max, 4);
  assert.equal(M.countSigFigs("1200").ambiguous, true);
  assert.equal(M.countSigFigs("1200.").count, 4);
  assert.equal(M.countSigFigs("6.02e23").count, 3);
  assert.equal(M.countSigFigs("100.0").count, 4);
  assert.equal(M.roundSig(123456, 3), "123000");
  assert.equal(M.roundSig(0.0045678, 2), "0.0046");
  assert.equal(M.roundSig(2.5, 3), "2.50");
  assert.equal(M.roundSig(-98765.4321, 4), "-98770");
  assert.equal(M.roundDecimals(2.675, 2), "2.68");
  assert.equal(M.roundDecimals(1.005, 2), "1.01");
  assert.equal(M.roundDecimals(-1.5, 0), "-2");
  assert.deepEqual(M.sciParts(0.004567, 3), { mantissa: "4.57", exp: -3 });
  assert.deepEqual(M.sciParts(45670, 4, true), { mantissa: "45.67", exp: 3 });
  assert.equal(M.plainNumber("1.5e-4"), "0.00015");
  assert.equal(M.plainNumber("2.5e3"), "2500");
});

test("ratios and proportions", () => {
  assert.deepEqual(M.simplifyRatio([1920, 1080]), [16, 9]);
  assert.deepEqual(M.simplifyRatio([2.5, 7.5, 10]), [1, 3, 4]);
  assert.equal(M.solveProportion(3, 4, 9, null), 12);
  assert.equal(M.solveProportion(null, 4, 9, 12), 3);
  assert.equal(M.solveProportion(3, null, 9, 12), 4);
  assert.equal(M.solveProportion(3, 4, null, 12), 9);
  assert.deepEqual(M.aspectResize(1920, 1080, { width: 1280 }), { width: 1280, height: 720 });
  assert.equal(M.aspectName(1366, 768), "16:9");
  assert.equal(M.aspectName(1024, 768), "4:3");
});

test("triangle solver", () => {
  const [t] = M.solveTriangle({ a: 3, b: 4, c: 5 });
  near(t.C, 90); near(t.area, 6); near(t.perimeter, 12); near(t.circumradius, 2.5); near(t.inradius, 1);
  const [s] = M.solveTriangle({ a: 3, b: 4, C: 90 });
  near(s.c, 5);
  const [e] = M.solveTriangle({ a: 2, B: 60, C: 60 });
  near(e.b, 2); near(e.c, 2); near(e.A, 60);
  // SSA ambiguous: a=7, b=10, A=30° → B = 45.58° or 134.42°
  const two = M.solveTriangle({ a: 7, b: 10, A: 30 });
  assert.equal(two.length, 2);
  near(two[0].B, 45.5847, 1e-5); near(two[1].B, 134.4153, 1e-5);
  near(two[0].c, 13.5592, 1e-5); near(two[1].c, 3.7613, 1e-4);
  assert.equal(M.solveTriangle({ a: 10, b: 7, A: 30 }).length, 1);
  assert.throws(() => M.solveTriangle({ a: 1, b: 10, A: 30 }), /No triangle/);
  assert.throws(() => M.solveTriangle({ a: 1, b: 2, c: 5 }), /can't make/);
  assert.throws(() => M.solveTriangle({ A: 50, B: 60, C: 70 }), /side/);
});

test("area and volume", () => {
  near(M.shapeCalc("circle", { r: 2 }).area, 4 * Math.PI);
  near(M.shapeCalc("sphere", { r: 3 }).volume, 36 * Math.PI);
  near(M.shapeCalc("cylinder", { r: 1, h: 2 }).surface, 6 * Math.PI);
  near(M.shapeCalc("cone", { r: 3, h: 4 }).slant, 5);
  near(M.shapeCalc("cone", { r: 3, h: 4 }).surface, 24 * Math.PI);
  near(M.shapeCalc("trapezoid", { a: 3, b: 5, h: 2 }).area, 8);
  near(M.shapeCalc("polygon", { n: 6, s: 2 }).area, 6 * Math.sqrt(3));
  near(M.shapeCalc("box", { l: 2, w: 3, h: 4 }).surface, 52);
  near(M.shapeCalc("ellipse", { a: 1, b: 1 }).perimeter, 2 * Math.PI);
  assert.equal(M.shapeCalc("circle", { r: 0 }), null);
});

test("combinatorics and binomial", () => {
  assert.equal(M.nCrBig(49, 6), 13983816n);
  assert.equal(M.nPrBig(10, 3), 720n);
  assert.equal(M.factBig(20), 2432902008176640000n);
  assert.equal(M.factBig(25), 15511210043330985984000000n);
  assert.equal(M.comboRep(5, 3), 35n);
  assert.equal(M.permRep(2, 10), 1024n);
  assert.equal(M.nCrBig(100, 50), 100891344545564193334812497256n);
  near(M.binomPmf(10, 3, 0.5), 120 / 1024, 1e-12);
  const b = M.binomial(10, 3, 0.5);
  near(b.atMost, 176 / 1024, 1e-12); near(b.atLeast, 1 - 56 / 1024, 1e-12); near(b.mean, 5);
  assert.equal(M.oddsFromP(0.25).for, "1 : 3");
  assert.equal(M.oddsFromP(1 / 6).against, "5 : 1");
});

test("normal distribution", () => {
  near(M.phi(1.96), 0.9750021048517795, 1e-12);
  near(M.phi(0), 0.5, 1e-15);
  near(M.phi(-1), 0.15865525393145707, 1e-12);
  near(M.phi(-6), 9.865876450376946e-10, 1e-8);
  near(M.phi(5), 0.9999997133484281, 1e-12);
  near(M.ppf(0.975), 1.959963984540054, 1e-12);
  near(M.ppf(0.5), 0, 1e-12);
  near(M.ppf(1e-6), -4.753424308822899, 1e-10);
  near(M.normCdf(130, 100, 15), M.phi(2), 1e-15);
  near(M.normPdf(0), 0.3989422804014327, 1e-15);
});

test("regression", () => {
  // Anscombe's quartet set I: y = 0.5x + 3.0, r = 0.816
  const x = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], y = [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68];
  const f = M.regress(x.map((v, i) => [v, y[i]]), "linear");
  near(f.params.a, 0.5000909, 1e-6); near(f.params.b, 3.0000909, 1e-6); near(f.r, 0.8164205, 1e-6); near(f.r2, 0.6665425, 1e-6);
  const q = M.regress([[0, 1], [1, 2], [2, 5], [3, 10]], "quad");
  near(q.params.a, 1); near(q.params.b, 0, 1e-9); near(q.params.c, 1); near(q.r2, 1);
  const e = M.regress([[0, 2], [1, 6], [2, 18]], "exp");
  near(e.params.a, 2); near(e.params.b, Math.log(3));
  const p = M.regress([[1, 3], [2, 12], [3, 27]], "power");
  near(p.params.a, 3); near(p.params.b, 2);
  assert.deepEqual(M.parsePairs("1, 2\nfoo\n3\t4\n5 6"), [[1, 2], [3, 4], [5, 6]]);
  assert.throws(() => M.regress([[1, 1]], "linear"));
});

test("symbolic derivatives", () => {
  const cases = { "x^3": "3x^2", "x^2*sin(x)": "2x*sin(x) + x^2*cos(x)", "e^x": "e^x", "ln(x^2+1)": "2x / (x^2 + 1)", "3x^2+2x+1": "6x + 2", "1/x": "-1 / x^2", "sqrt(x)": "1 / (2sqrt(x))", "5": "0" };
  for (const [f, d] of Object.entries(cases)) assert.equal(M.derivative(f).text, d, f);
  // Values agree with numeric derivatives for harder functions.
  for (const src of ["x^x", "atan(x)*cos(2x)", "tan(x)/(1+x^2)", "2^x*ln(x)", "asin(x/2)", "cbrt(x^2+1)", "exp(-x^2)"]) {
    const F = compile(src), D = compile(M.derivative(src).text);
    for (const x of [0.3, 0.7, 1.1]) near(D({ x }), M.numDerivative((t) => F({ x: t }), x), 1e-7);
  }
});

test("integrals, limits, sums", () => {
  near(M.integrate(Math.sin, 0, Math.PI), 2, 1e-10);
  near(M.integrate((x) => x * x, 0, 3), 9, 1e-10);
  near(M.integrate((x) => Math.exp(-x * x), -10, 10), Math.sqrt(Math.PI), 1e-9);
  near(M.integrate((x) => 1 / x, 1, Math.E), 1, 1e-10);
  near(M.integrate((x) => x, 2, 0), -2, 1e-12);
  near(M.limit((x) => Math.sin(x) / x, 0).value, 1, 1e-6);
  near(M.limit((x) => (1 + 1 / x) ** x, Infinity).value, Math.E, 1e-6);
  assert.ok(Number.isNaN(M.limit((x) => 1 / x, 0).value));
  near(M.sumSeries((n) => n, 1, 100), 5050);
  near(M.sumSeries((n) => 1 / (n * n), 1, 100000), Math.PI ** 2 / 6, 1e-5);
});

test("complex numbers", () => {
  assert.equal(M.fmtComplex(M.evalComplex("e^(i*pi)")), "-1");
  assert.equal(M.fmtComplex(M.evalComplex("(3+4i)*(1-2i)")), "11 − 2i");
  assert.equal(M.fmtComplex(M.evalComplex("(3+4i)/(1-2i)")), "-1 + 2i");
  assert.equal(M.fmtComplex(M.evalComplex("sqrt(-9)")), "3i");
  assert.equal(M.fmtComplex(M.evalComplex("i^2")), "-1");
  assert.equal(M.fmtComplex(M.evalComplex("abs(3+4i)")), "5");
  assert.equal(M.fmtComplex(M.evalComplex("conj(3+4i)")), "3 − 4i");
  assert.equal(M.fmtComplex(M.evalComplex("2re(5-i)")), "10");
  near(M.evalComplex("i^i").re, Math.exp(-Math.PI / 2), 1e-12);
  const p = M.polar(M.C(0, 2));
  near(p.r, 2); near(p.theta, Math.PI / 2);
  const roots = M.cRoots(M.C(8), 3);
  assert.equal(roots.length, 3);
  near(roots[0].re, 2); near(roots[1].re, -1); near(roots[1].im, Math.sqrt(3));
  assert.throws(() => M.evalComplex("1/0"));
});

test("bitwise and IEEE 754", () => {
  assert.equal(M.parseIntBig("0xff"), 255n);
  assert.equal(M.parseIntBig("0b1010"), 10n);
  assert.equal(M.parseIntBig("-12"), -12n);
  assert.equal(M.parseIntBig("12z"), null);
  const r = M.bitOps(12n, 10n, 8, 1);
  assert.equal(r.and, 8n); assert.equal(r.or, 14n); assert.equal(r.xor, 6n); assert.equal(r.notA, 243n);
  assert.equal(r.shl, 24n); assert.equal(r.popA, 2);
  assert.equal(M.bitOps(0x80n, 0n, 8, 1).shr, 0xc0n);
  assert.equal(M.bitOps(0x80n, 0n, 8, 1).ushr, 0x40n);
  assert.equal(M.bitOps(0x81n, 0n, 8, 1).rotl, 0x03n);
  assert.equal(M.toSigned(255n, 8), -1n);
  assert.equal(M.toBin(5n, 8), "00000101");
  assert.equal(M.toHexW(-1n, 16), "FFFF");
  assert.equal(M.floatBits(0.1, 32).hex, "3DCCCCCD");
  assert.equal(M.floatBits(0.1, 64).hex, "3FB999999999999A");
  assert.equal(M.floatBits(-2, 32).hex, "C0000000");
  assert.equal(M.floatBits(1, 32).exponent, 0);
  assert.equal(M.floatBits(Infinity, 32).kind, "infinity");
  assert.equal(M.floatBits(1e-45, 32).kind, "subnormal");
  near(M.bitsToFloat("3DCCCCCD", 32), 0.10000000149011612, 1e-15);
  assert.equal(M.bitsToFloat("4000000000000000", 64), 2);
});

test("sequences", () => {
  assert.deepEqual(M.arithmetic(3, 4, 10).term, 39);
  assert.equal(M.arithmetic(1, 1, 100).sum, 5050);
  assert.equal(M.geometric(2, 3, 5).term, 162);
  assert.equal(M.geometric(2, 3, 5).sum, 242);
  assert.equal(M.geometric(1, 0.5, 3).infinite, 2);
  assert.equal(M.fibonacci(10), 55n);
  assert.equal(M.fibonacci(100), 354224848179261915075n);
  assert.deepEqual(M.detectSequence([1, 4, 9, 16]).next.slice(0, 2), [25, 36]);
  assert.deepEqual(M.detectSequence([2, 6, 18]).next.slice(0, 2), [54, 162]);
  assert.deepEqual(M.detectSequence([3, 7, 11]).next.slice(0, 1), [15]);
  assert.deepEqual(M.detectSequence([1, 1, 2, 3, 5]).next.slice(0, 3), [8, 13, 21]);
  assert.deepEqual(M.detectSequence([1, 8, 27, 64, 125]).next.slice(0, 1), [216]);
  assert.deepEqual(M.detectSequence([1, 2, 4, 8, 16]).next.slice(0, 1), [32]);
  assert.equal(M.detectSequence([1, 2]), null);
});

test("modular arithmetic", () => {
  assert.equal(M.modN(-7n, 3n), 2n);
  assert.equal(M.modPow(4n, 13n, 497n), 445n);
  assert.equal(M.modPow(2n, 10n ** 18n, 1000000007n), M.modPow(2n, 10n ** 18n % 1000000006n, 1000000007n));
  assert.equal(M.modInverse(3n, 11n), 4n);
  assert.equal(M.modInverse(17n, 3120n), 2753n);
  assert.equal(M.modInverse(6n, 9n), null);
  assert.equal(M.modPow(3n, -1n, 11n), 4n);
  assert.deepEqual(M.crt([[2n, 3n], [3n, 5n], [2n, 7n]]), { x: 23n, m: 105n });
  assert.deepEqual(M.crt([[1n, 4n], [3n, 6n]]), { x: 9n, m: 12n });
  assert.equal(M.crt([[1n, 4n], [2n, 6n]]), null);
});

test("chart data and rendering", () => {
  const d = M.parseChartData("Apples, 10\nPears, 1,200\nKiwi: 3");
  assert.deepEqual(d.labels, ["Apples", "Pears", "Kiwi"]);
  assert.deepEqual(d.series[0].values, [10, 1200, 3]);
  const t = M.parseChartData("Month\tA\tB\nJan\t1\t2\nFeb\t3\t4");
  assert.deepEqual(t, { labels: ["Jan", "Feb"], series: [{ name: "A", values: [1, 3] }, { name: "B", values: [2, 4] }] });
  assert.deepEqual(M.parseChartData("5\n7").series[0].values, [5, 7]);
  assert.equal(M.parseChartData(""), null);
  assert.deepEqual(M.niceTicks(0, 87, 5), [0, 20, 40, 60, 80, 100]);
  for (const type of ["bar", "line", "area", "pie", "donut"]) {
    const svg = M.chartSVG(t, { type, title: "A <b>" });
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"));
    assert.ok(svg.includes("A &lt;b&gt;"));
  }
  assert.ok(M.plotSVG({ xmin: -1, xmax: 1, ymin: -1, ymax: 1, curves: [{ f: (x) => x }] }).includes("<path"));
});

test("like terms are combined", () => {
  assert.equal(M.derivative("2x*sin(x) + x^2*cos(x)").text, "2sin(x) + 4x*cos(x) - x^2*sin(x)");
  assert.equal(M.derivative("x^3 - x + x").text, "3x^2");
});
