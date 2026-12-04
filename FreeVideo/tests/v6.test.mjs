// Unit tests for FreeVideo round 6 (quality): HLS error policy, storage quota
// messages, live re-tune drift, the kids continuous-watching counter, big
// library search/sort, virtual grid maths, focus-trap cycling, default
// subtitles, the editor clock and the fast-clip sound note.
// Run: node tests/v6.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../robust.js";
import { pickDefaultSub } from "../a11y.js";
import * as T from "../timeline.js";

test("hls: non-fatal errors are ignored", () => {
  assert.equal(R.hlsErrorAction({ type: "networkError", details: "fragLoadError", fatal: false }).kind, "ignore");
});

test("hls: network errors retry with back-off, then give up", () => {
  const a0 = R.hlsErrorAction({ type: "networkError", details: "fragLoadError", fatal: true, netRetry: 0 });
  assert.equal(a0.kind, "retry"); assert.equal(a0.delay, 1000);
  assert.equal(R.hlsErrorAction({ type: "networkError", details: "fragLoadError", fatal: true, netRetry: 2 }).delay, 4000);
  const last = R.hlsErrorAction({ type: "networkError", details: "fragLoadError", fatal: true, netRetry: R.HLS_MAX_NET });
  assert.equal(last.kind, "fatal"); assert.ok(last.why);
});

test("hls: offline waits for the connection instead of failing", () => {
  const a = R.hlsErrorAction({ type: "networkError", details: "fragLoadError", fatal: true, netRetry: 9, online: false });
  assert.equal(a.kind, "wait-online");
  assert.match(a.why, /offline/i);
});

test("hls: manifest errors", () => {
  assert.equal(R.hlsErrorAction({ type: "networkError", details: "manifestLoadError", fatal: true, code: 404 }).kind, "fatal");
  assert.match(R.hlsErrorAction({ type: "networkError", details: "manifestLoadError", fatal: true, code: 404 }).why, /404/);
  assert.equal(R.hlsErrorAction({ type: "networkError", details: "manifestLoadError", fatal: true, code: 403 }).kind, "fatal");
  assert.equal(R.hlsErrorAction({ type: "networkError", details: "manifestParsingError", fatal: true }).kind, "fatal");
  assert.equal(R.hlsErrorAction({ type: "networkError", details: "manifestLoadTimeOut", fatal: true, netRetry: 0 }).kind, "reload");
  assert.equal(R.hlsErrorAction({ type: "networkError", details: "manifestLoadError", fatal: true, netRetry: 1, code: 500 }).kind, "reload");
  assert.equal(R.hlsErrorAction({ type: "networkError", details: "manifestLoadError", fatal: true, netRetry: 2, code: 500 }).kind, "fatal");
});

test("hls: media errors recover, then swap codecs, then fail", () => {
  const m = (mediaRetry, swapped = false) => R.hlsErrorAction({ type: "mediaError", details: "bufferStalledError", fatal: true, mediaRetry, swapped }).kind;
  assert.equal(m(0), "recover");
  assert.equal(m(1), "recover");
  assert.equal(m(2), "swap");
  assert.equal(m(2, true), "fatal");
  assert.equal(R.hlsErrorAction({ type: "otherError", details: "internalException", fatal: true }).kind, "fatal");
});

test("backoff is capped", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 10].map((n) => R.backoff(n)), [1000, 2000, 4000, 8000, 8000, 8000]);
});

test("quota errors are recognised and explained", () => {
  assert.ok(R.isQuotaError({ name: "QuotaExceededError" }));
  assert.ok(R.isQuotaError({ name: "Error", code: 22 }));
  assert.ok(R.isQuotaError({ message: "The quota has been exceeded." }));
  assert.ok(R.isQuotaError({ name: "NS_ERROR_DOM_QUOTA_REACHED" }));
  assert.ok(!R.isQuotaError({ name: "AbortError", message: "aborted" }));
  assert.ok(!R.isQuotaError(null));
  assert.match(R.storageErrorText({ name: "QuotaExceededError" }, "this download"), /enough storage space .* this download/);
  assert.equal(R.storageErrorText(new Error("boom")), "boom");
});

test("live: tune target follows the clock and stays inside the file", () => {
  assert.equal(R.liveTuneTarget(1000, 61000), 60);
  assert.equal(R.liveTuneTarget(1000, 500), 0);
  assert.equal(R.liveTuneTarget(0, 1e9, 120), 119);
  // tuned at load time, not mount time: 8 s of loading -> 8 s later
  assert.equal(R.liveTuneTarget(0, 38000) - R.liveTuneTarget(0, 30000), 8);
});

test("live: re-sync only when drifting and not time-shifted", () => {
  assert.equal(R.liveResync({ edge: 100, current: 99 }), false);
  assert.equal(R.liveResync({ edge: 100, current: 70 }), true);
  assert.equal(R.liveResync({ edge: 100, current: 130 }), true);
  assert.equal(R.liveResync({ edge: 100, current: 70, paused: true }), false);
  assert.equal(R.liveResync({ edge: 100, current: 70, userShifted: true }), false);
  assert.equal(R.liveResync({ edge: NaN, current: 70 }), false);
  assert.equal(R.liveResync({ edge: 100, current: 85, threshold: 10 }), true);
});

test("kids: continuous watching survives reloads, resets after a break", () => {
  let c = R.contAfter(null, 1000, 5);
  assert.deepEqual(c, { sec: 5, last: 1000 });
  c = R.contAfter(c, 6000, 5);                      // 5 s later (a reload in between doesn't matter)
  assert.equal(c.sec, 10);
  assert.equal(R.contAfter(c, 6000 + 9 * 60000).sec, 10);       // read-only, still within the gap
  assert.equal(R.contAfter(c, 6000 + 11 * 60000).sec, 0);       // 11 min gap = break
  assert.deepEqual(R.contAfter(c, 6000 + 11 * 60000, 5), { sec: 5, last: 6000 + 11 * 60000 });
  assert.deepEqual(R.contAfter({ sec: "x" }, 10), { sec: 0, last: 0 });
});

const lib = [
  { id: "a", title: "Holiday 2", name: "Holiday_2.mp4", folder: "Trips", added: 3, duration: 50, size: 5 },
  { id: "b", title: "Holiday 10", name: "Holiday_10.mp4", folder: "Trips", added: 1, duration: 500, size: 1 },
  { id: "c", title: "Garden", name: "garden.mkv", folder: "Home", added: 2, duration: 5, size: 9, nfo: { title: "The Secret Garden" } },
];

test("library: every word must match, in title, NFO title, file name or folder", () => {
  assert.deepEqual(R.filterSort(lib, { q: "holiday" }).map((r) => r.id), ["a", "b"]);
  assert.deepEqual(R.filterSort(lib, { q: "trips 10" }).map((r) => r.id), ["b"]);
  assert.deepEqual(R.filterSort(lib, { q: "secret" }).map((r) => r.id), ["c"]);
  assert.deepEqual(R.filterSort(lib, { q: "MKV" }).map((r) => r.id), ["c"]);
  assert.deepEqual(R.filterSort(lib, { q: "nothing" }), []);
  assert.equal(R.filterSort(lib, {}).length, 3);
});

test("library: sorting (numeric names, folder then name)", () => {
  assert.deepEqual(R.filterSort(lib, { sort: "added" }).map((r) => r.id), ["a", "c", "b"]);
  assert.deepEqual(R.filterSort(lib, { q: "holiday", sort: "name" }).map((r) => r.id), ["a", "b"]); // 2 before 10
  assert.deepEqual(R.filterSort(lib, { sort: "duration" }).map((r) => r.id), ["b", "a", "c"]);
  assert.deepEqual(R.filterSort(lib, { sort: "size" }).map((r) => r.id), ["c", "a", "b"]);
  assert.deepEqual(R.filterSort(lib, { sort: "folder" }).map((r) => r.id), ["c", "a", "b"]);
  assert.deepEqual(R.filterSort(lib, { sort: "bogus" }).map((r) => r.id), ["a", "c", "b"]);
  // doesn't reorder the caller's array
  assert.deepEqual(lib.map((r) => r.id), ["a", "b", "c"]);
});

test("library: the index only recomputes changed records and drops removed ones", () => {
  const idx = R.makeIndex();
  idx.update(lib);
  assert.equal(idx.hays.size, 3);
  const before = idx.hays.get("a");
  idx.update(lib);
  assert.equal(idx.hays.get("a"), before);
  const renamed = lib.map((r) => (r.id === "a" ? { ...r, title: "Beach day" } : r));
  idx.update(renamed);
  assert.match(idx.hays.get("a"), /beach day/);
  assert.deepEqual(R.filterSort(renamed, { q: "beach", hays: idx.hays }).map((r) => r.id), ["a"]);
  idx.update(renamed.filter((r) => r.id !== "b"));
  assert.equal(idx.hays.has("b"), false);
});

test("library: 5,000 records filter and sort quickly", () => {
  const big = Array.from({ length: 5000 }, (_, i) => ({ id: "f" + i, title: ["Holiday", "Garden", "Clip"][i % 3] + " " + i, name: "f" + i + ".mp4", folder: "Folder " + (i % 40), added: i, size: i }));
  const idx = R.makeIndex(); idx.update(big);
  const t0 = performance.now();
  const r = R.filterSort(big, { q: "garden 1", hays: idx.hays, sort: "name" });
  const ms = performance.now() - t0;
  assert.ok(r.length > 0 && r.every((x) => /garden/i.test(x.title)));
  assert.ok(ms < 250, `took ${ms} ms`);
});

test("virtual grid window", () => {
  const w = R.gridWindow({ count: 1000, cols: 5, rowH: 100, viewTop: 0, viewH: 800, overscan: 2 });
  assert.equal(w.rows, 200);
  assert.equal(w.first, 0); assert.equal(w.start, 0);
  assert.equal(w.last, 10); assert.equal(w.end, 50);
  assert.equal(w.total, 20000);
  const m = R.gridWindow({ count: 1000, cols: 5, rowH: 100, viewTop: 5050, viewH: 800, overscan: 2 });
  assert.equal(m.first, 48); assert.equal(m.padTop, 4800); assert.equal(m.start, 240);
  assert.equal(m.last, 61); assert.equal(m.end, 305);
  const end = R.gridWindow({ count: 1003, cols: 5, rowH: 100, viewTop: 1e6, viewH: 800 });
  assert.equal(end.end, 1003); assert.ok(end.start <= end.end);
  const above = R.gridWindow({ count: 10, cols: 4, rowH: 50, viewTop: -400, viewH: 300 });
  assert.equal(above.start, 0);
  assert.equal(R.gridWindow({ count: 0, cols: 3, rowH: 10, viewH: 100 }).end, 0);
  assert.equal(R.gridWindow({ count: 7, cols: 0, rowH: 0, viewH: 100 }).rows, 7); // guards
});

test("focus trap cycles", () => {
  assert.equal(R.trapIndex(3, 2, false), 0);
  assert.equal(R.trapIndex(3, 0, true), 2);
  assert.equal(R.trapIndex(3, 1, false), 2);
  assert.equal(R.trapIndex(3, -1, false), 0);
  assert.equal(R.trapIndex(3, -1, true), 2);
  assert.equal(R.trapIndex(0, 0), -1);
});

test("default subtitles", () => {
  const subs = [{ lang: "en", auto: true }, { lang: "fr" }, { lang: "en-GB" }, { lang: "de" }];
  assert.equal(pickDefaultSub([], { want: "en" }), -1);
  assert.equal(pickDefaultSub(subs, {}), -1);                                    // off by default
  assert.equal(pickDefaultSub(subs, { want: "en" }), 2);                         // human beats auto, base language
  assert.equal(pickDefaultSub(subs, { want: "es" }), -1);
  assert.equal(pickDefaultSub(subs, { want: "es", always: true, langs: ["de-AT", "en"] }), 3);
  assert.equal(pickDefaultSub(subs, { always: true, langs: ["ja"] }), 1);        // first human-made
  assert.equal(pickDefaultSub([{ lang: "en", auto: true }], { always: true }), 0);
});

test("editor clock follows the playing video", () => {
  const clip = { id: "c", in: 10, out: 20, speed: 1, speedEnd: null };
  // busy: time stands still
  assert.equal(T.nextEditorTime({ t: 3, dt: 0.016, busy: true }), 3);
  // no video time: wall clock
  assert.equal(T.nextEditorTime({ t: 3, dt: 0.5 }), 3.5);
  // video slightly behind the wall clock: follow the video (no hard seek needed)
  const t = T.nextEditorTime({ t: 3, dt: 0.016, start: 0, clip, videoTime: 13.01 });
  assert.ok(Math.abs(t - 3.01) < 1e-9);
  // never steps backwards
  assert.equal(T.nextEditorTime({ t: 3, dt: 0.016, start: 0, clip, videoTime: 12.9 }), 3);
  // far apart (video mid-seek): wall clock
  assert.equal(T.nextEditorTime({ t: 3, dt: 0.02, start: 0, clip, videoTime: 18 }), 3.02);
  // outside the clip's source range: wall clock
  assert.equal(T.nextEditorTime({ t: 3, dt: 0.02, start: 0, clip, videoTime: 2 }), 3.02);
  // a 2x clip: 1 s of source = 0.5 s of timeline
  const fast = { id: "f", in: 0, out: 10, speed: 2, speedEnd: null };
  assert.ok(Math.abs(T.nextEditorTime({ t: 5.5, dt: 0.016, start: 5, clip: fast, videoTime: 1.04 }) - 5.52) < 1e-9);
});

test("fast clips get a sound note", () => {
  assert.equal(T.clipSoundNote({ speed: 1, speedEnd: null }), "");
  assert.equal(T.clipSoundNote({ speed: 3, speedEnd: null }), "");
  assert.match(T.clipSoundNote({ speed: 4, speedEnd: null }), /no sound/);
  assert.match(T.clipSoundNote({ speed: 1, speedEnd: 4 }), /4×/);
  assert.equal(T.clipSoundNote(null), "");
});
