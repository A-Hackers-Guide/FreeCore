// Rungs — word ladder logic. Pure (no DOM): neighbours, BFS, puzzle generation, step checks.
import { wordsOfLength } from "./dict.js";

// Difficulty table: word length(s) and par range (par = shortest ladder length in steps).
export const DIFFS = [
  { name: "Easy", lens: [4], min: 3, max: 5 },
  { name: "Normal", lens: [5], min: 4, max: 7 },
  { name: "Hard", lens: [4, 5], min: 7, max: 10 },
];

const cache = new Map();
// Word graph for one length: { words, set, nb(word) -> neighbours (cached) }.
export function graph(n) {
  if (cache.has(n)) return cache.get(n);
  const words = wordsOfLength(n), set = new Set(words), memo = new Map();
  const nb = (w) => {
    if (memo.has(w)) return memo.get(w);
    const out = [];
    for (let i = 0; i < w.length; i++) {
      for (let c = 65; c < 91; c++) {
        const ch = String.fromCharCode(c);
        if (ch === w[i]) continue;
        const x = w.slice(0, i) + ch + w.slice(i + 1);
        if (set.has(x)) out.push(x);
      }
    }
    memo.set(w, out);
    return out;
  };
  const gr = { n, words, set, nb };
  cache.set(n, gr);
  return gr;
}

export const neighbours = (w) => graph(w.length).nb(String(w).toUpperCase());

// Number of positions where two equal-length words differ.
export function diffCount(a, b) {
  if (a.length !== b.length) return Infinity;
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}
// Index of the single changed letter, or -1.
export function changedAt(a, b) {
  if (diffCount(a, b) !== 1) return -1;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return i;
  return -1;
}

// Breadth-first distances from `from` (optionally stopping at `to`). Returns Map word -> [dist, parent].
export function bfs(from, to = null) {
  const gr = graph(from.length);
  const seen = new Map([[from, [0, null]]]);
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    if (u === to) break;
    const d = seen.get(u)[0];
    for (const v of gr.nb(u)) if (!seen.has(v)) { seen.set(v, [d + 1, u]); q.push(v); }
  }
  return seen;
}
// Shortest ladder from a to b inclusive ([a, ..., b]), or null when unreachable.
export function shortestPath(a, b) {
  a = a.toUpperCase(); b = b.toUpperCase();
  if (a.length !== b.length) return null;
  const gr = graph(a.length);
  if (!gr.set.has(a) || !gr.set.has(b)) return null;
  const seen = bfs(a, b);
  if (!seen.has(b)) return null;
  const path = [b];
  while (path[0] !== a) path.unshift(seen.get(path[0])[1]);
  return path;
}
export const distance = (a, b) => { const p = shortestPath(a, b); return p ? p.length - 1 : Infinity; };

// "Nice" start / goal words: not a plural or past tense, so puzzles read cleanly.
const nice = (w) => !/S$|ED$|ING$/.test(w);

// Generate a puzzle { start, goal, par, path, len } for a difficulty index with a seeded rng.
export function generate(rng, diff = 1) {
  const D = DIFFS[diff] || DIFFS[1];
  for (let attempt = 0; attempt < 400; attempt++) {
    const n = D.lens[rng.int(D.lens.length)];
    const gr = graph(n);
    const start = gr.words[rng.int(gr.words.length)];
    if (!nice(start) || gr.nb(start).length < 2) continue;
    const seen = bfs(start);
    const goals = [];
    for (const [w, [d]] of seen) if (d >= D.min && d <= D.max && nice(w)) goals.push(w);
    if (!goals.length) continue;
    // Prefer the longer end of the range a little.
    goals.sort();
    const goal = goals[rng.int(goals.length)];
    const path = shortestPath(start, goal);
    return { start, goal, par: path.length - 1, path, len: n };
  }
  // Fallback that always works.
  const path = shortestPath("COLD", "WARM");
  return { start: "COLD", goal: "WARM", par: path.length - 1, path, len: 4 };
}

// Check a proposed next rung. Returns { ok, reason }.
export function checkStep(chain, word) {
  word = String(word || "").toUpperCase();
  const cur = chain[chain.length - 1];
  if (word.length !== cur.length) return { ok: false, reason: `Use ${cur.length} letters` };
  if (word === cur) return { ok: false, reason: "Change one letter" };
  const d = diffCount(cur, word);
  if (d !== 1) return { ok: false, reason: "Change exactly one letter" };
  if (!graph(cur.length).set.has(word)) return { ok: false, reason: "Not in the word list" };
  if (chain.includes(word)) return { ok: false, reason: "Already on your ladder" };
  return { ok: true, reason: "" };
}

// Next word on a shortest ladder from the current word to the goal (null when already there).
export function hint(cur, goal) {
  const p = shortestPath(cur, goal);
  return p && p.length > 1 ? p[1] : null;
}

// Final score: rungs climbed plus one extra step per hint used.
export const scoreOf = (chain, hints) => chain.length - 1 + hints;
