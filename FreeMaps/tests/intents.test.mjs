// Cross-app actions on the FreeMaps place sheet: "Weather here" (FreeWeather)
// and "Add to calendar as location" (a FreeNotes draft). Only the name, address
// and coordinates travel.   node --test FreeMaps/tests/intents.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { placeActions, PLACE_ACTIONS } from "../msgcard.js";
import { parseHashLaunch } from "../../FreeWeather/safe.js";
import { readInvite } from "../../FreeNotes/msgcard.js";

test("placeActions: weather here + calendar draft for the place", () => {
  const acts = placeActions({ name: "Big Ben", address: "Westminster, London", lat: 51.500729, lon: -0.124625, phone: "+44 1", tags: { secret: 1 } });
  assert.deepEqual(acts.map((a) => a.id), PLACE_ACTIONS);
  const w = acts[0];
  assert.ok(w.url.startsWith("/FreeCore/FreeWeather/#/?lat="));
  assert.deepEqual(parseHashLaunch(w.route), { place: { lat: 51.5007, lon: -0.1246, name: "Big Ben" } });
  const n = acts[1];
  assert.ok(n.url.startsWith("/FreeCore/FreeNotes/#/calendar?new="));
  const inv = readInvite(n.route.split("?new=")[1]);
  assert.equal(inv.where, "Big Ben, Westminster, London");
  assert.match(inv.start, /^\d{4}-\d\d-\d\dT12:00$/);
  for (const a of acts) assert.ok(!a.route.includes("44") || a.route.includes("lat"), "no phone");
});

test("dropped pins use their title/address; bad places give nothing", () => {
  const acts = placeActions({ pin: true, title: "My spot", lat: 1, lon: 2 });
  assert.equal(parseHashLaunch(acts[0].route).place.name, "My spot");
  assert.equal(parseHashLaunch(placeActions({ pin: true, lat: 1, lon: 2 })[0].route).place.name, "1.00000, 2.00000");
  for (const bad of [null, 5, {}, { lat: 91, lon: 0 }, { lat: "x", lon: 1 }, { name: "x", lat: NaN, lon: 1 }]) assert.deepEqual(placeActions(bad), []);
  for (const a of placeActions({ name: "javascript:alert(1)", address: "<img src=x>", lat: 1, lon: 2 })) {
    assert.ok(a.url.startsWith("/FreeCore/Free") && !/javascript:/i.test(decodeURIComponent(a.route.split("=").slice(0, 4).join("="))));
  }
});
