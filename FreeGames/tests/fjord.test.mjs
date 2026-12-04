import test from "node:test";
import assert from "node:assert/strict";
import * as F from "../logic/fjord.js";
import { mulberry32 } from "../lib/rng.js";

const { ATT, DEF, KING } = F;
const N = 9, at = (r, c, n = N) => r * n + c;
const empty = (n = N) => new Array(n * n).fill(0);
const st = (board, turn, n = N, quiet = 0) => ({ n, board, turn, quiet, ply: 0 });
const has = (moves, f, t) => moves.some((m) => m[0] === f && m[1] === t);

test("starting layouts: 9×9 has 16 attackers, 8 defenders + king; 7×7 has 8 / 4 + king", () => {
  for (const [n, a, d] of [[9, 16, 8], [7, 8, 4]]) {
    const s = F.newGame(n);
    assert.equal(s.board.filter((v) => v === ATT).length, a);
    assert.equal(s.board.filter((v) => v === DEF).length, d);
    assert.equal(s.board[F.throneOf(n)], KING);
    assert.equal(s.turn, ATT);
    assert.ok(F.legalMoves(s).length > 0);
    for (const c of F.cornersOf(n)) assert.equal(s.board[c], 0);
  }
  assert.throws(() => F.layout(8));
});

test("rook moves: blocked by pieces; only the king stops on throne and corners; empty throne can be crossed", () => {
  const b = empty();
  b[at(4, 1)] = ATT; b[at(0, 2)] = DEF; b[at(0, 8 - 1)] = 0; b[at(8, 8)] = 0; b[at(6, 6)] = KING;
  const m = F.movesFor(b, N, ATT);
  assert.ok(has(m, at(4, 1), at(4, 3)));
  assert.ok(!has(m, at(4, 1), at(4, 4)), "can't stop on the throne");
  assert.ok(has(m, at(4, 1), at(4, 7)), "can pass over the empty throne");
  // corner: defender can't stop on it, king can
  const b2 = empty(); b2[at(0, 3)] = DEF; b2[at(8, 5)] = KING;
  assert.ok(!has(F.movesFor(b2, N, DEF), at(0, 3), at(0, 0)));
  assert.ok(has(F.movesFor(b2, N, DEF), at(8, 5), at(8, 8)));
  // blocked
  const b3 = empty(); b3[at(2, 2)] = ATT; b3[at(2, 4)] = DEF; b3[at(5, 5)] = KING;
  assert.ok(!has(F.movesFor(b3, N, ATT), at(2, 2), at(2, 5)));
});

test("custodial capture between two enemies, not by moving between them", () => {
  const b = empty(); b[at(2, 3)] = DEF; b[at(2, 2)] = ATT; b[at(5, 4)] = ATT; b[at(6, 6)] = KING;
  // attacker slides from (5,4) to (2,4): defender at (2,3) is trapped between (2,2) and (2,4)
  const caps = F.makeMove(b, N, at(5, 4), at(2, 4));
  assert.deepEqual(caps, [at(2, 3)]);
  assert.equal(b[at(2, 3)], 0);
  // moving into a sandwich is safe
  const c = empty(); c[at(3, 2)] = ATT; c[at(3, 4)] = ATT; c[at(6, 3)] = DEF; c[at(7, 7)] = KING;
  assert.deepEqual(F.makeMove(c, N, at(6, 3), at(3, 3)), []);
  assert.equal(c[at(3, 3)], DEF);
});

test("corners and the empty throne are hostile; the king helps defenders capture", () => {
  const b = empty(); b[at(0, 1)] = DEF; b[at(3, 2)] = ATT; b[at(6, 6)] = KING;
  assert.deepEqual(F.makeMove(b, N, at(3, 2), at(0, 2)), [at(0, 1)], "against a corner");
  const c = empty(); c[at(3, 4)] = DEF; c[at(2, 0)] = ATT; c[at(7, 7)] = KING; // throne (4,4) empty
  assert.deepEqual(F.makeMove(c, N, at(2, 0), at(2, 4)), [at(3, 4)], "against the empty throne");
  const d = empty(); d[at(5, 5)] = KING; d[at(5, 6)] = ATT; d[at(2, 7)] = DEF;
  assert.deepEqual(F.makeMove(d, N, at(2, 7), at(5, 7)), [at(5, 6)], "king as the anvil");
});

test("king: four attackers (three + the empty throne) on or beside the throne, two attackers anywhere else", () => {
  const b = empty(); b[at(2, 2)] = KING; b[at(1, 2)] = ATT; b[at(3, 2)] = ATT; b[at(2, 1)] = ATT; b[at(2, 3)] = ATT;
  assert.equal(F.kingTaken(b, N), true);
  b[at(2, 3)] = 0; assert.equal(F.kingTaken(b, N), false);
  const c = empty(); c[at(3, 4)] = KING; c[at(2, 4)] = ATT; c[at(3, 3)] = ATT; c[at(3, 5)] = ATT; // throne below at (4,4)
  assert.equal(F.kingTaken(c, N), true);
  const e = empty(); e[at(0, 4)] = KING; e[at(0, 3)] = ATT; e[at(0, 5)] = ATT; e[at(1, 4)] = ATT;
  assert.equal(F.kingTaken(e, N), false);
  // out in the hall an attacker move traps the king between two attackers, even on the edge
  const k = empty(); k[at(4, 1)] = KING; k[at(4, 0)] = ATT; k[at(6, 2)] = ATT;
  const kc = F.makeMove(k, N, at(6, 2), at(4, 2));
  assert.deepEqual([...kc], [at(4, 1)]); assert.equal(kc.king, at(4, 1)); assert.equal(k[at(4, 1)], 0); assert.equal(F.kingTaken(k, N), true);
  const ed = empty(); ed[at(0, 4)] = KING; ed[at(0, 3)] = ATT; ed[at(2, 5)] = ATT;
  assert.deepEqual([...F.makeMove(ed, N, at(2, 5), at(0, 5))], [at(0, 4)], "along the edge");
  assert.equal(F.status(st(ed, DEF)).winner, ATT);
  // beside the throne two are not enough, and a corner / the throne never helps take the king
  const nt = empty(); nt[at(4, 3)] = KING; nt[at(3, 3)] = ATT; nt[at(7, 2)] = ATT;
  assert.deepEqual(F.makeMove(nt, N, at(7, 2), at(5, 2)), []);
  const nt2 = empty(); nt2[at(3, 4)] = KING; nt2[at(1, 3)] = ATT; nt2[at(2, 8)] = ATT;
  assert.deepEqual(F.makeMove(nt2, N, at(2, 8), at(2, 4)), [], "throne + attacker is not a pair");
  const cr = empty(); cr[at(0, 1)] = KING; cr[at(3, 2)] = ATT;
  assert.deepEqual(F.makeMove(cr, N, at(3, 2), at(0, 2)), [], "corner + attacker is not a pair");
  // a defender may step between two attackers safely
  const sf = empty(); sf[at(2, 2)] = KING; sf[at(1, 1)] = ATT; sf[at(1, 3)] = ATT;
  F.makeMove(sf, N, at(2, 2), at(1, 2)); assert.equal(F.kingTaken(sf, N), false);
  // the search undoes a king capture correctly
  const sb = F.newGame(9); const before = sb.board.join(""); F.bestMove(sb.board, 9, ATT, 1, mulberry32(3), { ms: 300 }); assert.equal(sb.board.join(""), before);
});

test("status: escape, capture, no-move loss, draw counter", () => {
  const b = empty(); b[at(0, 0)] = KING; b[at(5, 5)] = ATT;
  assert.deepEqual(F.status(st(b, ATT)).winner, DEF);
  const c = empty(); c[at(2, 2)] = KING; c[at(1, 2)] = ATT; c[at(3, 2)] = ATT; c[at(2, 1)] = ATT; c[at(2, 3)] = ATT;
  assert.equal(F.status(st(c, DEF)).winner, ATT);
  // attackers boxed in completely: they lose
  const d = empty(); d[at(0, 1)] = ATT; d[at(0, 2)] = DEF; d[at(1, 1)] = DEF; d[at(6, 6)] = KING;
  const s = F.status(st(d, ATT));
  assert.equal(s.over, true); assert.equal(s.winner, DEF);
  const q = F.newGame(9); q.quiet = F.DRAW_PLIES;
  assert.equal(F.status(q).winner, 0); assert.equal(F.status(q).over, true);
  // play() resets / counts the quiet counter
  const g = F.newGame(9);
  const m = F.legalMoves(g)[0];
  assert.equal(F.play(g, m).state.quiet, 1);
});

test("replay rebuilds games and rejects illegal saves", () => {
  let s = F.newGame(7); const rng = mulberry32(3); const moves = [];
  for (let i = 0; i < 12 && !F.status(s).over; i++) { const ms = F.legalMoves(s); const m = ms[rng.int(ms.length)]; moves.push(m); s = F.play(s, m).state; }
  const r = F.replay(7, moves);
  assert.deepEqual(r.state.board, s.board);
  assert.throws(() => F.replay(7, [[0, 1]]));
  assert.throws(() => F.replay(9, [[F.throneOf(9), 0]]));
});

test("AI takes an immediate escape and blocks one", () => {
  const b = empty(); b[at(4, 8 - 0)] = 0; b[at(2, 0)] = KING; b[at(6, 6)] = ATT; b[at(5, 5)] = DEF;
  // defenders: king (2,0) slides to (0,0)
  const m = F.bestMove(b, N, DEF, 1, mulberry32(1));
  assert.deepEqual(m, [at(2, 0), at(0, 0)]);
  // attackers to move: the king threatens (0,0) along column 0; attacker must block / capture
  const c = empty(); c[at(3, 0)] = KING; c[at(1, 3)] = ATT; c[at(7, 7)] = ATT; c[at(7, 5)] = ATT;
  // king also threatens (8,0)? block both impossible: place an attacker below already
  c[at(5, 0)] = ATT;
  for (const lv of [1, 2]) {
    const a = F.bestMove(c, N, ATT, lv, mulberry32(7), { ms: 1500 });
    const t = c.slice(); F.makeMove(t, N, a[0], a[1]);
    const k = F.movesFor(t, N, DEF).some(([f, to]) => t[f] === KING && F.isCorner(N, to));
    assert.equal(k, false, "level " + lv + " left the corner open: " + a);
  }
});

test("AI captures the king when it can", () => {
  const b = empty(); b[at(2, 2)] = KING; b[at(1, 2)] = ATT; b[at(3, 2)] = ATT; b[at(2, 1)] = ATT; b[at(5, 3)] = ATT; b[at(7, 7)] = DEF;
  const m = F.bestMove(b, N, ATT, 0, mulberry32(2));
  assert.deepEqual(m, [at(5, 3), at(2, 3)]);
});

test("workerApi returns a legal move quickly on both boards", () => {
  for (const n of [7, 9]) for (const side of [ATT, DEF]) {
    const s = F.newGame(n); s.turn = side;
    const t0 = Date.now();
    const m = F.workerApi.bestMove(s.board, n, side, 0, 1, 12345);
    assert.ok(Date.now() - t0 < 3000);
    assert.ok(F.isLegal(s, m), JSON.stringify(m));
  }
});
