// Security round 2: restored-record safety, the "allow running code" opt-in,
// remote images in imported/restored notes, CSP readiness of the code runner,
// and the zip importer. One test (or more) per finding; each fails on the code
// before the fix. Runs in the small fake DOM + IndexedDB from tools/fake-dom.mjs.
//   node --test tests/security2.test.mjs
// To see the "before" failures, point FN_ROOT at a copy of the old FreeNotes
// folder (with core/ and tools/ next to it):
//   FN_ROOT=/path/to/old/FreeNotes node --test tests/security2.test.mjs
process.env.TZ = "Europe/London";
import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import vm from "node:vm";

const ROOT = process.env.FN_ROOT ? pathToFileURL(process.env.FN_ROOT.replace(/[\\/]?$/, "/")) : new URL("../", import.meta.url);
const SUITE = new URL("../", ROOT);
const file = (f) => new URL(f, ROOT);
const text = (f) => readFileSync(file(f), "utf8");
const load = (f) => import(file(f));

const { installFakeDom, fakeIndexedDB } = await import(new URL("tools/fake-dom.mjs", SUITE));
installFakeDom({ url: "https://example.test/FreeCore/FreeNotes/" });
globalThis.indexedDB = fakeIndexedDB();
globalThis.BroadcastChannel = undefined; // no other tabs here (and nothing keeps Node alive)
const core = await import(new URL("core/core.js", SUITE));
const store = await load("store.js");
await store.db.keys("notes"); // creates the "freenotes" database with all its stores, as the app does

/* --------------------------------------------- a hostile "Backup & move" file */
const T = (s) => JSON.parse(s);
const hostile = {
  app: "FreeCore", format: 1, created: "2026-12-01T00:00:00Z", apps: ["notes"],
  localStorage: {
    "freenotes.runCode": "true",            // the old opt-in key: a restore switched code on
    "freenotes.remoteImages": '"always"',  // made-up, must not matter
    "freenotes_device.runCode": "true",     // device-only keys are never restored
    "freenotes_device.remoteImages": '"always"',
  },
  indexedDB: { freenotes: { version: 1, stores: {
    notes: [
      ["n1", T('{"id":"n1","title":{"html":"<img src=x onerror=alert(1)>"},"body":42,"folder":7,"tags":"abc","created":"soon","updated":1e300,"trashed":"yes","source":"javascript:alert(1)","daily":"2026-13-45","color":"url(https://t.example/x)"}')],
      ["n2", T('{"id":"n2","title":["x"],"body":{"a":1},"folder":{"a":1},"tags":[{}],"manualTags":[1,2],"links":"x","locked":{"ct":5}}')],
      ["n3", "not an object"],
      ["n4", T('{"id":"n4","title":"Restored","body":"Hi ![pixel](https://tracker.example/p.gif?u=1) and ![](//tracker.example/q.gif)","created":1764547200000,"updated":1764547200000,"mark":"0123456789abcdef0123456789abcdef"}')],
      ["n5", T('{"id":"n5","title":"T","body":"x","jmeta":{"place":{"lat":"x","lon":{}},"weather":"hot"},"kb":{"k":{}}}')],
    ],
    tasks: [
      ["t1", T('{"id":"t1","title":{},"due":"tomorrow","time":"25:99","subtasks":"x","tags":5,"list":{},"priority":"high","recur":{"freq":"daily","interval":-5,"byday":"x"},"created":"x"}')],
      ["t2", T('{"id":"t2","title":"ok","subtasks":[null,{"title":{}}],"recur":{"freq":"secondly"}}')],
    ],
    events: [
      ["e1", T('{"id":"e1","title":5,"start":"2026-02-30"}')],
      ["e2", T('{"id":"e2","title":{},"start":"2026-01-01","end":"9999-12-31","exdates":"x","color":"url(x)","startTime":"9am","url":"javascript:alert(1)","recur":{"freq":"weekly","interval":1e9}}')],
    ],
    meta: [
      ["folders", "notalist"],
      ["lists", T('{"x":1}')],
      ["categories", T('[1,{},"Work"]')],
      ["templates", T('[{"id":"tp","name":{},"body":1},5]')],
      ["canvases", T('[{"id":"c1","name":5,"items":[{"id":"i1","type":"link","url":"javascript:alert(1)","x":"a"},{"id":"i2","type":"card","text":{"html":"<b>"}}],"edges":"x"}]')],
      ["calsubs", T('[{"id":"s1","url":"javascript:alert(1)"},{"id":"s2","url":"webcal://cal.example/x.ics","name":{}}]')],
      ["habits", T('[{"id":"h","name":{"a":1}},null]')],
      ["log", T('[{"t":"x","id":{},"title":5,"d":"no"}]')],
    ],
  } } },
};

let restored = false;
async function restoreHostile() {
  if (restored) return;
  restored = true;
  await core.restoreBackup(structuredClone(hostile), { replace: true, apps: ["notes"] });
  await store.load();
}

/* ------------------------------------------- 1. restored record shapes (HIGH) */

test("restored notes with non-string titles/bodies/folders no longer break the notes list", async () => {
  await restoreHostile();
  const { state, noteTitle, allFolders, allTags, liveNotes, blockIndex, findNoteByTitle, backlinks } = store;
  assert.ok(state.notes.size >= 3);
  for (const n of liveNotes()) {
    assert.equal(typeof noteTitle(n), "string");           // threw: n.title.trim is not a function
    assert.equal(typeof n.body, "string");
    assert.equal(typeof n.folder, "string");
    assert.ok(Array.isArray(n.tags) && n.tags.every((t) => typeof t === "string"));
    backlinks(n);
  }
  assert.doesNotThrow(() => allFolders());                  // threw: a.localeCompare is not a function
  assert.doesNotThrow(() => allTags());
  assert.doesNotThrow(() => blockIndex());                  // threw: n.body.includes is not a function
  assert.doesNotThrow(() => findNoteByTitle("Restored"));
  assert.equal(state.notes.get("n1").title, "");            // the { html } object is gone, never markup
  assert.equal(state.notes.has("n3"), false);               // not an object: dropped
  assert.equal(state.notes.get("n2").locked, null);         // a lock box without ciphertext isn't a lock
  const n5 = state.notes.get("n5");
  assert.equal(n5.jmeta.place, undefined);
  assert.equal(n5.jmeta.weather, undefined);
  assert.equal(n5.kb.k, "");
});

test("restored tasks, events and lists keep usable types (no TypeError on Today / Calendar)", async () => {
  await restoreHostile();
  const { state, liveTasks } = store;
  for (const t of liveTasks()) {
    assert.equal(typeof t.title, "string"); assert.equal(typeof t.list, "string");
    assert.ok(Array.isArray(t.subtasks) && t.subtasks.every((s) => typeof s.title === "string"));
    assert.ok(t.due === null || /^\d{4}-\d{2}-\d{2}$/.test(t.due));
    assert.ok(t.time === null || /^\d\d:\d\d$/.test(t.time));
    assert.ok(Number.isInteger(t.priority) && t.priority >= 0 && t.priority <= 3);
  }
  assert.equal(state.tasks.get("t1").recur.interval, 1);
  assert.equal(state.tasks.get("t2").recur, null);
  assert.ok(Array.isArray(state.lists) && state.lists.includes("Inbox") && state.lists.every((l) => typeof l === "string"));
  assert.deepEqual(state.folders, []);
  assert.deepEqual(state.categories, ["1", "Work"]);
  assert.ok(state.templates.every((t) => typeof t.name === "string" && typeof t.body === "string"));
  assert.ok(state.habits.every((x) => x && typeof x.name === "string"));
  assert.ok(state.log.every((x) => typeof x.title === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.d)));
});

test("restored dates that aren't real (NaN, 1e300, Feb 30, year 9999 spans) are rejected", async () => {
  await restoreHostile();
  const { state } = store;
  const n1 = state.notes.get("n1");
  assert.ok(Number.isFinite(n1.created) && Number.isFinite(n1.updated));
  assert.ok(n1.updated < 253402300800000, "1e300 isn't a date");
  assert.equal(n1.daily, null);
  assert.equal(n1.trashed, null);
  assert.equal(state.events.has("e1"), false, "an event on 2026-02-30 can't be shown");
  const e2 = state.events.get("e2");
  assert.equal(e2.end, "2026-01-01", "a 8,000-year event is cut to its start day");
  assert.equal(e2.startTime, null);
  assert.equal(e2.title, "");
  assert.equal(e2.recur.interval, 1, "an interval of a billion weeks falls back to 1");
  assert.deepEqual(e2.exdates, []);
  assert.ok(Number.isFinite(state.tasks.get("t1").created));
});

test("stored link fields keep only http(s), mailto: and #/ links", async () => {
  await restoreHostile();
  const { state } = store;
  assert.equal(state.notes.get("n1").source, "");
  assert.equal(state.notes.get("n1").color, "");
  assert.equal(state.events.get("e2").url, "");
  assert.equal(state.events.get("e2").color, "");
  const c = state.canvases.find((x) => x.id === "c1");
  assert.equal(c.items[0].url, "");
  assert.equal(c.items[0].x, 0);
  assert.equal(c.items[1].text, "");
  assert.deepEqual(c.edges, []);
  assert.deepEqual(state.calsubs.map((s) => s.url), ["https://cal.example/x.ics"]);
  const { safeLink } = await load("notesafe.js");
  for (const bad of ["javascript:alert(1)", " JAVASCRIPT:alert(1)", "java\tscript:alert(1)", "\u0001javascript:x", "data:text/html,<script>", "vbscript:x", "file:///etc/passwd", "blob:https://x/1", "#notaroute", "//evil.example/x"]) assert.equal(safeLink(bad), "", bad);
  for (const ok of ["https://example.com/a?b=c", "http://example.com/", "mailto:a@b.c", "#/note/abc"]) assert.ok(safeLink(ok), ok);
});

test("a hostile FreeNotes .json import goes through the same normalising", async () => {
  await restoreHostile();
  const { importAll, mergeAll, state, noteTitle } = store;
  await importAll({ app: "FreeNotes", format: 1, notes: [T('{"id":"j1","title":{"x":1},"body":["a"],"created":"x"}')], tasks: [T('{"id":"j2","title":7}')], events: [T('{"id":"j3","start":"x"}')], lists: "x", folders: [{}, "Ok"] });
  assert.equal(noteTitle(state.notes.get("j1")), "Untitled");
  assert.equal(state.tasks.get("j2").title, "7");
  assert.equal(state.events.has("j3"), false);
  assert.ok(state.folders.every((f) => typeof f === "string"));
  await mergeAll({ notes: [T('{"id":"j4","title":{},"updated":5}')] });
  assert.equal(state.notes.get("j4").title, "");
});

/* -------------------------------- 2. restore could switch code on (MEDIUM) */

test("a restored backup can't switch on 'allow running code'", async () => {
  await restoreHostile();
  const runner = await load("runner.js");
  assert.equal(runner.runCodeAllowed(), false, "the backup's freenotes.runCode must not count");
  assert.equal(localStorage.getItem("freenotes_device.runCode"), null, "device-only keys are never restored");
});

test("the device-only keys are outside core's backup rules but inside 'Clear this app's data'", async () => {
  const suite = readFileSync(new URL("core/suite.js", SUITE), "utf8");
  const LS_PREFIX = new RegExp(/const LS_PREFIX = \/(.+)\/;/.exec(suite)[1]);
  const { nameBelongsTo } = await import(new URL("core/pure.js", SUITE));
  const trust = await load("trust.js");
  for (const k of ["runCode", "remoteImages", "key"]) {
    const name = trust.DEVICE_PREFIX + k;
    assert.equal(LS_PREFIX.test(name), false, name + " would be backed up");
    assert.equal(nameBelongsTo(name, "notes"), true, name + " would survive 'Clear app data'");
  }
  localStorage.setItem("freenotes_device.runCode", "true");
  const b = await core.makeBackup({ apps: ["notes"] });
  assert.equal(Object.keys(b.localStorage).some((k) => k.startsWith("freenotes_device")), false);
  localStorage.removeItem("freenotes_device.runCode");
});

/* ------------------------------ 3. remote images in restored notes (MEDIUM) */

test("web images in a restored note wait for a click; notes typed here load them", async () => {
  await restoreHostile();
  const trust = await load("trust.js");
  const { render } = await load("md.js");
  const n4 = store.state.notes.get("n4");
  assert.equal(trust.remoteImagesFor(n4), false, "a restored note (forged mark) isn't 'written here'");
  const html = render(n4.body, { remoteImages: trust.remoteImagesFor(n4) }).html;
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /class="rimg"[^>]*data-rimg="https:\/\/tracker\.example\/p\.gif\?u=1"/);
  assert.match(html, /data-rimg="\/\/tracker\.example\/q\.gif"/);
  const mine = store.newNote({ body: "![x](https://example.com/a.png)" });
  assert.equal(trust.remoteImagesFor(mine), true);
  assert.match(render(mine.body, { remoteImages: trust.remoteImagesFor(mine) }).html, /<img src="https:\/\/example\.com\/a\.png"[^>]*referrerpolicy="no-referrer"/);
  // importers mark nothing
  assert.equal(trust.remoteImagesFor(store.newNote({ mark: null })), false);
  // a copy of the mark on another note id doesn't count
  assert.equal(trust.remoteImagesFor({ ...mine, id: "other" }), false);
  // settings (device-only)
  trust.setRemoteImageMode("never"); assert.equal(trust.remoteImagesFor(mine), false);
  trust.setRemoteImageMode("always"); assert.equal(trust.remoteImagesFor(n4), true);
  trust.setRemoteImageMode("mine");
  // data: and att: images aren't remote
  assert.match(render("![a](data:image/png;base64,AAAA) ![b](att:abc)", { remoteImages: false }).html, /<img src="data:image\/png;base64,AAAA"[\s\S]*data-att="abc"/);
});

test("the image placeholder can't break out of its attributes", async () => {
  const { render } = await load("md.js");
  const html = render('![a" onerror="x](https://e.example/a.png"onload=x) ![\'x](https://e.example/b.png "t\\" onmouseover=y") ![y](https://e.example/c.png "a\'b")', { remoteImages: false }).html;
  // Parse it like a browser would: every attribute must be one we wrote.
  const { parseHTML } = await import(new URL("tools/fake-dom.mjs", SUITE));
  const els = parseHTML(html).all();
  assert.ok(els.filter((el) => el.getAttribute("data-rimg")).length >= 2, "placeholders rendered");
  const ours = ["class", "role", "tabindex", "data-rimg", "data-alt", "data-title", "title", "aria-hidden", "href", "target", "rel"];
  for (const el of els) for (const { name } of el.attributes) assert.ok(ours.includes(name), "unexpected attribute " + name);
});

/* ------------------------------------------ 4. CSP readiness (LOW → enables CSP) */

test("the code runner is a static sandboxed page, not an inline srcdoc script", () => {
  const runner = text("runner.js").replace(/^\s*\/\/.*$/gm, ""); // the code, not the comments
  assert.doesNotMatch(runner, /srcdoc|<script/i);
  assert.match(runner, /setAttribute\("sandbox", "allow-scripts"\)/);
  assert.doesNotMatch(runner, /allow-same-origin/);
  assert.ok(existsSync(file("runner.html")) && existsSync(file("sandbox.js")));
  const page = text("runner.html");
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page)[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /script-src 'self' 'unsafe-eval' blob:/);
  assert.doesNotMatch(csp, /unsafe-inline/);
  assert.doesNotMatch(page, /<script>(?!<)/, "no inline script in the sandbox page");
  assert.ok(page.indexOf("Content-Security-Policy") < page.indexOf("<script"), "the policy comes before any script");
});

test("FreeNotes ships a CSP: script-src 'self' only, no inline script anywhere in its pages", () => {
  const page = text("index.html");
  const m = /<head>\s*<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(page);
  assert.ok(m, "the CSP meta is the first thing in <head>");
  const dirs = Object.fromEntries(m[1].split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(dirs["script-src"], ["'self'"]);
  assert.deepEqual(dirs["object-src"], ["'none'"]);
  assert.deepEqual(dirs["base-uri"], ["'self'"]);
  assert.ok(dirs["connect-src"].includes("https:"), "clips, calendar subscriptions and weather need https:");
  assert.ok(dirs["frame-src"].includes("'self'"), "runner.html");
  assert.ok(dirs["img-src"].includes("blob:") && dirs["media-src"].includes("blob:"), "attachments and voice memos");
  assert.doesNotMatch(page, /<script(?![^>]*\ssrc=)[^>]*>/, "no inline <script>");
  // sandbox.js is the one place that evaluates code on purpose: inside the sandboxed runner.html (its own CSP), in a worker.
  const code = (f) => text(f).replace(/^\s*\/\/.*$/gm, "");
  for (const f of readdirSync(file("."))) if (/\.js$/.test(f) && f !== "sandbox.js") assert.doesNotMatch(code(f), /\bnew Function\s*\(|[^.\w]eval\s*\(|srcdoc\s*=|\.srcdoc\b/, f);
});

test("the service worker caches the new files and has a new version", () => {
  const sw = text("sw.js");
  assert.ok(+/version:\s*(\d+)/.exec(sw)[1] >= 8);
  for (const f of readdirSync(file("."))) if (/\.(js|html)$/.test(f) && f !== "sw.js") assert.ok(sw.includes(`"${f}"`), f + " missing from sw.js");
});

test("sandbox.js: only the embedding page can send code, and only once", () => {
  const src = text("sandbox.js");
  const sent = [], workers = [];
  const listeners = [];
  const parent = { postMessage: (m) => sent.push(m) };
  class Worker { constructor(u) { this.url = u; this.got = []; workers.push(this); } postMessage(c) { this.got.push(c); } }
  const ctx = vm.createContext({ parent, addEventListener: (t, f) => listeners.push(f), URL: { createObjectURL: () => "blob:x" }, Blob: class {}, Worker, Object });
  vm.runInContext(src, ctx);
  assert.equal(sent[0].kind, "ready");
  const fire = (source, data) => listeners.forEach((f) => f({ source, data }));
  fire({}, { fnRun: 1, code: "evil()" });                 // another window
  fire(parent, { fnRun: 1, code: { not: "a string" } });  // wrong shape
  assert.equal(workers.length, 0);
  fire(parent, { fnRun: 1, code: "1 + 1" });
  fire(parent, { fnRun: 1, code: "second()" });
  assert.equal(workers.length, 1);
  assert.deepEqual(workers[0].got, ["1 + 1"]);
});

/* -------------------------- 5. restored calendar subscriptions (LOW) */

test("a restored calendar subscription isn't fetched on launch until confirmed here", async () => {
  await restoreHostile();
  const calls = [];
  globalThis.fetch = async (u) => { calls.push(String(u)); throw new TypeError("Failed to fetch"); };
  const subs = await load("subs.js");
  await subs.loadSubs();
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(calls, [], "a backup made FreeNotes contact a server of its author's choosing");
  delete globalThis.fetch;
});

/* -------------------------------------- 6. zip import was quadratic (LOW) */

test("zip import: a note with 15,000 links to one picture imports in about a second", async () => {
  const { makeZip } = await load("zip.js");
  const links = Array.from({ length: 15000 }, (_, i) => `![p${i}](img/p.png)`).join(" ");
  const zip = await makeZip([{ name: "Vault/a.md", data: "# A\n" + links }, { name: "Vault/img/p.png", data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) }], { deflate: false });
  const vault = await load("vault.js");
  const t = performance.now();
  const r = await vault.importZip(new File([zip], "v.zip", { type: "application/zip" }));
  const ms = performance.now() - t;
  assert.equal(r.notes, 1);
  const body = r.last.body;
  assert.equal((body.match(/\(att:[\w-]+\)/g) || []).length, 15000);
  assert.equal(new Set(body.match(/att:[\w-]+/g)).size, 1, "one attachment, stored once");
  assert.ok(ms < 3000, Math.round(ms) + " ms");
});
