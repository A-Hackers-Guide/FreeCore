// Unit tests for FreeVideo round 7: the watch queue, per-video speed memory,
// subtitle-line navigation, A-B loop study options, "ends at", skip silence,
// chapter files and chapters embedded in MP4 / MKV files, TV remote keys and
// game-controller scrubbing.
// Run: node --test tests/v7.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeQueue, queueKey, QUEUE_MAX } from "../queue.js";
import * as St from "../study.js";
import * as C from "../chapfile.js";
import { remoteAction, stickSeekRate } from "../remote.js";
import { makeState } from "../state.js";

const memStore = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d), set: (k, v) => m.set(k, JSON.stringify(v)), m }; };

/* ---------------------------------------------------------------- queue */

test("queue: add, play next, no duplicates, order", () => {
  const q = makeQueue(memStore());
  q.add({ source: "archive", id: "a", title: "A" });
  q.add({ source: "nasa", id: "b", title: "B" });
  q.playNext({ source: "local", id: "c", title: "C", poster: "blob:x" });
  assert.deepEqual(q.list().map((x) => x.id), ["c", "a", "b"]);
  q.add({ source: "archive", id: "a", title: "A again" }); // moves to the end
  assert.deepEqual(q.list().map((x) => x.id), ["c", "b", "a"]);
  assert.equal(q.size(), 3);
  assert.ok(q.has({ source: "nasa", id: "b" }));
  q.add({ id: "nosource" });
  assert.equal(q.size(), 3);
});

test("queue: episodes are separate entries; keys match resume keys", () => {
  const q = makeQueue(memStore());
  q.add({ source: "archive", id: "show", ep: "e1" });
  q.add({ source: "archive", id: "show", ep: "e2" });
  assert.equal(q.size(), 2);
  assert.equal(queueKey({ source: "archive", id: "show", ep: "e2" }), "archive:show#e2");
  assert.equal(queueKey({ source: "nasa", id: "x" }), "nasa:x");
});

test("queue: peek skips the current video, started() removes it", () => {
  const q = makeQueue(memStore());
  q.addMany([{ source: "a", id: "1" }, { source: "a", id: "2" }]);
  assert.equal(q.peek("a:1").id, "2");
  assert.equal(q.peek("x:9").id, "1");
  assert.equal(q.started("a:1"), true);
  assert.equal(q.started("a:1"), false);
  assert.deepEqual(q.list().map((x) => x.id), ["2"]);
  q.clear();
  assert.equal(q.peek(), null);
});

test("queue: move, removeAt, remove and the size cap", () => {
  const q = makeQueue(memStore());
  q.addMany([1, 2, 3, 4].map((i) => ({ source: "s", id: String(i) })));
  q.move(3, 0);
  assert.deepEqual(q.list().map((x) => x.id), ["4", "1", "2", "3"]);
  q.move(0, 9); // out of range: no change
  assert.deepEqual(q.list().map((x) => x.id), ["4", "1", "2", "3"]);
  q.removeAt(1);
  q.remove("s:3");
  assert.deepEqual(q.list().map((x) => x.id), ["4", "2"]);
  q.addMany(Array.from({ length: QUEUE_MAX + 20 }, (_, i) => ({ source: "t", id: "n" + i })));
  assert.equal(q.size(), QUEUE_MAX);
});

test("queue and speeds are part of each profile's state", () => {
  const S = makeState(memStore());
  assert.equal(typeof S.queue.add, "function");
  assert.equal(typeof S.speeds.get, "function");
  assert.equal(S.prefs.get("rememberSpeed"), true);
  assert.equal(S.prefs.get("timeMode"), "elapsed");
});

/* ----------------------------------------------------------- speed memory */

test("speeds: per video, then per series; default speed is forgotten", () => {
  let t = 1000;
  const sp = St.makeSpeeds(memStore(), () => t++);
  assert.equal(sp.get("v1"), null);
  sp.set("v1", "course", 1.75, 1);
  assert.equal(sp.get("v1", "course"), 1.75);
  assert.equal(sp.get("v2", "course"), 1.75, "another episode uses the series speed");
  assert.equal(sp.get("v3", "other"), null);
  sp.set("v2", "course", 1.5, 1);
  assert.equal(sp.get("v1", "course"), 1.75, "the video's own speed wins over the series");
  assert.equal(sp.get("v9", "course"), 1.5);
  sp.set("v1", "", 1, 1);
  assert.equal(sp.get("v1"), null);
  sp.forget("v2", "course");
  assert.equal(sp.get("v9", "course"), null);
  sp.set("", "", 2); sp.set("x", "", 0);
  assert.equal(sp.count(), 0);
});

/* ---------------------------------------------------------- subtitle lines */

const cues = [{ start: 1, end: 3, text: "one" }, { start: 4, end: 6, text: "two" }, { start: 8, end: 9, text: "three" }];
test("cueNav: next, previous and replay", () => {
  assert.equal(St.cueNav(cues, 0, 1), 1);
  assert.equal(St.cueNav(cues, 4.5, 1), 8);
  assert.equal(St.cueNav(cues, 8.5, 1), null);
  assert.equal(St.cueNav(cues, 4.5, 0), 4);
  assert.equal(St.cueNav(cues, 0.5, 0), null);
  // previous: just inside a line -> the line before; well inside -> this line's start
  assert.equal(St.cueNav(cues, 4.5, -1), 1);
  assert.equal(St.cueNav(cues, 5.8, -1), 4);
  assert.equal(St.cueNav(cues, 7, -1), 1, "between lines: the line before the last one");
  assert.equal(St.cueNav(cues, 1.2, -1), 1);
  assert.equal(St.cueNav([], 3, 1), null);
});

/* ------------------------------------------------------------- A-B study */

test("A-B: repeats then stops; pauses between repeats", () => {
  assert.deepEqual(St.abAfterPass({ count: 0, gap: 0 }, 5), { action: "loop", passes: 6, pause: 0 });
  assert.deepEqual(St.abAfterPass({ count: 3, gap: 2 }, 0), { action: "loop", passes: 1, pause: 2 });
  assert.deepEqual(St.abAfterPass({ count: 3, gap: 2 }, 2), { action: "stop", passes: 3, pause: 0 });
  assert.equal(St.abAfterPass({ gap: 99 }, 0).pause, 10);
  assert.ok(St.AB_COUNTS.includes(0) && St.AB_GAPS.includes(0));
});

test("A-B: nudging keeps A before B and inside the video", () => {
  const ab = { a: 10, b: 12 };
  assert.deepEqual(St.abNudge(ab, "a", 0.5, 100), { a: 10.5, b: 12 });
  assert.deepEqual(St.abNudge(ab, "a", 5, 100), { a: 11.9, b: 12 });
  assert.deepEqual(St.abNudge(ab, "a", -20, 100), { a: 0, b: 12 });
  assert.deepEqual(St.abNudge(ab, "b", -5, 100), { a: 10, b: 10.1 });
  assert.deepEqual(St.abNudge(ab, "b", 500, 100), { a: 10, b: 100 });
  assert.deepEqual(St.abNudge({ a: 5, b: null }, "b", 1), { a: 5, b: null });
  assert.equal(St.abNudge(null, "a", 1), null);
});

/* ------------------------------------------------------------ ends at */

test("ends at: speed shortens the wait; time display cycles", () => {
  assert.equal(St.endsAt(0, 600, 1), 600000);
  assert.equal(St.endsAt(0, 600, 2), 300000);
  assert.equal(St.endsAt(0, 0, 1), null);
  assert.equal(St.endsAt(0, Infinity, 1), null);
  assert.equal(St.nextTimeMode("elapsed"), "remaining");
  assert.equal(St.nextTimeMode("remaining"), "endsAt");
  assert.equal(St.nextTimeMode("endsAt"), "elapsed");
  assert.equal(St.nextTimeMode("bogus"), "elapsed");
});

/* --------------------------------------------------------- skip silence */

test("skip silence: fast only after a short quiet stretch, back at once on sound", () => {
  let st = { quiet: 0, fast: false };
  let r = St.silenceStep(st, 0.001, 0.1, 1.25); st = r.st;
  assert.equal(r.rate, 1.25);
  for (let i = 0; i < 3; i++) { r = St.silenceStep(st, 0.0, 0.1, 1.25); st = r.st; }
  assert.equal(r.st.fast, true);
  assert.equal(r.rate, St.SILENCE.fastRate);
  r = St.silenceStep(st, 0.2, 0.1, 1.25);
  assert.equal(r.rate, 1.25);
  assert.equal(r.st.quiet, 0);
  // never slower than the chosen speed
  assert.equal(St.silenceStep({ quiet: 1, fast: true }, 0, 0.1, 3.5).rate, 3.5);
  assert.equal(Math.round(St.silenceSaved(10, 1, 3)), 20);
});

/* -------------------------------------------------------- chapter files */

test("chapter files: WebVTT chapter track", () => {
  const ch = C.parseChapterFile("WEBVTT\n\nchapter-1\n00:00:00.000 --> 00:01:00.000\nOpening\n\n00:01:00.000 --> 00:05:00.000\n<b>Main part</b>\n", "x.vtt");
  assert.deepEqual(ch, [{ start: 0, title: "Opening" }, { start: 60, title: "Main part" }]);
});

test("chapter files: FFmetadata with a time base", () => {
  const ch = C.parseChapterFile(";FFMETADATA1\ntitle=Film\n\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=90000\ntitle=Intro\n\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=90000\nEND=200000\ntitle=Act one\n");
  assert.deepEqual(ch, [{ start: 0, title: "Intro" }, { start: 90, title: "Act one" }]);
});

test("chapter files: OGM list and plain lines", () => {
  const ogm = C.parseChapterFile("CHAPTER01=00:00:00.000\nCHAPTER01NAME=Start\nCHAPTER02=00:10:30.500\nCHAPTER02NAME=Middle\n");
  assert.deepEqual(ogm, [{ start: 0, title: "Start" }, { start: 630.5, title: "Middle" }]);
  const plain = C.parseChapterFile("0:00 Intro\n12:34 - The experiment\n1:02:03.5 Results\nnot a chapter");
  assert.deepEqual(plain, [{ start: 0, title: "Intro" }, { start: 754, title: "The experiment" }, { start: 3723.5, title: "Results" }]);
  assert.deepEqual(C.parseChapterFile("0:00\n1:00"), [{ start: 0, title: "Chapter 1" }, { start: 60, title: "Chapter 2" }]);
  assert.deepEqual(C.parseChapterFile("hello"), []);
});

test("chapter files: WebVTT export round-trips", () => {
  const ch = [{ start: 0, title: "A" }, { start: 75.5, title: "B --> C" }];
  const vtt = C.chaptersToVtt(ch, 300);
  assert.match(vtt, /^WEBVTT/);
  assert.match(vtt, /00:01:15\.500 --> 00:05:00\.000/);
  assert.deepEqual(C.parseChapterFile(vtt, "c.vtt"), [{ start: 0, title: "A" }, { start: 75.5, title: "B → C" }]);
});

/* ------------------------------------------------ embedded chapters: MP4 */

const enc = (s) => new TextEncoder().encode(s);
const cat = (...parts) => { const n = parts.reduce((a, p) => a + p.length, 0); const o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
const be32 = (v) => new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const be64 = (v) => cat(be32(Math.floor(v / 4294967296)), be32(v >>> 0));
const box = (type, ...payload) => { const p = cat(...payload); return cat(be32(p.length + 8), enc(type), p); };
const chpl = (list) => box("chpl", new Uint8Array([1, 0, 0, 0]), be32(0), new Uint8Array([list.length]),
  ...list.flatMap(([t, title]) => { const b = enc(title); return [be64(t * 1e7), new Uint8Array([b.length]), b]; }));

test("mp4: Nero chpl chapters in moov/udta", () => {
  const moov = box("moov", box("mvhd", new Uint8Array(100)), box("udta", chpl([[0, "Intro"], [65.5, "Ünïcode part"]])));
  const info = C.mp4ChapterInfo(moov);
  assert.deepEqual(info.chpl, [{ start: 0, title: "Intro" }, { start: 65.5, title: "Ünïcode part" }]);
  assert.equal(info.qt, null);
});

test("mp4: readEmbeddedChapters finds moov at the end of the file", async () => {
  const ftyp = box("ftyp", enc("isom"), be32(0), enc("isomiso2mp41"));
  const mdat = box("mdat", new Uint8Array(5000));
  const moov = box("moov", box("udta", chpl([[0, "One"], [30, "Two"]])));
  const ch = await C.readEmbeddedChapters(new Blob([ftyp, mdat, moov]), "film.mp4");
  assert.deepEqual(ch, [{ start: 0, title: "One" }, { start: 30, title: "Two" }]);
});

test("mp4: QuickTime chapter text track (tref/chap)", async () => {
  const ftyp = box("ftyp", enc("M4V "), be32(0), enc("M4V mp42isom"));
  const sample = (t) => { const b = enc(t); return cat(new Uint8Array([0, b.length]), b); };
  const s1 = sample("Opening"), s2 = sample("Finale");
  const mdat = box("mdat", s1, s2);
  const off1 = ftyp.length + 8, off2 = off1 + s1.length;
  const tkhd = (id) => box("tkhd", new Uint8Array(4), be32(0), be32(0), be32(id), new Uint8Array(68));
  const video = box("trak", tkhd(1), box("tref", box("chap", be32(2))));
  const stbl = box("stbl",
    box("stts", be32(0), be32(2), be32(1), be32(90000), be32(1), be32(10000)),
    box("stsz", be32(0), be32(0), be32(2), be32(s1.length), be32(s2.length)),
    box("stsc", be32(0), be32(1), be32(1), be32(2), be32(1)),
    box("stco", be32(0), be32(1), be32(off1)));
  const text = box("trak", tkhd(2), box("mdia", box("mdhd", new Uint8Array(4), be32(0), be32(0), be32(1000), be32(100000), be32(0)), box("minf", stbl)));
  const moov = box("moov", video, text);
  const info = C.mp4ChapterInfo(moov);
  assert.deepEqual(info.qt.times, [0, 90]);
  assert.deepEqual(info.qt.offsets, [off1, off2]);
  const ch = await C.readEmbeddedChapters(new Blob([ftyp, mdat, moov]), "show.m4v");
  assert.deepEqual(ch, [{ start: 0, title: "Opening" }, { start: 90, title: "Finale" }]);
});

test("mp4: no chapters and broken files give []", async () => {
  assert.deepEqual(await C.readEmbeddedChapters(new Blob([box("ftyp", enc("isom")), box("moov", box("mvhd", new Uint8Array(8)))]), "a.mp4"), []);
  assert.deepEqual(await C.readEmbeddedChapters(new Blob([new Uint8Array([0, 0, 0, 3, 1, 2, 3])]), "b.mp4"), []);
  assert.deepEqual(await C.readEmbeddedChapters(new Blob([enc("plain text, not a video")]), "c.txt"), []);
  assert.deepEqual(await C.readEmbeddedChapters(null), []);
});

/* ------------------------------------------- embedded chapters: Matroska */

const idBytes = (id) => { const out = []; let v = id; while (v > 0) { out.unshift(v & 255); v = Math.floor(v / 256); } return new Uint8Array(out); };
const sizeBytes = (n) => cat(new Uint8Array([0x01]), new Uint8Array([0, 0, 0, 0, 0, 0, 0]).map((_, i) => Math.floor(n / 256 ** (6 - i)) & 255));
const el = (id, ...payload) => { const p = cat(...payload); return cat(idBytes(id), sizeBytes(p.length), p); };
const uintEl = (id, v) => { const b = []; let x = v; do { b.unshift(x % 256); x = Math.floor(x / 256); } while (x > 0); return el(id, new Uint8Array(b)); };
const M = C.MKV;
const atom = (sec, title, extra = []) => el(M.ChapterAtom, uintEl(M.ChapterTimeStart, Math.round(sec * 1e9)), ...extra, el(M.ChapterDisplay, el(M.ChapString, enc(title))));
const ebmlHead = el(M.EBML, el(0x4282, enc("matroska")));

test("vint: sizes and ids", () => {
  assert.deepEqual(C.vint(new Uint8Array([0x81]), 0), { value: 1, len: 1, unknown: false });
  assert.deepEqual(C.vint(new Uint8Array([0x40, 0x02]), 0), { value: 2, len: 2, unknown: false });
  assert.equal(C.vint(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), 0, true).value, M.EBML);
  assert.equal(C.vint(new Uint8Array([0x01, 255, 255, 255, 255, 255, 255, 255]), 0).unknown, true);
});

test("mkv: chapters in the head of the file (hidden ones skipped)", async () => {
  const chapters = el(M.Chapters, el(M.EditionEntry, atom(0, "Cold open"), atom(125.25, "Hidden", [uintEl(M.ChapterFlagHidden, 1)]), atom(300, "Credits")));
  const seg = cat(idBytes(M.Segment), new Uint8Array([0x01, 255, 255, 255, 255, 255, 255, 255]), el(0x1549a966, new Uint8Array(10)), chapters, el(M.Cluster, new Uint8Array(50)));
  const file = cat(ebmlHead, seg);
  assert.deepEqual(C.mkvChapterInfo(file).chapters, [{ start: 0, title: "Cold open" }, { start: 300, title: "Credits" }]);
  assert.deepEqual(await C.readEmbeddedChapters(new Blob([file]), "x.mkv"), [{ start: 0, title: "Cold open" }, { start: 300, title: "Credits" }]);
});

test("mkv: chapters after the clusters, found through the SeekHead", async () => {
  const chapters = el(M.Chapters, el(M.EditionEntry, atom(0, "A"), atom(42, "B")));
  const cluster = el(M.Cluster, new Uint8Array(2000));
  const seekHeadLen = el(M.SeekHead, el(M.Seek, el(M.SeekID, idBytes(M.Chapters)), uintEl(M.SeekPosition, 4096))).length; // same width as the real position
  // Position is relative to the segment's data start: SeekHead, then the cluster, then Chapters.
  const pos = seekHeadLen + cluster.length;
  const seekHead = el(M.SeekHead, el(M.Seek, el(M.SeekID, idBytes(M.Chapters)), uintEl(M.SeekPosition, pos)));
  assert.equal(seekHead.length, seekHeadLen);
  const body = cat(seekHead, cluster, chapters);
  const file = cat(ebmlHead, idBytes(M.Segment), sizeBytes(body.length), body);
  const info = C.mkvChapterInfo(file);
  assert.equal(info.chapters, undefined);
  assert.equal(info.seek, ebmlHead.length + 4 + 8 + pos);
  assert.deepEqual(await C.readEmbeddedChapters(new Blob([file]), "y.webm"), [{ start: 0, title: "A" }, { start: 42, title: "B" }]);
});

test("mkv: the default edition wins", () => {
  const p = el(M.Chapters, el(M.EditionEntry, atom(0, "Ed1")), el(M.EditionEntry, uintEl(M.EditionFlagDefault, 1), atom(0, "Ed2 start"), atom(10, "Ed2 next")));
  const inner = C.ebmlElements(p, 0, p.length)[0];
  assert.deepEqual(C.parseMkvChaptersElement(p, inner.start, inner.end).map((c) => c.title), ["Ed2 start", "Ed2 next"]);
});

/* ------------------------------------------------------ remote & gamepad */

test("remote: key names and TV key codes", () => {
  assert.equal(remoteAction({ key: "MediaPlayPause" }), "playPause");
  assert.equal(remoteAction({ key: "MediaFastForward" }), "forward");
  assert.equal(remoteAction({ key: "ColorF0Red" }), "red");
  assert.equal(remoteAction({ key: "Unidentified", keyCode: 415 }), "play");
  assert.equal(remoteAction({ keyCode: 406 }), "blue");
  assert.equal(remoteAction({ key: "Pause", keyCode: 19 }), "", "a keyboard's Pause key isn't a remote key");
  assert.equal(remoteAction({ key: "a", keyCode: 65 }), "");
});

test("gamepad: right-stick scrub speed with a dead zone", () => {
  assert.equal(stickSeekRate(0.1), 0);
  assert.equal(stickSeekRate(-0.2), 0);
  assert.equal(stickSeekRate(1), 120);
  assert.equal(stickSeekRate(-1), -120);
  const mid = stickSeekRate(0.6);
  assert.ok(mid > 5 && mid < 120);
  assert.ok(stickSeekRate(0.9) > mid);
});
