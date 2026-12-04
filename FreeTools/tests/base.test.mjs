import test from "node:test";
import assert from "node:assert/strict";
import { convertBase, parseBig, formatBig, groupDigits, twosComplement } from "../lib/base.js";

test("integers between bases", () => {
  assert.equal(convertBase("255", 10, 16), "ff");
  assert.equal(convertBase("ff", 16, 2), "11111111");
  assert.equal(convertBase("0xFF", 16, 10), "255");
  assert.equal(convertBase("777", 8, 10), "511");
  assert.equal(convertBase("-42", 10, 2), "-101010");
  assert.equal(convertBase("zz", 36, 10), "1295");
  assert.equal(convertBase("0", 10, 2), "0");
});
test("big numbers stay exact", () => {
  assert.equal(convertBase("18446744073709551615", 10, 16), "ffffffffffffffff");
  assert.equal(formatBig(parseBig("1" + "0".repeat(40), 10), 10), "1" + "0".repeat(40));
});
test("fractions", () => {
  assert.equal(convertBase("0.5", 10, 2), "0.1");
  assert.equal(convertBase("0.8", 16, 10), "0.5");
  assert.equal(convertBase("10.25", 10, 2), "1010.01");
});
test("invalid digits throw", () => {
  assert.throws(() => convertBase("12", 2, 10));
  assert.throws(() => convertBase("g", 16, 10));
});
test("grouping and two's complement", () => {
  assert.equal(groupDigits("11111111", 4), "1111 1111");
  assert.equal(groupDigits("1234567", 3), "1 234 567");
  assert.equal(twosComplement(-1n, 8), "11111111");
  assert.equal(twosComplement(5n, 8), "00000101");
});
