// Fox & Hens — pure rules + AI. No DOM.
// Board: the 33-point cross (7×7 grid without the 2×2 corners). Lines join orthogonal
// neighbours, plus diagonals through every point whose x+y is even (the classic board).
// The hens start on the bottom 13 points and march "up" (y decreasing); the coop is the
// top arm (9 points). The fox starts in the coop.
// state = { hens: number[33] (0/1), fox, turn: "hens"|"fox", chain: bool, henMoves, caps }
export const MAX_HEN_MOVES = 80;
export const FOX_WINS_BELOW = 9;

export const PTS = [];
const IDX = new Map();
for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if ((x >= 2 && x <= 4) || (y >= 2 && y <= 4)) { IDX.set(x + "," + y, PTS.length); PTS.push({ x, y }); }
export const N = PTS.length; // 33
export const at = (x, y) => (IDX.has(x + "," + y) ? IDX.get(x + "," + y) : -1);
export const COOP = PTS.map((p, i) => (p.y <= 2 && p.x >= 2 && p.x <= 4 ? i : -1)).filter((i) => i >= 0);
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// edge(a, dir) → neighbour index or -1
export const NB = PTS.map((p) => DIRS8.map(([dx, dy]) => {
  if (dx && dy && (p.x + p.y) % 2) return -1;
  return at(p.x + dx, p.y + dy);
}));
export const adjacent = (a, b) => NB[a].includes(b);
// Jumps from a: [over, land] pairs along straight lines.
export const JUMPS = PTS.map((p, a) => DIRS8.map((d, k) => { const o = NB[a][k]; if (o < 0) return null; const l = NB[o][k]; return l < 0 ? null : [o, l]; }).filter(Boolean));

export function newGame() {
  const hens = new Array(N).fill(0);
  PTS.forEach((p, i) => { if (p.y >= 4) hens[i] = 1; });
  return { hens, fox: at(3, 2), turn: "hens", chain: false, henMoves: 0, caps: 0 };
}
export const clone = (s) => ({ ...s, hens: s.hens.slice() });
export const henCount = (s) => s.hens.reduce((a, b) => a + b, 0);
const empty = (s, i) => i >= 0 && !s.hens[i] && s.fox !== i;

export function henMoves(s) {
  const out = [];
  for (let a = 0; a < N; a++) {
    if (!s.hens[a]) continue;
    for (let k = 0; k < 8; k++) {
      const b = NB[a][k];
      if (b < 0 || !empty(s, b)) continue;
      const dy = DIRS8[k][1];
      if (dy > 0) continue; // never backwards
      out.push({ from: a, to: b });
    }
  }
  return out;
}
export function foxJumps(s, from = s.fox) {
  const out = [];
  for (const [o, l] of JUMPS[from]) if (s.hens[o] && empty(s, l)) out.push({ from, to: l, over: o });
  return out;
}
export function foxMoves(s) {
  const out = foxJumps(s);
  if (s.chain) return out.concat([{ stop: true }]);
  for (const b of NB[s.fox]) if (b >= 0 && empty(s, b)) out.push({ from: s.fox, to: b });
  return out;
}
export const legal = (s) => (s.turn === "hens" ? henMoves(s) : foxMoves(s));

// Apply one atomic action; returns a new state. After a jump with more jumps available the
// fox keeps the turn (chain) and may continue or stop.
export function apply(s0, m) {
  const s = clone(s0);
  if (s.turn === "hens") {
    s.hens[m.from] = 0; s.hens[m.to] = 1; s.henMoves++; s.turn = "fox"; s.chain = false;
    return s;
  }
  if (m.stop) { s.chain = false; s.turn = "hens"; return s; }
  s.fox = m.to;
  if (m.over != null) {
    s.hens[m.over] = 0; s.caps++;
    if (henCount(s) >= FOX_WINS_BELOW && foxJumps(s).length) { s.chain = true; return s; }
  }
  s.chain = false; s.turn = "hens";
  return s;
}
export function isLegal(s, m) {
  return legal(s).some((x) => (x.stop && m.stop) || (!x.stop && x.from === m.from && x.to === m.to));
}

// → null | "hens" | "fox", plus reason via winReason.
export function winner(s) {
  if (henCount(s) < FOX_WINS_BELOW) return "fox";
  if (COOP.every((i) => s.hens[i])) return "hens";
  if (s.turn === "fox" && !s.chain && !foxMoves(s).length) return "hens";
  if (s.turn === "hens" && !henMoves(s).length) return "fox";
  if (s.turn === "fox" && !s.chain && s.henMoves >= MAX_HEN_MOVES) return "fox";
  return null;
}
export function winReason(s) {
  const w = winner(s);
  if (!w) return "";
  if (henCount(s) < FOX_WINS_BELOW) return "The fox ate too many hens to be trapped.";
  if (w === "hens" && COOP.every((i) => s.hens[i])) return "The hens filled the coop.";
  if (w === "hens") return "The fox is trapped!";
  if (s.turn === "hens" && !henMoves(s).length) return "The hens are stuck.";
  return `The fox held out for ${MAX_HEN_MOVES} hen moves.`;
}

// All complete fox turns: arrays of atomic actions (steps, or jump chains ending anywhere).
export function foxTurns(s) {
  const out = [];
  if (s.turn !== "fox") return out;
  const rec = (st, seq) => {
    const js = foxJumps(st);
    for (const j of js) {
      const n = apply(st, j), q = seq.concat([j]);
      if (n.chain) { out.push({ seq: q.concat([{ stop: true }]), end: apply(n, { stop: true }) }); rec(n, q); }
      else out.push({ seq: q, end: n });
    }
  };
  if (s.chain) { out.push({ seq: [{ stop: true }], end: apply(s, { stop: true }) }); rec(s, []); return out; }
  rec(s, []);
  for (const b of NB[s.fox]) if (b >= 0 && empty(s, b)) { const m = { from: s.fox, to: b }; out.push({ seq: [m], end: apply(s, m) }); }
  return out;
}
export function turns(s) {
  if (s.turn === "fox") return foxTurns(s);
  return henMoves(s).map((m) => ({ seq: [m], end: apply(s, m) }));
}

/* ------------------------------------------------------------------ AI */
// Score from the fox's point of view.
function evaluate(s) {
  const n = henCount(s);
  let v = (13 - n) * 120;
  let mob = 0;
  for (const b of NB[s.fox]) if (b >= 0 && empty(s, b)) mob++;
  const threats = foxJumps(s).length;
  v += mob * 12 + threats * (s.turn === "fox" ? 70 : 25);
  // exposed hens: an empty point on one side of a line and an empty landing on the other
  let weak = 0;
  for (let h = 0; h < N; h++) {
    if (!s.hens[h]) continue;
    for (let k = 0; k < 8; k += 2) {
      const a = NB[h][k], b = NB[h][k + 1];
      if (a < 0 || b < 0) continue;
      if ((empty(s, a) || a === s.fox) && empty(s, b)) weak++;
      else if ((empty(s, b) || b === s.fox) && empty(s, a)) weak++;
    }
  }
  v += weak * 8;
  // hens like to advance and to stay together (supported hens can't be jumped)
  let adv = 0;
  for (let i = 0; i < N; i++) if (s.hens[i]) adv += 6 - PTS[i].y;
  v -= adv * 7;
  // fox likes room: count empty points reachable in two steps
  let room = 0;
  for (const b of NB[s.fox]) if (b >= 0 && empty(s, b)) for (const c of NB[b]) if (c >= 0 && empty(s, c)) room++;
  v += room * 3;
  v += s.henMoves * 1.2; // the clock favours the fox
  return v;
}
const WIN = 100000;
function search(s, depth, alpha, beta, ctr) {
  const w = winner(s);
  if (w) return (w === "fox" ? WIN : -WIN) + (w === "fox" ? depth : -depth);
  if (depth <= 0 || ctr.n > ctr.max) return evaluate(s);
  if ((++ctr.n & 255) === 0 && Date.now() > ctr.until) ctr.n = ctr.max + 1;
  const ts = turns(s);
  const fox = s.turn === "fox";
  order(ts, fox);
  if (fox) {
    let best = -Infinity;
    for (const t of ts) { const v = search(t.end, depth - 1, alpha, beta, ctr); if (v > best) best = v; if (best > alpha) alpha = best; if (alpha >= beta) break; }
    return best;
  }
  let best = Infinity;
  for (const t of ts) { const v = search(t.end, depth - 1, alpha, beta, ctr); if (v < best) best = v; if (best < beta) beta = best; if (alpha >= beta) break; }
  return best;
}
function order(ts, fox) {
  for (const t of ts) t.k = evaluate(t.end);
  ts.sort((a, b) => (fox ? b.k - a.k : a.k - b.k));
}
// Choose a complete turn for the side to move. level 0..2. Returns an array of atomic actions.
export function aiTurn(s, level = 1, rng = Math.random) {
  const ts = turns(s);
  if (!ts.length) return [];
  const fox = s.turn === "fox";
  if (level === 0 && rng() < 0.3) return ts[Math.floor(rng() * ts.length)].seq;
  const depth = [2, 4, 6][level] ?? 4;
  const max = [3000, 25000, 50000][level] ?? 25000;
  const noise = level === 0 ? 90 : level === 1 ? 6 : 0;
  const t0 = Date.now();
  let scored = ts.map((t) => ({ t, v: 0 }));
  for (let d = 1; d <= depth; d++) {
    const ctr = { n: 0, max, until: t0 + 380 };
    let bound = fox ? -Infinity : Infinity;
    const res = scored.map(({ t }) => {
      const v = fox ? search(t.end, d - 1, bound - noise - 1, Infinity, ctr) : search(t.end, d - 1, -Infinity, bound + noise + 1, ctr);
      bound = fox ? Math.max(bound, v) : Math.min(bound, v);
      return { t, v };
    });
    if (ctr.n > max && d > 1) break;
    scored = res;
    scored.sort((a, b) => (fox ? b.v - a.v : a.v - b.v));
    if (Math.abs(scored[0].v) > WIN / 2) break;
  }
  const best = scored[0].v;
  const pool = scored.filter((x) => Math.abs(x.v - best) <= noise);
  return pool[Math.floor(rng() * pool.length)].t.seq;
}
