import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import * as C from "../logic/cages.js";

function checkShape(p) {
  const n = p.n, seen = new Array(n * n).fill(0);
  for (const cg of p.cages) {
    assert.ok(cg.cells.length >= 1);
    for (const i of cg.cells) seen[i]++;
    // connected
    const set = new Set(cg.cells), st = [cg.cells[0]], vis = new Set(st);
    while (st.length) { const i = st.pop(); for (const j of [i - n, i + n, i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1]) if (set.has(j) && !vis.has(j)) { vis.add(j); st.push(j); } }
    assert.equal(vis.size, cg.cells.length, "cage is connected");
  }
  assert.ok(seen.every((v) => v === 1), "cages partition the grid");
  assert.ok(C.isSolvedGrid(p, p.solution), "solution obeys every rule");
  assert.ok(p.givens.every((i) => i >= 0 && i < n * n));
}

test("killer puzzles: unique solution, consistent sums, distinct digits per cage", () => {
  for (const diff of [0, 1, 2]) for (let seed = 1; seed <= 4; seed++) {
    const p = C.generate(mulberry32(seed * 101 + diff), "killer", diff);
    assert.equal(p.n, 9);
    checkShape(p);
    for (const cg of p.cages) {
      const d = cg.cells.map((i) => p.solution[i]);
      assert.equal(d.reduce((a, b) => a + b, 0), cg.sum);
      assert.equal(new Set(d).size, d.length, "no repeats in a cage");
    }
    assert.ok(p.givens.length <= 10, `few givens (${p.givens.length})`);
    const r = C.countSolutions(p, { maxNodes: 2e6 });
    assert.equal(r.aborted, false);
    assert.equal(r.count, 1, `diff ${diff} seed ${seed}`);
    assert.deepEqual(r.sols[0], p.solution);
  }
});

test("calc puzzles: unique solution, targets match the operation", () => {
  for (const diff of [0, 1, 2]) for (let seed = 1; seed <= 6; seed++) {
    const p = C.generate(mulberry32(seed * 7 + diff), "calc", diff);
    assert.equal(p.n, C.CALC_N[diff]);
    checkShape(p);
    for (const cg of p.cages) {
      const d = cg.cells.map((i) => p.solution[i]);
      assert.ok(["+", "-", "*", "/", ""].includes(cg.op));
      if (cg.op === "-" || cg.op === "/") assert.equal(cg.cells.length, 2);
      if (cg.op === "") assert.equal(cg.cells.length, 1);
      assert.equal(C.cageValue(cg, d), cg.sum, JSON.stringify(cg));
      assert.ok(Number.isInteger(cg.sum) && cg.sum > 0 || cg.op === "-");
    }
    const r = C.countSolutions(p, { maxNodes: 2e6 });
    assert.equal(r.count, 1, `diff ${diff} seed ${seed}`);
    assert.deepEqual(r.sols[0], p.solution);
  }
});

test("solvers count multiple solutions and reject contradictions", () => {
  // Calc: a 4×4 with only + cages of whole rows has many solutions.
  const sol = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
  const rows = { kind: "calc", n: 4, box: 0, givens: [], solution: sol, cages: [0, 1, 2, 3].map((r) => ({ cells: [0, 1, 2, 3].map((c) => r * 4 + c), sum: 10, op: "+" })) };
  assert.equal(C.countCalc(rows).count, 2);
  const bad = { ...rows, cages: rows.cages.map((c, k) => (k ? c : { ...c, sum: 11 })) };
  assert.equal(C.countCalc(bad).count, 0);
  // Killer: the empty-clue version of a generated puzzle (one giant 45-sum per row) is not unique.
  const p = C.generate(mulberry32(5), "killer", 0);
  const loose = { ...p, givens: [], cages: [...Array(9).keys()].map((r) => ({ cells: [...Array(9).keys()].map((c) => r * 9 + c), sum: 45, op: "+" })) };
  assert.equal(C.countKiller(loose).count, 2);
  // a wrong sum kills every solution
  const wrong = { ...p, cages: p.cages.map((c, k) => (k ? c : { ...c, sum: c.sum + 1 })) };
  assert.equal(C.countKiller(wrong, { maxNodes: 2e6 }).count, 0);
});

test("cage checks and labels", () => {
  const p = C.generate(mulberry32(9), "calc", 1);
  const g = p.solution.slice();
  for (const cg of p.cages) assert.equal(C.cageOk(p, cg, g), true);
  const cg = p.cages.find((c) => c.cells.length >= 2);
  const g2 = g.slice(); g2[cg.cells[0]] = 0;
  assert.equal(C.cageOk(p, cg, g2), null);
  assert.equal(C.cageValue({ op: "-" }, [2, 6]), 4);
  assert.equal(C.cageValue({ op: "/" }, [2, 6]), 3);
  assert.ok(Number.isNaN(C.cageValue({ op: "/" }, [4, 6])));
  assert.equal(C.cageLabel(p, { sum: 12, op: "*" }), "12×");
  assert.equal(C.cageLabel({ kind: "killer" }, { sum: 17, op: "+" }), "17");
  assert.equal(C.labelCell({ cells: [12, 3, 4] }), 3);
});

test("generation is deterministic per seed and quick", () => {
  assert.deepEqual(C.generate(mulberry32(42), "killer", 1), C.generate(mulberry32(42), "killer", 1));
  assert.deepEqual(C.generate(mulberry32(42), "calc", 2), C.generate(mulberry32(42), "calc", 2));
  assert.notDeepEqual(C.generate(mulberry32(42), "calc", 2), C.generate(mulberry32(43), "calc", 2));
  const t = Date.now();
  for (let s = 0; s < 3; s++) C.generate(mulberry32(900 + s), "killer", 1);
  assert.ok(Date.now() - t < 6000);
});
