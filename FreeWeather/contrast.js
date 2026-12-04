// Readable text over the animated sky. Pure functions (unit-tested): WCAG 2
// relative luminance and contrast, and for each sky the text colour ("ink")
// plus the lightest scrim that keeps every part of the scene behind the text
// at AA contrast (4.5:1 for normal text). Light day skies (snow, fog, cloud,
// a bright blue sky) get dark text; dark skies get white text; a translucent
// scrim covers whatever the gradient and the drawn clouds / sun glow /
// moon glow / fog banks still leave short. Rain streaks and snowflakes ARE
// counted (round 7: a streak or flake passing behind white text at night
// dropped it to 1.1–3.2:1); scene.js draws them with the colours below.
// Stars (tiny) and the brief lightning flash aren't counted.

export const hex = (s) => { const x = s.replace("#", ""); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
// Browsers blend in sRGB: c·(1−α) + top·α.
export const over = (base, top, a) => base.map((v, i) => v * (1 - a) + top[i] * a);

// Must match style.css (.sky-* --sky1 / --sky2).
export const SKIES = {
  "clear.day": ["#2e8fe6", "#8ccaf7"], "partly.day": ["#3d86c9", "#9cc4e4"], "cloudy.day": ["#6b7f93", "#a9b8c6"],
  "rain.day": ["#485a6d", "#7f94a8"], "storm.day": ["#2e3746", "#5a6678"], "snow.day": ["#8aa0b8", "#d5e0ea"], "fog.day": ["#8b98a5", "#c9d1d8"],
  "clear.night": ["#0b1530", "#24396a"], "partly.night": ["#0b1530", "#24396a"], "cloudy.night": ["#1c2430", "#39475a"], "fog.night": ["#1c2430", "#39475a"],
  "rain.night": ["#121822", "#2c3746"], "storm.night": ["#121822", "#2c3746"], "snow.night": ["#2a3446", "#56657c"],
};
// Weather kind (wx.js codeKind) → sky group (scene.js skyClass).
export const skyGroup = (kind) => (kind === "clear" || kind === "mostly" ? "clear" : kind === "partly" ? "partly" : kind === "fog" ? "fog" : kind === "thunder" ? "storm" : kind === "snow" ? "snow" : kind === "cloudy" ? "cloudy" : "rain");
// Mirrors scene.js cfg(): how many clouds and how dark they're drawn.
const CLOUDS = { clear: 0, mostly: 2, partly: 4, cloudy: 8, fog: 3, drizzle: 6, rain: 7, showers: 5, heavyrain: 9, snow: 6, sleet: 7, thunder: 9 };
const DARK = (k) => (["heavyrain", "thunder"].includes(k) ? 0.55 : ["rain", "sleet", "showers"].includes(k) ? 0.35 : k === "cloudy" ? 0.18 : 0);

// Every colour the text can sit on, for a weather kind by day or night.
// `scene: false` = only the CSS gradient (no canvas: compact view).
export function backdrops(kind, isDay, { scene = true, particles = scene } = {}) {
  const sky = SKIES[skyGroup(kind) + (isDay ? ".day" : ".night")] || SKIES["cloudy.day"];
  const base = sky.map(hex);
  const out = [...base, over(base[0], base[1], 0.5)];
  if (!scene) return out;
  const n = CLOUDS[kind] ?? 4;
  if (n) {
    const shade = Math.round(255 - (DARK(kind) + (isDay ? 0 : 0.35)) * 150);
    const cl = [shade, shade, Math.min(255, shade + 8)], a = 0.95 * (isDay ? 1 : 0.55);
    for (const b of base) out.push(over(b, cl, a));
  }
  const sunny = ["clear", "mostly", "partly"].includes(kind);
  if (isDay && sunny) for (const b of base) out.push(over(b, [255, 220, 120], 0.45));
  if (!isDay && sunny) for (const b of base) out.push(over(b, [220, 230, 255], 0.25));
  if (kind === "fog") for (const b of base) out.push(over(b, [235, 238, 242], isDay ? 0.35 : 0.18));
  if (particles) { const parts = particleColors(kind, isDay), n0 = out.length; for (let i = 0; i < n0; i++) for (const [rgb, a] of parts) out.push(over(out[i], rgb, a)); }
  return out;
}

// Moving particles, [rgb, alpha] (scene.js uses these, so they stay in sync).
export const PARTICLES = {
  rain: { day: [[225, 235, 250], 0.6], night: [[170, 190, 220], 0.45] },
  snow: { day: [[255, 255, 255], 0.9], night: [[235, 240, 250], 0.6] },
};
const RAINY = new Set(["drizzle", "rain", "showers", "heavyrain", "sleet", "thunder"]), SNOWY = new Set(["snow", "sleet"]);
export function particleColors(kind, isDay) {
  const out = [];
  if (RAINY.has(kind)) out.push(PARTICLES.rain[isDay ? "day" : "night"]);
  if (SNOWY.has(kind)) out.push(PARTICLES.snow[isDay ? "day" : "night"]);
  return out;
}

export const INK = { light: [255, 255, 255], dark: [14, 26, 38] };
const worst = (cols, ink) => Math.min(...cols.map((c) => contrast(c, ink)));
// Smallest scrim alpha (black under light ink, white under dark ink) that
// brings every backdrop to `target`. null if even a full scrim can't.
export function scrimFor(cols, ink, target = 4.5) {
  const inkC = INK[ink], top = ink === "light" ? [0, 0, 0] : [255, 255, 255];
  const ok = (a) => worst(cols.map((c) => over(c, top, a)), inkC) >= target;
  if (ok(0)) return 0;
  if (!ok(1)) return null;
  let lo = 0, hi = 1;
  for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  return Math.ceil(hi * 100) / 100;
}
// → { ink: "light"|"dark", scrim: 0..1, ratio } with the lighter-touch option
// (a smaller scrim); ties keep white text. `ink` forces one colour.
export function heroInk(kind, isDay, { scene = true, ink = null, target = 4.5 } = {}) {
  const cols = backdrops(kind, isDay, { scene });
  const opts = (ink ? [ink] : ["light", "dark"]).map((k) => ({ ink: k, scrim: scrimFor(cols, k, target) })).filter((o) => o.scrim != null);
  // Dark skies (night, storms) keep white text unless dark text needs a much
  // lighter scrim: a pale wash over a storm sky reads as "wrong".
  const sky = SKIES[skyGroup(kind) + (isDay ? ".day" : ".night")] || SKIES["cloudy.day"];
  const darkSky = luminance(over(hex(sky[0]), hex(sky[1]), 0.5)) < 0.12;
  const bias = (o) => o.scrim + (darkSky && o.ink === "dark" ? 0.2 : 0);
  const best = opts.sort((a, b) => bias(a) - bias(b))[0] || { ink: "light", scrim: 0.6 };
  const top = best.ink === "light" ? [0, 0, 0] : [255, 255, 255];
  return { ...best, ratio: Math.round(worst(cols.map((c) => over(c, top, best.scrim)), INK[best.ink]) * 100) / 100 };
}
// CSS for the scrim layer.
export const scrimCSS = (r) => (r.scrim > 0 ? `rgba(${r.ink === "light" ? "0,0,0" : "255,255,255"},${r.scrim})` : "transparent");
