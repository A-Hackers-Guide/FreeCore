// Trailblaze — pure light-trail arena rules + bots. No DOM.
// Grid of cols×rows; grid[i] = 0 empty, else rider index + 1. Every rider moves one cell per step.

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const OPP = { up: "down", down: "up", left: "right", right: "left" };
export const DIR_NAMES = ["up", "right", "down", "left"];

export function newArena(cols, rows, n) {
  const grid = new Uint8Array(cols * rows);
  const spots = startSpots(cols, rows, n);
  const riders = spots.map(([x, y, dir], i) => ({ x, y, dir, alive: true, id: i, len: 1 }));
  riders.forEach((r, i) => { grid[r.y * cols + r.x] = i + 1; });
  return { cols, rows, grid, riders, steps: 0 };
}

// Riders start on a ring, facing the arena's centre-line direction so nobody is boxed in.
export function startSpots(cols, rows, n) {
  const qx = Math.floor(cols / 4), qy = Math.floor(rows / 4), off = n > 2 ? Math.max(2, (qy / 2) | 0) : 2;
  const base = [
    [qx, Math.floor(rows / 2) - off, "right"],
    [cols - 1 - qx, Math.floor(rows / 2) + off, "left"],
    [Math.floor(cols / 2) + (qx / 2 | 0), qy, "down"],
    [Math.floor(cols / 2) - (qx / 2 | 0), rows - 1 - qy, "up"],
  ];
  return base.slice(0, n);
}

export const inside = (s, x, y) => x >= 0 && y >= 0 && x < s.cols && y < s.rows;
export const free = (s, x, y) => inside(s, x, y) && s.grid[y * s.cols + x] === 0;

// Change direction (reversing into your own trail is ignored). Returns true if accepted.
export function turn(s, i, dir) {
  const r = s.riders[i];
  if (!r.alive || !DIRS[dir] || dir === OPP[r.dir]) return false;
  r.dir = dir; return true;
}

// One simultaneous step. Collision rules:
//  - moving off the arena or into any trail cell eliminates the rider;
//  - two riders entering the same cell are both eliminated (head-on);
//  - two riders swapping cells (passing through each other) are both eliminated.
// Returns the list of rider indices eliminated this step.
export function step(s) {
  const alive = s.riders.filter((r) => r.alive);
  const next = new Map();
  for (const r of alive) { const [dx, dy] = DIRS[r.dir]; next.set(r.id, [r.x + dx, r.y + dy]); }
  const dead = new Set();
  for (const r of alive) { const [x, y] = next.get(r.id); if (!free(s, x, y)) dead.add(r.id); }
  for (let a = 0; a < alive.length; a++) for (let b = a + 1; b < alive.length; b++) {
    const A = alive[a], B = alive[b], na = next.get(A.id), nb = next.get(B.id);
    if (na[0] === nb[0] && na[1] === nb[1]) { dead.add(A.id); dead.add(B.id); }
    if (na[0] === B.x && na[1] === B.y && nb[0] === A.x && nb[1] === A.y) { dead.add(A.id); dead.add(B.id); }
  }
  for (const r of alive) {
    if (dead.has(r.id)) { r.alive = false; continue; }
    const [x, y] = next.get(r.id);
    r.x = x; r.y = y; r.len++;
    s.grid[y * s.cols + x] = r.id + 1;
  }
  s.steps++;
  return [...dead];
}

// Round state: over when at most one rider is left. winner = index, or -1 for a draw.
export function roundResult(s) {
  const alive = s.riders.filter((r) => r.alive);
  if (alive.length > 1) return { over: false, winner: null };
  return { over: true, winner: alive.length === 1 ? alive[0].id : -1 };
}

// Free cells reachable from (x, y), capped at `cap` (BFS). blocked: optional Set of extra blocked cell keys.
export function floodSize(s, x, y, cap = 1e9, blocked = null) {
  if (!free(s, x, y) || (blocked && blocked.has(y * s.cols + x))) return 0;
  const seen = new Uint8Array(s.cols * s.rows), q = [y * s.cols + x];
  seen[q[0]] = 1;
  let n = 0;
  while (q.length && n < cap) {
    const c = q.pop(); n++;
    const cx = c % s.cols, cy = (c / s.cols) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!inside(s, nx, ny)) continue;
      const k = ny * s.cols + nx;
      if (seen[k] || s.grid[k] !== 0 || (blocked && blocked.has(k))) continue;
      seen[k] = 1; q.push(k);
    }
  }
  return n;
}

// Bot steering. level 0 = only avoids walls right in front (sometimes wanders),
// 1 = flood-fill to avoid dead ends, 2 = flood-fill + avoids cells other heads could take + chases rivals.
export function botDir(s, i, level = 1, rng = Math.random) {
  const r = s.riders[i];
  if (!r.alive) return r.dir;
  const opts = DIR_NAMES.filter((d) => d !== OPP[r.dir]);
  const safe = opts.filter((d) => free(s, r.x + DIRS[d][0], r.y + DIRS[d][1]));
  if (!safe.length) return r.dir;
  if (level === 0) {
    if (safe.includes(r.dir) && rng() > 0.08) return r.dir;
    return safe[Math.floor(rng() * safe.length)];
  }
  // Danger zone: cells another living head could enter next step.
  const danger = new Set();
  if (level >= 2) for (const o of s.riders) if (o.alive && o.id !== i) for (const [dx, dy] of Object.values(DIRS)) if (inside(s, o.x + dx, o.y + dy)) danger.add((o.y + dy) * s.cols + o.x + dx);
  const cap = s.cols * s.rows;
  let best = null, bestScore = -Infinity;
  for (const d of safe) {
    const nx = r.x + DIRS[d][0], ny = r.y + DIRS[d][1];
    let area = floodSize(s, nx, ny, cap, null);
    let sc = area * 10;
    if (danger.has(ny * s.cols + nx)) sc -= Math.min(area, 40) * 10 + 5; // risky head-on cell
    if (d === r.dir) sc += 4; // prefer straight lines
    if (level >= 2) { // drift toward the nearest rival to cut them off
      let near = null, nd = Infinity;
      for (const o of s.riders) if (o.alive && o.id !== i) { const dd = Math.abs(o.x - r.x) + Math.abs(o.y - r.y); if (dd < nd) { nd = dd; near = o; } }
      if (near) sc += (nd - (Math.abs(near.x - nx) + Math.abs(near.y - ny))) * 3;
    }
    sc += rng() * 2;
    if (sc > bestScore) { bestScore = sc; best = d; }
  }
  return best;
}

// Match: first to `need` round wins (best of 5 → need 3). Returns the match winner index or null.
export function matchWinner(wins, need = 3) {
  const i = wins.findIndex((w) => w >= need);
  return i >= 0 ? i : null;
}
