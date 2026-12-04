// Tank Tussle — pure arena generation, movement/collision, ricochet rays and AI helpers. No DOM.
// World units are grid cells (a cell is 1×1). walls[y * cols + x] = 1 for a block.

export const TANK_R = 0.34, SHELL_R = 0.08;

export const isWall = (a, cx, cy) => cx < 0 || cy < 0 || cx >= a.cols || cy >= a.rows || a.walls[cy * a.cols + cx] === 1;

// Free cells reachable from (sx, sy).
export function reach(a, sx, sy) {
  const seen = new Uint8Array(a.cols * a.rows);
  if (isWall(a, sx, sy)) return seen;
  const q = [sy * a.cols + sx]; seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop(), x = c % a.cols, y = (c / a.cols) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (isWall(a, nx, ny)) continue;
      const k = ny * a.cols + nx;
      if (!seen[k]) { seen[k] = 1; q.push(k); }
    }
  }
  return seen;
}
export function connected(a) {
  let start = -1, free = 0;
  for (let i = 0; i < a.walls.length; i++) if (!a.walls[i]) { free++; if (start < 0) start = i; }
  if (start < 0) return false;
  const seen = reach(a, start % a.cols, (start / a.cols) | 0);
  let n = 0; for (const v of seen) n += v;
  return n === free;
}

// Random arena with a solid border, blocks placed only while every open cell stays reachable,
// and clear 2×2 pads at the four corner spawns.
export function genArena(rng, cols, rows, density = 0.16) {
  const a = { cols, rows, walls: new Uint8Array(cols * rows) };
  for (let x = 0; x < cols; x++) { a.walls[x] = 1; a.walls[(rows - 1) * cols + x] = 1; }
  for (let y = 0; y < rows; y++) { a.walls[y * cols] = 1; a.walls[y * cols + cols - 1] = 1; }
  const spawns = [[1.5, 1.5], [cols - 1.5, rows - 1.5], [cols - 1.5, 1.5], [1.5, rows - 1.5]];
  const keep = new Set();
  for (const [sx, sy] of spawns) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) keep.add(((sy | 0) + dy) * cols + (sx | 0) + dx), keep.add(((sy | 0) + dy + (sy > rows / 2 ? -1 : 1)) * cols + (sx | 0) + dx + (sx > cols / 2 ? -1 : 1));
  const shapes = [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]]];
  const target = Math.round((cols - 2) * (rows - 2) * density);
  let placed = 0;
  for (let tries = 0; tries < 600 && placed < target; tries++) {
    const sh = shapes[Math.floor(rng() * shapes.length)];
    const ox = 1 + Math.floor(rng() * (cols - 2)), oy = 1 + Math.floor(rng() * (rows - 2));
    const cells = sh.map(([dx, dy]) => [ox + dx, oy + dy]);
    if (cells.some(([x, y]) => x < 1 || y < 1 || x > cols - 2 || y > rows - 2 || a.walls[y * cols + x] || keep.has(y * cols + x))) continue;
    // mirror for a fair arena: point symmetry around the centre
    const mirror = cells.map(([x, y]) => [cols - 1 - x, rows - 1 - y]);
    const all = [...cells, ...mirror].filter(([x, y], i, arr) => arr.findIndex(([p, q]) => p === x && q === y) === i);
    if (all.some(([x, y]) => a.walls[y * cols + x] || keep.has(y * cols + x))) continue;
    for (const [x, y] of all) a.walls[y * cols + x] = 1;
    if (!connected(a)) { for (const [x, y] of all) a.walls[y * cols + x] = 0; continue; }
    placed += all.length;
  }
  a.spawns = spawns;
  return a;
}

// Does a circle overlap any wall cell?
export function circleHitsWall(a, x, y, r) {
  for (let cy = Math.floor(y - r); cy <= Math.floor(y + r); cy++) for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) {
    if (!isWall(a, cx, cy)) continue;
    const nx = Math.max(cx, Math.min(x, cx + 1)), ny = Math.max(cy, Math.min(y, cy + 1));
    if ((nx - x) ** 2 + (ny - y) ** 2 < r * r) return true;
  }
  return false;
}

// Move a circle by (dx, dy), sliding along walls (axis-separated). Returns the new [x, y].
export function moveCircle(a, x, y, dx, dy, r = TANK_R) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (r * 0.5)));
  for (let i = 0; i < steps; i++) {
    const nx = x + dx / steps; if (!circleHitsWall(a, nx, y, r)) x = nx;
    const ny = y + dy / steps; if (!circleHitsWall(a, x, ny, r)) y = ny;
  }
  return [x, y];
}

// Advance a shell { x, y, vx, vy, bounces }. Bounces off walls by flipping the blocked axis.
// Returns "ok", "bounce" or "dead" (more than maxBounces).
export function stepShell(a, s, dt, maxBounces = 1) {
  const n = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy) * dt / 0.1));
  let res = "ok";
  for (let i = 0; i < n; i++) {
    const h = dt / n;
    const nx = s.x + s.vx * h, ny = s.y + s.vy * h;
    const hitX = isWall(a, Math.floor(nx), Math.floor(s.y)), hitY = isWall(a, Math.floor(s.x), Math.floor(ny));
    const hitXY = !hitX && !hitY && isWall(a, Math.floor(nx), Math.floor(ny));
    if (hitX || hitY || hitXY) {
      if (hitX || hitXY) s.vx = -s.vx;
      if (hitY || hitXY) s.vy = -s.vy;
      s.bounces++; res = "bounce";
      if (s.bounces > maxBounces) return "dead";
    } else { s.x = nx; s.y = ny; }
  }
  return res;
}

// Grid ray cast (DDA). Returns { x, y, dist, nx, ny } where the ray meets a wall (normal nx, ny).
export function castRay(a, x, y, dx, dy, maxLen = 100) {
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  let cx = Math.floor(x), cy = Math.floor(y);
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity, tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tmx = dx !== 0 ? (dx > 0 ? cx + 1 - x : x - cx) * tdx : Infinity;
  let tmy = dy !== 0 ? (dy > 0 ? cy + 1 - y : y - cy) * tdy : Infinity;
  let t = 0, nx = 0, ny = 0;
  while (t <= maxLen) {
    if (tmx < tmy) { cx += stepX; t = tmx; tmx += tdx; nx = -stepX; ny = 0; }
    else { cy += stepY; t = tmy; tmy += tdy; nx = 0; ny = -stepY; }
    if (isWall(a, cx, cy)) return { x: x + dx * t, y: y + dy * t, dist: t, nx, ny };
  }
  return { x: x + dx * maxLen, y: y + dy * maxLen, dist: maxLen, nx: 0, ny: 0 };
}
export const reflect = (dx, dy, nx, ny) => { const d = dx * nx + dy * ny; return [dx - 2 * d * nx, dy - 2 * d * ny]; };

// Polyline a shell fired at `angle` would follow, with up to `bounces` ricochets.
export function ricochetPath(a, x, y, angle, bounces = 1, maxLen = 60) {
  let dx = Math.cos(angle), dy = Math.sin(angle), left = maxLen;
  const pts = [[x, y]];
  for (let b = 0; b <= bounces && left > 0; b++) {
    const h = castRay(a, x, y, dx, dy, left);
    pts.push([h.x, h.y]); left -= h.dist;
    if (!h.nx && !h.ny) break;
    [dx, dy] = reflect(dx, dy, h.nx, h.ny);
    x = h.x + h.nx * 1e-4; y = h.y + h.ny * 1e-4;
  }
  return pts;
}

export function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2)) : 0;
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}
// Index of the first segment of `pts` that passes within r of (cx, cy), or -1. skip = ignore before this distance.
export function pathHits(pts, cx, cy, r, skip = 0) {
  let travelled = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], len = Math.hypot(bx - ax, by - ay);
    if (travelled + len > skip && segDist(cx, cy, ax, ay, bx, by) < r) {
      if (travelled >= skip || Math.hypot(cx - ax, cy - ay) > skip) return i;
    }
    travelled += len;
  }
  return -1;
}

export const shellHitsTank = (s, t) => Math.hypot(s.x - t.x, s.y - t.y) < TANK_R + SHELL_R;
export function lineOfSight(a, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  return castRay(a, x0, y0, x1 - x0, y1 - y0, d + 1).dist >= d;
}

// Next cell on a shortest grid path from (fx, fy) to (tx, ty), or null.
export function nextStep(a, fx, fy, tx, ty) {
  if (fx === tx && fy === ty) return [tx, ty];
  const prev = new Int32Array(a.cols * a.rows).fill(-1), start = fy * a.cols + fx, goal = ty * a.cols + tx;
  const q = [start]; prev[start] = start;
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    if (c === goal) break;
    const x = c % a.cols, y = (c / a.cols) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (isWall(a, nx, ny)) continue;
      const k = ny * a.cols + nx;
      if (prev[k] < 0) { prev[k] = c; q.push(k); }
    }
  }
  if (prev[goal] < 0) return null;
  let c = goal;
  while (prev[c] !== start) c = prev[c];
  return [c % a.cols, (c / a.cols) | 0];
}

// Choose a firing angle at target t from shooter s: direct if in sight, else (bounces > 0) a ricochet.
// Returns { angle, bank } or null. `samples` controls how hard it searches for bank shots.
export function findShot(a, s, t, bounces = 1, samples = 0) {
  if (lineOfSight(a, s.x, s.y, t.x, t.y)) return { angle: Math.atan2(t.y - s.y, t.x - s.x), bank: false };
  if (!samples || !bounces) return null;
  let best = null;
  for (let i = 0; i < samples; i++) {
    const ang = (i / samples) * Math.PI * 2;
    const pts = ricochetPath(a, s.x, s.y, ang, bounces, 40);
    if (pts.length < 3) continue;
    const hit = pathHits(pts, t.x, t.y, TANK_R * 0.8);
    if (hit < 1) continue; // must reach the target after at least one bounce
    if (pathHits(pts, s.x, s.y, TANK_R + 0.2, 0.8) >= 0 && pathHits(pts, s.x, s.y, TANK_R + 0.2, 0.8) < hit) continue; // would hit itself first
    best = { angle: ang, bank: true }; break;
  }
  return best;
}
