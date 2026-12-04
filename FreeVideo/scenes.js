// Scene-change detection for automatic chapters: the browser samples small
// frames (canvas), these pure functions turn them into cut points. Unit-tested.

// Mean absolute difference of two RGBA frames (0-1), with a coarse colour
// histogram distance mixed in so camera moves count less than real cuts.
export function frameDiff(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return 0;
  let sum = 0, n = 0;
  const ha = new Float64Array(64), hb = new Float64Array(64);
  for (let i = 0; i < a.length; i += 4) {
    const la = (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114);
    const lb = (b[i] * 0.299 + b[i + 1] * 0.587 + b[i + 2] * 0.114);
    sum += Math.abs(la - lb); n++;
    ha[((a[i] >> 6) << 4) | ((a[i + 1] >> 6) << 2) | (a[i + 2] >> 6)]++;
    hb[((b[i] >> 6) << 4) | ((b[i + 1] >> 6) << 2) | (b[i + 2] >> 6)]++;
  }
  let hd = 0;
  for (let k = 0; k < 64; k++) hd += Math.abs(ha[k] - hb[k]);
  const pix = sum / n / 255;
  const hist = hd / (2 * n);
  return Math.min(1, pix * 0.5 + hist * 0.5);
}

// Cut times from a diff series. diffs[i] is the change between sample i-1 and
// i (taken at times[i]). A cut is a local peak well above the recent average.
// -> [{ t, score }] sorted by time.
export function detectScenes(diffs = [], times = [], { minGap = 20, threshold = 0.28, sensitivity = 2.2, max = 60 } = {}) {
  const cand = [];
  for (let i = 1; i < diffs.length; i++) {
    const d = diffs[i];
    if (!(d > 0)) continue;
    let s = 0, n = 0;
    for (let k = Math.max(1, i - 8); k < i; k++) { s += diffs[k] || 0; n++; }
    const avg = n ? s / n : 0;
    const peak = d >= (diffs[i - 1] || 0) && d >= (diffs[i + 1] || 0);
    if (peak && d >= threshold && d >= avg * sensitivity) cand.push({ t: times[i], score: d });
  }
  // strongest first, keep those at least minGap apart
  const keep = [];
  for (const c of cand.sort((a, b) => b.score - a.score)) {
    if (keep.length >= max) break;
    if (keep.every((k) => Math.abs(k.t - c.t) >= minGap)) keep.push(c);
  }
  return keep.sort((a, b) => a.t - b.t);
}

// Cut points -> chapters [{ start, title }] starting at 0 ("Scene 1", ...).
export function scenesToChapters(cuts = [], duration = Infinity, { prefix = "Scene" } = {}) {
  const starts = [0, ...cuts.map((c) => (typeof c === "number" ? c : c.t)).filter((t) => t > 1 && t < duration - 1)];
  return [...new Set(starts.map((t) => Math.round(t * 10) / 10))].sort((a, b) => a - b).map((start, i) => ({ start, title: `${prefix} ${i + 1}` }));
}

// Sampling plan: one frame every `step` seconds, at most `maxSamples` frames.
export function samplePlan(duration, { step = 1, maxSamples = 900 } = {}) {
  if (!(duration > 0)) return [];
  const s = Math.max(step, duration / maxSamples);
  const out = [];
  for (let t = 0; t < duration - 0.05; t += s) out.push(Math.round(t * 100) / 100);
  return out;
}

// Contact sheet geometry: n frames -> { cols, rows, w, h } cells of width cw.
export function sheetGrid(n, aspect = 16 / 9, cw = 320) {
  const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const ch = Math.round(cw / aspect);
  return { cols, rows, cw, ch, w: cols * cw, h: rows * ch };
}
