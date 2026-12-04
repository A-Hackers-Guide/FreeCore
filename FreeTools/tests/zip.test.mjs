import test from "node:test";
import assert from "node:assert/strict";
import { crc32, makeZip, readZip, entryData, dosDateTime, fromDos } from "../lib/zip.js";

test("crc32", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  assert.equal(crc32(new Uint8Array(0)), 0);
});
test("dos dates round trip", () => {
  const d = new Date(2026, 11, 3, 14, 30, 40);
  const { date, time } = dosDateTime(d);
  assert.equal(fromDos(date, time).getTime(), d.getTime());
});
test("zip round trip (deflate and store)", async () => {
  const big = "hello world ".repeat(500);
  for (const level of ["deflate", "store"]) {
    const z = await makeZip([{ name: "a.txt", data: big }, { name: "dir/", data: "" }, { name: "dir/ü.bin", data: new Uint8Array([1, 2, 3]) }, { name: "a.txt", data: "dup" }], { level });
    const list = readZip(z);
    assert.deepEqual(list.map((e) => e.name), ["a.txt", "dir/", "dir/ü.bin", "a (2).txt"]);
    assert.equal(list[0].size, big.length);
    if (level === "deflate") assert.ok(list[0].csize < big.length / 5); else assert.equal(list[0].method, 0);
    assert.equal(new TextDecoder().decode(await entryData(z, list[0])), big);
    assert.deepEqual([...(await entryData(z, list[2]))], [1, 2, 3]);
    assert.ok(list[1].dir);
  }
});
test("bad zip", () => { assert.throws(() => readZip(new Uint8Array(100)), /ZIP/); });
