// Design: a Canva / Photopea-lite designer. Social posts, cards, posters and
// thumbnails from templates or a blank canvas, with photo, text, sticker and
// shape layers, a layers panel, snapping, undo/redo, frames and export.
// Everything happens on this device: photos are read from the library (or a
// local file, kept in IndexedDB) and never uploaded. Pure maths: designmath.js.
import { h, icon, iconBtn, clear, toast, confirmDialog, promptDialog, menu, device, pickFiles, downloadBlob, debounce, fmt } from "../core/core.js";
import { db, files } from "./store.js";
import { lib, getEdit, decodeBitmap } from "./library.js";
import { loadBitmap, render, makeCanvas, roundRect, encodeCanvas, FORMATS, canEncode, drawOverlays, overlayBox, FONTS } from "./render.js";
import { STICKERS, stickerSVG } from "./stickers.js";
import { chipRow, slider, swatches, pickPhotos, btn, thumbImg } from "./ui.js";
import { outputActions } from "./share.js";
import * as DM from "./designmath.js";
export { TEMPLATES } from "./designmath.js";

const { TEMPLATES, SIZES, clamp } = DM;
const PREV_MAX = device.lowEnd ? 1200 : 1800;
const KEY = "design:", ASSET = "design-asset:";
const svgI = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const P = {
  up: "M7 14l5-5 5 5z", down: "M7 10l5 5 5-5z",
  lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z",
  unlock: "M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h1.9c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm0 12H6V10h12v10z",
  eye: "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z",
  eyeOff: "M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z",
};
const sBtn = (path, label, onclick, cls = "") => h("button.icon-btn.sm" + (cls ? "." + cls : ""), { type: "button", title: label, "aria-label": label, onclick, html: svgI(path) });
const EMOJI = ["❤️", "⭐", "🎉", "🔥", "😍", "😂", "👍", "🌸", "🌈", "☀️", "🎂", "🎈", "✈️", "📍", "🍕", "☕"];
const GRADIENTS = [["#ff3d6e", "#ff9a3d", 135], ["#4facfe", "#00f2fe", 135], ["#43e97b", "#38f9d7", 135], ["#fa709a", "#fee140", 135], ["#30cfd0", "#330867", 180], ["#a18cd1", "#fbc2eb", 180], ["#0f2027", "#2c5364", 180], ["#f6d365", "#fda085", 120], ["#232526", "#414345", 180], ["#ffecd2", "#fcb69f", 180]];
const canFilter = (() => { let ok = null; return () => { if (ok == null) { try { const c = makeCanvas(1, 1).getContext("2d"); c.filter = "sepia(1)"; ok = c.filter === "sepia(1)"; } catch { ok = false; } } return ok; }; })();
const field = (label, ...kids) => h("div.field", h("span", label), ...kids);
const toggleChip = (label, on, fn) => {
  const b = h("button.chip" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(!!on), onclick: () => { const v = !b.classList.contains("on"); b.classList.toggle("on", v); b.setAttribute("aria-pressed", String(v)); fn(v); } }, label);
  return b;
};

// Focus rings on the canvas only for keyboard / remote users.
let lastKeyboard = false;
addEventListener("keydown", (e) => { if (e.key === "Tab" || e.key.startsWith("Arrow")) lastKeyboard = true; }, true);
addEventListener("pointerdown", () => { lastKeyboard = false; }, true);

/* --------------------------------------------------------------- sources */

const srcKey = (s) => s.kind + ":" + s.id;
const own = (src, maxSide) => {
  // copy into our own canvas (library bitmaps are cached and may be closed later)
  const k = maxSide ? Math.min(1, maxSide / Math.max(src.width, src.height)) : 1;
  const c = makeCanvas(src.width * k, src.height * k), ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
};
async function loadSrc(src, maxSide) {
  if (src.kind === "item") {
    const it = lib.items.get(src.id);
    if (!it || it.trashed) throw new Error("This photo isn't in your library any more.");
    const bmp = await loadBitmap(it, { maxSide: Math.max(maxSide, 1600) });
    const r = getEdit(it.id);
    return r ? render(bmp, r, { maxSide }) : own(bmp, maxSide);
  }
  const blob = await files.get("blobs", ASSET + src.id);
  if (!blob) throw new Error("This file isn't on this device any more.");
  const bmp = await decodeBitmap(blob);
  const c = own(bmp, maxSide);
  bmp.close && bmp.close();
  return c;
}
const prev = new Map(); // srcKey → { img } | { err } | { loading: Promise }
function ensureSrc(src, onReady) {
  const k = srcKey(src);
  const e = prev.get(k);
  if (e) { if (e.loading) e.loading.then(onReady); return; }
  const p = loadSrc(src, PREV_MAX).then((img) => { prev.set(k, { img }); }, (err) => { prev.set(k, { err: err.message }); });
  prev.set(k, { loading: p });
  p.then(onReady);
  while (prev.size > 40) prev.delete(prev.keys().next().value);
}
const prevImg = (src) => (prev.get(srcKey(src)) || {}).img || null;
const prevErr = (src) => (prev.get(srcKey(src)) || {}).err || null;

/* --------------------------------------------------------------- drawing */

function drawBg(ctx, bg, W, H) {
  if (bg.type === "none") return;
  if (bg.type === "linear") { const g = DM.gradientLine(bg.angle, W, H), gr = ctx.createLinearGradient(g.x0, g.y0, g.x1, g.y1); gr.addColorStop(0, bg.c1); gr.addColorStop(1, bg.c2); ctx.fillStyle = gr; }
  else if (bg.type === "radial") { const gr = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2); gr.addColorStop(0, bg.c1); gr.addColorStop(1, bg.c2); ctx.fillStyle = gr; }
  else ctx.fillStyle = bg.c1;
  ctx.fillRect(0, 0, W, H);
}
function drawPlaceholder(ctx, w, hh, M, note) {
  const g = ctx.createLinearGradient(-w / 2, -hh / 2, w / 2, hh / 2);
  g.addColorStop(0, "#c9cdd8"); g.addColorStop(1, "#e6e8ee");
  ctx.fillStyle = g; ctx.fillRect(-w / 2, -hh / 2, w, hh);
  const s = Math.min(w, hh) * 0.28;
  ctx.fillStyle = "rgba(60,64,80,.35)";
  ctx.beginPath(); ctx.moveTo(-s, s * 0.55); ctx.lineTo(-s * 0.3, -s * 0.25); ctx.lineTo(s * 0.1, s * 0.2); ctx.lineTo(s * 0.45, -s * 0.05); ctx.lineTo(s, s * 0.55); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.45, -s * 0.5, s * 0.17, 0, Math.PI * 2); ctx.fill();
  if (note && Math.min(w, hh) > M * 0.12) {
    ctx.font = `600 ${Math.max(9, M * 0.028)}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(40,44,60,.7)"; ctx.fillText(note, 0, s * 0.95, w * 0.9);
  }
}
function drawImageLayer(ctx, L, W, H, getImg, mode) {
  const M = Math.min(W, H), w = L.w * W, hh = L.h * H;
  const img = L.src ? getImg(L.src) : null;
  if (!img && mode === "export") return false;
  ctx.save();
  ctx.translate(L.x * W, L.y * H);
  if (L.rot) ctx.rotate((L.rot * Math.PI) / 180);
  if (L.opacity < 1) ctx.globalAlpha = Math.max(0, L.opacity);
  if (L.blend && L.blend !== "normal") ctx.globalCompositeOperation = L.blend;
  const r = Math.min(L.radius * Math.min(w, hh), w / 2, hh / 2);
  const path = () => (r > 0.5 ? roundRect(ctx, -w / 2, -hh / 2, w, hh, r) : (ctx.beginPath(), ctx.rect(-w / 2, -hh / 2, w, hh)));
  if (L.shadow) {
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = M * 0.03; ctx.shadowOffsetY = M * 0.01;
    ctx.fillStyle = L.border > 0 ? L.borderColor : "#888"; path(); ctx.fill(); ctx.restore();
  }
  ctx.save();
  path(); ctx.clip();
  if (img) {
    const c = DM.coverRect(img.width, img.height, w, hh, L.zoom, L.ox, L.oy);
    if (L.filter !== "none" && canFilter()) ctx.filter = DM.filterCss(L.filter, L.blur, M);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, -w / 2, -hh / 2, w, hh);
    ctx.filter = "none";
  } else drawPlaceholder(ctx, w, hh, M, mode === "thumb" ? "" : L.src ? (prevErr(L.src) ? "Photo not found" : "Loading…") : "Add photo");
  if (L.border > 0) { ctx.lineWidth = L.border * M * 2; ctx.strokeStyle = L.borderColor; path(); ctx.stroke(); }
  ctx.restore();
  ctx.restore();
  return true;
}
function drawFrame(ctx, f, W, H) {
  if (!f || f.type === "none") return;
  const M = Math.min(W, H), s = f.size * M;
  ctx.save();
  ctx.fillStyle = f.color;
  const ring = (t, r, b, l, rad = 0) => { ctx.beginPath(); ctx.rect(0, 0, W, H); if (rad) { roundRect(ctx, l, t, W - l - r, H - t - b, rad); } else ctx.rect(l, t, W - l - r, H - t - b); ctx.fill("evenodd"); };
  if (f.type === "solid") ring(s, s, s, s);
  else if (f.type === "double") {
    ring(s * 0.55, s * 0.55, s * 0.55, s * 0.55);
    const i = s * 1.05, lw = Math.max(1, s * 0.22);
    ctx.lineWidth = lw; ctx.strokeStyle = f.color; ctx.strokeRect(i + lw / 2, i + lw / 2, W - 2 * i - lw, H - 2 * i - lw);
  } else if (f.type === "rounded") {
    // a single path with an even-odd hole, so the corners curve inwards
    ctx.beginPath(); ctx.rect(0, 0, W, H); roundRect(ctx, s, s, W - 2 * s, H - 2 * s, s * 1.6); ctx.fill("evenodd");
  } else if (f.type === "polaroid") ring(s, s, s * 3.6, s);
  else if (f.type === "film") {
    const horiz = W >= H, band = s * 2.2;
    ctx.fillStyle = "#111";
    if (horiz) { ctx.fillRect(0, 0, W, band); ctx.fillRect(0, H - band, W, band); } else { ctx.fillRect(0, 0, band, H); ctx.fillRect(W - band, 0, band, H); }
    ctx.fillStyle = f.color === "#111" || f.color === "#111111" ? "#eee" : f.color;
    const len = horiz ? W : H, hw = band * 0.42, hh = band * 0.32, step = band * 0.95, n = Math.floor(len / step);
    const off = (len - (n - 1) * step) / 2;
    for (let i = 0; i < n; i++) {
      const p = off + i * step;
      for (const q of [band / 2, (horiz ? H : W) - band / 2]) { horiz ? roundRect(ctx, p - hw / 2, q - hh / 2, hw, hh, hh * 0.25) : roundRect(ctx, q - hh / 2, p - hw / 2, hh, hw, hh * 0.25); ctx.fill(); }
    }
  }
  ctx.restore();
}
// mode: "preview" (placeholders + notes), "thumb" (placeholders), "export" (empty frames left out)
function drawDesign(canvas, d, getImg, mode = "preview") {
  const ctx = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawBg(ctx, d.bg, W, H);
  let skipped = 0;
  for (const L of d.layers) {
    if (L.hidden) continue;
    if (L.type === "image") { if (!drawImageLayer(ctx, L, W, H, getImg, mode)) skipped++; }
    else drawOverlays(canvas, [L]);
  }
  drawFrame(ctx, d.frame, W, H);
  return skipped;
}
function layerBox(L, W, H) {
  if (L.type === "image") return { cx: L.x * W, cy: L.y * H, w: L.w * W, h: L.h * H, rot: L.rot || 0 };
  const b = overlayBox(L, W, H, Math.min(W, H));
  return b ? { ...b, rot: L.type === "shape" ? 0 : b.rot } : null;
}
function thumbCanvas(d, long, getImg = prevImg) {
  const f = DM.fitSize(d.w, d.h, long, long);
  const c = makeCanvas(f.w, f.h);
  drawDesign(c, d, getImg, "thumb");
  return c;
}

/* --------------------------------------------------------------- storage */

let lastSave = Promise.resolve();
async function savedDesigns() {
  await lastSave.catch(() => {});
  try { return (await db.entries("meta")).filter(([k, v]) => typeof k === "string" && k.startsWith(KEY) && v && v.w).map(([, v]) => v).sort((a, b) => (b.updated || 0) - (a.updated || 0)); }
  catch { return []; }
}
async function deleteDesign(id) {
  const all = await savedDesigns();
  const me = all.find((x) => x.id === id);
  await db.del("meta", KEY + id);
  if (!me) return;
  const keep = new Set(all.filter((x) => x.id !== id).flatMap((x) => DM.usedAssetIds(x)));
  for (const a of DM.usedAssetIds(me)) if (!keep.has(a)) await files.del("blobs", ASSET + a).catch(() => {});
}

/* ------------------------------------------------------------------ page */

export function designPage(items = []) {
  const pre = (items || []).filter((i) => i && i.kind === "image");
  const page = h("div.page.cr-page.design-page");
  let cleanup = null;
  const head = (title, ...tools) => h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", title), tools.length ? h("div.row.head-tools", tools) : null);
  for (const it of pre) ensureSrc({ kind: "item", id: it.id }, () => {});

  function showStart() {
    cleanup && cleanup(); cleanup = null;
    const recent = h("div.dz-recent");
    const gallery = templateGallery((tpl) => open(DM.instantiateTemplate(tpl, pre.map((i) => i.id))), pre);
    const cw = h("input.input", { type: "number", min: String(DM.MIN_SIDE), max: String(DM.MAX_SIDE), value: "1080", "aria-label": "Width in pixels" });
    const ch = h("input.input", { type: "number", min: String(DM.MIN_SIDE), max: String(DM.MAX_SIDE), value: "1080", "aria-label": "Height in pixels" });
    const custom = () => { const s = DM.parseSize(cw.value + "x" + ch.value); if (!s) { toast(`Use ${DM.MIN_SIDE} to ${DM.MAX_SIDE} pixels per side.`); return; } blank(s.w, s.h); };
    const blank = (w, hh) => {
      const d = DM.blankDesign(w, hh, { name: DM.sizeName(w, hh) === "Custom" ? "Untitled design" : DM.sizeName(w, hh) });
      addPhotoLayers(d, pre.map((i) => ({ kind: "item", id: i.id, name: i.name })));
      open(d);
    };
    clear(page).append(
      head("Design", btn("upload", "Import design", () => importDesign(open), "ghost sm")),
      h("p.muted", "Posts, stories, cards, posters and thumbnails, made on this device. Your photos are never uploaded."),
      pre.length ? h("p.dz-note", `${pre.length} photo${pre.length > 1 ? "s" : ""} chosen: they fill the template's photo frames.`) : null,
      recent,
      h("h2.dz-h", "Templates"), gallery,
      h("h2.dz-h", "Blank canvas"),
      h("div.dz-sizes", SIZES.map((s) => {
        const f = DM.fitSize(s.w, s.h, 44, 44);
        return h("button.dz-size", { type: "button", onclick: () => blank(s.w, s.h) }, h("span.dz-ratio", h("i", { style: { width: f.w + "px", height: f.h + "px" } })), h("span.dz-size-t", h("b", s.name), h("span.small.muted", `${s.w} × ${s.h}`)));
      })),
      h("form.row.wrap.dz-custom", { onsubmit: (e) => { e.preventDefault(); custom(); } }, h("span.small.muted", "Custom"), cw, h("span", "×"), ch, h("span.small.muted", "px"), h("button.btn.sm", { type: "submit" }, "Create")));
    savedDesigns().then((list) => {
      if (!list.length || !page.isConnected) return;
      recent.append(h("h2.dz-h", "Recent designs"), h("div.dz-recent-list", list.slice(0, 24).map((d) => h("div.dz-rcard",
        h("button.dz-rthumb", { type: "button", "aria-label": "Open " + d.name, onclick: () => { try { open(DM.normalizeDesign(d)); } catch (e) { toast(e.message); } } }, d.thumb ? h("img", { src: d.thumb, alt: "" }) : h("span", { html: icon("photo") })),
        h("div.dz-rmeta", h("b.ellipsis", d.name), h("span.small.muted", `${d.w} × ${d.h} · ${fmt.ago(d.updated)}`)),
        iconBtn("delete", "Delete " + d.name, async (e) => {
          const card = e.currentTarget.closest(".dz-rcard");
          if (!(await confirmDialog("Delete design?", `"${d.name}" will be removed from this device. Photos in your library are not affected.`, "Delete", true))) return;
          await deleteDesign(d.id); card.remove(); toast("Design deleted.");
        }, "sm")))));
    });
  }
  function open(d) { cleanup && cleanup(); clear(page); cleanup = editor(page, d, { pre, head, showStart, open }); }
  showStart();
  return page;
}

function templateGallery(onPick, pre = []) {
  const grid = h("div.dz-templates");
  const ids = pre.map((i) => i.id);
  for (const tpl of TEMPLATES) {
    const holder = h("span.dz-tthumb");
    const paint = () => clear(holder).append(thumbCanvas(DM.instantiateTemplate(tpl, ids), 220));
    grid.append(h("button.dz-tcard", { type: "button", onclick: () => onPick(tpl), title: `${tpl.name} (${tpl.w} × ${tpl.h})` }, holder, h("span.dz-tname", tpl.name), h("span.small.muted", DM.sizeName(tpl.w, tpl.h))));
    paint();
    for (const id of ids) ensureSrc({ kind: "item", id }, () => { if (grid.isConnected) paint(); });
  }
  return grid;
}

function addPhotoLayers(d, srcs, near = null) {
  const rest = DM.fillSlots(d, srcs);
  if (!rest.length) return [];
  const M = Math.min(d.w, d.h);
  const cells = rest.length === 1 ? [{ x: near ? near[0] : 0.5, y: near ? near[1] : 0.5, w: 0.7, h: 0.7 }] : DM.gridRects(rest.length);
  const added = rest.map((src, i) => {
    const c = cells[i];
    const s = Math.min(c.w * d.w, c.h * d.h) / M; // square-ish frame relative to the short side
    const L = DM.withDefaults({ type: "image", src, x: c.x, y: c.y, w: (s * M) / d.w, h: (s * M) / d.h });
    d.layers.push(L);
    return L;
  });
  return added;
}

async function importDesign(open) {
  const [f] = await pickFiles({ accept: ".json,.fpdesign,application/json", multiple: false });
  if (!f) return;
  if (f.size > DM.MAX_DESIGN_BYTES) { toast("This design file is too big."); return; } // checked before reading it
  try {
    const d = DM.parseDesignFile(await f.text());
    for (const L of d.layers) if (L.type === "image" && L.src && L.src.kind === "item" && !lib.items.has(L.src.id)) L.src = null;
    open(d);
    toast("Design imported.");
  } catch (e) { toast(e.message); }
}

/* ---------------------------------------------------------------- editor */

function editor(page, design, { pre, head, showStart, open }) {
  let d = design;
  let selId = null, panMode = false, guides = null, tab = "templates", lastTab = "templates";
  const hist = DM.makeHistory(100);
  const snap = () => { const { thumb, ...rest } = d; void thumb; return JSON.stringify(rest); };
  hist.reset(snap());
  const sel = () => d.layers.find((L) => L.id === selId) || null;

  /* ---- DOM ---- */
  const cv = makeCanvas(10, 10);
  cv.className = "dz-canvas";
  cv.tabIndex = 0;
  cv.setAttribute("aria-label", "Design canvas. Select a layer, then use the arrow keys to move it.");
  const stage = h("div.dz-stage", cv);
  const tabsEl = h("div.dz-tabs", { role: "tablist" });
  const body = h("div.dz-body");
  const panel = h("aside.dz-panel", tabsEl, body);
  const nameIn = h("input.input.dz-name", { value: d.name, "aria-label": "Design name", maxlength: "120", onchange: () => { d.name = nameIn.value.trim() || "Untitled design"; nameIn.value = d.name; commit(true); } });
  const undoB = iconBtn("undo", "Undo (Ctrl+Z)", () => undo(), "sm"), redoB = iconBtn("redo", "Redo (Ctrl+Shift+Z)", () => redo(), "sm");
  const status = h("span.small.muted.dz-status", "");
  page.append(head("Design", nameIn, undoB, redoB, status, btn("", "Designs", async () => { await saveNow(); showStart(); }, "ghost sm")), h("div.dz-layout", stage, panel));
  const updUndo = () => { undoB.disabled = !hist.canUndo; redoB.disabled = !hist.canRedo; };
  updUndo();

  /* ---- sources & painting ---- */
  const ensureAll = () => { for (const L of d.layers) if (L.type === "image" && L.src) ensureSrc(L.src, () => { if (page.isConnected) { paint(); if (tab === "layers") buildPanel(); } }); };
  let raf = 0, ps = 1;
  const fit = () => {
    const r = stage.getBoundingClientRect();
    const pad = 16, f = DM.fitSize(d.w, d.h, Math.max(50, r.width - pad * 2), Math.max(50, r.height - pad * 2));
    const dpr = Math.min(2, devicePixelRatio || 1);
    let pw = f.w * dpr, ph = f.h * dpr;
    const k = Math.min(1, 2200 / Math.max(pw, ph));
    pw = Math.max(1, Math.round(pw * k)); ph = Math.max(1, Math.round(ph * k));
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    cv.style.width = Math.round(f.w) + "px"; cv.style.height = Math.round(f.h) + "px";
    ps = pw / Math.max(1, f.w);
  };
  function paint() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (!page.isConnected) return;
      fit();
      drawDesign(cv, d, prevImg, "preview");
      const ctx = cv.getContext("2d"), W = cv.width, H = cv.height;
      if (guides) {
        ctx.save(); ctx.strokeStyle = "#ff2d95"; ctx.lineWidth = Math.max(1, ps); ctx.setLineDash([6 * ps, 4 * ps]);
        for (const x of guides.gx) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (const y of guides.gy) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        ctx.restore();
      }
      const L = sel();
      if (L && !L.hidden) drawSelection(ctx, L, layerBox(L, W, H));
    });
  }
  function drawSelection(ctx, L, b) {
    if (!b) return;
    const pan = panMode && L.type === "image";
    ctx.save();
    ctx.translate(b.cx, b.cy); ctx.rotate((b.rot * Math.PI) / 180);
    ctx.lineWidth = 1.5 * ps;
    ctx.strokeStyle = "#fff"; ctx.setLineDash([5 * ps, 4 * ps]); ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.strokeStyle = pan ? "#ffb300" : L.locked ? "#8e8e93" : "#c026d3"; ctx.lineDashOffset = 4.5 * ps; ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.setLineDash([]);
    if (!L.locked && !pan) {
      const s = 5 * ps;
      ctx.fillStyle = "#fff"; ctx.strokeStyle = "#c026d3"; ctx.lineWidth = 1.5 * ps;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.beginPath(); ctx.rect((x * b.w) / 2 - s, (y * b.h) / 2 - s, s * 2, s * 2); ctx.fill(); ctx.stroke(); }
      if (DM.canRotate(L)) {
        const off = 26 * ps;
        ctx.beginPath(); ctx.moveTo(0, -b.h / 2); ctx.lineTo(0, -b.h / 2 - off + s); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -b.h / 2 - off, s * 1.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ---- history & saving ---- */
  let ct = 0;
  function commit(now = false) {
    clearTimeout(ct);
    const f = () => { ct = 0; if (hist.push(snap())) { updUndo(); scheduleSave(); } };
    if (now) f(); else ct = setTimeout(f, 250);
  }
  const restore = (s) => {
    if (!s) return;
    const keep = d.id, thumb = d.thumb;
    d = DM.normalizeDesign(JSON.parse(s)); d.id = keep; d.thumb = thumb;
    if (!sel()) { selId = null; panMode = false; }
    nameIn.value = d.name;
    updUndo(); ensureAll(); buildTabs(); buildPanel(); paint(); scheduleSave();
  };
  function undo() { if (ct) commit(true); restore(hist.undo()); }
  function redo() { if (ct) commit(true); restore(hist.redo()); }
  let saving = null;
  async function saveNow() {
    clearTimeout(saveT); saveT = 0;
    const run = async () => {
      try {
        d.updated = Date.now();
        try { d.thumb = thumbCanvas(d, 260).toDataURL("image/jpeg", 0.75); } catch {}
        await db.put("meta", KEY + d.id, JSON.parse(JSON.stringify(d)));
        status.textContent = "Saved";
      } catch (e) { status.textContent = "Not saved"; toast("Couldn't save the design: " + (e.message || e)); }
    };
    saving = lastSave = (saving || Promise.resolve()).then(run);
    return saving;
  }
  let saveT = 0;
  const scheduleSave = () => { status.textContent = "Saving…"; clearTimeout(saveT); saveT = setTimeout(saveNow, 1200); };

  /* ---- layer operations ---- */
  function select(id, { toEdit = true } = {}) {
    if (selId !== id) panMode = false;
    selId = id;
    if (id) cv.dataset.nav = "off"; else cv.removeAttribute("data-nav");
    buildTabs();
    if (id && toEdit && tab !== "edit" && tab !== "layers") { lastTab = tab; tab = "edit"; }
    if (!id && tab === "edit") tab = lastTab === "edit" ? "elements" : lastTab;
    buildTabs(); buildPanel(); paint();
  }
  function addLayer(L, { edit = true } = {}) {
    const o = DM.withDefaults(L);
    d.layers.push(o);
    commit(true);
    select(o.id, { toEdit: edit });
    return o;
  }
  function removeSel() {
    const L = sel(); if (!L) return;
    d.layers = d.layers.filter((x) => x !== L);
    selId = null; commit(true); select(null);
  }
  function duplicateSel() {
    const L = sel(); if (!L) return;
    const c = DM.duplicateLayer(L);
    d.layers.splice(d.layers.indexOf(L) + 1, 0, c);
    commit(true); select(c.id);
  }
  function restack(L, to) {
    const i = d.layers.indexOf(L); if (i < 0) return;
    d.layers = DM.moveIndex(d.layers, i, to);
    commit(true); buildPanel(); paint();
  }
  function nudge(dx, dy) {
    const L = sel(); if (!L || L.locked) return;
    DM.moveLayerBy(L, { ...L }, dx / d.w, dy / d.h);
    commit(); paint();
  }
  function align(where) {
    const L = sel(); if (!L || L.locked) return;
    const W = cv.width, H = cv.height, a = DM.aabb(layerBox(L, W, H));
    const dx = where === "left" ? -a.x0 : where === "right" ? W - a.x1 : where === "hcenter" ? W / 2 - (a.x0 + a.x1) / 2 : 0;
    const dy = where === "top" ? -a.y0 : where === "bottom" ? H - a.y1 : where === "vcenter" ? H / 2 - (a.y0 + a.y1) / 2 : 0;
    DM.moveLayerBy(L, { ...L }, dx / W, dy / H);
    commit(true); paint();
  }
  const changed = (live = false) => { paint(); if (!live) commit(); };

  /* ---- canvas interaction ---- */
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height]; };
  const pointers = new Map();
  let g = null;
  cv.addEventListener("focus", () => stage.classList.toggle("kb-focus", lastKeyboard));
  cv.addEventListener("blur", () => stage.classList.remove("kb-focus"));
  const hitAt = (px, py) => DM.hitTest(d.layers.map((L) => (L.hidden || L.locked ? null : layerBox(L, cv.width, cv.height))), px, py, { min: 22 * ps });
  cv.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    if (document.activeElement !== cv) cv.focus({ preventScroll: true });
    try { cv.setPointerCapture(e.pointerId); } catch {}
    pointers.set(e.pointerId, pt(e));
    const L = sel();
    if (pointers.size === 2) {
      if (L && !L.locked) { const [a, b] = [...pointers.values()]; g = { type: "pinch", s0: JSON.parse(JSON.stringify(L)), d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, a0: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
      return;
    }
    if (pointers.size > 2) return;
    const [px, py] = pt(e), W = cv.width, H = cv.height;
    if (L && !L.locked && !L.hidden) {
      const b = layerBox(L, W, H);
      if (panMode && L.type === "image" && DM.hitBox(b, px, py)) { g = { type: "pan", p0: [px, py], s0: { ox: L.ox, oy: L.oy } }; return; }
      const hd = !panMode && DM.handleAt(b, px, py, { size: 11 * ps, rotOffset: 26 * ps, rotate: DM.canRotate(L) });
      if (hd) {
        g = { type: hd === "rotate" ? "rotate" : "scale", p0: [px, py], c: [b.cx, b.cy], s0: JSON.parse(JSON.stringify(L)) };
        return;
      }
    }
    const i = hitAt(px, py);
    if (i < 0) { if (selId) select(null); return; }
    const T = d.layers[i];
    if (T.id !== selId) select(T.id);
    const others = d.layers.filter((x) => x !== T && !x.hidden).map((x) => layerBox(x, W, H));
    g = { type: "move", p0: [px, py], s0: JSON.parse(JSON.stringify(T)), b0: layerBox(T, W, H), targets: DM.snapTargets(W, H, others) };
  });
  cv.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, pt(e));
    const L = sel();
    if (!g || !L) return;
    const [px, py] = pt(e), W = cv.width, H = cv.height;
    if (g.type === "pinch") {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()];
      DM.scaleLayer(L, g.s0, Math.hypot(a[0] - b[0], a[1] - b[1]) / g.d0);
      if (DM.canRotate(L)) L.rot = DM.snapAngle((g.s0.rot || 0) + ((Math.atan2(b[1] - a[1], b[0] - a[0]) - g.a0) * 180) / Math.PI, 45, 3);
    } else if (g.type === "move") {
      let dx = px - g.p0[0], dy = py - g.p0[1];
      if (!g.moved && Math.hypot(dx, dy) < 3 * ps) return;
      g.moved = true;
      if (!e.altKey) {
        const s = DM.snapMove({ ...g.b0, cx: g.b0.cx + dx, cy: g.b0.cy + dy }, g.targets, 6 * ps);
        dx += s.dx; dy += s.dy; guides = { gx: s.gx, gy: s.gy };
      } else guides = null;
      DM.moveLayerBy(L, g.s0, dx / W, dy / H);
    } else if (g.type === "scale") {
      const d0 = Math.hypot(g.p0[0] - g.c[0], g.p0[1] - g.c[1]) || 1;
      DM.scaleLayer(L, g.s0, Math.hypot(px - g.c[0], py - g.c[1]) / d0);
    } else if (g.type === "rotate") {
      const a = (Math.atan2(py - g.c[1], px - g.c[0]) - Math.atan2(g.p0[1] - g.c[1], g.p0[0] - g.c[0])) * 180 / Math.PI;
      L.rot = e.shiftKey ? DM.snapAngle((g.s0.rot || 0) + a, 15, 7.5) : DM.snapAngle((g.s0.rot || 0) + a, 45, 4);
    } else if (g.type === "pan") {
      const img = L.src && prevImg(L.src);
      if (!img) return;
      const [lx, ly] = DM.rotatePoint(px - g.p0[0], py - g.p0[1], -(L.rot || 0));
      const pd = DM.panDelta(img.width, img.height, L.w * W, L.h * H, L.zoom, lx, ly);
      L.ox = clamp(g.s0.ox + pd.dox, 0, 1); L.oy = clamp(g.s0.oy + pd.doy, 0, 1);
    }
    g.moved = true;
    paint();
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (g && g.moved) { commit(true); if (tab === "edit") refreshEdit(); }
    if (pointers.size === 0 || (g && g.type === "pinch")) { g = null; guides = null; paint(); }
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  cv.addEventListener("dblclick", (e) => {
    const [px, py] = pt(e);
    const i = hitAt(px, py); if (i < 0) return;
    const L = d.layers[i];
    if (L.type === "image" && !L.src && !L.locked) { select(L.id); addFromLibrary(); return; }
    if (L.type === "image" && L.src) { panMode = !panMode; toast(panMode ? "Drag to move the photo inside its frame, scroll to zoom. Double-click again when done." : "Done adjusting."); buildPanel(); paint(); }
    else if (L.type === "text") { select(L.id); setTimeout(() => { const ta = body.querySelector("textarea"); ta && (ta.focus(), ta.select()); }, 30); }
  });
  let wt = 0;
  cv.addEventListener("wheel", (e) => {
    const L = sel(); if (!L || L.locked) return;
    e.preventDefault();
    const k = Math.exp(-e.deltaY * 0.0015);
    if (panMode && L.type === "image") L.zoom = clamp(L.zoom * k, 1, 8);
    else DM.scaleLayer(L, JSON.parse(JSON.stringify(L)), k);
    paint();
    clearTimeout(wt); wt = setTimeout(() => { commit(true); if (tab === "edit") refreshEdit(); }, 300);
  }, { passive: false });

  const onKey = (e) => {
    if (!page.isConnected) { removeEventListener("keydown", onKey); return; }
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector(".backdrop, .menu")) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === "y") { e.preventDefault(); redo(); return; }
    const L = sel();
    if (!L) return;
    if (mod && k === "d") { e.preventDefault(); duplicateSel(); return; }
    if (mod) return;
    if (k === "delete" || (k === "backspace" && !e.defaultPrevented)) { e.preventDefault(); removeSel(); return; }
    if (k === "escape") { if (panMode) { panMode = false; buildPanel(); paint(); } else select(null); return; }
    const dir = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (dir && (t === cv || t === document.body || !t)) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; nudge(dir[0] * s * Math.max(1, d.w / 1080), dir[1] * s * Math.max(1, d.h / 1080)); }
  };
  addEventListener("keydown", onKey);
  const ro = "ResizeObserver" in window ? new ResizeObserver(() => paint()) : null;
  if (ro) ro.observe(stage); else addEventListener("resize", paint);

  /* ---- panel ---- */
  const TABS = [["templates", "Templates"], ["elements", "Elements"], ["photos", "Photos"], ["layers", "Layers"], ["canvas", "Canvas"], ["export", "Export"]];
  function buildTabs() {
    const L = sel();
    const list = L ? [["edit", { text: "Text", image: "Photo", sticker: "Sticker", shape: "Shape" }[L.type] || "Edit"], ...TABS] : TABS;
    if (tab === "edit" && !L) tab = "elements";
    clear(tabsEl).append(...list.map(([id, label]) => h("button.dz-tab" + (id === tab ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(id === tab), onclick: () => { if (tab !== "edit") lastTab = tab; tab = id; buildTabs(); buildPanel(); } }, label)));
  }
  function buildPanel() {
    const sc = body.scrollTop;
    clear(body).append(({ edit: editPanel, templates: templatesPanel, elements: elementsPanel, photos: photosPanel, layers: layersPanel, canvas: canvasPanel, export: exportPanel }[tab] || elementsPanel)());
    body.scrollTop = sc;
  }
  const refreshEdit = () => { if (tab === "edit") buildPanel(); };

  function templatesPanel() {
    return h("div.stack", h("p.small.muted", "Start from a template. Photos already in this design fill its photo frames."),
      templateGallery(async (tpl) => {
        if (d.layers.length && !(await confirmDialog("Use this template?", "It replaces the current layers. You can undo this.", "Use template"))) return;
        const ids = [...DM.usedItemIds(d), ...pre.map((i) => i.id)].filter((x, i, a) => a.indexOf(x) === i);
        const nd = DM.instantiateTemplate(tpl, ids);
        d = { ...nd, id: d.id, name: d.name === "Untitled design" || DM.SIZES.some((s) => s.name === d.name) || TEMPLATES.some((t) => t.name === d.name) ? nd.name : d.name, created: d.created };
        nameIn.value = d.name;
        selId = null; panMode = false; commit(true); ensureAll(); buildTabs(); buildPanel(); paint();
      }, pre));
  }

  function elementsPanel() {
    const M = Math.min(d.w, d.h), hx = (s) => (s * M) / d.w / 2, hy = (s) => (s * M) / d.h / 2;
    const T = (label, o) => h("button.dz-tpreset", { type: "button", onclick: () => addLayer({ type: "text", x: 0.5, y: 0.5, ...o }), style: { fontFamily: FONTS.find((f) => f.id === (o.font || "sans")).css } }, label);
    const S = (label, iconName, o) => h("button.dz-shape", { type: "button", title: label, "aria-label": "Add " + label.toLowerCase(), onclick: () => addLayer({ type: "shape", ...o }) }, h("span", { html: icon(iconName), style: "display:contents" }), h("span.small", label));
    return h("div.stack",
      field("Text",
        h("div.dz-tpresets",
          T("Heading", { text: "Your heading", size: 0.11, font: "impact", color: "#ffffff", outline: true, outlineColor: "#000000" }),
          T("Subheading", { text: "A subheading", size: 0.065, font: "sans", color: "#222222" }),
          T("Body text", { text: "Add a little more text here", size: 0.04, bold: false, color: "#333333" }),
          T("Quote", { text: "“Something worth saying”", size: 0.06, font: "serif", italic: true, bold: false, color: "#222222" }),
          T("Label", { text: "NEW", size: 0.05, color: "#ffffff", bg: "#ff2d55", spacing: 12 }),
          T("Handwritten", { text: "with love", size: 0.08, font: "hand", color: "#e0457b" }),
          T("Script", { text: "Celebrate", size: 0.12, font: "script", color: "#4b2bd6", bold: false }),
          T("Curved", { text: "CURVED TEXT", size: 0.07, font: "impact", color: "#ffcc00", outline: true, curve: 40 }))),
      field("Shapes",
        h("div.dz-shapes",
          S("Box", "square", { shape: "rect", x1: 0.5 - hx(0.4), y1: 0.5 - hy(0.3), x2: 0.5 + hx(0.4), y2: 0.5 + hy(0.3), color: "#ffffff", width: 0.008 }),
          S("Filled box", "square", { shape: "rect", fill: true, x1: 0.5 - hx(0.4), y1: 0.5 - hy(0.3), x2: 0.5 + hx(0.4), y2: 0.5 + hy(0.3), color: "#ffcc00" }),
          S("Circle", "circle", { shape: "ellipse", x1: 0.5 - hx(0.3), y1: 0.5 - hy(0.3), x2: 0.5 + hx(0.3), y2: 0.5 + hy(0.3), color: "#ffffff", width: 0.008 }),
          S("Dot", "circle", { shape: "ellipse", fill: true, x1: 0.5 - hx(0.25), y1: 0.5 - hy(0.25), x2: 0.5 + hx(0.25), y2: 0.5 + hy(0.25), color: "#ff2d55" }),
          S("Line", "line", { shape: "line", x1: 0.5 - hx(0.5), y1: 0.5, x2: 0.5 + hx(0.5), y2: 0.5, color: "#ffffff", width: 0.008 }),
          S("Arrow", "arrow", { shape: "arrow", x1: 0.5 - hx(0.4), y1: 0.5 + hy(0.15), x2: 0.5 + hx(0.4), y2: 0.5 - hy(0.15), color: "#ff3b30", width: 0.012 }))),
      field("Stickers",
        h("div.dz-stickers", STICKERS.map((s, i) => {
          const color = ["#ff2d55", "#ffcc00", "#ff9500", "#34c759", "#007aff", "#af52de"][i % 6];
          return h("button.dz-stk", { type: "button", title: s.name, "aria-label": "Add sticker " + s.name, onclick: () => addLayer({ type: "sticker", svg: s.id, color, outline: true, outlineColor: "#ffffff", size: 0.22 }), html: stickerSVG(s.id, color) });
        })),
        h("div.dz-emoji", EMOJI.map((em) => h("button.emoji", { type: "button", "aria-label": "Add emoji " + em, onclick: () => addLayer({ type: "sticker", emoji: em, size: 0.18 }) }, em)))));
  }

  async function addFromLibrary() {
    const got = await pickPhotos({ title: "Add photos", min: 1, max: 12 });
    if (got.length) addSources(got.map((it) => ({ kind: "item", id: it.id, name: it.name })));
  }
  async function addFromDevice() {
    const list = (await pickFiles({ accept: "image/*", multiple: true })).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|avif|heic|bmp)$/i.test(f.name));
    if (!list.length) return;
    const srcs = [];
    for (const f of list.slice(0, 12)) {
      const id = DM.newId();
      try { await files.put("blobs", ASSET + id, f); srcs.push({ kind: "asset", id, name: f.name }); } catch (e) { toast("Couldn't keep " + f.name + ": " + e.message); }
    }
    if (srcs.length) addSources(srcs);
  }
  function addSources(srcs) {
    const L = sel();
    let rest = srcs;
    if (L && L.type === "image") { L.src = rest[0]; L.zoom = 1; L.ox = 0.5; L.oy = 0.5; rest = rest.slice(1); }
    const added = addPhotoLayers(d, rest);
    ensureAll(); commit(true);
    if (added.length) select(added[added.length - 1].id); else { buildTabs(); buildPanel(); paint(); }
  }
  function photosPanel() {
    const empty = DM.emptySlots(d).length;
    const L = sel();
    const quick = [...new Set([...pre.map((i) => i.id), ...DM.usedItemIds(d)])].map((id) => lib.items.get(id)).filter(Boolean);
    return h("div.stack",
      h("div.row.wrap", btn("photo", "From library", addFromLibrary, "primary sm"), btn("upload", "From this device", addFromDevice, "sm")),
      h("p.small.muted", L && L.type === "image" ? "The first photo you choose goes into the selected frame." : empty ? `${empty} empty photo frame${empty > 1 ? "s" : ""}: new photos fill them first.` : "New photos are added as layers you can move and resize."),
      quick.length ? field("Your photos", h("div.dz-quick", quick.map((it) => h("button.dz-qthumb", { type: "button", title: it.name, "aria-label": "Use " + it.name, onclick: () => addSources([{ kind: "item", id: it.id, name: it.name }]) }, thumbImg(it))))) : null,
      h("p.small.muted", "Files from this device are only read and kept on this device for this design. Nothing is uploaded."));
  }

  function layerThumb(L) {
    const box = h("span.dz-lthumb");
    if (L.type === "image") {
      const im = L.src && prevImg(L.src);
      if (im) { const t = makeCanvas(40, 40), x = t.getContext("2d"), r = DM.coverRect(im.width, im.height, 40, 40); x.drawImage(im, r.sx, r.sy, r.sw, r.sh, 0, 0, 40, 40); box.append(t); }
      else box.innerHTML = icon("photo");
    } else if (L.type === "sticker") { if (L.svg) box.innerHTML = stickerSVG(L.svg, L.color || "#ff2d55"); else box.textContent = L.emoji; }
    else if (L.type === "text") { box.textContent = "Aa"; box.style.fontFamily = FONTS.find((f) => f.id === L.font)?.css || ""; box.style.color = L.color; box.classList.add("txt"); }
    else box.innerHTML = icon({ rect: "square", ellipse: "circle", line: "line", arrow: "arrow" }[L.shape] || "square");
    return box;
  }
  function layersPanel() {
    const list = h("div.dz-layers", { role: "list" });
    let dragFrom = -1;
    for (let i = d.layers.length - 1; i >= 0; i--) {
      const L = d.layers[i];
      const row = h("div.dz-layer" + (L.id === selId ? ".on" : "") + (L.hidden ? ".hid" : ""), { role: "listitem", draggable: "true", dataset: { i: String(i) },
        ondragstart: (e) => { dragFrom = i; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", String(i)); } catch {} },
        ondragover: (e) => { if (dragFrom >= 0) { e.preventDefault(); row.classList.add("over"); } },
        ondragleave: () => row.classList.remove("over"),
        ondrop: (e) => { e.preventDefault(); row.classList.remove("over"); if (dragFrom >= 0 && dragFrom !== i) restack(d.layers[dragFrom], i); dragFrom = -1; } },
        h("button.dz-lsel", { type: "button", "aria-label": "Select " + DM.layerName(L), onclick: () => select(L.id, { toEdit: false }) }, layerThumb(L), h("span.ellipsis", DM.layerName(L))),
        sBtn(L.hidden ? P.eyeOff : P.eye, L.hidden ? "Show" : "Hide", () => { L.hidden = !L.hidden || undefined; commit(true); buildPanel(); paint(); }, L.hidden ? "off" : ""),
        sBtn(L.locked ? P.lock : P.unlock, L.locked ? "Unlock" : "Lock", () => { L.locked = !L.locked || undefined; commit(true); buildPanel(); paint(); }, L.locked ? "accent" : ""),
        sBtn(P.up, "Move up", () => restack(L, i + 1)),
        sBtn(P.down, "Move down", () => restack(L, i - 1)),
        iconBtn("more", "More", (e) => menu(e, [
          { label: "Duplicate", icon: "copy", onclick: () => { selId = L.id; duplicateSel(); } },
          { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Layer name", { value: DM.layerName(L) }); if (n != null) { L.name = n.trim() || undefined; commit(true); buildPanel(); } } },
          { label: "Bring to front", onclick: () => restack(L, d.layers.length - 1) },
          { label: "Send to back", onclick: () => restack(L, 0) },
          "-",
          { label: "Delete", icon: "delete", danger: true, onclick: () => { selId = L.id; removeSel(); } },
        ]), "sm"));
      list.append(row);
    }
    list.append(h("div.dz-layer.bg", h("button.dz-lsel", { type: "button", onclick: () => { tab = "canvas"; buildTabs(); buildPanel(); } }, h("span.dz-lthumb", { style: { background: d.bg.type === "none" ? "repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 0 0/10px 10px" : d.bg.type === "solid" ? d.bg.c1 : `linear-gradient(${d.bg.angle}deg, ${d.bg.c1}, ${d.bg.c2})` } }), h("span", "Background"))));
    const L = sel();
    return h("div.stack", d.layers.length ? null : h("p.small.muted", "No layers yet. Add text, stickers, shapes or photos."), list,
      L ? h("div.dz-sep", h("b.small", DM.layerName(L)), commonControls(L)) : h("p.small.muted", "Drag rows to reorder. Top of the list is drawn on top."));
  }

  function commonControls(L) {
    const blend = h("select.input", { "aria-label": "Blend mode", onchange: () => { L.blend = blend.value; changed(); } }, DM.BLENDS.map((b) => h("option", { value: b, selected: b === L.blend }, b.replace("-", " ").replace(/^./, (c) => c.toUpperCase()))));
    const A = (label, w) => h("button.chip", { type: "button", onclick: () => align(w) }, label);
    const N = (label, dx, dy) => h("button.chip.dz-nudge", { type: "button", "aria-label": "Nudge " + label, onclick: () => nudge(dx * Math.max(1, d.w / 108), dy * Math.max(1, d.h / 108)) }, label);
    return h("div.stack",
      h("div.row.wrap.dz-actions",
        iconBtn("copy", "Duplicate (Ctrl+D)", duplicateSel, "sm"),
        iconBtn("delete", "Delete (Del)", removeSel, "sm"),
        sBtn(P.up, "Bring forward", () => restack(L, d.layers.indexOf(L) + 1)),
        sBtn(P.down, "Send backward", () => restack(L, d.layers.indexOf(L) - 1)),
        sBtn(L.locked ? P.lock : P.unlock, L.locked ? "Unlock" : "Lock", () => { L.locked = !L.locked || undefined; commit(true); buildPanel(); paint(); }, L.locked ? "accent" : ""),
        sBtn(L.hidden ? P.eyeOff : P.eye, L.hidden ? "Show" : "Hide", () => { L.hidden = !L.hidden || undefined; commit(true); buildPanel(); paint(); })),
      L.locked ? h("p.small.muted", "Locked: unlock to move or change it.") : h("div.chips.wrap.dz-align", A("Left", "left"), A("Centre", "hcenter"), A("Right", "right"), A("Top", "top"), A("Middle", "vcenter"), A("Bottom", "bottom"), N("←", -1, 0), N("↑", 0, -1), N("↓", 0, 1), N("→", 1, 0)),
      slider({ label: "Opacity", min: 0, max: 100, value: Math.round(L.opacity * 100), format: (v) => v + "%", reset: 100, onInput: (v) => { L.opacity = v / 100; changed(true); }, onChange: () => commit() }),
      field("Blend mode", blend));
  }

  function editPanel() {
    const L = sel();
    if (!L) return h("p.small.muted", "Select a layer on the canvas or in Layers.");
    const S = (label, min, max, step, get, put, fmtv = (v) => String(v), reset = min) => slider({ label, min, max, step, value: get(), format: fmtv, reset, onInput: (v) => { put(v); changed(true); }, onChange: () => commit() });
    const rot = DM.canRotate(L) ? S("Rotate", -180, 180, 1, () => Math.round(L.rot || 0), (v) => { L.rot = v; }, (v) => v + "°", 0) : null;
    let box;
    if (L.type === "text") {
      const ta = h("textarea.input", { rows: 3, value: L.text, "aria-label": "Text", oninput: () => { L.text = ta.value; changed(true); }, onchange: () => { commit(); buildTabs(); } });
      const outCol = h("div", { hidden: !L.outline }, swatches(L.outlineColor || "#000000", (c) => { L.outlineColor = c; changed(); }));
      const bgCol = h("div", { hidden: !L.bg }, swatches(L.bg && L.bg.startsWith("#") ? L.bg : "#000000", (c) => { L.bg = c; changed(); }));
      const shCol = h("div", { hidden: !L.shadow }, swatches(L.shadowColor && L.shadowColor.startsWith("#") ? L.shadowColor : "#000000", (c) => { L.shadowColor = c; changed(); }));
      box = h("div.stack", ta,
        field("Font", chipRow(FONTS.map((f) => [f.id, f.label]), L.font || "sans", (v) => { L.font = v; changed(); }, "wrap")),
        S("Size", 1, 60, 0.5, () => Math.round(L.size * 200) / 2, (v) => { L.size = v / 100; }, String, 8),
        field("Colour", swatches(L.color, (c) => { L.color = c; changed(); })),
        h("div.chips.wrap",
          toggleChip("Bold", L.bold !== false, (v) => { L.bold = v; changed(); }),
          toggleChip("Italic", !!L.italic, (v) => { L.italic = v; changed(); }),
          toggleChip("Outline", !!L.outline, (v) => { L.outline = v; outCol.hidden = !v; changed(); }),
          toggleChip("Shadow", !!L.shadow, (v) => { L.shadow = v; shCol.hidden = !v; changed(); }),
          toggleChip("Background", !!L.bg, (v) => { L.bg = v ? (L.color === "#000000" ? "#ffffff" : "#000000") : null; bgCol.hidden = !v; if (v) bgCol.firstChild.set(L.bg); changed(); })),
        h("div.dz-sub", outCol, shCol, bgCol),
        field("Align", chipRow([["left", "Left"], ["center", "Centre"], ["right", "Right"]], L.align || "center", (v) => { L.align = v; changed(); })),
        S("Letter spacing", -10, 100, 1, () => L.spacing || 0, (v) => { L.spacing = v; }, (v) => v + "%", 0),
        S("Curve", -100, 100, 1, () => L.curve || 0, (v) => { L.curve = v; }, (v) => (v > 0 ? "+" + v : String(v)), 0),
        L.curve && L.text.includes("\n") ? h("p.small.muted", "Curved text works on a single line.") : null,
        rot);
    } else if (L.type === "sticker") {
      box = h("div.stack",
        L.svg ? field("Colour", swatches(L.color || "#ff2d55", (c) => { L.color = c; changed(); })) : null,
        L.svg ? h("div.chips.wrap",
          toggleChip("Outline", L.outline !== false, (v) => { L.outline = v; changed(); }),
          toggleChip("Shadow", !!L.shadow, (v) => { L.shadow = v; changed(); }),
          toggleChip("Mirror", !!L.flip, (v) => { L.flip = v; changed(); })) : null,
        L.svg && L.outline !== false ? field("Outline colour", swatches(L.outlineColor || "#ffffff", (c) => { L.outlineColor = c; changed(); })) : null,
        S("Size", 1, 120, 1, () => Math.round(L.size * 100), (v) => { L.size = v / 100; }, String, 20),
        rot);
    } else if (L.type === "shape") {
      box = h("div.stack",
        field("Colour", swatches(L.color, (c) => { L.color = c; changed(); })),
        L.shape === "rect" || L.shape === "ellipse" ? h("div.chips", toggleChip("Filled", !!L.fill, (v) => { L.fill = v; changed(); })) : null,
        field("Type", chipRow([["rect", "Box"], ["ellipse", "Ellipse"], ["line", "Line"], ["arrow", "Arrow"]], L.shape, (v) => { L.shape = v; changed(); buildTabs(); })),
        S("Line width", 1, 60, 1, () => Math.round(L.width * 1000), (v) => { L.width = v / 1000; }, String, 8));
    } else {
      const img = L.src && prevImg(L.src);
      box = h("div.stack",
        h("div.row.wrap", btn("photo", L.src ? "Replace from library" : "Choose from library", async () => { const [it] = await pickPhotos({ title: "Choose a photo", min: 1, max: 1 }); if (it) { L.src = { kind: "item", id: it.id, name: it.name }; L.zoom = 1; L.ox = 0.5; L.oy = 0.5; ensureAll(); changed(); buildPanel(); } }, L.src ? "sm" : "primary sm"),
          btn("upload", "From device", async () => { const [f] = await pickFiles({ accept: "image/*", multiple: false }); if (!f) return; const id = DM.newId(); try { await files.put("blobs", ASSET + id, f); } catch (e) { toast(e.message); return; } L.src = { kind: "asset", id, name: f.name }; L.zoom = 1; L.ox = 0.5; L.oy = 0.5; ensureAll(); changed(); buildPanel(); }, "sm")),
        L.src ? h("div.chips", toggleChip("Move photo inside frame", panMode, (v) => { panMode = v; paint(); })) : null,
        L.src ? S("Zoom", 1, 5, 0.01, () => L.zoom, (v) => { L.zoom = v; }, (v) => (+v).toFixed(2) + "×", 1) : null,
        img && L.src ? S("Pan ←→", 0, 100, 1, () => Math.round(L.ox * 100), (v) => { L.ox = v / 100; }, (v) => v + "%", 50) : null,
        img && L.src ? S("Pan ↑↓", 0, 100, 1, () => Math.round(L.oy * 100), (v) => { L.oy = v / 100; }, (v) => v + "%", 50) : null,
        field("Filter", chipRow(DM.FILTERS, L.filter, (v) => { L.filter = v; changed(); buildPanel(); }, "wrap"), canFilter() ? null : h("span.small.muted", "This browser can't apply filters to canvas images.")),
        L.filter === "blur" ? S("Blur amount", 1, 100, 1, () => L.blur, (v) => { L.blur = v; }, String, 20) : null,
        S("Corner radius", 0, 50, 1, () => Math.round(L.radius * 100), (v) => { L.radius = v / 100; }, (v) => v + "%", 0),
        S("Border", 0, 60, 1, () => Math.round(L.border * 1000), (v) => { L.border = v / 1000; }, String, 0),
        L.border > 0 ? field("Border colour", swatches(L.borderColor, (c) => { L.borderColor = c; changed(); })) : null,
        h("div.chips", toggleChip("Shadow", !!L.shadow, (v) => { L.shadow = v; changed(); })),
        S("Width", 1, 150, 1, () => Math.round(L.w * 100), (v) => { L.w = v / 100; }, (v) => v + "%", 50),
        S("Height", 1, 150, 1, () => Math.round(L.h * 100), (v) => { L.h = v / 100; }, (v) => v + "%", 50),
        h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => { Object.assign(L, { x: 0.5, y: 0.5, w: 1, h: 1, rot: 0 }); changed(); buildPanel(); } }, "Fill the canvas"),
          img ? h("button.btn.ghost.sm", { type: "button", onclick: () => { const ar = img.width / img.height, px = L.w * d.w, py = L.h * d.h, a = Math.sqrt(px * py); L.w = (a * Math.sqrt(ar)) / d.w; L.h = (a / Math.sqrt(ar)) / d.h; L.zoom = 1; changed(); buildPanel(); } }, "Fit frame to photo") : null),
        rot);
    }
    return h("div.stack", box, h("div.dz-sep", commonControls(L)));
  }

  function canvasPanel() {
    const cur = SIZES.find((s) => s.w === d.w && s.h === d.h);
    const wIn = h("input.input", { type: "number", min: String(DM.MIN_SIDE), max: String(DM.MAX_SIDE), value: String(d.w), "aria-label": "Width" });
    const hIn = h("input.input", { type: "number", min: String(DM.MIN_SIDE), max: String(DM.MAX_SIDE), value: String(d.h), "aria-label": "Height" });
    const resize = (w, hh) => { const nd = DM.resizeDesign(d, w, hh); d = nd; commit(true); buildPanel(); paint(); };
    const sizeSel = h("select.input", { "aria-label": "Canvas size", onchange: () => { const s = SIZES.find((x) => x.id === sizeSel.value); if (s) resize(s.w, s.h); } },
      h("option", { value: "", selected: !cur }, "Custom"), SIZES.map((s) => h("option", { value: s.id, selected: cur === s }, `${s.name} · ${s.w} × ${s.h}`)));
    const bg = d.bg;
    const grad = bg.type === "linear" || bg.type === "radial";
    const f = d.frame;
    return h("div.stack",
      field("Size", sizeSel,
        h("form.row.wrap.dz-custom", { onsubmit: (e) => { e.preventDefault(); const s = DM.parseSize(wIn.value + "x" + hIn.value); if (!s) { toast(`Use ${DM.MIN_SIDE} to ${DM.MAX_SIDE} pixels per side.`); return; } resize(s.w, s.h); } }, wIn, h("span", "×"), hIn, h("button.btn.sm", { type: "submit" }, "Apply")),
        h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => resize(d.h, d.w) }, "Swap width and height"))),
      field("Background", chipRow(DM.BG_TYPES, bg.type, (v) => { bg.type = v; changed(); buildPanel(); }, "wrap")),
      bg.type !== "none" ? field(grad ? "Colour 1" : "Colour", swatches(bg.c1, (c) => { bg.c1 = c; changed(); })) : null,
      grad ? field("Colour 2", swatches(bg.c2, (c) => { bg.c2 = c; changed(); })) : null,
      bg.type === "linear" ? slider({ label: "Angle", min: 0, max: 360, value: ((bg.angle % 360) + 360) % 360, format: (v) => v + "°", reset: 180, onInput: (v) => { bg.angle = v; changed(true); }, onChange: () => commit() }) : null,
      h("div.dz-grads", GRADIENTS.map(([a, b, ang]) => h("button.dz-grad", { type: "button", "aria-label": `Gradient ${a} to ${b}`, style: { background: `linear-gradient(${ang}deg, ${a}, ${b})` }, onclick: () => { Object.assign(bg, { type: "linear", c1: a, c2: b, angle: ang }); changed(); buildPanel(); } }))),
      h("div.dz-sep"),
      field("Frame", chipRow(DM.FRAMES, f.type, (v) => { f.type = v; if (v === "film" && f.color === "#ffffff") f.color = "#f5f5f5"; changed(); buildPanel(); }, "wrap")),
      f.type !== "none" ? field("Frame colour", swatches(f.color, (c) => { f.color = c; changed(); })) : null,
      f.type !== "none" ? slider({ label: "Thickness", min: 5, max: 150, value: Math.round(f.size * 1000), format: String, reset: 40, onInput: (v) => { f.size = v / 1000; changed(true); }, onChange: () => commit() }) : null);
  }

  const out = { format: "image/png", quality: 92, scale: 1 };
  function exportPanel() {
    const info = h("span.small.muted");
    const qWrap = h("div");
    const upd = () => {
      const s = DM.exportDims(d.w, d.h, out.scale);
      info.textContent = `${s.w} × ${s.h} px${s.clamped ? " (limited by the browser)" : ""}`;
      qWrap.hidden = !(FORMATS.find((x) => x.type === out.format) || {}).lossy;
    };
    const fmtBox = h("div");
    (async () => {
      const ok = [];
      for (const f of FORMATS) if (f.type !== "image/avif" && (await canEncode(f.type))) ok.push(f);
      if (!ok.some((f) => f.type === out.format)) out.format = ok[0] ? ok[0].type : "image/png";
      fmtBox.append(chipRow(ok.map((f) => [f.type, f.label]), out.format, (v) => { out.format = v; upd(); }));
      upd();
    })();
    qWrap.append(slider({ label: "Quality", min: 40, max: 100, value: out.quality, format: (v) => v + "%", reset: 92, onInput: (v) => { out.quality = v; } }));
    const empty = DM.emptySlots(d).length;
    upd();
    return h("div.stack",
      field("Format", fmtBox), qWrap,
      field("Scale", chipRow([["0.5", "0.5×"], ["1", "1×"], ["2", "2×"]], String(out.scale), (v) => { out.scale = +v; upd(); }), info),
      empty ? h("p.small.dz-warn", `${empty} empty photo frame${empty > 1 ? "s are" : " is"} left out of the image.`) : null,
      outputActions({ name: () => DM.slug(d.name), title: d.name, getBlob: async () => {
        const c = await renderFull(out.scale);
        return encodeCanvas(c, { format: out.format, quality: out.quality, background: d.bg.type === "solid" ? d.bg.c1 : "#ffffff" });
      } }),
      h("div.dz-sep"),
      field("This design",
        h("div.row.wrap",
          btn("save", "Save now", async () => { await saveNow(); toast("Design saved on this device."); }, "sm"),
          btn("copy", "Save as copy", async () => { await saveNow(); const c = DM.normalizeDesign(JSON.parse(JSON.stringify(d))); c.id = DM.newId(); c.name = d.name + " (copy)"; c.created = Date.now(); await db.put("meta", KEY + c.id, c); toast(`Saved "${c.name}".`); }, "ghost sm"),
          btn("download", "Design file", () => { const blob = new Blob([JSON.stringify(DM.designForFile(d), null, 1)], { type: "application/json" }); downloadBlob(blob, DM.slug(d.name) + ".fpdesign.json"); toast(DM.usedAssetIds(d).length ? "Saved. Photos from this device aren't included: they become empty frames." : "Saved. Photos are referenced by your library, not included."); }, "ghost sm"),
          btn("upload", "Open design file", () => importDesign(async (nd) => { await saveNow(); open(nd); }), "ghost sm"),
          btn("add", "New design", async () => { await saveNow(); showStart(); }, "ghost sm"))),
      h("p.small.muted", "Designs are saved automatically on this device. A design file keeps the layout; photos stay in your library."));
  }
  async function renderFull(scale) {
    const s = DM.exportDims(d.w, d.h, scale);
    const c = makeCanvas(s.w, s.h);
    const imgs = new Map();
    let missing = 0;
    for (const L of d.layers) {
      if (L.type !== "image" || !L.src || L.hidden) continue;
      const k = srcKey(L.src), need = Math.min(8192, Math.ceil(Math.max(L.w * s.w, L.h * s.h) * L.zoom * 1.15));
      if (imgs.has(k) && imgs.get(k).need >= need) continue;
      try { imgs.set(k, { need, img: await loadSrc(L.src, need) }); } catch { missing++; }
    }
    drawDesign(c, d, (src) => (imgs.get(srcKey(src)) || {}).img || null, "export");
    if (missing) toast(`${missing} photo${missing > 1 ? "s" : ""} couldn't be loaded and ${missing > 1 ? "were" : "was"} left out.`);
    return c;
  }

  /* ---- start ---- */
  let alive = true;
  const cleanupSelf = () => { if (!alive) return; alive = false; removeEventListener("keydown", onKey); ro && ro.disconnect(); if (saveT) saveNow(); };
  tab = d.layers.length ? "layers" : "templates";
  if (!d.layers.length && !d.template) tab = "elements";
  ensureAll(); buildTabs(); buildPanel(); paint();
  return cleanupSelf;
}
