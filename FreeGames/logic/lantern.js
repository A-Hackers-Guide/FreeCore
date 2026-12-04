// Lantern Row (five in a row) — pure rules + threat-scoring computer player. No DOM.
// Board: n×n Int8Array-like (index r*n+c), 0 empty, 1 / 2 players. Player 1 moves first.
// exact: a line of six or more doesn't win (only exactly five).
export const N = 15;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

export const newBoard = (n = N) => new Array(n * n).fill(0);

// The winning line through cell i for whoever stands on it, or null.
export function lineAt(b, n, i, exact = false) {
  const p = b[i];
  if (!p) return null;
  const r0 = (i / n) | 0, c0 = i % n;
  for (const [dr, dc] of DIRS) {
    const cells = [i];
    for (const s of [1, -1]) {
      let r = r0 + dr * s, c = c0 + dc * s;
      while (r >= 0 && r < n && c >= 0 && c < n && b[r * n + c] === p) { cells.push(r * n + c); r += dr * s; c += dc * s; }
    }
    if (exact ? cells.length === 5 : cells.length >= 5) return cells.sort((a, x) => a - x);
  }
  return null;
}
// Would placing p on empty cell i win?
export function winsAt(b, n, i, p, exact = false) {
  if (b[i]) return false;
  b[i] = p;
  const w = !!lineAt(b, n, i, exact);
  b[i] = 0;
  return w;
}
export function winner(b, n, exact = false) {
  for (let i = 0; i < n * n; i++) { const l = b[i] && lineAt(b, n, i, exact); if (l) return { player: b[i], line: l }; }
  return null;
}
// Empty cells where p would complete a winning line next move.
export function winningCells(b, n, p, exact = false) {
  const out = [];
  for (const i of candidates(b, n, 1)) if (winsAt(b, n, i, p, exact)) out.push(i);
  return out;
}

// Rebuild from a move list (cell indexes, alternating 1, 2, ...). Throws on corrupt data.
export function replay(n, moves, exact = false) {
  const b = newBoard(n);
  let turn = 1, result = null;
  for (const m of moves) {
    if (result || !Number.isInteger(m) || m < 0 || m >= n * n || b[m]) throw new Error("bad move in save");
    b[m] = turn;
    const l = lineAt(b, n, m, exact);
    if (l) result = { player: turn, line: l };
    turn = 3 - turn;
  }
  return { board: b, turn, result, full: !result && moves.length >= n * n };
}

// Empty cells within `dist` of a stone (the centre if the board is empty).
export function candidates(b, n, dist = 2) {
  const out = [], seen = new Uint8Array(n * n);
  let any = false;
  for (let i = 0; i < n * n; i++) {
    if (!b[i]) continue;
    any = true;
    const r0 = (i / n) | 0, c0 = i % n;
    for (let dr = -dist; dr <= dist; dr++) for (let dc = -dist; dc <= dist; dc++) {
      const r = r0 + dr, c = c0 + dc;
      if (r < 0 || r >= n || c < 0 || c >= n) continue;
      const j = r * n + c;
      if (!b[j] && !seen[j]) { seen[j] = 1; out.push(j); }
    }
  }
  if (!any) out.push(((n / 2) | 0) * n + ((n / 2) | 0));
  return out;
}

// Pattern value of placing p at i: windows of five through i that hold no enemy stone.
const WVAL = [0, 2, 14, 120, 1500, 100000];
export function cellScore(b, n, i, p) {
  const r0 = (i / n) | 0, c0 = i % n;
  let total = 0;
  for (const [dr, dc] of DIRS) {
    let dirBest = 0, dirSum = 0;
    for (let k = -4; k <= 0; k++) {
      let mine = 1, blocked = false;
      for (let s = k; s < k + 5; s++) {
        if (s === 0) continue;
        const r = r0 + dr * s, c = c0 + dc * s;
        if (r < 0 || r >= n || c < 0 || c >= n) { blocked = true; break; }
        const v = b[r * n + c];
        if (v === p) mine++; else if (v) { blocked = true; break; }
      }
      if (blocked) continue;
      dirSum += WVAL[mine];
      if (mine > dirBest) dirBest = mine;
    }
    total += dirSum;
    if (dirBest === 4 && dirSum >= 3000) total += 8000; // open four (two ways to finish)
  }
  return total;
}
// Overall position value for p (sum of its best attacking cells minus the opponent's).
function threatLevel(b, n, p, exact) {
  let best = 0, second = 0;
  for (const i of candidates(b, n, 1)) {
    if (winsAt(b, n, i, p, exact)) return 1e6;
    const s = cellScore(b, n, i, p);
    if (s > best) { second = best; best = s; } else if (s > second) second = s;
  }
  return best + second * 0.5;
}

export const LEVELS = [{ noise: 0.45, deep: 0 }, { noise: 0.06, deep: 8 }, { noise: 0, deep: 14 }];

// Best cell for p. level 0..2.
export function bestMove(board, n, p, level = 1, rng = Math.random, { exact = false } = {}) {
  const b = board.slice();
  const L = LEVELS[Math.max(0, Math.min(2, level))];
  const cands = candidates(b, n, 2);
  if (!cands.length) return -1;
  const o = 3 - p;
  // 1. win now  2. block their win
  for (const i of cands) if (winsAt(b, n, i, p, exact)) return i;
  const blocks = cands.filter((i) => winsAt(b, n, i, o, exact));
  if (blocks.length) return blocks[0];
  // 3. score every candidate: attack + defence
  let scored = cands.map((i) => ({ i, s: cellScore(b, n, i, p) * 1.1 + cellScore(b, n, i, o) }));
  scored.sort((a, x) => x.s - a.s);
  if (L.deep) {
    // look one reply ahead on the best few: punish moves that leave the opponent a big threat
    const top = scored.slice(0, L.deep);
    for (const c of top) {
      b[c.i] = p;
      const mine = threatLevel(b, n, p, exact), theirs = threatLevel(b, n, o, exact);
      b[c.i] = 0;
      // the opponent moves next: their threat counts more
      c.s = c.s * 0.4 + mine * 0.6 - theirs * 0.9 + (mine >= 1e6 ? 0 : 0);
    }
    top.sort((a, x) => x.s - a.s);
    scored = top;
  }
  if (L.noise) {
    const pool = scored.slice(0, 6);
    const max = pool[0].s;
    const keep = pool.filter((c) => c.s >= max - Math.abs(max) * L.noise * 2 - 1);
    return keep[Math.floor(rng() * keep.length)].i;
  }
  return scored[0].i;
}

export const workerApi = {
  bestMove(cells, n, p, level, seed, opts = {}) {
    let a = seed >>> 0;
    const rng = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return bestMove(Array.from(cells), n, p, level, rng, opts);
  },
};
