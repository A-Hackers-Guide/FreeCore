// FreePhotos: your photo gallery and a full editor, on your device only.
// Entry point: shell, routes, commands, shortcuts, OS integrations (file
// handlers, share target, drag & drop, paste), device adaptations and settings.
import "./icons.js";
import { h, shell, makeRouter, boot, shortcut, extraSettings, toast, iconBtn, menu, device, gamepadMap, registerCommand, storageInfo, fmt, confirmDialog, notify, onboarding, resetOnboarding, debounce, shuffleArray, plural } from "../core/core.js";
import { store, prefs, on } from "./store.js";
import { lib, loadLibrary, importFiles, filesFromDrop, linkDroppedFolder, allItems, setFav, byTaken, setRating, setFlag, analyzeLibrary } from "./library.js";
import { yearPicks } from "./create.js";
import { photosPage, albumsPage, albumPage, memoriesPage, searchPage, trashPage, libraryPage, buildActionBar, addPhotos, addFolder, addMenu, trashSelected, ctx, makeSamples, openCameraImport, bulkRename } from "./views.js";
import { smartPage, hiddenPage, mapPage, lockNow } from "./smart.js";
import { createHub, createPage, CREATE_TOOLS } from "./create.js";
import { openViewer, startSlideshow, modes, setEditorOpener, TRANSITIONS } from "./viewer.js";
import { mapActionFor } from "./safety.js";
import { openEditor } from "./editor.js";
import { emptyState, applyDensity, setDensity, densityIndex, sel, setSelection, clearSelection, selecting, selectedItems, go, pickAlbum } from "./ui.js";
import { shareItems } from "./share.js";
import { onThisDay } from "./dates.js";
import "./vault.js"; // registers the encrypted-Hidden hooks before anything reads files
import { loadLuts } from "./luts.js";
import { calendarPage, insightsPage, shiftDatesDialog, locationDialog } from "./insights.js";
import { facesPage, facesAvailable } from "./faces.js";
import { cullPage } from "./cull.js";
import { openPhotoFrame } from "./frame.js";
import { LABELS, nextLabel } from "./cullmath.js";
import { setLabel, analysisState } from "./library.js";
import { eventsPage, jumpToDate } from "./eventsview.js";
import { initTabSync } from "./tabsync.js";
import { applyRemoteEdit, purgeOldTrash } from "./library.js";
import { similarPage, cleanupPage, playLatestReel, albumZipDialog, importFolderDialog } from "./libraryui.js";
import { QUICK } from "./librarytools.js";

// Edits saved in another FreePhotos tab on this device refresh this one (tabsync.js).
initTabSync({ onSaved: applyRemoteEdit });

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
    { href: "#/calendar", label: "Calendar", icon: "calendar" },
    { href: "#/events", label: "Events", icon: "today" },
    { href: "#/map", label: "Places map", icon: "map" },
    { href: "#/smart", label: "Smart tools", icon: "dupe" },
    { href: "#/cull", label: "Cull & compare", icon: "flag" },
    ...(facesAvailable() ? [{ href: "#/faces", label: "People photos", icon: "face" }] : []),
    { href: "#/album/smart%3Avideos", label: "Videos", icon: "movie" },
    { href: "#/insights", label: "Insights", icon: "insights" },
    { href: "#/album/smart%3Arecent", label: "Recently added", icon: "history" },
    { href: "#/hidden", label: "Hidden", icon: "lock" },
    { href: "#/trash", label: "Trash", icon: "delete" },
    { href: "#/cleanup", label: "Free up space", icon: "storage" },
    { href: "#/library", label: "Folders & storage", icon: "folder" },
  ],
  topActions: [
    iconBtn("add", "Add photos", (e) => addMenu(e), "top-add"),
    iconBtn("menu", "More", (e) => menu(e, [
      { label: "Favourites", icon: "heart", onclick: () => go("#/album/smart%3Afavourites") },
      { label: "Memories", icon: "sparkle", onclick: () => go("#/memories") },
      { label: "Camera", icon: "camera", onclick: () => openCameraImport() },
      { label: "Calendar", icon: "calendar", onclick: () => go("#/calendar") },
      { label: "Events & trips", icon: "today", onclick: () => go("#/events") },
      { label: "Jump to date", icon: "history", onclick: () => jumpToDate() },
      { label: "Places map", icon: "map", onclick: () => go("#/map") },
      { label: "Insights", icon: "insights", onclick: () => go("#/insights") },
      { label: "Smart tools", icon: "dupe", onclick: () => go("#/smart") },
      { label: "Cull & compare", icon: "flag", onclick: () => go("#/cull") },
      { label: "Photo frame (TV / tablet)", icon: "frameTv", onclick: () => openPhotoFrame() },
      { label: "Hidden", icon: "lock", onclick: () => go("#/hidden") },
      { label: "Videos", icon: "movie", onclick: () => go("#/album/smart%3Avideos") },
      { label: "Trash", icon: "delete", onclick: () => go("#/trash") },
      { label: "Free up space", icon: "storage", onclick: () => go("#/cleanup") },
      { label: "Folders & storage", icon: "folder", onclick: () => go("#/library") },
      { label: "Shortcuts & gestures", icon: "keyboard", onclick: () => import("./toolsui.js").then((m) => m.shortcutsSheet()) },
    ]), "top-more"),
  ],
});
boot("photos");
loadLuts();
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
  .add("/smart", whenLoaded((p, q) => smartPage(q)))
  .add("/hidden", whenLoaded(() => hiddenPage()))
  .add("/map", whenLoaded(() => mapPage()))
  .add("/calendar", whenLoaded((p, q) => calendarPage(q)))
  .add("/events", whenLoaded(() => eventsPage()))
  .add("/insights", whenLoaded(() => insightsPage()))
  .add("/faces", whenLoaded((p, q) => facesPage(q)))
  .add("/cull", whenLoaded((p, q) => cullPage(q)))
  .add("/similar", whenLoaded((p, q) => similarPage(q)))
  .add("/cleanup", whenLoaded((p, q) => cleanupPage(q)))
  .add("/create", () => createHub())
  .add("/create/:id", whenLoaded((p) => createPage(p.id) || notFound()));
router.onChange((path) => { document.documentElement.dataset.route = path.split("/")[1] || "home"; });
router.render();
loadLibrary().then(() => { router.render(); handleShareTarget(); setTimeout(firstTour, 1200); });

// modes.editor is set by the photo, video and camera editors: turn it into an event
// (and <html data-editing>) so other parts can step aside while an editor is open.
{
  let cur = modes.editor;
  Object.defineProperty(modes, "editor", { configurable: true, enumerable: true, get: () => cur, set: (v) => {
    const was = !!cur; cur = v;
    if (was !== !!v) { document.documentElement.toggleAttribute("data-editing", !!v); dispatchEvent(new CustomEvent("photos:editor", { detail: !!v })); }
  } });
}

// A short first-run tour (shown once; Esc skips it). Never over an editor: not
// started while the photo / video editor, the viewer, a slideshow, a dialog or a
// full-screen create tool (#/create/...) is open; if one opens mid-tour the tour
// is put away unseen and offered again once the user is back in the library.
const TOUR_ID = "photos";
let touring = false, tourWanted = false, tourRetry = 0, tourTries = 0;
const editorRoute = () => /^#\/create\/./.test(location.hash || "");
const tourBlocked = () => !!(document.querySelector(".backdrop, .editor") || modes.viewer || modes.slideshow || modes.editor || editorRoute());
const tourSeen = () => { try { return !!localStorage.getItem("freecore.tour." + TOUR_ID); } catch { return true; } };
function firstTour() {
  clearTimeout(tourRetry);
  if (touring || device.form === "tv" || tourSeen()) { tourWanted = false; return; }
  if (tourBlocked()) {
    tourWanted = true;
    if (++tourTries < 60) tourRetry = setTimeout(firstTour, 4000); // back in the library later
    return;
  }
  tourWanted = false; touring = true;
  onboarding(TOUR_ID, [
    { target: ".top-add", title: "Add your photos", text: "Pick photos, link a folder, or just drag them onto this window. They stay on this device." },
    { target: 'a[href="#/search"]', title: "Search everything", text: "Dates, places, cameras, colours, tags and ratings, like \"beach 2023\" or \"4 stars\"." },
    { target: 'a[href="#/albums"]', title: "Albums that fill themselves", text: "Make normal albums, or smart albums from rules such as \"rated 4+ this year\"." },
    { title: "Every action at your fingertips", text: "Press Ctrl+K (Cmd+K on a Mac) for the command palette, or ? for the shortcuts of the screen you're on." },
  ]).catch(() => {}).finally(() => { touring = false; });
}
// Put a running tour away without counting it as seen (its own Skip button, so no
// key event reaches the editor), and offer it again later.
function deferTour() {
  const layer = document.querySelector(".fc-tour-layer");
  if (!touring || !layer) return;
  const skip = [...layer.querySelectorAll("button")].find((b) => b.textContent.trim() === "Skip");
  if (skip) skip.click(); else layer.remove();
  resetOnboarding(TOUR_ID);
  touring = false; tourWanted = true; tourTries = 0;
  clearTimeout(tourRetry); tourRetry = setTimeout(firstTour, 4000);
}
addEventListener("photos:editor", (e) => { if (e.detail) deferTour(); else if (tourWanted) { clearTimeout(tourRetry); tourRetry = setTimeout(firstTour, 1500); } });
addEventListener("hashchange", () => { if (editorRoute()) deferTour(); });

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
cmd("camera", "Open camera", "camera", () => openCameraImport(), { keywords: ["take photo", "capture", "selfie", "video", "burst", "qr", "barcode"] });
cmd("camera-video", "Record a video", "record", () => openCameraImport("video"), { keywords: ["camera", "film"] });
cmd("camera-qr", "Scan a QR code", "qr", () => openCameraImport("photo"), { keywords: ["barcode", "camera"] });
cmd("scan", "Scan a document", "docScan", () => go("#/create/scan"), { keywords: ["scanner", "receipt", "paper", "pdf"] });
cmd("map", "Places map", "map", () => go("#/map"), { keywords: ["location", "gps", "where", "world"] });
cmd("smart", "Smart tools", "dupe", () => go("#/smart"), { keywords: ["clean up", "organise", "organize"] });
cmd("duplicates", "Find duplicate photos", "dupe", () => go("#/smart?t=dupes"), { keywords: ["similar", "same", "copies", "clean up"] });
cmd("blurry", "Find blurry photos", "blurOn", () => go("#/smart?t=blurry"), { keywords: ["out of focus", "shaky", "clean up"] });
cmd("documents", "Documents and receipts", "docScan", () => go("#/smart?t=docs"), { keywords: ["receipt", "paper", "notes"] });
cmd("colour", "Search by colour", "palette", () => go("#/smart?t=colour"), { keywords: ["color", "colour", "red", "blue", "green", "yellow"] });
cmd("searchfor", (q) => `Search photos for "${q}"`, "search", (v) => go("#/search?q=" + encodeURIComponent(String(v || "").trim())), { input: true, hint: "Dates, places, cameras, colours, ratings, tags" });
cmd("analyse", "Check photos now (duplicates, blur, colours)", "sparkle", () => analyzeLibrary().then((n) => toast(n ? `Checked ${n} photos.` : "Every photo is already checked.")), { keywords: ["analyze", "scan library"] });
cmd("calendar", "Calendar", "calendar", () => go("#/calendar"), { keywords: ["month", "day", "date", "heat map", "when"] });
cmd("events", "Events & trips", "today", () => go("#/events"), { keywords: ["trip", "holiday", "vacation", "party", "day out", "occasion"] });
cmd("jump", "Jump to date", "history", () => jumpToDate(), { key: "J", keywords: ["go to", "year", "month", "scroll", "timeline"] });
cmd("smart-album", "New smart album (rules)", "filter", () => import("./ruleui.js").then((m) => m.ruleAlbumDialog()), { keywords: ["rules", "auto album", "dynamic", "saved search", "filter"] });
cmd("bursts", "Find bursts & photo series", "dupe", () => go("#/smart?t=bursts"), { keywords: ["burst", "series", "similar", "best shot", "clean up"] });
cmd("tags", "Tags for selected", "tag", () => { const l = selectedItems(); l.length ? import("./toolsui.js").then((m) => m.tagDialog(l)) : modes.viewer ? import("./toolsui.js").then((m) => m.tagDialog([modes.viewer.current()])) : toast("Select photos first."); }, { key: "T", keywords: ["keyword", "label", "bulk tag"] });
cmd("invert", "Invert selection", "select", () => import("./toolsui.js").then((m) => m.invertSelection()), { keywords: ["select others", "reverse selection"] });
cmd("catalog", "List photos as a spreadsheet (CSV)", "file", () => import("./toolsui.js").then((m) => m.exportCatalog(selectedItems())), { keywords: ["csv", "export metadata", "catalog", "inventory", "spreadsheet", "list"] });
cmd("shortcuts-sheet", "Shortcuts & gestures", "keyboard", () => import("./toolsui.js").then((m) => m.shortcutsSheet()), { keywords: ["keyboard", "gamepad", "controller", "remote", "touch", "help", "keys"] });
cmd("panoramas", "Panoramas", "aspect", () => go("#/album/smart%3Apanoramas"), { keywords: ["wide", "panorama"] });
cmd("unfiled", "Photos not in any album", "album", () => go("#/album/smart%3Aunfiled"), { keywords: ["unsorted", "organise", "organize", "no album"] });
cmd("insights", "Insights: cameras, lenses, when you shoot", "insights", () => go("#/insights"), { keywords: ["stats", "statistics", "focal length", "iso", "aperture", "camera"] });
cmd("faces", "People photos (faces)", "face", () => go("#/faces"), { keywords: ["portrait", "group", "faces"], when: facesAvailable });
cmd("print", "Print layouts: passport / ID photos, prints, contact sheet", "print", () => go("#/create/print"), { keywords: ["passport", "visa", "id photo", "contact sheet", "4x6", "wallet", "kiosk"] });
cmd("batch-export", "Batch export: convert, resize, watermark (ZIP)", "archive", () => { const l = selectedItems().filter((i) => i.kind === "image"); if (l.length) import("./create.js").then((m) => m.createWith("batch", l)); else go("#/create/batch"); }, { keywords: ["convert", "webp", "avif", "jpeg", "png", "resize", "zip", "watermark", "strip exif", "gps"] });
cmd("shift-dates", "Shift date & time of selected", "history", () => { const l = selectedItems(); l.length ? shiftDatesDialog(l) : modes.viewer ? shiftDatesDialog([modes.viewer.current()]) : toast("Select photos first."); }, { keywords: ["time zone", "camera clock", "wrong date"] });
cmd("set-location", "Set location of selected", "place", () => { const l = selectedItems(); l.length ? locationDialog(l) : modes.viewer ? locationDialog([modes.viewer.current()]) : toast("Select photos first."); }, { keywords: ["geotag", "gps", "place", "remove location"] });
cmd("show-on-maps", "Show this photo's place on FreeMaps", "map", () => import("./viewer.js").then((m) => m.showOnMaps(modes.viewer && modes.viewer.current())),
  { keywords: ["map", "location", "where", "gps"], when: () => !!(modes.viewer && mapActionFor(modes.viewer.current())) });
cmd("vault", "Encrypt hidden photos", "key", () => go("#/hidden"), { keywords: ["passphrase", "encryption", "vault", "secure", "private"] });
cmd("hidden", "Hidden photos", "lock", () => go("#/hidden"), { keywords: ["private", "locked", "secret"] });
cmd("lock", "Lock hidden photos", "lock", () => { lockNow(); if (location.hash.startsWith("#/hidden")) router.render(); toast("Hidden is locked."); });
cmd("picks", "Picks", "flag", () => go("#/album/smart%3Apicks"), { keywords: ["flagged"] });
cmd("toprated", "Top rated", "star", () => go("#/album/smart%3Atoprated"), { keywords: ["stars", "rating", "best"] });
cmd("rejected", "Rejected", "reject", () => go("#/album/smart%3Arejected"));
cmd("design", "Design: poster, card or post", "layers", () => go("#/create/design"), { keywords: ["canva", "template", "text", "stickers", "layers"] });
cmd("movie", "Make a movie from photos", "movie", () => go("#/create/movie"), { keywords: ["video", "ken burns", "music"] });
cmd("year", "Year in review", "star", () => go("#/create/year"), { keywords: ["recap", "best of", "collage"] });
cmd("memories-play", "Play today's memories", "play", () => { const m = onThisDay(allItems(), { spread: 1 }).flatMap((x) => x.items); m.length ? startSlideshow(m, 0, { transition: "kenburns", music: store.get("memMusic", true) ? "generated" : undefined }) : toast("No memories today."); });
cmd("rename", "Rename selected", "rename", () => { const l = selectedItems(); l.length ? bulkRename(l) : toast("Select photos first."); }, { keywords: ["bulk rename"] });
cmd("sort", "Sort photos…", "sort", async () => { const { SORTS } = await import("./organize.js"); menu({ currentTarget: document.querySelector(".top-more") || document.body }, SORTS.map(([k, l]) => ({ label: l, icon: "sort", onclick: () => { store.set("sort", k); go("#/"); router.render(); } }))); });
// Round 6: editor commands (only offered while the editor is open) and grid "paste some edits".
const ED = () => modes.editor;
cmd("ed-zoom", "Editor: zoom to 100 % / 200 % / fit", "zoomIn", () => ED() && ED().cycleZoom(), { key: "Z", when: ED, keywords: ["loupe", "actual pixels", "1:1", "detail", "magnify"] });
cmd("ed-histogram", "Editor: show or hide the histogram", "equalizer", () => ED() && ED().toggleHisto(), { key: "I", when: ED, keywords: ["levels", "exposure", "graph"] });
cmd("ed-clipping", "Editor: clipping warnings (pure white / black)", "contrast", () => ED() && ED().toggleClip(), { key: "J", when: ED, keywords: ["blown highlights", "crushed shadows", "overexposed"] });
cmd("ed-compare", "Editor: before / after (split, side by side)", "aspect", () => ED() && ED().toggleSplit(), { key: "Y", when: ED, keywords: ["compare", "original", "side by side"] });
cmd("ed-paste-some", "Editor: paste some edits…", "paste", () => ED() && ED().pasteSome(), { when: ED, keywords: ["selective paste", "copy settings", "sync"] });
cmd("ed-lens", "Editor: lens corrections (chromatic aberration, defringe, vignetting)", "aspect", () => ED() && ED().lens(), { when: ED, keywords: ["fringe", "purple", "colour edges", "corners", "lens"] });
cmd("ed-heal-brush", "Editor: healing brush (remove wires, scratches)", "healing", () => ED() && ED().healBrush(), { when: ED, keywords: ["remove", "wire", "scratch", "retouch", "erase"] });
cmd("ed-colour-range", "Editor: change one colour (colour range mask)", "palette", () => ED() && ED().colourRange(), { when: ED, keywords: ["selective colour", "color", "hue", "replace colour"] });
cmd("paste-some", "Paste some edits on selected…", "paste", () => { const l = selectedItems().filter((i) => i.kind === "image"); l.length ? import("./batch.js").then((m) => m.pasteSomeTo(l)) : toast("Select photos first."); }, { keywords: ["selective paste", "sync settings", "copy edits"] });
cmd("gpu", "Toggle GPU editor preview", "speed", () => { const v = !store.get("gpu", true); store.set("gpu", v); toast(v ? "GPU preview on." : "GPU preview off (CPU only)."); }, { keywords: ["webgl", "performance"] });
cmd("slideshow", "Slideshow of all photos", "slideshow", () => { const l = byTaken(allItems()); if (l.length) startSlideshow(l, 0); });
cmd("slideshow-fav", "Slideshow of favourites", "slideshow", () => { const l = byTaken(allItems().filter((i) => i.fav)); l.length ? startSlideshow(l, 0) : toast("No favourites yet."); });
cmd("bigger", "Bigger thumbnails", "zoomIn", () => setDensity(densityIndex() + 1), { key: "+" });
cmd("smaller", "Smaller thumbnails", "zoomOut", () => setDensity(densityIndex() - 1), { key: "-" });
cmd("selectall", "Select all", "select", () => setSelection(sel.order, null), { key: "Ctrl+A" });
const editAny = (it) => { if (it.kind === "video") import("./video.js").then((m) => m.openVideoEditor(it)); else openEditor(it); };
cmd("frame", "Photo frame: slideshow with clock and weather", "frameTv", () => openPhotoFrame(), { keywords: ["tv", "digital frame", "screensaver", "clock", "weather", "ambient", "kiosk"] });
cmd("merge", "Merge photos: HDR, focus stacking, long exposure", "hdr", () => { const l = selectedItems().filter((i) => i.kind === "image"); if (l.length >= 2) import("./create.js").then((m) => m.createWith("merge", l.slice(0, 9))); else go("#/create/merge"); }, { keywords: ["hdr", "bracket", "exposure fusion", "focus stack", "long exposure", "light trails", "remove people", "median"] });
cmd("social", "Social sizes & share card (smart crop)", "aspect", () => { const l = selectedItems().filter((i) => i.kind === "image"); if (l.length) import("./create.js").then((m) => m.createWith("social", l.slice(0, 12))); else go("#/create/social"); }, { keywords: ["instagram", "story", "square", "banner", "header", "thumbnail", "resize", "crop", "caption", "share card", "wallpaper"] });
cmd("effects", "Edit: effects (grading, B&W mix, denoise, film)", "sparkle", () => { const v = modes.viewer; const it = v ? v.current() : selectedItems()[0]; if (it && it.kind === "image") openEditor(it, { tool: "fx" }); else toast("Open or select a photo first."); }, { keywords: ["colour grading", "color wheels", "black and white", "duotone", "halation", "light leak", "noise reduction", "denoise", "white balance", "eyedropper", "vignette"] });
cmd("liquify", "Edit: liquify (push, bloat, pucker)", "hand", () => { const v = modes.viewer; const it = v ? v.current() : selectedItems()[0]; if (it && it.kind === "image") openEditor(it, { tool: "liquify" }); else toast("Open or select a photo first."); }, { keywords: ["warp", "reshape", "bloat", "pucker", "twirl"] });
cmd("retouch", "Edit: retouch (smooth skin, whiten teeth, brighten eyes)", "face", () => { const v = modes.viewer; const it = v ? v.current() : selectedItems()[0]; if (it && it.kind === "image") openEditor(it, { tool: "masks" }); else toast("Open or select a photo first."); }, { keywords: ["skin", "teeth", "eyes", "portrait", "beauty", "frequency separation"] });
cmd("raw", "Add RAW photos (DNG, CR2, NEF, ARW…)", "upload", () => addPhotos(), { keywords: ["raw", "dng", "cr2", "cr3", "nef", "arw", "orf", "rw2", "raf", "tiff"] });
for (const l of LABELS) cmd("label-" + l.id, "Colour label: " + l.name.toLowerCase(), "tag", () => { const v = V(); const ids = v ? [v.current().id] : [...sel.ids]; if (!ids.length) return toast("Open or select photos first."); setLabel(ids, l.id); toast(l.name + " label."); }, { keywords: ["label", "colour", "color", "tag"] });
cmd("edit", "Edit this photo or video", "edit", () => { const v = modes.viewer; const it = v ? v.current() : selectedItems()[0]; if (it) (v ? v.edit() : editAny(it)); else toast("Open or select a photo first."); }, { key: "E" });
for (const [v, l] of [["day", "days"], ["month", "months"], ["year", "years"], ["all", "one grid"]]) cmd("group-" + v, "Group photos by " + l, "grid", () => { store.set("group", v); go("#/"); router.render(); });

// Round 7: similar photos, memories by month / year, quick filters, clean-up, ZIP, folder import.
const currentPhoto = () => { const v = modes.viewer; return v ? v.current() : selectedItems()[0]; };
cmd("similar", "Similar photos (to the open or selected photo)", "dupe", () => { const it = currentPhoto(); if (!it || it.kind !== "image") return toast("Open or select a photo first."); if (modes.viewer) modes.viewer.back(); go("#/similar?id=" + encodeURIComponent(it.id)); }, { keywords: ["more like this", "look alike", "same scene", "perceptual"] });
cmd("cleanup", "Free up space assistant", "storage", () => go("#/cleanup"), { keywords: ["clean up", "storage", "space", "disk full", "large videos", "screenshots", "blurry"] });
for (const [t, l] of [["videos", "Free up space: large videos"], ["screenshots", "Free up space: screenshots"], ["blurry", "Free up space: blurry photos"]]) cmd("cleanup-" + t, l, "storage", () => go("#/cleanup?t=" + t), { searchOnly: true, keywords: ["clean up", "delete", t] });
cmd("memories-month", "Play memories: latest month", "slideshow", () => playLatestReel("month"), { keywords: ["look back", "month", "highlights", "auto slideshow"] });
cmd("memories-year", "Play memories: latest year", "slideshow", () => playLatestReel("year"), { keywords: ["look back", "year", "highlights", "recap", "auto slideshow"] });
for (const [k, l] of QUICK) cmd("quick-" + k, k === "all" ? "Photos: show all (clear quick filter)" : "Photos: show only " + l.toLowerCase(), k === "fav" ? "heart" : k === "pick" ? "flag" : "star", () => { store.set("quick", k); if ((location.hash || "#/") === "#/") router.render(); else go("#/"); }, { searchOnly: k !== "fav", keywords: ["filter", "rating", "stars", "favourites", "favorites", "quick filter"] });
cmd("zip", "Export album or selection as ZIP (originals)", "archive", () => { const l = selectedItems(); if (l.length) return albumZipDialog(l, "FreePhotos selection"); const m = /^#\/album\/([^?]+)/.exec(location.hash); if (m) { import("./library.js").then(({ albumById }) => { let id = ""; try { id = decodeURIComponent(m[1]); } catch { /* malformed link */ } const a = albumById(id); if (a && a.items.length) albumZipDialog(a.items, a.name); else toast("This album is empty."); }); return; } toast("Open an album or select photos first."); }, { keywords: ["zip", "download album", "archive", "strip exif", "remove gps", "location"] });
cmd("import-folder", "Import a folder (skip duplicates)", "folder", () => importFolderDialog(), { keywords: ["import", "copy folder", "duplicates", "directory"] });
cmd("storage-breakdown", "Storage by year or album", "storage", () => go("#/library"), { keywords: ["space", "usage", "breakdown", "how much"] });
// Trash empties itself after the chosen number of days, also in long sessions (photo frame, TV).
setInterval(() => { if (lib.loaded) purgeOldTrash().catch(() => {}); }, 3600000);

/* -------------------------------------------------------------- shortcuts */
const V = () => (modes.editor || modes.slideshow ? null : modes.viewer);
const free = () => !modes.viewer && !modes.editor && !modes.slideshow;
shortcut("arrowright", "Next photo", () => V().step(1), { when: V });
shortcut("arrowleft", "Previous photo", () => V().step(-1), { when: V });
shortcut("home", "First photo", () => V().first(), { when: V });
shortcut("end", "Last photo", () => V().last(), { when: V });
shortcut("f", "Favourite / unfavourite", () => { if (V()) V().toggleFav(); else if (selecting()) { const items = selectedItems(); setFav(items.map((i) => i.id), !items.every((i) => i.fav)); } }, { when: () => V() || (free() && selecting()) });
shortcut("e", "Edit photo or video", () => { if (V()) return V().edit(); const it = selectedItems()[0]; if (it) editAny(it); }, { when: () => V() || (free() && sel.ids.size === 1) });
for (const n of [0, 1, 2, 3, 4, 5]) shortcut(String(n), n ? `Rate ${n} star${n > 1 ? "s" : ""}` : "Clear rating / fit to screen", () => {
  if (V()) { if (n === 0) V().resetZoom(); else V().rate(n); return; }
  const ids = [...sel.ids]; setRating(ids, n); toast(n ? `Rated ${n} star${n > 1 ? "s" : ""}.` : "Ratings cleared.", { ms: 1000 });
}, { when: () => V() || (free() && selecting()) });
shortcut("p", "Flag as pick", () => (V() ? V().flag("pick") : setFlag([...sel.ids], "pick")), { when: () => V() || (free() && selecting()) });
shortcut("x", "Reject", () => (V() ? V().flag("reject") : setFlag([...sel.ids], "reject")), { when: () => V() || (free() && selecting()) });
for (const l of LABELS) if (l.key) shortcut(l.key, l.name + " label", () => { if (V()) { const it = V().current(); setLabel([it.id], nextLabel(it.label, l.id)); toast(it.label ? l.name + " label" : "Label cleared", { ms: 1000 }); } else { setLabel([...sel.ids], l.id); toast(l.name + " label.", { ms: 1000 }); } }, { when: () => V() || (free() && selecting()) });
shortcut("u", "Clear flag", () => (V() ? V().flag(null) : setFlag([...sel.ids], null)), { when: () => V() || (free() && selecting()) });
shortcut("c", "Camera", () => openCameraImport(), { when: free });
shortcut("m", "Places map", () => go("#/map"), { when: () => free() && !selecting() });
shortcut("i", "Photo info", () => V().toggleInfo(), { when: V });
shortcut("delete", "Move to trash", () => (V() ? V().del() : trashSelected()), { when: () => V() || (free() && selecting()) });
shortcut("backspace", "", () => (V() ? V().del() : trashSelected()), { when: () => (V() || (free() && selecting())) && device.platform === "mac" });
shortcut("+", "Zoom in", () => (V() ? V().zoomBy(1.4) : setDensity(densityIndex() + 1)), { when: () => V() || free() });
shortcut("=", "", () => (V() ? V().zoomBy(1.4) : setDensity(densityIndex() + 1)), { when: () => V() || free() });
shortcut("-", "Zoom out", () => (V() ? V().zoomBy(1 / 1.4) : setDensity(densityIndex() - 1)), { when: () => V() || free() });
shortcut(" ", "Play video / start slideshow", () => V().playPause(), { when: () => V() && !(document.activeElement && document.activeElement.tagName === "VIDEO") });
shortcut("s", "Slideshow", () => { if (V()) { V().playPause(); return; } const p = main.querySelector(".photos-page"); const l = p && p.items ? p.items() : byTaken(allItems()); if (l.length) startSlideshow(l, 0); }, { when: () => V() || free() });
shortcut("r", "Rotate photo", () => V().rotate(), { when: V });
shortcut("escape", "Close / clear selection", () => { if (V()) V().back(); else clearSelection(); }, { when: () => V() || (free() && selecting()) });
shortcut("ctrl+a", "Select all", () => setSelection(sel.order, null), { when: () => free() && sel.order.length > 0 && !document.querySelector(".backdrop") && /^#\/(|albums?\/.*|search.*|trash|memories|cleanup.*|similar.*)$/.test(location.hash || "#/") });
shortcut("a", "Add to album", async () => { const ids = [...sel.ids]; const a = await pickAlbum(); if (a) { const { addToAlbum } = await import("./library.js"); await addToAlbum(a, ids); clearSelection(); toast("Added."); } }, { when: () => free() && selecting() });
shortcut("/", "Search", () => { go("#/search"); setTimeout(() => { const i = document.getElementById("search-input"); i && i.focus(); }, 60); }, { when: free });
shortcut("n", "Add photos", () => addPhotos(), { when: free });
shortcut("ctrl+shift+s", "Share selected", () => shareItems(selectedItems()), { when: () => free() && selecting() });
shortcut("j", "Jump to date", () => jumpToDate(), { when: () => free() && !selecting() });
shortcut("t", "Tags for selected", () => import("./toolsui.js").then((m) => m.tagDialog(V() ? [V().current()] : selectedItems())), { when: () => V() || (free() && selecting()) });

/* --------------------------------------------------------- gamepad / TV */
gamepadMap[2] = () => { if (V()) V().toggleFav(); };                         // X: favourite
gamepadMap[3] = () => { if (V()) V().playPause(); else if (modes.slideshow) modes.slideshow.toggle(); }; // Y: slideshow / play
gamepadMap[4] = () => { if (V()) V().step(-1); else if (modes.slideshow) modes.slideshow.prev(); };     // LB
gamepadMap[5] = () => { if (V()) V().step(1); else if (modes.slideshow) modes.slideshow.next(); };      // RB
gamepadMap[6] = () => { if (V()) V().zoomBy(1 / 1.5); };                     // LT: zoom out
gamepadMap[7] = () => { if (V()) V().zoomBy(1.5); };                         // RT: zoom in
gamepadMap[9] = () => { if (V()) V().toggleInfo(); };                        // Menu: info
gamepadMap[8] = () => { if (V()) V().flag("pick"); };                         // View/Select: pick
gamepadMap[10] = () => { if (!V() && !modes.slideshow) go("#/calendar"); };   // L3: calendar
gamepadMap[11] = () => { if (V() || modes.slideshow) return; const m = onThisDay(allItems(), { spread: 1 }).flatMap((x) => x.items); const l = m.length ? m : byTaken(allItems().filter((i) => i.fav)); if (l.length) startSlideshow(l, 0, { transition: "kenburns" }); }; // R3: memories / favourites slideshow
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
      const list = shuffleArray(fav.length >= 8 ? fav : all).slice(0, 200);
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
        let name = "shared";
        try { name = decodeURIComponent(res.headers.get("x-name") || "shared"); } catch { /* malformed name from the share target: keep "shared" */ }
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
// (debounced: a rating or favourite change shouldn't re-scan a big library each time)
on("library", debounce(() => {
  const n = onThisDay(allItems()).reduce((s, m) => s + m.items.length, 0);
  if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}, 1500));
// A big library takes a while to check: tell the user when it's done if they switched away.
let analysisWasBig = false;
on("analysis", (st) => {
  if (st.running) { if (st.total >= 300) analysisWasBig = true; return; }
  if (analysisWasBig && document.hidden) notify("Your photos are checked", { body: `Looked at ${plural(analysisState.total, "photo")} on this device. Duplicates, blurry photos and colours are ready in Smart tools.`, tag: "photos-analysis", url: "#/smart" }).catch(() => {});
  analysisWasBig = false;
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
    toggle("autoAnalyze", true, "Smart sorting", "Finds duplicates, blurry photos, documents and colours by looking at thumbnails on this device. No face recognition."),
    toggle("gpu", true, "GPU editor preview", "Uses WebGL for faster previews while editing. Exports are always rendered the same way."),
    toggle("memMusic", true, "Music for memories", "Memories slideshows play a soundtrack made on this device."),
    usage,
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => go("#/library") }, "Folders & storage"),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear copied edits?", "Forgets the edits you copied for pasting.", "Clear")) store.remove("clipboard"); } }, "Clear copied edits")),
    h("p.small.muted", "Photos are processed only on this device. FreePhotos never uploads them."));
};
void ctx; void lib; void yearPicks;
