import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, RULES, fits, validate, generate, evaluate, shareRows, LIVES } from "../logic/thread.js";
import { mulberry32 } from "../lib/rng.js";

test("categories are clean: unique names, 4+ unique uppercase members, tiers 1-4", () => {
  assert.ok(CATEGORIES.length >= 150);
  const names = new Set();
  for (const c of CATEGORIES) {
    assert.ok(!names.has(c.name), "duplicate " + c.name); names.add(c.name);
    assert.ok([1, 2, 3, 4].includes(c.tier), c.name);
    assert.ok(c.words.length >= 4, c.name);
    assert.equal(new Set(c.words).size, c.words.length, c.name);
    for (const w of c.words) { assert.match(w, /^[A-Z]{2,11}$/, c.name + " " + w); assert.ok(fits(w, c)); }
  }
  for (const t of [1, 2, 3, 4]) assert.ok(CATEGORIES.filter((c) => c.tier === t).length >= 10);
});

test("wordplay rules accept their own members", () => {
  for (const name in RULES) {
    const c = CATEGORIES.find((x) => x.name === name);
    assert.ok(c, name);
    for (const w of c.words) assert.ok(RULES[name](w), name + ": " + w);
  }
});

test("generator: 16 unique words, one group per tier, each word fits only its own group", () => {
  for (let s = 0; s < 500; s++) {
    const p = generate(mulberry32(s));
    assert.equal(p.tiles.length, 16);
    assert.equal(new Set(p.tiles).size, 16);
    assert.deepEqual(p.groups.map((g) => g.tier).sort(), [1, 2, 3, 4]);
    assert.ok(validate(p.groups));
    for (const g of p.groups) for (const w of g.words) {
      assert.ok(p.tiles.includes(w));
      const owners = p.groups.filter((o) => fits(w, CATEGORIES[o.id]));
      assert.deepEqual(owners.map((o) => o.id), [g.id], w);
    }
  }
  const a = generate(mulberry32(42)), b = generate(mulberry32(42));
  assert.deepEqual(a, b);
});

test("validate rejects a word that fits two groups", () => {
  const fruits = CATEGORIES.find((c) => c.name === "Fruits"), yellow = CATEGORIES.find((c) => c.name === "Yellow things");
  const g1 = { id: fruits.id, words: ["LEMON", "PLUM", "PEAR", "FIG"] }, g2 = { id: yellow.id, words: ["SUN", "CANARY", "BUTTER", "CUSTARD"] };
  const g3 = { id: CATEGORIES.find((c) => c.name === "___FISH").id, words: ["STAR", "CAT", "SWORD", "MONK"] };
  const g4 = { id: CATEGORIES.find((c) => c.name === "Silent K").id, words: ["KNIFE", "KNOT", "KNOCK", "KNIT"] };
  assert.ok(!validate([g1, g2, g3, g4]));
  g1.words[0] = "MANGO";
  assert.ok(validate([g1, g2, g3, g4]));
});

test("guess evaluation: correct, one away, wrong, repeat", () => {
  const p = generate(mulberry32(3));
  const [A, B] = p.groups;
  assert.equal(evaluate(p.groups, A.words).kind, "correct");
  assert.equal(evaluate(p.groups, A.words).group, A);
  const one = [A.words[0], A.words[1], A.words[2], B.words[0]];
  assert.equal(evaluate(p.groups, one).kind, "one");
  const two = [A.words[0], A.words[1], B.words[0], B.words[1]];
  assert.equal(evaluate(p.groups, two).kind, "wrong");
  const r = evaluate(p.groups, two);
  assert.equal(evaluate(p.groups, two.slice().reverse(), [r.key]).kind, "repeat");
});

test("win and loss flow", () => {
  const p = generate(mulberry32(11));
  // win: four correct guesses
  let solved = 0, mistakes = 0, hist = [];
  for (const g of p.groups) { const r = evaluate(p.groups, g.words, hist); hist.push(r.key); if (r.kind === "correct") solved++; }
  assert.equal(solved, 4);
  // loss: LIVES distinct wrong guesses
  hist = [];
  const [A, B, C, D] = p.groups;
  const wrongs = [[A.words[0], A.words[1], B.words[0], B.words[1]], [A.words[0], A.words[2], B.words[0], B.words[2]], [C.words[0], C.words[1], D.words[0], D.words[1]], [C.words[0], C.words[2], D.words[0], D.words[2]]];
  for (const w of wrongs) { const r = evaluate(p.groups, w, hist); hist.push(r.key); if (r.kind !== "correct") mistakes++; }
  assert.equal(mistakes, LIVES);
  assert.match(shareRows(p.groups, [A.words, wrongs[0]]), /^\d{4} \d{4}$/);
});
