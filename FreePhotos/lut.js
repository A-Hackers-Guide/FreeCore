// 3D colour lookup tables (.cube, the Adobe / Resolve format): parse, apply
// (trilinear), store compactly and make a .cube from any colour pipeline, so a
// FreePhotos look can be used in Lightroom, Photoshop, Resolve or a camera.
// Pure (no DOM): the registry below is filled by luts.js from IndexedDB.
//
//   parseCube(text)          → { title, kind: "3d"|"1d", size, data: Float32Array, min, max } or throws
//   applyLUT(img, lut, k)    mixes the LUT result in by k (0..1), mutates img.data
//   packLut / unpackLut      8-bit base64 storage (small enough for the suite backup)
//   identityImage(n)         n³ pixels in .cube order; run a colour pass on it, then
//   cubeFromImage(img, n)    → .cube text

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// Round 8 (security audit): a .cube is untrusted text. The file size and the number of
// entries are capped (the biggest real LUT, 129³, is ~6.4 M numbers), DOMAIN lines need
// three finite numbers, and LUTs read back from storage (or a restored backup) are
// validated before the pixel pipeline uses them.
export const MAX_CUBE_BYTES = 96 * 1048576;
const MAX_3D = 129, MAX_1D = 65536;
const MAX_VALUES = MAX_3D ** 3 * 3;
const triple = (a) => (a.length === 3 && a.every((v) => Number.isFinite(v)) ? a : null);

export function parseCube(text) {
  const str = String(text || "");
  if (str.length > MAX_CUBE_BYTES) throw new Error("This .cube file is too big.");
  const lines = str.split(/\r?\n/);
  let title = "", size = 0, kind = "", min = [0, 0, 0], max = [1, 1, 1];
  const vals = [];
  for (let raw of lines) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const first = line.charCodeAt(0);
    if ((first >= 48 && first <= 57) || first === 45 || first === 46 || first === 43) {
      const p = line.split(/\s+/);
      if (p.length < 3) throw new Error("Bad colour line in the .cube file.");
      if (vals.length >= MAX_VALUES) throw new Error("This .cube file has too many entries.");
      vals.push(+p[0], +p[1], +p[2]);
      continue;
    }
    const [key, ...rest] = line.split(/\s+/);
    const K = key.toUpperCase();
    if (K === "TITLE") title = line.slice(5).trim().replace(/^"|"$/g, "").slice(0, 200);
    else if (K === "LUT_3D_SIZE") { size = parseInt(rest[0], 10); kind = "3d"; }
    else if (K === "LUT_1D_SIZE") { size = parseInt(rest[0], 10); kind = "1d"; }
    else if (K === "DOMAIN_MIN" || K === "DOMAIN_MAX") {
      const t = triple(rest.map(Number));
      if (!t) throw new Error("Bad DOMAIN_MIN / DOMAIN_MAX.");
      if (K === "DOMAIN_MIN") min = t; else max = t;
    }
    // LUT_1D_INPUT_RANGE / LUT_3D_INPUT_RANGE (Resolve)
    else if (K === "LUT_3D_INPUT_RANGE" || K === "LUT_1D_INPUT_RANGE") {
      const a = +rest[0], b = +rest[1];
      if (rest.length !== 2 || !Number.isFinite(a) || !Number.isFinite(b)) throw new Error("Bad input range in the .cube file.");
      min = [a, a, a]; max = [b, b, b];
    }
  }
  if (!kind) throw new Error("Not a .cube LUT (no LUT_3D_SIZE).");
  if (kind === "3d" && !(size >= 2 && size <= MAX_3D)) throw new Error("Unsupported LUT size.");
  if (kind === "1d" && !(size >= 2 && size <= MAX_1D)) throw new Error("Unsupported LUT size.");
  const need = (kind === "3d" ? size ** 3 : size) * 3;
  if (vals.length < need) throw new Error(`The LUT is incomplete (${vals.length / 3} of ${need / 3} entries).`);
  if (min.some((v) => !isFinite(v)) || max.some((v, i) => !isFinite(v) || v <= min[i])) throw new Error("Bad DOMAIN_MIN / DOMAIN_MAX.");
  const data = new Float32Array(need);
  for (let i = 0; i < need; i++) { const v = vals[i]; if (!isFinite(v)) throw new Error("Bad number in the LUT."); data[i] = v; }
  return { title, kind, size, data, min, max };
}

// Trilinear interpolation of a 3D LUT (or per-channel linear for 1D) on RGBA bytes.
export function applyLUT(img, lut, amount = 1) {
  const k = clamp01(amount);
  if (!lut || !k) return img;
  const d = img.data, N = lut.size, L = lut.data, n1 = N - 1;
  const mn = lut.min || [0, 0, 0], mx = lut.max || [1, 1, 1];
  const sr = n1 / (255 * (mx[0] - mn[0])), sg = n1 / (255 * (mx[1] - mn[1])), sb = n1 / (255 * (mx[2] - mn[2]));
  const or = mn[0] * 255, og = mn[1] * 255, ob = mn[2] * 255;
  const idx = (r, g, b) => (r + g * N + b * N * N) * 3;
  for (let i = 0; i < d.length; i += 4) {
    const R = d[i], G = d[i + 1], B = d[i + 2];
    let x = (R - or) * sr, y = (G - og) * sg, z = (B - ob) * sb;
    x = x < 0 ? 0 : x > n1 ? n1 : x; y = y < 0 ? 0 : y > n1 ? n1 : y; z = z < 0 ? 0 : z > n1 ? n1 : z;
    let nr, ng, nb;
    if (lut.kind === "1d") {
      const lin = (v, c) => { const a = Math.floor(v), b = a < n1 ? a + 1 : a, t = v - a; return L[a * 3 + c] * (1 - t) + L[b * 3 + c] * t; };
      nr = lin(x, 0); ng = lin(y, 1); nb = lin(z, 2);
    } else {
      const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
      const x1 = x0 < n1 ? x0 + 1 : x0, y1 = y0 < n1 ? y0 + 1 : y0, z1 = z0 < n1 ? z0 + 1 : z0;
      const fx = x - x0, fy = y - y0, fz = z - z0;
      const c000 = idx(x0, y0, z0), c100 = idx(x1, y0, z0), c010 = idx(x0, y1, z0), c110 = idx(x1, y1, z0);
      const c001 = idx(x0, y0, z1), c101 = idx(x1, y0, z1), c011 = idx(x0, y1, z1), c111 = idx(x1, y1, z1);
      const out = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const a = L[c000 + c] + (L[c100 + c] - L[c000 + c]) * fx, b = L[c010 + c] + (L[c110 + c] - L[c010 + c]) * fx;
        const e = L[c001 + c] + (L[c101 + c] - L[c001 + c]) * fx, f = L[c011 + c] + (L[c111 + c] - L[c011 + c]) * fx;
        const lo = a + (b - a) * fy, hi = e + (f - e) * fy;
        out[c] = lo + (hi - lo) * fz;
      }
      [nr, ng, nb] = out;
    }
    nr *= 255; ng *= 255; nb *= 255;
    d[i] = R + (nr - R) * k; d[i + 1] = G + (ng - G) * k; d[i + 2] = B + (nb - B) * k;
  }
  return img;
}

/* ---------------------------------------------------------------- storage */

// 8 bits per entry, base64. Values outside 0..1 are clipped (they'd clip on output anyway).
export function packLut(lut) {
  const u8 = new Uint8Array(lut.data.length);
  for (let i = 0; i < u8.length; i++) u8[i] = Math.round(clamp01(lut.data[i]) * 255);
  let bin = "";
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return { v: 1, kind: lut.kind, size: lut.size, min: lut.min, max: lut.max, title: lut.title || "", b64: btoa(bin) };
}
export function unpackLut(p) {
  if (!p || typeof p !== "object" || typeof p.b64 !== "string") return null;
  const kind = p.kind === "1d" ? "1d" : p.kind === "3d" || p.kind == null ? "3d" : null;
  if (!kind || !Number.isInteger(p.size) || p.size < 2 || p.size > (kind === "1d" ? MAX_1D : MAX_3D)) return null;
  const min = p.min == null ? [0, 0, 0] : Array.isArray(p.min) ? triple(p.min) : null;
  const max = p.max == null ? [1, 1, 1] : Array.isArray(p.max) ? triple(p.max) : null;
  if (!min || !max || max.some((v, i) => v <= min[i])) return null;
  const need = (kind === "1d" ? p.size : p.size ** 3) * 3;
  if (p.b64.length > Math.ceil(need / 3) * 4 + 4) return null;
  let bin;
  try { bin = atob(p.b64); } catch { return null; }
  if (bin.length !== need) return null;
  const data = new Float32Array(need);
  for (let i = 0; i < need; i++) data[i] = bin.charCodeAt(i) / 255;
  return { kind, size: p.size, data, min, max, title: typeof p.title === "string" ? p.title.slice(0, 200) : "" };
}

/* ---------------------------------------------------------------- export */

// n³ pixels in .cube order (red fastest, then green, then blue).
export function identityImage(n = 33) {
  const count = n ** 3, data = new Uint8ClampedArray(count * 4);
  let i = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    data[i] = Math.round((r / (n - 1)) * 255); data[i + 1] = Math.round((g / (n - 1)) * 255); data[i + 2] = Math.round((b / (n - 1)) * 255); data[i + 3] = 255;
    i += 4;
  }
  return { data, width: count, height: 1 };
}
export function cubeFromImage(img, n = 33, title = "FreePhotos look") {
  const out = [`# Made with FreePhotos`, `TITLE "${String(title).replace(/"/g, "'")}"`, `LUT_3D_SIZE ${n}`, "DOMAIN_MIN 0 0 0", "DOMAIN_MAX 1 1 1"];
  const d = img.data, f = (v) => (v / 255).toFixed(6);
  for (let i = 0; i < n ** 3 * 4; i += 4) out.push(`${f(d[i])} ${f(d[i + 1])} ${f(d[i + 2])}`);
  return out.join("\n") + "\n";
}

/* --------------------------------------------------------------- registry */

const registry = new Map();
export const getLut = (id) => registry.get(id) || null;
export const setLut = (id, lut) => { registry.set(id, lut); };
export const dropLut = (id) => { registry.delete(id); };
export const lutIds = () => [...registry.keys()];
