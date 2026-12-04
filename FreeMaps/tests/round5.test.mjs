// Round 5 pure logic: emergency numbers, trail grades, EV/nearby filters, check-in text.
// Run:  node --test tests/round5.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { emergencyNumbers, numberButtons, spokenCoords, digitsAloud, groupNearest, NUMBERS, checkinMessage, nextDue } from "../emergency.js";
import { sacInfo, mtbInfo, visibilityInfo, trailStyle, trailFacts } from "../grades.js";
import { parseKw, evInfo, evSummary, plugsIn, filterPlaces, plugGroup } from "../filters.js";

test("emergency numbers: known, EU fallback, unknown", () => {
  const de = emergencyNumbers("de");
  assert.equal(de.known, true); assert.equal(de.general, "112"); assert.equal(de.police, "110");
  const us = emergencyNumbers("US");
  assert.deepEqual(numberButtons(us), [{ number: "911", label: "All emergencies" }]);
  const fr = numberButtons(emergencyNumbers("FR"));
  assert.deepEqual(fr.map((b) => b.number), ["112", "17", "15", "18"]);
  const jp = numberButtons(emergencyNumbers("JP"));
  assert.deepEqual(jp, [{ number: "110", label: "Police" }, { number: "119", label: "Ambulance & Fire" }]);
  const unknown = emergencyNumbers("ZZ");
  assert.equal(unknown.known, false);
  assert.deepEqual(numberButtons(unknown).map((b) => b.number), ["112", "911"]);
  assert.equal(emergencyNumbers(null).known, false);
  // every row has 4 strings and at least one number
  for (const [k, row] of Object.entries(NUMBERS)) { assert.equal(row.length, 4, k); assert.ok(row.some(Boolean), k); for (const n of row) assert.match(n, /^\d*$/, k); }
});

test("spoken coordinates", () => {
  assert.equal(spokenCoords(48.8566, 2.3522), "48.85660 north, 2.35220 east");
  assert.equal(spokenCoords(-33.9, -70.65, 2), "33.90 south, 70.65 west");
  assert.equal(digitsAloud("48.85"), "4 8 point 8 5");
});

test("groupNearest sorts by distance and prefers hospitals with an emergency department", () => {
  const els = [
    { type: "node", id: 1, lat: 0, lon: 0.01, tags: { amenity: "hospital", emergency: "no", name: "Clinic-ish" } },
    { type: "way", id: 2, center: { lat: 0, lon: 0.03 }, tags: { amenity: "hospital", emergency: "yes", name: "General" } },
    { type: "node", id: 3, lat: 0, lon: 0.02, tags: { amenity: "police" } },
    { type: "node", id: 4, lat: 0, lon: 0.005, tags: { emergency: "defibrillator" } },
    { type: "node", id: 5, tags: { amenity: "police" } }, // no position: skipped
  ];
  const g = groupNearest(els, (lon) => lon * 111000);
  assert.deepEqual(g.hospital.map((x) => x.tags.name), ["General", "Clinic-ish"]);
  assert.equal(g.police.length, 1);
  assert.equal(g.aed.length, 1);
  assert.equal(g.fire.length, 0);
});

test("SAC and MTB grades", () => {
  assert.equal(sacInfo("demanding_mountain_hiking").code, "T3");
  assert.equal(sacInfo("T5").grade, 5);
  assert.equal(sacInfo("hiking;mountain_hiking").code, "T1");
  assert.equal(sacInfo("nonsense"), null);
  assert.equal(sacInfo(undefined), null);
  assert.equal(mtbInfo("2+").code, "S2+");
  assert.equal(mtbInfo("0").grade, 0);
  assert.equal(mtbInfo("7"), null);
  assert.equal(mtbInfo(""), null);
  assert.equal(visibilityInfo("bad").level, 2);
  assert.equal(visibilityInfo("weird"), null);
});

test("trail style and facts", () => {
  const t = { highway: "path", sac_scale: "alpine_hiking", trail_visibility: "bad", "mtb:scale": "3", surface: "rock" };
  assert.ok(trailStyle(t, "hike").dash);
  assert.equal(trailStyle(t, "hike").info.code, "T4");
  assert.equal(trailStyle(t, "mtb").info.grade, 3);
  assert.equal(trailStyle({ highway: "path" }, "hike"), null);
  const f = trailFacts(t).map((x) => x[0]);
  assert.deepEqual(f, ["Hiking grade", "Mountain bike", "Trail visibility", "Surface"]);
  assert.deepEqual(trailFacts({ amenity: "cafe" }), []);
});

test("charging power parsing", () => {
  assert.equal(parseKw("50 kW"), 50);
  assert.equal(parseKw("11 kW;22 kW"), 22);
  assert.equal(parseKw("3700 W"), 3.7);
  assert.equal(parseKw("22"), 22);
  assert.equal(parseKw("7,4 kW"), 7.4);
  assert.equal(parseKw(null), null);
  assert.equal(parseKw("unknown"), null);
});

test("EV info, summary and plug groups", () => {
  const t = { amenity: "charging_station", "socket:type2": "2", "socket:type2:output": "22 kW", "socket:type2_combo": "1", "socket:type2_combo:output": "150 kW", "socket:chademo": "no" };
  const e = evInfo(t);
  assert.equal(e.plugs.length, 2);
  assert.equal(e.maxKw, 150);
  assert.equal(e.fast, true);
  assert.equal(evSummary(t), "Type 2 ×2 22 kW, CCS 150 kW");
  assert.equal(evInfo({ "socket:chademo": "1" }).fast, true); // DC plug without power
  assert.equal(evInfo({ "socket:type2": "1", "socket:type2:output": "11 kW" }).fast, false);
  assert.equal(plugGroup("type2_cable"), "type2");
  const list = [{ tags: t }, { tags: { "socket:type2_cable": "1" } }, { tags: {} }];
  assert.deepEqual(plugsIn(list).map((x) => [x[0], x[2]]), [["type2", 2], ["type2_combo", 1]]);
});

test("filterPlaces", () => {
  const list = [
    { id: 1, tags: { opening_hours: "24/7", wheelchair: "yes" } },
    { id: 2, tags: { opening_hours: "Mo-Fr 09:00-17:00", wheelchair: "no" } },
    { id: 3, tags: {} },
    { id: 4, tags: { "socket:type2_combo": "2", wheelchair: "limited" } },
  ];
  const isOpen = (oh) => (oh.startsWith("Mo") ? false : null);
  assert.deepEqual(filterPlaces(list, {}, isOpen).map((p) => p.id), [1, 2, 3, 4]);
  assert.deepEqual(filterPlaces(list, { open: true }, isOpen).map((p) => p.id), [1]);
  assert.deepEqual(filterPlaces(list, { wheelchair: true }).map((p) => p.id), [1]);
  assert.deepEqual(filterPlaces(list, { wheelchair: "limited" }).map((p) => p.id), [1, 4]);
  assert.deepEqual(filterPlaces(list, { plug: "type2_combo" }).map((p) => p.id), [4]);
  assert.deepEqual(filterPlaces(list, { fast: true }).map((p) => p.id), [4]);
});

test("check-in message and schedule", () => {
  const clock = (d) => d.toISOString().slice(11, 16);
  const now = new Date("2026-12-03T10:00:00Z");
  const m = checkinMessage({ kind: "ok", lat: 46.5, lon: 8.03, acc: 12.4, dest: "Kleine Scheidegg", eta: new Date("2026-12-03T11:30:00Z"), remaining: "4.2 km", battery: 0.57, note: "Back by 6", clock, now });
  const lines = m.split("\n");
  assert.equal(lines[0], "Check-in: I'm OK. (10:00)");
  assert.equal(lines[1], "Location: 46.50000, 8.03000 (±12 m)");
  assert.match(lines[2], /^Map: https:\/\/www\.openstreetmap\.org\/\?mlat=46\.50000&mlon=8\.03000/);
  assert.equal(lines[3], "Heading to Kleine Scheidegg, ETA 11:30 (4.2 km to go).");
  assert.equal(lines[4], "Phone battery: 57%");
  assert.equal(lines[5], "Back by 6");
  const arrived = checkinMessage({ kind: "arrived", lat: 1, lon: 2, dest: "X", note: "n", clock, now });
  assert.ok(!/Heading|n$/.test(arrived));
  assert.match(checkinMessage({ kind: "help", clock, now }), /^I need help! \(10:00\)\nLocation: not available/);
  assert.equal(nextDue({ on: false }), null);
  assert.equal(nextDue({ on: true, every: 30, started: 1000, lastSent: 0 }), 1000 + 30 * 60000);
  assert.equal(nextDue({ on: true, every: 15, started: 1000, lastSent: 5000 }), 5000 + 15 * 60000);
});
