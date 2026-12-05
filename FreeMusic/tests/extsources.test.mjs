// Parsers and mappers for the extra sources: Audius tracks and the fyyd podcast
// directory. Fixture JSON only, no network.
// Run: node --test FreeMusic/tests/extsources.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { audiusHosts, audiusSearchUrl, audiusStreamUrl, audiusTrack, parseAudius, fyydSearchUrl, fyydShow, parseFyydSearch, parseFyydEpisodes, isFyydId, mergePodcasts, mergeTracks } from "../extsources.js";
import { cleanSub } from "../safety.js";

const au = (o = {}) => ({ id: "O6bw9pR", title: "Piano Fala", duration: 76, genre: "Experimental", mood: "Sentimental", tags: "", play_count: 5169, permalink: "/wn6/piano-fala",
  is_streamable: true, is_delete: false, is_unlisted: false, is_stream_gated: false, access: { stream: true, download: false }, parental_warning_type: null,
  artwork: { "150x150": "https://cdn.example/150.jpg", "480x480": "https://cdn.example/480.jpg" }, user: { name: "wn6", handle: "wn6" }, ...o });

test("audius: hosts come from the directory, with the discovery host as a fallback", () => {
  assert.deepEqual(audiusHosts({ data: ["https://a.example.com/", "http://insecure.example", "javascript:x", "https://api.audius.co"] }), ["https://a.example.com", "https://api.audius.co"]);
  assert.deepEqual(audiusHosts(null), ["https://api.audius.co"]);
  assert.deepEqual(audiusHosts({ data: "nope" }), ["https://api.audius.co"]);
});
test("audius: URLs carry the app name and escape the query", () => {
  const u = new URL(audiusSearchUrl("https://api.audius.co", "lo fi & chill", 5));
  assert.equal(u.pathname, "/v1/tracks/search");
  assert.equal(u.searchParams.get("query"), "lo fi & chill");
  assert.equal(u.searchParams.get("app_name"), "FreeCore");
  assert.equal(u.searchParams.get("limit"), "5");
  assert.equal(audiusStreamUrl("https://h.example", "abc"), "https://h.example/v1/tracks/abc/stream?app_name=FreeCore");
});
test("audius: a track maps to a FreeMusic track with a stream address", () => {
  const t = audiusTrack(au(), "https://h.example");
  assert.equal(t.id, "au:O6bw9pR");
  assert.equal(t.kind, "audius");
  assert.equal(t.title, "Piano Fala");
  assert.equal(t.artist, "wn6");
  assert.equal(t.album, "Audius");
  assert.equal(t.duration, 76);
  assert.equal(t.art, "https://cdn.example/480.jpg");
  assert.equal(t.src, "https://h.example/v1/tracks/O6bw9pR/stream?app_name=FreeCore");
  assert.equal(t.link, "https://audius.co/wn6/piano-fala");
});
test("audius: gated, unlisted, deleted, unstreamable and malformed tracks are dropped", () => {
  const json = { data: [au(), au({ id: "g", is_stream_gated: true }), au({ id: "u", is_unlisted: true }), au({ id: "d", is_delete: true }), au({ id: "n", is_streamable: false }),
    au({ id: "a", access: { stream: false } }), null, "x", {}, au({ id: "ok2", title: "Second" })] };
  assert.deepEqual(parseAudius(json).map((t) => t.id), ["au:O6bw9pR", "au:ok2"]);
  assert.deepEqual(parseAudius(null), []);
  assert.deepEqual(parseAudius({ data: "nope" }), []);
});
test("audius: art must be https, permalink must look like a path", () => {
  const t = audiusTrack(au({ artwork: { "480x480": "javascript:alert(1)" }, permalink: "//evil.example/x" }));
  assert.equal(t.art, "");
  assert.equal(t.link, "");
});
test("audius: explicit tracks are hidden in Clean mode, and titles are masked", () => {
  const json = { data: [au({ id: "e", parental_warning_type: "explicit" }), au({ id: "t", tags: "chill,nsfw" }), au({ id: "g", genre: "Adult" }), au({ id: "c", title: "what the fuck" }), au({ id: "f", parental_warning_type: "explicit_content_edited" })] };
  assert.deepEqual(parseAudius(json).map((t) => t.id), ["au:c", "au:f"]);
  assert.equal(parseAudius(json)[0].title, "what the f***");
});
test("audius: same title and artist from two sources count once", () => {
  const a = audiusTrack(au({ id: "1" })), b = audiusTrack(au({ id: "2" })), c = audiusTrack(au({ id: "3", title: "Other" }));
  assert.deepEqual(mergeTracks([a], [b, c]).map((t) => t.id), ["au:1", "au:3"]);
});

const fy = (o = {}) => ({ id: 91440, title: "The Sleepkeeper", author: "The SleepKeeper", xmlURL: "https://anchor.fm/s/1/podcast/rss", imgURL: "https://img.example/a.jpg", status: 200,
  episode_count: 40, lastpub: "2026-12-04T22:00:00+01:00", description: "Long, slow journeys through history.", ...o });

test("fyyd: a show maps to the podcast shape with a y: id and a source label", () => {
  const p = fyydShow(fy());
  assert.equal(p.id, "y:91440");
  assert.equal(p.feed, "https://anchor.fm/s/1/podcast/rss");
  assert.equal(p.via, "fyyd");
  assert.equal(p.count, 40);
  assert.ok(p.latest > 0);
  assert.ok(isFyydId(p.id));
  assert.ok(!isFyydId("f:abc") && !isFyydId("12345"));
});
test("fyyd: unsafe feed and artwork addresses are blanked", () => {
  const p = fyydShow(fy({ xmlURL: "javascript:alert(1)", imgURL: "http://img.example/a.jpg", layoutImageURL: "data:x", thumbImageURL: null }));
  assert.equal(p.feed, "");
  assert.equal(p.art, "");
  assert.equal(fyydShow({ title: "no id" }), null);
});
test("fyyd: search results skip broken shows and adult ones in Clean mode", () => {
  const json = { data: [fy(), fy({ id: 2, title: "Gone", status: 404 }), fy({ id: 3, title: "An adult podcast" }), fy({ id: 4, title: "shit happens" }), null] };
  const out = parseFyydSearch(json);
  assert.deepEqual(out.map((p) => p.id), ["y:91440", "y:4"]);
  assert.equal(out[1].title, "s*** happens");
  assert.deepEqual(parseFyydSearch(null), []);
  assert.equal(new URL(fyydSearchUrl("true crime", 10)).searchParams.get("title"), "true crime");
});
test("fyyd: episodes need an http(s) enclosure; text fields are plain", () => {
  const json = { data: { episodes: [
    { guid: "g1", title: "One", enclosure: "https://cdn.example/1.mp3", pubdate: "2026-12-04T22:00:00+01:00", duration: 7475, description: "<p>Hello <b>world</b></p>", imgURL: "https://i.example/1.jpg" },
    { guid: "g2", title: "No audio", enclosure: "javascript:x" }, { title: "Missing" }, { title: "Bare", enclosure: "http://cdn.example/b.mp3" }] } };
  const eps = parseFyydEpisodes(json);
  assert.equal(eps.length, 2);
  assert.equal(eps[0].desc, "Hello world");
  assert.equal(eps[0].duration, 7475);
  assert.equal(eps[1].guid, "http://cdn.example/b.mp3");
  assert.deepEqual(parseFyydEpisodes({}), []);
});
test("podcasts: the second directory only adds shows the first one lacks", () => {
  const apple = [{ id: "1", title: "Hardcore History", author: "Dan Carlin", feed: "https://feeds.example/hh" }];
  const extra = [fyydShow(fy({ id: 5, title: "Hardcore  History!", author: "dan carlin", xmlURL: "http://other.example/rss" })), fyydShow(fy({ id: 6, xmlURL: "http://feeds.example/hh", title: "Same feed" })), fyydShow(fy())];
  assert.deepEqual(mergePodcasts(apple, extra).map((p) => p.id), ["1", "y:91440"]);
  assert.deepEqual(mergePodcasts([], extra).length, 3 - 0);
});
test("subscriptions: fyyd shows survive the stored-subscription clean-up", () => {
  const c = cleanSub({ id: "y:91440", title: "The Sleepkeeper", author: "x", feed: "https://anchor.fm/rss", via: "fyyd" });
  assert.equal(c.id, "y:91440");
  assert.equal(c.via, "fyyd");
  assert.equal(cleanSub({ id: "y:abc", title: "bad" }), null);
});
