// Riverrun (backgammon rules) — pure logic + heuristic AI. No DOM.
//
// Position: { pts: number[24], bar: [n0, n1], off: [n0, n1] }
//   pts[i] > 0 → that many player-0 checkers on point i, < 0 → player-1 checkers.
//   Player 0 moves from high indices to low (home board = 0..5, bears off below 0).
//   Player 1 moves from low to high (home board = 18..23, bears off above 23).
// Moves: { from, to, die, hit } with absolute point indices; from === BAR enters from
// the bar, to === OFF bears a checker off.
export const BAR = 24, OFF = -1, CHECKERS = 15;

// Relative index: 0 = the player's own 1-point, 23 = their 24-point. (An involution.)
export const rel = (p, i) => (p === 0 ? i : 23 - i);
export const abs = rel;
const sign = (p) => (p === 0 ? 1 : -1);
export const ownAt = (s, p, i) => (p === 0 ? Math.max(0, s.pts[i]) : Math.max(0, -s.pts[i]));
export const oppAt = (s, p, i) => ownAt(s, 1 - p, i);

export function newPosition() {
  const pts = Array(24).fill(0);
  pts[23] = 2; pts[12] = 5; pts[7] = 3; pts[5] = 5;
  pts[0] = -2; pts[11] = -5; pts[16] = -3; pts[18] = -5;
  return { pts, bar: [0, 0], off: [0, 0] };
}
export const clonePos = (s) => ({ pts: s.pts.slice(), bar: s.bar.slice(), off: s.off.slice() });
export const posKey = (s) => s.pts.join(",") + "|" + s.bar.join(",") + "|" + s.off.join(",");

export function allHome(s, p) {
  if (s.bar[p]) return false;
  for (let r = 6; r < 24; r++) if (ownAt(s, p, abs(p, r))) return false;
  return true;
}

// A single legal checker move (ignoring the use-both-dice rule) or null.
export function singleMove(s, p, from, d) {
  if (s.bar[p] > 0 && from !== BAR) return null;
  if (from === BAR ? s.bar[p] === 0 : ownAt(s, p, from) === 0) return null;
  const r = from === BAR ? 24 : rel(p, from);
  const tr = r - d;
  if (tr >= 0) {
    const ti = abs(p, tr), o = oppAt(s, p, ti);
    if (o >= 2) return null;
    return { from, to: ti, die: d, hit: o === 1 };
  }
  if (from === BAR || !allHome(s, p)) return null;
  if (tr < -1) for (let r2 = r + 1; r2 < 6; r2++) if (ownAt(s, p, abs(p, r2))) return null;
  return { from, to: OFF, die: d, hit: false };
}

export function applyMove(s, p, m) {
  const n = clonePos(s), sg = sign(p);
  if (m.from === BAR) n.bar[p]--; else n.pts[m.from] -= sg;
  if (m.to === OFF) n.off[p]++;
  else {
    if (m.hit) { n.pts[m.to] = 0; n.bar[1 - p]++; }
    n.pts[m.to] += sg;
  }
  return n;
}

function sources(s, p) {
  if (s.bar[p]) return [BAR];
  const out = [];
  for (let i = 0; i < 24; i++) if (ownAt(s, p, i)) out.push(i);
  return out;
}

// Every legal full move sequence for the roll: [{ moves, state }]. Applies the rules
// "use as many dice as possible" and "if only one die can be used, use the larger".
// Different orders reaching the same position are all kept (so any order can be played).
export function sequences(s, p, dice) {
  const [a, b] = dice;
  const orders = a === b ? [[a, a, a, a]] : [[a, b], [b, a]];
  const out = [];
  const rec = (st, rem, moves) => {
    let any = false;
    if (rem.length) {
      const d = rem[0], seen = new Set();
      for (const f of sources(st, p)) {
        const m = singleMove(st, p, f, d);
        if (!m) continue;
        const k = m.from + ":" + m.to;
        if (seen.has(k)) continue;
        seen.add(k);
        any = true;
        rec(applyMove(st, p, m), rem.slice(1), moves.concat([m]));
      }
    }
    if (!any) out.push({ moves, state: st });
  };
  for (const o of orders) rec(s, o, []);
  let max = 0;
  for (const q of out) max = Math.max(max, q.moves.length);
  let res = out.filter((q) => q.moves.length === max);
  if (a !== b && max === 1) {
    const big = Math.max(a, b);
    if (res.some((q) => q.moves[0].die === big)) res = res.filter((q) => q.moves[0].die === big);
  }
  // drop exact duplicates (same moves in the same order)
  const seen = new Set();
  return res.filter((q) => { const k = q.moves.map((m) => m.from + ">" + m.to + "/" + m.die).join(" "); if (seen.has(k)) return false; seen.add(k); return true; });
}

// Unique resulting positions (for the AI).
export function uniqueSequences(seqs) {
  const map = new Map();
  for (const q of seqs) { const k = posKey(q.state); if (!map.has(k)) map.set(k, q); }
  return [...map.values()];
}

const sameMove = (x, y) => x.from === y.from && x.to === y.to && x.die === y.die;
// Sequences still possible after `prefix` moves were played this turn.
export const remaining = (seqs, prefix) => seqs.filter((q) => prefix.every((m, i) => q.moves[i] && sameMove(q.moves[i], m)));
// Legal next single moves given the already-played prefix.
export function nextMoves(seqs, prefix) {
  const out = [], seen = new Set();
  for (const q of remaining(seqs, prefix)) {
    const m = q.moves[prefix.length];
    if (!m) continue;
    const k = m.from + ":" + m.to + ":" + m.die;
    if (!seen.has(k)) { seen.add(k); out.push(m); }
  }
  return out;
}

export function pips(s, p) {
  let n = s.bar[p] * 25;
  for (let i = 0; i < 24; i++) { const c = ownAt(s, p, i); if (c) n += c * (rel(p, i) + 1); }
  return n;
}
export const winnerOf = (s) => (s.off[0] >= CHECKERS ? 0 : s.off[1] >= CHECKERS ? 1 : -1);
// 1 = single game, 2 = gammon (loser bore off nothing), 3 = backgammon (…and still has a
// checker on the bar or in the winner's home board).
export function resultKind(s, w) {
  const l = 1 - w;
  if (s.off[l] > 0) return 1;
  if (s.bar[l] > 0) return 3;
  for (let r = 0; r < 6; r++) if (ownAt(s, l, abs(w, r))) return 3;
  return 2;
}

export function contact(s) {
  let max0 = s.bar[0] ? 24 : -1, min1 = s.bar[1] ? -1 : 24;
  for (let i = 0; i < 24; i++) { if (s.pts[i] > 0) max0 = Math.max(max0, i); if (s.pts[i] < 0) min1 = Math.min(min1, i); }
  return max0 > min1;
}

/* ------------------------------------------------------------------ AI */
// Direct hit chances out of 36 by distance (ignoring blocks).
const HIT = [0, 11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 2, 3, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1];
const PV = [0.4, 0.9, 1.4, 2.4, 3.1, 2.8, 2.4, 1.4, 1, 1, 0.9, 0.8, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.7, 1.2, 1.5, 1.2, 0.8, 0.6];

// Static evaluation from player p's point of view (roughly in pip units).
export function evaluate(s, p) {
  const q = 1 - p;
  const w = winnerOf(s);
  if (w >= 0) return (w === p ? 1 : -1) * (1000 + resultKind(s, w) * 200);
  const race = pips(s, q) - pips(s, p);
  if (!contact(s)) {
    let v = race * 1.2 + (s.off[p] - s.off[q]) * 1.5;
    // smooth bear-in: penalise piling high on one home point / gaps
    for (const pl of [p, q]) {
      let pen = 0;
      for (let r = 0; r < 6; r++) { const c = ownAt(s, pl, abs(pl, r)); if (c > 3) pen += (c - 3) * 0.4; }
      v += pl === p ? -pen : pen;
    }
    return v;
  }
  return race + side(s, p) - side(s, q);
}
function side(s, p) {
  const q = 1 - p;
  let v = 0, run = 0, best = 0, homePts = 0;
  // opponent checker positions expressed in OUR relative frame (they move upward there)
  const oppRel = [];
  if (s.bar[q]) oppRel.push(-1);
  for (let i = 0; i < 24; i++) if (oppAt(s, p, i)) oppRel.push(rel(p, i));
  const oppMax = oppRel.length ? Math.max(...oppRel) : -2;
  for (let r = 0; r < 24; r++) {
    const i = abs(p, r), c = ownAt(s, p, i);
    if (c >= 2) {
      v += PV[r] * 2.2;
      if (r < 6) homePts++;
      if (r < 18) { run++; best = Math.max(best, run); } else run = 0;
      if (c > 4) v -= (c - 4) * 0.5;
    } else {
      run = 0;
      if (c === 1) {
        // a blot: count opponent shots from behind it (opponent checkers at lower relative index)
        let shots = 0;
        const dists = new Set();
        for (const o of oppRel) { const d = r - o; if (d > 0 && d <= 24) dists.add(d); }
        for (const d of dists) shots += HIT[d] || 0;
        shots = Math.min(30, shots);
        if (shots) v -= (shots / 36) * (24 - r + 8) * (r < oppMax ? 1 : 0.4);
      }
    }
  }
  v += best >= 3 ? best * best * 0.9 : 0;
  v += s.bar[q] * (3 + homePts * homePts * 0.6);
  // stragglers left deep while the opponent builds a board
  let back = 0;
  for (let r = 18; r < 24; r++) back += ownAt(s, p, abs(p, r));
  v -= back * 0.5;
  return v;
}

export const ROLLS = (() => { const out = []; for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) out.push([a, b, a === b ? 1 : 2]); return out; })();

// Pick a full move sequence for player p. level 0 easy, 1 normal, 2 hard.
// Returns one entry of sequences(s, p, dice) (moves may be empty when nothing is legal).
export function chooseSequence(s, p, dice, level = 1, rng = Math.random, budgetMs = 250) {
  const all = sequences(s, p, dice);
  const uniq = uniqueSequences(all);
  if (uniq.length <= 1) return uniq[0] || all[0];
  if (level === 0 && rng() < 0.2) return uniq[Math.floor(rng() * uniq.length)];
  const noise = [14, 3, 0][level] ?? 3;
  const scored = uniq.map((q) => ({ q, v: evaluate(q.state, p) + (noise ? (rng() - 0.5) * 2 * noise : 0) }));
  scored.sort((x, y) => y.v - x.v);
  if (level >= 2) {
    const t0 = Date.now();
    const top = scored.slice(0, 5);
    let done = 0;
    for (const c of top) {
      if (Date.now() - t0 > budgetMs) break;
      // expected value after the opponent's best reply, over all 21 rolls
      let sum = 0, wsum = 0, aborted = false;
      for (const [a, b, wgt] of ROLLS) {
        if (Date.now() - t0 > budgetMs) { aborted = true; break; }
        const rep = uniqueSequences(sequences(c.q.state, 1 - p, [a, b]));
        let bestOpp = -Infinity;
        for (const r of rep) { const ev = evaluate(r.state, 1 - p); if (ev > bestOpp) bestOpp = ev; }
        sum += -bestOpp * wgt; wsum += wgt;
      }
      if (aborted) break;
      c.v2 = sum / wsum; done++;
    }
    if (done >= 2) {
      const ranked = top.slice(0, done).sort((x, y) => y.v2 - x.v2);
      return ranked[0].q;
    }
  }
  return scored[0].q;
}

// Rough chance (0..1) that p wins from here with p to roll.
export function winChance(s, p) {
  const w = winnerOf(s);
  if (w >= 0) return w === p ? 1 : 0;
  if (!contact(s)) {
    const a = pips(s, p), b = pips(s, 1 - p);
    const lead = b - a + 4; // being on roll is worth about 4 pips
    return 1 / (1 + Math.exp(-lead / Math.max(4, Math.sqrt(a + b) * 0.9)));
  }
  return 1 / (1 + Math.exp(-evaluate(s, p) / 22));
}
// Doubling-cube decisions for the computer.
export const shouldDouble = (s, p, level = 1) => { const c = winChance(s, p); return c > [0.8, 0.7, 0.68][level] && c < 0.97; };
export const shouldTake = (s, p, level = 1) => winChance(s, p) >= [0.15, 0.24, 0.26][level];

// Plays a whole game between two computer players (used by tests). Returns { winner, kind, turns }.
export function selfPlay(rng, levels = [1, 1], maxTurns = 2000) {
  let s = newPosition(), p = rng() < 0.5 ? 0 : 1, turns = 0;
  while (winnerOf(s) < 0 && turns < maxTurns) {
    const dice = [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
    const q = chooseSequence(s, p, dice, levels[p], rng, 30);
    s = q.state; p = 1 - p; turns++;
  }
  const w = winnerOf(s);
  return { winner: w, kind: w >= 0 ? resultKind(s, w) : 0, turns, state: s };
}
