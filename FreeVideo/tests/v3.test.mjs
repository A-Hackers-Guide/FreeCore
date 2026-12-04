// Unit tests for FreeVideo round 3: M3U / XMLTV parsing, wellbeing limits,
// transcript search + notes, keymaps, smart collections, import/export,
// watch-together sync, GIF encoder, Library of Congress and classics sources.
// Run: node tests/v3.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../m3u.js";
import * as W from "../wellbeing.js";
import * as Ln from "../learn.js";
import * as X from "../extras.js";
import { encodeGIF, lzwEncode, buildPalette } from "../gif.js";
import * as loc from "../sources/loc.js";
import * as classics from "../sources/classics.js";
import * as nasa from "../sources/nasa.js";
import { filterCSS, isDefaultAdj } from "../logic.js";

/* ------------------------------------------------------------------ M3U */

const M3U = `﻿#EXTM3U url-tvg="https://example.org/guide.xml.gz"\r
#EXTINF:-1 tvg-id="news.one" tvg-name="News One HD" tvg-logo="logos/one.png" group-title="News",News One\r
#EXTVLCOPT:http-user-agent=Foo\r
https://example.org/live/one.m3u8\r
#EXTINF:-1 tvg-id="" group-title="Movies, Classic",Film Club, Weekend\r
films/club.mp4\r
#EXTGRP:Radio
#EXTINF:120,Talk "Radio"
https://example.org/radio.mp3

rtmp://example.org/app/stream
https://example.org/live/one.m3u8
`;

test("m3u: attributes, names with commas, groups, relative URLs, EPG url", () => {
  const r = M.parseM3U(M3U, "https://example.org/lists/my.m3u");
  assert.equal(r.epgUrl, "https://example.org/guide.xml.gz");
  assert.equal(r.channels.length, 5);
  const [a, b, c, d, e] = r.channels;
  assert.deepEqual([a.name, a.tvgId, a.tvgName, a.group, a.kind], ["News One", "news.one", "News One HD", "News", "hls"]);
  assert.equal(a.logo, "https://example.org/lists/logos/one.png");
  assert.equal(b.name, "Film Club, Weekend");
  assert.equal(b.group, "Movies, Classic");
  assert.equal(b.url, "https://example.org/lists/films/club.mp4");
  assert.equal(b.kind, "file");
  assert.equal(c.name, 'Talk "Radio"');
  assert.equal(c.group, "Radio");
  assert.equal(c.duration, 120);
  assert.equal(d.kind, "unsupported");
  assert.equal(d.name, "stream");
  assert.notEqual(e.id, a.id, "duplicate URLs get distinct ids");
  assert.deepEqual(r.groups, ["News", "Movies, Classic", "Radio"]);
  // ids are stable across parses
  assert.equal(M.parseM3U(M3U, "https://example.org/lists/my.m3u").channels[0].id, a.id);
});

test("m3u: plain URL list and stream kinds", () => {
  const r = M.parseM3U("https://a.example/x.webm\nhttps://a.example/y?format=m3u8\n# comment\n");
  assert.equal(r.channels.length, 2);
  assert.equal(r.channels[0].name, "x");
  assert.equal(r.channels[1].kind, "hls");
  assert.equal(M.streamKind("https://x/a.mpd"), "dash");
  assert.equal(M.streamKind("https://x/watch"), "unknown");
  assert.equal(M.streamKind("udp://239.0.0.1:1234"), "unsupported");
  assert.ok(M.looksLikePlaylist("#EXTM3U\n#EXTINF:-1,A\nhttp://a/b.m3u8"));
  assert.ok(!M.looksLikePlaylist("#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=1\na.m3u8"));
  assert.ok(M.looksLikeHlsManifest("#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nseg.ts"));
});

/* ---------------------------------------------------------------- XMLTV */

const XMLTV = `<?xml version="1.0" encoding="UTF-8"?>
<tv>
  <channel id="news.one"><display-name>News One</display-name><icon src="https://e.org/one.png"/></channel>
  <channel id="arts"><display-name lang="en">Arts &amp; Culture</display-name><display-name>Arts HD</display-name></channel>
  <programme start="20261203180000 +0000" stop="20261203190000 +0000" channel="news.one"><title lang="en">Evening News</title><desc>Today&apos;s headlines</desc><category>News</category></programme>
  <programme start="20261203190000 +0000" stop="20261203193000 +0000" channel="news.one"><title><![CDATA[Weather & More]]></title></programme>
  <programme start="20261203200000 +0100" stop="20261203210000 +0100" channel="arts"><title>Opera Night</title></programme>
  <programme start="20261101000000 +0000" stop="20261101010000 +0000" channel="arts"><title>Old</title></programme>
</tv>`;

test("xmltv: time zones, entities, CDATA, window filter", () => {
  assert.equal(M.parseXmltvTime("20261203180000 +0000"), Date.UTC(2026, 11, 3, 18));
  assert.equal(M.parseXmltvTime("20261203200000 +0100"), Date.UTC(2026, 11, 3, 19));
  assert.equal(M.parseXmltvTime("20261203200000 -0530"), Date.UTC(2026, 11, 4, 1, 30));
  assert.ok(Number.isNaN(M.parseXmltvTime("soon")));
  const from = Date.UTC(2026, 11, 3, 12), to = Date.UTC(2026, 11, 4);
  const g = M.parseXMLTV(XMLTV, { from, to });
  assert.equal(g.channels.size, 2);
  assert.deepEqual(g.channels.get("arts").names, ["Arts & Culture", "Arts HD"]);
  assert.equal(g.channels.get("news.one").icon, "https://e.org/one.png");
  const news = g.programmes.get("news.one");
  assert.equal(news.length, 2);
  assert.equal(news[0].desc, "Today's headlines");
  assert.equal(news[1].title, "Weather & More");
  assert.equal(g.programmes.get("arts").length, 1, "old programme outside the window dropped");
  const only = M.parseXMLTV(XMLTV, { only: new Set(["arts"]) });
  assert.ok(!only.programmes.has("news.one"));
});

test("xmltv: channel matching, now/next, guide cells", () => {
  const g = M.parseXMLTV(XMLTV);
  assert.equal(M.matchEpgChannel({ tvgId: "news.one", name: "x" }, g.channels), "news.one");
  assert.equal(M.matchEpgChannel({ tvgId: "", name: "Arts HD" }, g.channels), "arts");
  assert.equal(M.matchEpgChannel({ tvgId: "", name: "ARTS & culture" }, g.channels), "arts");
  assert.equal(M.matchEpgChannel({ tvgId: "", name: "Nothing" }, g.channels), null);
  const news = g.programmes.get("news.one");
  const nn = M.nowNext(news, Date.UTC(2026, 11, 3, 18, 30));
  assert.equal(nn.now.title, "Evening News");
  assert.equal(nn.next.title, "Weather & More");
  assert.equal(nn.progress, 0.5);
  const gap = M.nowNext(news, Date.UTC(2026, 11, 3, 17));
  assert.equal(gap.now, null);
  assert.equal(gap.next.title, "Evening News");
  const win = M.guideWindow(Date.UTC(2026, 11, 3, 18, 40), 2);
  assert.equal(win.start, Date.UTC(2026, 11, 3, 18, 30));
  const cells = M.guideCells(news, win);
  assert.equal(cells.length, 2);
  assert.equal(cells[0].left, 0);
  assert.equal(cells[0].width, 0.25); // 18:30-19:00 of a 2 h window
  assert.equal(cells[1].left, 0.25);
});

/* ------------------------------------------------------------ wellbeing */

const at = (h, m = 0) => new Date(2026, 11, 3, h, m);

test("wellbeing: bedtime windows (overnight and same day)", () => {
  assert.ok(W.inBedtime(at(21), "20:30", "07:00"));
  assert.ok(W.inBedtime(at(6, 59), "20:30", "07:00"));
  assert.ok(!W.inBedtime(at(7), "20:30", "07:00"));
  assert.ok(!W.inBedtime(at(12), "20:30", "07:00"));
  assert.ok(W.inBedtime(at(13, 30), "13:00", "15:00"));
  assert.ok(!W.inBedtime(at(12), "", "07:00"));
  assert.ok(!W.inBedtime(at(12), "25:00", "07:00"));
  assert.equal(W.minutesToBedtime(at(20, 20), "20:30", "07:00"), 10);
  assert.equal(W.minutesToBedtime(at(22), "20:30", "07:00"), Infinity);
});

test("wellbeing: daily limit, wind-down, extra time", () => {
  assert.deepEqual(W.limitState({ usedSec: 100, limitMin: 0 }), { state: "off", leftSec: Infinity });
  assert.equal(W.limitState({ usedSec: 30 * 60, limitMin: 60 }).state, "ok");
  assert.deepEqual(W.limitState({ usedSec: 56 * 60, limitMin: 60, warnMin: 5 }), { state: "warn", leftSec: 240 });
  assert.equal(W.limitState({ usedSec: 60 * 60, limitMin: 60 }).state, "over");
  assert.equal(W.limitState({ usedSec: 60 * 60, limitMin: 60, extraMin: 15 }).state, "ok");
  const cfg = { limitMin: 60, warnMin: 5, bedFrom: "20:30", bedTo: "07:00", stillN: 3, breakMin: 45 };
  assert.equal(W.wellbeingCheck({ now: at(15), usedSec: 3600, cfg }).block, "limit");
  assert.equal(W.wellbeingCheck({ now: at(21), usedSec: 0, cfg }).block, "bedtime");
  assert.equal(W.wellbeingCheck({ now: at(21), usedSec: 0, cfg, bedOkUntil: at(21, 15).getTime() }).block, null);
  const warnBed = W.wellbeingCheck({ now: at(20, 27), usedSec: 0, cfg });
  assert.deepEqual(warnBed.warn, { kind: "bedtime", leftSec: 180 });
  const warnLim = W.wellbeingCheck({ now: at(15), usedSec: 57 * 60, cfg });
  assert.equal(warnLim.warn.kind, "limit");
  assert.ok(W.wellbeingCheck({ now: at(15), cfg, inARow: 3 }).still);
  assert.ok(!W.wellbeingCheck({ now: at(15), cfg, inARow: 2 }).still);
  assert.ok(W.wellbeingCheck({ now: at(15), cfg, continuousSec: 45 * 60 }).breakDue);
  assert.equal(W.wbSummary(cfg), "1 h a day · bedtime 20:30–07:00 · check-in after 3 episodes · break every 45 min");
  assert.equal(W.wbSummary({}), "Off");
  assert.ok(!W.wbActive(W.wbConfig({})));
  assert.equal(W.extraFor({ "2026-12-03": 15 }, "2026-12-03"), 15);
  assert.equal(W.dayKey(at(9).getTime()), "2026-12-03");
});

/* ------------------------------------------------------------- learning */

const CUES = [
  { start: 1, end: 3, text: "<i>Welcome</i> to the café" },
  { start: 3, end: 5, text: "Welcome to the café" },
  { start: 6, end: 9, text: "Today: rockets\nand ORBITS" },
  { start: 10, end: 12, text: "Orbits are &amp; curves" },
];
test("transcript: lines merge roll-ups, search folds accents and case", () => {
  const lines = Ln.transcriptLines(CUES);
  assert.equal(lines.length, 3);
  assert.deepEqual(lines[0], { start: 1, end: 5, text: "Welcome to the café" });
  assert.equal(lines[1].text, "Today: rockets and ORBITS");
  const hits = Ln.searchTranscript(lines, "orbit");
  assert.deepEqual(hits.map((x) => x.i), [1, 2]);
  assert.deepEqual(hits[0].ranges, [[19, 24]]);
  assert.deepEqual(Ln.searchTranscript(lines, "cafe").map((x) => x.i), [0]);
  assert.deepEqual(Ln.searchTranscript(lines, "rockets orbits").map((x) => x.i), [1]);
  assert.deepEqual(Ln.searchTranscript(lines, "  "), []);
  assert.equal(Ln.lineAt(lines, 0.5), -1);
  assert.equal(Ln.lineAt(lines, 7), 1);
  assert.equal(Ln.lineAt(lines, 100), 2);
});

test("chapters from a description, notes as Markdown", () => {
  const ch = Ln.chaptersFromText("Great talk.\n0:00 Intro\n02:15 - The problem\n1:02:03 Q&A\nThanks");
  assert.deepEqual(ch, [{ start: 0, title: "Intro" }, { start: 135, title: "The problem" }, { start: 3723, title: "Q&A" }]);
  assert.deepEqual(Ln.chaptersFromText("Released 1:00 and more\n5:00 only one"), []);
  assert.deepEqual(Ln.chaptersFromText("5:00 B\n1:00 A"), [], "not increasing");
  const md = Ln.notesMarkdown({ title: "Rockets", url: "https://x/v", notes: [{ t: 75, text: "Second\nline two" }, { t: 5, text: "First" }], chapters: [{ start: 0, title: "Intro" }], link: (t) => "https://x/v?t=" + Math.floor(t), date: new Date("2026-12-03T10:00:00Z") });
  assert.ok(md.startsWith("# Rockets\n"));
  assert.ok(md.includes("- [0:00](https://x/v?t=0) Intro"));
  const iFirst = md.indexOf("[0:05]"), iSecond = md.indexOf("[1:15]");
  assert.ok(iFirst > 0 && iSecond > iFirst, "notes sorted by time");
  assert.ok(md.includes("  line two"));
  assert.ok(Ln.notesMarkdown({ title: "T" }).includes("_No notes yet._"));
  assert.equal(Ln.hms(3723), "1:02:03");
  assert.ok(Ln.SPEED_PRESETS.find((p) => p.id === "lecture").subs);
});

/* --------------------------------------------------------------- extras */

test("picture presets: warmth filter and preset detection", () => {
  assert.equal(filterCSS({ warmth: 0.35 }), "sepia(0.35)");
  assert.ok(isDefaultAdj({}));
  assert.ok(!isDefaultAdj({ warmth: 0.2 }));
  assert.equal(X.presetOf({}), "normal");
  assert.equal(X.presetOf(X.EQ_PRESETS.find((p) => p.id === "night").adj), "night");
  assert.equal(X.presetOf({ brightness: 1.5 }), "custom");
});

test("keymap: combos, merge, conflicts, rebind steals the key", () => {
  assert.equal(X.comboFromEvent({ key: "K" }), "k");
  assert.equal(X.comboFromEvent({ key: "ArrowLeft", shiftKey: true }), "shift+arrowleft");
  assert.equal(X.comboFromEvent({ key: ">", shiftKey: true }), ">");
  assert.equal(X.comboFromEvent({ key: "x", ctrlKey: true }), "ctrl+x");
  assert.equal(X.comboFromEvent({ key: "Shift" }), "");
  assert.equal(X.prettyCombo(" "), "Space");
  assert.equal(X.prettyCombo("shift+arrowleft"), "Shift + Arrow Left");
  const defaults = { play: " ", mute: "m", fs: "f" };
  assert.deepEqual(X.mergeKeymap(defaults, { mute: "u", bogus: "z", fs: "?" }), { play: " ", mute: "u", fs: "f" });
  assert.deepEqual(X.keyConflicts({ a: "x", b: "x", c: "y", d: "" }), { x: ["a", "b"] });
  const o = X.rebind(defaults, {}, "mute", "f");
  assert.deepEqual(X.mergeKeymap(defaults, o), { play: " ", mute: "f", fs: "" });
  assert.deepEqual(X.rebind(defaults, o, "mute", "m"), { fs: "" }, "back to default drops the override");
});

test("smart collections: in progress, unwatched, short, decades", () => {
  const items = [
    { key: "a", title: "A", pos: 100, dur: 600, at: 2, year: "1952" },
    { key: "b", title: "B", dur: 5400, year: "1939" },
    { key: "c", title: "C", finished: true, dur: 300, year: "1955" },
    { key: "a", title: "dup" },
    { key: "d", title: "D", pos: 50, dur: 900, at: 5 },
  ];
  const s = X.smartCollections(items);
  const by = Object.fromEntries(s.map((c) => [c.id, c.items.map((x) => x.key)]));
  assert.deepEqual(by["in-progress"], ["d", "a"]);
  assert.deepEqual(by.unwatched, ["b"]);
  assert.deepEqual(by.short, ["a", "c", "d"]);
  assert.deepEqual(by["decade-1950"], ["a", "c"]);
  assert.deepEqual(by["decade-1930"], ["b"]);
  assert.equal(s.findIndex((c) => c.id === "decade-1950") < s.findIndex((c) => c.id === "decade-1930"), true);
  assert.deepEqual(X.smartCollections([]), []);
});

test("collections export / import / merge", () => {
  const pls = [{ id: "pl1", name: "Noir", items: [{ source: "archive", id: "Detour", title: "Detour", poster: "https://archive.org/x.jpg", extra: 1 }] }];
  const ex = X.exportCollections(pls, Date.UTC(2026, 11, 3));
  assert.equal(ex.kind, "collections");
  assert.deepEqual(Object.keys(ex.collections[0].items[0]).sort(), ["ep", "id", "poster", "source", "sub", "title"]);
  const back = X.parseCollectionsImport(JSON.stringify(ex));
  assert.equal(back.collections.length, 1);
  assert.equal(back.errors.length, 0);
  const bad = X.parseCollectionsImport({ collections: [{ name: "X", items: [{ source: "evil", id: "1" }, { source: "nasa", id: "a", poster: "javascript:alert(1)" }] }] });
  assert.equal(bad.skipped, 1);
  assert.equal(bad.collections[0].items[0].poster, "");
  assert.deepEqual(X.parseCollectionsImport("not json").errors, ["That file isn't valid JSON."]);
  assert.equal(X.parseCollectionsImport({ foo: 1 }).collections.length, 0);
  const incoming = [{ id: "pl1", name: "Noir", items: [{ source: "archive", id: "Detour", ep: "" }, { source: "archive", id: "ScarletStreet", ep: "" }] }, { id: "zz", name: "noir 2", items: [] }, { id: "", name: "NOIR", items: [{ source: "nasa", id: "n1", ep: "" }] }];
  const m = X.mergeCollections(pls, incoming, { now: 5, newId: () => "new1" });
  assert.equal(m.list.length, 2);
  assert.deepEqual(m.list[0].items.map((x) => x.id), ["Detour", "ScarletStreet", "n1"]);
  assert.equal(m.list[1].id, "zz");
  assert.equal(pls[0].items.length, 1, "existing list not mutated");
});

test("watch together: expected position, sync decisions, synced start, signal codes", () => {
  assert.equal(X.expectedPos({ playing: true, t: 10, rate: 2, at: 1000 }, 3000), 14);
  assert.equal(X.expectedPos({ playing: false, t: 10, at: 0 }, 99999), 10);
  const d = X.syncDecision({ playing: false, t: 3, rate: 1 }, { playing: true, t: 10, rate: 1.5, at: 1000 }, 1000);
  assert.deepEqual(d, { seek: 10, play: true, rate: 1.5 });
  assert.deepEqual(X.syncDecision({ playing: true, t: 10.5, rate: 1 }, { playing: true, t: 10, rate: 1, at: 0 }, 0), { seek: null, play: null, rate: null });
  assert.equal(X.clockSkew(1000, 5100, 1200), 4000);
  assert.equal(X.expectedPos({ playing: true, t: 0, at: 5000 }, 2000, -4000), 1, "skew corrects the other clock");
  assert.equal(X.syncedStartPos(1000, 61000), 60);
  assert.equal(X.syncedStartPos(5000, 1000), 0);
  const code = X.packSignal({ type: "offer", sdp: "v=0\r\na=x ünï\r\n", path: "/watch/archive/x" });
  assert.ok(code.startsWith("FV1."));
  assert.deepEqual(X.unpackSignal("  " + code.slice(0, 20) + "\n" + code.slice(20) + " "), { type: "offer", sdp: "v=0\r\na=x ünï\r\n", path: "/watch/archive/x" });
  assert.throws(() => X.unpackSignal("hello"), /isn't a FreeVideo/);
  assert.throws(() => X.unpackSignal(X.packSignal({ type: "x" })), /damaged/);
  assert.equal(X.slimSDP("v=0\na=extmap:1 x\na=ice-ufrag:abc\n"), "v=0\r\na=ice-ufrag:abc\r\n");
});

/* ------------------------------------------------------------------ GIF */

// Minimal GIF decoder for the test: global palette + LZW of each frame.
function decodeGIF(bytes) {
  let p = 0;
  const u8 = () => bytes[p++], u16 = () => bytes[p++] | (bytes[p++] << 8);
  const sig = String.fromCharCode(...bytes.slice(0, 6)); p = 6;
  const w = u16(), hgt = u16(), flags = u8(); u8(); u8();
  const gct = 1 << ((flags & 7) + 1);
  const pal = bytes.slice(p, p + gct * 3); p += gct * 3;
  const frames = [];
  let loop = null;
  for (;;) {
    const b = u8();
    if (b === 0x3b) break;
    if (b === 0x21) {
      const label = u8();
      if (label === 0xff) { const n = u8(); const id = String.fromCharCode(...bytes.slice(p, p + n)); p += n; if (id === "NETSCAPE2.0") { u8(); u8(); loop = u16(); u8(); } else { let s; while ((s = u8())) p += s; } }
      else { let s; while ((s = u8())) p += s; }
      continue;
    }
    if (b !== 0x2c) throw new Error("bad block " + b);
    u16(); u16(); const fw = u16(), fh = u16(); u8();
    const min = u8();
    const data = [];
    let s; while ((s = u8())) { for (let i = 0; i < s; i++) data.push(u8()); }
    // LZW decode
    const clear = 1 << min, eoi = clear + 1;
    let size = min + 1, dict = [], out = [], prev = null, bit = 0;
    const reset = () => { dict = []; for (let i = 0; i < clear; i++) dict[i] = [i]; dict[clear] = []; dict[eoi] = null; size = min + 1; prev = null; };
    reset();
    for (;;) {
      let code = 0;
      for (let i = 0; i < size; i++) { code |= ((data[(bit >> 3)] >> (bit & 7)) & 1) << i; bit++; }
      if (code === clear) { reset(); continue; }
      if (code === eoi) break;
      let entry = dict[code];
      if (!entry) entry = [...dict[prev], dict[prev][0]];
      out.push(...entry);
      if (prev !== null && dict.length < 4096) dict.push([...dict[prev], entry[0]]);
      prev = code;
      if (dict.length === (1 << size) && size < 12) size++;
    }
    frames.push({ w: fw, h: fh, idx: out });
  }
  return { sig, w, h: hgt, pal, frames, loop };
}

test("gif: header, palette, loop, and LZW round-trip of pixels", () => {
  const W_ = 23, H_ = 17;
  const mk = (seed) => {
    const f = new Uint8ClampedArray(W_ * H_ * 4);
    for (let i = 0; i < W_ * H_; i++) {
      const c = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [250, 250, 250], [0, 0, 0]][(i * 7 + seed * 3 + (i % W_)) % 5];
      f.set([...c, 255], i * 4);
    }
    return f;
  };
  const frames = [mk(0), mk(1), mk(2)];
  const gif = encodeGIF(frames, W_, H_, { delayCs: 8 });
  const d = decodeGIF(gif);
  assert.equal(d.sig, "GIF89a");
  assert.equal(d.w, W_); assert.equal(d.h, H_);
  assert.equal(d.loop, 0);
  assert.equal(d.frames.length, 3);
  for (let k = 0; k < 3; k++) {
    assert.equal(d.frames[k].idx.length, W_ * H_);
    for (let i = 0; i < W_ * H_; i++) {
      const j = d.frames[k].idx[i];
      const got = [d.pal[j * 3], d.pal[j * 3 + 1], d.pal[j * 3 + 2]];
      const want = frames[k].slice(i * 4, i * 4 + 3);
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(got[c] - want[c]) <= 8, `pixel ${i} frame ${k}`);
    }
  }
  assert.equal(gif[gif.length - 1], 0x3b);
});

test("gif: LZW handles long runs past the 4096-code table reset", () => {
  const n = 120000;
  const idx = new Uint8Array(n);
  let x = 12345;
  for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; idx[i] = (x >> 16) & 255; }
  const frame = new Uint8ClampedArray(n * 4);
  const pal = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) pal.set([(i & 7) * 32 + 4, ((i >> 3) & 7) * 32 + 4, ((i >> 6) & 3) * 64 + 4], i * 3);
  for (let i = 0; i < n; i++) frame.set([pal[idx[i] * 3], pal[idx[i] * 3 + 1], pal[idx[i] * 3 + 2], 255], i * 4);
  const d = decodeGIF(encodeGIF([frame], 400, 300, { palette: pal }));
  const got = d.frames[0].idx;
  assert.equal(got.length, n);
  assert.ok(idx.every((v, i) => v === got[i]), "indices round-trip");
  assert.ok(lzwEncode([0, 0, 0, 0], 2).length > 0);
  assert.ok(buildPalette([new Uint8ClampedArray(16)]).length >= 3);
});

/* ------------------------------------------------------------- sources */

const LOC_SEARCH = {
  pagination: { next: "https://www.loc.gov/...&sp=2", total: 1288 },
  results: [
    { id: "http://www.loc.gov/item/2015600171/", title: "News parade of the year 1945", date: "1945", genre: ["Newsreels", "Short films"], image_url: ["https://tile.loc.gov/a.gif"],
      resources: [{ duration: 573, height: 1080, width: 1440, poster: "//tile.loc.gov/storage-services/service/mbrs/ntscrm/00056155/00056155.jpg", video: "https://tile.loc.gov/storage-services/service/mbrs/ntscrm/00056155/00056155.mp4",
        video_stream: "https://tile.loc.gov/streaming-services/iiif/x/default.m3u8", closed_captions: "https://tile.loc.gov/streaming-services/iiif/x/default.vtt" }] },
    { id: "http://www.loc.gov/item/nope/", title: "No video", resources: [{ image: "x.jpg" }] },
  ],
};
test("loc: search URL, cards, item parsing", () => {
  const u = new URL(loc.buildSearchURL({ q: "newsreel", page: 2, rows: 12, decade: 1920 }));
  assert.equal(u.pathname, "/collections/national-screening-room/");
  assert.equal(u.searchParams.get("fo"), "json");
  assert.equal(u.searchParams.get("sp"), "2");
  assert.equal(u.searchParams.get("c"), "12");
  assert.equal(u.searchParams.get("dates"), "1920/1929");
  assert.equal(u.searchParams.get("fa"), "online-format:video");
  const r = loc.parseSearch(LOC_SEARCH);
  assert.equal(r.items.length, 1, "items without video are skipped");
  assert.equal(r.hasNext, true);
  const c = r.items[0];
  assert.deepEqual([c.source, c.id, c.year, c.runtime, c.sub], ["loc", "2015600171", "1945", 573, "1945 · Newsreels"]);
  assert.ok(c.poster.startsWith("https://tile.loc.gov/"));
  const it = loc.parseItem({ item: { id: "http://www.loc.gov/item/2015600171/", title: "News parade", date: "1945", description: ["MP3043 U.S. Copyright Office", "A year of news."], contributor_names: ["Castle Films", "Copyright Collection (Library of Congress)"], subject_headings: ["Atomic bomb--History"], rights: ["<p>Free to use</p>"] },
    resources: [{ duration: 573, files: [[{ download: "//tile.loc.gov/x/00056155.mp4", ccUrl: "//tile.loc.gov/x/00056155.vtt", poster: "//tile.loc.gov/x.jpg" }]] }] }, "2015600171");
  assert.equal(it.item.description, "A year of news.");
  assert.equal(it.item.creator, "Castle Films");
  assert.deepEqual(it.item.subjects, ["Atomic bomb"]);
  assert.equal(it.item.rights, "Free to use");
  assert.equal(it.episodes[0].qualities[0].url, "https://tile.loc.gov/x/00056155.mp4");
  assert.equal(it.episodes[0].subs[0].url, "https://tile.loc.gov/x/00056155.vtt");
  assert.throws(() => loc.parseItem({}), /wasn't found/);
});

test("classics facets, random page, NASA mission filters", () => {
  assert.equal(classics.facetQuery({ decade: 1950, genre: "western" }), 'year:[1950 TO 1959] AND subject:("western" OR "westerns" OR "cowboy")');
  assert.equal(classics.facetQuery({}), "");
  assert.equal(classics.randomPage(10, () => 0), 1);
  assert.equal(classics.randomPage(10, () => 0.999), 10);
  assert.equal(classics.randomPage(1e6, () => 0.99999), 5000);
  const u = new URL(nasa.buildSearchURL({ q: "artemis i", yearStart: 2022, center: "KSC" }));
  assert.equal(u.searchParams.get("year_start"), "2022");
  assert.equal(u.searchParams.get("center"), "KSC");
  assert.ok(nasa.topicById("apollo11"));
});

test("random classic picks from a popular slice", async () => {
  const calls = [];
  const search = async (o) => { calls.push(o); return { total: 1000, items: [{ id: "p" + o.page, title: "T" + o.page }] }; };
  const pick = await classics.randomClassic({ collection: "classic_tv", decade: 1950 }, search, () => 0.5);
  assert.equal(calls[0].rows, 1);
  assert.equal(calls[0].extra, "year:[1950 TO 1959]");
  assert.equal(calls[1].page, 201); // 40% of 1000 = 400 -> page 201
  assert.equal(pick.id, "p201");
  assert.equal(await classics.randomClassic({}, async () => ({ total: 0, items: [] })), null);
});

/* ------------------------------------------------- state: notes, wellbeing */

import { makeState } from "../state.js";
import { fixWebmDuration, readVint, writeVint } from "../webm.js";
function memStore() { const m = new Map(); return { get: (k, d) => (m.has(k) ? structuredClone(m.get(k)) : d), set: (k, v) => m.set(k, structuredClone(v)) }; }

test("state notes: add (same ms), sort, update, remove, count", () => {
  const S = makeState(memStore(), () => 5000);
  S.notes.add("archive:x", 30, "second");
  S.notes.add("archive:x", 12.34, " first ");
  assert.equal(S.notes.add("archive:x", 1, "   "), null);
  const l = S.notes.list("archive:x");
  assert.deepEqual(l.map((n) => [n.t, n.text]), [[12.3, "first"], [30, "second"]]);
  assert.notEqual(l[0].at, l[1].at);
  S.notes.update("archive:x", l[0].at, "edited");
  assert.equal(S.notes.list("archive:x")[0].text, "edited");
  S.notes.remove("archive:x", l[1].at);
  assert.equal(S.notes.count("archive:x"), 1);
  S.notes.remove("archive:x", l[0].at);
  assert.deepEqual(S.notes.all(), {});
});

test("state wellbeing: extra minutes per day, bedtime override, today's watch time", () => {
  let t = new Date(2026, 11, 3, 20, 0).getTime();
  const S = makeState(memStore(), () => t);
  const day = W.dayKey(t);
  assert.equal(S.wb.extra(day), 0);
  S.wb.addExtra(day, 15); S.wb.addExtra(day, 15);
  assert.equal(S.wb.extra(day), 30);
  S.wb.addExtra("2026-12-04", 5); // a new day drops old grants
  assert.equal(S.wb.extra(day), 0);
  S.wb.allowBedtime(30);
  assert.equal(S.wb.bedOkUntil(), t + 30 * 60000);
  S.stats.addWatch("archive", 120);
  assert.equal(S.wb.today(), 120);
  const r = W.wellbeingCheck({ now: new Date(t), usedSec: S.wb.today(), cfg: { limitMin: 2 }, extraMin: S.wb.extra(day) });
  assert.equal(r.block, "limit");
});

/* ------------------------------------------------------- WebM duration fix */

test("webm: vints and adding a Duration to Segment > Info", () => {
  assert.deepEqual([...writeVint(5, 1)], [0x85]);
  assert.deepEqual(readVint(writeVint(300, 2), 0), { value: 300, len: 2, unknown: false });
  assert.equal(readVint(Uint8Array.from([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]), 0).unknown, true);
  // EBML header (empty) + Segment (unknown size) + Info { TimecodeScale 1e6 } + Cluster stub
  const info = [0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40];
  const file = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x80, 0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
    0x15, 0x49, 0xa9, 0x66, 0x80 | info.length, ...info, 0x1f, 0x43, 0xb6, 0x75, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const r = fixWebmDuration(file, 12345);
  assert.ok(r);
  assert.equal(r.head.length, file.length + 11);
  const at = 17; // Info element
  assert.equal(r.head[at + 4], 0x80 | (info.length + 11));
  const d = new DataView(r.head.buffer, r.head.byteOffset + at + 5 + info.length + 3, 8).getFloat64(0);
  assert.equal(d, 12345);
  assert.equal(fixWebmDuration(r.head, 1), null); // already has one
  assert.equal(fixWebmDuration(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 1), null);
});
