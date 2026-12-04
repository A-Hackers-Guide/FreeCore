// Node tests for the DOM-free parts of core: duration formatting, app data
// ownership, scoped backup / restore / clear (localStorage side) and the QR encoder.
//   node --test tools/test-core.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { durationText, appDataPrefixes, nameBelongsTo, appOfKey } from "../core/pure.js";
import { encodeQR, toSVG } from "../core/qr.js";

// The formula fmt.duration used before the fix, for regression comparison.
const oldDuration = (sec) => {
  sec = Math.round(sec);
  if (sec < 60) return sec + " s";
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

test("fmt.duration known answers", () => {
  const cases = [[0, "0 s"], [42, "42 s"], [59.4, "59 s"], [59.6, "1 min"], [60, "1 min"], [89, "1 min"], [90, "2 min"], [600, "10 min"],
    [3569, "59 min"], [3570, "1 h 0 min"], [3599, "1 h 0 min"], [3600, "1 h 0 min"], [5400, "1 h 30 min"], [7199, "2 h 0 min"], [7200, "2 h 0 min"],
    [86399, "24 h 0 min"], [90061, "25 h 1 min"]];
  for (const [s, want] of cases) assert.equal(durationText(s), want, `durationText(${s})`);
});

test("fmt.duration never shows 60 min and only differs from the old output where it did", () => {
  for (let s = 0; s < 3 * 86400; s += 7) {
    const now = durationText(s), was = oldDuration(s);
    assert.ok(!/\b60 min/.test(now), `${s} -> ${now}`);
    if (!/\b60 min/.test(was)) assert.equal(now, was, `changed for ${s}`);
  }
});

test("app data prefixes and ownership", () => {
  assert.deepEqual(appDataPrefixes("music"), ["freemusic"]);
  assert.deepEqual(appDataPrefixes("math"), ["freearithmetic", "freemath"]);
  assert.deepEqual(appDataPrefixes("hub"), ["freecore"]);
  assert.ok(nameBelongsTo("freemusic.queue", "music"));
  assert.ok(nameBelongsTo("freemusic-files", "music"));
  assert.ok(nameBelongsTo("freemusic", "music"));
  assert.ok(nameBelongsTo("FreeMusic-v6", "music"));
  assert.ok(!nameBelongsTo("freemusicx.a", "music"));
  assert.ok(!nameBelongsTo("freemaps.x", "math"));
  assert.ok(nameBelongsTo("freemath.profile", "math"));
  const ids = ["hub", "music", "maps", "math"];
  assert.equal(appOfKey("freecore.theme", ids), "hub");
  assert.equal(appOfKey("freemaps-offline", ids), "maps");
  assert.equal(appOfKey("other.key", ids), null);
});

/* ------------------------------------------------ suite.js with a fake localStorage */
function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}
globalThis.self ??= globalThis;
globalThis.location ??= { origin: "http://test" };
const suite = await import("../core/suite.js");

test("makeBackup({ apps }) only takes those apps; full backup takes all Free keys", async () => {
  globalThis.localStorage = fakeStorage({ "freecore.theme": '"dark"', "freemusic.queue": "[1]", "freemaps.home": "{}", "freemath.p": "1", "other.x": "1" });
  const all = await suite.makeBackup();
  assert.deepEqual(Object.keys(all.localStorage).sort(), ["freecore.theme", "freemaps.home", "freemath.p", "freemusic.queue"]);
  assert.equal(all.apps, undefined);
  const one = await suite.makeBackup({ apps: ["music"] });
  assert.deepEqual(Object.keys(one.localStorage), ["freemusic.queue"]);
  assert.deepEqual(one.apps, ["music"]);
  const math = await suite.makeBackup({ apps: ["math"] });
  assert.deepEqual(Object.keys(math.localStorage), ["freemath.p"]);
});

test("restoring a single-app backup with replace leaves other apps alone", async () => {
  globalThis.localStorage = fakeStorage({ "freemusic.queue": "[1]", "freemusic.old": "x", "freemaps.home": "{}" });
  const data = { app: "FreeCore", apps: ["music"], localStorage: { "freemusic.queue": "[2]", "freemaps.home": '"evil"' }, indexedDB: {} };
  await suite.restoreBackup(data, { replace: true });
  assert.deepEqual(localStorage.dump(), { "freemusic.queue": "[2]", "freemaps.home": "{}" });
});

test("restoreBackup(data, { apps }) restores only the chosen apps", async () => {
  globalThis.localStorage = fakeStorage({});
  const data = { app: "FreeCore", localStorage: { "freemusic.a": "1", "freemaps.b": "2", "freecore.theme": '"dark"' }, indexedDB: {} };
  const n = await suite.restoreBackup(data, { apps: ["maps", "hub"] });
  assert.equal(n, 2);
  assert.deepEqual(localStorage.dump(), { "freemaps.b": "2", "freecore.theme": '"dark"' });
  await assert.rejects(suite.restoreBackup({ app: "Other" }));
});

test("backupContents counts settings and items per app", () => {
  const c = suite.backupContents({ localStorage: { "freemusic.a": "1", "freemusic.b": "1", "freecore.x": "1" }, indexedDB: { freenotes: { stores: { notes: [[1, {}], [2, {}]], tasks: [[1, {}]] } } } });
  assert.deepEqual(c, [{ id: "hub", settings: 1, items: 0 }, { id: "music", settings: 2, items: 0 }, { id: "notes", settings: 0, items: 3 }]);
});

test("clearAppData removes only that app's keys and refuses the hub", async () => {
  globalThis.localStorage = fakeStorage({ "freemusic.a": "1", "freemusic-x": "1", "freemusicx.keep": "1", "freemaps.keep": "1", "freecore.keep": "1" });
  const r = await suite.clearAppData("music");
  assert.equal(r.keys, 2);
  assert.deepEqual(Object.keys(localStorage.dump()).sort(), ["freecore.keep", "freemaps.keep", "freemusicx.keep"]);
  await assert.rejects(suite.clearAppData("hub"));
  await assert.rejects(suite.clearAppData("nope"));
});

/* ----------------------------------------------------------------------- QR */
test("core QR encoder: textbook sizes and a valid SVG", () => {
  const a = encodeQR("HELLO WORLD", { ecl: "M", boostEcl: false });
  assert.equal(a.version, 1); assert.equal(a.size, 21); assert.equal(a.mode, "alnum");
  const u = encodeQR("https://a-hackers-guide.github.io/FreeCore/FreeWeather/#/radar");
  assert.equal(u.size, u.version * 4 + 17);
  // Finder pattern corners are dark, separators light.
  for (const [x, y] of [[0, 0], [u.size - 1, 0], [0, u.size - 1]]) assert.ok(u.get(x, y));
  assert.ok(!u.get(7, 7));
  const svg = toSVG(u);
  assert.match(svg, /^<svg [^>]*viewBox="0 0 \d+ \d+"/);
  assert.throws(() => encodeQR("x".repeat(3000), { ecl: "L" }));
});
