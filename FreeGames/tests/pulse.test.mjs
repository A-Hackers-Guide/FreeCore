import test from "node:test";
import assert from "node:assert/strict";
import { SONGS, jamSong, composeSong, makeChart, judge, accuracy, grade, comboMul, WINDOWS, LANES } from "../logic/pulse.js";

test("6+ songs plus a short practice song", () => {
  assert.ok(SONGS.filter((s) => !s.practice).length >= 6);
  const p = SONGS.find((s) => s.practice);
  assert.ok(p);
  const c = composeSong(p);
  assert.ok(c.steps * c.stepDur < 45, "practice song is short");
  assert.equal(new Set(SONGS.map((s) => s.id)).size, SONGS.length);
});

test("composition and charts are deterministic per seed", () => {
  for (const s of [...SONGS, jamSong(12345)]) {
    const a = composeSong(s), b = composeSong({ ...s });
    assert.deepEqual(a.events, b.events);
    for (const d of [0, 1, 2]) assert.deepEqual(makeChart(a, d), makeChart(b, d));
  }
  assert.deepEqual(jamSong(77), jamSong(77));
  assert.notDeepEqual(composeSong(jamSong(1)).lead, composeSong(jamSong(2)).lead);
});

test("notes are sorted, on the beat grid, in range, and match music events", () => {
  for (const s of [...SONGS, jamSong(999)]) {
    const comp = composeSong(s);
    const musicSteps = new Set(comp.events.filter((e) => e.kind === "lead" || e.kind === "kick" || e.kind === "snare").map((e) => e.step));
    for (const d of [0, 1, 2]) {
      const notes = makeChart(comp, d), grid = [4, 2, 1][d];
      assert.ok(notes.length > 15, `${s.id} d${d} has notes`);
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        assert.ok(Number.isInteger(n.step) && n.step % grid === 0, "on grid");
        assert.ok(n.lane >= 0 && n.lane < LANES);
        assert.ok(Math.abs(n.t - n.step * comp.stepDur) < 1e-9);
        assert.ok(musicSteps.has(n.step), "every note is a sound you hear");
        assert.ok(n.step < comp.steps);
        if (i) assert.ok(notes[i - 1].step < n.step || (notes[i - 1].step === n.step && notes[i - 1].lane < n.lane), "sorted, no duplicates");
        if (n.hold) { assert.equal(d, 2, "holds only on Hard"); assert.ok(n.endStep > n.step && n.end > n.t); }
        else assert.equal(n.endStep, n.step);
      }
      // no overlaps in a lane (a hold blocks its lane until it ends)
      for (let l = 0; l < LANES; l++) {
        const ln = notes.filter((n) => n.lane === l);
        for (let i = 1; i < ln.length; i++) assert.ok(ln[i].step > ln[i - 1].endStep, `${s.id} lane ${l} overlap`);
      }
    }
    // density rises with difficulty
    const [e, n, h] = [0, 1, 2].map((d) => makeChart(comp, d).length);
    assert.ok(e <= n && n <= h, `${s.id}: ${e} ${n} ${h}`);
    assert.ok(makeChart(comp, 2).some((x) => x.hold), "Hard has holds");
  }
});

test("judgement windows", () => {
  assert.equal(judge(0), "perfect");
  assert.equal(judge(WINDOWS.perfect), "perfect");
  assert.equal(judge(-0.03), "perfect");
  assert.equal(judge(0.06), "great");
  assert.equal(judge(-0.08), "great");
  assert.equal(judge(0.12), "good");
  assert.equal(judge(-WINDOWS.good), "good");
  assert.equal(judge(0.2), null);
  assert.equal(judge(-0.2), null);
});

test("accuracy, grade and combo multiplier", () => {
  assert.equal(accuracy({ perfect: 10, great: 0, good: 0, miss: 0 }), 100);
  assert.equal(accuracy({ perfect: 0, great: 0, good: 0, miss: 4 }), 0);
  assert.ok(Math.abs(accuracy({ perfect: 1, great: 1, good: 1, miss: 1 }) - 52.5) < 1e-9);
  assert.equal(grade(100, true), "S+");
  assert.equal(grade(95), "S");
  assert.equal(grade(90), "A");
  assert.equal(grade(80), "B");
  assert.equal(grade(70), "C");
  assert.equal(grade(10), "D");
  assert.equal(comboMul(0), 1);
  assert.ok(Math.abs(comboMul(25) - 1.2) < 1e-9);
  assert.equal(comboMul(500), 2);
});
