// Glimmer — match-three board logic. Pure. Board: n*n array of { id, c, s } (s: null | "h" | "v" | "star").
export const N = 8, COLORS = 6;
let nid = 1;
export const piece = (c, s = null) => ({ id: nid++, c, s });
export function newBoard(rng, n = N, colors = COLORS) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const b = Array(n * n).fill(null);
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = (i / n) | 0;
      let c, tries = 0;
      do { c = Math.floor(rng() * colors); tries++; }
      while (tries < 20 && ((x >= 2 && b[i - 1].c === c && b[i - 2].c === c) || (y >= 2 && b[i - n].c === c && b[i - 2 * n].c === c)));
      b[i] = piece(c);
    }
    if (!findRuns(b, n).length && findMove(b, n)) return b;
  }
  throw new Error("board generation failed");
}
const same = (a, b) => a && b && a.s !== "star" && b.s !== "star" && a.c === b.c;
// Runs of 3+ in a row/column. → [{ cells: [index], dir: "h"|"v", c }]
export function findRuns(b, n = N) {
  const runs = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) { let e = x + 1; while (e < n && same(b[y * n + x], b[y * n + e])) e++; if (e - x >= 3) runs.push({ dir: "h", c: b[y * n + x].c, cells: Array.from({ length: e - x }, (_, k) => y * n + x + k) }); x = e; }
  }
  for (let x = 0; x < n; x++) {
    let y = 0;
    while (y < n) { let e = y + 1; while (e < n && same(b[y * n + x], b[e * n + x])) e++; if (e - y >= 3) runs.push({ dir: "v", c: b[y * n + x].c, cells: Array.from({ length: e - y }, (_, k) => (y + k) * n + x) }); y = e; }
  }
  return runs;
}
export const adjacent = (a, c, n = N) => (Math.abs(a - c) === 1 && Math.floor(a / n) === Math.floor(c / n)) || Math.abs(a - c) === n;
export function swap(b, a, c) { const t = b[a]; b[a] = b[c]; b[c] = t; }
// A swap that would make a run (or uses a star). → [a, c] | null
export function findMove(b, n = N) {
  for (let i = 0; i < n * n; i++) {
    for (const j of [i + 1, i + n]) {
      if (j >= n * n || !adjacent(i, j, n)) continue;
      if (b[i]?.s === "star" || b[j]?.s === "star") return [i, j];
      swap(b, i, j);
      const ok = findRuns(b, n).length > 0;
      swap(b, i, j);
      if (ok) return [i, j];
    }
  }
  return null;
}
// Expand a clear set with chained specials. sparks clear their row/column, stars clear their colour (or the most common).
export function expandClears(b, start, n = N) {
  const clear = new Set(start), queue = [...start];
  while (queue.length) {
    const i = queue.pop(), p = b[i];
    if (!p || !p.s) continue;
    let extra = [];
    if (p.s === "h") { const y = (i / n) | 0; extra = Array.from({ length: n }, (_, k) => y * n + k); }
    else if (p.s === "v") { const x = i % n; extra = Array.from({ length: n }, (_, k) => k * n + x); }
    else if (p.s === "star") {
      const counts = {};
      b.forEach((q) => { if (q && q.s !== "star") counts[q.c] = (counts[q.c] || 0) + 1; });
      const c = p.target ?? +Object.keys(counts).sort((x, y) => counts[y] - counts[x])[0];
      extra = b.map((q, k) => (q && q.c === c ? k : -1)).filter((k) => k >= 0);
    }
    for (const k of extra) if (!clear.has(k)) { clear.add(k); queue.push(k); }
  }
  return clear;
}
export function shuffle(b, rng, n = N) {
  for (let t = 0; t < 100; t++) {
    const ps = b.slice();
    for (let i = ps.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ps[i], ps[j]] = [ps[j], ps[i]]; }
    if (!findRuns(ps, n).length && findMove(ps, n)) { for (let i = 0; i < ps.length; i++) b[i] = ps[i]; return true; }
  }
  return false;
}
