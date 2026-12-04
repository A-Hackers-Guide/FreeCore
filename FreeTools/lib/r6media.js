// FreeTools round 6, images and audio (pure, unit-tested in tests/r6-media.test.mjs):
// background removal on pixel data, sprite-sheet slicing, tempo (BPM) detection,
// notes / chords / scales and recording format choice. Works on plain
// { data, width, height } objects so it runs without a browser.

/* ================================================== background remover */
export const colorDist = (r1, g1, b1, r2, g2, b2) => {
  // Weighted RGB distance ("redmean"), 0 … ~765.
  const rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
};
export const MAX_DIST = colorDist(0, 0, 0, 255, 255, 255);
// Most common colour along the border (quantised to 4 bits per channel), as [r, g, b].
export function borderColor(img) {
  const { data, width: w, height: h } = img;
  const counts = new Map();
  const add = (x, y) => { const i = (y * w + x) * 4; if (data[i + 3] < 8) return; const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4); const c = counts.get(k) || { n: 0, r: 0, g: 0, b: 0 }; c.n++; c.r += data[i]; c.g += data[i + 1]; c.b += data[i + 2]; counts.set(k, c); };
  for (let x = 0; x < w; x++) { add(x, 0); add(x, h - 1); }
  for (let y = 1; y < h - 1; y++) { add(0, y); add(w - 1, y); }
  let best = null;
  for (const c of counts.values()) if (!best || c.n > best.n) best = c;
  return best ? [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)] : [255, 255, 255];
}
// tolerance and feather are percentages (0-100). mode "connected" removes background reachable from the
// border, plus any extra `seeds` ([x, y] taps on patches the border can't reach); "global" removes the colour
// everywhere. Returns a new Uint8ClampedArray (or `out`, reused) and the number of pixels made fully transparent.
// Memory: about 7 bytes a pixel on top of the image (16 MP ≈ 112 MB), no growing arrays. Pass the same `scratch`
// object on every call for one picture to reuse buffers and skip recomputing colour distances.
export function removeBackground(img, { color, tolerance = 15, feather = 10, mode = "connected", seeds = null, out = null, scratch = null } = {}) {
  const { data, width: w, height: h } = img;
  const n = w * h;
  const res = out && out.length === data.length ? out : new Uint8ClampedArray(data.length);
  res.set(data);
  if (!n) return { data: res, removed: 0 };
  const [kr, kg, kb] = color || borderColor(img);
  const tol = (Math.max(0, Math.min(100, Number(tolerance) || 0)) / 100) * MAX_DIST;
  const fea = (Math.max(0, Math.min(100, Number(feather) || 0)) / 100) * MAX_DIST;
  // Colour distance quantised to 1/80 (fits 16 bits: max ≈ 765 × 80); cached while the colour stays the same.
  const S = scratch || {};
  const key = `${w}x${h}:${kr},${kg},${kb}`;
  if (S.key !== key || !S.dist || S.dist.length !== n || S.src !== data) {
    S.dist = S.dist && S.dist.length === n ? S.dist : new Uint16Array(n);
    for (let p = 0; p < n; p++) { const i = p * 4; S.dist[p] = Math.round(colorDist(data[i], data[i + 1], data[i + 2], kr, kg, kb) * 80); }
    S.key = key; S.src = data;
  }
  const dist = S.dist, lim = (tol + fea) * 80, tolQ = tol * 80, feaQ = fea * 80;
  const bg = S.bg && S.bg.length === n ? S.bg.fill(0) : (S.bg = new Uint8Array(n)); // 1 = background
  if (mode === "global") { for (let p = 0; p < n; p++) if (dist[p] <= lim) bg[p] = 1; }
  else {
    // Each pixel is pushed at most once, so a fixed-size stack is enough.
    const stack = S.stack && S.stack.length === n ? S.stack : (S.stack = new Int32Array(n));
    let sp = 0;
    const push = (p) => { if (!bg[p] && dist[p] <= lim) { bg[p] = 1; stack[sp++] = p; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    if (seeds && seeds.length) for (const s of seeds) {
      const x = Math.floor(Number(s?.[0])), y = Math.floor(Number(s?.[1]));
      if (x >= 0 && y >= 0 && x < w && y < h) { const p = y * w + x; if (!bg[p]) { bg[p] = 1; stack[sp++] = p; } }
    }
    while (sp) {
      const p = stack[--sp], x = p % w;
      if (x > 0) push(p - 1); if (x < w - 1) push(p + 1);
      if (p >= w) push(p - w); if (p < n - w) push(p + w);
    }
  }
  let removed = 0;
  for (let p = 0; p < n; p++) {
    if (!bg[p]) continue;
    const d = dist[p];
    const keep = d <= tolQ ? 0 : feaQ ? (d - tolQ) / feaQ : 1; // soft edge between tol and tol+feather
    const a = Math.round(data[p * 4 + 3] * Math.max(0, Math.min(1, keep)));
    res[p * 4 + 3] = a;
    if (!a) removed++;
  }
  return { data: res, removed, color: [kr, kg, kb] };
}

/* ======================================================= sprite slicer */
export const MAX_FRAMES = 4096;
export function gridRects(w, h, { cols = 1, rows = 1, margin = 0, spacing = 0, frameW = 0, frameH = 0 } = {}) {
  const clampI = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
  margin = clampI(margin, 0, 10000); spacing = clampI(spacing, 0, 10000);
  let fw = clampI(frameW, 0, w), fh = clampI(frameH, 0, h);
  cols = clampI(cols, 1, 1000); rows = clampI(rows, 1, 1000);
  if (fw && fh) { cols = Math.max(1, Math.floor((w - margin + spacing) / (fw + spacing))); rows = Math.max(1, Math.floor((h - margin + spacing) / (fh + spacing))); }
  else { fw = Math.floor((w - 2 * margin - spacing * (cols - 1)) / cols); fh = Math.floor((h - 2 * margin - spacing * (rows - 1)) / rows); }
  if (fw < 1 || fh < 1) return [];
  const out = [];
  for (let r = 0; r < rows && out.length < MAX_FRAMES; r++) for (let c = 0; c < cols && out.length < MAX_FRAMES; c++) {
    const x = margin + c * (fw + spacing), y = margin + r * (fh + spacing);
    if (x + fw <= w && y + fh <= h) out.push({ x, y, w: fw, h: fh });
  }
  return out;
}
// Find separate sprites: connected groups of non-background pixels (transparent, or near the border colour),
// boxes closer than `gap` px are merged. Sorted in reading order.
export function detectSprites(img, { gap = 2, minSize = 2, tolerance = 8 } = {}) {
  const { data, width: w, height: h } = img;
  const n = w * h;
  if (!n) return [];
  let transparent = false;
  for (let p = 0; p < n && !transparent; p += Math.max(1, Math.floor(n / 4000))) if (data[p * 4 + 3] < 16) transparent = true;
  const [br, bg, bb] = borderColor(img);
  const tol = (tolerance / 100) * MAX_DIST;
  const solid = new Uint8Array(n);
  for (let p = 0; p < n; p++) { const i = p * 4; solid[p] = transparent ? (data[i + 3] >= 16 ? 1 : 0) : colorDist(data[i], data[i + 1], data[i + 2], br, bg, bb) > tol ? 1 : 0; }
  const seen = new Uint8Array(n);
  let boxes = [];
  for (let s = 0; s < n; s++) {
    if (!solid[s] || seen[s]) continue;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    const stack = [s]; seen[s] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && solid[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
    }
    boxes.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
    if (boxes.length >= 50000) break; // a photo, not a sprite sheet: stop early
  }
  // Merge boxes that touch or are within `gap` px, until stable. Boxes are kept sorted by left edge, so each
  // box is only compared with the ones that start before its right edge (fast even with thousands of pieces).
  const g = Math.max(0, Number(gap) || 0);
  let merged = true, live = boxes;
  for (let pass = 0; merged && pass < 64; pass++) {
    merged = false;
    live.sort((a, b) => a.x - b.x);
    const dead = new Uint8Array(live.length);
    for (let i = 0; i < live.length; i++) {
      if (dead[i]) continue;
      const a = live[i];
      for (let j = i + 1; j < live.length && live[j].x - g <= a.x + a.w; j++) {
        if (dead[j]) continue;
        const b = live[j];
        if (a.y - g <= b.y + b.h && b.y - g <= a.y + a.h && a.x - g <= b.x + b.w) {
          const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
          a.w = Math.max(a.x + a.w, b.x + b.w) - x; a.h = Math.max(a.y + a.h, b.y + b.h) - y; a.x = x; a.y = y;
          dead[j] = 1; merged = true;
        }
      }
    }
    live = live.filter((_, i) => !dead[i]);
  }
  boxes = live;
  const out = boxes.filter((b) => b.w >= minSize && b.h >= minSize);
  // Reading order: rows of boxes whose vertical centres overlap, left to right.
  out.sort((a, b) => a.y - b.y);
  const rows = [];
  for (const b of out) { const r = rows.find((row) => b.y < row.y + row.h && row.y < b.y + b.h); if (r) { r.items.push(b); r.h = Math.max(r.y + r.h, b.y + b.h) - r.y; } else rows.push({ y: b.y, h: b.h, items: [b] }); }
  return rows.flatMap((r) => r.items.sort((a, b) => a.x - b.x)).slice(0, MAX_FRAMES);
}

/* ========================================================= BPM detect */
// Tempo from mono samples: onset strength (energy rise per ~11 ms hop), autocorrelation
// between 60 and 200 BPM, with a gentle preference for 80-160 BPM to settle half/double tempo.
export function detectBPM(samples, rate, { min = 60, max = 200 } = {}) {
  if (!samples || !(rate > 0) || samples.length < rate * 3) return { bpm: NaN, confidence: 0, reason: "Need at least 3 seconds of audio." };
  const hop = Math.round(rate / 90); // ≈ 11 ms
  const frames = Math.floor(samples.length / hop);
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let s = 0; const o = f * hop; for (let i = 0; i < hop; i++) { const v = samples[o + i]; s += v * v; } env[f] = Math.sqrt(s / hop); }
  const on = new Float32Array(frames);
  for (let f = 1; f < frames; f++) on[f] = Math.max(0, env[f] - env[f - 1]);
  let mean = 0; for (const v of on) mean += v; mean /= frames;
  for (let f = 0; f < frames; f++) on[f] = Math.max(0, on[f] - mean);
  const fps = rate / hop;
  const lagMin = Math.floor((60 * fps) / max), lagMax = Math.ceil((60 * fps) / min);
  const ac = new Float64Array(lagMax + 2);
  let energy = 0; for (const v of on) energy += v * v;
  if (energy <= 1e-12) return { bpm: NaN, confidence: 0, reason: "No clear beats found (silence or a steady sound)." };
  for (let lag = lagMin; lag <= lagMax + 1 && lag < frames; lag++) { let s = 0; for (let f = lag; f < frames; f++) s += on[f] * on[f - lag]; ac[lag] = s / energy; }
  let best = -1, bestScore = -Infinity;
  for (let lag = lagMin; lag <= lagMax && lag < frames; lag++) {
    const bpm = (60 * fps) / lag;
    const w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 1.0) ** 2); // log-normal preference around 120
    const score = ac[lag] * (0.6 + 0.4 * w);
    if (score > bestScore) { bestScore = score; best = lag; }
  }
  if (best < 0) return { bpm: NaN, confidence: 0, reason: "Couldn't find a tempo." };
  // Parabolic interpolation for sub-frame accuracy.
  const a = ac[best - 1] || 0, b = ac[best], c = ac[best + 1] || 0;
  const den = a - 2 * b + c, shift = den ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
  const bpm = (60 * fps) / (best + shift);
  return { bpm: Math.round(bpm * 10) / 10, confidence: Math.max(0, Math.min(1, b)), reason: "" };
}

/* ===================================================== notes & chords */
export const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midiFreq = (m, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
export const noteName = (m) => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
export function parseNote(s) {
  const m = /^\s*([A-Ga-g])\s*([#♯b♭]*)\s*(-?\d)?\s*$/.exec(String(s ?? ""));
  if (!m) return null;
  let pc = PC[m[1].toUpperCase()];
  for (const ch of m[2]) pc += ch === "#" || ch === "♯" ? 1 : -1;
  const oct = m[3] === undefined ? null : Number(m[3]);
  return { pc: ((pc % 12) + 12) % 12, midi: oct === null ? null : (oct + 1) * 12 + pc };
}
export const CHORDS = {
  "": { name: "major", iv: [0, 4, 7] }, m: { name: "minor", iv: [0, 3, 7] }, dim: { name: "diminished", iv: [0, 3, 6] }, aug: { name: "augmented", iv: [0, 4, 8] },
  sus2: { name: "suspended 2nd", iv: [0, 2, 7] }, sus4: { name: "suspended 4th", iv: [0, 5, 7] }, 5: { name: "power chord", iv: [0, 7] },
  6: { name: "major 6th", iv: [0, 4, 7, 9] }, m6: { name: "minor 6th", iv: [0, 3, 7, 9] }, 7: { name: "dominant 7th", iv: [0, 4, 7, 10] }, maj7: { name: "major 7th", iv: [0, 4, 7, 11] },
  m7: { name: "minor 7th", iv: [0, 3, 7, 10] }, mMaj7: { name: "minor-major 7th", iv: [0, 3, 7, 11] }, dim7: { name: "diminished 7th", iv: [0, 3, 6, 9] }, m7b5: { name: "half-diminished", iv: [0, 3, 6, 10] },
  add9: { name: "added 9th", iv: [0, 4, 7, 14] }, 9: { name: "dominant 9th", iv: [0, 4, 7, 10, 14] }, maj9: { name: "major 9th", iv: [0, 4, 7, 11, 14] }, m9: { name: "minor 9th", iv: [0, 3, 7, 10, 14] },
};
export const SCALES = {
  major: { name: "Major", iv: [0, 2, 4, 5, 7, 9, 11] }, minor: { name: "Natural minor", iv: [0, 2, 3, 5, 7, 8, 10] }, harmonic: { name: "Harmonic minor", iv: [0, 2, 3, 5, 7, 8, 11] },
  melodic: { name: "Melodic minor", iv: [0, 2, 3, 5, 7, 9, 11] }, pentMaj: { name: "Major pentatonic", iv: [0, 2, 4, 7, 9] }, pentMin: { name: "Minor pentatonic", iv: [0, 3, 5, 7, 10] },
  blues: { name: "Blues", iv: [0, 3, 5, 6, 7, 10] }, dorian: { name: "Dorian", iv: [0, 2, 3, 5, 7, 9, 10] }, mixolydian: { name: "Mixolydian", iv: [0, 2, 4, 5, 7, 9, 10] },
  lydian: { name: "Lydian", iv: [0, 2, 4, 6, 7, 9, 11] }, phrygian: { name: "Phrygian", iv: [0, 1, 3, 5, 7, 8, 10] }, chromatic: { name: "Chromatic", iv: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};
export const chordPcs = (root, type) => (CHORDS[type] ? CHORDS[type].iv.map((i) => (root + i) % 12) : []);
export const chordMidi = (rootMidi, type) => (CHORDS[type] ? CHORDS[type].iv.map((i) => rootMidi + i) : []);
export const scalePcs = (root, s) => (SCALES[s] ? SCALES[s].iv.map((i) => (root + i) % 12) : []);
// Name the chord(s) a set of MIDI notes (or pitch classes) makes. The lowest note sets the bass (slash chords for inversions).
export function identifyChord(notes) {
  const list = [...new Set((notes || []).filter((x) => Number.isFinite(x)))].sort((a, b) => a - b);
  if (list.length < 2) return [];
  const bass = ((list[0] % 12) + 12) % 12;
  const set = new Set(list.map((m) => ((m % 12) + 12) % 12));
  const out = [];
  for (let root = 0; root < 12; root++) for (const [sym, c] of Object.entries(CHORDS)) {
    const pcs = new Set(c.iv.map((i) => (root + i) % 12));
    if (pcs.size !== set.size || [...set].some((p) => !pcs.has(p))) continue;
    const name = NOTE_NAMES[root] + sym + (root !== bass ? "/" + NOTE_NAMES[bass] : "");
    out.push({ name, full: `${NOTE_NAMES[root]} ${c.name}${root !== bass ? ` over ${NOTE_NAMES[bass]}` : ""}`, rootPos: root === bass });
  }
  return out.sort((a, b) => b.rootPos - a.rootPos);
}

/* ================================================ recording format */
export const REC_TYPES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"];
export function pickMime(isSupported, types = REC_TYPES) {
  for (const t of types) { try { if (isSupported(t)) return t; } catch {} }
  return "";
}
export const extFor = (mime) => (/mp4/.test(mime) ? "mp4" : /ogg/.test(mime) ? "ogg" : "webm");
export function recName(prefix, d = new Date(), mime = "video/webm") {
  const p = (n) => String(n).padStart(2, "0");
  return `${prefix}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${extFor(mime)}`;
}

/* ===================================================== long WAV files */
// A long WAV is never decoded whole (an hour of audio is gigabytes once decoded): read its header, then
// only the bytes of a stretch from the middle. `head` = the file's first bytes (64 KB is plenty), `fileSize`
// = its full length. Returns { from, to } byte offsets to read and a function making a playable WAV of them.
export function wavExcerpt(head, fileSize, seconds = 90) {
  const b = head instanceof Uint8Array ? head : new Uint8Array(head || []);
  if (b.length < 12) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let p = 12, fmt = null;
  while (p + 8 <= b.length) {
    const id = tag(p), size = dv.getUint32(p + 4, true);
    if (id === "fmt " && size >= 16 && p + 8 + size <= b.length) fmt = { chunk: b.slice(p, p + 8 + size + (size & 1)), blockAlign: dv.getUint16(p + 20, true), byteRate: dv.getUint32(p + 16, true) };
    if (id === "data") {
      if (!fmt || !fmt.blockAlign || !fmt.byteRate) return null;
      const start = p + 8, avail = Math.max(0, Math.min(fileSize - start, size || Infinity));
      const want = Math.min(avail, Math.floor((fmt.byteRate * seconds) / fmt.blockAlign) * fmt.blockAlign);
      const from = start + Math.floor((avail - want) / 2 / fmt.blockAlign) * fmt.blockAlign;
      const wrap = (data) => {
        const len = data.byteLength - (data.byteLength % fmt.blockAlign);
        const out = new Uint8Array(12 + fmt.chunk.length + 8 + len), o = new DataView(out.buffer);
        out.set([82, 73, 70, 70]); o.setUint32(4, out.length - 8, true); out.set([87, 65, 86, 69], 8);
        out.set(fmt.chunk, 12);
        const d = 12 + fmt.chunk.length;
        out.set([100, 97, 116, 97], d); o.setUint32(d + 4, len, true);
        out.set(new Uint8Array(data.buffer || data, data.byteOffset || 0, len), d + 8);
        return out;
      };
      return { from, to: from + want, seconds: want / fmt.byteRate, wrap };
    }
    if (size > 0xfffffff0) return null;
    p += 8 + size + (size & 1);
  }
  return null;
}
