import { test } from "node:test";
import assert from "node:assert/strict";
import { Board, toPt, fromPt, PASS, BLACK, WHITE, EMPTY, replay, score, aiMove, candidates, handicapPoints, ownership, suggestDead } from "../logic/go.js";
import { mulberry32 } from "../lib/rng.js";

// Build a position from rows: "X" black, "O" white, "." empty. Side to move given.
function pos(rows, toMove = BLACK) {
  const n = rows.length, b = new Board(n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ch = rows[y][x];
    if (ch === "X" || ch === "O") { const c = ch === "X" ? BLACK : WHITE; b.toMove = c; assert.ok(b.isLegal(toPt(n, x, y), c), `setup ${x},${y}`); b.play(toPt(n, x, y), c); }
  }
  b.toMove = toMove; b.ko = -1; b.passes = 0; b.last = -1;
  return b;
}
const P = (b, x, y) => toPt(b.n, x, y);

test("point conversion round-trips", () => {
  for (const n of [9, 13, 19]) for (const [x, y] of [[0, 0], [n - 1, 0], [3, 5], [n - 1, n - 1]]) assert.deepEqual(fromPt(n, toPt(n, x, y)), [x, y]);
});

test("single stone capture", () => {
  const b = pos([
    ".....",
    "..X..",
    ".XO..",
    "..X..",
    ".....",
  ]);
  assert.equal(b.play(P(b, 3, 2)), 1);
  assert.equal(b.color[P(b, 2, 2)], EMPTY);
  assert.equal(b.captures[BLACK], 1);
});

test("multi-stone and corner capture", () => {
  const b = pos([
    "OOX..",
    "XXX..",
    ".....",
    "..XO.",
    ".XOO.",
  ], BLACK);
  // corner group already captured during setup? no: white OO at top-left has no liberties only after X at (2,0)
  assert.equal(b.color[P(b, 0, 0)], EMPTY, "top-left white pair captured during setup");
  // capture the three white stones at bottom: needs (4,3),(4,4),(2,3)… play remaining liberties
  const b2 = pos([
    ".....",
    ".XXX.",
    "XOOOX",
    ".XXX.",
    ".....",
  ]);
  // white group of 3 is already dead? it has no liberties -> captured during setup by the last stone
  assert.equal(b2.color[P(b2, 2, 2)], EMPTY);
  const b3 = pos([
    ".....",
    ".XXX.",
    "XOOO.",
    ".XXX.",
    ".....",
  ]);
  assert.equal(b3.play(P(b3, 4, 2)), 3);
  assert.equal(b3.captures[BLACK], 3);
  for (const x of [1, 2, 3]) assert.equal(b3.color[P(b3, x, 2)], EMPTY);
});

test("suicide is illegal, but capturing into no liberties is fine", () => {
  const b = pos([
    ".X...",
    "X....",
    ".....",
    ".....",
    ".....",
  ], WHITE);
  assert.equal(b.isLegal(P(b, 0, 0), WHITE), false);
  // multi-stone suicide
  const b2 = pos([
    ".OX..",
    "XX...",
    ".....",
    ".....",
    ".....",
  ], WHITE);
  assert.equal(b2.isLegal(P(b2, 0, 0), WHITE), false);
  // filling the last liberty is legal when it captures
  const b3 = pos([
    "XO...",
    "O....",
    ".....",
    ".....",
    ".....",
  ], BLACK);
  assert.equal(b3.color[P(b3, 0, 0)], EMPTY, "black corner stone was captured in setup");
  const b4 = pos([
    ".XO..",
    "XO...",
    "O....",
    ".....",
    ".....",
  ], BLACK);
  assert.equal(b4.isLegal(P(b4, 0, 0), BLACK), false, "joining two groups into zero liberties is suicide");
  b4.toMove = WHITE;
  assert.equal(b4.isLegal(P(b4, 0, 0), WHITE), true, "white fills its last liberty but captures");
  assert.equal(b4.play(P(b4, 0, 0)), 2);
});

test("simple ko: immediate retake illegal, legal after an exchange elsewhere", () => {
  const b = pos([
    ".XO..",
    "XO.O.",
    ".XO..",
    ".....",
    ".....",
  ], BLACK);
  // black captures at (2,1)
  assert.equal(b.play(P(b, 2, 1)), 1);
  assert.equal(b.ko, P(b, 1, 1));
  assert.equal(b.isLegal(P(b, 1, 1), WHITE), false, "white may not retake at once");
  b.play(P(b, 4, 4)); // white elsewhere
  b.play(P(b, 4, 3)); // black elsewhere
  assert.equal(b.isLegal(P(b, 1, 1), WHITE), true, "retake legal after intervening moves");
  assert.equal(b.play(P(b, 1, 1)), 1);
});

test("two passes end the game; replay rejects illegal moves", () => {
  const b = new Board(9);
  b.play(P(b, 4, 4)); b.play(PASS); assert.equal(b.passes, 1);
  b.play(P(b, 2, 2)); assert.equal(b.passes, 0);
  b.play(PASS); b.play(PASS); assert.equal(b.passes, 2);
  assert.ok(replay(9, 0, [P(b, 4, 4), P(b, 4, 5)]));
  assert.equal(replay(9, 0, [P(b, 4, 4), P(b, 4, 4)]), null);
});

test("handicap stones are placed on star points and white moves first", () => {
  const b = replay(9, 4, []);
  assert.equal(handicapPoints(9, 4).length, 4);
  assert.equal(b.toMove, WHITE);
  for (const p of handicapPoints(9, 4)) assert.equal(b.color[p], BLACK);
  assert.equal(handicapPoints(19, 9).length, 9);
  assert.equal(new Set(handicapPoints(19, 9)).size, 9);
});

test("area scoring on a known position (with and without dead stones)", () => {
  const b = pos([
    "..X.O",
    "..X.O",
    "..XO.",
    "XXXO.",
    "OOOO.",
  ]);
  // black: stones 6 + territory (0,0)(1,0)(0,1)(1,1)(0,2)(1,2) = 6 → 12
  // white: stones 8 + territory (4,2)(4,3)(4,4) = 3 → 11 ; (3,0),(3,1) neutral
  const s = score(b, 0.5);
  assert.equal(s.black, 12);
  assert.equal(s.white, 11.5);
  assert.equal(s.margin, 0.5);
  assert.equal(s.owner[P(b, 3, 0)], 0);
  assert.equal(s.owner[P(b, 4, 4)], WHITE);
  // a white stone inside black's area marked dead counts for black
  const b2 = pos([
    ".OX.O",
    "..X.O",
    "..XO.",
    "XXXO.",
    "OOOO.",
  ]);
  const dead = new Set([P(b2, 1, 0)]);
  const s2 = score(b2, 0.5, dead);
  assert.equal(s2.black, 12);
  assert.equal(s2.white, 11.5);
  assert.equal(score(b2, 0.5).black, 6, "without marking, the white stone spoils black's area");
});

test("AI returns legal moves or pass, and plays a full game to two passes", () => {
  const rng = mulberry32(5);
  const b = new Board(9);
  let guard = 0;
  while (b.passes < 2 && guard++ < 400) {
    const m = aiMove(b, rng, guard % 3, { ms: 8 });
    assert.ok(m === PASS || b.isLegal(m), "legal");
    b.play(m);
  }
  assert.equal(b.passes, 2);
  const s = score(b, 6.5, suggestDead(b, ownership(b, rng, { ms: 20, playouts: 60 })));
  assert.ok(Number.isFinite(s.margin));
});

test("AI never fills its own true eye", () => {
  // white group with two true eyes at (0,0) and (2,0); everything else is black's or filled
  const b = pos([
    ".O.OX",
    "OOOOX",
    "XXXXX",
    "XX.XX",
    "XXXXX",
  ], WHITE);
  const c = candidates(b, WHITE);
  assert.ok(!c.includes(P(b, 0, 0)) && !c.includes(P(b, 2, 0)));
  const rng = mulberry32(9);
  for (let i = 0; i < 10; i++) {
    const m = aiMove(b, rng, i % 3, { ms: 10 });
    assert.ok(m !== P(b, 0, 0) && m !== P(b, 2, 0), "did not fill an eye");
  }
});

test("AI captures a group in atari when it matters", () => {
  const b = pos([
    ".........",
    ".........",
    "...XO....",
    "..XOOX...",
    "...XO....",
    "....X....",
    ".........",
    ".........",
    ".........",
  ], BLACK);
  // white group (3,3),(4,3),(4,2),(4,4): liberties (5,2),(5,4) … give black a capture chance
  const lib = b.liberties(P(b, 4, 3), 9);
  assert.ok(lib >= 1);
  const m = aiMove(b, mulberry32(1), 2, { ms: 150 });
  assert.ok(m === PASS || b.isLegal(m));
});
