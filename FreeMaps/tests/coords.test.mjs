// Tests for coords.js. Run from the app folder:  node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { fromUTM, toMGRS, fromMGRS, geohashEncode, geohashDecode, maidenheadEncode, maidenheadDecode, parseDMS, parseAnyCoord, formatDDM, allFormats } from "../coords.js";
import { toUTM, olcEncode, olcDecode, formatDMS } from "../geo.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);
const EIFFEL = { lat: 48.858222, lon: 2.2945 };
const SYDNEY = { lat: -33.856784, lon: 151.215297 };
const NYC = { lat: 40.689247, lon: -74.044502 };

test("UTM forward matches reference values", () => {
  const u = toUTM(EIFFEL.lat, EIFFEL.lon);
  assert.equal(u.zone, 31); assert.equal(u.band, "U");
  near(u.easting, 448252, 2); near(u.northing, 5411935, 3);
});

test("UTM round trip, both hemispheres and zone edges", () => {
  for (const p of [EIFFEL, SYDNEY, NYC, { lat: 0.0001, lon: 0.0001 }, { lat: -45.5, lon: 179.9 }, { lat: 60.5, lon: 5 }, { lat: 78, lon: 15 }]) {
    const u = toUTM(p.lat, p.lon);
    const back = fromUTM(u.zone, u.band, u.easting, u.northing);
    near(back.lat, p.lat, 1e-6, "lat"); near(back.lon, p.lon, 1e-6, "lon");
  }
  assert.equal(fromUTM(0, "N", 1, 1), null);
});

test("MGRS forward matches reference values", () => {
  const u = toUTM(EIFFEL.lat, EIFFEL.lon);
  assert.equal(toMGRS(EIFFEL.lat, EIFFEL.lon), `31U DQ ${Math.floor(u.easting) % 100000} ${String(Math.floor(u.northing) % 100000).padStart(5, "0")}`);
  assert.match(toMGRS(EIFFEL.lat, EIFFEL.lon), /^31U DQ 4825\d 1193\d$/);
  // Statue of Liberty: UTM 18T 580735 4504699
  const m = toMGRS(NYC.lat, NYC.lon);
  assert.match(m, /^18T WL 8073\d 0(4699|4700)$/);
  assert.equal(toMGRS(EIFFEL.lat, EIFFEL.lon, 2), "31U DQ 48 11");
  assert.equal(toMGRS(85, 0), null); // polar: UPS not supported
});

test("MGRS round trip incl. southern hemisphere and band S (north)", () => {
  for (const p of [EIFFEL, SYDNEY, NYC, { lat: 35.2, lon: 139.7 }, { lat: -1, lon: -78.5 }, { lat: 64.1, lon: -21.9 }]) {
    const m = toMGRS(p.lat, p.lon);
    const back = fromMGRS(m);
    assert.ok(back, m);
    near(back.lat, p.lat, 2e-5, m); near(back.lon, p.lon, 2e-5, m);
  }
  const loose = fromMGRS("31udq4825111934");
  near(loose.lat, EIFFEL.lat, 2e-5);
  assert.equal(fromMGRS("31U DQ 4825 11934"), null); // uneven digits
  assert.equal(fromMGRS("hello"), null);
});

test("geohash", () => {
  assert.equal(geohashEncode(57.64911, 10.40744, 11), "u4pruydqqvj");
  const d = geohashDecode("u4pruydqqvj");
  near(d.lat, 57.64911, 1e-5); near(d.lon, 10.40744, 1e-5);
  assert.equal(geohashDecode("u4pa!"), null);
});

test("Maidenhead locator", () => {
  assert.equal(maidenheadEncode(EIFFEL.lat, EIFFEL.lon), "JN18du");
  assert.equal(maidenheadEncode(NYC.lat, NYC.lon, 2), "FN20");
  const d = maidenheadDecode("JN18du");
  near(d.lat, EIFFEL.lat, 1 / 48); near(d.lon, EIFFEL.lon, 1 / 24);
  assert.equal(maidenheadDecode("ZZ99"), null);
});

test("DMS and DDM parsing", () => {
  const a = parseDMS("48°51′29.6″N 2°17′40.2″E");
  near(a.lat, 48.858222, 1e-4); near(a.lon, 2.2945, 1e-4);
  const b = parseDMS("33 51 24.4 S, 151 12 55.1 E");
  near(b.lat, -33.85678, 1e-4); near(b.lon, 151.21531, 1e-4);
  const c = parseDMS("N 40° 41.355' W 074° 02.670'");
  near(c.lat, 40.68925, 1e-4); near(c.lon, -74.0445, 1e-4);
  const d = parseDMS("2.2945E 48.8582N"); // swapped order with hemispheres
  near(d.lat, 48.8582, 1e-6); near(d.lon, 2.2945, 1e-6);
  assert.equal(parseDMS("48 61 00 N 2 0 0 E"), null);
  assert.equal(parseDMS("hello world"), null);
});

test("formatting round trips", () => {
  const dms = formatDMS(SYDNEY.lat, SYDNEY.lon);
  const back = parseDMS(dms);
  near(back.lat, SYDNEY.lat, 2e-5); near(back.lon, SYDNEY.lon, 2e-5);
  const ddm = formatDDM(NYC.lat, NYC.lon);
  const b2 = parseDMS(ddm);
  near(b2.lat, NYC.lat, 2e-5); near(b2.lon, NYC.lon, 2e-5);
});

test("Plus Codes (Open Location Code)", () => {
  const code = olcEncode(EIFFEL.lat, EIFFEL.lon, 10);
  assert.match(code, /^8FW4V75V\+[2-9C-X]{2}$/);
  assert.equal(olcEncode(47.365590, 8.524997, 10), "8FVC9G8F+6X"); // Zurich example from the OLC spec
  const d = olcDecode(code);
  near(d.lat, EIFFEL.lat, 1.5e-4); near(d.lon, EIFFEL.lon, 1.5e-4);
});

test("parseAnyCoord recognises every format", () => {
  const cases = [
    ["48.858222, 2.2945", "Decimal"],
    ["48°51′29.6″N 2°17′40.2″E", "DMS"],
    [olcEncode(EIFFEL.lat, EIFFEL.lon), "Plus Code"],
    ["31U DQ 48251 11935", "MGRS"],
    ["31U 448252 5411935", "UTM"],
    ["JN18du", "Maidenhead"],
    ["geohash:u09tunqu8", "Geohash"],
  ];
  for (const [txt, fmt] of cases) {
    const r = parseAnyCoord(txt);
    assert.ok(r, txt);
    assert.equal(r.format, fmt, txt);
    near(r.lat, EIFFEL.lat, 0.03, txt); near(r.lon, EIFFEL.lon, 0.05, txt);
  }
  assert.equal(parseAnyCoord("coffee shop"), null);
  assert.equal(parseAnyCoord("restaurant"), null); // words are not geohashes
  // short plus code with a reference point
  const s = parseAnyCoord(olcEncode(EIFFEL.lat, EIFFEL.lon).slice(4), [2.3, 48.86]);
  near(s.lat, EIFFEL.lat, 2e-4);
});

test("allFormats lists every format", () => {
  const f = allFormats(EIFFEL.lat, EIFFEL.lon);
  assert.equal(f.length, 8);
  assert.ok(f.every(([k, v]) => k && v));
});
