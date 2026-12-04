import test from "node:test";
import assert from "node:assert/strict";
import { CLUES, WORDS, PATTERNS, DIFF_KEYS, isSymmetric, slotsOf, generate, fromSolution, isComplete, isFull } from "../logic/inkwell.js";
import { RAW_LINES } from "../logic/inkwell-clues.js";
import { mulberry32 } from "../lib/rng.js";

test("clue list is clean: uppercase, unique, 3-5 letters, non-empty clues", () => {
  const seen = new Set();
  for (const line of RAW_LINES) {
    const w = line.split(" ")[0];
    assert.match(w, /^[A-Z]{3,5}$/, line);
    assert.ok(!seen.has(w), "duplicate " + w);
    seen.add(w);
    const clue = CLUES.get(w);
    assert.ok(clue && clue.length >= 2, "clue for " + w);
    assert.ok(!clue.toUpperCase().split(/[^A-Z]+/).includes(w), "clue gives away " + w);
  }
  assert.ok(WORDS.length >= 300);
});

test("patterns are symmetric and every white cell is in an across and a down entry of length >= 3", () => {
  for (const k of DIFF_KEYS) for (const p of PATTERNS[k]) {
    assert.ok(isSymmetric(p), p.join("/"));
    const n = p.length;
    const { slots } = slotsOf(p);
    for (const s of slots) assert.ok(s.cells.length >= 3, p.join("/"));
    for (let i = 0; i < n * n; i++) {
      if (p[Math.floor(i / n)][i % n] === "#") continue;
      assert.ok(slots.some((s) => s.dir === "across" && s.cells.includes(i)) && slots.some((s) => s.dir === "down" && s.cells.includes(i)));
    }
  }
});

test("generator succeeds for many seeds; every entry is a clued word and unique; grid symmetric", () => {
  for (const diff of [0, 1, 2]) for (let s = 0; s < 25; s++) {
    const t0 = Date.now();
    const p = generate(mulberry32(s * 31 + diff), diff);
    assert.ok(Date.now() - t0 < 3000, "slow");
    assert.equal(p.n, diff === 0 ? 4 : 5);
    assert.ok(isSymmetric(p.rows));
    const answers = p.entries.map((e) => e.answer);
    assert.equal(new Set(answers).size, answers.length, "unique entries");
    for (const a of answers) assert.ok(!answers.includes(a + "S"), "singular and plural " + a);
    for (const e of p.entries) {
      assert.ok(CLUES.has(e.answer), e.answer);
      assert.equal(e.clue, CLUES.get(e.answer));
      assert.equal(e.cells.map((i) => p.solution[i]).join(""), e.answer);
    }
    for (let i = 0; i < p.n * p.n; i++) assert.equal(p.solution[i] === "#", p.rows[Math.floor(i / p.n)][i % p.n] === "#");
  }
});

test("generation is deterministic per seed and restorable from the saved solution", () => {
  const a = generate(mulberry32(99), 1), b = generate(mulberry32(99), 1);
  assert.equal(a.sol, b.sol);
  const c = fromSolution(a.sol, a.n);
  assert.deepEqual(c.entries.map((e) => e.answer + e.dir + e.num), a.entries.map((e) => e.answer + e.dir + e.num));
});

test("completion detection", () => {
  const p = generate(mulberry32(5), 0);
  const letters = p.solution.map((ch) => (ch === "#" ? "" : ch));
  assert.ok(isComplete(p, letters) && isFull(p, letters));
  const i = p.solution.findIndex((ch) => ch !== "#");
  letters[i] = letters[i] === "A" ? "B" : "A";
  assert.ok(!isComplete(p, letters) && isFull(p, letters));
  letters[i] = "";
  assert.ok(!isFull(p, letters));
});
