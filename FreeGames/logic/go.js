// Go rules, area scoring and a Monte-Carlo computer player (pure, no DOM).
// The board is padded with a border ring: stride M = n + 2, point (x, y) (0-based, y down) is
// (y + 1) * M + x + 1. Colours: 0 empty, 1 black, 2 white, 3 border. PASS = 0.
// Groups keep a linked list of stones and a pseudo-liberty count (one per stone/empty adjacency),
// which is exact for "has zero liberties" and fast enough for playouts.

export const PASS = 0, EMPTY = 0, BLACK = 1, WHITE = 2, EDGE = 3;
export const toPt = (n, x, y) => (y + 1) * (n + 2) + x + 1;
export const fromPt = (n, p) => [(p % (n + 2)) - 1, ((p / (n + 2)) | 0) - 1];

export class Board {
  constructor(n) {
    this.n = n; const M = (this.M = n + 2), S = M * M;
    this.color = new Int8Array(S).fill(EDGE);
    this.head = new Int16Array(S); this.next = new Int16Array(S); this.libs = new Int16Array(S); this.sz = new Int16Array(S);
    this.epos = new Int16Array(S).fill(-1); this.empt = new Int16Array(n * n); this.ne = 0;
    this.stamp = new Int32Array(S); this.st = 1;
    this.ko = -1; this.lib = -1; this.toMove = BLACK; this.passes = 0; this.last = -1; this.captures = [0, 0, 0]; this.moves = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = toPt(n, x, y); this.color[p] = EMPTY; this.addEmpty(p); }
    this.dirs = [1, -1, M, -M];
    this.diag = [M + 1, M - 1, -M + 1, -M - 1];
  }
  clone() {
    const b = Object.create(Board.prototype);
    for (const k of Object.keys(this)) { const v = this[k]; b[k] = ArrayBuffer.isView(v) ? v.slice() : Array.isArray(v) ? v.slice() : v; }
    return b;
  }
  copyFrom(o) {
    this.color.set(o.color); this.head.set(o.head); this.next.set(o.next); this.libs.set(o.libs); this.sz.set(o.sz);
    this.epos.set(o.epos); this.empt.set(o.empt); this.ne = o.ne;
    this.ko = o.ko; this.toMove = o.toMove; this.passes = o.passes; this.last = o.last; this.captures = o.captures.slice(); this.moves = o.moves;
  }
  addEmpty(p) { this.epos[p] = this.ne; this.empt[this.ne++] = p; }
  removeEmpty(p) { const i = this.epos[p], q = this.empt[--this.ne]; this.empt[i] = q; this.epos[q] = i; this.epos[p] = -1; }

  isLegal(p, c = this.toMove) {
    if (p === PASS) return true;
    if (this.color[p] !== EMPTY || p === this.ko) return false;
    const col = this.color, head = this.head, libs = this.libs, d = this.dirs;
    for (let k = 0; k < 4; k++) if (col[p + d[k]] === EMPTY) return true;
    for (let k = 0; k < 4; k++) {
      const q = p + d[k], cq = col[q];
      if (cq === EDGE) continue;
      const g = head[q];
      let adj = 0;
      for (let j = 0; j < 4; j++) { const r = p + d[j]; if (col[r] === cq && head[r] === g) adj++; }
      if (cq === c) { if (libs[g] > adj) return true; }
      else if (libs[g] === adj) return true; // captures
    }
    return false;
  }
  pass() { this.passes++; this.ko = -1; this.last = -1; this.toMove = 3 - this.toMove; this.moves++; }
  // Play a legal move for the side to move (use isLegal first). Returns stones captured.
  play(p, c = this.toMove) {
    if (p === PASS) { this.pass(); return 0; }
    const col = this.color, head = this.head, next = this.next, libs = this.libs, d = this.dirs;
    col[p] = c; head[p] = p; next[p] = p; this.sz[p] = 1; libs[p] = 0;
    this.removeEmpty(p);
    for (let k = 0; k < 4; k++) { const q = p + d[k], cq = col[q]; if (cq === EMPTY) libs[p]++; else if (cq !== EDGE) libs[head[q]]--; }
    for (let k = 0; k < 4; k++) { const q = p + d[k]; if (col[q] === c && head[q] !== head[p]) this.merge(head[p], head[q]); }
    let captured = 0, capPt = -1;
    const opp = 3 - c;
    for (let k = 0; k < 4; k++) {
      const q = p + d[k];
      if (col[q] === opp && libs[head[q]] === 0) { const s = this.sz[head[q]]; captured += s; capPt = q; this.removeGroup(head[q]); }
    }
    const g = head[p];
    this.ko = captured === 1 && this.sz[g] === 1 && libs[g] === 1 ? capPt : -1;
    this.captures[c] += captured;
    this.passes = 0; this.last = p; this.toMove = opp; this.moves++;
    return captured;
  }
  merge(a, b) {
    const head = this.head, next = this.next;
    if (this.sz[a] < this.sz[b]) { const t = a; a = b; b = t; }
    let s = b;
    do { head[s] = a; s = next[s]; } while (s !== b);
    const t = next[a]; next[a] = next[b]; next[b] = t;
    this.sz[a] += this.sz[b]; this.libs[a] += this.libs[b];
  }
  removeGroup(g) {
    const col = this.color, head = this.head, next = this.next, libs = this.libs, d = this.dirs;
    let s = g;
    do { col[s] = EMPTY; this.addEmpty(s); s = next[s]; } while (s !== g);
    s = g;
    do {
      for (let k = 0; k < 4; k++) { const q = s + d[k], cq = col[q]; if (cq === BLACK || cq === WHITE) libs[head[q]]++; }
      s = next[s];
    } while (s !== g);
  }
  // Real liberties of the group at p (stops counting at max). One liberty point is left in this.lib.
  liberties(p, max = 1e9) {
    const st = ++this.st, col = this.color, next = this.next, d = this.dirs, stamp = this.stamp;
    let n = 0, s = p;
    do {
      for (let k = 0; k < 4; k++) { const q = s + d[k]; if (col[q] === EMPTY && stamp[q] !== st) { stamp[q] = st; n++; this.lib = q; if (n >= max) return n; } }
      s = next[s];
    } while (s !== p);
    return n;
  }
  groupStones(p) { const out = []; let s = p; do { out.push(s); s = this.next[s]; } while (s !== p); return out; }
  // All four neighbours are c (or the edge).
  eyeLike(p, c) { const col = this.color, d = this.dirs; for (let k = 0; k < 4; k++) { const v = col[p + d[k]]; if (v !== c && v !== EDGE) return false; } return true; }
  // Eye-like and not falsified by opponent stones on the diagonals.
  trueEye(p, c) {
    if (this.color[p] !== EMPTY || !this.eyeLike(p, c)) return false;
    let bad = 0, edge = false;
    for (const k of this.diag) { const v = this.color[p + k]; if (v === EDGE) edge = true; else if (v === 3 - c) bad++; }
    return edge ? bad === 0 : bad < 2;
  }
  points() { const out = []; for (let y = 0; y < this.n; y++) for (let x = 0; x < this.n; x++) out.push(toPt(this.n, x, y)); return out; }
  legalMoves(c = this.toMove) { const out = []; for (let i = 0; i < this.ne; i++) if (this.isLegal(this.empt[i], c)) out.push(this.empt[i]); return out; }
}

/* ------------------------------------------------------------ setup / replay */
export function starPoints(n) {
  const e = n >= 13 ? 3 : 2, m = (n - 1) / 2, f = n - 1 - e;
  return { corners: [[f, e], [e, f], [f, f], [e, e]], sides: [[e, m], [f, m], [m, e], [m, f]], center: [m, m] };
}
export function handicapPoints(n, h) {
  if (h < 2) return [];
  const { corners, sides, center } = starPoints(n);
  const L = corners.slice(0, Math.min(4, h));
  if (h === 5 || h === 7 || h === 9) L.push(center);
  if (h >= 6) L.push(sides[0], sides[1]);
  if (h >= 8) L.push(sides[2], sides[3]);
  return L.slice(0, h).map(([x, y]) => toPt(n, x, y));
}
// Build a board from setup (handicap) + a move list. Returns null if a move is illegal.
export function replay(n, handicap, moves) {
  const b = new Board(n);
  const hp = handicapPoints(n, handicap);
  for (const p of hp) b.play(p, BLACK);
  if (hp.length) { b.toMove = WHITE; b.moves = 0; b.last = -1; b.ko = -1; }
  for (const m of moves) { if (!b.isLegal(m)) return null; b.play(m); }
  return b;
}

/* ------------------------------------------------------------ scoring */
// Area scoring: stones on the board + empty regions surrounded by one colour. Dead stones
// (points in `dead`) are removed first, so they count for the side that surrounds them.
export function score(b, komi = 6.5, dead = new Set()) {
  const n = b.n, col = b.color.slice();
  for (const p of dead) if (col[p] === BLACK || col[p] === WHITE) col[p] = EMPTY;
  const owner = new Int8Array(col.length), seen = new Uint8Array(col.length);
  let black = 0, white = 0;
  for (const p of b.points()) {
    if (col[p] === BLACK) { black++; owner[p] = BLACK; continue; }
    if (col[p] === WHITE) { white++; owner[p] = WHITE; continue; }
    if (seen[p]) continue;
    const region = [p]; seen[p] = 1; let border = 0;
    for (let i = 0; i < region.length; i++) {
      for (const d of b.dirs) {
        const q = region[i] + d, v = col[q];
        if (v === EMPTY && !seen[q]) { seen[q] = 1; region.push(q); }
        else if (v === BLACK || v === WHITE) border |= v;
      }
    }
    if (border === BLACK || border === WHITE) { for (const q of region) owner[q] = border; if (border === BLACK) black += region.length; else white += region.length; }
  }
  return { black, white: white + komi, komi, owner, margin: black - white - komi };
}

/* ------------------------------------------------------------ playouts */
// Playout policy: capture a group the last move left in atari, save our own groups the last move
// put in atari, often answer next to the last move (local shape), otherwise a random legal move that
// does not fill an eye-like point and (on bigger boards) is not a self-atari of a real group.
function selfAtari(b, p, c) {
  const col = b.color, d = b.dirs;
  let free = 0;
  for (let k = 0; k < 4; k++) if (col[p + d[k]] === EMPTY) { free++; if (free >= 2) return false; }
  // captures make it safe enough
  for (let k = 0; k < 4; k++) { const q = p + d[k]; if (col[q] === 3 - c && b.liberties(q, 2) === 1) return false; }
  let size = 1, libs = free;
  const st = ++b.st, stamp = b.stamp;
  for (let k = 0; k < 4; k++) { const q = p + d[k]; if (col[q] === EMPTY) stamp[q] = st; }
  for (let k = 0; k < 4; k++) {
    const q = p + d[k];
    if (col[q] !== c) continue;
    const g = b.head[q]; size += b.sz[g];
    let s0 = q;
    do {
      for (let j = 0; j < 4; j++) { const r = s0 + d[j]; if (col[r] === EMPTY && r !== p && stamp[r] !== st) { stamp[r] = st; libs++; if (libs >= 2) return false; } }
      s0 = b.next[s0];
    } while (s0 !== q);
  }
  return libs < 2 && size >= 3;
}
function chooseMove(b, rng) {
  const c = b.toMove, col = b.color, d = b.dirs;
  const last = b.last;
  if (last > 0 && col[last] === 3 - c) {
    if (b.liberties(last, 2) === 1 && b.isLegal(b.lib, c) && rng() < 0.9) return b.lib;
    for (let k = 0; k < 4; k++) {
      const q = last + d[k];
      if (col[q] !== c) continue;
      if (b.liberties(q, 2) !== 1) continue;
      const l2 = b.lib;
      if (b.isLegal(l2, c) && rng() < 0.8) {
        let free = 0;
        for (let j = 0; j < 4; j++) if (col[l2 + d[j]] === EMPTY) free++;
        if (free >= 2) return l2;
      }
    }
    // local reply: one of the 8 points around the last move
    if (b.n >= 13 && rng() < 0.5) {
      const M = b.M, ring = [1, -1, M, -M, M + 1, M - 1, -M + 1, -M - 1], o = (rng() * 8) | 0;
      for (let k = 0; k < 8; k++) {
        const p = last + ring[(o + k) & 7];
        if (col[p] === EMPTY && !b.eyeLike(p, c) && b.isLegal(p, c) && !selfAtari(b, p, c)) return p;
      }
    }
  }
  const ne = b.ne;
  if (!ne) return PASS;
  const start = (rng() * ne) | 0, careful = b.n >= 13;
  for (let i = 0; i < ne; i++) {
    const p = b.empt[(start + i) % ne];
    if (!b.eyeLike(p, c) && b.isLegal(p, c) && !(careful && selfAtari(b, p, c))) return p;
  }
  for (let i = 0; i < ne; i++) { const p = b.empt[(start + i) % ne]; if (!b.eyeLike(p, c) && b.isLegal(p, c)) return p; }
  return PASS;
}
// Plays to the end; returns final area margin (black - white - komi) and fills `firstMove`
// bookkeeping via the optional callback.
function playout(b, rng, komi, onMove) {
  const limit = b.n * b.n * 3;
  for (let m = 0; m < limit && b.passes < 2; m++) {
    const p = chooseMove(b, rng);
    if (onMove && p !== PASS) onMove(p, b.toMove);
    b.play(p);
  }
  return quickScore(b, komi);
}
function quickScore(b, komi) {
  const col = b.color, d = b.dirs;
  let s = 0;
  for (let y = 0; y < b.n; y++) for (let x = 0; x < b.n; x++) {
    const p = (y + 1) * b.M + x + 1, v = col[p];
    if (v === BLACK) s++;
    else if (v === WHITE) s--;
    else { let bl = 0, wh = 0; for (let k = 0; k < 4; k++) { const q = col[p + d[k]]; if (q === BLACK) bl++; else if (q === WHITE) wh++; } if (bl && !wh) s++; else if (wh && !bl) s--; }
  }
  return s - komi;
}
function addOwnership(b, own) {
  const col = b.color, d = b.dirs;
  for (let y = 0; y < b.n; y++) for (let x = 0; x < b.n; x++) {
    const p = (y + 1) * b.M + x + 1, v = col[p];
    let o = 0;
    if (v === BLACK) o = 1; else if (v === WHITE) o = -1;
    else { let bl = 0, wh = 0; for (let k = 0; k < 4; k++) { const q = col[p + d[k]]; if (q === BLACK) bl++; else if (q === WHITE) wh++; } o = bl && !wh ? 1 : wh && !bl ? -1 : 0; }
    own[p] += o;
  }
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

// Average final ownership (+1 black … -1 white) of each point over random playouts.
export function ownership(b0, rng, { ms = 200, playouts = 400, komi = 6.5 } = {}) {
  const own = new Float64Array(b0.color.length), b = b0.clone();
  const t0 = now();
  let k = 0;
  for (; k < playouts && (k < 24 || now() - t0 < ms); k++) { b.copyFrom(b0); b.passes = 0; playout(b, rng, komi); addOwnership(b, own); }
  for (let i = 0; i < own.length; i++) own[i] /= Math.max(1, k);
  return own;
}
// Groups whose stones mostly end up owned by the opponent are suggested as dead.
export function suggestDead(b, own) {
  const dead = new Set(), seen = new Set();
  for (const p of b.points()) {
    const v = b.color[p];
    if ((v !== BLACK && v !== WHITE) || seen.has(p)) continue;
    const g = b.groupStones(p);
    g.forEach((s) => seen.add(s));
    const avg = g.reduce((a, s) => a + own[s], 0) / g.length;
    if ((v === BLACK && avg < -0.3) || (v === WHITE && avg > 0.3)) g.forEach((s) => dead.add(s));
  }
  return dead;
}

/* ------------------------------------------------------------ computer player */
// Candidate moves for the root: legal, never inside one of our own true eyes.
export function candidates(b, c = b.toMove) {
  return b.legalMoves(c).filter((p) => !b.trueEye(p, c));
}

// Heuristic prior (0..1) for playing p as c: urgent tactics (captures, escapes from atari) first,
// then shape near the last move and the 3rd/4th lines in the opening; edge crawls and
// self-ataris low. Used to seed MCTS statistics and to prune the root on 13×13 / 19×19.
export function prior(b, p, c, last = b.last) {
  const n = b.n, M = b.M, col = b.color, d = b.dirs;
  const x = (p % M) - 1, y = ((p / M) | 0) - 1;
  const line = Math.min(x, y, n - 1 - x, n - 1 - y); // 0 = edge
  const stones = n * n - b.ne;
  const opening = stones < n * n * 0.12;
  let v = 0.45;
  if (n >= 13) {
    if (line === 0) v = opening ? 0.08 : 0.25;
    else if (line === 1) v = opening ? 0.22 : 0.38;
    else if (line === 2 || line === 3) v = opening ? 0.62 : 0.48;
    else v = opening ? 0.42 : 0.45;
  } else if (line === 0) v = 0.3;
  // tactics
  for (let k = 0; k < 4; k++) {
    const q = p + d[k], v2 = col[q];
    if (v2 === 3 - c) { const L = b.liberties(q, 3); if (L === 1) v = Math.max(v, 0.92); else if (L === 2) v = Math.max(v, 0.6); }
    else if (v2 === c) { if (b.liberties(q, 2) === 1) v = Math.max(v, 0.85); }
  }
  // near the last move (and near any stone at all on big boards: empty-area tenuki is rarer)
  if (last > 0) {
    const lx = (last % M) - 1, ly = ((last / M) | 0) - 1, dist = Math.abs(lx - x) + Math.abs(ly - y);
    if (dist <= 2) v += 0.12; else if (dist <= 3) v += 0.05;
  }
  if (n >= 13 && !opening) {
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
      const q = (yy + 1) * M + xx + 1;
      if (col[q] === BLACK || col[q] === WHITE) { near = true; break; }
    }
    if (!near) v -= 0.1;
  }
  if (selfAtari(b, p, c)) v = Math.min(v, 0.08);
  return Math.max(0.02, Math.min(0.97, v));
}

// MCTS (UCT + RAVE) with heuristic priors (virtual wins), root pruning on big boards and
// pattern-aware light playouts. Returns { move, winrate, ownership, sims }.
// opts: { ms, playouts, komi }
export function think(b0, rng, { ms = 250, playouts = 1e9, komi = 6.5 } = {}) {
  const me = b0.toMove;
  let rootMoves = candidates(b0, me);
  if (!rootMoves.length) return { move: PASS, winrate: 0.5, ownership: null, sims: 0 };
  const PRIOR_N = b0.n >= 13 ? 12 : 6;
  const big = b0.n >= 13;
  // root: score every candidate, keep the best ones on big boards (always keep urgent tactics)
  let rootPri = rootMoves.map((p) => prior(b0, p, me));
  if (big) {
    const keep = b0.n >= 19 ? 48 : 36;
    if (rootMoves.length > keep) {
      const idx = rootMoves.map((_, i) => i).sort((a, c) => rootPri[c] - rootPri[a]);
      const sel = idx.filter((i, k) => k < keep || rootPri[i] >= 0.8);
      rootMoves = sel.map((i) => rootMoves[i]); rootPri = sel.map((i) => rootPri[i]);
    }
  }
  const mk = (moves, pri) => {
    const k = moves.length, nd = { moves, N: new Float32Array(k), W: new Float32Array(k), AN: new Float32Array(k), AW: new Float32Array(k), kids: new Array(k).fill(null), visits: 0 };
    if (pri) for (let j = 0; j < k; j++) { nd.N[j] = PRIOR_N; nd.W[j] = PRIOR_N * pri[j]; nd.visits += PRIOR_N; }
    return nd;
  };
  const root = mk(rootMoves, rootPri);
  const S = b0.color.length;
  const firstT = new Int32Array(S), firstC = new Int8Array(S), own = new Float64Array(S);
  const b = b0.clone();
  const path = [], idx = [], movers = [];
  const RB = 400;
  const t0 = now();
  let sims = 0, depth = 0;
  const onMove = (p, c) => { if (!firstC[p]) { firstC[p] = c; firstT[p] = depth; } depth++; };
  while (sims < playouts && (sims < 16 || ((sims & 7) !== 0 || now() - t0 < ms))) {
    sims++;
    b.copyFrom(b0); b.passes = 0;
    firstC.fill(0); depth = 0;
    path.length = 0; idx.length = 0; movers.length = 0;
    let node = root;
    while (node) {
      const k = node.moves.length, lv = Math.log(node.visits + 1);
      let best = -1, bv = -1;
      for (let j = 0; j < k; j++) {
        const n1 = node.N[j], an = node.AN[j];
        const q = n1 ? node.W[j] / n1 : 0.5, aq = an ? node.AW[j] / an : 0.5;
        const beta = an / (an + n1 + (an * n1) / RB + 1e-9);
        const v = (1 - beta) * q + beta * aq + 0.3 * Math.sqrt(lv / (n1 + 1)) + rng() * 1e-6;
        if (v > bv) { bv = v; best = j; }
      }
      if (best < 0) break;
      const mv = node.moves[best], c = b.toMove;
      if (!b.isLegal(mv, c)) { node.N[best] += 1; break; } // (a stale child after a capture; rare)
      path.push(node); idx.push(best); movers.push(c);
      onMove(mv, c); b.play(mv);
      if (!node.kids[best]) {
        if (node.N[best] >= (big ? PRIOR_N + 4 : 3)) {
          const ms2 = [], pr2 = [], tm = b.toMove;
          for (let i = 0; i < b.ne; i++) { const p = b.empt[i]; if (!b.eyeLike(p, tm) && b.isLegal(p)) ms2.push(p); }
          if (ms2.length) {
            let mvz = ms2, pz = ms2.map((p) => prior(b, p, tm));
            if (big && mvz.length > 30) {
              const o = mvz.map((_, i) => i).sort((a, c2) => pz[c2] - pz[a]).slice(0, 30);
              mvz = o.map((i) => ms2[i]); pz = o.map((i) => pz[i]);
            }
            node.kids[best] = mk(mvz, pz);
          }
        }
        break;
      }
      node = node.kids[best];
    }
    const margin = playout(b, rng, komi, onMove);
    addOwnership(b, own);
    const winner = margin > 0 ? BLACK : WHITE;
    for (let dd = path.length - 1; dd >= 0; dd--) {
      const nd = path[dd], j = idx[dd], m = movers[dd], win = winner === m ? 1 : 0;
      nd.visits++; nd.N[j]++; nd.W[j] += win;
      for (let q = 0; q < nd.moves.length; q++) { const p = nd.moves[q]; if (firstC[p] === m && firstT[p] >= dd) { nd.AN[q]++; nd.AW[q] += win; } }
    }
  }
  let best = 0;
  for (let j = 1; j < root.moves.length; j++) if (root.N[j] > root.N[best]) best = j;
  for (let i = 0; i < S; i++) own[i] /= sims;
  const realN = root.N[best] - PRIOR_N, realW = root.W[best] - PRIOR_N * rootPri[best];
  return { move: root.moves[best], winrate: realN > 0 ? realW / realN : 0.5, ownership: own, sims };
}

// Decide a move for the side to move. level 0 easy, 1 normal, 2 hard.
// Passes when nothing is left to gain or when the opponent passed and we are ahead.
export function aiMove(b, rng, level = 1, { komi = 6.5, ms } = {}) {
  const me = b.toMove;
  const cands = candidates(b, me);
  if (!cands.length) return PASS;
  const budget = ms ?? thinkTime(b.n, level);
  const res = think(b, rng, { ms: budget, komi, playouts: level === 0 ? 120 : 1e9 });
  const own = res.ownership;
  const sign = me === BLACK ? 1 : -1;
  // settled board: every empty point clearly owned → nothing to gain
  let settled = true;
  for (const p of cands) if (Math.abs(own[p]) < 0.8) { settled = false; break; }
  const est = score(b, komi, suggestDead(b, own)).margin * sign;
  if (b.passes > 0 && (est > 0 || settled)) return PASS;
  if (settled && est > 0) return PASS;
  if (res.winrate < 0.02 && settled) return PASS;
  if (level === 0 && rng() < 0.3) {
    // easy: sometimes play a plausible but unpolished move (not on settled points)
    const open = cands.filter((p) => Math.abs(own[p]) < 0.7);
    if (open.length) return open[(rng() * open.length) | 0];
  }
  return res.move;
}

// Thinking time (ms) per move by board size and level (the worker keeps the board responsive).
export function thinkTime(n, level) {
  const t = n >= 19 ? [450, 1500, 3000] : n >= 13 ? [350, 1200, 2400] : [200, 700, 1400];
  return t[Math.max(0, Math.min(2, level))];
}

// Entry points for the shared worker (lib/worker.js): plain data in, plain data out.
export const workerApi = {
  aiMove(n, handicap, moves, seed, level, { komi = 6.5, ms } = {}) {
    const b = replay(n, handicap, moves);
    if (!b) return PASS;
    return aiMove(b, mulberry(seed), level, { komi, ms });
  },
  deadStones(n, handicap, moves, seed, { komi = 6.5, ms = 400, playouts = 800 } = {}) {
    const b = replay(n, handicap, moves);
    if (!b) return [];
    return [...suggestDead(b, ownership(b, mulberry(seed), { ms, playouts, komi }))];
  },
};
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
