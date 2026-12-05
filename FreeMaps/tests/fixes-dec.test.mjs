// Fixes from hands-on use of the live app (December 2026): directions without
// location permission, route fitting around the sheet / panel, US English
// wording, and readable labels on the recoloured Light and Dark maps.
// Run:  node --test tests/fixes-dec.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { knownBox, fitPadding } from "../viewlogic.js";
import { recolorPixel } from "../map.js";

const dir = fileURLToPath(new URL("..", import.meta.url));
const src = (f) => readFileSync(dir + f, "utf8");

/* ---------------- 1. directions without location: show what we know */
test("knownBox: destination only (no location fix) is the destination itself", () => {
  const pts = [{ me: true, label: "Your location" }, { lat: 40.74844, lon: -73.985664, label: "Empire State Building" }];
  assert.deepEqual(knownBox(pts, null), [-73.985664, 40.74844, -73.985664, 40.74844]);
});
test("knownBox: a typed start and the destination span both; empty and broken points are ignored", () => {
  const pts = [{ lat: 40.757261, lon: -73.9859, label: "Times Square" }, { label: "" }, { lat: null, lon: null }, { lat: "x", lon: 1 }, { lat: 40.74844, lon: -73.985664 }];
  assert.deepEqual(knownBox(pts, null), [-73.9859, 40.74844, -73.985664, 40.757261]);
});
test("knownBox: 'Your location' counts once there is a fix; nothing known -> null", () => {
  assert.deepEqual(knownBox([{ me: true }, { lat: 1, lon: 2 }], { lat: 3, lon: 4 }), [2, 1, 4, 3]);
  assert.equal(knownBox([{ me: true }, { label: "" }], null), null);
  assert.equal(knownBox([], null), null);
  assert.equal(knownBox(null, null), null);
});
test("directions: a location failure shows the compact notice and moves the map to the known points", () => {
  const s = src("directions.js");
  // The location error no longer goes through the big red error box.
  assert.ok(!/D\.error = e\.message \+ " You can also type a starting point\."/.test(s));
  assert.match(s, /D\.locError = e;/);
  assert.match(s, /locNotice\(D\.locError,/);
  assert.match(s, /"Type a starting point"/);
  // showKnown() runs while locating, after the failure and while points are missing.
  const sync = s.slice(s.indexOf("const sync = async"), s.indexOf("app.onLeave(", s.indexOf("const sync = async")));
  assert.ok((sync.match(/showKnown\(\)/g) || []).length >= 3, "showKnown called in sync");
  assert.match(src("style.css"), /\.fm-locnote \{/);
});

/* ---------------- 2. route fit leaves room for markers, top bar, sheet and buttons */
test("fitPadding: adds room for pins above the route and the map buttons on phones", () => {
  const phone = fitPadding({ top: 16, right: 24, bottom: 461, left: 24 }, { mobile: true });
  assert.deepEqual(phone, { top: 64, right: 68, bottom: 477, left: 40 });
  const desk = fitPadding({ top: 40, right: 70, bottom: 40, left: 442 }, { mobile: false });
  assert.deepEqual(desk, { top: 88, right: 86, bottom: 56, left: 458 });
  // Junk in -> still numbers.
  assert.deepEqual(fitPadding({ top: NaN, right: -5 }, {}), { top: 48, right: 16, bottom: 16, left: 16 });
});
test("app.fitBounds pads with fitPadding(app.padding())", () => {
  assert.match(src("app.js"), /map\.fitBounds\(bbox, \{ padding: fitPadding\(app\.padding\(\), \{ mobile: isMobile\(\) \}\), maxZoom \}\)/);
});

/* ---------------- 3. US English */
test("avoid chips say Highways (the option id stays 'highways')", () => {
  // api.js needs the browser (core.js), so read its source.
  assert.match(src("api.js"), /export const AVOID_LABELS = \{ tolls: "Tolls", highways: "Highways", ferries: "Ferries", unpaved: "Unpaved roads" \};/);
});
test("no UK-only words left in FreeMaps' user-facing strings", () => {
  const UK = /\b(motorways?|colours?|coloured|favourites?|car park|centred?|centre's|licence|recognised|Re-centre|postcode)\b/i;
  const LIT = /"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;
  // Internal ids / OSM keys / search keywords that are allowed to stay.
  const ok = new Set(['"favourites"', '"motorway"', '"centre"', '"addr:postcode"', '"Favourites"']);
  const bad = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".js") && n !== "sw.js")) {
    for (const lit of src(f).match(LIT) || []) {
      if (ok.has(lit) || !UK.test(lit)) continue;
      if (/^`?\^\(/.test(lit.slice(1))) continue; // regex-like OSM tag lists
      bad.push(f + ": " + lit.slice(0, 90));
    }
  }
  assert.match(src("directions.js"), /" · CANCELED"/);
  assert.match(src("offline.js"), /"Download canceled"/);
  // "Favourites" may only appear as the old stored name being migrated.
  assert.deepEqual(bad, []);
  assert.match(src("data.js"), /fav\.name === "Favourites"\) fav\.name = "Favorites"/);
});

/* ---------------- 4. labels stay readable on the recoloured maps */
const lum = ([r, g, b]) => {
  const f = (v) => { v = Math.max(0, Math.min(255, v)) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const px = (rgb, mode) => [...recolorPixel(rgb[0], rgb[1], rgb[2], mode)];
const LAND = [242, 239, 233], ROAD = [255, 255, 255], LABEL = [85, 85, 85], PLACE = [110, 110, 110];
test("Light map: street and place names keep at least 4.5:1 contrast on land and roads", () => {
  for (const bg of [LAND, ROAD]) {
    assert.ok(contrast(px(LABEL, "light"), px(bg, "light")) >= 4.5, "street label");
    assert.ok(contrast(px(PLACE, "light"), px(bg, "light")) >= 4.5, "place label");
  }
  // Still a light, muted style: the background stays pale.
  assert.ok(lum(px(LAND, "light")) > 0.8);
});
test("Dark map: labels keep at least 4.5:1 contrast and the background is dark", () => {
  for (const bg of [LAND, ROAD]) assert.ok(contrast(px(LABEL, "dark"), px(bg, "dark")) >= 4.5);
  assert.ok(lum(px(LAND, "dark")) < 0.05);
});
test("recolorPixel writes into the out array (no allocation per pixel) and stays in range", () => {
  const out = [0, 0, 0];
  assert.equal(recolorPixel(10, 20, 30, "light", out), out);
  for (const m of ["light", "dark"]) for (const c of [[0, 0, 0], [255, 255, 255], [170, 211, 223], [255, 0, 0]]) {
    for (const v of recolorPixel(...c, m)) assert.ok(v >= 0 && v <= 255.0001, `${m} ${c} -> ${v}`);
  }
});
