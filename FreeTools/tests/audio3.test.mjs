import test from "node:test";
import assert from "node:assert/strict";
import { freqToNote, midiToFreq, parseNote, dbToGain, gainToDb, parabolicPeak, peakFrequency, sweepFreq, sweepTime, freqToX, xToFreq, hearingHint, fmtHz } from "../lib/audio3.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test("frequency → note", () => {
  assert.deepEqual(freqToNote(440), { midi: 69, name: "A", octave: 4, label: "A4", cents: 0 });
  const c4 = freqToNote(261.63); assert.equal(c4.label, "C4"); assert.equal(c4.cents, 0);
  assert.equal(freqToNote(452).label, "A4"); assert.equal(freqToNote(452).cents, 47);
  assert.equal(freqToNote(27.5).label, "A0");
  assert.equal(freqToNote(466.16).label, "A♯4");
  assert.equal(freqToNote(0), null);
  near(midiToFreq(60), 261.6256, 1e-4); near(midiToFreq(69, 432), 432);
  assert.equal(parseNote("A4"), 69); assert.equal(parseNote("C#3"), 49); assert.equal(parseNote("Bb2"), 46); assert.equal(parseNote("c♯5"), 73); assert.equal(parseNote("H2"), null);
});

test("decibels", () => {
  near(dbToGain(-6), 0.501187, 1e-6); near(dbToGain(0), 1); near(dbToGain(-20), 0.1, 1e-12);
  near(gainToDb(0.5), -6.0206, 1e-4); assert.equal(gainToDb(0), -Infinity);
});

test("parabolic peak interpolation", () => {
  // samples of y = -(x-0.3)^2 at x = -1, 0, 1 → vertex at 0.3, value 0
  const f = (x) => -((x - 0.3) ** 2);
  const p = parabolicPeak(f(-1), f(0), f(1)); near(p.offset, 0.3, 1e-12); near(p.value, 0, 1e-12);
  assert.deepEqual(parabolicPeak(1, 1, 1), { offset: 0, value: 1 });
  // A peak between bins 10 and 11 of a 10 Hz/bin spectrum.
  const spec = new Float32Array(64).fill(-100);
  spec[9] = f(-1.0) * 10; spec[10] = f(0) * 10; spec[11] = f(1) * 10;
  const pk = peakFrequency(spec, 10, 20, 500);
  assert.equal(pk.bin, 10); near(pk.hz, 103, 1e-4);
});

test("sweeps and log axis", () => {
  near(sweepFreq(0, 20, 20000, 10), 20); near(sweepFreq(10, 20, 20000, 10), 20000, 1e-6);
  near(sweepFreq(5, 20, 20000, 10), Math.sqrt(20 * 20000), 1e-9); // half-way = geometric mean
  near(sweepFreq(5, 100, 300, 10, "lin"), 200);
  near(sweepTime(632.4555, 20, 20000, 10), 5, 1e-4);
  near(freqToX(1000, 10, 100000, 400), 200, 1e-9);
  near(xToFreq(200, 10, 100000, 400), 1000, 1e-6);
});

test("labels", () => {
  assert.match(hearingHint(18000), /under about 25/);
  assert.match(hearingHint(9000), /Lower/);
  assert.equal(fmtHz(440), "440 Hz"); assert.equal(fmtHz(1500), "1.5 kHz"); assert.equal(fmtHz(16000), "16 kHz");
});
