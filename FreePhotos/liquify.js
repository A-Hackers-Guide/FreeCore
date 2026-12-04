// Liquify: push, bloat, pucker, twirl and restore brushes, stored as strokes in
// the recipe (`liquify: [...]`) and turned into a displacement field that
// warps the frame (after crop-independent geometry, so masks and crops line up).
// Pure maths, no DOM: the field is a small grid sampled bilinearly, so the same
// strokes give the same result at preview and full size.
//
// Coordinates: strokes live in the frame (0..1 both ways). Internally we work in
// "square units" where the short side of the frame is 1, so circles stay round.

const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
export const LIQUIFY_MODES = [["push", "Push"], ["bloat", "Bloat"], ["pucker", "Pucker"], ["twirl", "Twirl"], ["restore", "Restore"]];
const MODES = new Set(LIQUIFY_MODES.map(([m]) => m));

export function normalizeLiquify(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const s of list.slice(0, 400)) {
    if (!s || !MODES.has(s.m) || !Array.isArray(s.pts) || !s.pts.length) continue;
    const pts = s.pts.slice(0, 2000).map((p) => [clampN(+p[0] || 0, -0.5, 1.5), clampN(+p[1] || 0, -0.5, 1.5)]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (pts.length) out.push({ m: s.m, r: clampN(+s.r || 0.08, 0.005, 0.6), s: clampN(s.s == null ? 0.5 : +s.s, 0.02, 1), pts });
  }
  return out.length ? out : null;
}

// Grid size for a frame aspect: ~`res` cells on the long side.
export function fieldSize(aspect, res = 96) {
  return aspect >= 1 ? { gw: res, gh: Math.max(8, Math.round(res / aspect)) } : { gw: Math.max(8, Math.round(res * aspect)), gh: res };
}

// Builds the inverse displacement field: an output point p samples the source
// at p + D(p) (square units). Returns { gw, gh, ax, ay, dx: Float32Array, dy }.
export function liquifyField(strokes, aspect, res = 96) {
  const { gw, gh } = fieldSize(aspect, res);
  const ax = aspect >= 1 ? aspect : 1, ay = aspect >= 1 ? 1 : 1 / aspect; // frame size in square units
  const dx = new Float32Array(gw * gh), dy = new Float32Array(gw * gh);
  const gx = (i) => (i / (gw - 1)) * ax, gy = (j) => (j / (gh - 1)) * ay;
  const dab = (mode, cx, cy, R, s, mvx, mvy) => {
    const i0 = Math.max(0, Math.floor(((cx - R) / ax) * (gw - 1))), i1 = Math.min(gw - 1, Math.ceil(((cx + R) / ax) * (gw - 1)));
    const j0 = Math.max(0, Math.floor(((cy - R) / ay) * (gh - 1))), j1 = Math.min(gh - 1, Math.ceil(((cy + R) / ay) * (gh - 1)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = gx(i), py = gy(j), ddx = px - cx, ddy = py - cy;
      const d = Math.sqrt(ddx * ddx + ddy * ddy) / R;
      if (d >= 1) continue;
      const f = (1 - d * d) * (1 - d * d) * s; // smooth falloff
      const k = j * gw + i;
      if (mode === "push") { dx[k] -= mvx * f; dy[k] -= mvy * f; }
      else if (mode === "bloat") { dx[k] -= ddx * f * 0.12; dy[k] -= ddy * f * 0.12; }
      else if (mode === "pucker") { dx[k] += ddx * f * 0.12; dy[k] += ddy * f * 0.12; }
      else if (mode === "twirl") { const a = f * 0.12; dx[k] += -ddy * a; dy[k] += ddx * a; }
      else if (mode === "restore") { const q = 1 - Math.min(1, f * 0.6); dx[k] *= q; dy[k] *= q; }
    }
  };
  for (const st of strokes || []) {
    const R = st.r, s = st.s;
    let prev = null;
    for (const p of st.pts) {
      const x = p[0] * ax, y = p[1] * ay;
      if (st.m === "push") {
        if (prev) {
          const mx = x - prev[0], my = y - prev[1], len = Math.hypot(mx, my);
          const steps = Math.max(1, Math.ceil(len / (R * 0.25)));
          for (let k = 1; k <= steps; k++) { const t = k / steps; dab("push", prev[0] + mx * t, prev[1] + my * t, R, s, mx / steps, my / steps); }
        }
      } else {
        if (prev) {
          const mx = x - prev[0], my = y - prev[1], len = Math.hypot(mx, my);
          const steps = Math.floor(len / (R * 0.3));
          for (let k = 1; k <= steps; k++) { const t = k / (steps + 1); dab(st.m, prev[0] + mx * t, prev[1] + my * t, R, s, 0, 0); }
        }
        dab(st.m, x, y, R, s, 0, 0);
      }
      prev = [x, y];
    }
  }
  return { gw, gh, ax, ay, dx, dy };
}

// Bilinear sample of the field at square-unit point (x, y) → [dx, dy].
export function sampleField(F, x, y) {
  const fx = clampN((x / F.ax) * (F.gw - 1), 0, F.gw - 1), fy = clampN((y / F.ay) * (F.gh - 1), 0, F.gh - 1);
  const i = Math.min(F.gw - 2, Math.floor(fx)), j = Math.min(F.gh - 2, Math.floor(fy));
  const u = fx - i, v = fy - j, k = j * F.gw + i;
  const L = (a) => (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + F.gw] * (1 - u) + a[k + F.gw + 1] * u) * v;
  return [L(F.dx), L(F.dy)];
}
// Source pixel for output pixel (px, py) of a W×H frame, or the same point when untouched.
export function liquifyMapper(F, W, H) {
  const S = Math.min(W, H); // pixels per square unit
  return (px, py) => { const [ddx, ddy] = sampleField(F, px / S, py / S); return [px + ddx * S, py + ddy * S]; };
}
export const fieldMax = (F) => { let m = 0; for (let k = 0; k < F.dx.length; k++) m = Math.max(m, Math.abs(F.dx[k]), Math.abs(F.dy[k])); return m; };
