import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../lib/r6media.js";

// w×h image, every pixel from fn(x, y) → [r, g, b, a].
const img = (w, h, fn) => { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(fn(x, y), (y * w + x) * 4); return { data, width: w, height: h }; };
const alphaAt = (d, w, x, y) => d[(y * w + x) * 4 + 3];

test("background remover: border colour and connected removal keep the subject", () => {
  // White background, red square in the middle, and a white hole inside the square.
  const im = img(10, 10, (x, y) => (x >= 3 && x <= 6 && y >= 3 && y <= 6 ? (x === 5 && y === 5 ? [255, 255, 255, 255] : [200, 0, 0, 255]) : [255, 255, 255, 255]));
  assert.deepEqual(M.borderColor(im), [255, 255, 255]);
  const r = M.removeBackground(im, { tolerance: 10, feather: 0 });
  assert.equal(alphaAt(r.data, 10, 0, 0), 0);
  assert.equal(alphaAt(r.data, 10, 4, 4), 255);
  assert.equal(alphaAt(r.data, 10, 5, 5), 255, "enclosed white stays in connected mode");
  assert.equal(r.removed, 100 - 16);
  const g = M.removeBackground(im, { tolerance: 10, feather: 0, mode: "global" });
  assert.equal(alphaAt(g.data, 10, 5, 5), 0, "global mode removes the hole too");
  // Original data untouched
  assert.equal(im.data[3], 255);
});
test("background remover: feather gives partial alpha; seeds and odd inputs", () => {
  const im = img(3, 1, (x) => [[255, 255, 255, 255], [235, 235, 235, 255], [0, 0, 0, 255]][x]);
  const r = M.removeBackground(im, { color: [255, 255, 255], tolerance: 1, feather: 10, mode: "global" });
  assert.equal(alphaAt(r.data, 3, 0, 0), 0);
  const mid = alphaAt(r.data, 3, 1, 0); assert.ok(mid > 0 && mid < 255, "soft edge " + mid);
  assert.equal(alphaAt(r.data, 3, 2, 0), 255);
  const seeded = M.removeBackground(img(4, 1, () => [10, 10, 10, 255]), { seeds: [[3, 0]], tolerance: 5, feather: 0 });
  assert.equal(seeded.removed, 4);
  assert.equal(M.removeBackground({ data: new Uint8ClampedArray(0), width: 0, height: 0 }).removed, 0);
  assert.doesNotThrow(() => M.removeBackground(im, { tolerance: "x", feather: NaN, seeds: [[-5, 99]] }));
});

test("sprite slicer: grid rectangles", () => {
  const r = M.gridRects(64, 32, { cols: 4, rows: 2 });
  assert.equal(r.length, 8); assert.deepEqual(r[5], { x: 16, y: 16, w: 16, h: 16 });
  const s = M.gridRects(70, 34, { frameW: 16, frameH: 16, margin: 1, spacing: 1 });
  assert.equal(s.length, 8); assert.deepEqual(s[1], { x: 18, y: 1, w: 16, h: 16 });
  assert.deepEqual(M.gridRects(4, 4, { cols: 100, rows: 1 }), []);
  assert.equal(M.gridRects(10, 10, { cols: "x", rows: NaN }).length, 1);
});
test("sprite slicer: detects separate sprites in reading order and merges close parts", () => {
  // Transparent sheet with three blobs; the third has two parts 1px apart.
  const im = img(20, 12, (x, y) => {
    const on = (x >= 1 && x <= 4 && y >= 1 && y <= 4) || (x >= 10 && x <= 13 && y >= 2 && y <= 5) || (x >= 2 && x <= 3 && y >= 8 && y <= 10) || (x >= 5 && x <= 6 && y >= 8 && y <= 10);
    return on ? [0, 0, 255, 255] : [0, 0, 0, 0];
  });
  const b = M.detectSprites(im, { gap: 2 });
  assert.deepEqual(b, [{ x: 1, y: 1, w: 4, h: 4 }, { x: 10, y: 2, w: 4, h: 4 }, { x: 2, y: 8, w: 5, h: 3 }]);
  assert.equal(M.detectSprites(im, { gap: 0 }).length, 4);
  // Solid-colour background instead of transparency
  const solid = img(10, 6, (x, y) => (x >= 2 && x <= 3 && y >= 2 && y <= 3) || (x >= 6 && x <= 7 && y >= 2 && y <= 3) ? [0, 0, 0, 255] : [255, 0, 255, 255]);
  assert.equal(M.detectSprites(solid, { gap: 1 }).length, 2);
  assert.deepEqual(M.detectSprites({ data: new Uint8ClampedArray(0), width: 0, height: 0 }), []);
});

test("BPM detection on synthetic click tracks", () => {
  const rate = 22050;
  const clicks = (bpm, secs = 12) => { const s = new Float32Array(rate * secs); const every = (60 / bpm) * rate; for (let t = 0; t < s.length; t += every) for (let i = 0; i < 200 && t + i < s.length; i++) s[Math.floor(t) + i] = Math.sin(i * 0.5) * Math.exp(-i / 40); return s; };
  for (const bpm of [90, 120, 128, 150]) { const r = M.detectBPM(clicks(bpm), rate); assert.ok(Math.abs(r.bpm - bpm) <= 1.5, `${bpm} → ${r.bpm}`); assert.ok(r.confidence > 0); }
  assert.ok(Number.isNaN(M.detectBPM(new Float32Array(rate * 5), rate).bpm), "silence");
  assert.ok(Number.isNaN(M.detectBPM(new Float32Array(100), rate).bpm), "too short");
  assert.ok(Number.isNaN(M.detectBPM(null, rate).bpm));
});

test("notes, chords and scales", () => {
  assert.equal(M.midiFreq(69), 440);
  assert.ok(Math.abs(M.midiFreq(60) - 261.6256) < 1e-3);
  assert.equal(M.noteName(60), "C4"); assert.equal(M.noteName(70), "B♭4");
  assert.deepEqual(M.parseNote("C#4"), { pc: 1, midi: 61 });
  assert.deepEqual(M.parseNote("Bb"), { pc: 10, midi: null });
  assert.equal(M.parseNote("H2"), null);
  assert.deepEqual(M.chordPcs(0, ""), [0, 4, 7]);
  assert.deepEqual(M.chordMidi(57, "m"), [57, 60, 64]);
  assert.deepEqual(M.scalePcs(9, "minor").map((p) => M.NOTE_NAMES[p]), ["A", "B", "C", "D", "E", "F", "G"]);
  assert.equal(M.identifyChord([60, 64, 67, 71])[0].name, "Cmaj7");
  assert.equal(M.identifyChord([57, 60, 64])[0].name, "Am");
  assert.equal(M.identifyChord([64, 67, 72])[0].name, "C/E");
  assert.ok(M.identifyChord([60, 63, 66, 69]).some((c) => c.name.startsWith("Cdim7")));
  assert.deepEqual(M.identifyChord([60]), []);
  assert.deepEqual(M.identifyChord([60, 61, 62]), []);
});

test("recording format choice and file names", () => {
  assert.equal(M.pickMime((t) => t === "video/webm"), "video/webm");
  assert.equal(M.pickMime(() => false), "");
  assert.equal(M.pickMime(() => { throw new Error("x"); }), "");
  assert.equal(M.recName("screen", new Date(2026, 0, 2, 3, 4, 5), "video/mp4"), "screen-2026-01-02-030405.mp4");
  assert.equal(M.extFor("video/webm;codecs=vp9"), "webm");
});
