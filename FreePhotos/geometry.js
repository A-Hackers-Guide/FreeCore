// Geometry for the editor, scanner and design tools: 4-point homographies
// (true perspective correction), generic inverse-mapped warps with bilinear
// sampling, lens distortion and quad helpers. Pure math on ImageData-like
// objects { data, width, height }, so it runs (and is tested) in node.

// Solves A·x = b (n×n, Gaussian elimination with partial pivoting). Returns null if singular.
export function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      if (!f) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

// Homography H (row-major, 9 numbers, H[8] = 1) mapping each src[i] → dst[i] (4 points each).
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const s = solveLinear(A, b);
  return s ? [...s, 1] : null;
}
export function applyH(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}
export function invert3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  const k = 1 / det;
  return [A * k, -(b * i - c * h) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, -(a * f - c * d) * k, C * k, -(a * h - b * g) * k, (a * e - b * d) * k];
}

// Bilinear sample of channel-interleaved RGBA at (x, y) in pixel-centre coords. Writes into out[o..o+3].
function sample(d, w, h, x, y, out, o) {
  x -= 0.5; y -= 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const xa = x0 < 0 ? 0 : x0 >= w ? w - 1 : x0, xb = x0 + 1 < 0 ? 0 : x0 + 1 >= w ? w - 1 : x0 + 1;
  const ya = y0 < 0 ? 0 : y0 >= h ? h - 1 : y0, yb = y0 + 1 < 0 ? 0 : y0 + 1 >= h ? h - 1 : y0 + 1;
  const i00 = (ya * w + xa) * 4, i10 = (ya * w + xb) * 4, i01 = (yb * w + xa) * 4, i11 = (yb * w + xb) * 4;
  for (let c = 0; c < 4; c++) {
    const top = d[i00 + c] + (d[i10 + c] - d[i00 + c]) * fx;
    const bot = d[i01 + c] + (d[i11 + c] - d[i01 + c]) * fx;
    out[o + c] = top + (bot - top) * fy;
  }
}

// Output pixel (x, y) (pixel centres) takes the source pixel fn(x, y) → [sx, sy] (or null = transparent).
export function warpMap(src, outW, outH, fn) {
  const out = new Uint8ClampedArray(outW * outH * 4);
  const { data: d, width: w, height: h } = src;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const p = fn(x + 0.5, y + 0.5);
      if (!p) continue;
      const [sx, sy] = p;
      if (sx < -1 || sy < -1 || sx > w + 1 || sy > h + 1) continue;
      sample(d, w, h, sx, sy, out, (y * outW + x) * 4);
    }
  }
  return { data: out, width: outW, height: outH };
}

// Rectify `quad` (4 corners in source px: TL, TR, BR, BL) onto an outW×outH rectangle.
export function warpQuad(src, quad, outW, outH) {
  const H = homography([[0, 0], [outW, 0], [outW, outH], [0, outH]], quad);
  if (!H) return null;
  return warpMap(src, outW, outH, (x, y) => applyH(H, x, y));
}

// Aspect (w/h) a rectified quad should have: average of opposite side lengths.
export function quadAspect(q) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const w = (d(q[0], q[1]) + d(q[3], q[2])) / 2, h = (d(q[0], q[3]) + d(q[1], q[2])) / 2;
  return h > 0 ? w / h : 1;
}
// Orders 4 points as TL, TR, BR, BL.
export function orderQuad(pts) {
  const s = pts.slice().sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  const tl = s[0], br = s[3];
  const rest = [s[1], s[2]].sort((a, b) => a[0] - a[1] - (b[0] - b[1]));
  return [tl, rest[1], br, rest[0]];
}
// Convex and non-degenerate (so the warp is sane)?
export function quadOK(q) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(z) < 1e-9) return false;
    const s = Math.sign(z);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

// Radial lens distortion correction. k in [-1, 1]: > 0 fixes barrel (bulging), < 0 fixes pincushion.
// Returns fn(x, y) for warpMap on a W×H image; `zoom` hides the empty edges when it's barrel correction.
export function lensFn(k, W, H) {
  const cx = W / 2, cy = H / 2, R = Math.hypot(cx, cy);
  const kk = -k * 0.35;
  // pincushion correction pushes the corners outside the source: zoom in just enough
  const zoom = kk > 0 ? 1 / (1 + kk) : 1;
  return (x, y) => {
    const nx = (x - cx) / R, ny = (y - cy) / R;
    const r2 = (nx * nx + ny * ny) * zoom * zoom;
    const f = (1 + kk * r2) * zoom;
    return [cx + nx * f * R, cy + ny * f * R];
  };
}

// The homography that maps output (full frame W×H) → source for a normalized quad (0..1 coords).
export function perspectiveFn(quadN, W, H) {
  const q = quadN.map(([x, y]) => [x * W, y * H]);
  const Hm = homography([[0, 0], [W, 0], [W, H], [0, H]], q);
  return Hm ? (x, y) => applyH(Hm, x, y) : null;
}
export const IDENTITY_QUAD = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
export const isIdentityQuad = (q) => !q || q.every(([x, y], i) => Math.abs(x - IDENTITY_QUAD()[i][0]) < 1e-4 && Math.abs(y - IDENTITY_QUAD()[i][1]) < 1e-4);
