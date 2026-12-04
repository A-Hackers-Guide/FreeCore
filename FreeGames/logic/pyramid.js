// Pyramid solitaire rules + solver — pure logic, no DOM.
// 28 cards form a 7-row pyramid; the other 24 are the stock. Remove pairs of
// uncovered cards whose ranks total 13 (J=11, Q=12, K=13 so Kings go alone).
// The top of the waste can pair with a pyramid card. Draw one card at a time;
// the stock may be gone through `passes` times in total (1–3).
// state: { pyr: [card|null ×28], stock: [card] (top = last), waste: [card] (top = last),
//          passes, pass (0-based count of the current pass), score, moves, removed }
import { shuffled } from "./cards.js";

export const ROWS = 7, N = 28;
export const idxOf = (r, i) => (r * (r + 1)) / 2 + i;
export const rowOf = (k) => { let r = 0; while (idxOf(r + 1, 0) <= k) r++; return r; };
export const posOf = (k) => { const r = rowOf(k); return [r, k - idxOf(r, 0)]; };
// Children (the two cards covering k from below).
export const KIDS = Array.from({ length: N }, (_, k) => { const [r, i] = posOf(k); return r === ROWS - 1 ? [] : [idxOf(r + 1, i), idxOf(r + 1, i + 1)]; });
// UP[k] = bitmask of every position k covers, directly or not (all cards above it).
export const UP = (() => {
  const up = new Array(N).fill(0);
  for (let k = 0; k < N; k++) for (let a = 0; a < N; a++) if (a !== k && covers(k, a)) up[k] |= 1 << a;
  function covers(k, a) { // does k (lower) cover a (higher)? a covers-chain down to k
    const [rk, ik] = posOf(k), [ra, ia] = posOf(a);
    return ra < rk && ik - ia >= 0 && ik - ia <= rk - ra;
  }
  return up;
})();

export const cloneState = (s) => JSON.parse(JSON.stringify(s));
export function dealFromDeck(deck, passes = 3) {
  const d = deck.map((c) => ({ s: c.s, r: c.r, up: true }));
  return { pyr: d.slice(0, N), stock: d.slice(N).map((c) => ({ ...c, up: false })), waste: [], passes, pass: 0, score: 0, moves: 0, removed: 0 };
}
export const exposed = (s, k) => s.pyr[k] != null && KIDS[k].every((c) => s.pyr[c] == null);
export const cleared = (s) => s.pyr.every((c) => c == null);
export const isWon = cleared;
// Selectable things: { t: "pyr", k } | { t: "waste" }.
export function cardAt(s, ref) { return ref.t === "pyr" ? s.pyr[ref.k] : ref.t === "waste" ? s.waste[s.waste.length - 1] || null : null; }
export function selectable(s, ref) { return ref.t === "pyr" ? exposed(s, ref.k) : ref.t === "waste" ? s.waste.length > 0 : false; }
export const pairs = (a, b) => a && b && a.r + b.r === 13;
const same = (a, b) => a.t === b.t && (a.k ?? -1) === (b.k ?? -1);
export const pyrPoints = (k) => 10 + (ROWS - 1 - rowOf(k)) * 5; // higher rows are worth more
export const WASTE_POINTS = 5;

function take(s, ref) {
  if (ref.t === "pyr") { const c = s.pyr[ref.k]; s.pyr[ref.k] = null; s.score += pyrPoints(ref.k); s.removed++; return c; }
  s.score += WASTE_POINTS; return s.waste.pop();
}
// Remove one King or a pair. Returns the removed cards (and clear bonus) or null.
export function remove(s, a, b = null) {
  if (!selectable(s, a)) return null;
  if (!b) {
    if (cardAt(s, a).r !== 13) return null;
    const c = take(s, a); s.moves++;
    return { cards: [c], bonus: finishBonus(s) };
  }
  if (same(a, b) || !selectable(s, b) || !pairs(cardAt(s, a), cardAt(s, b))) return null;
  const c1 = take(s, a), c2 = take(s, b); s.moves++;
  return { cards: [c1, c2], bonus: finishBonus(s) };
}
// Board-clear bonus: 500 + 20 per card still in stock/waste + 100 per unused pass.
export function clearBonus(s) { return 500 + (s.stock.length + s.waste.length) * 20 + (s.passes - 1 - s.pass) * 100; }
function finishBonus(s) { if (!cleared(s)) return 0; const b = clearBonus(s); s.score += b; return b; }
export const canDraw = (s) => s.stock.length > 0 || (s.waste.length > 0 && s.pass < s.passes - 1);
export function draw(s) {
  if (s.stock.length) { const c = s.stock.pop(); c.up = true; s.waste.push(c); s.moves++; return "draw"; }
  if (s.waste.length && s.pass < s.passes - 1) { s.stock = s.waste.reverse().map((c) => ({ ...c, up: false })); s.waste = []; s.pass++; s.moves++; return "recycle"; }
  return null;
}
// All removals available right now: kings first, then pairs.
export function removals(s) {
  const refs = [];
  for (let k = 0; k < N; k++) if (exposed(s, k)) refs.push({ t: "pyr", k });
  if (s.waste.length) refs.push({ t: "waste" });
  const out = [];
  for (const a of refs) if (cardAt(s, a).r === 13) out.push([a]);
  for (let i = 0; i < refs.length; i++) for (let j = i + 1; j < refs.length; j++) if (pairs(cardAt(s, refs[i]), cardAt(s, refs[j]))) out.push([refs[i], refs[j]]);
  return out;
}
export const stuck = (s) => !cleared(s) && !removals(s).length && !canDraw(s);

/* ------------------------------------------------------------- solver */
// Search over (pyramid mask, removed-stock mask, stock pointer, pass). The deck
// sequence D = stock cards in draw order; cards before `ptr` are in the waste.
// Returns { solved: true, moves: [...] } | { solved: false, exhausted } where each
// move is { kind: "remove", refs } | { kind: "draw" } in the game's terms.
export function solve(s, { maxNodes = 150000 } = {}) {
  const pyrR = s.pyr.map((c) => (c ? c.r : 0));
  let pm = 0; for (let k = 0; k < N; k++) if (pyrR[k]) pm |= 1 << k;
  // Draw order: the waste (bottom→top) was drawn already; then stock from its top (last) down.
  const D = [...s.waste.map((c) => c.r), ...s.stock.slice().reverse().map((c) => c.r)];
  const L = D.length, ptr0 = s.waste.length;
  const kidsMask = KIDS.map((ks) => ks.reduce((m, c) => m | (1 << c), 0));
  const seen = new Set();
  let nodes = 0, exhausted = true;
  const path = [];
  const isExp = (m, k) => (m >> k) & 1 && !(m & kidsMask[k]);
  // Rank counts left per rank (pyramid + deck), for a dead-end test.
  function dead(m, dm) {
    // A pyramid card whose every remaining partner lies above it (covered by it) can never go.
    for (let k = 0; k < N; k++) {
      if (!((m >> k) & 1)) continue;
      const r = pyrR[k]; if (r === 13) continue;
      const want = 13 - r;
      let ok = false;
      for (let j = 0; j < L && !ok; j++) if (!((dm >> j) & 1) && D[j] === want) ok = true;
      if (!ok) for (let a = 0; a < N && !ok; a++) if (a !== k && (m >> a) & 1 && pyrR[a] === want && !((UP[k] >> a) & 1) && !((UP[a] >> k) & 1)) ok = true;
      if (!ok) return true;
    }
    return false;
  }
  function wasteTop(dm, ptr) { for (let j = ptr - 1; j >= 0; j--) if (!((dm >> j) & 1)) return j; return -1; }
  function nextStock(dm, ptr) { for (let j = ptr; j < L; j++) if (!((dm >> j) & 1)) return j; return -1; }
  function rec(m, dm, ptr, pass) {
    if (m === 0) return true;
    if (++nodes > maxNodes) { exhausted = false; return false; }
    const key = m + ":" + dm + ":" + ptr + ":" + pass;
    if (seen.has(key)) return false;
    seen.add(key);
    if (dead(m, dm)) return false;
    const exp = [];
    for (let k = 0; k < N; k++) if (isExp(m, k)) exp.push(k);
    const wt = wasteTop(dm, ptr);
    // Kings are always safe to remove right away (forced move, no branching).
    for (const k of exp) if (pyrR[k] === 13) { path.push({ kind: "remove", refs: [{ t: "pyr", k }] }); if (rec(m & ~(1 << k), dm, ptr, pass)) return true; path.pop(); return false; }
    if (wt >= 0 && D[wt] === 13) { path.push({ kind: "remove", refs: [{ t: "waste" }] }); if (rec(m, dm | (1 << wt), ptr, pass)) return true; path.pop(); return false; }
    // Pyramid pairs (prefer lower rows' removal that opens most), then waste pairs.
    for (let i = 0; i < exp.length; i++) for (let j = i + 1; j < exp.length; j++) {
      const a = exp[i], b = exp[j];
      if (pyrR[a] + pyrR[b] !== 13) continue;
      path.push({ kind: "remove", refs: [{ t: "pyr", k: a }, { t: "pyr", k: b }] });
      if (rec(m & ~(1 << a) & ~(1 << b), dm, ptr, pass)) return true;
      path.pop();
    }
    if (wt >= 0) for (const k of exp) {
      if (pyrR[k] + D[wt] !== 13) continue;
      path.push({ kind: "remove", refs: [{ t: "pyr", k }, { t: "waste" }] });
      if (rec(m & ~(1 << k), dm | (1 << wt), ptr, pass)) return true;
      path.pop();
    }
    // Draw (or recycle).
    const ns = nextStock(dm, ptr);
    if (ns >= 0) { path.push({ kind: "draw" }); if (rec(m, dm, ns + 1, pass)) return true; path.pop(); }
    else if (pass < s.passes - 1 && wasteTop(dm, ptr) >= 0) { path.push({ kind: "draw" }); if (rec(m, dm, 0, pass + 1)) return true; path.pop(); }
    return false;
  }
  if (L > 30) return { solved: false, exhausted: false };
  // Normalise ptr: positions before ptr0 are waste.
  const ok = rec(pm, 0, ptr0, s.pass);
  return ok ? { solved: true, moves: path.slice(), nodes } : { solved: false, exhausted, nodes };
}
// Apply a solver move to a real state (used by tests and the in-game hint).
export function applyMove(s, mv) { return mv.kind === "draw" ? !!draw(s) : !!remove(s, mv.refs[0], mv.refs[1] || null); }

// A new deal. With `solvable`, reroll (deterministically) until the solver finds a
// solution, up to `tries` deals; node-capped so the same seed gives the same deal everywhere.
export function newDeal(rng, passes = 3, { solvable = true, tries = 10, maxNodes = 60000 } = {}) {
  let s = null;
  for (let t = 0; t < (solvable ? tries : 1); t++) {
    s = dealFromDeck(shuffled(rng), passes);
    if (!solvable) break;
    const r = solve(s, { maxNodes });
    if (r.solved) { s.solvable = true; return s; }
  }
  return s;
}
