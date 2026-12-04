// Round 6 regression tests: queue / playback rules, session restore, quota
// errors, the library search index, virtual list maths and the music quiz.
// Run: node --test FreeMusic/tests/round6.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { autoNext, manualNext, manualPrev, shouldCrossfade, restoreSession, safeStart, isQuotaError, countsAfterReset } from "../playlogic.js";
import { normText, haystack, queryWords, matches, searchTracks, sortKey, FAST_SORTS, visibleRange } from "../libindex.js";
import { quizPool, makeRound, clipStart, points, CLIP_SEC } from "../quizlogic.js";

const rng = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ------------------------------------------------------------ queue rules */
test("queue end: auto-advance stops at the end unless repeating all", () => {
  assert.equal(autoNext(0, 3, "off"), 1);
  assert.equal(autoNext(2, 3, "off"), -1);
  assert.equal(autoNext(2, 3, "all"), 0);
  assert.equal(autoNext(2, 3, "one"), -1, "repeat one replays in place; it never advances by itself");
  assert.equal(autoNext(0, 1, "all"), 0, "a single song on repeat all loops");
  assert.equal(autoNext(-1, 0, "all"), -1, "empty queue");
});
test("Next / Previous buttons with repeat combinations", () => {
  assert.equal(manualNext(2, 3, "off"), -1, "last song, no repeat: 'that was the last song'");
  assert.equal(manualNext(2, 3, "one"), 0, "Next with repeat one moves on (wrapping)");
  assert.equal(manualNext(2, 3, "all"), 0);
  assert.equal(manualNext(0, 1, "off"), 0, "single song restarts");
  assert.equal(manualNext(0, 0, "all"), -1);
  assert.equal(manualPrev(0, 3, "off"), 0);
  assert.equal(manualPrev(0, 3, "all"), 2);
  assert.equal(manualPrev(2, 3, "one"), 1);
});
test("crossfade: only between two processable songs, never during loops or at the very end", () => {
  const base = { fade: 6, spoken: false, plain: false, fading: false, sameFile: false, paused: false, sleepTrack: false, abLoop: false, repeat: "off", nextOk: true, duration: 200, remaining: 5 };
  assert.equal(shouldCrossfade(base), true);
  assert.equal(shouldCrossfade({ ...base, fade: 0 }), false, "gapless when crossfade is off");
  assert.equal(shouldCrossfade({ ...base, remaining: 7 }), false, "not yet");
  assert.equal(shouldCrossfade({ ...base, remaining: 0.2 }), false, "too late: the ended event takes over");
  assert.equal(shouldCrossfade({ ...base, repeat: "one" }), false);
  assert.equal(shouldCrossfade({ ...base, nextOk: false }), false, "next is radio / a podcast / nothing");
  assert.equal(shouldCrossfade({ ...base, abLoop: true }), false, "A-B / practice loop near the end keeps looping");
  assert.equal(shouldCrossfade({ ...base, sameFile: true }), false, "CUE slices of one file hand over seamlessly");
  assert.equal(shouldCrossfade({ ...base, fading: true }), false, "one fade at a time");
  assert.equal(shouldCrossfade({ ...base, paused: true }), false);
  assert.equal(shouldCrossfade({ ...base, sleepTrack: true }), false, "sleep at end of song stops instead");
  assert.equal(shouldCrossfade({ ...base, duration: 15 }), false, "short songs aren't eaten by the fade");
  assert.equal(shouldCrossfade({ ...base, spoken: true }), false);
});
test("session restore drops transient files and keeps the right song and spot", () => {
  let n = 0; const qid = () => "new" + ++n;
  const s = { index: 2, pos: 42, fade: 4, orig: ["a", "b", "x", "c"], queue: [
    { id: "1", qid: "a", title: "A" }, { id: "2", qid: "b", title: "B" }, { id: "t", qid: "x", title: "Opened file", transient: true, src: "blob:x" }, { id: "3", qid: "c", title: "C" }] };
  const r = restoreSession(s, qid);
  assert.deepEqual(r.queue.map((q) => q.id), ["1", "2", "3"]);
  assert.equal(r.index, 0, "current was transient: start from the top");
  assert.equal(r.pos, 0, "and not at the opened file's position");
  assert.deepEqual(r.orig, ["a", "b", "c"], "shuffle order loses the dead entry too");
  assert.equal(r.fade, 4);
  const r2 = restoreSession({ ...s, index: 3 }, qid);
  assert.equal(r2.index, 2); assert.equal(r2.pos, 42);
  const r3 = restoreSession({ index: 0, pos: 5, queue: [{ id: "9", title: "no qid" }] }, qid);
  assert.ok(r3.queue[0].qid.startsWith("new"), "old sessions without qids get one");
  assert.equal(restoreSession({ queue: [{ id: "t", transient: true }] }, qid), null);
  assert.equal(restoreSession(null, qid), null);
  assert.equal(restoreSession({ queue: [null, "junk", { title: "no id" }] }, qid), null, "corrupt entries are ignored");
  assert.equal(restoreSession({ index: 99, pos: 10, queue: [{ id: "1", qid: "a" }] }, qid).index, 0, "out-of-range index");
});
test("safeStart clamps stale indexes", () => {
  assert.equal(safeStart(5, 3), 2); assert.equal(safeStart(-1, 3), 0); assert.equal(safeStart(1, 0), 0); assert.equal(safeStart(undefined, 4), 0);
});
test("quota errors are recognised across browsers", () => {
  assert.ok(isQuotaError({ name: "QuotaExceededError" }));
  assert.ok(isQuotaError({ name: "NS_ERROR_DOM_QUOTA_REACHED" }));
  assert.ok(isQuotaError({ name: "Error", code: 22 }));
  assert.ok(isQuotaError(new Error("The quota has been exceeded.")));
  assert.ok(!isQuotaError(new TypeError("Failed to fetch")));
  assert.ok(!isQuotaError(null));
});
test("play-count resets: per song and for everything; later plays count again", () => {
  const r = { a: 1000, "*": 500 };
  assert.equal(countsAfterReset(r, "a", 900), false);
  assert.equal(countsAfterReset(r, "a", 1000), true);
  assert.equal(countsAfterReset(r, "b", 400), false, "the global reset applies to every song");
  assert.equal(countsAfterReset(r, "b", 600), true);
  assert.equal(countsAfterReset({}, "x", 1), true);
  assert.equal(countsAfterReset(undefined, "x", 1), true);
});

/* ---------------------------------------------------------- search index */
const T = (title, artist, album = "", extra = {}) => ({ id: title + artist, title, artist, album, ...extra });
test("search: every word must match somewhere; accents and case ignored", () => {
  const lib = [T("Help!", "The Beatles", "Help!"), T("Héroes", "David Bowie", "Heroes", { year: "1977" }), T("Helpless", "Neil Young"), T("Yesterday", "The Beatles", "Help!", { genre: "Pop" })];
  assert.deepEqual(searchTracks(lib, "beatles help").map((t) => t.title), ["Help!", "Yesterday"]);
  assert.deepEqual(searchTracks(lib, "HEROES bowie").map((t) => t.title), ["Héroes"]);
  assert.deepEqual(searchTracks(lib, "1977").map((t) => t.title), ["Héroes"], "year is searchable");
  assert.deepEqual(searchTracks(lib, "pop yester").map((t) => t.title), ["Yesterday"], "genre too");
  assert.equal(searchTracks(lib, "   ").length, 4, "empty query: everything");
  assert.equal(searchTracks(lib, "help", 1).length, 1, "limit");
  assert.deepEqual(queryWords("  Ünïcode  Words "), ["unicode", "words"]);
  assert.equal(normText("Ça Ñ"), "ca n");
});
test("search index is cached per record and follows replaced records", () => {
  const a = T("Old title", "X");
  assert.ok(matches(a, ["old"]));
  const edited = { ...a, title: "New title" }; // the library replaces records on edit
  assert.ok(!matches(edited, ["old"])); assert.ok(matches(edited, ["new"]));
  assert.equal(haystack(a), haystack(a));
});
test("search over 20,000 songs stays fast", () => {
  const W = "love night blue river fire dream heart city summer rain".split(" ");
  const r = rng(7), lib = [];
  for (let i = 0; i < 20000; i++) lib.push(T(`${W[(r() * 10) | 0]} ${W[(r() * 10) | 0]} ${i}`, "Artist " + ((r() * 800) | 0), "Album " + (i % 1700)));
  searchTracks(lib, "warm up");
  const t0 = performance.now();
  const hits = searchTracks(lib, "love river");
  const ms = performance.now() - t0;
  assert.ok(hits.length > 100);
  assert.ok(ms < 60, `took ${ms.toFixed(1)} ms`);
});
test("sort keys: natural numbers, no accents, case-insensitive; fast sorts keep the old orders", () => {
  const k = ["Track 10", "track 2", "Écho", "echo b", "Zed"].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1));
  assert.deepEqual(k, ["Écho", "echo b", "track 2", "Track 10", "Zed"]);
  assert.ok(sortKey("track 2") < sortKey("Track 10"));
  assert.ok(sortKey("Écho") < sortKey("Zed"));
  const lib = [T("b", "Zed", "B", { track: 2 }), T("a", "Abba", "Z", { track: 1 }), T("c", "abba", "A", { track: 3, year: "1999" }), T("d", "Zed", "B", { track: 1, year: "2001" })];
  assert.deepEqual(lib.slice().sort(FAST_SORTS.artist).map((t) => t.title), ["c", "a", "d", "b"], "artist, then album, then track");
  assert.deepEqual(lib.slice().sort(FAST_SORTS.title).map((t) => t.title), ["a", "b", "c", "d"]);
  assert.deepEqual(lib.slice().sort(FAST_SORTS.year).map((t) => t.title), ["d", "c", "b", "a"], "newest first, then album");
});
test("virtual list window", () => {
  assert.deepEqual(visibleRange(0, 600, 60, 1000, 5), { start: 0, end: 15 });
  assert.deepEqual(visibleRange(6000, 600, 60, 1000, 5), { start: 95, end: 115 });
  assert.deepEqual(visibleRange(60 * 995, 600, 60, 1000, 5), { start: 990, end: 1000 }, "clamped at the end");
  assert.deepEqual(visibleRange(-300, 600, 60, 1000, 0), { start: 0, end: 10 }, "list below the top of the viewport");
  assert.deepEqual(visibleRange(0, 600, 0, 1000), { start: 0, end: 0 }, "not measured yet");
  assert.deepEqual(visibleRange(0, 600, 60, 0), { start: 0, end: 0 });
});

/* ------------------------------------------------------------------- quiz */
test("quiz pool: no radio/podcasts/transient files, no tiny clips, no duplicate songs", () => {
  const pool = quizPool([T("A", "x", "", { kind: "local", duration: 200 }), T("A", "X", "", { kind: "local", duration: 210 }), T("B", "y", "", { kind: "radio" }),
    T("C", "z", "", { kind: "local", duration: 8 }), T("D", "w", "", { kind: "archive" }), T("E", "v", "", { kind: "url", transient: true }), T("", "q", "", { kind: "local" })]);
  assert.deepEqual(pool.map((t) => t.title), ["A", "D"]);
});
test("quiz rounds: the answer is among distinct options; recent answers avoided", () => {
  const pool = ["One", "Two", "Three", "Four", "Five", "Six"].map((x, i) => T(x, "Artist " + (i % 3), "", { kind: "local", duration: 180 }));
  const r = rng(3);
  for (let i = 0; i < 50; i++) {
    const q = makeRound(pool, r, [pool[0].id]);
    assert.equal(q.options.length, 4);
    assert.equal(q.options[q.correct], q.answer);
    assert.equal(new Set(q.options.map((t) => t.title)).size, 4, "no duplicate titles");
    assert.notEqual(q.answer, pool[0], "recent answer avoided");
  }
  assert.equal(makeRound(pool.slice(0, 1), r), null);
  const two = makeRound(pool.slice(0, 2), r);
  assert.equal(two.options.length, 2, "small libraries still get a question");
  const same = [T("Same", "a"), T("Same", "b"), T("Other", "c")];
  for (let i = 0; i < 20; i++) { const q = makeRound(same, r); assert.equal(new Set(q.options.map((t) => t.title)).size, q.options.length); }
});
test("quiz clip start and points", () => {
  const r = rng(5);
  for (let i = 0; i < 100; i++) { const s = clipStart(200, r); assert.ok(s >= 50 && s <= 200 * 0.65 - CLIP_SEC + 1e-9, String(s)); }
  assert.equal(clipStart(6, r), 0);
  assert.equal(clipStart(0, r), 30);
  assert.equal(clipStart(Infinity, r), 30);
  assert.equal(points(false, 100), 0);
  assert.equal(points(true, 0), 150);
  assert.equal(points(true, 20000), 100);
  assert.equal(points(true, 5000, 2), 145);
  assert.equal(points(true, 0, 99), 200, "streak bonus capped");
});
