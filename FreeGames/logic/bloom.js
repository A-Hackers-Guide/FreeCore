// Bloom — slide-merge garden logic. Pure, no DOM.
// grid: N*N array of null | { id, v } (plant stage) | { stone: cracks }
export const N = 4;
export const STONE_EVERY = 12;
const LINES = {
  left: (l) => [0, 1, 2, 3].map((k) => l * N + k),
  right: (l) => [3, 2, 1, 0].map((k) => l * N + k),
  up: (l) => [0, 1, 2, 3].map((k) => k * N + l),
  down: (l) => [3, 2, 1, 0].map((k) => k * N + l),
};
export const isTile = (c) => c && c.v != null;
export const isStone = (c) => c && c.stone != null;
export const points = (v) => 2 ** v;

// Slide everything one way. Returns { grid, moved, moves:[{id, from, to, into}], merges:[{pos, v, id}], cracked:[pos], removed:[pos], gained }
export function slide(grid, dir, nextId = () => 0) {
  const out = grid.map((c) => (isStone(c) ? { stone: c.stone } : null));
  const moves = [], merges = [];
  let moved = false;
  for (let l = 0; l < N; l++) {
    const line = LINES[dir](l);
    let seg = [];
    const flush = () => {
      const res = [];
      let t = 0;
      for (const p of seg) {
        const c = grid[p];
        if (!isTile(c)) continue;
        const last = res[res.length - 1];
        if (last && !last.merged && last.v === c.v) {
          last.v++; last.merged = true;
          moves.push({ id: c.id, from: p, to: last.pos, into: true });
          moved = true;
        } else {
          const to = seg[t++];
          moves.push({ id: c.id, from: p, to });
          if (to !== p) moved = true;
          res.push({ id: c.id, v: c.v, pos: to, merged: false });
        }
      }
      for (const r of res) {
        if (r.merged) { const id = nextId(); out[r.pos] = { id, v: r.v }; merges.push({ pos: r.pos, v: r.v, id }); }
        else out[r.pos] = { id: r.id, v: r.v };
      }
      seg = [];
    };
    for (const p of line) { if (isStone(grid[p])) flush(); else seg.push(p); }
    flush();
  }
  const cracked = [], removed = [];
  if (merges.length) {
    for (let p = 0; p < N * N; p++) {
      if (!isStone(out[p])) continue;
      const x = p % N, y = (p / N) | 0;
      const near = merges.some((m) => { const mx = m.pos % N, my = (m.pos / N) | 0; return Math.abs(mx - x) + Math.abs(my - y) === 1; });
      if (!near) continue;
      out[p].stone++;
      if (out[p].stone >= 2) { out[p] = null; removed.push(p); } else cracked.push(p);
    }
  }
  const gained = merges.reduce((a, m) => a + points(m.v), 0);
  return { grid: out, moved, moves, merges, cracked, removed, gained };
}

export function canMove(grid) {
  for (let p = 0; p < N * N; p++) {
    const c = grid[p];
    if (!c) return true;
    if (!isTile(c)) continue;
    const x = p % N, y = (p / N) | 0;
    if (x < N - 1 && isTile(grid[p + 1]) && grid[p + 1].v === c.v) return true;
    if (y < N - 1 && isTile(grid[p + N]) && grid[p + N].v === c.v) return true;
  }
  return false;
}
export const empties = (grid) => grid.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
export function spawn(grid, rng, id) {
  const e = empties(grid);
  if (!e.length) return -1;
  const p = e[Math.floor(rng() * e.length)];
  grid[p] = { id, v: rng() < 0.1 ? 2 : 1 };
  return p;
}
export function spawnStone(grid, rng) {
  const e = empties(grid);
  if (e.length <= 2) return -1;
  const p = e[Math.floor(rng() * e.length)];
  grid[p] = { stone: 0 };
  return p;
}
export const maxStage = (grid) => grid.reduce((m, c) => (isTile(c) ? Math.max(m, c.v) : m), 0);
