// FreeTools round 3 (device3): pure helpers for the screen, mouse, refresh,
// sensor and GPS tools (tested in tests/device3.test.mjs).

export const gcd = (a, b) => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) [a, b] = [b, a % b]; return a || 1; };

// Pixel density and physical size of a screen.
export function screenPPI(w, h, diag) {
  const px = Math.hypot(w, h);
  const ppi = px / diag;
  const widthIn = w / ppi, heightIn = h / ppi;
  return { ppi, dotPitchMm: 25.4 / ppi, widthIn, heightIn, widthCm: widthIn * 2.54, heightCm: heightIn * 2.54,
    areaIn2: widthIn * heightIn, megapixels: (w * h) / 1e6,
    // 1 arc-minute visual acuity: a pixel stops being visible beyond 1/(ppi·tan(1′)) inches ≈ 3438/ppi.
    retinaIn: 3438 / ppi, retinaCm: (3438 / ppi) * 2.54 };
}

const NAMED = [[1, 1], [5, 4], [4, 3], [3, 2], [16, 10], [5, 3], [16, 9], [18, 9], [19.5, 9], [20, 9], [21, 9], [32, 9]];
// "64:27" plus the common name it is close to ("21:9").
export function aspectRatio(w, h) {
  const g = gcd(w, h);
  const a = Math.round(w / g), b = Math.round(h / g);
  const r = w / h;
  let best = null, bd = Infinity;
  for (const [x, y] of NAMED) {
    for (const [p, q] of [[x, y], [y, x]]) { const d = Math.abs(Math.log(r / (p / q))); if (d < bd) { bd = d; best = `${p}:${q}`; } }
  }
  const exact = `${a}:${b}`;
  return { a, b, exact, ratio: r, name: bd < 0.03 ? best : null, isExactName: best === exact && bd < 1e-9 };
}

// Decimal degrees → 51° 30′ 2.5″ N
export function toDMS(dec, isLat = true, digits = 1) {
  const hemi = isLat ? (dec < 0 ? "S" : "N") : (dec < 0 ? "W" : "E");
  let v = Math.abs(dec);
  let d = Math.floor(v), mFloat = (v - d) * 60, m = Math.floor(mFloat);
  let s = +((mFloat - m) * 60).toFixed(digits);
  if (s >= 60) { s = 0; m++; }
  if (m >= 60) { m = 0; d++; }
  return `${d}° ${m}′ ${s}″ ${hemi}`;
}

export function median(arr) {
  const a = arr.filter(Number.isFinite).slice().sort((x, y) => x - y);
  if (!a.length) return NaN;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
// Frame intervals (ms) → refresh rate in Hz.
export const medianHz = (intervals) => 1000 / median(intervals);
const COMMON_HZ = [24, 30, 48, 50, 60, 72, 75, 85, 90, 100, 120, 144, 165, 170, 180, 200, 240, 280, 300, 360, 480, 500];
// Round to a common panel rate when within 3%.
export function snapHz(hz) {
  let best = Math.round(hz), bd = Infinity;
  for (const c of COMMON_HZ) { const d = Math.abs(hz - c) / c; if (d < bd) { bd = d; best = c; } }
  return bd < 0.03 ? best : Math.round(hz);
}
// Frames that took clearly longer than one refresh: how many refreshes were missed.
export function droppedFrames(intervals, frameMs) {
  let n = 0;
  for (const i of intervals) if (i > frameMs * 1.5) n += Math.round(i / frameMs) - 1;
  return n;
}
// Pointer event timestamps (ms) → reports per second (median interval, ignoring pauses).
export function pollingRate(stamps) {
  const iv = [];
  for (let i = 1; i < stamps.length; i++) { const d = stamps[i] - stamps[i - 1]; if (d > 0.05 && d < 50) iv.push(d); }
  if (iv.length < 5) return NaN;
  return 1000 / median(iv);
}
// Mouse switch "chatter": two clicks of the same button closer than a human can click.
export const isChatter = (intervalMs, threshold = 80) => intervalMs >= 0 && intervalMs < threshold;

export const G = 9.80665;
export const gForce = (x, y, z) => Math.hypot(x || 0, y || 0, z || 0) / G;
