// Unit tests for FreeVideo round 4: the live-channel scheduler, TV-episode
// file-name parsing, sidecars and playlists, Top 10 / heatmaps / goals,
// caption presets and sync by ear, marks files and the maturity limit.
// Run: node tests/v4.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import * as C from "../channels.js";
import * as O from "../ownmedia.js";
import { makeState, heatCurve, heatBin, weekProgress, PREF_DEFAULTS } from "../state.js";
import * as A from "../a11y.js";
import { buildMarksFile, parseMarksFile } from "../marks.js";
import { ratingLevel, ratingAllowed } from "../recs.js";
import { avatarSVG, AVATARS } from "../avatars.js";

const fakeStore = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d), set: (k, v) => m.set(k, JSON.stringify(v)), remove: (k) => m.delete(k) }; };

/* ------------------------------------------------------------ channels */

const toy = C.normChannel({ id: "toy", name: "Toy", items: [["a", 600, "A"], ["b", 1200, "B"], ["c", 300, "C"], ["d", 900, "D", "ep1"]] });

test("channel data: every channel has items with sane durations", () => {
  assert.ok(C.CHANNELS.length >= 8);
  const ids = new Set();
  for (const ch of C.CHANNELS) {
    assert.ok(!ids.has(ch.id)); ids.add(ch.id);
    assert.ok(ch.items.length >= 8, ch.id + " has enough items");
    assert.ok(ch.length > 3600, ch.id + " runs over an hour per cycle");
    for (const it of ch.items) { assert.ok(it.id && it.title); assert.ok(it.dur >= 60 && it.dur < 4 * 3600, it.id); }
  }
  assert.ok(C.channelsFor({ kids: true }).every((c) => c.kids));
  assert.ok(C.channelsFor({ kids: true }).length >= 2);
});

test("seeded helpers are deterministic", () => {
  assert.equal(C.hashStr("abc"), C.hashStr("abc"));
  assert.notEqual(C.hashStr("abc"), C.hashStr("abd"));
  assert.deepEqual(C.permutation(10, 42), C.permutation(10, 42));
  assert.deepEqual([...C.permutation(10, 7)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const r = C.rng(1); const x = r(); assert.ok(x >= 0 && x < 1);
});

test("programAt: same answer for everyone, contains now", () => {
  const now = Date.UTC(2026, 11, 3, 20, 15, 7);
  const p = C.programAt(toy, now), q = C.programAt(toy, now);
  assert.deepEqual(p, q);
  assert.ok(p.start <= now && now < p.stop);
  assert.equal(p.stop - p.start, p.item.dur * 1000);
  assert.ok(Math.abs(p.offset - (now - p.start) / 1000) < 1e-6);
});

test("schedule is contiguous and each cycle plays every item once", () => {
  const from = Date.UTC(2026, 5, 1);
  const progs = C.programsBetween(toy, from, from + 6 * 3600 * 1000, 500);
  for (let i = 1; i < progs.length; i++) assert.equal(progs[i].start, progs[i - 1].stop, "no gaps or overlaps");
  // group by cycle: complete cycles contain each item exactly once
  const byCycle = new Map();
  for (const p of progs) { if (!byCycle.has(p.cycle)) byCycle.set(p.cycle, []); byCycle.get(p.cycle).push(p.item.id); }
  const cycles = [...byCycle.values()].slice(1, -1);
  assert.ok(cycles.length >= 2);
  for (const c of cycles) assert.deepEqual([...c].sort(), ["a", "b", "c", "d"]);
  // no item repeats back to back across cycle boundaries
  for (let i = 1; i < progs.length; i++) assert.notEqual(progs[i].item.id, progs[i - 1].item.id);
  // programAt at any instant agrees with the walked list
  for (const p of progs.slice(0, 30)) { const a = C.programAt(toy, p.start + 1); assert.equal(a.start, p.start); assert.equal(a.item.id, p.item.id); }
});

test("real channels: contiguous over a day, start differs between channels", () => {
  const from = Date.UTC(2026, 11, 3, 0, 0);
  for (const ch of C.CHANNELS) {
    const ps = C.programsBetween(ch, from, from + 86400000, 2000);
    assert.ok(ps[0].start <= from && ps[ps.length - 1].stop >= from + 86400000);
    for (let i = 1; i < ps.length; i++) assert.equal(ps[i].start, ps[i - 1].stop);
  }
  const starts = C.CHANNELS.map((ch) => C.programAt(ch, from).start);
  assert.ok(new Set(starts).size > C.CHANNELS.length / 2);
});

test("upNext, neighbours and channel numbers", () => {
  const now = Date.UTC(2026, 11, 3, 12);
  const nx = C.upNext(toy, now, 3);
  assert.equal(nx.length, 3);
  assert.equal(nx[0].start, C.programAt(toy, now).stop);
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.equal(C.neighborChannel(list, "c", 1).id, "a");
  assert.equal(C.neighborChannel(list, "a", -1).id, "c");
  assert.equal(C.channelNumber(list, "b"), 102);
  assert.equal(toy.items[3].ep, "ep1");
});

/* ------------------------------------------------------------ episodes */

test("parseEpisode: common naming schemes", () => {
  const t = (n, f = "") => O.parseEpisode(n, f);
  assert.deepEqual(t("The.Expanse.S02E05.Home.1080p.WEB-DL.x264.mkv"), { show: "The Expanse", season: 2, episode: 5, episodeEnd: null, title: "Home" });
  assert.deepEqual(t("show_name_s1e2.mp4"), { show: "show name", season: 1, episode: 2, episodeEnd: null, title: "" });
  const dbl = t("Lost S01E01E02 Pilot.mkv");
  assert.equal(dbl.episode, 1); assert.equal(dbl.episodeEnd, 2); assert.equal(dbl.title, "Pilot");
  assert.equal(t("Lost - S01E01-02.mkv").episodeEnd, 2);
  const x = t("Doctor Who 3x07 - 42.avi");
  assert.equal(x.show, "Doctor Who"); assert.equal(x.season, 3); assert.equal(x.episode, 7); assert.equal(x.title, "42");
  assert.equal(t("Fargo (2014) S01E03.mp4").show, "Fargo (2014)");
  assert.equal(t("Fargo.2014.S01E03.mp4").show, "Fargo (2014)");
  const f = t("02 - The Second One.mp4", "TV/Cosmos/Season 1");
  assert.equal(f.show, "Cosmos"); assert.equal(f.season, 1); assert.equal(f.episode, 2); assert.equal(f.title, "The Second One");
  assert.equal(t("E05.mkv", "Archer/Season 02").show, "Archer");
  assert.equal(t("S01E04.mkv", "Shows/Bluey").show, "Bluey");
  assert.equal(t("Season 2 Episode 3.mp4", "Bluey").episode, 3);
  assert.equal(t("Big Buck Bunny.mp4"), null);
  assert.equal(t("2001 A Space Odyssey 1968.mp4"), null);
  assert.equal(t("holiday-video.mp4", "Videos/2019"), null);
});

test("groupShows, epLabel and nextUpEpisode", () => {
  const recs = [
    { id: "1", name: "Bluey S01E02.mp4", folder: "TV", added: 1 },
    { id: "2", name: "Bluey S01E01.mp4", folder: "TV", added: 2 },
    { id: "3", name: "bluey.s02e01.mp4", folder: "TV", added: 3 },
    { id: "4", name: "Cosmos 1x01.mp4", folder: "", added: 4 },
    { id: "5", name: "Random film.mp4", folder: "", added: 5 },
  ];
  const shows = O.groupShows(recs);
  assert.equal(shows.length, 2);
  const b = shows.find((s) => s.key === "bluey");
  assert.equal(b.count, 3);
  assert.deepEqual(b.seasons.map((s) => s.season), [1, 2]);
  assert.deepEqual(b.episodes.map((e) => e.rec.id), ["2", "1", "3"]);
  assert.equal(O.epLabel({ season: 1, episode: 2 }), "S01E02");
  assert.equal(O.epLabel({ season: 1, episode: 1, episodeEnd: 2 }), "S01E01–E02");
  const st = (m) => (e) => m[e.rec.id] || {};
  assert.equal(O.nextUpEpisode(b.episodes, st({})).ep.rec.id, "2");
  assert.equal(O.nextUpEpisode(b.episodes, st({ 2: { watched: true, at: 10 } })).ep.rec.id, "1");
  const r = O.nextUpEpisode(b.episodes, st({ 2: { watched: true, at: 10 }, 1: { progress: 0.4, at: 20 } }));
  assert.equal(r.ep.rec.id, "1"); assert.equal(r.resume, true);
  assert.equal(O.nextUpEpisode(b.episodes, st({ 2: { watched: true, at: 1 }, 1: { watched: true, at: 2 }, 3: { watched: true, at: 3 } })), null);
});

test("sidecar posters and .nfo", () => {
  const names = ["Film.mkv", "Film-poster.jpg", "folder.jpg", "season02-poster.png", "Film.nfo", "tvshow.nfo"];
  assert.equal(O.posterFor("Film.mkv", names), "Film-poster.jpg");
  assert.equal(O.posterFor("Other.mkv", names), "folder.jpg");
  assert.equal(O.posterFor("Other.mkv", names, { season: 2 }), "season02-poster.png");
  assert.equal(O.posterFor("Other.mkv", ["x.txt"]), null);
  assert.equal(O.nfoFor("Film.mkv", names), "Film.nfo");
  assert.equal(O.nfoFor("Other.mkv", names), "tvshow.nfo");
  const n = O.parseNFO(`<?xml version="1.0"?><movie><title>Night &amp; Day</title><plot><![CDATA[A <b>plot</b>.]]></plot><year>1946</year><mpaa>Rated PG</mpaa><genre>Drama</genre><genre>Music</genre></movie>`);
  assert.equal(n.title, "Night & Day"); assert.equal(n.plot, "A <b>plot</b>."); assert.equal(n.year, "1946"); assert.equal(n.rating, "PG"); assert.deepEqual(n.genres, ["Drama", "Music"]);
  assert.equal(O.parseNFO("just a url http://imdb"), null);
});

test("playlists: XSPF, M3U, matching and export", () => {
  const x = O.parseXSPF(`<playlist version="1" xmlns="http://xspf.org/ns/0/"><trackList>
    <track><location>file:///C:/Videos/My%20Film.mp4</location><title>My Film</title><duration>5400000</duration></track>
    <track><location>file:///home/me/clip.webm</location></track></trackList></playlist>`);
  assert.equal(x.length, 2);
  assert.equal(x[0].location, "C:/Videos/My Film.mp4"); assert.equal(x[0].duration, 5400); assert.equal(x[1].title, "");
  const m = O.parseLocalM3U("#EXTM3U\r\n#EXTINF:120,Clip one\r\nD:\\Clips\\one.mp4\r\n\r\ntwo.mkv\r\n");
  assert.deepEqual(m, [{ title: "Clip one", location: "D:\\Clips\\one.mp4", duration: 120 }, { title: "", location: "two.mkv", duration: 0 }]);
  assert.equal(O.parsePlaylistFile("a.xspf", "<playlist xmlns='http://xspf.org/ns/0/'><trackList><track><location>a.mp4</location></track></trackList></playlist>").length, 1);
  const recs = [{ id: "r1", name: "My Film.mp4" }, { id: "r2", name: "one.mp4" }];
  const res = O.matchPlaylist([...x, ...m], recs);
  assert.deepEqual(res.matched.map((y) => y.rec.id), ["r1", "r2"]);
  assert.equal(res.missing.length, 2);
  const out = O.toXSPF("T & U", [{ location: "a<b>.mp4", title: "A", duration: 61 }]);
  assert.ok(out.includes("<title>T &amp; U</title>") && out.includes("a&lt;b&gt;.mp4") && out.includes("<duration>61000</duration>"));
  assert.equal(O.parseXSPF(out)[0].location, "a<b>.mp4");
});

/* ---------------------------------------------- top 10, heatmaps, goals */

test("plays: decayed Top 10", () => {
  let t = Date.UTC(2026, 0, 1);
  const S = makeState(fakeStore(), () => t);
  S.plays.add("archive:a", 300, { title: "A", source: "archive", id: "a", href: "#/watch/archive/a" });
  S.plays.add("archive:a", 300, {});
  S.plays.add("archive:b", 200, { title: "B" });
  S.plays.add("archive:c", 50, { title: "C" }); // under minSec
  S.plays.add("archive:x", 9999, { title: "jump" }); // ignored
  let top = S.plays.top(10);
  assert.deepEqual(top.map((e) => e.key), ["archive:a", "archive:b"]);
  assert.equal(top[0].sec, 600); assert.equal(top[0].title, "A");
  // a month later, a fresh 250 s beats an old 600 s
  t += 30 * 86400000;
  S.plays.add("archive:b", 250, {});
  top = S.plays.top(10);
  assert.equal(top[0].key, "archive:b");
  S.plays.started("archive:b");
  assert.equal(S.plays.all()["archive:b"].n, 1);
  S.plays.clear(); assert.equal(S.plays.top().length, 0);
});

test("heatmap bins and curve", () => {
  assert.equal(heatBin(0, 100), 0); assert.equal(heatBin(99.9, 100), 99); assert.equal(heatBin(150, 100), 99); assert.equal(heatBin(5, 0), -1);
  assert.equal(heatCurve(new Array(100).fill(1)), null); // watched once: nothing "most replayed"
  const b = new Array(100).fill(1); b[40] = 6; b[41] = 5;
  const c = heatCurve(b);
  assert.equal(c.length, 100); assert.ok(c[40] === 1 || c[41] === 1); assert.ok(c[0] < 0.2);
  const S = makeState(fakeStore());
  S.heat.merge("k", b); S.heat.merge("k", b);
  assert.equal(S.heat.get("k").b[40], 12);
  S.heat.merge("k", new Array(100).fill(0)); // no-op
  assert.equal(S.heat.get("k").b[40], 12);
});

test("weekly goal progress", () => {
  const now = new Date(2026, 11, 3, 15).getTime(); // Thursday
  const days = { "2026-11-30": 1800, "2026-12-02": 1200, "2026-12-03": 600, "2026-11-29": 9999 };
  const p = weekProgress(days, 100, now);
  assert.equal(p.sec, 3600); assert.equal(p.goalSec, 6000); assert.equal(p.days.length, 7);
  assert.equal(p.days[0].day, "2026-11-30"); assert.ok(p.days[4].future);
  assert.ok(Math.abs(p.pct - 0.6) < 1e-9); assert.equal(p.done, false);
  assert.equal(weekProgress(days, 0, now).pct, 0);
  const S = makeState(fakeStore(), () => now);
  S.goal.set({ weeklyMin: "90" }); assert.equal(S.goal.get().weeklyMin, 90);
  S.stats.addWatch("archive", 300);
  assert.equal(S.goal.progress().sec, 300);
  assert.ok("ambient" in PREF_DEFAULTS && "smartDownloads" in PREF_DEFAULTS);
});

/* ------------------------------------------------------------- captions */

test("caption presets and sync by ear", () => {
  const prefs = { subSize: "l", subColor: "yellow", subBg: "none", subFont: "readable", subEdge: "outline" };
  assert.equal(A.captionPresetOf(prefs), "visibility");
  assert.equal(A.captionPresetOf({}), "classic");
  assert.equal(A.captionPresetOf({ subSize: "xl" }), "");
  for (const c of A.CAPTION_PRESETS) { assert.ok(c.set.subFont in A.SUB_FONTS); assert.ok(c.set.subEdge in A.SUB_EDGES); }
  const cues = [{ start: 1, end: 2, text: "<i>One</i>" }, { start: 5, end: 6, text: "Two\nlines" }, { start: 9, end: 10, text: "" }, { start: 12, end: 13, text: "Four" }];
  assert.deepEqual(A.nextCueChoices(cues, 4.5, 2), [{ start: 5, text: "Two lines" }, { start: 12, text: "Four" }]);
  assert.equal(A.tapSyncDelay(5, 7.34), 2.3);
  assert.equal(A.tapSyncDelay(50, 1), -49);
  assert.equal(A.tapSyncDelay(0, 5000), 600);
});

/* ---------------------------------------------------------- marks files */

test("marks files round-trip and validation", () => {
  const f = buildMarksFile({ title: "Ep", key: "archive:x#1", seriesKey: "archive:x", intro: { start: 3, end: 62.25 }, markers: [{ start: 10.04, title: "Fight" }, { start: NaN }], subDelay: -1.26 }, 0);
  assert.equal(f.kind, "marks"); assert.equal(f.markers.length, 1); assert.equal(f.subDelay, -1.3);
  const p = parseMarksFile(JSON.stringify(f));
  assert.deepEqual(p.intro, { start: 3, end: 62.25 }); assert.equal(p.markers[0].start, 10); assert.equal(p.subDelay, -1.3);
  assert.throws(() => parseMarksFile("{}"));
  assert.throws(() => parseMarksFile("not json"));
  assert.equal(parseMarksFile({ app: "FreeVideo", kind: "marks", intro: { start: 50, end: 10 } }).intro, null);
});

/* -------------------------------------------------- maturity & avatars */

test("maturity ratings", () => {
  assert.equal(ratingLevel("G"), 0); assert.equal(ratingLevel("TV-PG"), 1); assert.equal(ratingLevel("PG-13"), 2); assert.equal(ratingLevel("Rated R"), 3); assert.equal(ratingLevel("NC-17"), 4);
  assert.equal(ratingLevel("NR"), -1); assert.equal(ratingLevel(""), -1);
  assert.ok(ratingAllowed("PG", "PG-13")); assert.ok(!ratingAllowed("R", "PG-13")); assert.ok(ratingAllowed("", "G")); assert.ok(ratingAllowed("TV-MA", ""));
  assert.ok(!ratingAllowed("TV-14", "PG")); assert.ok(ratingAllowed("TV-Y7", "G"));
});

test("avatars render as SVG strings", () => {
  for (const a of AVATARS) { const s = avatarSVG({ name: "Ann", color: "#123456", avatar: a }); assert.ok(s.startsWith("<svg") && s.includes("#123456")); }
  assert.ok(avatarSVG({ name: "<b>" }).includes("&lt;"));
});
