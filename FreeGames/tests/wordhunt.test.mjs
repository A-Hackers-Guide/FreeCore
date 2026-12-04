import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES } from "../logic/words.js";
import { generate, DIRS_BY_LEVEL, lineCells, matchSelection } from "../logic/wordsearch.js";
import { mulberry32 } from "../lib/rng.js";
test("themes: 15+ themes of 15+ clean words", () => {
  assert.ok(THEMES.length >= 15);
  for (const t of THEMES) { assert.ok(t.words.length >= 15, t.name); for (const w of t.words) assert.match(w, /^[A-Z]{3,11}$/); }
});
test("placed words read correctly in allowed directions, deterministic by seed", () => {
  for (let lvl = 0; lvl < 3; lvl++) for (let s = 1; s < 30; s++) {
    const size = [10, 12, 14][lvl], dirs = DIRS_BY_LEVEL[lvl];
    const { grid, placed } = generate(mulberry32(s), size, THEMES[s % THEMES.length].words, dirs, [8, 10, 12][lvl]);
    assert.ok(placed.length >= 6);
    for (const p of placed) {
      assert.ok(dirs.some(([dx, dy]) => dx === p.dx && dy === p.dy));
      const read = Array.from(p.word, (_, i) => grid[p.y + p.dy * i][p.x + p.dx * i]).join("");
      assert.equal(read, p.word);
      const cells = lineCells(p.x, p.y, p.x + p.dx * (p.word.length - 1), p.y + p.dy * (p.word.length - 1));
      assert.equal(matchSelection(placed, cells.reverse())?.word, p.word);
    }
    const again = generate(mulberry32(s), size, THEMES[s % THEMES.length].words, dirs, [8, 10, 12][lvl]);
    assert.deepEqual(again.grid, grid);
  }
});
test("lineCells rejects bent lines", () => { assert.equal(lineCells(0, 0, 2, 1), null); assert.equal(lineCells(0, 0, 3, 3).length, 4); });
