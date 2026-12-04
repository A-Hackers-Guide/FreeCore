// Quality round 5: known-answer tests for the maths, units and science tools,
// plus the edge cases (empty, huge, invalid input) that used to misbehave.
import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../lib/numbers.js";
import * as E from "../lib/expr.js";
import * as B from "../lib/base.js";
import * as U from "../lib/units.js";
import * as C3 from "../lib/calc3.js";
import * as NT from "../lib/numtheory.js";
import * as MX from "../lib/matrix.js";
import * as S from "../lib/solve.js";
import * as W from "../lib/words.js";
import * as P from "../lib/science.js";
import * as S4 from "../lib/sci4.js";
import * as L4 from "../lib/learn4.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

/* ------------------------------------------------------------ money maths */
test("loan payment and amortisation", () => {
  near(N.loanPayment(200000, 6, 360), 1199.10, 1e-5);           // classic 30-year mortgage
  near(N.loanPayment(10000, 0, 48), 10000 / 48);                  // 0% loan
  near(N.loanPayment(25000, 4.5, 60), 466.08, 1e-5);
  const a = N.amortize(200000, 6, 360);
  assert.equal(a.rows.length, 360);
  near(a.totalInterest, 231676.38, 1e-7);
  near(a.rows[0].interest, 1000);                                  // 200000 × 0.5%
  near(a.rows.at(-1).balance, 0, 1e-6);
  const x = N.amortize(200000, 6, 360, 200);                      // extra 200/month
  assert.ok(x.rows.length < 260 && x.rows.length > 240);
  assert.ok(x.totalInterest < a.totalInterest);
});
test("compound interest with monthly deposits", () => {
  // FV = P(1+r)^n + PMT((1+r)^n − 1)/r with r = 5%/12, n = 120
  near(N.compound({ principal: 10000, ratePct: 5, years: 10, n: 12, contribution: 200 }).final, 47526.55, 1e-7);
  near(N.compound({ principal: 1000, ratePct: 5, years: 10, n: 1 }).final, 1628.894627, 1e-8);
  near(N.compound({ principal: 1000, ratePct: 0, years: 3, contribution: 100 }).final, 4600);
  assert.equal(N.compound({ principal: 500, ratePct: 5, years: 0 }).final, 500);
});
test("tip, discount and tax backwards", () => {
  const t = N.tip(80, 15, 4);
  near(t.tip, 12); near(t.total, 92); near(t.each, 23);
  const r = N.tip(100, 18, 3, { roundUp: true });
  assert.equal(r.each, 40); assert.equal(r.total, 120);
  const d = N.discount(200, 25, 8);
  near(d.saved, 50); near(d.after, 150); near(d.tax, 12); near(d.total, 162);
  near(108 / (1 + 8 / 100), 100);                                  // the "remove tax" formula the tool uses
});

/* --------------------------------------------------------------- statistics */
test("statistics: sample vs population, quartiles, median, mode", () => {
  const s = N.stats([2, 4, 4, 4, 5, 5, 7, 9]);
  assert.equal(s.mean, 5); assert.equal(s.median, 4.5);
  assert.equal(s.popStdDev, 2); near(s.sampleStdDev, Math.sqrt(32 / 7));
  assert.deepEqual(s.mode, [4]);
  assert.equal(s.q1, 4); assert.equal(s.q3, 5.5);                // linear interpolation (QUARTILE.INC)
  const one = N.stats([5]);
  assert.ok(Number.isNaN(one.sampleStdDev));                      // shown as a dash in the tool
  assert.equal(N.stats([]), null);
  assert.ok(Number.isNaN(N.stats([-1, 2]).geometricMean));
  assert.deepEqual(N.stats([1, 1, 2, 2, 3]).mode, [1, 2]);
  assert.deepEqual(N.stats([1, 2, 3]).mode, []);
  // 200k distinct values: no "Maximum call stack" from spreading into Math.max
  const big = Array.from({ length: 200000 }, (_, i) => i);
  assert.equal(N.stats(big).median, 99999.5);
});

/* ---------------------------------------------------------------- fractions */
test("fractions", () => {
  assert.equal(N.evalFraction("1 1/2 + 3/4").toString(), "9/4");
  assert.equal(N.evalFraction("1 1/2 + 3/4").mixed(), "2 1/4");
  assert.equal(N.evalFraction("-1 1/2").toString(), "-3/2");
  assert.equal(N.evalFraction("2/3 × (1 1/4 − 1/2)").toString(), "1/2");
  assert.equal(N.evalFraction("2^-2").toString(), "1/4");
  assert.equal(N.evalFraction("0.125").toString(), "1/8");
  assert.throws(() => N.evalFraction("1/0"), /zero/);
  assert.throws(() => N.evalFraction("2^99999"), /10000/);        // would freeze building a 30,000-digit power
  assert.throws(() => N.evalFraction(""), /Empty/);
  assert.equal(N.toFraction(0.375).toString(), "3/8");
  assert.equal(N.toFraction(Math.PI, 1000).toString(), "355/113");
  assert.equal(N.toFraction(-0.5).toString(), "-1/2");
  // huge numerator and denominator still give a decimal value
  near(+new N.Frac(10n ** 400n + 1n, 3n * 10n ** 399n), 10 / 3);
});

/* --------------------------------------------------------- expression engine */
test("calculator expressions", () => {
  assert.equal(E.evaluate("-2^2"), -4);
  assert.equal(E.evaluate("2^3^2"), 512);
  assert.equal(E.evaluate("200 + 10%"), 220);
  assert.equal(E.evaluate("50 - 20%"), 40);
  assert.equal(E.formatNumber(E.evaluate("sin(30)", { angle: "deg" })), "0.5");
  assert.equal(E.evaluate("2(3+4)^2/7"), 14);
  assert.equal(E.evaluate("nCr(49,6)"), 13983816);
  assert.equal(E.evaluate("nPr(5,2)"), 20);
  assert.equal(E.evaluate("-7 mod 3"), 2);
  assert.equal(E.evaluate("root(-8,3)"), -2);
  assert.equal(E.evaluate("log 1000"), 3);
  assert.equal(E.evaluate("lcm(4,6)"), 12);
  near(E.evaluate("0.5!"), Math.sqrt(Math.PI) / 2);
  assert.equal(E.formatNumber(0.1 + 0.2), "0.3");
  assert.equal(E.formatNumber(1e21), "1e21");
});
test("huge combinatorics don't freeze", () => {
  const t0 = Date.now();
  assert.equal(E.evaluate("nCr(1e15, 5e14)"), Infinity);
  assert.equal(E.evaluate("nPr(1e15, 1e14)"), Infinity);
  assert.ok(Date.now() - t0 < 500);
  assert.equal(E.evaluate("171!"), Infinity);
});

/* --------------------------------------------------------------------- bases */
test("bases and two's complement", () => {
  assert.equal(B.convertBase("ff", 16, 2), "11111111");
  assert.equal(B.convertBase("255", 10, 16), "ff");
  assert.equal(B.convertBase("-101", 2, 10), "-5");
  assert.equal(B.convertBase("0.1", 10, 2), "0.000110011001100110011001");
  assert.equal(B.convertBase("0.8", 16, 10), "0.5");
  assert.equal(B.convertBase("zz", 36, 10), "1295");
  assert.equal(B.convertBase(String(2n ** 100n), 10, 16), "1" + "0".repeat(25));
  assert.equal(B.twosComplement(-1n, 8), "11111111");
  assert.equal(B.twosComplement(-128n, 8), "10000000");
  assert.equal(B.twosComplement(127n, 8), "01111111");
  assert.equal(B.twosComplement(-1n, 16), "1".repeat(16));
  assert.throws(() => B.parseBig("12", 2), /base-2/);
  assert.throws(() => B.parseBig("", 10), /Empty/);
});

/* --------------------------------------------------------------------- units */
test("unit conversions (exact definitions)", () => {
  near(U.convert(1, "length", "in", "cm"), 2.54);
  near(U.convert(1, "length", "nmi", "m"), 1852);
  near(U.convert(1, "mass", "st", "lb"), 14);
  near(U.convert(1, "mass", "oz", "g"), 28.349523125);
  near(U.convert(37, "temperature", "c", "f"), 98.6);
  near(U.convert(0, "temperature", "c", "k"), 273.15);
  near(U.convert(1, "volume", "ukgal", "l"), 4.54609);
  near(U.convert(1, "cooking", "tbsp", "tsp"), 3);
  near(U.convert(1, "speed", "kn", "kph"), 1.852);
  near(U.convert(1, "pressure", "bar", "psi"), 14.503773773, 1e-9);
  near(U.convert(1, "energy", "kcal", "kJ"), 4.184);
  near(U.convert(1, "power", "hp", "W"), 745.69987158227);
  near(U.convert(1, "data", "TB", "GiB"), 931.3225746, 1e-9);
  near(U.convert(180, "angle", "deg", "rad"), Math.PI);
  near(U.convert(1, "time", "yr", "d"), 365.2425);
  near(U.convert(60, "frequency", "rpm", "Hz"), 1);
  near(U.convert(1, "area", "ha", "ac"), 2.4710538147, 1e-9);
});
test("findUnit understands symbols, names, plurals and US spellings", () => {
  assert.deepEqual(U.findUnit("ms"), { cat: "time", id: "ms" });        // was metres
  assert.deepEqual(U.findUnit("s"), { cat: "time", id: "s" });          // was not found
  assert.deepEqual(U.findUnit("feet"), { cat: "length", id: "ft" });
  assert.deepEqual(U.findUnit("inches"), { cat: "length", id: "in" });
  assert.deepEqual(U.findUnit("kilometers"), { cat: "length", id: "km" });
  assert.deepEqual(U.findUnit("MB"), { cat: "data", id: "MB" });
  assert.deepEqual(U.findUnit("Mbit"), { cat: "data", id: "Mbit" });
  assert.deepEqual(U.findUnit("°F"), { cat: "temperature", id: "f" });
  assert.deepEqual(U.findUnit("km/h"), { cat: "speed", id: "kph" });
  assert.deepEqual(U.findUnit("gallons"), { cat: "volume", id: "usgal" });
  assert.equal(U.findUnit(""), null);
  assert.equal(U.findUnit("bogus"), null);
});

/* --------------------------------------------------------- significant figures */
test("significant figures and rounding", () => {
  assert.equal(C3.countSigFigs("0.004560").count, 4);
  assert.deepEqual(C3.countSigFigs("1200"), { count: 2, max: 4, ambiguous: true });
  assert.equal(C3.countSigFigs("1200.").count, 4);
  assert.equal(C3.countSigFigs("6.02e23").count, 3);
  assert.equal(C3.countSigFigs("abc"), null);
  assert.equal(C3.roundSig(123456, 3), "123000");
  assert.equal(C3.roundSig(0.0045678, 2), "0.0046");
  assert.equal(C3.roundSig(9.99, 2), "10");
  assert.equal(C3.roundSig(0, 3), "0.00");
  assert.equal(C3.roundDecimals(1.005, 2), "1.01");
  assert.equal(C3.roundDecimals(2.675, 2), "2.68");
  assert.equal(C3.roundDecimals(-2.5, 0), "-3");
  // These printed "NaN" before (String(1e21) and String(1e-7) are already e-notation).
  assert.equal(C3.roundDecimals(1e21, 2), "1000000000000000000000.00");
  assert.equal(C3.roundDecimals(1e-7, 2), "0.00");
  assert.equal(C3.roundDecimals(1e-7, 8), "0.00000010");
  assert.equal(C3.roundDecimals(1.5e-10, 12), "0.000000000150");
});

/* ------------------------------------------------------------------ triangle */
test("triangle solver: SSS, SAS, ASA and the ambiguous SSA case", () => {
  const [t] = C3.solveTriangle({ a: 3, b: 4, c: 5 });
  near(t.C, 90); near(t.area, 6); near(t.circumradius, 2.5); near(t.inradius, 1);
  const [s] = C3.solveTriangle({ a: 3, b: 4, C: 90 });
  near(s.c, 5); near(s.A, 36.86989764584);
  const [g] = C3.solveTriangle({ A: 30, B: 60, c: 10 });
  near(g.a, 5); near(g.b, 8.660254037844);
  const amb = C3.solveTriangle({ a: 6, b: 8, A: 30 });
  assert.equal(amb.length, 2);
  near(amb[0].B, 41.8103148958); near(amb[1].B, 138.1896851042);
  assert.equal(C3.solveTriangle({ a: 4, b: 8, A: 30 }).length, 1);    // right-angle limit
  assert.throws(() => C3.solveTriangle({ a: 1, b: 2, c: 5 }), /can't make a triangle/);
  assert.throws(() => C3.solveTriangle({ a: 2, b: 8, A: 30 }), /No triangle/);
  assert.throws(() => C3.solveTriangle({ A: 30, B: 60, C: 90 }), /at least one side/);
});
test("shapes", () => {
  near(C3.shapeCalc("circle", { r: 1 }).area, Math.PI);
  near(C3.shapeCalc("sphere", { r: 3 }).volume, 36 * Math.PI);
  near(C3.shapeCalc("cone", { r: 3, h: 4 }).slant, 5);
  near(C3.shapeCalc("polygon", { n: 6, s: 1 }).area, (3 * Math.sqrt(3)) / 2);
  assert.equal(C3.shapeCalc("polygon", { n: 3.5, s: 1 }), null);
  assert.equal(C3.shapeCalc("circle", { r: -1 }), null);
});

/* --------------------------------------------- probability and distributions */
test("normal distribution and binomial", () => {
  near(C3.phi(1.96), 0.9750021048517795, 1e-12);
  near(C3.phi(-1), 0.15865525393145707, 1e-12);
  near(C3.phi(0), 0.5);
  near(C3.ppf(0.975), 1.959963984540054, 1e-12);
  near(C3.ppf(0.5), 0, 1e-12);
  near(C3.ppf(0.001), -3.090232306167813, 1e-10);
  near(C3.phi(-5), 2.866515718791939e-7, 1e-9);
  const b = C3.binomial(10, 3, 0.5);
  near(b.exactly, 120 / 1024); near(b.atMost, 176 / 1024); near(b.atLeast, 968 / 1024);
  near(C3.binomPmf(100, 50, 0.5), 0.07958923738717877, 1e-10);
  assert.equal(C3.nCrBig(49, 6), 13983816n);
  assert.equal(C3.nCrBig(100, 50), 100891344545564193334812497256n);
  assert.equal(C3.nPrBig(10, 3), 720n);
  assert.equal(C3.comboRep(5, 3), 35n);
  assert.equal(C3.factBig(25), 15511210043330985984000000n);
  assert.equal(C3.oddsFromP(0.25).for, "1 : 3");
});
test("regression", () => {
  const f = C3.regress([[1, 2], [2, 4], [3, 6]]);
  near(f.params.a, 2); near(f.params.b, 0, 1e-12); near(f.r2, 1); near(f.r, 1);
  const q = C3.regress([[0, 1], [1, 2], [2, 5], [3, 10]], "quad");      // y = x² + 1
  near(q.params.a, 1); near(q.params.b, 0, 1e-9); near(q.params.c, 1);
  const e = C3.regress([[0, 3], [1, 6], [2, 12]], "exp");               // y = 3e^(ln2 x)
  near(e.params.a, 3); near(e.params.b, Math.LN2);
  assert.throws(() => C3.regress([[1, 1]]), /two/);
  assert.throws(() => C3.regress([[1, 1], [1, 2]]), /same/);
});

/* --------------------------------------------------------------- calculus */
test("derivatives, integrals and limits", () => {
  assert.equal(C3.derivative("x^2*sin(x)").text, "2x*sin(x) + x^2*cos(x)");
  assert.equal(C3.derivative("3x^2+2x").text, "6x + 2");
  assert.equal(C3.derivative("2^x").text, "2^x*ln(2)");
  assert.equal(C3.derivative("x^x").text, "x^x*(ln(x) + 1)");
  assert.equal(C3.derivative("x - x").text, "0");
  near(C3.integrate(Math.sin, 0, Math.PI), 2, 1e-10);
  near(C3.integrate((x) => x * x, 0, 3), 9, 1e-12);
  near(C3.integrate((x) => x * x, 3, 0), -9, 1e-12);
  // Integrable singularities at an end used to return NaN.
  near(C3.integrate((x) => 1 / Math.sqrt(x), 0, 1), 2, 1e-5);
  near(C3.integrate(Math.log, 0, 1), -1, 1e-6);
  near(C3.limit((x) => Math.sin(x) / x, 0).value, 1);
  assert.ok(Number.isNaN(C3.limit((x) => 1 / x, 0).value));
  near(C3.limit((x) => (1 + 1 / x) ** x, Infinity).value, Math.E, 1e-5);
  near(C3.sumSeries((n) => 1 / (n * n), 1, 100000), Math.PI ** 2 / 6, 1e-5);
});

/* ---------------------------------------------------------------- complex */
test("complex numbers", () => {
  const f = (s) => C3.fmtComplex(C3.evalComplex(s));
  assert.equal(f("(3+4i)*(1-2i)/2"), "5.5 − i");
  assert.equal(f("1/i"), "-i");
  assert.equal(f("sqrt(-4)"), "2i");
  assert.equal(f("e^(i*pi)"), "-1");
  assert.equal(f("(1+i)^2"), "2i");
  assert.equal(C3.fmtComplex({ re: NaN, im: 0 }), "—");               // was the word "undefined"
  const r = C3.cRoots(C3.C(8), 3);
  near(r[0].re, 2); near(r[0].im, 0, 1e-12);
  assert.throws(() => C3.evalComplex("1/0"), /zero/);
});

/* -------------------------------------------------- bitwise, IEEE, sequences */
test("bitwise and floating point", () => {
  const r = C3.bitOps(12n, 10n, 8, 1);
  assert.equal(r.and, 8n); assert.equal(r.or, 14n); assert.equal(r.xor, 6n); assert.equal(r.notA, 243n);
  assert.equal(r.shl, 24n); assert.equal(C3.bitOps(0x80n, 0n, 8, 1).shr, 0xc0n);  // arithmetic shift keeps the sign
  assert.equal(C3.bitOps(0x81n, 0n, 8, 1).rotl, 0x03n);
  assert.equal(C3.toSigned(255n, 8), -1n);
  assert.equal(C3.floatBits(0.1, 32).hex, "3DCCCCCD");
  assert.equal(C3.floatBits(-2, 64).hex, "C000000000000000");
  assert.equal(C3.floatBits(1, 32).exponent, 0);
  assert.equal(C3.bitsToFloat("40490FDB", 32).toFixed(5), "3.14159");
});
test("sequences and modular arithmetic", () => {
  const g = C3.geometric(2, 3, 8);
  assert.equal(g.term, 4374); assert.equal(g.sum, 6560);
  assert.equal(C3.geometric(1, 0.5, 3).infinite, 2);
  const a = C3.arithmetic(3, 4, 10);
  assert.equal(a.term, 39); assert.equal(a.sum, 210);
  assert.equal(C3.fibonacci(90), 2880067194370816120n);
  assert.deepEqual(C3.detectSequence([2, 6, 12, 20, 30]).next.slice(0, 2), [42, 56]);
  assert.equal(C3.modPow(7n, 128n, 13n), 3n);
  assert.equal(C3.modPow(2n, -1n, 7n), 4n);
  assert.equal(C3.modInverse(3n, 11n), 4n);
  assert.equal(C3.modInverse(4n, 8n), null);
  assert.deepEqual(C3.crt([[2n, 3n], [3n, 5n], [2n, 7n]]), { x: 23n, m: 105n });
  assert.equal(C3.crt([[1n, 2n], [0n, 4n]]), null);
  assert.deepEqual(C3.simplifyRatio([1920, 1080]), [16, 9]);
  assert.deepEqual(C3.simplifyRatio([2.5, 7.5, 10]), [1, 3, 4]);
  near(C3.solveProportion(3, 4, 9, null), 12);
});

/* ----------------------------------------------------------- number theory */
test("primes, factors, Roman numerals", () => {
  assert.equal(NT.isPrime(2n ** 61n - 1n), true);
  assert.equal(NT.isPrime(561n), false);                              // Carmichael number
  assert.equal(NT.formatFactors(NT.factorize(360n).factors), "2^3 × 3^2 × 5");
  assert.equal(NT.formatFactors(NT.factorize(600851475143n).factors), "71 × 839 × 1471 × 6857");
  assert.equal(NT.totient(36n, NT.factorize(36n).factors), 12n);
  assert.equal(NT.classify(28n, NT.factorize(28n).factors), "perfect");
  assert.equal(NT.nextPrime(100n), 101n); assert.equal(NT.prevPrime(100n), 97n); assert.equal(NT.prevPrime(2n), null);
  assert.equal(NT.gcdList([12n, 18n, 30n]), 6n); assert.equal(NT.lcmList([4n, 6n, 10n]), 60n);
  assert.equal(NT.primesBetween(1, 100).primes.length, 25);
  // "2 to 10^15" used to sieve every base prime up to 3·10^7 first; now it stops after the cap.
  let t0 = Date.now();
  const r = NT.primesBetween(2, 1e15, 5000);
  assert.equal(r.primes.length, 5000); assert.equal(r.more, true); assert.equal(r.primes[4999], 48611);
  assert.ok(Date.now() - t0 < 500);
  assert.deepEqual(NT.primesBetween(1e15, 1e15 + 40).primes, [1000000000000037]);
  assert.equal(NT.toRoman(3999), "MMMCMXCIX");
  assert.equal(NT.toRoman(1994), "MCMXCIV");
  assert.throws(() => NT.toRoman(0), /zero/);
  assert.throws(() => NT.toRoman(4000), /3,999/);
  assert.equal(NT.fromRoman("mcmxciv"), 1994);
  assert.throws(() => NT.fromRoman("IIII"), /standard/);
  assert.equal(NT.romanDate("2026-12-04"), "MMXXVI·XII·IV");
});

/* ------------------------------------------------------------------ matrices */
test("matrices", () => {
  assert.equal(MX.det([[1, 2], [3, 4]]), -2);
  assert.equal(MX.det([[1, 2], [2, 4]]), 0);
  assert.equal(MX.det([[2, 0, 0], [0, 3, 0], [0, 0, 4]]), 24);
  // A matrix of tiny entries isn't singular (the pivot tolerance used to be absolute).
  near(MX.det([[1e-12, 0], [0, 1e-12]]), 1e-24, 1e-9);
  assert.equal(MX.det([[0, 0], [0, 0]]), 0);
  assert.deepEqual(MX.tidy(MX.inverse([[4, 7], [2, 6]])).map((r) => r.map((x) => +x.toFixed(10))), [[0.6, -0.7], [-0.2, 0.4]]);
  assert.throws(() => MX.inverse([[1, 2], [2, 4]]), /no inverse/);
  assert.equal(MX.rank([[1, 2], [2, 4]]), 1);
  assert.deepEqual(MX.power([[1, 1], [1, 0]], 10), [[89, 55], [55, 34]]);
  const ev = MX.eigenvalues([[2, 1, 0], [1, 3, 1], [0, 1, 4]]);
  near(ev[0].re, 3 + Math.sqrt(3)); near(ev[1].re, 3); near(ev[2].re, 3 - Math.sqrt(3));
  assert.deepEqual(MX.eigenvalues([[0, -1], [1, 0]]), [{ re: 0, im: 1 }, { re: 0, im: -1 }]);
  assert.deepEqual(MX.solve([[2, 1], [1, -1]], [5, 1]).x, [2, 1]);
  assert.equal(MX.solve([[1, 1], [1, 1]], [1, 2]).kind, "none");
  assert.throws(() => MX.mul([[1, 2]], [[1, 2]]), /columns/);
});

/* ------------------------------------------------------------------ equations */
test("equation solvers", () => {
  assert.deepEqual(S.quadratic(1, -3, 2).roots, [{ re: 1, im: 0 }, { re: 2, im: 0 }]);
  assert.deepEqual(S.quadratic(1, 2, 5).roots, [{ re: -1, im: 2 }, { re: -1, im: -2 }]);
  assert.deepEqual(S.quadratic(1, -2, 1).roots, [{ re: 1, im: 0 }]);
  assert.equal(S.quadratic(0, 0, 0).kind, "all");
  assert.deepEqual(S.cubic(1, -6, 11, -6).map((r) => r.re), [1, 2, 3]);
  assert.equal(S.cubic(1, 0, 0, -8)[0].re, 2);
  assert.deepEqual(S.cubic(0, 0, 0, 5), []);                          // the tool now says "no solution"
  assert.equal(S.linear(2, 3, 11).x, 4);
  const r = S.numericRoots((x) => x ** 3 - 2 * x - 1, -10, 10);
  assert.equal(r.length, 3);
  near(r[2], (1 + Math.sqrt(5)) / 2, 1e-9);
});

/* ---------------------------------------------------------- numbers to words */
test("number words", () => {
  assert.equal(W.numberToWords("1234.56"), "one thousand two hundred thirty-four point five six");
  assert.equal(W.numberToWords("101", { lang: "en-gb" }), "one hundred and one");
  assert.equal(W.numberToWords("21", { ordinal: true }), "twenty-first");
  assert.equal(W.numberToWords("12", { ordinal: true }), "twelfth");
  assert.equal(W.numberToWords("80", { lang: "fr" }), "quatre-vingts");
  assert.equal(W.numberToWords("71", { lang: "fr" }), "soixante et onze");
  assert.equal(W.numberToWords("21", { lang: "de" }), "einundzwanzig");
  assert.equal(W.numberToWords("21", { lang: "es" }), "veintiuno");
  assert.equal(W.moneyToWords("1234.56"), "one thousand two hundred thirty-four and 56/100 dollars");
  assert.equal(W.moneyToWords("1.999"), "two and 00/100 dollars");
  assert.throws(() => W.numberToWords("abc"), /Type a number/);
  assert.throws(() => W.numberToWords("1".repeat(40)), /too big/);
});

/* --------------------------------------------------------------- science */
test("molar mass, SI prefixes, Ohm's law, SUVAT, colour bands", () => {
  near(P.molarMass("H2O").mass, 18.015, 1e-4);
  near(P.molarMass("CuSO4·5H2O").mass, 249.677, 1e-4);
  near(P.molarMass("Ca(OH)2").mass, 74.092, 1e-4);
  assert.throws(() => P.molarMass("Xx2"), /element/);
  assert.equal(P.parseSI("4.7k"), 4700); assert.equal(P.parseSI("220m"), 0.22); assert.equal(P.parseSI("2M"), 2e6); assert.equal(P.parseSI("10µ"), 1e-5);
  assert.ok(Number.isNaN(P.parseSI("abc")));
  assert.equal(P.formatSI(4700, "Ω", 5), "4.7 kΩ"); assert.equal(P.formatSI(NaN, "V"), "—");
  assert.deepEqual(P.ohm({ V: 12, I: 2 }), { V: 12, I: 2, R: 6, P: 24 });
  near(P.ohm({ P: 100, R: 4 }).V, 20);
  assert.equal(P.parallelR([100, 100]), 50);
  const s = P.suvat({ u: 0, a: 9.81, t: 2 });
  near(s.s, 19.62); near(s.v, 19.62);
  assert.throws(() => P.suvat({ u: 1, v: 0, s: 10, a: 1 }), /three/);
  assert.equal(P.decodeBands(["yellow", "violet", "red", "gold"]).ohms, 4700);
  assert.equal(P.decodeBands(["brown", "black", "black", "red", "brown"]).ohms, 10000);
  assert.deepEqual(P.encodeBands(4700).bands, ["yellow", "violet", "red", "gold"]);
  assert.equal(P.nearestE(4800), 4700);
});
test("sci4: logic, circuits, decay, gases, balancing, pH, projectile, lenses, dB, genetics, codes", () => {
  const tt = S4.truthTable(S4.parseBool("A & (B | !C)"));
  assert.deepEqual(tt.minterms, [4, 6, 7]);
  assert.equal(S4.formatSOP(S4.simplify([1, 2, 3], 2), ["A", "B"]), "A + B");
  near(S4.rc(1000, 10e-6).tau, 0.01); near(S4.rc(1000, 1e-6).fc, 159.15494309, 1e-9);
  near(S4.lc(10e-3, 10e-6).f0, 503.2921210, 1e-9);
  near(S4.chargeV(5, 1, 1), 5 * (1 - Math.exp(-1)));
  near(S4.decay({ N0: 100, t: 11460, T: 5730 }).N, 25);
  near(S4.decay({ N0: 100, N: 25, T: 5730 }).t, 11460);
  near(S4.decay({ N0: 100, N: 50, t: 8 }).T, 8);
  near(S4.idealGas({ P: 101325, n: 1, T: 273.15 }).V * 1000, 22.413969, 1e-6); // molar volume at STP
  near(S4.combinedGas({ P1: 1, V1: 2, T1: 300, P2: 2, V2: null, T2: 600 }).V2, 2);
  assert.equal(S4.balance("C3H8 + O2 -> CO2 + H2O").text, "C3H8 + 5O2 → 3CO2 + 4H2O");
  assert.deepEqual(S4.balance("KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2").coef, [2, 16, 2, 2, 8, 5]);
  assert.deepEqual(S4.balance("MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O").coef, [1, 5, 8, 1, 5, 4]);
  near(S4.phFrom({ H: 1e-3 }).pH, 3); near(S4.phFrom({ pOH: 4 }).pH, 10);
  near(S4.weakAcidPH(0.1, 1.8e-5).pH, 2.87528, 1e-4); // exact quadratic
  near(S4.dilution({ C1: 2, V1: null, C2: 0.5, V2: 100 }).V1, 25);
  const p = S4.projectile(20, 45, 0, 9.81);
  near(p.range, 400 / 9.81, 1e-9); near(p.maxHeight, 100 / 9.81, 1e-9);
  near(S4.thinLens({ f: 10, dO: 30 }).dI, 15); near(S4.thinLens({ f: 10, dO: 30 }).m, -0.5);
  near(S4.thinLens({ f: 10, dO: 5 }).dI, -10);
  near(S4.addLevels([80, 80]), 83.0103, 1e-5);
  near(S4.ampDb(2), 6.0206, 1e-4); near(S4.powerDb(2), 3.0103, 1e-4);
  near(S4.levelAtDistance(90, 1, 10), 70);
  const pn = S4.punnett("Aa", "Aa");
  assert.deepEqual(pn.phenotypes.map((x) => x[1]), [3, 1]);
  assert.equal(S4.punnett("AaBb", "AaBb").phenotypes.map((x) => x[1]).join(":"), "9:3:3:1");
  near(S4.divider(12, 10000, 4700).Vout, 12 * 4700 / 14700);
  near(S4.ledResistor(5, 2, 0.02).R, 150);
  assert.throws(() => S4.ledResistor(5, 2, 0), /current/);             // was R = Infinity
  assert.throws(() => S4.ledResistor(NaN, 2, 0.02), /numbers/);
  assert.equal(S4.smdResistor("472"), 4700); assert.equal(S4.smdResistor("4R7"), 4.7); assert.equal(S4.smdResistor("01C"), 10000);
  assert.equal(S4.capCode("104K").pf, 100000); assert.equal(S4.capCode("104K").tolerance, "±10%");
});

/* ------------------------------------------------------------------ learn4 */
test("learn4: long division, columns, factor trees, unit circle, time words", () => {
  const d = L4.longDivision("7488", "12");
  assert.equal(d.quotient, 624n); assert.equal(d.remainder, 0n);
  const e = L4.longDivision("22", "7", { decimals: 3 });
  assert.equal(e.frac, "142"); assert.equal(L4.expansionText(e.expansion, { overline: false }), "3.(142857)");
  assert.equal(L4.expansionText(L4.decimalExpansion(1, 6), { overline: false }), "0.1(6)");
  assert.throws(() => L4.longDivision("5", "0"), /zero/);
  assert.equal(L4.columnAdd(["478", "256"]).result, "734");
  assert.equal(L4.columnSub("1000", "1").result, "999");
  assert.equal(L4.columnSub("5", "12").negative, true);
  assert.equal(L4.longMultiply("3.25", "4").result, "13");
  assert.equal(L4.longMultiply("47", "23").result, "1081");
  assert.equal(L4.exponentForm(L4.treePrimes(L4.factorTree(360))), "2³ × 3² × 5");
  assert.equal(L4.exponentForm(L4.treePrimes(L4.factorTreeBalanced(360))), "2³ × 3² × 5");
  assert.equal(L4.radFraction(150), "5π/6");
  assert.equal(L4.radFraction(37.5), "5π/24");                          // was rounded to 38° → 19π/90
  assert.equal(L4.radFraction(-30), "11π/6");
  assert.equal(L4.exactTrig(29.6), null);                                // was the exact values for 30°
  assert.deepEqual(L4.exactTrig(150), { sin: "1/2", cos: "−√3/2", tan: "−√3/3", ref: 30, quadrant: 2 });
  assert.equal(L4.exactTrig(270).sin, "−1");
  assert.equal(L4.exactTrig(105).cos, "−(√6 − √2)/4");
  assert.equal(L4.timeInWords(12, 45), "quarter to one");
  assert.equal(L4.timeInWords(3, 1), "one minute past three");
  assert.equal(L4.timeInWords(9, 30), "half past nine");
  assert.deepEqual(L4.handAngles(3, 30), { hour: 105, minute: 180 });
  const c = L4.sm2({}, 4);
  assert.equal(c.interval, 1); assert.equal(L4.sm2(c, 4).interval, 6); assert.equal(L4.sm2(c, 1).interval, 1);
  assert.equal(L4.countWords("It's a well-known fact."), 4);
});
