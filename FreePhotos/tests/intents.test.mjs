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

test("Send in FreeMessenger: never offered or sent for vault or hidden photos", async () => {
  const { messengerAllowed } = await import("../safety.js");
  assert.equal(messengerAllowed({ id: "p1", kind: "image" }), true);
  for (const it of [null, undefined, "x", { enc: true }, { hidden: true }, { enc: { iv: "a" }, hidden: false }]) assert.equal(messengerAllowed(it), false, JSON.stringify(it));
  const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").split(String.fromCharCode(13)).join("");
  assert.match(read("viewer.js"), /messengerAllowed\(it\) \? \{ label: "Send in FreeMessenger"/);
  assert.match(read("views.js"), /items\.every\(messengerAllowed\) \? \{ label: "Send in FreeMessenger"/);
  const share = read("share.js");
  const one = share.slice(share.indexOf("export async function messengerItem("));
  assert.match(one.slice(0, 200), /if \(!messengerAllowed\(item\)\)/);
  const many = share.slice(share.indexOf("export async function messengerItems("));
  assert.match(many.slice(0, 250), /items\.some\(\(it\) => !messengerAllowed\(it\)\)/);
});
