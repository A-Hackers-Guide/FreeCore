// Social sizes and smart crop (pure, no DOM). The crop window for each size is
// placed where the picture is most "interesting": a saliency-lite map made of
// edge density + colourfulness + skin-ish tones, with a gentle centre prior,
// searched with a summed-area table.

export const SOCIAL_SIZES = [
  { id: "square", name: "Square post", w: 1080, h: 1080, hint: "Instagram, Facebook, Mastodon" },
  { id: "portrait", name: "Portrait post", w: 1080, h: 1350, hint: "Instagram 4:5" },
  { id: "story", name: "Story / Reel", w: 1080, h: 1920, hint: "9:16 stories, reels, shorts, status" },
  { id: "landscape", name: "Landscape post", w: 1200, h: 630, hint: "Link previews, Facebook, LinkedIn" },
  { id: "banner", name: "Header banner", w: 1500, h: 500, hint: "3:1 profile headers" },
  { id: "thumb", name: "Video thumbnail", w: 1280, h: 720, hint: "16:9" },
  { id: "pin", name: "Tall pin", w: 1000, h: 1500, hint: "2:3" },
  { id: "wallpaper", name: "Phone wallpaper", w: 1170, h: 2532, hint: "Lock screen" },
];

const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);

// Saliency 0..1 per pixel of a small RGBA image.
export function saliencyMap(img) {
  const { width: w, height: h, data: d } = img;
  const n = w * h, grey = new Float32Array(n), s = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) grey[j] = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
  let max = 1e-6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = y * w + x, i = j * 4;
    const gx = grey[y * w + Math.min(w - 1, x + 1)] - grey[y * w + Math.max(0, x - 1)];
    const gy = grey[Math.min(h - 1, y + 1) * w + x] - grey[Math.max(0, y - 1) * w + x];
    const edge = Math.sqrt(gx * gx + gy * gy);
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const rg = r - g, yb = 0.5 * (r + g) - b;
    const colour = Math.sqrt(rg * rg + yb * yb);
    const skin = r > 0.35 && r > g && g > b && r - b > 0.1 && r - b < 0.55 ? 0.25 : 0;
    const v = edge * 1.6 + colour * 0.6 + skin;
    s[j] = v; if (v > max) max = v;
  }
  for (let j = 0; j < n; j++) s[j] /= max;
  return { data: s, width: w, height: h };
}

export function integral(map) {
  const { width: w, height: h, data } = map, I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += data[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  return I;
}
const boxSum = (I, W, x, y, w, h) => I[(y + h) * (W + 1) + x + w] - I[y * (W + 1) + x + w] - I[(y + h) * (W + 1) + x] + I[y * (W + 1) + x];

// Best crop of aspect `ar` (w/h) in a saliency map, as fractions { x, y, w, h } of the image.
// The window is as big as the aspect allows (zoom 1) or smaller (zoom > 1).
export function bestCrop(map, ar, { zoom = 1, centre = 0.25 } = {}) {
  const { width: W, height: H } = map;
  let cw, ch;
  if (W / H > ar) { ch = H; cw = Math.round(H * ar); } else { cw = W; ch = Math.round(W / ar); }
  cw = Math.max(1, Math.round(cw / zoom)); ch = Math.max(1, Math.round(ch / zoom));
  const I = integral(map), total = boxSum(I, W, 0, 0, W, H) || 1;
  let best = { x: 0, y: 0, s: -Infinity };
  const step = Math.max(1, Math.round(Math.max(W - cw, H - ch) / 60));
  for (let y = 0; y <= H - ch; y += step) for (let x = 0; x <= W - cw; x += step) {
    const s = boxSum(I, W, x, y, cw, ch) / total;
    const dx = (x + cw / 2) / W - 0.5, dy = (y + ch / 2) / H - 0.5;
    const score = s - centre * (dx * dx + dy * dy);
    if (score > best.s) best = { x, y, s: score };
  }
  return { x: best.x / W, y: best.y / H, w: cw / W, h: ch / H };
}
// Fraction of the image a centred crop of aspect `ar` keeps (for "too much is cut" warnings).
export function keptFraction(imgAr, ar) { return imgAr > ar ? ar / imgAr : imgAr / ar; }
// Text colour (black/white) with the best contrast on an average background colour.
export function inkFor(r, g, b) {
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? "#111111" : "#ffffff";
}
export const clampCropRect = (c) => ({ x: clampN(c.x, 0, 1 - c.w), y: clampN(c.y, 0, 1 - c.h), w: clampN(c.w, 0.01, 1), h: clampN(c.h, 0.01, 1) });
