// Security audit tests: hostile feeds, playlists, links, tags and restored
// settings. Each finding has a test that failed before its fix. Modules are
// imported inside each test so one missing export fails only its own tests.
// Run: node --test FreeMusic/tests/security.test.mjs
// (The browser half, with a hostile feed and corrupt audio in a real page, is
// tests/security.check.mjs.)
import { test } from "node:test";
import assert from "node:assert/strict";

const formats = () => import("../formats.js");
const tags = () => import("../tags.js");
const safety = () => import("../safety.js");
const ms = (fn) => { const t = performance.now(); fn(); return performance.now() - t; };
const msAsync = async (fn) => { const t = performance.now(); await fn(); return performance.now() - t; };

/* ------------------------------------------------------- formats.js */
test("xmlUnescape: out-of-range character references don't throw (XSPF import, HTML transcripts)", async () => {
  const { xmlUnescape, parseXSPF, parseTranscript } = await formats();
  assert.equal(xmlUnescape("a&#x110000;b&#99999999;c&#0;"), "a\ufffdb\ufffdc\ufffd");
  assert.equal(xmlUnescape("&#x41;&#66;&amp;"), "AB&", "ordinary references still decode");
  const x = parseXSPF(`<playlist><title>&#x7FFFFFFF;</title><trackList><track><location>http://a/b.mp3</location><title>&#9999999999;</title></track></trackList></playlist>`);
  assert.equal(x.entries.length, 1);
  assert.doesNotThrow(() => parseTranscript("<p>&#x110000;</p>", "text/html"));
});

test("XSPF: thousands of unclosed <track> tags parse in linear time", async () => {
  const { parseXSPF } = await formats();
  const evil = "<playlist><trackList>" + "<track><location>x".repeat(20000) + "</trackList></playlist>";
  let r;
  const t = ms(() => { r = parseXSPF(evil); });
  assert.equal(r.entries.length, 0);
  assert.ok(t < 1000, `took ${t.toFixed(0)} ms`);
  // A normal file still reads.
  const ok = parseXSPF(`<?xml version="1.0"?><playlist xmlns="http://xspf.org/ns/0/"><title>Mix &amp; more</title><trackList>
    <track><location>https://archive.org/download/a/b.mp3</location><title>One</title><creator>Me</creator><duration>61000</duration></track>
    <track><location>song.flac</location><title>Two</title></track></trackList></playlist>`);
  assert.equal(ok.name, "Mix & more");
  assert.deepEqual(ok.entries.map((e) => e.loc), ["https://archive.org/download/a/b.mp3", "song.flac"]);
  assert.equal(ok.entries[0].info.duration, 61);
});

test("M3U / PLS: entry and size caps, broken lines don't throw", async () => {
  const { parseM3U, parsePLS, MAX_PLAYLIST_ENTRIES } = await formats();
  const big = "#EXTM3U\n" + "http://x/a.mp3\n".repeat(MAX_PLAYLIST_ENTRIES + 500);
  assert.equal(parseM3U(big).entries.length, MAX_PLAYLIST_ENTRIES);
  const pls = "[playlist]\n" + Array.from({ length: MAX_PLAYLIST_ENTRIES + 50 }, (_, i) => `File${i + 1}=http://x/${i}.mp3`).join("\n");
  assert.equal(parsePLS(pls).entries.length, MAX_PLAYLIST_ENTRIES);
  // Hostile keys and lines.
  const r = parsePLS("[playlist]\nFile__proto__=x\nFile1=http://a/1.mp3\nTitle1=Artist - Song\nLength1=abc\nFile99999999999=x");
  assert.equal(r.entries.length, 1);
  assert.deepEqual(r.entries[0].info, { duration: -1, title: "Song", artist: "Artist" });
  const m = parseM3U("#EXTINF:" + "9".repeat(5000) + ",x\nhttp://[broken\n#PLAYLIST:" + "n".repeat(10000));
  assert.equal(m.entries.length, 1);
  assert.ok(m.name.length <= 200);
  // Ordinary files unchanged.
  const ok = parseM3U("#EXTM3U\n#PLAYLIST:Road\n#EXTINF:123,Band - Tune\nMusic/Band/Tune.mp3\n");
  assert.deepEqual(ok, { name: "Road", entries: [{ loc: "Music/Band/Tune.mp3", info: { duration: 123, title: "Tune", artist: "Band" } }] });
});

test("shared links: a deflate bomb stops at the size limit instead of inflating it all", async () => {
  const { unpackShare, b64urlEncode, MAX_SHARE_BYTES } = await formats();
  const { deflateRawSync } = await import("node:zlib");
  // ~300 MB of zeros compress to ~300 KB: a link that size is possible.
  const bomb = "z" + b64urlEncode(new Uint8Array(deflateRawSync(Buffer.alloc(300e6))));
  let err;
  const t = await msAsync(async () => { try { await unpackShare(bomb); } catch (e) { err = e; } });
  assert.match(String(err && err.message), /too big/);
  assert.ok(t < 600, `took ${t.toFixed(0)} ms (inflated it all?)`);
  assert.ok(MAX_SHARE_BYTES >= 1e6);
  await assert.rejects(unpackShare("z%%%"), /damaged/, "bad base64 is a friendly error");
});

/* ---------------------------------------------------------- tags.js */
// A Blob stand-in that records which byte ranges the reader asks for.
function spyBlob(bytes, size = bytes.length) {
  const reads = [];
  const blob = {
    size, name: "x.mp3", type: "audio/mpeg",
    slice(a, b) {
      reads.push((b ?? size) - a);
      return { arrayBuffer: async () => { const out = new Uint8Array(Math.max(0, Math.min(b ?? size, size) - a)); out.set(bytes.subarray(a, a + out.length).subarray(0, out.length)); return out.buffer; } };
    },
  };
  return { blob, reads };
}
const syncsafe4 = (n) => [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];

test("tags: a header claiming a 256 MB ID3 tag doesn't make the reader load 256 MB", async () => {
  const { parseTags } = await tags();
  const head = new Uint8Array(64);
  head.set([0x49, 0x44, 0x33, 3, 0, 0, ...syncsafe4(0x0fffffff)]);
  const { blob, reads } = spyBlob(head, 300e6); // a 300 MB "file"
  const out = await parseTags(blob);
  assert.equal(typeof out, "object");
  assert.ok(Math.max(...reads) <= 40 << 20, `largest read ${Math.max(...reads)} bytes`);
});

test("tags: a picture frame with no MIME terminator near its start is skipped (no giant MIME string, no garbage cover)", async () => {
  const { parseID3v2 } = await tags();
  const body = new Uint8Array(200000).fill(0x41); // 'A' everywhere, no NUL
  body[0] = 0; // encoding byte
  // The first NUL is near the end: the old reader took everything before it as the MIME type.
  body[body.length - 100] = 0; body[body.length - 90] = 0;
  const frame = [0x41, 0x50, 0x49, 0x43, ...[(body.length >>> 24) & 255, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255], 0, 0];
  const tag = new Uint8Array(10 + frame.length + body.length);
  tag.set([0x49, 0x44, 0x33, 3, 0, 0, ...syncsafe4(frame.length + body.length)]);
  tag.set(frame, 10); tag.set(body, 10 + frame.length);
  const out = parseID3v2(tag);
  assert.equal(out.picture, undefined);
});

test("tags: text frames and Vorbis comments are capped", async () => {
  const { parseID3v2, parseVorbisComment, LIMITS } = await tags();
  const big = new Uint8Array(1 + 300000).fill(0x42); big[0] = 0;
  const hdr = [0x54, 0x49, 0x54, 0x32, (big.length >>> 24) & 255, (big.length >> 16) & 255, (big.length >> 8) & 255, big.length & 255, 0, 0];
  const tag = new Uint8Array(10 + hdr.length + big.length);
  tag.set([0x49, 0x44, 0x33, 3, 0, 0, ...syncsafe4(hdr.length + big.length)]); tag.set(hdr, 10); tag.set(big, 20);
  assert.ok(parseID3v2(tag).title.length <= LIMITS.text);
  const comment = new TextEncoder().encode("ARTIST=" + "x".repeat(200000));
  const vc = new Uint8Array(4 + 4 + 4 + comment.length);
  const dv = new DataView(vc.buffer); dv.setUint32(0, 0, true); dv.setUint32(4, 1, true); dv.setUint32(8, comment.length, true); vc.set(comment, 12);
  assert.ok(parseVorbisComment(vc).artist.length <= LIMITS.text);
});

// Deterministic PRNG for the fuzz tests.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function samples() {
  const id3 = (() => {
    const t2 = [0x54, 0x49, 0x54, 0x32, 0, 0, 0, 6, 0, 0, 3, 0x48, 0x65, 0x6c, 0x6c, 0x6f];
    const apic = [0x41, 0x50, 0x49, 0x43, 0, 0, 0, 30, 0, 0, 0, ...Buffer.from("image/png"), 0, 3, 0, ...new Array(18).fill(7)];
    const body = [...t2, ...apic, ...new Array(20).fill(0)];
    const mp3 = [0xff, 0xfb, 0x90, 0x64, ...new Array(410).fill(0), 0xff, 0xfb, 0x90, 0x64, ...new Array(200).fill(0)];
    return new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, ...syncsafe4(body.length), ...body, ...mp3]);
  })();
  const flac = (() => {
    const si = new Uint8Array(34); si[10] = 0x0a; si[11] = 0xc4; si[12] = 0x42; si[17] = 100;
    const c = new TextEncoder().encode("TITLE=Song");
    const vc = new Uint8Array(4 + 4 + 4 + c.length); const dv = new DataView(vc.buffer); dv.setUint32(4, 1, true); dv.setUint32(8, c.length, true); vc.set(c, 12);
    const blk = (type, data, last) => [(last ? 0x80 : 0) | type, (data.length >> 16) & 255, (data.length >> 8) & 255, data.length & 255, ...data];
    return new Uint8Array([...Buffer.from("fLaC"), ...blk(0, si), ...blk(4, vc, true), ...new Array(64).fill(0)]);
  })();
  const ogg = (() => {
    const page = (data) => { const segs = []; let n = data.length; while (n >= 255) { segs.push(255); n -= 255; } segs.push(n); return [...Buffer.from("OggS"), 0, 2, ...new Array(20).fill(0), segs.length, ...segs, ...data]; };
    const head = [1, ...Buffer.from("vorbis"), 0, 0, 0, 0, 1, 0x44, 0xac, 0, 0, ...new Array(16).fill(0)];
    const c = new TextEncoder().encode("ARTIST=Band");
    const tags = [3, ...Buffer.from("vorbis"), 0, 0, 0, 0, 1, 0, 0, 0, c.length, 0, 0, 0, ...c, 1];
    return new Uint8Array([...page(head), ...page(tags)]);
  })();
  return { id3, flac, ogg };
}
const asBlob = (u8, name) => Object.assign(new Blob([u8]), { name });

test("tags: fuzzed ID3 / FLAC / Ogg / MP3 bytes never throw or hang", async () => {
  const { parseTags, parseID3v2, parseVorbisComment, parseFlacPicture, mp3Duration } = await tags();
  const base = samples();
  assert.equal((await parseTags(asBlob(base.id3, "a.mp3"))).title, "Hello", "fixture sanity");
  assert.equal((await parseTags(asBlob(base.flac, "a.flac"))).title, "Song");
  assert.equal((await parseTags(asBlob(base.ogg, "a.ogg"))).artist, "Band");
  const r = rng(1234);
  const t0 = performance.now();
  let n = 0;
  for (const [kind, src] of Object.entries(base)) {
    for (let i = 0; i < 300; i++) {
      const b = new Uint8Array(src);
      const flips = 1 + Math.floor(r() * 12);
      for (let k = 0; k < flips; k++) {
        const at = Math.floor(r() * b.length);
        // Sizes and counts are where parsers break: favour 0x00 / 0xff / 0x7f.
        b[at] = [0, 0xff, 0x7f, 0x80, Math.floor(r() * 256)][Math.floor(r() * 5)];
      }
      const cut = r() < 0.3 ? b.subarray(0, Math.floor(r() * b.length)) : b;
      const out = await parseTags(asBlob(cut, kind === "id3" ? "x.mp3" : kind === "flac" ? "x.flac" : "x.ogg"));
      assert.equal(typeof out, "object");
      assert.doesNotThrow(() => { parseID3v2(cut); parseVorbisComment(cut, Math.floor(r() * 8)); parseFlacPicture(cut); mp3Duration(cut, 0, cut.length); });
      n++;
    }
  }
  // Pure random bytes too.
  for (let i = 0; i < 200; i++) {
    const b = new Uint8Array(Math.floor(r() * 3000)).map(() => Math.floor(r() * 256));
    if (r() < 0.5 && b.length > 10) b.set([0x49, 0x44, 0x33, 3 + (i % 2)]);
    await parseTags(asBlob(b, "r.mp3"));
    n++;
  }
  assert.ok(performance.now() - t0 < 20000, "fuzzing took too long");
  assert.ok(n > 1000);
});

/* ------------------------------------------------------- podcasts */
test("restored subscriptions: only http(s) feeds, sane sizes, auto-download limited to the menu's choices", async () => {
  const { cleanSubs, cleanSub, MAX_SUBS, AUTO_DL_CHOICES } = await safety();
  const hostile = [
    { id: "f:abc", feed: "javascript:alert(1)", title: "x" },
    { id: "f:def", feed: "data:text/xml,<rss/>" },
    { id: "123", feed: "file:///etc/passwd", title: { html: "<img onerror=alert(1)>" }, autoDl: 500, newCount: 1e9, recent: [{ id: "e:1", src: "javascript:alert(1)" }, { id: "e:2", src: "https://cdn.example/a.mp3", title: "Ep", art: "javascript:x" }] },
    { id: "__proto__", feed: "https://a/feed" },
    { id: "f:ok", feed: "https://example.com/feed.xml", title: "Show", autoDl: 3 },
    { id: "f:ok", feed: "https://example.com/dupe.xml" },
    null, 7, "str", [],
  ];
  const out = cleanSubs(hostile);
  assert.deepEqual(out.map((s) => s.id), ["123", "f:ok"]);
  const s123 = out[0];
  assert.equal(s123.feed, "", "a bad feed is dropped (a numeric directory id can still be looked up)");
  assert.equal(s123.title, "Podcast");
  assert.equal(s123.autoDl, undefined, "500 isn't one of the choices");
  assert.equal(s123.newCount, 99);
  assert.deepEqual(s123.recent.map((t) => t.id), ["e:2"]);
  assert.equal(s123.recent[0].art, undefined);
  assert.equal(out[1].autoDl, 3);
  assert.equal(cleanSubs(Array.from({ length: MAX_SUBS + 100 }, (_, i) => ({ id: String(i + 1), feed: "https://x/" + i }))).length, MAX_SUBS);
  assert.deepEqual(AUTO_DL_CHOICES, [0, 1, 3, 5, 10]);
  assert.equal(cleanSub({ id: "f:xyz" }), null, "a feed-only show needs its feed");
  assert.deepEqual(cleanSubs({ not: "a list" }), []);
});

test("restored subscriptions can't start mass downloads: only shows this device agreed to, capped per check", async () => {
  const { planAutoDownloads, autoDlKey, autoDlKeys, AUTO_DL_PER_REFRESH } = await safety();
  const sub = (i, autoDl = 10) => ({ id: "f:s" + i, feed: `https://example.com/${i}.xml`, autoDl });
  const eps = (i, n) => Array.from({ length: n }, (_, k) => ({ id: `e:${i}-${k}`, podId: "f:s" + i, src: `https://cdn.example/${i}/${k}.mp3` }));
  const rows = Array.from({ length: 40 }, (_, i) => ({ sub: sub(i), tracks: eps(i, 500) }));
  // Fresh from a backup: nothing agreed on this device.
  assert.equal(planAutoDownloads(rows, []).length, 0);
  // After the Podcasts page was opened: everything agreed, still a few per check.
  const all = autoDlKeys(rows.map((r) => r.sub));
  const got = planAutoDownloads(rows, all);
  assert.equal(got.length, AUTO_DL_PER_REFRESH);
  assert.ok(AUTO_DL_PER_REFRESH <= 10);
  // One show agreed: at most its own setting.
  assert.equal(planAutoDownloads([{ sub: sub(1, 3), tracks: eps(1, 50) }], [autoDlKey(sub(1, 3))]).length, 3);
  // The agreement is for that feed and that setting: a backup can't swap them.
  assert.equal(planAutoDownloads([{ sub: { ...sub(1, 3), feed: "https://evil.example/x.xml" }, tracks: eps(1, 50) }], [autoDlKey(sub(1, 3))]).length, 0);
  assert.equal(planAutoDownloads([{ sub: sub(1, 10), tracks: eps(1, 50) }], [autoDlKey(sub(1, 3))]).length, 0);
  // Non-web episode addresses never download.
  assert.equal(planAutoDownloads([{ sub: sub(2, 3), tracks: [{ id: "e", src: "javascript:alert(1)" }, { id: "f", src: "blob:https://x/y" }] }], [autoDlKey(sub(2, 3))]).length, 0);
});

test("OPML import: http(s) feeds only, no duplicates, capped", async () => {
  const { subsFromOutlines, MAX_SUBS } = await safety();
  const hash = (s) => s.length.toString(36) + "x";
  const out = subsFromOutlines([
    { xmlUrl: "javascript:alert(1)", title: "a" }, { xmlUrl: "data:text/xml,<x/>" }, { xmlUrl: "file:///c:/x" }, { xmlUrl: "  " },
    { xmlUrl: "https://example.com/a.xml", title: "A", itunesId: "12345" }, { xmlUrl: "https://example.com/a.xml", title: "dupe" },
    { xmlUrl: "http://example.org/b.rss", text: "B", itunesId: "evil<id>" }, { xmlUrl: "https://have.example/c.xml" },
  ], { have: ["https://have.example/c.xml"], hash, now: 5 });
  assert.deepEqual(out.map((s) => [s.id, s.title, s.feed]), [["12345", "A", "https://example.com/a.xml"], ["f:" + hash("http://example.org/b.rss"), "B", "http://example.org/b.rss"]]);
  assert.ok(out.every((s) => !s.autoDl), "imports never auto-download");
  const many = Array.from({ length: MAX_SUBS * 3 }, (_, i) => ({ xmlUrl: `https://x.example/${i}.xml` }));
  assert.equal(subsFromOutlines(many, { hash: (s) => String(s.length) + s.split("/").pop().replace(/\D/g, "") }).length, MAX_SUBS);
});

test("feeds and transcripts are read with a size cap", async () => {
  const { readTextCapped, MAX_FEED_BYTES } = await safety();
  const endless = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(1 << 20).fill(0x61)); } });
  await assert.rejects(readTextCapped(new Response(endless), 5 << 20), /too big/);
  await assert.rejects(readTextCapped(new Response("x", { headers: { "content-length": String(MAX_FEED_BYTES + 1) } }), MAX_FEED_BYTES), /too big/);
  assert.equal(await readTextCapped(new Response("<rss>é</rss>"), 100), "<rss>é</rss>");
});

/* ------------------------------------------------------ radio / imports */
test("stations: names are text and every address is http(s)", async () => {
  const { cleanStation, httpUrl } = await safety();
  const s = cleanStation({ stationuuid: "u1", name: { html: "<img src=x onerror=alert(1)>" }, url: "javascript:alert(1)", url_resolved: "data:audio/mp3,xx",
    homepage: "javascript:alert(document.cookie)", favicon: "data:image/svg+xml,<svg onload=alert(1)>", tags: ["a"], bitrate: "1e99" });
  assert.equal(s.name, "Unnamed station");
  assert.equal(s.url, ""); assert.equal(s.url_resolved, ""); assert.equal(s.homepage, ""); assert.equal(s.favicon, "");
  assert.equal(s.tags, ""); assert.equal(s.bitrate, 1e5);
  const ok = cleanStation({ stationuuid: "9", name: " Jazz FM ", url: "http://stream.example:8000/live", homepage: "https://example.com/", favicon: "https://example.com/i.png" });
  assert.equal(ok.name, "Jazz FM"); assert.equal(ok.url_resolved, "http://stream.example:8000/live"); assert.equal(ok.homepage, "https://example.com/");
  assert.doesNotThrow(() => cleanStation(null));
  for (const bad of ["java\tscript:alert(1)", " javascript:x", "https:/x", "//x.com/a", "http://", 5, {}]) assert.equal(httpUrl(bad), "", String(bad));
});

test("imported JSON playlists: web tracks need an http(s) source; text stays text", async () => {
  const { cleanImportedTrack } = await safety();
  assert.equal(cleanImportedTrack({ id: "u:1", kind: "url", title: "x", src: "javascript:alert(1)" }), null);
  assert.equal(cleanImportedTrack({ id: "u:1", kind: "local", title: "x", src: "https://a/b.mp3" }), null);
  assert.equal(cleanImportedTrack({ id: "u:1", kind: "url", title: { html: "<b>" }, src: "https://a/b.mp3" }), null);
  const r = cleanImportedTrack({ id: "r:1", kind: "radio", title: "Station", station: { stationuuid: "1", name: "S", url: "https://s.example/live" }, art: "javascript:x" });
  assert.equal(r.src, "https://s.example/live"); assert.equal(r.art, undefined);
});

/* ------------------------------------------------- stored player settings */
test("stored speed / volume / limit / EQ are clamped to what the controls allow", async () => {
  const { cleanRate, cleanVolume, cleanCap, cleanEq } = await safety();
  for (const bad of ["abc", 100, -1, null, {}, NaN, Infinity]) { const r = cleanRate(bad); assert.ok(r >= 0.5 && r <= 3, String(bad)); }
  assert.equal(cleanRate(1.5), 1.5);
  assert.equal(cleanVolume("loud"), 0.9); assert.equal(cleanVolume(50), 1); assert.equal(cleanVolume(-2), 0); assert.equal(cleanVolume(0.42), 0.42);
  assert.equal(cleanCap(0.5), 0.5); assert.equal(cleanCap("0.4"), 0.4); assert.equal(cleanCap(5), 1); assert.equal(cleanCap("x"), 1); assert.equal(cleanCap(0), 1);
  const presets = { flat: {}, bass: {} };
  const e = cleanEq({ enabled: true, preset: "__proto__", gains: [1000, -1000, "x", null, 3] }, presets, 10);
  assert.equal(e.preset, "flat");
  assert.deepEqual(e.gains, [12, -12, 0, 0, 3, 0, 0, 0, 0, 0]);
  assert.deepEqual(cleanEq({ gains: "nope" }, presets).gains, new Array(10).fill(0));
  assert.equal(cleanEq({ preset: "custom" }, presets).preset, "custom");
});

test("stored metronome settings can't spin the scheduler forever", async () => {
  const { cleanMetronome } = await safety();
  // Before: a tempo of -1 (or 1e300) made spb <= 0 and `while (next < now)` never ended.
  for (const bpm of [-1, 0, 1e300, "fast", null]) {
    const m = cleanMetronome({ bpm, sub: 0, sig: { a: 1 }, vol: "loud" });
    const spb = 60 / m.bpm / m.sub;
    assert.ok(spb >= 60 / 300 / 4 && isFinite(spb), `bpm ${bpm}`);
    assert.equal(m.sig, "4/4"); assert.equal(m.vol, 0.8);
  }
  assert.deepEqual(cleanMetronome({ bpm: 120, sig: "6/8", sub: 3, vol: 0.5, accent: false }), { bpm: 120, sig: "6/8", sub: 3, vol: 0.5, accent: false });
});

test("a stored alarm with bad fields can't throw at start-up", async () => {
  const { cleanAlarm } = await safety();
  const a = cleanAlarm({ on: "yes", time: 7, days: "mon", source: { x: 1 }, fade: 1e9, snooze: -4 });
  assert.deepEqual(a, { on: false, time: "07:00", days: [], source: "resume", fade: 600, snooze: 1, snoozeUntil: 0 });
  const [hh, mm] = a.time.split(":").map(Number); // what nextFire() does
  assert.ok(hh === 7 && mm === 0);
  const ok = cleanAlarm({ on: true, time: "06:30", days: [1, 2, 9, "x"], source: "fav:1234-ab", fade: 120, snooze: 9, once: true });
  assert.deepEqual(ok, { on: true, time: "06:30", days: [1, 2], source: "fav:1234-ab", fade: 120, snooze: 9, snoozeUntil: 0, once: true });
});
