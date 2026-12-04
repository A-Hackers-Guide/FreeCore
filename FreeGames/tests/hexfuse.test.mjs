import test from "node:test";
import assert from "node:assert/strict";
import { makeBoard, slide, DIRS, gem, prism, cracked, fuseResult, canMove, newGame, play, dirFromAngle, spawn } from "../logic/hexfuse.js";
import { mulberry32 } from "../lib/rng.js";

const B2 = makeBoard(2);
const empty = (b = B2) => new Array(b.size).fill(null);
const put = (tiles, q, r, t, b = B2) => { tiles[b.at(q, r)] = t; return tiles; };
const get = (tiles, q, r, b = B2) => tiles[b.at(q, r)];

test("board sizes: radius 2 = 19 cells, radius 3 = 37", () => {
  assert.equal(makeBoard(2).size, 19);
  assert.equal(makeBoard(3).size, 37);
  assert.equal(B2.nbrs[B2.at(0, 0)].length, 6);
  assert.equal(B2.nbrs[B2.at(2, 0)].length, 3);
});

test("a lone gem in the centre slides to the edge in all six directions", () => {
  const edge = { n: [0, -2], s: [0, 2], ne: [2, -2], sw: [-2, 2], nw: [-2, 0], se: [2, 0] };
  for (const d of DIRS) {
    const t = put(empty(), 0, 0, gem(1, 7));
    const res = slide(B2, t, d.id);
    assert.ok(res.moved, d.id);
    assert.equal(get(res.tiles, 0, 0), null);
    const [q, r] = edge[d.id];
    assert.equal(get(res.tiles, q, r)?.id, 7, d.id);
    assert.equal(res.tiles.filter(Boolean).length, 1);
  }
});

test("equal gems fuse once per move; the leading pair fuses first", () => {
  // a line of three rank-1 gems along the N-S axis (q = 0)
  const t = empty();
  put(t, 0, -1, gem(1, 1)); put(t, 0, 0, gem(1, 2)); put(t, 0, 1, gem(1, 3));
  const res = slide(B2, t, "n");
  assert.equal(get(res.tiles, 0, -2).v, 2);
  assert.equal(get(res.tiles, 0, -1).v, 1);
  assert.equal(res.fusions.length, 1);
  assert.equal(res.score, 20);
  // 2,1,1 sliding north: the 1s fuse into a 2 but not into the leading 2 in the same move
  const u = empty();
  put(u, 0, -2, gem(2, 1)); put(u, 0, -1, gem(1, 2)); put(u, 0, 0, gem(1, 3));
  const r2 = slide(B2, u, "n");
  assert.equal(get(r2.tiles, 0, -2).v, 2);
  assert.equal(get(r2.tiles, 0, -1).v, 2);
  assert.equal(r2.tiles.filter(Boolean).length, 2);
  // unequal gems never fuse
  const w = put(put(empty(), 1, -2, gem(1, 1)), 1, -1, gem(2, 2));
  assert.equal(slide(B2, w, "n").moved, false);
});

test("diagonal lines work (NE / SW / NW / SE)", () => {
  const t = empty();
  put(t, -2, 2, gem(3, 1)); put(t, 0, 0, gem(3, 2)); // on the SW-NE diagonal
  const res = slide(B2, t, "ne");
  assert.equal(get(res.tiles, 2, -2).v, 4);
  const sw = slide(B2, t, "sw");
  assert.equal(get(sw.tiles, -2, 2).v, 4);
  const u = put(put(empty(), -2, 1, gem(1, 1)), 1, 1, gem(1, 2)); // r = 1 row, NW-SE axis
  assert.equal(get(slide(B2, u, "se").tiles, 1, 1).v, 2);
  assert.equal(get(slide(B2, u, "nw").tiles, -2, 1).v, 2);
});

test("fuse rules: prism fuses with any gem once, prism+prism = rank 2, cracked only with prism", () => {
  assert.equal(fuseResult(gem(4), gem(4)), 5);
  assert.equal(fuseResult(gem(4), gem(3)), 0);
  assert.equal(fuseResult(prism(), gem(6)), 7);
  assert.equal(fuseResult(gem(6), prism()), 7);
  assert.equal(fuseResult(prism(), prism()), 2);
  assert.equal(fuseResult(gem(3), cracked(3)), 0);
  assert.equal(fuseResult(prism(), cracked(3)), 4);
  assert.equal(fuseResult(cracked(3), gem(3)), 0);
  // a prism in the middle fuses with the leader, then the result is not re-fused
  const t = empty();
  put(t, 0, -2, gem(5, 1)); put(t, 0, -1, prism(2)); put(t, 0, 0, gem(6, 3));
  const res = slide(B2, t, "n");
  assert.equal(get(res.tiles, 0, -2).v, 6);
  assert.equal(get(res.tiles, 0, -2).k, "g");
  assert.equal(get(res.tiles, 0, -1).v, 6);
  assert.equal(res.fusions[0].prism, true);
});

test("cracked tiles stay put, block slides and thaw after two nearby fusions", () => {
  const t = empty();
  put(t, 0, 0, cracked(3, 9));
  put(t, 0, 1, gem(1, 1)); put(t, 0, 2, gem(1, 2));
  const r1 = slide(B2, t, "n");
  assert.equal(get(r1.tiles, 0, 0).k, "c"); // still cracked (one hit left)
  assert.equal(get(r1.tiles, 0, 0).h, 1);
  assert.equal(get(r1.tiles, 0, 1).v, 2); // the 1s fused just below it, blocked
  // second fusion next to it frees it into a normal gem
  const t2 = r1.tiles.map((x) => (x ? { ...x } : null));
  put(t2, 1, -2, gem(5, 4)); put(t2, 1, -1, gem(2, 5)); put(t2, 1, 0, gem(2, 6));
  const r2 = slide(B2, t2, "n");
  assert.equal(get(r2.tiles, 0, 0).k, "g");
  assert.equal(get(r2.tiles, 0, 0).v, 3);
  assert.deepEqual(r2.freed, [B2.at(0, 0)]);
  // a prism shatters a cracked tile directly
  const t3 = put(put(empty(), 0, -2, cracked(4, 1)), 0, 1, prism(2));
  const r3 = slide(B2, t3, "n");
  assert.equal(get(r3.tiles, 0, -2).k, "g");
  assert.equal(get(r3.tiles, 0, -2).v, 5);
});

test("no-move detection", () => {
  // a full board with no equal neighbours and no prism → stuck
  const t = empty();
  B2.cells.forEach((c, i) => { t[i] = gem(((c.q - c.r) % 3 + 3) % 3 === 0 ? 1 : ((c.q - c.r) % 3 + 3) % 3 === 1 ? 2 : 3, i + 1); });
  for (const i of B2.cells.keys()) for (const n of B2.nbrs[i]) assert.notEqual(t[i].v, t[n].v);
  assert.equal(canMove(B2, t), false);
  // replace one tile with a prism → moves exist again
  t[B2.at(0, 0)] = prism(99);
  assert.equal(canMove(B2, t), true);
  // one hole → can move
  const u = t.slice(); u[B2.at(0, 0)] = null;
  assert.equal(canMove(B2, u), true);
});

test("swipe angles snap to six directions", () => {
  assert.equal(dirFromAngle(-90), "n");
  assert.equal(dirFromAngle(90), "s");
  assert.equal(dirFromAngle(0) === "ne" || dirFromAngle(0) === "se", true);
  assert.equal(dirFromAngle(-40), "ne");
  assert.equal(dirFromAngle(20), "se");
  assert.equal(dirFromAngle(170), "sw");
  assert.equal(dirFromAngle(-170), "nw");
  assert.equal(dirFromAngle(200), "nw");
});

test("spawns are deterministic for a seed and move sequence; state round-trips through JSON", () => {
  const seq = ["n", "se", "sw", "s", "ne", "nw", "n", "s", "se", "sw", "q"].filter((d) => d !== "q");
  const run = (seed) => {
    let s = newGame(2, seed, { cracks: true });
    const log = [JSON.stringify(s.tiles)];
    for (let k = 0; k < 60; k++) {
      const d = seq[k % seq.length];
      const p = play(JSON.parse(JSON.stringify(s)), d, { cracks: true }) || play(s, seq[(k + 1) % seq.length], { cracks: true });
      if (!p) break;
      s = p.state; log.push(JSON.stringify(s.tiles));
    }
    return log;
  };
  assert.deepEqual(run(12345), run(12345));
  assert.notDeepEqual(run(12345), run(54321));
  // spawn picks only empty cells
  const rng = mulberry32(1);
  let t = empty();
  for (let i = 0; i < 19; i++) { const s = spawn(B2, t, rng, i + 1, {}); assert.ok(s); assert.equal(t[s.cell], null); t = s.tiles; }
  assert.equal(spawn(B2, t, rng, 50, {}), null);
});

test("random play always ends in a stuck board with consistent score", () => {
  for (let seed = 1; seed <= 5; seed++) {
    const r = mulberry32(seed * 77);
    let s = newGame(2, seed, { cracks: true });
    let guard = 0;
    while (canMove(makeBoard(2), s.tiles) && guard++ < 5000) {
      const p = play(s, DIRS[r.int(6)].id, { cracks: true });
      if (p) s = p.state;
    }
    assert.ok(guard < 5000);
    assert.equal(s.tiles.every(Boolean), true);
    assert.ok(s.score > 0 && s.moves > 10);
  }
});
