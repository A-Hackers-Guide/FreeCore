// Live location in a chat, FreeMaps side (msgcard.js liveLocCard /
// readLiveRoute / liveSummary, liveloc.js).
//   node --test tests/liveloc.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { liveLocCard, readLiveRoute, liveSummary, durationLabel } from "../msgcard.js";
import { validateCard, cardShareUrl, decodeCardParam, cardToText, LOC_DURATIONS } from "../../core/messenger.js";

const SID = "AbCdEfGhIjKlMnOpQrStUv";
const UNTIL = 1_765_003_600_000;
const src = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("the live location card: no position in it, a route that asks first, survives the share URL", () => {
  const c = liveLocCard({ sid: SID, until: UNTIL, durationMs: 3600e3 });
  assert.deepEqual(validateCard(c), c);
  assert.equal(c.app, "maps");
  assert.equal(c.kind, "location");
  assert.equal(c.title, "Live location");
  assert.match(c.subtitle, /1 hour/);
  assert.equal(c.route, `#/live?sync=${SID}&until=${UNTIL}`);
  assert.deepEqual(c.data, { sync: SID, live: true, until: UNTIL });
  assert.ok(!/lat|lon|\d+\.\d{3}/.test(JSON.stringify(c)), "no coordinates anywhere in the card");
  const q = new URLSearchParams(cardShareUrl(c).split("?")[1]);
  assert.deepEqual(decodeCardParam(q.get("card")), c);
  assert.match(cardToText(c), /Open in FreeMaps: .*\/FreeMaps\/#\/live\?sync=/);
  // The route reads back to the same session.
  const [, qs] = c.route.slice(1).split("?");
  assert.deepEqual(readLiveRoute(Object.fromEntries(new URLSearchParams(qs))), { sid: SID, until: UNTIL });
  for (const bad of [{}, { sid: "short", until: UNTIL }, { sid: SID + "/x", until: UNTIL }, { sid: SID, until: "1" }, { sid: SID, until: 1.5 }, { sid: SID, until: 5 }])
    assert.equal(liveLocCard(bad), null, JSON.stringify(bad));
  assert.deepEqual(LOC_DURATIONS.map(durationLabel), ["15 min", "1 hour", "8 hours"]);
});

test("readLiveRoute reads only a well-formed ?sync=&until=", () => {
  for (const bad of [null, {}, { sync: SID }, { until: String(UNTIL) }, { sync: SID, until: "abc" }, { sync: SID, until: "0" + UNTIL }, { sync: SID, until: "1e13" },
    { sync: SID, until: String(UNTIL) + "0000" }, { sync: "<script>", until: String(UNTIL) }, { sync: [SID], until: String(UNTIL) }, { sync: SID, until: " " + UNTIL }])
    assert.equal(readLiveRoute(bad), null, JSON.stringify(bad));
});

test("liveSummary: age, straight-line distance and a rough time; nothing without my position", () => {
  const now = UNTIL - 1800e3;
  const loc = { lat: 51.5, lon: -0.12, acc: 8, got: now - 12000 };
  assert.deepEqual(liveSummary(loc, null, now), { ago: 12, dist: null, mode: null, etaMin: null });
  const near = liveSummary(loc, { lat: 51.5 + 1000 / 111195, lon: -0.12 }, now);
  assert.ok(Math.abs(near.dist - 1000) < 2);
  assert.equal(near.mode, "foot");
  assert.equal(near.etaMin, 17); // 1.3 km at 4.7 km/h
  const far = liveSummary(loc, { lat: 51.5 + 20000 / 111195, lon: -0.12 }, now);
  assert.equal(far.mode, "car");
  assert.equal(far.etaMin, 39); // 26 km at 40 km/h
  const here = liveSummary(loc, { lat: 51.5, lon: -0.12 }, now);
  assert.equal(here.dist, 0);
  assert.equal(here.etaMin, null);
  assert.equal(liveSummary(null, null, now), null);
  assert.equal(liveSummary({ lat: NaN, lon: 0 }, null, now), null);
});

test("liveloc.js: precached, no network, no storage, nothing about the friend kept after the session", () => {
  const sw = src("sw.js");
  assert.ok(sw.includes('"liveloc.js"'));
  assert.ok(+/version:\s*(\d+)/.exec(sw)[1] >= 12);
  const s = src("liveloc.js");
  assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/.test(s), "no network");
  assert.ok(!/localStorage|sessionStorage|indexedDB|store\.set|\.store\b/.test(s), "no storage");
  assert.ok(!/innerHTML|eval\(|new Function/.test(s), "no markup or eval");
  assert.match(s, /v\.loc = null;/, "the friend's position is dropped on cleanup");
  assert.match(s, /p\.simulated/, "the drive simulator is never shared as a position");
  const app = src("app.js");
  assert.match(app, /\.add\("\/live", liveView\)\s*\r?\n\s*\.add\("\/:at", atView\)/, "the /live route comes before the catch-all");
  assert.match(app, /initLiveLayer\(\)/);
  assert.match(src("navui.js"), /app\.shareLive/, "offered during navigation");
});
