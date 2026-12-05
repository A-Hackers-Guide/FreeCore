// Round-6 tests: the five new games' registry entries, files, accessibility hooks, no network,
// the "New" flag moving to this round, and the service-worker shell list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import ROUND6 from "../games/reg-round6.js";
import ROUND5 from "../games/reg-round5.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("round-6 games: complete registry entries, files on disk, accessibility hooks, no network", async () => {
  assert.equal(ROUND6.length, 5);
  const { GAMES, byId, CATS } = await import("../games/index.js");
  assert.equal(GAMES.filter((g) => !g.dom).length, 85 + 5, "85 earlier games plus five new ones (the flashcard games are DOM-based and counted separately)");
  assert.equal(new Set(GAMES.map((g) => g.name.toLowerCase())).size, GAMES.length, "names are unique");
  assert.equal(new Set(GAMES.map((g) => g.id)).size, GAMES.length, "ids are unique");
  const genres = new Set(GAMES.filter((g) => !ROUND6.includes(g)).map((g) => g.genre.toLowerCase()));
  for (const g of ROUND6) {
    assert.ok(byId[g.id], g.id + " is registered");
    assert.ok(!genres.has(g.genre.toLowerCase()), g.id + " is a new genre");
    assert.ok(CATS.some((c) => c.id === g.cat), g.id + " category");
    for (const k of ["id", "name", "cat", "genre", "desc", "color", "art", "tour"]) assert.ok(g[k], `${g.id}.${k}`);
    assert.ok(Array.isArray(g.help) && g.help.length >= 3, g.id + " help");
    assert.ok(Array.isArray(g.keys) && g.keys.length, g.id + " keys");
    assert.ok(g.touchHelp && g.padHelp, g.id + " touch / pad help");
    assert.equal(g.tv, true, g.id + " plays with a remote");
    assert.ok(["high", "low", "time", "none"].includes(g.score), g.id + " score kind");
    assert.equal(new Set(g.badges.map((b) => b.id)).size, g.badges.length, g.id + " badge ids unique");
    assert.ok(g.badges.length >= 3, g.id + " has badges");
    assert.ok(g.art.startsWith("<svg") && !/https?:|href=/.test(g.art.replace('xmlns="http://www.w3.org/2000/svg"', "")), g.id + " art is inline");
    for (const f of [`games/${g.id}.js`, `logic/${g.id}.js`, `tests/${g.id}.test.mjs`]) assert.ok(existsSync(join(root, f)), f);
    const src = readFileSync(join(root, "games", g.id + ".js"), "utf8"), logic = readFileSync(join(root, "logic", g.id + ".js"), "utf8");
    assert.ok(/serialize/.test(src), g.id + " saves");
    assert.ok(/announce\(/.test(src), g.id + " talks to screen readers");
    assert.ok(/reducedMotion/.test(src), g.id + " honours reduced motion");
    assert.ok(/ctx\.pal/.test(src), g.id + " uses the colour-blind aware palette");
    assert.ok(/button\(/.test(src) && /key\(/.test(src) && /pointer\(/.test(src), g.id + " handles buttons (keys / pad / remote), keys and pointer");
    assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|https?:\/\//.test(src + logic), g.id + " never touches the network");
    assert.ok(!/localStorage|indexedDB/.test(src + logic), g.id + " saves only through the runner");
    assert.ok(!/document\.|window\./.test(logic), g.id + " logic is pure");
  }
});

test("the New flag moves to round 6; kids' games from both rounds stay listed", async () => {
  const { GAMES, byId } = await import("../games/index.js");
  for (const g of ROUND6) assert.equal(byId[g.id].isNew, true, g.id + " is new");
  for (const g of ROUND5) assert.ok(!byId[g.id].isNew, g.id + " is no longer new");
  for (const g of [...ROUND5, ...ROUND6].filter((x) => x.kids)) assert.equal(byId[g.id].kids, true, g.id + " for kids");
  assert.ok(GAMES.filter((g) => g.isNew).length === 5);
  assert.ok(byId.hedgehop.daily && byId.beacon.daily && byId.market.daily, "daily-seeded games");
});

test("service worker: every new file is in the shell, the list is sorted and matches the disk", () => {
  const sw = readFileSync(join(root, "sw.js"), "utf8");
  const shell = JSON.parse(sw.match(/shell:\s*(\[[^\]]*\])/)[1]);
  for (const g of ROUND6) for (const f of [`games/${g.id}.js`, `logic/${g.id}.js`]) assert.ok(shell.includes(f), f);
  assert.ok(shell.includes("games/reg-round6.js"));
  const files = shell.filter((f) => /^(games|icons|lib|logic)\//.test(f));
  assert.deepEqual(files, [...files].sort(), "sorted");
  const onDisk = ["games", "lib", "logic", "icons"].flatMap((d) => readdirSync(join(root, d)).filter((f) => /\.(js|svg)$/.test(f)).map((f) => d + "/" + f));
  assert.deepEqual([...files].sort(), onDisk.sort(), "exactly the files on disk");
  assert.ok(Number(sw.match(/version:\s*(\d+)/)[1]) >= 7, "cache version bumped");
});
