import test from "node:test";
import assert from "node:assert/strict";
import { encodeWAV, readWAVHeader, processAudio, peaks, wavSize, fmtSec } from "../lib/wav.js";
import { decodeMidi, noteName, noteFreq, isRealtimeNoise, hexBytes } from "../lib/midi.js";
import { fillSnippet, typingStats } from "../lib/hwtext.js";

test("WAV 16-bit header and samples", () => {
  const l = new Float32Array([0, 1, -1, 0.5]), r = new Float32Array([0, -1, 1, -0.5]);
  const w = encodeWAV([l, r], 48000, { bits: 16 });
  assert.equal(w.length, 44 + 4 * 2 * 2);
  assert.equal(w.length, wavSize(4, 2, 16));
  const hd = readWAVHeader(w);
  assert.deepEqual([hd.format, hd.channels, hd.sampleRate, hd.bits, hd.frames, hd.dataOffset], [1, 2, 48000, 16, 4, 44]);
  const dv = new DataView(w.buffer);
  assert.equal(dv.getUint32(28, true), 48000 * 4); // byte rate
  assert.equal(dv.getUint16(32, true), 4);         // block align
  assert.equal(dv.getInt16(44 + 4, true), 32767);  // l[1]
  assert.equal(dv.getInt16(44 + 6, true), -32768); // r[1]
  assert.equal(dv.getInt16(44 + 12, true), 16384); // l[3] = 0.5 → round(0.5*32767)
});
test("WAV 8-bit, 32-bit float, clipping", () => {
  const w8 = encodeWAV([new Float32Array([0, 1, -1, 2])], 8000, { bits: 8 });
  assert.deepEqual([...w8.subarray(44)], [128, 255, 0, 255]);
  const w32 = encodeWAV([new Float32Array([0.25])], 44100, { bits: 32 });
  const hd = readWAVHeader(w32);
  assert.equal(hd.format, 3);
  assert.equal(new DataView(w32.buffer).getFloat32(44, true), 0.25);
  assert.throws(() => encodeWAV([new Float32Array(1)], 8000, { bits: 12 }));
});
test("processAudio trims, fades, normalises, mixes", () => {
  const rate = 10;
  const ch = new Float32Array(100).fill(0.5);
  const [t] = processAudio([ch], rate, { start: 2, end: 5 });
  assert.equal(t.length, 30);
  const [f] = processAudio([ch], rate, { fadeIn: 1, fadeOut: 1 });
  assert.equal(f[0], 0); assert.equal(f[99], 0); assert.equal(f[50], 0.5);
  const [n] = processAudio([ch], rate, { normalize: true });
  assert.ok(Math.abs(n[10] - 0.989) < 1e-6);
  const [g] = processAudio([ch], rate, { gain: -6.0206 });
  assert.ok(Math.abs(g[0] - 0.25) < 1e-4);
  const m = processAudio([new Float32Array([1, 1]), new Float32Array([0, -1])], rate, { mono: true });
  assert.equal(m.length, 1); assert.deepEqual([...m[0]], [0.5, 0]);
  assert.equal(ch[0], 0.5, "input untouched");
});
test("peaks", () => {
  const p = peaks(new Float32Array([0.1, -0.5, 0.9, 0.2]), 2);
  assert.deepEqual([...p].map((x) => +x.toFixed(2)), [-0.5, 0.1, 0, 0.9]);
});
test("fmtSec", () => { assert.equal(fmtSec(75.25), "1:15.3"); assert.equal(fmtSec(3725, false), "1:02:05"); assert.equal(fmtSec(5), "0:05.0"); });

test("MIDI decoding", () => {
  assert.equal(noteName(60), "C4"); assert.equal(noteName(69), "A4"); assert.equal(noteName(21), "A0");
  assert.equal(Math.round(noteFreq(69)), 440);
  let m = decodeMidi([0x90, 60, 100]);
  assert.deepEqual([m.kind, m.channel, m.note, m.velocity], ["noteon", 1, 60, 100]);
  m = decodeMidi([0x93, 64, 0]); assert.equal(m.kind, "noteoff"); assert.equal(m.channel, 4);
  m = decodeMidi([0x8f, 64, 40]); assert.equal(m.kind, "noteoff"); assert.equal(m.channel, 16);
  m = decodeMidi([0xb0, 64, 127]); assert.equal(m.kind, "cc"); assert.match(m.text, /Sustain.*down/);
  m = decodeMidi([0xe0, 0, 64]); assert.equal(m.value, 0);
  m = decodeMidi([0xe0, 127, 127]); assert.equal(m.value, 8191);
  m = decodeMidi([0xe0, 0, 0]); assert.equal(m.value, -8192);
  m = decodeMidi([0xc2, 4]); assert.equal(m.text, "Program change 5");
  assert.ok(isRealtimeNoise(decodeMidi([0xf8]))); assert.ok(isRealtimeNoise(decodeMidi([0xfe])));
  m = decodeMidi([0xf0, 0x43, 1, 2, 0xf7]); assert.equal(m.kind, "sysex"); assert.equal(m.length, 5);
  assert.equal(hexBytes([0x90, 10]), "90 0A");
});

test("snippet placeholders", () => {
  const d = new Date(2026, 11, 3, 9, 5);
  const out = fillSnippet("Hi {ask:Name}, today is {weekday} {date}. {clipboard}! {unknown}", { now: d, clipboard: "CLIP", answers: { Name: "Ada" }, locale: "en-GB" });
  assert.equal(out, "Hi Ada, today is Thursday 03/12/2026. CLIP! {unknown}");
  assert.match(fillSnippet("{time}", { now: d, locale: "en-GB" }), /09:05/);
});
test("typing stats", () => {
  const s = typingStats("the cat sat", "the cot sat", 60000);
  assert.equal(s.correct, 10); assert.equal(s.typed, 11);
  assert.equal(s.wpm, 2); assert.equal(s.raw, 2.2); assert.equal(s.accuracy, 91);
  assert.deepEqual(typingStats("", "abc", 0), { typed: 0, correct: 0, errors: 0, wpm: 0, raw: 0, net: 0, accuracy: 100 });
});
