// Unit tests for FreeVideo round 9: the Tonight picker and "what fits my
// time", smart groups of your own videos, watch insights, the Bookmarks page,
// the download queue, the captions & audio quick menu helpers and per-profile
// source limits. Network responses are mocked.
// Run: node --test tests/v9.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { LENGTHS, MOODS, tonightSpecs, pickTonight, tonightExclude, seededRandom, minutesUntil, fitCandidates, fitToTime } from "../tonight.js";
import { yearOf, lengthBand, groupLocal, groupNextUp, groupProgress } from "../groups.js";
import { insights, addHourly, peakWindow, longestStreak, partOfDay } from "../insights.js";
import { splitKey, bookmarkPath, collectBookmarks, bookmarkCount } from "../bookmarks.js";
import { makeDlQueue, queueFits, clampParallel } from "../dlqueue.js";
import { stepSubSize, atSizeEnd, nextSubPos, nextSubBg, sizeLabel, audioChoices, isDescribedTrack } from "../quick.js";
import { ALLOW_SOURCES, cleanSources, sourceAllowed, sourcesFromTicks, sourcesSummary, routeSource, isLimited } from "../allow.js";
import { makeState } from "../state.js";
import { routeHref } from "../safe.js";
import * as archive from "../sources/archive.js";

const memStore = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d), set: (k, v) => m.set(k, JSON.stringify(v)), m }; };

/* ------------------------------------------------------------- tonight */

test("tonight: every mood and length has a plan; family / Kids keep only all-ages searches", () => {
  for (const mood of Object.keys(MOODS)) for (const length of Object.keys(LENGTHS)) {
    const p = tonightSpecs({ mood, length }, { seed: 7 });
    assert.ok(p.specs.length > 0, `${mood}/${length}`);
    assert.ok(p.specs.every((s) => ["archive", "nasa", "commons"].includes(s.source)));
    const k = tonightSpecs({ mood, length }, { kids: true, seed: 7 });
    assert.ok(k.family && k.specs.length > 0 && k.specs.every((s) => s.family), `kids ${mood}/${length}`);
  }
  assert.deepEqual(tonightSpecs({ mood: "thrill", length: "long", who: "family" }).specs.every((s) => s.family), true);
  // Surprise is deterministic for a seed and resolves to a real mood.
  const a = tonightSpecs({ mood: "surprise" }, { seed: 42 }), b = tonightSpecs({ mood: "surprise" }, { seed: 42 });
  assert.equal(a.mood, b.mood);
  assert.notEqual(a.mood, "surprise");
  // Unknown answers fall back; a source the profile can't use is dropped.
  assert.equal(tonightSpecs({ mood: "x", length: "y" }, { seed: 1 }).length, "long");
  const noNasa = tonightSpecs({ mood: "wonder", length: "short" }, { allowed: (s) => s !== "nasa" });
  assert.ok(noNasa.specs.length && noNasa.specs.every((s) => s.source !== "nasa"));
  assert.deepEqual(tonightSpecs({ mood: "laugh" }, { allowed: () => false }).specs, []);
});

test("tonight: the searches never contain anything from your own data", () => {
  const all = [];
  for (const mood of Object.keys(MOODS)) for (const length of Object.keys(LENGTHS)) for (const kids of [false, true]) all.push(...tonightSpecs({ mood, length }, { kids, seed: 3 }).specs);
  assert.ok(all.every((s) => Object.keys(s).every((k) => ["source", "collection", "q", "extra", "family"].includes(k))));
});

test("tonight: pick leaves out watched / disliked / skipped and prefers known fitting lengths", () => {
  const cards = [
    { source: "archive", id: "a", runtime: 5400 }, { source: "archive", id: "b", runtime: 600 },
    { source: "archive", id: "c", runtime: 0 }, { source: "archive", id: "d", runtime: 6000 },
    { source: "archive", id: "e", runtime: 7000 }, { source: "archive", id: "f", runtime: 6600 },
  ];
  const ex = tonightExclude({ watched: { "archive:a": 1, "local:x#2": 1 }, ratings: { "archive:d": -1, "archive:e": 1 }, skipped: ["archive:f"] });
  assert.deepEqual([...ex].sort(), ["archive:a", "archive:d", "archive:f", "local:x"]);
  for (let seed = 1; seed < 40; seed++) {
    const p = pickTonight(cards, { length: "long", exclude: ex, seed });
    assert.ok(["c", "e"].includes(p.id), "only fitting (e) or unknown-length (c) cards: got " + p.id);
  }
  // With three fitting cards known, unknown lengths are left out.
  const many = [...cards, { source: "nasa", id: "g", runtime: 4000 }, { source: "nasa", id: "h", runtime: 3900 }];
  for (let seed = 1; seed < 30; seed++) assert.notEqual(pickTonight(many, { length: "long", exclude: ex, seed }).id, "c");
  assert.equal(pickTonight([], {}), null);
  assert.equal(pickTonight([{ source: "archive", id: "a" }], { exclude: new Set(["archive:a"]) }), null);
  assert.equal(pickTonight(cards, { seed: 5 }).id, pickTonight(cards, { seed: 5 }).id, "same seed, same pick");
  const r = seededRandom(9); for (let i = 0; i < 100; i++) { const x = r(); assert.ok(x >= 0 && x < 1); }
});

test("tonight: a pick from mocked archive search results (no real network)", async () => {
  const real = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (u) => {
    urls.push(String(u));
    const body = JSON.stringify({ response: { numFound: 3, docs: [
      { identifier: "funny_short", title: "Funny short", runtime: "8:30", year: "1934" },
      { identifier: "long_feature", title: "Long feature", runtime: "1:32:00", year: "1940" },
      { identifier: "seen_it", title: "Seen it", runtime: "9:00" },
    ] } });
    return { status: 200, ok: true, headers: { get: () => null }, text: async () => body, json: async () => JSON.parse(body) };
  };
  try {
    Object.defineProperty(globalThis.navigator, "onLine", { value: true, configurable: true });
    const plan = tonightSpecs({ mood: "laugh", length: "short" }, { seed: 2 });
    const spec = plan.specs[0];
    const res = await archive.search({ collection: spec.collection, extra: spec.extra, rows: 50 });
    assert.ok(urls[0].startsWith("https://archive.org/advancedsearch.php?"));
    assert.ok(decodeURIComponent(urls[0]).includes("collection:(" + spec.collection + ")"));
    const pick = pickTonight(res.items, { length: "short", exclude: tonightExclude({ watched: { "archive:seen_it": 1 } }), seed: 3 });
    assert.equal(pick.id, "funny_short");
  } finally { globalThis.fetch = real; }
});

test("fit my time: minutes until bedtime, candidates and the best fill", () => {
  const now = new Date(2026, 11, 4, 21, 15);
  assert.equal(minutesUntil("22:30", now), 75);
  assert.equal(minutesUntil("01:00", now), 225, "after midnight");
  assert.equal(minutesUntil("21:15", now), 1440);
  assert.equal(minutesUntil("25:00", now), 0);
  assert.equal(minutesUntil("", now), 0);
  const t = now.getTime();
  const cands = fitCandidates({
    resume: [{ key: "archive:film", source: "archive", id: "film", title: "Film", pos: 3000, dur: 5400, at: t - 3600e3 },
      { key: "nasa:old", source: "nasa", id: "old", pos: 10, dur: 600, at: t - 200 * 86400e3 }],
    later: [{ source: "local", id: "L1", title: "Saved" }, { source: "archive", id: "x", title: "No length" }, { source: "commons", id: "c", title: "Known", runtime: 900 }],
    localRecs: [{ id: "L1", duration: 1200, added: 1 }, { id: "L2", title: "New", duration: 1500, added: 2 }, { id: "L3", duration: 600, added: 3 }],
    watched: { "local:L3": 1 }, now: t,
  });
  const by = Object.fromEntries(cands.map((c) => [c.key, c]));
  assert.equal(by["archive:film"].sec, 2400);
  assert.equal(by["archive:film"].prio, 3);
  assert.ok(!by["nasa:old"], "stale resume left out");
  assert.equal(by["local:L1"].prio, 2, "Watch later wins over unwatched");
  assert.ok(!by["archive:x"] && !by["local:L3"]);
  assert.equal(by["commons:c"].sec, 900);
  const kidsOnly = fitCandidates({ localRecs: [{ id: "L2", duration: 1500 }], allowed: (s) => s !== "local" });
  assert.equal(kidsOnly.length, 0);

  const fit = fitToTime(cands, 75 * 60);
  assert.ok(fit.total <= 75 * 60);
  assert.equal(fit.items[0].key, "archive:film", "finish what you started first");
  assert.equal(fit.total, 4500, "40 + 20 + 15 minutes fill 75 exactly");
  // Knapsack beats greedy: 50 + 25 fills 75 exactly where 60 alone wouldn't.
  const k = fitToTime([{ key: "a", sec: 3600 }, { key: "b", sec: 3000 }, { key: "c", sec: 1500 }], 75 * 60);
  assert.deepEqual(k.items.map((x) => x.key).sort(), ["b", "c"]);
  assert.equal(k.left, 0);
  assert.deepEqual(fitToTime([{ key: "a", sec: 9000 }], 3600).items, []);
  assert.deepEqual(fitToTime([], 0), { items: [], total: 0, left: 0 });
});

/* ------------------------------------------------------- smart groups */

test("groups: year from .nfo, file / folder name, then file date; lengths in bands", () => {
  assert.deepEqual(yearOf({ nfo: { year: "1968" }, name: "x 1999.mp4" }, 2026), { year: 1968, from: "nfo" });
  assert.deepEqual(yearOf({ name: "Trip (1998).mp4" }, 2026), { year: 1998, from: "name" });
  assert.deepEqual(yearOf({ name: "2019-07-04 beach.mov" }, 2026), { year: 2019, from: "name" });
  assert.deepEqual(yearOf({ name: "movie.2160p.1080p.mkv", folder: "Holidays/Summer 2003" }, 2026), { year: 2003, from: "name" }, "2160 / 1080 aren't years");
  assert.equal(yearOf({ name: "clip.mp4", lastModified: new Date(2011, 5, 1).getTime() }, 2026).year, 2011);
  assert.equal(yearOf({ name: "clip.mp4" }, 2026), null);
  assert.equal(lengthBand(0), null);
  assert.equal(lengthBand(120).id, "clip");
  assert.equal(lengthBand(25 * 60).id, "episode");
  assert.equal(lengthBand(100 * 60).id, "film");
  assert.equal(lengthBand(4 * 3600).id, "epic");
});

const recs = [
  { id: "1", name: "Lecture 10.mp4", folder: "Courses/Physics", duration: 3000 },
  { id: "2", name: "Lecture 2.mp4", folder: "Courses/Physics", duration: 2900 },
  { id: "3", name: "Lecture 1.mp4", folder: "Courses/Physics", duration: 3100 },
  { id: "4", name: "Beach (2019).mp4", folder: "Home", duration: 90 },
  { id: "5", name: "loose.webm", folder: "", duration: 0 },
];

test("groups: by folder (natural order), by year and by length", () => {
  const f = groupLocal(recs, "folder");
  assert.deepEqual(f.map((g) => g.title), ["Home", "Physics", "Not in a folder"]);
  const phys = f.find((g) => g.title === "Physics");
  assert.deepEqual(phys.items.map((r) => r.id), ["3", "2", "1"], "Lecture 1, 2, 10");
  assert.equal(phys.total, 9000);
  assert.equal(phys.desc, "Courses/Physics");
  const y = groupLocal(recs, "year", { nowYear: 2026 });
  assert.equal(y[0].title, "2019");
  assert.equal(y[y.length - 1].title, "Unknown year");
  const l = groupLocal(recs, "length");
  assert.deepEqual(l.map((g) => g.id), ["clip", "episode", "unknown"]);
  assert.deepEqual(groupLocal([], "folder"), []);
});

test("groups: next up resumes, then continues after the last watched", () => {
  const items = groupLocal(recs, "folder").find((g) => g.title === "Physics").items; // 3, 2, 1
  const st = (m) => (r) => m[r.id] || {};
  assert.equal(groupNextUp(items, st({})).rec.id, "3");
  assert.equal(groupNextUp(items, st({ 3: { watched: true } })).rec.id, "2");
  const r = groupNextUp(items, st({ 3: { watched: true }, 1: { pos: 100, at: 5 } }));
  assert.equal(r.rec.id, "1"); assert.equal(r.resume, true);
  assert.equal(groupNextUp(items, st({ 2: { watched: true } })).rec.id, "1", "after the last watched one");
  assert.equal(groupNextUp(items, st({ 1: { watched: true } })).rec.id, "3", "wraps to the first unwatched");
  assert.equal(groupNextUp(items, st({ 1: { watched: true }, 2: { watched: true }, 3: { watched: true } })), null);
  assert.deepEqual(groupProgress(items, st({ 1: { watched: true } })), { watched: 1, total: 3, done: false });
});

/* ------------------------------------------------------------ insights */

test("insights: hours and weekdays are recorded by the stats and read back", () => {
  const store = memStore();
  let t = new Date(2026, 11, 4, 20, 30).getTime(); // a Friday, 8:30 pm
  const S = makeState(store, () => t);
  S.stats.addWatch("archive", 300);
  S.stats.addWatch("archive", 300);
  t = new Date(2026, 11, 5, 21, 10).getTime(); // Saturday 9 pm
  S.stats.addWatch("nasa", 600);
  S.stats.addSession(); S.stats.addSession(); S.stats.addFinished();
  const raw = S.stats.raw();
  assert.equal(raw.hours[20], 600);
  assert.equal(raw.hours[21], 600);
  assert.equal(raw.wdays[5], 600);
  assert.equal(raw.wdays[6], 600);
  const ins = insights(raw, { plays: [{ title: "Again", sec: 500, n: 3 }, { title: "Once", sec: 900, n: 1 }] });
  assert.equal(ins.total, 1200);
  assert.equal(ins.activeDays, 2);
  assert.equal(ins.avgSession, 600);
  assert.equal(ins.completion, 0.5);
  assert.equal(ins.longest, 2);
  assert.ok(ins.peak.from >= 18 && ins.peak.from <= 20);
  assert.ok(ins.lines.some((l) => /evening|late at night/.test(l)));
  assert.ok(ins.lines.some((l) => /Most rewatched: “Again” \(3 times\)/.test(l)));
  assert.deepEqual(ins.sources.map((x) => x[1]), [600, 600]);
});

test("insights: old stats without hours, junk values and empty data don't break", () => {
  const ins = insights({ days: { "2026-01-01": 100 }, sources: {}, finished: 0, sessions: 0 });
  assert.equal(ins.hasHours, false);
  assert.equal(ins.peak, null);
  assert.equal(insights({}).total, 0);
  assert.equal(insights({ hours: ["x", -5, null], wdays: "nope", days: { bad: 5, "2026-01-02": "3" } }).total, 8);
  assert.equal(peakWindow(new Array(24).fill(0)), null);
  const h = new Array(24).fill(0); h[23] = 5; h[0] = 5; h[1] = 5;
  assert.deepEqual(peakWindow(h), { from: 23, to: 2, sec: 15 }, "wraps past midnight");
  const one = new Array(24).fill(0); one[6] = 100;
  assert.equal(peakWindow(one).from, 5, "a single busy hour sits in the middle of the window");
  assert.equal(longestStreak({ "2026-02-27": 1, "2026-02-28": 1, "2026-03-01": 1, "2026-03-03": 1 }), 3);
  assert.equal(partOfDay(3), "after midnight");
  assert.equal(partOfDay(9), "in the morning");
  const raw = { hours: [1, 2], wdays: null };
  addHourly(raw, 60, new Date(2026, 0, 1, 7).getTime());
  assert.equal(raw.hours.length, 24); assert.equal(raw.hours[7], 60); assert.equal(raw.wdays.length, 7);
  assert.equal(addHourly(raw, -1), raw);
});

/* ----------------------------------------------------------- bookmarks */

test("bookmarks: gathered across videos, named from history, linked to the moment", () => {
  const png = "data:image/jpeg;base64,AAAA";
  const markers = {
    "archive:film": [{ start: 61.5, title: "", thumb: png }, { start: 300, title: "Chase scene" }],
    "local:abc#": [{ start: 5, title: "Cake" }],
    "jellyfin:ep1#s1e2": [{ start: 10, title: "", thumb: "data:image/svg+xml;base64,PHN2Zz4=" }],
    "bad key": [{ start: 1 }],
    "nasa:x": "not a list",
  };
  const known = [{ key: "archive:film", title: "The Film", at: 10 }, { key: "archive:film", title: "", at: 50 }, { key: "jellyfin:ep1#s1e2", title: "Episode", at: 20 }];
  const g = collectBookmarks(markers, known);
  assert.deepEqual(g.map((x) => x.key), ["archive:film", "jellyfin:ep1#s1e2", "local:abc#"]);
  assert.equal(g[0].title, "The Film"); assert.equal(g[0].at, 50);
  assert.equal(g[0].marks[0].thumb, png);
  assert.equal(g[0].marks[0].href, "#/watch/archive/film?t=61");
  assert.equal(g[1].marks[0].thumb, "", "SVG data URLs are dropped");
  assert.equal(g[1].marks[0].href, "#/watch/jellyfin/ep1?ep=s1e2&t=10");
  assert.equal(g[2].title, "Untitled video");
  assert.equal(bookmarkCount(g), 4);
  for (const x of g) for (const m of x.marks) assert.equal(routeHref(m.href), m.href, "every link is an app route");
  assert.deepEqual(collectBookmarks(markers, known, { q: "chase" }).map((x) => x.marks.length), [1]);
  assert.deepEqual(collectBookmarks(markers, known, { allowed: (s) => s === "local" }).map((x) => x.key), ["local:abc#"]);
  assert.equal(splitKey("x"), null);
  assert.equal(bookmarkPath("weird key", 1), "");
  assert.equal(bookmarkPath("archive:a/b c", -5), "#/watch/archive/a%2Fb%20c?t=0");
});

test("bookmarks: the state exposes every marker for the page", () => {
  const S = makeState(memStore());
  S.marks.addMarker("archive:a", 12, "One");
  S.marks.addMarker("nasa:b", 3, "");
  assert.deepEqual(Object.keys(S.marks.allMarkers()).sort(), ["archive:a", "nasa:b"]);
});

/* ------------------------------------------------------ download queue */

const rec = (key, size = 0) => ({ key, title: key, quality: { url: "https://x/" + key, size } });

test("download queue: order, parallel slots, pause, move and remove", () => {
  const q = makeDlQueue();
  assert.equal(q.add(rec("a", 100)), true);
  assert.equal(q.add(rec("a")), false, "no duplicates");
  q.add(rec("b")); q.add(rec("c")); q.add(rec("z"), { first: true });
  assert.deepEqual(q.list().map((x) => x.key), ["z", "a", "b", "c"]);
  assert.equal(q.list()[1].size, 100);
  assert.equal(q.move("c", -1), true);
  assert.equal(q.move("z", -1), false);
  assert.deepEqual(q.list().map((x) => x.key), ["z", "a", "c", "b"]);
  q.setPaused(true);
  assert.deepEqual(q.take(0, 2), [], "paused: nothing starts");
  q.setPaused(false);
  assert.deepEqual(q.take(1, 2).map((r) => r.key), ["z"], "one slot free");
  assert.deepEqual(q.take(0, 9).map((r) => r.key), ["a", "c"], "parallel is clamped to 2 by default");
  assert.equal(q.remove("b"), true);
  assert.equal(q.remove("b"), false);
  assert.equal(q.size(), 0);
  assert.equal(clampParallel(3), 3); assert.equal(clampParallel("1"), 1); assert.equal(clampParallel(50), 2);
});

test("download queue: storage check before starting", () => {
  const items = [{ size: 500 }, { size: 0 }, { size: 300 }];
  assert.deepEqual(queueFits(items, null), { need: 800, known: 2, unknown: 1, free: null, fits: null, short: 0 });
  const ok = queueFits(items, { quota: 2000, usage: 500 });
  assert.equal(ok.fits, true); assert.equal(ok.free, 1500);
  const no = queueFits(items, { quota: 1000, usage: 500 }, 100);
  assert.equal(no.fits, false); assert.equal(no.need, 900); assert.ok(no.short > 0);
});

/* ------------------------------------------------- captions & audio menu */

test("quick menu: caption size steps stop at the ends; position and background cycle", () => {
  assert.equal(stepSubSize("m", 1), "l");
  assert.equal(stepSubSize("m", -1), "s");
  assert.equal(stepSubSize("xxl", 1), "xxl");
  assert.equal(stepSubSize("xs", -1), "xs");
  assert.equal(stepSubSize("bogus", 1), "l", "unknown counts as medium");
  assert.equal(atSizeEnd("xxl", 1), true); assert.equal(atSizeEnd("m", 1), false);
  assert.equal(nextSubPos("bottom"), "raised"); assert.equal(nextSubPos("top"), "bottom"); assert.equal(nextSubPos(undefined), "raised");
  assert.equal(nextSubBg("semi"), "solid"); assert.equal(nextSubBg("solid"), "none");
  assert.equal(sizeLabel("l"), "Large (4 of 6)");
  assert.equal(sizeLabel("??"), "Medium (3 of 6)");
});

test("quick menu: audio tracks from the source win over the browser's; described tracks are spotted", () => {
  assert.deepEqual(audioChoices([{ label: "English", on: true }, { label: "English (Audio Description)" }], []).list.map((x) => x.on), [true, false]);
  assert.equal(audioChoices([{ label: "Only" }], [{ label: "a", enabled: true }, { language: "fr" }]).kind, "native");
  assert.deepEqual(audioChoices(null, [{ enabled: true }, { language: "fr" }]).list.map((x) => x.label), ["Track 1", "fr"]);
  assert.equal(audioChoices(null, null).kind, "none");
  assert.equal(isDescribedTrack("English (Audio Description)"), true);
  assert.equal(isDescribedTrack("Described video"), true);
  assert.equal(isDescribedTrack("English AD"), true);
  assert.equal(isDescribedTrack("Spanish"), false);
  assert.equal(isDescribedTrack("Headphones"), false);
});

/* ------------------------------------------------------ source limits */

test("source limits: unset = everything; ticks, odd values and summaries", () => {
  assert.equal(sourceAllowed({}, "archive"), true);
  assert.equal(sourceAllowed({ sources: "archive" }, "nasa"), true, "not a list = no limit");
  const p = { sources: ["archive", "nasa", "__proto__", 5] };
  assert.equal(isLimited(p), true);
  assert.equal(sourceAllowed(p, "nasa"), true);
  assert.equal(sourceAllowed(p, "local"), false);
  assert.equal(sourceAllowed(p, "brand-new-source"), false);
  assert.deepEqual(cleanSources(p.sources), ["archive", "nasa"]);
  assert.equal(sourcesFromTicks(ALLOW_SOURCES.map((s) => s.id)), undefined, "all ticked = no limit");
  assert.deepEqual(sourcesFromTicks(["nasa", "nasa", "x"]), ["nasa"]);
  assert.equal(sourcesSummary({}), "All sources");
  assert.equal(sourcesSummary({ sources: [] }), "No sources (nothing plays)");
  assert.equal(sourcesSummary({ sources: ["nasa"] }), "Only NASA space videos");
  assert.equal(sourcesSummary({ sources: ["nasa", "archive", "loc"] }), "3 of 9 sources");
});

test("source limits: every screen of a source maps to it", () => {
  const cases = {
    "#/watch/archive/x?t=1": "archive", "#/item/nasa/abc": "nasa", "#/watch/channel/news": "channel", "#/browse/nasa/apollo": "nasa",
    "#/browse/commons/space": "commons", "#/browse/feature_films": "archive", "#/browse/curated/noir": "archive", "#/classics?random=1": "archive",
    "#/library?sort=name": "local", "#/shows": "local", "#/show/abc": "local", "#/groups?by=year": "local", "#/server/item/1": "jellyfin",
    "#/stream": "stream", "#/stream/list/a": "stream", "#/live?view=guide": "channel",
    "#/": "", "#/browse": "", "#/search?src=nasa": "", "#/tonight": "", "#/bookmarks": "", "#/insights": "", "#/downloads": "",
  };
  for (const [hash, src] of Object.entries(cases)) assert.equal(routeSource(hash), src, hash);
});
