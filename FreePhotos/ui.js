// Shared UI for FreePhotos: the photo grid (timeline groups, zoomable density,
// lazy thumbnails, multi-select with shift / ctrl / long-press), the selection
// action bar, photo pickers and small helpers.
import { h, icon, iconBtn, clear, fmt, device, dialog, toast, haptic, $$, plural } from "../core/core.js";
import { store, prefs, emit, on, onWhile } from "./store.js";
import { lib, thumbURL, allItems, byTaken } from "./library.js";
import { groupItems } from "./dates.js";

import { labelColor } from "./cullmath.js";
export const DENSITY = [56, 80, 110, 150, 200, 280, 380];
export function densityIndex() {
  const d = store.get("density", null);
  if (d != null) return Math.max(0, Math.min(DENSITY.length - 1, d));
  return device.form === "phone" ? 2 : device.form === "tv" ? 4 : device.lowEnd ? 2 : 3;
}
export function setDensity(i) {
  const v = Math.max(0, Math.min(DENSITY.length - 1, i));
  store.set("density", v);
  document.documentElement.style.setProperty("--ph", DENSITY[v] + "px");
  emit("density", v);
  return v;
}
export const applyDensity = () => document.documentElement.style.setProperty("--ph", DENSITY[densityIndex()] + "px");

export const go = (hash) => { location.hash = hash; };
export function btn(iconName, label, onclick, cls = "") {
  return h("button.btn" + (cls ? "." + cls.split(" ").join(".") : ""), { type: "button", onclick }, iconName ? h("span", { html: icon(iconName), style: "display:contents" }) : null, label);
}
export function emptyState(iconName, title, text, ...actions) {
  return h("div.empty", h("span", { html: icon(iconName), style: "display:contents" }), h("h3", title), text ? h("p", text) : null, actions.length ? h("div.row.wrap.center", actions) : null);
}
export const fmtDate = (ms, opts = { weekday: "short", day: "numeric", month: "short", year: "numeric" }) => new Date(ms).toLocaleDateString(undefined, opts);
export const fmtDateTime = (ms) => new Date(ms).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

/* ------------------------------------------------------------- thumbnails */

const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    io.unobserve(e.target);
    loadThumb(e.target);
  }
}, { rootMargin: "600px 0px" }) : null;

async function loadThumb(img) {
  const it = lib.items.get(img.dataset.id);
  if (!it) return;
  const url = await thumbURL(it);
  if (url) { img.src = url; img.classList.remove("none"); }
  else img.classList.add("none");
}
export function thumbImg(it, cls = "") {
  const img = h("img" + (cls ? "." + cls : ""), { alt: "", decoding: "async", draggable: "false", dataset: { id: it.id } });
  img.addEventListener("load", () => img.classList.add("in"), { once: true });
  if (io) io.observe(img); else loadThumb(img);
  return img;
}
// Refresh thumbnails of one item everywhere on the page (after an edit).
on("item", (id) => { for (const img of $$(`img[data-id="${CSS.escape(id)}"]`)) { img.classList.remove("in"); loadThumb(img); } });

/* -------------------------------------------------------------- selection */

export const sel = { ids: new Set(), anchor: null, order: [] };
export const selecting = () => sel.ids.size > 0;
export function setSelection(ids, anchor = null) {
  sel.ids = new Set(ids);
  if (anchor !== undefined) sel.anchor = anchor;
  emit("selection");
}
export function toggleSel(id) {
  if (sel.ids.has(id)) sel.ids.delete(id); else sel.ids.add(id);
  sel.anchor = id;
  haptic("select");
  emit("selection");
}
export function clearSelection() { if (!sel.ids.size) return false; sel.ids.clear(); sel.anchor = null; emit("selection"); return true; }
export function selectRange(toId) {
  const order = sel.order;
  const a = order.indexOf(sel.anchor), b = order.indexOf(toId);
  if (a < 0 || b < 0) { toggleSel(toId); return; }
  const [x, y] = a < b ? [a, b] : [b, a];
  for (let i = x; i <= y; i++) sel.ids.add(order[i]);
  emit("selection");
}
export const selectedItems = () => [...sel.ids].map((id) => lib.items.get(id)).filter(Boolean);

/* ------------------------------------------------------------------ tiles */

// What a tile shows besides the picture: when this changes the tile is redrawn.
export const tileSig = (it) => [it.fav ? 1 : 0, it.edited || it.copyOf ? 1 : 0, it.rating || 0, it.flag || "", it.label || "", it.missing ? 1 : 0, it.duration || 0, it.name, it.taken].join("|");
const tileLabel = (it) => [
  `${it.kind === "video" ? "Video" : "Photo"} ${it.name}, ${fmtDate(it.taken)}`,
  it.kind === "video" && it.duration ? fmt.time(it.duration) : "",
  it.fav ? "favourite" : "", it.rating ? it.rating + " star" + (it.rating === 1 ? "" : "s") : "",
  it.flag === "pick" ? "pick" : it.flag === "reject" ? "rejected" : "", it.label ? it.label + " label" : "",
  it.edited || it.copyOf ? "edited" : "", it.missing ? "file not on this device" : "",
].filter(Boolean).join(", ");
// Arrow keys move between tiles (keyboard users on desktop; TVs use spatial navigation).
function gridMove(t, key) {
  const grid = t.parentElement;
  const kids = grid.children;
  const idx = Array.prototype.indexOf.call(kids, t);
  let cols = 1;
  while (cols < kids.length && kids[cols].offsetTop === kids[0].offsetTop) cols++;
  const sib = (g, dir) => { let s = g.closest("section"); s = s && (dir > 0 ? s.nextElementSibling : s.previousElementSibling); return s && s.querySelector(".ph-grid"); };
  let to = null;
  if (key === "ArrowRight") to = kids[idx + 1] || (sib(grid, 1) && sib(grid, 1).firstElementChild);
  else if (key === "ArrowLeft") to = kids[idx - 1] || (sib(grid, -1) && sib(grid, -1).lastElementChild);
  else if (key === "ArrowDown") { to = kids[idx + cols]; if (!to) { const g = sib(grid, 1); if (g) to = g.children[Math.min(idx % cols, g.children.length - 1)]; else if (Math.floor(idx / cols) < Math.floor((kids.length - 1) / cols)) to = kids[kids.length - 1]; } }
  else if (key === "ArrowUp") { to = kids[idx - cols]; if (!to) { const g = sib(grid, -1); if (g) { const n = g.children.length; const last = n - 1 - ((n - 1) % cols); to = g.children[Math.min(n - 1, last + (idx % cols))]; } } }
  if (to && to.classList.contains("ph-tile")) { to.focus(); to.scrollIntoView({ block: "nearest" }); return true; }
  return false;
}
export function tile(it, { onOpen, list }) {
  const t = h("button.ph-tile", { type: "button", dataset: { id: it.id, sig: tileSig(it) }, "aria-label": tileLabel(it), "aria-pressed": "false" },
    thumbImg(it),
    it.kind === "video" ? h("span.ph-badge.dur", h("span", { html: icon("play"), style: "display:contents" }), it.duration ? fmt.time(it.duration) : "") : null,
    it.fav ? h("span.ph-badge.fav", { html: icon("heart") }) : null,
    it.edited || it.copyOf ? h("span.ph-badge.ed", { html: icon("tune"), title: "Edited" }) : null,
    it.rating ? h("span.ph-badge.stars", { title: it.rating + " star" + (it.rating === 1 ? "" : "s") }, "★" + it.rating) : null,
    it.flag === "pick" ? h("span.ph-badge.pick", { html: icon("flag"), title: "Pick" }) : it.flag === "reject" ? h("span.ph-badge.rej", { html: icon("reject"), title: "Rejected" }) : null,
    it.label ? h("span.ph-badge.lbl", { style: { background: labelColor(it.label) }, title: it.label[0].toUpperCase() + it.label.slice(1) + " label" }) : null,
    it.missing ? h("span.ph-badge.miss", { html: icon("warning"), title: "File not on this device" }) : null,
    h("span.ph-check", { html: icon("check") }));
  if (sel.ids.has(it.id)) { t.classList.add("sel"); t.setAttribute("aria-pressed", "true"); }
  let pressT = 0, pressed = false, sx = 0, sy = 0;
  t.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    pressed = false; sx = e.clientX; sy = e.clientY;
    clearTimeout(pressT);
    pressT = setTimeout(() => { pressed = true; toggleSel(it.id); haptic("tap"); }, 480);
  });
  const cancel = (e) => { if (!e || Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clearTimeout(pressT); };
  t.addEventListener("pointermove", cancel);
  t.addEventListener("pointerup", () => clearTimeout(pressT));
  t.addEventListener("pointercancel", () => clearTimeout(pressT));
  t.addEventListener("contextmenu", (e) => { if (e.pointerType !== "mouse" && pressed) e.preventDefault(); });
  t.addEventListener("click", (e) => {
    if (pressed) { pressed = false; e.preventDefault(); return; }
    if (e.shiftKey && sel.anchor) { selectRange(it.id); return; }
    if (e.ctrlKey || e.metaKey || selecting()) { toggleSel(it.id); return; }
    onOpen && onOpen(it, list());
  });
  t.addEventListener("keydown", (e) => {
    if (e.key === "x" || (e.key === " " && selecting())) { e.preventDefault(); toggleSel(it.id); }
    else if (/^Arrow/.test(e.key) && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (gridMove(t, e.key)) { e.preventDefault(); if (e.shiftKey) { const n = document.activeElement; if (n && n.dataset.id) { if (!sel.anchor) sel.anchor = it.id; selectRange(n.dataset.id); } } }
    }
  });
  return t;
}

// Grid with optional timeline groups. Returns an element that stays in sync
// with selection and density. opts: { items, group, onOpen, keepOrder, compact }
export function photoGrid(opts) {
  const root = h("div.ph-grid-wrap");
  const groupLevel = opts.group || "all";
  let flat = [], gen = 0;
  const list = () => flat;
  const render = () => {
    const my = ++gen;
    const items = opts.keepOrder ? opts.items.slice() : byTaken(opts.items.slice());
    const groups = groupLevel === "none" ? [{ key: "x", label: "", items }] : groupItems(items, groupLevel, { ascending: !!opts.ascending });
    flat = groups.flatMap((g) => g.items);
    sel.order = flat.map((i) => i.id);
    clear(root);
    // The first ~300 tiles (the first screens) are built now, across groups; everything
    // else is filled in idle time, in order. A day-grouped timeline of 10,000 photos
    // has thousands of small groups, so a per-group budget alone would build them all at once.
    let budget = 300;
    const queue = [];
    const pump = () => {
      if (my !== gen || (!root.isConnected && root.dataset.seen)) return;
      if (root.isConnected) root.dataset.seen = "1";
      let n = 0;
      while (queue.length && n < 400) {
        const q = queue[0];
        const to = Math.min(q.g.items.length, q.at + (400 - n));
        for (let i = q.at; i < to; i++) q.grid.append(tile(q.g.items[i], { onOpen: opts.onOpen, list }));
        n += to - q.at; q.at = to;
        if (q.at >= q.g.items.length) queue.shift();
      }
      if (queue.length) requestIdleCallbackish(pump);
    };
    for (const g of groups) {
      const head = g.label ? h("div.ph-ghead",
        h("h3", g.label),
        h("span.muted.small", g.items.length + ""),
        h("button.ph-gsel", { type: "button", title: "Select this group", "aria-label": "Select " + g.label, onclick: () => {
          const all = g.items.every((i) => sel.ids.has(i.id));
          for (const i of g.items) all ? sel.ids.delete(i.id) : sel.ids.add(i.id);
          emit("selection");
        }, html: icon("select") })) : null;
      const grid = h("div.ph-grid" + (store.get("fit", false) ? ".fit" : ""));
      const first = Math.min(g.items.length, Math.max(0, budget));
      for (let i = 0; i < first; i++) grid.append(tile(g.items[i], { onOpen: opts.onOpen, list }));
      budget -= first;
      // the rest is built in idle time (stops when the grid was rebuilt or left the page)
      if (g.items.length > first) queue.push({ g, grid, at: first });
      root.append(h("section.ph-group", { dataset: { key: g.key, t: String(g.items[0] ? g.items[0].taken : 0) } }, head, grid));
    }
    if (queue.length) requestIdleCallbackish(pump);
    markSel();
  };
  const markSel = () => {
    for (const t of root.querySelectorAll(".ph-tile")) { const on = sel.ids.has(t.dataset.id); if (t.classList.contains("sel") !== on) { t.classList.toggle("sel", on); t.setAttribute("aria-pressed", String(on)); } }
    root.classList.toggle("selecting", selecting());
  };
  onWhile(root, "selection", markSel);
  render();
  // Same photos in the same order (a favourite, rating or label changed): redraw only
  // the tiles that changed instead of rebuilding a grid of thousands.
  const patch = (items) => {
    const next = opts.keepOrder ? items.slice() : byTaken(items.slice());
    if (next.length !== flat.length || next.some((it, i) => it.id !== flat[i].id || it.taken !== flat[i].taken)) return false;
    for (const t of root.querySelectorAll(".ph-tile")) {
      const it = lib.items.get(t.dataset.id);
      if (it && t.dataset.sig !== tileSig(it)) { const n = tile(it, { onOpen: opts.onOpen, list }); const had = document.activeElement === t; t.replaceWith(n); if (had) n.focus(); }
    }
    flat = next;
    return true;
  };
  root.refresh = (items) => { if (items) { if (patch(items)) { opts.items = items; markSel(); return; } opts.items = items; } render(); };
  root.items = () => flat;
  addPinchDensity(root);
  return root;
}
const requestIdleCallbackish = (f) => ("requestIdleCallback" in window ? requestIdleCallback(f, { timeout: 300 }) : setTimeout(f, 30));

// Pinch (touch) and ctrl+wheel change the grid density.
function addPinchDensity(el) {
  const pts = new Map();
  let base = 0;
  el.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) base = dist(); });
  el.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size !== 2 || !base) return;
    const r = dist() / base;
    if (r > 1.3) { setDensity(densityIndex() + 1); base = dist(); }
    else if (r < 0.77) { setDensity(densityIndex() - 1); base = dist(); }
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) base = 0; };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  function dist() { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  let acc = 0;
  el.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    acc += e.deltaY;
    if (Math.abs(acc) > 60) { setDensity(densityIndex() + (acc < 0 ? 1 : -1)); acc = 0; }
  }, { passive: false });
}

export function densityControls() {
  return h("div.row.density",
    iconBtn("zoomOut", "Smaller thumbnails (Ctrl + scroll, pinch)", () => setDensity(densityIndex() - 1), "sm"),
    iconBtn("zoomIn", "Bigger thumbnails", () => setDensity(densityIndex() + 1), "sm"));
}

/* ---------------------------------------------------------- photo picker */

// Pick photos from the library in a dialog. → Promise<Item[]>
export function pickPhotos({ title = "Choose photos", min = 1, max = 50, kind = "image", preselect = [] } = {}) {
  const items = byTaken(allItems().filter((i) => !kind || i.kind === kind));
  const known = new Set(items.map((i) => i.id));
  const chosen = preselect.filter((id) => known.has(id)).slice(0, max);
  const count = h("span.muted.small", { "aria-live": "polite" });
  const grid = h("div.pick-grid");
  const tiles = new Map();
  let marked = new Set();
  // Only the tiles whose state changed are touched (libraries of thousands stay quick).
  const upd = () => {
    count.textContent = `${chosen.length} chosen${max < 100 ? ` (up to ${max})` : ""}`;
    const now = new Set(chosen);
    for (const id of marked) if (!now.has(id)) { const t = tiles.get(id); if (t) { t.classList.remove("sel"); t.dataset.n = ""; t.setAttribute("aria-pressed", "false"); } }
    chosen.forEach((id, i) => { const t = tiles.get(id); if (t) { t.classList.add("sel"); t.dataset.n = String(i + 1); t.setAttribute("aria-pressed", "true"); } });
    marked = now;
  };
  const make = (it) => {
    const t = h("button.pick-tile", { type: "button", dataset: { id: it.id }, "aria-pressed": "false", "aria-label": `${it.name}, ${fmtDate(it.taken)}`, onclick: () => {
      const i = chosen.indexOf(it.id);
      if (i >= 0) chosen.splice(i, 1);
      else if (chosen.length < max) chosen.push(it.id);
      else toast(`You can choose up to ${max}.`);
      upd();
    } }, thumbImg(it));
    tiles.set(it.id, t);
    return t;
  };
  const first = Math.min(items.length, 300);
  for (let i = 0; i < first; i++) grid.append(make(items[i]));
  if (items.length > first) {
    let at = first;
    const more = () => { if (!grid.isConnected && at > first) return; const to = Math.min(items.length, at + 400); const frag = document.createDocumentFragment(); for (let i = at; i < to; i++) frag.append(make(items[i])); grid.append(frag); at = to; upd(); if (at < items.length) requestIdleCallbackish(more); };
    requestIdleCallbackish(more);
  }
  upd();
  const body = items.length ? h("div.stack", count, grid) : emptyState("photo", "No photos yet", "Add some photos to your library first.");
  return dialog({
    title, wide: true, body,
    actions: [{ label: "Cancel", value: null }, { label: "Done", primary: true, value: () => chosen.slice() }],
  }).then((ids) => {
    if (!ids) return [];
    if (ids.length < min) { toast(`Choose at least ${min}.`); return []; }
    return ids.map((id) => lib.items.get(id)).filter(Boolean);
  });
}

// Pick one of the albums (or make a new one). → Promise<albumId | null>
export async function pickAlbum({ title = "Add to album" } = {}) {
  const { createAlbum } = await import("./library.js");
  const albums = [...lib.albums.values()].filter((a) => !a.rules).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const name = h("input.input", { placeholder: "New album name", "aria-label": "New album name" });
  let pick = null;
  const list = h("div.list", albums.map((a) => {
    const cover = a.cover && lib.items.get(a.cover);
    return h("button.item", { type: "button", onclick: (e) => { pick = a.id; e.currentTarget.closest(".dialog").querySelector(".btn.primary").click(); } },
      h("span.thumb", cover ? thumbImg(cover) : h("span", { html: icon("album"), style: "display:contents" })),
      h("span.meta", h("span.title", a.name), h("span.sub", plural(a.items.length, "item"))));
  }));
  const body = h("div.stack", albums.length ? list : null, h("form.row", { onsubmit: (e) => { e.preventDefault(); e.target.closest(".dialog").querySelector(".btn.primary").click(); } }, name));
  const v = await dialog({ title, body, actions: [{ label: "Cancel", value: null }, { label: "Add", primary: true, value: () => pick || (name.value.trim() ? "new:" + name.value.trim() : null) }] });
  if (!v) return null;
  if (v.startsWith("new:")) return (await createAlbum(v.slice(4))).id;
  return v;
}

export function chipRow(options, value, onPick, cls = "") {
  const row = h("div.chips" + (cls ? "." + cls : ""));
  const set = (v) => { for (const c of row.children) c.classList.toggle("on", c.dataset.v === String(v)); };
  for (const [v, label] of options) row.append(h("button.chip", { type: "button", dataset: { v: String(v) }, onclick: () => { set(v); onPick(v); } }, label));
  set(value);
  row.set = set;
  return row;
}

export function slider({ label, min = -100, max = 100, step = 1, value = 0, onInput, onChange, format = (v) => (v > 0 ? "+" + v : String(v)), reset = 0 }) {
  const out = h("span.sl-val", format(value));
  const input = h("input.range", { type: "range", min: String(min), max: String(max), step: String(step), value: String(value), "aria-label": label });
  const fill = () => {
    // centre-anchored fill for bipolar sliders
    const pct = (v) => ((v - min) / (max - min)) * 100;
    const z = pct(Math.max(min, Math.min(max, 0))), p = pct(+input.value);
    input.style.setProperty("--pct", p + "%");
    input.style.background = min < 0
      ? `linear-gradient(to right, var(--line) ${Math.min(z, p)}%, var(--accent) ${Math.min(z, p)}%, var(--accent) ${Math.max(z, p)}%, var(--line) ${Math.max(z, p)}%)`
      : `linear-gradient(to right, var(--accent) ${p}%, var(--line) ${p}%)`;
  };
  input.addEventListener("input", () => { out.textContent = format(+input.value); fill(); onInput && onInput(+input.value); });
  input.addEventListener("change", () => onChange && onChange(+input.value));
  const lab = h("button.sl-label", { type: "button", title: "Double-click to reset", ondblclick: () => { input.value = String(reset); input.dispatchEvent(new Event("input")); input.dispatchEvent(new Event("change")); } }, label);
  fill();
  const row = h("div.sl", h("div.sl-head", lab, out), input);
  row.set = (v) => { input.value = String(v); out.textContent = format(+v); fill(); };
  row.input = input;
  return row;
}

export const PALETTE = ["#ffffff", "#000000", "#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#00c7be", "#007aff", "#5856d6", "#af52de", "#ff2d55", "#8e8e93"];
export function swatches(value, onPick) {
  const row = h("div.swatches");
  const set = (v) => { for (const b of row.querySelectorAll("button")) b.classList.toggle("on", b.dataset.c === v); custom.value = /^#[0-9a-f]{6}$/i.test(v) ? v : "#ffffff"; };
  for (const c of PALETTE) row.append(h("button.sw", { type: "button", title: c, "aria-label": "Colour " + c, dataset: { c }, style: { background: c }, onclick: () => { set(c); onPick(c); } }));
  const custom = h("input.sw-custom", { type: "color", "aria-label": "Custom colour", oninput: () => { onPick(custom.value); set(custom.value); } });
  row.append(custom);
  set(value);
  row.set = set;
  return row;
}

export function placeholderTile(iconName) { return h("span.ph-ph", { html: icon(iconName) }); }
void prefs;
