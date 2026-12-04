// FreeTools round 6, documents (pure, unit-tested in tests/r6-docs.test.mjs):
// Markdown → printable page, invoices / receipts, resumes and mail merge.
// Every builder returns a complete HTML document string with a strict
// Content-Security-Policy, so printing never loads anything from the network.
import { markdown, escHTML } from "./text.js";
import { parseNum } from "./numparse.js";

export const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:">`;
const esc = (s) => escHTML(String(s ?? ""));
export const PAGE_SIZES = { a4: "A4", letter: "letter", legal: "legal", a5: "A5" };
const pageRule = (size = "a4", margin = 18) => `@page { size: ${PAGE_SIZES[size] || "A4"}; margin: ${Math.max(0, Math.min(50, Number(margin) || 0))}mm; }`;

/* ==================================================== Markdown → print */
const slug = (s) => String(s).toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z#0-9]+;/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "section";
// Lines that are exactly \pagebreak, <!-- pagebreak --> or "+++" start a new page.
export function markdownPrintHTML(src, { title = "", size = "a4", margin = 18, font = "serif", fontSize = 11, toc = false, pageNumbers = true } = {}) {
  const text = String(src ?? "").slice(0, 2_000_000);
  const chunks = text.split(/^[ \t]*(?:\\pagebreak|<!--\s*pagebreak\s*-->|\+\+\+)[ \t]*$/m);
  // A pathological chunk (e.g. thousands of nested > quotes) can exhaust the renderer's stack:
  // fall back to showing that chunk as plain preformatted text rather than failing the page.
  const render = (c) => { try { return markdown(c); } catch { return `<pre>${esc(c)}</pre>`; } };
  let body = chunks.map(render).join('\n<div class="pb"></div>\n');
  // An empty or unreadable margin means the default, not 0 mm.
  if (margin === "" || margin == null || !Number.isFinite(Number(margin))) margin = 18;
  const heads = [], used = new Map();
  body = body.replace(/<h([1-3])>(.*?)<\/h\1>/g, (all, lvl, inner) => {
    let id = slug(inner); const n = used.get(id) || 0; used.set(id, n + 1); if (n) id += "-" + (n + 1);
    heads.push({ lvl: +lvl, id, text: inner.replace(/<[^>]+>/g, "") });
    return `<h${lvl} id="${id}">${inner}</h${lvl}>`;
  });
  const tocHTML = toc && heads.length ? `<nav class="toc"><h2>Contents</h2><ol>${heads.map((h) => `<li class="l${h.lvl}"><a href="#${h.id}">${h.text}</a></li>`).join("")}</ol></nav><div class="pb"></div>` : "";
  const fam = font === "sans" ? "system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" : font === "mono" ? "ui-monospace, Consolas, Menlo, monospace" : "Georgia, 'Times New Roman', Times, serif";
  const fs = Math.max(7, Math.min(24, Number(fontSize) || 11));
  // Heading text is already HTML-escaped; decode it before esc() so "Q&A" isn't shown as "Q&amp;A".
  const unesc = (s) => String(s).replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]);
  const docTitle = title || (heads[0] ? unesc(heads[0].text) : "") || "Document";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">${CSP}<title>${esc(docTitle)}</title><style>
${pageRule(size, margin)}
${pageNumbers ? "@page { @bottom-center { content: counter(page) ' / ' counter(pages); font: 9pt system-ui, sans-serif; color: #666; } }" : ""}
html { background: #fff; color: #111; }
body { font-family: ${fam}; font-size: ${fs}pt; line-height: 1.5; margin: 0; padding: 0; overflow-wrap: anywhere; }
@media screen { body { max-width: 760px; margin: 24px auto; padding: 0 16px; } .pb { border-top: 1px dashed #bbb; margin: 24px 0; } }
@media print { .pb { break-after: page; height: 0; } }
h1, h2, h3, h4 { font-family: system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.2; break-after: avoid; }
h1 { font-size: 2em; margin: 0 0 .5em; } h2 { font-size: 1.45em; margin: 1.2em 0 .4em; } h3 { font-size: 1.15em; margin: 1em 0 .3em; }
p, li { orphans: 3; widows: 3; }
pre { background: #f4f4f4; padding: 10px; white-space: pre-wrap; border-radius: 4px; break-inside: avoid; font-size: .9em; }
code { font-family: ui-monospace, Consolas, Menlo, monospace; font-size: .92em; }
table { border-collapse: collapse; margin: .8em 0; break-inside: avoid; } th, td { border: 1px solid #999; padding: 4px 8px; } th { background: #eee; }
blockquote { border-left: 4px solid #bbb; margin: .8em 0; padding: .1em 0 .1em 12px; color: #444; }
img { max-width: 100%; } a { color: #1a4fb4; } hr { border: 0; border-top: 1px solid #bbb; }
li.task { list-style: none; } .toc ol { padding-left: 0; list-style: none; } .toc li.l2 { padding-left: 1.2em; } .toc li.l3 { padding-left: 2.4em; } .toc a { text-decoration: none; color: inherit; }
</style></head><body>
${tocHTML}${body}
</body></html>`;
}

/* ============================================================ invoice */
// Money is handled in whole minor units of the currency (cents; yen have none). Unit prices may have
// more decimals than the currency (0.125 a unit): each line amount is rounded once, half away from zero.
// Amounts are typed the way people type them: "1,234.50", "1.234,50", "12,5" (see lib/numparse.js).
export const minorDigits = (cur) => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits; } catch { return 2; } };
const amount = (v) => (typeof v === "number" ? (Number.isFinite(v) ? v : NaN) : parseNum(v));
// Half away from zero, after trimming binary noise (1.005 × 100 = 100.4999… is really 100.5).
const roundHalf = (x) => (Number.isFinite(x) ? Math.sign(x) * Math.round(Number(Math.abs(x).toPrecision(12))) : NaN);
const toUnits = (v, scale) => { const n = amount(v); return Number.isFinite(n) ? Number((n * scale).toPrecision(12)) : NaN; };
export function invoiceTotals(items, { taxRate = 0, discount = 0, discountType = "percent", shipping = 0, taxIncluded = false, taxShipping = false, cur = "USD" } = {}) {
  const warnings = [];
  const lines = [];
  const minor = minorDigits(cur), scale = 10 ** minor;
  for (const [i, it] of (items || []).entries()) {
    if (!it) continue;
    const desc = String(it.desc ?? "").trim();
    if (!desc && !String(it.qty ?? "").trim() && !String(it.price ?? "").trim()) continue;
    const qty = String(it.qty ?? "").trim() === "" ? 1 : amount(it.qty);
    const price = toUnits(it.price, scale); // may be fractional
    if (!Number.isFinite(qty) || !Number.isFinite(price)) { warnings.push(`Line ${i + 1}: quantity and price must be numbers; it's left out.`); continue; }
    if (Math.abs(qty) > 1e9 || Math.abs(price) > 1e13 || Math.abs(qty * price) > 1e15) { warnings.push(`Line ${i + 1}: that amount is too large; it's left out.`); continue; }
    lines.push({ desc, qty, price, amount: roundHalf(qty * price) });
  }
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  const rate = amount(taxRate); const r = Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : 0;
  if (Number.isFinite(rate) ? rate !== r : String(taxRate ?? "").trim() !== "") warnings.push("Tax rate should be between 0 and 100%.");
  let disc = 0;
  const d = amount(discount);
  if (Number.isFinite(d) && d > 0) disc = discountType === "percent" ? roundHalf((subtotal * Math.min(100, d)) / 100) : Math.min(Math.max(0, subtotal), roundHalf(toUnits(d, scale)));
  const ship = Math.max(0, roundHalf(toUnits(shipping, scale)) || 0);
  const base = subtotal - disc + (taxShipping ? ship : 0); // what tax is charged on
  let tax, total;
  if (taxIncluded) { tax = roundHalf(base - base / (1 + r / 100)); total = subtotal - disc + ship; }
  else { tax = roundHalf((base * r) / 100); total = subtotal - disc + tax + ship; }
  return { lines, subtotal, discount: disc, tax, shipping: ship, total, rate: r, warnings, minor };
}
// Minor units → money text. `exact` shows up to 4 extra decimals (unit prices like 0.125).
export function fmtMoney(units, cur = "USD", locale, { exact = false } = {}) {
  if (!Number.isFinite(units)) return "—";
  const minor = minorDigits(cur), v = units / 10 ** minor;
  try { return new Intl.NumberFormat(locale, { style: "currency", currency: cur, minimumFractionDigits: minor, maximumFractionDigits: exact ? minor + 4 : minor }).format(v); }
  catch { return v.toFixed(minor) + " " + cur; }
}
const nl2br = (s) => esc(s).replace(/\n/g, "<br>");
export function invoiceHTML(inv, totals, { cur = "USD", locale, size = "a4" } = {}) {
  const m = (c) => esc(fmtMoney(c, cur, locale));
  const kind = inv.kind === "receipt" ? "Receipt" : inv.kind === "quote" ? "Quote" : "Invoice";
  const row = (k, v, cls = "") => `<tr class="${cls}"><th>${esc(k)}</th><td>${v}</td></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">${CSP}<title>${esc(kind + (inv.number ? " " + inv.number : ""))}</title><style>
${pageRule(size, 16)}
html { background: #fff; color: #111; } body { font: 10.5pt/1.45 system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; overflow-wrap: anywhere; }
@media screen { body { max-width: 780px; margin: 24px auto; padding: 0 16px; } }
.top { display: flex; justify-content: space-between; gap: 24px; flex-wrap: wrap; }
h1 { font-size: 26pt; margin: 0 0 4px; letter-spacing: .02em; color: ${/^#[0-9a-f]{6}$/i.test(inv.color || "") ? inv.color : "#2b4c7e"}; }
.meta td, .meta th { padding: 1px 0 1px 12px; text-align: right; } .meta th { color: #555; font-weight: 500; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin: 22px 0; } .parties h2 { font-size: 9pt; text-transform: uppercase; letter-spacing: .08em; color: #666; margin: 0 0 4px; }
table.items { width: 100%; border-collapse: collapse; } .items th { text-align: left; border-bottom: 2px solid #333; padding: 6px 4px; font-size: 9pt; text-transform: uppercase; letter-spacing: .05em; }
.items td { border-bottom: 1px solid #ddd; padding: 6px 4px; vertical-align: top; } .items .n { text-align: right; white-space: nowrap; }
.sum { margin: 12px 0 0 auto; border-collapse: collapse; min-width: 260px; } .sum th { text-align: left; font-weight: 500; color: #444; padding: 3px 12px 3px 0; } .sum td { text-align: right; padding: 3px 0; white-space: nowrap; }
.sum .total th, .sum .total td { border-top: 2px solid #333; font-weight: 700; font-size: 12pt; padding-top: 6px; }
.notes { margin-top: 28px; color: #333; white-space: normal; } .notes h2 { font-size: 9pt; text-transform: uppercase; letter-spacing: .08em; color: #666; margin: 0 0 4px; }
tr { break-inside: avoid; }
</style></head><body>
<div class="top"><div><h1>${kind}</h1><div>${nl2br(inv.from)}</div></div>
<table class="meta">${inv.number ? row(kind + " no.", esc(inv.number)) : ""}${inv.date ? row("Date", esc(inv.date)) : ""}${inv.due && kind === "Invoice" ? row("Due", esc(inv.due)) : ""}</table></div>
<div class="parties"><div><h2>${kind === "Receipt" ? "Received from" : "Bill to"}</h2><div>${nl2br(inv.to) || "&nbsp;"}</div></div>${inv.shipTo ? `<div><h2>Ship to</h2><div>${nl2br(inv.shipTo)}</div></div>` : ""}</div>
<table class="items"><thead><tr><th>Description</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr></thead><tbody>
${totals.lines.map((l) => `<tr><td>${nl2br(l.desc)}</td><td class="n">${esc(l.qty.toLocaleString(locale || "en", { maximumFractionDigits: 6 }))}</td><td class="n">${esc(fmtMoney(l.price, cur, locale, { exact: true }))}</td><td class="n">${m(l.amount)}</td></tr>`).join("\n") || `<tr><td colspan="4">No items</td></tr>`}
</tbody></table>
<table class="sum">${row("Subtotal", m(totals.subtotal))}${totals.discount ? row("Discount", "−" + m(totals.discount)) : ""}${totals.rate ? row(`${esc(inv.taxName || "Tax")} (${totals.rate}%${inv.taxIncluded ? ", included" : ""})`, m(totals.tax)) : ""}${totals.shipping ? row("Shipping", m(totals.shipping)) : ""}${row(kind === "Receipt" ? "Paid" : "Total", m(totals.total), "total")}</table>
${inv.notes ? `<div class="notes"><h2>Notes</h2>${nl2br(inv.notes)}</div>` : ""}
</body></html>`;
}

/* ============================================================= resume */
export const RESUME_LAYOUTS = { classic: "Classic", modern: "Modern (sidebar)", compact: "Compact" };
const bullets = (t) => String(t ?? "").split(/\r?\n/).map((x) => x.replace(/^\s*[-*•]\s*/, "").trim()).filter(Boolean);
export function resumeHTML(d, layout = "classic", { size = "a4" } = {}) {
  d = d && typeof d === "object" ? d : {};
  // Restored or older saved data may hold non-lists or empty slots: keep only objects.
  const list = (x) => (Array.isArray(x) ? x.filter((e) => e && typeof e === "object") : []);
  const accent = /^#[0-9a-f]{6}$/i.test(d.color || "") ? d.color : "#2b4c7e";
  const contact = bullets(d.contact);
  const skills = String(d.skills ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  const entry = (e) => {
    const head = [e.title, e.org].map((x) => String(x ?? "").trim()).filter(Boolean);
    if (!head.length && !bullets(e.details).length) return "";
    const b = bullets(e.details);
    return `<div class="entry"><div class="eh"><div><strong>${esc(head[0] || "")}</strong>${head[1] ? ` <span class="org">· ${esc(head[1])}</span>` : ""}${e.place ? ` <span class="place">· ${esc(e.place)}</span>` : ""}</div>${e.dates ? `<div class="dates">${esc(e.dates)}</div>` : ""}</div>${b.length ? `<ul>${b.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>`;
  };
  const section = (title, html) => (html && html.trim() ? `<section><h2>${esc(title)}</h2>${html}</section>` : "");
  const exp = list(d.experience).map(entry).join("");
  const edu = list(d.education).map(entry).join("");
  const extra = list(d.extra).filter((x) => String(x.title ?? "").trim() && String(x.body ?? "").trim())
    .map((x) => section(x.title, bullets(x.body).length > 1 ? `<ul>${bullets(x.body).map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : `<p>${esc(x.body)}</p>`)).join("");
  const skillsHTML = skills.length ? (layout === "modern" ? `<ul class="skills">${skills.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : `<p class="skills">${skills.map(esc).join(" · ")}</p>`) : "";
  const head = `<header><h1>${esc(d.name || "Your Name")}</h1>${d.headline ? `<div class="headline">${esc(d.headline)}</div>` : ""}${layout !== "modern" && contact.length ? `<div class="contact">${contact.map(esc).join(" · ")}</div>` : ""}</header>`;
  const main = section("Profile", d.summary ? `<p>${esc(d.summary)}</p>` : "") + section("Experience", exp) + section("Education", edu) + (layout === "modern" ? "" : section("Skills", skillsHTML)) + extra;
  const side = layout === "modern" ? `<aside>${contact.length ? `<section><h2>Contact</h2><ul class="plain">${contact.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></section>` : ""}${section("Skills", skillsHTML)}</aside>` : "";
  const compact = layout === "compact";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">${CSP}<title>${esc(d.name || "Resume")}</title><style>
${pageRule(size, compact ? 10 : 14)}
html { background: #fff; color: #1a1a1a; } body { margin: 0; font: ${compact ? "9.5pt/1.35" : "10.5pt/1.45"} ${layout === "classic" ? "Georgia, 'Times New Roman', serif" : "system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"}; overflow-wrap: anywhere; }
@media screen { body { max-width: 800px; margin: 24px auto; padding: 0 16px; } }
h1 { margin: 0; font-size: ${compact ? "18pt" : "24pt"}; color: ${accent}; font-family: system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
.headline { font-size: 1.1em; color: #444; margin-top: 2px; } .contact { margin-top: 6px; color: #333; font-size: .95em; }
header { ${layout === "classic" ? "text-align: center; border-bottom: 2px solid " + accent + "; padding-bottom: 8px;" : "padding-bottom: 6px;"} margin-bottom: ${compact ? "6px" : "12px"}; }
h2 { font: 600 ${compact ? "9pt" : "10pt"} system-ui, 'Segoe UI', Roboto, sans-serif; text-transform: uppercase; letter-spacing: .1em; color: ${accent}; border-bottom: 1px solid #ccc; padding-bottom: 2px; margin: ${compact ? "8px 0 4px" : "14px 0 6px"}; break-after: avoid; }
.entry { margin-bottom: ${compact ? "4px" : "8px"}; break-inside: avoid; } .eh { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; } .dates { color: #555; white-space: nowrap; } .org, .place { color: #444; }
ul { margin: 2px 0 0; padding-left: 1.2em; } li { margin: 1px 0; } p { margin: 2px 0; }
ul.plain { list-style: none; padding: 0; } .skills { margin: 0; }
.wrap { display: grid; grid-template-columns: ${layout === "modern" ? "30% 1fr" : "1fr"}; gap: 22px; }
aside { ${layout === "modern" ? `background: ${accent}12; padding: 10px 12px; border-radius: 6px;` : ""} } aside ul.skills { list-style: none; padding: 0; } aside ul.skills li { margin: 2px 0; }
</style></head><body>${layout === "modern" ? `${head}<div class="wrap">${side}<main>${main}</main></div>` : `${head}<main>${main}</main>`}</body></html>`;
}

/* ========================================================= mail merge */
// {{field}} and {{field|fallback}} placeholders, matched to CSV headers case-insensitively
// (spaces inside a name are collapsed, and a byte order mark on the first header is ignored).
const PH = /\{\{\s*([^{}|]+?)\s*(?:\|([^{}]*))?\}\}/g;
const fieldKey = (s) => String(s ?? "").replace(/^﻿/, "").trim().replace(/\s+/g, " ").toLowerCase();
export function templateFields(tpl) {
  const out = [];
  for (const m of String(tpl ?? "").matchAll(PH)) { const f = m[1].trim().replace(/\s+/g, " "); if (f && !out.includes(f)) out.push(f); }
  return out;
}
export function mergeRows(tpl, headers, rows, { max = 5000 } = {}) {
  tpl = String(tpl ?? "");
  headers = Array.isArray(headers) ? headers : [];
  rows = Array.isArray(rows) ? rows : [];
  // Duplicate column names: every column with that name is kept, and the first non-empty one fills the field.
  const idx = new Map(), duplicateHeaders = [];
  headers.forEach((h, i) => { const k = fieldKey(h); if (!k) return; if (idx.has(k)) { idx.get(k).push(i); if (!duplicateHeaders.includes(String(h).trim())) duplicateHeaders.push(String(h).trim()); } else idx.set(k, [i]); });
  const fields = templateFields(tpl);
  const missingFields = fields.filter((f) => !idx.has(fieldKey(f)));
  const outputs = [];
  let blanks = 0;
  for (const r0 of rows.slice(0, max)) {
    const r = Array.isArray(r0) ? r0 : [];
    if (!r.some((c) => String(c ?? "").trim())) continue;
    const text = tpl.replace(PH, (all, name, fb) => {
      const cols = idx.get(fieldKey(name));
      let v = "";
      if (cols) for (const i of cols) { v = String(r[i] ?? "").trim(); if (v) break; }
      if (!v && fb === undefined) blanks++;
      return v || (fb ?? "");
    });
    outputs.push(text);
  }
  return { outputs, fields, missingFields, blanks, truncated: rows.length > max, duplicateHeaders };
}
