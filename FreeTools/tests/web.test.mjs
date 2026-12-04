import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../lib/net.js";
import * as B from "../lib/barcode.js";
import * as F from "../lib/datefmt.js";
import { rgbToCmyk, cmykToRgb, rgbToLab, labToRgb, rgbToLch, harmony, parseColor } from "../lib/color.js";

test("IPv4 subnet maths", () => {
  const s = N.subnet4("192.168.1.130/26");
  assert.equal(N.ipv4ToString(s.network), "192.168.1.128");
  assert.equal(N.ipv4ToString(s.broadcast), "192.168.1.191");
  assert.equal(N.ipv4ToString(s.first), "192.168.1.129");
  assert.equal(N.ipv4ToString(s.last), "192.168.1.190");
  assert.equal(N.ipv4ToString(s.mask), "255.255.255.192");
  assert.equal(N.ipv4ToString(s.wildcard), "0.0.0.63");
  assert.equal(s.usable, 62); assert.equal(s.total, 64);
  assert.equal(s.kind, "Private (RFC 1918)"); assert.equal(s.cls, "C");
  assert.equal(N.subnet4("10.0.0.1/31").usable, 2);
  assert.equal(N.subnet4("10.0.0.1/32").usable, 1);
  assert.equal(N.subnet4("0.0.0.0/0").total, 2 ** 32);
  assert.equal(N.subnet4("172.16.5.4 255.255.0.0").prefix, 16);
  assert.equal(N.subnet4("8.8.8.8").prefix, 32);
  assert.equal(N.maskToPrefix("255.255.255.0"), 24);
  assert.equal(N.maskToPrefix("255.0.255.0"), null);
  assert.throws(() => N.subnet4("300.1.1.1/24"));
  assert.throws(() => N.subnet4("1.2.3.4/33"));
  assert.ok(N.inSubnet4("10.1.2.3", "10.0.0.0/8"));
  assert.ok(!N.inSubnet4("11.1.2.3", "10.0.0.0/8"));
  const sp = N.split4("192.168.0.0/24", 26);
  assert.equal(sp.count, 4); assert.equal(sp.list[3].cidr, "192.168.0.192/26");
  assert.equal(N.prefixForCount(5), 3);
  assert.equal(N.ipv4Kind(N.parseIPv4("100.64.0.1")), "Carrier-grade NAT (RFC 6598)");
  assert.equal(N.toBinary32(N.parseIPv4("255.0.1.2")), "11111111.00000000.00000001.00000010");
});

test("IPv6", () => {
  const n = N.parseIPv6("2001:0db8:0000:0000:0000:ff00:0042:8329");
  assert.equal(N.ipv6Compress(n), "2001:db8::ff00:42:8329");
  assert.equal(N.ipv6Expand(N.parseIPv6("::1")), "0000:0000:0000:0000:0000:0000:0000:0001");
  assert.equal(N.ipv6Compress(N.parseIPv6("2001:db8:0:1:1:1:1:1")), "2001:db8:0:1:1:1:1:1"); // single 0 not compressed
  assert.equal(N.ipv6Compress(N.parseIPv6("2001:0:0:1:0:0:0:1")), "2001:0:0:1::1"); // longest run
  assert.equal(N.ipv6Compress(N.parseIPv6("2001:db8:0:0:1:0:0:1")), "2001:db8::1:0:0:1"); // first of equal runs
  assert.equal(N.parseIPv6("1::2::3"), null);
  assert.equal(N.parseIPv6("12345::"), null);
  assert.equal(N.parseIPv6("1:2:3:4:5:6:7:8:9"), null);
  const m = N.subnet6("::ffff:192.0.2.1");
  assert.equal(m.kind, "IPv4-mapped"); assert.equal(m.v4, "192.0.2.1");
  const s = N.subnet6("2001:db8:abcd:12::1/64");
  assert.equal(s.cidr, "2001:db8:abcd:12::/64");
  assert.equal(N.ipv6Compress(s.last), "2001:db8:abcd:12:ffff:ffff:ffff:ffff");
  assert.equal(s.count, 2n ** 64n);
  assert.equal(N.subnet6("fe80::1/10").kind, "Link-local");
  assert.equal(N.subnet6("fd12::1").kind, "Unique local (ULA, private)");
  assert.equal(N.subnet6("ff02::1").kind, "Multicast");
  assert.equal(N.subnet6("2606:4700::1111").kind, "Global unicast");
  assert.ok(N.inSubnet6("2001:db8::5", "2001:db8::/32"));
  assert.ok(!N.inSubnet6("2001:db9::5", "2001:db8::/32"));
  assert.equal(N.fmtBig(1234567n), "1,234,567");
});

test("chmod", () => {
  assert.equal(N.modeToSymbolic(0o755), "rwxr-xr-x");
  assert.equal(N.modeToSymbolic(0o4755), "rwsr-xr-x");
  assert.equal(N.modeToSymbolic(0o1777), "rwxrwxrwt");
  assert.equal(N.modeToSymbolic(0o2644), "rw-r-Sr--");
  assert.equal(N.symbolicToMode("rwsr-xr-x"), 0o4755);
  assert.equal(N.symbolicToMode("-rw-r--r--"), 0o644);
  assert.equal(N.symbolicToMode("rwxrwxrwT"), 0o1776);
  assert.equal(N.parseOctal("644"), 0o644);
  assert.throws(() => N.parseOctal("789"));
  assert.equal(N.modeToOctal(0o644), "644"); assert.equal(N.modeToOctal(0o4755), "4755");
  assert.equal(N.modeToUGO(0o754), "u=rwx,g=rx,o=r");
  assert.equal(N.modeToUGO(0o4700), "u=rwxs,g=,o=");
});

test("user agents", () => {
  const p = (ua) => N.parseUA(ua);
  let r = p("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
  assert.equal(r.browser, "Chrome"); assert.equal(r.os, "Windows"); assert.equal(r.engine, "Blink"); assert.equal(r.device, "desktop");
  r = p("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70");
  assert.equal(r.browser, "Edge"); assert.equal(r.version, "131.0.2903.70");
  r = p("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0");
  assert.equal(r.browser, "Firefox"); assert.equal(r.engine, "Gecko"); assert.equal(r.version, "133.0");
  r = p("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15");
  assert.equal(r.browser, "Safari"); assert.equal(r.os, "macOS"); assert.equal(r.engine, "WebKit"); assert.equal(r.version, "18.1");
  r = p("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1");
  assert.equal(r.os, "iOS"); assert.equal(r.osVersion, "18.1"); assert.equal(r.device, "phone"); assert.equal(r.browser, "Safari");
  r = p("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1");
  assert.equal(r.browser, "Chrome"); assert.equal(r.engine, "WebKit");
  r = p("Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1");
  assert.equal(r.os, "iPadOS"); assert.equal(r.device, "tablet");
  r = p("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36");
  assert.equal(r.os, "Android"); assert.equal(r.osVersion, "14"); assert.equal(r.model, "Pixel 8"); assert.equal(r.vendor, "Google"); assert.equal(r.device, "phone");
  r = p("Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36");
  assert.equal(r.browser, "Samsung Internet"); assert.equal(r.vendor, "Samsung"); assert.equal(r.model, "SM-S918B");
  r = p("Mozilla/5.0 (Linux; Android 12; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36");
  assert.equal(r.device, "tablet");
  r = p("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/34.1.0.12.62 SamsungBrowser/4.0 Chrome/126.0.6478.122 VR Safari/537.36");
  assert.equal(r.device, "vr"); assert.equal(r.browser, "Oculus Browser");
  r = p("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36");
  assert.equal(r.os, "ChromeOS");
  r = p("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)");
  assert.ok(r.bot); assert.equal(r.device, "bot");
  r = p("Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7233) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36");
  assert.equal(r.device, "tv"); assert.equal(r.vendor, "Amazon");
  r = p("Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox One) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0 Safari/537.36 Edge/44.18363.8131");
  assert.equal(r.device, "console");
  r = p("curl/8.4.0");
  assert.equal(r.browser, "curl"); assert.equal(r.device, "tool");
  r = p("Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0) like Gecko");
  assert.equal(r.browser, "Internet Explorer"); assert.equal(r.osVersion, "7");
});

test("http data", () => {
  const codes = N.HTTP_STATUS.map((x) => x[0]);
  assert.equal(new Set(codes).size, codes.length);
  for (const c of [200, 301, 404, 418, 429, 500, 503]) assert.ok(codes.includes(c));
  assert.ok(N.MIME.length >= 130);
  assert.equal(N.statusClass(404), "Client error");
});

test("Code 128", () => {
  for (const p of B.C128.slice(0, 106)) assert.equal([...p].reduce((a, b) => a + +b, 0), 11);
  const w = B.code128("Wikipedia");
  assert.equal(w.values[0], 104); assert.equal(w.check, 88);
  assert.equal(w.modules.length, (9 + 2) * 11 + 13);
  // Digits use subset C: "123456" → start C + 3 pairs
  assert.deepEqual(B.code128Values("123456"), [105, 12, 34, 56]);
  // odd digit run: first digit in B then C
  assert.deepEqual(B.code128Values("12345"), [104, 17, 99, 23, 45]);
  // control character needs subset A
  assert.equal(B.code128Values("A\tB")[0], 103);
  assert.deepEqual(B.code128Values("AB"), [104, 33, 34]);
  assert.throws(() => B.code128("é"));
  assert.ok(B.code128("X").modules.endsWith("11000111010" + "11"));
});
test("EAN / UPC / Code 39 / ITF", () => {
  assert.equal(B.gs1Check("400638133393"), 1);
  assert.equal(B.gs1Check("03600029145"), 2);
  assert.equal(B.gs1Check("9638507"), 4);
  const e = B.ean13("4006381333931");
  assert.equal(e.modules.length, 95);
  assert.ok(e.modules.startsWith("101" + "0001101")); // digit 0 in L
  assert.equal(B.ean13("400638133393").text, "4006381333931");
  assert.throws(() => B.ean13("4006381333932"), /check digit should be 1/);
  assert.equal(B.ean8("96385074").modules.length, 67);
  assert.equal(B.upca("036000291452").modules, B.ean13("0036000291452").modules);
  const c = B.code39("A");
  assert.equal(c.text, "*A*");
  for (const ch of B.C39_CHARS) assert.ok(true);
  assert.equal(B.code39Check("CODE39"), "W");
  assert.throws(() => B.code39("a_b"));
  const i = B.itf14("1540014128876");
  assert.equal(i.text, "15400141288763");
  assert.throws(() => B.itf("123"));
  const svg = B.barcodeSVG(B.ean13("4006381333931"));
  assert.ok(svg.startsWith("<svg") && svg.includes("<text"));
});

test("date formats", () => {
  const ms = Date.UTC(2026, 11, 3, 14, 30, 0);
  const all = Object.fromEntries(F.formatAll(ms, "UTC").map(([k, , v]) => [k, v]));
  assert.equal(all.iso, "2026-12-03T14:30:00.000Z");
  assert.equal(all.unix, String(ms / 1000));
  assert.equal(all.rfc2822, "Thu, 03 Dec 2026 14:30:00 +0000");
  assert.equal(all.http, "Thu, 03 Dec 2026 14:30:00 GMT");
  assert.equal(all.isoweek, "2026-W49-4");
  assert.equal(all.ordinal, "2026-337");
  assert.equal(F.toExcel(0), 25569);
  assert.equal(F.toExcel(Date.UTC(1900, 1, 28)), 59);
  assert.equal(F.toExcel(Date.UTC(1900, 2, 1)), 61);
  assert.equal(F.fromExcel(45000), Date.UTC(2023, 2, 15));
  assert.equal(F.toExcel(0, 1904), 24107);
  assert.equal(F.toJulian(Date.UTC(2000, 0, 1, 12)), 2451545);
  assert.equal(String(F.toFiletime(0)), "116444736000000000");
  assert.equal(F.fromFiletime(116444736000000000n), 0);
  assert.equal(String(F.toTicks(0)), "621355968000000000");
  assert.equal(F.toGPS(F.EPOCHS.gps).week, 0);
  for (const [k] of F.formatAll(ms, "UTC")) void k;
  // parse round trips
  assert.equal(F.parseAny(String(ms / 1000)).ms, ms);
  assert.equal(F.parseAny(String(ms)).ms, ms);
  assert.equal(F.parseAny(all.filetime).ms, ms);
  assert.equal(F.parseAny(all.filetime).kind, "filetime");
  assert.equal(F.parseAny(all.ticks).kind, "ticks");
  assert.equal(F.parseAny(all.webkit).kind, "webkit");
  assert.equal(F.parseAny(all.unixns).ms, ms);
  assert.equal(F.parseAny("2451545.0").ms, Date.UTC(2000, 0, 1, 12));
  assert.equal(F.parseAny("2026-W49-4").ms, Date.UTC(2026, 11, 3));
  assert.equal(F.parseAny("2026-337").ms, Date.UTC(2026, 11, 3));
  assert.equal(F.parseAny("45000.5").kind, "excel");
  assert.equal(F.parseAny(all.rfc2822).ms, ms);
  assert.equal(F.parseAny("/Date(1700000000000)/").ms, 1700000000000);
  assert.throws(() => F.parseAny("nonsense"));
  const ny = Object.fromEntries(F.formatAll(ms, "America/New_York").map(([k, , v]) => [k, v]));
  assert.equal(ny.isoz, "2026-12-03T09:30:00-05:00");
});

test("colour spaces & harmonies", () => {
  assert.deepEqual(rgbToCmyk({ r: 255, g: 0, b: 0 }), { c: 0, m: 100, y: 100, k: 0 });
  assert.deepEqual(rgbToCmyk({ r: 0, g: 0, b: 0 }), { c: 0, m: 0, y: 0, k: 100 });
  assert.deepEqual(cmykToRgb(0, 100, 100, 0), { r: 255, g: 0, b: 0 });
  const lab = rgbToLab({ r: 255, g: 255, b: 255 });
  assert.ok(Math.abs(lab.l - 100) < 0.01 && Math.abs(lab.a) < 0.01 && Math.abs(lab.b) < 0.01);
  const red = rgbToLab({ r: 255, g: 0, b: 0 });
  assert.ok(Math.abs(red.l - 53.24) < 0.05 && Math.abs(red.a - 80.09) < 0.1 && Math.abs(red.b - 67.2) < 0.1);
  for (const hex of ["#3366cc", "#ff8800", "#123456"]) { const c = parseColor(hex), l = rgbToLab(c); assert.deepEqual(labToRgb(l.l, l.a, l.b), { r: c.r, g: c.g, b: c.b }); }
  assert.ok(rgbToLch({ r: 128, g: 128, b: 128 }).c < 0.01);
  assert.equal(harmony(parseColor("#3366cc"), "complementary").length, 2);
  assert.equal(harmony(parseColor("#3366cc"), "triadic")[0], "#3366cc");
  assert.equal(harmony(parseColor("#3366cc"), "tetradic").length, 4);
  assert.equal(harmony(parseColor("#3366cc"), "monochromatic").length, 5);
});
