import test from "node:test";
import assert from "node:assert/strict";
import * as Q from "../lib/qr.js";

test("Reed-Solomon matches the textbook HELLO WORLD 1-M example", () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(Q.rsRemainder(data, Q.rsDivisor(10)), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});
test("format bits match the spec table", () => {
  assert.equal(Q.formatBits("L", 0), 0b111011111000100);
  assert.equal(Q.formatBits("M", 0), 0b101010000010010);
  assert.equal(Q.formatBits("Q", 0), 0b011010101011111);
  assert.equal(Q.formatBits("H", 0), 0b001011010001001);
});
test("capacities and alignment positions", () => {
  assert.equal(Q.dataCodewords(1, "L"), 19);
  assert.equal(Q.dataCodewords(1, "H"), 9);
  assert.equal(Q.dataCodewords(40, "L"), 2956);
  assert.deepEqual(Q.alignmentPositions(7), [6, 22, 38]);
  assert.deepEqual(Q.alignmentPositions(32), [6, 34, 60, 86, 112, 138]);
});
test("version, size, mode selection", () => {
  const a = Q.encodeQR("HELLO WORLD", { ecl: "M", boostEcl: false });
  assert.equal(a.version, 1); assert.equal(a.size, 21); assert.equal(a.mode, "alnum");
  assert.equal(Q.encodeQR("0123456789").mode, "numeric");
  const u = Q.encodeQR("https://a-hackers-guide.github.io/FreeCore/", { ecl: "M" });
  assert.equal(u.mode, "byte");
  assert.equal(u.size, u.version * 4 + 17);
  assert.equal(Q.encodeQR("x".repeat(2000), { ecl: "L" }).version, 33);
  assert.throws(() => Q.encodeQR("x".repeat(3000), { ecl: "L" }));
});
test("matrix structure: finders, timing, dark module, both format copies", () => {
  for (const [text, ecl] of [["HELLO WORLD", "Q"], ["Wi-Fi ✓ ünïcode", "H"], ["x".repeat(300), "L"]]) {
    const q = Q.encodeQR(text, { ecl, boostEcl: false });
    const s = q.size;
    for (const [cx, cy] of [[3, 3], [s - 4, 3], [3, s - 4]]) {
      assert.equal(q.get(cx, cy), true);          // finder centre
      assert.equal(q.get(cx - 2, cy), false);     // white ring
      assert.equal(q.get(cx - 3, cy), true);      // outer ring
    }
    for (let i = 8; i < s - 8; i++) { assert.equal(q.get(i, 6), i % 2 === 0); assert.equal(q.get(6, i), i % 2 === 0); }
    assert.equal(q.get(8, s - 8), true);
    const [a, b] = Q.readFormat(q);
    assert.equal(a, b);
    assert.equal(a, Q.formatBits(q.ecl, q.mask));
  }
});
test("SVG and payload helpers", () => {
  const svg = Q.toSVG(Q.encodeQR("hi"));
  assert.match(svg, /^<svg[^>]+viewBox="0 0 29 29"/);
  assert.equal(Q.wifiPayload({ ssid: "My;Net", password: "p:w", security: "WPA" }), "WIFI:T:WPA;S:My\\;Net;P:p\\:w;;");
  assert.match(Q.vcardPayload({ first: "Ada", last: "Lovelace", phone: "+1 555" }), /BEGIN:VCARD[\s\S]+FN:Ada Lovelace[\s\S]+END:VCARD/);
});
