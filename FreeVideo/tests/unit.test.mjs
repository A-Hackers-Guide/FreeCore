// Unit tests for FreeVideo's pure modules. Run: node --test tests/
// (Node 22+; the app's .js modules are ES modules, detected automatically.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { srtToVtt, parseVtt, assToVtt, toVtt, parseTimestamp, formatTimestamp, cueSegments, subInfoFromName, detectFormat, parseSubtitles } from "../subs.js";
import { makeState, chooseQuality, isFinished, fallbackQuality } from "../state.js";
import { parseItem, parseSearch, parseRuntime, buildSearchURL, escapeQuery, licenseName, stripVideoName } from "../sources/archive.js";
import * as nasa from "../sources/nasa.js";
import { Jellyfin, authHeader, normalizeServer, mixedContentProblem, toTicks, fromTicks, qs } from "../sources/jellyfin.js";
import { htmlToText } from "../sources/net.js";

/* ------------------------------------------------------------ subtitles */

test("timestamps: comma/dot millis, short fractions, no hours", () => {
  assert.equal(parseTimestamp("00:01:02,500"), 62.5);
  assert.equal(parseTimestamp("01:00:00.001"), 3600.001);
  assert.equal(parseTimestamp("02:03.250"), 123.25);
  assert.equal(parseTimestamp("00:01:01,95"), 61.95);   // Archive ASR style
  assert.equal(parseTimestamp("0:00:05,5"), 5.5);
  assert.ok(Number.isNaN(parseTimestamp("nope")));
  assert.equal(formatTimestamp(3723.004), "01:02:03.004");
  assert.equal(formatTimestamp(0), "00:00:00.000");
});

test("SRT -> VTT: BOM, CRLF, comma millis, multi-line cues, tags", () => {
  const srt = "﻿1\r\n00:00:01,000 --> 00:00:04,250\r\nHello <i>there</i>\r\nsecond line\r\n\r\n2\r\n00:00:05,5 --> 00:00:07,000 X1:10 X2:20\r\n{\\an8}Top text\r\n\r\n\r\n3\r\n00:01:00,000 --> 00:01:02,000\r\nA --> B\r\n";
  const vtt = srtToVtt(srt);
  assert.ok(vtt.startsWith("WEBVTT\n\n"));
  assert.ok(!vtt.includes("\r"));
  assert.ok(!vtt.includes("﻿"));
  assert.match(vtt, /00:00:01\.000 --> 00:00:04\.250\nHello <i>there<\/i>\nsecond line\n/);
  // Round 8: {\an8} keeps its top position as a WebVTT line setting.
  assert.match(vtt, /00:00:05\.500 --> 00:00:07\.000 line:5%\nTop text\n/);
  assert.match(vtt, /A → B/);
  const cues = parseVtt(vtt);
  assert.equal(cues.length, 3);
  assert.deepEqual(cues[0], { start: 1, end: 4.25, text: "Hello <i>there</i>\nsecond line" });
  assert.equal(cues[1].start, 5.5);
});

test("SRT without index numbers and with CR-only line endings", () => {
  const vtt = srtToVtt("00:00:01,000 --> 00:00:02,000\rOne\r\r00:00:03,000 --> 00:00:04,000\rTwo");
  const cues = parseVtt(vtt);
  assert.deepEqual(cues.map((c) => c.text), ["One", "Two"]);
});

test("VTT parsing skips header/NOTE/STYLE and handles cue ids and mm:ss", () => {
  const cues = parseVtt("WEBVTT - title\n\nNOTE a comment\n\nSTYLE\n::cue { color: red }\n\nintro\n00:05.000 --> 00:07.000 line:90%\nHi\n\n00:00:01.000 --> 00:00:02.000\nFirst");
  assert.equal(cues.length, 2);
  assert.deepEqual(cues[0], { start: 1, end: 2, text: "First" });
  assert.equal(cues[1].start, 5);
});

test("ASS basic conversion", () => {
  const ass = "[Script Info]\nTitle: x\n\n[V4+ Styles]\nFormat: Name, Fontname\nStyle: Default,Arial\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:02.50,0:00:04.00,Default,,0,0,0,,{\\i1}Hello{\\i0}, world\\NNext line\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,First";
  assert.equal(detectFormat(ass), "ass");
  const cues = parseVtt(assToVtt(ass));
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, "First");
  assert.equal(cues[1].start, 2.5);
  assert.equal(cues[1].text, "<i>Hello, world\nNext line</i>");
});

test("toVtt detects formats by name and content", () => {
  assert.equal(detectFormat("WEBVTT\n\n"), "vtt");
  assert.equal(detectFormat("1\n00:00:01,000 --> 00:00:02,000\nx"), "srt");
  assert.equal(detectFormat("anything", "a.SRT"), "srt");
  assert.equal(parseSubtitles("1\n00:00:01,000 --> 00:00:02,000\nx", "a.srt").length, 1);
  assert.ok(toVtt("﻿WEBVTT\r\n\r\n00:01.000 --> 00:02.000\r\nx").startsWith("WEBVTT\n"));
});

test("cue text sanitising keeps i/b/u only, decodes entities", () => {
  const segs = cueSegments('<script>alert(1)</script><i>it</i> <c.yellow>c</c> &amp; <00:00:01.000>t <b>b</b>');
  const text = segs.map((s) => s.text).join("");
  assert.equal(text, "alert(1)it c & t b");
  assert.ok(segs.find((s) => s.text === "it").i);
  assert.ok(segs.find((s) => s.text === "b").b);
});

test("subtitle language from file names", () => {
  assert.deepEqual(subInfoFromName("Movie.en.srt", "Movie"), { lang: "en", label: "English", auto: false });
  assert.equal(subInfoFromName("Movie.spa.forced.srt", "Movie").label, "Spanish (forced)");
  assert.equal(subInfoFromName("film.asr.srt", "film").label, "Subtitles (auto-generated)");
  assert.equal(subInfoFromName("Movie.srt", "Movie").lang, "");
});

/* --------------------------------------------------------------- state */

function fakeStore() {
  const m = new Map();
  return { get: (k, d) => (m.has(k) ? structuredClone(m.get(k)) : d), set: (k, v) => m.set(k, structuredClone(v)), _m: m };
}

test("resume: save, skip tiny, finish near the end, list order, cap", () => {
  let t = 1000;
  const S = makeState(fakeStore(), () => t);
  assert.equal(S.resume.save("a", 3, 600), "skipped");
  assert.equal(S.resume.get("a"), null);
  assert.equal(S.resume.save("a", 120, 600, { title: "A" }), "saved");
  assert.equal(S.resume.get("a").pos, 120);
  assert.equal(S.resume.get("a").title, "A");
  t = 2000;
  S.resume.save("b", 50, 100);
  assert.deepEqual(S.resume.list().map((e) => e.key), ["b", "a"]);
  assert.ok(Math.abs(S.resume.progress("a") - 0.2) < 1e-9);
  // within the end margin -> finished, removed, marked watched
  assert.equal(S.resume.save("a", 590, 600), "finished");
  assert.equal(S.resume.get("a"), null);
  assert.ok(S.resume.watched("a"));
  // starting over below the minimum removes the old entry
  S.resume.save("b", 2, 100);
  assert.equal(S.resume.get("b"), null);
  // unknown duration still saves
  assert.equal(S.resume.save("c", 30, NaN), "saved");
  assert.equal(S.resume.get("c").dur, 0);
  for (let i = 0; i < 320; i++) { t++; S.resume.save("k" + i, 100, 1000); }
  assert.equal(Object.keys(S.resume.all()).length, 300);
  assert.equal(S.resume.get("k0"), null);
  assert.ok(S.resume.get("k319"));
  S.resume.clear();
  assert.equal(S.resume.list().length, 0);
});

test("isFinished margins", () => {
  assert.ok(isFinished(95 * 60 - 30, 95 * 60));
  assert.ok(!isFinished(80 * 60, 95 * 60));
  assert.ok(isFinished(58, 60));
  assert.ok(!isFinished(10, 0));
});

test("history dedupes and watch later toggles", () => {
  let t = 0;
  const S = makeState(fakeStore(), () => ++t);
  S.history.add({ key: "x", title: "X" });
  S.history.add({ key: "y", title: "Y" });
  S.history.add({ key: "x", title: "X again" });
  assert.deepEqual(S.history.list().map((e) => e.title), ["X again", "Y"]);
  S.history.remove("y");
  assert.equal(S.history.list().length, 1);
  assert.equal(S.later.toggle({ source: "archive", id: "abc", title: "T" }), true);
  assert.ok(S.later.has("archive", "abc"));
  assert.equal(S.later.toggle({ source: "archive", id: "abc" }), false);
  assert.equal(S.later.list().length, 0);
  assert.equal(S.prefs.get("autoplayNext"), true);
  S.prefs.set("speed", 1.5);
  assert.equal(S.prefs.get("speed"), 1.5);
});

test("chooseQuality respects preference and data saver", () => {
  const qs = [
    { height: 720, size: 900, rank: 2 },   // uploader original
    { height: 480, size: 500, rank: 0 },   // h.264 derivative
    { height: 240, size: 200, rank: 1 },   // 512kb
  ];
  assert.equal(chooseQuality(qs, { quality: "auto" }), 0);
  assert.equal(chooseQuality([{ height: 2160, rank: 0 }, { height: 1080, rank: 0 }], {}), 1);
  assert.equal(chooseQuality([{ height: 720, rank: 3 }, { height: 360, rank: 0 }], {}), 1);
  assert.equal(fallbackQuality(qs, new Set([0]), 4), 1);
  assert.equal(fallbackQuality(qs, new Set([0, 1]), 3), 2);
  assert.equal(fallbackQuality(qs, new Set([0, 1, 2]), 4), -1);
  assert.equal(fallbackQuality(qs, new Set([0]), 2), -1);
  assert.equal(chooseQuality(qs, { quality: "high" }), 0);
  assert.equal(chooseQuality(qs, { quality: "low" }), 2);
  assert.equal(chooseQuality(qs, { quality: "auto", dataSaver: true }), 2);
  assert.equal(chooseQuality([], {}), -1);
});

/* ------------------------------------------------------------- Archive */

test("archive search URL scopes collections, playable formats and sort", () => {
  const u = new URL(buildSearchURL({ q: "chaplin (1915)", collection: "silent_films", sort: "year asc", rows: 10, page: 2 }));
  const q = u.searchParams.get("q");
  assert.match(q, /\(chaplin \\\(1915\\\)\)/);
  assert.match(q, /collection:\(silent_films\)/);
  assert.match(q, /mediatype:\(movies\)/);
  assert.match(q, /format:\(MPEG4 OR h\.264/);
  assert.equal(u.searchParams.get("rows"), "10");
  assert.equal(u.searchParams.get("page"), "2");
  assert.deepEqual(u.searchParams.getAll("sort[]"), ["year asc"]);
  assert.ok(u.searchParams.getAll("fl[]").includes("identifier"));
  assert.equal(escapeQuery('a:b "c"'), 'a\\:b \\"c\\"');
  const all = new URL(buildSearchURL({ q: "x" })).searchParams.get("q");
  assert.match(all, /collection:\(feature_films OR classic_tv/);
});

test("archive runtime parsing", () => {
  assert.equal(parseRuntime("1:31:44"), 5504);
  assert.equal(parseRuntime("20:33"), 1233);
  assert.equal(parseRuntime("85 min"), 5100);
  assert.equal(parseRuntime("6 minutes"), 360);
  assert.equal(parseRuntime("1 h 5 min"), 3900);
  assert.equal(parseRuntime("5504.57"), 5505);
  assert.equal(parseRuntime(""), 0);
  assert.equal(parseRuntime(["12:00"]), 720);
});

test("archive search parsing", () => {
  const r = parseSearch({ response: { numFound: 2, docs: [{ identifier: "a", title: "A", date: "1940-01-01T00:00:00Z", creator: ["X", "Y"], runtime: "1:00:00" }, { title: "no id" }] } });
  assert.equal(r.total, 2);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].year, "1940");
  assert.equal(r.items[0].sub, "1940 · X");
  assert.equal(r.items[0].runtime, 3600);
  assert.equal(r.items[0].poster, "https://archive.org/services/img/a");
});

test("archive item: groups derivatives, ranks h.264, attaches subtitles", () => {
  const meta = {
    metadata: { identifier: "his_girl_friday", title: "His Girl Friday", year: "1940", licenseurl: "http://creativecommons.org/licenses/publicdomain/", runtime: "1:31:44", collection: ["feature_films", "moviesandfilms"], description: "A <b>classic</b>." },
    files: [
      { name: "his_girl_friday.mpeg", format: "MPEG2", source: "original", size: "3292094468" },
      { name: "his_girl_friday.mp4", format: "h.264", source: "derivative", original: "his_girl_friday.mpeg", size: "575274912", height: "480", width: "640", length: "5504.57" },
      { name: "his_girl_friday_512kb.mp4", format: "512Kb MPEG4", source: "derivative", original: "his_girl_friday.mpeg", size: "401207987", height: "240", length: "5504.52" },
      { name: "his_girl_friday.ogv", format: "Ogg Video", source: "derivative", original: "his_girl_friday.mpeg" },
      { name: "his_girl_friday.asr.srt", format: "SubRip", source: "original" },
      { name: "__ia_thumb.jpg", format: "Item Tile" },
    ],
  };
  const { item, episodes } = parseItem(meta);
  assert.equal(item.title, "His Girl Friday");
  assert.equal(item.license, "Public domain");
  assert.equal(item.type, "movie");
  assert.equal(episodes.length, 1);
  const ep = episodes[0];
  assert.equal(ep.qualities.length, 2);
  assert.equal(ep.qualities[0].url, "https://archive.org/download/his_girl_friday/his_girl_friday.mp4");
  assert.equal(ep.qualities[0].label, "480p · h.264");
  assert.equal(ep.qualities[1].label, "240p · low bitrate");
  assert.equal(chooseQuality(ep.qualities, {}), 0);
  assert.equal(chooseQuality(ep.qualities, { dataSaver: true }), 1);
  assert.equal(ep.duration, 5505);
  assert.equal(ep.subs.length, 1);
  assert.equal(ep.subs[0].url, "https://archive.org/cors/his_girl_friday/his_girl_friday.asr.srt");
  assert.equal(ep.subs[0].label, "English (auto-generated)");
});

test("archive item: multi-file series becomes sorted episodes with encoded URLs", () => {
  const meta = {
    metadata: { identifier: "get-smart", title: "Get Smart" },
    files: [
      { name: "Get Smart S01E10 (Our Man in Leotards).mp4", format: "MPEG4", source: "original", original: "Get Smart.torrent", height: "432", size: "1" },
      { name: "Get Smart S01E10 (Our Man in Leotards).ia.mp4", format: "h.264 IA", source: "derivative", original: "Get Smart S01E10 (Our Man in Leotards).mp4", height: "432", size: "2" },
      { name: "Get Smart S01E02 (Diplomat's Daughter).mp4", format: "MPEG4", source: "original", height: "432" },
      { name: "Get Smart S01E02 (Diplomat's Daughter).ia.mp4", format: "h.264 IA", source: "derivative", original: "Get Smart S01E02 (Diplomat's Daughter).mp4", height: "432" },
      { name: "Get Smart S01E02 (Diplomat's Daughter).en.srt", format: "SubRip" },
    ],
  };
  const { item, episodes } = parseItem(meta);
  assert.equal(item.type, "series");
  assert.deepEqual(episodes.map((e) => e.title), ["Get Smart S01E02 (Diplomat's Daughter)", "Get Smart S01E10 (Our Man in Leotards)"]);
  assert.equal(episodes[0].qualities.length, 2);
  assert.equal(episodes[0].qualities[0].rank, 0); // h.264 IA preferred over the uploader's MP4
  assert.equal(episodes[0].qualities[0].url, "https://archive.org/download/get-smart/Get%20Smart%20S01E02%20(Diplomat's%20Daughter).ia.mp4");
  assert.equal(episodes[0].subs.length, 1);
  assert.equal(episodes[0].subs[0].lang, "en");
  assert.equal(episodes[1].subs.length, 0);
});

test("archive item: removed (dark) item throws notfound", () => {
  assert.throws(() => parseItem({ is_dark: true }), (e) => e.code === "notfound");
  assert.equal(stripVideoName("a_512kb.mp4"), "a");
  assert.equal(licenseName("https://creativecommons.org/licenses/by-sa/4.0/"), "CC BY-SA 4.0");
});

/* ---------------------------------------------------------------- NASA */

test("nasa search parsing and asset picking", () => {
  const search = { collection: { metadata: { total_hits: 5 }, links: [{ rel: "next", href: "x" }], items: [
    { href: "https://images-assets.nasa.gov/video/A B/collection.json", data: [{ nasa_id: "A B", title: "Clip", media_type: "video", date_created: "2026-04-12T00:00:00Z", center: "KSC" }],
      links: [{ href: "https://images-assets.nasa.gov/video/A B/A B~medium.jpg", render: "image", rel: "alternate" }, { href: "https://images-assets.nasa.gov/video/A B/A B.srt", rel: "captions" }] },
    { data: [{ nasa_id: "img", media_type: "image" }] },
  ] } };
  const r = nasa.parseSearch(search);
  assert.equal(r.total, 5);
  assert.equal(r.hasNext, true);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].poster, "https://images-assets.nasa.gov/video/A%20B/A%20B~medium.jpg");
  assert.equal(r.items[0].captions, "https://images-assets.nasa.gov/video/A%20B/A%20B.srt");
  assert.equal(r.items[0].sub, "2026 · KSC");
  const asset = { collection: { items: [
    { href: "http://images-assets.nasa.gov/video/A B/A B~orig.mp4" }, { href: "http://images-assets.nasa.gov/video/A B/A B.srt" },
    { href: "http://images-assets.nasa.gov/video/A B/A B~orig.mp4" }, { href: "http://images-assets.nasa.gov/video/A B/A B~large.mp4" },
    { href: "http://images-assets.nasa.gov/video/A B/A B~mobile.mp4" }, { href: "http://images-assets.nasa.gov/video/A B/metadata.json" },
    { href: "http://images-assets.nasa.gov/video/A B/A B~small.jpg" },
  ] } };
  const { qualities, subs } = nasa.pickAssets(asset);
  assert.deepEqual(qualities.map((q) => q.tag), ["orig", "large", "mobile"]);
  assert.ok(qualities.every((q) => q.url.startsWith("https://") && !q.url.includes(" ")));
  assert.equal(chooseQuality(qualities, {}), 1);              // large
  assert.equal(chooseQuality(qualities, { dataSaver: true }), 2); // mobile
  assert.equal(chooseQuality(qualities, { quality: "high" }), 0); // orig
  assert.equal(subs.length, 1);
  assert.equal(subs[0].url, "https://images-assets.nasa.gov/video/A%20B/A%20B.srt");
  assert.equal(nasa.buildSearchURL({ nasaId: "A B" }), "https://images-api.nasa.gov/search?nasa_id=A+B");
  assert.match(nasa.buildSearchURL({ q: "mars", page: 2, pageSize: 10 }), /q=mars&media_type=video&page=2&page_size=10/);
});

/* ------------------------------------------------------------ Jellyfin */

function fakeFetch(routes) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, ...init });
    const u = new URL(url);
    const key = (init.method || "GET") + " " + u.pathname;
    const r = routes[key];
    if (!r) return new Response("", { status: 404 });
    const out = typeof r === "function" ? r(u, init) : r;
    if (out instanceof Response) return out;
    return out == null ? new Response(null, { status: 204 }) : new Response(JSON.stringify(out), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  f.calls = calls;
  return f;
}

test("jellyfin: server normalisation, mixed content, auth header", () => {
  assert.equal(normalizeServer("192.168.1.5:8096/web/#/home"), "http://192.168.1.5:8096");
  assert.equal(normalizeServer("https://media.example.com/jellyfin/"), "https://media.example.com/jellyfin");
  assert.throws(() => normalizeServer(""), (e) => e.code === "input");
  assert.equal(mixedContentProblem("http://192.168.1.5:8096", "https:"), true);
  assert.equal(mixedContentProblem("http://localhost:8096", "https:"), false);
  assert.equal(mixedContentProblem("https://x", "https:"), false);
  assert.equal(mixedContentProblem("http://192.168.1.5:8096", "http:"), false);
  assert.equal(authHeader({ deviceId: "dev1" }), 'MediaBrowser Client="FreeVideo", Device="Browser", DeviceId="dev1", Version="1.0.0"');
  assert.equal(authHeader({ deviceId: "d", token: "t" }), 'MediaBrowser Client="FreeVideo", Device="Browser", DeviceId="d", Version="1.0.0", Token="t"');
  assert.equal(qs({ a: 1, b: undefined, c: "", d: [1, 2] }), "?a=1&d=1%2C2");
  assert.equal(toTicks(12.5), 125000000);
  assert.equal(fromTicks(36000000000), 3600);
});

test("jellyfin: authenticate builds the right request and stores the session", async () => {
  const f = fakeFetch({
    "GET /System/Info/Public": { ServerName: "Home", Version: "10.10.3", Id: "srv" },
    "POST /Users/AuthenticateByName": (u, init) => {
      assert.deepEqual(JSON.parse(init.body), { Username: "leo", Pw: "pw" });
      assert.equal(init.headers["Content-Type"], "application/json");
      assert.match(init.headers.Authorization, /^MediaBrowser Client="FreeVideo", Device="Browser", DeviceId="dev", Version="1\.0\.0"$/);
      return { AccessToken: "tok", User: { Id: "u1", Name: "leo" }, ServerId: "srv" };
    },
  });
  const c = new Jellyfin({ server: "http://h:8096", deviceId: "dev", fetch: f });
  const info = await c.publicInfo();
  assert.deepEqual(info, { name: "Home", version: "10.10.3", id: "srv", product: "Media server" });
  const a = await c.authenticate("leo", "pw");
  assert.deepEqual(a, { token: "tok", userId: "u1", userName: "leo", serverId: "srv" });
  assert.equal(c.connected, true);
  assert.equal(c.build("GET", "/x").headers.Authorization, 'MediaBrowser Client="FreeVideo", Device="Browser", DeviceId="dev", Version="1.0.0", Token="tok"');
});

test("jellyfin: wrong password and unreachable server give clear errors", async () => {
  const c = new Jellyfin({ server: "http://h", deviceId: "d", fetch: fakeFetch({ "POST /Users/AuthenticateByName": () => new Response("", { status: 401 }) }) });
  await assert.rejects(c.authenticate("a", "b"), (e) => e.code === "auth" && /password/i.test(e.message));
  const dead = new Jellyfin({ server: "http://h", deviceId: "d", fetch: async () => { throw new TypeError("Failed to fetch"); } });
  await assert.rejects(dead.publicInfo(), (e) => e.code === "network" && /reach/.test(e.message));
  const slow = new Jellyfin({ server: "http://h", deviceId: "d", timeout: 30, fetch: (u, init) => new Promise((_, rej) => init.signal.addEventListener("abort", () => rej(new DOMException("x", "AbortError")))) });
  await assert.rejects(slow.publicInfo(), (e) => e.code === "timeout");
  const html = new Jellyfin({ server: "http://h", deviceId: "d", fetch: async () => new Response("<html>", { status: 200 }) });
  await assert.rejects(html.publicInfo(), (e) => e.code === "parse");
});

test("jellyfin: libraries, items paging params, legacy fallbacks", async () => {
  const f = fakeFetch({
    // new endpoint missing (old server) -> legacy /Users/{id}/Views
    "GET /Users/u1/Views": { Items: [{ Id: "lib1", Name: "Movies", CollectionType: "movies", ImageTags: { Primary: "t1" } }] },
    "GET /Items": (u) => {
      assert.equal(u.searchParams.get("ParentId"), "lib1");
      assert.equal(u.searchParams.get("userId"), "u1");
      assert.equal(u.searchParams.get("Recursive"), "true");
      assert.equal(u.searchParams.get("IncludeItemTypes"), "Movie,Series,Video,MusicVideo");
      assert.equal(u.searchParams.get("StartIndex"), "48");
      assert.equal(u.searchParams.get("Limit"), "48");
      assert.equal(u.searchParams.get("SortBy"), "SortName");
      assert.match(u.searchParams.get("Fields"), /Overview/);
      return { TotalRecordCount: 100, Items: [
        { Id: "m1", Name: "Movie", Type: "Movie", ProductionYear: 1999, RunTimeTicks: 72000000000, ImageTags: { Primary: "p" }, UserData: { PlaybackPositionTicks: 36000000000, Played: false } },
        { Id: "s1", Name: "Show", Type: "Series", ImageTags: {} },
      ] };
    },
    "GET /Users/u1/Items/Resume": { Items: [{ Id: "e1", Name: "Ep", Type: "Episode", SeriesName: "Show", ParentIndexNumber: 1, IndexNumber: 3, SeriesId: "s1", SeriesPrimaryImageTag: "sp", RunTimeTicks: 600000000, UserData: { PlayedPercentage: 40 } }] },
  });
  const c = new Jellyfin({ server: "http://h", token: "tok", userId: "u1", deviceId: "d", fetch: f });
  const views = await c.views();
  assert.deepEqual(views, [{ id: "lib1", name: "Movies", type: "movies", image: "http://h/Items/lib1/Images/Primary?maxWidth=640&quality=90&tag=t1" }]);
  assert.ok(f.calls.some((x) => x.url.startsWith("http://h/UserViews?userId=u1")));
  const r = await c.items({ parentId: "lib1", start: 48, limit: 48 });
  assert.equal(r.total, 100);
  const m = r.items[0];
  assert.equal(m.title, "Movie");
  assert.equal(m.year, "1999");
  assert.equal(m.runtime, 7200);
  assert.equal(m.ratio, "2/3");
  assert.equal(m.progress, 0.5);
  assert.equal(m.playable, true);
  assert.equal(m.poster, "http://h/Items/m1/Images/Primary?maxHeight=480&quality=90&tag=p");
  assert.equal(r.items[1].playable, false);
  const res = await c.resume();
  assert.equal(res[0].sub, "Show · S1:E3");
  assert.equal(res[0].progress, 0.4);
  assert.equal(res[0].poster, "http://h/Items/s1/Images/Primary?maxHeight=480&quality=90&tag=sp");
  assert.ok(f.calls.some((x) => x.url.startsWith("http://h/UserItems/Resume?userId=u1")));
});

test("jellyfin: item media sources, stream URLs and progress reports", async () => {
  const bodies = {};
  const rec = (name) => (u, init) => { bodies[name] = JSON.parse(init.body); return null; };
  const f = fakeFetch({
    "GET /Items/m1": { Id: "m1", Name: "Movie", Type: "Movie", RunTimeTicks: 1e10, MediaSources: [{ Id: "ms1", Container: "mkv", Size: 123, MediaStreams: [
      { Index: 0, Type: "Video", Codec: "hevc", Height: 2160 }, { Index: 1, Type: "Audio", Codec: "eac3", DisplayTitle: "English 5.1", IsDefault: true }, { Index: 2, Type: "Audio", DisplayTitle: "French" },
      { Index: 3, Type: "Subtitle", Codec: "subrip", DisplayTitle: "English", Language: "eng", IsTextSubtitleStream: true }, { Index: 4, Type: "Subtitle", Codec: "PGSSUB", DisplayTitle: "PGS", IsTextSubtitleStream: false }] }] },
    "POST /Sessions/Playing": rec("start"), "POST /Sessions/Playing/Progress": rec("progress"), "POST /Sessions/Playing/Stopped": rec("stop"),
  });
  const c = new Jellyfin({ server: "http://h", token: "tok", userId: "u1", deviceId: "dev", fetch: f });
  const it = await c.item("m1");
  assert.ok(f.calls[0].url.startsWith("http://h/Items/m1?userId=u1"));
  const ms = it.mediaSources[0];
  assert.equal(ms.container, "mkv");
  assert.deepEqual(ms.streams.filter((s) => s.type === "Subtitle" && s.isText).map((s) => s.index), [3]);
  const direct = new URL(c.streamURL("m1", { mediaSourceId: "ms1", playSessionId: "ps" }));
  assert.equal(direct.pathname, "/Videos/m1/stream");
  assert.equal(direct.searchParams.get("static"), "true");
  assert.equal(direct.searchParams.get("api_key"), "tok");
  assert.equal(direct.searchParams.get("mediaSourceId"), "ms1");
  const hls = new URL(c.hlsURL("m1", { mediaSourceId: "ms1", playSessionId: "ps", bitrate: 4e6, audioStreamIndex: 2, maxHeight: 720 }));
  assert.equal(hls.pathname, "/Videos/m1/master.m3u8");
  assert.equal(hls.searchParams.get("VideoCodec"), "h264");
  assert.equal(hls.searchParams.get("AudioStreamIndex"), "2");
  assert.equal(hls.searchParams.get("MaxStreamingBitrate"), "4000000");
  assert.equal(hls.searchParams.get("MaxHeight"), "720");
  const tr = new URL(c.transcodeURL("m1", { mediaSourceId: "ms1", startSec: 90 }));
  assert.equal(tr.pathname, "/Videos/m1/stream.mp4");
  assert.equal(tr.searchParams.get("StartTimeTicks"), "900000000");
  assert.equal(tr.searchParams.get("static"), "false");
  assert.equal(c.subtitleURL("m1", "ms1", 3), "http://h/Videos/m1/ms1/Subtitles/3/Stream.vtt?api_key=tok");
  await c.reportStart({ itemId: "m1", mediaSourceId: "ms1", playSessionId: "ps", positionSec: 0 });
  await c.reportProgress({ itemId: "m1", mediaSourceId: "ms1", playSessionId: "ps", positionSec: 61.5, paused: true, event: "Pause" });
  await c.reportStopped({ itemId: "m1", mediaSourceId: "ms1", playSessionId: "ps", positionSec: 120 });
  assert.equal(bodies.start.PositionTicks, 0);
  assert.equal(bodies.progress.PositionTicks, 615000000);
  assert.equal(bodies.progress.IsPaused, true);
  assert.equal(bodies.progress.EventName, "Pause");
  assert.equal(bodies.stop.PositionTicks, 1200000000);
  assert.equal(bodies.stop.ItemId, "m1");
  assert.equal(bodies.stop.PlaySessionId, "ps");
});

test("jellyfin: 10.9+ endpoints used first when present", async () => {
  const f = fakeFetch({ "GET /UserViews": { Items: [] }, "GET /UserItems/Resume": { Items: [] }, "GET /Items/Latest": [] });
  const c = new Jellyfin({ server: "http://h", token: "t", userId: "u", deviceId: "d", fetch: f });
  await c.views(); await c.resume(); await c.latest("p");
  assert.equal(f.calls.length, 3);
  assert.ok(f.calls.every((x) => !x.url.includes("/Users/")));
});

/* ------------------------------------------------------------ helpers */

test("htmlToText strips tags safely", () => {
  assert.equal(htmlToText('Hello<br>world <script>evil()</script><a href="x">link</a> &amp; more&nbsp;text'), "Hello\nworld link & more text");
  assert.equal(htmlToText("<p>One</p><p>Two</p>"), "One\nTwo");
  assert.equal(htmlToText(null), "");
});

// v2 modules (QR, player logic, recommendations, profiles, Commons, PeerTube).
import "./v2.test.mjs";
