import test from "node:test";
import assert from "node:assert/strict";
import * as J from "../logic/jigsaw.js";
import { mulberry32 } from "../lib/rng.js";

const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test("grid choice is near the requested count with near-square pieces", () => {
  for (const n of J.COUNTS) for (const aspect of [4 / 3, 3 / 4, 16 / 9, 1]) {
    const { cols, rows } = J.gridFor(n, aspect);
    assert.ok(Math.abs(cols * rows - n) / n < 0.2, `${n} @ ${aspect}: ${cols}x${rows}`);
    const pa = aspect * rows / cols;
    assert.ok(pa > 0.7 && pa < 1.4, `piece aspect ${pa}`);
  }
  assert.deepEqual(J.gridFor(12, 4 / 3), { cols: 4, rows: 3 });
});

test("neighbouring pieces have complementary sides; borders are flat", () => {
  const E = J.makeEdges(mulberry32(7), 7, 5);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) {
    const s = J.pieceSides(E, c, r);
    if (r === 0) assert.equal(s[0], 0); else assert.equal(s[0], -J.pieceSides(E, c, r - 1)[2]);
    if (c === 6) assert.equal(s[1], 0); else assert.equal(s[1], -J.pieceSides(E, c + 1, r)[3]);
    if (r === 4) assert.equal(s[2], 0);
    if (c === 0) assert.equal(s[3], 0);
    for (let k = 0; k < 4; k++) if (!((k === 0 && r === 0) || (k === 1 && c === 6) || (k === 2 && r === 4) || (k === 3 && c === 0))) assert.ok(Math.abs(s[k]) === 1);
  }
});

test("shared edge curves coincide exactly and the tab bulges out of one piece into the other", () => {
  const pw = 60, ph = 50;
  const E = J.makeEdges(mulberry32(42), 4, 3);
  // vertical edge between (1,1) and (2,1)
  const A = J.sampleOutline(J.pieceOutline(E, 1, 1, pw, ph), 10).map(([x, y]) => [x + pw, y + ph]);
  const B = J.sampleOutline(J.pieceOutline(E, 2, 1, pw, ph), 10).map(([x, y]) => [x + 2 * pw, y + ph]);
  // outlines: 6 segs per side, 10 samples per seg → side k occupies samples [k*60, (k+1)*60]
  const side = (pts, k) => pts.slice(k * 60, k * 60 + 61);
  const aRight = side(A, 1), bLeft = side(B, 3).slice().reverse();
  assert.equal(aRight.length, bLeft.length);
  aRight.forEach((p, i) => { assert.ok(close(p[0], bLeft[i][0]) && close(p[1], bLeft[i][1]), `pt ${i}`); });
  const sA = J.pieceSides(E, 1, 1)[1];
  const maxX = Math.max(...aRight.map((p) => p[0]));
  const minX = Math.min(...aRight.map((p) => p[0]));
  if (sA === 1) assert.ok(maxX > 2 * pw + 8 && minX >= 2 * pw - 1e-6); else assert.ok(minX < 2 * pw - 8 && maxX <= 2 * pw + 1e-6);
  // horizontal edge between (2,0) and (2,1)
  const T = J.sampleOutline(J.pieceOutline(E, 2, 0, pw, ph), 10).map(([x, y]) => [x + 2 * pw, y]);
  const Bt = J.sampleOutline(J.pieceOutline(E, 2, 1, pw, ph), 10).map(([x, y]) => [x + 2 * pw, y + ph]);
  const tBot = side(T, 2), bTop = side(Bt, 0).slice().reverse();
  tBot.forEach((p, i) => { assert.ok(close(p[0], bTop[i][0]) && close(p[1], bTop[i][1]), `h pt ${i}`); });
  // outline is closed
  const last = A[A.length - 1];
  assert.ok(close(last[0], A[0][0]) && close(last[1], A[0][1]));
});

function solvedPuzzle(cols = 4, rows = 3, ph = 0.9) {
  return J.newPuzzle(mulberry32(3), cols, rows, ph, (i, c, r) => ({ x: 20 + c * 3, y: 20 + r * 3 }));
}

test("snapping: a piece dropped near its neighbour joins it; far away it does not", () => {
  const st = solvedPuzzle();
  const a = st.pieces[0], b = st.pieces[1];
  a.x = 10; a.y = 10;
  b.x = 11 + 0.15; b.y = 10 - 0.12; // close to where it belongs right of a
  const r = J.snap(st, b.g, 0.3);
  assert.equal(r.joined, 1);
  assert.equal(a.g, b.g);
  assert.ok(close(b.x - a.x, 1) && close(b.y - a.y, 0));
  // far: no join
  const c = st.pieces[2]; c.x = 14; c.y = 14;
  assert.equal(J.snap(st, c.g, 0.3).joined, 0);
  // vertical neighbour respects piece height
  const d = st.pieces[4]; d.x = a.x + 0.1; d.y = a.y + st.ph + 0.1;
  J.snap(st, d.g, 0.3);
  assert.equal(d.g, a.g);
  assert.ok(close(d.y - a.y, st.ph));
});

test("groups move together and merge transitively", () => {
  const st = solvedPuzzle();
  const [p0, p1, p2] = st.pieces;
  p0.x = 5; p0.y = 5; p1.x = 6.1; p1.y = 5; J.snap(st, p1.g);
  p2.x = 30; p2.y = 30;
  J.moveGroup(st, p0.g, 10, 2);
  assert.ok(close(p1.x, 16.1) && close(p1.x - p0.x, 1)); // p0's group was pulled onto p1 on snap
  // drop group near p2 so p1-p2 align: p2 should join (the other group moves to us)
  p2.x = p1.x + 1.2; p2.y = p1.y + 0.1;
  J.snap(st, p0.g);
  assert.equal(p2.g, p0.g);
  assert.ok(close(p2.x - p1.x, 1) && close(p2.y - p1.y, 0));
  assert.equal(J.groupOf(st, p0.g).length, 3);
});

test("rotation: neighbours only join when rotated alike, offsets rotate with the group", () => {
  const st = solvedPuzzle();
  const [a, b] = st.pieces;
  a.x = 5; a.y = 5; a.rot = 1;
  b.x = 5; b.y = 6; b.rot = 0; // right neighbour of a after a 90° turn sits below a
  assert.equal(J.snap(st, b.g).joined, 0);
  b.rot = 1;
  assert.equal(J.snap(st, b.g).joined, 1);
  // rotating the pair three more times brings them back to the normal layout
  for (let k = 0; k < 3; k++) J.rotateGroup(st, a.g, a);
  assert.equal(a.rot, 0);
  assert.ok(close(b.x - a.x, 1) && close(b.y - a.y, 0));
  // rotated pieces never snap to the board
  const c = st.pieces[5]; const h = J.home(st, c); c.x = h.x; c.y = h.y; c.rot = 2;
  assert.equal(J.snap(st, c.g).placed, false);
});

test("board snapping, placed groups absorb neighbours, completion detection", () => {
  const st = solvedPuzzle();
  assert.equal(J.isComplete(st), false);
  // place each piece close to home one by one
  st.pieces.forEach((p, i) => {
    const h = J.home(st, p);
    p.x = h.x + (i % 2 ? 0.1 : -0.12); p.y = h.y + 0.08;
    const r = J.snap(st, p.g);
    assert.equal(r.placed, true);
    assert.ok(close(p.x, h.x) && close(p.y, h.y));
  });
  assert.equal(J.isComplete(st), true);
  assert.equal(new Set(st.pieces.map((p) => p.g)).size, 1);
});

test("a loose fully assembled puzzle drops onto the board and completes", () => {
  const st = solvedPuzzle(3, 2, 1);
  st.pieces.forEach((p) => { p.x = 40 + p.c; p.y = 40 + p.r; });
  // join them all by snapping each
  for (const p of st.pieces) J.snap(st, p.g);
  assert.equal(J.isComplete(st), true);
  const h = J.home(st, st.pieces[0]);
  assert.ok(close(st.pieces[0].x, h.x));
});
