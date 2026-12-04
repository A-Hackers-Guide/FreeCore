// Quality round 5: known answers for the device, hardware and audio tools' maths.
import test from "node:test";
import assert from "node:assert/strict";
import { detectPitch, freqToNote, midiToFreq, rmsDb, peakDb, parabolicPeak, peakFrequency, fmtHz, sweepFreq } from "../lib/audio3.js";
import { screenPPI, aspectRatio, toDMS, medianHz, normHeading, cardinal16, headingFrom, tilt, haversine, fmtBatteryTime, pxPerMmFromCard, CARD_MM, gForce } from "../lib/device3.js";
import { encodeWAV, readWAVHeader, processAudio, wavSize, fmtSec } from "../lib/wav.js";
import { noteName, noteFreq, decodeMidi } from "../lib/midi.js";
import { typingStats } from "../lib/hwtext.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const sine = (f, rate, n, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / rate));

test("tuner pitch detection on pure tones", () => {
  for (const f of [82.41, 110, 196, 261.63, 440, 880]) {
    const got = detectPitch(sine(f, 44100, 2048), 44100);
    assert.ok(Math.abs(1200 * Math.log2(got / f)) < 5, `${f} Hz detected as ${got}`);
  }
  near(detectPitch(sine(440, 48000, 2048), 48000), 440, 1.5);
  assert.equal(detectPitch(new Float32Array(2048), 44100), -1); // silence
  assert.equal(detectPitch(sine(440, 44100, 2048, 0.001), 44100), -1); // too quiet
  assert.equal(detectPitch(new Float32Array(0), 44100), -1);
  assert.equal(detectPitch(sine(440, 44100, 512), 0), -1);
});

test("note naming, cents and octave boundaries at C", () => {
  assert.equal(freqToNote(440).label, "A4");
  assert.equal(freqToNote(261.63).label, "C4");
  assert.equal(freqToNote(246.94).label, "B3"); // octave number changes at C, not A
  assert.equal(freqToNote(523.25).label, "C5");
  assert.equal(freqToNote(440 * 2 ** (10 / 1200)).cents, 10);
  assert.equal(freqToNote(440 * 2 ** (-30 / 1200)).cents, -30);
  // Exactly half-way between A4 and A♯4 rounds up.
  assert.equal(freqToNote(440 * 2 ** (50.01 / 1200)).label, "A♯4");
  assert.equal(freqToNote(432, 432).label, "A4"); assert.equal(freqToNote(432, 432).cents, 0);
  assert.equal(freqToNote(Infinity), null); assert.equal(freqToNote(NaN), null); assert.equal(freqToNote(-5), null);
});

test("MIDI note numbers, names and frequencies", () => {
  assert.equal(noteName(60), "C4"); near(noteFreq(60), 261.6256, 1e-4);
  assert.equal(noteName(69), "A4"); assert.equal(noteFreq(69), 440);
  assert.equal(noteName(21), "A0"); assert.equal(noteName(108), "C8"); assert.equal(noteName(0), "C-1"); assert.equal(noteName(127), "G9");
  assert.equal(noteName(59), "B3");
  assert.equal(noteName(NaN), "?");
  near(midiToFreq(60), noteFreq(60), 1e-9);
  assert.equal(decodeMidi([0x90, 60, 0]).kind, "noteoff"); // running note-on with velocity 0
  assert.equal(decodeMidi([]).kind, "empty");
});

test("sound meter levels never go to -Infinity", () => {
  near(rmsDb(new Float32Array(100).fill(1)), 0);
  near(rmsDb(new Float32Array(100).fill(0.5)), -6.0206, 1e-4);
  near(rmsDb(sine(1000, 48000, 48000, 1)), -3.0103, 1e-3); // full-scale sine RMS = 1/√2
  assert.equal(rmsDb(new Float32Array(64)), -160);
  assert.equal(rmsDb(new Float32Array(64), -100), -100);
  assert.equal(rmsDb([]), -160);
  assert.equal(rmsDb([NaN, NaN]), -160);
  near(peakDb([0.1, -0.5, 0.2]), -6.0206, 1e-4); assert.equal(peakDb([0, 0]), -100);
});

test("spectrum peak with silent (-Infinity) bins stays finite", () => {
  const spec = new Float32Array(32).fill(-Infinity); spec[10] = -40;
  const pk = peakFrequency(spec, 10, 20, 300);
  assert.equal(pk.hz, 100); assert.equal(pk.level, -40);
  assert.deepEqual(parabolicPeak(-Infinity, -40, -Infinity), { offset: 0, value: -40 });
  assert.equal(fmtHz(NaN), "—"); assert.equal(fmtHz(440), "440 Hz"); assert.equal(fmtHz(2000), "2 kHz");
});

test("tone and hearing sweeps hit their end points", () => {
  near(sweepFreq(0, 8000, 22000, 40), 8000); near(sweepFreq(40, 8000, 22000, 40), 22000, 1e-6);
  near(sweepFreq(60, 250, 12, 30), 12, 1e-9); // clamps past the end
  near(sweepFreq(15, 250, 12, 30), Math.sqrt(250 * 12), 1e-9);
});

test("screen PPI, physical size and aspect ratio", () => {
  const r = screenPPI(1920, 1080, 24);
  assert.equal(r.ppi.toFixed(2), "91.79");
  assert.equal(r.dotPitchMm.toFixed(4), "0.2767");
  assert.equal(screenPPI(3840, 2160, 27).ppi.toFixed(2), "163.18");
  assert.equal(screenPPI(1920, 1080, 0), null);
  assert.equal(screenPPI(NaN, 1080, 24), null);
  assert.equal(screenPPI(1e300, 1e300, 24), null);
  assert.equal(aspectRatio(1920, 0), null);
  assert.equal(aspectRatio(3440, 1440).name, "21:9");
});

test("ruler calibration from a card", () => {
  near(pxPerMmFromCard(85.6 * 4, "long"), 4); near(pxPerMmFromCard(53.98 * 4, "short"), 4);
  near(CARD_MM.long / CARD_MM.short, 1.5858, 1e-4);
  assert.ok(Number.isNaN(pxPerMmFromCard(0)));
});

test("compass heading normalisation and 16 points", () => {
  assert.equal(normHeading(-10), 350); assert.equal(normHeading(720), 0); assert.equal(normHeading(359.9), 359.9);
  assert.equal(cardinal16(0), "N"); assert.equal(cardinal16(11.24), "N"); assert.equal(cardinal16(11.26), "NNE");
  assert.equal(cardinal16(348.76), "N"); assert.equal(cardinal16(348.74), "NNW");
  assert.equal(cardinal16(90), "E"); assert.equal(cardinal16(180), "S"); assert.equal(cardinal16(270), "W"); assert.equal(cardinal16(-90), "W");
  assert.equal(cardinal16(NaN), "");
  assert.equal(headingFrom({ webkitCompassHeading: 45 }), 45);
  assert.ok(Number.isNaN(headingFrom({ webkitCompassHeading: -1 }))); // -1 = unreliable
  assert.equal(headingFrom({ absolute: true, alpha: 90 }), 270); // alpha runs counter-clockwise
  assert.equal(headingFrom({ absolute: true, alpha: 0 }), 0);
  assert.ok(Number.isNaN(headingFrom({ absolute: false, alpha: 10 })));
});

test("spirit level tilt", () => {
  const t = tilt(3, 4);
  assert.equal(t.flat, true); assert.equal(t.angle, 5);
  assert.equal(tilt(1, 1, { b: 1, g: 1 }).angle, 0);
  const edge = tilt(88, -2.5);
  assert.equal(edge.flat, false); assert.equal(edge.angle, -2.5);
  assert.equal(tilt(null, null).angle, 0);
});

test("GPS: haversine distance and DMS", () => {
  near(haversine(51.5007, -0.1246, 48.8584, 2.2945) / 1000, 340.6, 0.5); // two European landmarks
  near(haversine(0, 0, 0, 1), 111195, 5); // one degree of longitude at the equator
  assert.equal(haversine(10, 20, 10, 20), 0);
  near(haversine(0, 0, 0, 180), Math.PI * 6371008.8, 1);
  assert.equal(toDMS(0, true), "0° 0′ 0″ N");
  assert.equal(toDMS(-0.5, false), "0° 30′ 0″ W");
  assert.equal(toDMS(59.99999, true), "60° 0′ 0″ N");
  assert.equal(toDMS(NaN), "—");
});

test("refresh rate and g-force", () => {
  near(medianHz([8.33, 8.34, 8.33]), 1000 / 8.33, 1e-9);
  assert.ok(Number.isNaN(medianHz([])));
  assert.ok(Number.isNaN(medianHz([0, 0])));
  near(gForce(0, 9.80665, 0), 1); assert.equal(gForce(), 0);
});

test("battery time formatting", () => {
  assert.equal(fmtBatteryTime(Infinity), "—"); assert.equal(fmtBatteryTime(0), "—"); assert.equal(fmtBatteryTime(NaN), "—");
  assert.equal(fmtBatteryTime(20), "under a minute");
  assert.equal(fmtBatteryTime(59 * 60), "59 min");
  assert.equal(fmtBatteryTime(3599), "1 h 00 min"); // not "60 min"
  assert.equal(fmtBatteryTime(7199), "2 h 00 min"); // not "1 h 60 min"
  assert.equal(fmtBatteryTime(2 * 3600 + 5 * 60), "2 h 05 min");
});

test("WAV header fields", () => {
  const n = 1000, wav = encodeWAV([new Float32Array(n), new Float32Array(n)], 44100, { bits: 16 });
  const dv = new DataView(wav.buffer);
  assert.equal(wav.length, 44 + n * 4); assert.equal(wav.length, wavSize(n, 2, 16));
  assert.equal(dv.getUint32(4, true), wav.length - 8); // RIFF size
  assert.equal(dv.getUint32(16, true), 16); assert.equal(dv.getUint16(20, true), 1); // PCM
  assert.equal(dv.getUint32(24, true), 44100);
  assert.equal(dv.getUint32(28, true), 44100 * 4); // byte rate
  assert.equal(dv.getUint16(32, true), 4); // block align
  assert.equal(dv.getUint16(34, true), 16);
  assert.equal(dv.getUint32(40, true), n * 4);
  const hd = readWAVHeader(wav);
  assert.equal(hd.frames, n); assert.equal(hd.channels, 2);
  const w24 = encodeWAV([new Float32Array(10)], 48000, { bits: 24 }), d24 = new DataView(w24.buffer);
  assert.equal(d24.getUint32(28, true), 48000 * 3); assert.equal(d24.getUint16(32, true), 3);
  const w32 = encodeWAV([new Float32Array(10)], 8000, { bits: 32 });
  assert.equal(new DataView(w32.buffer).getUint16(20, true), 3); // IEEE float
});

test("16-bit PCM clipping and rounding", () => {
  const wav = encodeWAV([Float32Array.from([2, -2, 1, -1, 0, 0.5, NaN])], 8000, { bits: 16 });
  const dv = new DataView(wav.buffer), s = (i) => dv.getInt16(44 + i * 2, true);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(s), [32767, -32768, 32767, -32768, 0, 16384, 0]);
  assert.throws(() => encodeWAV([new Float32Array(1)], 0), /sample rate/i);
  assert.throws(() => encodeWAV([new Float32Array(1)], 44100, { bits: 12 }), /bit depth/);
});

test("WAV reader rejects junk and truncated files", () => {
  assert.throws(() => readWAVHeader(new Uint8Array(4)), /Not a WAV/);
  assert.throws(() => readWAVHeader(new TextEncoder().encode("hello world, not audio")), /Not a WAV/);
  const wav = encodeWAV([new Float32Array(100)], 8000, { bits: 16 }).slice(0, 44 + 50); // cut short
  const hd = readWAVHeader(wav);
  assert.equal(hd.dataBytes, 50); assert.equal(hd.frames, 25);
});

test("audio trim sample maths", () => {
  const rate = 1000, ch = Float32Array.from({ length: 1000 }, () => 0.5);
  const [a] = processAudio([ch], rate, { start: 0.25, end: 0.75 });
  assert.equal(a.length, 500);
  assert.equal(processAudio([ch], rate, { start: 0.9, end: 5 })[0].length, 100); // end clamps to the file
  assert.equal(processAudio([ch], rate, { start: 0.8, end: 0.2 })[0].length, 0); // reversed = empty, no throw
  assert.equal(processAudio([ch], rate, { start: NaN, end: NaN, fadeIn: NaN, gain: NaN })[0].length, 1000);
  const [g] = processAudio([ch], rate, { gain: -6.0206 }); near(g[10], 0.25, 1e-4);
  const [f] = processAudio([ch], rate, { fadeIn: 0.1, fadeOut: 0.1 });
  assert.equal(f[0], 0); near(f[50], 0.25, 1e-6); assert.equal(f[999], 0); near(f[500], 0.5);
  const [nm] = processAudio([Float32Array.from([0.1, -0.2])], rate, { normalize: true }); near(Math.abs(nm[1]), 0.989, 1e-6);
  assert.equal(processAudio([], rate)[0].length, 0);
  assert.equal(fmtSec(NaN), "0:00"); assert.equal(fmtSec(-5), "-0:05.0");
});

test("typing test WPM, net WPM and accuracy", () => {
  // 50 correct characters in one minute = 10 WPM (5 characters = 1 word).
  const t = "a".repeat(50), s = typingStats(t, t, 60000);
  assert.equal(s.wpm, 10); assert.equal(s.raw, 10); assert.equal(s.net, 10); assert.equal(s.accuracy, 100);
  // 50 typed, 5 wrong, 30 s: raw 20, correct 18, net (10 - 5) / 0.5 = 10.
  const w = typingStats("b".repeat(5) + "a".repeat(45), "a".repeat(50), 30000);
  assert.equal(w.raw, 20); assert.equal(w.wpm, 18); assert.equal(w.net, 10); assert.equal(w.accuracy, 90); assert.equal(w.errors, 5);
  assert.equal(typingStats("zzzzz", "aaaaa", 60000).net, 0); // never negative
  assert.equal(typingStats("abc", "abc", NaN).wpm, 0);
  assert.equal(typingStats(null, undefined, 1000).accuracy, 100);
});
