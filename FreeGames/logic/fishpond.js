// Fish Pond (asking for cards) — pure logic + computer players, no DOM.
// 13 creatures × 4 cards. A card is just its creature index 0..12.
// State: { pond: [cards] (top = last), hands: [[cards]], sets: [[kinds]], turn, know, clock, over }
//   know[p][k] = clock tick when player p was last seen to hold creature k (0 = nothing known).
//   Public evidence: asking for k shows you hold k; receiving k means you hold it; giving it away clears it.

export const KINDS = 13;
export const NAMES = ["fish", "starfish", "crab", "octopus", "turtle", "seahorse", "whale", "jellyfish", "shell", "shrimp", "puffer", "ray", "snail"];
export const PLURAL = ["fish", "starfish", "crabs", "octopuses", "turtles", "seahorses", "whales", "jellyfish", "shells", "shrimp", "puffers", "rays", "snails"];

export function newGame(rng, players) {
  const pond = [];
  for (let k = 0; k < KINDS; k++) for (let i = 0; i < 4; i++) pond.push(k);
  for (let i = pond.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pond[i], pond[j]] = [pond[j], pond[i]]; }
  const per = players === 2 ? 7 : 5;
  const hands = Array.from({ length: players }, () => []);
  for (let r = 0; r < per; r++) for (let p = 0; p < players; p++) hands[p].push(pond.pop());
  const s = { pond, hands, sets: hands.map(() => []), turn: 0, know: hands.map(() => Array(KINDS).fill(0)), clock: 1, over: false };
  for (let p = 0; p < players; p++) layDown(s, p);
  normalize(s);
  return s;
}

export const count = (hand, k) => hand.reduce((a, c) => a + (c === k ? 1 : 0), 0);
export const kindsIn = (hand) => [...new Set(hand)].sort((a, b) => a - b);
export const totalSets = (s) => s.sets.reduce((a, x) => a + x.length, 0);
// Players p may ask: anyone else holding cards.
export const targets = (s, p) => s.hands.map((h, i) => i).filter((i) => i !== p && s.hands[i].length);

// Lay down every complete set of four in p's hand. → kinds laid down.
export function layDown(s, p) {
  const out = [];
  for (const k of kindsIn(s.hands[p])) if (count(s.hands[p], k) === 4) {
    s.hands[p] = s.hands[p].filter((c) => c !== k);
    s.sets[p].push(k); out.push(k);
    for (const row of s.know) row[k] = 0;
  }
  return out;
}

// Ask player `to` for creature k. → { ok, got, drew, lucky, sets, again, refills } (mutates s).
export function ask(s, from, to, k) {
  if (s.over || s.turn !== from || to === from || !s.hands[to] || !s.hands[to].length || !s.hands[from].includes(k)) return { ok: false };
  s.clock++;
  s.know[from][k] = s.clock;
  const got = count(s.hands[to], k);
  const r = { ok: true, from, to, k, got, drew: null, lucky: false, sets: [], again: false, refills: [] };
  if (got) {
    s.hands[to] = s.hands[to].filter((c) => c !== k);
    s.hands[from].push(...Array(got).fill(k));
    s.know[to][k] = 0;
    s.know[from][k] = s.clock;
    r.again = true;
  } else if (s.pond.length) {
    r.drew = s.pond.pop();
    s.hands[from].push(r.drew);
    r.lucky = r.drew === k;
    r.again = r.lucky;
  }
  r.sets = layDown(s, from);
  if (!r.again) s.turn = (from + 1) % s.hands.length;
  r.refills = normalize(s);
  return r;
}

// "Go fishing" without asking (only when nobody else holds cards).
export function fish(s, p) {
  if (s.over || s.turn !== p || targets(s, p).length || !s.pond.length) return { ok: false };
  const drew = s.pond.pop();
  s.hands[p].push(drew);
  const sets = layDown(s, p);
  s.turn = (p + 1) % s.hands.length;
  return { ok: true, drew, sets, refills: normalize(s) };
}

// Make sure the player to move can act: an empty hand draws from the pond (or the turn passes on);
// the game ends when all 13 sets are down. → [{ p, card, sets }] refills drawn.
export function normalize(s) {
  const out = [];
  for (let guard = 0; guard < 200; guard++) {
    if (totalSets(s) === KINDS) { s.over = true; return out; }
    const p = s.turn;
    if (s.hands[p].length) {
      if (targets(s, p).length || s.pond.length) return out;
      // only this player holds cards and the pond is empty: they must already be sets
      layDown(s, p);
      continue;
    }
    if (s.pond.length) { const card = s.pond.pop(); s.hands[p].push(card); out.push({ p, card, sets: layDown(s, p) }); continue; }
    s.turn = (p + 1) % s.hands.length;
  }
  s.over = true;
  return out;
}

export const winners = (s) => { const best = Math.max(...s.sets.map((x) => x.length)); return s.sets.map((x, i) => i).filter((i) => s.sets[i].length === best); };

// Computer move for player p. level 0 Gentle (random), 1 Normal (remembers recent things), 2 Sharp (remembers all).
// rng: () => [0,1). → { to, k } or null when it must fish.
export function aiAsk(s, p, level, rng) {
  const mine = kindsIn(s.hands[p]), opp = targets(s, p);
  if (!mine.length || !opp.length) return null;
  const pick = (a) => a[Math.floor(rng() * a.length)];
  if (level <= 0) return { to: pick(opp), k: pick(mine) };
  const horizon = level >= 2 ? Infinity : 10; // Normal forgets things older than ~10 asks
  const leads = [];
  for (const q of opp) for (const k of mine) { const t = s.know[q][k]; if (t && s.clock - t <= horizon) leads.push({ to: q, k, t, n: count(s.hands[p], k) }); }
  if (leads.length) { leads.sort((a, b) => b.n - a.n || b.t - a.t); return { to: leads[0].to, k: leads[0].k }; }
  // nothing known: ask for what I hold most of, avoid kinds I just asked everyone about
  const most = Math.max(...mine.map((k) => count(s.hands[p], k)));
  const best = mine.filter((k) => count(s.hands[p], k) === most);
  return { to: pick(opp), k: pick(best) };
}

// Saved games: rebuild and check that the cards add up (52 cards, 4 of each creature).
export function cleanState(x, players) {
  if (!x || !Array.isArray(x.pond) || !Array.isArray(x.hands) || x.hands.length !== players || !Array.isArray(x.sets) || x.sets.length !== players) return null;
  const tally = Array(KINDS).fill(0);
  const ok = (c) => Number.isInteger(c) && c >= 0 && c < KINDS;
  for (const c of [...x.pond, ...x.hands.flat()]) { if (!ok(c)) return null; tally[c]++; }
  for (const set of x.sets) for (const k of set) { if (!ok(k)) return null; tally[k] += 4; }
  if (tally.some((n) => n !== 4)) return null;
  const s = {
    pond: x.pond.slice(), hands: x.hands.map((h) => h.slice()), sets: x.sets.map((h) => h.slice()),
    turn: Number.isInteger(x.turn) && x.turn >= 0 && x.turn < players ? x.turn : 0,
    know: Array.from({ length: players }, (_, i) => Array.from({ length: KINDS }, (_, k) => Math.max(0, Number(x.know?.[i]?.[k]) || 0))),
    clock: Math.max(1, Number(x.clock) || 1), over: false,
  };
  normalize(s);
  return s.over ? null : s;
}
