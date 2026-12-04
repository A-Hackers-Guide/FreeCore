import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import { N, SHIPS, cells, canPlace, validFleet, randomFleet, newBoard, fire, view, allSunk, shipsLeft, remainingLens, aiShot, aiSalvo, shotCount } from "../logic/fleet.js";

const fixed = () => [
  { id: "corsair", x: 0, y: 0, dir: 0 },
  { id: "tidecutter", x: 0, y: 2, dir: 1 },
  { id: "kestrel", x: 5, y: 5, dir: 0 },
  { id: "lantern", x: 9, y: 7, dir: 1 },
  { id: "skiff", x: 3, y: 9, dir: 0 },
];

test("ship cells across and down", () => {
  assert.deepEqual(cells({ id: "kestrel", x: 2, y: 3, dir: 0 }), [32, 33, 34]);
  assert.deepEqual(cells({ id: "skiff", x: 9, y: 8, dir: 1 }), [89, 99]);
});

test("placement rejects out of bounds and overlaps", () => {
  const ships = fixed();
  assert.equal(validFleet(ships), true);
  assert.equal(canPlace(ships, { id: "corsair", x: 6, y: 0, dir: 0 }), false, "runs off the right edge");
  assert.equal(canPlace(ships, { id: "corsair", x: 5, y: 0, dir: 0 }), true, "touches the edge exactly");
  assert.equal(canPlace(ships, { id: "skiff", x: 9, y: 9, dir: 1 }), false, "runs off the bottom");
  assert.equal(canPlace(ships, { id: "skiff", x: -1, y: 4, dir: 0 }), false);
  assert.equal(canPlace(ships, { id: "skiff", x: 0, y: 3, dir: 0 }), false, "overlaps the tidecutter");
  assert.equal(canPlace(ships, { id: "corsair", x: 1, y: 0, dir: 0 }), true, "a ship can move over its own old spot");
  const bad = fixed(); bad[4] = { id: "skiff", x: 0, y: 0, dir: 1 };
  assert.equal(validFleet(bad), false);
  assert.equal(validFleet(fixed().slice(0, 4)), false);
});

test("random fleets are always valid and vary", () => {
  const rng = mulberry32(42), seen = new Set();
  for (let i = 0; i < 500; i++) { const f = randomFleet(rng); assert.ok(validFleet(f)); seen.add(JSON.stringify(f)); }
  assert.ok(seen.size > 490);
});

test("shot results: miss, hit, repeat, invalid, sunk, win", () => {
  const b = newBoard(fixed());
  assert.equal(fire(b, 98).result, "miss");
  assert.equal(fire(b, 98).result, "repeat");
  assert.equal(fire(b, 100).result, "invalid");
  assert.equal(fire(b, 93).result, "hit");
  const r = fire(b, 94);
  assert.equal(r.result, "sunk"); assert.equal(r.ship.id, "skiff"); assert.equal(r.won, false);
  assert.equal(shipsLeft(b), 4);
  assert.deepEqual(remainingLens(b).sort(), [3, 3, 4, 5]);
  const v = view(b);
  assert.equal(v[93], 3); assert.equal(v[98], 1); assert.equal(v[0], 0);
  let last;
  for (const s of b.ships) for (const c of cells(s)) if (!b.shots[c]) last = fire(b, c);
  assert.equal(last.result, "sunk"); assert.equal(last.won, true);
  assert.equal(allSunk(b), true);
  assert.equal(shotCount(b), 18);
});

for (const diff of [0, 1, 2]) {
  test(`AI (diff ${diff}) never repeats a cell and always finishes`, () => {
    const rng = mulberry32(7 + diff);
    let total = 0;
    for (let g = 0; g < 40; g++) {
      const b = newBoard(randomFleet(rng));
      const seen = new Set();
      while (!allSunk(b)) {
        const s = aiShot(view(b), remainingLens(b), diff, rng);
        assert.ok(s >= 0 && s < N * N);
        assert.ok(!seen.has(s), "repeated " + s);
        seen.add(s);
        assert.notEqual(fire(b, s).result, "repeat");
      }
      total += seen.size;
    }
    const avg = total / 40;
    if (diff === 2) assert.ok(avg < 62, "hard averages " + avg);
    if (diff === 1) assert.ok(avg < 75, "normal averages " + avg);
  });
}

test("smarter levels need fewer shots on average", () => {
  const avg = (diff) => {
    const rng = mulberry32(99); let t = 0;
    for (let g = 0; g < 60; g++) { const b = newBoard(randomFleet(rng)); while (!allSunk(b)) fire(b, aiShot(view(b), remainingLens(b), diff, rng)); t += shotCount(b); }
    return t / 60;
  };
  const e = avg(0), n = avg(1), h = avg(2);
  assert.ok(e > n && n > h, `easy ${e} normal ${n} hard ${h}`);
});

test("AI salvo shots are distinct and untouched", () => {
  const rng = mulberry32(3);
  const b = newBoard(randomFleet(rng));
  for (let turn = 0; turn < 40 && !allSunk(b); turn++) {
    const shots = aiSalvo(b, shipsLeft(b), 2, rng);
    assert.equal(new Set(shots).size, shots.length);
    for (const s of shots) { assert.equal(b.shots[s], 0); fire(b, s); }
  }
  assert.equal(SHIPS.length, 5);
});
