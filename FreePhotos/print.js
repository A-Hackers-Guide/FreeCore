// Print layouts: ID / passport photos (official sizes with head-size guides and
// cut marks), sheets of prints (wallet, 4×6, 5×7…) and contact sheets with
// names, dates and exposure. Rendered at 300 dpi on this device; print it,
// save the sheet as a JPEG for a photo kiosk, or keep it in the library.
import { h, icon, clear, toast, clamp, downloadBlob, fmt } from "../core/core.js";
import { store } from "./store.js";
import { getEdit, addGenerated } from "./library.js";
import { loadBitmap, render, makeCanvas, encodeCanvas, fontCss } from "./render.js";
import { chipRow, slider, pickPhotos, emptyState, btn } from "./ui.js";
import { cameraName, exposureLine } from "./exif.js";
import { PAPERS, paperById, ID_SIZES, PRINT_SIZES, fitGrid, contactPages, coverCrop, containRect, mmToPx } from "./printmath.js";

const DPI = 300;
const MODES = [["id", "ID photo"], ["prints", "Prints"], ["contact", "Contact sheet"]];

async function photoCanvas(it, maxSide = 2400) {
  const bmp = await loadBitmap(it, { maxSide });
  const rec = getEdit(it.id);
  return rec ? render(bmp, rec, { maxSide }) : bmp;
}

export function printPage(initial = []) {
  const st = {
    mode: store.get("printMode", initial.length > 1 ? "contact" : "id"),
    items: initial, srcs: [],
    idSize: store.get("printId", "eu"), paper: store.get("printPaper", "4x6"), cutMarks: true, guides: true,
    zoom: 1, ox: 0.5, oy: 0.35,
    printSize: store.get("printSize", "wallet"), fit: "cover", border: 0,
    cols: 5, caption: "name", title: "",
  };
  const stage = h("div.cr-stage.pl-stage");
  const controls = h("div.cr-controls.stack");
  const info = h("p.small.muted");
  let busy = false;

  const paper = () => paperById(st.mode === "contact" && /^(4x6|10x15|5x7|A6)$/.test(st.paper) ? "A4" : st.paper);
  const idSize = () => ID_SIZES.find((s) => s.id === st.idSize) || ID_SIZES[0];
  const printSize = () => PRINT_SIZES.find((s) => s.id === st.printSize) || PRINT_SIZES[0];

  // Page model: list of pages, each a function drawing onto ctx at k px/mm.
  function pages() {
    const P = paper();
    if (st.mode === "id") {
      const s = idSize();
      const g = fitGrid(P.w, P.h, s.w, s.h, { margin: 3, gap: 2 });
      return { P, count: g.count, list: [(ctx, k) => {
        const src = st.srcs[0];
        for (const c of g.cells) drawCell(ctx, k, c, src, g.rotated, s);
        if (st.cutMarks) for (const c of g.cells) cutMarks(ctx, k, c);
      }] };
    }
    if (st.mode === "prints") {
      const s = printSize();
      const g = fitGrid(P.w, P.h, s.w, s.h, { margin: 3, gap: st.cutMarks ? 2 : 0 });
      return { P, count: g.count, list: [(ctx, k) => {
        g.cells.forEach((c, i) => drawCell(ctx, k, c, st.srcs[i % Math.max(1, st.srcs.length)], g.rotated, null));
        if (st.cutMarks) for (const c of g.cells) cutMarks(ctx, k, c);
      }] };
    }
    const cp = contactPages(st.srcs.length, P.w, P.h, { cols: st.cols, header: 12, caption: st.caption === "none" ? 1 : st.caption === "full" ? 8 : 5 });
    return { P, count: st.srcs.length, list: cp.pages.map((pg, pi) => (ctx, k) => {
      ctx.fillStyle = "#111"; ctx.textBaseline = "alphabetic";
      ctx.font = `700 ${5 * k}px ${fontCss("sans")}`;
      ctx.fillText(st.title || "Contact sheet", 10 * k, 16 * k);
      ctx.font = `400 ${3 * k}px ${fontCss("sans")}`; ctx.fillStyle = "#666";
      const right = `${pi + 1} / ${cp.pages.length} · ${st.srcs.length} photos · FreePhotos`;
      ctx.fillText(right, (P.w - 10) * k - ctx.measureText(right).width, 16 * k);
      for (const c of pg.cells) {
        const src = st.srcs[c.i], it = st.items[c.i];
        ctx.fillStyle = "#f1f1f1"; ctx.fillRect(c.x * k, c.y * k, c.w * k, c.h * k);
        if (src) { const r = containRect(src.width, src.height, c.w * k, c.h * k); ctx.drawImage(src, c.x * k + r.x, c.y * k + r.y, r.w, r.h); }
        if (st.caption !== "none" && it) {
          ctx.fillStyle = "#222"; ctx.font = `500 ${2.3 * k}px ${fontCss("sans")}`;
          const lines = [st.caption === "date" ? new Date(it.taken).toLocaleDateString() : it.name];
          if (st.caption === "full") lines.push(new Date(it.taken).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }), [cameraName(it.exif), exposureLine(it.exif)].filter(Boolean).join(" · "));
          lines.filter(Boolean).forEach((t, li) => { ctx.fillStyle = li ? "#666" : "#222"; ctx.fillText(fitText(ctx, t, c.w * k), c.x * k, c.capY * k + li * 2.8 * k); });
        }
      }
    }) };
  }
  function fitText(ctx, t, max) {
    if (ctx.measureText(t).width <= max) return t;
    while (t.length > 3 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
    return t + "…";
  }
  function drawCell(ctx, k, c, src, rotated, idSpec) {
    const x = c.x * k, y = c.y * k, w = c.w * k, hh = c.h * k;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, hh); ctx.clip();
    ctx.fillStyle = "#fff"; ctx.fillRect(x, y, w, hh);
    if (src) {
      // Draw upright into the cell's own orientation, turning it when the grid rotated the cells.
      const [dw, dh] = rotated ? [hh, w] : [w, hh];
      ctx.translate(x + w / 2, y + hh / 2);
      if (rotated) ctx.rotate(Math.PI / 2);
      const b = (st.border / 100) * Math.min(dw, dh);
      if (st.fit === "contain" && !idSpec) {
        const r = containRect(src.width, src.height, dw - 2 * b, dh - 2 * b);
        ctx.drawImage(src, -dw / 2 + b + r.x, -dh / 2 + b + r.y, r.w, r.h);
      } else {
        const z = idSpec ? st.zoom : 1, ox = idSpec ? st.ox : 0.5, oy = idSpec ? st.oy : 0.5;
        const s = coverCrop(src.width, src.height, dw - 2 * b, dh - 2 * b, z, ox, oy);
        ctx.drawImage(src, s.x, s.y, s.w, s.h, -dw / 2 + b, -dh / 2 + b, dw - 2 * b, dh - 2 * b);
      }
    }
    ctx.restore();
  }
  function cutMarks(ctx, k, c) {
    ctx.save(); ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = Math.max(1, 0.15 * k);
    const L = 1.6 * k, x0 = c.x * k, y0 = c.y * k, x1 = (c.x + c.w) * k, y1 = (c.y + c.h) * k;
    ctx.beginPath();
    for (const [x, y, dx, dy] of [[x0, y0, -1, -1], [x1, y0, 1, -1], [x0, y1, -1, 1], [x1, y1, 1, 1]]) { ctx.moveTo(x, y + dy * 0.4 * k); ctx.lineTo(x, y + dy * L); ctx.moveTo(x + dx * 0.4 * k, y); ctx.lineTo(x + dx * L, y); }
    ctx.stroke(); ctx.restore();
  }
  function renderPage(i, dpi) {
    const pg = pages(), P = pg.P, k = dpi / 25.4;
    const c = makeCanvas(mmToPx(P.w, dpi), mmToPx(P.h, dpi));
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    if (pg.list[i]) pg.list[i](ctx, k);
    return c;
  }

  /* ---------- preview ---------- */
  let idEditor = null;
  function draw() {
    clear(stage);
    if (!st.srcs.length) { stage.append(emptyState("print", "Print layouts", st.mode === "id" ? "Choose a photo of a face, straight on, with a plain background." : "Choose the photos to lay out.", btn("photo", "Choose photos", pick, "primary"))); info.textContent = ""; return; }
    const pg = pages();
    const wrap = h("div.pl-pages");
    const bw = Math.max(200, (stage.clientWidth || 600) - (st.mode === "id" && (stage.clientWidth || 600) > 560 ? 300 : 0)), bh = (stage.clientHeight || 500) - (st.mode === "id" && (stage.clientWidth || 600) <= 560 ? 340 : 0);
    const showN = Math.min(pg.list.length, 3);
    const dpi = Math.max(20, Math.min(90, Math.min((bw - 30) / (pg.P.w / 25.4) / Math.min(showN, 2), (bh - 30) / (pg.P.h / 25.4))));
    for (let i = 0; i < showN; i++) { const c = renderPage(i, dpi); c.className = "pl-page"; wrap.append(c); }
    if (st.mode === "id") { idEditor = idCropEditor(); stage.append(h("div.pl-id", idEditor, wrap)); }
    else stage.append(wrap);
    info.textContent = st.mode === "contact" ? `${pg.count} photo${pg.count === 1 ? "" : "s"} on ${pg.list.length} page${pg.list.length === 1 ? "" : "s"} (${paper().label}).`
      : `${pg.count} print${pg.count === 1 ? "" : "s"} on one ${paper().label} sheet, at ${DPI} dpi.`;
  }
  // Big crop view with the official head-size band: drag to move, wheel / pinch / slider to zoom.
  function idCropEditor() {
    const s = idSize(), src = st.srcs[0];
    const H = 300, W = Math.round((H * s.w) / s.h);
    const c = h("canvas.pl-crop", { width: W * 2, height: H * 2, tabindex: "0", "aria-label": "Photo position. Drag to move, arrow keys to nudge, + and - to zoom." });
    const paint = () => {
      const ctx = c.getContext("2d"), cw = c.width, ch = c.height;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cw, ch);
      const r = coverCrop(src.width, src.height, cw, ch, st.zoom, st.ox, st.oy);
      ctx.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, cw, ch);
      if (!st.guides) return;
      // head between these lines (chin at the bottom line, crown at the top band), centred
      const [a, b] = s.head, top = ch * (1 - a) / 2 * 0.9, chin = top + ch * a, topMax = chin - ch * b;
      ctx.save(); ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
      ctx.strokeStyle = "rgba(0,170,255,.9)";
      ctx.beginPath(); ctx.moveTo(0, chin); ctx.lineTo(cw, chin); ctx.stroke();
      ctx.fillStyle = "rgba(0,170,255,.16)"; ctx.fillRect(0, topMax, cw, top - topMax);
      ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(cw, top); ctx.moveTo(0, topMax); ctx.lineTo(cw, topMax); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.moveTo(cw / 2, 0); ctx.lineTo(cw / 2, ch); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = "rgba(0,170,255,.9)";
      ctx.beginPath(); ctx.ellipse(cw / 2, (chin + (top + topMax) / 2) / 2, cw * 0.27, (chin - (top + topMax) / 2) / 2, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, ch - 34, cw, 34); ctx.fillStyle = "#fff"; ctx.font = "600 20px system-ui, sans-serif";
      ctx.fillText("Crown in the blue band · chin on the line", 12, ch - 11);
    };
    let drag = null;
    const pts = new Map();
    c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY, ox: st.ox, oy: st.oy, z: st.zoom, d: pts.size === 2 ? dist() : 0 }; });
    const dist = () => { const [p, q] = [...pts.values()]; return Math.hypot(p[0] - q[0], p[1] - q[1]); };
    c.addEventListener("pointermove", (e) => {
      if (!drag || !pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && drag.d) { st.zoom = clamp(drag.z * (dist() / drag.d), 1, 6); }
      else {
        const b = c.getBoundingClientRect(), k = 1 / (st.zoom * 1.2);
        st.ox = clamp(drag.ox - ((e.clientX - drag.x) / b.width) * k * 2, 0, 1); st.oy = clamp(drag.oy - ((e.clientY - drag.y) / b.height) * k * 2, 0, 1);
      }
      paint(); syncSliders();
    });
    const up = (e) => { pts.delete(e.pointerId); if (!pts.size) { drag = null; refreshSheet(); } };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", (e) => { e.preventDefault(); st.zoom = clamp(st.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 1, 6); paint(); syncSliders(); refreshSoon(); }, { passive: false });
    c.addEventListener("keydown", (e) => {
      const m = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
      if (m) { e.preventDefault(); st.ox = clamp(st.ox + m[0], 0, 1); st.oy = clamp(st.oy + m[1], 0, 1); }
      else if (e.key === "+" || e.key === "=") st.zoom = clamp(st.zoom * 1.08, 1, 6);
      else if (e.key === "-") st.zoom = clamp(st.zoom / 1.08, 1, 6);
      else return;
      paint(); syncSliders(); refreshSoon();
    });
    c.paint = paint;
    paint();
    return c;
  }
  let sliders = null, t = 0;
  const syncSliders = () => { if (sliders) { sliders.z.set(st.zoom.toFixed(2)); sliders.x.set(Math.round(st.ox * 100)); sliders.y.set(Math.round(st.oy * 100)); } };
  const refreshSheet = () => { const w = stage.querySelector(".pl-pages"); if (!w) return draw(); const pg = pages(); const old = w.querySelector("canvas"); if (!old) return draw(); const dpi = (old.width / (pg.P.w / 25.4)); const c = renderPage(0, dpi); c.className = "pl-page"; old.replaceWith(c); };
  const refreshSoon = () => { clearTimeout(t); t = setTimeout(refreshSheet, 120); };

  /* ---------- controls ---------- */
  async function load() {
    busy = true;
    clear(stage).append(h("div.loading", h("div.spinner")));
    try { st.srcs = []; for (const it of st.items) st.srcs.push(await photoCanvas(it, st.mode === "contact" ? (st.items.length > 60 ? 360 : 640) : 2400)); }
    catch (e) { toast(e.message || "Couldn't open a photo."); }
    busy = false;
    draw();
  }
  async function pick() {
    const one = st.mode === "id";
    const got = await pickPhotos({ title: one ? "Photo for the ID picture" : "Photos to lay out", min: 1, max: one ? 1 : st.mode === "prints" ? 12 : 300, preselect: st.items.map((i) => i.id) });
    if (got.length) { st.items = got; st.zoom = 1; st.ox = 0.5; st.oy = 0.35; load(); }
  }
  const field = (label, el) => h("div.field", h("span.small.muted", label), el);
  const sel = (opts, value, on) => { const s = h("select.input", { onchange: () => on(s.value) }, opts.map((o) => h("option", { value: o.id, selected: o.id === value }, o.label))); return s; };
  function buildControls() {
    sliders = null;
    const modeRow = chipRow(MODES, st.mode, (v) => { const reload = (v === "contact") !== (st.mode === "contact"); st.mode = v; store.set("printMode", v); if (v === "id" && st.items.length > 1) st.items = st.items.slice(0, 1); buildControls(); reload ? load() : draw(); });
    const parts = [modeRow, h("div.row.wrap", btn("photo", st.mode === "id" ? "Choose photo" : "Choose photos", pick, "ghost sm"))];
    const papers = st.mode === "contact" ? PAPERS.filter((p) => /^(A4|A5|letter)$/.test(p.id)) : PAPERS;
    parts.push(field("Paper", sel(papers, paper().id, (v) => { st.paper = v; store.set("printPaper", v); draw(); })));
    if (st.mode === "id") {
      sliders = {
        z: slider({ label: "Zoom", min: 1, max: 6, step: 0.01, value: st.zoom, format: (v) => (+v).toFixed(2) + "×", reset: 1, onInput: (v) => { st.zoom = v; idEditor && idEditor.paint(); refreshSoon(); } }),
        x: slider({ label: "Left / right", min: 0, max: 100, value: Math.round(st.ox * 100), format: String, reset: 50, onInput: (v) => { st.ox = v / 100; idEditor && idEditor.paint(); refreshSoon(); } }),
        y: slider({ label: "Up / down", min: 0, max: 100, value: Math.round(st.oy * 100), format: String, reset: 35, onInput: (v) => { st.oy = v / 100; idEditor && idEditor.paint(); refreshSoon(); } }),
      };
      parts.push(field("Size", sel(ID_SIZES, st.idSize, (v) => { st.idSize = v; store.set("printId", v); draw(); })), sliders.z, sliders.x, sliders.y,
        h("div.row.wrap", toggle("Guides", st.guides, (v) => { st.guides = v; idEditor && idEditor.paint(); }), toggle("Cut marks", st.cutMarks, (v) => { st.cutMarks = v; draw(); })),
        h("p.small.muted", "Plain light background, face the camera, no glasses glare. Rules change: check your passport office's current requirements."));
    } else if (st.mode === "prints") {
      parts.push(field("Print size", sel(PRINT_SIZES, st.printSize, (v) => { st.printSize = v; store.set("printSize", v); draw(); })),
        field("Photos", chipRow([["cover", "Fill"], ["contain", "Whole photo"]], st.fit, (v) => { st.fit = v; draw(); })),
        slider({ label: "White border", min: 0, max: 15, value: st.border, format: (v) => v + "%", reset: 0, onInput: (v) => { st.border = v; refreshSoon(); } }),
        h("div.row.wrap", toggle("Cut marks", st.cutMarks, (v) => { st.cutMarks = v; draw(); })),
        h("p.small.muted", "Several photos repeat in order to fill the sheet."));
    } else {
      const title = h("input.input", { value: st.title, placeholder: "Title (optional)", "aria-label": "Contact sheet title", oninput: () => { st.title = title.value; refreshSoon(); } });
      parts.push(title,
        slider({ label: "Columns", min: 2, max: 10, value: st.cols, format: String, reset: 5, onInput: (v) => { st.cols = v; draw(); } }),
        field("Captions", chipRow([["name", "File name"], ["date", "Date"], ["full", "Name, date & camera"], ["none", "None"]], st.caption, (v) => { st.caption = v; draw(); }, "wrap")));
    }
    parts.push(info,
      h("button.btn.primary", { type: "button", onclick: doPrint }, h("span", { html: icon("print"), style: "display:contents" }), "Print or save as PDF"),
      h("div.row.wrap",
        h("button.btn", { type: "button", onclick: () => output("download") }, "Download JPEG"),
        h("button.btn.ghost", { type: "button", onclick: () => output("library") }, "Save to library")),
      h("p.small.muted", `Sheets are made at ${DPI} dpi on this device. Print at 100 % / "actual size". A photo kiosk prints the 4×6 JPEG directly.`));
    clear(controls).append(...parts);
  }
  const toggle = (label, on, fn) => { const b = h("button.chip" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(!!on), onclick: () => { on = !on; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); fn(on); } }, label); return b; };

  async function sheetBlobs() {
    const n = pages().list.length;
    const out = [];
    for (let i = 0; i < n; i++) { const c = renderPage(i, DPI); out.push(await encodeCanvas(c, { format: "image/jpeg", quality: 93 })); await new Promise((r) => setTimeout(r)); }
    return out;
  }
  const baseName = () => (st.mode === "id" ? "id-photos-" + st.idSize : st.mode === "prints" ? "prints-" + st.printSize : "contact-sheet") + "-" + paper().id;
  async function output(how) {
    if (!st.srcs.length || busy) return pick();
    const tt = toast("Rendering at 300 dpi…", { ms: 120000 });
    try {
      const blobs = await sheetBlobs();
      for (let i = 0; i < blobs.length; i++) {
        const name = baseName() + (blobs.length > 1 ? "-" + (i + 1) : "") + ".jpg";
        if (how === "library") await addGenerated(blobs[i], name, { taken: Date.now() });
        else { downloadBlob(blobs[i], name); if (blobs.length > 1) await new Promise((r) => setTimeout(r, 350)); }
      }
      toast(how === "library" ? "Saved to your library." : `Saved ${blobs.length} sheet${blobs.length === 1 ? "" : "s"} (${fmt.bytes(blobs.reduce((a, b) => a + b.size, 0))}).`);
    } catch (e) { toast(e.message || "Couldn't render the sheet."); }
    finally { tt.remove(); }
  }
  async function doPrint() {
    if (!st.srcs.length || busy) return pick();
    const tt = toast("Preparing pages…", { ms: 120000 });
    try {
      const P = paper();
      const blobs = await sheetBlobs();
      const urls = blobs.map((b) => URL.createObjectURL(b));
      const root = h("div.print-root", urls.map((u) => h("section.pl-print-page", { style: { width: P.w + "mm", height: P.h + "mm" } }, h("img", { src: u, alt: "" }))));
      const style = h("style", `@page { size: ${P.w}mm ${P.h}mm; margin: 0 }`);
      document.head.append(style); document.body.append(root);
      await Promise.all([...root.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
      tt.remove();
      document.documentElement.classList.add("printing");
      const cleanup = () => { document.documentElement.classList.remove("printing"); root.remove(); style.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); removeEventListener("afterprint", cleanup); };
      addEventListener("afterprint", cleanup);
      setTimeout(() => { window.print(); setTimeout(() => { if (document.documentElement.classList.contains("printing") && !matchMedia("print").matches) cleanup(); }, 1500); }, 60);
    } catch (e) { tt.remove(); toast(e.message || "Couldn't prepare the pages."); }
  }

  buildControls();
  const page = h("div.page.cr-page.print-layouts",
    h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", "Print layouts")),
    h("div.cr-layout", stage, controls));
  addEventListener("resize", () => { if (page.isConnected && st.srcs.length) draw(); });
  if (st.items.length) { if (st.mode === "id") st.items = st.items.slice(0, 1); setTimeout(load); } else setTimeout(draw);
  return page;
}
