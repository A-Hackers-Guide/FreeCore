// Round-5 tests: daily challenge pick, personal-best history, cross-game achievements,
// palette-aware colour names (Checkers / Dots / Four Up fix), the new games' registry entries
// and the service-worker shell list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { featuredDaily, featuredSeed, dailyPool, dailyHistory, msToNextDay, bestHistory, recordsBroken, snapshot, achievementProgress, newUnlocks, ACHIEVEMENTS } from "../lib/progress.js";
import { dailySeed, addDays } from "../lib/rng.js";
import { colourName, playerName, palette, PALETTE_IDS } from "../lib/palette.js";
import { sideColours, sideNames } from "../games/checkers.js";
import ROUND5 from "../games/reg-round5.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const GAMES = [
  { id: "p1", cat: "puzzle", daily: true, score: "time" }, { id: "p2", cat: "puzzle", daily: true, score: "low" },
  { id: "p3", cat: "puzzle", daily: true, score: "time" }, { id: "p4", cat: "puzzle", daily: false, score: "time" },
  { id: "a1", cat: "arcade", daily: true, score: "high", kids: true }, { id: "b1", cat: "board", score: "none", isNew: true },
  { id: "c1", cat: "cards", score: "high", isNew: true },
];

test("daily challenge: one puzzle per day, from the date alone, never the same game two days running", () => {
  assert.deepEqual(dailyPool(GAMES), ["p1", "p2", "p3"]);
  const day = "2026-12-04";
  assert.equal(featuredDaily(day, GAMES), featuredDaily(day, [...GAMES].reverse()), "registry order doesn't matter");
  let prev = null;
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const d = addDays(day, i), id = featuredDaily(d, GAMES);
    assert.ok(["p1", "p2", "p3"].includes(id), "only daily puzzles");
    assert.notEqual(id, prev, "no repeat on " + d);
    assert.equal(featuredSeed(d, GAMES), dailySeed(id, d), "seed is the per-game daily seed");
    prev = id; seen.add(id);
  }
  assert.equal(seen.size, 3, "every puzzle comes up");
  assert.equal(featuredDaily(day, []), null);
});

test("daily challenge: past days with this device's results, countdown to midnight", () => {
  const today = "2026-12-04";
  const y = addDays(today, -1), yid = featuredDaily(y, GAMES);
  const log = { [y]: { [yid]: { v: 80, won: true, t: 1 } } };
  const h = dailyHistory(log, GAMES, 3, today);
  assert.equal(h.length, 3);
  assert.equal(h[2].day, today);
  assert.deepEqual(h[1].result, { v: 80, won: true, t: 1 });
  assert.equal(h[0].result, null);
  assert.equal(msToNextDay(new Date(2026, 11, 4, 23, 59, 0)), 60000);
  assert.equal(msToNextDay(new Date(2026, 11, 4, 0, 0, 0)), 86400000);
});

test("personal-best history: improvements only, lost games don't count for low/time, per difficulty", () => {
  const hist = [{ v: 100, t: 1, d: 1 }, { v: 90, t: 2, d: 1 }, { v: 120, t: 3, d: 1 }, { v: 40, t: 4, d: 1, w: false }, { v: 85, t: 5, d: 2 }, { v: null, t: 6 }, { v: 80, t: 7, d: 1 }];
  assert.deepEqual(bestHistory(hist, "low").map((r) => r.v), [100, 90, 85, 80]);
  assert.deepEqual(bestHistory(hist, "low", { diff: 1 }).map((r) => [r.v, r.prev]), [[100, null], [90, 100], [80, 90]]);
  assert.deepEqual(bestHistory(hist, "high").map((r) => r.v), [100, 120]);
  assert.equal(recordsBroken(hist, "low"), 3);
  assert.deepEqual(bestHistory(hist, "none"), []);
  assert.deepEqual(bestHistory(null, "high"), []);
});

test("achievements: snapshot, tiers and new unlocks", () => {
  const mem = {
    stats: { p1: { plays: 12, wins: 11, time: 4000 }, a1: { plays: 3, wins: 0, time: 300 }, b1: { plays: 2, wins: 1, time: 100 }, gone: { plays: 5, wins: 5 } },
    hist: { p1: [{ v: 100, t: 1 }, { v: 90, t: 2 }, { v: 80, t: 3, pl: 2 }], b1: [{ v: null, t: 1, pl: 2 }, { v: null, t: 2, pl: 3 }] },
    daily: { "2026-12-01": {}, "2026-12-02": {} }, badges: { "p1:win": 1, "first": 1 },
  };
  const s = snapshot(mem, GAMES);
  assert.equal(s.played, 3, "unknown games are ignored");
  assert.equal(s.wins, 12);
  assert.equal(s.winCats.size, 2);
  assert.equal(s.records, 2);
  assert.equal(s.multi, 3);
  assert.equal(s.badges, 1, "only game badges");
  assert.equal(s.kids, 1);
  assert.equal(s.fresh, 1); assert.equal(s.freshTotal, 2);
  assert.equal(Math.floor(s.seconds / 3600), 1);
  const p = Object.fromEntries(achievementProgress(s).map((x) => [x.id, x]));
  assert.equal(p.wins.tier, 1); assert.equal(p.wins.goal, 50); assert.equal(p.wins.done, false);
  assert.equal(p.hours.tier, 1);
  assert.equal(p.kids.tier, 0); assert.equal(p.kids.goal, 3);
  assert.equal(p.allcats.goal, 4, "every category in the registry");
  assert.equal(p.puzzles.tier, 1);
  const u = newUnlocks(s, {});
  assert.ok(u.some((x) => x.key === "wins:1" && /Champion/.test(x.label)));
  assert.ok(u.some((x) => x.key === "puzzles:1"));
  const have = Object.fromEntries(u.map((x) => [x.key, 1]));
  assert.deepEqual(newUnlocks(s, have), [], "nothing twice");
  for (const a of ACHIEVEMENTS) assert.ok(a.id && a.label && a.tiers.length && typeof a.value === "function", a.id);
});

test("colour names follow the palette (Checkers no longer says Red for orange or white pieces)", () => {
  assert.deepEqual(sideNames(sideColours("standard")), { 1: "Red", 2: "Black" });
  assert.deepEqual(sideNames(sideColours("safe")), { 1: "Orange", 2: "Black" });
  assert.deepEqual(sideNames(sideColours("contrast")), { 1: "White", 2: "Black" });
  assert.equal(colourName("#c00070"), "Magenta");
  assert.equal(colourName("#0038ff"), "Blue");
  assert.deepEqual([0, 1].map((i) => playerName(palette("safe"), i)), ["Orange", "Blue"]);
  for (const id of PALETTE_IDS) for (let i = 0; i < 4; i++) assert.ok(playerName(palette(id), i).length > 2);
  // no game hard-codes "Red" as a side name any more where the palette can change the colour
  for (const f of ["checkers.js", "dots.js", "fourup.js"]) {
    const src = readFileSync(join(root, "games", f), "utf8").replace(/\/\/[^\n]*/g, ""); // code only, not comments
    assert.ok(!/["'`]Red["'`]\s*[:,]\s*\d|: "Red"|\? "Red"/.test(src), f + " has no fixed Red label");
    assert.ok(src.includes("colourName"), f + " names colours from the palette");
  }
});

test("round-5 games: complete registry entries, files on disk, unique original names", async () => {
  assert.equal(ROUND5.length, 10);
  const { GAMES: ALL } = await import("../games/index.js");
  const names = new Set(ALL.map((g) => g.name.toLowerCase()));
  assert.equal(names.size, ALL.length, "names are unique");
  assert.equal(new Set(ALL.map((g) => g.id)).size, ALL.length, "ids are unique");
  assert.ok(ALL.filter((g) => g.kids && ROUND5.some((r) => r.id === g.id)).length >= 2, "at least two games for young kids");
  for (const g of ROUND5) {
    for (const k of ["id", "name", "cat", "genre", "desc", "color", "art"]) assert.ok(g[k], `${g.id}.${k}`);
    assert.ok(Array.isArray(g.help) && g.help.length >= 3, g.id + " help");
    assert.ok(Array.isArray(g.keys) && g.keys.length, g.id + " keys");
    assert.ok(g.touchHelp && g.padHelp, g.id + " touch / pad help");
    assert.equal(g.tv, true, g.id + " plays with a remote");
    assert.ok(["high", "low", "time", "none"].includes(g.score), g.id + " score kind");
    assert.equal(new Set((g.badges || []).map((b) => b.id)).size, (g.badges || []).length, g.id + " badge ids unique");
    for (const f of [`games/${g.id}.js`, `logic/${g.id}.js`, `tests/${g.id}.test.mjs`]) assert.ok(existsSync(join(root, f)), f);
    const src = readFileSync(join(root, "games", g.id + ".js"), "utf8");
    assert.ok(/serialize/.test(src), g.id + " saves");
    assert.ok(/announce\(/.test(src), g.id + " talks to screen readers");
    assert.ok(/reducedMotion/.test(src), g.id + " honours reduced motion");
    assert.ok(/ctx\.pal/.test(src), g.id + " uses the colour-blind aware palette");
    assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|https?:\/\//.test(src + readFileSync(join(root, "logic", g.id + ".js"), "utf8")), g.id + " never touches the network");
  }
});

test("service worker shell lists every app file, and nothing that's gone", () => {
  const sw = readFileSync(join(root, "sw.js"), "utf8");
  const shell = JSON.parse(sw.match(/shell:\s*(\[[^\]]*\])/)[1]);
  const onDisk = ["games", "lib", "logic", "icons"].flatMap((d) => readdirSync(join(root, d)).filter((f) => /\.(js|svg)$/.test(f)).map((f) => d + "/" + f));
  for (const f of onDisk) assert.ok(shell.includes(f), "sw.js shell is missing " + f);
  for (const f of shell) if (f !== "./") assert.ok(existsSync(join(root, f)), "sw.js lists a missing file " + f);
});
