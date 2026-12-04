// Quality round 5: known-answer and edge-case tests for the code, web and
// dev4 tools (YAML, XML, SQL/JS/CSS formatters, escapes, JSON tools, JWT,
// SVG optimiser, date formats, barcodes, subnets, regex library, redirects).
import test from "node:test";
import assert from "node:assert/strict";
import { parseYAML, stringifyYAML } from "../lib/yaml.js";
import { parseXML, formatXML, xmlToJSON, decodeEntities } from "../lib/xml.js";
import { formatSQL, minifySQL, minifyJS, minifyCSS, minifyHTML } from "../lib/codefmt.js";
import { escapeAs, unescapeAs, FORMATS } from "../lib/escape.js";
import { validateSchema, diffJSON, pointer } from "../lib/jsontools.js";
import { signJWT, decodeParts, b64urlDecode, secretBytes } from "../lib/jwt.js";
import { optimizeSVG } from "../lib/svgo.js";
import { runRecipe } from "../lib/recipe.js";
import * as N from "../lib/net.js";
import * as F from "../lib/datefmt.js";
import * as B from "../lib/barcode.js";
import { parseRedirects, redirectConfig, parseCurl, toCurl, lintDockerfile, lintYamlDocs, checkCommit } from "../lib/dev4.js";
import { adjustToContrast, lintHTML } from "../lib/a11y4.js";
import { contrast, parseColor } from "../lib/color.js";

const R = String.raw;
const BS = String.fromCharCode(92); // a backslash

test("yaml: scalars that must stay strings, and keep-chomp blocks round trip", () => {
  const v = parseYAML("a: no\nb: yes\nc: '0123'\nd: \"true\"\ne: 1.0\nf: 0x1F\ng: ~\n\"quoted key\": 1\n'single k': 2\nh: \"a # not a comment\"\ni: a # comment\n");
  assert.deepEqual(v, { a: "no", b: "yes", c: "0123", d: "true", e: 1, f: 31, g: null, "quoted key": 1, "single k": 2, h: "a # not a comment", i: "a" });
  for (const s of ["no", "yes", "on", "0123", "true", "null", "1e3", "~", "", " lead", "trail ", "x: y", "- x", "#c", "@x", "*a", "&b", "multi\nline", "multi\nline\n\n", "a\tb", "3.0", ".inf"]) {
    assert.deepEqual(parseYAML(stringifyYAML({ k: s })), { k: s }, JSON.stringify(s));
    assert.deepEqual(parseYAML(stringifyYAML([s])), [s], JSON.stringify(s));
  }
  assert.equal(parseYAML("k: |+\n  x\n\n").k, "x\n\n");
  assert.equal(parseYAML("k: |+\n  x\n").k, "x\n");
  assert.equal(parseYAML("k: |\n  x\n\n\n").k, "x\n");
  assert.equal(parseYAML("k: >\n  p1\n  p1b\n\n  p2\n").k, "p1 p1b\np2\n");
});

test("xml: entities are checked, mixed content isn't reflowed", () => {
  assert.throws(() => parseXML("<a>&nbsp;</a>"), /Unknown entity &nbsp;/);
  assert.throws(() => parseXML("<a>&#x110000;</a>"), /isn't a valid character/);
  assert.throws(() => parseXML('<a x="&#0;"/>'), /isn't a valid character/);
  assert.doesNotThrow(() => parseXML('<!DOCTYPE a [<!ENTITY e "x">]><a>&e;</a>'));
  assert.equal(formatXML("<p>Hi <b>you</b> there<i>!</i></p>"), "<p>Hi <b>you</b> there<i>!</i></p>");
  assert.equal(formatXML("<r><p>Hi <b>you</b></p><q/></r>"), "<r>\n  <p>Hi <b>you</b></p>\n  <q/>\n</r>");
  assert.deepEqual(xmlToJSON('<a x="&lt;&#65;">&#x42;&amp;&apos;&gt;</a>'), { a: { "@x": "<A", "#text": "B&'>" } });
  assert.equal(decodeEntities("&#x110000;"), "&#x110000;");
});

test("sql and code minifiers keep strings, regexes and comments-in-strings intact", () => {
  assert.equal(formatSQL("select 'from where' as x from t where a = 'and'"), "SELECT\n  'from where' AS x\nFROM\n  t\nWHERE\n  a = 'and'");
  assert.equal(minifySQL("select 'a  --  b' , \"c  d\" from t /* x */ where e = 1"), "select 'a  --  b',\"c  d\" from t where e=1");
  assert.equal(minifyJS(R`const s = '/* no */'; const r = /\/\*x/; // c
const t = "//no"; x = a / b / c;`), R`const s='/* no */';const r=/\/\*x/;const t="//no";x=a/b/c;`);
  assert.equal(minifyJS("if (a) return\n/re/g.test(x)"), "if(a)return\n/re/g.test(x)");
  assert.equal(minifyCSS('a::after{content:"/* not */ ; }"}b{background:url( \'x y.png\' )}'), 'a::after{content:"/* not */ ; }"}b{background:url(\'x y.png\')}');
  assert.equal(minifyHTML("<script>var a=1; // c\nvar b=2;</script><pre> x  y </pre>"), "<script>var a=1; // c\nvar b=2;</script><pre> x  y </pre>");
});

test("escapes: tricky round trips and readable errors", () => {
  const s = BS + "u0041 " + R`\x41 \n` + " \x01\x7f   😀 é";
  for (const f of Object.keys(FORMATS)) assert.equal(unescapeAs(f, escapeAs(f, s)), s, f);
  assert.equal(escapeAs("python", "\x01"), R`\x01`);
  assert.equal(escapeAs("python", BS + "u0041"), BS + BS + "u0041");
  assert.equal(escapeAs("go", "\x07\x01"), R`\a\x01`);
  assert.equal(escapeAs("regex", "a-b.c/d"), R`a-b\.c\/d`);
  assert.doesNotThrow(() => new RegExp(escapeAs("regex", "[a-z]-(x)"), "u"));
  assert.ok(new RegExp(escapeAs("regex", "1+1=2?")).test("1+1=2?"));
  assert.throws(() => unescapeAs("xml", "&#x110000;"), /past the last Unicode character/);
  assert.throws(() => unescapeAs("js", R`\u{110000}`), /past the last Unicode character/);
  assert.throws(() => unescapeAs("url", "%E0%A4%A"), /Broken %-escape/);
  assert.equal(escapeAs("url", "a b&c"), "a%20b%26c");
  assert.equal(escapeAs("url", "\ud800"), "%EF%BF%BD");
  assert.equal(escapeAs("html" in FORMATS ? "html" : "xml", "<a & b>"), "&lt;a &amp; b&gt;");
  assert.equal(escapeAs("csv", "plain"), "plain");
  assert.equal(unescapeAs("csv", '"a ""b"""'), 'a "b"');
});

test("json schema keywords and json diff", () => {
  const ok = (d, s) => validateSchema(d, s).valid;
  assert.equal(ok(5, { exclusiveMinimum: 5 }), false); assert.equal(ok(5, { minimum: 5 }), true);
  assert.equal(ok(0.3, { multipleOf: 0.1 }), true); assert.equal(ok(0.35, { multipleOf: 0.1 }), false);
  assert.equal(ok("😀", { maxLength: 1 }), true); // counts code points, not UTF-16 units
  assert.equal(ok("ab", { pattern: "^a" }), true); assert.equal(ok("ba", { pattern: "^a" }), false);
  assert.equal(ok([1], { contains: { type: "string" } }), false);
  assert.equal(ok({ a: 1 }, { dependentRequired: { a: ["b"] } }), false);
  assert.equal(ok({ a: [1] }, { const: { a: [1] } }), true);
  assert.equal(ok(1, { not: { type: "integer" } }), false);
  assert.equal(ok(1.0, { type: "integer" }), true); assert.equal(ok(1.5, { type: "integer" }), false);
  assert.equal(ok(null, { type: ["null", "string"] }), true);
  assert.equal(ok(1, false), false); assert.equal(ok(1, true), true);
  assert.equal(ok("2020-13-01", { format: "date" }), false); assert.equal(ok("2020-02-29", { format: "date" }), true);
  assert.equal(ok([1, 2], { prefixItems: [{ type: "number" }], items: false }), false);
  assert.equal(ok({ a: 1, x1: "s" }, { properties: { a: {} }, patternProperties: { "^x": { type: "string" } }, additionalProperties: false }), true);
  assert.deepEqual(diffJSON({ a: 1 }, { a: "1" }).map((d) => d.op), ["change"]);
  assert.equal(pointer(["a/b", "c~d"]), "/a~1b/c~0d");
});

test("jwt: RFC 7515 HS256 example and input checks", async () => {
  // RFC 7515 appendix A.1: the JWS signing input and key from the RFC.
  const key = b64urlDecode("AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow");
  const input = "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ";
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = Buffer.from(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(input))).toString("base64url");
  assert.equal(sig, "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
  const t = await signJWT({ alg: "HS256" }, { a: 1 }, secretBytes("k"));
  assert.deepEqual(decodeParts(t).payload, { a: 1 });
  await assert.rejects(() => signJWT(null, {}, secretBytes("k")), /header must be a JSON object/);
  await assert.rejects(() => signJWT({}, [1], secretBytes("k")), /payload must be a JSON object/);
  assert.throws(() => decodeParts("bnVsbA.e30.x"), /header must be a JSON object/);
  assert.throws(() => b64urlDecode("0"), /Base64URL/);
});

test("svg optimiser keeps the viewBox (and adds one when removing the size)", () => {
  const out = optimizeSVG('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="20"><rect width="10" height="20"/></svg>', { removeSize: true });
  assert.match(out, /viewBox="0 0 10 20"/);
  assert.doesNotMatch(out, /width="10" height="20"><rect/);
  assert.match(optimizeSVG('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M1.23456 2L3 4"/></svg>', { decimals: 2 }), /viewBox="0 0 24 24".*d="M1.23 2L3 4"/);
});

test("recipe: unicode unescape leaves impossible code points alone", async () => {
  assert.equal((await runRecipe(BS + "u0041" + R`\u{1F600}\u{110000}`, [{ op: "uniunesc" }])).output, R`A😀\u{110000}`);
  const r = await runRecipe("Hello", [{ op: "caesar", args: [NaN] }]);
  assert.equal(r.failed, -1); assert.equal(r.output, "Hello");
});

test("date formats: ISO years, week/ordinal validation, range", () => {
  const one = Object.fromEntries(F.formatAll(Date.parse("0001-01-01T00:00:00Z"), "UTC").map(([k, , v]) => [k, v]));
  assert.equal(one.isoz, "0001-01-01T00:00:00+00:00");
  assert.equal(one.ordinal, "0001-001");
  const big = Object.fromEntries(F.formatAll(Date.parse("+012345-06-07T00:00:00Z"), "UTC").map(([k, , v]) => [k, v]));
  assert.equal(big.isoz, "+012345-06-07T00:00:00+00:00");
  assert.equal(F.parseAny("2026-W53-4").ms, Date.UTC(2026, 11, 31)); // 2026 has 53 ISO weeks
  assert.throws(() => F.parseAny("2025-W53"), /weeks 01 to 52/);
  assert.throws(() => F.parseAny("2026-W00"), /weeks 01 to 53/);
  assert.equal(F.parseAny("2024-366").ms, Date.UTC(2024, 11, 31));
  assert.throws(() => F.parseAny("2025-366"), /days 001 to 365/);
  assert.throws(() => F.parseAny("1e13", "unix"), /number/);
  assert.throws(() => F.parseAny("10000000000000", "unix"), /outside the range/);
  assert.throws(() => F.formatAll(1e20), /outside the range/);
  assert.deepEqual(F.isoWeekDate(2021, 1, 3), { year: 2020, week: 53, day: 7 });
  assert.deepEqual(F.isoWeekDate(2024, 12, 30), { year: 2025, week: 1, day: 1 });
  assert.equal(F.toExcel(Date.UTC(1900, 0, 1)), 1);
  assert.equal(F.toExcel(Date.UTC(2026, 0, 1, 12)), 46023.5);
  assert.equal(F.formatAll(0, "Asia/Kolkata").find(([k]) => k === "isoz")[2], "1970-01-01T05:30:00+05:30");
});

test("barcodes: GS1 check digits, UPC-A, EAN-8", () => {
  assert.equal(B.ean13("590123412345").text, "5901234123457");
  assert.equal(B.upca("03600029145").text, "036000291452");
  assert.equal(B.ean8("9638507").text, "96385074");
  assert.equal(B.gs1Check("0001234567890"), 5); // GTIN-14 body 00012345678905
  assert.throws(() => B.upca("036000291453"), /check digit should be 2/);
  assert.throws(() => B.ean13(""), /digits/);
  assert.equal(B.code128("Wikipedia").check, 88);
});

test("subnets: edge prefixes and IPv6", () => {
  const s0 = N.subnet4("10.1.2.3/0");
  assert.equal(N.ipv4ToString(s0.network), "0.0.0.0"); assert.equal(N.ipv4ToString(s0.broadcast), "255.255.255.255"); assert.equal(s0.usable, 2 ** 32 - 2);
  const s31 = N.subnet4("192.0.2.7/31");
  assert.equal(N.ipv4ToString(s31.first), "192.0.2.6"); assert.equal(N.ipv4ToString(s31.last), "192.0.2.7"); assert.equal(s31.usable, 2);
  const s32 = N.subnet4("192.0.2.7/32");
  assert.equal(N.ipv4ToString(s32.first), "192.0.2.7"); assert.equal(s32.total, 1);
  const s30 = N.subnet4("192.0.2.5/30");
  assert.equal(N.ipv4ToString(s30.first), "192.0.2.5"); assert.equal(N.ipv4ToString(s30.last), "192.0.2.6"); assert.equal(s30.usable, 2);
  assert.equal(N.subnet4("10.0.0.1 255.255.255.252").prefix, 30);
  assert.throws(() => N.subnet4("10.0.0.1 255.0.255.0"), /subnet mask/);
  assert.throws(() => N.subnet4(""), /IPv4/);
  assert.equal(N.subnet6("::/0").count, 2n ** 128n);
  assert.equal(N.subnet6("2001:db8::1/128").cidr, "2001:db8::1/128");
  assert.equal(N.ipv6Compress(N.parseIPv6("::")), "::");
  assert.equal(N.ipv6Compress(N.parseIPv6("::ffff:1.2.3.4")), "::ffff:102:304");
  assert.equal(N.parseIPv6("1.2.3.4"), null);
  assert.equal(N.modeToSymbolic(0o7777), "rwsrwsrwt");
  assert.equal(N.modeToSymbolic(0o7000), "--S--S--T");
  assert.equal(N.symbolicToMode("drwxr-x---"), 0o750);
});

test("HTTP reference matches RFC 9110 names", () => {
  const name = Object.fromEntries(N.HTTP_STATUS.map(([c, n]) => [c, n]));
  assert.equal(name[413], "Content Too Large"); assert.equal(name[422], "Unprocessable Content"); assert.equal(name[308], "Permanent Redirect");
  assert.equal(name[421], "Misdirected Request"); assert.equal(name[425], "Too Early"); assert.equal(name[103], "Early Hints");
  assert.equal(N.statusClass(302), "Redirect");
});

test("regex library: every pattern compiles and matches its sample as intended", () => {
  const find = (n) => N.REGEX_LIB.find((r) => r[0] === n);
  const all = (n, s) => { const [, p, f] = find(n); return [...s.matchAll(new RegExp(p, f.includes("g") ? f : f + "g"))].map((m) => m[0]); };
  for (const [n, p, f, , , sample] of N.REGEX_LIB) assert.ok(all(n, sample).length > 0, n), assert.doesNotThrow(() => new RegExp(p, f));
  assert.deepEqual(all("URL (http/https)", "See https://example.com/path?q=1, or (http://x.org)."), ["https://example.com/path?q=1", "http://x.org"]);
  assert.deepEqual(all("Integer", "-12 0 42 3.14"), ["-12", "0", "42"]);
  assert.deepEqual(all("Latitude, longitude", "51.5074, -0.1278 and 91, 10"), ["51.5074, -0.1278"]);
  assert.deepEqual(all("Unix path", "/usr/local/bin\nrelative/path"), ["/usr/local/bin"]);
  assert.deepEqual(all("Hashtag", "Loving #FreeTools and #privacy!"), ["#FreeTools", "#privacy"]);
  assert.deepEqual(all("ISO date (YYYY-MM-DD)", "2026-12-31 2026-13-01"), ["2026-12-31"]);
  assert.deepEqual(all("Time 24-hour", "09:30 23:59:59 24:00"), ["09:30", "23:59:59"]);
  assert.ok(N.luhn("4111 1111 1111 1111")); assert.ok(!N.luhn("4111 1111 1111 1112"));
});

test("redirects, curl, linters, commit check on edge input", () => {
  const rules = parseRedirects("/old /new\n/gone - 410");
  const html = redirectConfig(rules, "html");
  assert.doesNotMatch(html, /url=-/);
  assert.match(html, /gone \(410\)/);
  assert.equal(redirectConfig(parseRedirects("/a /b 308"), "nginx"), "location = /a { return 308 /b; }");
  assert.deepEqual(parseRedirects("# only comments\n\n"), []);
  const c = parseCurl(R`curl -u 'user:p@ss word' -H 'X-A: 1' --data-raw $'a\nb' https://x.io`);
  assert.equal(c.method, "POST"); assert.equal(c.data, "a\nb");
  assert.ok(c.headers.some(([k, v]) => k === "Authorization" && v === "Basic " + Buffer.from("user:p@ss word").toString("base64")));
  assert.equal(parseCurl("curl -I https://x.io").method, "HEAD");
  assert.equal(toCurl(parseCurl(toCurl(c))), toCurl(c));
  assert.throws(() => parseCurl(""), /./);
  assert.ok(Array.isArray(lintDockerfile("")));
  assert.doesNotThrow(() => lintYamlDocs("a: [\n"));
  assert.doesNotThrow(() => lintYamlDocs("\t- x"));
  assert.ok(checkCommit("").length > 0);
});

test("contrast fixer suggestions really pass WCAG", () => {
  assert.ok(Math.abs(contrast(parseColor("#777777"), parseColor("#ffffff")) - 4.48) < 0.01);
  assert.ok(Math.abs(contrast(parseColor("#000"), parseColor("#fff")) - 21) < 1e-9);
  for (const [fg, bg, t] of [["#8a8f98", "#ffffff", 4.5], ["#ff0000", "#ffffff", 7], ["#3366ff", "#000000", 7], ["#777", "#888", 3]]) {
    const r = adjustToContrast(fg, bg, t);
    if (r.color) assert.ok(contrast(parseColor(r.color), parseColor(bg)) >= t, `${fg} on ${bg}`);
  }
  assert.ok(Array.isArray(lintHTML("")));
});
