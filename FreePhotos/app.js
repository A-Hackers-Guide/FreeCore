// FreePhotos: your photo gallery and a full editor, on your device only.
// Entry point: shell, routes, commands, shortcuts, OS integrations (file
// handlers, share target, drag & drop, paste), device adaptations and settings.
import "./icons.js";
import { h, shell, makeRouter, boot, shortcut, extraSettings, toast, iconBtn, menu, device, gamepadMap, registerCommand, storageInfo, fmt, confirmDialog } from "../core/core.js";
import { store, prefs, on } from "./store.js";
import { lib, loadLibrary, importFiles, filesFromDrop, linkDroppedFolder, allItems, setFav, byTaken } from "./library.js";
import { photosPage, albumsPage, albumPage, memoriesPage, searchPage, trashPage, libraryPage, buildActionBar, addPhotos, addFolder, addMenu, trashSelected, ctx, makeSamples } from "./views.js";
import { createHub, createPage, CREATE_TOOLS } from "./create.js";
import { openViewer, startSlideshow, modes, setEditorOpener, TRANSITIONS } from "./viewer.js";
import { openEditor } from "./editor.js";
import { emptyState, applyDensity, setDensity, densityIndex, sel, setSelection, clearSelection, selecting, selectedItems, go, pickAlbum } from "./ui.js";
import { shareItems } from "./share.js";
import { onThisDay } from "./dates.js";

const { main } = shell({
  app: "photos",
  nav: [
    { href: "#/", label: "Photos", icon: "photo", tab: true },
    { href: "#/albums", label: "Albums", icon: "album", tab: true },
    { href: "#/search", label: "Search", icon: "search", tab: true },
    { href: "#/create", label: "Create", icon: "collage", tab: true },
    "-",
    { label: "Your library" },
    { href: "#/album/smart%3Afavourites", label: "Favourites", icon: "heart" },
    { href: "#/memories", label: "Memories", icon: "sparkle" },
    { href: "#/album/smart%3Avideos", label: "Videos", icon: "movie" },
    { href: "#/album/smart%3Arecent", label: "Recently added", icon: "history" },
    { href: "#/trash", label: "Trash", icon: "delete" },
    { href: "#/library", label: "Folders & storage", icon: "folder" },
  ],
  topActions: [
    iconBtn("add", "Add photos", (e) => addMenu(e), "top-add"),
    iconBtn("menu", "More", (e) => menu(e, [
      { label: "Favourites", icon: "heart", onclick: () => go("#/album/smart%3Afavourites") },
      { label: "Memories", icon: "sparkle", onclick: () => go("#/memories") },
      { label: "Videos", icon: "movie", onclick: () => go("#/album/smart%3Avideos") },
      { label: "Trash", icon: "delete", onclick: () => go("#/trash") },
      { label: "Folders & storage", icon: "folder", onclick: () => go("#/library") },
    ]), "top-more"),
  ],
});
boot("photos");
applyDensity();
setEditorOpener((it) => openEditor(it));
document.body.append(buildActionBar());

const notFound = () => h("div.page", emptyState("info", "Page not found", "That link doesn't lead anywhere in FreePhotos.", h("a.btn.primary", { href: "#/" }, "Go to Photos")));
const router = makeRouter(main, { notFound });
const loading = () => h("div.loading", h("div.spinner"));
const whenLoaded = (fn) => (p, q) => (lib.loaded ? fn(p, q) : loading());
router
  .add("/", whenLoaded(() => photosPage()))
  .add("/albums", whenLoaded(() => albumsPage()))
  .add("/album/:id", whenLoaded((p) => albumPage(p)))
  .add("/memories", whenLoaded(() => memoriesPage()))
  .add("/search", whenLoaded((p, q) => searchPage(q)))
  .add("/trash", whenLoaded(() => trashPage()))
  .add("/library", whenLoaded(() => libraryPage()))
  .add("/create", () => createHub())
  .add("/create/:id", whenLoaded((p) => createPage(p.id) || notFound()));
router.onChange((path) => { document.documentElement.dataset.route = path.split("/")[1] || "home"; });
router.render();
loadLibrary().then(() => { router.render(); handleShareTarget(); });

/* --------------------------------------------------------------- commands */
const cmd = (id, label, icon, run, extra = {}) => registerCommand({ id: "photos:" + id, label, icon, run, ...extra });
cmd("photos", "Photos", "photo", () => go("#/"), { keywords: ["timeline", "gallery", "library"] });
cmd("albums", "Albums", "album", () => go("#/albums"));
cmd("favourites", "Favourites", "heart", () => go("#/album/smart%3Afavourites"), { keywords: ["favorites", "liked"] });
cmd("memories", "Memories: on this day", "sparkle", () => go("#/memories"));
cmd("videos", "Videos", "movie", () => go("#/album/smart%3Avideos"));
cmd("screenshots", "Screenshots", "phone", () => go("#/album/smart%3Ascreenshots"));
cmd("search", "Search photos", "search", () => go("#/search"), { key: "/" });
cmd("trash", "Trash", "delete", () => go("#/trash"), { keywords: ["deleted", "restore", "bin"] });
cmd("storage", "Folders & storage", "folder", () => go("#/library"), { keywords: ["space", "linked folder", "disk"] });
cmd("add", "Add photos and videos", "upload", () => addPhotos(), { keywords: ["import", "upload", "open"] });
cmd("folder", "Link or add a folder", "folder", () => addFolder(), { keywords: ["import", "directory"] });
cmd("samples", "Add sample images", "photo", () => makeSamples(), { keywords: ["demo", "try"] });
cmd("newalbum", "New album", "add", async () => { const { promptDialog } = await import("../core/core.js"); const { createAlbum } = await import("./library.js"); const n = await promptDialog("New album", { okLabel: "Create" }); if (n) go("#/album/" + (await createAlbum(n)).id); });
cmd("create", "Create: collage, GIF, PDF, meme, mockup", "collage", () => go("#/create"));
for (const t of CREATE_TOOLS) cmd("create-" + t.id, "Create " + t.name.toLowerCase(), t.icon, () => go("#/create/" + t.id), { hint: t.desc });
cmd("slideshow", "Slideshow of all photos", "slideshow", () => { const l = byTaken(allItems()); if (l.length) startSlideshow(l, 0); });
cmd("slideshow-fav", "Slideshow of favourites", "slideshow", () => { const l = byTaken(allItems().filter((i) => i.fav)); l.length ? startSlideshow(l, 0) : toast("No favourites yet."); });
cmd("bigger", "Bigger thumbnails", "zoomIn", () => setDensity(densityIndex() + 1), { key: "+" });
cmd("smaller", "Smaller thumbnails", "zoomOut", () => setDensity(densityIndex() - 1), { key: "-" });
cmd("selectall", "Select all", "select", () => setSelection(sel.order, null), { key: "Ctrl+A" });
cmd("edit", "Edit this photo", "edit", () => { const v = modes.viewer; const it = v ? v.current() : selectedItems()[0]; if (it) openEditor(it); else toast("Open or select a photo first."); }, { key: "E" });
for (const [v, l] of [["day", "days"], ["month", "months"], ["year", "years"], ["all", "one grid"]]) cmd("group-" + v, "Group photos by " + l, "grid", () => { store.set("group", v); go("#/"); router.render(); });

/* -------------------------------------------------------------- shortcuts */
const V = () => (modes.editor || modes.slideshow ? null : modes.viewer);
const free = () => !modes.viewer && !modes.editor && !modes.slideshow;
shortcut("arrowright", "Next photo", () => V().step(1), { when: V });
shortcut("arrowleft", "Previous photo", () => V().step(-1), { when: V });
shortcut("home", "First photo", () => V().first(), { when: V });
shortcut("end", "Last photo", () => V().last(), { when: V });
shortcut("f", "Favourite / unfavourite", () => { if (V()) V().toggleFav(); else if (selecting()) { const items = selectedItems(); setFav(items.map((i) => i.id), !items.every((i) => i.fav)); } }, { when: () => V() || (free() && selecting()) });
shortcut("e", "Edit photo", () => { const it = V() ? V().current() : selectedItems()[0]; if (it) openEditor(it); }, { when: () => V() || (free() && sel.ids.size === 1) });
shortcut("i", "Photo info", () => V().toggleInfo(), { when: V });
shortcut("delete", "Move to trash", () => (V() ? V().del() : trashSelected()), { when: () => V() || (free() && selecting()) });
shortcut("backspace", "", () => (V() ? V().del() : trashSelected()), { when: () => (V() || (free() && selecting())) && device.platform === "mac" });
shortcut("+", "Zoom in", () => (V() ? V().zoomBy(1.4) : setDensity(densityIndex() + 1)), { when: () => V() || free() });
shortcut("=", "", () => (V() ? V().zoomBy(1.4) : setDensity(densityIndex() + 1)), { when: () => V() || free() });
shortcut("-", "Zoom out", () => (V() ? V().zoomBy(1 / 1.4) : setDensity(densityIndex() - 1)), { when: () => V() || free() });
shortcut("0", "Fit to screen", () => V().resetZoom(), { when: V });
shortcut(" ", "Play video / start slideshow", () => V().playPause(), { when: () => V() && !(document.activeElement && document.activeElement.tagName === "VIDEO") });
shortcut("s", "Slideshow", () => { if (V()) { V().playPause(); return; } const p = main.querySelector(".photos-page"); const l = p && p.items ? p.items() : byTaken(allItems()); if (l.length) startSlideshow(l, 0); }, { when: () => V() || free() });
shortcut("r", "Rotate photo", () => V().rotate(), { when: V });
shortcut("escape", "Close / clear selection", () => { if (V()) V().back(); else clearSelection(); }, { when: () => V() || (free() && selecting()) });
shortcut("ctrl+a", "Select all", () => setSelection(sel.order, null), { when: () => free() && sel.order.length > 0 && !document.querySelector(".backdrop") && /^#\/(|albums?\/.*|search.*|trash|memories)$/.test(location.hash || "#/") });
shortcut("a", "Add to album", async () => { const ids = [...sel.ids]; const a = await pickAlbum(); if (a) { const { addToAlbum } = await import("./library.js"); await addToAlbum(a, ids); clearSelection(); toast("Added."); } }, { when: () => free() && selecting() });
shortcut("/", "Search", () => { go("#/search"); setTimeout(() => { const i = document.getElementById("search-input"); i && i.focus(); }, 60); }, { when: free });
shortcut("n", "Add photos", () => addPhotos(), { when: free });
shortcut("ctrl+shift+s", "Share selected", () => shareItems(selectedItems()), { when: () => free() && selecting() });

/* --------------------------------------------------------- gamepad / TV */
gamepadMap[2] = () => { if (V()) V().toggleFav(); };                         // X: favourite
gamepadMap[3] = () => { if (V()) V().playPause(); else if (modes.slideshow) modes.slideshow.toggle(); }; // Y: slideshow / play
gamepadMap[4] = () => { if (V()) V().step(-1); else if (modes.slideshow) modes.slideshow.prev(); };     // LB
gamepadMap[5] = () => { if (V()) V().step(1); else if (modes.slideshow) modes.slideshow.next(); };      // RB
gamepadMap[6] = () => { if (V()) V().zoomBy(1 / 1.5); };                     // LT: zoom out
gamepadMap[7] = () => { if (V()) V().zoomBy(1.5); };                         // RT: zoom in
gamepadMap[9] = () => { if (V()) V().toggleInfo(); };                        // Menu: info
// D-pad / remote arrows inside the viewer (spatial nav steps aside because the viewer captures arrows)
addEventListener("keydown", (e) => {
  if (e.key === "MediaPlayPause" && V()) { e.preventDefault(); V().playPause(); }
  else if ((e.key === "MediaTrackNext" || e.key === "MediaFastForward") && V()) { e.preventDefault(); V().step(1); }
  else if ((e.key === "MediaTrackPrevious" || e.key === "MediaRewind") && V()) { e.preventDefault(); V().step(-1); }
  else if ((e.key === "Enter") && V() && device.form === "tv" && document.activeElement === document.querySelector(".viewer")) { e.preventDefault(); V().toggleInfo(); }
});

// Screensaver: on TVs (or when turned on), a Ken Burns slideshow after a few idle minutes.
(function screensaver() {
  let t = 0;
  const enabled = () => { const p = prefs.screensaver; return p == null ? device.form === "tv" : p; };
  const arm = () => {
    clearTimeout(t);
    if (!enabled()) return;
    t = setTimeout(() => {
      if (modes.slideshow || modes.editor || modes.viewer || document.querySelector(".backdrop") || document.hidden) return arm();
      const all = allItems().filter((i) => i.kind === "image" && !i.missing);
      const fav = all.filter((i) => i.fav);
      const list = (fav.length >= 8 ? fav : all).slice().sort(() => Math.random() - 0.5).slice(0, 200);
      if (list.length) startSlideshow(list, 0, { screensaver: true, transition: "kenburns", onStop: arm });
    }, store.get("screensaverMin", 4) * 60000);
  };
  for (const ev of ["pointermove", "keydown", "wheel", "touchstart"]) addEventListener(ev, arm, { passive: true });
  addEventListener("fc:device", arm);
  arm();
})();

/* -------------------------------------------------------- OS integrations */
// Files opened with FreePhotos (file_handlers): add them and show the first one.
async function openFiles(fileList) {
  const added = await importFiles(fileList);
  if (added.length) openViewer(added, 0);
  else if (fileList.length) {
    // already in the library: find and show them
    const names = new Set(fileList.map((f) => f.name));
    const found = allItems().filter((i) => names.has(i.name));
    if (found.length) openViewer(found, 0);
  }
}
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) return;
    const list = [];
    for (const handle of params.files) { try { list.push(await handle.getFile()); } catch {} }
    if (list.length) { if (!lib.loaded) await loadLibrary(); openFiles(list); }
  });
}
// Share target: the service worker keeps shared files in a local cache (never sent anywhere), we import them.
async function handleShareTarget() {
  const sp = new URLSearchParams(location.search);
  if (!sp.has("share-target") && !sp.get("text") && !sp.get("url")) return;
  history.replaceState(null, "", location.pathname + (location.hash || "#/"));
  try {
    if ("caches" in window) {
      const c = await caches.open("freephotos-share");
      const keys = await c.keys();
      const got = [];
      for (const k of keys) {
        const res = await c.match(k);
        if (!res) continue;
        const blob = await res.blob();
        const name = decodeURIComponent(res.headers.get("x-name") || "shared");
        got.push(new File([blob], name, { type: blob.type, lastModified: +(res.headers.get("x-modified") || Date.now()) }));
        await c.delete(k);
      }
      if (got.length) { openFiles(got); return; }
    }
  } catch {}
  const text = [sp.get("title"), sp.get("text"), sp.get("url")].filter(Boolean).join(" ");
  if (text) toast("Only photos and videos can be shared to FreePhotos.");
}

// Drag & drop anywhere.
const dropZone = h("div.dropzone", h("div", h("strong", "Drop to add to FreePhotos"), h("span", "Photos, videos or whole folders. They stay on this device.")));
document.body.append(dropZone);
let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
addEventListener("dragenter", (e) => { if (!hasFiles(e) || modes.editor) return; dragDepth++; dropZone.classList.add("show"); });
addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dropZone.classList.remove("show"); });
addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener("drop", async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0; dropZone.classList.remove("show");
  if (modes.editor) return;
  const { files: fl, dirs } = await filesFromDrop(e.dataTransfer);
  for (const d of dirs) await linkDroppedFolder(d);
  if (fl.length) importFiles(fl);
});
// Paste images (screenshots) from the clipboard.
addEventListener("paste", (e) => {
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA)$/.test(t.tagName)) || modes.editor) return;
  const list = [...(e.clipboardData ? e.clipboardData.files : [])].filter((f) => /^(image|video)\//.test(f.type));
  if (!list.length) return;
  e.preventDefault();
  const stamp = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const named = list.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `Pasted ${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())} ${pad(stamp.getHours())}.${pad(stamp.getMinutes())}.${pad(stamp.getSeconds())}${i ? "-" + i : ""}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type, lastModified: Date.now() })));
  importFiles(named);
});

// Window title + app badge show today's memories count.
on("library", () => {
  const n = onThisDay(allItems()).reduce((s, m) => s + m.items.length, 0);
  if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
});

/* --------------------------------------------------------------- settings */
extraSettings.photos = () => {
  const toggle = (key, def, label, sub) => {
    const input = h("input", { type: "checkbox", checked: store.get(key, def) ?? def, onchange: () => store.set(key, input.checked) });
    return h("label.setting", h("div.grow", h("div", label), sub ? h("div.muted.small", sub) : null), h("span.switch", input, h("i")));
  };
  const select = (key, def, label, opts, conv = (v) => v) => {
    const s = h("select.input", { onchange: () => store.set(key, conv(s.value)) }, opts.map(([v, l]) => h("option", { value: String(v), selected: String(store.get(key, def)) === String(v) }, l)));
    return h("label.field", h("span", label), s);
  };
  const usage = h("span.muted.small", "");
  storageInfo().then((s) => { if (s && s.quota) usage.textContent = `Storage used: ${fmt.bytes(s.used)} of ${fmt.bytes(s.quota)}${s.persisted ? " (protected)" : ""}.`; });
  return h("div.stack.photos-settings",
    h("h3.settings-h", "FreePhotos"),
    select("metadata", "strip", "Location & camera info when exporting", [["strip", "Remove all (safest)"], ["nogps", "Keep camera info, remove location"], ["keep", "Keep everything"]]),
    select("shareMetadata", "strip", "…and when sharing", [["strip", "Remove all (safest)"], ["nogps", "Keep camera info, remove location"], ["keep", "Keep everything"]]),
    toggle("mapPreviews", true, "Map previews in photo info", "Loads a small OpenStreetMap image for photos with a location. Only the map area is requested; your photo never leaves the device."),
    select("slideDelay", 5, "Slideshow speed", [[3, "3 seconds"], [5, "5 seconds"], [8, "8 seconds"], [12, "12 seconds"]], Number),
    select("slideTransition", "kenburns", "Slideshow transition", TRANSITIONS),
    select("screensaver", device.form === "tv" ? "true" : "false", "Photo screensaver when idle", [["true", "On"], ["false", "Off"]], (v) => v === "true"),
    select("trashDays", 30, "Empty trash after", [[7, "7 days"], [30, "30 days"], [60, "60 days"], [365, "1 year"]], Number),
    toggle("copyOnFolder", false, "Copy linked-folder photos into FreePhotos", "Off: photos are read from the folder (saves space). On: they're copied in and work even if the folder moves."),
    usage,
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => go("#/library") }, "Folders & storage"),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear copied edits?", "Forgets the edits you copied for pasting.", "Clear")) store.remove("clipboard"); } }, "Clear copied edits")),
    h("p.small.muted", "Photos are processed only on this device. FreePhotos never uploads them."));
};
void ctx; void lib;
