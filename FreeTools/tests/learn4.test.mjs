import test from "node:test";
import assert from "node:assert/strict";
import {
  longDivision, decimalExpansion, factorTreeBalanced, treeDepth, expansionText, columnAdd, columnSub, longMultiply, factorTree, treePrimes, exponentForm,
  radFraction, exactTrig, timeInWords, digitalTime, handAngles, sm2, parseCards, dueCards, pickFact, factWeight, essayPlan, countWords,
} from "../lib/learn4.js";

test("long division steps", () => {
  const r = longDivision("7488", "12");
  assert.equal(r.quotient, 624n);
  assert.equal(r.remainder, 0n);
  assert.deepEqual(r.steps.map((s) => [Number(s.cur), s.q, Number(s.product), Number(s.rem)]), [[7, 0, 0, 7], [74, 6, 72, 2], [28, 2, 24, 4], [48, 4, 48, 0]]);
  const r2 = longDivision("100", "7", { decimals: 3 });
  assert.equal(r2.quotient, 14n);
  assert.equal(r2.remainder, 2n);
  assert.equal(r2.frac, "285");
  assert.throws(() => longDivision("5", "0"));
  assert.throws(() => longDivision("-5", "2"));
});

test("decimal expansions", () => {
  assert.deepEqual(decimalExpansion(1, 3), { neg: false, int: "0", nonRep: "", rep: "3", truncated: false });
  assert.deepEqual(decimalExpansion(1, 6), { neg: false, int: "0", nonRep: "1", rep: "6", truncated: false });
  assert.deepEqual(decimalExpansion(22, 7), { neg: false, int: "3", nonRep: "", rep: "142857", truncated: false });
  assert.deepEqual(decimalExpansion(3, 8), { neg: false, int: "0", nonRep: "375", rep: "", truncated: false });
  assert.equal(decimalExpansion(1, 97).rep.length, 96);
  assert.equal(expansionText(decimalExpansion(1, 6), { overline: false }), "0.1(6)");
  assert.equal(expansionText(decimalExpansion(-7, 2), { overline: false }), "−3.5");
  assert.equal(expansionText(decimalExpansion(10, 5)), "2");
});

test("column addition and subtraction", () => {
  const a = columnAdd(["478", "256"]);
  assert.equal(a.result, "734");
  assert.deepEqual(a.carries, [0, 1, 1]);
  const b = columnAdd(["999", "1"]);
  assert.equal(b.result, "1000");
  assert.equal(b.carries[3], 1);
  assert.equal(columnAdd(["12", "34", "56"]).result, "102");
  const s = columnSub("503", "178");
  assert.equal(s.result, "325");
  assert.deepEqual(s.borrows, [1, 1, 0]);
  const n = columnSub("12", "40");
  assert.equal(n.result, "28");
  assert.equal(n.negative, true);
});

test("long multiplication", () => {
  const m = longMultiply("47", "36");
  assert.equal(m.result, "1692");
  assert.deepEqual(m.rows.map((r) => r.padded), ["282", "1410"]);
  assert.equal(longMultiply("3.25", "1.2").result, "3.9");
  assert.equal(longMultiply("0.5", "0.5").result, "0.25");
  assert.equal(longMultiply("123456789", "987654321").result, "121932631112635269");
  assert.throws(() => longMultiply("a", "2"));
});

test("factor trees", () => {
  const t = factorTree(360);
  assert.deepEqual(treePrimes(t), [2, 2, 2, 3, 3, 5]);
  assert.equal(exponentForm(treePrimes(t)), "2³ × 3² × 5");
  assert.equal(factorTree(97).prime, true);
  assert.equal(exponentForm(treePrimes(factorTree(1001))), "7 × 11 × 13");
  assert.throws(() => factorTree(1));
  const b = factorTreeBalanced(360);
  assert.deepEqual([b.left.value, b.right.value], [18, 20]);
  assert.deepEqual(treePrimes(b).sort((x, y) => x - y), [2, 2, 2, 3, 3, 5]);
  assert.equal(treeDepth(b), 4);
  assert.equal(treeDepth(factorTree(360)), 6);
});

test("unit circle exact values", () => {
  assert.equal(radFraction(150), "5π/6");
  assert.equal(radFraction(180), "π");
  assert.equal(radFraction(0), "0");
  assert.equal(radFraction(45), "π/4");
  assert.equal(radFraction(270), "3π/2");
  assert.deepEqual(exactTrig(30), { sin: "1/2", cos: "√3/2", tan: "√3/3", ref: 30, quadrant: 1 });
  const e135 = exactTrig(135);
  assert.equal(e135.sin, "√2/2"); assert.equal(e135.cos, "−√2/2"); assert.equal(e135.tan, "−1");
  const e210 = exactTrig(210);
  assert.equal(e210.sin, "−1/2"); assert.equal(e210.cos, "−√3/2"); assert.equal(e210.tan, "√3/3");
  const e300 = exactTrig(300);
  assert.equal(e300.sin, "−√3/2"); assert.equal(e300.cos, "1/2"); assert.equal(e300.tan, "−√3");
  assert.equal(exactTrig(90).tan, "undefined");
  assert.equal(exactTrig(180).cos, "−1");
  assert.equal(exactTrig(195).sin, "−(√6 − √2)/4");
  assert.equal(exactTrig(37), null);
});

test("time in words", () => {
  assert.equal(timeInWords(3, 0), "three o'clock");
  assert.equal(timeInWords(15, 15), "quarter past three");
  assert.equal(timeInWords(4, 30), "half past four");
  assert.equal(timeInWords(4, 45), "quarter to five");
  assert.equal(timeInWords(11, 35), "twenty-five to twelve");
  assert.equal(timeInWords(0, 7), "seven minutes past twelve");
  assert.equal(timeInWords(6, 59), "one minute to seven");
  assert.equal(digitalTime(13, 5), "1:05");
  assert.equal(digitalTime(0, 30), "12:30");
  assert.equal(digitalTime(9, 5, true), "09:05");
  assert.deepEqual(handAngles(3, 30), { hour: 105, minute: 180 });
});

test("SM-2 flashcards", () => {
  let c = sm2({}, 5, 0);
  assert.deepEqual([c.ease, c.interval, c.reps], [2.6, 1, 1]);
  c = sm2(c, 4, 0);
  assert.deepEqual([c.ease, c.interval, c.reps], [2.6, 6, 2]);
  c = sm2(c, 4, 0);
  assert.equal(c.interval, 16); // round(6 × 2.6)
  c = sm2(c, 1, 0);
  assert.equal(c.reps, 0); assert.equal(c.interval, 1);
  assert.equal(c.ease, 2.06);
  assert.equal(sm2({}, 3, 0).ease, 2.36);
  let low = { ease: 1.3 }; low = sm2(low, 0, 0); assert.equal(low.ease, 1.3);
  assert.deepEqual(parseCards("cat\tgato\n# note\ndog :: perro\nhouse - casa\nbad line\nsun; sol"),
    [{ front: "cat", back: "gato" }, { front: "dog", back: "perro" }, { front: "house", back: "casa" }, { front: "sun", back: "sol" }]);
  assert.equal(dueCards([{ due: 5 }, { due: 50 }, {}], 10).length, 2);
});

test("times tables weighting", () => {
  assert.ok(factWeight({ wrong: 2 }) > factWeight({ right: 5 }));
  let i = 0; const seq = [0, 0.999999];
  const f1 = pickFact([7], 12, {}, () => seq[i++]);
  assert.deepEqual(f1, [7, 1]);
  const f2 = pickFact([7], 12, {}, () => seq[i++]);
  assert.deepEqual(f2, [7, 12]);
  const heavy = pickFact([3], 2, { "3x2": { wrong: 50 } }, () => 0.5);
  assert.deepEqual(heavy, [3, 2]);
  assert.equal(pickFact([], 12, {}), null);
});

test("essay plan", () => {
  const p = essayPlan({ target: 2000, written: 500, daysLeft: 5, sessionsPerDay: 2 });
  assert.equal(p.left, 1500); assert.equal(p.perDay, 300); assert.equal(p.perSession, 150);
  assert.equal(p.pct, 25); assert.equal(p.intro, 200); assert.equal(p.body, 1600); assert.equal(p.paragraphs, 13);
  assert.equal(Math.round(p.readMinutes * 10) / 10, 8.4);
  assert.equal(countWords("It's a well-known fact — 3 cats."), 6);
});
