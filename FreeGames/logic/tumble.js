// Tower Tumble physics: a small 2D rigid-body engine for convex polygons.
// Pure (no DOM). Screen coordinates: x right, y DOWN, gravity is +y.
//   SAT collision with reference/incident face clipping (up to 2 contact points),
//   sequential impulses with accumulated + warm-started impulses, Coulomb friction,
//   Baumgarte position correction, restitution, and island-based sleeping.
//
//   const w = createWorld({ gravity: 1000 });
//   const ground = w.add(makePoly(boxVerts(400, 40), { x: 0, y: 300, static: true }));
//   const b = w.add(makePoly(boxVerts(60, 40), { x: 0, y: 0 }));
//   w.step(1 / 60);

let nextId = 1;

export const boxVerts = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
export const regularVerts = (n, r, rot = 0) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });

// Block shapes used by the game (convex, roughly 1 "unit" = u px).
export const SHAPES = {
  cube: (u) => boxVerts(u, u),
  brick: (u) => boxVerts(u * 2, u),
  plank: (u) => boxVerts(u * 3, u * 0.5),
  tall: (u) => boxVerts(u * 0.75, u * 1.6),
  wedge: (u) => [[-u, u * 0.5], [-u * 0.45, -u * 0.5], [u * 0.45, -u * 0.5], [u, u * 0.5]], // trapezoid
  roof: (u) => [[-u * 0.8, u * 0.4], [0, -u * 0.55], [u * 0.8, u * 0.4]], // triangle
  house: (u) => [[-u * 0.6, u * 0.6], [-u * 0.6, -u * 0.1], [0, -u * 0.7], [u * 0.6, -u * 0.1], [u * 0.6, u * 0.6]],
  hex: (u) => regularVerts(6, u * 0.62, 0),
  slab: (u) => boxVerts(u * 1.6, u * 0.7),
};
export const SHAPE_IDS = Object.keys(SHAPES);

function signedArea(v) { let a = 0; for (let i = 0; i < v.length; i++) { const p = v[i], q = v[(i + 1) % v.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }

// Creates a body from convex vertices (any winding). Vertices are re-centred on the centroid.
export function makePoly(verts, { x = 0, y = 0, angle = 0, density = 1, friction = 0.6, restitution = 0.05, static: isStatic = false, data = null } = {}) {
  let v = verts.map((p) => [p[0], p[1]]);
  if (signedArea(v) < 0) v.reverse();
  // centroid
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < v.length; i++) {
    const p = v[i], q = v[(i + 1) % v.length], cr = p[0] * q[1] - q[0] * p[1];
    A += cr; cx += (p[0] + q[0]) * cr; cy += (p[1] + q[1]) * cr;
  }
  A /= 2; cx /= 6 * A; cy /= 6 * A;
  v = v.map((p) => [p[0] - cx, p[1] - cy]);
  // inertia about centroid
  let I = 0;
  for (let i = 0; i < v.length; i++) {
    const a = v[i], b = v[(i + 1) % v.length], cr = a[0] * b[1] - b[0] * a[1];
    I += cr * (a[0] * a[0] + a[1] * a[1] + a[0] * b[0] + a[1] * b[1] + b[0] * b[0] + b[1] * b[1]);
  }
  I = (density * I) / 12;
  const n = v.length;
  const local = new Float64Array(n * 2), lnorm = new Float64Array(n * 2);
  let r = 0;
  for (let i = 0; i < n; i++) {
    local[i * 2] = v[i][0]; local[i * 2 + 1] = v[i][1];
    r = Math.max(r, Math.hypot(v[i][0], v[i][1]));
    const q = v[(i + 1) % n], ex = q[0] - v[i][0], ey = q[1] - v[i][1], len = Math.hypot(ex, ey) || 1;
    lnorm[i * 2] = ey / len; lnorm[i * 2 + 1] = -ex / len;
  }
  const mass = isStatic ? 0 : density * A;
  const b = {
    id: nextId++, n, local, lnorm, wv: new Float64Array(n * 2), wn: new Float64Array(n * 2), radius: r, area: A,
    x: x + (isStatic ? 0 : 0), y, a: angle, vx: 0, vy: 0, w: 0,
    mass, invMass: isStatic ? 0 : 1 / mass, I: isStatic ? 0 : I, invI: isStatic ? 0 : 1 / I,
    friction, restitution, static: isStatic, sleeping: false, sleepT: 0, data,
    minX: 0, minY: 0, maxX: 0, maxY: 0, offset: [cx, cy],
  };
  // keep the requested x/y as the position of the ORIGINAL origin: shift by rotated centroid
  const c = Math.cos(angle), s = Math.sin(angle);
  b.x = x + c * cx - s * cy; b.y = y + s * cx + c * cy;
  updateTransform(b);
  return b;
}

export function updateTransform(b) {
  const c = Math.cos(b.a), s = Math.sin(b.a), L = b.local, N = b.lnorm, V = b.wv, M = b.wn;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < b.n * 2; i += 2) {
    const x = b.x + c * L[i] - s * L[i + 1], y = b.y + s * L[i] + c * L[i + 1];
    V[i] = x; V[i + 1] = y;
    M[i] = c * N[i] - s * N[i + 1]; M[i + 1] = s * N[i] + c * N[i + 1];
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  b.minX = minX; b.minY = minY; b.maxX = maxX; b.maxY = maxY;
}

/* ------------------------------------------------------------ collision */
// Returns [maxSeparation, faceIndex] of B's vertices against A's faces.
function maxSeparation(A, B, out) {
  let best = -Infinity, bi = 0;
  const AV = A.wv, AN = A.wn, BV = B.wv;
  for (let i = 0; i < A.n; i++) {
    const nx = AN[i * 2], ny = AN[i * 2 + 1], vx = AV[i * 2], vy = AV[i * 2 + 1];
    let m = Infinity;
    for (let j = 0; j < B.n; j++) { const d = nx * (BV[j * 2] - vx) + ny * (BV[j * 2 + 1] - vy); if (d < m) m = d; }
    if (m > best) { best = m; bi = i; }
  }
  out[0] = best; out[1] = bi;
}
const sepA = [0, 0], sepB = [0, 0];
const clip = new Float64Array(6); // x, y, id for two points

// Fills arb.c0/c1 with fresh contacts (positions, normal, separation, feature id); returns count.
// `margin` keeps nearly-touching points as speculative contacts so resting manifolds stay persistent.
export function collide(A, B, arb, margin = 0) {
  maxSeparation(A, B, sepA);
  if (sepA[0] > margin) return 0;
  maxSeparation(B, A, sepB);
  if (sepB[0] > margin) return 0;
  let R, I, face, flip;
  if (sepB[0] > sepA[0] * 0.98 + 0.05) { R = B; I = A; face = sepB[1]; flip = 1; } else { R = A; I = B; face = sepA[1]; flip = 0; }
  const nx = R.wn[face * 2], ny = R.wn[face * 2 + 1];
  const i2 = (face + 1) % R.n;
  const v1x = R.wv[face * 2], v1y = R.wv[face * 2 + 1], v2x = R.wv[i2 * 2], v2y = R.wv[i2 * 2 + 1];
  // incident edge: most anti-parallel normal
  let inc = 0, md = Infinity;
  for (let i = 0; i < I.n; i++) { const d = I.wn[i * 2] * nx + I.wn[i * 2 + 1] * ny; if (d < md) { md = d; inc = i; } }
  const j2 = (inc + 1) % I.n;
  clip[0] = I.wv[inc * 2]; clip[1] = I.wv[inc * 2 + 1]; clip[2] = inc;
  clip[3] = I.wv[j2 * 2]; clip[4] = I.wv[j2 * 2 + 1]; clip[5] = j2;
  let tx = v2x - v1x, ty = v2y - v1y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
  // clip against side planes: t·p >= t·v1  and  t·p <= t·v2
  if (!clipSeg(-tx, -ty, -(tx * v1x + ty * v1y), 16)) return 0;
  if (!clipSeg(tx, ty, tx * v2x + ty * v2y, 24)) return 0;
  let count = 0;
  for (let k = 0; k < 2; k++) {
    const px = clip[k * 3], py = clip[k * 3 + 1];
    const sep = nx * (px - v1x) + ny * (py - v1y);
    if (sep <= margin) {
      const c = count === 0 ? arb.c0 : arb.c1;
      // contact point halfway between the surfaces
      c.x = px - nx * sep * 0.5; c.y = py - ny * sep * 0.5;
      c.sep = sep;
      c.nx = flip ? -nx : nx; c.ny = flip ? -ny : ny;
      c.id = flip | (face << 1) | (clip[k * 3 + 2] << 6);
      count++;
    }
  }
  return count;
}
// keep points with n·p <= off; replaces an outside point by the intersection.
function clipSeg(nx, ny, off, idBase) {
  const d0 = nx * clip[0] + ny * clip[1] - off, d1 = nx * clip[3] + ny * clip[4] - off;
  if (d0 > 0 && d1 > 0) return false;
  if (d0 > 0 || d1 > 0) {
    const t = d0 / (d0 - d1);
    const ix = clip[0] + (clip[3] - clip[0]) * t, iy = clip[1] + (clip[4] - clip[1]) * t;
    if (d0 > 0) { clip[0] = ix; clip[1] = iy; clip[2] = idBase; } else { clip[3] = ix; clip[4] = iy; clip[5] = idBase + 1; }
  }
  return true;
}

/* ---------------------------------------------------------------- world */
const newContact = () => ({ x: 0, y: 0, nx: 0, ny: 0, sep: 0, id: -1, pn: 0, pt: 0, rax: 0, ray: 0, rbx: 0, rby: 0, mn: 0, mt: 0, bias: 0 });

export function createWorld({ gravity = 1000, iterations = 10, substeps = 2, beta = 0.2, slop = 0.6, sleepTime = 0.5, sleepLin = 6, sleepAng = 0.08, margin = 1 } = {}) {
  const bodies = [];
  const arbs = new Map(); // numeric pair key -> arbiter
  const old0 = newContact(), old1 = newContact();
  const parent = new Map(), awakeRoot = new Set(), minT = new Map();
  const world = {
    bodies, arbs, gravity, margin, iterations, substeps, beta, slop, sleepTime, sleepLin, sleepAng,
    windX: 0, // extra horizontal acceleration on awake dynamic bodies (px/s²)
    add(b) { bodies.push(b); return b; },
    remove(b) {
      const i = bodies.indexOf(b); if (i >= 0) bodies.splice(i, 1);
      for (const [k, a] of arbs) if (a.A === b || a.B === b) { if (a.A.sleeping) wake(a.A); if (a.B.sleeping) wake(a.B); arbs.delete(k); }
    },
    wake(b) { wake(b); },
    step(dt) { const h = dt / world.substeps; for (let s = 0; s < world.substeps; s++) substep(h); },
    contactsOf(b) { let n = 0; for (const a of arbs.values()) if (a.n && (a.A === b || a.B === b)) n++; return n; },
    touching(b, other) { const a = arbs.get(b.id < other.id ? b.id * 1048576 + other.id : other.id * 1048576 + b.id); return !!(a && a.n); },
    energy() { let e = 0; for (const b of bodies) if (!b.static) e += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy) + 0.5 * b.I * b.w * b.w - b.mass * world.gravity * b.y; return e; },
  };
  function wake(b) { if (!b.static) { b.sleeping = false; b.sleepT = 0; } }
  const live = (b) => !b.static && !b.sleeping;

  function find(x) { let p = parent.get(x); while (p !== x) { const gp = parent.get(p); parent.set(x, gp); x = p; p = parent.get(x); } return x; }
  function union(a, b) { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); }

  function substep(dt) {
    const invDt = 1 / dt;
    // 1. broad + narrow phase
    for (let i = 0; i < bodies.length; i++) {
      const A = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const B = bodies[j];
        if (!live(A) && !live(B)) continue; // static/sleeping pairs keep their old arbiter
        const P = A.id < B.id ? A : B, Q = P === A ? B : A;
        const key = P.id * 1048576 + Q.id;
        let arb = arbs.get(key);
        const m = world.margin;
        if (A.maxX + m < B.minX || B.maxX + m < A.minX || A.maxY + m < B.minY || B.maxY + m < A.minY) { if (arb) arbs.delete(key); continue; }
        if (!arb) { arb = { A: P, B: Q, n: 0, c0: newContact(), c1: newContact(), mu: Math.sqrt(P.friction * Q.friction), e: Math.max(P.restitution, Q.restitution) }; arbs.set(key, arb); }
        // remember old impulses for warm starting
        const on = arb.n;
        copy(old0, arb.c0); copy(old1, arb.c1);
        arb.n = collide(P, Q, arb, world.margin);
        if (!arb.n) { arbs.delete(key); continue; }
        for (let k = 0; k < arb.n; k++) {
          const c = k === 0 ? arb.c0 : arb.c1;
          c.pn = 0; c.pt = 0;
          if (on > 0 && old0.id === c.id) { c.pn = old0.pn; c.pt = old0.pt; }
          else if (on > 1 && old1.id === c.id) { c.pn = old1.pn; c.pt = old1.pt; }
        }
      }
    }
    // 2. islands: anything touching an awake body wakes up
    parent.clear();
    for (const b of bodies) if (!b.static) parent.set(b, b);
    for (const a of arbs.values()) if (a.n && !a.A.static && !a.B.static) union(a.A, a.B);
    awakeRoot.clear();
    for (const b of bodies) if (!b.static && !b.sleeping) awakeRoot.add(find(b));
    for (const b of bodies) if (!b.static && b.sleeping && awakeRoot.has(find(b))) b.sleeping = false;

    // 3. integrate forces
    for (const b of bodies) {
      if (!live(b)) continue;
      b.vy += world.gravity * dt;
      b.vx += world.windX * dt;
    }
    // 4. pre-step + warm start
    for (const a of arbs.values()) {
      if (!a.n || (!live(a.A) && !live(a.B))) continue;
      const A = a.A, B = a.B;
      for (let k = 0; k < a.n; k++) {
        const c = k === 0 ? a.c0 : a.c1;
        c.rax = c.x - A.x; c.ray = c.y - A.y; c.rbx = c.x - B.x; c.rby = c.y - B.y;
        const rnA = c.rax * c.ny - c.ray * c.nx, rnB = c.rbx * c.ny - c.rby * c.nx;
        c.mn = 1 / (A.invMass + B.invMass + A.invI * rnA * rnA + B.invI * rnB * rnB);
        const tx = c.ny, ty = -c.nx;
        const rtA = c.rax * ty - c.ray * tx, rtB = c.rbx * ty - c.rby * tx;
        c.mt = 1 / (A.invMass + B.invMass + A.invI * rtA * rtA + B.invI * rtB * rtB);
        c.bias = c.sep > 0 ? -c.sep * invDt : -world.beta * invDt * Math.min(0, c.sep + world.slop);
        const dvx = B.vx - B.w * c.rby - A.vx + A.w * c.ray, dvy = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
        const vn = dvx * c.nx + dvy * c.ny;
        if (vn < -120 && c.sep <= 0) c.bias = Math.max(c.bias, -a.e * vn);
      }
    }
    // warm start (after all relative velocities were measured, so the order doesn't matter)
    for (const a of arbs.values()) {
      if (!a.n || (!live(a.A) && !live(a.B))) continue;
      for (let k = 0; k < a.n; k++) {
        const c = k === 0 ? a.c0 : a.c1;
        const tx = c.ny, ty = -c.nx;
        applyImp(a.A, a.B, c, c.pn * c.nx + c.pt * tx, c.pn * c.ny + c.pt * ty);
      }
    }
    // 5. sequential impulses (friction first, then normal; 2-point manifolds use a block solver)
    for (let it = 0; it < world.iterations; it++) {
      for (const a of arbs.values()) {
        if (!a.n || (!live(a.A) && !live(a.B))) continue;
        const A = a.A, B = a.B;
        for (let k = 0; k < a.n; k++) {
          const c = k === 0 ? a.c0 : a.c1;
          const dvx = B.vx - B.w * c.rby - A.vx + A.w * c.ray, dvy = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
          const tx = c.ny, ty = -c.nx;
          const vt = dvx * tx + dvy * ty;
          let dPt = c.mt * -vt;
          const maxPt = a.mu * c.pn, t0 = c.pt;
          c.pt = Math.max(-maxPt, Math.min(maxPt, t0 + dPt)); dPt = c.pt - t0;
          applyImp(A, B, c, dPt * tx, dPt * ty);
        }
        if (a.n === 2 && blockSolve(a)) continue;
        for (let k = 0; k < a.n; k++) {
          const c = k === 0 ? a.c0 : a.c1;
          const dvx = B.vx - B.w * c.rby - A.vx + A.w * c.ray, dvy = B.vy + B.w * c.rbx - A.vy - A.w * c.rax;
          const vn = dvx * c.nx + dvy * c.ny;
          let dPn = c.mn * (-vn + c.bias);
          const p0 = c.pn; c.pn = Math.max(p0 + dPn, 0); dPn = c.pn - p0;
          applyImp(A, B, c, dPn * c.nx, dPn * c.ny);
        }
      }
    }
    // 6. integrate positions
    for (const b of bodies) {
      if (!live(b)) continue;
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
      // a little air drag keeps things calm
      const damp = 1 / (1 + dt * 0.05), adamp = 1 / (1 + dt * 0.4);
      b.vx *= damp; b.vy *= damp; b.w *= adamp;
      updateTransform(b);
    }
    // 7. sleeping per island
    minT.clear();
    for (const b of bodies) {
      if (!live(b)) continue;
      if (b.vx * b.vx + b.vy * b.vy < world.sleepLin * world.sleepLin && b.w * b.w < world.sleepAng * world.sleepAng) b.sleepT += dt; else b.sleepT = 0;
      const r = find(b);
      minT.set(r, Math.min(minT.has(r) ? minT.get(r) : Infinity, b.sleepT));
    }
    for (const b of bodies) {
      if (!live(b)) continue;
      if (minT.get(find(b)) >= world.sleepTime) { b.sleeping = true; b.vx = 0; b.vy = 0; b.w = 0; }
    }
  }
  // Box2D-style 2x2 LCP for the two normal impulses of a manifold. false = ill-conditioned.
  function blockSolve(a) {
    const A = a.A, B = a.B, c1 = a.c0, c2 = a.c1, nx = c1.nx, ny = c1.ny;
    const r1A = c1.rax * ny - c1.ray * nx, r1B = c1.rbx * ny - c1.rby * nx;
    const r2A = c2.rax * ny - c2.ray * nx, r2B = c2.rbx * ny - c2.rby * nx;
    const m = A.invMass + B.invMass;
    const k11 = m + A.invI * r1A * r1A + B.invI * r1B * r1B;
    const k22 = m + A.invI * r2A * r2A + B.invI * r2B * r2B;
    const k12 = m + A.invI * r1A * r2A + B.invI * r1B * r2B;
    const det = k11 * k22 - k12 * k12;
    if (k11 * k11 >= 1000 * det) return false;
    const ax = c1.pn, ay = c2.pn;
    const vn1 = (B.vx - B.w * c1.rby - A.vx + A.w * c1.ray) * nx + (B.vy + B.w * c1.rbx - A.vy - A.w * c1.rax) * ny;
    const vn2 = (B.vx - B.w * c2.rby - A.vx + A.w * c2.ray) * nx + (B.vy + B.w * c2.rbx - A.vy - A.w * c2.rax) * ny;
    const bx = vn1 - c1.bias - (k11 * ax + k12 * ay), by = vn2 - c2.bias - (k12 * ax + k22 * ay);
    let x1, x2;
    // case 1: both active
    x1 = -(k22 * bx - k12 * by) / det; x2 = -(k11 * by - k12 * bx) / det;
    if (!(x1 >= 0 && x2 >= 0)) {
      x1 = -bx / k11; x2 = 0;
      if (!(x1 >= 0 && k12 * x1 + by >= 0)) {
        x1 = 0; x2 = -by / k22;
        if (!(x2 >= 0 && k12 * x2 + bx >= 0)) {
          x1 = 0; x2 = 0;
          if (!(bx >= 0 && by >= 0)) return true; // no solution found: keep impulses
        }
      }
    }
    const d1 = x1 - ax, d2 = x2 - ay;
    c1.pn = x1; c2.pn = x2;
    applyImp(A, B, c1, d1 * nx, d1 * ny);
    applyImp(A, B, c2, d2 * nx, d2 * ny);
    return true;
  }
  function applyImp(A, B, c, px, py) {
    if (live(A)) { A.vx -= A.invMass * px; A.vy -= A.invMass * py; A.w -= A.invI * (c.rax * py - c.ray * px); }
    if (live(B)) { B.vx += B.invMass * px; B.vy += B.invMass * py; B.w += B.invI * (c.rbx * py - c.rby * px); }
  }
  return world;
}
function copy(d, s) { d.id = s.id; d.pn = s.pn; d.pt = s.pt; }

/* -------------------------------------------------------- game helpers */
// Highest point (smallest y) of the resting bodies, measured up from `baseY`.
export function towerHeight(bodies, baseY, { maxSpeed = 25, minX = -Infinity, maxX = Infinity, skip = null } = {}) {
  let top = baseY;
  for (const b of bodies) {
    if (b.static || b === skip) continue;
    if (b.vx * b.vx + b.vy * b.vy > maxSpeed * maxSpeed) continue;
    const cx = (b.minX + b.maxX) / 2;
    if (cx < minX || cx > maxX) continue;
    if (b.minY < top) top = b.minY;
  }
  return Math.max(0, baseY - top);
}
// Crane / pendulum position at time t: trolley sweeps sinusoidally, the load swings.
export function cranePos(t, { span = 160, speed = 0.6, swing = 0.25, rope = 120 } = {}) {
  const tx = Math.sin(t * speed * Math.PI) * span;
  const ang = Math.sin(t * 2.2 + 0.7) * swing;
  return { tx, ang, x: tx + Math.sin(ang) * rope, y: Math.cos(ang) * rope };
}
