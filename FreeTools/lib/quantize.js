// Colour quantisation for FreeTools: median-cut palettes from RGBA pixels and
// mapping pixels to a palette (optionally with Floyd–Steinberg dithering).
//
//   const pal = medianCut(imageData.data, 8)        // [{ r, g, b, count, share }]
//   const idx = mapToPalette(rgba, w, h, pal, { dither: true, transparent: 255 })

// Pixels with alpha < 128 are ignored (transparent). `step` samples every Nth pixel.
export function medianCut(rgba, k = 8, { step = 1 } = {}) {
  const px = [];
  for (let i = 0; i < rgba.length; i += 4 * step) if (rgba[i + 3] >= 128) px.push((rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2]);
  if (!px.length) return [];
  const boxes = [px];
  const range = (box) => {
    let rn = 255, rx = 0, gn = 255, gx = 0, bn = 255, bx = 0;
    for (const c of box) {
      const r = c >> 16, g = (c >> 8) & 255, b = c & 255;
      if (r < rn) rn = r; if (r > rx) rx = r; if (g < gn) gn = g; if (g > gx) gx = g; if (b < bn) bn = b; if (b > bx) bx = b;
    }
    const dr = rx - rn, dg = gx - gn, db = bx - bn;
    return dr >= dg && dr >= db ? [16, dr, rn] : dg >= db ? [8, dg, gn] : [0, db, bn];
  };
  while (boxes.length < k) {
    // Split the box with the largest (range × population) score.
    let best = -1, bestScore = 0, bestCh = 0, bestCut = 0;
    boxes.forEach((b, i) => { if (b.length < 2) return; const [ch, r, rn] = range(b); const s = r * Math.sqrt(b.length); if (r > 0 && s > bestScore) { bestScore = s; best = i; bestCh = ch; bestCut = rn + r / 2; } });
    if (best < 0) break;
    const box = boxes[best];
    box.sort((a, b) => ((a >> bestCh) & 255) - ((b >> bestCh) & 255));
    // Cut at the middle of the colour range (keeps small but distinct colours apart).
    let mid = box.findIndex((c) => ((c >> bestCh) & 255) > bestCut);
    if (mid <= 0) mid = box.length >> 1;
    boxes.splice(best, 1, box.slice(0, mid), box.slice(mid));
  }
  const total = px.length;
  return boxes.filter((b) => b.length).map((b) => {
    let r = 0, g = 0, bl = 0;
    for (const c of b) { r += c >> 16; g += (c >> 8) & 255; bl += c & 255; }
    return { r: Math.round(r / b.length), g: Math.round(g / b.length), b: Math.round(bl / b.length), count: b.length, share: b.length / total };
  }).sort((a, b) => b.count - a.count);
}

export function nearest(pal, r, g, b) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < pal.length; i++) {
    const p = pal[i], dr = p.r - r, dg = p.g - g, db = p.b - b;
    const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
    if (d < bd) { bd = d; best = i; if (!d) break; }
  }
  return best;
}

// Map RGBA pixels to palette indexes. Transparent pixels (alpha < 128) get `transparent` (if given).
export function mapToPalette(rgba, w, h, pal, { dither = false, transparent = -1 } = {}) {
  const out = new Uint8Array(w * h);
  const cache = new Map();
  const look = (r, g, b) => { const key = (r << 16) | (g << 8) | b; let v = cache.get(key); if (v === undefined) { v = nearest(pal, r, g, b); cache.set(key, v); } return v; };
  if (!dither) {
    for (let i = 0, p = 0; p < out.length; i += 4, p++) out[p] = transparent >= 0 && rgba[i + 3] < 128 ? transparent : look(rgba[i], rgba[i + 1], rgba[i + 2]);
    return out;
  }
  const err = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, i = p * 4;
    if (transparent >= 0 && rgba[i + 3] < 128) { out[p] = transparent; continue; }
    const r = clamp(rgba[i] + err[p * 3]), g = clamp(rgba[i + 1] + err[p * 3 + 1]), b = clamp(rgba[i + 2] + err[p * 3 + 2]);
    const k = look(r, g, b), c = pal[k];
    out[p] = k;
    const er = r - c.r, eg = g - c.g, eb = b - c.b;
    const spread = (dx, dy, f) => { const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= w || yy >= h) return; const q = (yy * w + xx) * 3; err[q] += er * f; err[q + 1] += eg * f; err[q + 2] += eb * f; };
    spread(1, 0, 7 / 16); spread(-1, 1, 3 / 16); spread(0, 1, 5 / 16); spread(1, 1, 1 / 16);
  }
  return out;
}
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
export const hex = ({ r, g, b }) => "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
