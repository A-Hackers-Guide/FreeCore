import test from "node:test";
import assert from "node:assert/strict";
import { screenPPI, aspectRatio, toDMS, medianHz, snapHz, droppedFrames, pollingRate, isChatter, gForce, gcd } from "../lib/device3.js";

test("ppi", () => {
  const r = screenPPI(1920, 1080, 24);
  assert.equal(r.ppi.toFixed(2), "91.79");
  assert.equal(r.widthIn.toFixed(2), "20.92");
  assert.equal(r.heightIn.toFixed(2), "11.77");
  assert.equal(Math.round(screenPPI(2532, 1170, 6.1).ppi), 457); // iPhone 12/13
  assert.equal((3438 / r.ppi).toFixed(1), r.retinaIn.toFixed(1));
});
test("aspect ratio", () => {
  const a = aspectRatio(2560, 1080);
  assert.equal(a.exact, "64:27"); assert.equal(a.name, "21:9");
  assert.equal(aspectRatio(1920, 1080).exact, "16:9");
  assert.equal(aspectRatio(1920, 1080).name, "16:9");
  assert.equal(aspectRatio(1366, 768).name, "16:9");
  assert.equal(aspectRatio(1080, 1920).name, "9:16");
  assert.equal(aspectRatio(1680, 1050).exact, "8:5");
  assert.equal(aspectRatio(1680, 1050).name, "16:10");
  assert.equal(gcd(1920, 1080), 120);
});
test("DMS", () => {
  assert.equal(toDMS(51.5007, true), "51° 30′ 2.5″ N");
  assert.equal(toDMS(-0.1246, false), "0° 7′ 28.6″ W");
  assert.equal(toDMS(-33.8568, true), "33° 51′ 24.5″ S");
  assert.equal(toDMS(10.999999, true), "11° 0′ 0″ N");
});
test("refresh", () => {
  const iv = [16.6, 16.7, 16.7, 16.8, 16.6, 33.4, 16.7];
  assert.equal(Math.round(medianHz(iv)), 60);
  assert.equal(snapHz(59.8), 60); assert.equal(snapHz(143.2), 144); assert.equal(snapHz(119.6), 120); assert.equal(snapHz(97), 97);
  assert.equal(droppedFrames(iv, 16.7), 1);
  assert.equal(droppedFrames([16.7, 50, 16.7], 16.7), 2);
});
test("polling rate", () => {
  const st = []; for (let i = 0; i < 100; i++) st.push(i * 1); // 1 ms → 1000 Hz
  assert.equal(Math.round(pollingRate(st)), 1000);
  const st2 = []; for (let i = 0; i < 50; i++) st2.push(i * 8 + (i > 25 ? 500 : 0)); // 125 Hz with a pause
  assert.equal(Math.round(pollingRate(st2)), 125);
  assert.ok(Number.isNaN(pollingRate([0, 1])));
});
test("chatter & g", () => {
  assert.equal(isChatter(30), true); assert.equal(isChatter(79), true); assert.equal(isChatter(120), false);
  assert.equal(gForce(0, 0, 9.80665), 1);
  assert.equal(gForce(3, 4, 0).toFixed(3), (5 / 9.80665).toFixed(3));
});
