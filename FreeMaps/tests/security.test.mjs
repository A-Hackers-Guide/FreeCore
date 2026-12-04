// Security tests for FreeMaps (audit 2026-12): hostile files, links, map data,
// API answers and restored backups. Run:  node --test tests/security.test.mjs
// The parser, opening-hours, list-link, route, voice and sw.js tests failed
// before the fixes (a hang, an uncaught throw, markup or a remote URL getting
// through); the safe.js tests cover helpers that replaced inline code at the
// call sites (app.js, data.js, draw.js, services.js...), which can't run in node.
// "ordinary files" tests are regression checks that pass before and after.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { parseGPX, parseKML, parseGeoJSON, formatHours, parseLatLon, MAX_IMPORT_POINTS } from "../geo.js";
import { ohState, ohWeek, ohStatusText, parseOH } from "../oh.js";
import { parseWaypointsXML } from "../placesio.js";
import { decodeList, b64urlEncode, UNPACKED_MAX } from "../listshare.js";
import { normalizeRoute } from "../routemodel.js";
import { Voice } from "../nav.js";
import { elements, xmlText } from "../xmlscan.js";
import {
  text, plainText, latLon, latLonPair, parseAtPath, zoomLevel, osmRef, parseGeoParam, webHref, httpUrl, telHref, phoneList, mailHref,
  wikipediaRef, wikiLang, wikidataHref, hexColor, gtfsColor, ownKey, cleanTags, cleanPlace, cleanList, cleanTrack, cleanPoints, cleanDrawDoc,
  cleanStored, photoBlob, MAX_TRACK_POINTS,
} from "../safe.js";

// Runs fn, fails if it throws or takes longer than ms (quadratic parsers used to hang).
const fast = (ms, fn) => {
  const t0 = performance.now();
  const r = fn();
  const dt = performance.now() - t0;
  assert.ok(dt < ms, `took ${dt.toFixed(0)} ms (limit ${ms})`);
  return r;
};

/* ------------------------------------------------ GPX / KML / GeoJSON */

test("GPX: an out-of-range character reference doesn't throw", () => {
  const r = parseGPX('<gpx><metadata><name>A &#99999999; &#xD800; &amp;lt;B</name></metadata><wpt lat="1" lon="2"><name>&#x110000;W&#65;</name></wpt></gpx>');
  assert.equal(r.name.replace(/\s+/g, " "), "A &lt;B"); // decoded once ("&amp;lt;" stays "&lt;"), bad references dropped
  assert.equal(r.waypoints[0].name, "WA");
});

test("GPX: thousands of unclosed tags parse in linear time", () => {
  fast(1500, () => parseGPX("<gpx>" + "<trk><name>x</name>".repeat(20000)));
  fast(1500, () => parseGPX("<gpx><trk><trkseg>" + '<trkpt lat="1" lon="1">'.repeat(40000) + "</trkseg></trk>"));
  fast(1500, () => parseGPX("<gpx>" + "<trk ".repeat(50000)));
  fast(1500, () => parseGPX("<gpx>" + '<wpt lat="1" lon="1">'.repeat(40000)));
});

test("GPX: entity tricks are never expanded", () => {
  const bomb = `<?xml version="1.0"?><!DOCTYPE gpx [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;"><!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;"><!ENTITY x SYSTEM "file:///etc/passwd">]>
    <gpx><wpt lat="1" lon="2"><name>&c;&x;</name></wpt></gpx>`;
  const r = fast(500, () => parseGPX(bomb));
  assert.equal(r.waypoints[0].name, "&c;&x;");
});

test("GPX: positions must be finite and on Earth; heights sane", () => {
  const r = parseGPX(`<gpx><trk><trkseg>
    <trkpt lat="91" lon="0"/><trkpt lat="0" lon="181"/><trkpt lat="NaN" lon="1"/><trkpt lat="1e400" lon="1"/><trkpt lat="" lon="1"/>
    <trkpt lat="10" lon="20"><ele>1e300</ele></trkpt><trkpt lat="10.1" lon="20.1"><ele>250</ele><time>2026-01-01T00:00:00Z</time></trkpt>
  </trkseg></trk></gpx>`);
  assert.equal(r.tracks.length, 1);
  assert.deepEqual(r.tracks[0].points, [[20, 10, null, null], [20.1, 10.1, 250, Date.parse("2026-01-01T00:00:00Z")]]);
});

test("GPX: ordinary files still parse (tracks, routes, waypoints, names)", () => {
  const r = parseGPX(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>Day out</name></metadata>
    <wpt lat="46.5" lon="7.9"><name>Hut &amp; Co</name><desc>Open</desc></wpt>
    <trk><name>Morning</name><trkseg><trkpt lat="46.1" lon="7.1"><ele>500</ele><name>p1</name></trkpt><trkpt lat="46.2" lon="7.2"></trkpt></trkseg>
      <trkseg><trkpt lat="46.3" lon="7.3"/></trkseg></trk>
    <rte><name>Back</name><rtept lat="46.3" lon="7.3"/><rtept lat="46.4" lon="7.4"/></rte></gpx>`);
  assert.equal(r.name, "Day out");
  assert.deepEqual(r.tracks.map((t) => [t.name, t.points.length]), [["Morning", 3], ["Back", 2]]);
  assert.deepEqual(r.waypoints.map((w) => [w.name, w.lat, w.lon]), [["Hut & Co", 46.5, 7.9]]);
  // namespaced tags (gpx:trk) work too
  assert.equal(parseGPX('<gpx:gpx><gpx:trk><gpx:trkseg><gpx:trkpt lat="1" lon="1"/><gpx:trkpt lat="2" lon="2"/></gpx:trkseg></gpx:trk></gpx:gpx>').tracks[0].points.length, 2);
});

test("KML: unclosed placemarks are linear; gx:Track points are checked", () => {
  fast(1500, () => parseKML("<kml>" + "<Placemark><name>x</name>".repeat(20000)));
  fast(1500, () => parseKML("<kml><Placemark>" + "<Point>".repeat(40000) + "</Placemark>"));
  const r = parseKML(`<kml><Document><name>Doc</name><Placemark><name>T</name><gx:Track><when>2026-01-01T00:00:00Z</when><when>x</when><when>2026-01-01T00:00:02Z</when>
    <gx:coord>1 2 3</gx:coord><gx:coord>abc def</gx:coord><gx:coord>1.1 2.1 1e300</gx:coord></gx:Track></Placemark>
    <Placemark><name>&lt;img src=x onerror=alert(1)&gt;</name><description><![CDATA[<b>Hi</b> there]]></description><Point><coordinates>12.5,41.9,0</coordinates></Point></Placemark>
    <Placemark><name>Line</name><LineString><coordinates>1,1 2,2 999,1</coordinates></LineString></Placemark></Document></kml>`);
  assert.equal(r.name, "Doc");
  assert.deepEqual(r.tracks.map((t) => t.points.length), [2, 2]);
  assert.deepEqual(r.tracks[0].points[1], [1.1, 2.1, null, Date.parse("2026-01-01T00:00:02Z")]); // bad point skipped, times stay paired, absurd height dropped
  // Names are plain strings: the UI shows them as text, never as markup.
  assert.equal(r.waypoints[0].name, "<img src=x onerror=alert(1)>");
  assert.equal(r.waypoints[0].props.note, "Hi there");
});

test("GeoJSON: deep nesting, odd shapes and non-numeric coordinates never throw", () => {
  let g = { type: "Point", coordinates: [1, 1] };
  for (let i = 0; i < 20000; i++) g = { type: "GeometryCollection", geometries: [g] };
  assert.doesNotThrow(() => parseGeoJSON({ type: "Feature", properties: {}, geometry: g }));
  const r = parseGeoJSON({ type: "FeatureCollection", features: [
    null, 5, { type: "Feature" }, { type: "Feature", geometry: { type: "LineString", coordinates: [null, [1, 2], ["3", "4"], [5, 6, "7"], [Infinity, 1]] } },
    { type: "Feature", geometry: { type: "Point", coordinates: "1,2" } }, { type: "Feature", geometry: { type: "MultiLineString", coordinates: 7 } },
    { type: "Feature", geometry: { type: "Polygon", coordinates: [] } }, { type: "Feature", geometry: { type: "MultiPolygon", coordinates: [null, [null]] } },
  ] });
  assert.deepEqual(r.tracks.map((t) => t.points), [[[1, 2, null, null], [5, 6, null, null]]]);
  assert.equal(r.waypoints.length, 0);
});

test("GeoJSON: object-valued names and properties become plain strings", () => {
  const r = parseGeoJSON({ type: "FeatureCollection", name: { html: "<img src=x onerror=alert(1)>" }, features: [
    { type: "Feature", properties: { name: { style: "background:url(https://tracker.example/p)" }, title: "Ok", note: { html: "<b>x</b>" }, list: ["a"], labels: ["a", { b: 1 }] },
      geometry: { type: "Point", coordinates: [1, 2] } }] });
  assert.equal(r.name, "");
  assert.equal(r.waypoints[0].name, "Ok");
  assert.deepEqual(r.waypoints[0].props, { title: "Ok", labels: ["a"] });
});

test("imports are capped: millions of points are evenly thinned", () => {
  const n = MAX_IMPORT_POINTS + 200000;
  const coords = new Array(n);
  for (let i = 0; i < n; i++) coords[i] = [(i % 3600) / 100, (i % 1700) / 100];
  const r = fast(8000, () => parseGeoJSON({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } }));
  assert.ok(r.thinned);
  assert.ok(r.tracks[0].points.length <= MAX_IMPORT_POINTS);
  assert.deepEqual(r.tracks[0].points.at(-1).slice(0, 2), coords.at(-1));
});

test("place files: unclosed waypoints and placemarks are linear", () => {
  fast(1500, () => parseWaypointsXML("<gpx>" + '<wpt lat="1" lon="1">'.repeat(40000)));
  fast(1500, () => parseWaypointsXML("<kml>" + "<Placemark><name>x</name>".repeat(40000)));
  const k = parseWaypointsXML(`<kml><Folder><name>Food</name><Placemark><name>Pizza</name><Point><coordinates>12.49,41.89</coordinates></Point></Placemark>
    <Placemark><name>Far</name><Point><coordinates>500,41.89</coordinates></Point></Placemark></Folder></kml>`);
  assert.deepEqual(k.map((x) => [x.name, x.list]), [["Pizza", "Food"]]);
});

test("xmlscan: open tags are bounded and nothing throws", () => {
  assert.deepEqual([...elements('<a x="1"/><a>b</a><ab>c</ab>', "a")].map((e) => e.body), ["", "b"]);
  assert.equal(xmlText("&#0;&#1;x&#55296;&#1114112;&#x1F600;"), "x😀");
});

/* ------------------------------------------------ opening hours */

test("opening hours: pathological values are refused quickly, never thrown", () => {
  const vals = ["Mo 10:00-12:00" + ", Tu 10:00-12:00".repeat(60000), ",".repeat(200000), "(".repeat(100000), "week " + "1 ".repeat(100000), { toString() { throw new Error("x"); } }, null, 42];
  for (const v of vals) {
    fast(400, () => {
      const st = ohState(v, new Date(2026, 11, 3, 12));
      assert.equal(st.open, null);
      assert.equal(ohWeek(v), null);
      assert.equal(ohStatusText(v), null);
    });
  }
  assert.throws(() => parseOH("x".repeat(5000)), /too long/);
  assert.ok(fast(200, () => formatHours("Mo-Fr 09:00-17:00;".repeat(100000))).length <= 50);
  // Real values still work.
  assert.equal(ohState("Mo-Su 00:00-24:00", new Date(2026, 11, 3, 12)).open, true);
});

/* ------------------------------------------------ shared list links */

test("list links: a decompression bomb is refused, not unpacked", async () => {
  const json = Buffer.from(JSON.stringify({ v: 1, n: "x".repeat(UNPACKED_MAX * 3), p: [] }));
  const code = "z" + b64urlEncode(new Uint8Array(deflateRawSync(json)));
  assert.ok(code.length < 200000);
  const t0 = performance.now();
  await assert.rejects(decodeList(code), /too large/);
  assert.ok(performance.now() - t0 < 3000);
  await assert.rejects(decodeList("j" + "A".repeat(3 * 1024 * 1024)), /too long/);
  // A normal list still opens.
  const ok = "z" + b64urlEncode(new Uint8Array(deflateRawSync(Buffer.from(JSON.stringify({ v: 1, n: "Food", c: "url(x)", p: [["A", 1, 2]] })))));
  const l = await decodeList(ok);
  assert.equal(l.list.name, "Food");
  assert.equal(l.list.color, "");
});

/* ------------------------------------------------ routing answers → screen and voice */

test("route steps: markup in street names is shown and spoken as plain text", () => {
  const r = normalizeRoute({ distance: 100, duration: 60, geometry: null, legs: [{ steps: [
    { name: "<b>Main</b> St<script>alert(1)</script>", ref: "<i>A1</i>", destinations: "", maneuver: { type: "depart", location: [0, 0], bearing_after: 0 }, geometry: { coordinates: [[0, 0], [0, 0.001]] }, distance: 100, duration: 60 },
    { name: "End &amp; Co", maneuver: { type: "arrive", location: [0, 0.001] }, geometry: { coordinates: [[0, 0.001]] }, distance: 0, duration: 0 },
  ] }] });
  for (const s of r.steps) assert.doesNotMatch(s.text + s.name + s.ref, /[<>]/);
  assert.match(r.steps[0].text, /Main St/);
  assert.equal(r.steps[1].name, "End & Co");
});

test("navigation voice never speaks markup", () => {
  const said = [];
  globalThis.speechSynthesis = { cancel() {}, speak(u) { said.push(u.text); }, getVoices: () => [], paused: false };
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  globalThis.navigator ??= { language: "en-US" };
  try {
    Voice.speak("Turn left onto <b>Main</b>&nbsp;Street<img src=x onerror=alert(1)>", 2, true);
    Voice.speak("<script>speak()</script>", 2, true);
    assert.deepEqual(said, ["Turn left onto Main Street"]);
  } finally { delete globalThis.speechSynthesis; delete globalThis.SpeechSynthesisUtterance; }
});

/* ------------------------------------------------ links from map data */

test("website tags: http(s) only", () => {
  assert.equal(webHref("https://example.org/menu"), "https://example.org/menu");
  assert.equal(webHref("www.example.org"), "https://www.example.org/");
  assert.equal(webHref("example.org/a; https://other.org"), "https://example.org/a");
  for (const bad of ["javascript:alert(1)", "JaVa\tScRiPt:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:x", "ftp://example.org", "//evil", "not a url",
    "https://user:pw@example.org", "mailto:a@b.c", "", null, { href: "https://x.org" }]) assert.equal(webHref(bad), "", String(bad));
  assert.equal(httpUrl("javascript:alert(1)"), "");
  assert.equal(httpUrl("https://upload.example.org/a.jpg"), "https://upload.example.org/a.jpg");
});

test("phone and e-mail tags: tel: digits only, one plain address", () => {
  assert.equal(telHref("+49 (30) 123-456"), "tel:+4930123456");
  assert.equal(telHref("javascript:alert(1)"), "");
  assert.equal(telHref("12"), "");
  assert.deepEqual(phoneList("+1 555 0100; 555 0101; call us").map((p) => p.href), ["tel:+15550100", "tel:5550101"]);
  assert.equal(mailHref("info@example.org"), "mailto:info@example.org");
  for (const bad of ["a@b.org?subject=x&body=y", "a@b.org,c@d.org", "javascript:alert(1)//@x.org", "<a@b.org>", "no-at"]) assert.equal(mailHref(bad), "", bad);
});

test("wikipedia tags can't point a link (or a request) at another host", () => {
  assert.deepEqual(wikipediaRef("en:Eiffel Tower"), { lang: "en", title: "Eiffel Tower", href: "https://en.wikipedia.org/wiki/Eiffel_Tower" });
  assert.equal(wikipediaRef("zh-yue:x").lang, "zh-yue");
  for (const bad of ["evil.example/x?:Title", "evil.example#:T", "a@evil.example:T", "en.evil.example:T", "javascript:alert(1)", ":T", "en:", "x:T"]) assert.equal(wikipediaRef(bad), null, bad);
  assert.equal(wikiLang("evil.example/"), "");
  assert.equal(wikidataHref("Q42"), "https://www.wikidata.org/wiki/Q42");
  assert.equal(wikidataHref("Q42/../../x"), "");
});

test("colours in styles are #hex only (url() would load a remote address)", () => {
  assert.equal(hexColor("#1f9d6b"), "#1f9d6b");
  for (const bad of ["url(https://tracker.example/p.png)", "#fff url(https://x)", "red;background:url(x)", "var(--x)", "#ggg", "expression(alert(1))", null, {}]) assert.equal(hexColor(bad), "", String(bad));
  assert.equal(gtfsColor("FF0000"), "#FF0000");
  assert.equal(gtfsColor("fff url(https://x)"), null);
});

test("map data tags are strings only; no prototype keys", () => {
  const t = cleanTags(JSON.parse('{"name":"Cafe","phone":{"html":"<img>"},"__proto__":{"polluted":1},"capacity":12,"website":["https://x"],"constructor":"x"}'));
  assert.deepEqual(t, { name: "Cafe", capacity: "12" });
  assert.equal({}.polluted, undefined);
  assert.deepEqual(cleanTags("nope"), {});
});

/* ------------------------------------------------ deep links */

test("deep links: coordinates finite and in range, zoom clamped", () => {
  assert.deepEqual(parseAtPath("@51.5,-0.12,15z"), { lat: 51.5, lon: -0.12, z: 15, b: 0 });
  assert.deepEqual(parseAtPath("@51.5,-0.12,99z,400b"), { lat: 51.5, lon: -0.12, z: 20, b: 40 });
  for (const bad of ["@91,0", "@0,181", "@1e5,1", "@NaN,1", "@1,2,3,4,5", "javascript:alert(1)", "@" + "1".repeat(200) + ",1", null]) assert.equal(parseAtPath(bad), null, String(bad));
  assert.deepEqual(latLon("51.5", "-0.1"), { lat: 51.5, lon: -0.1 });
  for (const [a, b] of [["Infinity", "1"], ["1e400", "1"], ["91", "0"], ["0x10", "1"], ["", ""], [null, 1], ["1;2", "1"]]) assert.equal(latLon(a, b), null, `${a},${b}`);
  assert.deepEqual(latLonPair("1.5,2.5"), { lat: 1.5, lon: 2.5 });
  assert.equal(latLonPair("1,2,3"), null);
  assert.equal(zoomLevel("1000"), 20);
  assert.equal(zoomLevel("abc", null), null);
  assert.equal(osmRef("N123"), "N123");
  for (const bad of ["N", "X1", "N1/../x", "N0", "W1&format=xml", 5]) assert.equal(osmRef(bad), null, String(bad));
});

test("geo: links never throw and never carry bad coordinates", () => {
  assert.doesNotThrow(() => parseGeoParam("geo:51.5,0.1?q=%E0%A4%A", parseLatLon));
  assert.equal(parseGeoParam("geo:%E0%A4%A", parseLatLon), null);
  assert.deepEqual(parseGeoParam("geo:51.5,-0.1?q=51.5,-0.1(My <b>place</b>)", parseLatLon), { place: { lat: 51.5, lon: -0.1, name: "My <b>place</b>" } });
  assert.equal(parseGeoParam("geo:0,0?q=999,999(x)", parseLatLon), null);
  assert.deepEqual(parseGeoParam("geo:0,0?q=coffee", parseLatLon), { search: "coffee", near: null });
  assert.deepEqual(parseGeoParam("geo:48.1,11.5", parseLatLon), { place: { lat: 48.1, lon: 11.5, name: "" } });
  assert.equal(parseGeoParam("geo:95,11.5", parseLatLon), null);
  assert.equal(parseGeoParam("x".repeat(5000), parseLatLon), null);
});

/* ------------------------------------------------ restored backups */

test("restored places: object-valued fields can't become attributes", () => {
  const p = cleanPlace({ id: "a1", name: { style: "background:url(https://tracker.example/p)" }, lat: "51.5", lon: -0.1, address: { html: "<img src=x>" },
    icon: "<svg onload=x>", osm: "N1/../../x", note: ["n"], labels: ["ok", { x: 1 }], list: { id: 1 }, kind: "attacker", tags: { website: "javascript:alert(1)", x: { y: 1 } }, created: "soon" });
  assert.deepEqual(p, { lat: 51.5, lon: -0.1, id: "a1", name: "Saved place", address: "", type: "", icon: "place", osm: null, note: "", labels: ["ok"], list: null, kind: null, created: 0,
    tags: { website: "javascript:alert(1)" } });
  assert.equal(cleanPlace({ id: "b", name: "x", lat: 200, lon: 0 }), null);
  assert.equal(cleanList({ id: "l", name: "L", color: "url(https://tracker.example/p)", icon: "x\"onload" }).color, "#2f6fed");
  assert.equal(cleanList({ id: "l", name: "L", color: "url(https://tracker.example/p)" }).icon, "bookmark");
});

test("restored tracks and drawings: points checked, colours #hex, sizes bounded", () => {
  const t = cleanTrack({ id: "t1", name: { html: "x" }, points: [[1, 2], "x", [1, 2, "3", "now"], [500, 1], [3, 4, 10, 1700000000000]], color: "url(https://x)", stats: { distance: "far", moving: 5, __proto__: { x: 1 } } });
  assert.equal(t.name, "Track");
  assert.deepEqual(t.points, [[1, 2, null, null], [1, 2, null, null], [3, 4, 10, 1700000000000]]);
  assert.equal(t.color, undefined);
  assert.equal(t.stats.distance, 0);
  assert.equal(t.stats.moving, 5);
  assert.equal(cleanPoints(new Array(MAX_TRACK_POINTS + 10).fill([1, 1])).length, MAX_TRACK_POINTS);
  const d = cleanDrawDoc({ layers: [{ id: "l1", name: { html: "x" } }], active: "zz", features: [
    { id: "f1", layer: "l1", type: "marker", coords: [1, 2], props: { color: "url(https://tracker.example/p)", size: 1e9, name: { style: "x" } } },
    { id: "f2", layer: "l1", type: "line", coords: [[1, 2], ["a", 3], [3, 4]], props: {} },
    { id: "f3", type: "script", coords: [1, 2] }, { id: "f4", type: "marker", coords: [999, 2] }] });
  assert.equal(d.active, "l1");
  assert.equal(d.layers[0].name, "Layer");
  assert.deepEqual(d.features.map((f) => f.id), ["f1", "f2"]);
  assert.deepEqual([d.features[0].props.color, d.features[0].props.size, d.features[0].props.name], ["#e0405e", 64, ""]);
  assert.deepEqual(d.features[1].coords, [[1, 2], [3, 4]]);
  assert.deepEqual(cleanDrawDoc("junk").features, []);
});

test("restored settings keep their types", () => {
  assert.deepEqual(cleanStored("recentQ", ["cafe", { html: "<img>" }, 5], []), ["cafe", "5"]);
  assert.equal(cleanStored("layer", { html: "x" }, "osm"), "osm");
  assert.equal(cleanStored("voice", "yes", true), true);
  assert.deepEqual(cleanStored("views", [{ id: "v", name: { a: 1 }, lat: 1, lon: 2, zoom: 99 }, { id: "w", lat: 999, lon: 0 }], []).map((v) => [v.name, v.zoom]), [["View", 20]]);
  assert.equal(cleanStored("parking", { lat: "x", lon: 1 }, null), null);
  assert.equal(cleanStored("parking", { lat: 1, lon: 2, note: { style: "x" } }, null).note, "");
  assert.equal(cleanStored("drawColor", "url(https://x)", "#e0405e"), "#e0405e");
  assert.equal(cleanStored("commute", { mode: "constructor", work: { a: 1 }, auto: "yes" }, {}).mode, "car");
  assert.equal(cleanStored("commute", { auto: "yes" }, {}).auto, false);
  assert.deepEqual(cleanStored("reminders", [{ id: "r", name: "<b>x</b>", lat: 1, lon: 2, radius: 1e9 }], []).map((r) => r.radius), [5000]);
  const sos = cleanStored("sosCache", { lat: 1, lon: 2, country: { code: "<b>" }, address: { html: "x" }, near: { lat: 1, lon: 2, kinds: { hospital: [{ name: "H", lat: 1, lon: 2, phone: { split: 1 } }, "x"], __proto__: [] } } }, null);
  assert.deepEqual([sos.country, sos.address, sos.near.kinds.hospital.length, sos.near.kinds.hospital[0].phone], [null, "", 1, ""]);
  assert.equal(ownKey({ osm: 1 }, "constructor"), null);
  assert.equal(ownKey({ osm: 1 }, "osm"), "osm");
});

test("stored photos: only Blobs, and never a type that runs as a page", () => {
  assert.equal(photoBlob("https://tracker.example/p.jpg"), null);
  assert.equal(photoBlob({ type: "image/jpeg" }), null);
  const jpg = new Blob(["x"], { type: "image/jpeg" });
  assert.equal(photoBlob(jpg), jpg);
  assert.equal(photoBlob(new Blob(["<script>"], { type: "text/html" })).type, "application/octet-stream");
  assert.equal(photoBlob(new Blob(["<svg onload=x>"], { type: "image/svg+xml" })).type, "application/octet-stream");
});

test("text helpers: strings only, markup out of speech and notifications", () => {
  assert.equal(text({ html: "x" }, 10, "fb"), "fb");
  assert.equal(text("a‮b\u0000c", 10), "abc");
  assert.equal(text("x".repeat(50), 10).length, 10);
  assert.equal(plainText("<p>Hello</p><style>x{}</style> <b>world</b> &lt;3"), "Hello world 3");
  assert.equal(plainText({ html: "<b>x</b>" }), "");
});

/* ------------------------------------------------ service worker */

test("sw.js: bounded opaque caching for the transit tiles, version bumped, new files cached", () => {
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  const op = /\bopaque:\s*(\d+)/.exec(sw);
  assert.ok(op && +op[1] > 0 && +op[1] <= 60, "opaque: N with a small N");
  assert.ok(+/version:\s*(\d+)/.exec(sw)[1] >= 9);
  for (const f of ["safe.js", "xmlscan.js"]) assert.ok(sw.includes(`"${f}"`), f);
});
