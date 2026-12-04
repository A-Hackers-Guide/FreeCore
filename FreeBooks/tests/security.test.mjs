// node --test FreeBooks/tests/security.test.mjs  (security round: zip bombs and damaged archives,
// DOCX entities, club packets with prototype keys / script URLs / odd colours, clippings limits)
// The DOM side (sanitiser, hostile EPUB/HTML/FB2, feeds) is in tests/security-browser.mjs,
// run by tests/browser-harness.mjs in a headless browser.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import * as Z from "../zip.js";
const { openZip } = Z;
import { makeRawZip } from "./evilgen.mjs";
import { makeZip } from "./epubgen.mjs";
import { xmlText } from "../docx.js";
import * as L from "../logic.js";

const blobOf = (u8) => new Blob([u8]);
const zeros = (n) => deflateRawSync(Buffer.alloc(n));

test("zip: a normal deflated entry still reads", async () => {
  const text = "Hello, book. ".repeat(500);
  const z = await openZip(blobOf(makeRawZip([{ name: "a.txt", data: deflateRawSync(Buffer.from(text)), usize: text.length }])));
  assert.equal(await z.text("a.txt"), text);
  const s = await openZip(blobOf(makeZip([["b.txt", "stored"]])));
  assert.equal(await s.text("b.txt"), "stored");
});

test("zip: an entry that inflates past the per-entry cap is refused", async () => {
  const n = 4 * 1024 * 1024;
  const z = await openZip(blobOf(makeRawZip([{ name: "bomb.xhtml", data: zeros(n), usize: n }])), { maxEntry: 1024 * 1024 });
  await assert.rejects(() => z.bytes("bomb.xhtml"), /too big/i);
});

test("zip: an entry that inflates past its declared size is refused (lying header)", async () => {
  const n = 2 * 1024 * 1024;
  const z = await openZip(blobOf(makeRawZip([{ name: "liar.xhtml", data: zeros(n), usize: 1000 }])));
  await assert.rejects(() => z.bytes("liar.xhtml"), /damaged|too big/i);
});

test("zip: archives that claim a huge total size are refused when opened", async () => {
  const entries = Array.from({ length: 3 }, (_, i) => ({ name: `f${i}`, data: zeros(1000), usize: 0x7fffffff }));
  await assert.rejects(() => openZip(blobOf(makeRawZip(entries)), { maxTotal: 1e9 }), /too big/i);
});

test("zip: default limits exist and are sane", () => {
  assert.ok((Z.ZIP_LIMITS || {}).maxEntry >= 64e6 && (Z.ZIP_LIMITS || {}).maxEntry <= 512e6);
  assert.ok((Z.ZIP_LIMITS || {}).maxTotal >= (Z.ZIP_LIMITS || {}).maxEntry && (Z.ZIP_LIMITS || {}).maxTotal <= 4e9);
  assert.ok((Z.ZIP_LIMITS || {}).maxEntries >= 1000 && (Z.ZIP_LIMITS || {}).maxEntries <= 65535);
});

test("zip: damaged directories end quickly instead of looping or crashing", async () => {
  const good = makeRawZip([{ name: "a", data: deflateRawSync(Buffer.from("x")), usize: 1 }]);
  // EOCD claims 19999 entries but there is only one.
  const many = makeRawZip([{ name: "a", data: deflateRawSync(Buffer.from("x")), usize: 1 }], { count: 19999 });
  const t0 = Date.now();
  const z = await openZip(blobOf(many));
  assert.deepEqual(z.names(), ["a"]);
  assert.ok(Date.now() - t0 < 2000);
  // Central directory offset pointing past the end of the file.
  const bad = good.slice();
  new DataView(bad.buffer).setUint32(bad.length - 6, 0x7fffffff, true);
  await assert.rejects(() => openZip(blobOf(bad)), /valid|damaged/i);
  // Local header offset pointing past the end.
  const bad2 = good.slice();
  const cd = bad2.length - 22 - 46 - 1;
  new DataView(bad2.buffer).setUint32(cd + 42, 0x7ffffff0, true);
  const z2 = await openZip(blobOf(bad2));
  await assert.rejects(() => z2.bytes("a"), /damaged/i);
  // Unsupported compression method.
  const z3 = await openZip(blobOf(makeRawZip([{ name: "m", data: new Uint8Array(4), method: 99, usize: 4 }])));
  await assert.rejects(() => z3.bytes("m"), /unsupported/i);
});

test("zip: too many entries are refused", async () => {
  const entries = Array.from({ length: 50 }, (_, i) => ({ name: "e" + i, data: new Uint8Array(0), method: 0, usize: 0 }));
  await assert.rejects(() => openZip(blobOf(makeRawZip(entries)), { maxEntries: 10 }), /too many/i);
});

test("zip: traversal and absolute names are not listed", async () => {
  const z = await openZip(blobOf(makeZip([["../../evil.png", "x"], ["/abs.png", "y"], ["C:\\win.png", "z"], ["ok/page1.png", "p"]])));
  assert.deepEqual(z.names(), ["ok/page1.png"]);
});

test("docx: out-of-range character references don't crash the import", () => {
  assert.doesNotThrow(() => xmlText("a&#99999999;b&#x110000;c&#0;"));
  assert.equal(xmlText("&#65;&#x42;"), "AB");
});

test("club packet: __proto__ / constructor keys can't pollute objects", () => {
  const evil = `{"kind":"freebooks-club-packet","version":1,"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted2":1}},
    "club":{"__proto__":{"polluted3":1},"book":{"title":"T","__proto__":{"x":1}},"sessions":[{"date":"2026-01-01","label":"a","__proto__":{"p":1}}]},
    "highlights":[{"text":"hi","__proto__":{"isAdmin":true}}],"questions":["q"]}`;
  const p = L.parseClubPacket(evil);
  assert.equal({}.polluted, undefined);
  assert.equal({}.polluted2, undefined);
  assert.equal({}.polluted3, undefined);
  assert.equal(p.highlights[0].isAdmin, undefined);
  assert.equal(Object.getPrototypeOf(p), Object.prototype);
  assert.equal(Object.getPrototypeOf(p.highlights[0]), Object.prototype);
  assert.ok(!Object.prototype.hasOwnProperty.call(p, "__proto__"));
});

test("club packet: only known highlight colours and https book links survive", () => {
  const p = L.parseClubPacket(JSON.stringify({ kind: "freebooks-club-packet", version: 1, club: { book: { title: "T", url: "javascript:alert(1)" } },
    highlights: [{ text: "a", color: "x#app.y" }, { text: "b", color: "green" }, { text: "c", color: "\"><img" }] }));
  assert.deepEqual(p.highlights.map((x) => x.color), ["yellow", "green", "yellow"]);
  assert.equal(p.club.book.url, "");
  const ok = L.parseClubPacket(JSON.stringify({ kind: "freebooks-club-packet", version: 1, club: { book: { title: "T", url: "https://example.org/b" } } }));
  assert.equal(ok.club.book.url, "https://example.org/b");
});

test("club packet: size and count limits", () => {
  assert.throws(() => L.parseClubPacket("x".repeat(L.PACKET_MAX + 1)), /too big/i);
  const p = L.parseClubPacket(JSON.stringify({ kind: "freebooks-club-packet", version: 1, club: { book: { title: "T".repeat(5000) } }, highlights: Array.from({ length: 1000 }, () => ({ text: "h" })) }));
  assert.ok(p.club.book.title.length <= 300 && p.highlights.length <= 300);
});

test("clippings: titles and authors are length-limited", () => {
  const text = `${"T".repeat(5000)} (${"A".repeat(5000)})\n- Your Highlight on Location 10-12 | Added on Monday, 1 January 2024 10:00:00\n\nSome text\n==========\n`;
  const [b] = L.parseClippings(text);
  assert.ok(b.title.length <= 300 && b.author.length <= 200, `${b.title.length} ${b.author.length}`);
});
