// File tools: image converter, images → PDF, PDF pages, EXIF viewer/remover,
// file hashes, CSV viewer and CSV ⇄ JSON. Files are processed on this device.
import { h, toast, downloadBlob, fmt, haptic, debounce, pickFiles } from "../../core/core.js";
import { PDFDoc, buildPDF, imagesToPDF, parseRanges, PAGE_SIZES } from "../lib/pdf.js";
import { readExif, stripMetadata, describeTag, detectType, SENSITIVE } from "../lib/exif.js";
import { md5Stream } from "../lib/md5.js";
import { parseCSV, toCSV, csvToJSON, jsonToCSV, detectDelimiter } from "../lib/text.js";
import { btn as rawBtn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, fmtN, copyText, copyBtn, errorBox, card, emptyNote, ic, readBytes, dropZone as rawDrop, downloadAll, baseName } from "../ui.js";
import { friendlyError } from "../lib/files3.js";
import { fitCanvasSize } from "../lib/image3.js";
// Buttons and drop zones report failures (a damaged file, a picture too big for this
// browser) in plain words instead of failing silently.
const oops = (e) => { console.warn(e); toast(friendlyError(e)); };
const guard = (fn) => (typeof fn !== "function" ? fn : function (...a) { try { const r = fn.apply(this, a); if (r && typeof r.then === "function") r.then(null, oops); return r; } catch (e) { oops(e); } });
const btn = (i, label, fn, cls, aria) => { const b = rawBtn(i, label, guard(fn), cls); if (!label && aria) { b.setAttribute("aria-label", aria); b.title = aria; } return b; };
const dropZone = (o) => rawDrop({ ...o, onFiles: guard(o.onFiles) });

const icoBtn = (path, label, onclick, cls = "") => h("button.icon-btn.sm" + (cls ? "." + cls : ""), { type: "button", "aria-label": label, title: label, onclick, html: `<svg viewBox="0 0 24 24"><path d="${path}"/></svg>` });
const P_X = "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z";
const P_UP = "M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z", P_DOWN = "M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z";
const P_LEFT = "M15.41 16.59 10.83 12l4.58-4.59L14 6l-6 6 6 6z", P_RIGHT = "M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z";
const P_ROT_L = "M7.11 8.53 5.7 7.11C4.8 8.27 4.24 9.61 4.07 11h2.02c.14-.87.49-1.72 1.02-2.47zM6.09 13H4.07c.17 1.39.72 2.73 1.62 3.89l1.41-1.42c-.52-.75-.87-1.59-1.01-2.47zm1.01 5.32c1.16.9 2.51 1.44 3.9 1.61V17.9c-.87-.15-1.71-.49-2.46-1.03L7.1 18.32zM13 4.07V1L8.45 5.55 13 10V6.09c2.84.48 5 2.94 5 5.91s-2.16 5.43-5 5.91v2.02c3.95-.49 7-3.85 7-7.93s-3.05-7.44-7-7.93z";
const P_ROT_R = "M15.55 5.55 11 1v3.07C7.06 4.56 4 7.92 4 12s3.05 7.44 7 7.93v-2.02c-2.84-.48-5-2.94-5-5.91s2.16-5.43 5-5.91V10l4.55-4.45zM19.93 11c-.17-1.39-.72-2.73-1.62-3.89l-1.42 1.42c.54.75.88 1.6 1.02 2.47h2.02zM13 17.9v2.02c1.39-.17 2.74-.71 3.9-1.61l-1.44-1.44c-.75.54-1.59.89-2.46 1.03zm3.89-2.42 1.42 1.41c.9-1.16 1.45-2.5 1.62-3.89h-2.02c-.14.87-.48 1.72-1.02 2.48z";

async function loadImage(file) {
  try { return await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch {
    return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error("Can't read this image")); img.src = URL.createObjectURL(file); });
  }
}
const canEncode = (() => { const cache = {}; return (type) => { if (type in cache) return cache[type]; const c = document.createElement("canvas"); c.width = c.height = 1; return (cache[type] = c.toDataURL(type).startsWith("data:" + type)); }; })();
const toBlob = (canvas, type, q) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("This picture is too big for this browser to save, or the format isn't supported. Try a smaller size."))), type, q));

/* ======================================================= image converter */
export function image(ctx) {
  const o = ctx.pref("o", { format: "image/webp", quality: 80, resize: "none", maxW: 1920, maxH: 1920, pct: 50, bg: "#ffffff" });
  let items = [];
  const list = h("div.list.img-list");
  const opts = h("div.stack");
  const summary = h("div.small.muted");
  const save = () => ctx.setPref("o", o);
  const formats = [["keep", "Same as original"], ["image/jpeg", "JPEG"], ["image/png", "PNG"], ["image/webp", "WebP"], ...(canEncode("image/avif") ? [["image/avif", "AVIF"]] : [])].filter(([t]) => t === "keep" || canEncode(t));
  const renderOpts = () => opts.replaceChildren(
    h("div.grid2",
      field("Format", select(formats, o.format, (v) => { o.format = v; save(); renderOpts(); })),
      o.format === "image/png" ? null : (() => { const ql = h("span", `Quality: ${o.quality}%`); return h("label.field", ql, range(10, 100, 1, o.quality, (v) => { o.quality = v; save(); ql.textContent = `Quality: ${v}%`; }, "Quality")); })()),
    field("Resize", select([["none", "Keep size"], ["fit", "Fit inside a box"], ["pct", "Scale by percent"], ["width", "Set width (keep shape)"]], o.resize, (v) => { o.resize = v; save(); renderOpts(); })),
    o.resize === "fit" ? h("div.grid2", field("Max width (px)", num({ value: o.maxW, oninput: (e) => { o.maxW = Math.max(0, parseInt(e.target.value) || 0); save(); } })), field("Max height (px)", num({ value: o.maxH, oninput: (e) => { o.maxH = Math.max(0, parseInt(e.target.value) || 0); save(); } }))) :
      o.resize === "pct" ? field("Percent", num({ value: o.pct, oninput: (e) => { const v = parseFloat(e.target.value); o.pct = v > 0 ? Math.min(1000, v) : 100; save(); } })) :
        o.resize === "width" ? field("Width (px)", num({ value: o.maxW, oninput: (e) => { o.maxW = Math.max(0, parseInt(e.target.value) || 0); save(); } })) : null,
    o.format === "image/jpeg" ? field("Background for transparent areas", h("input.color-in", { type: "color", value: o.bg, oninput: (e) => { o.bg = e.target.value; save(); } })) : null);
  renderOpts();
  const addFiles = async (files) => {
    for (const f of files) {
      if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|gif|bmp|avif|heic|svg)$/i.test(f.name)) { toast(`${f.name} isn't an image.`); continue; }
      const it = { file: f, url: URL.createObjectURL(f), out: null, w: 0, h: 0 };
      items.push(it);
      try { const b = await loadImage(f); it.w = b.width; it.h = b.height; b.close && b.close(); } catch { it.err = "Can't read this image in this browser"; }
    }
    render();
  };
  ctx.cleanup(() => items.forEach((i) => { URL.revokeObjectURL(i.url); i.outUrl && URL.revokeObjectURL(i.outUrl); }));
  function render() {
    list.replaceChildren(...items.map((it, i) => h("div.item",
      h("div.thumb", h("img", { src: it.outUrl || it.url, alt: "" })),
      h("div.meta", h("div.title", it.out ? it.outName : it.file.name),
        h("div.sub", it.err || (it.out ? `${it.ow}×${it.oh} · ${fmt.bytes(it.file.size)} → ${fmt.bytes(it.out.size)} (${it.out.size < it.file.size ? "−" + Math.round((1 - it.out.size / it.file.size) * 100) + "%" : "+" + Math.round((it.out.size / it.file.size - 1) * 100) + "%"})` : `${it.w}×${it.h} · ${fmt.bytes(it.file.size)}`))),
      it.out ? btn("download", "", () => downloadBlob(it.out, it.outName), "ghost sm", "Download " + it.outName) : null,
      icoBtn(P_X, "Remove", () => { URL.revokeObjectURL(it.url); items.splice(i, 1); render(); }))));
    list.hidden = !items.length;
    const done = items.filter((i) => i.out);
    summary.textContent = done.length ? `${done.length} converted: ${fmt.bytes(done.reduce((a, i) => a + i.file.size, 0))} → ${fmt.bytes(done.reduce((a, i) => a + i.out.size, 0))}` : items.length ? `${items.length} image${items.length > 1 ? "s" : ""} ready` : "";
    actions.hidden = !items.length;
  }
  const convertAll = async () => {
    convBtn.disabled = true;
    for (const it of items) {
      if (it.err) continue;
      try {
        const bmp = await loadImage(it.file);
        let w = bmp.width, hh = bmp.height;
        if (o.resize === "fit" && (o.maxW || o.maxH)) { const s = Math.min(1, (o.maxW || Infinity) / w, (o.maxH || Infinity) / hh); w *= s; hh *= s; }
        else if (o.resize === "pct") { w *= o.pct / 100; hh *= o.pct / 100; }
        else if (o.resize === "width" && o.maxW) { hh *= o.maxW / w; w = o.maxW; }
        // Browsers can't make canvases past ~16k px a side or ~67M px: shrink to fit, keeping the shape.
        const fit = fitCanvasSize(Math.max(1, Math.round(w)), Math.max(1, Math.round(hh)));
        w = fit.w; hh = fit.h;
        const type = o.format === "keep" ? (canEncode(it.file.type) ? it.file.type : "image/png") : o.format;
        const c = document.createElement("canvas"); c.width = w; c.height = hh;
        const g = c.getContext("2d");
        if (type === "image/jpeg") { g.fillStyle = o.bg; g.fillRect(0, 0, w, hh); }
        g.imageSmoothingQuality = "high";
        g.drawImage(bmp, 0, 0, w, hh);
        bmp.close && bmp.close();
        const blob = await toBlob(c, type, o.quality / 100);
        if (!blob) throw new Error("This browser can't save that format");
        if (it.outUrl) URL.revokeObjectURL(it.outUrl);
        it.out = blob; it.outUrl = URL.createObjectURL(blob); it.ow = w; it.oh = hh;
        it.outName = baseName(it.file.name) + "." + ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" })[type];
      } catch (e) { it.err = e.message; }
      render();
    }
    convBtn.disabled = false;
    haptic("success");
  };
  const convBtn = btn("check", "Convert", convertAll, "primary");
  const actions = h("div.row.wrap", { hidden: true }, convBtn,
    btn("download", "Download all", () => { const d = items.filter((i) => i.out).map((i) => ({ blob: i.out, name: i.outName })); if (!d.length) toast("Convert first."); else downloadAll(d); }, "ghost"),
    btn("delete", "Clear", () => { items.forEach((i) => URL.revokeObjectURL(i.url)); items = []; render(); }, "ghost sm"));
  if (ctx.input?.files) addFiles(ctx.input.files);
  render();
  return h("div.stack", dropZone({ accept: "image/*", onFiles: addFiles, label: "Add images", hint: "JPEG, PNG, WebP, GIF, AVIF… or drop them here" }), opts, list, summary, actions,
    h("p.small.muted", "Converting also removes hidden photo data (EXIF, GPS)."));
}

/* ========================================================= images → PDF */
export function img2pdf(ctx) {
  let items = [];
  const o = ctx.pref("o", { page: "a4", orientation: "auto", margin: 20, quality: 85 });
  const list = h("div.list.img-list");
  const status = h("div.small.muted");
  const add = async (files) => {
    for (const f of files) { if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name)) { toast(`${f.name} isn't an image.`); continue; } items.push({ file: f, url: URL.createObjectURL(f) }); }
    render();
  };
  ctx.cleanup(() => items.forEach((i) => URL.revokeObjectURL(i.url)));
  const render = () => {
    list.replaceChildren(...items.map((it, i) => h("div.item", h("span.lap-n", String(i + 1)), h("div.thumb", h("img", { src: it.url, alt: "" })), h("div.meta", h("div.title", it.file.name), h("div.sub", fmt.bytes(it.file.size))),
      icoBtn(P_UP, "Move up", () => { if (i) { [items[i - 1], items[i]] = [items[i], items[i - 1]]; render(); } }), icoBtn(P_DOWN, "Move down", () => { if (i < items.length - 1) { [items[i + 1], items[i]] = [items[i], items[i + 1]]; render(); } }),
      icoBtn(P_X, "Remove", () => { URL.revokeObjectURL(it.url); items.splice(i, 1); render(); }))));
    list.hidden = !items.length; makeBtn.disabled = !items.length;
    status.textContent = items.length ? `${items.length} page${items.length > 1 ? "s" : ""}` : "";
  };
  const make = async () => {
    makeBtn.disabled = true;
    try {
      const imgs = [];
      for (const [i, it] of items.entries()) {
        status.textContent = `Preparing page ${i + 1} of ${items.length}…`;
        const bmp = await loadImage(it.file);
        const s = Math.min(1, 2480 / Math.max(bmp.width, bmp.height)); // ~300 dpi on A4
        const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close && bmp.close();
        imgs.push({ jpeg: new Uint8Array(await (await toBlob(c, "image/jpeg", o.quality / 100)).arrayBuffer()), width: c.width, height: c.height });
      }
      const pdf = imagesToPDF(imgs, { page: o.page, orientation: o.orientation, margin: o.page === "fit" ? 0 : o.margin, dpi: o.page === "fit" ? 150 : 96 });
      downloadBlob(new Blob([pdf], { type: "application/pdf" }), (items.length === 1 ? baseName(items[0].file.name) : "images") + ".pdf");
      status.textContent = `Saved a ${items.length}-page PDF (${fmt.bytes(pdf.length)}).`;
      haptic("success");
    } catch (e) { status.textContent = "Couldn't make the PDF: " + e.message; }
    makeBtn.disabled = false;
  };
  const makeBtn = btn("download", "Save PDF", make, "primary");
  if (ctx.input?.files) add(ctx.input.files);
  render();
  const save = () => ctx.setPref("o", o);
  return h("div.stack", dropZone({ accept: "image/*", onFiles: add, label: "Add images", hint: "photos, scans or screenshots" }), list,
    h("div.grid2",
      field("Page size", select([["a4", "A4"], ["letter", "US Letter"], ["legal", "US Legal"], ["a5", "A5"], ["a3", "A3"], ["fit", "Same as each image"]], o.page, (v) => { o.page = v; save(); })),
      field("Orientation", select([["auto", "Automatic"], ["portrait", "Portrait"], ["landscape", "Landscape"]], o.orientation, (v) => { o.orientation = v; save(); })),
      field("Margin", select([[0, "None"], [20, "Small"], [40, "Normal"], [72, "Wide"]], o.margin, (v) => { o.margin = Number(v); save(); })),
      field("Image quality", select([[60, "Smaller file"], [85, "Balanced"], [95, "Best"]], o.quality, (v) => { o.quality = Number(v); save(); }))),
    h("div.row.wrap", makeBtn, status));
}

/* ============================================================ PDF pages */
export function pdf(ctx) {
  const docs = [];
  let pages = []; // { doc, index, rotate, sel, key }
  const grid = h("div.pdf-grid");
  const status = h("div.small.muted"), err = errorBox();
  const tools = h("div.stack", { hidden: true });
  let dragFrom = null;
  const add = async (files) => {
    for (const f of files) {
      if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) { toast(`${f.name} isn't a PDF.`); continue; }
      status.textContent = `Reading ${f.name}…`;
      try {
        const doc = await PDFDoc.load(await readBytes(f));
        doc.name = f.name; doc.letter = String.fromCharCode(65 + (docs.length % 26));
        docs.push(doc);
        doc.pages.forEach((_, i) => pages.push({ doc, index: i, rotate: 0, sel: false, key: doc.id + ":" + i }));
        err.show("");
      } catch (e) { err.show(`${f.name}: ${e.message}`); }
    }
    status.textContent = "";
    render();
  };
  const sel = () => pages.filter((p) => p.sel);
  function render() {
    tools.hidden = !pages.length;
    grid.replaceChildren(...pages.map((p, i) => {
      const inf = p.doc.pageInfo(p.index), rot = (inf.rotate + p.rotate) % 360, land = rot % 180 ? inf.height > inf.width : inf.width > inf.height;
      const card = h("div.pdf-page" + (p.sel ? ".sel" : ""), { draggable: "true", tabindex: "0", role: "checkbox", "aria-checked": String(p.sel), "aria-label": `Page ${p.index + 1} of ${p.doc.name}`,
        onclick: (e) => { if (e.target.closest("button")) return; p.sel = !p.sel; render(); },
        onkeydown: (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); p.sel = !p.sel; render(); } },
        ondragstart: (e) => { dragFrom = i; e.dataTransfer.effectAllowed = "move"; }, ondragover: (e) => { e.preventDefault(); card.classList.add("over"); }, ondragleave: () => card.classList.remove("over"),
        ondrop: (e) => { e.preventDefault(); if (dragFrom == null || dragFrom === i) return; const [m] = pages.splice(dragFrom, 1); pages.splice(i, 0, m); dragFrom = null; render(); } },
        h("div.pdf-sheet" + (land ? ".land" : ""), h("div.pdf-num", String(p.index + 1)), docs.length > 1 ? h("div.pdf-doc", p.doc.letter) : null, rot ? h("div.pdf-rot", rot + "°") : null),
        h("div.pdf-ctl",
          icoBtn(P_LEFT, "Move left", () => { if (i) { [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]]; render(); } }),
          icoBtn(P_ROT_L, "Rotate left", () => { p.rotate = (p.rotate + 270) % 360; render(); }),
          icoBtn(P_ROT_R, "Rotate right", () => { p.rotate = (p.rotate + 90) % 360; render(); }),
          icoBtn(P_X, "Remove page", () => { pages.splice(i, 1); render(); }),
          icoBtn(P_RIGHT, "Move right", () => { if (i < pages.length - 1) { [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]]; render(); } })));
      return card;
    }));
    const s = sel().length;
    status.textContent = pages.length ? `${pages.length} page${pages.length > 1 ? "s" : ""} from ${docs.length} file${docs.length > 1 ? "s" : ""}${s ? ` · ${s} selected` : ""}` : "";
    docList.replaceChildren(...docs.map((d) => h("span.chip", `${docs.length > 1 ? d.letter + " · " : ""}${d.name} · ${d.pages.length} p`)));
  }
  const outName = () => (docs.length === 1 ? baseName(docs[0].name) + "-edited" : "merged") + ".pdf";
  const save = (list, name) => {
    if (!list.length) { toast("No pages to save."); return null; }
    const bytes = buildPDF(list.map((p) => ({ doc: p.doc, index: p.index, rotate: p.rotate })), { title: baseName(name) });
    return { blob: new Blob([bytes], { type: "application/pdf" }), name };
  };
  const ranges = input({ placeholder: "e.g. 1-3, 4-6, 7-", "aria-label": "Page ranges" });
  const docList = h("div.chips.wrap-chips");
  tools.append(
    h("div.row.wrap",
      btn("download", "Save PDF", () => { try { const r = save(pages, outName()); if (r) { downloadBlob(r.blob, r.name); toast(`Saved ${pages.length} pages (${fmt.bytes(r.blob.size)}).`); } } catch (e) { err.show("Couldn't save: " + e.message); } }, "primary"),
      btn("check", "Select all", () => { const all = pages.every((p) => p.sel); pages.forEach((p) => (p.sel = !all)); render(); }, "ghost sm"),
      btn("download", "Extract selected", () => { const s = sel(); if (!s.length) return toast("Tap pages to select them first."); const r = save(s, "selected-pages.pdf"); r && downloadBlob(r.blob, r.name); }, "ghost sm"),
      btn("delete", "Delete selected", () => { pages = pages.filter((p) => !p.sel); render(); }, "ghost sm"),
      btn("tune", "Rotate selected", () => { sel().forEach((p) => (p.rotate = (p.rotate + 90) % 360)); render(); }, "ghost sm"),
      btn("sort", "Reverse order", () => { pages.reverse(); render(); }, "ghost sm")),
    card(h("h3", "Split"),
      h("div.row.wrap",
        btn("file", "Every page as its own PDF", async () => { const items = pages.map((p, i) => save([p], `page-${String(i + 1).padStart(3, "0")}.pdf`)); await downloadAll(items); }, "ghost"),
        ranges,
        btn("file", "Split by ranges", async () => {
          try {
            const groups = ranges.value.split(/[,;]+/).map((s) => s.trim()).filter(Boolean).map((r) => parseRanges(r, pages.length));
            if (!groups.length) return toast("Type ranges like 1-3, 4-6.");
            await downloadAll(groups.map((g, i) => save(g.map((k) => pages[k]), `part-${i + 1}.pdf`)));
          } catch (e) { err.show(e.message); }
        }, "ghost")),
      h("p.small.muted", "Ranges use the current page order. Each range becomes its own file.")),
    btn("delete", "Start over", () => { docs.length = 0; pages = []; render(); }, "ghost sm"));
  if (ctx.input?.files) add(ctx.input.files);
  render();
  return h("div.stack", dropZone({ accept: "application/pdf,.pdf", onFiles: add, label: "Add PDFs", hint: "add several to merge them" }), docList, err, status, grid, tools,
    h("p.small.muted", "Tap pages to select, drag to reorder (or use the arrows). Page previews aren't drawn; numbers show the original page. Links between pages and form fields may not survive."));
}

/* ======================================================= EXIF / privacy */
export function exif(ctx) {
  const list = h("div.stack");
  let keepICC = true;
  const add = async (files) => {
    for (const f of files) {
      const bytes = await readBytes(f);
      let info;
      try { info = readExif(bytes); } catch { info = { type: detectType(bytes), blocks: [], tags: {}, gps: null }; }
      const url = URL.createObjectURL(f);
      ctx.cleanup(() => URL.revokeObjectURL(url));
      const tags = Object.entries(info.tags).filter(([k]) => !/^GPS0x|^0x/.test(k));
      const sensitive = tags.filter(([k]) => SENSITIVE.includes(k)).map(([k]) => k);
      const clean = async () => {
        try {
          let out, name = f.name.replace(/(\.[^.]+)?$/, "-clean$1");
          if (["jpeg", "png", "webp"].includes(info.type)) out = new Blob([stripMetadata(bytes, { keepICC })], { type: f.type || "image/" + info.type });
          else {
            const bmp = await createImageBitmap(f); const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0);
            out = await toBlob(c, "image/png"); name = baseName(f.name) + "-clean.png";
          }
          downloadBlob(out, name); toast(`Cleaned: ${fmt.bytes(f.size)} → ${fmt.bytes(out.size)}`);
        } catch (e) { toast("Couldn't clean this file: " + e.message); }
      };
      list.prepend(card(
        h("div.exif-head", h("img.exif-thumb", { src: url, alt: "" }), h("div.grow", h("h3", f.name), h("div.small.muted", `${info.type.toUpperCase()} · ${fmt.bytes(f.size)} · ${info.blocks.map((b) => b.kind).join(", ") || "no metadata found"}`),
          sensitive.length ? h("p.warn-text", `Contains: ${sensitive.join(", ")}`) : h("p.good", "No location or camera details found."))),
        info.gps ? h("div.gps", ic("place"), `Taken at ${info.gps.lat.toFixed(6)}, ${info.gps.lon.toFixed(6)}`, info.gps.alt != null ? ` · ${Math.round(info.gps.alt)} m` : "",
          h("a.btn.ghost.sm", { href: `https://www.openstreetmap.org/?mlat=${info.gps.lat}&mlon=${info.gps.lon}#map=16/${info.gps.lat}/${info.gps.lon}`, target: "_blank", rel: "noopener noreferrer", "aria-describedby": "exif-map-note" }, "Show on map"),
          h("span.small.muted.exif-map-note", { id: "exif-map-note" }, "Opens this location on an external map site (openstreetmap.org).")) : null,
        tags.length ? h("details", h("summary", `${tags.length} details`), h("div.kvs.kvs-grid", tags.map(([k, v]) => kv(k.replace(/([a-z])([A-Z])/g, "$1 $2"), describeTag(k, v))))) : null,
        info.blocks.filter((b) => b.text).map((b) => h("details", h("summary", b.kind), h("pre.code.small", b.text.slice(0, 4000)))),
        h("div.row.wrap", btn("delete", "Remove metadata & download", clean, "primary"))));
    }
  };
  if (ctx.input?.files) add(ctx.input.files);
  return h("div.stack", dropZone({ accept: "image/*", onFiles: add, label: "Add photos", hint: "see what's hidden inside them" }),
    toggle("Keep colour profile (recommended)", keepICC, (v) => { keepICC = v; }, "Colour profiles don't identify you; removing them can change colours."),
    list, h("p.small.muted", "JPEG, PNG and WebP are cleaned without re-compressing (no quality loss). Other formats are converted to PNG. Nothing is uploaded."));
}

/* ======================================================= file hashes */
export function filehash(ctx) {
  const expected = input({ placeholder: "Paste the expected checksum (optional)", class: "input mono", "aria-label": "Expected checksum" });
  const list = h("div.stack");
  const verdicts = [];
  // Accepts "abc123", "SHA256: abc123", "abc123  file.iso" and upper case.
  const want = () => expected.value.trim().toLowerCase().replace(/^[a-z0-9-]+[:=]\s*/, "").replace(/\s+.*$/, "");
  const check = () => { const e = want(); for (const v of verdicts) v(e); };
  expected.oninput = check;
  const add = async (files) => {
    for (const f of files) {
      const prog = h("progress", { max: 1, value: 0 });
      const rows = h("div.kvs");
      const verdict = h("div");
      const c = card(h("h3", f.name), h("div.small.muted", fmt.bytes(f.size)), prog, rows, verdict);
      list.prepend(c);
      const md = md5Stream();
      let done = 0;
      const res = {};
      try {
        const reader = f.stream().getReader();
        for (;;) { const { done: d, value } = await reader.read(); if (d) break; md.update(value); done += value.length; prog.value = f.size ? (done / f.size) * 0.5 : 0.5; }
        res.MD5 = md.digest();
        if (f.size < 1.8e9) {
          const buf = await f.arrayBuffer();
          for (const a of ["SHA-1", "SHA-256", "SHA-384", "SHA-512"]) { try { res[a] = [...new Uint8Array(await crypto.subtle.digest(a, buf))].map((b) => b.toString(16).padStart(2, "0")).join(""); } catch { res[a] = "(needs https)"; } prog.value += 0.125; }
        } else res["SHA-256"] = "(file too large for SHA in the browser)";
      } catch (e) { prog.remove(); verdict.replaceChildren(h("div.err", "Couldn't read this file: " + friendlyError(e))); continue; }
      prog.remove();
      rows.replaceChildren(...Object.entries(res).map(([k, v]) => kv(k, v, { mono: true })));
      const v = (e) => {
        if (!e) { verdict.replaceChildren(); return; }
        const hit = Object.entries(res).find(([, x]) => x === e);
        verdict.replaceChildren(hit ? h("p.good", `✓ Matches the ${hit[0]} checksum. The file is intact.`) : h("div.err", "✗ No match. The file may be damaged, changed or a different version."));
      };
      verdicts.push(v); v(want());
      haptic("success");
    }
  };
  if (ctx.input?.files) add(ctx.input.files);
  return h("div.stack", dropZone({ onFiles: add, label: "Choose files", hint: "any file, any size; read on this device" }), expected, list);
}

/* ============================================================ CSV viewer */
const MAX_COLS = 500;
export function csv(ctx) {
  let rows = [], header = true, sortCol = -1, sortDir = 1, filter = "", limit = 500;
  const paste = textarea({ rows: 5, placeholder: "…or paste CSV / TSV here", "aria-label": "CSV data" });
  const filterIn = input({ type: "search", placeholder: "Filter rows", "aria-label": "Filter rows" });
  const table = h("div.table-wrap.csv-wrap");
  const info = h("div.small.muted");
  const err = errorBox();
  const load = (text) => {
    // A UTF-8 byte order mark (spreadsheet exports) would end up in the first header.
    text = String(text || "").replace(/^\uFEFF/, "");
    if (!text.trim()) { rows = []; err.show(""); sortCol = -1; render(); return; }
    try { rows = parseCSV(text); err.show(rows.length ? "" : "No rows found."); } catch (e) { err.show(e.message); rows = []; }
    sortCol = -1; limit = 500; render();
  };
  const view = () => {
    const head = header ? rows[0] || [] : (rows[0] || []).map((_, i) => "Column " + (i + 1));
    let body = header ? rows.slice(1) : rows.slice();
    if (filter) { const f = filter.toLowerCase(); body = body.filter((r) => r.some((c) => c.toLowerCase().includes(f))); }
    if (sortCol >= 0) {
      const numeric = body.every((r) => r[sortCol] === "" || r[sortCol] == null || Number.isFinite(Number(r[sortCol])));
      body.sort((a, b) => sortDir * (numeric ? (Number(a[sortCol]) || 0) - (Number(b[sortCol]) || 0) : String(a[sortCol] ?? "").localeCompare(String(b[sortCol] ?? ""), undefined, { numeric: true })));
    }
    return { head, body };
  };
  function render() {
    exportRow.hidden = !rows.length;
    if (!rows.length) { table.replaceChildren(); info.textContent = ""; return; }
    const { head: all, body } = view();
    // At most MAX_COLS columns are drawn: a line of 1,000,000 commas would otherwise build millions of cells.
    const head = all.slice(0, MAX_COLS);
    table.replaceChildren(h("table.tbl.csv-tbl",
      h("thead", h("tr", head.map((c, i) => h("th", h("button", { type: "button", onclick: () => { sortDir = sortCol === i ? -sortDir : 1; sortCol = i; render(); } }, c || "(blank)", sortCol === i ? (sortDir > 0 ? " ▲" : " ▼") : ""))))),
      h("tbody", body.slice(0, limit).map((r) => h("tr", head.map((_, i) => h("td", r[i] ?? "")))))),
      body.length > limit ? btn("add", `Show more (${body.length - limit} hidden)`, () => { limit += 1000; render(); }, "ghost sm") : null);
    info.textContent = `${body.length} row${body.length === 1 ? "" : "s"}${filter ? " match" : ""} · ${all.length} columns${all.length > MAX_COLS ? ` (first ${MAX_COLS} shown; Download CSV keeps all)` : ""}`;
  }
  filterIn.oninput = debounce(() => { filter = filterIn.value.trim(); render(); }, 150);
  paste.oninput = debounce(() => load(paste.value), 300);
  const exportRow = h("div.row.wrap", { hidden: true },
    btn("download", "CSV", () => { const { head, body } = view(); downloadBlob(new Blob([toCSV([head, ...body])], { type: "text/csv" }), "filtered.csv"); }, "ghost sm"),
    btn("download", "JSON", () => { const { head, body } = view(); downloadBlob(new Blob([JSON.stringify(body.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ""]))), null, 2)], { type: "application/json" }), "filtered.json"); }, "ghost sm"),
    copyBtn(() => { const { head, body } = view(); return toCSV([head, ...body], "\t"); }, "Copy for spreadsheet"));
  const openFiles = async (files) => { const f = files[0]; if (!f) return; if (f.size > 100e6) { toast("That file is over 100 MB; it may be slow."); } paste.value = ""; load(await f.text()); info.textContent = f.name + " · " + info.textContent; };
  if (ctx.input?.files) openFiles(ctx.input.files);
  return h("div.stack", dropZone({ accept: ".csv,.tsv,.txt,text/csv,text/plain", multiple: false, onFiles: openFiles, label: "Open a CSV file" }), paste,
    h("div.row.wrap", filterIn, toggle("First row is the header", header, (v) => { header = v; render(); })), err, info, exportRow, table);
}

/* ============================================================ CSV ⇄ JSON */
export function csvjson(ctx) {
  let dir = ctx.pref("dir", "c2j"), header = true, types = true, delim = "auto";
  const src = textarea({ rows: 12, value: ctx.pref("src", "name,city,age\nAda,London,36\nGrace,New York,85"), class: "input ta mono", "aria-label": "Input" });
  const out = textarea({ rows: 12, readonly: true, class: "input ta mono", "aria-label": "Output" });
  const err = errorBox();
  const run = () => {
    ctx.setPref("src", src.value.length < 100000 ? src.value : ""); ctx.setPref("dir", dir);
    const text = src.value.replace(/^\uFEFF/, "");
    if (!text.trim()) { out.value = ""; err.show(""); return; }
    try {
      if (dir === "c2j") out.value = JSON.stringify(csvToJSON(text, { header, types, delim: delim === "auto" ? detectDelimiter(text) : delim === "tab" ? "\t" : delim }), null, 2);
      else out.value = jsonToCSV(text, delim === "auto" ? "," : delim === "tab" ? "\t" : delim);
      err.show("");
    } catch (e) { out.value = ""; err.show(e instanceof SyntaxError ? "That isn't valid JSON: " + e.message : e.message); }
  };
  src.oninput = debounce(run, 200);
  run();
  return h("div.stack",
    h("div.row.wrap", seg([["c2j", "CSV → JSON"], ["j2c", "JSON → CSV"]], dir, (d) => { if (d !== dir && out.value) src.value = out.value; dir = d; run(); }, "Direction"),
      select([["auto", "Auto delimiter"], [",", "Comma ,"], [";", "Semicolon ;"], ["tab", "Tab"], ["|", "Pipe |"]], delim, (v) => { delim = v; run(); }, { style: "max-width:170px", "aria-label": "Delimiter" }),
      toggle("Header row", header, (v) => { header = v; run(); }), toggle("Detect numbers", types, (v) => { types = v; run(); })),
    err, h("div.grid2", src, out),
    h("div.row.wrap", copyBtn(() => out.value, "Copy result", "primary"),
      btn("download", "Download", () => downloadBlob(new Blob([out.value], { type: dir === "c2j" ? "application/json" : "text/csv" }), dir === "c2j" ? "data.json" : "data.csv"), "ghost sm"),
      btn("upload", "Open file", async () => { const [f] = await pickFiles({ accept: ".csv,.tsv,.json,.txt", multiple: false }); if (f) { src.value = await f.text(); dir = /\.json$/i.test(f.name) ? "j2c" : "c2j"; run(); } }, "ghost sm")));
}
