// Chess rules + AI. Pure logic, no DOM (used by the game, the worker and node tests).
// Board: 64-array in FEN order (0 = a8, 7 = h8, 56 = a1, 63 = h1). Pieces "PNBRQK" white, "pnbrqk" black, "" empty.
// State: { board, turn: "w"|"b", castle: "KQkq" subset, ep: square|-1, half, full }
// Move: { from, to, piece, captured?, promo?, flag?: "double"|"ep"|"K"|"Q" }

export const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const VALUE = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
const isW = (p) => p !== "" && p < "a"; // uppercase = white
export const colorOf = (p) => (p ? (isW(p) ? "w" : "b") : null);
export const sqName = (i) => "abcdefgh"[i & 7] + (8 - (i >> 3));
export const sqIndex = (n) => (8 - Number(n[1])) * 8 + "abcdefgh".indexOf(n[0]);

export function parseFEN(fen = START) {
  const [pos, turn = "w", castle = "-", ep = "-", half = "0", full = "1"] = fen.trim().split(/\s+/);
  const board = [];
  for (const ch of pos.replace(/\//g, "")) {
    if (/\d/.test(ch)) for (let k = 0; k < Number(ch); k++) board.push("");
    else board.push(ch);
  }
  if (board.length !== 64) throw new Error("Bad FEN");
  return { board, turn, castle: castle === "-" ? "" : castle, ep: ep === "-" ? -1 : sqIndex(ep), half: Number(half), full: Number(full) };
}
export function toFEN(s, clocks = true) {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let c = 0; c < 8; c++) {
      const p = s.board[r * 8 + c];
      if (!p) e++; else { if (e) out += e; e = 0; out += p; }
    }
    if (e) out += e;
    if (r < 7) out += "/";
  }
  out += ` ${s.turn} ${s.castle || "-"} ${s.ep >= 0 ? sqName(s.ep) : "-"}`;
  return clocks ? out + ` ${s.half} ${s.full}` : out;
}
export const cloneState = (s) => ({ ...s, board: s.board.slice() });
// Repetition key (ep only counts if a capture is actually possible would be stricter; this is the common simplification).
export const positionKey = (s) => toFEN(s, false);

const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// Is square `sq` attacked by side `by` ("w"|"b")?
export function attacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7, white = by === "w";
  // pawns
  const pr = white ? r + 1 : r - 1;
  if (pr >= 0 && pr < 8) for (const dc of [-1, 1]) {
    const cc = c + dc;
    if (cc >= 0 && cc < 8 && b[pr * 8 + cc] === (white ? "P" : "p")) return true;
  }
  const n = white ? "N" : "n", k = white ? "K" : "k";
  for (const [dr, dc] of KN) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === n) return true; }
  for (const [dr, dc] of KG) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === k) return true; }
  const bq = white ? "BQ" : "bq", rq = white ? "RQ" : "rq";
  for (const [dr, dc] of DIAG) {
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const p = b[rr * 8 + cc]; if (p) { if (p === bq[0] || p === bq[1]) return true; break; } rr += dr; cc += dc; }
  }
  for (const [dr, dc] of ORTH) {
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { const p = b[rr * 8 + cc]; if (p) { if (p === rq[0] || p === rq[1]) return true; break; } rr += dr; cc += dc; }
  }
  return false;
}
export const kingSquare = (b, color) => b.indexOf(color === "w" ? "K" : "k");
export const inCheck = (s, color = s.turn) => attacked(s.board, kingSquare(s.board, color), color === "w" ? "b" : "w");

// Pseudo-legal moves (may leave own king in check).
export function pseudoMoves(s, capturesOnly = false) {
  const b = s.board, w = s.turn === "w", out = [];
  const own = (p) => p !== "" && isW(p) === w;
  const enemy = (p) => p !== "" && isW(p) !== w;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!own(p)) continue;
    const r = i >> 3, c = i & 7, t = p.toUpperCase();
    if (t === "P") {
      const dir = w ? -1 : 1, r1 = r + dir, promoRow = w ? 0 : 7;
      const add = (to, captured, flag) => {
        if (r1 === promoRow) for (const q of "QRBN") out.push({ from: i, to, piece: p, captured, promo: w ? q : q.toLowerCase() });
        else out.push(flag ? { from: i, to, piece: p, captured, flag } : { from: i, to, piece: p, captured });
      };
      if (r1 >= 0 && r1 < 8) {
        const f = r1 * 8 + c;
        if (!b[f] && (!capturesOnly || r1 === promoRow)) {
          add(f, undefined);
          if (!capturesOnly && r === (w ? 6 : 1) && !b[f + dir * 8]) out.push({ from: i, to: f + dir * 8, piece: p, flag: "double" });
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (cc < 0 || cc > 7) continue;
          const t2 = r1 * 8 + cc;
          if (enemy(b[t2])) add(t2, b[t2]);
          else if (t2 === s.ep && !b[t2]) out.push({ from: i, to: t2, piece: p, captured: w ? "p" : "P", flag: "ep" });
        }
      }
    } else if (t === "N" || t === "K") {
      for (const [dr, dc] of t === "N" ? KN : KG) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
        const to = rr * 8 + cc, q = b[to];
        if (q === "") { if (!capturesOnly) out.push({ from: i, to, piece: p }); }
        else if (enemy(q)) out.push({ from: i, to, piece: p, captured: q });
      }
      if (t === "K" && !capturesOnly) {
        const by = w ? "b" : "w", home = w ? 60 : 4;
        if (i === home && !attacked(b, home, by)) {
          const [kc, qc, rook] = w ? ["K", "Q", "R"] : ["k", "q", "r"];
          if (s.castle.includes(kc) && !b[home + 1] && !b[home + 2] && b[home + 3] === rook && !attacked(b, home + 1, by) && !attacked(b, home + 2, by))
            out.push({ from: i, to: home + 2, piece: p, flag: "K" });
          if (s.castle.includes(qc) && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === rook && !attacked(b, home - 1, by) && !attacked(b, home - 2, by))
            out.push({ from: i, to: home - 2, piece: p, flag: "Q" });
        }
      }
    } else {
      const dirs = t === "B" ? DIAG : t === "R" ? ORTH : KG;
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const to = rr * 8 + cc, q = b[to];
          if (q === "") { if (!capturesOnly) out.push({ from: i, to, piece: p }); }
          else { if (enemy(q)) out.push({ from: i, to, piece: p, captured: q }); break; }
          rr += dr; cc += dc;
        }
      }
    }
  }
  return out;
}

const CORNER_RIGHT = { 63: "K", 56: "Q", 7: "k", 0: "q" };
// Apply a move in place; returns undo info for unmake().
export function make(s, m) {
  const b = s.board, u = { castle: s.castle, ep: s.ep, half: s.half, full: s.full };
  b[m.to] = m.promo || m.piece;
  b[m.from] = "";
  if (m.flag === "ep") b[m.to + (s.turn === "w" ? 8 : -8)] = "";
  else if (m.flag === "K") { b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = ""; }
  else if (m.flag === "Q") { b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = ""; }
  let c = s.castle;
  if (c) {
    if (m.piece === "K") c = c.replace("K", "").replace("Q", "");
    else if (m.piece === "k") c = c.replace("k", "").replace("q", "");
    if (CORNER_RIGHT[m.from]) c = c.replace(CORNER_RIGHT[m.from], "");
    if (CORNER_RIGHT[m.to]) c = c.replace(CORNER_RIGHT[m.to], "");
    s.castle = c;
  }
  s.ep = m.flag === "double" ? (m.from + m.to) >> 1 : -1;
  s.half = m.captured || m.piece === "P" || m.piece === "p" ? 0 : s.half + 1;
  if (s.turn === "b") s.full++;
  s.turn = s.turn === "w" ? "b" : "w";
  return u;
}
export function unmake(s, m, u) {
  const b = s.board;
  s.turn = s.turn === "w" ? "b" : "w";
  b[m.from] = m.piece;
  b[m.to] = m.flag === "ep" ? "" : m.captured || "";
  if (m.flag === "ep") b[m.to + (s.turn === "w" ? 8 : -8)] = m.captured;
  else if (m.flag === "K") { b[m.from + 3] = b[m.from + 1]; b[m.from + 1] = ""; }
  else if (m.flag === "Q") { b[m.from - 4] = b[m.from - 1]; b[m.from - 1] = ""; }
  s.castle = u.castle; s.ep = u.ep; s.half = u.half; s.full = u.full;
}

export function legalMoves(s) {
  const me = s.turn, them = me === "w" ? "b" : "w", out = [];
  for (const m of pseudoMoves(s)) {
    const u = make(s, m);
    if (!attacked(s.board, kingSquare(s.board, me), them)) out.push(m);
    unmake(s, m, u);
  }
  return out;
}

export function perft(s, depth) {
  if (depth === 0) return 1;
  const me = s.turn, them = me === "w" ? "b" : "w";
  let n = 0;
  for (const m of pseudoMoves(s)) {
    const u = make(s, m);
    if (!attacked(s.board, kingSquare(s.board, me), them)) n += depth === 1 ? 1 : perft(s, depth - 1);
    unmake(s, m, u);
  }
  return n;
}

export function insufficient(b) {
  const minors = [], others = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || p === "K" || p === "k") continue;
    const t = p.toUpperCase();
    if (t === "B" || t === "N") minors.push([t, i]); else others.push(p);
  }
  if (others.length) return false;
  if (minors.length <= 1) return true;
  // only bishops, all on the same square colour
  if (minors.every(([t]) => t === "B")) { const col = (i) => ((i >> 3) + (i & 7)) % 2; return minors.every(([, i]) => col(i) === col(minors[0][1])); }
  return false;
}

// Game status. keys: array of positionKey()s of every position so far (for threefold repetition).
// → { over, result: "1-0"|"0-1"|"1/2-1/2"|null, reason, check, moves }
export function status(s, keys = []) {
  const moves = legalMoves(s), check = inCheck(s);
  if (!moves.length) return check
    ? { over: true, result: s.turn === "w" ? "0-1" : "1-0", reason: "checkmate", check, moves }
    : { over: true, result: "1/2-1/2", reason: "stalemate", check, moves };
  if (s.half >= 100) return { over: true, result: "1/2-1/2", reason: "fifty-move rule", check, moves };
  if (insufficient(s.board)) return { over: true, result: "1/2-1/2", reason: "insufficient material", check, moves };
  if (keys.length) { const k = keys[keys.length - 1]; if (keys.filter((x) => x === k).length >= 3) return { over: true, result: "1/2-1/2", reason: "threefold repetition", check, moves }; }
  return { over: false, result: null, reason: "", check, moves };
}

// Standard algebraic notation for a legal move in state s (before it is played).
export function san(s, m, legal = legalMoves(s)) {
  let out;
  if (m.flag === "K") out = "O-O";
  else if (m.flag === "Q") out = "O-O-O";
  else {
    const t = m.piece.toUpperCase();
    const cap = !!m.captured;
    if (t === "P") out = (cap ? "abcdefgh"[m.from & 7] + "x" : "") + sqName(m.to) + (m.promo ? "=" + m.promo.toUpperCase() : "");
    else {
      const rivals = legal.filter((x) => x.piece === m.piece && x.to === m.to && x.from !== m.from);
      let dis = "";
      if (rivals.length) {
        const sameFile = rivals.some((x) => (x.from & 7) === (m.from & 7)), sameRank = rivals.some((x) => x.from >> 3 === m.from >> 3);
        dis = !sameFile ? "abcdefgh"[m.from & 7] : !sameRank ? String(8 - (m.from >> 3)) : sqName(m.from);
      }
      out = t + dis + (cap ? "x" : "") + sqName(m.to);
    }
  }
  const u = make(s, m);
  const reply = legalMoves(s);
  const chk = inCheck(s);
  unmake(s, m, u);
  return out + (chk ? (reply.length ? "+" : "#") : "");
}
export const sameMove = (a, b) => a && b && a.from === b.from && a.to === b.to && (a.promo || "").toUpperCase() === (b.promo || "").toUpperCase();

/* ---------------------------------------------------------------------- AI */
// Piece-square tables from White's point of view (a8..h1 order), in centipawns.
const PST = {
  P: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  N: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  B: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  R: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  Q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  K: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  KE: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
};
// Score from the side to move's perspective.
export function evaluate(s) {
  const b = s.board;
  let score = 0, queens = 0, minorsMajors = 0;
  for (let i = 0; i < 64; i++) { const p = b[i]; if (!p) continue; const t = p.toUpperCase(); if (t === "Q") queens++; else if (t !== "K" && t !== "P") minorsMajors++; }
  const endgame = queens === 0 || (queens <= 2 && minorsMajors <= 2);
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p) continue;
    const w = isW(p), t = p.toUpperCase();
    const idx = w ? i : (7 - (i >> 3)) * 8 + (i & 7);
    const v = VALUE[t] + (t === "K" && endgame ? PST.KE : PST[t])[idx];
    score += w ? v : -v;
  }
  return s.turn === "w" ? score : -score;
}
const MATE = 100000;
class Timeout extends Error {}
function order(moves, pv, killers) {
  for (const m of moves) {
    let k = 0;
    if (m.captured) k = 10000 + VALUE[m.captured.toUpperCase()] * 10 - VALUE[m.piece.toUpperCase()] / 10;
    if (m.promo) k += 9000;
    if (pv && sameMove(m, pv)) k = 1e9;
    else if (killers && !m.captured && killers.some((x) => sameMove(x, m))) k = 5000;
    m._o = k;
  }
  return moves.sort((a, b) => b._o - a._o);
}

// Search the best move. opts: { depth (max), time (ms), random (0..1 noise for weak levels), rng }
export function search(state, { depth = 4, time = 1500, random = 0, rng = Math.random } = {}) {
  const s = cloneState(state);
  const start = Date.now();
  let nodes = 0;
  const killers = [];
  const check = () => { if ((++nodes & 1023) === 0 && Date.now() - start > time) throw new Timeout(); };
  const me = () => s.turn, them = () => (s.turn === "w" ? "b" : "w");

  function quiesce(alpha, beta, qd) {
    check();
    const stand = evaluate(s);
    if (stand >= beta) return beta;
    if (alpha < stand) alpha = stand;
    if (qd > 6) return alpha;
    const side = me(), opp = them();
    for (const m of order(pseudoMoves(s, true))) {
      const u = make(s, m);
      if (attacked(s.board, kingSquare(s.board, side), opp)) { unmake(s, m, u); continue; }
      const v = -quiesce(-beta, -alpha, qd + 1);
      unmake(s, m, u);
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function negamax(d, alpha, beta, ply) {
    check();
    if (ply > 0 && s.half >= 100) return 0;
    const side = me(), opp = them();
    const inChk = attacked(s.board, kingSquare(s.board, side), opp);
    if (d <= 0 && !inChk) return quiesce(alpha, beta, 0);
    let legal = 0, best = -Infinity;
    for (const m of order(pseudoMoves(s), null, killers[ply])) {
      const u = make(s, m);
      if (attacked(s.board, kingSquare(s.board, side), opp)) { unmake(s, m, u); continue; }
      legal++;
      const v = -negamax(d - 1, -beta, -alpha, ply + 1);
      unmake(s, m, u);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!m.captured) { const k = killers[ply] || (killers[ply] = []); k.unshift(m); k.length = Math.min(k.length, 2); }
        break;
      }
    }
    if (!legal) return inChk ? -MATE + ply : 0;
    return best;
  }

  const rootMoves = legalMoves(s);
  if (!rootMoves.length) return null;
  if (rootMoves.length === 1) return { move: rootMoves[0], score: 0, depth: 0 };
  let bestMove = rootMoves[0], bestScore = -Infinity, reached = 0, scored = [];
  try {
    for (let d = 1; d <= depth; d++) {
      let alpha = -Infinity, iterBest = null, iterScore = -Infinity;
      const list = [];
      for (const m of order(rootMoves.slice(), bestMove)) {
        const u = make(s, m);
        // a little noise makes weak levels play differently and imperfectly
        const v = -negamax(d - 1, -Infinity, random ? Infinity : -alpha, 1) + (random ? (rng() - 0.5) * random * 300 : 0);
        unmake(s, m, u);
        list.push([m, v]);
        if (v > iterScore) { iterScore = v; iterBest = m; }
        if (v > alpha) alpha = v;
      }
      bestMove = iterBest; bestScore = iterScore; reached = d; scored = list;
      if (Math.abs(bestScore) > MATE - 100) break;
      if (Date.now() - start > time * 0.55) break; // the next iteration would likely not finish
    }
  } catch (e) { if (!(e instanceof Timeout)) throw e; }
  return { move: bestMove, score: bestScore, depth: reached, nodes, scored };
}

// Difficulty presets for the game (index 0..4).
export const LEVELS = [
  { depth: 1, time: 300, random: 1.0 },
  { depth: 2, time: 600, random: 0.35 },
  { depth: 3, time: 1000, random: 0 },
  { depth: 4, time: 1600, random: 0 },
  { depth: 6, time: 2600, random: 0 },
];

// Tiny seeded RNG (the worker can't import the app's rng module path-independently).
export function mulberryLite(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------------------------------------------------------------- analysis */
// Mate scores: MATE - plies. mateIn(score) → +n (side to move mates in n), -n (gets mated in n), 0 otherwise.
export { MATE };
export const mateIn = (score) => (Math.abs(score) > MATE - 1000 ? Math.sign(score) * Math.ceil((MATE - Math.abs(score)) / 2) : 0);
export const uci = (m) => (m ? sqName(m.from) + sqName(m.to) + (m.promo ? m.promo.toLowerCase() : "") : "");
export function fromUci(s, str, legal = legalMoves(s)) {
  if (!str || str.length < 4) return null;
  const from = sqIndex(str.slice(0, 2)), to = sqIndex(str.slice(2, 4)), pr = str[4] ? str[4].toUpperCase() : "";
  return legal.find((m) => m.from === from && m.to === to && (m.promo || "").toUpperCase() === pr) || null;
}

// Multi-line analysis with principal variations (used by the analysis board, hints and the puzzle builder).
// opts: { depth, time (ms), multi (number of best lines kept exact), onDepth(result) }
// → { lines: [{ move, score, pv: [moves] }] best first, depth, nodes }. Scores are from the side to move.
export function analyse(state, { depth = 4, time = 1000, multi = 1, onDepth } = {}) {
  const s = cloneState(state);
  const start = Date.now();
  let nodes = 0;
  const killers = [];
  const check = () => { if ((++nodes & 1023) === 0 && Date.now() - start > time) throw new Timeout(); };
  function quiesce(alpha, beta, qd) {
    check();
    const stand = evaluate(s);
    if (stand >= beta) return stand;
    if (alpha < stand) alpha = stand;
    if (qd > 6) return alpha;
    const side = s.turn, opp = side === "w" ? "b" : "w";
    for (const m of order(pseudoMoves(s, true))) {
      const u = make(s, m);
      if (attacked(s.board, kingSquare(s.board, side), opp)) { unmake(s, m, u); continue; }
      const v = -quiesce(-beta, -alpha, qd + 1);
      unmake(s, m, u);
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function negamax(d, alpha, beta, ply, pvOut) {
    check();
    if (s.half >= 100) return 0;
    const side = s.turn, opp = side === "w" ? "b" : "w";
    const inChk = attacked(s.board, kingSquare(s.board, side), opp);
    if (inChk && ply < 24) d++; // check extension: finds mates and escapes more reliably
    if (d <= 0) { pvOut.length = 0; return quiesce(alpha, beta, 0); }
    let legal = 0, best = -Infinity;
    const childPv = [];
    for (const m of order(pseudoMoves(s), null, killers[ply])) {
      const u = make(s, m);
      if (attacked(s.board, kingSquare(s.board, side), opp)) { unmake(s, m, u); continue; }
      legal++;
      const v = -negamax(d - 1, -beta, -alpha, ply + 1, childPv);
      unmake(s, m, u);
      if (v > best) { best = v; pvOut.length = 0; pvOut.push(m, ...childPv); }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!m.captured) { const k = killers[ply] || (killers[ply] = []); k.unshift(m); k.length = Math.min(k.length, 2); }
        break;
      }
    }
    if (!legal) { pvOut.length = 0; return inChk ? -MATE + ply : 0; }
    return best;
  }
  const rootMoves = legalMoves(s);
  if (!rootMoves.length) return { lines: [], depth: 0, nodes: 0 };
  let lines = rootMoves.map((m) => ({ move: m, score: 0, pv: [m] })), reached = 0;
  try {
    for (let d = 1; d <= depth; d++) {
      const list = [];
      const prevOrder = reached ? lines.map((l) => l.move) : order(rootMoves.slice());
      for (const m of prevOrder) {
        const sorted = list.map((l) => l.score).sort((a, b) => b - a);
        const alpha = sorted.length >= multi ? sorted[multi - 1] : -Infinity;
        const u = make(s, m);
        const pv = [];
        const v = -negamax(d - 1, -Infinity, alpha === -Infinity ? Infinity : -alpha, 1, pv);
        unmake(s, m, u);
        list.push({ move: m, score: v, pv: [m, ...pv] });
      }
      list.sort((a, b) => b.score - a.score);
      lines = list; reached = d;
      if (onDepth) onDepth({ lines: lines.slice(0, multi), depth: d, nodes });
      if (multi === 1 && Math.abs(lines[0].score) > MATE - 1000 && lines[0].score > 0) break;
      if (Date.now() - start > time * 0.5) break;
    }
  } catch (e) { if (!(e instanceof Timeout)) throw e; }
  return { lines: lines.slice(0, Math.max(1, multi)), depth: reached, nodes };
}

/* ------------------------------------------------------------------ clocks */
// Time controls: id → [base seconds, increment seconds].
export const TIME_CONTROLS = { none: null, "1+0": [60, 0], "3+2": [180, 2], "5+0": [300, 0], "10+5": [600, 5], "15+10": [900, 10] };
export function newClock(tc) { const t = TIME_CONTROLS[tc]; return t ? { w: t[0] * 1000, b: t[0] * 1000, inc: t[1] * 1000 } : null; }
// Can `color` still deliver mate with its material? (lone king or king + one minor piece cannot)
export function canMate(board, color) {
  let minors = 0;
  for (const p of board) {
    if (!p || colorOf(p) !== color) continue;
    const t = p.toUpperCase();
    if (t === "P" || t === "R" || t === "Q") return true;
    if (t === "N" || t === "B") minors++;
  }
  return minors >= 2;
}
// Spend `ms` from `color`'s clock. Returns { clock, flagged: bool } (pure; the input is not changed).
export function tickClock(clock, color, ms) {
  const left = Math.max(0, clock[color] - ms);
  return { clock: { ...clock, [color]: left }, flagged: left <= 0 };
}
// After `color` completes a move: add the increment.
export const pressClock = (clock, color) => ({ ...clock, [color]: clock[color] + clock.inc });
// Result when `color` runs out of time: the opponent wins unless they cannot possibly mate.
export function flagResult(board, color) {
  const opp = color === "w" ? "b" : "w";
  if (!canMate(board, opp)) return { result: "1/2-1/2", reason: "timeout vs insufficient material" };
  return { result: color === "w" ? "0-1" : "1-0", reason: "time forfeit" };
}
