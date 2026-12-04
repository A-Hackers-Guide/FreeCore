// "Show on FreeMaps": coordinates only, never for vault or hidden photos.
//   node --test FreePhotos/tests/intents.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapActionFor } from "../safety.js";

test("mapActionFor: a FreeMaps link with only the photo's coordinates", () => {
  const a = mapActionFor({ id: "p1", name: "IMG_0001.jpg", gps: { lat: 40.6892, lon: -74.0445 }, tags: ["family"], blob: {} });
  assert.equal(a.app, "maps");
  assert.equal(a.url, "/FreeCore/FreeMaps/#/@40.689200,-74.044500,16z?q=Photo%20location");
  assert.ok(!a.url.includes("IMG") && !a.url.includes("family") && !a.url.includes("p1"));
});

test("never for vault, hidden, or photos without a usable location", () => {
  for (const it of [null, {}, { gps: null }, { gps: "x" }, { gps: { lat: 91, lon: 0 } }, { gps: { lat: "a", lon: 1 } },
    { enc: true, gps: { lat: 1, lon: 2 } }, { hidden: true, gps: { lat: 1, lon: 2 } }]) assert.equal(mapActionFor(it), null, JSON.stringify(it));
});

test("the viewer asks first when map previews are off and opens only the checked route", () => {
  const v = readFileSync(new URL("../viewer.js", import.meta.url), "utf8").split(String.fromCharCode(13)).join("");
  const fn = v.slice(v.indexOf("export async function showOnMaps"), v.indexOf("\n}\n", v.indexOf("export async function showOnMaps")));
  assert.ok(fn.length > 20, "showOnMaps found");
  assert.match(fn, /mapActionFor\(/);
  assert.match(fn, /mapPreviews/);
  assert.match(fn, /openIn\("maps"/);
});
