// Inkwell Mini — logic: black-square patterns, slot finding, numbering and a
// deterministic backtracking filler over the clue list. Pure (no DOM).
import { CLUES } from "./inkwell-clues.js";

export { CLUES };
export const WORDS = [...CLUES.keys()];
const BY_LEN = {};
for (const w of WORDS) (BY_LEN[w.length] ||= []).push(w);

// Patterns: "#" = black. All 180°-symmetric; every white cell sits in an
// across and a down entry of length ≥ 3.
export const PATTERNS = {
  easy: [
    ["#...", "....", "....", "...#"],
    ["...#", "....", "....", "#..."],
    ["....", "....", "....", "...."],
  ],
  normal: [
    ["##...", "#....", ".....", "....#", "...##"],
    ["...##", "....#", ".....", "#....", "##..."],
    ["#....", "#....", ".....", "....#", "....#"],
    ["##...", ".....", ".....", ".....", "...##"],
  ],
  hard: [
    ["#...#", ".....", ".....", ".....", "#...#"],
    ["....#", "....#", ".....", "#....", "#...."],
    ["...##", ".....", ".....", ".....", "##..."],
    ["##...", ".....", ".....", ".....", "...##"],
  ],
};
export const DIFF_KEYS = ["easy", "normal", "hard"];

export function isSymmetric(rows) {
  const n = rows.length;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if ((rows[r][c] === "#") !== (rows[n - 1 - r][n - 1 - c] === "#")) return false;
  return true;
}

// Slots (entries) of a pattern, numbered in reading order like a printed grid.
export function slotsOf(rows) {
  const n = rows.length, black = (r, c) => r < 0 || c < 0 || r >= n || c >= n || rows[r][c] === "#";
  const slots = [];
  let num = 0;
  const nums = new Array(n * n).fill(0);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (black(r, c)) continue;
    const a = black(r, c - 1) && !black(r, c + 1), d = black(r - 1, c) && !black(r + 1, c);
    if (!a && !d) continue;
    num++; nums[r * n + c] = num;
    if (a) { const cells = []; for (let k = c; !black(r, k); k++) cells.push(r * n + k); slots.push({ num, dir: "across", row: r, col: c, cells }); }
    if (d) { const cells = []; for (let k = r; !black(k, c); k++) cells.push(k * n + c); slots.push({ num, dir: "down", row: r, col: c, cells }); }
  }
  return { slots, nums };
}

// Per-length bitset index: IDX[L][pos*26+letter] = Uint32Array of word bits.
const IDX = {};
for (const L in BY_LEN) {
  const list = BY_LEN[L], W = Math.ceil(list.length / 32);
  const sets = [];
  for (let k = 0; k < L * 26; k++) sets.push(new Uint32Array(W));
  list.forEach((w, wi) => { for (let p = 0; p < L; p++) sets[p * 26 + w.charCodeAt(p) - 65][wi >> 5] |= 1 << (wi & 31); });
  IDX[L] = { list, W, sets, all: (() => { const a = new Uint32Array(W); for (let i = 0; i < list.length; i++) a[i >> 5] |= 1 << (i & 31); return a; })() };
}
const popc = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

// Fill a pattern from the word list. Returns letters array (n*n, "#" for black) or null.
export function fill(rows, rng, budget = 40000) {
  const { slots } = slotsOf(rows);
  const grid = rows.join("").split("").map((ch) => (ch === "#" ? "#" : ""));
  const prio = {}; // random per-word priority so the fill differs per seed
  for (const L in IDX) prio[L] = IDX[L].list.map(() => rng());
  const usedBits = {};
  for (const L in IDX) usedBits[L] = new Uint32Array(IDX[L].W);
  const assigned = new Array(slots.length).fill(null);
  let nodes = 0;
  const mask = (s) => {
    const ix = IDX[s.cells.length];
    if (!ix) return null;
    const m = ix.all.slice(), u = usedBits[s.cells.length];
    for (let j = 0; j < ix.W; j++) m[j] &= ~u[j];
    s.cells.forEach((ci, p) => { const ch = grid[ci]; if (ch) { const b = ix.sets[p * 26 + ch.charCodeAt(0) - 65]; for (let j = 0; j < ix.W; j++) m[j] &= b[j]; } });
    return m;
  };
  const count = (m) => { let c = 0; for (let j = 0; j < m.length; j++) if (m[j]) c += popc(m[j]); return c; };
  function solve() {
    if (++nodes > budget) return false;
    let best = -1, bestM = null, bestC = 1e9;
    for (let i = 0; i < slots.length; i++) {
      if (assigned[i]) continue;
      const m = mask(slots[i]);
      const c = m ? count(m) : 0;
      if (!c) return false;
      if (c < bestC) { best = i; bestM = m; bestC = c; if (c === 1) break; }
    }
    if (best < 0) return true;
    const s = slots[best], L = s.cells.length, ix = IDX[L];
    const cand = [];
    for (let j = 0; j < ix.W; j++) { let x = bestM[j]; while (x) { const b = x & -x; cand.push((j << 5) + (31 - Math.clz32(b))); x ^= b; } }
    cand.sort((a, b) => prio[L][a] - prio[L][b]);
    for (const wi of cand) {
      const w = ix.list[wi];
      if (assigned.includes(w + "S") || (w.endsWith("S") && assigned.includes(w.slice(0, -1)))) continue; // no SHOE + SHOES
      const prev = s.cells.map((i) => grid[i]);
      s.cells.forEach((i, k) => { grid[i] = w[k]; });
      assigned[best] = w; usedBits[L][wi >> 5] |= 1 << (wi & 31);
      if (solve()) return true;
      usedBits[L][wi >> 5] &= ~(1 << (wi & 31)); assigned[best] = null;
      s.cells.forEach((i, k) => { grid[i] = prev[k]; });
      if (nodes > budget) return false;
    }
    return false;
  }
  return solve() ? grid : null;
}

// Build a puzzle for difficulty 0..2. Always succeeds (falls back to easier patterns).
export function generate(rng, diff = 1) {
  const key = DIFF_KEYS[Math.max(0, Math.min(2, diff))];
  const tiers = key === "hard" ? ["hard", "normal", "easy"] : key === "normal" ? ["normal", "easy"] : ["easy"];
  for (const t of tiers) {
    const pats = rng.shuffle(PATTERNS[t].slice());
    for (const p of pats) {
      const g = fill(p, rng, t === "easy" ? 100000 : 20000);
      if (g) return build(p, g);
    }
  }
  // Last resort: the easiest pattern with a large budget (never reached in tests).
  const p = PATTERNS.easy[0];
  return build(p, fill(p, rng, 5e6));
}

export function build(rows, letters) {
  const n = rows.length;
  const { slots, nums } = slotsOf(rows);
  const entries = slots.map((s) => {
    const answer = s.cells.map((i) => letters[i]).join("");
    return { ...s, answer, clue: CLUES.get(answer) || "" };
  });
  return { n, rows: rows.slice(), sol: letters.join("").replace(/#/g, "#"), solution: letters.slice(), nums, entries };
}

// Rebuild a puzzle from its saved solution string.
export function fromSolution(sol, n) {
  const letters = sol.split("");
  const rows = [];
  for (let r = 0; r < n; r++) rows.push(letters.slice(r * n, r * n + n).map((ch) => (ch === "#" ? "#" : ".")).join(""));
  return build(rows, letters);
}

// Entry ids whose every cell is filled correctly / a cell is wrong.
export const isComplete = (puz, letters) => puz.solution.every((ch, i) => ch === "#" || letters[i] === ch);
export const isFull = (puz, letters) => puz.solution.every((ch, i) => ch === "#" || !!letters[i]);
