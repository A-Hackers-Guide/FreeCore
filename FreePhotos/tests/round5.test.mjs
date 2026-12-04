// Round 5: rule-based smart albums, events & bursts, the timeline index,
// the CSV catalog, and the fast duplicate grouping for big libraries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeRules, matchRules, filterByRules, describeRules, orientationOf, dayStart, RULE_FIELDS } from "../rules.js";
import { detectEvents, burstGroups, timelineIndex, eventTitle, parseEventKey, daysSpanned } from "../events.js";
import { csvCell, catalogCSV, catalogRow, localStamp } from "../catalog.js";
import { groupSimilar } from "../analyze.js";
import { pickTransition, SLIDE_TRANSITIONS, nextTrack } from "../slides.js";

const D = (y, m, d, hh = 12, mi = 0, ss = 0) => new Date(y, m - 1, d, hh, mi, ss).getTime();

/* ----------------------------------------------------------------- rules */

const lib = [
  { id: "a", kind: "image", fav: true, rating: 5, camera: "Phone 8", taken: D(2024, 12, 24), w: 4000, h: 3000, tags: ["Family"], size: 3e6, gps: { lat: 1, lon: 2 } },
  { id: "b", kind: "video", rating: 0, camera: "", taken: D(2023, 6, 1), w: 1920, h: 1080, duration: 75, size: 50e6 },
  { id: "c", kind: "image", rating: 3, flag: "pick", label: "red", camera: "Compact X", taken: D(2023, 12, 2), w: 3000, h: 4000, edited: 1, name: "beach.jpg", path: "Trips/Spain/" },
  { id: "d", kind: "image", rating: 4, camera: "phone 6", taken: D(2022, 1, 5), w: 8000, h: 2000, screenshot: true },
];
const ids = (l) => l.map((i) => i.id).join("");

test("normalizeRules drops bad rules and keeps good ones", () => {
  assert.equal(normalizeRules(null), null);
  assert.equal(normalizeRules({ rules: [{ f: "nope", v: 1 }, { f: "rating", op: "gte", v: "9" }, { f: "camera", v: "" }] }), null);
  const d = normalizeRules({ match: "weird", rules: [{ f: "rating", op: "bogus", v: 4 }, { f: "after", v: "2024-02-30" }, { f: "tag", op: "not", v: " x " }] });
  assert.equal(d.match, "all");
  assert.deepEqual(d.rules, [{ f: "rating", op: "gte", v: "4" }, { f: "tag", op: "not", v: "x" }]);
  assert.ok(RULE_FIELDS.every((f) => f.label && f.ops.length));
});

test("matchRules: all / any, ratings, text, dates, shape, albums", () => {
  const run = (def, ctx) => ids(filterByRules(lib, def, ctx));
  assert.equal(run({ rules: [{ f: "rating", op: "gte", v: "4" }] }), "ad");
  assert.equal(run({ rules: [{ f: "rating", op: "eq", v: "0" }] }), "b");
  assert.equal(run({ rules: [{ f: "camera", op: "has", v: "PHONE" }] }), "ad");
  assert.equal(run({ rules: [{ f: "camera", op: "has", v: "phone" }, { f: "rating", op: "gte", v: "5" }] }), "a");
  assert.equal(run({ match: "any", rules: [{ f: "kind", v: "video" }, { f: "label", v: "red" }] }), "bc");
  assert.equal(run({ rules: [{ f: "month", v: "12" }] }), "ac");
  assert.equal(run({ rules: [{ f: "year", op: "not", v: "2023" }] }), "ad");
  assert.equal(run({ rules: [{ f: "after", v: "2023-06-01" }, { f: "before", v: "2023-12-02" }] }), "bc");
  assert.equal(run({ rules: [{ f: "lastdays", v: "30" }] }, { now: D(2025, 1, 10) }), "a");
  assert.equal(run({ rules: [{ f: "orient", v: "portrait" }] }), "c");
  assert.equal(run({ rules: [{ f: "orient", v: "panorama" }] }), "d");
  assert.equal(run({ rules: [{ f: "tag", op: "has", v: "family" }] }), "a");
  assert.equal(run({ rules: [{ f: "text", op: "has", v: "spain" }] }), "c");
  assert.equal(run({ rules: [{ f: "located", v: "no" }, { f: "kind", v: "image" }] }), "cd");
  assert.equal(run({ rules: [{ f: "flag", v: "none" }] }), "abd");
  assert.equal(run({ rules: [{ f: "edited", v: "yes" }] }), "c");
  assert.equal(run({ rules: [{ f: "screenshot", v: "yes" }] }), "d");
  assert.equal(run({ rules: [{ f: "inalbum", v: "no" }] }, { inAlbum: new Set(["a", "b"]) }), "cd");
  assert.equal(run({ rules: [{ f: "sizemb", op: "gte", v: "10" }] }), "b");
  assert.equal(run({ rules: [{ f: "duration", op: "gte", v: "60" }] }), "b");
  assert.equal(matchRules(lib[0], null), false);
});

test("describeRules, orientation, dayStart", () => {
  assert.equal(describeRules({ rules: [{ f: "rating", op: "gte", v: "4" }, { f: "kind", v: "video" }] }), "Rating at least 4 stars and Type is Video");
  assert.equal(describeRules({ match: "any", rules: [{ f: "lastdays", v: "1" }] }), "Taken in the last 1 day");
  assert.equal(describeRules({}), "No rules");
  assert.equal(orientationOf({ w: 100, h: 100 }), "square");
  assert.equal(orientationOf({ w: 0, h: 100 }), "");
  assert.ok(isNaN(dayStart("2024-13-01")));
  assert.equal(dayStart("2024-03-05"), new Date(2024, 2, 5).getTime());
});

/* ---------------------------------------------------------------- events */

test("detectEvents splits on gaps, keeps big groups, newest first", () => {
  const items = [];
  for (let i = 0; i < 8; i++) items.push({ id: "t" + i, taken: D(2024, 5, 1, 9) + i * 3600000 * 5, gps: { lat: 41.39, lon: 2.17 } }); // 35 h, 5 h gaps
  for (let i = 0; i < 3; i++) items.push({ id: "s" + i, taken: D(2024, 6, 1, 10) + i * 60000 }); // too small
  for (let i = 0; i < 6; i++) items.push({ id: "p" + i, taken: D(2024, 7, 4, 18) + i * 600000 });
  const ev = detectEvents(items, { gapHours: 8, minItems: 6 });
  assert.equal(ev.length, 2);
  assert.equal(ev[0].items[0].id, "p0");
  assert.equal(ev[1].items.length, 8);
  assert.equal(ev[1].days, 2);
  assert.equal(ev[1].place, "41.4,2.2");
  assert.deepEqual(parseEventKey(ev[0].key), { start: ev[0].start, end: ev[0].end });
  assert.equal(parseEventKey("9-3"), null);
  assert.equal(daysSpanned(D(2024, 1, 1, 23), D(2024, 1, 2, 1)), 2);
  assert.match(eventTitle(ev[0], "en-GB"), /2024/);
  assert.match(eventTitle({ start: D(2024, 5, 1), end: D(2024, 5, 3), days: 3 }, "en-GB"), /^1 – 3 May 2024$/);
  assert.match(eventTitle({ start: D(2023, 12, 30), end: D(2024, 1, 2), days: 4 }, "en-GB"), /2023.*2024/);
});

test("burstGroups: close in time and alike", () => {
  const h1 = "ffff0000ffff0000", h2 = "ffff0000ffff0001", far = "0000ffff0000ffff";
  const t = D(2024, 3, 3, 15);
  const items = [
    { id: "a", kind: "image", taken: t, an: { h: h1 } },
    { id: "b", kind: "image", taken: t + 800, an: { h: h2 } },
    { id: "c", kind: "image", taken: t + 1500, an: { h: h1 } },
    { id: "d", kind: "image", taken: t + 2500, an: { h: far } }, // close in time, different picture
    { id: "e", kind: "image", taken: t + 3000, an: { h: far } },
    { id: "f", kind: "image", taken: t + 60000 },
    { id: "v", kind: "video", taken: t + 60500 },
  ];
  const g = burstGroups(items, { seconds: 2, maxDist: 10 });
  assert.deepEqual(g.map((x) => ids(x)), ["abc", "de"]);
});

test("timelineIndex counts years and months, newest first", () => {
  const idx = timelineIndex([{ taken: D(2023, 1, 5) }, { taken: D(2024, 2, 1) }, { taken: D(2024, 2, 9) }, { taken: D(2024, 11, 9) }, { taken: 0 }]);
  assert.deepEqual(idx.map((y) => [y.year, y.count]), [[2024, 3], [2023, 1]]);
  assert.deepEqual(idx[0].months.map((m) => [m.key, m.count]), [["2024-11", 1], ["2024-02", 2]]);
});

/* ---------------------------------------------------------------- catalog */

test("csvCell quotes and defuses formulas", () => {
  assert.equal(csvCell("plain"), "plain");
  assert.equal(csvCell('say "hi", ok'), '"say ""hi"", ok"');
  assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(csvCell("-12.5"), "-12.5");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell("a\nb"), '"a\nb"');
});

test("catalogCSV: header, rows, optional location", () => {
  const it = { id: "x", name: "IMG 1.jpg", kind: "image", taken: D(2024, 1, 2, 3, 4, 5), w: 10, h: 20, size: 99, exif: { fNumber: 2.8, exposure: 0.004, iso: 200, focal: 35, lens: "35mm" }, gps: { lat: 51.5, lon: -0.12 }, rating: 4, tags: ["a", "b"], fav: true };
  const csv = catalogCSV([it], { albumsOf: () => ["Trip"] });
  assert.ok(csv.startsWith("﻿Name,Type,Taken"));
  const row = csv.trim().split("\r\n")[1];
  assert.match(row, /^IMG 1\.jpg,photo,2024-01-02 03:04:05,/);
  assert.match(row, /f\/2\.8,1\/250 s,35,51\.500000,-0\.120000,4,,,yes,a; b,Trip/);
  const noGps = catalogCSV([it], { includeGps: false });
  assert.ok(!noGps.includes("51.5"));
  assert.equal(catalogRow({ kind: "video", duration: 3 }).duration, 3);
  assert.equal(localStamp(0), "");
});

/* ---------------------------------------------------- fast duplicate find */

test("groupSimilar: pigeonhole path matches brute force on a big set", () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed; };
  const hex = (n) => (n >>> 0).toString(16).padStart(8, "0");
  const flip = (h, bits) => { let hi = parseInt(h.slice(0, 8), 16), lo = parseInt(h.slice(8), 16); for (let k = 0; k < bits; k++) { const b = rnd() % 64; if (b < 32) hi ^= 1 << b; else lo ^= 1 << (b - 32); } return hex(hi) + hex(lo); };
  const entries = [];
  for (let i = 0; i < 900; i++) { const base = hex(rnd()) + hex(rnd()); entries.push({ id: "r" + i, hash: base }); if (i % 3 === 0) entries.push({ id: "c" + i, hash: flip(base, 1 + (i % 8)) }); }
  assert.ok(entries.length >= 1200);
  for (const dist of [2, 6, 10]) {
    const fast = groupSimilar(entries, dist).map((g) => g.map((e) => e.id).join(","));
    // brute force reference
    const n = entries.length, parent = [...Array(n).keys()];
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const pop = (x) => { let c = 0; while (x) { c += x & 1; x >>>= 1; } return c; };
    const hd = (a, b) => pop((parseInt(a.slice(0, 8), 16) ^ parseInt(b.slice(0, 8), 16)) >>> 0) + pop((parseInt(a.slice(8), 16) ^ parseInt(b.slice(8), 16)) >>> 0);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (hd(entries[i].hash, entries[j].hash) <= dist) { const a = find(i), b = find(j); if (a !== b) parent[b] = a; }
    const m = new Map();
    for (let i = 0; i < n; i++) { const r = find(i); if (!m.has(r)) m.set(r, []); m.get(r).push(entries[i].id); }
    const slow = [...m.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length).map((g) => g.join(","));
    assert.deepEqual(fast.slice().sort(), slow.slice().sort(), "dist " + dist);
    assert.ok(fast.length > 200);
  }
});

/* ------------------------------------------------------------- slideshow */

test("pickTransition: fixed, random never repeats twice, reduced motion", () => {
  assert.equal(pickTransition("fade", 3), "fade");
  assert.equal(pickTransition("bogus", 0), "fade");
  let prev = "";
  for (let i = 0; i < 40; i++) { const t = pickTransition("random", i, { prev, rnd: () => (i * 0.37) % 1 }); assert.ok(SLIDE_TRANSITIONS.some(([k]) => k === t)); assert.notEqual(t, "random"); assert.notEqual(t, prev); prev = t; }
  assert.equal(pickTransition("kenburns", 1, { reduceMotion: true }), "fade");
  assert.equal(pickTransition("push", 1, { reduceMotion: true }), "fade");
  assert.equal(pickTransition("none", 1, { reduceMotion: true }), "none");
});

test("nextTrack cycles through a playlist, optional shuffle", () => {
  assert.equal(nextTrack(0, 0), -1);
  assert.equal(nextTrack(-1, 3), 0);
  assert.equal(nextTrack(2, 3), 0);
  assert.equal(nextTrack(0, 3), 1);
  const s = nextTrack(1, 4, { shuffle: true, rnd: () => 0.3 });
  assert.ok(s >= 0 && s < 4 && s !== 1);
  assert.equal(nextTrack(0, 1, { shuffle: true }), 0);
});
