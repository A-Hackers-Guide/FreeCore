// Tests for routeChunks (along-route searches). Run:  node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { routeChunks, cumulative, snapToLine } from "../geo.js";

// 100 km due east along the equator, a point every ~1.1 km
const line = Array.from({ length: 91 }, (_, i) => [i * 0.01, 0]);

test("chunks cover the whole line with padding", () => {
  const cum = cumulative(line);
  const boxes = routeChunks(line, cum, { step: 12000, pad: 500 });
  assert.ok(boxes.length >= 8 && boxes.length <= 10, String(boxes.length));
  assert.ok(boxes[0][0] < 0 && boxes[0][1] < 0 && boxes[0][3] > 0);
  assert.ok(boxes.at(-1)[2] > 0.9);
  // every vertex is inside some box
  for (const [lon, lat] of line) assert.ok(boxes.some((b) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3]));
});

test("ranges keep only parts of the line", () => {
  const cum = cumulative(line);
  const boxes = routeChunks(line, cum, { step: 12000, pad: 0, ranges: [[40000, 60000]] });
  assert.ok(boxes.length >= 1 && boxes.length <= 3);
  assert.ok(boxes[0][0] >= 0.35 && boxes.at(-1)[2] <= 0.55, JSON.stringify(boxes));
  assert.deepEqual(routeChunks(line, cum, { ranges: [[500000, 600000]] }), []);
});

test("snapping gives distance along and off the line", () => {
  const cum = cumulative(line);
  const s = snapToLine([0.5, 0.0009], line, cum);
  assert.ok(Math.abs(s.along - 55660) < 200, String(s.along));
  assert.ok(Math.abs(s.dist - 100) < 2, String(s.dist));
});
