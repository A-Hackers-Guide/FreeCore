// node --test FreeBooks/tests/round6.test.mjs  (round 6: chapter times, finish-by planner, per-book typography,
// custom tap zones, series stacks, slider ticks, offline dictionary cache, jump history)
import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logic.js";

test("chapter minutes: exact where known, estimated from size elsewhere", () => {
  const sizes = [1000, 2000, 4000];
  const t = L.chapterMinutes(sizes, new Map([[0, 200]]), 200);
  assert.deepEqual(t.map((x) => x.exact), [true, false, false]);
  assert.equal(t[0].words, 200);
  assert.equal(t[1].words, 400); // same words-per-byte as chapter 1
  assert.equal(t[2].min, 4);
  // Nothing known yet: a sensible default ratio, never NaN.
  const u = L.chapterMinutes([6000], {}, 230);
  assert.ok(u[0].words > 500 && u[0].words < 1500);
  assert.ok(Number.isFinite(L.chapterMinutes([0], {}, 0)[0].min));
});

test("minute labels and per-chapter pace", () => {
  assert.equal(L.minutesLabel(0), "");
  assert.equal(L.minutesLabel(0.4), "< 1 min");
  assert.equal(L.minutesLabel(12.4), "12 min");
  assert.equal(L.minutesLabel(65), "1 h 05 min");
  assert.equal(L.chapterPace(2400, 600), 240);
  assert.equal(L.chapterPace(2400, 30), null); // too short to tell
  assert.equal(L.chapterPace(100000, 60), null); // not humanly possible: ignored
});

test("finish-by planner: daily share, today's remainder, overdue", () => {
  const today = new Date(2026, 11, 4);
  assert.equal(L.daysUntil("2026-12-04", today), 1);
  assert.equal(L.daysUntil("2026-12-13", today), 10);
  assert.equal(L.daysUntil("2026-12-03", today), 0);
  const p = L.finishPlan({ pctAtDayStart: 0.5, pct: 0.5, daysLeft: 10, totalWords: 100000, wpm: 250 });
  assert.equal(p.dailyPct, 0.05);
  assert.ok(Math.abs(p.dailyMin - 20) < 1e-9);
  assert.ok(Math.abs(p.todayLeftMin - 20) < 1e-9);
  const half = L.finishPlan({ pctAtDayStart: 0.5, pct: 0.525, daysLeft: 10, totalWords: 100000, wpm: 250 });
  assert.ok(Math.abs(half.todayLeftPct - 0.025) < 1e-9);
  const done = L.finishPlan({ pctAtDayStart: 0.5, pct: 0.56, daysLeft: 10, totalWords: 100000, wpm: 250 });
  assert.equal(done.onTrack, true);
  assert.equal(done.todayLeftMin, 0);
  assert.equal(L.finishPlan({ pctAtDayStart: 0.2, pct: 0.3, daysLeft: 0 }).overdue, true);
});

test("per-book typography: only typography keys override", () => {
  const g = { font: "serif", size: 100, warm: "night", tapLayout: "sides", theme: "auto" };
  assert.deepEqual(L.mergeBookPrefs(g, null), g);
  const m = L.mergeBookPrefs(g, { font: "mono", size: 140, warm: "off", tapLayout: "custom" });
  assert.equal(m.font, "mono");
  assert.equal(m.size, 140);
  assert.equal(m.warm, "night"); // not a typography key
  assert.equal(m.tapLayout, "sides");
  const picked = L.pickBookPrefs({ font: "sans", size: 90, eink: true, css: "x" });
  assert.deepEqual(picked, { font: "sans", size: 90 });
});

test("custom tap zones", () => {
  assert.equal(L.tapGridAction(0.1, 0.1), "prev");
  assert.equal(L.tapGridAction(0.5, 0.5), "menu");
  assert.equal(L.tapGridAction(0.9, 0.9), "next");
  const g = "nnnmmmppp"; // top forward, middle menu, bottom back
  assert.equal(L.tapAction(0.1, 0.1, "custom", false, g), "next");
  assert.equal(L.tapAction(0.9, 0.5, "custom", false, g), "menu");
  assert.equal(L.tapAction(0.5, 0.99, "custom", false, g), "prev");
  assert.equal(L.tapAction(0.5, 0.99, "custom", true, g), "next"); // one-handed: back becomes forward
  assert.equal(L.tapGridAction(1, 1, "bogus"), "next"); // bad grid falls back to the default
  assert.equal(L.cycleTap("p"), "m");
  assert.equal(L.cycleTap("m"), "n");
  assert.equal(L.cycleTap("n"), "p");
  assert.ok(L.TAP_LAYOUTS.every(([, label]) => !/kindle/i.test(label)), "no product names in the labels");
});

test("series stacks keep order and pick the next book to read", () => {
  const s = (name, n) => ({ name, n });
  const list = [
    { id: "a", title: "A" },
    { id: "s2", title: "Two", series: s("Saga", 2), status: "want" },
    { id: "b", title: "B" },
    { id: "s1", title: "One", series: s("Saga", 1), status: "finished" },
    { id: "solo", title: "Solo", series: s("Lonely", 1) },
    { id: "s3", title: "Three", series: s("saga", 3) },
  ];
  const out = L.stackSeries(list);
  assert.deepEqual(out.map((x) => x.id), ["a", "s2", "b", "solo"]);
  assert.deepEqual(out[1]._stack, { name: "Saga", count: 3, done: 1 });
  assert.equal(out[3]._stack, undefined); // a one-book series stays a normal tile
  assert.equal(list[1]._stack, undefined); // input untouched
});

test("chapter ticks for the slider", () => {
  assert.deepEqual(L.chapterTicks([1, 1, 2]), [0.25, 0.5]);
  assert.deepEqual(L.chapterTicks([5]), []);
  assert.deepEqual(L.chapterTicks(new Array(200).fill(1)), []); // too dense to see
});

test("LRU cache for offline definitions", () => {
  let c = {};
  for (let i = 0; i < 5; i++) c = L.lruPut(c, "w" + i, i, 3);
  assert.deepEqual(Object.keys(c).sort(), ["w2", "w3", "w4"]);
  c = L.lruPut(c, "w2", 22, 3); // touched: now newest
  c = L.lruPut(c, "w5", 5, 3);
  assert.equal(L.lruGet(c, "w2"), 22);
  assert.equal(L.lruGet(c, "w3"), undefined);
});

test("jump history: back, forward, de-duplication", () => {
  let h = { back: [], fwd: [] };
  h = L.jumpPush(h, { ch: 0, off: 10 });
  h = L.jumpPush(h, { ch: 0, off: 11 }); // same place: not pushed twice
  assert.equal(h.back.length, 1);
  h = L.jumpPush(h, { ch: 3, off: 0 });
  let r = L.jumpBack(h, { ch: 9, off: 5 });
  assert.deepEqual(r.to, { ch: 3, off: 0 });
  r = L.jumpForward(r.h, { ch: 3, off: 0 });
  assert.deepEqual(r.to, { ch: 9, off: 5 });
  assert.equal(L.jumpBack({ back: [], fwd: [] }, { ch: 0, off: 0 }).to, null);
  h = L.jumpPush(r.h, { ch: 1, off: 1 });
  assert.equal(h.fwd.length, 0); // a new jump clears forward
});
