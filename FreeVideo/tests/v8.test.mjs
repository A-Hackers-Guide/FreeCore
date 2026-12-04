// Unit tests for FreeVideo round 8 (quality round): subtitle encodings,
// overlapping and positioned cues, on-demand time announcements, the up-next
// countdown hold, write batching, the thumbnail work queue, rate-limit
// backoff, the per-host request gate, the stale-result cache and the network
// helpers' offline / busy handling.
// Run: node --test tests/v8.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeSubtitleBytes, readSubtitleFile, srtToVtt, parseVtt, parseSubtitles, cueOnTop, activeCues, cueSegments } from "../subs.js";
import { timeAnnouncement } from "../a11y.js";
import { upNextHeld } from "../robust.js";
import { makeBatcher, chunk, makeWorkQueue, retryAfterMs, backoffDelay, makeHostGate, staleCached } from "../resilience.js";
import { getJSON, getText, hostGate, NetError } from "../sources/net.js";

const BS = String.fromCharCode(92); // one backslash (SRT override tags)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------ subtitle bytes */

test("decodeSubtitleBytes: BOMs, UTF-16 without BOM, UTF-8, Windows-1252", () => {
  const u8 = new TextEncoder().encode("Café — “quoted”");
  assert.deepEqual(decodeSubtitleBytes(u8), { text: "Café — “quoted”", encoding: "utf-8" });
  assert.equal(decodeSubtitleBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...u8])).text, "Café — “quoted”");
  const le = new Uint8Array(Buffer.from("1\r\nÉté\r\n", "utf16le"));
  assert.deepEqual(decodeSubtitleBytes(new Uint8Array([0xff, 0xfe, ...le])), { text: "1\r\nÉté\r\n", encoding: "utf-16le" });
  assert.equal(decodeSubtitleBytes(le).encoding, "utf-16le");
  assert.equal(decodeSubtitleBytes(le).text, "1\r\nÉté\r\n");
  // UTF-16 BE: swap the byte pairs.
  const be = new Uint8Array(le.length); for (let i = 0; i < le.length; i += 2) { be[i] = le[i + 1]; be[i + 1] = le[i]; }
  assert.equal(decodeSubtitleBytes(new Uint8Array([0xfe, 0xff, ...be])).text, "1\r\nÉté\r\n");
  assert.equal(decodeSubtitleBytes(be).encoding, "utf-16be");
  // Windows-1252: é = E9, “ ” = 93 94, € = 80 (invalid as UTF-8).
  const w = new Uint8Array([0x43, 0x61, 0x66, 0xe9, 0x20, 0x93, 0x68, 0x69, 0x94, 0x20, 0x80]);
  assert.deepEqual(decodeSubtitleBytes(w), { text: "Café “hi” €", encoding: "windows-1252" });
  assert.deepEqual(decodeSubtitleBytes(new Uint8Array([])), { text: "", encoding: "utf-8" });
});

test("readSubtitleFile reads Blobs with the right encoding and the parser accepts the result", async () => {
  const srt = "1\r\n00:00:01,000 --> 00:00:02,000\r\nGarçon\r\n";
  const blob = new Blob([new Uint8Array([0xff, 0xfe]), Buffer.from(srt, "utf16le")]);
  const text = await readSubtitleFile(blob);
  assert.equal(text, srt);
  const cues = parseSubtitles(text, "x.srt");
  assert.equal(cues.length, 1);
  assert.equal(cues[0].text, "Garçon");
  const latin = new Blob([new Uint8Array([...Buffer.from("1\n00:00:01,000 --> 00:00:02,000\nNa"), 0xef, 0x76, 0x65, 0x0a])]);
  assert.equal(parseSubtitles(await readSubtitleFile(latin), "y.srt")[0].text, "Naïve");
});

/* ------------------------------------------------ positioned / styled cues */

test("SRT positioning and override tags: {\\an8} goes to the top, {\\i1} becomes italics", () => {
  const srt = [
    "1", "00:00:01,000 --> 00:00:03,000", `{${BS}an8}Sign: EXIT`, "",
    "2", "00:00:02,000 --> 00:00:04,000", `{${BS}i1}Whispered{${BS}i0} words {${BS}b1}loud{${BS}b0}`, "",
    "3", "00:00:05,000 --> 00:00:06,000", `{${BS}pos(10,20)}Plain`, "",
  ].join("\n");
  const vtt = srtToVtt(srt);
  assert.match(vtt, /00:00:01\.000 --> 00:00:03\.000 line:5%\nSign: EXIT/);
  const cues = parseVtt(vtt);
  assert.equal(cues[0].top, true);
  assert.equal(cues[1].top, undefined);
  assert.equal(cues[1].text, "<i>Whispered</i> words <b>loud</b>");
  assert.equal(cues[2].text, "Plain");
  const segs = cueSegments(cues[1].text);
  assert.deepEqual(segs.map((s) => [s.text, s.i, s.b]), [["Whispered", true, false], [" words ", false, false], ["loud", false, true]]);
});

test("cueOnTop reads WebVTT line settings", () => {
  assert.equal(cueOnTop(" line:0"), true);
  assert.equal(cueOnTop(" align:center line:10%"), true);
  assert.equal(cueOnTop(" line:2"), true);
  assert.equal(cueOnTop(" line:85%"), false);
  assert.equal(cueOnTop(" line:-1"), false);
  assert.equal(cueOnTop(" position:10%"), false);
  assert.equal(cueOnTop(""), false);
  const cues = parseVtt("WEBVTT\n\n00:00:01.000 --> 00:00:02.000 line:0\nTop\n\n00:00:01.000 --> 00:00:02.000\nBottom\n");
  assert.deepEqual(cues.map((c) => !!c.top), [true, false]);
});

test("cue entities: numeric, hex, quotes; invalid code points dropped", () => {
  const segs = cueSegments("It&#39;s &#x2014; &quot;fine&quot; &amp;lt; &#0; &#x110000;ok");
  assert.equal(segs.map((s) => s.text).join(""), "It's — \"fine\" &lt;  ok");
});

test("activeCues: overlaps, duplicates, a long early cue, boundaries", () => {
  const cues = parseVtt([
    "WEBVTT", "",
    "00:00:00.000 --> 00:01:00.000", "Sign that stays", "",
    "00:00:10.000 --> 00:00:12.000", "Line A", "",
    "00:00:11.000 --> 00:00:13.000", "Line B", "",
    "00:00:11.000 --> 00:00:13.000", "Line B", "",
    "00:00:20.000 --> 00:00:21.000", "Later", "",
  ].join("\n"));
  assert.deepEqual(activeCues(cues, 5).map((c) => c.text), ["Sign that stays"]);
  assert.deepEqual(activeCues(cues, 11.5).map((c) => c.text), ["Sign that stays", "Line A", "Line B"]);
  assert.deepEqual(activeCues(cues, 12).map((c) => c.text), ["Sign that stays", "Line B"]); // end is exclusive
  assert.deepEqual(activeCues(cues, 10).map((c) => c.text), ["Sign that stays", "Line A"]); // start is inclusive
  assert.deepEqual(activeCues(cues, 70).map((c) => c.text), []);
  assert.deepEqual(activeCues([], 1), []);
  assert.deepEqual(activeCues(null, 1), []);
  assert.ok(!Object.keys(cues).includes("_maxDur"), "helper property isn't enumerable");
});

test("activeCues stays fast on a 6,000-line file", () => {
  const cues = [];
  for (let i = 0; i < 6000; i++) cues.push({ start: i * 2, end: i * 2 + 1.5, text: "Line " + i });
  const t0 = performance.now();
  let n = 0;
  for (let k = 0; k < 20000; k++) n += activeCues(cues, (k * 0.61) % 12000).length;
  const ms = performance.now() - t0;
  assert.ok(n > 0);
  assert.ok(ms < 400, `20,000 lookups took ${ms.toFixed(0)} ms`);
  assert.deepEqual(activeCues(cues, 5000.2).map((c) => c.text), ["Line 2500"]);
});

/* ------------------------------------------------- time announcements */

test("timeAnnouncement: position, time left, speed, chapter, live", () => {
  const fmtTime = (s) => { s = Math.round(s); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const fmtDur = (s) => Math.round(s / 60) + " min";
  assert.equal(timeAnnouncement({ t: 723, d: 5400, fmtTime, fmtDur, chapter: "Results" }), "12:03 of 90:00, 78 min left, chapter: Results");
  assert.equal(timeAnnouncement({ t: 3570, d: 3600, fmtTime, fmtDur }), "59:30 of 60:00, 30 seconds left");
  assert.equal(timeAnnouncement({ t: 0, d: 600, rate: 2, fmtTime, fmtDur }), "0:00 of 10:00, 5 min left, at 2× speed");
  assert.equal(timeAnnouncement({ t: 42, d: 0, fmtTime, fmtDur }), "0:42");
  assert.equal(timeAnnouncement({ live: true, behind: 3 }), "Live");
  assert.equal(timeAnnouncement({ live: true, behind: 95, fmtTime }), "Live, 1:35 behind");
});

/* ------------------------------------------------- up-next countdown hold */

test("upNextHeld: dialogs, menus, the tour and hidden tabs hold the countdown", () => {
  const doc = (hidden, sel) => ({ hidden, visibilityState: hidden ? "hidden" : "visible", querySelector: (q) => (sel && q.split(",").map((s) => s.trim()).includes(sel) ? {} : null) });
  assert.equal(upNextHeld(doc(false, null)), false);
  assert.equal(upNextHeld(doc(false, ".backdrop")), true);
  assert.equal(upNextHeld(doc(false, ".menu")), true);
  assert.equal(upNextHeld(doc(false, ".fc-tour-layer")), true);
  assert.equal(upNextHeld(doc(true, null)), true);
  assert.equal(upNextHeld(null), false);
});

/* -------------------------------------------------------------- batching */

test("makeBatcher: flushes at size, after the delay, and in order", async () => {
  const seen = [];
  const b = makeBatcher({ size: 3, delay: 30, flush: async (items) => { seen.push(items); } });
  b.add(1); b.add(2);
  assert.equal(b.pending, 2);
  await b.add(3); // reaches size
  assert.deepEqual(seen, [[1, 2, 3]]);
  b.add(4);
  await sleep(60);
  assert.deepEqual(seen, [[1, 2, 3], [4]]);
  b.add(5); b.add(6);
  await b.flushNow();
  assert.deepEqual(seen.at(-1), [5, 6]);
  assert.equal(b.pending, 0);
  // A failing flush doesn't stop later batches.
  let calls = 0;
  const b2 = makeBatcher({ size: 1, flush: async () => { calls++; if (calls === 1) throw new Error("disk full"); } });
  await b2.add("a"); await b2.add("b");
  assert.equal(calls, 2);
});

test("chunk splits lists for batched IndexedDB writes", () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 200), []);
  assert.equal(chunk(Array.from({ length: 2000 }, (_, i) => i), 200).length, 10);
});

/* ----------------------------------------------------------- work queue */

test("makeWorkQueue: one at a time, deduplicated, waits while held, survives errors", async () => {
  const done = [];
  let active = 0, maxActive = 0, held = true;
  const q = makeWorkQueue({
    held: () => held, wait: 5, gap: 0,
    run: async (id) => { active++; maxActive = Math.max(maxActive, active); await sleep(2); active--; if (id === "bad") throw new Error("x"); done.push(id); },
  });
  const p = q.add(["a", "b", "a", "bad", "c"]);
  await sleep(20);
  assert.deepEqual(done, [], "nothing runs while held");
  held = false;
  await p;
  assert.deepEqual(done, ["a", "b", "c"]);
  assert.equal(maxActive, 1);
  assert.equal(q.size, 0);
  // 2,000 ids queue quickly (Set, not an array scan per id).
  const ids = Array.from({ length: 2000 }, (_, i) => "v" + i);
  let n = 0;
  const q2 = makeWorkQueue({ run: async () => { n++; }, gap: 0 });
  const t0 = performance.now();
  await q2.add([...ids, ...ids]);
  assert.equal(n, 2000);
  assert.ok(performance.now() - t0 < 1000);
});

/* --------------------------------------------------------------- backoff */

test("retryAfterMs: seconds, HTTP dates, junk, cap", () => {
  assert.equal(retryAfterMs("5"), 5000);
  assert.equal(retryAfterMs("0.25"), 250);
  assert.equal(retryAfterMs(""), 0);
  assert.equal(retryAfterMs(null), 0);
  assert.equal(retryAfterMs("soon"), 0);
  const now = Date.parse("2026-12-04T10:00:00Z");
  assert.equal(retryAfterMs("Fri, 04 Dec 2026 10:00:30 GMT", now), 30000);
  assert.equal(retryAfterMs("Fri, 04 Dec 2026 09:00:00 GMT", now), 0);
  assert.equal(retryAfterMs("99999"), 120000);
});

test("backoffDelay: Retry-After wins, otherwise exponential with jitter and a cap", () => {
  assert.equal(backoffDelay(0, { retryAfter: 3000 }), 3000);
  assert.equal(backoffDelay(0, { rand: () => 0 }), 400);
  assert.equal(backoffDelay(0, { rand: () => 1 }), 800);
  assert.equal(backoffDelay(2, { rand: () => 1 }), 3200);
  assert.equal(backoffDelay(10, { rand: () => 1, max: 20000 }), 20000);
  for (let i = 0; i < 50; i++) { const d = backoffDelay(1); assert.ok(d >= 800 && d <= 1600); }
});

/* ------------------------------------------------------------ host gate */

test("makeHostGate: limits requests per host, other hosts aren't blocked", async () => {
  const g = makeHostGate({ limit: (host) => (host === "slow.example" ? 2 : 6) });
  let active = 0, peak = 0;
  const job = () => g.run("slow.example", async () => { active++; peak = Math.max(peak, active); await sleep(10); active--; return 1; });
  const other = g.run("fast.example", async () => "fast");
  const results = await Promise.all([job(), job(), job(), job(), job(), other]);
  assert.equal(peak, 2);
  assert.deepEqual(results, [1, 1, 1, 1, 1, "fast"]);
  assert.equal(g.active("slow.example"), 0);
  assert.equal(g.waiting("slow.example"), 0);
});

test("makeHostGate: a cool-down makes later requests to that host wait", async () => {
  let clock = 1000;
  const waits = [];
  const g = makeHostGate({ now: () => clock, pause: async (ms) => { waits.push(ms); clock += ms; } });
  g.cool("api.example", 5000);
  assert.equal(g.coolingFor("api.example"), 5000);
  assert.equal(await g.run("api.example", async () => "ok"), "ok");
  assert.deepEqual(waits, [5000]);
  assert.equal(await g.run("api.example", async () => "again"), "again");
  assert.deepEqual(waits, [5000], "no wait once the cool-down is over");
  assert.equal(await g.run("other.example", async () => 1), 1);
  // An error inside still frees the slot.
  await assert.rejects(g.run("api.example", async () => { throw new Error("boom"); }), /boom/);
  assert.equal(g.active("api.example"), 0);
});

/* ---------------------------------------------------------- stale cache */

test("staleCached: fresh hits, stores results, serves stale results when the network fails", async () => {
  const m = new Map();
  const store = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
  let clock = 0, calls = 0;
  const now = () => clock;
  const ok = async () => { calls++; return { items: [calls] }; };
  assert.deepEqual(await staleCached(store, "k", 1000, ok, { now }), { items: [1] });
  clock = 500;
  assert.deepEqual(await staleCached(store, "k", 1000, ok, { now }), { items: [1] }, "fresh hit, no call");
  assert.equal(calls, 1);
  clock = 5000;
  let staleAge = -1;
  const fail = async () => { throw new NetError("busy", { code: "busy", status: 429 }); };
  assert.deepEqual(await staleCached(store, "k", 1000, fail, { now, onStale: (a) => { staleAge = a; } }), { items: [1] });
  assert.equal(staleAge, 5000);
  clock = 10 ** 9;
  await assert.rejects(staleCached(store, "k", 1000, fail, { now }), /busy/, "too old to use");
  await assert.rejects(staleCached(store, "none", 1000, fail, { now }), /busy/);
  assert.deepEqual(await staleCached(null, "x", 1000, ok, { now }), { items: [2] }, "works without storage");
});

/* ---------------------------------------------- network helpers (mocked) */

const realFetch = globalThis.fetch;
const setOnline = (on) => Object.defineProperty(globalThis.navigator, "onLine", { value: on, configurable: true });
const res = (status, body, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, text: async () => body, arrayBuffer: async () => (body instanceof Uint8Array ? body.buffer : new TextEncoder().encode(body).buffer) });

test("getJSON: 429 with Retry-After cools the host down and retries", async () => {
  setOnline(true);
  let n = 0;
  globalThis.fetch = async () => (++n < 3 ? res(429, "", { "retry-after": "0.05" }) : res(200, '{"ok":true}'));
  try {
    const t0 = Date.now();
    assert.deepEqual(await getJSON("https://busy1.example/api", { retries: 0 }), { ok: true });
    assert.equal(n, 3);
    assert.ok(Date.now() - t0 >= 90, "waited for the cool-downs");
  } finally { globalThis.fetch = realFetch; }
});

test("getJSON: a host that keeps answering 429 gives a 'busy' error, offline fails at once", async () => {
  setOnline(true);
  let n = 0;
  globalThis.fetch = async () => { n++; return res(429, "", { "retry-after": "0.01" }); };
  try {
    await assert.rejects(getJSON("https://busy2.example/api", { retries: 0 }), (e) => e.code === "busy" && e.status === 429);
    assert.equal(n, 3, "two extra tries for 'too many requests'");
    setOnline(false);
    n = 0;
    await assert.rejects(getJSON("https://busy3.example/api"), (e) => e.code === "offline");
    assert.equal(n, 0, "no request while offline");
  } finally { globalThis.fetch = realFetch; setOnline(true); }
});

test("getJSON: the Commons API gets at most two requests at once", async () => {
  setOnline(true);
  let active = 0, peak = 0;
  globalThis.fetch = async () => { active++; peak = Math.max(peak, active); await sleep(15); active--; return res(200, "{}"); };
  try {
    await Promise.all(Array.from({ length: 6 }, (_, i) => getJSON("https://commons.wikimedia.org/w/api.php?q=" + i)));
    assert.equal(peak, 2);
    assert.equal(hostGate.active("commons.wikimedia.org"), 0);
  } finally { globalThis.fetch = realFetch; }
});

test("getText: undeclared Windows-1252 subtitles decode correctly; declared charsets are trusted", async () => {
  setOnline(true);
  const bytes = new Uint8Array([...Buffer.from("1\n00:00:01,000 --> 00:00:02,000\nCaf"), 0xe9, 0x0a]);
  globalThis.fetch = async (url) => (url.includes("plain") ? res(200, bytes, { "content-type": "application/octet-stream" }) : res(200, "déjà", { "content-type": "text/vtt; charset=utf-8" }));
  try {
    assert.match(await getText("https://subs.example/plain.srt"), /Café/);
    assert.equal(await getText("https://subs.example/declared.vtt"), "déjà");
    setOnline(false);
    await assert.rejects(getText("https://subs.example/x.srt"), (e) => e.code === "offline");
  } finally { globalThis.fetch = realFetch; setOnline(true); }
});

/* ------------------------------------------------ stored WebVTT, thumbnails */

test("WebVTT content wins over an .srt name (stored converted subtitles keep their top position)", async () => {
  const { detectFormat } = await import("../subs.js");
  const vtt = "WEBVTT\n\n00:00:00.000 --> 00:00:03.000 line:5%\nSign\n\n00:00:01.000 --> 00:00:02.000\nTalk\n";
  assert.equal(detectFormat(vtt, "Movie.srt"), "vtt");
  assert.equal(detectFormat("1\n00:00:01,000 --> 00:00:02,000\nHi\n", "Movie.srt"), "srt");
  assert.deepEqual(parseSubtitles(vtt, "Movie.srt").map((c) => !!c.top), [true, false]);
});

test("thumbs.js: one object URL per video, replaced when the picture changes", async () => {
  const { thumbURL, revokeThumb } = await import("../thumbs.js");
  const a = new Blob([new Uint8Array(10)], { type: "image/jpeg" });
  const b = new Blob([new Uint8Array(20)], { type: "image/jpeg" });
  const u1 = thumbURL({ id: "v1", thumb: a });
  assert.match(u1, /^blob:/);
  assert.equal(thumbURL({ id: "v1", thumb: a }), u1, "same picture, same URL");
  const u2 = thumbURL({ id: "v1", thumb: a, art: b });
  assert.notEqual(u2, u1, "a sidecar poster replaces the frame");
  assert.equal(thumbURL({ id: "v2" }), "");
  assert.equal(thumbURL(null), "");
  revokeThumb("v1");
  assert.notEqual(thumbURL({ id: "v1", thumb: a, art: b }), u2, "a new URL after revoking");
});
