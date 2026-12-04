// Chess tactics puzzles, generated offline from engine self-play (seeded, varied openings) and kept only
// when the side to move has a forced mate in 1-3 or a clearly winning, unique tactic.
// Each line: FEN | last move (uci, for the highlight) | solution (uci, player and replies alternate) | theme | rating
// Themes: m1/m2/m3 = mate in N, f = fork, w = win material, p = promotion. Pure logic, no DOM.

export const THEMES = { m1: "mate in 1", m2: "mate in 2", m3: "mate in 3", f: "fork", w: "win material", p: "promotion" };
export const TEST_DEPTH = 3; // the first solution move is the engine's best at this depth

let cache = null;
export function puzzles() {
  if (cache) return cache;
  cache = DATA.trim().split("\n").map((line, id) => {
    const [fen, last, sol, th, rating] = line.split("|");
    return { id, fen, last, line: sol.split(" "), theme: THEMES[th] || th, code: th, rating: Number(rating) };
  });
  return cache;
}

// Elo-style update. r: player rating, pr: puzzle rating, score: 1 solved / 0 failed. → new rating (rounded, ≥ 100)
export function eloUpdate(r, pr, score, k = 32) {
  const e = 1 / (1 + Math.pow(10, (pr - r) / 400));
  return Math.max(100, Math.round(r + k * (score - e)));
}
export const K_FOR = (attempts) => (attempts < 10 ? 48 : attempts < 40 ? 32 : 20);

// Choose the next puzzle: unsolved, closest to the player's rating (ties broken by rng), never `avoid`.
export function pickPuzzle(rating, done = [], rng = Math.random, avoid = -1) {
  const list = puzzles(), seen = new Set(done);
  let pool = list.filter((p) => !seen.has(p.id) && p.id !== avoid);
  if (!pool.length) pool = list.filter((p) => p.id !== avoid);
  const scored = pool.map((p) => [Math.abs(p.rating - rating) + rng() * 120, p]).sort((a, b) => a[0] - b[0]);
  return scored[0][1];
}
// Puzzle of the day from a daily seed.
export const dailyPuzzle = (seed) => puzzles()[(seed >>> 0) % puzzles().length];

export const newStats = () => ({ rating: 1200, attempts: 0, solved: 0, streak: 0, bestStreak: 0, done: [], daily: null });
// Record one puzzle result. assisted: hint / solution used (no rating gain). → new stats object (pure)
export function recordPuzzle(stats, puzzle, { solved, assisted = false, day = null } = {}) {
  const s = { ...newStats(), ...stats };
  s.done = (s.done || []).slice();
  const score = solved && !assisted ? 1 : 0;
  if (!(solved && assisted)) s.rating = eloUpdate(s.rating, puzzle.rating, score, K_FOR(s.attempts));
  s.attempts++;
  if (score) { s.solved++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); } else s.streak = 0;
  if (solved && !s.done.includes(puzzle.id)) s.done.push(puzzle.id);
  if (day) s.daily = { day, id: puzzle.id, solved: !!solved };
  return s;
}

const DATA = `
1k6/8/Q7/5pP1/5P2/4PKP1/1B6/8 w - - 12 66|a8b8|b2e5|m1|640
1n2kb1r/2p1pp1p/p5p1/1N1Q4/3PN1b1/8/PP3PPP/R1B1K2R w KQ - 3 15|d7e8|b5c7|m1|640
1r1b1k1r/p1p2ppp/Q1B3q1/3bp3/8/3P3P/PPP2PP1/R1B2RK1 b - - 0 20|b5c6|g6g2|m1|640
1r2k3/2R1B3/8/5R1r/p2KP3/8/6PP/8 w - - 0 56|h8h5|f5f8|m1|640
1r4kr/Qp3pqp/3p4/1p1P1P1p/2P5/P4P2/1P3K2/R5R1 w - - 2 24|f8g7|a7b8|m1|640
1rb3kr/ppp2pp1/2n1p2p/2QpP1q1/2nP4/1PN5/P1P1NPP1/2RK1B1R b - - 0 18|b2b3|g5d2|m1|640
2k5/1b6/3R4/1NpP1r2/P1P2PP1/P7/4R3/6K1 w - - 2 69|d8c8|e2e8|m1|640
2r1qb1r/3knp1p/p2p2pn/1p6/1QPpP3/P2B2BP/1P3PP1/3RR1K1 w - b6 0 28|b7b5|b4d6|m1|640
2r5/p3kpp1/2p1b3/pP3r1p/3PpP1P/P3P1q1/1QN3P1/5KRR b - - 0 56|b4b5|e6c4|m1|640
2rk1b1r/p3pppp/p1np4/2P5/Q3bBn1/N1P2N2/PP2qPPP/3R2KR b - - 0 16|d4c5|e2f2|m1|640
3k1b2/5P2/p6p/r2p3P/1r6/5n2/Q7/K7 b - - 2 56|c2a2|f8g7|m1|640
3K4/5p2/b2k1Pp1/8/3B4/8/p7/1r6 b - - 15 64|c8d8|b1b8|m1|640
3q1br1/p2Bk2p/4Ppp1/7n/1r1p2P1/QPp1Bb2/P4P1P/R3K2R w KQ - 3 21|b8b4|a3b4|m1|640
5k1r/1bp1qpp1/r4b1p/2Q5/4p3/P3B2P/1PP2PP1/3RK1R1 w - - 2 31|d6e7|d1d8|m1|640
5k1r/p1p2pp1/7p/3p3P/3P4/6P1/7R/1rq3BK b - - 0 50|g2g3|c1g1|m1|640
8/5p1p/8/3k2PK/1p2pr2/2r5/6b1/8 b - - 7 68|h4h5|c3h3|m1|640
1k6/3B4/3P4/8/p2q1Q2/PnK5/5P2/8 w - - 0 47|f6d4|f4d4 b3d4 c3d4|w|1010
8/1p1P4/3r2np/p1k3p1/6P1/P1P1NP1P/2P5/3R1K2 w - - 1 56|a6d6|d1d6 c5d6 d7d8q|p|1060
8/1p6/8/8/NP4p1/P1p3k1/6P1/5K2 b - - 0 50|b6a4|c3c2 f1e2 c2c1q|p|1060
1r4k1/2RP1R2/5r2/pp6/7p/P2P4/5P1P/7K w - - 0 44|c6f6|f7f6 b8d8 c7c8 g8g7 c8d8|w|1130
1r4r1/1p1b4/1Rp1k1p1/p1Pp1pB1/5P2/5K2/P1P3PP/3R4 w - - 2 32|f8g8|d1e1 e6f7 e1e7 f7f8 e7d7|w|1130
1r5r/3kqppp/Q1npp3/p2p4/p2P2PP/1RP2N2/2P1PPB1/5KR1 w - - 1 21|a7c6|b3b7 b8b7 a6b7 d7e8 b7c6|w|1130
3R4/2p5/2k1b3/2b1p3/pn2P1PB/2qP4/3RK3/8 b - - 10 49|f1e2|e6g4 e2f1 c3d2 d8d6 c7d6|w|1130
4Qbk1/4Rp2/1q1p1p2/2p2P2/2P5/8/3r2K1/3R4 w - - 0 74|a2d2|d1d2 b6c6 e8c6 f8e7 c6e8|w|1130
4qk1r/4p1Rp/5r2/1p3Q2/pP1B2P1/P3b3/2P3P1/3R1K2 w - - 6 46|e6f6|d4f6 e7e6 f5e5 e3f4 e5c5|w|1130
5q2/rp4k1/p4b1p/2B3p1/6b1/1B3P1N/P1R3PP/5RK1 w - - 0 30|d8f8|c5f8 g7f8 f3g4 f8e7 c2e2|w|1130
6kr/1Q3pp1/p2qb2p/R1n1p2P/3p4/3B2P1/1PP1NP2/3R2K1 w - - 1 36|e4c5|b7a8 d6f8 a8f8 g8f8 a5c5|w|1130
7R/8/3k4/p2b4/7r/8/p7/4R1K1 b - - 0 64|h7h8|h4h8 g1f2 h8h1 e1h1 d5h1|w|1130
8/4R3/rp4k1/4b1B1/p1R3P1/P7/2P4r/5K2 w - - 19 61|g7g6|e7e5 g6f7 c4c7 f7g6 c7c6|w|1130
r1b2bnr/1p1pkppp/p1nN4/q1B1p3/4P3/8/PPP2PPP/RN1QKB1R w KQ - 6 9|c7a5|b2b4 c6b4 d6b7 a5c5 b7c5|w|1130
r1k3r1/1ppb2b1/p3qp1p/3n1p2/3P4/P3PB1P/1PPN1PQ1/R5KR w - - 0 21|e7d5|f3d5 g7f8 g2g8 e6g8 d5g8|w|1130
r1k3r1/pR2bQ1p/3p4/2pP4/4P3/2N5/P2q1PPP/5K1R w - - 1 24|d7c8|b7e7 d2c1 f1e2 c1c2 e2f1|w|1130
r1r3k1/1b2q2p/p7/P1P3p1/1p1Qp3/1P2P2P/3NB1P1/6K1 w - - 1 34|b8c8|e2c4 e7f7 c4f7 g8f7 d4d7|w|1130
r2bk3/1pq2r2/2ppp3/p6Q/1PB1P3/6P1/1PPP3P/1RB2R1K w - - 2 35|f8f7|c4e6 c7e7 f1f7 e7e6 f7g7|w|1130
r3k3/p1q2r2/2p1pbQ1/P1P1p1p1/1P4Pp/2B2R1P/2P5/5RK1 w - - 10 35|g7f6|f3f6 a8d8 f6f7 c7e7 f7e7|w|1130
R7/2bk2r1/3P4/1pr5/p1p3Pp/PpP4P/1P3PK1/3R4 w - - 9 58|a5c7|d6c7 d7c7 a8a7 c7c6 a7g7|w|1130
1b2r3/pb1n1pk1/1p2p3/1N2P1pR/1P1B4/1P5P/3K1P2/4N3 b - - 1 42|h4h5|g7g6 h5g5 g6g5|w|1170
1Q5r/2P2pk1/5p1p/4p2P/4P1q1/8/1P2N3/3KR3 w - - 0 54|f3g4|e1g1 g4g1 e2g1|w|1170
1Qbk4/1p2b1R1/1qpnp2r/p6p/2BP3P/1PN1P3/P2BK1P1/7R w - - 1 32|h8h6|c3a4 h6g6 g7g6|w|1170
4k3/1p6/3PP3/4rp2/1B3pp1/PR4bP/6P1/3R2K1 w - - 1 51|b5e5|d6d7 e8d8 e6e7 d8c7 d7d8q|p|1180
5k2/6R1/4PP1p/P1p5/4K3/2r5/2N5/8 w - - 3 66|g8f8|e6e7 f8e8 g7g8 e8d7 e7e8q|p|1180
8/2R5/8/2k1K3/8/8/1p6/q7 b - - 1 68|g7c7|c5b6 c7c4 b2b1q c4d4 b1g6|p|1180
8/3k4/1Bpp2P1/8/PpP1p2b/7P/5P1K/8 w - - 1 36|g5h4|g6g7 h4f2 b6f2 d7e7 g7g8q|p|1180
1k5q/rp3Q1p/p2p2nb/3Np3/3nP3/6BP/PPP2PPR/1K1R4 w - - 5 28|d8h8|f7c7 b8a8 d5b6|m2|1210
1q5k/7r/3p4/p4PQp/2P1P1p1/P7/1P3BP1/1R4K1 w - - 0 41|c7d6|f2d4 h7g7 g5g7|m2|1210
1Q6/2p1kp2/r7/p3P3/2PR4/1P3P2/1P2RKP1/2q5 w - - 3 40|a7a6|b8d8 e7e6 d8d7|m2|1210
1Q6/5pkp/1pp3p1/p7/2Bb2P1/5q1P/P4P2/6K1 b - - 5 34|b5c4|f3f2 g1h1 f2g1|m2|1210
1Q6/rp1b1rp1/1p2k1pp/8/2P5/P3b2P/5PP1/4R1K1 w - - 4 44|c5e3|e1e3 e6f6 b8e5|m2|1210
1r1k1b1N/1Q2pBpp/p2q4/8/8/P6P/1PPB1PP1/R4RK1 w - - 3 24|e8d8|d2a5 d6c7 b7c7|m2|1210
1r1r3k/pp5p/2nbb1pP/2p1p1Q1/P1P1P3/2qP4/3N1N2/4RK1R w - - 3 46|d7d8|g5f6 h8g8 f6g7|m2|1210
7k/2p2p1p/pp6/8/2Pq4/6p1/PP2BP1P/1R2K3 b - - 2 33|f1e2|g3g2 e2f1 g2g1q|p|1220
1rk5/1p3Qp1/pbp5/4p3/3p2PP/1P2q3/3N4/3RRK2 b - - 1 43|e2f1|e3h3 f1g1 d4d3 f7f2 h3g3|f|1230
2b1k2r/2p2p2/p1p4p/4P1p1/1r1pP3/6PP/P1Q1N3/R6K w - - 0 26|b7b4|c2c6 c8d7 c6a8 e8e7 a8h8|f|1230
2k2b1r/2n2pp1/p1p5/8/5rqp/2BB3Q/PPP2PPP/R2RK3 w - - 8 25|a4f4|h3g4 f4g4 d3f5 c7e6 f5g4|f|1230
3r1b2/4kpr1/1p4p1/pR5p/Q5nP/PP1Bq3/2PN4/3K4 b - - 6 40|e2d1|g4f2 d1c1 e3e1 c1b2 f2d1|f|1230
4k3/p2Rr3/r1p4p/P1R1N1p1/3B1qP1/2P2P1P/6K1/8 w - - 13 62|e6e7|d7e7 e8e7 e5g6 e7d6 g6f4|f|1230
5b1r/3b1kpp/3p1p2/q1p5/P2n4/R6P/1P2PPP1/3K1BNR b - - 8 22|d2d1|d7a4 b2b3 a4b3 a3b3 a5a1|f|1230
5k2/1b3pp1/1ppb1q1r/1Pn1p2p/4P3/B2B1NPP/3N1P2/2Q1K2R b - - 0 29|f1d3|c5d3 e1d1 d3c1 a3d6 f6d6|f|1230
5r2/1r2kpp1/3p4/8/Q7/P1Pp2bP/3K4/1q4RR b - - 3 43|d1d2|b7b2 d2e3 g3f2 e3f3 f2g1|f|1230
6k1/2p2r2/4R1n1/p1p5/2P5/5PpP/1P1K4/q4R1Q b - - 5 54|e1d2|a1b2 d2e3 b2c3 e3e2 g6f4|f|1230
8/5p1p/2bk4/4p1P1/1p4R1/2rB3r/3K4/4R3 b - - 5 52|e3d2|h3d3 d2e2 c6f3 e2f1 f3g4|f|1230
8/kpb5/8/1P4r1/p2R3p/5q2/8/1K2Q3 w - - 0 67|a3f3|d4a4 a7b6 e1a5 b6c5 a5c7|f|1230
1rbk2n1/2q3pr/1B2p2p/3pPp2/n2P1b2/P2B1N1P/1Q1N1PP1/RK3R2 b - - 0 22|a5b6|b8b6 b2b3 b6b3 d2b3 c7c3|w|1290
2r2b2/1pp1kppr/p2p3p/3Ppq2/PP6/2PPBB1b/4QP1P/R3R1K1 w - - 2 17|d7f5|f3e4 f5g4 e2g4 h3g4 e4h7|w|1290
2r5/2p3k1/3b4/p1q2pp1/P2p2n1/1K6/1PB1QP1r/R4R2 b - - 5 61|e1f1|c5d5 e2c4 c8b8 b3a2 d5c4|w|1290
2rb1k1r/pQp2ppp/2nqb3/3Np3/2B5/3P3P/PPP2PP1/R1B2RK1 b - - 4 17|d1f1|c8b8 b7a6 e6d5 c4d5 d6d5|w|1290
2rk3r/pp3ppp/1q1pb3/1p2b3/1P1NPPn1/P2Q4/1BPP2P1/R4R1K b - - 2 20|c3d3|e6c4 d3f3 e5d4 b2d4 b6d4|w|1290
3k3r/6p1/3bP3/p2p2pp/PqnQ1P2/3B2P1/1P2K3/1R4R1 b - - 4 39|d1e2|b4d2 e2f1 c4e3 d4e3 d2e3|w|1290
3r3k/4Rpp1/2r1p3/3pn2p/3R3P/3B1P2/P4PP1/1K6 b - - 11 39|a1b1|d8b8 e7b7 b8b7 d4b4 b7b4|w|1290
3r4/3nbkp1/7p/Qp2q2P/1p4K1/3B4/P1P2PR1/7R b - - 20 33|g3g4|e5g5 g4f3 d7e5 f3e2 g5g2|w|1290
4r3/1pp5/p7/2P2npp/PP1k4/5K1P/2R2P2/1R6 w - - 12 51|c4d4|b1d1 d4e5 c2e2 e5f6 e2e8|w|1290
7k/pp3p1p/5rp1/4pb2/2Q4P/P1p1qP2/3rB1P1/3R1K1R b - - 0 30|a2a3|d2d1 e2d1 f5d3 c4d3 e3d3|w|1290
7k/r1p1r1p1/1p2p3/p6p/q4P2/3N3P/6PR/4K1Q1 b - - 3 38|d1e1|a4a1 e1f2 a1d4 f2f1 d4d3|w|1290
7r/5pk1/6pp/p7/P2R4/7Q/4q1P1/7K b - - 0 45|d3d4|e2e1 h1h2 e1e5 g2g3 e5d4|w|1290
7r/pp3pp1/2k5/4R3/P7/1P3P2/7r/3R1K2 b - - 4 48|g2f1|h2h1 f1e2 h8h2 e2e3 h1d1|w|1290
8/6p1/p1p2k2/P2n4/1P1P3p/8/2PB1r2/1R1K4 b - - 7 54|c1d1|f2f1 d2e1 d5c3 d1d2 c3b1|w|1290
r1q3kr/2p5/p4p1p/2N5/2P1Pbp1/2BQ4/PP3PP1/1R1R3K w - - 1 30|e6c8|d3d5 g8g7 c5e6 c8e6 d5e6|w|1290
r3r1k1/2pbq1p1/pbn1pp2/3pN2p/P2P4/2PBP3/K1QB1PPP/1R2R3 w - - 0 24|f7f6|d3h7 g8h8 e5g6 h8h7 g6e7|w|1290
r5kr/ppp2p2/3p1nP1/2nPqNQ1/2P2R2/P6P/1P3P2/3K1BR1 w - - 7 30|g7g8|g6f7 g8f7 g5g7 f7e8 g7h8|w|1290
rnbk1b1r/ppp2ppp/3p1n2/6N1/B3q3/5pQ1/PPPP2PP/RNB2K1R b - - 1 10|h3g5|e4e2 f1g1 e2d1 g1f2 f6g4|w|1290
4k3/8/1P1P2p1/5r2/1pKB4/8/1PP2P1P/8 w - - 3 39|b5f5|b6b7 e8d7 b7b8q f5h5 b8c7|p|1340
1B4kr/1p3ppp/pq4b1/3Q4/2P5/5P2/P2R2P1/5Kb1 w - - 1 38|d8b6|d5d8 b6d8 d2d8|m2|1370
1B4kr/1p3ppp/pq6/8/2P5/3Q1P2/P5P1/3R1Kb1 w - - 1 41|b1b6|d3d8 b6d8 d1d8|m2|1370
1k4nr/2p2p1p/1pq2b2/4n3/8/1Qp1PpR1/PP1r3P/RK3B2 b - - 3 27|c2b1|c3c2 b1c1 d2d1|m2|1370
1k4q1/p7/2p1p3/1p6/5r2/2r4P/2NR1P1K/7R b - - 25 64|g1h2|f4f2 d2f2 g8g3|m2|1370
1k6/1pp2pp1/7p/p6P/P4q2/1P1P4/R1P1K3/2Q3r1 b - - 7 46|d2e2|g1g2 e2d1 f4f1|m2|1370
1k6/2p5/2Q1R3/8/4p3/4P1P1/2P2P1K/1q6 w - - 3 56|b7b8|e6e8 b8a7 e8a8|m2|1370
1r1n2k1/1p1b3p/p3r1p1/3p4/P4P1P/6K1/3q2P1/1R4R1 b - h3 0 29|h2h4|e6e3 g3h2 e3h3|m2|1370
1r1n2k1/pp5p/4r1p1/1b1p4/5P2/2q5/P4KPP/1RB3R1 b - - 1 25|a1b1|e6e2 f2f1 c3e1|m2|1370
1r1qkb1r/pp4pp/2p2pb1/4N3/P1BP4/1QP5/5PPP/R3K2R w KQk - 0 15|f7f6|c4f7 g6f7 b3f7|m2|1370
1r1r4/1pp1Bk2/8/3p1NR1/p1p2PPP/P4K2/1P6/4R3 w - - 5 45|e6f7|g5g7 f7e8 e7d6|m2|1370
1r3k2/5ppp/3b4/1Qp5/2P5/4R2P/1P2KPq1/3R4 w - - 3 48|a8b8|b5b8 d6b8 d1d8|m2|1370
1R1b2r1/3k1p2/1B2p2p/P3R1pP/6q1/5N2/2P3P1/2K5 w - - 5 41|e8d7|e5d5 e6d5 f3e5 d7e6 e5g4|f|1390
1rb5/pp2Q2p/3N1rk1/1Pq5/P4p2/7P/2P1K1P1/3R1B1R w - - 5 31|f8f6|e7f6 g6f6 d6e4 f6e5 e4c5|f|1390
2b3kr/r1P2p2/2q2p1p/p1bNp2P/2B1P3/PQR2PP1/1P1K4/3R4 w - - 13 42|d7c8|d5e7 c5e7 c4f7 g8g7 c3c6|f|1390
4k1r1/1b1p1ppp/1p1b1q2/p1r4P/Q2N4/P4Pn1/1P2B1P1/R5KR b - - 1 23|f1a1|f6d4 a4d4 g3e2 g1f2 e2d4|f|1390
4r2k/2pp1p1p/pp3q2/8/2P2pQ1/6P1/PP3P1P/1R1KbB2 b - - 0 29|g2g3|f6d4 d1c2 d4f2 f1e2 e8e2|f|1390
5rk1/1bR3b1/1P1qp1pp/Q2pp1B1/7P/5B2/1P3PP1/4K2R w K - 4 30|f7g8|g5e7 d6c7 b6c7 f8e8 a5b5|f|1390
6kr/r1P2p2/2q2p1p/p1bNp2P/2B1P3/PQ3PPb/1P1K4/R1R5 w - - 9 40|e6c6|d5e7 c5e7 c4f7 g8g7 c1c6|f|1390
7R/4kp2/4p3/P5p1/8/8/2P1q1P1/2K5 b - - 1 49|h6h8|e2e1 c1b2 e1e5 b2b3 e5h8|f|1390
8/1p3pp1/2k5/6b1/P1KB4/8/3r1P2/R7 b - - 4 49|d3c4|d2d4 c4d4 g5f6 d4e4 f6a1|f|1390
8/1p6/2k5/6Q1/3R3p/5q2/8/1K6 b - - 0 73|a5g5|f3b3 b1c1 b3c3 c1d1 c3d4|f|1390
8/1pr1k3/4b3/1N1nP3/8/1P1p3p/5Q2/K7 b - - 0 70|d2f2|c7c1 a1b2 c1c2 f2c2 d3c2|f|1390
8/2p2q2/7k/5B2/5K2/R7/8/8 w - - 11 70|h5h6|a3h3 h6g7 h3h7 g7g8 h7f7|f|1390
8/2p5/2k1b3/p3r2p/8/3K4/8/1R6 b - - 5 73|a1b1|e6f5 d3d4 e5d5 d4e3 f5b1|f|1390
8/2pR4/6p1/2K2p1p/5k1P/8/3N1P1r/8 w - f6 0 68|f7f5|d7d4 f4e5 d2f3 e5e6 f3h2|f|1390
Q1b3kr/2P2p2/4qp1p/3Np2P/2B1P1P1/2p2P2/1P6/3KR3 w - - 0 48|b4c3|d5e7 e6e7 a8c8 g8g7 c8h8|f|1390
r1b1k3/1p4p1/p3p3/2p4r/2Pqpb2/PP3p2/R5PP/Q3KB1R b q - 0 19|b2b3|f3f2 a2f2 d4a1 e1e2 a1b2|w|1450
1r3k1r/p1p2pp1/2q4p/3p3P/3P4/4B3/6PR/1Q5K b - - 0 48|f5b1|b8b1 e3g1 c6c1 h2h3 c1g1|m3|1730
1rb1k3/1ppp1p1p/p7/3NP3/8/3P1P1K/PPP2bQ1/1RB3q1 b - - 4 30|g3h3|d7d6 e5e6 c8e6 g2g4 g1g3|m3|1730
1rBq3k/1P6/r1p5/2P5/p1PP2RP/2Q3P1/8/2K5 w - - 5 54|c7d8|d4d5 d8f6 c3f6 h8h7 c8f5|m3|1730
2k5/Q5p1/2pp1b2/1r5p/7P/1P4P1/8/4R1K1 w - - 5 62|d7c8|e1e8 f6d8 a7e7 b5b3 e8d8|m3|1730
2r1k2r/R7/3Bp3/1p2Pp1p/3P2p1/1P1B1N1P/1b2R2K/8 w - - 4 39|d8c8|d3b5 c8c6 b5c6 e8d8 a7a8|m3|1730
2rk1b1r/pQ3ppp/4p3/3Pp2q/3N2b1/2N3P1/PPP4P/R1B1K2R w KQ - 1 16|a8c8|d4c6 c8c6 d5c6 f8c5 b7d7|m3|1730
3k4/3r3p/R2P4/1p1Q4/4P3/P2B1q2/1P6/6K1 b - - 3 57|h1g1|d7g7 d5g5 g7g5 g1h2 f3h5|m3|1730
3k4/r7/p1R1K3/6p1/p6p/P6P/3b2P1/3R4 w - - 5 59|e3d2|d1d2 a7d7 d2d7 d8e8 c6c8|m3|1730
3r2r1/3Q4/1k4n1/pB3NP1/7p/P7/2P2K2/8 w - - 3 40|a8d8|d7c6 b6a7 c6c7 a7a8 b5c6|m3|1730
1r1qkbr1/p2n3p/4Ppp1/1B5n/Q2p2P1/1Pp1Bb2/P4P1P/R3K2R w KQ - 0 19|b7f3|b5d7 e8e7 a4a3 b8b4 a3b4|m3|1890
1rb3kr/1pp2pbp/5np1/p1q1p1N1/P1B1P3/2NQ1P2/1PP3PP/3RKR2 w - - 1 17|f8g8|c4f7 g8f8 d3d8 f6e8 d8e8|m3|1890
2kr1q2/p4pr1/5Q2/2pp4/4p3/n1P5/2P2PPP/2R2RK1 w - - 0 31|c4a3|f6c6 c8b8 c1b1 a3b1 f1b1|m3|2050
`;
