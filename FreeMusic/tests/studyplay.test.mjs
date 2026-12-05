// Study Mix planning: session ordering, Pomodoro phases, drift settings, repetition schedule, saved sessions.
//   node --test FreeMusic/tests/studyplay.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { orderItems, addItems, moveItem, removeItem, makeRng, pomoNew, pomoTick, pomoToBreak, pomoToRead, pomoLeft, pomoBreakOver, pomoBreakCut, POMO_BREAK_SLACK_MS,
  effective, DRIFT, makeRepeater, loadSessions, saveSession, deleteSession, describeSession, fmtClock } from "../studymix-plan.js";

const memStore = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d), set: (k, v) => m.set(k, JSON.stringify(v)) }; };
const it = (bookId, ch) => ({ bookId, ch });
const ch = (x) => x.ch;

test("order: the list as built, input untouched", () => {
  const items = [it("A", 0), it("B", 0), it("A", 1)];
  const out = orderItems(items, "order");
  assert.deepEqual(out, items); assert.notEqual(out, items);
});

test("interleave: one chapter from each book in turn, uneven books", () => {
  const items = [it("A", 0), it("A", 1), it("A", 2), it("B", 0), it("B", 1), it("C", 4)];
  assert.deepEqual(orderItems(items, "interleave").map((x) => x.bookId + x.ch), ["A0", "B0", "C4", "A1", "B1", "A2"]);
  assert.deepEqual(orderItems([it("A", 0), it("A", 1)], "interleave").map((x) => x.ch), [0, 1], "one book stays in order");
  assert.deepEqual(orderItems([], "interleave"), []);
  // books in order of first appearance, chapters in listed order even if listed non-consecutively
  assert.deepEqual(orderItems([it("B", 3), it("A", 0), it("B", 1)], "interleave").map((x) => x.bookId + x.ch), ["B3", "A0", "B1"]);
});

test("shuffle: seeded, repeatable, a permutation", () => {
  const items = Array.from({ length: 12 }, (_, i) => it("B" + (i % 3), i));
  const a = orderItems(items, "shuffle", 7), b = orderItems(items, "shuffle", 7), c = orderItems(items, "shuffle", 8);
  assert.deepEqual(a, b, "same seed, same order");
  assert.notDeepEqual(a.map(ch), c.map(ch), "another seed, another order");
  assert.notDeepEqual(a.map(ch), items.map(ch), "actually shuffled");
  assert.deepEqual(a.map(ch).sort((x, y) => x - y), items.map(ch), "nothing lost or doubled");
  assert.deepEqual(items.map(ch), [...Array(12).keys()], "input untouched");
  const r = makeRng(5), r2 = makeRng(5); assert.equal(r(), r2()); assert.ok(r() < 1);
});

test("add / move / remove", () => {
  let l = addItems([], [it("A", 0), it("A", 0), it("B", 1)]);
  assert.equal(l.length, 2, "same book and chapter is added once");
  l = addItems(l, [it("A", 0), it("A", 1)]); assert.equal(l.length, 3);
  assert.deepEqual(moveItem(l, 0, 2).map((x) => x.bookId + x.ch), ["B1", "A1", "A0"]);
  assert.deepEqual(moveItem(l, 2, -5).map((x) => x.bookId + x.ch), ["A1", "A0", "B1"], "clamped");
  assert.deepEqual(moveItem(l, 9, 0), l, "out of range does nothing");
  assert.deepEqual(removeItem(l, 1).map((x) => x.bookId + x.ch), ["A0", "A1"]);
});

test("Pomodoro: read 25, song break about 5 (songs until 5 minutes pass), repeat", () => {
  const cfg = { readMin: 25, breakMin: 5 };
  let st = pomoNew();
  assert.equal(st.phase, "read"); assert.equal(pomoLeft(st, cfg), 25 * 60000);
  st = pomoTick(st, 24 * 60000, cfg);
  assert.equal(st.due, false); assert.equal(pomoLeft(st, cfg), 60000); assert.equal(fmtClock(pomoLeft(st, cfg)), "1:00");
  st = pomoTick(st, 60000, cfg);
  assert.equal(st.due, true, "reading time is up"); assert.equal(pomoLeft(st, cfg), 0);
  st = pomoToBreak(st);
  assert.equal(st.phase, "break"); assert.equal(st.ms, 0); assert.equal(pomoLeft(st, cfg), 5 * 60000);
  assert.equal(pomoBreakOver(st, cfg), false);
  st = pomoTick(st, 3.5 * 60000, cfg); assert.equal(pomoBreakOver(st, cfg), false, "a 3.5 minute song: another one plays");
  assert.equal(st.due, false, "no read-due in a break");
  st = pomoTick(st, 2.5 * 60000, cfg); assert.equal(pomoBreakOver(st, cfg), true, "6 minutes in: no more songs");
  assert.equal(pomoBreakCut(st, cfg), false, "a song running a little over is let finish");
  st = pomoTick(st, POMO_BREAK_SLACK_MS, cfg); assert.equal(pomoBreakCut(st, cfg), true, "a very long song is cut");
  st = pomoToRead(st);
  assert.deepEqual(st, { phase: "read", ms: 0, cycles: 1 }); assert.equal(pomoLeft(st, cfg), 25 * 60000);
  assert.equal(pomoLeft(pomoTick(pomoNew(), 1e9, cfg), cfg), 0, "never negative");
  assert.equal(pomoTick(pomoNew(), -500, cfg).ms, 0, "time doesn't run backwards");
  // shortened timers (decimal minutes)
  assert.equal(pomoTick(pomoNew(), 6000, { readMin: 0.1, breakMin: 0.1 }).due, true);
});

test("study without knowing: music normal, voice 35% of it, no ducking, slower, 1.5 s gaps", () => {
  const p = { bed: "rain", voiceVol: 1, musicVol: 0.5, duck: "medium", speed: 1 };
  const f = effective("focus", p);
  assert.deepEqual([f.bed, f.musicVol, f.voiceVol, f.duck, f.speed, f.gap, f.repeat], ["rain", 0.5, 1, "medium", 1, 0, false]);
  const d = effective("drift", p);
  assert.equal(d.bed, "drift"); assert.equal(d.musicVol, DRIFT.musicVol); assert.equal(d.duck, "off");
  assert.ok(Math.abs(d.voiceVol / d.musicVol - 0.35) < 0.001, "voice at 35% of the music level");
  assert.equal(d.speed, 0.9); assert.equal(d.gap, 1.5); assert.equal(d.repeat, true);
  assert.equal(effective("drift", { ...p, driftVol: 1, driftBed: "songs", speed: 1.2 }).voiceVol, 0.35);
  assert.equal(effective("drift", { ...p, driftBed: "songs" }).bed, "songs");
  assert.equal(effective("drift", { ...p, speed: 0.6 }).speed, 0.6, "never below the slowest speed");
  assert.equal(p.duck, "medium", "the saved prefs are not changed");
});

test("repetition: a key sentence from each stretch comes back once, later", () => {
  const segs = Array.from({ length: 80 }, (_, i) => (i % 5 === 0 ? `Concept number ${i} is defined as an important idea about cells and tissue.` : `A filler line number ${i} says nothing much about anything at all today.`));
  const rep = makeRepeater({ every: 10, delay: 15 });
  const queued = [], spoken = [];
  for (let i = 0; i < 80; i++) {
    const n = i + 1;
    const q = rep.note(segs, i, n); if (q) queued.push({ text: q.text, due: q.due, at: n });
    const t = rep.take(n); if (t) spoken.push({ text: t, at: n });
  }
  assert.ok(queued.length >= 6, "one queued per stretch of 10 sentences");
  for (const q of queued) assert.equal(q.due, q.at + 15, "due 15 sentences after it was queued");
  for (const q of queued.slice(0, 5)) { const s = spoken.find((x) => x.text === q.text); assert.ok(s, "repeated"); assert.ok(s.at >= q.due && s.at < q.due + 3, "not before it is due, and soon after"); }
  assert.equal(new Set(spoken.map((s) => s.text)).size, spoken.length, "each sentence at most once");
  assert.equal(spoken.filter((s, i) => spoken.findIndex((x) => x.text === s.text) !== i).length, 0);
  assert.equal(segs.indexOf(spoken[0].text) < spoken[0].at - 10, true, "it was read earlier in the session");
  assert.equal(rep.take(1), null, "nothing is repeated before it is due");
  const left = rep.pending.length; assert.equal(rep.flush().length, left); assert.equal(rep.pending.length, 0);
  assert.equal(makeRepeater().note(["short"], 0, 12), null, "no usable sentence, nothing queued");
});

test("saved sessions: save, list newest first, update, delete, describe", () => {
  const st = memStore();
  assert.deepEqual(loadSessions(st), []);
  saveSession(st, { id: "a", name: "One", items: [it("A", 0), it("B", 0)], order: "interleave", cursor: 0 }, 1000);
  saveSession(st, { id: "b", name: "Two", items: [it("A", 0)], order: "order", cursor: 0 }, 2000);
  assert.deepEqual(loadSessions(st).map((s) => s.id), ["b", "a"]);
  saveSession(st, { id: "a", name: "One", items: [it("A", 0), it("B", 0)], order: "interleave", queue: [it("A", 0), it("B", 0)], cursor: 1, seg: 7 }, 3000);
  const l = loadSessions(st); assert.deepEqual(l.map((s) => s.id), ["a", "b"]); assert.equal(l[0].cursor, 1); assert.equal(l[0].seg, 7); assert.equal(l.length, 2);
  assert.equal(describeSession(l[0]), "2 chapters · 2 books · interleave books");
  assert.equal(describeSession(l[1]), "1 chapter · 1 book · in order");
  deleteSession(st, "a"); assert.deepEqual(loadSessions(st).map((s) => s.id), ["b"]);
  st.set("studymixSessions", [{ id: 5 }, null, { id: "ok", items: [] }]);
  assert.deepEqual(loadSessions(st).map((s) => s.id), ["ok"], "junk entries are ignored");
});
