// Movie maker (Ken Burns, timeline), video editor helpers and the generative
// soundtrack: the pure parts. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { kenBurns, baseRect, motionFor, MOTIONS, easeInOut, lerpRect, buildTimeline, layersAt, crossfadeAlpha, edgeAlpha, movieSize } from "../movie.js";
import { MOODS, MOOD_DEFS, noteFreq, noteToMidi, chordNotes, chordsFor, progressionFor, barEvents, barSeconds, mulberry32, voiceChord, degreeToMidi } from "../soundtrack.js";
import { videoGeometry, clampTrim, pickMime, fixWebmDuration, finishRecording, fmtTime, aspectValue, videoExt } from "../video.js";

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const inside = (r) => r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9 && r.w > 0 && r.h > 0;

/* ------------------------------------------------------------ Ken Burns */

test("base rect fills the output shape inside the photo", () => {
  const r = baseRect(4 / 3, 16 / 9);
  assert.ok(inside(r));
  assert.ok(near((r.w * 4) / (r.h * 3), 16 / 9));
  assert.equal(r.w, 1);
  const p = baseRect(9 / 16, 1);
  assert.ok(near(p.h * 16 / 9, p.w * 1) || near((p.w * 9) / (p.h * 16), 1));
  assert.equal(p.w, 1);
  assert.ok(near(p.y, (1 - p.h) / 2));
});

test("Ken Burns rects stay inside the photo with the output's shape", () => {
  for (const srcAspect of [0.5, 0.75, 1, 4 / 3, 16 / 9, 3]) for (const outAspect of [16 / 9, 9 / 16, 1]) for (const zoom of [0, 0.05, 0.15, 0.35]) for (let i = 0; i < 12; i++) {
    const kb = kenBurns({ seed: 42, index: i, srcAspect, outAspect, zoom });
    for (const r of [kb.from, kb.to, lerpRect(kb.from, kb.to, 0.37)]) {
      assert.ok(inside(r), JSON.stringify({ srcAspect, outAspect, zoom, i, r }));
      assert.ok(near((r.w * srcAspect) / r.h, outAspect, 1e-6), "shape");
    }
    if (!zoom) assert.deepEqual(kb.from, kb.to);
    else assert.notDeepEqual(kb.from, kb.to);
  }
});

test("Ken Burns is deterministic per seed and varies between photos", () => {
  const a = kenBurns({ seed: 7, index: 3, srcAspect: 1.5 }), b = kenBurns({ seed: 7, index: 3, srcAspect: 1.5 });
  assert.deepEqual(a, b);
  const motions = new Set(Array.from({ length: 30 }, (_, i) => motionFor(7, i)));
  assert.ok(motions.size >= 4);
  for (let i = 1; i < 50; i++) assert.notEqual(motionFor(7, i), motionFor(7, i - 1), "no repeats in a row");
  for (const m of motions) assert.ok(MOTIONS.includes(m));
  const seeds = new Set([1, 2, 3, 4, 5, 6].map((s) => JSON.stringify(kenBurns({ seed: s, index: 0, srcAspect: 1.5 }))));
  assert.ok(seeds.size > 1);
  const kin = kenBurns({ seed: 1, index: 0, srcAspect: 1.5, zoom: 0.2 });
  if (kin.motion === "in") assert.ok(kin.to.w < kin.from.w);
  if (kin.motion === "out") assert.ok(kin.to.w > kin.from.w);
});

test("easing", () => {
  assert.equal(easeInOut(0), 0); assert.equal(easeInOut(1), 1);
  assert.ok(near(easeInOut(0.5), 0.5));
  assert.equal(easeInOut(-1), 0); assert.equal(easeInOut(2), 1);
  let prev = 0;
  for (let t = 0.05; t <= 1; t += 0.05) { const v = easeInOut(t); assert.ok(v >= prev); prev = v; }
  assert.ok(easeInOut(0.1) < 0.1, "starts slowly");
});

test("movie sizes", () => {
  assert.deepEqual(movieSize(1080, "16:9"), { W: 1920, H: 1080 });
  assert.deepEqual(movieSize(720, "9:16"), { W: 720, H: 1280 });
  assert.deepEqual(movieSize(1080, "1:1"), { W: 1080, H: 1080 });
});

/* -------------------------------------------------------------- timeline */

test("timeline: segments overlap by the crossfade", () => {
  const tl = buildTimeline({ count: 5, per: 4, fade: 1 });
  assert.equal(tl.segs.length, 5);
  assert.equal(tl.total, 5 * 4 - 4 * 1);
  assert.deepEqual(tl.segs.map((s) => s.start), [0, 3, 6, 9, 12]);
  const cards = buildTimeline({ count: 2, per: 4, fade: 1, title: true, end: true, cardDur: 3 });
  assert.deepEqual(cards.segs.map((s) => s.type), ["title", "photo", "photo", "end"]);
  assert.equal(cards.total, 3 + 4 + 4 + 3 - 3);
  assert.equal(buildTimeline({ count: 3, per: 2, fade: 5 }).fade, 1, "fade capped at half a segment");
  assert.equal(buildTimeline({ count: 1, per: 4, fade: 1 }).total, 4);
  assert.equal(buildTimeline({ count: 0 }).total, 0);
});

test("crossfade timing", () => {
  const tl = buildTimeline({ count: 3, per: 4, fade: 1 });
  let L = layersAt(tl, 1);
  assert.equal(L.length, 1); assert.equal(L[0].alpha, 1); assert.ok(near(L[0].p, 0.25));
  L = layersAt(tl, 3.5);                              // second photo fading in over the first
  assert.equal(L.length, 2);
  assert.equal(L[0].seg.index, 0); assert.equal(L[0].alpha, 1);
  assert.equal(L[1].seg.index, 1); assert.ok(near(L[1].alpha, 0.5));
  L = layersAt(tl, 4.2);
  assert.equal(L.length, 1); assert.equal(L[0].seg.index, 1); assert.equal(L[0].alpha, 1);
  L = layersAt(tl, tl.total);
  assert.equal(L.length, 1); assert.equal(L[0].seg.index, 2); assert.equal(L[0].p, 1);
  assert.equal(layersAt(tl, tl.total + 1).length, 0);
  assert.equal(crossfadeAlpha(5, 3, 1, true), 1);
  assert.equal(crossfadeAlpha(3.25, 3, 1), 0.25);
  assert.equal(crossfadeAlpha(10, 3, 0), 1);
  for (let t = 0; t <= tl.total; t += 0.1) assert.ok(layersAt(tl, t).length >= 1 && layersAt(tl, t).length <= 2, "t=" + t);
  assert.equal(edgeAlpha(tl, 0), 0); assert.equal(edgeAlpha(tl, tl.total), 0); assert.equal(edgeAlpha(tl, tl.total / 2), 1);
});

/* ------------------------------------------------------------ soundtrack */

test("note frequencies", () => {
  assert.equal(noteFreq(69), 440);
  assert.ok(near(noteFreq(60), 261.6255653, 1e-6));
  assert.ok(near(noteFreq(81), 880));
  assert.equal(noteToMidi("A4"), 69);
  assert.equal(noteToMidi("C4"), 60);
  assert.equal(noteToMidi("C#3"), 49);
  assert.equal(noteToMidi("Bb2"), 46);
  assert.ok(Number.isNaN(noteToMidi("H2")));
});

test("chords and progressions", () => {
  const C = { root: 60, scale: "major" };
  assert.deepEqual(chordNotes(C, 0), [60, 64, 67]);             // C major
  assert.deepEqual(chordNotes(C, 5), [69, 72, 76]);             // A minor
  assert.deepEqual(chordNotes(C, 4, { seventh: true }), [67, 71, 74, 77]);  // G7
  assert.equal(degreeToMidi(C, 7), 72);
  assert.equal(degreeToMidi(C, -1), 59);
  assert.deepEqual(chordNotes({ root: 50, scale: "minor" }, 0), [50, 53, 57]);  // D minor
  assert.deepEqual(voiceChord([69, 72, 76], 57), [57, 60, 64]);
  assert.deepEqual(voiceChord([67, 71, 74], 57), [59, 62, 67]);
  for (const [id] of MOODS) {
    assert.ok(MOOD_DEFS[id], id);
    const p = progressionFor(id, 11);
    assert.deepEqual(p, progressionFor(id, 11));
    assert.ok(MOOD_DEFS[id].progs.includes(p));
    for (const ch of chordsFor(id, 11)) for (const m of ch) assert.ok(m >= 36 && m <= 96);
    assert.ok(barSeconds(id) > 1 && barSeconds(id) < 5);
  }
  const used = new Set(Array.from({ length: 40 }, (_, s) => JSON.stringify(progressionFor("calm", s))));
  assert.ok(used.size > 1, "seeds choose different progressions");
});

test("seeded patterns are deterministic and musical", () => {
  const r1 = mulberry32(5), r2 = mulberry32(5);
  for (let i = 0; i < 20; i++) { const v = r1(); assert.equal(v, r2()); assert.ok(v >= 0 && v < 1); }
  for (const [id] of MOODS) {
    const def = MOOD_DEFS[id];
    const span = 4 * (def.barsPerChord || 1);
    let differs = false;
    for (let bar = 0; bar < 16; bar++) {
      const a = barEvents(id, 99, bar);
      assert.deepEqual(a, barEvents(id, 99, bar));
      if (JSON.stringify(a) !== JSON.stringify(barEvents(id, 100, bar))) differs = true;
      for (let i = 1; i < a.length; i++) assert.ok(a[i].t >= a[i - 1].t, "sorted");
      for (const e of a) {
        assert.ok(e.t >= 0 && e.t < span, `${id} ${e.inst} t=${e.t}`);
        assert.ok(e.dur > 0 && e.vel > 0 && e.vel <= 1);
        for (const m of e.notes || (e.midi != null ? [e.midi] : [])) assert.ok(m >= 24 && m <= 108, `${id} ${e.inst} ${m}`);
      }
      if (bar % (def.barsPerChord || 1) === 0) assert.ok(a.some((e) => e.inst === "pad"), "pad at chord start");
    }
    assert.ok(differs, id + ": another seed sounds different");
  }
  assert.ok(barEvents("upbeat", 1, 0).some((e) => e.inst === "kick"));
  assert.ok(!barEvents("calm", 1, 0).some((e) => e.inst === "kick"));
});

/* ----------------------------------------------------------- video helpers */

test("video geometry: rotation, centre crop, size cap", () => {
  let g = videoGeometry(1920, 1080);
  assert.deepEqual([g.W, g.H, g.rot], [1920, 1080, 0]);
  g = videoGeometry(1920, 1080, { rotate: 90 });
  assert.deepEqual([g.W, g.H, g.rot], [1080, 1920, 90]);
  g = videoGeometry(1920, 1080, { rotate: -90 });
  assert.equal(g.rot, 270);
  g = videoGeometry(1920, 1080, { aspect: 1 });
  assert.deepEqual([g.cw, g.ch, g.W, g.H], [1080, 1080, 1080, 1080]);
  g = videoGeometry(1920, 1080, { aspect: 9 / 16 });
  assert.ok(near(g.cw, 607.5)); assert.equal(g.ch, 1080); assert.equal(g.W % 2, 0);
  g = videoGeometry(3840, 2160, { maxLong: 1280 });
  assert.deepEqual([g.W, g.H], [1280, 720]);
  g = videoGeometry(1080, 1920, { aspect: 16 / 9, rotate: 0 });
  assert.equal(g.cw, 1080); assert.ok(near(g.ch, 607.5));
  assert.equal(aspectValue("4:5"), 0.8); assert.equal(aspectValue("orig"), null);
});

test("trim stays inside the clip", () => {
  assert.deepEqual(clampTrim(2, 5, 10), [2, 5]);
  assert.deepEqual(clampTrim(-3, 50, 10), [0, 10]);
  assert.deepEqual(clampTrim(6, 4, 10), [6, 6.1]);
  assert.deepEqual(clampTrim(10, 10, 10), [9.9, 10]);
  assert.deepEqual(clampTrim(0, 0, 0), [0, 0]);
  assert.equal(fmtTime(65.25), "1:05.3");
  assert.equal(fmtTime(0), "0:00.0");
});

test("recorder type", () => {
  const chrome = (t) => /^video\/webm/.test(t);
  assert.equal(pickMime(chrome, true), "video/webm;codecs=vp9,opus");
  assert.equal(pickMime(chrome, false), "video/webm;codecs=vp9");
  const safari = (t) => /^video\/mp4/.test(t);
  assert.equal(pickMime(safari, true), "video/mp4;codecs=avc1,mp4a");
  assert.equal(pickMime(() => false, true), "");
  assert.equal(pickMime(() => { throw new Error("x"); }, true), "");
  assert.equal(videoExt("video/webm;codecs=vp9"), "webm");
  assert.equal(videoExt("video/mp4"), "mp4");
});

// Minimal recorder-style WebM: EBML header, Segment of unknown size, Info, Tracks.
function fakeWebm({ withDuration = false, seekHead = false } = {}) {
  const el = (id, data) => [...id, 0x80 | data.length, ...data];
  const info = [...el([0x2a, 0xd7, 0xb1], [0x0f, 0x42, 0x40]), ...el([0x4d, 0x80], [...Buffer.from("test")])];
  if (withDuration) info.push(0x44, 0x89, 0x84, 0x45, 0x9c, 0x40, 0x00);
  return new Uint8Array([
    ...el([0x1a, 0x45, 0xdf, 0xa3], [...el([0x42, 0x82], [...Buffer.from("webm")])]),
    0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
    ...(seekHead ? el([0x11, 0x4d, 0x9b, 0x74], [0xec, 0x80]) : []),
    ...el([0x15, 0x49, 0xa9, 0x66], info),
    ...el([0x16, 0x54, 0xae, 0x6b], [0xae, 0x80]),
    0x1f, 0x43, 0xb6, 0x75, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xe7, 0x81, 0x00,
  ]);
}
function readDuration(b) {
  for (let i = 0; i < b.length - 11; i++) if (b[i] === 0x44 && b[i + 1] === 0x89 && b[i + 2] === 0x88) return new DataView(b.buffer, b.byteOffset + i + 3, 8).getFloat64(0);
  return null;
}

test("WebM duration fix", async () => {
  const src = fakeWebm();
  const out = fixWebmDuration(src, 12345);
  assert.equal(out.length, src.length + 11);
  assert.equal(readDuration(out), 12345);
  // Info size grew by 11, everything after it is intact
  const infoAt = out.indexOf(0x15);
  assert.equal(out[infoAt + 4], 0x80 | (src[infoAt + 4] & 0x7f) + 11);
  assert.deepEqual([...out.slice(-15)], [...src.slice(-15)]);
  const withDur = fakeWebm({ withDuration: true }), withSeek = fakeWebm({ seekHead: true });
  assert.equal(fixWebmDuration(withDur, 5), withDur, "already has a duration");
  assert.equal(fixWebmDuration(withSeek, 5), withSeek, "SeekHead: left alone");
  const junk = new Uint8Array([1, 2, 3, 4, 5]);
  assert.equal(fixWebmDuration(junk, 5), junk);
  assert.equal(fixWebmDuration(new Uint8Array(0), 5).length, 0);
  const blob = await finishRecording([new Blob([src])], "video/webm;codecs=vp9,opus", 2000);
  assert.equal(blob.type, "video/webm");
  assert.equal(readDuration(new Uint8Array(await blob.arrayBuffer())), 2000);
  const mp4 = await finishRecording([new Blob([new Uint8Array([0, 0, 0, 8])])], "video/mp4", 2000);
  assert.equal(mp4.type, "video/mp4"); assert.equal(mp4.size, 4);
});
