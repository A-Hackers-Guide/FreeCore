// FreeMessenger share cards from FreeMaps (msgcard.js): every card must pass
// core's validateCard, and its route must open the same place again when
// FreeMaps reads it (readPlaceRoute = core's router split + atView's parsing).
//   node --test tests/share-cards.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placeCard, meetCard, placeRoute, readPlaceRoute, placeFromLink } from "../msgcard.js";
import { validateCard, cardShareUrl, decodeCardParam, cardToText, CARD_LIMITS } from "../../core/messenger.js";

const C = (...cps) => String.fromCharCode(...cps);
const roundTrip = (card) => {
  assert.ok(card, "a card was built");
  assert.deepEqual(validateCard(card), card, "the card is already clean");
  const back = readPlaceRoute(card.route);
  assert.ok(back, "route parses: " + card.route);
  assert.equal(back.lat, card.data.lat);
  assert.equal(back.lon, card.data.lon);
  // What travels in the link also survives the messenger's ?share=&card= URL.
  const q = new URLSearchParams(cardShareUrl(card).split("?")[1]);
  assert.deepEqual(decodeCardParam(q.get("card")), card);
  return back;
};

test("a place card opens the same place (name, position, zoom, OSM id)", () => {
  const c = placeCard({ name: "Big Ben", address: "Westminster, London", lat: 51.500729, lon: -0.124625, z: 17.4, osm: "W123456" });
  assert.equal(c.app, "maps");
  assert.equal(c.kind, "place");
  assert.equal(c.title, "Big Ben");
  assert.equal(c.subtitle, "Westminster, London");
  assert.equal(c.route, "#/@51.500729,-0.124625,17z?q=Big%20Ben&osm=W123456");
  assert.deepEqual(c.data, { lat: 51.500729, lon: -0.124625 });
  const back = roundTrip(c);
  assert.deepEqual({ q: back.q, osm: back.osm, z: back.z }, { q: "Big Ben", osm: "W123456", z: 17 });
  assert.match(cardToText(c), /^Big Ben · Westminster, London\nOpen in FreeMaps: https:\/\/.+\/FreeCore\/FreeMaps\/#\/@51\.500729/);
});

test("Meet here: same card shape, titled \"Meet here\"", () => {
  const c = meetCard({ lat: -33.8688, lon: 151.2093, z: 16 });
  assert.equal(c.title, "Meet here");
  assert.equal(c.kind, "place");
  assert.equal(c.subtitle, "-33.86880, 151.20930");
  assert.equal(roundTrip(c).q, "Meet here");
  assert.equal(meetCard({ lat: 1, lon: 2, near: "Main St 1" }).subtitle, "Main St 1");
});

test("bad OSM references and zooms are dropped or clamped, never passed through", () => {
  for (const osm of ["X1", "N0", "N1&q=evil", "W1/../x", 5, null, "N" + "9".repeat(20)]) {
    const c = placeCard({ name: "A", lat: 1, lon: 2, osm });
    assert.ok(!c.route.includes("osm="), String(osm));
    assert.equal(roundTrip(c).osm, null);
  }
  for (const [z, want] of [[0, 1], [99, 20], [NaN, 17], ["7", 7], [undefined, 17], [-5, 1]]) assert.equal(roundTrip(placeCard({ name: "A", lat: 1, lon: 2, z })).z, want, String(z));
});

test("unusable coordinates give no card", () => {
  for (const [lat, lon] of [[NaN, 0], [0, NaN], [Infinity, 0], [91, 0], [0, 181], [-90.0001, 0], ["51.5abc", 0], [null, 0], [undefined, undefined], [{}, []], ["", ""], [1e400, 0]]) {
    assert.equal(placeCard({ name: "X", lat, lon }), null, `${lat},${lon}`);
    assert.equal(meetCard({ lat, lon }), null, `${lat},${lon}`);
    assert.equal(placeRoute({ lat, lon, name: "X" }), null);
  }
  assert.ok(placeCard({ name: "edge", lat: -90, lon: 180 }));
  assert.ok(placeCard({ name: "string coords", lat: "48.8566", lon: "2.3522" }));
});

test("hostile names stay text, and the route still opens the place", () => {
  const names = [
    "<img src=x onerror=alert(1)>", "<script>alert(1)</script>Café", "\"><svg/onload=alert(1)>", "a&osm=N1#/evil?x=1", "100% legit %zz %E0%A4",
    "javascript:alert(1)", "Data: Centre", "JaVa ScRiPt :alert(1)", "http://evil.example/", "C:\\Windows\\x", "back\\slash",
    "Line1\nLine2\r\tTab", "evil" + C(0x202e) + "gnp.exe", C(0x200b, 0x2066) + "hidden", "+plus+ and space", "Ünïcødé 東京 😀👨‍👩‍👧",
    { toString: () => "x" }, ["arr"], 42, "", "   ",
  ];
  for (const name of names) {
    const c = placeCard({ name, address: name, lat: 48.8566, lon: 2.3522 });
    const back = roundTrip(c);
    assert.ok(!/[\x00-\x1f\u202a-\u202e\u2066-\u2069\u200b]/.test(c.title + (c.subtitle || "") + back.q), JSON.stringify(name));
    // The route's name is the title (or, for names that read like an address or a script, the title without ":" and "\").
    assert.ok(back.q === c.title || back.q === c.title.replace(/[:\\]+/g, " ").replace(/\s+/g, " ").trim(), `${JSON.stringify(c.title)} vs ${JSON.stringify(back.q)}`);
    assert.ok(!back.osm, "no OSM id injected through the name");
  }
  assert.equal(placeCard({ name: { toString: () => "x" }, lat: 1, lon: 1 }).title, "Place");
  assert.equal(roundTrip(placeCard({ name: "a&osm=N1#/evil?x=1", lat: 1, lon: 1 })).q, "a&osm=N1#/evil?x=1");
});

test("huge names: title, subtitle and route are capped, emoji are never split", () => {
  for (const name of ["x".repeat(200000), "😀".repeat(5000), "東".repeat(3000), "%".repeat(3000), ("Data: " + "é".repeat(50)).repeat(40)]) {
    const c = placeCard({ name, address: name, lat: 10, lon: 20, osm: "N42" });
    const back = roundTrip(c);
    assert.ok(Array.from(c.title).length <= CARD_LIMITS.title);
    assert.ok(Array.from(c.subtitle).length <= CARD_LIMITS.subtitle);
    assert.ok(c.route.length <= CARD_LIMITS.route);
    assert.ok(JSON.stringify(c).length <= CARD_LIMITS.json);
    assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(back.q), "no broken surrogate in the route name");
    assert.ok(back.q.length > 0 && back.osm === "N42");
  }
});

test("fuzz: whatever comes out is a valid card whose route opens its own position", () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const bits = ["a", " ", ":", "/", "\\", "%", "&", "=", "?", "#", "<", ">", "\"", "'", "data", "javascript", "://", C(0x202e), C(0), "\n", "é", "😀", "+", "@", ","];
  for (let i = 0; i < 3000; i++) {
    const name = Array.from({ length: rnd(60) }, () => bits[rnd(bits.length)]).join("");
    const lat = (rnd(18001) - 9000) / 100, lon = (rnd(36001) - 18000) / 100;
    const c = rnd(4) ? placeCard({ name, address: name, lat, lon, z: rnd(25) }) : meetCard({ lat, lon, z: rnd(25), near: name });
    const back = roundTrip(c);
    assert.equal(back.lat, +lat.toFixed(6));
    assert.equal(back.lon, +lon.toFixed(6));
  }
});

test("atView reads links through placeFromLink (the parser these tests use)", () => {
  const src = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(src, /placeFromLink\(params\.at, query\)/);
  assert.equal(placeFromLink("@1,2,15z", { q: "x", osm: "N5" }).osm, "N5");
  assert.equal(placeFromLink("@91,2", {}), null);
  assert.equal(readPlaceRoute("#/@1,2/extra"), null);
  assert.equal(readPlaceRoute("javascript:1"), null);
});
