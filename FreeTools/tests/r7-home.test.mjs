// Round 7 home page: most used on this device, tool of the day, category previews, search ranking.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as H from "../lib/home.js";
import { TOOLS, CATS, searchTools } from "../registry.js";

const DAY = 86400000, now = Date.UTC(2026, 11, 4);

test("most used: counts fade with time, single opens are ignored, junk is skipped", () => {
  const uses = { a: [10, now - 90 * DAY], b: [4, now - DAY], c: [1, now], d: [3, now - 2 * DAY], e: "junk", f: [5, NaN] };
  // a: 10 × 0.5^3 = 1.25; b: 4 × ~0.977 = 3.9; d: 3 × ~0.955 = 2.9
  assert.deepEqual(H.rankUses(uses, 8, now), ["b", "d", "a"]);
  assert.deepEqual(H.rankUses(uses, 1, now), ["b"]);
  assert.deepEqual(H.rankUses(null), []); assert.deepEqual(H.rankUses({}, -1), []);
  // Equal scores: most recent first
  assert.deepEqual(H.rankUses({ x: [2, now - 5], y: [2, now - 5 + 0] }, 2, now - 5), ["x", "y"]);
});

test("tool of the day: same all day, changes daily, covers every tool, honours skips", () => {
  const d = H.dayNumber(new Date(2026, 11, 4, 0, 1)), d2 = H.dayNumber(new Date(2026, 11, 4, 23, 59));
  assert.equal(d, d2);
  assert.equal(H.dayNumber(new Date(2026, 11, 5, 0, 0)), d + 1);
  const a = H.toolOfTheDay(TOOLS, { day: d }), b = H.toolOfTheDay(TOOLS, { day: d + 1 });
  assert.ok(a && b && a.id !== b.id);
  assert.equal(H.toolOfTheDay(TOOLS, { day: d }).id, a.id, "stable");
  const seen = new Set();
  for (let i = 0; i < TOOLS.length; i++) seen.add(H.toolOfTheDay(TOOLS, { day: d + i }).id);
  assert.equal(seen.size, TOOLS.length, "every tool once per cycle");
  assert.notEqual(H.toolOfTheDay(TOOLS, { day: d, skip: [a.id] }).id, a.id);
  assert.notEqual(H.toolOfTheDay(TOOLS, { day: d, offset: 1 }).id, a.id, "Another gives a different one");
  assert.ok(H.toolOfTheDay(TOOLS, { day: d, prefer: (t) => t.tv }).tv, "TV prefers remote-friendly tools");
  assert.equal(H.toolOfTheDay([], { day: d }), null);
  assert.equal(H.toolOfTheDay([{ id: "only" }], { day: d, skip: ["only"] }).id, "only", "never empty when everything is skipped");
  assert.ok(H.toolOfTheDay(TOOLS, { day: -5 }), "negative days work");
});

test("category previews: used tools first, then the usual order; sizes per screen", () => {
  const math = TOOLS.filter((t) => t.cat === "math");
  const p = H.categoryPreview(math, ["stats", "nope", "loan"], 4);
  assert.deepEqual(p.shown.map((t) => t.id), ["stats", "loan", math[0].id, math[1].id]);
  assert.equal(p.more, math.length - 4);
  assert.equal(H.categoryPreview(math, [], 999).more, 0);
  assert.equal(H.previewCount("phone"), 4); assert.equal(H.previewCount("tv"), 6); assert.equal(H.previewCount("desktop", 1280), 8); assert.equal(H.previewCount("tablet", 800), 6);
  // Home stays short: previews for every category are a small fraction of all tools
  const n = CATS.reduce((s, c) => s + Math.min(H.previewCount("phone"), TOOLS.filter((t) => t.cat === c.id).length), 0);
  assert.ok(n <= 40 && TOOLS.length > 300);
});

test("search: short words don't match inside other words; ranking stays fast", () => {
  assert.equal(searchTools("eta")[0].id, "speeddist");
  assert.ok(searchTools("read faster").some((t) => t.id === "speedread"));
  assert.ok(searchTools("humidex").some((t) => t.id === "feelslike"));
  assert.ok(searchTools("credit card validator").slice(0, 3).some((t) => t.id === "checkdigit"));
  // One typo: a near-miss on a tool's own name beats one in another tool's keywords
  assert.equal(searchTools("invoce")[0].id, "invoice"); assert.equal(searchTools("calender")[0].id, "calendar"); assert.equal(searchTools("stopwach")[0].id, "stopwatch");
  const t0 = performance.now();
  for (const q of ["p", "pd", "pdf", "pdf merge", "convert units", "timer", "qr code", "xyzzy", "colour pickr", "a".repeat(200)]) searchTools(q);
  assert.ok(performance.now() - t0 < 500, "10 searches over 300+ tools in well under a second");
});

test("home and service worker: new modules cached, version bumped", () => {
  const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const f of ["lib/home.js", "lib/numparse.js", "tools/r7.js", "lib/r7.js"]) assert.ok(sw.includes(`"${f}"`), f);
  assert.match(sw, /version: (\d+)/); assert.ok(Number(sw.match(/version: (\d+)/)[1]) >= 7);
  const app = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /\.add\("\/all"/, "A–Z route");
  assert.match(app, /import\(`\.\/tools\/\$\{t\.mod\}\.js`\)/, "tool modules load on demand");
});
