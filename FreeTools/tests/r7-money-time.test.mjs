// Round 7 audit: money maths (number parsing, invoice rounding, cash, loan APR), .ics time zones,
// and the image / audio helpers on large inputs. Known answers are worked out independently below.
import test from "node:test";
import assert from "node:assert/strict";
import { parseNum } from "../lib/numparse.js";
import * as D from "../lib/r6docs.js";
import * as L from "../lib/r6life.js";
import * as Q from "../lib/q5.js";
import * as M from "../lib/r6media.js";

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ""} ${a} ≉ ${b}`);

test("number boxes: one dot is a decimal point, never a thousands separator", () => {
  const cases = { "0.125": 0.125, "0.001": 0.001, "1.234": 1.234, "2.500": 2.5, "12.345": 12.345, "3.14159": 3.14159,
    "1,234": 1234, "12,345.67": 12345.67, "1,234,567": 1234567, "1.234.567": 1234567, "1.234,50": 1234.5, "12.345,6": 12345.6,
    "12,5": 12.5, "0,125": 0.125, "1 234,5": 1234.5, "1 234.5": 1234.5, "1'234.5": 1234.5, "-7.25": -7.25, "−7": -7, "+3": 3,
    "12k": 12000, "1.5m": 1.5e6, "1e3": 1000, ".5": 0.5, "5.": 5 };
  for (const [s, v] of Object.entries(cases)) assert.equal(parseNum(s), v, s);
  for (const s of ["", "   ", "abc", "1.2.3,4,5", "--1", "0x10", "Infinity", "1e999", null, undefined, "1,2,3"]) assert.ok(Number.isNaN(parseNum(s)), String(s));
});

test("invoice: known answers in exact minor units", () => {
  // 3 × 19.99 = 59.97; + 50 = 109.97; tax 8.25% = 9.072525 → 9.07; total 119.04
  const t = D.invoiceTotals([{ desc: "Widget", qty: 3, price: "19.99" }, { desc: "Setup", qty: "1", price: 50 }], { taxRate: 8.25 });
  assert.deepEqual([t.subtotal, t.tax, t.total], [10997, 907, 11904]);
  // Sub-cent unit price: 1000 × 0.125 = 125.00 (rounding the price first would give 130.00)
  assert.equal(D.invoiceTotals([{ desc: "Screws", qty: 1000, price: "0.125" }]).subtotal, 12500);
  // Half-cent cases that binary floating point gets wrong: 1.005 → 1.01, 3 × 0.335 = 1.005 → 1.01
  assert.equal(D.invoiceTotals([{ desc: "a", qty: 1, price: "1.005" }]).subtotal, 101);
  assert.equal(D.invoiceTotals([{ desc: "a", qty: 3, price: "0.335" }]).subtotal, 101);
  // 10% of 0.05 = 0.005 → 0.01 (half away from zero), and a credit line rounds symmetrically
  assert.equal(D.invoiceTotals([{ desc: "a", qty: 1, price: "0.05" }], { taxRate: 10 }).tax, 1);
  assert.equal(D.invoiceTotals([{ desc: "refund", qty: -1, price: "1.005" }]).subtotal, -101);
  // Comma decimals and dot thousands, as typed in much of Europe
  assert.equal(D.invoiceTotals([{ desc: "a", qty: "2", price: "12,50" }]).subtotal, 2500);
  assert.equal(D.invoiceTotals([{ desc: "a", qty: "1", price: "1.234,56" }]).subtotal, 123456);
  assert.equal(D.invoiceTotals([{ desc: "a", qty: "1,5", price: "10" }]).subtotal, 1500);
  // Tax included: 120.00 at 20% contains 20.00 tax; 100.00 at 7.7% contains 7.149… → 7.15
  const inc = D.invoiceTotals([{ desc: "a", qty: 1, price: 120 }], { taxRate: 20, taxIncluded: true });
  assert.deepEqual([inc.tax, inc.total], [2000, 12000]);
  assert.equal(D.invoiceTotals([{ desc: "a", qty: 1, price: 100 }], { taxRate: 7.7, taxIncluded: true }).tax, 715);
  // Discount then tax; shipping untaxed unless asked
  const d = D.invoiceTotals([{ desc: "a", qty: 2, price: 10 }], { discount: "10", taxRate: 20, shipping: "4,50" });
  assert.deepEqual([d.discount, d.tax, d.shipping, d.total], [200, 360, 450, 2610]);
  const ds = D.invoiceTotals([{ desc: "a", qty: 2, price: 10 }], { discount: 10, taxRate: 20, shipping: 4.5, taxShipping: true });
  assert.deepEqual([ds.tax, ds.total], [450, 2700]);
  // Fixed discount never exceeds the subtotal
  assert.equal(D.invoiceTotals([{ desc: "a", qty: 1, price: 5 }], { discount: 50, discountType: "fixed" }).total, 0);
  // Currencies without minor units: ¥ amounts are whole yen, tax rounded to the yen
  const y = D.invoiceTotals([{ desc: "a", qty: 3, price: "333" }], { taxRate: 10, cur: "JPY" });
  assert.deepEqual([y.subtotal, y.tax, y.total, y.minor], [999, 100, 1099, 0]);
  assert.equal(D.fmtMoney(y.total, "JPY", "en-US"), "¥1,099");
  assert.equal(D.fmtMoney(12.5, "USD", "en-US", { exact: true }), "$0.125");
  assert.equal(D.fmtMoney(1250, "USD", "en-US"), "$12.50");
  // Blank quantity means one
  assert.equal(D.invoiceTotals([{ desc: "a", qty: "", price: "7" }]).subtotal, 700);
});

test("invoice: bad, empty and huge input never gives NaN", () => {
  for (const items of [null, [], [null], [{}], [{ desc: "x", qty: "two", price: "1" }], [{ desc: "x", qty: 1e12, price: 1 }], [{ desc: "x", qty: 1, price: "1e30" }]]) {
    const t = D.invoiceTotals(items, { taxRate: "abc", discount: "x", shipping: "-5" });
    for (const k of ["subtotal", "tax", "total", "discount", "shipping"]) assert.ok(Number.isFinite(t[k]), k);
  }
  assert.ok(D.invoiceTotals([], { taxRate: 500 }).warnings.length);
  const many = Array.from({ length: 5000 }, (_, i) => ({ desc: "Line " + i, qty: 1, price: "0.01" }));
  assert.equal(D.invoiceTotals(many).subtotal, 5000);
  const html = D.invoiceHTML({ kind: "invoice" }, D.invoiceTotals([{ desc: "Screws", qty: 1000, price: "0.125" }]), { cur: "USD", locale: "en-US" });
  assert.match(html, /\$0\.125/); assert.match(html, /\$125\.00/); assert.match(html, /1,000/);
});

test("cash counter: amounts typed with comma decimals are not multiplied by 100", () => {
  assert.equal(L.toMinor("250,00", "EUR"), 25000);
  assert.equal(L.toMinor("1.234,50", "EUR"), 123450);
  assert.equal(L.toMinor("1,234.50", "USD"), 123450);
  assert.equal(L.toMinor("€ 5", "EUR"), 500);
  assert.equal(L.toMinor("-$4", "USD"), -400);
  assert.equal(L.toMinor("1500", "JPY"), 1500);
  assert.ok(Number.isNaN(L.toMinor("1.5", "JPY")), "yen have no decimals");
  assert.ok(Number.isNaN(L.toMinor("1.234", "USD")), "three decimals for cents is an error");
  assert.ok(Number.isNaN(L.toMinor("abc", "USD")));
  // A real till: 3×$20 + 7×$1 + 4×25¢ + 3×10¢ + 2×5¢ + 9×1¢ = $68.49
  const t = L.cashTotal("USD", { "n:2000": 3, "n:100": 7, "c:25": 4, "c:10": 3, "c:5": 2, "c:1": 9 });
  assert.equal(t.total, 6849); assert.equal(L.fmtMinor(t.total, "USD"), "$68.49"); assert.equal(t.pieces, 28);
  assert.equal(L.denomLabel(50, "GBP"), "50p"); assert.equal(L.denomLabel(20, "ZAR"), "20c"); assert.equal(L.denomLabel(2000, "USD"), "$20");
});

test("loan payment and true APR agree with an independent Newton solve", () => {
  // Standard amortisation: 200,000 at 6% for 30 years = 1,199.10 a month
  near(Q.payment(200000, 6, 360), 1199.10, 0.005);
  near(Q.payment(25000, 4.5, 60), 466.08, 0.005);
  near(Q.payment(12000, 0, 12), 1000, 1e-9);
  // Independent APR: Newton's method on the monthly rate for PV(payments) = principal − fees
  const newton = (P, rate, n, fees) => {
    const pmt = Q.payment(P, rate, n), net = P - fees;
    let r = rate / 1200 || 0.005;
    for (let i = 0; i < 100; i++) {
      const f = pmt * (1 - (1 + r) ** -n) / r - net;
      const df = pmt * (n * (1 + r) ** (-n - 1) / r - (1 - (1 + r) ** -n) / (r * r));
      r -= f / df;
    }
    return r * 1200;
  };
  for (const [P, rate, n, fees] of [[200000, 6, 360, 4000], [10000, 7.9, 36, 300], [350000, 3.25, 180, 6500], [10000, 0, 12, 500]]) {
    near(Q.aprWithFees(P, rate, n, fees), newton(P, rate, n, fees), 1e-6, `APR ${P}/${rate}/${n}/${fees}`);
  }
  const c = Q.compareLoan({ amount: 200000, rate: 6, months: 360, fees: 4000 });
  near(c.interest, 1199.101050 * 360 - 200000, 0.01);
  near(c.totalCost, c.interest + 4000, 1e-9);
  assert.ok(Number.isNaN(Q.aprWithFees(1000, 5, 12, 1000)), "fees eating the whole loan");
});

test(".ics: wall-clock times in a chosen time zone", () => {
  const NY = "America/New_York";
  // Summer (EDT, UTC−4) and winter (EST, UTC−5)
  assert.equal(new Date(Q.zonedToUTC({ y: 2026, m: 7, d: 1, hh: 10, mm: 0 }, NY)).toISOString(), "2026-07-01T14:00:00.000Z");
  assert.equal(new Date(Q.zonedToUTC({ y: 2026, m: 1, d: 15, hh: 10, mm: 0 }, NY)).toISOString(), "2026-01-15T15:00:00.000Z");
  // 02:30 doesn't exist on 8 March 2026 (clocks jump 02:00 → 03:00): moves forward to 03:30 EDT
  assert.equal(new Date(Q.zonedToUTC({ y: 2026, m: 3, d: 8, hh: 2, mm: 30 }, NY)).toISOString(), "2026-03-08T07:30:00.000Z");
  // 01:30 happens twice on 1 November 2026: the first (EDT) one
  assert.equal(new Date(Q.zonedToUTC({ y: 2026, m: 11, d: 1, hh: 1, mm: 30 }, NY)).toISOString(), "2026-11-01T05:30:00.000Z");
  // Half-hour and 45-minute zones, and the date line
  assert.equal(new Date(Q.zonedToUTC({ y: 2026, m: 5, d: 1, hh: 9, mm: 0 }, "Asia/Kolkata")).toISOString(), "2026-05-01T03:30:00.000Z");
  assert.equal(new Date(Q.zonedToUTC({ y: 2026, m: 5, d: 1, hh: 9, mm: 0 }, "Asia/Kathmandu")).toISOString(), "2026-05-01T03:15:00.000Z");
  assert.equal(new Date(Q.zonedToUTC({ y: 2026, m: 1, d: 1, hh: 0, mm: 0 }, "Pacific/Kiritimati")).toISOString(), "2025-12-31T10:00:00.000Z");
  assert.equal(Q.tzOffset("Europe/London", Date.UTC(2026, 6, 1)), 60);
  assert.equal(Q.tzOffset("Australia/Sydney", Date.UTC(2026, 0, 1)), 660);
  assert.equal(Q.validZone("Not/AZone"), false);
});

test(".ics: one-off events in UTC, repeating events keep their zone with a VTIMEZONE", () => {
  const NY = "America/New_York";
  const one = Q.buildICS({ title: "Call", tz: NY, startLocal: { y: 2026, m: 7, d: 1, hh: 10, mm: 0 }, endLocal: { y: 2026, m: 7, d: 1, hh: 11, mm: 0 }, uid: "u", now: new Date(0) });
  assert.match(one, /DTSTART:20260701T140000Z\r\n/); assert.match(one, /DTEND:20260701T150000Z\r\n/); assert.doesNotMatch(one, /VTIMEZONE/);
  const wk = Q.buildICS({ title: "Standup", tz: NY, startLocal: { y: 2026, m: 1, d: 5, hh: 10, mm: 0 }, endLocal: { y: 2026, m: 1, d: 5, hh: 10, mm: 30 }, repeat: "WEEKLY", count: 52, uid: "u", now: new Date(0) });
  assert.match(wk, /DTSTART;TZID=America\/New_York:20260105T100000\r\n/);
  assert.match(wk, /DTEND;TZID=America\/New_York:20260105T103000\r\n/);
  assert.match(wk, /RRULE:FREQ=WEEKLY;COUNT=52/);
  // US rules: second Sunday in March, first Sunday in November, at 02:00
  assert.match(wk, /BEGIN:DAYLIGHT\r\nDTSTART:20250309T020000\r\nTZOFFSETFROM:-0500\r\nTZOFFSETTO:-0400\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU/);
  assert.match(wk, /BEGIN:STANDARD\r\nDTSTART:20251102T020000\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0500\r\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU/);
  assert.ok(wk.indexOf("END:VTIMEZONE") < wk.indexOf("BEGIN:VEVENT"));
  // EU rule: last Sunday in March / October at 01:00 UTC (02:00 / 03:00 local in Berlin)
  const eu = Q.vtimezone("Europe/Berlin", 2026).join("\n");
  assert.match(eu, /DTSTART:20250330T020000\nTZOFFSETFROM:\+0100\nTZOFFSETTO:\+0200\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU/);
  assert.match(eu, /BYMONTH=10;BYDAY=-1SU/);
  // Southern hemisphere: Sydney's daylight time starts first Sunday in October
  assert.match(Q.vtimezone("Australia/Sydney", 2026).join("\n"), /TZOFFSETFROM:\+1000\nTZOFFSETTO:\+1100\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU/);
  // No daylight saving: one fixed observance
  const ist = Q.vtimezone("Asia/Kolkata", 2026);
  assert.deepEqual(ist.filter((l) => /^TZOFFSET/.test(l)), ["TZOFFSETFROM:+0530", "TZOFFSETTO:+0530"]);
  // Rules that aren't "nth weekday" fall back to listed dates, which still match the real changes
  const il = Q.vtimezone("Asia/Jerusalem", 2026).join("\n");
  assert.doesNotMatch(il, /RRULE/); assert.match(il, /DTSTART:20260327T020000/);
  // Every line stays within 75 octets, and errors are readable
  for (const l of wk.split("\r\n")) assert.ok(new TextEncoder().encode(l).length <= 75);
  assert.throws(() => Q.buildICS({ title: "x", tz: "Mars/Base", startLocal: { y: 2026, m: 1, d: 1, hh: 1, mm: 0 } }), /time zone/);
  assert.throws(() => Q.buildICS({ title: "x", tz: NY }), /start/);
});

test("background remover: taps add to the border flood, buffers are reused", () => {
  // White frame, red ring, white hole inside the ring, black dot inside the hole
  const W = 12, data = new Uint8ClampedArray(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const ring = x >= 3 && x <= 8 && y >= 3 && y <= 8 && !(x >= 5 && x <= 6 && y >= 5 && y <= 6);
    const dot = x === 5 && y === 5;
    data.set(dot ? [0, 0, 0, 255] : ring ? [220, 0, 0, 255] : [255, 255, 255, 255], (y * W + x) * 4);
  }
  const img = { data, width: W, height: W };
  const S = {};
  const plain = M.removeBackground(img, { tolerance: 10, feather: 0, scratch: S });
  assert.equal(plain.data[3], 0, "border removed"); assert.equal(plain.data[(6 * W + 6) * 4 + 3], 255, "hole kept");
  const tapped = M.removeBackground(img, { tolerance: 10, feather: 0, seeds: [[6, 6]], scratch: S, out: plain.data });
  assert.equal(tapped.data, plain.data, "output buffer reused");
  assert.equal(tapped.data[3], 0, "border still removed after a tap");
  assert.equal(tapped.data[(6 * W + 6) * 4 + 3], 0, "tapped hole removed");
  assert.equal(tapped.data[(5 * W + 5) * 4 + 3], 255, "black dot kept");
  assert.equal(tapped.data[(3 * W + 3) * 4 + 3], 255, "ring kept");
  assert.equal(img.data[3], 255, "source untouched");
  assert.doesNotThrow(() => M.removeBackground(img, { seeds: [[NaN, 1], null, [99, 99], "x"] }));
});

test("background remover and sprite finder stay fast on big pictures", () => {
  const big = { data: new Uint8ClampedArray(2048 * 2048 * 4).fill(255), width: 2048, height: 2048 };
  let t = performance.now();
  const r = M.removeBackground(big, {});
  assert.equal(r.removed, 2048 * 2048);
  assert.ok(performance.now() - t < 4000, "4 MP background removal under 4 s");
  // Sparse noise: thousands of separate specks must not freeze the merge step
  const W = 1500, noise = new Uint8ClampedArray(W * W * 4);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let p = 0; p < W * W; p++) if (rnd() < 0.03) noise[p * 4 + 3] = 255;
  t = performance.now();
  const boxes = M.detectSprites({ data: noise, width: W, height: W }, { gap: 1 });
  assert.ok(boxes.length > 0 && boxes.length <= M.MAX_FRAMES);
  assert.ok(performance.now() - t < 5000, "noisy sheet under 5 s, took " + Math.round(performance.now() - t));
  // A 1000 × 1000 grid request stops at the frame limit without building a million rectangles
  t = performance.now();
  assert.equal(M.gridRects(16000, 16000, { cols: 1000, rows: 1000 }).length, M.MAX_FRAMES);
  assert.ok(performance.now() - t < 200);
});

test("tempo finder: long WAV files are read as a short excerpt from the middle", () => {
  // 16-bit stereo 44.1 kHz header with an extra LIST chunk before the data
  const rate = 44100, ch = 2, block = 4, seconds = 600, dataLen = rate * block * seconds;
  const head = new Uint8Array(200), dv = new DataView(head.buffer);
  const put = (o, s) => [...s].forEach((c, i) => (head[o + i] = c.charCodeAt(0)));
  put(0, "RIFF"); dv.setUint32(4, 36 + 26 + dataLen, true); put(8, "WAVE");
  put(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * block, true); dv.setUint16(32, block, true); dv.setUint16(34, 16, true);
  put(36, "LIST"); dv.setUint32(40, 18, true);
  put(62, "data"); dv.setUint32(66, dataLen, true);
  const ex = M.wavExcerpt(head, 70 + dataLen, 90);
  assert.equal(ex.to - ex.from, rate * block * 90);
  assert.equal((ex.from - 70) % block, 0, "starts on a sample frame");
  near(ex.from - 70, (dataLen - rate * block * 90) / 2, block);
  const wav = ex.wrap(new Uint8Array(rate * block));
  const w = new DataView(wav.buffer);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), "RIFF"); assert.equal(w.getUint32(4, true), wav.length - 8);
  assert.equal(w.getUint32(24, true), rate); assert.equal(String.fromCharCode(...wav.slice(36, 40)), "data"); assert.equal(w.getUint32(40, true), rate * block);
  // Short file: the whole data chunk; not a WAV: null
  assert.equal(M.wavExcerpt(head, 70 + rate * block * 10, 90).to, 70 + rate * block * 10);
  assert.equal(M.wavExcerpt(new Uint8Array([1, 2, 3]), 3), null);
  assert.equal(M.wavExcerpt(new TextEncoder().encode("RIFF....WAVEdata"), 100), null);
});
