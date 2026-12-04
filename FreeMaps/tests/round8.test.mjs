// Round 8: usage-policy helpers (rate gates, slot limiter, caches, offline
// budget), a static audit of how the app reaches the public services, and
// the navigation engine's new pieces (heading-aware snapping, coasting).
// The navigation simulations are in tests/navsim.test.mjs.
// Run:  node --test tests/round8.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { makeGate, makeLimiter, makeCache, queryKey, offlineBudget, OFFLINE_PER_DAY, OFFLINE_MAX_AREAS } from "../netpolicy.js";
import { NavEngine, COAST_AFTER_MS, COAST_MAX_MS } from "../nav.js";
import { buildRoute, trace } from "./navsim.mjs";

const dir = fileURLToPath(new URL("..", import.meta.url));
const src = (f) => readFileSync(dir + f, "utf8");

/* ---------------- rate gate */
test("gate: at most one call per interval, in order", async () => {
  let clock = 0;
  const g = makeGate(1000, { now: () => clock, sleep: async (ms) => { clock += ms; } });
  const starts = [];
  await Promise.all([1, 2, 3, 4].map((i) => g.run(async () => { starts.push([i, clock]); return i; })));
  assert.deepEqual(starts.map((s) => s[0]), [1, 2, 3, 4]);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i][1] - starts[i - 1][1] >= 1000, "spaced a second apart");
  assert.equal(g.sent, 4);
});

test("gate: a request cancelled while waiting never goes out", async () => {
  let clock = 0;
  const g = makeGate(1000, { now: () => clock, sleep: async (ms) => { clock += ms; } });
  const ctl = new AbortController();
  const calls = [];
  const a = g.run(async () => calls.push("a"));
  const b = g.run(async () => calls.push("b"), ctl.signal);
  ctl.abort();
  const c = g.run(async () => calls.push("c"));
  await a; await assert.rejects(b, { name: "AbortError" }); await c;
  assert.deepEqual(calls, ["a", "c"]);
  assert.equal(g.sent, 2);
});

test("typing a word quickly sends at most one suggestion request a second", async () => {
  // Simulates the search box: a debounced caller that aborts the previous request.
  let clock = 0;
  const timers = [];
  const g = makeGate(1000, { now: () => clock, sleep: (ms) => new Promise((r) => timers.push([clock + ms, r])) });
  const sentAt = [];
  let ctl = null;
  const lookup = (q) => { ctl && ctl.abort(); ctl = new AbortController(); return g.run(async () => { sentAt.push(clock); return q; }, ctl.signal).catch(() => null); };
  const pending = [];
  // A keystroke every 120 ms for 3 s; the caller's 300 ms debounce lets a request through on every 3rd pause (worst case).
  for (let t = 0; t < 3000; t += 120) {
    clock = t;
    timers.sort((x, y) => x[0] - y[0]);
    while (timers.length && timers[0][0] <= clock) timers.shift()[1]();
    await Promise.resolve();
    if (t % 360 === 0) pending.push(lookup("q" + t));
  }
  while (timers.length) { timers.sort((x, y) => x[0] - y[0]); const [at, r] = timers.shift(); clock = Math.max(clock, at); r(); await new Promise((res) => setImmediate(res)); }
  await Promise.all(pending);
  for (let i = 1; i < sentAt.length; i++) assert.ok(sentAt[i] - sentAt[i - 1] >= 1000, `requests ${sentAt[i] - sentAt[i - 1]} ms apart`);
  assert.ok(sentAt.length >= 1 && sentAt.length <= 4, `${sentAt.length} requests for one burst of typing`);
});

/* ---------------- limiter + cache */
test("limiter: never more than 2 at once", async () => {
  const lim = makeLimiter(2);
  let running = 0, peak = 0;
  const job = () => lim.run(async () => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 5)); running--; });
  await Promise.all(Array.from({ length: 7 }, job));
  assert.equal(peak, 2);
  assert.equal(lim.active, 0);
});

test("cache: expires, keeps the newest, and keys ignore case/spacing", () => {
  let now = 0;
  const c = makeCache(2, 1000, () => now);
  c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3);
  assert.equal(c.get("b"), undefined, "least recently used dropped");
  assert.equal(c.get("a"), 1);
  now = 2000;
  assert.equal(c.get("a"), undefined, "expired");
  assert.equal(queryKey("  Main  Street ", 52.5123, 13.4012), queryKey("main street", 52.5149, 13.4049));
  assert.notEqual(queryKey("main street", 52.5, 13.4), queryKey("main street", 48.1, 11.6));
});

test("offline budget: caps areas and downloads a day", () => {
  const now = 10 * 86400000;
  assert.equal(offlineBudget([], 0, now).ok, true);
  const day = Array.from({ length: OFFLINE_PER_DAY }, (_, i) => now - i * 60000);
  const r = offlineBudget(day, 3, now);
  assert.equal(r.ok, false);
  assert.match(r.reason, /a day/);
  assert.equal(offlineBudget(day.map((t) => t - 86400000), 3, now).ok, true, "yesterday's downloads don't count");
  assert.equal(offlineBudget([], OFFLINE_MAX_AREAS, now).ok, false);
});

/* ---------------- static audit of network use */
const jsFiles = readdirSync(dir).filter((f) => f.endsWith(".js") && f !== "sw.js");

test("Nominatim and the routing servers are only reached through api.js (rate-limited, cached)", () => {
  for (const f of jsFiles) {
    const s = src(f);
    if (f === "api.js") continue;
    assert.ok(!/nominatim\.openstreetmap\.org/.test(s), `${f} calls Nominatim directly`);
    assert.ok(!/valhalla1\.openstreetmap\.de|routing\.openstreetmap\.de/.test(s), `${f} calls the router directly`);
    assert.ok(!/photon\.komoot\.io/.test(s), `${f} calls Photon directly`);
  }
  const api = src("api.js");
  assert.match(api, /nominatimGate\.run\(/);
  assert.match(api, /photonGate\.run\(/);
  assert.equal((api.match(/await fetch\(/g) || []).length, 2, "only the Overpass and router helpers fetch directly");
});

test("search-as-you-type never uses Nominatim", () => {
  // Every input/keyup handler that looks things up uses api.suggest (Photon), never api.search / api.reverse.
  let found = 0;
  for (const f of jsFiles) {
    const s = src(f);
    for (const m of s.matchAll(/debounce\(async \(\) => \{([\s\S]*?)\n\s*\}, (\d+)\)/g)) {
      assert.ok(!/api\.(search|reverse|details)\(/.test(m[1]), `${f}: a debounced handler calls Nominatim`);
      if (/api\.suggest\(/.test(m[1])) { found++; assert.ok(+m[2] >= 300, `${f}: suggestions debounced only ${m[2]} ms`); }
    }
  }
  assert.ok(found >= 3, "the main search, directions and place-picker boxes were checked");
});

test("Overpass is only queried through the shared 2-slot limiter", () => {
  for (const f of jsFiles) {
    const s = src(f);
    if (/OVERPASS/.test(s) && f !== "api.js") assert.match(s, /withOverpassSlot/, `${f} queries Overpass outside the limiter`);
  }
});

test("map tiles are never bulk-downloaded", () => {
  for (const f of jsFiles) {
    const s = src(f);
    assert.ok(!/fetch\([^)]*tile\.openstreetmap|caches\.open\([^)]*\)[\s\S]{0,200}addAll\([^)]*tile/.test(s), `${f} fetches OSM tiles in bulk`);
  }
  assert.match(src("offline.js"), /offlineBudget\(/);
  assert.match(src("index.html"), /name="referrer" content="strict-origin-when-cross-origin"/);
});

/* ---------------- nav engine additions */
const START = [13.4, 52.5];
test("coasting starts after a gap, stops after the limit, and never reaches the destination", () => {
  const { route } = buildRoute(START, 90, [[{ len: 3000, name: "Ring Road", speed: 25 }, { len: 500, turn: 90, name: "Dock Road", speed: 10 }]]);
  const e = new NavEngine(route, {});
  const fixes = trace(route.coords, { speed: 25, accuracy: 5, to: 1000 });
  for (const f of fixes) e.update(f);
  const last = fixes.at(-1).timestamp;
  assert.equal(e.coast(last + COAST_AFTER_MS - 100), null, "too soon");
  const s = e.coast(last + 10000);
  assert.ok(s && s.coasting && s.onRoute);
  // (the trace's last fix stands still, so the smoothed speed is lower than 25)
  const expect = 1000 + e.speedAvg * 10;
  assert.ok(e.speedAvg > 10 && Math.abs(s.along - expect) < 30, `coasted to ${s.along.toFixed(0)}, expected ${expect.toFixed(0)}`);
  assert.equal(e.coast(last + COAST_MAX_MS + 1000), null, "gives up");
  const e2 = new NavEngine(route, {});
  for (const f of trace(route.coords, { speed: 25, accuracy: 5, from: 3300 - 300, to: 3300 })) e2.update(f);
  const s2 = e2.coast(e2.lastFix.timestamp + 30000);
  assert.ok(!s2 || (!s2.arrived && s2.along < 3500 - 39), "no arrival by guesswork");
});

test("snapping on an out-and-back road follows the direction of travel", () => {
  const { route } = buildRoute(START, 90, [[{ len: 400, name: "Lake Road" }, { len: 400, turn: 180, name: "Lake Road" }]]);
  const e = new NavEngine(route, {});
  const out = trace(route.coords, { speed: 9, accuracy: 5, to: 300 });
  for (const f of out) e.update(f);
  assert.ok(e.lastAlong > 280 && e.lastAlong < 320, `going out: ${e.lastAlong.toFixed(0)}`);
  const back = trace(route.coords, { speed: 9, accuracy: 5, from: 500, to: 520, t0: out.at(-1).timestamp + 25000 });
  let st;
  for (const f of back) st = e.update(f);
  assert.ok(st.along > 490, `coming back: ${st.along.toFixed(0)}`);
  assert.equal(st.wrongWay, false);
});

test("speech metadata says what each prompt is", () => {
  const { route } = buildRoute(START, 90, [[{ len: 600, name: "A" }, { len: 300, turn: 90, name: "B" }]]);
  const said = [];
  const e = new NavEngine(route, { speak: (t, p, m) => said.push(m) });
  for (const f of trace(route.coords, { speed: 10, accuracy: 5, dwell: 3000 })) e.update(f);
  assert.equal(said[0].kind, "start");
  assert.ok(said.some((m) => m.kind === "turn" && m.level === "now" && m.k === 1));
  assert.equal(said.at(-1).kind, "arrive");
});
