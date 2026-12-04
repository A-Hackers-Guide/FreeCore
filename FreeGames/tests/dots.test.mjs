import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame, play, sidesOf, boxesOf, aiMove, over, score, isSafe, free } from "../logic/dots.js";

test("geometry: every box has 4 distinct sides and lines touch 1–2 boxes", () => {
  const s = newGame(3, 4);
  for (let b = 0; b < 12; b++) { const sd = sidesOf(s, b); assert.equal(new Set(sd).size, 4); for (const l of sd) assert.ok(boxesOf(s, l).includes(b)); }
  assert.equal(s.lines.length, 4 * 4 + 3 * 5);
});

test("completing a box scores and keeps the turn", () => {
  const s = newGame(2);
  const [t, b, l, r] = sidesOf(s, 0);
  play(s, t); play(s, b); play(s, l);
  const turn = s.turn;
  const done = play(s, r);
  assert.deepEqual(done, [0]);
  assert.equal(s.boxes[0], turn);
  assert.equal(s.turn, turn);
});

test("AI takes a free box and avoids third sides", () => {
  const s = newGame(3);
  const [t, b, l] = sidesOf(s, 4);
  s.lines[t] = s.lines[b] = s.lines[l] = 1;
  const m = aiMove(s, 1, () => 0.5);
  assert.ok(boxesOf(s, m).includes(4));
  const s2 = newGame(3);
  const [t2, b2] = sidesOf(s2, 4);
  s2.lines[t2] = s2.lines[b2] = 1;
  for (let i = 0; i < 20; i++) assert.ok(isSafe(s2, aiMove(s2, 1)));
});

test("AI vs AI finishes a game", () => {
  const s = newGame(4);
  let n = 0;
  while (!over(s) && n++ < 100) play(s, aiMove(s, 2));
  assert.ok(over(s));
  const [, a, b] = score(s);
  assert.equal(a + b, 16);
  assert.equal(free(s).length, 0);
});
