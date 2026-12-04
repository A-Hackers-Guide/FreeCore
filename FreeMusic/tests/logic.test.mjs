// Unit tests for FreeMusic's pure modules. Run: node --test FreeMusic/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { kWeighting, biquad, loudness, trackGain, peaksOf, encodeWAV, decodeWAV, trimFade, mixTracks, smartSpeedStep, rmsDb, peakOf } from "../audiomath.js";
import { toXSPF, parseXSPF, parseCUE, cueTracks, lrcTime, buildLRC, lyricLines, parseTranscript, icecastTitle, icecastStatusURL, cleanOnAir, splitOnAir,
  shareRef, fromShareRef, packShare, unpackShare, b64urlEncode, b64urlDecode, hashStr, parseLRC } from "../formats.js";
import { testGroup, applyRules, fromLegacy, describe, dailyMixes, forgottenFavourites, seededShuffle, spreadArtists } from "../rules.js";

const sine = (f, sec, fs, amp = 1) => { const n = Math.round(sec * fs), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = amp * Math.sin((2 * Math.PI * f * i) / fs); return x; };

/* ------------------------------------------------------------ loudness */
test("K-weighting matches the BS.1770 reference coefficients at 48 kHz", () => {
  const [s, h] = kWeighting(48000);
  assert.ok(Math.abs(s.b0 - 1.53512485958697) < 1e-6);
  assert.ok(Math.abs(s.a1 - -1.69065929318241) < 1e-6);
  assert.ok(Math.abs(h.a1 - -1.99004745483398) < 1e-6);
  assert.ok(Math.abs(h.a2 - 0.99007225036621) < 1e-6);
});
test("loudness: 0 dBFS 997 Hz sine in one channel is about -3.01 LUFS", () => {
  for (const fs of [48000, 44100, 22050]) {
    const l = loudness([sine(997, 5, fs)], fs);
    assert.ok(Math.abs(l - -3.01) < 0.1, `fs ${fs}: ${l}`);
  }
});
test("loudness: -20 dB sine is 20 dB quieter; silence is -Infinity; gating ignores silence", () => {
  const fs = 22050;
  const a = loudness([sine(997, 4, fs, 1)], fs), b = loudness([sine(997, 4, fs, 0.1)], fs);
  assert.ok(Math.abs(a - b - 20) < 0.05);
  assert.equal(loudness([new Float32Array(fs * 3)], fs), -Infinity);
  const half = new Float32Array(fs * 8); half.set(sine(997, 4, fs, 0.1));
  assert.ok(Math.abs(loudness([half], fs) - b) < 0.3);
});
test("trackGain: reaches the target, never clips, clamps", () => {
  assert.equal(trackGain(-20, 0.5, -14), Math.min(6, Math.round((-1 - 20 * Math.log10(0.5)) * 100) / 100));
  assert.equal(trackGain(-8, 1, -14), -6);
  assert.equal(trackGain(-60, 0.001, -14), 9);
  assert.equal(trackGain(-Infinity, 0), 0);
});
test("biquad passes DC through the shelf stage unchanged-ish", () => {
  const [s] = kWeighting(44100);
  const y = biquad(new Float32Array(2000).fill(0.5), s);
  assert.ok(Math.abs(y[1999] - 0.5) < 0.01);
});

/* ------------------------------------------------------------ waveform / wav */
test("peaksOf: bins, scaling and empty input", () => {
  const x = new Float32Array(1000); x[10] = 0.5; x[990] = -1;
  const p = peaksOf([x], 10);
  assert.equal(p.length, 10);
  assert.equal(p[9], 255);
  assert.ok(p[0] > 100 && p[0] < 255);
  assert.equal(p[5], 0);
  assert.equal(peaksOf([], 4).length, 4);
});
test("WAV round trip (stereo, clipping)", () => {
  const L = new Float32Array([0, 0.5, -0.5, 1.5]), R = new Float32Array([0.25, -1, 0, 0]);
  const bytes = encodeWAV([L, R], 8000);
  assert.equal(bytes.length, 44 + 4 * 2 * 2);
  const back = decodeWAV(bytes);
  assert.equal(back.sampleRate, 8000);
  assert.equal(back.channels.length, 2);
  assert.ok(Math.abs(back.channels[0][1] - 0.5) < 1e-3);
  assert.ok(Math.abs(back.channels[0][3] - 1) < 1e-3);
  assert.ok(Math.abs(back.channels[1][1] - -1) < 1e-3);
});
test("trimFade cuts and fades", () => {
  const x = new Float32Array(100).fill(1);
  const [y] = trimFade([x], 10, { start: 2, end: 8, fadeIn: 1, fadeOut: 1 });
  assert.equal(y.length, 60);
  assert.equal(y[0], 0);
  assert.equal(y[30], 1);
  assert.equal(y[59], 0);
});
test("mixTracks: offset, mute, solo, centre pan unity and anti-clip", () => {
  const one = [new Float32Array(10).fill(0.4)];
  const [L, R] = mixTracks([{ channels: one, offset: 0.5 }], 10);
  assert.equal(L.length, 15);
  assert.equal(L[0], 0);
  assert.ok(Math.abs(L[7] - 0.4) < 1e-6 && Math.abs(R[7] - 0.4) < 1e-6);
  const [L2] = mixTracks([{ channels: one }, { channels: one, mute: true }], 10);
  assert.ok(Math.abs(L2[3] - 0.4) < 1e-6);
  const [L3] = mixTracks([{ channels: one, solo: true }, { channels: [new Float32Array(10).fill(0.3)] }], 10);
  assert.ok(Math.abs(L3[3] - 0.4) < 1e-6);
  const [L4] = mixTracks([{ channels: one }, { channels: one }, { channels: one }], 10);
  assert.ok(peakOf([L4]) <= 0.981);
  const [Lp, Rp] = mixTracks([{ channels: one, pan: -1 }], 10);
  assert.ok(Lp[2] > 0.5 && Math.abs(Rp[2]) < 1e-6);
});
test("smart speed: speeds up only after a long enough silence", () => {
  let s = {};
  s = smartSpeedStep(s, -60, 100); assert.equal(s.fast, false);
  s = smartSpeedStep(s, -60, 100); s = smartSpeedStep(s, -60, 100); assert.equal(s.fast, true);
  s = smartSpeedStep(s, -60, 100); assert.equal(s.saved, 100);
  s = smartSpeedStep(s, -20, 100); assert.equal(s.fast, false);
  assert.equal(rmsDb(new Float32Array(10)), -Infinity);
  assert.ok(Math.abs(rmsDb(new Float32Array(10).fill(0.5)) - -6.02) < 0.01);
});

/* ------------------------------------------------------------------ formats */
test("XSPF round trip with escaping", () => {
  const x = toXSPF("Mix & match", [{ location: "https://archive.org/download/x/a b.mp3", title: "A <b>", creator: "Me", album: "Al", duration: 61.5 }, { location: "file.mp3", title: "Two" }]);
  const p = parseXSPF(x);
  assert.equal(p.name, "Mix & match");
  assert.equal(p.entries.length, 2);
  assert.equal(p.entries[0].info.title, "A <b>");
  assert.equal(p.entries[0].info.duration, 61.5);
  assert.equal(p.entries[1].info.duration, -1);
});
test("CUE sheets: tracks, times, performer fallback", () => {
  const cue = `REM GENRE Jazz\nREM DATE 1959\nPERFORMER "Band"\nTITLE "Album"\nFILE "Album.flac" WAVE\n  TRACK 01 AUDIO\n    TITLE "One"\n    INDEX 01 00:00:00\n  TRACK 02 AUDIO\n    TITLE "Two"\n    PERFORMER "Guest"\n    INDEX 00 03:58:00\n    INDEX 01 04:00:37\n`;
  const c = parseCUE(cue);
  assert.equal(c.genre, "Jazz");
  assert.equal(c.files[0].name, "Album.flac");
  const t = cueTracks(c, 0, 600);
  assert.equal(t.length, 2);
  assert.equal(t[0].artist, "Band");
  assert.equal(t[1].artist, "Guest");
  assert.ok(Math.abs(t[1].start - (240 + 37 / 75)) < 1e-9);
  assert.ok(Math.abs(t[0].duration - t[1].start) < 1e-9);
  assert.ok(Math.abs(t[1].end - 600) < 1e-9);
  assert.equal(cueTracks(c, 0, 0)[1].end, null);
});
test("LRC writing round-trips through the reader", () => {
  assert.equal(lrcTime(0), "[00:00.00]");
  assert.equal(lrcTime(61.256), "[01:01.26]");
  assert.equal(lrcTime(59.999), "[01:00.00]");
  const lrc = buildLRC(["Hello", "World", "skipped"], [1.5, 3.25, null], { title: "T", artist: "A" });
  assert.ok(lrc.includes("[ti:T]"));
  const back = parseLRC(lrc);
  assert.deepEqual(back.map((l) => l.text), ["Hello", "World"]);
  assert.ok(Math.abs(back[1].t - 3.25) < 0.01);
  assert.deepEqual(lyricLines("[00:01.00]a\n\n\nb\n"), ["a", "", "b", ""]);
});
test("transcripts: SRT, VTT voices, JSON segments, HTML", () => {
  const srt = "1\n00:00:01,000 --> 00:00:02,500\nAlice: Hi there\n\n2\n00:00:02,600 --> 00:00:04,000\nAlice: how are you\n\n3\n00:00:05,000 --> 00:00:06,000\nBob: Fine";
  const s = parseTranscript(srt, "application/srt");
  assert.equal(s.length, 2);
  assert.equal(s[0].speaker, "Alice");
  assert.equal(s[0].text, "Hi there how are you");
  assert.equal(s[1].t, 5);
  const v = parseTranscript("WEBVTT\n\n00:01.000 --> 00:02.000\n<v Carol>Hello</v>", "text/vtt");
  assert.equal(v[0].speaker, "Carol");
  assert.equal(v[0].text, "Hello");
  const j = parseTranscript(JSON.stringify({ version: "1.0.0", segments: [{ speaker: "A", startTime: 0.5, endTime: 1, body: "One" }, { speaker: "B", startTime: 1.2, endTime: 2, body: "Two" }] }), "application/json");
  assert.equal(j.length, 2);
  assert.equal(j[1].t, 1.2);
  const h = parseTranscript("<p>First &amp; best</p><p>Second</p>", "text/html");
  assert.deepEqual(h.map((x) => x.text), ["First & best", "Second"]);
});
test("Icecast now playing", () => {
  assert.equal(icecastStatusURL("https://s1.example.com:8000/live.mp3?x=1"), "https://s1.example.com:8000/status-json.xsl");
  const j = { icestats: { source: [{ listenurl: "http://s1.example.com:8000/other", title: "Nope" }, { listenurl: "http://localhost:8000/live.mp3", title: "Song", artist: "Artist", server_name: "Station" }] } };
  assert.equal(icecastTitle(j, "https://s1.example.com:8000/live.mp3"), "Artist - Song");
  assert.equal(icecastTitle({ icestats: { source: { listenurl: "x", title: "Only one" } } }, "https://a/b"), "Only one");
  assert.equal(icecastTitle({ icestats: {} }, "https://a/b"), "");
  assert.equal(cleanOnAir("https://station.example"), "");
  assert.equal(cleanOnAir("Station", "station"), "");
  assert.deepEqual(splitOnAir("A - B - C"), { artist: "A", title: "B - C" });
});
test("share refs: legal kinds only, validated, ids stable", async () => {
  const a = { kind: "archive", ident: "gd1977-05-08", file: "d1t01.mp3", title: "Intro", artist: "Grateful Dead", album: "Cornell", duration: 60.4 };
  const back = fromShareRef(shareRef(a));
  assert.equal(back.id, "a:gd1977-05-08/d1t01.mp3");
  assert.equal(back.src, "https://archive.org/download/gd1977-05-08/d1t01.mp3");
  assert.equal(shareRef({ kind: "local", id: "l:1", title: "Mine" }), null);
  assert.equal(fromShareRef(["a", "../evil", "x.mp3"]), null);
  assert.equal(fromShareRef(["a", "ok", "../x.mp3"]), null);
  const r = fromShareRef(shareRef({ kind: "radio", uuid: "96062a7b-0601-11e8-ae97-52543be04c81", title: "Station", art: "http://insecure/x.png", src: "http://whatever" }));
  assert.equal(r.src, "");
  assert.equal(r.art, "");
  assert.equal(r.needsLookup, true);
  const p = fromShareRef(shareRef({ kind: "podcast", podId: "123", guid: "g1", title: "Ep", artist: "Show", src: "https://cdn.example/ep.mp3" }));
  assert.equal(p.id, "e:" + hashStr("123|g1"));
  assert.equal(fromShareRef(shareRef({ kind: "podcast", podId: "1", guid: "g", src: "http://cdn/ep.mp3" })), null);
  const obj = { n: "My list", t: [shareRef(a)] };
  const code = await packShare(obj);
  assert.deepEqual(await unpackShare(code), obj);
  assert.deepEqual([...b64urlDecode(b64urlEncode(new Uint8Array([0, 255, 62, 63])))], [0, 255, 62, 63]);
});

/* -------------------------------------------------------------------- rules */
const now = Date.UTC(2026, 11, 3);
const ctxOf = (o = {}) => ({ plays: (id) => (o.plays || {})[id] || 0, last: (id) => (o.last || {})[id] || 0, rating: (id) => (o.rating || {})[id] || 0, liked: (id) => (o.liked || []).includes(id), now });
const T = [
  { id: "1", kind: "local", title: "So What", artist: "Miles", genre: "Jazz", year: "1959", duration: 545, added: now - 2 * 86400e3 },
  { id: "2", kind: "local", title: "Blue in Green", artist: "Miles", genre: "Jazz; Modal", year: "1959", duration: 337, added: now - 40 * 86400e3 },
  { id: "3", kind: "archive", title: "Stomp", artist: "Band", genre: "Rock", year: "1975", duration: 200 },
  { id: "4", kind: "local", title: "Étude", artist: "Chopin", genre: "", year: "", duration: 120 },
];
test("rules: nested and/or groups with every field type", () => {
  const ctx = ctxOf({ plays: { 1: 5, 3: 1 }, rating: { 2: 5 }, liked: ["3"], last: { 1: now - 86400e3 } });
  const def = { match: { op: "and", rules: [{ field: "genre", cmp: "has", value: "jazz" }, { op: "or", rules: [{ field: "plays", cmp: "gte", value: "3" }, { field: "rating", cmp: "gte", value: "4" }] }] }, sort: "title", limit: 10 };
  assert.deepEqual(applyRules(def, T, ctx).map((t) => t.id), ["2", "1"]);
  const g = (r) => T.filter((t) => testGroup({ op: "and", rules: [r] }, t, ctx)).map((t) => t.id);
  assert.deepEqual(g({ field: "title", cmp: "has", value: "etude" }), ["4"]);
  assert.deepEqual(g({ field: "genre", cmp: "empty" }), ["4"]);
  assert.deepEqual(g({ field: "year", cmp: "between", value: "1950-1960" }), ["1", "2"]);
  assert.deepEqual(g({ field: "duration", cmp: "gte", value: "5" }), ["1", "2"]);
  assert.deepEqual(g({ field: "added", cmp: "lt", value: "7" }), ["1"]);
  assert.deepEqual(g({ field: "lastPlayed", cmp: "never" }), ["2", "3", "4"]);
  assert.deepEqual(g({ field: "liked", cmp: "yes" }), ["3"]);
  assert.deepEqual(g({ field: "source", cmp: "is", value: "archive" }), ["3"]);
  assert.deepEqual(g({ field: "rating", cmp: "empty" }), ["1", "3", "4"]);
  assert.equal(testGroup({ op: "and", rules: [] }, T[0], ctx), true);
  assert.match(describe(def.match), /Genre contains jazz and \(Play count at least 3 or Rating at least 4\)/);
});
test("rules: legacy smart playlists convert", () => {
  const ctx = ctxOf({ plays: { 1: 2, 3: 9 } });
  assert.deepEqual(applyRules(fromLegacy({ rule: "most", limit: 5 }), T, ctx).map((t) => t.id), ["3", "1"]);
  assert.deepEqual(applyRules(fromLegacy({ rule: "year", value: "1970-1980" }), T, ctx).map((t) => t.id), ["3"]);
  assert.deepEqual(applyRules(fromLegacy({ rule: "never" }), T, ctx).map((t) => t.id), ["2", "4"]);
  const kept = fromLegacy({ id: "x", name: "N", rule: "genre", value: "rock" });
  assert.equal(kept.id, "x");
  assert.equal(kept.match.rules[0].value, "rock");
});
test("mixes: deterministic daily mixes, artists spread, forgotten favourites", () => {
  const many = [];
  for (let i = 0; i < 20; i++) many.push({ id: "j" + i, kind: "local", title: "J" + i, artist: "A" + (i % 3), genre: "Jazz" });
  for (let i = 0; i < 6; i++) many.push({ id: "r" + i, kind: "archive", title: "R" + i, artist: "B", genre: "rock" });
  many.push({ id: "x", kind: "radio", title: "station", genre: "jazz" });
  const ctx = ctxOf({ plays: { j1: 10 }, liked: ["r1"] });
  const a = dailyMixes(many, ctx, { seed: 42 }), b = dailyMixes(many, ctx, { seed: 42 });
  assert.equal(a.length, 2);
  assert.equal(a[0].label, "Jazz");
  assert.deepEqual(a[0].tracks.map((t) => t.id), b[0].tracks.map((t) => t.id));
  assert.ok(!a.some((m) => m.tracks.some((t) => t.kind === "radio")));
  const s = spreadArtists([{ artist: "a" }, { artist: "a" }, { artist: "b" }]);
  assert.deepEqual(s.map((x) => x.artist), ["a", "b", "a"]);
  assert.notDeepEqual(seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], 1), seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], 2));
  const ff = forgottenFavourites(T, ctxOf({ liked: ["1", "2"], last: { 1: now - 100 * 86400e3, 2: now - 86400e3 } }), { now });
  assert.deepEqual(ff.map((t) => t.id), ["1"]);
});
