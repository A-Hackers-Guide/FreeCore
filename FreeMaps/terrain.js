// Terrain from the free AWS Terrain Tiles (Mapzen "terrarium" PNG elevation
// tiles, AWS Open Data: keyless, CORS-enabled, bulk use allowed). Everything
// is computed on the device: elevation at a point, elevation profiles for
// any line, contour lines, slope-angle shading (avalanche terrain, like
// CalTopo / Gaia GPS) and relief shading. Tiles saved by Offline areas are
// used first, so all of this keeps working offline in a saved area.
import { OVERLAYS } from "./map.js";
import { lonLatToTile, metersPerPixel, sampleLine, cumulative } from "./geo.js";

export const TERRARIUM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
export const DEM_MAX_Z = 15;
export const TERRAIN_CREDIT = 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">AWS Terrain Tiles</a> (Mapzen; SRTM, GMTED, ETOPO1, NED…)';

const SIZE = 256;
const mem = new Map(); // "z/x/y" → Promise<Float32Array|null>
const MEM_MAX = 96;
let offlineLookup = null; // async (key) → Blob | null, set by offline.js
export function setOfflineDEM(fn) { offlineLookup = fn; }

export const demUrl = (z, x, y) => TERRARIUM.replace("{z}", z).replace("{x}", x).replace("{y}", y);

async function decode(blob) {
  const bmp = await createImageBitmap(blob);
  const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(SIZE, SIZE) : Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, SIZE, SIZE);
  bmp.close && bmp.close();
  const px = g.getImageData(0, 0, SIZE, SIZE).data;
  const out = new Float32Array(SIZE * SIZE);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
  return out;
}

// Elevation grid (metres, 256×256, row-major) of one tile, or null.
export function getDEM(z, x, y) {
  const n = 2 ** z;
  x = ((x % n) + n) % n;
  if (y < 0 || y >= n) return Promise.resolve(null);
  const key = `${z}/${x}/${y}`;
  let p = mem.get(key);
  if (p) { mem.delete(key); mem.set(key, p); return p; }
  p = (async () => {
    if (offlineLookup) { try { const b = await offlineLookup("terrarium/" + key); if (b) return decode(b); } catch {} }
    const r = await fetch(demUrl(z, x, y));
    if (!r.ok) throw new Error("HTTP " + r.status);
    return decode(await r.blob());
  })().catch(() => { mem.delete(key); return null; });
  mem.set(key, p);
  while (mem.size > MEM_MAX) mem.delete(mem.keys().next().value);
  return p;
}

// Elevation at a point (bilinear). z 12 ≈ 38 m pixels at the equator; z 14 for short lines.
export async function elevationAt(lon, lat, z = 13) {
  const n = 2 ** z;
  const fx = ((lon + 180) / 360) * n;
  const s = Math.sin((lat * Math.PI) / 180);
  const fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const dem = await getDEM(z, tx, ty);
  if (!dem) return null;
  const px = Math.min(SIZE - 1.001, (fx - tx) * SIZE - 0.5), py = Math.min(SIZE - 1.001, (fy - ty) * SIZE - 0.5);
  const x0 = Math.max(0, Math.floor(px)), y0 = Math.max(0, Math.floor(py)), ax = Math.max(0, px - x0), ay = Math.max(0, py - y0);
  const v = (x, y) => dem[y * SIZE + x];
  const e = v(x0, y0) * (1 - ax) * (1 - ay) + v(x0 + 1, y0) * ax * (1 - ay) + v(x0, y0 + 1) * (1 - ax) * ay + v(x0 + 1, y0 + 1) * ax * ay;
  return e; // negative over the sea (bathymetry)
}

// Elevation along a line → [[metresAlong, metresHigh], ...] (null if too many tiles needed).
export async function profileLocal(coords, { samples = 140, maxTiles = 40 } = {}) {
  if (!coords || coords.length < 2) return null;
  const cum = cumulative(coords);
  const len = cum[cum.length - 1];
  const z = len < 3000 ? 14 : len < 20000 ? 13 : len < 120000 ? 12 : 10;
  const pts = sampleLine(coords, samples, cum);
  const tiles = new Set(pts.map((p) => { const t = lonLatToTile(p.point[0], p.point[1], z); return Math.floor(t.x) + "/" + Math.floor(t.y); }));
  if (tiles.size > maxTiles) return null;
  const out = [];
  for (const p of pts) { const e = await elevationAt(p.point[0], p.point[1], z); if (e != null) out.push([p.along, Math.round(e * 10) / 10]); }
  return out.length > 1 ? out : null;
}

/* ------------------------------------------------ generated overlays */

const newCanvas = () => Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
// Metres per pixel at a tile's centre latitude.
function tileMpp(z, y) {
  const n = 2 ** z, lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))) * 180 / Math.PI;
  return metersPerPixel(lat, z);
}
const at = (dem, x, y) => dem[Math.min(SIZE - 1, Math.max(0, y)) * SIZE + Math.min(SIZE - 1, Math.max(0, x))];

// Contour interval by zoom (metres): minor lines, every 5th is an index line.
export function contourInterval(z) { return z >= 15 ? 10 : z >= 14 ? 10 : z >= 13 ? 20 : z >= 12 ? 50 : z >= 11 ? 100 : 200; }

// Marching squares over the tile grid → segments [[x1,y1,x2,y2,level], ...] (pure; exported for tests).
export function contourSegments(dem, w, h, interval, minV = -Infinity) {
  const segs = [];
  let lo = Infinity, hi = -Infinity;
  for (const v of dem) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!isFinite(lo) || hi - lo < interval * 0.5) return segs;
  const first = Math.ceil(Math.max(lo, minV) / interval) * interval;
  for (let level = first; level <= hi; level += interval) {
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const a = dem[y * w + x], b = dem[y * w + x + 1], c = dem[(y + 1) * w + x + 1], d = dem[(y + 1) * w + x];
        const idx = (a >= level ? 8 : 0) | (b >= level ? 4 : 0) | (c >= level ? 2 : 0) | (d >= level ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        const t = (p, q) => (level - p) / ((q - p) || 1e-9);
        const top = [x + t(a, b), y], right = [x + 1, y + t(b, c)], bottom = [x + t(d, c), y + 1], left = [x, y + t(a, d)];
        const add = (p, q) => segs.push([p[0], p[1], q[0], q[1], level]);
        switch (idx) {
          case 1: case 14: add(left, bottom); break;
          case 2: case 13: add(bottom, right); break;
          case 3: case 12: add(left, right); break;
          case 4: case 11: add(top, right); break;
          case 6: case 9: add(top, bottom); break;
          case 7: case 8: add(left, top); break;
          case 5: add(left, top); add(bottom, right); break;
          case 10: add(top, right); add(left, bottom); break;
        }
      }
    }
  }
  return segs;
}

async function contourTile(z, x, y) {
  if (z < 10) return newCanvas();
  const dem = await getDEM(Math.min(z, DEM_MAX_Z), x, y);
  if (!dem) return null;
  const iv = contourInterval(z);
  // light smoothing so the 1-pixel noise of upsampled data doesn't make jagged lines
  const sm = new Float32Array(dem.length);
  for (let yy = 0; yy < SIZE; yy++) for (let xx = 0; xx < SIZE; xx++) {
    sm[yy * SIZE + xx] = (at(dem, xx, yy) * 4 + at(dem, xx - 1, yy) + at(dem, xx + 1, yy) + at(dem, xx, yy - 1) + at(dem, xx, yy + 1)) / 8;
  }
  const segs = contourSegments(sm, SIZE, SIZE, iv, 0.5);
  const c = newCanvas(), g = c.getContext("2d");
  g.lineCap = "round";
  for (const index of [false, true]) {
    g.beginPath();
    for (const s of segs) { if ((Math.round(s[4] / iv) % 5 === 0) !== index) continue; g.moveTo(s[0] + 0.5, s[1] + 0.5); g.lineTo(s[2] + 0.5, s[3] + 0.5); }
    g.strokeStyle = index ? "rgba(122,74,30,.85)" : "rgba(140,92,44,.55)";
    g.lineWidth = index ? 1.4 : 0.8;
    g.stroke();
  }
  // Labels on index lines: a few per tile, upright.
  g.font = "600 9px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  const labelled = new Set(), placed = [];
  for (const s of segs) {
    const lv = s[4];
    if (Math.round(lv / iv) % 5 !== 0 || labelled.has(lv) && labelled.size > 6) continue;
    const mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2;
    if (mx < 20 || my < 12 || mx > SIZE - 20 || my > SIZE - 12 || placed.some(([px, py]) => Math.hypot(px - mx, py - my) < 70)) continue;
    labelled.add(lv); placed.push([mx, my]);
    const txt = String(Math.round(lv));
    g.save(); g.translate(mx, my);
    let a = Math.atan2(s[3] - s[1], s[2] - s[0]); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI;
    g.rotate(a);
    g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.85)"; g.strokeText(txt, 0, 0);
    g.fillStyle = "rgb(110,66,26)"; g.fillText(txt, 0, 0);
    g.restore();
  }
  return c;
}

// Slope angle in degrees at every pixel (pure; exported for tests).
export function slopeGrid(dem, w, h, mpp) {
  const out = new Float32Array(w * h);
  const v = (x, y) => dem[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Horn's method
    const dzdx = ((v(x + 1, y - 1) + 2 * v(x + 1, y) + v(x + 1, y + 1)) - (v(x - 1, y - 1) + 2 * v(x - 1, y) + v(x - 1, y + 1))) / (8 * mpp);
    const dzdy = ((v(x - 1, y + 1) + 2 * v(x, y + 1) + v(x + 1, y + 1)) - (v(x - 1, y - 1) + 2 * v(x, y - 1) + v(x + 1, y - 1))) / (8 * mpp);
    out[y * w + x] = Math.atan(Math.hypot(dzdx, dzdy)) * 180 / Math.PI;
  }
  return out;
}
// Avalanche-style slope bands (degrees → rgba), transparent below 25°.
export const SLOPE_BANDS = [[25, [255, 235, 59, 120], "25–29°"], [30, [255, 152, 0, 150], "30–34°"], [35, [244, 67, 54, 160], "35–39°"], [40, [183, 28, 28, 170], "40–44°"], [45, [123, 31, 162, 170], "45–49°"], [50, [33, 33, 33, 170], "50°+"]];
async function slopeTile(z, x, y) {
  if (z < 9) return newCanvas();
  const dz = Math.min(z, DEM_MAX_Z);
  const dem = await getDEM(dz, x, y);
  if (!dem) return null;
  const sl = slopeGrid(dem, SIZE, SIZE, tileMpp(dz, y));
  const c = newCanvas(), g = c.getContext("2d");
  const img = g.createImageData(SIZE, SIZE), p = img.data;
  for (let i = 0; i < sl.length; i++) {
    let col = null;
    for (const [min, rgba] of SLOPE_BANDS) if (sl[i] >= min) col = rgba;
    if (!col) continue;
    p[i * 4] = col[0]; p[i * 4 + 1] = col[1]; p[i * 4 + 2] = col[2]; p[i * 4 + 3] = col[3];
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Relief shading (sun from the north-west), as a multiply overlay.
async function shadeTile(z, x, y) {
  const dz = Math.min(z, DEM_MAX_Z);
  const dem = await getDEM(dz, x, y);
  if (!dem) return null;
  const mpp = tileMpp(dz, y);
  const c = newCanvas(), g = c.getContext("2d");
  const img = g.createImageData(SIZE, SIZE), p = img.data;
  const az = 315 * Math.PI / 180, alt = 45 * Math.PI / 180, ex = z < 10 ? 2.5 : 1.5;
  for (let yy = 0; yy < SIZE; yy++) for (let xx = 0; xx < SIZE; xx++) {
    const dzdx = (at(dem, xx + 1, yy) - at(dem, xx - 1, yy)) / (2 * mpp) * ex;
    const dzdy = (at(dem, xx, yy + 1) - at(dem, xx, yy - 1)) / (2 * mpp) * ex;
    const slope = Math.atan(Math.hypot(dzdx, dzdy)), aspect = Math.atan2(dzdy, -dzdx);
    let v = Math.cos(alt) * Math.cos(slope) + Math.sin(alt) * Math.sin(slope) * Math.cos(az - Math.PI / 2 - aspect);
    v = Math.max(0, Math.min(1, v));
    const i = (yy * SIZE + xx) * 4, s = Math.round(80 + v * 175);
    p[i] = p[i + 1] = p[i + 2] = s; p[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Register the generated overlays next to the tile-based ones (map layers dialog, palette).
Object.assign(OVERLAYS, {
  contours: { id: "contours", name: "Contour lines", gen: contourTile, maxZoom: DEM_MAX_Z, opacity: 1, credit: TERRAIN_CREDIT },
  slope: { id: "slope", name: "Slope angle", gen: slopeTile, maxZoom: DEM_MAX_Z, opacity: 0.85, credit: TERRAIN_CREDIT },
  relief: { id: "relief", name: "Relief shading (works offline)", gen: shadeTile, maxZoom: DEM_MAX_Z, opacity: 0.45, blend: "multiply", heavy: true, credit: TERRAIN_CREDIT },
});

// Terrarium tiles covering a bbox at zoom z: [[z, x, y], ...]
export function demTilesFor(bbox, z) {
  const [w, s, e, n] = bbox;
  const a = lonLatToTile(w, n, z), b = lonLatToTile(e, s, z);
  const x0 = Math.floor(a.x), y0 = Math.floor(a.y), x1 = Math.floor(b.x), y1 = Math.floor(b.y);
  const out = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([z, x, y]);
  return out;
}
