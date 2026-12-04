import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../lib/cal.js";
import { sunTimes, sunPosition, moonInfo, moonPhaseTime, CITIES } from "../lib/sun.js";

const near = (ms, iso, minutes = 2) => assert.ok(Math.abs(ms - Date.parse(iso)) <= minutes * 60000, `${new Date(ms).toISOString()} vs ${iso}`);

test("zone offsets and wall time → UTC", () => {
  assert.equal(C.zoneOffset("Asia/Kolkata", Date.UTC(2026, 0, 1)), 330);
  assert.equal(C.zoneOffset("America/New_York", Date.UTC(2026, 0, 15)), -300);
  assert.equal(C.zoneOffset("America/New_York", Date.UTC(2026, 6, 15)), -240);
  assert.equal(C.zoneOffset("UTC"), 0);
  assert.equal(C.zonedToUtc(2026, 7, 1, 9, 0, "Europe/London"), Date.UTC(2026, 6, 1, 8, 0));
  assert.equal(C.zonedToUtc(2026, 1, 1, 0, 0, "Asia/Tokyo"), Date.UTC(2025, 11, 31, 15, 0));
  // 02:30 on the US spring-forward day doesn't exist: lands an hour later in EDT.
  assert.equal(C.zonedToUtc(2026, 3, 8, 2, 30, "America/New_York"), Date.UTC(2026, 2, 8, 7, 30));
  // 01:30 on fall-back day happens twice: the first (EDT) one is used.
  assert.equal(C.zonedToUtc(2026, 11, 1, 1, 30, "America/New_York"), Date.UTC(2026, 10, 1, 5, 30));
  assert.equal(C.offsetLabel(330), "UTC+5:30"); assert.equal(C.offsetLabel(-300), "UTC−5");
  assert.ok(C.isDST("Europe/Paris", Date.UTC(2026, 6, 1))); assert.ok(!C.isDST("Europe/Paris", Date.UTC(2026, 0, 1)));
  assert.ok(C.isDST("Australia/Sydney", Date.UTC(2026, 0, 1)));
  assert.ok(!C.observesDST("Asia/Tokyo"));
  const p = C.zoneParts("Asia/Tokyo", Date.UTC(2026, 0, 1, 15, 30));
  assert.deepEqual([p.y, p.m, p.d, p.hh, p.mm, p.wd], [2026, 1, 2, 0, 30, 5]);
});
test("zone search", () => {
  const zones = ["Europe/London", "America/Los_Angeles", "Asia/Kolkata", "America/Argentina/Buenos_Aires", "Europe/Paris"];
  assert.equal(C.searchZones("PST", zones)[0], "America/Los_Angeles");
  assert.equal(C.searchZones("ist", zones)[0], "Asia/Kolkata");
  assert.equal(C.searchZones("lond", zones)[0], "Europe/London");
  assert.equal(C.searchZones("buenos", zones)[0], "America/Argentina/Buenos_Aires");
  assert.equal(C.searchZones("new york", zones)[0], "America/New_York");
  assert.deepEqual(C.searchZones("", zones), []);
});
test("weeks", () => {
  assert.deepEqual(C.isoWeek("2026-12-03"), { year: 2026, week: 49, day: 4 });
  assert.deepEqual(C.isoWeek("2021-01-03"), { year: 2020, week: 53, day: 7 });
  assert.deepEqual(C.isoWeek("2024-12-30"), { year: 2025, week: 1, day: 1 });
  assert.equal(C.isoWeekString("2026-01-01"), "2026-W01-4");
  assert.equal(C.weeksInYear(2020), 53); assert.equal(C.weeksInYear(2026), 53); assert.equal(C.weeksInYear(2025), 52);
  const r = C.isoWeekRange(2026, 1);
  assert.equal(C.isoDate(r.start), "2025-12-29"); assert.equal(C.isoDate(r.end), "2026-01-04");
  assert.equal(C.usWeek("2026-01-01"), 1); assert.equal(C.usWeek("2026-01-04"), 2); assert.equal(C.usWeek("2026-12-31"), 53);
  assert.equal(C.dayOfYear("2024-12-31"), 366);
});
test("month grid", () => {
  const g = C.monthGrid(2026, 1, 1); // February 2026 starts on a Sunday
  assert.equal(g[0].cells[0].day, 26); assert.ok(!g[0].cells[0].inMonth); assert.equal(g[0].cells[6].day, 1);
  assert.equal(g.length, 5); assert.equal(g[0].week, 5);
  const s = C.monthGrid(2026, 1, 0);
  assert.equal(s[0].cells[0].day, 1); assert.equal(s.length, 4);
  assert.equal(C.monthGrid(2026, 1, 6)[0].cells[0].wd, 6);
});
test("hiit plan and durations", () => {
  assert.equal(C.parseSecs("1:30"), 90); assert.equal(C.parseSecs("45"), 45); assert.equal(C.parseSecs("2m 5s"), 125); assert.equal(C.parseSecs("1:00:00"), 3600);
  assert.ok(Number.isNaN(C.parseSecs("abc")));
  assert.equal(C.fmtSecs(65), "1:05"); assert.equal(C.fmtSecs(3725), "1:02:05");
  const p = C.hiitPlan({ warm: 60, work: 20, rest: 10, rounds: 8, sets: 2, setRest: 60, cool: 0 });
  assert.equal(p[0].kind, "warm");
  assert.equal(p.filter((x) => x.kind === "work").length, 16);
  assert.equal(p.filter((x) => x.kind === "rest").length, 14);
  assert.equal(p.filter((x) => x.kind === "setrest").length, 1);
  assert.equal(p.reduce((a, x) => a + x.dur, 0), 60 + 16 * 20 + 14 * 10 + 60);
});
test("tempo, taps, chess", () => {
  assert.equal(C.tempoName(120), "Allegro"); assert.equal(C.tempoName(60), "Larghetto"); assert.equal(C.tempoName(250), "Prestissimo");
  assert.equal(C.tapBpm([0, 500, 1000, 1500]), 120); assert.equal(C.tapBpm([0]), null);
  assert.equal(C.chessAfterMove(60000, 5000, { mode: "fischer", inc: 2 }), 57000);
  assert.equal(C.chessAfterMove(60000, 1000, { mode: "bronstein", inc: 2 }), 60000);
  assert.equal(C.chessAfterMove(60000, 5000, { mode: "bronstein", inc: 2 }), 57000);
  assert.equal(C.chessAfterMove(60000, 1500, { mode: "delay", inc: 2 }), 60000);
  assert.equal(C.chessAfterMove(60000, 5000, { mode: "delay", inc: 2 }), 57000);
});
test("sunrise and sunset (NOAA)", () => {
  let r = sunTimes(Date.UTC(2024, 5, 21), 51.5074, -0.1278); // London, solstice: 04:43 / 21:21 BST
  near(r.sunrise, "2024-06-21T03:43Z"); near(r.sunset, "2024-06-21T20:21Z"); near(r.noon, "2024-06-21T12:02Z");
  r = sunTimes(Date.UTC(2024, 11, 21), 40.7128, -74.006); // New York: 07:16 / 16:32 EST
  near(r.sunrise, "2024-12-21T12:16Z"); near(r.sunset, "2024-12-21T21:32Z");
  r = sunTimes(Date.UTC(2024, 0, 1), -33.8688, 151.2093); // Sydney: 05:47 / 20:09 AEDT
  near(r.sunrise, "2023-12-31T18:47Z"); near(r.sunset, "2024-01-01T09:09Z");
  assert.ok(r.dayLength > 14 * 3600000);
  assert.equal(sunTimes(Date.UTC(2024, 11, 21), 69.65, 18.95).polar, "night");
  assert.equal(sunTimes(Date.UTC(2024, 5, 21), 69.65, 18.95).polar, "day");
  const pos = sunPosition(Date.UTC(2024, 5, 21, 12, 2), 51.5074, -0.1278);
  assert.ok(Math.abs(pos.altitude - 62) < 0.5 && Math.abs(pos.azimuth - 180) < 2);
});
test("moon phases (Meeus)", () => {
  near(moonPhaseTime(0, 0), "2000-01-06T18:14Z", 5);
  near(moonPhaseTime(299, 0.5), "2024-03-25T07:00Z", 5);
  const m = moonInfo(Date.parse("2024-04-08T12:00Z")); // eclipse day, new moon 18:21 UTC
  assert.equal(m.name, "New moon"); assert.ok(m.illum < 0.01);
  near(m.nextNew, "2024-04-08T18:21Z", 5);
  const f = moonInfo(Date.parse("2024-03-25T07:00Z"));
  assert.equal(f.name, "Full moon"); assert.ok(f.illum > 0.99);
  assert.ok(CITIES.length >= 150 && CITIES.every((c) => Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180 && c.tz));
});
