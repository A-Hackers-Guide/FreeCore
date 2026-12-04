// Dots & Boxes — pure logic + AI. No DOM.
// R×C boxes. Lines: horizontal ids 0..(R+1)*C-1 (row r, col c → r*C+c),
// vertical ids HN + r*(C+1)+c. state = { R, C, lines: Uint8Array (0 or player), boxes: owners, turn }
export function newGame(R, C = R) {
  const HN = (R + 1) * C, VN = R * (C + 1);
  return { R, C, HN, lines: new Array(HN + VN).fill(0), boxes: new Array(R * C).fill(0), turn: 1 };
}
export const clone = (s) => ({ ...s, lines: s.lines.slice(), boxes: s.boxes.slice() });
export const lineCount = (s) => s.lines.length;
// Box b's four sides: top, bottom, left, right.
export function sidesOf(s, b) {
  const r = Math.floor(b / s.C), c = b % s.C;
  return [r * s.C + c, (r + 1) * s.C + c, s.HN + r * (s.C + 1) + c, s.HN + r * (s.C + 1) + c + 1];
}
// Boxes touching line l (1 or 2).
export function boxesOf(s, l) {
  const out = [];
  if (l < s.HN) {
    const r = Math.floor(l / s.C), c = l % s.C;
    if (r > 0) out.push((r - 1) * s.C + c);
    if (r < s.R) out.push(r * s.C + c);
  } else {
    const k = l - s.HN, r = Math.floor(k / (s.C + 1)), c = k % (s.C + 1);
    if (c > 0) out.push(r * s.C + c - 1);
    if (c < s.C) out.push(r * s.C + c);
  }
  return out;
}
export const sideCount = (s, b) => sidesOf(s, b).reduce((n, l) => n + (s.lines[l] ? 1 : 0), 0);
export const free = (s) => s.lines.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
// Draw line l for the player to move. Returns boxes completed; turn passes only if none.
export function play(s, l) {
  if (s.lines[l]) return null;
  s.lines[l] = s.turn;
  const done = [];
  for (const b of boxesOf(s, l)) if (sideCount(s, b) === 4) { s.boxes[b] = s.turn; done.push(b); }
  if (!done.length) s.turn = 3 - s.turn;
  return done;
}
export const over = (s) => s.boxes.every((b) => b);
export const score = (s) => [0, s.boxes.filter((b) => b === 1).length, s.boxes.filter((b) => b === 2).length];
// A line is safe if it gives no box its third side.
export const isSafe = (s, l) => boxesOf(s, l).every((b) => sideCount(s, b) < 2);
const captureLine = (s) => { for (const l of free(s)) if (boxesOf(s, l).some((b) => sideCount(s, b) === 3)) return l; return -1; };
// How many boxes the opponent could grab after we draw l (greedy).
function giveaway(s, l) {
  const t = clone(s);
  t.lines[l] = 9;
  let n = 0, k;
  for (const b of boxesOf(t, l)) if (sideCount(t, b) === 4) return -1; // l captures; not a giveaway
  while ((k = captureLine(t)) >= 0) { t.lines[k] = 9; for (const b of boxesOf(t, k)) if (sideCount(t, b) === 4) n++; }
  return n;
}
// AI move for the player to move. level 0 easy, 1 normal, 2 hard.
export function aiMove(s, level = 1, rng = Math.random) {
  const lines = free(s);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const safe = lines.filter((l) => isSafe(s, l));
  const cap = lines.filter((l) => boxesOf(s, l).some((b) => sideCount(s, b) === 3));
  if (level === 0) {
    if (cap.length && rng() < 0.75) return pick(cap);
    if (safe.length && rng() < 0.8) return pick(safe);
    return pick(lines);
  }
  if (cap.length) {
    if (level >= 2 && !safe.length) { const dd = doubleDeal(s, cap); if (dd >= 0) return dd; }
    // Prefer captures that don't open a new 3-sided box elsewhere first (finish a chain cleanly).
    return pick(cap);
  }
  if (safe.length) return pick(safe);
  // Give away the smallest chain.
  let best = Infinity, bestL = [];
  for (const l of lines) { const g = giveaway(s, l); if (g < 0) continue; if (g < best) { best = g; bestL = [l]; } else if (g === best) bestL.push(l); }
  return bestL.length ? pick(bestL) : pick(lines);
}
// Double-dealing: when the last two boxes of a chain are on offer and more chains remain,
// decline them by drawing the far end, handing over 2 boxes but keeping control.
function doubleDeal(s, cap) {
  const remaining = s.boxes.filter((b) => !b).length;
  for (const l of cap) {
    const b = boxesOf(s, l).find((x) => sideCount(s, x) === 3);
    const b2 = boxesOf(s, l).find((x) => x !== b);
    if (b2 == null || sideCount(s, b2) !== 2 || s.boxes[b2]) continue;
    const l2 = sidesOf(s, b2).find((x) => !s.lines[x] && x !== l);
    if (l2 == null) continue;
    const b3 = boxesOf(s, l2).find((x) => x !== b2);
    if (b3 != null && sideCount(s, b3) >= 2) continue; // chain continues past b2
    if (remaining - 2 < 3) continue; // nothing worth keeping control for
    // only worth it if we're otherwise about to hand over a long chain afterwards
    const t = clone(s); t.lines[l] = 9; t.lines[l2] = 9;
    let longest = 0;
    for (const x of free(t)) { const g = giveaway(t, x); if (g >= 0) longest = Math.max(longest, g); }
    if (!free(t).some((x) => isSafe(t, x)) && longest >= 3) return l2;
  }
  return -1;
}
