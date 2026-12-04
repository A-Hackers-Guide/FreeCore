// Roll Call — five-dice scoring game: rules, scoring and an expected-value AI. No DOM.
// state = { n, players: [{ card: (number|null)[13], extra: number }], turn, round (0..12),
//           dice: [1..6 ×5], held: bool[5], rolls (0..3), over }
export const CATS = [
  { id: "ones", label: "Ones", up: 1 }, { id: "twos", label: "Twos", up: 2 }, { id: "threes", label: "Threes", up: 3 },
  { id: "fours", label: "Fours", up: 4 }, { id: "fives", label: "Fives", up: 5 }, { id: "sixes", label: "Sixes", up: 6 },
  { id: "three", label: "Three Alike" }, { id: "four", label: "Four Alike" }, { id: "full", label: "Full House" },
  { id: "small", label: "Small Run" }, { id: "big", label: "Big Run" }, { id: "five", label: "Five Alike" }, { id: "any", label: "Any Dice" },
];
export const NCAT = 13, FIVE = 11, BONUS_AT = 63, BONUS = 35, EXTRA_FIVE = 100;

export function counts(dice) { const c = [0, 0, 0, 0, 0, 0, 0]; for (const d of dice) c[d]++; return c; }
const sum = (dice) => dice.reduce((a, b) => a + b, 0);
const hasRun = (c, from, len) => { for (let f = from; f < from + len; f++) if (!c[f]) return false; return true; };

// Points dice would score in category cat.
export function scoreFor(cat, dice) {
  const c = counts(dice), mx = Math.max(...c);
  if (cat < 6) return c[cat + 1] * (cat + 1);
  switch (CATS[cat].id) {
    case "three": return mx >= 3 ? sum(dice) : 0;
    case "four": return mx >= 4 ? sum(dice) : 0;
    case "full": return c.includes(3) && c.includes(2) ? 25 : 0;
    case "small": return hasRun(c, 1, 4) || hasRun(c, 2, 4) || hasRun(c, 3, 4) ? 30 : 0;
    case "big": return hasRun(c, 1, 5) || hasRun(c, 2, 5) ? 40 : 0;
    case "five": return mx === 5 ? 50 : 0;
    default: return sum(dice);
  }
}
export const isFive = (dice) => dice.every((d) => d === dice[0]);

export function newGame(n = 1) {
  return { n, players: Array.from({ length: n }, () => ({ card: Array(NCAT).fill(null), extra: 0 })), turn: 0, round: 0, dice: [1, 2, 3, 4, 5], held: [false, false, false, false, false], rolls: 0, over: false };
}
export const clone = (s) => JSON.parse(JSON.stringify(s));

export const upperSum = (p) => p.card.slice(0, 6).reduce((a, v) => a + (v || 0), 0);
export const bonusOf = (p) => (upperSum(p) >= BONUS_AT ? BONUS : 0);
export const total = (p) => p.card.reduce((a, v) => a + (v || 0), 0) + bonusOf(p) + p.extra;
export const openCats = (p) => p.card.map((v, i) => (v == null ? i : -1)).filter((i) => i >= 0);

// Roll every die that isn't held. Draws 5 values per roll so seeded (daily) games give the same
// numbers for the same roll whatever is held.
export function roll(s, rng) {
  if (s.over || s.rolls >= 3) return false;
  if (s.rolls === 0) s.held = [false, false, false, false, false];
  for (let i = 0; i < 5; i++) { const v = 1 + Math.floor(rng() * 6); if (!s.held[i]) s.dice[i] = v; }
  s.rolls++;
  return true;
}
export function toggleHold(s, i) {
  if (s.over || s.rolls === 0 || s.rolls >= 3) return false;
  s.held[i] = !s.held[i];
  return true;
}
// Score the current dice in cat for the player to move, then pass the turn.
// Returns { points, extra, next } or null if not allowed.
export function scoreCat(s, cat) {
  const p = s.players[s.turn];
  if (s.over || s.rolls === 0 || cat < 0 || cat >= NCAT || p.card[cat] != null) return null;
  const points = scoreFor(cat, s.dice);
  let extra = 0;
  if (isFive(s.dice) && p.card[FIVE] === 50) { extra = EXTRA_FIVE; p.extra += extra; }
  p.card[cat] = points;
  s.turn = (s.turn + 1) % s.n;
  if (s.turn === 0) s.round++;
  s.rolls = 0; s.held = [false, false, false, false, false];
  if (s.round >= NCAT) s.over = true;
  return { points, extra };
}
export const totals = (s) => s.players.map(total);
export function winners(s) { const t = totals(s), best = Math.max(...t); return t.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0); }

/* ------------------------------------------------------------------ AI */
// Average scores of a strong player per box: scoring "above par" is good, below is a sacrifice.
const PAR = [2.1, 5.3, 8.6, 12.2, 15.7, 19.2, 21.7, 13.1, 22.6, 29.5, 32.7, 16.9, 22.0];
export function catValue(cat, dice, p) {
  const sc = scoreFor(cat, dice);
  let v = sc - PAR[cat];
  if (cat < 6) {
    const f = cat + 1, need = BONUS_AT - upperSum(p);
    if (need > 0) v += (sc - 3 * f) * 0.6; // toward the top bonus
    if (need > 0 && sc >= need) v += 12; // this secures the bonus
  }
  return v;
}
export function bestCat(dice, p) {
  let best = -1, bv = -Infinity;
  for (const c of openCats(p)) { const v = catValue(c, dice, p); if (v > bv) { bv = v; best = c; } }
  return { cat: best, value: bv + (isFive(dice) && p.card[FIVE] === 50 ? EXTRA_FIVE : 0) };
}
// Multisets of k dice as sorted arrays with their probabilities.
const OUT = [];
for (let k = 0; k <= 5; k++) {
  const list = [], fact = [1, 1, 2, 6, 24, 120];
  (function rec(arr, from) {
    if (arr.length === k) { const c = counts(arr); let w = fact[k]; for (let f = 1; f <= 6; f++) w /= fact[c[f]]; list.push({ d: arr.slice(), p: w / Math.pow(6, k) }); return; }
    for (let f = from; f <= 6; f++) { arr.push(f); rec(arr, f); arr.pop(); }
  })([], 1);
  OUT.push(list);
}
const key = (arr) => arr.slice().sort().join("");
function subsets(dice) { // distinct held multisets of dice → [{ key, mask }]
  const seen = new Map();
  for (let m = 0; m < 32; m++) { const h = []; for (let i = 0; i < 5; i++) if (m & (1 << i)) h.push(dice[i]); const k = key(h); if (!seen.has(k)) seen.set(k, { h, mask: m }); }
  return [...seen.values()];
}
// Expected-value tables for one player's card: exact best play for this turn's objective.
export function makePlanner(p) {
  const best = new Map(), E1 = new Map(), V1 = new Map(), E2 = new Map();
  const bestOf = (d) => { const k = key(d); if (!best.has(k)) best.set(k, bestCat(d, p).value); return best.get(k); };
  const e1 = (h) => { const k = key(h); if (E1.has(k)) return E1.get(k); let e = 0; for (const o of OUT[5 - h.length]) e += o.p * bestOf(h.concat(o.d)); E1.set(k, e); return e; };
  const v1 = (d) => { const k = key(d); if (V1.has(k)) return V1.get(k); let v = -Infinity; for (const { h } of subsets(d)) v = Math.max(v, e1(h)); V1.set(k, v); return v; };
  const e2 = (h) => { const k = key(h); if (E2.has(k)) return E2.get(k); let e = 0; for (const o of OUT[5 - h.length]) e += o.p * v1(h.concat(o.d)); E2.set(k, e); return e; };
  return {
    // → held mask to keep (31 = keep everything, i.e. stop rolling) for rollsLeft 1 or 2
    holds(dice, rollsLeft) {
      let bm = 31, bv = -Infinity;
      for (const { h, mask } of subsets(dice)) {
        const v = mask === 31 ? bestOf(dice) : rollsLeft >= 2 ? e2(h) : e1(h);
        if (v > bv + 1e-9 || (Math.abs(v - bv) <= 1e-9 && mask === 31)) { bv = v; bm = mask; }
      }
      return bm;
    },
  };
}
// One AI decision for the player to move: { type: "roll", held } or { type: "score", cat }.
export function aiStep(s, planner) {
  const p = s.players[s.turn];
  if (s.rolls === 0) return { type: "roll", held: [false, false, false, false, false] };
  if (s.rolls < 3) {
    const pl = planner || makePlanner(p);
    const m = pl.holds(s.dice, 3 - s.rolls);
    if (m !== 31) return { type: "roll", held: [0, 1, 2, 3, 4].map((i) => !!(m & (1 << i))) };
  }
  return { type: "score", cat: bestCat(s.dice, p).cat };
}
