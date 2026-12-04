// Round 8 tests: the audio-graph gain matrix (EQ headroom, ReplayGain,
// normalisation, volume limit, mute, sleep fade, crossfade), the clipper, the
// de-click smoothing, and live-radio failure handling / reconnect back-off.
// The same chain is rendered in a real (headless) Web Audio engine by
// tests/webaudio.check.mjs.
// Run: node --test FreeMusic/tests/round8.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dbToLin, linToDb, EQ_BANDS, eqFilters, eqPeakDb, eqPreamp, outputVolume, levelPlan, MAX_RG, maxOutput,
  LIMITER, limiterMakeup, clipCurve, clipSample, xfadeGains, fadeLengthSec, SMOOTH_TAU, smoothStep,
} from "../graphmath.js";
import { xfadeCurves, normalizeSettings } from "../graphchain.js";
import { biquadCoeffs, responseDb, logFreqs } from "../eqmath.js";
import { biquad } from "../audiomath.js";
import { isHlsUrl, streamKind, radioFailure, shouldReconnect, radioMessage, reconnectDelay, RECONNECT_DELAYS, STALL_MS, START_TIMEOUT_MS } from "../radiomath.js";

// The player's presets (kept in player.js, which needs a browser).
const PRESETS = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bass: [7, 6, 5, 3, 1, 0, 0, 0, 0, 0], vocal: [-2, -3, -2, 1, 4, 5, 4, 2, 0, -1],
  rock: [5, 4, 2, -1, -2, -1, 2, 3, 4, 4], electronic: [5, 4, 1, 0, -2, 2, 1, 2, 4, 5], treble: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7],
  loudness: [6, 4, 0, 0, -2, 0, -1, -4, 4, 2], podcast: [-6, -4, -2, 1, 3, 4, 4, 3, 1, -2], max: [12, 12, 12, 12, 12, 12, 12, 12, 12, 12],
};

/* ------------------------------------------------------------- EQ headroom */
test("EQ peak: flat and cut-only curves need no headroom", () => {
  assert.equal(eqPeakDb(PRESETS.flat), 0);
  assert.equal(eqPeakDb([-6, -3, 0, 0, 0, 0, 0, 0, -2, -9]), 0);
  assert.equal(eqPreamp(PRESETS.flat), 1);
  assert.equal(eqPreamp(PRESETS.max, false), 1, "EQ off: no preamp");
});
test("EQ peak: one band peaks at its own gain, neighbours add up", () => {
  const one = eqPeakDb([0, 0, 0, 0, 6, 0, 0, 0, 0, 0]);
  assert.ok(Math.abs(one - 6) < 0.15, "single +6 dB band ≈ 6 dB: " + one);
  const two = eqPeakDb([0, 0, 0, 0, 6, 6, 0, 0, 0, 0]);
  assert.ok(two > 6.5, "two neighbouring +6 dB bands overlap above 6 dB: " + two);
  const all = eqPeakDb(PRESETS.max);
  assert.ok(all > 12, "every band +12 → the curve is louder than +12: " + all);
});
test("EQ preamp keeps every preset's whole curve at or below 0 dB", () => {
  for (const [name, g] of Object.entries(PRESETS)) {
    const pre = linToDb(eqPreamp(g));
    const curve = responseDb(eqFilters(g), pre, logFreqs(400, 20, 20000), 48000);
    const peak = Math.max(...curve);
    assert.ok(peak <= 0.05, `${name}: ${peak.toFixed(2)} dB`);
  }
});
test("EQ filters match the graph (shelves at the ends, Q 1.1 in between)", () => {
  const f = eqFilters(PRESETS.bass);
  assert.equal(f.length, EQ_BANDS.length);
  assert.equal(f[0].type, "lowshelf");
  assert.equal(f[9].type, "highshelf");
  assert.ok(f.slice(1, 9).every((x) => x.type === "peaking" && x.q === 1.1));
});

/* ------------------------------------------------------------- level matrix */
const VOLS = [0, 0.3, 0.6, 0.9, 1, 1.4], CAPS = [1, 0.9, 0.7, 0.5, 0.4, 0, 2], SLEEP = [1, 0.5, 0], MULS = [0, 0.4, 1, 1.5], RGS = [dbToLin(-15), 1, dbToLin(6), dbToLin(9), dbToLin(20)];
test("level matrix: the volume limit holds for every combination (plain and Web Audio)", () => {
  let n = 0;
  for (const volume of VOLS) for (const cap of CAPS) for (const muted of [false, true]) for (const sleepMul of SLEEP) for (const mul of MULS) for (const rg of RGS) for (const graph of [false, true]) {
    const lim = cap > 0 && cap <= 1 ? cap : 1;
    const p = levelPlan({ volume, muted, cap, sleepMul, mul, rg, graph });
    const ctx = JSON.stringify({ volume, cap, muted, sleepMul, mul, rg, graph });
    if (graph) {
      assert.equal(p.elVolume, 1, ctx);
      assert.ok(p.master >= 0 && p.master <= lim + 1e-12, "master ≤ limit " + ctx);
      assert.ok(p.elGain >= 0 && p.elGain <= MAX_RG + 1e-12, "ReplayGain boost capped " + ctx);
    } else {
      assert.ok(p.elVolume >= 0 && p.elVolume <= Math.min(1, lim) + 1e-12, "element volume ≤ limit " + ctx);
      assert.ok(p.elVolume <= outputVolume({ volume, muted, cap, sleepMul }) + 1e-12, "a plain element is never boosted " + ctx);
    }
    assert.ok(maxOutput(p) <= lim + 1e-12, "worst case output ≤ limit " + ctx);
    if (muted) assert.equal(maxOutput(p), 0, "muted is silent " + ctx);
    n++;
  }
  assert.ok(n > 4000);
});
test("level plan: volume and limit, mute, sleep fade", () => {
  assert.equal(outputVolume({ volume: 0.9, cap: 0.5 }), 0.5);
  assert.equal(outputVolume({ volume: 0.3, cap: 0.5 }), 0.3);
  assert.equal(outputVolume({ volume: 0.8, cap: 1, sleepMul: 0.5 }), 0.4);
  assert.equal(outputVolume({ volume: 0.8, muted: true }), 0);
  assert.equal(outputVolume({ volume: 0.8, cap: 0 }), 0.8, "0 / invalid limit = no limit");
  const g = levelPlan({ volume: 0.8, cap: 1, mul: 1, rg: 2, graph: true });
  assert.equal(g.elVolume, 1, "volume applied once: in master, not also on the element");
  assert.equal(g.elGain, 2);
  assert.ok(Math.abs(g.master * limiterMakeup() - 0.8) < 1e-12, "master = volume, minus the limiter's built-in make-up gain");
  const pl = levelPlan({ volume: 0.8, cap: 1, mul: 0.5, rg: 2, graph: false });
  assert.equal(pl.elVolume, 0.4, "plain: boost dropped, crossfade kept");
});

// Sample-level model of the chain (EQ biquads → preamp → ReplayGain → make-up →
// clipper → master) on full-scale sines: the output never exceeds the limit.
function renderPeak({ gains, eqOn = true, rgDb = 0, normalize = false, volume = 1, cap = 1, freq = 60, fs = 48000 }) {
  const N = 4800;
  let x = new Float32Array(N);
  for (let i = 0; i < N; i++) x[i] = Math.sin((2 * Math.PI * freq * i) / fs);
  if (eqOn) for (const f of eqFilters(gains)) if (f.gain) x = biquad(x, biquadCoeffs(f.type, f.f, f.gain, f.q, fs));
  const pre = eqPreamp(gains, eqOn, fs), rg = Math.min(MAX_RG, dbToLin(rgDb)), mk = normalizeSettings(normalize).makeup;
  const master = levelPlan({ volume, cap, graph: true }).master;
  let peakIn = 0, peakOut = 0;
  for (let i = 1000; i < N; i++) {
    const v = x[i] * pre * rg * mk;
    peakIn = Math.max(peakIn, Math.abs(v));
    peakOut = Math.max(peakOut, Math.abs(clipSample(v) * master));
  }
  return { peakIn, peakOut };
}
test("volume limit can't be bypassed by EQ boosts, ReplayGain or normalisation", () => {
  for (const [name, gains] of Object.entries(PRESETS)) for (const rgDb of [0, 9, 20]) for (const normalize of [false, true]) for (const cap of [1, 0.6, 0.4]) for (const freq of [40, 120, 1000, 9000]) {
    const r = renderPeak({ gains, rgDb, normalize, cap, freq });
    assert.ok(r.peakOut <= cap + 1e-6, `${name} rg+${rgDb} norm=${normalize} cap=${cap} ${freq} Hz → ${r.peakOut}`);
  }
  // The EQ alone (no ReplayGain, no make-up) stays within full scale thanks to the preamp.
  for (const [name, gains] of Object.entries(PRESETS)) for (const freq of [40, 70, 250, 2000, 12000]) {
    const r = renderPeak({ gains, freq });
    assert.ok(r.peakIn <= 1.02, `EQ ${name} at ${freq} Hz pre-clip peak ${r.peakIn.toFixed(3)}`);
  }
});

/* ------------------------------------------------------------- limiter/clip */
test("clipper: a straight line from -1 to 1 that clamps everything else", () => {
  assert.deepEqual([...clipCurve()], [-1, 1]);
  assert.equal(clipSample(0.3), 0.3);
  assert.equal(clipSample(3), 1);
  assert.equal(clipSample(-7), -1);
  assert.ok(LIMITER.threshold < 0 && LIMITER.ratio >= 20 && LIMITER.knee === 0 && LIMITER.attack <= 0.003);
  const mk = limiterMakeup();
  assert.ok(mk > 1 && mk < dbToLin(1), "the compressor's own make-up gain is under 1 dB: " + linToDb(mk).toFixed(2));
});

/* ---------------------------------------------------------------- crossfade */
test("crossfade is equal-power: constant loudness, clean ends", () => {
  for (let k = 0; k <= 1.0001; k += 0.05) {
    const g = xfadeGains(k);
    assert.ok(Math.abs(g.out * g.out + g.in * g.in - 1) < 1e-9, "power sum at " + k);
  }
  assert.deepEqual(xfadeGains(0), { out: 1, in: 0 });
  const end = xfadeGains(1);
  assert.ok(end.out < 1e-12 && end.in === 1);
  assert.deepEqual(xfadeGains(-1), xfadeGains(0));
  assert.deepEqual(xfadeGains(2), xfadeGains(1));
  const { outC, inC } = xfadeCurves(64);
  assert.equal(outC[0], 1); assert.equal(inC[0], 0);
  assert.ok(outC[63] < 1e-6 && inC[63] === 1);
  for (let i = 1; i < 64; i++) assert.ok(outC[i] <= outC[i - 1] && inC[i] >= inC[i - 1], "monotonic");
  // Neighbouring curve points are close enough that the linear interpolation between them is smooth.
  for (let i = 1; i < 64; i++) assert.ok(Math.abs(inC[i] - inC[i - 1]) < 0.03);
});
test("crossfade length follows playback speed", () => {
  assert.equal(fadeLengthSec(6, 1), 6);
  assert.equal(fadeLengthSec(6, 2), 3);
  assert.equal(fadeLengthSec(6, 0.5), 12);
  assert.equal(fadeLengthSec(0.1, 1), 0.5, "at least half a second");
  assert.equal(fadeLengthSec(NaN, 1, 4), 4, "unknown remaining: the setting");
  assert.equal(fadeLengthSec(6, 0), 6, "bad rate treated as 1");
});
test("de-click smoothing: tiny steps per sample, settles in tens of ms", () => {
  assert.ok(smoothStep(48000) < 0.002, "largest step " + smoothStep(48000));
  assert.ok(smoothStep(44100) < 0.002);
  assert.ok(5 * SMOOTH_TAU < 0.08, "99 % within 80 ms");
});

/* ---------------------------------------------------------------- live radio */
test("radio: stream kinds", () => {
  assert.ok(isHlsUrl("https://x.example/live/playlist.m3u8"));
  assert.ok(isHlsUrl("https://x.example/a.m3u8?token=1"));
  assert.ok(!isHlsUrl("https://x.example/stream.mp3"));
  assert.equal(streamKind({ hls: 1 }, "https://x/y"), "hls");
  assert.equal(streamKind({ codec: "AAC+" }, "https://x/y"), "aac");
  assert.equal(streamKind({ codec: "OGG" }, "https://x/y"), "ogg");
  assert.equal(streamKind({ codec: "MP3" }, "https://x/y"), "mp3");
  assert.equal(streamKind({}, "https://x/live.aac"), "aac");
});
test("radio: why a station failed", () => {
  assert.equal(radioFailure({ online: false, played: true }), "offline");
  assert.equal(radioFailure({ online: false }), "offline");
  assert.equal(radioFailure({ hls: true, canHls: false }), "hls");
  assert.equal(radioFailure({ played: true, code: 2 }), "dropped", "network error mid-play");
  assert.equal(radioFailure({ played: true, ended: true }), "dropped", "server hung up");
  assert.equal(radioFailure({ played: true, stalled: true }), "dropped");
  assert.equal(radioFailure({ upgraded: true, code: 4 }), "insecure", "http stream tried over https");
  assert.equal(radioFailure({ code: 4 }), "format");
  assert.equal(radioFailure({ code: 2 }), "unreachable");
  assert.equal(radioFailure({ stalled: true }), "unreachable", "never started");
  assert.equal(radioFailure({ played: true, code: 4 }), "dropped", "decode error after playing: a broken connection");
});
test("radio: reconnect only when it can help", () => {
  assert.ok(shouldReconnect("offline") && shouldReconnect("dropped"));
  for (const k of ["insecure", "format", "hls", "unreachable"]) assert.ok(!shouldReconnect(k), k);
});
test("radio: back-off grows, then gives up", () => {
  const seq = [];
  for (let i = 0; reconnectDelay(i) != null; i++) seq.push(reconnectDelay(i));
  assert.deepEqual(seq, RECONNECT_DELAYS);
  for (let i = 1; i < seq.length; i++) assert.ok(seq[i] > seq[i - 1]);
  assert.equal(reconnectDelay(seq.length), null);
  assert.equal(reconnectDelay(-1), null);
  assert.ok(seq.reduce((a, b) => a + b, 0) <= 90000, "gives up within a minute and a half");
  assert.ok(STALL_MS < START_TIMEOUT_MS);
});
test("radio: messages name the station and say what happens next", () => {
  for (const k of ["offline", "dropped", "insecure", "format", "hls", "gaveup", "unreachable"]) {
    const m = radioMessage(k, "Jazz FM");
    assert.ok(m.includes('"Jazz FM"'), k);
    assert.ok(m.length < 120, k);
  }
  assert.match(radioMessage("dropped", "X"), /Reconnecting/);
  assert.match(radioMessage("offline", "X"), /offline/);
});

/* --------------------------------------------------------- library sorting */
import { FAST_SORTS, sortByKey, canSortByKey } from "../libindex.js";
test("decorated sort gives exactly the FAST_SORTS order (20,000 songs)", () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const words = ["The Band", "the band", "Ärzte", "Arzte", "ABBA", "abba", "Zz Top", "", "Track 2", "Track 10", "Émile", "emile"];
  const tracks = Array.from({ length: 20000 }, (_, i) => ({
    id: "t" + i, title: words[(rnd() * words.length) | 0] + " " + ((rnd() * 30) | 0), artist: words[(rnd() * words.length) | 0], album: rnd() < 0.1 ? "" : "Album " + ((rnd() * 40) | 0),
    genre: rnd() < 0.3 ? "" : ["Rock", "rock", "Jazz", "Pop"][(rnd() * 4) | 0], year: rnd() < 0.2 ? "" : String(1950 + ((rnd() * 70) | 0)),
    disc: rnd() < 0.5 ? 0 : 1 + ((rnd() * 2) | 0), track: (rnd() * 15) | 0, path: rnd() < 0.5 ? "" : "Music/" + i + ".mp3",
  }));
  for (const field of ["title", "artist", "album", "year", "genre"]) {
    assert.ok(canSortByKey(field));
    const a = tracks.slice().sort(FAST_SORTS[field]).map((t) => t.id).join(",");
    const b = sortByKey(tracks, field).map((t) => t.id).join(",");
    assert.ok(a === b, "same order for " + field);
  }
  assert.ok(!canSortByKey("plays"));
  assert.equal(sortByKey(tracks, "added").length, tracks.length, "other fields fall back to the comparator");
});
