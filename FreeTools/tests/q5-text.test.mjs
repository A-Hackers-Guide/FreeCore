// Quality round 5: known-answer and robustness tests for the text, word and
// developer tools (lib/text.js, text3.js, lang4.js, md5.js, secrets.js,
// color.js, cron.js, qr.js, dev3.js).
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../lib/text.js";
import * as X from "../lib/text3.js";
import * as W from "../lib/lang4.js";
import * as C from "../lib/color.js";
import * as Q from "../lib/qr.js";
import * as D from "../lib/dev3.js";
import { md5 } from "../lib/md5.js";
import { password, passphrase, pin, strength, crackTime, uuid4, uuid7, nanoid, WORDS } from "../lib/secrets.js";
import { explainCron, nextRuns, parseCron } from "../lib/cron.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const fast = (fn, ms, label) => { const t = performance.now(); const r = fn(); const d = performance.now() - t; assert.ok(d < ms, `${label} took ${Math.round(d)} ms`); return r; };

/* ------------------------------------------------------------- counting */
test("word counter: graphemes, numbers, sentences", () => {
  const c = T.countText("👨‍👩‍👧 é 🇬🇧");
  assert.equal(c.chars, 5);            // family, space, é, space, flag
  assert.equal(c.noSpaces, 3);
  assert.equal(c.words, 1);            // é (with its combining mark) is one word; emoji aren't words
  assert.equal(T.countText("Pi is 3.14 and 1,000 is big.").words, 7);
  assert.equal(T.countText("Hi. there").sentences, 2);            // unterminated tail counts
  assert.equal(T.countText("One! Two? Three… Four.").sentences, 4);
  assert.equal(T.countText("Version 3.14 is out.").sentences, 1); // the dot in 3.14 doesn't end a sentence
  assert.equal(T.countText('He said "stop." Then left.').sentences, 2);
  const e = T.countText("");
  assert.deepEqual([e.words, e.chars, e.sentences, e.paragraphs, e.lines, e.bytes], [0, 0, 0, 0, 0, 0]);
  assert.equal(T.countText(null).words, 0);
  assert.equal(T.countText("a\n\nb\nc").paragraphs, 2);
  assert.equal(T.countText("€").bytes, 3);
  assert.equal(T.graphemeCount("🏳️‍🌈x"), 2);
});

test("case converter", () => {
  const c = (m, s) => T.CASES[m].fn(s);
  assert.equal(c("camel", "XMLHttpRequest parser"), "xmlHttpRequestParser");
  assert.equal(c("pascal", "hello world_again"), "HelloWorldAgain");
  assert.equal(c("snake", "helloWorld foo-bar"), "hello_world_foo_bar");
  assert.equal(c("constant", "max retry count"), "MAX_RETRY_COUNT");
  assert.equal(c("kebab", "Some Title Here"), "some-title-here");
  assert.equal(c("dot", "a b c"), "a.b.c");
  assert.equal(c("slug", "  Crème Brûlée: 2 for £5!  "), "creme-brulee-2-for-5");
  assert.equal(c("title", "the lord of the rings: the return of the king"), "The Lord of the Rings: The Return of the King");
  assert.equal(c("title", "what are you looking for"), "What Are You Looking For"); // last word is capitalised
  assert.equal(c("sentence", "hello. how are you? i am fine"), "Hello. How are you? I am fine");
  assert.equal(c("inverse", "Hello"), "hELLO");
  assert.equal(c("alternating", "abcd"), "aBcD");
  for (const m of Object.keys(T.CASES)) assert.equal(typeof c(m, ""), "string");
});

test("find & replace: literal, regex groups, whole words, invalid patterns", () => {
  assert.deepEqual(T.replaceAllText("a.b.c", ".", "-"), { text: "a-b-c", count: 2 });
  assert.equal(T.replaceAllText("cost $5", "cost", "price $1").text, "price $1 $5"); // literal: $1 stays
  assert.equal(T.replaceAllText("John Smith", "(\\w+) (\\w+)", "$2, $1", { regex: true }).text, "Smith, John");
  assert.equal(T.replaceAllText("2026-12-04", "(?<y>\\d+)-(?<m>\\d+)-(?<d>\\d+)", "$<d>/$<m>/$<y>", { regex: true }).text, "04/12/2026");
  assert.equal(T.replaceAllText("x", "x", "[$&] $$ $9", { regex: true }).text, "[x] $ $9");
  assert.equal(T.replaceAllText("cat catalog café", "cat", "dog", { whole: true }).text, "dog catalog café");
  assert.equal(T.replaceAllText("café cafés", "café", "tea", { whole: true }).text, "tea cafés"); // non-ASCII word edges
  assert.equal(T.replaceAllText("Hello HELLO", "hello", "hi", { icase: false }).count, 0);
  assert.equal(T.replaceAllText("abc", "", "x").count, 0);
  assert.throws(() => T.findRegex("(", { regex: true }));
  assert.equal(T.findRegex("(", { regex: false }).source.includes("\\("), true);
});

test("diff: minimal edits, common ends, huge inputs fall back quickly", () => {
  const d = T.diff("a\nb\nc\nd", "a\nx\nc\nd");
  assert.deepEqual(d.map((e) => e.op + e.text), ["=a", "-b", "+x", "=c", "=d"]);
  const ch = T.diff("kitten", "sitting", { mode: "char" });
  assert.equal(ch.filter((e) => e.op !== "=").length, 5); // LCS "ittn" (4): 2 removed + 3 added
  assert.equal(ch.filter((e) => e.op === "=").map((e) => e.text).join(""), "ittn");
  assert.deepEqual(T.diff("", "").map((e) => e.op), ["="]);
  assert.deepEqual(T.diff("same", "same").map((e) => e.op), ["="]);
  assert.equal(T.diff("A b", "a  B", { mode: "line", ignoreCase: true, ignoreSpace: true })[0].op, "=");
  // Words: reconstructs both sides.
  const w = T.diff("the quick brown fox", "the slow brown dog", { mode: "word" });
  assert.equal(w.filter((e) => e.op !== "+").map((e) => e.text).join(""), "the quick brown fox");
  assert.equal(w.filter((e) => e.op !== "-").map((e) => e.b ?? e.text).join(""), "the slow brown dog");
  const big = fast(() => T.diff("x\n".repeat(50000), "y\n".repeat(50000)), 5000, "100k-line diff");
  assert.equal(big.filter((e) => e.op === "-").length, 50000);
  const edit = "line\n".repeat(100000);
  assert.equal(fast(() => T.diff(edit, edit + "extra"), 2000, "append diff").filter((e) => e.op === "+").length, 1);
});

test("markdown never lets script through", () => {
  const html = T.markdown([
    "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "[a](javascript:alert(1))", "[b](JaVaScRiPt:alert(1))",
    "[c](java\tscript:alert(1))", "![d](javascript:alert(1))", "[e](data:text/html,<script>alert(1)</script>)", "[f](vbscript:x)",
    '[g](https://ok.example/"onmouseover="alert(1))', "`<b>code</b>`",
  ].join("\n\n"));
  assert.doesNotMatch(html, /<script|<img src=x|href="javascript|src="javascript|href="data:|href="vbscript|" onmouseover=/i);
  for (const [, u] of html.matchAll(/(?:href|src)="([^"]*)"/g)) assert.match(u, /^(#|https:\/\/)/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /<code>&lt;b&gt;code&lt;\/b&gt;<\/code>/);
  // Emphasis characters inside URLs leave the URL alone.
  const u = T.markdown("[x](https://a.example/_b_/*c*) and https://b.example/__init__.py");
  assert.match(u, /href="https:\/\/a\.example\/_b_\/\*c\*"/);
  assert.match(u, /href="https:\/\/b\.example\/__init__\.py"/);
  assert.doesNotMatch(u, /<em>|<strong>/);
  assert.equal(T.markdown("**bold** _it_ ~~gone~~"), "<p><strong>bold</strong> <em>it</em> <del>gone</del></p>");
  assert.equal(T.markdown(""), "");
  assert.ok(fast(() => T.markdown("# Title\n\n" + "Some *text* with a [link](https://x.example).\n".repeat(20000)), 3000, "1 MB markdown").length > 0);
});

test("encoders: Base64 (UTF-8, URL-safe), HTML entities, hex, binary", () => {
  assert.equal(T.b64encode("✓"), "4pyT");
  assert.equal(T.b64encode("€"), "4oKs");
  assert.equal(T.b64encode(new Uint8Array([0xfb, 0xff])), "+/8=");
  assert.equal(T.b64encode(new Uint8Array([0xfb, 0xff]), { url: true }), "-_8");
  assert.equal(T.b64decode("-_8"), T.b64decode("+/8="));
  assert.equal(T.b64decode("SGVsbG8sIHdvcmxkIQ"), "Hello, world!"); // missing padding is fine
  assert.equal(T.b64decode("SGVs bG8=\n"), "Hello");
  assert.throws(() => T.b64decode("abc$"), /valid Base64/);
  assert.throws(() => T.b64decode("a"), /valid Base64/);
  assert.equal(T.htmlEncode(`<a href="x">Tom & 'Jerry'</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;");
  assert.equal(T.htmlDecode("&lt;&#x1F600;&#65;&amp;&nbsp;&bogus;"), "<😀A& &bogus;");
  assert.equal(T.htmlDecode("&#99999999;&#x110000;"), "&#99999999;&#x110000;"); // out of range: left alone, no throw
  assert.equal(T.hexEncode("Hi✓"), "48 69 e2 9c 93");
  assert.equal(T.hexDecode("0x48 0x69"), "Hi");
  assert.throws(() => T.hexDecode("abc"));
  assert.equal(T.binEncode("A"), "01000001");
  assert.equal(T.binDecode("01000001 01000010"), "AB");
  assert.equal(T.rot13("Hello, World!"), "Uryyb, Jbeyq!");
  assert.equal(T.rot13(T.rot13("Round trip")), "Round trip");
});

test("hashes: MD5 vectors (SHA via WebCrypto)", async () => {
  assert.equal(md5(""), "d41d8cd98f00b204e9800998ecf8427e");
  assert.equal(md5("abc"), "900150983cd24fb0d6963f7d28e17f72");
  assert.equal(md5("The quick brown fox jumps over the lazy dog"), "9e107d9d372bb6826bd81d3542a419d6");
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const sha = async (a, s) => hex(await crypto.subtle.digest(a, new TextEncoder().encode(s)));
  assert.equal(await sha("SHA-1", "abc"), "a9993e364706816aba3e25717850c26c9cd0d89d");
  assert.equal(await sha("SHA-256", ""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(await sha("SHA-256", "abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("JWT decode: base64url without padding, bad payloads, odd dates", () => {
  const enc = (o) => T.b64encode(JSON.stringify(o), { url: true });
  const tok = `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: "1234567890", name: "Ada ✓", iat: 1516239022, exp: 4102444800 })}.sig`;
  assert.ok(tok.startsWith("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."));
  const d = T.decodeJWT(tok);
  assert.equal(d.payload.name, "Ada ✓");
  assert.equal(d.times.iat.toISOString(), "2018-01-18T01:30:22.000Z");
  assert.equal(d.expired, false);
  assert.equal(T.decodeJWT(`${enc({ alg: "none" })}.${enc({ a: 1 })}.`).payload.a, 1); // eyJhIjoxfQ: length % 4 = 2
  assert.throws(() => T.decodeJWT(`${enc({ alg: "none" })}.${T.b64encode("null", { url: true })}.x`), /payload/);
  assert.throws(() => T.decodeJWT("not-a-token"), /three parts/);
  assert.throws(() => T.decodeJWT("abc.def.ghi"), /header/);
  const odd = T.decodeJWT(`${enc({ alg: "none" })}.${enc({ exp: 1e20, iat: "yesterday" })}.`);
  assert.deepEqual(odd.times, {}); // no "Invalid Date" shown
  assert.equal(odd.expired, null);
});

test("timestamps: seconds, milliseconds, microseconds, negatives, limits", () => {
  assert.equal(T.parseTimestamp("1700000000"), 1700000000000);
  assert.equal(T.parseTimestamp("1700000000123"), 1700000000123);
  assert.equal(T.parseTimestamp("1700000000123456"), 1700000000123.456);
  assert.equal(T.parseTimestamp("-86400"), -86400000);
  assert.equal(T.parseTimestamp("0"), 0);
  assert.equal(T.parseTimestamp("2026-12-31T12:00Z"), Date.UTC(2026, 11, 31, 12));
  assert.ok(Number.isNaN(T.parseTimestamp("")));
  assert.ok(Number.isNaN(T.parseTimestamp("soon")));
  assert.ok(Number.isNaN(T.parseTimestamp("1e30")));
  assert.ok(Number.isNaN(T.parseTimestamp("99999999999999999999"))); // beyond what a Date can hold
});

test("passwords, passphrases, PINs, strength and UUIDs", () => {
  const p = password({ length: 16 });
  assert.equal(p.value.length, 16);
  near(p.entropy, 16 * Math.log2(26 + 26 + 10 + 25), 1e-9); // 25 symbols
  assert.match(p.value, /[a-z]/); assert.match(p.value, /[A-Z]/); assert.match(p.value, /\d/); assert.match(p.value, /[^a-zA-Z0-9]/);
  assert.doesNotMatch(password({ length: 64, avoidAmbiguous: true }).value, /[Il1O0o|`'"]/);
  assert.throws(() => password({ lower: false, upper: false, digits: false, symbols: false }));
  assert.equal(password({ length: 2 }).value.length, 2);
  const pp = passphrase({ words: 4, sep: " ", number: false });
  assert.equal(pp.value.split(" ").length, 4);
  near(pp.entropy, 4 * Math.log2(WORDS.length), 1e-9);
  assert.match(pin(6).value, /^\d{6}$/);
  assert.equal(strength("password1").score, 0);
  assert.ok(strength("password1").bits <= 12);
  assert.equal(strength("").label, "Empty");
  assert.ok(strength("correct horse battery staple").score >= 3);
  assert.equal(crackTime(10), "instantly");
  assert.equal(crackTime(1000), "longer than the age of the universe");
  for (let i = 0; i < 20; i++) assert.match(uuid4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const v7 = uuid7(Date.UTC(2026, 0, 1));
  assert.match(v7, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(parseInt(v7.replace(/-/g, "").slice(0, 12), 16), Date.UTC(2026, 0, 1));
  assert.match(nanoid(), /^[A-Za-z0-9_-]{21}$/);
});

/* ---------------------------------------------------------------- colour */
test("colour conversions and contrast", () => {
  assert.deepEqual(C.parseColor("#ff0000"), { r: 255, g: 0, b: 0, a: 1 });
  assert.deepEqual(C.parseColor("hsl(0, 100%, 50%)"), { r: 255, g: 0, b: 0, a: 1 });
  assert.deepEqual(C.parseColor("hsl(120deg 100% 25%)"), { r: 0, g: 128, b: 0, a: 1 });
  assert.deepEqual(C.parseColor("rgb(100% 50% 0% / 50%)"), { r: 255, g: 128, b: 0, a: 0.5 });
  assert.deepEqual(C.parseColor("RebeccaPurple"), { r: 102, g: 51, b: 153, a: 1 });
  assert.equal(C.parseColor("#12345"), null);
  assert.equal(C.parseColor("rgb(1, 2)"), null);       // missing channel: null, never NaN
  assert.equal(C.parseColor("hsl(a, b, c)"), null);
  assert.equal(C.parseColor("oklch()"), null);
  assert.equal(C.parseColor(""), null);
  assert.deepEqual(C.parseColor("rgb(300, -5, 10)"), { r: 255, g: 0, b: 10, a: 1 }); // clamped
  assert.equal(C.toHex({ r: 255, g: 128, b: 0, a: 0.5 }), "#ff800080");
  assert.equal(C.toHex({ r: 999, g: -1, b: NaN }), "#ff0000");
  const f = C.formats(C.parseColor("#ff0000"));
  assert.equal(f.hsl, "hsl(0 100% 50%)");
  assert.equal(f.hsv, "hsv(0, 100%, 100%)");
  assert.equal(f.oklch, "oklch(62.8% 0.2577 29.23)");
  assert.deepEqual(C.rgbToHsl({ r: 128, g: 128, b: 128 }).s, 0);
  assert.deepEqual(C.rgbToCmyk({ r: 255, g: 0, b: 0 }), { c: 0, m: 100, y: 100, k: 0 });
  assert.deepEqual(C.rgbToCmyk({ r: 0, g: 0, b: 0 }), { c: 0, m: 0, y: 0, k: 100 });
  assert.deepEqual(C.cmykToRgb(0, 100, 100, 0), { r: 255, g: 0, b: 0 });
  near(C.rgbToLab({ r: 255, g: 255, b: 255 }).l, 100, 0.01);
  near(C.rgbToLab({ r: 255, g: 0, b: 0 }).a, 80.1, 0.1);
  near(C.contrast({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }), 21, 1e-9);
  near(C.contrast({ r: 119, g: 119, b: 119 }, { r: 255, g: 255, b: 255 }), 4.48, 0.01);
  assert.deepEqual(C.wcag(4.5), { aaNormal: true, aaLarge: true, aaaNormal: false, aaaLarge: true, ui: true });
  // Round trips through HSL, OKLCH and Lab stay within one step per channel.
  for (let i = 0; i < 300; i++) {
    const c = { r: (i * 97) % 256, g: (i * 53 + 17) % 256, b: (i * 31 + 101) % 256 };
    const hsl = C.rgbToHsl(c), ok = C.rgbToOklch(c), lab = C.rgbToLab(c), back = [C.hslToRgb(hsl.h, hsl.s, hsl.l), C.oklchToRgb(ok.l, ok.c, ok.h), C.labToRgb(lab.l, lab.a, lab.b)];
    for (const b of back) for (const k of ["r", "g", "b"]) assert.ok(Math.abs(b[k] - c[k]) <= 1, `${JSON.stringify(c)} → ${JSON.stringify(b)}`);
  }
  assert.equal(C.harmony(C.parseColor("#3366cc"), "triadic").length, 3);
  assert.ok(C.palette(C.parseColor("#3366cc")).every((x) => /^#[0-9a-f]{6}$/.test(x)));
});

/* ------------------------------------------------------------------ cron */
test("cron: steps, OR rule, star rule, impossible dates, last day", () => {
  const at = (expr, n, from) => nextRuns(expr, n, from).map((d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`);
  const jan1 = new Date(2026, 0, 1, 0, 0);
  assert.deepEqual(at("*/15 9-17 * * 1-5", 3, new Date(2026, 0, 2, 16, 50)), ["2026-1-2 17:00", "2026-1-2 17:15", "2026-1-2 17:30"]);
  assert.deepEqual(at("5/20 * * * *", 3, jan1), ["2026-1-1 0:05", "2026-1-1 0:25", "2026-1-1 0:45"]);
  // Day of month and day of week both set: either matches (Friday the 2nd/9th, or the 13th).
  assert.deepEqual(at("0 0 13 * 5", 3, jan1), ["2026-1-2 0:00", "2026-1-9 0:00", "2026-1-13 0:00"]);
  // With */2 in the day field, classic cron requires both (odd days that are Mondays).
  assert.deepEqual(at("0 0 */2 * 1", 2, jan1), ["2026-1-5 0:00", "2026-1-19 0:00"]);
  assert.deepEqual(at("0 0 * * 7", 1, jan1), ["2026-1-4 0:00"]); // 7 = Sunday too
  assert.deepEqual(at("0 12 L 2 *", 2, jan1), ["2026-2-28 12:00", "2027-2-28 12:00"]);
  assert.deepEqual(at("0 0 29 2 *", 1, jan1), ["2028-2-29 0:00"]);
  assert.deepEqual(at("@monthly", 2, jan1), ["2026-2-1 0:00", "2026-3-1 0:00"]);
  assert.deepEqual(at("0 9 * jan-mar mon", 1, jan1), ["2026-1-5 9:00"]);
  assert.deepEqual(fast(() => nextRuns("0 0 30 2 *", 3, jan1), 500, "Feb 30"), []);
  assert.throws(() => parseCron("0 0 5-2 * *"), /backwards/);
  assert.throws(() => parseCron("61 * * * *"), /out of range/);
  assert.throws(() => parseCron("*/0 * * * *"), /Step/);
  assert.throws(() => parseCron("* * *"), /5 fields/);
  assert.throws(() => parseCron(""), /5 fields/);
  assert.equal(explainCron("30 9 * * 1-5"), "At 09:30, on Monday through Friday.");
  assert.equal(explainCron("*/5 * * * *"), "Every 5 minutes.");
});

/* -------------------------------------------------------------------- QR */
// An independent reader: unmask the matrix, read the codewords in zig-zag
// order and compare with a bit stream built here from scratch (byte mode).
function readCodewords(q) {
  const n = q.size, ver = q.version;
  const fn = Array.from({ length: n }, () => new Array(n).fill(false));
  const mark = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < n && y < n) fn[y][x] = true; };
  mark(0, 0, 9, 9); mark(n - 8, 0, 8, 9); mark(0, n - 8, 9, 8);             // finders, separators, format
  mark(6, 0, 1, n); mark(0, 6, n, 1);                                         // timing
  const al = Q.alignmentPositions(ver);
  for (const ay of al) for (const ax of al) if (!((ax < 9 && ay < 9) || (ax > n - 10 && ay < 9) || (ax < 9 && ay > n - 10))) mark(ax - 2, ay - 2, 5, 5);
  if (ver >= 7) { mark(n - 11, 0, 3, 6); mark(0, n - 11, 6, 3); }           // version info
  const masks = [(i, j) => (i + j) % 2 === 0, (i) => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0,
    (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0,
    (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0, (i, j) => (((i + j) % 2) + ((i * j) % 3)) % 2 === 0];
  const m = masks[q.mask];
  const bits = [];
  let up = true;
  for (let x = n - 1; x > 0; x -= 2) {
    if (x === 6) x = 5;
    for (let k = 0; k < n; k++) {
      const y = up ? n - 1 - k : k;
      for (const xx of [x, x - 1]) if (!fn[y][xx]) bits.push(q.get(xx, y) !== m(y, xx) ? 1 : 0);
    }
    up = !up;
  }
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  return out;
}
function byteStream(text, ver, ecl) {
  const data = [...new TextEncoder().encode(text)], cap = Q.dataCodewords(ver, ecl) * 8, bits = [];
  const put = (v, len) => { for (let i = len - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(data.length, ver < 10 ? 8 : 16); for (const b of data) put(b, 8);
  put(0, Math.min(4, cap - bits.length));
  while (bits.length % 8) bits.push(0);
  const bytes = [];
  for (let i = 0; i < bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  for (let p = 0; bytes.length < cap / 8; p++) bytes.push(p % 2 ? 0x11 : 0xec);
  return bytes;
}
test("QR: codewords read back from the matrix match an independent encoder", () => {
  const cases = [["hello", "L"], ["Wi-Fi ünïcode ✓", "H"], ["https://example.com/a?b=c", "Q"], ["x".repeat(150), "M"], ["y".repeat(400), "L"], ["z".repeat(1000), "H"]];
  for (const [text, ecl] of cases) {
    const q = Q.encodeQR(text, { ecl, boostEcl: false });
    assert.equal(q.mode, "byte");
    const want = Q.addEcc(byteStream(text, q.version, ecl), q.version, ecl);
    assert.deepEqual(readCodewords(q).slice(0, want.length), want, `${text.slice(0, 12)} v${q.version} ${ecl}`);
  }
  assert.ok(Q.encodeQR("y".repeat(400), { ecl: "L", boostEcl: false }).version >= 7); // version-info areas covered
  // Mode choice and capacity edges.
  assert.equal(Q.chooseMode("0123"), "numeric");
  assert.equal(Q.chooseMode("HELLO WORLD $%*+-./:"), "alnum");
  assert.equal(Q.chooseMode("hello"), "byte");
  assert.equal(Q.encodeQR("1".repeat(41), { ecl: "L", boostEcl: false }).version, 1);   // v1-L numeric holds 41
  assert.equal(Q.encodeQR("1".repeat(42), { ecl: "L", boostEcl: false }).version, 2);
  assert.equal(Q.encodeQR("A".repeat(25), { ecl: "L", boostEcl: false }).version, 1);   // alnum holds 25
  assert.equal(Q.encodeQR("a".repeat(17), { ecl: "L", boostEcl: false }).version, 1);   // byte holds 17
  assert.equal(Q.encodeQR("a".repeat(2953), { ecl: "L" }).version, 40);
  assert.throws(() => Q.encodeQR("a".repeat(2954), { ecl: "L" }));
  assert.equal(Q.wifiPayload({ ssid: 'a"b,c', password: "", security: "nopass" }).startsWith("WIFI:T:nopass;S:a\\\"b\\,c;"), true);
});

/* ------------------------------------------------------- text3 / lang4 */
test("readability formulas on a known sentence", () => {
  const r = X.readability("The cat sat on the mat.");
  assert.deepEqual([r.words, r.sentences, r.syllables], [6, 1, 6]);
  assert.equal(r.fleschRE, 116.1);      // 206.835 − 1.015·6 − 84.6·1
  assert.equal(r.fkGrade, -1.4);        // 0.39·6 + 11.8·1 − 15.59 = −1.45, rounded to one decimal
  assert.equal(X.readability("   "), null);
  assert.equal(X.syllables("beautiful"), 3);
  assert.equal(X.syllables("cake"), 1);
  assert.equal(X.fleschLabel(116.1), "Very easy (age 11)");
});

test("Morse, NATO and Braille round trips", () => {
  assert.equal(X.toMorse("SOS"), "... --- ...");
  assert.equal(X.toMorse("Hi there"), ".... .. / - .... . .-. .");
  assert.equal(X.fromMorse(X.toMorse("HELLO WORLD 123?")), "HELLO WORLD 123?");
  assert.equal(X.fromMorse("...—..."), "�"); // unknown code, no throw
  assert.equal(X.toMorse(""), "");
  assert.equal(X.natoString("Ab 3"), "Alfa Bravo / Three");
  assert.equal(X.natoString("9", { icao: true }), "Niner");
  assert.equal(X.fromNato("Hotel Echo Lima Lima Oscar / Niner"), "HELLO 9");
  for (const s of ["Hello World 2026", "NASA and abc", "3.14 and 1,000", "ok?"]) assert.equal(X.fromBraille(X.toBraille(s)), s);
  assert.equal(X.toBraille("ab"), "⠁⠃");
  assert.equal(X.toBraille("A1"), "⠠⠁⠼⠁");
});

test("Unicode inspector: astral characters, invisibles, big pastes", () => {
  const e = X.inspectChar("😀");
  assert.deepEqual([e.code, e.utf8, e.utf16, e.html, e.js], ["U+1F600", "F0 9F 98 80", "D83D DE00", "&#x1F600;", "\\u{1F600}"]);
  assert.equal(X.inspectChar("é").cat, "Ll");
  assert.equal(X.inspect("a​b").filter((c) => c.invisible).length, 1);
  assert.equal(X.countInvisible("a​b c\td\n‮"), 3);
  assert.equal(X.countCodePoints("a😀b"), 3);
  const big = "word ​ ".repeat(400000);
  assert.equal(fast(() => X.countInvisible(big), 2000, "invisible count"), 400000);
  assert.equal(X.inspect(big, 1500).length, 1500);
  assert.equal(X.cleanInvisible("a​b c 👍️"), "ab c 👍️");
});

test("text tables, HTML → Markdown, clean-up", () => {
  assert.equal(X.renderTable([["a", "b|c"], ["1", "2"]]), "| a   | b\\|c |\n| --- | ---- |\n| 1   | 2    |");
  assert.equal(X.renderTable([]), "");
  const rows = Array.from({ length: 150000 }, (_, i) => [String(i), "x"]);
  assert.ok(fast(() => X.renderTable(rows, { style: "csv" }), 3000, "150k-row table").length > 0); // no call-stack overflow
  assert.equal(X.maxOf([3, 9, 2]), 9);
  assert.equal(X.maxOf([], 0), 0);
  assert.equal(X.htmlToMarkdown("<h1>T</h1><p>A <b>b</b> <a href='javascript:x'>bad</a> <a href='https://x.example'>ok</a></p><script>alert(1)</script>"), "# T\n\nA **b** bad [ok](https://x.example)");
  assert.equal(X.htmlToMarkdown("<ul><li>One<li>Two</ul>"), "- One\n- Two");
  const many = "<p>x</p><script>var a = 1;</script>".repeat(5000);
  assert.equal(fast(() => X.htmlToMarkdown(many), 3000, "5000 script tags").split("\n\n").length, 5000);
  assert.equal(X.cleanText("“Hi” — it’s…", { quotes: true }), "\"Hi\" - it's...");
  assert.equal(X.cleanText("a  b\n\n\n\nc", { collapseSpaces: true, blankLines: true }), "a b\n\nc");
  assert.equal(X.cleanText("Crème", { accents: true }), "Creme");
  assert.equal(X.lineOp("b\na\nB", "dedupe"), "b\na");
  assert.throws(() => X.lineOp("x", "keep", { arg: "(", regex: true }));
});

test("ciphers: Caesar, ROT13, Vigenère, Atbash, Affine, rail fence", () => {
  assert.equal(W.caesar("abc XYZ", 3), "def ABC");
  assert.equal(W.caesar("Hello", 13), "Uryyb");
  assert.equal(W.caesar("abc", -29), "xyz");
  assert.equal(W.vigenere("ATTACKATDAWN", "LEMON"), "LXFOPVEFRNHR");
  assert.equal(W.vigenere("LXFOPVEFRNHR", "LEMON", true), "ATTACKATDAWN");
  assert.equal(W.vigenere("abc", "123"), "abc"); // no letters in the key: unchanged
  assert.equal(W.atbash("abc XYZ"), "zyx CBA");
  assert.equal(W.affine("AFFINE CIPHER", 5, 8), "IHHWVC SWFRCP");
  assert.equal(W.affine("IHHWVC SWFRCP", 5, 8, true), "AFFINE CIPHER");
  assert.throws(() => W.affine("x", 2, 1));
  assert.equal(W.railFence("WEAREDISCOVEREDFLEEATONCE", 3), "WECRLTEERDSOEEFEAOCAIVDEN");
  assert.equal(W.railFence("WECRLTEERDSOEEFEAOCAIVDEN", 3, true), "WEAREDISCOVEREDFLEEATONCE");
  assert.equal(W.railFence("", 3), "");
  assert.equal(W.crackCaesar(W.caesar("the quick brown fox jumps over the lazy dog", 7))[0].shift, 7);
});

test("phonetic codes, palindromes, anagrams, word finder", () => {
  for (const [n, c] of [["Robert", "R163"], ["Rupert", "R163"], ["Ashcraft", "A261"], ["Tymczak", "T522"], ["Pfister", "P236"], ["Honeyman", "H555"], ["", ""]]) assert.equal(W.soundex(n), c);
  assert.equal(W.metaphone("Knight"), "NT");
  assert.equal(W.metaphone("Thumb"), "0M");    // TH → 0, B silent after a final M
  assert.equal(W.metaphone("Smith"), W.metaphone("Smyth"));
  assert.ok(W.isPalindrome("A man, a plan, a canal: Panama!"));
  assert.ok(!W.isPalindrome(""));
  assert.equal(W.longestPalindrome("xxracecaryy"), "racecar");
  fast(() => W.longestPalindrome("ab".repeat(2e6)), 2000, "long palindrome search");
  assert.equal(W.reverseAdd("89").steps.length, 24);
  assert.throws(() => W.reverseAdd("12x"));
  assert.deepEqual(W.anagrams("listen", ["silent", "enlist", "tinsel", "listen", "list"]), ["silent", "enlist", "tinsel"]);
  assert.deepEqual(W.wordsFrom("ca?", ["cat", "act", "cab", "dog", "a"]), ["cat", "act", "cab"]);
  assert.deepEqual(W.patternMatch("c?t", ["cat", "cot", "cart"]), ["cat", "cot"]);
  assert.deepEqual(fast(() => W.patternMatch("*".repeat(60) + "q", Array.from({ length: 5000 }, () => "aaaaaaaaaaaaaaaaaaaa")), 1000, "star pattern"), []);
  assert.equal(W.tileScore("quiz"), 22);
  assert.equal(W.pigLatin("string apple"), "ingstray appleway");
  assert.equal(W.fromPigLatin("ingstray"), "string");
});

/* ------------------------------------------------------------------ dev3 */
test("semver: spec ordering, caret on 0.x, prerelease rules", () => {
  const order = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0"];
  assert.deepEqual(D.sortSemver([...order].reverse()), order);
  assert.equal(D.compareSemver("1.0.0+build.1", "1.0.0+build.2"), 0);
  assert.equal(D.describeRange("^0.2.3"), ">=0.2.3 <0.3.0-0");
  assert.equal(D.describeRange("^0.0.3"), ">=0.0.3 <0.0.4-0");
  assert.equal(D.satisfies("0.2.9", "^0.2.3"), true);
  assert.equal(D.satisfies("0.3.0", "^0.2.3"), false);
  assert.equal(D.satisfies("1.9.9", "~1.9"), true);
  assert.equal(D.satisfies("2.0.0-rc.1", "^1.2.0"), false);
  assert.equal(D.satisfies("1.3.0-beta", "^1.2.0"), false);           // prereleases only with a matching tuple
  assert.equal(D.satisfies("1.2.4-beta.3", ">=1.2.4-beta.1"), true);
  assert.equal(D.satisfies("1.5.0", "1.0 - 1.5"), true);
  assert.equal(D.satisfies("1.6.0", "1.0 - 1.5"), false);
  assert.equal(D.satisfies("3.0.0", "^1 || ^2 || >=3"), true);
  assert.equal(D.parseSemver("01.2.3"), null);
  assert.throws(() => D.satisfies("1.2.3", "~>x.y"));
  assert.equal(D.bumpSemver("1.2.3-rc.1", "patch"), "1.2.3");
  assert.equal(D.bumpSemver("1.2.3", "prerelease", "beta"), "1.2.4-beta.0");
});

test("TOTP / HOTP, CSS units, easing, type scale, meta tags, placeholder, mock data", async () => {
  const key = new TextEncoder().encode("12345678901234567890");
  assert.equal(await D.totp(key, 59, { digits: 8 }), "94287082");
  assert.equal(await D.totp(key, 1111111109, { digits: 8 }), "07081804");
  assert.equal(await D.hotp(key, 0), "755224");
  assert.equal(D.base32Encode(new TextEncoder().encode("foobar")), "MZXW6YTBOI");
  assert.deepEqual([...D.base32Decode("MZXW6YTBOI======")], [...new TextEncoder().encode("foobar")]);
  assert.throws(() => D.base32Decode("189"), /Base32/);
  const u = D.cssConvert(16, "px");
  assert.deepEqual([u.rem, u.pt, u.in * 96], [1, 12, 16]);
  near(D.cssConvert(1, "in").cm, 2.54, 1e-12);
  assert.equal(D.fmtCss(NaN), "—");
  near(D.cubicBezier(0, 0, 1, 1)(0.37), 0.37, 1e-6);
  near(D.cubicBezier(0.25, 0.1, 0.25, 1)(0.5), 0.8024, 1e-3);
  assert.equal(D.typeScale(16, 1.25, 0, 2).find((s) => s.step === 2).px, 25);
  assert.equal(D.fluidClamp(16, 20, 320, 1280), "clamp(1rem, 0.9167rem + 0.4167vw, 1.25rem)");
  assert.throws(() => D.fluidClamp(NaN, 20, 320, 1280));
  const m = D.metaTags({ title: `"<x>" & co`, description: "d", url: "https://e.example/?a=1&b=2" });
  assert.match(m, /<title>&quot;&lt;x&gt;&quot; &amp; co<\/title>/);
  assert.match(m, /href="https:\/\/e\.example\/\?a=1&amp;b=2"/);
  assert.doesNotMatch(D.placeholderSVG(10, 10, '"/><script>', "#000", "<b>"), /<script>|<b>/);
  const rows = D.mockRows([{ type: "company" }, { type: "email" }, { type: "uuid" }], 200, "seed");
  assert.deepEqual(rows, D.mockRows([{ type: "company" }, { type: "email" }, { type: "uuid" }], 200, "seed"));
  assert.ok(rows.every((r) => /^[A-Z][a-z]+ [A-Za-z]+$/.test(r.company) && /@example\.(com|org|net)$/.test(r.email)));
  assert.equal(D.rowsToSQL([{ "first name": "O'Neil" }], "t"), `INSERT INTO t ("first name") VALUES ('O''Neil');\n`);
  const url = D.parseURL("https://user:p%40ss@example.com:8080/a%20b/c?x=1&x=2#frag");
  assert.deepEqual([url.password, url.port, url.segments[0], url.params.length, url.hash], ["p@ss", "8080", "a b", 2, "frag"]);
  assert.throws(() => D.parseURL("not a url"));
});
