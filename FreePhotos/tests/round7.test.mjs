// Round 7: progressive worker preview scheduler (progressive.js), similar
// photos, memories by month / year, quick filters, storage breakdown, the
// free-up-space buckets, trash countdown and import fingerprints
// (librarytools.js), plus wiring checks (service worker shell, commands,
// no network calls, tour kept away from editors).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeProgressive, lowSize, sameShape } from "../progressive.js";
import { hamming, colourDistance, similarTo, highlightScore, pickHighlights, memoryReels, QUICK, quickFilter, quickCounts, storageBreakdown, storedBytes, cleanupBuckets, sharpLabel, trashDaysLeft, fingerprint, legacyKey } from "../librarytools.js";
import { crc32 } from "../zip.js";

const src = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const tick = () => new Promise((r) => setTimeout(r, 0));
const deferred = () => { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; };

/* --------------------------------------------------------------- progressive preview */

function harness() {
  const calls = [], shown = [], dropped = [];
  const pend = [];
  let cancels = 0;
  const p = makeProgressive({
    low: (job) => { const d = deferred(); calls.push(["low", job.lowKey]); pend.push({ stage: "low", job, d }); return d.p; },
    full: (job) => { const d = deferred(); calls.push(["full", job.lowKey]); pend.push({ stage: "full", job, d }); return d.p; },
    show: (f, job, stage) => shown.push([stage, f]),
    drop: (f) => dropped.push(f),
    cancel: () => { cancels++; const last = pend.find((x) => x.stage === "full" && !x.done); if (last) { last.done = true; last.d.rej(Object.assign(new Error("cancelled"), { cancelled: true })); } },
  });
  const finish = async (stage, frame) => { const x = pend.find((y) => y.stage === stage && !y.done); assert.ok(x, "no pending " + stage); x.done = true; x.d.res(frame); await tick(); await tick(); };
  return { p, calls, shown, dropped, finish, cancels: () => cancels };
}

test("progressive: low-res pass first, then the full preview", async () => {
  const H = harness();
  H.p.request({ lowKey: "A", wantFull: true });
  await tick();
  assert.deepEqual(H.calls, [["low", "A"]]);
  await H.finish("low", "lowA");
  assert.deepEqual(H.shown, [["low", "lowA"]]);
  assert.deepEqual(H.calls[1], ["full", "A"]);
  await H.finish("full", "fullA");
  assert.deepEqual(H.shown.at(-1), ["full", "fullA"]);
  assert.equal(H.p.busy(), false);
});

test("progressive: dragging renders low passes only; newest wins, stale frames are dropped", async () => {
  const H = harness();
  H.p.request({ lowKey: "A", wantFull: false });
  await tick();
  H.p.request({ lowKey: "B", wantFull: false });
  H.p.request({ lowKey: "C", wantFull: false });
  await H.finish("low", "lowA"); // stale: dropped, then C (B is skipped)
  assert.deepEqual(H.dropped, ["lowA"]);
  assert.deepEqual(H.calls.map((c) => c.join(":")), ["low:A", "low:C"]);
  await H.finish("low", "lowC");
  assert.deepEqual(H.shown, [["low", "lowC"]]);
  assert.ok(!H.calls.some((c) => c[0] === "full"));
});

test("progressive: releasing the slider skips a low pass already on screen and renders full", async () => {
  const H = harness();
  H.p.request({ lowKey: "A", wantFull: false });
  await tick();
  await H.finish("low", "lowA");
  H.p.request({ lowKey: "A", wantFull: true });
  await tick();
  assert.deepEqual(H.calls.map((c) => c.join(":")), ["low:A", "full:A"]);
  await H.finish("full", "fullA");
  // asking again for the same look does nothing
  H.p.request({ lowKey: "A", wantFull: true });
  await tick();
  assert.equal(H.calls.length, 2);
  // ...unless the screen was redrawn some other way
  H.p.forget();
  H.p.request({ lowKey: "A", wantFull: true });
  await tick();
  assert.deepEqual(H.calls.at(-1), ["low", "A"]);
});

test("progressive: a new look cancels a running full pass", async () => {
  const H = harness();
  H.p.request({ lowKey: "A", wantFull: true });
  await tick();
  await H.finish("low", "lowA");
  assert.equal(H.p.stage(), "full");
  H.p.request({ lowKey: "B", wantFull: true });
  await tick(); await tick();
  assert.equal(H.cancels(), 1);
  assert.deepEqual(H.calls.at(-1), ["low", "B"]);
  await H.finish("low", "lowB");
  await H.finish("full", "fullB");
  assert.deepEqual(H.shown.map((s) => s[1]), ["lowA", "lowB", "fullB"]);
});

test("progressive: close() stops everything; errors are reported, not thrown", async () => {
  const errs = [];
  const p = makeProgressive({ low: async () => { throw new Error("boom"); }, full: async () => "f", show: () => {}, onError: (e) => errs.push(e.message) });
  p.request({ lowKey: "A", wantFull: true });
  await tick(); await tick();
  assert.deepEqual(errs, ["boom"]);
  p.close();
  p.request({ lowKey: "B", wantFull: true });
  assert.equal(p.busy(), false);
});

test("lowSize and sameShape", () => {
  assert.deepEqual(lowSize(2400, 1600), { w: 640, h: 427 });
  assert.deepEqual(lowSize(300, 200), { w: 300, h: 200 });
  assert.ok(sameShape({ w: 2400, h: 1600 }, { w: 2399, h: 1600 }));
  assert.ok(!sameShape({ w: 2400, h: 1600 }, { w: 1600, h: 2400 }));
  assert.ok(!sameShape(null, { w: 1, h: 1 }));
});

/* --------------------------------------------------------------- similar photos */

const an = (h, c = [["blue", 0.6], ["green", 0.3]], l = 0.5, s = 30) => ({ h, c, l, s, d: 0.02 });
test("hamming distance of 64-bit hashes", () => {
  assert.equal(hamming("0000000000000000", "0000000000000000"), 0);
  assert.equal(hamming("0000000000000000", "ffffffffffffffff"), 64);
  assert.equal(hamming("000000000000000f", "0000000000000000"), 4);
  assert.equal(hamming("80000000" + "00000000", "00000000" + "00000001"), 2);
  assert.equal(hamming("abc", "0000000000000000"), 64);
});
test("colourDistance: same make-up is close, different is far", () => {
  assert.ok(colourDistance(an("0"), an("0")) < 0.01);
  assert.ok(colourDistance(an("0", [["red", 0.9]], 0.2), an("0", [["blue", 0.9]], 0.8)) > 0.8);
});
test("similarTo ranks by hash and colours, skips unrelated colours, never the photo itself", () => {
  const target = { id: "t", taken: 1, an: an("00000000000000ff") };
  const items = [
    target,
    { id: "near", taken: 2, an: an("00000000000000fe") },
    { id: "mid", taken: 3, an: an("000000000000ffff") },
    { id: "far", taken: 4, an: an("ffffffffffffffff") },
    { id: "wrongColour", taken: 5, an: an("00000000000fffff", [["red", 0.95]], 0.95) }, // 12 bits off and unrelated colours
    { id: "unchecked", taken: 6 },
  ];
  const r = similarTo(target, items);
  assert.deepEqual(r.map((x) => x.item.id), ["near", "mid"]);
  assert.equal(r[0].dist, 1);
  assert.deepEqual(similarTo({ id: "x" }, items), []);
  assert.deepEqual(similarTo(target, items, { maxDist: 4 }).map((x) => x.item.id), ["near"]);
});

/* --------------------------------------------------------------- memories */

const day = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
test("pickHighlights keeps favourites, spreads over the period, drops rejects and screenshots", () => {
  const list = [];
  for (let i = 0; i < 100; i++) list.push({ id: "p" + i, taken: day(2023, 5, 1) + i * 3600000, fav: i === 7, rating: i === 55 ? 5 : 0, flag: i === 3 ? "reject" : null, screenshot: i === 90 });
  const p = pickHighlights(list, 10);
  assert.equal(p.length, 10);
  assert.ok(p.some((x) => x.id === "p7") && p.some((x) => x.id === "p55"));
  assert.ok(!p.some((x) => x.id === "p3" || x.id === "p90"));
  for (let i = 1; i < p.length; i++) assert.ok(p[i].taken > p[i - 1].taken);
  assert.ok(highlightScore({ fav: true }) > highlightScore({}));
});
test("memoryReels groups by month or year, newest first, skipping thin periods", () => {
  const items = [];
  for (let i = 0; i < 8; i++) items.push({ id: "a" + i, taken: day(2022, 7, 1 + i), kind: "image" });
  for (let i = 0; i < 3; i++) items.push({ id: "b" + i, taken: day(2022, 9, 1 + i), kind: "image" });
  for (let i = 0; i < 7; i++) items.push({ id: "c" + i, taken: day(2024, 1, 1 + i), kind: i ? "image" : "video" });
  const months = memoryReels(items, { by: "month", min: 6, now: day(2024, 6, 1) });
  assert.deepEqual(months.map((r) => r.key), ["2024-01", "2022-07"]);
  assert.equal(months[0].label, "January 2024");
  assert.equal(months[0].videos, 1);
  assert.equal(months[0].from, new Date(2024, 0, 1).getTime());
  const years = memoryReels(items, { by: "year", min: 10, now: day(2024, 6, 1) });
  assert.deepEqual(years.map((r) => [r.key, r.count]), [["2022", 11]]);
  assert.equal(memoryReels(items, { by: "year", min: 5, now: day(2024, 6, 1) })[0].label, "This year");
});

/* --------------------------------------------------------------- quick filters */

test("quick filters and their counts agree", () => {
  const items = [{ fav: true }, { rating: 3 }, { rating: 4 }, { rating: 5, flag: "pick" }, {}, { flag: "reject" }];
  const n = quickCounts(items);
  for (const [k] of QUICK) assert.equal(quickFilter(items, k).length, n[k], k);
  assert.deepEqual(n, { all: 6, fav: 1, r3: 3, r4: 2, r5: 1, pick: 1, unrated: 2 });
});

/* --------------------------------------------------------------- storage */

test("storageBreakdown by year, album and kind; linked folders cost nothing", () => {
  const items = [
    { id: "1", taken: day(2021, 1, 1), size: 100, kind: "image" },
    { id: "2", taken: day(2021, 5, 1), size: 300, kind: "video" },
    { id: "3", taken: day(2023, 1, 1), size: 50, kind: "image", screenshot: true },
    { id: "4", taken: day(2023, 1, 2), size: 999, kind: "image", src: "fs" },
  ];
  assert.equal(storedBytes(items[3]), 0);
  const y = storageBreakdown(items, { by: "year" });
  assert.deepEqual(y.map((r) => [r.key, r.bytes, r.count, r.linked]), [["2021", 400, 2, 0], ["2023", 50, 2, 1]]);
  const a = storageBreakdown(items, { by: "album", albums: [{ id: "A", name: "Trip", items: ["1", "2", "2"] }, { id: "B", name: "Best", items: ["1"] }] });
  assert.deepEqual(a.map((r) => [r.key, r.bytes]), [["A", 400], ["B", 100], ["none", 50]]);
  const k = storageBreakdown(items, { by: "kind" });
  assert.deepEqual(k.map((r) => r.key), ["video", "photo", "shot"]);
});

/* --------------------------------------------------------------- free up space */

test("cleanupBuckets: big videos, screenshots, blurry photos; keepers never suggested", () => {
  const MB = 1048576;
  const items = [
    { id: "v1", kind: "video", size: 80 * MB }, { id: "v2", kind: "video", size: 200 * MB }, { id: "v3", kind: "video", size: 10 * MB },
    { id: "v4", kind: "video", size: 300 * MB, fav: true },
    { id: "s1", kind: "image", screenshot: true, size: 2 * MB }, { id: "s2", kind: "image", screenshot: true, size: 1 * MB, rating: 5 },
    { id: "b1", kind: "image", size: 3 * MB, an: { s: 5, d: 0.02 } }, { id: "b2", kind: "image", size: 3 * MB, an: { s: 11, d: 0.02 } },
    { id: "flat", kind: "image", size: 3 * MB, an: { s: 2, d: 0.001 } }, { id: "sharp", kind: "image", size: 3 * MB, an: { s: 40, d: 0.05 } },
    { id: "pickedBlur", kind: "image", size: 3 * MB, an: { s: 4, d: 0.02 }, flag: "pick" },
  ];
  const b = cleanupBuckets(items);
  assert.deepEqual(b.videos.items.map((i) => i.id), ["v2", "v1"]);
  assert.equal(b.videos.bytes, 280 * MB);
  assert.deepEqual(b.screenshots.items.map((i) => i.id), ["s1"]);
  assert.deepEqual(b.blurry.items.map((i) => i.id), ["b1", "b2"]);
  assert.equal(sharpLabel(5), "Very blurry");
  assert.equal(sharpLabel(40), "Sharp");
  assert.equal(sharpLabel(null), "Not checked");
});

/* --------------------------------------------------------------- trash, fingerprints */

test("trashDaysLeft counts down to zero", () => {
  const now = day(2024, 3, 10);
  assert.equal(trashDaysLeft(now, 30, now), 30);
  assert.equal(trashDaysLeft(now - 29.5 * 86400000, 30, now), 1);
  assert.equal(trashDaysLeft(now - 31 * 86400000, 30, now), 0);
  assert.equal(trashDaysLeft(0, 7, now), 7);
});
test("fingerprint: same bytes → same print, any change at either end → different", async () => {
  const mk = (n, f) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = (i * 31 + f) & 255; return a; };
  const fp = (bytes) => fingerprint(bytes.length, async (a, b) => bytes.slice(a, b), crc32);
  const big = mk(300000, 1);
  assert.equal(await fp(big), await fp(big.slice()));
  const tail = big.slice(); tail[299999] ^= 1;
  const head = big.slice(); head[10] ^= 1;
  assert.notEqual(await fp(big), await fp(tail));
  assert.notEqual(await fp(big), await fp(head));
  const small = mk(1000, 2);
  assert.match(await fp(small), /^1000:[0-9a-z]+$/);
  assert.equal(legacyKey("IMG_1.JPG", 5, 9), legacyKey("img_1.jpg", 5, 9));
});

/* --------------------------------------------------------------- wiring */

test("service worker caches the new files and the version went up", () => {
  const sw = src("sw.js");
  for (const f of ["progressive.js", "librarytools.js", "libraryui.js"]) assert.ok(sw.includes(`"${f}"`), f);
  assert.ok(+/version:\s*(\d+)/.exec(sw)[1] >= 7);
});
test("every new action is a palette command", () => {
  const app = src("app.js");
  for (const id of ["similar", "cleanup", "memories-month", "memories-year", "zip", "import-folder", "storage-breakdown"]) assert.ok(app.includes(`cmd("${id}"`), id);
  assert.ok(app.includes('cmd("quick-" + k'));
  assert.ok(app.includes('cmd("cleanup-" + t'));
  assert.ok(app.includes('.add("/similar"') && app.includes('.add("/cleanup"'));
});
test("new modules make no network requests and name no other products", () => {
  for (const f of ["progressive.js", "librarytools.js", "libraryui.js"]) {
    const s = src(f);
    assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/.test(s), f + " must stay offline");
    assert.ok(!/google|apple photos|lightroom|photoshop|instagram|icloud|dropbox/i.test(s), f + " brand name");
  }
});
test("editor preview runs heavy work in the worker lane, and the tour stays away from editors", () => {
  const ed = src("editor.js");
  assert.ok(ed.includes('lane: "preview"') && ed.includes("cpuPreviewWork(") && ed.includes("prog.close()"));
  const app = src("app.js");
  assert.ok(app.includes("tourBlocked") && app.includes('"photos:editor"') && app.includes("resetOnboarding(TOUR_ID)"));
  assert.ok(/editorRoute = \(\) => \/\^#\\\/create\\\/\./.test(app));
});
