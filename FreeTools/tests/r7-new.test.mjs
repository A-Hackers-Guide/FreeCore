// Round 7 new tools: password encryption, paper sizes, net worth.
import test from "node:test";
import assert from "node:assert/strict";
import nodeCrypto from "node:crypto";
import fs from "node:fs";
import * as R from "../lib/r7.js";
import { byId, searchTools } from "../registry.js";

test("encryption matches an independent AES-256-GCM / PBKDF2 implementation", async () => {
  const salt = new Uint8Array(16).fill(7), iv = new Uint8Array(12).fill(9), iterations = 2000;
  const enc = await R.encryptBytes(new TextEncoder().encode("hello"), "pässword", { name: "a.txt", salt, iv, iterations });
  // Same bytes from node:crypto
  const key = nodeCrypto.pbkdf2Sync(Buffer.from("pässword", "utf8"), salt, iterations, 32, "sha256");
  const c = nodeCrypto.createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(enc.slice(0, 37))); // version 2: the header is authenticated too
  const plain = Buffer.concat([Buffer.from([0, 5]), Buffer.from("a.txt"), Buffer.from("hello")]);
  const ct = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
  assert.deepEqual(Buffer.from(enc.slice(37)), ct);
  assert.deepEqual([...enc.slice(0, 5)], [70, 84, 69, 49, 2]);
  assert.equal(new DataView(enc.buffer).getUint32(5), iterations);
  const back = await R.decryptBytes(enc, "pässword");
  assert.equal(back.name, "a.txt"); assert.equal(new TextDecoder().decode(back.data), "hello");
});

test("encryption: round trips, wrong password, tampering and junk", async () => {
  const o = { iterations: 1000 };
  const t = await R.encryptText("Meet at 6 — café ☕", "correct horse", o);
  assert.match(t, /^[A-Za-z0-9+/=\n]+$/); assert.ok(t.split("\n").every((l) => l.length <= 76));
  assert.equal(await R.decryptText(t, "correct horse"), "Meet at 6 — café ☕");
  assert.equal(await R.decryptText("  " + t.replace(/\n/g, "\r\n ") + "\n", "correct horse"), "Meet at 6 — café ☕", "whitespace from email/chat is ignored");
  await assert.rejects(R.decryptText(t, "wrong"), /Wrong password/);
  const b = await R.encryptBytes(new Uint8Array([1, 2, 3]), "pw", o);
  const bad = b.slice(); bad[bad.length - 1] ^= 1;
  await assert.rejects(R.decryptBytes(bad, "pw"), /Wrong password|damaged/);
  await assert.rejects(R.decryptBytes(new Uint8Array(10), "pw"), /isn't something/);
  await assert.rejects(R.decryptText("", "pw"), /Paste/);
  await assert.rejects(R.decryptText("!!!not base64!!!", "pw"), /isn't encrypted text/);
  await assert.rejects(R.encryptText("x", ""), /password/);
  // Two encryptions of the same text differ (random salt and IV)
  assert.notEqual(await R.encryptText("same", "pw", o), await R.encryptText("same", "pw", o));
  // Empty text and a 1 MB file
  assert.equal(await R.decryptText(await R.encryptText("", "pw", o), "pw"), "");
  const big = new Uint8Array(1 << 20).map((_, i) => i * 31);
  const eb = await R.encryptBytes(big, "pw", { ...o, name: "big.bin" });
  const db = await R.decryptBytes(eb, "pw");
  assert.equal(db.name, "big.bin"); assert.deepEqual(db.data, big);
  assert.equal(R.DEFAULT_ITER, 600000);
});

test("paper sizes: ISO series by halving, US sizes exact", () => {
  const by = Object.fromEntries(R.PAPER.map((p) => [p.name, p]));
  const mm = (n) => [Math.min(by[n].w, by[n].h), Math.max(by[n].w, by[n].h)];
  assert.deepEqual(mm("A4"), [210, 297]); assert.deepEqual(mm("A5"), [148, 210]); assert.deepEqual(mm("A3"), [297, 420]); assert.deepEqual(mm("A10"), [26, 37]);
  assert.deepEqual(mm("B5"), [176, 250]); assert.deepEqual(mm("B10"), [31, 44]);
  assert.deepEqual(mm("C4"), [229, 324]); assert.deepEqual(mm("C5"), [162, 229]); assert.deepEqual(mm("C6"), [114, 162]);
  const letter = R.paperIn(by.Letter, { dpi: 300 });
  assert.deepEqual(letter.mm, [215.9, 279.4]); assert.deepEqual(letter.pt, [612, 792]); assert.deepEqual(letter.px, [2550, 3300]);
  const a4 = R.paperIn(by.A4, { dpi: 300, landscape: true });
  assert.deepEqual(a4.px, [3508, 2480]); assert.ok(Math.abs(a4.pt[0] - 841.89) < 0.01);
  assert.equal(R.paperIn(by.A4, { dpi: NaN }).dpi, 300); assert.equal(R.paperIn(by.A4, { dpi: 1e9 }).dpi, 2400);
  assert.ok(Math.abs(R.paperIn(by.A4).ratio - Math.SQRT2) < 0.01, "ISO pages are 1 : √2");
  assert.equal(R.nearestPaper(210, 297).paper.name, "A4"); assert.equal(R.nearestPaper(279, 216).paper.name, "Letter");
  assert.equal(R.nearestPaper(0, 5), null); assert.equal(R.nearestPaper(NaN, 5), null);
  assert.ok(R.findPaper("envelope").length >= 8); assert.deepEqual(R.findPaper("zzz"), []); assert.equal(R.findPaper("").length, R.PAPER.length);
  assert.equal(new Set(R.PAPER.map((p) => p.name)).size, R.PAPER.length, "unique names");
});

test("net worth: exact cents, debts typed with or without a minus, bad rows reported", () => {
  const r = R.netWorth([{ name: "Bank", amount: "1,234.56" }, { name: "Car", amount: "8.500,00" }, { name: "", amount: "" }, { name: "Junk", amount: "lots" }], [{ name: "Card", amount: "-200.10" }, { name: "Loan", amount: 1000 }]);
  assert.equal(r.assets, 973456); assert.equal(r.debts, 120010); assert.equal(r.net, 853446);
  assert.deepEqual(r.badAssets, [3]); assert.ok(Math.abs(r.debtRatio - 120010 / 973456) < 1e-12);
  assert.equal(R.netWorth([], []).debtRatio, null);
  assert.equal(R.netWorth([{ name: "a", amount: "0.1" }, { name: "b", amount: "0.2" }]).assets, 30, "no float drift");
  assert.equal(R.netWorth(null, undefined).net, 0);
  const t = R.netTrend([{ date: "2026-03-01", net: 500 }, { date: "2026-01-01", net: 100 }, { date: "2026-02-01", net: 300 }, { date: "bad", net: 1 }, null]);
  assert.deepEqual(t.last, { change: 200, days: 28 }); assert.deepEqual(t.total, { change: 400, days: 59 });
  assert.equal(R.netTrend([{ date: "2026-01-01", net: 1 }]).last, null);
});

test("round 7 tools are registered, found by everyday words, brand-free and offline", () => {
  for (const id of ["encrypt", "papersizes", "networth"]) assert.ok(byId[id], id);
  const Q = { "encrypt text": "encrypt", "password protect a file": "encrypt", "decrypt": "encrypt", "secret message": "encrypt", "paper size": "papersizes", "a4 in pixels": "papersizes", "envelope size": "papersizes",
    "passport photo size": "papersizes", "business card size": "papersizes", "net worth": "networth", "assets and liabilities": "networth", "wealth tracker": "networth", "svg to png": "image" };
  const bad = [];
  for (const [q, want] of Object.entries(Q)) { const r = searchTools(q).slice(0, 3).map((t) => t.id); if (!r.includes(want)) bad.push(`"${q}" → ${r.join(", ")} (want ${want})`); }
  assert.deepEqual(bad, []);
  const brands = /\b(Scrabble|Excel|Photoshop|Chrome|Safari|Firefox|Edge|Windows|Android|iPhone|Apple|Google|Microsoft|WhatsApp|Facebook|YouTube|Wordle|Sudoku|Word|Mint|Quicken|VeraCrypt|BitLocker|AccuWeather|RealFeel)\b/;
  for (const f of ["tools/r7.js", "lib/r7.js", "lib/home.js", "lib/numparse.js"]) {
    const src = fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
    assert.equal(src.match(brands), null, f);
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/, f);
  }
});
