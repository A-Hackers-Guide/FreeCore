import test from "node:test";
import assert from "node:assert/strict";
import { quizQuestion, makeTeams, teamsForSize, roundRobin, knockout, setWinner, champion, seedOrder, isBye, parseDur, sumDurations, fmtHMS, clockDiff, parseClockTime, downloadSeconds, speedNeeded, SIZE_UNITS, SPEED_UNITS, fmtWords } from "../lib/play.js";
import { randInt } from "../lib/secrets.js";

test("quiz answers are right and divisions exact", () => {
  for (const level of [1, 2, 3]) for (let i = 0; i < 400; i++) {
    const q = quizQuestion({ ops: ["add", "sub", "mul", "div"], level }, randInt);
    const v = q.op === "add" ? q.a + q.b : q.op === "sub" ? q.a - q.b : q.op === "mul" ? q.a * q.b : q.a / q.b;
    assert.equal(v, q.answer, q.text);
    if (q.op === "div") assert.ok(Number.isInteger(q.answer) && q.b > 0);
    if (q.op === "sub" && level < 3) assert.ok(q.answer >= 0);
  }
  const t = quizQuestion({ ops: ["mul"], level: 2, table: 7 }, randInt);
  assert.ok(t.a === 7 || t.b === 7);
});
test("teams", () => {
  const names = "a b c d e f g h i j".split(" ");
  const t = makeTeams(names, 3, ["c", "h"]);
  assert.deepEqual(t.map((x) => x.length).sort(), [3, 3, 4]);
  assert.equal(t[0][0], "c"); assert.equal(t[1][0], "h");
  assert.equal(t.flat().sort().join(""), "abcdefghij");
  assert.equal(teamsForSize(10, 4), 3);
  assert.equal(makeTeams(["x", "y"], 5).length, 2);
});
function checkRR(n) {
  const names = Array.from({ length: n }, (_, i) => "T" + i);
  const rounds = roundRobin(names);
  const seen = new Map(); let byes = 0;
  for (const r of rounds) {
    const inRound = new Set();
    for (const [a, b] of r) {
      if (b === null) { byes++; assert.ok(!inRound.has(a)); inRound.add(a); continue; }
      assert.ok(!inRound.has(a) && !inRound.has(b)); inRound.add(a); inRound.add(b);
      const k = [a, b].sort().join("-"); seen.set(k, (seen.get(k) || 0) + 1);
    }
  }
  assert.equal(seen.size, (n * (n - 1)) / 2);
  for (const v of seen.values()) assert.equal(v, 1);
  return { rounds: rounds.length, byes };
}
test("round robin", () => {
  assert.deepEqual(checkRR(4), { rounds: 3, byes: 0 });
  assert.deepEqual(checkRR(5), { rounds: 5, byes: 5 });
  assert.deepEqual(checkRR(8), { rounds: 7, byes: 0 });
});
test("knockout with byes", () => {
  assert.deepEqual(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  const br = knockout(["P1", "P2", "P3", "P4", "P5", "P6"]);
  assert.equal(br.size, 8); assert.equal(br.rounds.length, 3);
  const r0 = br.rounds[0];
  assert.equal(r0.filter(isBye).length, 2);
  assert.deepEqual(r0[0], { a: "P1", b: null, winner: "P1" });
  assert.deepEqual([r0[2].a, r0[2].b, r0[2].winner], ["P2", null, "P2"]);
  assert.equal(br.rounds[1][0].a, "P1"); assert.equal(br.rounds[1][1].a, "P2");
  setWinner(br, 0, 1, "P5"); // P4 v P5
  assert.equal(br.rounds[1][0].b, "P5");
  setWinner(br, 1, 0, "P5");
  assert.equal(br.rounds[2][0].a, "P5");
  setWinner(br, 0, 1, "P4"); // change result: downstream cleared
  assert.equal(br.rounds[1][0].b, "P4"); assert.equal(br.rounds[1][0].winner, null); assert.equal(br.rounds[2][0].a, null);
  setWinner(br, 0, 3, "P3"); setWinner(br, 1, 1, "P3"); setWinner(br, 1, 0, "P1"); setWinner(br, 2, 0, "P3");
  assert.equal(champion(br), "P3");
});
test("durations", () => {
  assert.equal(parseDur("1:30"), 5400); assert.equal(parseDur("45m"), 2700); assert.equal(parseDur("2h 15m"), 8100);
  assert.equal(parseDur("1.5h"), 5400); assert.equal(parseDur("-10m"), -600); assert.equal(parseDur("1:02:03"), 3723);
  assert.equal(parseDur("90 s"), 90); assert.equal(parseDur("1d 2h"), 93600); assert.ok(Number.isNaN(parseDur("hello")));
  const s = sumDurations("1:30\n45m");
  assert.equal(fmtHMS(s.total), "2:15:00"); assert.equal(s.total / 3600, 2.25);
  assert.equal(fmtHMS(-65), "−0:01:05"); assert.equal(fmtHMS(100000), "27:46:40");
  assert.equal(fmtWords(3723), "1 h 2 min 3 s");
});
test("clock difference", () => {
  assert.equal(clockDiff("22:00", "06:30"), 510);
  assert.equal(fmtHMS(clockDiff("22:00", "06:30") * 60).slice(0, 4), "8:30");
  assert.equal(parseClockTime("6:30 pm"), 1110); assert.equal(parseClockTime("12am"), 0);
  assert.equal(clockDiff("9:00", "17:30"), 510);
});
test("download time", () => {
  assert.equal(downloadSeconds(SIZE_UNITS.GB, 100 * SPEED_UNITS.Mbps), 80);
  assert.equal(downloadSeconds(SIZE_UNITS.GiB, 100 * SPEED_UNITS.Mbps).toFixed(1), "85.9");
  assert.equal(downloadSeconds(SIZE_UNITS.GB, 100 * SPEED_UNITS.Mbps, 20), 100);
  assert.equal(downloadSeconds(SIZE_UNITS.MB * 50, SPEED_UNITS["MB/s"] * 10), 5);
  assert.equal(speedNeeded(SIZE_UNITS.GB, 80) / 1e6, 100);
});
