// Fjord Siege (tafl family) — pure rules + alpha-beta computer player. No DOM.
// Board: n×n cells (index r*n+c, row 0 at the top), n = 9 (hall) or 7 (quick game).
// 0 empty · 1 attacker · 2 defender · 3 king. Side 1 = attackers (move first), side 2 = defenders.
// Move: [from, to]. Pieces slide like rooks. Only the king may stop on the throne (centre) or a
// corner tower; other pieces may pass over the empty throne. Custodial capture: an enemy piece
// between the moved piece and a friendly piece / a corner / the empty throne is removed. The king
// helps defenders capture. Away from the throne the king is taken like any piece, between two attackers
// (attackers only); on the throne or right beside it, it needs four attackers around it (three + the
// empty throne). King on a corner: defenders win. A side with no legal move
// loses. DRAW_PLIES plies in a row without a capture is a draw.
export const ATT = 1, DEF = 2, KING = 3;
export const DRAW_PLIES = 150;
export const owner = (v) => (v === 1 ? 1 : v >= 2 ? 2 : 0);

export function layout(n) {
  const b = new Array(n * n).fill(0);
  const set = (r, c, v) => { b[r * n + c] = v; };
  const m = (n - 1) / 2;
  if (n === 9) {
    for (const [r, c] of [[0, 3], [0, 4], [0, 5], [1, 4]]) { set(r, c, ATT); set(n - 1 - r, c, ATT); set(c, r, ATT); set(c, n - 1 - r, ATT); }
    for (const d of [1, 2]) { set(m - d, m, DEF); set(m + d, m, DEF); set(m, m - d, DEF); set(m, m + d, DEF); }
  } else if (n === 7) {
    for (const d of [2, 3]) { set(m - d, m, ATT); set(m + d, m, ATT); set(m, m - d, ATT); set(m, m + d, ATT); }
    set(m - 1, m, DEF); set(m + 1, m, DEF); set(m, m - 1, DEF); set(m, m + 1, DEF);
  } else throw new Error("board must be 7 or 9");
  set(m, m, KING);
  return b;
}
export const throneOf = (n) => ((n - 1) / 2) * n + (n - 1) / 2;
export const cornersOf = (n) => [0, n - 1, n * (n - 1), n * n - 1];
export const isCorner = (n, i) => i === 0 || i === n - 1 || i === n * (n - 1) || i === n * n - 1;

export const newGame = (n = 9) => ({ n, board: layout(n), turn: ATT, quiet: 0, ply: 0 });
export const cloneState = (s) => ({ ...s, board: s.board.slice() });

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// Every legal [from, to] for `side`.
export function movesFor(b, n, side) {
  const out = [], th = throneOf(n);
  for (let f = 0; f < n * n; f++) {
    const v = b[f];
    if (!v || owner(v) !== side) continue;
    const r0 = (f / n) | 0, c0 = f % n;
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr, c = c0 + dc;
      while (r >= 0 && r < n && c >= 0 && c < n) {
        const t = r * n + c;
        if (b[t]) break;
        if (v === KING || (t !== th && !isCorner(n, t))) out.push([f, t]);
        else if (isCorner(n, t)) break; // corners end every line anyway
        r += dr; c += dc;
      }
    }
  }
  return out;
}
export const legalMoves = (s) => movesFor(s.board, s.n, s.turn);

// Is square `i` hostile to a piece of `side` (for custodial capture)?
function hostile(b, n, i, side) {
  const v = b[i];
  if (v) return owner(v) !== side;
  return isCorner(n, i) || i === throneOf(n);
}

// Apply move on a mutable board; returns captured squares (pieces removed). Does not check legality.
export function makeMove(b, n, f, t) {
  const v = b[f];
  b[t] = v; b[f] = 0;
  const side = owner(v), caps = [];
  const r = (t / n) | 0, c = t % n;
  for (const [dr, dc] of DIRS) {
    const ar = r + dr, ac = c + dc, br = r + 2 * dr, bc = c + 2 * dc;
    if (br < 0 || br >= n || bc < 0 || bc >= n) continue;
    const a = ar * n + ac, bb = br * n + bc;
    const av = b[a];
    if (!av || owner(av) === side) continue;
    if (av === KING) {
      // away from the throne the king is taken like any piece, but only between two attackers
      if (side === ATT && b[bb] === ATT && !nearThrone(n, a)) { caps.push(a); caps.king = a; }
      continue;
    }
    // the far square must be hostile to the trapped piece
    if (hostile(b, n, bb, owner(av))) { caps.push(a); }
  }
  for (const a of caps) b[a] = 0;
  return caps;
}

export function kingSquare(b) { return b.indexOf(KING); }
// The throne and the four squares beside it: there the king must be surrounded on every side.
export function nearThrone(n, i) { const th = throneOf(n); return i === th || i === th - 1 || i === th + 1 || i === th - n || i === th + n; }
// Undo helper for the search: put captured pieces back (the king too, if it was taken).
function restore(b, caps, side) { for (const a of caps) b[a] = a === caps.king ? KING : side === ATT ? DEF : ATT; }
// Four attackers around the king (or three + the empty throne); a king missing from the board was
// captured between two attackers (makeMove). On the throne or beside it only the four-side rule counts.
export function kingTaken(b, n) {
  const k = kingSquare(b);
  if (k < 0) return true;
  const r = (k / n) | 0, c = k % n, th = throneOf(n);
  for (const [dr, dc] of DIRS) {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || rr >= n || cc < 0 || cc >= n) return false;
    const i = rr * n + cc;
    if (b[i] === ATT) continue;
    if (i === th && !b[i]) continue;
    return false;
  }
  return true;
}
export function kingEscaped(b, n) { const k = kingSquare(b); return k >= 0 && isCorner(n, k); }

// → new state + { caps }
export function play(s, m) {
  const b = s.board.slice();
  const caps = makeMove(b, s.n, m[0], m[1]);
  return { state: { n: s.n, board: b, turn: 3 - s.turn, quiet: caps.length ? 0 : s.quiet + 1, ply: (s.ply || 0) + 1 }, caps };
}
export const isLegal = (s, m) => Array.isArray(m) && legalMoves(s).some(([f, t]) => f === m[0] && t === m[1]);

// { over, winner (1 attackers | 2 defenders | 0 draw), reason }
export function status(s) {
  const { board: b, n } = s;
  if (kingEscaped(b, n)) return { over: true, winner: DEF, reason: "the king escaped" };
  if (kingTaken(b, n)) return { over: true, winner: ATT, reason: "the king was captured" };
  if (!legalMoves(s).length) return { over: true, winner: 3 - s.turn, reason: (s.turn === ATT ? "the attackers" : "the defenders") + " had no move" };
  if (s.quiet >= DRAW_PLIES) return { over: true, winner: 0, reason: `${DRAW_PLIES} moves without a capture` };
  return { over: false, winner: 0, reason: "" };
}

// Rebuild a game from a move list; throws on any illegal move (corrupt save).
export function replay(n, moves) {
  let s = newGame(n);
  const caps = [];
  for (const m of moves) {
    if (status(s).over || !isLegal(s, m)) throw new Error("illegal move in save");
    const r = play(s, m);
    s = r.state; caps.push(r.caps);
  }
  return { state: s, caps };
}

export const sqName = (n, i) => "abcdefghi"[i % n] + (n - ((i / n) | 0));

/* ------------------------------------------------------------- computer */
const WIN = 100000;
// Fewest rook moves for the king to reach a corner (ignoring captures); 9 = blocked / far.
function kingDistance(b, n) {
  const k = kingSquare(b);
  if (k < 0) return 9;
  const dist = new Int8Array(n * n).fill(-1);
  dist[k] = 0;
  const q = [k];
  for (let h = 0; h < q.length; h++) {
    const f = q[h], d = dist[f];
    if (d >= 3) break;
    const r0 = (f / n) | 0, c0 = f % n;
    for (const [dr, dc] of DIRS) {
      let r = r0 + dr, c = c0 + dc;
      while (r >= 0 && r < n && c >= 0 && c < n) {
        const t = r * n + c;
        if (b[t] && t !== k) break;
        if (dist[t] < 0) {
          dist[t] = d + 1;
          if (isCorner(n, t)) return d + 1;
          q.push(t);
        }
        r += dr; c += dc;
      }
    }
  }
  return 9;
}
// Corners a king on square k could slide into with its very next move (a clear straight line along an
// edge); a corner right next to it counts twice, since no piece can step in between.
export function cornerLines(b, n, k = kingSquare(b)) {
  if (k < 0) return 0;
  const r0 = (k / n) | 0, c0 = k % n;
  let hits = 0;
  for (const [dr, dc] of DIRS) {
    let r = r0 + dr, c = c0 + dc;
    while (r >= 0 && r < n && c >= 0 && c < n) {
      const t = r * n + c;
      if (b[t] && t !== k) break;
      if (isCorner(n, t)) { hits += r === r0 + dr && c === c0 + dc ? 2 : 1; break; }
      r += dr; c += dc;
    }
  }
  return hits;
}
// Directions in which the king can slide to a square where its escape can no longer be stopped
// (a corner itself, or a square with two open lines / a neighbouring corner). Each direction needs
// its own blocker, so two of them on the attackers' turn is a lost position.
export function escapeForks(b, n) {
  const k = kingSquare(b);
  if (k < 0) return 0;
  const r0 = (k / n) | 0, c0 = k % n;
  let dirs = 0;
  b[k] = 0;
  for (const [dr, dc] of DIRS) {
    let r = r0 + dr, c = c0 + dc;
    while (r >= 0 && r < n && c >= 0 && c < n) {
      const t = r * n + c;
      if (b[t]) break;
      if (isCorner(n, t) || cornerLines(b, n, t) >= 2) { dirs++; break; }
      r += dr; c += dc;
    }
  }
  b[k] = KING;
  return dirs;
}
const G = { edge: 12, diag: 15, near: 8 }; // tuned by computer-vs-computer games: even on 9×9 at Normal
// Score from the attackers' point of view. `toMove` (optional) lets it see escapes that can't be
// stopped: an open line to a corner on the defenders' turn, or two open lines on the attackers' turn
// (one move only blocks one of them).
export function evaluate(b, n, toMove = 0) {
  if (kingEscaped(b, n)) return -WIN;
  if (kingTaken(b, n)) return WIN;
  if (toMove) {
    // defenders to move with any unstoppable route, or attackers to move facing two of them
    const forks = escapeForks(b, n);
    if ((toMove === DEF && forks >= 1) || (toMove === ATT && (cornerLines(b, n) >= 2 || forks >= 2))) return -WIN / 2;
  }
  let att = 0, def = 0;
  for (let i = 0; i < n * n; i++) { if (b[i] === ATT) att++; else if (b[i] === DEF) def++; }
  let s = att * 10 - def * 17;
  const kd = kingDistance(b, n);
  s += kd === 1 ? -900 : kd === 2 ? -160 : kd === 3 ? -40 : 0;
  // attackers pressing around the king
  const k = kingSquare(b), kr = (k / n) | 0, kc = k % n;
  let around = 0;
  for (const [dr, dc] of DIRS) { const r = kr + dr, c = kc + dc; if (r >= 0 && r < n && c >= 0 && c < n && b[r * n + c] === ATT) around++; }
  s += around * around * 9;
  // guarding the corner approaches
  for (const cn of cornersOf(n)) {
    const r = (cn / n) | 0, c = cn % n;
    // blockade squares: two along each edge from the corner and the near diagonals (the squares right
    // beside a corner are weak: a defender can pin an attacker there against the corner)
    const sr = r ? -1 : 1, sc = c ? -1 : 1, at = (dr, dc) => b[(r + dr * sr) * n + c + dc * sc] === ATT;
    if (at(0, 2)) s += G.edge; if (at(2, 0)) s += G.edge;
    if (at(1, 1)) s += G.diag; if (at(1, 2)) s += G.near; if (at(2, 1)) s += G.near;
  }
  return s;
}

function search(b, n, side, depth, alpha, beta, quiet, ctl) {
  if (kingEscaped(b, n)) return side === ATT ? -WIN - depth : WIN + depth;
  if (kingTaken(b, n)) return side === ATT ? WIN + depth : -WIN - depth;
  if (quiet >= DRAW_PLIES) return 0;
  if (depth <= 0) { const e = evaluate(b, n, side); return side === ATT ? e : -e; }
  if ((++ctl.nodes & 1023) === 0 && Date.now() > ctl.end) ctl.stop = true;
  if (ctl.stop) return 0;
  const moves = order(b, n, movesFor(b, n, side));
  if (!moves.length) return -WIN - depth; // no move: lose
  let best = -Infinity;
  for (const [f, t] of moves) {
    const v = b[f];
    const caps = makeMove(b, n, f, t);
    const sc = -search(b, n, 3 - side, depth - 1, -beta, -alpha, caps.length ? 0 : quiet + 1, ctl);
    // unmake
    b[f] = v; b[t] = 0;
    restore(b, caps, side);
    if (ctl.stop) return best === -Infinity ? 0 : best;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  return best;
}
// Cheap move ordering: king moves to corners and captures first.
function order(b, n, moves) {
  const scored = moves.map((m) => {
    const [f, t] = m;
    let s = 0;
    if (b[f] === KING) { s += isCorner(n, t) ? 10000 : 5; }
    const r = (t / n) | 0, c = t % n, side = owner(b[f]);
    for (const [dr, dc] of DIRS) {
      const ar = r + dr, ac = c + dc, br = r + 2 * dr, bc = c + 2 * dc;
      if (br < 0 || br >= n || bc < 0 || bc >= n) continue;
      const av = b[ar * n + ac];
      if (av && av !== KING && owner(av) !== side) { const bb = br * n + bc; if (bb !== f && hostile(b, n, bb, owner(av))) s += 500; }
      if (av === KING && side === ATT) s += 40;
    }
    return { m, s };
  });
  scored.sort((a, b2) => b2.s - a.s);
  return scored.map((x) => x.m);
}

export const LEVELS = [{ depth: 1, ms: 250, noise: 60 }, { depth: 3, ms: 900, noise: 6 }, { depth: 5, ms: 2200, noise: 0 }];

// Best move for `side` → [from, to] or null. level 0..2.
export function bestMove(board, n, side, level = 1, rng = Math.random, { quiet = 0, ms, depth } = {}) {
  const L = LEVELS[Math.max(0, Math.min(2, level))];
  const b = board.slice();
  const moves = order(b, n, movesFor(b, n, side));
  if (!moves.length) return null;
  // an immediate win is always taken
  for (const m of moves) {
    const t = b.slice(); makeMove(t, n, m[0], m[1]);
    if (side === DEF ? kingEscaped(t, n) : kingTaken(t, n)) return m;
  }
  const ctl = { end: Date.now() + (ms ?? L.ms) * (side === ATT && n === 7 ? 1.5 : 1), stop: false, nodes: 0 };
  let best = moves[0], bestScores = null;
  // the attackers need to plan further ahead to build a blockade; on the small board that is cheap
  const boost = side === ATT && n === 7 && depth == null ? 1 : 0;
  const maxD = (depth ?? L.depth) + boost;
  for (let d = 1; d <= maxD; d++) {
    const scores = [];
    let alpha = -Infinity;
    for (const [f, t] of moves) {
      const v = b[f];
      const caps = makeMove(b, n, f, t);
      const sc = -search(b, n, 3 - side, d - 1, -Infinity, -alpha + 1, caps.length ? 0 : quiet + 1, ctl);
      b[f] = v; b[t] = 0;
      restore(b, caps, side);
      if (ctl.stop) break;
      scores.push(sc);
      if (sc > alpha) alpha = sc;
    }
    if (ctl.stop && d > 1) break;
    if (scores.length === moves.length) bestScores = scores;
    if (ctl.stop) break;
  }
  if (bestScores) {
    let top = -Infinity;
    const noisy = bestScores.map((s) => s + (L.noise ? (rng() - 0.5) * 2 * L.noise : rng() * 0.5));
    for (let i = 0; i < moves.length; i++) if (noisy[i] > top) { top = noisy[i]; best = moves[i]; }
    // never let noise throw away a forced win / walk into a forced loss
    const realBest = Math.max(...bestScores);
    const bi = moves.indexOf(best);
    if (realBest >= WIN / 2 && bestScores[bi] < WIN / 2) best = moves[bestScores.indexOf(realBest)];
    if (bestScores[bi] <= -WIN / 2 && realBest > -WIN / 2) best = moves[bestScores.indexOf(realBest)];
  }
  return best;
}

export const workerApi = {
  bestMove(cells, n, side, quiet, level, seed, opts = {}) {
    let a = seed >>> 0;
    const rng = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return bestMove(Array.from(cells), n, side, level, rng, { quiet, ...opts });
  },
};
