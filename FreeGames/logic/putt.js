// Putt Park: 18 original mini-golf holes + ball physics. Pure (no DOM).
// Holes are authored on a 10 × 16 grid (1 grid = 30 units); built holes use units.
//   const h = buildHole(HOLES[0]); const ball = { x, y, vx, vy }; stepBall(h, ball, t, dt) → events

export const G = 30;               // units per grid square
export const BALL_R = 5.5;
export const CUP_R = 9.5;
export const MAX_SPEED = 640;      // units/s at full power
export const CAPTURE_SPEED = 225;  // slower than this over the cup → in
export const MAX_STROKES = 10;     // pick-up limit per hole
export const WALL_E = 0.72;        // wall restitution
export const BUMPER_E = 1.15;
const STATIC_SLOPE = 85;           // slope accel a still ball resists

const R = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1];

// ── the course ────────────────────────────────────────────────────────────
// walls: closed loops (first = outer edge). sand / water: polygons.
// slopes: { poly, fx, fy } constant push (units/s²) or { cx, cy, r, k } radial (k > 0 pushes outward).
// bumpers: [x, y, r]. spinners: { x, y, len, speed, phase }. sliders: { x1, y1, x2, y2, w, h, period }.
// tunnels: { a: [x, y], b: [x, y], dir (degrees, 0 = right, -90 = up) }.
export const HOLES = [
  { name: "First Steps", par: 2, walls: [R(3, 1, 7, 15)], tee: [5, 13.5], cup: [5, 3] },
  { name: "Elbow Room", par: 3, walls: [[1, 1, 9, 1, 9, 5, 5, 5, 5, 15, 1, 15]], tee: [3, 13.5], cup: [7.4, 3] },
  { name: "Mushroom Patch", par: 2, walls: [R(2, 1, 8, 15)], bumpers: [[3.8, 8.4, 0.6], [6.2, 6.4, 0.6], [5, 10.8, 0.5]], tee: [5, 13.6], cup: [5, 2.8] },
  { name: "Up the Lane", par: 3, walls: [R(2.5, 1, 7.5, 15)], slopes: [{ poly: R(2.5, 5, 7.5, 10), fx: 0, fy: 160 }], tee: [5, 13.5], cup: [5, 3] },
  { name: "Seaside Shuffle", par: 3, walls: [R(2, 1, 8, 15)], sand: [[3, 4.6, 7, 4.6, 6.4, 6.4, 3.6, 6.4], R(2, 8.2, 4.4, 10.2)], tee: [5, 13.5], cup: [5, 2.6] },
  { name: "Brook Bridge", par: 3, walls: [R(1.5, 1, 8.5, 15)], water: [R(1.5, 7, 5.5, 8.6), R(7, 7, 8.5, 8.6)], tee: [3, 13.5], cup: [7, 3] },
  { name: "Whirligig", par: 3, walls: [R(2.5, 1, 7.5, 15)], spinners: [{ x: 5, y: 8, len: 2.1, speed: 1.4 }], tee: [5, 13.5], cup: [5, 3] },
  { name: "Zig and Zag", par: 3, walls: [R(1, 1, 9, 15), R(1, 10, 6.5, 10.6), R(3.5, 5, 9, 5.6)], tee: [2.5, 13.5], cup: [2.5, 2.8] },
  { name: "Rabbit Burrow", par: 2, walls: [R(1, 1, 9, 15), R(1, 8, 9, 8.6)], tunnels: [{ a: [5, 10.4], b: [5, 6.6], dir: -90 }], tee: [5, 13.6], cup: [3, 3] },

  { name: "Diamond Isle", par: 3, walls: [[5, 0.6, 9.4, 8, 5, 15.4, 0.6, 8], [5, 5.5, 6.8, 8, 5, 10.5, 3.2, 8]], tee: [5, 14], cup: [5, 2.2] },
  { name: "Gatekeeper", par: 3, walls: [R(2, 1, 8, 15), R(2, 7.6, 4, 8.2), R(6, 7.6, 8, 8.2)], sliders: [{ x1: 3.2, y1: 7.9, x2: 6.8, y2: 7.9, w: 1.6, h: 0.6, period: 2.8 }], tee: [5, 13.5], cup: [5, 3] },
  { name: "The Funnel", par: 2, walls: [[2.5, 1, 7.5, 1, 8.5, 2, 8.5, 15, 1.5, 15, 1.5, 2]], slopes: [{ cx: 5, cy: 4.6, r: 3.6, k: -150 }], bumpers: [[2.6, 9, 0.45], [7.4, 9, 0.45]], tee: [5, 13.5], cup: [5, 4.6] },
  { name: "Lagoon Path", par: 3, walls: [R(1, 1, 9, 15)], water: [R(1, 6, 4.2, 9), R(5.8, 6, 9, 9)], sand: [R(3.4, 1.6, 6.6, 2.2)], tee: [5, 13.5], cup: [5, 3.4] },
  { name: "Bumper Garden", par: 3, walls: [R(1, 1, 9, 15), [1, 9, 3.5, 11, 1, 11], [9, 9, 9, 11, 6.5, 11]], bumpers: [[3, 6, 0.5], [7, 6, 0.5], [5, 7.6, 0.55], [4, 4, 0.45], [6, 4, 0.45]], tee: [5, 13.6], cup: [5, 2.3] },
  { name: "Twin Mills", par: 3, walls: [R(2, 1, 8, 15)], spinners: [{ x: 5, y: 10.5, len: 1.9, speed: 1.2 }, { x: 5, y: 5.6, len: 1.9, speed: -1.6, phase: 0.8 }], tee: [5, 13.6], cup: [5, 2.6] },
  { name: "Switchback", par: 4, walls: [[1, 15, 4.5, 15, 4.5, 5, 5.5, 5, 5.5, 15, 9, 15, 9, 1, 1, 1]], slopes: [{ poly: R(5.5, 6, 9, 12), fx: 0, fy: 110 }], tee: [2.75, 13.5], cup: [7.25, 13] },
  { name: "Little Volcano", par: 3, walls: [R(1.5, 1, 8.5, 15)], slopes: [{ cx: 5, cy: 5, r: 3, k: 160 }], sand: [R(3, 9.6, 7, 10.4)], tee: [5, 13.5], cup: [5, 5] },
  { name: "Grand Finale", par: 4, walls: [R(1, 1, 9, 15), R(1, 9.5, 6.5, 10.1)], water: [R(1, 3.8, 3.2, 7)], spinners: [{ x: 5.4, y: 6.2, len: 1.7, speed: 1.5 }], tunnels: [{ a: [2.2, 12.6], b: [7.8, 3], dir: 180 }], tee: [4.5, 13.5], cup: [4, 2.6] },
];

export const COURSES = { front: [0, 9], back: [9, 18], all: [0, 18] };
export const courseHoles = (id) => { const [a, b] = COURSES[id] || COURSES.front; return Array.from({ length: b - a }, (_, i) => a + i); };
export const parTotal = (idxs) => idxs.reduce((s, i) => s + HOLES[i].par, 0);
export const totalStrokes = (row) => row.reduce((s, v) => s + (v || 0), 0);
export function scoreName(strokes, par) {
  if (strokes === 1) return "Hole in one!";
  const d = strokes - par;
  return d <= -3 ? "Albatross!" : d === -2 ? "Eagle!" : d === -1 ? "Birdie!" : d === 0 ? "Par" : d === 1 ? "Bogey" : d === 2 ? "Double bogey" : "+" + d;
}

// ── building ──────────────────────────────────────────────────────────────
const scalePoly = (p) => p.map((v) => v * G);
export function buildHole(def) {
  const walls = def.walls.map(scalePoly);
  const segs = [];
  for (const p of walls) for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; segs.push(p[i], p[i + 1], p[j], p[j + 1]); }
  const outer = walls[0];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < outer.length; i += 2) { minX = Math.min(minX, outer[i]); maxX = Math.max(maxX, outer[i]); minY = Math.min(minY, outer[i + 1]); maxY = Math.max(maxY, outer[i + 1]); }
  return {
    def, name: def.name, par: def.par,
    walls, outer, islands: walls.slice(1), segs: new Float64Array(segs),
    bounds: { minX, minY, maxX, maxY },
    tee: [def.tee[0] * G, def.tee[1] * G], cup: [def.cup[0] * G, def.cup[1] * G],
    sand: (def.sand || []).map(scalePoly), water: (def.water || []).map(scalePoly),
    slopes: (def.slopes || []).map((s) => (s.poly ? { poly: scalePoly(s.poly), fx: s.fx, fy: s.fy } : { cx: s.cx * G, cy: s.cy * G, r: s.r * G, k: s.k })),
    bumpers: (def.bumpers || []).map(([x, y, r]) => ({ x: x * G, y: y * G, r: r * G })),
    spinners: (def.spinners || []).map((s) => ({ x: s.x * G, y: s.y * G, len: s.len * G, speed: s.speed, phase: s.phase || 0 })),
    sliders: (def.sliders || []).map((s) => ({ x1: s.x1 * G, y1: s.y1 * G, x2: s.x2 * G, y2: s.y2 * G, w: s.w * G, h: s.h * G, period: s.period })),
    tunnels: (def.tunnels || []).map((t) => ({ ax: t.a[0] * G, ay: t.a[1] * G, bx: t.b[0] * G, by: t.b[1] * G, dir: (t.dir * Math.PI) / 180 })),
  };
}

export function pointInPoly(p, x, y) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// spinner arm endpoints and angular speed at time t
export function spinnerAt(s, t) { const a = s.phase + s.speed * t; return { a, c: Math.cos(a), s: Math.sin(a) }; }
export function sliderAt(s, t) {
  const w = (2 * Math.PI) / s.period, k = (1 - Math.cos(w * t)) / 2, dk = (Math.sin(w * t) * w) / 2;
  return { x: s.x1 + (s.x2 - s.x1) * k, y: s.y1 + (s.y2 - s.y1) * k, vx: (s.x2 - s.x1) * dk, vy: (s.y2 - s.y1) * dk };
}
export const inSand = (h, x, y) => h.sand.some((p) => pointInPoly(p, x, y));
export const inWater = (h, x, y) => h.water.some((p) => pointInPoly(p, x, y));
export const onCourse = (h, x, y) => pointInPoly(h.outer, x, y) && !h.islands.some((p) => pointInPoly(p, x, y));
export function slopeAt(h, x, y) {
  let fx = 0, fy = 0;
  for (const s of h.slopes) {
    if (s.poly) { if (pointInPoly(s.poly, x, y)) { fx += s.fx; fy += s.fy; } }
    else {
      const dx = x - s.cx, dy = y - s.cy, d = Math.hypot(dx, dy);
      if (d < s.r && d > 0.5) { const k = s.k * (1 - d / s.r) * Math.min(1, d / 18); fx += (dx / d) * k; fy += (dy / d) * k; }
    }
  }
  return [fx, fy];
}

// ── physics ───────────────────────────────────────────────────────────────
// Rolling resistance (units/s²): a constant part plus a speed part.
export const friction = (sand, v) => (sand ? 560 + 2.4 * v : 62 + 0.85 * v);

// Circle vs (possibly moving) segment; returns impact speed or 0.
export function hitSegment(b, x1, y1, x2, y2, rad, svx, svy, e) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1e-9;
  let t = ((b.x - x1) * dx + (b.y - y1) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = x1 + dx * t, cy = y1 + dy * t;
  let ox = b.x - cx, oy = b.y - cy;
  const RR = BALL_R + rad, d2 = ox * ox + oy * oy;
  if (d2 >= RR * RR) return 0;
  let d = Math.sqrt(d2);
  if (d < 1e-6) { const l = Math.sqrt(L2); ox = -dy / l; oy = dx / l; d = 1; } else { ox /= d; oy /= d; }
  b.x = cx + ox * RR; b.y = cy + oy * RR;
  const vn = (b.vx - svx) * ox + (b.vy - svy) * oy;
  if (vn >= 0) return 0;
  b.vx -= (1 + e) * vn * ox; b.vy -= (1 + e) * vn * oy;
  return -vn;
}

// Advances the ball by dt (sub-stepped). ball: { x, y, vx, vy, still, tunnelCd }.
// Returns { holed, water, wall (impact speed), bumper, tunnel, sand, out }.
export function stepBall(h, b, t, dt, ev = { holed: false, water: false, wall: 0, bumper: false, tunnel: false, sand: false, out: false, lip: false }) {
  const n = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h_ = dt / n;
  for (let k = 0; k < n; k++) {
    const tt = t + h_ * k;
    const [sx, sy] = slopeAt(h, b.x, b.y);
    const sand = inSand(h, b.x, b.y);
    ev.sand = sand;
    let v = Math.hypot(b.vx, b.vy);
    if (b.still) {
      if (Math.hypot(sx, sy) <= STATIC_SLOPE) continue;
      b.still = false;
    }
    // slope
    b.vx += sx * h_; b.vy += sy * h_;
    // rolling friction
    v = Math.hypot(b.vx, b.vy);
    if (v > 0) { const dv = Math.min(v, friction(sand, v) * h_); b.vx -= (b.vx / v) * dv; b.vy -= (b.vy / v) * dv; }
    b.x += b.vx * h_; b.y += b.vy * h_;
    if (b.tunnelCd > 0) b.tunnelCd -= h_;
    // walls
    const S = h.segs;
    for (let i = 0; i < S.length; i += 4) { const imp = hitSegment(b, S[i], S[i + 1], S[i + 2], S[i + 3], 0, 0, 0, WALL_E); if (imp > ev.wall) ev.wall = imp; }
    // bumpers
    for (const m of h.bumpers) {
      const dx = b.x - m.x, dy = b.y - m.y, d = Math.hypot(dx, dy), RR = m.r + BALL_R;
      if (d < RR && d > 0) {
        const nx = dx / d, ny = dy / d; b.x = m.x + nx * RR; b.y = m.y + ny * RR;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= (1 + BUMPER_E) * vn * nx; b.vy -= (1 + BUMPER_E) * vn * ny; const out = b.vx * nx + b.vy * ny; if (out < 140) { b.vx += (140 - out) * nx; b.vy += (140 - out) * ny; } ev.bumper = true; }
      }
    }
    // spinners: two capsule arms plus a hub
    for (const s of h.spinners) {
      const p = spinnerAt(s, tt);
      const ex = p.c * s.len, ey = p.s * s.len;
      // velocity of the closest arm point = ω × r (approximate using the ball's projection)
      const rx = b.x - s.x, ry = b.y - s.y;
      const proj = Math.max(-s.len, Math.min(s.len, rx * p.c + ry * p.s));
      const px = p.c * proj, py = p.s * proj;
      const imp = hitSegment(b, s.x - ex, s.y - ey, s.x + ex, s.y + ey, 4, -s.speed * py, s.speed * px, 0.6);
      if (imp > ev.wall) ev.wall = imp;
      hitSegment(b, s.x, s.y, s.x, s.y, 7, 0, 0, 0.6);
    }
    // sliders: four moving edges
    for (const s of h.sliders) {
      const p = sliderAt(s, tt), hw = s.w / 2, hh = s.h / 2;
      const x0 = p.x - hw, x1 = p.x + hw, y0 = p.y - hh, y1 = p.y + hh;
      let imp = hitSegment(b, x0, y0, x1, y0, 0, p.vx, p.vy, 0.7);
      imp = Math.max(imp, hitSegment(b, x1, y0, x1, y1, 0, p.vx, p.vy, 0.7));
      imp = Math.max(imp, hitSegment(b, x1, y1, x0, y1, 0, p.vx, p.vy, 0.7));
      imp = Math.max(imp, hitSegment(b, x0, y1, x0, y0, 0, p.vx, p.vy, 0.7));
      if (imp > ev.wall) ev.wall = imp;
    }
    // tunnels
    for (const tn of h.tunnels) {
      if (b.tunnelCd > 0) break;
      if (Math.hypot(b.x - tn.ax, b.y - tn.ay) < 11) {
        const sp = Math.max(160, Math.hypot(b.vx, b.vy) * 0.9);
        b.x = tn.bx + Math.cos(tn.dir) * 4; b.y = tn.by + Math.sin(tn.dir) * 4;
        b.vx = Math.cos(tn.dir) * sp; b.vy = Math.sin(tn.dir) * sp;
        b.tunnelCd = 0.6; ev.tunnel = true;
      }
    }
    // cup
    const cdx = h.cup[0] - b.x, cdy = h.cup[1] - b.y, cd = Math.hypot(cdx, cdy);
    v = Math.hypot(b.vx, b.vy);
    if (cd < CUP_R) {
      if (v < CAPTURE_SPEED) { b.x = h.cup[0]; b.y = h.cup[1]; b.vx = b.vy = 0; ev.holed = true; return ev; }
      // too fast: the lip tugs it toward the centre and slows it a little
      const pull = 900 * h_;
      b.vx += (cdx / (cd || 1)) * pull; b.vy += (cdy / (cd || 1)) * pull;
      b.vx *= 0.995; b.vy *= 0.995; ev.lip = true;
    }
    // hazards
    if (inWater(h, b.x, b.y)) { b.vx = b.vy = 0; ev.water = true; return ev; }
    if (!onCourse(h, b.x, b.y)) { b.vx = b.vy = 0; ev.out = true; return ev; }
    // stopping
    v = Math.hypot(b.vx, b.vy);
    const sl = Math.hypot(...slopeAt(h, b.x, b.y));
    if (v < 4 && sl <= STATIC_SLOPE) { b.vx = b.vy = 0; b.still = true; }
  }
  return ev;
}

export function shoot(b, angle, power) {
  const p = Math.max(0, Math.min(1, power));
  b.vx = Math.cos(angle) * MAX_SPEED * p; b.vy = Math.sin(angle) * MAX_SPEED * p; b.still = false;
}

// Simulates one shot to the end. Returns { x, y, holed, water, time }.
export function simulate(h, x, y, angle, power, t0 = 0, maxT = 20, dt = 1 / 60) {
  const b = { x, y, vx: 0, vy: 0, still: false, tunnelCd: 0 };
  shoot(b, angle, power);
  let t = t0;
  const ev = { holed: false, water: false, wall: 0, bumper: false, tunnel: false, sand: false, out: false, lip: false };
  while (t - t0 < maxT) {
    stepBall(h, b, t, dt, ev);
    t += dt;
    if (ev.holed || ev.water || ev.out) break;
    if (b.still) break;
  }
  return { x: b.x, y: b.y, holed: ev.holed, water: ev.water || ev.out, time: t - t0 };
}

// Path distance (in grid cells of half a square) from every cell to the cup, through tunnels.
// Used by the tests to prove every hole can be played, and for the aim hint.
export function distanceField(h, cell = G / 2) {
  const { minX, minY, maxX, maxY } = h.bounds;
  const cols = Math.ceil((maxX - minX) / cell), rows = Math.ceil((maxY - minY) / cell);
  const free = new Uint8Array(cols * rows), dist = new Float64Array(cols * rows).fill(Infinity);
  const cx = (i) => minX + (i + 0.5) * cell, cy = (j) => minY + (j + 0.5) * cell;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = cx(i), y = cy(j);
    free[j * cols + i] = onCourse(h, x, y) && !inWater(h, x, y) ? 1 : 0;
  }
  const idx = (x, y) => { const i = Math.floor((x - minX) / cell), j = Math.floor((y - minY) / cell); return i < 0 || j < 0 || i >= cols || j >= rows ? -1 : j * cols + i; };
  // segments block movement between neighbouring cells
  const blocked = (a, b) => {
    const ax = cx(a % cols), ay = cy((a / cols) | 0), bx = cx(b % cols), by = cy((b / cols) | 0);
    const S = h.segs;
    for (let k = 0; k < S.length; k += 4) if (segX(ax, ay, bx, by, S[k], S[k + 1], S[k + 2], S[k + 3])) return true;
    return false;
  };
  const q = [];
  const start = idx(h.cup[0], h.cup[1]);
  dist[start] = 0; q.push(start);
  const tunnelInto = new Map(); // exit cell -> entrance cell
  for (const t of h.tunnels) tunnelInto.set(idx(t.bx, t.by), idx(t.ax, t.ay));
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi], i = c % cols, j = (c / cols) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      const n = nj * cols + ni;
      if (!free[n] || dist[n] !== Infinity || blocked(c, n)) continue;
      dist[n] = dist[c] + 1; q.push(n);
    }
    if (tunnelInto.has(c)) { const e = tunnelInto.get(c); if (e >= 0 && dist[e] === Infinity) { dist[e] = dist[c] + 1; q.push(e); } }
  }
  return { at: (x, y) => { const k = idx(x, y); return k < 0 ? Infinity : dist[k]; }, cols, rows };
}
function segX(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (d === 0) return false;
  const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1;
}

// Greedy shot search: tries a fan of angles/powers and returns the shot that ends
// closest (by path distance) to the cup. Used by tests (and could power a hint).
export function bestShot(h, x, y, t0 = 0, field = distanceField(h), { angles = 48, powers = [0.15, 0.25, 0.35, 0.5, 0.65, 0.8, 1] } = {}) {
  let best = null;
  for (let ai = 0; ai < angles; ai++) {
    const a = (ai / angles) * Math.PI * 2;
    for (const p of powers) {
      const r = simulate(h, x, y, a, p, t0, 14, 1 / 60);
      const score = r.holed ? -1 : r.water ? Infinity : field.at(r.x, r.y) + Math.hypot(r.x - h.cup[0], r.y - h.cup[1]) * 0.001;
      if (!best || score < best.score) best = { a, p, score, r };
    }
  }
  return best;
}
