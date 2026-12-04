// Dial Lock (code breaking) — pure logic, no DOM.
// A code is an array of symbol indexes 0..k-1 of length n. Feedback for a guess:
//   exact = symbols right and in the right place, near = right symbol, wrong place.
export const LEVELS = [
  { dials: 3, symbols: 5, repeats: false },
  { dials: 4, symbols: 6, repeats: true },
  { dials: 5, symbols: 8, repeats: true },
];
export const MAX_TRIES = 10;
export const level = (diff) => LEVELS[diff] || LEVELS[1];

export function score(secret, guess) {
  let exact = 0;
  const a = new Array(16).fill(0), b = new Array(16).fill(0);
  for (let i = 0; i < secret.length; i++) {
    if (secret[i] === guess[i]) exact++;
    else { a[secret[i]]++; b[guess[i]]++; }
  }
  let near = 0;
  for (let s = 0; s < 16; s++) near += Math.min(a[s], b[s]);
  return { exact, near };
}

// Every code for a level (≤ 8^5 = 32768).
export function allCodes(lv) {
  const out = [];
  const cur = [];
  (function rec(i) {
    if (i === lv.dials) { out.push(cur.slice()); return; }
    for (let s = 0; s < lv.symbols; s++) {
      if (!lv.repeats && cur.includes(s)) continue;
      cur[i] = s; rec(i + 1);
    }
    cur.length = i;
  })(0);
  return out;
}

// history: [{ guess, exact, near }]
export function consistent(candidates, history) {
  return candidates.filter((c) => history.every((h) => { const r = score(c, h.guess); return r.exact === h.exact && r.near === h.near; }));
}
export const countRemaining = (lv, history) => consistent(allCodes(lv), history).length;

export function generate(rng, lv) {
  const code = [];
  while (code.length < lv.dials) {
    const s = Math.floor(rng() * lv.symbols);
    if (!lv.repeats && code.includes(s)) continue;
    code.push(s);
  }
  return code;
}

export function validGuess(lv, g) {
  if (!Array.isArray(g) || g.length !== lv.dials) return false;
  if (!g.every((s) => Number.isInteger(s) && s >= 0 && s < lv.symbols)) return false;
  if (!lv.repeats && new Set(g).size !== g.length) return false;
  return true;
}

// A dial whose symbol is the same in every code that still fits (or, failing that, the secret's
// symbol on the first dial the player hasn't nailed yet). → { dial, symbol }
export function revealDial(lv, history, secret, known = []) {
  const left = consistent(allCodes(lv), history);
  for (let i = 0; i < lv.dials; i++) {
    if (known.includes(i)) continue;
    if (left.length && left.every((c) => c[i] === left[0][i]) && left.length > 1) return { dial: i, symbol: left[0][i], forced: true };
  }
  for (let i = 0; i < lv.dials; i++) if (!known.includes(i)) return { dial: i, symbol: secret[i], forced: false };
  return null;
}
