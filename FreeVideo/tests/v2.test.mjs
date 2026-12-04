// Unit tests for FreeVideo v2 pure modules: QR, player logic, recommendations
// and Kids filter, state additions, Wikimedia Commons and PeerTube parsers.
// Run: node tests/v2.test.mjs (or node --test tests/)
import { test } from "node:test";
import assert from "node:assert/strict";
import { rsEncode, chooseVersion, formatBits, versionBits, qrMatrix, qrSVG } from "../qr.js";
import * as L from "../logic.js";
import { termsOf, buildTaste, rankCandidates, becauseSeed, kidsAllowed, topTerms, cardTerms, kidsArchiveQuery } from "../recs.js";
import { makeState, scopedStore, profileKeys } from "../state.js";
import * as commons from "../sources/commons.js";
import * as peertube from "../sources/peertube.js";
import { buildSearchURL as archiveURL, orderByIds, CURATED } from "../sources/archive.js";

/* ------------------------------------------------------------------- QR */

test("QR: Reed-Solomon matches the reference vector", () => {
  // "HELLO WORLD" 1-M data codewords -> 10 EC codewords (thonky.com tutorial).
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(rsEncode(data, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test("QR: format and version bit patterns", () => {
  assert.equal(formatBits("M", 0).toString(2).padStart(15, "0"), "101010000010010");
  assert.equal(formatBits("L", 0).toString(2).padStart(15, "0"), "111011111000100");
  assert.equal(versionBits(7).toString(2).padStart(18, "0"), "000111110010010100");
  assert.equal(chooseVersion(14, "M"), 1);
  assert.equal(chooseVersion(15, "M"), 2);
  assert.equal(chooseVersion(5000, "M"), 0);
});

// Independent decoder (function-pattern map rebuilt here) for versions 1-6.
function decode(m) {
  const size = m.length, v = (size - 17) / 4;
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const mark = (x, y) => { if (x >= 0 && y >= 0 && x < size && y < size) fn[y][x] = true; };
  for (let i = 0; i < size; i++) { mark(6, i); mark(i, 6); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) mark(cx + dx, cy + dy);
  if (v >= 2) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(size - 7 + dx, size - 7 + dy);
  for (let i = 0; i <= 8; i++) { mark(8, i); mark(i, 8); }
  for (let i = 0; i < 8; i++) { mark(size - 1 - i, 8); mark(8, size - 1 - i); }
  // format bits (first copy)
  let bits = 0;
  const get = (x, y) => (m[y][x] ? 1 : 0);
  for (let i = 0; i <= 5; i++) bits |= get(8, i) << i;
  bits |= get(8, 7) << 6; bits |= get(8, 8) << 7; bits |= get(7, 8) << 8;
  for (let i = 9; i < 15; i++) bits |= get(14 - i, 8) << i;
  let bits2 = 0;
  for (let i = 0; i < 8; i++) bits2 |= get(size - 1 - i, 8) << i;
  for (let i = 8; i < 15; i++) bits2 |= get(8, size - 15 + i) << i;
  const data = (bits ^ 0x5412) >>> 10, mask = data & 7;
  const masks = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  const stream = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (!fn[y][x]) stream.push(get(x, y) ^ (masks[mask](x, y) ? 1 : 0));
    }
  }
  const read = (pos, n) => { let r = 0; for (let i = 0; i < n; i++) r = (r << 1) | stream[pos + i]; return r; };
  const mode = read(0, 4), len = read(4, 8);
  const bytes = []; for (let i = 0; i < len; i++) bytes.push(read(12 + i * 8, 8));
  return { bits, bits2, mask, ecl: data >>> 3, mode, text: new TextDecoder().decode(new Uint8Array(bytes)) };
}

test("QR: matrices decode back to the text (v1 M, v3 L), both format copies agree", () => {
  const a = qrMatrix("hello world", { ecl: "M" });
  assert.equal(a.length, 21);
  const da = decode(a);
  assert.equal(da.mode, 4);
  assert.equal(da.text, "hello world");
  assert.equal(da.bits, da.bits2);
  assert.equal(da.ecl, 0); // M = 00
  const url = "http://localhost:8420/#/watch/nasa/X?t=12";
  const b = qrMatrix(url, { ecl: "L" });
  assert.equal(b.length, 29);
  const db = decode(b);
  assert.equal(db.text, url);
  assert.equal(db.ecl, 1); // L = 01
  // a fixed mask is honoured
  assert.equal(decode(qrMatrix("abc", { mask: 5 })).mask, 5);
  // finder pattern corners
  for (const [x, y] of [[0, 0], [6, 0], [0, 6], [6, 6], [20, 0], [0, 20]]) assert.equal(a[y][x], true);
  assert.equal(a[1][1], false);
  // UTF-8 survives
  assert.equal(decode(qrMatrix("café ☕", { ecl: "M" })).text, "café ☕");
});

test("QR: long links grow the version, SVG has a quiet zone, too long throws", () => {
  const long = "https://example.org/" + "x".repeat(200);
  const m = qrMatrix(long);
  assert.ok(m.length > 40);
  const svg = qrSVG("hi");
  assert.ok(svg.startsWith("<svg") && svg.includes('viewBox="0 0 29 29"'));
  assert.throws(() => qrMatrix("x".repeat(1000)));
});

/* ---------------------------------------------------------------- logic */

test("speeds clamp and step through the list", () => {
  assert.equal(L.clampSpeed(9), 4);
  assert.equal(L.clampSpeed(0.1), 0.25);
  assert.equal(L.stepSpeed(1, 1), 1.25);
  assert.equal(L.stepSpeed(1, -1), 0.75);
  assert.equal(L.stepSpeed(4, 1), 4);
  assert.equal(L.stepSpeed(0.25, -1), 0.25);
  assert.equal(L.stepSpeed(1.1, 1), 1.25);
  assert.equal(L.stepSpeed(1.1, -1), 1);
});

test("A-B loop cycles and loops back", () => {
  let ab = L.abNext(null, 10);
  assert.deepEqual(ab, { a: 10, b: null });
  ab = L.abNext(ab, 20);
  assert.deepEqual(ab, { a: 10, b: 20 });
  assert.equal(L.abLoopTarget(ab, 15), null);
  assert.equal(L.abLoopTarget(ab, 20.1), 10);
  assert.equal(L.abLoopTarget(ab, 3), 10);
  assert.equal(L.abNext(ab, 25), null);
  assert.deepEqual(L.abNext({ a: 10, b: null }, 5), { a: 5, b: null }); // B before A restarts
});

test("intro skip window", () => {
  assert.equal(L.introSkipTarget({ end: 90 }, 0), 90);
  assert.equal(L.introSkipTarget({ start: 30, end: 90 }, 10), null);
  assert.equal(L.introSkipTarget({ start: 30, end: 90 }, 45), 90);
  assert.equal(L.introSkipTarget({ end: 90 }, 89.5), null);
  assert.equal(L.introSkipTarget(null, 5), null);
});

test("chapters: sort, index, jumps", () => {
  const ch = L.sortChapters([{ start: 300, title: "C" }, { start: 0, title: "A" }, { start: 120, title: "B" }, { start: NaN }]);
  assert.deepEqual(ch.map((c) => c.title), ["A", "B", "C"]);
  assert.equal(L.chapterIndex(ch, 130), 1);
  assert.equal(L.chapterJump(ch, 130, 1), 300);
  assert.equal(L.chapterJump(ch, 122, -1), 0);      // within 3 s of B -> previous
  assert.equal(L.chapterJump(ch, 200, -1), 120);    // back to the current start
  assert.equal(L.chapterJump(ch, 310, 1), null);
});

test("video adjustments -> CSS", () => {
  assert.equal(L.filterCSS({}), "none");
  assert.equal(L.filterCSS({ brightness: 1.2, hue: 90 }), "brightness(1.2) hue-rotate(90deg)");
  assert.equal(L.transformCSS({}), "none");
  assert.equal(L.transformCSS({ flipH: true }), "scale(-1, 1)");
  assert.equal(L.transformCSS({ rotate: 90 }), "rotate(90deg) scale(0.563, 0.563)");
  assert.equal(L.transformCSS({ zoom: 1.5 }), "scale(1.5, 1.5)");
  assert.ok(L.isDefaultAdj({}));
  assert.ok(!L.isDefaultAdj({ contrast: 1.1 }));
});

test("time parameters", () => {
  assert.equal(L.parseTimeParam("754"), 754);
  assert.equal(L.parseTimeParam("12:34"), 754);
  assert.equal(L.parseTimeParam("1:02:03"), 3723);
  assert.equal(L.parseTimeParam("1h2m3s"), 3723);
  assert.equal(L.parseTimeParam("2m"), 120);
  assert.ok(Number.isNaN(L.parseTimeParam("soon")));
  assert.ok(Number.isNaN(L.parseTimeParam("")));
});

test("links from other sites route to FreeVideo pages", () => {
  assert.equal(L.routeForURL("https://archive.org/details/Sintel"), "/item/archive/Sintel");
  assert.equal(L.routeForURL("https://archive.org/details/Sintel?t=90"), "/item/archive/Sintel?t=90");
  assert.equal(L.routeForURL("https://images.nasa.gov/details/KSC-123"), "/item/nasa/KSC-123");
  assert.equal(L.routeForURL("https://commons.wikimedia.org/wiki/File:Big_Buck_Bunny.webm"), "/item/commons/Big%20Buck%20Bunny.webm");
  assert.equal(L.routeForURL("https://commons.wikimedia.org/wiki/File:Photo.jpg"), null);
  assert.equal(L.routeForURL("https://video.blender.org/w/abcdefgh123?t=1m"), "/item/peertube/video.blender.org%3Aabcdefgh123?t=60");
  assert.equal(L.routeForURL("https://tube.example/videos/watch/3f7b1c2a-1111-2222-3333-444455556666"), "/item/peertube/tube.example%3A3f7b1c2a-1111-2222-3333-444455556666");
  assert.equal(L.routeForURL("http://localhost:8420/FreeCore/FreeVideo/#/watch/nasa/X?t=5"), "/watch/nasa/X?t=5");
  assert.equal(L.routeForURL("javascript:alert(1)"), null);
  assert.equal(L.routeForURL("not a url"), null);
});

test("share target: URL, URL inside text, or a search", () => {
  assert.deepEqual(L.shareTargetRoute({ url: "https://archive.org/details/Detour" }), { route: "/item/archive/Detour" });
  assert.deepEqual(L.shareTargetRoute({ text: "Watch this https://archive.org/details/Detour now" }), { route: "/item/archive/Detour" });
  assert.deepEqual(L.shareTargetRoute({ title: "Buster Keaton", text: "https://example.com/x" }), { search: "Buster Keaton" });
  assert.equal(L.shareTargetRoute({}), null);
});

test("opened files: kinds and subtitle matching", () => {
  assert.equal(L.fileKind("a.MKV"), "video");
  assert.equal(L.fileKind("a.srt"), "sub");
  assert.equal(L.fileKind("clip", "video/mp4"), "video");
  assert.equal(L.fileKind("notes.txt"), null);
  assert.deepEqual(L.matchSubs("Movie.mkv", ["Movie.srt", "Movie.en.srt", "Movie_fr.vtt", "Other.srt", "Movie2.srt"]), ["Movie.srt", "Movie.en.srt", "Movie_fr.vtt"]);
});

test("sleep labels", () => {
  assert.equal(L.sleepLabel(null), "Off");
  assert.equal(L.sleepLabel({ endOfVideo: true }), "End of video");
  assert.equal(L.sleepLabel({ at: 1000 + 15 * 60000 }, 1000), "15 min left");
});

/* -------------------------------------------------- recommendations/kids */

test("terms: prefixes, generic words dropped, dedupe", () => {
  const t = termsOf({ subjects: ["Comedy", "comedy", "Movies"], collections: ["Comedy_Films", "fav-joe"], creator: "Buster Keaton; MGM", category: 15 });
  assert.deepEqual(t, ["comedy", "col:comedy_films", "by:buster keaton", "by:mgm", "cat:15"]);
  assert.deepEqual(cardTerms({ categories: ["Space"], tags: ["Rocket"] }), ["space", "rocket"]);
});

test("taste: recency, likes and dislikes; ranking excludes watched", () => {
  const now = 100 * 86400000;
  const hist = [
    { key: "archive:a", at: now, terms: ["comedy", "by:keaton"] },
    { key: "archive:b", at: now - 60 * 86400000, terms: ["horror"] },
    { key: "archive:c", at: now, terms: ["western"] },
  ];
  const taste = buildTaste(hist, { "archive:c": -1 }, { "archive:a": now }, now);
  assert.ok(taste.get("comedy") > 1.3);
  assert.ok(Math.abs(taste.get("horror") - 0.25) < 0.01);
  assert.ok(taste.get("western") < 0);
  assert.deepEqual(topTerms(taste, 2), ["comedy", "by:keaton"]);
  const cards = [
    { source: "archive", id: "w", terms: ["western"] },
    { source: "archive", id: "k", terms: ["comedy", "by:keaton"] },
    { source: "archive", id: "a", terms: ["comedy"] },
    { source: "archive", id: "h", terms: ["horror"] },
  ];
  assert.deepEqual(rankCandidates(taste, cards, new Set(["archive:a"])).map((c) => c.id), ["k", "h", "w"]);
});

test("because-you-watched seed skips disliked and term-less entries", () => {
  const hist = [
    { key: "x", title: "X", terms: [] },
    { key: "y", title: "Y", terms: ["noir", "by:lang"] },
    { key: "z", title: "Z", terms: ["comedy"] },
  ];
  assert.equal(becauseSeed(hist, {}).entry.key, "y");
  assert.deepEqual(becauseSeed(hist, {}).creators, ["lang"]);
  assert.equal(becauseSeed(hist, { y: -1 }).entry.key, "z");
  assert.equal(becauseSeed([], {}), null);
});

test("Kids filter per source", () => {
  assert.ok(kidsAllowed({ source: "archive", collections: ["vintage_cartoons"], title: "Popeye" }));
  assert.ok(!kidsAllowed({ source: "archive", collections: ["Film_Noir"], title: "Detour" }));
  assert.ok(!kidsAllowed({ source: "archive", collections: ["animationandcartoons"], title: "Zombie cartoon" }));
  assert.ok(!kidsAllowed({ source: "archive", collections: ["feature_films"], title: "Some drama" }));
  assert.ok(kidsAllowed({ source: "nasa" }));
  assert.ok(kidsAllowed({ source: "peertube", category: 17, title: "Fun" }));
  assert.ok(!kidsAllowed({ source: "peertube", category: 1, title: "Concert" }));
  assert.ok(!kidsAllowed({ source: "peertube", category: 17, nsfw: true }));
  assert.ok(kidsAllowed({ source: "commons", title: "Animated short", categories: [] }));
  assert.ok(!kidsAllowed({ source: "commons", title: "War footage", categories: ["Animation"] }));
  assert.ok(kidsAllowed({ source: "jellyfin", official: "TV-Y7" }));
  assert.ok(!kidsAllowed({ source: "jellyfin", official: "R" }));
  assert.ok(!kidsAllowed({ source: "jellyfin" }));
  assert.ok(!kidsAllowed({ source: "local" }));
  assert.ok(kidsArchiveQuery().includes("vintage_cartoons"));
});

/* ---------------------------------------------------------------- state */

function fakeStore() {
  const m = new Map();
  return { get: (k, d) => (m.has(k) ? structuredClone(m.get(k)) : d), set: (k, v) => m.set(k, structuredClone(v)), remove: (k) => m.delete(k), _m: m };
}

test("ratings toggle", () => {
  const S = makeState(fakeStore());
  assert.equal(S.ratings.toggle("a", 1), 1);
  assert.equal(S.ratings.toggle("a", 1), 0);
  assert.equal(S.ratings.toggle("a", -1), -1);
  assert.equal(S.ratings.set("b", 5), 1);
  assert.deepEqual(S.ratings.all(), { a: -1, b: 1 });
});

test("playlists: create, add once, move, remove", () => {
  let t = 1;
  const S = makeState(fakeStore(), () => t++);
  const p = S.playlists.create("Night");
  S.playlists.add(p.id, { source: "archive", id: "a", title: "A" });
  S.playlists.add(p.id, { source: "archive", id: "a", title: "A again" });
  S.playlists.add(p.id, { source: "nasa", id: "n", title: "N" });
  S.playlists.add(p.id, { source: "archive", id: "s", ep: "e2", title: "S2" });
  assert.equal(S.playlists.get(p.id).items.length, 3);
  assert.ok(S.playlists.has(p.id, { source: "archive", id: "s", ep: "e2" }));
  assert.ok(!S.playlists.has(p.id, { source: "archive", id: "s" }));
  S.playlists.move(p.id, 2, 0);
  assert.deepEqual(S.playlists.get(p.id).items.map((x) => x.id), ["s", "a", "n"]);
  S.playlists.move(p.id, 0, 9); // out of range: unchanged
  assert.deepEqual(S.playlists.get(p.id).items.map((x) => x.id), ["s", "a", "n"]);
  S.playlists.removeAt(p.id, 1);
  S.playlists.rename(p.id, "Friday");
  assert.equal(S.playlists.get(p.id).name, "Friday");
  assert.deepEqual(S.playlists.get(p.id).items.map((x) => x.id), ["s", "n"]);
  S.playlists.remove(p.id);
  assert.equal(S.playlists.list().length, 0);
});

test("stats: per day and source, ignores jumps, streak and last 7 days", () => {
  const day = 86400000;
  let t = new Date(2026, 5, 10, 12).getTime();
  const S = makeState(fakeStore(), () => t);
  S.stats.addWatch("archive", 120);
  S.stats.addWatch("nasa", 60);
  S.stats.addWatch("nasa", 5000);
  t -= day; S.stats.addWatch("archive", 30);
  t -= 2 * day; S.stats.addWatch("archive", 30);
  t += 3 * day;
  S.stats.addFinished(); S.stats.addSession();
  const s = S.stats.summary();
  assert.equal(s.total, 240);
  assert.deepEqual(s.sources, { archive: 180, nasa: 60 });
  assert.equal(s.streak, 2);
  assert.equal(s.last7.length, 7);
  assert.equal(s.last7[6].sec, 180);
  assert.equal(s.finished, 1);
  assert.equal(s.days, 3);
  S.stats.clear();
  assert.equal(S.stats.summary().total, 0);
});

test("marks: intro per series, markers per video, subtitle delay", () => {
  const S = makeState(fakeStore());
  S.marks.setIntro("show", { end: 80 });
  S.marks.setIntro("show", { start: 5 });
  assert.deepEqual(S.marks.intro("show"), { end: 80, start: 5 });
  S.marks.setIntro("show", null);
  assert.equal(S.marks.intro("show"), null);
  S.marks.addMarker("v", 30.04, "Good bit");
  S.marks.addMarker("v", 10);
  S.marks.addMarker("v", 30.5, "replaces the one within 1 s");
  assert.deepEqual(S.marks.markers("v").map((m) => m.start), [10, 30.5]);
  S.marks.removeMarker("v", 10);
  assert.deepEqual(S.marks.markers("v").map((m) => m.start), [30.5]);
  S.marks.setSubDelay("v", -0.5);
  assert.equal(S.marks.subDelay("v"), -0.5);
  S.marks.setSubDelay("v", 0);
  assert.equal(S.marks.subDelay("v"), 0);
});

test("profiles: scoped keys, shared preferences, main uses original keys", () => {
  const base = fakeStore();
  const main = makeState(scopedStore(base, "main"));
  const kid = makeState(scopedStore(base, "u1"));
  main.later.add({ source: "archive", id: "a", title: "A" });
  kid.later.add({ source: "nasa", id: "n", title: "N" });
  assert.deepEqual(main.later.list().map((x) => x.id), ["a"]);
  assert.deepEqual(kid.later.list().map((x) => x.id), ["n"]);
  kid.prefs.set("speed", 1.5);
  assert.equal(main.prefs.get("speed"), 1.5);
  assert.ok(base._m.has("later") && base._m.has("p.u1.later"));
  assert.deepEqual(profileKeys([...base._m.keys()], "u1"), ["p.u1.later"]);
});

/* -------------------------------------------------------------- Commons */

const wcPage = {
  pageid: 1, index: 1, title: "File:Big_Buck_Bunny_4K.webm",
  videoinfo: [{
    url: "https://upload.wikimedia.org/wikipedia/commons/c/c0/Big_Buck_Bunny_4K.webm", mime: "video/webm", mediatype: "VIDEO", size: 900, width: 3840, height: 2160, duration: 634.5,
    thumburl: "https://upload.wikimedia.org/thumb.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:Big_Buck_Bunny_4K.webm",
    extmetadata: {
      ObjectName: { value: "Big Buck Bunny" }, DateTimeOriginal: { value: "2008-05-20" }, LicenseShortName: { value: "CC BY 3.0" },
      LicenseUrl: { value: "https://creativecommons.org/licenses/by/3.0" }, Artist: { value: "<a href='x'>Blender Foundation</a>" },
      ImageDescription: { value: "<p>An open movie.</p>" }, Categories: { value: "Blender|Open movies" },
    },
    derivatives: [
      { src: "https://upload.wikimedia.org/t/720.vp9.webm", type: 'video/webm; codecs="vp9, opus"', height: 720 },
      { src: "https://upload.wikimedia.org/t/1080.vp9.webm", type: 'video/webm; codecs="vp9, opus"', height: 1080 },
      { src: "https://upload.wikimedia.org/t/x.mpd", type: "application/dash+xml", height: 0 },
      { src: "https://upload.wikimedia.org/t/480.mp4", type: "video/mp4", height: 480 },
    ],
    timedtext: [{ src: "https://commons.wikimedia.org/w/api.php?action=timedtext&lang=de&origin=*", type: "text/vtt", srclang: "de", label: "Deutsch" },
      { src: "https://commons.wikimedia.org/w/api.php?action=timedtext&lang=en&origin=*", type: "text/vtt", srclang: "en", label: "English" }],
  }],
};

test("commons: search URL, cards and items", () => {
  const u = new URL(commons.buildSearchURL({ q: "bunny", limit: 10, offset: 20 }));
  assert.equal(u.searchParams.get("gsrsearch"), "filetype:video bunny");
  assert.equal(u.searchParams.get("origin"), "*");
  assert.equal(u.searchParams.get("gsroffset"), "20");
  const res = commons.parseSearch({ query: { pages: [wcPage, { title: "File:x.jpg", videoinfo: [{ mediatype: "BITMAP", mime: "image/jpeg" }] }] }, continue: { gsroffset: 30 } });
  assert.equal(res.items.length, 1);
  assert.equal(res.next, 30);
  const c = res.items[0];
  assert.equal(c.id, "Big_Buck_Bunny_4K.webm");
  assert.equal(c.title, "Big Buck Bunny");
  assert.equal(c.year, "2008");
  assert.equal(c.runtime, 635);
  assert.deepEqual(c.categories, ["Blender", "Open movies"]);
  const { item, episodes } = commons.parseItem({ query: { pages: [wcPage] } });
  assert.equal(item.license, "CC BY 3.0");
  assert.equal(item.credit, "Blender Foundation");
  const q = episodes[0].qualities;
  assert.ok(!q.some((x) => /mpd$/.test(x.url)));
  assert.equal(q[0].height, 2160); // original first (sharpest)
  assert.equal(q[1].url, "https://upload.wikimedia.org/t/1080.vp9.webm");
  assert.equal(episodes[0].subs[0].lang, "en");
  assert.throws(() => commons.parseItem({ query: { pages: [{ missing: true }] } }), /wasn't found/);
});

/* ------------------------------------------------------------- PeerTube */

const ptVideo = {
  uuid: "9c9de5e8-0a1b-4c2d-8e3f-123456789abc", shortUUID: "kkGMgK9ZtnKfYAgnEtQxbv", name: "Sprite Fright", duration: 629, nsfw: false, isLive: false,
  licence: { id: 1, label: "Attribution" }, category: { id: 2 }, tags: ["blender", "animation"], publishedAt: "2021-10-29T00:00:00Z",
  thumbnailUrl: "https://video.blender.org/lazy-static/thumbnails/a.jpg", previewPath: "/lazy-static/previews/a.jpg",
  account: { host: "video.blender.org", displayName: "Blender" }, channel: { displayName: "Blender Studio" },
  description: "<p>Open movie</p>",
  files: [{ fileUrl: "https://video.blender.org/static/web-videos/a-1080.mp4", resolution: { id: 1080 }, size: 100 }, { fileUrl: "https://video.blender.org/static/web-videos/a-0.mp4", resolution: { id: 0 } }],
  streamingPlaylists: [{ playlistUrl: "https://video.blender.org/static/streaming-playlists/hls/master.m3u8",
    files: [{ fileUrl: "https://video.blender.org/static/streaming-playlists/hls/a-720-fragmented.mp4", resolution: { id: 720 } },
      { fileUrl: "https://video.blender.org/static/streaming-playlists/hls/a-1080-fragmented.mp4", resolution: { id: 1080 } },
      { fileUrl: "https://video.blender.org/static/streaming-playlists/hls/a-480-audio.mp4", resolution: { id: 480 }, hasVideo: false }] }],
};

test("peertube: ids, search URL, licence filter, video parsing", () => {
  assert.deepEqual(peertube.splitId("video.blender.org:abcdefgh1"), { host: "video.blender.org", vid: "abcdefgh1" });
  assert.throws(() => peertube.splitId("evil/../x:abcdefgh1"));
  assert.throws(() => peertube.splitId("host.org:short"));
  const u = new URL(peertube.buildSearchURL({ q: "blender", categories: [17] }));
  assert.equal(u.searchParams.get("nsfw"), "false");
  assert.deepEqual(u.searchParams.getAll("licenceOneOf"), ["1", "2", "3", "4", "5", "6", "7"]);
  assert.deepEqual(u.searchParams.getAll("categoryOneOf"), ["17"]);
  const res = peertube.parseSearch({ total: 3, data: [ptVideo, { ...ptVideo, uuid: "b".repeat(36), licence: { id: 0 } }, { ...ptVideo, uuid: "c".repeat(36), nsfw: true }] });
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].id, "video.blender.org:" + ptVideo.uuid);
  const { item, episodes } = peertube.parseVideo(ptVideo, "video.blender.org");
  assert.ok(item.freeLicence);
  assert.equal(item.license, peertube.licenceName({ id: 1 }));
  assert.equal(item.description, "Open movie");
  const q = episodes[0].qualities;
  assert.deepEqual(q.map((x) => [x.height, x.rank]), [[1080, 0], [720, 1]]);
  assert.ok(episodes[0].hls.endsWith("master.m3u8"));
  assert.deepEqual(peertube.parseCaptions({ data: [{ language: { id: "en", label: "English" }, captionPath: "/lazy-static/video-captions/x-en.vtt" }] }, "video.blender.org"),
    [{ label: "English", lang: "en", url: "https://video.blender.org/lazy-static/video-captions/x-en.vtt", name: "x-en.vtt" }]);
  assert.throws(() => peertube.parseVideo({}, "h"), /wasn't found/);
});

/* -------------------------------------------------------------- Archive */

test("archive: ids/subjects/creators queries and curated order", () => {
  const u = new URL(archiveURL({ ids: ["Sintel", 'bad"id'], rows: 2 }));
  const q = u.searchParams.get("q");
  assert.ok(q.includes('identifier:("Sintel" OR "bad id")'));
  const s = new URL(archiveURL({ subjects: ["film noir"], creators: ["Fritz Lang"] })).searchParams.get("q");
  assert.ok(s.includes("film noir") && s.includes("Fritz Lang"));
  assert.deepEqual(orderByIds([{ id: "b" }, { id: "a" }, { id: "c" }], ["a", "b"]).map((x) => x.id), ["a", "b", "c"]);
  assert.ok(CURATED.every((r) => r.ids || r.query));
});
