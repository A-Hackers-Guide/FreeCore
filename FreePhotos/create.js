// Create: collage, side-by-side compare, animation (GIF / WebM), photos to
// PDF (print), meme maker and device mockups / frames. Rendered on canvas on
// this device; results can be downloaded, shared or saved to the library.
import { h, icon, clear, toast, device, clamp } from "../core/core.js";
import { store } from "./store.js";
import { lib, getEdit, fullURL, allItems } from "./library.js";
import { loadBitmap, render, makeCanvas, roundRect, encodeCanvas, fontCss, FONTS } from "./render.js";
import { encodeGIF } from "./gif.js";
import { chipRow, slider, swatches, pickPhotos, thumbImg, emptyState, btn } from "./ui.js";
import { outputActions } from "./share.js";

export const CREATE_TOOLS = [
  { id: "collage", name: "Collage", icon: "collage", desc: "2 to 9 photos in a layout, with spacing, borders and colours.", min: 2, max: 9 },
  { id: "compare", name: "Side by side", icon: "compare", desc: "Two photos next to each other, before & after, with labels.", min: 2, max: 2 },
  { id: "animate", name: "Animation", icon: "gif", desc: "Turn a burst or a set of photos into a GIF or a WebM video.", min: 2, max: 60 },
  { id: "pdf", name: "Photos to PDF", icon: "pdf", desc: "Print photos or save them as a PDF, 1 to 9 per page.", min: 1, max: 200 },
  { id: "meme", name: "Meme", icon: "meme", desc: "Top and bottom text or a caption bar, in classic meme style.", min: 1, max: 1 },
  { id: "mockup", name: "Frame & mockup", icon: "phone", desc: "Put a screenshot in a phone, laptop or browser frame, or a polaroid.", min: 1, max: 1 },
  { id: "design", name: "Design", icon: "layers", desc: "Posters, cards and social posts: templates at standard sizes, text, stickers, shapes and layers.", min: 0, max: 20 },
  { id: "movie", name: "Movie", icon: "movie", desc: "Photos to a video with pan & zoom, fades and music.", min: 1, max: 100 },
  { id: "year", name: "Year in review", icon: "star", desc: "A collage of a year's best photos (favourites, picks and top rated first).", min: 1, max: 16 },
  { id: "print", name: "Print layouts", icon: "print", desc: "Passport & ID photos at official sizes, sheets of wallet / 4×6 / 5×7 prints, and contact sheets, at 300 dpi.", min: 0, max: 300 },
  { id: "batch", name: "Batch export", icon: "archive", desc: "Convert, resize, rename, watermark and strip location from many photos at once, into one ZIP.", min: 0, max: 2000 },
  { id: "merge", name: "Merge: HDR & stacks", icon: "hdr", desc: "Blend 2 to 9 shots: HDR from brackets, focus stacking, long exposure, light trails, or remove people walking through. Aligns hand-held shots.", min: 2, max: 9 },
  { id: "social", name: "Social sizes", icon: "aspect", desc: "Square, portrait, story, banner and more with a smart crop that keeps the subject, plus share cards with a caption.", min: 1, max: 12 },
  { id: "scan", name: "Document scanner", icon: "docScan", desc: "Scan paper with the camera or a photo: finds the edges, flattens and cleans it up, saves an image or PDF.", min: 0, max: 0 },
];

// A year's best photos: favourites, picks and high ratings first, spread over the months.
export function yearPicks(year, n = 16) {
  const list = allItems().filter((i) => i.kind === "image" && !i.missing && i.flag !== "reject" && new Date(i.taken).getFullYear() === year);
  const score = (i) => (i.fav ? 4 : 0) + (i.flag === "pick" ? 3 : 0) + (i.rating || 0) + (i.edited ? 0.5 : 0) - (i.an && i.an.s != null && i.an.s < 14 ? 2 : 0) - (i.screenshot ? 3 : 0);
  const byMonth = Array.from({ length: 12 }, () => []);
  for (const i of list) byMonth[new Date(i.taken).getMonth()].push(i);
  for (const m of byMonth) m.sort((a, b) => score(b) - score(a) || a.taken - b.taken);
  const out = [];
  for (let round = 0; out.length < n && round < 40; round++) {
    let added = false;
    for (const m of byMonth) if (m[round] && out.length < n) { out.push(m[round]); added = true; }
    if (!added) break;
  }
  return out.sort((a, b) => a.taken - b.taken);
}
export function libraryYears() { return [...new Set(allItems().filter((i) => i.kind === "image").map((i) => new Date(i.taken).getFullYear()))].sort((a, b) => b - a); }

let pending = [];
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export function createWith(id, items) { pending = items.map((i) => i.id); location.hash = "#/create/" + id; }

export function createHub() {
  return h("div.page",
    h("div.page-head", h("h1", "Create")),
    h("p.muted", "Everything is made on this device. Pick a tool, choose photos, then download, share or save the result to your library."),
    h("div.create-grid", CREATE_TOOLS.map((t) => h("a.create-card", { href: "#/create/" + t.id },
      h("span.create-ic", { html: icon(t.icon) }), h("div", h("h3", t.name), h("p.small.muted", t.desc))))));
}

async function sourceFor(it, maxSide) {
  const bmp = await loadBitmap(it, { maxSide: Math.max(maxSide, 1600) });
  const r = getEdit(it.id);
  return r ? render(bmp, r, { maxSide }) : bmp;
}

function coverDraw(ctx, src, x, y, w, hh, zoom = 1, ox = 0.5, oy = 0.5) {
  const k = Math.max(w / src.width, hh / src.height) * zoom;
  const sw = w / k, sh = hh / k;
  const sx = clamp((src.width - sw) * ox, 0, Math.max(0, src.width - sw)), sy = clamp((src.height - sh) * oy, 0, Math.max(0, src.height - sh));
  ctx.drawImage(src, sx, sy, sw, sh, x, y, w, hh);
}
function containDraw(ctx, src, x, y, w, hh) {
  const k = Math.min(w / src.width, hh / src.height);
  const dw = src.width * k, dh = src.height * k;
  ctx.drawImage(src, x + (w - dw) / 2, y + (hh - dh) / 2, dw, dh);
}

/* -------------------------------------------------------------- scaffold */

function toolPage(def, items) {
  const tool = CREATE_TOOLS.find((t) => t.id === def.id);
  const st = def.state(items);
  st.items = items;
  let srcs = [];
  const preview = makeCanvas(10, 10);
  preview.className = "cr-canvas";
  const controls = h("div.cr-controls");
  const stage = h("div.cr-stage", preview);
  const pick = async () => {
    const got = await pickPhotos({ title: `Choose ${tool.min === tool.max ? tool.min : `${tool.min}–${tool.max}`} photo${tool.max > 1 ? "s" : ""}`, min: tool.min, max: tool.max, preselect: st.items.map((i) => i.id) });
    if (got.length) { st.items = got; def.onItems && def.onItems(st); await load(); }
  };
  async function load() {
    clear(stage).append(h("div.loading", h("div.spinner")));
    try { srcs = await Promise.all(st.items.map((it) => sourceFor(it, def.previewMax || 1400))); }
    catch (e) { clear(stage).append(emptyState("warning", "Couldn't load a photo", e.message)); return; }
    clear(stage).append(preview);
    buildControls();
    draw();
  }
  let raf = 0;
  const draw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    if (!srcs.length) return;
    const box = stage.getBoundingClientRect();
    const long = Math.max(320, Math.min(1400, Math.max(box.width, box.height || 600) * Math.min(2, devicePixelRatio || 1)));
    const { W, H } = def.size(st, srcs, long);
    preview.width = W; preview.height = H;
    def.draw(preview.getContext("2d"), W, H, srcs, st, true);
    def.afterDraw && def.afterDraw(st, preview, draw);
  }); };
  const buildControls = () => { clear(controls).append(h("div.row.wrap", btn("photo", st.items.length ? "Change photos" : "Choose photos", pick, "ghost sm"), h("span.small.muted", `${st.items.length} chosen`)), def.controls(st, draw, srcs), outputActions({
    name: () => def.fileName ? def.fileName(st) : "freephotos-" + def.id + "-" + localDay(),
    taken: st.items[0] ? st.items[0].taken : undefined,
    getBlob: async () => {
      if (def.export) return def.export(st, srcs);
      const long = st.outSize || 2400;
      const hi = await Promise.all(st.items.map((it) => sourceFor(it, long)));
      const { W, H } = def.size(st, hi, long);
      const c = makeCanvas(W, H);
      def.draw(c.getContext("2d"), W, H, hi, st, false);
      return encodeCanvas(c, { format: st.format || "image/jpeg", quality: 92, background: st.bg });
    },
  })); };
  st.swapSrcs = (a, b) => { [srcs[a], srcs[b]] = [srcs[b], srcs[a]]; };
  st.reload = () => load();
  if (def.interact) def.interact(st, preview, draw, () => srcs);
  const head = h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", tool.name));
  const page = h("div.page.cr-page", head, h("div.cr-layout", stage, controls));
  addEventListener("resize", () => { if (page.isConnected) draw(); });
  if (st.items.length >= tool.min) load();
  else { clear(stage).append(emptyState(tool.icon, tool.name, tool.desc, btn("photo", "Choose photos", pick, "primary"))); }
  return page;
}

export function createPage(id) {
  const items = pending.map((x) => lib.items.get(x)).filter((i) => i && i.kind === "image");
  pending = [];
  if (id === "pdf") return pdfPage(items);
  if (id === "movie") return lazyPage(() => import("./movie.js").then((m) => m.moviePage(items)));
  if (id === "design") return lazyPage(() => import("./design.js").then((m) => m.designPage(items)));
  if (id === "print") return lazyPage(() => import("./print.js").then((m) => m.printPage(items)));
  if (id === "batch") return lazyPage(() => import("./batchexport.js").then((m) => m.batchExportPage(items)));
  if (id === "scan") return lazyPage(() => import("./scan.js").then((m) => m.scanPage()));
  if (id === "merge") return lazyPage(() => import("./merge.js").then((m) => m.mergePage(items)));
  if (id === "social") return lazyPage(() => import("./social.js").then((m) => m.socialPage(items)));
  if (id === "year" && !items.length) { const y = libraryYears(); items.push(...(y.length ? yearPicks(new Date().getMonth() < 2 && y.length > 1 && y[0] === new Date().getFullYear() ? y[1] : y[0]) : [])); }
  const def = DEFS[id];
  if (!def) return null;
  const tool = CREATE_TOOLS.find((t) => t.id === id);
  return toolPage(def, items.slice(0, tool.max));
}

// Tool pages that live in their own module load on first use.
function lazyPage(load) {
  const page = h("div.page.lazy-page", h("div.loading", h("div.spinner")));
  load().then((p) => { if (p && page.isConnected) page.replaceWith(p); else if (p) page.replaceChildren(...p.childNodes); })
    .catch((e) => page.replaceChildren(emptyState("warning", "Couldn't open this tool", e.message)));
  return page;
}

/* ---------------------------------------------------------------- collage */

function rowsLayout(rows) {
  const out = [], n = rows.length;
  rows.forEach((cols, ri) => { for (let c = 0; c < cols; c++) out.push([c / cols, ri / n, 1 / cols, 1 / n]); });
  return out;
}
const transpose = (l) => l.map(([x, y, w, hh]) => [y, x, hh, w]);
function bigLeft(n) { const rest = n - 1, out = [[0, 0, 0.62, 1]]; for (let i = 0; i < rest; i++) out.push([0.62, i / rest, 0.38, 1 / rest]); return out; }
function partitions(n) {
  const P = { 2: [[2], [1, 1]], 3: [[3], [1, 2], [2, 1]], 4: [[2, 2], [1, 3], [3, 1], [4]], 5: [[2, 3], [3, 2], [1, 4]], 6: [[3, 3], [2, 2, 2], [1, 2, 3]], 7: [[3, 4], [2, 3, 2], [4, 3]], 8: [[4, 4], [3, 2, 3], [2, 3, 3]], 9: [[3, 3, 3], [2, 3, 4], [4, 1, 4]] };
  return P[n] || [[n]];
}
export function layoutsFor(n) {
  if (n < 2) return [[[0, 0, 1, 1]]];
  const out = [];
  for (const p of partitions(n)) { out.push(rowsLayout(p)); if (p.length > 1 || p[0] > 1) out.push(transpose(rowsLayout(p))); }
  out.push(bigLeft(n), transpose(bigLeft(n)));
  const seen = new Set();
  return out.filter((l) => { const k = JSON.stringify(l.map((r) => r.map((v) => v.toFixed(3)))); if (seen.has(k)) return false; seen.add(k); return true; });
}
const ASPECT_OPTS = [["1", "1:1"], ["0.8", "4:5"], ["0.5625", "9:16"], ["1.7778", "16:9"], ["1.5", "3:2"], ["0.75", "3:4"]];

const DEFS = {};
DEFS.collage = {
  id: "collage",
  state: (items) => ({ layout: 0, gap: 12, margin: 12, radius: 8, bg: "#ffffff", aspect: 1, cells: items.map(() => ({ zoom: 1, ox: 0.5, oy: 0.5 })), sel: -1, swap: -1, outSize: 2400 }),
  onItems: (st) => { st.cells = st.items.map(() => ({ zoom: 1, ox: 0.5, oy: 0.5 })); st.layout = 0; st.sel = -1; },
  size: (st, srcs, long) => (st.aspect >= 1 ? { W: Math.round(long), H: Math.round(long / st.aspect) } : { W: Math.round(long * st.aspect), H: Math.round(long) }),
  cellRects(st, W, H) {
    const L = layoutsFor(st.items.length)[st.layout] || layoutsFor(st.items.length)[0];
    const M = Math.min(W, H), g = (st.gap / 1000) * M, m = (st.margin / 1000) * M;
    const iw = W - 2 * m + g, ih = H - 2 * m + g;
    return L.map(([x, y, w, hh]) => [m + x * iw, m + y * ih, w * iw - g, hh * ih - g]);
  },
  draw(ctx, W, H, srcs, st, isPreview) {
    ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H);
    const M = Math.min(W, H), rad = (st.radius / 1000) * M;
    DEFS.collage.cellRects(st, W, H).forEach(([x, y, w, hh], i) => {
      const src = srcs[i]; if (!src) return;
      ctx.save();
      roundRect(ctx, x, y, w, hh, Math.min(rad, w / 2, hh / 2)); ctx.clip();
      const c = st.cells[i] || { zoom: 1, ox: 0.5, oy: 0.5 };
      coverDraw(ctx, src, x, y, w, hh, c.zoom, c.ox, c.oy);
      ctx.restore();
      if (isPreview && (st.sel === i || st.swap === i)) { ctx.save(); ctx.lineWidth = Math.max(3, M * 0.006); ctx.strokeStyle = st.swap === i ? "#ffcc00" : "#c026d3"; roundRect(ctx, x, y, w, hh, Math.min(rad, w / 2, hh / 2)); ctx.stroke(); ctx.restore(); }
    });
  },
  controls(st, draw) {
    const n = st.items.length;
    const layouts = h("div.layout-pick", layoutsFor(n).map((L, i) => {
      const b = h("button.layout-btn" + (i === st.layout ? ".on" : ""), { type: "button", "aria-label": "Layout " + (i + 1), onclick: () => { st.layout = i; for (const x of layouts.children) x.classList.toggle("on", x === b); draw(); } });
      for (const [x, y, w, hh] of L) b.append(h("i", { style: { left: x * 100 + "%", top: y * 100 + "%", width: w * 100 + "%", height: hh * 100 + "%" } }));
      return b;
    }));
    const cellBox = h("div.stack");
    const cellCtl = () => {
      clear(cellBox);
      if (st.sel < 0) { cellBox.append(h("p.small.muted", "Tap a photo in the collage to zoom, move or swap it. Drag to reposition, scroll to zoom.")); return; }
      const c = st.cells[st.sel];
      cellBox.append(slider({ label: "Zoom", min: 1, max: 4, step: 0.05, value: c.zoom, format: (v) => v.toFixed(2) + "×", reset: 1, onInput: (v) => { c.zoom = v; draw(); } }),
        h("div.row.wrap", btn("swap", "Swap with…", () => { st.swap = st.sel; toast("Now tap the photo to swap with."); draw(); }, "ghost sm"),
          btn("photo", "Replace", async () => { const [it] = await pickPhotos({ title: "Replace photo", min: 1, max: 1 }); if (it) { st.items[st.sel] = it; st.reload && st.reload(); } }, "ghost sm")));
    };
    st.cellCtl = cellCtl;
    cellCtl();
    return h("div.stack",
      h("div.field", h("span.small.muted", "Layout"), layouts),
      h("div.field", h("span.small.muted", "Shape"), chipRow(ASPECT_OPTS, String(st.aspect), (v) => { st.aspect = +v; draw(); }, "wrap")),
      slider({ label: "Spacing", min: 0, max: 60, value: st.gap, format: String, reset: 12, onInput: (v) => { st.gap = v; draw(); } }),
      slider({ label: "Border", min: 0, max: 80, value: st.margin, format: String, reset: 12, onInput: (v) => { st.margin = v; draw(); } }),
      slider({ label: "Rounded corners", min: 0, max: 120, value: st.radius, format: String, reset: 8, onInput: (v) => { st.radius = v; draw(); } }),
      h("div.field", h("span.small.muted", "Background"), swatches(st.bg, (c) => { st.bg = c; draw(); })),
      cellBox);
  },
  interact(st, canvas, draw) {
    let drag = null;
    const at = (e) => { const b = canvas.getBoundingClientRect(); const x = (e.clientX - b.left) / b.width * canvas.width, y = (e.clientY - b.top) / b.height * canvas.height; return DEFS.collage.cellRects(st, canvas.width, canvas.height).findIndex(([cx, cy, w, hh]) => x >= cx && x <= cx + w && y >= cy && y <= cy + hh); };
    canvas.addEventListener("pointerdown", (e) => {
      const i = at(e); if (i < 0) return;
      if (st.swap >= 0 && st.swap !== i) {
        [st.items[i], st.items[st.swap]] = [st.items[st.swap], st.items[i]];
        [st.cells[i], st.cells[st.swap]] = [st.cells[st.swap], st.cells[i]];
        st.swapSrcs && st.swapSrcs(i, st.swap);
        st.swap = -1; st.sel = i; st.cellCtl && st.cellCtl(); draw(); return;
      }
      st.sel = i; st.cellCtl && st.cellCtl();
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, c: { ...st.cells[i] }, i };
      draw();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const c = st.cells[drag.i], b = canvas.getBoundingClientRect();
      c.ox = clamp(drag.c.ox - (e.clientX - drag.x) / b.width * 1.5 / c.zoom, 0, 1);
      c.oy = clamp(drag.c.oy - (e.clientY - drag.y) / b.height * 1.5 / c.zoom, 0, 1);
      draw();
    });
    canvas.addEventListener("pointerup", () => { drag = null; });
    canvas.addEventListener("wheel", (e) => { const i = at(e); if (i < 0) return; e.preventDefault(); const c = st.cells[i]; c.zoom = clamp(c.zoom * Math.exp(-e.deltaY * 0.002), 1, 4); st.sel = i; draw(); }, { passive: false });
  },
};

/* ---------------------------------------------------------------- compare */

DEFS.compare = {
  id: "compare",
  state: () => ({ mode: "side", labels: true, a: "Before", b: "After", split: 0.5, gap: 8, bg: "#ffffff", outSize: 2400 }),
  size(st, srcs, long) {
    const [s1, s2] = srcs;
    if (st.mode === "split") { const r = s1.width / s1.height; return r >= 1 ? { W: Math.round(long), H: Math.round(long / r) } : { W: Math.round(long * r), H: Math.round(long) }; }
    const r1 = s1.width / s1.height, r2 = s2.width / s2.height;
    if (st.mode === "side") { const rr = r1 + r2; return { W: Math.round(long), H: Math.round(long / rr) }; }
    const rr = 1 / r1 + 1 / r2; return { W: Math.round(long / rr), H: Math.round(long) };
  },
  draw(ctx, W, H, [s1, s2], st) {
    ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H);
    const g = (st.gap / 1000) * Math.min(W, H);
    let r1, r2;
    if (st.mode === "split") {
      coverDraw(ctx, s1, 0, 0, W, H);
      ctx.save(); ctx.beginPath(); ctx.rect(W * st.split, 0, W, H); ctx.clip(); coverDraw(ctx, s2, 0, 0, W, H); ctx.restore();
      ctx.fillStyle = "#fff"; ctx.fillRect(W * st.split - Math.max(1, W * 0.002), 0, Math.max(2, W * 0.004), H);
      r1 = [0, 0, W * st.split, H]; r2 = [W * st.split, 0, W * (1 - st.split), H];
    } else if (st.mode === "side") {
      const w1 = (W - g) * (s1.width / s1.height) / (s1.width / s1.height + s2.width / s2.height);
      r1 = [0, 0, w1, H]; r2 = [w1 + g, 0, W - w1 - g, H];
      coverDraw(ctx, s1, ...r1); coverDraw(ctx, s2, ...r2);
    } else {
      const h1 = (H - g) * (s2.width / s2.height) / (s1.width / s1.height + s2.width / s2.height);
      r1 = [0, 0, W, h1]; r2 = [0, h1 + g, W, H - h1 - g];
      coverDraw(ctx, s1, ...r1); coverDraw(ctx, s2, ...r2);
    }
    if (st.labels) {
      const fs = Math.max(12, Math.min(W, H) * 0.045);
      ctx.font = `700 ${fs}px ${fontCss("sans")}`; ctx.textBaseline = "top";
      const lab = (text, [x, y, , ], right) => {
        if (!text) return;
        const tw = ctx.measureText(text).width, pad = fs * 0.4;
        const lx = right && st.mode === "split" ? W - tw - pad * 3 : x + pad;
        ctx.fillStyle = "rgba(0,0,0,.55)"; roundRect(ctx, lx, y + pad, tw + pad * 2, fs + pad * 1.2, pad); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.fillText(text, lx + pad, y + pad * 1.6);
      };
      lab(st.a, r1, false); lab(st.b, r2, true);
    }
  },
  controls(st, draw) {
    const a = h("input.input", { value: st.a, "aria-label": "First label", oninput: () => { st.a = a.value; draw(); } });
    const b = h("input.input", { value: st.b, "aria-label": "Second label", oninput: () => { st.b = b.value; draw(); } });
    const split = slider({ label: "Divider", min: 5, max: 95, value: st.split * 100, format: (v) => v + "%", reset: 50, onInput: (v) => { st.split = v / 100; draw(); } });
    split.hidden = st.mode !== "split";
    return h("div.stack",
      chipRow([["side", "Side by side"], ["stack", "Top & bottom"], ["split", "Slider split"]], st.mode, (v) => { st.mode = v; split.hidden = v !== "split"; draw(); }),
      split,
      h("label.row", h("input", { type: "checkbox", checked: st.labels, onchange: (e) => { st.labels = e.target.checked; draw(); } }), "Labels"),
      h("div.row", a, b),
      slider({ label: "Gap", min: 0, max: 60, value: st.gap, format: String, reset: 8, onInput: (v) => { st.gap = v; draw(); } }),
      h("div.field", h("span.small.muted", "Background"), swatches(st.bg, (c) => { st.bg = c; draw(); })));
  },
  interact(st, canvas, draw) {
    let on = false;
    const mv = (e) => { const b = canvas.getBoundingClientRect(); st.split = clamp((e.clientX - b.left) / b.width, 0.05, 0.95); draw(); };
    canvas.addEventListener("pointerdown", (e) => { if (st.mode !== "split") return; on = true; canvas.setPointerCapture(e.pointerId); mv(e); });
    canvas.addEventListener("pointermove", (e) => { if (on) mv(e); });
    canvas.addEventListener("pointerup", () => { on = false; });
  },
};

/* -------------------------------------------------------------- animation */

const canWebM = () => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported && (MediaRecorder.isTypeSupported("video/webm;codecs=vp9") || MediaRecorder.isTypeSupported("video/webm"));
DEFS.animate = {
  id: "animate",
  state: () => ({ delay: 200, size: 720, boomerang: false, format: "gif", fit: "cover", frame: 0, timer: 0, bg: "#000000" }),
  size(st, srcs, long) {
    const s = srcs[0], r = s.width / s.height, L = Math.min(long, st.size);
    return r >= 1 ? { W: Math.round(L), H: Math.round(L / r) } : { W: Math.round(L * r), H: Math.round(L) };
  },
  frames(st, srcs) { const f = srcs.slice(); if (st.boomerang && f.length > 2) f.push(...srcs.slice(1, -1).reverse()); return f; },
  drawFrame(ctx, W, H, src, st) { ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H); st.fit === "cover" ? coverDraw(ctx, src, 0, 0, W, H) : containDraw(ctx, src, 0, 0, W, H); },
  draw(ctx, W, H, srcs, st) { const f = DEFS.animate.frames(st, srcs); DEFS.animate.drawFrame(ctx, W, H, f[st.frame % f.length], st); },
  afterDraw(st, canvas, draw) {
    clearTimeout(st.timer);
    if (!canvas.isConnected) return;
    st.timer = setTimeout(() => { st.frame++; draw(); }, st.delay);
  },
  controls(st, draw) {
    const fmts = [["gif", "GIF"]];
    if (canWebM()) fmts.push(["webm", "WebM video"]);
    return h("div.stack",
      slider({ label: "Speed (ms per frame)", min: 40, max: 1500, step: 10, value: st.delay, format: (v) => v + " ms", reset: 200, onInput: (v) => { st.delay = v; } }),
      h("div.field", h("span.small.muted", "Size"), chipRow([[360, "360"], [480, "480"], [720, "720"], [1080, "1080"]], st.size, (v) => { st.size = +v; draw(); })),
      h("div.field", h("span.small.muted", "Fit"), chipRow([["cover", "Fill"], ["contain", "Whole photo"]], st.fit, (v) => { st.fit = v; draw(); })),
      h("label.row", h("input", { type: "checkbox", checked: st.boomerang, onchange: (e) => { st.boomerang = e.target.checked; } }), "Boomerang (play forwards then backwards)"),
      h("div.field", h("span.small.muted", "Format"), chipRow(fmts, st.format, (v) => { st.format = v; })),
      h("p.small.muted", "GIFs use 256 colours and can get big; WebM is smaller and smoother."));
  },
  fileName: () => "freephotos-animation-" + localDay(),
  async export(st) {
    const hi = await Promise.all(st.items.map((it) => sourceFor(it, st.size)));
    const frames = DEFS.animate.frames(st, hi);
    const { W, H } = DEFS.animate.size(st, hi, st.size);
    const c = makeCanvas(W, H), ctx = c.getContext("2d", { willReadFrequently: true });
    if (st.format === "webm" && canWebM()) {
      const stream = c.captureStream(30);
      const type = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
      const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 });
      const chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise((res) => { rec.onstop = res; });
      rec.start();
      const loops = Math.max(1, Math.ceil(3000 / (frames.length * st.delay)));
      for (let l = 0; l < loops; l++) for (const f of frames) { DEFS.animate.drawFrame(ctx, W, H, f, st); await new Promise((r) => setTimeout(r, st.delay)); }
      rec.stop();
      await done;
      return new Blob(chunks, { type: "video/webm" });
    }
    const data = frames.map((f) => { DEFS.animate.drawFrame(ctx, W, H, f, st); return ctx.getImageData(0, 0, W, H); });
    await new Promise((r) => setTimeout(r, 30));
    return new Blob([encodeGIF(data, { delay: st.delay, dither: true })], { type: "image/gif" });
  },
};

/* ------------------------------------------------------------------- meme */

DEFS.meme = {
  id: "meme",
  state: () => ({ top: "WHEN YOU EDIT PHOTOS", bottom: "WITHOUT UPLOADING THEM", style: "classic", size: 10, upper: true, font: "impact", outSize: 1600 }),
  size(st, [s], long) {
    const r = s.width / s.height;
    let W = r >= 1 ? long : long * r, H = r >= 1 ? long / r : long;
    if (st.style === "caption") H += W * 0.24;
    return { W: Math.round(W), H: Math.round(H) };
  },
  draw(ctx, W, H, [s], st) {
    const fs = (st.size / 100) * W;
    const txt = (t) => (st.upper ? t.toUpperCase() : t);
    if (st.style === "caption") {
      const bar = W * 0.24;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, bar);
      coverDraw(ctx, s, 0, bar, W, H - bar);
      ctx.fillStyle = "#000"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `600 ${fs * 0.7}px ${fontCss("sans")}`;
      wrap(ctx, [st.top, st.bottom].filter(Boolean).join(" "), W * 0.9).forEach((l, i, a) => ctx.fillText(l, W / 2, bar / 2 + (i - (a.length - 1) / 2) * fs * 0.82));
      return;
    }
    coverDraw(ctx, s, 0, 0, W, H);
    ctx.font = `800 ${fs}px ${fontCss(st.font)}`; ctx.textAlign = "center"; ctx.lineJoin = "round";
    ctx.lineWidth = fs * 0.14; ctx.strokeStyle = "#000"; ctx.fillStyle = "#fff";
    const block = (t, top) => {
      const lines = wrap(ctx, txt(t), W * 0.94);
      ctx.textBaseline = top ? "top" : "bottom";
      lines.forEach((l, i) => {
        const y = top ? fs * 0.25 + i * fs * 1.05 : H - fs * 0.25 - (lines.length - 1 - i) * fs * 1.05;
        ctx.strokeText(l, W / 2, y); ctx.fillText(l, W / 2, y);
      });
    };
    if (st.top) block(st.top, true);
    if (st.bottom) block(st.bottom, false);
  },
  controls(st, draw) {
    const top = h("textarea.input", { rows: 2, value: st.top, "aria-label": "Top text", oninput: () => { st.top = top.value; draw(); } });
    const bot = h("textarea.input", { rows: 2, value: st.bottom, "aria-label": "Bottom text", oninput: () => { st.bottom = bot.value; draw(); } });
    return h("div.stack",
      chipRow([["classic", "Classic"], ["caption", "Caption bar"]], st.style, (v) => { st.style = v; draw(); }),
      h("label.field", h("span", "Top text"), top), h("label.field", h("span", "Bottom text"), bot),
      slider({ label: "Text size", min: 4, max: 20, step: 0.5, value: st.size, format: String, reset: 10, onInput: (v) => { st.size = v; draw(); } }),
      chipRow(FONTS.map((f) => [f.id, f.label]), st.font, (v) => { st.font = v; draw(); }, "wrap"),
      h("label.row", h("input", { type: "checkbox", checked: st.upper, onchange: (e) => { st.upper = e.target.checked; draw(); } }), "CAPITALS"));
  },
};
function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/)) {
      const t = line ? line + " " + w : w;
      if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

/* ---------------------------------------------------------------- mockup */

const BGS = [["grad1", "linear-gradient(135deg,#c026d3,#7a4dff)", ["#c026d3", "#7a4dff"]], ["grad2", "", ["#ff9a8b", "#ff6a88"]], ["grad3", "", ["#43cea2", "#185a9d"]], ["grad4", "", ["#f7971e", "#ffd200"]], ["grad5", "", ["#232526", "#414345"]], ["white", "", ["#ffffff", "#ffffff"]], ["light", "", ["#f1f3f6", "#e2e6ec"]], ["blur", "", null], ["none", "", null]];
DEFS.mockup = {
  id: "mockup",
  state: () => ({ frame: "phone", bg: "grad1", pad: 10, shadow: true, url: "freephotos.local", outSize: 2400, format: "image/png" }),
  size(st, [s], long) {
    if (st.frame === "phone" || st.frame === "tablet") { const portrait = s.height >= s.width; return portrait ? { W: Math.round(long * 0.8), H: Math.round(long) } : { W: Math.round(long), H: Math.round(long * 0.8) }; }
    if (st.frame === "polaroid") return { W: Math.round(long * 0.85), H: Math.round(long) };
    return { W: Math.round(long), H: Math.round(long * 0.75) };
  },
  draw(ctx, W, H, [s], st) {
    const M = Math.min(W, H);
    const bg = BGS.find((b) => b[0] === st.bg);
    ctx.clearRect(0, 0, W, H);
    if (st.bg === "blur") { ctx.save(); ctx.filter = `blur(${M * 0.04}px) brightness(.8)`; coverDraw(ctx, s, -M * 0.1, -M * 0.1, W + M * 0.2, H + M * 0.2); ctx.restore(); }
    else if (bg && bg[2]) { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, bg[2][0]); g.addColorStop(1, bg[2][1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    const pad = (st.pad / 100) * M;
    const ar = s.width / s.height;
    // device box sized to fit inside the padding
    let bezel, radius, extraTop = 0, extraBottom = 0, chinW = 0;
    if (st.frame === "phone") { bezel = 0.035; radius = 0.13; }
    else if (st.frame === "tablet") { bezel = 0.05; radius = 0.06; }
    else if (st.frame === "laptop") { bezel = 0.03; radius = 0.03; extraBottom = 0.07; chinW = 0.12; }
    else if (st.frame === "browser") { bezel = 0; radius = 0.02; extraTop = 0.07; }
    else if (st.frame === "polaroid") { bezel = 0.06; radius = 0.005; extraBottom = 0.2; }
    else { bezel = 0; radius = 0.04; }
    const availW = W - pad * 2, availH = H - pad * 2;
    // screen w/h = ar; device = screen + bezels
    let sw = availW / (1 + 2 * bezel * (1 / 1) + chinW), sh = sw / ar;
    const devH = (s2) => s2 + 2 * bezel * sw + extraTop * sw + extraBottom * sw;
    if (devH(sh) > availH) { const k = availH / devH(sh); sw *= k; sh *= k; }
    const dw = sw + 2 * bezel * sw, dh = devH(sh);
    const dx = (W - dw) / 2, dy = (H - dh) / 2;
    ctx.save();
    if (st.shadow && st.bg !== "none") { ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = M * 0.05; ctx.shadowOffsetY = M * 0.02; }
    const frameColor = st.frame === "polaroid" ? "#fbfbf8" : st.frame === "browser" ? "#f1f3f4" : "#111317";
    ctx.fillStyle = frameColor;
    if (st.frame === "laptop") {
      roundRect(ctx, dx, dy, dw, dh - extraBottom * sw, radius * sw); ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#c9ccd1"; const bw = dw * (1 + chinW), bh = extraBottom * sw * 0.55;
      roundRect(ctx, (W - bw) / 2, dy + dh - extraBottom * sw, bw, bh, bh * 0.5); ctx.fill();
      ctx.fillStyle = "#9da1a8"; roundRect(ctx, W / 2 - dw * 0.08, dy + dh - extraBottom * sw, dw * 0.16, bh * 0.4, bh * 0.2); ctx.fill();
    } else if (st.frame !== "none") { roundRect(ctx, dx, dy, dw, dh, radius * sw); ctx.fill(); }
    ctx.restore();
    const sx = dx + bezel * sw, sy = dy + bezel * sw + extraTop * sw;
    ctx.save();
    const sr = st.frame === "phone" ? radius * sw * 0.72 : st.frame === "none" ? radius * sw : st.frame === "browser" ? 0 : radius * sw * 0.4;
    if (st.frame === "none" && st.shadow && st.bg !== "none") { ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = M * 0.05; ctx.shadowOffsetY = M * 0.02; ctx.fillStyle = "#000"; roundRect(ctx, sx, sy, sw, sh, sr); ctx.fill(); ctx.shadowColor = "transparent"; }
    roundRect(ctx, sx, sy, sw, sh, sr); ctx.clip();
    ctx.drawImage(s, sx, sy, sw, sh);
    ctx.restore();
    if (st.frame === "phone") { ctx.fillStyle = "#111317"; const nw = sw * 0.28, nh = sw * 0.045; roundRect(ctx, dx + dw / 2 - nw / 2, sy + sw * 0.02, nw, nh, nh / 2); ctx.fill(); }
    if (st.frame === "browser") {
      const bh = extraTop * sw;
      ctx.fillStyle = "#f1f3f4"; ctx.fillRect(dx, dy + bh * 0.3, dw, bh * 0.7);
      ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(dx + bh * (0.45 + i * 0.4), dy + bh / 2, bh * 0.13, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = "#fff"; roundRect(ctx, dx + bh * 1.8, dy + bh * 0.2, dw - bh * 2.2, bh * 0.6, bh * 0.3); ctx.fill();
      ctx.fillStyle = "#5f6368"; ctx.font = `${bh * 0.32}px ${fontCss("sans")}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillText(st.url, dx + bh * 2.1, dy + bh / 2);
    }
    if (st.frame === "polaroid" && st.caption) { ctx.fillStyle = "#333"; ctx.font = `${sw * 0.07}px ${fontCss("hand")}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(st.caption, W / 2, sy + sh + extraBottom * sw * 0.55); }
  },
  controls(st, draw) {
    const url = h("input.input", { value: st.url, "aria-label": "Address bar text", oninput: () => { st.url = url.value; draw(); } });
    const cap = h("input.input", { value: st.caption || "", placeholder: "Caption", "aria-label": "Polaroid caption", oninput: () => { st.caption = cap.value; draw(); } });
    const bgRow = h("div.swatches", BGS.map(([id, , cols]) => h("button.sw" + (st.bg === id ? ".on" : ""), { type: "button", title: id, "aria-label": "Background " + id, style: { background: cols ? `linear-gradient(135deg,${cols[0]},${cols[1]})` : id === "blur" ? "repeating-linear-gradient(45deg,#999 0 4px,#ccc 4px 8px)" : "conic-gradient(#ccc 25%,#fff 0 50%,#ccc 0 75%,#fff 0) 0 0/10px 10px" }, onclick: (e) => { st.bg = id; for (const b of bgRow.children) b.classList.toggle("on", b === e.currentTarget); draw(); } })));
    return h("div.stack",
      h("div.field", h("span.small.muted", "Frame"), chipRow([["phone", "Phone"], ["tablet", "Tablet"], ["laptop", "Laptop"], ["browser", "Browser"], ["polaroid", "Polaroid"], ["none", "Card"]], st.frame, (v) => { st.frame = v; draw(); }, "wrap")),
      h("div.field", h("span.small.muted", "Background"), bgRow),
      slider({ label: "Padding", min: 0, max: 30, value: st.pad, format: (v) => v + "%", reset: 10, onInput: (v) => { st.pad = v; draw(); } }),
      h("label.row", h("input", { type: "checkbox", checked: st.shadow, onchange: (e) => { st.shadow = e.target.checked; draw(); } }), "Shadow"),
      h("label.field", h("span", "Browser address"), url), h("label.field", h("span", "Polaroid caption"), cap),
      h("p.small.muted", "Exports as PNG so a transparent background stays transparent."));
  },
};

/* -------------------------------------------------------------------- PDF */

function pdfPage(initial) {
  const st = { items: initial, per: 1, paper: "A4", orient: "portrait", fit: "contain", caption: "date", margin: 10 };
  const summary = h("p.muted");
  const prev = h("div.pdf-preview");
  const upd = () => {
    summary.textContent = st.items.length ? `${st.items.length} photo${st.items.length === 1 ? "" : "s"} on ${Math.ceil(st.items.length / st.per)} page${Math.ceil(st.items.length / st.per) === 1 ? "" : "s"}.` : "Choose the photos to print.";
    clear(prev);
    const cols = { 1: 1, 2: 1, 4: 2, 6: 2, 9: 3 }[st.per], rows = Math.ceil(st.per / cols);
    for (let p = 0; p < Math.min(4, Math.ceil(st.items.length / st.per)); p++) {
      const page = h("div.pdf-page." + st.orient, { style: { gridTemplateColumns: `repeat(${st.orient === "landscape" ? rows : cols},1fr)` } });
      for (const it of st.items.slice(p * st.per, p * st.per + st.per)) page.append(h("div.pdf-cell", thumbImg(it)));
      prev.append(page);
    }
  };
  const pick = async () => { const got = await pickPhotos({ title: "Photos for the PDF", min: 1, max: 200, preselect: st.items.map((i) => i.id) }); if (got.length) { st.items = got; upd(); } };
  const doPrint = async () => {
    if (!st.items.length) return pick();
    const t = toast("Preparing pages…", { ms: 120000 });
    const urls = [];
    try {
      const root = h("div.print-root");
      const cols = { 1: 1, 2: 1, 4: 2, 6: 2, 9: 3 }[st.per];
      const rows = Math.ceil(st.per / cols);
      const [c, r] = st.orient === "landscape" ? [rows, cols] : [cols, rows];
      for (let p = 0; p < st.items.length; p += st.per) {
        const page = h("section.print-page", { style: { gridTemplateColumns: `repeat(${c},1fr)`, gridTemplateRows: `repeat(${r},1fr)`, padding: st.margin + "mm" } });
        for (const it of st.items.slice(p, p + st.per)) {
          let url;
          const rec = getEdit(it.id);
          if (rec) { const bmp = await loadBitmap(it, { maxSide: 2400 }); const cv = render(bmp, rec, { maxSide: 2400 }); url = URL.createObjectURL(await encodeCanvas(cv, { format: "image/jpeg", quality: 92 })); urls.push(url); }
          else url = await fullURL(it);
          page.append(h("figure.print-cell", h("img", { src: url || "", alt: "", style: { objectFit: st.fit } }),
            st.caption !== "none" ? h("figcaption", st.caption === "name" ? it.name : new Date(it.taken).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })) : null));
        }
        root.append(page);
      }
      const style = h("style", `@page { size: ${st.paper} ${st.orient}; margin: 0 }`);
      document.head.append(style); document.body.append(root);
      await Promise.all([...root.querySelectorAll("img")].map((i) => Promise.race([i.decode().catch(() => {}), new Promise((r) => setTimeout(r, 4000))])));
      t.remove();
      document.documentElement.classList.add("printing");
      const cleanup = () => { document.documentElement.classList.remove("printing"); root.remove(); style.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); removeEventListener("afterprint", cleanup); };
      addEventListener("afterprint", cleanup);
      setTimeout(() => { window.print(); setTimeout(() => { if (document.documentElement.classList.contains("printing") && !matchMedia("print").matches) cleanup(); }, 1500); }, 60);
    } catch (e) { t.remove(); toast(e.message || "Couldn't prepare the pages."); }
  };
  upd();
  return h("div.page.cr-page",
    h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", "Photos to PDF")),
    h("div.cr-layout",
      h("div.cr-stage.pdf-stage", prev),
      h("div.cr-controls.stack",
        h("div.row.wrap", btn("photo", "Choose photos", pick, "ghost sm")), summary,
        h("div.field", h("span.small.muted", "Photos per page"), chipRow([[1, "1"], [2, "2"], [4, "4"], [6, "6"], [9, "9"]], st.per, (v) => { st.per = +v; upd(); })),
        h("div.field", h("span.small.muted", "Paper"), chipRow([["A4", "A4"], ["letter", "Letter"], ["A5", "A5"], ["legal", "Legal"]], st.paper, (v) => { st.paper = v; })),
        h("div.field", h("span.small.muted", "Orientation"), chipRow([["portrait", "Portrait"], ["landscape", "Landscape"]], st.orient, (v) => { st.orient = v; upd(); })),
        h("div.field", h("span.small.muted", "Photos"), chipRow([["contain", "Whole photo"], ["cover", "Fill the space"]], st.fit, (v) => { st.fit = v; })),
        h("div.field", h("span.small.muted", "Captions"), chipRow([["date", "Date"], ["name", "File name"], ["none", "None"]], st.caption, (v) => { st.caption = v; })),
        slider({ label: "Margin", min: 0, max: 30, value: st.margin, format: (v) => v + " mm", reset: 10, onInput: (v) => { st.margin = v; } }),
        h("button.btn.primary", { type: "button", onclick: doPrint }, h("span", { html: icon("print"), style: "display:contents" }), "Print or save as PDF"),
        h("p.small.muted", "Your browser's print window opens: choose \"Save as PDF\" as the printer to get a PDF file. Nothing is uploaded."))));
}
void store; void device;

/* ---------------------------------------------------------- year in review */

DEFS.year = {
  id: "year",
  state: (items) => ({ year: items[0] ? new Date(items[0].taken).getFullYear() : new Date().getFullYear(), title: "", bg: "#111111", fg: "#ffffff", gap: 8, outSize: 2400, months: true }),
  onItems: (st) => { if (st.items[0]) st.year = new Date(st.items[0].taken).getFullYear(); },
  size: (st, srcs, long) => ({ W: Math.round(long), H: Math.round(long * 1.25) }),
  draw(ctx, W, H, srcs, st) {
    ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H);
    const n = srcs.length, M = W;
    const head = H * 0.16, pad = M * 0.04, g = (st.gap / 1000) * M;
    ctx.fillStyle = st.fg; ctx.textBaseline = "alphabetic";
    ctx.font = `800 ${Math.round(head * 0.5)}px ${fontCss("sans")}`;
    ctx.fillText(st.title || String(st.year), pad, head * 0.62);
    ctx.globalAlpha = 0.7; ctx.font = `500 ${Math.round(head * 0.16)}px ${fontCss("sans")}`;
    ctx.fillText(st.title ? String(st.year) + " · " + n + " moments" : n + " moments", pad, head * 0.86);
    ctx.globalAlpha = 1;
    const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols);
    const gw = W - 2 * pad, gh = H - head - pad;
    const cw = (gw - g * (cols - 1)) / cols, ch = (gh - g * (rows - 1)) / rows;
    srcs.forEach((src, i) => {
      const x = pad + (i % cols) * (cw + g), y = head + Math.floor(i / cols) * (ch + g);
      ctx.save(); roundRect(ctx, x, y, cw, ch, Math.min(cw, ch) * 0.04); ctx.clip();
      coverDraw(ctx, src, x, y, cw, ch);
      if (st.months && st.items[i]) {
        const label = new Date(st.items[i].taken).toLocaleDateString(undefined, { month: "short" });
        const fs = Math.round(Math.min(cw, ch) * 0.09);
        ctx.font = `700 ${fs}px ${fontCss("sans")}`;
        ctx.fillStyle = "rgba(0,0,0,.45)"; const tw = ctx.measureText(label).width;
        ctx.fillRect(x + fs * 0.4, y + ch - fs * 1.9, tw + fs * 0.8, fs * 1.4);
        ctx.fillStyle = "#fff"; ctx.fillText(label, x + fs * 0.8, y + ch - fs * 0.85);
      }
      ctx.restore();
    });
  },
  controls(st, draw) {
    const years = libraryYears();
    const title = h("input.input", { type: "text", placeholder: "Title (default: the year)", value: st.title, "aria-label": "Title", oninput: () => { st.title = title.value; draw(); } });
    const monthsT = h("input", { type: "checkbox", checked: st.months, onchange: () => { st.months = monthsT.checked; draw(); } });
    return h("div.stack",
      years.length > 1 ? h("div.field", h("span.small.muted", "Year"), chipRow(years.slice(0, 12).map((y) => [String(y), String(y)]), String(st.year), (v) => { st.year = +v; const picks = yearPicks(+v); if (picks.length) { st.items = picks; st.reload(); } }, "wrap")) : null,
      h("label.field", h("span", "Title"), title),
      h("label.row", monthsT, h("span", "Month labels")),
      slider({ label: "Spacing", min: 0, max: 40, value: st.gap, format: String, reset: 8, onInput: (v) => { st.gap = v; draw(); } }),
      h("div.field", h("span.small.muted", "Background"), swatches(st.bg, (c) => { st.bg = c; st.fg = /^#(f|e|d)/i.test(c) ? "#111111" : "#ffffff"; draw(); })),
      h("p.small.muted", "Picks favourites, flagged picks and top-rated photos first, one or more from each month. Change photos to choose your own."));
  },
  fileName: (st) => "year-in-review-" + st.year,
};
