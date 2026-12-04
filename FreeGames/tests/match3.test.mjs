import { test } from "node:test";
import assert from "node:assert/strict";
import { newBoard, findRuns, findMove, expandClears, piece, N } from "../logic/match3.js";
import { mulberry32 } from "../lib/rng.js";
const fromRows = (rows) => rows.join("").split("").map((ch) => piece(+ch));
test("new boards have no runs and at least one move", () => {
  for (let s = 1; s < 40; s++) { const b = newBoard(mulberry32(s)); assert.equal(findRuns(b).length, 0); assert.ok(findMove(b)); }
});
test("finds horizontal and vertical runs", () => {
  const b = fromRows(["11102345", "02345012", "02301234", "03450123", "12345012", "23450123", "34501234", "45012345"]);
  const runs = findRuns(b);
  assert.ok(runs.some((r) => r.dir === "h" && r.cells.length === 3 && r.c === 1));
  assert.ok(runs.some((r) => r.dir === "v" && r.cells.length === 3 && r.c === 0));
});
test("a spark clears its whole row", () => {
  const b = newBoard(mulberry32(3));
  b[2 * N + 4].s = "h";
  const c = expandClears(b, [2 * N + 4]);
  for (let x = 0; x < N; x++) assert.ok(c.has(2 * N + x));
});
