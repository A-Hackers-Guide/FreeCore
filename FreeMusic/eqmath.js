// Parametric EQ maths, pure JS (no DOM), tested in Node:
//   parseAutoEQ(text)   AutoEQ / Equalizer APO "ParametricEQ.txt" and
//                       "GraphicEQ:" headphone correction files -> filters
//   toAutoEQText()      the same format back out (export / share)
//   biquadCoeffs()      RBJ Audio EQ Cookbook coefficients (same filters as
//                       Web Audio's BiquadFilterNode)
//   responseDb()        the whole curve, for the graph and the clipping guard
//   profileFor()        which saved profile belongs to an output device

export const FILTER_TYPES = {
  peaking: "Peak", lowshelf: "Low shelf", highshelf: "High shelf", lowpass: "Low pass", highpass: "High pass", notch: "Notch",
};
const APO_TYPES = { PK: "peaking", PEQ: "peaking", MODAL: "peaking", LS: "lowshelf", LSC: "lowshelf", LSQ: "lowshelf", HS: "highshelf", HSC: "highshelf", HSQ: "highshelf",
  LP: "lowpass", LPQ: "lowpass", HP: "highpass", HPQ: "highpass", NO: "notch" };
const APO_OUT = { peaking: "PK", lowshelf: "LSC", highshelf: "HSC", lowpass: "LPQ", highpass: "HPQ", notch: "NO" };
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (s) => { const v = parseFloat(String(s).replace(",", ".")); return isFinite(v) ? v : NaN; };

export function cleanFilter(f) {
  const type = FILTER_TYPES[f.type] ? f.type : "peaking";
  return {
    type,
    f: clampN(isFinite(+f.f) ? +f.f : 1000, 10, 22000),
    gain: clampN(isFinite(+f.gain) ? +f.gain : 0, -30, 30),
    q: clampN(isFinite(+f.q) && +f.q > 0 ? +f.q : 0.71, 0.05, 30),
    on: f.on !== false,
  };
}

// Log-spaced frequencies from lo to hi (inclusive).
export function logFreqs(n = 128, lo = 20, hi = 20000) {
  const out = new Array(n), r = Math.log(hi / lo);
  for (let i = 0; i < n; i++) out[i] = lo * Math.exp((r * i) / (n - 1));
  return out;
}

// Linear interpolation on a log-frequency axis over sorted [f, dB] points.
export function curveAt(points, f) {
  if (!points.length) return 0;
  if (f <= points[0][0]) return points[0][1];
  const last = points[points.length - 1];
  if (f >= last[0]) return last[1];
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (points[m][0] <= f) lo = m; else hi = m; }
  const [f0, g0] = points[lo], [f1, g1] = points[hi];
  const t = Math.log(f / f0) / Math.log(f1 / f0);
  return g0 + (g1 - g0) * t;
}

// GraphicEQ curves become peaking filters at 1/2-octave centres, each set to
// the curve's level there (Q 2.1 ≈ half an octave), then refined a few times
// so the summed response follows the curve closely.
export const GRAPHIC_CENTRES = [22, 31, 44, 63, 88, 125, 177, 250, 354, 500, 707, 1000, 1414, 2000, 2828, 4000, 5657, 8000, 11314, 16000];
export function fitGraphic(points, fs = 48000) {
  const filters = GRAPHIC_CENTRES.map((f) => ({ type: "peaking", f, gain: curveAt(points, f), q: 2.1, on: true }));
  for (let pass = 0; pass < 6; pass++) {
    for (const flt of filters) {
      const err = curveAt(points, flt.f) - responseDb(filters, 0, [flt.f], fs)[0];
      flt.gain = clampN(flt.gain + err * 0.6, -30, 30);
    }
  }
  for (const f of filters) f.gain = Math.round(f.gain * 10) / 10;
  return filters;
}

// Parses Equalizer APO / AutoEQ text. Returns { preamp, filters, format, name }
// or throws with a friendly message.
export function parseAutoEQ(text, fs = 48000) {
  const src = String(text || "").replace(/^﻿/, "");
  let preamp = 0, havePre = false;
  const filters = [];
  let graphic = null;
  for (const raw of src.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    let m;
    if ((m = /^preamp\s*:\s*([-+]?[\d.,]+)\s*db/i.exec(line))) { preamp = num(m[1]); havePre = true; continue; }
    if ((m = /^graphiceq\s*:\s*(.+)$/i.exec(line))) {
      graphic = m[1].split(";").map((p) => p.trim().split(/\s+/).map(num)).filter((p) => p.length >= 2 && p[0] > 0 && isFinite(p[1])).map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0]);
      continue;
    }
    if ((m = /^filter\s*\d*\s*:\s*(on|off)\s+([a-z]+)\b(.*)$/i.exec(line))) {
      const type = APO_TYPES[m[2].toUpperCase()];
      if (!type) continue;
      const rest = m[3];
      const fc = /\bfc\s+([\d.,]+)\s*(k?)hz/i.exec(rest);
      if (!fc) continue;
      const gain = /\bgain\s+([-+]?[\d.,]+)\s*db/i.exec(rest);
      const q = /\bq\s+([\d.,]+)/i.exec(rest);
      const bw = /\bbw\s+oct\s+([\d.,]+)/i.exec(rest);
      let qv = q ? num(q[1]) : NaN;
      if (!isFinite(qv) && bw) { const n = num(bw[1]); const p = Math.pow(2, n); qv = Math.sqrt(p) / (p - 1); }
      // "LSC/HSC x dB" without Q use a slope of 0.71 (Butterworth-like shelf).
      if (!isFinite(qv)) qv = 0.71;
      const f = num(fc[1]) * (fc[2] ? 1000 : 1);
      filters.push(cleanFilter({ type, f, gain: gain ? num(gain[1]) : 0, q: qv, on: m[1].toLowerCase() === "on" }));
    }
  }
  if (filters.length) return { preamp: havePre ? preamp : suggestPreamp(filters, fs), filters, format: "parametric" };
  if (graphic && graphic.length >= 2) {
    const f = fitGraphic(graphic, fs);
    return { preamp: havePre ? preamp : suggestPreamp(f, fs), filters: f, format: "graphic" };
  }
  throw new Error("No EQ filters found. Use an AutoEQ \"ParametricEQ.txt\" or \"GraphicEQ.txt\" file (Equalizer APO format).");
}

export function toAutoEQText(preamp, filters, name = "") {
  const lines = [];
  if (name) lines.push("# " + name);
  lines.push(`Preamp: ${(+preamp || 0).toFixed(1)} dB`);
  filters.forEach((f, i) => {
    const c = cleanFilter(f);
    const pass = c.type === "lowpass" || c.type === "highpass" || c.type === "notch";
    lines.push(`Filter ${i + 1}: ${c.on ? "ON" : "OFF"} ${APO_OUT[c.type]} Fc ${Math.round(c.f)} Hz${pass ? "" : ` Gain ${c.gain.toFixed(1)} dB`} Q ${c.q.toFixed(2)}`);
  });
  return lines.join("\n") + "\n";
}

// RBJ cookbook biquads, normalised so a0 = 1. Shelves honour Q (as AutoEQ and
// Equalizer APO do); the player builds them as IIR filters from these exact
// coefficients, so the graph is what you hear.
export function biquadCoeffs(type, f, gain, q, fs) {
  const w0 = (2 * Math.PI * clampN(f, 1, fs / 2 - 1)) / fs;
  const cos = Math.cos(w0), sin = Math.sin(w0);
  const A = Math.pow(10, gain / 40);
  const alphaQ = sin / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case "lowshelf": case "highshelf": {
      const sq = 2 * Math.sqrt(A) * alphaQ;
      if (type === "lowshelf") {
        b0 = A * ((A + 1) - (A - 1) * cos + sq); b1 = 2 * A * ((A - 1) - (A + 1) * cos); b2 = A * ((A + 1) - (A - 1) * cos - sq);
        a0 = (A + 1) + (A - 1) * cos + sq; a1 = -2 * ((A - 1) + (A + 1) * cos); a2 = (A + 1) + (A - 1) * cos - sq;
      } else {
        b0 = A * ((A + 1) + (A - 1) * cos + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cos); b2 = A * ((A + 1) + (A - 1) * cos - sq);
        a0 = (A + 1) - (A - 1) * cos + sq; a1 = 2 * ((A - 1) - (A + 1) * cos); a2 = (A + 1) - (A - 1) * cos - sq;
      }
      break;
    }
    case "lowpass": b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; a0 = 1 + alphaQ; a1 = -2 * cos; a2 = 1 - alphaQ; break;
    case "highpass": b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; a0 = 1 + alphaQ; a1 = -2 * cos; a2 = 1 - alphaQ; break;
    case "notch": b0 = 1; b1 = -2 * cos; b2 = 1; a0 = 1 + alphaQ; a1 = -2 * cos; a2 = 1 - alphaQ; break;
    default: // peaking
      b0 = 1 + alphaQ * A; b1 = -2 * cos; b2 = 1 - alphaQ * A; a0 = 1 + alphaQ / A; a1 = -2 * cos; a2 = 1 - alphaQ / A;
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

// |H(e^jw)| in dB for one biquad at frequency f.
export function magnitudeDb(c, f, fs) {
  const w = (2 * Math.PI * f) / fs;
  const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = c.b0 + c.b1 * c1 + c.b2 * c2, ni = -(c.b1 * s1 + c.b2 * s2);
  const dr = 1 + c.a1 * c1 + c.a2 * c2, di = -(c.a1 * s1 + c.a2 * s2);
  return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di) || 1e-12);
}

export function responseDb(filters, preamp = 0, freqs = logFreqs(), fs = 48000) {
  const cs = filters.filter((f) => f.on !== false).map((f) => { const c = cleanFilter(f); return biquadCoeffs(c.type, c.f, c.gain, c.q, fs); });
  return freqs.map((f) => cs.reduce((a, c) => a + magnitudeDb(c, f, fs), preamp));
}

// Preamp that keeps the loudest boost at 0 dB (no clipping), rounded down.
export function suggestPreamp(filters, fs = 48000) {
  const peak = Math.max(0, ...responseDb(filters, 0, logFreqs(256), fs));
  return peak > 0.05 ? -Math.ceil(peak * 10) / 10 : 0;
}

// Picks the profile bound to an output device: exact id first, then a label
// match (either contains the other, ignoring case / punctuation).
const normLabel = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function profileFor(profiles, device) {
  if (!device || !profiles) return null;
  const list = Object.values(profiles);
  const byId = device.id && list.find((p) => p.deviceId && p.deviceId === device.id && p.deviceId !== "default");
  if (byId) return byId;
  const L = normLabel(device.label);
  if (!L) return null;
  return list.find((p) => { const b = normLabel(p.deviceLabel); return b && (b === L || L.includes(b) || b.includes(L)); }) || null;
}

// Mid/side stereo width: 0 = mono, 1 = unchanged, 2 = twice as wide.
// Returns the gains for L' = a·L + b·R and R' = b·L + a·R.
export function widthGains(width) {
  const w = clampN(+width || 0, 0, 2);
  // M = (L+R)/2, S = (L-R)/2·w  ->  L' = M + S, R' = M - S
  const a = (1 + w) / 2, b = (1 - w) / 2;
  // Keep the louder output from exceeding the input (wide settings boost the sides).
  const norm = 1 / Math.max(1, Math.abs(a) + Math.abs(b));
  return { a: a * norm, b: b * norm };
}
