import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../logic/foxhens.js";
import { mulberry32 } from "../lib/rng.js";

const blank = () => ({ hens: new Array(F.N).fill(0), fox: F.at(3, 3), turn: "fox", chain: false, henMoves: 0, caps: 0 });

test("board: 33 points, symmetric lines, 9-point coop, 13 hens", () => {
  assert.equal(F.N, 33);
  for (let a = 0; a < F.N; a++) for (const b of F.NB[a]) if (b >= 0) assert.ok(F.adjacent(b, a));
  assert.equal(F.COOP.length, 9);
  const s = F.newGame();
  assert.equal(F.henCount(s), 13);
  assert.ok(F.COOP.includes(s.fox));
  assert.equal(s.turn, "hens");
  // centre has 8 lines, (3,2) (odd) only 4
  assert.equal(F.NB[F.at(3, 3)].filter((x) => x >= 0).length, 8);
  assert.equal(F.NB[F.at(3, 2)].filter((x) => x >= 0).length, 4);
});

test("hens move forward or sideways only, never backwards or onto pieces", () => {
  const s = F.newGame();
  const ms = F.henMoves(s);
  assert.ok(ms.length > 0);
  for (const m of ms) {
    assert.ok(F.PTS[m.to].y <= F.PTS[m.from].y);
    assert.ok(F.adjacent(m.from, m.to));
    assert.ok(!s.hens[m.to] && s.fox !== m.to);
  }
  const b = blank(); b.turn = "hens"; b.hens[F.at(3, 3)] = 1; b.fox = F.at(0, 2);
  const tos = F.henMoves(b).map((m) => F.PTS[m.to]);
  assert.ok(tos.every((p) => p.y <= 3));
  assert.equal(tos.length, 5); // up, left, right, two forward diagonals
});

test("fox steps along lines and jumps to capture", () => {
  const s = blank();
  assert.equal(F.foxMoves(s).length, 8);
  s.hens[F.at(3, 4)] = 1;
  const js = F.foxJumps(s);
  assert.equal(js.length, 1);
  assert.equal(js[0].to, F.at(3, 5));
  const n = F.apply(s, js[0]);
  assert.equal(n.hens[F.at(3, 4)], 0);
  assert.equal(n.fox, F.at(3, 5));
  assert.equal(n.turn, "hens");
  // no jump when landing is occupied
  s.hens[F.at(3, 5)] = 1;
  assert.equal(F.foxJumps(s).length, 0);
  // no diagonal jump from an odd point
  const o = blank(); o.fox = F.at(3, 2); o.hens[F.at(4, 3)] = 1;
  assert.equal(F.foxJumps(o).length, 0);
});

test("capture chains keep the turn; fox may stop", () => {
  const s = blank();
  for (let i = 0; i < 13; i++) s.hens[F.at(2 + (i % 3), 4 + Math.floor(i / 3) % 3)] = 0;
  s.hens = new Array(F.N).fill(0);
  // fill decoys so hens stay >= 9 after captures
  for (const [x, y] of [[0, 2], [1, 2], [5, 2], [6, 2], [0, 4], [6, 4], [2, 0], [4, 0], [2, 6], [4, 6]]) s.hens[F.at(x, y)] = 1;
  s.hens[F.at(3, 4)] = 1; s.hens[F.at(4, 5)] = 1; // 3,3 -> 3,5 -> 5,... no: 3,5 over 4,5 -> 5,5 invalid
  s.hens[F.at(4, 5)] = 0; s.hens[F.at(2, 5)] = 0;
  s.hens[F.at(3, 6)] = 0;
  // chain: (3,3) over (3,4) to (3,5), then over (2,4)? diag from (3,5) even: to (1,3)
  s.hens[F.at(2, 4)] = 1;
  const n1 = F.apply(s, { from: F.at(3, 3), to: F.at(3, 5), over: F.at(3, 4) });
  assert.equal(n1.chain, true);
  assert.equal(n1.turn, "fox");
  const opts = F.foxMoves(n1);
  assert.ok(opts.some((m) => m.stop));
  assert.ok(opts.some((m) => m.to === F.at(1, 3)));
  assert.ok(!opts.some((m) => !m.stop && m.over == null)); // no plain steps mid-chain
  const n2 = F.apply(n1, { from: F.at(3, 5), to: F.at(1, 3), over: F.at(2, 4) });
  assert.equal(n2.caps, 2);
  const stop = F.apply(n1, { stop: true });
  assert.equal(stop.turn, "hens");
  // foxTurns lists both the stop and the full chain
  const ts = F.foxTurns(s);
  assert.ok(ts.some((t) => t.seq.filter((m) => m.over != null).length === 2));
});

test("trap detection and win conditions", () => {
  const s = blank(); s.fox = F.at(3, 0); s.turn = "fox";
  // fox at top middle (odd point): neighbours (2,0) (4,0) (3,1); block with supported hens
  for (const [x, y] of [[2, 0], [4, 0], [3, 1], [3, 2], [2, 2], [4, 2], [0, 4], [1, 4], [5, 4], [6, 4]]) s.hens[F.at(x, y)] = 1;
  assert.equal(F.foxMoves(s).length, 0);
  assert.equal(F.winner(s), "hens");
  assert.match(F.winReason(s), /trapped/);
  const c = blank(); c.turn = "fox"; c.fox = F.at(3, 4);
  for (const i of F.COOP) c.hens[i] = 1;
  assert.equal(F.winner(c), "hens");
  const f = blank(); f.turn = "hens";
  for (let i = 0; i < 8; i++) f.hens[F.at(i % 7, 4)] = 1; f.hens[F.at(6, 4)] = 0;
  assert.ok(F.henCount(f) < 9);
  assert.equal(F.winner(f), "fox");
  const t = F.newGame(); t.turn = "fox"; t.henMoves = F.MAX_HEN_MOVES;
  assert.equal(F.winner(t), "fox");
  assert.equal(F.winner(F.newGame()), null);
});

test("AI returns legal turns for both sides and a full AI game finishes", () => {
  for (const lvl of [0, 1, 2]) {
    const cap = lvl === 2 ? 12 : 400;
    const rng = mulberry32(lvl + 5);
    let s = F.newGame(), n = 0;
    while (!F.winner(s) && n++ < cap) {
      const seq = F.aiTurn(s, lvl, rng);
      assert.ok(seq.length > 0);
      const side = s.turn;
      for (const m of seq) { assert.ok(F.isLegal(s, m), JSON.stringify(m)); s = F.apply(s, m); }
      assert.notEqual(s.turn, side);
    }
    if (lvl < 2) assert.ok(F.winner(s));
  }
});

test("AI fox takes a free hen; AI hens avoid giving one away", () => {
  const s = blank(); for (const [x, y] of [[3, 4], [0, 4], [1, 4], [5, 4], [6, 4], [2, 6], [4, 6], [2, 5], [4, 5], [0, 2]]) s.hens[F.at(x, y)] = 1;
  const seq = F.aiTurn(s, 1, () => 0.5);
  assert.ok(seq[0].over != null);
  const h = F.newGame();
  for (let i = 0; i < 10; i++) {
    const m = F.aiTurn(h, 1, mulberry32(i))[0];
    const n = F.apply(h, m);
    assert.equal(F.foxJumps(n).length, 0);
  }
});
