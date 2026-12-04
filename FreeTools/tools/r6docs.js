// FreeTools round 6, documents: Markdown → printable PDF, invoice & receipt maker,
// resume builder and mail merge. Logic lives in lib/r6docs.js (tests/r6-docs.test.mjs).
// Documents print through a sandboxed frame; nothing is uploaded.
import { h, debounce, downloadBlob, toast, confirmDialog, pickFiles } from "../../core/core.js";
import * as D from "../lib/r6docs.js";
import { parseCSV } from "../lib/text.js";
import { makeZip } from "../lib/zip.js";
import { btn, field, input, textarea, seg, toggle, kv, kvList, copyBtn, card, emptyNote, errorBox, select, num, parseNum, docFrame, printHTML } from "../ui.js";

const keep = (ctx, map) => { for (const [k, el] of Object.entries(map)) { el.value = ctx.pref(k, el.value); el.addEventListener("input", () => ctx.setPref(k, el.value)); } };
const SIZES = [["a4", "A4"], ["letter", "US Letter"], ["legal", "US Legal"], ["a5", "A5"]];
const defSize = () => (/^en-(US|CA)|es-MX/.test(navigator.language || "") ? "letter" : "a4");
const safeName = (s, d) => (String(s || "").trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "-").slice(0, 60) || d);
const htmlBlob = (html) => new Blob([html], { type: "text/html" });
// Today's date on this device (toISOString would give the UTC date, a day off in the evening or early morning).
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/* ====================================================== Markdown → PDF */
const MD_SAMPLE = `# Trip notes

A short report, ready to **print** or save as a PDF.

## Plan

1. Pack the night before
2. Leave by 8:00
3. Lunch stop halfway

| Day | Place | Hours |
|-----|-------|------:|
| 1 | Lakeside | 3 |
| 2 | Hills | 5 |

\\pagebreak

## Packing list

- [x] Tickets
- [ ] Charger
- [ ] Snacks

> Tip: a line with just \\pagebreak starts a new page.
`;
export async function mdprint(ctx) {
  const src = textarea({ rows: 14, value: ctx.input?.text ?? (await ctx.saved.get("mdprint", MD_SAMPLE)), "aria-label": "Markdown", class: "input ta mono" });
  const size = select(SIZES, ctx.pref("size", defSize()), (v) => { ctx.setPref("size", v); render(); }, { "aria-label": "Paper size" });
  const font = select([["serif", "Serif"], ["sans", "Sans-serif"], ["mono", "Monospace"]], ctx.pref("font", "serif"), (v) => { ctx.setPref("font", v); render(); }, { "aria-label": "Font" });
  const fs = num({ value: "11", "aria-label": "Font size in points", inputmode: "numeric" });
  const margin = num({ value: "18", "aria-label": "Margin in millimetres", inputmode: "numeric" });
  keep(ctx, { fs, m: margin });
  let toc = ctx.pref("toc", false), pages = ctx.pref("pages", true);
  const frame = docFrame("Print preview"), note = h("p.small.muted");
  const opts = () => ({ size: size.value, font: font.value, fontSize: parseNum(fs.value), margin: parseNum(margin.value), toc, pageNumbers: pages });
  const html = () => D.markdownPrintHTML(src.value, opts());
  const render = () => { frame.set(html()); note.textContent = /!\[[^\]]*\]\(https?:/i.test(src.value) ? "Pictures from web addresses aren't loaded (nothing leaves your device). Use pictures as data: links, or add them after printing." : ""; };
  const save = debounce(() => ctx.saved.set("mdprint", src.value), 600);
  src.addEventListener("input", debounce(() => { render(); save(); }, 300));
  for (const el of [fs, margin]) el.addEventListener("input", debounce(render, 300));
  render();
  return h("div.stack", field("Markdown", src, "Headings, lists, tables, quotes, code; a line with \\pagebreak starts a new page"),
    h("div.grid2", field("Paper", size), field("Font", font), field("Font size (pt)", fs), field("Margins (mm)", margin),
      toggle("Table of contents", toc, (v) => { toc = v; ctx.setPref("toc", v); render(); }), toggle("Page numbers", pages, (v) => { pages = v; ctx.setPref("pages", v); render(); }, "Where the browser supports them")),
    h("div.row.wrap", btn("file", "Print / save as PDF", () => printHTML(html()), "primary"), btn("download", "Download HTML", () => downloadBlob(htmlBlob(html()), "document.html"), "ghost"), copyBtn(() => html(), "Copy HTML")),
    h("p.small.muted", "In the print window choose “Save as PDF” as the printer to get a PDF file."), note, frame);
}

/* ============================================================ invoice */
const NEW_INV = () => ({ kind: "invoice", number: "0001", date: today(), due: "", from: "Your name or business\nAddress\nemail@example.com", to: "Customer name\nAddress", shipTo: "", notes: "Thank you for your business.\nPayment within 14 days.",
  taxName: "Tax", taxRate: "0", taxIncluded: false, taxShipping: false, discount: "", discountType: "percent", shipping: "", cur: "USD", color: "#2b4c7e", items: [{ desc: "Item or service", qty: "1", price: "100" }] });
export async function invoice(ctx) {
  let inv = { ...NEW_INV(), ...((await ctx.saved.get("invoice", null)) || {}) };
  const saved = (await ctx.saved.get("invoices", [])) || [];
  const frame = docFrame("Invoice preview"), out = kvList([]), warn = h("ul.small.r6-warn"), itemsBox = h("div.r6-items"), libBox = h("div.stack");
  const save = debounce(() => ctx.saved.set("invoice", inv), 500);
  const totals = () => D.invoiceTotals(inv.items, { taxRate: String(inv.taxRate ?? "").trim() ? inv.taxRate : 0, discount: inv.discount, discountType: inv.discountType, shipping: inv.shipping, taxIncluded: inv.taxIncluded, taxShipping: inv.taxShipping, cur: inv.cur });
  const html = () => D.invoiceHTML(inv, totals(), { cur: inv.cur, size: ctx.pref("size", defSize()) });
  const update = () => {
    const t = totals();
    out.replaceChildren(kv("Subtotal", D.fmtMoney(t.subtotal, inv.cur)), t.discount ? kv("Discount", "−" + D.fmtMoney(t.discount, inv.cur)) : null, t.rate ? kv(`${inv.taxName || "Tax"} ${t.rate}%`, D.fmtMoney(t.tax, inv.cur)) : null, t.shipping ? kv("Shipping", D.fmtMoney(t.shipping, inv.cur)) : null, kv("Total", D.fmtMoney(t.total, inv.cur), { big: true }));
    warn.replaceChildren(...t.warnings.map((w) => h("li.warn-text", w)));
    frame.set(html()); save();
  };
  const bind = (el, k, ev = "input") => { el.value = inv[k] ?? ""; el.addEventListener(ev, debounce(() => { inv[k] = el.value; update(); }, 200)); return el; };
  const items = () => {
    itemsBox.replaceChildren(...inv.items.map((it, i) => {
      const d = textarea({ rows: 1, "aria-label": `Item ${i + 1} description`, class: "input ta r6-idesc", value: it.desc });
      const q = num({ value: it.qty, "aria-label": `Item ${i + 1} quantity` }), p = num({ value: it.price, "aria-label": `Item ${i + 1} price` });
      for (const [el, k] of [[d, "desc"], [q, "qty"], [p, "price"]]) el.addEventListener("input", debounce(() => { it[k] = el.value; update(); }, 200));
      return h("div.r6-item", d, h("div.r6-iqp", field("Qty", q), field("Price", p), btn("delete", "", () => { inv.items.splice(i, 1); if (!inv.items.length) inv.items.push({ desc: "", qty: "1", price: "" }); items(); update(); }, "ghost sm", { "aria-label": `Remove item ${i + 1}` })));
    }));
  };
  const curSel = select(["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF", "JPY", "INR", "MXN", "BRL", "ZAR", "SEK", "NOK", "DKK", "PLN", "SGD", "HKD"].map((c) => [c, c]), inv.cur, (v) => { inv.cur = v; update(); }, { "aria-label": "Currency" });
  const kindSeg = seg([["invoice", "Invoice"], ["receipt", "Receipt"], ["quote", "Quote"]], inv.kind, (v) => { inv.kind = v; update(); }, "Document type");
  const discType = select([["percent", "%"], ["fixed", "amount"]], inv.discountType, (v) => { inv.discountType = v; update(); }, { "aria-label": "Discount type" });
  const size = select(SIZES, ctx.pref("size", defSize()), (v) => { ctx.setPref("size", v); update(); }, { "aria-label": "Paper size" });
  const color = h("input.r6-color", { type: "color", value: inv.color, "aria-label": "Heading colour", oninput: debounce(() => { inv.color = color.value; update(); }, 150) });
  const lib = () => {
    libBox.replaceChildren(saved.length ? h("div.list", saved.slice(0, 50).map((s, i) => h("div.item", h("div.meta", h("div.title", `${s.kind === "receipt" ? "Receipt" : s.kind === "quote" ? "Quote" : "Invoice"} ${s.number || ""}`), h("div.sub", `${s.date || ""} · ${String(s.to || "").split("\n")[0]}`)),
      btn("file", "Open", () => { inv = JSON.parse(JSON.stringify(s)); rebuild(); toast("Opened."); }, "ghost sm"), btn("delete", "", async () => { if (await confirmDialog("Delete this saved document?", "It's removed from this device.", "Delete", true)) { saved.splice(i, 1); await ctx.saved.set("invoices", saved); lib(); } }, "ghost sm", { "aria-label": "Delete saved document" }))))
      : emptyNote("Saved invoices appear here (on this device only)."));
  };
  const form = h("div.stack");
  const rebuild = () => {
    kindSeg.value = inv.kind; curSel.value = inv.cur; discType.value = inv.discountType; color.value = inv.color;
    form.replaceChildren(
      h("div.grid2", field("Number", bind(input({ "aria-label": "Number" }), "number")), field("Date", bind(input({ type: "date", "aria-label": "Date" }), "date")), field("Due date", bind(input({ type: "date", "aria-label": "Due date" }), "due"), "Invoices only"), field("Currency", curSel)),
      h("div.grid2", field("From", bind(textarea({ rows: 3, "aria-label": "From" }), "from")), field(inv.kind === "receipt" ? "Received from" : "Bill to", bind(textarea({ rows: 3, "aria-label": "Bill to" }), "to")), field("Ship to (optional)", bind(textarea({ rows: 3, "aria-label": "Ship to" }), "shipTo"))),
      card(h("h3", "Items"), itemsBox, h("div.row.wrap", btn("add", "Add item", () => { inv.items.push({ desc: "", qty: "1", price: "" }); items(); update(); itemsBox.lastElementChild?.querySelector("textarea")?.focus(); }, "ghost sm"))),
      h("div.grid2", field("Tax name", bind(input({ "aria-label": "Tax name", placeholder: "Tax, VAT, GST…" }), "taxName")), field("Tax rate (%)", bind(num({ "aria-label": "Tax rate" }), "taxRate")),
        toggle("Prices include tax", inv.taxIncluded, (v) => { inv.taxIncluded = v; update(); }), toggle("Charge tax on shipping", !!inv.taxShipping, (v) => { inv.taxShipping = v; update(); }), field("Discount", h("div.row.q5-unit", bind(num({ "aria-label": "Discount" }), "discount"), discType)), field("Shipping", bind(num({ "aria-label": "Shipping" }), "shipping"))),
      field("Notes", bind(textarea({ rows: 3, "aria-label": "Notes" }), "notes")),
      h("div.grid2", field("Paper", size), h("label.field", h("span", "Heading colour"), color)));
    items(); update();
  };
  rebuild(); lib();
  const name = () => safeName(`${inv.kind}-${inv.number}`, "invoice");
  return h("div.stack", kindSeg, form, out, warn,
    h("div.row.wrap", btn("file", "Print / save as PDF", () => printHTML(html()), "primary"), btn("download", "Download HTML", () => downloadBlob(htmlBlob(html()), name() + ".html"), "ghost"),
      btn("check", "Save to list", async () => { const copy = JSON.parse(JSON.stringify(inv)); const k = saved.findIndex((s) => s.kind === copy.kind && s.number === copy.number); if (k >= 0) saved[k] = copy; else saved.unshift(copy); await ctx.saved.set("invoices", saved.slice(0, 200)); lib(); toast("Saved on this device."); }, "ghost"),
      btn("add", "New", async () => { if (await confirmDialog("Start a new document?", "Your details stay; the items are cleared.", "New")) { const n = String(inv.number || "0").replace(/\d+$/, (d) => String(Number(d) + 1).padStart(d.length, "0")); inv = { ...inv, number: n, date: today(), items: [{ desc: "", qty: "1", price: "" }], shipTo: "" }; rebuild(); } }, "ghost")),
    frame, card(h("h3", "Saved documents"), libBox));
}

/* ============================================================= resume */
const NEW_CV = () => ({ name: "Alex Example", headline: "Product designer", contact: "alex@example.com\n+1 555 0100\nCity, Country", summary: "Designer with 6 years' experience making clear, friendly apps.", skills: "User research, Prototyping, Accessibility, HTML & CSS",
  experience: [{ title: "Senior designer", org: "Example Studio", place: "Remote", dates: "2021 – now", details: "Led the redesign of the main app\nSet up a shared design system" }],
  education: [{ title: "BA Design", org: "Example University", dates: "2014 – 2017", details: "" }], extra: [{ title: "Languages", body: "English (native)\nSpanish (good)" }], color: "#2b4c7e" });
export async function resume(ctx) {
  // Saved data from an older version may hold null or non-list sections: make them lists of objects.
  const fix = (d) => { for (const k of ["experience", "education", "extra"]) d[k] = Array.isArray(d[k]) ? d[k].filter((e) => e && typeof e === "object") : []; return d; };
  let cv = fix({ ...NEW_CV(), ...((await ctx.saved.get("resume", null)) || {}) });
  let layout = ctx.pref("layout", "classic");
  const frame = docFrame("Resume preview"), form = h("div.stack");
  const save = debounce(() => ctx.saved.set("resume", cv), 500);
  const html = () => D.resumeHTML(cv, layout, { size: ctx.pref("size", defSize()) });
  const update = debounce(() => { frame.set(html()); save(); }, 250);
  const bindIn = (el, obj, k) => { el.value = obj[k] ?? ""; el.addEventListener("input", () => { obj[k] = el.value; update(); }); return el; };
  const entries = (key, label, fields) => {
    const box = h("div.stack");
    const draw = () => {
      box.replaceChildren(...cv[key].map((e, i) => h("div.r6-entry", h("div.grid2", ...fields.map(([k, l, ta]) => field(l, bindIn(ta ? textarea({ rows: 3, "aria-label": `${label} ${i + 1}: ${l}` }) : input({ "aria-label": `${label} ${i + 1}: ${l}` }), e, k), ta ? "One point per line" : null))),
        h("div.row.wrap", i ? btn("chevron", "Move up", () => { [cv[key][i - 1], cv[key][i]] = [cv[key][i], cv[key][i - 1]]; draw(); update(); }, "ghost sm") : null, btn("delete", "Remove", () => { cv[key].splice(i, 1); draw(); update(); }, "ghost sm")))),
        btn("add", `Add ${label.toLowerCase()}`, () => { cv[key].push(Object.fromEntries(fields.map(([k]) => [k, ""]))); draw(); update(); }, "ghost sm"));
    };
    draw();
    return card(h("h3", label), box);
  };
  const color = h("input.r6-color", { type: "color", value: cv.color, "aria-label": "Accent colour", oninput: () => { cv.color = color.value; update(); } });
  const size = select(SIZES, ctx.pref("size", defSize()), (v) => { ctx.setPref("size", v); update(); }, { "aria-label": "Paper size" });
  const build = () => {
    color.value = cv.color || "#2b4c7e";
    form.replaceChildren(
      h("div.grid2", field("Name", bindIn(input({ "aria-label": "Name" }), cv, "name")), field("Headline", bindIn(input({ "aria-label": "Headline" }), cv, "headline"))),
      h("div.grid2", field("Contact", bindIn(textarea({ rows: 3, "aria-label": "Contact" }), cv, "contact"), "One per line: email, phone, city, website"), field("Profile", bindIn(textarea({ rows: 3, "aria-label": "Profile" }), cv, "summary"))),
      entries("experience", "Job", [["title", "Role"], ["org", "Organisation"], ["place", "Place"], ["dates", "Dates"], ["details", "Achievements", true]]),
      entries("education", "Education", [["title", "Qualification"], ["org", "School"], ["dates", "Dates"], ["details", "Details", true]]),
      field("Skills", bindIn(textarea({ rows: 2, "aria-label": "Skills" }), cv, "skills"), "Separate with commas"),
      entries("extra", "Extra section", [["title", "Heading"], ["body", "Content", true]]),
      h("div.grid2", field("Paper", size), h("label.field", h("span", "Accent colour"), color)));
    frame.set(html());
  };
  build();
  return h("div.stack", seg(Object.entries(D.RESUME_LAYOUTS), layout, (v) => { layout = v; ctx.setPref("layout", v); frame.set(html()); }, "Layout"), form,
    h("div.row.wrap", btn("file", "Print / save as PDF", () => printHTML(html()), "primary"), btn("download", "Download HTML", () => downloadBlob(htmlBlob(html()), safeName(cv.name, "resume") + "-resume.html"), "ghost"),
      btn("download", "Back up (.json)", () => downloadBlob(new Blob([JSON.stringify(cv, null, 2)], { type: "application/json" }), "resume.json"), "ghost sm"),
      btn("upload", "Restore .json", async () => { const [f] = await pickFiles({ accept: ".json,application/json" }); if (!f) return; try { const d = JSON.parse(await f.text()); if (!d || typeof d !== "object") throw 0; cv = fix({ ...NEW_CV(), experience: [], education: [], extra: [], ...d }); build(); save(); toast("Restored."); } catch { toast("That isn't a resume backup."); } }, "ghost sm"),
      btn("delete", "Start over", async () => { if (await confirmDialog("Start over?", "Your resume on this device is replaced by the example.", "Start over", true)) { cv = NEW_CV(); build(); save(); } }, "ghost sm")),
    h("p.small.muted", "Saved on this device as you type. Choose “Save as PDF” in the print window for a PDF."), frame);
}

/* ========================================================= mail merge */
export function mailmerge(ctx) {
  const tpl = textarea({ rows: 6, value: "Hi {{first name}},\n\nYour order {{order}} ships on {{date|Monday}}.\n\nThanks,\nThe team", "aria-label": "Template with {{field}} placeholders" });
  const csv = textarea({ rows: 6, value: "first name,order,date\nAnn,#1001,Friday\nBen,#1002,\nCara,#1003,Tuesday", "aria-label": "Data as CSV with a header row", class: "input ta mono" });
  const sep = input({ value: "\\n\\n---\\n\\n", "aria-label": "Separator between results", class: "input mono" });
  keep(ctx, { t: tpl, c: csv, s: sep });
  const info = h("div.small"), list = h("div.r6-merge"), err = errorBox();
  let res = null;
  const sepText = () => sep.value.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
  const run = () => {
    const rows = parseCSV(csv.value);
    if (!rows.length) { res = null; list.replaceChildren(emptyNote("Paste CSV data with a header row.")); info.replaceChildren(); return; }
    const [head, ...body] = rows;
    res = D.mergeRows(tpl.value, head, body);
    err.show([res.missingFields.length ? `No column for: ${res.missingFields.join(", ")}. Columns are: ${head.join(", ")}` : "",
      res.duplicateHeaders?.length ? `Column names used more than once: ${res.duplicateHeaders.join(", ")}. The first non-empty one is used.` : ""].filter(Boolean).join("\n"));
    info.replaceChildren(h("strong", `${res.outputs.length.toLocaleString()} result${res.outputs.length === 1 ? "" : "s"}`), res.blanks ? ` · ${res.blanks} empty value${res.blanks === 1 ? "" : "s"} (add a fallback like {{name|friend}})` : "", res.truncated ? " · only the first 5,000 rows" : "");
    list.replaceChildren(...res.outputs.slice(0, 50).map((o, i) => h("div.r6-merge-item", h("pre.code", o), copyBtn(o, `Copy ${i + 1}`))), res.outputs.length > 50 ? emptyNote(`…and ${res.outputs.length - 50} more: use Copy all or Download.`) : "");
  };
  const d = debounce(run, 250);
  for (const el of [tpl, csv]) el.addEventListener("input", d);
  run();
  return h("div.stack", field("Template", tpl, "Put column names in {{double braces}}; {{name|fallback}} fills empty cells"), field("Data (CSV)", csv, "First row = column names"), err, info,
    h("div.row.wrap", copyBtn(() => (res ? res.outputs.join(sepText()) : ""), "Copy all"), field("Separator", sep),
      btn("download", "Download .txt", () => { if (res?.outputs.length) downloadBlob(new Blob([res.outputs.join(sepText())], { type: "text/plain" }), "merged.txt"); }, "ghost sm"),
      btn("download", "Download ZIP (one file each)", async () => { if (!res?.outputs.length) return; const enc = new TextEncoder(); const blob = await makeZip(res.outputs.map((o, i) => ({ name: `merged-${String(i + 1).padStart(String(res.outputs.length).length, "0")}.txt`, data: enc.encode(o) }))); downloadBlob(blob instanceof Blob ? blob : new Blob([blob], { type: "application/zip" }), "merged.zip"); }, "ghost sm")),
    list);
}
