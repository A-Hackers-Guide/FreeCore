// Homographies, warps, lens correction and quad helpers. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveLinear, homography, applyH, invert3, warpMap, warpQuad, quadAspect, orderQuad, quadOK, lensFn, perspectiveFn, IDENTITY_QUAD, isIdentityQuad } from "../geometry.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return { data: d, width: w, height: h }; };

test("solveLinear solves and detects singular systems", () => {
  const x = solveLinear([[2, 1], [1, 3]], [3, 5]);
  near(x[0], 0.8); near(x[1], 1.4);
  assert.equal(solveLinear([[1, 2], [2, 4]], [1, 2]), null);
});

test("homography maps the four points exactly and round-trips through its inverse", () => {
  const src = [[0, 0], [100, 0], [100, 80], [0, 80]];
  const dst = [[10, 5], [95, 12], [110, 90], [-4, 70]];
  const H = homography(src, dst);
  for (let i = 0; i < 4; i++) { const [u, v] = applyH(H, ...src[i]); near(u, dst[i][0], 1e-6); near(v, dst[i][1], 1e-6); }
  const Hi = invert3(H);
  for (const [x, y] of [[13, 27], [50, 40], [99, 1]]) { const [u, v] = applyH(H, x, y); const [bx, by] = applyH(Hi, u, v); near(bx, x, 1e-6); near(by, y, 1e-6); }
});

test("identity homography and identity quad", () => {
  const q = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const H = homography(q, q);
  near(H[0], 1); near(H[4], 1); near(H[1], 0); near(H[6], 0);
  assert.ok(isIdentityQuad(IDENTITY_QUAD()));
  assert.ok(isIdentityQuad(null));
  assert.ok(!isIdentityQuad([[0.1, 0], [1, 0], [1, 1], [0, 1]]));
});

test("warpQuad rectifies a region and keeps colours", () => {
  // left half red, right half blue
  const src = img(40, 20, (x) => (x < 20 ? [255, 0, 0] : [0, 0, 255]));
  const out = warpQuad(src, [[0, 0], [20, 0], [20, 20], [0, 20]], 10, 10); // the red square
  assert.equal(out.width, 10);
  const mid = (5 * 10 + 5) * 4;
  assert.ok(out.data[mid] > 200 && out.data[mid + 2] < 40);
});

test("warpMap leaves pixels mapped outside transparent", () => {
  const src = img(4, 4, () => [10, 20, 30]);
  const out = warpMap(src, 4, 4, (x, y) => (x < 2 ? [x, y] : null));
  assert.equal(out.data[3], 255);
  assert.equal(out.data[(0 * 4 + 3) * 4 + 3], 0);
});

test("quad helpers: aspect, ordering, convexity", () => {
  near(quadAspect([[0, 0], [200, 0], [200, 100], [0, 100]]), 2);
  assert.deepEqual(orderQuad([[10, 10], [0, 10], [10, 0], [0, 0]]), [[0, 0], [10, 0], [10, 10], [0, 10]]);
  assert.ok(quadOK([[0, 0], [10, 0], [10, 10], [0, 10]]));
  assert.ok(!quadOK([[0, 0], [10, 10], [10, 0], [0, 10]])); // bow-tie
});

test("lens correction keeps the centre and stays inside the frame", () => {
  for (const k of [-1, -0.5, 0.5, 1]) {
    const f = lensFn(k, 200, 100);
    const [cx, cy] = f(100, 50); near(cx, 100, 1e-9); near(cy, 50, 1e-9);
    for (const [x, y] of [[0, 0], [200, 0], [200, 100], [0, 100]]) { const [sx, sy] = f(x, y); assert.ok(sx >= -1e-6 && sx <= 200 + 1e-6 && sy >= -1e-6 && sy <= 100 + 1e-6, `k=${k} corner → ${sx},${sy}`); }
  }
  const id = lensFn(0, 50, 50); const [a, b] = id(7, 9); near(a, 7); near(b, 9);
});

test("perspectiveFn maps output corners to the quad", () => {
  const f = perspectiveFn([[0.1, 0], [0.9, 0.05], [1, 1], [0, 0.95]], 100, 200);
  const [x, y] = f(0, 0); near(x, 10, 1e-6); near(y, 0, 1e-6);
  const [x2, y2] = f(100, 200); near(x2, 100, 1e-6); near(y2, 200, 1e-6);
});
