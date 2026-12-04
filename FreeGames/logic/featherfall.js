// Featherfall (lander) — pure logic: terrain with landing pads, physics step, landing check, scoring.
// No DOM. World units: x right, y down, angle in radians (0 = upright, + = nose tipped right).
import { mulberry32 } from "../lib/rng.js";

// Per difficulty (Gentle, Normal, Hard).
export const DIFFS = [
  { grav: 15, thrust: 40, rot: 2.0, fuel: 1500, burn: 100, vy: 42, vx: 26, tilt: 0.32, padScale: 1.25 },
  { grav: 19, thrust: 46, rot: 2.2, fuel: 1100, burn: 100, vy: 32, vx: 20, tilt: 0.24, padScale: 1 },
  { grav: 23, thrust: 52, rot: 2.4, fuel: 850, burn: 100, vy: 25, vx: 15, tilt: 0.18, padScale: 0.85 },
];
export const MAX_TILT = 1.45;
export const HALF = 12; // half-width of the lander's feet
export const FEET = 12; // distance from the centre down to the feet

// Difficulty + moon → effective config (gravity rises 12% per moon, fuel shrinks a little).
export function config(diff, level = 1) {
  const d = DIFFS[Math.max(0, Math.min(2, diff | 0))];
  const k = Math.max(0, level - 1);
  return { ...d, grav: Math.min(d.thrust * 0.8, d.grav * (1 + 0.12 * k)), fuel: Math.round(d.fuel * Math.max(0.6, 1 - 0.04 * k)) };
}

const PAD_W = { 2: 110, 3: 78, 5: 52 };

// → { width, height, pts: [[x, y], ...] (x ascending, covers 0..width), pads: [{ x0, x1, y, mult }] }
export function terrain(seed, level, width, height = 600, diff = 1) {
  const rng = mulberry32((seed ^ Math.imul(level, 0x9e3779b1)) >>> 0);
  const scale = DIFFS[Math.max(0, Math.min(2, diff | 0))].padScale * Math.max(0.6, width / 1000) ** 0.5;
  const n = 2 + Math.floor(rng() * 3); // 2..4 pads
  const mults = [2];
  for (let i = 1; i < n; i++) mults.push(rng() < 0.5 ? 3 : 5);
  if (n >= 3 && !mults.includes(5)) mults[n - 1] = 5;
  // shuffle the pad order across the moon
  for (let i = mults.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [mults[i], mults[j]] = [mults[j], mults[i]]; }
  const lo = height * 0.5, hi = height * 0.93;
  const slot = width / n, pads = [];
  for (let i = 0; i < n; i++) {
    const w = Math.round(PAD_W[mults[i]] * scale);
    const margin = 24;
    const x0 = Math.round(i * slot + margin + rng() * Math.max(1, slot - w - margin * 2));
    const y = Math.round(lo + 20 + rng() * (hi - lo - 40));
    pads.push({ x0, x1: x0 + w, y, mult: mults[i] });
  }
  const pts = [];
  let x = 0, y = lo + rng() * (hi - lo);
  pts.push([0, Math.round(y)]);
  for (const p of pads) {
    // jagged rocks up to the pad
    while (x + 40 < p.x0 - 10) {
      x += 22 + rng() * 34;
      if (x > p.x0 - 10) break;
      y = Math.min(hi, Math.max(lo - (level > 2 ? 60 : 20), y + (rng() - 0.5) * 120 * (0.7 + Math.min(level, 6) * 0.08)));
      pts.push([Math.round(x), Math.round(y)]);
    }
    pts.push([p.x0, p.y], [p.x1, p.y]);
    x = p.x1; y = p.y;
  }
  while (x + 30 < width) {
    x += 22 + rng() * 34;
    y = Math.min(hi, Math.max(lo - 20, y + (rng() - 0.5) * 120));
    pts.push([Math.round(Math.min(x, width)), Math.round(y)]);
  }
  if (pts[pts.length - 1][0] < width) pts.push([width, Math.round(y)]);
  return { width, height, pts, pads };
}

export function groundAt(terr, x) {
  const p = terr.pts;
  if (x <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0]) { const [x0, y0] = p[i - 1], [x1, y1] = p[i]; return x1 === x0 ? Math.min(y0, y1) : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  }
  return p[p.length - 1][1];
}
// Highest ground point (smallest y) under the lander's feet.
export function groundUnder(terr, x, half = HALF) {
  let y = Math.min(groundAt(terr, x - half), groundAt(terr, x + half), groundAt(terr, x));
  for (const [px, py] of terr.pts) if (px > x - half && px < x + half) y = Math.min(y, py);
  return y;
}

export function newLander(terr, rng = Math.random) {
  return { x: terr.width * (0.12 + rng() * 0.2), y: 50, vx: 18 + rng() * 14, vy: 0, angle: 0, fuel: 0, thrusting: false };
}

// Advance the lander. inp: { left, right, thrust, level }. Mutates and returns s.
export function step(s, inp, dt, cfg) {
  if (inp.left) s.angle -= cfg.rot * dt;
  if (inp.right) s.angle += cfg.rot * dt;
  if (inp.level && !inp.left && !inp.right) {
    const d = cfg.rot * 1.2 * dt;
    s.angle = Math.abs(s.angle) <= d ? 0 : s.angle - Math.sign(s.angle) * d;
  }
  s.angle = Math.max(-MAX_TILT, Math.min(MAX_TILT, s.angle));
  s.thrusting = !!inp.thrust && s.fuel > 0;
  let ax = 0, ay = cfg.grav;
  if (s.thrusting) {
    ax += Math.sin(s.angle) * cfg.thrust;
    ay -= Math.cos(s.angle) * cfg.thrust;
    s.fuel = Math.max(0, s.fuel - cfg.burn * dt);
  }
  s.vx += ax * dt; s.vy += ay * dt;
  s.x += s.vx * dt; s.y += s.vy * dt;
  if (s.y < -150) { s.y = -150; s.vy = Math.max(0, s.vy); }
  return s;
}

// Has the lander touched the ground (or a side wall)?
export function touching(s, terr) {
  if (s.x < HALF || s.x > terr.width - HALF) return true;
  return s.y + FEET >= groundUnder(terr, s.x);
}
export function padUnder(terr, x, half = HALF) { return terr.pads.find((p) => x - half >= p.x0 - 2 && x + half <= p.x1 + 2) || null; }

// What happens on contact: "safe" | "fast" (falling too fast) | "drift" (sliding sideways) | "tilt" | "rock" (not on a pad).
export function classify(s, terr, cfg) {
  const pad = padUnder(terr, s.x);
  if (!pad || s.x < HALF || s.x > terr.width - HALF) return { result: "rock", pad: null };
  if (Math.abs(s.vy) > cfg.vy) return { result: "fast", pad };
  if (Math.abs(s.vx) > cfg.vx) return { result: "drift", pad };
  if (Math.abs(s.angle) > cfg.tilt) return { result: "tilt", pad };
  return { result: "safe", pad };
}
// Gauge readings for the HUD: each { value, limit, ok }.
export function gauges(s, cfg) {
  return { vy: { value: s.vy, limit: cfg.vy, ok: Math.abs(s.vy) <= cfg.vy }, vx: { value: s.vx, limit: cfg.vx, ok: Math.abs(s.vx) <= cfg.vx }, tilt: { value: s.angle, limit: cfg.tilt, ok: Math.abs(s.angle) <= cfg.tilt } };
}
export const BASE = 100;
export const landScore = (mult, fuel, level = 1) => mult * BASE * Math.max(1, level) + Math.round(Math.max(0, fuel) / 10);
export const CRASH_TEXT = { fast: "too fast", drift: "sliding sideways", tilt: "tipped over", rock: "missed the pad" };
