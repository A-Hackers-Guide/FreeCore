// Twin Flip — memory pairs logic. Pure (no DOM).
// State: { deck: iconIndex[], owner: (-1 | player)[], up: cardIndex[], moves, misses, turn, players, pairs: number[], streak, best }

// Icon names (drawn by games/twinflip.js). Order matters: it's the icon index.
export const ICONS = ["leaf", "kite", "teapot", "anchor", "sun", "moon", "star", "fish", "umbrella", "key", "bell", "mushroom",
  "cactus", "house", "boat", "balloon", "apple", "cherries", "snail", "cloud", "flower", "pine", "crown", "feather",
  "bolt", "tophat", "candle", "rocket", "envelope", "note"];

// Grid sizes per difficulty: [cols, rows] in landscape (the game swaps them in portrait).
export const SIZES = [[4, 3], [4, 4], [6, 5]];

// A shuffled deck holding `pairs` different icons, each exactly twice.
export function makeDeck(rng, pairs) {
  if (pairs > ICONS.length) throw new Error("not enough icons");
  const pool = rng.shuffle(ICONS.map((_, i) => i)).slice(0, pairs);
  return rng.shuffle([...pool, ...pool]);
}

export function newGame(rng, diff = 1, players = 1) {
  const [c, r] = SIZES[diff] || SIZES[1];
  const deck = makeDeck(rng, (c * r) / 2);
  return { deck, owner: deck.map(() => -1), up: [], moves: 0, misses: 0, turn: 0, players, pairs: new Array(players).fill(0), streak: 0, best: 0 };
}

// Flip card i. Returns { s, result } where result is "invalid" | "first" | "match" | "miss".
// After a "miss" both cards stay up until hide(s) is called (which also passes the turn).
export function flip(s, i) {
  if (i < 0 || i >= s.deck.length || s.owner[i] !== -1 || s.up.includes(i) || s.up.length >= 2) return { s, result: "invalid" };
  const n = { ...s, up: [...s.up, i] };
  if (n.up.length === 1) return { s: n, result: "first" };
  n.moves = s.moves + 1;
  const [a, b] = n.up;
  if (n.deck[a] === n.deck[b]) {
    n.owner = s.owner.slice(); n.owner[a] = n.owner[b] = s.turn;
    n.pairs = s.pairs.slice(); n.pairs[s.turn]++;
    n.up = []; n.streak = s.streak + 1; n.best = Math.max(s.best, n.streak);
    return { s: n, result: "match" };
  }
  n.misses = s.misses + 1;
  return { s: n, result: "miss" };
}
// Turn the two missed cards back over and pass the turn (a match keeps the turn).
export function hide(s) {
  if (s.up.length < 2) return s;
  return { ...s, up: [], streak: 0, turn: (s.turn + 1) % s.players };
}
export const isOver = (s) => s.owner.every((o) => o !== -1);
export const pairsLeft = (s) => s.owner.filter((o) => o === -1).length / 2;
// Players with the most pairs.
export function leaders(s) {
  const m = Math.max(...s.pairs);
  return s.pairs.map((p, i) => (p === m ? i : -1)).filter((i) => i >= 0);
}
