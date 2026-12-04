// Unit tests for round 5's pure modules: ID3 writer, chapters, AutoEQ / EQ
// maths, key detection and the listening recap. Run: node --test FreeMusic/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { retagMP3, buildID3v23, stripID3v2, readFrames, id3Size, isMP3Name } from "../id3write.js";
import { parseID3v2, rgField } from "../tags.js";
import { parseChaptersJSON, findTimestamps, chaptersFromNotes, timeToSec, fmtTime } from "../chapterparse.js";
import { parseAutoEQ, toAutoEQText, biquadCoeffs, magnitudeDb, responseDb, suggestPreamp, logFreqs, profileFor, widthGains, curveAt, cleanFilter } from "../eqmath.js";
import { chromagram, estimateKey, chordOf, chordTimeline, analyzeKey, fft, camelot } from "../keydetect.js";
import { recap, streaks, parsePeriod, inPeriod, previousPeriod, personality, clockWedges, splitGenres, paletteFor, seededRandom, hashSeed, decadeOf, genreGroups, decadeGroups, albumShuffle } from "../recap.js";

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ""} expected ${b} ± ${eps}, got ${a}`);

/* ----------------------------------------------------------- ID3 writer */
// A fake MP3: an old ID3v2.3 tag (title, comment, APIC) + some "audio" frames.
function fakeMp3() {
  const old = buildID3v23({ title: "Old title", artist: "Old artist" }, { picture: { mime: "image/png", data: new Uint8Array(40).fill(7) }, padding: 64 });
  // A COMM frame we never edit should survive: add it by hand to a fresh tag.
  const comm = new Uint8Array([..."COMM"].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 9, 0, 0, 0, 101, 110, 103, 0, 104, 105, 33, 33]));
  const frames = readFrames(old).concat([{ id: "COMM", data: comm.subarray(10) }]);
  const tag = buildID3v23({ title: "Old title", artist: "Old artist" }, { keep: frames.filter((f) => f.id !== "TIT2" && f.id !== "TPE1"), padding: 32 });
  const audio = new Uint8Array(500); audio[0] = 0xff; audio[1] = 0xfb; for (let i = 2; i < 500; i++) audio[i] = (i * 31) & 0xff;
  return { file: new Uint8Array([...tag, ...audio]), audio };
}
test("ID3: retag writes fields that the reader reads back", () => {
  const { file, audio } = fakeMp3();
  const out = retagMP3(file, { title: "Nuevo título ☃", artist: "Ärtist", album: "Album", albumArtist: "Various", genre: "Jazz", year: "1999", track: "3/12", disc: "1", lyrics: "line one\nline two" });
  const tags = parseID3v2(out.subarray(0, id3Size(out)));
  assert.equal(tags.title, "Nuevo título ☃");
  assert.equal(tags.artist, "Ärtist");
  assert.equal(tags.album, "Album");
  assert.equal(tags.albumArtist, "Various");
  assert.equal(tags.genre, "Jazz");
  assert.equal(tags.year, "1999");
  assert.equal(tags.track, "3/12");
  assert.equal(tags.disc, "1");
  assert.equal(tags.lyrics, "line one\nline two");
  // Cover art kept, audio untouched.
  assert.ok(tags.picture && tags.picture.data.length === 40 && tags.picture.mime === "image/png");
  assert.deepEqual([...stripID3v2(out)], [...audio]);
});
test("ID3: frames we don't edit are copied; cleared fields disappear", () => {
  const { file } = fakeMp3();
  const out = retagMP3(file, { title: "T", artist: "" });
  const ids = readFrames(out).map((f) => f.id);
  assert.ok(ids.includes("COMM"));
  assert.ok(ids.includes("APIC"));
  assert.ok(!ids.includes("TPE1"));
  assert.equal(ids.filter((x) => x === "TIT2").length, 1);
});
test("ID3: a new picture replaces the old one; files without a tag get one", () => {
  const { file } = fakeMp3();
  const out = retagMP3(file, { title: "T" }, { picture: { mime: "image/jpeg", data: new Uint8Array(30).fill(9) } });
  assert.equal(readFrames(out).filter((f) => f.id === "APIC").length, 1);
  assert.equal(parseID3v2(out.subarray(0, id3Size(out))).picture.data[0], 9);
  const bare = new Uint8Array([0xff, 0xfb, 1, 2, 3, 4]);
  const tagged = retagMP3(bare, { title: "Hi" });
  assert.equal(parseID3v2(tagged).title, "Hi");
  assert.deepEqual([...stripID3v2(tagged)], [...bare]);
  assert.ok(isMP3Name("a.MP3") && !isMP3Name("a.flac"));
});

test("ReplayGain: TXXX frames and Vorbis / Opus fields are read", () => {
  const enc = (str) => [...str].map((c) => c.charCodeAt(0));
  const txxx = { id: "TXXX", data: Uint8Array.from([0, ...enc("REPLAYGAIN_TRACK_GAIN"), 0, ...enc("-6.50 dB")]) };
  const txxx2 = { id: "TXXX", data: Uint8Array.from([0, ...enc("replaygain_album_gain"), 0, ...enc("+1.25 dB")]) };
  const tag = buildID3v23({ title: "x" }, { keep: [txxx, txxx2] });
  const t = parseID3v2(tag);
  assert.equal(t.rgTrack, -6.5);
  assert.equal(t.rgAlbum, 1.25);
  // ...and retagging keeps them.
  assert.equal(parseID3v2(retagMP3(new Uint8Array([...tag, 0xff, 0xfb, 0, 0]), { title: "y" })).rgTrack, -6.5);
  const o = {};
  rgField(o, "REPLAYGAIN_TRACK_GAIN", "-3,2 dB"); rgField(o, "R128_ALBUM_GAIN", "-512"); rgField(o, "OTHER", "1");
  assert.deepEqual(o, { rgTrack: -3.2, rgAlbum: 3 });
});

/* -------------------------------------------------------------- chapters */
test("chapters: Podcasting 2.0 JSON, sorted, toc:false skipped, only https links", () => {
  const list = parseChaptersJSON({ version: "1.2.0", chapters: [
    { startTime: 600, title: "Second", img: "http://insecure/x.jpg" },
    { startTime: 0, title: "Intro", url: "https://example.com/" },
    { startTime: 300, title: "Hidden", toc: false },
    { startTime: "x", title: "Broken" },
    { startTime: 900, title: "  Last   one ", endTime: 1200 },
  ] });
  assert.deepEqual(list.map((c) => c.title), ["Intro", "Second", "Last one"]);
  assert.equal(list[0].url, "https://example.com/");
  assert.equal(list[1].img, undefined);
  assert.equal(list[2].end, 1200);
  assert.deepEqual(parseChaptersJSON("not json"), []);
});
test("chapters: timestamps in show notes", () => {
  const ts = findTimestamps("Intro at 0:00, then (12:34) news, [1:02:03] the end. Meet at 10:30 am. Ratio 16:9. Version 1.2:30");
  assert.deepEqual(ts.map((t) => t.sec), [0, 754, 3723]);
  assert.equal(ts[1].text, "(12:34)");
  assert.equal(timeToSec("1:00:00"), 3600);
  assert.equal(fmtTime(3723), "1:02:03");
  assert.equal(fmtTime(65), "1:05");
});
test("chapters: a show-notes timeline becomes chapters", () => {
  const notes = "Show notes\n00:00 Welcome\n03:15 - The news\n17:40 Interview with Jo\n55:02 Goodbye\nThanks!";
  const ch = chaptersFromNotes(notes);
  assert.deepEqual(ch.map((c) => c.t), [0, 195, 1060, 3302]);
  assert.deepEqual(ch.map((c) => c.title), ["Welcome", "The news", "Interview with Jo", "Goodbye"]);
  // Inline (no newlines), and "Title - 00:00" style.
  assert.deepEqual(chaptersFromNotes("0:00 Intro 5:00 Part two 9:30 Outro").map((c) => c.title), ["Intro", "Part two", "Outro"]);
  assert.deepEqual(chaptersFromNotes("Intro - 0:00\nMain - 4:00\nEnd - 8:00").map((c) => c.title), ["Intro", "Main", "End"]);
  // Not a timeline: too few, or out of order.
  assert.deepEqual(chaptersFromNotes("at 5:00 and 6:00"), []);
  assert.deepEqual(chaptersFromNotes("10:00 a 5:00 b 20:00 c"), []);
});

/* ---------------------------------------------------------------- AutoEQ */
const APO = `Preamp: -6.4 dB
Filter 1: ON LSC Fc 105 Hz Gain 5.5 dB Q 0.70
Filter 2: ON PK Fc 2400 Hz Gain -3.1 dB Q 1.41
Filter 3: OFF PK Fc 6000 Hz Gain 2.0 dB Q 3.00
Filter 4: ON HSC Fc 10000 Hz Gain -2.5 dB Q 0.70
Filter 5: ON HPQ Fc 20 Hz Q 0.71
Filter 6: ON PK Fc 1,5 kHz Gain 1 dB BW Oct 1.0
# a comment
nonsense line`;
test("AutoEQ: parses an Equalizer APO ParametricEQ file", () => {
  const r = parseAutoEQ(APO);
  assert.equal(r.format, "parametric");
  assert.equal(r.preamp, -6.4);
  assert.equal(r.filters.length, 6);
  assert.deepEqual(r.filters.map((f) => f.type), ["lowshelf", "peaking", "peaking", "highshelf", "highpass", "peaking"]);
  assert.equal(r.filters[2].on, false);
  assert.equal(r.filters[1].f, 2400);
  assert.equal(r.filters[1].gain, -3.1);
  assert.equal(r.filters[5].f, 1500);
  near(r.filters[5].q, 1.414, 0.01, "BW 1 octave -> Q");
  // Round trip through the exporter.
  const again = parseAutoEQ(toAutoEQText(r.preamp, r.filters, "Test"));
  assert.equal(again.filters.length, 6);
  assert.equal(again.filters[3].type, "highshelf");
  near(again.filters[0].gain, 5.5, 0.05);
});
test("AutoEQ: GraphicEQ curve is fitted with peaking filters", () => {
  const pts = [[20, 6], [100, 6], [300, 0], [3000, 0], [6000, -4], [20000, -4]];
  const r = parseAutoEQ("GraphicEQ: " + pts.map(([f, g]) => `${f} ${g}`).join("; "));
  assert.equal(r.format, "graphic");
  const freqs = [40, 80, 1000, 1500, 8000, 12000];
  const resp = responseDb(r.filters, 0, freqs, 48000);
  freqs.forEach((f, i) => near(resp[i], curveAt(pts, f), 1.6, `at ${f} Hz`));
  assert.ok(r.preamp <= -5, "preamp guards the bass boost");
});
test("AutoEQ: garbage is rejected with a friendly error", () => {
  assert.throws(() => parseAutoEQ("hello world"), /No EQ filters/);
});
test("EQ maths: peaking filter has its gain at Fc and ~0 dB far away", () => {
  const c = biquadCoeffs("peaking", 1000, 6, 1, 48000);
  near(magnitudeDb(c, 1000, 48000), 6, 0.01);
  near(magnitudeDb(c, 20, 48000), 0, 0.05);
  const ls = biquadCoeffs("lowshelf", 100, -4, 0.707, 48000);
  near(magnitudeDb(ls, 20, 48000), -4, 0.2);
  near(magnitudeDb(ls, 5000, 48000), 0, 0.05);
  const hp = biquadCoeffs("highpass", 100, 0, 0.707, 48000);
  near(magnitudeDb(hp, 100, 48000), -3.01, 0.05);
  assert.ok(magnitudeDb(hp, 20, 48000) < -20);
  const f = logFreqs(10, 20, 20000);
  near(f[0], 20, 1e-9); near(f[9], 20000, 1e-6);
  assert.equal(suggestPreamp([{ type: "peaking", f: 100, gain: 4, q: 1 }]), -4);
  assert.equal(suggestPreamp([{ type: "peaking", f: 100, gain: -4, q: 1 }]), 0);
  assert.equal(cleanFilter({ type: "bogus", f: 1e9, gain: 99, q: -1 }).type, "peaking");
});
test("EQ profiles: picked by device id, then by label", () => {
  const profiles = { a: { id: "a", deviceId: "xyz", deviceLabel: "" }, b: { id: "b", deviceLabel: "Sony WH-1000XM4" }, c: { id: "c" } };
  assert.equal(profileFor(profiles, { id: "xyz", label: "" }).id, "a");
  assert.equal(profileFor(profiles, { id: "other", label: "Headphones (Sony WH-1000XM4 Stereo)" }).id, "b");
  assert.equal(profileFor(profiles, { id: "other", label: "Speakers (Realtek)" }), null);
  assert.equal(profileFor(profiles, null), null);
});
test("stereo width: mono, unchanged, wider without clipping", () => {
  assert.deepEqual(widthGains(1), { a: 1, b: 0 });
  assert.deepEqual(widthGains(0), { a: 0.5, b: 0.5 });
  const w = widthGains(2);
  near(w.a + Math.abs(w.b), 1, 1e-9);
  assert.ok(w.b < 0);
});

/* -------------------------------------------------------- key detection */
const FS = 22050;
const tone = (freqs, sec, fs = FS) => { const n = Math.round(sec * fs), x = new Float32Array(n); for (const f of freqs) for (let i = 0; i < n; i++) x[i] += Math.sin((2 * Math.PI * f * i) / fs) / freqs.length; return x; };
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
test("FFT: a pure tone lands in its bin", () => {
  const n = 256, re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * 10 * i) / n);
  fft(re, im);
  const mag = (k) => Math.hypot(re[k], im[k]);
  near(mag(10), n / 2, 1e-3);
  assert.ok(mag(20) < 1e-3);
});
test("chords: C major and A minor triads are recognised", () => {
  const c = chromagram(tone([hz(60), hz(64), hz(67)], 2), FS);
  assert.equal(chordOf(c.frames[3]).name, "C");
  const am = chromagram(tone([hz(57), hz(60), hz(64)], 2), FS);
  assert.equal(chordOf(am.frames[3]).name, "Am");
  assert.equal(chordOf(new Float32Array(12)).name, "N");
});
test("key: a I-IV-V-I progression in G major is G major; timeline follows the chords", () => {
  const G = [55, 59, 62], C = [60, 64, 67], D = [62, 66, 69];
  const parts = [G, C, D, G, G, C, D, G].map((ch) => tone(ch.map(hz), 2));
  const x = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0; for (const p of parts) { x.set(p, o); o += p.length; }
  const r = analyzeKey([x], FS);
  assert.equal(r.key.name, "G major");
  assert.equal(r.key.camelot, "9B");
  const names = r.chords.map((s) => s.chord);
  for (const ch of ["G", "C", "D"]) assert.ok(names.includes(ch), `${ch} in ${names}`);
  assert.equal(camelot(9, "minor"), "8A");
});
test("key: an A natural minor scale melody leans to A minor", () => {
  const scale = [57, 59, 60, 62, 64, 65, 67, 69, 57, 64, 57, 60, 64, 69, 57];
  const x = new Float32Array(scale.length * FS * 0.5);
  scale.forEach((m, i) => x.set(tone([hz(m), hz(m - 12)], 0.5), i * FS * 0.5));
  const { key } = analyzeKey([x], FS);
  assert.ok(["A minor", "C major"].includes(key.name), key.name);
  assert.equal(key.ranked.slice(0, 2).some((k) => k.name === "A minor"), true);
});

/* ---------------------------------------------------------------- recap */
const day = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const tr = (id, artist, extra = {}) => ({ id, kind: "local", title: id, artist, ...extra });
test("recap: periods", () => {
  const p = parsePeriod("2026-11");
  assert.equal(p.kind, "month");
  assert.equal(p.from, new Date(2026, 10, 1).getTime());
  assert.equal(p.to, new Date(2026, 11, 1).getTime());
  assert.equal(parsePeriod("2025").to, new Date(2026, 0, 1).getTime());
  assert.equal(parsePeriod("all").to, Infinity);
  assert.equal(previousPeriod(parsePeriod("2026-01")).label, parsePeriod("2025-12").label);
  assert.equal(inPeriod([{ at: day(2026, 11, 3) }, { at: day(2026, 12, 1) }], p).length, 1);
});
test("recap: streaks", () => {
  const times = [day(2026, 3, 1), day(2026, 3, 2), day(2026, 3, 2, 20), day(2026, 3, 3), day(2026, 3, 10), day(2026, 3, 11)];
  const s = streaks(times, day(2026, 3, 12));
  assert.equal(s.longest, 3);
  assert.equal(s.current, 2); // the 10th and 11th, still going yesterday
  assert.equal(s.days, 5);
  assert.equal(streaks(times, day(2026, 3, 20)).current, 0);
});
test("recap: tops, genres, new artists, clock and personality", () => {
  const plays = [
    { at: day(2026, 11, 1, 23), sec: 600, t: tr("a1", "Alpha", { genre: "Jazz; Soul" }) },
    { at: day(2026, 11, 2, 23), sec: 300, t: tr("a2", "Alpha", { genre: "Jazz" }) },
    { at: day(2026, 11, 2, 1), sec: 200, t: tr("b1", "Beta", { genre: "Rock" }) },
    { at: day(2026, 11, 3, 2), sec: 100, t: tr("b1", "Beta", { genre: "Rock" }), cont: true },
    { at: day(2026, 11, 3, 23), sec: 400, t: { id: "r1", kind: "radio", title: "Radio One" } },
  ];
  const before = [{ at: day(2026, 10, 1), sec: 60, t: tr("x", "Beta") }];
  const r = recap(plays, { before, today: day(2026, 11, 4) });
  assert.equal(r.totalSec, 1600);
  assert.equal(r.plays, 4);
  assert.equal(r.artists[0].label, "Alpha");
  assert.equal(r.artists[0].sec, 900);
  assert.equal(r.tracks[0].key, "a1");
  assert.equal(r.genres[0].label, "Jazz");
  assert.equal(r.genres.length, 3);
  assert.equal(r.newArtists, 1); // Beta was heard before
  assert.equal(r.stations[0].label, "Radio One");
  assert.equal(r.peakHour, 23);
  assert.equal(r.streak, 3);
  assert.equal(r.personality.id, "owl");
  assert.equal(personality(recap([])).id, "new");
  const w = clockWedges(r.hours, 100, 100, 20, 80);
  assert.equal(w.length, 24);
  assert.ok(w[23].d.startsWith("M"));
});
test("recap helpers: genres split, palettes deterministic, decades, album shuffle", () => {
  assert.deepEqual(splitGenres("Rock, Pop / Indie; (17) & Jazz"), ["Rock", "Pop", "Indie", "Jazz"]);
  assert.deepEqual(paletteFor(42), paletteFor(42));
  assert.notDeepEqual(paletteFor(1), paletteFor(2));
  const r = seededRandom(hashSeed("x")); const v = r(); assert.ok(v >= 0 && v < 1);
  assert.equal(decadeOf("1987-05-01"), 1980);
  assert.equal(decadeOf(""), null);
  const tracks = [{ genre: "rock", year: "1991" }, { genre: "Rock, pop", year: "1999" }, { genre: "", year: "2004" }];
  assert.deepEqual([...genreGroups(tracks).keys()].sort(), ["Pop", "Rock"]);
  assert.equal(genreGroups(tracks).get("Rock").length, 2);
  assert.deepEqual([...decadeGroups(tracks).keys()].sort(), [1990, 2000]);
  const albums = [{ tracks: [1, 2, 3] }, { tracks: [4, 5] }, { tracks: [6] }];
  const order = albumShuffle(albums, seededRandom(7));
  assert.equal(order.length, 6);
  const i1 = order.indexOf(1); assert.deepEqual(order.slice(i1, i1 + 3), [1, 2, 3]);
  const i4 = order.indexOf(4); assert.deepEqual(order.slice(i4, i4 + 2), [4, 5]);
});
