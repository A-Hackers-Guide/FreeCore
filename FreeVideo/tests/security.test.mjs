// Security audit tests: links and CSS built from outside data, object URLs,
// watch-together messages, the media server token, http servers, privacy of
// recommendations, and hostile / corrupted subtitles, playlists and video
// files (caps + seeded fuzzing: nothing may hang or throw).
// Run: node --test tests/security.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as S from "../safe.js";
import * as C from "../chapfile.js";
import { parseSubtitles, parseVtt, cueSegments, activeCues, readSubtitleFile, MAX_CUES, MAX_SUB_BYTES } from "../subs.js";
import { parseM3U, parseXMLTV, decodeXml, playableStreamURL, readTextCapped } from "../m3u.js";
import * as archive from "../sources/archive.js";
import * as peertube from "../sources/peertube.js";
import * as commons from "../sources/commons.js";
import * as nasa from "../sources/nasa.js";
import { htmlToText } from "../sources/net.js";
import { Jellyfin, insecureServer } from "../sources/jellyfin.js";
import { becauseSeed, buildTaste, topTerms, publicHistory } from "../recs.js";
import { nameBelongsTo } from "../../core/pure.js";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const src = (p) => readFileSync(here(p), "utf8");
const timed = (fn) => { const t = performance.now(); const r = fn(); return [r, performance.now() - t]; };
// Small seeded PRNG so a fuzz failure can be replayed.
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ------------------------------------------------------------ links / CSS */

test("links: only http(s) leaves the app; saved hrefs must be app routes", () => {
  assert.equal(S.externalHref("https://archive.org/details/x"), "https://archive.org/details/x");
  for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "java\nscript:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>alert(1)</script>",
    "vbscript:x", "blob:https://a/b", "//evil.example/x", "", null, 42, { toString: () => "https://x" }]) assert.equal(S.externalHref(bad), "", String(bad));
  assert.equal(S.routeHref("#/watch/archive/x?t=5"), "#/watch/archive/x?t=5");
  for (const bad of ["javascript:alert(1)", "https://evil.example/", "#/x\nfoo", "", undefined]) assert.equal(S.routeHref(bad), "#/");
  assert.equal(S.routeHref("javascript:x", "#/history"), "#/history");
});

test("CSS url(): only pictures, and nothing can end the string or the declaration", () => {
  assert.equal(S.cssURL("https://a.example/p.jpg"), 'url("https://a.example/p.jpg")');
  const v = S.cssURL('https://a.example/x");background:url(https://t.example/px)\n;b:"(\\');
  assert.ok(!/["'()\\\n]/.test(v.slice(5, -2)), v);
  assert.equal(S.cssURL("javascript:alert(1)"), "");
  assert.equal(S.cssURL("data:image/svg+xml,<svg onload=alert(1)>"), "");
  assert.equal(S.safeRatio("2/3"), "2/3");
  assert.equal(S.safeRatio("1;background:url(https://t.example)"), "16/9");
  assert.equal(S.safeCodePoint(0x110000), "");
  assert.equal(S.safeCodePoint(0x41), "A");
});

test("object URLs: HTML / SVG / untyped files lose their type; media keeps it", async () => {
  const html = new Blob(["<script>alert(1)</script>"], { type: "text/html" });
  assert.equal(S.inertBlob(html).type, "application/octet-stream");
  assert.equal(await S.inertBlob(html).text(), "<script>alert(1)</script>"); // same bytes, no copy semantics change
  assert.equal(S.inertBlob(new Blob(["<svg/>"], { type: "image/svg+xml" })).type, "application/octet-stream");
  assert.equal(S.inertBlob(new Blob(["x"])).type, "application/octet-stream");
  assert.equal(S.inertBlob(new Blob(["x"], { type: "application/xhtml+xml" })).type, "application/octet-stream");
  const vid = new Blob(["x"], { type: "video/mp4" });
  assert.equal(S.inertBlob(vid), vid);
  assert.equal(S.inertBlob(new Blob(["x"], { type: "image/jpeg" })).type, "image/jpeg");
  assert.equal(S.inertType("video/webm; codecs=vp9"), "video/webm");
});

test("every object URL of a user / downloaded file goes through objectURL()", () => {
  for (const f of ["local.js", "thumbs.js", "downloads.js", "companion.js", "ui.js"]) {
    assert.ok(!/URL\.createObjectURL\(/.test(src("../" + f)), f + " still calls URL.createObjectURL directly");
  }
  assert.ok(!/URL\.createObjectURL\(files\[0\]\)/.test(src("../pages/editor.js")));
  assert.ok(!/URL\.createObjectURL\(r\.blob\)/.test(src("../editor.js").split("export async function musicURL")[1] || ""));
});

test("pages never use a saved or API-provided URL as a raw href", () => {
  const bad = /href:\s*(item\.pageUrl|item\.licenseUrl|s\.url|e\.href|r\.href|info\.itemHref)\b/;
  for (const f of ["pages/item.js", "pages/watch.js", "pages/lists.js", "pages/me.js"]) {
    const m = src("../" + f).match(bad);
    assert.equal(m, null, `${f}: ${m && m[0]}`);
  }
  assert.ok(/routeHref\(opts\.href/.test(src("../ui.js")), "tile() must check its href");
  assert.ok(!/--img:url\("\$\{/.test(src("../pages/collections.js") + src("../pages/server.js")), "posters must go through cssURL()");
});

test("archive: a licence URL from item metadata can't be javascript:", () => {
  const { item } = archive.parseItem({ metadata: { identifier: "x", title: "X", licenseurl: "javascript:alert(document.domain)" }, files: [] });
  assert.equal(item.licenseUrl, "");
  const ok = archive.parseItem({ metadata: { identifier: "x", licenseurl: "https://creativecommons.org/licenses/by/4.0/" }, files: [] });
  assert.equal(ok.item.licenseUrl, "https://creativecommons.org/licenses/by/4.0/");
});

test("peertube: page, file and caption URLs from an instance are http(s) only", () => {
  const { item, episodes } = peertube.parseVideo({ uuid: "u-1234567890", shortUUID: "abcdefgh", name: "V", url: "javascript:alert(1)",
    files: [{ fileUrl: "javascript:alert(2)", resolution: { id: 720 } }, { fileUrl: "https://v.example/f.mp4", resolution: { id: 480 } }] }, "v.example");
  assert.equal(item.pageUrl, "https://v.example/w/abcdefgh");
  assert.deepEqual(episodes[0].qualities.map((q) => q.url), ["https://v.example/f.mp4"]);
  const caps = peertube.parseCaptions({ data: [{ fileUrl: "javascript:alert(3)", language: { id: "en" } }, { captionPath: "/c/en.vtt", language: { id: "fr" } }] }, "v.example");
  assert.deepEqual(caps.map((c) => c.url), ["https://v.example/c/en.vtt"]);
});

test("commons: description / licence URLs and caption files are http(s) only; odd entities don't break parsing", () => {
  const page = { title: "File:A.webm", videoinfo: [{ url: "https://upload.wikimedia.org/a.webm", mime: "video/webm", mediatype: "VIDEO", duration: 5,
    descriptionurl: "javascript:alert(1)", timedtext: [{ src: "javascript:alert(2)", type: "text/vtt", srclang: "en" }],
    extmetadata: { LicenseUrl: { value: "javascript:alert(3)" }, ImageDescription: { value: "Big &#99999999; entity &#x110000; and <b>bold</b>" } } }] };
  const { item, episodes } = commons.parseItem({ query: { pages: [page] } });
  assert.equal(item.licenseUrl, "");
  assert.match(item.pageUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.deepEqual(episodes[0].subs, []);
  assert.equal(item.description, "Big  entity  and bold");
  assert.equal(htmlToText("&#0;&#x10FFFF;&#1114112;x"), String.fromCodePoint(0x10ffff) + "x");
});

test("nasa: a malformed %-escape in a caption URL doesn't break the item", () => {
  const assets = { collection: { items: [{ href: "https://images-assets.nasa.gov/video/a/a~orig.mp4" }, { href: "https://images-assets.nasa.gov/video/a/bad%E0%A4%A.srt" }] } };
  assert.doesNotThrow(() => nasa.pickAssets(assets));
});

/* ------------------------------------------------------- watch together */

test("watch together: peer messages are validated and rebuilt", () => {
  assert.equal(S.peerMessage("x".repeat(S.PEER_MAX_CHARS + 1)), null);
  assert.equal(S.peerMessage("not json"), null);
  assert.equal(S.peerMessage("null"), null);
  assert.equal(S.peerMessage("[1,2]"), null);
  assert.equal(S.peerMessage('{"type":"eval","code":"alert(1)"}'), null);
  assert.equal(S.peerMessage('{"type":"ping","t0":"1"}'), null);
  const p = S.peerMessage('{"type":"ping","t0":5,"__proto__":{"polluted":1},"extra":1}');
  assert.deepEqual(p, { type: "ping", t0: 5 });
  assert.equal(({}).polluted, undefined);
  const st = S.peerMessage(JSON.stringify({ type: "state", key: "archive:x", playing: "yes", t: 1e300, at: 5, rate: 1e9 }));
  assert.deepEqual(st, { type: "state", key: "archive:x", playing: false, t: 1e7, at: 5, rate: 4, periodic: false });
  assert.equal(S.peerMessage(JSON.stringify({ type: "state", key: "k", t: null, at: 1 })), null);
  assert.equal(S.peerMessage(JSON.stringify({ type: "state", key: {}, t: 1, at: 1 })), null);
});

test("watch together: a peer can only open known watch routes, never a raw link", () => {
  assert.equal(S.peerPath("/watch/archive/Some_Film?ep=a.mp4&t=30"), "/watch/archive/Some_Film?ep=a.mp4&t=30");
  assert.equal(S.peerPath("/watch/jellyfin/0123abcd"), "/watch/jellyfin/0123abcd");
  for (const bad of ["/watch/stream/u.aHR0cHM6Ly9ldmlsLmV4YW1wbGUvdHJhY2s", "javascript:alert(1)", "https://evil.example/", "/server", "/watch/evil/x",
    "/watch/archive/x\n", "/watch/archive/a b", "/watch/archive/" + "a".repeat(500), 5, null, "/watch/archive/x#y", "/watch/archive/x\"><img>"]) assert.equal(S.peerPath(bad), "", String(bad));
  const m = S.peerMessage(JSON.stringify({ type: "open", path: "/watch/stream/u.aHR0cDovL3g", title: "t\u202eevil" }));
  assert.deepEqual(m, { type: "open", path: "", refused: true, title: "t evil" });
  assert.ok(/peerMessage\(/.test(src("../party.js")) && !/JSON\.parse\(e\.data\)/.test(src("../party.js")), "party.js must validate with peerMessage()");
});

test("watch together: flooding is rate limited", () => {
  let t = 0;
  const ok = S.rateLimiter(3, 1000, () => t);
  assert.deepEqual([ok(), ok(), ok(), ok()], [true, true, true, false]);
  t = 1000;
  assert.equal(ok(), true);
});

/* ---------------------------------------------------- media server */

test("media server: the token is kept out of backups but cleared with the app's data", () => {
  const suite = src("../../core/suite.js");
  const m = suite.match(/const LS_PREFIX = (\/.*\/);/);
  assert.ok(m, "LS_PREFIX not found in core/suite.js");
  const LS_PREFIX = new Function("return " + m[1])();
  assert.equal(LS_PREFIX.test("freevideo.jf"), true);
  assert.equal(LS_PREFIX.test(S.JF_SECRET_KEY), false, "backups would include the token");
  assert.equal(nameBelongsTo(S.JF_SECRET_KEY, "video"), true, "clearing FreeVideo's data would keep the token");
  const { pub, secret } = S.splitServerSecret({ server: "https://m.example", token: "TOKEN", userId: "u1", userName: "me" });
  assert.equal("token" in pub, false);
  assert.deepEqual(secret, { server: "https://m.example", userId: "u1", token: "TOKEN" });
  assert.equal(S.serverToken(pub, secret), "TOKEN");
  // A restored backup that points at another server never gets the token.
  assert.equal(S.serverToken({ ...pub, server: "https://evil.example" }, secret), "");
  assert.equal(S.serverToken({ ...pub, userId: "u2" }, secret), "");
  const ctx = src("../ctx.js");
  assert.ok(/JF_SECRET_KEY/.test(ctx) && !/store\.set\("jf", info\)/.test(ctx), "ctx.js must store the token apart");
});

test("media server: ids from links or responses are encoded into paths", async () => {
  const seen = [];
  const c = new Jellyfin({ server: "https://m.example", token: "T", userId: "u", deviceId: "d",
    fetch: async (url) => { seen.push(url); return { ok: true, status: 200, text: async () => JSON.stringify({ Id: "x", Name: "n", Items: [] }) }; } });
  await c.item("../../System/Configuration?x=");
  await c.episodes("a/b", "s");
  assert.ok(seen.every((u) => !u.includes("../") && !u.includes("/a/b/")), seen.join("\n"));
  assert.ok(c.image("../x", "t").startsWith("https://m.example/Items/..%2Fx/Images/"));
  assert.ok(c.streamURL("a/b").startsWith("https://m.example/Videos/a%2Fb/stream"));
});

test("media server: plain http (not this device) is flagged as unencrypted", () => {
  assert.equal(insecureServer("http://192.168.1.20:8096"), true);
  assert.equal(insecureServer("http://media.example"), true);
  assert.equal(insecureServer("https://media.example"), false);
  assert.equal(insecureServer("http://localhost:8096"), false);
  assert.equal(insecureServer("http://127.0.0.1:8096"), false);
  assert.equal(insecureServer("http://[::1]:8096"), false);
  assert.equal(insecureServer("garbage"), false);
});

/* ---------------------------------------------------------------- privacy */

test("privacy: your own videos and server never seed online recommendation searches", () => {
  const now = Date.now();
  const hist = [
    { key: "local:abc", source: "local", at: now, terms: ["grandmas 80th birthday"] },
    { key: "jellyfin:1", source: "jellyfin", at: now, terms: ["home movies", "by:our family"] },
    { key: "stream:u.x", at: now, terms: ["private stream"] },
    { key: "archive:film", source: "archive", at: now - 1000, terms: ["comedy", "by:chaplin"] },
  ];
  const seed = becauseSeed(hist, {});
  assert.equal(seed.entry.key, "archive:film");
  assert.deepEqual(becauseSeed(hist.slice(0, 3), {}), null);
  const pub = publicHistory(hist);
  assert.deepEqual(pub.map((e) => e.key), ["archive:film"]);
  assert.ok(!topTerms(buildTaste(pub, {}), 10).some((t) => /grandma|family|home movies|private/.test(t)));
  assert.ok(/publicHistory\(/.test(src("../pages/home.js")), "home.js must build search terms from publicHistory()");
});

/* --------------------------------------------------------------- subtitles */

test("subtitles: cue count, cue length and cue duration are capped", () => {
  let big = "WEBVTT\n\n";
  for (let i = 0; i < MAX_CUES + 5000; i++) big += `00:00:${String(i % 60).padStart(2, "0")}.000 --> 00:00:59.000\nx${i}\n\n`;
  const [cues, ms] = timed(() => parseVtt(big));
  assert.ok(cues.length <= MAX_CUES, "cues: " + cues.length);
  assert.ok(ms < 5000, "took " + ms);
  const long = parseVtt("WEBVTT\n\n00:00:01.000 --> 99999999:00:00.000\n" + "a".repeat(100000) + "\n");
  assert.equal(long.length, 1);
  assert.ok(long[0].end - long[0].start <= 3600, "a cue may not stay on screen for days");
  assert.ok(long[0].text.length <= 2000);
});

test("subtitles: oversized files are refused before being read", async () => {
  let read = false;
  const huge = { size: MAX_SUB_BYTES + 1, arrayBuffer: async () => { read = true; return new ArrayBuffer(4); } };
  await assert.rejects(readSubtitleFile(huge), /too big/i);
  assert.equal(read, false);
});

test("subtitles: styling tags only ever produce i / b / u flags and text", () => {
  const segs = cueSegments('<script>alert(1)</script><img src=x onerror=alert(1)><i>it</i><b onclick="x">bo</b><c.red>c</c><u>u</u>&lt;b&gt;&#60;i&#62;');
  for (const s of segs) assert.deepEqual(Object.keys(s).sort(), ["b", "i", "text", "u"]);
  assert.equal(segs.map((s) => s.text).join(""), "alert(1)itbocu<b><i>");
  // Unclosed "<" runs used to be quadratic.
  const [, ms] = timed(() => cueSegments("<a".repeat(200000)));
  assert.ok(ms < 1000, "took " + ms);
  const [, ms2] = timed(() => parseSubtitles("1\n00:00:01,000 --> 00:00:02,000\n" + "<i".repeat(200000) + "\n", "x.srt"));
  assert.ok(ms2 < 2000, "took " + ms2);
});

test("subtitles: pathological timestamps and random text never throw", () => {
  const odd = ["99999999999999999999999:00:00.000 --> 1:00:00.000\nx", "00:00:01.000 --> 00:00:00.500\nbackwards", "-1:00:00.000 --> 00:00:01.000\nneg",
    "00:00:01.000 --> \nnone", "1".repeat(100000) + " --> 2\nx", "[Script Info]\n[Events]\nFormat: Text\nDialogue: " + ",".repeat(50000)];
  for (const t of odd) { assert.doesNotThrow(() => parseSubtitles(t, "a.srt")); assert.doesNotThrow(() => parseSubtitles(t, "a.ass")); assert.doesNotThrow(() => parseSubtitles(t, "a.vtt")); }
  const r = rng(7);
  const alphabet = "0123456789:.,-> \n\r\t<>/ibu{}\\WEBVTTDialogue[Events]&#;x";
  for (let n = 0; n < 400; n++) {
    let s = "";
    const len = Math.floor(r() * 400);
    for (let i = 0; i < len; i++) s += alphabet[Math.floor(r() * alphabet.length)];
    for (const name of ["a.srt", "a.vtt", "a.ass", ""]) {
      const cues = parseSubtitles(s, name);
      for (const c of cues) { assert.ok(isFinite(c.start) && isFinite(c.end) && c.end >= c.start); cueSegments(c.text); activeCues(cues, c.start); }
      C.parseChapterFile(s, name);
    }
  }
});

/* ----------------------------------------------------------------- M3U */

test("m3u: javascript: / data: / file: stream and logo URLs are dropped; bad %-escapes don't throw", () => {
  const text = ["#EXTM3U url-tvg=\"javascript:alert(0)\"",
    '#EXTINF:-1 tvg-logo="javascript:alert(1)",JS', "javascript:alert(1)",
    "#EXTINF:-1,Data", "data:text/html,<script>alert(1)</script>",
    "#EXTINF:-1,VB", "vbscript:msgbox(1)",
    "#EXTINF:-1,File", "file:///etc/passwd",
    '#EXTINF:-1 tvg-logo="https://l.example/a.png",Good', "https://s.example/live.m3u8",
    "https://s.example/bad%E0%A4%A.mp4",
    "#EXTINF:-1,Rtmp", "rtmp://s.example/live"].join("\n");
  let res;
  assert.doesNotThrow(() => { res = parseM3U(text, ""); });
  assert.deepEqual(res.channels.map((c) => c.url), ["https://s.example/live.m3u8", "https://s.example/bad%E0%A4%A.mp4", "rtmp://s.example/live"]);
  assert.equal(res.channels[0].logo, "https://l.example/a.png");
  assert.equal(res.epgUrl, "");
  // A relative logo in a file playlist (no base) can't become a link either.
  assert.equal(parseM3U('#EXTINF:-1 tvg-logo="javascript:x",A\nhttps://s.example/a.mp4').channels[0].logo, "");
});

test("m3u: direct stream links must be http(s)", () => {
  assert.equal(playableStreamURL("https://s.example/a.m3u8"), "https://s.example/a.m3u8");
  for (const bad of ["javascript:alert(1)", "data:video/mp4;base64,AAAA", "blob:https://x/y", "file:///c:/x.mp4", ""]) assert.equal(playableStreamURL(bad), "", bad);
  assert.ok(/playableStreamURL\(/.test(src("../pages/watch.js")), "watch.js must check direct links");
});

test("m3u: huge lists stay bounded and fast", () => {
  const lines = ["#EXTM3U"];
  for (let i = 0; i < 60000; i++) lines.push(`#EXTINF:-1 group-title="G${i % 50}",Channel ${i}`, `https://s.example/${i}.m3u8`);
  const [res, ms] = timed(() => parseM3U(lines.join("\n")));
  assert.equal(res.channels.length, 20000);
  assert.ok(ms < 5000, "took " + ms);
});

test("m3u / xmltv: entities out of range don't throw", () => {
  assert.equal(decodeXml("a&#99999999;b&#x110000;c&#65;"), "abcA");
  assert.doesNotThrow(() => parseXMLTV('<tv><channel id="a"><display-name>&#x110000;</display-name></channel><programme channel="a" start="20260101000000"><title>&#99999999;</title></programme></tv>'));
});

test("m3u: network text is read with a size cap", async () => {
  const body = new ReadableStream({ start(c) { for (let i = 0; i < 20; i++) c.enqueue(new Uint8Array(1024 * 1024).fill(65)); c.close(); } });
  await assert.rejects(readTextCapped(new Response(body), 5 * 1024 * 1024), /too big/i);
  assert.equal(await readTextCapped(new Response("hello"), 100), "hello");
  assert.ok(/readTextCapped\(/.test(src("../streams.js")), "streams.js must use readTextCapped()");
});

/* ------------------------------------------------------------- chapters */

const enc = (s) => new TextEncoder().encode(s);
const cat = (...parts) => { const n = parts.reduce((a, p) => a + p.length, 0); const o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
const be32 = (v) => new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const be64 = (v) => cat(be32(Math.floor(v / 4294967296)), be32(v >>> 0));
const box = (type, ...payload) => { const p = cat(...payload); return cat(be32(p.length + 8), enc(type), p); };
const chpl = (list) => box("chpl", new Uint8Array([1, 0, 0, 0]), be32(0), new Uint8Array([list.length]),
  ...list.flatMap(([t, title]) => { const b = enc(title); return [be64(t * 1e7), new Uint8Array([b.length]), b]; }));
const tkhd = (id) => box("tkhd", new Uint8Array(4), be32(0), be32(0), be32(id), new Uint8Array(68));
const qtMoov = ({ stts = [2, 1, 90000, 1, 10000], stsz = [0, 2, 9, 8], stsc = [1, 1, 2, 1], stco = [1, 100] } = {}) => box("moov",
  box("trak", tkhd(1), box("tref", box("chap", be32(2)))),
  box("trak", tkhd(2), box("mdia", box("mdhd", new Uint8Array(4), be32(0), be32(0), be32(1000), be32(100000), be32(0)),
    box("minf", box("stbl", box("stts", be32(0), ...stts.map(be32)), box("stsz", be32(0), ...stsz.map(be32)), box("stsc", be32(0), ...stsc.map(be32)), box("stco", be32(0), ...stco.map(be32)))))),
  box("udta", chpl([[0, "Intro"], [65.5, "Part two"]])));

test("mp4: table counts far larger than their box can't hang the reader", () => {
  for (const moov of [qtMoov({ stts: [0xffffffff, 1, 1] }), qtMoov({ stsc: [0xffffffff, 1, 1] }), qtMoov({ stsz: [0, 0xffffffff] }), qtMoov({ stco: [0xffffffff] }), qtMoov({ stts: [3, 0xffffffff, 1, 0xffffffff, 1, 0xffffffff, 1] })]) {
    const [info, ms] = timed(() => C.mp4ChapterInfo(moov));
    assert.ok(ms < 500, "took " + ms);
    assert.deepEqual(info.chpl.map((c) => c.title), ["Intro", "Part two"]);
  }
});

test("mp4: a file made of millions of tiny boxes is given up on quickly", async () => {
  const tiny = new Uint8Array(3 * 1024 * 1024);
  for (let o = 0; o < tiny.length; o += 8) tiny.set(cat(be32(8), enc("free")), o);
  const file = new Blob([box("ftyp", enc("isom")), tiny, box("moov", box("udta", chpl([[0, "X"]])))]);
  const t = performance.now();
  const ch = await C.readEmbeddedChapters(file, "a.mp4");
  assert.ok(performance.now() - t < 3000, "took " + (performance.now() - t));
  assert.deepEqual(ch, []);
});

test("mkv: huge numbers of chapters and oversized integers stay bounded", () => {
  const idBytes = (id) => { const out = []; let v = id; while (v > 0) { out.unshift(v & 255); v = Math.floor(v / 256); } return new Uint8Array(out); };
  const el = (id, p) => cat(idBytes(id), new Uint8Array([0x01, 0, 0, 0, 0, (p.length >>> 16) & 255, (p.length >>> 8) & 255, p.length & 255]), p);
  const M = C.MKV;
  const atoms = [];
  for (let i = 0; i < 20000; i++) atoms.push(el(M.ChapterAtom, el(M.ChapterTimeStart, be32(i * 1000))));
  atoms.push(el(M.ChapterAtom, el(M.ChapterTimeStart, new Uint8Array(4096).fill(255))));
  const ed = el(M.EditionEntry, cat(...atoms));
  const [ch, ms] = timed(() => C.parseMkvChaptersElement(ed, 0, ed.length));
  assert.ok(ch.length <= C.MAX_CHAPTERS, "chapters: " + ch.length);
  assert.ok(ms < 2000, "took " + ms);
});

test("fuzz: corrupted MP4 / MKV / chapter bytes never throw, hang or read out of range", async () => {
  const ftyp = box("ftyp", enc("isom"), be32(0), enc("isomiso2mp41"));
  const mp4 = cat(ftyp, box("mdat", new Uint8Array(64)), qtMoov());
  const idBytes = (id) => { const out = []; let v = id; while (v > 0) { out.unshift(v & 255); v = Math.floor(v / 256); } return new Uint8Array(out); };
  const el = (id, ...ps) => { const p = cat(...ps); return cat(idBytes(id), new Uint8Array([0x01, 0, 0, 0, 0, (p.length >>> 16) & 255, (p.length >>> 8) & 255, p.length & 255]), p); };
  const M = C.MKV;
  const atom = (ns, title) => el(M.ChapterAtom, el(M.ChapterTimeStart, be64(ns)), el(M.ChapterDisplay, el(M.ChapString, enc(title))));
  const chapters = el(M.Chapters, el(M.EditionEntry, atom(0, "A"), atom(5e9, "B")));
  const mkv = cat(el(M.EBML, el(0x4282, enc("matroska"))), idBytes(M.Segment), new Uint8Array([0x01, 255, 255, 255, 255, 255, 255, 255]),
    el(M.SeekHead, el(M.Seek, el(M.SeekID, idBytes(M.Chapters)), el(M.SeekPosition, be32(40)))), chapters, el(M.Cluster, new Uint8Array(40)));
  const r = rng(1234);
  const mutate = (b) => {
    const o = b.slice();
    const kind = Math.floor(r() * 5);
    const n = 1 + Math.floor(r() * 6);
    for (let k = 0; k < n; k++) {
      const i = Math.floor(r() * o.length);
      if (kind === 0) o[i] = Math.floor(r() * 256);
      else if (kind === 1) o[i] = 0xff;
      else if (kind === 2) o[i] = 0;
      else if (kind === 3 && i + 4 <= o.length) o.set(be32([0, 1, 7, 0xffffffff, 0x7fffffff][Math.floor(r() * 5)]), i);
      else o[i] ^= 1 << Math.floor(r() * 8);
    }
    return r() < 0.2 ? o.subarray(0, Math.floor(r() * o.length)) : o;
  };
  const check = (v) => { if (Array.isArray(v)) for (const c of v) assert.ok(isFinite(c.start) && typeof c.title === "string" && c.title.length <= 120); };
  for (let n = 0; n < 1500; n++) {
    const a = mutate(mp4), b = mutate(mkv);
    const t = performance.now();
    check(C.mp4ChapterInfo(a).chpl);
    C.mp4Boxes(a); C.parseChpl(a, 0, a.length); C.qtTextSample(a.subarray(0, 40));
    const mi = C.mkvChapterInfo(b);
    if (mi && mi.chapters) check(mi.chapters);
    C.ebmlElements(b); C.parseMkvChaptersElement(b, 0, b.length);
    check(await C.readEmbeddedChapters(new Blob([a]), "f.mp4"));
    check(await C.readEmbeddedChapters(new Blob([b]), "f.mkv"));
    assert.ok(performance.now() - t < 500, `case ${n} took ${performance.now() - t} ms`);
  }
});
