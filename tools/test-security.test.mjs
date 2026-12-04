// Security tests for the shared core (2026-12 audit). Each test pins one finding:
// it fails on the code before the fix and passes after.
//   node --test tools/test-security.test.mjs
// To see the "before" failures, point FC_ROOT at a copy of the old files:
//   FC_ROOT=/path/to/old/checkout node --test tools/test-security.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { installFakeDom, fakeStorage, fakeIndexedDB } from "./fake-dom.mjs";

const ROOT = process.env.FC_ROOT ? pathToFileURL(process.env.FC_ROOT.replace(/[\\/]?$/, "/")) : new URL("../", import.meta.url);
const dom = installFakeDom();
globalThis.indexedDB = fakeIndexedDB();
const core = await import(new URL("core/core.js", ROOT));
const { h, toast, dialog, boot, settings, applyTheme, restoreBackup, makeBackup, readShareTarget, notify, openPalette, makeRouter } = core;

// Every element under a node, and whether any of them could run code.
const allEls = (n) => (n.all ? [n, ...n.all()] : []);
const live = (n) => allEls(n).filter((el) => el.attributes && (["SCRIPT", "IFRAME", "OBJECT", "EMBED"].includes(el.tagName) ||
  el.attributes.some(({ name, value }) => /^on/i.test(name) || name === "srcdoc" || /^\s*(javascript|vbscript):/i.test(String(value).replace(/[\u0000-\u0020]/g, "")))));
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------ h() and markup */

test("h(): a stored record used as text can't become markup (data object read as attrs)", () => {
  // e.g. h("span.t", x.title) where a restored x.title is { html: "<img onerror>" }
  const title = JSON.parse('{"html":"<img src=x onerror=\\"alert(1)\\"><svg><a xlink:href=\\"javascript:alert(2)\\"><text>t</text></a></svg><iframe srcdoc=\\"<script>alert(3)</script>\\"></iframe><script>alert(4)</script>"}');
  const el = h("span.t", title);
  assert.deepEqual(live(el).map((x) => x.tagName), []);
});

test("h(): inline handler strings are never set (on* attributes need a function)", () => {
  const el = h("span", JSON.parse('{"onmouseover":"alert(1)","onclick":"alert(2)","ONFOCUS":"alert(3)"}'), "hi");
  assert.equal(el.getAttribute("onmouseover"), null);
  assert.equal(el.getAttribute("onclick"), null);
  assert.equal(el.getAttribute("onfocus"), null);
  let clicked = 0;
  h("button", { onclick: () => clicked++ }).click();
  assert.equal(clicked, 1, "function listeners still work");
});

test("h(): script URLs are refused in href/src/action, including obfuscated and array forms", () => {
  for (const bad of ["javascript:alert(1)", " JAVASCRIPT:alert(1)", "java\tscript:alert(1)", "\u0001javascript:alert(1)", "vbscript:msgbox", "data:text/html,<script>alert(1)</script>"]) {
    assert.equal(h("a", { href: bad }, "x").getAttribute("href"), null, JSON.stringify(bad));
    assert.equal(h("a", { href: [bad] }, "x").getAttribute("href"), null, "array " + JSON.stringify(bad));
    assert.equal(h("form", { action: bad }).getAttribute("action"), null);
  }
  for (const good of ["https://example.com/a?b=c", "#/radio", "/FreeCore/FreeMusic/", "mailto:a@b.c", "blob:https://x/1", "data:image/png;base64,AAAA", "page.html"]) {
    assert.equal(h("a", { href: good }).getAttribute("href"), good);
  }
});

test("h(): innerHTML/outerHTML/srcdoc can't be smuggled through the property path", () => {
  const a = h("div", JSON.parse('{"innerHTML":["<img src=x onerror=alert(1)>"]}'));
  assert.deepEqual(live(a), []);
  const b = h("div", JSON.parse('{"outerHTML":["<img src=x onerror=alert(1)>"],"srcdoc":"<script>alert(1)</script>"}'));
  assert.equal(b._outer, undefined);
  assert.equal(b.getAttribute("srcdoc"), null);
  const c = h("div", JSON.parse('{"__proto__":{"x":1}}'));
  assert.ok(c instanceof Element, "prototype untouched");
});

test("h(): ordinary markup is unchanged (icons, formatting, links, data: images)", () => {
  const markup = [core.icon("play"), "<b>Bold</b> &amp; <em>more</em>", '<a href="https://example.com/">x</a>', '<img src="data:image/png;base64,AAAA" alt="">', '<span style="color:red">r</span>'];
  for (const m of markup) {
    const ref = document.createElement("div"); ref.innerHTML = m;
    assert.equal(h("div", { html: m }).innerHTML, ref.innerHTML, m);
  }
});

test("toast() and dialog() show stored values as text, never markup", async () => {
  const obj = JSON.parse('{"html":"<img src=x onerror=alert(1)>"}');
  const t = toast(obj);
  assert.deepEqual(live(t), []);
  const p = dialog({ title: obj, body: obj, actions: [] });
  await tick();
  const box = document.body.querySelector("div.dialog");
  assert.ok(box);
  assert.deepEqual(live(box), []);
  core.closeTopDialog();
  await p;
});

test("accent setting only takes a colour (a restored url() would fetch on every button)", () => {
  localStorage.setItem("freecore.accent", JSON.stringify("url(https://tracker.example/p.gif)"));
  applyTheme();
  assert.equal(document.documentElement.style.getPropertyValue("--accent"), "");
  localStorage.setItem("freecore.accent", JSON.stringify("#e0405e"));
  applyTheme();
  assert.equal(document.documentElement.style.getPropertyValue("--accent"), "#e0405e");
  localStorage.removeItem("freecore.accent");
});

test("hostile shared settings can't stop an app booting (install banner, palette history)", async () => {
  for (const bad of ["null", "1", '"x"', "[1,2]", '{"music":"str"}', '{"music":null}']) {
    localStorage.setItem("freecore.installBanner", bad);
    assert.doesNotThrow(() => boot("music"), bad);
  }
  localStorage.setItem("freecore.palette.recent", '{"a":1}');
  assert.doesNotThrow(() => openPalette());
  await tick();
  core.closeTopDialog();
  await tick(40);
  localStorage.setItem("freecore.palette.recent", "[1, null]");
  assert.doesNotThrow(() => openPalette());
  await tick();
  core.closeTopDialog();
  await tick(40);
});

test("router: a malformed escape in a link doesn't throw", async () => {
  const outlet = document.createElement("main");
  const r = makeRouter(outlet).add("/book/:id", (p) => h("p", p.id));
  location.hash = "#/book/%E0%A4";
  await r.render();
  assert.equal(outlet.textContent, "%E0%A4");
  location.hash = "";
});

/* -------------------------------------------------------- share target / notify */

test("readShareTarget: url is only ever http(s); anything else stays as text", () => {
  const set = (qs) => history.replaceState(null, "", "/FreeCore/FreeNotes/" + qs);
  set("?title=Hi&url=" + encodeURIComponent("javascript:alert(1)"));
  let r = readShareTarget();
  assert.equal(r.url, "");
  assert.match(r.text, /javascript:alert\(1\)/);
  set("?text=" + encodeURIComponent("look https://example.com/x here"));
  r = readShareTarget();
  assert.equal(r.url, "https://example.com/x");
  set("?url=" + encodeURIComponent(" https://example.com/ok "));
  assert.equal(readShareTarget().url, "https://example.com/ok");
  set("?text=" + "a".repeat(20000));
  assert.ok(readShareTarget().text.length <= 8192);
});

test("notify(): a script URL never becomes the 'Open' action", async () => {
  location.assigned = null;
  await notify("Reminder", { url: "javascript:alert(1)", body: "x" });
  const last = [...document.body.querySelectorAll("div.toast")].pop();
  assert.equal(last.querySelector("button"), null);
  await notify("Reminder 2", { url: "https://example.com/" });
  const t2 = [...document.body.querySelectorAll("div.toast")].pop();
  assert.ok(t2.querySelector("button"), "a real link still gets the action");
});

/* ------------------------------------------------------------- backup/restore */

const fresh = (ls = {}, opts) => { globalThis.localStorage = fakeStorage(ls); globalThis.indexedDB = fakeIndexedDB(opts); return globalThis.indexedDB; };

test("restore: a single-app file can't write another app, even when asked to", async () => {
  fresh({ "freemaps.home": '"mine"' });
  const data = { app: "FreeCore", apps: ["music"], localStorage: { "freemusic.q": "[1]", "freemaps.home": '"evil"', "freecore.accent": '"url(x)"' },
    indexedDB: { freemaps: { version: 1, stores: { places: [["a", { name: "evil" }]] } } } };
  await restoreBackup(data, { apps: ["music", "maps", "hub"] });
  assert.equal(localStorage.getItem("freemaps.home"), '"mine"');
  assert.equal(localStorage.getItem("freecore.accent"), null);
  assert.equal(localStorage.getItem("freemusic.q"), "[1]");
  assert.equal(indexedDB._dump("freemaps"), undefined);
  assert.deepEqual(core.backupContents(data).map((c) => c.id), ["music"]);
});

test("restore: only strings go into localStorage, prototype keys stripped inside JSON values", async () => {
  fresh();
  const data = { app: "FreeCore", localStorage: {
    "freemusic.obj": { toString: 1 }, "freemusic.num": 5,
    "freemusic.p": '{"__proto__":{"polluted":1},"a":{"constructor":{"prototype":{"polluted":2}}},"keep":"constructor"}',
    "other.key": "x", "freemusicx.k": "y" }, indexedDB: {} };
  await restoreBackup(data);
  assert.equal(localStorage.getItem("freemusic.obj"), null);
  assert.equal(localStorage.getItem("freemusic.num"), null);
  assert.equal(localStorage.getItem("other.key"), null);
  assert.equal(localStorage.getItem("freemusicx.k"), null);
  const p = localStorage.getItem("freemusic.p");
  assert.ok(!/__proto__|prototype/.test(p), p);
  assert.deepEqual(JSON.parse(p), { a: {}, keep: "constructor" });
  assert.equal({}.polluted, undefined);
});

test("restore: prototype keys stripped at every depth of IndexedDB records", async () => {
  const db = fresh();
  const data = JSON.parse('{"app":"FreeCore","localStorage":{},"indexedDB":{"freenotes":{"version":1,"stores":{"notes":[["n1",{"title":"t","deep":[{"__proto__":{"x":1},"constructor":{"prototype":{"y":1}}}]}]]}}}}');
  await restoreBackup(data);
  const [[, v]] = db._dump("freenotes").stores.notes;
  assert.deepEqual(v, { title: "t", deep: [{}] });
  assert.equal(Object.getPrototypeOf(v.deep[0]), Object.prototype);
});

test("restore: a hostile database version can't lock an app out of its data", async () => {
  const db = fresh();
  db._seed("freemusic", 2, { tracks: [["t1", { title: "mine" }]], playlists: [] });
  await restoreBackup({ app: "FreeCore", localStorage: {}, indexedDB: { freemusic: { version: 99999, stores: { tracks: [["t2", { title: "new" }]], junk: [["x", 1]] } } } });
  const d = db._dump("freemusic");
  assert.equal(d.version, 2, "version unchanged, so the app's open(\"freemusic\", 2) still works");
  assert.equal(d.stores.junk, undefined, "no stores invented in an existing database");
  assert.equal(d.stores.tracks.length, 2);
  // A database that didn't exist is created at version 1, so the app's own (higher) version upgrades it.
  await restoreBackup({ app: "FreeCore", localStorage: {}, indexedDB: { freebooks: { version: 5000, stores: { books: [["b", { title: "x" }]] } } } });
  assert.equal(db._dump("freebooks").version, 1);
});

test("restore 'replace' is all-or-nothing per app: a bad record leaves the app as it was", async () => {
  const db = fresh({ "freenotes.settings": '{"mine":true}', "freenotes.other": "1" });
  db._seed("freenotes", 1, { notes: [["n1", { title: "keep me" }]], tasks: [["t1", { title: "task" }]] });
  // An object isn't a valid IndexedDB key: the old code had already cleared the stores when put() threw.
  const data = { app: "FreeCore", localStorage: { "freenotes.settings": '{"theirs":true}' },
    indexedDB: { freenotes: { version: 1, stores: { notes: [["n2", { title: "new" }]], tasks: [[{ bad: 1 }, { title: "x" }], ["t2", 5]] } } } };
  await restoreBackup(data, { replace: true });
  // The bad key is skipped up front; everything else lands in one transaction.
  const d = db._dump("freenotes");
  assert.deepEqual(d.stores.notes.map((x) => x[0]), ["n2"]);
  assert.deepEqual(d.stores.tasks.map((x) => x[0]), ["t2"]);
  // And when the write itself fails part-way, nothing of that app changes.
  db._seed("freenotes", 1, { notes: [["n1", { title: "keep me" }]], tasks: [["t1", { title: "task" }]] });
  localStorage.setItem("freenotes.settings", '{"mine":true}');
  localStorage.setItem("freenotes.other", "1");
  db._failPut = 2; // the 2nd write fails the way a full disk does (QuotaExceededError on the request)
  await assert.rejects(restoreBackup({ app: "FreeCore", localStorage: { "freenotes.settings": '{"theirs":true}' },
    indexedDB: { freenotes: { version: 1, stores: { notes: [["n2", { title: "a" }]], tasks: [["t2", { title: "b" }]] } } } }, { replace: true }), (e) => e.failed && e.failed[0] === "notes");
  const after = db._dump("freenotes");
  assert.deepEqual(after.stores.notes.map((x) => x[0]), ["n1"], "notes not wiped");
  assert.deepEqual(after.stores.tasks.map((x) => x[0]), ["t1"], "tasks not wiped");
  assert.equal(localStorage.getItem("freenotes.settings"), '{"mine":true}', "settings rolled back");
  assert.equal(localStorage.getItem("freenotes.other"), "1", "settings rolled back");
});

test("restore 'merge' keeps files a record already has (backups leave Blobs out)", async () => {
  const db = fresh();
  const blob = new Blob(["audio"]);
  db._seed("freemusic", 2, { dl: [["d1", { blob, track: { title: "old" }, size: 5 }]] });
  await restoreBackup({ app: "FreeCore", localStorage: {}, indexedDB: { freemusic: { version: 2, stores: { dl: [["d1", { track: { title: "new" }, size: 5 }]] } } } });
  const [[, v]] = db._dump("freemusic").stores.dl;
  assert.equal(v.track.title, "new");
  assert.ok(v.blob instanceof Blob, "download kept");
});

test("makeBackup never creates an empty database (browsers without indexedDB.databases)", async () => {
  const db = fresh({}, { listDatabases: false });
  await makeBackup();
  assert.deepEqual([...db._dbs.keys()], []);
});

test("backup dialog refuses a huge file without reading it", async () => {
  fresh();
  core.backupDialog();
  await tick();
  const btn = document.body.querySelectorAll("button").find((b) => b.textContent === "Restore from file");
  assert.ok(btn);
  let read = false;
  btn.click();
  await tick();
  const input = document.body.querySelectorAll("input").filter((i) => i.getAttribute("type") === "file").pop();
  input.files = [{ name: "big.json", size: 3 * 1024 ** 3, text: async () => { read = true; throw new Error("out of memory"); } }];
  input.dispatchEvent({ type: "change" });
  await tick(20);
  assert.equal(read, false);
  const msg = [...document.body.querySelectorAll("div.toast")].pop().textContent;
  assert.match(msg, /too big/);
  core.closeTopDialog();
});

test("checkBackup rejects non-backups and absurd structures", () => {
  assert.throws(() => core.checkBackup(null));
  assert.throws(() => core.checkBackup({ app: "FreeCore", localStorage: [] }));
  assert.throws(() => core.checkBackup({ app: "FreeCore", localStorage: {}, indexedDB: "x" }));
  let deep = {}; const top = deep; for (let i = 0; i < 200; i++) deep = deep.a = {};
  assert.throws(() => core.checkBackup({ app: "FreeCore", localStorage: {}, indexedDB: { freenotes: { stores: { notes: [["k", top]] } } } }), /nested/);
  assert.ok(core.BACKUP_MAX_BYTES >= 10 * 1024 * 1024);
});

/* --------------------------------------------------------------------- QR */

test("QR: overlong input is refused before any work; SVG colours can't inject markup", async () => {
  const { encodeQR, toSVG } = await import(new URL("core/qr.js", ROOT));
  const t0 = performance.now();
  assert.throws(() => encodeQR("1".repeat(5_000_000)));
  assert.ok(performance.now() - t0 < 150, "fails fast");
  const svg = toSVG(encodeQR("hi"), { dark: '"/><script>alert(1)</script><x a="', light: "red", border: '2"/><script>' });
  assert.ok(!/<script/i.test(svg), svg.slice(0, 200));
  assert.match(svg, /fill="red"/);
});

/* ---------------------------------------------------------- service worker */

function loadSW(opts, { files = {}, net = () => new Response("net", { status: 200 }) } = {}) {
  const caches = new Map();
  const mkCache = (name) => { if (!caches.has(name)) caches.set(name, new Map()); const m = caches.get(name);
    const key = (r) => (typeof r === "string" ? new URL(r, opts.at || "https://x.test/FreeCore/FreeMusic/sw.js").href : r.url);
    return { put: async (r, res) => { m.set(key(r), res); }, match: async (r, o = {}) => { const k = key(r); if (m.has(k)) return m.get(k); if (o.ignoreSearch) { for (const [kk, v] of m) if (kk.split("?")[0] === k.split("?")[0]) return v; } },
      keys: async () => [...m.keys()].map((url) => ({ url })), delete: async (r) => m.delete(key(r)), addAll: async (list) => { for (const u of list) m.set(key(u), new Response(files[u] || u)); } }; };
  const listeners = {};
  const self = { location: new URL(opts.at || "https://x.test/FreeCore/FreeMusic/sw.js"), addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const ctx = { self, URL, Response, Request, Headers, caches: { open: async (n) => mkCache(n), keys: async () => [...caches.keys()], delete: async (n) => caches.delete(n),
    match: async (r, o) => { for (const n of caches.keys()) { const hit = await mkCache(n).match(r, o); if (hit) return hit; } } }, fetch: async (req) => net(req), console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL("core/sw-lib.js", ROOT), "utf8"), ctx);
  ctx.self.freecoreSW(opts);
  const fire = async (type, extra = {}) => { let p; const e = { ...extra, waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; } }; listeners[type](e); return p && (await p); };
  return { caches, fire, mkCache };
}
const req = (url, { mode = "cors", destination = "", method = "GET" } = {}) => ({ url, mode, destination, method, headers: new Headers() });

test("service worker: opaque cross-origin answers aren't cached (unless an app opts in)", async () => {
  const opaque = { ok: false, status: 0, type: "opaque", clone() { return this; }, headers: new Headers() };
  const sw = loadSW({ name: "freemusic", runtime: [/^https:\/\/art\.example\//] }, { net: () => opaque });
  await sw.fire("fetch", { request: req("https://art.example/a.jpg", { destination: "image" }) });
  await tick();
  assert.equal(sw.caches.get("freemusic-runtime")?.size || 0, 0);
});

test("service worker: offline navigation never serves the hub's shell for another app's folder", async () => {
  const sw = loadSW({ name: "freecore-hub", version: 4, core: false, shell: ["./", "index.html"], at: "https://x.test/FreeCore/sw.js" }, { net: () => { throw new TypeError("offline"); } });
  await sw.fire("install");
  const res = await sw.fire("fetch", { request: req("https://x.test/FreeCore/FreeMusic/", { mode: "navigate", destination: "document" }) });
  assert.equal(res.type, "error");
  const home = await sw.fire("fetch", { request: req("https://x.test/FreeCore/?installed", { mode: "navigate", destination: "document" }) });
  assert.notEqual(home.type, "error", "the hub's own page still opens offline");
});

test("service worker: pages are cached without their ?query (shared text isn't kept)", async () => {
  const sw = loadSW({ name: "freenotes", version: 7, at: "https://x.test/FreeCore/FreeNotes/sw.js" }, { net: () => ({ ok: true, status: 200, type: "basic", redirected: false, headers: new Headers(), clone() { return this; } }) });
  await sw.fire("fetch", { request: req("https://x.test/FreeCore/FreeNotes/?title=secret&text=diary", { mode: "navigate", destination: "document" }) });
  await tick();
  const keys = [...(sw.caches.get("freenotes-v7") || new Map()).keys()];
  assert.ok(keys.length && keys.every((k) => !k.includes("secret")), keys.join(","));
});

test("service worker: version clean-up removes only this app's old versions", async () => {
  const sw = loadSW({ name: "freemusic", version: 9 });
  for (const n of ["freemusic-v8", "freemusic-vault", "freemusic-v9", "freemusic-runtime", "freemaps-v3"]) sw.mkCache(n);
  await sw.fire("activate");
  assert.deepEqual([...sw.caches.keys()].sort(), ["freemaps-v3", "freemusic-runtime", "freemusic-v9", "freemusic-vault"]);
});
