// Switch Eights — pure rules + AI for a crazy-eights style shedding game. No DOM.
// Cards come from logic/cards.js: { s: 0..3 (spade heart diamond club), r: 1..13 }.
// state = { n, hands[[card]], stock[card], discard[card], suit, turn, dir, pending, drew,
//           passes, over, winner, rules { twos, queens, aces }, seed, reshuffles, last }
import { shuffled } from "./cards.js";
import { mulberry32 } from "../lib/rng.js";

export const DEFAULT_RULES = { twos: true, queens: true, aces: false };
export const SUIT_NAMES = ["Spades", "Hearts", "Diamonds", "Clubs"];
export const handSize = (n) => (n <= 2 ? 7 : 5);
export const top = (st) => st.discard[st.discard.length - 1];
export const clone = (st) => JSON.parse(JSON.stringify(st));
export const cardPoints = (c) => (c.r === 8 ? 50 : c.r >= 11 ? 10 : c.r);
export const handPoints = (hand) => hand.reduce((a, c) => a + cardPoints(c), 0);

// Deal a round for n players. first = who plays first.
export function newRound(n, seed, rules = DEFAULT_RULES, first = 0) {
  const rng = mulberry32(seed >>> 0);
  const deck = shuffled(rng).map((c) => ({ s: c.s, r: c.r, up: true }));
  const hands = Array.from({ length: n }, () => []);
  for (let k = 0; k < handSize(n); k++) for (let p = 0; p < n; p++) hands[(first + p) % n].push(deck.pop());
  // Starter: never an eight (bury it and flip again).
  let starter = deck.pop();
  while (starter.r === 8) { deck.unshift(starter); starter = deck.pop(); }
  return { n, hands, stock: deck, discard: [starter], suit: starter.s, turn: first, dir: 1, pending: 0, drew: false, passes: 0, over: false, winner: -1, rules: { ...DEFAULT_RULES, ...rules }, seed: seed >>> 0, reshuffles: 0, last: null };
}

// Can card c be played now?
export function canPlay(st, c) {
  if (st.pending > 0) return st.rules.twos && c.r === 2;
  const t = top(st);
  return c.r === 8 || c.s === st.suit || c.r === t.r;
}
// Indices in the current player's hand that may be played.
export function legalPlays(st) {
  if (st.over) return [];
  const hand = st.hands[st.turn];
  if (st.drew) { const i = hand.length - 1; return i >= 0 && canPlay(st, hand[i]) ? [i] : []; }
  const out = [];
  hand.forEach((c, i) => { if (canPlay(st, c)) out.push(i); });
  return out;
}
export const stockLeft = (st) => st.stock.length + Math.max(0, st.discard.length - 1);
// Drawing is allowed before playing (or to take a pending penalty); passing only after drawing or with nothing left to draw.
export const canDraw = (st) => !st.over && !st.drew && stockLeft(st) > 0;
export const canPass = (st) => !st.over && (st.drew || (stockLeft(st) === 0 && !legalPlays(st).length));

// Turn the discard pile (minus its top card) into a fresh stock.
export function reshuffle(st) {
  if (st.stock.length || st.discard.length < 2) return false;
  const t = st.discard.pop();
  const rng = mulberry32((st.seed ^ Math.imul(++st.reshuffles, 2654435761)) >>> 0);
  const pile = st.discard;
  for (let i = pile.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pile[i], pile[j]] = [pile[j], pile[i]]; }
  st.stock = pile;
  st.discard = [t];
  return true;
}
function drawOne(st, p) {
  if (!st.stock.length) reshuffle(st);
  if (!st.stock.length) return null;
  const c = st.stock.pop();
  st.hands[p].push(c);
  return c;
}
export const nextSeat = (st, steps = 1) => (((st.turn + st.dir * steps) % st.n) + st.n) % st.n;
function advance(st, skip = 0) {
  st.turn = nextSeat(st, 1 + skip);
  st.drew = false;
}

// Current player draws. With a pending draw-two stack they take it all and the turn ends.
// Otherwise one card: if it can be played, the player may play it (or pass); if not, the turn ends.
// Returns { cards: [drawn], ended: bool }.
export function draw(st) {
  if (!canDraw(st)) return null;
  const p = st.turn;
  if (st.pending > 0) {
    const cards = [];
    for (let k = 0; k < st.pending; k++) { const c = drawOne(st, p); if (c) cards.push(c); }
    st.last = { type: "penalty", p, n: cards.length };
    st.pending = 0; st.passes = 0;
    advance(st);
    return { cards, ended: true };
  }
  const c = drawOne(st, p);
  if (!c) return { cards: [], ended: false };
  st.last = { type: "draw", p };
  st.passes = 0;
  if (canPlay(st, c)) { st.drew = true; return { cards: [c], ended: false }; }
  advance(st);
  return { cards: [c], ended: true };
}

// Current player passes (only after drawing, or with nothing left to draw).
export function pass(st) {
  if (!canPass(st)) return false;
  const stuck = !st.drew;
  st.last = { type: "pass", p: st.turn };
  st.pending = 0; // nothing left to draw: the penalty lapses
  st.passes = stuck ? st.passes + 1 : 0;
  advance(st);
  // Nobody can play and nothing is left to draw: the round is blocked; fewest points wins.
  if (st.passes >= st.n) {
    st.over = true;
    let best = 0;
    for (let q = 1; q < st.n; q++) if (handPoints(st.hands[q]) < handPoints(st.hands[best])) best = q;
    st.winner = best; st.blocked = true;
  }
  return true;
}

// Play card at index idx of the current player's hand. suit is required for an eight.
// Returns { card, effect: "" | "draw2" | "skip" | "reverse", out: bool } or null if illegal.
export function play(st, idx, suit) {
  if (!legalPlays(st).includes(idx)) return null;
  const p = st.turn, c = st.hands[p][idx];
  if (c.r === 8 && !(suit >= 0 && suit < 4)) return null;
  st.hands[p].splice(idx, 1);
  st.discard.push(c);
  st.suit = c.r === 8 ? suit : c.s;
  st.passes = 0;
  let effect = "";
  if (!st.hands[p].length) {
    st.over = true; st.winner = p; st.drew = false;
    if (c.r === 2 && st.rules.twos) st.pending += 2; // still counts against the next hand's points
    st.last = { type: "play", p, c, effect, out: true };
    return { card: c, effect, out: true };
  }
  let skip = 0;
  if (c.r === 2 && st.rules.twos) { st.pending += 2; effect = "draw2"; }
  else if (c.r === 12 && st.rules.queens) { skip = 1; effect = "skip"; }
  else if (c.r === 1 && st.rules.aces) {
    effect = "reverse";
    if (st.n === 2) skip = 1; // with two players a reverse works like a skip
    else st.dir = -st.dir;
  }
  st.last = { type: "play", p, c, effect, out: false };
  advance(st, skip);
  return { card: c, effect, out: false };
}

// Points the round winner collects from everyone else.
export function roundPoints(st) {
  let pts = 0;
  st.hands.forEach((h, p) => { if (p !== st.winner) pts += handPoints(h); });
  return st.blocked ? Math.max(0, pts - handPoints(st.hands[st.winner])) : pts;
}

// Best suit to name with an eight: the suit we hold most of (by count, then points).
export function bestSuit(hand, skipIdx = -1) {
  const cnt = [0, 0, 0, 0];
  hand.forEach((c, i) => { if (i !== skipIdx && c.r !== 8) cnt[c.s] += 10 + cardPoints(c) * 0.1; });
  let b = 0;
  for (let s = 1; s < 4; s++) if (cnt[s] > cnt[b]) b = s;
  return b;
}

// AI move for the current player. level 0 easy, 1 normal, 2 hard.
// → { type: "play", idx, suit } | { type: "draw" } | { type: "pass" }
export function chooseMove(st, level = 1, rng = Math.random) {
  const hand = st.hands[st.turn];
  const legal = legalPlays(st);
  if (!legal.length) return canDraw(st) ? { type: "draw" } : { type: "pass" };
  const mk = (idx) => ({ type: "play", idx, suit: hand[idx].r === 8 ? (level === 0 ? Math.floor(rng() * 4) : bestSuit(hand, idx)) : undefined });
  if (level === 0) {
    if (st.drew && rng() < 0.3) return { type: "pass" };
    return mk(legal[Math.floor(rng() * legal.length)]);
  }
  const nextCount = st.hands[nextSeat(st)].length;
  const suitCount = (s, except) => hand.reduce((a, c, i) => a + (i !== except && c.s === s && c.r !== 8 ? 1 : 0), 0);
  let best = -1, bs = -Infinity;
  for (const i of legal) {
    const c = hand[i];
    let sc = 0;
    if (c.r === 8) sc = hand.length === 1 ? 100 : -40 + (level >= 2 ? 0 : 5); // keep the wild for later
    else {
      sc += cardPoints(c) * (level >= 2 ? 0.6 : 0.3); // shed expensive cards
      sc += suitCount(c.s, i) * (level >= 2 ? 4 : 2);  // stay in a suit we hold
      if (c.s !== st.suit && level >= 2) sc += suitCount(c.s, i) >= suitCount(st.suit, i) ? 2 : -3;
    }
    const attack = (c.r === 2 && st.rules.twos) || (c.r === 12 && st.rules.queens) || (c.r === 1 && st.rules.aces);
    if (attack) sc += nextCount <= 2 ? 25 : level >= 2 ? -2 : 3;
    sc += rng() * (level >= 2 ? 0.5 : 2);
    if (sc > bs) { bs = sc; best = i; }
  }
  return mk(best);
}

// Apply an AI / generic move object. Returns the result of play/draw/pass.
export function applyMove(st, m) {
  if (m.type === "play") return play(st, m.idx, m.suit);
  if (m.type === "draw") return draw(st);
  return pass(st);
}
