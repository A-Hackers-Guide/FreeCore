import test from "node:test";
import assert from "node:assert/strict";
import * as D from "../lib/r6docs.js";

test("Markdown print page: page size, breaks, contents and safety", () => {
  const html = D.markdownPrintHTML("# Title\n\nHello\n\n\\pagebreak\n\n## Part two\n\n<script>alert(1)</script>\n\n## Part two", { size: "letter", margin: 20, toc: true, title: "" });
  assert.match(html, /@page \{ size: letter; margin: 20mm; \}/);
  assert.match(html, /default-src 'none'/);
  assert.equal((html.match(/class="pb"/g) || []).length, 2); // one for the contents page, one for \pagebreak
  assert.match(html, /<h2 id="part-two">/); assert.match(html, /<h2 id="part-two-2">/);
  assert.match(html, /<a href="#title">Title<\/a>/);
  assert.match(html, /<title>Title<\/title>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(D.markdownPrintHTML("x", { size: "nope", margin: 999, fontSize: "big" }), /size: A4; margin: 50mm;[\s\S]*font-size: 11pt/);
  assert.match(D.markdownPrintHTML(null), /<title>Document<\/title>/);
  assert.doesNotMatch(D.markdownPrintHTML("a", { pageNumbers: false }), /counter\(page\)/);
});

test("invoice totals in exact cents", () => {
  const t = D.invoiceTotals([{ desc: "Widget", qty: 3, price: "19.99" }, { desc: "Setup", qty: "1", price: 50 }, { desc: "", qty: "", price: "" }], { taxRate: 8.25 });
  assert.equal(t.lines.length, 2);
  assert.equal(t.subtotal, 10997); assert.equal(t.tax, 907); assert.equal(t.total, 11904);
  const d = D.invoiceTotals([{ desc: "A", qty: 2, price: 10 }], { discount: 10, discountType: "percent", taxRate: 20, shipping: "4.5" });
  assert.equal(d.discount, 200); assert.equal(d.tax, 360); assert.equal(d.total, 1800 + 360 + 450);
  const inc = D.invoiceTotals([{ desc: "A", qty: 1, price: 120 }], { taxRate: 20, taxIncluded: true });
  assert.equal(inc.tax, 2000); assert.equal(inc.total, 12000);
  const fixed = D.invoiceTotals([{ desc: "A", qty: 1, price: 5 }], { discount: 50, discountType: "fixed" });
  assert.equal(fixed.discount, 500); assert.equal(fixed.total, 0);
  const bad = D.invoiceTotals([{ desc: "A", qty: "two", price: 5 }, { desc: "B", qty: 1, price: 1e20 }], { taxRate: 500 });
  assert.equal(bad.lines.length, 0); assert.equal(bad.total, 0); assert.equal(bad.warnings.length, 3);
  assert.equal(D.invoiceTotals(null).total, 0);
  assert.equal(D.fmtMoney(123456, "USD", "en-US"), "$1,234.56");
  assert.equal(D.fmtMoney(NaN), "—");
  assert.match(D.fmtMoney(100, "NOTACURRENCY"), /1\.00/);
});
test("invoice HTML escapes everything it's given", () => {
  const inv = { kind: "invoice", number: "<7>", from: "Me & Co\nStreet", to: "You", notes: "Thanks", taxName: "VAT" };
  const t = D.invoiceTotals([{ desc: "<b>x</b>", qty: 1, price: 1 }], { taxRate: 10 });
  const html = D.invoiceHTML(inv, t, { cur: "EUR", locale: "en-GB" });
  assert.match(html, /Invoice no\.<\/th><td>&lt;7&gt;/);
  assert.match(html, /Me &amp; Co<br>Street/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(html, /VAT \(10%\)/);
  assert.match(html, /€1\.10/);
  assert.match(D.invoiceHTML({ kind: "receipt" }, D.invoiceTotals([])), /<h1>Receipt<\/h1>[\s\S]*No items[\s\S]*Paid/);
});

test("resume HTML: layouts, empty sections left out, escaping", () => {
  const data = { name: "Ana <Dev>", headline: "Engineer", contact: "ana@example.com\n555-0100", summary: "Builds things.", skills: "JS, CSS\nSQL",
    experience: [{ title: "Developer", org: "Acme", dates: "2020 – now", details: "- Shipped X\n• Led Y\n\n" }, { title: "", org: "", details: "" }], education: [], extra: [{ title: "Languages", body: "English\nSpanish" }, { title: "", body: "x" }] };
  const c = D.resumeHTML(data, "classic");
  assert.match(c, /<h1>Ana &lt;Dev&gt;<\/h1>/);
  assert.match(c, /ana@example.com · 555-0100/);
  assert.match(c, /<li>Shipped X<\/li><li>Led Y<\/li>/);
  assert.doesNotMatch(c, /<h2>Education<\/h2>/);
  assert.match(c, /JS · CSS · SQL/);
  assert.match(c, /<h2>Languages<\/h2><ul><li>English<\/li>/);
  assert.equal((c.match(/class="entry"/g) || []).length, 1);
  const m = D.resumeHTML(data, "modern");
  assert.match(m, /<aside><section><h2>Contact<\/h2>/);
  assert.match(m, /grid-template-columns: 30% 1fr/);
  assert.match(D.resumeHTML(data, "compact"), /margin: 10mm/);
  assert.match(D.resumeHTML(null), /Your Name/);
});

test("mail merge", () => {
  assert.deepEqual(D.templateFields("Hi {{ Name }}, {{city|there}} {{name}}"), ["Name", "city", "name"]);
  const r = D.mergeRows("Dear {{name}}, see you in {{City|town}}. {{missing}}", ["Name", "city"], [["Ann", "Oslo"], ["Bob", ""], ["", ""]]);
  assert.deepEqual(r.outputs, ["Dear Ann, see you in Oslo. ", "Dear Bob, see you in town. "]);
  assert.deepEqual(r.missingFields, ["missing"]);
  assert.equal(r.blanks, 2);
  const big = D.mergeRows("{{a}}", ["a"], Array.from({ length: 6000 }, (_, i) => [String(i)]));
  assert.equal(big.outputs.length, 5000); assert.ok(big.truncated);
  assert.deepEqual(D.mergeRows(null, [], []).outputs, []);
});
