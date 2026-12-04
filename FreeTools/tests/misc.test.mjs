import test from "node:test";
import assert from "node:assert/strict";
import { stats, loanPayment, amortize, compound, evalFraction, toFraction, tip } from "../lib/numbers.js";
import { parseColor, contrast, rgbToOklch, oklchToRgb, toHex, rgbToHsl, hslToRgb } from "../lib/color.js";
import { explainCron, nextRuns } from "../lib/cron.js";
import { diff, parseCSV, csvToJSON, jsonToCSV, markdown, CASES, b64encode, b64decode, decodeJWT, countText } from "../lib/text.js";
import { password, passphrase, strength, uuid4, uuid7, WORDS } from "../lib/secrets.js";
import { parseRanges } from "../lib/pdf.js";

test("statistics", () => {
  const s = stats([2, 4, 4, 4, 5, 5, 7, 9]);
  assert.equal(s.mean, 5); assert.equal(s.popStdDev, 2); assert.equal(s.median, 4.5); assert.deepEqual(s.mode, [4]);
  assert.equal(s.q1, 4); assert.equal(s.q3, 5.5);
});
test("money", () => {
  assert.equal(loanPayment(200000, 6, 360).toFixed(2), "1199.10");
  const a = amortize(1000, 12, 12);
  assert.equal(a.rows.length, 12); assert.ok(a.rows[11].balance < 0.01);
  assert.equal(compound({ principal: 1000, ratePct: 12, years: 1, n: 12 }).final.toFixed(2), "1126.83");
  assert.equal(tip(100, 15, 4).each, 28.75);
});
test("fractions", () => {
  assert.equal(evalFraction("1/2 + 1/3").toString(), "5/6");
  assert.equal(evalFraction("1 1/2 * 2/3").toString(), "1");
  assert.equal(evalFraction("(3/4)^-2").toString(), "16/9");
  assert.equal(evalFraction("7/4").mixed(), "1 3/4");
  assert.equal(toFraction(0.375).toString(), "3/8");
  assert.throws(() => evalFraction("1/0"));
});
test("colour", () => {
  assert.deepEqual(parseColor("#f80"), { r: 255, g: 136, b: 0, a: 1 });
  assert.equal(contrast(parseColor("#000"), parseColor("#fff")).toFixed(0), "21");
  const c = parseColor("#5b6b7f"), ok = rgbToOklch(c);
  assert.equal(toHex(oklchToRgb(ok.l, ok.c, ok.h)), "#5b6b7f");
  const hsl = rgbToHsl(c); assert.equal(toHex(hslToRgb(hsl.h, hsl.s, hsl.l)), "#5b6b7f");
  assert.equal(toHex(parseColor("rgb(10 20 30)")), "#0a141e");
});
test("cron", () => {
  assert.equal(explainCron("*/15 * * * *"), "Every 15 minutes.");
  assert.equal(explainCron("30 9 * * 1-5"), "At 09:30, on Monday through Friday.");
  assert.equal(explainCron("@daily"), "At 00:00.");
  const runs = nextRuns("0 12 1 * *", 3, new Date(2026, 0, 15, 8, 0));
  assert.deepEqual(runs.map((d) => [d.getMonth(), d.getDate(), d.getHours()]), [[1, 1, 12], [2, 1, 12], [3, 1, 12]]);
  assert.throws(() => explainCron("61 * * * *"));
});
test("text", () => {
  const d = diff("a\nb\nc", "a\nx\nc");
  assert.deepEqual(d.map((e) => e.op + e.text), ["=a", "-b", "+x", "=c"]);
  assert.deepEqual(parseCSV('a,b\n"x, y","q""z"\n'), [["a", "b"], ["x, y", 'q"z']]);
  assert.deepEqual(csvToJSON("n,v\nx,1\ny,true"), [{ n: "x", v: 1 }, { n: "y", v: true }]);
  assert.equal(jsonToCSV([{ a: 1, b: { c: 2 } }]), "a,b.c\n1,2");
  assert.match(markdown("# Hi\n\n**b** <script>"), /<h1>Hi<\/h1>\n<p><strong>b<\/strong> &lt;script&gt;<\/p>/);
  assert.equal(markdown("[x](javascript:alert(1))").includes("javascript:"), false);
  assert.equal(CASES.snake.fn("Hello World fooBar"), "hello_world_foo_bar");
  assert.equal(CASES.title.fn("the lord of the rings"), "The Lord of the Rings");
  assert.equal(b64decode(b64encode("héllo ✓")), "héllo ✓");
  const jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
  assert.equal(decodeJWT(jwt).payload.name, "John Doe");
  assert.equal(countText("Hello world. How are you?").words, 5);
});
test("secrets", () => {
  const p = password({ length: 20 });
  assert.equal(p.value.length, 20);
  assert.ok(/[a-z]/.test(p.value) && /[A-Z]/.test(p.value) && /\d/.test(p.value));
  assert.equal(passphrase({ words: 4, number: false, sep: " " }).value.split(" ").length, 4);
  assert.ok(WORDS.length > 500);
  assert.equal(strength("password1").score, 0);
  assert.ok(strength("correct-Horse-battery-staple-9").score >= 3);
  assert.match(uuid4(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(uuid7(), /^[0-9a-f]{8}-[0-9a-f]{4}-7/);
});
test("page ranges", () => {
  assert.deepEqual(parseRanges("1-3, 5, 7-", 8), [0, 1, 2, 4, 6, 7]);
  assert.throws(() => parseRanges("9", 8));
});
