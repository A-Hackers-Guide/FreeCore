// Tests for fitstats.js and geo.trackStats. Run from the app folder:  node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { movingTime, splits, bestEfforts, guessActivity, paceText, activitySummary, weeklyTotals, toTCX } from "../fitstats.js";
import { trackStats, haversine } from "../geo.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);
const M_PER_DEG = haversine([0, 0], [0, 1]);
const T0 = Date.UTC(2026, 11, 1, 8, 0, 0);

// Straight line north from (lon 10, lat 45) at `speed` m/s, a point every `dt` s.
function line(totalM, speed, dt = 10, { stopAt = null, stopFor = 0, ele = null } = {}) {
  const pts = [];
  let d = 0, t = 0;
  while (d <= totalM) {
    pts.push([10, 45 + d / M_PER_DEG, ele ? ele(d) : null, T0 + t * 1000]);
    if (stopAt != null && d >= stopAt && stopFor > 0) { t += stopFor; pts.push([10, 45 + d / M_PER_DEG, ele ? ele(d) : null, T0 + t * 1000]); stopFor = 0; }
    d += speed * dt; t += dt;
  }
  return pts;
}

test("moving time ignores stops", () => {
  const pts = line(3000, 3, 10, { stopAt: 1500, stopFor: 60 });
  const all = (pts.at(-1)[3] - pts[0][3]) / 1000;
  near(all - movingTime(pts), 60, 0.5);
});

test("splits per km at a steady pace", () => {
  const pts = line(5500, 3, 10); // 3 m/s → 333.3 s per km
  const s = splits(pts, 1000);
  assert.equal(s.filter((x) => !x.partial).length, 5);
  for (const x of s.filter((x) => !x.partial)) near(x.time, 1000 / 3, 0.5);
  const last = s.at(-1);
  assert.equal(last.partial, true);
  near(last.pace, 1000 / 3, 1);
});

test("splits per mile", () => {
  const pts = line(3300, 4, 5);
  const s = splits(pts, 1609.344);
  assert.equal(s[0].partial, false);
  near(s[0].time, 1609.344 / 4, 0.5);
});

test("split elevation gain", () => {
  const pts = line(2100, 3, 10, { ele: (d) => d / 20 }); // 5% grade: 50 m per km
  const s = splits(pts, 1000);
  near(s[0].gain, 50, 4);
});

test("best efforts find the fastest window", () => {
  // slow 2 km, fast 1 km (5 m/s), slow 2 km
  const slow1 = line(2000, 2, 5);
  const off = slow1.at(-1);
  const fast = line(1000, 5, 5).slice(1).map((p) => [p[0], p[1] + (off[1] - 45), null, p[3] + (off[3] - T0)]);
  const off2 = fast.at(-1);
  const slow2 = line(2000, 2, 5).slice(1).map((p) => [p[0], p[1] + (off2[1] - 45), null, p[3] + (off2[3] - T0)]);
  const pts = slow1.concat(fast, slow2);
  const e = bestEfforts(pts);
  const k1 = e.find((x) => x.label === "1 km");
  near(k1.time, 200, 1);
  assert.ok(!e.find((x) => x.label === "10 km"));
  const k5 = e.find((x) => x.label === "5 km");
  near(k5.time, 2000 / 2 + 200 + 2000 / 2, 2);
});

test("activity type from moving speed", () => {
  assert.equal(guessActivity(5000, 3600), "walk");
  assert.equal(guessActivity(10000, 3000), "run");
  assert.equal(guessActivity(30000, 3600), "ride");
  assert.equal(guessActivity(80000, 3600), "drive");
  assert.equal(guessActivity(100, 10), "other");
});

test("pace text", () => {
  assert.equal(paceText(312), "5:12");
  assert.equal(paceText(3725), "1:02:05");
  assert.equal(paceText(0), "–");
  assert.equal(paceText(Infinity), "–");
});

test("activity summary", () => {
  const s = activitySummary(line(5000, 3, 10));
  near(s.distance, 5000, 31);
  assert.equal(s.type, "run");
  near(s.pace, 1000 / 3, 1);
});

test("trackStats agrees on distance and climb", () => {
  const pts = line(2000, 3, 10, { ele: (d) => 100 + d / 20 });
  const st = trackStats(pts);
  near(st.distance, 2000, 31);
  near(st.gain, 100, 4);
  assert.equal(st.loss, 0);
  near(st.avgSpeed, 3, 0.05);
});

test("weekly totals", () => {
  const now = new Date(2026, 11, 3, 12); // Thursday
  const tracks = [
    { created: new Date(2026, 11, 1).getTime(), stats: { distance: 5000, duration: 1500 } },
    { created: new Date(2026, 11, 2).getTime(), stats: { distance: 3000, moving: 900 } },
    { created: new Date(2026, 10, 25).getTime(), stats: { distance: 10000, duration: 3000 } },
  ];
  const w = weeklyTotals(tracks, now, 4);
  assert.equal(w.length, 4);
  assert.equal(w[3].count, 2);
  assert.equal(w[3].distance, 8000);
  assert.equal(w[3].time, 2400);
  assert.equal(w[2].distance, 10000);
});

test("TCX export", () => {
  const xml = toTCX({ name: "Morning <run>", points: line(1000, 3, 10) }, "Running");
  assert.match(xml, /<Activity Sport="Running">/);
  assert.match(xml, /<Notes>Morning &lt;run&gt;<\/Notes>/);
  assert.equal((xml.match(/<Trackpoint>/g) || []).length, 34);
  assert.throws(() => toTCX({ name: "x", points: [[0, 0, null, null], [0, 1, null, null]] }));
});
