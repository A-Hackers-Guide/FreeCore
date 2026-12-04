// Round 6 pure logic: route comparison flags and CO2, place names, GBFS
// parsing, saved-places import/export (Google Takeout, CSV, GPX/KML), indoor
// levels and the landmark query boxes.
// Run:  node --test tests/round6.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { stepClassShares, routeFlags, unpavedFromEdges, climbOf, co2ForMode, co2ForLegs, co2ByMode, transitFactorKey, co2Text, compareRows, bestOf, CO2_FACTORS } from "../routeflags.js";
import { nameFromTags, distinctType, placeSub, kindKey } from "../placename.js";
import { gbfsText, gbfsFeeds, gbfsTtl, gbfsTime, mergeStations, motorTypes, systemsNear, dedupeStations, GBFS_SYSTEMS } from "../gbfs.js";
import { normLabels, labelCounts, hasLabel, filterSaved, coordsFromGoogleUrl, isTakeoutJSON, parseTakeoutJSON, parseCSV, toCSV, parsePlacesCSV, parseWaypointsXML, planImport, isDuplicate, placesToCSV, placesToKML } from "../placesio.js";
import { parseLevels, levelsOf, levelLabel, levelNames, indoorKind, indoorWorthy, parseHeight, buildingHeight, geomOf, centerOf, indoorFeatures, defaultLevel, entranceText } from "../levels.js";
import { pointBoxes, haversine } from "../geo.js";

/* ---------------- route comparison */
test("step class shares and route flags", () => {
  assert.equal(stepClassShares([]), null);
  assert.deepEqual(stepClassShares([{ classes: ["toll", "motorway"] }, { classes: ["motorway"] }, {}, {}]), { toll: 0.25, motorway: 0.5 });
  const route = { steps: [
    { distance: 1000, cls: { toll: 1, motorway: 1 } },
    { distance: 2000, cls: { motorway: 0.5, tunnel: 0.25 } },
    { distance: 500, ferry: true },
    { distance: 300 },
  ] };
  assert.deepEqual(routeFlags(route), { toll: 1000, motorway: 2000, ferry: 500, tunnel: 500, unpaved: null });
  assert.equal(routeFlags({ ...route, unpaved: 1234 }).unpaved, 1234);
  assert.deepEqual(routeFlags({}), { toll: 0, motorway: 0, ferry: 0, tunnel: 0, unpaved: null });
});

test("unpaved metres from Valhalla edges (km)", () => {
  assert.equal(unpavedFromEdges([{ length: 0.5, unpaved: true }, { length: 1.2, surface: "paved_smooth" }, { length: 0.25, surface: "gravel" }]), 750);
  assert.equal(unpavedFromEdges([]), 0);
});

test("climb ignores DEM noise", () => {
  const flat = [[0, 100], [1, 101], [2, 99], [3, 100.5], [4, 100]];
  assert.deepEqual(climbOf(flat), { gain: 0, loss: 0, max: 101, min: 99 });
  const hill = [[0, 100], [1, 120], [2, 150], [3, 130], [4, 160]];
  const c = climbOf(hill);
  assert.equal(c.gain, 80); assert.equal(c.loss, 20); assert.equal(c.max, 160);
  assert.equal(climbOf([]).gain, 0);
});

test("CO2 per mode, occupancy, transit legs", () => {
  assert.equal(co2ForMode("car", 10000), CO2_FACTORS.car.g * 10);
  assert.equal(co2ForMode("car", 10000, { occupants: 2 }), CO2_FACTORS.car.g * 5);
  assert.equal(co2ForMode("bike", 10000), 0);
  assert.equal(co2ForMode("hike", 5000), 0);
  assert.equal(co2ForMode("bus", 1000), CO2_FACTORS.bus.g); // occupancy doesn't apply to per-passenger factors
  assert.equal(co2ForMode("nope", 1000), null);
  assert.equal(transitFactorKey("REGIONAL_FAST_RAIL"), "rail");
  assert.equal(transitFactorKey("SUBWAY"), "subway");
  assert.equal(transitFactorKey("TRAM"), "tram");
  assert.equal(transitFactorKey("WALK"), "foot");
  assert.equal(transitFactorKey("SOMETHING_NEW"), "bus");
  const g = co2ForLegs([{ walk: true, distance: 500 }, { mode: "BUS", distance: 2000 }, { mode: "RAIL", coords: [[0, 0], [0.1, 0]] }], (c) => haversine(c[0], c[1]));
  assert.equal(g, Math.round(CO2_FACTORS.bus.g * 2 + CO2_FACTORS.rail.g * haversine([0, 0], [0.1, 0]) / 1000));
  const by = co2ByMode(10000, { transitG: 123 });
  assert.deepEqual(by.map((x) => x.mode), ["car", "transit", "bike", "foot"]);
  assert.equal(by[1].g, 123); assert.equal(by[2].g, 0);
  assert.equal(co2Text(0), "0 g"); assert.equal(co2Text(1234), "1.2 kg"); assert.equal(co2Text(456), "460 g"); assert.equal(co2Text(null), "–");
});

test("compare rows pick the best of each column", () => {
  const routes = [
    { duration: 600, distance: 9000, steps: [{ distance: 9000, cls: { toll: 1 } }] },
    { duration: 700, distance: 8000, steps: [{ distance: 8000 }] },
  ];
  const rows = compareRows(routes, { mode: "car", elev: (r) => (r === routes[1] ? [[0, 0], [1, 50]] : null) });
  assert.equal(rows[0].flags.toll, 9000);
  assert.equal(rows[1].gain, 50); assert.equal(rows[0].gain, null);
  const b = bestOf(rows);
  assert.equal(b.duration, 0); assert.equal(b.distance, 1); assert.equal(b.co2, 1); assert.equal(b.gain, 1);
});

/* ---------------- place names (no more "Viewpoint · Viewpoint") */
test("names and subtitles for unnamed places", () => {
  assert.equal(nameFromTags({ tourism: "viewpoint" }), "");
  assert.equal(nameFromTags({ name: "Belvedere" }), "Belvedere");
  assert.equal(nameFromTags({ "name:en": "Old Town", name: "Altstadt" }, "en"), "Old Town");
  assert.equal(nameFromTags({ railway: "station", ref: "S1" }), "S1");
  assert.equal(kindKey({ natural: "peak" }), "natural");
  assert.equal(kindKey({ amenity: "no", shop: "bakery" }), "shop");
  const vp = { name: "Viewpoint", type: "Viewpoint", unnamed: true };
  assert.equal(distinctType(vp), "");
  assert.equal(placeSub(vp), "No name on the map");
  assert.equal(placeSub({ ...vp, address: "Rue X" }), "Rue X");
  assert.equal(distinctType({ name: "Café Central", type: "Café" }), "Café");
});

/* ---------------- GBFS */
test("GBFS root feeds (v1/v2 per language, v3 flat), text, ttl, time", () => {
  assert.deepEqual(gbfsFeeds({ data: { en: { feeds: [{ name: "station_status", url: "s" }, { name: "station_information", url: "i" }] } } }), { station_status: "s", station_information: "i" });
  assert.deepEqual(gbfsFeeds({ data: { nb: { feeds: [{ name: "station_status", url: "x" }] } } }), { station_status: "x" });
  assert.deepEqual(gbfsFeeds({ data: { feeds: [{ name: "station_information", url: "v3" }] } }), { station_information: "v3" });
  assert.equal(gbfsText([{ text: "Gare", language: "fr" }, { text: "Station", language: "en" }]), "Station");
  assert.equal(gbfsText("Plain"), "Plain");
  assert.equal(gbfsTtl({ ttl: 0 }), 60); assert.equal(gbfsTtl({ ttl: 5 }), 15); assert.equal(gbfsTtl({ ttl: 99999 }), 600);
  assert.equal(gbfsTime(1700000000), 1700000000000);
  assert.equal(gbfsTime("2026-12-04T10:00:00Z"), Date.parse("2026-12-04T10:00:00Z"));
  assert.equal(gbfsTime(86400), null); // placeholder for "never"
});

test("GBFS stations merge info + status (bikes, e-bikes, flags)", () => {
  const sys = { id: "x", name: "Bikes", city: "Town" };
  const info = { data: { stations: [
    { station_id: "1", name: "A", lat: 1, lon: 2, capacity: 10 },
    { station_id: 2, name: [{ text: "B", language: "en" }], lat: 1.1, lon: 2.1 },
    { station_id: "3", name: "Nowhere", lat: 0, lon: 0 },
  ] } };
  const status = { data: { stations: [
    { station_id: "1", num_bikes_available: 4, num_ebikes_available: 1, num_docks_available: 6, is_renting: 1, is_installed: 1, is_returning: 1, last_reported: 1700000000 },
    { station_id: "2", num_vehicles_available: 3, vehicle_types_available: [{ vehicle_type_id: "e", count: 2 }, { vehicle_type_id: "m", count: 1 }], num_docks_available: 0, is_renting: false, is_returning: true },
  ] } };
  const motors = motorTypes({ data: { vehicle_types: [{ vehicle_type_id: "e", propulsion_type: "electric_assist" }, { vehicle_type_id: "m", propulsion_type: "human" }] } });
  const list = mergeStations(info, status, sys, { motors });
  assert.equal(list.length, 2);
  assert.deepEqual([list[0].bikes, list[0].ebikes, list[0].docks, list[0].renting, list[0].slots, list[0].net], [4, 1, 6, true, 10, "gbfs:x"]);
  assert.deepEqual([list[1].name, list[1].bikes, list[1].ebikes, list[1].renting, list[1].returning], ["B", 3, 2, false, true]);
});

test("GBFS systems near a point and station de-duplication", () => {
  assert.equal(systemsNear(-73.99, 40.75)[0].id, "citibike-nyc");
  assert.deepEqual(systemsNear(0, 0), []);
  for (const s of GBFS_SYSTEMS) { assert.match(s.url, /^https:\/\//); assert.ok(isFinite(s.lat) && isFinite(s.lon) && s.cb, s.id); }
  assert.equal(new Set(GBFS_SYSTEMS.map((s) => s.id)).size, GBFS_SYSTEMS.length);
  const g = [{ lat: 40.75, lon: -73.99 }];
  const c = [{ lat: 40.75001, lon: -73.99001 }, { lat: 40.76, lon: -73.99 }];
  assert.deepEqual(dedupeStations(g, c), [c[1]]);
  assert.deepEqual(dedupeStations([], c), c);
});

/* ---------------- saved places import / export */
test("labels: normalise, count, filter", () => {
  assert.deepEqual(normLabels([" Brunch ", "brunch", "Kid  friendly", "", null]), ["Brunch", "Kid friendly"]);
  assert.deepEqual(normLabels("a, b;c"), ["a", "b", "c"]);
  assert.equal(normLabels(Array.from({ length: 30 }, (_, i) => "l" + i)).length, 20);
  const places = [{ name: "A", labels: ["Food", "Cheap"], created: 1, list: "x", lat: 0, lon: 0 }, { name: "B", labels: ["food"], created: 2, list: "y", lat: 0, lon: 1 }, { name: "C", created: 3, lat: 0, lon: 2, note: "great view" }];
  assert.deepEqual(labelCounts(places), [{ label: "Food", count: 2 }, { label: "Cheap", count: 1 }]);
  assert.ok(hasLabel(places[1], "FOOD"));
  assert.deepEqual(filterSaved(places, { label: "food" }).map((p) => p.name), ["B", "A"]);
  assert.deepEqual(filterSaved(places, { q: "view" }).map((p) => p.name), ["C"]);
  assert.deepEqual(filterSaved(places, { list: "x" }).map((p) => p.name), ["A"]);
  assert.deepEqual(filterSaved(places, { sort: "name" }).map((p) => p.name), ["A", "B", "C"]);
  assert.deepEqual(filterSaved(places, { sort: "near", near: [2, 0], dist: haversine }).map((p) => p.name), ["C", "B", "A"]);
});

test("coordinates from Google Maps URLs", () => {
  assert.deepEqual(coordsFromGoogleUrl("https://www.google.com/maps/place/X/@48.8584,2.2945,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d48.8583701!4d2.2944813"), { lat: 48.8583701, lon: 2.2944813 });
  assert.deepEqual(coordsFromGoogleUrl("http://maps.google.com/?q=40.7128,-74.0060"), { lat: 40.7128, lon: -74.006 });
  assert.deepEqual(coordsFromGoogleUrl("https://www.google.com/maps/search/51.5007,-0.1246"), { lat: 51.5007, lon: -0.1246 });
  assert.equal(coordsFromGoogleUrl("https://www.google.com/maps/place/Some+Cafe/data=!4m2!3m1!1s0x47e66e2964e34e2d:0x8ddca9ee380ef7e0"), null);
  assert.equal(coordsFromGoogleUrl(""), null);
});

test("Google Takeout Saved Places / Labeled places JSON", () => {
  const old = { type: "FeatureCollection", features: [
    { type: "Feature", geometry: { type: "Point", coordinates: [2.2945, 48.8584] }, properties: { Title: "Eiffel Tower", date: "2021-05-01T10:00:00Z", google_maps_url: "http://maps.google.com/?cid=1", Location: { Address: "Champ de Mars, Paris", "Business Name": "Tour Eiffel", "Geo Coordinates": { Latitude: "48.8584", Longitude: "2.2945" } } } },
    { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: { google_maps_url: "http://maps.google.com/?q=40.7128,-74.0060", location: { name: "NYC spot", address: "New York" }, comment: "pizza" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: { google_maps_url: "http://maps.google.com/?cid=9", location: { name: "Mystery Café" } } },
    { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] }, properties: { google_maps_url: "http://maps.google.com/?cid=10" } },
  ] };
  assert.ok(isTakeoutJSON(old));
  assert.ok(!isTakeoutJSON({ type: "FeatureCollection", features: [{ properties: { name: "x" } }] }));
  const r = parseTakeoutJSON(old);
  assert.equal(r.length, 3);
  assert.deepEqual([r[0].name, r[0].lat, r[0].lon, r[0].address], ["Tour Eiffel", 48.8584, 2.2945, "Champ de Mars, Paris"]);
  assert.equal(r[0].created, Date.parse("2021-05-01T10:00:00Z"));
  assert.deepEqual([r[1].name, r[1].lat, r[1].lon, r[1].note], ["NYC spot", 40.7128, -74.006, "pizza"]);
  assert.equal(r[2].needsLookup, true); assert.equal(r[2].lat, null);
  const labeled = parseTakeoutJSON({ type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [-0.1246, 51.5007] }, properties: { name: "Home", address: "London" } }] });
  assert.deepEqual([labeled[0].name, labeled[0].lat], ["Home", 51.5007]);
});

test("CSV parsing (quotes, newlines, BOM) and Takeout list CSV", () => {
  assert.deepEqual(parseCSV('﻿a,b\r\n"x, y","say ""hi"""\n"multi\nline",z\n'), [["a", "b"], ["x, y", 'say "hi"'], ["multi\nline", "z"]]);
  assert.equal(toCSV([["a,b", 'q"'], ["1", ""]]), '"a,b","q"""\r\n1,\r\n');
  const csv = `Title,Note,URL,Tags,Comment\nLe Café,good coffee,"https://www.google.com/maps/place/Le+Caf%C3%A9/@48.85,2.35,17z/data=!3d48.8566!4d2.3522",coffee;work,\nNo coords,,https://www.google.com/maps/place/X/data=!4m2!3m1!1s0x1:0x2,,\n`;
  const rows = parsePlacesCSV(csv);
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[0].name, rows[0].lat, rows[0].lon, rows[0].note], ["Le Café", 48.8566, 2.3522, "good coffee"]);
  assert.deepEqual(rows[0].labels, ["coffee", "work"]);
  assert.equal(rows[1].needsLookup, true);
  const generic = parsePlacesCSV("name,latitude,longitude,list\nA,10.5,20.25,Trips\n");
  assert.deepEqual([generic[0].lat, generic[0].lon, generic[0].list], [10.5, 20.25, "Trips"]);
  assert.deepEqual(parsePlacesCSV("foo,bar\n1,2\n"), []);
});

test("GPX and KML waypoints (notes, types, folders)", () => {
  const gpx = `<?xml version="1.0"?><gpx><wpt lat="46.5" lon="7.9"><name>Hut &amp; Co</name><desc>Open in summer</desc><type>Hut</type></wpt>
    <trk><trkseg><trkpt lat="1" lon="1"><name>not a waypoint</name></trkpt></trkseg></trk><wpt lat="46.6" lon="8.0"/></gpx>`;
  const w = parseWaypointsXML(gpx);
  assert.equal(w.length, 2);
  assert.deepEqual([w[0].name, w[0].note, w[0].labels], ["Hut & Co", "Open in summer", ["Hut"]]);
  assert.equal(w[1].name, "Waypoint");
  const kml = `<?xml version="1.0"?><kml><Document><name>Trip</name>
    <Folder><name>Food</name><Placemark><name>Pizza</name><description><![CDATA[<b>Best</b> slice]]></description><Point><coordinates>12.49,41.89,0</coordinates></Point></Placemark>
      <Folder><name>Desserts</name><Placemark><name>Gelato</name><Point><coordinates>12.48,41.9</coordinates></Point></Placemark></Folder>
    </Folder>
    <Placemark><name>Loose</name><Point><coordinates>12.5,41.8</coordinates></Point></Placemark>
    <Placemark><name>Line</name><LineString><coordinates>1,1 2,2</coordinates></LineString></Placemark></Document></kml>`;
  const k = parseWaypointsXML(kml);
  assert.deepEqual(k.map((x) => [x.name, x.list]), [["Pizza", "Food"], ["Gelato", "Desserts"], ["Loose", null]]);
  assert.equal(k[0].note, "Best slice");
  assert.deepEqual([k[0].lat, k[0].lon], [41.89, 12.49]);
});

test("import plan skips duplicates and needs-lookup rows", () => {
  const existing = [{ name: "A", lat: 10, lon: 10 }];
  const plan = planImport([{ name: "A", lat: 10.00005, lon: 10 }, { name: "B", lat: 10.0000001, lon: 10 }, { name: "C", lat: 11, lon: 11 }, { name: "C", lat: 11, lon: 11 }, { name: "D", needsLookup: true }], existing);
  assert.deepEqual(plan.fresh.map((r) => r.name), ["C"]);
  assert.equal(plan.dupes.length, 3);
  assert.equal(plan.lookup.length, 1);
  assert.ok(!isDuplicate({ name: "X", lat: 1, lon: 1 }, { name: "Y", lat: 1.00005, lon: 1 }));
});

test("exports: CSV and KML folders per list", () => {
  const lists = [{ id: "f", name: "Favourites" }, { id: "t", name: "Trip <2027>" }];
  const places = [{ name: "A", lat: 1, lon: 2, list: "t", labels: ["x", "y"], note: "n", created: 0 }, { name: "Home", lat: 3, lon: 4, kind: "home" }, { name: "B", lat: 5, lon: 6, list: "f" }];
  const csv = parseCSV(placesToCSV(places, lists));
  assert.deepEqual(csv[0].slice(0, 6), ["name", "latitude", "longitude", "address", "list", "labels"]);
  assert.deepEqual([csv[1][0], csv[1][4], csv[1][5]], ["A", "Trip <2027>", "x; y"]);
  const kml = placesToKML(places, lists);
  assert.ok(kml.indexOf("<name>Favourites</name>") < kml.indexOf("<name>Trip &lt;2027&gt;</name>"));
  assert.match(kml, /<Folder><name>Home &amp; work<\/name>/);
  const back = parseWaypointsXML(kml);
  assert.deepEqual(back.map((p) => [p.name, p.list]), [["B", "Favourites"], ["A", "Trip <2027>"], ["Home", "Home & work"]]);
});

/* ---------------- indoor levels */
test("level tags", () => {
  assert.deepEqual(parseLevels("0"), [0]);
  assert.deepEqual(parseLevels("-1;0"), [-1, 0]);
  assert.deepEqual(parseLevels("1-3"), [1, 2, 3]);
  assert.deepEqual(parseLevels("-1--3"), [-3, -2, -1]);
  assert.deepEqual(parseLevels("0.5"), [0.5]);
  assert.deepEqual(parseLevels("0,5"), [0.5]);
  assert.deepEqual(parseLevels("roof"), []);
  assert.deepEqual(parseLevels(null), []);
  assert.deepEqual(levelsOf({ level: "0", repeat_on: "1;2" }), [0, 1, 2]);
  assert.equal(levelLabel(-1), "-1"); assert.equal(levelLabel(0.5), "0.5");
  const names = levelNames([{ tags: { level: "0", "level:ref": "G" } }, { tags: { level: "1;2", "level:ref": "X" } }]);
  assert.equal(levelLabel(0, names), "G"); assert.equal(levelLabel(1, names), "1");
  assert.equal(defaultLevel([-1, 1, 2], null), 1);
  assert.equal(defaultLevel([-1, 0, 1], null), 0);
  assert.equal(defaultLevel([-1, 0, 1], { level: "-1" }), -1);
  assert.equal(defaultLevel([], null), null);
});

test("indoor kinds, worthiness, heights, geometry", () => {
  assert.equal(indoorKind({ indoor: "room", shop: "shoes" }), "shop");
  assert.equal(indoorKind({ indoor: "corridor" }), "corridor");
  assert.equal(indoorKind({ entrance: "main" }), "entrance");
  assert.equal(indoorKind({ highway: "elevator" }), "elevator");
  assert.equal(indoorKind({ building: "yes" }), "building");
  assert.equal(indoorKind({ highway: "residential" }), null);
  assert.ok(indoorWorthy({ shop: "mall" })); assert.ok(indoorWorthy({ railway: "station" })); assert.ok(!indoorWorthy({ amenity: "bench" }));
  assert.equal(parseHeight("12 m"), 12); assert.ok(Math.abs(parseHeight("40 ft") - 12.192) < 1e-9); assert.ok(isNaN(parseHeight("tall")));
  assert.deepEqual(buildingHeight({ building: "yes", "building:levels": "5" }), { base: 0, top: 16 });
  assert.deepEqual(buildingHeight({ building: "yes", height: "30", min_height: "10" }), { base: 10, top: 30 });
  assert.equal(buildingHeight({ building: "house" }).top, 5);
  const way = { type: "way", id: 5, tags: { indoor: "room", level: "1", name: "Shop" }, geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }, { lat: 1, lon: 1 }, { lat: 0, lon: 0 }] };
  assert.equal(geomOf(way).type, "poly");
  assert.deepEqual(centerOf({ type: "pt", coord: [3, 4] }), [3, 4]);
  const { feats, levels } = indoorFeatures([way, { type: "node", id: 1, lat: 0, lon: 0, tags: { entrance: "yes", level: "5" } }, { type: "node", id: 2, lat: 0, lon: 0, tags: { amenity: "toilets", level: "0" } }, { type: "node", id: 3, lat: 0, lon: 0, tags: { highway: "crossing" } }]);
  assert.equal(feats.length, 3);
  assert.deepEqual(levels, [0, 1]); // entrances don't add floors
  assert.equal(entranceText({ entrance: "main", wheelchair: "yes" }), "Main entrance · step-free");
  assert.equal(entranceText({ entrance: "yes", ref: "B", level: "1" }), "Entrance B · level 1");
});

/* ---------------- landmark query boxes */
test("point boxes group nearby turns", () => {
  const pts = [[0, 0], [0.001, 0.001], [0.002, 0], [0.5, 0.5], [0.5005, 0.5]];
  const b = pointBoxes(pts, { maxSpan: 0.01, pad: 0.0005 });
  assert.equal(b.length, 2);
  assert.deepEqual(b[0].map((x) => +x.toFixed(4)), [-0.0005, -0.0005, 0.0025, 0.0015]);
  assert.deepEqual(pointBoxes([]), []);
  for (const p of pts) assert.ok(b.some((x) => p[0] >= x[0] && p[0] <= x[2] && p[1] >= x[1] && p[1] <= x[3]));
});

test("stray point-only levels stay out of the floor switcher", () => {
  const room = (l) => ({ type: "way", id: 100 + l, tags: { indoor: "room", level: String(l) }, geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }, { lat: 1, lon: 1 }, { lat: 0, lon: 0 }] });
  const pt = (id, l) => ({ type: "node", id, lat: 0, lon: 0, tags: { shop: "x", level: String(l) } });
  assert.deepEqual(indoorFeatures([room(0), room(1), pt(1, 17), pt(2, 2), pt(3, -4), pt(4, -4)]).levels, [-4, 0, 1, 2]);
  assert.deepEqual(indoorFeatures([pt(1, 3)]).levels, [3]); // no floor plans: points are all there is
});
