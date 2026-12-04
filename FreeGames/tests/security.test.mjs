// FreeGames security audit: everything stored can come back from a restored backup (edited by hand),
// and every link parameter can be typed by anyone. Runs data.js / pages.js / runner helpers in the
// small fake DOM + IndexedDB from tools/fake-dom.mjs.
//   node --test tests/security.test.mjs
// FG_ROOT=/old/FreeGames runs it against older files (to see which checks fail there).
import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { installFakeDom, fakeIndexedDB } from "../../tools/fake-dom.mjs";

const ROOT = process.env.FG_ROOT ? pathToFileURL(process.env.FG_ROOT.replace(/[\\/]?$/, "/")) : new URL("../", import.meta.url);
const at = (p) => new URL(p, ROOT).href;
installFakeDom({ url: "https://example.test/FreeCore/FreeGames/" });
globalThis.indexedDB = fakeIndexedDB();

const evil = '<img src=x onerror="alert(1)">';
const now = Date.now();
// A FreeGames database exactly as a hostile restored backup could leave it.
indexedDB._seed("freegames", 2, {
  meta: [
    ["settings", { sound: "yes", volume: 1e9, palette: { html: evil }, effects: "<b>", lastDiff: { cascade: 1e9, sapper: "__proto__", nope: 1 }, lastMode: { glowworm: { html: evil } }, opts: { maze: { lights: { html: evil } } } }],
    ["recent", "cascade"],
    ["favs", { length: 3 }],
    ["daily", null],
    ["dailyLog", { "2026-12-01": { sudoku: { v: { html: evil }, won: true, t: 1 } }, evil: { x: 1 } }],
    ["badges", { "cascade:win": "never", "__proto__": 5, "x:y": 1e300 }],
    ["ach", { "wins:1": Infinity, "<b>:1": 1 }],
    ["profiles", [{ id: "p1", name: { html: evil, onclick: "alert(2)", style: "background:url(https://tracker.example/x)" }, color: 1e9 }, { id: "p2", name: 42 }, "junk", null]],
    ["profile", { id: "p1" }],
    ["xp", 1e300],
    ["weekly", { week: "2026-W49", progress: { plays: "lots", wins: 1e300 }, seen: { variety: "cascade" }, done: null }],
  ],
  stats: [["cascade", { plays: "9".repeat(50), wins: -5, time: 1e308, best: { html: evil } }], ["sudoku", null], ["__proto__", { plays: 1 }], ["nope", { plays: 3 }]],
  scores: [["cascade", [{ v: 10, p: { html: evil }, t: now }, { v: "<b>", p: "x" }, null]], ["sapper", "abc"]],
  hist: [["cascade", [{ v: 5, t: now, p: { html: evil } }, { v: 9, t: now + 1 }, null, { v: Infinity }]], ["sudoku", { length: 1e9 }]],
  saves: [
    ["sapper", { mode: "solo", diff: 1, seed: 7, state: { w: 1e9, h: 1e9, n: 5, mine: [], near: [], state: [] }, time: 5 }],
    ["sudoku", { mode: { html: evil }, diff: 1, state: {} }],
    ["mines", "junk"],
  ],
  ghosts: [],
});

const scripted = (root) => root.all().filter((el) => el.attributes.some(({ name, value }) => /^on/i.test(name) || /^\s*javascript:/i.test(value) || /url\(\s*["']?(?!#)/i.test(value))); // url(#gradient) in the game art is fine
const injected = (root) => root.all().filter((el) => el.tagName === "IMG" || el.tagName === "SCRIPT");
const timed = (f) => { const t0 = Date.now(); const r = f(); return [r, Date.now() - t0]; };

let data, loading;
const loadData = () => (loading ||= (async () => { data = await import(at("lib/data.js")); await data.load(); return data; })());
test("data.load() cleans a hostile restored database (shapes, numbers, names, saves)", async () => {
  await loadData();
  const m = data.mem;
  assert.ok(Array.isArray(m.recent) && Array.isArray(m.favs), "lists stay lists");
  assert.equal(typeof m.daily, "object"); assert.notEqual(m.daily, null);
  assert.ok(m.profiles.every((p) => typeof p.name === "string" && Number.isInteger(p.color) && p.color < 8), "profile names are strings");
  assert.equal(typeof data.profileName(), "string");
  assert.ok(Number.isFinite(m.xp) && m.xp <= 1e9, "xp is clamped");
  assert.ok(Object.values(m.stats).every((s) => Number.isFinite(s.plays) && s.plays >= 0 && (s.best === null || typeof s.best === "number")));
  assert.ok(!("nope" in m.stats) && !Object.prototype.hasOwnProperty.call(m.stats, "__proto__"), "only known game ids");
  assert.ok(Object.values(m.scores).every((l) => Array.isArray(l) && l.every((e) => typeof e.v === "number" && typeof e.p === "string")));
  assert.ok(Object.values(m.hist).every((l) => Array.isArray(l)), "history entries are lists");
  assert.equal(data.getSave("sudoku"), null, "a save with an unknown mode is not offered");
  assert.equal(data.getSave("mines"), null);
  assert.equal(typeof m.settings.volume, "number"); assert.ok(m.settings.volume <= 1);
  assert.ok(["standard", "safe", "contrast"].includes(m.settings.palette));
  assert.ok(!("cascade" in m.settings.lastDiff) || m.settings.lastDiff.cascade < 3);
  assert.equal(Object.prototype.polluted, undefined);
});

test("levelInfo() can't spin on a huge or non-finite XP total", async () => {
  await loadData();
  for (const xp of [1e300, Infinity, 1e15, "1e300", -5, NaN]) {
    const [L, ms] = timed(() => data.levelInfo(xp));
    assert.ok(ms < 200, `levelInfo(${xp}) took ${ms} ms`);
    assert.ok(Number.isFinite(L.level) && L.level >= 1);
  }
  assert.equal(data.levelInfo(0).level, 1);
  assert.equal(data.levelInfo(60).level, 2);
  assert.equal(data.levelInfo(59).level, 1);
  assert.equal(data.levelInfo(180).level, 3);
});

test("pages render restored names, scores and history as text only", async () => {
  await loadData();
  const pages = await import(at("pages.js"));
  const { GAMES, byId } = await import(at("games/index.js"));
  const root = document.createElement("div");
  const [, ms] = timed(() => {
    root.append(pages.levelCard(), pages.levelCard({ compact: true }), pages.weeklyCard(), pages.achievementsPage(), pages.achievementsPage("cascade"), pages.bestsPage(),
      pages.historyChart(byId.cascade), pages.leaderboard(byId.cascade, 1), pages.personalBests(byId.cascade, 1) || "", pages.partyPage());
    for (const g of GAMES.slice(0, 30)) root.append(pages.historyChart(g), pages.leaderboard(g, 1));
  });
  assert.ok(ms < 3000, `pages took ${ms} ms`);
  assert.deepEqual(scripted(root).map((e) => e.tagName), [], "no handlers, script URLs or url() styles");
  assert.deepEqual(injected(root).map((e) => e.tagName), [], "no markup from stored values");
  assert.ok(!/\[object Object\]/.test(root.textContent), "objects never shown as [object Object]");
});

test("cleanSave() checks a saved game's envelope against the game", async () => {
  const { cleanSave } = await import(at("lib/safe.js"));
  const { byId } = await import(at("games/index.js"));
  const sapper = byId.sapper, glow = byId.glowworm;
  assert.ok(cleanSave({ mode: "solo", diff: 1, seed: 5, state: { a: 1 }, time: 3 }, sapper));
  assert.equal(cleanSave({ mode: { html: evil }, state: {} }, sapper), null);
  assert.equal(cleanSave({ diff: 1e9, state: {} }, sapper), null);
  assert.equal(cleanSave({ diff: 1, seed: -1, state: {} }, sapper), null);
  assert.equal(cleanSave({ mode: "nope", state: {} }, glow), null);
  assert.equal(cleanSave("junk", sapper), null);
  const c = cleanSave({ mode: "solo", diff: 1, state: JSON.parse('{"__proto__":{"x":1},"constructor":{"prototype":{"y":1}},"ok":[1,2]}'), time: 1e308 }, sapper);
  assert.deepEqual(Object.keys(c.state), ["ok"]);
  assert.ok(c.time <= 1e7);
  let deep = 1; for (let i = 0; i < 1000; i++) deep = [deep];
  assert.equal(cleanSave({ state: deep }, sapper), null, "nesting is capped");
  assert.equal(cleanSave({ state: { s: "x".repeat(300000) } }, sapper), null, "text is capped");
});

test("restoreState(): a hostile save (validate() fails, create throws, first draw throws) starts fresh", async () => {
  const { restoreState } = await import(at("lib/safe.js"));
  const mk = (over) => ({ validate: (s) => s.ok === true, create: (ctx, saved) => ({ saved, draw() { if (saved && saved.boom) throw new Error("draw"); }, ...over }) });
  const ctx = { g: { save() {}, restore() {} } };
  const dropped = [];
  const onDrop = (w) => dropped.push(w);
  assert.equal(restoreState(mk(), ctx, { ok: true }, { onDrop }).restored, true);
  let r = restoreState(mk(), ctx, { ok: false }, { onDrop });
  assert.equal(r.restored, false); assert.equal(r.inst.saved, null);
  r = restoreState(mk(), ctx, { ok: true, boom: true }, { onDrop });
  assert.equal(r.restored, false); assert.equal(r.inst.saved, null);
  assert.equal(dropped.length, 2, "each dropped save is reported (the runner clears it and shows a toast)");
  // the generic guard runs before the game sees anything
  r = restoreState(mk(), ctx, { ok: true, big: Array(300000).fill(0) }, { onDrop });
  assert.equal(r.restored, false);
});

test("guardRestored(): a restored game that throws later calls onFail once instead of escaping", async () => {
  const { guardRestored } = await import(at("lib/safe.js"));
  let fails = 0;
  const inst = guardRestored({ update() { throw new Error("u"); }, draw() { throw new Error("d"); }, get animating() { throw new Error("a"); } }, () => fails++);
  assert.doesNotThrow(() => { inst.update(0.1); inst.draw(); void inst.animating; });
  assert.equal(fails, 1);
});

test("link parameters are checked against the game (no huge sizes, unknown modes or script text)", async () => {
  const { linkOpts } = await import(at("lib/safe.js"));
  const { byId } = await import(at("games/index.js"));
  const g = byId.sapper;
  assert.deepEqual(linkOpts(g, { seed: "12", diff: "2", mode: "solo" }).diff, 2);
  for (const diff of ["1e9", "-1", "3", "NaN", "__proto__", "1.5", " 1"]) assert.equal(linkOpts(g, { diff }).diff, undefined, diff);
  for (const seed of ["1e99", "-5", "abc", "99999999999", "0x10"]) assert.equal(linkOpts(g, { seed }).seed, undefined, seed);
  assert.equal(linkOpts(byId.glowworm, { mode: "<img>" }).mode, undefined);
  assert.equal(linkOpts(g, { beat: "1e300" }).beat, undefined);
  assert.equal(linkOpts(g, { beat: "120", from: "‮evil<b>" + "x".repeat(99) }).from.length <= 24, true);
  assert.equal(linkOpts(g, { beat: "120", from: "‮evil" }).from, "evil");
});

test("worker jobs: arguments are checked and budgets capped before any search starts", async () => {
  const { checkJob } = await import(at("lib/safe.js"));
  assert.throws(() => checkJob("go", "aiMove", [1e9, 0, [], 1, 1, {}]));
  assert.throws(() => checkJob("hexbridge", "bestMove", [[0, 0], 1e5, 1, 1, 1, {}]));
  assert.throws(() => checkJob("go", "constructor", []));
  assert.throws(() => checkJob("__proto__", "x", []));
  assert.throws(() => checkJob("logjam", "hint", [Array(5000).fill({ x: 0, y: 0, len: 2, h: true })]));
  const [, , , , , o] = checkJob("go", "aiMove", [9, 0, [], 1, 1, { ms: 1e12 }]);
  assert.ok(o.ms <= 5000);
  const [, d] = checkJob("dockhand", "solve", [{ w: 2, h: 2, wall: [0, 0, 0, 0], goal: [0, 0, 0, 1], floor: [1, 1, 1, 1], goals: [3], boxes: [1], player: 0 }, { maxNodes: 1e12, timeMs: 0 }]);
  assert.ok(d.maxNodes <= 2e6 && d.timeMs > 0 && d.timeMs <= 8000);
});

test("a worker job that times out is never re-run on the main thread", async () => {
  const sent = [];
  globalThis.Worker = class { constructor() {} postMessage(m) { sent.push(m); } terminate() {} };
  const w = await import(at("lib/worker.js") + "?t=" + Date.now());
  const r = await w.compute("logjam", "generate", [5, 1], { timeout: 30 });
  delete globalThis.Worker;
  assert.equal(sent.length, 1);
  assert.equal(r, undefined, "the timed-out job resolves as stale instead of running inline");
});

test("the shared AI worker refuses unknown functions and bad arguments", async () => {
  const src = new URL("logic/ai-worker.js", ROOT);
  const w = new Worker(`
    const { parentPort } = require("node:worker_threads");
    globalThis.self = { postMessage: (m) => parentPort.postMessage(m) };
    import(${JSON.stringify(src.href)}).then(() => parentPort.on("message", (m) => self.onmessage({ data: m })));
    parentPort.postMessage({ ready: true });`, { eval: true });
  const replies = [];
  await new Promise((res) => w.on("message", (m) => { if (m.ready) return setTimeout(res, 300); }));
  w.on("message", (m) => replies.push(m));
  w.postMessage({ id: 1, mod: "go", fn: "constructor", args: [] });
  w.postMessage({ id: 2, mod: "go", fn: "aiMove", args: [1e9, 0, [], 1, 1, {}] });
  w.postMessage({ id: 3, mod: "toString", fn: "x", args: [] });
  w.postMessage(null);
  const t0 = Date.now();
  while (replies.length < 4 && Date.now() - t0 < 4000) await new Promise((r) => setTimeout(r, 20));
  await w.terminate();
  assert.equal(replies.length, 4, "every message answered quickly");
  assert.ok(replies.every((r) => r.error && !("result" in r)), JSON.stringify(replies));
});

test("party routes with negative / non-numeric rounds don't crash", async () => {
  const pages = await import(at("pages.js"));
  // start a party the way the page does (Start button), then ask for impossible rounds / turns
  const page = pages.partyPage();
  const start = page.querySelector("button.g-big");
  start.dispatchEvent({ type: "click" });
  for (const [r, t] of [[-1, 0], [0, -1], [NaN, 0], [1.5, 0]]) await assert.doesNotReject(async () => pages.partyPlay(r, t));
});

test("game-specific: a saved jigsaw photo must be an embedded image, never an address to fetch", async () => {
  const def = (await import(at("games/jigsaw.js"))).default;
  assert.equal(typeof def.validate, "function");
  const base = { v: 1, cols: 2, rows: 2, ph: 1, E: {}, pieces: [[0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, 2, 0], [1, 1, 0, 0, 0, 3, 0]] };
  assert.equal(def.validate({ ...base, photo: "data:image/jpeg;base64,AAAA" }), true);
  for (const photo of ["https://tracker.example/p.jpg", "javascript:alert(1)", "data:text/html;base64,AAAA", "//evil/x.png", { html: evil }])
    assert.equal(def.validate({ ...base, photo }), false, String(photo));
  assert.equal(def.validate({ ...base, cols: 1e6, rows: 1e6 }), false);
});

test("game-specific: a pasted level code can't allocate a giant string", async () => {
  const { decodeLevel, encodeLevel, blankRows } = await import(at("logic/peaks.js"));
  const ok = encodeLevel({ rows: blankRows(8, 8).map((r, i) => (i === 6 ? "P" + r.slice(1, -1) + "F" : r)), theme: "meadow" });
  const body = ok.split(".").slice(4).join(".");
  // same header and checksum scheme, body replaced by a 999,999,999-long run
  const head = ok.slice(0, ok.length - body.length);
  const checksum = (t) => { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 1679616; return h.toString(36).padStart(4, "0"); }; // logic/peaks.js
  const run = "999999999#";
  const code = head + run + checksum(head + run);
  // watch the biggest run the decoder tries to build
  const orig = String.prototype.repeat;
  let biggest = 0;
  String.prototype.repeat = function (n) { biggest = Math.max(biggest, Number(n) || 0); return n > 1e6 ? (() => { throw new RangeError("test: giant run"); })() : orig.call(this, n); };
  try { assert.throws(() => decodeLevel(code)); } finally { String.prototype.repeat = orig; }
  assert.ok(biggest <= 200 * 60, `tried to build a run of ${biggest} tiles`);
});

test("worker jobs: real positions from every computer player pass the checks (and still get an answer)", async () => {
  const { checkJob } = await import(at("lib/safe.js"));
  const go = await import(at("logic/go.js")), hex = await import(at("logic/hexbridge.js")), fj = await import(at("logic/fjord.js"));
  const lan = await import(at("logic/lantern.js")), dock = await import(at("logic/dockhand.js")), lv = await import(at("logic/dockhand-levels.js")), lj = await import(at("logic/logjam.js"));
  const jobs = [];
  for (const n of [9, 13, 19]) jobs.push(["go", "aiMove", [n, n === 19 ? 4 : 0, [go.toPt(n, 2, 2), go.toPt(n, n - 3, n - 3), go.PASS, go.toPt(n, n - 1, n - 1)], 7, 1, { komi: 6.5 }]], ["go", "deadStones", [n, 0, [go.toPt(n, 3, 3)], 7, { komi: 6.5 }]]);
  for (const n of [5, 9, 13]) { const b = hex.newBoard(n); b[0] = 1; b[n + 1] = 2; jobs.push(["hexbridge", "bestMove", [Array.from(b), n, 2, 2, 9, { last: n + 1 }]]); }
  for (const n of [7, 9]) { const s = fj.newGame(n); jobs.push(["fjord", "bestMove", [s.board.slice(), n, s.turn, s.quiet, 1, 5]], ["fjord", "bestMove", [s.board.slice(), n, 2, 0, 2, 5]]); }
  { const b = lan.newBoard(); b[112] = 1; jobs.push(["lantern", "bestMove", [b, 15, 2, 1, 3, { exact: true }]]); }
  for (const L of lv.LEVELS.slice(0, 4)) { const l = dock.parse(L.map); jobs.push(["dockhand", "solve", [l, { player: l.player, boxes: l.boxes.slice(), maxNodes: 400000, timeMs: 4000 }]]); }
  const g = lj.generate(3, 1);
  jobs.push(["logjam", "generate", [3, 2]], ["logjam", "hint", [g.pieces]]);
  for (const [mod, fn, args] of jobs) {
    const clean = structuredClone(args); // what the worker receives
    assert.doesNotThrow(() => checkJob(mod, fn, clean), `${mod}.${fn} refused a real position`);
  }
  // and the inline path still returns a move for a real go position
  globalThis.Worker = undefined;
  const w = await import(at("lib/worker.js") + "?real=" + Date.now());
  const m = await w.compute("go", "aiMove", [9, 0, [go.toPt(9, 4, 4)], 3, 0, { komi: 6.5 }]);
  assert.ok(Number.isInteger(m), "the computer still answers: " + m);
});
