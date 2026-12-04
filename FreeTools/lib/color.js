// Colour conversions (sRGB, HSL, HSV, OKLCH) and WCAG contrast.
export const clamp01 = (x) => Math.min(1, Math.max(0, x));

export function parseColor(s) {
  s = String(s).trim().toLowerCase();
  let m;
  if ((m = /^#?([0-9a-f]{3,8})$/.exec(s))) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  const nums = (str) => str.split(/[\s,/]+/).filter(Boolean);
  if ((m = /^rgba?\((.+)\)$/.exec(s))) {
    const p = nums(m[1]);
    const v = (x) => (x.endsWith("%") ? (parseFloat(x) * 255) / 100 : parseFloat(x));
    return { r: Math.round(v(p[0])), g: Math.round(v(p[1])), b: Math.round(v(p[2])), a: p[3] != null ? alpha(p[3]) : 1 };
  }
  if ((m = /^hsla?\((.+)\)$/.exec(s))) {
    const p = nums(m[1]);
    return { ...hslToRgb(parseFloat(p[0]), parseFloat(p[1]), parseFloat(p[2])), a: p[3] != null ? alpha(p[3]) : 1 };
  }
  if ((m = /^oklch\((.+)\)$/.exec(s))) {
    const p = nums(m[1]);
    const L = p[0].endsWith("%") ? parseFloat(p[0]) / 100 : parseFloat(p[0]);
    return { ...oklchToRgb(L, parseFloat(p[1]), parseFloat(p[2])), a: p[3] != null ? alpha(p[3]) : 1 };
  }
  return NAMED[s] ? parseColor(NAMED[s]) : null;
}
const alpha = (x) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x));
const NAMED = { black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", orange: "#ffa500", purple: "#800080",
  gray: "#808080", grey: "#808080", pink: "#ffc0cb", cyan: "#00ffff", magenta: "#ff00ff", teal: "#008080", navy: "#000080", maroon: "#800000", lime: "#00ff00",
  olive: "#808000", silver: "#c0c0c0", brown: "#a52a2a", gold: "#ffd700", indigo: "#4b0082", violet: "#ee82ee", coral: "#ff7f50", salmon: "#fa8072", tomato: "#ff6347",
  rebeccapurple: "#663399", transparent: "#00000000" };

export const toHex = ({ r, g, b, a = 1 }) => "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("") + (a < 1 ? Math.round(a * 255).toString(16).padStart(2, "0") : "");

export function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}
export function hslToRgb(h, s, l) {
  s /= 100; l /= 100; h = ((h % 360) + 360) % 360;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) };
}
export function rgbToHsv({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = rgbToHsl({ r: r * 255, g: g * 255, b: b * 255 }).h;
  return { h, s: max ? (d / max) * 100 : 0, v: max * 100 };
}

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const unlin = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
export function rgbToOklch({ r, g, b }) {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.sqrt(a * a + bb * bb);
  let H = (Math.atan2(bb, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { l: L, c: C, h: C < 1e-4 ? 0 : H };
}
export function oklchToRgb(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const R = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const G = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const B = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return { r: Math.round(clamp01(unlin(R) / 255) * 255), g: Math.round(clamp01(unlin(G) / 255) * 255), b: Math.round(clamp01(unlin(B) / 255) * 255) };
}

export function luminance({ r, g, b }) { return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
export function contrast(c1, c2) {
  const a = luminance(c1), b = luminance(c2);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
export function wcag(ratio) {
  return { aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7, aaaLarge: ratio >= 4.5, ui: ratio >= 3 };
}
export function formats(c) {
  const hsl = rgbToHsl(c), ok = rgbToOklch(c), hsv = rgbToHsv(c), r1 = (x, d = 1) => +x.toFixed(d);
  return {
    hex: toHex(c),
    rgb: `rgb(${c.r} ${c.g} ${c.b}${c.a < 1 ? " / " + r1(c.a, 2) : ""})`,
    hsl: `hsl(${r1(hsl.h)} ${r1(hsl.s)}% ${r1(hsl.l)}%${c.a < 1 ? " / " + r1(c.a, 2) : ""})`,
    hsv: `hsv(${r1(hsv.h)}, ${r1(hsv.s)}%, ${r1(hsv.v)}%)`,
    oklch: `oklch(${r1(ok.l * 100, 2)}% ${r1(ok.c, 4)} ${r1(ok.h, 2)}${c.a < 1 ? " / " + r1(c.a, 2) : ""})`,
  };
}
// Tints and shades along OKLCH lightness.
export function palette(c, steps = 9) {
  const ok = rgbToOklch(c);
  return Array.from({ length: steps }, (_, i) => toHex(oklchToRgb(0.97 - (i * 0.85) / (steps - 1), ok.c * (1 - Math.abs(i - (steps - 1) / 2) / steps), ok.h)));
}
