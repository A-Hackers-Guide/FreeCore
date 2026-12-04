// FreeMessenger share card from FreeWeather (msgcard.js) and the hash form of
// the launch link it uses (safe.js parseHashLaunch / keepPickParams):
// every card passes core's validateCard, its route opens the same spot again,
// and hostile input can't get through.
//   node --test tests/share-cards.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weatherCard, weatherRoute } from "../msgcard.js";
import { parseHashLaunch, parseLaunch, keepPickParams } from "../safe.js";
import { validateCard, cardShareUrl, decodeCardParam, CARD_LIMITS } from "../../core/messenger.js";

const C = (...cps) => String.fromCharCode(...cps);
const roundTrip = (card) => {
  assert.ok(card, "a card was built");
  assert.deepEqual(validateCard(card), card, "the card is already clean");
  assert.equal(card.app, "weather");
  assert.equal(card.kind, "weather");
  const q = new URLSearchParams(cardShareUrl(card).split("?")[1]);
  assert.deepEqual(decodeCardParam(q.get("card")), card);
  const r = parseHashLaunch(card.route);
  assert.ok(r && r.place, "route opens a place: " + card.route);
  return r.place;
};
const london = { name: "London", lat: 51.5085, lon: -0.1257 };

test("weather card: name, now, today; route opens the same place", () => {
  const c = weatherCard(london, { temp: 12.34, code: 3, summary: "12°C · Overcast · H 15°C · L 8°C" });
  assert.equal(c.title, "London");
  assert.equal(c.subtitle, "12°C · Overcast · H 15°C · L 8°C");
  assert.equal(c.route, "#/?lat=51.5085&lon=-0.1257&name=London");
  assert.deepEqual(c.data, { temp: 12.3, code: 3 });
  assert.deepEqual(roundTrip(c), { lat: 51.5085, lon: -0.1257, name: "London" });
  // The hash form reads exactly like the old ?lat=&lon=&name= form.
  assert.deepEqual(parseHashLaunch(c.route), parseLaunch(c.route.slice(2)));
});

test("odd forecast numbers are dropped or clamped, never NaN", () => {
  assert.equal(weatherCard(london, { temp: NaN, code: "x" }).data, undefined);
  assert.deepEqual(weatherCard(london, { temp: 1e9, code: -4 }).data, { temp: 70, code: 0 });
  assert.deepEqual(weatherCard(london, { temp: "-3.26", code: "61" }).data, { temp: -3.3, code: 61 });
  assert.equal(weatherCard(london).subtitle, undefined);
});

test("unusable coordinates give no card and no place", () => {
  for (const [lat, lon] of [[NaN, 0], [0, NaN], [Infinity, 1], [91, 0], [0, 541], [null, 0], ["1e3", 0], ["51.5abc", 0], [{}, []], ["", ""]]) {
    assert.equal(weatherCard({ name: "X", lat, lon }), null, `${lat},${lon}`);
    assert.equal(weatherRoute({ lat, lon }), null);
  }
  for (const h of ["#/?lat=NaN&lon=0", "#/?lat=91&lon=0", "#/?lat=1", "#/?lon=1", "#/?lat=1e2&lon=0", "#/?lat=0x10&lon=1", "#/?lat= &lon= "]) assert.equal(parseHashLaunch(h), null, h);
  assert.deepEqual(parseHashLaunch("#/?lat=10&lon=190&name=x").place, { lat: 10, lon: -170, name: "x" }, "date-line longitudes are folded back, like ?lon=");
});

test("only the Today route's query is a launch link", () => {
  for (const h of ["#/radar?lat=1&lon=2", "#/day/1?lat=1&lon=2", "#//?lat=1&lon=2", "#/?q=", "#/?name=London", "#/", "", "lat=1&lon=2", null, 5, "#/?" + "a".repeat(5000)]) assert.equal(parseHashLaunch(h), null, String(h).slice(0, 40));
  assert.ok(parseHashLaunch("#?lat=1&lon=2"));
  assert.ok(parseHashLaunch("#/?lat=1&lon=2"));
});

test("hostile names stay text; routes stay valid and bounded", () => {
  const names = ["<img src=x onerror=alert(1)>", "\"><script>alert(1)</script>", "a&lat=0&lon=0&name=evil", "javascript:alert(1)", "Data: Bay", "http://evil.example",
    "x\\y", "Line\nBreak\t" + C(0x202e) + "gnp", C(0x200b, 0x2066), "100% %zz", "😀".repeat(2000), "x".repeat(100000), "東京", "", { style: "background:url(https://evil.example)" }, 42];
  for (const name of names) {
    const c = weatherCard({ name, lat: 35.6762, lon: 139.6503 }, { summary: name });
    const p = roundTrip(c);
    assert.equal(p.lat, 35.6762);
    assert.equal(p.lon, 139.6503, "coordinates can't be overridden through the name");
    assert.ok(c.route.length <= CARD_LIMITS.route && JSON.stringify(c).length <= CARD_LIMITS.json);
    assert.ok(!/[\x00-\x1f\u202a-\u202e\u2066-\u2069\u200b]/.test(c.title + (c.subtitle || "") + p.name));
    assert.ok(!/[\uD800-\uDBFF]$/.test(p.name), "no broken emoji");
    assert.ok(typeof p.name === "string" && p.name.length <= 120);
  }
  assert.equal(weatherCard({ name: { style: "x" }, lat: 1, lon: 2 }).title, "1.00, 2.00");
  assert.equal(roundTrip(weatherCard({ name: "a&lat=0&lon=0&name=evil", lat: 1, lon: 2 })).name, "a&lat=0&lon=0&name=evil");
  assert.equal(roundTrip(weatherCard({ name: "Data: Bay", lat: 1, lon: 2 })).name, "Data Bay");
});

test("fuzz: cards are valid and open their own position", () => {
  let seed = 3;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const bits = ["a", " ", ":", "/", "\\", "%", "&", "=", "?", "#", "<", "data", "javascript", "://", C(0x202e), C(0), "\n", "é", "😀", "+"];
  for (let i = 0; i < 2000; i++) {
    const name = Array.from({ length: rnd(50) }, () => bits[rnd(bits.length)]).join("");
    const lat = (rnd(18001) - 9000) / 100, lon = (rnd(36001) - 18000) / 100;
    const p = roundTrip(weatherCard({ name, lat, lon }, { temp: rnd(80) - 30, code: rnd(100), summary: name }));
    assert.equal(p.lat, +lat.toFixed(4));
    assert.equal(p.lon, +lon.toFixed(4) || 0);
  }
});

test("pick parameters survive the launch link being cleared", () => {
  const pid = "abcDEF0123456789_-xy";
  assert.equal(keepPickParams(`?lat=1&lon=2&pick=1&return=messenger&pid=${pid}`), `?pick=1&return=messenger&pid=${pid}`);
  for (const s of ["?lat=1&lon=2", "?pick=1&return=other&pid=" + pid, "?pick=2&return=messenger&pid=" + pid, "?pick=1&return=messenger&pid=short", "?pick=1&return=messenger&pid=" + pid + "%3Cx", "", null])
    assert.equal(keepPickParams(s), "", String(s));
  // app.js: the launch handler keeps them and reads the hash form; boot() (which captures pick mode) runs before it.
  const src = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(src, /keepPickParams\(location\.search\)/);
  assert.match(src, /parseHashLaunch\(location\.hash\)/);
  assert.ok(src.indexOf('boot("weather")') < src.indexOf("await handleLaunch()"));
});
