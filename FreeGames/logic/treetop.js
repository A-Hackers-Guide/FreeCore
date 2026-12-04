// Treetop Climb (ladders & vines race) — pure logic, no DOM.
// Squares 1..100 run in a snake: row 0 (bottom) left→right, row 1 right→left, … up to 100 top-left.
// A token starts off the board at 0. Layout: { ladders: [[from, to]], vines: [[top, bottom]] }.

export const SIZE = 10, LAST = 100;

// Grid position of square n (1..100): col 0..9 from the left, row 0..9 from the BOTTOM.
export function cellOf(n) {
  const i = n - 1, row = Math.floor(i / SIZE), k = i % SIZE;
  return { row, col: row % 2 === 0 ? k : SIZE - 1 - k };
}
export const rowOf = (n) => Math.floor((n - 1) / SIZE);

// The tree used every game unless "A new tree every game" is chosen (hand-made, checked by the tests).
export const CLASSIC = Object.freeze({
  ladders: [[4, 25], [13, 46], [33, 49], [42, 63], [50, 69], [62, 81], [74, 92]],
  vines: [[27, 5], [40, 3], [43, 18], [54, 31], [66, 45], [89, 53], [95, 76], [99, 41]],
});

// Map square → { to, kind } for every ladder bottom / vine top.
export function jumpsOf(layout) {
  const m = new Map();
  for (const [a, b] of layout.ladders) m.set(a, { to: b, kind: "ladder" });
  for (const [a, b] of layout.vines) m.set(a, { to: b, kind: "vine" });
  return m;
}
export const tallestLadder = (layout) => layout.ladders.reduce((best, l) => (!best || l[1] - l[0] > best[1] - best[0] ? l : best), null);

// Every rule a layout must follow. → [] when valid, else a list of problems.
export function checkLayout(layout) {
  const errs = [];
  if (!layout || !Array.isArray(layout.ladders) || !Array.isArray(layout.vines)) return ["shape"];
  const used = new Set();
  const all = [...layout.ladders.map((l) => ["ladder", l]), ...layout.vines.map((v) => ["vine", v])];
  for (const [kind, p] of all) {
    if (!Array.isArray(p) || p.length !== 2) { errs.push("pair"); continue; }
    const [a, b] = p;
    for (const s of [a, b]) {
      if (!Number.isInteger(s) || s <= 1 || s >= LAST) errs.push(`${kind} end ${s} out of range`);
      if (used.has(s)) errs.push(`square ${s} used twice`);
      used.add(s);
    }
    if (kind === "ladder" && !(b > a && rowOf(b) > rowOf(a))) errs.push(`ladder ${a}->${b} must go up`);
    if (kind === "vine" && !(b < a && rowOf(b) < rowOf(a))) errs.push(`vine ${a}->${b} must go down`);
  }
  if (layout.ladders.length < 6) errs.push("too few ladders");
  if (layout.vines.length < 6) errs.push("too few vines");
  if (!errs.length && !finishable(layout)) errs.push("not finishable");
  return errs;
}

// Can a token get from 0 to 100 with exact rolls (the strictest rule)?
export function finishable(layout) {
  const j = jumpsOf(layout), seen = new Set([0]), q = [0];
  while (q.length) {
    const p = q.shift();
    for (let r = 1; r <= 6; r++) {
      const m = move(p, r, "exact", j);
      if (m.end === LAST) return true;
      if (!seen.has(m.end)) { seen.add(m.end); q.push(m.end); }
    }
  }
  return false;
}

// A fresh tree from rng: 7 ladders and 7 vines that obey checkLayout.
export function generate(rng, { ladders = 7, vines = 7 } = {}) {
  for (let tries = 0; tries < 500; tries++) {
    const used = new Set([1, LAST]);
    const free = (s) => s > 1 && s < LAST && !used.has(s);
    const L = [], V = [];
    let guard = 0;
    while (L.length < ladders && guard++ < 400) {
      const a = 2 + Math.floor(rng() * 80), len = 10 + Math.floor(rng() * 30), b = a + len;
      if (b >= LAST || !free(a) || !free(b) || rowOf(b) <= rowOf(a)) continue;
      used.add(a); used.add(b); L.push([a, b]);
    }
    guard = 0;
    while (V.length < vines && guard++ < 400) {
      const a = 12 + Math.floor(rng() * 87), len = 10 + Math.floor(rng() * 30), b = a - len;
      if (b <= 1 || !free(a) || !free(b) || rowOf(b) >= rowOf(a)) continue;
      used.add(a); used.add(b); V.push([a, b]);
    }
    const lay = { ladders: L.sort((x, y) => x[0] - y[0]), vines: V.sort((x, y) => y[0] - x[0]) };
    if (L.length === ladders && V.length === vines && !checkLayout(lay).length) return lay;
  }
  return { ladders: CLASSIC.ladders.map((p) => p.slice()), vines: CLASSIC.vines.map((p) => p.slice()) };
}

// Move a token. finish: "exact" (too high = stay), "bounce" (walk back from 100), "any" (stop at 100).
// → { path: squares stepped on in order, end, jump: { from, to, kind } | null, blocked, bounced }
export function move(pos, roll, finish = "exact", jumps = new Map()) {
  const path = [];
  let p = pos, blocked = false, bounced = false;
  if (pos + roll > LAST && finish === "exact") blocked = true;
  else {
    let dir = 1;
    for (let i = 0; i < roll; i++) {
      if (p === LAST) { if (finish === "any") break; dir = -1; bounced = true; }
      p += dir;
      path.push(p);
    }
  }
  let jump = null;
  const j = !blocked && jumps.get(p);
  if (j) { jump = { from: p, to: j.to, kind: j.kind }; p = j.to; }
  return { path, end: p, jump, blocked, bounced };
}

// Validate a saved game; returns a clean copy or null.
export function cleanState(s, players) {
  if (!s || typeof s !== "object" || !Array.isArray(s.players) || s.players.length !== players) return null;
  if (checkLayout(s.layout).length) return null;
  const ps = s.players.map((p) => ({
    pos: Number.isInteger(p?.pos) && p.pos >= 0 && p.pos <= LAST ? p.pos : 0,
    slid: Math.max(0, Number(p?.slid) | 0), sixes: Math.max(0, Number(p?.sixes) | 0), big: !!p?.big, rolls: Math.min(1e5, Math.max(0, Number(p?.rolls) | 0)),
  }));
  if (ps.some((p) => p.pos === LAST)) return null; // a finished game isn't resumed
  return {
    layout: { ladders: s.layout.ladders.map((p) => p.slice()), vines: s.layout.vines.map((p) => p.slice()) },
    players: ps, turn: Number.isInteger(s.turn) && s.turn >= 0 && s.turn < players ? s.turn : 0,
    rolls: Math.min(1e5, Math.max(0, Number(s.rolls) | 0)), last: Number.isInteger(s.last) && s.last >= 1 && s.last <= 6 ? s.last : 0,
  };
}
