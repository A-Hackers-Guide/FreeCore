// FreeTools round 3: file & PDF tools. PDF info/metadata, text to PDF, N-up
// and booklets, PDF to text, margin cropping, hex viewer, file type detector,
// Base64 files, duplicate finder, folder sizes, text encodings and a file
// splitter. Files are read on this device and never uploaded.
import { h, toast, downloadBlob, fmt, haptic, debounce, pickFiles } from "../../core/core.js";
import { PDFDoc, Dict, parseRanges } from "../lib/pdf.js";
import * as P3 from "../lib/pdf3.js";
import * as F from "../lib/files3.js";
import { btn as rawBtn, field, input, num, textarea, select, seg, toggle, kv, kvList, fmtN, copyText, copyBtn, errorBox, card, emptyNote, readBytes, dropZone as rawDrop, downloadAll, baseName, table, parseNum } from "../ui.js";
// Buttons and drop zones report failures (a damaged file, a picture too big for this
// browser) in plain words instead of failing silently.
const oops = (e) => { console.warn(e); toast(F.friendlyError(e)); };
const guard = (fn) => (typeof fn !== "function" ? fn : function (...a) { try { const r = fn.apply(this, a); if (r && typeof r.then === "function") r.then(null, oops); return r; } catch (e) { oops(e); } });
const btn = (i, label, fn, cls, aria) => { const b = rawBtn(i, label, guard(fn), cls); if (!label && aria) { b.setAttribute("aria-label", aria); b.title = aria; } return b; };
const dropZone = (o) => rawDrop({ ...o, onFiles: guard(o.onFiles) });

const isPdf = (f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
const pdfBlob = (bytes) => new Blob([bytes], { type: "application/pdf" });
const PRIVACY = "Your file is processed on this device and never uploaded.";
const acroOf = (doc) => { const r = doc.resolve(doc.trailer.get("Root")); const a = r instanceof Dict ? doc.resolve(r.get("AcroForm")) : null; return a instanceof Dict ? { doc, value: a } : undefined; };
const note = (text) => h("p.small.muted.f3-note", text);
const n1 = (x, d = 1) => fmtN(x, { max: d });
async function sha256Hex(blob) {
  const buf = blob instanceof Uint8Array ? blob : await blob.arrayBuffer();
  const d = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const sizeStr = (w, hh) => `${n1(P3.ptTo.mm(w), 0)} × ${n1(P3.ptTo.mm(hh), 0)} mm · ${n1(P3.ptTo.in(w), 2)} × ${n1(P3.ptTo.in(hh), 2)} in`;

// One-PDF picker: name + page count, error box. onDoc(doc, file).
function pdfPicker(ctx, onDoc, { label = "Choose a PDF" } = {}) {
  const info = h("div.small.muted"), err = errorBox();
  const open = async (files) => {
    const f = files.find(isPdf);
    if (!f) { toast("Choose a PDF file."); return; }
    info.textContent = `Reading ${f.name}…`; err.show("");
    try {
      const doc = await PDFDoc.load(await readBytes(f));
      doc.name = f.name; doc.size = f.size;
      info.textContent = `${f.name} · ${doc.pages.length} page${doc.pages.length > 1 ? "s" : ""} · ${fmt.bytes(f.size)}`;
      await onDoc(doc, f);
    } catch (e) { info.textContent = ""; err.show(`${f.name}: ${e.message}`); }
  };
  if (ctx.input?.files) setTimeout(() => open(ctx.input.files), 0);
  return h("div.stack", dropZone({ accept: "application/pdf,.pdf", multiple: false, onFiles: open, label, hint: "or drop it here" }), info, err);
}
const PAPER_OPTS = [["a4", "A4"], ["letter", "Letter"], ["legal", "Legal"], ["a5", "A5"], ["a3", "A3"], ["tabloid", "Tabloid"]];

/* ================================================================ pdfinfo */
export function pdfinfo(ctx) {
  const out = h("div.stack");
  const fmtDate = (s) => { const d = P3.parsePdfDate(s); return d && !isNaN(d) ? d.toLocaleString() : s; };
  const picker = pdfPicker(ctx, (doc) => {
    const d = P3.pdfDetails(doc);
    const sizes = new Map();
    d.pages.forEach((p, i) => { const k = `${Math.round(p.w)}×${Math.round(p.h)}`; const s = sizes.get(k) || { ...p, list: [] }; s.list.push(i + 1); sizes.set(k, s); });
    const sizeRows = [...sizes.values()].map((s) => kv(sizes.size > 1 ? `Pages ${rangesLabel(s.list)}` : "Page size", `${s.name || "Custom"} · ${n1(s.w)} × ${n1(s.h)} pt · ${sizeStr(s.w, s.h)}`));
    const yes = (b) => (b ? "Yes" : "No");
    const inf = d.info;
    const infoKeys = ["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate"];
    const extra = Object.keys(inf).filter((k) => !infoKeys.includes(k) && k !== "Trapped");
    const meta = {};
    const fieldsEl = ["title", "author", "subject", "keywords"].map((k) => { const el = input({ value: inf[k[0].toUpperCase() + k.slice(1)] || "", "aria-label": k }); meta[k] = el; return el; });
    const save = (clear) => {
      try {
        const m = clear ? {} : Object.fromEntries(Object.entries(meta).map(([k, el]) => [k, el.value.trim()]));
        downloadBlob(pdfBlob(P3.withMetadata(doc, m, acroOf(doc))), baseName(doc.name) + (clear ? "-clean" : "") + ".pdf");
        toast(clear ? "Saved a copy without the details." : "Saved a copy with the new details."); haptic("success");
      } catch (e) { toast("Couldn't save: " + e.message); }
    };
    out.replaceChildren(
      card(h("h3", "Document"), kvList([
        kv("File", `${doc.name} · ${fmt.bytes(doc.size)}`), kv("PDF version", d.version), kv("Pages", String(d.pages.length)), ...sizeRows,
        kv("Rotated pages", String(d.pages.filter((p) => p.rotate).length)), kv("Objects", fmtN(d.objects)),
        kv("Form fields", yes(d.forms)), kv("Bookmarks", yes(d.outlines)), kv("Tagged (accessible)", yes(d.tagged)), kv("Attached files", yes(d.attachments)), kv("JavaScript", yes(d.javascript)), kv("Fast web view (linearized)", yes(d.linearized)),
      ])),
      card(h("h3", "Document information"), kvList([...infoKeys, ...extra].filter((k) => inf[k]).map((k) => kv(k.replace(/Date$/, " date"), /Date$/.test(k) ? fmtDate(inf[k]) : inf[k])).concat(Object.keys(inf).length ? [] : [kv("Details", "None stored", { copy: false })]))),
      card(h("h3", `Fonts (${d.fonts.length})`), d.fonts.length ? table([["Font", "Type", "Embedded", "Subset"], ...d.fonts.map((f) => [f.name, f.type, f.embedded ? "Yes" : "No", f.subset ? "Yes" : "No"])]) : emptyNote("No fonts: the pages are probably scanned images."),
        d.fonts.some((f) => !f.embedded) ? note("Fonts that aren't embedded are drawn with a similar font on other devices, so text may look slightly different.") : null),
      d.pages.length > 1 && sizes.size > 1 ? h("details.card.f3-pad", h("summary", "Every page"), table([["Page", "Size (pt)", "Paper", "Rotation"], ...d.pages.slice(0, 1000).map((p, i) => [String(i + 1), `${n1(p.w)} × ${n1(p.h)}`, p.name || "—", p.rotate ? p.rotate + "°" : "—"])])) : null,
      card(h("h3", "Edit details"),
        h("div.grid2", field("Title", fieldsEl[0]), field("Author", fieldsEl[1]), field("Subject", fieldsEl[2]), field("Keywords", fieldsEl[3], "Separate with commas")),
        h("div.row.wrap", btn("download", "Save copy", () => save(false), "primary"), btn("delete", "Remove all details & save", () => save(true), "ghost")),
        note("The copy keeps every page, link and form field. Bookmarks, attached files and the creation date aren't carried over.")));
  });
  return h("div.stack.narrow", picker, out, note(PRIVACY));
}
function rangesLabel(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) { let j = i; while (j + 1 < list.length && list[j + 1] === list[j] + 1) j++; out.push(j > i ? `${list[i]}-${list[j]}` : String(list[i])); i = j; }
  const s = out.join(", ");
  return s.length > 40 ? s.slice(0, 40) + "…" : s;
}

/* ================================================================ txt2pdf */
export function txt2pdf(ctx) {
  const o = ctx.pref("o", { paper: "a4", land: false, font: "Helvetica", size: 11, margin: 20, lh: 1.35, nums: true });
  const save = () => ctx.setPref("o", o);
  let name = ctx.pref("name", "document");
  const ta = textarea({ rows: 12, placeholder: "Type or paste text here, or open a text file.", value: ctx.pref("text", ""), "aria-label": "Text" });
  const title = input({ value: name, "aria-label": "Title" });
  const status = h("div.small.muted"), warn = h("p.warn-text", { hidden: true });
  const opt = (k, el, conv = Number) => { el.addEventListener("input", () => { o[k] = conv(el.value); save(); refresh(); }); return el; };
  const refresh = debounce(async () => {
    const text = ta.value;
    if (text.length < 200000) ctx.setPref("text", text);
    if (!text.trim()) { status.textContent = "Nothing to convert yet."; warn.hidden = true; return; }
    try {
      const r = await P3.textToPDF(text, opts());
      status.textContent = `${r.pages} page${r.pages > 1 ? "s" : ""} · about ${fmt.bytes(r.bytes.length)}`;
      warn.hidden = !r.lossy;
      warn.textContent = "Some characters (emoji, or scripts like Greek, Cyrillic or Chinese) can't be shown with the built-in PDF fonts and will appear as ?.";
    } catch (e) { status.textContent = e.message; }
  }, 350);
  const opts = () => ({ paper: o.paper, landscape: o.land, font: o.font, size: Math.min(72, Math.max(4, o.size || 11)), margin: P3.toPt.mm(Math.min(80, Math.max(0, o.margin))), lineHeight: o.lh, pageNumbers: o.nums, title: title.value.trim() });
  ta.addEventListener("input", refresh);
  title.addEventListener("input", () => ctx.setPref("name", title.value));
  const openFile = async () => {
    const [f] = await pickFiles({ accept: ".txt,.md,.csv,.log,.json,.xml,.html,.js,.css,.py,text/*", multiple: false });
    if (!f) return;
    ta.value = await f.text(); title.value = baseName(f.name); ctx.setPref("name", title.value); refresh();
  };
  const make = async () => {
    if (!ta.value.trim()) { toast("Type some text first."); return; }
    const r = await P3.textToPDF(ta.value, opts());
    downloadBlob(pdfBlob(r.bytes), (title.value.trim() || "document").replace(/[\\/:*?"<>|]+/g, "-") + ".pdf");
    haptic("success");
  };
  refresh();
  return h("div.stack.narrow",
    h("div.row.wrap", btn("file", "Open a text file", openFile, "ghost"), btn("delete", "Clear", () => { ta.value = ""; refresh(); }, "ghost")),
    ta,
    card(
      h("div.grid2",
        field("Title (also the file name)", title),
        field("Page size", select(PAPER_OPTS, o.paper, (v) => { o.paper = v; save(); refresh(); })),
        field("Font", select(Object.entries(P3.TEXT_FONTS), o.font, (v) => { o.font = v; save(); refresh(); })),
        field("Font size (pt)", opt("size", num({ value: o.size, "aria-label": "Font size" }))),
        field("Margins (mm)", opt("margin", num({ value: o.margin, "aria-label": "Margins" }))),
        field("Line spacing", select([[1.15, "Tight"], [1.35, "Normal"], [1.6, "Relaxed"], [2, "Double"]], o.lh, (v) => { o.lh = Number(v); save(); refresh(); }))),
      h("div.row.wrap", seg([[false, "Portrait"], [true, "Landscape"]], o.land, (v) => { o.land = v; save(); refresh(); }, "Orientation")),
      toggle("Page numbers", o.nums, (v) => { o.nums = v; save(); refresh(); }, "“1 / 5” at the bottom of each page"),
      note("A form-feed character (or a line with only ^L) starts a new page.")),
    status, warn,
    h("div.row.wrap", btn("download", "Create PDF", make, "primary")),
    note(PRIVACY));
}

/* ================================================================= pdfnup */
export function pdfnup(ctx) {
  const o = ctx.pref("o", { mode: "2", paper: "a4", margin: 5, gap: 4, border: false });
  const save = () => ctx.setPref("o", o);
  let doc = null;
  const work = h("div.stack", { hidden: true });
  const preview = h("div.f3-sheets"), info = h("div.small.muted");
  const layout = () => {
    const mode = o.mode === "booklet" ? "booklet" : o.mode === "fit" ? "fit" : "nup";
    const paper = o.paper === "same" ? "same" : o.paper;
    return P3.imposeLayout(doc, { mode, perSheet: Number(o.mode) || 2, paper, margin: P3.toPt.mm(o.margin || 0), gap: mode === "nup" || mode === "booklet" ? P3.toPt.mm(o.gap || 0) : 0 });
  };
  const draw = () => {
    if (!doc) return;
    const sheets = layout();
    info.textContent = `${doc.pages.length} page${doc.pages.length > 1 ? "s" : ""} → ${sheets.length} sheet${sheets.length > 1 ? "s" : ""}` + (o.mode === "booklet" ? ` (${Math.ceil(sheets.length / 2)} sheet${sheets.length > 2 ? "s" : ""} of paper, printed on both sides)` : "");
    preview.replaceChildren(...sheets.slice(0, o.mode === "booklet" ? 4 : 2).map((s, k) => {
      const [W, H] = s.size;
      const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sheet ${k + 1}"><rect width="${W}" height="${H}" fill="#fff" stroke="#999" stroke-width="${W / 200}"/>` +
        s.cells.map((c) => {
          if (c.index < 0) return `<rect x="${c.x}" y="${H - c.y - c.h}" width="${c.w}" height="${c.h}" fill="none" stroke="#ccc" stroke-dasharray="${W / 80}" stroke-width="${W / 300}"/>`;
          const [vw, vh] = P3.pageVisual(doc, c.index);
          const sc = Math.min(c.w / vw, c.h / vh), pw = vw * sc, ph = vh * sc, x = c.x + (c.w - pw) / 2, y = H - (c.y + (c.h - ph) / 2) - ph;
          return `<rect x="${x}" y="${y}" width="${pw}" height="${ph}" fill="#eef2fb" stroke="#5b7bd5" stroke-width="${W / 250}"/><text x="${x + pw / 2}" y="${y + ph / 2}" font-size="${Math.min(pw, ph) / 3}" text-anchor="middle" dominant-baseline="central" fill="#3d5bb0" font-family="sans-serif">${c.index + 1}</text>`;
        }).join("") + "</svg>";
      return h("figure.f3-sheet", h("div", { html: svg }), h("figcaption.small.muted", o.mode === "booklet" ? `Sheet ${Math.floor(k / 2) + 1} ${k % 2 ? "back" : "front"}` : `Sheet ${k + 1}`));
    }));
    renderOpts();
  };
  const opts = h("div.stack");
  const renderOpts = () => {
    const nup = !["booklet", "fit"].includes(o.mode);
    opts.replaceChildren(
      field("Layout", select([["2", "2 pages per sheet"], ["4", "4 pages per sheet"], ["6", "6 pages per sheet"], ["8", "8 pages per sheet"], ["9", "9 pages per sheet"], ["16", "16 pages per sheet"], ["booklet", "Booklet (fold in half)"], ["fit", "1 per sheet: fit to paper size"]], o.mode, (v) => { o.mode = v; if (v === "fit" && o.paper === "same") o.paper = "a4"; save(); draw(); })),
      h("div.grid2",
        field("Paper", select([...(o.mode === "fit" ? [] : [["same", o.mode === "booklet" ? "Two pages side by side" : "Same as the pages"]]), ...PAPER_OPTS], o.paper, (v) => { o.paper = v; save(); draw(); })),
        field("Margin (mm)", num({ value: o.margin, "aria-label": "Margin", oninput: (e) => { o.margin = Math.max(0, parseNum(e.target.value) || 0); save(); drawSoon(); } })),
        nup || o.mode === "booklet" ? field("Gap between pages (mm)", num({ value: o.gap, "aria-label": "Gap", oninput: (e) => { o.gap = Math.max(0, parseNum(e.target.value) || 0); save(); drawSoon(); } })) : null),
      nup ? toggle("Draw a line around each page", o.border, (v) => { o.border = v; save(); }) : null,
      o.mode === "booklet" ? note("Print double-sided, flipping on the short edge, then fold the stack in half. Blank pages are added to make a multiple of 4.") : null);
  };
  const drawSoon = debounce(draw, 300);
  const make = async () => {
    try {
      toast("Making the PDF…", { ms: 1200 });
      const bytes = await P3.imposePDF(doc, layout(), { border: o.border && !["booklet", "fit"].includes(o.mode), title: doc.info().Title });
      const suffix = o.mode === "booklet" ? "booklet" : o.mode === "fit" ? o.paper : o.mode + "-up";
      downloadBlob(pdfBlob(bytes), `${baseName(doc.name)}-${suffix}.pdf`); haptic("success");
    } catch (e) { toast("Couldn't make it: " + e.message); }
  };
  const picker = pdfPicker(ctx, (d) => { doc = d; work.hidden = false; draw(); });
  work.append(card(opts), info, preview, h("div.row.wrap", btn("download", "Make PDF", make, "primary")),
    note("Form fields and links stop working on combined sheets; the text stays sharp and searchable."));
  return h("div.stack.narrow", picker, work, note(PRIVACY));
}

/* ================================================================ pdftext */
export function pdftext(ctx) {
  let pages = [], name = "text";
  let marks = ctx.pref("marks", true);
  const ta = textarea({ rows: 14, readonly: true, "aria-label": "Extracted text", placeholder: "The text appears here." });
  const stats = h("div.small.muted"), prog = h("progress", { max: 1, value: 0, hidden: true });
  const res = h("div.stack", { hidden: true });
  const joined = () => pages.map((t, i) => (marks ? `--- Page ${i + 1} ---\n` : "") + t).join(marks ? "\n\n" : "\n\n");
  const show = () => {
    ta.value = joined();
    const all = pages.join(" ");
    const words = (all.match(/\S+/g) || []).length;
    const empty = pages.filter((t) => !t.trim()).length;
    stats.textContent = `${pages.length} page${pages.length > 1 ? "s" : ""} · ${fmtN(words)} words · ${fmtN(all.length)} characters` + (empty ? ` · ${empty} page${empty > 1 ? "s" : ""} without text` : "");
    warn.hidden = !(pages.length && empty === pages.length);
  };
  const warn = h("p.warn-text", { hidden: true }, "No text found. This PDF is probably scanned pictures of pages, which have no text inside to extract.");
  const picker = pdfPicker(ctx, async (doc) => {
    name = baseName(doc.name);
    res.hidden = false; prog.hidden = false; prog.max = doc.pages.length; prog.value = 0;
    pages = [];
    await P3.extractText(doc, (i, t) => { pages[i] = t; prog.value = i + 1; if (i % 10 === 9) show(); });
    prog.hidden = true; show();
  });
  res.append(prog, stats, warn, ta,
    toggle("Show page markers", marks, (v) => { marks = v; ctx.setPref("marks", v); show(); }),
    h("div.row.wrap", copyBtn(() => ta.value, "Copy all", "primary"), btn("download", "Download .txt", () => downloadBlob(new Blob([ta.value], { type: "text/plain;charset=utf-8" }), name + ".txt"), "ghost")),
    note("Words are joined back into lines from their positions on the page, so columns and tables may come out in a slightly different order."));
  return h("div.stack.narrow", picker, res, note(PRIVACY));
}

/* ================================================================ pdfcrop */
export function pdfcrop(ctx) {
  const o = ctx.pref("o", { unit: "mm", top: 10, right: 10, bottom: 10, left: 10, pages: "" });
  const save = () => ctx.setPref("o", o);
  let doc = null, orig = [], pv = 0;
  const work = h("div.stack", { hidden: true });
  const fig = h("div.f3-crop"), info = h("div.small.muted"), err = errorBox();
  const marg = () => Object.fromEntries(["top", "right", "bottom", "left"].map((k) => [k, P3.toPt[o.unit](Math.max(0, Number(o[k]) || 0))]));
  const chosen = () => (o.pages.trim() ? parseRanges(o.pages, doc.pages.length) : doc.pages.map((_, i) => i));
  const draw = () => {
    if (!doc) return;
    err.show("");
    let list;
    try { list = chosen(); } catch (e) { err.show(e.message); return; }
    if (!list.length) { err.show("No pages chosen."); return; }
    if (!list.includes(pv)) pv = list[0];
    const rot = P3.pageRotate(doc, pv), box = orig[pv];
    const [W, H] = rot % 180 ? [box[3] - box[1], box[2] - box[0]] : [box[2] - box[0], box[3] - box[1]];
    const m = marg();
    const ok = P3.cropBoxFor(doc, pv, m, box);
    const cw = W - m.left - m.right, ch = H - m.top - m.bottom;
    fig.innerHTML = `<svg viewBox="${-W * 0.03} ${-W * 0.03} ${W * 1.06} ${H + W * 0.06}" role="img" aria-label="Page ${pv + 1} with the crop outline">
      <rect width="${W}" height="${H}" fill="#fff" stroke="#999" stroke-width="${W / 300}"/>
      ${ok ? `<path d="M0 0H${W}V${H}H0Z M${m.left} ${m.top}V${m.top + ch}H${m.left + cw}V${m.top}Z" fill="rgba(200,40,60,.25)" fill-rule="evenodd"/>
      <rect x="${m.left}" y="${m.top}" width="${cw}" height="${ch}" fill="none" stroke="#c8283c" stroke-width="${W / 200}" stroke-dasharray="${W / 60}"/>` : ""}
      <text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="${W / 10}" fill="#bbb" font-family="sans-serif">${pv + 1}</text></svg>`;
    const u = (pt) => n1(o.unit === "in" ? P3.ptTo.in(pt) : P3.ptTo.mm(pt), o.unit === "in" ? 2 : 0) + " " + o.unit;
    info.textContent = ok ? `Page ${pv + 1}: ${u(W)} × ${u(H)} → ${u(cw)} × ${u(ch)} · ${list.length} of ${doc.pages.length} pages will be cropped` : "Those margins leave nothing of the page: make them smaller.";
    pageNav.hidden = list.length < 2;
    pageLbl.textContent = `Preview page ${pv + 1}`;
  };
  const step = (d) => { const list = chosen(); const i = list.indexOf(pv); pv = list[(i + d + list.length) % list.length]; draw(); };
  const pageLbl = h("span.small");
  const pageNav = h("div.row", btn("chevron", "Previous", () => step(-1), "ghost sm f3-prev"), pageLbl, btn("chevron", "Next", () => step(1), "ghost sm"));
  const ins = {};
  const opt = (k) => (ins[k] = num({ value: o[k], "aria-label": k, oninput: (e) => { o[k] = e.target.value; save(); draw(); } }));
  const all = num({ placeholder: "Same on all sides", "aria-label": "All sides", oninput: () => { for (const k of ["top", "right", "bottom", "left"]) { o[k] = all.value; ins[k].value = all.value; } save(); draw(); } });
  const make = () => {
    try {
      const bytes = P3.cropPDF(doc, marg(), chosen(), { origBoxes: orig, acroForm: acroOf(doc) });
      downloadBlob(pdfBlob(bytes), baseName(doc.name) + "-cropped.pdf"); haptic("success");
    } catch (e) { err.show(e.message); }
  };
  const picker = pdfPicker(ctx, (d) => { doc = d; orig = d.pages.map((_, i) => P3.pageBox(d, i)); pv = 0; work.hidden = false; draw(); });
  work.append(
    card(
      h("div.row.wrap", seg([["mm", "mm"], ["in", "inches"]], o.unit, (v) => { o.unit = v; save(); draw(); }, "Unit")),
      h("div.f3-four", field("Top", opt("top")), field("Bottom", opt("bottom")), field("Left", opt("left")), field("Right", opt("right"))),
      field("Or all sides at once", all),
      field("Pages", input({ value: o.pages, placeholder: "All pages (or e.g. 1-3, 5)", "aria-label": "Pages", oninput: (e) => { o.pages = e.target.value; save(); draw(); } }), "Leave empty for every page")),
    fig, pageNav, info, err,
    h("div.row.wrap", btn("download", "Save cropped PDF", make, "primary")),
    note("Margins are measured on the page as you see it. The hidden part is still in the file, so the crop can be undone in a PDF editor."));
  return h("div.stack.narrow", picker, work, note(PRIVACY));
}

/* ================================================================ hexview */
export function hexview(ctx) {
  let file = null, size = 0, perRow = 16, sel = null, selEnd = null;
  const ROW_H = 24, MAX_H = 8e6, CHUNK = 65536;
  const cache = new Map();
  const getChunk = async (i) => {
    if (cache.has(i)) return cache.get(i);
    const p = file.slice(i * CHUNK, Math.min(size, (i + 1) * CHUNK)).arrayBuffer().then((b) => new Uint8Array(b));
    cache.set(i, p);
    if (cache.size > 64) cache.delete(cache.keys().next().value);
    return p;
  };
  const readRange = async (start, end) => {
    end = Math.min(end, size);
    if (end <= start) return new Uint8Array(0);
    const out = new Uint8Array(end - start);
    for (let c = Math.floor(start / CHUNK); c * CHUNK < end; c++) {
      const ch = await getChunk(c), cs = c * CHUNK;
      const a = Math.max(start, cs), b = Math.min(end, cs + ch.length);
      out.set(ch.subarray(a - cs, b - cs), a - start);
    }
    return out;
  };
  const view = h("div.f3-hex", { tabindex: "0", role: "region", "aria-label": "File bytes" });
  const spacer = h("div.f3-hex-sp"), block = h("div.f3-hex-rows");
  spacer.append(block); view.append(spacer);
  const head = h("div.small.muted"), selInfo = h("div.stack"), err = errorBox();
  const work = h("div.stack", { hidden: true });
  const rows = () => Math.ceil(size / perRow) || 1;
  const fullH = () => rows() * ROW_H;
  const scaled = () => fullH() > MAX_H;
  const visRows = () => Math.ceil(view.clientHeight / ROW_H) + 1;
  const firstRow = () => {
    if (!scaled()) return Math.floor(view.scrollTop / ROW_H);
    const max = Math.max(1, spacer.offsetHeight - view.clientHeight);
    return Math.floor((view.scrollTop / max) * Math.max(0, rows() - visRows() + 1));
  };
  let drawing = 0;
  const draw = async () => {
    if (!file) return;
    const my = ++drawing;
    const fr = firstRow(), n = visRows();
    const bytes = await readRange(fr * perRow, (fr + n) * perRow);
    if (my !== drawing) return;
    const digits = Math.max(8, size.toString(16).length);
    const lo = sel == null ? -1 : Math.min(sel, selEnd ?? sel), hi = sel == null ? -1 : Math.max(sel, selEnd ?? sel);
    const frag = document.createDocumentFragment();
    for (let r = 0; r < n && (fr + r) * perRow < size; r++) {
      const off = (fr + r) * perRow;
      const row = F.hexRow(bytes.subarray(r * perRow, (r + 1) * perRow), off, perRow, digits);
      const line = h("div.f3-hr", h("span.f3-off", row.off));
      const hx = h("span.f3-hx"), as = h("span.f3-as");
      row.hex.forEach((x, k) => {
        const o = off + k, on = o >= lo && o <= hi;
        hx.append(h("span" + (on ? ".on" : ""), { dataset: { o: o < size ? o : "" } }, x));
        as.append(h("span" + (on ? ".on" : ""), { dataset: { o: o < size ? o : "" } }, row.ascii[k]));
      });
      line.append(hx, as);
      frag.append(line);
    }
    block.style.top = (scaled() ? view.scrollTop : fr * ROW_H) + "px";
    block.replaceChildren(frag);
  };
  const layout = () => {
    perRow = view.clientWidth < 560 ? 8 : 16;
    view.style.setProperty("--per", perRow);
    spacer.style.height = Math.min(fullH(), MAX_H) + "px";
    draw();
  };
  const goTo = (off, select = true) => {
    off = Math.max(0, Math.min(size - 1, off));
    const row = Math.floor(off / perRow);
    if (!scaled()) view.scrollTop = Math.max(0, row * ROW_H - ROW_H * 2);
    else { const max = spacer.offsetHeight - view.clientHeight; view.scrollTop = (row / Math.max(1, rows() - visRows() + 1)) * max; }
    if (select) { sel = off; selEnd = off; showSel(); }
    draw();
  };
  view.addEventListener("scroll", () => requestAnimationFrame(draw), { passive: true });
  view.addEventListener("click", (e) => {
    const o = e.target?.dataset?.o;
    if (o === undefined || o === "") return;
    if (e.shiftKey && sel != null) selEnd = +o; else { sel = +o; selEnd = +o; }
    showSel(); draw();
  });
  view.addEventListener("keydown", (e) => {
    if (sel == null) return;
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: perRow, ArrowUp: -perRow }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    if (e.shiftKey) selEnd = Math.max(0, Math.min(size - 1, (selEnd ?? sel) + d)); else { sel = Math.max(0, Math.min(size - 1, sel + d)); selEnd = sel; }
    const tgt = selEnd ?? sel, row = Math.floor(tgt / perRow), fr = firstRow();
    if (row < fr || row >= fr + visRows() - 2) goTo(tgt, false);
    showSel(); draw();
  });
  view.dataset.nav = "off";
  const showSel = async () => {
    if (sel == null) { selInfo.replaceChildren(); return; }
    const lo = Math.min(sel, selEnd ?? sel), hi = Math.max(sel, selEnd ?? sel);
    const bytes = await readRange(lo, Math.min(hi + 1, lo + 64));
    const iv = F.interpret(bytes.subarray(0, 8));
    selInfo.replaceChildren(card(
      h("h3", hi > lo ? `Selected ${hi - lo + 1} bytes at 0x${lo.toString(16).toUpperCase()} (${fmtN(lo)})` : `Byte at 0x${lo.toString(16).toUpperCase()} (${fmtN(lo)})`),
      table([["Type", "Little endian", "Big endian"], ...iv.map(([l, a, b]) => (l === "uint8 / int8" ? ["uint8 / int8", a + " / " + b, "—"] : [l, a, b]))]),
      kvList([kv("Binary", F.toBinary(bytes.subarray(0, 4)), { mono: true }), kv("Hex", [...bytes].map(F.hex2).join(" ") + (hi - lo + 1 > 64 ? " …" : ""), { mono: true }),
        kv("As UTF-8 text", new TextDecoder().decode(bytes).replace(/[\x00-\x1f]/g, "·") || "—")]),
      note("Shift-click (or Shift + arrows) to select several bytes.")));
  };
  const gotoIn = input({ placeholder: "Offset, e.g. 0x1A0 or 416", "aria-label": "Go to offset", onkeydown: (e) => { if (e.key === "Enter") doGoto(); } });
  const doGoto = () => { const v = F.parseOffset(gotoIn.value); if (!Number.isFinite(v) || v >= size) { toast("That offset is outside the file."); return; } goTo(v); };
  let mode = ctx.pref("mode", "text"), caseless = true;
  const findIn = input({ placeholder: "Text or hex bytes to find", "aria-label": "Search", onkeydown: (e) => { if (e.key === "Enter") find(); } });
  let searching = false;
  const find = async () => {
    if (!file || searching) return;
    const needle = mode === "hex" ? F.parseHexBytes(findIn.value) : [...new TextEncoder().encode(findIn.value)];
    if (!needle || !needle.length) { toast(mode === "hex" ? "Type hex bytes like 50 4B 03 04." : "Type something to find."); return; }
    const nd = Array.from(needle);
    searching = true; findStatus.textContent = "Searching…";
    const start = sel != null ? sel + 1 : 0, STEP = 1 << 20;
    try {
      for (let pass = 0; pass < 2; pass++) {
        const from = pass ? 0 : start, to = pass ? start : size;
        for (let p = from; p < to; p += STEP) {
          const chunk = await readRange(p, Math.min(size, p + STEP + nd.length - 1));
          const i = F.findBytes(chunk, nd, 0, mode === "text" && caseless);
          if (i >= 0 && p + i < to) { sel = p + i; selEnd = p + i + nd.length - 1; goTo(sel, false); showSel(); findStatus.textContent = `Found at 0x${(p + i).toString(16).toUpperCase()}${pass ? " (searched from the start again)" : ""}`; return; }
          findStatus.textContent = `Searching… ${Math.round(((p - from) / Math.max(1, to - from)) * 100)}%`;
        }
      }
      findStatus.textContent = "Not found.";
    } finally { searching = false; }
  };
  const findStatus = h("div.small.muted");
  const open = (files) => {
    file = files[0]; size = file.size; cache.clear(); sel = selEnd = null;
    head.textContent = `${file.name} · ${fmtN(size)} bytes (${fmt.bytes(size)})`;
    work.hidden = false; selInfo.replaceChildren();
    if (!size) { block.replaceChildren(emptyNote("This file is empty.")); return; }
    requestAnimationFrame(() => { view.scrollTop = 0; layout(); });
  };
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(() => file && layout()); ro.observe(view); ctx.cleanup(() => ro.disconnect()); }
  if (ctx.input?.files) setTimeout(() => open(ctx.input.files), 0);
  work.append(head,
    h("div.f3-hexbar",
      h("div.row", gotoIn, btn(null, "Go", doGoto, "ghost sm")),
      h("div.row.wrap", seg([["text", "Text"], ["hex", "Hex"]], mode, (v) => { mode = v; ctx.setPref("mode", v); }, "Search for"), findIn, btn("search", "Find next", find, "ghost sm"))),
    findStatus, view, selInfo, err);
  return h("div.stack", dropZone({ multiple: false, onFiles: open, label: "Choose any file", hint: "or drop it here — big files are fine" }), work, note(PRIVACY));
}

/* =============================================================== filetype */
export function filetype(ctx) {
  const list = h("div.stack");
  const add = async (files) => {
    for (const f of files) {
      const head = new Uint8Array(await f.slice(0, 65536).arrayBuffer());
      const tail = f.size > 65536 ? new Uint8Array(await f.slice(Math.max(65536, f.size - 65536)).arrayBuffer()) : null;
      const t = F.detectType(head, tail, f.name);
      const verdict = t.cat === "Unknown" ? h("span.badge", "Not recognised") :
        t.match === true ? h("span.badge.f3-ok", "✓ Extension matches") :
          t.match === false ? h("span.badge.f3-bad", `⚠ Named .${t.given}, but it's .${t.ext}`) :
            h("span.badge", t.ext ? `No extension: try .${t.ext}` : "No extension");
      list.prepend(card(
        h("div.f3-ft-head", h("strong.f3-break", f.name), verdict),
        kvList([kv("Looks like", t.name, { big: true }), kv("Category", t.cat), kv("Usual extension", t.ext ? "." + t.ext : "—"), kv("MIME type", t.mime, { mono: true }), kv("Size", `${fmt.bytes(f.size)} (${fmtN(f.size)} bytes)`),
          kv("First bytes", [...head.subarray(0, 16)].map(F.hex2).join(" ") || "(empty)", { mono: true })])));
    }
  };
  if (ctx.input?.files) setTimeout(() => add(ctx.input.files), 0);
  return h("div.stack.narrow", dropZone({ multiple: true, onFiles: add, label: "Choose files to identify", hint: "or drop them here" }),
    h("div.row.wrap", btn("delete", "Clear list", () => list.replaceChildren(), "ghost sm")),
    list, note("Only the first and last 64 KB of each file are read, on this device. " + "Files are recognised by their content (the 'magic bytes'), so a renamed file is still identified."));
}

/* ============================================================= base64file */
export function base64file(ctx) {
  let mode = ctx.pref("mode", "enc");
  const body = h("div.stack");
  const urls = [];
  ctx.cleanup(() => urls.forEach((u) => URL.revokeObjectURL(u)));
  const objUrl = (b) => { const u = URL.createObjectURL(b); urls.push(u); return u; };
  const renderEnc = () => {
    let file = null, b64 = "";
    let asUri = ctx.pref("uri", true), wrap = ctx.pref("wrap", false);
    const out = textarea({ rows: 8, readonly: true, "aria-label": "Base64 output" });
    const info = h("div.small.muted"), prev = h("div.f3-prev-img");
    const res = h("div.stack", { hidden: true });
    const text = () => (asUri ? `data:${file.type || "application/octet-stream"};base64,` : "") + (wrap && !asUri ? b64.replace(/(.{76})/g, "$1\n") : b64);
    const show = () => {
      if (!file) return;
      const full = text();
      out.value = full.length > 200000 ? full.slice(0, 200000) + "\n… (preview cut short; Copy and Download include everything)" : full;
      info.textContent = `${file.name} · ${fmt.bytes(file.size)} → ${fmtN(full.length)} characters (${Math.round((full.length / Math.max(1, file.size)) * 100)}%)`;
    };
    const open = async ([f]) => {
      file = f;
      if (f.size > 50 * 1024 * 1024) toast("Big file: encoding may take a moment and use a lot of memory.", { ms: 4000 });
      b64 = F.bytesToBase64(await readBytes(f));
      prev.replaceChildren(/^image\//.test(f.type) ? h("img", { src: objUrl(f), alt: f.name }) : "");
      res.hidden = false; show();
    };
    if (ctx.input?.files) setTimeout(() => open(ctx.input.files), 0);
    res.append(info, prev, out,
      toggle("As a data: URI", asUri, (v) => { asUri = v; ctx.setPref("uri", v); show(); }, "Ready to paste into HTML or CSS, e.g. <img src=\"data:…\">"),
      toggle("Wrap lines at 76 characters", wrap, (v) => { wrap = v; ctx.setPref("wrap", v); show(); }, "For email (MIME); only without data: URI"),
      h("div.row.wrap", copyBtn(() => text(), "Copy", "primary"), btn("download", "Download .txt", () => downloadBlob(new Blob([text()], { type: "text/plain" }), file.name + ".b64.txt"), "ghost"),
        btn("link", "Copy as CSS background", () => copyText(`background-image: url("data:${file.type || "application/octet-stream"};base64,${b64}");`), "ghost")));
    body.replaceChildren(dropZone({ multiple: false, onFiles: open, label: "Choose a file to encode", hint: "or drop it here" }), res);
  };
  const renderDec = () => {
    const ta = textarea({ rows: 8, placeholder: "Paste Base64 or a data: URI", "aria-label": "Base64 input" });
    const nameIn = input({ value: "decoded", "aria-label": "File name" });
    const info = h("div.small.muted"), prev = h("div.f3-prev-img"), err = errorBox();
    let cur = null;
    const decode = debounce(() => {
      err.show(""); prev.replaceChildren(); cur = null;
      if (!ta.value.trim()) { info.textContent = ""; return; }
      try {
        const { bytes, mime } = F.base64ToBytes(ta.value);
        const t = F.detectType(bytes.subarray(0, 65536), null, "");
        const type = mime || (t.cat !== "Unknown" ? t.mime : "application/octet-stream");
        const ext = F.MIME_EXT[type] || t.ext || "bin";
        cur = { blob: new Blob([bytes], { type }), ext };
        info.textContent = `${fmt.bytes(bytes.length)} · ${t.cat !== "Unknown" ? t.name : type}`;
        if (/^image\//.test(type)) prev.append(h("img", { src: objUrl(cur.blob), alt: "Decoded picture" }));
        else if (/^text\/|json|xml/.test(type) && bytes.length < 100000) prev.append(h("pre.f3-pre", new TextDecoder().decode(bytes)));
      } catch (e) { info.textContent = ""; err.show(e.message); }
    }, 250);
    ta.addEventListener("input", decode);
    body.replaceChildren(ta, err, info, prev, h("div.grid2", field("File name", nameIn)),
      h("div.row.wrap", btn("download", "Download file", () => { if (!cur) { toast("Paste valid Base64 first."); return; } const n = nameIn.value.trim() || "decoded"; downloadBlob(cur.blob, /\.\w+$/.test(n) ? n : `${n}.${cur.ext}`); }, "primary")));
  };
  const render = () => (mode === "enc" ? renderEnc() : renderDec());
  render();
  return h("div.stack.narrow", seg([["enc", "File → Base64"], ["dec", "Base64 → file"]], mode, (v) => { mode = v; ctx.setPref("mode", v); render(); }, "Direction"), body, note(PRIVACY));
}

/* ================================================================== dupes */
export function dupes(ctx) {
  let cancel = false;
  ctx.cleanup(() => { cancel = true; });
  const status = h("div.small.muted"), prog = h("progress", { hidden: true, max: 1, value: 0 });
  const out = h("div.stack");
  const path = (f) => f.webkitRelativePath || f.name;
  const run = async (files) => {
    files = files.filter((f) => f.size > 0);
    cancel = false; out.replaceChildren();
    if (files.length < 2) { status.textContent = "Choose at least two (non-empty) files."; return; }
    const groups = F.sameSizeGroups(files.map((f) => f.size));
    const cand = groups.flat();
    const total = cand.reduce((a, i) => a + files[i].size, 0);
    if (total > 4 * 1024 ** 3) toast(`About ${fmt.bytes(total)} to read: this can take a while.`, { ms: 5000 });
    status.textContent = `${fmtN(files.length)} files, ${fmtN(cand.length)} share a size with another. Comparing contents…`;
    prog.hidden = false; prog.max = Math.max(1, total); prog.value = 0;
    stopBtn.hidden = false;
    const pairs = [];
    let done = 0;
    for (const i of cand) {
      if (cancel) { status.textContent = "Stopped."; prog.hidden = true; stopBtn.hidden = true; return; }
      try { pairs.push([i, files[i].size + ":" + (await sha256Hex(files[i]))]); } catch { /* unreadable: skip */ }
      done += files[i].size; prog.value = done;
      status.textContent = `Comparing… ${fmtN(pairs.length)} of ${fmtN(cand.length)} files (${fmt.bytes(done)} of ${fmt.bytes(total)})`;
    }
    prog.hidden = true; stopBtn.hidden = true;
    const dups = F.groupByHash(pairs).map((g) => g.map((i) => files[i])).sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1));
    const wasted = dups.reduce((a, g) => a + g[0].size * (g.length - 1), 0);
    status.textContent = dups.length ? `${dups.length} group${dups.length > 1 ? "s" : ""} of identical files · ${fmt.bytes(wasted)} could be freed by keeping one of each.` : `No duplicates among ${fmtN(files.length)} files.`;
    const report = () => dups.map((g, k) => `#${k + 1} (${fmt.bytes(g[0].size)} each)\n` + g.map((f) => "  " + path(f)).join("\n")).join("\n\n");
    out.replaceChildren(...(dups.length ? [h("div.row.wrap", copyBtn(report, "Copy list"), btn("download", "Download list", () => downloadBlob(new Blob([report()], { type: "text/plain" }), "duplicates.txt"), "ghost sm"))] : []),
      ...dups.slice(0, 500).map((g, k) => card(h("div.f3-ft-head", h("strong", `Group ${k + 1}`), h("span.badge", `${g.length} × ${fmt.bytes(g[0].size)}`)),
        h("ul.f3-paths", g.map((f) => h("li.f3-break", path(f), f.lastModified ? h("span.muted.small", " · " + new Date(f.lastModified).toLocaleDateString()) : null))))));
  };
  const stopBtn = btn("close", "Stop", () => { cancel = true; }, "ghost sm");
  stopBtn.hidden = true;
  return h("div.stack.narrow",
    h("div.row.wrap", btn("folder", "Choose a folder", async () => run(await pickFiles({ directory: true })), "primary"), btn("file", "Choose files", async () => run(await pickFiles({ multiple: true })), "ghost")),
    dropZone({ multiple: true, onFiles: run, label: "Or drop files here", hint: "every file is compared with every other" }),
    prog, h("div.row.wrap", status, stopBtn), out,
    note("Files of the same size are read and fingerprinted with SHA-256, on this device. Nothing is deleted: use the list to tidy up yourself."));
}

/* ============================================================= foldersize */
export function foldersize(ctx) {
  let root = null, cur = null, allFiles = [];
  const crumbs = h("div.row.wrap.f3-crumbs"), main = h("div.stack"), side = h("div.stack");
  const work = h("div.stack", { hidden: true });
  const bar = (frac) => h("div.f3-bar", h("span", { style: { width: Math.min(100, Math.max(0.5, (frac || 0) * 100)).toFixed(1) + "%" } }));
  const open = (files) => {
    if (!files.length) return;
    allFiles = files.map((f) => ({ path: f.webkitRelativePath || f.name, size: f.size }));
    root = F.buildTree(allFiles); cur = root;
    work.hidden = false; render(); renderSide();
  };
  const chain = (node) => { const out = []; let n = root; out.push(n); for (const part of node.path.slice(root.path ? root.path.length + 1 : 0).split("/").filter(Boolean)) { n = n.dirs.get(part); if (!n) break; out.push(n); } return out; };
  const render = () => {
    crumbs.replaceChildren(...chain(cur).flatMap((n, i, arr) => [i ? h("span.muted", "›") : null, i === arr.length - 1 ? h("strong", n.name || "Files") : h("button.linkish", { type: "button", onclick: () => { cur = n; render(); } }, n.name || "Files")]).filter(Boolean));
    const entries = [...[...cur.dirs.values()].map((d) => ({ dir: d, name: d.name, size: d.size, sub: `${fmtN(d.count)} files` })), ...cur.files.map((f) => ({ name: f.name, size: f.size, sub: F.extOf(f.name) }))].sort((a, b) => b.size - a.size);
    const max = Math.max(1, cur.size);
    main.replaceChildren(
      kvList([kv("This folder", `${fmt.bytes(cur.size)} · ${fmtN(cur.count)} files · ${fmtN(cur.dirs.size)} sub-folders`, { big: true })]),
      h("div.list.f3-dirlist", entries.slice(0, 400).map((e) => {
        const kids = [h("span.f3-ico", e.dir ? "📁" : "📄"), h("span.meta", h("span.title.ellipsis", e.name), bar(e.size / max)), h("span.f3-sz", h("span", fmt.bytes(e.size)), h("span.muted.small", `${n1((e.size / max) * 100)}%`))];
        return e.dir ? h("button.item", { type: "button", onclick: () => { cur = e.dir; render(); }, title: e.sub }, ...kids) : h("div.item", ...kids);
      })),
      entries.length > 400 ? note(`Showing the biggest 400 of ${fmtN(entries.length)} items.`) : null);
  };
  const renderSide = () => {
    const exts = F.byExtension(allFiles).slice(0, 12), max = Math.max(1, root.size);
    const big = allFiles.slice().sort((a, b) => b.size - a.size).slice(0, 15);
    side.replaceChildren(
      card(h("h3", "By file type"), h("div.f3-exts", exts.map((e) => h("div.f3-ext", h("span.f3-ext-n", e.ext === "(none)" ? "none" : "." + e.ext), bar(e.size / max), h("span.small", `${fmt.bytes(e.size)} · ${fmtN(e.count)}`))))),
      card(h("h3", "Biggest files"), h("ol.f3-paths", big.map((f) => h("li.f3-break", h("strong", fmt.bytes(f.size)), " ", f.path)))),
      h("div.row.wrap", copyBtn(() => [`${root.name}: ${fmt.bytes(root.size)}, ${root.count} files`, "", "By type:", ...F.byExtension(allFiles).map((e) => `  .${e.ext}  ${fmt.bytes(e.size)}  (${e.count})`), "", "Biggest files:", ...big.map((f) => `  ${fmt.bytes(f.size)}  ${f.path}`)].join("\n"), "Copy report")));
  };
  work.append(crumbs, h("div.f3-split", main, side));
  return h("div.stack",
    h("div.row.wrap", btn("folder", "Choose a folder", async () => open(await pickFiles({ directory: true })), "primary"), btn("file", "Choose files", async () => open(await pickFiles({ multiple: true })), "ghost")),
    work, note("Only file names and sizes are read; nothing is uploaded. Browsers may skip hidden and system files."));
}

/* ================================================================ textenc */
export function textenc(ctx) {
  let bytes = null, name = "text.txt", enc = "utf-8";
  const o = ctx.pref("o", { eol: "keep", out: "utf-8" });
  const supported = F.ENCODINGS.filter(([l]) => { try { new TextDecoder(l); return true; } catch { return false; } });
  const encSel = h("div");
  const ta = textarea({ rows: 12, readonly: true, "aria-label": "Text preview" });
  const info = h("div.stack"), work = h("div.stack", { hidden: true });
  let text = "";
  const decode = () => {
    try { text = new TextDecoder(enc).decode(bytes); } catch { text = new TextDecoder("utf-8").decode(bytes); }
    ta.value = text.length > 300000 ? text.slice(0, 300000) + "\n… (preview cut short; saving keeps everything)" : text;
    const bad = (text.match(/�/g) || []).length;
    const le = F.lineEndings(text);
    info.replaceChildren(kvList([kv("File", `${name} · ${fmt.bytes(bytes.length)}`), kv("Characters", fmtN(text.length)), kv("Line endings", le.label),
      kv("Unreadable characters (�)", bad ? `${fmtN(bad)}: try another encoding` : "None")]));
  };
  const renderSel = () => encSel.replaceChildren(field("Read as", select(supported, enc, (v) => { enc = v; decode(); renderSel(); })));
  const open = async ([f]) => {
    bytes = await readBytes(f); name = f.name;
    const g = F.guessEncoding(bytes);
    enc = supported.some(([l]) => l === g.encoding) ? g.encoding : "utf-8";
    guess.textContent = `Best guess: ${supported.find(([l]) => l === enc)?.[1] || enc} (${g.why}).`;
    work.hidden = false; renderSel(); decode();
  };
  const guess = h("p.small");
  const saveFile = () => {
    const t = o.eol === "keep" ? text : F.convertEOL(text, o.eol);
    const [e, bom] = o.out === "utf-8-bom" ? ["utf-8", true] : o.out === "utf-16le" ? ["utf-16le", true] : ["utf-8", false];
    downloadBlob(new Blob([F.encodeText(t, e, bom)], { type: "text/plain" }), name.replace(/(\.[^.]+)?$/, (m) => "-utf8" + (m || ".txt")).replace("-utf8", e === "utf-16le" ? "-utf16" : "-utf8"));
    haptic("success");
  };
  if (ctx.input?.files) setTimeout(() => open(ctx.input.files), 0);
  work.append(guess, encSel, info, ta,
    card(h("h3", "Save"),
      h("div.grid2",
        field("Line endings", select([["keep", "Keep as they are"], ["lf", "LF (Mac, Linux, web)"], ["crlf", "CRLF (Windows)"], ["cr", "CR (old Mac)"]], o.eol, (v) => { o.eol = v; ctx.setPref("o", o); })),
        field("Save as", select([["utf-8", "UTF-8"], ["utf-8-bom", "UTF-8 with BOM (for Excel / Notepad)"], ["utf-16le", "UTF-16 LE with BOM"]], o.out, (v) => { o.out = v; ctx.setPref("o", o); }))),
      h("div.row.wrap", btn("download", "Save converted file", saveFile, "primary"), copyBtn(() => text, "Copy text"))));
  return h("div.stack.narrow", dropZone({ multiple: false, accept: "", onFiles: open, label: "Choose a text file", hint: "subtitles, CSV, old documents…" }), work, note(PRIVACY));
}

/* ============================================================== filesplit */
export function filesplit(ctx) {
  let mode = ctx.pref("mode", "split");
  const body = h("div.stack");
  const PRESETS = [[10, "10 MB"], [25, "25 MB (email)"], [100, "100 MB"], [700, "700 MB (CD)"], [4095, "4 GB (FAT32)"]];
  const renderSplit = () => {
    let file = null;
    const o = ctx.pref("o", { size: 25, unit: "MB", by: "size", parts: 2 });
    const save = () => ctx.setPref("o", o);
    const plan = h("div.small.muted"), res = h("div.stack", { hidden: true }), sumEl = h("div.small.mono.f3-break");
    const partSize = () => (o.by === "parts" ? Math.ceil(file.size / Math.max(1, Math.min(9999, o.parts | 0 || 1))) : (Number(o.size) || 0) * { KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 }[o.unit]);
    const upd = () => {
      if (!file) return;
      try { const p = F.splitPlan(file.size, partSize()); plan.textContent = `${file.name} (${fmt.bytes(file.size)}) → ${fmtN(p.length)} part${p.length > 1 ? "s" : ""} of up to ${fmt.bytes(partSize())}`; }
      catch (e) { plan.textContent = e.message; }
    };
    const opts = h("div.stack");
    const renderOpts = () => opts.replaceChildren(
      seg([["size", "By part size"], ["parts", "By number of parts"]], o.by, (v) => { o.by = v; save(); renderOpts(); upd(); }, "Split by"),
      o.by === "size" ? h("div.stack",
        h("div.grid2", field("Part size", num({ value: o.size, "aria-label": "Part size", oninput: (e) => { o.size = parseNum(e.target.value); save(); upd(); } })), field("Unit", select([["KB", "KB"], ["MB", "MB"], ["GB", "GB"]], o.unit, (v) => { o.unit = v; save(); upd(); }))),
        h("div.chips.wrap-chips", PRESETS.map(([mb, l]) => h("button.chip", { type: "button", onclick: () => { o.size = mb; o.unit = "MB"; save(); renderOpts(); upd(); } }, l))))
        : field("Number of parts", num({ value: o.parts, "aria-label": "Number of parts", oninput: (e) => { o.parts = parseInt(e.target.value) || 1; save(); upd(); } })));
    renderOpts();
    const go = async () => {
      let p;
      try { p = F.splitPlan(file.size, partSize()); } catch (e) { toast(e.message); return; }
      if (p.length > 50) toast(`${p.length} downloads: your browser may ask to allow multiple downloads.`, { ms: 5000 });
      await downloadAll(p.map((x, i) => ({ blob: file.slice(x.start, x.end, "application/octet-stream"), name: F.partName(file.name, i, p.length) })));
    };
    const open = ([f]) => { file = f; res.hidden = false; sumEl.textContent = ""; upd(); };
    res.append(card(opts), plan, h("div.row.wrap", btn("download", "Download parts", go, "primary"),
      btn("check", "SHA-256 of the original", async () => { if (file.size > 1.8e9) { sumEl.textContent = "This file is too big to checksum in the browser."; return; } sumEl.textContent = "Calculating…"; try { sumEl.textContent = "SHA-256: " + (await sha256Hex(file)); } catch (e) { sumEl.textContent = F.friendlyError(e); } }, "ghost")), sumEl,
      note("To put the parts back together: use Join here, or on Windows: copy /b name.001+name.002 name — on Mac/Linux: cat name.0* > name"));
    body.replaceChildren(dropZone({ multiple: false, onFiles: open, label: "Choose a file to split", hint: "or drop it here" }), res);
  };
  const renderJoin = () => {
    let parts = [];
    const list = h("div.stack"), outName = input({ "aria-label": "Joined file name" }), sumEl = h("div.small.mono.f3-break"), warn = h("p.warn-text", { hidden: true });
    const res = h("div.stack", { hidden: true });
    const add = (files) => {
      const byName = new Map(parts.map((f) => [f.name, f]));
      for (const f of files) byName.set(f.name, f);
      const order = F.sortParts([...byName.keys()]);
      parts = order.map((n) => byName.get(n));
      outName.value = F.joinedName(parts[0].name);
      const nums = parts.map((f) => +(/\.(\d+)$/.exec(f.name) || [])[1]).filter(Number.isFinite);
      const gap = nums.length === parts.length && nums.some((n, i) => n !== nums[0] + i);
      warn.hidden = !gap; warn.textContent = "The part numbers have a gap: a part may be missing.";
      list.replaceChildren(table([["#", "Part", "Size"], ...parts.map((f, i) => [String(i + 1), f.name, fmt.bytes(f.size)])]),
        h("div.small.muted", `${parts.length} parts · ${fmt.bytes(parts.reduce((a, f) => a + f.size, 0))} in total`));
      res.hidden = false; sumEl.textContent = "";
    };
    const join = async () => {
      const blob = new Blob(parts, { type: "application/octet-stream" });
      downloadBlob(blob, outName.value.trim() || "joined.bin"); haptic("success");
      if (blob.size < 1024 ** 3) { sumEl.textContent = "Calculating SHA-256…"; sumEl.textContent = "SHA-256: " + (await sha256Hex(blob)); }
      else sumEl.textContent = "";
    };
    res.append(list, warn, field("File name", outName), h("div.row.wrap", btn("download", "Join & download", join, "primary"), btn("delete", "Clear", () => { parts = []; res.hidden = true; }, "ghost")), sumEl,
      note("Parts are joined in the order of their numbers (.001, .002…). Compare the SHA-256 with the original's to be sure nothing is missing."));
    body.replaceChildren(dropZone({ multiple: true, onFiles: add, label: "Choose all the parts", hint: "e.g. video.mp4.001, video.mp4.002…" }), res);
  };
  const render = () => (mode === "split" ? renderSplit() : renderJoin());
  render();
  return h("div.stack.narrow", seg([["split", "Split a file"], ["join", "Join parts"]], mode, (v) => { mode = v; ctx.setPref("mode", v); render(); }, "Mode"), body, note(PRIVACY));
}
