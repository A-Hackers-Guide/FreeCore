// FreeMessenger share cards from FreeMusic (msgcard.js): every card passes
// core's validateCard, its route opens the same station / album / playlist
// when FreeMusic's router reads it, and hostile input can't get through.
//   node --test tests/share-cards.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { stationCard, albumCard, trackCard, playlistCard, readMusicRoute } from "../msgcard.js";
import { unpackShare, fromShareRef } from "../formats.js";
import { validateCard, cardShareUrl, decodeCardParam, CARD_LIMITS } from "../../core/messenger.js";

const C = (...cps) => String.fromCharCode(...cps);
const UUID = "96062a7b-0601-11e8-ae97-52543be04c81";
const valid = (card) => {
  assert.ok(card, "a card was built");
  assert.deepEqual(validateCard(card), card, "the card is already clean");
  assert.equal(card.app, "music");
  const q = new URLSearchParams(cardShareUrl(card).split("?")[1]);
  assert.deepEqual(decodeCardParam(q.get("card")), card, "survives the messenger's ?share=&card= URL");
  assert.ok(JSON.stringify(card).length <= CARD_LIMITS.json && card.route.length <= CARD_LIMITS.route);
  return readMusicRoute(card.route);
};
const song = (i, extra = {}) => ({ id: "a:x/" + i, kind: "archive", ident: "gd1977-05-08", file: `d1t${String(i).padStart(2, "0")}.mp3`, title: "Song " + i, artist: "Grateful Dead", album: "Cornell 77", duration: 300 + i, ...extra });

test("station card: subtitle from country and tags, route opens the station", () => {
  const c = stationCard({ stationuuid: UUID.toUpperCase(), name: "Jazz FM", country: "United Kingdom", tags: "jazz, smooth jazz,soul,extra" });
  assert.equal(c.kind, "station");
  assert.equal(c.title, "Jazz FM");
  assert.equal(c.subtitle, "United Kingdom · jazz, smooth jazz, soul");
  assert.equal(c.route, "#/radio/station/" + UUID);
  assert.deepEqual(valid(c), { page: "station", id: UUID });
  assert.equal(stationCard({ stationuuid: UUID, name: "" }).title, "Radio station");
  assert.equal(stationCard({ stationuuid: UUID, name: "X" }).subtitle, "Live radio");
});

test("now playing: station, album song, audiobook, podcast; none for your own files", () => {
  const radio = { kind: "radio", uuid: UUID, title: "Jazz FM", station: { stationuuid: UUID, name: "Jazz FM", country: "Japan", tags: "jazz" } };
  assert.deepEqual(valid(trackCard(radio)), { page: "station", id: UUID });
  assert.equal(trackCard(radio).kind, "station");
  assert.equal(trackCard({ kind: "radio", uuid: UUID, title: "No station object" }).title, "No station object");
  const s = trackCard(song(3));
  assert.equal(s.kind, "song");
  assert.equal(s.subtitle, "Grateful Dead · Cornell 77");
  assert.deepEqual(valid(s), { page: "album", id: "gd1977-05-08" });
  assert.deepEqual(valid(trackCard({ kind: "book", ident: "alice_librivox", title: "Chapter 1", album: "Alice", artist: "Lewis Carroll" })), { page: "book", id: "alice_librivox" });
  assert.deepEqual(valid(trackCard({ kind: "podcast", podId: "pc12345", title: "Ep 1", album: "Show" })), { page: "podcast", id: "pc12345" });
  for (const t of [{ kind: "local", title: "My demo", fileId: 1 }, { kind: "url", title: "Stream", src: "https://x.example/s" }, { kind: "url", src: "blob:x" },
    { kind: "podcast", podId: "https://evil.example/feed", title: "x" }, { kind: "archive", ident: "../x", title: "x" }, null, undefined, 5, "radio"])
    assert.equal(trackCard(t), null, JSON.stringify(t));
});

test("online album: kind song, route #/album/<id>", () => {
  const c = albumCard({ id: "gd1977-05-08.sbd.hicks", title: "Live at Cornell", creator: "Grateful Dead", year: "1977" });
  assert.equal(c.kind, "song");
  assert.equal(c.subtitle, "Grateful Dead · 1977");
  assert.deepEqual(valid(c), { page: "album", id: "gd1977-05-08.sbd.hicks" });
});

test("hostile ids are refused, hostile names stay text", () => {
  for (const id of ["../../etc", "javascript:alert(1)", "x/y", "a b", "", "x".repeat(121), "%2e%2e", null, 7, { toString: () => UUID }]) {
    assert.equal(albumCard({ id, title: "x" }), null, String(id));
    assert.equal(stationCard({ stationuuid: id, name: "x" }), null, String(id));
  }
  for (const id of [UUID + "x", UUID.replace(/-/g, ""), "javascript:96062a7b-0601-11e8-ae97", " " + UUID]) assert.equal(stationCard({ stationuuid: id }), null, id);
  for (const name of ["<img src=x onerror=alert(1)>", "Line\nbreak" + C(0x202e) + "evil", C(0x200b), "data:text/html,<script>", "x".repeat(100000), "😀".repeat(500)]) {
    for (const c of [stationCard({ stationuuid: UUID, name, country: name, tags: name }), albumCard({ id: "abc", title: name, creator: name }), trackCard(song(1, { title: name, artist: name }))]) {
      valid(c);
      assert.ok(!/[\x00-\x1f\u202a-\u202e\u200b]/.test(c.title + (c.subtitle || "")));
      assert.ok(Array.from(c.title).length <= CARD_LIMITS.title && !/[\uD800-\uDBFF]$/.test(c.title));
    }
  }
  assert.equal(stationCard({ stationuuid: UUID, name: { style: "background:url(https://evil.example)" } }).title, "Radio station");
});

test("playlist card: packed in the route, opens the same list (first songs that fit)", async () => {
  // Different albums and titles (identical rows would compress into one link).
  const word = (i) => (i * 2654435761 >>> 0).toString(36);
  const tracks = Array.from({ length: 40 }, (_, i) => song(i + 1, { ident: "album-" + word(i), title: "Song " + word(i + 99) }));
  const r = await playlistCard("Road trip", tracks);
  assert.ok(r.card && r.shared >= 1 && r.shared < 40, "some, not all, of 40 songs fit: " + r.shared);
  assert.equal(r.total, 40);
  assert.equal(r.skipped, 0);
  assert.equal(r.card.kind, "playlist");
  assert.equal(r.card.subtitle, `First ${r.shared} of 40 songs`);
  assert.equal(r.card.data.songs, r.shared);
  const back = valid(r.card);
  assert.equal(back.page, "shared");
  const data = await unpackShare(back.d);
  assert.equal(data.n, "Road trip");
  assert.equal(data.t.length, r.shared);
  data.t.map(fromShareRef).forEach((t, i) => { assert.equal(t.ident, tracks[i].ident); assert.equal(t.file, tracks[i].file); assert.equal(t.title, tracks[i].title); });
  // One more song would not have fitted.
  const { packShare } = await import("../formats.js");
  const more = await playlistCard("Road trip", tracks.slice(0, r.shared + 1));
  assert.equal(more.shared, r.shared);
  void packShare;
});

test("short playlists fit whole; stations come back by id; own files are left out", async () => {
  const list = [song(1), { kind: "local", title: "My demo" }, { kind: "radio", uuid: UUID, title: "Jazz FM", art: "https://x.example/a.png" }];
  const r = await playlistCard("Mix", list);
  assert.equal(r.shared, 2);
  assert.equal(r.skipped, 1);
  assert.equal(r.card.subtitle, "2 items");
  const data = await unpackShare(valid(r.card).d);
  const back = data.t.map(fromShareRef);
  assert.equal(back[0].file, "d1t01.mp3");
  assert.equal(back[1].uuid, UUID);
  assert.equal(back[1].needsLookup, true);
  assert.equal(back[1].art, "", "station art is looked up again, not carried in the card");
  for (const l of [[], [{ kind: "local", title: "x" }], null, "x", [null, 5, {}]]) assert.equal((await playlistCard("x", l)).card, null);
});

test("hostile playlist names and huge lists still give a valid, bounded card", async () => {
  for (const name of ["<script>alert(1)</script>", "x".repeat(200000), "😀".repeat(3000), "javascript:alert(1)", C(0, 0x202e) + "evil", "", { toString: () => "x" }]) {
    const r = await playlistCard(name, Array.from({ length: 500 }, (_, i) => song(i, { title: "<b>" + "t".repeat(400) + "</b>" })));
    const back = valid(r.card);
    const data = await unpackShare(back.d);
    assert.equal(data.t.length, r.shared);
    assert.ok(typeof data.n === "string" && data.n.length > 0);
    assert.ok(!/[\x00-\x1f\u202e]/.test(r.card.title));
  }
});

test("routes the router doesn't know are not read as music pages", () => {
  for (const r of ["#/radio/station/a/b", "#/album/", "javascript:x", "#/sharedx?d=1", null]) assert.equal(readMusicRoute(r), null, String(r));
});
