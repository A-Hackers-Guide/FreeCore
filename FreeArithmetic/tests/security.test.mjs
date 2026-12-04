// Security tests for FreeArithmetic (audit 2026-12): restored backups,
// progress files, typed answers, assignment links and privacy wording. Run:
//   node --test tests/security.test.mjs
// Every test except the "no network" check failed before its fix (a hang,
// a stack overflow, markup or a remote address getting through, a crash on
// start). Tests that could hang run in a worker with a time limit. Each test
// imports what it needs itself, so one missing fix fails only its own test.
import test from "node:test";
import assert from "node:assert/strict";
import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { installFakeDom, fakeIndexedDB } from "../../tools/fake-dom.mjs";

const HERE = new URL("../", import.meta.url);

/* ------------------------------------------------- worker side (hangs) */
if (!isMainThread) {
  const { job, arg } = workerData;
  let out;
  if (job === "level") { const { playerLevel } = await import(new URL("engine/mastery.js", HERE)); out = playerLevel(arg); }
  if (job === "check") { const { check } = await import(new URL("engine/check.js", HERE)); out = arg.map(([s, a]) => check(s, a).ok); }
  if (job === "eval") {
    const { evalStr, ExprError } = await import(new URL("engine/expr.js", HERE));
    out = arg.map((s) => { try { return String(evalStr(s)); } catch (e) { return e instanceof ExprError ? "ExprError" : e.name; } });
  }
  parentPort.postMessage(out);
}
const inWorker = (job, arg, ms = 4000) => new Promise((resolve, reject) => {
  const w = new Worker(new URL(import.meta.url), { workerData: { job, arg } });
  const t = setTimeout(() => { w.terminate(); reject(new Error(`still running after ${ms} ms (hang)`)); }, ms);
  w.once("message", (m) => { clearTimeout(t); w.terminate(); resolve(m); });
  w.once("error", (e) => { clearTimeout(t); reject(e); });
});

if (isMainThread) {
  installFakeDom({ url: "https://example.test/FreeCore/FreeArithmetic/" });
  globalThis.indexedDB = fakeIndexedDB();
}
const EVIL = "https://evil.example/x.png";
const BOOM = { toString: 1 }; // throws when turned into text
const isPlain = (s) => typeof s === "string" && !/[<>]/.test(s) && !s.includes("url(");

// A backup restore writes these straight into IndexedDB.
const HOSTILE = {
  id: "a1",
  name: { style: `background:url(${EVIL})` },
  avatar: { html: `<img src=${EVIL}>` },
  color: `red;background:url(${EVIL})`,
  grade: "<b>",
  xp: 1e300,
  skills: { "s-1": { s: "<style>*{}</style>", b: 1e300, n: -5, c: 9, area: "<x>", last: "x" }, __proto__: { s: 1 }, ["x".repeat(500)]: { s: 1 } },
  days: { "2026-12-01": { q: "</title><style>*{background:url(x)}</style>", c: BOOM, ms: 1e300, skills: [BOOM, "s-1"] }, "<x>": { q: 1 } },
  mistakes: Array.from({ length: 2000 }, () => ({ skill: "s-1", seed: 1, given: "x".repeat(5000), mode: BOOM })),
  tests: Array.from({ length: 500 }, () => ({ title: { html: "<img>" }, correct: 1e300, total: "x" })),
  assigned: [{ link: "javascript:alert(1)", title: "x" }, { link: "https://example.test/FreeCore/FreeArithmetic/#/assign?s=a", title: "y".repeat(5000), skills: ["a", BOOM] }],
  settings: { goal: 1e300, keypad: "<x>", sound: "yes", unknown: 1 },
  badges: { first: BOOM, ok: 5 },
  frozen: ["<x>", "2026-11-30"],
  shields: 1e9,
  extra: "dropped",
};

/* ------------------------------------------------------ restored profiles */

test("a huge XP from a backup doesn't freeze the level display", async () => {
  const r = await inWorker("level", 1e300);
  assert.ok(Number.isFinite(r.level) && r.level >= 1, JSON.stringify(r));
  for (const x of [NaN, -1, "<b>"]) assert.equal((await inWorker("level", x)).level, 1);
});

test("restored profiles are rebuilt: text names, finite capped numbers, #hex colours", async () => {
  const core = await import(new URL("../core/core.js", HERE));
  const db = core.openDB("freearithmetic", ["meta", "profiles"]);
  await db.put("meta", "profiles", ["a1", { x: 1 }, "<img>"]);
  await db.put("meta", "active", "a1");
  await db.put("meta", "app", { classroom: "yes", injected: 1 });
  await db.put("profiles", "a1", HOSTILE);
  const store = await import(new URL("ui/store.js", HERE));
  await store.load();
  const p = store.me();
  assert.ok(p, "the profile still loads");
  assert.deepEqual(store.profiles().map((x) => x.id), ["a1"]);
  assert.ok(isPlain(p.name) && p.name.length <= 40);
  assert.ok(isPlain(p.avatar) && typeof p.avatar === "string");
  assert.match(p.color, /^#[0-9a-f]{3,6}$/i);
  assert.ok(Number.isFinite(p.xp) && p.xp <= 1e9);
  assert.doesNotThrow(() => `${p.name} ${p.avatar} ${p.xp.toLocaleString()}`);
  for (const [k, s] of Object.entries(p.skills)) {
    assert.ok(k.length <= 120);
    for (const v of ["s", "b", "n", "c"]) assert.ok(Number.isFinite(s[v]), k + "." + v);
    assert.ok(s.s >= 0 && s.s <= 100 && s.c <= s.n);
  }
  assert.equal(Object.getPrototypeOf(p.skills), Object.prototype);
  assert.deepEqual(Object.keys(p.days), ["2026-12-01"]);
  for (const d of Object.values(p.days)) assert.ok(Number.isFinite(d.q) && Number.isFinite(d.c) && d.skills.every((x) => typeof x === "string"));
  assert.ok(p.mistakes.length <= 300 && p.mistakes.every((m) => m.given.length <= 80 && typeof m.mode === "string"));
  assert.ok(p.tests.length <= 60 && p.tests.every((t) => isPlain(t.title) && Number.isFinite(t.correct) && t.correct <= t.total));
  assert.equal(p.assigned.length, 1);
  assert.ok(p.assigned[0].title.length <= 80);
  assert.ok(Number.isInteger(p.settings.goal) && p.settings.goal <= 500);
  assert.equal(p.settings.sound, true);
  assert.equal(p.settings.keypad, "auto");
  assert.ok(!("unknown" in p.settings) && !("extra" in p));
  assert.deepEqual(p.frozen, ["2026-11-30"]);
  assert.ok(p.shields <= 2);
  assert.deepEqual(Object.keys(p.badges), ["ok"]);
  assert.deepEqual(store.mem.app, { classroom: false });
  // The parent chart and medals put these numbers into markup.
  const { medal } = await import(new URL("ui/common.js", HERE));
  for (const v of ["<style>*{background:url(x)}</style>", BOOM, 1e300]) {
    let html = "";
    assert.doesNotThrow(() => { html = medal(v).innerHTML; });
    assert.ok(!/<style|url\(/i.test(html), html);
  }
});

test("progress files: size cap, shape check, cleaned like a restore", async () => {
  const store = await import(new URL("ui/store.js", HERE));
  const big = { size: 50 * 1024 * 1024, text: async () => { throw new Error("read a huge file"); } };
  await assert.rejects(store.readProgressFile(big), /too big/);
  await assert.rejects(store.readProgressFile({ size: 10, text: async () => "{not json" }), /couldn't be read/);
  await assert.rejects(store.importProfile({ profile: { skills: "x" } }), /isn't a FreeArithmetic progress file/);
  await assert.rejects(store.importProfile({ profile: BOOM }));
  const json = JSON.stringify({ app: "FreeArithmetic", profile: { ...HOSTILE, mistakes: [], skills: { a: { s: 50, n: 2, c: 1 } } } });
  const data = await store.readProgressFile({ size: json.length, text: async () => json });
  const p = await store.importProfile(data);
  assert.ok(isPlain(p.name) && p.xp <= 1e9 && /^#/.test(p.color));
  assert.notEqual(p.id, "a1");
  // profiles.js reads the file through the capped reader.
  assert.match(readFileSync(new URL("ui/profiles.js", HERE), "utf8"), /store\.readProgressFile\(/);
});

test("assignments: stored links and titles are capped", async () => {
  const store = await import(new URL("ui/store.js", HERE));
  const p = store.me();
  const before = p.assigned.length;
  store.addAssigned({ link: "javascript:alert(1)", title: "x" });
  assert.equal(store.me().assigned.length, before);
  store.addAssigned({ link: "https://example.test/FreeCore/FreeArithmetic/#/assign?s=b", title: "<img src=x>" + "t".repeat(10000), skills: Array.from({ length: 5000 }, (_, i) => "s" + i), n: 1e9 });
  const a = store.me().assigned[0];
  assert.ok(a.title.length <= 80 && a.skills.length <= 40 && a.n <= 100, JSON.stringify(a).slice(0, 200));
  const modes = readFileSync(new URL("ui/modes.js", HERE), "utf8");
  assert.match(modes, /const ids = .*\.slice\(0, 40\)/, "assignPage takes at most 40 skills from a link");
  assert.match(modes, /const title = .*\.slice\(0, 80\)/, "and a short title");
});

/* ------------------------------------------------------ typed answers */

test("answer checking: long unit-like answers don't take exponential time", async () => {
  const num = { kind: "num", value: 1 }, unit = { kind: "num", value: 1, unit: "cm" };
  const r = await inWorker("check", [
    ["1" + "a".repeat(40) + "!", num], ["1 " + "ab ".repeat(30) + "?", unit], ["1" + "a/".repeat(40) + "!", num],
    ["1" + "a".repeat(5000), num], ["3 cm", unit], ["1", num],
  ]);
  assert.deepEqual(r, [false, false, false, false, false, true]);
});

test("expressions: factorial of a huge number, deep nesting and long input are refused quickly", async () => {
  const r = await inWorker("eval", ["1e20!", "171!", "5!", "(".repeat(20000) + "1" + ")".repeat(20000), "-".repeat(20000) + "1", "2^".repeat(5000) + "2", "x".repeat(40000)]);
  assert.equal(r[0], "Infinity");
  assert.equal(r[1], "Infinity");
  assert.equal(r[2], "120");
  for (const x of r.slice(3)) assert.equal(x, "ExprError");
  const { parse, ExprError } = await import(new URL("engine/expr.js", HERE));
  assert.throws(() => parse("(".repeat(300) + "1" + ")".repeat(300)), ExprError);
  assert.doesNotThrow(() => parse("(".repeat(50) + "1" + ")".repeat(50)));
});

/* ------------------------------------------------------------ privacy */

test("voice input says it may use an online service", () => {
  const play = readFileSync(new URL("ui/play.js", HERE), "utf8");
  assert.doesNotMatch(play, /nothing is sent anywhere/i, "the helper used to promise nothing is sent, next to a voice button");
  const fx = readFileSync(new URL("ui/fx.js", HERE), "utf8");
  assert.match(fx, /export const VOICE_NOTE = "[^"]*online/);
  assert.match(readFileSync(new URL("ui/question.js", HERE), "utf8"), /title: "Answer by voice\. " \+ VOICE_NOTE/);
});

test("no network calls anywhere in the app (regression check)", () => {
  const files = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const f = new URL(n, d); if (n === "tests" || n === "node_modules") continue; if (statSync(f).isDirectory()) walk(new URL(n + "/", d)); else if (/\.(js|html)$/.test(n)) files.push(f); } };
  walk(HERE);
  assert.ok(files.length > 50);
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    assert.doesNotMatch(s, /\bfetch\(|XMLHttpRequest|new WebSocket|sendBeacon|new EventSource|\beval\(|new Function\(|\bFunction\(/, f.pathname);
  }
});

test("service worker: new version lists the cleaning module", () => {
  const sw = readFileSync(new URL("sw.js", HERE), "utf8");
  assert.match(sw, /"engine\/sanitize\.js"/);
  assert.ok(+sw.match(/version: (\d+)/)[1] >= 7);
});
