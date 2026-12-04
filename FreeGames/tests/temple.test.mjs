import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUTS, newDeal, isFree, findPair, deal, KINDS } from "../logic/temple.js";
import { mulberry32 } from "../lib/rng.js";
test("layouts: even counts, unique positions, fit the tile set", () => {
  for (const L of LAYOUTS) {
    assert.equal(L.pos.length % 2, 0, L.name);
    assert.ok(L.pos.length <= KINDS * 4);
    assert.equal(new Set(L.pos.map((p) => `${p.x},${p.y},${p.z}`)).size, L.pos.length);
  }
});
test("every deal can be won by replaying its order", () => {
  for (let li = 0; li < LAYOUTS.length; li++) for (let s = 1; s <= 15; s++) {
    const d = newDeal(li, mulberry32(s * 31 + li));
    assert.ok(d && d.kindAt, `deal ${li}/${s}`);
    const present = new Set(d.pos.map((_, i) => i));
    for (const [a, b] of d.order) {
      const arr = [...present];
      assert.ok(isFree(d.pos, a, arr) && isFree(d.pos, b, arr));
      assert.equal(d.kindAt.get(a), d.kindAt.get(b));
      present.delete(a); present.delete(b);
    }
    assert.equal(present.size, 0);
    assert.ok(findPair(d.pos, d.kindAt));
  }
});
test("reshuffle of a partial board is still solvable", () => {
  const d = newDeal(1, mulberry32(9));
  const rest = d.order.slice(20).flat();
  const r = deal(d.pos, rest, rest.map((i) => d.kindAt.get(i)), mulberry32(4));
  assert.ok(r); assert.equal(r.order.length * 2, rest.length);
});
