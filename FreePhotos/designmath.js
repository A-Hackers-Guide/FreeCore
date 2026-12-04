// Pure helpers for the Design tool (design.js): canvas sizes, templates and
// their instantiation, fitting, hit-testing rotated boxes, snapping, layer
// moves / scaling, history and design-file validation. No DOM, so it runs in
// node: tests/design.test.mjs.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d, a = -Infinity, b = Infinity) => (typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d);
const str = (v, d) => (typeof v === "string" && v.length < 400 ? v : d);
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ---------------------------------------------------------------- sizes */

export const SIZES = [
  { id: "ig-post", name: "Instagram post", w: 1080, h: 1080 },
  { id: "ig-portrait", name: "Instagram portrait", w: 1080, h: 1350 },
  { id: "story", name: "Story / Reel", w: 1080, h: 1920 },
  { id: "fb-post", name: "Facebook post", w: 1200, h: 630 },
  { id: "fb-cover", name: "Facebook cover", w: 1640, h: 624 },
  { id: "x-post", name: "X / Twitter post", w: 1600, h: 900 },
  { id: "yt-thumb", name: "YouTube thumbnail", w: 1280, h: 720 },
  { id: "pin", name: "Pinterest pin", w: 1000, h: 1500 },
  { id: "li-banner", name: "LinkedIn banner", w: 1584, h: 396 },
  { id: "a4", name: "Poster A4", w: 2480, h: 3508 },
  { id: "letter", name: "Flyer Letter", w: 2550, h: 3300 },
  { id: "card", name: "Greeting card", w: 1500, h: 2100 },
  { id: "postcard", name: "Postcard", w: 1800, h: 1200 },
  { id: "wall-desk", name: "Desktop wallpaper", w: 1920, h: 1080 },
  { id: "wall-phone", name: "Phone wallpaper", w: 1170, h: 2532 },
];
export const MIN_SIDE = 16, MAX_SIDE = 12000;
export const sizeName = (w, h) => (SIZES.find((s) => s.w === w && s.h === h) || { name: "Custom" }).name;

// "1080x1350", "1080 × 1350", "1080,1350" → { w, h } (or null)
export function parseSize(s) {
  const m = String(s || "").trim().match(/^(\d{1,5})\s*(?:[x×*,]|by)\s*(\d{1,5})$/i);
  if (!m) return null;
  const w = +m[1], h = +m[2];
  return w >= MIN_SIDE && h >= MIN_SIDE && w <= MAX_SIDE && h <= MAX_SIDE ? { w, h } : null;
}

// Largest w×h with the same aspect that fits maxW×maxH.
export function fitSize(w, h, maxW, maxH, { upscale = true } = {}) {
  if (!(w > 0 && h > 0 && maxW > 0 && maxH > 0)) return { w: 0, h: 0, scale: 0 };
  let k = Math.min(maxW / w, maxH / h);
  if (!upscale) k = Math.min(1, k);
  return { w: w * k, h: h * k, scale: k };
}

// Export size for a scale factor, kept within browser canvas limits.
export function exportDims(w, h, scale = 1, { maxSide = 16384, maxPixels = 50e6 } = {}) {
  const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
  const k = Math.min(1, maxSide / Math.max(W, H), Math.sqrt(maxPixels / (W * H)));
  return { w: Math.max(1, Math.floor(W * k)), h: Math.max(1, Math.floor(H * k)), clamped: k < 1 };
}

/* ------------------------------------------------------- styles & lists */

export const BLENDS = ["normal", "multiply", "screen", "overlay", "soft-light", "hard-light", "darken", "lighten", "color-dodge", "color-burn", "difference", "exclusion", "hue", "saturation", "color", "luminosity"];
export const FILTERS = [["none", "None"], ["bw", "B&W"], ["sepia", "Sepia"], ["vivid", "Vivid"], ["warm", "Warm"], ["cool", "Cool"], ["fade", "Fade"], ["blur", "Blur"]];
export const FRAMES = [["none", "None"], ["solid", "Solid"], ["double", "Double"], ["rounded", "Rounded inset"], ["polaroid", "Polaroid"], ["film", "Film strip"]];
export const BG_TYPES = [["solid", "Solid"], ["linear", "Linear"], ["radial", "Radial"], ["none", "Transparent"]];

// CSS filter string for a canvas (ctx.filter). `amount` 1..100 only for blur;
// blur radius is relative to the shorter canvas side M so previews match exports.
export function filterCss(id, amount = 20, M = 1000) {
  switch (id) {
    case "bw": return "grayscale(1) contrast(1.05)";
    case "sepia": return "sepia(0.9)";
    case "vivid": return "saturate(1.6) contrast(1.08)";
    case "warm": return "sepia(0.3) saturate(1.3) hue-rotate(-8deg)";
    case "cool": return "saturate(1.1) hue-rotate(14deg) brightness(1.03)";
    case "fade": return "contrast(0.82) brightness(1.08) saturate(0.75)";
    case "blur": return `blur(${Math.max(0.5, (clamp(amount, 1, 100) / 1000) * M).toFixed(2)}px)`;
    default: return "none";
  }
}

/* -------------------------------------------------------------- geometry */

export function rotatePoint(x, y, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}
// box: { cx, cy, w, h, rot } (rot in degrees around the centre)
export const toLocal = (b, px, py) => rotatePoint(px - b.cx, py - b.cy, -(b.rot || 0));
export function boxCorners(b) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const [x, y] = rotatePoint((sx * b.w) / 2, (sy * b.h) / 2, b.rot || 0);
    return [b.cx + x, b.cy + y];
  });
}
export function aabb(b) {
  const c = boxCorners(b), xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
export function hitBox(b, px, py, { pad = 0, min = 0 } = {}) {
  if (!b) return false;
  const [x, y] = toLocal(b, px, py);
  return Math.abs(x) <= Math.max(b.w, min) / 2 + pad && Math.abs(y) <= Math.max(b.h, min) / 2 + pad;
}
// Index of the topmost (last) box containing the point, or -1. Null boxes are skipped.
export function hitTest(boxes, px, py, opts) {
  for (let i = boxes.length - 1; i >= 0; i--) if (boxes[i] && hitBox(boxes[i], px, py, opts)) return i;
  return -1;
}
export function rotHandlePos(b, off) {
  const [x, y] = rotatePoint(0, -b.h / 2 - off, b.rot || 0);
  return [b.cx + x, b.cy + y];
}
// Which handle of a selection box is under the point: "rotate", "nw", "ne", "se", "sw" or null.
export function handleAt(b, px, py, { size = 12, rotOffset = 28, rotate = true } = {}) {
  if (!b) return null;
  if (rotate) { const [rx, ry] = rotHandlePos(b, rotOffset); if (Math.hypot(px - rx, py - ry) <= size) return "rotate"; }
  const names = ["nw", "ne", "se", "sw"];
  const c = boxCorners(b);
  for (let i = 0; i < 4; i++) if (Math.hypot(px - c[i][0], py - c[i][1]) <= size) return names[i];
  return null;
}
export const normAngle = (deg) => { let a = ((deg + 180) % 360 + 360) % 360 - 180; if (a === -180) a = 180; return Math.round(a * 100) / 100; };
// Snap to the nearest multiple of `step` if within `tol` degrees.
export function snapAngle(deg, step = 45, tol = 4) {
  const m = Math.round(deg / step) * step;
  return Math.abs(m - deg) <= tol ? normAngle(m) : normAngle(deg);
}

/* -------------------------------------------------------------- snapping */

// Snap lines for a canvas W×H: edges and centres of the canvas and of other boxes.
export function snapTargets(W, H, others = []) {
  const xs = [0, W / 2, W], ys = [0, H / 2, H];
  for (const b of others) {
    if (!b) continue;
    const a = aabb(b);
    xs.push(a.x0, (a.x0 + a.x1) / 2, a.x1); ys.push(a.y0, (a.y0 + a.y1) / 2, a.y1);
  }
  return { xs, ys };
}
function snapAxis(lo, hi, vals, th) {
  let best = null;
  for (const v of vals) for (const p of [lo, (lo + hi) / 2, hi]) {
    const d = v - p;
    if (Math.abs(d) <= th && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, v };
  }
  return best;
}
// Offset that snaps a moving box's edges / centre to the nearest target within th px.
// → { dx, dy, gx: [x guide lines], gy: [y guide lines] }
export function snapMove(b, targets, th = 6) {
  const a = aabb(b);
  const sx = snapAxis(a.x0, a.x1, targets.xs, th), sy = snapAxis(a.y0, a.y1, targets.ys, th);
  return { dx: sx ? sx.d : 0, dy: sy ? sy.d : 0, gx: sx ? [sx.v] : [], gy: sy ? [sy.v] : [] };
}

/* ---------------------------------------------------------- image frames */

// Source rectangle for drawing src (sw×sh) to fill dst (dw×dh), zoomed and panned (ox/oy 0..1).
export function coverRect(sw, sh, dw, dh, zoom = 1, ox = 0.5, oy = 0.5) {
  const k = Math.max(dw / sw, dh / sh) * Math.max(1, zoom);
  const w = Math.min(sw, dw / k), h = Math.min(sh, dh / k);
  return { sx: (sw - w) * clamp(ox, 0, 1), sy: (sh - h) * clamp(oy, 0, 1), sw: w, sh: h };
}
// Change of ox/oy when the content is dragged by (dx, dy) destination pixels.
export function panDelta(sw, sh, dw, dh, zoom, dx, dy) {
  const r = coverRect(sw, sh, dw, dh, zoom);
  const k = dw / r.sw;
  const ex = sw - r.sw, ey = sh - r.sh;
  return { dox: ex > 0.5 ? -dx / k / ex : 0, doy: ey > 0.5 ? -dy / k / ey : 0 };
}

// Linear-gradient line like CSS: angle 180 = top → bottom, 90 = left → right.
export function gradientLine(angle, W, H) {
  const a = (angle * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
  const L = (Math.abs(W * dx) + Math.abs(H * dy)) / 2;
  return { x0: W / 2 - dx * L, y0: H / 2 - dy * L, x1: W / 2 + dx * L, y1: H / 2 + dy * L };
}

/* ---------------------------------------------------------------- layers */

const DEFAULTS = {
  image: { src: null, x: 0.5, y: 0.5, w: 0.6, h: 0.6, rot: 0, zoom: 1, ox: 0.5, oy: 0.5, radius: 0, border: 0, borderColor: "#ffffff", shadow: false, filter: "none", blur: 20 },
  text: { text: "Text", x: 0.5, y: 0.5, size: 0.08, color: "#ffffff", font: "sans", bold: true, italic: false, align: "center", outline: false, outlineColor: "#000000", bg: null, shadow: false, rot: 0, curve: 0, spacing: 0 },
  sticker: { x: 0.5, y: 0.5, size: 0.2, rot: 0 },
  shape: { shape: "rect", x1: 0.3, y1: 0.3, x2: 0.7, y2: 0.7, color: "#ffffff", width: 0.008, fill: false },
};
export const LAYER_TYPES = Object.keys(DEFAULTS);
export function withDefaults(L) {
  const o = { ...DEFAULTS[L.type], ...L };
  if (!o.id) o.id = newId();
  if (o.opacity == null) o.opacity = 1;
  if (!o.blend) o.blend = "normal";
  return o;
}
export function layerName(L) {
  if (L.name) return L.name;
  if (L.type === "text") { const t = String(L.text || "").split("\n")[0].trim(); return t ? (t.length > 24 ? t.slice(0, 23) + "…" : t) : "Text"; }
  if (L.type === "image") return L.src ? (L.src.name || "Photo") : "Empty photo frame";
  if (L.type === "sticker") return L.emoji ? "Emoji " + L.emoji : "Sticker: " + String(L.svg || "").replace(/^./, (c) => c.toUpperCase());
  if (L.type === "shape") return { rect: "Rectangle", ellipse: "Ellipse", line: "Line", arrow: "Arrow" }[L.shape] || "Shape";
  return "Layer";
}
export const canRotate = (L) => L.type !== "shape";
export const layerCenter = (L) => (L.type === "shape" ? [(L.x1 + L.x2) / 2, (L.y1 + L.y2) / 2] : [L.x, L.y]);

// Move L to snapshot s0 + (dx, dy) (normalized units). Kept loosely on canvas.
export function moveLayerBy(L, s0, dx, dy) {
  if (L.type === "shape") { L.x1 = s0.x1 + dx; L.x2 = s0.x2 + dx; L.y1 = s0.y1 + dy; L.y2 = s0.y2 + dy; }
  else { L.x = clamp(s0.x + dx, -0.5, 1.5); L.y = clamp(s0.y + dy, -0.5, 1.5); }
  return L;
}
// Scale L from snapshot s0 by factor k (about its centre).
export function scaleLayer(L, s0, k) {
  if (!(k > 0) || !isFinite(k)) return L;
  if (L.type === "image") {
    const kk = clamp(k, 0.02 / Math.min(s0.w, s0.h), 4 / Math.max(s0.w, s0.h));
    L.w = s0.w * kk; L.h = s0.h * kk;
  } else if (L.type === "shape") {
    const cx = (s0.x1 + s0.x2) / 2, cy = (s0.y1 + s0.y2) / 2;
    const span = Math.max(Math.abs(s0.x2 - s0.x1), Math.abs(s0.y2 - s0.y1), 1e-4);
    const kk = clamp(k, 0.01 / span, 3 / span);
    L.x1 = cx + (s0.x1 - cx) * kk; L.x2 = cx + (s0.x2 - cx) * kk; L.y1 = cy + (s0.y1 - cy) * kk; L.y2 = cy + (s0.y2 - cy) * kk;
  } else L.size = clamp((s0.size || 0.1) * k, 0.005, 2);
  return L;
}
// New array with the item at `from` moved to index `to`.
export function moveIndex(arr, from, to) {
  const a = arr.slice();
  if (from < 0 || from >= a.length) return a;
  const [x] = a.splice(from, 1);
  a.splice(clamp(to, 0, a.length), 0, x);
  return a;
}
export function duplicateLayer(L, offset = 0.03) {
  const c = clone(L);
  c.id = newId();
  delete c.locked;
  moveLayerBy(c, clone(c), offset, offset);
  return c;
}

/* ---------------------------------------------------------------- history */

// Undo stack of snapshots (strings). push() returns false for a duplicate of the current state.
export function makeHistory(limit = 80) {
  let stack = [], at = -1;
  return {
    push(s) {
      if (stack[at] === s) return false;
      stack = stack.slice(0, at + 1);
      stack.push(s);
      if (stack.length > limit) stack.shift();
      at = stack.length - 1;
      return true;
    },
    undo() { return at > 0 ? stack[--at] : null; },
    redo() { return at < stack.length - 1 ? stack[++at] : null; },
    reset(s) { stack = s == null ? [] : [s]; at = stack.length - 1; },
    current: () => stack[at],
    get canUndo() { return at > 0; },
    get canRedo() { return at < stack.length - 1; },
    get size() { return stack.length; },
  };
}

/* ---------------------------------------------------------------- designs */

export const defaultBg = () => ({ type: "solid", c1: "#ffffff", c2: "#e0e0e0", angle: 180 });
export const defaultFrame = () => ({ type: "none", color: "#ffffff", size: 0.04 });

export function blankDesign(w = 1080, h = 1080, { name = "Untitled design", bg } = {}) {
  return normalizeDesign({ name, w, h, bg: bg || defaultBg(), frame: defaultFrame(), layers: [] });
}

const isColor = (c) => typeof c === "string" && c.length < 60 && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|[a-z]+)$/i.test(c.trim());
function cleanLayer(L) {
  if (!L || typeof L !== "object" || !LAYER_TYPES.includes(L.type)) return null;
  const o = withDefaults(clone(L));
  o.id = str(o.id, newId());
  o.opacity = num(o.opacity, 1, 0, 1);
  if (!BLENDS.includes(o.blend)) o.blend = "normal";
  o.hidden = !!o.hidden || undefined; o.locked = !!o.locked || undefined;
  if (o.name != null) o.name = str(o.name, undefined);
  if (o.type === "image") {
    for (const k of ["x", "y"]) o[k] = num(o[k], 0.5, -0.5, 1.5);
    for (const k of ["w", "h"]) o[k] = num(o[k], 0.5, 0.005, 4);
    o.rot = normAngle(num(o.rot, 0)); o.zoom = num(o.zoom, 1, 1, 8); o.ox = num(o.ox, 0.5, 0, 1); o.oy = num(o.oy, 0.5, 0, 1);
    o.radius = num(o.radius, 0, 0, 0.5); o.border = num(o.border, 0, 0, 0.2); o.blur = num(o.blur, 20, 1, 100);
    if (!isColor(o.borderColor)) o.borderColor = "#ffffff";
    if (!FILTERS.some(([f]) => f === o.filter)) o.filter = "none";
    o.shadow = !!o.shadow;
    const s = o.src;
    o.src = s && typeof s === "object" && (s.kind === "item" || s.kind === "asset") && typeof s.id === "string" ? { kind: s.kind, id: s.id, name: str(s.name, undefined) } : null;
    if (o.slot != null) o.slot = num(o.slot, 0, 0, 99) | 0;
  } else if (o.type === "text") {
    o.text = typeof o.text === "string" ? o.text.slice(0, 5000) : "Text";
    o.x = num(o.x, 0.5, -0.5, 1.5); o.y = num(o.y, 0.5, -0.5, 1.5); o.size = num(o.size, 0.08, 0.005, 2);
    o.rot = normAngle(num(o.rot, 0)); o.curve = num(o.curve, 0, -100, 100); o.spacing = num(o.spacing, 0, -20, 200);
    for (const k of ["color", "outlineColor"]) if (!isColor(o[k])) o[k] = DEFAULTS.text[k];
    if (o.bg != null && !isColor(o.bg)) o.bg = null;
    if (o.shadowColor != null && !isColor(o.shadowColor)) delete o.shadowColor;
    if (!["left", "center", "right"].includes(o.align)) o.align = "center";
  } else if (o.type === "sticker") {
    o.x = num(o.x, 0.5, -0.5, 1.5); o.y = num(o.y, 0.5, -0.5, 1.5); o.size = num(o.size, 0.2, 0.005, 2); o.rot = normAngle(num(o.rot, 0));
    if (o.svg != null) o.svg = str(o.svg, "star");
    if (o.emoji != null) o.emoji = str(o.emoji, "⭐").slice(0, 16);
    if (!o.svg && !o.emoji) o.svg = "star";
    if (o.color != null && !isColor(o.color)) o.color = "#ff2d55";
    if (o.outlineColor != null && !isColor(o.outlineColor)) o.outlineColor = "#ffffff";
  } else if (o.type === "shape") {
    if (!["rect", "ellipse", "line", "arrow"].includes(o.shape)) o.shape = "rect";
    for (const k of ["x1", "y1", "x2", "y2"]) o[k] = num(o[k], 0.5, -1, 2);
    o.width = num(o.width, 0.008, 0.001, 0.2); o.fill = !!o.fill;
    if (!isColor(o.color)) o.color = "#ffffff";
  }
  return o;
}

// Validates anything that claims to be a design (saved, imported, from a template).
export function normalizeDesign(obj) {
  if (!obj || typeof obj !== "object") throw new Error("Not a design.");
  const side = (v) => (+v > 0 && isFinite(+v) ? Math.round(clamp(+v, MIN_SIDE, MAX_SIDE)) : 0);
  const w = side(obj.w), h = side(obj.h);
  if (!w || !h) throw new Error("This design has no valid size.");
  const b = obj.bg && typeof obj.bg === "object" ? obj.bg : {};
  const bg = { type: BG_TYPES.some(([t]) => t === b.type) ? b.type : "solid", c1: isColor(b.c1) ? b.c1 : "#ffffff", c2: isColor(b.c2) ? b.c2 : "#e0e0e0", angle: num(b.angle, 180, -360, 360) };
  const f = obj.frame && typeof obj.frame === "object" ? obj.frame : {};
  const frame = { type: FRAMES.some(([t]) => t === f.type) ? f.type : "none", color: isColor(f.color) ? f.color : "#ffffff", size: num(f.size, 0.04, 0.005, 0.2) };
  const layers = (Array.isArray(obj.layers) ? obj.layers : []).slice(0, 500).map(cleanLayer).filter(Boolean);
  const ids = new Set();
  for (const L of layers) { if (ids.has(L.id)) L.id = newId(); ids.add(L.id); }
  return { v: 1, id: str(obj.id, newId()), name: str(obj.name, "Untitled design").slice(0, 120) || "Untitled design", w, h, bg, frame, layers, template: str(obj.template, undefined), created: num(obj.created, Date.now()), updated: num(obj.updated, Date.now()) };
}

// Empty photo frames (image layers without a source), in stacking order.
export const emptySlots = (d) => d.layers.filter((L) => L.type === "image" && !L.src);
export const usedItemIds = (d) => [...new Set(d.layers.filter((L) => L.type === "image" && L.src && L.src.kind === "item").map((L) => L.src.id))];
export const usedAssetIds = (d) => [...new Set(d.layers.filter((L) => L.type === "image" && L.src && L.src.kind === "asset").map((L) => L.src.id))];

// Fill empty frames (ordered by slot, then stacking) with sources; returns the sources left over.
export function fillSlots(d, srcs) {
  const rest = srcs.slice();
  const slots = emptySlots(d).map((L, i) => [L, L.slot != null ? L.slot : 100 + i]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  for (const L of slots) { if (!rest.length) break; L.src = rest.shift(); L.zoom = 1; L.ox = 0.5; L.oy = 0.5; }
  return rest;
}

// Template → new design; `itemIds` (library ids) fill the photo frames by slot number.
export function instantiateTemplate(tpl, itemIds = []) {
  const layers = clone(tpl.layers).map((L) => {
    L.id = newId();
    if (L.type === "image") L.src = L.slot != null && itemIds[L.slot] ? { kind: "item", id: itemIds[L.slot] } : null;
    return L;
  });
  return normalizeDesign({ name: tpl.name, w: tpl.w, h: tpl.h, bg: clone(tpl.bg), frame: tpl.frame ? clone(tpl.frame) : defaultFrame(), layers, template: tpl.id });
}

// Change the canvas size. Positions stay relative; frames and shapes keep their
// aspect and their size relative to the shorter side (like text and stickers).
export function resizeDesign(d, w, h) {
  const out = clone(d);
  out.w = Math.round(clamp(w, MIN_SIDE, MAX_SIDE)); out.h = Math.round(clamp(h, MIN_SIDE, MAX_SIDE));
  const M0 = Math.min(d.w, d.h), M1 = Math.min(out.w, out.h);
  for (const L of out.layers) {
    if (L.type === "image") {
      if (L.w >= 0.99 && L.h >= 0.99) continue; // full-bleed stays full-bleed
      L.w = (L.w * d.w / M0) * M1 / out.w; L.h = (L.h * d.h / M0) * M1 / out.h;
    } else if (L.type === "shape") {
      const cx = (L.x1 + L.x2) / 2, cy = (L.y1 + L.y2) / 2;
      const fx = (d.w / M0) * M1 / out.w, fy = (d.h / M0) * M1 / out.h;
      L.x1 = cx + (L.x1 - cx) * fx; L.x2 = cx + (L.x2 - cx) * fx; L.y1 = cy + (L.y1 - cy) * fy; L.y2 = cy + (L.y2 - cy) * fy;
    }
  }
  return out;
}

// What goes into a .fpdesign.json file: no thumbnail, local files become empty frames.
export function designForFile(d) {
  const o = clone(d);
  delete o.thumb;
  for (const L of o.layers) if (L.type === "image" && L.src && L.src.kind === "asset") { L.name = L.name || L.src.name || "Photo from device"; L.src = null; }
  return { format: "freephotos-design", ...o };
}
// Round 8 (security audit): design files are untrusted. Oversize files are refused before
// parsing and "__proto__" / "constructor" keys are dropped while parsing.
export const MAX_DESIGN_BYTES = 4 * 1048576;
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
export function parseDesignFile(text) {
  if (typeof text === "string" && text.length > MAX_DESIGN_BYTES) throw new Error("This design file is too big.");
  let obj;
  try { obj = typeof text === "string" ? JSON.parse(text, (k, v) => (BAD_KEYS.has(k) ? undefined : v)) : text; } catch { throw new Error("This file isn't a FreePhotos design."); }
  if (!obj || obj.format !== "freephotos-design") throw new Error("This file isn't a FreePhotos design.");
  const d = normalizeDesign(obj);
  d.id = newId(); d.created = d.updated = Date.now();
  return d;
}

// Cells (centre + size, normalized) for n photos laid out in a simple grid.
export function gridRects(n, { margin = 0.06, gap = 0.03 } = {}) {
  if (n < 1) return [];
  const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  const cw = (1 - 2 * margin - gap * (cols - 1)) / cols, ch = (1 - 2 * margin - gap * (rows - 1)) / rows;
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    out.push({ x: margin + c * (cw + gap) + cw / 2, y: margin + r * (ch + gap) + ch / 2, w: cw, h: ch });
  }
  return out;
}

export const slug = (s) => String(s || "design").toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60) || "design";

/* -------------------------------------------------------------- templates */
// Original designs made for FreePhotos. Image layers with `slot` are photo
// frames filled with the chosen photos. Coordinates are centres (0..1);
// frame w/h are fractions of the canvas width/height; text and sticker sizes
// are fractions of the shorter side.

const T = (type, o) => ({ type, ...o });
const img = (slot, x, y, w, h, o = {}) => T("image", { slot, x, y, w, h, ...o });
const txt = (text, x, y, size, o = {}) => T("text", { text, x, y, size, ...o });
const stk = (svg, x, y, size, color, o = {}) => T("sticker", { svg, x, y, size, color, ...o });
const shp = (shape, x1, y1, x2, y2, color, o = {}) => T("shape", { shape, x1, y1, x2, y2, color, ...o });
const solid = (c1) => ({ type: "solid", c1, c2: c1, angle: 180 });
const lin = (c1, c2, angle = 180) => ({ type: "linear", c1, c2, angle });
const rad = (c1, c2) => ({ type: "radial", c1, c2, angle: 0 });

export const TEMPLATES = [
  { id: "sale", name: "Sale poster", w: 1080, h: 1080, bg: lin("#ff3d6e", "#ff9a3d", 135), layers: [
    img(0, 0.5, 0.67, 0.78, 0.46, { radius: 0.06, border: 0.014, rot: -3, shadow: true }),
    txt("SUMMER", 0.5, 0.11, 0.09, { font: "impact", spacing: 14 }),
    txt("SALE", 0.5, 0.27, 0.21, { font: "impact", shadow: true }),
    stk("burst", 0.83, 0.43, 0.27, "#ffe14d", { outline: false, rot: 12 }),
    txt("50%\nOFF", 0.83, 0.43, 0.055, { font: "impact", color: "#d6004c", rot: 12 }),
    txt("This weekend only", 0.5, 0.95, 0.042, { bold: false }),
  ] },
  { id: "birthday", name: "Birthday card", w: 1500, h: 2100, bg: rad("#fff6dc", "#ffc4d8"), layers: [
    txt("Happy", 0.5, 0.11, 0.15, { font: "script", color: "#e0457b", bold: false }),
    txt("BIRTHDAY", 0.5, 0.215, 0.12, { font: "impact", color: "#4b2bd6", spacing: 10 }),
    img(0, 0.5, 0.5, 0.72, 0.42, { radius: 0.5, border: 0.018, shadow: true }),
    stk("star", 0.14, 0.73, 0.14, "#ffcc00", { rot: -15 }),
    stk("heart", 0.86, 0.7, 0.13, "#ff2d55", { rot: 12 }),
    stk("sparkles", 0.85, 0.31, 0.14, "#ffb300", { outline: false }),
    stk("ribbon", 0.15, 0.32, 0.12, "#7c4dff", { rot: -10 }),
    txt("Wishing you a wonderful year", 0.5, 0.81, 0.05, { font: "serif", italic: true, bold: false, color: "#6b4a5a" }),
    txt("With love", 0.5, 0.9, 0.06, { font: "hand", color: "#e0457b" }),
  ] },
  { id: "quote", name: "Quote card", w: 1080, h: 1350, bg: solid("#1e1b2e"), layers: [
    txt("“", 0.5, 0.2, 0.5, { font: "serif", color: "#ffcc66", opacity: 0.9 }),
    txt("Small steps\nevery day\nadd up to\nbig things.", 0.5, 0.5, 0.085, { font: "serif", italic: true, bold: false }),
    shp("line", 0.4, 0.745, 0.6, 0.745, "#ffcc66", { width: 0.006 }),
    txt("YOUR NAME", 0.5, 0.8, 0.036, { color: "#ffcc66", spacing: 25 }),
  ] },
  { id: "event", name: "Event flyer", w: 2550, h: 3300, bg: lin("#0f2027", "#2c5364", 180), layers: [
    img(0, 0.5, 0.31, 0.86, 0.42, { radius: 0.03 }),
    stk("note", 0.87, 0.09, 0.13, "#7fe3ff", { outline: false, rot: 10 }),
    txt("LIVE MUSIC\nNIGHT", 0.5, 0.63, 0.13, { font: "impact", spacing: 4 }),
    txt("Friday · 8 PM", 0.5, 0.75, 0.058, { color: "#7fe3ff" }),
    txt("The Old Mill, Main Street", 0.5, 0.8, 0.042, { bold: false }),
    shp("rect", 0.3, 0.85, 0.7, 0.91, "#7fe3ff", { fill: true }),
    txt("FREE ENTRY", 0.5, 0.88, 0.05, { font: "impact", color: "#0f2027", spacing: 8 }),
  ] },
  { id: "caption", name: "Photo + caption post", w: 1080, h: 1350, bg: solid("#fafaf7"), layers: [
    img(0, 0.5, 0.41, 0.88, 0.7, { radius: 0.02 }),
    txt("A day to remember", 0.5, 0.855, 0.07, { font: "serif", color: "#222222" }),
    txt("Add a few words about this moment", 0.5, 0.925, 0.035, { color: "#777777", bold: false }),
  ] },
  { id: "travel", name: "Travel story", w: 1080, h: 1920, bg: solid("#000000"), layers: [
    img(0, 0.5, 0.5, 1, 1),
    shp("rect", -0.02, 0.68, 1.02, 1.02, "#000000", { fill: true, opacity: 0.4 }),
    img(1, 0.74, 0.27, 0.4, 0.2, { rot: 6, border: 0.02, shadow: true }),
    txt("DAY 3", 0.17, 0.06, 0.04, { spacing: 20, bg: "rgba(0,0,0,.45)" }),
    txt("WANDER", 0.5, 0.78, 0.18, { font: "impact", spacing: 14 }),
    txt("Lisbon, Portugal", 0.5, 0.865, 0.07, { font: "hand", color: "#ffd36b" }),
    stk("pin", 0.5, 0.93, 0.07, "#ff5a5f", { outline: false }),
  ] },
  { id: "thanks", name: "Thank-you card", w: 1800, h: 1200, bg: lin("#e8f5e9", "#c8e6c9", 90), layers: [
    img(0, 0.29, 0.5, 0.46, 0.8, { radius: 0.03, border: 0.015, rot: -2, shadow: true }),
    stk("flower", 0.92, 0.15, 0.17, "#f48fb1", { rot: 15 }),
    txt("Thank", 0.73, 0.36, 0.2, { font: "script", color: "#2e7d32", bold: false }),
    txt("you!", 0.76, 0.56, 0.2, { font: "script", color: "#2e7d32", bold: false }),
    txt("for everything", 0.74, 0.78, 0.065, { font: "serif", italic: true, bold: false, color: "#4e6e50" }),
  ] },
  { id: "youtube", name: "YouTube thumbnail", w: 1280, h: 720, bg: lin("#ffde00", "#ff6a00", 120), layers: [
    img(0, 0.73, 0.5, 0.56, 1),
    txt("HOW I\nDID IT", 0.29, 0.38, 0.2, { font: "impact", outline: true, outlineColor: "#000000", rot: -4 }),
    txt("in 30 days", 0.28, 0.78, 0.1, { font: "impact", color: "#000000", bg: "#ffffff", rot: -4 }),
    shp("arrow", 0.47, 0.66, 0.6, 0.48, "#ff1744", { width: 0.03 }),
  ] },
  { id: "announce", name: "Announcement", w: 1080, h: 1080, bg: rad("#d76d77", "#3a1c71"), layers: [
    stk("sparkles", 0.2, 0.2, 0.2, "#ffd86b", { outline: false }),
    stk("sparkle", 0.82, 0.75, 0.13, "#ffffff", { outline: false }),
    txt("BIG NEWS", 0.5, 0.42, 0.17, { font: "impact", spacing: 6, shadow: true }),
    txt("We're opening a new studio", 0.5, 0.56, 0.055, { color: "#ffe7f0", bold: false }),
    txt("Coming soon", 0.5, 0.68, 0.045, { bg: "rgba(255,255,255,.22)" }),
  ] },
  { id: "polaroid", name: "Minimal polaroid", w: 1080, h: 1350, bg: solid("#e9e4dc"), layers: [
    shp("rect", 0.09, 0.08, 0.91, 0.88, "#ffffff", { fill: true }),
    img(0, 0.5, 0.405, 0.74, 0.59),
    txt("our little moments", 0.5, 0.8, 0.06, { font: "hand", color: "#333333", bold: false }),
  ] },
  { id: "recipe", name: "Recipe card", w: 1800, h: 1200, bg: solid("#fff8ef"), layers: [
    img(0, 0.26, 0.5, 0.44, 0.86, { radius: 0.03 }),
    txt("Apple Pie", 0.72, 0.14, 0.1, { font: "serif", color: "#8b3a1a" }),
    shp("line", 0.52, 0.23, 0.93, 0.23, "#e0a56a", { width: 0.004 }),
    txt("INGREDIENTS", 0.72, 0.3, 0.035, { color: "#c0662b", spacing: 15 }),
    txt("• 6 apples\n• 1 cup sugar\n• 2 pie crusts\n• 1 tsp cinnamon", 0.72, 0.5, 0.045, { color: "#4a3426", bold: false, align: "left" }),
    txt("Bake 45 min at 190 °C", 0.72, 0.8, 0.05, { font: "hand", color: "#8b3a1a" }),
    stk("heart", 0.93, 0.9, 0.07, "#e0574f", { outline: false }),
  ] },
  { id: "moodboard", name: "Moodboard", w: 1080, h: 1350, bg: solid("#f3efe9"), layers: [
    img(0, 0.3, 0.25, 0.5, 0.36, { rot: -3, border: 0.016, shadow: true }),
    img(1, 0.74, 0.21, 0.4, 0.3, { rot: 4, border: 0.016, shadow: true }),
    img(2, 0.7, 0.56, 0.48, 0.34, { rot: -2, border: 0.016, shadow: true }),
    img(3, 0.29, 0.66, 0.44, 0.32, { rot: 3, border: 0.016, shadow: true }),
    txt("autumn palette", 0.5, 0.86, 0.05, { font: "hand", color: "#6d5d4b", bold: false }),
    shp("ellipse", 0.33, 0.9, 0.39, 0.948, "#c2703d", { fill: true }),
    shp("ellipse", 0.42, 0.9, 0.48, 0.948, "#8a9a5b", { fill: true }),
    shp("ellipse", 0.52, 0.9, 0.58, 0.948, "#d9b26f", { fill: true }),
    shp("ellipse", 0.61, 0.9, 0.67, 0.948, "#5b4636", { fill: true }),
    stk("sparkle", 0.9, 0.9, 0.08, "#c9a227", { outline: false }),
  ] },
];
