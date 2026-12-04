// Tests for listshare.js. Run:  node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { packList, unpackList, encodeList, decodeList, b64urlEncode, b64urlDecode } from "../listshare.js";

const list = { name: "Coffee spots", icon: "cafe", color: "#e8a317" };
const places = [
  { name: "Café Crème ☕", lat: 48.8566123, lon: 2.3522219, osm: "N123", note: "Best croissants", address: "1 Rue X" },
  { name: "Bean There", lat: -33.86882, lon: 151.20929 },
];

test("base64url round trip", () => {
  const b = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255, 62, 63]);
  const s = b64urlEncode(b);
  assert.ok(!/[+/=]/.test(s));
  assert.deepEqual([...b64urlDecode(s)], [...b]);
});

test("pack trims trailing empties and rounds", () => {
  const p = packList(list, places);
  assert.deepEqual(p.p[1], ["Bean There", -33.86882, 151.20929]);
  assert.equal(p.p[0][1], 48.85661);
  assert.equal(p.p[0][3], "N123");
});

test("encode/decode round trip (unicode, compression)", async () => {
  const code = await encodeList(list, places);
  assert.ok(/^[zj][A-Za-z0-9_-]+$/.test(code));
  const r = await decodeList(code);
  assert.deepEqual(r.list, list);
  assert.equal(r.places.length, 2);
  assert.equal(r.places[0].name, "Café Crème ☕");
  assert.equal(r.places[0].note, "Best croissants");
  assert.equal(r.places[1].osm, null);
});

test("big lists compress", async () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ name: "Bakery number " + i, lat: 48 + i / 1000, lon: 2 + i / 1000 }));
  const code = await encodeList(list, many);
  assert.equal(code[0], "z");
  assert.equal((await decodeList(code)).places.length, 300);
});

test("untrusted input is sanitised", () => {
  const r = unpackList({ n: "x".repeat(500), i: "<img onerror=1>", c: "red;background:url(x)", p: [["a", 95, 0], ["b", 10, 20, "javascript:1"], "junk", ["c", "1", "2"]] });
  assert.equal(r.list.name.length, 80);
  assert.equal(r.list.icon, "bookmark");
  assert.equal(r.list.color, "");
  assert.deepEqual(r.places.map((p) => p.name), ["b", "c"]);
  assert.equal(r.places[0].osm, null);
  assert.throws(() => unpackList({}));
});

test("damaged links give a friendly error", async () => {
  await assert.rejects(decodeList("q123"), /doesn't look like/);
  const code = await encodeList(list, places);
  await assert.rejects(decodeList(code.slice(0, code.length - 9)), /damaged/);
});
