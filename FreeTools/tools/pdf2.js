// More file tools: PDF page numbers & watermarks, signing, compressing,
// image extraction and form filling; ZIP archives; subtitle conversion.
// Everything is read and written on this device.
import { h, toast, downloadBlob, fmt, haptic, debounce, pickFiles, confirmDialog } from "../../core/core.js";
import { PDFDoc, buildPDF, parseRanges, Dict, Name, Stream } from "../lib/pdf.js";
import { toWinAnsi, textOps, fillTemplate, stdFont, opacityGS, imageXObject, listImages, decodeImage, readForm, fillForm, zlibDeflate } from "../lib/pdfx.js";
import { makeZip, readZip, entryData, canDeflate } from "../lib/zip.js";
import * as S from "../lib/subs.js";
import { btn as rawBtn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, fmtN, copyBtn, errorBox, card, emptyNote, ic, readBytes, dropZone as rawDrop, downloadAll, baseName, canvasToBlob as rawToBlob, makeCanvas } from "../ui.js";
import { friendlyError } from "../lib/files3.js";
// Buttons and drop zones report failures (a damaged file, a picture too big for this
// browser) in plain words instead of failing silently.
const oops = (e) => { console.warn(e); toast(friendlyError(e)); };
const guard = (fn) => (typeof fn !== "function" ? fn : function (...a) { try { const r = fn.apply(this, a); if (r && typeof r.then === "function") r.then(null, oops); return r; } catch (e) { oops(e); } });
const btn = (i, label, fn, cls, aria) => { const b = rawBtn(i, label, guard(fn), cls); if (!label && aria) { b.setAttribute("aria-label", aria); b.title = aria; } return b; };
const dropZone = (o) => rawDrop({ ...o, onFiles: guard(o.onFiles) });
const canvasToBlob = async (c, type, q) => { const b = await rawToBlob(c, type, q); if (!b) throw new Error("This picture is too big for this browser to save, or the format isn't supported. Try a smaller size."); return b; };

const N = (v) => new Name(v);
const isPdf = (f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
const rootOf = (doc) => doc.resolve(doc.trailer.get("Root"));
const acroOf = (doc) => { const r = rootOf(doc); const a = r instanceof Dict ? doc.resolve(r.get("AcroForm")) : null; return a instanceof Dict ? a : null; };
// Visual (as displayed) size of a page in points.
const visSize = (doc, i) => { const p = doc.pageInfo(i); return p.rotate % 180 ? [p.height, p.width] : [p.width, p.height]; };
const pdfBlob = (bytes) => new Blob([bytes], { type: "application/pdf" });
// Keep --pw (the preview sheet width in px) up to date so text in previews scales with the page.
function trackWidth(ctx, el) {
  if (!("ResizeObserver" in window)) { el.style.setProperty("--pw", "300px"); return; }
  const ro = new ResizeObserver(() => el.style.setProperty("--pw", el.clientWidth + "px"));
  ro.observe(el); ctx.cleanup(() => ro.disconnect());
}
const PRIVACY = "Your PDF is processed on this device and never uploaded.";

// One-PDF picker shared by the PDF tools: shows the file name and page count.
function pdfPicker(ctx, onDoc, { label = "Choose a PDF" } = {}) {
  const info = h("div.small.muted"), err = errorBox();
  const open = async (files) => {
    const f = files.find(isPdf);
    if (!f) { toast("Choose a PDF file."); return; }
    info.textContent = `Reading ${f.name}…`; err.show("");
    try {
      const bytes = await readBytes(f);
      const doc = await PDFDoc.load(bytes);
      doc.name = f.name; doc.size = f.size;
      info.textContent = `${f.name} · ${doc.pages.length} page${doc.pages.length > 1 ? "s" : ""} · ${fmt.bytes(f.size)}`;
      await onDoc(doc);
    } catch (e) { info.textContent = ""; err.show(`${f.name}: ${e.message}`); }
  };
  if (ctx.input?.files) setTimeout(() => open(ctx.input.files), 0);
  return h("div.stack", dropZone({ accept: "application/pdf,.pdf", multiple: false, onFiles: open, label, hint: "or drop it here" }), info, err);
}

/* ============================================ page numbers & watermark */
const POS = [["tl", "Top left"], ["tc", "Top centre"], ["tr", "Top right"], ["bl", "Bottom left"], ["bc", "Bottom centre"], ["br", "Bottom right"]];
export function pdfstamp(ctx) {
  const o = ctx.pref("o", { num: true, pos: "bc", fmt: "Page {n} of {total}", start: 1, size: 10, skipFirst: false, range: "", numColor: "#000000",
    wm: false, wmText: "CONFIDENTIAL", wmSize: 64, wmOpacity: 25, wmColor: "#cc0000", wmAngle: "diag", wmBold: true,
    hdr: "", ftr: "", hfSize: 9, margin: 28 });
  const save = () => ctx.setPref("o", o);
  let doc = null;
  const meta = { title: "", author: "" };
  const sheet = h("div.pdfx-sheet");
  trackWidth(ctx, sheet);
  const status = h("div.small.muted"), err = errorBox(), warn = h("p.warn-text", { hidden: true });
  const work = h("div.stack", { hidden: true });
  const titleIn = input({ "aria-label": "Title", oninput: () => { meta.title = titleIn.value; } }), authorIn = input({ "aria-label": "Author", oninput: () => { meta.author = authorIn.value; } });
  const picker = pdfPicker(ctx, async (d) => {
    doc = d;
    const inf = d.info();
    titleIn.value = meta.title = inf.Title || baseName(d.name);
    authorIn.value = meta.author = inf.Author || "";
    work.hidden = false; preview();
  });
  const opt = (k, ctl) => { ctl.addEventListener("input", () => { const v = ctl.type === "checkbox" ? ctl.checked : ctl.value; o[k] = typeof o[k] === "number" ? Number(v) || 0 : v; save(); preview(); }); return ctl; };
  const sel = (k, opts, label) => select(opts, o[k], (v) => { o[k] = v; save(); preview(); }, { "aria-label": label });
  const tog = (k, label, sub) => toggle(label, o[k], (v) => { o[k] = v; save(); renderOpts(); preview(); }, sub);
  const opts = h("div.stack");
  function renderOpts() {
    opts.replaceChildren(
      card(tog("num", "Page numbers"), o.num ? h("div.stack",
        h("div.grid2", field("Position", sel("pos", POS, "Position")), field("Text", opt("fmt", input({ value: o.fmt, "aria-label": "Number format" })), "{n} = number, {total} = page count")),
        h("div.grid3", field("Start at", opt("start", num({ value: o.start }))), field("Size (pt)", opt("size", num({ value: o.size }))), field("Colour", opt("numColor", h("input.color-in", { type: "color", value: o.numColor })))),
        field("Only these pages (optional)", opt("range", input({ value: o.range, placeholder: "e.g. 2-10 (blank = all)" }))),
        toggle("Skip the first page (cover)", o.skipFirst, (v) => { o.skipFirst = v; save(); preview(); })) : null),
      card(tog("wm", "Watermark"), o.wm ? h("div.stack",
        field("Watermark text", opt("wmText", input({ value: o.wmText }))),
        h("div.grid2", field("Direction", sel("wmAngle", [["diag", "Diagonal"], ["flat", "Straight across"]], "Direction")), field("Colour", opt("wmColor", h("input.color-in", { type: "color", value: o.wmColor })))),
        h("div.grid2", field("Size (pt)", opt("wmSize", num({ value: o.wmSize }))), field(`Opacity`, range(5, 100, 5, o.wmOpacity, (v) => { o.wmOpacity = v; save(); preview(); }, "Opacity"))),
        toggle("Bold", o.wmBold, (v) => { o.wmBold = v; save(); preview(); })) : null),
      card(h("h3", "Header & footer text"), h("div.grid2", field("Header (top centre)", opt("hdr", input({ value: o.hdr, placeholder: "e.g. Draft – {date}" }))), field("Footer (bottom left)", opt("ftr", input({ value: o.ftr, placeholder: "e.g. ACME Ltd" })))),
        h("div.grid2", field("Size (pt)", opt("hfSize", num({ value: o.hfSize }))), field("Margin from edge (pt)", opt("margin", num({ value: o.margin })))),
        h("p.small.muted", "{date} inserts today's date, {n} and {total} work here too.")),
      card(h("h3", "Document details"), h("div.grid2", field("Title", titleIn), field("Author", authorIn))));
  }
  const numbered = () => {
    if (!doc) return [];
    let idx = doc.pages.map((_, i) => i);
    if (o.range.trim()) idx = [...new Set(parseRanges(o.range, doc.pages.length))].sort((a, b) => a - b);
    if (o.skipFirst) idx = idx.filter((i) => i !== 0);
    return idx;
  };
  const vars = (i, list) => ({ n: list.indexOf(i) >= 0 ? o.start + list.indexOf(i) : i + 1, total: o.start - 1 + list.length, date: new Date().toLocaleDateString() });
  function overlayFor(list) {
    let lossy = false;
    const T = (t) => { if (toWinAnsi(t).lossy) lossy = true; return t; };
    const fn = ({ index, width, height }) => {
      const ops = [], m = o.margin, v = vars(index, list);
      if (o.wm && o.wmText.trim()) {
        const ang = o.wmAngle === "diag" ? (Math.atan2(height, width) * 180) / Math.PI : 0, a = (ang * Math.PI) / 180;
        const x = width / 2 + Math.sin(a) * o.wmSize * 0.35, y = height / 2 - Math.cos(a) * o.wmSize * 0.35;
        ops.push(textOps({ text: T(o.wmText), x, y, size: o.wmSize, font: o.wmBold ? "FTHB" : "FTH", bold: o.wmBold, color: o.wmColor, angle: ang, align: "center", gs: "FTGS" }));
      }
      if (o.num && list.includes(index) && o.fmt.trim()) {
        const t = T(fillTemplate(o.fmt, v)), [vy, hx] = o.pos;
        const x = hx === "l" ? m : hx === "r" ? width - m : width / 2, y = vy === "t" ? height - m - o.size : m;
        ops.push(textOps({ text: t, x, y, size: o.size, color: o.numColor, align: hx === "l" ? "left" : hx === "r" ? "right" : "center" }));
      }
      if (o.hdr.trim()) ops.push(textOps({ text: T(fillTemplate(o.hdr, v)), x: width / 2, y: height - m - o.hfSize, size: o.hfSize, align: "center", color: "#333333" }));
      if (o.ftr.trim()) ops.push(textOps({ text: T(fillTemplate(o.ftr, v)), x: m, y: m, size: o.hfSize, align: "left", color: "#333333" }));
      return ops.length ? { ops: ops.join("\n"), resources: { Font: { FTH: FONT_H, FTHB: FONT_HB }, ExtGState: { FTGS: opacityGS(o.wmOpacity / 100) } } } : null;
    };
    return { fn, lossy: () => lossy };
  }
  function preview() {
    if (!doc) return;
    let list;
    try { list = numbered(); err.show(""); } catch (e) { err.show(e.message); return; }
    const [w, hh] = visSize(doc, 0);
    sheet.style.aspectRatio = `${w} / ${hh}`;
    const pct = (pt, of) => (pt / of) * 100 + "%";
    const v = vars(0, list.length && list[0] === 0 ? list : [0, ...list]);
    const items = [];
    if (o.wm && o.wmText) items.push(h("div.pdfx-wm", { style: { color: o.wmColor, opacity: o.wmOpacity / 100, fontWeight: o.wmBold ? 700 : 400, fontSize: `calc(${o.wmSize / w} * var(--pw))`, transform: `translate(-50%,-50%) rotate(${o.wmAngle === "diag" ? -(Math.atan2(hh, w) * 180) / Math.PI : 0}deg)` } }, o.wmText));
    const showNum = o.num && o.fmt && (list.includes(0) || list.length);
    if (showNum) {
      const [vy, hx] = o.pos;
      items.push(h("div.pdfx-mark", { style: { [vy === "t" ? "top" : "bottom"]: pct(o.margin, hh), ...(hx === "l" ? { left: pct(o.margin, w) } : hx === "r" ? { right: pct(o.margin, w) } : { left: "50%", transform: "translateX(-50%)" }), color: o.numColor, fontSize: `calc(${o.size / w} * var(--pw))` } },
        fillTemplate(o.fmt, list.includes(0) ? v : vars(list[0], list))));
    }
    if (o.hdr) items.push(h("div.pdfx-mark", { style: { top: pct(o.margin, hh), left: "50%", transform: "translateX(-50%)", fontSize: `calc(${o.hfSize / w} * var(--pw))` } }, fillTemplate(o.hdr, v)));
    if (o.ftr) items.push(h("div.pdfx-mark", { style: { bottom: pct(o.margin, hh), left: pct(o.margin, w), fontSize: `calc(${o.hfSize / w} * var(--pw))` } }, fillTemplate(o.ftr, v)));
    sheet.replaceChildren(h("div.pdfx-lines"), ...items);
    status.textContent = `Preview of page 1${showNum && !list.includes(0) ? ` (numbers start on page ${list[0] + 1})` : ""}. ${o.num ? list.length + " pages get a number." : ""}`;
    const allText = [o.num ? o.fmt : "", o.wm ? o.wmText : "", o.hdr, o.ftr].join("");
    warn.hidden = !toWinAnsi(allText).lossy;
    warn.textContent = "Some characters can't be drawn with the built-in PDF font and will show as “?”. Western European letters work.";
  }
  const run = async () => {
    if (!doc) return;
    try {
      const list = numbered();
      const ov = overlayFor(list);
      const bytes = buildPDF(doc.pages.map((_, i) => ({ doc, index: i, overlay: ov.fn })), { title: meta.title, author: meta.author, acroForm: acroOf(doc) ? { doc, value: acroOf(doc) } : null });
      downloadBlob(pdfBlob(bytes), baseName(doc.name) + "-stamped.pdf");
      toast(`Saved ${doc.pages.length} pages (${fmt.bytes(bytes.length)}).`); haptic("success");
    } catch (e) { err.show("Couldn't save: " + e.message); }
  };
  renderOpts();
  work.append(h("div.pdfx-split", h("div.stack", opts), h("div.stack.pdfx-side", sheet, status, warn, err, btn("download", "Save PDF", run, "primary"))));
  return h("div.stack", picker, work, h("p.small.muted", PRIVACY + " Text uses the standard Helvetica font."));
}
const FONT_H = stdFont("Helvetica"), FONT_HB = stdFont("Helvetica-Bold");

/* ============================================================ sign a PDF */
export async function pdfsign(ctx) {
  let doc = null, sigCanvas = null; // trimmed signature canvas
  const o = ctx.pref("o", { mode: "draw", color: "#1a237e", width: 3, typed: "", font: "script", date: true, page: "last", x: 0.55, y: 0.78, w: 0.32 });
  const save = () => ctx.setPref("o", o);
  const savedSig = await ctx.saved.get("pdfsign.sig", null);
  let remember = !!savedSig;
  const err = errorBox(), status = h("div.small.muted");
  // --- drawing pad
  const pad = h("canvas.pdfx-pad", { width: 900, height: 300, "aria-label": "Signature pad: draw with your finger, pen or mouse" });
  const g = pad.getContext("2d");
  let strokes = [], cur = null;
  const redraw = () => {
    g.clearRect(0, 0, pad.width, pad.height);
    g.strokeStyle = "rgba(127,127,127,.35)"; g.lineWidth = 2; g.setLineDash([8, 8]);
    g.beginPath(); g.moveTo(40, 230); g.lineTo(860, 230); g.stroke(); g.setLineDash([]);
    for (const s of strokes) drawStroke(g, s);
  };
  const drawStroke = (c, s, k = 1, dx = 0, dy = 0) => {
    c.strokeStyle = s.color; c.lineWidth = s.width * k * 2; c.lineCap = c.lineJoin = "round";
    c.beginPath();
    s.pts.forEach(([x, y], i) => (i ? c.lineTo((x - dx) * k, (y - dy) * k) : c.moveTo((x - dx) * k, (y - dy) * k)));
    if (s.pts.length === 1) c.lineTo((s.pts[0][0] - dx) * k + 0.1, (s.pts[0][1] - dy) * k);
    c.stroke();
  };
  const pt = (e) => { const r = pad.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * pad.width, ((e.clientY - r.top) / r.height) * pad.height]; };
  pad.addEventListener("pointerdown", (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); cur = { color: o.color, width: o.width, pts: [pt(e)] }; strokes.push(cur); redraw(); });
  pad.addEventListener("pointermove", (e) => { if (!cur) return; cur.pts.push(pt(e)); redraw(); });
  const end = () => { if (cur) { cur = null; makeSig(); } };
  pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end);
  // --- typed
  const FONTS = { script: '"Segoe Script", "Brush Script MT", "Lucida Handwriting", "Snell Roundhand", cursive', hand: '"Ink Free", "Bradley Hand", "Comic Sans MS", cursive', serif: 'Georgia, "Times New Roman", serif' };
  const typedIn = input({ value: o.typed, placeholder: "Type your name", "aria-label": "Your name", oninput: () => { o.typed = typedIn.value; save(); makeSig(); } });
  const typedPrev = h("div.pdfx-typed");
  // Build the trimmed signature canvas from strokes or text.
  function makeSig() {
    let c;
    if (o.mode === "draw") {
      if (!strokes.length) { sigCanvas = savedImg || null; afterSig(); return; }
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const s of strokes) for (const [x, y] of s.pts) { x0 = Math.min(x0, x - s.width * 2); y0 = Math.min(y0, y - s.width * 2); x1 = Math.max(x1, x + s.width * 2); y1 = Math.max(y1, y + s.width * 2); }
      const k = 2; c = makeCanvas((x1 - x0) * k, (y1 - y0) * k);
      const cg = c.getContext("2d");
      for (const s of strokes) drawStroke(cg, s, k, x0, y0);
    } else {
      const t = o.typed.trim();
      typedPrev.textContent = t || "Your name"; typedPrev.style.fontFamily = FONTS[o.font]; typedPrev.style.color = o.color;
      if (!t) { sigCanvas = null; afterSig(); return; }
      const size = 120, m = document.createElement("canvas").getContext("2d");
      m.font = `${size}px ${FONTS[o.font]}`;
      const wdt = m.measureText(t).width;
      c = makeCanvas(wdt + size * 0.5, size * 1.5);
      const cg = c.getContext("2d");
      cg.font = `${size}px ${FONTS[o.font]}`; cg.fillStyle = o.color; cg.textBaseline = "middle";
      cg.fillText(t, size * 0.25, size * 0.75);
    }
    sigCanvas = c; afterSig();
  }
  let savedImg = null;
  if (savedSig) { try { const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = savedSig; }); savedImg = makeCanvas(im.width, im.height); savedImg.getContext("2d").drawImage(im, 0, 0); } catch {} }
  // --- placement
  const sheet = h("div.pdfx-sheet.pdfx-signsheet");
  trackWidth(ctx, sheet);
  const sigImg = h("img.pdfx-sigimg", { alt: "Your signature", draggable: "false" });
  const dateEl = h("div.pdfx-date");
  const pageSel = h("div");
  const afterSig = () => {
    if (sigCanvas) { sigImg.src = sigCanvas.toDataURL("image/png"); sigImg.hidden = false; } else sigImg.hidden = true;
    place();
  };
  const pageIndex = () => !doc ? 0 : o.page === "last" ? doc.pages.length - 1 : o.page === "first" ? 0 : Math.min(doc.pages.length - 1, Math.max(0, (parseInt(o.page) || 1) - 1));
  const dateText = () => new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  function place() {
    if (!doc) return;
    const [w, hh] = visSize(doc, pageIndex());
    sheet.style.aspectRatio = `${w} / ${hh}`;
    const ratio = sigCanvas ? sigCanvas.height / sigCanvas.width : 0.3;
    o.x = Math.min(Math.max(0, o.x), 1 - o.w); o.y = Math.min(Math.max(0, o.y), 0.98);
    sigImg.style.left = o.x * 100 + "%"; sigImg.style.top = o.y * 100 + "%"; sigImg.style.width = o.w * 100 + "%";
    dateEl.hidden = !o.date;
    dateEl.textContent = dateText();
    dateEl.style.left = o.x * 100 + "%";
    dateEl.style.top = `calc(${o.y * 100}% + ${o.w * ratio * (w / hh) * 100}%)`;
    dateEl.style.fontSize = `calc(${10 / w} * var(--pw))`;
    status.textContent = `Page ${pageIndex() + 1} of ${doc.pages.length}. Drag the signature to move it.`;
  }
  // Drag to move.
  let drag = null;
  sigImg.addEventListener("pointerdown", (e) => { e.preventDefault(); sigImg.setPointerCapture(e.pointerId); drag = { sx: e.clientX, sy: e.clientY, x: o.x, y: o.y }; });
  sigImg.addEventListener("pointermove", (e) => { if (!drag) return; const r = sheet.getBoundingClientRect(); o.x = drag.x + (e.clientX - drag.sx) / r.width; o.y = drag.y + (e.clientY - drag.sy) / r.height; place(); });
  sigImg.addEventListener("pointerup", () => { if (drag) { drag = null; save(); } });
  sigImg.tabIndex = 0;
  sigImg.addEventListener("keydown", (e) => { const d = e.shiftKey ? 0.05 : 0.01, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; if (m) { e.preventDefault(); o.x += m[0]; o.y += m[1]; place(); save(); } });
  const presets = [["Bottom right", 0.55, 0.8], ["Bottom left", 0.08, 0.8], ["Bottom centre", 0.34, 0.8], ["Top right", 0.55, 0.06]];
  const sizeR = range(10, 70, 1, Math.round(o.w * 100), (v) => { o.w = v / 100; place(); save(); }, "Signature size");
  sheet.append(h("div.pdfx-lines"), sigImg, dateEl);
  const renderPages = () => {
    if (!doc) return;
    const opts = [["first", "First page"], ["last", "Last page"], ...doc.pages.map((_, i) => [String(i + 1), `Page ${i + 1}`])];
    pageSel.replaceChildren(field("Page", select(opts, o.page, (v) => { o.page = v; save(); place(); })));
  };
  const work = h("div.stack", { hidden: true });
  const picker = pdfPicker(ctx, (d) => { doc = d; work.hidden = false; renderPages(); place(); });
  const drawBox = h("div.stack", pad,
    h("div.row.wrap", select([["#1a237e", "Blue ink"], ["#000000", "Black ink"], ["#b71c1c", "Red ink"]], o.color, (v) => { o.color = v; save(); }, { "aria-label": "Ink colour" }),
      h("label.row.small", "Pen", range(1, 8, 1, o.width, (v) => { o.width = v; save(); }, "Pen width")),
      btn("back", "Undo", () => { strokes.pop(); redraw(); makeSig(); }, "ghost sm"), btn("delete", "Clear", () => { strokes = []; savedImg = null; redraw(); makeSig(); }, "ghost sm")));
  const typeBox = h("div.stack", typedIn, h("div.row.wrap", select([["script", "Script"], ["hand", "Handwriting"], ["serif", "Serif"]], o.font, (v) => { o.font = v; save(); makeSig(); }, { "aria-label": "Style" }),
    select([["#1a237e", "Blue"], ["#000000", "Black"]], o.color, (v) => { o.color = v; save(); makeSig(); }, { "aria-label": "Colour" })), typedPrev);
  const modeBox = h("div");
  const showMode = () => { modeBox.replaceChildren(o.mode === "draw" ? drawBox : typeBox); makeSig(); };
  const run = async () => {
    if (!doc) return;
    if (!sigCanvas) { toast("Draw or type your signature first."); return; }
    try {
      const sg = sigCanvas.getContext("2d").getImageData(0, 0, sigCanvas.width, sigCanvas.height);
      const xo = await imageXObject(sg.data, sigCanvas.width, sigCanvas.height);
      const target = pageIndex();
      const overlay = ({ index, width, height }) => {
        if (index !== target) return null;
        const wPt = o.w * width, hPt = wPt * (sigCanvas.height / sigCanvas.width);
        const x = o.x * width, y = height - o.y * height - hPt;
        let ops = `q ${wPt.toFixed(2)} 0 0 ${hPt.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /FTSig Do Q`;
        if (o.date) ops += "\n" + textOps({ text: dateText(), x, y: y - 12, size: 10, color: "#333333" });
        return { ops, resources: { XObject: { FTSig: xo }, Font: { FTH: FONT_H } } };
      };
      const bytes = buildPDF(doc.pages.map((_, i) => ({ doc, index: i, overlay })), { title: doc.info().Title, author: doc.info().Author, acroForm: acroOf(doc) ? { doc, value: acroOf(doc) } : null });
      downloadBlob(pdfBlob(bytes), baseName(doc.name) + "-signed.pdf");
      if (remember) await ctx.saved.set("pdfsign.sig", sigCanvas.toDataURL("image/png"));
      toast("Signed PDF saved."); haptic("success");
    } catch (e) { err.show("Couldn't sign: " + e.message); }
  };
  work.append(
    card(h("h3", "1. Your signature"), seg([["draw", "Draw"], ["type", "Type"]], o.mode, (m) => { o.mode = m; save(); showMode(); }, "Signature type"), modeBox,
      toggle("Remember my signature on this device", remember, async (v) => { remember = v; if (!v) { await ctx.saved.set("pdfsign.sig", null); toast("Saved signature removed.", { ms: 1500 }); } }, "Kept only in this browser. Turn off to forget it.")),
    card(h("h3", "2. Place it"), h("div.pdfx-split",
      h("div.stack", pageSel, field("Size", sizeR),
        h("div.chips.wrap-chips", presets.map(([l, x, y]) => h("button.chip", { type: "button", onclick: () => { o.x = x; o.y = y; place(); save(); } }, l))),
        toggle("Add today's date under it", o.date, (v) => { o.date = v; save(); place(); }), status),
      h("div.pdfx-side", sheet))),
    err, h("div.row.wrap", btn("download", "Save signed PDF", run, "primary")));
  redraw(); showMode();
  return h("div.stack", picker, work,
    h("p.small.muted", "This adds a picture of your signature, like signing a printout. It isn't a certificate-based digital signature. " + PRIVACY));
}

/* ========================================================= compress PDF */
export function pdfcompress(ctx) {
  const o = ctx.pref("o", { quality: 70, maxDim: 1600 });
  const save = () => ctx.setPref("o", o);
  let doc = null, result = null;
  const status = h("div.small.muted"), err = errorBox(), out = h("div.stack"), prog = h("progress", { max: 1, value: 0, hidden: true });
  const ql = h("span", `JPEG quality: ${o.quality}%`);
  const run = async () => {
    if (!doc) return;
    goBtn.disabled = true; prog.hidden = false; err.show(""); out.replaceChildren();
    try {
      // Re-load so a second run starts from the original file.
      const d = await PDFDoc.load(doc.bytes); d.name = doc.name;
      const imgs = await listImages(d);
      const rows = [];
      let saved = 0, done = 0;
      for (const im of imgs) {
        prog.value = imgs.length ? done++ / imgs.length * 0.9 : 0;
        status.textContent = `Image ${done} of ${imgs.length}…`;
        const r = await recompress(d, im, o).catch((e) => ({ skip: e.message }));
        if (r.bytes) saved += r.before - r.after;
        rows.push([`#${im.num}`, `${im.info.width}×${im.info.height}${r.w ? ` → ${r.w}×${r.h}` : ""}`, fmt.bytes(im.info.bytes), r.bytes ? fmt.bytes(r.after) : "—", r.skip || (r.bytes ? `−${Math.round((1 - r.after / r.before) * 100)}%` : "kept")]);
      }
      status.textContent = "Compressing other data…";
      let streams = 0;
      for (const [num, st] of d.objects) {
        if (!(st instanceof Stream) || st.dict.get("Filter") || st.data.length < 256) continue;
        const t = d.resolve(st.dict.get("Type"));
        if (t instanceof Name && (t.v === "XRef" || t.v === "ObjStm")) continue;
        const z = await zlibDeflate(st.data);
        if (z.length < st.data.length * 0.95) { const nd = new Dict(st.dict.m); nd.set("Filter", N("FlateDecode")); nd.delete("DecodeParms"); d.objects.set(num, new Stream(nd, z)); streams++; }
      }
      const bytes = buildPDF(d.pages.map((_, i) => ({ doc: d, index: i })), { title: d.info().Title, author: d.info().Author, acroForm: acroOf(d) ? { doc: d, value: acroOf(d) } : null });
      prog.value = 1;
      result = bytes;
      const smaller = bytes.length < doc.size;
      out.replaceChildren(kvList([kv("Before", fmt.bytes(doc.size)), kv("After", fmt.bytes(bytes.length), { big: true }), kv("Change", smaller ? `−${Math.round((1 - bytes.length / doc.size) * 100)}%` : `+${Math.round((bytes.length / doc.size - 1) * 100)}%`),
          kv("Images", `${imgs.length} found · ${rows.filter((r) => r[4].startsWith("−")).length} made smaller`), kv("Other streams compressed", String(streams))]),
        smaller ? btn("download", "Download smaller PDF", () => downloadBlob(pdfBlob(result), baseName(doc.name) + "-compressed.pdf"), "primary")
          : h("div.stack", h("p.warn-text", "This PDF is already about as small as these settings can make it. Try a lower quality or a smaller image size."), btn("download", "Download anyway", () => downloadBlob(pdfBlob(result), baseName(doc.name) + "-compressed.pdf"), "ghost")),
        rows.length ? h("details", h("summary", `Image details (${rows.length})`), tableOf([["Image", "Pixels", "Before", "After", "Result"], ...rows])) : null);
      status.textContent = ""; haptic("success");
    } catch (e) { err.show("Couldn't compress: " + e.message); status.textContent = ""; }
    goBtn.disabled = false; prog.hidden = true;
  };
  const goBtn = btn("check", "Compress", run, "primary");
  const work = h("div.stack", { hidden: true },
    h("div.grid2",
      h("label.field", ql, range(30, 95, 5, o.quality, (v) => { o.quality = v; ql.textContent = `JPEG quality: ${v}%`; save(); }, "JPEG quality")),
      field("Largest image size", select([[0, "Keep full size"], [2400, "2400 px (print)"], [1600, "1600 px (screen)"], [1200, "1200 px"], [800, "800 px (smallest)"]], o.maxDim, (v) => { o.maxDim = Number(v); save(); }))),
    h("div.row.wrap", goBtn, prog), status, err, out);
  const picker = pdfPicker(ctx, (d) => { doc = d; work.hidden = false; out.replaceChildren(); result = null; });
  return h("div.stack", picker, work,
    h("p.small.muted", "Shrinks photos and scans inside the PDF; text and vector drawings stay sharp. Bookmarks and links between pages may be lost. " + PRIVACY));
}
const tableOf = (rows) => h("div.table-wrap", h("table.tbl", h("thead", h("tr", rows[0].map((c) => h("th", c)))), h("tbody", rows.slice(1).map((r) => h("tr", r.map((c) => h("td", c)))))));
// Re-encode one image as a JPEG if that makes it smaller. Returns { bytes, before, after, w, h } or { skip }.
async function recompress(d, im, o) {
  const { info, stream } = im;
  if (info.colorKey) return { skip: "colour-key mask" };
  if (info.cs.kind === "cmyk") return { skip: "CMYK" };
  if (info.kind !== "jpeg" && info.kind !== "raw") return { skip: info.reason || info.kind.toUpperCase() };
  if (info.decode && info.kind === "jpeg") return { skip: "inverted" };
  const sm = d.resolve(stream.dict.get("SMask"));
  if (sm instanceof Stream && sm.dict.get("Matte")) return { skip: "matted mask" };
  if (info.width * info.height < 2500) return { skip: "tiny" };
  let src;
  if (info.kind === "jpeg") src = await createImageBitmap(new Blob([stream.data], { type: "image/jpeg" }));
  else {
    const px = await decodeImage(d, stream, info);
    for (let i = 3; i < px.rgba.length; i += 4) px.rgba[i] = 255;
    src = makeCanvas(px.width, px.height);
    src.getContext("2d").putImageData(new ImageData(px.rgba, px.width, px.height), 0, 0);
  }
  const s = o.maxDim ? Math.min(1, o.maxDim / Math.max(src.width, src.height)) : 1;
  const c = makeCanvas(src.width * s, src.height * s), g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, c.width, c.height);
  src.close && src.close();
  const jpg = new Uint8Array(await (await canvasToBlob(c, "image/jpeg", o.quality / 100)).arrayBuffer());
  const before = stream.data.length;
  if (jpg.length >= before * 0.95) return { skip: "already small" };
  const nd = new Dict(stream.dict.m);
  for (const k of ["DecodeParms", "Decode", "Length", "Intent"]) nd.delete(k);
  nd.set("Width", c.width); nd.set("Height", c.height); nd.set("Filter", N("DCTDecode")); nd.set("ColorSpace", N("DeviceRGB")); nd.set("BitsPerComponent", 8);
  d.objects.set(im.num, new Stream(nd, jpg));
  return { bytes: jpg, before, after: jpg.length, w: c.width, h: c.height };
}

/* ====================================================== extract images */
export function pdfimages(ctx) {
  let found = [];
  const grid = h("div.pdfx-imgs"), status = h("div.small.muted"), err = errorBox(), skipped = h("div");
  const actions = h("div.row.wrap", { hidden: true });
  const urls = [];
  ctx.cleanup(() => urls.forEach((u) => URL.revokeObjectURL(u)));
  const picker = pdfPicker(ctx, async (doc) => {
    grid.replaceChildren(); skipped.replaceChildren(); found = []; actions.hidden = true;
    const imgs = await listImages(doc);
    if (!imgs.length) { status.textContent = "No images found in this PDF (scanned pages are sometimes drawn differently)."; return; }
    const skip = [];
    let i = 0;
    for (const im of imgs.slice(0, 500)) {
      status.textContent = `Extracting image ${++i} of ${imgs.length}…`;
      const pages = im.pages.length ? `page${im.pages.length > 1 ? "s" : ""} ${im.pages.slice(0, 5).join(", ")}${im.pages.length > 5 ? "…" : ""}` : "unused";
      const base = `${baseName(doc.name)}-p${im.pages[0] || 0}-${im.num}`;
      try {
        let blob, name;
        if (im.info.kind === "jpeg") { blob = new Blob([im.stream.data], { type: "image/jpeg" }); name = base + ".jpg"; }
        else if (im.info.kind === "jpx") { blob = new Blob([im.stream.data], { type: "image/jp2" }); name = base + ".jp2"; }
        else if (im.info.kind === "raw") {
          const px = await decodeImage(doc, im.stream, im.info);
          const c = makeCanvas(px.width, px.height);
          c.getContext("2d").putImageData(new ImageData(px.rgba, px.width, px.height), 0, 0);
          blob = await canvasToBlob(c, "image/png"); name = base + ".png";
        } else { skip.push(`#${im.num} (${pages}): ${im.info.reason}`); continue; }
        const url = URL.createObjectURL(blob); urls.push(url);
        const it = { blob, name };
        found.push(it);
        grid.append(h("div.pdfx-img", h("div.pdfx-thumb", im.info.kind === "jpx" ? h("span.small.muted", "JPEG 2000") : h("img", { src: url, alt: name, loading: "lazy" })),
          h("div.small", `${im.info.width}×${im.info.height} · ${fmt.bytes(blob.size)}`), h("div.small.muted", pages),
          btn("download", name.split(".").pop().toUpperCase(), () => downloadBlob(blob, name), "ghost sm")));
      } catch (e) { skip.push(`#${im.num} (${pages}): ${e.message}`); }
    }
    status.textContent = `${found.length} image${found.length === 1 ? "" : "s"} extracted${imgs.length > 500 ? " (first 500 shown)" : ""}.`;
    if (skip.length) skipped.replaceChildren(h("details", h("summary", `${skip.length} couldn't be extracted`), h("ul.small", skip.map((s) => h("li", s))), h("p.small.muted", "Some images use formats only full PDF readers can decode (fax/JBIG2 scans, CMYK special colours…).")));
    actions.hidden = !found.length;
  });
  actions.append(
    btn("download", "Download all as ZIP", async () => {
      try { const z = await makeZip(await Promise.all(found.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) }))), { level: "store" }); downloadBlob(new Blob([z], { type: "application/zip" }), "pdf-images.zip"); }
      catch (e) { err.show(e.message); }
    }, "primary"),
    btn("download", "Download one by one", () => downloadAll(found), "ghost"));
  return h("div.stack", picker, status, err, actions, grid, skipped,
    h("p.small.muted", "Photos are saved exactly as stored in the PDF (no re-compression); other pictures become PNG. To turn whole pages into pictures you need a full PDF reader. " + PRIVACY));
}

/* =========================================================== fill forms */
export function pdfform(ctx) {
  let doc = null, form = null;
  const values = new Map();
  const list = h("div.stack"), err = errorBox(), status = h("div.small.muted");
  const actions = h("div.row.wrap", { hidden: true });
  const picker = pdfPicker(ctx, (d) => {
    doc = d; values.clear(); err.show("");
    form = readForm(d);
    const fillable = form.fields.filter((f) => !["button", "signature", "unknown"].includes(f.type));
    actions.hidden = !fillable.length;
    if (!form.fields.length) {
      list.replaceChildren(h("div.card", h("h3", "No fillable fields"), h("p", form.acroForm && form.acroForm.get("XFA") ? "This is an XFA form (made with Adobe LiveCycle). Only Adobe Reader can fill those." : "This PDF has no form fields. To write on it, use Sign a PDF or PDF page numbers & watermark."),
        h("div.row.wrap", h("a.btn.ghost.sm", { href: "#/pdfsign" }, "Sign a PDF"), h("a.btn.ghost.sm", { href: "#/pdfstamp" }, "Add text"))));
      status.textContent = ""; return;
    }
    status.textContent = `${fillable.length} fillable field${fillable.length === 1 ? "" : "s"}${form.acroForm.get("XFA") ? " · this form also has XFA data, which is removed so other readers show your values" : ""}.`;
    list.replaceChildren(...form.fields.map((f) => fieldRow(f)));
  });
  const label = (f) => f.name.split(".").pop().replace(/[_]+/g, " ") + (f.readOnly ? " (read-only)" : "");
  function fieldRow(f) {
    const set = (v) => values.set(f.name, v);
    const sub = f.name.includes(".") ? h("small.muted", f.name) : null;
    if (f.type === "text") {
      const el = (f.multiline ? textarea : input)({ rows: 3, maxlength: f.maxLen || undefined, disabled: f.readOnly, "aria-label": label(f), oninput: () => set(el.value) });
      el.value = f.value;
      return field(label(f), el, f.name.includes(".") ? f.name : undefined);
    }
    if (f.type === "checkbox") { const on = f.value && f.value !== "Off"; return h("div", toggle(label(f), on, (v) => set(v)), sub); }
    if (f.type === "radio") return field(label(f), select([["Off", "(none)"], ...f.onStates.map((s) => [s, s])], f.value || "Off", (v) => set(v === "Off" ? "" : v), { disabled: f.readOnly }));
    if (f.type === "choice") {
      const opts = f.options.length ? f.options.map((x) => [x.value, x.label || x.value]) : [[f.value, f.value]];
      if (f.value && !opts.some(([v]) => v === f.value)) opts.unshift([f.value, f.value]);
      return field(label(f), select([["", "(none)"], ...opts], f.value, (v) => set(v), { disabled: f.readOnly }));
    }
    return h("div.small.muted", `${label(f)}: ${f.type === "signature" ? "signature field (use Sign a PDF)" : f.type === "button" ? "button" : "not supported"}`);
  }
  actions.append(btn("download", "Save filled PDF", () => {
    if (!doc) return;
    try {
      const af = fillForm(doc, form, values);
      const bytes = buildPDF(doc.pages.map((_, i) => ({ doc, index: i })), { title: doc.info().Title, author: doc.info().Author, acroForm: { doc, value: af } });
      downloadBlob(pdfBlob(bytes), baseName(doc.name) + "-filled.pdf");
      toast("Filled PDF saved. Open it to check the values."); haptic("success");
    } catch (e) { err.show("Couldn't save: " + e.message); }
  }, "primary"));
  return h("div.stack.narrow", picker, status, list, err, actions,
    h("p.small.muted", "Values are written into the form so any PDF reader can show and change them. Some readers redraw the fields when opening the file. " + PRIVACY));
}

/* ================================================================= ZIP */
export function zip(ctx) {
  let mode = ctx.pref("mode", "create");
  const body = h("div.stack");
  const show = () => { ctx.setPref("mode", mode); body.replaceChildren(mode === "create" ? zipCreate(ctx) : zipOpen(ctx)); };
  if (ctx.input?.files?.some((f) => /\.zip$/i.test(f.name))) mode = "open";
  show();
  return h("div.stack", seg([["create", "Make a ZIP"], ["open", "Open a ZIP"]], mode, (m) => { mode = m; show(); }, "Mode"), body,
    h("p.small.muted", "Archives are made and opened on this device; nothing is uploaded. Password-protected ZIPs and archives over 4 GB aren't supported."));
}
function zipCreate(ctx) {
  let files = [];
  let level = ctx.pref("level", canDeflate() ? "deflate" : "store");
  const list = h("div.list.pdfx-zlist"), sum = h("div.small.muted"), err = errorBox(), prog = h("progress", { max: 1, value: 0, hidden: true });
  const name = input({ value: "archive.zip", "aria-label": "Archive name" });
  const add = (fs) => {
    for (const f of fs) files.push({ path: f.webkitRelativePath || f.name, file: f });
    render();
  };
  const render = () => {
    list.replaceChildren(...files.slice(0, 300).map((it, i) => h("div.item", h("div.meta", h("div.title", it.path), h("div.sub", fmt.bytes(it.file.size))),
      h("button.icon-btn.sm", { type: "button", "aria-label": "Remove " + it.path, html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>', onclick: () => { files.splice(i, 1); render(); } }))));
    if (files.length > 300) list.append(h("div.item", h("div.meta", h("div.sub", `…and ${files.length - 300} more`))));
    const total = files.reduce((a, f) => a + f.file.size, 0);
    sum.textContent = files.length ? `${files.length} file${files.length > 1 ? "s" : ""} · ${fmt.bytes(total)}` : "";
    makeBtn.disabled = !files.length; list.hidden = !files.length;
  };
  const make = async () => {
    const total = files.reduce((a, f) => a + f.file.size, 0);
    if (total > 2e9) { err.show("That's over 2 GB, more than a browser can hold in memory at once. Make a few smaller archives."); return; }
    makeBtn.disabled = true; prog.hidden = false; err.show("");
    try {
      const entries = [];
      for (const f of files) entries.push({ name: f.path, data: await readBytes(f.file), date: f.file.lastModified ? new Date(f.file.lastModified) : new Date() });
      const z = await makeZip(entries, { level, onProgress: (i, n) => { prog.value = i / n; } });
      let nm = name.value.trim() || "archive.zip"; if (!/\.zip$/i.test(nm)) nm += ".zip";
      downloadBlob(new Blob([z], { type: "application/zip" }), nm);
      sum.textContent = `Saved ${nm}: ${fmt.bytes(total)} → ${fmt.bytes(z.length)} (${total ? Math.round((z.length / total) * 100) : 100}% of the original)`;
      haptic("success");
    } catch (e) { err.show("Couldn't make the ZIP: " + e.message); }
    makeBtn.disabled = false; prog.hidden = true;
  };
  const makeBtn = btn("download", "Make ZIP", make, "primary");
  render();
  return h("div.stack",
    dropZone({ onFiles: add, label: "Add files", hint: "or drop them here" }),
    h("div.row.wrap", btn("folder", "Add a folder", async () => add(await pickFiles({ directory: true })), "ghost sm"), files.length ? null : null,
      btn("delete", "Clear", () => { files = []; render(); }, "ghost sm")),
    list, sum,
    h("div.grid2", field("Archive name", name), field("Compression", select([["deflate", canDeflate() ? "Compressed (smaller)" : "Compressed (not available here)"], ["store", "Stored (fastest, no compression)"]], level, (v) => { level = v; ctx.setPref("level", v); }))),
    h("div.row.wrap", makeBtn, prog), err);
}
function zipOpen(ctx) {
  let bytes = null, entries = [], zname = "";
  const sel = new Set();
  const tree = h("div.list.pdfx-zlist"), info = h("div.small.muted"), err = errorBox(), preview = h("div.pdfx-zprev", { hidden: true });
  const actions = h("div.row.wrap", { hidden: true });
  let prevUrl = null;
  ctx.cleanup(() => prevUrl && URL.revokeObjectURL(prevUrl));
  const open = async (fs) => {
    const f = fs[0]; if (!f) return;
    err.show(""); preview.hidden = true; sel.clear();
    try {
      bytes = await readBytes(f); zname = f.name;
      entries = readZip(bytes).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const filesOnly = entries.filter((e) => !e.dir);
      const total = filesOnly.reduce((a, e) => a + e.size, 0);
      info.textContent = `${f.name} · ${filesOnly.length} file${filesOnly.length === 1 ? "" : "s"} · ${fmt.bytes(f.size)} packed, ${fmt.bytes(total)} unpacked${entries.some((e) => e.encrypted) ? " · some files are password-protected" : ""}`;
      render(); actions.hidden = !filesOnly.length;
    } catch (e) { err.show(e.message); entries = []; render(); actions.hidden = true; info.textContent = ""; }
  };
  const fileName = (e) => e.name.split("/").filter(Boolean).pop();
  const dataOf = async (e) => entryData(bytes, e);
  const mime = (n) => ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp", avif: "image/avif", pdf: "application/pdf", txt: "text/plain", json: "application/json" })[n.split(".").pop().toLowerCase()] || "application/octet-stream";
  const isText = (n) => /\.(txt|md|csv|tsv|json|xml|html?|css|js|mjs|ts|py|java|c|h|cpp|rs|go|rb|sh|bat|ini|cfg|conf|yml|yaml|toml|log|srt|vtt|svg|gitignore)$/i.test(n) || !/\.[^./]+$/.test(n);
  const isImg = (n) => /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(n);
  const showPreview = async (e) => {
    try {
      const d = await dataOf(e);
      if (prevUrl) { URL.revokeObjectURL(prevUrl); prevUrl = null; }
      if (isImg(e.name)) { prevUrl = URL.createObjectURL(new Blob([d], { type: mime(e.name) })); preview.replaceChildren(h("div.small.muted", e.name), h("img", { src: prevUrl, alt: e.name })); }
      else preview.replaceChildren(h("div.small.muted", e.name + (d.length > 200000 ? " (first 200 KB)" : "")), h("pre.code", new TextDecoder().decode(d.subarray(0, 200000))));
      preview.hidden = false; preview.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } catch (x) { toast(x.message); }
  };
  const render = () => {
    tree.replaceChildren(...entries.slice(0, 2000).map((e) => {
      const depth = e.name.replace(/\/$/, "").split("/").length - 1;
      if (e.dir) return h("div.item.pdfx-zdir", { style: { paddingLeft: 12 + depth * 16 + "px" } }, ic("folder"), h("div.meta", h("div.title", fileName(e) + "/")));
      const cb = h("input", { type: "checkbox", "aria-label": "Select " + e.name, checked: sel.has(e), onchange: () => { cb.checked ? sel.add(e) : sel.delete(e); selInfo(); } });
      return h("div.item", { style: { paddingLeft: 12 + depth * 16 + "px" } }, cb,
        h("div.meta", h("div.title", (e.encrypted ? "🔒 " : "") + fileName(e)), h("div.sub", `${fmt.bytes(e.size)}${e.size ? ` · ${e.method === 0 ? "stored" : Math.round((e.csize / e.size) * 100) + "%"}` : ""} · ${e.date.toLocaleDateString()}`)),
        (isText(e.name) || isImg(e.name)) && !e.encrypted ? btn("search", "", () => showPreview(e), "ghost sm", "Preview " + e.name) : null,
        btn("download", "", async () => { try { downloadBlob(new Blob([await dataOf(e)], { type: mime(e.name) }), fileName(e)); } catch (x) { toast(x.message); } }, "ghost sm", "Download " + e.name));
    }));
    if (entries.length > 2000) tree.append(h("div.item", h("div.meta", h("div.sub", `…and ${entries.length - 2000} more (use Extract all)`))));
    tree.hidden = !entries.length;
    selInfo();
  };
  const selCount = h("span.small.muted");
  const selInfo = () => { selCount.textContent = sel.size ? `${sel.size} selected` : ""; };
  const pick = () => (sel.size ? [...sel] : entries.filter((e) => !e.dir));
  // Everything is unpacked in memory at once: refuse more than 2 GB in one go (each entry is also capped at its declared size).
  const tooMuch = (list) => { const total = list.reduce((a, e) => a + (e.size || 0), 0); if (total <= 2 ** 31) return false; err.show(`Those files unpack to ${fmt.bytes(total)}: too much to handle at once here. Tick fewer files.`); return true; };
  actions.append(
    btn("download", "Extract all (or selected)", async () => {
      const list = pick();
      if (tooMuch(list)) return;
      if (list.length > 30 && !(await confirmDialog(`Download ${list.length} files?`, "They download one by one. Ticking files and using “Selected → new ZIP” may be easier.", "Download"))) return;
      try { await downloadAll(await Promise.all(list.map(async (e) => ({ blob: new Blob([await dataOf(e)], { type: mime(e.name) }), name: fileName(e) })))); } catch (x) { err.show(x.message); }
    }, "primary"),
    btn("file", "Selected → new ZIP", async () => {
      if (!sel.size) { toast("Tick some files first."); return; }
      if (tooMuch([...sel])) return;
      try { const z = await makeZip(await Promise.all([...sel].map(async (e) => ({ name: e.name, data: await dataOf(e), date: e.date })))); downloadBlob(new Blob([z], { type: "application/zip" }), baseName(zname) + "-selection.zip"); } catch (x) { err.show(x.message); }
    }, "ghost"),
    btn("check", "Select all", () => { const all = entries.filter((e) => !e.dir); if (sel.size === all.length) sel.clear(); else all.forEach((e) => sel.add(e)); render(); }, "ghost sm"), selCount);
  if (ctx.input?.files) { const z = ctx.input.files.filter((f) => /\.zip$/i.test(f.name)); if (z.length) setTimeout(() => open(z), 0); }
  return h("div.stack", dropZone({ accept: ".zip,application/zip", multiple: false, onFiles: open, label: "Open a ZIP file", hint: "or drop it here" }), info, err, actions, tree, preview);
}

/* =========================================================== subtitles */
export function subtitles(ctx) {
  const o = ctx.pref("o", { out: "srt", shift: "0", from: "1", to: "1", strip: false, tidy: false, syncOn: false, a1: "1", b1: "", a2: "", b2: "" });
  const save = () => ctx.setPref("o", o);
  const src = textarea({ rows: 10, class: "input ta mono", "aria-label": "Subtitles in", placeholder: "Paste SRT or WebVTT subtitles" });
  src.value = (ctx.input && ctx.input.text) || ctx.pref("src", "1\n00:00:01,000 --> 00:00:03,500\nHello! These are sample subtitles.\n\n2\n00:00:04,000 --> 00:00:06,000\n<i>Paste your own or open a file.</i>\n");
  const out = textarea({ rows: 10, class: "input ta mono", readonly: true, "aria-label": "Converted subtitles" });
  const info = h("div.small.muted"), err = errorBox();
  let fileBase = "subtitles";
  const shiftParse = (s) => { s = String(s).trim(); if (!s) return 0; const neg = s.startsWith("-"); s = s.replace(/^[-+]/, ""); const ms = /[:]/.test(s) ? S.parseTime(s) : Math.round(parseFloat(s.replace(",", ".")) * 1000); return Number.isFinite(ms) ? (neg ? -ms : ms) : NaN; };
  const run = () => {
    ctx.setPref("src", src.value.length < 300000 ? src.value : ""); save();
    const p = S.parseSubs(src.value);
    if (!p.cues.length) { out.value = ""; info.textContent = ""; err.show(src.value.trim() ? "No subtitle cues found. Each cue needs a line like 00:00:01,000 --> 00:00:03,000." : ""); return; }
    err.show("");
    let cues = p.cues;
    const sh = shiftParse(o.shift);
    if (!Number.isFinite(sh)) { err.show("Shift: type seconds like 2.5 or -1.25, or a time like 00:00:02,500."); return; }
    if (sh) cues = S.shift(cues, sh);
    const f1 = parseFloat(o.from), f2 = parseFloat(o.to);
    // "1" is the "—" (not set) choice: only stretch when both frame rates are chosen.
    if (f1 > 1 && f2 > 1 && f1 !== f2) cues = S.stretch(cues, f1 / f2);
    if (o.syncOn) {
      const i1 = parseInt(o.a1) - 1, i2 = parseInt(o.a2) - 1, t1 = S.parseTime(o.b1), t2 = S.parseTime(o.b2);
      if (cues[i1] && Number.isFinite(t1)) cues = cues[i2] && Number.isFinite(t2) && i2 !== i1 ? S.sync(cues, cues[i1].start, t1, cues[i2].start, t2) : S.shift(cues, t1 - cues[i1].start);
    }
    if (o.strip) cues = S.stripAll(cues);
    if (o.tidy) cues = S.tidy(cues);
    out.value = o.out === "vtt" ? S.toVTT(cues, p.format === "vtt" ? p.header : "WEBVTT") : o.out === "txt" ? S.toText(cues) : S.toSRT(cues);
    const last = cues[cues.length - 1];
    info.textContent = `${p.cues.length} cue${p.cues.length === 1 ? "" : "s"} read as ${p.format.toUpperCase()} · runs ${S.formatTime(cues[0].start, { sep: "." })} → ${S.formatTime(last.end, { sep: "." })}`;
  };
  const deb = debounce(run, 200);
  src.oninput = deb;
  const fld = (k, label, attrs = {}) => field(label, input({ value: o[k], ...attrs, oninput: (e) => { o[k] = e.target.value; deb(); } }));
  const fps = [["1", "—"], ["23.976", "23.976"], ["24", "24"], ["25", "25"], ["29.97", "29.97"], ["30", "30"], ["50", "50"], ["59.94", "59.94"], ["60", "60"]];
  const syncBox = h("div.grid2", fld("a1", "Cue number", { inputmode: "numeric" }), fld("b1", "…should start at", { placeholder: "00:01:02,500" }), fld("a2", "Second cue number (optional)", { inputmode: "numeric" }), fld("b2", "…should start at", { placeholder: "01:20:00,000" }));
  syncBox.hidden = !o.syncOn;
  run();
  return h("div.stack",
    h("div.row.wrap", btn("upload", "Open file", async () => { const [f] = await pickFiles({ accept: ".srt,.vtt,.txt,text/vtt", multiple: false }); if (f) { fileBase = baseName(f.name); src.value = await f.text(); run(); } }, "ghost sm"),
      h("span.small.muted", "SRT or WebVTT")),
    src, info, err,
    card(h("h3", "Timing"),
      fld("shift", "Shift all by (seconds, − for earlier)", { inputmode: "decimal", placeholder: "e.g. 2.5 or -1.2" }),
      h("div.grid2", field("Frame rate: subtitles made for", select(fps, o.from, (v) => { o.from = v; run(); })), field("…video plays at", select(fps, o.to, (v) => { o.to = v; run(); }))),
      toggle("Sync to the video using cue times", o.syncOn, (v) => { o.syncOn = v; syncBox.hidden = !v; run(); }, "Set when one or two lines should appear; everything in between is stretched to fit."), syncBox),
    h("div.row.wrap", toggle("Remove formatting tags", o.strip, (v) => { o.strip = v; run(); }), toggle("Fix overlaps & sort", o.tidy, (v) => { o.tidy = v; run(); })),
    h("div.row.wrap", seg([["srt", "SRT"], ["vtt", "WebVTT"], ["txt", "Plain text"]], o.out, (v) => { o.out = v; run(); }, "Output format")),
    out,
    h("div.row.wrap", copyBtn(() => out.value, "Copy", "primary"),
      btn("download", "Download", () => downloadBlob(new Blob([out.value], { type: o.out === "vtt" ? "text/vtt" : "text/plain" }), `${fileBase}.${o.out}`), "ghost")),
    h("p.small.muted", "Everything happens on this device. Numbers are renumbered from 1 when saving as SRT."));
}
