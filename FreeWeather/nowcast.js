// Rain in the next hour from radar: the newest radar images around the place
// are compared to see which way the rain is moving and how fast, and the
// latest image is slid along that path ("extrapolation"). It can't see rain
// that hasn't formed yet, showers that grow or fade, or places without
// radar, so it is a guide for the next 30–60 minutes only. Also finds strong
// storm cells (≥ 45 dBZ) nearby and whether they're heading this way.
// Pure functions (tested in tests/round7.test.mjs); nowcast-ui.js fetches
// RainViewer tiles. The tile server now always draws its "Universal Blue"
// colours (the raw dBZ scheme is no longer served), so pixels are mapped
// back to dBZ through RainViewer's published colour table.

export const Z = 6;            // tile zoom: ~2.4 km per pixel at the equator
export const RADIUS = 64;      // pixels around the place to read
export const NO_ECHO = -99;
const TILE = 256;

// Web Mercator world pixel of a lat/lon at zoom z (256-pixel tiles).
export function worldPx(lat, lon, z = Z) {
  const n = TILE * 2 ** z, s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180);
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}
// km per pixel at a latitude.
export const kmPerPx = (lat, z = Z) => (40075 * Math.cos(lat * Math.PI / 180)) / (TILE * 2 ** z);

// The tiles covering a square of ±r pixels around the place. Tile x wraps
// around the ±180° line; the mosaic keeps continuous coordinates.
export function tilesFor(lat, lon, { z = Z, r = RADIUS } = {}) {
  const n = 2 ** z, p = worldPx(lat, lon, z);
  const tx0 = Math.floor((p.x - r) / TILE), tx1 = Math.floor((p.x + r) / TILE);
  const ty0 = Math.max(0, Math.floor((p.y - r) / TILE)), ty1 = Math.min(n - 1, Math.floor((p.y + r) / TILE));
  const tiles = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) tiles.push({ x: ((tx % n) + n) % n, y: ty, ox: (tx - tx0) * TILE, oy: (ty - ty0) * TILE });
  const w = (tx1 - tx0 + 1) * TILE, h = (ty1 - ty0 + 1) * TILE;
  return { z, tiles, w, h, px: p.x - tx0 * TILE, py: p.y - ty0 * TILE };
}

// RainViewer "Universal Blue" colours (rgba hex) for dBZ −10…75, rain and
// snow (from rainviewer_api_colors_table.csv). Above 75 dBZ is one colour.
const RAIN_UB = "6361591466635a1969665c1e6c685d246f6b5f29726e612e75706234787364397c75653e7f786744827b6949857d6a4e88806c548b826d598e856f5e928871649e93756eaa9e7978b6a97e82c2b4828ccec08796d2c48ba0d6c88faadacc93b4ded097be88ddeeff6cd1ebff51c5e8ff36bae5ff1baee2ff00a3e0ff009ad5ff0091caff0088bfff007fb4ff0077aaff0070a3ff00699cff006295ff005b8eff005588ff005180ff004e78ff004a70ff004768ffffee00ffffe000ffffd200ffffc500ffffb700ffffaa00ffff9f00ffff9500ffff8b00ffff8100ffff4400fff23600ffe62800ffd91b00ffcd0d00ffc10000ffa80000ff8f0000ff760000ff5d0000ffffaaffffff9fffffff95ffffff8bffffff81ffffff77ffffff6cffffff62ffffff58ffffff4effffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff00ff00ff";
const SNOW_UB = "cfffff00ceffff0ccdffff19ccffff26cbffff33cbffff3fcaffff4cc9ffff59c8ffff66c7ffff72c7ffff7fc6ffff8cc5ffff99c4ffffa5c3ffffb2c3ffffbfc2ffffccc1ffffd8c0ffffe5bffffff2bfffffffb8f8ffffb2f2ffffabebffffa5e5ffff9fdfffff98d8ffff92d2ffff8bcbffff85c5ffff7fbfffff78b8ffff72b2ffff6babffff65a5ffff5f9fffff5b9bffff5898ffff5595ffff5292ffff4f8fffff4b8bffff4888ffff4585ffff4282ffff3f7fffff3b7bffff3878ffff3575ffff3272ffff2f6fffff2b6bffff2868ffff2565ffff2262ffff1f5fffff1b5bffff1858ffff1555ffff1252ffff0f4fffff0c4bffff0948ffff0645ffff0242ffff003fffff003bffff0038ffff0035ffff0032ffff002fffff002bffff0028ffff0025ffff0022ffff001fffff001bffff0018ffff0015ffff0012ffff000fffff000cffff0009ffff0006ffff0002ffff0000ffff";
const PALETTE = [];
for (const [str, snow] of [[RAIN_UB, false], [SNOW_UB, true]]) for (let i = 0; i < str.length / 8; i++) {
  const x = str.slice(i * 8, i * 8 + 8), c = [0, 2, 4, 6].map((k) => parseInt(x.slice(k, k + 2), 16));
  if (c[3] >= 24) PALETTE.push({ c, dbz: i - 10, snow });
}
const memo = new Map();
// One pixel → dBZ (NO_ECHO for transparent or unknown colours).
export function pixelDbz(r, g, b, a) {
  if (a < 24) return NO_ECHO;
  const key = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
  let v = memo.get(key);
  if (v !== undefined) return v;
  let best = null, bd = Infinity;
  for (const p of PALETTE) { const d = (p.c[0] - r) ** 2 + (p.c[1] - g) ** 2 + (p.c[2] - b) ** 2 + ((p.c[3] - a) ** 2) / 4; if (d < bd) { bd = d; best = p; } }
  v = best && bd < 1200 ? best.dbz : NO_ECHO;
  if (memo.size < 20000) memo.set(key, v);
  return v;
}
// RGBA bytes → dBZ per pixel (NO_ECHO where there is none).
export function decode(rgba, w, h) {
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = pixelDbz(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], rgba[i * 4 + 3]);
  return out;
}

// Marshall–Palmer: dBZ → rain rate mm/h. Below ~12 dBZ is mostly clutter or
// drizzle too light to matter.
export function rate(dbz) {
  if (!(dbz >= 12)) return 0;
  return Math.pow(Math.pow(10, dbz / 10) / 200, 0.625);
}
export function intensity(mmh) {
  return mmh < 0.2 ? "none" : mmh < 2.5 ? "light" : mmh < 10 ? "moderate" : mmh < 50 ? "heavy" : "very heavy";
}

// How far the rain moved between two images: the shift (whole pixels) that
// best lines up `a` (older) with `b` (newer), searched within ±max pixels of
// a window around (cx, cy). → { dx, dy, ok, n } (ok false if too little rain).
export function motion(a, b, w, h, { cx = w / 2, cy = h / 2, win = RADIUS, max = 10, min = 15 } = {}) {
  const x0 = Math.max(max, Math.round(cx - win)), x1 = Math.min(w - max - 1, Math.round(cx + win));
  const y0 = Math.max(max, Math.round(cy - win)), y1 = Math.min(h - max - 1, Math.round(cy + win));
  let echo = 0;
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) if (b[y * w + x] >= min) echo++;
  if (echo < 25) return { dx: 0, dy: 0, ok: false, n: echo };
  const val = (f, i) => (f[i] >= min ? f[i] : 0);
  let best = null;
  for (let dy = -max; dy <= max; dy++) for (let dx = -max; dx <= max; dx++) {
    let cost = 0, n = 0;
    for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) {
      const vb = val(b, y * w + x), va = val(a, (y - dy) * w + (x - dx));
      if (!vb && !va) continue;
      cost += Math.abs(vb - va); n++;
    }
    if (!n) continue;
    // A tiny pull toward "no movement" so flat fields don't wander.
    const c = cost / n + 0.15 * Math.hypot(dx, dy);
    if (!best || c < best.c) best = { c, dx, dy };
  }
  return best ? { dx: best.dx, dy: best.dy, ok: true, n: echo } : { dx: 0, dy: 0, ok: false, n: echo };
}

// Average the motion of consecutive image pairs (px per minute).
export function velocity(frames, w, h, opts = {}) {
  const v = [];
  for (let i = 1; i < frames.length; i++) {
    const dt = (frames[i].t - frames[i - 1].t) / 60;
    if (dt <= 0) continue;
    const m = motion(frames[i - 1].f, frames[i].f, w, h, opts);
    if (m.ok) v.push({ vx: m.dx / dt, vy: m.dy / dt });
  }
  if (!v.length) return { vx: 0, vy: 0, ok: false };
  return { vx: v.reduce((s, x) => s + x.vx, 0) / v.length, vy: v.reduce((s, x) => s + x.vy, 0) / v.length, ok: true };
}

// Mean rain rate in a small disc (radius 2 px) around a point.
function sampleRate(f, w, h, x, y) {
  let s = 0, n = 0;
  const xi = Math.round(x), yi = Math.round(y);
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (dx * dx + dy * dy > 5) continue;
    const X = xi + dx, Y = yi + dy;
    if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    s += rate(f[Y * w + X]); n++;
  }
  return n ? s / n : null;
}
// Minute by minute (0..minutes): the rain rate expected at the place.
// Rain arriving at the place at minute m is upwind now: (px − vx·m, py − vy·m).
export function extrapolate(f, w, h, px, py, v, minutes = 60) {
  const out = [];
  for (let m = 0; m <= minutes; m++) out.push({ m, mmh: sampleRate(f, w, h, px - v.vx * m, py - v.vy * m) });
  return out;
}

// Plain words for the next hour.
export function nowcastWords(series, { what = "Rain" } = {}) {
  const wetAt = (r) => r.mmh != null && r.mmh >= 0.2;
  if (!series.length || series.every((r) => r.mmh == null)) return "";
  const word = (mmh) => intensity(mmh);
  const peak = Math.max(...series.map((r) => r.mmh || 0));
  const mins = (m) => (m <= 2 ? "a couple of minutes" : `about ${Math.round(m / 5) * 5 || m} min`);
  if (wetAt(series[0])) {
    const stop = series.find((r) => !wetAt(r));
    if (!stop) return `${what} (${word(peak)}) for at least the next hour.`;
    return `${what} (${word(series[0].mmh)}) easing off in ${mins(stop.m)}.`;
  }
  const start = series.find(wetAt);
  if (!start) return `No ${what.toLowerCase()} expected in the next hour.`;
  const end = series.slice(start.m).find((r) => !wetAt(r));
  return `${word(peak).replace(/^./, (c) => c.toUpperCase())} ${what.toLowerCase()} starting in ${mins(start.m)}${end ? `, for about ${Math.max(5, Math.round((end.m - start.m) / 5) * 5)} min` : ""}.`;
}

const DIRS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const compassWord = (deg) => DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

// Strong storm cells (≥ minDbz) within the window: the nearest one's
// distance, direction from the place, and whether it's closing in.
export function stormCells(f, w, h, px, py, { km = 2.4, v = { vx: 0, vy: 0 }, minDbz = 45, win = RADIUS } = {}) {
  let best = null, count = 0;
  for (let y = Math.max(0, Math.round(py - win)); y < Math.min(h, Math.round(py + win)); y++) for (let x = Math.max(0, Math.round(px - win)); x < Math.min(w, Math.round(px + win)); x++) {
    if (f[y * w + x] < minDbz) continue;
    count++;
    const d = Math.hypot(x - px, y - py) * km;
    if (!best || d < best.km) best = { km: d, x, y, dbz: f[y * w + x] };
  }
  if (!best) return null;
  const bx = best.x - px, by = best.y - py;
  const bearing = (Math.atan2(bx, -by) * 180) / Math.PI; // from the place toward the cell; screen y points south
  // Closing speed: motion component toward the place (km/h).
  const len = Math.hypot(bx, by) || 1;
  const closing = (-(v.vx * bx + v.vy * by) / len) * km * 60;
  const approaching = best.km > 5 && closing > 8;
  return { km: Math.round(best.km), dir: compassWord(bearing), bearing, dbz: Math.round(best.dbz), cells: count, approaching, closingKmh: Math.round(closing),
    etaMin: approaching ? Math.round((best.km / closing) * 60) : null, overhead: best.km <= 5 };
}
export function stormWords(s, { D = (km) => km + " km" } = {}) {
  if (!s) return "";
  if (s.overhead) return "A strong storm cell is over you or very close: thunder, downpours and gusts are possible. Go indoors if you hear thunder.";
  return `Strong storm cell ${D(s.km)} to the ${s.dir}${s.approaching ? `, moving this way (roughly ${s.etaMin < 90 ? "within " + Math.max(10, Math.round(s.etaMin / 10) * 10) + " min" : "later"})` : ", not heading this way at the moment"}.`;
}
