// Cull: a Lightroom-style culling screen. A big loupe (or 2-up / 4-up compare),
// a filmstrip, and one-key decisions: 1–5 stars, 0 clears, P pick, X reject,
// U unflag, 6–9 colour labels, arrows to move, C to compare, Space for "auto-
// advance". Filters by rating, flag, label and EXIF search tokens. Works with
// a mouse, keyboard, phone swipes (left/right move, up = pick, down = reject),
// a TV remote and a gamepad (LB/RB move, X pick, Y reject, LT/RT stars).
import { h, clear, icon, iconBtn, toast, shortcut, gamepadMap, registerCommand, device, menu, haptic, plural } from "../core/core.js";
import { store, onWhile } from "./store.js";
import { lib, allItems, byTaken, thumbURL, fullURL, getEdit, setRating, setFlag, setLabel, albumById, smartAlbums } from "./library.js";
import { loadBitmap, render } from "./render.js";
import { LABELS, labelColor, nextLabel, cullFilter, nextUndecided, compareCells, cullStats, swipeAction } from "./cullmath.js";
import { nextRating, starText } from "./organize.js";
import { exposureLine } from "./exif.js";
import { modes, openViewer } from "./viewer.js";
import { emptyState, go, selectedItems, clearSelection, fmtDateTime } from "./ui.js";

let active = null;           // the open cull screen's API
let pendingIds = null;       // items handed over from a selection
export const cullActive = () => !!(active && active.page.isConnected && !modes.viewer && !modes.editor && !modes.slideshow && !document.querySelector(".backdrop"));
export function cullWith(items) { pendingIds = items.map((i) => i.id); go("#/cull?src=sel"); }

// The biggest picture we can show for an item: rendered edit, original, or (RAW / TIFF) decoded bitmap.
export async function bigMedia(it, maxSide, still) {
  const r = getEdit(it.id);
  if (r || it.kind !== "image") {
    if (it.kind !== "image") return null;
    const bmp = await loadBitmap(it, { maxSide });
    if (!still()) return null;
    const c = render(bmp, r, { maxSide });
    return c;
  }
  const u = await fullURL(it);
  if (!u) return null;
  const img = new Image();
  img.src = u;
  try { await img.decode(); return img; }
  catch {
    const bmp = await loadBitmap(it, { maxSide });
    const c = document.createElement("canvas");
    c.width = bmp.width; c.height = bmp.height;
    c.getContext("2d").drawImage(bmp, 0, 0);
    return c;
  }
}

export function cullPage(q = {}) {
  clearSelection();
  const src = q.src || store.get("cullSrc", "all");
  const f = { minRating: 0, flag: "any", label: "any", query: "", ...store.get("cullFilter", {}) };
  let mode = store.get("cullMode", 1); // 1, 2 or 4 photos
  let auto = store.get("cullAuto", true);
  let list = [], idx = 0, act = 0; // act = active cell in compare mode
  let handoff = src === "sel" && pendingIds ? pendingIds.slice() : null;

  const sourceItems = () => {
    if (handoff) return handoff.map((id) => lib.items.get(id)).filter((i) => i && !i.trashed);
    if (src === "all") return byTaken(allItems().filter((i) => !i.missing));
    const a = albumById(src);
    return a ? (a.keepOrder ? a.items : byTaken(a.items.slice())) : [];
  };

  const stage = h("div.cull-stage", { "aria-live": "polite" });
  const strip = h("div.cull-strip", { role: "listbox", "aria-label": "Photos" });
  const statsEl = h("span.cull-stats.small.muted");
  const search = h("input.input.cull-q", { type: "search", placeholder: "Filter: iso:100-800 f<2.8 lens:50mm camera:… from:2024-05", value: f.query, "aria-label": "Filter by EXIF",
    onkeydown: (e) => { if (e.key === "Enter") { f.query = search.value.trim(); saveF(); rebuild(true); search.blur(); } e.stopPropagation(); } });
  const saveF = () => store.set("cullFilter", { minRating: f.minRating, flag: f.flag, label: f.label, query: f.query });
  const chipSel = (label, options, get, setv) => h("button.chip.cull-chip", { type: "button", onclick: (e) => menu(e, options.map(([v, l]) => ({ label: (get() === v ? "✓ " : "") + l, onclick: () => { setv(v); saveF(); rebuild(true); } }))) }, label());
  const filters = h("div.cull-filters.row.wrap");
  const drawFilters = () => clear(filters).append(
    chipSel(() => (f.minRating ? "≥ " + "★".repeat(f.minRating) : "Any rating"), [[0, "Any rating"], [1, "★ and up"], [2, "★★ and up"], [3, "★★★ and up"], [4, "★★★★ and up"], [5, "★★★★★"]], () => f.minRating, (v) => { f.minRating = v; }),
    chipSel(() => ({ any: "Any flag", pick: "Picks", reject: "Rejects", unflagged: "Unflagged", notReject: "Hide rejects" }[f.flag]), [["any", "Any flag"], ["pick", "Picks"], ["reject", "Rejects"], ["unflagged", "Unflagged"], ["notReject", "Hide rejects"]], () => f.flag, (v) => { f.flag = v; }),
    chipSel(() => (f.label === "any" ? "Any label" : f.label === "none" ? "No label" : (LABELS.find((l) => l.id === f.label) || {}).name + " label"), [["any", "Any label"], ["none", "No label"], ...LABELS.map((l) => [l.id, l.name])], () => f.label, (v) => { f.label = v; }),
    search,
    f.minRating || f.flag !== "any" || f.label !== "any" || f.query ? h("button.btn.ghost.sm", { type: "button", onclick: () => { Object.assign(f, { minRating: 0, flag: "any", label: "any", query: "" }); search.value = ""; saveF(); rebuild(true); } }, "Clear") : null);

  const srcSel = h("select.input.cull-src", { "aria-label": "Photos to cull", onchange: () => { store.set("cullSrc", srcSel.value); go("#/cull?src=" + encodeURIComponent(srcSel.value)); } },
    handoff ? h("option", { value: "sel", selected: true }, `Selection (${handoff.length})`) : null,
    h("option", { value: "all", selected: src === "all" }, "All photos"),
    smartAlbums().filter((a) => a.items.length && a.id !== "smart:videos").map((a) => h("option", { value: a.id, selected: src === a.id }, a.name)),
    [...lib.albums.values()].map((a) => h("option", { value: a.id, selected: src === a.id }, "Album: " + a.name)));
  const modeRow = h("div.chips.cull-modes", { role: "group", "aria-label": "Layout" });
  const drawModes = () => clear(modeRow).append(...[[1, "Loupe"], [2, "2-up"], [4, "4-up"]].map(([n, l]) => h("button.chip" + (mode === n ? ".on" : ""), { type: "button", "aria-pressed": String(mode === n), onclick: () => setMode(n) }, l)));
  const autoChip = h("button.chip", { type: "button", title: "After a decision, jump to the next photo (Space)", onclick: () => toggleAuto() });
  const drawAuto = () => { autoChip.textContent = auto ? "Auto-advance on" : "Auto-advance off"; autoChip.classList.toggle("on", auto); autoChip.setAttribute("aria-pressed", String(auto)); };

  const head = h("div.cull-head",
    h("div.row.wrap.cull-top", h("h1", "Cull"), srcSel, modeRow, autoChip, h("div.grow"), statsEl,
      iconBtn("info", "Culling keys", () => help())),
    filters);
  const page = h("div.page.cull-page", { dataset: { nav: "capture" }, tabindex: "-1" }, head, stage, strip);

  function rebuild(keepCurrent = false) {
    const cur = list[idx];
    list = cullFilter(sourceItems(), f);
    idx = keepCurrent && cur ? Math.max(0, list.indexOf(cur)) : Math.min(idx, Math.max(0, list.length - 1));
    if (idx < 0) idx = 0;
    drawFilters(); drawModes(); drawAuto();
    show();
  }
  const visible = () => list.slice(idx, idx + mode);
  const current = () => visible()[Math.min(act, visible().length - 1)] || null;

  let token = 0, busy = false;
  function show() {
    const my = ++token;
    const still = () => my === token && page.isConnected;
    const s = cullStats(list);
    statsEl.textContent = list.length ? `${idx + 1} / ${list.length} · ${s.picks} picks · ${s.rejects} rejects · ${s.undecided} to go` : "";
    clear(stage);
    if (!list.length) {
      stage.append(emptyState("flag", sourceItems().length ? "Nothing matches these filters" : "No photos to cull", sourceItems().length ? "Change or clear the filters above." : "Add photos first, then come back to pick the keepers."));
      drawStrip(); return;
    }
    const cells = compareCells(visible().length, stage.clientWidth >= stage.clientHeight * 0.9 || !stage.clientHeight);
    if (act >= visible().length) act = 0;
    visible().forEach((it, k) => {
      const [x, y, w, hh] = cells[k];
      const thumb = h("img.cull-img", { alt: it.name, draggable: "false" });
      thumbURL(it).then((u) => { if (u && still() && !thumb.src) thumb.src = u; });
      const cell = h("div.cull-cell" + (mode > 1 && k === act ? ".act" : ""), { style: { left: x * 100 + "%", top: y * 100 + "%", width: w * 100 + "%", height: hh * 100 + "%" }, onclick: () => { if (mode > 1) { act = k; show(); } } },
        thumb, badges(it), info(it));
      stage.append(cell);
      const maxSide = Math.round(Math.max(stage.clientWidth * w, stage.clientHeight * hh, 400) * Math.min(2, devicePixelRatio || 1));
      bigMedia(it, maxSide, still).then((m) => { if (!m || !still()) return; m.classList.add("cull-img"); if (m.tagName === "CANVAS") { m.setAttribute("role", "img"); m.setAttribute("aria-label", it.name); } thumb.replaceWith(m); }).catch(() => {});
    });
    // preload the next photo
    const n = list[idx + mode];
    if (n && n.kind === "image" && !getEdit(n.id)) fullURL(n).catch(() => {});
    drawStrip();
  }
  function badges(it) {
    return h("div.cull-badges",
      it.rating ? h("span.cull-stars", { "aria-label": plural(it.rating, "star") }, starText(it.rating)) : null,
      it.flag === "pick" ? h("span.cull-flag.pick", { html: icon("flag") + "<span>Pick</span>" }) : it.flag === "reject" ? h("span.cull-flag.reject", { html: icon("reject") + "<span>Reject</span>" }) : null,
      it.label ? h("span.cull-label", { style: { background: labelColor(it.label) }, title: (LABELS.find((l) => l.id === it.label) || {}).name + " label" }) : null);
  }
  function info(it) {
    const e = it.exif || {};
    const line = [it.camera, e.lens, exposureLine ? safe(() => exposureLine(e)) : ""].filter(Boolean).join(" · ");
    return h("div.cull-info.small", h("span.ellipsis", it.name), h("span.ellipsis", fmtDateTime(it.taken) + (line ? " · " + line : "")));
  }
  const safe = (fn) => { try { return fn() || ""; } catch { return ""; } };

  function drawStrip() {
    clear(strip);
    if (!list.length) return;
    const from = Math.max(0, idx - 30), to = Math.min(list.length, idx + 60);
    for (let i = from; i < to; i++) {
      const it = list[i];
      const on = i >= idx && i < idx + mode;
      const img = h("img", { alt: "", draggable: "false", loading: "lazy" });
      thumbURL(it).then((u) => { if (u) img.src = u; });
      const b = h("button.cull-th" + (on ? ".on" : "") + (it.flag === "reject" ? ".rej" : ""), { type: "button", role: "option", "aria-selected": String(on), title: it.name + (it.rating ? " · " + starText(it.rating) : ""), onclick: () => { idx = i; act = 0; show(); } },
        img, it.label ? h("i.cull-th-label", { style: { background: labelColor(it.label) } }) : null,
        it.flag === "pick" ? h("i.cull-th-pick", { html: icon("flag") }) : null,
        it.rating ? h("i.cull-th-stars", "★" + it.rating) : null);
      strip.append(b);
      if (i === idx) requestAnimationFrame(() => b.scrollIntoView({ block: "nearest", inline: "center", behavior: device.lowEnd ? "auto" : "smooth" }));
    }
  }

  function step(d) {
    if (!list.length) return;
    const n = idx + d * (mode > 1 ? 1 : 1);
    if (n < 0 || n >= list.length) { haptic("warn"); return; }
    idx = n; act = 0; show();
  }
  const advance = () => {
    if (!auto) { show(); return; }
    if (mode > 1) { if (act < visible().length - 1) { act++; show(); return; } }
    const n = nextUndecided(list, idx + (mode > 1 ? mode - 1 : 0));
    if (n < 0) { show(); toast("Every photo here has a decision.", { ms: 1800 }); return; }
    idx = n; act = 0; show();
  };
  // Decisions re-run the filters lazily: the decided photo stays on screen until we move on.
  async function decide(kind, v) {
    const it = current();
    if (!it) return;
    busy = true;
    try {
      if (kind === "rate") await setRating([it.id], nextRating(it.rating, v));
      else if (kind === "flag") await setFlag([it.id], it.flag === v ? null : v);
      else if (kind === "label") await setLabel([it.id], nextLabel(it.label, v));
    } finally { busy = false; }
    haptic("select");
    const t = kind === "rate" ? (it.rating ? starText(it.rating) : "Rating cleared") : kind === "flag" ? (it.flag === "pick" ? "Pick" : it.flag === "reject" ? "Rejected" : "Unflagged") : it.label ? (LABELS.find((l) => l.id === it.label) || {}).name + " label" : "Label cleared";
    toast(t, { ms: 900, id: "cull" });
    // re-apply the filters: if the photo no longer matches, the next one simply takes its place
    const pos = idx;
    list = cullFilter(sourceItems(), f);
    const i = list.indexOf(it);
    if (i < 0) { idx = Math.min(pos, Math.max(0, list.length - 1)); act = 0; show(); return; }
    idx = Math.max(0, i - act);
    if ((kind === "flag" && it.flag) || (kind === "rate" && it.rating)) advance(); else show();
  }
  function setMode(n) { mode = n; store.set("cullMode", n); act = 0; drawModes(); show(); }
  function toggleAuto() { auto = !auto; store.set("cullAuto", auto); drawAuto(); toast(auto ? "Auto-advance on: decisions jump to the next undecided photo." : "Auto-advance off.", { ms: 1600 }); }
  function open() { const it = current(); if (it) openViewer(list, list.indexOf(it)); }
  function edit() { const it = current(); if (it && it.kind === "image") import("./editor.js").then((m) => m.openEditor(it)); }
  function help() {
    import("../core/core.js").then(({ dialog }) => dialog({ title: "Culling keys", body: h("div.list", [
      ["← / →", "Previous / next photo"], ["1 – 5", "Star rating (same key again clears)"], ["0", "Clear rating"], ["P / X / U", "Pick / reject / unflag"],
      ["6 7 8 9", "Red, yellow, green, blue label"], ["C", "Loupe → 2-up → 4-up"], ["Space", "Auto-advance on / off"], ["N", "Next undecided photo"], ["Enter", "Open in the viewer"], ["E", "Edit"],
      ["Swipe", "Phone: left / right to move, up to pick, down to reject"], ["Gamepad", "LB / RB move, X pick, Y reject, LT / RT stars, Menu label"],
    ].map(([k, d]) => h("div.item", h("div.meta", d), h("kbd.badge", k)))) }));
  }

  // phone swipes on the stage
  let sw = null;
  stage.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" || e.pointerType === "pen") sw = [e.clientX, e.clientY]; });
  stage.addEventListener("pointerup", (e) => {
    if (!sw) return;
    const a = swipeAction(e.clientX - sw[0], e.clientY - sw[1], 60);
    sw = null;
    if (a === "next") step(1); else if (a === "prev") step(-1); else if (a === "pick") decide("flag", "pick"); else if (a === "reject") decide("flag", "reject");
  });
  stage.addEventListener("pointercancel", () => { sw = null; });
  stage.addEventListener("dblclick", () => open());

  active = { page, step, decide, current, unflag: async () => { const it = current(); if (it && it.flag) { await setFlag([it.id], null); toast("Unflagged", { ms: 900, id: "cull" }); show(); } }, setMode: () => setMode(mode === 1 ? 2 : mode === 2 ? 4 : 1), toggleAuto, open, edit, next: () => { const n = nextUndecided(list, idx); if (n >= 0) { idx = n; act = 0; show(); } else toast("Every photo here has a decision."); }, first: () => { idx = 0; act = 0; show(); }, last: () => { idx = Math.max(0, list.length - 1); act = 0; show(); } };
  onWhile(page, "library", () => { if (!page.isConnected || busy) return; const cur = list[idx]; list = cullFilter(sourceItems(), f); const i = cur ? list.indexOf(cur) : -1; if (i >= 0) idx = i; else idx = Math.min(idx, Math.max(0, list.length - 1)); show(); });
  addEventListener("resize", () => { if (page.isConnected) show(); });
  requestAnimationFrame(() => { rebuild(); page.focus({ preventScroll: true }); });
  pendingIds = null;
  return page;
}

/* --------------------------------------------- keys, gamepad, commands */

const A = () => active;
const when = cullActive;
shortcut("arrowright", "Cull: next photo", () => A().step(1), { when });
shortcut("arrowleft", "Cull: previous photo", () => A().step(-1), { when });
shortcut("arrowdown", "", () => A().step(1), { when });
shortcut("arrowup", "", () => A().step(-1), { when });
shortcut("home", "", () => A().first(), { when });
shortcut("end", "", () => A().last(), { when });
for (const n of [1, 2, 3, 4, 5]) shortcut(String(n), "", () => A().decide("rate", n), { when });
shortcut("0", "", () => A().decide("rate", 0), { when });
shortcut("p", "Cull: pick", () => A().decide("flag", "pick"), { when });
shortcut("x", "Cull: reject", () => A().decide("flag", "reject"), { when });
shortcut("u", "", () => A().unflag(), { when });
for (const l of LABELS) if (l.key) shortcut(l.key, "Cull: " + l.name.toLowerCase() + " label", () => A().decide("label", l.id), { when });
shortcut("c", "Cull: loupe / 2-up / 4-up", () => A().setMode(), { when });
shortcut(" ", "Cull: auto-advance on / off", () => A().toggleAuto(), { when });
shortcut("n", "Cull: next undecided", () => A().next(), { when });
shortcut("enter", "", () => A().open(), { when: () => when() && !(document.activeElement && /^(BUTTON|A|SELECT)$/.test(document.activeElement.tagName)) });
shortcut("e", "Cull: edit", () => A().edit(), { when });

// Gamepad: wrap the app's handlers so they still work elsewhere.
const wrap = (i, fn) => { const prev = gamepadMap[i]; gamepadMap[i] = () => (cullActive() ? fn() : prev && prev()); };
wrap(4, () => A().step(-1));
wrap(5, () => A().step(1));
wrap(2, () => A().decide("flag", "pick"));
wrap(3, () => A().decide("flag", "reject"));
wrap(6, () => { const it = A().current(); if (it && it.rating) A().decide("rate", it.rating - 1); });
wrap(7, () => { const it = A().current(); if (it && (it.rating || 0) < 5) A().decide("rate", (it.rating || 0) + 1); });
wrap(8, () => A().setMode());
wrap(9, () => A().decide("label", "green"));

registerCommand({ id: "photos:cull", label: "Cull photos (stars, picks, labels)", icon: "flag", keywords: ["culling", "rate", "review", "lightroom", "pick", "reject", "colour label", "compare", "2-up", "4-up"], run: () => { const l = selectedItems(); if (l.length > 1) cullWith(l); else go("#/cull"); } });
registerCommand({ id: "photos:cull-picks", label: "Cull: show picks only", icon: "flag", run: () => { store.set("cullFilter", { ...store.get("cullFilter", {}), flag: "pick" }); go("#/cull"); } });
registerCommand({ id: "photos:cull-unrated", label: "Cull: next undecided photo", icon: "flag", when: cullActive, run: () => A().next() });
registerCommand({ id: "photos:exif-search", label: (q) => `Find photos with ${q}`, icon: "search", input: true, hint: "iso:100-800 f<2.8 lens:50mm label:red rating>=3", run: (v) => go("#/search?q=" + encodeURIComponent(String(v || "").trim())), keywords: ["exif", "iso", "aperture", "lens"], searchOnly: true });
