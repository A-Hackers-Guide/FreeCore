// Edit recipes: the non-destructive description of every change made to a
// photo. The original file is never touched; the recipe is rendered on demand
// (render.js) and saved in IndexedDB. Pure data + math, no DOM.

import { normalizeFx } from "./fx.js";
import { normalizeLiquify } from "./liquify.js";
import { normalizeOptics } from "./optics.js";
import { parseJSONSafe } from "./safety.js";

// Round 8 (security audit): recipes also arrive from preset files, preset codes and
// restored backups, so every array is checked before it is walked (a number where a
// point was expected used to throw), values must be finite, and the sizes are capped:
// 64 points per curve, 200 000 brush points per mask, 500 overlays, 1 MB per preset file.
export const MAX_PRESET_BYTES = 1048576;
const MAX_CODE = 65536, MAX_CURVE_POINTS = 64, MAX_BRUSH_POINTS = 200000, MAX_OVERLAYS = 500, MAX_PRESETS = 200;
const fin = (v) => typeof v === "number" ? Number.isFinite(v) : v != null && v !== "" && Number.isFinite(+v);
const isPt = (p) => Array.isArray(p) && p.length >= 2 && fin(p[0]) && fin(p[1]);

export const VERSION = 1;

// Slider definitions. Values are stored as integers in [min, max]; 0 = untouched.
export const ADJUST = [
  { key: "exposure", label: "Exposure", min: -100, max: 100, group: "light" },
  { key: "brightness", label: "Brightness", min: -100, max: 100, group: "light" },
  { key: "contrast", label: "Contrast", min: -100, max: 100, group: "light" },
  { key: "highlights", label: "Highlights", min: -100, max: 100, group: "light" },
  { key: "shadows", label: "Shadows", min: -100, max: 100, group: "light" },
  { key: "whites", label: "Whites", min: -100, max: 100, group: "light" },
  { key: "blacks", label: "Blacks", min: -100, max: 100, group: "light" },
  { key: "saturation", label: "Saturation", min: -100, max: 100, group: "color" },
  { key: "vibrance", label: "Vibrance", min: -100, max: 100, group: "color" },
  { key: "temperature", label: "Warmth", min: -100, max: 100, group: "color" },
  { key: "tint", label: "Tint", min: -100, max: 100, group: "color" },
  { key: "sharpen", label: "Sharpen", min: 0, max: 100, group: "detail" },
  { key: "clarity", label: "Clarity", min: -100, max: 100, group: "detail" },
  { key: "dehaze", label: "Dehaze", min: -100, max: 100, group: "detail" },
  { key: "blur", label: "Soften", min: 0, max: 100, group: "detail" },
  { key: "vignette", label: "Vignette", min: -100, max: 100, group: "effects" },
  { key: "grain", label: "Grain", min: 0, max: 100, group: "effects" },
  { key: "fade", label: "Fade", min: 0, max: 100, group: "effects" },
];
export const ADJUST_KEYS = ADJUST.map((a) => a.key);
export const HSL_BANDS = [
  { key: "red", label: "Red", hue: 0, color: "#e5484d" },
  { key: "orange", label: "Orange", hue: 30, color: "#f08c2e" },
  { key: "yellow", label: "Yellow", hue: 58, color: "#e8c22d" },
  { key: "green", label: "Green", hue: 115, color: "#3fae4f" },
  { key: "aqua", label: "Aqua", hue: 180, color: "#2bb6c4" },
  { key: "blue", label: "Blue", hue: 225, color: "#3a6ff0" },
  { key: "purple", label: "Purple", hue: 275, color: "#8b5cf6" },
  { key: "magenta", label: "Magenta", hue: 320, color: "#db3fb2" },
];

export const ASPECTS = [
  { id: "free", label: "Free", ratio: 0 },
  { id: "original", label: "Original", ratio: -1 },
  { id: "1:1", label: "Square", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "5:4", label: "5:4", ratio: 5 / 4 },
  { id: "3:2", label: "3:2", ratio: 3 / 2 },
  { id: "2:3", label: "2:3", ratio: 2 / 3 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
  { id: "3:4", label: "3:4", ratio: 3 / 4 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "9:16", label: "9:16 Story", ratio: 9 / 16 },
  { id: "21:9", label: "21:9", ratio: 21 / 9 },
];

const IDENTITY_CURVE = () => [[0, 0], [1, 1]];

export function defaultRecipe() {
  return {
    v: VERSION,
    rotate: 0, flipH: false, flipV: false, straighten: 0,
    perspective: { h: 0, v: 0 },
    crop: null,              // { x, y, w, h } normalized to the rotated + straightened frame
    aspect: "free",
    adj: {},                 // { exposure: 20, ... } only non-zero keys
    filter: null,            // { id, amount: 0..100 }
    curves: null,            // { rgb, r, g, b } each [[x,y], ...] in 0..1
    hsl: null,               // { red: { h, s, l }, ... } -100..100
    overlays: [],            // text, stickers, drawings, privacy masks, red-eye fixes, heal / clone spots
    split: null,             // split toning { sh: hue, ss: 0..100, hi: hue, hs: 0..100, bal: -100..100 }
    local: [],               // selective adjustments [{ kind: radial|linear|brush, ..., adj }] in frame coords
    warp: null,              // 4-point perspective: quad TL,TR,BR,BL normalized to the rotated frame
    lens: 0,                 // radial distortion correction -100..100
    levels: null,            // { rgb, r, g, b } each [inBlack, gamma, inWhite, outBlack, outWhite] (0..255, gamma 0.1..9.99)
    lut: null,               // 3D colour lookup table (.cube) { id, amount: 0..100 }, data kept by luts.js
    fx: null,                // darkroom effects (fx.js): denoise, B&W mixer, grading wheels, duotone, halation, leaks, vignette shape...
    liquify: null,           // liquify strokes (liquify.js) in frame coords
    optics: null,            // lens corrections on pixels (optics.js): chromatic aberration, defringe, lens vignetting
  };
}
// Adjustments a selective mask can carry (all per-pixel tone/colour).
// "bokeh" is a lens blur (0..100) for background blur / tilt-shift, the rest are -100..100.
export const LOCAL_ADJ = ["exposure", "contrast", "highlights", "shadows", "saturation", "hue", "temperature", "tint", "dehaze", "bokeh", "smooth", "whiten"];
// Mask adjustments that only go up (0..100): lens blur, skin smoothing, teeth whitening.
export const LOCAL_POSITIVE = new Set(["bokeh", "smooth", "whiten"]);

export function normalizeRecipe(r) {
  const d = defaultRecipe();
  if (!r || typeof r !== "object") return d;
  const out = { ...d, ...r };
  out.rotate = (((Math.round((+r.rotate || 0) / 90) * 90) % 360) + 360) % 360;
  out.straighten = clampN(+r.straighten || 0, -45, 45);
  out.perspective = { h: clampN(+(r.perspective && r.perspective.h) || 0, -100, 100), v: clampN(+(r.perspective && r.perspective.v) || 0, -100, 100) };
  out.flipH = !!r.flipH; out.flipV = !!r.flipV;
  out.adj = {};
  for (const a of ADJUST) { const v = Math.round(+((r.adj || {})[a.key]) || 0); if (v) out.adj[a.key] = clampN(v, a.min, a.max); }
  out.crop = r.crop && r.crop.w > 0 && r.crop.h > 0 ? clampCrop(r.crop) : null;
  if (out.crop && out.crop.x === 0 && out.crop.y === 0 && out.crop.w === 1 && out.crop.h === 1) out.crop = null;
  out.filter = r.filter && r.filter.id && r.filter.id !== "none" && FILTER_MAP[r.filter.id] ? { id: r.filter.id, amount: clampN(r.filter.amount == null ? 100 : +r.filter.amount, 0, 100) } : null;
  out.curves = normalizeCurves(r.curves);
  out.hsl = normalizeHsl(r.hsl);
  out.overlays = Array.isArray(r.overlays) ? r.overlays.filter((o) => o && typeof o === "object" && typeof o.type === "string").slice(0, MAX_OVERLAYS) : [];
  out.split = normalizeSplit(r.split);
  out.local = Array.isArray(r.local) ? r.local.map(normalizeLocal).filter(Boolean) : [];
  out.warp = normalizeQuad(r.warp);
  out.lens = clampN(Math.round(+r.lens || 0), -100, 100);
  out.levels = normalizeLevels(r.levels);
  out.lut = r.lut && typeof r.lut.id === "string" && r.lut.id ? { id: r.lut.id.slice(0, 40), amount: clampN(r.lut.amount == null ? 100 : Math.round(+r.lut.amount) || 0, 0, 100), name: r.lut.name ? String(r.lut.name).slice(0, 60) : "" } : null;
  if (out.lut && !out.lut.amount) out.lut = null;
  out.fx = normalizeFx(r.fx);
  out.liquify = normalizeLiquify(r.liquify);
  out.optics = normalizeOptics(r.optics);
  return out;
}
/* ---------------------------------------------------------------- levels */
export const IDENTITY_LEVELS = () => [0, 1, 255, 0, 255];
export const isIdentityLevels = (l) => !l || (l[0] === 0 && Math.abs(l[1] - 1) < 1e-3 && l[2] === 255 && l[3] === 0 && l[4] === 255);
function normalizeLevel(l) {
  if (!Array.isArray(l) || l.length < 5) return IDENTITY_LEVELS();
  let inB = clampN(Math.round(+l[0] || 0), 0, 253), inW = clampN(Math.round(l[2] == null ? 255 : +l[2]), 2, 255);
  if (inW <= inB + 1) inW = Math.min(255, inB + 2);
  const gamma = clampN(Math.round((+l[1] || 1) * 100) / 100, 0.1, 9.99);
  const outB = clampN(Math.round(+l[3] || 0), 0, 255), outW = clampN(Math.round(l[4] == null ? 255 : +l[4]), 0, 255);
  return [inB, gamma, inW, outB, outW];
}
function normalizeLevels(lv) {
  if (!lv || typeof lv !== "object") return null;
  const out = {};
  let any = false;
  for (const k of ["rgb", "r", "g", "b"]) { out[k] = normalizeLevel(lv[k]); if (!isIdentityLevels(out[k])) any = true; }
  return any ? out : null;
}
// Photoshop-style levels → 256-entry lookup table.
export function levelsLUT(l) {
  const [inB, gamma, inW, outB, outW] = l || IDENTITY_LEVELS();
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const t = clampN((i - inB) / (inW - inB), 0, 1);
    lut[i] = Math.round(clampN(outB + Math.pow(t, 1 / gamma) * (outW - outB), 0, 255));
  }
  return lut;
}
// Auto levels from a histogram ({ r, g, b, l } arrays of 256): clip 0.1 % at each end of each channel.
export function autoLevels(hist, clip = 0.001) {
  const ends = (arr) => {
    const total = arr.reduce((a, b) => a + b, 0) || 1;
    let lo = 0, hi = 255, acc = 0;
    for (let i = 0; i < 256; i++) { acc += arr[i]; if (acc > total * clip) { lo = i; break; } }
    acc = 0;
    for (let i = 255; i >= 0; i--) { acc += arr[i]; if (acc > total * clip) { hi = i; break; } }
    return hi - lo < 10 ? [0, 255] : [lo, hi];
  };
  const out = { rgb: IDENTITY_LEVELS() };
  for (const k of ["r", "g", "b"]) { const [lo, hi] = ends(hist[k]); out[k] = [lo, 1, hi, 0, 255]; }
  return normalizeLevels(out);
}
// Levels then curves, per channel, composed into one table each (null when both are untouched).
export function channelLUTs(recipe) {
  const cv = recipe.curves && !(isIdentityCurve(recipe.curves.rgb) && isIdentityCurve(recipe.curves.r) && isIdentityCurve(recipe.curves.g) && isIdentityCurve(recipe.curves.b)) ? recipe.curves : null;
  const lv = recipe.levels && !["rgb", "r", "g", "b"].every((k) => isIdentityLevels(recipe.levels[k])) ? recipe.levels : null;
  if (!cv && !lv) return null;
  const id = Uint8Array.from({ length: 256 }, (_, i) => i);
  const m = cv ? curveLUT(cv.rgb) : id, lm = lv ? levelsLUT(lv.rgb) : id;
  const one = (k) => {
    const c = cv ? curveLUT(cv[k]) : id, l = lv ? levelsLUT(lv[k]) : id;
    const out = new Uint8Array(256);
    for (let i = 0; i < 256; i++) out[i] = c[m[l[lm[i]]]];
    return out;
  };
  return { r: one("r"), g: one("g"), b: one("b") };
}
function normalizeSplit(sp) {
  if (!sp) return null;
  const o = { sh: ((Math.round(+sp.sh || 0) % 360) + 360) % 360, ss: clampN(Math.round(+sp.ss || 0), 0, 100), hi: ((Math.round(+sp.hi || 0) % 360) + 360) % 360, hs: clampN(Math.round(+sp.hs || 0), 0, 100), bal: clampN(Math.round(+sp.bal || 0), -100, 100) };
  return o.ss || o.hs ? o : null;
}
const num = (v, d) => (v == null || v === "" || isNaN(+v) ? d : +v);
function normalizeLocal(L) {
  if (!L || !["radial", "linear", "brush", "full"].includes(L.kind)) return null;
  const adj = {};
  for (const k of LOCAL_ADJ) { const v = Math.round(+((L.adj || {})[k]) || 0); if (v) adj[k] = clampN(v, LOCAL_POSITIVE.has(k) ? 0 : -100, 100); }
  for (const k of LOCAL_POSITIVE) if (!adj[k]) delete adj[k];
  const out = { id: String(L.id || Math.random().toString(36).slice(2, 8)), kind: L.kind, adj, invert: !!L.invert, feather: clampN(num(L.feather, 50), 0, 100), name: L.name ? String(L.name).slice(0, 40) : "" };
  const range = normalizeRange(L.range);
  if (range) out.range = range;
  if (L.kind === "radial") Object.assign(out, { cx: num(L.cx, 0.5), cy: num(L.cy, 0.5), rx: clampN(num(L.rx, 0.25), 0.005, 2), ry: clampN(num(L.ry, 0.25), 0.005, 2), rot: num(L.rot, 0) });
  else if (L.kind === "linear") Object.assign(out, { x1: num(L.x1, 0.5), y1: num(L.y1, 0.2), x2: num(L.x2, 0.5), y2: num(L.y2, 0.6) });
  else if (L.kind === "brush") {
    let left = MAX_BRUSH_POINTS;
    out.strokes = [];
    for (const s of Array.isArray(L.strokes) ? L.strokes : []) {
      if (left <= 0) break;
      if (!s || typeof s !== "object" || !Array.isArray(s.points)) continue;
      const points = [];
      for (const p of s.points) {
        if (points.length >= left) break;
        if (isPt(p)) points.push([+p[0], +p[1], p[2] == null || !fin(p[2]) ? 1 : clampN(+p[2], 0.05, 1)]);
      }
      if (!points.length) continue;
      left -= points.length;
      out.strokes.push({ size: clampN(fin(s.size) && +s.size ? +s.size : 0.05, 0.002, 1), erase: !!s.erase, flow: clampN(s.flow == null || !fin(s.flow) ? 1 : +s.flow, 0.05, 1), points });
    }
  }
  return out;
}
// Range refinement of a mask: keep only some brightnesses ("lum", 0..100) or one colour ("color", hue ± width degrees).
export function normalizeRange(g) {
  if (!g || typeof g !== "object") return null;
  const soft = clampN(Math.round(num(g.soft, 30)), 0, 100);
  if (g.mode === "lum") {
    let lo = clampN(Math.round(num(g.lo, 0)), 0, 100), hi = clampN(Math.round(num(g.hi, 100)), 0, 100);
    if (hi < lo) [lo, hi] = [hi, lo];
    return lo === 0 && hi === 100 ? null : { mode: "lum", lo, hi, soft };
  }
  if (g.mode === "color") return { mode: "color", hue: ((Math.round(num(g.hue, 0)) % 360) + 360) % 360, width: clampN(Math.round(num(g.width, 25)), 5, 90), soft };
  return null;
}
function normalizeQuad(q) {
  if (!Array.isArray(q) || q.length !== 4 || !q.every(Array.isArray)) return null;
  const pts = q.map((p) => [clampN(+p[0] || 0, -0.5, 1.5), clampN(+p[1] || 0, -0.5, 1.5)]);
  const id = [[0, 0], [1, 0], [1, 1], [0, 1]];
  return pts.every(([x, y], i) => Math.abs(x - id[i][0]) < 1e-4 && Math.abs(y - id[i][1]) < 1e-4) ? null : pts;
}
function normalizeCurves(c) {
  if (!c || typeof c !== "object") return null;
  const out = {};
  let any = false;
  for (const k of ["rgb", "r", "g", "b"]) {
    let pts = Array.isArray(c[k]) ? c[k].filter(isPt).map(([x, y]) => [clampN(+x, 0, 1), clampN(+y, 0, 1)]).sort((a, b) => a[0] - b[0]) : IDENTITY_CURVE();
    if (pts.length > MAX_CURVE_POINTS) { const src = pts; pts = Array.from({ length: MAX_CURVE_POINTS }, (_, i) => src[Math.round(i * (src.length - 1) / (MAX_CURVE_POINTS - 1))]); }
    out[k] = pts.length >= 2 ? pts : IDENTITY_CURVE();
    if (!isIdentityCurve(out[k])) any = true;
  }
  return any ? out : null;
}
export const isIdentityCurve = (pts) => !pts || pts.every(([x, y]) => Math.abs(x - y) < 1e-4);
function normalizeHsl(hsl) {
  if (!hsl) return null;
  const out = {};
  let any = false;
  for (const b of HSL_BANDS) {
    const v = hsl[b.key];
    if (!v) continue;
    const o = { h: clampN(Math.round(+v.h || 0), -100, 100), s: clampN(Math.round(+v.s || 0), -100, 100), l: clampN(Math.round(+v.l || 0), -100, 100) };
    if (o.h || o.s || o.l) { out[b.key] = o; any = true; }
  }
  return any ? out : null;
}

export function isIdentity(r) {
  const n = normalizeRecipe(r);
  return !n.rotate && !n.flipH && !n.flipV && !n.straighten && !n.perspective.h && !n.perspective.v && !n.crop &&
    !Object.keys(n.adj).length && !n.filter && !n.curves && !n.hsl && !n.overlays.length && !n.split && !n.local.length && !n.warp && !n.lens && !n.levels && !n.lut && !n.fx && !n.liquify && !n.optics;
}
export const hasGeometry = (r) => !!(r && (r.rotate || r.flipH || r.flipV || r.straighten || r.crop || r.warp || r.lens || (r.perspective && (r.perspective.h || r.perspective.v)) || (r.liquify && r.liquify.length)));
export const hasPixelOps = (r) => !!(r && (Object.keys(r.adj || {}).length || r.filter || r.curves || r.hsl || r.split || r.levels || r.lut || r.fx || r.optics || (r.local && r.local.some((L) => Object.keys(L.adj || {}).length))));

// What "Copy edits" carries to other photos: the look, not the framing or the markup.
export function pickCopyable(r) {
  const n = normalizeRecipe(r);
  return { adj: { ...n.adj }, filter: n.filter ? { ...n.filter } : null, curves: n.curves ? JSON.parse(JSON.stringify(n.curves)) : null, hsl: n.hsl ? JSON.parse(JSON.stringify(n.hsl)) : null, split: n.split ? { ...n.split } : null, lens: n.lens || 0, levels: n.levels ? JSON.parse(JSON.stringify(n.levels)) : null, lut: n.lut ? { ...n.lut } : null, fx: n.fx ? JSON.parse(JSON.stringify(n.fx)) : null, optics: n.optics ? { ...n.optics } : null };
}
// The editor's clipboard: the look plus the masks ("Paste some edits" can bring them along; a plain paste doesn't).
export function copyForClipboard(r) {
  const n = normalizeRecipe(r);
  const out = pickCopyable(n);
  if (n.local.length) out.local = JSON.parse(JSON.stringify(n.local));
  return out;
}
export function pasteInto(target, copied) {
  const n = normalizeRecipe(target);
  const c = copied || {};
  return normalizeRecipe({ ...n, adj: { ...(c.adj || {}) }, filter: c.filter || null, curves: c.curves || null, hsl: c.hsl || null, split: c.split || null, lens: c.lens != null ? c.lens : n.lens, levels: c.levels || null, lut: c.lut || null, fx: c.fx || null, optics: c.optics !== undefined ? c.optics : n.optics });
}

/* ------------------------------------------------- paste only some parts */

// "Paste some edits": the look split into parts the user can tick.
const LIGHT_KEYS = ["exposure", "brightness", "contrast", "highlights", "shadows", "whites", "blacks"];
const COLOUR_KEYS = ["saturation", "vibrance", "temperature", "tint"];
const DETAIL_KEYS = ["sharpen", "clarity", "dehaze", "blur"];
const EFFECT_KEYS = ["vignette", "grain", "fade"];
const FX_DETAIL = ["denoise", "colorNoise", "sharpRadius", "sharpThreshold"];
export const COPY_PARTS = [
  { id: "light", label: "Light (exposure, contrast, highlights…)" },
  { id: "colour", label: "Colour (white balance, saturation, colour mixer, split toning)" },
  { id: "detail", label: "Detail (sharpening, clarity, dehaze, noise reduction)" },
  { id: "effects", label: "Effects (vignette, grain, fade, grading, B&W…)" },
  { id: "filter", label: "Filter" },
  { id: "curves", label: "Curves & levels" },
  { id: "lut", label: "LUT" },
  { id: "lens", label: "Lens corrections" },
  { id: "masks", label: "Masks (selective adjustments)" },
];
// What a copy holds, for showing only the parts that would change something.
export function partsIn(copied) {
  const c = copied || {}, a = c.adj || {}, fx = c.fx || {};
  const has = (keys) => keys.some((k) => a[k]);
  const out = [];
  if (has(LIGHT_KEYS)) out.push("light");
  if (has(COLOUR_KEYS) || c.hsl || c.split) out.push("colour");
  if (has(DETAIL_KEYS) || FX_DETAIL.some((k) => fx[k] != null)) out.push("detail");
  if (has(EFFECT_KEYS) || Object.keys(fx).some((k) => !FX_DETAIL.includes(k))) out.push("effects");
  if (c.filter) out.push("filter");
  if (c.curves || c.levels) out.push("curves");
  if (c.lut) out.push("lut");
  if (c.lens || c.optics) out.push("lens");
  if (c.local && c.local.length) out.push("masks");
  return out;
}
// Pastes only the chosen parts of a copy (others keep the target's own values).
export function pasteParts(target, copied, parts) {
  const n = normalizeRecipe(target);
  const c = copied || {};
  const P = new Set(parts || []);
  const adj = { ...n.adj };
  const take = (keys) => { for (const k of keys) { const v = (c.adj || {})[k]; if (v) adj[k] = v; else delete adj[k]; } };
  if (P.has("light")) take(LIGHT_KEYS);
  if (P.has("colour")) take(COLOUR_KEYS);
  if (P.has("detail")) take(DETAIL_KEYS);
  if (P.has("effects")) take(EFFECT_KEYS);
  const fx = n.fx ? { ...n.fx } : {};
  const cfx = c.fx || {};
  for (const k of new Set([...Object.keys(fx), ...Object.keys(cfx)])) {
    if (!P.has(FX_DETAIL.includes(k) ? "detail" : "effects")) continue;
    if (cfx[k] != null) fx[k] = JSON.parse(JSON.stringify(cfx[k])); else delete fx[k];
  }
  const out = { ...n, adj, fx: Object.keys(fx).length ? fx : null };
  if (P.has("colour")) { out.hsl = c.hsl || null; out.split = c.split || null; }
  if (P.has("filter")) out.filter = c.filter || null;
  if (P.has("curves")) { out.curves = c.curves || null; out.levels = c.levels || null; }
  if (P.has("lut")) out.lut = c.lut || null;
  if (P.has("lens")) { out.lens = c.lens || 0; out.optics = c.optics || null; }
  if (P.has("masks")) out.local = JSON.parse(JSON.stringify(c.local || []));
  return normalizeRecipe(out);
}

/* --------------------------------------------------------------- presets */

// A preset is a named look (what Copy edits carries). Shared as small .fpreset.json files.
export function makePreset(name, recipe) {
  return { type: "freephotos-preset", v: 1, id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: String(name || "My preset").slice(0, 60), look: pickCopyable(recipe) };
}
export function parsePreset(text) {
  let o;
  try { o = typeof text === "string" ? parseJSONSafe(text, MAX_PRESET_BYTES) : text; } catch { return null; }
  const list = Array.isArray(o) ? o : o && Array.isArray(o.presets) ? o.presets : [o];
  const out = [];
  for (const p of list.slice(0, MAX_PRESETS)) {
    if (!p || p.type !== "freephotos-preset" || !p.look || typeof p.look !== "object") continue;
    try {
      const look = pickCopyable(p.look);
      out.push({ type: "freephotos-preset", v: 1, id: String(p.id || "u" + Math.random().toString(36).slice(2, 9)).slice(0, 40), name: String(p.name || "Preset").slice(0, 60), look });
    } catch { /* a malformed preset is skipped, the rest still import */ }
  }
  return out.length ? out : null;
}
// Presets as a short code to paste in a chat: "FP1." + base64url(JSON of [name, look]).
const b64url = (str) => { const bytes = new TextEncoder().encode(str); let bin = ""; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64url = (s) => { const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); };
export function presetToCode(p) {
  const look = pickCopyable(p.look || p);
  // drop empty parts to keep the code short
  delete look.lut; // LUT files live on each device, they don't fit in a code
  for (const k of Object.keys(look)) { const v = look[k]; if (v == null || v === 0 || (typeof v === "object" && !Object.keys(v).length)) delete look[k]; }
  return "FP1." + b64url(JSON.stringify([String(p.name || "Preset").slice(0, 60), look]));
}
export function presetFromCode(code) {
  const m = /FP1\.([A-Za-z0-9_-]+)/.exec(String(code || "").slice(0, MAX_CODE + 64));
  if (!m || m[1].length > MAX_CODE) return null;
  try {
    const arr = parseJSONSafe(unb64url(m[1]), MAX_CODE);
    if (!Array.isArray(arr)) return null;
    const [name, look] = arr;
    if (!look || typeof look !== "object") return null;
    return { type: "freephotos-preset", v: 1, id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: String(name || "Preset").slice(0, 60), look: pickCopyable(look) };
  } catch { return null; }
}

export function recipeSummary(r) {
  const n = normalizeRecipe(r);
  const out = [];
  if (n.crop || n.straighten || n.perspective.h || n.perspective.v) out.push("Cropped");
  if (n.rotate) out.push("Rotated");
  if (n.flipH || n.flipV) out.push("Flipped");
  if (n.filter) out.push((FILTER_MAP[n.filter.id] || {}).name + " filter");
  const k = Object.keys(n.adj).length;
  if (k) out.push(k === 1 ? ADJUST.find((a) => a.key === Object.keys(n.adj)[0]).label : k + " adjustments");
  if (n.curves) out.push("Curves");
  if (n.levels) out.push("Levels");
  if (n.lut) out.push((n.lut.name || "LUT") + " LUT");
  if (n.hsl) out.push("Colour mix");
  if (n.split) out.push("Split toning");
  if (n.local.length) out.push(n.local.length === 1 ? "1 mask" : n.local.length + " masks");
  if (n.warp) out.push("Perspective");
  if (n.lens || n.optics) out.push("Lens correction");
  if (n.fx) out.push("Effects");
  if (n.liquify) out.push("Liquify");
  const ov = n.overlays.length;
  const heals = n.overlays.filter((o) => o.type === "heal" || o.type === "clone").length;
  if (heals) out.push(heals === 1 ? "1 retouch" : heals + " retouches");
  if (ov - heals) out.push(ov - heals === 1 ? "1 markup" : ov - heals + " markups");
  return out;
}

/* --------------------------------------------------------------- filters */

// Each filter is a set of adjustment deltas plus optional colour extras.
// `amount` (0-100) scales the whole filter.
export const FILTERS = [
  { id: "vivid", name: "Vivid", adj: { contrast: 18, saturation: 25, vibrance: 20, clarity: 10 } },
  { id: "bright", name: "Bright", adj: { exposure: 18, shadows: 25, highlights: -15, vibrance: 10 } },
  { id: "warm", name: "Warm", adj: { temperature: 35, vibrance: 10, contrast: 5 } },
  { id: "cool", name: "Cool", adj: { temperature: -35, tint: -5, contrast: 6 } },
  { id: "golden", name: "Golden", adj: { temperature: 45, tint: 8, highlights: -10, saturation: 10 }, split: { sh: [0.05, 0.02, -0.04], hi: [0.08, 0.05, -0.02] } },
  { id: "lush", name: "Lush", adj: { saturation: 15, vibrance: 30, shadows: 15, contrast: 10 }, hsl: { green: { s: 25, l: -5 }, yellow: { s: 15 } } },
  { id: "teal", name: "Teal & Orange", adj: { contrast: 15, vibrance: 10 }, split: { sh: [-0.06, 0.02, 0.07], hi: [0.07, 0.03, -0.05] } },
  { id: "cinema", name: "Cinema", adj: { contrast: 22, blacks: -10, saturation: -10, vignette: 25, fade: 8 }, split: { sh: [-0.04, 0.01, 0.06], hi: [0.05, 0.02, -0.03] } },
  { id: "dramatic", name: "Dramatic", adj: { contrast: 35, clarity: 30, highlights: -30, shadows: 20, saturation: -10, vignette: 30 } },
  { id: "moody", name: "Moody", adj: { exposure: -12, contrast: 18, saturation: -25, temperature: -10, vignette: 35, fade: 10 } },
  { id: "matte", name: "Matte", adj: { contrast: -10, fade: 30, saturation: -5, highlights: -10 } },
  { id: "film", name: "Film", adj: { contrast: 10, fade: 18, grain: 25, saturation: -8, temperature: 8 }, split: { sh: [0.0, 0.03, 0.04], hi: [0.04, 0.02, 0.0] } },
  { id: "fadedfilm", name: "Faded film", adj: { contrast: -15, fade: 35, saturation: -20, temperature: 12, grain: 15 } },
  { id: "vintage", name: "Vintage", adj: { contrast: -5, fade: 25, saturation: -30, temperature: 25, vignette: 30 }, sepia: 0.25 },
  { id: "retro", name: "Retro 70s", adj: { temperature: 30, tint: 10, fade: 20, saturation: 10, contrast: -5 }, split: { sh: [0.02, -0.02, 0.06], hi: [0.08, 0.05, -0.06] } },
  { id: "polaroid", name: "Instant", adj: { exposure: 10, contrast: -8, fade: 22, temperature: 10, tint: -6, vignette: 15 }, split: { sh: [-0.02, 0.03, 0.05], hi: [0.05, 0.04, 0.0] } },
  { id: "pastel", name: "Pastel", adj: { exposure: 12, contrast: -25, saturation: -15, fade: 20, highlights: -10 } },
  { id: "chrome", name: "Chrome", adj: { contrast: 25, saturation: 15, clarity: 15, highlights: -10, blacks: -10 } },
  { id: "desert", name: "Desert", adj: { temperature: 30, saturation: -10, contrast: 10, fade: 10 }, hsl: { orange: { s: 20, l: 5 }, blue: { s: -30 } } },
  { id: "arctic", name: "Arctic", adj: { temperature: -40, exposure: 8, saturation: -20, highlights: 10, contrast: 5 } },
  { id: "rose", name: "Rosé", adj: { tint: 20, temperature: 8, exposure: 5, fade: 12, contrast: -5 } },
  { id: "bw", name: "B&W", adj: { contrast: 12 }, mono: true },
  { id: "noir", name: "Noir", adj: { contrast: 45, blacks: -25, whites: 15, clarity: 20, vignette: 35, grain: 10 }, mono: true },
  { id: "monosoft", name: "Mono soft", adj: { contrast: -15, fade: 20, exposure: 6 }, mono: true },
  { id: "silver", name: "Silver", adj: { contrast: 20, highlights: -20, shadows: 15, clarity: 10 }, mono: true, split: { sh: [-0.01, 0.0, 0.03], hi: [0.0, 0.0, 0.0] } },
  { id: "sepia", name: "Sepia", adj: { contrast: 8, fade: 10 }, sepia: 1 },
  { id: "infrared", name: "Dreamy", adj: { exposure: 10, blur: 12, highlights: 15, contrast: -10, fade: 10, vibrance: 15 } },
  { id: "harbor", name: "Harbour", adj: { contrast: 12, saturation: -12, temperature: -12, clarity: 8 }, split: { sh: [-0.05, 0.02, 0.06], hi: [0.02, 0.02, 0.0] } },
  { id: "ember", name: "Ember", adj: { contrast: 18, temperature: 30, tint: 6, blacks: -8, vignette: 20 }, split: { sh: [0.06, 0.0, -0.03], hi: [0.06, 0.03, -0.03] } },
  { id: "meadow", name: "Meadow", adj: { exposure: 6, vibrance: 25, shadows: 18, contrast: 6 }, hsl: { green: { h: -8, s: 18 }, yellow: { h: -6, s: 10 } } },
  { id: "dusk", name: "Dusk", adj: { exposure: -6, contrast: 10, temperature: 15, tint: 14, fade: 8 }, split: { sh: [0.02, -0.02, 0.07], hi: [0.07, 0.02, 0.02] } },
  { id: "slide", name: "Slide film", adj: { contrast: 28, saturation: 20, blacks: -12, highlights: -12 }, hsl: { blue: { s: 15, l: -8 }, red: { s: 10 } } },
  { id: "linen", name: "Linen", adj: { exposure: 8, contrast: -18, saturation: -25, fade: 22, temperature: 10 } },
  { id: "neon", name: "Neon nights", adj: { contrast: 25, saturation: 30, clarity: 15, blacks: -15 }, split: { sh: [0.02, -0.03, 0.08], hi: [0.06, -0.02, 0.06] } },
  { id: "honey", name: "Honey", adj: { temperature: 28, exposure: 6, shadows: 12, saturation: 6 }, split: { sh: [0.03, 0.02, -0.02], hi: [0.07, 0.05, -0.04] } },
  { id: "fjord", name: "Fjord", adj: { temperature: -25, contrast: 15, saturation: -18, clarity: 12, dehaze: 15 } },
  { id: "ink", name: "Ink", adj: { contrast: 55, blacks: -30, whites: 20, clarity: 30, grain: 18 }, mono: true },
];
export const FILTER_MAP = Object.fromEntries(FILTERS.map((f) => [f.id, f]));

// Adjustments actually applied = user's sliders + the filter's deltas × amount.
export function effectiveAdjust(r) {
  const out = { ...(r.adj || {}) };
  const f = r.filter && FILTER_MAP[r.filter.id];
  if (f) {
    const k = (r.filter.amount == null ? 100 : r.filter.amount) / 100;
    for (const [key, v] of Object.entries(f.adj || {})) {
      const def = ADJUST.find((a) => a.key === key);
      out[key] = clampN((out[key] || 0) + v * k, def ? def.min : -100, def ? def.max : 100);
    }
  }
  return out;
}
export function effectiveHsl(r) {
  const f = r.filter && FILTER_MAP[r.filter.id];
  if (!f || !f.hsl) return r.hsl || null;
  const k = (r.filter.amount == null ? 100 : r.filter.amount) / 100;
  const out = JSON.parse(JSON.stringify(r.hsl || {}));
  for (const [band, v] of Object.entries(f.hsl)) {
    const o = out[band] || { h: 0, s: 0, l: 0 };
    o.h = clampN((o.h || 0) + (v.h || 0) * k, -100, 100); o.s = clampN((o.s || 0) + (v.s || 0) * k, -100, 100); o.l = clampN((o.l || 0) + (v.l || 0) * k, -100, 100);
    out[band] = o;
  }
  return out;
}
export function filterExtras(r) {
  const f = r.filter && FILTER_MAP[r.filter.id];
  if (!f) return null;
  const k = (r.filter.amount == null ? 100 : r.filter.amount) / 100;
  if (!f.mono && !f.sepia && !f.split) return null;
  return { mono: f.mono ? k : 0, sepia: (f.sepia || 0) * k, split: f.split ? { sh: f.split.sh.map((x) => x * k), hi: f.split.hi.map((x) => x * k) } : null };
}

/* ---------------------------------------------------------------- curves */

// Monotone cubic interpolation (Fritsch–Carlson) through the points.
export function monotoneCurve(points) {
  const p = (points && points.length >= 2 ? points : IDENTITY_CURVE()).slice().sort((a, b) => a[0] - b[0]);
  // merge duplicate x
  const xs = [], ys = [];
  for (const [x, y] of p) { if (xs.length && Math.abs(x - xs[xs.length - 1]) < 1e-6) { ys[ys.length - 1] = y; continue; } xs.push(x); ys.push(y); }
  const n = xs.length;
  if (n === 1) return () => ys[0];
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
export function curveLUT(points) {
  const f = monotoneCurve(points);
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.round(clampN(f(i / 255), 0, 1) * 255);
  return lut;
}

/* -------------------------------------------------------------- geometry */

export const rotatedSize = (w, h, rotate) => (rotate % 180 ? { w: h, h: w } : { w, h });

// Scale needed so an image rotated by `deg` still covers its own w×h frame
// (no empty corners after straightening).
export function coverScale(w, h, deg) {
  const a = Math.abs(deg) * Math.PI / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return Math.max((w * c + h * s) / w, (w * s + h * c) / h);
}

export function clampCrop(c, min = 0.02) {
  let w = clampN(+c.w || 1, min, 1), h = clampN(+c.h || 1, min, 1);
  const x = clampN(+c.x || 0, 0, 1 - w), y = clampN(+c.y || 0, 0, 1 - h);
  const r = (v) => Math.round(v * 1e5) / 1e5;
  return { x: r(x), y: r(y), w: r(w), h: r(h) };
}

// Largest crop with pixel aspect `ratio` (w/h) inside the frame W×H, centred on
// the current crop's centre (or the frame's).
export function fitAspect(crop, ratio, W, H) {
  const c = crop || { x: 0, y: 0, w: 1, h: 1 };
  if (!ratio || ratio <= 0) return clampCrop(c);
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  // normalized width/height for this ratio: (w*W)/(h*H) = ratio
  let w = 1, h = (W / H) / ratio;
  if (h > 1) { h = 1; w = ratio * H / W; }
  // keep roughly the current size if it's smaller
  const cur = Math.sqrt(c.w * c.h), full = Math.sqrt(w * h);
  if (cur < full * 0.98) { const k = cur / full; w *= k; h *= k; }
  return clampCrop({ x: cx - w / 2, y: cy - h / 2, w, h });
}

// Size (px) of the cropped result for a W×H (already EXIF-oriented) source.
export function croppedSize(W, H, r) {
  const { w, h } = rotatedSize(W, H, r.rotate || 0);
  const c = r.crop || { w: 1, h: 1 };
  return { w: Math.max(1, Math.round(w * c.w)), h: Math.max(1, Math.round(h * c.h)) };
}

// Export resize: { mode: "original" | "long" | "exact" | "percent", long, w, h, percent }.
export function resizeTo(w, h, opt) {
  if (!opt || opt.mode === "original" || !opt.mode) return { w, h };
  if (opt.mode === "long") {
    const L = Math.max(1, +opt.long || Math.max(w, h));
    if (Math.max(w, h) <= L) return { w, h };
    const k = L / Math.max(w, h);
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  if (opt.mode === "percent") { const k = clampN(+opt.percent || 100, 1, 400) / 100; return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; }
  if (opt.mode === "exact") {
    let W = Math.round(+opt.w || 0), H = Math.round(+opt.h || 0);
    if (W && !H) H = Math.round(h * W / w);
    if (H && !W) W = Math.round(w * H / h);
    return { w: clampN(W || w, 1, 16384), h: clampN(H || h, 1, 16384) };
  }
  return { w, h };
}

// Maps a point in output (cropped) normalized coords back to the source's normalized coords,
// ignoring straighten/perspective (used for red-eye placement hints, thumbnails).
export function outputToFrame(pt, r) {
  const c = r.crop || { x: 0, y: 0, w: 1, h: 1 };
  return { x: c.x + pt.x * c.w, y: c.y + pt.y * c.h };
}

/* --------------------------------------------------------- auto-enhance */

// From RGB + luma histograms (256 bins each) of a preview, suggest sliders:
// stretch levels to the 0.5% / 99.5% points, centre the midtones, neutralise
// colour casts halfway (grey world) and add a touch of vibrance.
export function autoEnhance(hist) {
  const total = hist.l.reduce((a, b) => a + b, 0) || 1;
  const pct = (arr, p) => { let acc = 0; for (let i = 0; i < 256; i++) { acc += arr[i]; if (acc >= total * p) return i; } return 255; };
  const lo = pct(hist.l, 0.005), hi = pct(hist.l, 0.995);
  let mean = 0;
  for (let i = 0; i < 256; i++) mean += i * hist.l[i];
  mean /= total;
  const avg = (arr) => { let s = 0; for (let i = 0; i < 256; i++) s += i * arr[i]; return s / total; };
  const r = avg(hist.r), g = avg(hist.g), b = avg(hist.b);
  const adj = {};
  if (lo > 4) adj.blacks = -Math.round(clampN((lo / 255) * 260, 0, 60));
  if (hi < 250) adj.whites = Math.round(clampN(((255 - hi) / 255) * 260, 0, 60));
  const target = 118;
  const m = mean + (adj.whites || 0) * 0.3 - (adj.blacks || 0) * 0.1;
  if (Math.abs(m - target) > 6) adj.exposure = Math.round(clampN((target - m) / 1.6, -45, 45));
  const spread = hi - lo;
  if (spread < 170) adj.contrast = Math.round(clampN((170 - spread) / 3, 0, 30));
  if (mean > 150) adj.highlights = -Math.round(clampN((mean - 150) / 2, 0, 35));
  if (mean < 90) adj.shadows = Math.round(clampN((90 - mean) / 1.5, 0, 40));
  const grey = (r + g + b) / 3 || 1;
  const warm = (b - r) / grey;        // >0: too blue → warm it up
  const green = (g - (r + b) / 2) / grey; // >0: too green → magenta
  if (Math.abs(warm) > 0.03) adj.temperature = Math.round(clampN(warm * 160, -35, 35));
  if (Math.abs(green) > 0.03) adj.tint = Math.round(clampN(green * 160, -30, 30));
  adj.vibrance = 15;
  return adj;
}

export function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
