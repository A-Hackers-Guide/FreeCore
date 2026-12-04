import test from "node:test";
import assert from "node:assert/strict";
import { cellOf, rowOf, CLASSIC, checkLayout, generate, move, jumpsOf, finishable, tallestLadder, cleanState, LAST } from "../logic/treetop.js";
import { mulberry32 } from "../lib/rng.js";

test("path snakes from bottom-left (1) to top-left (100)", () => {
  assert.deepEqual(cellOf(1), { row: 0, col: 0 });
  assert.deepEqual(cellOf(10), { row: 0, col: 9 });
  assert.deepEqual(cellOf(11), { row: 1, col: 9 });
  assert.deepEqual(cellOf(20), { row: 1, col: 0 });
  assert.deepEqual(cellOf(21), { row: 2, col: 0 });
  assert.deepEqual(cellOf(100), { row: 9, col: 0 });
  // neighbouring squares are always next to each other on the grid
  for (let n = 1; n < 100; n++) { const a = cellOf(n), b = cellOf(n + 1); assert.equal(Math.abs(a.row - b.row) + Math.abs(a.col - b.col), 1, "step " + n); }
  assert.equal(rowOf(55), 5);
});

test("classic tree follows every rule and never changes", () => {
  assert.deepEqual(checkLayout(CLASSIC), []);
  assert.equal(CLASSIC.ladders.length, 7); assert.equal(CLASSIC.vines.length, 8);
  assert.deepEqual(tallestLadder(CLASSIC), [13, 46]);
  assert.ok(Object.isFrozen(CLASSIC));
});

test("generated trees obey the rules, differ by seed and are deterministic", () => {
  const seen = new Set();
  for (let s = 1; s <= 60; s++) {
    const L = generate(mulberry32(s));
    assert.deepEqual(checkLayout(L), [], "seed " + s);
    assert.ok(L.ladders.length >= 6 && L.vines.length >= 6);
    const used = new Set();
    for (const [a, b] of [...L.ladders, ...L.vines]) {
      for (const x of [a, b]) { assert.ok(x > 1 && x < 100); assert.ok(!used.has(x), "no chains / shared squares"); used.add(x); }
    }
    for (const [a, b] of L.ladders) assert.ok(b > a);
    for (const [a, b] of L.vines) assert.ok(b < a);
    seen.add(JSON.stringify(L));
  }
  assert.ok(seen.size > 50, "seeds give different trees");
  assert.deepEqual(generate(mulberry32(9)), generate(mulberry32(9)));
});

test("checkLayout catches broken trees", () => {
  assert.ok(checkLayout({ ladders: [[1, 20]], vines: [] }).length);
  assert.ok(checkLayout({ ...CLASSIC, ladders: [...CLASSIC.ladders, [25, 60]] }).some((e) => /used twice/.test(e)), "chain");
  assert.ok(checkLayout({ ladders: CLASSIC.ladders, vines: [...CLASSIC.vines.slice(0, 7), [30, 34]] }).some((e) => /down/.test(e)));
  // vines on all of 94..99 make 100 unreachable with exact rolls
  const blocked = { ladders: CLASSIC.ladders, vines: [[94, 2 + 4], [95, 7], [96, 8], [97, 9], [98, 11], [99, 12]] };
  assert.equal(finishable(blocked), false);
  assert.ok(checkLayout(blocked).includes("not finishable"));
});

test("moving, ladders and vines", () => {
  const j = jumpsOf(CLASSIC);
  assert.deepEqual(move(0, 3, "exact", j), { path: [1, 2, 3], end: 3, jump: null, blocked: false, bounced: false });
  const up = move(1, 3, "exact", j);
  assert.equal(up.end, 25); assert.deepEqual(up.jump, { from: 4, to: 25, kind: "ladder" });
  const down = move(22, 5, "exact", j);
  assert.equal(down.end, 5); assert.equal(down.jump.kind, "vine");
});

test("finishing rules: exact, bounce, any", () => {
  const none = new Map();
  assert.deepEqual(move(97, 5, "exact", none), { path: [], end: 97, jump: null, blocked: true, bounced: false });
  assert.equal(move(97, 3, "exact", none).end, 100);
  const b = move(97, 5, "bounce", none);
  assert.deepEqual(b.path, [98, 99, 100, 99, 98]); assert.equal(b.end, 98); assert.ok(b.bounced);
  assert.equal(move(97, 5, "any", none).end, 100);
  // a bounce can land on a vine top
  assert.equal(move(97, 4, "bounce", jumpsOf(CLASSIC)).end, 41);
  assert.equal(LAST, 100);
});

test("saved games are validated", () => {
  const good = { layout: CLASSIC, players: [{ pos: 10 }, { pos: 0 }], turn: 1, rolls: 4, last: 3 };
  const c = cleanState(good, 2);
  assert.equal(c.turn, 1); assert.equal(c.players[0].pos, 10); assert.equal(c.players[1].slid, 0);
  assert.equal(cleanState(good, 3), null, "wrong player count");
  assert.equal(cleanState({ ...good, layout: { ladders: [], vines: [] } }, 2), null);
  assert.equal(cleanState(null, 2), null);
  assert.equal(cleanState({ ...good, players: [{ pos: 100 }, { pos: 3 }] }, 2), null, "finished game");
  assert.equal(cleanState({ ...good, players: [{ pos: 400 }, { pos: -3 }] }, 2).players[0].pos, 0);
});
