import test from "node:test";
import assert from "node:assert/strict";
import { parseFEN, toFEN, START, legalMoves, make, status, san, search, uci, fromUci, analyse, mulberryLite, sqIndex, newClock, tickClock, pressClock, flagResult, canMate, TIME_CONTROLS, mateIn } from "../logic/chess.js";
import { parseSAN, toPGN, parsePGN, playSANs, validFEN, cleanSAN } from "../logic/chess-pgn.js";
import { OPENINGS, openingOf, openingForMoves, openingIndex } from "../logic/chess-openings.js";
import { puzzles, TEST_DEPTH, THEMES, eloUpdate, recordPuzzle, pickPuzzle, dailyPuzzle, newStats } from "../logic/chess-puzzles.js";

const at = (fen, tok) => { const s = parseFEN(fen); const m = parseSAN(s, tok); return m ? uci(m) : null; };

/* -------------------------------------------------------------- PGN round trip */
function engineGame(seed, maxPly) {
  const rng = mulberryLite(seed), s = parseFEN(START), moves = [];
  for (let i = 0; i < maxPly; i++) {
    if (status(s).over) break;
    const r = search(s, { depth: 1 + (seed % 2), time: 200, random: 0.8, rng });
    const m = legalMoves(s).find((x) => x.from === r.move.from && x.to === r.move.to && x.promo === r.move.promo);
    moves.push(m); make(s, m);
  }
  return { moves, fen: toFEN(s) };
}
test("PGN export → import round trip on engine games", () => {
  for (const seed of [3, 11, 42, 77, 1234]) {
    const g = engineGame(seed, 90);
    const pgn = toPGN({ moves: g.moves, headers: { White: "Engine A", Black: 'Engine "B"', Opening: "Test" }, result: "*" });
    assert.match(pgn, /^\[Event "/);
    assert.match(pgn, /\[Result "\*"\]/);
    const r = parsePGN(pgn);
    assert.equal(r.error, undefined, `seed ${seed}: ${r.error}`);
    assert.equal(r.moves.length, g.moves.length);
    assert.deepEqual(r.moves.map(uci), g.moves.map(uci));
    assert.equal(r.headers.Black, 'Engine "B"');
    assert.equal(r.headers.Opening, "Test");
    const s = parseFEN(START); for (const m of r.moves) make(s, m);
    assert.equal(toFEN(s), g.fen);
    // single-line paste (newlines removed, as a text field does) still parses
    assert.equal(parsePGN(pgn.replace(/\n/g, " ")).moves.length, g.moves.length);
  }
});
test("PGN from a FEN with Black to move uses 1... and SetUp tags", () => {
  const fen = "4k3/8/8/8/8/8/4P3/4K3 b - - 0 7";
  const s = parseFEN(fen); const m1 = parseSAN(s, "Kd7"); make(s, m1); const m2 = parseSAN(s, "e4");
  const pgn = toPGN({ moves: [m1, m2], fen, result: "*" });
  assert.match(pgn, /\[FEN "4k3\/8\/8\/8\/8\/8\/4P3\/4K3 b - - 0 7"\]/);
  assert.match(pgn, /7\.\.\. Kd7 8\. e4 \*/);
  const r = parsePGN(pgn);
  assert.equal(r.fen, fen); assert.deepEqual(r.sans, ["Kd7", "e4"]);
});

/* ------------------------------------------------------------- SAN edge cases */
test("SAN: disambiguation by file, rank and square", () => {
  const knights = "4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1";
  assert.equal(at(knights, "Nbd2"), "b1d2");
  assert.equal(at(knights, "Nfd2"), "f1d2");
  assert.equal(at(knights, "Nd2"), null, "ambiguous without disambiguation");
  const rooks = "4k3/8/8/R7/8/8/8/R3K3 w - - 0 1";
  assert.equal(at(rooks, "R1a3"), "a1a3");
  assert.equal(at(rooks, "R5a3"), "a5a3");
  const queens = "8/k7/8/8/4Q2Q/8/8/1K5Q w - - 0 1";
  assert.equal(at(queens, "Qh4e1"), "h4e1");
  const s = parseFEN(queens), m = fromUci(s, "h4e1");
  assert.equal(san(s, m), "Qh4e1");
  assert.equal(at(queens, "Qee1"), "e4e1");
  assert.equal(at(queens, "Q1e1"), "h1e1");
});
test("SAN: promotions in every spelling, with capture and check", () => {
  const f = "3r3k/4P3/8/8/8/8/8/K7 w - - 0 1";
  assert.equal(at(f, "e8=Q"), "e7e8q");
  assert.equal(at(f, "e8Q"), "e7e8q");
  assert.equal(at(f, "e8=q"), "e7e8q");
  assert.equal(at(f, "e8=N"), "e7e8n");
  assert.equal(at(f, "exd8=R+"), "e7d8r");
  assert.equal(at(f, "exd8=Q#"), "e7d8q");
  assert.equal(at(f, "e8"), "e7e8q", "missing piece defaults to a queen");
  const s = parseFEN(f); assert.equal(san(s, fromUci(s, "e7d8q")), "exd8=Q+");
});
test("SAN: castling on both sides for both colours, letter O and digit 0", () => {
  const w = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", b = "r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1";
  assert.equal(at(w, "O-O"), "e1g1"); assert.equal(at(w, "O-O-O"), "e1c1");
  assert.equal(at(w, "0-0"), "e1g1"); assert.equal(at(w, "0-0-0+"), "e1c1");
  assert.equal(at(b, "O-O"), "e8g8"); assert.equal(at(b, "O-O-O"), "e8c8");
  assert.equal(at("r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1", "O-O"), null, "no rights → illegal");
});
test("SAN: en passant, annotations, pawn captures vs pushes", () => {
  const f = "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2";
  assert.equal(at(f, "exd6"), "e5d6");
  assert.equal(at(f, "exd6 e.p."), "e5d6");
  assert.equal(at(f, "exd6e.p."), "e5d6");
  assert.equal(at(f, "e6"), "e5e6");
  assert.equal(at(f, "dxe6"), null);
  assert.equal(at(START, "Nf3!?"), "g1f3");
  assert.equal(at(START, "e4!!"), "e2e4");
  assert.equal(at(START, "e5"), null);
  assert.equal(at(START, "Ke2"), null);
  assert.equal(cleanSAN("Qxf7#"), "Qxf7");
});
test("PGN import skips comments, nested variations, NAGs and results", () => {
  const pgn = `[Event "Club night"]
[White "A"]
[Black "B"]
[Result "1-0"]

1. e4 {best by test} e5 2. Nf3 $1 Nc6 (2... d6 3. d4 (3. Bc4 Be7) exd4) 3. Bb5 a6 ; Morphy
4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 1-0`;
  const r = parsePGN(pgn);
  assert.equal(r.error, undefined);
  assert.equal(r.result, "1-0");
  assert.equal(r.headers.Event, "Club night");
  assert.equal(r.sans.join(" "), "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O");
  assert.equal(openingForMoves(r.moves), "Ruy Lopez: Closed, Main Line");
});
test("PGN import reports the first illegal move but keeps the legal part", () => {
  const r = parsePGN("1. e4 e5 2. Ke2 Nc6 3. Qxf7");
  assert.equal(r.moves.length, 4);
  assert.match(r.error, /Qxf7/);
  assert.ok(parsePGN("hello there").error);
});
test("validFEN", () => {
  assert.ok(validFEN(START));
  assert.ok(!validFEN("8/8/8/8/8/8/8/8 w - - 0 1"));
  assert.ok(!validFEN("4k2R/8/8/8/8/8/8/4K3 w - - 0 1"), "side not to move in check");
  assert.ok(validFEN("4k3/8/8/8/8/8/8/4K2r w - - 0 1"), "side to move may be in check");
  assert.ok(!validFEN("not a fen"));
});

/* ------------------------------------------------------------------- openings */
test("every opening line is legal and the book is large", () => {
  assert.ok(OPENINGS.length >= 300, `only ${OPENINGS.length}`);
  for (const [name, line] of OPENINGS) {
    const r = playSANs(line.split(" "));
    assert.equal(r.error, undefined, `${name}: ${r.error}`);
  }
  assert.ok(openingIndex().size >= 300);
});
test("opening lookup finds known lines and transpositions", () => {
  const name = (line) => openingForMoves(playSANs(line.split(" ")).moves);
  assert.equal(name("e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6"), "Sicilian Defence: Najdorf Variation");
  assert.equal(name("e4 e5 Nf3 Nc6 Bb5"), "Ruy Lopez");
  assert.equal(name("e4 e6 d4 d5 Nc3 Bb4"), "French Defence: Winawer Variation");
  assert.equal(name("d4 Nf6 c4 e6 Nc3 Bb4"), "Nimzo-Indian Defence");
  assert.equal(name("c4 e6 d4 Nf6 Nc3 Bb4"), "Nimzo-Indian Defence", "transposition");
  assert.equal(name("Nf3 d5 d4 Nf6 Bf4"), "London System: Main Line", "transposition via the knight");
  assert.equal(name("e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3"), "Caro-Kann Defence: Classical Variation", "keeps the last known name");
  assert.equal(openingOf(parseFEN(START)), null);
  assert.equal(name("a3 a6 b3 b6 h3"), "Anderssen's Opening");
});

/* -------------------------------------------------------------------- puzzles */
const P = puzzles();
test("puzzle set: size, themes and ratings", () => {
  assert.ok(P.length >= 100, `only ${P.length} puzzles`);
  const fens = new Set();
  for (const p of P) {
    assert.ok(Object.values(THEMES).includes(p.theme), p.theme);
    assert.ok(p.rating >= 400 && p.rating <= 2600);
    assert.ok(p.line.length % 2 === 1, "solution ends on the solver's move");
    fens.add(p.fen.split(" ").slice(0, 4).join(" "));
  }
  assert.equal(fens.size, P.length, "no duplicate positions");
  const counts = {}; for (const p of P) counts[p.code[0]] = (counts[p.code[0]] || 0) + 1;
  assert.ok(counts.m >= 10 && counts.f >= 5 && counts.w >= 10, JSON.stringify(counts));
});
test("every puzzle: valid FEN, legal solution, mates end in checkmate", () => {
  for (const p of P) {
    assert.ok(validFEN(p.fen), `#${p.id} bad FEN`);
    const s = parseFEN(p.fen), side = s.turn;
    if (p.last) assert.match(p.last, /^[a-h][1-8][a-h][1-8]$/);
    p.line.forEach((u, i) => {
      assert.equal(s.turn, i % 2 ? (side === "w" ? "b" : "w") : side);
      const m = fromUci(s, u);
      assert.ok(m, `#${p.id}: ${u} is not legal at step ${i}`);
      make(s, m);
    });
    if (p.code[0] === "m") {
      assert.equal(p.line.length, Number(p.code[1]) * 2 - 1, `#${p.id} length`);
      assert.equal(status(s).reason, "checkmate", `#${p.id} should end in mate`);
    } else assert.equal(status(s).reason === "checkmate", false, `#${p.id} non-mate theme ends in mate`);
  }
});
test("every puzzle: the first solution move is the engine's best at modest depth", () => {
  for (const p of P) {
    const r = analyse(parseFEN(p.fen), { depth: TEST_DEPTH, time: 1e9 });
    assert.equal(uci(r.lines[0].move), p.line[0], `#${p.id} ${p.fen}`);
    if (p.code[0] === "m") assert.ok(mateIn(r.lines[0].score) > 0 || TEST_DEPTH < 2 * Number(p.code[1]) - 1);
  }
});
test("puzzle rating, streaks and picking", () => {
  assert.ok(eloUpdate(1200, 1500, 1) > 1200 + 16, "beating a harder puzzle gains a lot");
  assert.ok(eloUpdate(1200, 900, 1) - 1200 < 8, "an easy puzzle gains little");
  assert.ok(eloUpdate(1200, 1200, 0) < 1200);
  let st = newStats();
  st = recordPuzzle(st, P[0], { solved: true });
  st = recordPuzzle(st, P[1], { solved: true });
  assert.equal(st.streak, 2); assert.equal(st.solved, 2); assert.deepEqual(st.done, [P[0].id, P[1].id]);
  const r = st.rating;
  const st2 = recordPuzzle(st, P[2], { solved: true, assisted: true });
  assert.equal(st2.rating, r, "hints give no rating"); assert.equal(st2.streak, 0);
  const st3 = recordPuzzle(st, P[2], { solved: false });
  assert.ok(st3.rating < r); assert.equal(st3.streak, 0);
  const pick = pickPuzzle(1200, P.slice(0, P.length - 1).map((p) => p.id), mulberryLite(1));
  assert.equal(pick.id, P[P.length - 1].id, "unsolved puzzles first");
  assert.notEqual(pickPuzzle(1200, [], mulberryLite(2), 5).id, 5);
  assert.equal(dailyPuzzle(12345).id, dailyPuzzle(12345).id);
});

/* --------------------------------------------------------------------- clocks */
test("clock: ticking, increments and flag fall", () => {
  const c = newClock("3+2");
  assert.deepEqual(c, { w: 180000, b: 180000, inc: 2000 });
  assert.equal(newClock("none"), null);
  assert.deepEqual(Object.keys(TIME_CONTROLS), ["none", "1+0", "3+2", "5+0", "10+5", "15+10"]);
  let r = tickClock(c, "w", 1500);
  assert.equal(r.clock.w, 178500); assert.equal(r.flagged, false); assert.equal(c.w, 180000, "pure");
  assert.equal(pressClock(r.clock, "w").w, 180500);
  r = tickClock({ w: 300, b: 5000, inc: 0 }, "w", 301);
  assert.equal(r.flagged, true); assert.equal(r.clock.w, 0);
  assert.equal(tickClock({ w: 300, b: 5000, inc: 0 }, "w", 300).flagged, true);
});
test("flag result: loss on time unless the opponent cannot mate", () => {
  const b = (fen) => parseFEN(fen).board;
  assert.deepEqual(flagResult(b(START), "w"), { result: "0-1", reason: "time forfeit" });
  assert.deepEqual(flagResult(b(START), "b"), { result: "1-0", reason: "time forfeit" });
  // White flags, Black has only a king → draw
  assert.equal(flagResult(b("4k3/8/8/8/8/8/8/R3K3 w - - 0 1"), "w").result, "1/2-1/2");
  // Black has king + knight: cannot mate → draw; king + pawn: can → loss
  assert.equal(flagResult(b("4k3/8/3n4/8/8/8/8/R3K3 w - - 0 1"), "w").result, "1/2-1/2");
  assert.equal(flagResult(b("4k3/8/3p4/8/8/8/8/R3K3 w - - 0 1"), "w").result, "0-1");
  assert.equal(canMate(b("4k3/8/8/8/8/8/8/2BBK3 w - - 0 1"), "w"), true);
  assert.equal(canMate(b("4k3/8/8/8/8/8/8/3BK3 w - - 0 1"), "w"), false);
});
