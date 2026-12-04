// FreeMessenger cards for FreeVideo (cards.js): every card passes core's
// validateCard, routes round-trip back to the same item / time, only public
// sources can be sent, profile source limits are respected, and the receiving
// side's ?at= check refuses hostile values.
// Run: node --test tests/share-cards.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCard, cleanRoute, CARD_LIMITS } from "../../core/messenger.js";
import { videoCard, watchCard, cardBlocked, syncedAt, CARD_SOURCES, SYNC_AHEAD_MS, SYNC_LATE_MS } from "../cards.js";
import { routeSource } from "../allow.js";
import { peerPath } from "../safe.js";

const all = undefined; // a profile with no source limit
const kids = { id: "k", kids: true, sources: ["nasa"] };
const items = [
  { source: "archive", id: "night_of_the_living_dead", title: "Night of the Living Dead", sub: "1968 · George A. Romero" },
  { source: "nasa", id: "KSC-20230101-MH-ABC01-0001", title: "Launch" },
  { source: "commons", id: "Big Buck Bunny (2008).webm", title: "Big Buck Bunny" },
  { source: "peertube", id: "https~framatube.org~9c9de5e8-0a1e-484a-b099-e80766180a6d", title: "What is PeerTube?" },
  { source: "loc", id: "00694112", title: "The great train robbery" },
  { source: "archive", id: "x", ep: "part 2/ep%1?&=#.mp4", title: "Episodes" },
  { source: "commons", id: "Ünïcödé 東京 😀.ogv", title: "Ünïcödé" },
];

// Parse a route the way the app's router does: path segments, then ?query.
function parse(route) {
  const [path, qs = ""] = route.slice(1).split("?");
  const seg = path.split("/").slice(1).map(decodeURIComponent);
  return { seg, q: Object.fromEntries(new URLSearchParams(qs)) };
}

test("video cards validate and route back to the same item", () => {
  for (const it of items) {
    const c = videoCard(it, all);
    assert.ok(c, "no card for " + it.id);
    assert.deepEqual(validateCard(c), c, "card is not already clean: " + it.id);
    assert.equal(c.app, "video");
    assert.equal(c.kind, "video");
    assert.equal(cleanRoute(c.route), c.route);
    const { seg } = parse(c.route);
    assert.deepEqual(seg, ["item", it.source, it.id]);
    assert.equal(routeSource(c.route), it.source, "allow.js sees the same source");
  }
});

test("a video card with a start time opens the player there", () => {
  const c = videoCard(items[0], all, 754.9);
  assert.deepEqual(validateCard(c), c);
  const { seg, q } = parse(c.route);
  assert.deepEqual(seg, ["watch", "archive", items[0].id]);
  assert.equal(q.t, "754");
  assert.match(c.subtitle, /from 12:34$/);
  const ep = videoCard(items[5], all, 61);
  assert.equal(parse(ep.route).q.ep, items[5].ep, "episode survives the round trip");
});

test("watch cards: synced start link with t and at; the live session accepts the route too", () => {
  const at = Date.UTC(2026, 11, 4, 20, 0, 0);
  for (const it of items) {
    const c = watchCard(it, 3723.6, at, all);
    assert.ok(c, it.id);
    assert.deepEqual(validateCard(c), c);
    assert.equal(c.kind, "watch");
    assert.equal(c.data.at, at);
    assert.equal(c.data.t, 3723);
    const { seg, q } = parse(c.route);
    assert.deepEqual(seg, ["watch", it.source, it.id]);
    assert.equal(q.t, "3723");
    assert.equal(q.at, String(at));
    assert.equal(q.ep, it.ep);
    assert.equal(syncedAt(q.at, at + 1000), at, "receiving side accepts its own link");
    assert.equal(peerPath(c.route.slice(1)), c.route.slice(1));
  }
  assert.match(watchCard(items[0], 0, at, all).subtitle, /^Starts at \d\d:\d\d$/);
});

test("local files, media server, streams and channels can't be cards", () => {
  for (const source of ["local", "jellyfin", "stream", "channel", "", "evil", "__proto__", null]) {
    const it = { source, id: "abc", title: "x" };
    assert.equal(videoCard(it, all), null, String(source));
    assert.equal(watchCard(it, 10, Date.now(), all), null, String(source));
    assert.ok(cardBlocked(it, all));
  }
  assert.deepEqual(CARD_SOURCES, ["archive", "nasa", "commons", "peertube", "loc"]);
});

test("per-profile allowed sources are respected", () => {
  assert.ok(videoCard({ source: "nasa", id: "a", title: "x" }, kids));
  assert.equal(videoCard({ source: "archive", id: "a", title: "x" }, kids), null);
  assert.equal(watchCard({ source: "peertube", id: "a", title: "x" }, 0, Date.now(), kids), null);
  assert.match(cardBlocked({ source: "archive", id: "a" }, kids), /profile/);
  assert.equal(videoCard({ source: "nasa", id: "a", title: "x" }, { sources: [] }), null, "no sources = nothing to send");
});

test("hostile ids and titles never make an unsafe card", () => {
  const evil = ["javascript:alert(1)", "x\" onmouseover=\"alert(1)", "../../FreeMessenger/", "//evil.example/x", "a\u0000b", "a\nb", "a\u202eb",
    "data:text/html,<script>alert(1)</script>", "https://evil.example/", "%E0%A4%A", "x".repeat(5000), "", 42, null, {}, ["a"]];
  for (const id of evil) {
    for (const source of CARD_SOURCES) {
      for (const c of [videoCard({ source, id, title: "t" }, all), watchCard({ source, id, title: "t", ep: id }, 5, Date.now(), all)]) {
        if (!c) continue;
        assert.deepEqual(validateCard(c), c);
        assert.ok(c.route.length <= CARD_LIMITS.route);
        const { seg } = parse(c.route);
        assert.equal(seg[2], id, "the id is kept as data, never as a path: " + JSON.stringify(id));
        assert.equal(seg.length, 3);
      }
    }
  }
  const t = videoCard({ source: "nasa", id: "a", title: "<img src=x onerror=alert(1)>\n" + "\u202e".repeat(3) + "😀".repeat(300), sub: "\u0007bell" }, all);
  assert.ok(Array.from(t.title).length <= CARD_LIMITS.title && !/[\n\u202e]/.test(t.title));
  assert.equal(t.subtitle, "bell");
  assert.ok(videoCard({ source: "nasa", id: "a" }, all).title, "an untitled item still gets a title");
  for (const [tt, at] of [[NaN, Date.now()], [-5, Date.now()], [1e20, Date.now()], [5, NaN], [5, 0], [5, -1], [5, "soon"], [5, Infinity]]) {
    const c = watchCard({ source: "nasa", id: "a", title: "x" }, tt, at, all);
    if (c) { assert.ok(c.data.t >= 0 && c.data.t <= 1e7); assert.ok(c.data.at > 0); }
  }
  assert.equal(watchCard({ source: "nasa", id: "a", title: "x" }, 5, NaN, all), null);
  assert.equal(watchCard({ source: "nasa", id: "a", title: "x" }, 5, 0, all), null);
});

test("syncedAt: only a plain epoch-ms time in a sane window", () => {
  const now = 1_800_000_000_000;
  assert.equal(syncedAt(String(now + 60e3), now), now + 60e3);
  assert.equal(syncedAt(now - 3600e3, now), now - 3600e3, "a late joiner catches up");
  assert.equal(syncedAt(String(now + SYNC_AHEAD_MS + 1), now), 0, "too far ahead");
  assert.equal(syncedAt(String(now - SYNC_LATE_MS - 1), now), 0, "too old");
  for (const v of ["", " ", "abc", "1e13", "0x1A2B3C4D5E6F", "-1800000000000", "1800000000000.5", " 1800000000000", "1800000000000 ", "+1800000000000",
    "18000000000000000000", "Infinity", "NaN", null, undefined, {}, [now], true, "0", "1", "9".repeat(400)])
    assert.equal(syncedAt(v, now), 0, JSON.stringify(v));
});

test("an id core's route check refuses (looks like a scheme) gives no card instead of throwing", () => {
  for (const id of ["Metadata: a talk.webm", "notes file:x.ogv", "x://y"]) {
    assert.equal(videoCard({ source: "commons", id, title: "x" }, all), null, id);
    assert.equal(watchCard({ source: "commons", id, title: "x" }, 1, Date.now(), all), null, id);
  }
});

test("huge or control-heavy titles are cleaned before core's 4 KB raw limit", () => {
  for (const title of ["x".repeat(100000), "\u0000".repeat(5000) + "ok", "‮".repeat(3000) + "ok"]) {
    const c = videoCard({ source: "nasa", id: "a", title, sub: title }, all);
    assert.ok(c);
    assert.deepEqual(validateCard(c), c);
    const w = watchCard({ source: "nasa", id: "a", title }, 1, Date.now(), all);
    assert.deepEqual(validateCard(w), w);
  }
});
