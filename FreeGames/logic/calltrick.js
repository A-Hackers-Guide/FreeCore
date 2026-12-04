// Call & Trick (trick-taking with bids) — pure rules, scoring and computer players. No DOM.
// Four players, one 52-card deck. Each round deals `size` cards each and turns up the next card:
// its suit is trumps. Everyone calls how many tricks they will take; then the tricks are played
// (follow suit if you can; highest trump wins, else highest card of the suit led). Taking exactly
// your call scores 10 + the call; any other count scores nothing. The dealer may not make the
// calls add up to the number of tricks, so somebody always misses.
import { shuffled } from "./cards.js";

export const PLAYERS = 4;
export const LENGTHS = { short: [5, 4, 3, 2, 1, 2, 3, 4, 5], long: [8, 7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7, 8] };
export const rankValue = (c) => (c.r === 1 ? 14 : c.r); // aces high
export const sameCard = (a, b) => a && b && a.s === b.s && a.r === b.r;
const sortHand = (h) => h.sort((a, b) => a.s - b.s || rankValue(a) - rankValue(b));

export function newMatch(length = "short") {
  const rounds = LENGTHS[length] || LENGTHS.short;
  return { rounds, round: 0, dealer: 0, scores: [0, 0, 0, 0], history: [] };
}
// Deal round `m.round`. → round state.
export function deal(m, rng) {
  const size = m.rounds[m.round], deck = shuffled(rng);
  const hands = Array.from({ length: PLAYERS }, (_, p) => sortHand(deck.slice(p * size, p * size + size)));
  const turnup = deck[PLAYERS * size];
  const first = (m.dealer + 1) % PLAYERS;
  return { size, hands, turnup, trump: turnup.s, dealer: m.dealer, bids: [null, null, null, null], won: [0, 0, 0, 0],
    phase: "bid", turn: first, leader: first, trick: [], played: [], last: null };
}
// Calls the player to act may make (the dealer can't make the total equal the tricks available).
export function bidOptions(r) {
  const opts = [];
  const others = r.bids.reduce((a, b) => a + (b ?? 0), 0);
  const isDealer = r.turn === r.dealer;
  for (let b = 0; b <= r.size; b++) if (!(isDealer && others + b === r.size)) opts.push(b);
  return opts;
}
export function bid(r, n) {
  if (r.phase !== "bid" || !bidOptions(r).includes(n)) return false;
  r.bids[r.turn] = n;
  if (r.turn === r.dealer) { r.phase = "play"; r.turn = r.leader; }
  else r.turn = (r.turn + 1) % PLAYERS;
  return true;
}
export const ledSuit = (r) => (r.trick.length ? r.trick[0].c.s : null);
export function legal(r, p = r.turn) {
  const h = r.hands[p], led = ledSuit(r);
  if (led == null) return h.slice();
  const follow = h.filter((c) => c.s === led);
  return follow.length ? follow : h.slice();
}
// Who wins a list of plays [{p, c}] with trump suit t.
export function trickWinner(trick, t) {
  let best = trick[0];
  for (const x of trick.slice(1)) {
    const bt = best.c.s === t, xt = x.c.s === t;
    if (xt && !bt) best = x;
    else if (x.c.s === best.c.s && rankValue(x.c) > rankValue(best.c)) best = x;
  }
  return best.p;
}
// Play a card for the player whose turn it is. → { ok, trickDone, winner, roundDone }
export function play(r, c) {
  if (r.phase !== "play") return { ok: false };
  const p = r.turn, h = r.hands[p];
  const i = h.findIndex((x) => sameCard(x, c));
  if (i < 0 || !legal(r).some((x) => sameCard(x, c))) return { ok: false };
  h.splice(i, 1);
  r.trick.push({ p, c });
  r.played.push(c);
  if (r.trick.length < PLAYERS) { r.turn = (p + 1) % PLAYERS; return { ok: true }; }
  const w = trickWinner(r.trick, r.trump);
  r.won[w]++;
  r.last = { trick: r.trick, winner: w };
  r.trick = [];
  r.leader = r.turn = w;
  const roundDone = r.hands.every((x) => !x.length);
  if (roundDone) r.phase = "done";
  return { ok: true, trickDone: true, winner: w, roundDone };
}
export const roundPoints = (bidN, won) => (bidN === won ? 10 + bidN : 0);
// Score a finished round into the match and move the deal on. → points per player
export function finishRound(m, r) {
  const pts = r.bids.map((b, p) => roundPoints(b, r.won[p]));
  pts.forEach((v, p) => (m.scores[p] += v));
  m.history.push({ size: r.size, bids: r.bids.slice(), won: r.won.slice(), pts });
  m.round++;
  m.dealer = (m.dealer + 1) % PLAYERS;
  return pts;
}
export const matchOver = (m) => m.round >= m.rounds.length;
export function leaders(m) { const top = Math.max(...m.scores); return m.scores.map((s, p) => (s === top ? p : -1)).filter((p) => p >= 0); }

/* -------------------------------------------------------- computer players */
// Chance that a card takes a trick, roughly, given the hand size and trumps.
function cardStrength(c, r, hand) {
  const v = rankValue(c), t = r.trump, n = r.size;
  const suitLen = hand.filter((x) => x.s === c.s).length;
  if (c.s === t) return v >= 13 ? 0.95 : v >= 11 ? 0.7 : v >= 8 ? 0.45 + n * 0.02 : 0.2 + n * 0.03;
  if (v === 14) return suitLen <= 3 ? 0.85 : 0.6;
  if (v === 13) return suitLen <= 2 ? 0.55 : 0.35;
  if (v === 12 && n >= 6) return 0.2;
  // short side suits let trumps ruff later
  return 0;
}
export function aiBid(r, level, rng) {
  const p = r.turn, h = r.hands[p];
  let est = h.reduce((a, c) => a + cardStrength(c, r, h), 0);
  const trumps = h.filter((c) => c.s === r.trump).length;
  if (r.size >= 4) for (let s = 0; s < 4; s++) if (s !== r.trump && !h.some((c) => c.s === s) && trumps > 1) est += 0.5;
  if (level === 0) est += (rng() - 0.5) * 1.6;
  else if (level === 1) est += (rng() - 0.5) * 0.6;
  let want = Math.max(0, Math.min(r.size, Math.round(est)));
  const opts = bidOptions(r);
  if (!opts.includes(want)) want = opts.reduce((best, o) => (Math.abs(o - est) < Math.abs(best - est) ? o : best), opts[0]);
  return want;
}
// Would card c beat the current trick so far?
function beats(r, c) {
  if (!r.trick.length) return true;
  return trickWinner([...r.trick, { p: -1, c }], r.trump) === -1;
}
export function aiPlay(r, level, rng) {
  const p = r.turn, opts = legal(r);
  if (level === 0 && rng() < 0.35) return opts[Math.floor(rng() * opts.length)];
  const need = r.bids[p] - r.won[p];
  const tricksLeft = r.hands[p].length;
  const byLow = opts.slice().sort((a, b) => power(r, a) - power(r, b));
  const winners = byLow.filter((c) => beats(r, c)), losers = byLow.filter((c) => !beats(r, c));
  const lastToPlay = r.trick.length === PLAYERS - 1;
  if (need > 0) {
    if (!r.trick.length) {
      // lead the strongest card when every remaining trick is needed, otherwise a sure winner if any
      if (need >= tricksLeft) return byLow[byLow.length - 1];
      const sure = byLow.filter((c) => (c.s === r.trump && rankValue(c) >= 13) || rankValue(c) === 14);
      return sure.length ? sure[sure.length - 1] : level === 2 ? byLow[0] : byLow[byLow.length - 1];
    }
    if (winners.length) return lastToPlay || level < 2 ? winners[0] : winners[winners.length - 1]; // later players may still overtake: play the strongest
    return byLow[0];
  }
  // made the call already (or called nothing): duck — play the highest card that still loses, else dump the highest
  if (!r.trick.length) return byLow[0];
  if (losers.length) return losers[losers.length - 1];
  return lastToPlay ? byLow[byLow.length - 1] : byLow[0];
}
// Card power for sorting: trumps above everything else.
function power(r, c) { return (c.s === r.trump ? 100 : 0) + rankValue(c); }

export function validMatch(m) {
  return !!m && Array.isArray(m.rounds) && m.rounds.length && m.rounds.every((n) => Number.isInteger(n) && n >= 1 && n <= 12) &&
    Number.isInteger(m.round) && m.round >= 0 && m.round <= m.rounds.length && Array.isArray(m.scores) && m.scores.length === PLAYERS && Number.isInteger(m.dealer);
}
export function validRound(r) {
  if (!r || !Array.isArray(r.hands) || r.hands.length !== PLAYERS || !r.turnup || !["bid", "play", "done"].includes(r.phase)) return false;
  const all = [...r.hands.flat(), ...r.played, r.turnup];
  if (all.some((c) => !c || !Number.isInteger(c.s) || c.s < 0 || c.s > 3 || !Number.isInteger(c.r) || c.r < 1 || c.r > 13)) return false;
  return new Set(all.map((c) => c.s * 13 + c.r)).size === all.length;
}
