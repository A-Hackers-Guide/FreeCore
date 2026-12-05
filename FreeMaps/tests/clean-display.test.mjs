import test from "node:test";
import assert from "node:assert/strict";
import { adultMeta, hideAdultPlaces } from "../cleanview.js";
import { cleanIf } from "../../core/clean.js";

test("adultMeta flags adult OSM tags only", () => {
  assert.deepEqual(adultMeta({ tags: { shop: "erotic" } }), { adult: true });
  assert.deepEqual(adultMeta({ tags: { amenity: "stripclub" } }), { adult: true });
  assert.deepEqual(adultMeta({ tags: { amenity: "brothel" } }), { adult: true });
  assert.deepEqual(adultMeta({ tags: { amenity: "swingerclub" } }), { adult: true });
  assert.deepEqual(adultMeta({ tags: { adult: "yes", shop: "kiosk" } }), { adult: true });
  assert.deepEqual(adultMeta({ tags: { amenity: "cafe" } }), {});
  assert.deepEqual(adultMeta({}), {});
  assert.deepEqual(adultMeta(null), {});
});

test("hideAdultPlaces drops adult results, keeps the rest, does not mutate", () => {
  const list = [
    { id: 1, name: "Cafe", tags: { amenity: "cafe" } },
    { id: 2, name: "X", tags: { shop: "erotic" } },
    { id: 3, name: "Y", tags: { adult: "yes" } },
    { id: 4, name: "Park" },
  ];
  const out = hideAdultPlaces(list);
  assert.deepEqual(out.map((p) => p.id), [1, 4]);
  assert.equal(list.length, 4);
});

test("cleanIf masks at display time and passes non-strings through", () => {
  assert.equal(cleanIf("what the fuck"), "what the f***");
  assert.equal(cleanIf(undefined), undefined);
  assert.equal(cleanIf("Essex Road"), "Essex Road");
});
