import test from "node:test";
import assert from "node:assert/strict";
import { evaluate, compile, freeVars, formatNumber, parse } from "../lib/expr.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("precedence and associativity", () => {
  assert.equal(evaluate("1 + 2 * 3"), 7);
  assert.equal(evaluate("(1 + 2) * 3"), 9);
  assert.equal(evaluate("2 ^ 3 ^ 2"), 512);
  assert.equal(evaluate("-2 ^ 2"), -4);
  assert.equal(evaluate("2 ^ -1"), 0.5);
  assert.equal(evaluate("10 - 4 - 3"), 3);
  assert.equal(evaluate("100 / 10 / 5"), 2);
});
test("implicit multiplication and unicode", () => {
  assert.equal(evaluate("2(3+4)"), 14);
  assert.equal(evaluate("(1+1)(2+2)"), 8);
  near(evaluate("2pi"), 2 * Math.PI);
  near(evaluate("2π"), 2 * Math.PI);
  assert.equal(evaluate("6 × 7 ÷ 2 − 1"), 20);
  assert.equal(evaluate("√16"), 4);
  assert.equal(evaluate("3x", { vars: { x: 4 } }), 12);
});
test("functions, factorial, percent, mod", () => {
  assert.equal(evaluate("5!"), 120);
  assert.equal(evaluate("3!!".replace("!!", "!")), 6);
  assert.equal(evaluate("50%"), 0.5);
  assert.equal(evaluate("200 + 10%"), 220);
  assert.equal(evaluate("50 - 20%"), 40);
  assert.equal(evaluate("17 mod 5"), 2);
  assert.equal(evaluate("-7 mod 3"), 2);
  assert.equal(evaluate("max(3, 9, 2)"), 9);
  assert.equal(evaluate("nCr(5, 2)"), 10);
  assert.equal(evaluate("sqrt(2)^2").toFixed(10), "2.0000000000");
  near(evaluate("ln(e)"), 1);
  assert.equal(evaluate("log(1000)"), 3);
  near(evaluate("0.5!"), Math.sqrt(Math.PI) / 2, 1e-9);
});
test("angle modes", () => {
  near(evaluate("sin(90)", { angle: "deg" }), 1);
  near(evaluate("sin(pi/2)"), 1);
  near(evaluate("asin(1)", { angle: "deg" }), 90);
  near(evaluate("cos 60", { angle: "deg" }), 0.5);
});
test("errors are thrown, never evaluated as code", () => {
  assert.throws(() => evaluate("2 +"));
  assert.throws(() => evaluate("alert(1)"));
  assert.throws(() => evaluate("constructor"));
  assert.throws(() => evaluate("1; 2"));
  assert.throws(() => evaluate(""));
  assert.throws(() => evaluate("foo"));
});
test("compile and free variables", () => {
  const f = compile("x^2 + 1");
  assert.equal(f({ x: 3 }), 10);
  assert.deepEqual(freeVars("sin(x) + a*pi"), ["x", "a"]);
  assert.ok(parse("1+2"));
});
test("number formatting", () => {
  assert.equal(formatNumber(0.1 + 0.2), "0.3");
  assert.equal(formatNumber(1 / 3), "0.333333333333");
  assert.equal(formatNumber(1e20), "1e20");
  assert.equal(formatNumber(NaN), "Not a number");
  assert.equal(formatNumber(-Infinity), "-∞");
});
