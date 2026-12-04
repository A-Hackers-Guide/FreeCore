// Pocket Rally: tracks (closed centre-line splines), nearest-point / progress
// math, lap + checkpoint logic, arcade car physics and the AI driver. Pure (no DOM).

// ── tracks ────────────────────────────────────────────────────────────────
// Control points of a closed Catmull-Rom loop (world units), road width, boost
// pads (fractions of the lap) and a scenery theme.
export const TRACKS = [
  { id: "meadow", name: "Meadow Loop", theme: "meadow", width: 112, boosts: [0.12, 0.55],
    pts: [[300, 300], [900, 220], [1400, 300], [1620, 600], [1450, 950], [1050, 1030], [800, 880], [540, 1030], [250, 920], [170, 600]] },
  { id: "pines", name: "Pine Hairpins", theme: "forest", width: 104, boosts: [0.05, 0.6],
    pts: [[200, 250], [700, 200], [950, 330], [900, 490], [640, 520], [560, 660], [720, 770], [1000, 800], [1320, 620], [1500, 260], [1780, 470], [1660, 1000], [1000, 1170], [400, 1110], [150, 700]] },
  { id: "dunes", name: "Dune Dash", theme: "desert", width: 116, boosts: [0.2, 0.7],
    pts: [[200, 600], [400, 250], [1000, 190], [1500, 300], [1720, 650], [1500, 1010], [1120, 880], [900, 1110], [480, 1110], [240, 950]] },
  { id: "frost", name: "Frosty Esses", theme: "snow", width: 106, boosts: [0.33, 0.8],
    pts: [[290, 230], [650, 320], [920, 190], [1220, 350], [1520, 240], [1700, 520], [1560, 760], [1660, 980], [1580, 1130], [1120, 1170], [900, 920], [600, 1120], [240, 960], [330, 600], [200, 380]] },
  { id: "harbor", name: "Harbor Lights", theme: "night", width: 108, boosts: [0.1, 0.48],
    pts: [[200, 200], [950, 200], [1200, 290], [1600, 330], [1700, 680], [1420, 780], [1290, 870], [1240, 1110], [600, 1110], [500, 830], [200, 760]] },
  { id: "maple", name: "Maple Bend", theme: "autumn", width: 110, boosts: [0.25, 0.62],
    pts: [[300, 420], [600, 200], [1000, 360], [1400, 200], [1720, 460], [1610, 860], [1200, 1060], [900, 860], [600, 1060], [250, 860]] },
  { id: "shore", name: "Sandy Shore", theme: "beach", width: 110, boosts: [0.08, 0.52],
    pts: [[200, 300], [800, 170], [1500, 250], [1760, 600], [1620, 960], [1220, 900], [1000, 1150], [500, 1190], [240, 800]] },
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Samples the closed spline every ~`step` units.
export const TRACK_SCALE = 1.45; // control points are authored small; tracks are built bigger
export function buildTrack(def, step = 10) {
  const P = def.pts.map(([x, y]) => [x * TRACK_SCALE, y * TRACK_SCALE]), m = P.length;
  // dense sampling first, then resample evenly by arc length
  const dense = [];
  for (let i = 0; i < m; i++) {
    const a = P[(i - 1 + m) % m], b = P[i], c = P[(i + 1) % m], d = P[(i + 2) % m];
    for (let k = 0; k < 40; k++) { const t = k / 40; dense.push([catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t)]); }
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) { const p = dense[i - 1], q = dense[i % dense.length]; cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const len = cum[cum.length - 1];
  const n = Math.max(16, Math.round(len / step));
  const x = new Float64Array(n), y = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * len;
    while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), p = dense[j], q = dense[(j + 1) % dense.length];
    x[i] = p[0] + (q[0] - p[0]) * t; y[i] = p[1] + (q[1] - p[1]) * t;
  }
  const ds = len / n;
  const tx = new Float64Array(n), ty = new Float64Array(n), nx = new Float64Array(n), ny = new Float64Array(n), curv = new Float64Array(n), S = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    let dx = x[b] - x[a], dy = y[b] - y[a]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    tx[i] = dx; ty[i] = dy; nx[i] = -dy; ny[i] = dx; S[i] = i * ds;
  }
  for (let i = 0; i < n; i++) { const b = (i + 1) % n; curv[i] = (tx[i] * ty[b] - ty[i] * tx[b]) / ds; }
  // racing line: lean to the inside of corners, smoothed
  const sm = smooth(curv, 6), off = new Float64Array(n);
  for (let i = 0; i < n; i++) off[i] = Math.max(-1, Math.min(1, sm[i] * 260)) * def.width * 0.3;
  const offS = smooth(off, 5);
  const lx = new Float64Array(n), ly = new Float64Array(n);
  for (let i = 0; i < n; i++) { lx[i] = x[i] + nx[i] * offS[i]; ly[i] = y[i] + ny[i] * offS[i]; }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) { minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]); minY = Math.min(minY, y[i]); maxY = Math.max(maxY, y[i]); }
  const cpCount = 8;
  return {
    def, id: def.id, name: def.name, width: def.width, n, ds, len, x, y, tx, ty, nx, ny, curv, s: S, lx, ly, off: offS,
    boosts: (def.boosts || []).map((f) => ({ s: f * len, i: Math.round(f * n) % n })),
    cpCount, checkpoints: Array.from({ length: cpCount }, (_, k) => (k / cpCount) * len),
    bounds: { minX, minY, maxX, maxY },
  };
}
function smooth(a, r) {
  const n = a.length, out = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = -r; k <= r; k++) s += a[(i + k + n) % n]; out[i] = s / (2 * r + 1); }
  return out;
}

// Nearest point on the centre line. With `hint` (last index) only a window is searched.
// Returns { i, t, s, lat, dist } (lat > 0 = on the normal side).
const NEAR = { i: 0, t: 0, s: 0, lat: 0, dist: 0 };
export function nearest(tr, px, py, hint = -1, win = 40, out = NEAR) {
  const n = tr.n;
  let bi = 0, bd = Infinity;
  const from = hint < 0 ? 0 : hint - win, to = hint < 0 ? n : hint + win;
  for (let k = from; k < to; k++) {
    const i = ((k % n) + n) % n;
    const dx = px - tr.x[i], dy = py - tr.y[i], d = dx * dx + dy * dy;
    if (d < bd) { bd = d; bi = i; }
  }
  // refine on the two neighbouring segments
  let bI = bi, bT = 0, bD = Infinity;
  for (let q = 0; q < 2; q++) {
    const a = q === 0 ? (bi - 1 + n) % n : bi, b = (a + 1) % n;
    const sx = tr.x[b] - tr.x[a], sy = tr.y[b] - tr.y[a], L2 = sx * sx + sy * sy || 1;
    let t = ((px - tr.x[a]) * sx + (py - tr.y[a]) * sy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = tr.x[a] + sx * t, qy = tr.y[a] + sy * t, d = (px - qx) * (px - qx) + (py - qy) * (py - qy);
    if (d < bD) { bD = d; bI = a; bT = t; }
  }
  const i = bI, b = (i + 1) % n;
  const qx = tr.x[i] + (tr.x[b] - tr.x[i]) * bT, qy = tr.y[i] + (tr.y[b] - tr.y[i]) * bT;
  out.i = i; out.t = bT;
  out.s = (i + bT) * tr.ds;
  out.lat = (px - qx) * tr.nx[i] + (py - qy) * tr.ny[i];
  out.dist = Math.sqrt(bD);
  return out;
}
// Point + direction at arc length s (wraps).
export function pointAt(tr, s, lateral = 0, line = false) {
  const n = tr.n, f = ((s % tr.len) + tr.len) % tr.len / tr.ds, i = Math.floor(f) % n, b = (i + 1) % n, t = f - Math.floor(f);
  const X = line ? tr.lx : tr.x, Y = line ? tr.ly : tr.y;
  const x = X[i] + (X[b] - X[i]) * t, y = Y[i] + (Y[b] - Y[i]) * t;
  return { x: x + tr.nx[i] * lateral, y: y + tr.ny[i] * lateral, a: Math.atan2(tr.ty[i], tr.tx[i]), i };
}
export const wrapDelta = (d, L) => { d = ((d % L) + L) % L; return d > L / 2 ? d - L : d; };

// ── laps and checkpoints ─────────────────────────────────────────────────
// Progress is the unwrapped distance driven along the track. A frame can only
// add a limited amount, so cutting across the infield doesn't count.
export function createProgress(tr, s0) {
  return { prog: wrapDelta(s0, tr.len), last: s0, lap: 0, cp: 1, lapStart: 0, laps: [], done: false };
}
export function updateProgress(pr, tr, s, maxJump = 40) {
  let d = wrapDelta(s - pr.last, tr.len);
  if (d > maxJump) d = maxJump; else if (d < -maxJump) d = -maxJump;
  pr.last = s; pr.prog += d;
  // checkpoints must be crossed in order
  const L = tr.len, cps = tr.checkpoints;
  while (pr.cp < tr.cpCount && pr.prog >= pr.lap * L + cps[pr.cp]) pr.cp++;
  if (pr.cp >= tr.cpCount && pr.prog >= (pr.lap + 1) * L) { pr.lap++; pr.cp = 1; return true; }
  return false;
}
// Race order: finished cars by finish time, then by progress.
export function raceOrder(cars) {
  return cars.slice().sort((a, b) => (a.finish != null || b.finish != null ? (a.finish ?? Infinity) - (b.finish ?? Infinity) : b.pr.prog - a.pr.prog));
}

// ── car physics ──────────────────────────────────────────────────────────
export const CAR = { accel: 430, maxSpeed: 340, brake: 620, reverse: 110, drag: 0.32, grip: 9, steer: 3.1, length: 26, width: 14, radius: 12 };
export const SURF = {
  road: { grip: 1, maxSpeed: 1, drag: 1 },
  kerb: { grip: 0.95, maxSpeed: 0.97, drag: 1.2 },
  grass: { grip: 0.6, maxSpeed: 0.45, drag: 5 },
};
export function surfaceAt(tr, lat) {
  const a = Math.abs(lat), hw = tr.width / 2;
  return a <= hw ? "road" : a <= hw + 9 ? "kerb" : "grass";
}
export function newCar(x, y, a) {
  return { x, y, a, vx: 0, vy: 0, slip: 0, boost: 0, steerS: 0, speed: 0, drift: 0 };
}
// input: { steer -1..1, throttle 0..1, brake 0..1 }; surface name; skill scales top speed.
export function stepCar(c, input, surf, dt, skill = 1) {
  const S = SURF[surf] || SURF.road;
  const fx = Math.cos(c.a), fy = Math.sin(c.a), rx = -fy, ry = fx;
  let vf = c.vx * fx + c.vy * fy, vr = c.vx * rx + c.vy * ry;
  const boosting = c.boost > 0;
  const maxV = CAR.maxSpeed * S.maxSpeed * skill * (boosting ? 1.4 : 1);
  // engine / brakes
  if (input.throttle > 0 && vf < maxV) vf += CAR.accel * (boosting ? 1.6 : 1) * input.throttle * dt * Math.max(0.15, 1 - Math.max(0, vf) / maxV);
  if (vf > maxV) vf += (maxV - vf) * Math.min(1, dt * 2.5);
  if (input.brake > 0) {
    if (vf > 8) vf = Math.max(0, vf - CAR.brake * input.brake * dt);
    else if (vf > -CAR.reverse) vf -= 240 * input.brake * dt;
  }
  vf -= vf * CAR.drag * S.drag * dt * (input.throttle > 0 ? 0.3 : 1);
  if (input.throttle <= 0 && input.brake <= 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 40 * dt);
  // steering (smoothed), weaker when slow, reversed when backing up
  c.steerS += (input.steer - c.steerS) * Math.min(1, dt * 12);
  const sp = Math.abs(vf);
  const steerK = Math.min(1, sp / 80) * (1 - 0.3 * Math.min(1, Math.max(0, sp - 220) / 160));
  c.a += c.steerS * CAR.steer * steerK * Math.sign(vf || 1) * dt;
  // lateral grip: hard turns at speed break traction into a drift
  const wantDrift = Math.abs(c.steerS) > 0.75 && sp > 210 && input.throttle > 0;
  c.drift += ((wantDrift ? 1 : 0) - c.drift) * Math.min(1, dt * (wantDrift ? 3 : 2));
  const grip = CAR.grip * S.grip * (1 - 0.62 * c.drift);
  vr *= Math.exp(-grip * dt);
  // velocity in the new heading
  const nfx = Math.cos(c.a), nfy = Math.sin(c.a), nrx = -nfy, nry = nfx;
  c.vx = nfx * vf + nrx * vr; c.vy = nfy * vf + nry * vr;
  c.x += c.vx * dt; c.y += c.vy * dt;
  c.slip = Math.abs(vr);
  c.speed = Math.hypot(c.vx, c.vy);
  if (c.boost > 0) c.boost -= dt;
  return c;
}
// Keeps a car inside the tyre walls; returns the impact speed (0 if none).
export function wallCheck(c, tr, near, margin = 70) {
  const lim = tr.width / 2 + margin;
  if (Math.abs(near.lat) <= lim) return 0;
  const sgn = Math.sign(near.lat), i = near.i, nx = tr.nx[i] * sgn, ny = tr.ny[i] * sgn;
  const over = Math.abs(near.lat) - lim;
  c.x -= nx * over; c.y -= ny * over;
  const vn = c.vx * nx + c.vy * ny;
  if (vn > 0) { c.vx -= 1.5 * vn * nx; c.vy -= 1.5 * vn * ny; c.vx *= 0.8; c.vy *= 0.8; return vn; }
  return 0;
}
// Pushes overlapping cars apart (equal mass, slightly bouncy).
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), R = CAR.radius * 2;
  if (d >= R || d === 0) return 0;
  const nx = dx / d, ny = dy / d, o = (R - d) / 2;
  a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
  const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rv < 0) { const j = -rv * 0.9; a.vx -= nx * j; a.vy -= ny * j; b.vx += nx * j; b.vy += ny * j; return -rv; }
  return 0;
}

// ── AI ───────────────────────────────────────────────────────────────────
// Follows the racing line (plus a personal lane offset) and brakes for corners.
export function aiInput(c, tr, near, skill = 1, lane = 0, out = { steer: 0, throttle: 0, brake: 0 }) {
  const sp = c.speed;
  const look = 55 + sp * 0.42;
  const t = pointAt(tr, near.s + look, lane, true);
  const want = Math.atan2(t.y - c.y, t.x - c.x);
  let da = want - c.a; da = Math.atan2(Math.sin(da), Math.cos(da));
  out.steer = Math.max(-1, Math.min(1, da * 2.6));
  // corner speed from the sharpest curvature in the braking window
  let k = 0;
  const win = Math.ceil((80 + sp * 1.1) / tr.ds), i0 = near.i;
  for (let j = 2; j < win; j++) k = Math.max(k, Math.abs(tr.curv[(i0 + j) % tr.n]));
  const vmax = Math.min(CAR.maxSpeed * skill, Math.sqrt((1500 * skill) / Math.max(k, 1e-4)));
  out.throttle = sp < vmax * 0.97 ? 1 : 0;
  out.brake = sp > vmax * 1.08 ? 1 : 0;
  if (Math.abs(da) > 1.2 && sp > 120) { out.throttle = 0; out.brake = 0.6; }
  return out;
}

// ── ghosts ───────────────────────────────────────────────────────────────
// Best-lap replay sampled at 10 Hz as rounded ints: [x, y, angle×100, ...].
export const GHOST_HZ = 10;
export function ghostPose(g, t, out = { x: 0, y: 0, a: 0 }) {
  const p = g.pts, n = p.length / 3;
  if (!n) return null;
  const f = Math.max(0, t * GHOST_HZ), i = Math.min(n - 1, Math.floor(f)), j = Math.min(n - 1, i + 1), k = f - Math.floor(f);
  out.x = p[i * 3] + (p[j * 3] - p[i * 3]) * k; out.y = p[i * 3 + 1] + (p[j * 3 + 1] - p[i * 3 + 1]) * k;
  let a0 = p[i * 3 + 2] / 100, a1 = p[j * 3 + 2] / 100; let da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
  out.a = a0 + da * k;
  return out;
}
export const fmtLap = (ms) => { const s = Math.max(0, ms) / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0")}`; };
