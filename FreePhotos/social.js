// Social sizes: one or more photos → square, portrait, story, banner, thumbnail
// and wallpaper versions, cropped where the subject is (saliency-lite smart
// crop from socialmath.js; drag a preview to adjust), or fitted on a blurred /
// colour background. Optional "share card": a caption bar or an overlay in a
// colour picked from the photo. One file or a ZIP; nothing leaves the device.
import { h, clear, icon, toast, downloadBlob, plural, fmt } from "../core/core.js";
import { loadBitmap, makeCanvas, encodeCanvas, FONTS, fontCss } from "./render.js";
import { getEdit, addGenerated } from "./library.js";
import { render } from "./render.js";
import { pickPhotos, chipRow, slider, btn, emptyState } from "./ui.js";
import { shareBlob } from "./share.js";
import { SOCIAL_SIZES, saliencyMap, bestCrop, inkFor, clampCropRect } from "./socialmath.js";
import { zipParts, uniqueNames, ZIP_MAX_ENTRIES } from "./zip.js";
import { store } from "./store.js";

const FITS = [["smart", "Smart crop"], ["centre", "Centre crop"], ["blur", "Fit, blurred edges"], ["colour", "Fit, colour edges"]];

async function sourceOf(it, maxSide) {
  const bmp = await loadBitmap(it, { maxSide: Math.max(maxSide, 1600) });
  const r = getEdit(it.id);
  return r ? render(bmp, r, { maxSide }) : bmp;
}
function analyse(src) {
  const k = Math.min(1, 160 / Math.max(src.width, src.height));
  const c = makeCanvas(src.width * k, src.height * k), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(src, 0, 0, c.width, c.height);
  const id = x.getImageData(0, 0, c.width, c.height);
  let r = 0, g = 0, b = 0; for (let i = 0; i < id.data.length; i += 4) { r += id.data[i]; g += id.data[i + 1]; b += id.data[i + 2]; }
  const n = id.data.length / 4;
  return { map: saliencyMap(id), avg: [r / n, g / n, b / n] };
}
const hex = ([r, g, b]) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const darken = ([r, g, b], k) => [r * k, g * k, b * k];

// Draws one output. st = { fit, caption, captionPos, captionSize, font, cardColour }
export function drawSocial(ctx, W, H, src, a, st, crop) {
  ctx.save();
  const capH = st.caption && st.captionPos === "bar" ? Math.round(H * (0.12 + st.captionSize / 400)) : 0;
  const PH = H - capH;
  const bg = st.cardColour === "auto" ? hex(darken(a.avg, 0.55)) : st.cardColour;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const ar = W / PH;
  if (st.fit === "blur" || st.fit === "colour") {
    if (st.fit === "blur") {
      const k = Math.max(W / src.width, PH / src.height);
      ctx.filter = `blur(${Math.round(Math.max(W, PH) / 40)}px) brightness(0.8)`;
      ctx.drawImage(src, (W - src.width * k) / 2 - 20, (PH - src.height * k) / 2 - 20, src.width * k + 40, src.height * k + 40);
      ctx.filter = "none";
    }
    const k = Math.min(W / src.width, PH / src.height);
    ctx.drawImage(src, (W - src.width * k) / 2, (PH - src.height * k) / 2, src.width * k, src.height * k);
  } else {
    const c = crop || (st.fit === "smart" ? bestCrop(a.map, ar) : centreCrop(src, ar)); // the map has the source aspect, so the same ratio applies
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, c.x * src.width, c.y * src.height, c.w * src.width, c.h * src.height, 0, 0, W, PH);
  }
  if (st.caption) {
    const size = Math.round(Math.min(W, H) * (0.035 + st.captionSize / 1500));
    ctx.font = `700 ${size}px ${fontCss(st.font)}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const lines = wrap(ctx, st.caption, W * 0.86).slice(0, 4);
    const lh = size * 1.22;
    if (st.captionPos === "bar") {
      ctx.fillStyle = bg; ctx.fillRect(0, PH, W, capH);
      const rgb = bg.match(/\w\w/g).map((x) => parseInt(x, 16));
      ctx.fillStyle = inkFor(...rgb);
      lines.forEach((l, i) => ctx.fillText(l, W / 2, PH + capH / 2 + (i - (lines.length - 1) / 2) * lh));
    } else {
      const y0 = PH - lh * lines.length - size;
      const grd = ctx.createLinearGradient(0, y0 - size * 2, 0, H);
      grd.addColorStop(0, "rgba(0,0,0,0)"); grd.addColorStop(1, "rgba(0,0,0,.65)");
      ctx.fillStyle = grd; ctx.fillRect(0, y0 - size * 2, W, H - y0 + size * 2);
      ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = size / 4;
      lines.forEach((l, i) => ctx.fillText(l, W / 2, y0 + lh * (i + 0.5)));
    }
  }
  ctx.restore();
}
function centreCrop(src, ar) {
  const sar = src.width / src.height;
  return sar > ar ? { x: (1 - ar / sar) / 2, y: 0, w: ar / sar, h: 1 } : { x: 0, y: (1 - sar / ar) / 2, w: 1, h: sar / ar };
}
function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/)) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
    out.push(line);
  }
  return out;
}

export function socialPage(items = []) {
  const st = {
    items: items.slice(0, 12), cur: 0,
    sizes: new Set(store.get("socialSizes", ["square", "portrait", "story"])),
    fit: store.get("socialFit", "smart"), caption: "", captionPos: "bar", captionSize: 30, font: FONTS[0].id, cardColour: "auto",
    nudges: new Map(), // `${itemId}|${sizeId}` → crop rect
  };
  const srcs = new Map(), info = new Map();
  const previews = h("div.so-grid");
  const controls = h("div.cr-controls");
  const page = h("div.page.cr-page.so-page",
    h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", "Social sizes")),
    h("div.cr-layout", h("div.cr-stage.so-stage", previews), controls));

  async function ensure(it) {
    if (!srcs.has(it.id)) { const s = await sourceOf(it, 1600); srcs.set(it.id, s); info.set(it.id, analyse(s)); }
    return [srcs.get(it.id), info.get(it.id)];
  }
  // smart crop in source fractions for an output aspect (the map has the source's aspect)
  const cropFor = (it, size, src, a) => {
    const key = it.id + "|" + size.id;
    if (st.nudges.has(key)) return st.nudges.get(key);
    const ar = size.w / (size.h - (st.caption && st.captionPos === "bar" ? Math.round(size.h * (0.12 + st.captionSize / 400)) : 0));
    return st.fit === "smart" ? bestCrop(a.map, ar) : centreCrop(src, ar);
  };
  async function drawPreviews() {
    clear(previews);
    const it = st.items[st.cur];
    if (!it) { previews.append(emptyState("aspect", "Social sizes", "Pick photos to make square, story, banner and other sizes with a smart crop.", btn("photo", "Choose photos", choose, "primary"))); return; }
    previews.append(h("div.loading", h("div.spinner")));
    let src, a;
    try { [src, a] = await ensure(it); } catch (e) { clear(previews).append(emptyState("warning", "Couldn't load this photo", e.message)); return; }
    clear(previews);
    const sizes = SOCIAL_SIZES.filter((s) => st.sizes.has(s.id));
    if (!sizes.length) { previews.append(h("p.muted", "Choose at least one size.")); return; }
    for (const size of sizes) {
      const k = Math.min(1, 360 / Math.max(size.w, size.h));
      const c = makeCanvas(size.w * k, size.h * k);
      c.className = "so-canvas";
      c.setAttribute("role", "img"); c.setAttribute("aria-label", size.name + " preview");
      const paint = () => drawSocial(c.getContext("2d"), c.width, c.height, src, a, st, st.fit === "smart" || st.fit === "centre" ? cropFor(it, size, src, a) : null);
      paint();
      if (st.fit === "smart" || st.fit === "centre") {
        c.style.cursor = "grab"; c.title = "Drag to move the crop";
        c.addEventListener("pointerdown", (e) => {
          c.setPointerCapture(e.pointerId);
          const start = [e.clientX, e.clientY], c0 = { ...cropFor(it, size, src, a) }, b = c.getBoundingClientRect();
          const mv = (ev) => { const nx = c0.x - ((ev.clientX - start[0]) / b.width) * c0.w, ny = c0.y - ((ev.clientY - start[1]) / b.height) * c0.h; st.nudges.set(it.id + "|" + size.id, clampCropRect({ ...c0, x: nx, y: ny })); paint(); };
          const up = () => { c.removeEventListener("pointermove", mv); c.removeEventListener("pointerup", up); };
          c.addEventListener("pointermove", mv); c.addEventListener("pointerup", up);
        });
      }
      previews.append(h("figure.so-fig", c, h("figcaption.small", h("strong", size.name), ` ${size.w}×${size.h}`, h("span.muted", " · " + size.hint))));
    }
  }
  async function choose() {
    const got = await pickPhotos({ title: "Choose up to 12 photos", min: 1, max: 12, preselect: st.items.map((i) => i.id) });
    if (got.length) { st.items = got; st.cur = 0; build(); drawPreviews(); }
  }
  async function renderAll(onlyCurrent = false) {
    const outs = [];
    const sizes = SOCIAL_SIZES.filter((s) => st.sizes.has(s.id));
    for (const it of onlyCurrent ? [st.items[st.cur]] : st.items) {
      const src = await sourceOf(it, 2600);
      const a = info.get(it.id) || analyse(src);
      for (const size of sizes) {
        const c = makeCanvas(size.w, size.h);
        drawSocial(c.getContext("2d"), size.w, size.h, src, a, st, st.fit === "smart" || st.fit === "centre" ? cropFor(it, size, src, a) : null);
        const blob = await encodeCanvas(c, { format: "image/jpeg", quality: 90 });
        outs.push({ blob, name: it.name.replace(/\.[^.]+$/, "") + "-" + size.id + ".jpg", taken: it.taken, copyOf: it.id });
      }
    }
    return outs;
  }
  const busyRun = async (fn) => { const t = toast("Rendering…", { ms: 120000 }); try { await fn(); } catch (e) { toast(e.message || "Couldn't make the images."); } finally { t.remove(); } };
  function build() {
    const sizeChips = h("div.chips.wrap", SOCIAL_SIZES.map((s) => {
      const b = h("button.chip" + (st.sizes.has(s.id) ? ".on" : ""), { type: "button", "aria-pressed": String(st.sizes.has(s.id)), title: `${s.w}×${s.h} · ${s.hint}`, onclick: () => { if (st.sizes.has(s.id)) st.sizes.delete(s.id); else st.sizes.add(s.id); b.classList.toggle("on"); b.setAttribute("aria-pressed", String(st.sizes.has(s.id))); store.set("socialSizes", [...st.sizes]); drawPreviews(); } }, s.name);
      return b;
    }));
    const cap = h("textarea.input.so-caption", { rows: 2, placeholder: "Caption (optional): makes a share card", value: st.caption, oninput: () => { st.caption = cap.value; schedule(); } });
    const n = st.items.length * st.sizes.size;
    clear(controls).append(
      h("div.row.wrap", btn("photo", st.items.length ? "Change photos" : "Choose photos", choose, "ghost sm"), h("span.small.muted", plural(st.items.length, "photo"))),
      st.items.length > 1 ? h("div.chips.wrap", st.items.map((it, i) => h("button.chip" + (i === st.cur ? ".on" : ""), { type: "button", onclick: () => { st.cur = i; build(); drawPreviews(); } }, String(i + 1)))) : null,
      h("h4.ed-sub", "Sizes"), sizeChips,
      h("h4.ed-sub", "Framing"), chipRow(FITS, st.fit, (v) => { st.fit = v; store.set("socialFit", v); drawPreviews(); }),
      st.nudges.size ? h("button.btn.ghost.sm", { type: "button", onclick: () => { st.nudges.clear(); build(); drawPreviews(); } }, "Reset crops") : null,
      h("h4.ed-sub", "Share card"), cap,
      chipRow([["bar", "Caption bar"], ["overlay", "On the photo"]], st.captionPos, (v) => { st.captionPos = v; drawPreviews(); }),
      slider({ label: "Text size", min: 0, max: 100, value: st.captionSize, format: String, reset: 30, onChange: (v) => { st.captionSize = v; drawPreviews(); } }),
      h("label.field", h("span.small.muted", "Font"), (() => { const s = h("select.input", { onchange: () => { st.font = s.value; drawPreviews(); } }, FONTS.map((f) => h("option", { value: f.id, selected: f.id === st.font }, f.label || f.name || f.id))); return s; })()),
      h("label.field", h("span.small.muted", "Card colour"), (() => { const s = h("select.input", { onchange: () => { st.cardColour = s.value === "pick" ? (col.value || "#222222") : s.value; col.hidden = s.value !== "pick"; drawPreviews(); } }, h("option", { value: "auto" }, "From the photo"), h("option", { value: "#ffffff" }, "White"), h("option", { value: "#111111" }, "Black"), h("option", { value: "pick" }, "Choose…")); return s; })()),
      col,
      h("div.row.wrap.out-actions",
        h("button.btn.primary", { type: "button", disabled: !n, onclick: () => busyRun(async () => {
          const outs = await renderAll();
          if (outs.length === 1) { downloadBlob(outs[0].blob, outs[0].name); return; }
          const names = uniqueNames(outs.map((o) => o.name));
          const entries = await Promise.all(outs.map(async (o, i) => ({ name: names[i], data: new Uint8Array(await o.blob.arrayBuffer()), date: o.taken })));
          const zip = new Blob(zipParts(entries.slice(0, ZIP_MAX_ENTRIES)), { type: "application/zip" }); // can't reach the limit in practice (photos × sizes)
          downloadBlob(zip, "freephotos-social-" + new Date().toISOString().slice(0, 10) + ".zip");
          toast(`Saved ${plural(outs.length, "image")} in a ZIP (${fmt.bytes(zip.size)}).`);
        }) }, n > 1 ? `Download ${n} (ZIP)` : "Download"),
        h("button.btn", { type: "button", disabled: !n, onclick: () => busyRun(async () => { const outs = await renderAll(); for (const o of outs) await addGenerated(o.blob, o.name, { taken: o.taken, copyOf: o.copyOf }); toast(`Saved ${plural(outs.length, "image")} to your library.`); }) }, "Save to library"),
        h("button.btn.ghost", { type: "button", disabled: !n, onclick: () => busyRun(async () => { const outs = await renderAll(true); if (outs[0]) shareBlob(outs[0].blob, outs[0].name, "Photo"); }) }, "Share")),
      h("p.small.muted", "Smart crop looks for detail, colour and faces-like tones to keep the subject in frame. Drag a preview to adjust it."));
  }
  const col = h("input.input", { type: "color", value: "#222222", hidden: true, oninput: () => { st.cardColour = col.value; schedule(); } });
  let t = 0; const schedule = () => { clearTimeout(t); t = setTimeout(drawPreviews, 200); };
  build(); drawPreviews();
  return page;
}
