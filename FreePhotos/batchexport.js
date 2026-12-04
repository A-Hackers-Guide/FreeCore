// Batch export: many photos at once → JPEG / PNG / WebP / AVIF at a chosen
// quality and size, with or without edits, renamed by a pattern, optionally
// watermarked, with location / camera data removed. Saved as ZIP files (split
// every ~400 MB) or straight into a folder where the browser allows it.
// All rendering happens on this device.
import { h, icon, clear, toast, downloadBlob, fmt, confirmDialog } from "../core/core.js";
import { store } from "./store.js";
import { getEdit } from "./library.js";
import { loadBitmap, render, encodeCanvas, originalForSharing, FORMATS, canEncode, extFor, dropBitmaps, fontCss, makeCanvas } from "./render.js";
import { normalizeRecipe, rotatedSize, resizeTo } from "./recipe.js";
import { renderName } from "./organize.js";
import { chipRow, slider, pickPhotos, thumbImg, btn, emptyState } from "./ui.js";
import { zipParts, uniqueNames, ZIP_MAX_ENTRIES } from "./zip.js";
import { watermarkRect } from "./printmath.js";
import { loadLuts } from "./luts.js";

const PART_LIMIT = 400 * 1024 * 1024;
const POSITIONS = [["tl", "↖"], ["tc", "↑"], ["tr", "↗"], ["ml", "←"], ["c", "•"], ["mr", "→"], ["bl", "↙"], ["bc", "↓"], ["br", "↘"]];

export function drawWatermark(canvas, wm) {
  if (!wm || !wm.text) return canvas;
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height, size = Math.max(10, Math.round(Math.min(W, H) * (wm.size / 100)));
  ctx.save();
  ctx.font = `700 ${size}px ${fontCss("sans")}`;
  ctx.textBaseline = "top";
  const tw = Math.ceil(ctx.measureText(wm.text).width), th = Math.ceil(size * 1.15);
  if (wm.pos === "tile") {
    ctx.globalAlpha = wm.opacity / 100; ctx.fillStyle = wm.color;
    ctx.translate(W / 2, H / 2); ctx.rotate(-Math.PI / 6);
    const D = Math.hypot(W, H);
    for (let y = -D / 2; y < D / 2; y += th * 4) for (let x = -D / 2 + ((y / (th * 4)) % 2) * tw; x < D / 2; x += tw * 2) ctx.fillText(wm.text, x, y);
  } else {
    const r = watermarkRect(W, H, tw, th, wm.pos);
    ctx.globalAlpha = wm.opacity / 100;
    ctx.shadowColor = wm.color === "#ffffff" ? "rgba(0,0,0,.55)" : "rgba(255,255,255,.4)"; ctx.shadowBlur = size * 0.15;
    ctx.fillStyle = wm.color; ctx.fillText(wm.text, r.x, r.y);
  }
  ctx.restore();
  return canvas;
}

export function batchExportPage(initial = []) {
  const st = {
    items: initial,
    format: store.get("bxFormat", "image/jpeg"), quality: store.get("bxQuality", 85),
    size: store.get("bxSize", "2048"), edits: true, metadata: store.get("bxMeta", "strip"),
    pattern: store.get("bxPattern", "{name}"),
    wm: { text: store.get("bxWmText", ""), pos: "br", size: 4, opacity: 70, color: "#ffffff" },
    running: false, cancel: false,
  };
  const left = h("div.cr-stage.bx-stage");
  const controls = h("div.cr-controls.stack");
  const progress = h("div.bx-progress", { hidden: true }, h("div.bx-bar", h("i")), h("span.small"));

  const drawList = () => {
    clear(left);
    if (!st.items.length) { left.append(emptyState("archive", "Batch export", "Choose photos to convert, resize, rename or watermark together.", btn("photo", "Choose photos", pick, "primary"))); return; }
    const names = uniqueNames(st.items.map((it, i) => outName(it, i)));
    left.append(h("div.bx-list", st.items.slice(0, 60).map((it, i) => h("div.bx-row", thumbImg(it), h("div.meta", h("div.title.ellipsis", names[i]), h("div.sub.muted.small.ellipsis", it.name))))),
      st.items.length > 60 ? h("p.small.muted", `…and ${st.items.length - 60} more.`) : null);
  };
  const outName = (it, i) => {
    const n = renderName(st.pattern, it, i);
    if (st.format === "original") return n;
    return n.replace(/\.[^.]+$/, "") + "." + extFor(st.format);
  };
  async function pick() {
    const got = await pickPhotos({ title: "Photos to export", min: 1, max: 2000, preselect: st.items.map((i) => i.id) });
    if (got.length) { st.items = got; drawList(); summary(); }
  }
  const sum = h("p.small.muted");
  const summary = () => { sum.textContent = st.items.length ? `${st.items.length} photo${st.items.length === 1 ? "" : "s"} selected.` : ""; };

  async function build() {
    const fmts = [["original", "Original file"]];
    for (const f of FORMATS) if (await canEncode(f.type)) fmts.push([f.type, f.label]);
    if (!fmts.some(([v]) => v === st.format)) st.format = "image/jpeg";
    const qWrap = h("div", slider({ label: "Quality", min: 30, max: 100, value: st.quality, format: (v) => v + "%", reset: 85, onInput: (v) => { st.quality = v; } }));
    const lossy = () => { const f = FORMATS.find((x) => x.type === st.format); qWrap.hidden = !(f && f.lossy); sizeRow.hidden = st.format === "original"; editsRow.hidden = st.format === "original"; wmBox.hidden = st.format === "original"; };
    const sizeRow = h("div.field", h("span.small.muted", "Size (long edge)"), chipRow([["orig", "Original"], ["4096", "4096"], ["2048", "2048"], ["1600", "1600"], ["1080", "1080"], ["640", "640"]], st.size, (v) => { st.size = v; store.set("bxSize", v); }, "wrap"));
    const editsRow = h("div.field", h("span.small.muted", "Edits"), chipRow([["1", "Apply my edits"], ["0", "Unedited"]], st.edits ? "1" : "0", (v) => { st.edits = v === "1"; }));
    const pat = h("input.input", { value: st.pattern, "aria-label": "File name pattern", oninput: () => { st.pattern = pat.value || "{name}"; store.set("bxPattern", st.pattern); drawList(); } });
    const tokens = h("div.chips.wrap", ["{name}", "{date}", "{time}", "{n:3}", "{camera}", "{year}"].map((t) => h("button.chip", { type: "button", onclick: () => { pat.value += (pat.value ? "_" : "") + t; pat.dispatchEvent(new Event("input")); } }, t)));
    const wmText = h("input.input", { value: st.wm.text, placeholder: "© Your name (leave empty for none)", "aria-label": "Watermark text", oninput: () => { st.wm.text = wmText.value; store.set("bxWmText", wmText.value); } });
    const wmBox = h("div.ed-group", h("h4", "Watermark"), wmText,
      h("div.bx-pos", POSITIONS.map(([p, a]) => h("button.chip" + (st.wm.pos === p ? ".on" : ""), { type: "button", "aria-label": "Position " + p, onclick: (e) => { st.wm.pos = p; for (const b of e.currentTarget.parentNode.children) b.classList.toggle("on", b === e.currentTarget); } }, a)),
        h("button.chip", { type: "button", onclick: (e) => { st.wm.pos = "tile"; for (const b of e.currentTarget.parentNode.children) b.classList.toggle("on", b === e.currentTarget); } }, "Tiled")),
      slider({ label: "Size", min: 2, max: 12, step: 0.5, value: st.wm.size, format: (v) => v + "%", reset: 4, onInput: (v) => { st.wm.size = v; } }),
      slider({ label: "Opacity", min: 10, max: 100, value: st.wm.opacity, format: (v) => v + "%", reset: 70, onInput: (v) => { st.wm.opacity = v; } }),
      chipRow([["#ffffff", "White"], ["#000000", "Black"]], st.wm.color, (v) => { st.wm.color = v; }));
    const meta = h("select.input", { onchange: () => { st.metadata = meta.value; store.set("bxMeta", meta.value); } },
      [["strip", "Remove all (safest)"], ["nogps", "Keep camera info, remove location"], ["keep", "Keep everything (JPEG)"]].map(([v, l]) => h("option", { value: v, selected: v === st.metadata }, l)));
    const goZip = h("button.btn.primary", { type: "button", onclick: () => run("zip") }, h("span", { html: icon("archive"), style: "display:contents" }), "Export as ZIP");
    const goDir = "showDirectoryPicker" in window ? h("button.btn", { type: "button", onclick: () => run("dir") }, h("span", { html: icon("folder"), style: "display:contents" }), "Save into a folder…") : null;
    const stop = h("button.btn.danger.sm", { type: "button", hidden: true, onclick: () => { st.cancel = true; } }, "Stop");
    controls.stop = stop; controls.go = [goZip, goDir].filter(Boolean);
    clear(controls).append(
      h("div.row.wrap", btn("photo", "Choose photos", pick, "ghost sm")), sum,
      h("div.field", h("span.small.muted", "Format"), chipRow(fmts, st.format, (v) => { st.format = v; store.set("bxFormat", v); lossy(); drawList(); }, "wrap")),
      qWrap, sizeRow, editsRow,
      h("label.field", h("span.small.muted", "File names"), pat, tokens),
      h("label.field", h("span.small.muted", "Location & camera details"), meta),
      wmBox, progress,
      h("div.row.wrap", goZip, goDir, stop),
      h("p.small.muted", "Everything is converted on this device. Big exports are split into several ZIPs of about 400 MB."));
    lossy(); summary();
  }

  async function renderOne(it) {
    if (st.format === "original") return originalForSharing(it, st.metadata);
    const src = await loadBitmap(it);
    const r = normalizeRecipe(st.edits ? getEdit(it.id) || {} : {});
    const { w: fw, h: fh } = rotatedSize(src.width, src.height, r.rotate);
    const crop = r.crop || { w: 1, h: 1 };
    const size = resizeTo(Math.round(fw * crop.w), Math.round(fh * crop.h), st.size === "orig" ? { mode: "original" } : { mode: "long", long: +st.size });
    let canvas = render(src, r, { outW: size.w, outH: size.h });
    if (st.wm.text) { if (!(canvas instanceof HTMLCanvasElement)) { const c = makeCanvas(canvas.width, canvas.height); c.getContext("2d").drawImage(canvas, 0, 0); canvas = c; } drawWatermark(canvas, st.wm); }
    const blob = await encodeCanvas(canvas, { format: st.format, quality: st.quality, metadata: st.metadata, original: it });
    dropBitmaps(it.id);
    return blob;
  }

  async function run(how) {
    if (st.running) return;
    if (!st.items.length) return pick();
    let dir = null;
    if (how === "dir") { try { dir = await window.showDirectoryPicker({ mode: "readwrite", id: "freephotos-export" }); } catch (e) { if (e.name !== "AbortError") toast(e.message); return; } }
    if (st.items.length > 300 && how === "zip" && !(await confirmDialog(`Export ${st.items.length} photos?`, "This can take a while and the ZIPs are built in memory. Keep this tab open.", "Export"))) return;
    await loadLuts();
    st.running = true; st.cancel = false;
    progress.hidden = false; controls.stop.hidden = false; controls.go.forEach((b) => { b.disabled = true; });
    const bar = progress.querySelector("i"), label = progress.querySelector("span");
    const names = uniqueNames(st.items.map((it, i) => outName(it, i)));
    let entries = [], bytes = 0, part = 1, done = 0, failed = 0, total = 0;
    const stamp = new Date().toISOString().slice(0, 10);
    const flush = async (last) => {
      if (!entries.length) return;
      const blob = new Blob(zipParts(entries), { type: "application/zip" });
      const name = `FreePhotos-${stamp}${last && part === 1 ? "" : "-part" + part}.zip`;
      downloadBlob(blob, name); total += blob.size;
      entries = []; bytes = 0; part++;
      await new Promise((r) => setTimeout(r, 400));
    };
    try {
      for (let i = 0; i < st.items.length && !st.cancel; i++) {
        const it = st.items[i];
        label.textContent = `${i + 1} of ${st.items.length}: ${it.name}`;
        bar.style.width = ((i / st.items.length) * 100).toFixed(1) + "%";
        try {
          const blob = await renderOne(it);
          if (!blob) { failed++; continue; }
          if (dir) {
            const fh = await dir.getFileHandle(names[i], { create: true });
            const w = await fh.createWritable(); await w.write(blob); await w.close();
            total += blob.size;
          } else {
            entries.push({ name: names[i], data: new Uint8Array(await blob.arrayBuffer()), date: it.taken });
            bytes += blob.size;
            if (bytes > PART_LIMIT || entries.length >= ZIP_MAX_ENTRIES) await flush(false);
          }
          done++;
        } catch (e) { failed++; console.warn("FreePhotos batch export: a photo failed", e && e.name); }
        await new Promise((r) => setTimeout(r)); // keep the page responsive
      }
      if (!dir) await flush(true);
      bar.style.width = "100%";
      const msg = `${st.cancel ? "Stopped. " : ""}Exported ${done} photo${done === 1 ? "" : "s"} (${fmt.bytes(total)})${failed ? `, ${failed} couldn't be read` : ""}.`;
      label.textContent = msg; toast(msg, { ms: 5000 });
    } catch (e) { toast(e.message || "Export failed."); label.textContent = e.message || "Export failed."; }
    finally { st.running = false; controls.stop.hidden = true; controls.go.forEach((b) => { b.disabled = false; }); }
  }

  build();
  drawList();
  return h("div.page.cr-page.batch-export",
    h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", "Batch export")),
    h("div.cr-layout", left, controls));
}
