import test from "node:test";
import assert from "node:assert/strict";
import * as Q from "../lib/q5.js";
const near = (a, b, eps = 0.05) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("heat index matches the NWS table", () => {
  near(Q.heatIndexF(90, 60), 100, 0.6);
  near(Q.heatIndexF(100, 50), 118, 0.6);
  near(Q.heatIndexF(86, 90), 105, 0.8); // high-humidity adjustment range
  near(Q.heatIndexF(70, 50), 69.4, 0.6); // below 80: simple formula, close to air temp
  assert.ok(Number.isNaN(Q.heatIndexF(NaN, 50)));
});
test("wind chill matches the NWS chart and only applies when cold and windy", () => {
  near(Q.windChillF(0, 15), -19, 0.5);
  near(Q.windChillF(30, 10), 21, 0.5);
  near(Q.windChillF(-20, 30), -53, 0.5);
  assert.equal(Q.windChillF(60, 20), 60);
  assert.equal(Q.windChillF(20, 2), 20);
});
test("dew point and humidity are inverse", () => {
  near(Q.dewPointC(25, 60), 16.7, 0.05);
  near(Q.dewPointC(20, 100), 20, 0.001);
  near(Q.humidityFromDew(25, Q.dewPointC(25, 60)), 60, 1e-6);
  assert.ok(Number.isNaN(Q.dewPointC(20, 0)));
  const f = Q.feelsLike({ tempC: 35, rh: 60, windKmh: 5 });
  assert.equal(f.kind, "heat index"); near(f.feelsC, 45.1, 0.6); assert.equal(f.risk, "Danger");
  const c = Q.feelsLike({ tempC: -10, rh: 50, windKmh: 30 });
  assert.equal(c.kind, "wind chill"); near(c.feelsC, -19.5, 0.3);
  assert.equal(Q.feelsLike({ tempC: 20, rh: 50 }).kind, "air");
  assert.equal(Q.feelsLike({ tempC: NaN }), null);
});
test("media size and bitrate", () => {
  assert.equal(Q.mediaSize(5000, 60), 37.5e6); // 5 Mbps for a minute = 37.5 MB
  assert.equal(Q.mediaSize(128, 3600), 57.6e6);
  near(Q.videoBitrateFor(100e6, 600, 128), 1178.67, 0.01);
  near(Q.durationFor(700e6, 1400), 4000, 1e-9);
  assert.ok(Number.isNaN(Q.mediaSize(-1, 10)));
  assert.ok(Number.isNaN(Q.videoBitrateFor(1e6, 0)));
});
test("print size and pixels", () => {
  const p = Q.printSize(6000, 4000, 300);
  assert.equal(p.wIn, 20); near(p.hIn, 13.333, 0.001); near(p.wCm, 50.8, 1e-9); assert.equal(p.mp, 24);
  assert.match(p.quality, /Excellent/);
  assert.deepEqual(Q.pixelsFor(8, 10, 300), { w: 2400, h: 3000, mp: 7.2 });
  assert.equal(Q.printSize(0, 10, 300), null);
  assert.match(Q.printQuality(72), /Too low/);
});
test("weighted average and percent errors", () => {
  assert.deepEqual(Q.weightedMean([85, 90], [2, 3]), { mean: 88, totalWeight: 5, count: 2 });
  assert.equal(Q.weightedMean([1, 2], [0, 0]), null);
  assert.equal(Q.weightedMean([1, NaN, 3], [1, 1, 1]).mean, 2);
  assert.equal(Q.percentError(9.5, 10), 5);
  near(Q.percentDifference(10, 12), 18.1818, 1e-4);
  assert.equal(Q.percentChange(50, 75), 50);
  assert.ok(Number.isNaN(Q.percentError(1, 0)));
  assert.deepEqual(Q.parseWeightedLines("85 x 2\n90, 3\n70 @ 20%\nfoo\n100\n"), [[85, 2], [90, 3], [70, 20], [100, 1]]);
});
test("loan payment and APR with fees", () => {
  near(Q.payment(200000, 6, 360), 1199.10, 0.005);
  near(Q.payment(12000, 0, 12), 1000, 1e-9);
  near(Q.aprWithFees(200000, 6, 360, 0), 6, 1e-6);
  near(Q.aprWithFees(200000, 6, 360, 4000), 6.19, 0.01);
  near(Q.aprWithFees(10000, 0, 12, 500), 9.58, 0.01);
  const c = Q.compareLoan({ amount: 200000, rate: 6, months: 360, fees: 4000 });
  near(c.interest, 231676.38, 0.5); near(c.totalCost, 235676.38, 0.5);
  assert.equal(Q.compareLoan({ amount: NaN, rate: 5, months: 12 }), null);
  assert.ok(Number.isNaN(Q.aprWithFees(1000, 5, 12, 2000)));
});
test("JSON path query", () => {
  const d = { store: { book: [{ t: "a", price: 8.95 }, { t: "b", price: 12.99 }, { t: "c", price: 8.99, isbn: "x" }, { t: "d", price: 22.99, isbn: "y" }], bicycle: { color: "red", price: 19.95 } }, "odd key": 1 };
  const v = (p) => Q.jsonPath(d, p).map((x) => x.value);
  assert.deepEqual(v("$.store.book[*].t"), ["a", "b", "c", "d"]);
  assert.deepEqual(v("$..price"), [8.95, 12.99, 8.99, 22.99, 19.95]);
  assert.deepEqual(v("$.store.book[-1].t"), ["d"]);
  assert.deepEqual(v("$.store.book[0,1].t"), ["a", "b"]);
  assert.deepEqual(v("$.store.book[1:3].t"), ["b", "c"]);
  assert.deepEqual(v("$.store.book[::-1].t"), ["d", "c", "b", "a"]);
  assert.deepEqual(v("$.store.book[?(@.price < 10)].t"), ["a", "c"]);
  assert.deepEqual(v("$.store.book[?(@.isbn && @.price > 20)].t"), ["d"]);
  assert.deepEqual(v("$.store.book[?(@.t == 'b' || @.t == 'c')].t"), ["b", "c"]);
  assert.deepEqual(v("$.store.book[?(@.t =~ /^[AB]$/i)].t"), ["a", "b"]);
  assert.deepEqual(v("$.store.book[?(@.isbn)].t"), ["c", "d"]);
  assert.deepEqual(v("store.bicycle.color"), ["red"]);
  assert.deepEqual(v("$['odd key']"), [1]);
  assert.deepEqual(v("$.nothing.here"), []);
  assert.equal(Q.jsonPath(d, "$..price")[4].path, "$.store.bicycle.price");
  assert.equal(Q.jsonPath(d, "$['odd key']")[0].path, "$['odd key']");
  assert.deepEqual(Q.jsonPath(5, ""), [{ path: "$", value: 5 }]);
  for (const bad of ["$.a[", "$..", "$.a[?(@.x ~ 1)]", "$.a[?(@.x < abc)]", "$.a[x]"]) assert.throws(() => Q.jsonPath(d, bad), /./);
  assert.throws(() => Q.jsonPath(d, "$" + ".a".repeat(2000)), /too long/);
});
test(".ics event files follow RFC 5545", () => {
  const ics = Q.buildICS({ title: "Team, sync; notes", start: new Date(Date.UTC(2026, 0, 5, 15)), end: new Date(Date.UTC(2026, 0, 5, 16)), alarmMin: 15, uid: "u1", now: new Date(Date.UTC(2026, 0, 1)), description: "line1\nline2", repeat: "WEEKLY", count: 4 });
  const lines = ics.split("\r\n");
  assert.ok(ics.endsWith("\r\n"));
  assert.ok(lines.includes("DTSTART:20260105T150000Z") && lines.includes("DTEND:20260105T160000Z"));
  assert.ok(lines.includes("SUMMARY:Team\\, sync\\; notes"));
  assert.ok(lines.includes("DESCRIPTION:line1\\nline2"));
  assert.ok(lines.includes("RRULE:FREQ=WEEKLY;COUNT=4") && lines.includes("TRIGGER:-PT15M"));
  const allDay = Q.buildICS({ title: "Holiday", allDay: true, startDate: "2026-12-31", uid: "u", now: new Date(0) }).split("\r\n");
  assert.ok(allDay.includes("DTSTART;VALUE=DATE:20261231") && allDay.includes("DTEND;VALUE=DATE:20270101"));
  for (const l of Q.buildICS({ title: "é".repeat(200), start: new Date(0), uid: "u", now: new Date(0) }).split("\r\n")) assert.ok(new TextEncoder().encode(l).length <= 75);
  assert.throws(() => Q.buildICS({ title: "x", allDay: true, startDate: "2026-02-30" }), /start date/);
  assert.throws(() => Q.buildICS({ title: "x", start: new Date(NaN) }), /start/);
  assert.throws(() => Q.buildICS({ title: "x", start: new Date(1000), end: new Date(0) }), /before/);
});
test("speed reader tokens", () => {
  assert.deepEqual(Q.splitAtOrp("Hello,"), ["H", "e", "llo,"]);
  assert.deepEqual(Q.splitAtOrp("a"), ["", "a", ""]);
  assert.equal(Q.orp("extraordinary"), 3);
  assert.deepEqual(Q.rsvpTokens("Hi there. Next, word").map((t) => t.mult), [1, 2.2, 1.5, 1]);
  assert.equal(Q.msPerWord(300), 200);
  assert.equal(Q.msPerWord(NaN), 200);
  assert.equal(Q.msPerWord(1e9), 30);
  assert.deepEqual(Q.rsvpTokens(""), []);
  assert.equal(Q.rsvpTokens("w ".repeat(300000)).length, 200000);
});
test("password strength", () => {
  assert.equal(Q.passwordStrength("").score, 0);
  assert.equal(Q.passwordStrength("password").score, 0);
  assert.equal(Q.passwordStrength("P@ssw0rd").score, 0);
  assert.equal(Q.passwordStrength("aaaaaaaaaaaaaaaa").score, 0);
  assert.ok(Q.passwordStrength("qwertyuiop123").score <= 1);
  assert.ok(Q.passwordStrength("correct horse battery staple").score >= 3);
  assert.equal(Q.passwordStrength("x7#Kq9!mZ2@vL5$w").score, 4);
  assert.equal(Q.crackTime(1, 1e10), "instantly");
  assert.equal(Q.crackTime(2 * 3600 * 100, 100), "about 1 hour");
  assert.equal(Q.crackTime(NaN, 1), "—");
});
test("speed, distance and time", () => {
  assert.equal(Q.parseHMS("1:30"), 5400);
  assert.equal(Q.parseHMS("1:30:15"), 5415);
  assert.equal(Q.parseHMS("90m"), 5400);
  assert.equal(Q.parseHMS("1h 20m"), 4800);
  assert.equal(Q.parseHMS("2.5"), 9000);
  assert.ok(Number.isNaN(Q.parseHMS("abc")) && Number.isNaN(Q.parseHMS("")) && Number.isNaN(Q.parseHMS("5 apples")));
  assert.equal(Q.fmtHMS(5400), "1:30:00");
  assert.equal(Q.fmtHMS(90061), "1d 01:01:01");
  assert.equal(Q.fmtHMS(NaN), "—");
  assert.equal(Q.solveSDT({ distance: 300, speed: 90 }).time, 12000);
  near(Q.solveSDT({ distance: 26.2188, dUnit: "mi", time: 3 * 3600, sUnit: "mph" }).speed, 8.7396, 1e-4);
  near(Q.solveSDT({ speed: 10, sUnit: "kn", time: 3600, dUnit: "nmi" }).distance, 10, 1e-9);
  assert.equal(Q.solveSDT({ distance: 5 }), null);
  assert.equal(Q.solveSDT({ distance: 5, speed: -1 }), null);
});
test("smoke-test regressions: huge numbers are rejected, not shown as Infinity", async () => {
  const D = await import("../lib/dev3.js");
  assert.equal(D.parseSemver("9".repeat(30) + ".0.0"), null);
  assert.throws(() => D.describeRange("^" + "9".repeat(30)), /too big/);
  assert.equal(D.describeRange("^1.2.3"), ">=1.2.3 <2.0.0-0");
  const T = await import("../lib/text.js");
  assert.deepEqual(T.parseCSV("﻿a;b\n\"1;2\";3"), [["a", "b"], ["1;2", "3"]]);
  assert.equal(T.detectDelimiter('"a,b,c";d\n1;2'), ";");
  assert.deepEqual(T.csvToJSON("zip,n\n007,0.5\n0,10"), [{ zip: "007", n: 0.5 }, { zip: 0, n: 10 }]);
});
