// Round 7 library screens and pieces: similar photos, memories by month / year,
// favourite & rating quick-filter chips, storage breakdown, the "free up space"
// assistant, album ZIP export (with optional location / camera-info removal),
// folder import with duplicate skipping, and trash countdowns.
// Everything is computed and written on this device; nothing is uploaded.
import { h, icon, iconBtn, clear, toast, fmt, confirmDialog, dialog, plural, pickFiles, downloadBlob, debounce } from "../core/core.js";
import { store, onWhile } from "./store.js";
import { lib, allItems, trash, restore, importFolderFiles, analyzeLibrary, analysisState, trashedItems, needsAnalysis } from "./library.js";
import { photoGrid, emptyState, chipRow, go, setSelection, thumbImg, sel } from "./ui.js";
import { openViewer, startSlideshow } from "./viewer.js";
import { similarTo, memoryReels, quickFilter, quickCounts, QUICK, storageBreakdown, cleanupBuckets, sharpLabel, trashDaysLeft } from "./librarytools.js";
import { zipParts, uniqueNames, ZIP_MAX_ENTRIES } from "./zip.js";

const ic = (name) => h("span", { html: icon(name), style: "display:contents" });
const open = (it, list) => openViewer(list, list.indexOf(it));
const memMusic = () => (store.get("memMusic", true) ? "generated" : undefined);

/* ------------------------------------------------------------ quick filter chips */

// Favourites / rating chips for a grid. items() → the unfiltered list; onPick(filter) re-renders.
export const quickValue = () => store.get("quick", "all");
export const applyQuick = (items) => quickFilter(items, quickValue());
export function quickChips(items, onPick) {
  const n = quickCounts(items);
  const cur = quickValue();
  const opts = QUICK.filter(([k]) => k === "all" || k === cur || n[k] > 0);
  const row = chipRow(opts.map(([k, l]) => [k, k === "all" ? l : `${l} ${fmt.num(n[k])}`]), cur, (v) => { store.set("quick", v); onPick(v); }, "quick-chips");
  row.setAttribute("aria-label", "Quick filter");
  return row;
}

/* ------------------------------------------------------------ similar photos */

export function similarPage(q = {}) {
  const page = h("div.page.similar-page");
  const id = q.id || "";
  const target = lib.items.get(id);
  if (!target || target.trashed) {
    page.append(h("div.page-head", h("h1", "Similar photos")), emptyState("dupe", "Pick a photo first", "Open a photo, then choose ⋯ → Similar photos.", h("a.btn.primary", { href: "#/" }, "Go to Photos")));
    return page;
  }
  const strictness = () => store.get("simDist", 20);
  const render = () => {
    const list = similarTo(target, allItems(), { maxDist: strictness(), limit: 120 }).map((r) => r.item);
    const notChecked = !target.an || !target.an.h;
    clear(page).append(
      h("button.back-link.linkish", { type: "button", onclick: () => history.back(), html: icon("back") + "<span>Back</span>" }),
      h("div.page-head", h("h1", "Similar photos"), h("span.muted.small", plural(list.length, "photo")),
        h("div.row.wrap.head-tools",
          chipRow([[12, "Very alike"], [20, "Alike"], [28, "Loosely"]], strictness(), (v) => { store.set("simDist", +v); render(); }),
          list.length ? iconBtn("slideshow", "Slideshow", () => startSlideshow([target, ...list], 0)) : null,
          list.length ? iconBtn("select", "Select all", () => setSelection(list.map((i) => i.id), list[0].id)) : null)),
      h("div.sim-target", h("button.sim-thumb", { type: "button", "aria-label": "Open " + target.name, onclick: () => openViewer([target, ...list], 0) }, thumbImg(target)),
        h("div.stack", h("strong", target.name), h("span.small.muted", "Matched by shape and colours of the picture on this device. Faces are never compared."))),
      notChecked ? h("div.note", ic("sparkle"), h("div.grow", "This photo hasn't been checked yet."), h("button.btn.sm.primary", { type: "button", onclick: async () => { await analyzeLibrary(); render(); } }, "Check now")) : null,
      list.length ? photoGrid({ items: list, group: "none", keepOrder: true, onOpen: open }) : emptyState("dupe", "Nothing similar", notChecked ? "Check your photos first." : "Try \"Loosely\" to widen the search."));
  };
  render();
  onWhile(page, "analysis", debounce((st) => { if (st && !st.running) render(); }, 400));
  return page;
}

/* ------------------------------------------------------------ memories by month / year */

export function memoryReelsSection() {
  const by = store.get("memBy", "month");
  const box = h("div.stack.mem-reels");
  const render = (b) => {
    const reels = memoryReels(allItems(), { by: b, min: b === "year" ? 10 : 6 });
    clear(box).append(
      h("div.section", h("h2", "Look back"), chipRow([["month", "By month"], ["year", "By year"]], b, (v) => { store.set("memBy", v); render(v); }),
        reels.length ? h("button.btn.ghost.sm", { type: "button", onclick: () => playReel(reels[Math.floor(Math.random() * reels.length)]) }, ic("shuffle"), "Surprise me") : null),
      reels.length ? h("div.mem-shelf.reel-shelf", reels.slice(0, 60).map((r) => h("button.mem-card.reel-card", { type: "button", "aria-label": `Play ${r.label}, ${plural(r.count, "item")}`, onclick: () => playReel(r) },
        thumbImg(r.picks[Math.floor(r.picks.length / 2)] || r.items[0]), h("span.mem-label", r.label), h("span.mem-sub", `${plural(r.count, "item")} · ${r.picks.length} highlights`))))
        : h("p.muted.small", "Months and years with enough photos show up here as short slideshows of their best shots."));
  };
  render(by);
  return box;
}
// Auto slideshow of a period's highlights (favourites, picks and stars first, spread over the period).
export function playReel(r) {
  if (!r || !r.picks.length) { toast("No photos for that period."); return; }
  startSlideshow(r.picks, 0, { transition: "kenburns", music: memMusic() });
}
// "Play memories of <month/year>" for the command palette: newest matching period.
export function playLatestReel(by = "month") {
  const reels = memoryReels(allItems(), { by, min: 3 });
  if (!reels.length) { toast("Not enough photos yet."); return; }
  playReel(reels[0]);
}

/* ------------------------------------------------------------ storage breakdown */

export function storageBreakdownCard() {
  const box = h("div.card.stack.storage-breakdown");
  const render = (by) => {
    const rows = storageBreakdown([...allItems(), ...trashedItems()], { by, albums: [...lib.albums.values()].filter((a) => !a.rules) });
    const max = Math.max(1, ...rows.map((r) => r.bytes));
    const total = rows.reduce((s, r) => (by === "album" ? s : s + r.bytes), 0);
    const target = (r) => (by === "year" ? (r.key === "unknown" ? null : "#/search?q=" + r.key) : by === "album" ? (r.key === "none" ? "#/album/smart%3Aunfiled" : "#/album/" + encodeURIComponent(r.key)) : r.key === "video" ? "#/album/smart%3Avideos" : r.key === "shot" ? "#/album/smart%3Ascreenshots" : "#/");
    clear(box).append(
      h("div.row.wrap", h("h3.grow", "Space by " + (by === "album" ? "album" : by === "kind" ? "kind" : "year")),
        chipRow([["year", "Year"], ["album", "Album"], ["kind", "Kind"]], by, (v) => { store.set("storageBy", v); render(v); })),
      rows.length ? h("div.sb-rows", { role: "list" }, rows.slice(0, 40).map((r) => {
        const href = target(r);
        return h(href ? "a.sb-row" : "div.sb-row", { role: "listitem", href: href || undefined },
          h("span.sb-label.ellipsis", r.label),
          h("span.sb-bar", { "aria-hidden": "true" }, h("i", { style: { width: Math.max(1, (r.bytes / max) * 100) + "%" } })),
          h("span.sb-val", fmt.bytes(r.bytes)),
          h("span.sb-sub.muted.small", plural(r.count, "item") + (r.linked ? ` · ${fmt.num(r.linked)} in linked folders` : "")));
      })) : h("p.muted.small", "Nothing stored yet."),
      by === "album" ? h("p.small.muted", "A photo in two albums counts in both. Photos read from linked folders take no space here.")
        : h("p.small.muted", `${fmt.bytes(total)} copied into FreePhotos (trash included). Photos read from linked folders take no space here.`));
  };
  render(store.get("storageBy", "year"));
  return box;
}

/* ------------------------------------------------------------ free up space assistant */

const CLEAN_TABS = [["videos", "Large videos", "movie"], ["screenshots", "Screenshots", "phone"], ["blurry", "Blurry photos", "blurOn"]];
export function cleanupPage(q = {}) {
  const page = h("div.page.cleanup-page");
  let tab = CLEAN_TABS.some(([k]) => k === q.t) ? q.t : store.get("cleanTab", "videos");
  const render = () => {
    const b = cleanupBuckets(allItems());
    const cur = b[tab];
    const pending = needsAnalysis().filter((i) => i.kind === "image").length;
    const tabs = h("div.chips.wrap.clean-tabs", { role: "tablist", "aria-label": "Kinds of clean-up" }, CLEAN_TABS.map(([k, l, i]) =>
      h("button.chip" + (k === tab ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(k === tab), onclick: () => { tab = k; store.set("cleanTab", k); history.replaceState(null, "", "#/cleanup?t=" + k); render(); } },
        ic(i), `${l} · ${fmt.num(b[k].items.length)}${b[k].bytes ? " · " + fmt.bytes(b[k].bytes) : ""}`)));
    const why = tab === "videos" ? "Videos over 50 MB, biggest first." : tab === "screenshots" ? "Screenshots, biggest first. Often kept for a moment and forgotten."
      : "Photos that look out of focus or shaky, blurriest first. Measured from the thumbnail's edge sharpness on this device.";
    const ids = cur.items.map((i) => i.id);
    clear(page).append(
      h("div.page-head", h("h1", "Free up space"), h("span.muted.small", fmt.bytes(b.videos.bytes + b.screenshots.bytes + b.blurry.bytes) + " could be freed")),
      tabs,
      h("p.small.muted", why + " Favourites, picks and 4–5 star photos are never suggested."),
      tab === "blurry" && (pending || analysisState.running) ? h("div.note", ic("sparkle"), h("div.grow", analysisState.running ? `Checking photos… ${analysisState.done} of ${analysisState.total}` : `${plural(pending, "photo")} not checked yet.`),
        analysisState.running ? null : h("button.btn.sm.primary", { type: "button", onclick: async () => { await analyzeLibrary(); render(); } }, "Check now")) : null,
      cur.items.length ? h("div.row.wrap.clean-actions",
        h("button.btn.sm", { type: "button", onclick: () => setSelection(ids, ids[0]) }, ic("select"), "Select all"),
        h("button.btn.sm.danger", { type: "button", onclick: () => trashThese(sel.ids.size ? ids.filter((x) => sel.ids.has(x)) : ids) }, ic("delete"), "Move to trash"),
        h("span.small.muted", "Selected items only when some are selected; otherwise all of them. Trash can be undone.")) : null,
      tab === "blurry" && cur.items.length ? h("p.small.muted", "Sharpness: " + [...new Set(cur.items.slice(0, 200).map((i) => sharpLabel(i.an.s)))].join(", ").toLowerCase() + ".") : null,
      cur.items.length ? photoGrid({ items: cur.items, group: "none", keepOrder: true, onOpen: open })
        : emptyState("check", "Nothing to clean up here", tab === "blurry" ? "No blurry photos found." : tab === "videos" ? "No videos over 50 MB." : "No screenshots."));
  };
  async function trashThese(list) {
    if (!list.length) return;
    const bytes = list.reduce((s, id) => { const it = lib.items.get(id); return s + (it && it.src !== "fs" ? it.size || 0 : 0); }, 0);
    if (!(await confirmDialog(`Move ${plural(list.length, "item")} to the trash?`, `They stay in the trash for ${store.get("trashDays", 30)} days (restore any time), then ${fmt.bytes(bytes)} is freed. Empty the trash to free it now.`, "Move to trash", true))) return;
    await trash(list);
    setSelection([], null);
    toast(`Moved ${plural(list.length, "item")} to trash.`, { action: "Undo", onAction: () => restore(list), ms: 8000 });
  }
  render();
  onWhile(page, "library", debounce(render, 400));
  onWhile(page, "analysis", debounce(() => { if (tab === "blurry") render(); }, 600));
  return page;
}

/* ------------------------------------------------------------ album ZIP export */

const ZIP_PART = 400 * 1048576;
export async function albumZipDialog(items, title = "Photos") {
  const list = items.filter((i) => i && !i.missing);
  if (!list.length) { toast("Nothing to export."); return; }
  let meta = store.get("zipMeta", "nogps");
  const metaRow = chipRow([["keep", "Keep everything"], ["nogps", "Remove location"], ["strip", "Remove all info"]], meta, (v) => { meta = v; store.set("zipMeta", v); });
  const bytes = list.reduce((s, i) => s + (i.size || 0), 0);
  const go = await dialog({
    title: `Export "${title}" as ZIP`,
    body: h("div.stack",
      h("p", `${plural(list.length, "item")} · about ${fmt.bytes(bytes)}. Original files, not re-compressed.`),
      h("div.field", h("span.small.muted", "Location (GPS) and camera info"), metaRow),
      h("p.small.muted", "JPEG and PNG info is removed without re-saving the picture. Other photo formats are saved as high-quality JPEG when info is removed. Videos are copied as they are."),
      bytes > ZIP_PART ? h("p.small.muted", `Big albums are split into ZIPs of about ${fmt.bytes(ZIP_PART)}.`) : null),
    actions: [{ label: "Cancel", value: false }, { label: "Export ZIP", primary: true, value: true }],
  });
  if (!go) return;
  return exportZip(list, title, meta);
}
export async function exportZip(list, title, meta = "nogps") {
  const { originalForSharing } = await import("./render.js");
  let stop = false;
  const t = toast(`Preparing ZIP… 0 of ${list.length}`, { ms: 3600000, action: "Stop", onAction: () => { stop = true; } });
  const span = t && t.querySelector("span");
  const names = uniqueNames(list.map((i) => i.name));
  const base = String(title || "Photos").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80) || "Photos";
  let entries = [], size = 0, part = 1, done = 0, skipped = 0, files = 0;
  const flush = (last) => {
    if (!entries.length) return;
    const name = `${base}${last && part === 1 ? "" : "-part" + part}.zip`;
    downloadBlob(new Blob(zipParts(entries), { type: "application/zip" }), name);
    entries = []; size = 0; part++;
  };
  try {
    for (let i = 0; i < list.length && !stop; i++) {
      const it = list[i];
      let blob = null;
      try { blob = await originalForSharing(it, meta); } catch { blob = null; }
      if (!blob) { skipped++; continue; }
      let name = names[i];
      if (meta !== "keep" && it.kind === "image" && blob.type === "image/jpeg" && !/\.jpe?g$/i.test(name)) name = name.replace(/\.[^.]+$/, "") + ".jpg";
      const data = new Uint8Array(await blob.arrayBuffer());
      if ((size + data.length > ZIP_PART || entries.length >= ZIP_MAX_ENTRIES) && entries.length) flush(false);
      entries.push({ name, data, date: it.taken }); size += data.length; files++;
      done = i + 1;
      if (span) span.textContent = `Preparing ZIP… ${done} of ${list.length}`;
    }
    if (!stop) flush(true);
  } finally { t && t.remove(); entries = null; }
  if (stop) { toast("ZIP export stopped."); return { files, skipped, stopped: true }; }
  toast(`Saved ${plural(files, "file")}${part > 2 ? ` in ${part - 1} ZIPs` : ""}${skipped ? ` · ${skipped} not available on this device` : ""}.`);
  return { files, skipped, parts: part - 1 };
}

/* ------------------------------------------------------------ folder import with duplicate skipping */

export async function importFolderDialog() {
  const files = await pickFiles({ directory: true });
  if (!files.length) return null;
  const stats = {};
  await importFolderFiles(files, { stats });
  const parts = [];
  if (stats.added) parts.push(`Added ${plural(stats.added, "item")}`);
  if (stats.dup) parts.push(`skipped ${plural(stats.dup, "duplicate")}`);
  if (stats.failed) parts.push(`${stats.failed} couldn't be read`);
  if (!stats.total) parts.push("No photos or videos in that folder");
  toast(parts.join(" · ") + ".", { ms: 6000 });
  return stats;
}

/* ------------------------------------------------------------ trash countdown */

export function trashSummary(items) {
  const days = store.get("trashDays", 30);
  if (!items.length) return null;
  const left = items.map((i) => trashDaysLeft(i.trashed, days));
  const soon = left.filter((d) => d <= 3).length, week = left.filter((d) => d <= 7).length;
  const next = Math.min(...left);
  return h("div.note.trash-left", ic("history"), h("div.grow",
    next <= 0 ? "Some items are removed for good today." : `The oldest item is removed for good in ${plural(next, "day")}.`,
    week ? ` ${plural(week, "item")} within a week${soon ? `, ${soon} within 3 days` : ""}.` : ""));
}
export const daysLeftOf = (it) => trashDaysLeft(it.trashed, store.get("trashDays", 30));
