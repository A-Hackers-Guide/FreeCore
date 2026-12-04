// FreePhotos pages: Photos timeline, Albums (manual + smart), Memories,
// Search, Trash, Library & storage, and the selection action bar.
import { h, icon, iconBtn, clear, toast, menu, fmt, confirmDialog, promptDialog, storageInfo, persistStorage, pickFiles, debounce, device, plural } from "../core/core.js";
import { store, onWhile, emit } from "./store.js";
import {
  lib, allItems, trashedItems, byTaken, importFiles, importFolderFiles, linkFolder, canLinkFolder, rescanFolder, unlinkFolder, reconnectFolders,
  setFav, trash, restore, deleteForever, emptyTrash, createAlbum, addToAlbum, removeFromAlbum, updateAlbum, deleteAlbum, smartAlbums, cameraAlbums, placeAlbums,
  albumById, search, allTags, libraryStats, markMissing, thumbURL, setRating, setFlag, setHidden, renameMany, hiddenItems,
} from "./library.js";
import { SORTS, sortItems, isDateSort, renderName } from "./organize.js";
import { onThisDay } from "./dates.js";
import { photoGrid, densityControls, emptyState, btn, sel, selecting, clearSelection, setSelection, selectedItems, pickAlbum, pickPhotos, thumbImg, chipRow, go } from "./ui.js";
import { openViewer, startSlideshow } from "./viewer.js";
import { shareItems, downloadItems, shareAlbumHtml, messengerItems } from "./share.js";
import { createWith } from "./create.js";
import { messengerAllowed } from "./safety.js";
import { pasteEditsTo, pasteSomeTo, applyFilterTo, applyPresetTo } from "./batch.js";
import { ruleAlbums } from "./library.js";
import { describeRules } from "./rules.js";
import { quickChips, applyQuick, quickValue, memoryReelsSection, trashSummary, storageBreakdownCard, albumZipDialog, importFolderDialog } from "./libraryui.js";

export const ctx = { albumId: null, trash: false };
const open = (albumId) => (it, list) => openViewer(list, list.indexOf(it), { albumId });

/* ------------------------------------------------------------ add photos */

export async function addPhotos() {
  const f = await pickFiles({ accept: "image/*,video/*,.heic,.heif,.avif,.tif,.tiff,.dng,.cr2,.cr3,.nef,.nrw,.arw,.orf,.rw2,.raf,.pef,.srw", multiple: true });
  if (f.length) importFiles(f);
}
export async function addFolder() {
  if (canLinkFolder()) return linkFolder();
  return importFolderDialog();
}
export function addMenu(e) {
  menu(e, [
    { label: "Photos and videos…", icon: "upload", onclick: addPhotos },
    { label: "Take a photo or video", icon: "camera", onclick: () => openCameraImport() },
    { label: "Scan a document", icon: "docScan", onclick: () => go("#/create/scan") },
    canLinkFolder() ? { label: "Link a folder (stays in place)…", icon: "folder", onclick: () => linkFolder() } : null,
    { label: canLinkFolder() ? "Copy a folder into FreePhotos (skips duplicates)…" : "Add a folder (skips duplicates)…", icon: "folder", onclick: () => importFolderDialog() },
    "-",
    { label: "Tip: drag & drop or paste (Ctrl+V) photos anywhere", icon: "info", onclick: () => {} },
  ]);
}

// Camera: captures are saved straight into the library (on this device).
export async function openCameraImport(mode = "photo") {
  const { openCamera } = await import("./camera.js");
  return openCamera({ mode });
}

/* ---------------------------------------------------------------- photos */

export function photosPage() {
  ctx.albumId = null; ctx.trash = false;
  const level = () => store.get("group", "day");
  const count = h("span.muted.small");
  const banners = h("div.stack.banners");
  const memBox = h("div");
  const body = h("div");
  let grid = null, gridKey = "";
  const groupChips = chipRow([["day", "Days"], ["month", "Months"], ["year", "Years"], ["all", "All"]], level(), (v) => { store.set("group", v); render(); });
  const sortBtn = iconBtn("sort", "Sort", (e) => menu(e, SORTS.map(([k, l]) => ({ label: l + (store.get("sort", "taken-desc") === k ? " ✓" : ""), icon: "sort", onclick: () => { store.set("sort", k); render(); } }))));
  const fitBtn = iconBtn("aspect", "Show whole photos / square tiles", () => { store.set("fit", !store.get("fit", false)); fitBtn.classList.toggle("on", store.get("fit", false)); render(); });
  fitBtn.classList.toggle("on", store.get("fit", false));
  const head = h("div.page-head",
    h("h1", "Photos"), count,
    h("div.row.wrap.head-tools", groupChips, densityControls(), sortBtn, fitBtn,
      iconBtn("calendar", "Jump to date (J)", () => import("./eventsview.js").then((m) => m.jumpToDate())),
      iconBtn("slideshow", "Slideshow", () => { const l = grid ? grid.items() : []; if (l.length) startSlideshow(l, 0); }),
      iconBtn("select", "Select", () => { const l = grid ? grid.items() : []; if (l.length) setSelection([l[0].id], l[0].id); toast("Tap photos to select them. Shift-click selects a range.", { ms: 2500 }); }),
      h("button.btn.primary.sm", { type: "button", onclick: addMenu }, h("span", { html: icon("add"), style: "display:contents" }), "Add")));
  const scrub = h("div.scrubber", { "aria-hidden": "true" });
  const quickBox = h("div.quick-box");
  const page = h("div.page.photos-page", head, quickBox, banners, memBox, body, scrub);

  const render = () => {
    const everything = allItems();
    const items = applyQuick(everything);
    const q = quickValue();
    count.textContent = everything.length ? (q !== "all" ? `${fmt.num(items.length)} of ${fmt.num(everything.length)} items` : fmt.num(everything.length) + " items") : "";
    clear(quickBox);
    if (everything.length) quickBox.append(quickChips(everything, () => render()));
    clear(banners);
    if (lib.needsPermission.length) banners.append(h("div.note", h("span", { html: icon("folder"), style: "display:contents" }),
      h("div.grow", `FreePhotos needs your OK to read ${lib.needsPermission.map((d) => `"${d.name}"`).join(", ")} again.`),
      h("button.btn.sm.primary", { type: "button", onclick: async () => { if (await reconnectFolders()) toast("Folders reconnected."); } }, "Reconnect")));
    const missing = items.filter((i) => i.missing).length;
    if (missing) banners.append(h("div.note", h("span", { html: icon("warning"), style: "display:contents" }), h("div.grow", `${missing} item${missing === 1 ? "" : "s"} came from a backup without the files. Add the same files again to bring them back with their albums, favourites and edits.`)));
    clear(memBox);
    const mem = q === "all" ? onThisDay(items, { spread: 1 }) : [];
    if (mem.length) {
      memBox.append(h("div.section", h("h2", "Memories"), h("a.small", { href: "#/memories" }, "See all")),
        h("div.mem-shelf", mem.map((m) => h("button.mem-card", { type: "button", onclick: () => startSlideshow(m.items, 0, { transition: "kenburns", music: store.get("memMusic", true) ? "generated" : undefined }) }, thumbImg(m.items[0]), h("span.mem-label", m.label), h("span.mem-sub", plural(m.items.length, "item"))))));
    }
    if (!everything.length) { clear(body); body.append(firstRun()); grid = null; gridKey = ""; return; }
    if (!items.length) { clear(body); body.append(emptyState("filter", "No photos match", "Nothing in your library has this rating or flag yet.", h("button.btn.primary", { type: "button", onclick: () => { store.set("quick", "all"); render(); } }, "Show all"))); grid = null; gridKey = ""; return; }
    const sort = store.get("sort", "taken-desc");
    const dated = isDateSort(sort);
    groupChips.hidden = !dated;
    // Same layout as before (a favourite or rating changed, a photo was added): update the
    // existing grid in place instead of rebuilding thousands of tiles.
    const key = [sort, level(), store.get("fit", false), q].join("|");
    if (grid && key === gridKey && grid.isConnected) { grid.refresh(sortItems(items, sort)); buildScrubber(dated && level() !== "all"); return; }
    gridKey = key;
    clear(body);
    grid = dated ? photoGrid({ items: sortItems(items, sort), group: level(), keepOrder: true, ascending: sort === "taken-asc", onOpen: open(null) })
      : photoGrid({ items: sortItems(items, sort), group: "none", keepOrder: true, onOpen: open(null) });
    body.append(grid);
    buildScrubber(dated && level() !== "all");
  };
  // Timeline scrubber: drag down the right edge to jump through the years.
  function buildScrubber(on) {
    clear(scrub);
    scrub.hidden = !on || device.form === "tv";
    if (scrub.hidden) return;
    const secs = [...body.querySelectorAll("section.ph-group")];
    if (secs.length < 6) { scrub.hidden = true; return; }
    const years = [];
    secs.forEach((s, i) => { const y = new Date(+s.dataset.t).getFullYear(); if (!years.length || years[years.length - 1].y !== y) years.push({ y, i }); });
    for (const { y, i } of years) scrub.append(h("span.scrub-y", { style: { top: (i / secs.length) * 100 + "%" } }, String(y)));
    const bubble = h("span.scrub-bubble");
    scrub.append(bubble);
    const jump = (e) => {
      const r = scrub.getBoundingClientRect();
      const f = Math.max(0, Math.min(0.999, (e.clientY - r.top) / r.height));
      const s = secs[Math.floor(f * secs.length)];
      if (!s) return;
      s.scrollIntoView({ block: "start" });
      bubble.textContent = s.querySelector("h3") ? s.querySelector("h3").textContent : "";
      bubble.style.top = f * 100 + "%";
      scrub.classList.add("active");
    };
    scrub.onpointerdown = (e) => { scrub.setPointerCapture(e.pointerId); jump(e); scrub.onpointermove = jump; };
    scrub.onpointerup = scrub.onpointercancel = () => { scrub.onpointermove = null; setTimeout(() => scrub.classList.remove("active"), 700); };
  }
  render();
  const again = debounce(() => { const y = page.parentElement ? page.parentElement.scrollTop : 0; render(); if (page.parentElement) page.parentElement.scrollTop = y; }, 250);
  onWhile(page, "library", again);
  page.items = () => (grid ? grid.items() : []);
  return page;
}

function firstRun() {
  return h("div.first-run",
    emptyState("photo", "Your photos, on your device", "Add photos and videos from this device. Nothing is uploaded: FreePhotos keeps them in this browser (or reads them straight from a folder you link) and does all editing here.",
      btn("upload", "Add photos", addPhotos, "primary"),
      btn("folder", canLinkFolder() ? "Link a folder" : "Add a folder", addFolder, "ghost")),
    h("p.small.muted.center-text", "Tip: drag photos onto this window, or paste a screenshot with Ctrl+V."),
    h("div.center-text", h("button.linkish", { type: "button", onclick: () => makeSamples() }, "No photos handy? Try it with 12 sample images")));
}

// Generated sample images (gradients and shapes) with dates in their names.
export async function makeSamples() {
  const t = toast("Making sample images…", { ms: 30000 });
  const now = new Date();
  const out = [];
  const pad = (n) => String(n).padStart(2, "0");
  const palettes = [["#ff7e5f", "#feb47b"], ["#2193b0", "#6dd5ed"], ["#cc2b5e", "#753a88"], ["#11998e", "#38ef7d"], ["#fc4a1a", "#f7b733"], ["#373b44", "#4286f4"], ["#ee9ca7", "#ffdde1"], ["#3a1c71", "#ffaf7b"], ["#0f2027", "#2c5364"], ["#f12711", "#f5af19"], ["#8e2de2", "#4a00e0"], ["#00b09b", "#96c93d"]];
  for (let i = 0; i < 12; i++) {
    const w = i % 3 === 0 ? 1200 : 1600, hh = i % 3 === 0 ? 1600 : 1067;
    const c = document.createElement("canvas"); c.width = w; c.height = hh;
    const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, w, hh); g.addColorStop(0, palettes[i][0]); g.addColorStop(1, palettes[i][1]);
    x.fillStyle = g; x.fillRect(0, 0, w, hh);
    x.fillStyle = "rgba(255,255,255,.85)"; x.beginPath(); x.arc(w * 0.72, hh * 0.3, Math.min(w, hh) * 0.12, 0, 7); x.fill();
    x.fillStyle = "rgba(0,0,0,.25)";
    x.beginPath(); x.moveTo(0, hh); for (let k = 0; k <= 8; k++) x.lineTo((w / 8) * k, hh * (0.62 + 0.12 * Math.sin(k * 1.3 + i))); x.lineTo(w, hh); x.fill();
    x.fillStyle = "rgba(0,0,0,.4)";
    x.beginPath(); x.moveTo(0, hh); for (let k = 0; k <= 8; k++) x.lineTo((w / 8) * k, hh * (0.78 + 0.08 * Math.cos(k * 1.7 + i))); x.lineTo(w, hh); x.fill();
    x.fillStyle = "#fff"; x.font = `700 ${Math.round(hh * 0.06)}px system-ui, sans-serif`; x.fillText("Sample " + (i + 1), w * 0.06, hh * 0.12);
    // dates: a few today-ish, one on this day last year (for Memories), the rest spread out
    const d = i === 0 ? new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), 10, 30) : i === 1 ? new Date(now.getFullYear() - 3, now.getMonth(), now.getDate(), 16, 5) : new Date(now.getTime() - i * 9 * 86400000 - i * 3600000);
    const name = `IMG_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(i)}.jpg`;
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
    out.push(new File([blob], name, { type: "image/jpeg", lastModified: d.getTime() }));
  }
  t.remove();
  const added = await importFiles(out);
  for (const it of added) { it.tags = ["sample"]; }
  if (added.length) { const { db } = await import("./store.js"); await db.putMany("items", added.map((i) => [i.id, i])); emit("library"); }
}

/* ---------------------------------------------------------------- albums */

function albumCard(a) {
  const items = a.items || [];
  const coverItem = a.cover ? lib.items.get(a.cover) : null;
  const cover = coverItem && !coverItem.trashed ? coverItem : items[0] && typeof items[0] === "object" ? items[0] : items[0] ? lib.items.get(items[0]) : null;
  return h("a.tile.album-tile", { href: "#/album/" + encodeURIComponent(a.id) },
    h("span.art", cover ? thumbImg(cover) : h("span", { html: icon(a.icon || "album"), style: "display:contents" })),
    h("span.title", a.name), h("span.sub", `${items.length} item${items.length === 1 ? "" : "s"}`));
}
export function albumsPage() {
  ctx.albumId = null; ctx.trash = false;
  const page = h("div.page");
  const SORT_ALBUMS = [["recent", "Recent"], ["name", "Name"], ["count", "Size"], ["oldest", "Oldest"]];
  const render = () => {
    const how = store.get("albumSort", "recent");
    const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    const firstTaken = (a) => a.items.reduce((m, id) => { const it = lib.items.get(id); return it && it.taken < m ? it.taken : m; }, Infinity);
    const mine = [...lib.albums.values()].filter((a) => !a.rules).map((a) => ({ ...a, items: a.items.filter((id) => { const it = lib.items.get(id); return it && !it.trashed; }) }))
      .sort(how === "name" ? (a, b) => coll.compare(a.name, b.name) : how === "count" ? (a, b) => b.items.length - a.items.length : how === "oldest" ? (a, b) => firstTaken(a) - firstTaken(b) : (a, b) => (b.updated || 0) - (a.updated || 0));
    const ruled = ruleAlbums().map((a) => albumById(a.id)).filter(Boolean).sort((a, b) => coll.compare(a.name, b.name));
    const smart = smartAlbums().filter((a) => a.items.length || a.id === "smart:favourites");
    const places = placeAlbums(), cams = cameraAlbums();
    const newSmart = () => import("./ruleui.js").then((m) => m.ruleAlbumDialog());
    clear(page).append(
      h("div.page-head", h("h1", "Albums"),
        mine.length > 1 ? h("div.row.wrap.head-tools", chipRow(SORT_ALBUMS, how, (v) => { store.set("albumSort", v); render(); })) : null,
        h("div.row.wrap",
          h("button.btn.ghost.sm", { type: "button", onclick: newSmart }, h("span", { html: icon("filter"), style: "display:contents" }), "New smart album"),
          h("button.btn.primary.sm", { type: "button", onclick: newAlbum }, h("span", { html: icon("add"), style: "display:contents" }), "New album"))),
      mine.length ? h("div.grid.albums", mine.map(albumCard)) : h("p.muted", "No albums yet. Make one, or select photos and choose Add to album."),
      h("div.section", h("h2", "Your smart albums"), h("button.linkish.small", { type: "button", onclick: newSmart }, "New")),
      ruled.length ? h("div.grid.albums", ruled.map((a) => { const c = albumCard(a); c.title = describeRules(a.rules); return c; })) : h("p.muted.small", "Smart albums fill themselves from rules, like \"rated 4 stars or more, taken this year\" or \"videos longer than a minute\"."),
      h("div.section", h("h2", "Smart albums")),
      h("div.grid.albums", smart.map(albumCard), albumCard({ id: "memories", name: "Memories", icon: "sparkle", items: onThisDay(allItems(), { spread: 1 }).flatMap((m) => m.items) })),
      ...(places.length ? [h("div.section", h("h2", "Places"), h("a.small", { href: "#/map" }, "Map")), h("div.shelf", places.slice(0, 40).map(albumCard))] : []),
      ...(cams.length ? [h("div.section", h("h2", "Cameras")), h("div.shelf", cams.slice(0, 40).map(albumCard))] : []),
      h("div.section", h("h2", "More")),
      h("div.list",
        h("a.item", { href: "#/events" }, h("span.thumb", { html: icon("calendar") }), h("span.meta", h("span.title", "Events"), h("span.sub", "Days out, parties and trips, found by date"))),
        h("a.item", { href: "#/smart" }, h("span.thumb", { html: icon("sparkle") }), h("span.meta", h("span.title", "Smart tools"), h("span.sub", "Duplicates, bursts, blurry photos, documents, colours"))),
        h("a.item", { href: "#/map" }, h("span.thumb", { html: icon("map") }), h("span.meta", h("span.title", "Places map"), h("span.sub", `${allItems().filter((i) => i.gps).length} photos with a location`))),
        h("a.item", { href: "#/hidden" }, h("span.thumb", { html: icon("lock") }), h("span.meta", h("span.title", "Hidden"), h("span.sub", "Locked with a PIN"))),
        h("a.item", { href: "#/trash" }, h("span.thumb", { html: icon("delete") }), h("span.meta", h("span.title", "Trash"), h("span.sub", `${plural(trashedItems().length, "item")} · emptied after ${store.get("trashDays", 30)} days`))),
        h("a.item", { href: "#/library" }, h("span.thumb", { html: icon("folder") }), h("span.meta", h("span.title", "Folders & storage"), h("span.sub", "Linked folders, space used, missing files")))));
  };
  render();
  onWhile(page, "library", debounce(render, 250));
  return page;
}
async function newAlbum(ids = []) {
  const name = await promptDialog("New album", { placeholder: "Album name", okLabel: "Create" });
  if (!name) return null;
  const a = await createAlbum(name, Array.isArray(ids) ? ids : []);
  go("#/album/" + a.id);
  return a;
}

export function albumPage({ id }) {
  if (id === "memories") return memoriesPage();
  const a0 = albumById(id);
  if (!a0) return h("div.page", emptyState("album", "Album not found", "It may have been deleted.", h("a.btn.primary", { href: "#/albums" }, "All albums")));
  ctx.albumId = a0.manual ? id : null; ctx.trash = false;
  const page = h("div.page");
  let grid = null;
  const render = () => {
    const a = albumById(id);
    if (!a) { go("#/albums"); return; }
    const ruleMenu = a.ruled ? iconBtn("more", "Smart album options", (e) => menu(e, [
      { label: "Edit rules", icon: "filter", onclick: () => import("./ruleui.js").then((m) => m.ruleAlbumDialog(lib.albums.get(id))) },
      { label: "Copy into a normal album", icon: "album", onclick: async () => { const al = await createAlbum(a.name + " (copy)", a.items.map((i) => i.id)); go("#/album/" + al.id); } },
      { label: "Delete smart album", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Delete this smart album?", "Only the rules are deleted. The photos stay in your library.", "Delete", true)) { await deleteAlbum(id); go("#/albums"); } } },
    ])) : null;
    const tools = h("div.row.wrap",
      a.event && a.items.length ? btn("album", "Keep as album", () => import("./eventsview.js").then((m) => m.saveEventAsAlbum(a)), "ghost sm") : null,
      ruleMenu,
      a.items.length ? iconBtn("slideshow", "Slideshow", () => startSlideshow(grid.items(), 0)) : null,
      a.items.length ? iconBtn("share", "Share all", () => shareItems(a.items)) : null,
      a.items.length ? iconBtn("archive", "Export album as ZIP", () => albumZipDialog(a.items, a.name)) : null,
      a.manual ? iconBtn("add", "Add photos", async () => { const got = await pickPhotos({ title: "Add to " + a.name, kind: null, max: 500 }); if (got.length) { const n = await addToAlbum(id, got.map((i) => i.id)); toast(`Added ${n}.`); } }) : null,
      a.manual ? iconBtn("more", "Album options", (e) => menu(e, [
        { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Rename album", { value: a.name }); if (n) updateAlbum(id, { name: n }); } },
        { label: "Delete album", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Delete this album?", "The photos stay in your library.", "Delete album", true)) { await deleteAlbum(id); go("#/albums"); } } },
      ])) : null,
      densityControls());
    if (a.items.length && grid) grid.refresh(a.items);
    else grid = a.items.length ? photoGrid({ items: a.items, group: a.manual ? "none" : a.event ? "day" : "month", keepOrder: !!a.keepOrder, onOpen: open(a.manual ? id : null) }) : null;
    clear(page).append(
      a.event ? h("a.back-link", { href: "#/events", html: icon("back") + "<span>Events</span>" }) : h("a.back-link", { href: "#/albums", html: icon("back") + "<span>Albums</span>" }),
      h("div.page-head", h("h1", a.name), h("span.muted.small", plural(a.items.length, "item")), tools),
      a.ruled ? h("p.small.muted.rule-desc", describeRules(a.rules)) : null,
      grid || emptyState(a.icon || "album", "Nothing here yet", a.manual ? "Add photos from the Photos tab: select them, then Add to album." : a.ruled ? "No photos match these rules right now. Edit the rules from the ⋯ menu." : "Photos that match will show up here automatically."));
  };
  render();
  onWhile(page, "library", debounce(render, 250));
  return page;
}

/* -------------------------------------------------------------- memories */

export function memoriesPage() {
  ctx.albumId = null; ctx.trash = false;
  const page = h("div.page");
  const spread = store.get("memSpread", 1);
  const mem = onThisDay(allItems(), { spread });
  page.append(
    h("div.page-head", h("h1", "Memories"), h("div.row.head-tools",
      mem.length ? h("button.btn.primary.sm", { type: "button", onclick: () => startSlideshow(mem.flatMap((m) => m.items), 0, { transition: "kenburns", music: store.get("memMusic", true) ? "generated" : undefined }) }, h("span", { html: icon("play"), style: "display:contents" }), "Play all") : null,
      iconBtn("music", "Music for memories: " + (store.get("memMusic", true) ? "on" : "off"), (e) => { store.set("memMusic", !store.get("memMusic", true)); e.currentTarget.classList.toggle("on", store.get("memMusic", true)); toast(store.get("memMusic", true) ? "Memories play with music made on this device." : "Memories play without music."); }, store.get("memMusic", true) ? "on" : ""),
      h("a.btn.ghost.sm", { href: "#/create/year" }, "Year in review"),chipRow([[0, "This day"], [1, "± 1 day"], [3, "± 3 days"], [7, "This week"]], spread, (v) => { store.set("memSpread", +v); go("#/memories?s=" + v); }), h("span.muted.small", new Date().toLocaleDateString(undefined, { day: "numeric", month: "long" })))),
    ...(mem.length ? mem.map((m) => h("section.mem-year",
      h("div.section", h("h2", m.label), h("span.muted.small", String(m.year)), h("button.btn.ghost.sm", { type: "button", onclick: () => startSlideshow(m.items, 0, { transition: "kenburns", music: store.get("memMusic", true) ? "generated" : undefined }) }, h("span", { html: icon("slideshow"), style: "display:contents" }), "Play")),
      photoGrid({ items: m.items, group: "none", onOpen: open(null) }))) : [emptyState("sparkle", "No memories today", "Photos taken on this day in earlier years show up here. The more years in your library, the more memories.")]),
    memoryReelsSection());
  return page;
}

/* ---------------------------------------------------------------- search */

export function searchPage(q = {}) {
  ctx.albumId = null; ctx.trash = false;
  const input = h("input.input#search-input", { type: "search", placeholder: "Search by date, camera, album, file name, tag…", value: q.q || "", "aria-label": "Search photos", autocomplete: "off" });
  const results = h("div");
  const sugg = h("div.chips.wrap");
  const run = () => {
    const v = input.value.trim();
    history.replaceState(null, "", "#/search" + (v ? "?q=" + encodeURIComponent(v) : ""));
    clear(results);
    if (!v) { results.append(h("p.muted", "Try \"2023\", \"May 2022\", \"last year\", a camera, an album name, a tag, \"videos\", \"favourites\" or \"screenshots\".")); return; }
    const found = search(v);
    results.append(h("p.muted.small", `${found.length} result${found.length === 1 ? "" : "s"}`),
      found.length ? photoGrid({ items: found, group: found.length > 60 ? "month" : "none", onOpen: open(null) }) : emptyState("search", "Nothing found", "Try fewer words, a year, or a camera name."));
  };
  const years = [...new Set(allItems().map((i) => new Date(i.taken).getFullYear()))].sort((a, b) => b - a).slice(0, 8);
  const cams = cameraAlbums().slice(0, 5).map((c) => c.name);
  const tags = allTags().slice(0, 10);
  const albums = [...lib.albums.values()].slice(0, 6).map((a) => a.name);
  for (const s of ["Favourites", "Videos", "Screenshots", "Edited", "Last year", ...years.map(String), ...cams, ...albums, ...tags]) sugg.append(h("button.chip", { type: "button", onclick: () => { input.value = s; run(); } }, s));
  input.addEventListener("input", debounce(run, 200));
  const page = h("div.page", h("div.page-head", h("h1", "Search")), h("div.search", h("span", { html: icon("search"), style: "display:contents" }), input), h("div.sugg", sugg), results);
  run();
  setTimeout(() => { if (!device.touch) input.focus(); }, 50);
  return page;
}

/* ----------------------------------------------------------------- trash */

export function trashPage() {
  ctx.albumId = null; ctx.trash = true;
  const page = h("div.page");
  const render = () => {
    const items = trashedItems();
    clear(page).append(
      h("div.page-head", h("h1", "Trash"), h("span.muted.small", plural(items.length, "item")),
        items.length ? h("div.row.wrap",
          btn("restore", "Restore all", async () => { const n = await restore(items.map((i) => i.id)); toast(`Restored ${n}.`); }, "ghost sm"),
          btn("delete", "Empty trash", async () => { if (await confirmDialog("Empty the trash?", `${plural(items.length, "item")} will be removed from FreePhotos for good. This can't be undone. Files in linked folders stay on your disk.`, "Delete forever", true)) { const n = await emptyTrash(); toast(`Deleted ${n} for good.`); } }, "danger sm")) : null),
      h("p.muted.small", `Items stay here for ${store.get("trashDays", 30)} days, then are removed for good. Select some to restore or delete them now.`),
      trashSummary(items),
      items.length ? photoGrid({ items, group: "none", keepOrder: true, onOpen: open(null) }) : emptyState("delete", "Trash is empty", "Deleted photos wait here for a while before they're gone."));
  };
  render();
  onWhile(page, "library", debounce(render, 250));
  return page;
}

/* ------------------------------------------------------ library & storage */

export function libraryPage() {
  ctx.albumId = null; ctx.trash = false;
  const page = h("div.page");
  const render = async () => {
    const st = libraryStats();
    const info = await storageInfo();
    const pct = info.quota ? Math.min(100, (info.used / info.quota) * 100) : 0;
    clear(page).append(
      h("div.page-head", h("h1", "Folders & storage")),
      h("div.card.stack",
        h("h3", "On this device"),
        h("p", `${fmt.num(st.photos)} photos · ${fmt.num(st.videos)} videos${st.linked ? ` · ${fmt.num(st.linked)} read from linked folders` : ""}${st.trash ? ` · ${st.trash} in trash` : ""}`),
        info.quota ? h("div.meter", h("i", { style: { width: pct + "%" } })) : null,
        h("p.small.muted", info.quota ? `This browser is using ${fmt.bytes(info.used)} of the ${fmt.bytes(info.quota)} it allows for FreeCore apps. Photos copied into FreePhotos: about ${fmt.bytes(st.bytes)}.` : "Storage details aren't available in this browser."),
        h("div.row.wrap",
          info.persisted ? h("span.badge", "Protected from clean-up") : h("button.btn.sm.primary", { type: "button", onclick: async () => { const ok = await persistStorage(); toast(ok ? "Your photos are now protected from automatic clean-up." : "The browser didn't allow it. Installing FreePhotos as an app usually helps."); render(); } }, "Keep my photos safe"),
          h("button.btn.sm.ghost", { type: "button", onclick: async () => { const n = await markMissing(); toast(n ? `Updated ${n} items.` : "Every item has its file."); } }, "Check for missing files")),
        h("p.small.muted", "Your photos never leave this device unless you share or download them. Backups (Settings → Backup & move) include albums, favourites, tags and edits, but not the photo files themselves.")),
      storageBreakdownCard(),
      storageManager(),
      h("div.section", h("h2", "Linked folders")),
      canLinkFolder() ? null : h("p.muted.small", "This browser can't link folders. Use Add → Add a folder to copy photos in instead."),
      lib.dirs.length ? h("div.list", lib.dirs.map((d) => {
        const need = lib.needsPermission.includes(d);
        return h("div.item",
          h("span.thumb", { html: icon("folder") }),
          h("span.meta", h("span.title", d.name), h("span.sub", need ? "Needs your OK to read again" : `${d.count} files · checked ${d.scanned ? fmt.ago(d.scanned) : "never"}`)),
          need ? h("button.btn.sm.primary", { type: "button", onclick: async () => { await reconnectFolders(); render(); } }, "Reconnect") : iconBtn("history", "Check for new photos", async () => { await rescanFolder(d.id); render(); }),
          iconBtn("close", "Unlink folder", async () => { if (await confirmDialog(`Unlink "${d.name}"?`, "Its photos leave FreePhotos (with their albums and edits). Nothing is deleted from your disk.", "Unlink", true)) { await unlinkFolder(d.id); render(); } }));
      })) : h("p.muted", "No linked folders. Linking reads photos straight from a folder without copying them."),
      h("div.row.wrap", canLinkFolder() ? btn("folder", "Link a folder", async () => { await linkFolder(); render(); }, "primary sm") : null, btn("upload", "Add photos", addPhotos, "ghost sm")));
  };
  render();
  onWhile(page, "library", debounce(render, 500));
  return page;
}

// Biggest items and clean-up suggestions (nothing is deleted without asking; trash is undoable).
function storageManager() {
  const all = allItems();
  const copied = all.filter((i) => i.src !== "fs");
  const big = copied.slice().sort((a, b) => (b.size || 0) - (a.size || 0)).slice(0, 24);
  const vids = copied.filter((i) => i.kind === "video"), shots = copied.filter((i) => i.screenshot);
  const sum = (l) => l.reduce((s, i) => s + (i.size || 0), 0);
  const tip = (ic, label, list, href) => list.length ? h("a.item", { href }, h("span.thumb", { html: icon(ic) }), h("span.meta", h("span.title", label), h("span.sub", `${list.length} · ${fmt.bytes(sum(list))}`))) : null;
  const assistant = h("a.item.primary-item", { href: "#/cleanup" }, h("span.thumb", { html: icon("storage") }), h("span.meta", h("span.title", "Free up space assistant"), h("span.sub", "Large videos, screenshots and blurry photos, with the space each would free")));
  const dupesHint = h("a.item", { href: "#/smart?t=dupes" }, h("span.thumb", { html: icon("dupe") }), h("span.meta", h("span.title", "Duplicates & similar shots"), h("span.sub", "Review and keep the best one")));
  return h("div.stack",
    h("div.section", h("h2", "Free up space")),
    h("div.list", assistant, dupesHint,
      tip("blurOn", "Blurry photos", all.filter((i) => i.kind === "image" && i.an && i.an.d > 0.004 && i.an.s < 14), "#/smart?t=blurry"),
      tip("phone", "Screenshots", shots, "#/smart?t=shots"),
      tip("movie", "Videos (largest files)", vids, "#/album/smart%3Avideos"),
      tip("reject", "Rejected photos", all.filter((i) => i.flag === "reject"), "#/album/smart%3Arejected")),
    big.length ? h("div.section", h("h2", "Biggest items"), h("span.muted.small", fmt.bytes(sum(big)))) : null,
    big.length ? photoGrid({ items: big, group: "none", keepOrder: true, onOpen: open(null) }) : null);
}

/* ------------------------------------------------------- selection bar */

export function buildActionBar() {
  const count = h("span.ab-count");
  const bar = h("div.actionbar", { role: "toolbar", "aria-label": "Selected items" });
  const normal = () => [
    iconBtn("close", "Clear selection (Esc)", () => clearSelection()), count, h("div.grow"),
    iconBtn("select", "Select all (Ctrl+A)", () => setSelection(sel.order, sel.anchor)),
    iconBtn("heart", "Favourite (F)", async () => { const items = selectedItems(); const on = !items.every((i) => i.fav); await setFav(items.map((i) => i.id), on); toast(on ? "Added to favourites" : "Removed from favourites"); }),
    iconBtn("album", "Add to album", async () => { const ids = [...sel.ids]; const a = await pickAlbum(); if (a) { const n = await addToAlbum(a, ids); toast(`Added ${n} to ${lib.albums.get(a).name}`); clearSelection(); } }),
    iconBtn("share", "Share", () => shareItems(selectedItems())),
    iconBtn("download", "Download", () => downloadItems(selectedItems())),
    iconBtn("collage", "Create…", (e) => createMenu(e)),
    iconBtn("more", "More", (e) => moreMenu(e)),
    iconBtn("delete", "Move to trash (Delete)", () => trashSelected()),
  ];
  const trashMode = () => [
    iconBtn("close", "Clear selection", () => clearSelection()), count, h("div.grow"),
    iconBtn("select", "Select all", () => setSelection(sel.order, sel.anchor)),
    btn("restore", "Restore", async () => { const n = await restore([...sel.ids]); clearSelection(); toast(`Restored ${n}.`); }, "sm"),
    btn("delete", "Delete forever", async () => { const ids = [...sel.ids]; if (await confirmDialog(`Delete ${ids.length} for good?`, "This can't be undone. Files in linked folders stay on your disk.", "Delete forever", true)) { await deleteForever(ids); clearSelection(); } }, "danger sm"),
  ];
  let mode = "";
  const upd = () => {
    const n = sel.ids.size;
    bar.classList.toggle("show", n > 0);
    document.documentElement.classList.toggle("has-selection", n > 0);
    const m = ctx.trash ? "trash" : "normal";
    if (m !== mode) { mode = m; bar.replaceChildren(...(m === "trash" ? trashMode() : normal())); }
    let bytes = 0;
    if (n && n <= 20000) for (const id of sel.ids) { const it = lib.items.get(id); if (it) bytes += it.size || 0; }
    count.textContent = `${n} selected`;
    count.title = bytes ? fmt.bytes(bytes) : "";
    count.setAttribute("aria-label", `${n} selected${bytes ? ", " + fmt.bytes(bytes) : ""}`);
  };
  function createMenu(e) {
    const items = selectedItems();
    const imgs = items.filter((i) => i.kind === "image");
    menu(e, [
      { label: "Slideshow", icon: "slideshow", onclick: () => startSlideshow(items, 0) },
      imgs.length >= 2 ? { label: "Collage", icon: "collage", onclick: () => { createWith("collage", imgs.slice(0, 9)); clearSelection(); } } : null,
      imgs.length === 2 ? { label: "Side by side", icon: "compare", onclick: () => { createWith("compare", imgs); clearSelection(); } } : null,
      imgs.length >= 2 ? { label: "Animation (GIF / video)", icon: "gif", onclick: () => { createWith("animate", imgs.sort((a, b) => a.taken - b.taken)); clearSelection(); } } : null,
      imgs.length ? { label: "Photos to PDF / print", icon: "pdf", onclick: () => { createWith("pdf", imgs); clearSelection(); } } : null,
      imgs.length === 1 ? { label: "Meme", icon: "meme", onclick: () => { createWith("meme", imgs); clearSelection(); } } : null,
      imgs.length === 1 ? { label: "Frame & mockup", icon: "phone", onclick: () => { createWith("mockup", imgs); clearSelection(); } } : null,
      imgs.length ? { label: "Movie (pan & zoom, music)", icon: "movie", onclick: () => { createWith("movie", imgs.sort((a, b) => a.taken - b.taken).slice(0, 100)); clearSelection(); } } : null,
      imgs.length ? { label: "Design (poster, card, post)", icon: "layers", onclick: () => { createWith("design", imgs.slice(0, 20)); clearSelection(); } } : null,
      imgs.length >= 2 && imgs.length <= 9 ? { label: "Merge: HDR, focus stack, long exposure", icon: "hdr", onclick: () => { createWith("merge", imgs); clearSelection(); } } : null,
      imgs.length ? { label: "Social sizes & share card (smart crop)", icon: "aspect", onclick: () => { createWith("social", imgs.slice(0, 12)); clearSelection(); } } : null,
      imgs.length ? { label: "Year-in-review collage", icon: "star", onclick: () => { createWith("year", imgs.sort((a, b) => a.taken - b.taken).slice(0, 16)); clearSelection(); } } : null,
      imgs.length ? { label: "Print layouts (ID photos, prints, contact sheet)", icon: "print", onclick: () => { createWith("print", imgs.slice(0, 300)); clearSelection(); } } : null,
      imgs.length ? { label: "Batch export to ZIP (convert, resize, watermark)", icon: "archive", onclick: () => { createWith("batch", imgs); clearSelection(); } } : null,
      imgs.length ? { label: "Album as one HTML file", icon: "code", onclick: async () => { const t = await promptDialog("Album title", { value: "Photos", okLabel: "Make file" }); if (t) shareAlbumHtml(imgs, t); } } : null,
      { label: "New album with these", icon: "album", onclick: async () => { const a = await newAlbum(items.map((i) => i.id)); if (a) clearSelection(); } },
    ]);
  }
  function moreMenu(e) {
    const items = selectedItems();
    menu(e, [
      store.get("clipboard", null) ? { label: "Paste edits", icon: "paste", onclick: () => pasteEditsTo(items) } : { label: "Paste edits (copy edits in the editor first)", icon: "paste", onclick: () => toast("Open a photo in the editor and choose More → Copy edits first.") },
      { label: "Apply a filter…", icon: "filter", onclick: () => applyFilterTo(items) },
      store.get("clipboard", null) ? { label: "Paste some edits…", icon: "paste", onclick: () => pasteSomeTo(items) } : null,
      { label: "Apply a preset…", icon: "tune", onclick: () => applyPresetTo(items) },
      "-",
      { label: "Rate…", icon: "star", onclick: (ev) => rateMenu(ev, items) },
      { label: "Flag as pick", icon: "flag", onclick: async () => { await setFlag(items.map((i) => i.id), "pick"); toast("Flagged as picks."); } },
      { label: "Reject", icon: "reject", onclick: async () => { await setFlag(items.map((i) => i.id), "reject"); toast("Rejected. Find them in Albums → Rejected."); } },
      { label: "Clear flag", icon: "close", onclick: () => setFlag(items.map((i) => i.id), null) },
      { label: "Colour label…", icon: "tag", onclick: (ev) => import("./cullmath.js").then(({ LABELS }) => menu(ev, [...LABELS.map((l) => ({ label: l.name + (l.key ? " (" + l.key + ")" : ""), icon: "tag", onclick: async () => { const { setLabel } = await import("./library.js"); await setLabel(items.map((i) => i.id), l.id); toast(l.name + " label."); } })), { label: "No label", icon: "close", onclick: async () => { const { setLabel } = await import("./library.js"); await setLabel(items.map((i) => i.id), null); } }])) },
      items.length > 1 ? { label: "Cull these (loupe, compare)", icon: "flag", onclick: () => import("./cull.js").then((m) => { m.cullWith(items); clearSelection(); }) } : null,
      { label: "Rename…", icon: "rename", onclick: () => bulkRename(items) },
      { label: "Tags… (T)", icon: "tag", onclick: () => import("./toolsui.js").then((m) => m.tagDialog(items)) },
      { label: "Invert selection", icon: "select", onclick: () => import("./toolsui.js").then((m) => m.invertSelection()) },
      { label: "Smart album like these…", icon: "filter", onclick: () => import("./ruleui.js").then((m) => m.ruleAlbumDialog(null, seedRules(items))) },
      { label: "Hide (locked album)", icon: "visibilityOff", onclick: async () => { const ids = items.map((i) => i.id); await setHidden(ids, true); clearSelection(); toast(`Hid ${ids.length}.`, { action: "Undo", onAction: () => setHidden(ids, false), ms: 6000 }); } },
      items.every(messengerAllowed) ? { label: "Send in FreeMessenger", icon: "chat", onclick: () => messengerItems(items) } : null,
      "-",
      { label: "Remove favourite", icon: "heartOutline", onclick: () => setFav(items.map((i) => i.id), false) },
      ctx.albumId ? { label: "Remove from this album", icon: "remove", onclick: async () => { await removeFromAlbum(ctx.albumId, items.map((i) => i.id)); clearSelection(); } } : null,
      { label: "Download originals", icon: "file", onclick: () => downloadItems(items, { original: true }) },
      { label: "Export originals as ZIP (remove location)…", icon: "archive", onclick: () => albumZipDialog(items, "FreePhotos selection") },
      { label: "Batch export to ZIP…", icon: "archive", onclick: () => { const imgs = items.filter((i) => i.kind === "image"); if (!imgs.length) { toast("Batch export works on photos."); return; } createWith("batch", imgs); clearSelection(); } },
      { label: "Shift date & time…", icon: "history", onclick: () => import("./insights.js").then((m) => m.shiftDatesDialog(items)) },
      { label: "List as spreadsheet (CSV)…", icon: "file", onclick: () => import("./toolsui.js").then((m) => m.exportCatalog(items)) },
      { label: "Set or remove location…", icon: "place", onclick: () => import("./insights.js").then((m) => m.locationDialog(items)) },
    ]);
  }
  function rateMenu(e, items) {
    menu(e, [0, 1, 2, 3, 4, 5].map((n) => ({ label: n ? "★".repeat(n) + "☆".repeat(5 - n) : "No rating", icon: n ? "star" : "starOutline", onclick: async () => { await setRating(items.map((i) => i.id), n); toast(n ? `Rated ${n} star${n > 1 ? "s" : ""}.` : "Ratings cleared."); } })));
  }
  bar.addEventListener("click", (e) => e.stopPropagation());
  window.addEventListener("fp:selection", upd);
  import("./store.js").then(({ on }) => { on("selection", upd); on("library", () => { for (const id of [...sel.ids]) { const it = lib.items.get(id); if (!it || (!!it.trashed !== ctx.trash)) sel.ids.delete(id); } upd(); }); });
  addEventListener("hashchange", () => { clearSelection(); mode = ""; upd(); });
  upd();
  return bar;
}
// Starting rules for "Smart album like these": the date span, and the camera if they share one.
function seedRules(items) {
  const ts = items.map((i) => i.taken).filter((t) => t > 0);
  const day = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const rules = ts.length ? [{ f: "after", op: "is", v: day(ts.reduce((a, b) => Math.min(a, b))) }, { f: "before", op: "is", v: day(ts.reduce((a, b) => Math.max(a, b))) }] : [];
  const cams = new Set(items.map((i) => i.camera).filter(Boolean));
  if (cams.size === 1) rules.push({ f: "camera", op: "has", v: [...cams][0] });
  if (items.every((i) => i.kind === "video")) rules.push({ f: "kind", op: "is", v: "video" });
  return { match: "all", rules };
}
// Bulk rename with tokens; shows a live preview of the first names.
export async function bulkRename(items) {
  const list = items.slice().sort((a, b) => a.taken - b.taken);
  const pat = h("input.input", { type: "text", value: store.get("renamePattern", "{date} {n:3}"), "aria-label": "Name pattern" });
  const prev = h("div.small.rename-prev");
  const upd = () => { clear(prev).append(...list.slice(0, 4).map((it, i) => h("div", h("span.muted", it.name), " → ", h("strong", renderName(pat.value, it, i)))), list.length > 4 ? h("div.muted", `…and ${list.length - 4} more`) : ""); };
  pat.addEventListener("input", upd); upd();
  const tokens = h("div.chips.wrap", ["{name}", "{n:3}", "{date}", "{time}", "{year}", "{month}", "{camera}"].map((t) => h("button.chip", { type: "button", onclick: () => { pat.value += (pat.value && !pat.value.endsWith(" ") ? " " : "") + t; upd(); } }, t)));
  const ok = await (await import("../core/core.js")).dialog({ title: `Rename ${list.length} item${list.length === 1 ? "" : "s"}`, body: h("div.stack", pat, tokens, prev, h("p.small.muted", "Names change inside FreePhotos (and on downloads). Files in linked folders keep their names on disk. Numbers follow the date taken.")), actions: [{ label: "Cancel", value: false }, { label: "Rename", primary: true, value: true }] });
  if (!ok || !pat.value.trim()) return;
  store.set("renamePattern", pat.value);
  const n = await renameMany(list, pat.value);
  toast(`Renamed ${n}.`);
}
export async function trashSelected() {
  const ids = [...sel.ids];
  if (!ids.length) return;
  if (ctx.trash) { if (await confirmDialog(`Delete ${ids.length} for good?`, "This can't be undone.", "Delete forever", true)) { await deleteForever(ids); clearSelection(); } return; }
  await trash(ids);
  clearSelection();
  toast(`Moved ${ids.length} to trash`, { action: "Undo", onAction: () => restore(ids), ms: 6000 });
}
void selecting; void thumbURL; void hiddenItems; void importFolderFiles;
