// Unit tests for FreeVideo round 5: the video editor timeline, the film diary,
// the subtitle editor, scene detection and the new markers helpers.
// Run: node tests/v5.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "../timeline.js";
import * as D from "../diary.js";
import * as E from "../subedit.js";
import * as SC from "../scenes.js";
import { makeState } from "../state.js";
import { CHANNELS } from "../channels.js";

const fakeStore = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d), set: (k, v) => m.set(k, JSON.stringify(v)), remove: (k) => m.delete(k) }; };
const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

/* ------------------------------------------------------------ timeline */

const clipOf = (dur, extra = {}) => ({ ...T.newClip({ id: "v" + dur, name: "V" + dur, duration: dur }), ...extra });

test("timeline: spans, constant speed and ramps", () => {
  const c = clipOf(10);
  near(T.clipSpan(c), 10);
  near(T.clipSpan({ ...c, speed: 2 }), 5);
  const ramp = { ...c, speed: 1, speedEnd: 3 }; // average 2 -> 5 s
  near(T.clipSpan(ramp), 5);
  near(T.srcOffsetAt(ramp, 0), 0);
  near(T.srcOffsetAt(ramp, 5), 10);
  near(T.rateAt(ramp, 2.5), 2);
  // inverse
  for (const u of [0, 1, 2.5, 4.9]) near(T.outAtSrcOffset(ramp, T.srcOffsetAt(ramp, u)), u);
  near(T.outAtSrcOffset({ ...c, speed: 2 }, 4), 2);
  // speeds are clamped
  near(T.clipSpan({ ...c, speed: 100 }), 10 / T.SPEED_MAX);
});

test("timeline: layout with cuts, crossfades and fades", () => {
  let p = T.newProject({ now: 1 });
  p = T.addClip(p, clipOf(10));
  p = T.addClip(p, clipOf(6, { trans: { type: "crossfade", dur: 1 } }));
  p = T.addClip(p, clipOf(4, { trans: { type: "fade", dur: 2 } }));
  const l = T.layout(p);
  assert.deepEqual(l.map((e) => [e.start, e.end]), [[0, 10], [9, 15], [15, 19]]);
  near(T.totalDuration(p), 19);
  // crossfade: halfway through the overlap both clips show, incoming at 50%
  const f = T.frameAt(p, 9.5);
  assert.equal(f.layers.length, 2);
  near(f.layers[1].alpha, 0.5);
  near(f.layers[1].src, 0.5);
  near(f.audio[0].gain, 0.5);
  near(f.audio[1].gain, 0.5);
  // fade through black: dimmed near the cut on both sides
  near(T.frameAt(p, 14.5).dim, 0.5);
  near(T.frameAt(p, 15.5).dim, 0.5);
  near(T.frameAt(p, 12).dim, 1);
  // transitions are limited to half the shorter clip
  const q = T.addClip(T.addClip(T.newProject(), clipOf(1)), clipOf(1, { trans: { type: "crossfade", dur: 5 } }));
  near(T.layout(q)[1].ov, 0.5);
  // wipe reports the revealed fraction instead of alpha
  const w = T.addClip(T.addClip(T.newProject(), clipOf(4)), clipOf(4, { trans: { type: "wipe", dur: 2 } }));
  const fw = T.frameAt(w, 3);
  near(fw.layers[1].wipe, 0.5);
  assert.equal(fw.layers[1].alpha, 1);
});

test("timeline: locate, split, trim, move, duplicate, remove", () => {
  let p = T.addClip(T.addClip(T.newProject(), clipOf(10)), clipOf(8));
  const loc = T.locate(p, 12);
  assert.equal(loc.i, 1); near(loc.u, 2);
  assert.equal(T.locate(T.newProject(), 0), null);
  // split
  const s = T.splitAt(p, 4);
  assert.equal(s.clips.length, 3);
  near(s.clips[0].out, 4); near(s.clips[1].in, 4);
  near(T.totalDuration(s), 18);
  assert.notEqual(s.clips[0].id, s.clips[1].id);
  assert.equal(p.clips.length, 2, "original untouched");
  // too close to an edge: no split
  assert.equal(T.splitAt(p, 0.05).clips.length, 2);
  // splitting a ramp keeps the speed continuous
  const r = T.addClip(T.newProject(), clipOf(10, { speed: 1, speedEnd: 3 }));
  const rs = T.splitAt(r, 2.5);
  near(rs.clips[0].speedEnd, 2); near(rs.clips[1].speed, 2); near(rs.clips[1].speedEnd, 3);
  near(T.totalDuration(rs), 5, 1e-2);
  // trim
  const t = T.trimClip(p, p.clips[0].id, { in: 2, out: 7 });
  near(t.clips[0].in, 2); near(t.clips[0].out, 7);
  const t2 = T.trimClip(p, p.clips[0].id, { in: 9.99 });
  assert.ok(t2.clips[0].out - t2.clips[0].in >= T.MIN_CLIP - 1e-9);
  const t3 = T.trimClip(p, p.clips[0].id, { out: 50 });
  near(t3.clips[0].out, 10);
  // move / duplicate / remove
  const m = T.moveClip(p, p.clips[1].id, 0);
  assert.equal(m.clips[0].srcDur, 8);
  const d = T.duplicateClip(p, p.clips[0].id);
  assert.equal(d.clips.length, 3); assert.equal(d.clips[1].src, d.clips[0].src);
  assert.equal(T.removeClip(p, p.clips[0].id).clips.length, 1);
  // setClip clamps
  const sc = T.setClip(p, p.clips[0].id, { speed: 9, vol: -1, trans: { type: "nope", dur: 99 } });
  assert.equal(sc.clips[0].speed, T.SPEED_MAX); assert.equal(sc.clips[0].vol, 0);
  assert.equal(sc.clips[0].trans.type, "cut"); assert.equal(sc.clips[0].trans.dur, 5);
});

test("timeline: titles fade in and out", () => {
  let p = T.addTitle(T.newProject(), { text: "Hello", start: 2, dur: 4, style: "lower" });
  p = T.addTitle(p, { text: "First", start: 0, dur: 1 });
  assert.equal(p.titles[0].text, "First", "sorted by start");
  assert.equal(T.titlesAt(p, 1.5).length, 0);
  const a = T.titlesAt(p, 2.2);
  assert.equal(a.length, 1); near(a[0].alpha, 0.5);
  near(T.titlesAt(p, 4).find((x) => x.title.text === "Hello").alpha, 1);
  const id = p.titles[1].id;
  p = T.updateTitle(p, id, { text: "Bye", style: "bad", color: "red" });
  assert.equal(p.titles[1].text, "Bye"); assert.equal(p.titles[1].style, "lower"); assert.equal(p.titles[1].color, "#ffffff");
  assert.equal(T.removeTitle(p, id).titles.length, 1);
});

test("timeline: music ducking and smoothing", () => {
  const m = { vol: 0.8, duck: 0.25, fade: 2 };
  near(T.musicTarget(m, 0, 10, 60), 0.8);
  near(T.musicTarget(m, 0.2, 10, 60), 0.2);
  near(T.musicTarget(m, 0, 1, 60), 0.4, 1e-9); // fade-in
  near(T.musicTarget(m, 0, 59, 60), 0.4, 1e-9); // fade-out
  assert.equal(T.musicTarget(null, 0, 1, 2), 0);
  // ducking is quick, recovery slow
  const down = T.approach(1, 0, 0.1), up = T.approach(0, 1, 0.1);
  assert.ok(1 - down > up);
  near(T.musicSrcAt({ srcDur: 30 }, 75), 15);
  const p = T.setMusic(T.newProject(), { src: "m1", name: "Song", srcDur: 100, vol: 2, duck: -1 });
  assert.equal(p.music.vol, 1); assert.equal(p.music.duck, 0);
  assert.deepEqual(T.projectSources(T.addClip(p, clipOf(3))), ["v3", "m1"]);
});

test("timeline: sanitize old/hand-edited projects and the project store", () => {
  const raw = { id: "edX", name: "Trip", w: 999, h: 1, fps: 7, clips: [{ src: "a", srcDur: 5, in: 4.99, out: 1, speed: 0, trans: { type: "zzz" } }, { nosrc: true }],
    titles: [{ id: "tKeep", text: "Hi", start: 1, dur: 2 }, { text: null }], music: { src: "m", vol: 5 } };
  const p = T.sanitizeProject(raw, 100);
  assert.equal(p.id, "edX"); assert.equal(p.w, 1280); assert.equal(p.fps, 30);
  assert.equal(p.clips.length, 1);
  assert.ok(p.clips[0].out - p.clips[0].in >= T.MIN_CLIP - 1e-9);
  assert.equal(p.clips[0].speed, T.SPEED_MIN); assert.equal(p.clips[0].trans.type, "cut");
  assert.equal(p.titles.length, 1); assert.equal(p.titles[0].id, "tKeep");
  assert.equal(p.music.vol, 1);
  assert.equal(T.sanitizeProject(null), null);
  let t = 1000;
  const store = T.makeProjects(fakeStore(), () => t);
  const a = store.save(T.newProject({ name: "A" }));
  t = 2000;
  store.save(T.newProject({ name: "B" }));
  assert.deepEqual(store.list().map((x) => x.name), ["B", "A"]);
  assert.equal(store.get(a.id).name, "A");
  store.remove(a.id);
  assert.equal(store.list().length, 1);
});

/* --------------------------------------------------------------- diary */

test("diary: logging, rewatches, auto-log once per day, edit and remove", () => {
  let t = new Date(2026, 11, 3, 20).getTime();
  const d = D.makeDiary(fakeStore(), () => t);
  const e1 = d.add({ key: "archive:x", source: "archive", vid: "x", title: "Nosferatu", year: "1922", date: "2026-11-01", rating: 9, tags: "Horror, silent, horror" });
  assert.equal(e1.rewatch, false);
  assert.deepEqual(e1.tags, ["horror", "silent"]);
  const e2 = d.add({ key: "archive:x", title: "Nosferatu", date: "2026-12-01", rating: 8 });
  assert.equal(e2.rewatch, true);
  assert.equal(d.count("archive:x"), 2);
  assert.equal(d.last("archive:x").date, "2026-12-01");
  assert.equal(D.watchedTimes(2), "Watched twice");
  // auto-log only once a day
  assert.ok(d.autoLog({ key: "nasa:y", title: "Apollo 11" }));
  assert.equal(d.autoLog({ key: "nasa:y", title: "Apollo 11" }), null);
  t += 86400000;
  assert.ok(d.autoLog({ key: "nasa:y", title: "Apollo 11" }));
  assert.equal(d.list()[0].auto, true);
  // edit
  const up = d.update(e1.id, { rating: 15, review: "Great", date: "bad" });
  assert.equal(up.rating, 10); assert.equal(up.review, "Great"); assert.equal(up.date, "2026-11-01");
  d.remove(e1.id);
  assert.equal(d.count("archive:x"), 1);
  // invalid input still gives a sane entry
  const e3 = d.add({ title: "", rating: "x", poster: "blob:abc" });
  assert.equal(e3.title, "Untitled"); assert.equal(e3.rating, 0); assert.equal(e3.poster, "");
  // list sorted newest date first
  const dates = d.list().map((e) => e.date);
  assert.deepEqual(dates, dates.slice().sort().reverse());
});

test("diary: stars and yearly stats", () => {
  assert.equal(D.stars(7), "★★★½");
  assert.equal(D.stars(10), "★★★★★");
  assert.equal(D.stars(0), "");
  assert.match(D.ratingLabel(7), /3\.5\/5/);
  const E1 = (date, extra) => ({ id: date + Math.random(), key: extra.key || date, title: extra.title || date, date, rating: 0, tags: [], ...extra });
  const entries = [
    E1("2026-01-05", { key: "a", rating: 8, source: "archive", year: "1931", liked: true, tags: ["noir"] }),
    E1("2026-01-06", { key: "a", rating: 10, rewatch: true, source: "archive", year: "1931", review: "Even better" }),
    E1("2026-01-07", { key: "b", rating: 4, source: "nasa", year: "1969" }),
    E1("2026-03-01", { key: "c", source: "local" }),
    E1("2025-12-31", { key: "z", rating: 2 }),
  ];
  const s = D.diaryStats(entries, 2026);
  assert.equal(s.count, 4); assert.equal(s.titles, 3); assert.equal(s.rewatches, 1);
  assert.equal(s.rated, 3); near(s.avg, 7.3, 0.051);
  assert.equal(s.byMonth[0], 3); assert.equal(s.byMonth[2], 1); assert.equal(s.busiestMonth, 0);
  assert.equal(s.longestStreak, 3);
  assert.equal(s.byDecade[1930], 2); assert.equal(s.bySource.archive, 2);
  assert.equal(s.topRated[0].key, "a"); assert.equal(s.topRated[0].best, 10);
  assert.equal(s.mostWatched[0].n, 2);
  assert.equal(s.hist[9], 1); assert.equal(s.reviews, 1); assert.equal(s.liked, 1);
  assert.deepEqual(s.topTags, [["noir", 1]]);
  assert.equal(D.diaryStats(entries, 0).count, 5);
  assert.deepEqual(D.yearsOf(entries), [2026, 2025]);
  const months = D.byMonth(entries.slice().sort((a, b) => (a.date < b.date ? 1 : -1)));
  assert.deepEqual(months.map((m) => m.month), ["2026-03", "2026-01", "2025-12"]);
  assert.equal(D.diaryStats([], 2026).busiestMonth, -1);
});

test("diary: Letterboxd CSV export and import round trip", () => {
  const entries = [{ title: 'The "Big" Sleep, part 1', year: "1946", rating: 7, date: "2026-02-02", rewatch: true, tags: ["noir", "bogart"], review: "Line one\nline two" }];
  const csv = D.toCSV(entries);
  assert.match(csv, /^Title,Year,Rating,WatchedDate,Rewatch,Tags,Review\n/);
  assert.match(csv, /"The ""Big"" Sleep, part 1",1946,3\.5,2026-02-02,true,"noir, bogart","Line one\nline two"/);
  const back = D.fromCSV(csv);
  assert.equal(back.length, 1);
  assert.equal(back[0].title, entries[0].title); assert.equal(back[0].rating, 7); assert.equal(back[0].review, entries[0].review);
  assert.equal(back[0].rewatch, true); assert.equal(back[0].date, "2026-02-02");
  // Letterboxd's own diary.csv column names
  const lb = D.fromCSV("Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\r\n2026-01-02,Metropolis,1927,https://boxd.it/x,4.5,,silent,2026-01-01\r\n");
  assert.equal(lb[0].title, "Metropolis"); assert.equal(lb[0].rating, 9); assert.equal(lb[0].date, "2026-01-01");
  assert.deepEqual(D.fromCSV("nothing"), []);
  const d = D.makeDiary(fakeStore(), () => 5);
  assert.equal(d.merge(back), 1);
  assert.equal(d.merge(back), 0, "duplicates skipped");
});

test("diary lives in each profile's state", () => {
  const s = makeState(fakeStore(), () => 1);
  assert.ok(s.diary);
  s.diary.add({ key: "k", title: "T" });
  assert.equal(s.diary.list().length, 1);
});

/* ------------------------------------------------------ subtitle editor */

test("subtitle editor: SRT / VTT writers and parsing back", () => {
  const cues = [{ start: 3.5, end: 5, text: "Second" }, { start: 0.25, end: 2, text: "First --> line\n\n\ntwo" }, { start: 6, end: 7, text: "" }];
  const srt = E.toSRT(cues);
  assert.equal(srt, "1\n00:00:00,250 --> 00:00:02,000\nFirst → line\ntwo\n\n2\n00:00:03,500 --> 00:00:05,000\nSecond\n");
  const vtt = E.toVTT(cues, { header: "Made in FreeVideo" });
  assert.match(vtt, /^WEBVTT - Made in FreeVideo\n\n00:00:00\.250 --> 00:00:02\.000\nFirst → line\ntwo\n/);
  assert.equal(E.srtTime(3661.0049), "01:01:01,005");
  const back = E.fromText(srt, "x.srt");
  assert.equal(back.length, 2); near(back[1].start, 3.5); assert.equal(back[0].text, "First → line\ntwo");
  const back2 = E.fromText(vtt, "x.vtt");
  assert.deepEqual(back2.map((c) => c.text), back.map((c) => c.text));
});

test("subtitle editor: insert, edit, split, merge, shift, retime, overlaps, tap", () => {
  let cues = [{ start: 0, end: 2, text: "A" }, { start: 3, end: 5, text: "B" }];
  let r = E.insertCue(cues, 2.2, "new");
  assert.equal(r.index, 1); near(r.cues[1].end, 3, 1e-9);
  r = E.setCue(r.cues, 1, { start: 10 });
  assert.equal(r.cues[r.index].text, "new"); assert.equal(r.index, 2);
  assert.ok(r.cues[r.index].end > 10);
  const sp = E.splitCue([{ start: 0, end: 4, text: "one two three four" }], 0);
  assert.deepEqual(sp.map((c) => c.text), ["one two", "three four"]);
  near(sp[0].end, sp[1].start);
  const sp2 = E.splitCue([{ start: 0, end: 4, text: "line1\nline2" }], 0);
  assert.deepEqual(sp2.map((c) => c.text), ["line1", "line2"]);
  const mg = E.mergeCues(cues, 0);
  assert.equal(mg.length, 1); assert.equal(mg[0].text, "A\nB"); near(mg[0].end, 5);
  assert.equal(E.mergeCues(cues, 1).length, 2, "last cue has nothing to merge with");
  const sh = E.shiftCues(cues, -1);
  near(sh[0].start, 0); near(sh[1].start, 2);
  near(E.shiftCues(cues, 1, 1)[0].start, 0);
  const rt = E.retime(cues, 0, 1, 1, 7); // stretch x2 and offset 1
  near(rt[0].start, 1); near(rt[1].start, 7); near(rt[1].end, 11);
  const fx = E.fixOverlaps([{ start: 0, end: 4, text: "x" }, { start: 3, end: 5, text: "y" }]);
  near(fx[0].end, 2.96);
  assert.deepEqual(E.lint([{ start: 0, end: 4, text: "x" }, { start: 3, end: 3.2, text: "this is far too much text" }, { start: 5, end: 6, text: " " }]).map((x) => x.kind), ["overlap", "fast", "empty"]);
  // tap to time: start, then end
  let tp = E.tap(cues, 6);
  assert.equal(tp.open, 2);
  tp = E.tap(tp.cues, 6.1, tp.open);
  assert.equal(tp.open, -1);
  near(tp.cues[2].end, 6 + E.MIN_CUE);
  assert.equal(E.cueIndexAt(cues, 4), 1); assert.equal(E.cueIndexAt(cues, 2.5), -1);
  assert.equal(E.cps({ start: 0, end: 2, text: "abcd" }), 2);
});

/* -------------------------------------------------------------- scenes */

test("scenes: frame diff, detection, chapters, sampling, contact sheet", () => {
  const frame = (r, g, b, n = 16) => { const a = new Uint8ClampedArray(n * 4); for (let i = 0; i < a.length; i += 4) { a[i] = r; a[i + 1] = g; a[i + 2] = b; a[i + 3] = 255; } return a; };
  assert.equal(SC.frameDiff(frame(10, 10, 10), frame(10, 10, 10)), 0);
  assert.ok(SC.frameDiff(frame(0, 0, 0), frame(255, 255, 255)) > 0.9);
  assert.ok(SC.frameDiff(frame(100, 100, 100), frame(110, 100, 100)) < 0.1);
  assert.equal(SC.frameDiff(frame(1, 1, 1, 4), frame(1, 1, 1, 8)), 0);
  const times = Array.from({ length: 120 }, (_, i) => i);
  const diffs = times.map((t) => (t === 30 || t === 31 ? 0.6 : t === 80 ? 0.9 : t === 85 ? 0.5 : 0.02));
  const cuts = SC.detectScenes(diffs, times, { minGap: 10 });
  assert.deepEqual(cuts.map((c) => c.t), [30, 80], "85 is too close to 80; 31 isn't a fresh peak");
  const ch = SC.scenesToChapters(cuts, 120);
  assert.deepEqual(ch, [{ start: 0, title: "Scene 1" }, { start: 30, title: "Scene 2" }, { start: 80, title: "Scene 3" }]);
  assert.equal(SC.scenesToChapters([0.5, 119.5], 120).length, 1);
  assert.equal(SC.samplePlan(10, { step: 2 }).length, 5);
  assert.ok(SC.samplePlan(36000, { maxSamples: 900 }).length <= 901);
  assert.deepEqual(SC.samplePlan(0), []);
  const g = SC.sheetGrid(9);
  assert.equal(g.cols, 3); assert.equal(g.rows, 3); assert.equal(g.ch, 180);
});

/* -------------------------------------------------- markers & channels */

test("markers: thumbnails, rename and replace", () => {
  const s = makeState(fakeStore(), () => 1);
  s.marks.addMarker("k", 10, "Fight", "data:image/jpeg;base64,AAAA");
  s.marks.addMarker("k", 20, "", "javascript:alert(1)");
  assert.equal(s.marks.markers("k")[0].thumb, "data:image/jpeg;base64,AAAA");
  assert.equal(s.marks.markers("k")[1].thumb, undefined);
  s.marks.renameMarker("k", 20, "Ending");
  assert.equal(s.marks.markers("k")[1].title, "Ending");
  const l = s.marks.setMarkers("k", [{ start: 5, title: "B" }, { start: 1, title: "A" }, { start: 1.2, title: "dup" }, { start: -3 }]);
  assert.deepEqual(l.map((m) => m.title), ["A", "B"]);
  assert.deepEqual(s.marks.setMarkers("k", []), []);
  assert.deepEqual(s.marks.markers("k"), []);
});

test("live TV: the newsreel channel is in the line-up", () => {
  const ch = CHANNELS.find((c) => c.id === "newsreel");
  assert.ok(ch && ch.items.length >= 10 && ch.length > 3600);
  assert.ok(!ch.kids);
});

/* ------------------------------------- normaliser, 360 maths, festival */

import { normGainStep, NORM_MAX, NORM_MIN } from "../fx.js";
import { viewDir, dirToUV, looks360, clampPitch } from "../vr360.js";
import { PROGRAMMES, programmesFor } from "../sources/festival.js";
import { CHANNEL_DATA } from "../channeldata.js";

test("loudness normaliser: rides the gain towards the target", () => {
  assert.equal(normGainStep(1, 0, 1), 1, "silence leaves it alone");
  const up = normGainStep(1, 0.02, 1); // quiet: target 5x, capped
  assert.ok(up > 1 && up < NORM_MAX);
  let g = 1;
  for (let i = 0; i < 200; i++) g = normGainStep(g, 0.4, 0.2); // loud
  near(g, 0.25 < NORM_MIN ? NORM_MIN : 0.25, 1e-3);
  // turning down is faster than turning up
  assert.ok(1 - normGainStep(1, 0.2, 0.5) > normGainStep(1, 0.05, 0.5) - 1);
});

test("360 view maths", () => {
  near(dirToUV(viewDir(0, 0))[0], 0.5); near(dirToUV(viewDir(0, 0))[1], 0.5);
  near(dirToUV(viewDir(90, 0))[0], 0.75);
  near(dirToUV(viewDir(-90, 0))[0], 0.25);
  near(dirToUV(viewDir(0, 89.999))[1], 0, 1e-3);
  assert.equal(clampPitch(120), 89);
  assert.ok(looks360(3840, 1920)); assert.ok(looks360(1920, 1080, "beach_360.mp4")); assert.ok(!looks360(1920, 1080, "holiday.mp4"));
});

test("festival programmes: original notes for films the channels already verified", () => {
  const known = new Set(CHANNEL_DATA.flatMap((c) => c.items.map((i) => i[0])));
  const ids = new Set();
  for (const p of PROGRAMMES) {
    assert.ok(p.blurb.length > 80 && p.ids.length >= 5, p.id);
    assert.ok(!ids.has(p.id)); ids.add(p.id);
    for (const id of p.ids) { assert.ok(known.has(id), id + " is a checked identifier"); assert.ok(p.notes[id] && p.notes[id].length > 20, id + " has a note"); }
  }
  assert.ok(programmesFor({ kids: true }).every((p) => p.kids));
  assert.ok(programmesFor({ kids: true }).length >= 2);
});
