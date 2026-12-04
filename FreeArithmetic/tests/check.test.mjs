// Answer checker: equivalent forms accepted, wrong answers and wrong forms rejected.
import test from "node:test";
import assert from "node:assert/strict";
import { check, answerToInput, formatAnswer, exprToTex, parseRational } from "../engine/check.js";
import { evalStr } from "../engine/expr.js";
import { md, inline, tex, speak, plain } from "../engine/render.js";

const ok = (inp, a) => assert.equal(check(inp, a).ok, true, `expected "${inp}" accepted for ${JSON.stringify(a)}`);
const no = (inp, a) => assert.equal(check(inp, a).ok, false, `expected "${inp}" rejected for ${JSON.stringify(a)}`);
const eqv = (inp, a) => { const r = check(inp, a); assert.equal(r.ok, false); assert.equal(r.equivalent, true, `expected "${inp}" equivalent-but-wrong-form`); };

test("numbers", () => {
  const a = { kind: "num", value: 0.5 };
  for (const s of ["0.5", ".5", "+0.5", "1/2", "2/4", " 0.50 ", "0.5 cm"]) ok(s, a);
  for (const s of ["5", "0.05", "abc", "1/3"]) no(s, a);
  ok("1,200", { kind: "num", value: 1200 });
  ok("1200", { kind: "num", value: 1200 });
  ok("12 cm²", { kind: "num", value: 12, unit: "cm²" });
  ok("45°", { kind: "num", value: 45 });
  ok("x = 7", { kind: "num", value: 7 });
  ok("-3", { kind: "num", value: -3 });
  ok("3.14", { kind: "num", value: 3.1416, tol: 0.005 });
  no("3.1", { kind: "num", value: 3.1416, tol: 0.005 });
  eqv("1/2", { kind: "num", value: 0.5, frac: false });
});

test("fractions", () => {
  const a = { kind: "frac", n: 3, d: 4 };
  for (const s of ["3/4", "0.75", ".75", "3 / 4"]) ok(s, a);
  eqv("6/8", a);
  ok("6/8", { kind: "frac", n: 3, d: 4, simplest: false });
  eqv("0.75", { kind: "frac", n: 3, d: 4, decimal: false });
  no("4/3", a);
  const m = { kind: "frac", n: 3, d: 2, mixed: true };
  for (const s of ["1 1/2", "3/2", "1.5"]) ok(s, m);
  eqv("3/2", { kind: "frac", n: 3, d: 2, mixedOnly: true });
  ok("-1 1/2", { kind: "frac", n: -3, d: 2 });
  ok("-3/2", { kind: "frac", n: -3, d: 2 });
  ok("3/-2", { kind: "frac", n: -3, d: 2 });
  ok("2", { kind: "frac", n: 4, d: 2 });
  no("0.33", { kind: "frac", n: 1, d: 3 });
  assert.match(check("0.333", { kind: "frac", n: 1, d: 3 }).msg, /exact/);
  assert.deepEqual(parseRational("2 3/4"), { n: 11, d: 4, form: "mixed", rawN: 11, rawD: 4 });
});

test("money", () => {
  const a = { kind: "money", value: 1.25 };
  for (const s of ["$1.25", "1.25", "1.25 dollars", "$ 1.25"]) ok(s, a);
  ok("75c", { kind: "money", value: 0.75 });
  ok("75¢", { kind: "money", value: 0.75 });
  ok("$1,250.00", { kind: "money", value: 1250 });
  no("1.2", a);
});

test("expressions: algebraic equivalence by evaluation", () => {
  const a = { kind: "expr", value: "2*x^2+3*x-1", vars: ["x"] };
  for (const s of ["2x^2+3x-1", "3x + 2x² - 1", "x(2x+3)-1", "2*x*x+3*x-1", "y = 2x^2+3x-1"]) ok(s, a);
  for (const s of ["2x^2+3x+1", "2x+3x-1", "2y^2+3y-1"]) no(s, a);
  const f = { kind: "expr", value: "(x+2)*(x+3)", vars: ["x"], form: "factored" };
  ok("(x+3)(x+2)", f);
  eqv("x^2+5x+6", f);
  const e = { kind: "expr", value: "x^2+5*x+6", vars: ["x"], form: "expanded" };
  ok("x^2 + 5x + 6", e);
  eqv("(x+2)(x+3)", e);
  const ex = { kind: "expr", value: "3*sqrt(2)", noVars: true, exact: true };
  ok("3√2", ex); ok("sqrt(18)", ex); ok("3sqrt(2)", ex);
  eqv("4.2426", ex);
  no("4.2426x", ex);
  ok("x/2", { kind: "expr", value: "0.5*x", vars: ["x"] });
  ok("sin(x)^2", { kind: "expr", value: "1-cos(x)^2", vars: ["x"] });
  ok("ln(x^2)", { kind: "expr", value: "2*ln(x)", vars: ["x"] });            // positive-domain fallback
  ok("x^3/3 + 7", { kind: "expr", value: "x^3/3", vars: ["x"], upToConstant: true });
  no("x^3", { kind: "expr", value: "x^3/3", vars: ["x"], upToConstant: true });
  ok("-4(-2)^(n-1)", { kind: "expr", value: "-4*(-2)^(n-1)", vars: ["n"] }); // integer points
  ok("2+3i", { kind: "expr", value: "(1+i)^2+2+i", vars: [] });
});

test("equations, sets, lists, tuples", () => {
  const a = { kind: "eq", value: "y=2*x+3", vars: ["x", "y"] };
  for (const s of ["y = 2x + 3", "2x - y = -3", "y - 3 = 2x", "2x+3"]) ok(s, a);
  no("y = 3x + 2", a);
  ok("(x-1)^2+(y+2)^2=9", { kind: "eq", value: "x^2-2*x+y^2+4*y-4=0", vars: ["x", "y"] });
  const set = { kind: "set", items: [{ kind: "num", value: 2 }, { kind: "num", value: -3 }] };
  for (const s of ["2, -3", "-3, 2", "x = 2 or x = -3", "x=-3, x=2", "{2,-3}", "-3 and 2"]) ok(s, set);
  no("2", set); no("2, 3", set); no("2, -3, 4", set);
  ok("±3", { kind: "set", items: [{ kind: "num", value: 3 }, { kind: "num", value: -3 }] });
  const list = { kind: "list", items: [1, 5, 9].map((v) => ({ kind: "num", value: v })) };
  ok("1, 5, 9", list); ok("1 5 9", list); no("9, 5, 1", list);
  const tup = { kind: "tuple", items: [{ kind: "num", value: 2 }, { kind: "num", value: -3 }] };
  for (const s of ["(2, -3)", "2,-3", "<2,-3>", "(2,-3)"]) ok(s, tup);
  no("(-3, 2)", tup);
  ok("1,200, 5", { kind: "list", items: [{ kind: "num", value: 1200 }, { kind: "num", value: 5 }] });
});

test("text, compare, inequality, time, complex, matrix, choice kinds", () => {
  const t = { kind: "text", accept: ["photosynthesis"] };
  ok("Photosynthesis", t); ok("photosynthesis.", t); ok("photosynthesys", t); no("respiration", t);
  no("photosynthesys", { kind: "text", accept: ["photosynthesis"], spell: true });
  ok("<", { kind: "compare", value: "<" }); ok("less than", { kind: "compare", value: "<" }); no(">", { kind: "compare", value: "<" });
  const iq = { kind: "ineq", v: "x", op: ">=", value: 3 };
  for (const s of ["x >= 3", "x≥3", "3 <= x", "x=>3"]) ok(s, iq);
  no("x > 3", iq); no("x <= 3", iq); no("x >= 4", iq);
  ok("x < -1/2", { kind: "ineq", v: "x", op: "<", value: { n: -1, d: 2 } });
  const tm = { kind: "time", h: 3, m: 5 };
  ok("3:05", tm); ok("3.05", tm); ok("3:05 pm", tm); no("3:50", tm);
  ok("12:00", { kind: "time", h: 12, m: 0 }); ok("12 o'clock", { kind: "time", h: 12, m: 0 });
  const c = { kind: "complex", re: 3, im: -4 };
  for (const s of ["3-4i", "3 - 4i", "-4i+3", "3-4*i"]) ok(s, c);
  no("3+4i", c);
  ok("i", { kind: "complex", re: 0, im: 1 }); ok("-i", { kind: "complex", re: 0, im: -1 });
  const mx = { kind: "matrix", rows: [[1, 2], [3, 4]] };
  ok("[[1,2],[3,4]]", mx); ok("1 2; 3 4", mx); no("[[1,2],[4,3]]", mx);
  ok("[[0.5,1]]", { kind: "matrix", rows: [[0.5, 1]] }); ok("[[1/2,1]]", { kind: "matrix", rows: [[0.5, 1]] });
  ok(2, { kind: "choice", index: 2 }); no(1, { kind: "choice", index: 2 });
  ok([2, 0], { kind: "multi", indices: [0, 2] }); no([0], { kind: "multi", indices: [0, 2] });
  ok([2, 0, 1], { kind: "order", order: [2, 0, 1] }); no([0, 2, 1], { kind: "order", order: [2, 0, 1] });
  assert.equal(check("", { kind: "num", value: 1 }).blank, true);
});

test("answerToInput round-trips and formatAnswer renders", () => {
  const kinds = [
    { kind: "num", value: 1234.5 }, { kind: "frac", n: 7, d: 3, mixedOnly: true }, { kind: "money", value: 3.5 },
    { kind: "expr", value: "x^2-1", vars: ["x"] }, { kind: "eq", value: "y=-x+2" }, { kind: "ineq", v: "t", op: "<", value: { n: 5, d: 2 } },
    { kind: "time", h: 9, m: 0 }, { kind: "complex", re: -1, im: 1 }, { kind: "matrix", rows: [[1, 0], [0, 1]] },
  ];
  for (const a of kinds) { assert.ok(check(answerToInput(a), a).ok, JSON.stringify(a)); assert.ok(formatAnswer(a).length); }
  assert.equal(exprToTex("2*x^2+3*x-1"), "2 x^{2} + 3 x - 1");
  assert.match(exprToTex("sqrt(x)/2"), /\\frac\{\\sqrt\{x\}\}\{2\}/);
});

test("expression parser basics", () => {
  assert.equal(evalStr("2(3+4)"), 14);
  assert.equal(evalStr("2^3^2"), 512);
  assert.equal(evalStr("-3^2"), -9);
  assert.equal(evalStr("(-8)^(1/3)"), -2);
  assert.ok(Math.abs(evalStr("sin(pi/6)") - 0.5) < 1e-12);
  assert.equal(evalStr("log(2, 32)"), 5);
  assert.equal(evalStr("|-4|+5!"), 124);
  assert.throws(() => evalStr("2+"));
});

test("renderer: maths, markup, speech and plain text", () => {
  const h = tex("\\frac{3}{4} + x^{2} - \\sqrt{2}");
  assert.match(h, /m-frac/); assert.match(h, /<sup>/); assert.match(h, /m-sqrt/);
  assert.match(h, /aria-label="3 over 4 plus x squared minus the square root of 2"/);
  assert.match(md("Cost is \\$5 and $x+1$.\n\nNext **bold**"), /Cost is \$5 and <span class="math"/);
  assert.match(md("> line one\n> line two"), /<blockquote/);
  assert.match(md("```\nprint(1)\n```"), /<pre class="code"><code>print\(1\)/);
  assert.match(md("- a\n- b"), /<ul class="md-list"><li>a<\/li><li>b<\/li><\/ul>/);
  assert.match(inline("[[say:es-ES|hola]]"), /data-lang="es-ES"/);
  assert.match(inline("[[img:🐸]] frog"), /class="pic"/);
  assert.equal(plain("$\\frac{1}{2}$ of 10"), "1/2 of 10");
  assert.equal(speak("What is $3 \\times 4$?"), "What is 3 times 4 ?");
  assert.match(tex("\\mat{1,2;3,4}"), /m-mat-g/);
  assert.match(tex("\\lim_{x \\to 0} \\frac{\\sin x}{x}"), /m-lims/);
  assert.doesNotMatch(md("<script>alert(1)</script>"), /<script>/);
});

test("order answers: identical tiles may swap and listed alternatives are accepted", async () => {
  const { check: chk } = await import("../engine/check.js");
  const p = { choices: ["the", "dog", "the", "sees", "cat."], a: { kind: "order", order: [0, 4, 3, 2, 1] } };
  assert.equal(chk([0, 4, 3, 2, 1], p.a, p).ok, true);
  assert.equal(chk([2, 4, 3, 0, 1], p.a, p).ok, true, "the two 'the' tiles are interchangeable");
  assert.equal(chk([0, 1, 3, 2, 4], p.a, p).ok, false);
  assert.equal(chk([0, 0, 3, 2, 1], p.a, p).ok, false, "a tile cannot be used twice");
  const q = { choices: ["Hoy", "hace", "calor."], a: { kind: "order", order: [0, 1, 2], alts: [["Hace", "calor", "hoy."]] } };
  assert.equal(chk([1, 2, 0], q.a, q).ok, true, "alternative order (case and final punctuation ignored)");
  assert.equal(chk([2, 1, 0], q.a, q).ok, false);
  assert.equal(chk([1, 2], q.a, q).ok, false);
});
