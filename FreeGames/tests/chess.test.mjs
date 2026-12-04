import test from "node:test";
import assert from "node:assert/strict";
import { parseFEN, toFEN, perft, legalMoves, status, san, make, START, search, positionKey, sqIndex } from "../logic/chess.js";

const KIWI = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";

test("FEN round trip", () => { assert.equal(toFEN(parseFEN(START)), START); assert.equal(toFEN(parseFEN(KIWI)), KIWI); });
test("perft start position 1-3", () => {
  const s = parseFEN(START);
  assert.equal(perft(s, 1), 20);
  assert.equal(perft(s, 2), 400);
  assert.equal(perft(s, 3), 8902);
  assert.equal(toFEN(s), START, "make/unmake restores the position");
});
test("perft start position 4", () => { assert.equal(perft(parseFEN(START), 4), 197281); });
test("perft kiwipete 1-2", () => {
  const s = parseFEN(KIWI);
  assert.equal(perft(s, 1), 48);
  assert.equal(perft(s, 2), 2039);
  assert.equal(perft(s, 3), 97862);
});
test("perft position 3 (en passant / pins) depth 3", () => { assert.equal(perft(parseFEN("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1"), 3), 2812); });
test("perft position 4 (promotions / castling) depth 2", () => { assert.equal(perft(parseFEN("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1"), 2), 264); });

test("checkmate: fool's mate", () => {
  const s = parseFEN("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3");
  const st = status(s);
  assert.equal(st.over, true); assert.equal(st.reason, "checkmate"); assert.equal(st.result, "0-1");
});
test("stalemate", () => {
  const st = status(parseFEN("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"));
  assert.equal(st.reason, "stalemate"); assert.equal(st.result, "1/2-1/2");
});
test("insufficient material and fifty-move rule", () => {
  assert.equal(status(parseFEN("8/8/4k3/8/8/3NK3/8/8 w - - 0 1")).reason, "insufficient material");
  assert.equal(status(parseFEN("8/8/4k3/8/8/3RK3/8/8 w - - 100 80")).reason, "fifty-move rule");
});
test("threefold repetition", () => {
  const s = parseFEN(START); const keys = [positionKey(s)];
  const play = (f, t) => { const m = legalMoves(s).find((x) => x.from === sqIndex(f) && x.to === sqIndex(t)); make(s, m); keys.push(positionKey(s)); };
  for (let i = 0; i < 2; i++) { play("g1", "f3"); play("g8", "f6"); play("f3", "g1"); play("f6", "g8"); }
  assert.equal(status(s, keys).reason, "threefold repetition");
});
test("en passant capture available and removes pawn", () => {
  const s = parseFEN("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2");
  const ep = legalMoves(s).find((m) => m.flag === "ep");
  assert.ok(ep); assert.equal(san(s, ep), "exd6");
  make(s, ep); assert.equal(s.board[sqIndex("d5")], ""); assert.equal(s.board[sqIndex("d6")], "P");
});
test("castling rules: blocked by attack on passing square, allowed otherwise", () => {
  const ok = legalMoves(parseFEN("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1")).filter((m) => m.flag);
  assert.equal(ok.length, 2);
  // black rook on f8 attacks f1: no kingside castling; queenside still fine
  const s = parseFEN("4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1");
  assert.deepEqual(legalMoves(s).filter((m) => m.flag).map((m) => m.flag), ["Q"]);
  // in check: no castling
  assert.equal(legalMoves(parseFEN("4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1")).filter((m) => m.flag).length, 0);
});
test("promotion to any piece + SAN", () => {
  const s = parseFEN("8/P6k/8/8/8/8/8/K7 w - - 0 1");
  const promos = legalMoves(s).filter((m) => m.promo);
  assert.deepEqual(promos.map((m) => m.promo).sort(), ["B", "N", "Q", "R"]);
  assert.equal(san(s, promos.find((m) => m.promo === "Q")), "a8=Q");
});
test("SAN disambiguation and mate sign", () => {
  const s = parseFEN("6k1/5ppp/8/8/8/8/8/R5RK w - - 0 1");
  const m = legalMoves(s).find((x) => x.from === sqIndex("a1") && x.to === sqIndex("a8"));
  assert.equal(san(s, m), "Ra8#");
  const n = legalMoves(s).find((x) => x.from === sqIndex("a1") && x.to === sqIndex("d1"));
  assert.equal(san(s, n), "Rad1");
});
test("AI finds mate in one", () => {
  const r = search(parseFEN("6k1/5ppp/8/8/8/8/8/R6K w - - 0 1"), { depth: 3, time: 3000 });
  assert.equal(r.move.to, sqIndex("a8"));
});
test("AI takes a free queen", () => {
  const r = search(parseFEN("4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1"), { depth: 2, time: 3000 });
  assert.equal(r.move.to, sqIndex("d5"));
});
